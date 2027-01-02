/**
 * Where the designer keeps designs that are not published yet: the user's own
 * storage in Home Assistant (`frontend/get_user_data` / `frontend/set_user_data`,
 * per user, follows them across devices), and this browser's `localStorage`
 * when Home Assistant refuses. Both hold `{ version: 1, designs: PrivateDesign[] }`
 * under the key `ha_device_dashboard_designs`.
 *
 * The rules, in the order they matter:
 * - Nothing already saved is lost. A place is written only after it was read,
 *   and a value of another version is never overwritten; entries this code does
 *   not recognise are carried over as they were.
 * - `save` says where the design went. It rejects only when neither place took
 *   it — the one case a caller must not be told it is saved. `list` and `remove`
 *   never reject; `remove` says the design is gone only when it could confirm
 *   that, so a caller never drops a row for a design still kept. When Home
 *   Assistant cannot be read, or refuses the write, nothing is touched — this
 *   browser's copy is left too — and the answer names the account. The store
 *   cannot tell an account that failed to answer from a browser with no Home
 *   Assistant at all (both are a rejected `callWS`), so there is no browser-only
 *   delete. When the account is fine but this browser's copy cannot be written,
 *   the answer names the browser. A browser that cannot be read is not where
 *   anything was listed from, so it does not count.
 * - `create` is `save` that refuses an id either place already holds, decided
 *   on a fresh read inside the same one-at-a-time chain, so nothing listed or
 *   not is overwritten by a design new to the store.
 * - `list` reads both places and merges them, newest `updated` per id, so a
 *   design that only reached the browser while Home Assistant was refusing is
 *   still listed once Home Assistant answers again. `listAll` also says whether
 *   the account was read: a list made without it may lack designs the account
 *   holds, and the shell then opens a dashboard design without storing a copy
 *   (`openChoice`).
 * - Operations on one store run one at a time, in call order. `save` and
 *   `remove` each read the whole value, change it and write it back; two of
 *   them overlapping would each write what they read, and the second write
 *   would drop a design the first had already reported saved.
 * - What comes back is untrusted: an entry that is not the expected shape is
 *   skipped on its own. A design that fails `validateDesign` is still listed —
 *   the designer shows its errors rather than losing it.
 *
 * Publishing (`config-ops.ts`) never goes through here, so it cannot delete the
 * private copy.
 *
 * Pure apart from the two injected dependencies, so it compiles to CJS and the
 * tests hand it fakes: nothing here reads `window` or `import.meta`.
 */
import type { TileDesign } from '../types';
import { isPlainObject, plainObjectOr } from '../import-guards';
import { isUsableDesignId } from './config-ops';

/** The key under both Home Assistant's user data and `localStorage`. */
export const DESIGNS_STORAGE_KEY = 'ha_device_dashboard_designs';
/** The key panels are kept under, in both places, apart from tile designs
 *  (`createPanelStore`): the same envelope, entries `{ id, name, design, kind:
 *  'panel', updated, uses? }`. */
export const PANELS_STORAGE_KEY = 'ha_device_dashboard_panels';
/** The shape version this code reads and writes. */
export const DESIGNS_STORE_VERSION = 1;

export interface PrivateDesign {
  id: string;
  design: TileDesign;
  /** When it was last saved, an ISO timestamp; the newer copy wins in `list`. */
  updated: string;
  /** The id it was last published under, when it has been. */
  publishedAs?: string;
  /** `designSignature` of what this record last published under `publishedAs`
   *  (or, for a copy made from the dashboard, of the design it was made from).
   *  `publishedAs` is a bare id that every card and dashboard shares, so this
   *  is how the designer tells its own published copy from another card's
   *  design under the same id. Absent on a record made before it was kept:
   *  that one is not known either way. */
  publishedSig?: string;
  /** What it published there before that (`earlierSigs`), oldest first. The
   *  dashboard can still hold one of these: an Update made in an edit dialog
   *  that was then cancelled, or made from another card or dashboard that has
   *  this design too. */
  publishedBefore?: string[];
  /** A panel's record (`createPanelStore`) only: always `'panel'`. */
  kind?: 'panel';
  /** A panel's record only: its name as the list shows it. */
  name?: string;
  /** A panel's record only: its uses (`{ name, fill }`, read by `usesFrom`),
   *  carried untouched until they are edited; an entry that is not a use is
   *  kept after them. */
  uses?: unknown;
  /** A panel's record only: any other key it was stored with, carried through
   *  a save untouched (`panelRecordExtras`). */
  [extra: string]: unknown;
}

/** The keys a record is made of; a panel's other keys are its extras. */
const RECORD_KEYS = new Set(['id', 'design', 'updated', 'publishedAs', 'publishedSig', 'publishedBefore', 'kind', 'name']);
/** Keys never copied off stored data: each would reach an object's prototype. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** A panel record's own keys beside the ones it is made of (`uses` and any key
 *  another version wrote), to be carried through a save as they were. */
