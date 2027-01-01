/**
 * The pure half of the panel card's editor (`src/room-panel-editor.ts`): which
 * body it shows for a config (`editorState`), the design's blanks as rows with
 * the fill's values (`blankRows`), and every edit it makes, each a new config
 * in which only what was edited changed — every other key, unknown ones
 * included, keeps its value and its place. No DOM, no Lit, no `hass`, so
 * `npm run test:card` can exercise it.
 *
 * A list blank's items are read as the expander reads them (an entity id, or
 * `{ entity, name?, icon? }`; a text list's words; one item alone is a list of
 * one), and an edit writes the list back as a list, bare ids where an item has
 * nothing else. Reading never drops anything: an item the display cannot use
 * is listed (`odd`) in its place, so only Remove takes it out, and fill keys
 * of no declared blank are listed as `strays`, which only `removeStrays`
 * takes out.
 */
import type { BlankKind, TileDesign } from './types';
import { compiledFor } from './designer/compile';
import { MAX_FILL_ITEMS } from './designer/expand';
import { BLANK_KIND_DOMAINS, BLANK_KINDS, ENTITY_ID } from './designer/validate';
import { translate } from './localize';
import { legacyToDesign, panelSource, ROOM_TAG_DEFAULT } from './room-panel-logic';

type Config = Record<string, unknown>;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
/** A key that may throw (a getter in hand-made config) read as absent. */
function read(o: unknown, key: string): unknown {
  try { return isObj(o) ? o[key] : undefined; } catch { return undefined; }
}
const base = (config: unknown): Config => (isObj(config) ? config : {});

/** An entity id as the validator and the panel card read one. */
export function isEntityId(x: unknown): x is string {
  return typeof x === 'string' && ENTITY_ID.test(x);
}

/** Which body the editor shows. */
export type EditorState =
  | { kind: 'design'; design: TileDesign; name: string; screen: string }
  | { kind: 'invalid'; name: string; error: string }
  | { kind: 'legacy' }
  | { kind: 'empty' };

/** The screen as the editor names it: "464 × 404". */
function screenWords(design: unknown): string {
  const s = read(design, 'screen');
  const w = read(s, 'width'), h = read(s, 'height');
  return typeof w === 'number' && typeof h === 'number' ? `${w} × ${h}` : '';
}

/**
 * `design` for a panel design that compiles; `invalid` for a `design` that does
 * not compile as a panel — its name and the first error, in the card's own
 * words; `legacy` for #89's keys and no design; `empty` for neither. A
 * `design` of null is no design, as the card reads it.
 */
export function editorState(config: unknown): EditorState {
  try {
    const src = panelSource(config);
    if ('error' in src) return { kind: 'empty' };
    if (src.legacy) return { kind: 'legacy' };
    const name = typeof read(src.design, 'name') === 'string' ? read(src.design, 'name') as string : '';
    const c = compiledFor(src.design);
    if (!c.panel) return { kind: 'invalid', name, error: translate('en', 'room.not_panel') };
    if (!c.ok || !c.design) return { kind: 'invalid', name, error: c.errors[0]?.message ?? translate('en', 'room.invalid') };
    return { kind: 'design', design: src.design as TileDesign, name, screen: screenWords(src.design) };
  } catch {
    return { kind: 'empty' };
  }
}

/** One item of a list blank, as the editor shows it. */
export interface FillEntry {
  /** The entity id; `''` for a text list's words and an odd item. */
  entity: string;
  name?: string;
  icon?: string;
  /** A text list's item: its words. */
  text?: string;
  /** An item the display cannot use (not an entity, or not words): shown so it can be removed. */
  odd?: true;
}

/** One declared blank and what this display fills it with. */
export interface BlankRow {
  name: string;
  /** The blank's label, else its name. */
  label: string;
  kind: BlankKind;
  list: boolean;
  /** A single blank's value: an entity id, or a text blank's words; `''` unfilled. */
  value: string;
  /** A list blank's items; `[]` for a single blank. */
  items: FillEntry[];
}

const KINDS = new Set<string>(BLANK_KINDS);

