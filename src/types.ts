import { LovelaceCardConfig } from 'custom-card-helpers';

// ─── Device profile ────────────────────────────────────────────────────────────

/**
 * Universal device type — derived from HA entity domains present on the device.
 * Shelly-specific subtypes (relay/plug/dimmer/rgb/uni) are preserved for
 * accurate badge labelling and default tile block selection.
 */
export type DeviceProfile =
  // Controllable — switch domain
  | 'relay'         // Shelly 1, 2PM, Pro 1 … (wired relay)
  | 'plug'          // Shelly Plug S/Plus
  // Controllable — light domain
  | 'dimmer'        // Shelly Dimmer G3, Plus Dimmer
  | 'rgb'           // Shelly RGBW2
  // Controllable — other domains
  | 'climate'       // Shelly TRV
  | 'cover'         // Shelly 2.5 blind/shutter/roller
  | 'valve'         // Shelly Valve
  | 'lock'          // any lock-domain device (Z-Wave / Zigbee / Matter locks)
  | 'media'         // any media_player device (speakers, TVs, receivers)
  // Monitoring only
  | 'energy'        // Shelly EM/3EM
  | 'sensor'        // Shelly H&T, Smoke, Flood, Motion, Door/Window
  | 'input'         // Shelly i3/i4
  // Shelly-specific
  | 'uni'           // Shelly UNI (open-collector + ADC)
  | 'wall_display'  // Shelly Wall Display (switch + climate)
  // Fallback
  | 'generic';

/** Hardware generation — Shelly devices only; 'other' for everything else */
export type DeviceGen = 1 | 2 | 3 | 4 | 'ble' | 'other';

export interface DeviceProfileResult {
  type: DeviceProfile;
  gen: DeviceGen;
  /** Short label shown on the tile badge, e.g. "Relay", "Dimmer", "TRV" */
  label: string;
  /** Source integration platform, e.g. "shelly", "zha", "hue", "mqtt" */
  integration: string;
}

// ─── Tile block system ─────────────────────────────────────────────────────────

/**
 * Named blocks that can appear on a tile face or expanded panel.
 * Users reorder / hide them via tile_layout in the config.
 */
export type TileBlockId =
  | 'name_row'        // device name + status dot + primary control button
  | 'sensors'         // sensor chip row (power, temp, voltage …)
  | 'graph'           // sparkline history graphs
  | 'dimmer'          // brightness slider + optional colour picker
  | 'cover_controls'  // open/stop/close + position bar
  | 'trv_control'     // thermostat display + ± buttons + slider
  | 'valve_controls'  // open/stop/close + position
  | 'input_channels'  // binary input chips (i3/i4)
  | 'relay_channels'  // per-channel toggles for multi-channel relays
  | 'power_bar'       // mini usage bar at tile bottom
  | 'virtual_controls' // virtual component controls (select, number, button, text, boolean)
  | 'media_controls'  // the card's own media player control: state, now playing, transport, volume, browse
  | 'delegated_controls' // native HA controls for long-tail domains (lock, fan, vacuum …)
  | 'badges';         // type badge + gen badge + UI link

/** One row of the tile face. Two or more blocks in a row sit side by side. */
export type TileRow = TileBlockId[];

/**
 * Tile block layout, in either of two interchangeable forms:
 *  - flat  `['name_row', 'sensors']`      — one block per row (the original shape)
 *  - rows  `[['name_row'], ['sensors','graph']]` — explicit side-by-side rows
 * Both are accepted everywhere; `normalizeTileLayout` folds the flat form into rows.
 */
export type TileLayout = TileBlockId[] | TileRow[];

// ─── Style system ──────────────────────────────────────────────────────────────

export type ButtonShape   = 'pill' | 'rect' | 'square' | 'circle';
export type ButtonVariant = 'fill' | 'outline' | 'ghost';
export type ButtonSize    = 'sm' | 'md' | 'lg';
export type GraphType     = 'line' | 'area' | 'bar';
export type DetailHistoryRange = 24 | 168 | 720;
export type TileSize      = 'sm' | 'md' | 'lg';
/** Energy display window: lifetime total, or consumption this day/week/month. */
export type EnergyPeriod  = 'total' | 'today' | 'week' | 'month';
/** Device sort order. 'area' groups by room name, then by device name inside it. */
export type SortBy        = 'name' | 'power' | 'online' | 'area';
export type BoxShadow     = 'none' | 'soft' | 'medium' | 'strong';
/** A colour palette. The eight named presets, plus two that are not palettes:
 *  'custom' means the colours in `style` ARE the theme (no base applied), and
 *  'ha' points every colour at Home Assistant's own theme variables, so the
 *  card follows whatever HA theme is active, light/dark included. */
export type ThemePreset   = 'warm_dusk' | 'shelly_blue' | 'dark_industrial' | 'teal_terminal' | 'brutalist' | 'frosted_light' | 'nordic_warm' | 'midnight_purple' | 'custom' | 'ha';

/** Global graph display settings */
export interface SensorRange {
  min?: number;
  max?: number;
}

export interface GraphStyle {
  type?: GraphType;           // default: 'line'
  line_width?: number;        // px, default 1.5
  fill?: boolean;             // area fill under line, default true
  height?: number;            // px per sparkline row, default 32
  show_dots?: boolean;        // peak/min dots, default true
  time_labels?: boolean;      // time axis labels, default true
  tick_lines?: boolean;       // vertical tick marks, default true
  /** The y-axis top and bottom printed either side of the plot, default true.
   *  A sparkline autoscales to its own data, so the same shape can mean a 2 °C
   *  wobble or a 40 °C swing — without the numbers the line's height says
   *  nothing. Shown on BOTH sides: on a wide graph the value you want is
   *  whichever edge your eye is already at. */
  axis_labels?: boolean;
  bar_radius?: number;        // bar corner radius px, default 1.5
  /** Manual y-axis min/max per sensor device_class key */
  sensor_ranges?: Record<string, SensorRange>;
  /** Gauge ring gradients per device_class key: 2–3 colours laid along the arc
   *  from its empty end to its full end, so a temperature ring runs blue →
   *  yellow → red and the value label takes the colour at the reading. Built-in
   *  defaults exist for temperature, humidity, illuminance, CO₂ and battery; a
   *  single `graph_sensor_colors[key]` entry overrides with a flat colour. */
  gauge_gradients?: Record<string, string[]>;
}

/** Per-area visual overrides */
export interface AreaStyle {
  /** Colour palette for this room, overriding the view's and the card's. The
   *  most specific palette layer there is — the individual colour fields below
   *  still override it key by key, so a room can take `nordic_warm` and bend one
   *  colour. Only presets: 'custom' means "the colours in the card's `style` ARE
   *  the palette", which is a card-level idea, so it is ignored here (the room
   *  falls through to the view/card theme).
   *
   *  Four of the palette's 19 keys describe the CARD's header — `header_bg`,
   *  `header_bg2`, `header_text_color`, `header_orb_color` — which no room
   *  contains, so they are skipped when a room theme is expanded. The other 15
   *  scope to the room's container, `card_bg` among them: it paints the room
   *  block, this room's equivalent of the card surface. `bgColor` below still
   *  overrides that. */
  theme?: ThemePreset;
  // Background
  bgColor?: string;
  /** Room block background opacity, 0–100 (default 100). Applies to `bgColor`
   *  or, when unset, the room theme's `card_bg` — so a room can sit
   *  translucently over the card's backdrop the way `card_opacity` lets the
   *  card sit over the dashboard's. */
  bgOpacity?: number;
  /** Room backdrop photo (data: URL or /local/… path), behind this room's tiles. */
  bg_image?: string;
  bg_image_size?: 'cover' | 'contain' | 'stretch';
  /** How the room backdrop reads: 'sharp' = crisp photo (cover), 'ambient' =
   *  blurred + darkened so tiles stay readable. Default 'sharp'. */
  bg_image_mode?: 'sharp' | 'ambient';
  /** Which band of the photo shows when 'sharp' + cover crops it. Default center. */
  bg_image_pos?: 'top' | 'center' | 'bottom';
  // Border
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
  // Header
  headerBgColor?: string;
  headerBgColor2?: string;
  headerBgDir?: string;
  /** Older name for `textColor`; read as a fallback when that is unset. */
  headerTextColor?: string;
  // Typography
  textColor?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  // Tiles
  tileBgColor?: string;
  tileBorderColor?: string;
  tileOpacity?: number;
  tileBorderRadius?: number;
  tileGap?: number;
  tileTextColor?: string;
  accentColor?: string;
  columns?: number;
  // Effects
  boxShadow?: BoxShadow;
  // Tile layout style for this area
  tile_style?: TileStyle;
  /** Tile design for this room's tiles, by id into `designs`, or a list tried in
   *  order; `'none'` stops the lookup. Tile family: device → type → room → view → card. */
  design?: string | string[];
  // Sub-variant for the power-monitor style
  power_monitor_variant?: PowerMonitorVariant;
  // Per-room button styling
  buttonShape?: ButtonShape;
  buttonVariant?: ButtonVariant;
  buttonSize?: ButtonSize;
  /** Tile block order/visibility for this room. Blocks had no room layer at all
   *  until the families were made uniform. */
  tile_layout?: TileLayout;
  /** Tile size for this room (Container family: room → view → card). */
  tile_size?: TileSize;
  /** Sensor chip keys (or entity ids) for tiles in this area. undefined =
   *  inherit global `sensors`. */
  sensors?: string[];
  /** Summary chip keys shown in this area's HEADER row (power/energy/temperature/
   *  humidity/co2/illuminance). Independent of `sensors` (which drives the tiles).
   *  undefined = inherit; an explicit (possibly empty) list is authoritative. */
  header_chips?: string[];
  /** Per-area override for tile sparkline graphs. undefined = inherit global. */
  show_graphs?: boolean;
  /** Per-element visibility override for tiles in this area. Element id → visible.
   *  Omitted ids inherit style preset → the element's STYLE_ELEMENTS default
   *  (visible unless the entry declares `def: false` — opt-in placements like
   *  header_chips). */
  elements?: Record<string, boolean>;
  /** Per-room energy window override (total/today/week/month). */
  energy_period?: EnergyPeriod;
}

