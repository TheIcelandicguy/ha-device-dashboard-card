/**
 * The tile designer's edits to a design whose root is a canvas: 12 columns of
 * square cells, every part on it placed by `at: { x, y, w, h }` (1-based column
 * and row, width and height in cells). Two parts never share a cell.
 *
 * The ordered-children code (`dropTarget`, `boxesFor`, insert at an index, the
 * outline's out / in, the layout view) is for rows, columns, grids and Per
 * channel blocks. A canvas root has these instead: the cell under a point
 * (`cellAt`), a part's box (`boxOf`), the first free place in reading order
 * (`firstFree`), whether a place is free (`fits`), and the edits place
 * (`placePart`), move (`movePartTo`, `nudge`), into a container on the canvas
 * (`canvasMove`) and remove (`canvasDelete`). Inside a container that sits on a
 * canvas the existing code applies unchanged, except where a part leaves the
 * container for the canvas itself: then it needs a place (`canvasPartMove`'s
 * Out, `movePartTo` from a path inside a container).
 *
 * Every edit ends in `validateDesign` through `model.ts` or `finish` here, so a
 * result never fails it; a refusal is `{ ok: false, reason }` and no design. A
 * move to the place a part already has succeeds with the same design
 * (`sameDesign`), which the workbench does not report as an edit.
 *
 * Pure: no DOM, no Lit, no `hass`.
 */
import type { DesignAt, DesignNode, DesignNodeType, TileDesign } from '../types';
import { CANVAS_COLUMNS, CANVAS_MAX_ROWS, atInBounds, atOverlap, validateDesign } from '../designer/validate';
import { nodeAt, removeNode, uiReason, type EditResult } from './model';
import {
  PLACEHOLDER_STAYS, deletePart, indexOf, insertPart, isContainer, isPlaceholder, movePart, moveButtons, nodeLabel, parentOf, partMove,
  type MoveButton, type MoveDir, type OutlineRow,
} from './bench-model';
import { withinPath, type Rect } from './drop';

export type At = DesignAt;

/** The four one-cell moves of a part on the canvas. */
export type CanvasDir = 'up' | 'down' | 'left' | 'right';
/** A move button: the canvas's one-cell moves, or a part's moves inside a container. */
export interface CanvasMoveButton extends Omit<MoveButton, 'dir'> { dir: MoveDir | CanvasDir }

export const TAKEN = 'Another part is there.';
export const PAST_EDGE = 'That is past the edge of the tile.';
export const FULL = 'No free place that size. Make room or resize a part.';
const GONE = 'That part is no longer in the design.';
const NOT_CANVAS = 'This design is not a canvas.';
const TILE_MOVE = 'The tile itself cannot be moved.';
const INTO_ITSELF = 'A part cannot be moved into itself.';
const BY_CELLS = 'A part on the canvas moves by cells.';

/** A part's size when it is first put on a canvas, by kind: text one cell
 *  high, a switch and the long controls two, containers 6 × 4. A spacer is not
 *  offered on a canvas, nor is a canvas inside one, so they have none. */
export const DEFAULT_SIZE: Readonly<Partial<Record<DesignNodeType, { w: number; h: number }>>> = {
  text: { w: 8, h: 1 }, value: { w: 4, h: 1 }, badge: { w: 4, h: 1 },
  toggle: { w: 3, h: 2 }, slider: { w: 12, h: 2 }, bar: { w: 12, h: 2 }, icon: { w: 2, h: 2 },
  row: { w: 6, h: 4 }, column: { w: 6, h: 4 }, grid: { w: 6, h: 4 }, each: { w: 6, h: 4 },
};

const ROOT = 'root';
const child = (i: number): string => `${ROOT}.children.${i}`;

/** True when the design's root is a canvas. */
export function isCanvas(design: TileDesign | undefined): boolean {
  return design?.root?.type === 'canvas';
}

/** True when `path` is a part placed directly on the canvas root. */
export function onCanvas(design: TileDesign | undefined, path: string | undefined): boolean {
  return !!path && isCanvas(design) && parentOf(path) === ROOT && !!nodeAt(design!, path);
}