/** A fill: the config's `fill` when it is a map, else nothing. */
function fillOf(config: unknown): Config {
  const f = read(config, 'fill');
  return isObj(f) ? f : {};
}

/** A list value as the expander reads it: a list, or one item alone. */
function asList(x: unknown): unknown[] {
  if (Array.isArray(x)) return x;
  return x === undefined || x === null ? [] : [x];
}

/** An entity item: an id, or an object with an `entity` id. */
const isEntityItem = (i: unknown): boolean => isEntityId(i) || isEntityId(read(i, 'entity'));

/** A stored item as the editor shows it, by the list's kind. */
function entryOf(raw: unknown, kind: BlankKind): FillEntry {
  if (kind === 'text') {
    if (typeof raw === 'string') return { entity: '', text: raw };
    if (typeof raw === 'number' && Number.isFinite(raw)) return { entity: '', text: String(raw) };
    return { entity: '', odd: true };
  }
  if (!isEntityItem(raw)) return { entity: '', odd: true };
  if (typeof raw === 'string') return { entity: raw };
  const out: FillEntry = { entity: read(raw, 'entity') as string };
  const name = read(raw, 'name'), icon = read(raw, 'icon');
  if (typeof name === 'string' && name) out.name = name;
  if (typeof icon === 'string' && icon) out.icon = icon;
  return out;
}

/** The blanks a design declares, in order, with a kind the format knows. */
function declared(design: unknown): Array<[string, Record<string, unknown>]> {
  const b = read(design, 'blanks');
  if (!isObj(b)) return [];
  return Object.keys(b).map(k => [k, read(b, k)] as [string, unknown])
    .filter((e): e is [string, Record<string, unknown>] => isObj(e[1]) && typeof e[1].kind === 'string' && KINDS.has(e[1].kind));
}

/**
 * One row per declared blank, in the design's order, with the value the fill
 * gives it: a text blank's words (a number as its text), a single blank's
 * entity id (an item object's `entity`), a list's items. Anything of another
 * type shows as unfilled. Fill keys of no declared blank are `strays`, in the
 * fill's order.
 */
export function blankRows(design: unknown, fill: unknown): { rows: BlankRow[]; strays: string[] } {
  const f = isObj(fill) ? fill : {};
  const blanks = declared(design);
  const rows = blanks.map(([name, def]): BlankRow => {
    const kind = def.kind as BlankKind;
    const list = def.list === true;
    const label = typeof def.label === 'string' && def.label.trim() ? def.label : name;
    const v = own(f, name) ? read(f, name) : undefined;
    if (list) return { name, label, kind, list, value: '', items: asList(v).map(i => entryOf(i, kind)) };
    let value = '';
    if (typeof v === 'string') value = v;
    else if (typeof v === 'number' && Number.isFinite(v) && kind === 'text') value = String(v);
    else if (isEntityId(read(v, 'entity'))) value = read(v, 'entity') as string;
    return { name, label, kind, list, value, items: [] };
  });
  // Every own key the design does not declare, whatever it holds.
  const b = read(design, 'blanks');
  return { rows, strays: Object.keys(f).filter(k => !(isObj(b) && own(b, k))) };
}

/** The config with `fill` replaced in its place (added last when it had none). */
function withFill(config: unknown, fill: Config): Config {
  return { ...base(config), fill };
}

/** The fill with `name` set to `value`, in its place; `undefined` removes it. */
function fillWith(config: unknown, name: string, value: unknown): Config {
  const f = { ...fillOf(config) };
  if (value === undefined) delete f[name];
  else f[name] = value;
  return withFill(config, f);
}

/** An item as it is written: the bare id when it carries nothing else. */
function itemOut(o: Record<string, unknown>): unknown {
  return Object.keys(o).length === 1 && own(o, 'entity') ? o.entity : o;
}

/**
 * Set a blank: an id or a text blank's words, or a list of items. Empty
 * (`''`, spaces, `[]`) removes the blank's key; an emptied fill stays `{}`.
 * A list is written as a list, a bare id for an item with no name or icon.
 * A single blank given the entity its item already has keeps the item (its
 * name and icon): the same config; another entity starts clean, a bare id.
 */
