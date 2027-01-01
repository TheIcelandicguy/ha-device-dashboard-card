/**
 * The tile designer workbench's decisions, as pure functions: the edits a drop,
 * a Delete or Alt+Arrow makes; the drop boxes built from the design; the outline
 * and breadcrumb labels; the settings panel's choices; and the config the
 * workbench's own card is given.
 *
 * Edits go through `model.ts` (`insertNode` / `moveNode` / `removeNode`) and so
 * end in `validateDesign`; nothing here returns a design that fails it. Two
 * things the model rightly refuses are made whole edits here, so the user never
 * meets a Delete that appears to do nothing:
 * - A container may not be left empty. Deleting or moving out its last child
 *   also takes away every container that leaves empty, in the same edit — except
 *   the root, whose last part is replaced by a spacer.
 * - The palette's Row and Column come holding one spacer (an empty container is
 *   invalid). The first real part put into a container whose only child is that
 *   spacer replaces it, in the same edit. Only the bare `{ type: 'spacer' }` is
 *   that placeholder: the palette's Space carries `grow`, so it is a part like
 *   any other — it replaces a placeholder, and is never replaced itself.
 * - The card draws a container that holds only that spacer 0 × 0, so nothing
 *   could be dropped into it or tapped. Its drop box, hit area and selection
 *   outline are made at least `EMPTY_TARGET` px each way (`targetRect`).
 * - A part that lands inside a per-channel block (`each`, `insideEach`) loses
 *   every `channel` in it — on it and on any part inside it — in the same edit:
 *   the block supplies the channel and the validator refuses one of the part's
 *   own there. A block landing inside another (on its own or inside a Row) is
 *   the validator's refusal, with its reason.
 *
 * Pure: no DOM, no Lit, no `hass`.
 */
import type {
  ChannelRole, DesignNode, DesignRole, DesignStyle, DesignTile, DeviceRole, HADevice, HADeviceDashboardConfig, ResolvedRoles, TileDesign,
} from '../types';
import { designErrorLine, errorHead, insertNode, moveNode, nodeAt, removeNode, updateNode, type EditResult } from './model';
import { BARS, ICONS, SLIDERS, entityOwners, type AvailableRoles, type DeviceSensor } from './palette';
import { CHANNEL_ROLES, DEVICE_ROLES, MAX_TILE_SPAN, TILE_NUMBERS, validateDesign } from '../designer/validate';
import { withinPath, type DropBox, type Rect } from './drop';
import { infoLabel } from './house-info-parts';

type Config = HADeviceDashboardConfig;

/** What a part bound to a fixed entity is called after: entity id → its name
 *  under its device ("CPU load"), from `entityNames`. Without one such a part is
 *  "Value" / "Bar", as before. */
export type EntityNames = ReadonlyMap<string, string>;

/** The `designs` key the draft goes under in the workbench's own card config. */
export const DRAFT_ID = '__draft';

/** What the palette's Row and Column hold until a real part arrives. */
const PLACEHOLDER: DesignNode = { type: 'spacer' };

const CONTAINERS = new Set<string>(['row', 'column', 'grid', 'each']);

const LAST_SPACE = 'The tile needs at least one part, so its last space stays.';
const ROOT_DELETE = 'The tile itself cannot be removed.';

// ── paths ───────────────────────────────────────────────────────────────────

/** The container a path sits in; undefined for the root. */
export function parentOf(path: string): string | undefined {
  const m = /^(.*)\.children\.\d+$/.exec(path);
  return m ? m[1] : undefined;
}

/** The node's place in its container (0 for the root). */
export function indexOf(path: string): number {
  const m = /\.children\.(\d+)$/.exec(path);
  return m ? Number(m[1]) : 0;
}

const child = (parent: string, i: number): string => `${parent}.children.${i}`;

/** `path` after a node was inserted into `parent` at gap `at`. */
function shiftForInsert(path: string, parent: string, at: number): string {
  const head = `${parent}.children.`;
  if (!path.startsWith(head)) return path;
  const rest = path.slice(head.length);
  const m = /^(\d+)(.*)$/.exec(rest);
  if (!m || Number(m[1]) < at) return path;
  return `${head}${Number(m[1]) + 1}${m[2]}`;
}

/** `path` after the node at `removed` was taken out. */
function shiftForRemove(path: string, removed: string): string {
  const parent = parentOf(removed);
  if (parent === undefined) return path;
  const head = `${parent}.children.`;
  if (!path.startsWith(head)) return path;
  const m = /^(\d+)(.*)$/.exec(path.slice(head.length));
  if (!m || Number(m[1]) <= indexOf(removed)) return path;
  return `${head}${Number(m[1]) - 1}${m[2]}`;
}

/** The palette's bare placeholder spacer — not a Space the user added. */
export function isPlaceholder(node: DesignNode | undefined): boolean {
  return !!node && JSON.stringify(node) === JSON.stringify(PLACEHOLDER);
}

export function isContainer(node: DesignNode | undefined): boolean {
  return !!node && CONTAINERS.has(node.type);
}

/** A container whose only child is the palette's bare spacer. */
export function holdsOnlyPlaceholder(node: DesignNode | undefined): boolean {
  return isContainer(node) && Array.isArray(node!.children) && node!.children.length === 1
    && isPlaceholder(node!.children[0]);
}

/** Same design, compared as data (an edit that changes nothing is not an edit). */
export function sameDesign(a: TileDesign | undefined, b: TileDesign | undefined): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

// ── per channel ─────────────────────────────────────────────────────────────

/** True when the node at `path` — or a part that would go there — sits inside
 *  a per-channel block (`each`), at any depth. The block itself is not. */
export function insideEach(design: TileDesign | undefined, path: string): boolean {
  if (!design) return false;
  for (let p = parentOf(path); p !== undefined; p = parentOf(p)) {
    if (nodeAt(design, p)?.type === 'each') return true;
  }
  return false;
}

/** True when the design holds a per-channel block anywhere. */
export function hasEach(design: TileDesign | undefined): boolean {
  const walk = (n: DesignNode | undefined): boolean =>
    !!n && (n.type === 'each' || (Array.isArray(n.children) && n.children.some(walk)));
  return walk(design?.root);
}

const hasChannel = (n: DesignNode | undefined): boolean =>
  !!n && (n.channel !== undefined || (Array.isArray(n.children) && n.children.some(hasChannel)));

/** A copy of `node` with `channel` taken off it and every node inside it: a
 *  per-channel block supplies the channel, and the validator refuses one of a
 *  part's own there. */
function withoutChannels(node: DesignNode): DesignNode {
  const out: DesignNode = { ...node };
  delete out.channel;
  if (Array.isArray(node.children)) out.children = node.children.map(withoutChannels);
  return out;
}

// ── edits ───────────────────────────────────────────────────────────────────

/** `node` (a palette part) put into the container at `parentPath`, at gap `index`.
 *  Into a per-channel block it goes without any `channel` it or its parts carry;
 *  a block holding another block is refused with the validator's reason. */
export function insertPart(design: TileDesign, parentPath: string, index: number, node: DesignNode): EditResult {
  if (node && insideEach(design, child(parentPath, 0)) && hasChannel(node)) node = withoutChannels(node);
  const parent = nodeAt(design, parentPath);
  if (holdsOnlyPlaceholder(parent) && !isPlaceholder(node)) {
    const r = insertNode(design, parentPath, 1, node);
    if (!r.ok) return r;
    const r2 = removeNode(r.design, child(parentPath, 0));
    return r2.ok ? { ok: true, design: r2.design, path: child(parentPath, 0) } : r2;
  }
  return insertNode(design, parentPath, index, node);
}

/**
 * The topmost container that taking `path` out would leave empty: its parent
 * when that holds nothing else, then that one's parent while it holds nothing
 * else — never the root, and never `keep` or anything holding it. Undefined when
 * the parent holds something else.
 */
function emptiedBy(design: TileDesign, path: string, keep?: string): string | undefined {
  const first = parentOf(path);
  if (first === undefined || parentOf(first) === undefined || (nodeAt(design, first)?.children?.length ?? 0) > 1) return undefined;
  let c: string = first;
  for (;;) {
    const up: string = parentOf(c)!;
    if (parentOf(up) === undefined || (keep !== undefined && withinPath(keep, up))) break;
    if ((nodeAt(design, up)?.children?.length ?? 0) !== 1) break;
    c = up;
  }
  return c;
}

/**
 * The node at `from` moved into the container at `toParent`, at gap `index` (a
 * gap in that container as it is before the move). A move to the node's own
 * place succeeds with the same design (`sameDesign`), which the caller does not
 * report as an edit. Into a per-channel block the moved part loses every
 * `channel` in it, in the same edit; out of one it has none to get back.
 */
export function movePart(design: TileDesign, from: string, toParent: string, index: number): EditResult {
  const moving = nodeAt(design, from);
  if (moving && hasChannel(moving) && insideEach(design, child(toParent, 0)) && !withinPath(toParent, from)) {
    // Taken off where it stands first; a part's channel is optional, so this
    // step alone is always valid. The refusals below still return a reason and
    // no design.
    const stripped = withoutChannels(moving);
    const patch: Partial<DesignNode> = { channel: undefined };
    if (stripped.children) patch.children = stripped.children;
    const r = updateNode(design, from, patch);
    if (!r.ok) return r;
    design = r.design;
  }
  const node = nodeAt(design, from);
  const target = nodeAt(design, toParent);
  const fromParent = parentOf(from);
  const crossing = fromParent !== toParent;
  const fills = crossing && holdsOnlyPlaceholder(target) && !isPlaceholder(node);
  const emptied = node && target && fromParent !== undefined && crossing && !withinPath(toParent, from)
    ? emptiedBy(design, from, toParent) : undefined;

  if (emptied === undefined) {
    const r = moveNode(design, from, toParent, index);
    if (!r.ok || !fills || r.path === undefined) return r;
    // The placeholder spacer of the container it landed in goes.
    const into = parentOf(r.path)!;
    const spacer = child(into, indexOf(r.path) === 0 ? 1 : 0);
    const r2 = removeNode(r.design, spacer);
    return r2.ok ? { ok: true, design: r2.design, path: child(into, 0) } : r2;
  }

  // The model will not empty a container, so: put a copy where it goes, then
  // take away the container(s) its leaving empties. One edit.
  const placed = insertPart(design, toParent, index, node!);
  if (!placed.ok || placed.path === undefined) return placed;
  const gone = fills ? emptied : shiftForInsert(emptied, toParent, indexOf(placed.path));
  const r = removeNode(placed.design, gone);
  if (!r.ok) return r;
  return { ok: true, design: r.design, path: shiftForRemove(placed.path, gone) };
}

