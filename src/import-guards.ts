/**
 * Shape checks for values the editor did not write itself: a snapshot file
 * someone picked, a `localStorage` entry, a style block being patched.
 *
 * `JSON.parse` returns whatever was stored — `null`, a number, an array — and a
 * cast does not change that. Each of these was a cast, so one bad entry threw
 * inside a render or replaced the card's config with something that was not a
 * config. Pure, so the rules are tested rather than trusted.
 */

/** A plain `{…}` object: not null, not an array, not a class instance. */
export function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** `v` when it is a plain object, otherwise the fallback. */
export function plainObjectOr<T>(v: unknown, fallback: T): T {
  return isPlainObject(v) ? v as T : fallback;
}

/** The card type a snapshot file must carry to be loaded. */
export const CARD_TYPE = 'custom:ha-device-dashboard';

/**
 * The card config inside an imported snapshot file, or undefined when the file
 * is not one.
 *
 * Two shapes are accepted: the config itself (what Export writes) and
 * `{ card: … }` (the manual backups). Beyond the type, `views` is checked
 * because the editor and the card both iterate it without asking — a string
 * there is a white screen, not a missing tab bar.
 */
export function snapshotConfigFrom(parsed: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(parsed)) return undefined;
  const config = parsed.type === CARD_TYPE ? parsed : parsed.card;
  if (!isPlainObject(config) || config.type !== CARD_TYPE) return undefined;
  if (config.views !== undefined
      && !(Array.isArray(config.views) && config.views.every(isPlainObject))) return undefined;
  return config;
}

/** A saved setup as the editor keeps it in this browser. */
export interface SavedSnapshot { saved: string; config: Record<string, unknown> }

/**
 * The saved setups read back from this browser: every entry `{ saved, config }`
 * whose `config` is a card config (`snapshotConfigFrom`; a missing `type`, as
 * older builds saved, is allowed), the rest skipped on their own — a `null`, an
 * entry with no config, or one whose `views` is not a list of views. Without
 * this one bad entry threw inside the Load menu's render, or loaded `undefined`
 * as the card config.
 */
export function snapshotsFrom(v: unknown): Record<string, SavedSnapshot> {
  const out: Record<string, SavedSnapshot> = {};
  if (!isPlainObject(v)) return out;
  for (const [name, e] of Object.entries(v)) {
    if (name === '__proto__' || !isPlainObject(e) || !isPlainObject(e.config)) continue;
    if (!snapshotConfigFrom({ ...e.config, type: CARD_TYPE })) continue;
    out[name] = { ...e, saved: typeof e.saved === 'string' ? e.saved : '', config: e.config } as SavedSnapshot;
  }
  return out;
}

/** The saved palettes read back from this browser: every entry that is a map
 *  of colour strings, the rest skipped on their own. */
export function palettesFrom(v: unknown): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!isPlainObject(v)) return out;
  for (const [name, e] of Object.entries(v)) {
    if (name === '__proto__' || !isPlainObject(e) || !Object.values(e).every(x => typeof x === 'string')) continue;
    out[name] = e as Record<string, string>;
  }
  return out;
}

/**
 * A copy without the keys whose value is `undefined`.
 *
 * "Unset" in this config means the key is absent. A key present with the value
 * `undefined` is absent to the cascade and present to `Object.keys`, so a block
 * holding only those was kept as an entry and counted as a customisation.
 */
export function dropUndefined<T extends object>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return out;
}