/** The canvas root's children, or none. */
const parts = (design: TileDesign | undefined): DesignNode[] =>
  (isCanvas(design) && Array.isArray(design!.root.children) ? design!.root.children : []);

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The cell under `point`, on a canvas drawn at `rect` (12 columns, square
 *  cells: a cell is a twelfth of its width high). Clamped to the 12 columns and
 *  48 rows; below the rows drawn is a new row, so a part can go there. */
export function cellAt(rect: Rect, point: { x: number; y: number }): { x: number; y: number } {
  const cell = rect.width / CANVAS_COLUMNS;
  if (!(cell > 0)) return { x: 1, y: 1 };
  return {
    x: clamp(Math.floor((point.x - rect.x) / cell) + 1, 1, CANVAS_COLUMNS),
    y: clamp(Math.floor((point.y - rect.y) / cell) + 1, 1, CANVAS_MAX_ROWS),
  };
}

/** A place's box on a canvas drawn at `rect`, in the same coordinates. A part's
 *  drawn element is not its box: a switch is drawn its own width, centred. */
export function boxOf(at: At, rect: Rect): Rect {
  const cell = rect.width / CANVAS_COLUMNS;
  return { x: rect.x + (at.x - 1) * cell, y: rect.y + (at.y - 1) * cell, width: at.w * cell, height: at.h * cell };
}

/** Where a part held at cell `grab` (counted from its own top left cell, 0
 *  based) was picked up, from the cell pressed and the part's place: kept
 *  inside the part. Taken once, when the drag starts, so a scroll during the
 *  drag cannot change it. */
export function grabOffset(at: At, pressed: { x: number; y: number }): { dx: number; dy: number } {
  return { dx: clamp(pressed.x - at.x, 0, at.w - 1), dy: clamp(pressed.y - at.y, 0, at.h - 1) };
}

/**
 * The place a part dragged over cell `cell` would take, `w` × `h`. A part from
 * Parts (no `grab`) is centred on the pointer's column — its left column is
 * the pointer's minus half its width, rounded down — with its top row on the
 * pointer's row; a moved part keeps the cell it was picked up by (`grab`).
 * Either way it is then kept inside the 12 columns and below the first row, so
 * a wide part dropped near the right edge ends flush with it. Only another part
 * or the last row (`fits`) can refuse the place.
 */
export function dropPlace(cell: { x: number; y: number }, size: { w: number; h: number }, grab?: { dx: number; dy: number }): At {
  const { w, h } = size;
  const x = grab ? cell.x - grab.dx : cell.x - Math.floor(w / 2);
  const y = grab ? cell.y - grab.dy : cell.y;
  return { x: clamp(x, 1, Math.max(1, CANVAS_COLUMNS - w + 1)), y: Math.max(1, y), w, h };
}

/** A part's size on the canvas: its own when it has an `at`, else its kind's. */
export function sizeOf(node: DesignNode | undefined): { w: number; h: number } {
  if (node?.at) return { w: node.at.w, h: node.at.h };
  return DEFAULT_SIZE[node?.type as DesignNodeType] ?? { w: 4, h: 1 };
}

/** Whether `at` is a free place on the canvas: inside its 12 columns and 48 rows
 *  and on no other part's cells. `except` (a path on the canvas) does not count,
 *  so a part may move over its own cells. */
export function fits(design: TileDesign, at: At, except?: string): { ok: true } | { ok: false; reason: string } {
  if (!atInBounds(at)) return { ok: false, reason: PAST_EDGE };
  const skip = except !== undefined && parentOf(except) === ROOT ? indexOf(except) : -1;
  const taken = parts(design).some((c, i) => i !== skip && atInBounds(c.at) && atOverlap(c.at, at));
  return taken ? { ok: false, reason: TAKEN } : { ok: true };
}

/** The first free place `w` × `h` in reading order (row by row, left to right),
 *  within the 48 rows; undefined when there is none. `except` as in `fits`. */
