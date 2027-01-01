# Guide

<!-- Generated from src/help.ts by `npm run docs:guide` — do not edit by hand. -->

How the card fits together. For the exhaustive option list — every key, its scope and its default — see docs/tools/reference.html.

This is the same text as the editor's **? Help** panel.

## How it works

### Why a setting sometimes does nothing

Almost every visual option can be set at several levels, and the most specific one wins. The order is: this device → this device type → this room → this view → the whole card → the built-in default.

That is why a per-device colour beats a room colour, and why a card-wide `tile_style` beats the per-profile defaults that `smart_tile_styles` turns on — the card-wide value is more specific than a built-in default, so smart styles never get a look in. Set styles per device type instead of card-wide if you want both.

For blocks there is one extra rung: a saved custom style's own layout sits above the room and card-wide values, since choosing a saved look is more deliberate than leaving the global default in place.

The editor flags the common cases for you — see Conflicts.

### Where a setting lives

Everything about how the card looks is in one tab: **Design**. It is *scope-first* — you pick **where** you are editing, and the same control list redraws for that layer. Global, a view, a room, a device type, or one device.

Pick the scope in the map at the top. Devices are grouped by room, type or integration; room and type headings are clickable because they are layers you can style, while an integration is only a way to find a device. The number on a chip is how many settings that layer overrides, so you can see where customisation lives without opening everything.

Every control says where its value is coming from — **set here**, with a ↺ to drop it, or **from Room · Kitchen** / **from Card**. Most specific wins, always.

What you can set depends on the layer, and the tab says why. There are three groups. **Tile** settings — theme, colour, tile style, blocks, chips, graphs, energy window — can be set anywhere: device, type, room, view, card. **Container** settings — columns and tile size — stop at the room, because a grid needs something to hold it and one device has no column count. **Card chrome** — the header, the card surface, typography — only a view or the card can set, because a room does not contain the card's header.

Two scopes also hold settings with no ladder under them at all. Global has the theme picker, chips & metrics, tiles, the sensor-chip groups, and the card's own header and type. A room has **Room chrome** — the room block's backdrop photo, tile gap, header colours, borders, per-room header chips and button shapes — things that exist exactly once per room.

A shortcut worth knowing: in the card editor, tapping a device tile in the **live preview** jumps straight to that device's scope in Design — same landing as the ✎ button in Rooms & devices. Buttons and sliders on the tile still work normally, so you can test controls in the preview too.

### Global defaults vs. per-room overrides

The **Chips & metrics** section in Design (at Global scope) sets three things card-wide: which chips each room header shows, which window the energy readout totals (Total / Today / Week / Month), and which sensor chips appear on tiles. Treat it as the first stop — decide what data is on show, then style it.

These are *defaults*. Every room and device inherits them, but any room or device can override any of them — by picking that room or device as the scope in Design — and the moment it does, it stops listening to the global. A global toggle only moves scopes that are still inheriting: turning a chip on globally will **not** turn it on in a room that has set its own chips, and turning it off will not turn it off there.

Each picker tells you which state it is in. **Inheriting from …** means a global change still reaches it; **Custom selection** means it is pinned to its own value. Setting a room or device to an empty selection is itself a custom choice ("show none"), not the same as inheriting.

To hand control back to the global default, use that scope's reset — `↺ Default` for room header chips, `↺ Inherit` for the chip pickers. Room header chips resolve room → global → built-in; energy and sensor chips also allow a per-device override (and, for sensor chips, a per-type one) in front of the room.

### Computers, servers and anything without a device_class

Most chip and graph settings are keyed by Home Assistant's **device class** — `temperature`, `power`, `battery`. That works for hardware that reports one. Plenty does not: CPU load, memory use, free disk and most figures from a PC, NAS, router, Proxmox or VM host arrive with no device class at all, so no class key can name them.

Wherever the card asks *which sensors*, you can give a specific **entity id** instead of a class, in the same list. `sensors: [temperature, sensor.bordtolva_cpu_load]` means "the temperature chip, and that exact reading". The card tells the two apart by the dot — every entity id has one, no device class does.

