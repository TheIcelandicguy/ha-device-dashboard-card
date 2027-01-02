---
name: ha-device-dashboard-dev
description: Reference for developing Davíð's HA Device Dashboard — the Home Assistant Lovelace custom card (TypeScript + Lit 3, Rollup, v1.8.0). Repo TheIcelandicguy/ha-device-dashboard-card, local folder E:\shelly-dashboard-card, element and bundle ha-device-dashboard, deployed to Z:\www\community\ha-device-dashboard\. Use whenever working on the card — universal discovery and universal_scope, the integration deny-list, views and filter pills, Needs attention and muting, the five-tab editor and EDITOR_LAYOUT, the dimmer_hold hold-to-dim gesture, detection fixtures, tests and CI — and whenever building or deploying it, bumping the resource ?v=, or checking which BUILD_TAG the browser loaded. Trigger even when the user just says "the card", "device dashboard", "shelly dashboard card", "ha-device-dashboard", "the editor" or "the dimmer". Read it before answering from memory; the folder, repo and element names all differ and have caused confusion.
---

# HA Device Dashboard — card development

A Home Assistant **Lovelace custom card**, frontend only: no Python, no
integration, no helper entities. TypeScript + Lit 3, bundled by Rollup into one
committed file `dist/ha-device-dashboard.js`. It reads the in-browser `hass`
object (entity/device/area registries plus live state), auto-discovers devices
— Shelly/BTHome by default, every HA device in universal mode — and renders a
device-centric fleet dashboard: tiles grouped by room, a needs-attention
summary, filtered views, sparkline graphs, a detail sheet, and a full GUI
editor. Public since 2026-09-07; the Marketplace installs from its releases.

## Three names for one thing

| Where | Name |
|---|---|
| Local folder | `E:\shelly-dashboard-card` (Bash: `/e/shelly-dashboard-card`) |
| GitHub repo | `TheIcelandicguy/ha-device-dashboard-card` |
| npm package, element, bundle, `hacs.json` filename, deploy folder | `ha-device-dashboard` |

The folder kept its name from when the card was Shelly-only; everything else
was renamed. This has cost real time: a search for "ha-device-dashboard" on
`E:` finds nothing, and `C:\Users\brave\shelly-dashboard-card` does not exist
as a project: it is a stray folder holding only a `.gitignore`, not a repo
(the global CLAUDE.md names `Shelly- card`, an abandoned Vite prototype, as the
decoy). Do not work in either; the real repo is on `E:`.

## Repo state

- **Version 1.8.0** (`package.json`, `CHANGELOG.md` and `BUILD_TAG` in
  `src/build-tag.ts` all agree), released as tag `v1.8.0`. `master` carries
  unreleased work since then, under the changelog's *Unreleased*: the tile
  designer (designs, the canvas, a device's own sensors), free tiles (the
  Special tiles section) and house info. Between releases a deploy sets the
  resource to `?v=v1.8.0-<hash of both bundles>`. `npm run check:docs` fails if
  package.json and the changelog disagree.
- **`master` is the trunk** and is what other people's dashboards load. Branch
  and open a PR, even for a one-line fix; CI is the only gate. `master` is the
  only long-lived branch; feature branches come and go, so check
  `git branch -a` rather than trusting a list here.
- **`dist/` is committed** and CI fails on a stale one, so every PR carries a
  rebuilt bundle. This is also why `git pull` fails with "local changes would be
  overwritten": use `.\update.ps1` (below), never fight the conflict by hand.
- **Git hooks never fire.** `.git/config` has
  `hooksPath = C:\Users\brave\shelly-dashboard-card\.git\hooks`, a path that
  does not exist. Nothing pre-commit runs locally; do not assume a hook caught
  anything. Fixing it is a one-line `git config core.hooksPath` change but has
  not been asked for.
- Scratch files `.tmp-*`, `backups/`, `.ha-token`, `video-script.md` and
  `docs/universal-engine-plan.md` are gitignored on purpose. `.claude/` too,
  except `.claude/skills/`, which holds this skill and is tracked.

## Which docs to trust

1. **`src/types.ts`** (`HADeviceDashboardConfig`) — the authority for the option
   surface, and well commented; the doc comment usually carries the default and
   the reasoning. When a doc disagrees with it, the doc is the bug.
2. **`CLAUDE.md`** and **`OVERVIEW.md`** — both rewritten 2026-09-10 for
   universal discovery and the view filter pills; treat as current. CLAUDE.md
   is the fast orientation with the gotchas; OVERVIEW.md is the full tour and
   the config table.
3. **`docs/card-reference.json`** — the machine-readable model that drives
   editor defaults and the offline designers in `docs/tools/*.html`. It lags
   `types.ts`; check it against the type, not the other way round. Known
   mismatch today: it lists `tile_style: null` where `FACTORY_DEFAULTS` has
   `'default'`. (Its `show_graphs` now says off, as `cascade.ts` reads it.)
4. **`README.md`** — a fair summary, resynced 2026-08-19 / 09-02 and its
   Discovery, Views and Needs attention sections rewritten for v1.6.0.
5. **`CONTRIBUTING.md`** — the PR checklist, "Cutting a release", adding a
   language, and the fixture rules. **`docs/ROADMAP.md`** — structural work only;
   user-visible things go to GitHub Issues.
6. **`docs/GUIDE.md`** is generated from `src/help.ts` by `npm run docs:guide`.
   Edit the TypeScript, never the markdown.

