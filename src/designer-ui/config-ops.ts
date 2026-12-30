/**
 * The designer's edits to the card config: publish a design, take it back, and
 * say where it is used. Each is a pure, immutable edit — the input config is
 * never written, only the objects on the path to the change are copied, and
 * nothing changing returns the very same object, so a caller can test `===`.
 *
 * Only three keys are ever touched: `designs`, the `design` of a rung (card,
 * view, room, type, device) and `special_tiles`, which only `setSpecial` writes. A rung's `design` is one id or a list tried in
 * order, and `none` (`NO_DESIGN`) stops the walk where it stands
 * (`cascade.designCandidates`). These edits keep that meaning: an id is added
 * before a `none` at its rung, never after it where the lookup cannot reach;
 * an id is never listed twice; a list of one is written as a string; and a
 * rung whose last id goes loses the key, then the block if nothing else is in
 * it, then the map if no block is left.
 *
 * Publishing writes the config the editor hands back to Home Assistant, which
 * stores it only when the dashboard is saved. None of this touches the private
 * copy in the `DesignStore`: cancelling the dashboard's edit dialog loses the
 * publish, never the design.
 *
 * Pure: no DOM, no Lit, no `hass`.
 */
import type { HADeviceDashboardConfig, TileDesign, DeviceProfile } from '../types';
import { NO_DESIGN, NO_AREA_STYLE_KEY, designIdsAt } from '../cascade';
import { NO_AREA } from '../view-filter';
import { GLOBAL_SCOPE, type DesignScope } from '../design-scope';
import { validateDesign } from '../designer/validate';
import { isPlainObject } from '../import-guards';

type Config = HADeviceDashboardConfig;
type Obj = Record<string, unknown>;

/**
 * Where a design can be put to use from the designer. `everywhere` is the card
 * rung. A room's `area` is the room key the room pills use (`areaKeyUniverse`):
 * a room's name, or `''` (`NO_AREA`) for devices with no room — which these
 * edits write under `area_styles['No Area']` (`NO_AREA_STYLE_KEY`), the key the
 * cascade reads for those tiles. Any other key (`Favourites` included) is used
 * as it is.
 */
export type UseOn =
  | { kind: 'everywhere' }
  | { kind: 'view'; id: string }
  | { kind: 'room'; area: string }
  | { kind: 'device'; id: string };

/** When a publish (or any change to the card config) is kept: the designer
 *  edits the dashboard's unsaved config and cannot see the saved one, so it
 *  never claims more than this. The one source of the wording. */
export const STORED_WHEN = 'stored when the dashboard is saved';
/** What the designer says after a publish, since the config lands only on save. */
export const PUBLISH_NOTE = `A published design is ${STORED_WHEN}.`;

/** A room pill's key → its `area_styles` key, and back. */
const roomStyleKey = (area: string): string => (area === NO_AREA ? NO_AREA_STYLE_KEY : area);
const roomFromStyleKey = (key: string): string => (key === NO_AREA_STYLE_KEY ? NO_AREA : key);

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** Map keys a plain-object assignment would not store as an own entry. */
const isSafeKey = (k: unknown): k is string => typeof k === 'string' && k !== '__proto__';

/**
 * Can `id` be a key under `designs`? A non-empty string that is not `none` (a
 * design by that name could never be picked) and not a name `Object.prototype`
 * already carries (`__proto__`, `constructor`, `toString`…), nor `prototype`.
 */
export function isUsableDesignId(id: unknown): id is string {
  return typeof id === 'string' && id !== '' && id.trim() === id && id !== NO_DESIGN
    && id !== '__proto__' && id !== 'prototype' && !own(Object.prototype, id);
}

/** What a panel is refused with: the designer does not place panels yet. */
export const PANEL_NOT_HERE = 'A panel is drawn by the panel card, not by this card.';

/** A panel (`panel: true`, valid or not). Never placed by the designer. */
const isPanel = (d: unknown): boolean => isPlainObject(d) && d.panel === true;

/** The card's design `id` is a panel (an own key of `designs` only). */
const namesPanel = (config: Config, id: string): boolean => {
  const m = (config as unknown as Obj | undefined)?.designs;
  return isPlainObject(m) && own(m, id) && isPanel(m[id]);
};

/** Why `design` cannot be published as `id`, or undefined when it can. */
export function whyNotPublishable(id: unknown, design: unknown): string | undefined {
  if (!isUsableDesignId(id)) {
    return id === NO_DESIGN
      ? `"${NO_DESIGN}" means no design; give the design another id.`
      : 'A design id must be a name without spaces at either end, and not a reserved word.';
  }
  if (isPanel(design)) return PANEL_NOT_HERE;
  const v = validateDesign(design);
  if ('errors' in v) {
    const first = v.errors[0];
    return `The design has ${v.errors.length} error${v.errors.length === 1 ? '' : 's'}`
      + (first ? ` (${first.path || 'design'}: ${first.message})` : '') + '.';
  }
  return undefined;
}