export function setBlank(config: unknown, name: string, value: string | readonly FillEntry[]): Config {
  if (Array.isArray(value)) {
    const items = value.filter(i => isEntityId(i?.entity)).map(i => itemOut({ entity: i.entity, ...(i.name ? { name: i.name } : {}), ...(i.icon ? { icon: i.icon } : {}) }));
    return fillWith(config, name, items.length ? items : undefined);
  }
  const v = typeof value === 'string' ? value.trim() : '';
  if (v && isObj(read(fillOf(config), name)) && read(read(fillOf(config), name), 'entity') === v) return base(config);
  return fillWith(config, name, typeof value === 'string' && value.trim() ? value : undefined);
}

/** A list blank's stored items, every one in its place, and the config with
 *  them replaced (`[]` removes the key). */
function listOf(config: unknown, name: string): unknown[] {
  return [...asList(read(fillOf(config), name))];
}
function withList(config: unknown, name: string, items: unknown[]): Config {
  return fillWith(config, name, items.length ? items : undefined);
}

/** Add an entity (a text list: words) at the end of a list blank; anything
 *  else is the same config. */
export function addItem(config: unknown, name: string, entity: string, kind?: string): Config {
  const v = typeof entity === 'string' ? entity.trim() : '';
  if (kind === 'text' ? !v : !isEntityId(v) || (kind !== undefined && wrongDomain(kind, v))) return base(config);
  return withList(config, name, [...listOf(config, name), v]);
}

/** A text list's item given new words; empty removes it. */
export function setItemText(config: unknown, name: string, index: number, text: string): Config {
  const items = listOf(config, name);
  if (!(index >= 0 && index < items.length)) return base(config);
  const t = typeof text === 'string' ? text.trim() : '';
  if (t) items[index] = t; else items.splice(index, 1);
  return withList(config, name, items);
}

/** Remove a list blank's item; the last one takes the key with it. */
export function removeItem(config: unknown, name: string, index: number): Config {
  const items = listOf(config, name);
  if (!(index >= 0 && index < items.length)) return base(config);
  items.splice(index, 1);
  return withList(config, name, items);
}

/** Move an item from `from` to `to`; out of range, or in place, is the same config. */
export function moveItem(config: unknown, name: string, from: number, to: number): Config {
  const items = listOf(config, name);
  if (!(from >= 0 && from < items.length && to >= 0 && to < items.length) || from === to) return base(config);
  const [it] = items.splice(from, 1);
  items.splice(to, 0, it);
  return withList(config, name, items);
}

/** One key of an item set (or removed, for empty words), its other keys kept. */
function setItemKey(config: unknown, name: string, index: number, key: 'name' | 'icon', text: string): Config {
  const items = listOf(config, name);
  if (!(index >= 0 && index < items.length)) return base(config);
  const raw = items[index];
  // Only an entity item has a name and an icon.
  if (!isEntityItem(raw)) return base(config);
  const o: Record<string, unknown> = typeof raw === 'string' ? { entity: raw } : { ...(raw as Record<string, unknown>) };
  const t = typeof text === 'string' ? text.trim() : '';
  if (t) o[key] = t; else delete o[key];
  items[index] = itemOut(o);
  return withList(config, name, items);
}

/** The name an item shows (the entity's own when empty). */
export function setItemName(config: unknown, name: string, index: number, text: string): Config {
  return setItemKey(config, name, index, 'name', text);
}

/** The icon an item shows, an icon name (`mdi:lamp`); the entity's own when empty. */
export function setItemIcon(config: unknown, name: string, index: number, icon: string): Config {
  return setItemKey(config, name, index, 'icon', icon);
}

/** The fill without the keys of no declared blank; with none, the same config. */
export function removeStrays(config: unknown): Config {
  const c = base(config);
  const { strays } = blankRows(read(c, 'design'), fillOf(c));
  if (!strays.length) return c;
  const f = { ...fillOf(c) };
  for (const k of strays) delete f[k];
  return withFill(c, f);
}

/** The entity domains a blank of `kind` accepts (`BLANK_KIND_DOMAINS`, the
 *  designer's own table). */