export function firstFree(design: TileDesign, w: number, h: number, except?: string): At | undefined {
  if (!(w >= 1 && w <= CANVAS_COLUMNS && h >= 1 && h <= CANVAS_MAX_ROWS)) return undefined;
  for (let y = 1; y + h - 1 <= CANVAS_MAX_ROWS; y++) {
    for (let x = 1; x + w - 1 <= CANVAS_COLUMNS; x++) {
      const at = { x, y, w, h };
      if (fits(design, at, except).ok) return at;
    }
  }
  return undefined;
}

/** The canvas parts' paths in reading order: by row, then column, then the
 *  design's own order. A path keeps the design's index. */
export function readingOrder(design: TileDesign | undefined): string[] {
  return parts(design)
    .map((c, i) => ({ i, y: c.at?.y ?? Infinity, x: c.at?.x ?? Infinity }))
    .sort((a, b) => a.y - b.y || a.x - b.x || a.i - b.i)
    .map(p => child(p.i));
}

/** The outline of a canvas design: Tile, then its parts in reading order, each
 *  container's inside as the outline has always shown it. */
export function canvasOutline(design: TileDesign | undefined): OutlineRow[] {
  if (!isCanvas(design)) return [];
  const out: OutlineRow[] = [{ path: ROOT, depth: 0, label: 'Tile', container: true }];
  const walk = (node: DesignNode, path: string, depth: number): void => {
    out.push({ path, depth, label: nodeLabel(node), container: isContainer(node) });
    if (isContainer(node)) (node.children ?? []).forEach((c, i) => walk(c, `${path}.children.${i}`, depth + 1));
  };
  for (const p of readingOrder(design)) walk(nodeAt(design!, p)!, p, 1);
  return out;
}

/** What a move says: "Name moved to column 3, row 1". */
export function movedToText(name: string, at: At): string {
  return `${name} moved to column ${at.x}, row ${at.y}`;
}

/** The design, validated; a refusal in the designer's words where it has them. */
function finish(design: TileDesign, path?: string): EditResult {
  const v = validateDesign(design);
  if ('errors' in v) {
    const m = v.errors[0]?.message;
    return { ok: false, reason: m === undefined ? 'The design is not valid.' : uiReason(m) ?? m };
  }
  return path === undefined ? { ok: true, design } : { ok: true, design, path };
}

/** A copy of `node` as it sits on a canvas at `at`: plain data, never shared
 *  with the caller, and without a `grow` (a box sizes a part on a canvas). */
function placed(node: DesignNode, at: At): DesignNode {
  const out = JSON.parse(JSON.stringify(node)) as DesignNode;
  if (out.style && 'grow' in out.style) {
    delete out.style.grow;
    if (!Object.keys(out.style).length) delete out.style;
  }
  out.at = { x: at.x, y: at.y, w: at.w, h: at.h };
  return out;
}

/** The design with `kids` as the canvas's children. */
const withParts = (design: TileDesign, kids: DesignNode[]): TileDesign => ({ ...design, root: { ...design.root, children: kids } });

/** `node` (a palette part) placed on the canvas at `at`. Refused on another
 *  part or past the edge, with the reason; `path` is where it landed. */
export function placePart(design: TileDesign, node: DesignNode, at: At): EditResult {
  if (!isCanvas(design)) return { ok: false, reason: NOT_CANVAS };
  const f = fits(design, at);
  if ('reason' in f) return { ok: false, reason: f.reason };
  const kids = [...parts(design), placed(node, at)];
  return finish(withParts(design, kids), child(kids.length - 1));
}

/** The topmost container that taking `path` out leaves empty — never the
 *  canvas itself; `path` when its container holds something else. */
function goneWith(design: TileDesign, path: string): string {
  let c = path;
  for (let up = parentOf(c); up !== undefined && up !== ROOT; up = parentOf(c)) {
    if ((nodeAt(design, up)?.children?.length ?? 0) !== 1) break;
    c = up;
  }
  return c;
}

/** A part inside a container on the canvas taken out, with every container
 *  that leaves empty. */
function takeOut(design: TileDesign, path: string): { ok: true; design: TileDesign; node: DesignNode } | { ok: false; reason: string } {
  const node = nodeAt(design, path);
  if (!node) return { ok: false, reason: GONE };
  const r = removeNode(design, goneWith(design, path));
  return 'reason' in r ? { ok: false, reason: r.reason } : { ok: true, design: r.design, node };
}