/**
 * The design without the node at `path`, and without any container that leaves
 * empty. The root's last part becomes a spacer. `path` in the result is where
 * the selection goes: the parent of what was removed.
 */
export function deletePart(design: TileDesign, path: string): EditResult {
  if (!nodeAt(design, path)) return removeNode(design, path);   // the model's "gone"
  if (parentOf(path) === undefined) return { ok: false, reason: ROOT_DELETE };
  const gone = emptiedBy(design, path) ?? path;
  const parent = parentOf(gone)!;
  if ((nodeAt(design, parent)?.children?.length ?? 0) > 1) return removeNode(design, gone);
  // `gone` is the root's only part.
  if (isPlaceholder(nodeAt(design, gone))) return { ok: false, reason: LAST_SPACE };
  const spaced = insertNode(design, parent, 1, PLACEHOLDER);
  if (!spaced.ok) return spaced;
  const r = removeNode(spaced.design, gone);
  return r.ok ? { ok: true, design: r.design, path: parent } : r;
}

/** The node at `path` one place earlier (-1) or later (+1) among its siblings. */
export function shiftPart(design: TileDesign, path: string, delta: -1 | 1): EditResult {
  const parent = parentOf(path);
  if (parent === undefined) return { ok: false, reason: 'The tile itself cannot be moved.' };
  const n = nodeAt(design, parent)?.children?.length ?? 0;
  const i = indexOf(path);
  if (!nodeAt(design, path)) return moveNode(design, path, parent, i);
  if (i + delta < 0) return { ok: false, reason: 'It is already the first.' };
  if (i + delta >= n) return { ok: false, reason: 'It is already the last.' };
  return moveNode(design, path, parent, delta < 0 ? i - 1 : i + 2);
}

const TOP_LEVEL = 'Already at the top level.';
const NOTHING_BESIDE = 'No row, column, grid or Per channel block beside it to move into.';
export const PLACEHOLDER_STAYS = 'This space only keeps its container open, so it stays where it is.';
const TILE_MOVE = 'The tile itself cannot be moved.';

/**
 * The node at `path` moved out of its container, to just after it. Through
 * `movePart`, so a container the move empties goes in the same edit and `path`
 * in the result is where the part is now. Refused at the root's own children,
 * and for the placeholder spacer, which is not a part.
 */
export function outdentPart(design: TileDesign, path: string): EditResult {
  const parent = parentOf(path);
  if (parent === undefined) return { ok: false, reason: TILE_MOVE };
  const node = nodeAt(design, path);
  if (!node) return moveNode(design, path, parent, 0);   // the model's "gone"
  const grand = parentOf(parent);
  if (grand === undefined) return { ok: false, reason: TOP_LEVEL };
  if (isPlaceholder(node)) return { ok: false, reason: PLACEHOLDER_STAYS };
  return movePart(design, path, grand, indexOf(parent) + 1);
}

/**
 * The node at `path` moved into the container directly before it, at its end;
 * with no container there, into the one directly after it, at its start. Through
 * `movePart`, so a fresh Row's placeholder is replaced, a part landing in a
 * per-channel block loses its channel and a block into a block is the
 * validator's refusal. Refused for the placeholder spacer.
 */
export function indentPart(design: TileDesign, path: string): EditResult {
  const parent = parentOf(path);
  if (parent === undefined) return { ok: false, reason: TILE_MOVE };
  const node = nodeAt(design, path);
  if (!node) return moveNode(design, path, parent, 0);   // the model's "gone"
  if (isPlaceholder(node)) return { ok: false, reason: PLACEHOLDER_STAYS };
  const i = indexOf(path);
  const before = i > 0 ? child(parent, i - 1) : undefined;
  const beforeNode = before !== undefined ? nodeAt(design, before) : undefined;
  if (before !== undefined && isContainer(beforeNode)) return movePart(design, path, before, beforeNode!.children?.length ?? 0);
  const after = child(parent, i + 1);
  if (isContainer(nodeAt(design, after))) return movePart(design, path, after, 0);
  return { ok: false, reason: NOTHING_BESIDE };
}

/** The four ways a part moves without a pointer: among its siblings (up, down),
 *  out of its container and into the one beside it. */
export type MoveDir = 'up' | 'down' | 'out' | 'in';

/** One move of the part at `path` — what Alt+Arrow and the outline's buttons do. */
export function partMove(design: TileDesign, path: string, dir: MoveDir): EditResult {
  switch (dir) {
    case 'up': return shiftPart(design, path, -1);
    case 'down': return shiftPart(design, path, 1);
    case 'out': return outdentPart(design, path);
    case 'in': return indentPart(design, path);
  }
}

export interface MoveButton {
  dir: MoveDir;
  /** What the button shows. */
  glyph: string;
  /** Its accessible name: "Move Power value up", "Move Room out of Row",
   *  "Move Room into Row" (the container it would land in). */
  name: string;
  /** True when the move is refused; `reason` says why. */
  disabled: boolean;
  reason?: string;
}

/** What the designer calls the container at `path`: "the tile" for the root,
 *  else its outline label ("Row", "Per channel"). */
export function containerName(design: TileDesign | undefined, path: string | undefined): string {
  if (path === undefined || path === 'root') return 'the tile';
  return nodeLabel(design ? nodeAt(design, path) : undefined) || 'the tile';
}

const MOVE_DIRS: ReadonlyArray<{ dir: MoveDir; glyph: string }> = [
  { dir: 'up', glyph: '↑' }, { dir: 'down', glyph: '↓' }, { dir: 'out', glyph: '←' }, { dir: 'in', glyph: '→' },
];

/**
 * The selected outline row's four move buttons, each disabled when `partMove`
 * refuses it — the same function the keys call, so a button and its key cannot
 * disagree. A move that would change nothing counts as refused. None for the
 * tile itself or a path the design does not have. Out names the container the
 * part is in; In the one it would land in (just "in" when there is none).
 */
export function moveButtons(design: TileDesign | undefined, path: string, names?: EntityNames): MoveButton[] {
  if (!design || parentOf(path) === undefined || !nodeAt(design, path)) return [];
  const label = nodeLabel(nodeAt(design, path), names);
  return MOVE_DIRS.map(({ dir, glyph }) => {
    const r = partMove(design, path, dir);
    let name = `Move ${label} ${dir}`;
    if (dir === 'out') name = `Move ${label} out of ${containerName(design, parentOf(path))}`;
    else if (dir === 'in' && r.ok && r.path !== undefined) name = `Move ${label} into ${containerName(r.design, parentOf(r.path))}`;
    if ('reason' in r) return { dir, glyph, name, disabled: true, reason: r.reason };
    return { dir, glyph, name, disabled: sameDesign(r.design, design) };
  });
}

/** The selected outline row's Remove button and the Settings' "Remove part":
 *  what Delete does (`deletePart`), disabled with its reason where that is
 *  refused. Undefined for the tile itself or a path the design does not have. */
export function removeButton(design: TileDesign | undefined, path: string, names?: EntityNames): { name: string; disabled: boolean; reason?: string } | undefined {
  if (!design || parentOf(path) === undefined || !nodeAt(design, path)) return undefined;
  const name = `Remove ${nodeLabel(nodeAt(design, path), names)}`;
  const r = deletePart(design, path);
  return 'reason' in r ? { name, disabled: true, reason: r.reason } : { name, disabled: false };
}

// ── what an edit says ───────────────────────────────────────────────────────

/** The polite status after a part was added: "Room added to Row", "CPU load
 *  value added to Row". */
export function addedText(design: TileDesign, path: string, names?: EntityNames): string {
  return `${nodeLabel(nodeAt(design, path), names)} added to ${containerName(design, parentOf(path))}`;
}

/** The polite status after a part was removed: "Room removed". `before` is the
 *  design it was removed from. */
export function removedText(before: TileDesign, path: string, names?: EntityNames): string {
  return `${nodeLabel(nodeAt(before, path), names) || 'Part'} removed`;
}

/**
 * The polite status after a move: "Moved up", "Moved down", "Moved out of Row",
 * "Moved into Row". `dir` is the move's when it came from a key or a button; a
 * drag has none, and reads as up or down within its container, else "into" the
 * container it landed in.
 */
export function movedText(before: TileDesign, from: string, after: TileDesign, to: string, dir?: MoveDir, into?: string): string {
  if (dir === 'up') return 'Moved up';
  if (dir === 'down') return 'Moved down';
  if (dir === 'out') return `Moved out of ${containerName(before, parentOf(from))}`;
  if (dir === undefined) {
    // A drag: the same container or not is decided on the containers in the
    // design before the edit. Paths cannot tell — a move that empties and
    // removes its container renumbers the one it lands in.
    const fromParent = parentOf(from);
    const same = into !== undefined && fromParent !== undefined
      ? nodeAt(before, into) === nodeAt(before, fromParent)
      : fromParent === parentOf(to);
    if (same) return indexOf(to) < indexOf(from) ? 'Moved up' : 'Moved down';
  }
  return `Moved into ${containerName(after, parentOf(to))}`;
}

// ── drop boxes ──────────────────────────────────────────────────────────────

/** The axis a node lays its children out along: an `each` repeats as columns,
 *  a grid wraps them onto lines (`dropTarget` judges it by line). Null for a leaf. */
export function axisOf(node: DesignNode | undefined): 'row' | 'column' | 'grid' | null {
  switch (node?.type) {
    case 'row': return 'row';
    case 'grid': return 'grid';
    case 'column': case 'each': return 'column';
    default: return null;
  }
}

/** The least width and height, in px, of a container holding only the
 *  placeholder, as a drop box, a hit area and a selection outline. */
export const EMPTY_TARGET = 24;

/**
 * The rect the workbench treats a drawn node as: its own, except that a
 * container holding only the placeholder spacer — drawn 0 × 0 by the card — is
 * grown to at least `EMPTY_TARGET` px each way, around its centre. Without it a
 * fresh Row could not be dropped into or tapped, and a drag meant for it landed
 * in the line around it.
 */
