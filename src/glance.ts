/**
 * The glance layout's numbers: one answer for a screen read from across a room.
 *
 * A wall panel is not a small monitor. At four inches and two metres the tile
 * grid is shrunk detail — the wrong thing to read at that distance. What is
 * wanted there is the answer: is anything wrong, and which rooms have lights on.
 *
 * Both come from functions the card already trusts, so a glance view cannot
 * disagree with the full one: the count is the Needs attention header count
 * (same items, same muting), and a room's lights are `lightCounts` over that
 * room's devices (same "what counts as a light").
 *
 * Pure: no DOM, no `hass`. Tested by `npm run test:card`.
 */
import type { HADevice } from './types';
import {
  attentionItems, groupAttention, splitMuted, lightCounts,
  type AttentionKind, type AttentionOptions, type LightCountOptions,
} from './attention';

type States = Parameters<typeof attentionItems>[1];

export interface GlanceRoom {
  /** Area name; '' is the unassigned bucket. */
  area: string;
  on: number;
  total: number;
}

export interface GlanceSummary {
  /** Devices needing attention — the number the Needs attention header shows. */
  count: number;
  /** The same devices by their worst reason, so the kinds sum to `count`. */
  kinds: Record<AttentionKind, number>;
  /** Rooms that have at least one light, in name order with No Room last. The
   *  order never depends on state: a chip that moves when a light comes on
   *  cannot be found by position, and position is how a wall panel is read. */
  rooms: GlanceRoom[];
  lightsOn: number;
  lightsTotal: number;
}

export interface GlanceOptions {
  attention?: AttentionOptions;
  /** `attention_muted_integrations` — muted integrations leave the count. */
  muted?: string[];
  lights?: LightCountOptions;
}

const RANK: AttentionKind[] = ['offline', 'alert', 'battery', 'update'];

export function glanceSummary(devices: HADevice[], states: States, opts: GlanceOptions = {}): GlanceSummary {
  const { shown } = splitMuted(groupAttention(attentionItems(devices, states, opts.attention)), opts.muted);
  const kinds: Record<AttentionKind, number> = { offline: 0, alert: 0, battery: 0, update: 0 };
  let count = 0;
  for (const g of shown) {
    for (const item of g.items) {
      count++;
      kinds[RANK.find(k => item.kinds.includes(k)) ?? 'update']++;
    }
  }

  const byArea = new Map<string, HADevice[]>();
  for (const d of devices) {
    const key = d.area ?? '';
    if (!byArea.has(key)) byArea.set(key, []);
    byArea.get(key)!.push(d);
  }
  const extra = opts.lights?.entities ?? [];
  // `light_entities` that belong to no discovered device — a lamp on a plug HA
  // knows only as an entity. The full view's count includes them, so they need
  // a room here or the two disagree; with no device they have no area, which
  // makes them No Room's.
  const owned = new Set(devices.flatMap(d => d.entities.map(e => e.entity_id)));
  const loose = extra.filter(id => !owned.has(id));
  if (loose.length && !byArea.has('')) byArea.set('', []);
  const rooms: GlanceRoom[] = [];
  for (const [area, list] of byArea) {
    // `lightCounts` also counts explicit entities that belong to no device. Per
    // room that would add them to every room, so hand each room only its own.
    const own = new Set(list.flatMap(d => d.entities.map(e => e.entity_id)));
    const { on, total } = lightCounts(list, states, {
      labels: opts.lights?.labels,
      entities: [...extra.filter(id => own.has(id)), ...(area === '' ? loose : [])],
    });
    if (total > 0) rooms.push({ area, on, total });
  }
  rooms.sort((a, b) => (a.area === '' ? 1 : 0) - (b.area === '' ? 1 : 0) || a.area.localeCompare(b.area));

  return {
    count,
    kinds,
    rooms,
    lightsOn: rooms.reduce((n, r) => n + r.on, 0),
    lightsTotal: rooms.reduce((n, r) => n + r.total, 0),
  };
}