/** The part at `path` put at `at` on the canvas: a part already on it moves
 *  (its path stays; to its own place is the same design); a part inside a
 *  container on the canvas leaves it — with any container that leaves empty —
 *  and lands at the end of the canvas's list. Refused on another part or past
 *  the edge. */
export function movePartTo(design: TileDesign, path: string, at: At): EditResult {
  if (!isCanvas(design)) return { ok: false, reason: NOT_CANVAS };
  if (path === ROOT) return { ok: false, reason: TILE_MOVE };
  const node = nodeAt(design, path);
  if (!node) return { ok: false, reason: GONE };
  if (parentOf(path) === ROOT) {
    const f = fits(design, at, path);
    if ('reason' in f) return { ok: false, reason: f.reason };
    const now = node.at;
    if (now && now.x === at.x && now.y === at.y && now.w === at.w && now.h === at.h) return { ok: true, design, path };
    const kids = parts(design).slice();
    kids[indexOf(path)] = { ...node, at: { x: at.x, y: at.y, w: at.w, h: at.h } };
    return finish(withParts(design, kids), path);
  }
  const t = takeOut(design, path);
  if ('reason' in t) return { ok: false, reason: t.reason };
  return placePart(t.design, t.node, at);
}

const STEP: Record<CanvasDir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};

/** The canvas part at `path` moved one cell. */
export function nudge(design: TileDesign, path: string, dir: CanvasDir): EditResult {
  const node = nodeAt(design, path);
  if (!node) return { ok: false, reason: GONE };
  // A part on the canvas always has `at` (the validator requires it).
  if (!onCanvas(design, path) || !node.at) return { ok: false, reason: NOT_CANVAS };
  const s = STEP[dir];
  return movePartTo(design, path, { ...node.at, x: node.at.x + s.dx, y: node.at.y + s.dy });
}

/** A part inside a container that sits on the canvas, out of it onto the
 *  canvas at the first free place of its kind's size. */
function outToCanvas(design: TileDesign, path: string): EditResult {
  const t = takeOut(design, path);
  if ('reason' in t) return { ok: false, reason: t.reason };
  const { w, h } = sizeOf(t.node);
  const at = firstFree(t.design, w, h);
  return at ? placePart(t.design, t.node, at) : { ok: false, reason: FULL };
}

/**
 * One move without a pointer — the outline's buttons and Alt+Arrow. A part on
 * the canvas moves one cell (up, down, left, right). A part inside a container
 * moves as it always has, except Out of a container that sits on the canvas,
 * which lands on the canvas at the first free place of its size.
 */
export function canvasPartMove(design: TileDesign, path: string, dir: MoveDir | CanvasDir): EditResult {
  if (onCanvas(design, path)) {
    return dir === 'out' || dir === 'in' ? { ok: false, reason: BY_CELLS } : nudge(design, path, dir);
  }
  const parent = parentOf(path);
  if (dir === 'out' && parent !== undefined && parent !== ROOT && parentOf(parent) === ROOT && isCanvas(design)) {
    const node = nodeAt(design, path);
    if (!node) return { ok: false, reason: GONE };
    // A fresh container's placeholder stays, in the words a Row design uses.
    return isPlaceholder(node) ? { ok: false, reason: PLACEHOLDER_STAYS } : outToCanvas(design, path);
  }
  if (dir === 'left' || dir === 'right') return { ok: false, reason: BY_CELLS };
  return partMove(design, path, dir);
}

const CELL_DIRS: ReadonlyArray<{ dir: CanvasDir; glyph: string }> = [
  { dir: 'up', glyph: '↑' }, { dir: 'down', glyph: '↓' }, { dir: 'left', glyph: '←' }, { dir: 'right', glyph: '→' },
];

/**
 * The selected outline row's move buttons on a canvas design: up, down, left
 * and right by one cell for a part on the canvas; inside a container, the four
 * moves the outline has always shown, Out landing on the canvas when the
 * container sits on it. Each is disabled with `canvasPartMove`'s reason when it
 * refuses — the same function the keys call.
 */