export function targetRect(node: DesignNode | undefined, rect: Rect): Rect {
  if (!holdsOnlyPlaceholder(node)) return rect;
  const width = Math.max(rect.width, EMPTY_TARGET);
  const height = Math.max(rect.height, EMPTY_TARGET);
  return { x: rect.x - (width - rect.width) / 2, y: rect.y - (height - rect.height) / 2, width, height };
}

/** The smallest rect holding both. */
function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

/**
 * Drop boxes for the drawn nodes: rects from the card (`targetRect`), axis and
 * children from the design. A rect whose path the design does not have is
 * dropped. With `tile` (the area the tile is drawn in), the root's box takes in
 * all of it: a column root holding one line is drawn exactly as tall as that
 * line, so without it nothing could be dropped under the line.
 */
export function boxesFor(design: TileDesign, rects: ReadonlyArray<{ path: string; rect: Rect }>, tile?: Rect): DropBox[] {
  const out: DropBox[] = [];
  for (const r of rects ?? []) {
    const node = nodeAt(design, r.path);
    if (!node) continue;
    const container = axisOf(node);
    const rect = targetRect(node, r.rect);
    out.push({
      path: r.path, rect: r.path === 'root' && tile ? union(rect, tile) : rect, container,
      childPaths: container ? (node.children ?? []).map((_, i) => child(r.path, i)) : [],
    });
  }
  return out;
}

// ── labels ──────────────────────────────────────────────────────────────────

const ROLE_LABELS: Record<DesignRole, string> = {
  power: 'Power', energy: 'Energy', brightness: 'Brightness', temperature: 'Temperature', humidity: 'Humidity',
  battery: 'Battery', signal: 'Signal', state: 'On/off', online: 'Online', update: 'Update', cover: 'Position',
  climate: 'Target temperature', input: 'Input',
};

export function roleLabel(role: DesignRole): string {
  return ROLE_LABELS[role] ?? role;
}

const SOURCE_LABELS = { name: 'Name', area: 'Room', model: 'Model' } as const;

/** An outline row's label in two pieces when it has a bracketed part (a twin
 *  sensor's "(…d2f4a8)", or a name's own): the text before the last " (", which
 *  the row cuts first, and the rest, which it keeps in view as long as it can,
 *  so two twins never read the same in a narrow outline. Undefined when there is
 *  no such part, and the row is drawn as one piece as before. */
export function rowSplit(label: string): [string, string] | undefined {
  const i = String(label ?? '').lastIndexOf(' (');
  if (i <= 0 || label.indexOf(')', i) < 0) return undefined;
  return [label.slice(0, i), label.slice(i)];
}

/** The most characters of a label's own text the outline and breadcrumb show. */
const BADGE_LABEL_MAX = 20;

/** A free tile's or a panel's slider by what it sets (`of`). */
const SLIDER_OF_LABELS: Record<string, string> = {
  brightness: 'Brightness slider', color_temp: 'Warm–cool slider', hue: 'Colour slider', saturation: 'Saturation slider', white: 'White slider', speed: 'Speed slider',
};

/** What the outline and breadcrumb call a node. A value or bar reading a fixed
 *  entity goes by that entity's name, when `names` has it: "CPU load value". */
export function nodeLabel(node: DesignNode | undefined, names?: EntityNames): string {
  if (!node) return '';
  const named = node.entity !== undefined && node.role === undefined ? names?.get(node.entity) : undefined;
  const ch = node.channel ? ` ${node.channel}` : '';
  switch (node.type) {
    case 'row': return 'Row';
    case 'column': return 'Column';
    case 'grid': return 'Grid';
    case 'each': return typeof node.of === 'string' && node.of !== 'channels' ? 'Repeating block' : 'Per channel';
    case 'canvas': return 'Canvas';
    case 'spacer': return 'Space';
    case 'text': {
      if (node.source && node.source in SOURCE_LABELS) return SOURCE_LABELS[node.source];
      // A panel's Text reading a blank, with no words of its own.
      if (node.blank !== undefined && node.text === undefined) return 'Text';
      const t = String(node.text ?? '');
      return `Text “${t.length > 18 ? `${t.slice(0, 17)}…` : t}”`;
    }
    case 'value': {
      if (node.info !== undefined) return `${infoLabel(node)} value`;
      return node.role ? `${roleLabel(node.role)} value${ch}` : named ? `${named} value` : 'Value';
    }
    case 'toggle': return node.role === 'input' ? `Input button${ch}` : `Switch${ch}`;
    case 'slider': {
      const slider = SLIDERS.find(sl => sl.role === node.role);
      if (!slider && node.of !== undefined && node.of in SLIDER_OF_LABELS) return named ? `${named} ${SLIDER_OF_LABELS[node.of].toLowerCase()}` : SLIDER_OF_LABELS[node.of];
      return slider ? `${slider.label}${ch}` : 'Slider';
    }
    // Free tiles and panels only.
    case 'button': {
      const own = typeof node.name === 'string' && node.name ? node.name : undefined;
      if (node.go !== undefined) return own ?? (node.go === 'back' ? 'Back button' : `Button to ${String(node.go)}`);
      return own ?? (named ? `${named} button` : 'Button');
    }
    case 'stepper': return named ? `${named} stepper` : 'Stepper';
    case 'bar': {
      if (!node.role) return named ? `${named} bar` : 'Bar';
      return `${BARS.find(b => b.role === node.role)?.label ?? `${roleLabel(node.role)} bar`}${ch}`;
    }
    case 'icon': {
      if (!node.role) return 'Icon';
      return `${ICONS.find(i => i.role === node.role)?.label ?? `${roleLabel(node.role)} icon`}${ch}`;
    }
    case 'badge': {
      // Its own text wins over a role in the card (`expandDesign`), so here too.
      const t = String(node.text ?? '');
      if (t) return t.length > BADGE_LABEL_MAX ? `${t.slice(0, BADGE_LABEL_MAX - 1)}…` : t;
      if (node.info !== undefined) return `${infoLabel(node)} label`;
      return node.role ? `${roleLabel(node.role)} label${ch}` : 'Label';
    }
    default: return String((node as { type?: unknown }).type ?? '');
  }
}

export interface OutlineRow { path: string; depth: number; label: string; container: boolean }

/** Every node, depth-first in design order; the root is "Tile". */
export function outlineOf(design: TileDesign | undefined, names?: EntityNames): OutlineRow[] {
  const out: OutlineRow[] = [];
  const walk = (node: DesignNode, path: string, depth: number): void => {
    out.push({ path, depth, label: depth === 0 ? 'Tile' : nodeLabel(node, names), container: isContainer(node) });
    if (isContainer(node)) (node.children ?? []).forEach((c, i) => walk(c, child(path, i), depth + 1));
  };
  if (design?.root) walk(design.root, 'root', 0);
  return out;
}

/** The node at `path` and its ancestors, root first ("Tile › Row › Value");
 *  empty when the path is not in the design. */
export function crumbsOf(design: TileDesign | undefined, path: string, names?: EntityNames, page?: string): Array<{ path: string; label: string }> {
  if (!design || !nodeAt(design, path)) return [];
  const chain: string[] = [];
  for (let p: string | undefined = path; p !== undefined; p = parentOf(p)) chain.unshift(p);
  return chain.map((p, i) => ({ path: p, label: i === 0 ? rootName(design, page) : nodeLabel(nodeAt(design, p), names) }));
}

/** What the outline and the breadcrumb call the design's root: Panel on a
 *  panel, "Page · <title>" while one of its pages (`page`) is shown, else Tile. */
export function rootName(design: TileDesign | undefined, page?: string): string {
  if (design?.panel !== true) return 'Tile';
  const p = page && design.pages && Object.prototype.hasOwnProperty.call(design.pages, page) ? design.pages[page] : undefined;
  if (!p) return 'Panel';
  return `Page · ${typeof p.title === 'string' && p.title ? p.title : page}`;
}

/** The breadcrumb the workbench shows: the selection's crumbs, or — with
 *  nothing selected, which shows the Tile settings — the one crumb "Tile" with
 *  no path. Never empty while a design is open, so the crumb a person pressed
 *  is still there (and keeps focus) after it clears the selection. */
export function breadcrumb(design: TileDesign | undefined, selected: string | undefined, names?: EntityNames, page?: string): Array<{ path: string; label: string }> {
  if (!design) return [];
  const crumbs = selected ? crumbsOf(design, selected, names, page) : [];
  return crumbs.length ? crumbs : [{ path: '', label: rootName(design, page) }];
}

// ── settings ────────────────────────────────────────────────────────────────

const VALUE_ORDER: DesignRole[] = [
  'power', 'energy', 'brightness', 'temperature', 'humidity', 'battery', 'signal',
  'state', 'cover', 'climate', 'online', 'update',
];

const has = (roles: AvailableRoles, r: DesignRole): boolean =>
  (roles?.device as string[] ?? []).includes(r) || (roles?.channel as string[] ?? []).includes(r);

/** Roles a value can show: what the devices have, readings first. The node's own
 *  role is kept even when no device has it, so the choice shows what is set. */
export function valueRoles(roles: AvailableRoles, current?: DesignRole): DesignRole[] {
  const out = VALUE_ORDER.filter(r => has(roles, r));
  if (current && !out.includes(current)) out.push(current);
  return out;
}

/** Roles a toggle can drive: on/off and the input button, where the devices have them. */
export function toggleRoles(roles: AvailableRoles, current?: DesignRole): DesignRole[] {
  const out = (['state', 'input'] as DesignRole[]).filter(r => has(roles, r));
  if (current && !out.includes(current)) out.push(current);
  return out;
}

/** Roles a slider can drive: brightness, position, temperature, where the
 *  devices have them. The node's own role is kept, as for a value. */
export function sliderRoles(roles: AvailableRoles, current?: DesignRole): DesignRole[] {
  const out = SLIDERS.map(sl => sl.role).filter(r => has(roles, r));
  if (current && !out.includes(current)) out.push(current);
  return out;
}

/** Roles a bar can show: the readings with a natural range (`BARS`), where the
 *  devices have them. The node's own role is kept, as for a value. */
export function barRoles(roles: AvailableRoles, current?: DesignRole): DesignRole[] {
  const out = BARS.map(b => b.role).filter(r => has(roles, r));
  if (current && !out.includes(current)) out.push(current);
  return out;
}

/** Roles an icon can show the state of (`ICONS`), where the devices have them.
 *  The node's own role is kept. */
export function iconRoles(roles: AvailableRoles, current?: DesignRole): DesignRole[] {
  const out = ICONS.map(i => i.role).filter(r => has(roles, r));
  if (current && !out.includes(current)) out.push(current);
  return out;
}