/**
 * Purpose-driven tile layout styles.
 * Legacy generic names (hero/ring/hbar/spark/list/command) are silently
 * remapped at render time — no existing YAML breaks.
 */
export type TileStyle =
  | 'default'          // original adaptive block-grid tile
  | 'power-monitor'    // relay/plug/energy — power number, gauge, graph or table
  | 'light-control'    // dimmer/rgb — colour wheel + brightness sliders
  | 'climate-control'  // TRV/wall_display — thermostat dial front-and-centre
  | 'cover-control'    // blind/shutter — shutter graphic + open/stop/close
  | 'sensor-card'      // sensor — big primary value + sparkline + trend badge
  | 'scene-button'     // input/generic — large tappable icon button
  | 'input-control'    // i3/i4/UNI — keypad of channel buttons + status rows
  // Legacy aliases (remapped, not shown in picker)
  | 'hero' | 'ring' | 'hbar' | 'spark' | 'list' | 'command'
  // User-defined saved styles — `custom:<key>`, resolved to a base at render time
  | `custom:${string}`;

/** Sub-variants for the power-monitor style */
export type PowerMonitorVariant =
  | 'big-number'  // dominant watt reading + area-fill sparkline  (was: hero)
  | 'gauge'       // stacked multi-ring arcs with arrow needles    (was: ring)
  | 'graph'       // tall sparkline dominates                      (was: spark)
  | 'compact'     // horizontal split: number left, stats right    (was: hbar)
  | 'table';      // all sensor rows + mini sparkline footer       (was: list)

/** Animation preset for entity state icons */
export type EntityAnimationType =
  | 'none'
  | 'flame'      // flickering orange fire
  | 'snowflake'  // spinning blue snowflake
  | 'fan'        // spinning fan blades
  | 'pulse'      // expanding ring pulse
  | 'wave'       // scrolling energy waveform
  | 'sun'        // rotating yellow sun
  | 'lightning'  // pulsing lightning bolt
  | 'heart'      // beating heart
  | 'bulb'       // glowing lightbulb
  | 'leaf'       // swaying green leaf
  | 'moon'       // glowing crescent moon
  | 'water'      // dripping water drop
  | 'lock'       // glowing lock
  // — Flame variants
  | 'flame2'     // double flame — two overlapping flames
  | 'flame3'     // campfire — log base with rising flame
  // — Snowflake variants
  | 'snowflake2' // 6-arm classic with tick marks
  | 'snowflake3' // drifting — translates up/down while spinning
  // — Fan variants
  | 'fan2'       // 4-blade propeller
  | 'fan3'       // vortex — curved arc blades
  // — Lightning variants
  | 'lightning2' // double bolt
  | 'lightning3' // arc/spark — curved arc that flashes
  // — Bulb variants
  | 'bulb2'      // Edison vintage — filament coil, warm amber glow
  | 'bulb3'      // LED — hexagonal chip, cool blue-white
  // — Water variants
  | 'water2'     // waves — scrolling sine wave lines
  | 'water3'     // ripple — expanding concentric circles
  // — Sun variants
  | 'sun2'       // sunrise — half-disc on horizon with upward rays
  | 'sun3'       // starburst — 12 alternating rays, faster spin
  // — Moon variants
  | 'moon2'      // full moon — circle with pulsing glow
  | 'moon3'      // crescent + twinkling stars
  // Wind
  | 'wind'       // flowing sine-wave lines scrolling right
  | 'wind2'      // staggered chevron gusts
  | 'wind3'      // spiral arc with glow
  // Bell / Alarm
  | 'bell'       // classic bell shaking
  | 'bell2'      // bell + radiating ring arcs
  | 'bell3'      // triangle alarm with glow flash
  // Thermometer
  | 'thermometer'    // tube + bulb + pulsing mercury
  | 'thermometer2'   // thermometer + up-arrow (hot)
  | 'thermometer3'   // thermometer + up/down arrows (hot/cold)
  // Battery
  | 'battery'    // 75% filled battery with glow
  | 'battery2'   // battery + charging bolt flash
  | 'battery3'   // low battery blinking
  // Star
  | 'star'       // 5-point star with pulse
  | 'star2'      // 4-point sparkle spinning
  | 'star3'      // shooting star
  // Screens (Wall Display)
  | 'display'    // screen whose backlight flickers
  | 'display2'   // screen with a scanline sweeping down
  | 'display3'   // screen waking: dot blooms into a panel
  // Appliances
  | 'oven'       // oven door with heat shimmer
  | 'washer'     // front-loader drum spinning
  | 'washer2'    // drum tumbling back and forth
  | 'dishwasher' // rack with a spinning spray arm
  // Heating and water
  | 'floorheat'  // floor slab with heat rising
  | 'radiator'   // radiator fins with heat rising
  | 'valve'      // handwheel turning on a pipe
  // Safety
  | 'smoke'      // smoke detector: green blink at rest, red fast blink when alarming
  | 'camera'     // camera with a blinking REC dot
  // Lights and strips
  | 'strip'      // LED strip with a chasing light
  | 'strip2'     // LED strip cycling through the rainbow
  | 'plug'       // plug with a spark
  // Doors and rooms
  | 'garage'     // garage door rolling up and down
  | 'ble'        // Bluetooth mark with a pulsing ring
  | 'router'     // router with antennas and blinking activity LEDs
  | 'pc'         // desktop: tower with a breathing power LED, monitor with activity bars
  // Pulse variants
  | 'pulse2'     // double concentric rings
  | 'pulse3'     // ECG flatline spike
  // Wave variants
  | 'wave2'      // equalizer bars
  | 'wave3'      // sound-wave concentric arcs
  | 'wave4'      // wifi/signal arcs
  // Heart variant
  | 'heart2'     // outline/hollow heart
  // Leaf variant
  | 'leaf2'      // sprout — stem + two leaves
  // Lock variant
  | 'lock2';     // open padlock