export function canvasMoveButtons(design: TileDesign | undefined, path: string): CanvasMoveButton[] {
  if (!design || !isCanvas(design) || parentOf(path) === undefined || !nodeAt(design, path)) return [];
  const label = nodeLabel(nodeAt(design, path));
  if (onCanvas(design, path)) {
    return CELL_DIRS.map(({ dir, glyph }) => {
      const r = nudge(design, path, dir);
      const name = `Move ${label} ${dir} one cell`;
      // A one-cell move always changes the place, so one that is not refused acts.
      return 'reason' in r ? { dir, glyph, name, disabled: true, reason: r.reason } : { dir, glyph, name, disabled: false };
    });
  }
  const parent = parentOf(path)!;
  return moveButtons(design, path).map((b): CanvasMoveButton => {
    if (b.dir !== 'out' || parentOf(parent) !== ROOT) return b;
    const r = canvasPartMove(design, path, 'out');
    const name = `Move ${label} out of ${nodeLabel(nodeAt(design, parent))}`;
    return 'reason' in r ? { dir: b.dir, glyph: b.glyph, name, disabled: true, reason: r.reason } : { dir: b.dir, glyph: b.glyph, name, disabled: false };
  });
}

/**
 * The part at `from` dragged into the container at `toParent` (which sits on
 * the canvas, or deeper), at gap `index` as the container is now. A part on the
 * canvas leaves its `at` behind; from a container it moves as it always has.
 * Into a Per channel block it loses its channel, and a fresh Row's placeholder
 * is replaced (`insertPart`).
 */
export function canvasMove(design: TileDesign, from: string, toParent: string, index: number): EditResult {
  if (withinPath(toParent, from)) return { ok: false, reason: INTO_ITSELF };
  if (!onCanvas(design, from)) return movePart(design, from, toParent, index);
  const node = nodeAt(design, from)!;
  const out = removeNode(design, from);
  if ('reason' in out) return out;
  // Taking it out renumbers the canvas parts after it, the target among them.
  const i = indexOf(from);
  const target = toParent.replace(/^root\.children\.(\d+)/, (m, n: string) => (Number(n) > i ? child(Number(n) - 1) : m));
  const bare: DesignNode = { ...node };
  delete bare.at;
  return insertPart(out.design, target, index, bare);
}

/** Remove the part at `path`: a part on the canvas just goes (a canvas may be
 *  empty); a container's last part takes the container with it, and when that
 *  container sat on the canvas nothing is put in its place. `path` in the
 *  result is where the selection goes. */
export function canvasDelete(design: TileDesign, path: string): EditResult {
  if (!nodeAt(design, path)) return { ok: false, reason: GONE };
  if (path === ROOT) return { ok: false, reason: 'The tile itself cannot be removed.' };
  const gone = goneWith(design, path);
  if (parentOf(gone) === ROOT) return removeNode(design, gone);
  return deletePart(design, path);
}

/** The selected row's Remove and the settings' Remove part on a canvas design. */
export function canvasRemoveButton(design: TileDesign | undefined, path: string): { name: string; disabled: boolean; reason?: string } | undefined {
  if (!design || parentOf(path) === undefined || !nodeAt(design, path)) return undefined;
  const name = `Remove ${nodeLabel(nodeAt(design, path))}`;
  const r = canvasDelete(design, path);
  return 'reason' in r ? { name, disabled: true, reason: r.reason } : { name, disabled: false };
}

/** A Column (`x`) or Row (`y`) field's value as the part's new place: rounded,
 *  kept inside the canvas with the part's size; empty or not a number leaves
 *  it where it is. */
export function atNumberPatch(at: At, key: 'x' | 'y', raw: string): At {
  const v = Number(String(raw ?? '').trim());
  if (String(raw ?? '').trim() === '' || !Number.isFinite(v)) return { ...at };
  const hi = key === 'x' ? CANVAS_COLUMNS - at.w + 1 : CANVAS_MAX_ROWS - at.h + 1;
  return { ...at, [key]: clamp(Math.round(v), 1, Math.max(1, hi)) };
}