/** The channels a part's Channel setting offers: 1 to the most any device of
 *  the chosen kinds has, plus the node's own when it is past those (YAML, or a
 *  device that went away), so the choice shows what is set. */
export function channelChoices(fleetMaxChannels: number, current?: number): number[] {
  const max = Number.isFinite(fleetMaxChannels) ? Math.max(0, Math.trunc(fleetMaxChannels)) : 0;
  const out = Array.from({ length: max }, (_, i) => i + 1);
  if (current !== undefined && Number.isInteger(current) && current > max) out.push(current);
  return out;
}

/** The patch the Channel setting makes: a channel number (1 or more) sets it;
 *  empty — "First" — or anything else clears it, which the card reads as 1. */
export function channelPatch(raw: string): Partial<DesignNode> {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  return { channel: t !== '' && Number.isInteger(v) && v >= 1 ? v : undefined };
}

const CHANNEL_ROLE_SET = new Set<string>(CHANNEL_ROLES);

/**
 * What the settings show for a part's channel. A part bound to a channel role
 * outside a per-channel block picks one (`pick`: First, i.e. unset, or 1…n);
 * inside a block it reads "each" and cannot be changed (`each`). Undefined for
 * a part with no role or a device role — and for a fleet whose devices have one
 * channel, where there is nothing to pick, unless the node already says one.
 */
export function channelSetting(node: DesignNode | undefined, inEach: boolean, roles: AvailableRoles | undefined):
  { kind: 'each' } | { kind: 'pick'; choices: number[]; value?: number } | undefined {
  if (!node || node.role === undefined || !CHANNEL_ROLE_SET.has(node.role) || isContainer(node)) return undefined;
  if (inEach) return { kind: 'each' };
  const choices = channelChoices(roles?.maxChannels ?? 0, node.channel);
  if (choices.length < 2 && node.channel === undefined) return undefined;
  return node.channel === undefined ? { kind: 'pick', choices } : { kind: 'pick', choices, value: node.channel };
}

/** The patch a Reads / Drives choice makes: the role, and — for a role of the
 *  whole device — no channel, which only a channel role may carry. */
export function rolePatch(node: DesignNode | undefined, role: DesignRole): Partial<DesignNode> {
  return node?.channel !== undefined && DEVICE_ROLE_SET.has(role) ? { role, channel: undefined } : { role };
}

/** What a slider's Min / Max fields show as their default, by role: the card
 *  draws brightness and a cover's position over 0–100, and a thermostat over its
 *  own range (`sliderRange` in render.ts). */
export function sliderBoundDefault(role: DesignRole | undefined, key: 'min' | 'max'): string {
  if (role === 'climate') return "The thermostat's own";
  return key === 'min' ? '0' : '100';
}

/** The patch a slider's Min or Max field makes: a number sets it, an empty or
 *  unreadable field clears it (back to the default). */
export function sliderBoundPatch(key: 'min' | 'max', raw: string): Partial<DesignNode> {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  return { [key]: t === '' || !Number.isFinite(v) ? undefined : v };
}

/** The patch a bar's Min or Max field makes — the slider's rule: a number sets
 *  it, an empty or unreadable field clears it (back to the card's 0–100). */
export const barBoundPatch = sliderBoundPatch;

/**
 * The read-only line the settings show for a text node with no `source` that is
 * bound to a role or a fixed entity — only YAML writes one. Its Shows / Text
 * fields would call it "Own text" and an edit there would lose what the binding
 * means, so they are not offered. Undefined for an ordinary text node.
 */
export function textBindingNote(n: DesignNode): string | undefined {
  if (n?.type !== 'text' || n.source !== undefined) return undefined;
  if (n.role !== undefined) return `Reads ${roleLabel(n.role)}. Edit it in YAML.`;
  if (n.entity !== undefined) return `Reads a fixed entity, ${n.entity}. Edit it in YAML.`;
  return undefined;
}

/** What a text part's Shows offers: a device design's four; a free design's
 *  Own text alone, since a free tile belongs to no device — and before it, on
 *  a hand-written Text that shows the device's name, room or model (`current`),
 *  that, so the setting says what the part shows (`freeTextNote` says why it
 *  is wrong there). */
export function textShowsChoices(free: boolean, current?: string): Array<{ value: string; label: string }> {
  const own = { value: 'own', label: 'Own text' };
  const all = [{ value: 'name', label: 'Device name' }, { value: 'area', label: 'Room' }, { value: 'model', label: 'Model' }, own];
  if (!free) return all;
  const kept = all.find(c => c.value === current && c !== own);
  return kept ? [kept, own] : [own];
}

/** Under Shows, on a free design's Text that shows something of a device: the
 *  validator's reason in the designer's words, and the fix. */
export function freeTextNote(free: boolean, source: string | undefined): string | undefined {
  if (!free || source === undefined) return undefined;
  const label = textShowsChoices(false).find(c => c.value === source && c.value !== 'own')?.label;
  return label ? `${label} comes from a device, and a free tile belongs to none. Choose Own text to fix this.` : undefined;
}

/** Preview's captions for a free design: the tile at the card's width, and
 *  under the 150 px one. */
export const FREE_PREVIEW_CAPTION = 'As it shows in Special tiles.';
export const FREE_PREVIEW_NARROW = 'On a 150 px tile.';

/** A free design: `free` (or `panel`, which implies it) is the boolean true,
 *  valid or not — what the card reads (`compiledFor`'s `free`). It belongs to
 *  no device. */
export function isFree(design: unknown): boolean {
  if (!design || typeof design !== 'object') return false;
  const d = design as { free?: unknown; panel?: unknown };
  return d.free === true || d.panel === true;
}

/** What a design-level key a free tile cannot have is called, for `designErrorText`. */
const FREE_KEYS: Readonly<Record<string, string>> = { applies_to: 'device kinds', own_only: '"Only on" setting', states: 'states' };

/**
 * The line under the workbench tile for a design that fails the validator.
 * For a free design whose first error is a part that reads a device (a role, a
 * channel, the device's name, or a part only a device has), that part by its
 * outline name; for a key only a device design has, the key; anything else, and
 * every device design, `designErrorLine` as before. Never a path.
 */
export function designErrorText(design: TileDesign | undefined, errors: ReadonlyArray<{ path: string; message: string }>,
  names?: EntityNames): string {
  const e = errors[0];
  // The part: the error's path, less its trailing keys (`.role`, `.style.gap`).
  // (The validator writes `root.children[1].role`; the designer's paths are `root.children.1`.)
  const path = e ? e.path.replace(/\[(\d+)\]/g, '.$1').replace(/(\.(?!children\b)[a-z_]+)+$/, '') : '';
  // The root is the tile itself, not a part to remove.
  const node = design && /^root(\.children\.\d+)+$/.test(path) ? nodeAt(design, path) : undefined;
  const line = () => designErrorLine(errors, node ? nodeLabel(node, names) : undefined);
  if (!isFree(design) || !e) return line();
  const head = errors.length > 1 ? `${errorHead(errors.length)}. The first:` : `${errorHead(1)}:`;
  if (Object.prototype.hasOwnProperty.call(FREE_KEYS, e.path) && /free tile/.test(e.message)) {
    return `${head} a free tile has no ${FREE_KEYS[e.path]}. Remove ${e.path} in YAML to fix this.`;
  }
  if (!/free tile/.test(e.message) || !/role|channel|cannot show the device|cannot hold/.test(e.message)) return line();
  if (!node) return designErrorLine(errors);
  return `${head} ${nodeLabel(node, names)} reads a device, and a free tile belongs to none. Remove it to fix this.`;
}

export type Direction = 'row' | 'column' | 'grid';

const DIRECTIONS = new Set<string>(['row', 'column', 'grid']);

/** What the Direction setting offers a row, a column or a grid: side by side (a
 *  row), stacked (a column) or a grid. Undefined for every other node — an
 *  `each` is not turned into a line here. */
export function directionOf(node: DesignNode | undefined): Direction | undefined {
  return node && DIRECTIONS.has(node.type) ? node.type as Direction : undefined;
}

/** How many columns a new grid gets — the palette's Grid has the same. */
const NEW_GRID_COLUMNS = 2;

/**
 * The design with the row, column or grid at `path` turned into `to`, keeping
 * its children and style: one edit, through `updateNode`, so it ends in
 * `validateDesign`. Becoming a grid sets `columns: 2` when the node has none;
 * leaving a grid drops `columns`, which only a grid reads. Refused for any other
 * node; the same direction gives the same design back.
 */
export function setDirection(design: TileDesign, path: string, to: Direction): EditResult {
  const node = nodeAt(design, path);
  if (!node) return updateNode(design, path, {});   // the model's "gone"
  if (!directionOf(node)) return { ok: false, reason: 'Only a row, a column or a grid can change direction.' };
  if (!DIRECTIONS.has(to)) return { ok: false, reason: 'A direction is side by side, stacked or a grid.' };
  if (node.type === to) return { ok: true, design, path };
  const patch: Partial<DesignNode> = { type: to };
  if (to === 'grid') { if (node.columns === undefined) patch.columns = NEW_GRID_COLUMNS; }
  else patch.columns = undefined;
  return updateNode(design, path, patch);
}

/** What a grid's Columns field shows when the grid has none: the card draws
 *  one column then (`boxStyle` in render.ts). */
export const GRID_COLUMNS_DEFAULT = 1;

/** The patch a grid's Columns field makes: a whole number from 1 to 6 (rounded,
 *  and clamped into that range); an empty or unreadable field clears it. */
export function gridColumnsPatch(raw: string): Partial<DesignNode> {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  return { columns: t === '' || !Number.isFinite(v) ? undefined : Math.max(1, Math.min(6, Math.round(v))) };
}

/** The patch that sets (or, with undefined, clears) one style key of a node. */
export function stylePatch<K extends keyof DesignStyle>(
  node: DesignNode, key: K, value: DesignStyle[K] | undefined,
): Partial<DesignNode> {
  const style: Record<string, unknown> = { ...(node?.style ?? {}) };
  if (value === undefined || value === null || (value as unknown) === '') delete style[key];
  else style[key] = value;
  return { style: Object.keys(style).length ? (style as DesignStyle) : undefined };
}

