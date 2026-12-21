/**
 * Where a part dragged over the tile designer's tile would land.
 *
 * The boxes are the drawn design nodes (`designRects()` on the inert card), each
 * with what the DESIGN says about it: whether it is a container and along which
 * axis it lays out, and the paths of its children. The DOM cannot say that — an
 * `each` draws one group per channel, all carrying the `each` node's path — so the
 * caller builds the boxes from the design tree (`boxesFor` in `bench-model.ts`).
 *
 * Coordinates are whatever the caller uses for both the point and the rects
 * (the workbench uses viewport coordinates, as `getBoundingClientRect` gives
 * them). The marker is returned in the same coordinates.
 *
 * Pure: no DOM, no Lit.
 */

export interface Rect { x: number; y: number; width: number; height: number }

export interface DropBox {
  path: string;
  rect: Rect;
  /** The axis a container lays its children out along — `grid` when it wraps
   *  them onto several lines; null for a leaf. */
  container: 'row' | 'column' | 'grid' | null;
  /** The node's children's paths, in design order (from the design, not the DOM). */
  childPaths: string[];
}

export interface DropResult {
  /** The container the part goes into. */
  parentPath: string;
  /** A gap in that container's children as they are now (0 = first, n = last). */
  index: number;
  /** A thin line across the container at that gap; in a grid, a bar as tall as
   *  the cell's line, beside the cell. */
  marker: Rect;
}

/** How thick the drop marker is. */
export const MARKER_THICKNESS = 3;

/** True when `path` is `ancestor` or lies inside it. */
export function withinPath(path: string, ancestor: string): boolean {
  return path === ancestor || path.startsWith(`${ancestor}.`);
}

const contains = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

const area = (r: Rect): number => Math.max(0, r.width) * Math.max(0, r.height);

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * The innermost container under `point` and the gap the pointer is nearest
 * along that container's axis, judged against its children's midpoints. A point
 * over a leaf lands in the leaf's container. `dragging` and everything inside it
 * are never a target. Outside every container → null. A grid is judged by
 * lines (`gridTarget`).
 */
export function dropTarget(
  point: { x: number; y: number },
  boxes: readonly DropBox[],
  dragging?: string,
): DropResult | null {
  const { x, y } = point;
  let best: DropBox | undefined;
  for (const b of boxes ?? []) {
    if (!b.container || !contains(b.rect, x, y)) continue;
    if (dragging && withinPath(b.path, dragging)) continue;
    // Nested boxes lie inside their parents, so the smallest is the innermost;
    // on a tie (a container exactly filling its parent) the deeper path wins.
    if (!best || area(b.rect) < area(best.rect)
        || (area(b.rect) === area(best.rect) && b.path.length > best.path.length)) best = b;
  }
  if (!best) return null;
  if (best.container === 'grid') return gridTarget(point, best, childrenIn(best, boxes));

  const c = best.rect;
  const horizontal = best.container === 'row';
  const kids: Array<{ i: number; rect: Rect; start: number; end: number; mid: number }> = [];
  for (const { i, rect } of childrenIn(best, boxes)) {
    const start = horizontal ? rect.x : rect.y;
    const size = horizontal ? rect.width : rect.height;
    kids.push({ i, rect, start, end: start + size, mid: start + size / 2 });
  }
  kids.sort((a, b) => a.mid - b.mid || a.i - b.i);

  const along = horizontal ? x : y;
  const next = kids.findIndex(k => k.mid > along);
  const index = next >= 0 ? kids[next].i : best.childPaths.length;

  const lo = horizontal ? c.x : c.y;
  const hi = horizontal ? c.x + c.width : c.y + c.height;
  let at: number;
  if (!kids.length) at = lo;
  else if (next === 0) at = kids[0].start;
  else if (next < 0) at = kids[kids.length - 1].end;
  else at = (kids[next - 1].end + kids[next].start) / 2;
  const t = MARKER_THICKNESS;
  const pos = clamp(at - t / 2, lo, Math.max(lo, hi - t));
  const marker: Rect = horizontal
    ? { x: pos, y: c.y, width: t, height: c.height }
    : { x: c.x, y: pos, width: c.width, height: t };
  return { parentPath: best.path, index, marker };
}

