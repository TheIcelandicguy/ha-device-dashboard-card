/**
 * Compiling a tile design: validate once, remember the answer.
 *
 * The card re-renders every tile on every state push, so `compiledFor()` is on
 * the hot path and is called with the SAME object out of the config each time.
 * That case is O(1): a WeakMap keyed by object identity answers before anything
 * is serialised. Only on an identity miss is the design's JSON computed and the
 * 64-entry keyed cache consulted, which is what lets an equal design arriving
 * as a different object (a config reload) reuse the earlier result.
 *
 * The keyed cache's key is the JSON string itself, not its hash, so two designs
 * whose hashes collide can never be confused. `hash` is FNV-1a (32-bit, hex) of
 * that JSON, for display and quick comparison only.
 *
 * Caveat: the identity cache assumes a design object is not mutated after it is
 * compiled. Config objects are replaced, not edited in place.
 *
 * Pure: no DOM, no Lit. Never throws, whatever it is given.
 */
import type { BlankDef, DesignNode, DeviceProfile, TileDesign } from '../types';
import { panelRows, validateDesign, MAX_DESIGN_ERRORS, MAX_DESIGN_NODES, type DesignError } from './validate';

export interface CompiledDesign {
  ok: boolean;
  errors: DesignError[];
  design?: TileDesign;
  /** True when a part binds a role (not only fixed entities and text). A role
   *  read only by `states` does not count: such a design draws on every device,
   *  as a design of text does, and its states apply where the role resolves. */
  usesRoles: boolean;
  /**
   * An INVALID design's `applies_to`, when that field itself was valid — so a
   * design with an error elsewhere can still say which device types it was for,
   * and the card can skip it for the others instead of drawing its error tile on
   * every tile it is a candidate for. Absent on a valid design (read
   * `design.applies_to`), and when unset or not readable.
   */
  appliesTo?: DeviceProfile[];
  /**
   * The entity ids a design with `own_only: true` names (every part's `entity`,
   * once each), built here so the card's skip test reads a list rather than the
   * tree. Absent when `own_only` is absent or false. An INVALID design has it
   * when `own_only` itself was valid and the error list was not cut short, as
   * `appliesTo`; its ids are read off the raw tree, bounded by the node cap.
   */
  ownEntities?: string[];
  /**
   * True for a free design (`free: true`), valid or not. An INVALID design has
   * it whenever its `free` is the boolean true — read off the raw object, so a
   * full error list does not hide it: a design that says it is free is never
   * drawn on a device tile, and its error tile shows in Special tiles only.
   * Absent otherwise (a device design, or a `free` that is not a boolean).
   */
  free?: true;
  /**
   * True for a panel (`panel: true`), valid or not, read off the raw object as
   * `free` is; a panel always has `free` too. The panel card draws it; a
   * device tile never does, and neither does Special tiles.
   */
  panel?: true;
  /** A valid panel's rows: `panelRows(screen)`. Absent otherwise. */
  rows?: number;
  /** A valid panel's blanks, by name (`{}` when it declares none). Absent otherwise. */
  blanks?: Record<string, BlankDef>;
  /** Stable hash of the design's JSON; the cache key. */
  hash: string;
}

const CACHE_LIMIT = 64;
/** The hash of a design that could not be serialised. */
const UNSERIALISABLE_HASH = '00000000';

const keyed = new Map<string, CompiledDesign>();
let byIdentity = new WeakMap<object, CompiledDesign>();
let hits = 0;
let misses = 0;

/** FNV-1a, 32-bit, as 8 hex digits. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The design's JSON, or `undefined` when it cannot be serialised (cyclic, BigInt, a throwing getter…). */
function serialise(raw: unknown): string | undefined {
  try {
    const json = JSON.stringify(raw);
    return typeof json === 'string' ? json : undefined;
  } catch {
    return undefined;
  }
}

/** Any node carrying a role — a leaf, since the validator refuses one on a
 *  container. Walks a validated tree only, so it is bounded. */
function bindsRole(design: TileDesign): boolean {
  const stack: DesignNode[] = [design.root];
  while (stack.length) {
    const n = stack.pop() as DesignNode;
    if (n.role !== undefined) return true;
    if (n.children) for (const c of n.children) stack.push(c);
  }
  return false;
}

function build(raw: unknown, json: string | undefined): CompiledDesign {
  if (json === undefined) {
    return {
      ok: false,
      errors: [{ path: '', message: 'the design cannot be serialised (cyclic or unsupported value)' }],
      usesRoles: false,
      hash: UNSERIALISABLE_HASH,
    };
  }
  const hash = fnv1a(json);
  const v = validateDesign(raw);
  if (v.ok === true) {
    const own = v.design.own_only === true ? { ownEntities: namedEntities(v.design) } : {};
    const free = v.design.free === true || v.design.panel === true ? { free: true as const } : {};
    // The validator has checked the screen of a valid panel.
    const panel = v.design.panel === true && v.design.screen
      ? { panel: true as const, rows: panelRows(v.design.screen), blanks: cleanBlanks(v.design.blanks) } : {};
    return { ok: true, errors: [], design: v.design, usesRoles: bindsRole(v.design), hash, ...own, ...free, ...panel };
  }
  const errors = (v as { errors: DesignError[] }).errors;
  return { ok: false, errors, usesRoles: false, hash, ...readableAppliesTo(raw, errors), ...readableOwnOnly(raw, errors), ...readableFree(raw) };
}