const WEIGHTS: ReadonlyArray<{ value: NonNullable<DesignStyle['weight']>; label: string }> = [
  { value: 'normal', label: 'Normal' }, { value: 'medium', label: 'Medium' }, { value: 'bold', label: 'Bold' },
];
const WEIGHT_ON = new Set(['text', 'value', 'badge']);

/** The Weight choices a part offers: Normal, Medium, Bold on what draws text
 *  (a text, a value, a Label); none elsewhere. */
export function weightChoices(node: Pick<DesignNode, 'type'> | undefined): ReadonlyArray<{ value: NonNullable<DesignStyle['weight']>; label: string }> {
  return node && WEIGHT_ON.has(node.type) ? WEIGHTS : [];
}

/** Show icon is offered on a value bound to a role — the icon is the role's. */
export function iconOffered(node: DesignNode | undefined): boolean {
  return node?.type === 'value' && node.role !== undefined;
}

/** Show icon on or off: on sets `icon: true`, off removes the key (so a design
 *  that never had one gains nothing); never set where it is not offered. */
export function iconPatch(node: DesignNode | undefined, on: boolean): Partial<DesignNode> {
  return on && iconOffered(node) ? { icon: true } : { icon: undefined };
}

const SHAPES: ReadonlyArray<{ value: NonNullable<DesignNode['shape']>; label: string }> = [
  { value: 'switch', label: 'Switch' }, { value: 'button', label: 'Round button' }, { value: 'pill', label: 'Pill' },
];

/** A toggle's Shape choices. Switch is what a toggle with no `shape` draws. An
 *  input (press) toggle is never on, so a Pill would always read "Off": it is
 *  left out there — unless the toggle already is one (YAML), so the choice
 *  shows what is set rather than changing it unseen. */
export function shapeChoices(node: Pick<DesignNode, 'role' | 'shape'> | undefined): ReadonlyArray<{ value: NonNullable<DesignNode['shape']>; label: string }> {
  return node?.role === 'input' && node.shape !== 'pill' ? SHAPES.filter(s => s.value !== 'pill') : SHAPES;
}

/** The patch a Shape choice makes: Switch (the default) removes the key, so a
 *  design that never had one gains nothing; Round button and Pill set it. */
export function shapePatch(raw: string): Partial<DesignNode> {
  return { shape: raw === 'button' || raw === 'pill' ? raw : undefined };
}

/** A slider's Thickness choices. The select's own Default (the browser's track)
 *  clears the key. */
export const thicknessChoices: ReadonlyArray<{ value: NonNullable<DesignNode['thickness']>; label: string }> = [
  { value: 's', label: 'Thin' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Thick' },
];

/** Each tile number's range: the validator's own. */
const TILE_RANGES: Record<'radius' | 'padding' | 'min_height' | 'span', [number, number]> = {
  ...TILE_NUMBERS, span: [1, MAX_TILE_SPAN],
};

/** The patch a Tile setting's number field makes — the Columns rule: a number is
 *  rounded and clamped into the field's range (radius and padding 0–32, minimum
 *  height 0–400, width 1–4); an empty or unreadable field clears it. */
export function tileNumberPatch(key: 'radius' | 'padding' | 'min_height' | 'span', raw: string): Partial<DesignTile> {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  const [lo, hi] = TILE_RANGES[key];
  return { [key]: t === '' || !Number.isFinite(v) ? undefined : Math.max(lo, Math.min(hi, Math.round(v))) };
}

/** How many columns the grid the device's tile sits in has, as the card reads
 *  the Container cascade with its rooms shown: the room's own (`area_styles`, an
 *  unassigned device's under 'No Area'), else the card's, else the card's
 *  default 3. A view's columns are not known here. */
export function spanColumns(config: Config | undefined, area: string | undefined): number {
  const room = config?.area_styles?.[area || 'No Area'] as { columns?: number } | undefined;
  return room?.columns ?? config?.columns ?? 3;
}

/** The line under Width in columns when the room has fewer columns than it asks
 *  for (`tileLook` clamps the span to them); undefined when it fits. */
export function spanNote(span: number | undefined, columns: number): string | undefined {
  if (span === undefined || !Number.isFinite(columns) || span <= columns) return undefined;
  return `This room has ${columns} ${columns === 1 ? 'column' : 'columns'}, so the tile is ${columns} wide here.`;
}

/** The line under the workbench tile for a design wider than one column. The
 *  workbench draws the tile one cell wide (it is for editing the inside); the
 *  preview draws it across two. `N` is the span after the room's clamp; nothing
 *  when that leaves one column, or no width is set. */
export function spanBenchNote(span: number | undefined, columns: number): string | undefined {
  if (span === undefined || !Number.isFinite(span) || span < 2) return undefined;
  const n = Math.min(Math.round(span), Number.isFinite(columns) ? Math.max(1, Math.floor(columns)) : 1);
  return n >= 2 ? `On the dashboard this tile is ${n} columns wide. See Preview.` : undefined;
}

// ── what the chosen device lacks ────────────────────────────────────────────

const DEVICE_ROLE_SET = new Set<string>(DEVICE_ROLES);

export interface MissingPart {
  path: string; role: DesignRole; label: string;
  /** Set when what is missing is the part's fixed channel itself: the device has
   *  fewer channels than that. */
  channel?: number;
}

/**
 * The parts bound to a role this device does not have, in design order — the
 * ones the card leaves out of its tile (`expandDesign` drops a node whose role
 * does not resolve). A channel role reads `channel` (channel 1 when absent);
 * inside an `each` it counts as there when any channel has it, since the card
 * draws it on those. A fixed channel past the device's last is listed with
 * `channel`, so the line can say the channel is missing rather than the reading.
 * Parts that read a fixed entity, and containers, are never listed.
 */
export function missingFor(design: TileDesign | undefined, roles: ResolvedRoles | undefined): MissingPart[] {
  const out: MissingPart[] = [];
  if (!design?.root || !roles) return out;
  const chs = roles.channels ?? [];
  const there = (role: DesignRole, channel: number | undefined, inEach: boolean): boolean => {
    if (DEVICE_ROLE_SET.has(role)) return !!roles.device?.[role as DeviceRole];
    if (inEach) return chs.some(c => !!c?.[role as ChannelRole]);
    return !!chs[(channel ?? 1) - 1]?.[role as ChannelRole];
  };
  const walk = (node: DesignNode, path: string, inEach: boolean): void => {
    if (!node || typeof node !== 'object') return;
    // A canvas is not a container here (no drop boxes, no Direction), but its
    // parts are parts like any other.
    if (isContainer(node) || node.type === 'canvas') {
      (node.children ?? []).forEach((c, i) => walk(c, child(path, i), inEach || node.type === 'each'));
      return;
    }
    if (node.role !== undefined && !there(node.role, node.channel, inEach)) {
      const m: MissingPart = { path, role: node.role, label: nodeLabel(node) };
      if (!inEach && !DEVICE_ROLE_SET.has(node.role) && node.channel !== undefined && node.channel > chs.length) m.channel = node.channel;
      out.push(m);
    }
  };
  walk(design.root, 'root', false);
  return out;
}

const orList = (xs: string[]): string =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs[0];

/** The line under the workbench tile naming what the device lacks — channels it
 *  does not have, then readings — and the parts the card leaves out for it;
 *  undefined when nothing is missing. */
export function missingLine(design: TileDesign | undefined, roles: ResolvedRoles | undefined, deviceName: string): string | undefined {
  const parts = missingFor(design, roles);
  if (!parts.length) return undefined;
  const channels = [...new Set(parts.filter(p => p.channel !== undefined).map(p => p.channel!))].sort((a, b) => a - b);
  const readings = [...new Set(parts.filter(p => p.channel === undefined).map(p => roleLabel(p.role)))];
  const lacks: string[] = [];
  if (channels.length) lacks.push(`channel ${orList(channels.map(String))}`);
  if (readings.length) lacks.push(`${orList(readings)} reading`);
  const left = [...new Set(parts.map(p => p.label))];
  return `${deviceName || 'This device'} has no ${lacks.join(' and no ')}, so the card leaves out: ${left.join(', ')}.`;
}

// ── parts that read a fixed entity ──────────────────────────────────────────

/** Every `entity` the design names, in tree order, once each — the parts that
 *  read a sensor by id rather than by role. A canvas's parts included. */
export function fixedEntities(design: TileDesign | undefined): string[] {
  const out: string[] = [];
  const walk = (node: DesignNode | undefined): void => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.entity === 'string' && !out.includes(node.entity)) out.push(node.entity);
    for (const c of node.children ?? []) walk(c);
  };
  walk(design?.root);
  return out;
}

/** A `sensor` or `binary_sensor` id: what the notes call a sensor. */
const isSensorId = (id: string): boolean => id.startsWith('sensor.') || id.startsWith('binary_sensor.');

/** Who a design's fixed entities belong to. `owners` are the devices that hold
 *  them, once each, in design order; `unknown` the entities no device on this
 *  card holds; `sensorsOnly` whether every one is a sensor or binary sensor (the
 *  notes then say "sensors", else "entities"); `owner` the one device the design
 *  fits — only when there is exactly one owner and nothing unknown; `ownOnly`
 *  the design's `own_only` as it is (true, false, or absent). */
export interface DesignTie<D> {
  ids: string[];
  owners: D[];
  unknown: string[];
  sensorsOnly: boolean;
  owner?: D;
  ownOnly?: boolean;
}

/** `DesignTie` from the owners already looked up (`entityOwners` over every
 *  discovered device — the workbench, Preview and Use on all ask this way). */
export function designTie<D>(design: TileDesign | undefined, owners: ReadonlyMap<string, D>): DesignTie<D> {
  const ids = fixedEntities(design);
  const list: D[] = [];
  const unknown: string[] = [];
  for (const id of ids) {
    const d = owners.get(id);
    if (d === undefined) unknown.push(id);
    else if (!list.includes(d)) list.push(d);
  }
  const own = design?.own_only;
  return { ids, owners: list, unknown, sensorsOnly: ids.every(isSensorId),
    owner: list.length === 1 && !unknown.length ? list[0] : undefined,
    ...(typeof own === 'boolean' ? { ownOnly: own } : {}) };
}

/** The device Preview shows the design on alone, and opens Use on's list
 *  with: the one owner, unless the design says `own_only: false` (then it is
 *  meant for every tile it is on, and Preview picks as for any design). */
export function tiedTo<D>(tie: DesignTie<D>): D | undefined {
  return tie.ownOnly === false ? undefined : tie.owner;
}