A named entity only ever appears on the device that owns it. That is what lets one list configure a whole fleet at once: name your PC's CPU sensor and your router's CPU sensor in the same card-wide list, and each tile picks up only its own.

On the **Sensor card** tile style the first entity you name is also the big number the tile leads with, and the order you name them is the order the chips appear — so naming entities is how you build a tile that shows exactly what you want, in the order you want it.

`graph_sensors` takes the same mixed list, so you can plot readings that have no class either. Named lines are drawn first, in the order given.

In the editor, both pickers carry a **Specific entities** field under the class pills — under **Design → Sensor chips** for a tile, and **Graphs & Sensors → Graph Type** for the graphs. Picked on a single device, it offers that device's own entities; card-wide it offers anything. Ticking **All** leaves the entities you named alone, since no pill stands for them; **None** clears everything.

### Discovery: what the card looks at

**Shelly mode** (the default) keeps only Shelly and BTHome devices. Most "my device is missing" reports are simply this.

**Universal mode** discovers every device in Home Assistant, then narrows it three ways: a *scope* (real devices / controllable only / everything), a built-in deny-list of things that are not really devices (phones, browsers, routers, the supervisor), and your own Hide integrations / Hide entity types lists on top.

The two hide lists resolve in opposite directions, which is worth knowing: for domains, excluding wins; for integrations, `include_integrations` is a force-include that overrides the deny-list. That is how you bring one router back without unhiding all of them.

Shelly devices keep their full-fidelity detection in universal mode — model, generation, per-channel merging — so switching modes never downgrades them.

If a device shows up as the wrong kind of thing, **Copy detection report** at the foot of the Discovery section gives you something to paste into a GitHub issue: each device's integration, manufacturer, model, firmware and entity types, and what the card decided it is. It carries no device names, rooms, entity ids, IP or MAC addresses, and it is shown to you before it is copied.

### Profiles, tile styles and blocks are three different things

A **profile** is what the card decides a device *is* — relay, dimmer, cover, sensor, input, and so on — from its entities, refined by Shelly model. It drives the badge, the default chips and the default layout. You can override it per device if the guess is wrong.

A **tile style** is how that device is drawn: the adaptive block tile (`default`), or a purpose-built one (power monitor, light control, climate dial, cover, sensor card, input keypad, scene button).

A **block** is one row of content inside the `default` style only — name row, chips, graph, dimmer, cover controls, and so on. Setting blocks on a device that renders as a power monitor does nothing, because that style does not use blocks; use its Elements instead.

### Blocks, elements and chips — which one hides what

**Blocks** reorder and hide the parts of the `default` tile. **Elements** show and hide the parts of every other style (its toggle, graph, secondary readings…) — and carry the odd placement choice, like "Chips in the name row" on the power-monitor and sensor styles, which moves the secondary readings up beside the device name. **Sensor chips** choose which measurements appear as little pills, in any style.

The editor only offers what applies: pick a power-monitor style and the block grid disappears in favour of that style's elements.

Design narrows to whatever scope you pick: choose one device and it offers only the chips that device can produce and the blocks it can render — an i4 offers only the chips it can actually produce and the blocks it can actually render. Flip **All options** at the top of that panel if you want the full surface back.

### Input devices have no output

An input is one of two things, and the card reads which from Home Assistant. A **button** input is momentary — it reports presses (single, double, long) on an `event` entity, and its row shows the last press and how long ago. A **switch** input is steady — it reports its position on a `binary_sensor`, and its row shows an ON/OFF pill. Relays have inputs too: a Plus 1PM's "Input 0" is the wall switch wired to it.

An input that is wired to an output on its own device (`input_0` → `switch_0`) needs no setup: tapping its row toggles that output, and the row lights with the output's state. That is the one thing the physical input does that Home Assistant can replay.

A Shelly i3, i4 or UNI has no output of its own — it reports presses and controls nothing by itself, so the card cannot "push" a channel for you. What it can do is run the same thing the physical button runs. In Design, pick the device as the scope and use **Input actions**: give a channel an action and its row becomes a key — tap toggles an entity or runs a script, hold dims the target light (alternating direction each hold, like a wall dimmer), double-tap runs a second action, and an optional dropdown exposes a `select` entity such as WLED presets.