/** Per-device visual overrides */
export interface DeviceStyle {
  /** Colour palette for this device's tile — the most specific palette layer.
   *  Tile scope only: the six keys describing the card's own surfaces
   *  (`card_bg`, the four `header_*`, `area_header_color`) are outside any tile,
   *  so 13 of the 19 apply. `color` below still overrides the accent on top.
   *  Presets and 'ha'; 'custom' is ignored, as at every layer below the card. */
  theme?: ThemePreset;
  color?: string;             // accent colour override
  /** Per-tile background photo (data: URL or /local/… path). Overrides the global tile image. */
  bg_image?: string;
  bg_image_size?: 'cover' | 'contain' | 'stretch';
  /** Per-device energy window override (total/today/week/month). */
  energy_period?: EnergyPeriod;
  /** Point the energy value at a specific entity (e.g. a Utility Meter) instead
   *  of the device's auto-detected `_energy` sensors. Replaces them everywhere —
   *  tile chip, room total and header chip — so the override never renders
   *  alongside the raw sensors it stands in for. */
  energy_entity?: string;
  /** Sensor entities that live on another device, shown on this tile as if it
   *  reported them — a BLU H&T's temperature on a Wall Display XL, which has no
   *  temperature sensor of its own. Merged into the device's entity list at
   *  discovery (`attachExtraSensors`), so chips, graphs, gauge rings, the sensor
   *  card and the detail sheet all see them; the lender still shows them too. */
  extra_sensors?: string[];
  /** This device's own station list for the media block; unset = the card-wide
   *  `radio_stations`. */
  radio_stations?: RadioStation[];
  /** Ask before switching this device OFF — for a load where a mis-tap is
   *  expensive: a freezer, a server, the router, the heating. Turning ON is
   *  never confirmed, so the guard costs nothing in the safe direction.
   *
   *  Device-only, with no ladder above it: it describes one piece of hardware,
   *  not a look. Two plugs of the same profile in the same room can disagree
   *  about it, which is the whole point — a type or room layer would arm every
   *  sibling and train people to tap through the prompt.
   *
   *  Applies wherever the card switches this device off — every tile style, the
   *  per-channel relay rows, and the detail sheet — because they all go through
   *  one call. It cannot cover a native HA control drawn by `delegate_controls`. */
  confirm_off?: boolean;
  tile_layout?: TileLayout; // per-device block order/visibility
  /** Override the auto-detected device profile (categorisation). undefined = auto. */
  profile?: DeviceProfile;
  /** Per-device tile style — overrides area tile_style */
  tile_style?: TileStyle;
  /** Tile design for this device, by id into `designs`, or a list tried in order;
   *  `'none'` stops the lookup. The most specific rung of the Tile family. */
  design?: string | string[];
  /** Sub-variant for power-monitor style */
  power_monitor_variant?: PowerMonitorVariant;
  /** Custom icon shown in the tile header when entity is ON */
  tile_icon?: EntityAnimationType;
  /** Custom icon shown in the tile header when entity is OFF (falls back to tile_icon if unset) */
  tile_icon_off?: EntityAnimationType;
  /** Speed multiplier for the custom tile icon (default 1) */
  tile_icon_speed?: number;
  /** Size multiplier for the custom tile icon (default 1 = 18 px in the tile
   *  header, 48 px on the scene button). */
  tile_icon_size?: number;
  /** Per-entity state animations, keyed by entity_id. `speed` and `size` are
   *  multipliers on the defaults (1). */
  entity_animations?: Record<string, { on?: EntityAnimationType; off?: EntityAnimationType; speed?: number; size?: number }>;
  /** Sensor chip keys (or entity ids) for this device. undefined = inherit
   *  area/global `sensors`. */
  sensors?: string[];
  /** Per-device override for tile sparkline graphs. undefined = inherit area/global. */
  show_graphs?: boolean;
  /** Per-element visibility override for this device's tile style. Element id →
   *  visible. Omitted ids inherit type → area → view → style preset → the
   *  element's STYLE_ELEMENTS default (visible unless the entry declares
   *  `def: false` — opt-in placements like header_chips). */
  elements?: Record<string, boolean>;
  /** What tapping an input channel row runs, keyed by the channel's entity_id
   *  (what the editor writes) or its channel number. Input-only hardware — Shelly
   *  i3/i4, UNI — has no output, so nothing in HA can make it emit a press; the
   *  row runs the action you assign instead, mirroring what the physical button
   *  is wired to do. Unmapped channels stay read-only status rows. */
  input_actions?: Record<string, InputActionConfig>;
}

/** A stream the media block can start with `media_player.play_media`. The
 *  Shelly integration exposes no station list for a Wall Display (its browse
 *  tree's "Radio stations" folder is empty), so the card keeps its own. */
/** How an embedded Lovelace card is painted: Home Assistant's theme, or this
 *  card's palette. See `extra_card_style`. */
export type ExtraCardStyle = 'ha' | 'match';

/** Where a room's embedded cards sit: above the tiles, or among them. */
export type AreaCardPlacement = 'above' | 'grid';

export interface RadioStation {
  name: string;
  /** Stream URL, e.g. https://…/fm957.mp3 — anything the player accepts. */
  url: string;
}

/** An action bound to one input channel. `perform-action` covers scripts and
 *  scenes too — they are just `script.x` / `scene.turn_on` service calls.
 *
 *  `press` replays the physical press instead of copying its wiring: it fires
 *  the `shelly.click` event the integration fires for a real push, so every
 *  automation with a Shelly button device trigger runs unchanged (tap =
 *  single push, hold = long push, double tap = double push). Automations that
 *  trigger on the `event.*` entity itself do not see it — that entity is fed
 *  by the device, not the bus — and firing events needs an admin login. */
export interface InputActionConfig {
  action: 'press' | 'perform-action' | 'toggle' | 'more-info' | 'none';
  /** `press`: the button number as the automation editor counts it ("Button 1"
   *  = 1). Worked out from the entity registry by default; set it only when a
   *  hand-renamed input on an unusual model resolves to the wrong button. */
  channel?: number;
  /** `perform-action`: the service to call, e.g. 'script.hall_lights' or
   *  'light.turn_on'. A bare `script.foo` is called as-is (no `.turn_on`). */
  perform_action?: string;
  /** Target entity: what to toggle / show, or the service call's target. A list
   *  drives several entities from one channel (e.g. two WLED segments on one
   *  physical button); `dim` seeds its ramp from the first one's brightness. */
  entity?: string | string[];
  /** Extra service data merged into the call. */
  data?: Record<string, unknown>;
  /** Row button label. Defaults to the script/scene's friendly name, then the
   *  service or entity id. */
  label?: string;
  /** Press-and-hold behaviour, mirroring a wall switch's long press. */
  hold_action?: InputHoldConfig;
  /** Double-tap behaviour, mirroring a wall switch's double push (Shelly's own
   *  dimmer script uses double = on at 100%). Configuring this delays the single
   *  tap by ~250ms so the card can tell the two apart; channels without one keep
   *  firing instantly. `dim` is hold-only and the type says so — it used to be
   *  accepted here and then silently did nothing. */
  double_tap_action?: InputDoubleTapConfig;
  /** Optional second chip on the row: a dropdown of a `select` entity's options.
   *  A row only has tap and hold, so anything a third gesture used to do at the
   *  wall — cycling WLED presets, say — needs its own control. */
  select_chip?: InputSelectChipConfig;
}

/** Dropdown chip on an input row, listing a `select` entity's options. Picking
 *  one calls `select.select_option`. */
export interface InputSelectChipConfig {
  entity: string;
  /** Chip label prefix, shown as "<label>: <current option>". Default: the
   *  select entity's own name with its device name stripped — a WLED preset
   *  chip reads "Preset: Boot master on". Set to '' to show the option alone. */
  label?: string;
}

/** What a secondary gesture (hold, double tap) on an input row does. `dim` ramps
 *  the target light while held and alternates direction between holds — hold to
 *  brighten, release, hold again to darken, which is how a Shelly-linked dimmer
 *  behaves at the wall — and so only applies to `hold_action`. */
export interface InputGestureConfig {
  /** `press` replays the matching physical gesture — a long push on hold, a
   *  double push on double tap — through the same `shelly.click` event. */
  action: 'dim' | 'press' | 'perform-action' | 'toggle' | 'more-info' | 'none';
  /** Light to dim, or the action's target. Defaults to the tap action's entity. */
  entity?: string | string[];
  perform_action?: string;
  data?: Record<string, unknown>;
  /** Brightness step per tick, in % of full. Default 5. */
  step?: number;
  /** Milliseconds between steps. Default 200. */
  interval?: number;
}

/** Hold behaviour — the same shape as any other secondary gesture. */
export type InputHoldConfig = InputGestureConfig;

/** A double tap has no ramp to run, so it cannot `dim`. Spelling that in the
 *  type keeps a hand-written `double_tap_action: { action: dim }` from
 *  type-checking, delaying the single tap by 250 ms and then doing nothing. */
export type InputDoubleTapConfig =
  Omit<InputGestureConfig, 'action'> & { action: Exclude<InputGestureConfig['action'], 'dim'> };

/** The subset of DeviceStyle the per-type ("all relays") layer actually resolves.
 *  It used to be typed as the whole of DeviceStyle, which let the editor and YAML
 *  accept a dozen keys — bg_image, energy_period, energy_entity, tile_icon,
 *  entity_animations, input_actions — that no cascade ever reads at profile level.
 *  Widening this means teaching the matching resolver to look here too. */
/** Per-device-type overrides — the whole Tile family, so the type layer can say
 *  anything a device can. It used to be a narrower Pick, which is why widening it
 *  meant teaching the resolvers first; they now all carry the type layer. */
export type ProfileStyle = Pick<DeviceStyle,
  'theme' | 'color' | 'tile_style' | 'power_monitor_variant' | 'tile_layout'
  | 'sensors' | 'show_graphs' | 'elements' | 'energy_period' | 'design'>;