/**
 * The container's children as drawn inside THIS box, each with its index in the
 * design: a repeated `each` draws the same child paths in every repeat, and only
 * this repeat's count.
 */
function childrenIn(box: DropBox, boxes: readonly DropBox[]): Array<{ i: number; rect: Rect }> {
  const order = new Map(box.childPaths.map((p, i) => [p, i]));
  const out: Array<{ i: number; rect: Rect }> = [];
  for (const b of boxes) {
    const i = order.get(b.path);
    if (i === undefined || b === box) continue;
    if (!contains(box.rect, b.rect.x + b.rect.width / 2, b.rect.y + b.rect.height / 2)) continue;
    out.push({ i, rect: b.rect });
  }
  return out;
}

interface GridLine { top: number; bottom: number; cells: Array<{ i: number; rect: Rect }> }

/**
 * A grid wraps, so its cells sit on several lines. Cells whose rectangles
 * overlap vertically (or whose middle lies within the line, for a cell drawn
 * 0 tall) are one line. The pointer picks the line nearest it by y, then the
 * gap by the cells' x midpoints within that line. Past the last cell of a line
 * is the gap before the next line's first cell; below the last line, or past
 * the last cell of it, the end. The marker is a vertical bar as tall as the
 * line, beside the cell the part lands before (or after the line's last cell).
 */
function gridTarget(point: { x: number; y: number }, box: DropBox, cells: Array<{ i: number; rect: Rect }>): DropResult {
  const c = box.rect;
  const t = MARKER_THICKNESS;
  const bar = (at: number, top: number, height: number): Rect =>
    ({ x: clamp(at - t / 2, c.x, Math.max(c.x, c.x + c.width - t)), y: top, width: t, height });
  const n = box.childPaths.length;
  if (!cells.length) return { parentPath: box.path, index: n, marker: bar(c.x, c.y, c.height) };

  // Lines, top to bottom; each line's cells left to right.
  const lines: GridLine[] = [];
  const byTop = [...cells].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x || a.i - b.i);
  for (const cell of byTop) {
    const top = cell.rect.y, bottom = top + cell.rect.height, mid = top + cell.rect.height / 2;
    const line = lines[lines.length - 1];
    if (line && (Math.min(bottom, line.bottom) - Math.max(top, line.top) > 0 || (mid >= line.top && mid <= line.bottom))) {
      line.cells.push(cell);
      line.top = Math.min(line.top, top);
      line.bottom = Math.max(line.bottom, bottom);
    } else lines.push({ top, bottom, cells: [cell] });
  }
  for (const l of lines) l.cells.sort((a, b) => (a.rect.x + a.rect.width / 2) - (b.rect.x + b.rect.width / 2) || a.i - b.i);

  const last = lines[lines.length - 1];
  const tail = (l: GridLine) => l.cells[l.cells.length - 1].rect;
  const end = (l: GridLine): DropResult => {
    const r = tail(l);
    return { parentPath: box.path, index: n, marker: bar(r.x + r.width, l.top, l.bottom - l.top) };
  };
  if (point.y > last.bottom) return end(last);

  const dist = (l: GridLine): number => (point.y < l.top ? l.top - point.y : point.y > l.bottom ? point.y - l.bottom : 0);
  let li = 0;
  for (let k = 1; k < lines.length; k++) if (dist(lines[k]) < dist(lines[li])) li = k;
  const line = lines[li];
  const h = line.bottom - line.top;
  const next = line.cells.findIndex(k => k.rect.x + k.rect.width / 2 > point.x);
  if (next < 0) {
    const after = lines[li + 1];
    if (!after) return end(line);
    const r = tail(line);
    return { parentPath: box.path, index: after.cells[0].i, marker: bar(r.x + r.width, line.top, h) };
  }
  const k = line.cells[next];
  const at = next === 0 ? k.rect.x : (line.cells[next - 1].rect.x + line.cells[next - 1].rect.width + k.rect.x) / 2;
  return { parentPath: box.path, index: k.i, marker: bar(at, line.top, h) };
}
