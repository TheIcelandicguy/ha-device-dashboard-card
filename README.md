# HA Device Dashboard

![HA Device Dashboard — the fleet header, needs-attention summary, and device tiles grouped by room](docs/images/screenshots/01-hero.png)


[![Marketplace](https://img.shields.io/badge/Marketplace-Custom-orange)](https://github.com/hacs/integration)
[![Release](https://img.shields.io/github/v/release/TheIcelandicguy/ha-device-dashboard-card)](https://github.com/TheIcelandicguy/ha-device-dashboard-card/releases)
[![Downloads](https://img.shields.io/github/downloads/TheIcelandicguy/ha-device-dashboard-card/total?color=brightgreen)](https://github.com/TheIcelandicguy/ha-device-dashboard-card/releases)
![License](https://img.shields.io/badge/license-MIT-green)

**▶ [Watch the walkthrough](https://www.youtube.com/watch?v=NpqrKhSGCB8)** — the
card on a real 61-device fleet, then the editor: discovery, embedded cards,
graphs and gauges, and the Design tab.

A Home Assistant Lovelace custom card that auto-discovers your devices and renders
them as a live, device-centric fleet dashboard — grouped by room, with real
controls, sensor chips, sparkline graphs and an expandable detail panel per device.

Shelly and BTHome devices are discovered by default with full model-aware
detection. Switch to **universal mode** and it discovers every device in Home
Assistant — ZHA, Z-Wave, Hue, ESPHome, Matter, Tasmota, anything.

Frontend only: no custom integration, no Python, no helper entities.

---

## Features

- **Auto-discovery** — reads the HA device and entity registries; no manual entity list
- **Two discovery modes** — Shelly/BTHome only (default), or every HA device with
  scoping controls to tame the firehose
- **Device profiles** — relay, plug, dimmer, RGB, cover/roller, valve, TRV, Wall
  Display, energy monitor, sensor, input (i3/i4), UNI, lock, media player, generic
- **Room grouping** — one collapsible section per HA area, with per-room summary chips
- **Real controls on the tile** — toggles, per-channel relays, brightness and colour,
  cover open/stop/close + position, TRV setpoint, valve position
- **Tile styles** — an adaptive block tile plus six purpose-built layouts
  (power monitor with five variants, light, climate, cover, sensor, scene button)
- **Expandable detail sheet** — click a tile for all entities, history tabs,
  diagnostics, firmware, IP, RSSI and uptime
- **Sparkline graphs** — per-metric labelled graphs with time axis, peak/min markers,
  hover tooltips and a tick grid; line, area or bar
- **Computers, servers and routers too** — CPU, memory and disk carry no
  `device_class`, so name the entities you want and the tile shows them. A
  Proxmox host, NAS or PC gets the same treatment as a smart plug
- **It tells you what it hid** — discovery filters are on by default and used to
  be silent; the card now counts what they dropped and links to the setting
- **Energy windows** — every energy chip can show the lifetime total or consumption
  today / this week / this month, computed from recorder statistics (no helpers)
- **Views** — filtered tabs over the same fleet, each with its own layout overrides
- **Deep styling cascade** — three family ladders (tile: device → type → room →
  view → card; container: room → view → card; chrome: view → card), eight built-in
  themes plus **Follow HA**, all edited from one scope-first **Design** tab
- **Import from Shelly Cloud** — coming from the Shelly app? One paste of your
  cloud key pulls each room's photo and the official product image for every
  device onto the matching tiles
- **Embed your own cards** — any Lovelace card above, below, or inside a room
- **Visual editor** — full GUI editor with an Advanced toggle and a read-only YAML tab
- **Translated dashboard** — the card follows Home Assistant's language. English and
  Icelandic ship today; [adding a locale](CONTRIBUTING.md#adding-a-language) is one
  file. The GUI editor is English only

---

## Screenshots

Real captures from a 61-device Shelly fleet, not mockups.

| | |
|---|---|
| ![One room](docs/images/screenshots/02-room.png) **One room.** The tile style follows the hardware — dimmers get sliders, the i4 gets a keypad, sensors get a sparkline. | ![Detail sheet](docs/images/screenshots/10-detail-sheet.jpeg) **Detail sheet.** Every entity, grouped by tier, plus firmware, IP, signal and uptime. |
| ![Gauge variant](docs/images/screenshots/03-gauge.png) **Power monitor, gauge variant.** One arc per sensor class the device reports. | ![Sensor style](docs/images/screenshots/04-sensor-card.png) **Sensor style.** Big value, trend badge, and a graph per selected sensor. |
| ![i3/i4 keypad](docs/images/screenshots/05-keypad.png) **The i3/i4 keypad.** Bind an action and a channel becomes a key that reflects its target — lit when on, dim when off, dashed when the target is unavailable. One key here drives two WLED segments at once. | ![The same i4 on the default tile](docs/images/screenshots/05b-keypad-default-style.png) **The same device, adaptive tile.** `tile_style: default` renders those channels as rows with an action button and the device's badges instead — one device, two ways to read it. |
| ![Warm Dusk theme](docs/images/screenshots/08-theme-warm-dusk.png) **Warm Dusk** — the default theme. | ![Midnight Purple theme](docs/images/screenshots/09-theme-midnight.png) **Midnight Purple.** Eight themes ship, plus Follow HA. |

**Themes are a cascade layer, not a card-wide setting.** One card, eight themes
— each room takes its own, and a view, a device type or a single device can
override again. Smart tile styles are on here too, so each device picks its own
tile at the same time: a big-number power monitor for the plug and the breaker
channels, a brightness slider for the light, a media block for the wall
displays:

![Eight themes at once, one per room](docs/images/screenshots/00-tablet-themes.png)

**One device.** The card is built for a fleet, but `devices:` plus
`show_header: false` and `show_rooms: false` scale it down to a single tile you
can drop beside your other cards — with the same tile styles, graphs and
confirmations you use everywhere else:

![Single device](docs/images/screenshots/06-single-device.png)

**Universal mode** — the same card, discovering every device in Home Assistant
rather than Shelly and BTHome alone:

![Universal mode](docs/images/screenshots/07-universal.png)

---

## Installation

**Requires** Home Assistant **2024.8 or newer** (declared in `hacs.json`).
Developed and tested against HA 2026.8; if you hit trouble on an older
version, please say which version in the issue.

### The Marketplace

1. The Marketplace → **Custom repositories**
2. Add `https://github.com/TheIcelandicguy/ha-device-dashboard-card` — category **Dashboard**
3. Install **HA Device Dashboard**, then hard-refresh the browser

The Marketplace adds the resource itself. If you ever need to add it by hand,
it is:

- URL `/hacsfiles/ha-device-dashboard-card/ha-device-dashboard.js` (the folder is
  named after the repository)
- Type **JavaScript Module**

JavaScript Module is the type to use. A resource added as a plain JavaScript
file (`type: js`) loads the card too, the tile designer included.

### Manual

1. Download `dist/ha-device-dashboard.js` and `dist/ha-device-dashboard-designer.js`
2. Copy **both** into one folder under `/config/www/`, e.g.
   `/config/www/ha-device-dashboard/`. The second is the tile designer, which the
   editor loads from the card's own folder when you press **Design tiles**, so
   the two must sit side by side; only the first is a resource
3. **Settings → Dashboards → Resources → Add**: URL `/local/` followed by the
   folder you copied to, e.g. `/local/ha-device-dashboard/ha-device-dashboard.js`,
   type **JavaScript Module**
4. Hard-refresh

The bundle prints a build tag to the browser console on load — use it to confirm
which build HA actually has after an update.

---

## Quick start

```yaml
type: custom:ha-device-dashboard
```

That is a complete config — everything else is optional:

```yaml
type: custom:ha-device-dashboard
title: Home
columns: 3
tile_size: md
sort_by: name
smart_tile_styles: true      # per-profile tile layouts instead of the adaptive one
energy_period: today         # energy chips show today's consumption
areas:
  - Living Room
  - Kitchen
sensors:
  - power
  - temperature
  - battery
graph_sensors:
  - power
  - temperature
graph_hours: 24
```

---

## Discovery

**This is the setting behind almost every "my device isn't showing" question.**
The card ships in Shelly mode.

```yaml
mode: universal          # discover every HA device
universal_scope: devices # devices | controllable | all
```

| Option | Type | Default | Description |
|---|---|---|---|
| `mode` | `shelly` \| `universal` | `shelly` | `shelly` keeps only Shelly + BTHome devices (and drops BTHome devices from other vendors). `universal` discovers everything; Shelly devices keep their full-fidelity detection either way. |
| `universal_scope` | `devices` \| `controllable` \| `all` | `devices` | Universal only. `devices` = actuators plus devices with a recognised sensor (drops routers, PCs, phones); `controllable` = only devices you can control; `all` = every discovered device. |
| `include_integrations` | string[] | — | Universal only. Force-include platforms that the deny-lists drop, e.g. `[mobile_app]`. |
| `exclude_integrations` | string[] | — | Universal only. Added to a built-in deny-list (phones, browsers, routers, system monitors …). |
| `include_domains` | string[] | all | Universal only. When set, only these entity domains are discovered. |
| `exclude_domains` | string[] | — | Universal only. Domains to drop entirely, e.g. `[update, device_tracker]`. |
| `dimmer_hold` | boolean | `false` | Dim by pressing and holding a dimmable tile, then dragging up or down — turns the light on if it's off. Replaces the small upright brightness slider that narrow tiles (2+ columns on a phone) show — the slider and the gesture are never on together. |
| `delegate_controls` | boolean | `false` | Render Home Assistant's own tile controls for domains this card doesn't draw itself (lock, media_player, fan, vacuum …). Off by default: each one embeds a native element, which costs render time on large media fleets. |

**The card tells you when these have hidden something.** A dismissible line at the
top reports the count and why — *"165 devices are not shown: 93 by integration,
72 by scope"*, or in Shelly mode *"270 more devices are in Home Assistant but not
on this card"* — and links to the setting. The defaults above are deliberate;
without them a smart-home dashboard fills with routers, phones and diagnostics.
They were just silent about it, which read as the card being broken.

A device is only counted as hidden when **none** of its entities survived, so a
device with entities from two integrations — one denied, one kept — is on the
card and is not reported.

**When a device is detected wrong, send the detection report.** Rooms & devices →
Discovery → **Copy detection report** puts a redacted description of your fleet
on the clipboard, ready for a
[detection issue](https://github.com/TheIcelandicguy/ha-device-dashboard-card/issues/new?template=device_detection.yml):
each device's integration, manufacturer, model, firmware and entity types, what
the card decided it is, and how many devices each discovery filter hid. It is
built from an allow-list, so it carries no device names, rooms, entity ids, IP
or MAC addresses, and the text is shown before it is copied. Identical devices
share one row with a count; if a large fleet's report is still longer than an
issue allows, **Download as file** gives you the same text to attach.

If you are looking for a computer, NAS, router or Proxmox host: turning the
filters off is necessary but not sufficient. Those machines report readings with
no `device_class`, which is what [Sensor chips](#sensor-chips) and
[Graphs](#graphs) cover.

---

## Configuration reference

`src/types.ts` is the authoritative, commented list; `docs/card-reference.json` is
the machine-readable model that drives the editor defaults and the offline tools.

### Content

| Option | Type | Default | Description |
|---|---|---|---|
| `title` | string | `Shelly` | Header title text |
| `areas` | string[] | all | Room allow-list. `[]` means none |
| `devices` | string[] | — | Whitelist: show only these device IDs. Empty/unset = all. Applied before `hidden_devices`, which still wins. |
| `hidden_devices` | string[] | — | Device IDs to hide |
| `hidden_entities` | string[] | — | Entity IDs to drop from the detail sheet |
| `favorites` | string[] | — | Device IDs pinned to the Favourites section |
| `show_offline` | boolean | `true` | Show devices whose entities are all unavailable |
| `show_entity_list` | boolean | `true` | The All Entities section of the detail sheet |
| `header_cards` | card[] | — | Lovelace cards rendered above the device grid |
| `footer_cards` | card[] | — | Lovelace cards rendered below the device grid |
| `area_cards` | map | — | Lovelace cards inside one room, keyed by area name |
| `extra_card_style` | `ha` \| `match` | `ha` | Paint embedded cards in Home Assistant's theme, or in this card's palette. A view can override both the lists and this. |
| `area_card_placement` | `above` \| `grid` | `above` | Room cards as a strip over the tiles, or inside the grid taking a tile's place. |
| `designs` | map | — | Tile layouts written as a tree of nodes bound to roles, keyed by name. Drawn on tiles that `design` selects. |
| `design` | string or list | — | Which entry of `designs` a tile draws, or a list tried in order. Also settable per view, room (`area_styles`), device type (`profile_styles`) and device (`device_styles`). A tile draws the first design that fits it, most specific layer first; one that does not fit, or an id not in `designs`, is skipped, and `none` stops the lookup. |

### Layout

| Option | Type | Default | Description |
|---|---|---|---|
| `columns` | number | `3` | Tile columns (1–6) |
| `show_collapse_all` | boolean | `true` | Button above the first room that collapses every room at once, or reopens them. Only rendered when rooms are grouped and at least one room is shown |
| `tile_size` | `sm` \| `md` \| `lg` | `md` | Tile size |
| `sort_by` | `name` \| `power` \| `online` \| `area` | `name` | Device order. `area` groups by room name, then device name |
| `tile_style` | TileStyle | `default` | Global default tile layout — see below |
| `power_monitor_variant` | variant | `big-number` | Sub-variant when the style resolves to `power-monitor` |
| `smart_tile_styles` | boolean | `false` | Tiles with no explicit style fall to a per-profile default (relay → power monitor, dimmer → light control, sensor → sensor card …) instead of the adaptive tile |
| `tile_layout` | block[] | all visible | Order and visibility of tile blocks — see below |
| `show_graphs` | boolean | `false` | Master switch for the sensor sparklines on tiles — off by default, so tiles stay lean. Turn it on globally, per view, room, type or device, or per power tile via the Display picker (Circles / Graphs / Both). It governs the block tile's graph block, the rows under every power-monitor variant, and the `graphs` element on the light / climate / cover styles. Two surfaces ignore it on purpose: the sensor card (its own `graph` element is the switch — the card exists to show history) and the detail sheet. Every graph line ends at the sensor's **live** reading (appended as a final "now" point so the graph label always agrees with the tile's chips); that live point deliberately doesn't move the y-axis or the peak/min dots, so a momentary spike can't flatten a day of history |
| `show_power_bar` | boolean | `false` | Mini usage bar at the bottom of a tile |
| `power_bar_max` | number | `2000` | Watts that read as 100% on that bar |
| `tile_opacity` / `card_opacity` / `header_opacity` | number | `100` | Background opacity, 0–100 |
| `card_bg_image` | string | — | Card background image (URL, `/local/…` or data URL) |
| `card_bg_image_size` | `cover` \| `contain` \| `stretch` | `cover` | How it fits |

### Header

| Option | Type | Default | Description |
|---|---|---|---|
| `show_header` | boolean | `true` | The header bar as a whole. `false` removes it; turning off title and stats alone leaves an empty strip. |
| `show_rooms` | boolean | `true` | Group devices under room headings. `false` drops them — a one-device card has nothing to group. A view's own `show_rooms` overrides this. |
| `header_show_title` | boolean | `true` | Show the title |
| `header_show_stats` | boolean | `true` | Show the stats chip row |
| `header_show_cloud` | boolean | `false` | Extra cloud-status row |
| `header_show_orbs` | boolean | follows `effects` | Header glow orbs |
| `effects` | boolean | `false` | Ambient effects — orbs, pulse/glow, backdrop blur, hover shadows |
| `header_chips` | string[] | `[online, offline, power, alerts]` | Which stat chips appear on the card's top (fleet-summary) header, in order. Every chip is clickable and opens a high-to-low device list |
| `area_header_chips` | string[] | `[power, energy, voltage, current, temperature]` | Global default for the summary chips each **room** header shows. A per-room `header_chips` (under `area_styles`) overrides it. Set it in Design → Chips & metrics (Global scope) |

Header chip keys: `online`, `offline`, `power`, `energy`, `temperature`, `humidity`,
`illuminance`, `lights`, `rssi`, `alerts`, `updates`.

`illuminance` is labelled **Lux** and averages your light *sensors*. `lights`
counts `light` entities that are on — `3/8 lights on` — and its detail lists
which ones. They answer different questions, and the old label ("Light" on the
lux average) suggested the second while showing the first.

```yaml
light_labels: [dimming_lights]          # HA labels meaning "this drives a light"
light_entities: [switch.hall_relay]     # anything a label doesn't cover
```

Home Assistant has no idea a relay or plug is wired to a lamp, so the chip counts
only `light` entities by default. Label those devices in HA (Settings → Areas &
labels) and tick the label under **Header → What counts as a light**: every
`switch` on a labelled device then counts too. `light_entities` handles the
stragglers. A device caught by both routes is still counted once.

### Graphs

| Option | Type | Default | Description |
|---|---|---|---|
| `graph_sensors` | string[] | `[power, temperature, humidity, battery]` | Which device classes **or entity ids** to plot. `[]` means none |
| `graph_hours` | number | `24` | History window, 1–168 |
| `graph_line_color` | string | per-sensor | Global fallback line colour |
| `graph_sensor_colors` | map | per-sensor | Line colour per sensor key |
| `graph_style` | object | — | See below |

`graph_style` keys: `type` (`line` \| `area` \| `bar`, default `line`), `line_width`
(`1.5`), `fill` (`true`), `height` (`32`), `show_dots` (`true`), `time_labels`
(`true`), `tick_lines` (`true`), `axis_labels` (`true`), `bar_radius` (`1.5`), and
`sensor_ranges` (`{ power: { min: 0, max: 3000 } }`) to pin a y-axis instead of
auto-scaling.

`axis_labels` prints the top and bottom of the y-axis on **both** sides of the
plot. A sparkline scales to its own data, so the same shape can be a 2 °C wobble
or a 40 °C swing — a GPU load that looks violently spiky turns out to run between
13 % and 22 %. Both sides because on a wide graph the number you want is
whichever edge your eye is already at. When a range is pinned with
`sensor_ranges` the labels show that range, since that is what the line is drawn
against.

Graphable keys: `power`, `voltage`, `current`, `energy`, `apparent_power`,
`reactive_power`, `frequency`, `power_factor`, `temperature`, `humidity`,
`illuminance`, `carbon_dioxide`, `gas`, `battery`, `signal_strength`.

Entity ids go in the same list, and are the only way to plot a reading with no
device class:

```yaml
graph_sensors:
  - power                          # keep the defaults you still want —
  - temperature                    #   setting this key replaces them
  - sensor.bordtolva_cpu_load      # plots only on the device that owns it
  - sensor.bordtolva_memory_use
```

Note the comment: `graph_sensors` is card-wide and setting it replaces the
default set, so list any class keys you still want. Named entities are drawn
first, in the order given, and only on the device that owns them — so adding
more of one machine's entities is how you get more graphs on that one tile.
There is no cap.

A graph needs a number. An entity whose state is text (`drives_health` → `OK`)
is skipped rather than drawn as an empty plot, and the editor flags it under
config conflicts. It still works as a **chip**, where the value is shown as it
reads.

### Energy

```yaml
energy_period: month     # total | today | week | month
```

`total` is the lifetime meter reading. `today` / `week` / `month` are consumption
over the current period, computed from recorder **statistics** bucketed in Home
Assistant's timezone — no utility-meter helpers required. It applies to every
energy chip (tiles, room headers, card header, detail sheet) and is overridable per
room and per device. A chip whose statistics call fails falls back to the lifetime
total under the plain "Energy" label rather than reporting a wrong period.

Point a device at a specific meter with `device_styles[id].energy_entity` — typically
a Utility Meter helper. It replaces that device's own energy sensors everywhere, so
the override never renders next to the raw values it stands in for.

### Sensor chips

`sensors` is a whitelist of chip keys; omit it to use each profile's curated set.
`[]` means no chips at all.

It also takes **entity ids**, mixed into the same list — the only way to show a
reading Home Assistant gives no `device_class`, which is most of what a PC, NAS,
router or Proxmox host reports:

```yaml
device_styles:
  a1b2c3d4e5f6:                     # the device id
    tile_style: sensor-card
    sensors:
      - sensor.bordtolva_cpu_load   # named entities lead, in this order
      - sensor.bordtolva_memory_use
      - temperature                 # class keys still work alongside them
```

The dot is the whole difference: entity ids have one, device classes never do. A
named entity only ever appears on the device that owns it, so one card-wide list
can configure a whole fleet. Named readings come first and the automatic
selection fills the remaining chip slots, so naming one does not switch the rest
off. On `tile_style: sensor-card` the first one named is also the headline value.

A named entity is shown as it reads, so a unitless or non-numeric sensor
(`drives_health` → `OK`) works. Automatic selection is stricter — it needs a unit
and a number, which is what stops a firmware version becoming a "2026.0" chip.

**How many fit:**

| tile style | chips | graphs |
|---|---|---|
| `sensor-card` | 4, plus the headline value | no limit |
| `default` (block tile) | no limit | no limit |
| `power-monitor` | fixed set of 5 (V, A, kWh, °C, dBm) | no limit |

Name more than a `sensor-card` can show and the extras are ignored, so the block
tile is the style to use for a device with a lot worth reading.

| Category | Keys |
|---|---|
| Electrical | `power`, `voltage`, `current`, `energy`, `frequency`, `apparent_power`, `reactive_power`, `power_factor` |
| Environmental | `temperature`, `humidity`, `illuminance`, `co2`, `gas` |
| Device info | `cloud`, `rssi`, `uptime`, `ip`, `ssid`, `battery`, `fw_version`, `mac` |
| Alerts | `overtemp`, `overpower`, `motion`, `door`, `flood`, `smoke`, `vibration` |

Device-info chips are hidden by default on every profile that has a curated
default set; the `generic` profile has none, so it shows everything detected.

---

## Needs attention

```yaml
show_attention: true         # default — the section hides itself when all is well
attention_battery: 20        # flag a battery at or below this %
show_firmware_summary: true  # group the fleet by firmware version
include_beta_updates: false  # default — a Shelly offers a beta almost always
```

A summary above the rooms answering what a wall of tiles cannot: *which* devices,
out of all of them. It lists offline devices, firing alerts (overtemp, overpower,
smoke, water, gas), flat batteries and pending updates — worst first, each row
opening that device's detail sheet. It renders only when something qualifies.

`attention_muted_integrations` stops an integration being *counted* without
hiding it. Universal mode surfaces things that are technically true and
practically noise — a Music Assistant speaker that is not currently reachable, a
Marketplace repository with an update (integration `hacs`). On one 176-device instance those two accounted
for 33 of 53 rows, burying the three Shellys that were genuinely offline.

```yaml
attention_muted_integrations: [music_assistant, hacs]
```

Muted integrations stay at the foot of the list with their counts, so the way
back is always on screen. When a fleet spans more than one integration the list
groups by integration, each group showing its own count; in the edit dialog's
preview every group header carries a mute toggle, so you never need to know an
integration's slug. A single-integration fleet renders flat, exactly as before.

An offline device is reported as offline and nothing else: its last-known alert
is a stale reading, not news.

**Beta firmware is not an update.** A Shelly exposes both `firmware` and
`beta_firmware` update entities, and the beta one is on nearly permanently — on
one real fleet that was 21 of 25 "available updates". Betas are excluded from
the attention list, the header `updates` chip and the tile firmware badge unless
you set `include_beta_updates: true`.

The firmware block groups the fleet by version — Shelly's
`20260311-095847/1.7.5-g9979d16` reduces to `1.7.5` — marks the newest one, and
only appears when more than one version is present.

**Versions are compared within an integration, never across.** Version strings
from different vendors are not on a common scale, and comparing them produced a
wrong answer rather than a useless one: on a mixed fleet the "newest" tag landed
on a BTHome device labelled `BTHome BLE v2`, leaving every Shelly looking out of
date against a string that is not a version number. Each integration now gets
its own spread and its own newest.

Integrations whose devices all agree are left out — that is not drift, and on one
real fleet ten of thirteen integrations were in that position, each contributing
a row that said nothing. Muted integrations
(`attention_muted_integrations`) drop out of the spread too, since the block
lives inside the same section.

## Tile styles

```yaml
tile_style: power-monitor
power_monitor_variant: gauge
```

| Style | Suits | Notes |
|---|---|---|
| `default` | anything | Adaptive block grid — the blocks below, chosen per profile |
| `power-monitor` | relay, plug, energy | Variants: `big-number`, `gauge`, `graph`, `compact`, `table`. The gauge draws one arc per sensor class the device reports (W/V/A/°C on a relay, °C/%/lx on a Wall Display), up to four; ranges from `graph_style.sensor_ranges`. An arc is flat (`graph_sensor_colors`) or a gradient along its sweep (`graph_style.gauge_gradients`, 2–3 stops) — temperature defaults to blue → yellow → red — and each value sits centred just under the crown of its own arc, in the colour at its reading |
| `light-control` | dimmer, RGB | Colour wheel + brightness / temperature sliders, effect dropdown |
| `climate-control` | TRV, Wall Display | Thermostat dial front and centre |
| `cover-control` | roller, blind | Shutter graphic + open/stop/close |
| `sensor-card` | sensors | Big primary value + trend badge + a sparkline for every selected graph sensor on the device (primary first) |
| `input-control` | i3 / i4 / UNI | Keypad of channel keys (default for `input`) — see below |
| `scene-button` | generic, scenes | Large tappable icon button |
| `custom:<key>` | — | One of your saved styles from `custom_styles` |

Legacy names (`hero`, `ring`, `hbar`, `spark`, `list`, `command`) still load and are
remapped at render time.

#### Light effects

Lights that report an `effect_list` get a dropdown, not a button per effect — a
WLED node exposes ~220 of them and a chip wall buried the rest of the tile.
Audio-reactive effects are grouped first: WLED's own `♪`/`♫` prefixes are honoured
where a build keeps them, and since HA's WLED integration strips them, the known
audio-reactive set is matched by name as well. Hidden with the `effects` element.

#### `input-control` — the i3/i4 keypad

The card reads each input for what it is. A **button** input reports presses on
an `event` entity (single / double / long push) and its row shows the last press
and how long ago; a **switch** input reports its position on a `binary_sensor`
and its row shows an ON/OFF pill. Both kinds appear on relays too — a Plus 1PM's
"Input 0" is the wall switch wired to it.

What a tap does: an input that is **wired to an output on its own device**
(`input_0` ↔ `switch_0`) toggles that output by default and lights with its
state — no setup. Input-only hardware (i3, i4, UNI) has no output, so a channel
becomes a key only once it has an action bound (**Design → the device's scope →
Input actions**, or `input_actions` below); until then the row opens the
channel's press history on tap. Channels without an action stay compact status
rows beneath the keys, which is why a half-configured device shows both. A key
that toggles an entity lights up while that entity is on, dims when it is off,
and goes dashed when the target is unavailable; a key that runs a script stays
neutral, since the card can't know a script's "state".

Elements (`elements:`): `name`, `keypad`, `input_rows`, `target_state`,
`last_event`.

### Style elements (`elements`)

Every non-default style exposes **elements** — show/hide switches for its parts
(the editor lists them under Design → Elements for whatever style is in force).
Elements are visible unless switched off, with one class of exception: **opt-in
placement elements**, which default to *off* until a layer enables them. There is
one today — `header_chips` ("Chips in the name row") on the `power-monitor` and
`sensor-card` styles, which moves the secondary readings (V / A / kWh / °C / dBm)
up beside the device name instead of their usual spot. It still respects the
`secondary` element: hide the readings and they are gone from both placements.
(Don't confuse the element id with the top-level `header_chips` option — that one
picks the card header's fleet chips.)

```yaml
profile_styles:
  plug:
    elements:
      header_chips: true   # every plug carries its readings in the name row
```

### Tile blocks (`tile_layout`)

Only used by the `default` style. List blocks to reorder them; omit one to hide it.
Nest arrays to put blocks side by side: `[[name_row], [sensors, graph]]`.

`name_row`, `sensors`, `graph`, `dimmer`, `cover_controls`, `trv_control`,
`valve_controls`, `input_channels`, `relay_channels`, `power_bar`,
`virtual_controls`, `media_controls`, `delegated_controls`, `badges`.

`media_controls` is the card's own media player: a state pill, what is playing
(a Wall Display's radio shows the station), play/pause, stop, previous/next,
a volume slider, a station dropdown, and a ☰ button into Home Assistant's
Browse media dialog. Only what the entity's `supported_features` declares is
drawn. Media players therefore no longer need Native controls.

The station dropdown lists what the player itself offers, read through Home
Assistant's browse-media API one folder deep: a Wall Display's **radio
favourites** (star a station on the display and it appears here), a
receiver's presets. Nothing starred means an empty folder, on the display and
here alike. On top of that the card can keep its own streams in
`radio_stations` — Design → Global → Tiles → Radio stations, a name and a
stream URL each, started with `media_player.play_media`. A device can carry
its own list in `device_styles[id].radio_stations`.

```yaml
radio_stations:
  - name: FM957
    url: https://stream.example.is/fm957
  - name: Rás 2
    url: https://stream.example.is/ras2
```

The editor enforces this visibly: when the scope you're editing renders a
non-default style, the Blocks drag canvas is replaced by a notice naming the
style in force and pointing you at its Elements instead — dragging blocks a
power monitor would ignore used to save silently and do nothing.

---

## Styling

### Themes

```yaml
theme: nordic_warm
```

`warm_dusk` (default), `shelly_blue`, `dark_industrial`, `teal_terminal`, `brutalist`,
`frosted_light`, `nordic_warm`, `midnight_purple`, `custom`, `ha`.

```yaml
theme: ha        # follow whatever Home Assistant theme is active
```

`ha` is not a palette of its own: every colour becomes a reference to one of HA's
theme variables (`--primary-color`, `--ha-card-background`, `--primary-text-color`,
`--divider-color`, `--app-header-background-color` …), so the card repaints itself
when you switch HA theme or flip light/dark — no reload, nothing to keep in sync.
It works at every layer, so one view or one room can follow HA while the rest of
the card keeps its own palette. Anything you set in `style` still overrides it.

The theme is **authoritative**: every colour comes from the preset, and `style`
holds only the colours you deliberately override. Picking a theme in the editor
clears the palette out of `style` (offering to save your current colours first),
so switching themes works whether you use the GUI or edit YAML. `custom` applies
no base — those colours *are* the theme.

Configs written by an older version materialised the whole palette into `style`,
which shadowed the theme and made it decorative. Those are migrated on load: a
`style` that matches a preset exactly is replaced by the `theme` name. A partial
palette is left alone, since it is a genuine override.

#### What can be set where

Every design option belongs to one of three families, and the family fixes the
ladder. Most specific wins.

| Family | Ladder | Options |
|---|---|---|
| **Tile** | device -> device type -> room -> view -> card | `theme`, `color`, `tile_style`, `power_monitor_variant`, `tile_layout`, `sensors`, `show_graphs`, `elements`, `energy_period` |
| **Container** | room -> view -> card | `columns`, `tile_size`, gap |
| **Card chrome** | view -> card | header, card surface, typography |

Container options have no device layer on purpose: one device has no column
count. Card chrome has no room layer: a room does not contain the card's header.
Saved looks (`custom_styles`, `style_presets`) are not a rung on the ladder --
they sit between the view and the card, and any layer can point at one.

A per-device or per-device-type `theme` reaches 13 of the 19 palette keys: the
card surface, the four `header_*` keys and the room-header colour describe things
no tile contains, so they are skipped.

#### Per-view and per-room themes

A view and a room can each carry their own `theme`, resolved **room → view →
card**:

```yaml
theme: nordic_warm            # the card
views:
  - id: night
    name: Night
    theme: midnight_purple    # while this view is showing
area_styles:
  Bílskúr:
    theme: dark_industrial    # this room, in every view
```

Both take **presets only**. `custom` means "the colours in `style` *are* the
palette"; a room has no `style` of its own, and a view's `style` holds only a
small chrome subset rather than a full palette, so `custom` at either layer is
ignored and the next layer up applies.

They differ in reach, because reach is what the DOM allows:

- A **view theme** re-bases the whole card, header included. It outranks the
  card-level palette colours in `style` — a view is the more specific layer — the
  same way picking a theme in the editor clears them. Non-colour keys in `style`
  (radius, gap, fonts, sizes, header geometry) are untouched.
- A **room theme** repaints what the room's container encloses: the room block's
  background, tiles, text, accent, online/offline/power and the room header — 15
  of the 19 palette keys. Only the four `header_*` keys are skipped; they
  describe the *card's* header, which sits outside every room. A room's
  individual colour fields (`bgColor`, `accentColor`, `tileBgColor`, …) still
  override its theme key by key.

### `style` — global tokens

| Group | Keys |
|---|---|
| Brand | `accent_color`, `area_header_color` |
| Text | `text_primary`, `text_secondary`, `text_muted`, `font_family`, `text_size_scale` |
| Status | `online_color`, `offline_color`, `power_color` |
| Card | `card_bg`, `card_radius` |
| Tiles | `tile_bg`, `tile_border`, `tile_border_width`, `tile_radius`, `tile_gap`, `tile_box_shadow`, `tile_hover_bg`, `tile_hover_shadow`, `tile_sensor_bg`, `tile_exp_bg`, `tile_bg_image`, `tile_bg_image_size` |
| Header | `header_bg`, `header_bg2`, `header_text_color`, `header_orb_color`, `header_icon`, `header_title_size`, `header_radius`, `header_padding`, `header_border_color`, `header_border_width`, `header_stat_online`, `header_stat_power`, `header_stat_offline` |
| Buttons | `button_shape` (`pill`/`rect`/`square`/`circle`), `button_variant` (`fill`/`outline`/`ghost`), `button_size` (`sm`/`md`/`lg`) |

### `area_styles` — per room

```yaml
area_styles:
  Living Room:
    columns: 4
    tileGap: 12
    headerBgColor: "#1a1a2e"
    headerBgColor2: "#0f3460"
    textColor: "#c98a63"
    header_chips: [power, energy, temperature]
    energy_period: today
    bg_image: /local/rooms/living.jpg
    bg_image_mode: ambient
```

| Key | Type | Description |
|---|---|---|
| `columns` | number | Tile columns in this room |
| `theme` | preset name | Per-room theme — see *Per-view and per-room themes* above |
| `tile_layout` | block[] | Block order/visibility for adaptive tiles in this room |
| `tile_size` | `sm` \| `md` \| `lg` | Tile size for this room |
| `bgColor` | string | Room block background |
| `bgOpacity` | number | Room block background opacity, 0–100 (default 100) — of `bgColor`, or of the room theme's card background when that is unset, so the room can sit translucently over the card's backdrop |
| `bg_image` | string | Room backdrop photo (URL, `/local/…` or data URL) |
| `bg_image_size` | `cover` \| `contain` \| `stretch` | How it fits |
| `bg_image_mode` | `sharp` \| `ambient` | `ambient` blurs and darkens it so tiles stay readable |
| `bg_image_pos` | `top` \| `center` \| `bottom` | Which band shows when cropped |
| `borderColor`, `borderWidth`, `borderRadius`, `borderStyle` | | Room block border |
| `headerBgColor`, `headerBgColor2`, `headerBgDir` | string | Room header gradient |
| `headerTextColor`, `textColor` | string | Room header text |
| `fontSize`, `fontWeight`, `fontStyle` | | Room header typography |
| `tileBgColor`, `tileBorderColor`, `tileTextColor`, `tileOpacity`, `tileBorderRadius`, `tileGap` | | Tiles in this room |
| `accentColor` | string | Accent for tiles in this room |
| `boxShadow` | `none` \| `soft` \| `medium` \| `strong` | Room block shadow |
| `tile_style`, `power_monitor_variant` | | Tile style for this room |
| `buttonShape`, `buttonVariant`, `buttonSize` | | ON/OFF button style |
| `sensors` | string[] | Chip whitelist for tiles in this room |
| `header_chips` | string[] | Room header summary chips — `power`, `energy`, `voltage`, `current`, `temperature`, `humidity`, `co2`, `illuminance`, `battery`, `rssi`. Default: power, energy, voltage, current, temperature. Only chips whose sensor exists in the room render |
| `show_graphs` | boolean | Sparkline override |
| `elements` | map | Per-element visibility for the tile style (visible unless the element declares `def: false`, like `header_chips`) |
| `energy_period` | EnergyPeriod | Energy window for this room |

In the editor these live in **Design → pick the room as scope**: the settings
with a ladder appear as the usual family rows, and the room-only ones (backdrop
photo, tile gap, room-block colours, room header, header chips, button shapes)
sit in a **Room chrome — this room only** block beneath them.

### `device_styles` — per device, keyed by `device_id`

| Key | Description |
|---|---|
| `profile` | Override the auto-detected device type |
| `color` | Accent colour |
| `tile_style`, `power_monitor_variant` | Tile layout for this device |
| `tile_layout` | Block order/visibility (style `default`) |
| `elements` | Per-element visibility for the chosen style |
| `energy_period` | Energy window for this device |
| `sensors` | Chip whitelist |
| `show_graphs` | Sparkline override |
| `bg_image`, `bg_image_size` | Per-tile backdrop photo |
| `tile_icon`, `tile_icon_off`, `tile_icon_speed`, `tile_icon_size` | Animated tile icon per state; speed and size are multipliers on the default (1) |
| `entity_animations` | Per-entity ON/OFF icon + `speed` + `size`, keyed by entity_id |
| `energy_period`, `energy_entity` | Energy window / stand-in meter for this device |
| `extra_sensors` | Sensor entities from other devices shown on this tile as its own — see below |
| `input_actions` | What tapping an input channel runs — see below |
| `confirm_off` | `true` asks before switching this device off (never before switching it on) — for a freezer, a server, the router. Device-only. Covers every tile style, the relay rows and the detail sheet, not a native control drawn by `delegate_controls` |

#### `extra_sensors` — borrow a reading from another device

A Wall Display XL has an ambient-light sensor but no temperature or humidity
sensor; the room's readings come from a BLU H&T next to it. `extra_sensors`
lists sensor entities that live on other devices and shows them on this tile as
if the device reported them — in the chips, the graphs, the gauge rings, the
sensor card and the detail sheet (where they are marked "from <device>"). The
lender keeps showing them too.

```yaml
device_styles:
  af4740ba7641367eaf5d135d2eaebec4:   # Display Forstofa (Wall Display XL)
    extra_sensors:
      - sensor.shelly_blu_ht_cfb7_temperature
      - sensor.shelly_blu_ht_cfb7_humidity
```

In the editor: Design → the device → **Extra sensors**. Borrowed entities do
not count toward the device's online state or faults.

#### `input_actions` — make i3/i4 channels do something

Input-only hardware (Shelly i3, i4, UNI) has no output: nothing in HA can make it
emit a press, so the card cannot "push" a channel for you. Instead, assign each
channel the action its physical button is wired to and the tile row becomes a
button that runs it. Keys are the channel's `entity_id` (what the editor writes);
a bare channel number also works in hand-written YAML.

**Which one do I want?** The card only reacts to taps on the screen — it cannot
give the wall button a job. When you press the real i4, either the Shelly's own
device-side action/script or a Home Assistant automation has to turn that into
"light on". So there are two setups:

- **No automation.** Shelly's own wiring handles the wall; the card handles the
  screen with `toggle` (or `perform-action`) plus `hold_action: { action: dim }`.
  Two separate paths driving the same light, nothing to build in HA.
- **An automation already reacts to the button.** Use `action: press` below. The
  tile fires the same event the wall button fires, the automation runs, and one
  place defines what the button does.

A relay with its own output (a 1PM, a Dimmer) needs neither: its input toggles
its own relay by default.

```yaml
device_styles:
  0123456789abcdef0123456789abcdef:   # the device's device_id
    input_actions:
      event.shelly_i4_channel_1:
        action: perform-action        # runs a script, scene, or any service
        perform_action: script.garage_lights
      event.shelly_i4_channel_2:
        action: toggle                # homeassistant.toggle on one entity
        entity: light.garage_ceiling
        label: Ceiling                # optional — defaults to the target's name
      event.shelly_i4_channel_3:
        action: more-info             # open the HA dialog (defaults to the channel)
```

`action: none` (or no entry) leaves the row as a read-only status row: name, last
event type, and how long ago it fired.

#### `action: press` — replay the press, keep your automations

If automations already react to the button, do not wire the light a second time:
`press` fires the same `shelly.click` event the integration fires for a real
push, with the same `device_id`, `channel` and `click_type`, so every automation
with a Shelly button device trigger ("Button 3 single push") runs unchanged. A
tap replays a single push; `hold_action: { action: press }` replays a long push
and `double_tap_action: { action: press }` a double push.

```yaml
      event.shellyplusi4_aabbccddeeff_input_3:
        action: press
        hold_action: { action: press }
```

The button number comes from the entity registry, so a renamed input still maps
to the right trigger; `channel: 3` overrides it if a model counts differently.
Two limits: automations that trigger on the `event.*` entity itself (an
`event.received` or state trigger) do not see a replayed press, because that
entity is fed by the device rather than the event bus — and firing events needs
an admin login, so a non-admin dashboard user gets a notice instead.

`entity` also takes a list, so one channel can drive several targets:
`entity: [light.wled_segment_1, light.wled]`. A `dim` hold seeds its ramp from
the first entity's brightness, so multiple lights converge to a common level on
the first hold rather than each ramping from its own.

`select_chip` puts a second, dropdown chip on the row listing a `select`
entity's options — for whatever a third gesture used to do at the wall, since a
tile row only has tap and hold:

```yaml
      event.shellyplusi4_aabbccddeeff_input_3:
        action: toggle
        entity: [light.wled_segment_1, light.wled]
        label: TV Room
        hold_action: { action: dim }
        select_chip:
          entity: select.wled_preset
```

The chip reads `<name>: <current option>` — "Preset: Boot master on" — where
the name is the select entity's own, minus its device's name. Set
`select_chip.label` to rename it, or to `''` to show only the option.

`double_tap_action` mirrors a double push — Shelly's own dimmer script uses
double = on at 100%. It takes the same shape as `hold_action` minus `dim`.
Configuring one delays that channel's single tap by ~250ms so the card can tell
the two apart; channels without one keep firing instantly.

`hold_action` mirrors a wall switch's long press. `action: dim` ramps the target
light while the row is held and alternates direction between holds — hold to
brighten, release, hold again to darken — matching how a Shelly-linked dimmer
behaves at the wall. `step` (% of full, default 5) and `interval` (ms, default
200) tune the ramp; `entity` defaults to the tap action's target.

```yaml
      event.shelly_i4_channel_4:
        action: toggle
        entity: light.bedroom
        label: Bedroom
        hold_action:
          action: dim
          entity: light.bedroom
```

### The rest of the cascade

- **`profile_styles`** — keyed by profile (`relay`, `dimmer`, …): "all relays", one
  rung below `device_styles`. Accepts `theme`, `color`, `tile_style`,
  `power_monitor_variant`, `tile_layout`, `sensors`, `show_graphs`, `elements`,
  `energy_period` and `design` — the rest of the per-device keys are not read at
  this layer.
- **`style_presets`** — keyed by tile style: defaults for every tile rendered in
  that style (`variant`, `sensors`, `tile_layout`, `elements`).
- **`custom_styles`** — your saved named styles, assigned with `tile_style: custom:<key>`.

Full order: `device_styles` → `profile_styles` → `area_styles` → `views[i]` →
`custom_styles` → `style_presets` → top-level → built-in profile default. A view
is a full Tile-family rung: it can carry `theme`, `tile_style`,
`power_monitor_variant`, `tile_layout`, `sensors`, `elements`, `show_graphs`,
`energy_period`, `design` — plus the Container keys (`columns`, `tile_size`, `tile_gap`,
`sort_by`) and a `style` sub-object with the card-chrome colours (see the family
table above).

Note on `style_presets[<style>].elements`: this is where the editor's **Global**
scope writes its element toggles — the card-wide rung of the elements ladder.
(Older configs that carried a stray top-level `elements` key are migrated into
the right preset automatically.)

---

## Designer

The designer builds a [design](#designs) by dragging parts onto a real tile,
instead of writing YAML. Open the card's editor, go to the **Design** tab and press
**◇ Design tiles** (it is at the top of the tab, whatever the scope). The designer
opens over the whole screen; Close or Escape leaves it, and it asks first when
something is not saved.

![The tile designer: the parts on the left, the tile being built in the middle with its outline and settings, and the same design previewed on three devices on the right](docs/images/screenshots/11-designer.png)

- **New design** asks for a name and the kinds of device it is for (only kinds you
  have can be picked), and starts from *Simple* (the name and, where there is one,
  a switch, with a brightness slider under them for lights that dim) or *Blank*. The tile stacks its parts top to bottom: a part added to
  it goes under what is there, and a **Row** is one more line of parts side by
  side. A **Grid** lays its parts out in columns (two to start; 1–6 in its
  settings), filling each line before the next. A third start, *Canvas*, makes
  the tile a grid of cells (see "A canvas" below) with the name, a switch beside
  it, a brightness slider under them for lights that dim and a power reading
  under that for devices that measure it.
- **A canvas design** shows its cells as dots over the tile, and room under the
  last row to drop a part on a new one. Drag a part onto the tile and it lands at
  its usual size (text 8 × 1 cells, a value or Label 4 × 1, a switch 3 × 2, a
  slider or bar 12 × 2, an icon 2 × 2, a Row, Column, Grid or Per channel block
  6 × 4), centred on the column under the pointer with its top on the row under
  it, and kept inside the 12 columns — so a slider lands across the whole width
  wherever you let go. A tap puts it at the first free place; with a Row, Column,
  Grid or Per channel block selected (or a part in one) it goes into that block
  instead. The amber box shows the cells it will take and turns red where another
  part is in the way, with the reason under the tile. Drag a part to move it (one
  undo step; dragged against an edge it stops there), or
  use the outline's four move buttons (one cell left, right, up or down) or the
  **Column** and **Row** fields in its settings. A part dropped on a Row, Column,
  Grid or Per channel block on the canvas goes inside it. The outline lists the
  parts in reading order, and there is no Space: an empty cell is the space.
  The selected part has a handle on each corner: drag one to make the part
  bigger or smaller in whole cells while the opposite corner stays put (at least
  one cell; over another part the outline stops at the last size that fits, and
  letting go there keeps that size). Without a pointer, with the tile or the
  part's outline row focused, an arrow key moves it a cell and Shift with an
  arrow makes it a cell wider, narrower, higher or lower; its settings have
  **Width** and **Height** too. Each change is one undo step and is said under
  the tile ("Name is now 6 wide, 2 high"). A handle reaches into the part by at
  most a quarter of its size, so pressing the middle of even a one-cell part
  moves it. Preview shows a canvas design on one more tile, 150 px wide, so the
  narrow case is seen before publishing, and under it names up to three
  switches or sliders drawn under 24 px high there — "On a tile this narrow,
  Switch is 16 px high: hard to press." A switch keeps its shape, so a wide, low
  box gives a low switch; a Per channel block shares its height among the
  channels. It is advice, nothing is refused.
- **The workbench.** Drag a part from the list on the left onto the tile; an amber
  line shows where it will land. Drag a part of the tile to move it, select it to
  change it on the right, and remove it with Delete or Backspace (while the
  outline, the breadcrumb or the tile has focus), the selected outline row's
  **Remove** button or **Remove part** at the end of its settings. Ctrl+Z undoes
  and Ctrl+Y (or Ctrl+Shift+Z) redoes. Each edit is said quietly under the tile
  for a screen reader ("Room added to Row", "Moved up", "Room removed"), in the
  same place a refused move gives its reason. A row, column or grid, and the tile itself, has a **Direction**: *Side by
  side*, *Stacked* or *Grid* — a design made as one long line is fixed by setting its tile to
  Stacked. The outline on the right reaches every part from the keyboard: Enter on a
  part in the list adds it; with a part selected, **Alt+↑ / Alt+↓** move it among
  its neighbours, **Alt+←** moves it out of the row, column, grid or Per channel
  block it is in, to just after it, and **Alt+→** into the row, column, grid or Per
  channel block beside it (the one before it, at its end; else the one after it, at
  its start). The selected outline row shows the same four moves as buttons, and
  Remove, on every screen size, each named for where the part goes ("Move Name out
  of Row") — the way to move a part without a keyboard, and to move a Space, which
  draws nothing in a column. One that cannot act is greyed out but can still be
  reached with Tab, and pressing it says why.
  A row, column, grid or Per channel block a move leaves empty goes with it, and
  every move is one undo.
- **Show layout.** A checkbox beside the device picker, on until you turn it
  off (this browser remembers which). The workbench tile then outlines every
  Row, Column, Grid and Per channel block, with its name on its edge (*Grid · 2*
  for a two-column grid), and draws a dashed **+** where the next part can go:
  the end of a Row, the bottom of a Column, the next cell of a Grid, a new line
  at the bottom of the tile, and once in each channel of a Per channel block.
  To make room for them the workbench spaces the parts out a little, and says
  so under the tile ("Layout view adds space between parts. Preview shows the
  real tile."); the design itself, and what is saved or published, is never
  changed by it. Press a **+** (or reach it with Tab after the tile and press
  Enter) and the next parts you tap in Parts go there, one after another; a
  part that cannot go there (Per channel inside a Per channel block) is greyed
  out and says why when pressed. Selecting a part, Escape, or an undo that
  changes that container lets go of it. A part dragged onto a **+** lands
  there. While you drag a part, the outlines show even with the checkbox off,
  and a container that cannot take the part is dimmed. On a phone the **+** is
  at least 40 px.
- **The look.** A selected part has a **Colour** — a text, a value, an icon, a
  Label, a bar, a switch or a slider — and a row, column, grid, Per channel
  block or Label inside the tile a **Background**: a row of swatches, *Theme default*, the six
  theme colours (Accent, Text, Muted, Surface, Warning, OK, each drawn in your
  theme's real colour) and *Custom*, which opens the browser's colour picker and
  a hex field. The field takes `#rgb`, `#rrggbb` or `#rrggbbaa` (the last two
  digits are transparency), with or without the `#`; anything else writes
  nothing and says why. A colour already in a design (written in YAML) that is
  neither a theme colour nor a hex colour is drawn as none, and its hex field
  shows the text and why, so you can replace it. Dragging the colour picker recolours the tile as you go,
  and the whole pick is one undo. A text, a value and a Label have a **Weight**
  (Normal, Medium, Bold), and a value that reads something has **Show icon**: the
  reading's icon before its number. A switch has a **Shape** — *Switch*, *Round
  button* or *Pill* (the pill says On or Off; an input button, which is never
  on, is not offered *Pill*) — and a slider a **Thickness** —
  *Default* (the browser's own track), *Thin*, *Medium* or *Thick*.
- **The tile's own look.** With no part selected — or after pressing *Tile*,
  the first step of the breadcrumb above the tile, which then reads just *Tile* —
  the settings are the **Tile settings**: the tile's **Background** and **Accent** (the same swatches),
  **Corner radius** and **Padding** (0–32 px), **Minimum height** (0–400 px) and
  **Width in columns** (1–4; a tile two wide takes two cells of its room's grid).
  When the room has fewer columns than the width asks for, the line under it says
  so ("This room has 3 columns, so the tile is 3 wide here."). The workbench
  keeps drawing a wide tile one cell wide, for editing its inside, with a line
  under it ("On the dashboard this tile is 2 columns wide. See Preview."); the
  preview draws it across two columns, beside your other devices' tiles at one
  (a width of 3 or 4 shows as 2 there, as the card does at that width), and a
  caption above them names it ("Eldhús relay shows the width. The others are one
  column wide for comparison."). The tile size,
  columns and gap of the grid itself are the editor's Design tab's, not a
  design's. The *Tile* row of the outline still selects the tile's own column,
  for its Direction, Gap and alignment (and its Background only when it already
  has one, from YAML, so it can be changed or cleared). A number typed out of
  range is put back as the number written.
- **The preview** shows the design on a few of your own devices of those kinds —
  one of each channel count, and an unavailable one when there is one — and
  redraws with every change. **Pin a device** to add the one you care about. A
  device the design does not fit shows its normal tile, and the preview names it;
  with no device of those kinds it says "No device of this kind is on this
  dashboard." Nothing in the designer switches a device: the preview's controls work only
  while **Live controls** is on, and it says "Controls now switch real devices."
  for as long as it is. It is off again whenever the designer or another design
  is opened.
- **On a phone** (the designer narrower than 700 px, or shorter than 500 px — a
  phone on its side; a keyboard opening does not count, and nothing switches
  while you type) the top bar is two lines — back, the name and Save, then
  Publish and the rest, scrolling sideways and faded where it is cut — and the device
  picker and the tile stay at the top while the rest scrolls. Under them,
  **Parts · Outline · Settings · Preview** show one at a time: adding a part keeps
  you on Parts, tapping a part of the tile opens its Settings, and leaving the
  Preview tab turns Live controls off. The short line over the tabs hides the
  panels, to give the tile the screen: tap it or drag it down, and only the
  tabs stay, at the bottom; tap it, drag it up or tap a tab to bring the panels
  back. Live controls turns off while they are hidden. In Parts a swipe scrolls the list and a
  tap adds a part; to drag one onto the tile, hold it for a moment first (it
  lights up), then drag. Remove part in Settings takes you back to Outline. Turning
  the phone, or resizing the window across 700 px, keeps the selected part, the
  chosen device and the pins.

**What it can do so far.** The parts are a **Row**, a **Column**, a **Grid**, a
**Space**, **Per channel** (below), the name or the room as text, a reading as a
value (with its unit and size), a **bar** for
a reading with a natural range (power, brightness, humidity, battery, signal
strength, a cover's position) with its own Min and Max and a horizontal or
vertical Direction, an **icon** showing a state (on/off, battery, signal, online,
update), a **Label** with its own text or a reading, a **Switch**, an **Input
button** (for a device with inputs), and a slider for
brightness, a cover's position or a thermostat's temperature — each offered only
when the devices have the reading — with its own Min and Max (empty: 0–100, or
the thermostat's own range). A slider, a bar and a Space take the room their line
has spare. When the device on the workbench lacks a reading a part needs, the
card leaves that part out, and a line under the tile names the reading and the
parts. **Per channel** is a block whose parts the card draws once for every
channel of the device — a 2PM's two switches and their power, one under the
other in a column or side by side in a row — offered when the devices have
channels; a part inside it reads each channel in turn. A part outside it reads
the first channel unless its **Channel** setting picks another, and a device
with fewer channels leaves it out and the line under the tile says so ("…has no
channel 2"). A part moved into the block loses its own channel, and a block
cannot go inside another. `states` rules, and starting from one of the
built-in tiles are not in the designer yet: add them in YAML. A design that has
them still opens, and the designer keeps them.

**Private and published.** **Save** keeps a design private to you — in your Home
Assistant user data, or in this browser when that cannot be written — and no
dashboard sees it. **Publish** copies it into this card's `designs:`; like every
other edit in the dialog, a published design is **stored when the dashboard is
saved** — "Published. Choose where it is used with Use on, then press Save in the
card editor." The first publish opens Use on. Before it, Use on is greyed out
but still opens: its panel says "Publish first to choose where it is used." and
has a Publish button of its own. After that, **Update published copy** sends your later changes, and
**Unpublish** takes it off the card and out of every place it is used (your private
copy stays). When this dashboard holds a different design under the same id
(another card keeps its own there), the edit bar says so, and Update published
copy or Unpublish first asks: **Replace it**, **Publish as a new design** (beside
it, which stays as it is) or **Cancel**. **Delete** removes the private copy only, and only says so when it
could make sure: when Home Assistant cannot be reached or refuses, the designer says
"Could not delete it from your account. Try again.", and when this browser cannot
let go of its copy, "Could not delete it. Try again." — either way the design stays
in the list. **Open** on a design on this dashboard whose private copy
is not the same asks which to open — *Open your private copy* or *Open the
dashboard's version*; the second replaces the private copy only when you next save.
If the dashboard's edit dialog closes before then, the private copy is kept as it
was: nothing is saved if you changed nothing, and your changes are saved as a new
private design named "*name* (unsaved copy)". Otherwise, when the dialog closes
with the designer open, unsaved changes are saved to the private copy; nothing is
ever published that way.

**Use on** says where a published design draws: the whole card, a view, a room
(including the devices with no room) or one device. Each tick adds the design to
that layer's [`design`](#designs-and-design), after any design already there — a
layer can hold a list, and each tile draws the first design in its list that fits
it. A device the design does not fit keeps its normal tile, or the next design in
line. When a design earlier in a layer's list is for the same kinds of device, the
tick says **after** *its name*: the card tries that one first there, so the tick may
change nothing.

## Designs

A **design** is a tile layout you make once — in the [designer](#designer) or in
YAML — and give to every device of a kind. It is a small tree of nodes — rows, columns, a name, a number, a bar, a
switch — and each node reads a **role** (`power`, `brightness`, `state`…) instead
of an entity id. The card works out which entity plays that role on each device,
so one design covers a 1PM, a 2PM and a 4PM alike, and a light from any
integration. Use one when the built-in tile styles are close but not the tile you
want.

Build one in the [designer](#designer), or write it in YAML as below — the format
is the same, and YAML reaches the parts the designer does not have yet. The editor
also has a **Design** picker (Design tab → Tile, at any scope) once the card has at
least one design: it lists them, shows what the chosen one applies to and lists its
errors.

Three examples to copy, each a complete snippet with the `design:` line to go with it:

- [`docs/examples/design-light.yaml`](docs/examples/design-light.yaml) — a dimmer or
  RGB light: icon, name, brightness as a big number and a vertical brightness slider
- [`docs/examples/design-power-monitor.yaml`](docs/examples/design-power-monitor.yaml) —
  a relay or plug: name, then one row per channel with a switch, its power and a
  power bar
- [`docs/examples/design-wide-tile.yaml`](docs/examples/design-wide-tile.yaml) — a
  relay or plug two grid cells wide, with its own background, accent, corners and
  height (the `tile` block)

### `designs` and `design`

```yaml
designs:
  power_rows:
    name: Power per channel          # optional; the picker shows it
    applies_to: [relay, plug]        # optional; leave out (or empty) for every device type
    # own_only: true                 # optional; draw only on the device the named entities are on (needs a part with an entity)
    root:
      type: column
      children:
        - { type: text, source: name }
        - type: each
          of: channels
          children:
            - type: row
              children:
                - { type: toggle, role: state }
                - { type: value, role: power }
                - { type: bar, role: power, max: 2300 }
    states:
      - when: { role: power, above: 1500 }
        style: { color: warn }

design: power_rows                   # every tile on the card
```

`designs` is a map of id → design. `design: <id>` picks one, and it sits on the same
ladder as every other tile setting: **device** (`device_styles`) → **type**
(`profile_styles`) → **room** (`area_styles`) → **view** → **card**.

Any layer can also hold a **list**, so one card-wide line covers a mixed fleet:

```yaml
design: [light_slider, power_rows]   # dimmers take the first, relays the second
area_styles:
  Stofa: { design: none }            # this room draws normal tiles
```

A tile tries the designs most specific layer first, and each list in its own
order, and draws the **first one that fits it**. A design that does not fit — its
`applies_to` leaves the device's type out, it has `own_only: true` and an
`entity` it names is on another device (or the device holds none of them), or it
binds nothing on that device — is
skipped and the lookup goes on outward, as is an id that is not under `designs`.
`none` stops the lookup where it stands: ids before it in the same list are still
tried, nothing after it or further out is. With nothing left the tile draws
normally. An id listed at two layers is tried once, at the more specific one.

### Nodes

| Node | What it draws |
|---|---|
| `row`, `column` | Children side by side, or stacked |
| `grid` | Children in `columns` equal columns (1–6) |
| `each` | Its children, repeated once per channel (`of: channels`) |
| `text` | A `source` — `name`, `area` or `model` — or your own `text` |
| `icon` | An icon that follows the role (on/off), or a generic one for a fixed `entity` |
| `value` | A reading as text, with an optional `unit`; `icon: true` draws the role's icon before it (a `role` only — a fixed `entity` has no role icon) |
| `bar` | A reading as a bar, between `min` (default 0) and `max` (default 100); `orientation: vertical` stands it up |
| `badge` | A pill with your `text`, or the role's reading (`online` gives Online / Offline); in a `grid` it keeps its text's width rather than filling the cell |
| `toggle` | A switch bound to the `state` role (turns it on/off) or `input` (presses the input, as tapping it on the input tile does); or a fixed `entity` of a domain it can switch — `light`, `switch`, `fan`, `input_boolean`, `valve`. `shape` sets its look: `switch` (the default), `button` (a round power button, filled when on) or `pill` (the On / Off word, in the dashboard's language). An `input` toggle shaped `button` or `pill` is momentary and never shows as on. `size` scales every shape |
| `slider` | A slider bound to `brightness`, `cover` or `climate` (a role only, never a fixed `entity`); `min` / `max` set its range and `orientation: vertical` stands it up; `thickness: s`, `m` or `l` draws its own track, 4, 8 or 14 px thick, with a thumb to match, in the slider's colour (without it the browser's own slider) |
| `spacer` | Flexible empty space |
| `canvas` | The whole tile as a grid of square cells, each part placed by `at` — see below; root only |

Without `min` / `max`, a `brightness` or `cover` slider runs 0–100 in steps of 1,
and a `climate` slider uses the thermostat's own `min_temp`, `max_temp` and
`target_temp_step` (4–30 °C in steps of 0.5 if it reports none, as the normal
thermostat tile does). A brightness slider dragged to 0 sets 1 % — like the normal
light tile's slider, it dims and never switches off; bind a `toggle` for that.
`min` must be below `max`; on a bar, or a brightness or cover slider, a `min`
given alone must be below 100 and a `max` given alone above 0, the other end's
default (a climate slider's other end is its thermostat's). Readings that are words — On / Off, Open / Closed,
Online / Offline, Up to date — are in the dashboard's language.

A leaf reads either a `role` or a fixed `entity: light.stofa_lampi`, not both. A
fixed entity is drawn even when it is missing (as `—`); a role the device does not
have drops the node instead. An `entity` is a whole entity id (`sensor.stofa_hiti`).
Every key must be one the format has: a misspelt key
(`orientaton`) is an error that names it, on a node, a state, the `tile` block or
the design itself, and so is a key on a node that does not read it — `row has no
entity`, `value has no min`, `toggle has no unit`.

### A canvas: parts placed on cells

Instead of rows and columns, a design's root can be a `canvas`: the tile as 12
columns of square cells, with each part put where you want it.

```yaml
designs:
  dimmer:
    name: Dimmer
    root:
      type: canvas
      children:
        - { type: text, source: name, at: { x: 1, y: 1, w: 9, h: 1 } }
        - { type: toggle, role: state, at: { x: 10, y: 1, w: 3, h: 2 } }
        - { type: slider, role: brightness, at: { x: 1, y: 3, w: 12, h: 2 } }
        - { type: value, role: power, at: { x: 1, y: 5, w: 5, h: 1 } }
```

- Every part on a canvas has `at`: `x` and `y` are the column and row of its top
  left cell, counting from 1, and `w` and `h` its width and height in cells. Whole
  numbers; `x` 1–12 and the part ends by column 12, `y` 1–48 and it ends by row 48.
  Two parts cannot share a cell. `at` anywhere else is an error.
- The cells are as tall as they are wide and grow with the tile, so a design keeps
  its proportions on a narrow wall-panel tile and on a wide desktop one. The canvas
  is as tall as the lowest row any part reaches (at least 4 rows).
- A part fills its box: text, a value and a badge are one line at about 60 % of the
  box's height, never under 10 px, cut with an ellipsis when longer (`size` is not
  used here), so one row is the height for ordinary text; an icon is the smaller of the box's width and height; a switch is as
  tall as its box, or as wide in a narrow one; a bar fills its box; a slider is as
  long as its box. A switch or slider on a canvas has no 40 px minimum — the box
  decides, so give controls two cells' height. A tap on the empty part of a wide
  switch's box opens the device, as a tap anywhere else on the tile does.
- Parts are drawn in reading order — row by row, left to right — so the keyboard
  and a screen reader go the way the eye does, whatever order you list them in.
- A `row`, `column`, `grid` or `each` placed on a canvas is one box, and inside it
  everything is laid out as anywhere else. An `each` stacks its repeats in equal
  shares of its box and clips what does not fit, so the tile is the same height
  whatever the device's channel count.
- A part a device cannot draw leaves its cells empty: nothing moves and the tile is
  the same height on every device.
- A `canvas` is only ever the root. It takes `padding` and `background`; it has no
  `gap`, `align` or `justify`, since the cells place the parts. A `spacer` is not
  used on a canvas: an empty cell is the space.
- The designer makes canvas designs too: New design's *Canvas* start, then
  placing, moving and sizing parts on the cells.

### Roles

Roles that belong to the **whole device**:

| Role | Reads |
|---|---|
| `battery` | The device's battery sensor reading lowest — the one Needs attention judges |
| `signal`, `temperature`, `humidity` | The device's sensor of that device class |
| `online` | Whether the device is reachable — Online or Offline |
| `update` | The device's update entity — never a beta-firmware one unless `include_beta_updates`, as in Needs attention: the new version when there is one, else "Up to date" |

Roles a device has **once per channel**:

| Role | Reads |
|---|---|
| `state` | A light or switch being on or off, or a valve open or closed |
| `power`, `energy` | That channel's power and energy sensors |
| `brightness` | A dimmable light's brightness, 0–100 % |
| `cover` | A cover's position |
| `climate` | A thermostat's target temperature |
| `input` | An input channel — on an i3, i4 or UNI, one per input |

### Channels: `each` and `channel`

A device's channels are its lights, switches, covers, valves and thermostats: lights
first, then relay-shaped switches (`…_switch_0`, `…_relay`, `…_output`), then the
rest, each group in the order Home Assistant registered the entities — normally
channel 0 first, and that order survives renaming an entity. Channel 1 is normally the
entity the normal tile treats as the device's on/off (an input-only device has one
channel per input). On a channel
role, `channel: 2` means the second channel, counting from 1; without it a node
reads channel 1. `each` with `of: channels` repeats its children once per channel
and each repeat reads its own channel, so one `each` holding a `toggle` and a
`value` draws a row per relay on a 1PM, a 2PM or a 4PM. In a row or grid the
repeats sit side by side, in a column they stack. `channel` is not allowed inside an
`each`, and an `each` cannot sit inside another `each`. A channel the device does
not have drops its nodes, and a row left empty drops with them.

### `states`

`states` restyles a design while a role reads a certain way. Each entry is a `when`
— a `role`, optionally a `channel`, and `is`, `above` or `below` — and a `style`.
`is` compares the entity's own state (`"on"`, `"off"`, `"unavailable"`, …) and takes
a word or a list of words; **quote `"on"` and `"off"`**, because a bare `on` is
`true` to a YAML 1.1 reader. A valve's states are `"open"` and `"closed"`, so
`is: "on"` never matches one; `online` has no entity and compares as `"on"` /
`"off"`. `above` and `below` compare the number the role reads (watts, percent).

When a state matches, its style lands in two places and nowhere else:

- **the tile as a whole** — the design's outermost frame, judged on the role's
  channel 1 unless `when` names a channel, with every matching state merged in
  order, the later winning;
- **every leaf bound to that same role** — a `value`, `icon`, `bar`, `badge`,
  `toggle` or `slider`, or a `text` given a `role` — (and that channel, if `when`
  names one) **whose own reading matches** — so inside an `each`, each channel is
  coloured by its own power. A `color` reaches a bar's fill, an on toggle and a
  slider as well as text.

Rows, columns and nodes bound to other roles keep their own style.

### Style

A node and a state may carry these and nothing else:

| Key | Values |
|---|---|
| `color`, `background` | A token — `accent`, `text`, `muted`, `surface`, `warn`, `ok` — or a hex colour: `#rgb`, `#rrggbb` or `#rrggbbaa` |
| `gap`, `padding` | 0–32 (px) |
| `align`, `justify` | `align`: `start`, `center`, `end`, `stretch`; `justify`: `start`, `center`, `end`, `between` |
| `size` | `xs`, `s`, `m`, `l`, `xl` |
| `weight` | `normal`, `medium`, `bold` (400, 500, 700) |
| `grow` | 0–4: how much of the spare room the node takes |

A token follows the theme: `accent` is the
theme accent, `text` and `muted` are the primary and secondary text, `surface` is the
fill sensor chips use, `warn` is the alert colour the offline dot uses and `ok` is
the online colour. A hex colour (`"#38d9c0"`, `"#abc"`, `"#38d9c080"` with alpha —
quote it, or YAML reads `#` as a comment) stays that colour whatever the theme. Nothing
else is a colour: no names (`red`), no `rgb(…)`, no spaces. A colour cannot hide what
the card draws on every tile: the focus ring and the offline dimming stay.

### The tile: `tile`

A design's optional `tile` block sets the look of the tile itself, for the tiles
that draw this design and no others — the design wins over the theme there:

```yaml
designs:
  wide_relay:
    tile:
      background: "#1b2a3a"   # the tile's background
      accent: "#e0a030"       # its accent: a toggle, bar or slider inside follows it
      radius: 18              # corner radius, 0–32 (px)
      padding: 16             # inner padding, 0–32 (px)
      min_height: 120         # minimum height, 0–400 (px)
      span: 2                 # grid cells wide, 1–4
    root:                     # what the tile shows: see the nodes above
      type: row
      style: { gap: 12, align: center }
      children:
        - { type: text, source: name, style: { grow: 1 } }
        - { type: toggle, role: state }
```

`background` and `accent` take the same colours as Style above. A 6-digit hex
accent also sets the tile's glow. A `device_styles` `color` still draws its border
over the design's look.

`span` only asks for more cells. It is never more than the room's `columns`, so a
3-column room never gets span 4. It is at most 2 on a card 600 px wide or less and
1 at 380 px or less. The Favourites strip ignores it. A wide tile that does not fit
the cells left in a row starts the next row, and the tiles keep their order, so a
row can end with a gap. The `tile` block cannot set the grid's tile size, columns
or gap, the theme or anything in the room, and a tile whose design is skipped or
does not fit draws none of it.

### The look, all in one design

Every look setting at once — the same ones the designer's Colour, Weight, Show
icon, Shape, Thickness and Tile settings write:

```yaml
designs:
  badherbergi:
    name: Baðherbergi
    applies_to: [dimmer]
    tile: { background: "#14202b", accent: "#2bb5a0", radius: 20, padding: 14, span: 2 }
    root:
      type: column
      style: { gap: 8 }
      children:
        - type: row
          style: { align: center, gap: 8 }
          children:
            - { type: text, source: name, style: { grow: 1, weight: medium } }
            - { type: toggle, role: state, shape: button }
        - { type: value, role: power, icon: true, style: { color: "#2bb5a0", weight: bold, size: l } }
        - { type: slider, role: brightness, thickness: l }
        - type: grid
          columns: 2
          style: { gap: 8 }
          children:
            - { type: badge, text: Sturta, style: { background: surface } }
```

### Limits, and when a design does not apply

A design may be 12 levels deep and 200 nodes in all, with at most 50 `states`,
20 words in one `when.is` and an `applies_to` no longer than the list of device
types (`MAX_DESIGN_STATES`, `MAX_WHEN_IS`, `MAX_APPLIES_TO`). `own_only: true`
needs a part that reads an `entity`; without one it is an error.

- **It does not fit this device** — the device's type is not in a non-empty
  `applies_to`, none of its roles exist on the device, or nothing is left to draw:
  it is skipped, silently, and the tile takes the next design in line or its normal
  look. The Conflicts panel does say so when a type or a device picks a design whose
  `applies_to` leaves it out.
- **It has a mistake** — a misspelt role or key, a `toggle` on the wrong role, a
  control that drives nothing, `min` not below `max`, too many levels: every tile
  that reaches it shows the device's name and the first few errors with the path to
  the offending line, until it is fixed. If its `applies_to` is itself correct, the
  types it leaves out skip it as usual, so a broken light design does not take over
  your relays. The editor's Conflicts panel and picker list the errors too.
- **It is called `none`** — `design: none` means "no design", so a design with that
  id can never be picked; the Conflicts panel says so.
- **`design` names an id that is not under `designs`** — it is skipped, like a
  design that does not fit. The Conflicts panel says so; the picker flags it too
  when the layer names that one id, but not when the id sits inside a list.

A design fills the **inside** of the tile, plus what its `tile` block sets. The
rest of the tile — its size, tapping it to open the device, long-press, the focus
ring and the dimmed look of an offline device — stays the card's.

### Special tiles: a tile of its own

A design with `free: true` is a **free tile**: it belongs to no device, so it can
mix readings and switches from anywhere in Home Assistant — a device the card does
not show, a helper that is on no device. List it under `special_tiles` and it is
drawn in a **Special tiles** section of its own (Icelandic: *Sérflísar*), after
Favourites and before the rooms. The tile designer makes and places one: New
design → **Free tile**, then **Publish**, then **Show on dashboard** → *Show in
Special tiles*. Unpublishing it takes it out of Special tiles too. Its readings
and switches come from **Add from a device** at the end of Parts: search for any
device in Home Assistant (the ones this card does not show included, and *Not on
a device* for helpers), choose it, and tap or drag its readings and switches onto
the tile. **Add with name** puts each one's name beside it, and **Include device
name** starts that name with the device's ("Veðurstöð Hiti"). A chosen device
also lists its **Buttons** (a light, switch, helper, fan, scene, thermostat or
script to press; a light that dims also dims on hold), **Sliders** (one per
thing a light or fan can set — brightness, warm–cool, colour, saturation, white,
a fan's speed) and **Thermostats** (a stepper with − and +). Select one to set
its name (up to 60 characters), icon, look, a light's effect (a button with an
effect does not dim on hold), a fan's cycling through its speeds, or what a
slider sets. Only a thermostat with one setpoint is listed. In YAML they are
written by `entity`, as below.

```yaml
special_tiles:
  - design: uti
special_tiles_title: Úti og inni      # optional; the default is "Special tiles"
designs:
  uti:
    name: Úti
    free: true
    tile: { span: 2 }
    root:
      type: column
      style: { gap: 6 }
      children:
        - { type: text, text: Úti, style: { size: m } }
        - type: row
          style: { gap: 8, align: center }
          children:
            - { type: value, entity: sensor.vedurstod_hiti }
            - { type: badge, text: Gestir }
            - { type: toggle, entity: input_boolean.gestir }
```

- **What it may hold**: rows, columns, grids or a canvas, spaces, `text` with its
  own `text`, and `value`, `bar`, `toggle` (light, switch, fan, input_boolean,
  valve) and `badge` with a fixed `entity` — a badge may have its own `text`
  instead; and the `button`, `stepper` and `slider` with `of` below. Anything
  that reads a device is refused by name: a `role`, a `channel`, a text's
  `source`, any other `slider`, an `icon`, an `each`, `states`, `applies_to` and
  `own_only`.
- **Where it shows**: on a card without views, always; in a view only when that
  view has `show_special: true` (the Views tab's **Show Special tiles section**
  switch), as `show_favourites` does Favourites; never in a
  glance view. A view that filters every device out, or a card with no devices at
  all, still draws its free tiles.
- **The tile**: it has no tap, long-press or focus of its own and never dims as
  offline; its switches work as on any designed tile. The `tile` block applies,
  `span` included (the grid's columns: view → card).
- **When it does not draw**: an id that is missing, or that names a design without
  `free: true`, draws nothing, and the Conflicts panel says so. A free design with
  a mistake draws its error tile in Special tiles. A free design named at a device,
  type, room, view or the card's `design` is skipped on every device tile, valid or
  not, and the Design picker does not offer one. The same id may be listed twice.
  Each entry is `- design: <id>`: a bare `- uti`, an entry without `design`, or a
  `special_tiles` that is not a list draws nothing, and the Conflicts panel says
  how to write it — as it does when the card has views and none of them shows
  Special tiles.

#### Buttons, a warm–cool slider and a stepper on a free tile

Three parts made for a wall: big buttons, the white scale of a light and a
thermostat's setpoint. YAML only for now.

```yaml
designs:
  stofa:
    name: Stofa
    free: true
    root:
      type: canvas
      children:
        - { type: button, entity: light.stofa_loft, dim: true, at: { x: 1, y: 1, w: 4, h: 3 } }
        - { type: button, entity: scene.stofa_kvold, name: Kvöld, icon: mdi:weather-night, at: { x: 5, y: 1, w: 4, h: 3 } }
        - { type: button, entity: switch.herbergi_golfhiti, look: heat, at: { x: 9, y: 1, w: 4, h: 3 } }
        - { type: slider, of: color_temp, entity: light.stofa_loft, at: { x: 1, y: 4, w: 12, h: 1 } }
        - { type: stepper, entity: climate.herbergi_ofn, at: { x: 1, y: 5, w: 12, h: 2 } }
```

- **`button`** — a light, switch, input_boolean, fan, scene or climate. A tap
  turns it on or off (a scene: turns it on; a climate: on or off). It shows its
  name, an icon and On / Off, or a dimmable light's brightness, amber while on;
  `look: heat` draws it blue, red while heating. `name` and `icon` override the
  entity's. With `dim: true` on a dimmable light, press and hold (0.4 s), then
  drag up or down to dim; a quick swipe still scrolls the page. On a canvas, a
  button at least twice as wide as it is high (a lone light across a panel) is
  dragged left to right instead, and its fill grows from the left (from the
  right on a right-to-left page). Arrow keys dim it too, on either shape (Right
  and Up brighter), Enter and Space press it. An unavailable one reads Offline and cannot
  be pressed. A button that would turn off something on a device with
  `confirm_off` asks first, as the device's tile does.
- **`slider` with `of: color_temp`** — a light's warm–cool scale, in steps of
  50 K over the light's own range, its two ends included (a 2202–6535 K light
  goes 2202, 2250 … 6500, 6535); not drawn on a light without one. `of:
  brightness` is its brightness.
- **`stepper`** — a thermostat: − and + by its own step (0.5° when it names
  none), the setpoint between them and the temperature now beside it.

What a press asked for shows at once and stays for 4 s, or until Home Assistant
reports it. Nothing is called from the tile designer's previews unless Live
controls is on.

#### House info on a free tile

A value or a Label on a free tile can show a fact about the house instead of an
entity: `info:` and one of these items. The card works it out with the same
counting the rest of the dashboard uses (the Lights chip, Needs attention, the
glance view), over the devices on the card — after the card-wide room and device
filters, never a view's.

| `info` | Shows | `area` | `show: list` |
|---|---|---|---|
| `lights_on` | lights on, as the Lights chip counts them (`light_labels`, `light_entities`) | ✓ | ✓ |
| `switches_on` | switches on, the ones counted as lights left out | ✓ | ✓ |
| `covers_open` | covers not closed | ✓ | ✓ |
| `openings_open` | doors, windows, garage doors and openings that are open | ✓ | ✓ |
| `locks_unlocked` | locks not locked | ✓ | ✓ |
| `alerts` | devices with a smoke, water or gas alarm on | ✓ | ✓ |
| `power_now` | the power the devices draw, in W or kW | ✓ | |
| `offline` | devices that are offline | ✓ | ✓ |
| `attention` | the Needs attention count (same muting) | ✓ | ✓ |
| `low_battery` | devices at or under `attention_battery` | ✓ | ✓ |
| `lowest_battery` | the lowest battery: "Forstofa hurð 12 %" | ✓ | |
| `updates` | devices with an update (`include_beta_updates`) | ✓ | ✓ |
| `devices` | devices on the card | ✓ | |
| `people_home` | people at home (every `person` in Home Assistant) | | ✓ |
| `ha_version` | Home Assistant's version | | |
| `clock` | the time, in the dashboard's language | | |
| `date` | weekday, day and month | | |

- `area: Stofa` counts only that room's devices (any case); `area: ''` the
  devices with no room.
- `show: list` prints the names ("Loftljós, Lampi +1") instead of the number;
  `max` (1–10, 3 when left out) is how many before "+N", and an empty list says
  *None* (*Ekkert*).
- `alert: true` draws the number amber while it is not zero and teal at zero,
  the glance view's colours. `ha_version`, `clock` and `date` are text, so they
  take no `alert`.
- A value's `unit` is written after the number: `unit: tæki`. Only a count shown
  as a number (a list item, or `devices`) takes one: not `show: list`, which
  prints names, nor `power_now` and `lowest_battery`, which print their own
  unit, nor the three text items.
- Unavailable and unknown states never count. The tile redraws within the usual
  2 s of a change, and a clock or a date every minute.

```yaml
designs:
  hus:
    name: Húsið
    free: true
    root:
      type: column
      style: { gap: 4 }
      children:
        - { type: value, info: clock, style: { size: xl } }
        - { type: badge, info: date }
        - type: row
          style: { gap: 8 }
          children:
            - { type: badge, text: Ljós }
            - { type: value, info: lights_on }
            - { type: value, info: lights_on, area: Stofa, unit: í stofu }
        - type: row
          style: { gap: 8 }
          children:
            - { type: badge, text: Opið }
            - { type: value, info: openings_open, show: list, max: 2, alert: true }
        - type: row
          style: { gap: 8 }
          children:
            - { type: badge, text: Heima }
            - { type: value, info: people_home, show: list }
special_tiles:
  - design: hus
```

In the tile designer, a free tile's Parts lists every item under **House info**
(headed **House** and **System**), between Show and Add from a device. Tap or
drag one onto the tile like any part; with **Add with name** ticked it comes with
its name beside it. Doors and windows open, locks unlocked, alerts, devices
offline, Needs attention, low batteries and updates come with Highlight on.
Select one and Settings has **Shows**, **Room** (Whole house, a room, No room),
**As** (Number or List), **Names shown**, **Unit** and **Highlight when not
zero**. The workbench and Preview show your real numbers.

---

## Views

Filtered tabs over the same fleet. Filters are ANDed; an omitted filter means "all".

### A glance view for a wall panel

A 4-inch wall display read from two metres is not a small monitor: the tile grid
there is shrunk detail. Give that panel a view with `layout: glance` and it gets
the answer instead — one large number, the Needs attention count, amber when
something is wrong and teal with a tick when nothing is, over a chip per room
showing lights on out of lights present.

| Something needs a look | All clear |
|---|---|
| ![Glance view, 8 devices need attention](docs/images/glance/glance-480-warn.png) | ![Glance view, all clear](docs/images/glance/glance-480-clear.png) |

```yaml
default_view: wall
views:
  - id: wall
    name: Wall
    layout: glance        # grid (default) | glance
    filter:
      areas: [Eldhús, Stofa]   # optional — count only what this panel is for
  - id: all
    name: All
```

- The count is the same one the **Needs attention** header shows, so it obeys
  `attention_battery`, `include_beta_updates` and `attention_muted_integrations`.
- A room's lights follow "What counts as a light" (`light_labels`,
  `light_entities`). Rooms with no lights are left out; the order is by name and
  never changes with state, so a room is always in the same place.
- Sizes are relative to the card's width, so the same view fills a 480 px panel
  and a 10-inch one. No tiles, graphs, card header or detail sheet are drawn.
- Tapping the number opens the first view that is not a glance view. Room chips
  do nothing, on purpose — a wall panel gets brushed past.
- The two colours are fixed rather than themed. Override them with the CSS
  variables `--hdd-glance-warn` and `--hdd-glance-clear` if you must.

```yaml
default_view: lights
views:
  - id: lights
    name: Lights
    icon: mdi:lightbulb
    show_rooms: true
    show_favourites: false
    filter:
      profiles: [dimmer, rgb]
    columns: 4
  - id: power
    name: Power
    icon: mdi:flash
    filter:
      domains: [switch]
      areas: [Kitchen, Garage]
      exclude_devices: [abc123…]
      entity_id_pattern: "^switch\\..*pm$"
    tile_style: power-monitor
    power_monitor_variant: gauge
```

Filter keys: `profiles`, `domains`, `integrations`, `areas`, `exclude_devices`,
`entity_id_pattern`.

**A view is what its filters select, minus what you exclude.** The pills add —
pick profiles, domains, integrations and rooms — and `exclude_devices` takes
individual devices back out. Filters are ANDed with each other, so a device has
to pass all of them.

There used to be a per-device *include* list (`filter.devices`). It read as "add
these to the view" and behaved as an intersection with every other gate, so a
view listing every room plus two devices that have none matched nothing at all:
the area gate removed them, then the include gate kept only them. It is gone from
the editor and stripped from saved configs on load.

`areas` is a list of room names, and a device with **no room** is not in any of
them. Ticking every room still excludes them; add `''` — shown as **No Room** in
the editor — to include the unassigned bucket:

```yaml
filter:
  areas: [Kitchen, Garage, '']   # …and the devices with no room
```

Every list here, and the card-wide `areas`, `devices` and `hidden_devices`, also
takes a single value (`areas: Stofa` is a list of one) and reads a number as its
text, so a room called 101 matches `areas: [101]` without quotes.

A view that matches nothing now says which gate emptied it, rather than
rendering a blank page. Style and layout overrides: everything a view rung can carry
— `theme`, `tile_style`, `power_monitor_variant`, `tile_layout`, `sensors`,
`elements`, `show_graphs`, `energy_period`, `columns`, `tile_size`, `tile_gap`,
`sort_by`, and a chrome `style` sub-object.

---

## Room panel

`custom:hdd-room-panel` is a separate small card for a wall display that shows
one room all day. It draws a **panel design**: one screen, laid out once on a
grid of 12 columns, with **blanks** where each display fills in its own room.
It fills the screen from where it starts and never scrolls, so put it alone in
a `type: panel` view. Make one in the tile designer ([Design a
panel](#design-a-panel)) or in YAML.

```yaml
type: custom:hdd-room-panel
design:
  name: Herbergi
  panel: true
  screen: { width: 464, height: 404 }     # a 4" Shelly Wall Display: 10 rows
  blanks:
    title: { kind: text, label: Room name }
    hiti: { kind: sensor, label: Temperature }
    afl: { kind: sensor, list: true, label: Power meters }
    ljos: { kind: light, list: true, label: Lights }
    senur: { kind: scene, list: true, label: Scenes }
    ofn: { kind: climate, label: Radiator }
  root:
    type: canvas
    children:
      - { type: text, blank: title, style: { weight: medium }, at: { x: 1, y: 1, w: 6, h: 1 } }
      - { type: value, blank: hiti, digits: 1, at: { x: 7, y: 1, w: 3, h: 1 } }
      - { type: value, sum: afl, style: { color: "#38d9c0" }, at: { x: 10, y: 1, w: 3, h: 1 } }
      - type: each
        of: ljos
        at: { x: 1, y: 2, w: 12, h: 5 }
        children: [{ type: button, blank: item, dim: true }]
      - type: each
        of: senur
        at: { x: 1, y: 7, w: 12, h: 2 }
        children: [{ type: button, blank: item }]
      - { type: stepper, blank: ofn, at: { x: 1, y: 9, w: 12, h: 2 } }
fill:
  title: Herbergi
  hiti: sensor.herbergi_hiti
  afl: [sensor.herbergi_loft_afl, sensor.herbergi_golfhiti_afl]
  ljos:
    - light.herbergi_loft
    - { entity: light.herbergi_lampi, name: Lampi }
    - { entity: switch.herbergi_seria, icon: "mdi:string-lights" }
  senur: [scene.herbergi_kvold, scene.herbergi_lestur]
  ofn: climate.herbergi_ofn
```

- **`screen`** is the size the design is laid out at; its rows are
  `round(12 × height / width)` (10 at 464 × 404). On the display they share
  the card's box, whatever its height, so the same design fills a 464 × 348
  page too, a little flatter.
- **`blanks`** name what each display fills in, each with a `kind`: `light`,
  `switch`, `heating` (a heating switch or a thermostat), `climate`, `sensor`,
  `scene` or `text` (words, such as the room's name). `list: true` takes a
  list. A part reads a blank with `blank: <name>`; an `each` with `of: <name>`
  repeats its part once per item of a list blank, as an even grid (`columns`,
  1–6, or 1 / 2 / 3 / 4 by how many), each repeat reading `blank: item`.
- **`fill`** fills them in: an entity id, or `{ entity, name, icon }` where
  the display should use its own name or icon; a list for a list blank; words
  for a `text` blank. A blank left unfilled leaves its place empty.
- **The parts** are a free tile's: `text`, `value` (`digits` for the decimals,
  `sum: <list blank>` for the watts of every power sensor in it, kW counted as
  1000 W), `badge`, `button` (a tap toggles; `dim: true` dims by press, hold
  and drag, sideways on a button at least twice as wide as high; `look: heat`), the warm–cool `slider` (`of: color_temp` on a
  light), `stepper` (a thermostat's − and +), and rows and columns, each
  placed with `at`. The design's `tile` may set `background` and `padding`.
- **`pages`** are more screens of the same panel: `pages: { <name>: { title, root } }`,
  at most 12, each root a canvas laid out as the main one (`title` is for you
  and is not drawn). `more: <page>` on a button placed on the canvas (or the
  only part of an `each`) puts a **More** box in its top corner — a square of
  44 px, or 34 % (about a third) of the tile's shorter side when the tile is
  smaller, 37 px on a 108 × 110 tile — that opens the page; the tile itself
  still toggles and dims. A button with `go: <page>` turns to a page and
  `go: back` to the main one; it has an icon and a name (More / Back) and no
  on or off. The main page comes back by itself after a minute with no touch,
  when the config changes and when the card is shown again. A page that is not
  shown is not watched: the panel redraws only for what the page on screen
  reads, and turning to a page draws it as things are then.
- **The controls a page is for**: a `button` on a `script` runs it (a short
  pressed look, no on or off), and with `data` starts it with those values as
  its variables — `data: { hours: "1" }` on `script.eldhus_timi` is
  `script.turn_on` with `entity_id: script.eldhus_timi` and `variables: { hours:
  "1" }` (at most 8 values, each a name of lower-case letters, digits and `_`
  and text, a number or true / false; never drawn; on a blank, the blank is of
  kind `scene`). `effect: <name>` on a light's
  button turns the light on with that effect, and the button looks on while
  the light runs it. `cycle: true` on a fan's button steps its speed with each
  press, Off → Low → Mid → High → Off on a fan of three speeds (its
  `percentage_step`; 33, 66 and 100 %, as Home Assistant spaces them), the
  word showing the speed; a fan of other speeds steps through them and shows
  the percentage, and one of more than 6 speeds steps 25, 50, 75 and 100 %. A
  press from the top speed turns the fan off. A fan with no speeds (neither a
  speed feature nor a `percentage_step`) is Off and On. On a blank, the blank
  is of kind `switch`. Sliders:
  `of: hue` (a rainbow strip, `hs_color` at that hue and the light's own
  saturation while the light is in a colour mode — `color_mode` hs, xy, rgb,
  rgbw or rgbww — and that saturation is above 0; in color_temp, white,
  brightness, onoff or no mode, full saturation),
  `of: saturation` (a strip from white to the light's colour, `hs_color` with
  the light's hue kept, 0 when it has none; like `of: hue`, disabled on a light
  with no colour mode that takes a hue, so the two sliders work together),
  `of: white` (the
  white channel of an RGBW or RGBWW light, its colour kept; on an RGBWW light
  the warm and cool channels keep their ratio, the larger set to the slider;
  disabled on a light with no white channel) and `of: speed` (a fan's
  `percentage`, in its own steps; 0 turns it off). A slider with `of` takes
  `name: <text>` (at most 60 characters; only spaces is no name): the slider
  is named by it, and a small caption inside its box, at the top inline-start
  corner (the inline-end one while the thumb is in the first third), shows the
  name and the value the thumb shows as it moves — `Birta 40 %`, `Mettun 100 %`,
  `Litur 355°`, `Hlýtt 3000 K`, a three-speed fan's word. A press on the
  caption moves the slider. A vertical slider, or one with `thickness`, draws
  no caption; the name still names it. A brightness slider starts at 1 %, so
  pulling it to the bottom leaves the light on at its dimmest; give it `min: 0`
  to turn the light off there (a `max` of 1 or less with no `min` keeps 0).
  Holding and dragging a dimming button down stops at 1 % too, and a tap still
  turns it off. Free tiles take these too,
  on fixed entities; `pages`, `go` and `more` are for panels only.
- `height` (pixels, `350` or `"350px"`) sets the box's height instead of filling the window;
  `language: is` or `en` sets the panel's own words (Home Assistant's language
  when unset).

**A panel set up before panel designs still draws and presses as before.** A
config with no `design` (or `design: null`) but `title`, `temperature`,
`humidity`, `lights` and `heating` is turned into a panel design and its fill
when the card loads, and draws the same parts in the same order, at the same
text sizes, with the header, scene rows and warm–cool strip at the same heights
on a 464 × 404 screen (shorter in proportion on a 464 × 348 one) and heating
rows at least as tall on both:

```yaml
type: custom:hdd-room-panel
title: Stofa
temperature: sensor.stofa_hiti
humidity: sensor.stofa_raki
lights:
  - entity: light.stofa_loft
    name: Loft
    power: sensor.stofa_loft_afl
    color_temp: true
    scenes:
      - { entity: scene.stofa_kvold, name: Kvöld, icon: "mdi:weather-night" }
      - scene.stofa_lestur
  - light.stofa_lampi
heating:
  - entity: switch.stofa_golfhiti
    name: Gólfhiti
    power: [sensor.stofa_golfhiti_afl]
  - climate.stofa_ofn
```

The header (the title, the temperature, the humidity and the watts of every
`power` sensor listed), the lights as an even grid of dimming buttons, each
light's `scenes` as a row of buttons and its warm–cool slider
(`color_temp: true`), then a row per heating entity: a switch is a heating
button, a `climate` a stepper. When it all does not fit, the heating rows get
shorter first, then everything is drawn smaller, never cut or scrolled. `icon`
and `name` work on any row, and a row's `power` may be one sensor or a list.

A button works for a `light`, `switch`, `input_boolean`, `fan`, `scene`,
`climate` or `script` (light, switch, climate and scene are the ones in real
use; a script runs, with no on or off). A light
or heating row of another kind (a `cover`, a `group`) is still
drawn, with its name, greyed out as if offline, and pressing it does nothing; a
row with no entity is left out.

What looks different from the card before panel designs:

- The header's readings sit at the right of one line with the title, and a
  title too long for its room ends in "…" rather than pushing them off.
- Light tiles share the space evenly in a grid; a long name wraps at its soft
  hyphens onto up to three lines and ends in "…" past that.
- Six or more scenes on one light are two rows of buttons rather than one, so
  no name is cut.
- A heating button is taller on a 464 × 404 screen (about 73 px), so that it
  keeps the original's 60 px on a 464 × 348 one; scene rows and the warm–cool
  strip are shorter in proportion there.
- On a screen that cannot fit everything at the original heights, the heating
  rows, then the scene rows and strip, get shorter before anything is cut.
- A slow press on a light or heating button now switches it on a touch screen
  too (it acts when the finger lifts).
- `color_temp: true` on a light that has no warm–cool scale leaves an empty
  row where the strip would be (the layout is made before the light's modes are
  known); remove the key on such a light.
- A scene with an icon of its own shows that icon when its row names none.
- A light tile at least twice as wide as it is high (one light across the
  screen, or four lights in two columns) dims by holding and dragging left to
  right, and its brightness fill grows from the left; a squarer one still dims
  up and down.

**Pages on a panel set up before panel designs.** Such a config takes `pages:`
as a panel design does, laid out on its screen of 12 columns and at least 30
rows, and a light takes `more: <page>` for a More box on its tile. A `more`
naming a page that is not there is left out; pages that are not valid show the
error line. Parts on its pages name their entities:

```yaml
type: custom:hdd-room-panel
title: Eldhús
temperature: sensor.eldhus_hiti
lights:
  - { entity: light.eldhus_rond, name: Rönd, more: vifta }
  - light.eldhus_loft
pages:
  vifta:
    title: Vifta og kaffi
    root:
      type: canvas
      children:
        - { type: button, entity: script.eldhus_kaffi, name: Kaffi, at: { x: 1, y: 1, w: 6, h: 8 } }
        - { type: button, entity: script.eldhus_bless, name: Bless, at: { x: 7, y: 1, w: 6, h: 8 } }
        - { type: button, entity: script.eldhus_vifta_timi, name: 1 klst, data: { hours: "1" }, at: { x: 1, y: 9, w: 6, h: 8 } }
        - { type: button, entity: script.eldhus_vifta_timi, name: 4 klst, data: { hours: "4" }, at: { x: 7, y: 9, w: 6, h: 8 } }
        - { type: button, entity: fan.eldhus_vifta, cycle: true, at: { x: 1, y: 17, w: 4, h: 7 } }
        - { type: slider, of: speed, entity: fan.eldhus_vifta, at: { x: 5, y: 17, w: 8, h: 7 } }
        - { type: button, go: back, at: { x: 1, y: 24, w: 12, h: 7 } }
```

A design that is not a panel, or a config with neither a design nor lights and
heating, shows a line saying so instead.

### Design a panel

The tile designer (the editor's Design tab, ◇ Design tiles) makes panels too.
Choose **New design**, then **Panel** under *A tile for*, a screen (the 4" Wall
Display, 464 × 404 px; the same under Home Assistant's header, 464 × 348; or
Custom) and a start: *Room* or *Blank*. Room lays out a title, the temperature,
humidity and total power, the lights as a block of dimming buttons and the
heating as a block of heat buttons — each a *blank*, filled in by a *use* — and
makes a first use from one of your rooms: its name, its readings, its lights and
the power sensors on their devices. A wall display's own relay, a WLED main light
and a camera's light are never picked. Heating is found by name (hiti, heat,
floor) in any room and offered, not filled.

The workbench draws the panel as the display will, at the screen's own pixels,
scaled down when the window is narrower (the scale is shown beside the size;
tick **100 %** to see it full size and scroll). Parts go on the panel's cells,
which end at the bottom of the screen: a part that would go past it is refused.
Parts has Text, Label, Value, Bar, Button, Switch, a Brightness and a Warm–cool
slider and a Stepper, and *Add from a device*, where a light becomes a button
(one that dims also dims on hold), a thermostat a stepper and a scene or script
a button. Select
a part for its settings — a button's name, icon, dim on hold, heating look and
fan speeds, a value's decimals and unit, what a slider sets and which light or
fan it reads (only those that can do it are listed) — or nothing for the
panel's own: its screen (a smaller one is refused while a part would fall off
it), background and padding. Preview shows the panel with Live controls, which
are off until ticked.

Panels are kept in a list of their own, *My panels*. A panel is not published to
the dashboard you are editing: **Use on a display** shows its card config as
YAML, with a Copy button. Paste it as the only card of a view of type Panel on
the display's dashboard; unsaved changes are included in what it shows. With
uses it asks which, and says "For Stofa." before the paste line. A panel can have
pages: the strip under the panel (Main, each page, **+ Page**) shows one, and
everything placed while it shows goes on that page. With nothing selected a
page's settings start with its Title and Remove page. A button's **Opens**
setting turns it into a button that opens a page or goes Back, and **More
box** puts a small box in a button's corner that opens a page while the button
itself still switches its light. Preview has the same strip, and with Live
controls on its buttons turn the pages as the display will.

#### Editing a panel on its display

A display's panel card has its own editor. Open the display's dashboard, edit
the panel card, and the dialog shows the panel's name and screen, then **Fill**:
a field for each blank (Home Assistant's entity picker, or a text field listing
the entities that fit), a list's items with their names, icons and order, and
anything the fill holds that the design no longer uses, with one Remove. Under
it are the panel's **Language** and **Height** (empty fills the window). A typed
name that is not an entity id, or an entity that does not fit the blank (a
reading among the lights), is refused with the reason, and nothing is written.
Keys under "not used by this design" stay until you press its Remove. A list
longer than the 40 items a display draws says so under it.

**Design panel** opens the designer on this display's panel alone: no lists,
one use called *This display* holding the card's fill, **Apply** where Save
stands (it writes the design and its fill back into this card and leaves the
designer open; a blank you removed in the designer takes its fill with it),
**Save a copy to My panels**, Undo and Redo. If the editor has gone by then,
Apply says the display could not be reached and the changes stay unapplied.
The stand-alone panel file (`npm run build:room`) has no designer beside it:
its editor says Design panel comes with the card's own bundle. Closing with
changes not applied asks Apply, Discard or Cancel. A panel card with no design
opens the designer on a new panel for this display. A display still on the
earlier room settings (lights and heating in YAML) keeps working as it is; its
editor offers **Convert to a design**, which asks first and then writes the
same panel as a design and fill.

A *blank* is a gap in the design that a *use* fills: one panel design can serve
Stofa, Eldhús and Herbergi, each a use. **Shown as**, above the panel, picks the
use the workbench and Preview draw; **New use…** makes one, empty or filled from
a room, and Rename and Delete change the one shown. The **Blanks** block, under
Settings (on a phone, the Blanks tab), has the shown use's **Fill** — an entity
for each blank, a text for a text blank, and a list's items with their order,
names and icons — and the blanks themselves: each one's label, kind, List and
name, Remove and **Add a blank**. A change a part would not survive (a kind it
cannot read, a blank it reads removed) is refused and the reason said. A part's
**Reads** chooses an entity, a blank, each item of the list it repeats in, the
total of a sensor list, or **New blank…**, which makes a blank for it. Parts has
a **Repeating block**: one part for each item of a list blank, in an even grid.
Every change, a fill included, is one undo step and saved with the panel;
Duplicate copies the uses.

## Visual editor

**Edit dashboard → Add card → HA Device Dashboard → Configure.** Tabs:

| Tab | What it holds |
|---|---|
| **Rooms & devices** ⌂ | Sort/visibility toolbar, room and device inclusion, Favourites, **Discovery** (mode, scope, integration and domain filters), **What counts as a light**, **Import from Shelly Cloud** (room photos + official product images, see below) and **Extra cards** (header/footer/room) |
| **Views** ☰ | Add, reorder and filter views |
| **Design** ◈ | Everything about how the card looks, at every layer — see below |
| **Graphs & Sensors** ∿ | Graph type and window, per-sensor colours and ranges |
| **YAML** `</>` | Read-only view of the whole config with a Copy button |

### The Design tab

Design is **scope-first**: you pick *where* you are editing and one control list
redraws for that layer. It replaced three tabs — Card & Theme, Device styling and
Header — which between them answered the same question ("how does this look?") at
different scopes, with global settings grouped by *thing* and everything below
grouped by *scope*.

**Scope** is a map of the card: `Global`, your views, then devices grouped by
**room**, **type** or **integration**. Room and type headings are themselves
clickable, because they are layers; an integration heading is not — it is a real
property of a device but not a rung on any ladder. Each chip carries a count of
how many keys that layer overrides, so the tree shows where customisation lives.
The selected scope is remembered per card.

**Controls** are grouped by the three families above, with the ladder printed in
each heading. Every row says where its value comes from — `set here` with a reset,
or `from Room · Kitchen` / `from Card`. A family a scope cannot set is shown
greyed *with the reason*, rather than hidden.

Two scopes carry an extra block of settings that have no ladder at all. At
**Global** it is the theme picker, chips & metrics, tiles, the sensor-chip
groups, and the card's own header, surface and typography. At a **room** it is
**Room chrome — this room only**: the room block's backdrop photo, tile gap,
tile and room-block colours, room header colours, per-room header chips, and
ON/OFF button shapes — things that exist exactly once per room.

**Shortcut:** tapping a device tile in the editor's live preview jumps straight
to that device's scope in Design (the same landing as the ✎ button in Rooms &
devices). Buttons and sliders on the tile still work, so the preview stays
usable for testing controls; outside the editor a tap opens the detail sheet as
usual.

The **◆ Defaults** overlay sets the first-run look (view, theme, tile style,
columns, tile size) and holds "Reset look" and "Reset everything". The
**Advanced** toggle reveals the deeper controls in every tab and is remembered per
browser.

The theme picker carries two rolls: **🎲 Random** lands on a built-in preset, and
**✨ Surprise me** generates a palette from a random hue — every text colour
nudged until it clears a WCAG floor against the surface behind it (primary ≥ 7:1,
secondary ≥ 4.5:1). **💾 Save** keeps the colours you are looking at as a named
palette — presets you have tweaked included — and saved palettes show up as ★
swatches you can restore or forget. Nothing is a one-way door: rolling stashes
the current colours as "Before roll", and picking a preset stashes them as
"Before theme change".

Palettes live in the browser you saved them in (`shelly-dashboard:palettes:<card
title>`), not in the dashboard config.

The toolbar row also carries **‹ ›** tab arrows (the tab strip scrolls but hides
its scrollbar, so a mouse can't reach off-screen tabs) and **💾 Save / 📂 Load**:
a named snapshot of the whole card config, kept in this browser, plus export and
import as a JSON file so a setup can move between devices or survive a reset.

Not every option has a control — see the YAML-only list in
[`docs/tools/reference.html`](docs/tools/reference.html).

**When the editor changes, [`docs/editor-changes.md`](docs/editor-changes.md)
shows it** — before and after, with a note on what to look at. A dense form is
easy to describe as "tidier" and hard to check; the pair is the check.

### Import from Shelly Cloud

**Rooms & devices → Import from Shelly Cloud.** Paste your cloud server and
*Authorization cloud key* (both at control.shelly.cloud → user settings →
Authorization cloud key) and fetch. The card reads your Shelly app setup —
frontend-only, straight from the browser — and offers to write:

- each cloud room's photo as that room's backdrop (`area_styles`, ambient mode);
  by default only photos you uploaded yourself, with Shelly's generic stock
  images behind an opt-in
- Shelly's **official product image for every device** onto its tile
  (`device_styles`, matched by MAC — no manual pairing)

Cloud rooms pair with your HA areas by name automatically (accents ignored);
anything that doesn't match gets a dropdown. The auth key is used for the one
fetch and never saved (note: Shelly only rotates that key when you change your
account password). Imported images stay hosted on Shelly's cloud — a custom
room photo's URL is unlisted but reachable by anyone holding the exact link, so
swap in a local `/local/…` photo instead if that matters to you.

---

## Device support

| Profile | Tile shows | Controls |
|---|---|---|
| Relay | Per-channel state, power, energy | Toggle per channel |
| Plug | Power, energy, voltage, current | Toggle |
| Dimmer | Brightness, power | Slider + toggle |
| RGB / RGBW | Colour, brightness | Colour wheel, sliders, effects |
| Cover / Roller | Position | Open / stop / close + position |
| Valve | Position, temperature | Open / stop / close + position |
| TRV (climate) | Current + target temperature | Setpoint dial, ± , presets |
| Wall Display | Temperature, humidity, illuminance | Relay + thermostat when configured |
| Energy monitor | Power, voltage, current, energy, PF | — |
| Sensor | Temperature, humidity, illuminance, CO₂, battery, alerts | — |
| Input (i3/i4, BLU) | Per-channel state chips | — |
| UNI | Input channels, temperature, battery | — |
| Lock | State, battery | Native HA control with `delegate_controls` |
| Media player | State | Native HA control with `delegate_controls` |
| Generic | Whatever it exposes | Native HA control with `delegate_controls` |

Shelly generations Gen1–Gen4 and BLE/BTHome are all detected, including per-channel
sub-devices merged into their parent.

---

## Docs & tools

**New here? Read [`docs/GUIDE.md`](docs/GUIDE.md)** — the concepts (why a setting
sometimes does nothing, discovery, profiles vs styles vs blocks, input devices,
themes) and short recipes. The editor shows the same text under **? Help**.


- [`docs/card-reference.json`](docs/card-reference.json) — machine-readable model of
  the whole config surface: defaults, profiles, themes, vocabularies, every editor
  control, and the YAML-only keys
- [`docs/tools/reference.html`](docs/tools/reference.html) — the same thing as a
  filterable page (open it straight from disk)
- [`docs/tools/config-builder.html`](docs/tools/config-builder.html) — build a
  starting config and export minimal YAML
- [`docs/editor-changes.md`](docs/editor-changes.md) — before/after shots of every
  change to how the GUI editor looks, newest first
- [`docs/tools/profile-tiles.html`](docs/tools/profile-tiles.html),
  [`style-presets.html`](docs/tools/style-presets.html),
  [`editor-layout.html`](docs/tools/editor-layout.html) — offline designers

---

## License

MIT
