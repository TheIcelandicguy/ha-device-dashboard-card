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
