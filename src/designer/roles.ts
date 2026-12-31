/**
 * Roles: the names a tile design binds to instead of entity ids.
 *
 * `resolveRoles` maps a device's roles (state, power, brightness, battery…) onto
 * its entities, built on `deviceChannels` so the channel order is the one the rest
 * of the card already uses. `readRole` turns a binding into what a node prints;
 * `readEntity` does the same for an entity a design names by id.
 *
 * Pure: no DOM, no Lit, no `hass`. It classifies nothing itself — channel kinds
 * come from channels.ts, dimmability from `lightIsDimmable`, reachability from
 * `isOnline`, and which update entity counts from `isBetaUpdate`, so a design
 * and Needs attention agree about a device.
 *
 * Words a reading prints (On, Offline, Up to date…) come in as a `RoleLabels`
 * table; the card passes its translated one, so this module needs no locale.
 */
import type {
  ChannelRole, DesignRole, DeviceRole, HADevice, HADeviceDashboardConfig,
  ResolvedRoles, RoleBinding, RoleReading,
} from '../types';
import { deviceChannels, type States } from '../channels';
import { isBetaUpdate, isOnline, isOwn } from '../attention';
import { lightIsDimmable } from '../helpers';

const GONE: RoleReading = { text: '—', available: false };

/** The words a reading prints. The card passes its translated table; this English
 *  one is the default, for tests and for a caller with no locale. */
export interface RoleLabels {
  on: string; off: string; open: string; closed: string;
  online: string; offline: string;
  /** An update role with nothing to install. */
  upToDate: string;
  /** An update role that is on but names no version. */
  update: string;
  /** A stepper's − and + buttons are named "<lower> <name>", "<raise> <name>";
   *  'Lower' / 'Raise' when absent. */
  lower?: string;
  raise?: string;
  /** A warm–cool slider is named "<light> <colourTemp>"; 'colour temperature'
   *  when absent. */
  colourTemp?: string;
  /** What a dimming button's description says: that arrow keys dim it. */
  dimHint?: string;
  /** A panel's More box is named "<more>: <name>", and a go button to a page
   *  says it; a go button back says `back`. 'More' / 'Back' when absent. */
  more?: string;
  back?: string;
  /** A fan's three cycle speeds. */
  low?: string;
  mid?: string;
  high?: string;
  /** The colour, saturation, white and speed sliders are named "<entity>
   *  <hue>" and so on; 'colour', 'saturation', 'white', 'speed' when absent. */
  hue?: string;
  saturation?: string;
  white?: string;
  speed?: string;
}

export const ENGLISH_ROLE_LABELS: RoleLabels = Object.freeze({
  on: 'On', off: 'Off', open: 'Open', closed: 'Closed',
  online: 'Online', offline: 'Offline', upToDate: 'Up to date', update: 'Update',
});

/** Device_class a sensor-backed device role reads. */
const DEVICE_CLASS: Partial<Record<DeviceRole, string>> = {
  battery: 'battery', signal: 'signal_strength', temperature: 'temperature', humidity: 'humidity',
};

/** First own sensor of a class. A primary entity wins over a diagnostic one, as in
 *  `deviceSensorValues`, so a relay's board temperature never shadows a room's. */
function firstOfClass(device: HADevice, states: States, cls: string): string | undefined {
  for (const diagnostics of [false, true]) {
    for (const e of device.entities) {
      if (e.domain !== 'sensor' || !isOwn(e) || !!e.entity_category !== diagnostics) continue;
      const s = states[e.entity_id];
      if (!s) continue;
      const dc = s.attributes?.device_class ?? e.attributes?.device_class;
      if (dc === cls) return e.entity_id;
    }
  }
  return undefined;
}

/** The own battery sensor reading lowest — the one Needs attention judges by
 *  (`batteryLevel`). With no numeric reading, the first battery sensor. */
function lowestBattery(device: HADevice, states: States): string | undefined {
  let best: string | undefined;
  let low = Infinity;
  for (const e of device.entities) {
    if (e.domain !== 'sensor' || !isOwn(e)) continue;
    const s = states[e.entity_id];
    if (!s || (s.attributes?.device_class ?? e.attributes?.device_class) !== 'battery') continue;
    const v = parseFloat(s.state ?? '');
    if (Number.isFinite(v) && v < low) { low = v; best = e.entity_id; }
  }
  return best ?? firstOfClass(device, states, 'battery');
}

/** The device's update entity, as Needs attention sees it (`pendingUpdate`): a
 *  beta-firmware entity only with `include_beta_updates`, and one offering an
 *  install before one that does not. */
function updateEntity(device: HADevice, states: States, includeBeta: boolean): string | undefined {
  let first: string | undefined;
  for (const e of device.entities) {
    if (e.domain !== 'update' || !isOwn(e)) continue;
    const s = states[e.entity_id];
    if (!s || (!includeBeta && isBetaUpdate(e.entity_id, s.attributes))) continue;
    if (s.state === 'on') return e.entity_id;
    first ??= e.entity_id;
  }
  return first;
}

