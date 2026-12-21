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
  /** The axis a container lays its children out along; null for a leaf. */
  container: 'row' | 'column' | null;
  /** The node's children's paths, in design order (from the design, not the DOM). */
  childPaths: string[];
}

export interface DropResult {
  /** The container the part goes into. */
  parentPath: string;
  /** A gap in that container's children as they are now (0 = first, n = last). */
  index: number;
  /** A thin line across the container at that gap. */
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
 * are never a target. Outside every container → null.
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

  const c = best.rect;
  const horizontal = best.container === 'row';
  // This container's children as drawn inside THIS box: a repeated `each` draws
  // the same child paths in every repeat, and only this repeat's count.
  const order = new Map(best.childPaths.map((p, i) => [p, i]));
  const kids: Array<{ i: number; rect: Rect; start: number; end: number; mid: number }> = [];
  for (const b of boxes) {
    const i = order.get(b.path);
    if (i === undefined || b === best) continue;
    const cx = b.rect.x + b.rect.width / 2, cy = b.rect.y + b.rect.height / 2;
    if (!contains(c, cx, cy)) continue;
    const start = horizontal ? b.rect.x : b.rect.y;
    const size = horizontal ? b.rect.width : b.rect.height;
    kids.push({ i, rect: b.rect, start, end: start + size, mid: start + size / 2 });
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