export function kindDomains(kind: string): readonly string[] {
  return KINDS.has(kind) ? BLANK_KIND_DOMAINS[kind as BlankKind] : [];
}

/** A list of the domains for a sentence: "light", "switch or fan", "a, b or c". */
function domainWords(d: readonly string[]): string {
  return d.length < 2 ? d.join('') : `${d.slice(0, -1).join(', ')} or ${d[d.length - 1]}`;
}

/**
 * Why an entity id does not go in a blank of `kind`: its domain is not one the
 * kind takes (`kindDomains`) — "Only light entities go here, such as
 * light.stofa_loft." —; `''` when it does, for words (`text`), an unknown kind,
 * and no id.
 */
export function wrongDomain(kind: string, id: string): string {
  const d = kindDomains(kind);
  const t = typeof id === 'string' ? id.trim() : '';
  if (!d.length || !t) return '';
  const dot = t.indexOf('.');
  if (dot > 0 && d.includes(t.slice(0, dot))) return '';
  return `Only ${domainWords(d)} entities go here, such as ${d[0]}.stofa_loft.`;
}

/** The line under a list the display draws only part of: past
 *  `MAX_FILL_ITEMS`, how many it draws; `''` up to it. */
export function listNote(n: number): string {
  return n > MAX_FILL_ITEMS ? `The display draws the first ${MAX_FILL_ITEMS} of these ${n}.` : '';
}

/** #89's keys, which a converted config no longer has (`pages` went into the design). */
const LEGACY_KEYS = ['title', 'temperature', 'humidity', 'lights', 'heating', 'pages'];

/**
 * #89's config as a panel design and its fill (`legacyToDesign`, the card's
 * own conversion, so it draws the same parts): `type`, `design`, `fill`, then
 * every other key in its order; the old keys removed. Never throws.
 */
export function convertLegacy(config: unknown): Config {
  const c = base(config);
  const { design, fill } = legacyToDesign(c);
  const type = read(c, 'type');
  const out: Config = { type: typeof type === 'string' ? type : `custom:${ROOM_TAG_DEFAULT}`, design, fill };
  for (const k of Object.keys(c)) if (!own(out, k) && !LEGACY_KEYS.includes(k)) out[k] = read(c, k);
  return out;
}

/** What the designer's Apply writes: the design and the fill, each in its place. */
export function withDesign(config: unknown, design: unknown, fill: unknown): Config {
  return { ...base(config), design, fill: isObj(fill) ? fill : {} };
}

/** Why a typed height was refused. */
export const HEIGHT_WHY = 'Type a whole number of pixels, or leave it empty to fill the window.';

/** A whole number of px, with or without "px", as the card's `panelHeight` reads one. */
const HEIGHT_PX = /^\s*(\d+)\s*(?:px)?\s*$/i;

/** A typed height: empty is automatic (no value), a whole number of px above 0
 *  its value, "350px" as 350 (the card reads both). */
export function parseHeight(raw: string): { ok: true; value?: number } | { ok: false; reason: string } {
  const t = String(raw ?? '').trim();
  if (!t) return { ok: true };
  const m = HEIGHT_PX.exec(t);
  return m && Number(m[1]) > 0 ? { ok: true, value: Number(m[1]) } : { ok: false, reason: HEIGHT_WHY };
}

/** A stored height as the field shows it: a number as its digits, "350px" as
 *  350, other text as it is (so it can be seen and changed), else empty. */
export function heightShown(h: unknown): string {
  if (typeof h === 'number') return String(h);
  if (typeof h !== 'string') return '';
  const m = HEIGHT_PX.exec(h);
  return m ? m[1] : h;
}

/** The box's height: a number; empty removes the key; anything else is the same config. */
export function setHeight(config: unknown, raw: string): Config {
  const c = base(config);
  const h = parseHeight(raw);
  if (!h.ok) return c;
  const out = { ...c };
  if (h.value === undefined) delete out.height; else out.height = h.value;
  return out;
}

/** The panel's language (`en`, `is`); empty removes the key (Home Assistant's). */
export function setLanguage(config: unknown, lang: string): Config {
  const out = { ...base(config) };
  if (lang) out.language = lang; else delete out.language;
  return out;
}
