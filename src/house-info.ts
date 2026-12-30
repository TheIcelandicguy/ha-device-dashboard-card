/**
 * House info: the facts a free tile's value or Label shows with `info:` instead
 * of an entity — lights on, devices offline, what Needs attention counts, the
 * power the house draws, the clock.
 *
 * Every number here comes from a function the card already trusts, so a free
 * tile cannot disagree with the rest of the dashboard: lights are
 * `lightCounts` (same `light_labels` / `light_entities`, and a light on no
 * device counts in No room, as in the glance view), `attention` is the Needs
 * attention header count (`attentionItems` → `groupAttention` → `splitMuted`),
 * `offline` is `isOnline`, batteries are `batteryLevel` against
 * `attention_battery`, alerts `environmentAlarms`, updates `hasUpdate` (with
 * `include_beta_updates`, on a device that is online, as Needs attention counts
 * them) and power `devicePower` over each device's own entities.
 *
 * "The card's devices" is what the caller passes: the card hands in its fleet
 * after the card-wide filters, never a view's. `area` narrows a device item to
 * the devices whose room is that name, any case; `''` is the devices with no
 * room. A dead state (`unavailable`, `unknown`) never counts, and an entity is
 * counted once.
 *
 * Each answer is a `RoleReading`, so a value or Label draws it through the code
 * that draws an entity's reading: a count is its number as text and `value`; a
 * list is up to `max` names joined ", " and " +N" for the rest, or the none
 * word, with the count still in `value`.
 *
 * The fleet is worked out once per `states` object, devices list and options:
 * ten parts on one tile, or several tiles, cost one pass per item and room.
 * The clock and the date are read from `now` each time.
 *
 * Pure: no DOM, no `hass`. Tested by `npm run test:card`.
 */
import type { HADevice, InfoKey, RoleReading } from './types';
import {
  attentionItems, batteryLevel, environmentAlarms, groupAttention, hasUpdate, isOnline, isOwn,
  lightCounts, ownDevice, splitMuted, type AttentionOptions, type LightCountOptions,
} from './attention';
import { devicePower, formatPower } from './helpers';
import { INFO_DEFAULT_NAMES, INFO_MAX_NAMES } from './designer/validate';

type StateLike = { state?: string; attributes?: Record<string, unknown> };
export type InfoStates = Readonly<Record<string, StateLike | undefined>>;

export interface HouseInfoInput {
  /** The card's devices: what the card shows, after the card-wide filters
   *  (`show_offline` included), so every item but `offline` agrees with the
   *  header and Needs attention. */
  devices: readonly HADevice[];
  /** The same fleet with the offline devices `show_offline: false` hides. Only
   *  `offline` reads it, or that item would always be 0 on such a card. Absent:
   *  `devices`. */
  all?: readonly HADevice[];
  states: InfoStates;
  /** `attention_battery` and `include_beta_updates`, as Needs attention reads them. */
  attention?: AttentionOptions;
  /** `attention_muted_integrations`. */
  muted?: readonly string[];
  /** `light_labels` / `light_entities`. */
  lights?: LightCountOptions;
  /** Home Assistant's version (`hass.config.version`). */
  haVersion?: string;
  /** The time the clock and the date show, ms since the epoch; now when absent. */
  now?: number;
  /** The language the clock and the date are written in (`hass.language`). */
  locale?: string;
  /** `hass.locale.time_format` through `hour12For`: true is a 12-hour clock, false 24-hour, absent the language's own. */
  hour12?: boolean;
  /** What an empty list says: the dashboard's word for none. */
  noneWord?: string;
}

export interface HouseInfoOptions {
  area?: string;
  show?: 'count' | 'list';
  max?: number;
}

const DEAD = new Set(['unavailable', 'unknown']);
const GONE: RoleReading = Object.freeze({ text: '—', available: false }) as RoleReading;
const OPENINGS = new Set(['door', 'window', 'garage_door', 'opening']);

const live = (s: StateLike | undefined): s is StateLike => !!s && !DEAD.has(s.state ?? '');
const friendly = (s: StateLike | undefined, fallback: string): string => {
  const n = s?.attributes?.friendly_name;
  return typeof n === 'string' && n ? n : fallback;
};

/** What an item counts: how many, and who. */
interface Tally { count: number; names: string[] }
/** What a sum or a single reading comes to; null when there is none. */
type Answer = Tally | RoleReading | null;

/** The devices in one room by name, any case; `''` is the ones with no room. */
function inArea(devices: readonly HADevice[], area: string | undefined): readonly HADevice[] {
  if (area === undefined) return devices;
  const want = area.toLowerCase();
  return devices.filter(d => (d.area ?? '').toLowerCase() === want);
}