/** A user-defined, savable tile style. Renders as `base` with the saved config
 *  applied; assigned via `tile_style: 'custom:<key>'`. */
export interface CustomStyleDef {
  /** Display name in the style picker (defaults to the key). */
  label?: string;
  /** Which built-in tile style it renders as. */
  base: TileStyle;
  variant?: PowerMonitorVariant;
  /** Element visibility for the base style. */
  elements?: Record<string, boolean>;
  /** Default sensor chips. */
  sensors?: string[];
  /** Block order (base = 'default'). */
  tile_layout?: TileLayout;
}

/** A per-tile-style default preset. Applies to every tile rendered in that style,
 *  below device/area overrides and above the per-profile built-in defaults. */
export interface StylePreset {
  /** Default power-monitor variant for power-monitor style. */
  variant?: PowerMonitorVariant;
  /** Default sensor chips (keys or entity ids) for tiles of this style.
   *  undefined = inherit global. */
  sensors?: string[];
  /** Default block order/visibility for the 'default' (block) style. */
  tile_layout?: TileLayout;
  /** Per-element visibility for this style. Element id → visible (omit = visible). */
  elements?: Record<string, boolean>;
}

/** Per-view filter — all fields AND-ed; within a list values OR-ed. */
export interface ViewFilter {
  profiles?: DeviceProfile[];
  /** Device matches if ANY of its entities has a domain in this list. */
  domains?: string[];
  /** Integration (platform) whitelist, case-insensitive — `shelly`, `hue`,
   *  `mqtt`. The axis a mixed fleet is most naturally cut on, and the one the
   *  view filter was missing: everything else here describes what a device *is*
   *  rather than where it came from. */
  integrations?: string[];
  /** Case-insensitive area name whitelist. */
  areas?: string[];
  /**
   * device_id whitelist. **Legacy — no longer editable, and stripped by
   * `migrateConfig`.**
   *
   * It read as "add these devices to the view" and behaved as an intersection
   * with every other gate, so a view listing every room plus two devices in no
   * room matched nothing at all: areas removed them, then this kept only them.
   * Still honoured when present so hand-written YAML does not change meaning
   * mid-session, but the editor now builds a view from the pills and subtracts
   * with `exclude_devices`.
   */
  devices?: string[];
  /** device_id blacklist (applied after all include gates). */
  exclude_devices?: string[];
  /** RegExp source tested against every entity_id; device matches if any hit. */
  entity_id_pattern?: string;
}

/** A single named dashboard view. */
export interface ViewConfig {
  /** Stable identifier; used for tab highlighting and localStorage persistence. */
  id: string;
  /** Tab label. */
  name: string;
  /** Tab icon — mdi:* passed to <ha-icon>, otherwise treated as EntityAnimationType. */
  icon?: string;

  /** Show the Favourites section in this view. Default: false. */
  show_favourites?: boolean;
  /** Show the Special tiles section (`special_tiles`) in this view, as
   *  `show_favourites` does Favourites. Default: false. */
  show_special?: boolean;
  /** Group devices by room (area) inside this view. Default: true. */
  show_rooms?: boolean;
  /** What the view draws. `grid` (the default) is the tiles. `glance` is for a
   *  screen read from across a room — a wall panel: one large number (the Needs
   *  attention count, amber when non-zero, teal when clear) over a chip per room
   *  with its lights on / total. No tiles, graphs, card header or detail sheet;
   *  the view's `filter` still decides which devices are counted, and view tabs
   *  stay so the full view is one tap away. View-only: a layout describes one
   *  screen's job, so there is no card-wide form of it. */
  layout?: 'grid' | 'glance';

  /** Filter pipeline; omitting = show all devices (subject to global hidden_devices/areas). */
  filter?: ViewFilter;

  // Layout / style overrides — applied between area_styles and defaults.
  /** Colour palette while this view is showing, overriding the card's `theme`.
   *  A view re-bases the whole palette: it outranks the card-level `style`
   *  overrides on all 19 palette keys (a view is the more specific layer), while
   *  leaving every non-palette key in `style` — radius, gap, fonts, sizes, header
   *  geometry — untouched. That mirrors what applying a theme in the editor does.
   *  Unlike a room theme this one reaches the card header too, since the header
   *  belongs to the view being shown. Presets only; 'custom' is ignored. */
  theme?: ThemePreset;
  tile_style?: TileStyle;
  /** Tile design for this view's tiles, by id into `designs`, or a list tried in
   *  order; `'none'` stops the lookup before the card. Tile family: device → type →
   *  room → view → card. */
  design?: string | string[];
  power_monitor_variant?: PowerMonitorVariant;
  columns?: number;
  tile_size?: TileSize;
  sort_by?: SortBy;
  /** Element visibility for tiles in this view. A view can switch tile style, so
   *  it needs to be able to adjust that style's parts too. */
  elements?: Record<string, boolean>;
  /** Energy window for this view (total / today / week / month). */
  energy_period?: EnergyPeriod;
  /** Embedded Lovelace cards shown across the top / bottom while THIS view is
   *  active. Card chrome, so the ladder is view → card: a view's list REPLACES
   *  the card-wide `header_cards` / `footer_cards` rather than adding to it,
   *  the same rule as every other setting here. That makes `[]` a real value —
   *  "no header cards on this view" — which appending could not express.
   *  Unset falls through to the card-wide list, so a config written before
   *  views could carry these behaves exactly as it did. */
  header_cards?: LovelaceCardConfig[];
  footer_cards?: LovelaceCardConfig[];
  /** How this view's embedded cards are painted. Card chrome, view → card. */
  extra_card_style?: ExtraCardStyle;
  /** Where this view's room cards sit. Card chrome, view → card. */
  area_card_placement?: AreaCardPlacement;
  /** Tile block order/visibility while this view is showing. */
  tile_layout?: TileLayout;
  /** Sensor chips for this view. An explicit (possibly empty) list is
   *  authoritative, like every other layer of `sensors`. */
  sensors?: string[];
  /** Tile sparklines for this view. */
  show_graphs?: boolean;
  /** Gap between tiles in this view (Container family). */
  tile_gap?: number;
  /** Card-chrome overrides while this view is showing — header, card surface and
   *  typography. The Card-chrome family is view → card, so this is the only layer
   *  below the card that carries them; a room does not contain the card's header.
   *  Applied over the palette the view's `theme` re-bases, so a view can take a
   *  theme and still bend one header colour. */
  style?: Pick<NonNullable<HADeviceDashboardConfig['style']>,
    'card_bg' | 'card_radius' | 'font_family' | 'text_size_scale'
    | 'header_bg' | 'header_bg2' | 'header_text_color' | 'header_orb_color'
    | 'header_icon' | 'header_title_size' | 'header_radius' | 'header_padding'
    | 'header_border_color' | 'header_border_width'
    | 'header_stat_online' | 'header_stat_power' | 'header_stat_offline'>;
}

/** Full card config */
export interface HADeviceDashboardConfig extends LovelaceCardConfig {
  type: string;

  // ── Views (optional multi-dashboard) ──────────────────────────
  /** Ordered list of named views. If absent, the card renders the single default view. */
  views?: ViewConfig[];
  /** id of the view selected on first load. Falls back to the first view. */
  default_view?: string;

  // ── Device discovery ──────────────────────────────────────────
  /** Discovery breadth. 'shelly' (default/undefined) discovers only Shelly +
   *  BTHome devices — identical to the card's original behaviour. 'universal'
   *  discovers every HA device; Shelly devices still get full-fidelity Shelly
   *  detection (see the ProfileProvider registry in helpers.ts). */
  mode?: 'shelly' | 'universal';
  /** Universal-mode scope, taming the "every entity in HA" firehose. Ignored in
   *  shelly mode.
   *  - 'devices' (default): actuators + devices with a recognised sensor
   *    (temperature/power/motion/…). Drops routers, PCs, browsers, pure-diagnostic
   *    integrations.
   *  - 'controllable': only devices with a controllable entity.
   *  - 'all': every discovered device (the raw firehose). */
  universal_scope?: 'all' | 'devices' | 'controllable';
  /** Universal-mode force-include platforms — re-add integrations that are in the
   *  built-in or user deny-list (e.g. ['mobile_app'] to show phones again). */
  include_integrations?: string[];
  /** Universal-mode platform deny-list, ADDED to the built-in defaults
   *  (mobile_app / browser_mod / routers / systemmonitor / …). */
  exclude_integrations?: string[];
  /** Universal-mode entity-domain allow-list. When set, only these domains. */
  include_domains?: string[];
  /** Universal-mode entity-domain deny-list (e.g. ['update','device_tracker']). */
  exclude_domains?: string[];
  /** Render native HA controls for long-tail domains (lock/media/fan/vacuum/…) via
   *  the `delegated_controls` block. Off by default because each embeds a native
   *  tile element — real render cost on large media fleets. */
  delegate_controls?: boolean;
  /** How a dimmable tile is dimmed on a narrow tile. Off (default): a small
   *  upright brightness slider, usable only while the light is on. On: the slider
   *  is hidden and you press-and-hold the tile, then drag up/down instead — this
   *  also turns the light on if it was off. One or the other, never both — a
   *  slider too small to hit is what the hold gesture exists to replace. */
  dimmer_hold?: boolean;

