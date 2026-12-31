/**
 * "Add from a device" on a free tile: every device Home Assistant has, and the
 * readings and switches on each, worked out from the registries on `hass`
 * (`hass.devices`, `hass.entities`, `hass.areas`, `hass.states`) — never from
 * the card's discovery, so its `mode`, deny-lists and scope hide nothing here.
 *
 * - `allDevices`: every device that is not disabled, by its name (the user's
 *   `name_by_user` first, as the card names devices), locale-aware, with its
 *   room's name (`''` for none); and whether any entity belongs to no device
 *   (the group `NOT_ON_DEVICE`).
 * - `addable(hass, id)`: a device's readings (`sensor`, `binary_sensor`, each a
 *   value) and switches (the card's `TOGGLE_ENTITY_DOMAINS`, each a toggle),
 *   or with `null` the entities on no device — a registry entry with no device,
 *   or a state with no registry entry at all. Nothing else is offered. An
 *   entity that is disabled, or has no usable state (none, `unavailable`,
 *   `unknown`, as "This device's sensors" judges), is left out; a hidden one is
 *   offered. A device's entities are named as Parts names a device's sensors
 *   (`entityLabels`: its name taken off the front, twins told apart); one on no
 *   device by its friendly name, or its entity id, twins told apart the same
 *   way. Primary before diagnostic, then by name.
 * - `matchDevices` / `looseShown`: the search, folded as names are compared
 *   (`nameWords`: case, accents, þ / ð / æ).
 * - `captionText`, `fromDeviceItems`: what "Add with name" and "Include
 *   device name" write.
 * - `createRegistryCache`: the same answers kept per registry, so a state push
 *   rebuilds nothing: the device list is keyed on `hass.devices` and
 *   `hass.areas`, which keep their identity until a registry changes; a
 *   device's entities are worked out per new `states` but the previous object
 *   is handed back while they are the same.
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type { DesignNode, HADevice, TileDesign } from '../types';
import type { States } from '../channels';
import { nameWords, stripDevicePrefix } from '../helpers';
import { TOGGLE_ENTITY_DOMAINS } from '../designer/validate';
import { READING_DOMAINS, entityLabels, entityPart, sensorRow, type DeviceSensor, type PaletteItem } from './palette';

/** The section heading, the search field, and the lines Parts shows. */
export const FROM_HEADING = 'Add from a device';
export const FIND_LABEL = 'Find a device';
export const FIND_PLACEHOLDER = 'Search devices…';
export const NOT_ON_DEVICE = 'Not on a device';
export const NO_MATCH = 'No device matches.';
export const NOTHING_HERE = 'Nothing on this device can be added to a tile.';
export const BACK_LABEL = '← All devices';
export const READINGS_HEADING = 'Readings';
export const SWITCHES_HEADING = 'Switches';
export const WITH_DEVICE = 'Include device name';
export const WITH_DEVICE_WHY = 'Tick Add with name first.';

/** One device as the list shows it. `area` is the room's name, `''` for none. */
export interface DeviceRow { id: string; name: string; area: string }

/** A reading (`kind` `'value'`) or a switch (`'toggle'`) that can be added:
 *  `DeviceSensor`'s fields, its kind and its title (the whole entity id). */
export interface AddableEntity extends DeviceSensor {
  kind: 'value' | 'toggle';
  title: string;
}

export interface Addable { readings: AddableEntity[]; switches: AddableEntity[] }

type RegDevice = { id?: string; name?: string | null; name_by_user?: string | null; area_id?: string | null; disabled_by?: string | null };
type RegEntity = { entity_id?: string; device_id?: string | null; entity_category?: string | null; disabled_by?: string | null };
/** What is read of `hass`. */
export type RegistryHass = {
  devices?: Record<string, RegDevice | undefined>;
  entities?: Record<string, RegEntity | undefined>;
  areas?: Record<string, { name?: string } | undefined>;
  states?: States;
};

const domainOf = (id: string): string => id.split('.')[0] ?? '';
/** What Switches lists: the domains a toggle switches, or on a panel what its
 *  controls press (`PANEL_PRESS_DOMAINS`, passed in). */
type Domains = readonly string[];
const kindOf = (id: string, sw: Domains = TOGGLE_ENTITY_DOMAINS): 'value' | 'toggle' | undefined =>
  (READING_DOMAINS.includes(domainOf(id)) ? 'value' : sw.includes(domainOf(id)) ? 'toggle' : undefined);
/** A state a part can show: there, and not `unavailable` or `unknown`. */
const usable = (s: States[string] | undefined): boolean => !!s && s.state !== 'unavailable' && s.state !== 'unknown';
const EMPTY: Addable = Object.freeze({ readings: [], switches: [] }) as unknown as Addable;