/** Every own entity of `domain` on these devices, live, once each. */
function ownEntities(devices: readonly HADevice[], states: InfoStates, domain: string,
  keep: (s: StateLike, id: string, d: HADevice) => boolean): Tally {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const d of devices) {
    for (const e of d.entities) {
      if (e.domain !== domain || !isOwn(e) || seen.has(e.entity_id)) continue;
      const s = states[e.entity_id];
      if (!live(s)) continue;
      seen.add(e.entity_id);
      if (keep(s, e.entity_id, d)) names.push(friendly(s, d.name));
    }
  }
  return { count: names.length, names };
}

/** Devices for which `test` holds, by name. */
function devicesWhere(devices: readonly HADevice[], test: (d: HADevice) => boolean): Tally {
  const names = devices.filter(test).map(d => d.name);
  return { count: names.length, names };
}

function lights(input: HouseInfoInput, area: string | undefined): Tally {
  const opts = input.lights ?? {};
  if (area === undefined) {
    const r = lightCounts(input.devices as HADevice[], input.states, opts);
    return { count: r.on, names: r.onNames };
  }
  // As the glance view does it: a room counts the named entities its devices
  // hold, and the ones on no device belong to No room.
  const extra = opts.entities ?? [];
  const ds = inArea(input.devices, area);
  const owned = new Set(input.devices.flatMap(d => d.entities.map(e => e.entity_id)));
  const own = new Set(ds.flatMap(d => d.entities.map(e => e.entity_id)));
  const r = lightCounts(ds as HADevice[], input.states, {
    labels: opts.labels,
    entities: [...extra.filter(id => own.has(id)), ...(area === '' ? extra.filter(id => !owned.has(id)) : [])],
  });
  return { count: r.on, names: r.onNames };
}

/** The devices an item is counted over: `all` for `offline`, else `devices`. */
const fleetFor = (key: InfoKey, input: HouseInfoInput): readonly HADevice[] =>
  key === 'offline' ? input.all ?? input.devices : input.devices;

function compute(key: InfoKey, input: HouseInfoInput, area: string | undefined): Answer {
  const { states } = input;
  const ds = inArea(fleetFor(key, input), area);
  switch (key) {
    case 'lights_on': return lights(input, area);
    case 'switches_on': {
      // A switch lightCounts counts as a light (a labelled device's, or a named
      // entity) is a light here too, never also a switch.
      const labels = new Set(input.lights?.labels ?? []);
      const extra = new Set(input.lights?.entities ?? []);
      return ownEntities(ds, states, 'switch', (s, id, d) =>
        s.state === 'on' && !extra.has(id) && !d.labels?.some(l => labels.has(l)));
    }
    case 'covers_open': return ownEntities(ds, states, 'cover', s => s.state !== 'closed');
    case 'openings_open': return ownEntities(ds, states, 'binary_sensor', (s, id, d) => {
      const dc = s.attributes?.device_class ?? d.entities.find(e => e.entity_id === id)?.attributes?.device_class;
      return s.state === 'on' && typeof dc === 'string' && OPENINGS.has(dc);
    });
    case 'locks_unlocked': return ownEntities(ds, states, 'lock', s => s.state !== 'locked');
    case 'alerts': return devicesWhere(ds, d => environmentAlarms(d, states).length > 0);
    case 'power_now': {
      let total = 0, found = false;
      for (const d of ds) {
        const p = devicePower(ownDevice(d), states);
        if (p !== null) { total += p; found = true; }
      }
      return found ? { text: formatPower(total), value: total, unit: 'W', available: true } : null;
    }
    case 'offline': return devicesWhere(ds, d => !isOnline(d, states));
    case 'attention': {
      const { shown } = splitMuted(groupAttention(attentionItems(ds as HADevice[], states, input.attention)), input.muted);
      const names = shown.flatMap(g => g.items.map(i => i.device.name));
      return { count: names.length, names };
    }
    case 'low_battery': {
      const floor = input.attention?.batteryBelow ?? 20;
      return devicesWhere(ds, d => { const b = batteryLevel(d, states); return b !== null && b <= floor; });
    }
    case 'lowest_battery': {
      let low: { name: string; v: number } | null = null;
      for (const d of ds) {
        const b = batteryLevel(d, states);
        if (b !== null && (low === null || b < low.v)) low = { name: d.name, v: b };
      }
      return low ? { text: `${low.name} ${Math.round(low.v)} %`, value: low.v, unit: '%', available: true } : null;
    }
    case 'updates': return devicesWhere(ds, d =>
      isOnline(d, states) && hasUpdate(d, states, { includeBeta: input.attention?.includeBeta }));
    case 'devices': return { count: ds.length, names: ds.map(d => d.name) };
    case 'people_home': {
      const names: string[] = [];
      for (const id of Object.keys(states)) {
        if (!id.startsWith('person.')) continue;
        const s = states[id];
        if (s?.state === 'home') names.push(friendly(s, id));
      }
      return { count: names.length, names };
    }
    default: return null;
  }
}

