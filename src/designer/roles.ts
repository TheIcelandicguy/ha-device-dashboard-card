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
 * `isOnline`.
 */
import type {
  ChannelRole, DesignRole, DeviceRole, HADevice, HADeviceDashboardConfig,
  ResolvedRoles, RoleBinding, RoleReading,
} from '../types';
import { deviceChannels, type States } from '../channels';
import { isOnline, isOwn } from '../attention';
import { lightIsDimmable } from '../helpers';

const GONE: RoleReading = { text: '—', available: false };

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

export function resolveRoles(device: HADevice, states: States, config: HADeviceDashboardConfig): ResolvedRoles {
  const out: ResolvedRoles = { device: { online: {} }, channels: [] };

  for (const role of Object.keys(DEVICE_CLASS) as DeviceRole[]) {
    const id = firstOfClass(device, states, DEVICE_CLASS[role]!);
    if (id) out.device[role] = { entityId: id };
  }
  const update = device.entities.find(e => e.domain === 'update' && isOwn(e) && !!states[e.entity_id]);
  if (update) out.device.update = { entityId: update.entity_id };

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

/** Read an entity a design names by id, with no role: its number and unit when the
 *  state is numeric, `on` for on/open (false for off/closed), otherwise the state
 *  text as HA has it. */
export function readEntity(entityId: string, states: States): RoleReading {
  const s = usable(entityId, states);
  if (!s) return { ...GONE };
  const n = s.state.trim() === '' ? NaN : Number(s.state);
  if (Number.isFinite(n)) return numeric(n, s.attributes ?? {});
  if (s.state === 'on' || s.state === 'open') return { text: s.state, on: true, available: true };
  if (s.state === 'off' || s.state === 'closed') return { text: s.state, on: false, available: true };
  return { text: s.state, available: true };
}

export function readRole(role: DesignRole, binding: RoleBinding, device: HADevice, states: States): RoleReading {
  if (role === 'online') {
    const on = isOnline(device, states);
    return { text: on ? 'Online' : 'Offline', on, available: true };
  }

  const s = usable(binding.entityId, states);
  if (!s) return { ...GONE };
  const attrs = s.attributes ?? {};

  switch (role) {
    case 'state':
    case 'input': {
      const on = s.state === 'on' || s.state === 'open';
      return { text: on ? 'On' : 'Off', on, available: true };
    }
    case 'update': {
      const on = s.state === 'on';
      const next = attrs.latest_version;
      return { text: on ? (typeof next === 'string' && next ? next : 'Update') : 'Up to date', on, available: true };
    }
    case 'brightness': {
      const raw = Number(attrs.brightness);
      const value = s.state === 'off' || !Number.isFinite(raw) ? 0 : Math.round(raw / 255 * 100);
      return { text: `${value}%`, value, unit: '%', available: true };
    }
    case 'cover':
    case 'climate': {
      const raw = role === 'cover' ? attrs.current_position : attrs.temperature;
      const value = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''));
      if (!Number.isFinite(value)) return { ...GONE };
      return { text: String(value), value, available: true };
    }
    default: {
      const v = parseFloat(s.state);
      if (!Number.isFinite(v)) return { ...GONE };
      return numeric(v, attrs);
    }
  }
}