/** A device's name as the card gives it: the user's, else the integration's, else its id. */
function deviceNameOf(d: RegDevice | undefined, id: string): string {
  const n = d?.name_by_user ?? d?.name;
  return typeof n === 'string' && n.trim() ? n : id;
}

const byName = (a: DeviceRow, b: DeviceRow): number => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Every device that is not disabled, by name, each with its room's name. */
function deviceRows(hass: RegistryHass | undefined): DeviceRow[] {
  const out: DeviceRow[] = [];
  for (const [id, d] of Object.entries(hass?.devices ?? {})) {
    if (!d || d.disabled_by) continue;
    const area = d.area_id ? hass?.areas?.[d.area_id]?.name : undefined;
    out.push({ id, name: deviceNameOf(d, id), area: typeof area === 'string' ? area : '' });
  }
  return out.sort(byName);
}

/** Each device's offered-domain entities (in registry order), and those on no
 *  device. Disabled entries are left out; a registry entity whose device is
 *  not in the device registry is on no device. */
interface EntityIndex { byDevice: Map<string, string[]>; owner: Map<string, string>; registered: Set<string> }
function entityIndex(hass: RegistryHass | undefined, sw?: Domains): EntityIndex {
  const byDevice = new Map<string, string[]>();
  const owner = new Map<string, string>();
  const registered = new Set<string>();
  for (const [key, e] of Object.entries(hass?.entities ?? {})) {
    const id = e?.entity_id ?? key;
    registered.add(id);
    if (!e || e.disabled_by || !kindOf(id, sw)) continue;
    const dev = e.device_id && hass?.devices?.[e.device_id] ? e.device_id : undefined;
    if (!dev) continue;
    owner.set(id, dev);
    byDevice.set(dev, [...(byDevice.get(dev) ?? []), id]);
  }
  return { byDevice, owner, registered };
}

/** The offered-domain entities on no device that have a state: registry
 *  entries without a device, and states no registry entry has. */
function looseIds(hass: RegistryHass | undefined, index: EntityIndex, sw?: Domains): string[] {
  const out: string[] = [];
  for (const id of Object.keys(hass?.states ?? {})) {
    if (!kindOf(id, sw) || index.owner.has(id)) continue;
    const e = hass?.entities?.[id];
    if (e?.disabled_by) continue;
    out.push(id);
  }
  return out;
}

/** An `HADevice`-shaped view of `ids`, enough for `entityLabels`. */
function asDevice(name: string, ids: readonly string[], hass: RegistryHass | undefined): Pick<HADevice, 'name' | 'entities'> {
  return {
    name,
    entities: ids.map(id => ({ entity_id: id, domain: domainOf(id), state: '', attributes: {},
      ...(hass?.entities?.[id]?.entity_category ? { entity_category: String(hass.entities[id]!.entity_category) } : {}) })),
  };
}

/** What a device's (or, `null`, no device's) entities are called. */
function labelsOf(hass: RegistryHass | undefined, ids: readonly string[], deviceName: string | undefined, sw: Domains = TOGGLE_ENTITY_DOMAINS): Map<string, string> {
  const d = asDevice(deviceName ?? '', ids, hass);
  const fallback = deviceName === undefined ? 'id' : 'object';
  return new Map([...entityLabels(d, hass?.states, READING_DOMAINS, fallback), ...entityLabels(d, hass?.states, sw, fallback)]);
}

function addableOf(hass: RegistryHass | undefined, ids: readonly string[], deviceName: string | undefined, sw?: Domains): Addable {
  if (!ids.length) return EMPTY;
  const labels = labelsOf(hass, ids, deviceName, sw);
  const readings: AddableEntity[] = [], switches: AddableEntity[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const kind = kindOf(id, sw);
    const s = hass?.states?.[id];
    if (!kind || seen.has(id) || !usable(s)) continue;
    seen.add(id);
    const state = String(s?.state ?? '').trim();
    const e: AddableEntity = { entityId: id, label: labels.get(id) ?? id, diagnostic: !!hass?.entities?.[id]?.entity_category,
      numeric: state !== '' && Number.isFinite(Number(state)), kind, title: id };
    (kind === 'value' ? readings : switches).push(e);
  }
  const order = (a: AddableEntity, b: AddableEntity): number =>
    Number(a.diagnostic) - Number(b.diagnostic) || a.label.localeCompare(b.label) || (a.entityId < b.entityId ? -1 : 1);
  return { readings: readings.sort(order), switches: switches.sort(order) };
}

