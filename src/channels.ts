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

/** Anything shaped like `hass.states` — entity id → { state, attributes }. */
export type States = Record<string, { state: string; attributes: Record<string, unknown>; last_changed?: string }>;

const OUTPUT_KINDS: readonly string[] = ['light', 'switch', 'cover', 'valve', 'climate'];

/** True for a config toggle that must never be a channel — e.g. the Shelly
 *  Bluetooth-gateway enable (`aioshelly_ble_integration`), which is not the load. */
export function isConfigSwitch(entityId: string): boolean {
  return /aioshelly_ble|ble_integration|bluetooth_gateway/i.test(entityId);
}

/** Candidate order: a light, then a relay-shaped switch id, then anything else;
 *  within a rank, registry order. This is the ranking `_getPrimarySwitch` used
 *  (a stable sort over `device.entities`), so the first channel is still the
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

/** Last result per device object, valid while `states` and `device.entities` are
 *  the same objects. A tile asks for its channels several times per render (the
 *  primary switch, cover, valve, thermostat, relay rows); the card's device
 *  objects are cached across state pushes and Home Assistant replaces
 *  `hass.states` on every push, so this computes each device's list once per
 *  render. Module-level and keyed weakly by device, so the module stays pure in
 *  effect: the same inputs give the same answer. Each entry does hold the last
 *  `states` object it was computed against, so one `hass.states` per live device
 *  stays reachable until that device's next render or until the device itself is
 *  dropped. A `states` object mutated in place (which HA never does) is the only
 *  way to see a stale list. Callers must not mutate the returned array. */
interface OutputMemo {
  states: States;
  entities: HAEntity[];
  channels: Channel[];
  /** The registry entity of each channel, same order as `channels`. */
  channelEntities: HAEntity[];
  /** `primarySwitchEntity`'s answer; undefined until first asked. */
  primary?: HAEntity | null;
}
const outputMemo = new WeakMap<HADevice, OutputMemo>();

function memoFor(device: HADevice, states: States): OutputMemo {
  const hit = outputMemo.get(device);
  if (hit && hit.states === states && hit.entities === device.entities) return hit;
  const sorted = device.entities
    .filter(e => OUTPUT_KINDS.includes(e.domain)
      && !e.entity_category
      && !isConfigSwitch(e.entity_id)
      && !!states[e.entity_id])
    .map((e, i) => ({ e, rank: rank(e), i }))
    // Rank, then registry order — never the entity id. The registry lists a
    // device's entities in creation order (channel 0 first), and that order
    // survives a rename; an id-based tiebreak made a 2PM whose relays were
    // renamed pick the alphabetically first one as its on/off.
    .sort((a, b) => a.rank - b.rank || a.i - b.i);
  const memo: OutputMemo = {
    states,
    entities: device.entities,
    channels: sorted.map(({ e }, i) => ({ index: i + 1, kind: e.domain as ChannelKind, entityId: e.entity_id })),
    channelEntities: sorted.map(({ e }) => e),
  };
  outputMemo.set(device, memo);
  return memo;
}

/** The output channels only — light / switch / cover / valve / climate, in channel
 *  order. No input fallback and no power/energy matching, so it is cheap enough for
 *  the per-tile getters; `deviceChannels` builds on it. Memoised per device (see
 *  `outputMemo`); the result is shared, so treat it as read-only. */
export function outputChannels(device: HADevice, states: States): Channel[] {
  return memoFor(device, states).channels;
}

/** The registry entity of the device's first output channel of one kind — what
 *  the card's thermostat, cover and valve getters read. Memoised with the list. */
export function firstOutputEntity(device: HADevice, states: States, kind: ChannelKind): HAEntity | undefined {
  const m = memoFor(device, states);
  const i = m.channels.findIndex(ch => ch.kind === kind);
  return i < 0 ? undefined : m.channelEntities[i];
}

/** The entity the tile treats as the device's on/off: the first light / switch
 *  channel. When there is none, a config switch (BLE gateway) with no
 *  entity_category is still returned, as it always was — a channel it is not, but
 *  a device whose only switch is that one keeps its button. Memoised with the list. */
export function primarySwitchEntity(device: HADevice, states: States): HAEntity | null {
  const m = memoFor(device, states);
  if (m.primary !== undefined) return m.primary;
  const i = m.channels.findIndex(ch => ch.kind === 'light' || ch.kind === 'switch');
  m.primary = i >= 0
    ? m.channelEntities[i]
    : device.entities.find(e => e.domain === 'switch' && !e.entity_category
      && isConfigSwitch(e.entity_id) && !!states[e.entity_id]) ?? null;
  return m.primary;
}

/** `primarySwitchEntity`'s entity id. */
export function primarySwitchId(device: HADevice, states: States): string | null {
  return primarySwitchEntity(device, states)?.entity_id ?? null;
}

export function deviceChannels(device: HADevice, states: States): Channel[] {
  const outputs = outputChannels(device, states);

  if (!outputs.length) {
    // Input-only hardware (i3 / i4 / UNI): the inputs are all there is.
    return detectInputChannels(device, states).map((c, i) => ({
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

  return outputs.map(ch => {
    const num = outputChannelNumber(ch.entityId);
    const power = pick(powers, num);
    const energy = pick(energies, num);
    return { ...ch, ...(power ? { power } : {}), ...(energy ? { energy } : {}) };
  });
}