  // ── Extra Lovelace cards (embed the user's own cards) ─────────
  /** Any Lovelace cards to render across the top of the dashboard, above the
   *  device grid (built-in or custom cards). */
  header_cards?: LovelaceCardConfig[];
  /** Any Lovelace cards to render across the bottom, below the device grid. */
  footer_cards?: LovelaceCardConfig[];
  /** Lovelace cards to render inside a specific room's section, above its device
   *  tiles. Keyed by area name — the "mixed in among the tiles" placement. */
  area_cards?: Record<string, LovelaceCardConfig[]>;
  /**
   * How embedded cards (`header_cards` / `footer_cards` / `area_cards`) are
   * painted.
   *
   * - `'ha'` (default) — Home Assistant's own theme, exactly as the same card
   *   would look on a normal dashboard. Unchanged behaviour.
   * - `'match'` — this card's palette: tile background, border, radius, text and
   *   accent, so an embedded card sits *in* the dashboard rather than on top of
   *   it. Nothing is restyled by hand; the card's palette is mapped onto the
   *   Home Assistant theme variables every Lovelace card already reads, and
   *   custom properties inherit through shadow roots, so it reaches custom cards
   *   too. A card that hard-codes its own colours still wins — as it should.
   */
  extra_card_style?: ExtraCardStyle;
  /**
   * Where a room's `area_cards` sit.
   *
   * - `'above'` (default) — a full-width strip above the room's tiles.
   * - `'grid'` — inside the device grid, each card taking a tile's place, so a
   *   camera or a weather card reads as one more thing in the room rather than
   *   a banner over it.
   *
   * In the grid a card's `grid_options.columns` counts TILES, not twelfths, and
   * `'full'` spans the row — the strip is twelve columns wide, while a room grid
   * is however many columns that room has.
   */
  area_card_placement?: AreaCardPlacement;
  /** Area filter. undefined = all; [] = none; ['Kitchen'] = specific */
  areas?: string[];
  /**
   * Card-wide device whitelist — the include that `hidden_devices` is the
   * exclude of. undefined = every discovered device; a list = only those.
   *
   * This is what makes a one-device card possible without inventing a view for
   * it: a `devices` whitelist existed only on a view filter, so showing a single
   * device meant creating a view whose only job was to name it.
   *
   * Applied before `hidden_devices`, so a device named in both stays hidden — an
   * exclusion is not something an inclusion should be able to override.
   */
  devices?: string[];
  /** Device IDs to hide */
  hidden_devices?: string[];
  /** Device IDs pinned to the Favourites section at the top of the card */
  favorites?: string[];
  /** Entity IDs to hide from the All Entities list in expanded view */
  hidden_entities?: string[];
  /**
   * Group devices under room headings. Default: true.
   *
   * The card-level twin of `views[i].show_rooms`, which is what the Views tab
   * edits. Without this the only way to drop the headings was to invent a view
   * whose single purpose was to hold the setting — the same ceremony `devices`
   * was added to remove, so a one-device card still ended up needing a view.
   * An active view still wins, so an existing per-view choice is untouched.
   */
  show_rooms?: boolean;
  /** Show devices whose all entities are unavailable/unknown. Default: true */
  show_offline?: boolean;
  /** Card title shown in header. Default: 'Shelly' */
  title?: string;

  // ── Layout ────────────────────────────────────────────────────
  columns?: number;                    // default: 3
  tile_size?: TileSize;                // default: 'md'
  sort_by?: SortBy;                    // default: 'name'
  /** Global default tile style — lowest-priority in the cascade
   *  (device → area → view → this). Omit = 'default' (adaptive blocks). */
  tile_style?: TileStyle;
  /** Card-wide tile design, by id into `designs`, or a list tried in order — the
   *  floor of the Tile family (device → type → room → view → card).
   *
   *  Every rung may hold one id or a list. A tile tries the ids device first, then
   *  type, room, view and card, each list in its own order, and draws the first
   *  design that fits it: an id not in `designs`, or a design whose `applies_to`
   *  leaves the device's type out or that binds nothing on it, is skipped and the
   *  lookup goes on. `'none'` stops it — ids before it at the same rung are still
   *  tried, nothing after it. Nothing left draws the normal tile. A design with
   *  errors draws the error tile when it is reached and might apply. */
  design?: string | string[];
  /** When true, tiles with no explicit style fall to a per-profile default style
   *  (relay→power-monitor, dimmer→light-control, sensor→sensor-card, …) instead
   *  of the adaptive 'default'. Off by default. */
  smart_tile_styles?: boolean;
  /** Global default power-monitor variant, used when tile_style resolves to
   *  power-monitor and no closer scope sets one. */
  power_monitor_variant?: PowerMonitorVariant;
  /** Stations the media block offers on every media player that can play a
   *  stream (`play_media`): a dropdown next to what is playing. A device can
   *  carry its own list in `device_styles[id].radio_stations`. */
  radio_stations?: RadioStation[];
  /** Master switch for tile sparkline graphs (the graph_sensors-driven graph
   *  section). undefined = off — tiles are lean by default and graphs are opt-in.
   *  Overridable per view, type, area and device. `graph_sensors` stays the
   *  "which sensors to plot" palette; this is "whether to show them" on tiles:
   *  the block tile's graph block, the rows under the power-monitor variants,
   *  and the `graphs` element on light / climate / cover. The sensor card and
   *  the detail sheet ignore it — history is their purpose — and the power
   *  variants' own inline power spark is the `graph` element's business. */
  show_graphs?: boolean;
  /** Ordered list of tile blocks. Omit a block to hide it. */
  tile_layout?: TileLayout;
  tile_opacity?: number;               // 0-100, default 100 — tile background only
  card_opacity?: number;               // 0-100, default 100 — card background only
  header_opacity?: number;             // 0-100, default 100 — header background only
  /** The card header as a whole. false removes the element; turning off the
   *  title and the stats individually left an empty 32px bar with nowhere to go,
   *  which is the wrong answer for a card showing one device. Default true. */
  show_header?: boolean;
  header_show_title?: boolean;         // default true
  header_show_stats?: boolean;         // default true
  header_show_cloud?: boolean;         // default false (card tests === true)
  header_show_orbs?: boolean;          // default: follows `effects`
  /** Ambient visual effects: header orbs, pulse/glow animations, backdrop blur, hover shadows. Default: false */
  effects?: boolean;
  /** The collapse/expand-all-rooms button, in a small toolbar row directly above
   *  the first room. Default true, but it only renders where it would do
   *  something: rooms grouped, and at least one room shown — a flat grid or a
   *  Favourites-only view never shows it. Not a `header_*` option: it lives with
   *  the rooms it controls, not in the card header. */
  show_collapse_all?: boolean;         // default true
  /** Which stat chips the header shows, in order. Keys from HEADER_CHIP_DEFS
   *  (online, offline, power, energy, temperature, humidity, illuminance, rssi, alerts, updates).
   *  undefined = default set (online, offline, power, alerts). Every chip is clickable and
   *  opens a high-to-low device list for its metric. */
  header_chips?: string[];
  /** Global default for which summary chips each ROOM header shows (keys from
   *  AREA_CHIP_DEFS: power, energy, voltage, current, temperature, humidity,
   *  battery, rssi…). undefined = the built-in DEFAULT_AREA_HEADER_CHIPS. A
   *  per-room `area_styles[room].header_chips` overrides this. Distinct from
   *  `header_chips`, which is the card's own top (fleet-summary) header. */
  area_header_chips?: string[];
  card_bg_image?: string;
  card_bg_image_size?: 'cover' | 'contain' | 'stretch';
  show_power_bar?: boolean;            // default: false
  power_bar_max?: number;              // W at 100%, default 2000
  show_entity_list?: boolean;          // expanded: All Entities section, default true