export function resolveRoles(device: HADevice, states: States, config: HADeviceDashboardConfig): ResolvedRoles {
  const out: ResolvedRoles = { device: { online: {} }, channels: [] };

  for (const role of Object.keys(DEVICE_CLASS) as DeviceRole[]) {
    const id = role === 'battery'
      ? lowestBattery(device, states)
      : firstOfClass(device, states, DEVICE_CLASS[role]!);
    if (id) out.device[role] = { entityId: id };
  }
  const update = updateEntity(device, states, config?.include_beta_updates === true);
  if (update) out.device.update = { entityId: update };

  const energyOverride = config?.device_styles?.[device.device_id]?.energy_entity;

  out.channels = deviceChannels(device, states).map(ch => {
    const roles: Partial<Record<ChannelRole, RoleBinding>> = {};
    const bind = { entityId: ch.entityId };
    switch (ch.kind) {
      case 'light':
        roles.state = bind;
        if (lightIsDimmable(states[ch.entityId]?.attributes)) roles.brightness = { entityId: ch.entityId };
        break;
      case 'switch':
      case 'valve': roles.state = bind; break;
      case 'cover': roles.cover = bind; break;
      case 'climate': roles.climate = bind; break;
      case 'input': roles.input = bind; break;
    }
    if (ch.power) roles.power = { entityId: ch.power };
    const energy = ch.index === 1 && energyOverride ? energyOverride : ch.energy;
    if (energy) roles.energy = { entityId: energy };
    return roles;
  });

  return out;
}

/** Up to two decimals, no trailing zeros, so `12.3450001` does not reach a tile. */
function tidy(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The entity's live state, or `undefined` when it is missing, `unavailable` or `unknown`. */
function usable(entityId: string | undefined, states: States): States[string] | undefined {
  const s = entityId ? states[entityId] : undefined;
  return !s || s.state === 'unavailable' || s.state === 'unknown' ? undefined : s;
}

/** A number with its unit of measurement, as a value / bar prints it. */
function numeric(v: number, attrs: Record<string, unknown>): RoleReading {
  const unit = typeof attrs.unit_of_measurement === 'string' && attrs.unit_of_measurement
    ? attrs.unit_of_measurement : undefined;
  return { text: unit ? `${tidy(v)} ${unit}` : String(tidy(v)), value: v, ...(unit ? { unit } : {}), available: true };
}

/** An on/off or open/closed state as words, the same for a role and a fixed
 *  entity; undefined for any other state. */
function binaryReading(state: string, labels: RoleLabels): RoleReading | undefined {
  switch (state) {
    case 'on': return { text: labels.on, on: true, available: true };
    case 'off': return { text: labels.off, on: false, available: true };
    case 'open': return { text: labels.open, on: true, available: true };
    case 'closed': return { text: labels.closed, on: false, available: true };
    default: return undefined;
  }
}

/** A finite number from an attribute, else undefined. */
function attrNum(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : undefined;
}

/** Read an entity a design names by id, with no role: its number and unit when the
 *  state is numeric, on / off / open / closed in words (with `on` set), otherwise
 *  the state text as HA has it. */
export function readEntity(entityId: string, states: States, labels: RoleLabels = ENGLISH_ROLE_LABELS): RoleReading {
  const s = usable(entityId, states);
  if (!s) return { ...GONE };
  const n = s.state.trim() === '' ? NaN : Number(s.state);
  if (Number.isFinite(n)) return numeric(n, s.attributes ?? {});
  return binaryReading(s.state, labels) ?? { text: s.state, available: true };
}

export function readRole(
  role: DesignRole, binding: RoleBinding, device: HADevice, states: States,
  labels: RoleLabels = ENGLISH_ROLE_LABELS,
): RoleReading {
  if (role === 'online') {
    const on = isOnline(device, states);
    return { text: on ? labels.online : labels.offline, on, available: true };
  }

  const s = usable(binding.entityId, states);
  if (!s) return { ...GONE };
  const attrs = s.attributes ?? {};

  switch (role) {
    case 'state':
    case 'input': {
      // A valve reads Open / Closed, a light or switch On / Off. Any other state
      // (an event entity's timestamp, `opening`) is off.
      return binaryReading(s.state, labels) ?? { text: labels.off, on: false, available: true };
    }
    case 'update': {
      const on = s.state === 'on';
      const next = attrs.latest_version;
      return { text: on ? (typeof next === 'string' && next ? next : labels.update) : labels.upToDate, on, available: true };
    }
    case 'brightness': {
      const raw = Number(attrs.brightness);
      const value = s.state === 'off' || !Number.isFinite(raw) ? 0 : Math.round(raw / 255 * 100);
      // `on` too, so an icon bound to brightness shows the bulb lit or dark.
      return { text: `${value}%`, value, unit: '%', on: s.state === 'on', available: true };
    }
    case 'cover': {
      const value = attrNum(attrs.current_position);
      if (value === undefined) return { ...GONE };
      return { text: String(value), value, available: true };
    }
    case 'climate': {
      const value = attrNum(attrs.temperature);
      if (value === undefined) return { ...GONE };
      // The thermostat's own range, so a slider cannot ask for what it refuses.
      const min = attrNum(attrs.min_temp);
      const max = attrNum(attrs.max_temp);
      const step = attrNum(attrs.target_temp_step);
      return {
        text: String(value), value, available: true,
        ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}),
        ...(step !== undefined && step > 0 ? { step } : {}),
      };
    }
    default: {
      const v = parseFloat(s.state);
      if (!Number.isFinite(v)) return { ...GONE };
      return numeric(v, attrs);
    }
  }
}