A key that toggles something lights up while that thing is on, so the tile doubles as a status display. A key that runs a script stays neutral — the card cannot know a script's state and will not pretend to. Channels you have not wired stay as status rows; tapping one opens its press history.

### What counts as a light

The **Lights** header chip counts `light` entities that are on. A relay or plug wired to a lamp is a `switch` as far as Home Assistant is concerned — it has no way to know what is on the other end of the wire, and neither does the card.

You do. Label those devices in Home Assistant (Settings → Areas & labels), then tick the label under **Header → What counts as a light**. Every `switch` on a labelled device is counted from then on. The picker only offers labels that exist on your devices, with how many carry each.

For the stragglers a label does not cover, name entities directly in the same panel. A device caught by both routes is still counted once.

### Themes and colours

The **theme** is authoritative: every colour comes from the preset you pick. The `style` block holds only colours you deliberately changed on top.

**Follow HA** is the exception: instead of a palette it points every colour at Home Assistant’s own theme variables, so the card matches whatever HA theme is active and follows it into light or dark. Available per card, per view and per room like any other theme.

Picking a theme clears those overrides, so the editor offers to save your current colours first — they come back under a ★ Saved entry in the theme picker.

Older configs wrote the whole palette into `style`, which shadowed the theme and made switching it do nothing. Those are migrated automatically on load: a palette that exactly matches a preset collapses back to the theme name, while a partial palette is left alone as the genuine override it is.

A **view** and a **room** can each take a theme of their own, resolved room → view → card. A view theme repaints the whole card, header included, while that view is showing, and outranks the colours in `style`. A room theme repaints what the room contains — its block background, tiles, text, accent and its own header — but not the card header, which no room encloses; the room's individual colour fields still override it key by key.

### Energy: totals versus windows

By default the energy chip shows a device's lifetime total, straight from its own sensor. Switch it to Today, This week or This month and the card asks the recorder for consumption over that window instead — no helper entities required.

A device with several energy sensors (a Pro 4PM has one per channel) is summed, not sampled, so a multi-channel device is not under-counted.

If you already keep a Utility Meter for a device, point `energy_entity` at it. That replaces the device's own energy chips everywhere — tile, room total and header — so the override never sits next to the raw numbers it stands in for.

### Needs attention

A fifty-device dashboard hides its own problems — three offline devices among fifty tiles is something you scroll past. The summary above the rooms answers the question the tiles cannot: which ones.

It lists offline devices, firing alerts, flat batteries and pending updates, worst first. Each row opens that device. It is invisible when nothing qualifies, so it costs nothing on a good day.

An offline device is reported as offline and nothing else — its last alert reading is stale, not news.

The firmware block groups the fleet by version and marks the newest, so a device left behind on an old build is obvious. It appears only when more than one version is running.

**Beta firmware does not count as an update.** A Shelly exposes a `beta_firmware` entity that is on nearly permanently — on one real fleet that was 21 of 25 "available updates". Turn on `include_beta_updates` if you actually run betas.

### Designs: draw a tile your own way

A **design** is a tile layout you make once and hand to every device of a kind. It is a small tree of nodes — rows, columns, a name, a number, a bar, a switch — and each node reads a **role** such as `power` or `brightness` instead of an entity id. The card looks up which entity plays that role on each device, so one design covers a 1PM, a 2PM and a 4PM alike, and a light on any integration. The editor has a picker for choosing one.

**The designer:** Design tab → **Design tiles**. Drag parts onto a real tile; the preview shows it on a few of your devices and switches nothing unless **Live controls** is on. **Save** keeps it private; **Publish** puts it in the card (stored when the dashboard is saved); **Use on** picks where. Select a part to set its colour and look, or nothing for the tile's; `states` rules are YAML-only.

**A device's own sensors.** Parts ends with **This device's sensors**: the readings of the device on the workbench that no part above covers, such as a computer's CPU load. With **Add with name** ticked at the head of the list, as it starts, each sensor you add comes with its name as a caption; unticked, it is added like any value and shows the reading alone. **Add several…** above the list lets you tick several at once; they arrive as rows, each a caption and its reading. **Reads**, in its settings, swaps it for another of the device's sensors. A design that reads a device's own sensors fits that device only, and the designer says so under the tile, in **Use on** and in the preview. It marks such a design `own_only` (which needs a part that reads an entity), so wherever it is used the card draws it on that device alone: other devices skip this design, and the next design that fits them is tried. To show those readings on every tile instead, untick **Only on <device>** in the Tile settings (nothing selected).