  // ── Style ─────────────────────────────────────────────────────
  /** Named palette used as the BASE for `style` — every colour `style` doesn't
   *  set comes from the preset, so hand-written YAML can say `theme: nordic_warm`
   *  instead of listing 20 colours. 'custom' means "the colours in `style` are the
   *  theme" and applies no base. The GUI editor writes the full palette into
   *  `style` (and records the name here), which shadows the base entirely. */
  theme?: ThemePreset;
  style?: {
    accent_color?: string;
    tile_radius?: number;
    tile_gap?: number;
    font_family?: string;
    text_size_scale?: number;
    button_shape?: ButtonShape;
    button_variant?: ButtonVariant;
    button_size?: ButtonSize;
    card_bg?: string;
    header_bg?: string;
    header_bg2?: string;
    header_text_color?: string;
    header_orb_color?: string;
    header_icon?: string;            // emoji/text before title, default '⚡'
    header_title_size?: number;      // em, default 1.1
    header_radius?: number;          // px corner radius, default 0
    header_padding?: number;         // px vertical padding, default 16
    header_border_color?: string;    // bottom separator color
    header_border_width?: number;    // px, default 0
    header_stat_online?: string;     // online chip color override
    header_stat_power?: string;      // power chip color override
    header_stat_offline?: string;    // offline chip color override
    tile_bg?: string;
    tile_bg_image?: string;
    tile_bg_image_size?: 'cover' | 'contain' | 'stretch';
    tile_border?: string;
    tile_border_width?: number;      // px, default 1
    tile_box_shadow?: BoxShadow;     // tile always-on shadow preset
    tile_hover_bg?: string;          // tile hover background
    tile_hover_shadow?: string;      // tile hover shadow color
    tile_sensor_bg?: string;         // sensor chip background
    tile_exp_bg?: string;            // expanded panel background
    card_radius?: number;            // px, outer card corner radius
    text_primary?: string;
    text_secondary?: string;         // secondary/meta text color
    text_muted?: string;             // muted text color
    offline_color?: string;          // offline status dot color
    online_color?: string;
    power_color?: string;
    area_header_color?: string;      // global room header label color
  };
  /** Per-area style overrides */
  area_styles?: Record<string, AreaStyle>;
  /** HA label ids that mark a device as driving a light. A relay or plug carrying
   *  one is counted by the Lights header chip, which otherwise only knows about
   *  `light` entities — HA has no idea a switch is wired to a lamp. */
  light_labels?: string[];
  /** Individual entities to count as lights, for anything a label does not cover. */
  light_entities?: string[];

  /** Show the "Needs attention" summary above the rooms — offline devices,
   *  firing alerts, flat batteries, pending updates. It renders only when
   *  something qualifies, so it is invisible on a healthy fleet. Default on. */
  show_attention?: boolean;
  /** Battery percentage at or below which a device is flagged. Default 20. */
  attention_battery?: number;
  /**
   * Integrations whose devices are listed but not counted in Needs attention.
   *
   * Universal mode surfaces things that are technically true and practically
   * noise: a Music Assistant speaker that is not currently reachable, a HACS
   * repository with an update. On one 176-device instance those two accounted
   * for 33 of 53 rows, burying the three Shellys that were genuinely offline.
   *
   * Muted integrations still appear, collapsed and with their counts, at the
   * foot of the list — hiding them outright would hide the way back. Empty or
   * unset counts everything.
   */
  attention_muted_integrations?: string[];
  /** Count beta firmware as an available update. Off by default: a Shelly offers
   *  a beta almost permanently, which drowns the real updates. */
  include_beta_updates?: boolean;
  /** Show the firmware spread inside that summary. Default on, and only visible
   *  when the fleet is running more than one version. */
  show_firmware_summary?: boolean;

  /** Per-device overrides, keyed by device_id */
  device_styles?: Record<string, DeviceStyle>;
  /** Tile designs, keyed by name: a tree of nodes bound to roles. Checked by
   *  `validateDesign` (src/designer/validate.ts). */
  designs?: Record<string, TileDesign>;
  /** Free tiles, in draw order: each names a design marked `free: true`. Drawn
   *  in their own section, after Favourites and before the rooms, titled
   *  `special_tiles_title` (default "Special tiles", translated). An id that is
   *  missing, or names a design that is not free, draws nothing (the editor's
   *  Conflicts lists it); an invalid free design draws its error tile. The same
   *  id may be listed twice. Shown with no views, and in a view only when its
   *  `show_special` is true; never in a glance view. A free tile is in no device
   *  list, count or filter. */
  special_tiles?: Array<{ design: string }>;
  /** The Special tiles section's heading. Default: "Special tiles" in the
   *  dashboard's language. */
  special_tiles_title?: string;
  /** Per-device-TYPE overrides, keyed by profile (relay/dimmer/climate/…). Applies
   *  to every device of that type — "all relays". Sits one rung below device_styles
   *  in the cascade (device → type → area → style preset → global → profile default). */
  profile_styles?: Partial<Record<DeviceProfile, ProfileStyle>>;
  /** Per-tile-style presets: default chips / blocks / variant / element visibility
   *  for every tile rendered in a given style. Overridable per device/area. */
  style_presets?: Partial<Record<TileStyle, StylePreset>>;
  /** User-defined saved tile styles, keyed by slug. Assigned via
   *  `tile_style: 'custom:<key>'`; renders as `base` with the saved config. */
  custom_styles?: Record<string, CustomStyleDef>;

  /** What the Energy value shows: cumulative lifetime total (default) or the
   *  consumption over the current day/week/month, computed from recorder
   *  statistics bucketed in HA's timezone. Applies to every energy chip — tiles,
   *  room headers, the card header and the detail sheet — and is overridable per
   *  room/device. Any chip whose statistics call fails degrades to the lifetime
   *  total under the plain "Energy" label rather than reporting a wrong period. */
  energy_period?: EnergyPeriod;

  // ── Graphs ────────────────────────────────────────────────────
  /**
   * Which sensors to graph. Empty = no graphs.
   *
   * device_class keys or entity ids, same mixed list as `sensors` — an entity
   * id is the only way to plot a reading with no device_class. A named entity
   * only graphs on the device that owns it, and named lines are drawn first,
   * in the order given.
   */
  graph_sensors?: string[];
  graph_hours?: number;                // history window in hours, default 24
  graph_style?: GraphStyle;
  /** Global fallback line colour */
  graph_line_color?: string;
  /** Per-sensor-class line colours, e.g. { temperature: '#4fc3f7' } */
  graph_sensor_colors?: Record<string, string>;

  // ── Sensor chips ──────────────────────────────────────────────
  /**
   * Sensor keys to show as chips. Empty/missing = show all.
   *
   * Two kinds of key, one list, told apart by the dot: a **device_class**
   * (`temperature`, `power`) or a specific **entity id**
   * (`sensor.bordtolva_cpu_load`). Naming an entity is the only way to reach a
   * reading that carries no device_class at all — CPU load, memory use, free
   * disk — which is why a PC, NAS or VM host used to render as "No sensor".
   *
   * Named entities apply only to the device that owns them, so one list can
   * configure a whole fleet without drawing a CPU chip on every tile. On the
   * `sensor-card` style the first one named is also what the tile leads with,
   * and the order you name them is the order they appear.
   *
   * See `src/sensor-keys.ts`.
   */
  sensors?: string[];
}

// ─── HA device / entity model ──────────────────────────────────────────────────

export interface HADevice {
  device_id: string;
  name: string;
  area?: string;
  /** Registry `manufacturer`, as the integration reported it. Read by the
   *  detection report; `isShelly` is the already-decided form the card uses. */
  manufacturer?: string;
  model?: string;
  /** Registry `model_id` — the manufacturer's machine-readable model key
   *  (`SNSW-001P16EU`), where `model` is the display name ("Shelly Plus 1PM").
   *  Stable across firmware and locale, so it beats the display string for
   *  identification. Absent on BLU/BTHome devices. */
  model_id?: string;
  /** Registry `hw_version`. The Shelly integration sets this to `gen1`/`gen2`/
   *  `gen3`/… — the integration's own answer to a question the card used to
   *  guess at from the model name. Other integrations put arbitrary text here
   *  (`esp32`, `RAX50`), so only ever read it in a Shelly context and only when
   *  it matches the expected shape. */
  hw_version?: string;
  sw_version?: string;
  ip?: string;
  isShelly: boolean;
  /** Source integration platform, e.g. "shelly", "zha", "hue" */
  integration: string;
  /** HA label ids on the device, e.g. ['dimming_lights']. Used by `light_labels`
   *  to count relays and plugs that drive lights as lights. */
  labels?: string[];
  entities: HAEntity[];
}

