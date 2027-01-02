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
import { CANVAS_COLUMNS, CANVAS_MAX_ROWS, MAX_DESIGN_NODES, atInBounds, atOverlap, panelRows } from '../designer/validate';
import { finish as modelFinish, nodeAt, removeNode, type EditResult } from './model';
import {
  PLACEHOLDER_STAYS, deletePart, indexOf, insertPart, isContainer, isPlaceholder, movePart, moveButtons, nodeLabel, parentOf, partMove, rootName,
  type EntityNames, type MoveButton, type MoveDir, type OutlineRow,
} from './bench-model';
import { withinPath, type Rect } from './drop';
import { captionType, readingPart, sensorRowsRefusal } from './palette';
import { PANEL_SIZE, screenOf } from './panel-model';

export type At = DesignAt;

/** The four one-cell moves of a part on the canvas. */
export type CanvasDir = 'up' | 'down' | 'left' | 'right';
/** A move button: the canvas's one-cell moves, or a part's moves inside a container. */
export interface CanvasMoveButton extends Omit<MoveButton, 'dir'> { dir: MoveDir | CanvasDir }

export const TAKEN = 'Another part is there.';
export const PAST_EDGE = 'That is past the edge of the tile.';
export const FULL = 'No free place that size. Make room or resize a part.';
/** A panel's canvas ends at its screen's last row. */
export const PAST_BOTTOM = 'That is past the bottom of the panel.';
const GONE = 'That part is no longer in the design.';
const NOT_CANVAS = 'This design is not a canvas.';
const TILE_MOVE = 'The tile itself cannot be moved.';
const INTO_ITSELF = 'A part cannot be moved into itself.';
const BY_CELLS = 'A part on the canvas moves by cells.';
const NO_SENSORS = 'No sensors to add.';

/** A part's size when it is first put on a canvas, by kind: text one cell
 *  high, a switch and the long controls two, a button and a stepper three,
 *  containers 6 × 4. A spacer is not
 *  offered on a canvas, nor is a canvas inside one, so they have none. */
export const DEFAULT_SIZE: Readonly<Partial<Record<DesignNodeType, { w: number; h: number }>>> = {
  text: { w: 8, h: 1 }, value: { w: 4, h: 1 }, badge: { w: 4, h: 1 },
  toggle: { w: 3, h: 2 }, slider: { w: 12, h: 2 }, bar: { w: 12, h: 2 }, icon: { w: 2, h: 2 },
  // A free tile's button and thermostat stepper (a panel has `PANEL_SIZE`):
  // three cells high, so each is 30 px high on a 150 px tile and 63 px on a
  // 280 px one; a button a third of the width, a stepper across it for its
  // − reading + line.
  button: { w: 4, h: 3 }, stepper: { w: 12, h: 4 },
  row: { w: 6, h: 4 }, column: { w: 6, h: 4 }, grid: { w: 6, h: 4 }, each: { w: 6, h: 4 },
};

/** On a free tile's canvas, where a slider drives one entity with a finger: three
 *  cells high, so a new one is 30 px high on a 150 px tile. A device design's
 *  slider keeps `DEFAULT_SIZE`'s. */
export const FREE_SIZE: Readonly<Partial<Record<DesignNodeType, { w: number; h: number }>>> = {
  slider: { w: 12, h: 3 },
};
const free = (design: TileDesign | undefined): boolean => !!design && (design as { free?: unknown }).free === true;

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

const panel = (design: TileDesign | undefined): boolean => !!design && (design as { panel?: unknown }).panel === true;

/** The last row a part may reach: a panel's screen's (`panelRows`), else 48. */
export function canvasRowLimit(design: TileDesign | undefined): number {
  return panel(design) ? panelRows(screenOf(design)) : CANVAS_MAX_ROWS;
}

/** A cell's width and height on a canvas drawn at `rect`: square (a twelfth of
 *  its width) unless `rows` is given — a panel, whose rows share its height. */
function cellSize(rect: Rect, rows?: number): { w: number; h: number } {
  const w = rect.width / CANVAS_COLUMNS;
  return { w, h: rows && rows > 0 ? rect.height / rows : w };
}

