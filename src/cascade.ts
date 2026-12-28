/**
 * The resolution cascades, as pure functions.
 *
 * Every visual option can be set at several levels and the most specific wins:
 * device → device type → room → view → card → built-in default. That logic used
 * to live only as methods on the card element, which meant it could not be
 * tested without a DOM — and the one bug it produced (the renderer and the
 * Customize panel resolving blocks differently) went unnoticed until someone
 * read both by hand.
 *
 * Nothing here touches `hass` or the DOM. The card keeps the viewer-local
 * overrides (localStorage) and memoisation; this owns the config layering.
 *
 * Every option belongs to one of three FAMILIES, and the family fixes the ladder.
 * The layer sets used to differ per option — `sensors` had no view layer, blocks
 * had neither room nor view, `columns` had no device layer — which meant there
 * were five ladders to learn and no way to state the rule. There are now three:
 *
 *   Tile        device → type → room → view → card
 *               theme, colour, tile style + variant, blocks, chips, elements,
 *               graphs, energy window. Anything drawn inside a tile.
 *   Container   room → view → card
 *               columns, tile size, gap. A grid needs something to hold it, so
 *               there is no device layer — one device has no column count.
 *   Card chrome view → card
 *               header, card surface, typography. A room does not contain the
 *               card's header, so it cannot set one.
 *
 * Saved looks (`custom_styles`, `style_presets`) are not a rung: they sit between
 * the view and the card, as a side ladder any layer can point at.
 */
import type {
  HADeviceDashboardConfig, HADevice, DeviceProfile, TileStyle, TileLayout,
  ViewConfig, EnergyPeriod, CustomStyleDef, PowerMonitorVariant, ThemePreset, TileSize,
  RadioStation, SortBy, ExtraCardStyle, AreaCardPlacement,
} from './types';
import type { LovelaceCardConfig } from 'custom-card-helpers';
import { PROFILE_DEFAULT_BLOCKS, PROFILE_DEFAULT_SENSORS, profileDefaultTileStyle, STYLE_ELEMENTS } from './helpers';

/** Everything the cascades need to resolve one device. */
export interface CascadeInput {
  config: HADeviceDashboardConfig;
  device: HADevice;
  profile: DeviceProfile;
  /** The active view, when one is selected. */
  view?: ViewConfig;
  /**
   * The `area_styles` key the tile is drawn under. Omitted, it is the device's
   * own room, or `NO_AREA_STYLE_KEY` when it has none. The Favourites strip
   * passes `FAVOURITES_STYLE_KEY`: it spans rooms, so a pinned tile takes the
   * strip's style block and not its room's.
   *
   * It is an input because the renderer used to pick the style with its own
   * ladder and this key, while everything resolved here knew only
   * `device.area` — so a Favourites or No Room tile drew one style and
   * resolved its elements, preset and variant against another.
   */
  areaKey?: string;
}

/** The unassigned bucket's key in `area_styles` / `area_cards`. A config key,
 *  so it stays English whatever the viewer's language is. */
export const NO_AREA_STYLE_KEY = 'No Area';
/** The Favourites strip's key in `area_styles`. */
export const FAVOURITES_STYLE_KEY = 'Favourites';

const deviceStyle = (i: CascadeInput) => i.config.device_styles?.[i.device.device_id];
const profileStyle = (i: CascadeInput) => i.config.profile_styles?.[i.profile];
const areaStyle = (i: CascadeInput) =>
  i.config.area_styles?.[i.areaKey ?? (i.device.area || NO_AREA_STYLE_KEY)];

/** Legacy style aliases, remapped to a power-monitor variant at render time. */
const LEGACY_VARIANT: Partial<Record<string, PowerMonitorVariant>> = {
  hero: 'big-number', ring: 'gauge', spark: 'graph', hbar: 'compact', list: 'table',
};

/**
 * device → type → room → view → card → the profile default (smart styles only).
 *
 * A card-level `'default'` counts as no card-level style. It is what a card
 * created in the GUI is seeded with, so reading it as a choice meant "Smart
 * tile styles" did nothing on every card not written by hand. Below the card
 * `'default'` is still a real answer — a room can force its tiles back to the
 * adaptive style — because those layers start out unset.
 */
export function rawTileStyle(i: CascadeInput): TileStyle | undefined {
  const above = deviceStyle(i)?.tile_style
    ?? profileStyle(i)?.tile_style
    ?? areaStyle(i)?.tile_style
    ?? i.view?.tile_style;
  if (above !== undefined) return above;
  const card = i.config.tile_style;
  if (card !== undefined && card !== 'default') return card;
  return (i.config.smart_tile_styles ? profileDefaultTileStyle(i.profile, i.device) : undefined) ?? card;
}

/** The value that says "no design from here on", so a lower layer can undo one set above. */
export const NO_DESIGN = 'none';

