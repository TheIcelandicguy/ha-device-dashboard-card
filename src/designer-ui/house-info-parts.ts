/**
 * House info in the tile designer, pure: the items a free tile's Parts offers
 * under **House info**, what each is called, the part and the row they add, and
 * the patches Settings sends for an info part (Shows, Room, As, Names shown,
 * Highlight when not zero). The vocabulary is the validator's (`INFO_KEYS`,
 * `INFO_AREA_KEYS`, `INFO_LIST_KEYS`), so an item added there has no name here
 * until one is given — `npm run test:card` fails until it is.
 *
 * No DOM, no `hass`. Tested by `npm run test:card`.
 */
import type { DesignNode, InfoKey, TileDesign } from '../types';
import { INFO_AREA_KEYS, INFO_COUNT_KEYS, INFO_DEFAULT_NAMES, INFO_KEYS, INFO_LIST_KEYS, INFO_MAX_NAMES } from '../designer/validate';
import { sensorRow, type PaletteItem } from './palette';

/** What each item is called in the designer: Parts, Shows, the outline, the
 *  captions "Add with name" writes. */
export const INFO_NAMES: Readonly<Record<InfoKey, string>> = {
  lights_on: 'Lights on',
  switches_on: 'Switches on',
  covers_open: 'Covers open',
  openings_open: 'Doors / windows open',
  locks_unlocked: 'Locks unlocked',
  alerts: 'Alerts',
  power_now: 'Power now',
  people_home: 'People home',
  clock: 'Clock',
  date: 'Date',
  offline: 'Devices offline',
  attention: 'Needs attention',
  low_battery: 'Low batteries',
  lowest_battery: 'Lowest battery',
  updates: 'Updates waiting',
  devices: 'Devices',
  ha_version: 'Home Assistant version',
};

/** The two headings of House info, each with its items in the order shown. */
export const INFO_GROUPS: ReadonlyArray<{ id: 'house' | 'system'; label: string; keys: readonly InfoKey[] }> = [
  { id: 'house', label: 'House', keys: ['lights_on', 'switches_on', 'covers_open', 'openings_open', 'locks_unlocked', 'alerts', 'power_now', 'people_home', 'clock', 'date'] },
  { id: 'system', label: 'System', keys: ['offline', 'attention', 'low_battery', 'lowest_battery', 'updates', 'devices', 'ha_version'] },
];

/** Items read as problems: added with `alert: true`, amber above zero. */
export const INFO_ALERT_KEYS: ReadonlySet<InfoKey> = new Set<InfoKey>(
  ['openings_open', 'locks_unlocked', 'alerts', 'offline', 'attention', 'low_battery', 'updates']);

/** Items whose reading is text only: no number, so nothing to highlight. */
const TEXT_ONLY: ReadonlySet<InfoKey> = new Set<InfoKey>(['ha_version', 'clock', 'date']);

const AREA_SET: ReadonlySet<string> = new Set(INFO_AREA_KEYS);
const LIST_SET: ReadonlySet<string> = new Set(INFO_LIST_KEYS);
const COUNT_SET: ReadonlySet<string> = new Set(INFO_COUNT_KEYS);

/** `key` is one of the card's house info items. */
export const isInfo = (key: unknown): key is InfoKey => typeof key === 'string' && (INFO_KEYS as readonly string[]).includes(key);
/** The item is about the card's devices: Room is offered. */
export const infoTakesArea = (key: InfoKey | undefined): boolean => !!key && AREA_SET.has(key);
/** The item has names: As (Number / List) is offered. */
export const infoTakesList = (key: InfoKey | undefined): boolean => !!key && LIST_SET.has(key);
/** The item's reading has a number: Highlight when not zero is offered. */
export const infoHasNumber = (key: InfoKey | undefined): boolean => !!key && isInfo(key) && !TEXT_ONLY.has(key);

/** The part takes a Unit: a plain count shown as the number (`INFO_COUNT_KEYS`,
 *  not `show: list`) — the validator refuses one anywhere else. */
export const infoTakesUnit = (node: Pick<DesignNode, 'info' | 'show'>): boolean =>
  !!node.info && COUNT_SET.has(node.info) && node.show !== 'list';

/** An item's name, or the key itself for one the designer does not know. */
export function infoName(key: string | undefined): string {
  return key !== undefined && isInfo(key) ? INFO_NAMES[key] : String(key ?? '');
}

/** What an info part is called: its item, and the room when it has one —
 *  "Lights on", "Lights on in Stofa", "Lights on in No room". */
export function infoLabel(node: Pick<DesignNode, 'info' | 'area'> | undefined): string {
  if (!node?.info) return '';
  const name = infoName(node.info);
  if (typeof node.area !== 'string' || !infoTakesArea(node.info)) return name;
  return `${name} in ${node.area === '' ? 'No room' : node.area}`;
}

/** The part an item adds: a value reading it, with `alert: true` for the items
 *  read as problems. A fresh node each call. */
export function infoPart(key: InfoKey): DesignNode {
  return INFO_ALERT_KEYS.has(key) ? { type: 'value', info: key, alert: true } : { type: 'value', info: key };
}