const same = (a: unknown, b: unknown): boolean => {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
};

/** The card's `designs` map, or an empty one when it is missing or not a map. */
function designsOf(config: Config): Obj {
  return isPlainObject(config.designs) ? config.designs as Obj : {};
}

/**
 * Whether the card carries this design: not at all, exactly as given, or under
 * the id with different content (published, then edited further). Lets the
 * designer say "unpublished changes" without comparing trees itself.
 */
export function publishedStatus(config: Config, id: string, design: unknown): 'unpublished' | 'same' | 'differs' {
  const designs = designsOf(config);
  if (!isUsableDesignId(id) || !own(designs, id)) return 'unpublished';
  return same(designs[id], design) ? 'same' : 'differs';
}

/**
 * The config with `designs[id]` set to `design`. Refused — the same config back
 * — when the id is not usable or the design fails `validateDesign` (ask
 * `whyNotPublishable` first to say why), and a no-op when the card already holds
 * that exact design under that id.
 */
export function publishDesign(config: Config, id: string, design: TileDesign): Config {
  if (whyNotPublishable(id, design) !== undefined) return config;
  const designs = designsOf(config);
  if (own(designs, id) && same(designs[id], design)) return config;
  return { ...config, designs: { ...designs, [id]: design } as Record<string, TileDesign> };
}

/** A rung's `design` with `id` taken out: unchanged, a string, a list, or gone. */
function withoutId(value: unknown, id: string): { changed: boolean; value: unknown } {
  const ids = designIdsAt(value);
  if (!ids.includes(id)) return { changed: false, value };
  const rest = ids.filter(x => x !== id);
  return { changed: true, value: rest.length === 0 ? undefined : rest.length === 1 ? rest[0] : rest };
}

/** A rung's `design` with `id` added after its ids and before its first `none`. */
function withId(value: unknown, id: string): { changed: boolean; value: unknown } {
  const ids = designIdsAt(value);
  if (ids.includes(id)) return { changed: false, value };
  const stop = ids.indexOf(NO_DESIGN);
  const next = stop < 0 ? [...ids, id] : [...ids.slice(0, stop), id, ...ids.slice(stop)];
  return { changed: true, value: next.length === 1 ? next[0] : next };
}

/** `block` with its `design` set to `value`, or without the key when undefined. */
function setDesignKey<T extends Obj>(block: T, value: unknown): T {
  const out: Obj = { ...block };
  if (value === undefined) delete out.design;
  else out.design = value;
  return out as T;
}

/**
 * One keyed map (`area_styles`, `device_styles`, `profile_styles`) with block
 * `key`'s design passed through `edit`. Returns the new map — undefined when it
 * ends up empty — or `unchanged`. A block left empty is removed; a block that
 * did not exist is created only when there is something to put in it.
 */
const UNCHANGED = Symbol('unchanged');
function editMapBlock(
  map: unknown,
  key: string,
  edit: (value: unknown) => { changed: boolean; value: unknown },
): Obj | undefined | typeof UNCHANGED {
  if (!isSafeKey(key)) return UNCHANGED;
  if (map !== undefined && !isPlainObject(map)) return UNCHANGED;   // not ours to rewrite
  const m: Obj = isPlainObject(map) ? map : {};
  const had = own(m, key);
  const block = had ? m[key] : undefined;
  if (had && !isPlainObject(block)) return UNCHANGED;   // not ours to rewrite
  const r = edit(block ? (block as Obj).design : undefined);
  if (!r.changed) return UNCHANGED;
  const nextBlock = setDesignKey((block ?? {}) as Obj, r.value);
  const out: Obj = { ...m };
  if (Object.keys(nextBlock).length) out[key] = nextBlock;
  else delete out[key];
  return Object.keys(out).length ? out : undefined;
}

/** `config` with `key` set to `value`, or without it when undefined. */
function setTop(config: Config, key: 'design' | 'designs' | 'area_styles' | 'device_styles' | 'profile_styles', value: unknown): Config {
  const out = { ...config } as Obj;
  if (value === undefined) delete out[key];
  else out[key] = value;
  return out as unknown as Config;
}

/**
 * The config without `designs[id]` and without every reference to `id` at every
 * rung (card, views, rooms, types, devices): a list loses the id, a value left
 * empty is deleted, and so is a block or map left empty by that. `removedFrom`
 * names each rung that referred to it, card first, in the order
 * `designAssignments` lists them. `none` is never removed: it names no design.
 */
