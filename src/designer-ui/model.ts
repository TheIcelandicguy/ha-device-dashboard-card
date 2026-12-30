/**
 * The tile designer's edits to a design tree, addressed by path.
 *
 * A path is the string the expander puts on every drawn node (`DrawNode.path`,
 * rendered as `data-p`): `root`, `root.children.1`, `root.children.1.children.0`.
 * The index is the node's place in its parent's `children` in the DESIGN, the
 * same for every kind of container — an `each` child is `….children.N` like a
 * row's — so a path read off the preview addresses a node here directly.
 *
 * Every edit is immutable: the input design is never written (the card's
 * `compiledFor` caches by object identity, and undo history holds old trees).
 * Only the nodes on the path to the change are copied; untouched subtrees keep
 * their identity. Every edit ends with `validateDesign`; a result that fails is
 * refused with the validator's first message (`UI_REASONS` rewords one that
 * names the format) and no design — unless the design was already invalid:
 * then a result is taken when it has no error the input lacked
 * (`invalidEditRefusal`), so a design opened with errors can be repaired.
 * An edit that takes away the last part reading an entity also takes away
 * `own_only: true`, which the validator refuses with no entity to keep to; the
 * shell's `withOwnOnly` would drop it in the same step anyway.
 *
 * Pure: no DOM, no Lit, no `hass`.
 */
import type { DesignNode, DesignTile, TileDesign } from '../types';
import { MAX_DESIGN_DEPTH, validateDesign } from '../designer/validate';
import { namedEntities } from '../designer/compile';

export type EditResult =
  | { ok: true; design: TileDesign; path?: string }
  | { ok: false; reason: string };

const CONTAINERS = new Set<string>(['row', 'column', 'grid', 'each']);

const GONE = 'That part is no longer in the design.';
const NOT_CONTAINER = 'Only a row, column, grid or Per channel block can hold parts.';
const INTO_ITSELF = 'A part cannot be moved into itself.';

/** Validator messages that name the format rather than the designer's parts,
 *  in the designer's words. The validator itself is not changed. */
const UI_REASONS: Readonly<Record<string, string>> = {
  'each cannot be nested inside another each': 'A Per channel block cannot go inside another Per channel block.',
  [`nested deeper than ${MAX_DESIGN_DEPTH} levels`]: 'That is too many levels of rows and columns inside each other.',
};

/** The child indices a path walks from the root, or null when it is not a path. */
function parsePath(path: string): number[] | null {
  if (typeof path !== 'string') return null;
  const parts = path.split('.');
  if (parts[0] !== 'root' || parts.length % 2 === 0) return null;
  const out: number[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i] !== 'children' || !/^(0|[1-9]\d*)$/.test(parts[i + 1])) return null;
    out.push(Number(parts[i + 1]));
  }
  return out;
}

function toPath(indices: number[]): string {
  return indices.reduce<string>((p, i) => `${p}.children.${i}`, 'root');
}

function nodeAtIndices(design: TileDesign, indices: number[]): DesignNode | undefined {
  let node: DesignNode | undefined = design?.root;
  for (const i of indices) {
    if (!node || !Array.isArray(node.children) || i >= node.children.length) return undefined;
    node = node.children[i];
  }
  return node ?? undefined;
}

export function nodeAt(design: TileDesign, path: string): DesignNode | undefined {
  const indices = parsePath(path);
  return indices ? nodeAtIndices(design, indices) : undefined;
}

/** A copy of `design` with the node at `indices` replaced by `fn(node)`; only the
 *  nodes on the way are copied. The node must exist. */
function replaceAt(design: TileDesign, indices: number[], fn: (n: DesignNode) => DesignNode): TileDesign {
  const walk = (node: DesignNode, depth: number): DesignNode => {
    if (depth === indices.length) return fn(node);
    const kids = node.children!.slice();
    kids[indices[depth]] = walk(kids[indices[depth]], depth + 1);
    return { ...node, children: kids };
  };
  return { ...design, root: walk(design.root, 0) };
}

/** A deep copy of plain JSON data, so a node a caller still holds (a palette
 *  item) is never shared with the design. Drops `undefined` values. */