/** One rung's `design` as a list of ids: a string is a list of one, a list keeps
 *  its order, and anything that is not a non-empty string is dropped. */
export function designIdsAt(value: unknown): string[] {
  const set = (v: unknown): v is string => typeof v === 'string' && v !== '';
  if (set(value)) return [value];
  return Array.isArray(value) ? value.filter(set) : [];
}

/**
 * Every tile design a device could draw with, in the order to try them.
 * Tile family: device → type → room → view → card, and within a rung its list in
 * order. `none` ends the list where it stands — ids before it at the same rung
 * stay candidates, nothing after it or further out does — which is how a room or
 * a device opts out of a design set above it. An id appears once, at its most
 * specific place. Which candidate is drawn (it exists, is valid, fits the device)
 * is the caller's question; this only orders them.
 */
export function designCandidates(i: CascadeInput): string[] {
  const out: string[] = [];
  const layers = [deviceStyle(i)?.design, profileStyle(i)?.design, areaStyle(i)?.design, i.view?.design, i.config.design];
  for (const v of layers) {
    for (const id of designIdsAt(v)) {
      if (id === NO_DESIGN) return out;
      if (!out.includes(id)) out.push(id);
    }
  }
  return out;
}

/** Unwrap a `custom:<key>` into the built-in style it renders as, plus its def. */
export function resolveCustomStyle(
  config: HADeviceDashboardConfig,
  raw: TileStyle | undefined,
): { base: TileStyle | undefined; custom?: CustomStyleDef } {
  if (typeof raw === 'string' && raw.startsWith('custom:')) {
    const def = config.custom_styles?.[raw.slice(7)];
    return { base: def?.base ?? 'default', custom: def };
  }
  return { base: raw };
}

/** Remap a legacy alias to its modern style + variant. */
export function resolveStyle(raw: TileStyle | undefined): { style: TileStyle; variant: PowerMonitorVariant } {
  if (raw && raw in LEGACY_VARIANT) return { style: 'power-monitor', variant: LEGACY_VARIANT[raw]! };
  if (raw === 'command') return { style: 'scene-button', variant: 'big-number' };
  return { style: raw ?? 'default', variant: 'big-number' };
}

/** The saved custom style in force, if the chosen style is a `custom:` one. */
export const customDef = (i: CascadeInput): CustomStyleDef | undefined =>
  resolveCustomStyle(i.config, rawTileStyle(i)).custom;

/** The built-in style a device actually renders as. */
export function effectiveStyle(i: CascadeInput): TileStyle {
  const { base } = resolveCustomStyle(i.config, rawTileStyle(i));
  return resolveStyle(base).style;
}

/**
 * Blocks the `default` tile is built from. THE cascade — the renderer and the
 * Customize panel both resolve through here, because when they had one each the
 * panel listed a different set than the tile drew.
 *
 * Tile family: device → type → room → view → saved style → that style's preset
 * → card → profile default. A saved style's layout outranks the card-wide one:
 * the card-wide value is the least specific thing that can set this.
 */
export function blockLayout(i: CascadeInput): TileLayout {
  return deviceStyle(i)?.tile_layout
    ?? profileStyle(i)?.tile_layout
    ?? areaStyle(i)?.tile_layout
    ?? i.view?.tile_layout
    ?? customDef(i)?.tile_layout
    ?? i.config.style_presets?.['default']?.tile_layout
    ?? i.config.tile_layout
    ?? PROFILE_DEFAULT_BLOCKS[i.profile] ?? PROFILE_DEFAULT_BLOCKS.generic!;
}

/**
 * Which sensor chips a device shows. `[]` is an explicit "none" and stops the
 * cascade; `undefined` means "inherit", and at the bottom it means "show all".
 * Tile family: device → type → room → view → saved style → preset → card →
 * profile default.
 */
export function sensorSelection(i: CascadeInput): string[] | undefined {
  const devSel = deviceStyle(i)?.sensors;
  if (devSel !== undefined) return devSel;
  const profSel = profileStyle(i)?.sensors;
  if (profSel !== undefined) return profSel;
  const areaSel = areaStyle(i)?.sensors;
  if (areaSel !== undefined) return areaSel;
  const viewSel = i.view?.sensors;
  if (viewSel !== undefined) return viewSel;
  const customSel = customDef(i)?.sensors;
  if (customSel !== undefined) return customSel;
  const presetSel = i.config.style_presets?.[effectiveStyle(i)]?.sensors;
  if (presetSel !== undefined) return presetSel;
  if (i.config.sensors !== undefined) return i.config.sensors;
  return PROFILE_DEFAULT_SENSORS[i.profile];
}