/** A valid panel's blanks as a fresh object: own keys only, every entry and
 *  its keys set to `undefined` left out, so an equal design compiled from
 *  another object (the cache by JSON) has the same blanks, and the caller's
 *  object is never handed out. */
function cleanBlanks(raw: Record<string, BlankDef> | undefined): Record<string, BlankDef> {
  const out: Record<string, BlankDef> = {};
  if (!raw) return out;
  for (const name of Object.keys(raw)) {
    const d = raw[name];
    if (d === undefined) continue;
    const c: BlankDef = { kind: d.kind };
    if (d.label !== undefined) c.label = d.label;
    if (d.list === true) c.list = true;
    out[name] = c;
  }
  return out;
}

/** `free` off a design that failed validation: the boolean true, read off the
 *  raw object. Only that value passes the validator, so it is readable whatever
 *  else failed; the safe direction, since it only ever keeps a design off device tiles.
 *  `panel: true` is read the same way and brings `free` with it. */
function readableFree(raw: unknown): { free?: true; panel?: true } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const r = raw as { free?: unknown; panel?: unknown };
  if (r.panel === true) return { free: true, panel: true };
  return r.free === true ? { free: true } : {};
}

/** Every string `entity` in the tree, once each, in tree order. Walks at most
 *  `MAX_DESIGN_NODES` nodes, so it is bounded on a raw (unvalidated) tree too.
 *  The card reads it for the entities its free tiles name (its re-render set). */
export function namedEntities(raw: unknown): string[] {
  const out: string[] = [];
  const root = typeof raw === 'object' && raw !== null ? (raw as { root?: unknown }).root : undefined;
  const stack: unknown[] = [root];
  let seen = 0;
  while (stack.length && seen < MAX_DESIGN_NODES) {
    const n = stack.pop();
    if (typeof n !== 'object' || n === null || Array.isArray(n)) continue;
    seen++;
    const e = (n as { entity?: unknown }).entity;
    if (typeof e === 'string' && !out.includes(e)) out.push(e);
    const kids = (n as { children?: unknown }).children;
    if (Array.isArray(kids)) for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return out;
}

/** Every string `info` (a house info item) in the tree, once each, in tree
 *  order; bounded as `namedEntities`. The card reads it to know whether its
 *  free tiles need any state push (and a clock) to stay current. */
export function namedInfo(raw: unknown): string[] {
  const out: string[] = [];
  const root = typeof raw === 'object' && raw !== null ? (raw as { root?: unknown }).root : undefined;
  const stack: unknown[] = [root];
  let seen = 0;
  while (stack.length && seen < MAX_DESIGN_NODES) {
    const n = stack.pop();
    if (typeof n !== 'object' || n === null || Array.isArray(n)) continue;
    seen++;
    const k = (n as { info?: unknown }).info;
    if (typeof k === 'string' && !out.includes(k)) out.push(k);
    const kids = (n as { children?: unknown }).children;
    if (Array.isArray(kids)) for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return out;
}

/** `own_only` off a design that failed validation, as `readableAppliesTo`. */
function readableOwnOnly(raw: unknown, errors: DesignError[]): { ownEntities?: string[] } {
  if (errors.length >= MAX_DESIGN_ERRORS || typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  if ((raw as { own_only?: unknown }).own_only !== true) return {};
  if (errors.some(e => e.path === 'own_only')) return {};
  return { ownEntities: namedEntities(raw) };
}

/** `applies_to` off a design that failed validation, if no error touches it. A
 *  full error list may have stopped before checking it, so that reads as unknown. */
function readableAppliesTo(raw: unknown, errors: DesignError[]): { appliesTo?: DeviceProfile[] } {
  if (errors.length >= MAX_DESIGN_ERRORS || typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const list = (raw as { applies_to?: unknown }).applies_to;
  if (!Array.isArray(list) || !list.length) return {};
  if (errors.some(e => e.path === 'applies_to' || e.path.startsWith('applies_to['))) return {};
  return { appliesTo: list.slice() as DeviceProfile[] };
}

/** Validate a design, uncached. Never throws. */
export function compileDesign(raw: unknown): CompiledDesign {
  return build(raw, serialise(raw));
}

/** Compile through a cache: by object identity first, then by the design's JSON. */
export function compiledFor(raw: unknown): CompiledDesign {
  const isObject = typeof raw === 'object' && raw !== null;
  if (isObject) {
    const known = byIdentity.get(raw as object);
    if (known) { hits++; return known; }
  }

  const json = serialise(raw);
  let result: CompiledDesign | undefined;
  if (json === undefined) {
    misses++;
    result = build(raw, json); // not stored in the keyed cache
  } else {
    result = keyed.get(json);
    if (result) {
      hits++;
    } else {
      misses++;
      result = build(raw, json);
      keyed.set(json, result);
      if (keyed.size > CACHE_LIMIT) keyed.delete(keyed.keys().next().value as string); // oldest inserted
    }
  }
  if (isObject) byIdentity.set(raw as object, result);
  return result;
}

export function compileCacheStats(): { hits: number; misses: number; size: number } {
  return { hits, misses, size: keyed.size };
}

export function clearCompileCache(): void {
  keyed.clear();
  hits = 0;
  misses = 0;
  byIdentity = new WeakMap<object, CompiledDesign>(); // a WeakMap has no clear()
}