/** The owners of the design's fixed entities among `devices` (`entityOwners`). */
export function entityOwnersOf<D extends HADevice>(design: TileDesign | undefined, devices: readonly D[]): Map<string, D> {
  return entityOwners(fixedEntities(design), devices) as Map<string, D>;
}

/** `designTie` over a list of devices: the one owner lookup. */
export function tieOf<D extends HADevice>(design: TileDesign | undefined, devices: readonly D[]): DesignTie<D> {
  return designTie(design, entityOwnersOf(design, devices));
}

/** The one device the design's fixed entities belong to (`DesignTie.owner`):
 *  undefined with none, with two or more, or with one no device holds. */
export function designOwner<D extends HADevice>(design: TileDesign | undefined, devices: readonly D[]): D | undefined {
  return tieOf(design, devices).owner;
}

/** The design with `own_only` kept in step with its fixed entities, changing
 *  only what the designer may: an absent key becomes `true` when every fixed
 *  entity belongs to one device found on this card (`DesignTie.owner`); `true`
 *  is removed only when the design holds no fixed entity. An explicit `false`
 *  is the user's choice (the Tile settings' checkbox) and is never changed, nor
 *  is anything the card cannot judge here — an owner not on this card, or
 *  entities of two or more devices: the key stays as it is, present or absent.
 *  A free design is handed back as it is: it belongs to no device, and the
 *  validator refuses `own_only` on one.
 *  The same object when nothing changes, so a caller can tell "no edit" by
 *  identity. */
export function withOwnOnly<D>(design: TileDesign, tie: DesignTie<D>): TileDesign {
  if (design.free === true || design.panel === true) return design;
  if (!tie.ids.length) {
    if (design.own_only !== true) return design;
    const { own_only: _drop, ...rest } = design;
    return rest as TileDesign;
  }
  if ('own_only' in design) return design;
  return tie.owner !== undefined ? { ...design, own_only: true } : design;
}

/** The Tile settings' checkbox for a design that reads fixed entities:
 *  "Only on <owner>" ("Only on the device whose sensors it reads" when there is
 *  no one owner on this card), ticked for `own_only: true` — and for an absent
 *  key with one owner, which the designer writes as `true` on the next edit or
 *  Save —, with the line under it. Undefined for a design with none. */
export function ownOnlyChoice(tie: DesignTie<{ name: string }>): { label: string; on: boolean; note: string } | undefined {
  if (!tie.ids.length) return undefined;
  const on = tie.ownOnly === true || (tie.ownOnly === undefined && tie.owner !== undefined);
  return {
    label: tie.owner ? `Only on ${tie.owner.name}` : 'Only on the device whose sensors it reads',
    on,
    note: on ? OWN_ONLY_ON_NOTE : OWN_ONLY_OFF_NOTE,
  };
}
export const OWN_ONLY_ON_NOTE = 'Other devices skip this design.';
export const OWN_ONLY_OFF_NOTE = 'Every tile this design is on shows these readings.';

/** The checkbox's edit: `own_only` set to what it now says, one undo step. */
export function ownOnlyEdit(design: TileDesign, on: boolean): EditResult {
  return { ok: true, design: { ...design, own_only: on } };
}

/** True when `b` is `a` with only `own_only` set, changed or removed — the
 *  shallow copy `withOwnOnly` makes, every other field the same object. What
 *  the workbench reads as its own edit handed back. */
export function sameApartFromOwnOnly(a: TileDesign | undefined, b: TileDesign | undefined): boolean {
  if (!a || !b || a === b) return a === b && !!a;
  const keys = (d: TileDesign) => Object.keys(d).filter(k => k !== 'own_only');
  const ka = keys(a), kb = keys(b);
  return ka.length === kb.length && ka.every(k => (a as unknown as Record<string, unknown>)[k] === (b as unknown as Record<string, unknown>)[k]);
}

/** "X", "X and Y", "X, Y and others". */
function ownerList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} and others`;
}

/** The line under the workbench tile (and above Use on's choices, and in
 *  Preview for two owners) for a design that reads entities by id. One owner:
 *  it fits that device only; one entity and no device found: it fits one
 *  device, by name; two or more found on no device: that no device here has
 *  them (they may be of two), and every tile shows their readings; two or more
 *  owners (an entity no device holds counts as "a device not on this card"):
 *  every tile shows their readings. "sensors" when every one is a sensor, else
 *  "entities". Undefined for a design with none. */
export function tiedNote(tie: DesignTie<{ name: string }>): string | undefined {
  if (!tie.ids.length) return undefined;
  const what = tie.sensorsOnly ? 'sensors' : 'entities';
  if (tie.owner) {
    return tie.ownOnly === false ? `This design shows ${tie.owner.name}'s readings on every tile it is on.`
      : `This design reads ${tie.owner.name}'s own ${what}, so it fits that device only.`;
  }
  // Marked to draw on its owner only, with no one owner here to draw on.
  if (tie.ownOnly === true) {
    if (tie.owners.length >= 2) {
      return `This design reads ${what} of ${ownerList(tie.owners.map(o => o.name))} and is set to draw only on the device they belong to, `
        + 'so every tile skips it. Untick "Only on the device whose sensors it reads" in the Tile settings to show it.';
    }
    if (!tie.owners.length) return `This design draws only on the device whose ${what} it reads, which is not on this card, so every tile here skips it.`;
    return `This design draws only on the device whose ${what} it reads. Some of them are on no device on this card, so ${tie.owners[0].name} may skip it too.`;
  }
  if (!tie.owners.length && tie.unknown.length > 1) return `This design reads ${what} that no device on this card has, so every tile it is on shows those readings.`;
  if (!tie.owners.length) return `This design reads ${what} by name, so it fits one device only.`;
  const names = tie.owners.map(o => o.name).concat(tie.unknown.length ? ['a device not on this card'] : []);
  return `This design reads ${what} of ${ownerList(names)}, so every tile it is on shows those readings.`;
}

/** Preview's caption for a design that reads entities by id: on its one owner
 *  ("Shown on X only…"), or — the owner outside the design's kinds — that the
 *  design does not apply there; for an owner not on this card, that every tile
 *  shows the same reading (two or more entities: that no device here has them);
 *  for two or more owners, and for a design whose `own_only` says otherwise
 *  (false with one owner, true with none), `tiedNote`. Undefined with none. */
export function previewTieNote(tie: DesignTie<{ name: string }>, ownerInKinds: boolean): string | undefined {
  if (!tie.ids.length) return undefined;
  const what = tie.sensorsOnly ? 'sensors' : 'entities';
  if (tie.owner && tie.ownOnly === false) return tiedNote(tie);
  if (!tie.owner && tie.ownOnly === true) return tiedNote(tie);
  if (tie.owner) {
    return ownerInKinds ? `Shown on ${tie.owner.name} only: this design reads its own ${what}.`
      : `Shown on ${tie.owner.name} only, whose ${what} it reads. This design does not apply to ${tie.owner.name}'s kind, so the card draws its normal tile.`;
  }
  if (!tie.owners.length) {
    if (tie.unknown.length > 1) return `No device on this card has the ${what} this design reads, so every tile here shows those same readings.`;
    return `The device whose ${what} this design reads is not on this card, so every tile here shows that same reading.`;
  }
  return tiedNote(tie);
}

/** Why Preview's pins do nothing while a design is shown on its owner alone. */
export function pinsTiedText(ownerName: string): string {
  return `Pins do not apply: this design is shown on ${ownerName} only.`;
}

/**
 * The line under the workbench tile when the device on it is not the one a
 * part's entity belongs to: "CPU load value reads a sensor of Borðtölva." — one
 * sentence per owner, in design order; for an entity no device has, that it is
 * not this device's. The card still draws such a part (it reads the entity
 * wherever the tile is), so this is said, not refused. Undefined with no device
 * or nothing foreign.
 */
export function foreignSensorNote(design: TileDesign | undefined, device: { name: string; entities?: ReadonlyArray<{ entity_id: string }> } | undefined,
  owners: ReadonlyMap<string, { name: string }>, names?: EntityNames): string | undefined {
  if (!design?.root || !device) return undefined;
  const own = new Set((device.entities ?? []).map(e => e.entity_id));
  const byOwner = new Map<string, string[]>();
  const kinds = new Map<string, string[]>();
  const walk = (node: DesignNode | undefined): void => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.entity === 'string' && !own.has(node.entity)) {
      const key = owners.get(node.entity)?.name ?? '';
      kinds.set(key, [...(kinds.get(key) ?? []), node.entity]);
      const label = nodeLabel(node, names);
      const list = byOwner.get(key) ?? [];
      if (!list.includes(label)) list.push(label);
      byOwner.set(key, list);
    }
    for (const c of node.children ?? []) walk(c);
  };
  walk(design.root);
  if (!byOwner.size) return undefined;
  const and = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  return [...byOwner].map(([owner, labels]) => {
    const sensors = (kinds.get(owner) ?? []).every(isSensorId);
    const verb = labels.length > 1 ? (sensors ? 'read sensors' : 'read entities') : (sensors ? 'reads a sensor' : 'reads an entity');
    return owner ? `${and(labels)} ${verb} of ${owner}.` : `${and(labels)} ${verb} that ${labels.length > 1 ? 'are' : 'is'} not ${device.name}'s.`;
  }).join(' ');
}

/** What a fixed-entity value's or bar's Reads offers: the device's sensors (a
 *  bar's, `numeric`, only those with a number), and the part's own entity when
 *  it is not one of them, so the choice shows what is set and can be swapped —
 *  by its name (`names`) when it is the device's own (`own`; a reading a role
 *  also reads), else by id (gone, or another device's). */
export function readsChoices(sensors: readonly DeviceSensor[], current: string,
  opts: { numeric?: boolean; own?: ReadonlySet<string>; names?: EntityNames } = {}): Array<{ value: string; label: string }> {
  const out = (sensors ?? []).filter(s => !opts.numeric || s.numeric || s.entityId === current).map(s => ({ value: s.entityId, label: s.label }));
  if (current && !out.some(o => o.value === current)) {
    out.push({ value: current, label: (opts.own?.has(current) ? opts.names?.get(current) : undefined) ?? current });
  }
  return out;
}

/** The settings line for a fixed-entity part inside a Per channel block: each
 *  repeat reads the same entity. Undefined elsewhere. */
export function readsNote(node: DesignNode | undefined, inEach: boolean): string | undefined {
  return inEach && node && node.entity !== undefined && node.role === undefined
    ? 'Every channel shows this same reading: a sensor has no channel.' : undefined;
}