Two gates keep the docs honest and both must pass before a session ends:
`npm run check:docs` (`scripts/check-docs.mjs` — vocabularies, per-profile
defaults, first-run rows, element ids in the designers, `CONFIG_KEYS` vs the
interface, README key coverage, guide freshness, BUILD_TAG present in both `dist` files,
version agreement, single font catalogue, every `src/*.ts` mentioned in
OVERVIEW, README's Marketplace resource URL, no Shelly id with a real-looking MAC and no real host name in the public docs, the skill or `src/`) and `python check_docs.py` (paths, `NAME = value` constants, the
version quoted in `CLAUDE.md` against `package.json`, and this skill's own
description version). `check_docs.py` also warns while the copy of this skill
claude.ai synced back differs from the repo; that warning is expected until the
rebuilt skill is uploaded. CLAUDE.md's references to older versions are
historical (describing when a fix landed), not a stale current-version claim.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | Entry: imports card, editor, `tiles/delegated-control`; registers `window.customCards`; prints the `BUILD_TAG` console banner |
| `src/build-tag.ts` | `BUILD_TAG`, the one home of the release tag; both bundles import it |
| `src/designer-loader.ts` | `designerUrl` and `cardScriptUrl` (pure) + `loadDesigner(cardUrl())`: fetches the second bundle from beside the card, refuses a tag mismatch, never throws. The card's URL comes from `document.currentScript`, else a stack trace (both noted at the top level of `src/index.ts`), else resource timing — no `import.meta`, and the card is built as a strict-mode IIFE (`format: 'iife'` in `rollup.config.mjs`; the designer stays `es`), so the card parses as a classic script and declares no globals there: JavaScript Module is recommended and a plain JavaScript resource works too (`check:docs` enforces both, running the bundle twice in a `vm` context over stubs) |
| `src/designer-ui/` | Entry of the second bundle `dist/ha-device-dashboard-designer.js`: `hdd-designer`, the full-screen tile designer (native modal `<dialog>` on `document.body`), opened by the editor's "Design tiles" button through its static `open()` (which keeps the opening code out of the card bundle). `designer.ts` is the shell (My designs / On this dashboard, New design, the edit bar with Use on, Publish and Save; asks before losing unsaved work, except when the editor goes away: then the open design is saved to its private copy, never published); it keeps its own working copy of the config, and the editor takes back only design keys (`takeDesignKeys` in `design-scope.ts`, views matched by position, not by id). `workbench.ts` is `hdd-dz-workbench` (parts palette; a real `ha-device-dashboard` made `inert`, narrowed by `benchConfig` to one device with the draft as `designs.__draft`; an overlay over it hit-tests `designRects()` for pointer drag and drop and draws the selection and the amber drop marker; outline and breadcrumb for the keyboard; Alt+Up / Down among siblings, Alt+Left out of the container, Alt+Right into the one beside it — `partMove` over `shiftPart` / `outdentPart` / `indentPart`, which the selected outline row's four 40 px buttons (`moveButtons`) share, beside its Remove (`removeButton`; the settings' Remove part is the same edit) — a button that cannot act keeps focus with `aria-disabled` and says why when pressed; Delete / Backspace act only on the outline, breadcrumb or tile; a made edit is said in the polite status under the tile (`addedText` / `movedText` / `removedText`); sends only `hdd-dz-edit { design }`, the shell owns undo; "Show layout" beside the device picker, on unless this browser remembers it off, draws the card from `layoutDraft(design)` — spaced out, a stand-in badge at the end of every container — and the overlay draws `layoutMarks`: container outlines with their names and a "+" slot button per container; a chosen slot takes the next palette taps (`slotAfterAdd`), is let go by a selection, Escape or any other edit to the design, and a palette part it refuses (`slotRefusal`) is `aria-disabled` and says why; the marks also show during any drag, dimming containers that would refuse the part; only the card sees the spaced copy, never an edit, the history or a save), `settings-panel.ts` is `hdd-dz-settings` (the selected part's settings and its look — Colour / Background swatches: Theme default, the six theme colours drawn in the tile's real colours, Custom with the native picker and a hex field through `colour.ts`'s `parseColour`, a picker drag drawn as a draft and one undo step at its `change`; Weight; Show icon on a role-bound value; a switch's Shape (no Pill on an input button unless it is one, `shapeChoices`); a slider's Thickness — and with nothing selected the Tile settings: Background, Accent, Corner radius, Padding, Minimum height, Width in columns, written to the design's `tile` block by `updateTile`; the root column offers no Background unless it already has one from YAML, so it can be cleared; a design opens as it is, so a swatch draws only a token or a `HEX_COLOR` hex (`swatchColour`) — anything else, `url(…)` included, draws as none and the hex field shows it with the reason; a number field shows the value it wrote; with nothing selected the breadcrumb is the one crumb Tile, which keeps focus), `preview-pane.ts` is `hdd-dz-preview` (the draft on up to four devices of its kind via `previewConfig`; while the draft's span is 2 or more it has two columns, the first device draws the whole draft and the rest the draft without its span, under a caption saying so; the workbench keeps a wide tile one cell wide with a line under it; Pin a device, and Live controls — the one switch that sets `inert = false`, on the preview card only, with "Controls now switch real devices." showing; reset on reopen), `card-host.ts` mounts the inert card for both, hushes the two notices (`NOTICES_OFF`: `_discoveryNoticeDismissed` / `_delegateNoticeDismissed`, set after append) and keeps either card in step (`syncCard`, which never sets `inert` after creating the card — the preview's belongs to Live controls). Discovery is cached per registry, not per `hass` push (`createFleetCache` in `shell-model.ts`: keyed on `hass.entities` / `devices` / `areas`, the config and `statesReadyCount` from `src/states-ready.ts` — the card's own device-cache key, one function both bundles import; roles, which read the states, come back as the same object while equal). Delete keeps the row unless `DesignStore.remove` confirms `{ gone: true }`, and says `deleteFailedText(where)` — "Could not delete it from your account. Try again." (HA unreadable or refusing; nothing touched) or "Could not delete it. Try again." (this browser's copy could not be written); the editor going away (`close()`) saves unsaved work through `forcedCloseCopy` — the private copy, except over a differing private copy the dashboard's version is open over and not yet saved: untouched saves nothing, edited saves a new "<name> (unsaved copy)" (its id gets the random suffix while the account is unread); `close()` does nothing once the designer closed itself, so Discard stays discarded, and a dialog `close` the designer did not start (a browser closing a modal dialog without a refusable `cancel`) saves the same way; a design new to the store is saved create-only (`DesignStore.create`; refused, it goes under `idAfterRefusal`'s fresh id and says so, `savedAsNewText`); the edit bar reads published state from `publishedAs` alone, as the list rows do, and Publish goes where `publishTarget` says — never over a different dashboard design, which is kept byte for byte beside a fresh id; the private copy keeps `publishedSig` (`designSignature` in `store.ts`) of what it last published (and `publishedBefore`, up to 8 it published there earlier), and Update published copy or Unpublish over a dashboard design it does not recognise (`publishedOwnership`: 'foreign', or 'unknown' with no signature) asks Replace it / Publish as a new design / Cancel first, the bar then saying "This dashboard holds a different design under this id"; an id `isUsableDesignId` refuses (constructor, prototype) is never made by `newDesignId` and is swapped for a fresh one at Save; an invalid design takes any edit that adds no error (`invalidEditRefusal`), and its line counts the errors (`designErrorLine`); back and Close wait for a running Publish; an undo mid-drag ends the drag; the dashboard's version opened while the account was unread reads the list again at Save (`unreadSaveTarget`) and saves under a fresh id rather than over a differing or unseen private copy; a name typed but not committed counts as an edit (`withNameDraft`); a private design is a dashboard design's copy (`privateFor`) only when its `publishedAs` names it, or with no `publishedAs` under the same id and the same design — one that merely shares the id is never asked about or written over; `_save` is one at a time, and a forced close waits for a running save; Open on a dashboard design whose private copy differs asks "Open your private copy" / "Open the dashboard's version" (`openChoice`; the second is saved over the private copy only at the next Save; when `listAll` could not read the account, a design with no listed private copy opens the same way — unsaved, nothing stored — rather than writing a copy over one the list could not see); a device's own sensors are parts too — Parts ends with "This device's sensors" (`deviceSensors` in `palette.ts`: the workbench device's sensor / binary_sensor entities with a usable state that no role binds), each adding `{ type: 'value', entity }`, the value alone; named everywhere by `sensorLabels` — twins of one label get what differs in their object ids (`twinSuffixes`: shared prefix and suffix off, a part over 6 characters as "…" and its last six, longer when two would read the same: "Hiti (a)", "vEthernet (Default Switch) (…d2f4a8)"), the whole entity id in the title of the Parts button and Reads option and of a span inside the outline row and crumb (never the button's own title, which a screen reader reads as its description), what differs worked out over the distinct object ids, same-object-id twins adding their domain ("Tengt (tengt, sensor)"), and an outline row with a bracketed part cut before it (`rowSplit`); an "Add with name" checkbox at its head (ticked unless remembered off per browser: `readSensorName`) makes a tap or drag add the sensor's row of a Label and its value (`sensorRow`; onto a canvas itself the two parts `placeSensorParts` places, by drag on the row under the pointer); with two or more listed the section starts with "Add several…": a modal `<dialog>` in the workbench (tick boxes, Select all, Clear, "5 selected", Add / Cancel; every key stops at it, so Escape never reaches the designer) whose Add inserts `sensorRows(ticked)` — one Column (`gap: 4`) of a Row per sensor, a Label with its name (`grow: 1`) and its value — as one edit where a single part would go (slot, selected container, after the selection, else the end; onto a canvas itself, no container selected, `placeSensorParts` in `canvas-model.ts` instead: per sensor a Label 8 × 1 at column 1 and its value 4 × 1 at column 9, a row each, together at the first free 12-wide block, the first caption selected, each part scaling with its cells), refused in the dialog past the node cap (`sensorRowsRoom`, 1 + 3n; on the canvas two nodes a sensor, or past the free rows; `sensorRowsRefusal`: "Only 12 more sensors fit in this design.") or with `FULL`, in the dialog's status line (emptied and set again, so a repeat is said again; the dialog closes when the list drops below two or the design or device changes under it), and said as `sensorsAddedText` ("3 sensors added to the tile"); any fixed `entity` (a sensor's, or a YAML switch's) ties a design to its device (`designTie` over `entityOwners` of every discovered device — one lookup for the workbench, Preview and Use on — and `tiedNote` / `previewTieNote` in `bench-model.ts`): with one owner the workbench opens on it, Preview shows it alone with its pins aria-disabled (or says the design does not apply to that kind), Use on says so and lists it first; the shell keeps the design's `own_only` in step with the tie as far as it may (`withOwnOnly`: an absent key becomes `true` for one owner on this card, `true` goes only when no fixed entity is left, an explicit `false` — the Tile settings' "Only on <owner>" box unticked, `ownOnlyChoice` / `hdd-dz-own` — and anything this card cannot judge are left as they are; Save and Publish add it to a design saved before the key, and put it back if the save fails), and the card skips an `own_only` design where an entity it names is, by the registry, on another device, or where the device holds none of them, hidden ones counting and deleted ones counting neither way (`excludedByOwnOnly(compiled, device, hass.entities)`, with `applies_to` in `skippedBeforeRoles`), so Use on adds "Other devices skip this design."; with `own_only: false` the notes say the readings show on every tile and Preview is not narrowed (`tiedTo`); two or more owners are named and narrow nothing; an owner not on this card is said in Preview; another device on the workbench gets `foreignSensorNote`, and Settings' Reads swaps the entity (a bar's only numeric readings); a Use on tick behind an earlier design for the same kinds at that rung shows "after <name>" (`useOnAfter`). Use on's No room writes `area_styles['No Area']`. Below 700 px of the dialog's own width, or below 500 px of its height (a phone on its side; the tallest height seen at that width, so a keyboard does not count, and never a switch on height while a field has focus — `sizeAfter` / `narrowAfter`; a ResizeObserver, not a device check) the phone layout: a two-line top bar, the tile block sticky at the top (at most 40dvh), and Parts · Outline · Settings · Preview as tabs under it, under a handle — a full-width button: a tap or a 24 px drag down hides every panel and the tile block takes the room above the tab strip; a tap, a drag up or a tab opens them again; never remembered; Live controls goes off while hidden (`sheetAfter` / `handleGesture` in `phone-tabs.ts`) — the shell owns the tab, `phone-tabs.ts` decides it (a tile tap opens Settings, adding keeps Parts, Alt+Arrow is never the tab strip's), and a hidden preview turns Live controls off. Crossing 700 px swaps only the top bar — the edit view is one template, so the workbench and preview are the same elements and keep the selection, device and pins (`_nameDraft` keeps a typed name). Every view keeps inside the safe area: the dialog reads `env(safe-area-inset-*)` once as `--dz-safe-*` and pads its top and sides by them (Home Assistant's iPhone app draws under the status bar), and the phone layout's bottom reserve, open or collapsed, is `--dz-bottom-reserve` — the inset + 8 px, or 72 px where none is reported (an Android app under the three-button bar); all 0 on a desktop, so the wide rectangles never move. In narrow Parts a finger swipe scrolls (`.part` is `touch-action: pan-y` there), a tap adds, and a drag needs a 350 ms hold first (`partPress` / `pressAfterMove` / `pressBlocksScroll` / `pressRelease` / `paletteClickAdds` in `phone-tabs.ts`; a non-passive `touchmove` stops the scroll once held). `pressAfterMove` decides the hold from where the finger was before each move, so a hold whose timer fires late still drags; a press past 8 px stays a scroll until it is let go, and its click — which can come a task after the pointerup — is suppressed until that click or the next press (a keyboard click, `detail` 0, always adds). Mouse, pen and the wide layout drag after 4 px as before. Pure logic in `shell-model.ts` (incl. `discoverDevices`, `devicesOfKinds`, `createFleetCache`, `openChoice`, `useOnAfter`), `config-ops.ts`, `store.ts`, `model.ts`, `history.ts`, `palette.ts`, `drop.ts` (`dropTarget`), `bench-model.ts` (the workbench's edits: emptied containers go with their last child, a fresh Row's spacer is replaced; `targetRect` gives a placeholder-only container, drawn 0 × 0, a 24 px drop / hit box and the root's drop box covers the tile; `setDirection` turns a row, column or grid into another, adding `columns: 2` to a new grid and dropping `columns` from a former one — the Direction setting; `dropTarget` judges a grid by line, then by x within it). Both starters (`simpleDesign`, `blankDesign`) have a `column` root: the tile stacks, Simple's first line is a row with the name and switch, and devices with `brightness` get a second row holding the brightness slider. `paletteFor(roles)` (one argument) offers row, column, a Grid (2 columns, holding the placeholder; Columns 1–6 in its settings), a Space (`spacer` with `grow: 1`, so never taken for the placeholder), name, room, a value per reading, a bar per `BARS` reading, an icon per `ICONS` role, a Label (badge), switch, input button, a slider per slider role the devices have (`SLIDERS` in `palette.ts`: Brightness / Position / Temperature slider, `grow: 1`; its settings are Drives, Min, Max — no `step` in the format), and Per channel (`each` over the channels, holding the placeholder; offered when a device has more than one channel or any channel role — a design with one opens on the device with the most channels, `pickBenchDevice`, and the first block added moves the workbench there unless the user picked the device, `benchNeedsPick`); a channel-role part outside a block has a Channel setting (First or 1…n), inside one "Channel: every channel (from the Per channel block)", and a part landing in a block loses every `channel` in it in the same edit (a block into a block is refused: "A Per channel block cannot go inside another Per channel block.", `UI_REASONS` in `model.ts` rewording the validator); `missingLine` names the parts the chosen device cannot draw, under the tile, a missing fixed channel as "…has no channel 2". `newDesignId` slugs the name; with the account unread (`listAll` → `accountRead` false) it adds four random characters (`stofa_k3qz`, randomness injected) so a later save cannot take an id the account holds. Pure imports only |
| `src/ha-device-dashboard.ts` (~5.0k lines) | The card element: config, hass wiring, grouping, discovery notice, needs-attention block, header, graph fetch, CSS-var map |
| `src/editor.ts` (~7.8k lines) | `<ha-device-dashboard-editor>`, five accordion tabs, live preview, YAML export |
| `src/editor-layout.ts` | The data-driven `EDITOR_LAYOUT` spec (mid-refactor, see Editor) |
| `src/types.ts` | Every config and data type — the option surface |
| `src/helpers.ts` | Discovery (`getAllDevices`, `DEFAULT_EXCLUDE_INTEGRATIONS`, `deviceInUniversalScope`, `DiscoveryStats`), the `ProfileProvider` registry behind `getDeviceProfile`, `detectShellyGen`, `ALL_PROFILES` / `ALL_DEVICE_DOMAINS`, `FACTORY_DEFAULTS`, `CONFIG_KEYS`, `migrateConfig` |
| `src/view-filter.ts` | `applyViewFilter()` — the one implementation of a view's gates; `emptiedBy`, `missesNoRoom`, `NO_AREA = ''` |
| `src/glance.ts` | `glanceSummary()` — the count and per-room lights behind a view with `layout: glance` (the wall-panel layout); pure |
| `src/detection-report.ts` | The redacted detection report (editor → Discovery → Copy detection report), built from an allow-list; `createScrubber()` is shared with the fixture harvest |
| `src/room-filter.ts` | Card-wide `areas` filter as pure functions; `areaKeyUniverse` (also feeds the Views tab's room pills) |
| `src/attention.ts` | `attentionItems`, `groupAttention`, `splitMuted`, `firmwareByIntegration` — pure |
| `src/cascade.ts` | Every resolution cascade as pure functions (three families) |
| `src/design-scope.ts` | The Design tab's scope model, pure |
| `src/channels.ts` | A device's channels in one order, pure: `outputChannels` (render path), `deviceChannels` (designer), `primarySwitchId` (what a tap toggles) |
| `src/states-ready.ts` | `statesReadyCount(hass)` — registry entities of discovered domains with a state, and how many with a `device_class`, as one number: the key of the card's device cache and the designer's fleet cache. Pure; both bundles import it |
| `src/designer/` | Tile designs, pure but for `render.ts`: `roles.ts` (`resolveRoles`, `readRole`), `validate.ts` (`validateDesign`, 12 levels / 200 nodes, 50 `states`, 20 words in an `is`, `applies_to` one per type; a key on the wrong node type refused by name, "row has no entity"; `own_only: true` needs a part with an `entity`; a panel design — `panel: true`, a `screen`, `blanks`, an `each` over a list blank, `sum`, `button` / `stepper` / a slider with `of` — validates and compiles (`panel`, `rows` from `panelRows`, `blanks`), and `expandFree(compiled, states, { fill, pending })` draws it (a fit canvas, list blocks as even grids, unfilled blanks as holes); the panel card `custom:hdd-room-panel` draws it, the main card never does: Special tiles skips it, the editor's conflicts name it, and the designer leaves it out of its lists and never places it; a free tile draws and acts on `button`, `stepper` and a slider `of: brightness | color_temp | hue | saturation | white | speed` (a `name` there is its caption, "Birta 40 %", the thumb's value, at the inline end while the thumb is in the first third, none on a vertical or thick slider; its text only Lit's: an `of: brightness` drag is pending, `dim(id, v, false)`, held (`grip`, `pendingGrip`) however long the thumb rests, and sent once on the release's `change`, by keys at most every 200 ms; off it says the off word; a brightness one starts at 1 unless `min` is set or a `max` of 1 or less leaves no range, and a dim drag floors at 1 %; the hue keeps the light's saturation only in a colour `color_mode` and above 0, else 100, `hueSat`, a pending saturation kept; the saturation strip reads 0 in white or colour temperature, `colourSat`); a button runs a script — with `data` by `script.turn_on`, the data as its `variables` —, sets a light's `effect`, or with `cycle: true` steps a fan Off → its speeds → Off (`cycleCall`; 33 / 66 / 100 for three speeds, `fanStops` rounding down as Home Assistant does; 25 / 50 / 75 / 100 past six; Off ↔ On on a fan with no speeds); on a blank, `data` needs a scene blank and `cycle` a switch blank; a panel's `pages` (at most 12 canvas roots) are opened by a button's `more` — a `dz-more` box, `min(44px, 34cqmin)`, in the tile's top inline-end corner — or `go: <page>` / `go: back`, and the panel card returns to the main page after `PAGE_IDLE_MS` (60 s), on a config change and on reconnect, watching only the shown page's entities), `compile.ts` (`compiledFor`, cached), `expand.ts` (`expandDesign`, `shouldFallBack`, `expandFree` with `PanelFill` and pending), `render.ts` (the Lit layer; `colorValue` checks a hex colour again before it reaches a style; `DesignActions` adds `tap`, `hold`, `grip`, `dim`, `kelvin`, `setTemperature`, `go`, `effect`, `cycle`, `hue`, `saturation`, `white`, `speed`), `press.ts` (pure: hold 400 ms / 14 px, the drag sideways on a dimming button filling a canvas box or list cell at least `DIM_SIDEWAYS_RATIO` (2) times as wide as high — `dimAxis` / `dimDragPct`, its fill from the inline start by a `min-aspect-ratio:2/1` container query —, else up and down, send every 200 ms, pending 4 s, `buttonCall`, `overlayPending`, `pendingSettled` — every value an entry holds must be answered —, and a host's bookkeeping as `pendingAsk` / `pendingHold` / `pendingSettle` / `pendingNextExpiry` with one timer, cleared on disconnect and on turning inert; `kelvinStops`: the range's ends and the multiples of 50 between; `throttleStep` for keys and drags), `gestures.ts` (the DOM listeners render puts on those parts, shared by every host; the first pointer click after a release that acted, with no pointer pressed since, is that press's own and dropped (`ghostClick`, the mark kept at most `GHOST_CLICK_MS`, 1000; `clickIsGhost`), so a page turn or a prompt opened under a finger presses nothing while a person's next tap, a new press, always acts; the stepper's − / + act on release; a strip forgets what it sent on a pointer down or keyboard focus, and a final value sent is forgotten), `error-words.ts` (`UI_REASONS`, `uiReason`, `readableError`: a validator message with no path, which the panel card's error tile shows), `tile-look.ts` (`tileLook`: a design's `tile` block as the tile's inline style and its span, clamped to the room's columns). Imports nothing from the card, cascade, views or rooms |
| `src/sensor-keys.ts` / `sensor-pick.ts` | The mixed `sensors` list (device_class keys and entity ids, told apart by the dot); what a sensor tile leads with |
| `src/update-policy.ts` | `computeUpdateReason()` — the 2 s coalescing window; new reactive state goes in `LOCAL_RENDER_KEYS` |
| `src/font-options.ts` | The one font catalogue; `CDN_FONT_FAMILIES` derived from it |
| `src/help.ts` | The ? Help content, source of `docs/GUIDE.md` |
| `src/palette.ts`, `themes.ts`, `anim-icons.ts`, `fonts.ts`, `shelly-cloud-import.ts` | Palette rolls with WCAG floors, 8 theme presets, SVG animated icons, bundled @font-face (generated — do not hand-edit), Shelly Cloud importer matching |
| `src/tiles/` | One render fn per tile style (`power-monitor`, `light-control`, `climate-control`, `cover-control`, `sensor-card`, `input-control`, `scene-button`, `block-tile`), `delegated-control.ts`, `tile-context.ts` (`TileCtx`), `tile-parts.ts` (shared fragments, `chipsInHeader()`) |
| `src/room-panel.ts` / `room-panel-logic.ts` | `custom:hdd-room-panel`, the panel card: one room on a small wall display, a host of the design engine (`design` a panel, `fill` its blanks; `expandFree` + `renderDesign`, the free tile's actions without `confirm_off`, pending via `press.ts` (a refused call drops it, `pendingDrop`; a toggle only on `TOGGLE_ENTITY_DOMAINS`), box re-measured by a `ResizeObserver` on its parent, redraws only for entities `watchedIds` names, box `panelHeight`). The pure half's `legacyToDesign` turns #89's config (`title`, `temperature`, `humidity`, `lights` with `scenes` / `color_temp`, `heating`) into a panel design and fill on 464 × 404's proportions (30 rows, at #89's heights and text sizes; shrinks heating, then scene rows, then packs side by side; a kind a button cannot press drawn offline), never throwing; `panelSource`, `stubConfig`, `pickerEntry`. `npm run build:room:local` with the environment variable `ROOM_TAG` set to a tag builds the panel file under another card type, never deployed |
| `src/detail/detail-sheet.ts` | The expandable per-device panel |
| `src/styles/` | Lit css blocks: `main.ts`, `tiles.ts`, `detail.ts`, `designer.ts` (the `dz-` block for designed tiles) |
| `src/translations/` | `en.ts`, `is.ts`; `src/localize.ts` holds `translate()` and `t()`. Dashboard only — the editor is English by design |
| `scripts/` | The test, bench, harvest, guide and bump scripts (all `.mjs`) |
| `scripts/fixtures/` | `detection-devices.json` (215 scrubbed real registry rows) + `detection-expected.json`; `designs-on-baseline.json` (what `check:designs -- on` compares every designed tile with); `room-panel-first.js` (the first room panel's card bundle, which `-- on` compares the panel's taps with; never rebuilt) |
| `docs/` | README, `card-reference.json`, `GUIDE.md`, `ROADMAP.md`, `examples/` (three pasteable tile designs, tested), `tools/` (five offline designers), `shelly-reference/`, `images/` |
| `rollup.config.mjs`, `update.ps1`, `check_docs.py`, `build_skill.py`, `hacs.json` | Build + auto-deploy, git-sync helper, CLAUDE.md and skill gate, packs this skill into a `.skill` for claude.ai, the Marketplace's metadata |
| `.claude/skills/ha-device-dashboard-dev/SKILL.md` | This skill's source of truth; edit it here, in the PR it describes |

## Discovery: two modes

`getAllDevices` keys off `config.mode`. Unset or `'shelly'` keeps only entities
on the `shelly` or `bthome` platforms and drops BTHome devices whose
manufacturer is not Shelly. Nothing else applies — that is the original card.
`'universal'` walks the whole entity registry (21 `DEVICE_DOMAINS`;
`device_tracker` is never discovered) and filters three ways, all universal-only:

- **Integration deny-list** — `DEFAULT_EXCLUDE_INTEGRATIONS` (`mobile_app`,
  `browser_mod`, `hassio`, `systemmonitor`, `backup`, `sun`, `nws`, and the
  router platforms `netgear`, `tplink_router`, `huawei_lte`, `huawei_ont`,
  `asuswrt`, `fritzbox_tools`, `fritz`) plus the user's `exclude_integrations`.
  `include_integrations` is a force-include that wins over both.
- **Domains** — `exclude_domains` drops outright; `include_domains`, when set,
  keeps only those. Excluded wins on a clash (the opposite of integrations).
- **Scope**, after the two merge passes, per device: `universal_scope` `all` |
  `controllable` | `devices` (default — also keeps devices whose primary
  sensor carries a recognised `device_class`; that is what drops routers, PCs
  and browsers).

In Shelly mode those sets are `null`, so the checks are genuine no-ops rather
than a second code path. **Mode gates breadth, never detection**:
`getDeviceProfile` dispatches through `PROFILE_PROVIDERS` most-specific-first —
`ShellyProvider` (manufacturer contains "shelly" or platform `shelly`) runs the
model reclassification and `detectShellyGen`; `GenericProvider` classifies by
domain, gen `'other'`, vendor-neutral labels. A Shelly in universal mode is
detected exactly as in Shelly mode, and a Shelly entity always wins a device's
`integration` field. Drops are counted per *device* into `DiscoveryStats`
(hidden only when none of its entities survived) and rendered as the
dismissible "N devices are not shown: … by integration, … by scope" notice —
or "N more devices are in Home Assistant but not on this card" in Shelly mode.
Most "my device is missing" reports are just Shelly mode. The editor's
Discovery section (Rooms & devices tab) exposes mode, scope and the two
hide-checklists; the force-include keys are YAML-only.

## Views and the filter pills

**A view is what its pills select, minus `exclude_devices`.** `applyViewFilter()`
in `src/view-filter.ts` is the only implementation — the card renders through
it and the editor's "n/total" count on each view card calls the same function,
because two copies drifted once. Gate order: `profiles` → `domains` (any
entity) → `integrations` (case-insensitive platform) → `areas` (case-insensitive
name) → legacy `devices` → `exclude_devices` → `entity_id_pattern` (an invalid
regex filters nothing). Every gate ANDs; values inside a list OR; an absent or
empty list is no gate. That last rule is the promise the editor's "All" button
makes, and it only holds because the pill vocabularies derive from source —
`ALL_PROFILES` (the 15 `PROFILE_LABELS` keys) and `ALL_DEVICE_DOMAINS` (the 21
domains). The hand-written lists they replaced had 12 and 10, so "everything
ticked" silently dropped lock/media/generic devices (v1.6.1). A test asserts
every pill ticked matches exactly what no filter matches. Integration pills only
render when the fleet spans two or more integrations.

Three traps the code now names:

- **`filter.devices` is legacy.** An *include* list that ANDed with every other
  gate, so "add these two roomless devices" narrowed the view to nothing. The
  editor no longer offers it; `migrateConfig` strips it on save (widening the
  view to its pills); hand-written YAML is honoured until then.
- **A list of rooms excludes devices with no room.** The card matches
  `(d.area ?? '')`, so `NO_AREA = ''` must be in `filter.areas`. The Views tab
  builds room pills with `areaKeyUniverse` over all discovered devices, so a
  **No Room** pill exists whenever anything is unassigned.
- **An empty view explains itself.** `applyViewFilter` takes a `trace`;
  `_renderEmptyView` names the gate that removed the last device (`emptiedBy`),
  adds the No Room hint (`missesNoRoom`), and says filters AND.

## Needs attention

`attentionItems` (offline → alert → battery → update, worst first; an offline
device is reported as offline and nothing else) is split by `groupAttention`
into per-integration groups ordered by worst kind, then size; a
single-integration fleet renders flat. `attention_muted_integrations` (slugs,
case-insensitive) goes through `splitMuted`: muted groups stay at the foot,
collapsed with their counts, and leave the header count — hiding them outright
would hide the way back. Muting writes config, so the 🔔/🔕 toggle on a group
header only renders in the edit dialog's preview and fires its own
`hdd-attention-mute` window event. Two integrations sharing a friendly label
fall back to slugs. The firmware spread is `firmwareByIntegration`: one
"newest" per integration (cross-vendor version strings are not comparable — a
mixed fleet once crowned "BTHome BLE v2"), single-version integrations omitted,
muted ones omitted. `include_beta_updates` is off because a Shelly offers a
beta almost permanently; `attention_battery` defaults to 20.

## Editor

Five tabs: **Rooms & devices** (holds Discovery), **Views** (one card per view:
pills for profiles / domains / integrations / rooms, an exclude-devices
checklist, a live match count), **Design** (scope-first: Global, a view, a
room, a device type or one device — replaced Card & Theme, Device styling and
Header, whose section bodies still live in `_globalSectionDescriptors`),
**Graphs & Sensors**, and a read-only **YAML** tab.

`EDITOR_LAYOUT` (`src/editor-layout.ts`) is mid-refactor: only Graphs & Sensors
renders from it; `devices`, `views` and `design` render bespoke bodies and
ignore the section list. Adding a section to the spec for one of those renders
nothing — that is how "What counts as a light" vanished for a build. Render it
explicitly in the tab body as well.

The card and editor talk over window events. `hdd-editor-goto` carries either
`{device}` (a tile tap in the preview; cancelable, falls back to the detail
sheet) or `{tab, section, flash}` (the delegate and discovery notices).
`hdd-attention-mute` carries `{integration}` and exists so the mute did not
become a third payload shape on `goto`. `_configConflicts` in `editor.ts` flags
settings another setting silently overrides — add a check there when adding a
cascade layer. Editor localStorage is global, not per-card.

## Design

Every visual option belongs to one of three families with fixed ladders in
`src/cascade.ts`: **Tile** (device → type → room → view → card), **Container**
(room → view → card), **Card chrome** (view → card). Saved looks
(`custom_styles`, `style_presets`) are a side ladder, not a rung. Everything
comes from config; the editor is the single source of truth. Eight theme
presets ship (`warm_dusk` default). For anything new that Davíð will look at,
apply the **industrial-precision** skill's tokens rather than exploring: dark
base `#0d0f12`, teal `#38d9c0` for live/normal, amber `#f5a623` for attention,
DM Mono for data, Syne for display, low radius, dense layout. Its output
targets matter here — eight 4″ Shelly Wall Displays glanced at from 1–2 m,
one Wall Display XL (10″) in Forstofa, plus the desk panel and a superwide.
Render cost is O(fleet), not O(changes) (16.4 ms per push at 276 devices); the
2 s coalescing window is what keeps that off the critical path, and the lever
if it ever matters is fewer tiles, not cheaper ones.

## Designed tiles

`designs:` is a map of id → tile design written in YAML; `design: <id>` — or a
list of ids at any rung — picks through the Tile ladder (device → type via
`profile_styles` → room via `area_styles` → view → card). `designCandidates()` in
`cascade.ts` orders every id to try (each list in order, an id once, stopping at
`none` = `NO_DESIGN`); the card draws the first that exists, is not excluded by
`applies_to` and does not fall back — one that does not fit is skipped, and an id
not in `designs` too (the Conflicts panel flags it). An invalid design reached
draws the error tile unless its readable `applies_to` (`CompiledDesign.appliesTo`)
leaves the type out. The Design tab has a picker (`_renderDesignRow`) once the
card has any design; it writes one id and shows a list read-only. Designs are
written in YAML or made in the tile designer (the second bundle, above).

A design is a tree of nodes bound to **roles**, not entity ids — device roles
`battery` / `signal` / `online` / `update` / `temperature` / `humidity`, channel
roles `state` / `power` / `energy` / `brightness` / `cover` / `climate` / `input`
— so one design fits a 1PM, a 2PM and a 4PM. Containers `row` `column` `grid`
`each`; leaves `text` `icon` `value` `bar` `badge` `toggle` (binds `state` or
`input`) `slider` (`brightness` / `cover` / `climate`) `spacer`. `each: channels`
repeats its children per channel and supplies the channel; `channel: N` pins one
outside an `each`. Style is `color` / `background` — a token (`accent` `text`
`muted` `surface` `warn` `ok`) or a hex colour `#rgb` / `#rrggbb` / `#rrggbbaa`
(`#rgba` is refused; quote it in YAML) —, `weight` (`normal` `medium` `bold`),
`gap` `padding` 0–32, `align` `justify`, `size`, `grow`. A role-bound `value` may
set `icon: true`; a `toggle` `shape: switch | button | pill` (an `input` toggle
shaped `button` or `pill` is momentary, never on); a `slider` `thickness: s | m |
l`. A design's `tile` block sets that tile's `background`, `accent`, `radius` and
`padding` 0–32, `min_height` 0–400 and `span` 1–4.
A root may instead be a `canvas` (root only): 12 columns of square cells
(`CANVAS_COLUMNS`, `CANVAS_MAX_ROWS` 48, `CANVAS_EMPTY_ROWS` 4 in validate.ts),
every child placed by `at: { x, y, w, h }` (whole cells, inside the grid, no two
sharing a cell — `atInBounds`, `atOverlap`; `at` anywhere else, a `spacer` on it, or
its `gap` / `align` / `justify` are errors by name). The expander keeps a copy of
`at` on each drawn child, gives the canvas `rows` (the lowest row in the *design*,
so a part a device lacks leaves a hole and the height holds) and draws an `each`
on it as one `column` with `perChannel: true` holding the repeats. `render.ts`
draws `dz-canvas` (inline-size container, padding) holding `dz-cv-grid` (the
`data-p`, rows `100cqw / 12`) and a `dz-cv-item` per part, a size container placed
by `canvasPlacement` (integers clamped again); content fills the box (text at
`max(10px, 60cqh)`, controls without `.dz-ctl`'s 40 px minimum).
The designer edits a canvas through `src/designer-ui/canvas-model.ts` (pure; on
only when `isCanvas(design)`, so Row / Column designs take the old paths):
New design's third start `starterCanvas(roles)` (palette.ts); `DEFAULT_SIZE` per
kind (text 8×1, value / Label 4×1, switch 3×2, slider / bar 12×2, icon 2×2,
containers 6×4); `cellAt`, `fits` ("Another part is there." / "That is past the
edge of the tile."), `firstFree`, `fitFree` (a tap: the part fitted to the free
space — the widest from its default down to `MIN_SIZE` / `minSizeOf` on the
highest free row, the default winning when it fits as high, lower only when no
width fits; full: "No free place that size. Make room or resize a part."),
`fitAt` (a drag from Parts: `dropPlace`'s place when free, else the largest shape
holding the pointer's cell; none: a red marker), `fittedText` ("Bar added at
column 5, row 2, 8 wide."; a moved part keeps its size), `placePart`, `movePartTo` (same place = same design, no undo
step), `readingOrder` / `canvasOutline`, `canvasMoveButtons` (one cell each way),
`movedToText`, `atNumberPatch` (Settings' Column / Row, sent as cancelable
`hdd-dz-place`), `dropPlace` (a palette part centred on the pointer's column, a
moved part keeping its `grabOffset`, both clamped into the 12 columns). The
workbench draws cell dots over the tile, an amber cell marker (red when refused),
boxes from `at` rather than drawn rects, and no Show layout; `missingFor` walks a
canvas's children;
`paletteFor(roles, { canvas: true })` has no Space. Resizing: four corner handles
on the selected canvas part (`handleHitBox`: 24 px across, 28 px on the phone
layout or a coarse pointer, centred on the corner but reaching into the part by
at most a quarter of its width / height, so its middle half always moves it;
12 px drawn), `cornerCell` + `resizeFrom` (opposite corner fixed, least 1 × 1),
the outline kept at the last size `fits` allows, one `resizePart` on release;
Escape, pointercancel, an undo or a selection change mid-drag, or the handle
leaving the page (lostpointercapture caught at the document) end it with no
edit, and `_press` starts nothing meanwhile; arrows move and Shift+arrows size
(`resizeBy`) with focus on the tile or the selected outline row only; Settings'
Width / Height (`atSizePatch`); `sizedText` ("Name is now 6 wide, 2 high").
`tooSmallLine(design, path, { tileWidth, channels })` / `tooSmallLines` (up to
three): a switch or slider drawn under 24 px high on a 150 px tile
(`canvasCellPx`; a placed toggle keeps its `TOGGLE_RATIO` shape in its box, a
slider or a control in a container takes the box height, a Per channel box is
divided by the device's channels) — "On a tile this narrow, Switch is 16 px
high: hard to press.", a plain `.note.prev-small` under Preview's 150 px inert
tile, which is drawn for canvas designs only.
`states[].when` (`role`, `channel`, `is` / `above` / `below`) restyles the tile as
a whole (channel 1 unless named) and every leaf bound to the same role whose own
reading matches. Quote `"on"` / `"off"` in YAML. An empty `applies_to` means every
type. Unknown keys are errors that name the key; a `toggle` with a fixed `entity`
only switches light / switch / fan / input_boolean / valve; a `slider` needs a role.
A climate slider takes the thermostat's `min_temp` / `max_temp` /
`target_temp_step`. `update` skips beta firmware unless `include_beta_updates` and
`battery` is the lowest one, as in Needs attention; On / Off / Online… are
translated (the card passes `RoleLabels` into `expandDesign`).

Layers, in `src/designer/`: `validateDesign` (untrusted in, errors out) →
`compiledFor` (cached; the hot path) → `resolveRoles` + `expandDesign` (per
device, per render) → `renderDesign` (the only Lit). `shouldFallBack` sends a
device the design does not fit (wrong `applies_to`, no role resolves, nothing left)
to its normal tile; an invalid design draws the error tile on every tile using it.
`_renderDesignedTile` returns the same shell as every style, so a design fills the
inside only — size, theme, tap, offline dimming stay the card's. Every drawn node
carries `path` (`root.children.1`; repeats of an `each` share it), rendered as
`data-p`, with `data-d` (device id) on the wrapper; `designRects()` lists their
rectangles for the designer. `card.inert = true` is the platform's own property
(not redeclared): the browser blocks user input, and `_call`, `_performAction`,
`_toggle`, the tile handlers, `_goto` (`hdd-editor-goto`), more-info and the
detail sheet check it, so a preview never actuates or opens anything.

Free tiles: a design with `free: true` belongs to no device. The validator lets it
hold containers, spacers, own `text`, and `value` / `bar` / `toggle` / `badge`
with a fixed `entity` (a badge may have its own `text`), and refuses a `role`, a
`channel`, a text's `source`, `slider` / `icon` / `each`, `states`, `applies_to`
and `own_only` by name. `compiledFor` marks it `free` — an invalid one too, read
off the raw object — and `skippedBeforeRoles` skips it on every device tile, so
neither it nor its error tile ever draws there; the editor's Design picker leaves
it out. `special_tiles: [{ design: <id> }, …]` lists free designs in order; the
card draws them in a **Special tiles** section after Favourites and before the
rooms (`t('header.special')`: "Special tiles" / "Sérflísar", or
`special_tiles_title`), a plain grid read view → card, each tile its own shell
(`tile--designed tile--free`, no tabindex or handlers, `data-d` `special:<index>`),
drawn by `expandFree` with no device. A missing or non-free id draws nothing
(Conflicts says so), an invalid free design its error tile there, an id may
repeat. A bare `- <id>`, an entry with no `design` or a value that is not a list
draws nothing and never throws; Conflicts says how to write it, and names a card
with views where none shows Special tiles. With views the section shows only where `show_special: true` (the Views tab's
"Show Special tiles section" switch, offered when the card has special tiles or
the view sets the key), never in a
glance view; a card with no devices or a view filtering all of them out still
draws it. Its entities join the re-render scan (`freeEntities` in
`computeUpdateReason`: sensors throttled, the rest at once). `takeDesignKeys`
carries `special_tiles` back from the designer. The designer can start one (New
design → *A tile for* → Free tile, Rows or Canvas; `starterFree`), edit it on a
card made by `benchConfigFree` (no devices, the draft as the one special tile,
hit-testing on `special:0`), save, open and delete it; Parts are layout parts,
Text and Label (`paletteFor(roles, { free: true })`), and `designErrorText` names
a part that reads a device. It publishes like any design; in Use on's place the
bar has **Show on dashboard** (aria-disabled until published), whose box *Show in
Special tiles* is `setSpecial` in `config-ops.ts` — the designer's one writer of
`special_tiles`: appended once, every entry removed on untick, an emptied list
dropped. Unpublishing a free design (`unpublishDesign`) removes its entries in
the same edit. Preview draws it from `previewConfigFree` as Special tiles shows
it and at 150 px; Live controls reaches the first card only. Its readings and
switches come from Parts' **Add from a device** (`src/designer-ui/from-device.ts`,
pure): every device in `hass.devices` — not the card's discovery, so whatever the
mode, deny-lists or scope hide — searchable by name or room, then *Not on a
device*; a chosen device's Readings (`sensor` / `binary_sensor`, values) and
Switches (`TOGGLE_ENTITY_DOMAINS`, toggles) with a usable state, named by
`entityLabels`. Add with name adds `sensorRow`'s row, whose caption is a Text on a
free design (`captionType`; a Label elsewhere, unchanged), with the device's name
first when **Include device name** is ticked (`captionText`,
`SENSOR_DEVICE_NAME_KEY`, off by default). `createRegistryCache()` keeps the lists
as the same objects over a push; Settings' Reads on a free design lists the same
device's readings or switches. After Switches come **Buttons** (`BUTTON_DOMAINS`;
a light that dims gets `dim: true`), **Sliders** (one per `sliderKinds`:
brightness, warm–cool, colour, saturation, white, a fan's speed; `{ type:
'slider', entity, of, style: { grow: 1 } }`) and **Thermostats** (a stepper),
from `addable`'s `buttons` / `sliders` / `thermostats` and `controlItems`; on a
free canvas a button is 4 × 3, a stepper 12 × 4 and a slider 12 × 3
(`FREE_SIZE`). Settings on a free design (`_freeButtonBody`): Reads
(`buttonReadsPatch` / `sliderReadsPatch` drop what the new entity cannot have),
Name (at most 60), Icon, Dim on hold, Look, Effect (`effectPatch` / `dimPatch`:
each turns the other off, said via `detail.say`), Cycle speeds, a script's data
shown; a slider's Sets (`setsPatch`) and brightness Min / Max; a refused patch
is set back. Text and number fields bind through `typed` (`src/typed.ts`, also
the Blanks panel's and the panel card's editor's), and Settings and the Blanks
panel skip a push that alters none of their choices, so a push never wipes typing. `check:designer -- --controls-only` checks it.
House info: a free design's `value` / `badge` may
carry `info:` (`INFO_KEYS` in validate.ts: `lights_on`, `switches_on`, `covers_open`, `openings_open`, `locks_unlocked`, `alerts`, `power_now`, `offline`, `attention`, `low_battery`, `lowest_battery`, `updates`, `devices`, `people_home`, `ha_version`, `clock`, `date`) in place of
`entity`, with `area` (device items, `INFO_AREA_KEYS`; `''` is no room), `show:
list` + `max` 1–10 (items with names, `INFO_LIST_KEYS`), `unit` only on a plain
count shown as a number (`INFO_COUNT_KEYS`; the designer's Unit field only there,
`infoTakesUnit`) and `alert` only on an item with a number (`INFO_NUMBER_KEYS`;
tone
`dz-info-warn` / `dz-info-clear`, the glance colours); refused on device designs
and other parts. `expandFree` reads it through `ExpandOptions.info` (`—` without);
the card passes `houseInfo` from `src/house-info.ts` (pure, composes
attention.ts like glance.ts, memo per `states`) over its devices after
`applyCardFilter`. `_special()` reports `info` / `clock`; `computeUpdateReason`'s
`freeInfo` makes any states push a throttled sensor change; `_syncClock` runs a
minute timer only for a shown clock or date. No `energy_today` (no pure source).
In the designer a free design's Parts has **House info** (House / System) before
Add from a device, from `src/designer-ui/house-info-parts.ts` (pure: `INFO_NAMES`
— a test fails on an `INFO_KEYS` item without a name or heading —, `INFO_GROUPS`,
`infoItems`, `infoLabel`, the Settings patches). Each item adds `{ type: 'value',
info }` (`alert: true` for the problem items), honouring Add with name (row, or
the canvas pair via `named.part`). Settings `_infoBody`: Shows, Room, As, Names
shown, Unit, Highlight. While the draft has a house info part (`hasInfoPart`), `benchConfigFree` keeps the user's card-wide filters and
hides the device tiles with one view (`FREE_BENCH_VIEW`, pattern `(?!)`,
`show_special: true`), so the workbench and Preview read the real fleet.

Panels in the designer: New design's third kind, **Panel**, then a screen
(`PANEL_SCREENS` in `src/designer-ui/panel-model.ts`: 464 × 404, 464 × 348, or
Custom 200–4000 px a side via `screenSide`) and a start (`starterPanel`: Room —
`roomDesign` in `panel-blanks.ts`, blanks title / temperature / humidity / power /
lights / heating, with a first use filled from the picked room by `roomFill`
(lights less `leftOutOfRoom`: a Wall Display's relay, a WLED main, a camera's
light; nothing `offerable` refuses — hidden, disabled, config / diagnostic,
unavailable —; heating offered by name, not filled; valid at every row count
4–48) — or Blank). The same file holds the
blanks, uses and pages edits (`addBlank`, `renameBlank`, `setBlankKind` /
`setBlankList` / `setBlankLabel` (a text blank never a list, `TEXT_LIST_WHY`),
`removeBlank` refused with the reader named and `removeBlankInUses`,
`readsBlankChoices` / `readsPatch`, `repeatPart`, `addUse` …, `usesFrom` /
`usesOut` (unknown keys and unreadable stored uses kept), `cleanFill`,
`addPage` / `removePage`). A panel
stored with no usable screen draws on 464 × 404 (`screenOf`). Stored apart from tile
designs by `createPanelStore` (`store.ts`, key `ha_device_dashboard_panels`,
entries `{ id, name, design, kind: 'panel', updated, uses? }`, `uses` and any
other key carried untouched, an entry that is not a panel left unlisted; the two
keys' reads judged apart); listed under *My panels* (Open, Duplicate, Delete), never published.
Editing one uses the free tile's workbench (`isFree` is true for a panel) with
`hdd-room-panel` mounted by tag (`card-host.ts`, `PANEL_TAG`, `panelBenchConfig`),
inert, at the screen's pixels and scaled by a CSS transform (`panelScale`, the
100 % switch scrolls), so `designRects()` hit-testing is unchanged. Canvas edits
take the screen's rows as the bottom edge (`canvasRowLimit`, `PAST_BOTTOM`);
Parts `panelPaletteItems`; settings for Button / Slider / Stepper / Value and,
with nothing selected, Panel (Screen via `withScreen`, Background, Padding). No
Publish, Use on or Show on dashboard: **Use on a display** in Publish's place
shows `panelYaml` of the current draft to Copy (clipboard, else select +
`execCommand('copy')`), with a use picker (`#dz-display-use`) when there are uses.
Uses ride in the shell's history with the design (a `WeakMap` per design
object); **Shown as** (`#dz-use`) picks the use drawn
(`panelBenchConfig(design, fill)`), New use (Empty / a room), Rename, Delete;
`blanks-panel.ts` (`hdd-dz-blanks`, after Settings, a Blanks tab on a phone:
`PANEL_TABS`) edits the Fill and the blanks, refusals set back and said; Reads
on a panel (`#dz-set-reads-how`) is an entity, a blank, each item, a total, or
New blank… (`hdd-dz-new-blank`); Parts' Repeating block. Pages: a strip under Shown
as (Main, each page, + Page); the shell gives the workbench `pageView(design,
page)` and maps each edit back (`full: true` edits are whole designs: Blanks,
page add / title / remove), so canvas edits are unchanged on a page; a page's
Title and Remove page head its settings; a button's Opens (`opensPatch`:
`go` a page or Back, or Nothing) and More box (`fillsBox`, `moreChoices(design,
on)`). Preview follows with its own strip through the panel card's public
`page` (held while inert, and over an edit while the design has it; a display
never sets it; `hdd-panel-page` on each turn).

The panel card has its own editor: `getConfigElement()` returns
`hdd-room-panel-editor` (`src/room-panel-editor.ts`, in the card bundle behind
its own define guard; pure half `room-panel-editor-logic.ts`, tested by
`test:card`). Four bodies (`editorState`): a panel design — name · screen, Fill
as a row per blank (`blankRows`; `ha-entity-picker` with `includeDomains` when
the page defines it, never loaded here, else a text field with a datalist of
the kind's entities, `BLANK_KIND_DOMAINS` — one table with the designer's
Fill), a list's items with Name / Icon / Up / Down / Remove and Add (a text
list's words; an item the display cannot use kept in place as `odd`), strays
under "Not used by this design", Language, Height —; an invalid design; #89's
config with Convert to a design (asked in the editor, `convertLegacy` through
`legacyToDesign`, so it draws the same markup); no design. One
`config-changed` per edit, none for a no-op; a typed or picked id that is
not one, or of a domain the blank does not take (`wrongDomain`), is refused
with the reason and the field set back; both pickers' `value-changed` stopped
at the editor; a single blank's item keeps its name and icon while its entity
stays; Height takes "350px" (shown as 350, written as a number); past 40 items
`listNote` under a list. `hass` is an accessor: forwarded to an open designer
and the pickers on every push, a redraw only for new entity ids,
`hass.entities` or the language. **Design panel** loads the designer
(`loadDesigner(cardUrl())`, the same failure line, retried on the next press;
no `hass` yet: `NO_HASS_WHY`; "already open" and "still on the page" asked
after the load; no card URL — the stand-alone `build:room` file —: no button,
`DESIGNER_ELSEWHERE`) and calls `HddDesigner.open({ hass, panel: { design, fill }, onPanel })`: the
edit view alone, one use "This display" (`displayUse`; the workbench's
`fixedUse` hides New use / Rename / Delete), Apply where Save stands
(`appliedPanel`: refused while invalid, else the design and the use's fill,
strays kept, back through `withDesign`; an `onPanel` answering `false` or none:
`APPLY_UNREACHED`, still unapplied), Save a copy to My panels (`panelCopy`,
create-only), no Publish or Use on a display; unapplied work asks Apply /
Discard / Cancel on Close and is stored as "<name> (unsaved copy)" when the
editor goes away. No design opens New design with only Panel. Checked by
`check:designer -- --panel-editor-only`.

The look: a custom colour is checked twice — by the validator (`HEX_COLOR`) and
again by `colorValue` where it becomes a style, which `tileLook` uses too. The
`tile` block is merged into a *copy* of the tile's style on the path that draws the
design only, so a card with no `tile` block (or no designs) renders as before.
`span` is clamped by `tileLook` to the room's columns (`_spanColumns()`, 1 in
Favourites), then by the `ha-dash` container rules (at most 2 at ≤ 600 px, 1 at
≤ 380 px). No `grid-auto-flow: dense`: a wide tile that does not fit starts the
next row and leaves a gap.

Traps: all tile shells are one `_tileShell()` built with `lit/static-html`; its
whitespace constants reproduce each old literal so the off state's `innerHTML`
equals `master`'s — do not tidy them; `npm run check:designs -- off` proves it on a
fake `hass` (first render and after a push). Channel lookups go through
`channels.ts`, not `device.entities`; channel order is rank, then registry order,
never the entity id (a renamed 2PM must still toggle its channel 0). A new node field or style key needs the validator, the expander
and a `render.ts` lookup table, or it is dropped. Examples users paste live in
`docs/examples/` and `npm run test:card` validates and expands all three. Measure with
`npm run bench:render`: `BUNDLE=<file>` serves another bundle (master's, via
`git show master:dist/...`), `DESIGN=<yaml>` applies a design card-wide.

## Dimmer: upright slider + hold-to-dim (shipped in v1.7.0)

`light-control.ts`'s brightness slider is normally horizontal, which doesn't
fit a narrow tile. Two independent changes landed together in PR #24:

- **Vertical slider on narrow tiles.** `.tile` is a CSS size container
  (`container-name: tile`); at `<=170px` the brightness slider stands upright
  instead of being squeezed horizontally. Pure layout — no new config.
- **`dimmer_hold`** (`src/types.ts`, default `false`/off) — "Hold to dim" under
  Design > Tiles in the editor. Off: just the (possibly vertical) slider, as
  before. On: the slider is hidden on narrow tiles and replaced by hold+drag —
  roughly a 450 ms hold, then drag up/down over the tile's height maps to
  1–100%, with a percentage overlay while dragging. Never both at once.
  Touch requires the hold (so a scroll gesture isn't mistaken for a drag);
  **mouse input skips the hold** — click-and-drag dims immediately after a
  ~10px move threshold. Holding and dragging an *off* light starts from
  a nominal 1% and turns it on at wherever the drag lands, so the gesture can
  turn a light on, not only dim one that is already lit.

Touched: `src/ha-device-dashboard.ts`, `src/styles/main.ts`,
`src/styles/tiles.ts`, `src/tiles/light-control.ts`, `src/editor.ts`,
`src/types.ts`, `src/helpers.ts`, README, OVERVIEW,
`docs/card-reference.json`, `dist`. The 1.7.0 release commit bumped `BUILD_TAG`,
`package.json` and the changelog, and `docs/editor-changes.md` now carries the
before/after screenshots of the "Hold to dim" toggle (`docs/images/editor/`).

## Commands

Run from `E:\shelly-dashboard-card`. PowerShell, not WSL; Node 25 locally
(CI pins Node 22).

```
npm run typecheck        tsc --noEmit
npm run lint             eslint src
npm test                 check:docs + test:builder + test:palette + test:card + test:detection
npm run check:docs       scripts/check-docs.mjs — docs/ vs src/
python check_docs.py     CLAUDE.md vs the repo (paths, constants, version)
npm run test:card        discovery, both merge passes, input channels, cascades, design scope,
                         sensor selection, room + view filter, attention grouping/muting,
                         update policy, i18n key parity, tile designs (roles, validate,
                         compile, expand, the three docs/examples files)
npm run test:detection   getDeviceProfile + detectShellyGen over the 215 fixture rows
npm run test:detection -- --bless   re-record expected after deciding a change is right
npm run test:palette     WCAG floors on 300 generated palettes
npm run test:builder     docs/tools/config-builder.html's YAML output against a stub DOM
npm run docs:guide       regenerate docs/GUIDE.md from src/help.ts
npm run fixtures:harvest regenerate fixtures from a live HA (HA_URL/HA_TOKEN) — read the diff, it is published
npm run bench            hot paths on a synthetic fleet; bench:render — DOM cost in headless Chrome
npm run check:designs    headless, fake hass: `-- off` innerHTML vs master; `-- on` design taps, the look, and every designed tile against scripts/fixtures/designs-on-baseline.json (in CI with --no-pixels: markup only, no part sizes), then the acting checks (`--acting-only` alone: CDP touch page turns, confirm_off on every control that turns something off, refused calls via `window.__refuseService`)
npm run check:designer   headless, fake hass: the designer end to end, preview, Live controls, zero calls while off, the look (swatches, hex, picker draft, Weight, Show icon) and the Tile settings (width on the workbench and preview, Shape, Thickness), invalid colours as `url(/probe-…)` fetching nothing (request interception on the test page), the phone layout at 412 px (swipe, tap, hold-to-drag in Parts, a sideways slide adding nothing, a late hold timer still dragging), 1280 → 600 → 1280 in place, Grid, Per channel, Open asking which copy, "after <name>", a refused delete, a device's own sensors as parts, hash-tailed twins named short, several sensors added at once as rows, one sensor added with its name ("Add with name") (`--sensors-only` runs that section alone, `--twins-shot` saves the twins), desktop rectangles pinned (in CI with --no-pixels: the DESKTOP_RECTS comparisons skipped)
```

`test:card` and `test:detection` compile the pure modules with `tsc --module
commonjs` into `.tmp-cardtest/` / `.tmp-detectiontest/` and drop a
`{"type":"commonjs"}` package.json beside the output, because the repo is
`"type": "module"` and the emitted `.js` would otherwise be ESM. Anything you
want testable that way must stay free of DOM and `hass` — which is why the
filters, cascades and attention logic are pure. `detection-expected.json`
records what the code does *today*; a diff means detection changed, not that it
broke. Rows carrying a `why` were checked against real hardware and a change to
one is a regression until argued otherwise. `detectShellyGen` is only ever
handed `device.model`, never a display name.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, `npm test`,
`check_docs.py`, build, then fails if `git diff -- dist/` is non-empty; then the
three headless checks on the runner's Chrome (`CHROME` from `command -v
google-chrome`) with `--no-pixels` — `check:designs -- off` against
`master`'s bundle passed as `--reference` (on a push to `master`, the commit
before it), `-- on` with `--room-next` (the panel built under another tag
first), and `check:designer`. With `CI` set, a comparison `-- on` cannot make
(the first panel bundle, the `--room-next` file) fails.
`--no-pixels` skips only what depends on fonts (the baseline's part sizes,
`DESKTOP_RECTS`); run without it locally. `hacs.yml` validates packaging
monthly and per PR; `release-asset.yml` attaches `dist/ha-device-dashboard.js`
and `dist/ha-device-dashboard-designer.js` (the designer only for a tag that
carries it, so a backfill of an older tag works) to a published release from the
*tag's* checkout, after proving the committed dist matches a rebuild of it. Release steps are in CONTRIBUTING.md.

## Build and deploy

`npm run build` does three things (`rollup.config.mjs`): writes
`dist/ha-device-dashboard.js` (terser-minified, no sourcemap), copies it to
`Z:\www\community\ha-device-dashboard\ha-device-dashboard.js` via the
`autoDeploy` plugin (skipped unless this is Windows and `Z:\configuration.yaml`
exists; it never creates a folder), and — outside watch mode — runs
`scripts/bump-resource.mjs`, which rewrites the Lovelace resource's `?v=` to
`<BUILD_TAG>-<first 8 hex of sha256(card bundle, then designer bundle)>` over HA's WebSocket API using
`HA_TOKEN` or the gitignored `.ha-token` in the repo root (present on this
machine). The hash is there because `BUILD_TAG` only changes at a release: with
the tag alone, every build in between left `?v=` where it was. No robocopy is involved for a card; no HA restart either.

Copying the file is only half a deploy. The registered resource is
`/local/community/ha-device-dashboard/ha-device-dashboard.js?v=<tag>-<hash>` (type
module); on 2026-08-31 a whole day of
builds reached `Z:` without one reaching the dashboard because `?v=` never
moved. If the bump
script says it was skipped (no token, HA asleep), set the URL through the HA
connector's `ha_config_set_dashboard_resource` — or by hand in Settings →
Dashboards → Resources — then Ctrl+Shift+R. **Keep exactly one resource** for
the card; two collide on `customElements.define`. `npm run deploy:bump` runs the
bump alone; `npm run watch` rebuilds and copies but never bumps.

`BUILD_TAG` in `src/build-tag.ts` names the release: `check:docs` fails unless it
is `v` + the `package.json` version (a `-suffix` is allowed), and fails if
either dist file (card or designer) does not contain it, so a tag change without a rebuild is caught. Builds
between releases are told apart by the hash in `?v=`, not by the tag.

`.\update.ps1 [-Branch x] [-Force]` = refuse (exit 1, listing them) if
`git status` shows changes outside `dist/` unless `-Force`, then `git fetch`,
`git checkout -- .`, `git checkout <branch>`, `git reset --hard origin/<branch>`, `npm run build`,
then greps the deployed bundle for the banner tag. It exists because a repo that
commits `dist/` cannot `git pull` after a local build.

## Verify after deploy (close the loop)

1. Open the dashboard, Ctrl+Shift+R, and read the console banner
   `ha-device-dashboard <tag>` — it must equal `BUILD_TAG` in `src/build-tag.ts`.
   A mismatch means the resource `?v=` did not move or the service worker is
   still serving the old response.
2. No `customElements.define` error in the console — that is the two-resource
   collision.
3. `ha_config_list_dashboard_resources` through the HA connector shows one
   `/local/community/ha-device-dashboard/…` entry at the expected `?v=`
   (`<BUILD_TAG>-<hash>`; `npm run deploy:bump` sets it and prints the value).
4. For a logic change, check the numbers moved the way the change predicts —
   the discovery notice count, a view's match count, the attention header.
   A change with no observable effect is unverified, not done.

## Traps on this machine

- **PowerShell, not WSL.** The MCP layer mangles `$` in `-Command` strings;
  put anything with a `$` in a `.ps1` / `.mjs` file and run the file.
- **Commit via a temp file: `git commit -F <file>`, never `-m`** through
  PowerShell — quoting eats the message.
- **Robocopy is not used for cards** (that is the integrations' deploy tool).
  Rollup's `copyFileSync` does the copy; a locked file fails loudly.
- **`update.ps1` resets hard.** Commit or stash before running it.

Before ending a session, run `npm run check:docs` and `python check_docs.py`, and update CLAUDE.md.
