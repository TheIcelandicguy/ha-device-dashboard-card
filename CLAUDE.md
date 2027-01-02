# CLAUDE.md

HA Device Dashboard — a Home Assistant **Lovelace custom card** (frontend only, no
Python backend). TypeScript + Lit 3, bundled by Rollup to a committed file
`dist/ha-device-dashboard.js`, plus the tile designer as a second, on-demand
bundle beside it, `dist/ha-device-dashboard-designer.js`. It auto-discovers devices from the in-browser
`hass` object — Shelly/BTHome by default, or every HA device in universal mode —
and renders a device-centric fleet dashboard.

Current version **1.8.0** (`package.json`; `BUILD_TAG` in `src/build-tag.ts` follows
it — `check:docs` fails otherwise — and the Lovelace resource's `?v=` starts
with it). Repo
`TheIcelandicguy/ha-device-dashboard-card`, local folder
`E:\shelly-dashboard-card`, trunk `master`.

Full architecture tour lives in `OVERVIEW.md` (tracked). Read it when you need
depth; this file is the fast orientation. Contributor workflow is in
`CONTRIBUTING.md`.

## Working on it now it is public

The repo went public on 2026-09-07 and the Marketplace installs from its releases, so
`master` is what other people's dashboards load. That changes the workflow:

- **Branch and open a PR. Do not push to `master`.** Even for a one-line fix —
  CI is the only thing standing between a mistake and everyone's dashboard, and
  on a direct push it reports the breakage *after* it has landed.
- **`dist/` is committed and CI fails on a stale one.** Run `npm run build` and
  include the rebuilt bundle in the PR, or the "dist is current with src" step
  fails. This catches shipping yesterday's code, so do not work around it.
- **Every PR must pass** `npm run typecheck`, `npm run lint`, `npm test` and the
  build. Run them locally first; CI runs the same four, then the three headless
  checks with `--no-pixels` (below).
- **A change to how the editor looks needs a before and an after.** Capture the
  *before* first — after the edit it is gone — same viewport for both, then add
  the pair to `docs/editor-changes.md` with a note on what to look at. The card
  is screenshotted constantly and the editor was not, so its changes used to
  ship on a description. `check:docs` gates the images.
- **Releases:** see the "Cutting a release" section in `CONTRIBUTING.md`. The
  bundle is attached to the GitHub release automatically by
  `.github/workflows/release-asset.yml` — that asset is what makes installs
  countable, and a release published without it silently stops the download
  counter.
- **Structural work is in `docs/ROADMAP.md`.** Anything a user would recognise —
  a bug, a feature — belongs in GitHub Issues instead.

Before ending a session, run `python check_docs.py` and update this file.