// ── memo ─────────────────────────────────────────────────────────────────────

const memo = new WeakMap<object, WeakMap<object, Map<string, Answer>>>();

/** The options an answer depends on, beside the states and the devices. */
function optionsKey(i: HouseInfoInput): string {
  return [i.attention?.batteryBelow ?? '', i.attention?.includeBeta === true ? 1 : 0, (i.muted ?? []).join(','),
    (i.lights?.labels ?? []).join(','), (i.lights?.entities ?? []).join(',')].join('|');
}

function answer(key: InfoKey, input: HouseInfoInput, area: string | undefined): Answer {
  let byDevices = memo.get(input.states);
  if (!byDevices) memo.set(input.states, byDevices = new WeakMap());
  const fleet = fleetFor(key, input);
  let m = byDevices.get(fleet);
  if (!m) byDevices.set(fleet, m = new Map());
  const k = `${key}\u0000${area ?? '\u0001'}\u0000${optionsKey(input)}`;
  if (m.has(k)) return m.get(k)!;
  const a = compute(key, input, area);
  m.set(k, a);
  return a;
}

// ── time ─────────────────────────────────────────────────────────────────────

/** `hass.locale.time_format` as `HouseInfoInput.hour12`: `'12'` true, `'24'`
 *  false, `'system'` whatever this browser formats an hour with (as Home
 *  Assistant's frontend reads it: the browser's locale, not `hass.language`),
 *  and `'language'` or anything else undefined, the language's own. The
 *  browser's answer is read once. */
let systemHour12: boolean | undefined | null = null;
export function hour12For(timeFormat: string | undefined): boolean | undefined {
  if (timeFormat === '12') return true;
  if (timeFormat === '24') return false;
  if (timeFormat !== 'system') return undefined;
  if (systemHour12 === null) {
    try { systemHour12 = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12; }
    catch { systemHour12 = undefined; }
  }
  return systemHour12;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function formatter(kind: 'clock' | 'date', locale: string | undefined, hour12: boolean | undefined): Intl.DateTimeFormat {
  const k = `${kind}|${locale ?? ''}|${hour12 ?? ''}`;
  let f = formats.get(k);
  if (f) return f;
  const opts: Intl.DateTimeFormatOptions = kind === 'clock'
    ? { hour: '2-digit', minute: '2-digit', ...(hour12 !== undefined ? { hour12 } : {}) }
    : { weekday: 'long', day: 'numeric', month: 'long' };
  try { f = new Intl.DateTimeFormat(locale, opts); } catch { f = new Intl.DateTimeFormat(undefined, opts); }
  formats.set(k, f);
  return f;
}

// ── the reading ──────────────────────────────────────────────────────────────

/** One house info item as a reading. `area` is used only by device items, and
 *  `show` / `max` only by items with names; the validator refuses them elsewhere. */
export function houseInfo(key: InfoKey, input: HouseInfoInput, opts: HouseInfoOptions = {}): RoleReading {
  if (key === 'clock' || key === 'date') {
    const now = input.now ?? Date.now();
    return { text: formatter(key, input.locale, input.hour12).format(new Date(now)), available: true };
  }
  if (key === 'ha_version') {
    return input.haVersion ? { text: input.haVersion, available: true } : { ...GONE };
  }
  const a = answer(key, input, opts.area);
  if (a === null) return { ...GONE };
  if (!('count' in a)) return { ...a };
  if (opts.show !== 'list') return { text: String(a.count), value: a.count, available: true };
  if (!a.names.length) return { text: input.noneWord ?? 'None', value: a.count, available: true };
  const max = Math.min(INFO_MAX_NAMES, Math.max(1, Math.round(opts.max ?? INFO_DEFAULT_NAMES)));
  const shown = a.names.slice(0, max).join(', ');
  const rest = a.names.length - Math.min(max, a.names.length);
  return { text: rest > 0 ? `${shown} +${rest}` : shown, value: a.count, available: true };
}