function copyNode(node: DesignNode): DesignNode {
  return JSON.parse(JSON.stringify(node)) as DesignNode;
}

/** A validator message in the designer's words, when it has some. */
export function uiReason(message: string | undefined): string | undefined {
  return message === undefined ? undefined : UI_REASONS[message];
}

/** "The design has an error" / "The design has 3 errors", and what follows. */
export function errorHead(count: number): string {
  return `The design has ${count > 1 ? `${count} errors` : 'an error'}, so the card draws its error tile`;
}

/** The line under the workbench tile for a design that fails the validator:
 *  how many errors, and the first in the designer's words (`UI_REASONS`), or —
 *  where there are none, since the validator's own name the format — the part
 *  it is in (`part`, its outline name) and how to get out of it. Never "undo":
 *  a design opened with errors has nothing to undo. */
export function designErrorLine(errors: ReadonlyArray<{ message: string }>, part?: string): string {
  const head = errorHead(errors.length);
  const ui = uiReason(errors[0]?.message)?.replace(/\.$/, '');
  if (ui) return errors.length > 1 ? `${head}. The first: ${ui}.` : `${head}: ${ui}.`;
  return part ? `${head}. The first is in ${part}: remove it, or fix it in YAML.` : `${head}. Fix it in YAML.`;
}

/** What an edit of a design that was already invalid says when it is not
 *  taken: an error `after` has that `before` did not (compared by message, as
 *  many times as each occurs, since a removal moves every later path) is named
 *  by its own message. An edit that adds none is taken, whether or not it
 *  fixes one: a rename, a Tile setting and a part added beside the bad one
 *  make nothing worse. The model and the shell both use it. */
export function invalidEditRefusal(before: ReadonlyArray<{ message: string }>,
  after: ReadonlyArray<{ message: string }>): string | undefined {
  const left = new Map<string, number>();
  for (const e of before) left.set(e.message, (left.get(e.message) ?? 0) + 1);
  for (const e of after) {
    const n = left.get(e.message) ?? 0;
    if (n === 0) return UI_REASONS[e.message] ?? e.message;
    left.set(e.message, n - 1);
  }
  return undefined;
}

/** `design`, validated. `before`, the design the edit started from: when it was
 *  already invalid, an invalid result is taken unless it adds an error. */
export function finish(design: TileDesign, path?: string, before?: TileDesign): EditResult {
  if (design.own_only === true && design.free !== true && !namedEntities(design).length) {
    const { own_only: _drop, ...rest } = design;
    design = rest as TileDesign;
  }
  const v = validateDesign(design);
  if ('errors' in v) {
    const b = before === undefined ? undefined : validateDesign(before);
    const why = b && 'errors' in b ? invalidEditRefusal(b.errors, v.errors) : undefined;
    if (b && 'errors' in b && why === undefined) return path === undefined ? { ok: true, design } : { ok: true, design, path };
    const m = why ?? v.errors[0]?.message;
    return { ok: false, reason: m === undefined ? 'The design is not valid.' : UI_REASONS[m] ?? m };
  }
  return path === undefined ? { ok: true, design } : { ok: true, design, path };
}

/** Clamp a drop index to the gaps of a list of `len` items. */
function gap(index: number, len: number): number {
  if (!Number.isFinite(index)) return len;
  return Math.max(0, Math.min(len, Math.trunc(index)));
}

function insertAt(design: TileDesign, parent: number[], index: number, node: DesignNode): { design: TileDesign; path: string } {
  const len = nodeAtIndices(design, parent)!.children?.length ?? 0;
  const at = gap(index, len);
  const next = replaceAt(design, parent, p => {
    const kids = (p.children ?? []).slice();
    kids.splice(at, 0, node);
    return { ...p, children: kids };
  });
  return { design: next, path: toPath([...parent, at]) };
}

function removeAt(design: TileDesign, indices: number[]): TileDesign {
  const parent = indices.slice(0, -1);
  const at = indices[indices.length - 1];
  return replaceAt(design, parent, p => {
    const kids = p.children!.slice();
    kids.splice(at, 1);
    return { ...p, children: kids };
  });
}

/** `node` placed in the container at `parentPath`, before the child now at
 *  `index` (clamped; the length or more appends). `path` is where it landed. */