export function unpublishDesign(config: Config, id: string): { config: Config; removedFrom: DesignScope[]; special: boolean } {
  const removedFrom: DesignScope[] = [];
  if (!isUsableDesignId(id)) return { config, removedFrom, special: false };
  let c = config;

  const designs = designsOf(c);
  // A free design comes out of Special tiles in the same edit: nothing left
  // naming a design that is gone.
  let special = false;
  if (own(designs, id) && isFreeDesign(designs[id])) {
    const out = setSpecial(c, id, false);
    special = out !== c;
    c = out;
  }
  if (own(designs, id)) {
    const rest = { ...designs };
    delete rest[id];
    c = setTop(c, 'designs', Object.keys(rest).length ? rest : undefined);
  }

  const card = withoutId(c.design, id);
  if (card.changed) { c = setTop(c, 'design', card.value); removedFrom.push(GLOBAL_SCOPE); }

  if (Array.isArray(c.views)) {
    let changed = false;
    const views = c.views.map(v => {
      if (!isPlainObject(v)) return v;
      const r = withoutId(v.design, id);
      if (!r.changed) return v;
      changed = true;
      removedFrom.push({ kind: 'view', id: v.id });
      return setDesignKey(v as unknown as Obj, r.value) as unknown as typeof v;
    });
    if (changed) c = { ...c, views };
  }

  const maps: Array<['area_styles' | 'profile_styles' | 'device_styles', (k: string) => DesignScope]> = [
    // The unassigned bucket is named '' as a scope, as in `groupDevices` and `usesOf`.
    ['area_styles', k => ({ kind: 'room', name: roomFromStyleKey(k) })],
    ['profile_styles', k => ({ kind: 'type', profile: k as DeviceProfile })],
    ['device_styles', k => ({ kind: 'device', id: k })],
  ];
  for (const [mapKey, scopeOf] of maps) {
    const map = (c as unknown as Obj)[mapKey];
    if (!isPlainObject(map)) continue;
    for (const key of Object.keys(map)) {
      const next = editMapBlock((c as unknown as Obj)[mapKey], key, v => withoutId(v, id));
      if (next === UNCHANGED) continue;
      c = setTop(c, mapKey, next);
      removedFrom.push(scopeOf(key));
    }
  }
  return { config: c, removedFrom, special };
}

/** A free design: `free` is the boolean true, valid or not — what the card reads. */
const isFreeDesign = (d: unknown): boolean => isPlainObject(d) && d.free === true;

/** The `special_tiles` entries naming `id`: plain `{ design }` objects only. */
const namesId = (id: string) => (e: unknown): boolean => isPlainObject(e) && e.design === id;

/**
 * Whether Special tiles shows design `id`: some `special_tiles` entry names it.
 * A `special_tiles` that is not a list names nothing.
 */
export function specialPlaced(config: Config, id: string): boolean {
  const list = (config as unknown as Obj | undefined)?.special_tiles;
  return Array.isArray(list) && list.some(namesId(id));
}

/**
 * The config with design `id` shown in Special tiles (`on`) or not. On, one
 * `{ design: id }` is appended at the end — the card draws the list in order —
 * unless an entry names it already. Off, every entry naming it goes (an id
 * written twice by hand included), and a list left empty is removed rather than
 * left as `[]`. The other entries, and their order and keys, are kept. Nothing
 * changing — or an id that cannot be a design id, or a `special_tiles` that is
 * not a list (not ours to rewrite) — returns the very same config. The only
 * writer of `special_tiles` in the designer; `unpublishDesign` calls it.
 */
export function setSpecial(config: Config, id: string, on: boolean): Config {
  if (!isUsableDesignId(id)) return config;
  if (on && namesPanel(config, id)) return config;
  const raw = (config as unknown as Obj).special_tiles;
  if (raw !== undefined && !Array.isArray(raw)) return config;
  const list: unknown[] = Array.isArray(raw) ? raw : [];
  const has = namesId(id);
  if (on) {
    if (list.some(has)) return config;
    return { ...config, special_tiles: [...list, { design: id }] } as unknown as Config;
  }
  if (!list.some(has)) return config;
  const rest = list.filter(e => !has(e));
  const out = { ...config } as Obj;
  if (rest.length) out.special_tiles = rest;
  else delete out.special_tiles;
  return out as unknown as Config;
}

/** Said beside Show in Special tiles on a card with views, none of which shows the section. */
export const SPECIAL_VIEWS_NOTE = 'This card has views. Special tiles shows only in a view that turns it on (Views tab, Show Special tiles section).';

/**
 * `SPECIAL_VIEWS_NOTE` when the card has views and none has `show_special:
 * true` — the card draws Special tiles with no views, and in a view only when
 * that view turns it on (as Favourites) — else undefined.
 */
