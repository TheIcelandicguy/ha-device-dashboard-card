# HA Device Dashboard — Project Overview

A Home Assistant **Lovelace custom card** (frontend, TypeScript + Lit) that
auto-discovers Shelly devices from Home Assistant — or, in universal mode, every
device Home Assistant has — and renders them as a live, device-centric fleet
dashboard with per-device tiles, an expandable detail panel, sparkline history
graphs, a needs-attention summary, filtered views, themes, animated status
icons, and a full visual (GUI) config editor.

> This is a **frontend card**, not a Python integration. It registers the custom
> element `ha-device-dashboard` and is added to a dashboard as
> `type: custom:ha-device-dashboard`. It reads its data from Home Assistant's
> in-browser `hass` object (entity/device/area registries + live states) — it
> installs no backend component and (see §8) does **not** depend on the separate
> `device_pulse` integration.

---

## Table of Contents

1. [What it is](#1-what-it-is)
2. [Key features](#2-key-features)
3. [Installation](#3-installation)
4. [Configuration](#4-configuration)
5. [Architecture](#5-architecture)
6. [Config option reference](#6-config-option-reference)
7. [How it works](#7-how-it-works)
8. [Development & deployment](#8-development--deployment)
9. [Known limitations / roadmap](#9-known-limitations--roadmap)

---

## 1. What it is

- **Type:** Lovelace custom card for Home Assistant.
- **Card type string:** `custom:ha-device-dashboard`
- **Custom elements:** `ha-device-dashboard` (the card) and
  `ha-device-dashboard-editor` (its visual editor), registered from `src/index.ts`.
- **Package:** `ha-device-dashboard`, version **1.8.0** (`package.json`, kept in
  step with the newest `CHANGELOG.md` heading and the git tag — `npm run
  check:docs` fails if they drift), MIT, author `TheIcelandicguy`.
- **Stack:** Lit 3, TypeScript 5, bundled with Rollup to a single ES-module file
  `dist/ha-device-dashboard.js` (minified with terser for production).
- **Focus:** Strongly Shelly-oriented, but no longer Shelly-limited. Discovery runs
  in one of two modes (`config.mode`): the default `shelly` mode covers the HA
  `shelly` integration plus `bthome` (Shelly BLU sensors), while `universal` mode
  discovers every HA device with scoping filters to tame the volume. In both modes
  the card understands all Shelly device profiles and generations (Gen1/2/3/4 +
  BLE) and picks a sensible tile layout per profile.

The card is registered in the "Add card" picker via `window.customCards` with the
name **"HA Device Dashboard"** and description "Universal device fleet overview —
Shelly, ZHA, Hue, ESPHome, Matter and more." That is accurate in universal mode;
in the default Shelly mode only Shelly/BTHome devices appear (see §7).

---

## 2. Key features

- **Auto-discovery** — finds Shelly (and Shelly BLU/BTHome) devices registered in
  HA; no manual entity list required. Opt into `mode: universal` to discover every
  HA device, scoped by `universal_scope`, a built-in integration deny-list you can
  extend or override, and entity-domain allow/deny lists. Shelly devices are
  detected with the same fidelity in both modes, and a dismissible notice says
  how many devices the current mode and filters have dropped (§7).
- **Embedded Lovelace cards** — render your own cards above (`header_cards`),
  below (`footer_cards`) or inside a specific room's section (`area_cards`).
- **Delegated native controls** — `delegate_controls` renders HA's own control
  elements for long-tail domains (lock, media, fan, vacuum …). Off by default
  because each embeds a native tile element, a real render cost on large fleets.
- **Device profiles** — 15 profiles (relay, plug, dimmer, rgb, climate/TRV, cover,
  valve, energy, sensor, input, uni, wall_display, lock, media, generic), each with
  a badge, a default sensor-chip set, and a default tile block order.
- **All generations** — Gen1, Gen2, Gen3, Gen4, and BLE.
- **Room grouping** — devices grouped by HA area into collapsible sections; extra
  `name_groups` sections can be built from device-name prefixes.
- **Tile controls** — toggle relays/plugs, brightness sliders (dimmer/RGB),
  open/stop/close + position for covers and valves, TRV setpoint, input channel
  chips, and virtual-component controls, directly on the tile.
- **Sensor chips** — compact readings (power, temperature, humidity, voltage,
  battery, RSSI …) shown per tile; selectable by category.
- **Tile styles** — purpose-driven layouts: `default` (adaptive blocks),
  `power-monitor` (with `big-number`/`gauge`/`graph`/`compact`/`table` variants),
  `light-control`, `climate-control`, `cover-control`, `sensor-card`,
  `scene-button`; plus user-defined `custom:<key>` styles. "Smart tile styles"
  auto-picks a style per profile.
- **Expandable detail sheet** — clicking a tile opens an inline panel below the
  row with all channels, sensors, firmware/IP/RSSI/uptime, an All-Entities list,
  and taller history graphs.
- **Sparkline history graphs** — per-metric labeled line/area/bar graphs with time
  axis, peak/min markers, tick grid, and hover tooltip; window configurable
  (1–168 h). Every series ends at the sensor's **live** reading (a memoised "now"
  point excluded from auto-scaling and peak dots), so the graph label always
  agrees with the tile's chips.
- **Header stats** — clickable header chips (online/offline/power/energy/temp/
  humidity/light/rssi/alerts/updates) that open high-to-low device drill-downs.
- **Power bar** — optional mini wattage indicator at the tile bottom.
- **Views** — optional multiple named dashboard views (tabs). A view is what its
  filter pills select — profiles, entity domains, integrations, rooms (including
  **No Room**) — minus `exclude_devices`, optionally narrowed by an entity-id
  regex; plus per-view layout and style overrides. A view that matches nothing
  says which filter emptied it instead of rendering blank (§6, §7).
- **Needs attention** — a summary above the rooms listing offline devices, firing
  alerts, flat batteries and pending updates, grouped by integration once a fleet
  spans more than one, with `attention_muted_integrations` to stop an integration
  being counted without hiding it; and a firmware spread computed per integration.
- **Favourites** — devices pinned to a Favourites section.
- **Theming** — 8 built-in colour presets (`warm_dusk` default, `shelly_blue`,
  `dark_industrial`, `teal_terminal`, `brutalist`, `frosted_light`, `nordic_warm`,
  `midnight_purple`) plus fully custom palettes; bundled + Google-Fonts display fonts.
- **Animated status icons** — a large library of SVG animation presets (flame,
  snowflake, fan, pulse, bolt, bulb, water, sun, moon, wind, bell, thermometer,
  battery, star, wave …) assignable per device/entity for on/off states.
- **Per-scope styling cascade** — three families with fixed ladders
  (`src/cascade.ts`): **Tile** (device → type → room → view → card — theme,
  colour, tile style + variant, blocks, chips, elements, graphs, energy window),
  **Container** (room → view → card — columns, tile size, gap), **Card chrome**
  (view → card — header, card surface, typography). Saved looks
  (`custom_styles`, `style_presets`) are a side ladder between view and card,
  not a rung.
- **Responsive** — works in HA Sections view using CSS container queries; a
  mobile-optimised editor layout.
- **Visual editor** — full GUI editor (accordion tabs) with no YAML required; a
  read-only YAML tab for copying the generated config.

---

## 3. Installation

**Requires** Home Assistant with a dashboard that accepts custom cards. In the
default Shelly mode it reads the official **Shelly** integration (and BTHome for
Shelly BLU sensors); in universal mode any integration will do.

### The Marketplace (custom repository)

1. The Marketplace → three-dot menu → **Custom repositories**.
2. Add `https://github.com/TheIcelandicguy/ha-device-dashboard-card`, category
   **Dashboard**.
3. Install **HA Device Dashboard** and reload the browser.

### Manual

1. Copy `dist/ha-device-dashboard.js` to `/config/www/ha-device-dashboard.js`,
   and `dist/ha-device-dashboard-designer.js` beside it (the tile designer,
   loaded by the editor from the card's folder; not a resource).
2. **Settings → Dashboards → Resources** (or Edit Dashboard → Manage Resources)
   → add resource:
   - **URL:** `/local/ha-device-dashboard.js`
   - **Type:** JavaScript Module
3. Add the card to a dashboard (see §4).

> The repo's own deploy target is `Z:\www\community\ha-device-dashboard\` (an HA
> `www/community/...` path), giving the resource URL
> `/local/community/ha-device-dashboard/ha-device-dashboard.js`. See §8.

---

## 4. Configuration

The card works with zero configuration — it auto-discovers everything. Options are
added on top and can also be set entirely through the visual editor.

### Minimal example

```yaml
type: custom:ha-device-dashboard
```

### Fuller example

```yaml
type: custom:ha-device-dashboard
title: Shelly
theme: dark_industrial
columns: 3
tile_size: md
sort_by: power
show_offline: true
smart_tile_styles: true
areas:
  - Living Room
  - Kitchen
sensors:
  - power
  - temperature
  - battery
header_chips: [online, offline, power, alerts]
show_graphs: true
graph_sensors: [power, temperature]
graph_hours: 24
area_styles:
  Living Room:
    columns: 4
    headerBgColor: "#e65c00"
    tileBgColor: "#16213e"
    tile_style: power-monitor
device_styles:
  abcdef1234567890:
    color: "#4fc3f7"
    tile_icon: flame
```

The **authoritative** definition is `HADeviceDashboardConfig` in `src/types.ts` —
well commented, and the only file guaranteed to match the shipped behaviour.

`docs/card-reference.json` is the machine-readable model that drives editor
defaults and the offline HTML tools in `docs/tools/` (defaults, first-run values,
the 15 profiles, themes, tile blocks, header chips, and every editor control with
its config key, scope, default and advanced flag) — but it lags `types.ts`, so
check it against the type rather than trusting it alone.

> `README.md` was resynced with `types.ts` (2026-08-19, again 2026-09-02, and its
> Discovery / Views / Needs attention sections rewritten for v1.6.0) and is a
> fair summary — but `src/types.ts` remains the authority for the option surface
> whenever the two disagree.

---

## 5. Architecture

### Repo layout

```
src/
  index.ts              Entry point — imports the card + editor, registers
                        the <ha-device-dashboard> custom card metadata,
                        prints a BUILD_TAG marker to the console.
  build-tag.ts          BUILD_TAG, the release tag — its one home, shared by
                        the card bundle and the designer bundle.
  designer-loader.ts    designerUrl() and cardScriptUrl() (pure, tested) and
                        loadDesigner(): fetch the designer bundle from beside
                        the card on first use, refuse one whose build tag
                        differs; never throws. A load that failed is tried
                        again on the next press; one that worked is kept. The card's own URL comes from
                        document.currentScript or a stack trace, noted at the
                        top level of index.ts (noteCardScript), then resource
                        timing: no import.meta, so the bundle also loads as a
                        plain JavaScript resource.
  designer-ui/index.ts  Entry of the second bundle: registers <hdd-designer>,
                        <hdd-dz-workbench>, <hdd-dz-settings> and
                        <hdd-dz-preview>. Imports pure modules only.
  designer-ui/designer.ts  <hdd-designer>, the tile designer's shell: the
                        full-screen overlay (a native modal dialog on
                        document.body), its static open(), which builds and
                        wires it for the editor, the lists (My designs, On this
                        dashboard), the New design form, and the bar over a
                        design being edited — name, undo / redo, Use on,
                        Private / Published, Save, Close (asks first when there
                        are unsaved changes; closed by the editor going away,
                        it saves them to the private copy instead). Keeps its own working copy of the
                        config and sends whole configs (hdd-designer-config).
                        Renders <hdd-dz-workbench> / <hdd-dz-preview> once they
                        are registered, and owns the undo history their edits
                        (hdd-dz-edit) go into; Ctrl+Z is handled here. Below
                        700 px of the dialog's own width (a ResizeObserver on
                        it, never a device check) the phone layout: a two-line
                        bar (back, name, Save; the rest scrolling sideways),
                        the tab (phone-tabs.ts) kept here and passed to the
                        workbench, and the preview hidden — `shown` false,
                        which turns Live controls off — unless its tab is
                        chosen. Only the bar changes across 700 px: the edit
                        view is one template, so the workbench and preview are
                        the same elements either side and keep the selection,
                        the device and the pins (a typed name is kept too).
                        Open on a dashboard design asks which copy when
                        the private one differs (openChoice), and opens it
                        unsaved, storing no copy, when the list could not read
                        the account (listAll); Delete keeps the
                        row and says deleteFailedText(where) when the store's
                        remove is not gone; a forced close (close()) saves
                        through forcedCloseCopy, which never writes over a
                        private copy the dashboard's version is open over
                        (untouched: nothing; edited: a new "(unsaved copy)"),
                        and does nothing once the designer closed itself, so
                        Discard stays discarded; a dialog close the designer
                        did not start saves the same way. A design new to the
                        store is saved create-only (DesignStore.create), and
                        under a fresh id when its id turns out taken; the bar
                        reads published state from publishedAs alone, and
                        Publish never writes over a different dashboard design
                        (publishTarget); the dashboard's version opened unread
                        reads the list again at Save (unreadSaveTarget). A
                        private design is a dashboard design's copy only by
                        publishedAs, or by the same id and design with none
                        (privateFor). Save runs one at a time. The copy keeps
                        publishedSig, designSignature (store.ts) of what it
                        last published, and publishedBefore, up to 8 it
                        published there earlier; publishedOwnership tells Update
                        published copy and Unpublish when the dashboard holds
                        another card's design under the id ('foreign', or
                        'unknown' with no signature), and they ask Replace it /
                        Publish as a new design / Cancel first. An id
                        isUsableDesignId refuses (constructor, prototype) is
                        swapped for a fresh one at Save. An invalid design
                        takes any edit that adds no error
                        (invalidEditRefusal in model.ts). Publish runs one at a
                        time and back / Close wait for it. Use on
                        shows "after <name>" (useOnAfter). Its fleet comes from
                        a createFleetCache, as the workbench's and preview's do.
  designer-ui/workbench.ts  <hdd-dz-workbench>, where a design is built: the
                        parts palette, a real inert <ha-device-dashboard> (the
                        element the card bundle defined; never imported)
                        narrowed to one device of the design's kinds with the
                        draft as its only design, a transparent overlay that
                        hit-tests designRects() and draws the selection outline
                        and the amber drop marker, a device picker, the outline
                        and breadcrumb, and the settings panel. Pointer drags
                        (4 px to start) insert from the palette or move a part;
                        Enter on a part adds it from the keyboard; Delete or
                        Backspace on the outline, breadcrumb or overlay only;
                        Alt+Up / Down among siblings, Alt+Left out of the
                        container (outdentPart), Alt+Right into the one beside
                        it (indentPart); the selected outline row shows the
                        same four as 40 px buttons (moveButtons) and Remove
                        (removeButton), focusable with aria-disabled where
                        they cannot act, which then say why. The settings'
                        Remove part sends hdd-dz-remove. Keys and
                        buttons are both partMove; the selection follows the
                        part's new path. A refused edit shows its reason for
                        4 s; a made one is said in the same polite status
                        (addedText, movedText, removedText).
                        "Show layout" (on unless this browser remembers it
                        off): the card draws layoutDraft(design), spaced out
                        with a stand-in at the end of every container, and the
                        overlay draws layoutMarks — container outlines with
                        their names, and a "+" slot button per container. A
                        chosen slot takes the next palette taps (slotAfterAdd);
                        selecting a part, Escape or any other edit to the
                        design lets it go; a part it refuses (slotRefusal) is
                        aria-disabled and says why. The marks show during any
                        drag, dimming containers that would refuse the part.
                        Only the card sees the spaced copy: edits, the history
                        and every save are made from the design.
                        A per-channel block draws once per channel, so its
                        parts have a rect per repeat and the selection outline
                        covers them all; a design with one opens on the device
                        with the most channels (pickBenchDevice), and moves
                        there when its first block is added, unless the user
                        picked the device (benchNeedsPick). In the phone
                        layout (`narrow`) the tile block comes first and is
                        sticky (at most 40dvh), then the tab strip (role
                        tablist; Left / Right / Home / End; Alt+Arrow stays
                        the part moves') under a handle (a full-width button:
                        a tap or a 24 px drag down hides every panel, the
                        tile block then filling the room above the strip;
                        a tap, a drag up or a tab opens them), then the
                        chosen panel; Parts is two
                        columns, where a finger swipe scrolls, a tap adds and a
                        part drags only after a 350 ms hold (partPress; a
                        non-passive touchmove then stops the scroll, so it can
                        go up onto the sticky tile; pressAfterMove decides a
                        hold whose timer runs late, and a press past 8 px stays
                        a scroll to its release, whose click paletteClickAdds
                        suppresses); --dz-stage-h, the tile block's height, is
                        every panel control's scroll margin, so focus never
                        lands under the tile; a visualViewport resize scrolls
                        the focused settings field between tile and keyboard.
                        Its devices and roles come from createFleetCache, and
                        the missing-reading line is kept until the design, the
                        device, the config or the states change; the card is
                        kept in step by syncCard. A tile whose design asks for
                        a span of 2 or more is drawn one cell wide here, with
                        spanBenchNote's line under it.
                        Sends hdd-dz-edit { design } and hdd-dz-tab { event }.
  designer-ui/preview-pane.ts  <hdd-dz-preview>, the design on a few real
                        devices: one inert card showing pickPreviewDevices
                        (pinned devices always included; up to 4, drawn in
                        the card's own order) with previewConfig, a Pin a
                        device picker, "No device of this kind is on this
                        dashboard." when there are none, one line naming the devices the draft does
                        not fit (they draw their normal tile), and Live
                        controls — inert off on this card only, with "Controls
                        now switch real devices." shown while on; off again for
                        every design opened, and whenever `shown` goes false
                        (the phone layout hid it). While the draft's span is 2
                        or more (previewWide) the card has two columns, the
                        first device draws the whole draft and the others the
                        draft without its span, under previewSpanNote's
                        caption, which names that first device. Escape closes the card's detail
                        sheet here; a more-info request is stopped at the pane.
                        Its card is kept in step by syncCard; `inert` is set
                        here, by Live controls, never by syncCard.
  designer-ui/card-host.ts  mountCard: the one place a designer card is made —
                        createElement('ha-device-dashboard') (never imported),
                        inert, config and hass, appended, and its discovery /
                        delegate notices turned off through the card's own
                        _discoveryNoticeDismissed / _delegateNoticeDismissed
                        fields (check:designer asserts no notice shows).
                        syncCard (with a CardSync per card, newCardSync): the
                        workbench's and the preview's one way to create the
                        card, hand it a config when its key changes and hass
                        when that does, and wait for the draw; it never sets
                        inert after creating the card. Also closeDetailSheet.
                        DOM code.
  designer-ui/settings-panel.ts  <hdd-dz-settings>, the selected part's
                        settings: text source / own text / size, value role /
                        unit / size, toggle role, a row's, column's or grid's
                        direction (side by side / stacked / grid,
                        setDirection), a grid's columns (1–6), a container's
                        gap / align / justify (a per-channel block has no
                        direction, one line on how it lays out), a channel-role
                        part's Channel (First or 1…n; "Channel: every channel
                        (from the Per channel block)" inside a block,
                        channelSetting), and grow; and the look:
                        Colour and Background as swatches (Theme default, the
                        six theme colours in the tile's real colours, Custom:
                        the browser's colour picker and a hex field, through
                        colour.ts), Weight on a text, value or Label, Show
                        icon on a role-bound value, a switch's Shape, a
                        slider's Thickness; and with nothing selected the Tile
                        settings (the tile's Background and Accent, Corner
                        radius, Padding, Minimum height and Width in columns,
                        tileNumberPatch, with spanNote when the room has fewer
                        columns). Each change is one
                        hdd-dz-patch, which the workbench makes one updateNode
                        (setDirection for a direction); a colour picker's
                        in-between values are patches marked draft, which the
                        workbench draws on its tile and never sends.
  designer-ui/colour.ts  The colour control's decisions, pure: COLOUR_TOKENS
                        (Accent, Text, Muted, Surface, Warning, OK),
                        parseColour (empty = theme default, a token, a hex with
                        or without #, lower-cased; else "Use a theme colour or
                        a hex colour such as #38d9c0."; validate.ts's
                        HEX_COLOR, so #rgba is refused), colourKind,
                        colourTargets (Colour on text, value, icon, Label,
                        bar, switch, slider; Background on row, column, grid,
                        Per channel and Label, but not on the root, whose
                        background the Tile settings' Background is),
                        TOKEN_PROPERTY / themeColours
                        (the swatches' real colours from the card's computed
                        style) and pickerHex (the native picker's #rrggbb).
  designer-ui/drop.ts   dropTarget: the innermost container under a point and
                        the gap nearest the pointer along its axis, judged by
                        the children drawn in that box (every repeat of an each
                        shares a path), with a marker rect; a grid is judged
                        by line (cells that overlap vertically), then by x
                        within the line, its marker a bar beside the cell; the
                        dragged part and its insides are never a target. Pure.
  designer-ui/bench-model.ts  The workbench's decisions, pure: insertPart,
                        movePart, deletePart, shiftPart, outdentPart /
                        indentPart (out of a container to just after it; into
                        the container before it, else the one after; both
                        through movePart, so they return the part's real new
                        path; the placeholder is not moved), partMove /
                        moveButtons (one decision for Alt+Arrow and the
                        outline's buttons) over model.ts (moving
                        or deleting a container's last child also removes the
                        containers that leaves empty, in one edit — the root
                        keeps a spacer; the first real part in a fresh Row or
                        Column replaces its spacer), boxesFor (drop boxes from
                        rects plus the design tree; a container holding only
                        the placeholder is drawn 0 x 0, so targetRect makes it
                        24 px each way, and the root's box covers the whole
                        tile), setDirection (a row, column or grid turned into
                        another, children and style kept; a new grid gets
                        columns: 2, a former one loses columns),
                        gridColumnsPatch, insideEach / hasEach (a part landing
                        in a per-channel block loses every channel in it, in
                        the same edit; a block into a block is refused, in the
                        designer's words — model.ts's UI_REASONS, which also
                        rewords "nested deeper than 12 levels"), channelChoices / channelPatch /
                        channelSetting / rolePatch, missingFor / missingLine
                        (what the device lacks — a reading, or a fixed channel:
                        "…has no channel 2"), outline and breadcrumb
                        labels, the settings' role choices, weightChoices,
                        iconOffered / iconPatch (off removes the key),
                        benchConfig (the
                        workbench card's config) and previewConfig (the
                        preview's: several devices, the draft at the card rung,
                        every other rung's design taken out); one narrowing for
                        both, never written back.
  designer-ui/styles.ts  The designer's CSS: the editor's dark tokens, teal for
                        live, amber for attention, overridable --hdd-dz-* vars;
                        controlStyles (shared buttons, fields, chips) and the
                        workbench's, settings panel's and preview's blocks; the
                        workbench and preview sit side by side from 1240 px and
                        stack below it; below 700 px the phone layout
                        (dialog.narrow, :host([narrow])), the dialog 100dvh
                        tall and the scrolling column padded at the bottom by
                        --dz-bottom-reserve (the safe-area inset + 8 px, or
                        72 px where a phone reports none). The dialog reads
                        the four insets once as --dz-safe-* and pads its top
                        and sides by them, so every view stays clear of a
                        status bar or notch; 0 on a desktop.
  designer-ui/shell-model.ts  What the shell shows, pure: discoverDevices (the
                        card's discovery with the config's settings), fleetOf
                        (each device's kind, the editor's override first),
                        devicesOfKinds, createFleetCache (discovery keyed on
                        hass.entities / devices / areas, the config and
                        statesReadyCount — not on each hass push; roles
                        worked out per hass.states, the same object back while
                        equal), the two list rows, openChoice (which copy Open
                        opens, or ask), blankDesign, useOnChoices (views, rooms
                        with No room, device search, ticked from usesOf, each
                        with useOnAfter: the earlier design at that rung for
                        the same kinds), scopeLabel, and
                        publishLabel ("published" always says it is stored
                        when the dashboard is saved: the designer never sees
                        the saved config).
  designer-ui/model.ts  The designer's tree edits, pure and immutable: nodeAt,
                        insertNode, moveNode, removeNode, updateNode, addressed
                        by the expander's paths (root.children.1…). Each ends
                        in validateDesign; a failing edit is refused with a
                        one-line reason (UI_REASONS rewords the block-in-block
                        one).
  designer-ui/history.ts  createHistory: undo / redo over whole designs, and
                        dirty() against the design last marked saved.
  designer-ui/palette.ts  rolesAvailable (the union of resolveRoles over the
                        chosen devices), paletteFor / paletteNote (the parts
                        that can be dropped — row, column, Grid, Space, Per
                        channel (an each over the channels) when a device has
                        more than one channel or any channel role, name, room,
                        a value per reading, a bar per reading with a range,
                        an icon per state role, a Label, switch, input button,
                        and a brightness / position / temperature slider where
                        the devices have that role — or why only layout and
                        text), simpleDesign (the starter; a brightness slider
                        line for dimmable devices) and newDesignId (a slug; with
                        the account unread, four random characters after it,
                        the randomness injected). Pure.
  designer-ui/phone-tabs.ts  The phone layout's decisions, pure: DZ_TABS (Parts,
                        Outline, Settings, Preview), isNarrow (< 700 px of the
                        designer's width, or < 500 px of its height: a phone
                        on its side), sizeAfter / narrowAfter (that height is
                        the tallest seen at the width, and never switches the
                        layout while a field has focus), isTypingTarget,
                        tabAfter (a tap selecting a part on the
                        tile or a breadcrumb shows Settings; adding a part
                        keeps the tab; Remove part in Settings shows Outline;
                        another design starts on Parts; crossing 700 px keeps
                        it), moreFade (which edge of the top bar's scrolling
                        second line fades), tabByKey (never with Alt,
                        Ctrl or Meta), panelShown, liveAllowed (both told
                        whether the panels are collapsed), sheetAfter and
                        handleGesture (the handle: a tap toggles, a drag of
                        SHEET_DRAG, 24 px, collapses or opens, a tab or
                        another design opens, leaving narrow clears it),
                        fieldScrollDelta (a focused field between the sticky
                        tile and the keyboard), and what a press on a part in
                        Parts is: partPress (a finger in the phone layout
                        scrolls, taps, or drags after a 350 ms hold; a mouse,
                        a pen or the wide layout drags after 4 px),
                        pressAfterMove (one move: the hold is decided from where
                        the finger was before it, so a late hold timer still
                        holds, and the furthest distance only grows, so a press
                        past 8 px is a scroll to the end), pressBlocksScroll,
                        pressRelease and paletteClickAdds (a click its press
                        suppressed adds nothing, however late it comes; a
                        keyboard click always adds).
  designer-ui/preview-pick.ts  pickPreviewDevices: pinned devices, then one per
                        output-channel count, then an unavailable one; and
                        pickBenchDevice, the workbench's first device (the most
                        channels for a design with a per-channel block), and
                        benchNeedsPick, when it picks again. Pure.
  designer-ui/store.ts  createUserStore, the DesignStore for designs not yet
                        published: the user's Home Assistant storage
                        (frontend/get|set_user_data, key
                        ha_device_dashboard_designs), localStorage when HA
                        refuses. save says where it went; remove says whether
                        it is gone, and if not which place kept it (account:
                        HA unreadable or refusing, nothing changed; browser:
                        this browser's copy could not be written);
                        list merges both, newest per id (listAll also says
                        whether the account was read); unknown shapes are
                        skipped, never lost.
                        hass and storage are injected, so it is tested.
  designer-ui/config-ops.ts  publishDesign, unpublishDesign, setUseOn, usesOf, rungIds:
                        immutable edits of designs and the rungs' design key
                        (an id added before a none, never twice; a list of one
                        is a string; an emptied key, block or map is removed).
                        Never touches the private copy. Pure.
  ha-device-dashboard.ts  The main card LitElement (~5.0k lines): config, hass
                        wiring, device grouping, the discovery notice, the
                        needs-attention block, header, tiles, detail sheet,
                        graph fetching, CSS-var/style building.
  editor.ts             The visual editor LitElement
                        <ha-device-dashboard-editor> (~7.8k lines): accordion
                        tabs, live preview, YAML export.
  editor-layout.ts      Data-driven EDITOR_LAYOUT — tabs/sections spec that the
                        editor renders from (section-registry refactor).
  cascade.ts            EVERY resolution cascade as pure functions — the three
                        families (Tile / Container / Card chrome), style +
                        custom-style + legacy-alias resolution, blockLayout,
                        elementVisible + elementDefault, sensorSelection,
                        showGraphs, energyPeriod. Tested by test:card.
  design-scope.ts       The Design tab's scope model as pure functions
                        (scopeCanSet, scope keys, device grouping, override
                        collection) and designConflicts(), the tile-design
                        lines of the Conflicts panel. Tested by test:card.
  sensor-pick.ts        What a sensor tile leads with and what it chips —
                        isMeasurement/isReading, pickPrimarySensor,
                        pickPrimaryBinary, pickSecondarySensors. One predicate
                        shared by both selections, which had drifted apart.
  sensor-keys.ts        The `sensors` / `graph_sensors` list, which holds
                        device_class keys AND entity ids in one list, told
                        apart by the dot. isEntityKey, classKeys, entityKeys,
                        namedEntitiesOn, selectAllKeys.
  view-filter.ts        Which devices a view shows: the AND-ed gates (profiles,
                        domains, integrations, areas, legacy devices,
                        exclude_devices, entity-id regex), one implementation
                        shared by the card that renders them and the editor
                        that counts them. Records what each gate removed, so an
                        empty view can name the one that emptied it instead of
                        rendering blank. NO_AREA ('') is the No Room key.
                        applyCardFilter() is the card-wide step before it
                        (rooms, `devices`, `hidden_devices`, `show_offline`).
  yaml-out.ts           toYaml() — the text on the editor's YAML tab. Quotes
                        any string that would not parse back as itself.
                        Tested by test:card.
  import-guards.ts      Shape checks for values the editor did not write: a
                        snapshot file, a localStorage entry, a style block
                        being patched. Tested by test:card.
  glance.ts             glanceSummary() — the numbers behind a view with
                        `layout: glance`: the Needs attention count (same
                        items and muting as the full view) and lights on per
                        room. Pure; the card only draws it.
  house-info.ts         houseInfo() — a free tile's house info parts (`info:`):
                        lights and switches on, covers and openings open,
                        locks unlocked, alarms, power, offline, the Needs
                        attention count, batteries, updates, devices, people
                        at home, Home Assistant's version, the clock and the
                        date. Composes attention.ts as glance.ts does, and
                        works the fleet out once per states object. Pure;
                        tested by test:card.
  states-ready.ts       statesReadyCount() — how many registry entities of
                        discovered domains have a state, and how many of those
                        a device_class, as one number: the key the card's device
                        cache and the designer's fleet cache both use, so they
                        rebuild on the same state arrivals. Pure; both bundles
                        import it.
  typed.ts              typed() — the Lit directive text and number fields of
                        the designer's Settings and Blanks panel and of the
                        panel card's editor bind with: a field with focus is
                        written only when its bound value itself changed, so a
                        state push never wipes typing. Lit only; both bundles.
  channels.ts           deviceChannels() — a device's switchable / dimmable /
                        driven channels in one fixed order (rank, then
                        registry order — never the entity id), each with its
                        own power and energy sensor; input-only hardware gets
                        its inputs. The primary switch, cover, valve and TRV
                        lookups read through it. Pure.
  designer/roles.ts     resolveRoles() / readRole() — maps a device's roles
                        (state, power, brightness, battery…) to its entities
                        and reads them, for tile designs that bind to roles
                        rather than entity ids. Built on channels.ts. Pure.
  designer/validate.ts  validateDesign() — turns untrusted YAML-derived data into
                        a typed TileDesign or a capped list of path-tagged
                        errors, with depth and node limits. Also the panel
                        format (`panel: true`: a screen, blanks, an each over a
                        list blank, `sum`, buttons and steppers), which only
                        the room panel card draws: Special tiles skips a panel
                        and the designer leaves panels out. Pure.
  designer/compile.ts   compiledFor() — validates a tile design once and caches the
                        result (by object identity, then by the design's JSON,
                        64 entries) so the render path never re-validates. Pure.
  designer/expand.ts    expandDesign() / shouldFallBack() — resolves a compiled
                        design for one device: repeats each per channel, drops
                        what the device lacks, applies states styles; every
                        drawn node carries its source `path`. Pure.
  designer/render.ts    renderDesign() / renderDesignError() — the thin Lit layer
                        that draws an expanded design. Fixed lookup tables only:
                        no design string reaches CSS or HTML unescaped. Each
                        node's element gets `data-p` (its path), the wrapper
                        `data-d` (the device id). Draws a free tile's buttons,
                        stepper and warm–cool slider, a panel's fit canvas and
                        its list blocks; calls nothing itself.
  designer/press.ts     The numbers and timing of a press, pure: the hold
                        (400 ms, 14 px), which way a held drag dims (sideways
                        on a button twice as wide as high, else up and down),
                        the send rate while dragging (200 ms),
                        how long an asked-for state shows (4 s), which call a
                        button makes, kelvin in 50s (the range's ends kept),
                        setpoint steps, the throttle for keys and drags, and
                        the pending values laid over the states, with the
                        bookkeeping a host keeps for them (ask, hold, settle,
                        next expiry) as pure functions.
  designer/gestures.ts  The DOM listeners render.ts puts on those parts —
                        pointer, touch, click and keys — so the card and the
                        panel card share one press and write none of their own.
                        A pointer click just after a release that acted (a page
                        turned, a prompt opened under the finger) is dropped.
  designer/error-words.ts A validator message as a person reads it: the
                        designer's words where it has them, never a path. The
                        designer's line under an invalid tile and the panel
                        card's error tile both read it. Pure.
  designer/tile-look.ts tileLook() — a design's `tile` block as the tile's inline
                        style (background, accent, radius, padding, min-height;
                        colours through colorValue, numbers clamped again) and
                        its span, capped by the grid's columns. Pure.
  styles/designer.ts    The `dz-` CSS block for designed tiles and the token →
                        palette-variable mapping.
  detection-report.ts   The redacted "what did the card detect" report behind
                        the editor's Copy detection report button, built from
                        an allow-list of the fields detection reads — no names,
                        areas, entity ids or addresses. Its rows paste straight
                        into the detection fixtures. Also createScrubber(), the
                        MAC / hex-id / IP rules the fixture harvest shares.
  room-filter.ts        The `areas` filter as pure functions. The unassigned
                        bucket ('' — "No Room") is a room like any other;
                        leaving it out of the key universe silently dropped
                        every device without an area.
  update-policy.ts      computeUpdateReason() — should the card re-render.
                        The element keeps only the parts needing a DOM
                        (starting the coalescing timer, stamping the clock).
  font-options.ts       The one font catalogue. CDN_FONT_FAMILIES is derived
                        from FONT_OPTIONS rather than declared twice.
  types.ts              All config + data model types (single source of truth
                        for options); HADeviceDashboardConfig.
  helpers.ts            Device discovery (getAllDevices, the
                        DEFAULT_EXCLUDE_INTEGRATIONS deny-list,
                        deviceInUniversalScope, DiscoveryStats), the
                        ProfileProvider registry behind getDeviceProfile,
                        ALL_PROFILES / ALL_DEVICE_DOMAINS (the view-filter pill
                        vocabularies), tile-block/sensor/graph constants and
                        defaults (incl. STYLE_ELEMENTS with per-element
                        defaults), value formatters, config migration.
  help.ts               The ? Help content; docs/GUIDE.md is generated from it.
  palette.ts            Random theme/palette rolls with WCAG floors (test:palette).
  attention.ts          The needs-attention summary logic, pure: attentionItems,
                        groupAttention (by integration), splitMuted,
                        firmwareGroups / firmwareByIntegration, lightCounts.
  shelly-cloud-import.ts  Shelly Cloud room/device matching for the importer.
  themes.ts             THEME_PRESETS (8 palettes) + apply/detect helpers.
  anim-icons.ts         SVG animated status-icon library + renderer.
  fonts.ts              Bundled offline @font-face CSS (BUNDLED_FONT_CSS).
  tiles/                Per-style tile renderers (see below).
  detail/detail-sheet.ts  The expanded per-device detail panel.
  styles/               main.ts / tiles.ts / detail.ts — Lit css blocks.
  translations/         en.ts / is.ts — the string catalogues; localize.ts
                        holds the pure translate() and the ambient t().
scripts/fixtures/       Real device rows for detection tests, plus the expected
                        results. Data, not code — regenerate with
                        `npm run fixtures:harvest` rather than hand-editing,
                        except the `why` notes, which are the part a machine
                        cannot recreate. Also the designs baselines, and
                        room-panel-first.js, the first room panel's bundle
                        that check:designs compares the panel's taps with.
docs/                   README, card-reference.json, shelly-reference/, tools/.
dist/ha-device-dashboard.js   Built bundle (committed).
dist/ha-device-dashboard-designer.js   The tile designer, loaded on demand (committed).
rollup.config.mjs, tsconfig.json, package.json, hacs.json
update.ps1              Git-sync + build + deploy helper.
```

### Main card class — `ha-device-dashboard.ts`

`HADeviceDashboard extends LitElement` (`@customElement('ha-device-dashboard')`).
Key elements:

- Lovelace hooks: `setConfig()` (runs `migrateConfig`), `getConfigElement()`
  (returns `ha-device-dashboard-editor`), `getStubConfig()`, `getLayoutOptions()`.
- `@property hass` receives the Home Assistant object; a `shouldUpdate()` override
  caches the device list and **throttles** re-renders so heavy Shelly sensor churn
  (power sensors pushing every ~1–2 s) doesn't re-render the whole fleet
  continuously (2 s coalescing for pure sensor updates). A new `hass.entities`,
  `devices` or `areas` object — a device renamed, moved or paired — renders at
  once, since such a change often comes with the same states.
- A throw while one tile is built draws that tile as its name and "This device
  could not be drawn." (logged once a device) rather than blanking the card.
- Hand-written list filters (`areas`, a view's `filter` lists) read a single
  value as a list of one and a number as its text (`readList` in
  `view-filter.ts`), so `areas: [101]` matches the room "101".
- Caches: device list, per-device profile, and the computed card-level CSS-var map
  (rebuilt only when config changes — important because background images can be
  large data URLs).
- Local UI state (not saved to YAML): open/closed areas, expanded detail device,
  graph data, drag positions, and the active view (persisted in `localStorage`).

### Tile renderers — `src/tiles/`

Each tile style is a standalone render function called by the main card:

- `power-monitor.ts` — relay/plug/energy power view (big-number/gauge/graph/
  compact/table variants).
- `light-control.ts` — dimmer/RGB colour + brightness controls.
- `climate-control.ts` — TRV / wall-display thermostat dial.
- `cover-control.ts` — blind/shutter/roller graphic + open/stop/close.
- `sensor-card.ts` — big primary value + sparkline + trend badge.
- `input-control.ts` — the i3/i4 channel keypad.
- `scene-button.ts` — large tappable icon button (input/generic).
- `block-tile.ts` — the `default` adaptive block-grid tile (name_row, sensors,
  graph, dimmer, cover/valve/trv controls, relay/input channels, power_bar,
  virtual_controls, badges).
- `delegated-control.ts` — native HA control elements for long-tail domains
  (lock/fan/vacuum/…; media players have their own `media_controls` block), used by the `delegated_controls` block when
  `delegate_controls` is on. Imported directly from `src/index.ts`.
- `tile-parts.ts` — shared sub-components used across tiles, including
  `chipsInHeader()`, the single predicate for the opt-in `header_chips`
  ("Chips in the name row") placement on power-monitor and sensor-card.
- `tile-context.ts` — the `TileCtx` type and helper interfaces (SensorChip,
  TrvInfo, CoverInfo, GraphEntity, FirmwareInfo, VirtualControl, …) passed into
  every renderer.

### Room panel — `src/room-panel.ts`

`custom:hdd-room-panel`, a second, small card in the same bundle: one room on
one small wall display, filling the window below where it starts (or `height`)
and never scrolling. It hosts the design engine: its `design` (a panel,
`panel: true`) goes through `compiledFor`, `expandFree` with the config's
`fill`, and `renderDesign`, so its parts, presses, holds and drags are a free
tile's (`designer/gestures.ts`); the card makes the calls, keeps what a press
asked for (`designer/press.ts`'s pending helpers) and redraws only when an
entity the design or the fill names changes. It does no discovery, so its work
does not grow with the fleet.

`room-panel-logic.ts` is its pure half, covered by `test:card`: `panelSource`
(the config's design and fill, or the old config converted, or an error),
`legacyToDesign` (the config of before panel designs — title, readings, lights
with scenes and warm–cool, heating — as a panel design and its fill, laid out in
30 rows on the proportions of a 464 × 404 screen, at the original's heights for
the header, scene rows, strip and heating rows, and shrunk in a fixed order when
it does not fit), `watchedIds`, `fillNames`, `panelHeight`, `pickerEntry` and
`stubConfig`. `npm run build:room` builds it alone into `.tmp-room/`, and
the environment variable `ROOM_TAG`, set to a tag, builds it under another element and card type, so a new panel
can be tried beside the one a display runs (`npm run build:room:local` never
copies it anywhere).

`room-panel-editor-logic.ts` is the pure half of the panel card's editor,
covered by `test:card`: which of four bodies a config gets (`editorState`: a
panel design, an invalid one, the old keys, nothing), the design's blanks as
rows with what this display fills them with (`blankRows`, with the fill's keys
no blank declares listed apart, and a list item the display cannot use kept in
its place), and the edits — a blank set or cleared, a list's items added,
removed, moved, named and given an icon, a text list's words, the strays
removed, the old config converted (`convertLegacy`, through `legacyToDesign`),
the designer's answer written (`withDesign`), height and language — each a
new config in which every key it did not edit keeps its value and its place.
The domains a blank's kind accepts are `BLANK_KIND_DOMAINS` in
`designer/validate.ts`, the one table the designer's Fill reads too.

`room-panel-editor.ts` is the editor itself, `hdd-room-panel-editor`, which
the panel card's `getConfigElement()` returns so Home Assistant's edit dialog
shows it in place of YAML. It is in the card's bundle, behind its own define
guard, and draws with the theme's variables. For a panel design it shows the
name and screen, then Fill — a field per blank (Home Assistant's entity picker
when the page has it, else a text field with a list of that kind's entities),
a list's items with Name, Icon, Up, Down and Remove, and Add —, the fill's
keys no blank uses with one Remove (the only thing that takes them out), then
Language and Height (a stored "350px" shown as 350). A typed or picked id that
is not one, or is of a domain the blank does not take, is refused with the
reason, nothing written and the field set back; a list longer than the 40
items the display draws says so under it. An invalid design
shows its first error; the earlier room settings keep working and offer
Convert to a design behind a question asked in the editor; no design says so.
Every edit is one `config-changed`, and an edit that changes nothing sends
none. Its Design panel button loads the designer as the main editor's Design
tiles does and opens it on this display's panel alone: no lists, one use
called "This display" holding the card's fill, Apply in place of Save (the
design and the fill, written back through the editor; a blank removed in the
designer takes its key with it), Save a copy to My panels, and no Publish.
Unapplied work is asked about on Close, and kept as an unsaved copy in My
panels when the editor goes away; an Apply no editor took says so and stays
unapplied. Whether a designer is open, and whether the editor is still on the
page, is asked after the designer has loaded, so a double press opens one and
a load that ends after the dialog closed opens none. Every new `hass` goes to
the open designer; the editor itself draws again only when the entities, the
registry or the language changed. Where the card cannot find its own URL (the
stand-alone panel file), Design panel is not drawn and a line says it comes
with the card's own bundle.

### Detail view — `src/detail/detail-sheet.ts`

`renderDetailSheet(...)` produces the expandable panel shown below a tile row: all
channels, full sensor list, firmware/IP/RSSI/uptime, the All-Entities list, and
the taller history graphs with a 24 h / 7 d / 30 d range selector.

### Editor — `editor.ts` + `editor-layout.ts`

The GUI editor is organised into accordion tabs — **Rooms & devices**, **Views**,
**Design**, **Graphs & Sensors**, and a read-only **YAML** tab — with an
**Advanced** toggle that reveals advanced controls and a **Defaults** overlay for
the first-run look (theme, default tile style, columns, smart styles).

**Design** is scope-first and replaced three earlier tabs (Card & Theme, Device
styling, Header). You pick a scope — Global, a view, a room, a device type, or one
device — from a grouped map, and one control list redraws for that layer. Controls
are grouped by the three families in `cascade.ts`, each row naming where its value
comes from, and a family a scope cannot set is shown greyed with the reason. The
scope model is `design-scope.ts` (pure, tested); the section bodies the retired
tabs owned are still in the registry and rendered by Design at Global scope. Two
scopes carry ladder-less extras: Global holds the card-wide sections, and a room
holds **Room chrome — this room only** (backdrop photo, tile gap, room-block and
header colours, per-room header chips, button shapes). The Blocks canvas only
renders when the scope's effective style is the adaptive one — otherwise a notice
names the style in force and points at Elements. Tapping a device tile in the
edit-dialog's live preview jumps to that device's scope (a cancelable
`hdd-editor-goto` window event; with no editor listening the tap opens the
detail sheet as usual).

**Rooms & devices** carries the **Discovery** section: a Shelly only / Universal
mode pill, and in universal mode a scope pill row (Real devices / Controllable /
Everything) and two checklists — *Hide integrations* and *Hide entity types* —
built from what `getDiscoverySources` finds in the running instance. They write
`exclude_integrations` / `exclude_domains`; the force-include keys are YAML-only.

**Views** renders one card per view with a live `matched/total` count computed
through the same `applyViewFilter` the card renders with. The filter block is
headed *"Filter — pick what to include. A group with nothing picked includes all
of it."* and holds pill groups with Select all / none: **Profiles** (from
`ALL_PROFILES`), **Entity domains** (advanced, from `ALL_DEVICE_DOMAINS`),
**Integrations** (only when the fleet spans two or more, each pill labelled with
its device count) and **Areas** (from `areaKeyUniverse` over every discovered
device, so a **No Room** pill exists whenever anything is unassigned). Below the
pills, **Exclude devices** is a checklist that takes individual devices back out;
the old per-device *include* list is gone. An entity-id regex field (advanced)
flags an invalid pattern inline.

Structure is being migrated to the data-driven `EDITOR_LAYOUT` spec (the Graphs tab
is wired to it first; the others render bespoke bodies and must render registry
sections explicitly). The font catalogue has one home, `src/font-options.ts`;
`CDN_FONT_FAMILIES` is derived from it, and `check:docs` fails if a second
declaration reappears.

---

## 6. Config option reference

Top-level keys of `HADeviceDashboardConfig` (`src/types.ts`). Defaults are the
runtime defaults from `docs/card-reference.json` where applicable.

### Discovery

| Option | Type | Default | Description |
|---|---|---|---|
| `type` | string | — | Must be `custom:ha-device-dashboard`. |
| `title` | string | `Shelly` | Header title text. |
| `mode` | `shelly`\|`universal` | `shelly` | Discovery breadth. `shelly` = entities on the `shelly` / `bthome` platforms only (non-Shelly BTHome vendors dropped); `universal` = every HA device, filtered by the five options below. Shelly devices get full-fidelity Shelly detection in both modes. |
| `universal_scope` | `all`\|`devices`\|`controllable` | `devices` | Universal only; tested per device after merging. `devices` = devices with a primary controllable entity **or** a primary sensor with a recognised `device_class` (drops routers, PCs, browsers, pure-diagnostic integrations); `controllable` = only devices with a controllable entity; `all` = raw firehose. |
| `include_integrations` | string[] | — | Universal only. Force-include platforms the deny-lists removed (e.g. `['mobile_app']`). Wins over both deny-lists. YAML only. |
| `exclude_integrations` | string[] | — | Universal only. Added to the built-in deny-list `DEFAULT_EXCLUDE_INTEGRATIONS` (`mobile_app`, `browser_mod`, `hassio`, `systemmonitor`, `backup`, `sun`, `nws`, `netgear`, `tplink_router`, `huawei_lte`, `huawei_ont`, `asuswrt`, `fritzbox_tools`, `fritz`). Case-insensitive. |
| `include_domains` | string[] | all | Universal only. Entity-domain allow-list; when set, only these. YAML only. |
| `exclude_domains` | string[] | — | Universal only. Entity-domain deny-list (e.g. `['update','camera']`). Wins over `include_domains` on a clash. `device_tracker` is never discovered in any mode. |
| `header_cards` / `footer_cards` | LovelaceCardConfig[] | — | Your own Lovelace cards rendered above / below the device grid. |
| `area_cards` | Record<area, LovelaceCardConfig[]> | — | Cards rendered inside a specific room's section, above its tiles. |
| `dimmer_hold` | boolean | `false` | Hold-and-drag to dim, turning the light on if it's off; replaces the narrow-tile brightness slider (never both). |
| `delegate_controls` | boolean | `false` | Render native HA controls for long-tail domains via the `delegated_controls` block. |
| `energy_period` | EnergyPeriod | lifetime total | What the Energy value shows: cumulative total, or current day/week/month from recorder statistics. Overridable per room/device. |
| `areas` | string[] | all | Area-name filter (`[]` = none). `''` is the No Room bucket's key. |
| `devices` | string[] | all | Card-wide device whitelist, applied before `hidden_devices` (a device in both stays hidden). |
| `name_groups` | string[] | — | Extra sections built from device-name prefixes. |
| `hidden_devices` | string[] | `[]` | Device IDs to hide. |
| `favorites` | string[] | `[]` | Device IDs pinned to the Favourites section. |
| `hidden_entities` | string[] | `[]` | Entity IDs hidden from the expanded All-Entities list. |
| `show_offline` | boolean | `true` | Show devices whose entities are all unavailable. |

### Views

| Option | Type | Default | Description |
|---|---|---|---|
| `views` | ViewConfig[] | — | Named dashboard views (tabs). Each has `id`, `name`, `icon`, `show_favourites` (default false), `show_special` (Special tiles, default false), `show_rooms` (default true), `layout` (`grid` default, or `glance` — one large Needs attention count over room light chips, for a wall panel), a `filter`, and layout / style overrides (`theme`, `tile_style`, `power_monitor_variant`, `columns`, `tile_size`, `tile_gap`, `sort_by`, `tile_layout`, `sensors`, `elements`, `show_graphs`, `energy_period`, `header_cards` / `footer_cards`, `extra_card_style`, `area_card_placement`, a chrome `style` sub-object). |
| `views[].filter` | ViewFilter | — | `profiles` (DeviceProfile[]), `domains` (any entity's domain), `integrations` (platform slugs, case-insensitive), `areas` (room names, case-insensitive; `''` = No Room), `exclude_devices` (device ids), `entity_id_pattern` (RegExp source; any entity hit). `devices` is legacy: still honoured at runtime, no longer editable, stripped by `migrateConfig`. |
| `default_view` | string | first | `id` of the view selected on first load. |

**A view is what its pills select, minus what you exclude.** Every gate is an
AND, values inside one list are OR-ed, and an absent or empty list is no gate —
so "All" ticked in the editor is the same as nothing ticked, which only holds
because the pill vocabularies derive from the source (`ALL_PROFILES`,
`ALL_DEVICE_DOMAINS`) rather than from hand-written lists that used to be short
by three profiles and eleven domains. Gate order in `src/view-filter.ts`:
profiles → domains → integrations → areas → (legacy devices) → exclude_devices →
entity_id_pattern. Two consequences worth knowing:

- `areas` names rooms, and a device with no room is in none of them; add `''`
  (the **No Room** pill) to include the unassigned bucket. The editor derives
  its room pills from every discovered device, so that pill exists whenever
  anything is unassigned.
- The old `filter.devices` *include* list ANDed with the other gates, so a view
  of every room plus two roomless devices matched nothing. It is gone from the
  editor and stripped from saved configs.

A view that filters to nothing renders an explanation — which gate removed the
last devices, the No Room hint when it applies, and that filters AND — rather
than a blank card.

### Needs attention

| Option | Type | Default | Description |
|---|---|---|---|
| `show_attention` | boolean | `true` | The summary above the rooms; renders only when something qualifies. |
| `attention_battery` | number | `20` | Battery percentage at or below which a device is flagged. |
| `attention_muted_integrations` | string[] | — | Integration slugs whose rows are listed (collapsed, at the foot, with counts) but not counted, and left out of the firmware spread. Case-insensitive. |
| `include_beta_updates` | boolean | `false` | Count a Shelly's `beta_firmware` entity as an available update. |
| `show_firmware_summary` | boolean | `true` | The per-integration firmware spread inside the summary; only integrations running more than one version appear. |

### Layout

| Option | Type | Default | Description |
|---|---|---|---|
| `columns` | number | `3` | Grid columns per row (1–6). |
| `tile_size` | `sm`\|`md`\|`lg` | `md` | Tile size. |
| `sort_by` | `name`\|`power`\|`online`\|`area` | `name` | Tile sort order. |
| `tile_style` | TileStyle | `default` | Global default tile style (lowest in cascade). |
| `smart_tile_styles` | boolean | `false` | Auto-pick a style per device profile when none set. |
| `power_monitor_variant` | variant | `big-number` | Default power-monitor sub-variant. |
| `show_graphs` | boolean | `false` | Master switch for tile sparklines — off by default, tiles are lean and graphs are opt-in. |
| `tile_layout` | TileLayout | all visible | Ordered/visible tile content blocks. |
| `tile_opacity` / `card_opacity` / `header_opacity` | number | `100` | Background transparency for tiles / card / header. |
| `header_show_title` / `header_show_stats` / `header_show_cloud` | boolean | `true`/`true`/`false` | Header sections. |
| `header_show_orbs` | boolean | follows `effects` | Header glow orbs. |
| `effects` | boolean | `false` | Ambient effects (orbs, pulse/glow, blur, hover shadows). |
| `header_chips` | string[] | `online, offline, power, alerts` | Which header stat chips appear (from online/offline/power/energy/temperature/humidity/illuminance/rssi/alerts/updates). |
| `card_bg_image` / `card_bg_image_size` | string | — | Card background image + fit. |
| `show_power_bar` | boolean | `false` | Mini wattage bar at tile bottom. |
| `power_bar_max` | number | `2000` | Watts at 100% fill. |
| `show_entity_list` | boolean | `true` | All-Entities section in expanded view. |
| `special_tiles` / `special_tiles_title` | `{ design }[]` / string | — / "Special tiles" | Free designs (`free: true`) drawn in their own section after Favourites; see *Free tiles* in §7. |

### Style

| Option | Type | Default | Description |
|---|---|---|---|
| `theme` | ThemePreset | `warm_dusk` | One of 8 presets (or `custom`); writes palette colours into `style`. |
| `style` | object | — | ~50 global look keys: `accent_color`, `tile_radius`, `tile_gap`, `font_family`, `text_size_scale`, button shape/variant/size, card/header/tile colours, text tiers, status colours, header sizing, etc. |
| `area_styles` | Record<area, AreaStyle> | — | Per-room overrides: background/image, borders, header gradient, typography, tile colours, columns, `tile_style`, per-area `sensors`/`header_chips`/`show_graphs`/`elements`. |
| `device_styles` | Record<device_id, DeviceStyle> | — | Per-device: accent `color`, `tile_layout`, forced `profile`, `tile_style` + variant, `tile_icon`/`tile_icon_off`/`tile_icon_speed`, per-entity `entity_animations`, `sensors`, `show_graphs`, `elements`. |
| `profile_styles` | Record<profile, DeviceStyle> | — | Per device-type overrides ("all relays"). |
| `style_presets` | Record<tile_style, StylePreset> | — | Default chips/blocks/variant/element-visibility per tile style. |
| `custom_styles` | Record<key, CustomStyleDef> | — | User-defined saved styles (assigned via `tile_style: custom:<key>`). |
| `designs` | Record<id, TileDesign> | — | Tile designs, written in YAML or published from the tile designer: a tree of nodes bound to roles (see "Designed tiles" in §7). Checked by `validateDesign`; limits are 12 levels and 200 nodes. |
| `design` | string or list | — | The design to draw, by id into `designs`, or a list tried in order. Tile family — also on `views[i]`, `area_styles[room]`, `profile_styles[type]` and `device_styles[id]`. A tile draws the first candidate that fits, nearest layer first; one that does not fit, or an id not in `designs` (flagged in the editor), is skipped. `none` stops the lookup. |

### Graphs & sensor chips

| Option | Type | Default | Description |
|---|---|---|---|
| `graph_sensors` | string[] | `[power, temperature, humidity, battery]` | device_class keys **or entity ids** to graph as sparklines. Setting the key replaces the default set. |
| `graph_hours` | number | `24` | History window (1–168 h). |
| `graph_style` | GraphStyle | — | `type` (line/area/bar), line_width, fill, height, show_dots, time_labels, tick_lines, `axis_labels` (y-axis top/bottom printed either side, default true), bar_radius, per-sensor `sensor_ranges`, `gauge_gradients`. |
| `graph_line_color` | string | — | Global fallback line colour. |
| `graph_sensor_colors` | Record<key,color> | — | Per-sensor-class line colours. |
| `sensors` | string[] | all | Which sensor chip keys **or entity ids** to show on tiles. |

### Sensor-chip keys

- **Electrical:** `power`, `apparent_power`, `reactive_power`, `power_factor`,
  `frequency`, `energy`, `voltage`, `current`
- **Environmental:** `temperature`, `humidity`, `illuminance`, `co2`, `gas`
- **Device:** `battery`, `rssi`, `uptime`, `ip`, `ssid`, `fw_version`, `mac`,
  `cloud`, `mqtt`, `eth`
- **Alerts:** `motion`, `door`, `flood`, `smoke`, `vibration`, `overpower`,
  `overtemp`

Both `sensors` and `graph_sensors` also take **entity ids**, mixed into the same
list and told apart by the dot — every entity id has one, no device class does
(`src/sensor-keys.ts`). That is the only way to reach a reading Home Assistant
gives no `device_class`, which is most of what a PC, NAS, router or Proxmox host
reports; before it, those devices were discovered and then drawn blank.

A named entity applies only to the device that owns it, so one card-wide list can
configure a whole fleet. Named readings lead, in the order given, and the
automatic selection fills the remaining slots — naming one does not switch the
rest off. On `tile_style: sensor-card` the first one named is the headline value.

The editor exposes this as a **Specific entities** field under the class pills,
in Design → Sensor chips and in Graphs & Sensors → Graph Type. The pills own the
class half of the list and the field owns the entity half, so neither can clobber
the other — including "All", which keeps named entities because no pill stands
for them.

### The resolution cascade

Every visual option belongs to one of three **families**, and the family fixes
the ladder (`src/cascade.ts`, pure functions, tested):

- **Tile** — device → type → room → view → card. Theme, colour, tile style +
  variant, blocks, chips, elements, graphs, energy window, tile design.
- **Container** — room → view → card. Columns, tile size, gap.
- **Card chrome** — view → card. Header, card surface, typography.

Saved looks (`custom_styles`, `style_presets`) sit between view and card as a
side ladder any layer can point at. The terminus differs per option: blocks end
at the per-profile default, chips at the per-profile set, graphs at `false`,
energy at the lifetime total — and **elements end at their own `STYLE_ELEMENTS`
default**, which is visible unless the entry declares `def: false` (opt-in
placements like `header_chips`). Everything comes from config — the editor is
the single source of truth. (An earlier viewer-local `localStorage` override
layer for in-view "what to show" tweaks was removed; it may return as an opt-in
advanced feature.)

---

## 7. How it works

### Reading Home Assistant state

The card never talks to a backend of its own — it uses the `hass` object Lovelace
passes in. `getAllDevices(hass)` in `helpers.ts`:

1. Iterates `hass.entities` (the entity **registry**, indexed and fast — not the
   `states` array) and keeps only device-like domains (`switch`, `light`, `cover`,
   `valve`, `climate`, `sensor`, `binary_sensor`, `fan`, `lock`, `media_player`,
   `vacuum`, `alarm_control_panel`, `humidifier`, `water_heater`, `update`,
   `button`, `number`, `select`, `text`, `camera`, `event`; `device_tracker` is
   deliberately excluded).
2. **Applies the discovery mode.** In **Shelly mode** (`mode` unset or `'shelly'`)
   it keeps only entities whose platform is `shelly` or `bthome` — the latter for
   Shelly BLU BLE sensors that report through HA's BTHome integration — and skips
   non-Shelly BTHome vendors (Tuya, generic BLE) via a `manufacturer`/platform
   check. In **universal mode** it keeps every platform and applies, per entity,
   the domain lists (`exclude_domains` drops, `include_domains` when set keeps
   only those; excluded wins) and the integration deny-list — the built-in
   `DEFAULT_EXCLUDE_INTEGRATIONS` (phones, browsers, the supervisor, system
   monitors, weather, and the router platforms) plus `exclude_integrations`,
   unless the platform is in `include_integrations`, which wins over both. Those
   sets are `null` in Shelly mode, so the checks are true no-ops there rather
   than a second code path. Entities with `hidden_by` set are skipped in both
   modes. A Shelly entity always wins the device's `integration` field, since in
   universal mode other integrations can attach entities to the same device.
3. Groups entities under their device (`hass.devices`), resolving area name via
   `hass.areas`, and extracts the device IP from `configuration_url`.
4. Attaches live state from `hass.states[entity_id]` (O(1) lookup).
5. **Merges duplicate registry rows** in two passes. First, sub-devices fold into
   their parent when they are the same physical unit — `via_device_id` plus a
   matching config-URL host (a Shelly 2.5's per-channel sub-devices), or a
   Shelly child with no config URL on the parent's integration (restricted to
   Shelly so a Hue / ZHA bridge does not swallow every bulb behind it). Second,
   *siblings* describing one unit — same MAC connection or an identical
   `identifiers` entry — fold together, because some integrations register a
   shadow device per real one; the survivor is the row with a config URL, then
   the Shelly one, then the one with most entities.
6. **Applies `universal_scope`** per merged device (`deviceInUniversalScope`):
   `all` keeps everything, `controllable` keeps devices with a primary entity in
   a controllable domain, and `devices` (default) also keeps devices with a
   primary `sensor` / `binary_sensor` carrying a recognised `device_class`.
   Skipped in Shelly mode.

Every drop is counted per device into `DiscoveryStats` (`notShelly`,
`byIntegration`, `byDomain`, `byScope`, and the integrations responsible,
commonest first) — a device only counts as hidden when none of its entities
survived. The card turns that into a dismissible notice at the top: *"165 devices
are not shown: 93 by integration, 72 by scope (browser_mod, hassio, mobile_app…)"*,
or in Shelly mode *"270 more devices are in Home Assistant but not on this
card"*. In the edit dialog its link jumps to the Discovery section; on a
dashboard it is plain text. The count is the entire fix — the defaults stay.

### Profiles, grouping and rendering

- `getDeviceProfile()` derives a **profile** (relay/plug/dimmer/rgb/climate/cover/
  valve/energy/sensor/input/uni/wall_display/lock/media/generic) and **generation**
  from the device's entity domains and Shelly model, producing a badge label.
  It dispatches through the `PROFILE_PROVIDERS` registry, most-specific-first:
  `ShellyProvider` claims any device whose manufacturer contains "shelly" or
  whose platform is `shelly` and runs the model-string reclassification plus
  `detectShellyGen`; `GenericProvider` claims everything else, classifies by
  domain alone, reports gen `'other'` and uses vendor-neutral labels ("Switch",
  "Climate"). `mode` gates discovery breadth, never provider routing — a Shelly
  is detected identically in both modes. Profiles are cached per device.
- Devices are grouped into collapsible **area** sections (plus any `name_groups`
  and a Favourites section), filtered/sorted per the config and active view.
  The active view's `filter` goes through `applyViewFilter` (`src/view-filter.ts`)
  with a trace of what each gate removed; if nothing survives, the card renders
  the explanation described in §6 instead of an empty grid.
- Each device renders as a tile in the resolved **tile style**. With
  `smart_tile_styles`, each profile maps to a default style (relay/plug/energy →
  `power-monitor`, dimmer/rgb → `light-control`, climate → `climate-control`,
  cover → `cover-control`, sensor → `sensor-card`, input/uni → `input-control`;
  a wall_display gets `climate-control` only when it exposes a climate entity);
  otherwise the adaptive `default` block tile is used with the per-profile block
  order.
- **Sensor chips** are chosen per profile (overridable by the `sensors` cascade).
  Controls call HA services through `hass` (toggle, set brightness, cover/valve
  position, climate setpoint, etc.).
- **Graphs** are fetched from HA history for the selected `graph_sensors` over
  `graph_hours`, downsampled and drawn as SVG sparklines, with fetch throttling and
  a manual refresh.

### Designed tiles

A design (`designs:` / `design:`) replaces the *inside* of a tile; the tile
itself is not touched. Three pure layers do the work and one thin Lit layer
draws it, in `src/designer/`:

1. **Validate and compile** — `validateDesign` takes untrusted, YAML-derived data
   and returns a typed `TileDesign` or a list of errors (path + message). It is
   iterative, never throws, and stops at 12 levels / 200 nodes / 50 errors;
   lists are capped too (`MAX_DESIGN_STATES` 50 states, `MAX_WHEN_IS` 20 words in
   one `is`, `MAX_APPLIES_TO` one per device type). Each node type has its own
   keys (`TYPE_KEYS`), so a key on the wrong type is refused by name ("row has no
   entity"); an `entity` must look like an entity id; a lone `min` / `max` must
   leave room for the other end's default; `own_only: true` needs a part with an
   `entity`. A key set to `undefined` counts as absent.
   `compiledFor` runs it once per design object (a `WeakMap` by identity, then a
   64-entry cache keyed by the design's JSON) so the per-render cost of an
   unchanged design is a lookup. Whether a design uses roles is decided by its
   parts alone; a role named only in `states` does not make it skip a device.
2. **Roles** — `resolveRoles` maps a device onto its roles, built on
   `deviceChannels` so channel order is the one the rest of the card uses;
   `update` and `battery` bind what Needs attention reads (no beta firmware
   unless `include_beta_updates`; the lowest battery). `readRole` turns a binding
   into what a node prints (text, number, on/off, available, and a thermostat's
   own range); its words come from a `RoleLabels` table the card fills from its
   translations.
3. **Expand** — `expandDesign` takes the compiled design, the device's roles and
   the live states and returns the tree to draw: it unrolls `each` per channel,
   drops what the device lacks, merges matching `states` styles, and gives each
   toggle, slider and bar a label from the entity name the card passes in
   (`ExpandOptions`). An empty `applies_to` is no gate. It returns
   how many role-bound leaves resolved (`bound`) so `shouldFallBack` can send a
   device the design does not fit back to its normal tile.
4. **Render** — `renderDesign` is the only Lit code. It reads no entity state;
   a design supplies strings and numbers, never CSS — sizes and alignment go
   through fixed class tables, colours through a fixed token → `--sc-*` table
   (a custom `#hex` colour only after `HEX_COLOR` passes it again, in `colorValue`),
   and numbers are clamped again where their units are added. Every node's
   element carries `data-p` — the source node's path in the design (`root`,
   `root.children.1.children.0`; every repeat of an `each` shares it) — and the
   wrapper carries `data-d`, the device id. The card's `designRects()` lists those
   elements' rectangles, which is how the tile designer maps a click on its live
   preview back to a design node.

A design's root may also be a **canvas**: the tile as 12 columns of square cells,
each part placed by `at: { x, y, w, h }` instead of by its order in a row or a
column. The validator carries each node's parent type down its walk, so it can
require `at` on a canvas's children and refuse it everywhere else, refuse a canvas
below the root, and check once per canvas that no two parts share a cell. The
expander gives the canvas `rows` — the lowest row in the *design*, never in what a
device draws — so a part a device lacks leaves its cells empty and every device's
tile is the same height; a Per channel block on a canvas is one box holding its
repeats. The renderer needs two elements for square cells, since a size
container cannot size its own rows from itself: `dz-canvas` is the inline-size
container and `dz-cv-grid` inside it has rows `100cqw / 12` tall. Every part sits
in a `dz-cv-item`, itself a size container placed by `grid-column` / `grid-row`
from whole numbers clamped again, and its content reads the box's `cqh` / `cqw`
to fill it: text at 60 % of the box's height with a 10 px floor, an icon the
smaller side, a switch as tall as the box (or as wide, when the box is narrower than
the switch), bars and sliders its length. A design
with no canvas gets the same markup as before.

The designer edits a canvas through `src/designer-ui/canvas-model.ts`, pure and
switched on only by `isCanvas(design)` — a Row / Column design goes through the
same code as before. `DEFAULT_SIZE` is each kind's size when placed (text one
cell high); `cellAt(rect, point)` turns a pointer into a cell; `fits` answers
"Another part is there." or "That is past the edge of the tile.";
`firstFree` scans row by row; a new part is fitted to the free space — `fitFree`
for a tap (the widest from its default down to `MIN_SIZE` on the highest free
row, the default winning whenever it fits as high, lower only when nothing fits
at its height) and `fitAt` for a drag from Parts (`dropPlace`'s place when free,
else the largest shape holding the pointer's cell), said by `fittedText` when the
size is not the default; a moved part keeps its size. `placePart` and `movePartTo` are the two
edits (a move to the same place returns the same design, so it is no undo
step), and `canvasMove` / `canvasDelete` / `canvasPartMove` handle what crosses
between the canvas and a container on it. The workbench computes each placed
part's box from its `at` and the root's rect, not from the drawn element (a
switch is narrower than its box), draws the cells as a dot pattern over the
tile, and leaves 48 px under it so a part can be dropped on a new row. The
outline is `canvasOutline`, in `readingOrder`; the selected part's move buttons
are `canvasMoveButtons` (one cell each way); Settings shows Column and Row
(`atNumberPatch`), sent as a cancelable `hdd-dz-place`, in place of Size and
Grow. New design's third start is `starterCanvas(roles)` in `palette.ts`, and
`paletteFor(roles, { canvas: true })` leaves out Space.

Sizing works the same way. The selected part on the canvas has a handle on each
corner; a press there starts a resize instead of a move, `cornerCell` turns the
pointer into the cell the corner stands for (the nearest grid line, so it snaps
at half a cell) and `resizeFrom` keeps the opposite corner where it was, at least
one cell, inside the canvas. While the size would cover another part the outline
stays at the last one that fits; the release is one `resizePart`, and a size
equal to the start is no edit. Shift with an arrow key (`resizeBy`) and Settings'
Width and Height (`atSizePatch`) are the same edit without a pointer; a plain
arrow moves a cell, from the tile or the part's outline row only, so a field, a
select or the tab strip keep their arrows. Each handle's press area
(`handleHitBox`) is centred on its corner but reaches into the part by at most a
quarter of its width and height, so the middle half of a part always moves it,
however small; a resize ends with no edit on Escape, a cancelled pointer, an undo
or another selection mid-drag, or when its handle leaves the page, and no press
on the tile starts anything while one is held. A canvas drops the 40 px a
control has in a Row or Column, so Preview draws the design on a second inert
card whose host width is corrected until the card's tile measures 150 px, a wall
panel's size, and `tooSmallLines` names under it up to three switches or sliders
drawn under 24 px high there. It works out the control as the card draws it: a
switch keeps its 1.3 × 2.4 em shape inside its box (`TOGGLE_RATIO`, from the
card's CSS), a slider or a control inside a container takes the box's height,
and a Per channel box shares its height among the device's channels.

Roles make a design portable, but some devices have readings no role names — a
PC's CPU load, memory, disk. The format could always read an entity by id
(`{ type: value, entity: … }`); the designer now offers it. Parts ends with
"This device's sensors": `deviceSensors` in `palette.ts` lists the workbench
device's own `sensor` / `binary_sensor` entities with a reading, minus
`boundEntityIds` (everything `resolveRoles` binds on that device, every channel
included), named by `sensorLabels` (`entityLabel`, and two or more with one label told
apart by `twinSuffixes`: what is left of their object ids once the prefix and
suffix they all share are taken off, shown as its last six characters behind
"…" when longer — a PC's seven network adapters, each id ending in a hash, read
"vEthernet (Default Switch) (…d2f4a8)", not seven lines of hex), diagnostic ones
last. The whole entity id is a hover away, in the `title` of the Parts button
and the Reads option, and of the text inside the outline row and the crumb (not
of those buttons, whose own title a screen reader would read after the name).
What differs is worked out over the group's distinct object ids; twins that
share one — a sensor and a binary_sensor — add their domain after it
("Tengt (tengt, sensor)"; alone when theirs is the only id, "Tengt (sensor)"),
so the rest keep their short tails. A name is worked out from its whole group,
so a twin joining can lengthen the others'. The workbench reads it
through the fleet cache's `sensors`, worked out per new `states` and handed back
unchanged while the list is equal. Each adds `sensorPart(id)`, the value alone,
by every path a role value takes. Settings gives such a value (or bar) a Reads
picker over the same list (`readsChoices`: a bar's only numeric readings; the
part's own entity kept, by name when it is the device's own — unavailable
too —, by id when it was removed or is another device's). Any fixed `entity`, a sensor's or a YAML switch's,
reads one device on every tile, so the designer never lets such a design go
elsewhere unsaid. One lookup, `designTie` over `entityOwners` of every
discovered device, used by the workbench, Preview and Use on alike, gives the
owners, the entities no device holds, whether all are sensors, and the one
`owner` when there is exactly one and nothing unknown. With one owner the
workbench opens on it (when it is of the design's kinds), `tiedNote` says the
design fits it only (under the tile and above Use on, which lists it first), and
Preview draws the design on the owner alone, its pins `aria-disabled` with the
reason, or says the design does not apply to the owner's kind
(`previewTieNote`). Two or more owners are named and narrow nothing; an owner
not on this card is said in Preview too. `foreignSensorNote` names the parts
reading another device's entities when the workbench shows a different device. The outline
and the announcements name those parts by their reading (`entityNames`, passed
to `nodeLabel`), a device's own sensor by `sensorLabels` as Parts does, so twins
read apart there too. The card drew such a part, with that entity's reading, on
whatever tile it met, which put one PC's disks on a printer's tile once the design
was used on a room. So the designer marks a design whose fixed entities all
belong to one device `own_only: true` (`withOwnOnly`, in the edit that makes it
so, and at Save and Publish for a design saved before the key, put back if that
save fails), and the card skips such a design where an entity it names is, by
the entity registry, on another device, or where the device holds none of them
(`excludedByOwnOnly`, asked with `applies_to` before roles), trying the next
candidate or drawing the normal tile. The rule reads the registry rather than
the device's entity list so that an owner who hides or deletes one of sixteen
sensors keeps the design: a hidden entity is still the owner's by the registry,
and a deleted one counts neither way. The merged sub-devices' ids are not kept
on `HADevice`, so they are read from the `device_id` each own entity carries.
The designer only ever adds the key or removes `true` with the last fixed
entity; it leaves an owner it cannot see, or two owners, alone, and an explicit
`own_only: false` — the Tile settings' "Only on <owner>" box unticked — is the
user's word that the design is meant to show those readings everywhere: the
notes then say so and Preview is not narrowed. Without the key the card is as
it was.

A wall of bare numbers is what one-at-a-time gives a PC with sixteen disks, so
with two or more listed the section starts with **Add several…**: a native modal
`<dialog>` in the workbench's shadow root (top layer, above the designer's own
dialog) with the same sensors, a tick box each, Select all, Clear and a count.
Add builds ordinary parts — `sensorRows(sensors)`, one Column (`gap: 4`) of a
Row (the palette Row's style) per sensor holding a Label with its `sensorLabels`
name (`grow: 1`) and `sensorPart` — and inserts it as one edit where a single
part would go: the chosen slot, the selected container, after the selected
part, else the end of the root. The node cap is checked first
(`sensorRowsRoom`: a block is 1 + 3n nodes against `MAX_DESIGN_NODES`), so a
refusal says how many still fit (`sensorRowsRefusal`). Onto a canvas itself (no
container selected) a block would be a box of fixed cells holding rows drawn at
their own size, cut on a narrow tile, so there Add is `placeSensorParts`
instead: per sensor a Label (8 × 1, column 1) and its value (4 × 1, column 9) on
one row, each part sized by its own cells and so scaling with the tile, the rows
together at the first free block 12 wide and n high. More than the free rows or
the node cap (two nodes a sensor) hold is refused with how many fit, no free row
with `FULL`; a refusal is said in the dialog and nothing is added. A canvas
design saved with a block on it keeps it. Every key stops
at the dialog: Escape closes it there, so the designer's leave prompt and Home
Assistant's dialog never see it. A list that lists a device's sensors by itself
on any device would be a new format node; this one is chosen and ordered by the
user and edits row by row.

One sensor at a time can come with its name too. An **Add with name** checkbox
sits on the line of "Add several…" (alone with one sensor), ticked unless this
browser remembers it off, like Show layout (`readSensorName` / `writeSensorName`).
Ticked, each sensor's Parts item carries the row "Add several…" would make for
it (`sensorRow`), so a tap, a drag or a slot adds that one row wherever a single
part goes — into a Per channel block or a container on a canvas too — said as
"CPU load added to Row". Onto a canvas itself the row would be a box again, so it
lands as the two parts `placeSensorParts` makes for one sensor: by tap on the
first free full-width row, by drag on the row under the pointer behind a 12 × 1
marker, refused when any of its cells is taken. Unticked, a sensor adds its
reading alone; "Add several…" ignores the box.

The designer's previews are real cards with `inert = true` — the platform's own
`HTMLElement.inert`, which the card does not redeclare. The browser drops every
user interaction with an inert subtree (embedded cards and native controls
included), and the card's guards read the same flag so a scripted event cannot
act either: `_call` sends nothing, input actions and replayed presses, toggles
and their confirm dialog, tile taps and Enter, `hdd-editor-goto`, more-info and
the detail sheet all stand down. `npm run check:designs -- on` proves it with
real and scripted clicks, slider drags and keys against the service-call spy.
The preview's **Live controls** sets `inert = false` on the preview's card only,
never on the workbench tile; `npm run check:designer` drives the whole designer
through the editor's button on a fake `hass` and asserts that a session makes no
service call while it is off, and that a click does reach the spy while it is on.

Everything in `src/designer/` imports nothing from the card, the cascade, views
or rooms, so it can be tested without a DOM (`npm run test:card`).

The cascade key is `design`, in `src/cascade.ts`, and a rung may hold one id or
a list (`designIdsAt` normalises one rung). `designCandidates()` returns every id
to try, in order: device → type → room → view → card, each list in its own
order, an id kept once at its most specific place, and stopping at the first
`none` (`NO_DESIGN`) — ids before it at that rung stay, nothing after it does.
Which candidate draws is the card's question: `_renderDesignedTile` walks them
and takes the first that is an own key of `designs` (so `constructor` never
reaches the prototype), is not excluded by its `applies_to`, and does not fall
back after expansion. Roles are resolved once per tile however many candidates
are expanded. The first *invalid* design reached draws the error tile — unless
its `applies_to` could still be read (`CompiledDesign.appliesTo`, set when that
field itself validated) and leaves the device's type out, in which case it is
skipped like a valid one, so a broken light design does not put error tiles on
every relay a card-wide list reaches.

All three tile shells (the adaptive tile, the alternative styles and a designed
tile) are one `_tileShell()`, so a handler added there reaches every style. The
shell is built with `lit/static-html`, with a per-style spacing triple that
reproduces the whitespace each style's markup always had. That is what the
**off-state guarantee** rests on: with `designs` unset every tile renders the
same shadow-root `innerHTML` as the release before designs for the same `hass`.
`npm run check:designs -- off` checks it on a fake `hass`, after the first render
and again after a state push; repeat it after touching `_tileShell` or
`channels.ts`. A card with no `designs` pays one falsy check on the designs path.
When designs were introduced, the whole change (shared shell, channel lookups
through `channels.ts`) measured a median 12.85 ms per state push at 200 devices
with no design against the previous release's 12.8 ms (`npm run bench:render`,
12 interleaved runs each, inside run-to-run noise). A design with no
`applies_to`, drawn on all 200 tiles, measured 9.45 ms — cheaper than the normal
tiles it replaces. That parity needs the channel memo in `channels.ts`, the
cached shell strings and the early `applies_to` check — without them the same
bench read +6–10% with no design and +20% with a card-wide design on a mixed fleet. An invalid design draws an error
tile; a design that does not fit hands the tile to the next candidate, and with
none left — or when drawing throws — the tile is the normal one (a throw is
logged once a device).

#### Free tiles (Special tiles)

A design with `free: true` belongs to no device. The validator lets it hold only
containers, spacers, own text and parts with a fixed `entity` (a Label may have
its own `text`), and refuses anything that reads a device by name and path.
`compiledFor` marks it `free`, and keeps that mark on an *invalid* free design,
read off the raw object — so `skippedBeforeRoles` skips it on every device tile,
valid or not, and its error tile can only draw in its own section.
`expandFree` expands it with no device and no roles (`renderDesign` is told
`special:<index>` for `data-d`, so `designRects()` names it).

The card lists the drawable ones once per config object (`_special()`: the
entries of `special_tiles` that are an own key of `designs` and free, each with
its index, plus every entity the valid ones name) and draws them in a section
after Favourites and before the rooms: the title alone, a plain grid with the
Container cascade read view → card, and each tile in its own shell — `tile
tile--designed tile--free`, no `tabindex`, no handlers — never `_tileShell`, whose
strings stay as they were. The section goes into the body inside the expression
that held Favourites, so a card without `special_tiles` renders the same value it
did, with no new Lit part (`check:designs -- off`). Those entities join the
re-render scan (`freeEntities` in `computeUpdateReason`): a `sensor.*` waits out
the 2 s window like any sensor, anything else renders at once. With something to
draw, the "No devices found" and empty-view returns give way to the section where
it shows (no views, or a grid view with `show_special: true`, which the Views
tab's "Show Special tiles section" switch writes).

The designer starts and edits one (`src/designer-ui/`): New design's *A tile
for* question offers **Free tile** (Rows or Canvas, `starterFree`); the workbench
mounts its card with `benchConfigFree` — the draft as the one `special_tiles`
entry, and no devices (`areas: []`) unless the draft has a house info part,
when the user's fleet stays behind one view that shows none of it — and keys hit-testing on `special:0`
(`FREE_BENCH_ID`). Parts are `paletteFor(roles, { free: true })`: layout parts,
Text and Label. Free designs fit no kind (`devicesForDesign` is empty), so they
never get a Use on rung. Publish, Update published copy and Unpublish work as for
any design; in Use on's place the bar has **Show on dashboard**, whose one box,
*Show in Special tiles*, adds the published id to `special_tiles` or removes every
entry naming it (`setSpecial` in `config-ops.ts`, the designer's only writer of
that key; an emptied list is removed). Unpublishing a free design
(`unpublishDesign`) takes it out of `special_tiles` in the same edit. Preview
draws the draft from `previewConfigFree` on two inert cards: as Special tiles
shows it, and at a 150 px tile; Live controls reaches the first only.

Readings and switches come from **Add from a device**, the last group in Parts on
a free design (`src/designer-ui/from-device.ts`, pure, and `_renderFrom` in the
workbench). It reads the registries on `hass` directly — `devices`, `entities`,
`areas`, `states` — never the card's discovery, so a device the card's mode,
deny-lists or scope hide is listed too, and the entities on no device are a last
group, *Not on a device*. A device's `sensor` / `binary_sensor` entities are its
Readings (values) and its `TOGGLE_ENTITY_DOMAINS` entities its Switches
(toggles), when they have a usable state and are not disabled, named as Parts
names a device's sensors (`entityLabels`). Each adds `{ type: 'value' | 'toggle',
entity }`, or with Add with name the row `sensorRow` makes, whose caption is a
Text on a free design (`captionType`; a device design's stays a Label, byte for
byte) — "<device> <label>" with Include device name (`captionText`). On a canvas
the pair is `placeSensorParts`', a switch at its 3 × 2 (`pairSize`). The answers
are kept per registry by `createRegistryCache()`, so a state push rebuilds no
list and no part; Settings' Reads on a free design lists the same device's
readings or switches (`readsListFor`).

A chosen device also lists **Buttons**, **Sliders** and **Thermostats**, after
Switches: `addable` gives `buttons` (its `BUTTON_DOMAINS` entities with a state;
a scene or script while its state is there and not `unavailable`, since a scene
never run reads `unknown`), `sliders` (per light and fan, one per `sliderKinds`
— brightness, warm–cool, colour, saturation, white, a fan's speed, judged by
press.ts's own predicates, so a slider is only offered where the card can drive
it) and `thermostats` (its climates). `controlItems` makes the Parts items: `{
type: 'button', entity }` with `dim: true` for a light that dims, `{ type:
'stepper', entity }` and `{ type: 'slider', entity, of, style: { grow: 1 } }`,
named with Add with name (the caption Include device name would give). They add
like any part — tap, drag, slot, container — and on a free canvas at
`DEFAULT_SIZE`'s button 4 × 3 and stepper 12 × 4, and `FREE_SIZE`'s slider
12 × 3 (a device design's slider keeps 12 × 2), each big enough on a 150 px tile
that `tooSmallLine` gives no advice; it judges a stepper by its − and + as the
card draws them and names it by its entity ("Herbergi ofn stepper"). A slider's
name from Add with name is cut to the validator's 60 characters on a word
(`capName`). Each list names its own twins (`listLabels`), so a switch does not
gain "(switch)" because a scene or thermostat of its name is in another list,
and a thermostat with no single setpoint (only a low and a high) is not
offered. The card draws and acts on them as
it does a panel's (`_designActions`: pending, `confirm_off`, nothing while
inert). Settings on a free design (`_freeButtonBody` in `settings-panel.ts`)
has no Opens, More box or blanks; a button's Effect (`effectChoices`), Cycle
speeds (`cycleOffered`) and a script's data (`scriptDataText`, read only) are
free-tile additions, and a slider's Sets goes through `setsPatch`, which drops
Min and Max off brightness. A slider's Reads (`sliderReadsPatch`) keeps `of`
when the new entity can take it, else takes the first it can, and drops Min and
Max off anything but brightness, in the same edit; a button's Reads
(`buttonReadsPatch`) drops an effect the new light lacks, Dim on hold on what
does not dim, Cycle off a fan. An effect on a dimming button turns Dim on hold
off, and Dim on hold clears the effect (`effectPatch` / `dimPatch`), each one
edit and said in the status line (`detail.say`). A patch the validator refuses
is told back (`detail.refused`) and the control set back; Name fields take at
most 60 characters. A text or number field is bound through `typed` (in
`src/typed.ts`, shared with the Blanks panel and the panel card's editor), which never writes the field while it has focus unless
the design's value itself changed, and Settings does not redraw for a new
`states` that changes none of what it shows, so a state push cannot wipe what
is being typed. Two small rules scoped to
`.tile--free` in `src/styles/designer.ts` lay a stepper in a box out as a grid
and let buttons in a row share it, so a rows tile fits at 150 px; a stepper is
its Column's width whatever the Column's Align (at least 8em), takes what is left
in a Row (at least 6.5em), and a button's name in a Row may wrap to two lines
before it is cut. Device tiles and panels never match them.

A free design's `value` or `badge` may show a **house info item** instead of an
entity: `info:` one of `INFO_KEYS` (validate.ts) — `lights_on`, `switches_on`, `covers_open`, `openings_open`, `locks_unlocked`, `alerts`, `power_now`, `offline`, `attention`, `low_battery`, `lowest_battery`, `updates`, `devices`, `people_home`, `ha_version`, `clock`, `date`. The
validator refuses `info` on a device design ("info is for free tiles"), on any
other part, with an `entity`, or unknown (naming it); `area` (a room by name,
`''` for no room) only on the device items, `INFO_AREA_KEYS`; `show: list` only
on items with names, `INFO_LIST_KEYS`, with `max` (1–10) the names before "+N";
`alert` a boolean, only on an item with a number (`INFO_NUMBER_KEYS`: not
`ha_version`, `clock` or `date`); `unit` only on a count shown as a number
(`INFO_COUNT_KEYS`, the list items and `devices`, not with `show: list`) — the
designer shows Unit only there (`infoTakesUnit`, or while one is set, so it can
be cleared) and drops it in the edit that makes it wrong; and `area`, `show`
and `alert` without `info`. A bar's or
slider's `max` is untouched. `expandFree` reads such a part through
`ExpandOptions.info`, as an entity reading, and without it the part is `—`; with
`alert: true` the drawn node carries `tone`, which `render.ts` turns into
`dz-info-warn` (above zero) or `dz-info-clear` (zero), coloured with the glance
view's amber and teal (`--hdd-glance-warn` / `--hdd-glance-clear`, same
fallbacks). The card passes `houseInfo` (`src/house-info.ts`) over its devices
as the header and Needs attention get them (after the card-wide filters,
`show_offline` included; the `offline` item alone also counts the offline
devices that setting hides) and Needs attention's and the Lights chip's options; every number is
`lightCounts`, the Needs attention pipeline, `isOnline`, `batteryLevel`,
`environmentAlarms`, `hasUpdate` or `devicePower` (helpers.ts, which `_getPower`
now calls), worked out once per `states` object. There is no `energy_today`:
today's energy needs a statistics fetch, and the item is not offered.
`_special()` also says whether a valid free design has an info part and whether
one is `clock` / `date`. While a shown free tile has one, `computeUpdateReason`
gets `freeInfo`: any new `states` object is a sensor change, so the tile is at
most 2 s behind and never forces an immediate render. A clock or a date adds one
timer to the next minute, set again from the clock at each tick (`_syncClock`,
after each render and on connect, where it also renders at once), stopped on
disconnect and when no shown free tile has one. A clock's 12- or 24-hour form is
`hass.locale.time_format` (`hour12For`; `system` reads the browser's setting).

In the designer, a free design's Parts has **House info** between Show and Add
from a device (`_renderInfo` in the workbench, over the pure
`src/designer-ui/house-info-parts.ts`): every `INFO_KEYS` item under *House* or
*System*, named in English (`INFO_NAMES`, which a test holds to the validator's
list), each adding `{ type: 'value', info }` — with `alert: true` for the items
read as problems — wherever a part goes, at 4 × 1 on a canvas. Add with name
makes it the row `sensorRow` makes (a Text caption), or on the canvas itself the
pair `placeSensorParts` places, through a `part` on the item's `named`. Settings
on a value or Label with `info`: Shows (grouped), Room (the discovered devices'
rooms, Whole house, No room), As, Names shown, a value's Unit and Highlight when
not zero, each a patch from that module, so one undo step; `nodeLabel` names
the part by its item ("Lights on in Stofa value"). For the numbers to be real,
`benchConfigFree` keeps the user's discovery and card-wide filters (`devices`,
`areas`, `hidden_devices`, `show_offline`) and keeps the device tiles off the
card with one view (`FREE_BENCH_VIEW`): an entity pattern nothing matches and
`show_special: true`. One view draws no tabs, and a view showing Special tiles
draws neither "No devices found." nor the empty-view line, so the card still
draws just the one free tile; the card itself is unchanged.

**Panels** are made in the designer too: New design's third kind, *Panel*, asks
for a screen — the 4" Wall Display (464 × 404), the same under Home Assistant's
header (464 × 348) or Custom, each side a whole number of px from 200 to 4000,
clamped, with text that is not a number refused and said — and a start: *Room*
(the panel's name as a title, and from the room picked — one of Home
Assistant's rooms, by name — a design of blanks: a title, the temperature,
humidity and total power, the lights as a repeating block of dimming buttons and
the heating as one of heat buttons; and a first use named for the panel, its
blanks filled from that room by `roomFill` in `src/designer-ui/panel-blanks.ts`,
with heating found by name in any room offered rather than filled) or *Blank*.
A panel stored with no usable screen is drawn on 464 × 404
(`screenOf`), and its Panel settings say so until a screen is picked. The pure side is
`src/designer-ui/panel-model.ts` (`PANEL_SCREENS`, `screenSide`,
`starterPanel`, `panelCardConfig` / `panelYaml` over `toYaml`,
`screenChangeLosers` / `withScreen`, `panelPicks` / `panelPaletteItems`,
`panelEntityPart`, `PANEL_SIZE`). Panels are kept apart from tile designs:
`createPanelStore` is `createUserStore` under its own key,
`ha_device_dashboard_panels`, with every rule the same, and its entries carry
`kind: 'panel'`, the name and a `uses` this code never reads, carried through
every save as it was — as is any other key an entry holds. An entry there whose
design is not a panel is not listed and is left where it is: a save under its
id takes a fresh id, and Delete removes only the record it listed. Duplicate
copies every stored key but the id and name. The two keys are
judged apart: one that cannot be read makes only its own designs "unread".
Once uses are edited they are written as `uses` (`usesOut`: each `{ name, fill }`
with any other key it was stored with, then a stored entry that is not one, or a
`uses` that is not a list, kept as it was). `roomFill` leaves out what
`offerable` refuses (hidden, disabled, config or diagnostic, unavailable), and a
text blank is never a list. A panel's uses ride in the shell's undo history
with its design (a `WeakMap` from each design object to its uses), so a fill edit
is an edit like any other. The workbench's top line has **Shown as**, the use
whose fill the workbench and Preview draw (`panelBenchConfig(design, fill)`),
with New use (Empty or from a room by `roomFill`), Rename and Delete; the
blanks and that use's fill are edited in `src/designer-ui/blanks-panel.ts`
(`hdd-dz-blanks`), a block after Settings and on a phone a Blanks tab. Parts
has a Repeating block over a list blank, and a part's Reads on a panel picks an
entity, a blank, each item of its list, a total of a sensor list, or a new blank.
Use on a display picks the use whose YAML it shows. The list has a *My panels* section (Open, Duplicate,
Delete); a panel is never published and has no row under *On this dashboard*.
A design with `panel` gets no `own_only` (`withOwnOnly` hands it back).

Editing a panel uses the free tile's workbench (`isFree` is true for one), with
the panel card in place of the tile card: `card-host.ts` mounts
`hdd-room-panel` by tag (the card bundle defines it; the designer never imports
it) with `panelBenchConfig`, inert, at the screen's own pixels, scaled into a
frame by a CSS transform when the room is narrower (`panelScale`, said as
"shown at 92 %"; the 100 % switch scrolls instead). A transform scales the
rectangles `designRects()` returns too, so the overlay's hit-testing is the
tile's. The canvas edits are `canvas-model.ts`'s with the screen's rows as the
bottom edge (`canvasRowLimit`, `PAST_BOTTOM`) and cells as wide and high as the
screen makes them. Parts, Add from a device (lights, switches, fans, scenes,
scripts, thermostats and readings, `createRegistryCache(PANEL_PRESS_DOMAINS)`)
and the settings for Button, Slider, Stepper and Value come from
`panel-model.ts`; with nothing selected the settings are the panel's Screen
(refused while a part would fall off), Background and Padding. The edit bar has
no Publish, Use on or Show on dashboard on a panel; in Publish's place, **Use on
a display** shows the panel card's config (`panelYaml` of the design as it is
now, unsaved changes said) to copy and paste on the display's dashboard — the
clipboard, or on plain http the selected text and `execCommand('copy')`. Blanks, uses and pages
are edited in the designer. A page strip under Shown as (Main, the pages, + Page)
turns the workbench to a page: the shell hands the workbench `pageView(design,
page)` (`panel-blanks.ts`; the page's root swapped with the main one) and turns
each edit back the same way, so every canvas edit works on a page unchanged,
and the uses ride along. A page's Title and Remove page head its settings; a
button's Opens (`opensPatch`) makes it turn to a page or go Back, and More box
(where `fillsBox`) adds a corner box opening one. Preview follows the page and
has its own strip, which sets the panel card's public `page`: an inert card
holds that page, and an edit keeps the page shown while the design has it; a
card never given one, a display, is unchanged, and every turn says
`hdd-panel-page`.

### Needs attention

`src/attention.ts` is pure (states come in as a plain map). `attentionItems`
lists devices worst-first — offline, then firing alerts (faults like
overtemp/overpower and alarms like smoke/water/gas), then batteries at or below
`attention_battery`, then genuine updates (beta firmware excluded unless
`include_beta_updates`); an offline device is reported as offline and nothing
else. `groupAttention` splits the list by each device's `integration`, ordered
by worst kind, then size, then name; with one group and nothing muted the list
renders flat. `splitMuted` sets aside `attention_muted_integrations`: those
groups stay at the foot of the block, collapsed and with their counts, and are
left out of the header count — hiding them outright would hide the way back.
Muting writes config, so the per-group 🔔/🔕 toggle only renders in the edit
dialog's preview, where it fires `hdd-attention-mute` and the editor updates the
list (the editor's own Needs attention section offers the same integrations with
counts). Integrations whose friendly labels collide are shown by slug so a mute
is unambiguous. The firmware spread (`firmwareByIntegration`) is computed per
integration — one "newest" each, since version strings from different vendors
are not comparable — omits integrations on a single version, and omits muted
ones.

### Shelly specifics

- In Shelly mode discovery is Shelly/BTHome only (above); in universal mode
  Shelly devices are still routed to `ShellyProvider` for detection.
- Handles all Shelly device classes and generations, multi-channel relays,
  Shelly BLU sensors, TRV/valve, Wall Display, EM/3EM energy monitors, i3/i4
  inputs, UNI, and **virtual components** (select/number/button/text/boolean) via
  the `virtual_controls` tile block.
- The header stat chips aggregate across the discovered fleet (online/offline
  counts, summed power/energy, average temp/humidity/light/RSSI, alert and
  firmware-update counts) and open drill-down lists.

---

## 8. Development & deployment

### Build

- **Toolchain:** Rollup (`rollup.config.mjs`) + `@rollup/plugin-typescript` +
  node-resolve + terser. Two outputs: `src/index.ts` → `dist/ha-device-dashboard.js`
  (the card) and `src/designer-ui/index.ts` → `dist/ha-device-dashboard-designer.js`
  (the tile designer, fetched by the editor on first use). The card is
  `format: iife` with `strict: true`, so loaded as a plain JavaScript resource
  it declares no globals and runs in strict mode; its `import(url)` of the
  designer stays a dynamic import. The designer is `format: es`. Sourcemaps
  only in watch/dev. `tsconfig.json` targets ES2020,
  uses experimental decorators (Lit), strict mode.
- **Scripts** (`package.json`):
  - `npm run build` — production bundle.
  - `npm run watch` — rebuild on change (also auto-deploys, see below).
  - `npm run typecheck` — `tsc --noEmit`.
  - `npm run lint` — ESLint over `src`.
  - `npm test` — `check:docs` plus the four test scripts below.
  - `npm run test:card` — discovery, both merge passes, the cascades, the design
    scope model, sensor selection, the room filter, the view filter (gate order,
    the No Room trap, "All" equals no filter), needs-attention grouping and
    muting, update policy, i18n.
  - `npm run test:detection` — `getDeviceProfile` + `detectShellyGen` over 215
    real registry rows in `scripts/fixtures/`, harvested from a live instance and
    scrubbed. The expected file records what the code does *today*; a diff means
    detection changed, and `--bless` re-records it. Rows with a `why` were checked
    against real hardware and a change to one is reported as a regression.
  - `npm run fixtures:harvest` — regenerate those fixtures from a running HA.
    Read the output before committing: it is published.
  - `npm run test:palette`, `npm run test:builder`.
  - `npm run bench` — logic hot paths against a synthetic fleet (Node).
  - `npm run bench:render` — DOM render cost in headless Chrome against a live
    HA. The logic was already known to be cheap; drawing is the real limit.
- **Runtime deps:** `lit` ^3.1, `custom-card-helpers` ^1.9.
- `src/index.ts` prints a `BUILD_TAG` (e.g. `v1.8.0`, declared in
  `src/build-tag.ts`) to the browser console so you can confirm which bundle HA
  actually loaded.

### Deploying to Home Assistant

The repo targets an HA config mounted on the Windows `Z:` drive:

- **`rollup.config.mjs` `autoDeploy` plugin** — after every build, copies each
  bundle under its own name into `Z:/www/community/ha-device-dashboard/` (silently
  skipped if `Z:` isn't mapped). So `npm run build`/`watch` deploys automatically.
- **`update.ps1`** — one-command update from Git: `git fetch` + `git reset --hard
  origin/<branch>` (defaults to `master`) to avoid the committed-`dist` merge
  conflict, then rebuilds and reports the deployed build tag.

Because it deploys under `www/community/...`, the Lovelace resource URL is
`/local/community/ha-device-dashboard/ha-device-dashboard.js` (Type: JavaScript
Module).

### Relationship to the `device_pulse` backend

The card is **self-contained and does not depend on** the separate `device_pulse`
("Shelly Devices") HA integration — a source search for `device_pulse` /
`shelly_devices` in `src/` returns no matches. All device and online/offline counts
the card shows are computed in-browser from the HA registries and live states. The
two projects can coexist on the same HA instance but are independent.

### Docs & offline tools

`docs/card-reference.json` is the single machine-readable model of the config
surface. `docs/tools/` holds self-contained offline HTML designers
(`reference.html`, `config-builder.html`, `profile-tiles.html`,
`editor-layout.html`, `style-presets.html`) that read that model. `docs/shelly-
reference/` contains Shelly API / HA-integration reference notes.

---

## 9. Known limitations / roadmap

- **Shelly-first defaults.** Universal mode exists and does discover ZHA / Hue /
  ESPHome / Matter, but `mode` defaults to `shelly`, so out of the box only
  Shelly/BTHome devices appear. Profile detection and tile styling remain far
  richer for Shelly than for anything else (`GenericProvider` classifies by
  domain only). The card says so on screen — a dismissible notice counts what
  discovery dropped and links to the setting — which was the single most common
  "my device is missing" report. `include_integrations` and `include_domains`
  still have no editor control.
- **Detection is the fragile part.** Both bugs found in it came from real device
  data rather than from reading the code, which is why `npm run test:detection`
  exists and why the fixtures are harvested rather than invented. Hardware nobody
  here owns is still the likeliest source of the next one.
- **Doc drift.** Most of `docs/` is hand-synced and lags `src/types.ts` between
  sweeps (`npm run check:docs` catches part of it, not all).
  **`src/types.ts` is the only always-current source** — check the JSON against it
  rather than the other way round.
- **Editor refactor in progress.** The editor is migrating to the data-driven
  `EDITOR_LAYOUT`; only the Graphs & Sensors tab is fully wired to it, with other
  tabs still rendered from bespoke methods (documented as future phases).
- **Docs tools duplicate the model.** The `docs/tools/*.html` designers inline
  their own copy of `card-reference.json` and are kept in sync by hand; a build
  step to generate them from the JSON is noted as future work.
- **Performance on large fleets** is handled by render throttling/caching, and is
  now measured rather than assumed (`npm run bench:render`). On a 276-device
  instance: first render 306 ms, and a push touching 10% of entities 16.4 ms —
  one whole frame. The cost tracks **fleet size, not how much changed**, because
  every tile's template and cascades re-run even where the DOM is left untouched.
  The 2s coalescing window is what keeps that off the critical path. Beyond a few
  hundred tiles the lever would be rendering fewer of them (virtualisation),
  not making each cheaper.