// ── the workbench's card ────────────────────────────────────────────────────

/** Keys of the user's config that would put something other than the one tile
 *  on the workbench, or hide the device. */
const DROPPED: ReadonlyArray<string> = [
  'views', 'header_cards', 'footer_cards', 'area_cards', 'areas', 'hidden_devices', 'favorites', 'design', 'special_tiles',
];

/**
 * The config of the workbench's card: the user's own (so the tile has their
 * theme, style and device settings), narrowed to one device with no header,
 * attention, rooms, views, pins or embedded cards, and with the draft as the
 * device's only design. Never written back anywhere.
 */
export function benchConfig(config: Config | undefined, deviceId: string, design: TileDesign): Config {
  // The workbench draws the draft on whichever device is chosen, its owner or
  // not (the tile's notes say whose sensors it reads), so `own_only` is not
  // sent to its card: there it would draw the normal tile instead.
  let drawn = design;
  if ('own_only' in design) { const { own_only: _o, ...rest } = design; drawn = rest as TileDesign; }
  const c = narrowed(config, [deviceId], drawn);
  const styles = objectOr(c.device_styles);
  return {
    ...c,
    device_styles: { ...styles, [deviceId]: { ...objectOr(styles[deviceId]), design: DRAFT_ID } },
  } as unknown as Config;
}

/** The device id the workbench's card gives a free tile's parts: its first
 *  special tile's (`data-d="special:0"`), which hit-testing keys on. */
export const FREE_BENCH_ID = 'special:0';

/** The one view `benchConfigFree` gives its card: every device filtered out of
 *  the view (an entity pattern nothing matches) and Special tiles shown. */
export const FREE_BENCH_VIEW = Object.freeze({
  id: 'hdd_free_tile', name: 'Free tile', filter: Object.freeze({ entity_id_pattern: '(?!)' }), show_special: true,
});

/** The user's card-wide device filters, kept on a free tile's card so its house
 *  info counts the devices the dashboard counts. */
const CARD_FILTERS: ReadonlyArray<string> = ['devices', 'areas', 'hidden_devices', 'show_offline'];

/** True when any part of the design reads a house info item (`info`). */
export function hasInfoPart(design: TileDesign | undefined): boolean {
  const todo: unknown[] = [design?.root];
  while (todo.length) {
    const n = todo.pop();
    if (!n || typeof n !== 'object') continue;
    const node = n as { info?: unknown; children?: unknown };
    if (node.info !== undefined) return true;
    if (Array.isArray(node.children)) todo.push(...node.children);
  }
  return false;
}

/**
 * The config of the workbench's card for a free design: the same narrowing as
 * `benchConfig` (the user's theme and style kept; no header, attention, rooms,
 * pins or embedded cards), and the draft as the one free tile
 * (`special_tiles: [{ design: '__draft' }]`; the user's own special tiles are not
 * drawn).
 *
 * A draft with no house info part gets no device at all — `areas: []`, since
 * `devices: []` is no gate — so nothing in the house redraws the card but the
 * entities the draft names.
 *
 * A draft with one (`hasInfoPart`) keeps the user's discovery and card-wide
 * filters (`devices`, `areas`, `hidden_devices`, `show_offline`), so the part
 * reads the fleet the dashboard reads; the devices are kept off the card by one
 * view (`FREE_BENCH_VIEW`) that filters every device out and shows Special
 * tiles. One view draws no tabs, and a view showing Special tiles draws no "No
 * devices found." or empty-view line, with devices or without. That card
 * follows the fleet's state changes as the dashboard does.
 *
 * Never written back anywhere.
 */
export function benchConfigFree(config: Config | undefined, design: TileDesign): Config {
  const c = narrowed(config, [], design);
  if (!hasInfoPart(design)) {
    delete c.devices;
    return { ...c, areas: [], special_tiles: [{ design: DRAFT_ID }] } as unknown as Config;
  }
  const user = (config ?? {}) as Record<string, unknown>;
  for (const k of CARD_FILTERS) {
    if (user[k] !== undefined) c[k] = user[k]; else delete c[k];
  }
  delete c.default_view;
  return {
    ...c,
    views: [{ ...FREE_BENCH_VIEW, filter: { ...FREE_BENCH_VIEW.filter } }],
    special_tiles: [{ design: DRAFT_ID }],
  } as unknown as Config;
}

/**
 * The config of a Preview card for a free design: `benchConfigFree`'s — the
 * draft as the one free tile, never the user's own `special_tiles`, no device tile.
 * `narrow`, for the 150 px tile, draws the draft without its `tile.span`: that
 * tile is one column (the card would clamp it to the one column anyway; this
 * says so rather than relying on it). Never written back anywhere.
 */
export function previewConfigFree(config: Config | undefined, design: TileDesign, o: { narrow: boolean }): Config {
  if (!o.narrow || design?.tile?.span === undefined) return benchConfigFree(config, design);
  const tile: Record<string, unknown> = { ...design.tile };
  delete tile.span;
  const one: TileDesign = { ...design };
  if (Object.keys(tile).length) one.tile = tile as DesignTile; else delete one.tile;
  return benchConfigFree(config, one);
}

const objectOr = (v: unknown): Record<string, unknown> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});

/** The user's config without what `DROPPED` names, showing only `devices`, with
 *  no chrome and the draft as the only design. Shared by both cards, so the
 *  workbench tile and the preview cannot disagree about what is turned off. */
function narrowed(config: Config | undefined, devices: string[], design: TileDesign): Record<string, unknown> {
  const c: Record<string, unknown> = { ...(config ?? {}) };
  for (const k of DROPPED) delete c[k];
  return {
    ...c,
    devices: [...devices],
    show_offline: true,
    show_header: false,
    show_attention: false,
    show_firmware_summary: false,
    show_rooms: false,
    show_collapse_all: false,
    columns: 1,
    designs: { [DRAFT_ID]: design },
  };
}

/** `map` with the `design` key taken out of every block, keeping the rest. */
function withoutDesigns(map: unknown): Record<string, unknown> | undefined {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return map as undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(map as Record<string, unknown>)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && 'design' in v) {
      const rest = { ...(v as Record<string, unknown>) };
      delete rest.design;
      out[k] = rest;
    } else out[k] = v;
  }
  return out;
}

/** The preview's columns while the draft is wider than one column. */
export const PREVIEW_WIDE_COLUMNS = 2;
/** The draft without its span, which the preview's other devices draw. */
export const DRAFT_ONE_ID = '__draft_one';

/** True when the preview draws the draft wide (two columns, the first tile
 *  spanning): its `tile.span` is 2 or more. `previewConfig` and the preview's
 *  caption both ask this, so they cannot disagree. */
export function previewWide(design: TileDesign | undefined): boolean {
  const span = design?.tile?.span;
  return typeof span === 'number' && span >= 2;
}

/** The preview's caption while it draws the draft wide; undefined otherwise.
 *  `name` is the device whose tile is drawn wide — the first one `previewConfig`
 *  is given, which the card may draw anywhere in its own order. */
export function previewSpanNote(design: TileDesign | undefined, name?: string): string | undefined {
  if (!previewWide(design)) return undefined;
  return `${name?.trim() || 'One tile'} shows the width. The others are one column wide for comparison.`;
}

/**
 * The config of the preview's card: the same narrowing as `benchConfig`, over
 * several devices, with the draft at the card rung. Every `design` a device,
 * type or room block sets is taken out, so none of them can outrank the draft;
 * the rest of those blocks (colours, tile styles, input actions) stays. A device
 * the draft does not fit therefore draws its normal tile, as on the dashboard.
 * Never written back anywhere.
 *
 * A draft wider than one column (`tile.span` 2 or more) is drawn on a card of
 * two columns (`PREVIEW_WIDE_COLUMNS`), else one as before. Since every preview
 * tile draws the draft, a span on all of them would only stack full-width tiles,
 * so the first device keeps the draft as it is and the others draw it without
 * its span (`DRAFT_ONE_ID`, through the card rung; the first device's own rung
 * names the draft): the wide tile among normal ones. A span of 3 or 4 shows as 2,
 * as the card itself does at that width.
 */
export function previewConfig(config: Config | undefined, deviceIds: string[], design: TileDesign): Config {
  const c = narrowed(config, deviceIds, design);
  for (const k of ['device_styles', 'profile_styles', 'area_styles']) {
    if (k in c) c[k] = withoutDesigns(c[k]);
  }
  if (!previewWide(design)) return { ...c, design: DRAFT_ID } as unknown as Config;
  const tile: Record<string, unknown> = { ...design.tile };
  delete tile.span;
  const one: TileDesign = { ...design };
  if (Object.keys(tile).length) one.tile = tile as DesignTile; else delete one.tile;
  const styles = objectOr(c.device_styles);
  const first = deviceIds[0];
  return {
    ...c,
    columns: PREVIEW_WIDE_COLUMNS,
    designs: { [DRAFT_ID]: design, [DRAFT_ONE_ID]: one },
    design: DRAFT_ONE_ID,
    ...(first === undefined ? {} : { device_styles: { ...styles, [first]: { ...objectOr(styles[first]), design: DRAFT_ID } } }),
  } as unknown as Config;
}

// ── layout view ─────────────────────────────────────────────────────────────

/** The least padding and gap, px, the layout view draws every container with. */
export const LAYOUT_PAD = 6;
export const LAYOUT_GAP = 6;
/** …and on the phone layout, where a 412 px tile has less room to give. */
export const LAYOUT_PAD_NARROW = 4;
export const LAYOUT_GAP_NARROW = 4;

/** The validator's range for a style's `gap` and `padding`. */
const SPACING_MAX = 32;

/** The thickness, px, of an add-here slot along its container's main axis. */
const SLOT_SIZE = 24;

const raised = (current: number | undefined, least: number): number =>
  Math.min(SPACING_MAX, Math.max(current ?? 0, least));

/** What the layout view's draft appends to every container, so the card lays
 *  out the add-here slot where the next part would really be drawn. */
export const SLOT_STAND_IN: DesignNode = { type: 'badge', text: '+' };

/**
 * A copy of `design` for drawing the layout view: every row, column, grid and
 * Per channel block has a `padding` and a `gap` of at least `pad` / `gap`
 * (`LAYOUT_PAD` / `LAYOUT_GAP` unless given; a larger one stays) and ends with one `SLOT_STAND_IN`. Existing
 * children keep their indices, so every real path is unchanged; the stand-in's
 * is the container's path with its own child count. Should the result not
 * validate (the node cap), the padded copy alone is returned, and if that does
 * not either, the design itself. Only for drawing: never stored.
 */