export function specialViewsNote(config: Config): string | undefined {
  const views = (config as unknown as Obj | undefined)?.views;
  if (!Array.isArray(views) || !views.length) return undefined;
  return views.some(v => isPlainObject(v) && v.show_special === true) ? undefined : SPECIAL_VIEWS_NOTE;
}

/**
 * The config with `id` added to (`used`) or taken out of (`!used`) the rung
 * `on` names, keeping every other id there. Added after the rung's ids and
 * before its `none`; never twice. A single id left is written as a string; none
 * left removes the key (and an emptied room or device block, and an emptied
 * map). A view that does not exist is not created, and a view id shared by two
 * views names neither: the same config comes back.
 */
export function setUseOn(config: Config, id: string, on: UseOn, used: boolean): Config {
  if (!isUsableDesignId(id)) return config;
  if (used && namesPanel(config, id)) return config;
  const edit = (v: unknown) => (used ? withId(v, id) : withoutId(v, id));
  switch (on.kind) {
    case 'everywhere': {
      const r = edit(config.design);
      return r.changed ? setTop(config, 'design', r.value) : config;
    }
    case 'view': {
      if (!Array.isArray(config.views) || typeof on.id !== 'string') return config;
      const at = (v: unknown) => isPlainObject(v) && v.id === on.id;
      const i = config.views.findIndex(at);
      // Two views with one id cannot be told apart: write neither rather than guess.
      if (i < 0 || config.views.findIndex((v, j) => j > i && at(v)) >= 0) return config;
      const view = config.views[i];
      const r = edit(view.design);
      if (!r.changed) return config;
      const views = config.views.slice();
      views[i] = setDesignKey(view as unknown as Obj, r.value) as unknown as typeof view;
      return { ...config, views };
    }
    case 'room':
    case 'device': {
      const mapKey = on.kind === 'room' ? 'area_styles' : 'device_styles';
      const raw = on.kind === 'room' ? on.area : on.id;
      if (typeof raw !== 'string') return config;
      const key = on.kind === 'room' ? roomStyleKey(raw) : raw;
      const next = editMapBlock((config as unknown as Obj)[mapKey], key, edit);
      return next === UNCHANGED ? config : setTop(config, mapKey, next);
    }
  }
}

/**
 * The ids the rung `on` names, in the order the card tries them (`designIdsAt`:
 * one id or a list, `none` included). A view is found as `setUseOn` finds it —
 * a missing view, or an id two views share, names none — and No room reads
 * `area_styles['No Area']`.
 */
export function rungIds(config: Config, on: UseOn): string[] {
  switch (on.kind) {
    case 'everywhere': return designIdsAt(config?.design);
    case 'view': {
      const views = Array.isArray(config?.views) ? config.views : [];
      const at = views.filter(v => isPlainObject(v) && v.id === on.id);
      return at.length === 1 ? designIdsAt(at[0].design) : [];
    }
    case 'room':
    case 'device': {
      const map = (config as unknown as Obj | undefined)?.[on.kind === 'room' ? 'area_styles' : 'device_styles'];
      const key = on.kind === 'room' ? roomStyleKey(on.area) : on.id;
      if (!isPlainObject(map) || !isSafeKey(key) || !own(map, key)) return [];
      const block = map[key];
      return isPlainObject(block) ? designIdsAt(block.design) : [];
    }
  }
}

/**
 * Every rung the designer can name where `id` is set — card, then views, rooms
 * and devices, in config order. A type rung is not a `UseOn` and is left out
 * (`unpublishDesign` still clears it). An id written after a `none` counts:
 * it is in the config, though the lookup never reaches it.
 */
export function usesOf(config: Config, id: string): UseOn[] {
  const out: UseOn[] = [];
  if (!isUsableDesignId(id)) return out;
  const has = (v: unknown) => designIdsAt(v).includes(id);
  if (has(config.design)) out.push({ kind: 'everywhere' });
  for (const v of Array.isArray(config.views) ? config.views : []) {
    if (isPlainObject(v) && has(v.design)) out.push({ kind: 'view', id: v.id });
  }
  const area = isPlainObject(config.area_styles) ? config.area_styles as Obj : {};
  for (const [name, b] of Object.entries(area)) {
    // A literal '' key is not a rung: the cascade reads unassigned tiles from 'No Area'.
    if (name === NO_AREA) continue;
    if (isPlainObject(b) && has(b.design)) out.push({ kind: 'room', area: roomFromStyleKey(name) });
  }
  const dev = isPlainObject(config.device_styles) ? config.device_styles as Obj : {};
  for (const [key, b] of Object.entries(dev)) {
    if (isPlainObject(b) && has(b.design)) out.push({ kind: 'device', id: key });
  }
  return out;
}