/** Every device, and whether any entity is on no device. */
export function allDevices(hass: RegistryHass | undefined): { devices: DeviceRow[]; loose: boolean } {
  return { devices: deviceRows(hass), loose: looseIds(hass, entityIndex(hass)).length > 0 };
}

/** A device's readings and switches, or (`null`) those on no device. `sw`:
 *  the domains Switches lists (a toggle's, unless a panel passes its own). */
export function addable(hass: RegistryHass | undefined, deviceId: string | null, sw?: Domains): Addable {
  const index = entityIndex(hass, sw);
  if (deviceId === null) return addableOf(hass, looseIds(hass, index, sw), undefined, sw);
  if (!hass?.devices?.[deviceId]) return EMPTY;
  return addableOf(hass, index.byDevice.get(deviceId) ?? [], deviceNameOf(hass.devices[deviceId], deviceId), sw);
}

/** `text` as the folded words names are compared by. */
const folded = (text: string): string => nameWords(String(text ?? '')).map(w => w.word).join(' ');
const queryWords = (query: string): string[] => nameWords(String(query ?? '')).map(w => w.word);

/** The devices whose name or room holds every word typed, folded (case,
 *  accents, þ / ð / æ) and as typed — a word may be the start or the middle of
 *  one. No words: the list itself. */
export function matchDevices(devices: readonly DeviceRow[], query: string): readonly DeviceRow[] {
  const words = queryWords(query);
  if (!words.length) return devices;
  return devices.filter(d => { const hay = folded(`${d.name} ${d.area}`); return words.every(w => hay.includes(w)); });
}

/** Whether the group of entities on no device shows for `query`: it has one,
 *  and the search is empty, or matches its own name or one of its entities by
 *  name or id. */
export function looseShown(loose: Addable, query: string): boolean {
  const all = [...loose.readings, ...loose.switches];
  if (!all.length) return false;
  const words = queryWords(query);
  if (!words.length) return true;
  const own = folded(NOT_ON_DEVICE);
  if (words.every(w => own.includes(w))) return true;
  return all.some(e => { const hay = folded(`${e.label} ${e.entityId}`); return words.every(w => hay.includes(w)); });
}

/** A caption's text: the entity's label, or with `withDevice` "<device name>
 *  <label>" — on no device (`deviceName` undefined) the label either way, and
 *  never the device's name twice (a light named as its device). */
export function captionText(entity: { label: string }, deviceName: string | undefined, withDevice: boolean): string {
  if (!withDevice || !deviceName || stripDevicePrefix(entity.label, deviceName) === '') return entity.label;
  return `${deviceName} ${entity.label}`;
}

/** Parts items for a chosen device's entities, in their order: each a value or
 *  a toggle of its entity; with `withName` its row (`sensorRow`, the caption
 *  `caption(entity)` as `captionType(design)` says) and the entity named on
 *  the item, a switch with its kind. Fresh nodes each call. */
export function fromDeviceItems(list: readonly AddableEntity[], withName: boolean, design: TileDesign | undefined,
  caption: (e: AddableEntity) => string): PaletteItem[] {
  return (list ?? []).map(e => {
    const id = `entity:${e.entityId}`;
    if (!withName) return { id, label: e.label, group: 'sensor' as const, node: entityPart(e.entityId, e.kind) as DesignNode };
    const label = caption(e);
    const named = e.kind === 'toggle' ? { entityId: e.entityId, label, kind: 'toggle' as const } : { entityId: e.entityId, label };
    return { id, label: e.label, group: 'sensor' as const, node: sensorRow(named, design), named };
  });
}

/** What Settings' Reads lists on a free design for a part of `type` bound to
 *  an entity: its device's readings for a value or a bar (Reads keeps a bar's
 *  numeric ones), its switches for a toggle; nothing for any other part. */
export function readsListFor(lists: Addable, type: string | undefined): AddableEntity[] | undefined {
  if (type === 'value' || type === 'bar') return lists.readings;
  if (type === 'toggle') return lists.switches;
  return undefined;
}

/** The same answers, kept while what they read is the same (see the top). */
export interface RegistryCache {
  list(hass: RegistryHass | undefined): { devices: DeviceRow[]; loose: boolean };
  addable(hass: RegistryHass | undefined, deviceId: string | null): Addable;
  /** What each entity is called, as Parts names it; an unknown one by its id. */
  names(hass: RegistryHass | undefined, ids: readonly string[]): Map<string, string>;
  /** The device an entity is on, or `null` for none (or none known). */
  ownerOf(hass: RegistryHass | undefined, entityId: string): string | null;
  /** A device's name as the list shows it; undefined for none. */
  deviceName(hass: RegistryHass | undefined, deviceId: string | null): string | undefined;
}