You write them under `designs:`, a map of id → design, and pick one with `design: <id>`. `design` takes part in the usual order — this device → this device type (`profile_styles`) → this room (`area_styles`) → this view → the whole card — and the most specific one wins. Any level can hold a list instead — `design: [light_slider, power_rows]` — and a tile draws the first design that fits it, trying the most specific level first and each list in order; a design that does not fit is skipped. `design: none` stops the lookup: set a design on the card and `none` on a room, and that room draws normally. The editor's picker is in Design → Tile, at any scope; it lists the ids in `designs`, shows what a design applies to and lists its errors.

A design has an optional `name`, an optional `applies_to` list of device types (`relay`, `dimmer`, `sensor`, …; leave it out, or empty, for every type), a `root` node and optional `states`. Nodes with children: `row`, `column`, `grid` (with `columns`, 1 to 6) and `each`. Nodes without: `text` (a `source` of `name`, `area` or `model`, or your own `text`), `icon`, `value` (a reading, with an optional `unit`; `icon: true` puts the role's icon before it), `bar` (a reading as a bar, with `min` and `max`), `badge` (your `text`, or a role's reading), `toggle`, `slider` and `spacer`. A `toggle` binds the `state` or `input` role, or a fixed `entity` it can switch (a light, switch, fan, input_boolean or valve); its `shape` is `switch` (the default), `button` (a round power button) or `pill` (the On / Off word), and an `input` toggle shaped `button` or `pill` is momentary and never shows as on. A `slider` binds `brightness`, `cover` or `climate`, never a fixed entity, and `thickness: s`, `m` or `l` gives it a 4, 8 or 14 px track; `bar` and `slider` take `orientation: vertical`. Every key must be one the format has, on a node that reads it — a misspelt key, or one on the wrong kind of node (`entity` on a `row`, `min` on a `value`), is an error that names it. An `entity` is a whole entity id, such as `sensor.stofa_hiti`.

**Slider ranges.** Without `min` and `max`, a brightness or cover slider runs 0 to 100. A climate slider uses the thermostat's own `min_temp`, `max_temp` and `target_temp_step`, or 4 to 30 °C in half degrees when it reports none — the same as the normal thermostat tile. A brightness slider dragged to 0 sets 1 %, as the normal light tile's slider does: it dims, it never switches off. `min` must be below `max`; on a bar, or a brightness or cover slider, `min` given alone must be below 100 and `max` above 0, the default other end.