export function layoutDraft(design: TileDesign, pad = LAYOUT_PAD, gap = LAYOUT_GAP): TileDesign {
  const build = (standIn: boolean): TileDesign => {
    const walk = (node: DesignNode): DesignNode => {
      const out: DesignNode = { ...node };
      if (isContainer(node)) {
        out.style = { ...node.style, padding: raised(node.style?.padding, pad), gap: raised(node.style?.gap, gap) };
      }
      if (Array.isArray(node.children)) {
        out.children = node.children.map(walk);
        if (standIn && isContainer(node)) out.children.push({ ...SLOT_STAND_IN });
      }
      return out;
    };
    return { ...design, root: walk(design.root) };
  };
  for (const standIn of [true, false]) {
    const d = build(standIn);
    if (validateDesign(d).ok) return d;
  }
  return design;
}

/** True when `drawn` (what `layoutDraft(design)` gave) carries the stand-ins —
 *  not so at the node cap, where it is the padded copy alone or the design. */
export function draftHasStandIns(design: TileDesign, drawn: TileDesign): boolean {
  return drawn !== design && isContainer(design.root)
    && (drawn.root.children ?? []).length > (design.root.children ?? []).length;
}

/** True for a path that holds no part of `design` but is the gap at the end of
 *  a container: where the layout view's stand-in is drawn. */
export function isSlotStandIn(design: TileDesign | undefined, path: string): boolean {
  if (!design || nodeAt(design, path)) return false;
  const parent = parentOf(path);
  const node = parent === undefined ? undefined : nodeAt(design, parent);
  return isContainer(node) && indexOf(path) === (node!.children ?? []).length;
}

/** A container's outline on the layout view. `depth` is how many containers
 *  deep it sits (the root is 0). */
export interface LayoutMark { path: string; rect: Rect; label: string; depth: number }

/** A place a part can be added: the container, the gap in it, and where to draw
 *  it. `each` is true where the part goes into every channel. */
export interface LayoutSlot { parent: string; index: number; rect: Rect; label: string; each: boolean }

const markLabel = (node: DesignNode): string =>
  node.type === 'grid' ? `Grid · ${node.columns ?? GRID_COLUMNS_DEFAULT}` : nodeLabel(node);

const depthOf = (path: string): number => (path.split('.').length - 1) / 2;

/** The slot's rect inside a container drawn at `rect`, at the end of its axis. */
function slotRect(design: TileDesign, path: string, node: DesignNode,
  rect: Rect, rects: ReadonlyArray<{ path: string; rect: Rect }>, tile?: Rect): Rect {
  const kids = node.children ?? [];
  const bottom = rect.y + rect.height;
  if (path === 'root') {
    const t = tile ?? rect;
    const height = Math.min(SLOT_SIZE, t.height);
    return { x: t.x, y: t.y + t.height - height, width: t.width, height };
  }
  switch (axisOf(node)) {
    case 'row': {
      const width = Math.min(SLOT_SIZE, rect.width);
      return { x: rect.x + rect.width - width, y: rect.y, width, height: rect.height };
    }
    case 'grid': {
      const cols = node.columns ?? GRID_COLUMNS_DEFAULT;
      const open = kids.length % cols;
      if (open !== 0) {
        // The last line is not full: the next cell is the one after its last part.
        const line = rects.filter(r => kids.slice(kids.length - open).some((_, i) =>
          r.path === child(path, kids.length - open + i)));
        const cellWidth = rect.width / cols;
        const y = line.length ? Math.min(...line.map(r => r.rect.y)) : bottom - SLOT_SIZE;
        const height = line.length ? Math.max(...line.map(r => r.rect.height)) : SLOT_SIZE;
        return { x: rect.x + open * cellWidth, y, width: cellWidth, height };
      }
      const height = Math.min(SLOT_SIZE, rect.height);
      return { x: rect.x, y: bottom - height, width: rect.width, height };
    }
    default: {
      const height = Math.min(SLOT_SIZE, rect.height);
      return { x: rect.x, y: bottom - height, width: rect.width, height };
    }
  }
}

/** `rect` grown to at least `SLOT_SIZE` each way, around its centre. */
function growRect(rect: Rect): Rect {
  const width = Math.max(rect.width, SLOT_SIZE), height = Math.max(rect.height, SLOT_SIZE);
  return { x: rect.x - (width - rect.width) / 2, y: rect.y - (height - rect.height) / 2, width, height };
}

/** The stand-in's rect for the container drawn at `rect`: the first one under
 *  the stand-in's path whose centre lies inside it (a Per channel block has one
 *  per repeat). */
function standInRect(path: string, count: number, rect: Rect, rects: ReadonlyArray<{ path: string; rect: Rect }>): Rect | undefined {
  const want = child(path, count);
  const eps = 0.5;
  return rects.find(r => {
    if (r.path !== want) return false;
    const cx = r.rect.x + r.rect.width / 2, cy = r.rect.y + r.rect.height / 2;
    return cx >= rect.x - eps && cx <= rect.x + rect.width + eps && cy >= rect.y - eps && cy <= rect.y + rect.height + eps;
  })?.rect;
}

/**
 * The layout view's marks and slots for the drawn rects: one mark for every
 * container rect and one slot for every container rect, so a Per channel block
 * drawn three times has three slots, all meaning the same place. A slot is the
 * rect the card drew for that container's stand-in (`layoutDraft`), grown to
 * 24 px; without one it sits at the end of the container's main axis; a container holding only the
 * placeholder has it over its grown box, at index 0. The root's slot spans the
 * whole tile, `tile`, at the bottom.
 */
export function layoutMarks(design: TileDesign, rects: ReadonlyArray<{ path: string; rect: Rect }>, tile?: Rect):
  { marks: LayoutMark[]; slots: LayoutSlot[] } {
  const marks: LayoutMark[] = [];
  const slots: LayoutSlot[] = [];
  for (const r of rects ?? []) {
    const node = nodeAt(design, r.path);
    if (!node || !isContainer(node)) continue;
    const label = markLabel(node);
    const grown = targetRect(node, r.rect);
    marks.push({ path: r.path, rect: grown, label, depth: depthOf(r.path) });
    const each = insideEach(design, child(r.path, 0));
    const text = r.path === 'root' ? 'Add a new line' : `Add at the end of ${label}`;
    const empty = holdsOnlyPlaceholder(node);
    const mine = standInRect(r.path, (node.children ?? []).length, r.rect, rects);
    let rect: Rect;
    if (mine) {
      rect = growRect(mine);
      if (r.path === 'root' && tile) rect = { ...rect, x: tile.x, width: tile.width };
    } else {
      rect = empty ? grown : slotRect(design, r.path, node, r.rect, rects, tile);
    }
    slots.push({
      parent: r.path,
      index: empty ? 0 : (node.children ?? []).length,
      rect,
      label: each ? `${text}, each channel` : text,
      each,
    });
  }
  return { marks, slots };
}

/** True while the slot's container is still a container holding that gap. */
export function slotStillThere(design: TileDesign | undefined, slot: { parent: string; index: number }): boolean {
  const node = design ? nodeAt(design, slot.parent) : undefined;
  return isContainer(node) && slot.index <= (node!.children ?? []).length;
}

/** The slot for the next part after one was added through `slot`: the same
 *  container, the gap after the part `insertPart` placed at `addedPath`. */
export function slotAfterAdd(design: TileDesign, slot: { parent: string; index: number }, addedPath: string):
  { parent: string; index: number } {
  const count = (nodeAt(design, slot.parent)?.children ?? []).length;
  return { parent: slot.parent, index: Math.min(indexOf(addedPath) + 1, count) };
}

/** Where this browser remembers whether the layout view is on. */
export const LAYOUT_VIEW_KEY = 'ha_device_dashboard_layout_view';

/** Whether the layout view is on: what this browser remembered, else on. A
 *  browser whose storage cannot be read gets on, and no error. */
export function readLayoutView(storage: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return storage?.getItem(LAYOUT_VIEW_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Remember the layout view's switch in this browser; a storage that refuses
 *  the write keeps nothing, and says nothing. */
export function writeLayoutView(storage: Pick<Storage, 'setItem'> | undefined, on: boolean): void {
  try {
    storage?.setItem(LAYOUT_VIEW_KEY, on ? '1' : '0');
  } catch { /* not remembered */ }
}

/** Where this browser remembers Parts' "Add with name" box. */
export const SENSOR_NAME_KEY = 'ha_device_dashboard_sensor_name';

/** Whether a sensor from "This device's sensors" is added with its name: what
 *  on unless this browser remembered it off, as the layout view is. A storage
 *  that cannot be read, or none at all, gets on. */
export function readSensorName(storage: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return storage?.getItem(SENSOR_NAME_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Remember the "Add with name" box in this browser; a refused write keeps nothing. */
export function writeSensorName(storage: Pick<Storage, 'setItem'> | undefined, on: boolean): void {
  try {
    storage?.setItem(SENSOR_NAME_KEY, on ? '1' : '0');
  } catch { /* not remembered */ }
}

/** Where this browser remembers Parts' "Include device name" box (a free tile's
 *  Add from a device). */
export const SENSOR_DEVICE_NAME_KEY = 'ha_device_dashboard_sensor_device_name';

/** Whether a caption added from a device starts with the device's name: what
 *  this browser remembered, else off. A storage that cannot be read gets off. */
export function readSensorDeviceName(storage: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    return storage?.getItem(SENSOR_DEVICE_NAME_KEY) === '1';
  } catch {
    return false;
  }
}

/** Remember the "Include device name" box in this browser; a refused write keeps nothing. */
export function writeSensorDeviceName(storage: Pick<Storage, 'setItem'> | undefined, on: boolean): void {
  try {
    storage?.setItem(SENSOR_DEVICE_NAME_KEY, on ? '1' : '0');
  } catch { /* not remembered */ }
}

/** Why `node` cannot be added at `slot` — in the designer's words, as for a
 *  drop — or undefined when it can. */
export function slotRefusal(design: TileDesign, slot: { parent: string; index: number }, node: DesignNode): string | undefined {
  const r = insertPart(design, slot.parent, slot.index, node);
  return r.ok === false ? r.reason : undefined;
}