export function insertNode(design: TileDesign, parentPath: string, index: number, node: DesignNode): EditResult {
  const parent = parsePath(parentPath);
  const target = parent ? nodeAtIndices(design, parent) : undefined;
  if (!parent || !target) return { ok: false, reason: GONE };
  if (!CONTAINERS.has(target.type)) return { ok: false, reason: NOT_CONTAINER };
  const done = insertAt(design, parent, index, copyNode(node));
  return finish(done.design, done.path, design);
}

/** The node at `fromPath` moved into the container at `toParentPath`. `index`
 *  is a gap in that container's children as they are BEFORE the move — what a
 *  drop indicator shows — so moving the first of three to index 2 puts it
 *  between the other two. `path` is where it landed. */
export function moveNode(design: TileDesign, fromPath: string, toParentPath: string, index: number): EditResult {
  const from = parsePath(fromPath);
  const to = parsePath(toParentPath);
  if (!from || !to || !nodeAtIndices(design, from)) return { ok: false, reason: GONE };
  if (from.length === 0) return { ok: false, reason: 'The tile itself cannot be moved.' };
  const target = nodeAtIndices(design, to);
  if (!target) return { ok: false, reason: GONE };
  if (to.length >= from.length && from.every((v, i) => to[i] === v)) return { ok: false, reason: INTO_ITSELF };
  if (!CONTAINERS.has(target.type)) return { ok: false, reason: NOT_CONTAINER };

  const node = nodeAtIndices(design, from)!;
  const fromParent = from.slice(0, -1);
  const fromIndex = from[from.length - 1];
  // Removing the node shifts its later siblings down by one, and with them any
  // path that runs through one of them — the target container's included.
  const shifted = to.slice();
  if (shifted.length > fromParent.length && fromParent.every((v, i) => shifted[i] === v)
      && shifted[fromParent.length] > fromIndex) {
    shifted[fromParent.length]--;
  }
  let at = gap(index, target.children?.length ?? 0);
  if (shifted.length === fromParent.length && fromParent.every((v, i) => shifted[i] === v) && fromIndex < at) at--;

  const done = insertAt(removeAt(design, from), shifted, at, node);
  return finish(done.design, done.path, design);
}

/** The design without the node at `path`. `path` in the result is its parent's. */
export function removeNode(design: TileDesign, path: string): EditResult {
  const indices = parsePath(path);
  if (!indices || !nodeAtIndices(design, indices)) return { ok: false, reason: GONE };
  if (indices.length === 0) return { ok: false, reason: 'The tile itself cannot be removed.' };
  return finish(removeAt(design, indices), toPath(indices.slice(0, -1)), design);
}

/** The design with `patch` merged over its `tile` block (the tile's own look and
 *  width). A key whose value in the patch is `undefined` is removed, and the block
 *  goes when it is left empty, so a design that never had one gains nothing. The
 *  root and everything under it keep their identity. */
export function updateTile(design: TileDesign, patch: Partial<DesignTile>): EditResult {
  const out: Record<string, unknown> = { ...(design?.tile ?? {}) };
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (k === '__proto__') continue;
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  const next: TileDesign = { ...design };
  if (Object.keys(out).length) next.tile = out as DesignTile;
  else delete next.tile;
  return finish(next, undefined, design);
}

/** The node at `path` with `patch` merged over it. A key whose value in the patch
 *  is `undefined` is removed from the node. */
export function updateNode(design: TileDesign, path: string, patch: Partial<DesignNode>): EditResult {
  const indices = parsePath(path);
  if (!indices || !nodeAtIndices(design, indices)) return { ok: false, reason: GONE };
  const next = replaceAt(design, indices, n => {
    const out: Record<string, unknown> = { ...n };
    for (const [k, v] of Object.entries(patch ?? {})) {
      if (k === '__proto__') continue;
      if (v === undefined) delete out[k];
      // Copied, so an object the caller keeps (a style it goes on editing) is
      // never part of the design.
      else out[k] = typeof v === 'object' && v !== null ? JSON.parse(JSON.stringify(v)) : v;
    }
    return out as unknown as DesignNode;
  });
  return finish(next, path, design);
}