Roles that belong to the **whole device**: `battery` (the battery sensor reading lowest, the one Needs attention judges), `signal`, `temperature` and `humidity` (the device's sensors of that kind), `online` (whether it is reachable — it reads Online or Offline) and `update` (its update entity, never the beta-firmware one unless `include_beta_updates` is on, as in Needs attention). Words a reading prints — On, Off, Open, Closed, Online, Offline, Up to date — are in the dashboard's language. Roles a device has **once per channel**: `state` (a light or switch being on, a valve being open), `power` and `energy` (that channel's sensors), `brightness` (a dimmable light, 0 to 100 %), `cover` (position), `climate` (target temperature) and `input` (a button or input channel, on an i3, i4 or UNI). A role the device does not have simply drops the node, and a row left with nothing in it drops too.

**A canvas.** The `root` can instead be a `canvas`: the tile as 12 columns of square cells that grow with the tile. Every part on it has `at: { x, y, w, h }` — the column and row of its top left cell (from 1) and its width and height in cells, whole numbers inside 12 columns and 48 rows — and two parts cannot share a cell. A part fills its box: text, a value or a badge is one line at about 60 % of the box's height (never under 10 px), so one row is a good height for text; an icon takes the smaller side, a switch is as tall as its box (or as wide, when the box is narrower than the switch), a bar fills the box and a slider runs its length. Controls placed on a canvas have no 40 px minimum, so give them two rows. A `row`, `column`, `grid` or `each` placed on a canvas is one box laid out inside as usual. A part a device cannot draw leaves its cells empty, and the tile keeps its height. A `canvas` is only the root; it takes `padding` and `background` but no `gap`, `align` or `justify`, and no `spacer` goes on it.

**Channels.** A device's channels are its lights first, then relay-shaped switches, then the rest, each group in the order Home Assistant registered them — channel 0 first, and renaming an entity does not move it. Channel 1 is the entity the normal tile treats as the on/off. `channel: 3` on a channel role means the third channel (counting from 1); without it a node reads channel 1. `each` with `of: channels` repeats its children once per channel and gives each repeat its own channel, so `each` holding a `toggle` and a `value` draws one row per relay on whatever device it meets. An `each` cannot sit inside another `each`, and `channel` is not allowed inside one.

**States.** `states` restyles a design while a role reads a certain way: each entry has a `when` (a `role`, optionally a `channel`, and `is`, `above` or `below`) and a `style`. `is` compares the entity's own state and takes a word or a list of them — quote `"on"` and `"off"` in YAML, or a bare `on` becomes true. A valve's states are `"open"` and `"closed"`, so `is: "on"` never matches a valve; `online` compares as `"on"` / `"off"`. `above` and `below` compare the number the role reads (watts, percent). The style goes to two places: the **tile as a whole** (the design's outermost frame, judged on channel 1 unless `when` names a channel), and each leaf bound to that same role — `value`, `icon`, `bar`, `badge`, `toggle` or `slider`, or a `text` given a role — whose own reading matches (a `color` reaches a bar's fill, an on toggle and a slider too) — so inside an `each` every channel is coloured by its own power. A row or column, and nodes bound to other roles, keep their own style.

**Style.** A node and a state may carry `color` and `background` (a token, which follows the theme, or a hex colour `#rgb`, `#rrggbb` or `#rrggbbaa` — quoted in YAML), `weight` (`normal`, `medium`, `bold`), `gap` and `padding` (0 to 32 px), `align` and `justify`, `size` (`xs`, `s`, `m`, `l`, `xl`) and `grow` (0 to 4, how much spare room it takes). The tokens: `accent` (the theme accent), `text`, `muted` (secondary text), `surface` (the fill sensor chips use), `warn` (the alert colour offline dots use) and `ok` (the online colour).

**Limits.** A design may be 12 levels deep and hold 200 nodes, with at most 50 `states`, 20 words in one `is` and an `applies_to` no longer than the list of device types. Past any limit the design counts as having an error (see below).

**What the card does when a design does not work.** A design that does not fit a device — the device type is not in a non-empty `applies_to`, none of its roles exist on that device, or nothing is left to draw — is skipped for that device, which takes the next design in line or its normal tile; the Conflicts panel says so when a type or a device picks a design that leaves it out. A design with a mistake in it shows the device's name and its first few errors on every tile that reaches it, with the path to the line, until you fix it — unless its `applies_to` is sound and leaves that tile's type out, which skips it as usual. A design called `none` can never be picked, since `design: none` means no design. A `design` that names an id missing from `designs` is skipped; the Conflicts panel and the picker both say so.

A design fills the **inside** of the tile. Its optional `tile` block sets that tile's `background` and `accent` (colours, as in Style; a toggle, bar or slider follows the accent), `radius`, `padding` and `min_height` (px: 0–32, 0–32, 0–400) and `span`, 1 to 4 grid cells wide: never more than the room's columns, 2 at most on a card 600 px wide or less, 1 at 380 px, and ignored in Favourites. Tapping, long-press, the focus ring, the tile size and the dimmed look of an offline device stay the card's. The repository has three designs to copy in `docs/examples/`: `design-light.yaml` (a dimmer with a vertical slider), `design-power-monitor.yaml` (one row per channel with a switch, a power reading and a bar) and `design-wide-tile.yaml` (a two-cell relay tile with its own look).

**Special tiles: a tile of its own.** A design with `free: true` belongs to no device. List it under `special_tiles:` (`- design: <id>`, in the order you want) and the card draws it in its own section, **Special tiles**, above the rooms; `special_tiles_title` renames the section. Every part reads a fixed `entity` or shows its own `text` — a free tile has no roles, no channels, no `applies_to`, `own_only` or `states`, no `icon` or `each`, and a `slider` only with an `entity` and `of:` (brightness, color_temp, hue, saturation, white or a fan's speed). Tapping it does nothing but its switches, buttons, sliders and steppers. A view shows the section only with `show_special: true` (Views tab → **Show Special tiles section**); a glance view never does. Device tiles skip a free design wherever it is picked, and the Conflicts panel says so, as it does for a listed id that is missing or not free. **In the designer:** New design → **Free tile** starts one. Its readings and switches come from **Add from a device** at the end of Parts: search for any device Home Assistant has — also one this card does not show — or **Not on a device** for helpers, choose it, and tap or drag its **Readings** and **Switches** onto the tile. **Add with name** adds each with its name beside it, and **Include device name** puts the device's name first. A chosen device also lists its **Buttons** (a light that dims also dims on hold), **Sliders** (one per thing a light or fan can set) and **Thermostats** (a stepper with − and +); a selected one's Settings set its name, icon, look, a light's effect, a fan's cycling through its speeds, or what a slider sets, and a device with `confirm_off` asks before a button turns it off. **Publish** it, then **Show on dashboard** → **Show in Special tiles** puts it in the section (on a card with views, only a view with **Show Special tiles section** on, in the Views tab, shows it). **Unpublish** takes it out of Special tiles too. Its preview shows it as Special tiles draws it, and on a 150 px tile. **House info:** a value or Label on a free tile can show `info:` instead of an entity — `lights_on`, `switches_on`, `covers_open`, `openings_open`, `locks_unlocked`, `alerts`, `power_now`, `offline`, `attention`, `low_battery`, `lowest_battery`, `updates`, `devices`, `people_home`, `ha_version`, `clock` or `date` — counted as the rest of the dashboard counts it. `area: Stofa` keeps one room's devices (`area: ''` the ones with no room), `show: list` prints names with `max` (1–10) before "+N", and `alert: true` draws a number amber when it is not zero and teal at zero. `unit` goes after a count shown as a number (and `devices`): not on a list, nor on `power_now` or `lowest_battery`, which print their own; `ha_version`, `clock` and `date` are text and take neither `unit` nor `alert`. In the designer they are under **House info** in a free tile's Parts, headed **House** and **System**: tap or drag one onto the tile (**Add with name** puts its name beside it), then set **Shows**, **Room**, **As** (Number or List), **Names shown**, **Unit** and **Highlight when not zero** in Settings (Unit only where the part takes one).

### The Conflicts panel

When a setting is overridden or ignored, a badge appears above the editor tabs. It exists because the failure is otherwise silent — the option is valid, it just never applies.

It watches for: a theme its `style` block contradicts, smart tile styles masked by a card-wide style, discovery filters set while in Shelly mode, an integration or domain in both the include and exclude lists, the Native controls block with the feature switched off, a saved style that no longer exists, a tile design that is missing, has errors, is called `none`, is picked for a type or device its `applies_to` leaves out, is marked `own_only` and picked for a device whose entities it does not read, or is a free tile picked for device tiles, a `special_tiles` that is not a list, or has an entry that is a bare id, has no `design`, names a missing design or one that is not free, and a card with views where none shows Special tiles, styling attached to a device or room that is gone, input actions pointing at missing entities, hide lists that hide absolutely everything, keys the card does not read at all, and an input action whose channel has been renamed out from under it.

Nothing there is an error — a stale block is harmless. It is a list of things that are not doing what they look like they are doing.

## Recipes

### Start from scratch

A new card discovers your Shelly and BTHome devices and groups them by room. Everything below is optional.

1. Edit dashboard → Add card → HA Device Dashboard.
2. To include non-Shelly devices: Rooms & devices → Discovery → Universal, then pick a scope. Start with "Real devices".
3. Set the look once under ◆ Defaults (theme, columns, tile size).
4. Use ◆ Defaults → Reset look if you want the factory appearance back without losing rooms, devices or actions.

### Use the card for a single device

The card is built for a fleet, but nothing stops it being one tile on an ordinary dashboard — a plug beside your other cards, with the same tile styles, graphs and confirmation you use everywhere else.

1. Rooms & devices → turn on Advanced → "Show only these devices" → tick the one you want.
2. Design → Global → Header → turn off "Show the header", unless you want its one-device summary.
3. Design → Global → Header → turn off "Group by room" so there is no room heading over a single tile, and set Columns to 1. (Per-view, the same switch lives in Views.)
4. Everything else still applies: pick a tile style, turn on graphs, set "Ask before turning off" if it is a load you do not want to lose.

### Guard a device you must not switch off by accident

A freezer, a server, the router, the heating — a mis-tap costs you something real. Turning the device ON is never confirmed, so the guard only slows you down in the direction that hurts.

It is set per device on purpose. Two identical plugs in the same room can disagree, which is what you want: arming a whole type or room would put the prompt in front of you constantly and train you to tap straight through it.

1. Design → pick the device in the scope picker.
2. Under "Safety — this device only", turn on "Ask before turning off".
3. Tapping OFF now opens a prompt. Cancel is the wide button; the red "Turn off" is the narrow one.
4. It covers every on/off the card draws for that device, including the per-channel relay rows and the detail sheet. It cannot cover a control drawn by Home Assistant itself under Native controls.

### Show an embedded card only sometimes, or put two side by side

Cards you embed under Extra cards are rendered by Home Assistant itself, so anything a card can normally do in a dashboard it can do here.

1. Extra cards → pick the placement (header, footer or a room) → Add card.
2. Edit it with Home Assistant's own form for that card type, or switch to YAML — the value carries across either way. A card that ships no visual editor falls back to YAML and says so.
3. The Preview underneath draws the card as you go, exactly as the dashboard will — including an error card if the config is wrong.
4. Header and footer cards can differ per view: set "Applies to" to a view and that view gets its own list, replacing the card-wide one. An empty list on a view means no cards there at all. "Use the card-wide list" clears the override.
5. Use ▲ ▼ on a row to reorder.
6. For a room, "Where in the room" puts the cards above the tiles (a strip) or among them (each card takes a tile's place). In the grid, grid_options.columns counts tiles rather than twelfths.
7. Set Look to "Match this card" and embedded cards take the dashboard's background, border, radius, text and accent instead of Home Assistant's theme — so they sit in the card rather than on it. A card that hard-codes its own colours keeps them.
8. To show it conditionally, give the card a `visibility:` block — the same state, user and screen conditions a dashboard card takes. A card hidden by its condition leaves no gap.
9. To make it narrower, give it `grid_options: {columns: 6}` — the strip is twelve columns wide, so two sixes sit side by side. Leave `grid_options` out for full width.
10. `rows` sets a minimum height; the strip grows to fit its content rather than clipping.

### Hide the on/off button on a tile

For a device you only want to watch, or one whose switching belongs somewhere else.

1. Design → pick the scope (device, type, room, view or Global).
2. Open the tile style block and untick "On/off button".
3. Available on the default, Power and Light tile styles — the three that draw a primary on/off button.
4. The device can still be switched from its detail sheet; this hides the button on the tile.

### Quieten a noisy universal dashboard

Universal mode surfaces everything, including things that are not really devices. Two lists trim it.

1. Rooms & devices → Discovery.
2. Open Hide integrations and tick what you do not want. Use Hide all, then untick the few you do want.
3. Do the same in Hide entity types for whole domains such as update or camera.
4. Still too much? Drop the scope from Everything to Real devices.

### Import your Shelly app setup

Coming from the Shelly app? The card can pull each room's photo and the official product image for every device from your Shelly Cloud account. The auth key is used for the one fetch and never saved; imported images stay hosted on Shelly's cloud.

1. Get your key: control.shelly.cloud → user settings → Authorization cloud key. Note the server shown next to it.
2. Rooms & devices → Import from Shelly Cloud → paste both → Fetch my Shelly setup.
3. Pair any cloud rooms that did not auto-match with a room here (name matching ignores accents).
4. Pick what to import — room photos, product images on tiles, full-size vs thumbnails — and Apply.
5. A custom room photo's cloud URL is unlisted but not private. Swap in a /local/… photo later if that matters.
6. To invalidate a key you have shared or leaked, change your Shelly account password — the key only rotates with it.

### Give one room its own look

Room styling is keyed by the room name, so renaming an area in Home Assistant orphans it — the Conflicts panel will tell you.

1. Design → Scope → pick the room (or expand it to reach one device).
2. Pick the room, then set its colours, tile style, columns or backdrop.
3. Anything you leave alone keeps inheriting from the card-wide settings.

### Make an i3 / i4 button control a light

The card only reacts to taps on the screen — it cannot give the wall button a job. The physical press is handled by the Shelly's own action/script or by a Home Assistant automation, and which of those you have decides the setup.

A relay with its own output (a 1PM, a Dimmer) needs none of this: its input toggles its own relay by default.

1. Design → Scope → expand a room → pick the switch → Input actions.
2. No automation, Shelly handles the wall itself: choose "Toggle entity" and enter the light, e.g. light.hall. Several entities work too, comma separated.
3. An automation already reacts to the button (a Shelly "Button N single push" device trigger): choose "Replay the press" instead — the row fires the same event the wall does, the automation runs, and nothing is configured twice. Hold and double tap can replay long and double pushes the same way.
4. Set "On hold" to "Dim the light while held" for a dimmer. Hold brightens, release, hold again darkens.
5. Optionally set a double-tap action, or point the Dropdown field at a select entity such as select.wled_preset.
6. If the switch does not show a keypad, its tile style is set elsewhere — set Device type "Input" to the Inputs style, or use the per-type panel.

### Show a reading from another device on a tile

A Wall Display XL has a light sensor but no temperature or humidity sensor; the room's readings come from a BLU H&T beside it. Borrow them and the tile shows them as its own — chips, graphs, gauge rings and the detail sheet included.

1. Design → Scope → expand the room → pick the device → Extra sensors.
2. Search for the sensor entity on the other device (sensor.blu_ht_temperature, say) and pick it. Several work.
3. The other device keeps showing the reading too, and a borrowed sensor never decides whether this device counts as online.

### Roll a colour scheme

The theme picker can roll a look for you, and keep the ones you like as named palettes.

1. Design → Colour theme. Global sets the card; pick a view, room, type or device first to set one just there.
2. 🎲 Random lands on one of the built-in presets.
3. ✨ Surprise me generates a palette from a random hue instead. Every text colour is contrast-checked against the surface behind it, so a roll is never unreadable.
4. 💾 Save keeps the colours you are looking at under a name — including a preset you have tweaked. Saved palettes appear as ★ swatches in the picker; ✕ on a swatch forgets it.
5. Rolling stashes the current colours as “Before roll” first, and picking a preset stashes them as “Before theme change”, so neither is a one-way door.

### Save a setup you can get back

Snapshots capture the whole card config. Slots live in this browser; the file export is what moves between devices.

1. Toolbar → 💾 Save → name it.
2. To restore: 📂 Load → pick it from the list.
3. Before anything drastic, use 📂 Load → Export to file and keep the JSON somewhere safe.
4. A config with embedded background photos can outgrow browser storage — if it warns you, use the file export.

### Show media players, locks, fans and vacuums

The card does not draw these itself; it can embed Home Assistant's own controls for them.

1. Design → Tiles (Global scope) → turn on Native controls.
2. It is off by default because each one embeds a native element, which costs render time on a large media fleet.
3. The controls appear as the "Native controls" block on the default tile style.

### Split a big dashboard into views

Views are tabs inside the card, each with its own filter and layout — useful once one scrolling wall stops being readable.

1. Views → Add view, name it, give it an icon.
2. Filter it by room, device type, or specific devices.
3. Override columns, tile size or tile style per view if that view needs a different density.
4. For a small wall display, set the view's **Layout** to **Glance**: one large Needs attention count (amber, or a teal tick when clear) over a chip per room with its lights on. It sizes itself to the screen. Make it the default view on that panel and keep a normal view next to it — tapping the number opens it.
5. Pin the handful of devices you touch daily with Favourites, and let a view show only those.