export interface HAEntity {
  entity_id: string;
  domain: string;
  state: string;
  attributes: Record<string, unknown>;
  device_id?: string;
  area_id?: string;
  platform?: string;
  /** HA registry entity_category: 'config' | 'diagnostic' | undefined (primary). */
  entity_category?: string;
  /** Set on an entity another device lent this one via `extra_sensors`: the
   *  lender's name. Readers that judge the device itself (online state, faults)
   *  skip borrowed entities; readings (chips, graphs, rings) treat them as own. */
  borrowed_from?: string;
}

/** Narrow structural type for the common HA state.attributes shape.
 *  Use as `(state.attributes as HassAttrs).device_class` instead of `as any`. */
export interface HassAttrs {
  device_class?: string;
  friendly_name?: string;
  unit_of_measurement?: string;
  effect_list?: string[];
  effect?: string;
  min_mireds?: number;
  max_mireds?: number;
  color_temp?: number;
  supported_color_modes?: string[];
  supported_features?: number;
  brightness?: number;
  rgb_color?: [number, number, number];
  rgbw_color?: number[];
  current_position?: number;
  current_temperature?: number;
  temperature?: number;
  min_temp?: number;
  max_temp?: number;
  target_temp_step?: number;
  hvac_action?: string;
  preset_mode?: string;
  preset_modes?: string[];
  current_valve_position?: number;
  valve_position?: number;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
  event_type?: string;
  latest_version?: string;
  installed_version?: string;
  [key: string]: unknown;
}

// ─── Designed tiles: roles ──────────────────────────────────────────────────────

/** A role that belongs to the whole device rather than one channel. */
export type DeviceRole = 'battery' | 'signal' | 'online' | 'update' | 'temperature' | 'humidity';

/** A role a device has once per channel (relay, light, cover…). */
export type ChannelRole = 'state' | 'power' | 'energy' | 'brightness' | 'cover' | 'climate' | 'input';

/** Every role a tile design can bind a node to. */
export type DesignRole = DeviceRole | ChannelRole;

/** The entity a role resolved to. `entityId` is absent only for `online`, which
 *  is derived from the whole device. */
export interface RoleBinding { entityId?: string }

/** What `resolveRoles` found on one device. A role the device lacks is absent
 *  from its record, never present with an undefined value. */
export interface ResolvedRoles {
  device: Partial<Record<DeviceRole, RoleBinding>>;
  /** One entry per channel, same order and length as `deviceChannels`. */
  channels: Array<Partial<Record<ChannelRole, RoleBinding>>>;
}

/** What a bound role currently reads as. */
export interface RoleReading {
  /** What a `value` node prints. `—` when the entity has no usable state. */
  text: string;
  /** Numeric form, for `bar`, `slider` and `above` / `below`. */
  value?: number;
  unit?: string;
  /** For `state` and `input`. */
  on?: boolean;
  /** A thermostat's own range and step (`min_temp` / `max_temp` /
   *  `target_temp_step`), for a `climate` slider the design gives no range. */
  min?: number;
  max?: number;
  step?: number;
  /** False when the entity is missing, `unavailable` or `unknown`. */
  available: boolean;
}

// ─── Designed tiles: the design format ──────────────────────────────────────────

/** What a design node is: five containers (row, column, grid, each, and canvas,
 *  which is a root only) and ten leaves. `button` and `stepper` are for free
 *  tiles and panels only; a device design refuses them by name. */
export type DesignNodeType = 'row' | 'column' | 'grid' | 'each' | 'canvas'
  | 'text' | 'icon' | 'value' | 'bar' | 'badge' | 'toggle' | 'slider' | 'spacer'
  | 'button' | 'stepper';

/** What a slider on a free tile or a panel sets, with `of`: a light's
 *  brightness (lowest 1 unless the design sets `min`; `min: 0` turns the light
 *  off at the bottom), its colour temperature over the light's own kelvin
 *  range, its hue (`hue`, the rainbow, at the light's own saturation when it is
 *  above 0, else 100), its saturation (`saturation`, white to the light's hue,
 *  the hue kept: 0 when it has none), the white channel of an RGBW / RGBWW
 *  light (`white`, the colour kept), or a fan's speed (`speed`, on its own
 *  step). The colour and saturation sliders are disabled on a light with no
 *  colour mode that takes a hue. */
export type SliderOf = 'brightness' | 'color_temp' | 'hue' | 'saturation' | 'white' | 'speed';

/** Where a part sits on a canvas, in cells: `x` and `y` are the 1-based column
 *  and row of its top left cell, `w` and `h` its width and height. Whole numbers;
 *  `x` 1–12 with `x + w - 1` at most 12, `y` 1–48 with `y + h - 1` at most 48
 *  (`CANVAS_COLUMNS`, `CANVAS_MAX_ROWS` in validate.ts). */
export interface DesignAt { x: number; y: number; w: number; h: number }

/** A theme colour a design may use: follows the theme. */
export type DesignToken = 'accent' | 'text' | 'muted' | 'surface' | 'warn' | 'ok';

/** A design colour: a token, or a custom colour written `#rgb`, `#rrggbb` or
 *  `#rrggbbaa` (any case) and nothing else — `HEX_COLOR` in validate.ts checks
 *  it, and render.ts checks it again where it becomes a style. A custom colour
 *  does not follow the theme. */
export type DesignColor = DesignToken | `#${string}`;

/** The only styling a node or state may carry. */
export interface DesignStyle {
  color?: DesignColor;
  background?: DesignColor;
  /** Font weight: 400 / 500 / 700, through the `dz-w-` classes. */
  weight?: 'normal' | 'medium' | 'bold';
  /** px, 0–32 */
  gap?: number;
  /** px, 0–32 */
  padding?: number;
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between';
  size?: 'xs' | 's' | 'm' | 'l' | 'xl';
  /** flex-grow, 0–4 */
  grow?: number;
}

