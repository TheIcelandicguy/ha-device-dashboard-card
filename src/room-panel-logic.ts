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

/** Every entity the panel reads, so a push that touches none is skipped. */
export function watchedIds(c: RoomPanelConfig): string[] {
  const items = [...panelItems(c.lights), ...panelItems(c.heating)];
  return [c.temperature, c.humidity, ...items.map((i) => i.entity), ...powerIds(items),
    ...items.flatMap((i) => panelItems(i.scenes).map((s) => s.entity))]
    .filter((x): x is string => !!x);
}

// The engine's own now (src/designer/press.ts): the room panel reads them from there.
export {
  brightnessPct, dragPct, hasColorTemp, isDimmable, kelvinAt, kelvinRange, panelColumns, stepTemp, sumPower,
} from './designer/press';
