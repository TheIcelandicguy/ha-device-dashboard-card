/**
 * A device's channels — the things on it that can be switched, dimmed, driven or
 * pressed, in one fixed order, each with the power and energy readings that
 * belong to it.
 *
 * Pure: no DOM, no Lit, no `hass`. The card's "primary switch", cover, valve and
 * thermostat lookups and the per-relay rows all read through here, so they cannot
 * disagree about which entity is "the" channel of a device.
 */
import type { HADevice, HAEntity } from './types';
import { detectInputChannels, outputChannelNumber } from './helpers';

export type ChannelKind = 'light' | 'switch' | 'cover' | 'valve' | 'climate' | 'input';

export interface Channel {
  /** 1-based position in the device's channel list. */
  index: number;
  kind: ChannelKind;
  entityId: string;
  /** `sensor` with device_class power / energy that belongs to this channel. */
  power?: string;
  energy?: string;
}

type States = Record<string, { state: string; attributes: Record<string, unknown> } | undefined>;

const OUTPUT_KINDS: readonly string[] = ['light', 'switch', 'cover', 'valve', 'climate'];

/** True for a config toggle that must never be a channel — e.g. the Shelly
 *  Bluetooth-gateway enable (`aioshelly_ble_integration`), which is not the load. */
export function isConfigSwitch(entityId: string): boolean {
  return /aioshelly_ble|ble_integration|bluetooth_gateway/i.test(entityId);
}

/** Candidate order: a light, then a relay-shaped switch id, then anything else.
 *  This is the ranking `_getPrimarySwitch` used, so the first channel is still the
 *  entity the tile has always treated as the device's on/off. */
function rank(e: HAEntity): number {
  if (e.domain === 'light') return 0;
  if (e.domain === 'switch' && /_switch_\d|_relay|_output/i.test(e.entity_id)) return 1;
  return 2;
}

/** The device_class a sensor carries, from live state first, registry second. */
function sensorClass(e: HAEntity, states: States): unknown {
  return states[e.entity_id]?.attributes?.device_class ?? e.attributes?.device_class;
}

export function deviceChannels(device: HADevice, states: States): Channel[] {
  const outputs = device.entities
    .filter(e => OUTPUT_KINDS.includes(e.domain)
      && !e.entity_category
      && !isConfigSwitch(e.entity_id)
      && !!states[e.entity_id])
    .map(e => ({ e, rank: rank(e), num: outputChannelNumber(e.entity_id) }))
    .sort((a, b) =>
      a.rank - b.rank
      || (a.num ?? Infinity) - (b.num ?? Infinity)
      || (a.e.entity_id < b.e.entity_id ? -1 : a.e.entity_id > b.e.entity_id ? 1 : 0));

  if (!outputs.length) {
    // Input-only hardware (i3 / i4 / UNI): the inputs are all there is.
    return detectInputChannels(device, states as Parameters<typeof detectInputChannels>[1]).map((c, i) => ({
      index: i + 1, kind: 'input' as const, entityId: c.entityId,
    }));
  }

  const sensors = (cls: string) => device.entities.filter(e =>
    e.domain === 'sensor' && !e.entity_category && !!states[e.entity_id] && sensorClass(e, states) === cls);
  const powers = sensors('power');
  const energies = sensors('energy');
  const single = outputs.length === 1;
  const pick = (list: HAEntity[], num: number | null): string | undefined => {
    if (single) return list[0]?.entity_id;
    if (num == null) return undefined;
    return list.find(s => outputChannelNumber(s.entity_id) === num)?.entity_id;
  };

  return outputs.map(({ e, num }, i) => {
    const ch: Channel = { index: i + 1, kind: e.domain as ChannelKind, entityId: e.entity_id };
    const power = pick(powers, num);
    const energy = pick(energies, num);
    if (power) ch.power = power;
    if (energy) ch.energy = energy;
    return ch;
  });
}