const sameAddable = (a: Addable, b: Addable): boolean => {
  const same = (x: AddableEntity[], y: AddableEntity[]) => x.length === y.length
    && x.every((e, i) => e.entityId === y[i].entityId && e.label === y[i].label && e.numeric === y[i].numeric && e.diagnostic === y[i].diagnostic);
  return same(a.readings, b.readings) && same(a.switches, b.switches);
};

/** `sw`: the domains Switches lists (a panel passes `PANEL_PRESS_DOMAINS`). */
export function createRegistryCache(sw?: Domains): RegistryCache {
  const same = (a: unknown[] | undefined, b: unknown[]) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
  let dKey: unknown[] | undefined, dVal: DeviceRow[] = [];
  let iKey: unknown[] | undefined, iVal: EntityIndex = entityIndex(undefined);
  let lKey: unknown[] | undefined, lVal: string[] = [];
  let listVal: { devices: DeviceRow[]; loose: boolean } = { devices: dVal, loose: false };
  // One entry per device asked about (Parts' chosen device, Settings' part's
  // device), so the two never undo each other's; cleared past 32.
  const aMemo = new Map<string | null, { key: unknown[]; val: Addable }>();

  const devices = (hass: RegistryHass | undefined): DeviceRow[] => {
    const key = [hass?.devices, hass?.areas];
    if (!same(dKey, key)) { dVal = deviceRows(hass); dKey = key; }
    return dVal;
  };
  const index = (hass: RegistryHass | undefined): EntityIndex => {
    const key = [hass?.entities, hass?.devices];
    if (!same(iKey, key)) { iVal = entityIndex(hass, sw); iKey = key; }
    return iVal;
  };
  // Entities on no device read the states' ids, not their values: kept while
  // the registry and the number of states are the same.
  const loose = (hass: RegistryHass | undefined): string[] => {
    const ix = index(hass);
    const key = [ix, Object.keys(hass?.states ?? {}).length];
    if (!same(lKey, key)) {
      const next = looseIds(hass, ix, sw);
      if (next.length !== lVal.length || next.some((v, i) => v !== lVal[i])) lVal = next;
      lKey = key;
    }
    return lVal;
  };
  const list = (hass: RegistryHass | undefined) => {
    const d = devices(hass), l = loose(hass).length > 0;
    if (listVal.devices !== d || listVal.loose !== l) listVal = { devices: d, loose: l };
    return listVal;
  };
  const deviceName = (hass: RegistryHass | undefined, deviceId: string | null): string | undefined =>
    (deviceId !== null && hass?.devices?.[deviceId] ? deviceNameOf(hass.devices[deviceId], deviceId) : undefined);
  const fresh = (hass: RegistryHass | undefined, deviceId: string | null): Addable => {
    if (deviceId === null) return addableOf(hass, loose(hass), undefined, sw);
    if (!hass?.devices?.[deviceId]) return EMPTY;
    return addableOf(hass, index(hass).byDevice.get(deviceId) ?? [], deviceName(hass, deviceId), sw);
  };
  const addableC = (hass: RegistryHass | undefined, deviceId: string | null): Addable => {
    const key = [hass?.entities, hass?.devices, hass?.states];
    const m = aMemo.get(deviceId);
    if (m && same(m.key, key)) return m.val;
    const next = fresh(hass, deviceId);
    const val = m && sameAddable(next, m.val) ? m.val : next;
    if (!m && aMemo.size >= 32) aMemo.clear();
    aMemo.set(deviceId, { key, val });
    return val;
  };
  const ownerOf = (hass: RegistryHass | undefined, entityId: string): string | null => index(hass).owner.get(entityId) ?? null;
  const names = (hass: RegistryHass | undefined, ids: readonly string[]): Map<string, string> => {
    const ix = index(hass);
    const byOwner = new Map<string | null, Map<string, string>>();
    const out = new Map<string, string>();
    for (const id of ids ?? []) {
      const owner = ix.owner.get(id) ?? null;
      let labels = byOwner.get(owner);
      if (!labels) {
        labels = owner === null ? labelsOf(hass, loose(hass), undefined, sw) : labelsOf(hass, ix.byDevice.get(owner) ?? [], deviceName(hass, owner), sw);
        byOwner.set(owner, labels);
      }
      out.set(id, labels.get(id) ?? id);
    }
    return out;
  };
  return { list, addable: addableC, names, ownerOf, deviceName };
}