/**
 * Parts items for House info, in group order. Without `withName` each node is
 * the part (`infoPart`); with "Add with name" it is the row a sensor gets
 * (`sensorRow`: the item's name as the caption — a Text on a free design — and
 * the part), and the item carries `named` with the part, which on the canvas
 * itself is placed as two parts. Ids are `info:<key>`.
 */
export function infoItems(withName: boolean, design?: TileDesign): PaletteItem[] {
  return INFO_GROUPS.flatMap(g => g.keys.map((key): PaletteItem => {
    const id = `info:${key}`;
    const label = INFO_NAMES[key];
    if (!withName) return { id, label, group: 'info', node: infoPart(key) };
    const named = { entityId: '', label, part: infoPart(key) };
    return { id, label, group: 'info', node: sensorRow(named, design), named };
  }));
}

/** Shows: every item, under its heading. */
export function infoShowsChoices(): Array<{ label: string; options: Array<{ value: InfoKey; label: string }> }> {
  return INFO_GROUPS.map(g => ({ label: g.label, options: g.keys.map(k => ({ value: k, label: INFO_NAMES[k] })) }));
}

/** Shows changed to `key`: one patch, dropping what the new item does not take —
 *  `area` when it is not about the devices, `show` and `max` when it has no
 *  names, `alert` when it has no number, `unit` when it is not a count shown
 *  as the number. */
export function infoShowsPatch(node: DesignNode, key: InfoKey): Partial<DesignNode> {
  const patch: Partial<DesignNode> = { info: key };
  if (node.area !== undefined && !infoTakesArea(key)) patch.area = undefined;
  if (!infoTakesList(key)) {
    if (node.show !== undefined) patch.show = undefined;
    if (node.max !== undefined) patch.max = undefined;
  }
  if (node.alert !== undefined && !infoHasNumber(key)) patch.alert = undefined;
  const show = 'show' in patch ? patch.show : node.show;
  if (node.unit !== undefined && !infoTakesUnit({ info: key, show })) patch.unit = undefined;
  return patch;
}

/** Room's value for the whole house (no `area`). */
export const ROOM_ALL = 'all';
/** Room's value for the devices with no room (`area: ''`). */
export const ROOM_NONE = 'none';
const ROOM_PREFIX = 'room:';

/** The rooms the card's devices are in, by name (each once, any case kept as the
 *  first device has it); devices with no room add none. */
export function infoRoomNames(devices: ReadonlyArray<{ area?: string | null }>): string[] {
  const seen = new Map<string, string>();
  for (const d of devices ?? []) {
    const a = typeof d?.area === 'string' ? d.area.trim() : '';
    if (a && !seen.has(a.toLowerCase())) seen.set(a.toLowerCase(), a);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Room: Whole house, each room by name, No room; `value` is what the part has
 * now. A room the part names that the card's devices are not in (typed in YAML,
 * or emptied since) is listed too, after the others, so the select can show it.
 */
export function infoRoomChoices(rooms: readonly string[], area: string | undefined): { value: string; options: Array<{ value: string; label: string }> } {
  const options = [{ value: ROOM_ALL, label: 'Whole house' }, ...rooms.map(r => ({ value: ROOM_PREFIX + r, label: r }))];
  let value = ROOM_ALL;
  if (area === '') value = ROOM_NONE;
  else if (typeof area === 'string') {
    const match = rooms.find(r => r.toLowerCase() === area.toLowerCase());
    if (match) value = ROOM_PREFIX + match;
    else { options.push({ value: ROOM_PREFIX + area, label: area }); value = ROOM_PREFIX + area; }
  }
  options.push({ value: ROOM_NONE, label: 'No room' });
  return { value, options };
}

/** Room picked: Whole house removes `area`, No room is `''`, a room its name. */
export function infoRoomPatch(value: string): Partial<DesignNode> {
  if (value === ROOM_NONE) return { area: '' };
  if (value.startsWith(ROOM_PREFIX)) return { area: value.slice(ROOM_PREFIX.length) };
  return { area: undefined };
}

/** As: Number (no `show`, no `max`) or List. */
export const INFO_AS_CHOICES: ReadonlyArray<{ value: 'count' | 'list'; label: string }> = [
  { value: 'count', label: 'Number' }, { value: 'list', label: 'List' },
];

/** As picked: List is `show: list` (and drops the part's `unit`, which a list
 *  does not take); Number removes `show` and `max`. */
export function infoAsPatch(value: string, node?: Pick<DesignNode, 'unit'>): Partial<DesignNode> {
  if (value !== 'list') return { show: undefined, max: undefined };
  return node?.unit !== undefined ? { show: 'list', unit: undefined } : { show: 'list' };
}

/** Names shown typed: a whole number 1–10, rounded and clamped; empty (or not
 *  a number) clears it, which the card reads as 3. */
export function infoNamesPatch(raw: string): Partial<DesignNode> {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  if (t === '' || !Number.isFinite(v)) return { max: undefined };
  return { max: Math.max(1, Math.min(INFO_MAX_NAMES, Math.round(v))) };
}

/** Names shown's placeholder: what the card lists when `max` is absent. */
export const INFO_NAMES_DEFAULT = INFO_DEFAULT_NAMES;

/** Highlight when not zero: on is `alert: true`, off removes it. */
export function infoAlertPatch(on: boolean): Partial<DesignNode> {
  return on ? { alert: true } : { alert: undefined };
}