export function panelRecordExtras(p: PrivateDesign | Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!p) return out;
  for (const k of Object.keys(p)) {
    if (RECORD_KEYS.has(k) || UNSAFE_KEYS.has(k)) continue;
    Object.defineProperty(out, k, { value: (p as Record<string, unknown>)[k], enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** A stored panel's copy under `id`, named `name`: its design and every key
 *  it was stored with (`panelRecordExtras`: its uses and any key another
 *  version wrote) deep-copied, with a new `updated`; its id and name its own. */
export function panelRecordCopy(p: PrivateDesign, id: string, name: string, updated: string): PrivateDesign {
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const design = { ...clone(p.design), name };
  const out: PrivateDesign = { id, design, updated, kind: 'panel', name };
  for (const [k, v] of Object.entries(panelRecordExtras(p))) {
    if (v === undefined) continue;
    let copy: unknown;
    try { copy = clone(v); } catch { continue; }
    Object.defineProperty(out, k, { value: copy, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** How many earlier signatures a record keeps. */
export const MAX_PUBLISHED_BEFORE = 8;

/** `publishedBefore` once `next` is published: the earlier signatures and the
 *  last one (`last`), without `next`, each once, the newest
 *  `MAX_PUBLISHED_BEFORE`. Undefined when there are none. */
export function earlierSigs(before: readonly string[] | undefined, last: string | undefined, next: string): string[] | undefined {
  const out: string[] = [];
  for (const s of [...(before ?? []), ...(last ? [last] : [])]) {
    if (s === next) continue;
    const at = out.indexOf(s);
    if (at >= 0) out.splice(at, 1);
    out.push(s);
  }
  return out.length ? out.slice(-MAX_PUBLISHED_BEFORE) : undefined;
}

/** What `designSignature` gives: eight lower-case hex characters. */
const SIGNATURE = /^[0-9a-f]{8}$/;

/** A short signature of a design: FNV-1a (32 bit) over its JSON with every
 *  object's keys sorted, so the same design read back in another key order
 *  signs the same. Not a security measure — two designs telling apart. */
export function designSignature(design: unknown): string {
  const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v as object).sort().map(k => [k, canon((v as Record<string, unknown>)[k])]))
      : v;
  let text: string;
  try { text = JSON.stringify(canon(design)) ?? ''; } catch { text = ''; }
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export interface DesignStore {
  list(): Promise<PrivateDesign[]>;
  /** `list`, and whether the account was read for it: when it was not, the list
   *  is this browser's alone, and the account may hold designs it lacks. */
  listAll(): Promise<{ designs: PrivateDesign[]; accountRead: boolean }>;
  /** Write `d` over the design stored under its id. In the panel store a
   *  record under that id it does not list (another version's, a hand edit) is
   *  never written over: it writes nothing and answers as a refused `create`
   *  does, with every id held, so the caller stores it under a fresh one. */
  save(d: PrivateDesign): Promise<CreateResult>;
  /** `save`, only when neither place holds a design under `d.id` yet; else it
   *  writes nothing and answers with every id the two places hold, read just
   *  now (an account that could not be read gives none, and `accountRead`
   *  false). The first save of a design new to the store goes through here, so
   *  a list gone stale — another tab saving the same name — never makes it
   *  write over one. */
  create(d: PrivateDesign): Promise<CreateResult>;
  /** Gone from every place it could be listed from; or not, with the place that
   *  kept it: `account` when Home Assistant could not be read or refused the
   *  write (nothing is changed then), `browser` when this browser's copy could
   *  not be written. Never rejects. */
  remove(id: string): Promise<RemoveResult>;
}

/** What `remove` did. `where` names the place that kept the design. */
export type RemoveResult = { gone: true } | { gone: false; where: 'account' | 'browser' };

/** What `create` did: stored, as `save` would say, or refused because the id
 *  already holds a design. */
export type CreateResult = { where: 'account' | 'browser' } | { taken: string[]; accountRead: boolean };

type Hass = { callWS(msg: object): Promise<unknown> };
type BrowserStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** A place's contents: its raw entries, or a value that must not be overwritten. */
type Read =
  | { kind: 'ok'; raw: unknown[] }
  | { kind: 'foreign' }
  | { kind: 'failed' };

/** One stored entry, or undefined when it is not one. With `panel`, a panel's
 *  record: `kind: 'panel'` (another kind is not one), its `name` (the design's
 *  when it has none) and `uses` as they were; it is never published. */
export function privateDesignFrom(raw: unknown, panel = false): PrivateDesign | undefined {
  if (!isPlainObject(raw)) return undefined;
  const { id, design, updated, publishedAs, publishedSig, publishedBefore } = raw;
  if (!isUsableDesignId(id) || !isPlainObject(design) || typeof updated !== 'string' || !updated) return undefined;
  const out: PrivateDesign = { id, design: design as unknown as TileDesign, updated };
  if (panel) {
    // Under the panel key only a panel is one: a tile design there (another
    // version's, a hand edit) is left where it is, unlisted (`withEntry`).
    if (raw.kind !== undefined && raw.kind !== 'panel') return undefined;
    if ((design as { panel?: unknown }).panel !== true) return undefined;
    out.kind = 'panel';
    const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name : typeof design.name === 'string' ? design.name : undefined;
    if (name !== undefined) out.name = name;
    for (const [k, v] of Object.entries(panelRecordExtras(raw))) {
      if (v !== undefined) Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  if (isUsableDesignId(publishedAs)) {
    out.publishedAs = publishedAs;
    if (typeof publishedSig === 'string' && SIGNATURE.test(publishedSig)) out.publishedSig = publishedSig;
    if (Array.isArray(publishedBefore)) {
      const before = publishedBefore.filter((s): s is string => typeof s === 'string' && SIGNATURE.test(s)).slice(-MAX_PUBLISHED_BEFORE);
      if (before.length) out.publishedBefore = before;
    }
  }
  return out;
}

/**
 * What a stored value holds. Nothing, or something that is not ours (not an
 * object, no `version`, a `designs` that is not a list), reads as empty and may
 * be overwritten; an object with another `version` is foreign and may not.
 */
function readValue(value: unknown): Read {
  const o = plainObjectOr<Record<string, unknown> | undefined>(value, undefined);
  if (!o) return { kind: 'ok', raw: [] };
  if (o.version !== undefined && o.version !== DESIGNS_STORE_VERSION) return { kind: 'foreign' };
  if (o.version !== DESIGNS_STORE_VERSION || !Array.isArray(o.designs)) return { kind: 'ok', raw: [] };
  return { kind: 'ok', raw: o.designs };
}

function stamp(d: PrivateDesign): number {
  const t = Date.parse(d.updated);
  return Number.isFinite(t) ? t : -Infinity;
}

/** Is `a` newer than `b`? By time when both parse, else by the strings. */
function newer(a: PrivateDesign, b: PrivateDesign): boolean {
  const ta = stamp(a), tb = stamp(b);
  if (ta !== tb) return ta > tb;
  return a.updated > b.updated;
}

/** Recognised entries into `into`, keeping the newest per id (the first on a tie). */
function mergeInto(into: Map<string, PrivateDesign>, raw: unknown[], panel: boolean): void {
  for (const r of raw) {
    const d = privateDesignFrom(r, panel);
    if (!d) continue;
    const have = into.get(d.id);
    if (!have || newer(d, have)) into.set(d.id, d);
  }
}

const entryId = (r: unknown): unknown => (isPlainObject(r) ? r.id : undefined);

/** `raw` with the entries `mine` says are `entry`'s replaced by `entry`; the rest as they were. */
function withEntry(raw: unknown[], entry: PrivateDesign, mine: (r: unknown, id: string) => boolean): unknown[] {
  return [...raw.filter(r => !mine(r, entry.id)), entry];
}

const envelope = (designs: unknown[]) => ({ version: DESIGNS_STORE_VERSION, designs });

/** Panels: `createUserStore` under `PANELS_STORAGE_KEY`, every rule the same. */
export function createPanelStore(hass: Hass, storage: BrowserStorage): DesignStore {
  return createUserStore(hass, storage, { key: PANELS_STORAGE_KEY, panel: true });
}

export function createUserStore(hass: Hass, storage: BrowserStorage, opts: { key?: string; panel?: boolean } = {}): DesignStore {
  const key = opts.key ?? DESIGNS_STORAGE_KEY;
  const panel = opts.panel === true;
  /** An entry this store lists under `id`: in the panel store only a record
   *  read as a panel, so one it does not recognise is never written over or
   *  removed by an id match. */
  const mine = (r: unknown, id: string): boolean => entryId(r) === id && (!panel || privateDesignFrom(r, true) !== undefined);
  /** An entry under `id` this store does not list (the panel store only). */
  const unlisted = (r: unknown, id: string): boolean => panel && entryId(r) === id && privateDesignFrom(r, true) === undefined;

  /** One operation at a time, in call order. A failed one does not stop the next. */
  let chain: Promise<unknown> = Promise.resolve();
  function run<T>(op: () => Promise<T>): Promise<T> {
    const result = chain.then(op, op);
    chain = result.catch(() => undefined);
    return result;
  }

  async function readAccount(): Promise<Read> {
    try {
      const res = await hass.callWS({ type: 'frontend/get_user_data', key });
      return readValue(plainObjectOr<Record<string, unknown>>(res, {}).value);
    } catch {
      return { kind: 'failed' };
    }
  }

  async function writeAccount(designs: unknown[]): Promise<boolean> {
    try {
      await hass.callWS({ type: 'frontend/set_user_data', key, value: envelope(designs) });
      return true;
    } catch {
      return false;
    }
  }

  function readBrowser(): Read {
    let text: string | null;
    try { text = storage.getItem(key); } catch { return { kind: 'failed' }; }
    if (text === null || text === undefined) return { kind: 'ok', raw: [] };
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { return { kind: 'ok', raw: [] }; }
    return readValue(parsed);
  }

  function writeBrowser(designs: unknown[]): boolean {
    try {
      storage.setItem(key, JSON.stringify(envelope(designs)));
      return true;
    } catch {
      return false;
    }
  }

  /** Take `id` out of the browser copy; never throws. False only when this
   *  browser holds it and could not be written. A browser that cannot be read
   *  is not where anything was listed from, so it counts as not holding it. */
  function dropFromBrowser(id: string): boolean {
    const br = readBrowser();
    if (br.kind !== 'ok' || !br.raw.some(r => mine(r, id))) return true;
    return writeBrowser(br.raw.filter(r => !mine(r, id)));
  }

  const listAll = () => run(async () => {
    const merged = new Map<string, PrivateDesign>();
    const acc = await readAccount();
    if (acc.kind === 'ok') mergeInto(merged, acc.raw, panel);
    const br = readBrowser();
    if (br.kind === 'ok') mergeInto(merged, br.raw, panel);
    const designs = [...merged.values()].sort((a, b) =>
      (newer(a, b) ? -1 : newer(b, a) ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { designs, accountRead: acc.kind !== 'failed' };
  });

  function entryOf(d: PrivateDesign): PrivateDesign {
    const entry = privateDesignFrom(panel ? { ...d, kind: 'panel' } : d, panel);
    if (!entry) throw new Error('This design cannot be stored: it needs a usable id, a design and an updated time.');
    return entry;
  }

  /** Write `entry` to the account (read as `acc`), else to this browser. */
  async function put(entry: PrivateDesign, acc: Read): Promise<{ where: 'account' | 'browser' }> {
    if (acc.kind === 'ok' && await writeAccount(withEntry(acc.raw, entry, mine))) {
      // The account now holds the newest copy; an older one in this browser
      // would only shadow it on another clock.
      dropFromBrowser(entry.id);
      return { where: 'account' };
    }
    const br = readBrowser();
    if (br.kind === 'ok' && writeBrowser(withEntry(br.raw, entry, mine))) return { where: 'browser' };
    throw new Error('The design could not be saved: Home Assistant refused it, and this browser could not keep it either.');
  }

  return {
    listAll,
    list: () => listAll().then(r => r.designs),

    save: (d) => run(async (): Promise<CreateResult> => {
      const entry = entryOf(d);
      const acc = await readAccount();
      if (panel) {
        const br = readBrowser();
        const raw = [...(acc.kind === 'ok' ? acc.raw : []), ...(br.kind === 'ok' ? br.raw : [])];
        if (raw.some(r => unlisted(r, entry.id))) {
          return { taken: [...new Set(raw.map(entryId).filter((id): id is string => typeof id === 'string'))], accountRead: acc.kind !== 'failed' };
        }
      }
      return put(entry, acc);
    }),

    create: (d) => run(async (): Promise<CreateResult> => {
      const entry = entryOf(d);
      const acc = await readAccount();
      const br = readBrowser();
      const held = [...(acc.kind === 'ok' ? acc.raw : []), ...(br.kind === 'ok' ? br.raw : [])]
        .map(entryId).filter((id): id is string => typeof id === 'string');
      if (held.includes(entry.id)) return { taken: [...new Set(held)], accountRead: acc.kind !== 'failed' };
      return put(entry, acc);
    }),

    remove: (id) => run(async (): Promise<RemoveResult> => {
      if (typeof id !== 'string') return { gone: false, where: 'browser' };
      const acc = await readAccount();
      // Unreadable: the account may hold it, and a delete cannot be confirmed.
      // Leave this browser's copy too, so the design and its row stay together.
      if (acc.kind === 'failed') return { gone: false, where: 'account' };
      if (acc.kind === 'ok' && acc.raw.some(r => mine(r, id))) {
        // Refused: the same, for the same reason.
        if (!(await writeAccount(acc.raw.filter(r => !mine(r, id))))) return { gone: false, where: 'account' };
      }
      return dropFromBrowser(id) ? { gone: true } : { gone: false, where: 'browser' };
    }),
  };
}