/** One node of a design tree. Which fields apply depends on `type`. */
export interface DesignNode {
  type: DesignNodeType;
  /** row, column, grid, each, canvas (a canvas's list may be empty) */
  children?: DesignNode[];
  /** Every child of a canvas, and only those: its cells. Two children of one
   *  canvas never share a cell. */
  at?: DesignAt;
  /** each: what to repeat over — `channels` on a device design, or on a panel
   *  the name of a list blank (`blanks`). slider, on a free tile or a panel:
   *  what it sets (`SliderOf`); a device design's slider says it by `role`. */
  of?: 'channels' | SliderOf | string;
  /** grid, 1–6; and an each over a list blank on a panel, 1–6 (absent: the
   *  panel card's even grid for that many items). */
  columns?: number;
  /** The role this node reads or drives. Exclusive with `entity`. */
  role?: DesignRole;
  /** 1-based; channel roles only, and not inside an `each` */
  channel?: number;
  /** A fixed entity id, instead of a role */
  entity?: string;
  /** text */
  source?: 'name' | 'area' | 'model';
  /** text, badge */
  text?: string;
  /** value. With `info`, only on a count shown as a number (`INFO_COUNT_KEYS`,
   *  without `show: list`); the validator refuses it elsewhere. */
  unit?: string;
  /** value, with a `role` only: draw the role's icon before the number. A fixed
   *  `entity` has no role, so no role icon. button: an icon name (`mdi:lamp`,
   *  `ICON_NAME` in validate.ts) drawn in place of the entity's own. */
  icon?: boolean | string;
  /** toggle: `switch` (absent; today's sliding switch), `button` (a round power
   *  button) or `pill` (the On / Off word in a rounded box). An `input` toggle
   *  shaped `button` or `pill` is momentary and never shows as on; `switch` (or no
   *  shape) is not. Sized in em, so `style.size` scales it. */
  shape?: 'switch' | 'button' | 'pill';
  /** slider: track height 4 / 8 / 14 px (`s` / `m` / `l`) with a thumb to match;
   *  absent keeps the browser's own slider. */
  thickness?: 's' | 'm' | 'l';
  /** slider, bar */
  orientation?: 'horizontal' | 'vertical';
  /** bar, slider. On a part with `info` and `show: list`, `max` is instead how
   *  many names are listed before "+N": a whole number 1–10 (3 when absent).
   *  A brightness slider with `of` on a free tile or a panel starts at 1 when
   *  `min` is absent, so it never turns the light off; `min: 0` does. */
  min?: number;
  max?: number;
  /** value, badge, on a free design only: a house info item the card works out
   *  (lights on, devices offline, the clock…) instead of an `entity`. One of
   *  `INFO_KEYS` (src/designer/validate.ts); read by `houseInfo()` in
   *  src/house-info.ts. */
  info?: InfoKey;
  /** With `info`, on a device-based item (`INFO_AREA_KEYS`): only the devices in
   *  this room, by name, any case; `''` is the devices with no room. */
  area?: string;
  /** With `info`: `count` (absent) prints the number, `list` the names, on an
   *  item that has names (`INFO_LIST_KEYS`). */
  show?: 'count' | 'list';
  /** With `info`: amber while the number is not zero, teal at zero. Only on an
   *  item with a number (`INFO_NUMBER_KEYS`): not `ha_version`, `clock`, `date`. */
  alert?: boolean;
  /** On a panel only: the name of one of the design's `blanks`, read where an
   *  `entity` (or a text's `text`) would be — text, value, bar, toggle, slider,
   *  button, stepper, badge. Inside an each over a list blank, `item` is that
   *  item. A blank a display left unfilled draws nothing. Never with `entity`
   *  or `sum`. */
  blank?: string;
  /** value, on a panel only: the name of a list blank whose readings are added
   *  up (power: a kW sensor counted as kW). Never with `entity` or `blank`. */
  sum?: string;
  /** value, on a panel only: decimals shown, a whole number 0–2. */
  digits?: number;
  /** button: show the light's brightness as a fill, and hold then drag to dim. */
  dim?: boolean;
  /** button: `heat` gives the heating colours (blue off, red on, grey offline);
   *  absent, the light colours (amber on). */
  look?: 'heat';
  /** button: the name shown in place of the entity's own; at most
   *  `MAX_LABEL_LENGTH` characters, plain text. slider with `of`, on a free
   *  tile or a panel: its accessible name, and a caption drawn inside its box
   *  with the value after it ("Birta 40 %"); a device design's slider has none. */
  name?: string;
  /** button, on a panel only: switch to one of the design's `pages`, or
   *  `back` to the main page, in place of an `entity` or a `blank`. It calls
   *  nothing; it takes `name` and `icon`, never `dim`, `look`, `effect` or
   *  `more`. */
  go?: string;
  /** button with an entity or a blank, on a panel only: a small corner box
   *  (the More box) that switches to this page of the design's `pages`. The
   *  rest of the button presses and dims as before. */
  more?: string;
  /** button on a light (a fixed entity or a blank): turn the light on with
   *  this effect; drawn on while the light is on with that effect. Plain
   *  text, at most `MAX_LABEL_LENGTH` characters; never with `dim`. */
  effect?: string;
  /** button on a script: what the script is given when pressed —
   *  `script.turn_on` with these as its `variables`, which starts the script
   *  and returns at once. At most `MAX_SCRIPT_DATA` entries,
   *  each a name (`[a-z_][a-z0-9_]*`, at most 32 characters) and text (at most
   *  100 characters), a number or a boolean. Never drawn. On a blank it is
   *  used only when the blank is filled with a script, and only on a blank of
   *  kind `scene`. */
  data?: Record<string, string | number | boolean>;
  /** button on a fan: each press steps its speed, Off → the fan's speeds in
   *  turn → Off (`cycleStops`; a fan of more than `MAX_CYCLE_SPEEDS` speeds
   *  steps 25, 50, 75, 100), and the word says the speed. Never with `dim`,
   *  `effect`, `go` or `data`. A fan with no speeds (no SET_SPEED feature
   *  and no `percentage_step`) is Off and On. On a blank it is used only when
   *  the blank is filled with a fan, and only on a blank of kind `switch`. */
  cycle?: boolean;
  style?: DesignStyle;
}

/** One of a panel's `pages`: a second screen of the same panel, laid out on
 *  the same rows, reached by a button's `go` or `more`. */
export interface PanelPage {
  /** Kept for the designer; the panel card does not draw it. */
  title?: string;
  /** A canvas, validated as the design's own `root`. */
  root: DesignNode;
}

/** What a panel's blank is filled with: a light, a switch, a heating switch or
 *  thermostat (`heating`), a thermostat, a sensor, a scene, or plain words
 *  (`text`, such as the room's name). `BLANK_KINDS` in validate.ts. */
export type BlankKind = 'light' | 'switch' | 'heating' | 'climate' | 'sensor' | 'scene' | 'text';

/** One of a panel's `blanks`: what each display fills in. */
export interface BlankDef {
  kind: BlankKind;
  /** What the designer and the panel card's editor call it. */
  label?: string;
  /** A list: read by an each (`of: <name>`) or a value's `sum`, never by a part. */
  list?: true;
}

/** A panel's screen, px: what the designer draws it at, and where its rows
 *  come from (`panelRows`). Each side a whole number 200–4000. */
export interface PanelScreen { width: number; height: number }

/** A house info item a free design's value or Label can show. */
export type InfoKey =
  | 'lights_on' | 'switches_on' | 'covers_open' | 'openings_open' | 'locks_unlocked' | 'alerts'
  | 'power_now' | 'offline' | 'attention' | 'low_battery' | 'lowest_battery' | 'updates' | 'devices'
  | 'people_home' | 'ha_version' | 'clock' | 'date';

/** A style that applies while a role reads a certain way. */
export interface DesignState {
  when: { role: DesignRole; channel?: number; is?: string | string[]; above?: number; below?: number };
  style: DesignStyle;
}

/** A design's `tile` block: the tile's own look, and how many grid cells it asks
 *  for. Drawn on the tile element by `tileLook()` (src/designer/tile-look.ts),
 *  over the theme, for that tile only. It never sets the grid's tile size,
 *  columns or gap, and the card's offline dimming, focus ring and tap / hold
 *  stay the card's. */
export interface DesignTile {
  /** The tile's background (`--sc-tile-bg`). */
  background?: DesignColor;
  /** The tile's accent: `--sc-accent` and the graph line, which a toggle, bar or
   *  slider inside follows; a 6-digit hex also sets the glow. */
  accent?: DesignColor;
  /** Corner radius, px, 0–32. */
  radius?: number;
  /** Inner padding, px, 0–32. */
  padding?: number;
  /** Minimum height, px, 0–400. */
  min_height?: number;
  /** Grid cells wide, a whole number 1–4; never more than the room's columns, at
   *  most 2 on a card 600 px wide or less and 1 at 380 px or less. Ignored in the
   *  Favourites strip. */
  span?: number;
}

/** A whole tile design, as written under `designs:`. */
export interface TileDesign {
  name?: string;
  /** Device types this design is offered for; absent or empty means all. */
  applies_to?: DeviceProfile[];
  /** Draw only on the device the design's entities (its parts' `entity`) are
   *  on; other devices skip it like a type `applies_to` leaves out. Skipped
   *  where a named entity is, by the entity registry, on another device (one
   *  merged into this one counts as this one), or where the device holds none
   *  of them — hidden ones count, a deleted one counts neither way, a borrowed
   *  `extra_sensors` reading does not count. Absent or false: drawn wherever it
   *  is picked. The designer sets an absent key on a design whose fixed
   *  entities all belong to one device; its Tile settings' "Only on <device>"
   *  writes true or false, and false is then left alone. `true` needs a part
   *  that reads an `entity`: without one the validator refuses it. */
  own_only?: boolean;
  /** A free tile: belongs to no device. Drawn only where `special_tiles` names
   *  it, never on a device tile (every device rung skips it). It may hold only
   *  containers, spacers, own text, and values, bars, toggles and Labels with a
   *  fixed `entity` (a Label may have its own `text` instead), values and
   *  Labels with a house info item (`info`), and buttons, steppers and sliders
   *  with `of` on a fixed `entity`; the validator
   *  refuses roles, channels, a text's `source`, sliders without `of`, icons, Per channel
   *  blocks, `states`, `applies_to` and `own_only` on it. */
  free?: boolean;
  /** A panel: one screen for the panel card (`custom:hdd-room-panel`), never a
   *  tile. Implies `free` and follows every free rule, plus: a `canvas` root
   *  whose parts end on `panelRows(screen)` or above, `blanks` its parts may
   *  read, each over a list blank, `sum`, `digits`; no `states`, no `info`, and
   *  of `tile` only `background` and `padding`. */
  panel?: true;
  /** A panel's screen, required with `panel`. */
  screen?: PanelScreen;
  /** A panel's blanks, by name (`BLANK_NAME`, not `item`), at most `MAX_BLANKS`. */
  blanks?: Record<string, BlankDef>;
  /** A panel's other pages, by name (as a blank's name, not `back`), at most
   *  `MAX_PANEL_PAGES`. The design's `root` is the main page. */
  pages?: Record<string, PanelPage>;
  root: DesignNode;
  states?: DesignState[];
  /** The tile's own look and width. */
  tile?: DesignTile;
}

// ─── Global augmentation ────────────────────────────────────────────────────────

declare global {
  interface Window {
    customCards: Array<{
      type: string;
      name: string;
      description: string;
      preview?: boolean;
      build?: string;
      documentationURL?: string;
    }>;
  }
}