/** Sparklines on/off: device → type → room → view → card → off (Tile family).
 *  Default is OFF — tiles are lean out of the box and graphs are opt-in (the
 *  power tiles' Display picker, or a global/room/device show_graphs). This
 *  governs the getGraphEntities-based sparklines: the block tile's graph block,
 *  the power tiles' companion sensor rows, and the 'graphs' element on the
 *  light / climate / cover styles. Two surfaces are deliberately outside it:
 *  the sensor card's rows and the detail sheet (getGraphSensors) — history is
 *  their purpose, so lean tiles must not blank them. The power variants' own
 *  inline power spark runs off the `graph` element alone. */
export function showGraphs(i: CascadeInput): boolean {
  const dev = deviceStyle(i)?.show_graphs;
  if (dev !== undefined) return dev;
  const prof = profileStyle(i)?.show_graphs;
  if (prof !== undefined) return prof;
  const area = areaStyle(i)?.show_graphs;
  if (area !== undefined) return area;
  const view = i.view?.show_graphs;
  if (view !== undefined) return view;
  return i.config.show_graphs ?? false;
}

/** The default STYLE_ELEMENTS declares for an element of a style: true unless
 *  the entry carries `def: false` (opt-in placement elements). One table owns
 *  the answer — call sites must not repeat the literal, or the renderer and
 *  the editor drift the moment the table changes. */
export function elementDefault(style: TileStyle, id: string): boolean {
  return STYLE_ELEMENTS[style]?.find(e => e.id === id)?.def ?? true;
}

/**
 * Whether one part of the chosen tile style is shown.
 * device → type → room → view → saved style → preset → the element's own
 * default from STYLE_ELEMENTS (true unless the entry says `def: false`).
 * Mirrors the tile_style cascade, so a view that switches style can adjust
 * its parts.
 */
export function elementVisible(i: CascadeInput, id: string): boolean {
  const style = effectiveStyle(i);
  return deviceStyle(i)?.elements?.[id]
    ?? profileStyle(i)?.elements?.[id]
    ?? areaStyle(i)?.elements?.[id]
    ?? i.view?.elements?.[id]
    ?? customDef(i)?.elements?.[id]
    ?? i.config.style_presets?.[style]?.elements?.[id]
    ?? elementDefault(style, id);
}

/** Energy window: device → type → room → view → card → lifetime total. */
export function energyPeriod(i: CascadeInput): EnergyPeriod {
  return deviceStyle(i)?.energy_period
    ?? profileStyle(i)?.energy_period
    ?? areaStyle(i)?.energy_period
    ?? i.view?.energy_period
    ?? i.config.energy_period
    ?? 'total';
}

/** Power-monitor variant: device → type → room → view → card → saved style →
 *  that style's preset → whatever a legacy alias implied. */
export function powerMonitorVariant(i: CascadeInput, legacy: PowerMonitorVariant): PowerMonitorVariant {
  return deviceStyle(i)?.power_monitor_variant
    ?? profileStyle(i)?.power_monitor_variant
    ?? areaStyle(i)?.power_monitor_variant
    ?? i.view?.power_monitor_variant
    ?? i.config.power_monitor_variant
    ?? customDef(i)?.variant
    ?? i.config.style_presets?.['power-monitor']?.variant
    ?? legacy;
}

/**
 * The stations the media block offers: this device's own list, else the
 * card-wide one. Device → card, with no layer between — a station list is a
 * property of what the speaker can reach, not of a room's or a view's look.
 *
 * The array guard lives here rather than at the call site: hand-written YAML
 * can put a scalar or an object where a list belongs, and a throw inside
 * render takes the whole card down. An unusable list is simply no list, and a
 * station with no stream URL is dropped.
 */
export function radioStations(config: HADeviceDashboardConfig, device: HADevice): RadioStation[] {
  const raw = config.device_styles?.[device.device_id]?.radio_stations ?? config.radio_stations;
  return (Array.isArray(raw) ? raw : []).filter(s => s && typeof s.url === 'string' && !!s.url);
}

/**
 * The embedded cards framing the dashboard: view → card. Card chrome, so a room
 * cannot set one — a room does not contain the card's header. (Its own
 * `area_cards` sit inside the room block and are a different thing.)
 *
 * A view's list REPLACES the card-wide one rather than adding to it, so a view
 * that sets `[]` shows no header cards at all. Appending would make that
 * impossible to say.
 */
export function chromeCards(
  config: HADeviceDashboardConfig,
  view: ViewConfig | undefined,
  where: 'header_cards' | 'footer_cards',
): LovelaceCardConfig[] | undefined {
  return view?.[where] ?? config[where];
}

/** Where a room's cards sit: view → card → above the tiles. */
export function areaCardPlacement(
  config: HADeviceDashboardConfig,
  view: ViewConfig | undefined,
): AreaCardPlacement {
  return view?.area_card_placement ?? config.area_card_placement ?? 'above';
}

