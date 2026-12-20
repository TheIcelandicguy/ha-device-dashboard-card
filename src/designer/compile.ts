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
import type { DesignNode, DeviceProfile, TileDesign } from '../types';
import { validateDesign, MAX_DESIGN_ERRORS, type DesignError } from './validate';

export interface CompiledDesign {
  ok: boolean;
  errors: DesignError[];
  design?: TileDesign;
  /** True when any node or state binds a role (not only fixed entities and text). */
  usesRoles: boolean;
  /**
   * An INVALID design's `applies_to`, when that field itself was valid — so a
   * design with an error elsewhere can still say which device types it was for,
   * and the card can skip it for the others instead of drawing its error tile on
   * every tile it is a candidate for. Absent on a valid design (read
   * `design.applies_to`), and when unset or not readable.
   */
  appliesTo?: DeviceProfile[];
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

/** Any node, or any state's `when`, carrying a role. Walks a validated tree only, so it is bounded. */
function bindsRole(design: TileDesign): boolean {
  if (design.states?.some(s => s.when?.role !== undefined)) return true;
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
  if (v.ok === true) return { ok: true, errors: [], design: v.design, usesRoles: bindsRole(v.design), hash };
  const errors = (v as { errors: DesignError[] }).errors;
  return { ok: false, errors, usesRoles: false, hash, ...readableAppliesTo(raw, errors) };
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