**The Claude skill for this repo is kept here, not only on claude.ai.** It is
`.claude/skills/ha-device-dashboard-dev/SKILL.md`, which Claude Code loads from the clone. Update
it in the same PR as the change it describes, and when you cut a release (its
description quotes the version; `check_docs.py` fails when that is stale).
claude.ai and Cowork read their own library and nothing pushes to it. After you
change the skill, run `python build_skill.py --out "E:\skills for update claude_ai"`
(Davíð's hand-off folder) and **tell him the file is ready to upload** under
Customize > Skills, then to ask a new chat for the version. Say it in the final
message of the session, not just in a commit. `check_docs.py` warns while the copy
claude.ai syncs back under `~/.claude/skills/synced/` differs from the repo.

## Commands

- `npm run build` — production bundle (also auto-deploys to `Z:\www\community\ha-device-dashboard\` on Windows when `Z:\configuration.yaml` exists; anywhere else the deploy is skipped and nothing is created).
- `npm run build:local` — the same bundles with no copy to `Z:` and no resource bump, for work that is not ready for the live dashboard.
- `npm run watch` — rebuild + auto-deploy on change.
- `npm run build:room` — the panel card (`src/room-panel.ts`) alone, into
  `.tmp-room/ddc-room-panel.js`, for a Home Assistant whose card does not have
  it yet. Not part of a release and not deployed; the card's own bundle
  carries the panel, and its define guard lets both load. The environment
  variable `ROOM_TAG`, a tag (`scripts/room-tag.mjs`: two or more lower-case
  words joined by `-`), builds it under another element and card type — set
  to `hdd-room-panel-next` it gives `custom:hdd-room-panel-next` in
  `.tmp-room/ddc-room-panel-next.js`, named so in the card picker — to try a
  new panel beside the one a display runs; unset, everything is as before
  (`test:card` checks both).
- `npm run build:room:local` — the same panel file, never copied anywhere
  (`HDD_NO_DEPLOY`), `ROOM_TAG` honoured. `check:designs -- on --room-next
  <file>` loads that file beside the card on one page and checks both draw.
- `npm run typecheck` — `tsc --noEmit`.
- `npm run lint` — ESLint over `src`.
- `npm run check:docs` — cross-check `docs/` against `src/` (vocabularies, per-profile
  defaults, first-run rows, guide freshness, whether `dist` carries the current
  BUILD_TAG, and that every image `docs/editor-changes.md` cites exists and every
  file in `docs/images/editor/` is cited; that README's Marketplace section gives
  the resource as `/hacsfiles/<repo>/<hacs.json filename>` and no
  `/local/community/` URL; and that the public docs (`.md`, and `docs/`'s `.html` / `.json`), the skill,
  `src/` and `scripts/` (not the fixtures) hold no device id or MAC — twelve hex
  characters alone, in a Shelly id, or as six pairs — off the invented list
  (`INVENTED_HEX`, the harvester's `aabbcc0000NN`, or one pair repeated), and no
  real host name, which the check knows only by its hash). It also guards the card bundle's
  format: no `import.meta`, a strict-mode IIFE (`!function(){"use strict";` …
  `}();`), parses as a module (`rollup/parseAst`) and compiles as a classic
  script (`vm.Script`), and run twice in a fresh `vm` context over inert stubs
  (`document`, `customElements`, `HTMLElement`, …) it throws nothing — a second
  run would throw on a top-level declaration — and adds no global but
  `CARD_GLOBALS` (`customCards` and Lit's `litPropertyMetadata`,
  `reactiveElementVersions`, `litHtmlVersions`, `litElementVersions`). Most of
  `docs/` is hand-synced, so run this before claiming docs are current.
- `npm run docs:guide` — regenerate `docs/GUIDE.md` from `src/help.ts`.
- `npm run test:builder` — smoke-test `docs/tools/config-builder.html`'s YAML output.
- `npm run test:palette` — test `src/palette.ts`, including WCAG floors on 300
  generated palettes.
- `npm run test:card` — the card's core logic against fixture `hass` objects:
  discovery + both merge passes, input-channel detection, relevance, layout
  utilities, migrateConfig, the cascades, the room filter and the view filter
  (`src/view-filter.ts` — gate order, the No Room trap, and that every pill
  ticked matches exactly what no filter matches), needs-attention grouping and
  muting. Compiles the pure modules to CJS in a temp dir (the project is
  `type: module`, so the emitted files need a `{"type":"commonjs"}` shim next
  to them).
- `npm run test:detection` — `getDeviceProfile` + `detectShellyGen` over
  `scripts/fixtures/detection-devices.json`: 200+ scrubbed registry rows harvested
  from a live instance across 30-odd integrations. Compares against
  `detection-expected.json`, which records what the code does *today* — a diff
  means detection changed, not that it broke. Re-bless with
  `npm run test:detection -- --bless`. Rows carrying a `why` were checked against
  real hardware; changing one is a regression until argued otherwise. The
  harness builds each `HADevice` by hand, so it sets `isShelly` through
  `isShellyDevice()` — the same predicate discovery uses. Until that was added
  every row went to `GenericProvider` and the Shelly path was never exercised.
- `npm run fixtures:harvest` — regenerate the fixtures from a running HA
  (`-- --rescrub` re-runs the rules over the committed file instead). Replaces
  every entity id with a synthetic one that keeps only the tokens detection
  reads — an id is mostly a name someone typed. Scrubs
  MACs, IPs and long hex ids, drops config URLs / identifiers / serial numbers,
  and names every row `<model> N` — no display name is kept, Shelly included,
  since detection never reads one. Read the output before committing it — it
  goes public.
- `npm test` — check:docs + the test scripts.
- `npm run bench:render` — the cost of actually DRAWING the card, measured in
  headless Chrome against a live HA (needs a token, like the other browser
  tooling). `bench` covers the logic and found it cheap; this covers the DOM,
  which is the real limit. Measured on a 276-device instance: first render
  306 ms, and a state push touching 10% of entities costs **16.4 ms — a whole
  frame**. That last number scales with *fleet size*, not with how much changed.
- `npm run bench:render` takes two env options for comparing builds without touching
  the dashboard: BUNDLE=\<file> serves that file in place of the card bundle (by
  request interception; for master use `git show master:dist/ha-device-dashboard.js
  > <file>`, never write it to `Z:`), and DESIGN=\<yaml|json> merges a `designs:`
  map into the bench config with `design:` set card-wide (DESIGN_ID picks one).
- `npm run check:designs` — headless Chrome against a *fake* `hass` (service calls
  go to a spy; nothing reaches HA, `Z:` or a dashboard). `off`: with no `designs`,
  the shadow-root `innerHTML` equals `master`'s bundle (read from git into memory,
  or `--reference <file>`) after the first render and after one state push — the
  fleet includes renamed multi-channel devices, so a channel-order change shows.
  `on`: one design on the same fleet — taps, sliders, colours, accessible names,
  translations, `designRects()` / `data-p`, and that an `inert` card makes no call
  and opens nothing on real and scripted taps, drags and keys; then the look —
  each toggle shape (click, Space, Enter, momentary input, Icelandic pill words)
  and each slider thickness (the track's height read from the input's user-agent
  shadow tree over CDP, a real drag); then the `tile` block — background, accent,
  radius, padding and min-height measured on the tile, none of it on a tile that
  falls back, span at 1180 / 560 / 360 px (the width pages define `ha-card` as a
  block, as HA does: an unknown element is inline and no container query can
  measure it), order and overflow, Favourites and a glance view unchanged, a
  400 px compact tile, and the offline dimming under a text-coloured background;
  then a canvas design on the fleet — the same grid and tile height on devices
  with and without a power reading, holes where a part does not draw, a Per channel box
  with 1, 2 and 4 equal repeats, an invalid canvas's error tile with no `url(` in
  any style, and at 150, 280 and 400 px tile widths square cells, a 12-wide part
  across the canvas, text at 60 % of its box (10 px floor), the icon, bar, switch
  and slider filling theirs, a switch's wrapper its own size, under 40 px at
  150 px; then a tap, a slider drag, the detail sheet, a tap beside the switch in
  a 12-wide box opening the sheet and one on it toggling, a canvas listed out of
  order tabbed in reading order (paths unchanged) with the focus ring drawn
  inside, `designRects` giving exactly the design's paths, and an inert card, on
  canvas tiles; then an `own_only` design at the card rung drawing on its owner
  (the H&T) alone, every other tile byte for byte the tile of the same fleet with
  no design, the same design without the key drawing everywhere, with
  `own_only: false` drawing on a relay too, on a fleet with one of the H&T's
  named sensors hidden in the registry still drawing on the H&T alone, and a
  tied design before a role design falling through to it; then, on a second
  fleet with a PC, a 16-row sensors block saved earlier on a canvas still fully
  inside its box and tile at 340 px, and 16 sensors placed as parts (a Label
  8 × 1 and a value 4 × 1 a row, the first caption too long for its cells): at
  340 and 280 px each part inside its own box, every box inside the tile, none
  overlapping, the long caption cut with an ellipsis short of its value; at
  150 px the boxes inside the tile and apart, each part across its box, what
  shows (each part cut to its box) not overlapping, and as a NOTE the cell, the
  text size and how much of a caption and a value the box clips; then free tiles
  (a fleet adding a weather station the card does not discover and a helper on
  no device): `special_tiles` after Favourites and before the rooms, its header
  the title alone, a missing id and a device design drawing nothing, a repeated
  id twice (`special:0`, `special:3`), a free canvas tile at span 2, an invalid
  free design's error tile naming no device, no device tile drawing a free design
  the card and the 1PM name, `designRects()` naming `special:<index>`, a switch
  tap calling once (rows and canvas), a tap on text doing nothing, a push of the
  undiscovered reading redrawing it and a second within 2 s waiting, an inert
  card calling nothing, Sérflísar in Icelandic and `special_tiles_title`, views
  (`show_special`, a glance view, a view that filters every device out) and a
  card with no devices; then house info on a free tile (`/fake-info.json`: the
  free fleet with two people and a version): lights on, a list of switches cut
  with "+1", a room's devices with a unit, offline, power, people at home, the
  version and an empty list's None, the alert tones and their amber and teal, an
  unknown item's error tile, no minute timer without a clock, a light turned off
  redrawn with its tone, a person coming home redrawn and a second change
  waiting out the 2 s window, Ekkert in Icelandic, and a clock and a date redrawn
  by the minute tick with the page's clock moved (`__clockShift`) to just before
  the minute turns, the timer gone with the card; then a free tile's buttons,
  stepper and warm–cool slider on entities on no device (`/fake-act.json`):
  a tap one `homeassistant.turn_off` shown at once and back after 4 s, a scene
  `scene.turn_on`, a pending value dropped when the state comes back, a 32 px
  slide calling nothing, a 400 ms hold and a drag sending `brightness_pct` a
  few times ending at the drag's value, Enter and Space, arrows dimming by 10,
  the stepper by click and arrows, kelvin by arrows and by a drag (multiples of
  50, the last the slider's), a kelvin asked for kept over an unrelated push,
  a 2202–6535 K light stepping 3050 and reaching 6535 and 2202, ten ArrowUp
  repeats sending at most three calls ending at 100, the held look and pending
  gone when the card turns inert mid-press, a press when the card is taken off
  the page and put back leaving no held look and the next tap working, a
  switch of a `confirm_off` device asking first (one `turn_off` on the prompt's
  button, `turn_on` with no prompt), an inert card calling nothing from real or
  scripted presses, and by touch (CDP touch events) a quick swipe scrolling the
  page with no call and a hold-then-drag dimming with the page still; then the
  panel card (`custom:hdd-room-panel`) from the same bundle, on a page the wall
  display's size (dpr 2) with the card at its top (fleet `/fake-panel.json`,
  invented Stofa entities, no registry): `getConfigElement()` giving
  `hdd-room-panel-editor`, whose Convert (one `config-changed`: `type`,
  `design`, `fill`) gives a config drawing the same markup, parts and text as
  #89's at 464 × 404 and 464 × 348; #89's config at 464 × 404 and
  464 × 348 — the box the window's height, every part inside it, nothing
  scrolling and no text cut (wider than its box or outside its cell), #89's
  order by position, the title, 21.4 °C, 45 % and 1213 W (12.5 W and 1.2 kW) —;
  a tap on a light (`homeassistant.turn_on`, shown at once), a hold-and-drag
  dimming (`light.turn_on` `brightness_pct`), a scene (`scene.turn_on`), the
  warm–cool strip by an arrow (`color_temp_kelvin` 3050), a heating switch
  (`homeassistant.turn_off`) and a thermostat's + then − (21.5, then 21); a push
  of an entity it does not show drawing nothing (the card's `render` counted)
  and one it shows drawing once; inert dropping what a press asked for and
  calling nothing; `height: 300` and a window turned from 404 to 348 px high;
  1, 2, 4, 6 and 8 lights, scenes and warm–cool, heating as a switch and a
  thermostat, readings present and absent, kW power, an unavailable light and
  one that does not exist (grey, disabled, Offline), each at both heights;
  Icelandic words; the error tiles (no design, not a panel, an invalid panel)
  and `setConfig` throwing only for a config that is not an object; and a YAML
  panel design with a fill — its 10 rows sharing the box inside its 4 px
  padding at both heights, 1 / 4 / 7 lights in 1 / 2 / 4 columns, an empty
  list's box, an unfilled blank's hole, the heat colours and a wide cell's
  button laid along it; then pages (fleet `/fake-pages.json`: the panel fleet
  and an invented Eldhús with an RGBW light in an effect, an RGBWW one, four
  scripts and fans in thirds): the More box measured (square, at least 36 px,
  at most 34 % of the tile's shorter side, in its top inline-end corner; 37 px
  on a 108 × 110 tile), a tap and Enter on it turning the page with no call,
  `designRects` naming the page's paths, Back, the idle return (timeouts of a
  minute or more kept and run by hand, a press re-arming the one timer), a new
  config and a reconnect returning to the main page, the tile beside the box
  toggling once and a hold-and-drag over the box dimming, the effect, hue
  (`hs_color` [31, 100]) and white (`rgbw_color`, colour kept) strips; named
  sliders (each caption's text for every `of`, inside its box and over the
  slider, at the start corner or, with the thumb in the first third, the end,
  aria-hidden, no pointer events; a named brightness slider dragged and then two
  state pushes, its caption and the hue slider redrawn and nothing thrown, on the
  panel and on a free tile; a press on the caption dragging the
  saturation, its hue kept; saturation by key keeping the hue; the hue keeping
  a saturation of 40 and sending 100 from 0; a brightness slider dragged past
  its bottom sending 1, with `min: 0` 0; a dimming button dragged past its
  start sending 1, never a turn_off), the same on a free tile, a script
  (`script.turn_on`) and two buttons on one script with `data` (`script.turn_on`
  with the data as `variables`, `hours` 1 then 4), the speed strip in 33.33 %
  steps (66, 33, 0 and the fan off), a cycle button on a fan of three speeds
  (four presses: 33, 66, 100, `fan.turn_off`, the words Low / Mid / High / Off;
  Enter), an
  unrelated push and one for an entity only the hidden page names drawing
  nothing (a page not shown is not watched) and the page then drawn as things
  are, inert turning no page and calling nothing, the `page` property (an inert
  card holding the page asked for over a new config and a reconnect with no idle
  return, a card no longer inert a display again, each turn an `hdd-panel-page`), #89's config with `pages:`
  and a light's `more:` (one naming no page dropped) and invalid pages' error
  line; then on the main card a free tile's script button with `data`
  (`script.turn_on` with the data as `variables`) and two cycling fans on no
  device (three speeds: 33, then 66, Low / Mid; none: `fan.turn_on`, On), and
  an inert card calling nothing; then acting (also alone with `--acting-only`;
  the fake `hass` refuses every call while `window.__refuseService` is set): by
  CDP touch a tap on a More box and on Back turning the page and pressing
  nothing the new page has under the finger, a deliberate tap after it pressing
  once; a stepper's + held 900 ms by touch and tapped quickly, each one step;
  the speed and warm–cool strips sending the same value again after the entity
  moved; on the main card a cycle step to off, a toggle, a brightness slider and
  a speed strip let go at 0 and a button turning off each asking first on a
  device only the registry names with `confirm_off` (Cancel putting it back,
  nothing pending; a speed drag through 0 sending no 0), the white after a
  colour not answered yet keeping that colour, a refused call showing the state
  again at once, a value asked while off the page expiring once back, and a
  touch tap that opens the prompt leaving it open; on the panel card the same
  white, a toggle filled with a scene drawing nothing and calling nothing, a
  refused tap, a value asked off the page, a held button's look lasting while
  the finger rests 5 s, an old config's thermostat and unit-less humidity
  (19.5°, 45%), the box measured again when its parent's padding changes, and
  an invalid panel's error naming no path. `--panel-shot <name{v}.png>` saves #89's config at
  464 × 404 (`{v}` `-464x404`) and 464 × 348 (`-464x348`); `--pages-shot
  <dir>` the pages panel's main page and fan page as `pages-main.png` and
  `pages-more.png` there.
  Not in `npm test`. Run it after touching `_tileShell`,
  `channels.ts` or anything a design draws. `--no-pixels` compares the baseline's
  markup (and which parts there are) but not the part sizes, which depend on the
  machine's fonts, and says so on that line. CI runs `-- off --no-pixels
  --reference <file>` (on a pull request the file from `git show
  FETCH_HEAD:dist/…` after fetching `master`, on a push to `master` from
  `HEAD~1`, the checkout two commits deep, so a push is not compared with
  itself; written to the runner's temp dir) and `-- on --no-pixels --room-next
  .tmp-room/ddc-room-panel-next.js` after `npm run build:room:local` with
  `ROOM_TAG` set to `hdd-room-panel-next`, with `CHROME` set to the runner's `google-chrome`. The
  panel's "same calls as #89" check reads #89's bundle from
  `scripts/fixtures/room-panel-first.js` (55e9927's card bundle, one example
  entity id in its help text replaced: it named a real computer; committed
  `-text`, about 1 MB), else `git show 55e9927:…`; with `CI` set, that bundle or
  the `--room-next` file missing is a FAIL, not a NOTE. `--acting-only` runs the
  acting section alone, its touch checks at full speed and with the CPU slowed
  six times (`Emulation.setCPUThrottlingRate`). `--pages-shot` also saves
  `panel-named-sliders.png`.
- `npm run check:designer` — the tile designer end to end in headless Chrome,
  same rules as `check:designs` (fake `hass`, service spy, invented Icelandic
  names, nothing reaches HA or `Z:`). Mounts the editor, opens the designer by
  its button, and walks the flows: missing / stale designer, lists, New design,
  drag and drop, undo / redo, keyboard (Alt+Right into the line before, Alt+Left
  out again, one undo each), settings, pins, Save / Publish / Use on
  (No room included), the preview and Live controls (zero service calls while
  off), both notices hushed, a phone (412×915, touch input: Row and two values
  on a Simple design, a touch drag into a fresh Row, the outline's four move
  buttons — 40 px each, out of a Row that then goes, up, down, in), the phone
  layout (a two-line top bar, the sticky tile, each tab showing only its panel,
  the handle over the tab strip — tapped, dragged 10 / 30 px down and 30 px up
  by touch and by mouse (a right-button drag doing nothing), Enter and Space,
  focus from Settings, focus reached by Shift+Tab not under the tile, the
  collapsed strip clear of the bottom reserve, Live controls going off
  with the preview card inert again and a scripted toggle calling nothing, a
  tile tap staying collapsed, none at 1280 px, open again after 412 → 1280 →
  412 —,
  nothing wider than the screen, the Parts hint, a touch swipe on a part scrolling
  Parts and adding nothing, a quick touch drag adding nothing, a held part (its
  held look) dragged from scrolled Parts onto the sticky tile with the page not
  scrolling, a 12 px sideways slide on a part adding nothing, a 500 ms hold whose
  timer is held back (`setTimeout` patched for 350 ms) still dragging a part onto
  the tile, a tile tap opening Settings, focus never under the tile, the last
  setting 56 px clear of the bottom, a keyboard-opening resize scrolling the
  focused field back, tabs by arrow keys with Alt+Arrow still moving the part,
  Live controls off on leaving Preview), a dimmer design's
  Brightness slider (starter line, tap and drag, widths in a row and a column,
  settings, zero calls from drags on the inert tiles, a brightness call with Live
  controls on), a bar, an icon, a Label and a Space by tap and by drag (real
  sizes — `ha-icon` gets a stand-in sized by `--mdc-icon-size`, since the page has
  none —, the Label's text, the missing-reading line on a relay), Grid, Per channel
  (a fixed channel, a block into a block refused in the designer's words),
  Direction, at 412×915 Open asking which copy (both answers fit, the dashboard's
  version unsaved until Save, and a forced close over it: untouched saves
  nothing, edited adds "<name> (unsaved copy)", after a Save the private copy),
  Discard and then the editor going away saving nothing (a private copy, the
  dashboard's version over one, a never-saved design), the dialog closed by
  the browser rather than the designer saving the unsaved work (a typed,
  uncommitted name typed just before the close included; it presses Escape twice
  first, which the designer cancels at keydown, then closes the dialog from the
  page), a private design sharing its id with a different dashboard design
  showing Private, publishing beside it, and the dashboard's design then opened
  and saved as a copy of its own, the private one byte for byte; the prompt's
  Save pressed twice and a forced close during a first save, each storing the
  design once (`window.__hold` holds writes open); `close()` on a closed
  designer storing nothing; a
  new design whose name another tab saved meanwhile saved beside it, a Save of
  the dashboard's version opened unread (readable again over a differing copy,
  and still unread) saved as a new design,
  "after <name>" beside a Use on tick, a delete the account refuses
  (`window.__refuseSet`: the alert, the row kept) and one this browser cannot
  finish ("Could not delete it. Try again."), a long design name's "after" note
  cut with an ellipsis inside a 412 px panel, a Per channel block added later
  moving the workbench to the 2-channel relay (a user's pick kept), 1280 → 600 →
  1280 px in place (the same workbench and preview elements, the selection, the
  device, a typed name, Live controls off while hidden), removing a part without
  a keyboard (the outline's Remove by touch, Settings' Remove part — the Outline
  tab then shown, focus on the parent's row — and Backspace / Delete on a colour
  swatch removing nothing), a greyed move button pressed (its reason said, the
  design unchanged), the polite announcements ("Room added to Row", "Moved out
  of Row", "Room removed"), Undo and Redo pressed by Enter until each disables
  itself and Publish by Enter (the deep `document.activeElement` still inside the
  designer each time, on Redo, Undo and Unpublish), the first publish opening
  Use on and its toast (and Update published copy, twice, not), Use on pressed
  while unpublished (mouse, Enter, and a touch at 412 px: the sentence and a
  Publish button, which publishes as the bar's does), the design list at
  412, 360 and 320 px (no row wider than its list, both buttons on screen, no
  raw id, the short chips), 40 px outline rows, crumbs and Use on rows on the
  phone, Publish first and on screen in the phone bar with its fade, a 24 px
  Unpin, the wide tile's caption naming the device that is wide, a 915×412 page
  taking the phone layout, 1280×800 shrunk to 1280×420 with the name field
  focused staying wide (focus kept), and the
  1280×800, 900 and 720 px layouts (their key rectangles pinned in `DESKTOP_RECTS`,
  recorded before the phone layout; the settings' height, and what it pushes at
  900 and 720 px, re-recorded when nothing selected became the Tile settings).
  `--list-shot <png>` saves the design list on a phone.
  Prints PASS / FAIL per check and exits non-zero on
  a failure. `--shot <png> [--dpr 2]` saves a screenshot, `--phone-shot <png>`
  the phone's Parts tab (and `<png>-outline/-settings/-preview.png` beside it),
  `--slider-shot <png>` the phone with the dimmer design, `--look-shot <png>` a
  value's settings at 1280×800 and on the phone (`<png>-phone.png`). The look
  section picks Accent, a custom hex, a half-typed hex (refused, reason shown,
  nothing written), 25 native-picker `input` events and one `change` (one undo
  step), Theme default, Weight Bold (700), Show icon and a Row's Background, all
  by keyboard, and on the phone checks the swatch row wraps within 412 px. The
  tile section (`--tile-shot <name{v}.png>`: nothing selected and a toggle
  selected, desktop and phone, and `-wide` at Width 2) clears the selection by the breadcrumb's *Tile*
  pressed with Enter (focus stays on that crumb, the breadcrumb then reads *Tile*),
  sets each Tile setting and measures it on the workbench tile and every preview
  tile (the background on the tile's `::after`), a Background picker's draft,
  a clamped radius (and 50 typed over 32: the field reads 32, no undo step), the
  width note for 4 on 3 columns, Width 2 (the workbench
  tile's width unchanged with its plain line, not amber, the preview's draft tile
  about twice the others, no sideways scroll, the preview's plain caption above the card; gone
  at 1, within the screen on the phone) and back to 1, Shape (Round button square,
  Pill with its word, Switch removing the key), undo back through all 13 steps,
  a Round button on the preview with Live controls off (no call) and on (one),
  and a slider's Thickness (12 / 18 / 24 px). A section opens invalid designs
  whose tile background and a part's colour are `url(/probe-…)` — request
  interception on the test page (CDP `Fetch`, same-origin paths only, a control
  request first) must see no request for either, no inline style in the designer
  may hold `url(`, and the hex field shows the text with the reason; and a root
  background from YAML is offered and cleared. Every section runs with the
  layout view remembered off but the last, which runs it on: a design with a Row,
  a Grid and a Per channel block made once with the view off (the outline picks
  the place) and once on (slots do), with Save, Update published copy and a
  forced close storing the same JSON; the switch on with nothing remembered, the
  labels and slots, a slot by click and by Tab + Enter, Escape, two taps filling
  the Row, Per channel refused in a Per channel slot, a slot let go by an undo
  and by a selection, a picker's draft keeping the spacing and committing one
  step, a drag dimming the block and dropping on the Grid's slot (the amber
  marker drawn above that slot), the marks during a drag with the switch off, the choice kept across a reopen, a fresh Row
  filled through its slot, a slot let go by an undo that brings another Row
  back at its path, on a phone 24 px slots within the screen, none over
  another, the drawing copy padded by 4 px, and a nested design (Row > Column >
  Row of two values) whose slots cover no value by more than 2 px. `--layout-shot <name{v}.png>` saves a new
  relay design with the view on at 1280×800 (`{v}` '') and on a phone
  (`-phone`). A phone page drops the
  test page's 460 px body width, or the mobile viewport would be 492 px wide.
  The canvas section, last, makes a design from New design's Canvas start and
  checks the cell dots, no Show layout and no Space, a tap placing at the first
  free place, a drag onto a cell, a drop on a part refused (red marker, the
  reason, no edit), a move by drag as one undo step, a drag ending where it began
  making none, a move past the right edge ending flush with it, the outline in
  reading order, the four move buttons (a blocked one saying why), Column and Row
  (a refused value set back, undo and redo), a part dropped into a Row and into a
  Per channel block on the canvas, a slider let go over column 9 landing at
  column 1 and a Name over column 11 at column 5, a part dragged out of a Row
  onto free cells, Alt+Left out of a Row, Delete, Save and reopen giving the same
  JSON, the missing-reading line (the same as a column design's), a column design
  opened after canvas ones keeping Show layout and its remembered choice, a
  channel-bound value dragged into a Per channel block losing `channel` and `at`,
  and on a phone (touch) a held drag from Parts onto the tile, a finger moving the
  selected part, and a finger on a part that is not selected dragging that part
  (as on any design), not the selected one. Then a new part fitted to the free
  space, on a bar across row 1 over a 4 × 4 icon: a Label tapped in at column 5,
  row 2 (never under the icon), a Brightness bar (12 × 2) tapped in 8 × 2 beside
  the icon and said "Brightness bar added at column 5, row 2, 8 wide.", one
  dragged from Parts over column 7, row 3 showing an amber 8 × 2 marker and
  landing in it, that bar moved onto the icon keeping its size (red, refused), a
  new bar over the icon itself red, and on a phone the touch tap landing where
  the mouse's did. The canvas resize sections after it
  check the four corner handles (their press areas as `handleHitBox` gives them,
  12 px drawn on the corner; 28 px on a phone), with the starter's name selected
  a press on the switch's centre selecting the switch, each corner by mouse with
  the opposite corner kept (nw, ne and sw also moving the top left cell), a live
  outline, the right edge and the 1 × 1 floor, a corner dragged over the slider
  and back (the outline at the last size that fits, the reason said, no edit, no
  undo step), Escape, Ctrl+Z and a selection change mid-resize committing nothing
  (and a resize then working), arrows and Shift+arrows from the tile and from the
  outline row (focus kept there; Shift+Right at column 12 and Shift+Down on row 48
  refused), arrows on a move button, in a text field and on the device picker
  changing nothing, Width and Height (clamped, refused ones set back, empty ones
  changing nothing), a 1 × 1 part moved from its centre and sized from 2 px inside
  its corner, Save giving the same JSON, Preview's note under its 150 px tile
  coming and going (a switch, wider, higher, then a Row holding one) and the
  switch drawn there measured against it, that tile staying inert with Live
  controls on (a scripted press, no call), no handles inside a Row, none of it on
  a column design, and on a phone every corner by a finger, a cancelled touch and
  a second finger on the tile mid-resize, a 1 × 1 part by touch, and arrows on the
  tab strip still changing tabs. `--canvas-shot <name{v}.png>` saves New design with Canvas
  chosen (`-new`) and a canvas design at 1280×800 (`''`) and on a phone
  (`-phone`); `--resize-shot <name{v}.png>` that design with its switch selected
  at 1280×800 (`''`) and on a phone (`-phone`), and the phone's Preview tab
  (`-preview`). `--canvas-only` runs the canvas sections alone. The last section, a device's own sensors, adds a universal-mode
  PC (Borðtölva: eleven sensors and a binary_sensor, one unavailable, two
  diagnostic) and a server with 45 readings, and checks Parts' "This device's
  sensors" (primary before diagnostic, by name; two with one name told apart by
  what differs in their object ids, "Hiti (a)"; a long name with no friendly name wrapping at 1280 and 412 px;
  none on a device whose readings all have parts; a 2-channel relay's per-channel
  power and energy not listed), a tap and a drag adding `{ type: 'value', entity }` with the
  announcement and outline row named by the reading ("CPU load value added to
  Row"), the tied note, Reads swapping the entity (one undo step), the note on
  another device naming the owner, Preview showing the owner only, an
  unavailable reading, the names, owners, Parts items and tile notes kept as the
  same objects over a push, a render and a drag's moves, 45 sensors scrolling, a
  canvas add at 4 × 1, Use on's sentence with the owner listed first, Preview's
  pins aria-disabled with the reason, designs reading two devices, a sensor no
  device holds, the PC's sensor on a relay design and a relay's own switch (each
  line, Preview's devices and caption, the workbench's device), a bar's Reads
  without non-numeric readings and a role-bound own reading by name, a sensor in
  a Per channel block on a 2-channel relay (Settings' line, the reading drawn
  twice), a touch add, 40 px sensor parts and the list within 412 px on a phone,
  and zero service calls. With `pc` 2 the fleet also has a laptop (Fartölva)
  with seven network adapters of one name whose ids end in a 32-character hash:
  Parts names them by the hash's last six, each button at most two lines at
  1280 px with the entity id in its title, the outline rows of two twins show
  different text (a row cut before its bracketed part), the breadcrumb stays in
  the workbench's width, the Settings heading in its panel, and Reads' options
  carry the ids as titles. A twin's split outline row and its crumb, read from
  the accessibility tree (CDP `Accessibility.getPartialAXTree`): the name their
  text once, no doubled space, no description, no entity id; the id still on
  hover; on a phone a split row 40 px with its text centred as a plain row's.
  Then "Add several…": present with two or more
  sensors and absent with one, opened by Enter with focus on its first box,
  Add aria-disabled with its reason, three ticked by Tab and Space and added by
  Enter as exactly one Column of three Rows (Label with the name, value with the
  entity), drawn by the card, the block selected, said, the tied note, one undo
  step, one Ctrl+Z removing it all; Cancel and Escape adding nothing with the
  designer open, no leave prompt and no Escape at the page; Select all, Clear and
  Add on the 45-sensor device; the node-cap sentence on the design that leaves;
  Save and reopen the same JSON; on a canvas six parts under the starter (per
  sensor a Label 8 × 1 at column 1 and its value 4 × 1 at column 9, a row each),
  the first caption selected, said, the outline in reading order, the tied note
  and `own_only`, one Ctrl+Z removing all six; 45 more refused with how many fit
  (the free rows), that many added down to row 48, and one more `FULL`; then
  into a selected Row, a fresh
  Row (its placeholder replaced), a chosen layout slot (over the selection; the
  slot moving on) and a Per channel block on the 2-channel relay given a second
  reading (Settings' every-channel line, two repeats drawn); a refusal said
  twice; the dialog closing on a new design object and on the list dropping to
  one (focus on the sensor part left); on a canvas at a 280 px tile every
  caption and value inside its own box and the tile, none overlapping, and a
  Column on the canvas selected taking the block of rows in place of its
  placeholder; on a phone
  with insets 59 / 34 and on its side 47 / 47 / 21 the dialog 8 px clear of
  each; on a phone the button and rows 40 px, the dialog within
  412 px, two tapped and added; a dashboard design saved before `own_only`
  opening as it was (no key, not unsaved), Save writing the key with no undo
  step, Update published copy sending it, Use on's line under the tied sentence
  once published, the workbench still drawing the draft on another device, a
  second device's sensor leaving the key as it was (the tied line naming the
  checkbox) and one Undo; then the Tile settings' "Only on Borðtölva" (ticked,
  its note read with it, Preview on the PC alone), unticked by Space (`false`,
  focus kept, the tied line and Preview's caption, Preview not narrowed, pins
  live), Undo and Redo, `false` kept over adding another PC sensor and the
  server's, Save, Update published copy and Use on with `false`, and a reopen;
  and a refused Save of the untouched design leaving it as it was (no key, not
  unsaved, Undo off). Then "Add with name": on "Add several…"'s line (wrapping
  under it in Parts' column), ticked with nothing remembered (every other
  section mounts with it remembered off), alone with one sensor, unticked and
  ticked by Space, reached by Tab; ticked, a tap adding exactly the row (JSON
  compared; the row selected, "CPU load added to the tile", `own_only` and the
  tied line in the same step, one Ctrl+Z removing it), a drag onto the first line
  ("Memory use added to Row"), a chosen slot, "Add several…" unchanged; kept
  across a close and reopen and 1280 → 600 → 1280; unticked, a tap adding the
  value alone; into a Per channel block on the relay (two repeats drawn); on a
  canvas a tap putting the caption 8 × 1 and the reading 4 × 1 on the first free
  full-width row (the caption selected), a drag on the row under the pointer
  with a 12 × 1 marker, refused (red, the reason, no edit) on a row where the
  caption's or only the reading's cells are taken, and into a Row on the canvas
  the row; on a phone the box 40 px within 412 px on the button's line, a touch
  tap adding the row; zero service calls. Every mount but `layout: 'keep'`
  removes the box's remembered choice. `--useon-shot <name{v}.png>` saves Use on for that design at
  1280×800 before (`''`) and after (`-own`) the key is published;
  `--own-shot <name{v}.png>` the Tile settings of the untouched design (`''`)
  and with the box unticked (`-off`).
  `--sensor-rows-shot <name{v}.png>` saves Parts
  at 1280×800 (`''`) and on a phone (`-phone`), and when the designer has the
  button the dialog (`-dialog`, `-dialog-phone`) and the workbench after Add
  (`-added`), and the workbench after adding three to a new Canvas design at
  1280×800 (`-canvas`) and on a phone, Outline tab (`-canvas-phone`); when it has "Add with name", the workbench after CPU load is tapped with it ticked (`-named`). `--sensors-shot <name{v}.png>` saves it at
  1280×800 (`''`), the phone's Parts (`-phone`) and Settings
  (`-phone-settings`); `--twins-shot <png>` the laptop's twins at 1280×800, two
  added and the first selected; `--sensors-only` runs that section alone, and
  `--designer <file>` serves that file in place of the built designer bundle.
  The free tiles' section, after it: New design's Free tile (its line, chosen by
  Tab and an arrow, Rows or Canvas by an arrow, created by Enter), the workbench
  on a free tile (the line in place of the picker, Show layout kept, Parts' Row,
  Column, Grid, Space, Text and Label and Add from a device after them, no sensors, no
  line under the tile, the card drawing exactly one tile, `special:0`, with no
  notice and no "No devices found." — also with no device discovered), Text and
  Label by tap and by drag, a slot, a move button, Direction, Remove part, a Tile
  setting, a colour picker's draft and its change, three undos and redos, each
  leaving the design free, valid and without a key only a device design has; a
  Text's Shows (Own text alone); unpublished, Publish a plain button and Show on
  dashboard aria-disabled with its reason, its panel's Publish, Escape; Save, the
  list's Free tile chip, reopen, and a forced close with an unsaved edit keeping
  it; Preview's two free tiles (the 150 px one measured) and captions; a device
  design opened after a free canvas and after a free rows design whose Show
  layout was turned on (its picker, device, parts and tied note as the first
  time, Show layout as remembered, its own tile), and a picked device kept across
  a free design handed to the same workbench; a free design's value listing its
  device's readings in Reads (one edit, one undo); an invalid free design (listed Free tile, the part named,
  its error tile as `special:0`, fixed by Remove part) and a hand-written Text
  showing the device name (Shows says so, `freeTextNote`, Own text fixes it); a
  free canvas's tap and drag (a Row tapped in fitted 4 × 4 beside the parts,
  said "Row added at column 9, row 2, 4 wide."); on a phone a start, a tap add and the tabs; zero
  service calls. Then placing one: Show on dashboard's panel by keyboard (Enter,
  its Publish, the first-publish toast, focus on the box, Space to tick and
  untick, Tab to Done), the editor's `special_tiles` after each tick, no rung
  ever naming a free design, the views note, Update published copy, Unpublish
  from the bar and from "On this dashboard" (each entry naming it gone in the
  same edit, an emptied `special_tiles` removed), the lists' "In Special tiles" /
  "Not shown", a publish under a new id placed and unplaced under that id, an id
  listed twice ticked and both removed by one untick, a view with `show_special:
  true` (no note), device → free → device designs each with only its own panel,
  Live controls on a free tile's switch (off: no call from real or scripted
  presses on either tile; on: exactly one, the 150 px tile never live), a free
  canvas's advice under its 150 px tile, and on a phone the panel under the bar,
  40 px rows and the Preview tab. Then Add from a device, on a fleet (`fakeFleet`'s
  `extra` 'free') with a weather station of no Shelly make, a phone of a
  deny-listed integration, a device with only a button, an event, a number and an
  unavailable sensor, a name with markup, quotes and an emoji, and entities on no
  device: the heading and the search, every device listed by name with its room
  and Not on a device last (the card itself, on the same `hass`, drawing none of
  them), "veð" typed narrowing as typed, Down to the device, Enter choosing it and
  focus on "← All devices", Readings and Switches (nothing without a state,
  disabled, unknown, a button or a number), Include device name unavailable with
  its reason until Add with name (Space on it changing nothing and saying why),
  remembered once ticked, Enter on a reading adding its Text-captioned row, the
  reading live on the workbench and Preview tiles after a push, the device list
  and parts the same objects over a push, a switch's row pressed on the
  workbench (inert) and on Preview with Live controls off (no call) and on
  (exactly one, `switch.turn_on` for its entity), Settings' Reads on the value
  (its device's readings) and the switch (its switches), back with focus on the
  device and the search kept, Up to the search, "No device matches.", Not on a
  device found by an entity's name and its caption without a device name,
  "Nothing on this device can be added to a tile.", the odd name as text in Parts,
  the design and the tile, Add several… listing readings only and adding Text
  rows, a drag without the name, the device and search kept over 1280 → 600 →
  1280 px and reset for another design; a layout slot; a free canvas (a pair at
  8 × 1 and 4 × 1, a switch's at 3 × 2); universal mode listing the deny-listed
  phone; 300 devices and one with 60 readings (`extra` 'big') at 1280 and 412 px
  (the list scrolling inside Parts, no sideways scroll, 40 px rows on the phone,
  "taeki 29" narrowing as typed to 13, pushes rebuilding nothing); and on a phone
  by touch, 40 px rows, the back button, both boxes and the parts. Then House
  info: none on a device design; on a free one its heading after Show and before
  Add from a device, House and System, every item by name, and its Add with name
  box; a tap adding `{ type: 'value', info: 'lights_on' }` (said "Lights on value
  added to the tile"), the workbench tile reading the fake fleet's 2 lights (not
  0) and 1, then 2 again, over state pushes, still one tile (`special:0`, no
  notice, no tabs, no "No devices found."); Devices offline with `alert: true`,
  amber; with the box ticked People home's Text-captioned row (the box's choice
  remembered); a drag; a Row's slot; Settings — Shows grouped House / System,
  Room over the fleet's rooms (Stofa narrowing to 1, No room 0, Whole house
  removing `area`; heading, crumb and outline "Lights on in Stofa value"), As
  List drawing names, Names shown (1, and 40 clamped to 10 shown back), As
  Number, Highlight adding and removing the amber class, Shows dropping `area`,
  Clock with no Room, As or Highlight — each one undo step; Preview drawing the
  same numbers; Save and reopen the same JSON; a Label with `info` from YAML
  getting the same settings; a free canvas (a tap at 4 × 1, the pair 8 × 1 and
  4 × 1 with the name); on a phone 40 px parts and box within 412 px and a touch
  add; zero service calls. Then buttons, sliders and a stepper (`extra`
  'controls': the free fleet and an RGBW light with effects and a warm–cool one
  on Stofa ljós, a fan of three speeds with `confirm_off`, a thermostat, and a
  scene and a script on no device): a rows tile of one of each measured at 340,
  280 and 150 px (every part inside the tile, none over another, no sideways
  scroll; each button at least 24 px, at 150 px too; each stepper's −,
  setpoint and + measured themselves, inside it and apart; a Row's button names
  on two lines at most), steppers in Columns aligned start, centre and end (the
  Column's width) and in a Row beside a long Text, and at 150 px a long button
  name in a Row on two lines; the light's Switches,
  Buttons and Sliders (one per thing each light sets), the fan's and the
  thermostat's lists, Not on a device's scene and script; each added by Enter
  with its JSON, said and named ("Loftljós button added to the tile", "Loftljós
  brightness slider"), a slider named with Add with name and Include device
  name, a drag, a Row selected, a layout slot, a free canvas (a button 4 × 3,
  a slider fitted 8 × 3 beside it, a stepper 12 × 4, no advice; the stepper made 3 high "Herbergi ofn stepper is N px
  high", N its − and + as Preview draws them); Settings (a Name typed while six
  state pushes arrive kept with focus, Settings drawing nothing for them, Enter
  one edit; a Name past 60 refused and set back, `maxlength` 60; the button's
  Reads, Name, Icon, Dim on hold, Look, Effect — an effect on a dimming button
  taken with Dim on hold off and said, Dim on hold ticked clearing the effect
  and said, one undo step each —, Reads to a light without the effect dropping
  it; Cycle speeds on the fan; Sets and Min on the slider (Min typed during
  pushes), Min dropped off brightness, Reads to a fan with Min set taking `of:
  speed` and dropping Min in one edit, a refused Reads set back; the stepper's
  Reads); no call from the
  workbench or from Preview with Live controls off, and with it on the effect,
  `scene.turn_on`, `climate.set_temperature` 21.5, `fan.set_percentage` by
  arrow and by the cycling button (stepping on from the pending 66),
  `color_temp_kelvin` 3050 and `hs_color`, and `confirm_off` asking before the
  fan's button turns it off, its Turn off the one call; Save and reopen the
  same JSON; on a phone 40 px parts within 412 px and a touch add.
  `--controls-only` runs that part alone, `--controls-shot <name{v}.png>` its
  pictures (`-rows-340` / `-280` / `-150`, `-list`, `''`, `-settings`,
  `-phone`).
  `--free-only` runs it alone; `--free-shot <name{v}.png>` saves the list
  (`-list`), New design with Free tile chosen (`-new`), a new free tile with a
  Label at 1280×800 (`''`, `-canvas`) and on a phone (`-phone`), a published
  free tile with Show on dashboard open (`-place`) and its Preview (`-preview`),
  and Add from a device: the device list (`-from-list`), a chosen device with both
  boxes ticked (`-from-device`), a finished mixed tile (`-from-tile`) and the
  chosen device on a phone (`-from-phone`), and House info: Parts at 1280×800
  (`-info`), a tile of several items with one selected (`-info-settings`) and
  Parts on a phone (`-info-phone`), and the controls' pictures above with
  `-controls` before each (`-controls`, `-controls-settings`,
  `-controls-phone`, …).
  The last section, work that must not be lost or written over: a dashboard
  design under `constructor` opened, saved and published under usable ids (and
  a forced close with the account unread keeping the edit), Update published copy
  and Unpublish over another card's design under the same id (the bar's and the
  list's words, the prompt, focus on Cancel, Escape, Publish as a new design
  leaving that design byte for byte, Replace it, a copy with no signature asked
  once), an invalid design with two errors repaired by Remove part (the line's
  count, not published while invalid), Ctrl+Z mid-drag moving nothing, Use on's
  focus on a ticked device in its search, ← Designs waiting for a held Publish, a
  designer load that failed once (`?v=flaky`) loading on the next press, and the
  editor's Load menu over a damaged saved setup and palette. `--safety-only` runs
  it alone; `--card <file>` serves that file in place of the card bundle.
  Then panels (`fakeFleet`'s `extra` 'panel': a thermostat, a light with colour
  temperature, a fan, a scene and a script): New design's Panel by keyboard, each
  kind's line tied to its radio and drawn under it, its
  screens and Custom's sides, both starts (Room in Stofa: its power reading and
  three lights, nothing borrowed from another room), the panels' own store and *My panels*
  (Duplicate, Delete), a panel from YAML with blanks and a page kept byte for
  byte through an edit and Save; the workbench's `hdd-room-panel` (inert, its
  config, scaled and the scale said, 100 % scrolling, no picker, Show layout,
  Publish, Use on or Show on dashboard), Parts, the cells over the screen's 10
  rows and the dots on them, a tap and a drag, a stepper let go on the last row
  fitted up to end on it (rows 8 to 10) and a second one over it refused, the
  warm–cool slider tapped in fitted 4 × 2 into the free top right corner, arrows
  and Shift+arrows stopping at the bottom ("That is past the bottom of the
  panel."), a corner dragged below it, a second Bar tapped in beside a 4 × 4
  button under a full-width bar at column 5, row 2, 8 wide (`--fit-shot <png>`
  saves it), each part's settings (a button's Name,
  a refused Icon, Dim on hold, Look, Reads to a fan and Cycle speeds; a value's
  Decimals and Unit; a slider's Sets and its Reads following them, its Name drawn
  as the caption and cleared when emptied), the Panel settings (a smaller Screen
  refused naming the part, then taken; Padding), Preview (scaled, Live controls:
  no call off, one on), Save and reopen, Use on a display (where Publish stands,
  by Enter, the YAML parsed back equal to the draft, the unsaved line, Copy by
  the clipboard, "Copied." gone after an edit, by the selection with no
  clipboard, and refused, Escape), and a
  phone (Use on a display within the screen, a panel with blanks giving each an
  empty fill; at 412, 360 and 320 px, with this machine's fonts and with a wider
  font forced into every shadow root (`WIDE_FONT`), the page no wider than the
  screen and nothing on it past the screen's own width but what the edit bar's
  sideways line hides, each offender named at its innermost element by tag,
  class and right edge — `PHONE_PANEL_FIT` —, with the card's editor behind the
  dialog hidden, `HIDE_EDITOR`: its toolbar, with the saved looks earlier
  sections leave, is wider than a phone and widened the page). Then work that must not be lost: the editor going away and the
  dialog closed by the browser with a panel edited (saved to the panel store,
  `uses` kept), Close and Discard saving nothing, a create whose id another tab
  took (saved beside it, said), the account unread (a random end, this
  browser's panel store) and the panel key alone unread (tile designs as with
  the account read, `__refuseGetKeys`); stored panels with no screen, `null`
  and text (drawn on 464 × 404, no page error, the Panel settings' line, a
  screen picked), an entry that is not a panel (unlisted, left as it was), keys
  beside `uses` kept through a Save, a `go` button with no Look and Use on a
  display's error line; a panel, a tile design and the panel again in one
  session (history, selection, card, Parts, the bar and the store each Save
  writes), Duplicate from the list (the uses copied); and a 4000 × 4000 screen on a phone inside
  the column. Then blanks and uses (`PB_STORE`: the YAML panel with uses Eldhús
  and Gangur): Shown as (the uses, the workbench's and Preview's fill, a choice
  no edit), the untouched panel saved byte for byte with its uses, New use from
  Stofa by Enter and Empty, Rename refused and taken, Delete asked (Escape keeps
  it); the Blanks panel in the side column (its rows, Tab through a row, a label
  one edit, a kind, an unticked List and a Remove refused and set back with the
  reader named, the name `item` refused, a rename carrying the part and every
  use in one undo step, Add a blank focusing its label); Reads to Own text and
  back (JSON compared with keys sorted) and New blank… (one edit, one Undo); a
  Repeating block made on a blank panel with its list, its Repeats and Columns
  (9 set to 6), the "Blanks are empty" line, 1, 4 and 7 lights added drawing 1, 4
  and 7 cells, an item moved Up (focus kept; Enter on the first saying why),
  named, and an entity of another kind refused; Undo and Redo across a design
  edit and a fill edit; Total of a sensor list; Save and reopen equal and
  Duplicate with uses; Use on a display's use picker, each use's YAML parsed back
  equal to the panel card's config and its "For <use>." line; and the Blanks tab
  at 412, 360 and 320 px (five tabs, the panel alone, 40 px controls, nothing past
  the screen). Then pages (the pages panel, page Vifta): the page strip (Main,
  Vifta, + Page; no edit for a turn), the workbench and outline on Vifta with
  Preview following, the page's Title (one edit, one Undo) and Remove page
  (refused while a button opens it, named; then taken), a Text, a blank and a
  Repeating block made on the page, a blank renamed on the page reaching the
  main page and every use, + Page (Page 2 with its Back button), Undo and Redo
  with the uses kept, a button's Opens (a page: Name, Icon and Opens alone;
  Nothing back to its entity) and More box, a deleted use's Undo bringing it
  back with its fill, Preview's strip (inert: no turn; Live controls: Back and
  More turn the card and the strip follows; no call), Save and reopen equal, and
  the strip 40 px at 412, 360 and 320 px. `--pages-only` runs that alone.
  `--panel-only` runs the panel sections alone; `--panel-shot <name{v}.png>` saves
  New design with Panel chosen (`-new`) and with Free tile chosen (`-new-free`),
  a panel at 1280×800 (`''`), Use on a display open (`-display`), a panel on
  a phone (`-phone`), the Blanks block (`-blanks`), its Fill (`-fill`), Use on a
  display with its use picker (`-display-uses`), the phone's Blanks tab
  (`-blanks-phone`), and the pages panel on Vifta (`-pages`), its Page settings
  (`-pages-page`) and on a phone (`-pages-phone`).
  The panel card's own editor, last (`--panel-editor-only` alone): mounted
  alone from the card's `getConfigElement()` with a fake `hass`, a spy on
  `config-changed`: the design body (name and screen, rows in the design's
  order, labels tied, the stray), a reading typed, typed again (nothing), a
  name that is not an id refused with the reason, words cleared, a light added
  by Enter, a refused Add, Up by Enter (focus following) and on the first
  (nothing, why), a name, a refused icon, an icon, Remove (focus on Add),
  the strays removed, Language and Height — exactly one event per edit, none
  for a no-op —; a stand-in `ha-entity-picker` (domains and value set,
  `value-changed` taken, the list's emptied) and one defined after the editor
  drew; a text list's words; the earlier room settings' Convert after Cancel
  (nothing) and after Convert (one event, the old keys gone); no design, an
  invalid one and a config that is not an object; 40 px fields at 412 px; an
  id of another domain refused with the domains the blank takes (typed, added,
  and in the picker, which is set back; no picker's `value-changed` leaving the
  editor); a stored `"350px"` shown as 350 and `300px` written as 300; the
  40-item line under a list of 41; five state pushes with the same entities
  drawing nothing, a new entity and a new language one draw each; and, on a
  page where the card cannot find its URL (the bundle served under another
  name), no Design panel but its one line; zero
  service calls. Then Design panel by Enter: the designer on the edit view
  (no list, ← Designs, Publish or Use on a display; Apply, Save a copy, Undo,
  Redo, Close; Shown as "This display" holding the card's fill, no New use,
  Rename or Delete), a blank taken out and Apply (one `config-changed`, the
  new design, the fill as it was, the stray kept, the rest kept; open, "Applied.",
  the store untouched), Save a copy (one panel more, its use the fill, no
  event), Close's prompt (Cancel keeping the work, Discard sending nothing and
  focus back on Design panel, a reopen on the applied design, Apply in the
  prompt), a fill edit undone, redone and applied, the editor removed with
  unapplied work (the unsaved copy stored, no event), zero service calls; a
  phone's two-line bar; no design: New panel with only Panel, Create with the
  card's fill, Apply (the card's fill kept); a new `hass` reaching the open
  designer; the editor removed with no work and after Apply storing nothing;
  a designer opened with an `onPanel` answering `false` and with none (Apply
  saying `APPLY_UNREACHED`, still unapplied, a close from outside storing the
  unsaved copy); Design panel before any `hass` (`NO_HASS_WHY`); a blank removed
  in the Blanks panel and Apply (its key gone, the stray kept); Save a copy
  over an id already held (a second panel, the first byte for byte); two
  presses during a held load (`?v=held`, `releaseHeld()`) opening one designer,
  and a load ending after the editor was removed opening none; a designer that
  cannot be loaded (the line, the editor still editing) and one that failed
  once opening on the next press; Close putting focus on the Design panel
  button drawn for the design, never the page; and a text blank, a reading, a
  list item's Name and Icon and Height typed in halves while Home Assistant
  adds entities and replaces the registry (the text and focus kept, nothing
  sent).
  Then, in the panel sections (`--fields-only` alone): every Blanks field and
  the design's name typed the same way (the design and uses unchanged), five
  pushes changing only a light's state drawing the Blanks panel none of them, a
  Settings select refused (a capture listener on the workbench's shadow root
  marking `detail.refused`) showing the part's value and the design unchanged,
  Dim on hold on a button with an effect refused and unticked; on a fleet of
  300 devices and 300 lights (`extra` 'panelbig') NOTE lines with the update
  time per push (per element) and per render of a drag; and at 412 × 915,
  360 × 800 and 915 × 412 the whole panel inside the sticky block with the
  block not scrolling, and on its side with the panels hidden a larger panel
  (`--panel-shot` saves `-phone-<w>x<h>`).
  `--panel-editor-shot <name{v}.png>` saves the four bodies at 1280×800
  (`-design`, `-legacy`, `-empty`, `-invalid`), the design body at 412 px
  (`-phone`), the designer on a display's panel (`-designer`), its leave
  prompt (`-prompt`), its phone bar (`-designer-phone`) and New panel
  (`-new`).
  Not in `npm test`; run it after touching `src/designer-ui/`.
  `--no-pixels` skips only the three `DESKTOP_RECTS` comparisons (printed as
  SKIP and counted in the last line; the "no tab strip" half of each still
  runs). CI runs it with `--no-pixels`; a local run without it is the full check.
- `npm run bench` — time the hot paths against a synthetic fleet. Measure before
  claiming something needs optimising: the fleet summaries were suspected of
  needing memoisation and came in at 0.18ms for 56 devices.
- `.\update.ps1` — git-sync (`reset --hard origin/<branch>`) + build + report build tag.
  Refuses to run while `git status` shows changes outside `dist/`; `-Force` overrides.

## Source of truth

- **`src/types.ts`** (`HADeviceDashboardConfig`) is the one file that is always
  right, and it's well commented — the doc comment on an option usually gives the
  default and the reasoning.
- **`docs/card-reference.json`** drives the editor defaults and the offline
  designers, but it lags `types.ts`. Check both; treat a mismatch as work to do.
- README was resynced with `types.ts` on 2026-08-19 (the old `include_all`,
  `hide_shelly`, `view_mode`, `tile_click`, `show_glow` drift is gone) and its
  Discovery, Views and Needs attention sections were rewritten for v1.6.0, but
  it is still a summary — `types.ts` remains the authority for the option
  surface.
- The discovery options are `mode`, `universal_scope`, `include_integrations` /
  `exclude_integrations`, `include_domains` / `exclude_domains` (all universal-
  only; see the discovery bullet below). A view's `filter` takes `profiles`,
  `domains`, `integrations`, `areas`, `exclude_devices` and `entity_id_pattern`;
  `filter.devices` is legacy and stripped by `migrateConfig`. The attention
  block takes `show_attention`, `attention_battery`,
  `attention_muted_integrations`, `include_beta_updates`,
  `show_firmware_summary`. Other keys that postdate the older docs:
  `header_cards` / `footer_cards` / `area_cards`, `extra_card_style`,
  `area_card_placement`, `delegate_controls`, `energy_period`, `devices`,
  `show_rooms`, `show_header`, `show_collapse_all`, `special_tiles` /
  `special_tiles_title` and a view's `show_special` (the Views tab's "Show
  Special tiles section" switch on a view card, drawn when the card has
  `special_tiles` or the view already sets the key).
- `npm run check:designer -- --views-only` runs only that switch's checks (under
  Show Favourites section and off, on writes `show_special: true`, off removes
  the key, absent with no special tiles unless the view sets it);
  `--views-shot <png>` saves the view card.
- The `docs/tools/*.html` designers inline their own copy of `card-reference.json`
  and are hand-synced.

## Layout

- `src/ha-device-dashboard.ts` (~5.0k lines) — main card: config, hass wiring, device
  grouping, the discovery notice, needs-attention block, header, graph fetch,
  CSS-var building.
- `src/editor.ts` (~7.8k lines) — GUI editor. Five tabs: Rooms & devices (which
  holds the **Discovery** section: mode, scope, hide-integrations /
  hide-domains checklists), Views (one card per view: pills for profiles /
  domains / integrations / rooms, an exclude-devices list, a live "n/total"
  match count), **Design**, Graphs & Sensors, YAML. Mid-refactor toward the
  data-driven `EDITOR_LAYOUT` spec in `src/editor-layout.ts`; only Graphs &
  Sensors is fully wired to it, the rest render from bespoke methods.
- `src/view-filter.ts` — `applyViewFilter()`, the one implementation of a view's
  gates, shared by the card (to render) and the editor (to count). Pure; also
  `emptiedBy()` and `missesNoRoom()` for the empty-view explanation, and
  `NO_AREA = ''`, the key of the unassigned bucket. Every list gate, and the
  card-wide `areas` / `devices` / `hidden_devices`, reads its list through
  `readList()`: a single value is a list of one, a number or boolean its text
  (`areas: [101]` is the room "101"), anything else dropped, so hand-written
  YAML cannot throw in render; a card-wide `areas` that is null is absent.
  `room-filter.ts`'s `isAreaOn` / `toggleAreaSelection` read it the same way.
- `src/glance.ts` — `glanceSummary()`, the numbers behind a view with
  `layout: glance`: the Needs attention count and lights on per room. Pure; it
  composes `attentionItems` / `groupAttention` / `splitMuted` / `lightCounts`
  rather than recounting, so a glance view cannot disagree with the full one.
- `src/house-info.ts` — `houseInfo(key, input, { area, show, max })`, a free
  tile's house info part as a `RoleReading`: a count (text and `value`), or with
  `show: list` up to `max` names (3 when absent) joined ", " and " +N", or
  `noneWord` for none. Composes `lightCounts` (a room's named lights as the
  glance view hands them out), the Needs attention pipeline, `isOnline`,
  `batteryLevel`, `environmentAlarms`, `hasUpdate` (online devices, as Needs
  attention) and `devicePower` (helpers.ts, over `ownDevice`); `area` matches a
  device's room any case, `''` the devices with no room; dead states never count,
  an entity once. Memoised per `states` object, devices array and options, so
  many parts compute the fleet once; `clock` / `date` (Intl, `hour12` from
  `hass.locale.time_format` through `hour12For` — `system` is the browser's own
  setting, read once —, a refused language falling back) are read each
  time. Pure; tested by `npm run test:card`.
- `src/detection-report.ts` — the redacted detection report behind the editor's
  "Copy detection report" button (Discovery section): `buildDetectionReport`
  assembles each device from an allow-list of the fields detection reads, and
  `createScrubber` holds the MAC / hex-id / IP rules that
  `scripts/harvest-fixtures.mjs` compiles and reuses. Pure.
- `src/room-filter.ts` — the card-wide `areas` filter as pure functions
  (`areaKeyUniverse`, `toggleAreaSelection`, `setDevicesHidden`). The Views tab
  reuses `areaKeyUniverse` so its room pills can name No Room.
- `src/yaml-out.ts` — `toYaml()`, the YAML tab's serializer, pure. Quotes what a
  YAML 1.1 reader would misread (`#…`, `: `, `yes`, `017`, the empty string).
- `src/import-guards.ts` — shape guards for what the editor reads back from
  localStorage and snapshot files (`plainObjectOr`, `snapshotConfigFrom`,
  `dropUndefined`). Pure.
- `src/attention.ts` — the Needs attention and firmware-spread logic, pure:
  `attentionItems`, `groupAttention` (by integration, worst kind first),
  `splitMuted`, `firmwareByIntegration`.
- `src/design-scope.ts` — the Design tab's scope model as pure functions: what
  each rung may set (`scopeCanSet` + `whyUnavailable`), key round-tripping for
  persistence, and how devices are grouped for the picker; and Reset look's two
  lists, `RESET_LOOK_KEEP` (content, kept) and `RESET_LOOK_CLEARS` (look) — a
  test fails on a config key in neither, so a new key must be classed. No DOM,
  no `hass`; tested by `npm run test:card`.
- `src/channels.ts` — a device's channels in one fixed order, pure: `outputChannels`
  (light / switch / cover / valve / climate; cheap, the render path), `deviceChannels`
  (adds each channel's power and energy sensor and gives input-only hardware its
  inputs; what the designer reads), `primarySwitchId` (what a tap toggles).
- `src/states-ready.ts` — `statesReadyCount(hass)`: registry entities of
  `DEVICE_DOMAINS` with a state, and how many of those carry a `device_class`, as
  one number (`n * 1e6 + classed`). The card's device cache and the designer's
  fleet cache both key on it. Pure; both bundles import it.
- `src/designer/` — tile designs (`designs:` / `design:`), pure except `render.ts`.
  Imports nothing from the card, the cascade, views or rooms.
  - `roles.ts` — `resolveRoles` maps a device onto its roles (device roles and
    per-channel roles) over `deviceChannels`; `readRole` / `readEntity` turn a
    binding into text, a number and on/off.
  - `validate.ts` — `validateDesign`: untrusted data in, a `TileDesign` or capped,
    path-tagged errors out. Iterative walk; `MAX_DESIGN_DEPTH` 12,
    `MAX_DESIGN_NODES` 200, `MAX_DESIGN_ERRORS` 50. The walk carries each node's
    parent type, for the canvas rules: `canvas` only as the root (its children
    list may be empty; no `gap` / `align` / `justify`), every child of it with
    `at` and no other node with one, no `spacer` on it, and one pass per canvas
    naming each child that shares a cell with an earlier one. `CANVAS_COLUMNS` 12,
    `CANVAS_MAX_ROWS` 48, `CANVAS_EMPTY_ROWS` 4; `atInBounds(at)` and
    `atOverlap(a, b)` are exported for the designer. An unknown type's message,
    and a leaf's "cannot have children", offer `canvas` at the root only, so a
    message below the root reads as before. On a design with `free: true` it
    refuses, by name and path, a `role`, a `channel`, a text's `source`, a
    `slider`, `icon` or `each` (`NOT_FREE`), `states`, `applies_to` and
    `own_only`, and asks a value, bar or toggle for an `entity` and a badge for
    a `text` or an `entity`; a device design validates as before. House info:
    `INFO_KEYS` (17; no `energy_today`), `INFO_AREA_KEYS`, `INFO_LIST_KEYS`,
    `INFO_MAX_NAMES` 10, `INFO_DEFAULT_NAMES` 3, `isInfoKey`. `info` only on a
    free design's `value` or `badge` (a device design: "info is for free
    tiles…"), not with `entity` or `min`, unknown named (cut to 40); `area` a
    string, device items only; `show` count or list, list only on items with
    names; `alert` a boolean; `max` with `info` a whole 1–10 and only with `show:
    list`; `area`, `show` and `alert` without `info` refused. A value or badge
    with `info` needs no `entity`. A bar's or slider's `max` is unchanged.
    `INFO_NUMBER_KEYS` (items with a number) and `INFO_COUNT_KEYS` (plain counts:
    the list items and `devices`): `alert` only on the first, `unit` only on the
    second and not with `show: list`, each refused with its reason; `max` on a
    value or badge only with `info` and `show: list`. Every node type has its own
    keys (`TYPE_KEYS`; `type`, `at`, `style` and the rest have their own
    messages): a key on a type that does not read it is refused as "row has no
    entity" and left out of the rest of that node's checks. An `entity` must look
    like an entity id (`ENTITY_ID`), a lone bar / slider `min` must be below 100
    and a lone `max` above 0 (a climate slider's are its thermostat's), a
    brightness slider's (`of: brightness` or `role: brightness`) `min` and `max`
    0–100, and
    `own_only: true` on a device design needs a part with an `entity`. Lists are
    capped: `MAX_DESIGN_STATES` 50, `MAX_WHEN_IS` 20, `MAX_APPLIES_TO` (the number
    of profiles). A key set to `undefined` counts as absent (a script button's
    `data` values too), so it cannot split the verdict between an object and
    its JSON in `compiledFor`'s cache.
    On a free design (and a panel) a `button` (`entity`, `dim`, `look: heat`, an
    `icon` that matches `ICON_NAME` and at most 64 long, a `name` of at most
    `MAX_LABEL_LENGTH` 60), a `stepper` (a `climate.*` entity) and a `slider`
    with `of: brightness | color_temp` (a `light.*` entity; no `min` / `max` for
    `color_temp`, and `of: hue | saturation | white` (a light) or `speed` (a
    fan), none taking `min` / `max`) are valid with a fixed `entity`; such a
    slider takes a `name` of at most `MAX_LABEL_LENGTH` (a device design's slider
    is refused it like any key it does not read: "slider has no name"); a button's entity
    must be in `BUTTON_DOMAINS` (light, switch, input_boolean, fan, scene,
    climate, script). A button may also carry `effect` (a light's effect, a
    string of at most 60, with an entity or blank, never with `dim`), `data` on
    a script (a flat map of at most `MAX_SCRIPT_DATA` 8: names of lower-case
    letters, digits and `_`, at most 32, and text of at most 100, a finite number
    or a boolean; on a fixed entity that is not a script, or a button with
    neither entity nor blank, "button has no data here"; never drawn) and
    `cycle: true` on a fan (not with `dim`, `effect` or `data`). On a panel
    only: `pages` (a map of at most `MAX_PANEL_PAGES` 12, names under the blank
    rules and never `PAGE_BACK` `back`, each `{ title?, root }` with a canvas
    root checked as the main one; the node and depth caps count over the whole
    design; an unknown page named, cut to 40), a button's `go` (a page or
    `back`; alone: not with `entity`, `blank`, `dim`, `look`, `effect`, `more`
    or `cycle`) and `more` (a page, on a button that fills its box: placed on
    the canvas or the only part of an `each`). Messages on a page's parts carry
    `pages.<name>.root.children[N]`. A device
    design refuses all three by name. **Panels:** `panel: true` implies `free` and
    follows every free rule in its own words ("a panel cannot…"), plus `screen`
    (required; each side a whole `SCREEN_MIN` 200 – `SCREEN_MAX` 4000), `blanks`
    (at most `MAX_BLANKS` 40; a name matching `BLANK_NAME`, at most
    `MAX_BLANK_NAME` 32 long, never `ITEM_BLANK` `item` nor a reserved name
    (`prototype`, or one `Object.prototype` carries: `constructor`…), and quoted
    in a message cut to 40; `kind` from `BLANK_KINDS`; `label` a string of at most 60; `list`
    only true), a `canvas` root whose parts end on `panelRows(screen)` or above
    (`round(12 × height / width)`, 4–48: 10 at 464 × 404; it never throws, and
    a side that is not a positive finite number reads as 4), and of `tile` only
    `background` and `padding`. A part reads one of `entity`, `blank` (declared;
    `blank: item` only inside an each over a list blank; a list blank never as a
    part's `blank`; a `text` blank only on a text or a badge, and a text reads
    only a `text` blank) or a value's `sum` (a list blank); a value's `digits` is
    0–2; an each repeats over a list blank (`of: <name>`, `columns` 1–6), never
    `channels`. No `states` and no `info` on a panel. `screen`, `blanks`,
    `blank`, `sum`, `digits` and a list each anywhere else are refused by name.
    The "expected one of" lists name `button`, `stepper` and the new keys on a
    panel only, so a tile design's messages read as they did.
  - `compile.ts` — `compiledFor`: validate once, cache by object identity then by
    the design's JSON (64 entries). The hot path. A design with `own_only: true`
    gets `ownEntities`, every `entity` it names once each, built here so the
    card's skip reads a list; an invalid one keeps it when `own_only` validated
    and the error list was not cut short, as `appliesTo`. A free design gets
    `free: true`, an invalid one too whenever its raw `free` is the boolean true
    (whatever else failed: it only ever keeps a design off device tiles).
    A panel gets `panel: true` and `free: true` (an invalid one too, read off
    its raw `panel`), and a valid one `rows` (`panelRows`) and `blanks`, a
    fresh copy of own keys only with no `undefined` entries (`{}` when it
    declares none). Panels have their own card (`custom:hdd-room-panel`,
    `src/room-panel.ts`): the main card never draws one in Special tiles, the editor's conflicts name a panel in `special_tiles` and a
    rung that picks one ("…is a panel"), and the designer leaves panels out of
    both lists, offers them no device, and will not publish one, put one on a
    rung or in `special_tiles` (`PANEL_NOT_HERE` in `config-ops.ts`). `namedEntities` names fixed entities only, never a
    blank.
    `usesRoles` counts the parts only: a role named in `states` alone does not
    make a design need one, so a design of text and states draws everywhere and
    its states apply where the role resolves.
    `namedEntities` is exported: the card reads it for its free tiles' entities,
    and `namedInfo` (the house info items a tree names, bounded the same way)
    for whether they have an info part and a clock or date.
  - `expand.ts` — `expandDesign` (unrolls `each`, drops what the device lacks, merges
    `states` styles, counts `bound`) and `shouldFallBack` (does not fit → normal tile).
    `excludedByOwnOnly(compiled, device, registry?)` — a design marked `own_only`
    that is not this device's: (a) an entity it names is, by the registry
    (`hass.entities[id].device_id`), on a device that is neither this one nor one
    merged into it, or (b) the device holds none of them, in its entity list or
    by the registry on it or a merged device, hidden or not; borrowed
    `extra_sensors` readings do not count, an id missing from the registry counts
    neither way. `HADevice` keeps no list of merged device ids, so they are the
    `device_id`s its own (not borrowed) entities carry, plus its own; those and
    its own entity ids are cached per `entities` array and its length. Only the
    design's ids are looked up; without the key it is one property read. And
    `skippedBeforeRoles`, `compiled.free` (one property read for a device design),
    `excludedByAppliesTo` or it: the card's one check before roles (the card
    passes `hass.entities`). `expandFree(compiled, states, opts)` — a valid free
    design with no device and no roles; anything else expands to a null root, so
    a device design never draws as a free tile. A house info part (`info`) reads
    through `opts.info(node)` as an entity reading (no `entityId`), or `—`
    without it; `alert: true` with a number puts `tone` (`warn` above zero,
    `clear` at zero) on the drawn node, and its `max` (the list's length) is not
    copied. `opts.pending` (a `PendingMap`, press.ts) is laid over the states
    first (`overlayPending`; the same object when nothing is pending), so what a
    press asked for shows before Home Assistant answers.
    The new parts, on a free design or a panel: a `button` is a node with
    `entityId`, `name` (a fill item's, then the part's, then a scene's `name`
    attribute, the entity's name, its friendly name, the id), `iconName` (the
    item's, the part's, the entity's, else by kind: scene `mdi:palette`, climate
    `mdi:radiator`, `look: heat` `mdi:heating-coil`, fan `mdi:fan`, else
    `mdi:lightbulb`), `word` (Offline, nothing on a scene, the percentage of a
    dimmable light that is on, On / Off), `dim` only on a dimmable light,
    `look`, `held` from pending, `hint` on a dimming one (`labels.dimHint`, its
    `aria-description`), and a reading (`on`, never on a scene;
    `available` false when the entity is missing or unavailable, or unknown
    except on a scene). A `stepper` reads the setpoint (`21.0°`, `–` without
    one), `word` the temperature now (or Offline), `on` while `hvac_action` is
    heating, `step` (the thermostat's, else `SETPOINT_STEP` 0.5), `min` / `max`
    (its own, else 5–35) and `stepLabels` (`labels.lower` / `raise` + name). A
    slider `of: color_temp` (labelled "<name> colour temperature",
    `labels.colourTemp`) is not drawn on a light without a white scale;
    else `min` / `max` its kelvin range (2000–6500 without one) and the kelvin
    while on; `of: brightness` reads as the brightness role. A value's `sum`
    adds its list's power readings in watts (kW × 1000, an entity once; nothing
    when none is a number): one decimal under 10, else whole, `unit` or W;
    `digits` fixes the decimals of any number a value shows (its unit then in
    the text); on a thermostat it reads `current_temperature`, never the mode,
    and draws nothing without one. On a panel (`compiled.panel`): `opts.fill` (`PanelFill`, a blank
    name to a `FillValue`: an entity id, `{ entity, name?, icon? }`, or for a
    list a list of them — one item alone is a list of one; a text blank's fill
    is its words, a finite number as its text, and a text list's items are such
    words, each drawn by the each's text or Label on `item`; anything else, or
    an id that is not one, is unfilled) fills
    the blanks. A fill of the wrong kind draws nothing: a button only on a
    `BUTTON_DOMAINS` entity, a stepper only on a climate, a slider `of:
    brightness` or `color_temp` only on a light, a toggle only on a
    `TOGGLE_ENTITY_DOMAINS` entity; a list fill draws its first
    `MAX_FILL_ITEMS` (40). A part on an unfilled blank is not drawn (its cells stay empty),
    except a text or a Label (`badge`) with its own `text`, which shows it; a
    filled text blank's words win over `text`; a filled reading that is unavailable draws nothing
    (a fixed entity still draws `—`). An each over a list blank on the canvas is
    one `grid` with `list: true`, the block's `at` and `style`, `columns` its
    own or `panelColumns(n)`, and a `column` cell per item (an item whose parts
    all drop keeps its cell; no items, an empty box); `item` reads the item. A
    panel's canvas root gets `fit: true` and `rows` the panel's (`panelRows`),
    not the lowest row its parts reach.
    Every `DrawNode` carries `path`, its source node's place (`root.children.1`);
    every repeat of an `each` shares it, and the index is the source's. A canvas
    root is always drawn (empty too) with `rows`, the lowest row its *design*
    reaches (at least 4), so a part a device lacks leaves its cells empty and the
    height holds; its children are drawn in reading order (row, then column,
    whatever order the design lists them in; paths stay the design's), each with a
    copy of its `at`, and an `each`
    on it is one `column` with the block's `at` and `perChannel: true` holding the
    repeats (none drawn: no box).
  - `render.ts` — the only Lit code: `renderDesign`, `renderDesignError`. Reads no
    state; tables map a style value to a class or `var(--sc-…)`, never to raw CSS.
    The one value written as it is, a custom colour, goes through `colorValue`,
    which tests `HEX_COLOR` (validate.ts) again: `#rgb` / `#rrggbb` / `#rrggbbaa`
    or nothing. A value's `icon` draws through its own template, so a value
    without one keeps its markup byte for byte. A toggle's `shape` (`SHAPE_CLASS`;
    `switch` adds nothing) and a slider's `thickness` (`THICK_CLASS`, plus `dz-th`
    and a `--dz-f` fill it computes) are classes on the same element; only the pill,
    which holds the On / Off word `expand.ts` puts in `text`, has its own template.
    An `input` toggle shaped `button` or `pill` is never on. A `tone` adds
    `dz-info-warn` / `dz-info-clear` (`TONE_CLASS`), coloured
    `var(--hdd-glance-warn,#f5a623)` / `var(--hdd-glance-clear,#38d9c0)` — the
    glance view's overrides and fallbacks, named again since `.glance` is where
    they were set; a node without one keeps its classes. `src/styles/designer.ts` ships unminified,
    so its notes live in the TS comment above the literal, not inside it. Puts `data-p="<path>"` on every node's element and `data-d="<device id>"` (`special:<index>` on a free tile) on the
    `dz-root` wrapper — designed tiles only, which is how the off state stays equal.
    A canvas is `dz-canvas` (an inline-size container holding the canvas's padding
    and background) around `dz-cv-grid` (12 columns, rows `100cqw / 12`, so the
    cells are square; it carries the canvas's `data-p`, so the root's rectangle is
    the cells'), and each part a `dz-cv-item` (a size container, class `dz-cv-<leaf>`,
    `dz-cv-box` for a container, `dz-cv-each` for a Per channel block, which has no
    `data-p` of its own) placed by `canvasPlacement(at)` — rounded and clamped
    again, 1 for anything not a number — with `canvasRows` the same for `rows`. The
    part inside keeps its own element and `data-p`; the canvas CSS makes it fill
    the box (text `max(10px, 60cqh)`, controls without `.dz-ctl`'s 40 px minimum;
    inside a container on the canvas everything is as anywhere else). A toggle's
    `.dz-ctl` stays the switch's own size, centred — it stops pointer events, so a
    box-sized one would swallow the tile tap — and a slider's runs the box's length
    (`dz-cv-vert`: its height). Focus rings in a canvas are inset (`outline-offset:
    -2px`), so the box's clip never cuts them. A `fit` canvas (a panel) is
    `dz-cv-fit` with rows `repeat(rows, minmax(0, 1fr))` sharing its box's
    height, inside `dz-root dz-fit` (both `height: 100%`: its host gives it a
    height); a list block is `dz-cv-item dz-cv-list` (its `data-p`, an even
    grid of `dz-cv-cell`s, each a size container). A `button` is a real
    `<button class="dz-button dz-btn">` (`dz-on`, `dz-dim` with its fill as
    `--dz-fill`, `dz-held`, `dz-heat`, `dz-unavailable` and `disabled`;
    `aria-pressed` except on a scene; `ha-icon.dz-btn-icon`, `.dz-btn-name`,
    `.dz-btn-word`), a `stepper` a `role="group"` named by its thermostat with
    − and + `<button>`s named from `stepLabels` around `.dz-step-val`, and a
    slider `of: color_temp` a range input over `kelvinStops(range)` (`dz-kelvin`,
    `min` 0, `max` the last stop, step 1, the value the nearest stop,
    `aria-valuetext` "3000 K"); the setpoint is `aria-live="polite"`. Their listeners are `gestures.ts`'s; render
    itself calls nothing, and a design with none of them draws as before. On a
    canvas a button or stepper fills its box; a cell three times as wide as
    high lays a button out along it (`@container (min-aspect-ratio: 3/1)`),
    and a dimming button in a box or cell at least twice as wide as high
    draws its fill from the inline start, full height, `--dz-fill` wide
    (`@container (min-aspect-ratio: 2/1)` on that box's `::before`; the
    markup is the same), where `gestures.ts` drags it sideways.
    On a panel only (`.dz-cv-fit`; a free tile is unchanged): a container's
    text is sized against its box and capped at #89's sizes (`m` 17 px, `l` 22,
    `xl` 26), a panel value's `split` unit drawn in `.dz-unit-sm` (.62 em), a
    button's text `clamp(12px, 19cqh, 16px)` with its name on up to three
    lines (soft hyphens honoured), the icon 1.5 em in a cell under 125 px
    high, a scene button (`dz-scene`) a centred column with an amber icon and
    its name on one line, and a stepper's − and + its box's height. A button
    whose entity is of a kind it cannot press (`BUTTON_DOMAINS`) is drawn
    with its name in the offline look and does nothing.
    `DesignActions` — what a host gives `renderDesign` — is `toggle`,
    `setValue`, `press`, and for these parts `tap(entityId, data?)` (a script
    button's `data`, from the draw node's `scriptData`, never drawn), `hold(entityId,
    held)`, `grip(entityId, on)` (a brightness slider held by a pointer, from
    `pointerdown` to its `change`), `dim(entityId, pct, send)`, `kelvin(entityId, kelvin, send)`,
    `setTemperature(entityId, temperature, send?)`, `go(page)`, `effect(entityId,
    effect)`, `cycle(entityId)`, `hue` / `saturation` / `white` / `speed(entityId, value, send)`
    (the hosts send `hueData(hue, st, pendingSat)` and `satData(st, pct)` over the
    states with the pending overlay, and make both halves of `hs_color` pending;
    `dim` with a pct below 1 asks `{ on: false }` pending);
    with `send` false only show it. A button with `more` is followed by a
    `<button class="dz-more">` (a separate template, so a button without it
    draws as before; the tile gets `dz-has-more`), named "<more>: <name>", a
    square `min(44px, 34cqmin)` of its box in the top inline-end corner (on a
    canvas part offset by `margin: calc(8% / w)`, the item's padding); its press
    is the button machinery's with `act`, so a tap on it never reaches the tile
    and a drag that began on the tile still dims over it. A go button (`dz-go`)
    has no `aria-pressed` and no word, a script button (`dz-script`) neither, a
    cycle button the word of its speed and `aria-label` "<name>, <word>". The
    hue, saturation, white and speed sliders are range inputs (`dz-kelvin
    dz-hue|saturation|white|speed`, 0–359, 0–100, the index of
    `fanStops(step)`), disabled when off; a saturation strip's track runs from
    white to `--dz-hue`, the draw node's `hue`. A slider whose node has a
    `caption` (`expand.ts`: its `name`, trimmed, and the value the thumb shows —
    "Birta 40 %" clamped to the slider's range, "Litur 355°", "3000 K", a
    three-speed fan's `cycleWord` —, its `label` the name; none on a vertical
    slider or one with `thickness`, whose `label` is still the name) is
    wrapped by `captioned`, `dz-ctl dz-named` with a `dz-cap` span after the
    input (`dz-cap dz-cap-end`, in the inline-end corner, while the thumb is in
    the first third; aria-hidden, `pointer-events: none`, so a press on it
    reaches the slider; a named brightness slider stretched to its box so the
    caption lies over it); a slider without one goes through `control`, its
    markup as before. The caption's text is only ever Lit's: an `of:
    brightness` slider (`gestures.ts`' `sliderGrip` / `brightnessInput`) is
    `grip(id, true)` on `pointerdown`, `dim(id, v, false)` on each `input` and
    one `dim(id, v, true)` with `grip(id, false)` on the release's `change`, so a
    drag is pending, redraws and sends once; a release whose `change` does not
    come (a cancelled touch, a value equal to the last, a `change` a task late)
    sends the last value dragged to when the grip ends, once; by keys it is sent at most every
    `SEND_MS` with a trailing send (`throttleStep`); its thumb is `live`, so a
    value set back is drawn again, and its fill comes from the redraw alone.
    Off, its caption is the off word ("Birta Off"). Nothing in `render.ts`
    writes into a node Lit owns; the one direct write, a device tile's thick
    slider's `--dz-f` on `input`, stays until a render changes the value
    (`styleMap` writes only what changed), so a refused call leaves that fill
    where the drag let go. A brightness slider with `of` gets `min` 1 unless the
    design sets one (`min: 0` honoured) or a `max` of 1 or less leaves no range
    above it; a role slider is unchanged.
  - `press.ts` — the timing and the numbers of a press, pure, no imports, tested
    by `npm run test:card`: `HOLD_MS` 400, `SLOP_PX` 14, `SEND_MS` 200,
    `PENDING_MS` 4000, `KELVIN_STEP` 50, `DIM_KEY_STEP` 10, `SETPOINT_STEP` 0.5,
    `DIM_SIDEWAYS_RATIO` 2, `GRIP_MS` 60000, `GHOST_CLICK_MS` 1000;
    `ghostClick(detail, now, lastAct, pressedSince)` (the first pointer click
    after a release that acted, with no pointer pressed since, is that press's
    own, landing on what is drawn there now — however late it comes, up to
    `GHOST_CLICK_MS`, which only bounds how long the mark is kept; a click after
    a new press is a person's tap, however soon; `detail` 0 never is);
    the press machine (`pressBegin`, `pressHold(press, now, axis, rtl)` — the
    hold fixes the drag's axis —, `pressMove` — the hold decided from where
    the press was before the move, so a late timer still dims —, `pressEnd`:
    a tap, or a dim with its last value), `sendDue`, `dimKey` (Up and Right
    brighter on either shape), `dragPct`, `dimAxis(width, height)` (`x` from
    `DIM_SIDEWAYS_RATIO` times as wide as high, else `y`), `dimDragPct(axis,
    startPct, d, size, rtl)` (up the height on `y`; toward the inline end over
    the width on `x`, the other axis counting for nothing; a short one as
    60 px), `nearestKelvin` / `kelvinRange`,
    `kelvinStops(range)` (the range's ends and every multiple of 50 between:
    the slider's stops, so a 2202–6535 K light steps 2202, 2250 … 6500, 6535)
    and `kelvinStopIndex`, `throttleStep` (a key repeat or a drag sent at most
    every `SEND_MS`, with the wait for the trailing send; a `final` value sent
    is forgotten, so the same value chosen later goes again), `pressFlush` (a held
    drag resting on a value not sent yet),
    `nextSetpoint`, `buttonCall(entityId, state, data?)` (light, switch,
    input_boolean and fan by `homeassistant.turn_on` / `turn_off`, a scene or a
    script `turn_on` — a script with `data` as `{ entity_id, variables: data }`,
    which starts it and returns at once —, a climate `climate.turn_on` / `turn_off`; nothing for a
    gone entity), `buttonGone` / `buttonOn`, `effectOn` / `effectCall`, the
    colour (`hasHue`, `hueOf`, `satOf`, `inColour`, `colourHue` / `colourSat` —
    the hue and saturation in a colour mode, else 0: in white or colour
    temperature `hs_color` is the white point —, `hueSat(st)`: the light's saturation
    while its `color_mode` is hs, xy, rgb, rgbw or rgbww and it is above 0, else
    100; `hueData(h, st?, keep?)`: `hs_color` [h, `keep` — a pending saturation,
    0 too — else `hueSat(st)`], the pending overlay the same; `satData(st,
    pct)`: [`colourHue`, pct]; the saturation strip reads `colourSat`; a pending hue
    asked with a saturation below 1 is not waited for), the white channel
    (`whiteMode`, `whitePct`, `whiteData`: W = round(pct × 255 / 100), an RGBW
    light's colour kept, an RGBWW light's warm and cool scaled so the larger is W
    — both W when both are 0 —, read back as the larger; `hsToRgb(h, s)` at full
    value), the fan (`fanStep`,
    `fanStops(step)` — round(100 / step) stops, each floor(i × 100 / n), the last
    100: 33.33 → 0, 33, 66, 100, as Home Assistant spaces three speeds (67
    would read as the top one) —, `fanSpeeds` (the SET_SPEED feature, bit 1 of
    `supported_features`, or a `percentage_step`),
    `fanPct`, `speedCall`: `fan.set_percentage`, 0 its off) and the cycle
    button (`MAX_CYCLE_SPEEDS` 6, `cycleStops` — the fan's stops above 0, or 25,
    50, 75, 100 past six —, `cycleIndex`, `cycleCall` — the next stop, or
    `fan.turn_off` from the top, a fan with no speeds `fan.turn_on` / `turn_off`,
    its `pending` the value it leaves, read from the states with the pending
    overlay so quick presses step on; the current stop is the nearest, so 66 and
    67 both read as the middle one —, `cycleWord`: Off / Low / Mid / High with
    three speeds, Off / On with none, else Off or the percentage), the pending shape (`Pending`: `on`,
    `brightness`, `kelvin`, `temperature`, `hue`, `saturation`, `white`, `percentage`, `held`, `grip`; `PendingMap`;
    the overlay lays a hue with the light's saturation, 100 from none, and a
    saturation with its hue, and the colour as `rgb_color` too — an RGBW or
    RGBWW light's colour with its white kept —, a white over that, so a white
    set before the colour is answered keeps it; settled within 1 each),
    `overlayPending`, `pendingSettled` (every value an entry holds answered by
    the state: on / off, brightness within 1, kelvin nearer than half a stop,
    the setpoint; a held look never), and the host's bookkeeping as pure
    functions: `pendingAsk(map, id, values, now)` (the values replace the last,
    a held look and a grip kept; the same map when equal), `pendingHold` (held
    again while held counts from then, so a resting finger keeps the look),
    `pendingDrop(map, id)` (a refused call: the values go, a held look and a
    grip stay; the same map when none),
    `pendingGrip(map, id, on, now)` (held, the values stay however long the
    thumb rests; let go, they count as asked then), `pendingSettle(
    map, states, now)` (values answered or `PENDING_MS` old dropped — not by time
    while gripped —, a held look `PENDING_MS` after its last hold or drag, a grip
    `GRIP_MS` after it began; the same map when nothing went)
    and `pendingNextExpiry` (when one timer must next run), and `panelColumns` / `sumPower`.
  - `gestures.ts` — the DOM listeners `render.ts` puts on those parts, shared by
    every host, so a host writes no pointer code: a button's pointer down /
    move / up / cancel (pointer capture, the hold timer, `navigator.vibrate`),
    a non-passive `touchmove` that stops the page scrolling once a hold has
    fired (before it a finger scrolls; the button is `touch-action: pan-y`, on a
    panel `none`) and, held, keeps the touch and pointer moves from the page's
    own swipe handlers (`stopPropagation`), the drag's axis taken when the
    hold fires (`shapeOf`: `dimAxis` over the button's rectangle when it fills
    a `.dz-cv-item` or `.dz-cv-cell` — where the fill's container query can
    follow —, else `y`; the page's `direction` for `rtl`), a tap acting on its release (`pointerup`), however long it
    was held — Android sends no click after a long touch — and the click after
    any pointer press suppressed (a keyboard click, `detail` 0, always
    presses), so nothing acts twice; arrow keys dimming, the
    kelvin input mapped to its stop; a held drag, the kelvin input and the arrow
    keys of a button and a stepper sent at most every `SEND_MS` through
    `throttleStep`, with a trailing send of the last value (a send the host
    answers `false`, a speed's 0 mid-drag, is not counted); a strip or the
    warm–cool slider forgets what it sent on a pointer down and on keyboard
    focus (`forgetSent`); a cancelled press sends its last dim; the held look
    asked again every `PENDING_MS / 2` while the finger rests. The stepper's −
    and + press as buttons do (on the release, the click after it not again).
    A press that acted on its release leaves a mark, and two capturing
    listeners on the document while it is kept: a `pointerdown` notes a new
    press, and the first pointer click after the release is judged by
    `ghostClick` and lets the mark go. That one click, if it is the press's own,
    is dropped by every design button (`clickIsGhost`, which the main card's
    `confirm_off` prompt asks too): a page turned or a prompt opened under the
    finger is not pressed by that finger's click, while a person's tap on the
    prompt, 50 ms after it shows, acts. `check:designs`' touch checks run at
    full speed and with the CPU slowed six times (`THROTTLES`). A press counts only while its element is on the page
    and holds the pointer: the hold timer firing for one that does not ends it,
    and a stale press never blocks the next.
  - `tile-look.ts` — `tileLook(tile, columns)`: a design's `tile` block as the tile
    element's style (`--sc-tile-bg`; `--sc-accent` + `--sc-graph-line`, and
    `--sc-accent-glow` for a 6-digit hex only; `--tile-radius`, `padding`,
    `min-height`) and its `span`, clamped 1–4 and to `columns`. Colours through
    `colorValue`, numbers clamped again (`TILE_NUMBERS`, `MAX_TILE_SPAN` in
    validate.ts). The `accent` token never goes to `--sc-accent` (it would name itself).
- `src/designer-ui/` — the second bundle. `index.ts` registers the overlay,
  `designer.ts` is it (lists, New design, the edit bar, the undo history;
  `styles.ts` its CSS), `workbench.ts` is `hdd-dz-workbench` (palette, an inert
  real card with an overlay for drag and drop, outline, breadcrumb) and
  `settings-panel.ts` is `hdd-dz-settings` (also the look: Colour / Background
  swatches, Weight, Show icon, a toggle's Shape, a slider's Thickness; and with no
  part selected the Tile settings — the design's `tile` block, sent as
  `hdd-dz-tile { patch, draft? }`), `preview-pane.ts` is `hdd-dz-preview`
  (the draft on up to four devices of its kind, Pin a device, Live controls) and
  `card-host.ts` mounts the inert card both use and keeps it in step (`mountCard`,
  `NOTICES_OFF`, `syncCard` over a `CardSync`); the
  rest is pure, tested by `npm run test:card`: `shell-model.ts` (list rows, Use on
  choices with `useOnAfter`, the fleet's kinds, `discoverDevices`, `devicesOfKinds`,
  `createFleetCache`, `openChoice`, and where Save and Publish write: `saveKind`,
  `idAfterRefusal`, `unreadSaveTarget`, `publishTarget`, `savedAsNewText`,
  `withNameDraft`; `publishLabel(status, short)` — the list's chip is the short
  word —, `publishedText` (what Publish says), `historyFocusAfter` (where focus
  goes when Undo or Redo disables itself), and the notes `MINE_NOTE`, `DASH_NOTE`,
  `USE_ON_NOTE`, `USE_ON_FIRST`, `BROWSER_ONLY`; for free designs the rows'
  `free` (kinds '', the chip `FREE_CHIP`), `devicesForDesign` (none for a free
  design, which fits no kind, so Use on and `useOnAfter` offer nothing), the rows'
  `where` ("In Special tiles" / "Not shown"), `SPECIAL_BUTTON`, `SPECIAL_BOX`,
  `SPECIAL_FIRST`, `unpublishFreeText(placed)`, and `publishedText`'s `free`), `drop.ts`
  (`dropTarget`), `bench-model.ts` (the workbench's edits, drop boxes, labels,
  `benchConfig`, `previewConfig` — both drop the user's `special_tiles` —; for a
  free design `isFree`, `hasInfoPart`, `benchConfigFree` (a draft with no house
  info part: the user's look, `areas: []` so no device; a draft with one: the
  user's look and card-wide
  filters — `devices`, `areas`, `hidden_devices`, `show_offline` — so house info
  counts the dashboard's fleet; no device tile, by one view, `FREE_BENCH_VIEW`,
  whose `entity_id_pattern` `(?!)` matches nothing and which has `show_special:
  true`; `special_tiles: [{ design: '__draft' }]`), `FREE_BENCH_ID`
  (`special:0`, what hit-testing keys on), `previewConfigFree(config, design, {
  narrow })` (`benchConfigFree`'s, the narrow one without `tile.span`),
  `textShowsChoices(free, current)` and `freeTextNote`,
  `readSensorDeviceName` / `writeSensorDeviceName` (`SENSOR_DEVICE_NAME_KEY`, the
  "Include device name" box, off unless remembered), `FREE_PREVIEW_CAPTION` / `FREE_PREVIEW_NARROW` and `designErrorText` (the line under an
  invalid design's tile: a free design's part that reads a device named, else
  `designErrorLine`)), `model.ts` (immutable tree edits
  by the expander's paths, each ending in `validateDesign` — `finish` first
  drops `own_only: true` from a device design left with no `entity`, so taking
  out the last sensor part is not refused — a failing edit is
  `{ ok: false, reason }`, design unchanged; on a design already invalid an
  edit adding no error is taken (`finish(design, path, before)`), and the shell
  uses the same rule (`invalidEditRefusal`), so bad parts can be removed one at
  a time and a rename or a Tile setting is taken too; `designErrorLine(errors, part?)` counts them and names
  the first in UI words or by its part, never "undo"; `UI_REASONS` rewords a validator
  message that names the format — the block-in-block one, and "nested deeper
  than 12 levels" as "That is too many levels of rows and columns inside each
  other." (`uiReason`; both live in `src/designer/error-words.ts`, re-exported
  here, with `readableError(message)` — the designer's words, else the message
  with every path said as "another part" — which the panel card's error tile
  reads; `designErrorLine` is the line under
  a tile whose design is invalid, never a path); and `updateTile`, the one design-level edit:
  the `tile` block merged, `undefined` keys removed, the block dropped when
  empty), `history.ts` (undo / redo / dirty),
  `palette.ts` (what can be dropped for the chosen devices' roles, `paletteFor(roles)`
  — row, column, a Grid (`{ grid, columns: 2, gap: 8 }` holding the placeholder), a
  Space (`{ spacer, grow: 1 }`), Per channel (`{ each, of: channels }` holding the
  placeholder; offered when a device has more than one channel or any channel role),
  name, room, values, a bar per `BARS` reading (power, brightness, humidity,
  battery, signal at -100–0, cover; `grow: 1`), an icon per `ICONS` role (state,
  battery, signal, online, update), a Label (`{ badge, text: 'Label' }`), switch,
  input button and a slider per slider role (`SLIDERS`: brightness, cover, climate,
  each with `grow: 1`) —, `paletteNote(roles)`, the starter design, a device's
  own sensors (`boundEntityIds`; `deviceSensors` — its `sensor` /
  `binary_sensor` entities with a usable state that no role binds, labelled by
  `entityLabel` (two with one label get the object id after it), `numeric` when
  the state is a number, primary before diagnostic, then by name —; `sensorPart`, the
  value alone, `{ type: 'value', entity }`, no Label with it; `sensorRow(sensor,
  design)`, one sensor with its name as one Row (what "Add with name" adds, and
  each row of `sensorRows(sensors, design)`) — its caption `captionType(design)`
  (a Text on a free design, else a Label, byte for byte as before) and its part
  `entityPart(id, kind)` (a value, or a toggle for `kind` `'toggle'`);
  `sensorItems(sensors, withName, design)`, with `withName` each node the row and
  the sensor on the item as `named` (with `kind` for a switch); `namedSensorText`,
  `entityOwners`, `entityNames`; `entityLabels(device, states, domains,
  fallback)`, `sensorLabels`' naming for any domains, and `READING_DOMAINS`), and
  for a free tile `starterFree(name, 'rows' | 'canvas')` and `paletteFor(roles, {
  free: true })` (Row, Column, Grid, Space — not on a canvas —, Text, Label); and
  `newDesignId` — never `none`; with `accountRead` false four random characters
  after the slug (`_k3qz`, `random` injectable), since the ids to avoid then lack
  the account's), `preview-pick.ts` (which devices to
  preview on; `pickBenchDevice`, the workbench's device — the most channels
  for a design with a per-channel block — and `benchNeedsPick`, when it picks again:
  the device left, or the design gained its first block while the device is still
  the workbench's own choice; a device the user picked stays), `store.ts` (private
  designs: the user's HA storage, then localStorage; `remove` resolves
  `{ gone: false, where }` when a place refused; `create` is a save that refuses
  an id either place holds, read afresh in the store's one-at-a-time chain, and
  answers with the ids held; `listAll` also says whether the
  account was read, and `openChoice` opens a dashboard design unsaved, storing no
  copy, when it was not), `config-ops.ts`
  (publish, unpublish, Use on, `rungIds`, and for a free tile `specialPlaced`,
  `setSpecial` — the designer's one writer of `special_tiles` — and
  `specialViewsNote`) and `phone-tabs.ts`
  (the phone layout's tab rules: `isNarrow` (width below 700, or height below
  500), `sizeAfter` / `narrowAfter` / `isTypingTarget` (the height read as the
  tallest seen at this width, and never a switch on height while typing),
  `tabAfter`, `moreFade`, `tabByKey`, `panelShown`,
  `liveAllowed`, `fieldScrollDelta`; the panels collapsed under the handle:
  `sheetAfter`, `handleGesture`, `SHEET_DRAG`, `SHEET_TAP_SLOP`; and a press on a part in Parts: `partPress`,
  `pressAfterMove`, `pressBlocksScroll`, `pressRelease`, `paletteClickAdds`) and
  `colour.ts` (the colour control:
  `COLOUR_TOKENS`, `parseColour` — empty is the theme default, a token, a hex
  with or without `#` through the validator's `HEX_COLOR`, else "Use a theme
  colour or a hex colour such as #38d9c0." —, `colourKind`, `colourTargets`
  (no Background on the `root` path: the tile's Background is `tile.background`;
  a root that already has a background, from YAML, is offered it so it can be
  changed or cleared), `swatchColour` (what a swatch or the picker may draw: a
  token or a `HEX_COLOR` hex, else nothing — a design opens as it is, and a
  swatch's colour becomes CSS, so `url(…)` there would be fetched) and
  `colourRefusal` (the reason the hex field shows for such a colour),
  `TOKEN_PROPERTY` / `themeColours` (the swatches' real colours; `TOKEN_PROPERTY`
  is `render.ts`'s `TOKEN_VAR` without `var()`, a test keeps them in step) and
  `pickerHex`); `bench-model.ts` also has `weightChoices` and `iconOffered` /
  `iconPatch`, `shapeChoices` (no Pill on an input toggle unless it is one) /
  `shapePatch` (Switch removes `shape`), `breadcrumb` (the workbench's crumbs;
  with nothing selected the one crumb *Tile*) and
  `thicknessChoices`, and for the Tile settings `tileNumberPatch` (the Columns
  rule: rounded, clamped to the validator's ranges, empty clears), `spanColumns`
  (the device's room's columns, else the card's, else 3), `spanNote` and
  `spanBenchNote` (the line under the workbench tile for a width of 2 or more),
  and for the outline's buttons and announcements `removeButton`, `containerName`,
  `addedText`, `movedText` and `removedText` (these, `nodeLabel` and the
  outline take `EntityNames`, so a part reading a fixed entity is named by it:
  "CPU load value"); for parts that read a fixed entity `fixedEntities`,
  `designTie` / `entityOwnersOf` / `tieOf` / `designOwner`, `tiedNote`,
  `previewTieNote`, `pinsTiedText`, `foreignSensorNote`, `readsChoices` and
  `readsNote`; and the layout view's
  `layoutDraft`, `draftHasStandIns`, `layoutMarks`, `isSlotStandIn`, `slotStillThere`,
  `slotAfterAdd`, `slotRefusal` and `readLayoutView` / `writeLayoutView`; and
  Parts' "Add with name" box, `readSensorName` / `writeSensorName`
  (`SENSOR_NAME_KEY`; on unless remembered off — nothing remembered, or a
  storage that cannot be read, is on).
- `src/designer-ui/panel-blanks.ts` — a panel's blanks, uses and pages in the
  designer, pure, tested by `npm run test:card`. Blanks: `blankName(label,
  taken, alsoBack?)` (folded — þ th, ð d, æ ae, accents off —, lower case,
  `blank_` before a digit, never `item` or a reserved name, at most 32, `_2`,
  `_3` … when taken), `addBlank(design, { kind, label?, list? })` (labelled its
  kind's word, `KIND_WORDS`, with none; refused past `MAX_BLANKS`),
  `renameBlank` (the key in its place and every `blank`, `sum` and each `of` on
  every page; refused for a name in use, `BLANK_NAME_WHY`, `item` or a reserved
  one) with `renameBlankInUses` (a use's stale key under the new name
  dropped, so the renamed fill wins), `setBlankLabel`, `setBlankKind`,
  `setBlankList` (a text blank is never made a list, nor a list a text:
  `TEXT_LIST_WHY`; `LIST_KINDS` is every kind but text, what a Repeating block
  offers; a text list from YAML may stop being one) and `removeBlank`, with
  `removeBlankInUses` (its key from every use, in the same edit; refused while `blankReaders` — `blank`, `sum`, `each` and
  `item` readers, with path and page — has one that could not read the result,
  "Lights is read by Button on the main page."; an empty `blanks` removed), each
  through `model.ts`'s `finish`. `readsKinds(part)` (a button light / switch /
  heating / climate / scene, with `effect` a light, `cycle` a switch, `data` a
  scene, a go button none; a stepper climate / heating; a slider a light, `of:
  speed` a switch; a value or bar a sensor; a toggle a light or switch; a text
  or Label a text), `readsBlankChoices(design, part, listOf?)` (the list block's
  item first, "Each item of <label>", then single blanks, a value's sensor lists
  as "Total of <label>") and `readsPatch` (exactly one of `entity` / `blank` /
  `sum`; on a text `text` or `blank`). `repeatPart(name, kind)` (an each over the
  blank, its child reading `item`: a light a dimming button, heating a heat
  button, a thermostat a stepper, a reading a value, a text a text, else a
  button), `REPEAT_SIZE` 12 × 6, `columnsPatch` (1–6, empty clears). Uses
  (`Use`: `{ name, fill }`): `addUse` (unique, case-insensitive; empty "Use N"),
  `renameUse`, `removeUse`, `setFill`, `moveFillItem`, `useNames`, `usesFrom` (a
  stored list read leniently: an entry with a string `name` and a `fill` that is
  absent or a plain object, every other key kept on it; `Use` carries them),
  `usesOut(stored, uses)` (what is saved: the uses, then the stored entries that
  are not one, or a stored value that is not a list, as it was) and `cleanFill` (keys of blanks gone dropped; only
  on the way out, in `panelCardConfig`). `roomFill(hass, area, design)` (by
  kind: a text the room's name; a sensor named or labelled temperature /
  humidity / power — or hiti, raki, afl — its first of that class; a light list
  the room's lights, by id; a sensor list the power sensors on those lights'
  devices; scenes and a thermostat the room's; heating never filled but
  `offered`: every switch, thermostat or boolean in the house named hiti, heat
  or floor; an empty list left out; a single sensor's state a number; nothing
  `offerable` refuses — hidden, disabled, `entity_category` config or
  diagnostic, unavailable or unknown — so a group stays and its hidden members
  go, and the power list is in-room, live and numeric), whose lights skip `leftOutOfRoom` ones (a
  device whose model says Wall Display or whose model id starts SAWD, a `wled`
  entity ending `_main` or named "… Main", a light on a device with a camera).
  `roomDesign(name, screen)` — blanks `title`, `temperature`, `humidity`,
  `power` (list), `lights` (list), `heating` (list); the title 6 × 2, the
  readings 2 × 2 (the power a `sum`), the lights a repeating block of dimming
  buttons down to the last two rows, the heating one on them; on a screen of
  4 rows the heating is one row high and the lights get one, so every row count
  4–48 is valid — and `roomStart`
  (it and a first use named for the panel, filled by `roomFill`; no room, an
  empty fill). Pages: `addPage` (named by `blankName` from the title, never
  `back`; one Back button 12 wide on the last two rows; refused past
  `MAX_PANEL_PAGES`), `renamePageTitle`, `removePage` (refused while
  `pageOpeners` finds a `go` or `more` naming it; a use's fill item with that
  `more` does not refuse it — `fillOpeners(uses, page)` counts them, and
  `pageRemovedText` says how many lose their More box), `pageNames`, `pageTitle`,
  `pageRoot` / `withPageRoot`, `pageView(design, page)` (a page as a design of
  its own: its root the root, the main root in the page's place, so the node
  cap counts each part once; seen again it is the design it came from; `''` or
  a page not there is the design itself), `goChoices` (Nothing, the other
  pages, Back off the main page), `moreChoices(design, on)` (None and the pages
  but `on`), `fillsBox(design, path)` (a part placed on the canvas, or a
  repeating block's only part: where a More box can go) and `opensPatch(node,
  value, entity?)` (a page or Back sets `go` and drops `entity`, `blank`,
  `dim`, `look`, `effect`, `more`, `cycle` and `data`; Nothing on a `go`
  button presses `entity`, refused with none). For the Fill: `KIND_DOMAINS` (what each
  blank kind is filled from: a heating blank a switch, thermostat, boolean or
  light; a scene a scene or script; a text nothing), `kindEntities(states,
  kind)` (those entities by name) and `heatingOffers(hass)`.
- `src/typed.ts` — `typed(value)`, the directive every text and number field of
  Settings, the Blanks panel and the panel card's editor is bound with: it never
  writes a field that has focus unless the bound value itself changed, so a
  state push cannot wipe what is being typed. Imports Lit only, so the card
  bundle (the panel card's editor) takes it without `src/designer-ui/`.
- `src/designer-ui/blanks-panel.ts` — `hdd-dz-blanks` (its fields bound with
  `typed`; `shouldUpdate` draws for a new `hass` only when the entity lists it
  shows — `kindEntitiesMemo` / `heatingOffersMemo` in `panel-blanks.ts`, kept
  while the entities' ids and names are — changed; a refused entity, icon,
  label or name is set back), a panel's **Fill** and
  **Blanks**, a third block in the workbench's side column after Settings (on
  the phone layout the Blanks tab, after Settings: `PANEL_TABS` / `tabsFor`
  in `phone-tabs.ts`; a tile design keeps its four). Fill is for the use
  shown: a text blank's text field, a single blank's entity field (a
  `<datalist>` of `kindEntities`; an id not of the kind refused, "Pick a
  light from the list."), a list blank's items (entity, Name, Icon — an icon
  name or refused —, Up, Down, Remove; Up on the first and Down on the last
  `aria-disabled`, saying why; Add), and a heating list's `heatingOffers`
  unticked. Blanks: a row per blank (label, kind, List, the name, Remove) and
  Add a blank (its label focused). Each change is one `hdd-dz-edit { design,
  uses? }` (a rename carries the uses with the key renamed) or `hdd-dz-uses {
  uses }`, one undo step; a refused one is set back and its reason said in
  `.blanks-why`, emptied first so a repeat is said again. Focus after an
  edit waits for the element to be drawn.
- `src/designer-ui/panel-model.ts` — panels in the designer, pure, tested by
  `npm run test:card`: `PANEL_SCREENS` (the 4" Wall Display 464 × 404, with Home
  Assistant's header 464 × 348, Custom), `screenSide` (a Custom side: whole px,
  clamped to 200–4000 and `note` saying so, text refused with `SCREEN_SIDE_WHY`),
  `starterPanel(name, screen, 'room' | 'blank')` (Room: `roomDesign`, panel-blanks.ts;
  New design's Room picker, `#dz-panel-room` over `panelRooms` — Home
  Assistant's rooms by name — names the room its first use is filled from),
`screenOf` / `screenMissing` (a panel stored
  with no screen, `null` or not two positive numbers is drawn on
  `DEFAULT_SCREEN`, 464 × 404: the workbench, Preview, `panelBenchConfig`,
  `rowsOf` and `canvasRowLimit` read through `screenOf`, and the Panel settings
  say `SCREEN_MISSING` with no screen picked, so any choice sets one),
  `lookOffered` (no Look on a button with `go`), `displayErrorLine`,
  `panelCardConfig(design, use?)` / `panelYaml` (`type:
  custom:hdd-room-panel`, the design, and `fill` only with blanks: each blank
  given, `[]` for a list, `''` else, unless the use's `cleanFill` names it), `screenChangeLosers`
  / `withScreen` / `screenChangeText` (the parts of the main page and every page
  below another screen's last row), `panelPicks` / `panelPaletteItems` /
  `panelPaletteNote`, `panelEntityPart`, `sliderSets`, `digitsPatch`,
  `PANEL_SIZE` (a Value 4 × 2). Panels are stored by `createPanelStore`
  (`store.ts`): `createUserStore` under `PANELS_STORAGE_KEY`, entries with `kind:
  'panel'` whose design has `panel: true` (any other entry there is left where it
  is and not listed, and never written over or removed by an id match: a save
  under its id answers as a refused `create` does and the designer saves under
  a fresh id (`_saveOver`), Delete removes only the record it listed), the name, and `uses` and every other key the entry was
  stored with (`panelRecordExtras`, never `__proto__`, `constructor` or
  `prototype`) carried untouched through a save — `uses` too, unless the
  uses were edited: then `usesOut` (the uses, each with the keys it was stored
  with, and after them any stored entry that is not one, or a `uses` that is
  not a list, kept as it was; the designer shows no use for it until one is
  made). Duplicate is `panelRecordCopy`: every key but the id and name,
  deep-copied (a designer bundle older than this one drops them); listed under *My panels*
  (Open, Duplicate, Delete), never published. The two keys are read and judged
  apart: a panel key that cannot be read makes only panels "account unread"
  (`_panelAccountRead`). Every save picks its store from the kind open when it
  starts (`_storeNew(entry, panel)`), so Duplicate and a save across an await
  never depend on what is open later. `withOwnOnly` hands a panel back.
  Editing one: `isFree` is true for a panel, so the free tile's workbench
  applies (no picker, roles, tied notes or `own_only`; Add from a device, with
  the registry's names), and the edit bar has **Use on a display**
  (`.display-btn`, `USE_ON_DISPLAY`) where Publish stands and no Publish, Use
  on or Show on dashboard: its panel (`#dz-display`, opened and closed as Use
  on's, Escape back to the button) is `panelYaml` of the design as it is now in
  a read-only textarea, `DISPLAY_PASTE`, `DISPLAY_UNSAVED` while there are
  unsaved changes, and Copy — the clipboard, else the text selected and
  `execCommand('copy')` (plain http), else left selected (`DISPLAY_COPIED` /
  `DISPLAY_COPY_MANUAL`, shown only while the YAML is the one copied). An
  invalid design gets `displayErrorLine` above the box (`.display-bad`), the
  YAML still shown. **A display's own panel** (`HddDesigner.open({ hass, panel:
  { design, fill, name? }, onPanel, onClose, returnFocus })`, the panel card's
  editor's Design panel): `_display` set, the design opens straight on the edit
  view under a fresh id with one use, `displayUse(fill)` — "This display"
  (`THIS_DISPLAY`) holding the card's fill, in `_usesOf` like any use, so a
  Fill edit is an undo step —, and the workbench gets `fixedUse` (Shown as is
  the use's name: no New use, Rename or Delete). With no panel design it opens
  New design ("New panel for this display") with only Panel offered and no
  ← Designs (Cancel closes); a Room start with a room fills the use from the
  room, else from the card. The bar (`.display-bar`) has no ← Designs, id,
  Publish or Use on a display: the name, Undo, Redo, the chips ("not applied"
  for unsaved), **Save a copy to My panels** (`.save-copy`, `SAVE_COPY`: a new
  panel, `panelCopy` under a fresh id, create-only, its one use the display's
  fill under the panel's name; no config sent, still unapplied), **Apply**
  where Save stands (`.save.apply`, `APPLY`) and Close; on a phone the name and
  Apply on the first line, Save a copy first on the second. Apply is
  `appliedPanel(design, fill)`: refused while the design has errors
  (`APPLY_INVALID`), else `hdd-designer-panel { design, fill }` with the fill as
  the use holds it (keys of no blank kept: only the panel card's editor's
  Remove takes them out; a blank removed in the designer has taken its key from
  the use already), which `open` hands to `onPanel`. Only when `onPanel` took
  it (it returned anything but `false`; the event's `taken`) is the history
  marked saved and `APPLIED` said, staying open; with no `onPanel`, or `false`
  (the editor left the page), it says `APPLY_UNREACHED` and the work stays
  unapplied, for the leave prompt and the forced-close copy. `_dirty()` there is the
  history's, a name typed, or a panel made by New design not applied yet
  (`_neverApplied`). Close or Escape with unapplied work asks "Apply your
  changes?" — Apply, Discard, Cancel —, and a close nobody was asked about (the
  editor going away, the browser closing the dialog) stores it as a panel of My
  panels, "<name> (unsaved copy)" (`panelCopy(…, true)`), create-only, sending
  nothing. The panel store's records are never touched by Apply. The workbench and Preview mount `hdd-room-panel` by tag through
  `card-host.ts` (`mountCard` / `syncCard` take a `tag`, `PANEL_TAG`; the panel
  card is the card bundle's, never imported) with `panelBenchConfig(design, fill?)` (`{ type,
  design, fill, height }`: the shown use's fill through `cleanFill`, else
  `{}`), inert, at the screen's pixels inside a
  `.panel-frame` sized to `panelScale` (the room's width, and on a phone the
  height left in the sticky block, `_panelRoom`: its `max-height` — with the
  panels collapsed its own height — less its content's height (first line's top
  to last line's foot, and its padding) less the frame's, at least
  `PANEL_MIN_ROOM` 48 px; the lines above — size and 100 %, Shown as, the pages
  and the breadcrumb — are one `.panel-lines` wrapper, `display: contents` when
  wide and wrapping lines on a phone; floored to a
  hundredth, never under 0.01, so a 4000 px screen stays in a phone's column): a CSS `transform: scale()` from the top
  left, so `designRects()` (device id `panel`) gives the scaled rectangles and
  hit-testing is unchanged. The scale is said ("· shown at 92 %", `scaleText`),
  and the **100 %** switch (`#dz-panel-full`) draws it at its own pixels in a
  wrap that scrolls. The canvas edits are `canvas-model.ts`'s with the screen's
  rows as the bottom edge (`canvasRowLimit`; `cellAt` / `boxOf` / `cornerCell`
  take the rows, so cells are `w / 12` × `h / rows`, and the dots follow them;
  `fits` says `PAST_BOTTOM` "That is past the bottom of the panel."), parts
  placed at `PANEL_SIZE`. Parts are `panelPaletteItems(panelPicks(states))`
  (Row, Column, Grid, Text, Label, Value, Bar, Button, Switch, Brightness and
  Warm–cool sliders, Stepper, each reading the first such entity; none of Space,
  Per channel or House info) and Add from a device over
  `createRegistryCache(PANEL_PRESS_DOMAINS)` (`panelFromItems`: a reading a
  value, a light a dimming button, a thermostat a stepper, a scene or script a
  button; a control is the bare part, with no caption; headed Controls). Settings
  on a panel: Button — Reads (`panelReads`, `BUTTON_DOMAINS`; `buttonReadsPatch`
  drops what the new entity does not take), Name, Icon (`iconNamePatch`, refused
  with `ICON_WHY`), Dim on hold (lights), Look, Cycle speeds (fans), **Opens**
  (`#dz-set-opens`: `goChoices` on the page shown, `opensPatch`; a `go` button
  has Name, Icon and Opens alone; Nothing with nothing to press is said in
  `.opens-why`) and, where `fillsBox`, **More box** (`#dz-set-more`,
  `moreChoices`); Slider —
  Reads (`panelReads(…, { of, current })`: what Sets can drive — lights that dim,
  lights with a warm–cool scale, lights with colour for Colour and Saturation,
  fans with speeds… —, the current entity kept; `sliderReadsPatch`), Sets
  (`sliderSets`) and Name (`#dz-set-slider-name`, its caption; empty clears the
  key); Stepper — Reads
  (thermostats); Value — Reads, Decimals (`digitsPatch`, 0–2) and Unit. With
  nothing selected the settings are headed `PANEL_HEADING` (Panel): Screen
  (`hdd-dz-screen`, `withScreen`; refused with the parts that would fall off and
  why, one undo step otherwise), Background and Padding; the outline's and
  breadcrumb's root is Panel (`rootName`), on a page "Page · <title>". **Pages:** a page strip under Shown
  as (`.page-strip`: Main, each page by `pageTitle`, **+ Page** — `addPage`,
  the new page shown). The page shown is the shell's `_page` (not an edit; the
  main page again when another design opens or an undo takes the page away),
  and the workbench gets that page's `pageView` as its `design` and the page
  as `page`: every canvas edit, path, outline and hit-test is the main page's,
  and the shell turns each `hdd-dz-edit` back with `pageView` (an edit marked
  `full` — the Blanks panel, which is given the whole design, and a page added,
  retitled or removed — is the whole design already), keeping the view it was
  handed per design object (`_viewOf`) so the workbench gets back the object
  its edit made; the uses ride with the design as for any edit, and a fill
  edit (uses only) hands the workbench the same view (`_copyOf`), so a chosen
  slot, a drag and the selection hold. On a page with
  nothing selected the settings start with the page's own: Title
  (`hdd-dz-page-title`, `renamePageTitle`) and Remove page
  (`hdd-dz-page-remove`, cancelable: refused with `removePage`'s reason in
  `.page-why`, else the main page shown and `pageRemovedText` said). Blanks, the fill and the uses are
  the design's, shared by every page. Preview draws the whole panel at 100 %,
  scaled to the pane, with Live controls (off: no call) and no pins, and for a
  panel with pages its own strip (Main and the pages): it follows the
  workbench's page, the page pressed is set as the panel card's `page`, and
  with Live controls on a go button or a More box turns the card, which the
  strip follows by `hdd-panel-page`; an edit keeps the page it shows while the
  design still has it. The Reads select's value is bound with `live`, so a
  pick always shows.
- `src/designer-ui/from-device.ts` — a free tile's "Add from a device", pure, tested
  by `npm run test:card`: `allDevices(hass)` (every device not disabled, by name —
  `name_by_user` first —, with its room's name, and whether any entity is on no
  device), `addable(hass, id | null)` (`{ readings, switches, buttons, sliders,
  thermostats }`: `sensor` / `binary_sensor` values and `TOGGLE_ENTITY_DOMAINS`
  toggles with a usable state, `BUTTON_DOMAINS` buttons — a scene or script while
  its state is there and not `unavailable` —, a slider per `sliderKinds(entity,
  st)` over `SLIDER_KINDS` (brightness, warm–cool, colour, saturation, white,
  speed; press.ts's predicates), climates; not disabled, named by `entityLabels`
  — on no device by friendly name or id —, primary before diagnostic, then by
  name; `null` the entities on no device: a registry entry with no device, or a
  state with no entry), `controlItems(list, withName, design, caption)` (Parts
  items `button:<id>`, `slider:<of>:<id>`, `stepper:<id>`: a button, `dim: true`
  on a light that dims; a slider with `style: { grow: 1 }` and, with Add with
  name, `name`; a stepper), `effectChoices` / `scriptDataText` / `cycleOffered`
  (a free button's Effect, script data line and Cycle speeds), `matchDevices` /
  `looseShown` (the search: every typed word inside the folded name or room),
  `captionText` (the label, or "<device> <label>" with Include device name; never
  the device name twice; on no device the label), `fromDeviceItems` (Parts items,
  `entity:<id>`, the row and `named` with Add with name), `readsListFor` (what
  Settings' Reads lists on a free design) and `createRegistryCache()` (`list`,
  `addable` — one entry per device asked —, `names`, `ownerOf`, `deviceName`),
  which keeps every answer as the same object while the registries and states
  it reads are, so a push rebuilds nothing; and the words (`FROM_HEADING`,
  `FIND_LABEL`, `FIND_PLACEHOLDER`, `NOT_ON_DEVICE`, `NO_MATCH`, `NOTHING_HERE`,
  `BACK_LABEL`, `READINGS_HEADING`, `SWITCHES_HEADING`, `BUTTONS_HEADING`,
  `SLIDERS_HEADING`, `THERMOSTATS_HEADING`, `WITH_DEVICE`,
  `WITH_DEVICE_WHY`). It reads `hass.devices` / `entities` / `areas` / `states`
  directly, never the card's discovery.
- `src/designer-ui/house-info-parts.ts` — a free tile's House info in the
  designer, pure, tested by `npm run test:card`: `INFO_NAMES` (each `INFO_KEYS`
  item's English name; a test fails on an item with no name or heading),
  `INFO_GROUPS` (House: lights, switches, covers, doors / windows, locks, alerts,
  power, people, clock, date; System: offline, attention, low batteries, lowest
  battery, updates, devices, Home Assistant version), `INFO_ALERT_KEYS` (added
  with `alert: true`), `infoPart(key)`, `infoItems(withName, design)` (Parts
  items `info:<key>`, group `info`; with Add with name the `sensorRow` row and
  `named` with `part`, which `placeSensorParts` places as the canvas pair),
  `infoLabel` (the item, " in <room>" / " in No room"; `nodeLabel` adds "value" /
  "label"), and Settings' `infoShowsChoices` / `infoShowsPatch` (drops `area`,
  `show` / `max`, `alert` the new item does not take), `infoRoomNames` (the
  card's devices' rooms) / `infoRoomChoices` / `infoRoomPatch` (Whole house no
  key, No room `''`), `INFO_AS_CHOICES` / `infoAsPatch`, `infoNamesPatch` (1–10,
  empty clears) and `infoAlertPatch`; `infoTakesArea`, `infoTakesList`,
  `infoHasNumber` say which settings an item gets.
- `src/designer-ui/canvas-model.ts` — the designer's canvas edits, pure, tested by
  `npm run test:card`, used only when `isCanvas(design)` (a Row / Column design
  takes the paths it always did): `DEFAULT_SIZE` (a kind's size when placed —
  text 8×1, value and Label 4×1, switch 3×2, slider and bar 12×2, icon 2×2, a
  container 6×4, and on a free tile a button 4×3 and a stepper 12×4, and a
  slider 12×3 (`FREE_SIZE`; a device design's slider stays 12×2); `PRESSED`,
  what `tooSmallLine` judges, holds the toggle, slider, button and stepper — a
  stepper by its − and + as drawn, 80 % of its box less the item's inset and
  its 1 px border, and named by its entity through `NarrowTile.names`), `cellAt(rect, point)`, `boxOf`, `fits(design, at, except?)`
  (`TAKEN` "Another part is there.", `PAST_EDGE` "That is past the edge of the
  tile."), `firstFree` (row by row; `FULL` "No free place that size. Make room or
  resize a part."), a new part fitted to the free space: `MIN_SIZE` (the least
  a kind is placed at on its own — text 3×1, value, Label and switch 2×1, icon
  1×1, bar 3×1, button 2×2, stepper 6×2, a container 3×2, a slider 4 wide at its
  default height; `minSizeOf(node, design)`, never above `sizeOf`), `fitFree(design,
  size, min, except?)` (a tap: at the default height each width from the default
  down to the least at its `firstFree`, the highest row winning, then the
  widest, so the default wins whenever it fits as high; only when no width fits
  does the height go down; none is `FULL` — a bar 12 wide goes into the 8 cells
  beside a 4 × 4 button rather than onto the row under it), `fitAt(design, cell,
  size, min)` (a drag from Parts: `dropPlace`'s place when free, else the
  largest box, every width at the default height then each lower height, that
  holds the pointer's cell, is inside the canvas and free — its top row on the
  pointer's and its column nearest the centred one first; none, and the marker
  is red with `fits`' reason for `dropPlace`'s place) and `fittedText` ("Bar
  added at column 5, row 2, 8 wide." — said only when the size is not the
  default; a default-size add says `addedText`), `placePart`, `placeSensorParts` ("Add several…" onto the
  canvas itself: per sensor a Label at the text size, 8 × 1, and its value,
  4 × 1, a row each, the rows together at the first free 12-wide block; refused
  with how many fit by rows or the node cap, or `FULL`; given a `row` — a drag
  of one sensor with "Add with name" — the rows start there, refused with
  `fits`' reason; `SENSOR_PAIR_SIZE`, 12 × 1, is that drag's marker — `pairSize(kind)`
  gives it, or 12 × 2 for a switch, whose toggle keeps its own 3 × 2 at column 9;
  on a free design the caption is a Text (`captionType`)), `movePartTo` (the same place returns the same
  design: no undo step), `nudge` / `canvasPartMove` / `canvasMoveButtons` (one
  cell left, right, up or down; Out of a container on the canvas lands at
  `firstFree`), `canvasMove` (a part dropped on a container on the canvas goes in,
  losing `at`), `canvasDelete`, `readingOrder` / `canvasOutline`, `movedToText`
  ("Name moved to column 3, row 1") and `atNumberPatch` (Settings' Column / Row,
  clamped so the part stays inside; sent as a cancelable `hdd-dz-place`, the
  field set back on a refusal). Resizing: `resizeFrom(at, corner, cell)` (the
  opposite corner fixed, least 1 × 1, inside the columns and rows), `cornerCell`
  (the grid line nearest a dragged corner, so it snaps at half a cell),
  `resizePart` (a part placed on the canvas only; its own size is the same
  design), `resizeBy` (Shift+arrows, the top left kept; "It is already one cell
  wide." / "…high."), `atSizePatch` (Width / Height, the same event) and
  `sizedText` ("Name is now 6 wide, 2 high"). The advice: `tooSmallLine(design,
  path, { tileWidth = NARROW_TILE, channels })` — a switch or slider on the canvas,
  or a container on it holding one, drawn under `PRESS_MIN` (24 px) high on a
  150 px tile ("On a tile this narrow, Switch is 16 px high: hard to press."), the
  cell from `canvasCellPx` (the tile's 1 px border and 13 px padding or
  `tile.padding`, and the canvas's own padding, taken off; a config's `tile_size`
  is not seen, about 1.3 px on a two-cell switch). It judges the control as the
  card draws it: a toggle placed on the canvas is `min(H, W × a / b)` of its box
  less the item's 8 % inset, `a` × `b` from `TOGGLE_RATIO` (the `.dz-toggle` em
  sizes in `src/styles/designer.ts`: switch 1.3 × 2.4, Round button 2.2 × 2.2,
  Pill 1.7 × 3.2); a slider, or a control inside a box, is the box's height; a Per
  channel box's height is divided by the channel count of the device the narrow
  tile shows ("…for each channel"). `tooSmallLines` gives up to three in reading
  order, which Preview shows as a plain `.note.prev-small` under its 150 px tile —
  never under the workbench tile. New design's third start is `starterCanvas(roles)`
  in `palette.ts`, and `paletteFor(roles, { canvas: true })` drops Space. The
  workbench on a canvas: cell dots drawn over the tile (in the overlay) and 48 px
  of room under it, a box per placed part computed from `at` (the drawn element
  can be smaller), an amber `.marker.cells` of the part's size (`.refused`, red,
  with the reason under the tile and no drop), the place from `dropPlace(cell,
  size, grab?)` — a palette part (or one leaving a container) centred on the
  pointer's column, a moved part keeping the cell it was picked up by
  (`grabOffset`, taken in cells at the press, so a scroll mid-drag cannot shift
  it), either clamped into the 12 columns and below row 1, so only another part
  or the last row refuses —, no Show layout and no layout draft, and Alt+Arrow on
  a part one cell. The selected canvas part has four `.handle`s (aria-hidden,
  pointer only, not focusable). Each one's press area is `handleHitBox(box,
  corner, size)`: centred on its corner, `HANDLE_HIT` (24 px) or
  `HANDLE_HIT_COARSE` (28 px, phone layout or a coarse pointer) across outward,
  but reaching into the part by at most a quarter of its width and of its height,
  so the middle half of any part, a 1 × 1 one included, always moves it and a
  neighbour's centre selects the neighbour. A press starts `_resizing` (never a
  move), the outline follows the last size `fits` allows, a refused size is said
  once, the release is one `resizePart`. Escape, pointercancel, a lost capture,
  a change of `design` (an undo mid-drag) or of the selection, and the
  workbench leaving the page end it with no edit; a handle that left the page
  (its lostpointercapture reaches only the document, where a capturing listener
  takes it) ends it too, and `_press` starts nothing while one is held, so a
  second finger on the tile moves no part. With focus on the overlay or the
  selected part's outline row (`arrowKeyHere`), a plain arrow is `nudge` and
  Shift+arrow `resizeBy`; elsewhere arrows are left alone. Preview draws a canvas
  design on a second inert card too (`.prev-narrow-host`, `benchConfig` on the
  first shown device, never live), its host width corrected until the card's
  `.tile` measures 150 px; a Row / Column design has none. A tap adds into a selected Row, Column, Grid or Per channel
  block (or after a selected part in one), else at `fitFree` (the Repeating
  block, "Add several…" and a sensor with its name keep their own places); a
  part dragged from Parts takes `fitAt`'s shape (a sensor with its name keeps
  its 12 × 1 marker), and a part moved, from the canvas or out of a container,
  keeps its size. Out on a fresh
  container's placeholder says `PLACEHOLDER_STAYS`, as on any design.
  `missingFor` walks a canvas's children (a canvas is not in `CONTAINERS`, which
  drives drop boxes and the outline). Settings hides Size and Grow on canvas parts.
- **A panel's uses ride in the undo history with its design.** The shell keeps
  a `WeakMap` from each design object it holds to that step's uses; a uses
  edit pushes a shallow copy of the design mapped to the new uses, so Undo,
  Redo, the unsaved state, Save, the leave prompt and a forced close treat a
  fill edit as any edit. The use shown is the shell's (`_useIdx`, clamped to
  the uses), and choosing one is no edit. The workbench's top line has **Shown
  as** (`#dz-use`: the uses by name, No use with none, New use…), Rename and
  Delete (asked first, Escape keeps it); New use asks a name and From (Empty, or
  a room by `panelRooms`, filled by `roomFill`) and `addUse`s it, shown;
  `renameUse` refusals said under the tile. With blanks and no use the line
  under the tile is "Blanks are empty. Make a use to fill them." (`BLANKS_EMPTY`).
  Parts on a panel ends with **Repeating block**: added at once over the one
  list blank, else a picker (no list: a kind, making a list blank labelled
  "Lights" and so on, in the same edit; several: which), placed at
  `firstFree` at `REPEAT_SIZE`. Its settings are Repeats (the list blanks)
  and Columns (`columnsPatch`); `nodeLabel` names it "Repeating block". A
  part's Reads on a panel (`#dz-set-reads-how`) is This entity… (Own text on a
  Text or Label), Each item of the list it repeats inside, A blank, a value's
  Total of a list (`readsBlankChoices`) and New blank… (`hdd-dz-new-blank`:
  `addBlank` of the part's first kind labelled after it, and the part reading
  it, one edit), each a `readsPatch`; an entity is then picked in Entity. Use on
  a display has `#dz-display-use` (absent with no uses), the YAML for that use
  and "For <use>. Paste it…". Duplicate copies the uses.
- `src/room-panel.ts` — `custom:hdd-room-panel`, the panel card: one room on
  one small wall display, a host of the design engine. `setConfig` throws only
  for a config that is not an object; `panelSource` gives the design and fill
  (or the old config converted), `compiledFor` checks it, and render is
  `expandFree(compiled, states, { fill, pending, labels, entityName })` and
  `renderDesign(…, actions, 'panel')`, or an error tile in words, never a path
  (no design: `room.no_design`; not a panel: `room.not_panel`; an invalid
  panel: its name, `room.invalid` and its first error as `readableError` says
  it; a throw). A `language`
  that is not a string is Home Assistant's. Its `DesignActions` are the main card's free-tile ones
  without `confirm_off` (#89 had none): every call through `_call`, nothing
  while `inert`, a refused call dropping its pending values (`pendingDrop`), a
  toggle only on a `TOGGLE_ENTITY_DOMAINS` entity, the white over the pending
  colour; pending kept with
  `pendingAsk` / `pendingHold` / `pendingSettle` and one timer at
  `pendingNextExpiry`, settled on each new `hass` and when it is attached again
  (a value asked while off the page then gets its expiry), cleared on disconnect and by
  a `MutationObserver` when it turns `inert`. `shouldUpdate` redraws for any
  change but `hass`, a new language, or a change to an entity `watchedIds`
  names. The box is `panelHeight(config.height, innerHeight, top)`, measured on
  resize, orientation change, a frame and 600 ms after it is attached, and by a
  `ResizeObserver` on its parent and the `visualViewport`'s resize (no polling); the
  design's `tile.background` and `padding` (4 px when unset) go on it, with
  #89's palette as `--sc-*` variables. `getStubConfig(hass)` is `stubConfig`,
  the card picker entry is `pickerEntry(tag)`, and the element is defined under
  `ROOM_TAG_DEFAULT` unless the build set `__ROOM_TAG__` (`ROOM_TAG`, above);
  `designRects()` as the main card's (the shown page's parts, paths
  `pages.<name>.root.children.N`). The measuring frame and timer are
  cancelled on disconnect. The page shown (`_page`, `''` the main one) is
  local state: a go button or More box turns it (never on an inert card, and
  calling nothing), and it returns to the main page on `setConfig`, on
  disconnect and reconnect, and after `PAGE_IDLE_MS` with no pointer or key on
  the card (one timer, re-armed by capture listeners, cleared on disconnect).
  The public `page` (the designer's) turns to a page at once (an unknown one is
  the main page); once it has been set, while the card is `inert` that page
  holds (`_held`): `setConfig`, reconnecting and the idle timer leave it, and
  turning `inert` off makes it a display again, idle timer and all, its page
  then turned by a press or the idle timer as a display's, and a new config
  keeps the page shown while the design has it (an edit in the designer with
  Live controls on). A card never given `page` — a display — is exactly as above. Every turn dispatches
  `hdd-panel-page` (`detail: { page }`, not bubbling).
- `src/room-panel-logic.ts` — the panel card's pure half, tested by `npm run
  test:card`: `panelSource` (a `design` wins over the old keys, a `fill` that
  is not an object is `{}`; the old keys alone are converted; neither is
  `{ error: 'none' }`), `legacyToDesign(config)` → `{ design, fill }` (never
  throws, always valid: the header as one `row` part 3 rows high — the title
  blank growing (`size: l`), so the readings sit at the right: temperature
  `digits: 1` `unit: '°'` and humidity `digits: 0` `unit: '%'`, grey `#b4bcc4` at `size: m`,
  and the watts, teal `#38d9c0` at `size: xl`, a `sum` over a `power` list blank
  of every row's `power` (a list too), once each —, the lights an `each` over a
  `lights` list blank of dimming buttons in `panelColumns` columns, per light a
  `scenes_<n>` scene list as an `each` (`sceneColumns`: up to four in a row,
  more as two rows, six as three columns) and a warm–cool `slider` on the fixed
  light, then per heating row a `heating_<n>` blank, a climate a stepper and
  anything else a button with `look: heat`; names and icons in the fill; lists
  of one row read as lists, at most `LEGACY_MAX_ITEMS` (40) each; a light or
  heating row of a kind a button cannot press is kept (the expander draws it
  offline); 40 blanks served heating first. Rows in the `LEGACY_ROWS` (30) of
  a screen 464 wide and 30 square cells high (`LEGACY_SCREEN` 464 × 404 gives
  the proportions; a row is about 13.5 px of 404): header 3 (#89's 40 px), a
  scene line 5 (its 58 px button), the strip 4 (44 px), a heating button's row
  6 (its 60 px still at 348 px high) and a thermostat's 5, the lights taking what is left; while a line of
  lights would get less than 4 rows (two columns or fewer) or 6, the scene,
  strip and heating rows step down to 5 / 4 / 5, 5 / 4 / 4, then 4 / 3 / 4
  (`STEPS`); past that the screen gets more rows, up to 48;
  past that the parts under the lights go 2, 3 or 4 a row, 3 rows high, the last
  left out; a config's `pages` passed through as written and a light's `more`
  kept only for a page it has), `watchedIds(design, fill, page?)` (the page
  shown — the main one when absent or undeclared — and the fill; a page not
  shown is not watched), `goPage(design, to)` (a declared page, else `''`, the
  main one), `PAGE_IDLE_MS` 60000, `fillNames(fill)`,
  `panelHeight` (a number or a string of px, `"350px"`; `PANEL_MIN_HEIGHT` 240
  when measured), `panelSource` (a `design` of `null` is no design),
  `ROOM_TAG_DEFAULT`, `pickerEntry(tag)` and `stubConfig(states, tag)`.
- `src/room-panel-editor-logic.ts` — the panel card's editor's pure half,
  tested by `npm run test:card`: `editorState(config)` (`design` — a valid
  panel, its name and screen "464 × 404" —, `invalid` — its name and the first
  error, or `room.not_panel` in English —, `legacy` — #89's keys and no
  design —, `empty`; never throws), `blankRows(design, fill)` (one row per
  declared blank of a known kind in the design's order: name, label or the
  name, kind, list, a single blank's value — an id, a text blank's words, a
  number as its text, an item object's `entity` — or a list's items `{ entity,
  name?, icon? }` (a text list's `{ entity: '', text }`), one item alone a list
  of one, an item the display cannot use kept in its place as `odd` — so an
  edit moves no item and only Remove takes one out —; fill keys the design does
  not declare are `strays`, never dropped by reading), the edits `setBlank`,
  `addItem` (words on a text list), `setItemText`, `removeItem`, `moveItem`,
  `setItemName` / `setItemIcon` (entity items only), `removeStrays`, `convertLegacy` (`legacyToDesign`'s design and
  fill after `type`, every other key after them in order, #89's keys and `pages`
  gone), `withDesign`, `setHeight` (`parseHeight` — a whole number, with or
  without `px`, as `panelHeight` reads it —, `HEIGHT_WHY`; written as a number)
  and
  `setLanguage` — each a new config with every other key, unknown ones included,
  in its place; an emptied blank's key removed, an emptied `fill` kept as `{}`, a
  list written as a list (a bare id for an item with nothing else), other keys
  on an item (`more`) kept; a no-op `moveItem` / out-of-range edit the same
  config; `setBlank` on a single blank given the entity its item already has
  keeps the item, name and icon, as the same config, and a new entity is a bare
  id; `addItem` with a kind refuses another domain —, `kindDomains(kind)`
  (`BLANK_KIND_DOMAINS` in validate.ts, the one table the designer's Fill reads
  as `KIND_DOMAINS`), `wrongDomain(kind, id)` ("Only light entities go here,
  such as light.stofa_loft."; `''` for a domain the kind takes, words, an unknown
  kind), `heightShown` (a stored `"350px"` as 350), `listNote(n)` (past
  `MAX_FILL_ITEMS`, "The display draws the first 40 of these 41.") and
  `isEntityId` (`ENTITY_ID`).
- `src/room-panel-editor.ts` — `hdd-room-panel-editor` (the card's tag and
  `-editor` under a `ROOM_TAG` build; its text fields bound with `typed`, and
  the designer's close puts focus on the Design panel button drawn now when the
  one that opened it has gone), what the panel card's
  `getConfigElement()` returns: Home Assistant's edit dialog shows it in place
  of YAML. Defined by the card's bundle beside the card, behind its own define
  guard. `setConfig` never throws; each edit is one of the pure functions above
  and goes out as one `config-changed` (`{ config }`, bubbling, composed), never
  for a config equal to the one held (compared as JSON). Drawn with the theme's
  variables (`--primary-text-color`, `--card-background-color`…), not the
  panel's palette, fields 40 px high in a box under 500 px wide (a container
  query). Four bodies by `editorState`: the design (`.pname` · `.screen`, Fill
  with a `[data-blank]` row per blank — a single entity blank is
  `ha-entity-picker` with `includeDomains` when the page defines it, else a text
  field `#hdd-b-<name>` with a `datalist` `hdd-dl-<kind>` of that kind's
  entities; a text blank a text field; a list its `li.item`s with Name, Icon, Up,
  Down and Remove (a text list: Words), then an Add field `#hdd-add-<name>`
  taking Enter and an Add button —, a refused id or icon said under the row
  (`#hdd-why-<name>`, `ID_WHY`, `ICON_WHY`, `wrongDomain`'s line) with nothing
  written and the field — a text field or the picker, whose `.value` is bound
  with `live` — set back to the stored value; both pickers' `value-changed`
  stopped at the editor; a list past 40 items with `listNote` under it
  (`.list-cap`); Up on the
  first and Down on the last `aria-disabled` saying why, focus following a
  moved item and going to Add after a Remove; the strays under "Not used by
  this design" with one Remove (the display reads none of them; they stay,
  through the designer's Apply too, until Remove); Language — Home Assistant's, English,
  Íslenska — and Height, empty for automatic, `heightShown`); an invalid design (its name and
  first error, `role="alert"`); the earlier room settings (a paragraph and
  Convert to a design, which asks in the editor — Convert / Cancel, focus on
  Cancel, never `window.confirm`); no design ("This panel has no design
  yet."). It never loads `ha-entity-picker`: `customElements.whenDefined`
  redraws it with pickers once Home Assistant defines it. The design, invalid
  and empty bodies have **Design panel** (`.design-panel`): `loadDesigner(
  cardUrl())` as the main editor's Design tiles, a failure said under it
  (`.load-why`, the main editor's words) and tried again on the next press;
  pressed with no `hass` yet, `NO_HASS_WHY` there and nothing opens. After the
  load it asks again whether a designer is open and whether the editor is still
  on the page, so two presses during a slow first load open one designer and a
  load ending after the editor left opens none; then `HddDesigner.open` with
  `panel` (the config's `design`, none for the empty body, and its `fill`) and
  `onPanel` emitting `withDesign(config, design, fill)` — one
  `config-changed` — and returning `false` once the editor is off the page.
  Where `cardUrl()` finds nothing (the stand-alone `npm run build:room` file,
  which has no designer beside it) the button is not drawn: one line,
  `DESIGNER_ELSEWHERE` (`.designer-elsewhere`), says Design panel comes with the
  card's own bundle. `hass` is an accessor: every new one goes to an open
  designer and to the pickers, and the editor draws again only when the entity
  ids (`hass.states`' keys), `hass.entities` or the language changed; the sorted
  entity lists are kept per kind until then, and each kind's `includeDomains`
  is one array. Its `disconnectedCallback` closes an
  open designer, which stores unapplied work as an unsaved copy.
- `src/styles/designer.ts` — the `dz-` CSS block and the token → palette-variable map
  (`TOKEN_VAR` in `render.ts` is its twin; keep them in step).
- `src/helpers.ts` — discovery (`getAllDevices`, `DEFAULT_EXCLUDE_INTEGRATIONS`,
  `deviceInUniversalScope`, `DiscoveryStats`), the `ProfileProvider` registry
  behind `getDeviceProfile`, `ALL_PROFILES` / `ALL_DEVICE_DOMAINS` (the pill
  vocabularies), defaults, `migrateConfig`.
- `src/tiles/` — one render fn per tile style (`power-monitor`, `light-control`,
  `climate-control`, `cover-control`, `sensor-card`, `input-control` for the i3/i4
  keypad, `scene-button`, `block-tile` for the `default` adaptive tile) +
  `delegated-control.ts` (native HA controls for long-tail domains) +
  `tile-context.ts` (`TileCtx`) + `tile-parts.ts` (shared fragments: name row,
  input channel row, input action button, effect picker, and `chipsInHeader()` —
  the one predicate for the opt-in header_chips placement, so power-monitor and
  sensor-card can never disagree about when chips move into the name row).
- `scripts/fixtures/` — real device rows for detection tests, plus the expected
  results. Data, not code; regenerate rather than hand-edit, except for the `why`
  notes, which are the part a machine cannot recreate. Also
  `designs-on-baseline.json` and `designs-before-panels.json`, and
  `room-panel-first.js`, #89's card bundle for `check:designs -- on` — never
  rebuilt. `check:docs`' id and host scan skips the fixtures; its host scan
  reads that bundle too.
- `src/palette.ts` — the theme picker's 🎲 / ✨ rolls: a random preset, or a
  palette generated from a random hue with WCAG floors enforced per colour. Pure
  (no DOM/hass), tested by `npm run test:palette`.
- `src/help.ts` — the ? Help content, and the source `docs/GUIDE.md` is generated
  from. Edit here, never the markdown.
- `src/detail/detail-sheet.ts` — the expandable per-device panel.
- `src/styles/` — Lit css blocks (`main.ts`, `tiles.ts`, `detail.ts`).
- `themes.ts`, `anim-icons.ts`, `fonts.ts` (bundled offline @font-face).
- `build_skill.py` — packs `.claude/skills/ha-device-dashboard-dev/` into `dist-skill/ha-device-dashboard-dev.skill` (or `--out <dir>`)
  for upload to claude.ai.

## Load-bearing facts / gotchas

- **Discovery has two modes, and the default is narrow.** `getAllDevices` keys off
  `config.mode`. Unset or `'shelly'` keeps only entities whose platform is
  `shelly` or `bthome`, and drops a BTHome device whose manufacturer is not
  Shelly (Tuya, generic BLE). Nothing else applies in that mode. `'universal'`
  walks the whole entity registry and filters it three ways, all universal-only:
  - **Integration deny-list.** `DEFAULT_EXCLUDE_INTEGRATIONS` (`mobile_app`,
    `browser_mod`, `hassio`, `systemmonitor`, `backup`, `sun`, `nws`, and the
    router platforms `netgear`, `tplink_router`, `huawei_lte`, `huawei_ont`,
    `asuswrt`, `fritzbox_tools`, `fritz`) plus the user's `exclude_integrations`,
    matched case-insensitively per entity platform. `include_integrations` is a
    force-include that wins over both lists — the opposite of domains.
  - **Domains.** `exclude_domains` drops an entity's domain outright;
    `include_domains`, when set, keeps only those. Excluded wins on a clash.
    Both are applied inside `DEVICE_DOMAINS` (21 domains; `device_tracker` is
    never discovered).
  - **Scope**, after the merge passes, per device: `deviceInUniversalScope`.
    `all` keeps everything; `controllable` keeps devices with a *primary*
    entity in `CONTROLLABLE_DOMAINS`; `devices` (the default) additionally
    keeps devices with a primary `sensor` / `binary_sensor` carrying a
    recognised `device_class`. That is what drops routers, PCs and browsers.

  In Shelly mode all those sets are `null`, so the checks are genuine no-ops
  rather than a second code path. Drops are counted per *device* into
  `DiscoveryStats` (a device counts as hidden only when none of its entities
  survived), and `_renderDiscoveryNotice` turns that into the dismissible
  "N devices are not shown: … by integration, … by scope" line, or "N more
  devices are in Home Assistant but not on this card" in Shelly mode. Most
  "device is missing" reports are just Shelly mode. The editor's Discovery
  section (Rooms & devices tab) only exposes mode, scope and the two
  hide-checklists; `include_integrations` / `include_domains` are YAML-only.
- **Mode gates breadth, never detection.** `getDeviceProfile` dispatches through
  `PROFILE_PROVIDERS` most-specific-first: `ShellyProvider` matches
  `device.isShelly` (manufacturer contains "shelly", or platform `shelly`) and
  runs the model-string reclassification plus `detectShellyGen`; `GenericProvider`
  matches everything else, classifies by domain only, reports gen `'other'` and
  uses vendor-neutral labels ("Switch", "Climate" instead of "Relay", "TRV").
  So a Shelly in universal mode is detected exactly as in Shelly mode, and the
  `test:detection` fixtures cover both providers.
- **A Shelly entity always wins the device's `integration` field.** In universal
  mode several integrations (routers, `device_pulse`) can attach entities to the
  same HA device; without that rule `integration` would keep whichever platform
  was seen first.
- **Two merge passes collapse duplicate registry rows.** First `via_device_id` +
  same config-URL host folds per-channel sub-devices into their parent. Then a
  hardware-identity pass folds *siblings* that describe one physical unit — same
  MAC connection or an identical `identifiers` entry. That second pass exists
  because some integrations (`device_pulse`) register a shadow device per real
  device instead of attaching entities to it, which showed up as two tiles per
  device in universal mode. Survivor = has a config URL, then Shelly, then most
  entities. The first pass's "child has no config URL, same integration" shape
  is restricted to Shelly children on purpose: in universal mode it also
  describes every Hue / ZHA / deCONZ bulb behind its bridge, and merging those
  would collapse a whole hub into one tile.
- **The card can embed other Lovelace cards** — `header_cards`, `footer_cards` and
  per-room `area_cards`. `delegate_controls` additionally renders native HA
  controls for long-tail domains (lock/media/fan/vacuum) via
  `src/tiles/delegated-control.ts`; it's off by default because each embeds a
  native tile element, which costs real render time on large media fleets.
- **A view is what its pills select, minus `exclude_devices`.** `ViewFilter` is
  applied by `applyViewFilter()` in `src/view-filter.ts` — the *only*
  implementation; the card renders through it and the editor's "n/total" count
  on each view card calls the same function, because the two used to be
  separate copies of the same gates and drifted. Gate order: `profiles` →
  `domains` (any entity's domain) → `integrations` (case-insensitive platform)
  → `areas` (case-insensitive name) → legacy `devices` → `exclude_devices` →
  `entity_id_pattern` (an invalid regex filters nothing rather than throwing).
  Every gate is an AND; inside a list values are OR-ed; an absent or empty list
  is no gate at all. That last rule is the promise the editor's "All" button
  makes, and it only holds because the pill vocabularies derive from the source
  — `ALL_PROFILES` (the 15 `PROFILE_LABELS` keys) and `ALL_DEVICE_DOMAINS` (the
  21 `DEVICE_DOMAINS`). The hand-written lists they replaced had 12 and 10, so
  "everything ticked" silently excluded lock/media/generic devices; a test now
  asserts every pill ticked matches exactly what no filter matches. Integration
  pills only render when the fleet spans two or more integrations, each labelled
  via `getIntegrationLabel` with its device count. Three traps it now names:
  - **`filter.devices` is legacy.** It was an *include* list that ANDed with
    every other gate, so "add these two roomless devices" narrowed the view to
    nothing. The editor no longer offers it and `migrateConfig` strips it from a
    saved config (widening the view to what its pills select); hand-written YAML
    is honoured at runtime until the next save.
  - **A list of rooms excludes devices with no room.** The card matches
    `(d.area ?? '')`, so the unassigned bucket's key is `NO_AREA = ''` and it
    must be in `filter.areas` to be included. The Views tab builds its room pills
    with `areaKeyUniverse` over *all* discovered devices, so a "No Room" pill
    exists whenever anything is unassigned — the same v1.4.1 fix as the Rooms
    tab, one layer over.
  - **An empty view explains itself.** `applyViewFilter` takes a `trace` of
    what each gate removed; `_renderEmptyView` names the gate that took the last
    device (`emptiedBy`), adds the No Room hint when `missesNoRoom` applies, and
    says that filters AND. It used to render a blank page.
- **Needs attention groups by integration, and one can be muted.** `attentionItems`
  (offline → alert → battery → update, worst first) is split by
  `groupAttention` into per-integration groups ordered by worst kind, then size;
  a single-integration fleet still renders flat. `attention_muted_integrations`
  (per slug, case-insensitive) goes through `splitMuted`: muted groups are
  *listed at the foot with their counts*, not dropped, and the header count
  excludes them — a setting you cannot see is a setting you cannot undo. Muting
  writes config, so the 🔔/🔕 toggle on a group header only renders in the edit
  dialog's preview and fires its own `hdd-attention-mute` window event (not a
  third payload shape on `hdd-editor-goto`); the editor's Needs attention
  section also lists the integrations producing rows, with counts. Two
  integrations sharing a friendly label ("Spotify") fall back to their slugs so
  a mute is unambiguous. The firmware spread is `firmwareByIntegration`: one
  "newest" per integration (cross-vendor version strings are not comparable —
  a mixed fleet once crowned "BTHome BLE v2"), integrations on a single version
  are omitted, and muted integrations drop out of it too.
- **Three family ladders, not one cascade.** Every visual option belongs to a
  family and the family fixes the layers — this replaced five ragged ladders that
  could not be stated as a rule:
  - **Tile** — device → type → room → view → card. theme, colour, tile style +
    variant, blocks, chips, elements, graphs, energy window, tile design.
  - **Container** — room → view → card. columns, tile size, gap. No device layer:
    a grid needs something to hold it, and one device has no column count.
  - **Card chrome** — view → card. header, card surface, typography. No room
    layer: a room does not contain the card's header.

  Saved looks (`custom_styles`, `style_presets`) are not a rung — they sit between
  view and card as a side ladder. All of it comes from config (YAML) — the editor
  is the single source of truth. (There used to be a viewer-local in-view
  Customize layer on top via `localStorage`; it was removed because it silently
  shadowed the config, and could return later as an opt-in advanced feature.)
- **The editor's Design tab is scope-first** and replaced Card & Theme, Device
  styling and Header. Their section *bodies* still live in the registry
  (`_globalSectionDescriptors`); Design renders them at Global scope. One editor
  per key — do not add a second front-end for a setting that already has one.
- **Every cascade lives in `src/cascade.ts`, as pure functions.** The card's
  `_blockLayout` / `_sensorSelection` / `_showGraphs` / `_energyPeriod` are thin
  wrappers: each builds the input (`_cascade()`) and calls one resolver, and the
  tile render calls `cascade.rawTileStyle` and `cascade.elementVisible` (its
  `showEl`) the same way. They were methods until
  the renderer and the editor drifted apart unnoticed; pure functions are testable
  (`npm run test:card`). Each function documents which family it belongs to, and
  the family is the layer set — if you find yourself adding a layer to one option
  only, you are re-creating the ragged ladders that were removed.
- **`EDITOR_LAYOUT` is only load-bearing for tabs with no bespoke body.** Graphs &
  Sensors renders from the spec; `devices`, `views` and `design` render their own
  markup and ignore the section list. Adding a section to the spec for one of
  those documents an intention and renders nothing — which is exactly how "What
  counts as a light" disappeared for one build during the Design migration. Render
  it explicitly in the tab body as well.
- **Blocks resolve in exactly one place — `cascade.blockLayout()`.** The renderer and the
  editor's Customize panel used to each have their own cascade; they disagreed whenever
  `profile_styles` / `custom_styles` / `style_presets` set a layout, so the panel
  rebased a toggle onto a layout that wasn't in force. Order is device → profile →
  room → view → custom style → style preset (the `'default'` key, hardcoded — the
  other resolvers use `effectiveStyle`) → global → profile default: a *saved
  style's* layout outranks the global one, since the global is the least specific
  thing there is.
- **`profile_styles` is `ProfileStyle`, not `DeviceStyle`** — only theme, color,
  tile_style, power_monitor_variant, tile_layout, sensors, show_graphs, elements,
  energy_period and design are read at the per-type layer. Widening it means teaching the
  matching resolver first.
- **Elements can be default-off.** `STYLE_ELEMENTS` entries may carry `def: false`
  (opt-in placements — `header_chips`, "Chips in the name row", on power-monitor
  and sensor-card). `cascade.elementDefault()` is the only reader of that flag;
  renderers call `showEl(id)` with no literal, so a call site cannot flip the
  default. "Unset elements are shown" is therefore no longer universally true.
- **Global element toggles live in `style_presets[<style>].elements`** — there is
  no top-level `elements` config key, and the cascade never reads one. The editor
  routes the `elements` key through `_setGlobalElements` at Global scope, and
  `migrateConfig` relocates a stray top-level key into the right preset. Note the
  element id `header_chips` is unrelated to the top-level `header_chips` (fleet
  header chips) and `area_styles[room].header_chips` (room-header chips) keys —
  same string, three meanings.
- **Room scope has a fourth block: "Room chrome — this room only"**
  (`_renderRoomChromeBody`): backdrop photo, tile gap, tile/room-block colours,
  room header colours, per-room header chips, button shapes — AreaStyle keys that
  exist once per room, no ladder. It is the pruned survivor of the retired Rooms
  styling panel; everything with a ladder stayed in the family rows above it.
- **The card and editor talk over the `hdd-editor-goto` window event.** A tile tap
  in the edit-dialog preview dispatches `{device}` (cancelable — the editor
  preventDefault()s; with no listener the tap falls back to the detail sheet), and
  the delegate and discovery notices dispatch `{tab, section, flash}`. Jumping to
  a `design-*` registry section re-bases the scope to Global transiently and
  opens the `design-panel` ancestor accordion. Telling the two payloads apart by
  which fields are present is on the roadmap as a thing to stop doing — which is
  why the attention mute got its own `hdd-attention-mute` event rather than a
  third shape here.
- **Input actions run on the screen, never on the wall.** An input channel is a
  `button` (event entity) or a `switch` (steady binary_sensor); an input paired to
  an output on its own device (`pairedOutput` in `helpers.ts`) toggles it with no
  config. Input-only hardware (i3/i4/UNI) gets what `input_actions` says: `toggle`
  / `perform-action` / `more-info` drive targets directly, and `press` replays the
  physical push by firing `shelly.click` (device_id, 1-based button number, click
  type) so existing Shelly *device-trigger* automations run unchanged. The button
  number comes from the registry unique_id via `config/entity_registry/get`
  (`shellyInputChannel`) because a renamed input's entity id no longer says which
  button it is; Gen2+ ids are 0-based, Gen1 are 1-based. That generation comes
  from `detectShellyGen`, which asks the integration before guessing: the
  registry's `hw_version` (`gen1`/`gen2`/`gen3`), then the `model_id` prefix
  (`SH`=1, `SN`/`SA`=2, `S3`=3, `S4`=4, `SB`=BLU), then the display name, then
  `'other'` — never a confident Gen 1, which is what it used to return for every
  model it did not recognise, i.e. every new one. Two traps live in that
  function: `SB`/`SH` are a transposition apart and mean opposite things
  (`SBHT-003C` is a BLU sensor, `SHBTN-2` a Gen1 button), and the name-based BLU
  test must never fire for a *gateway* — the BLU Gateway and the Bluetooth
  Gateway are mains WiFi units whose names say Bluetooth. Automations on the
  `event.*` entity itself never see a replay (that entity is fed by the device),
  and `fire_event` needs an admin login. None of this makes the wall button do
  anything — that stays with Shelly's own actions or an HA automation.
- **Graphs end at the live reading.** `_seriesWithLive` appends the current state
  as a final point (stamped `last_updated`, memoised so unchanged renders return
  the identical array), flagged `live: true` and excluded from y-autoscale and
  peak/min dots — the chip and the graph label agree without a spike rescaling
  the day's history.
- **`theme` is authoritative; `style` holds only deliberate overrides.** The editor
  used to write the whole palette into `style`, which shadowed the theme on every
  key — so the theme label was decorative and hand-editing it did nothing.
  `migrateConfig` strips a palette that matches a preset exactly and keeps the
  `theme` name; a partial palette is left alone. `_applyTheme` clears palette keys
  rather than writing them, and prompts to save the current colours first.
- **The editor flags config conflicts** (`_configConflicts` in `editor.ts`; the
  tile-design checks are `designConflicts()` in `design-scope.ts`, tested): settings
  another setting silently overrides — a `theme` that `style` contradicts, smart tile
  styles masked by a global `tile_style`, universal-only filters in Shelly mode,
  every discovered integration or domain hidden, a domain or integration both
  included and excluded (excluded wins for domains, included for integrations),
  dangling `custom:` references, `device_styles` keyed to a device that no longer
  exists, input actions pointing at missing entities, and for designs: missing ids,
  invalid designs, one a type or device picks but whose `applies_to` leaves it out,
  one keyed `none`, and a device that picks a design marked `own_only` whose
  entities are on another device (`entitiesOf` and `registry`, given by the
  editor; the advice names the Tile settings' "Only on …" box), and for free
  tiles: a `special_tiles` id missing or naming a design that is not free (each
  once), any rung that picks a free design, a `special_tiles` that is not a list,
  an entry that is a bare id (the line says to write `- design: <id>`; a bare id
  is never read as one) or has no `design`, and a card with views where none
  shows Special tiles while an entry would draw. Ids after a rung's `none` are
  never judged, and the card-wide line names only card ids every view stops
  before. Add a check there when adding a cascade layer.
- **Render cost is O(fleet), not O(changes).** Measured, not assumed: a push
  changing 10% of entities costs 4.6 ms at 25 devices and 16.4 ms at 276 — a
  full frame — because Lit re-runs every tile's template and cascades even where
  the output is byte-identical and the DOM is left alone. The 2s coalescing
  window is what keeps this off the critical path; it is not a small constant
  being amortised. If this ever needs fixing, the lever is rendering fewer tiles
  (virtualisation), not making each one cheaper.
- **Render throttling**: `shouldUpdate()` coalesces pure sensor updates over ~2s so
  heavy Shelly power-sensor churn doesn't re-render the whole fleet. Card-level
  CSS-var map is cached and only rebuilt on config change (bg images can be huge
  data URLs).
- Reads the HA **entity registry** (`hass.entities`, indexed) not the `states`
  array; merges per-channel sub-devices into their parent via `via_device_id` +
  config-URL host.
- **`detectShellyGen` is only ever handed a model, never a display name.** Both
  call sites pass `device.model ?? ''`. Its own comments say "the name", which is
  the model string in practice — a test that passes a device name exercises a
  path production cannot reach.
- **`views[i].layout: glance` replaces the body, not the card.** For a wall panel
  read from across a room: `_renderGlance` draws one number and a chip per room
  in place of `.dash-body`, and the card header and the discovery / delegate
  notices are skipped; view tabs, `header_cards` and `footer_cards` stay. It is
  view-only on purpose — a second card type would mean a second resource, and
  two resources collide on `customElements.define`. Sizes are container units
  (`cqw`) off `.glance`, so there is no breakpoint and no per-panel setting;
  tuned so seven rooms fit a 480×480 panel without scrolling. Amber and teal
  are fixed (`--hdd-glance-warn` / `--hdd-glance-clear`), not theme colours:
  the colour is the reading. Room order is by name and never by state. Room
  chips are deliberately inert; the number opens the first non-glance view.
- **One function decides an entity's label under its device.** `entityLabel()` in
  `helpers.ts` (over `stripDevicePrefix`) removes the device name from the front
  of a friendly name, word by word, compared through `nameWords()` — lower case,
  accents folded, þ/ð/æ spelled out. Never a `startsWith`: that turned "Backpack
  light" on a device called "Back" into "pack light". It strips once, so an
  entity named as its device reads once rather than vanishing, and it never
  returns an empty label. A new place that prints an entity's friendly name on a
  tile or in the detail sheet calls `entityLabel`, not `attributes.friendly_name`.
- **The detection report is an allow-list, not a scrub.** A row is built field by
  field, so a key added to `HADevice` stays out of reports until someone adds it
  in `detection-report.ts`. Entity ids are replaced by synthetic ones that keep
  only the tokens `detectTypeByDomain` matches on (`switch_0`, `input`,
  `button`, `channel`); add a token to detection and it must be added to
  `ID_TOKEN_RE`, which a test over all fixture rows enforces by re-detecting
  each report row. The button shows the text as well as copying it, because
  `navigator.clipboard` does not exist on plain-http Home Assistant — the
  fallback is select + `execCommand('copy')`. The scrubber's edges are "not a
  letter or digit", never `\b`: an underscore is a word character, so `\b`
  let every MAC sitting between underscores in an entity id through.
- `src/index.ts` prints a `BUILD_TAG` to the browser console — use it to confirm
  which bundle HA actually loaded after a deploy + hard-refresh. The tag's one
  home is `src/build-tag.ts`, which both bundles import; `check:docs` requires
  it in both dist files.
- `dist/ha-device-dashboard.js` is committed. `.gitattributes` keeps it from showing
  as perpetually modified. Don't hand-edit it — it's generated.
- **The tile designer is a second bundle, loaded on demand.** Rollup builds an
  array of two configs: the card (`src/index.ts`, `format: 'iife'`, strict — so a
  classic-script load declares no globals and shares no short minified name
  with another card; its `import(url)` stays a real dynamic import) and then the
  designer (`format: 'es'`, always `import()`ed;
  `src/designer-ui/index.ts` → `dist/ha-device-dashboard-designer.js`, ~290 KB,
  its own copy of Lit). The editor's "Design tiles" button (top of the Design
  tab, every scope) calls `loadDesigner(cardUrl())` in
  `src/designer-loader.ts`, which `import()`s `designerUrl(cardUrl)` — the same
  directory and query string as the card, so `/hacsfiles/…` and `/local/…` both
  work and the card's `?v=` busts the designer's cache too. It never throws: a
  404, or a designer whose `hdd-designer.buildTag` is not the card's
  `BUILD_TAG`, is shown under the button as "The designer could not be loaded
  (…)", and the editor and card carry on. A load that failed is tried again on
  the next press; one that worked (or found a different build) is kept. `hdd-designer` is a native modal
  `<dialog>` appended to `document.body` — top layer, so it sits above HA's
  edit dialog (a Web Awesome `wa-dialog`, itself a native modal, in current
  HA) — and it removes an `inert` attribute put on it (the older mwc-dialog's
  blocking-elements does that to new body children). It stops Escape from
  reaching `document`, where HA's dialog would close on it. The opening code is
  the designer's own static `HddDesigner.open({ hass, config, onConfig, onClose,
  returnFocus })`, so it costs the card bundle nothing; the editor's `onConfig`
  takes only the design keys — `designs`, `special_tiles` and the `design` of every rung — through
  `takeDesignKeys()` in `design-scope.ts` — views matched by position (and id),
  never by id alone, since ids can be missing or repeated; the designer never
  adds or reorders views; a view whose only key was its `design` becomes `{}`
  when that design goes — and its `disconnectedCallback` closes an open overlay,
  only a connected one: `onClose` drops the editor's reference, and an `open()`
  that throws is said under the button like a load failure. An editor that
  left the page while the designer loaded opens none (`isConnected`, asked
  after the load, as the panel card's editor does).
  That `close()` never asks, and does nothing once the designer has closed
  itself (`_closeNow` marks its own close — Discard included — so the editor
  going away later cannot bring discarded edits back). A dialog `close` event
  the designer did not start (a browser may close a modal dialog without a
  `cancel` it can refuse: a phone's back pressed twice with no user action
  between; Escape never gets there, the designer cancels it at keydown) runs the
  same save before closing. `_save` is one at a time: a second caller gets the
  running save, the leave prompt's buttons are disabled while it runs and
  Escape (or a `cancel`) does nothing then; `_leaveThen` goes on only while the
  prompt it answered is the open one and nothing is unsaved; and the
  forced-close save waits for it and decides again from the state after it, so
  what it wrote is not written twice. Unsaved changes to the open design are saved, best
  effort, as a private design only (`forcedCloseCopy` in `shell-model.ts`; never
  published, no config sent) — to its private copy, except while the dashboard's
  version is open over a differing private copy and not yet saved
  (`_overPrivate`): then that copy is never written, an untouched design saves
  nothing, and real edits become a new private design under a fresh id
  (`newDesignId` over every id in use, with its random suffix while the account
  is unread), named "<name> (unsaved copy)", stored create-only. After the
  first Save the ordinary rule applies. A design new to the store is stored
  create-only too. A name typed but not committed (`_nameDraft`) counts as an edit
  for Save, the leave prompt, the forced close and the *unsaved* chip
  (`withNameDraft`). The user's Close and Escape ask Save /
  Discard / Cancel instead, and Discard saves nothing; a Save that fails there
  keeps the design open and puts focus back where the prompt came from. The card
  bundle is an IIFE with no `import.meta` and no static `import` / `export`, so it
  parses as a classic script and as a module: JavaScript Module is the recommended resource type, and a plain
  JavaScript resource (`type: js`) loads it too. `check:docs` fails on `import.meta`
  in it, when it is not wrapped, or when it leaks a global (see `check:docs`);
  `check:designer` loads it by `<script src>` (window gains only `customCards`
  and Lit's version / metadata globals, and a classic script declaring
  `const e`, `const Sr` before it changes nothing), `<script type="module">`,
  `import()`, and `import()` with every stack trace naming no URL — resource
  timings cleared before the press on the module and import pages, so each pass
  proves the source it used. It finds its own URL with
  `cardScriptUrl` (pure, tested): `document.currentScript.src` (classic), else the
  first URL of the card file in an `Error().stack` (a module; Home
  Assistant loads one by `import()`), both taken at the top level of `src/index.ts`
  by `noteCardScript`, since `currentScript` is only set while the script first
  runs; else the last resource-timing entry for that file. Nothing found is "The
  card could not find where it was loaded from." under the button. The editor sets `config` once,
  so the designer keeps its own working copy and every config it sends builds on
  the last one. In the card bundle all this is the loader (`src/designer-loader.ts`,
  about 0.9 KB minified on its own), the editor's button and `takeDesignKeys`. `src/designer-ui/*`
  may import pure modules only, never the card, the editor, tiles or the detail
  sheet — that would pull the card into the second bundle.
- **The workbench draws on a real card, made inert, and never stores the draft.**
  `hdd-dz-workbench` creates `document.createElement('ha-device-dashboard')`
  (defined by the card bundle), sets `inert = true` and `setConfig(benchConfig(…))`:
  the user's config narrowed to one device (`devices: [id]`, no header, attention,
  rooms, views, pins or embedded cards) with `designs: { __draft: design }` and
  `device_styles[id].design = '__draft'`. A free design (`isFree`) is drawn
  instead from `benchConfigFree` — no device tile, the draft as the one special
  tile, the user's discovery and card-wide filters kept so its house info reads
  the dashboard's devices (one view filters every device out and shows Special
  tiles: one view draws no tabs, and such a view no "No devices found." or
  empty-view line) — and the bench's device id is `FREE_BENCH_ID` (`special:0`): no picker (the line
  "A free tile belongs to no device." in its place), no roles, no sensors, no
  missing-reading line or tied notes, no `own_only` choice, and Settings gets
  `free` (a Text's Shows is Own text alone; a value's, bar's or toggle's Reads
  lists what Add from a device lists for its entity's device, `_freeReads`). It also sets the card's two notice
  "dismissed" fields on that instance, since the notices are per browser and
  config cannot turn them off. Native `inert` lets pointer events through, so an
  overlay above the card takes them and hit-tests `designRects()` (viewport
  rects, read fresh per event; paths and child lists come from the design, not
  the DOM). The only thing leaving the workbench is `hdd-dz-edit { design }`;
  the shell owns the history, so Ctrl+Z is the shell's. The one exception is a
  colour picker being dragged: the settings send each `input` as a patch marked
  `draft`, the workbench draws it on its card (`_draft`, dropped when the design
  or the selection changes, on any other patch — a swatch or the hex field always
  sends one, even for the colour already there, and an unchanged design is not
  an edit — and on `hdd-dz-draft-end`, sent when the picker loses focus, since a
  picker dragged back to its start fires no `change`) and sends nothing, and the picker's `change` is the
  one edit and the one undo step. The picker's value is bound without `live`, or
  a render mid-drag would set it back. The colour swatches show the theme's
  colours as the workbench tile is drawn with them (`themeColours` over the
  tile's computed style), so a design's own tile accent shows too. A Tile
  setting (`hdd-dz-tile`) is `updateTile` — one undo step, the same draft rule
  for its two colours — and leaves the selection empty. **Nothing selected is
  the Tile settings**; the breadcrumb's first crumb, *Tile*, clears the
  selection to show them, and with nothing selected the breadcrumb is that one
  crumb, marked current (so a crumb pressed from the keyboard keeps focus),
  while the outline's *Tile* row still selects the root column (Direction,
  Gap…). A number field (the Tile numbers, Min / Max, Columns) is given back the
  value it wrote — a clamp to the value already there changes no design and so
  draws nothing, and would leave the typed number showing. **A wide tile (`tile.span` ≥ 2) stays one
  cell on the workbench** — `benchConfig` keeps `columns: 1`; a 380 px bench
  could not show a span anyway, since the card's ≤ 380 px container rule drops
  every span — with "On the dashboard this tile is N columns wide. See
  Preview." under it (`spanBenchNote`, N after the room's clamp). `previewConfig`
  gives the preview card two columns (`PREVIEW_WIDE_COLUMNS`) and, since every
  preview tile draws the draft, the first device the draft and the others
  `__draft_one`, the draft without its span: the wide tile among normal ones.
  While it does (`previewWide`), a plain `.note.prev-wide` caption above the
  preview card says so (`previewSpanNote(design, name)`, named for the first
  device picked, the one drawing the draft — the card may draw it later than
  first: "Eldhús relay shows the width. The others are one column wide for
  comparison.").
  Edits are
  `bench-model.ts` over `model.ts`: moving or deleting a container's last child
  takes the emptied containers with it in one edit (the root keeps a spacer),
  and the first real part dropped into a fresh Row / Column replaces its spacer.
  **Both starters have a `column` root** — the tile stacks; Simple's first child
  is the row of name and switch (and, when the devices have `brightness`, a
  second row holding the brightness slider), Blank is a column holding one spacer — so a part
  added with nothing selected goes *under* the first line and a Row is one more
  line. They used to have a row root, which made everything, a new Row included,
  continue along one line. The palette's Row / Column carry `gap: 8` (the Row also
  `align: center`). The card draws a container holding only the placeholder 0 × 0,
  so `targetRect` grows its drop box, hit area and selection outline to 24 px each
  way, and `boxesFor(…, tile)` stretches the root's drop box over the whole
  tile area (a column root with one line is only as tall as that line, so nothing
  could otherwise be dropped under it). A row, column or grid — the root included —
  has a **Direction** setting (Side by side / Stacked / Grid): a `type` patch the
  workbench sends through `setDirection`, one undo step, children and style kept;
  becoming a grid adds `columns: 2` when absent, leaving one drops `columns`; an
  `each` has none. That is how a design made with a row root is fixed. A grid also
  has Columns (1–6, `gridColumnsPatch`; empty clears, i.e. the card's one column).
  A slider's settings are Drives (`sliderRoles`), Min and Max (`sliderBoundPatch`;
  empty clears) — the format has no `step` (1, or the thermostat's own) — and a
  YAML-only `orientation` survives an edit, since a patch names only
  what it changes. **Per channel** (an `each`) has no Direction (each
  channel's parts stack — the card draws a `column` per channel — and those
  columns are items of whatever holds the block; the settings say so in one
  line). A control is drawn inside a `.dz-ctl` wrapper, so `render.ts`
  puts its `grow` on the wrapper too; on the control alone it never reached the
  row, and a slider kept the browser's ~130 px.
  A bar's settings are Reads (`barRoles`), Min, Max (`barBoundPatch`, the slider's
  rule), Direction (`orientation`; Horizontal removes it) and Size; an icon's Reads
  (`iconRoles`) and Size; a Label's Shows (own text or a reading — choosing text
  clears `role` and `channel`, choosing a reading clears `text`, which would win)
  and Size; a Space only Grow. Only the bare `{ type: 'spacer' }` is the
  placeholder (`isPlaceholder`): a user Space carries `grow`, replaces a fresh
  Row's placeholder like any part, and is never replaced itself. It has no height,
  so on the tile it is a gap in a row and nothing in a column: select it in the
  outline. Clearing its Grow makes it the bare spacer, i.e. a placeholder again.
  `missingFor` / `missingLine` name the role-bound parts the chosen device cannot
  draw (the card drops them) — a fixed channel past the device's last is named as
  the channel ("…has no channel 2 and no Battery reading, so…"); the workbench shows that line under the tile, in
  the same place as its other tile notes. A vertical bar is `max-width:.5em` in
  `src/styles/designer.ts`, or `grow` stretched it into a block.
  Without a pointer, `partMove` is the one decision: Alt+Up / Down are `shiftPart`,
  Alt+Left `outdentPart` (to just after its container; "Already at the top
  level." at the root's children) and Alt+Right `indentPart` (into the container
  before it, at its end, else the one after, at its start; "No row, column, grid
  or Per channel block beside it to move into."). Both go through `movePart` and return the
  part's real new path, which matters when the move empties a container. The
  bare placeholder is never moved in or out. The selected outline row shows the
  four as 40 px buttons (`moveButtons`, named for the container: "Move Name out of
  Row") and Remove (`removeButton`, over `deletePart`) on every
  screen size — on a phone, and for a Space in a column, which draws nothing, the
  only way. One that cannot act is `aria-disabled`, never `disabled`: it keeps
  focus, its reason is its `aria-describedby`, and pressing it says the reason.
  A part's settings end with Remove part (`hdd-dz-remove`, the same edit); after
  either, focus goes to the parent's outline row (and on a phone, from Settings,
  to the Outline tab). Delete / Backspace act only with focus on the outline, the
  breadcrumb or the overlay (`deleteKeyHere`), never a swatch or a settings or
  move button.
  A drop on a part's own place is not an edit; a refused one shows its reason
  under the tile for 4 s, and a made one is said in the same polite status
  region, drawn quieter (`addedText` / `movedText` / `removedText`). A press inside the selected part drags that part
  (a container its children cover can still be moved); a press without a drag
  selects the innermost part. A drag holds the paths of the design it began on: any
  other design arriving (an undo or redo mid-drag) ends it with no edit, and a
  palette part's click after it adds nothing. Use on's devices are keyed
  (`repeat`), and ticking one puts focus back on its box wherever it moved.
- **The layout view draws a spaced-out copy; the design never has it.** "Show
  layout" (`#dz-layout`, beside the device picker) is on unless this browser
  remembers it off (`LAYOUT_VIEW_KEY`, `readLayoutView` / `writeLayoutView` in
  `bench-model.ts`; no storage reads as on). While on, the workbench card draws
  `layoutDraft(design)` — every container's padding and gap raised to
  `LAYOUT_PAD` / `LAYOUT_GAP` (6; on the phone layout `LAYOUT_PAD_NARROW` /
  `LAYOUT_GAP_NARROW`, 4, passed to `layoutDraft`) and one `SLOT_STAND_IN` badge
  appended to it, real paths unchanged — made once per design object and width
  (`_drawnDesign`, the colour
  picker's `_draft` included). Only `benchConfig` sees it: `hdd-dz-edit`, the
  history, Save, Publish and a forced close are made from `design`, and
  `check:designer` compares their stored JSON with the same design made with
  the view off. The overlay draws `layoutMarks(design, rects, rootRect)`: an
  outline per container rect (`.lm`, shaded by depth, aria-hidden, the label on
  the top edge, left at even depths and right at odd), and a slot button per
  container rect (`.slot`, named by its label, after the tile in the tab order;
  24 px on every screen — 40 px on a phone covered the values beside it and the
  next slot —, grown from the stand-in's start and kept on the tile,
  `_placeSlot`). A stand-in's rect is never a part: `isSlotStandIn` keeps
  it out of hit-testing (`_partRects`), and `boxesFor` drops it. A chosen slot
  (`_slot`, with the design object it was chosen on) takes palette adds and
  moves on by `slotAfterAdd`, remembering the design its add made (the shell
  hands that same object back as `design`); it is let go by selecting a part
  (`_pick`, from the tile, outline or breadcrumb), Escape, the switch going off,
  or any other design arriving (undo, redo, a remove, a move, a setting) — a
  path alone could name another container after an undo. A palette part `slotRefusal` refuses
  there is `aria-disabled` and says the reason, as the move buttons do. During a
  drag the marks show with the switch off too (no stand-ins, so `layoutMarks`
  places slots by geometry), and containers that would refuse the part are
  dimmed (`_refusedByDrag`); a drop lands on a slot only with the switch on and
  stand-ins drawn (`draftHasStandIns`; at the node cap there are none), where
  each slot is its stand-in's own room (`_slotAt`), so otherwise a drag goes
  where `dropTarget` says, as before. The drop marker and the selection outline
  are above the slots (z-index 2 over 1). Every `check:designer` section but the
  layout view's mounts with the switch remembered off (`MOUNT`'s `layout`), so
  `DESKTOP_RECTS` and the other measurements are of the real spacing.
- **Drop targets in a grid and in a Per channel block are not a row's.** A grid
  wraps, so `dropTarget` judges it by line (`gridTarget` in `drop.ts`): cells
  overlapping vertically are one line, the nearest line by y is picked, then the gap
  by x midpoints; past a line's last cell is the next line's first index, below the
  last line `n`; the marker is a vertical bar as tall as the line, beside the cell.
  A Per channel block draws once per channel, so it and every part in it have one
  rect per repeat under one `data-p`: `childrenIn` counts only the parts inside the
  repeat under the pointer (counting every repeat put the gap in the wrong place),
  and the selection outline draws every rect of the path.
- **Whatever lands in a Per channel block loses `channel`.** `insertPart` /
  `movePart` strip every `channel` from the part and its insides in the same edit
  (`insideEach`) — inside a block the repeat gives the channel, and the validator
  refuses `channel` there. A block into a block (also a Row or Column holding one)
  is refused; the validator says "each cannot be nested inside another each" and
  `model.ts`'s `UI_REASONS` shows "A Per channel block cannot go inside another Per
  channel block." instead. Outside a block a channel-role part has **Channel** —
  First (unset, read as 1) or 1…n (`channelChoices(maxChannels, current)`,
  `channelPatch`) — and inside one it reads "Channel: every channel (from the Per
  channel block)" (`channelSetting`). A
  Reads change to a device role drops `channel` (`rolePatch`): a device role has
  none, and the validator would refuse it.
- **The designer's derived data is cached per registry, not per push.** Each of
  the shell, the workbench and the preview has a `createFleetCache()`: discovery
  is keyed on `hass.entities` / `hass.devices` / `hass.areas`, the config object
  and `statesReadyCount` (`src/states-ready.ts`) — the card's own device-cache
  key, one function both bundles import — so ten state pushes run it once. `roles`
  reads `hass.states` (a reading's `device_class`, whether a light dims, the
  update entity) and is worked out per new `states`, returning the previous object
  while equal. `sensors(hass, config, device)`, the workbench device's own
  sensors for Parts, is keyed on the device, `states`, `entities` and the
  config, and returns the previous array while the list is equal. The preview's
  device pick (online status) and the workbench's
  missing-reading line also read the states; the line is memoised on the design,
  device, config and `states`, so a drag's pointer moves do not redo it. The cards
  themselves still get every `hass`. A new piece of derived data goes through the
  cache or names what it reads.
- **Delete and Open tell the truth.** `DesignStore.remove` resolves `{ gone:
  true }` only when it could confirm the design is gone, else `{ gone: false,
  where }`. `account`: Home Assistant could not be read or refused the write —
  then nothing is touched, this browser's copy included, so the row and the
  design stay together; the store cannot tell a failed read from a browser with
  no Home Assistant (both are a rejected `callWS`), so there is no browser-only
  delete. `browser`: this browser's copy could not be written. The shell's alert
  is `deleteFailedText(where)`: "Could not delete it from your account. Try
  again." / "Could not delete it. Try again." A design only this browser holds,
  with the account readable, has no account write to refuse.
  Open on "On this dashboard" asks (`openChoice`, the `publishedStatus` comparison)
  when the private copy differs: "Open your private copy" / "Open the dashboard's
  version" — the second opens with unsaved changes over the private copy's id, so
  nothing is written until Save, Discard keeps the private copy, and a forced
  close keeps it too (see the second-bundle bullet).
  **A design never takes an id in use.** New design (and every Open) waits for
  the list to load. The first Save of a design new to the store (`saveKind`
  `create`: New design, or a copy made from the dashboard) goes through
  `DesignStore.create`; on a refusal it saves under `idAfterRefusal`'s id
  (`newDesignId` over the ids the store just read) and says so
  (`savedAsNewText`) — a list gone stale, another tab saving the same name, loses
  nothing. **A dashboard design is yours only when your copy says so**: the edit
  bar's status, Publish and Use on read `publishedAs` alone, as the list rows do;
  a private design that merely shares its id with a dashboard design is
  Private. A private design is a dashboard design's copy (`privateFor`) only when
  its `publishedAs` is that id, or it has no `publishedAs`, the same id and the
  same design (then opening links it); `openChoice`, `dashboardRows`' "no private
  copy" and `unreadSaveTarget` all use that rule, so one that merely shares the id
  — unlinked and different, or published beside it — is never asked about or
  replaced: opening the dashboard's design makes a new copy, create-only, under
  an id of its own. A Publish whose save went under a new id says both in one
  message. Publish goes where `publishTarget` says —
  `publishedAs`; else the id, when the dashboard has nothing there or the same
  design (adopted); else a fresh id beside a different one, which stays byte for
  byte. **The dashboard's version opened while the account was unread**
  (`saveKind` `unread`) reads the list again at Save (`unreadSaveTarget`): still
  unread, or a differing private copy under the id, it saves under a fresh id
  (with the random suffix while unread), `publishedAs` kept, and says so; chosen
  through "Open the dashboard's version", Save replaces the private copy, the
  user's choice. Use on's
  "after <name>" (`useOnAfter`) names the first earlier id at that rung — before a
  `none`, existing in `designs` — whose `applies_to` (read as the card reads it,
  `compiledFor`) shares a kind with this design; a tick there may change nothing.
  It cannot know what fits, so it never says more.
  **The copy remembers what it published.** `PrivateDesign.publishedSig` is
  `designSignature` (`store.ts`: FNV-1a over sorted-key JSON, 8 hex) of the
  design last published under `publishedAs`, set by Publish and Update (before
  the save, put back on a failure), by a copy made from the dashboard
  (`privateFromPublished`, `openChoice`) and carried by `forcedCloseCopy`.
  `publishedBefore` holds what it published there before that (`earlierSigs`:
  the newest `MAX_PUBLISHED_BEFORE`, 8, each once; a publish under another id
  starts with none): the dashboard can still hold one of those after an Update
  made in an edit dialog that was then cancelled, or made from another card
  that has the design too.
  `publishedOwnership` reads them: `mine` (the dashboard's design is the
  remembered one, an earlier one or the one about to be written), `foreign`
  (another), `unknown` (no signature). Update published copy and Unpublish over a `foreign` or
  `unknown` design first ask (`foreignDesignText`): Replace it, Publish as a new
  design (`publishTarget` with no `publishedAs`, beside it; not for Unpublish,
  whose button reads Unpublish it) or Cancel (nothing written, focus back where
  it came from; Escape is Cancel and never reaches the page). Known `foreign`,
  the bar and the list say `publishLabel('foreign')` — "This dashboard holds a
  different design under this id" / "Different design here" —, never
  "unpublished changes". **No design is kept under an id the YAML cannot hold.**
  `newDesignId` never returns one `isUsableDesignId` refuses (`constructor`,
  `prototype`, …); a design open under one (a dashboard design keyed so) is saved
  under a fresh id (`savedAsNewText('reserved')`) and its `publishedAs` dropped,
  so Publish writes beside it. **Publish runs one at a time** (`_publishing`):
  ← Designs, Close and Escape wait for it, and one that finishes after the user
  left the design changes no view and moves no focus.
- **The preview is a second inert card, and Live controls is the only way to
  un-inert one.** `hdd-dz-preview` mounts `ha-device-dashboard` through
  `card-host.ts` with `previewConfig(…)`: several `devices`, `designs.__draft`,
  the card-rung `design: '__draft'` and every other rung's `design` removed so
  the draft wins everywhere. Live controls sets `inert = false` on the
  *preview* card only (never the workbench's), shows "Controls now switch real
  devices." while on, and resets on reopen, on another design, and when the phone
  layout hides the preview (`shown` false). `syncCard` creates and feeds the card
  but never sets `inert` after creating it; the pane sets it from Live controls
  right after calling it. A tap then
  reaches the card's own handlers: toggles call `hass`, a tile body opens the
  card's detail sheet inside the preview (Escape closes the sheet, not the
  designer), `hass-more-info` is stopped at the pane, and `hdd-editor-goto` is
  never sent because the card is not an edit preview. The two notice
  "dismissed" fields (`_discoveryNoticeDismissed`, `_delegateNoticeDismissed`)
  are set in one place, `NOTICES_OFF` in `card-host.ts`, after the card is
  appended (`connectedCallback` reloads them from localStorage);
  `check:designer` fails if either notice draws on a designer card. A rename of
  those fields in the card must change `card-host.ts` too. A free design is
  drawn from `previewConfigFree` instead — the draft as the one special tile,
  no device tile (`benchConfigFree`'s view), the user's fleet for house info,
  never the user's `special_tiles` — on that card ("As it shows in
  Special tiles.") and on a second, always inert, whose host is corrected until
  its tile measures 150 px ("On a 150 px tile."; measured on every update, since
  the phone layout draws it behind a hidden tab), rows or canvas; no pins, no
  fit line, and a free canvas gets `tooSmallLines` under its narrow tile.
- **A design with a fixed entity fits that entity's device only.** Parts ends
  with "This device's sensors" (hidden when empty): the workbench device's
  readings no role binds, each adding `{ type: 'value', entity }` by tap, drag,
  slot or on a canvas (4 × 1). A role reads whatever device the tile is; a fixed
  `entity` of any kind (a sensor, or a YAML switch) reads one device on every
  tile, so the designer says so rather than let a design show one device's
  reading on another's tile. One lookup serves the workbench, Preview and Use
  on: `designTie` over `entityOwners` of every discovered device (`owners`,
  `unknown`, `sensorsOnly`, and `owner` only for exactly one owner and nothing
  unknown; `ownOnly`, the design's `own_only` as it is). With one owner the workbench opens on it when it is of the design's
  kinds (unless the user picked a device) and says "This design reads <device>'s
  own sensors, so it fits that device only." (`tiedNote`; "…own entities…" when
  one is not a sensor; one entity on no device: "…reads sensors by name…"; two or
  more on no device: "…that no device on this card has…"; two or more owners
  named, three as "X, Y and others", and nothing narrowed or moved); another device there
  gets `foreignSensorNote` ("CPU load value reads a sensor of Borðtölva.");
  Preview shows the owner alone (`tiedTo`: not with `own_only: false`;
  `previewTieNote`: "Shown on <device> only: this
  design reads its own sensors.", or that the design does not apply to the
  owner's kind), its pin control and chips `aria-disabled` with `pinsTiedText`,
  and with no owner found says the device is not on this card; Use on puts the
  tied sentence above its list and the owner first — it blocks nothing; under it,
  once the published copy has `own_only: true`, `USE_ON_OWN_ONLY` ("Other
  devices skip this design."). The shell keeps `own_only` in step with the tie
  as far as it may (`withOwnOnly` in `bench-model.ts`, in `_applyEdit`, the same
  undo step): an absent key becomes `true` when every fixed entity has the one
  `owner`; `true` goes only when no fixed entity is left; an explicit `false`,
  an owner not on this card and entities of two or more devices leave the key
  as it is. With `false` the notes say "This design shows <device>'s readings on
  every tile it is on." and Preview is not narrowed; with `true` and no one
  owner, `tiedNote` says every tile skips it (two owners: and names the box).
  The Tile settings (nothing selected) of a design with a fixed entity start
  with the checkbox `ownOnlyChoice` describes — "Only on <owner>" ("Only on the
  device whose sensors it reads" with no one owner), ticked for `true` or an
  absent key with one owner, "Other devices skip this design." / "Every tile
  this design is on shows these readings." under it — sending `hdd-dz-own { on
  }`, which the workbench makes one edit (`ownOnlyEdit`). A design saved before
  the key opens as it was and not unsaved; Save and Publish first put the key in
  place without an undo step (`History.replace`, `_settleOwnOnly`), so what is
  written carries it, and a Save or Publish that fails puts it back (the revert
  `_settleOwnOnly` returns). `publishTarget`'s adopt comparison leaves
  `own_only` out on both sides. `benchConfig` drops
  `own_only` from the draft (the workbench draws it on any device chosen);
  `previewConfig` keeps it. The workbench takes its edit handed back with only
  `own_only` changed as its own (`sameApartFromOwnOnly`): a chosen slot and the
  focus after an edit follow it. Settings'
  Reads, on a value or bar with an `entity`, lists the device's sensors (a bar's
  only `numeric` ones; the current one kept, by name when it is the device's own,
  else by id); inside a Per channel block it adds that every channel shows the
  same reading. A toggle or Label with an `entity` keeps its YAML note. One
  function names a device's own sensors everywhere — Parts, Reads, the outline,
  the breadcrumb, the Settings heading and the announcements: `sensorLabels` in
  `palette.ts` (`entityLabel`, and twins with what tells them apart,
  `twinSuffixes`: the object ids less the longest prefix and suffix they all
  share, cut by character, end underscores dropped, a part over `TWIN_TAIL` (6)
  shown as its last six behind "…", longer for the whole group when two would
  read the same, an empty part the id's own tail — "Hiti (a)", "vEthernet
  (Default Switch) (…d2f4a8)"; what differs is worked out over the group's
  distinct object ids, and the members sharing one (a sensor and a
  binary_sensor) add their domain — alone when theirs is the group's only
  object id ("Tengt (sensor)"), else after it ("Tengt (tengt, sensor)", "Net
  (…d2f4a8, binary_sensor)"), so the others keep their short tails; counted
  over every own sensor so a name holds while its twin is unavailable; a twin
  joining or leaving a group can change the others' names — "(a)" / "(b)" become
  "(hiti_a)" / "(hiti_b)" beside "(…hiti_a)" —, pinned by `test:card`);
  `deviceSensors` and `entityNames` both read it. The whole entity id is the
  `title` of the Parts button (above the drag hint) and of each Reads option,
  and of a span inside the outline row and the crumb (`hoverText`; the split
  row's two spans), never of those buttons: a button's own title is read out as
  its description, and `check:designer` reads the accessibility tree to hold the
  row's and crumb's name to their text and their description empty. An outline row cuts with an
  ellipsis on one line, and one with a bracketed part (`rowSplit` in
  `bench-model.ts`) cuts the text before it first, so twins differ in what shows;
  a crumb cuts within the workbench, the Settings heading wraps. The
  workbench keeps its tied lines (`_tiedMemo`), Parts' sensor items
  (`_sensorMemo`), the names and owners (kept while equal) as the same objects
  between edits, so a drag's pointer moves and a state push rebuild none of them.
- **Several sensors at once are ordinary parts.** With two or more listed,
  "This device's sensors" starts with **Add several…** (`.sensors-several`): a
  native modal `<dialog class="sensor-rows">` in the workbench's shadow root, so
  it is top layer above the designer's dialog. The section's sensors in its
  order and names, a tick box each (none ticked on open, focus on the first),
  Select all, Clear, "5 selected", Cancel and Add (`aria-disabled` with "Tick at
  least one sensor to add." while none is ticked; pressed, it says that). Its
  keydown stops every key, so Escape closes it there and reaches neither the
  designer's leave prompt nor HA's dialog, and Ctrl+Z / Delete / Alt+arrows do
  nothing behind it; `cancel` is prevented and closes it the same way; focus goes
  back to the button on every close. **Onto a canvas itself** (a canvas design
  with nothing selected, the tile, or a part placed on the canvas —
  `_canvasContainerPlace` finds no container) Add is `placeSensorParts(design,
  ticked)` in `canvas-model.ts`: per sensor, in order, a Label `{ type:
  'badge', text: <sensorLabels name>, at }` 8 × 1 at column 1 and its value
  `{ type: 'value', entity, at }` 4 × 1 at column 9 (`DEFAULT_SIZE`'s text and
  value), one row each, no `grow`, starting at the first row where a block 12
  wide and n high is free (`firstFree`), so the list stays together. Each part
  is sized by its own cells, so the list scales with the tile: measured on the
  card, a 26 px cell at 340 px holds 13 px text, a 21 px one at 280 px 10.6 px;
  at 150 px the cell is 10.2 px and the text at its 10 px floor, so the box
  clips the caption's pill (14 px: its padding and border) by up to 3.8 px and
  the value's 12 px line box by 1.8 px, half above and half below, nothing
  shown over the next row. A caption longer than its 8 cells ends in an
  ellipsis (the canvas Label's own CSS). The first caption is selected, said as
  "3 sensors added to the tile". Refused, nothing added: more than fit in the
  free rows under row 48 or under `MAX_DESIGN_NODES` at two nodes a sensor,
  with how many do (`sensorRowsRefusal`); no row free 12 wide, `FULL`.
  **Anywhere else** — a chosen slot, a selected container or a part inside one
  (on a canvas too), any Row / Column design — Add is `sensorRows(ticked)` in
  `palette.ts` — `{ type: 'column', style: { gap: 4 }, children: [{ type:
  'row', style: { align: 'center', gap: 8 }, children: [{ type: 'badge', text:
  <sensorLabels name>, style: { grow: 1 } }, { type: 'value', entity }] }, …] }`
  — put where a single part goes (`_whereToAdd`, which a palette tap shares;
  `_addWhere` makes the edit), the block selected, said as
  `sensorsAddedText(n, containerName(…))` ("2 sensors added to Row"). Refused
  in the dialog, nothing added: past the node cap (`sensorRowsRoom(design, n)`,
  a block 1 + 3n nodes against `MAX_DESIGN_NODES`, counted as the validator
  counts: a panel's pages too, and in a page's view the main root; `sensorRowsRefusal(fits)`:
  "Only 12 more sensors fit in this design." / "Only 1 more sensor fits…" / "No
  more sensors fit…"), or the validator's reason (in `UI_REASONS`' words). A
  canvas design saved with a block on the canvas itself (from before parts) is
  left as it is: its rows draw at their own size in a box of fixed cells and are
  cut on a narrow tile. Either way one edit, one undo step; the status line is emptied and set again
  (`_setRowsWhy`), so a reason given twice is said twice. The dialog closes, as
  on Cancel, when the list drops below two (focus then on the first sensor part,
  else the first part), or the design or the workbench device changes under it.
  On the phone layout the dialog is the screen's width inside the side insets
  and centred between the top and bottom ones, 8 px clear of each
  (`inset-block`), rows and buttons 40 px, the list scrolling inside it.
- **One sensor can come with its name.** "This device's sensors" has an **Add
  with name** checkbox (`#dz-sensor-name`, `label.sensor-name`) on the line of
  "Add several…" (`.sensors-tools`, which wraps: in Parts' 168 px column the box
  sits under the full-width button, on a phone beside it), alone when there is
  one sensor. Ticked unless this browser remembers it off, like Show layout
  (`readSensorName` / `writeSensorName`, `SENSOR_NAME_KEY`); the workbench holds
  it (`_withName`), so a reopen and a resize across 700 px keep it. Off, nothing
  changes: a tap or drag adds `{ type: 'value', entity }`. On, Parts' items are
  `sensorItems(sensors, true)`: the same ids, labels and drag ghost, each node
  `sensorRow(s)` — the row "Add several…" makes for one sensor — and the sensor
  on the item as `named`. That row goes wherever a single part goes (a slot, a
  selected container or after a part in one, a Per channel block — no `channel`
  on either part —, any Row / Column design, a container on a canvas); onto a
  canvas itself (no container place) it is two parts instead, `placeSensorParts(
  design, [named], row?)`: by tap the first free full-width row, by drag the row
  under the pointer with a 12 × 1 marker (`SENSOR_PAIR_SIZE`), refused (red,
  the reason under the tile, no edit) when any of its cells is taken. One edit,
  one undo step, `own_only` following as for any fixed entity; said as
  `namedSensorText(name, container)` ("CPU load added to Row"); selected after,
  the row, or on the canvas the caption. Refusals are the single add's or "Add
  several…"'s words. "Add several…" ignores the box. Toggling it lets go of the
  remembered slot refusals (`_slotWhy`), since the items' nodes change.
- **A free tile adds from any device, not the card's.** On a free design Parts
  ends with **Add from a device** (`_renderFrom` in `workbench.ts`, over
  `from-device.ts` and the workbench's own `createRegistryCache()`): "Find a
  device" (a search field, "Search devices…"), then every device Home Assistant
  has — whatever the card's `mode`, deny-lists or scope hide — as buttons, the room
  after the name ("Veðurstöð · Úti"), and **Not on a device** last when such
  entities exist; the list scrolls inside Parts (one column, 40 px rows on the
  phone). Up / Down (Home / End) move between the search and the rows, Tab as
  always. A device chosen (`_from`, `{ id }`, `null` for Not on a device) shows
  "← All devices" (focus goes there; back, focus returns to the device's row),
  its name, Add several… (its readings only, two or more), **Add with name** (the
  same box and key as "This device's sensors") and **Include device name**
  (`SENSOR_DEVICE_NAME_KEY`, off by default; `aria-disabled` with "Tick Add with
  name first." under it while Add with name is off, a press then changing
  nothing and saying it again), then **Readings**, **Switches**, **Buttons**,
  **Sliders** ("Loftljós · Brightness") and **Thermostats** as parts — tap,
  drag, slot and canvas as a sensor part, said and named by what they press
  ("Loftljós button added to Row") — or, with all five empty, "Nothing on this
  device can be added to a tile.". Settings on a free design's button, slider
  or stepper (`_freeButtonBody`; the states passed for these types only) has
  none of a panel's Opens, More box or blanks; a patch the validator refuses is
  told back on the event (`detail.refused`) and its control set back
  (`_patchOr`, `_check`; any other refused patch draws Settings again,
  `_drawAgain`, so every select shows the part's value). Rules under `.tile--free` in `src/styles/designer.ts`
  lay a stepper in a box out as a grid and let buttons in a row share it, so a
  rows tile fits at 150 px; nothing else matches them; nothing found is "No device matches.". A caption is
  `captionText` (the device's name only when both boxes are ticked, also for Add
  several…'s rows), and on a free design every caption is a Text (`captionType`).
  The chosen device and the search survive an edit, a push and a resize, and
  start again when the design becomes or stops being free (each Open makes a new
  workbench) or the device leaves Home Assistant. Names on a free design (the
  outline, crumbs, announcements) come from the registry cache, not discovery,
  and Settings' Reads on a value, bar or toggle lists its entity's device's
  readings or switches (`_freeReads`). There is no de-duplication: an entity can
  be added twice.
- **A free tile's House info is parts like any other.** On a free design Parts
  has **House info** after Show and before Add from a device (`_renderInfo` in
  `workbench.ts`, over `house-info-parts.ts`): an Add with name box
  (`#dz-info-name`, the same `_withName` and key as the sensors' box), then
  *House* and *System* (`h5`), every `INFO_KEYS` item a part that adds `{ type:
  'value', info }` (`alert: true` for the items read as problems) by tap, drag,
  slot, into a container and on a canvas at 4 × 1; with Add with name the row
  (a Text caption) or on the canvas itself the pair, through the sensors' code.
  Settings on a value or Label with `info` (`_infoBody` in `settings-panel.ts`):
  Shows (an `optgroup` per heading), Room (the workbench's `_rooms()`, the
  discovered devices' rooms), As, Names shown (number field, shown back),
  a value's Unit, Highlight when not zero, Size and the look; no Reads. The numbers are
  the card's: the workbench and Preview cards keep the user's fleet
  (`benchConfigFree`) while the draft has a house info part, and only then — a
  card holding the fleet redraws at once on any light or switch in the house,
  which a free tile with no such part has no use for. A device design gets none
  of it.
- **Below 700 px the designer is a phone layout, decided by its own size.** Below
  500 px of height counts too (a phone on its side), read as the tallest height
  seen at the current width (`sizeAfter`), so a keyboard that shrinks the page
  does not count; and height alone never switches to narrow while a text, number
  or search field, a select or a textarea of the designer has focus
  (`narrowAfter`). The
  shell's `ResizeObserver` on the dialog sets `_narrow`, never a
  media query or a device check, because the layout changes DOM, not just CSS:
  a two-line top bar (back, name, Save; the rest in `.more`, Publish first,
  scrolling sideways with a fade at the cut edge (`moreFade`, measured only while
  narrow),
  Use on's panel opened under the bar since `.more` would clip it), and the
  workbench (`narrow`, reflected) renders the tile block first, sticky and at
  most `40dvh`, then a tab strip, then one panel. The shell owns the tab
  (`tabAfter`); the workbench sends `hdd-dz-tab { event }`. The bench is
  `display: block` there: a sticky child of a grid cell cannot move. **A handle
  over the tab strip collapses the panels**: `.sheet-handle`, a full-width 20 px
  `<button>` drawing a 36 × 4 px line, "Hide panel" / "Show panel" with
  `aria-expanded`. A tap (or Enter / Space: its click) toggles; a drag
  (`touch-action: none`, pointer capture) is judged by `handleGesture` — within
  `SHEET_TAP_SLOP` (8 px) a tap, else a drag, and its click is suppressed
  (`paletteClickAdds`), so a drag is never also a tap — and counts only from
  `SHEET_DRAG` (24 px): down collapses, up opens. The shell keeps the state
  beside the tab (`_sheet`, `sheetAfter`, the same `hdd-dz-tab` events) and
  passes `collapsed`: every panel `hidden` (`panelShown(…, collapsed)`), the
  preview not `shown` (`liveAllowed(…, collapsed)`, so Live controls goes off),
  the shell's `.workbench.collapsed` not scrolling but keeping its bottom
  padding (`--dz-bottom-reserve`, below), and the
  bench a flex column in which the tile block, neither sticky nor capped, takes
  the height above the strip. Only the primary button of the primary pointer
  presses the handle; it has the panels' `scroll-margin-top`, so focus on it
  never lands under the sticky tile. A tab pressed opens it on that tab; a tile tap picks Settings and stays
  collapsed; another design, or leaving the narrow layout, opens it — it is
  never remembered. Collapsing with focus in a panel (the preview included)
  puts focus on the handle (`_focusInPanel`, read in `willUpdate` before the
  panels hide); opening moves no focus. Panels
  hide with `hidden` (`[hidden] { display: none !important }` in
  `controlStyles`), so their content stays rendered. Crossing 700 px swaps only
  the top bar: `_renderEdit` is one template, `<main class="edit">` and the
  workbench and preview in it in the same place for both widths, so those
  elements — and the selection, the chosen device and the pins they hold —
  survive a resize either way; a name typed but not committed is kept in
  `_nameDraft` for the other bar's field. A finger on a part in Parts scrolls
  the list there (`touch-action: pan-y` on `.part`, narrow only), a tap adds it,
  and it drags only after `HOLD_MS` (350 ms) within `HOLD_SLOP` (8 px):
  `partPress` decides, the button turns `held`, and a non-passive `touchmove`
  listener then stops the scroll (`pressBlocksScroll`), so the part can be
  dragged up onto the sticky tile. Each move goes through `pressAfterMove`, which
  decides the hold from where the finger was *before* the move, so a hold whose
  timer fires late (a busy page) still drags rather than reading as a scroll; and
  its furthest distance only grows, so a press that went past 8 px stays a scroll
  until it is let go. The press is not ended at the scroll: its release marks the
  click suppressed, and the mark lasts until that click or the next press
  (`paletteClickAdds`) — a finger's click can come a task after its pointerup, and
  a short sideways slide, which the list cannot scroll, still gets one. A click
  with `detail` 0 (keyboard) always adds. A mouse, a pen, and the wide layout drag after
  4 px as before; a narrow-only line in Parts says "Tap a part to add it, or hold
  and drag it onto the tile." `--dz-stage-h` (the tile
  block's height, measured) is the panels' and settings fields' `scroll-margin-top`,
  or anything scrolled into view lands under the tile. The Live controls checkbox
  is styled as `label.live`, never `.live`: the preview card's host gets a `live`
  class while it is on, and `inline-flex` there shrank the card to its content. At
  phone width a prompt's buttons stack full width (`dialog.narrow .prompt .acts`),
  and outline rows, breadcrumb buttons and Use on's rows are at least 40 px tall
  (narrow only; the desktop rectangles do not move). A list row wraps there, its
  buttons a group of their own, and drops the raw id.
  At 700 px and wider the
  key rectangles are pinned by `check:designer` (`DESKTOP_RECTS`), so any change
  to them is a deliberate re-record.
- **The designer keeps inside the safe area, read once on the dialog.** The
  dialog sets `--dz-safe-top` / `-right` / `-bottom` / `-left` from
  `env(safe-area-inset-*, 0px)` (Home Assistant's iPhone app draws under the
  status bar and home indicator and reports them) and every rule names those,
  never `env()`. The dialog's padding is the top, right and left insets, so every
  view, its toast, the leave prompt and Use on's panel sit inside them; the strip
  above the bar is drawn in the bar's colour. The bottom is each view's own:
  `main` pads `max(16px, inset + 8px)`, the toast sits as high, the scrim centres
  the prompt above the inset, the wide edit view's `main.edit` pads the inset,
  and the phone layout's `.workbench` pads `--dz-bottom-reserve`, open and
  collapsed: `max(calc(inset + 8px), calc(72px - inset * 3))` — the inset + 8
  where one is reported (34 → 42 px), 72 px where none is (an Android app drawn
  under the three-button navigation bar reports 0). The drag ghost's top and left
  are clamped to the insets. With every inset 0 nothing moves, which is how
  `DESKTOP_RECTS` and the other measurements stay. `check:designer`'s safe-area
  section sets the insets with CDP `Emulation.setSafeAreaInsetsOverride` (or, in a
  Chrome without it, the `--dz-safe-*` properties on the dialog) and measures the
  list, New design and edit bars, the reserve open and collapsed at 34 and 0, a
  toast, the leave prompt and both landscape notches; `--safe-shot <png{v}>`
  saves the edit view with the status bar and home indicator marked in red.
- **The designer writes the No room rung to `area_styles['No Area']`** — the key
  the cascade reads for unassigned devices — never to `''` (`NO_AREA`, the view
  filter's key). Use on (`setUseOn` in `config-ops.ts`) adds the id to a
  rung's list: after the ids already there and before a `none`, never twice; a
  single id is written as a string. It is the *editor's* Design row that writes
  one id and shows a list it finds at a scope read-only.
- **A free tile is placed by Show on dashboard, never by a rung.** On a free
  design the edit bar draws **Show on dashboard** (`.special-btn`) where Use on
  stands, chosen by the design open now, so neither shows on the other kind.
  Same rules as Use on: `aria-disabled` while unpublished, its panel then
  "Publish this tile to show it on the dashboard." and a Publish button; once
  published one box, **Show in Special tiles** (`#dz-special-box`), ticked while
  any `special_tiles` entry names the id it is published as (`_pubId`, so a
  publish under a new id places that id). Ticking is `setSpecial(…, true)`
  (appended once at the end), unticking `setSpecial(…, false)` (every entry
  naming it; an emptied list removed), each one config sent and taken by the
  editor through `takeDesignKeys`. A card with views and none with
  `show_special: true` gets `SPECIAL_VIEWS_NOTE` under the box. The first publish
  says "Published. Tick Show in Special tiles to put it on the dashboard." and
  opens the panel. Unpublish (the bar and "On this dashboard") of a free design
  is `unpublishDesign`, which runs `setSpecial(…, false)` in the same edit, and
  its prompt says `unpublishFreeText(placed)`. The rows of free designs say
  where they are used (`where`). A free design never gets a rung.
- **The font catalogue has one home: `src/font-options.ts`.** The editor's picker
  and the card's Google-Fonts `<link>` both read it, and `CDN_FONT_FAMILIES` is
  derived rather than declared. It used to be two hand-kept lists with a comment
  asking humans to keep them in step; `check:docs` now fails if a second
  declaration reappears. (`fonts.ts` is the generated base64 bundle — different
  file, don't hand-edit it.)
- **The card-wide device filters are `applyCardFilter()` in `src/view-filter.ts`**
  — `areas`, `devices`, `hidden_devices` and `show_offline`. The card and the
  editor's per-view count both call it; `show_offline` is applied per call, not
  inside the card's device cache, because a device going offline changes
  neither registry nor config.
- **A tile's room for styling is an explicit key.** `cascade` takes an area key
  (`'No Area'`, `'Favourites'` or the room's name) and the renderer resolves
  tile style through it, so a pinned tile takes its tile-family settings from
  `area_styles.Favourites` and not from its own room.
- **Card-level `tile_style: 'default'` counts as unset** for the smart-style
  fallback (the GUI seeds it on every new card); below the card, `'default'` is
  an explicit choice, and the editor's Inherit pill is what unsets.
- **Embedded cards get `hass` on every update**, outside the render gate —
  they read entities no discovered device owns. Every service call goes through
  `_call()`, which never rejects.
- **`inert` is the platform's own property, not a declared one.** The designer
  sets `card.inert = true` on its previews. The browser then drops every pointer,
  focus and key interaction with the card's subtree — embedded cards and native
  delegated controls included, which call `hass` directly and which no card guard
  could reach — and it reflects to the `inert` attribute. The card's own guards
  read it as well, so a *scripted* event sends nothing either: `_call` resolves
  without a call, `_performAction` (replayed `shelly.click` `fire_event`,
  more-info) and `_toggle` (and its `confirm_off` dialog) return, the tile's
  pointer / Enter handlers do nothing, `_goto` dispatches no `hdd-editor-goto`,
  more-info is not fired, and the detail sheet is not drawn whatever set
  `_detailDevice`. It is never a config key. A new path that reaches HA or opens
  something goes through one of those, or checks `this.inert` itself.
- **`designRects()`** returns every `[data-p]` element's rectangle with its path and
  device id (`special:<index>` for a free tile) — the designer hit-tests the preview by rectangle, not by pointer
  events on the (inert) card.
- **A design fills the inside of the tile; the shell and the health states are the
  card's.** `_renderDesignedTile` returns the same shell as every other style with
  `tile--designed` added, so size, tap / long-press, keyboard, the focus ring and the
  `offline` dimming come from the card and a design cannot change them. The one
  exception is the design's `tile` block: on the path that draws the design only,
  `tileLook()` is merged into a *copy* of `tileStyleObj` (after the theme, so it
  wins there; a `device_styles.color` border still applies), and a span above 1
  adds `tile-span-N`. A design with no `tile` block passes `tileStyleObj` and the
  classes untouched, which is what keeps `designs-on-baseline.json` passing. The
  span's columns are `_spanColumns()`: the Container cascade read as the grid that
  holds the tile reads it (the room's `columns` with rooms shown, view → card
  without), and 1 in Favourites (`areaKey` set; its tiles sit in `.fav-tile-wrap`
  and could not span anyway). A glance view draws no tiles. `main.ts` has the
  `.tile-span-2…4` rules; inside the `ha-dash` container rules spans above 2
  become 2 at ≤ 600 px and every span 1 at ≤ 380 px. No `grid-auto-flow: dense`:
  a wide tile that does not fit starts the next row and leaves the gap. Note the
  container rules' own `.device-grid { --cols:2 }` / `--cols:1` lose to the inline
  `--cols` every grid sets, so the grid keeps its column count when narrow; the
  span rules are what keep a wide tile inside it.
- **A custom colour is checked twice.** The validator accepts a hex colour only
  as `HEX_COLOR` (`#rgb`, `#rrggbb`, `#rrggbbaa`; `#rgba` is refused) wherever a
  token is allowed, and the place that turns it into a style checks it again:
  `colorValue` in `render.ts`, which `tileLook` also uses, writes a value that
  fails as nothing. A design reaching the renderer some way other than
  `compiledFor` still cannot put text into a style. The designer's hex field
  (`parseColour`) uses the same `HEX_COLOR`, so it can never write what the card
  would refuse.
- **A rung's `design` is one id or a list, and a design that does not fit is
  skipped.** `cascade.designCandidates` lists every id to try (device → type →
  room → view → card, each list in order, an id once, stopping at the first
  `none` — `NO_DESIGN`; ids before it at that rung stay). `_renderDesignedTile`
  walks them: an id not in `designs` (own keys only), `skippedBeforeRoles`
  (`excludedByAppliesTo`, or `excludedByOwnOnly` for a design marked `own_only`)
  or `shouldFallBack` moves on; nothing left (or a throw) is the normal tile. The
  first *invalid* design reached draws the error tile, which names the device —
  unless `CompiledDesign.appliesTo` (an invalid design's `applies_to`, kept when
  that field itself validated) leaves the type out, which skips it like a valid
  one; an invalid design with a readable `own_only` (`ownEntities`) is skipped
  on a device its entities are not on the same way. `own_only` absent or false
  changes nothing: a design naming an entity on purpose draws everywhere.
  `excludedByAppliesTo` is asked before `resolveRoles` / `expandDesign`, and
  roles are resolved once per tile: a card-wide design over a mixed fleet
  otherwise resolved roles for every tile it would never draw, ~2–3 ms per push at
  200 devices with 29 drawn. An empty `applies_to` is no gate, like an absent one.
  The editor's Design row writes one id; a list set at a scope shows read-only.
  The row shows whenever the scope sets a `design`, `designs` or not, so a
  dangling one can be seen and undone; its hint names ◇ Design tiles (a link
  that opens it) and the dashboard's code editor, never the read-only YAML tab.
  A later open that works clears the "could not be opened" line under the button.
  A free design (`compiled.free`, valid or not) is skipped first, so neither it
  nor its error tile draws on a device tile; the picker leaves free designs out
  (one picked at the scope or above is shown once, marked, so it can be undone).
- **Free tiles are a section, not devices.** `special_tiles` names free designs
  (`free: true`); `_special()` lists the drawable ones once per config object —
  an own key of `designs` whose compiled design is free, each with its index —
  and the entities the valid ones name. `_renderSpecialSection` draws them after
  Favourites, before the rooms: `t('header.special')` ("Special tiles" /
  "Sérflísar") or `special_tiles_title` and nothing else in the header, a plain
  `device-grid` with `columnsFor(config, view)` and the view's gap, and each tile
  in its own template, `tile tile-<size> tile--designed tile--free`, no
  `tabindex`, no handlers, `tileLook` as on a designed tile, the root's `data-d`
  `special:<index>` (an invalid one's error tile carries it on its shell). It never goes through `_tileShell`, and it reaches the body
  through `_renderPinnedSections`, the one expression that held Favourites, which
  returns Favourites' own value when nothing free is shown — a new `${}` there
  would add a Lit marker to every card's `innerHTML`. `_specialShown(view)`:
  something to draw and no views, or a non-glance view with `show_special: true`;
  then "No devices found." and the empty-view return give way to the section.
  The entities join `shouldUpdate` as `freeEntities`. `_special()` also says
  whether a valid one has a house info part (`info`) and whether one is `clock`
  or `date` (`clock`): `_renderSpecialSection` then passes `_renderFreeTile` an
  `info` reader over one `_houseInfoInput()` per render (`_getDevices()`, the
  devices the header and Needs attention get, as `devices`, and the same fleet
  before `show_offline` as `all`, which only the `offline` item reads; the
  attention and light options;
  `hass.config.version`, `hass.language`, `t('design.none')`), `shouldUpdate`
  passes `freeInfo` while the section shows, and `_syncClock` (in `updated()`
  and on connect) keeps one timer to the next minute, set again from the clock
  at each tick (never an interval, which keeps its own beat after a late tick),
  while a shown free tile has a clock or date, stopped on disconnect; back on
  the page the card renders at once. Without
  either nothing changes: no reader, no timer. A free tile's buttons, stepper
  and warm–cool slider act through `_designActions`' `tap` (`buttonCall` over
  the states with pending laid on), `dim` (`light.turn_on`
  `brightness_pct`), `kelvin` (`color_temp_kelvin`) and `setTemperature`
  (`climate.set_temperature`), each through `_call` and calling nothing on an
  inert card. Whatever would turn off an entity of a device with
  `confirm_off` — `_offGuard`: the discovered device, else the registry's —
  opens the card's own prompt first (`_askOff`): a button's tap, a toggle, a
  cycle step to off, a brightness slider and a speed strip let go at 0 (a
  speed's 0 mid-drag is not sent, the host answering `false`). Its button runs
  the call; Cancel drops what was pending, so the control is drawn as it is;
  nothing that turns something on asks. The prompt's backdrop and buttons
  ignore the click of the press that opened it (`clickIsGhost`). A refused
  call drops the entity's pending values at once (`pendingDrop`, in `_call`),
  the white is built over the pending colour, and a value asked while the
  card was off the page gets its expiry when it is attached again. What each asked for is `_designPending` (in
  `LOCAL_RENDER_KEYS`, so it draws at once), kept with press.ts's
  `pendingAsk` / `pendingHold` / `pendingSettle` (on each new `hass`, in
  `willUpdate`) and one timer at `pendingNextExpiry`. Clearing is never
  blocked by `inert`, only calls are: `hold(id, false)` always clears, and the
  map and the timer are emptied on disconnect and when the card turns inert (a
  `MutationObserver` on the `inert` attribute). Nothing else in the card
  knows about free tiles: discovery, views, counts, Needs attention and the
  detail sheet never see one.
- **All three tile shells are one `_tileShell()`, built with `lit/static-html`**, so
  each style keeps the exact whitespace its old literal had (`SHELL_BLOCK` /
  `SHELL_ALT` / `SHELL_TIGHT`). Do not turn the body into a nested `html` or tidy the
  spacing: the off-state proof compares the shadow root's `innerHTML` with `master`'s
  for the same `hass`, and a part marker or a text node changes it. That proof is
  `npm run check:designs -- off` — run it after touching the shell.
  `static-html` only runs on the first tile per spacing triple: its merged strings
  are kept in `SHELL_STRINGS` and later tiles call plain `html` with them, because
  rebuilding the static cache key on every tile was measurable (~0.2 ms per push at
  200 devices). The template and its value list are one array (`v`), so the two
  paths cannot disagree about order.
- **A tile that throws draws its name, not a blank card.** `_renderTile` is a
  `try` around `_buildTile`: a throw while one tile is built (an attribute of a
  shape nobody expected — `effect_list` as one string) draws `tile--failed`, the
  device name and `t('error.tile_failed')`, logged once a device. A `try` adds no markup,
  so a tile that does not throw is the template it was. It catches only what is
  built inside the call: the block tile's rows are built there and handed to
  `repeat` as values, since `repeat` calls its template function later, while it
  commits. A new lazy directive inside a tile (`repeat`, `until`, `guard`) would
  be outside the guard again.
- **Channel knowledge lives in `src/channels.ts`.** `outputChannels` (and
  `firstOutputEntity` / `primarySwitchEntity` over it) is the render path,
  `deviceChannels` is for the designer, and `primarySwitchId` is what a tap toggles.
  Order is rank (light, relay-shaped switch id, the rest), then **registry order**
  (`device.entities`) — never the entity id or the number in it. That is what
  `_getPrimarySwitch` / `_getCover` / `_getValve` / `_getTrv` picked before they
  moved here, and it survives a rename: sorting by id once made a 2PM with renamed
  relays toggle the alphabetically first one.
  The output list is memoised in a module-level `WeakMap` per device object,
  valid while `states` and `device.entities` are the same objects — the card's
  device cache survives state pushes and HA replaces `hass.states` on each, so a
  device's channels are computed once per render, however many getters ask.
  Without it the per-tile getters re-sorted the list several times per tile and
  cost ~0.5 ms per push at 200 devices. Treat the returned arrays as read-only.
  A new place that needs "the device's switch" or "its n-th channel" calls one of
  them rather than filtering `device.entities` again.
- **`src/designer/*` imports nothing from the card, the cascade, views or rooms.**
  Keep it that way: `validate.ts` takes `ALL_PROFILES` from `helpers.ts`; `roles.ts`
  takes pure helpers (`channels.ts`, `isOnline` / `isOwn` / `isBetaUpdate` from
  `attention.ts`, `lightIsDimmable`). What needs the card — translated words
  (`RoleLabels`) and entity names for accessible labels — is passed into
  `expandDesign` as `ExpandOptions`. A design supplies strings and numbers, never
  CSS; a new node field or style key needs a row in the validator (whose key
  tables are typed against the interfaces, and which rejects an unknown key by
  name), the expander and a lookup table in `render.ts`, or it is dropped — and
  `check:designs -- on` compares every designed tile of its fixed configs with
  `scripts/fixtures/designs-on-baseline.json` (markup and each part's size), so a
  new field must leave designs that do not use it unchanged; re-record it with
  `--write-baseline` only for a change that is meant to show. The
  `update` and `battery` roles bind what Needs attention reads (no beta unless
  `include_beta_updates`; the lowest battery). A `toggle` with a fixed `entity`
  is limited to `TOGGLE_ENTITY_DOMAINS`, which the card's toggle action also
  enforces. YAML 1.1 turns a bare `on` / `off` into a boolean, so examples and
  docs quote `"on"` in `when.is`.
- **Discovery skips `hidden` as well as `hidden_by`.** The frontend's display
  registry carries the boolean, not the reason.
- **`shouldUpdate` decides nothing itself.** `src/update-policy.ts` holds
  `computeUpdateReason()` as a pure function — local-state keys, input targets,
  free tiles' entities (`freeEntities`: a `sensor.*` throttled, anything else at
  once), house info (`freeInfo`: any new `states` object is a throttled sensor
  change), a registry change (`oldRegistries` / `newRegistries`: `hass.entities`,
  `devices` and `areas` by identity, which Home Assistant replaces only when a
  registry changes; a rename or room move often comes with the same `states`, so
  it renders at once, `'registry'`), interactive-vs-sensor, and the 2s coalescing window — and the element only
  starts the timer and stamps the clock. Add a new piece of reactive UI state and
  it must go in `LOCAL_RENDER_KEYS`, which a test asserts over.
- **Editor localStorage is global, not per-card.** Snapshots, palettes and the
  advanced-mode flag were keyed by the card's *title*, so two cards with one name
  shared a library and renaming a card orphaned it. `_lsGet` migrates the old
  title-keyed entry forward on first read.

## Deploy

Builds copy to `Z:\www\community\ha-device-dashboard\`, so the HA Lovelace resource
URL is `/local/community/ha-device-dashboard/ha-device-dashboard.js` (JavaScript
Module). Hard-refresh HA after deploying.

**Copying the file is only half a deploy.** The registered resource URL carries a
`?v=` cache-buster, and overwriting the file does not change it — so the browser
and HA's service worker keep serving the response they cached under that same URL.
On 2026-08-31 a full day of builds reached `Z:` without one of them reaching the
dashboard, and it read as "the feature didn't work". `npm run build` now runs
`scripts/bump-resource.mjs`, which rewrites `?v=` over HA's WebSocket API
(Lovelace resources are not in the REST API). The value is
`<BUILD_TAG>-<first 8 hex of sha256(card bundle, then designer bundle)>`
(`scripts/resource-version.mjs`),
e.g. `?v=v1.8.0-5dbe7a51`: `BUILD_TAG` alone only changes at a release, so every
build in between used to report "already at ?v=v1.8.0" and the browser kept the
bundle it had. The hash moves whenever the built bytes of either file do — the
designer is fetched under the card's query string, so a designer-only change
must move it too. Both files are copied to `Z:` under their own names, and the
bump runs once, after the second (designer) build. For the token it
reads `HA_TOKEN`, or failing that a **`.ha-token`** file in the repo root —
gitignored, and it keeps the secret off the command line and out of shell history
the way `setx HA_TOKEN <value>` does not. (`HA_URL` defaults to
`http://homeassistant.local:8123`.) It is deliberately silent-and-successful
without a token — it prints the URL to set by hand instead. It is skipped in `npm run watch`. `npm run deploy:bump` runs it alone.

So: if a change is definitely in `dist` but not on screen, check the console
`BUILD_TAG` against the start of the `?v=` on the resource before debugging the
code — and, between releases, the hash after it against the build
(`npm run deploy:bump` sets it and prints the value).