/** How embedded cards are painted: view → card → Home Assistant's own theme. */
export function extraCardStyle(
  config: HADeviceDashboardConfig,
  view: ViewConfig | undefined,
): ExtraCardStyle {
  return view?.extra_card_style ?? config.extra_card_style ?? 'ha';
}

/**
 * Device order within a group: view → card → by name. Not a per-device
 * setting — it orders devices against each other — so it takes the view
 * directly rather than a CascadeInput, the same shape as columnsFor.
 */
export function sortBy(config: HADeviceDashboardConfig, view: ViewConfig | undefined): SortBy {
  return view?.sort_by ?? config.sort_by ?? 'name';
}

/**
 * Grid columns. Room sections have an area layer; the flat grid and Favourites
 * do not, but all three honour the view — a view's columns did nothing at all
 * while rooms were on, which is the default.
 */
export function columnsFor(
  config: HADeviceDashboardConfig,
  view: ViewConfig | undefined,
  area?: { columns?: number },
): number {
  return area?.columns ?? view?.columns ?? config.columns ?? 3;
}

/**
 * The palette override in force below the card, room first: room → view. Returns
 * undefined when neither sets one and the card's own `theme` stands.
 *
 * 'custom' is not an override. It means "the colours in the card's `style` ARE
 * the palette", which only makes sense at card level — a view and a room have no
 * `style` object of their own to hold one — so it falls through rather than
 * blanking the palette.
 */
export function overrideTheme(
  view?: { theme?: ThemePreset },
  area?: { theme?: ThemePreset },
): Exclude<ThemePreset, 'custom'> | undefined {
  // Per LAYER, not once over the winner: `area?.theme ?? view?.theme` would let a
  // room's 'custom' swallow the view's real theme, since 'custom' is a value and
  // ?? only skips undefined. Each layer either overrides or steps aside.
  const pick = (t?: ThemePreset) => (t && t !== 'custom' ? t : undefined);
  return pick(area?.theme) ?? pick(view?.theme);
}

/**
 * Which palette applies, most specific first: room → view → card.
 *
 * Shorter than the other cascades on purpose — there is no device or profile
 * layer, because the per-device colour override is a single `color` key, not a
 * palette, and `ProfileStyle` deliberately carries only that same key.
 *
 * The result names a preset; expanding it into CSS variables is the renderer's
 * job, and *where* it can be expanded differs by layer. A view theme reaches
 * every variable including the card header; a room theme reaches only what the
 * room's container encloses — see the note on `AreaStyle.theme`.
 */
export function themeFor(
  config: HADeviceDashboardConfig,
  view?: { theme?: ThemePreset },
  area?: { theme?: ThemePreset },
): ThemePreset | undefined {
  return overrideTheme(view, area) ?? config.theme;
}

/**
 * The palette a single TILE must paint for itself: the device's own theme, or
 * its type's. Returns undefined when neither sets one — the usual case, and the
 * cheap one, because the tile then simply inherits the room/view/card variables
 * that are already in scope.
 *
 * Separate from `themeFor` because the answer is used differently. `themeFor`
 * says which palette is in force; this says whether the renderer has work to do.
 * Tile scope reaches 13 of the 19 palette keys — `card_bg`, the four `header_*`
 * and `area_header_color` describe surfaces no tile contains.
 */
export function tileTheme(i: CascadeInput): Exclude<ThemePreset, 'custom'> | undefined {
  const pick = (t?: ThemePreset) => (t && t !== 'custom' ? t : undefined);
  return pick(deviceStyle(i)?.theme) ?? pick(profileStyle(i)?.theme);
}

/**
 * Container family: room → view → card. Tile size had no resolver at all — it
 * was read inline in the renderer, which is exactly why it never grew a room
 * layer while everything around it did.
 */
export function tileSizeFor(
  config: HADeviceDashboardConfig,
  view?: ViewConfig,
  area?: { tile_size?: TileSize },
): TileSize {
  return area?.tile_size ?? view?.tile_size ?? config.tile_size ?? 'md';
}

/** Container family: room → view → card. Undefined = the CSS default. */
export function tileGapFor(
  config: HADeviceDashboardConfig,
  view?: ViewConfig,
  area?: { tileGap?: number },
): number | undefined {
  return area?.tileGap ?? view?.tile_gap ?? config.style?.tile_gap;
}

/**
 * The energy window a ROOM's header chip sums over: room → view → card →
 * lifetime total. The Tile ladder minus its device and type rungs — a room
 * total is not one device's — and it had skipped the view, so a view set to
 * "Today" showed today's energy on every tile under a lifetime room total.
 */
export function roomEnergyPeriod(
  config: HADeviceDashboardConfig,
  view?: ViewConfig,
  area?: { energy_period?: EnergyPeriod },
): EnergyPeriod {
  return area?.energy_period ?? view?.energy_period ?? config.energy_period ?? 'total';
}