/** The cell under `point`, on a canvas drawn at `rect` (12 columns, square
 *  cells: a cell is a twelfth of its width high). Clamped to the 12 columns and
 *  48 rows; below the rows drawn is a new row, so a part can go there. With
 *  `rows` (a panel) the cells share the rect's height and the rows end there. */
export function cellAt(rect: Rect, point: { x: number; y: number }, rows?: number): { x: number; y: number } {
  const c = cellSize(rect, rows);
  if (!(c.w > 0) || !(c.h > 0)) return { x: 1, y: 1 };
  return {
    x: clamp(Math.floor((point.x - rect.x) / c.w) + 1, 1, CANVAS_COLUMNS),
    y: clamp(Math.floor((point.y - rect.y) / c.h) + 1, 1, rows && rows > 0 ? rows : CANVAS_MAX_ROWS),
  };
}

/** A place's box on a canvas drawn at `rect`, in the same coordinates. A part's
 *  drawn element is not its box: a switch is drawn its own width, centred. */
export function boxOf(at: At, rect: Rect, rows?: number): Rect {
  const c = cellSize(rect, rows);
  return { x: rect.x + (at.x - 1) * c.w, y: rect.y + (at.y - 1) * c.h, width: at.w * c.w, height: at.h * c.h };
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

/** A part's size on the canvas: its own when it has an `at`, else its kind's
 *  (`PANEL_SIZE` on a panel, `FREE_SIZE` then `DEFAULT_SIZE` on a free tile,
 *  `DEFAULT_SIZE` on a device's). */
export function sizeOf(node: DesignNode | undefined, design?: TileDesign): { w: number; h: number } {
  if (node?.at) return { w: node.at.w, h: node.at.h };
  const t = node?.type as DesignNodeType;
  return (panel(design) ? PANEL_SIZE[t] : free(design) ? FREE_SIZE[t] : undefined) ?? DEFAULT_SIZE[t] ?? { w: 4, h: 1 };
}

/** Whether `at` is a free place on the canvas: inside its 12 columns and 48 rows
 *  and on no other part's cells. `except` (a path on the canvas) does not count,
 *  so a part may move over its own cells. */
export function fits(design: TileDesign, at: At, except?: string): { ok: true } | { ok: false; reason: string } {
  // A panel's canvas ends at its screen's last row, which is said in its words.
  const low = panel(design) && at.y >= 1 && at.h >= 1 && at.y + at.h - 1 > canvasRowLimit(design);
  if (!atInBounds({ ...at, ...(low ? { y: 1, h: 1 } : {}) })) return { ok: false, reason: PAST_EDGE };
  if (low) return { ok: false, reason: PAST_BOTTOM };
  const skip = except !== undefined && parentOf(except) === ROOT ? indexOf(except) : -1;
  const taken = parts(design).some((c, i) => i !== skip && atInBounds(c.at) && atOverlap(c.at, at));
  return taken ? { ok: false, reason: TAKEN } : { ok: true };
}

/** The first free place `w` × `h` in reading order (row by row, left to right),
 *  within the 48 rows (a panel's: its screen's); undefined when there is none.
 *  `except` as in `fits`. */
export function firstFree(design: TileDesign, w: number, h: number, except?: string): At | undefined {
  const rows = canvasRowLimit(design);
  if (!(w >= 1 && w <= CANVAS_COLUMNS && h >= 1 && h <= rows)) return undefined;
  for (let y = 1; y + h - 1 <= rows; y++) {
    for (let x = 1; x + w - 1 <= CANVAS_COLUMNS; x++) {
      const at = { x, y, w, h };
      if (fits(design, at, except).ok) return at;
    }
  }
  return undefined;
}

/** The least size a part of a kind is given when it is fitted into the free
 *  space on its own (`fitFree`, `fitAt`): text 3 × 1, a value, Label or switch
 *  2 × 1, an icon 1 × 1, a bar 3 × 1, a button 2 × 2, a stepper 6 × 2, a
 *  container 3 × 2; a slider 6 wide (half the canvas: narrower is hard to drag) and as high as its default (`minSizeOf`).
 *  A person can still make a part smaller by hand. */
export const MIN_SIZE: Readonly<Partial<Record<DesignNodeType, { w: number; h?: number }>>> = {
  text: { w: 3, h: 1 }, value: { w: 2, h: 1 }, badge: { w: 2, h: 1 }, toggle: { w: 2, h: 1 }, icon: { w: 1, h: 1 },
  bar: { w: 3, h: 1 }, slider: { w: 6 }, button: { w: 2, h: 2 }, stepper: { w: 6, h: 2 },
  row: { w: 3, h: 2 }, column: { w: 3, h: 2 }, grid: { w: 3, h: 2 }, each: { w: 3, h: 2 },
};

/** The least size `node` is fitted at on `design`'s canvas: `MIN_SIZE`, never
 *  bigger than its size there (`sizeOf`); a slider keeps that height, and a
 *  kind with no least size is not made smaller. */
export function minSizeOf(node: DesignNode | undefined, design?: TileDesign): { w: number; h: number } {
  const size = sizeOf(node, design);
  const m = MIN_SIZE[node?.type as DesignNodeType];
  if (!m) return size;
  return { w: Math.min(m.w, size.w), h: Math.min(m.h ?? size.h, size.h) };
}

/**
 * Where a part added without a pointer fits best, `size` its default and `min`
 * its least size (`minSizeOf`). At the default height, each width from the
 * default down to the least is tried at its first free place (`firstFree`);
 * the one on the highest row wins, on one row the widest, so the default wins
 * whenever it fits as high as a narrower one — a bar 12 wide goes into an 8
 * cell gap beside a button rather than onto a new row under it. Only when no
 * width fits at that height is each lower height tried in turn, down to the
 * least. Undefined when nothing fits (the caller says `FULL`); `except` as in
 * `fits`.
 */
export function fitFree(design: TileDesign, size: { w: number; h: number }, min: { w: number; h: number }, except?: string): At | undefined {
  const lw = Math.max(1, Math.min(min.w, size.w)), lh = Math.max(1, Math.min(min.h, size.h));
  for (let h = size.h; h >= lh; h--) {
    let best: At | undefined;
    for (let w = size.w; w >= lw; w--) {
      const at = firstFree(design, w, h, except);
      if (at && (!best || at.y < best.y)) best = at;
    }
    if (best) return best;
  }
  return undefined;
}

/**
 * Where a part dragged from Parts over `cell` lands (`size` its default, `min`
 * its least): the place `dropPlace` gives when it is free; else the largest
 * box from the default down to the least — every width at the default height
 * first, then each lower height — that holds the pointer's cell, is inside the
 * canvas and is free. Of the places a box can take around the cell, the one
 * with its top row on the pointer's (as `dropPlace`) and its column nearest
 * the centred one is tried first. Undefined when not even the least size fits
 * there; the marker is then refused with `fits`' reason for `dropPlace`'s place.
 */
export function fitAt(design: TileDesign, cell: { x: number; y: number }, size: { w: number; h: number }, min: { w: number; h: number }): At | undefined {
  const first = dropPlace(cell, size);
  if (fits(design, first).ok) return first;
  const lw = Math.max(1, Math.min(min.w, size.w)), lh = Math.max(1, Math.min(min.h, size.h));
  for (let h = size.h; h >= lh; h--) {
    for (let w = size.w; w >= lw; w--) {
      const centred = cell.x - Math.floor(w / 2);
      const xs: number[] = [];
      for (let x = Math.max(1, cell.x - w + 1); x <= Math.min(cell.x, CANVAS_COLUMNS - w + 1); x++) xs.push(x);
      xs.sort((a, b) => Math.abs(a - centred) - Math.abs(b - centred) || a - b);
      for (let y = cell.y; y >= Math.max(1, cell.y - h + 1); y--) {
        for (const x of xs) {
          const at = { x, y, w, h };
          if (fits(design, at).ok) return at;
        }
      }
    }
  }
  return undefined;
}

/** What an add says when the part was fitted at a size other than its
 *  default: "Bar added at column 5, row 2, 8 wide." (and / or "1 high"). */
export function fittedText(name: string, at: At, size: { w: number; h: number }): string {
  const what = [at.w !== size.w ? `${at.w} wide` : '', at.h !== size.h ? `${at.h} high` : ''].filter(Boolean).join(', ');
  return `${name} added at column ${at.x}, row ${at.y}${what ? `, ${what}` : ''}.`;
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
export function canvasOutline(design: TileDesign | undefined, names?: EntityNames, page?: string): OutlineRow[] {
  if (!isCanvas(design)) return [];
  const out: OutlineRow[] = [{ path: ROOT, depth: 0, label: rootName(design, page), container: true }];
  const walk = (node: DesignNode, path: string, depth: number): void => {
    out.push({ path, depth, label: nodeLabel(node, names), container: isContainer(node) });
    if (isContainer(node)) (node.children ?? []).forEach((c, i) => walk(c, `${path}.children.${i}`, depth + 1));
  };
  for (const p of readingOrder(design)) walk(nodeAt(design!, p)!, p, 1);
  return out;
}

/** What a move says: "Name moved to column 3, row 1". */
export function movedToText(name: string, at: At): string {
  return `${name} moved to column ${at.x}, row ${at.y}`;
}

/** The design, validated, as the model's edits are (`finish` in model.ts):
 *  a refusal in the designer's words where it has them, and an edit of a design
 *  already invalid taken unless it adds an error. */
const finish = modelFinish;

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
  return finish(withParts(design, kids), child(kids.length - 1), design);
}

/** Every node of a design, the root included, as the validator counts them:
 *  each page's root and its parts too (`pages`, a panel's; in a page's view
 *  the main root waits there). */
function nodeCount(design: TileDesign): number {
  let n = 0;
  const stack: unknown[] = design.root ? [design.root] : [];
  const pages = design.pages;
  if (pages && typeof pages === 'object') {
    for (const k of Object.keys(pages)) {
      const pg = (pages as Record<string, { root?: unknown } | undefined>)[k];
      if (pg && typeof pg === 'object' && pg.root) stack.push(pg.root);
    }
  }
  while (stack.length) {
    const node = stack.pop() as DesignNode | undefined;
    n++;
    if (Array.isArray(node?.children)) stack.push(...node!.children);
  }
  return n;
}

/** The most rows, 0 to 48, of a free block 12 wide on the canvas. */
function freeFullRows(design: TileDesign): number {
  let k = 0;
  while (k < canvasRowLimit(design) && firstFree(design, CANVAS_COLUMNS, k + 1)) k++;
  return k;
}

/** The cells one sensor with its name takes on the canvas itself: its caption
 *  (8 × 1) and its reading (4 × 1) side by side, the full width of one row. */
export const SENSOR_PAIR_SIZE: Readonly<{ w: number; h: number }> = { w: CANVAS_COLUMNS, h: 1 };

/** The cells one entity with its caption takes on the canvas itself: a
 *  reading's pair is `SENSOR_PAIR_SIZE`; a switch keeps its own height
 *  (`DEFAULT_SIZE.toggle`), so its row is that high. */
export function pairSize(kind?: 'value' | 'toggle'): { w: number; h: number } {
  return kind === 'toggle' ? { w: CANVAS_COLUMNS, h: DEFAULT_SIZE.toggle!.h } : { ...SENSOR_PAIR_SIZE };
}

/** A sensor as "Add several…" places it: its entity and its name (`sensorLabels`);
 *  `kind` `'toggle'` for a switch (Add from a device, with its name). */
export interface SensorToPlace {
  entityId: string; label: string; kind?: 'value' | 'toggle';
  /** A house info item's value, placed in place of an entity's (`entityId` ''). */
  part?: DesignNode;
}

/**
 * "Add several…" onto the canvas itself: per sensor, in the order given, a
 * Label with its name (`DEFAULT_SIZE.text`, 8 × 1, at column 1) and the value
 * reading it (`DEFAULT_SIZE.value`, 4 × 1, at column 9), one row each, so every
 * caption and reading is sized by its own cells and scales with the tile. The
 * rows start at the first row where a block 12 wide and n high is free
 * (`firstFree`), so the list stays together. One edit; `path` is the first
 * caption. Refused, with nothing added: more than fit in the free rows under
 * row 48 or under `MAX_DESIGN_NODES` (two nodes a sensor), saying how many do
 * (`sensorRowsRefusal`); no row free 12 wide at all, `FULL`.
 *
 * `row` (a drag of one sensor with "Add with name") puts the rows there
 * instead, starting on that row; refused with `fits`' reason (`TAKEN`,
 * `PAST_EDGE`) when any of their cells is taken or past the last row.
 *
 * The caption is a Label, or a Text on a free tile (`captionType`). A switch
 * (`kind` `'toggle'`) is placed at its own size (`DEFAULT_SIZE.toggle`, 3 × 2)
 * at column 9, so its row is two high (`pairSize`).
 */
export function placeSensorParts(design: TileDesign, sensors: readonly SensorToPlace[], row?: number): EditResult {
  if (!isCanvas(design)) return { ok: false, reason: NOT_CANVAS };
  const n = sensors?.length ?? 0;
  if (!n) return { ok: false, reason: NO_SENSORS };
  const high = sensors.reduce((sum, s) => sum + pairSize(s.kind).h, 0);
  const byNodes = Math.max(0, Math.floor((MAX_DESIGN_NODES - nodeCount(design)) / 2));
  if (row !== undefined) {
    if (n > byNodes) return { ok: false, reason: sensorRowsRefusal(byNodes) };
    const f = fits(design, { x: 1, y: row, w: CANVAS_COLUMNS, h: high });
    if ('reason' in f) return { ok: false, reason: f.reason };
  }
  const at = row !== undefined ? { x: 1, y: row } : n <= byNodes ? firstFree(design, CANVAS_COLUMNS, high) : undefined;
  if (!at) {
    if (byNodes === 0) return { ok: false, reason: sensorRowsRefusal(0) };
    const byRows = freeFullRows(design);
    return { ok: false, reason: byRows === 0 ? FULL : sensorRowsRefusal(Math.min(byNodes, byRows)) };
  }
  const cap = DEFAULT_SIZE.text!, val = DEFAULT_SIZE.value!, sw = DEFAULT_SIZE.toggle!;
  const caption = captionType(design);
  let y = at.y;
  const added = sensors.flatMap((s): DesignNode[] => {
    const top = y;
    y += pairSize(s.kind).h;
    return [
      { type: caption, text: s.label, at: { x: 1, y: top, w: cap.w, h: cap.h } },
      s.kind === 'toggle'
        ? { type: 'toggle', entity: s.entityId, at: { x: 1 + cap.w, y: top, w: sw.w, h: sw.h } }
        : s.part
          ? { ...readingPart(s), at: { x: 1 + cap.w, y: top, w: val.w, h: val.h } }
          : { type: 'value', entity: s.entityId, at: { x: 1 + cap.w, y: top, w: val.w, h: val.h } },
    ];
  });
  const before = parts(design);
  return finish(withParts(design, [...before, ...added]), child(before.length), design);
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
    return finish(withParts(design, kids), path, design);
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
export function canvasMoveButtons(design: TileDesign | undefined, path: string, names?: EntityNames): CanvasMoveButton[] {
  if (!design || !isCanvas(design) || parentOf(path) === undefined || !nodeAt(design, path)) return [];
  const label = nodeLabel(nodeAt(design, path), names);
  if (onCanvas(design, path)) {
    return CELL_DIRS.map(({ dir, glyph }) => {
      const r = nudge(design, path, dir);
      const name = `Move ${label} ${dir} one cell`;
      // A one-cell move always changes the place, so one that is not refused acts.
      return 'reason' in r ? { dir, glyph, name, disabled: true, reason: r.reason } : { dir, glyph, name, disabled: false };
    });
  }
  const parent = parentOf(path)!;
  return moveButtons(design, path, names).map((b): CanvasMoveButton => {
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
export function canvasRemoveButton(design: TileDesign | undefined, path: string, names?: EntityNames): { name: string; disabled: boolean; reason?: string } | undefined {
  if (!design || parentOf(path) === undefined || !nodeAt(design, path)) return undefined;
  const name = `Remove ${nodeLabel(nodeAt(design, path), names)}`;
  const r = canvasDelete(design, path);
  return 'reason' in r ? { name, disabled: true, reason: r.reason } : { name, disabled: false };
}

/** A Column (`x`) or Row (`y`) field's value as the part's new place: rounded,
 *  kept inside the canvas with the part's size; empty or not a number leaves
 *  it where it is. */
export function atNumberPatch(at: At, key: 'x' | 'y', raw: string, rows = CANVAS_MAX_ROWS): At {
  const v = Number(String(raw ?? '').trim());
  if (String(raw ?? '').trim() === '' || !Number.isFinite(v)) return { ...at };
  const hi = key === 'x' ? CANVAS_COLUMNS - at.w + 1 : rows - at.h + 1;
  return { ...at, [key]: clamp(Math.round(v), 1, Math.max(1, hi)) };
}

// ── resizing ────────────────────────────────────────────────────────────────

/** A corner of a part's box: north-west, north-east, south-west, south-east. */
export type Corner = 'nw' | 'ne' | 'sw' | 'se';
export const CORNERS: ReadonlyArray<Corner> = ['nw', 'ne', 'sw', 'se'];

const NOT_PLACED = 'Only a part placed on the canvas has a size of its own.';
const LEAST_W = 'It is already one cell wide.';
const LEAST_H = 'It is already one cell high.';

/**
 * The place a part takes while its `corner` is dragged over `cell`: the
 * opposite corner stays where it is, the dragged one follows the cell, never
 * past the opposite one (least 1 × 1), and inside the 12 columns and 48 rows.
 */
export function resizeFrom(at: At, corner: Corner, cell: { x: number; y: number }, rows = CANVAS_MAX_ROWS): At {
  const cx = clamp(Math.round(cell.x), 1, CANVAS_COLUMNS), cy = clamp(Math.round(cell.y), 1, rows);
  let x1 = at.x, y1 = at.y, x2 = at.x + at.w - 1, y2 = at.y + at.h - 1;
  if (corner === 'nw' || corner === 'sw') x1 = Math.min(cx, x2); else x2 = Math.max(cx, x1);
  if (corner === 'nw' || corner === 'ne') y1 = Math.min(cy, y2); else y2 = Math.max(cy, y1);
  return { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
}

/** The cell a corner dragged to `point` stands for, on a canvas drawn at
 *  `rect`: the grid line nearest the point, taken as the last column and row of
 *  the box (`se`), the first (`nw`), or one of each — so a corner snaps at half
 *  a cell, and a corner pressed where it is drawn stands for the cell it has.
 *  `resizeFrom` keeps the result inside the canvas. */
export function cornerCell(rect: Rect, point: { x: number; y: number }, corner: Corner, rows?: number): { x: number; y: number } {
  const c = cellSize(rect, rows);
  if (!(c.w > 0) || !(c.h > 0)) return { x: 1, y: 1 };
  const lx = Math.round((point.x - rect.x) / c.w), ly = Math.round((point.y - rect.y) / c.h);
  return { x: corner.endsWith('w') ? lx + 1 : lx, y: corner.startsWith('n') ? ly + 1 : ly };
}

/** The canvas part at `path` given the place `at` — a new size, and with a
 *  corner other than the bottom right dragged, a new top left. Refused on
 *  another part or past the edge; the size it has is the same design. Only a
 *  part placed on the canvas has a size: a part inside a container is sized by
 *  that container. */
export function resizePart(design: TileDesign, path: string, at: At): EditResult {
  if (!onCanvas(design, path)) return { ok: false, reason: path === ROOT ? TILE_MOVE : NOT_PLACED };
  return movePartTo(design, path, at);
}

/** The canvas part at `path` made `dw` cells wider and `dh` higher (negative:
 *  narrower, lower), its top left cell kept — Shift with an arrow key. */
export function resizeBy(design: TileDesign, path: string, dw: number, dh: number): EditResult {
  const at = onCanvas(design, path) ? nodeAt(design, path)?.at : undefined;
  if (!at) return { ok: false, reason: NOT_PLACED };
  if (at.w + dw < 1) return { ok: false, reason: LEAST_W };
  if (at.h + dh < 1) return { ok: false, reason: LEAST_H };
  return resizePart(design, path, { ...at, w: at.w + dw, h: at.h + dh });
}

/** A Width (`w`) or Height (`h`) field's value as the part's new place: its top
 *  left kept, rounded, at least 1 and kept inside the canvas from where it
 *  starts; empty or not a number leaves it as it is. */
export function atSizePatch(at: At, key: 'w' | 'h', raw: string, rows = CANVAS_MAX_ROWS): At {
  const v = Number(String(raw ?? '').trim());
  if (String(raw ?? '').trim() === '' || !Number.isFinite(v)) return { ...at };
  const hi = key === 'w' ? CANVAS_COLUMNS - at.x + 1 : rows - at.y + 1;
  return { ...at, [key]: clamp(Math.round(v), 1, Math.max(1, hi)) };
}

/** What a resize says: "Name is now 6 wide, 2 high". */
export function sizedText(name: string, at: At): string {
  return `${name} is now ${at.w} wide, ${at.h} high`;
}

// ── the corner handles ──────────────────────────────────────────────────────

/** A corner handle's area that takes a press, px: 24, or 28 in the phone layout
 *  or under a coarse pointer. */
export const HANDLE_HIT = 24;
export const HANDLE_HIT_COARSE = 28;

/**
 * Where a corner handle takes presses, for a part whose box is `box` (overlay
 * coordinates) and a hit size `size`: centred on the corner outward (half of
 * `size` beyond the box each way), but reaching into the box by at most a
 * quarter of its width and of its height — so the middle half of any part,
 * however small, is the part's own and a press there moves it. `dot` is the
 * corner inside that area, where the drawn square goes.
 */
export function handleHitBox(box: Rect, corner: Corner, size: number): { rect: Rect; dot: { x: number; y: number } } {
  const half = size / 2;
  const inX = Math.max(0, Math.min(half, box.width / 4)), inY = Math.max(0, Math.min(half, box.height / 4));
  const east = corner.endsWith('e'), south = corner.startsWith('s');
  const cx = east ? box.x + box.width : box.x, cy = south ? box.y + box.height : box.y;
  const x = east ? cx - inX : cx - half, y = south ? cy - inY : cy - half;
  return {
    rect: { x, y, width: half + inX, height: half + inY },
    dot: { x: cx - x, y: cy - y },
  };
}

// ── the narrow-tile advice ──────────────────────────────────────────────────

/** The narrow tile the advice is about (a wall panel's), px. */
export const NARROW_TILE = 150;
/** The least height, px, of a control a finger presses easily. */
export const PRESS_MIN = 24;
/**
 * The card's tile: 1 px border (`--sc-tile-border-width`) and 13 px padding at
 * each side (`.tile` in `src/styles/main.ts`), unless the design's tile block
 * sets its padding (`tile-look.ts`). A config's `tile_size` is not counted:
 * `tile-sm` pads 9 px and `tile-lg` 17 px a side, which moves a cell by
 * ±0.67 px on a 150 px tile — about 1.3 px on a 2-cell switch — so on a large
 * tile the line can say a control is fine that is just under 24 px.
 */
const TILE_BORDER = 1;
const TILE_PAD_X = 13;
/** A part's inset inside its box on a canvas: `.dz-cv-item`'s padding,
 *  `calc(8cqw / 12)` of the canvas, i.e. 8 % of a cell (`src/styles/designer.ts`). */
const ITEM_INSET = 0.08;
/**
 * A switch on a canvas is drawn from its box's content (`src/styles/designer.ts`,
 * `.dz-cv-item>.dz-ctl>.dz-toggle` and its shapes): font-size min(H / a, W / b),
 * the toggle a em high and b em wide (`.dz-toggle`: 1.3em × 2.4em; Round button
 * 2.2em × 2.2em; Pill 1.7em high, at least 3.2em wide). So its height is
 * min(H, W × a / b).
 */
const TOGGLE_RATIO: Readonly<Record<string, { a: number; b: number }>> = {
  switch: { a: 1.3, b: 2.4 }, button: { a: 2.2, b: 2.2 }, pill: { a: 1.7, b: 3.2 },
};

const num = (v: unknown, lo: number, hi: number): number | undefined =>
  (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : undefined);

/** A canvas cell's size, px, on a tile `tileWidth` wide: the tile's border and
 *  padding and the canvas's own padding taken off, the rest in 12. */
export function canvasCellPx(design: TileDesign, tileWidth: number): number {
  const pad = num(design.tile?.padding, 0, 32) ?? TILE_PAD_X;
  const own = num(design.root?.style?.padding, 0, 32) ?? 0;
  return Math.max(0, tileWidth - 2 * (TILE_BORDER + pad + own)) / CANVAS_COLUMNS;
}

const PRESSED: ReadonlySet<string> = new Set(['toggle', 'slider', 'button', 'stepper']);

/** The first switch, slider, button or stepper in `node` or inside it, in the
 *  design's order. A button and a stepper fill their box on a canvas, so
 *  they are judged by its height, as a slider is. */
function pressedIn(node: DesignNode): DesignNode | undefined {
  if (PRESSED.has(node.type)) return node;
  for (const c of node.children ?? []) {
    const hit = pressedIn(c);
    if (hit) return hit;
  }
  return undefined;
}

/** What the advice is worked out on: the tile's width, and the channels of the
 *  device it is drawn for (a Per channel box shares its height among them). */
export interface NarrowTile { tileWidth?: number; channels?: number; names?: EntityNames }

/** A stepper on a canvas: `.dz-cv-stepper>.dz-stepper>.dz-step-btn` is 80 % of
 *  its height, and `.dz-stepper` has a 1 px border (`src/styles/designer.ts`). */
const STEP_BUTTONS = 0.8;
const STEPPER_BORDER = 1;

/** How high, px, the control the canvas part at `path` gives a finger on a
 *  narrow tile, with what to call it; undefined when it holds none. */
function pressHeight(design: TileDesign, path: string, tile: NarrowTile): { px: number; what: string } | undefined {
  const node = nodeAt(design, path);
  const at = node?.at;
  const inner = node && at ? pressedIn(node) : undefined;
  if (!node || !at || !inner) return undefined;
  const cell = canvasCellPx(design, tile.tileWidth ?? NARROW_TILE);
  const boxH = at.h * cell;
  if (inner === node && node.type === 'toggle') {
    // Drawn from the box's content, at the shape's own ratio.
    const r = TOGGLE_RATIO[node.shape ?? 'switch'] ?? TOGGLE_RATIO.switch;
    const h = boxH - 2 * ITEM_INSET * cell, w = at.w * cell - 2 * ITEM_INSET * cell;
    return { px: Math.max(0, Math.min(h, (w * r.a) / r.b)), what: nodeLabel(node, tile.names) };
  }
  if (inner === node && node.type === 'stepper') {
    // Its − and + are what a finger presses: STEP_BUTTONS of the stepper's
    // height inside the item's inset and its own 1 px border.
    const h = boxH - 2 * ITEM_INSET * cell - 2 * STEPPER_BORDER;
    return { px: Math.max(0, h * STEP_BUTTONS), what: nodeLabel(node, tile.names) };
  }
  if (inner === node) return { px: boxH, what: nodeLabel(node, tile.names) };
  const n = node.type === 'each' ? Math.max(1, Math.floor(tile.channels ?? 1)) : 1;
  return { px: boxH / n, what: `${nodeLabel(node, tile.names)} (with ${nodeLabel(inner, tile.names)} in it)` };
}

/**
 * Advice, not a refusal: one sentence when the canvas part at `path` gives a
 * finger less than `PRESS_MIN` px on a narrow tile (`NARROW_TILE` unless
 * `tile.tileWidth` says otherwise). A switch on the canvas is judged as drawn
 * (`TOGGLE_RATIO`); a slider by its box's height; a Row, Column, Grid or Per
 * channel block holding either by its box's height, a Per channel block's
 * shared among `tile.channels`. A canvas drops the 40 px a control has in a
 * Row or Column, so the box decides. Only a part placed on the canvas is
 * judged; undefined otherwise, and when the control is big enough.
 */
export function tooSmallLine(design: TileDesign | undefined, path: string | undefined, tile: NarrowTile = {}): string | undefined {
  if (!design || !onCanvas(design, path)) return undefined;
  const p = pressHeight(design, path!, tile);
  if (!p) return undefined;
  const shown = Math.round(p.px);
  if (shown >= PRESS_MIN) return undefined;
  const node = nodeAt(design, path!)!;
  const each = node.type === 'each' && Math.floor(tile.channels ?? 1) > 1;
  return `On a tile this narrow, ${p.what} is ${shown} px high${each ? ' for each channel' : ''}: hard to press.`;
}

/** Preview's advice under its narrow tile: up to `max` lines, in reading order. */
export function tooSmallLines(design: TileDesign | undefined, tile: NarrowTile = {}, max = 3): string[] {
  if (!isCanvas(design)) return [];
  const out: string[] = [];
  for (const p of readingOrder(design)) {
    const line = tooSmallLine(design, p, tile);
    if (line) out.push(line);
    if (out.length >= max) break;
  }
  return out;
}
