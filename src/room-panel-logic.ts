/**
 * The pure half of the room panel (`src/room-panel.ts`): what a row in its
 * config means, how the tiles are laid out, and the sums and drags behind it.
 * No DOM and no `hass`, so `npm run test:card` can exercise it.
 */

/** One light, switch or heating entity on a room panel. */
export interface RoomPanelItem {
  entity: string;
  name?: string;
  icon?: string;
  /** The power sensor(s) that count towards the room's watts. */
  power?: string | string[];
  /** Scenes for this light, as a row of buttons under the tiles. */
  scenes?: (string | RoomPanelScene)[];
  /** A warm–cool slider for this light under the tiles. */
  color_temp?: boolean;
}

export interface RoomPanelScene { entity: string; name?: string; icon?: string }

export interface RoomPanelConfig {
  type: string;
  title?: string;
  temperature?: string;
  humidity?: string;
  lights?: (string | RoomPanelItem)[];
  heating?: (string | RoomPanelItem)[];
  /** `en` or `is`; Home Assistant's own language when unset. */
  language?: string;
  /** Pixels, or unset to fill the screen from where the card starts. */
  height?: number;
}

type StateLike = { state: string; attributes: Record<string, any> };
export type StatesLike = Record<string, StateLike | undefined>;

/** Rows from a list of ids or objects; anything without an entity is dropped. */
export function panelItems(list: unknown): RoomPanelItem[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((x) => (typeof x === 'string' ? { entity: x } : x) as RoomPanelItem | null)
    .filter((x): x is RoomPanelItem => !!x && typeof x.entity === 'string' && x.entity.includes('.'));
}

export function powerIds(items: RoomPanelItem[]): string[] {
  return [...new Set(items.flatMap((i) => i.power ?? []))];
}

/** Watts over the sensors that have a number; null when none has. A kW sensor
 *  counts as kW, and an entity named twice counts once. */
export function sumPower(states: StatesLike, ids: string[]): number | null {
  let sum = 0;
  let any = false;
  for (const id of ids) {
    const st = states[id];
    const v = st && st.state !== '' ? Number(st.state) : NaN;
    if (!Number.isFinite(v)) continue;
    any = true;
    sum += v * (st!.attributes.unit_of_measurement === 'kW' ? 1000 : 1);
  }
  return any ? sum : null;
}

/** Every entity the panel reads, so a push that touches none is skipped. */
export function watchedIds(c: RoomPanelConfig): string[] {
  const items = [...panelItems(c.lights), ...panelItems(c.heating)];
  return [c.temperature, c.humidity, ...items.map((i) => i.entity), ...powerIds(items),
    ...items.flatMap((i) => panelItems(i.scenes).map((s) => s.entity))]
    .filter((x): x is string => !!x);
}

/** Columns for n light tiles on a near-square screen. */
export function panelColumns(n: number): number {
  if (n <= 1) return 1;
  if (n === 2 || n === 4) return 2;
  return n <= 6 ? 3 : 4;
}

export function isDimmable(st: StateLike | undefined): boolean {
  const modes: unknown = st?.attributes.supported_color_modes;
  return Array.isArray(modes) && modes.some((m) => m !== 'onoff' && m !== 'unknown');
}

/** 0–100; a light that is on is never shown as 0. */
export function brightnessPct(st: StateLike | undefined): number {
  const b = Number(st?.attributes.brightness);
  return st?.state === 'on' && b > 0 ? Math.max(1, Math.round((b / 255) * 100)) : 0;
}

/** A drag of the tile's full height is the whole range. */
export function dragPct(startPct: number, dyUp: number, tileHeight: number): number {
  const pct = startPct + (dyUp / Math.max(60, tileHeight)) * 100;
  return Math.max(1, Math.min(100, Math.round(pct)));
}

/** Whether the light can be set along the white scale at all. */
export function hasColorTemp(st: StateLike | undefined): boolean {
  const modes: unknown = st?.attributes.supported_color_modes;
  return Array.isArray(modes) && modes.includes('color_temp');
}

/** The light's own white range, warm to cool. */
export function kelvinRange(st: StateLike | undefined): [number, number] {
  const lo = Number(st?.attributes.min_color_temp_kelvin) || 2000;
  const hi = Number(st?.attributes.max_color_temp_kelvin) || 6500;
  return hi > lo ? [lo, hi] : [2000, 6500];
}

/** A place along the slider (0 warm – 1 cool) as kelvin, to the nearest 50. */
export function kelvinAt(frac: number, [lo, hi]: [number, number]): number {
  const k = lo + Math.max(0, Math.min(1, frac)) * (hi - lo);
  return Math.max(lo, Math.min(hi, Math.round(k / 50) * 50));
}

/** The next setpoint, on the thermostat's own step and inside its range. */
export function stepTemp(target: number, delta: number, min = 5, max = 35): number {
  return Math.max(min, Math.min(max, Math.round((target + delta) * 10) / 10));
}
