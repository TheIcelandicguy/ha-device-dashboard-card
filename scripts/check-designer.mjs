#!/usr/bin/env node
/**
 * Headless check of the tile designer, end to end, on a FAKE `hass`. Not part
 * of `npm test`: it needs Chrome. CI runs it on the runner's Chrome with
 * `--no-pixels`.
 *
 *   npm run check:designer
 *   npm run check:designer -- --shot <file.png> [--dpr 2]
 *                            also save the designer (workbench + preview) at
 *                            1280×800, after a part was dropped on the tile
 *   npm run check:designer -- --slider-shot <file.png>
 *                            also save the designer at 412×915 with a dimmer
 *                            design and its Brightness slider
 *   npm run check:designer -- --phone-shot <file.png>
 *                            also save the designer at 412×915 (a phone, touch
 *                            input) after the phone section's Row and values
 *   npm run check:designer -- --look-shot <file.png>
 *                            also save the designer at 1280×800 with a value
 *                            selected (its settings), and the same on a phone
 *                            (412×915, the Settings tab) as <file>-phone.png
 *   npm run check:designer -- --tile-shot <name{v}.png>
 *                            also save the designer with nothing selected and
 *                            with a toggle selected, at 1280×800 and on a phone
 *                            (412×915, the Settings tab): {v} is replaced by '',
 *                            '-toggle', '-phone' and '-phone-toggle'; and
 *                            '-wide', at 1280×800 with Width in columns 2
 *   npm run check:designer -- --list-shot <file.png>
 *                            also save the design list at 412×915 (a phone),
 *                            with two published designs and a private copy
 *   npm run check:designer -- --layout-shot <name{v}.png>
 *                            also save, with the layout view on, a new relay
 *                            design at 1280×800 after Power value was added to
 *                            its line ({v} ''), and on a phone (412×915) after
 *                            Row, Power value and Energy value ({v} '-phone')
 *   npm run check:designer -- --sheet-shot <name{v}.png>
 *                            also save the phone (412×915, layout view on) with
 *                            that design on Parts ({v} '') and with the panels
 *                            hidden by the handle ({v} '-collapsed')
 *   npm run check:designer -- --canvas-shot <name{v}.png>
 *                            also save New design with Canvas chosen ({v}
 *                            '-new'), and a canvas design on the workbench at
 *                            1280×800 ({v} '') and on a phone ({v} '-phone')
 *   npm run check:designer -- --canvas-only
 *                            only the canvas sections (place, move, fit to the
 *                            free space, the outline, Column / Row, resizing)
 *   npm run check:designer -- --panel-only --fit-shot <png>
 *                            also save a panel with a bar on row 1, a 4 × 4
 *                            button under it and a second bar tapped in beside
 *                            the button, at 1280×800
 *   npm run check:designer -- --resize-shot <name{v}.png>
 *                            also save that canvas design with its switch
 *                            selected at 1280×800 ({v} '') and on a phone
 *                            ({v} '-phone'), and the phone's Preview tab
 *                            ({v} '-preview')
 *   npm run check:designer -- --safe-shot <name{v}.png>
 *                            also save a new relay design on a phone (412×915)
 *                            with an iPhone's safe-area insets (top 59, bottom
 *                            34), the status bar and home indicator marked in
 *                            red ({v} '')
 *   npm run check:designer -- --free-only
 *                            only the free tiles' section
 *   npm run check:designer -- --free-shot <name{v}.png>
 *                            also save the design list with free designs
 *                            ({v} '-list'), New design with Free tile chosen
 *                            ({v} '-new'), and a new free tile with a Label at
 *                            1280×800, rows ({v} '') and canvas ({v} '-canvas'),
 *                            and on a phone ({v} '-phone'); and a published free
 *                            tile with Show on dashboard open ({v} '-place') and
 *                            its Preview cut to its box ({v} '-preview'); House
 *                            info in Parts at 1280×800 ({v} '-info'), a tile of
 *                            house info items with one selected ({v}
 *                            '-info-settings') and on a phone ({v} '-info-phone')
 *   npm run check:designer -- --sensors-only | --controls-only | --views-only |
 *                            --safety-only | --editor-only | --panel-only |
 *                            --fields-only | --pages-only | --panel-editor-only
 *                            only that section: a device's own sensors, a free
 *                            tile's buttons, sliders and stepper (inside the
 *                            free tiles' section), the Views tab's Special
 *                            tiles switch, work that must not be lost, the
 *                            editor's Design row, the panels, the panels' fields
 *                            under pushes, the panels' pages (the last two inside
 *                            the panels'), the panel card's own editor
 *   npm run check:designer -- --sensors-shot / --twins-shot / --sensor-rows-shot /
 *                            --useon-shot / --own-shot / --controls-shot /
 *                            --views-shot / --safety-shot / --editor-shot /
 *                            --panel-shot / --panel-editor-shot <name{v}.png>
 *                            also save that section's pictures; what each saves
 *                            is next to its option below (and in CLAUDE.md)
 *   npm run check:designer -- --designer <file> | --card <file>
 *                            serve that file in place of the built designer or
 *                            card bundle
 *   npm run check:designer -- --no-pixels
 *                            skip only the key-rectangle comparisons against
 *                            `DESKTOP_RECTS` (1280, 900 and 720 px), which
 *                            depend on the machine's fonts (CI runs on Linux);
 *                            each is printed as SKIP and counted
 *   CHROME=<path>            Chrome's path, when it is not in the default place
 *   CHROME_NO_SANDBOX=1      add --no-sandbox --disable-dev-shm-usage (CI on Linux)
 *
 * The page loads the built card bundle from an HA-like path
 * (`/local/community/ha-device-dashboard/ha-device-dashboard.js?v=…`), mounts the
 * card's editor on the Design tab and opens the designer the way a person does:
 * a real click on "Design tiles", which fetches `ha-device-dashboard-designer.js`
 * from beside the card. Pointer drags and keys are real input (CDP), so the
 * browser sends trusted pointer and keyboard events.
 *
 * It covers: the button (loads; a missing designer file and a designer from
 * another release each say so and leave the editor working); the shell (lists,
 * new design, save and where, a refused save, publish and its note, reopening,
 * unpublish, Use on for a room and for No room — checked by drawing the card
 * with the config the editor ends up with —, closing with unsaved work, that
 * Discard saves nothing, that removing the editor saves the open design's
 * private copy and nothing else, Escape, that the editor takes only design
 * keys, and at phone width Open asking which copy when the private one differs,
 * "after <name>" beside a Use on tick, and a delete the account refuses keeping
 * its row); the workbench (drag from
 * the palette, reorder, Delete, undo / redo, a refused drop, a kind with no
 * device, keyboard add, settings that follow the selection); the preview (the
 * devices it picks, redrawing on an edit and on undo, pinning, the empty state,
 * the line for a device the design does not fit, Live controls on and off); that
 * neither designer card shows the card's notices; on a phone with touch input, a
 * Simple design given a Row and two values (the Row goes under the first line,
 * the values keep a gap, no placeholder is left) and a touch drag into a fresh
 * Row; a dimmer design and its Brightness slider (the Simple start's slider
 * line, a tap and a drag into the first line, its settings, drags on the inert
 * tiles, and Live controls); a bar, an icon, a Label and a Space each added by a
 * tap and by a drag, drawn with a real size, the Label's text edited, and the
 * line naming a reading the chosen device lacks; a Grid built by drag (two lines of
 * two, a part moved across lines, the marker where the part lands, Columns 3);
 * Direction turning a one-line design into a stacked one; the look (Colour,
 * Background, Weight, Show icon); the Tile settings with nothing selected (each
 * one measured on the workbench tile and every preview tile, a picker's draft,
 * the width note, undo through every step), a toggle's Shape (and a Round button
 * on the preview with Live controls off and on) and a slider's Thickness; the
 * layout at 1280 and 900 px; the layout view (every section above runs with
 * it remembered off, at the tile's real spacing): on with nothing remembered,
 * its outlines, labels and slots, slots chosen by click, Tab and Enter, let go
 * by Escape, a selection and an undo, a Per channel slot refusing Per channel,
 * a picker's draft, a drag showing it with the switch off, a drop on a slot,
 * the remembered choice, a phone's 24 px slots that overlap neither each other
 * nor a nested design's values, and that Save, Publish and a
 * forced close store the same JSON as the same design made with the view off;
 * a canvas design (New design's Canvas start, a part placed by tap at the first
 * free place and by drag on a cell, a drop on another part refused with its
 * reason, a move by drag as one undo step, a drag ending where it began, the
 * outline in reading order, the four move buttons, Column and Row, a part
 * dropped into a Row and a Per channel block on the canvas, a part from Parts
 * centred on the pointer's column and a move kept inside the columns, a part
 * dragged and Alt+Left out of a Row onto the canvas, Delete, Save and reopen,
 * the missing-reading line, a column design after a canvas one keeping Show
 * layout, and on a phone a held drag from Parts and a finger moving the part
 * under it, selected or not);
 * a phone with safe-area insets (the list, New design and edit bars below the
 * status bar, the bottom reserve open and collapsed at an inset of 34 and of 0,
 * a toast, the leave prompt, a notch on either side of a phone on its side, and
 * nothing moved at 0);
 * and that the whole session makes no service call while Live controls is off.
 *
 * Safety: callService / callApi are spies; callWS keeps the designer's user data
 * in memory and refuses everything else. Nothing talks to Home Assistant, nothing
 * is written to Z: or to any dashboard; the only file written is Chrome's
 * throwaway profile under the OS temp directory (and the screenshot, if asked).
 * Every name in the fake fleet is invented.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SHOT = opt('--shot');
const PHONE_SHOT = opt('--phone-shot');
const SLIDER_SHOT = opt('--slider-shot');
const LOOK_SHOT = opt('--look-shot');
const TILE_SHOT = opt('--tile-shot');
const LIST_SHOT = opt('--list-shot');
const LAYOUT_SHOT = opt('--layout-shot');
const SHEET_SHOT = opt('--sheet-shot');
const CANVAS_SHOT = opt('--canvas-shot');
/** `--fit-shot <png>`: a panel with a bar on row 1, a button 4 × 4 under it and a second bar tapped in beside the button, at 1280×800. */
const FIT_SHOT = opt('--fit-shot');
const RESIZE_SHOT = opt('--resize-shot');
const SAFE_SHOT = opt('--safe-shot');
const SENSORS_SHOT = opt('--sensors-shot');
const TWINS_SHOT = opt('--twins-shot');
const SENSOR_ROWS_SHOT = opt('--sensor-rows-shot');
const USEON_SHOT = opt('--useon-shot');
const OWN_SHOT = opt('--own-shot');
const FREE_SHOT = opt('--free-shot');
/** Pictures of a free tile's controls (`--controls-shot <name{v}.png>`). */
const CONTROLS_SHOT = opt('--controls-shot');
/** Run only the device-sensors section (for a quick look, or against another designer bundle). */
const SENSORS_ONLY = args.includes('--sensors-only');
/** Only the canvas sections (`--canvas-only`): place, move, fit, the outline, Column / Row and resizing. */
const CANVAS_ONLY = args.includes('--canvas-only');
/** Only the free tiles' section (`--free-only`), as `--sensors-only` is for the sensors'. */
const FREE_ONLY = args.includes('--free-only') || args.includes('--controls-only');
/** Only a free tile's buttons, sliders and stepper (`--controls-only`), part of the free tiles' section. */
const CONTROLS_ONLY = args.includes('--controls-only');
/** Only the Views tab's Special tiles switch (`--views-only`); `--views-shot <png>` saves a view card with it. */
const VIEWS_ONLY = args.includes('--views-only');
const VIEWS_SHOT = opt('--views-shot');
/** Only the section on work that must not be lost or written over (`--safety-only`). */
const SAFETY_ONLY = args.includes('--safety-only');
/** `--safety-shot <name{v}.png>`: the edit bar over another card's design (`-bar`), the prompt Update
 * published copy opens there (`-prompt`) and an invalid design with two errors (`-errors`), at 1280×800. */
const SAFETY_SHOT = opt('--safety-shot');
/** Only the editor's Design row (`--editor-only`); `--editor-shot <name{v}.png>` saves the Design tab's top with a
 *  design set and none under designs (`-dangling`) and with designs (`-hint`), at 1280×800. */
const EDITOR_ONLY = args.includes('--editor-only');
const EDITOR_SHOT = opt('--editor-shot');
/** Only the panels' section (`--panel-only`); `--panel-shot <name{v}.png>` saves New design with Panel chosen
 *  (`-new`), a panel's workbench at 1280×800 (`''`) and on a phone (`-phone`), and Use on a display (`-display`); the
 *  Blanks panel (`-blanks`), its Fill (`-fill`), Use on a display with a use picker (`-display-uses`) and the phone's Blanks tab
 *  (`-blanks-phone`); and pages: a button with a More box selected (`-pages`), a page with its settings (`-pages-page`) and the
 *  phone (`-pages-phone`). */
const PANEL_ONLY = args.includes('--panel-only');
/** Only the panels' fields under pushes, refused controls, push cost and phone fit (`--fields-only`), a part of `--panel-only`. */
const FIELDS_ONLY = args.includes('--fields-only');
/** Only the panels' pages (`--pages-only`), a part of `--panel-only`. */
const PAGES_ONLY = args.includes('--pages-only');
const PANEL_SHOT = opt('--panel-shot');
/** Only the panel card's own editor (`--panel-editor-only`); `--panel-editor-shot <name{v}.png>` saves its four bodies at
 *  1280×800 (`-design`, `-legacy`, `-empty`, `-invalid`) and the design body at 412 px (`-phone`). */
const PANEL_EDITOR_ONLY = args.includes('--panel-editor-only');
const PANEL_EDITOR_SHOT = opt('--panel-editor-shot');
const DPR = Number(opt('--dpr') ?? 1) || 1;
const NO_PIXELS = args.includes('--no-pixels');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HTTP_PORT = 8791;
const CDP_PORT = 9291;

const CARD = readFileSync(opt('--card') ?? join('dist', 'ha-device-dashboard.js'));
const DESIGNER = readFileSync(opt('--designer') ?? join('dist', 'ha-device-dashboard-designer.js'));
const TAG = readFileSync(join('src', 'build-tag.ts'), 'utf8').match(/BUILD_TAG = '([^']+)'/)[1];
/** The designer as a different release would ship it. */
const STALE = Buffer.from(DESIGNER.toString('utf8').split(`"${TAG}"`).join('"v0.0.0-stale"').split(`'${TAG}'`).join("'v0.0.0-stale'"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;
let skipped = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${!cond && detail ? ' — ' + String(detail).slice(0, 600) : ''}`);
  if (cond) passed++; else failed++;
};
/** The key rectangles at a wide size against `DESKTOP_RECTS`, and no tab strip.
 *  The rectangles differ with the machine's fonts: with --no-pixels only the
 *  tab strip is judged, and the comparison is printed as SKIP. */
const keyRectsCheck = (w, kr) => {
  const name = `${w} × 800: the key rectangles are where they were before the phone layout, and there is no tab strip`;
  if (!NO_PIXELS) return check(name, JSON.stringify(kr) === JSON.stringify(DESKTOP_RECTS[w]), JSON.stringify(kr));
  check(`${w} × 800: there is no tab strip`, kr?.tabs === null, JSON.stringify(kr));
  console.log(`SKIP ${w} × 800: the key rectangles against DESKTOP_RECTS (--no-pixels)`);
  skipped++;
};
const section = (title) => console.log(`\n── ${title}`);

// ── the fake fleet ───────────────────────────────────────────────────────────

const T = '2026-12-20T10:00:00Z';
const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: T, last_updated: T, context: { id: 'c' } });
const dev = (id, name, model, area, n, extra = {}) => ({
  id, name, manufacturer: 'Shelly', model, area_id: area, configuration_url: `http://192.0.2.${n}`,
  connections: [['mac', `02:00:00:00:00:${String(n).padStart(2, '0')}`]], identifiers: [['shelly', `020000000${n}`]],
  sw_version: '1.4.4', hw_version: 'gen2', ...extra,
});
const W = (v) => st(String(v), { device_class: 'power', unit_of_measurement: 'W' });

/** `fan` adds a plug with a fan on it: the only device that makes the card's
 *  delegate notice (native controls are off) draw. Kept out of the main fleet so
 *  the other sections' device picks stay as they are. */
/** The laptop's seven network adapters' hash tails (invented). */
const LAP_HASHES = ['3f1a9c07d2b84e6f9a05c1e7b3d2f4a8', '8b02e4c6a9f14d3e8c7b6a5f40e1d2c9', 'c5d7e9f1a3b54c6d8e0f2a4b6c8d0e1f',
  '0e9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b', '71a2b3c4d5e6f7089a1b2c3d4e5f6a7b', 'd4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a9', 'a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4'];

function fakeFleet(fan = false, pc = false, extra = '') {
  const devices = {
    pm1: dev('pm1', 'Eldhús relay', 'Shelly Plus 1PM', 'eldhus', 21),
    pm2: dev('pm2', 'Stofa relay', 'Shelly Plus 1PM', 'stofa', 22),
    pm3: dev('pm3', 'Herbergi 2PM', 'Shelly Plus 2PM', 'herbergi', 23),
    una: dev('una', 'Bílskúr relay', 'Shelly Plus 1PM', 'bilskur', 24),
    loose: dev('loose', 'Laus relay', 'Shelly Plus 1PM', null, 25),
    dim: dev('dim', 'Herbergi dimmer', 'Shelly Plus Wall Dimmer', 'herbergi', 26),
    loft: dev('loft', 'Stofa loftljós', 'Shelly Plus Wall Dimmer', 'stofa', 29),
    ht: dev('ht', 'Baðherbergi H&T', 'Shelly Plus H&T', 'bad', 27),
    // Not a Shelly: in Shelly mode the card would say "1 more device…" — the
    // discovery notice the designer's cards must not show.
    hue: { id: 'hue', name: 'Gangur pera', manufacturer: 'Signify', model: 'Hue bulb', area_id: 'stofa', identifiers: [['hue', 'x1']] },
  };
  if (fan) devices.fan = dev('fan', 'Stofa vifta', 'Shelly Plus Plug S', 'stofa', 28);
  if (pc) {
    devices.pc = { id: 'pc', name: 'Borðtölva', manufacturer: 'Heimasmíð', model: 'Borðtölva', area_id: 'skrifstofa', identifiers: [['glances', 'pc']] };
    devices.srv = { id: 'srv', name: 'Netþjónn', manufacturer: 'Heimasmíð', model: 'Netþjónn', area_id: 'geymsla', identifiers: [['glances', 'srv']] };
    // A 2-channel relay with one reading no role reads (its voltage).
    devices.pm4 = dev('pm4', 'Skrifstofa 2PM', 'Shelly Plus 2PM', 'skrifstofa', 30);
  }
  // A laptop with seven network adapters of one name, each object id ending in
  // a 32-character hash (`pc` 2 only, so no other section's fleet changes).
  if (pc === 2) devices.lap = { id: 'lap', name: 'Fartölva', manufacturer: 'Heimasmíð', model: 'Fartölva', area_id: 'skrifstofa', identifiers: [['glances', 'lap']] };
  const rows = [
    ['switch.eldhus_relay_switch_0', 'pm1', st('on', { friendly_name: 'Eldhús relay' })],
    ['sensor.eldhus_relay_switch_0_power', 'pm1', W(42.5)],
    ['sensor.eldhus_relay_switch_0_energy', 'pm1', st('5.12', { device_class: 'energy', unit_of_measurement: 'kWh', state_class: 'total_increasing' })],
    ['switch.stofa_relay_switch_0', 'pm2', st('off', { friendly_name: 'Stofa relay' })],
    ['sensor.stofa_relay_switch_0_power', 'pm2', W(0)],
    ['switch.herbergi_2pm_switch_0', 'pm3', st('on', { friendly_name: 'Herbergi 2PM Switch 0' })],
    ['switch.herbergi_2pm_switch_1', 'pm3', st('off', { friendly_name: 'Herbergi 2PM Switch 1' })],
    ['sensor.herbergi_2pm_switch_0_power', 'pm3', W(60)],
    ['sensor.herbergi_2pm_switch_1_power', 'pm3', W(0)],
    ['switch.bilskur_relay_switch_0', 'una', st('unavailable', { friendly_name: 'Bílskúr relay' })],
    ['sensor.bilskur_relay_switch_0_power', 'una', st('unavailable', { device_class: 'power', unit_of_measurement: 'W' })],
    ['switch.laus_relay_switch_0', 'loose', st('off', { friendly_name: 'Laus relay' })],
    ['sensor.laus_relay_switch_0_power', 'loose', W(3)],
    ['light.herbergi_dimmer_light_0', 'dim', st('on', { friendly_name: 'Herbergi dimmer', brightness: 128,
      supported_color_modes: ['brightness'], color_mode: 'brightness', supported_features: 0 })],
    ['light.stofa_loftljos_light_0', 'loft', st('on', { friendly_name: 'Stofa loftljós', brightness: 110,
      supported_color_modes: ['brightness'], color_mode: 'brightness', supported_features: 0 })],
    ['sensor.badherbergi_ht_temperature', 'ht', st('21.4', { device_class: 'temperature', unit_of_measurement: '°C' })],
    ['sensor.badherbergi_ht_humidity', 'ht', st('48', { device_class: 'humidity', unit_of_measurement: '%' })],
    ['sensor.badherbergi_ht_battery', 'ht', st('87', { device_class: 'battery', unit_of_measurement: '%' })],
    ['light.gangur_pera', 'hue', st('on', { friendly_name: 'Gangur pera', brightness: 200, supported_color_modes: ['brightness'] })],
  ];
  if (fan) rows.push(
    ['switch.stofa_vifta_switch_0', 'fan', st('on', { friendly_name: 'Stofa vifta' })],
    ['fan.stofa_vifta', 'fan', st('on', { friendly_name: 'Stofa vifta vifta', percentage: 50, percentage_step: 25, supported_features: 1 })]);
  // A PC whose readings have no role but its CPU temperature, one of them gone
  // and two diagnostic; and a server with 45 of them.
  const pcS = (id, name, state, attrs = {}, cat) => [`sensor.bordtolva_${id}`, 'pc', st(state, { friendly_name: `Borðtölva ${name}`, ...attrs }), cat];
  if (pc) rows.push(
    pcS('cpu_temperature', 'CPU temperature', '48', { device_class: 'temperature', unit_of_measurement: '°C' }),
    pcS('cpu_load', 'CPU load', '17', { unit_of_measurement: '%' }),
    pcS('memory_use', 'Memory use', '62', { unit_of_measurement: '%' }),
    pcS('disk_use', 'Disk use', '71', { unit_of_measurement: '%' }),
    pcS('disk_free', 'Disk free', '212', { unit_of_measurement: 'GiB' }),
    pcS('network_in', 'Network in', '1.2', { unit_of_measurement: 'MB/s' }),
    pcS('network_out', 'Network out', '0.3', { unit_of_measurement: 'MB/s' }),
    pcS('processes', 'Processes', '214'),
    pcS('gpu_load', 'GPU load', 'unavailable', { unit_of_measurement: '%' }),
    pcS('uptime', 'Uptime', '76', { unit_of_measurement: 'h' }, 'diagnostic'),
    pcS('swap_use', 'Swap use', '4', { unit_of_measurement: '%' }, 'diagnostic'),
    ['binary_sensor.bordtolva_running', 'pc', st('on', { friendly_name: 'Borðtölva Running', device_class: 'running' })],
    // No friendly name: Parts falls back to the object id, one long word.
    ['sensor.bordtolva_heildarlestur_af_disknum_fra_raesingu_i_baetum_samtals', 'pc', st('9123', { unit_of_measurement: 'B' })],
    // Two with one name, and one that is not a number.
    pcS('hiti_a', 'Hiti', '40', { unit_of_measurement: '°C' }),
    pcS('hiti_b', 'Hiti', '41', { unit_of_measurement: '°C' }),
    pcS('styrikerfi', 'Stýrikerfi', 'Linux'),
    ['switch.skrifstofa_2pm_switch_0', 'pm4', st('on', { friendly_name: 'Skrifstofa 2PM Switch 0' })],
    ['switch.skrifstofa_2pm_switch_1', 'pm4', st('off', { friendly_name: 'Skrifstofa 2PM Switch 1' })],
    ['sensor.skrifstofa_2pm_switch_0_power', 'pm4', W(35)],
    ['sensor.skrifstofa_2pm_switch_1_power', 'pm4', W(0)],
    ['sensor.skrifstofa_2pm_switch_0_energy', 'pm4', st('2.5', { device_class: 'energy', unit_of_measurement: 'kWh', state_class: 'total_increasing' })],
    ['sensor.skrifstofa_2pm_switch_1_energy', 'pm4', st('0.8', { device_class: 'energy', unit_of_measurement: 'kWh', state_class: 'total_increasing' })],
    ['sensor.skrifstofa_2pm_voltage', 'pm4', st('231', { friendly_name: 'Skrifstofa 2PM Voltage', device_class: 'voltage', unit_of_measurement: 'V' })],
    ['sensor.netthjonn_temperature', 'srv', st('39', { friendly_name: 'Netþjónn Temperature', device_class: 'temperature', unit_of_measurement: '°C' })],
    ...Array.from({ length: 45 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return [`sensor.netthjonn_maeling_${n}`, 'srv', st(String(10 + i), { friendly_name: `Netþjónn Mæling ${n}`, unit_of_measurement: '%' })];
    }));
  if (pc === 2) rows.push(
    ['sensor.fartolva_cpu_temperature', 'lap', st('52', { friendly_name: 'Fartölva CPU temperature', device_class: 'temperature', unit_of_measurement: '°C' })],
    ...LAP_HASHES.map((h, i) => [`sensor.fartolva_network_${h}`, 'lap', st(String(i + 1), { friendly_name: 'Fartölva vEthernet (Default Switch)', unit_of_measurement: 'MB/s' })]));
  const states = {};
  const entities = {};
  for (const [id, device, s, cat] of rows) {
    s.entity_id = id;
    states[id] = s;
    entities[id] = { entity_id: id, device_id: device, platform: device === 'hue' ? 'hue' : device === 'pc' || device === 'srv' || device === 'lap' ? 'glances' : 'shelly',
      ...(cat ? { entity_category: cat } : {}) };
  }
  // `extra` 'free' (a free tile's Add from a device): devices the card's
  // discovery hides, entities no part can show, odd names, entities on no
  // device; 'big' adds 300 devices and one with 60 readings on top.
  if (extra === 'free' || extra === 'big' || extra === 'controls') {
    const add = (id, device, platform, s, more = {}) => {
      if (s) { s.entity_id = id; states[id] = s; }
      if (platform) entities[id] = { entity_id: id, device_id: device, platform, ...more };
    };
    // Not a Shelly: Shelly mode hides it.
    devices.vs = { id: 'vs', name: 'Veðurstöð', manufacturer: 'Veðurtól', model: 'VS-1', area_id: 'uti', identifiers: [['tuya', 'vs']] };
    add('sensor.vedurstod_hiti', 'vs', 'tuya', st('3.5', { friendly_name: 'Veðurstöð Hiti', device_class: 'temperature', unit_of_measurement: '°C' }));
    add('sensor.vedurstod_raki', 'vs', 'tuya', st('81', { friendly_name: 'Veðurstöð Raki', device_class: 'humidity', unit_of_measurement: '%' }));
    add('binary_sensor.vedurstod_rigning', 'vs', 'tuya', st('off', { friendly_name: 'Veðurstöð Rigning', device_class: 'moisture' }));
    add('switch.vedurstod_hitari', 'vs', 'tuya', st('off', { friendly_name: 'Veðurstöð Hitari' }));
    // Not offered: no state, disabled, unknown, a button and a number.
    add('sensor.vedurstod_engin', 'vs', 'tuya', null);
    add('sensor.vedurstod_ovirkt', 'vs', 'tuya', st('5', { friendly_name: 'Veðurstöð Óvirkt' }), { disabled_by: 'user' });
    add('sensor.vedurstod_oljost', 'vs', 'tuya', st('unknown', { friendly_name: 'Veðurstöð Óljóst' }));
    add('button.vedurstod_endurraesa', 'vs', 'tuya', st('unknown', { friendly_name: 'Veðurstöð Endurræsa' }));
    add('number.vedurstod_bil', 'vs', 'tuya', st('30', { friendly_name: 'Veðurstöð Bil' }));
    // An integration the card's universal mode leaves out by default.
    devices.simi = { id: 'simi', name: 'Sími', manufacturer: 'Heimasmíð', model: 'Sími', area_id: null, identifiers: [['mobile_app', 'simi']] };
    add('sensor.simi_rafhlada', 'simi', 'mobile_app', st('64', { friendly_name: 'Sími Rafhlaða', device_class: 'battery', unit_of_measurement: '%' }));
    // Nothing a tile can show.
    devices.hnapp = { id: 'hnapp', name: 'Hnappaborð', manufacturer: 'Heimasmíð', model: 'H4', area_id: 'stofa', identifiers: [['zha', 'hnapp']] };
    add('button.hnappabord_1', 'hnapp', 'zha', st('unknown', { friendly_name: 'Hnappaborð 1' }));
    add('event.hnappabord_smellur', 'hnapp', 'zha', st(T, { friendly_name: 'Hnappaborð Smellur' }));
    add('number.hnappabord_birta', 'hnapp', 'zha', st('50', { friendly_name: 'Hnappaborð Birta' }));
    add('sensor.hnappabord_ekkert', 'hnapp', 'zha', st('unavailable', { friendly_name: 'Hnappaborð Ekkert' }));
    // A name with markup, quotes and an emoji.
    devices.odd = { id: 'odd', name: '<Ský> "úti" ☁️', manufacturer: 'Heimasmíð', model: 'Ský', area_id: 'uti', identifiers: [['tuya', 'odd']] };
    add('sensor.sky_uti_hiti', 'odd', 'tuya', st('2', { friendly_name: '<Ský> "úti" ☁️ Hiti <b>&amp;', unit_of_measurement: '°C' }));
    // On no device: a helper in the registry, and a state no registry entry has.
    add('input_boolean.gestir', undefined, 'input_boolean', st('off', { friendly_name: 'Gestir' }));
    entities['input_boolean.gestir'].device_id = null;
    add('sensor.sol_haed', undefined, null, st('12', { friendly_name: 'Sólarhæð', unit_of_measurement: '°' }));
  }
  // `extra` 'controls' (a free tile's buttons, sliders and stepper): the free
  // extras, and an RGBW light with effects and a warm–cool one, a fan of
  // three speeds, a thermostat, and a scene and a script on no device — none
  // of them Shelly, so the card's own fleet and counts stay as they were.
  if (extra === 'controls') {
    const put = (id, device, s) => { s.entity_id = id; states[id] = s; entities[id] = { entity_id: id, device_id: device ?? null, platform: device ? 'zha' : id.split('.')[0] }; };
    devices.ljos = { id: 'ljos', name: 'Stofa ljós', manufacturer: 'Heimasmíð', model: 'Ljós', area_id: 'stofa', identifiers: [['zha', 'ljos']] };
    devices.bvifta = { id: 'bvifta', name: 'Baðvifta', manufacturer: 'Heimasmíð', model: 'Vifta', area_id: 'bad', identifiers: [['zha', 'bvifta']] };
    devices.hofn = { id: 'hofn', name: 'Herbergi ofn', manufacturer: 'Heimasmíð', model: 'Ofn', area_id: 'herbergi', identifiers: [['zha', 'hofn']] };
    put('light.stofa_ljos_loftljos', 'ljos', st('on', { friendly_name: 'Stofa ljós Loftljós', brightness: 128, supported_color_modes: ['rgbw'], color_mode: 'rgbw',
      rgbw_color: [255, 120, 0, 40], hs_color: [28, 100], effect_list: ['Regnbogi', 'Kerti'], effect: null, supported_features: 4 }));
    put('light.stofa_ljos_hvitt', 'ljos', st('on', { friendly_name: 'Stofa ljós Hvítt', brightness: 90, supported_color_modes: ['color_temp'], color_mode: 'color_temp',
      color_temp_kelvin: 3000, min_color_temp_kelvin: 2700, max_color_temp_kelvin: 6500 }));
    put('fan.badvifta', 'bvifta', st('on', { friendly_name: 'Baðvifta', percentage: 33, percentage_step: 100 / 3, supported_features: 1 }));
    // A fan in the light fitting: a slider there can be moved from a light to it.
    put('fan.stofa_ljos_vifta', 'ljos', st('on', { friendly_name: 'Stofa ljós Vifta', percentage: 50, percentage_step: 25, supported_features: 1 }));
    put('climate.herbergi_ofn', 'hofn', st('heat', { friendly_name: 'Herbergi ofn', temperature: 21, current_temperature: 20, min_temp: 7, max_temp: 30,
      target_temp_step: 0.5, hvac_modes: ['off', 'heat'], hvac_action: 'heating' }));
    put('scene.kvold', undefined, st('unknown', { friendly_name: 'Kvöld' }));
    put('script.gestir_koma', undefined, st('off', { friendly_name: 'Gestir koma' }));
  }
  // `extra` 'panel' (a panel's parts): a thermostat, a light with a colour
  // temperature, a fan with speeds, a scene and a script on no device.
  if (extra === 'panel' || extra === 'panelbig') {
    devices.ofn = { id: 'ofn', name: 'Stofa ofn', manufacturer: 'Heimasmíð', model: 'Ofn', area_id: 'stofa', identifiers: [['zha', 'ofn']] };
    devices.lampi = { id: 'lampi', name: 'Stofa lampi', manufacturer: 'Heimasmíð', model: 'Lampi', area_id: 'stofa', identifiers: [['zha', 'lampi']] };
    const put = (id, device, s) => { s.entity_id = id; states[id] = s; entities[id] = { entity_id: id, device_id: device ?? null, platform: device ? 'zha' : id.split('.')[0] }; };
    put('climate.stofa_ofn', 'ofn', st('heat', { friendly_name: 'Stofa ofn', temperature: 21, current_temperature: 20.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_modes: ['off', 'heat'] }));
    put('light.stofa_lampi', 'lampi', st('on', { friendly_name: 'Stofa lampi', brightness: 180, color_temp_kelvin: 3000, min_color_temp_kelvin: 2700, max_color_temp_kelvin: 6500,
      supported_color_modes: ['color_temp'], color_mode: 'color_temp' }));
    put('fan.stofa_vifta', 'lampi', st('off', { friendly_name: 'Stofa lampi vifta', percentage: 0, percentage_step: 33.333333333333336, supported_features: 1 }));
    put('scene.stofa_kvold', undefined, st('unknown', { friendly_name: 'Kvöld í stofu' }));
    put('script.stofa_vifta_timi', undefined, st('off', { friendly_name: 'Vifta í klukkutíma' }));
  }
  if (extra === 'big' || extra === 'panelbig') {
    for (let i = 1; i <= 300; i++) {
      const n = String(i).padStart(3, '0');
      devices[`t${n}`] = { id: `t${n}`, name: `Tæki ${n}`, manufacturer: 'Heimasmíð', model: 'T', area_id: i % 3 ? 'stofa' : null, identifiers: [['zha', `t${n}`]] };
      const id = `sensor.taeki_${n}_hiti`;
      states[id] = { ...st(String(i % 30), { friendly_name: `Tæki ${n} Hiti`, unit_of_measurement: '°C' }), entity_id: id };
      entities[id] = { entity_id: id, device_id: `t${n}`, platform: 'zha' };
      if (extra === 'panelbig') {
        const lid = `light.taeki_${n}`;
        states[lid] = { ...st(i % 2 ? 'on' : 'off', { friendly_name: `Tæki ${n} Ljós`, brightness: 100, supported_color_modes: ['brightness'], color_mode: 'brightness' }), entity_id: lid };
        entities[lid] = { entity_id: lid, device_id: `t${n}`, platform: 'zha' };
      }
    }
    devices.stor = { id: 'stor', name: 'Stórtæki með mjög langt nafn sem nær yfir alla línuna', manufacturer: 'Heimasmíð', model: 'S', area_id: 'geymsla', identifiers: [['zha', 'stor']] };
    for (let i = 1; i <= 60; i++) {
      const n = String(i).padStart(2, '0');
      const id = `sensor.stortaeki_maeling_${n}`;
      states[id] = { ...st(String(i), { friendly_name: `Stórtæki með mjög langt nafn sem nær yfir alla línuna Mæling ${n}`, unit_of_measurement: '%' }), entity_id: id };
      entities[id] = { entity_id: id, device_id: 'stor', platform: 'zha' };
    }
  }
  const areas = Object.fromEntries([['eldhus', 'Eldhús'], ['stofa', 'Stofa'], ['herbergi', 'Herbergi'],
    ['bilskur', 'Bílskúr'], ['bad', 'Baðherbergi'], ...(pc ? [['skrifstofa', 'Skrifstofa'], ['geymsla', 'Geymsla']] : []),
    ...(extra ? [['uti', 'Úti'], ...(pc ? [] : [['geymsla', 'Geymsla']])] : [])]
    .map(([area_id, name]) => [area_id, { area_id, name }]));
  return { states, entities, devices, areas, language: 'en',
    locale: { language: 'en', number_format: 'language', time_format: 'language' },
    config: { unit_system: { temperature: '°C', length: 'km' }, time_zone: 'Atlantic/Reykjavik' },
    user: { is_admin: true, name: 'x' }, themes: { darkMode: true, themes: {} }, selectedTheme: null };
}

// ── Chrome over raw CDP ──────────────────────────────────────────────────────

/** Chrome's extra flags. `CHROME_NO_SANDBOX=1` (CI on Linux) adds the two a
 *  container needs; a local run leaves it unset and launches as before. */
const NO_SANDBOX = process.env.CHROME_NO_SANDBOX === '1';
const SANDBOX_ARGS = NO_SANDBOX ? ['--no-sandbox', '--disable-dev-shm-usage'] : [];
/** Keep the last lines Chrome writes to stderr, to print if it does not start. */
function stderrTail(chrome) {
  let tail = '';
  chrome.stderr?.on('data', (d) => { tail = (tail + d.toString()).split('\n').slice(-40).join('\n'); });
  let spawnError = '';
  chrome.on('error', (e) => { spawnError = e.message; });
  return () => [spawnError, tail.trim()].filter(Boolean).join('\n') || '(nothing on stderr)';
}
const notStarted = (why) => new Error(`Chrome did not start from ${CHROME} (flags: ${NO_SANDBOX ? 'CHROME_NO_SANDBOX=1, --no-sandbox --disable-dev-shm-usage' : 'no sandbox flags'}). `
  + 'Set CHROME to its path if it is elsewhere; on Linux CI, CHROME_NO_SANDBOX=1 may be needed.\nChrome said:\n' + why);

async function launch() {
  const profile = join(tmpdir(), `hdd-check-designer-${CDP_PORT}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', ...SANDBOX_ARGS,
    `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const said = stderrTail(chrome);
  let version;
  for (let i = 0; i < 60 && !version; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json(); } catch { await sleep(250); }
  }
  if (!version) { chrome.kill(); throw notStarted(said()); }
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let msgId = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
    for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => {
    const id = ++msgId;
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((res, rej) => pending.set(id, { res, rej }));
  };
  async function page(width = 1280, height = 800) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    await S('Runtime.enable');
    await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: DPR, mobile: false });
    const errors = [];
    listeners.add((m) => {
      if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') {
        errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
      }
    });
    const evaluate = async (expression) => {
      const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 800));
      return r.result.value;
    };
    const key = async (k, code, keyCode, mods = 0) => {
      // Enter carries its text, so a focused button is activated as by a person's Enter.
      const text = k === 'Enter' ? '\r' : undefined;
      await S('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods, ...(text ? { text, unmodifiedText: text } : {}) });
      await S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
    };
    const mouse = {
      move: (x, y, pressed) => S('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: pressed ? 'left' : 'none', buttons: pressed ? 1 : 0 }),
      down: (x, y) => S('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }),
      up: (x, y) => S('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }),
    };
    const clickAt = async (xy) => { await mouse.move(xy.x, xy.y, false); await mouse.down(xy.x, xy.y); await sleep(30); await mouse.up(xy.x, xy.y); await sleep(120); };
    const drag = async (a, b, { steps = 8, beforeRelease } = {}) => {
      await mouse.move(a.x, a.y, false);
      await mouse.down(a.x, a.y);
      for (let i = 1; i <= steps; i++) await mouse.move(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps, true);
      await sleep(60);
      if (beforeRelease) await beforeRelease();
      await mouse.up(b.x, b.y);
      await sleep(60);
    };
    /** Touch input (needs `phone()` first): a tap, and a drag a finger makes. */
    const touch = {
      tap: async (xy) => {
        await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: xy.x, y: xy.y }] });
        await sleep(60);
        await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await sleep(300);
      },
      /** A finger that rests `hold` ms before it moves (0: moves at once); `beforeRelease` runs with it still down. */
      drag: async (a, b, steps = 14, { hold = 0, beforeMove, beforeRelease } = {}) => {
        await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] });
        await sleep(hold || 50);
        if (beforeMove) await beforeMove();
        for (let i = 1; i <= steps; i++) {
          await S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }] });
          await sleep(20);
        }
        await sleep(80);
        if (beforeRelease) await beforeRelease();
        await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await sleep(300);
      },
    };
    /** A phone: mobile viewport and touch emulation. The page's body is 460 px
     *  wide (for the editor), which on a mobile viewport would widen the layout
     *  viewport past the phone's width; a phone's page is its own width. */
    const phone = async () => {
      await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await S('Runtime.evaluate', { expression: `document.body.style.width = 'auto'` });
      await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: DPR, mobile: true });
      await sleep(200);
    };
    const shot = async (file, clip) => {
      const r = await S('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
      writeFileSync(file, Buffer.from(r.data, 'base64'));
    };
    /** A CDP event of this page (e.g. `Fetch.requestPaused`), with its params. */
    const on = (method, fn) => listeners.add((m) => { if (m.sessionId === sessionId && m.method === method) fn(m.params); });
    return { S, evaluate, key, mouse, clickAt, drag, touch, phone, shot, on, errors, close: () => send('Target.closeTarget', { targetId }) };
  }
  return { page, close: () => { try { ws.close(); } catch { /* already closed */ } chrome.kill(); } };
}

// ── the server ───────────────────────────────────────────────────────────────

const DIR = '/local/community/ha-device-dashboard/';
const requests = [];
let flakyRequests = 0;
/** Designer responses held back (`?v=held`), and the call that sends them. */
const heldDesigner = [];
const releaseHeld = () => { for (const send of heldDesigner.splice(0)) send(); };
const srv = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const js = (body) => { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); res.end(body); };
  if (u.pathname.startsWith(DIR)) requests.push(req.url);
  if (u.pathname === `${DIR}ha-device-dashboard.js`) return js(CARD);
  if (u.pathname === `${DIR}ha-device-dashboard-designer.js`) {
    // The card's query string travels to the designer's URL: it picks the case.
    const mode = u.searchParams.get('v');
    if (mode === 'missing') { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('404: Not Found'); }
    // `flaky`: the first request fails, as a network that dropped once would.
    if (mode === 'flaky' && flakyRequests++ === 0) { res.writeHead(503, { 'content-type': 'text/plain' }); return res.end('503'); }
    // `held`: answered only when `releaseHeld()` runs, as a slow network would.
    if (mode === 'held') { heldDesigner.push(() => js(DESIGNER)); return; }
    return js(mode === 'stale' ? STALE : DESIGNER);
  }
  // The card bundle under another file name: a page on which the card cannot
  // find its own URL, as the stand-alone panel file cannot.
  if (u.pathname === '/elsewhere/panel-alone.js') return js(CARD);
  if (u.pathname === '/fleet.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(fakeFleet(u.searchParams.get('fan') === '1', u.searchParams.get('pc') === '2' ? 2 : u.searchParams.get('pc') === '1', u.searchParams.get('x') ?? ''))); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  // How the page loads the card: `module` a module script (the default),
  // `classic` a plain <script src> (a resource registered as JavaScript), with
  // the window's keys recorded just before and just after it; `classic-clash`
  // the same after another classic script that declares two of the bundle's
  // short names; `import` an import() from an inline module, which is what Home
  // Assistant does; `import-nostack` that with every stack trace made to name no
  // URL while the card first runs, so only resource timing can find it.
  const card = `${DIR}ha-device-dashboard.js?v=${encodeURIComponent(u.searchParams.get('mode') ?? 'dist')}`;
  const load = u.searchParams.get('load');
  const keys = (name) => `<script>window.${name} = Object.keys(window);</script>`;
  const tag = load === 'classic' ? `${keys('__keys0')}<script src="${card}"></script>${keys('__keys1')}`
    : load === 'classic-clash' ? `<script>const e = 1; const Sr = 2;</script><script src="${card}"></script>`
    : load === 'elsewhere' ? `<script type="module" src="/elsewhere/panel-alone.js"></script>`
    : load === 'import' ? `<script type="module">import(${JSON.stringify(card)});</script>`
    : load === 'import-nostack' ? `<script type="module">
        Error.prepareStackTrace = () => 'Error (no stack)';
        window.__stackDuring = new Error().stack;
        await import(${JSON.stringify(card)});
        delete Error.prepareStackTrace;
      </script>`
    : `<script type="module" src="${card}"></script>`;
  res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#111;padding:16px;width:460px}</style></head>
    <body>${tag}</body></html>`);
});
await new Promise((r) => srv.listen(HTTP_PORT, '127.0.0.1', r));

// ── page-side setup ──────────────────────────────────────────────────────────

const CONFIG = { type: 'custom:ha-device-dashboard', title: 'Heimili', tile_style: 'default',
  views: [{ id: 'allt', name: 'Allt' }], header_cards: [{ type: 'markdown', content: 'x' }] };

/** Where the designer remembers the layout view's switch (bench-model.ts). */
const LAYOUT_KEY = 'ha_device_dashboard_layout_view';
/** Where it remembers Parts' "Add with name" box; every mount but 'keep' starts it off. */
const SENSOR_NAME_KEY = 'ha_device_dashboard_sensor_name';
/** Where it remembers a free tile's "Include device name" box; started off as that one is. */
const SENSOR_DEVICE_NAME_KEY = 'ha_device_dashboard_sensor_device_name';

/** The fake hass (spies, user data in memory) and the editor, on its Design tab.
 *  `layout`: the layout view's remembered choice — 'off' (every section measured
 *  at the tile's real spacing), 'unset' (nothing remembered: on) or 'keep'.
 *  "Add with name" is remembered off on every mount (a sensor tapped adds the
 *  reading alone); the section on that box forgets it to see the box start ticked. */
const MOUNT = (config, fan = false, layout = 'off', pc = false, extra = '') => `(async () => {
  ${layout === 'off' ? `try { localStorage.setItem('${LAYOUT_KEY}', '0'); } catch {}` : layout === 'unset' ? `try { localStorage.removeItem('${LAYOUT_KEY}'); } catch {}` : ''}
  ${layout === 'keep' ? '' : `try { localStorage.setItem('${SENSOR_NAME_KEY}', '0'); localStorage.removeItem('${SENSOR_DEVICE_NAME_KEY}'); } catch {}`}
  const snap = await (await fetch('/fleet.json?fan=${fan ? 1 : 0}&pc=${pc === 2 ? 2 : pc ? 1 : 0}&x=${extra}')).json();
  window.__calls = []; window.__configs = []; window.__userData = {}; window.__docEsc = 0; window.__goto = []; window.__moreInfo = 0;
  window.__refuseSet = false; window.__refuseGet = false; window.__refuseGetKeys = [];
  // __hold: writes wait in __held until released, so a test can act while a save runs.
  window.__hold = false; window.__held = [];
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__docEsc++; });
  window.addEventListener('hdd-editor-goto', (e) => window.__goto.push(e.detail));
  window.addEventListener('hass-more-info', () => window.__moreInfo++);
  const hass = { ...snap,
    callService: (domain, service, data) => { window.__calls.push({ kind: 'service', domain, service, data }); return Promise.resolve(); },
    callApi: (method, path) => { window.__calls.push({ kind: 'api', method, path }); return Promise.resolve([]); },
    callWS: (msg) => { const m = JSON.parse(JSON.stringify(msg));
      if (msg.type === 'frontend/get_user_data') {
        if (window.__refuseGet || window.__refuseGetKeys.includes(msg.key)) return Promise.reject(new Error('unreadable'));
        return Promise.resolve({ value: window.__userData[msg.key] ?? null });
      }
      if (msg.type === 'frontend/set_user_data') {
        if (window.__refuseSet) return Promise.reject(new Error('refused'));
        if (window.__hold) return new Promise(res => window.__held.push(() => { window.__userData[msg.key] = msg.value; res(null); }));
        window.__userData[msg.key] = msg.value; return Promise.resolve(null);
      }
      window.__calls.push({ kind: 'ws', msg: m }); return Promise.reject(new Error('fake hass')); },
    connection: { subscribeMessage: () => Promise.resolve(() => {}), subscribeEvents: () => Promise.resolve(() => {}) },
    localize: (k) => k };
  window.__hass = hass;
  for (let i = 0; i < 80 && !customElements.get('ha-device-dashboard-editor'); i++) await new Promise(r => setTimeout(r, 100));
  const ed = document.createElement('ha-device-dashboard-editor');
  ed.hass = hass;
  ed.setConfig(${JSON.stringify(config)});
  window.__prev = null;
  ed.addEventListener('config-changed', (e) => window.__configs.push(JSON.parse(JSON.stringify(e.detail.config))));
  document.body.appendChild(ed);
  window.__ed = ed;
  await ed.updateComplete;
  ed._tab = 'design'; ed._designScopeLoaded = true; ed._designScope = { kind: 'global' }; ed.requestUpdate();
  await ed.updateComplete; await new Promise(r => setTimeout(r, 500));
  window.__base = JSON.parse(JSON.stringify(ed._config));
  return true;
})()`;

const D = `document.querySelector('hdd-designer')`;
const R = `${D}.shadowRoot`;
const WB = `${R}.querySelector('hdd-dz-workbench')`;
const WR = `${WB}.shadowRoot`;
const BCARD = `${WR}.querySelector('ha-device-dashboard')`;
const PV = `${R}.querySelector('hdd-dz-preview')`;
const PR = `${PV}.shadowRoot`;
const PCARD = `${PR}.querySelector('ha-device-dashboard')`;
const SET = `${WR}.querySelector('hdd-dz-settings').shadowRoot`;
/** The element keyboard focus is really on, through every shadow root. */
const DEEP = `(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; })()`;
/** True while that element is inside the designer, not the page or the designer's host. */
const FOCUS_IN = `(() => { const a = ${DEEP}; return document.activeElement === ${D} && !!a && a !== ${D}; })()`;

const settle = `(async () => { await new Promise(r => setTimeout(r, 150));
  const d = ${D}; if (d) await d.updateComplete;
  for (const el of [d?.shadowRoot.querySelector('hdd-dz-workbench'), d?.shadowRoot.querySelector('hdd-dz-preview')]) {
    if (!el) continue; await el.updateComplete; const c = el.shadowRoot.querySelector('ha-device-dashboard'); if (c) await c.updateComplete; }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise(r => setTimeout(r, 60)); return 1; })()`;

/** Click an element by script (inside the designer; buttons that open nothing modal). */
const click = async (p, root, sel) => {
  await p.evaluate(`(() => { const b = ${root}.querySelector(${JSON.stringify(sel)}); if (!b) throw new Error('no ' + ${JSON.stringify(sel)}); b.click(); return 1; })()`);
  await p.evaluate(settle);
};
const centre = (p, expr) => p.evaluate(`(() => { const el = ${expr}; if (!el) return null; el.scrollIntoView?.({ block: 'nearest' });
  const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; })()`);
const text = (p, root, sel) => p.evaluate(`${root}.querySelector(${JSON.stringify(sel)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
const rectsOf = (p, path) => p.evaluate(`${BCARD}.designRects().filter(r => r.path === ${JSON.stringify(path)}).map(r => ({ x: r.rect.x, y: r.rect.y, w: r.rect.width, h: r.rect.height }))`);
const design = (p) => p.evaluate(`JSON.parse(JSON.stringify(${WB}.design))`);
const kinds = (d) => d.root.children.map(c => c.type + (c.role ? ':' + c.role : c.source ? ':' + c.source : ''));
/** A new Simple design is a column (the tile) whose first line is a row: the
 *  workbench section works in that line. */
const L = 'root.children.0';
const lineKinds = (d) => kinds({ root: d.root.children[0] });
const actuations = (p) => p.evaluate(`window.__calls.filter(c => c.kind === 'service' || (c.kind === 'ws' && c.msg.type === 'fire_event'))`);
const lastConfig = (p) => p.evaluate('window.__configs.at(-1) ?? null');
/** Which of the card's two notices a card draws. Both use `.delegate-notice`;
 *  the icon tells them apart: ⌕ discovery, ◈ delegate (native controls). */
const NOTICES = `[...c.shadowRoot.querySelectorAll('.delegate-notice')].map(n => {
  const i = n.querySelector('.dn-icon')?.textContent.trim(); return i === '⌕' ? 'discovery' : i === '◈' ? 'delegate' : 'other:' + i; })`;
const noticesOf = (p, card) => p.evaluate(`(() => { const c = ${card}; return c ? ${NOTICES} : ['no card']; })()`);
/** The same config and hass on a fresh card the designer did not make. */
const controlNotices = (p, card) => p.evaluate(`(async () => { const c = document.createElement('ha-device-dashboard');
  c.setConfig(${card}._config); c.hass = window.__hass; c.style.display = 'none'; document.body.appendChild(c);
  await c.updateComplete; await new Promise(r => setTimeout(r, 200)); await c.updateComplete;
  const out = ${NOTICES}; c.remove(); return out; })()`);
const setInput = (p, root, sel, value, ev = 'input') => p.evaluate(`(() => { const i = ${root}.querySelector(${JSON.stringify(sel)});
  i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event(${JSON.stringify(ev)}, { bubbles: true })); return 1; })()`).then(() => p.evaluate(settle));

/** Tap a tab of the phone layout's tab strip (touch). */
const chooseTab = async (p, id) => {
  const at = await centre(p, `${WR}.querySelector('[role="tab"][data-tab="${id}"]')`);
  if (!at) return;   // no tab strip: the checks on what shows say so
  await p.touch.tap(at);
  await p.evaluate(settle);
};
/** Which of the four panels can be seen (laid out at all), and which tab is selected. */
const PANELS = `(() => { const w = ${WR}; const vis = (el) => !!el && el.getClientRects().length > 0;
  return { parts: vis(w.querySelector('.palette')), outline: vis(w.querySelector('.outline')),
    settings: vis(w.querySelector('hdd-dz-settings')), preview: vis(${PV}),
    selected: [...w.querySelectorAll('[role="tab"][aria-selected="true"]')].map(b => b.dataset.tab) }; })()`;
/** The element that scrolls the designer's body, its numbers, and the viewport. */
const SCROLLER = `[${R}.querySelector('dialog'), ...${R}.querySelectorAll('dialog *')].find(e => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY) && !e.closest('header'))`;

/** The designer's key rectangles, rounded: at 700 px and wider, a phone layout
 *  must leave every one of them where it was (`DESKTOP_RECTS`). */
const KEY_RECTS = `(() => { const q = (root, sel) => root?.querySelector(sel);
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(v => Math.round(v)); };
  const w = ${WR};
  return { header: r(q(${R}, 'header')), name: r(q(${R}, '.name-input')), undo: r(q(${R}, '.undo')), useon: r(q(${R}, '.useon-btn')),
    save: r(q(${R}, 'header .save')), close: r(q(${R}, 'header .close')), main: r(q(${R}, 'main')), workbench: r(${WB}), preview: r(${PV}),
    palette: r(q(w, '.palette')), firstPart: r(q(w, '.part')), stage: r(q(w, '.stage')), picker: r(q(w, '#dz-device')), tile: r(q(w, '.tile-wrap')),
    side: r(q(w, '.side')), outline: r(q(w, '.outline')), settings: r(q(w, 'hdd-dz-settings')), live: r(q(${PR}, '#dz-live')),
    tabs: r(q(w, '[role="tablist"]')) }; })()`;
/** Recorded from the bundle before the phone layout (commit 4c8614c), after a
 *  new relay design "Eldhús rofi" / "Mjór" / "Breidd" was created. Re-recorded
 *  for the Tile settings, which now fill the settings with nothing selected: the
 *  settings' height, and at 900 and 720 px what that pushes (the workbench, the
 *  side column, the palette and stage at 900, and the preview and its Live
 *  controls below them). Nothing else moved. */
const DESKTOP_RECTS = {
  1280: {"header":[0,0,1280,48],"name":[95,9,170,29],"undo":[355,9,64,29],"useon":[944,9,72,29],"save":[1165,10,47,28],"close":[1217,10,51,28],"main":[0,48,1280,752],"workbench":[0,48,860,752],"preview":[860,48,420,752],"palette":[0,48,168,752],"firstPart":[12,103,143,28],"stage":[168,48,452,752],"picker":[230,60,164,28],"tile":[180,134,380,90],"side":[620,48,240,752],"outline":[633,81,215,96],"settings":[633,212,215,418],"live":[1183,62,13,13],"tabs":null},
  900: {"header":[0,0,900,48],"name":[95,9,170,29],"undo":[312,9,64,29],"useon":[564,9,72,29],"save":[785,10,47,28],"close":[837,10,51,28],"main":[0,48,900,752],"workbench":[0,48,900,608],"preview":[0,656,900,327],"palette":[0,48,168,608],"firstPart":[12,103,143,28],"stage":[168,48,492,608],"picker":[230,60,164,28],"tile":[180,134,380,90],"side":[660,48,240,608],"outline":[673,81,215,96],"settings":[673,212,215,418],"live":[803,671,13,13],"tabs":null},
  720: {"header":[0,0,720,80],"name":[95,8,170,29],"undo":[325,8,64,29],"useon":[559,8,72,29],"save":[78,43,47,28],"close":[131,43,51,28],"main":[0,80,720,720],"workbench":[0,80,720,1304],"preview":[0,1384,720,327],"palette":[0,80,720,560],"firstPart":[12,135,696,28],"stage":[0,640,720,215],"picker":[62,652,164,28],"tile":[12,726,380,90],"side":[0,855,720,529],"outline":[12,889,696,96],"settings":[12,1020,696,338],"live":[623,1398,13,13],"tabs":null},
};

/** Real click on the editor's "Design tiles"; waits for the overlay or a message. */
async function openDesigner(p) {
  const pt = await centre(p, `window.__ed.shadowRoot.querySelector('.dsn-tiles button')`);
  await p.clickAt(pt);
  let s;
  for (let i = 0; i < 50; i++) {
    await sleep(120);
    s = await p.evaluate(`({ overlay: !!${D}, msg: window.__ed.shadowRoot.querySelector('.dsn-tiles [role="alert"]')?.textContent.trim() ?? '' })`);
    if (s.overlay || s.msg) break;
  }
  if (s.overlay) { await sleep(300); await p.evaluate(settle); }
  return s;
}

async function newPage(mode = 'dist', config = CONFIG, size = [1280, 800], fan = false, load = 'module', layout = 'off', pc = false, extra = '') {
  const p = await browser.page(...size);
  await p.S('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/?mode=${mode}&load=${load}` });
  await sleep(700);
  await p.evaluate(MOUNT(config, fan, layout, pc, extra));
  return p;
}

/** Every config the editor emitted changed only design keys (relative to the one before it). */
const ONLY_DESIGN_KEYS = `(() => {
  const maps = ['views', 'area_styles', 'device_styles', 'profile_styles'];
  const strip = (c) => { const o = JSON.parse(JSON.stringify(c ?? {})); delete o.designs; delete o.design;
    for (const m of maps) { const v = o[m]; if (!v || typeof v !== 'object') continue;
      for (const k of Object.keys(v)) { if (v[k] && typeof v[k] === 'object') { delete v[k].design; if (!Object.keys(v[k]).length) delete v[k]; } }
      if (!Array.isArray(v) && !Object.keys(v).length) delete o[m]; }
    const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
    return JSON.stringify(canon(o)); };
  let prev = window.__base; const bad = [];
  for (const c of window.__configs) { if (strip(c) !== strip(prev)) bad.push(JSON.stringify(c).slice(0, 300)); prev = c; }
  return bad; })()`;

// ── free tiles: a tile of its own, tied to no device ─────────────────────────

/** A free design as YAML gives it, a canvas one kept privately, and a device design beside them. */
const FREE_YF = { name: 'Yfirlit', free: true, root: { type: 'column', style: { gap: 8 }, children: [
  { type: 'text', text: 'Yfirlit' }, { type: 'value', entity: 'sensor.eldhus_relay_switch_0_power' }] } };
const FREE_VS = { name: 'Veggspjald', free: true, root: { type: 'canvas', children: [
  { type: 'text', text: 'Veggspjald', at: { x: 1, y: 1, w: 8, h: 1 } }, { type: 'badge', text: 'Heima', at: { x: 9, y: 1, w: 4, h: 1 } }] } };
const FREE_KORT = { name: 'Kort', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] } };
/** A free tile with a reading and a switch, both by entity id. */
const FREE_SW = { name: 'Rofar', free: true, root: { type: 'column', style: { gap: 8 }, children: [
  { type: 'text', text: 'Rofar' },
  { type: 'row', style: { align: 'center', gap: 8 }, children: [
    { type: 'value', entity: 'sensor.stofa_relay_switch_0_power', style: { grow: 1 } }, { type: 'toggle', entity: 'switch.stofa_relay_switch_0' }] }] } };
const freeCfg = { ...CONFIG, designs: { yfirlit: FREE_YF, kort: FREE_KORT }, special_tiles: [{ design: 'yfirlit' }] };
/** The private store: Yfirlit's copy, and Veggspjald, never published. */
const FREE_STORE = { version: 1, designs: [
  { id: 'yfirlit', design: FREE_YF, updated: T, publishedAs: 'yfirlit' },
  { id: 'veggspjald', design: FREE_VS, updated: T }] };
const seedFree = (pg, store = FREE_STORE) => pg.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = ${JSON.stringify(store)}; return 1; })()`);

/** New design → name → Free tile (by click) → layout; true when the designer offers Free tile. */
async function startFree(pg, name, layout = 'rows') {
  if (!(await pg.evaluate(`!!${D}`))) await openDesigner(pg);
  await click(pg, R, '.new-design');
  await setInput(pg, R, '#dz-new-name', name);
  if (!(await pg.evaluate(`!!${R}.querySelector('input[name="dz-for"][value="free"]')`))) return false;
  await click(pg, R, 'input[name="dz-for"][value="free"]');
  await click(pg, R, `input[name="dz-free-layout"][value="${layout}"]`);
  return true;
}

/** The editor's Design row: where it sends people to make designs, and a
 *  design set at a scope with none left to pick still shown, so ↺ can clear it. */
async function editorDesignRow() {
  section('the editor\'s Design row');
  const row = `[...window.__ed.shadowRoot.querySelectorAll('.dsn-row')].find(r => r.querySelector('.dsn-row-lbl')?.textContent.trim() === 'Design')`;
  const read = (pg) => pg.evaluate(`(() => { const r = ${row}; if (!r) return { there: false };
    const sel = r.querySelector('[data-ctl="design-pick"]');
    return { there: true, selected: sel ? sel.selectedOptions[0]?.textContent.trim() : null, hint: [...r.querySelectorAll('.hint')].map(h => h.textContent.replace(/\\s+/g, ' ').trim()).join(' | '),
      reset: !!r.querySelector('.dsn-reset') }; })()`);
  const shot = async (pg, v) => {
    if (!EDITOR_SHOT) return;
    // A tall page, so nothing scrolls: from the Tile style row to the row after Design.
    await pg.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 4000, deviceScaleFactor: DPR, mobile: false });
    await sleep(300);
    const clip = await pg.evaluate(`(() => { const rows = [...window.__ed.shadowRoot.querySelectorAll('.dsn-row')];
      const i = rows.findIndex(r => r.querySelector('.dsn-row-lbl')?.textContent.trim() === 'Tile style');
      const top = rows[i].getBoundingClientRect(); const d = (${row}); const next = rows[i + (d ? 2 : 1)]?.getBoundingClientRect();
      const bottom = next ? next.top + 40 : (d ?? rows[i]).getBoundingClientRect().bottom + 16;
      return { x: Math.max(0, top.left - 16), y: Math.max(0, top.top - 8), width: top.width + 32, height: bottom - top.top + 8, scale: 1 }; })()`);
    const out = EDITOR_SHOT.replace('{v}', v);
    await pg.shot(out, clip);
    await pg.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    console.log(`(editor screenshot saved to ${out})`);
  };
  // A design set on the card, and no designs: map (removed, or never written).
  const p = await newPage('dist', { ...CONFIG, design: 'farin' });
  let s = await read(p);
  check('a design set here with no designs: the Design row still shows it, missing, with ↺', s.there && s.selected === 'farin — missing' && s.reset, JSON.stringify(s));
  await shot(p, '-dangling');
  if (s.there && s.reset) {
    await p.evaluate(`(async () => { (${row}).querySelector('.dsn-reset').click(); await window.__ed.updateComplete; await new Promise(r => setTimeout(r, 400)); return 1; })()`);
    const cfg = await p.evaluate('JSON.parse(JSON.stringify(window.__ed._config))');
    check('…↺ clears it', cfg.design === undefined, JSON.stringify(cfg.design));
  }
  const s2 = await read(p);
  check('…and then, with nothing set and no designs, there is no Design row', !s2.there, JSON.stringify(s2));
  await p.close();
  // With designs: the hint points at Design tiles, not the read-only YAML tab.
  const q = await newPage('dist', { ...CONFIG, designs: { yfirlit: FREE_YF, rofi: { name: 'Rofi', root: { type: 'row', children: [{ type: 'toggle', role: 'state' }] } } } });
  s = await read(q);
  check('the hint sends people to Design tiles and the dashboard\'s code editor, not the YAML tab',
    s.there && /Design tiles/.test(s.hint) && /code editor/.test(s.hint) && !/YAML tab/.test(s.hint), JSON.stringify(s));
  await shot(q, '-hint');
  await q.close();
}

/** The editor's Views tab: the switch that shows Special tiles in a view. */
async function viewsSwitch() {
  section('Views tab: Show Special tiles section');
  const LABEL = 'Show Special tiles section';
  const VIEWS = [{ id: 'allt', name: 'Allt' }, { id: 'ljos', name: 'Ljós', show_special: true }];
  const open = (pg, id) => pg.evaluate(`(async () => { const ed = window.__ed; ed._tab = 'views'; ed._expandedViewIds = new Set([${JSON.stringify(id)}]);
    ed.requestUpdate(); await ed.updateComplete; await new Promise(r => setTimeout(r, 200)); return 1; })()`);
  const row = `[...window.__ed.shadowRoot.querySelectorAll('.view-card.expanded .tog-row')].find(r => r.querySelector('.tog-lbl')?.textContent.trim() === ${JSON.stringify(LABEL)})`;
  const state = (pg) => pg.evaluate(`(() => { const r = ${row}; const all = [...window.__ed.shadowRoot.querySelectorAll('.view-card.expanded .tog-lbl')].map(l => l.textContent.trim());
    return { there: !!r, on: r ? r.querySelector('input').checked : null, after: r ? all[all.indexOf(${JSON.stringify(LABEL)}) - 1] : null }; })()`);
  const press = (pg) => pg.evaluate(`(async () => { ${row}.querySelector('input').click(); await window.__ed.updateComplete; await new Promise(r => setTimeout(r, 100));
    return JSON.parse(JSON.stringify(window.__ed._config.views ?? null)); })()`);

  const p = await newPage('dist', { ...CONFIG, views: VIEWS, designs: { yfirlit: FREE_YF }, special_tiles: [{ design: 'yfirlit' }] });
  await open(p, 'allt');
  let s = await state(p);
  check('a card with special tiles: the switch is under Show Favourites section, off', s.there && s.on === false && s.after === 'Show Favourites section', JSON.stringify(s));
  if (VIEWS_SHOT) {
    const clip = await p.evaluate(`(() => { const b = window.__ed.shadowRoot.querySelector('.view-card.expanded').getBoundingClientRect();
      return { x: Math.max(0, b.left - 8), y: Math.max(0, b.top - 8), width: b.width + 16, height: Math.min(b.height + 16, 1400), scale: 1 }; })()`);
    await p.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: Math.ceil(clip.y + clip.height + 16), deviceScaleFactor: DPR, mobile: false });
    await sleep(200);
    await p.shot(VIEWS_SHOT, clip);
    console.log(`(view card screenshot saved to ${VIEWS_SHOT})`);
  }
  if (s.there) {
    let v = await press(p);
    check('turned on: the view gets show_special: true, the other view untouched', JSON.stringify(v) === JSON.stringify([{ id: 'allt', name: 'Allt', show_special: true }, VIEWS[1]]), JSON.stringify(v));
    v = await press(p);
    check('turned off: the key is removed', JSON.stringify(v) === JSON.stringify(VIEWS), JSON.stringify(v));
  }
  await open(p, 'ljos');
  s = await state(p);
  check('a view that has it on shows the switch on', s.there && s.on === true, JSON.stringify(s));
  await p.close();

  const q = await newPage('dist', { ...CONFIG, views: VIEWS });
  await open(q, 'allt');
  s = await state(q);
  check('no special tiles and the view has no show_special: no switch', !s.there, JSON.stringify(s));
  await open(q, 'ljos');
  s = await state(q);
  check('no special tiles but the view has show_special: the switch, so it can be turned off', s.there && s.on === true, JSON.stringify(s));
  await q.close();
}

async function freeTiles() {
  section('free tiles: a tile of its own, tied to no device');
  const FIRST = 'Publish this tile to show it on the dashboard.';
  const VIEWS_NOTE = 'This card has views. Special tiles shows only in a view that turns it on (Views tab, Show Special tiles section).';
  /** The bar's two place buttons and the two panels, by what is drawn. */
  const placeBits = (pg) => pg.evaluate(`(() => { const r = ${R}; const b = r.querySelector('.special-btn');
    return { special: !!b, useon: !!r.querySelector('.useon-btn'), specialPanel: !!r.querySelector('#dz-special'), useonPanel: !!r.querySelector('#dz-useon'),
      label: b?.querySelector('.lbl-t')?.textContent.trim() ?? null, disabled: b?.getAttribute('aria-disabled') ?? null,
      why: (() => { const id = b?.getAttribute('aria-describedby'); return id ? r.getElementById(id)?.textContent.trim() : null; })() }; })()`);
  const FORBIDDEN = /"(applies_to|own_only|role|channel|source|states)"|"type":"(slider|icon|each)"/;
  /** The open design: free, no key only a device design has, valid by the designer's own count. */
  const freeState = (pg) => pg.evaluate(`(() => { const d = ${WB}.design; const s = JSON.stringify(d);
    return { free: d?.free === true, json: s, errors: [...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent)) }; })()`);
  const stillFree = async (pg, what) => {
    const s = await freeState(pg);
    check(`${what}: the design stays a free tile, valid, with nothing only a device design has`, s.free && !s.errors && !FORBIDDEN.test(s.json), s.json);
  };
  /** The workbench card: its tiles, its free tiles, the device tiles' ids, a notice, "No devices found". */
  const benchCard = (pg) => pg.evaluate(`(() => { const c = ${BCARD}; const sr = c?.shadowRoot; if (!sr) return null;
    return { tiles: sr.querySelectorAll('.tile').length, free: sr.querySelectorAll('.tile--free').length,
      ids: [...new Set([...sr.querySelectorAll('[data-d]')].map(e => e.dataset.d))],
      notices: sr.querySelectorAll('.delegate-notice').length, empty: /No devices found/i.test(sr.textContent) }; })()`);
  const stored = (pg, id) => pg.evaluate(`JSON.stringify((window.__userData.ha_device_dashboard_designs?.designs ?? []).find(d => d.id === ${JSON.stringify(id)})?.design ?? null)`);
  const toast = (pg) => text(pg, R, '.toast-text');

  // ── New design's fourth start, by keyboard ──
  const f = await newPage('dist', freeCfg);
  await seedFree(f);
  await openDesigner(f);
  await click(f, R, '.new-design');
  const nd = await f.evaluate(`(() => { const r = ${R}; const fr = r.querySelector('input[name="dz-for"][value="free"]');
    return { starts: [...r.querySelectorAll('input[name="dz-start"]')].map(i => i.value), free: !!fr, label: fr?.closest('label')?.textContent.trim(),
      line: r.querySelector('#dz-free-line')?.textContent.trim(), desc: fr?.getAttribute('aria-describedby'), device: r.querySelector('input[name="dz-for"][value="device"]')?.checked }; })()`);
  check('New design: Free tile is offered, with its line, and a device tile is still the default (Start from keeps Simple, Blank, Canvas)',
    nd.free && nd.label === 'Free tile' && nd.line === 'A tile of its own, tied to no device. It shows in Special tiles.' && nd.desc === 'dz-free-line'
    && nd.device === true && nd.starts.join() === 'simple,blank,canvas', JSON.stringify(nd));
  await setInput(f, R, '#dz-new-name', 'Stofa yfirlit');
  await f.evaluate(`${R}.querySelector('#dz-new-name').focus()`);
  await f.key('Tab', 'Tab', 9); await f.evaluate(settle);
  const onFor = await f.evaluate(`(${DEEP})?.name ?? null`);
  await f.key('ArrowDown', 'ArrowDown', 40); await f.evaluate(settle);
  const nf = await f.evaluate(`(() => { const r = ${R}; return { kinds: r.querySelectorAll('.pill').length, layouts: [...r.querySelectorAll('input[name="dz-free-layout"]')].map(i => i.value + ':' + i.checked),
    create: r.querySelector('.create').disabled, focus: (${DEEP})?.value ?? null }; })()`);
  check('…Tab from the name reaches the question, an arrow picks Free tile: no kinds asked, Rows or Canvas, Create enabled',
    onFor === 'dz-for' && nf.focus === 'free' && nf.kinds === 0 && nf.layouts.join() === 'rows:true,canvas:false' && !nf.create, JSON.stringify({ onFor, nf }));
  await f.key('Tab', 'Tab', 9); await f.key('ArrowDown', 'ArrowDown', 40); await f.evaluate(settle);
  await f.key('Enter', 'Enter', 13); await sleep(300); await f.evaluate(settle);
  const made = await design(f);
  check('…an arrow picks Canvas and Enter creates it: a free canvas holding one Text, opened unsaved',
    JSON.stringify(made) === JSON.stringify({ name: 'Stofa yfirlit', free: true, root: { type: 'canvas', children: [{ type: 'text', text: 'Stofa yfirlit', at: { x: 1, y: 1, w: 8, h: 1 } }] } })
    && (await text(f, R, 'header .id')) === 'stofa_yfirlit', JSON.stringify(made));
  await f.evaluate(`${R}.querySelector('.back').click()`); await f.evaluate(settle);
  // Leave without saving: Discard.
  if (await f.evaluate(`!!${R}.querySelector('.prompt')`)) await click(f, R, '.prompt .discard');
  await f.close();

  // ── a free rows design: the workbench, its parts, its settings, every edit ──
  const r = await newPage('dist', freeCfg, [1280, 800], false, 'module', 'unset');
  await seedFree(r);
  await startFree(r, 'Stofa yfirlit', 'rows');
  await click(r, R, '.create'); await sleep(300); await r.evaluate(settle);
  const wb = await r.evaluate(`(() => { const w = ${WR}; return { picker: !!w.querySelector('#dz-device'), line: w.querySelector('.free-bench')?.textContent.trim(),
    layout: !!w.querySelector('#dz-layout'), parts: [...w.querySelectorAll('.palette .part')].map(b => b.dataset.part + ':' + b.textContent.trim()),
    heads: [...w.querySelectorAll('.palette h4')].map(h => h.textContent.trim()), next: w.querySelector('.free-next')?.textContent.trim(),
    sensors: !!w.querySelector('.sensors, .sensors-several'), status: [...w.querySelectorAll('.tile-status')].map(p => p.textContent.trim()) }; })()`);
  check('the workbench on a free tile: no device picker but its line, Show layout kept',
    !wb.picker && wb.line === 'A free tile belongs to no device.' && wb.layout, JSON.stringify(wb));
  check('…Parts: Row, Column, Grid, Space, Text and Label, then House info, then Add from a device (no device chosen yet); no device parts, no sensors, no "come next" line',
    wb.parts.filter(p => !p.startsWith('info:')).join() === 'row:Row,column:Column,grid:Grid,space:Space,text:Text,badge:Label' && wb.heads.join() === 'Layout,Show,House info,Add from a device'
    && wb.next === undefined && !wb.sensors, JSON.stringify(wb));
  check('…no line under the tile (no missing reading, no tied note, no layout note but the layout view\'s own)',
    wb.status.every(s => /^Layout view adds space/.test(s)), JSON.stringify(wb.status));
  const bc = await benchCard(r);
  check('…the card draws exactly one tile, the free one (special:0): no device tile, no notice, no "No devices found."',
    bc && bc.tiles === 1 && bc.free === 1 && bc.ids.join() === 'special:0' && bc.notices === 0 && !bc.empty, JSON.stringify(bc));
  // Palette tap: Text, then Label.
  await r.clickAt(await centre(r, `${WR}.querySelector('.part[data-part="text"]')`)); await r.evaluate(settle);
  await r.clickAt(await centre(r, `${WR}.querySelector('.part[data-part="badge"]')`)); await r.evaluate(settle);
  const tapped = (await design(r)).root.children.map(c => c.type + ':' + c.text);
  check('a tap on Text and one on Label add them under the first line', tapped.join() === 'text:Stofa yfirlit,text:Text,badge:Label', JSON.stringify(tapped));
  check('…said in the status region', /Label added/.test(await text(r, WR, '.refusal') ?? ''), await text(r, WR, '.refusal'));
  await stillFree(r, 'palette taps');
  const fr = await rectsOf(r, 'root.children.0');
  check('…drawn on the free tile and hit-tested there (its rect read through special:0)', fr.length === 1 && fr[0].w > 0, JSON.stringify(fr));
  // Drag: Text from Parts onto the tile, under the Label.
  const tileB = await centre(r, `${WR}.querySelector('.tile-wrap')`);
  await r.drag(await centre(r, `${WR}.querySelector('.part[data-part="text"]')`), { x: tileB.x, y: tileB.b - 4 }, { steps: 12 });
  await r.evaluate(settle);
  check('a Text dragged onto the tile is added', (await design(r)).root.children.length === 4, JSON.stringify((await design(r)).root.children));
  await stillFree(r, 'a drag');
  // Slot (layout view on): a Row by tap, its slot chosen, a Label into it.
  await click(r, WR, '.outline [data-path="root"]');
  await r.clickAt(await centre(r, `${WR}.querySelector('.part[data-part="row"]')`)); await r.evaluate(settle);
  const rowPath = (await design(r)).root.children.findIndex(c => c.type === 'row');
  await r.evaluate(settle);
  const slot = await r.evaluate(`!!${WR}.querySelector('.slot[data-parent="root.children.${rowPath}"]')`);
  if (slot) { await click(r, WR, `.slot[data-parent="root.children.${rowPath}"]`); await r.clickAt(await centre(r, `${WR}.querySelector('.part[data-part="badge"]')`)); await r.evaluate(settle); }
  const inRow = (await design(r)).root.children[rowPath]?.children?.map(c => c.type) ?? [];
  check('a Label through a Row\'s layout slot goes into the Row', slot && inRow.join() === 'badge', JSON.stringify({ slot, inRow }));
  await stillFree(r, 'a slot');
  // Move buttons: the selected Label up; Direction of the root; Remove; a Tile setting; a colour draft; undo and redo.
  await click(r, WR, '.outline [data-path="root.children.2"]');
  await click(r, WR, '.outline .moves [data-dir="up"]');
  check('the move button Up moves the Label above the Text', (await design(r)).root.children[1]?.type === 'badge', JSON.stringify((await design(r)).root.children.map(c => c.type)));
  await stillFree(r, 'a move button');
  await click(r, WR, '.outline [data-path="root"]');
  await setInput(r, SET, '#dz-set-dir', 'row', 'change');
  check('Direction Side by side makes the root a row', (await design(r)).root.type === 'row', (await design(r)).root.type);
  await stillFree(r, 'Direction');
  await setInput(r, SET, '#dz-set-dir', 'column', 'change');
  await click(r, WR, '.outline [data-path="root.children.1"]');
  await click(r, SET, '.remove-part');
  check('Remove part removes the Label', (await design(r)).root.children.filter(c => c.type === 'badge').length === 0, JSON.stringify((await design(r)).root.children.map(c => c.type)));
  await stillFree(r, 'a remove');
  await click(r, WR, '.crumb');
  await setInput(r, SET, '#dz-set-tile-radius', '20', 'change');
  check('a Tile setting (Radius 20) is written to the free design\'s tile', (await design(r)).tile?.radius === 20, JSON.stringify((await design(r)).tile));
  await stillFree(r, 'a Tile setting');
  const before = await r.evaluate(`window.__configs.length`);
  await click(r, SET, '.colour[data-key="tile-background"] .swatch[data-colour="custom"]');
  await r.evaluate(`(() => { const i = ${SET}.querySelector('#dz-set-tile-background-pick'); for (const v of ['#203040', '#304050']) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } return 1; })()`);
  await r.evaluate(settle);
  check('…a colour picker\'s draft is drawn and is no edit', !(await design(r)).tile?.background, JSON.stringify((await design(r)).tile));
  await r.evaluate(`(() => { const i = ${SET}.querySelector('#dz-set-tile-background-pick'); i.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
  await r.evaluate(settle);
  check('…its change is the edit', (await design(r)).tile?.background === '#304050', JSON.stringify((await design(r)).tile));
  await stillFree(r, 'a colour picker');
  for (let i = 0; i < 3; i++) await click(r, R, '.undo');
  await stillFree(r, 'three undos');
  for (let i = 0; i < 3; i++) await click(r, R, '.redo');
  check('…and three redos bring the colour back', (await design(r)).tile?.background === '#304050', JSON.stringify((await design(r)).tile));
  await stillFree(r, 'three redos');
  // Text's settings: Shows has Own text only; the text edited.
  await click(r, WR, '.outline [data-path="root.children.1"]');
  const ts = await r.evaluate(`(() => { const s = ${SET}; return { shows: [...(s.querySelector('#dz-set-source')?.options ?? [])].map(o => o.value + ':' + o.textContent.trim()), text: !!s.querySelector('#dz-set-text') }; })()`);
  check('a Text\'s settings: Shows offers Own text alone, and the Text field', ts.shows.join() === 'own:Own text' && ts.text, JSON.stringify(ts));
  await setInput(r, SET, '#dz-set-text', 'Góðan dag', 'change');
  check('…a text typed there is the part\'s text', (await design(r)).root.children[1]?.text === 'Góðan dag', JSON.stringify((await design(r)).root.children[1]));
  await stillFree(r, 'a text edit');
  // Unpublished: Publish is a plain button; Show on dashboard stands in Use on's place, unavailable until published.
  const pb = await r.evaluate(`(() => { const p = ${R}.querySelector('header .publish'); return { aria: p?.getAttribute('aria-disabled') ?? null, disabled: p?.disabled, text: p?.textContent.trim() }; })()`);
  const pl0 = await placeBits(r);
  check('an unpublished free tile: Publish is a plain button, and Show on dashboard stands in Use on\'s place, unavailable and saying why',
    pb.aria === null && pb.disabled === false && pb.text === 'Publish' && pl0.special && !pl0.useon && pl0.label === 'Show on dashboard'
    && pl0.disabled === 'true' && pl0.why === FIRST, JSON.stringify({ pb, pl0 }));
  const cfgN = await r.evaluate(`window.__configs.length`);
  await r.clickAt(await centre(r, `${R}.querySelector('.special-btn')`)); await r.evaluate(settle);
  const pnl = await r.evaluate(`(() => { const p = ${R}.querySelector('#dz-special'); return p ? { why: p.querySelector('.useon-why')?.textContent.trim(), publish: p.querySelector('.useon-publish')?.textContent.trim(),
    box: !!p.querySelector('#dz-special-box'), focus: (${DEEP})?.classList.contains('useon-publish') } : null; })()`);
  check('…pressed, its panel says to publish first, with a Publish button (focus on it), and no box yet; no config sent',
    pnl?.why === FIRST && pnl.publish === 'Publish' && !pnl.box && pnl.focus && (await r.evaluate(`window.__configs.length`)) === cfgN && before <= cfgN, JSON.stringify(pnl));
  await r.key('Escape', 'Escape', 27); await r.evaluate(settle);
  check('…Escape closes the panel, focus back on Show on dashboard, the designer still open',
    !(await r.evaluate(`!!${R}.querySelector('#dz-special')`)) && (await r.evaluate(`(${DEEP})?.classList.contains('special-btn')`)) && (await r.evaluate(`!!${D}`)));
  // Save, back to the list, reopen: the same JSON, still free.
  await click(r, R, 'header .save'); await sleep(200); await r.evaluate(settle);
  const saved = await stored(r, 'stofa_yfirlit');
  const drawnJ = JSON.stringify(await design(r));
  check('Save stores the free design as it is', saved === drawnJ && JSON.parse(saved).free === true, saved);
  await r.evaluate(`${R}.querySelector('.back').click()`); await r.evaluate(settle);
  const row = await r.evaluate(`(() => { const w = ${R}.querySelector('.mine .row[data-id="stofa_yfirlit"]'); return w ? { chip: w.querySelector('.chip.free')?.textContent.trim(), kinds: !!w.querySelector('.kinds') } : null; })()`);
  check('…My designs lists it with the chip Free tile and no kinds', row?.chip === 'Free tile' && !row.kinds, JSON.stringify(row));
  await click(r, R, '.mine .row[data-id="stofa_yfirlit"] .open'); await sleep(200); await r.evaluate(settle);
  check('…reopened: the same JSON, still free, not unsaved', JSON.stringify(await design(r)) === saved
    && !(await r.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`)), JSON.stringify(await design(r)));
  // Closing the designer (forced close) with an unsaved edit, and opening again: the edit kept, still free.
  await click(r, WR, '.outline [data-path="root.children.1"]');
  await setInput(r, SET, '#dz-set-text', 'Gott kvöld', 'change');
  const edited = JSON.stringify(await design(r));
  const unsavedNow = await r.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`);
  await r.evaluate(`${R}.querySelector('dialog').close()`); await sleep(400);
  await openDesigner(r);
  await click(r, R, '.mine .row[data-id="stofa_yfirlit"] .open'); await sleep(200); await r.evaluate(settle);
  check('…an unsaved edit, the dialog closed by the page, opened again: the edit was saved, the design still free',
    unsavedNow && edited !== saved && JSON.stringify(await design(r)) === edited && (await design(r)).free === true
    && (await stored(r, 'stofa_yfirlit')) === edited, JSON.stringify({ unsavedNow, now: await design(r) }));
  // Zero and many devices: the one free tile either way.
  await r.evaluate(`(() => { ${D}.hass = { ...window.__hass, devices: {}, entities: {}, states: {} }; return 1; })()`);
  await sleep(300); await r.evaluate(settle); await sleep(200);
  const none = await benchCard(r);
  check('with no device discovered at all: still exactly the one free tile, no "No devices found."',
    none && none.tiles === 1 && none.free === 1 && none.ids.join() === 'special:0' && !none.empty && none.notices === 0, JSON.stringify(none));
  await r.evaluate(`(() => { ${D}.hass = window.__hass; return 1; })()`); await sleep(300); await r.evaluate(settle);
  await sleep(300); await r.evaluate(settle);
  const prev = await r.evaluate(`(() => { const p = ${PR}; const tiles = (sel) => { const c = p.querySelector(sel + ' ha-device-dashboard'); const sr = c?.shadowRoot;
      return sr ? { free: sr.querySelectorAll('.tile--free').length, tiles: sr.querySelectorAll('.tile').length, w: Math.round(sr.querySelector('.tile--free')?.getBoundingClientRect().width ?? 0), inert: c.inert } : null; };
    return { cap: p.querySelector('.prev-free-cap')?.textContent.trim() ?? null, narrowCap: p.querySelector('.prev-narrow-cap')?.textContent.trim() ?? null,
      main: tiles('.prev-host'), narrow: tiles('.prev-narrow-host'), pins: !!p.querySelector('#dz-pin'), live: !!p.querySelector('#dz-live') }; })()`);
  check('Preview on a free rows tile: "As it shows in Special tiles." over one free tile, "On a 150 px tile." over a second at 150 px, both inert; no pins, Live controls there',
    prev.cap === 'As it shows in Special tiles.' && prev.narrowCap === 'On a 150 px tile.' && prev.main?.free === 1 && prev.main.tiles === 1 && prev.main.inert
    && prev.narrow?.free === 1 && prev.narrow.tiles === 1 && Math.abs(prev.narrow.w - 150) <= 1 && prev.narrow.inert && prev.main.w > 200 && !prev.pins && prev.live, JSON.stringify(prev));
  check('free tiles, rows: no service call and no page error', (await actuations(r)).length === 0 && r.errors.length === 0, JSON.stringify(r.errors));
  await r.close();

  // ── from a free design to a device design and back ──
  const KT = { name: 'Kort mælt', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }, { type: 'value', entity: 'sensor.eldhus_relay_switch_0_power' }] } };
  const sw = await newPage('dist', { ...freeCfg, designs: { ...freeCfg.designs, kort_maelt: KT } });
  await seedFree(sw);
  await openDesigner(sw);
  const deviceBench = () => sw.evaluate(`(() => { const w = ${WR}; return { picker: !!w.querySelector('#dz-device'), device: w.querySelector('#dz-device')?.value ?? '',
    parts: w.querySelectorAll('.palette .part').length, toggle: !!w.querySelector('.part[data-part="switch"]'), tied: w.querySelector('.tile-tied')?.textContent.trim() ?? null,
    layout: w.querySelector('#dz-layout')?.checked ?? null, free: !!w.querySelector('.free-bench') }; })()`);
  await click(sw, R, '.dash .row[data-id="kort_maelt"] .open'); await sleep(300); await sw.evaluate(settle);
  const d0 = await deviceBench();
  await sw.evaluate(`${R}.querySelector('.back').click()`); await sw.evaluate(settle);
  await click(sw, R, '.mine .row[data-id="veggspjald"] .open'); await sleep(300); await sw.evaluate(settle);
  const fv = await deviceBench();
  const fvCard = await benchCard(sw);
  check('a free canvas opened after a device design: the line, no picker, its one tile',
    fv.free && !fv.picker && fv.tied === null && fvCard?.tiles === 1 && fvCard.ids.join() === 'special:0', JSON.stringify({ fv, fvCard }));
  // A free rows design has Show layout: turned on there, it is the remembered choice the device design opens with.
  await sw.evaluate(`${R}.querySelector('.back').click()`); await sw.evaluate(settle);
  await click(sw, R, '.mine .row[data-id="yfirlit"] .open'); await sleep(300); await sw.evaluate(settle);
  const yLayout0 = await sw.evaluate(`${WR}.querySelector('#dz-layout')?.checked ?? null`);
  await click(sw, WR, '#dz-layout');
  const yLayout1 = await sw.evaluate(`${WR}.querySelector('#dz-layout')?.checked ?? null`);
  await sw.evaluate(`${R}.querySelector('.back').click()`); await sw.evaluate(settle);
  await click(sw, R, '.dash .row[data-id="kort_maelt"] .open'); await sleep(300); await sw.evaluate(settle);
  const d1 = await deviceBench();
  const remembered = await sw.evaluate(`localStorage.getItem('${LAYOUT_KEY}')`);
  check('…the device design opened again: its picker and device, its parts, its tied note as the first time, and Show layout as remembered (turned on on the free rows tile)',
    d1.picker && !d1.free && d1.device !== '' && d1.device === d0.device && d1.parts === d0.parts && d1.toggle && d1.tied && d1.tied === d0.tied
    && d0.layout === false && yLayout0 === false && yLayout1 === true && remembered === '1' && d1.layout === true, JSON.stringify({ d0, d1, yLayout0, yLayout1, remembered }));
  const dc = await benchCard(sw);
  check('…its card draws the device\'s tile, not a free one', dc && dc.free === 0 && dc.ids.length === 1 && dc.ids[0] === d1.device, JSON.stringify(dc));
  // A device the user picked survives a free design handed to the same workbench in between. (Through
  // the lists the workbench is made afresh for every design, so a pick never outlives a visit to them.)
  await click(sw, WR, '#dz-layout');
  const other = await sw.evaluate(`[...${WR}.querySelector('#dz-device').options].map(o => o.value).find(v => v && v !== ${WR}.querySelector('#dz-device').value) ?? ''`);
  await setInput(sw, WR, '#dz-device', other, 'change');
  await sw.evaluate(`(async () => { const w = ${WB}; window.__kortDesign = w.design; w.design = ${JSON.stringify(FREE_VS)}; await w.updateComplete; return 1; })()`);
  await sw.evaluate(settle);
  const midFree = await deviceBench();
  await sw.evaluate(`(async () => { const w = ${WB}; w.design = window.__kortDesign; await w.updateComplete; return 1; })()`);
  await sw.evaluate(settle);
  const d2 = await deviceBench();
  check('…a device picked on the device design, a free design given to the same workbench, the device design again: still the picked device',
    other !== '' && other !== d0.device && midFree.free && d2.device === other, JSON.stringify({ other, d0: d0.device, mid: midFree.free, d2: d2.device }));
  check('switching: no service call and no page error', (await actuations(sw)).length === 0 && sw.errors.length === 0, JSON.stringify(sw.errors));
  await sw.close();

  // ── the free design from the dashboard: its value's entity, read-only ──
  const yv = await newPage('dist', freeCfg);
  await seedFree(yv);
  await openDesigner(yv);
  const yrow = await yv.evaluate(`(() => { const out = {}; for (const l of ['mine', 'dash']) { const w = ${R}.querySelector('.' + l + ' .row[data-id="yfirlit"]');
    out[l] = w ? (w.querySelector('.chip.free')?.textContent.trim() ?? null) : 'no row'; } return out; })()`);
  check('both lists mark Yfirlit Free tile', yrow.mine === 'Free tile' && yrow.dash === 'Free tile', JSON.stringify(yrow));
  await click(yv, R, '.mine .row[data-id="yfirlit"] .open'); await sleep(300); await yv.evaluate(settle);
  await click(yv, WR, '.outline [data-path="root.children.1"]');
  const ent = await yv.evaluate(`(() => { const s = ${SET}; const r = s.querySelector('#dz-set-entity');
    return { note: !!s.querySelector('.free-entity'), value: r?.value ?? null, options: [...(r?.options ?? [])].map(o => o.value) }; })()`);
  check('a free design\'s value with an entity: Reads lists the readings of that entity\'s device (Eldhús relay\'s power and energy), its own chosen; no read-only note',
    !ent.note && ent.value === 'sensor.eldhus_relay_switch_0_power'
    && [...ent.options].sort().join() === 'sensor.eldhus_relay_switch_0_energy,sensor.eldhus_relay_switch_0_power', JSON.stringify(ent));
  await setInput(yv, SET, '#dz-set-entity', 'sensor.eldhus_relay_switch_0_energy', 'change');
  check('…choosing the other reading changes the part\'s entity, one edit, the design still free',
    JSON.stringify((await design(yv)).root.children[1]) === JSON.stringify({ type: 'value', entity: 'sensor.eldhus_relay_switch_0_energy' }) && (await design(yv)).free === true,
    JSON.stringify((await design(yv)).root.children[1]));
  await yv.evaluate(`${R}.querySelector('.undo').click()`); await yv.evaluate(settle);
  check('…and one undo puts it back', (await design(yv)).root.children[1].entity === 'sensor.eldhus_relay_switch_0_power');
  const pubY = await yv.evaluate(`(() => { const r = ${R}; return { unpublish: !!r.querySelector('header .unpublish'), aria: r.querySelector('header .publish')?.getAttribute('aria-disabled') ?? null }; })()`);
  const plY = await placeBits(yv);
  check('…published already: Unpublish in the bar, and Show on dashboard available (no Use on)',
    pubY.unpublish && pubY.aria === null && plY.special && !plY.useon && plY.disabled === null, JSON.stringify({ pubY, plY }));
  await yv.close();

  // ── an invalid free design ──
  const BROTIN = { name: 'Brotin', free: true, root: { type: 'column', children: [{ type: 'text', text: 'Brotin' }, { type: 'value', role: 'power' }] } };
  const NAFN = { name: 'Nafn', free: true, root: { type: 'column', children: [{ type: 'text', text: 'Nafn' }, { type: 'text', source: 'name' }] } };
  const iv = await newPage('dist', freeCfg);
  await seedFree(iv, { version: 1, designs: [...FREE_STORE.designs, { id: 'brotin', design: BROTIN, updated: T }, { id: 'nafn', design: NAFN, updated: T }] });
  await openDesigner(iv);
  check('an invalid free design is listed with the chip Free tile', (await text(iv, R, '.mine .row[data-id="brotin"] .chip.free')) === 'Free tile');
  await click(iv, R, '.mine .row[data-id="brotin"] .open'); await sleep(300); await iv.evaluate(settle);
  const ivs = await iv.evaluate(`(() => { const w = ${WR}; return { status: w.querySelector('.tile-status.warn')?.textContent.trim() ?? null,
    errors: [...${R}.querySelectorAll('.chip.warn')].map(c => c.textContent.trim()), outline: w.querySelectorAll('.outline [data-path]').length }; })()`);
  const ivc = await benchCard(iv);
  check('…opened: the line under the tile names the part in the designer\'s words, the error chip, the outline drawn',
    ivs.status === 'The design has an error, so the card draws its error tile: Power value reads a device, and a free tile belongs to none. Remove it to fix this.'
    && ivs.errors.includes('1 error') && ivs.outline === 3, JSON.stringify(ivs));
  check('…the card draws its error tile as the one free tile (special:0)', ivc && ivc.tiles === 1 && ivc.free === 1 && ivc.ids.join() === 'special:0', JSON.stringify(ivc));
  await click(iv, WR, '.outline [data-path="root.children.1"]');
  await click(iv, SET, '.remove-part');
  const fixed = await design(iv);
  check('…removing that part makes it valid and free; nothing crashed', fixed.root.children.length === 1 && fixed.free === true
    && !(await iv.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`)) && iv.errors.length === 0, JSON.stringify({ fixed, errors: iv.errors }));
  // A hand-written Text showing the device's name: Shows says so, with why; Own text fixes it.
  await iv.evaluate(`${R}.querySelector('.back').click()`); await iv.evaluate(settle);
  if (await iv.evaluate(`!!${R}.querySelector('.prompt')`)) await click(iv, R, '.prompt .discard');
  await click(iv, R, '.mine .row[data-id="nafn"] .open'); await sleep(300); await iv.evaluate(settle);
  await click(iv, WR, '.outline [data-path="root.children.1"]');
  const nt = await iv.evaluate(`(() => { const s = ${SET}; const sel = s.querySelector('#dz-set-source');
    return { value: sel?.value, options: [...(sel?.options ?? [])].map(o => o.value + ':' + o.textContent.trim()), why: s.querySelector('.free-text-why')?.textContent.trim() ?? null, text: !!s.querySelector('#dz-set-text') }; })()`);
  check('a free tile\'s Text showing the device name (hand-written): Shows reads Device name, the line says why, no Text field yet',
    nt.value === 'name' && nt.options.join() === 'name:Device name,own:Own text' && !nt.text
    && nt.why === 'Device name comes from a device, and a free tile belongs to none. Choose Own text to fix this.', JSON.stringify(nt));
  await setInput(iv, SET, '#dz-set-source', 'own', 'change');
  const nfx = await design(iv);
  const ntAfter = await iv.evaluate(`(() => { const s = ${SET}; return { value: s.querySelector('#dz-set-source')?.value, why: !!s.querySelector('.free-text-why'), text: !!s.querySelector('#dz-set-text') }; })()`);
  check('…choosing Own text fixes it: own text, no source, valid and free, the line gone, the Text field shown',
    nfx.free === true && nfx.root.children[1].source === undefined && typeof nfx.root.children[1].text === 'string' && ntAfter.value === 'own' && !ntAfter.why && ntAfter.text
    && !(await iv.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`)), JSON.stringify({ nfx, ntAfter }));
  await iv.close();

  // ── a free canvas: Text and Label by tap and by drag ──
  const cv = await newPage('dist', freeCfg);
  await startFree(cv, 'Veggur', 'canvas');
  await click(cv, R, '.create'); await sleep(300); await cv.evaluate(settle);
  const cparts = await cv.evaluate(`[...${WR}.querySelectorAll('.palette .part')].map(b => b.dataset.part).filter(p => !p.startsWith('info:'))`);
  check('a free canvas offers Row, Column, Grid, Text and Label (no Space)', cparts.join() === 'row,column,grid,text,badge', JSON.stringify(cparts));
  await cv.clickAt(await centre(cv, `${WR}.querySelector('.part[data-part="badge"]')`)); await cv.evaluate(settle);
  const ct = (await design(cv)).root.children.map(c => `${c.type}@${c.at.x},${c.at.y},${c.at.w},${c.at.h}`);
  check('…a tap on Label places it at the first free place, 4 × 1', ct.join() === 'text@1,1,8,1,badge@9,1,4,1', JSON.stringify(ct));
  const cr = await rectsOf(cv, 'root');
  await cv.drag(await centre(cv, `${WR}.querySelector('.part[data-part="text"]')`), { x: cr[0].x + cr[0].w * 0.4, y: cr[0].y + cr[0].w / 12 * 2.5 }, { steps: 12 });
  await cv.evaluate(settle);
  const cd = (await design(cv)).root.children.map(c => `${c.type}@${c.at.y}`);
  check('…a Text dragged onto row 3 is placed there', cd.join() === 'text@1,badge@1,text@3', JSON.stringify(cd));
  await cv.clickAt(await centre(cv, `${WR}.querySelector('.part[data-part="row"]')`)); await cv.evaluate(settle);
  const crow = (await design(cv)).root.children[3];
  check('…a Row (6 × 4) tapped in is fitted into the free columns beside them: column 9, row 2, 4 wide, and said so',
    crow?.type === 'row' && JSON.stringify(crow.at) === '{"x":9,"y":2,"w":4,"h":4}' && (await text(cv, WR, '.refusal')) === 'Row added at column 9, row 2, 4 wide.',
    JSON.stringify({ crow, why: await text(cv, WR, '.refusal') }));
  await stillFree(cv, 'canvas adds');
  const cvc = await benchCard(cv);
  check('…one free tile on the card', cvc && cvc.tiles === 1 && cvc.ids.join() === 'special:0', JSON.stringify(cvc));
  check('free canvas: no service call and no page error', (await actuations(cv)).length === 0 && cv.errors.length === 0, JSON.stringify(cv.errors));
  await cv.close();

  // ── a phone ──
  const ph = await newPage('dist', freeCfg, [412, 915]);
  await ph.phone();
  await openDesigner(ph);
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.new-design')`)); await ph.evaluate(settle);
  await setInput(ph, R, '#dz-new-name', 'Sími');
  await ph.touch.tap(await centre(ph, `${R}.querySelector('input[name="dz-for"][value="free"]')`)); await ph.evaluate(settle);
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.create')`)); await sleep(300); await ph.evaluate(settle);
  check('on a phone: a free tile started by touch opens the workbench', (await design(ph))?.free === true && !!(await ph.evaluate(`${WR}.querySelector('.free-bench')`)));
  await chooseTab(ph, 'parts');
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.part[data-part="text"]')`)); await ph.evaluate(settle);
  check('…a tap on Text adds it', (await design(ph)).root.children.filter(c => c.type === 'text').length === 2, JSON.stringify((await design(ph)).root));
  await chooseTab(ph, 'outline');
  const po = await ph.evaluate(PANELS);
  await chooseTab(ph, 'preview');
  const pp = await ph.evaluate(PANELS);
  await sleep(300); await ph.evaluate(settle);
  const ppCards = await ph.evaluate(`(() => { const p = ${PR}; const vis = (el) => !!el && el.getClientRects().length > 0;
    return { cap: p.querySelector('.prev-free-cap')?.textContent.trim(), narrowCap: p.querySelector('.prev-narrow-cap')?.textContent.trim(),
      cards: [...p.querySelectorAll('.prev-host ha-device-dashboard, .prev-narrow-host ha-device-dashboard')].filter(vis).length,
      free: [...p.querySelectorAll('ha-device-dashboard')].map(c => c.shadowRoot?.querySelectorAll('.tile--free').length ?? 0) }; })()`);
  check('…the tabs: Outline shows the outline alone; Preview its two captions and its two free tiles',
    po.outline && !po.parts && po.selected.join() === 'outline' && pp.preview && !pp.outline && ppCards.cap === 'As it shows in Special tiles.'
    && ppCards.narrowCap === 'On a 150 px tile.' && ppCards.cards === 2 && ppCards.free.join() === '1,1', JSON.stringify({ po, pp, ppCards }));
  const wide = await ph.evaluate(`document.documentElement.scrollWidth <= 412`);
  check('…nothing wider than the screen; no service call, no page error', wide && (await actuations(ph)).length === 0 && ph.errors.length === 0, JSON.stringify(ph.errors));
  await ph.close();

  await freePlace({ FIRST, VIEWS_NOTE, placeBits, toast, stored, stillFree });
  await freeFromDevice({ stillFree });
  await freeHouseInfo({ stillFree, benchCard, stored });
  await freeControls();

  if (FREE_SHOT) {
    const shotOf = (v) => FREE_SHOT.replace('{v}', v);
    const quiet = async (pg, y) => { await pg.mouse.move(2, y, false); await pg.evaluate(`${D} && (${D}._toast = undefined)`); await sleep(200); };
    // The design list with a free row, and New design with Free tile chosen, at 1280 × 800.
    const fa = await newPage('dist', freeCfg);
    await seedFree(fa);
    await openDesigner(fa);
    await sleep(200); await fa.evaluate(settle);
    await quiet(fa, 790);
    await fa.shot(shotOf('-list'));
    await click(fa, R, '.new-design');
    await setInput(fa, R, '#dz-new-name', 'Stofa yfirlit');
    const has = await fa.evaluate(`!!${R}.querySelector('input[name="dz-for"][value="free"]')`);
    if (has) await click(fa, R, 'input[name="dz-for"][value="free"]');
    await quiet(fa, 790);
    await fa.shot(shotOf('-new'));
    await fa.close();
    if (has) {
      // The workbench with a new free tile: rows and canvas at 1280 × 800, rows on a phone.
      for (const [layout, v] of [['rows', ''], ['canvas', '-canvas']]) {
        const fb = await newPage('dist', freeCfg);
        await startFree(fb, 'Stofa yfirlit', layout);
        await click(fb, R, '.create');
        await sleep(300); await fb.evaluate(settle);
        await click(fb, WR, '.part[data-part="badge"]');
        await sleep(300); await fb.evaluate(settle);
        await quiet(fb, 790);
        await fb.shot(shotOf(v));
        await fb.close();
      }
      const fc = await newPage('dist', freeCfg, [412, 915]);
      await fc.phone();
      await startFree(fc, 'Stofa yfirlit');
      await fc.touch.tap(await centre(fc, `${R}.querySelector('.create')`));
      await sleep(300); await fc.evaluate(settle);
      await chooseTab(fc, 'parts');
      await fc.touch.tap(await centre(fc, `${WR}.querySelector('.part[data-part="badge"]')`));
      await sleep(300); await fc.evaluate(settle);
      await quiet(fc, 900);
      await fc.shot(shotOf('-phone'));
      await fc.close();
      // House info: Parts at 1280 × 800 ('-info'), a tile of several items with
      // one selected ('-info-settings'), and Parts on a phone ('-info-phone').
      const hasInfo = async (pg) => pg.evaluate(`!!${WR}.querySelector('#dz-info-h')`);
      const fi = await newPage('dist', freeCfg);
      await startFree(fi, 'Hús', 'rows');
      await click(fi, R, '.create'); await sleep(300); await fi.evaluate(settle);
      if (await hasInfo(fi)) {
        await fi.evaluate(`[...${WR}.querySelectorAll('.info-parts .part')].at(-1).scrollIntoView({ block: 'end' })`);
        await quiet(fi, 790);
        await fi.shot(shotOf('-info'));
        await click(fi, WR, '#dz-info-name');
        for (const k of ['lights_on', 'offline', 'low_battery', 'power_now', 'clock']) {
          await click(fi, WR, '.outline [data-path="root"]');
          await click(fi, WR, `.part[data-part="info:${k}"]`);
        }
        await click(fi, WR, '#dz-info-name');
        await click(fi, WR, '.outline [data-path="root.children.1.children.1"]');
        await setInput(fi, SET, '#dz-set-as', 'list', 'change');
        await fi.evaluate(`${WR}.querySelector('hdd-dz-settings').scrollIntoView({ block: 'end' })`);
        await sleep(300); await quiet(fi, 790);
        await fi.shot(shotOf('-info-settings'));
      }
      await fi.close();
      const fj = await newPage('dist', freeCfg, [412, 915]);
      await fj.phone();
      await startFree(fj, 'Hús');
      await fj.touch.tap(await centre(fj, `${R}.querySelector('.create')`));
      await sleep(300); await fj.evaluate(settle);
      await chooseTab(fj, 'parts');
      if (await hasInfo(fj)) {
        await fj.evaluate(`${WR}.querySelector('#dz-info-h').scrollIntoView({ block: 'center' })`);
        await quiet(fj, 900);
        await fj.shot(shotOf('-info-phone'));
      }
      await fj.close();
    }
    // A published free tile with a reading and a switch: the edit bar with its
    // panel open ('-place'), and Preview cut to its own box ('-preview').
    const fp = await newPage('dist', { ...freeCfg, designs: { ...freeCfg.designs, rofar: FREE_SW } });
    await seedFree(fp, { version: 1, designs: [...FREE_STORE.designs, { id: 'rofar', design: FREE_SW, updated: T, publishedAs: 'rofar' }] });
    await openDesigner(fp);
    await click(fp, R, '.mine .row[data-id="rofar"] .open'); await sleep(400); await fp.evaluate(settle);
    const btn = (await fp.evaluate(`!!${R}.querySelector('.special-btn')`)) ? '.special-btn' : '.useon-btn';
    await fp.clickAt(await centre(fp, `${R}.querySelector('${btn}')`)); await sleep(300); await fp.evaluate(settle);
    await quiet(fp, 790);
    await fp.shot(shotOf('-place'));
    if (await fp.evaluate(`!!${R}.querySelector('#dz-useon, #dz-special')`)) { await fp.key('Escape', 'Escape', 27); await sleep(200); await fp.evaluate(settle); }
    await sleep(500); await quiet(fp, 790);
    const pvBox = await fp.evaluate(`(() => { const b = ${PV}.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: Math.min(b.height, 800 - b.y), scale: 1 }; })()`);
    await fp.shot(shotOf('-preview'), pvBox);
    await fp.close();
    // Add from a device: the device list ('-from-list'), a chosen device with
    // both boxes ticked ('-from-device'), and a finished mixed tile
    // ('-from-tile') at 1280 × 800; the chosen device on a phone ('-from-phone').
    const fd = await newPage('dist', freeCfg, [1280, 800], false, 'module', 'off', false, 'free');
    await startFree(fd, 'Úti yfirlit', 'rows');
    await click(fd, R, '.create'); await sleep(300); await fd.evaluate(settle);
    await quiet(fd, 790);
    await fd.shot(shotOf('-from-list'));
    await click(fd, WR, '.from-device[data-from="vs"]');
    await click(fd, WR, '#dz-sensor-name');
    await click(fd, WR, '#dz-sensor-device');
    await quiet(fd, 790);
    await fd.shot(shotOf('-from-device'));
    for (const id of ['sensor.vedurstod_hiti', 'sensor.vedurstod_raki']) {
      await click(fd, WR, '.outline [data-path="root"]');
      await click(fd, WR, `.part[data-part="entity:${id}"]`);
    }
    await click(fd, WR, '.outline [data-path="root"]');
    await click(fd, WR, '.part[data-part="entity:switch.vedurstod_hitari"]');
    await click(fd, WR, '.from-back');
    await setInput(fd, WR, '#dz-find', 'eldhús');
    await click(fd, WR, '.from-device');
    await click(fd, WR, '.outline [data-path="root"]');
    await click(fd, WR, '.from-readings .part');
    await click(fd, WR, '.outline [data-path="root"]');
    await click(fd, WR, '.part[data-part="badge"]');
    await click(fd, WR, '.crumbs .crumb');
    await sleep(300); await quiet(fd, 790);
    await fd.shot(shotOf('-from-tile'));
    await fd.close();
    const fe = await newPage('dist', freeCfg, [412, 915], false, 'module', 'off', false, 'free');
    await fe.phone();
    await startFree(fe, 'Úti yfirlit');
    await fe.touch.tap(await centre(fe, `${R}.querySelector('.create')`));
    await sleep(300); await fe.evaluate(settle);
    await chooseTab(fe, 'parts');
    await fe.touch.tap(await centre(fe, `${WR}.querySelector('.from-device[data-from="vs"]')`));
    await fe.touch.tap(await centre(fe, `${WR}.querySelector('#dz-sensor-name')`));
    await fe.evaluate(`${WR}.querySelector('.from-back').scrollIntoView({ block: 'center' })`);
    await sleep(200); await quiet(fe, 900);
    await fe.shot(shotOf('-from-phone'));
    await fe.close();
    console.log(`(free tile screenshots saved beside ${shotOf('')})`);
  }
}

/** A free tile's Add from a device: any device's readings and switches, by
 *  keyboard, mouse and touch; the cases a card's discovery would hide. */
/** The house info items as Parts lists them, under House and System. */
const INFO_HOUSE = ['lights_on:Lights on', 'switches_on:Switches on', 'covers_open:Covers open', 'openings_open:Doors / windows open', 'locks_unlocked:Locks unlocked',
  'alerts:Alerts', 'power_now:Power now', 'people_home:People home', 'clock:Clock', 'date:Date'];
const INFO_SYSTEM = ['offline:Devices offline', 'attention:Needs attention', 'low_battery:Low batteries', 'lowest_battery:Lowest battery',
  'updates:Updates waiting', 'devices:Devices', 'ha_version:Home Assistant version'];

async function freeHouseInfo({ stillFree, benchCard, stored }) {
  section('free tiles: House info');
  const PCARD1 = `${PR}.querySelector('.prev-host ha-device-dashboard')`;
  const infoBits = (pg) => pg.evaluate(`(() => { const w = ${WR}; const h = w.querySelector('#dz-info-h');
    const heads = [...w.querySelectorAll('.palette h4')].map(x => x.textContent.trim());
    return { head: h?.textContent.trim() ?? null, heads, subs: [...w.querySelectorAll('.palette > h5')].map(x => x.textContent.trim()),
      house: [...w.querySelectorAll('.info-parts[aria-labelledby="dz-info-house"] .part')].map(b => b.dataset.part.slice(5) + ':' + b.textContent.trim()),
      system: [...w.querySelectorAll('.info-parts[aria-labelledby="dz-info-system"] .part')].map(b => b.dataset.part.slice(5) + ':' + b.textContent.trim()),
      box: w.querySelector('#dz-info-name')?.closest('label')?.textContent.trim() ?? null }; })()`);
  /** The text a part draws on a card's free tile, by its design path, and its classes. */
  const drawn = (pg, card, path) => pg.evaluate(`(() => { const el = ${card}?.shadowRoot?.querySelector('.tile--free [data-p="${path}"]');
    return el ? { text: el.textContent.replace(/\\s+/g, ' ').trim(), warn: el.classList.contains('dz-info-warn'), clear: el.classList.contains('dz-info-clear') } : null; })()`);
  const said = (pg) => text(pg, WR, '.refusal');
  const atTile = (pg) => click(pg, WR, '.outline [data-path="root"]');
  const tapPart = async (pg, id) => { await pg.clickAt(await centre(pg, `${WR}.querySelector('.part[data-part="${id}"]')`)); await pg.evaluate(settle); };
  const setState = async (pg, id, state) => {
    await pg.evaluate(`(() => { const h = window.__hass; const n = { ...h, states: { ...h.states, ${JSON.stringify(id)}: { ...h.states[${JSON.stringify(id)}], state: ${JSON.stringify(state)} } } };
      window.__hass = n; ${D}.hass = n; return 1; })()`);
    // A house info tile takes a push as a sensor change: drawn within the card's 2 s window.
    await sleep(2400); await pg.evaluate(settle);
  };
  /** One change in Settings is one undo step: Undo gives `before`, Redo `after` again. */
  const oneStep = async (pg, before, label) => {
    const after = JSON.stringify(await design(pg));
    await click(pg, R, '.undo');
    const undone = JSON.stringify(await design(pg));
    await click(pg, R, '.redo');
    const redone = JSON.stringify(await design(pg));
    check(`…${label}: one undo step`, undone === before && redone === after && after !== before, JSON.stringify({ before, undone, after }));
  };
  const select = (pg, sel, value) => setInput(pg, SET, sel, value, 'change');
  const now = async (pg) => JSON.stringify(await design(pg));

  // ── a device design has no House info ──
  const dv = await newPage('dist', CONFIG);
  await openDesigner(dv);
  await click(dv, R, '.new-design');
  await setInput(dv, R, '#dz-new-name', 'Eldhús rofi');
  await click(dv, R, '.pill[data-kind="relay"]');
  await click(dv, R, '.create'); await sleep(300); await dv.evaluate(settle);
  const dvb = await infoBits(dv);
  check('a device design: no House info, no house info part, no box', dvb.head === null && !dvb.heads.includes('House info') && !dvb.house.length && !dvb.system.length && dvb.box === null, JSON.stringify(dvb));
  await dv.close();

  // ── a free rows design ──
  const a = await newPage('dist', freeCfg);
  await startFree(a, 'Hús', 'rows');
  await click(a, R, '.create'); await sleep(300); await a.evaluate(settle);
  const ib = await infoBits(a);
  check('a free design: House info after Show and before Add from a device, its House and System headings and the Add with name box',
    ib.head === 'House info' && ib.heads.join() === 'Layout,Show,House info,Add from a device' && ib.subs.join() === 'House,System' && ib.box === 'Add with name', JSON.stringify(ib));
  check('…every item listed, by its name, under its heading', ib.house.join() === INFO_HOUSE.join() && ib.system.join() === INFO_SYSTEM.join(), JSON.stringify(ib));
  // A tap: the part.
  await atTile(a);
  await tapPart(a, 'info:lights_on');
  let d = await design(a);
  check('a tap on Lights on adds { type: value, info: lights_on } at the end of the tile', JSON.stringify(d.root.children.at(-1)) === JSON.stringify({ type: 'value', info: 'lights_on' }), JSON.stringify(d.root.children));
  check('…said "Lights on value added to the tile"', (await said(a)) === 'Lights on value added to the tile', await said(a));
  await stillFree(a, 'a house info part');
  const LP = `root.children.${d.root.children.length - 1}`;
  const l0 = await drawn(a, BCARD, LP);
  check('…the workbench tile draws the fleet\'s real count: 2 lights on (the two dimmers), not 0', l0?.text === '2', JSON.stringify(l0));
  const bc = await benchCard(a);
  check('…still exactly one tile on the workbench card, special:0, no notice, no "No devices found."',
    bc && bc.tiles === 1 && bc.free === 1 && bc.ids.join() === 'special:0' && bc.notices === 0 && !bc.empty, JSON.stringify(bc));
  const tabs = await a.evaluate(`(() => { const sr = ${BCARD}.shadowRoot; return { tabs: sr.querySelectorAll('.view-tab').length, empty: !!sr.querySelector('.empty') }; })()`);
  check('…no view tabs and no empty-view line on it', tabs.tabs === 0 && !tabs.empty, JSON.stringify(tabs));
  await setState(a, 'light.herbergi_dimmer_light_0', 'off');
  const l1 = await drawn(a, BCARD, LP);
  await setState(a, 'light.herbergi_dimmer_light_0', 'on');
  const l2 = await drawn(a, BCARD, LP);
  check('…a light turned off reads 1, turned on again 2 (state pushes)', l1?.text === '1' && l2?.text === '2', JSON.stringify({ l1, l2 }));
  // An item read as a problem.
  await atTile(a);
  await tapPart(a, 'info:offline');
  d = await design(a);
  const OP = `root.children.${d.root.children.length - 1}`;
  const o0 = await drawn(a, BCARD, OP);
  check('Devices offline is added with alert: true, and draws amber (the garage relay is unavailable: 1)',
    JSON.stringify(d.root.children.at(-1)) === JSON.stringify({ type: 'value', info: 'offline', alert: true }) && o0?.text === '1' && o0.warn, JSON.stringify({ last: d.root.children.at(-1), o0 }));
  // Add with name: the row.
  await click(a, WR, '#dz-info-name');
  await atTile(a);
  await tapPart(a, 'info:people_home');
  d = await design(a);
  check('Add with name ticked: People home comes as its row, a Text with its name and the part',
    JSON.stringify(d.root.children.at(-1)) === JSON.stringify({ type: 'row', style: { align: 'center', gap: 8 }, children: [
      { type: 'text', text: 'People home', style: { grow: 1 } }, { type: 'value', info: 'people_home' }] }), JSON.stringify(d.root.children.at(-1)));
  check('…said "People home added to the tile"; the box is the same choice as Add from a device\'s (remembered)',
    (await said(a)) === 'People home added to the tile' && (await a.evaluate(`localStorage.getItem('${SENSOR_NAME_KEY}')`)) === '1', await said(a));
  await click(a, WR, '#dz-info-name');
  // A drag onto the tile.
  const tileB = await centre(a, `${BCARD}.shadowRoot.querySelector('.tile--free')`);
  const n0 = (await design(a)).root.children.length;
  await a.drag(await centre(a, `${WR}.querySelector('.part[data-part="info:devices"]')`), { x: tileB.x, y: tileB.b - 4 }, { steps: 12 });
  await a.evaluate(settle);
  d = await design(a);
  check('a drag of Devices onto the tile adds its part', d.root.children.length === n0 + 1 && d.root.children.some(c => c.info === 'devices'), JSON.stringify(d.root.children));
  await stillFree(a, 'a drag');
  // A slot: a Row, its slot chosen, Clock into it.
  await click(a, WR, '#dz-layout');
  await atTile(a);
  await tapPart(a, 'row');
  const rowAt = (await design(a)).root.children.findIndex(c => c.type === 'row' && c.children?.[0]?.type === 'spacer');
  await a.evaluate(settle);
  const hasSlot = await a.evaluate(`!!${WR}.querySelector('.slot[data-parent="root.children.${rowAt}"]')`);
  if (hasSlot) { await click(a, WR, `.slot[data-parent="root.children.${rowAt}"]`); await tapPart(a, 'info:clock'); }
  const inRow = (await design(a)).root.children[rowAt]?.children ?? [];
  check('Clock through a Row\'s layout slot goes into the Row', hasSlot && JSON.stringify(inRow) === JSON.stringify([{ type: 'value', info: 'clock' }]), JSON.stringify({ hasSlot, inRow }));
  await click(a, WR, '#dz-layout');
  await stillFree(a, 'a slot');

  // ── Settings ──
  await click(a, WR, `.outline [data-path="${LP}"]`);
  const st0 = await a.evaluate(`(() => { const s = ${SET}; const sel = s.querySelector('#dz-set-info');
    return { head: s.querySelector('h4')?.textContent.trim(), groups: [...(sel?.querySelectorAll('optgroup') ?? [])].map(g => g.label + ':' + g.querySelectorAll('option').length),
      value: sel?.value, room: s.querySelector('#dz-set-area')?.value, rooms: [...(s.querySelector('#dz-set-area')?.options ?? [])].map(o => o.textContent.trim()),
      as: s.querySelector('#dz-set-as')?.value, names: !!s.querySelector('#dz-set-names'), alert: s.querySelector('#dz-set-alert')?.checked,
      reads: !!s.querySelector('#dz-set-role, #dz-set-entity'), unit: !!s.querySelector('#dz-set-unit'), size: !!s.querySelector('#dz-set-size') }; })()`);
  check('an info part\'s Settings: "Lights on value"; Shows grouped House (10) / System (7); Room Whole house over the fleet\'s rooms and No room; As Number; Highlight off; Unit; Size; no Reads',
    st0.head === 'Lights on value' && st0.groups.join() === 'House:10,System:7' && st0.value === 'lights_on' && st0.room === 'all'
    && st0.rooms.join() === 'Whole house,Baðherbergi,Bílskúr,Eldhús,Herbergi,Stofa,No room' && st0.as === 'count' && !st0.names && st0.alert === false
    && !st0.reads && st0.unit && st0.size, JSON.stringify(st0));
  let b = await now(a);
  await select(a, '#dz-set-area', 'room:Stofa');
  d = await design(a);
  const r1 = await drawn(a, BCARD, LP);
  const crumb = await a.evaluate(`[...${WR}.querySelectorAll('.crumbs .crumb')].map(c => c.textContent.trim()).at(-1)`);
  const orow = await text(a, WR, `.outline [data-path="${LP}"]`);
  check('Room Stofa: area Stofa, the number narrowed to 1; the heading, crumb and outline say "Lights on in Stofa value"',
    d.root.children[LP.split('.').pop()].area === 'Stofa' && r1?.text === '1' && (await text(a, SET, 'h4')) === 'Lights on in Stofa value' && crumb === 'Lights on in Stofa value' && orow === 'Lights on in Stofa value',
    JSON.stringify({ node: d.root.children[LP.split('.').pop()], r1, crumb, orow }));
  await oneStep(a, b, 'Room');
  b = await now(a);
  await select(a, '#dz-set-area', 'none');
  const r2 = await drawn(a, BCARD, LP);
  check('Room No room: area \'\', 0 lights (the unassigned relay is no light)', (await design(a)).root.children[LP.split('.').pop()].area === '' && r2?.text === '0', JSON.stringify(r2));
  await oneStep(a, b, 'No room');
  b = await now(a);
  await select(a, '#dz-set-area', 'all');
  check('Room Whole house removes area', !('area' in (await design(a)).root.children[LP.split('.').pop()]));
  await oneStep(a, b, 'Whole house');
  b = await now(a);
  await select(a, '#dz-set-as', 'list');
  const ls = await drawn(a, BCARD, LP);
  check('As List: show list; the names drawn; Names shown offered, and no Unit (a list has none)',
    (await design(a)).root.children[LP.split('.').pop()].show === 'list' && /Herbergi dimmer/.test(ls?.text ?? '') && /Stofa loftljós/.test(ls?.text ?? '')
    && (await a.evaluate(`!!${SET}.querySelector('#dz-set-names') && !${SET}.querySelector('#dz-set-unit')`)), JSON.stringify(ls));
  await oneStep(a, b, 'As List');
  b = await now(a);
  await select(a, '#dz-set-names', '1');
  const ln = await drawn(a, BCARD, LP);
  check('Names shown 1: max 1, one name and "+1"', (await design(a)).root.children[LP.split('.').pop()].max === 1 && /\+1/.test(ln?.text ?? ''), JSON.stringify(ln));
  await oneStep(a, b, 'Names shown');
  b = await now(a);
  await select(a, '#dz-set-names', '40');
  check('…40 typed: clamped to 10, and the field shows 10', (await design(a)).root.children[LP.split('.').pop()].max === 10
    && (await a.evaluate(`${SET}.querySelector('#dz-set-names').value`)) === '10');
  await oneStep(a, b, 'Names shown 10');
  b = await now(a);
  await select(a, '#dz-set-as', 'count');
  const nn = (await design(a)).root.children[LP.split('.').pop()];
  check('As Number removes show and max; back to 2', !('show' in nn) && !('max' in nn) && (await drawn(a, BCARD, LP))?.text === '2', JSON.stringify(nn));
  await oneStep(a, b, 'As Number');
  b = await now(a);
  await click(a, SET, '#dz-set-alert');
  const h1 = await drawn(a, BCARD, LP);
  check('Highlight when not zero: alert true, and the drawn part turns amber', (await design(a)).root.children[LP.split('.').pop()].alert === true && h1?.warn, JSON.stringify(h1));
  await oneStep(a, b, 'Highlight on');
  b = await now(a);
  await click(a, SET, '#dz-set-alert');
  const h2 = await drawn(a, BCARD, LP);
  check('…off: alert removed, the class gone', !('alert' in (await design(a)).root.children[LP.split('.').pop()]) && h2 && !h2.warn && !h2.clear, JSON.stringify(h2));
  await oneStep(a, b, 'Highlight off');
  await select(a, '#dz-set-area', 'room:Stofa');
  b = await now(a);
  await select(a, '#dz-set-info', 'people_home');
  const sp = await a.evaluate(`(() => { const s = ${SET}; return { room: !!s.querySelector('#dz-set-area'), as: !!s.querySelector('#dz-set-as'), alert: !!s.querySelector('#dz-set-alert'), head: s.querySelector('h4')?.textContent.trim() }; })()`);
  check('Shows People home: info changed and area dropped in the same edit; Room gone, As and Highlight kept',
    JSON.stringify((await design(a)).root.children[LP.split('.').pop()]) === JSON.stringify({ type: 'value', info: 'people_home' }) && !sp.room && sp.as && sp.alert && sp.head === 'People home value', JSON.stringify(sp));
  await oneStep(a, b, 'Shows');
  b = await now(a);
  await select(a, '#dz-set-info', 'clock');
  const sc = await a.evaluate(`(() => { const s = ${SET}; return { room: !!s.querySelector('#dz-set-area'), as: !!s.querySelector('#dz-set-as'), alert: !!s.querySelector('#dz-set-alert'), unit: !!s.querySelector('#dz-set-unit') }; })()`);
  check('Shows Clock: no Room, no As, no Highlight, no Unit', !sc.room && !sc.as && !sc.alert && !sc.unit, JSON.stringify(sc));
  await oneStep(a, b, 'Shows Clock');
  await select(a, '#dz-set-info', 'lights_on');
  await stillFree(a, 'the info settings');
  // Preview draws the same numbers.
  await sleep(500); await a.evaluate(settle);
  const infoPaths = (await design(a)).root.children.map((c, i) => c.info ? `root.children.${i}` : null).filter(Boolean);
  const onBench = [], onPrev = [];
  for (const p of infoPaths) { onBench.push((await drawn(a, BCARD, p))?.text); onPrev.push((await drawn(a, PCARD1, p))?.text); }
  check('Preview draws the same house info as the workbench', onBench.length >= 3 && JSON.stringify(onBench) === JSON.stringify(onPrev) && onBench.every(t => t && t !== '—'), JSON.stringify({ onBench, onPrev }));
  // Save and reopen.
  await click(a, R, 'header .save'); await sleep(200); await a.evaluate(settle);
  const saved = await stored(a, 'hus');
  check('Save stores the house info parts as they are', saved === JSON.stringify(await design(a)) && /"info":"lights_on"/.test(saved ?? ''), saved);
  await a.evaluate(`${R}.querySelector('.back').click()`); await a.evaluate(settle);
  await click(a, R, '.mine .row[data-id="hus"] .open'); await sleep(200); await a.evaluate(settle);
  check('…reopened: the same JSON', JSON.stringify(await design(a)) === saved, JSON.stringify(await design(a)));
  check('House info: no service call, no page error', (await actuations(a)).length === 0 && a.errors.length === 0, JSON.stringify(a.errors));
  await a.close();

  // ── a Label with info, written in YAML: the same settings ──
  const MERKI = { name: 'Húsmerki', free: true, root: { type: 'column', children: [{ type: 'badge', info: 'offline', area: 'Bílskúr', alert: true }] } };
  const lb = await newPage('dist', { ...freeCfg, designs: { ...freeCfg.designs, husmerki: MERKI } });
  await openDesigner(lb);
  await click(lb, R, '.dash .row[data-id="husmerki"] .open'); await sleep(300); await lb.evaluate(settle);
  await click(lb, WR, '.outline [data-path="root.children.0"]');
  const lbs = await lb.evaluate(`(() => { const s = ${SET}; return { head: s.querySelector('h4')?.textContent.trim(), info: s.querySelector('#dz-set-info')?.value,
    room: s.querySelector('#dz-set-area')?.value, as: s.querySelector('#dz-set-as')?.value, alert: s.querySelector('#dz-set-alert')?.checked, text: !!s.querySelector('#dz-set-text') }; })()`);
  const lbd = await drawn(lb, BCARD, 'root.children.0');
  check('a Label with info from YAML: "Devices offline in Bílskúr label", the same settings (Shows, Room, As, Highlight), no Text field; it draws 1, amber',
    lbs.head === 'Devices offline in Bílskúr label' && lbs.info === 'offline' && lbs.room === 'room:Bílskúr' && lbs.as === 'count' && lbs.alert === true && !lbs.text
    && lbd?.text === '1' && lbd.warn, JSON.stringify({ lbs, lbd }));
  const lb0 = await now(lb);
  await select(lb, '#dz-set-area', 'all');
  check('…Room Whole house on it removes area', !('area' in (await design(lb)).root.children[0]));
  await oneStep(lb, lb0, 'a Label\'s Room');
  check('a Label with info: no service call, no page error', (await actuations(lb)).length === 0 && lb.errors.length === 0, JSON.stringify(lb.errors));
  await lb.close();

  // ── a free canvas ──
  const cv = await newPage('dist', freeCfg);
  await startFree(cv, 'Hússpjald', 'canvas');
  await click(cv, R, '.create'); await sleep(300); await cv.evaluate(settle);
  await tapPart(cv, 'info:devices');
  let c = (await design(cv)).root.children;
  check('a free canvas: a tap on Devices places its part at the value size, 4 × 1, at the first free place',
    JSON.stringify(c.at(-1)) === JSON.stringify({ type: 'value', info: 'devices', at: { x: 9, y: 1, w: 4, h: 1 } }), JSON.stringify(c));
  const dvc = await drawn(cv, BCARD, `root.children.${c.length - 1}`);
  check('…it draws the card\'s 8 devices', dvc?.text === '8', JSON.stringify(dvc));
  await click(cv, WR, '#dz-info-name');
  await click(cv, WR, '.crumbs .crumb');
  await tapPart(cv, 'info:updates');
  c = (await design(cv)).root.children;
  check('…with Add with name, Updates waiting comes as two parts on one row: a Text 8 × 1 and its value 4 × 1 (alert)',
    JSON.stringify(c.slice(-2)) === JSON.stringify([{ type: 'text', text: 'Updates waiting', at: { x: 1, y: 2, w: 8, h: 1 } },
      { type: 'value', info: 'updates', alert: true, at: { x: 9, y: 2, w: 4, h: 1 } }]), JSON.stringify(c));
  await stillFree(cv, 'canvas house info');
  check('free canvas house info: no service call, no page error', (await actuations(cv)).length === 0 && cv.errors.length === 0, JSON.stringify(cv.errors));
  await cv.close();

  // ── a phone ──
  const ph = await newPage('dist', freeCfg, [412, 915]);
  await ph.phone();
  await startFree(ph, 'Hús');
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.create')`)); await sleep(300); await ph.evaluate(settle);
  await chooseTab(ph, 'parts');
  const pr = await ph.evaluate(`(() => { const w = ${WR}; const hs = [...w.querySelectorAll('.info-parts .part')].map(b => b.getBoundingClientRect().height);
    const box = w.querySelector('label.info-name').getBoundingClientRect(); return { n: hs.length, min: Math.min(...hs), box: box.height, right: Math.max(...[...w.querySelectorAll('.info-parts .part')].map(b => b.getBoundingClientRect().right)) }; })()`);
  check('on a phone: House info\'s parts and box at least 40 px, within 412 px', pr.n === 17 && pr.min >= 40 && pr.box >= 40 && pr.right <= 412, JSON.stringify(pr));
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.part[data-part="info:lights_on"]')`)); await ph.evaluate(settle);
  check('…a touch tap on Lights on adds its part', JSON.stringify((await design(ph)).root.children.at(-1)) === JSON.stringify({ type: 'value', info: 'lights_on' }), JSON.stringify((await design(ph)).root.children));
  check('…nothing wider than the screen; no service call, no page error', (await ph.evaluate(`document.documentElement.scrollWidth <= 412`)) && (await actuations(ph)).length === 0 && ph.errors.length === 0, JSON.stringify(ph.errors));
  await ph.close();
}

/** A free rows design with one of each control, in a Row and in the Column. */
const FREE_CTL_ROWS = { name: 'Stýring', free: true, root: { type: 'column', style: { gap: 8 }, children: [
  { type: 'row', style: { gap: 8, align: 'center' }, children: [
    { type: 'button', entity: 'light.stofa_ljos_loftljos', dim: true }, { type: 'button', entity: 'scene.kvold' }] },
  { type: 'row', style: { gap: 8, align: 'center' }, children: [
    { type: 'slider', entity: 'light.stofa_ljos_loftljos', of: 'brightness', name: 'Loftljós', style: { grow: 1 } }] },
  { type: 'row', style: { gap: 8, align: 'center' }, children: [{ type: 'stepper', entity: 'climate.herbergi_ofn' }] },
  { type: 'button', entity: 'fan.badvifta' },
  { type: 'slider', entity: 'light.stofa_ljos_hvitt', of: 'color_temp', name: 'Hvítt', style: { grow: 1 } },
  { type: 'stepper', entity: 'climate.herbergi_ofn' }] } };

/** Steppers in Columns aligned start, centre and end, and in a Row beside a
 *  long Text: each must keep a width its −, setpoint and + fit in. */
const FREE_CTL_ALIGN = { name: 'Röðun', free: true, root: { type: 'column', style: { gap: 8 }, children: [
  { type: 'column', style: { align: 'start' }, children: [{ type: 'stepper', entity: 'climate.herbergi_ofn' }] },
  { type: 'column', style: { align: 'center' }, children: [{ type: 'stepper', entity: 'climate.herbergi_ofn' }] },
  { type: 'column', style: { align: 'end' }, children: [{ type: 'stepper', entity: 'climate.herbergi_ofn' }] },
  { type: 'row', style: { gap: 8, align: 'center' }, children: [
    { type: 'text', text: 'Herbergið hans afa og ömmu á efri hæðinni' }, { type: 'stepper', entity: 'climate.herbergi_ofn' }] },
  { type: 'row', style: { gap: 8 }, children: [
    { type: 'button', entity: 'light.stofa_ljos_loftljos', name: 'Loftljósið yfir borðstofuborðinu' }, { type: 'button', entity: 'light.stofa_ljos_hvitt', name: 'Hvítt' }] }] } };

/** Every stepper's −, setpoint and + inside it and apart, each button at least
 *  24 px each way, and the stepper inside its box; `wide` also asks it to be
 *  its box's width (a Column), else at least 8em or its box (a Row). */
const stepsOk = (steps, wide) => steps.length > 0 && steps.every(s => {
  const [m, p] = s.btns; const v = s.val;
  const inside = (q) => q.x >= s.st.x - 0.5 && q.r <= s.st.r + 0.5 && q.y >= s.st.y - 0.5 && q.b <= s.st.b + 0.5;
  const apart = (a, b) => Math.min(a.r, b.r) - Math.max(a.x, b.x) <= 0.5 || Math.min(a.b, b.b) - Math.max(a.y, b.y) <= 0.5;
  return m && p && v && [m, p, v].every(inside) && apart(m, v) && apart(v, p) && apart(m, p) && m.w >= 24 && m.h >= 24 && p.w >= 24 && p.h >= 24
    && s.st.x >= s.box.x - 0.5 && s.st.r <= s.box.r + 0.5 && (!wide || s.st.w >= s.box.w - 1);
});

/** The card on the test page with `design` as its one special tile, its tile
 *  `width` px wide (the host corrected until it is); every part's rectangle,
 *  the tile's, and what overlaps. */
async function measureFreeTile(pg, design, width, shot) {
  return pg.evaluate(`(async () => {
    document.getElementById('hdd-measure')?.remove();
    const host = document.createElement('div'); host.id = 'hdd-measure';
    host.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#111;padding:0;width:${width + 40}px';
    document.body.appendChild(host);
    const c = document.createElement('ha-device-dashboard');
    c.setConfig({ type: 'custom:ha-device-dashboard', columns: 1, show_header: false, designs: { m: ${JSON.stringify(design)} }, special_tiles: [{ design: 'm' }] });
    c.hass = window.__hass; host.appendChild(c);
    await c.updateComplete; await new Promise(r => setTimeout(r, 300)); await c.updateComplete;
    const tile = () => c.shadowRoot.querySelector('.tile--free');
    for (let i = 0; i < 6; i++) { const w = tile()?.getBoundingClientRect().width ?? 0; if (Math.abs(w - ${width}) < 0.5) break;
      host.style.width = (parseFloat(host.style.width) + (${width} - w)) + 'px'; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }
    const t = tile().getBoundingClientRect();
    const parts = [...tile().querySelectorAll('[data-p]')].filter(e => /^root\.children\./.test(e.dataset.p)).map(e => { const b = e.getBoundingClientRect();
      return { p: e.dataset.p, type: e.className, x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; });
    const inside = parts.every(q => q.x >= t.x - 0.5 && q.r <= t.right + 0.5 && q.y >= t.y - 0.5 && q.b <= t.bottom + 0.5);
    const leaf = parts.filter(q => !/dz-row|dz-column/.test(q.type));
    const over = [];
    for (let i = 0; i < leaf.length; i++) for (let j = i + 1; j < leaf.length; j++) {
      const a = leaf[i], b = leaf[j];
      if (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.5 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 0.5) over.push(a.p + '/' + b.p);
    }
    // Each stepper's −, setpoint and + as drawn, and the box it is in; each button's name.
    const R = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    const steps = [...tile().querySelectorAll('.dz-stepper')].map(st => ({ p: st.dataset.p, box: R(st.parentElement), st: R(st),
      btns: [...st.querySelectorAll(':scope > .dz-step-btn')].map(R), val: st.querySelector(':scope > .dz-step-val') ? R(st.querySelector(':scope > .dz-step-val')) : null }));
    const names = [...tile().querySelectorAll('.dz-btn')].map(b => { const n = b.querySelector('.dz-btn-name'); const lh = n ? parseFloat(getComputedStyle(n).lineHeight) : 0;
      return { p: b.dataset.p, inRow: !!b.parentElement?.classList.contains('dz-row'), text: n?.textContent.trim() ?? '', h: n?.clientHeight ?? 0, full: n?.scrollHeight ?? 0, lh }; });
    return { tile: { w: t.width, h: t.height }, parts, inside, over, scrollW: tile().scrollWidth <= tile().clientWidth + 1, steps, names };
  })()`).then(async (m) => { if (shot) { const b = await pg.evaluate(`(() => { const r = document.querySelector('#hdd-measure ha-device-dashboard').shadowRoot.querySelector('.tile--free').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 }; })()`); await pg.shot(shot, b); } return m; });
}

/** Type into a Settings field in two goes with three pushes of new states
 *  after each (a reading on no device and in no registry: nothing Settings
 *  shows), then press `key`. What the field held between, at the end and
 *  whether it kept focus, how often Settings drew during it, and how many
 *  edits the key made, are left for `readTyped`. The states are put back after. */
async function typeDuringPushes(pg, sel, first, rest, key) {
  await pg.evaluate(`(() => { const s = ${WR}.querySelector('hdd-dz-settings'); window.__sr = 0; const o = Object.getPrototypeOf(s).render;
    s.render = function () { window.__sr++; return o.call(this); }; window.__edits = 0;
    if (${WB}.__editSpy !== 1) { ${WB}.__editSpy = 1; ${WB}.addEventListener('hdd-dz-edit', () => { window.__edits++; }); }
    window.__statesKeep = window.__hass.states;
    const i = s.shadowRoot.querySelector(${JSON.stringify(sel)}); i.focus(); i.select?.(); return 1; })()`);
  const push = async (n) => {
    for (let k = 0; k < 3; k++) {
      await pg.evaluate(`(() => { const h = window.__hass; const n = { ...h, states: { ...h.states, 'sensor.hdd_push_test': { entity_id: 'sensor.hdd_push_test', state: '${n * 10 + k}', attributes: {} } } };
        window.__hass = n; ${D}.hass = n; return 1; })()`);
      await sleep(60); await pg.evaluate(settle);
    }
  };
  await pg.S('Input.insertText', { text: first }); await push(1);
  await pg.evaluate(`window.__mid = ${SET}.querySelector(${JSON.stringify(sel)}).value`);
  await pg.S('Input.insertText', { text: rest }); await push(2);
  await pg.evaluate(`(() => { const i = ${SET}.querySelector(${JSON.stringify(sel)}); window.__end = i.value; window.__focused = ${SET}.activeElement === i;
    window.__renders = window.__sr; delete ${WR}.querySelector('hdd-dz-settings').render; window.__edits = 0; return 1; })()`);
  // The states as they were, so what follows reads the fleet it always did.
  await pg.evaluate(`(() => { const n = { ...window.__hass, states: window.__statesKeep }; window.__hass = n; ${D}.hass = n; return 1; })()`);
  await sleep(60); await pg.evaluate(settle); await pg.evaluate(`${SET}.querySelector(${JSON.stringify(sel)}).focus()`);
  if (key === 'Enter') await pg.key('Enter', 'Enter', 13);
  await sleep(150); await pg.evaluate(settle);
}
/** Type into a field inside `root` (an expression for a shadow root) in two
 *  goes, with Home Assistant pushing after each: three new `states` with an
 *  entity added each time (so whatever lists entities draws again), then a new
 *  `entities` object. `hassOf` is the expression of the element given each new
 *  hass. What the field held between and at the end, and whether it kept focus;
 *  the field is then set back to what it held, with no change sent. */
async function typeUnderPushes(pg, root, sel, first, rest, hassOf) {
  const field = `${root}.querySelector(${JSON.stringify(sel)})`;
  const was = await pg.evaluate(`(() => { const i = ${field}; if (!i) return null; window.__was = i.value; i.focus(); i.select?.(); return i.value; })()`);
  if (was === null) return { missing: sel };
  const push = async (n) => {
    for (let k = 0; k < 3; k++) {
      await pg.evaluate(`(() => { const h = ${hassOf}.hass; const id = 'sensor.hdd_push_' + ${n} + '_' + ${k};
        const n = { ...h, states: { ...h.states, [id]: { entity_id: id, state: '${n * 10 + k}', attributes: { friendly_name: 'Ýtt ' + ${n * 10 + k} } } } };
        window.__hass = n; ${hassOf}.hass = n; return 1; })()`);
      await sleep(60); await pg.evaluate(settle);
    }
    await pg.evaluate(`(() => { const h = ${hassOf}.hass; const n = { ...h, entities: { ...h.entities } }; window.__hass = n; ${hassOf}.hass = n; return 1; })()`);
    await sleep(60); await pg.evaluate(settle);
  };
  await pg.S('Input.insertText', { text: first }); await push(1);
  const mid = await pg.evaluate(`${field}?.value`);
  await pg.S('Input.insertText', { text: rest }); await push(2);
  const out = await pg.evaluate(`(() => { const i = ${field}; const a = i.getRootNode().activeElement; return { end: i.value, focused: a === i }; })()`);
  await pg.evaluate(`(() => { const i = ${field}; i.value = window.__was; return 1; })()`);
  return { mid, ...out };
}

const readTyped = (pg) => pg.evaluate(`({ mid: window.__mid, end: window.__end, focused: window.__focused, renders: window.__renders, edits: window.__edits })`);

/** A free tile's buttons, sliders and thermostat stepper, from a device. */
async function freeControls() {
  section('free tiles: buttons, sliders and a stepper');
  // `--controls-shot <name{v}.png>`, or `--free-shot`'s name with `-controls` before `{v}`.
  const CSHOT = CONTROLS_SHOT ?? (FREE_SHOT ? FREE_SHOT.replace('{v}', '-controls{v}') : undefined);
  const LIGHT = 'light.stofa_ljos_loftljos', WARM = 'light.stofa_ljos_hvitt', FAN = 'fan.badvifta', OFN = 'climate.herbergi_ofn', LFAN = 'fan.stofa_ljos_vifta';
  const cfg = { ...freeCfg, device_styles: { ...(freeCfg.device_styles ?? {}), bvifta: { confirm_off: true } } };
  const PCARD1 = `${PR}.querySelector('.prev-host ha-device-dashboard')`;
  const said = (pg) => text(pg, WR, '.refusal');
  const atTile = (pg) => click(pg, WR, '.outline [data-path="root"]');
  const pressKey = async (pg, sel, k = 'Enter') => {
    await pg.evaluate(`${WR}.querySelector(${JSON.stringify(sel)}).focus()`);
    if (k === 'Enter') await pg.key('Enter', 'Enter', 13); else await pg.key(' ', 'Space', 32);
    await sleep(150); await pg.evaluate(settle);
  };
  const choose = async (pg, from) => {
    if (await pg.evaluate(`!!${WR}.querySelector('.from-back')`)) await pressKey(pg, '.from-back');
    await pressKey(pg, from === null ? '.from-device.loose' : `.from-device[data-from="${from}"]`);
  };
  const lists = (pg) => pg.evaluate(`(() => { const w = ${WR}; const parts = (sel) => [...w.querySelectorAll(sel + ' .part')].map(b => b.textContent.trim());
    return { heads: [...w.querySelectorAll('.from h5')].map(h => h.textContent.trim()), switches: parts('.from-switches'), buttons: parts('.from-buttons'),
      sliders: parts('.from-sliders'), thermostats: parts('.from-thermostats'), readings: parts('.from-readings'),
      ids: [...w.querySelectorAll('.from-buttons .part, .from-sliders .part, .from-thermostats .part')].map(b => b.dataset.part),
      nothing: w.querySelector('.from-nothing')?.textContent.trim() ?? null }; })()`);
  const last = async (pg) => (await design(pg)).root.children.at(-1);
  const outlineRow = (pg, path) => pg.evaluate(`${WR}.querySelector('.outline [data-path="${path}"]')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const setSel = (pg, sel, value) => setInput(pg, SET, sel, value, 'change');
  const now = async (pg) => JSON.stringify(await design(pg));

  // ── the rows design at 340 / 280 / 150 px ──
  const m = await newPage('dist', cfg, [1280, 1400], false, 'module', 'off', false, 'controls');
  for (const w of [340, 280, 150]) {
    const r = await measureFreeTile(m, FREE_CTL_ROWS, w, CSHOT ? CSHOT.replace('{v}', `-rows-${w}`) : undefined);
    const types = r.parts.map(q => q.type.split(' ')[0]);
    const btns = r.parts.filter(q => /dz-btn\b/.test(q.type));
    check(`a rows design with two buttons, two sliders, two steppers and a fan's button at ${w} px: every part inside the tile, none over another, nothing scrolling sideways`,
      r.inside && r.over.length === 0 && r.scrollW && types.length === 10, JSON.stringify({ inside: r.inside, scrollW: r.scrollW, tile: r.tile, over: r.over, parts: r.parts.map(q => [q.p, Math.round(q.x), Math.round(q.w), Math.round(q.h)]) }));
    check(`…at ${w} px each button at least 24 px high and wide`, btns.length === 3 && btns.every(q => q.h >= 24 && q.w >= 24), JSON.stringify(btns.map(q => [q.p, q.w, q.h])));
    check(`…at ${w} px each stepper's −, setpoint and + (measured themselves) inside it and apart, each button 24 px or more`, stepsOk(r.steps, false) && r.steps.length === 2, JSON.stringify(r.steps));
    // In a Row a name may take two lines before it is cut; never more.
    const rowNames = r.names.filter(q => q.inRow);
    check(`…at ${w} px a button's name in a Row on two lines at most, and on two before it is cut`,
      rowNames.length === 2 && rowNames.every(q => q.h <= 2 * q.lh + 1 && (q.full <= q.h + 1 || q.h >= 2 * q.lh - 1)), JSON.stringify(rowNames));
    const al = await measureFreeTile(m, FREE_CTL_ALIGN, w);
    check(`…at ${w} px a stepper in a Column aligned start, centre or end is the Column's width, its −, setpoint and + inside it and apart`,
      al.steps.length === 4 && stepsOk(al.steps.slice(0, 3), true), JSON.stringify(al.steps.slice(0, 3)));
    if (w === 150) {
      const long = al.names.find(q => q.text.startsWith('Loftljósið'));
      check('…at 150 px a long button name in a Row wraps to two lines before it is cut (as on a panel), never three',
        !!long && long.h >= 2 * long.lh - 1 && long.h <= 2 * long.lh + 1, JSON.stringify(long));
    }
    check(`…at ${w} px a stepper in a Row beside a long Text keeps its −, setpoint and + inside it, at least 96 px wide or its Row's width; everything inside the tile`,
      stepsOk(al.steps.slice(3), false) && al.steps[3].st.w >= Math.min(96, al.steps[3].box.w - 1) && al.inside && al.scrollW, JSON.stringify([al.steps[3], al.inside, al.scrollW]));
  }
  await m.close();

  // ── 1280 × 800: the lists, adds by keyboard and by drag, Settings ──
  const a = await newPage('dist', cfg, [1280, 800], false, 'module', 'off', false, 'controls');
  await startFree(a, 'Stýring', 'rows');
  await click(a, R, '.create'); await sleep(300); await a.evaluate(settle);
  await choose(a, 'ljos');
  const lj = await lists(a);
  check('Add from a device on Stofa ljós: Switches, Buttons and Sliders after them; a slider per thing each light can set ("Loftljós · Brightness")',
    lj.heads.join() === 'Switches,Buttons,Sliders' && lj.buttons.join() === 'Hvítt,Loftljós,Vifta'
    && lj.sliders.join() === 'Hvítt · Brightness,Hvítt · Warm–cool,Loftljós · Brightness,Loftljós · Colour,Loftljós · Saturation,Loftljós · White,Vifta · Speed'
    && lj.thermostats.length === 0, JSON.stringify(lj));
  if (CSHOT) await a.shot(CSHOT.replace('{v}', '-list'));
  await pressKey(a, `.from-buttons .part[data-part="button:${LIGHT}"]`);
  check('Enter on Loftljós under Buttons adds a button that dims on hold, under the first line',
    JSON.stringify(await last(a)) === JSON.stringify({ type: 'button', entity: LIGHT, dim: true }), JSON.stringify(await last(a)));
  check('…said "Loftljós button added to the tile"; the outline names it "Loftljós button"',
    (await said(a)) === 'Loftljós button added to the tile' && (await outlineRow(a, `root.children.${(await design(a)).root.children.length - 1}`)) === 'Loftljós button',
    JSON.stringify([await said(a), await outlineRow(a, `root.children.${(await design(a)).root.children.length - 1}`)]));
  await atTile(a);
  await pressKey(a, `.from-sliders .part[data-part="slider:brightness:${LIGHT}"]`);
  check('Enter on Loftljós · Brightness adds a brightness slider of it (grow 1, no name with Add with name off)',
    JSON.stringify(await last(a)) === JSON.stringify({ type: 'slider', entity: LIGHT, of: 'brightness', style: { grow: 1 } }), JSON.stringify(await last(a)));
  check('…said "Loftljós brightness slider added to the tile"', (await said(a)) === 'Loftljós brightness slider added to the tile', await said(a));
  // Add with name and Include device name: a slider's name.
  await pressKey(a, '#dz-sensor-name', ' ');
  await pressKey(a, '#dz-sensor-device', ' ');
  await atTile(a);
  await pressKey(a, `.from-sliders .part[data-part="slider:color_temp:${WARM}"]`);
  check('with Add with name and Include device name ticked, Hvítt · Warm–cool adds a warm–cool slider named "Stofa ljós Hvítt"',
    JSON.stringify(await last(a)) === JSON.stringify({ type: 'slider', entity: WARM, of: 'color_temp', name: 'Stofa ljós Hvítt', style: { grow: 1 } }), JSON.stringify(await last(a)));
  await pressKey(a, '#dz-sensor-device', ' ');
  await pressKey(a, '#dz-sensor-name', ' ');
  // The fan and the thermostat.
  await choose(a, 'bvifta');
  const bv = await lists(a);
  check('Baðvifta: Switches, Buttons and Sliders ("Baðvifta · Speed")', bv.heads.join() === 'Switches,Buttons,Sliders' && bv.buttons.join() === 'Baðvifta' && bv.sliders.join() === 'Baðvifta · Speed', JSON.stringify(bv));
  await choose(a, 'hofn');
  const ho = await lists(a);
  check('Herbergi ofn: Buttons and Thermostats (its name when the device name is all it has)', ho.heads.join() === 'Buttons,Thermostats' && ho.thermostats.length === 1, JSON.stringify(ho));
  await atTile(a);
  await pressKey(a, `.from-thermostats .part[data-part="stepper:${OFN}"]`);
  check('Enter on the thermostat adds its stepper', JSON.stringify(await last(a)) === JSON.stringify({ type: 'stepper', entity: OFN }), JSON.stringify(await last(a)));
  const stName = await outlineRow(a, `root.children.${(await design(a)).root.children.length - 1}`);
  check('…said and named as a stepper', /stepper added to the tile$/.test((await said(a)) ?? '') && / stepper$/.test(stName ?? ''), JSON.stringify([await said(a), stName]));
  // Not on a device: the scene and the script as buttons.
  await choose(a, null);
  const lo = await lists(a);
  check('Not on a device: the helper under Switches and Buttons, the scene and the script under Buttons',
    lo.buttons.includes('Kvöld') && lo.buttons.includes('Gestir koma') && lo.buttons.includes('Gestir') && lo.switches.includes('Gestir'), JSON.stringify(lo));
  await atTile(a);
  await pressKey(a, '.from-buttons .part[data-part="button:scene.kvold"]');
  check('…Enter on Kvöld adds a button of the scene, no dim', JSON.stringify(await last(a)) === JSON.stringify({ type: 'button', entity: 'scene.kvold' }), JSON.stringify(await last(a)));
  // A drag: the fan's button onto the tile, under everything.
  await choose(a, 'bvifta');
  const tileB = await centre(a, `${WR}.querySelector('.tile-wrap')`);
  const n0 = (await design(a)).root.children.length;
  await a.drag(await centre(a, `${WR}.querySelector('.from-buttons .part[data-part="button:${FAN}"]')`), { x: tileB.x, y: tileB.b - 4 }, { steps: 12 });
  await a.evaluate(settle);
  check('Baðvifta\'s button dragged onto the tile is added (no cycle: it is offered, not set)',
    (await design(a)).root.children.length === n0 + 1 && JSON.stringify(await last(a)) === JSON.stringify({ type: 'button', entity: FAN }), JSON.stringify(await last(a)));
  // A Row, and a slider into it through a selected container.
  await atTile(a);
  await a.clickAt(await centre(a, `${WR}.querySelector('.part[data-part="row"]')`)); await a.evaluate(settle);
  const rowAt = (await design(a)).root.children.length - 1;
  await click(a, WR, `.outline [data-path="root.children.${rowAt}"]`);
  await pressKey(a, `.from-sliders .part[data-part="slider:speed:${FAN}"]`);
  const row = (await design(a)).root.children[rowAt];
  check('with a Row selected, Baðvifta · Speed goes into it (its placeholder replaced); said "Baðvifta speed slider added to Row"',
    JSON.stringify(row.children) === JSON.stringify([{ type: 'slider', entity: FAN, of: 'speed', style: { grow: 1 } }]) && (await said(a)) === 'Baðvifta speed slider added to Row',
    JSON.stringify([row, await said(a)]));
  const built = await design(a);
  check('…the design stays free and valid, no service call so far', built.free === true && !(await a.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`))
    && (await actuations(a)).length === 0, JSON.stringify(built));
  if (CSHOT) await a.shot(CSHOT.replace('{v}', ''));

  // Settings: the light's button.
  const kids = built.root.children;
  const btnAt = kids.findIndex(c => c.type === 'button' && c.entity === LIGHT);
  const bp = `root.children.${btnAt}`;
  await click(a, WR, `.outline [data-path="${bp}"]`);
  const s1 = await a.evaluate(`(() => { const s = ${SET}; return { head: s.querySelector('h4')?.textContent.trim(),
    reads: [...(s.querySelector('#dz-set-entity')?.options ?? [])].map(o => o.value), name: !!s.querySelector('#dz-set-name'), icon: !!s.querySelector('#dz-set-btn-icon'),
    dim: s.querySelector('#dz-set-dim')?.checked ?? null, look: s.querySelector('#dz-set-look')?.value ?? null,
    effect: [...(s.querySelector('#dz-set-effect')?.options ?? [])].map(o => o.value), cycle: !!s.querySelector('#dz-set-cycle'),
    opens: !!s.querySelector('#dz-set-opens'), more: !!s.querySelector('#dz-set-more') }; })()`);
  check('Settings on the light\'s button: Reads (its device\'s buttons), Name, Icon, Dim on hold ticked, Look, Effect (None, Regnbogi, Kerti); no Opens, More box or Cycle',
    s1.reads.join() === `${WARM},${LIGHT},${LFAN}` && s1.name && s1.icon && s1.dim === true && s1.look === 'normal' && s1.effect.join() === ',Regnbogi,Kerti'
    && !s1.cycle && !s1.opens && !s1.more, JSON.stringify(s1));
  if (CSHOT) await a.shot(CSHOT.replace('{v}', '-settings'));
  // A Name typed while Home Assistant pushes new states: the text stays, and
  // Enter writes it once. Settings draws nothing for a push that changes
  // none of what it shows.
  const t0 = await now(a);
  await typeDuringPushes(a, '#dz-set-name', 'Loftljós', ' uppi', 'Enter');
  const typedName = await readTyped(a);
  check('…a Name typed while the states are pushed (six pushes): the field keeps every letter and focus, and Settings draws nothing for those pushes',
    typedName.mid === 'Loftljós' && typedName.end === 'Loftljós uppi' && typedName.focused && typedName.renders === 0, JSON.stringify(typedName));
  check('…Enter writes it once: one edit, the name "Loftljós uppi"', typedName.edits === 1 && (await design(a)).root.children[btnAt].name === 'Loftljós uppi',
    JSON.stringify([typedName.edits, (await design(a)).root.children[btnAt]]));
  await click(a, R, '.undo');
  check('…one undo step takes it back', (await now(a)) === t0);
  // A name past 60: the field takes 60; one written past it by script is refused and set back.
  const nLong = await now(a);
  await setInput(a, SET, '#dz-set-name', 'Loftljósið í stofunni sem logar á kvöldin þegar gestir koma í heimsókn', 'change');
  const longName = await a.evaluate(`(() => { const i = ${SET}.querySelector('#dz-set-name'); return { max: i.maxLength, value: i.value }; })()`);
  check('…a Name field takes at most 60 characters; a longer one refused, the reason said, the field set back to the name the part has, the design unchanged',
    longName.max === 60 && longName.value === '' && (await now(a)) === nLong && /60/.test((await said(a)) ?? ''), JSON.stringify([longName, await said(a)]));
  // An effect on a button that dims: taken, Dim on hold turned off in the same edit, and said.
  const e0 = await now(a);
  await setSel(a, '#dz-set-effect', 'Kerti');
  const eff = async () => a.evaluate(`(() => { const s = ${SET}; return { effect: s.querySelector('#dz-set-effect')?.value ?? null, dim: s.querySelector('#dz-set-dim')?.checked ?? null }; })()`);
  const e1 = await eff(), b1 = (await design(a)).root.children[btnAt];
  check('…Effect Kerti on a button that dims: taken, Dim on hold off in the same edit, said "Dim on hold is off: a button with an effect does not dim."',
    b1.effect === 'Kerti' && !('dim' in b1) && e1.effect === 'Kerti' && e1.dim === false && (await said(a)) === 'Dim on hold is off: a button with an effect does not dim.',
    JSON.stringify([b1, e1, await said(a)]));
  await click(a, R, '.undo');
  check('…one undo step: Dim on hold back, no effect', (await now(a)) === e0, await now(a));
  await click(a, R, '.redo');
  await click(a, SET, '#dz-set-dim');
  const e2 = await eff(), b2 = (await design(a)).root.children[btnAt];
  check('…Dim on hold ticked clears the effect in the same edit, said "Effect cleared: a button that dims on hold has no effect."',
    b2.dim === true && !('effect' in b2) && e2.effect === '' && e2.dim === true && (await said(a)) === 'Effect cleared: a button that dims on hold has no effect.', JSON.stringify([b2, e2, await said(a)]));
  await click(a, SET, '#dz-set-dim');
  check('…Dim on hold unticked: `dim` removed (one edit)', !('dim' in (await design(a)).root.children[btnAt]), JSON.stringify((await design(a)).root.children[btnAt]));
  await setSel(a, '#dz-set-effect', 'Kerti');
  check('…then Effect Kerti is taken', (await design(a)).root.children[btnAt].effect === 'Kerti', JSON.stringify((await design(a)).root.children[btnAt]));
  await setSel(a, '#dz-set-look', 'heat');
  check('…Look Heating sets `look: heat`', (await design(a)).root.children[btnAt].look === 'heat');
  await setInput(a, SET, '#dz-set-name', 'Loft', 'change');
  check('…Name "Loft" sets its name', (await design(a)).root.children[btnAt].name === 'Loft', JSON.stringify((await design(a)).root.children[btnAt]));
  const before = await now(a);
  await click(a, R, '.undo');
  const undone = (await design(a)).root.children[btnAt];
  await click(a, R, '.redo');
  check('…one undo step each (Undo takes the name back, Redo gives it)', !undone.name && (await now(a)) === before, JSON.stringify(undone));
  // Reads to a light without that effect: the effect goes in the same edit, Look and Name stay.
  const r0 = await now(a);
  await setSel(a, '#dz-set-entity', WARM);
  const moved = (await design(a)).root.children[btnAt];
  const movedSel = await a.evaluate(`(() => { const s = ${SET}; return { reads: s.querySelector('#dz-set-entity')?.value, effect: !!s.querySelector('#dz-set-effect') }; })()`);
  check('…Reads Hvítt (no effects): the effect dropped in the same edit, Look and Name kept; Reads shows Hvítt, no Effect offered',
    moved.entity === WARM && !('effect' in moved) && moved.look === 'heat' && moved.name === 'Loft' && movedSel.reads === WARM && !movedSel.effect, JSON.stringify([moved, movedSel]));
  await click(a, R, '.undo');
  check('…one undo step back to Loftljós with Kerti', (await now(a)) === r0);
  // The fan's button: Cycle speeds.
  const fanAt = kids.findIndex(c => c.type === 'button' && c.entity === FAN);
  await click(a, WR, `.outline [data-path="root.children.${fanAt}"]`);
  const s2 = await a.evaluate(`(() => { const s = ${SET}; return { cycle: s.querySelector('#dz-set-cycle')?.checked ?? null, dim: !!s.querySelector('#dz-set-dim'), effect: !!s.querySelector('#dz-set-effect') }; })()`);
  check('Settings on the fan\'s button: Cycle speeds, unticked; no Dim on hold or Effect', s2.cycle === false && !s2.dim && !s2.effect, JSON.stringify(s2));
  await click(a, SET, '#dz-set-cycle');
  check('…ticked: `cycle: true`', (await design(a)).root.children[fanAt].cycle === true, JSON.stringify((await design(a)).root.children[fanAt]));
  // A slider: Sets, and Min / Max for brightness only.
  const slAt = kids.findIndex(c => c.type === 'slider' && c.entity === LIGHT);
  await click(a, WR, `.outline [data-path="root.children.${slAt}"]`);
  const s3 = await a.evaluate(`(() => { const s = ${SET}; return { sets: [...(s.querySelector('#dz-set-of')?.options ?? [])].map(o => o.value), of: s.querySelector('#dz-set-of')?.value,
    min: !!s.querySelector('#dz-set-min'), max: !!s.querySelector('#dz-set-max'), reads: !!s.querySelector('#dz-set-entity') }; })()`);
  check('Settings on the brightness slider: Reads, Sets (what the RGBW light can set: brightness, colour, saturation, white), Min and Max',
    s3.reads && s3.of === 'brightness' && s3.sets.join() === 'brightness,hue,saturation,white' && s3.min && s3.max, JSON.stringify(s3));
  // Min typed while the states are pushed: kept, and Enter writes it once.
  await typeDuringPushes(a, '#dz-set-min', '2', '0', 'Enter');
  const typedMin = await readTyped(a);
  check('…Min typed as states are pushed keeps what is typed; Enter writes 20 once',
    typedMin.mid === '2' && typedMin.end === '20' && typedMin.edits === 1 && (await design(a)).root.children[slAt].min === 20, JSON.stringify([typedMin, (await design(a)).root.children[slAt]]));
  // Reads to the light fitting's fan with Min 20: goes through as one edit.
  const m0 = await now(a);
  await setSel(a, '#dz-set-entity', LFAN);
  const toFan = (await design(a)).root.children[slAt];
  const fanSel = await a.evaluate(`(() => { const s = ${SET}; return { reads: s.querySelector('#dz-set-entity')?.value, of: s.querySelector('#dz-set-of')?.value, min: !!s.querySelector('#dz-set-min') }; })()`);
  check('…Reads Vifta with Min 20: taken as one edit — `of: speed`, Min dropped —, Reads and Sets show it, no Min',
    toFan.entity === LFAN && toFan.of === 'speed' && !('min' in toFan) && fanSel.reads === LFAN && fanSel.of === 'speed' && !fanSel.min, JSON.stringify([toFan, fanSel]));
  await click(a, R, '.undo');
  check('…one undo step back to Loftljós\'s brightness slider with Min 20', (await now(a)) === m0);
  // A Reads pick the design refuses is set back in the select.
  await a.evaluate(`(() => { const sel = ${SET}.querySelector('#dz-set-entity'); const o = document.createElement('option'); o.value = 'switch.vedurstod_hitari'; o.id = 'dz-test-extra'; sel.appendChild(o); return 1; })()`);
  await setSel(a, '#dz-set-entity', 'switch.vedurstod_hitari');
  const backSel = await a.evaluate(`(() => { const sel = ${SET}.querySelector('#dz-set-entity'); const v = sel.value; sel.querySelector('#dz-test-extra')?.remove(); return v; })()`);
  check('…a Reads pick that is refused: the reason said, the select set back to Loftljós, the design unchanged',
    backSel === LIGHT && (await now(a)) === m0 && !!(await said(a)), JSON.stringify([backSel, await said(a)]));
  await setSel(a, '#dz-set-of', 'hue');
  const s4 = await a.evaluate(`(() => { const s = ${SET}; return { min: !!s.querySelector('#dz-set-min'), of: s.querySelector('#dz-set-of')?.value }; })()`);
  check('…Sets Colour: `of: hue`, Min dropped, no Min or Max shown', (await design(a)).root.children[slAt].of === 'hue' && !('min' in (await design(a)).root.children[slAt]) && !s4.min && s4.of === 'hue',
    JSON.stringify([(await design(a)).root.children[slAt], s4]));
  // The stepper: Reads only.
  const stAt = kids.findIndex(c => c.type === 'stepper');
  await click(a, WR, `.outline [data-path="root.children.${stAt}"]`);
  const s5 = await a.evaluate(`(() => { const s = ${SET}; return { reads: [...(s.querySelector('#dz-set-entity')?.options ?? [])].map(o => o.value), fields: s.querySelectorAll('input, select').length }; })()`);
  check('Settings on the stepper: Reads, its thermostats', s5.reads.join() === OFN, JSON.stringify(s5));
  check('Settings: no service call, no page error', (await actuations(a)).length === 0 && a.errors.length === 0, JSON.stringify(a.errors));

  // ── Preview: nothing with Live controls off, the calls with it on ──
  const inPv = (path) => `${PCARD1}?.shadowRoot?.querySelector('.tile--free [data-p="${path}"]')`;
  const inBench = (path) => `${BCARD}?.shadowRoot?.querySelector('.tile--free [data-p="${path}"]')`;
  const benchBtn = await centre(a, inBench(bp));
  if (benchBtn) await a.clickAt(benchBtn);
  await a.evaluate(`(() => { ${inBench(bp)}?.click(); return 1; })()`); await a.evaluate(settle);
  const pvBtn = await centre(a, inPv(bp));
  if (pvBtn) await a.clickAt(pvBtn);
  await a.evaluate(`(() => { ${inPv(bp)}?.click(); return 1; })()`); await sleep(300); await a.evaluate(settle);
  check('the light\'s button pressed on the workbench (inert) and on Preview with Live controls off, by pointer and by script: no call',
    !!benchBtn && !!pvBtn && (await actuations(a)).length === 0, JSON.stringify(await actuations(a)));
  await click(a, PR, '#dz-live');
  const calls = async (fn) => { const n = (await actuations(a)).length; await fn(); await sleep(700); await a.evaluate(settle); return (await actuations(a)).slice(n); };
  const one = (c, domain, service, data) => c.length === 1 && c[0].domain === domain && c[0].service === service && JSON.stringify(c[0].data) === JSON.stringify(data);
  const c1 = await calls(async () => a.clickAt(await centre(a, inPv(bp))));
  check('Live controls on: a tap on the light\'s button (with Effect Kerti now) is one call, light.turn_on with the effect',
    one(c1, 'light', 'turn_on', { entity_id: LIGHT, effect: 'Kerti' }), JSON.stringify(c1));
  const scAt = kids.findIndex(c => c.type === 'button' && c.entity === 'scene.kvold');
  const c2 = await calls(async () => a.clickAt(await centre(a, inPv(`root.children.${scAt}`))));
  check('…the scene\'s button: scene.turn_on', one(c2, 'scene', 'turn_on', { entity_id: 'scene.kvold' }), JSON.stringify(c2));
  const c3 = await calls(async () => a.clickAt(await centre(a, `${inPv(`root.children.${stAt}`)}?.querySelectorAll('button')[1]`)));
  check('…the stepper\'s +: climate.set_temperature 21.5', one(c3, 'climate', 'set_temperature', { entity_id: OFN, temperature: 21.5 }), JSON.stringify(c3));
  const spPath = `root.children.${rowAt}.children.0`;
  const c4 = await calls(async () => { await a.evaluate(`${inPv(spPath)}?.focus()`); await a.key('ArrowRight', 'ArrowRight', 39); });
  check('…the speed slider by ArrowRight: fan.set_percentage to the next speed (66)', one(c4, 'fan', 'set_percentage', { entity_id: FAN, percentage: 66 }), JSON.stringify(c4));
  const wmAt = kids.findIndex(c => c.type === 'slider' && c.entity === WARM);
  const c5 = await calls(async () => { await a.evaluate(`${inPv(`root.children.${wmAt}`)}?.focus()`); await a.key('ArrowRight', 'ArrowRight', 39); });
  check('…the warm–cool slider by ArrowRight: light.turn_on color_temp_kelvin 3050', one(c5, 'light', 'turn_on', { entity_id: WARM, color_temp_kelvin: 3050 }), JSON.stringify(c5));
  const c6 = await calls(async () => { await a.evaluate(`${inPv(`root.children.${slAt}`)}?.focus()`); await a.key('ArrowRight', 'ArrowRight', 39); });
  check('…the colour slider by ArrowRight: light.turn_on hs_color', c6.length === 1 && c6[0].domain === 'light' && c6[0].service === 'turn_on' && Array.isArray(c6[0].data.hs_color), JSON.stringify(c6));
  // The fan's button cycling: a press steps on from the speed the slider just
  // asked for (66, still pending: the fake Home Assistant answers nothing).
  const fanBtn = inPv(`root.children.${fanAt}`);
  const c7 = await calls(async () => a.clickAt(await centre(a, fanBtn)));
  check('…the fan\'s cycling button steps on from the slider\'s 66: fan.set_percentage 100, no prompt', one(c7, 'fan', 'set_percentage', { entity_id: FAN, percentage: 100 })
    && !(await a.evaluate(`!!${PCARD1}?.shadowRoot?.querySelector('.cf-box')`)), JSON.stringify(c7));
  // Cycle speeds off again: a plain button, and Baðvifta has confirm_off.
  await click(a, PR, '#dz-live');
  await click(a, WR, `.outline [data-path="root.children.${fanAt}"]`);
  await click(a, SET, '#dz-set-cycle');
  check('Cycle speeds unticked: `cycle` removed', !('cycle' in (await design(a)).root.children[fanAt]), JSON.stringify((await design(a)).root.children[fanAt]));
  await click(a, PR, '#dz-live');
  const c8 = await calls(async () => a.clickAt(await centre(a, fanBtn)));
  const asked = await a.evaluate(`(() => { const b = ${PCARD1}?.shadowRoot?.querySelector('.cf-box'); return { box: !!b, text: b?.textContent.replace(/\\s+/g, ' ').trim() ?? null }; })()`);
  check('…Baðvifta has confirm_off: a press that would turn it off asks first, no call', asked.box && c8.length === 0, JSON.stringify({ asked, c8 }));
  const c9 = await calls(async () => a.clickAt(await centre(a, `${PCARD1}.shadowRoot.querySelector('.cf-go')`)));
  check('…the prompt\'s Turn off makes the one call, homeassistant.turn_off', one(c9, 'homeassistant', 'turn_off', { entity_id: FAN }), JSON.stringify(c9));
  await click(a, PR, '#dz-live');
  check('Preview: no page error', a.errors.length === 0, JSON.stringify(a.errors));

  // Save and reopen.
  await click(a, R, 'header .save'); await sleep(200); await a.evaluate(settle);
  const saved = await a.evaluate(`JSON.stringify((window.__userData.ha_device_dashboard_designs?.designs ?? []).find(d => d.design?.name === 'Stýring')?.design ?? null)`);
  const sid = await a.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).find(d => d.design?.name === 'Stýring')?.id ?? null`);
  check('Save stores the controls as they are', saved === (await now(a)) && /"type":"button"/.test(saved ?? '') && /"type":"stepper"/.test(saved ?? ''), saved);
  await a.evaluate(`${R}.querySelector('.back').click()`); await a.evaluate(settle);
  await click(a, R, `.mine .row[data-id="${sid}"] .open`); await sleep(200); await a.evaluate(settle);
  check('…reopened: the same JSON', (await now(a)) === saved, await now(a));
  await a.close();

  // ── a free canvas: the default sizes; a slot ──
  const cv = await newPage('dist', cfg, [1280, 800], false, 'module', 'off', false, 'controls');
  await startFree(cv, 'Stýriflötur', 'canvas');
  await click(cv, R, '.create'); await sleep(300); await cv.evaluate(settle);
  await choose(cv, 'ljos');
  await pressKey(cv, `.from-buttons .part[data-part="button:${LIGHT}"]`);
  const cb = await last(cv);
  await pressKey(cv, `.from-sliders .part[data-part="slider:brightness:${LIGHT}"]`);
  const cs = await last(cv);
  await choose(cv, 'hofn');
  await pressKey(cv, `.from-thermostats .part[data-part="stepper:${OFN}"]`);
  const ct = await last(cv);
  check('on a free canvas: a button placed 4 × 3 beside the name; a slider (12 × 3) fitted 8 × 3 into the columns left of the button, at its height; a stepper 12 × 4 under them',
    cb.type === 'button' && JSON.stringify(cb.at) === '{"x":9,"y":1,"w":4,"h":3}' && cs.type === 'slider' && JSON.stringify(cs.at) === '{"x":1,"y":2,"w":8,"h":3}'
    && ct.type === 'stepper' && JSON.stringify(ct.at) === '{"x":1,"y":5,"w":12,"h":4}',
    JSON.stringify([cb, cs, ct]));
  const small = await cv.evaluate(`[...${PR}.querySelectorAll('.prev-small')].map(n => n.textContent.replace(/\\s+/g, ' ').trim())`);
  check('…under Preview\'s 150 px tile, no advice: each new part is big enough to press', JSON.stringify(small) === '[]', JSON.stringify(small));
  // The stepper made 3 high: judged by its − and + as drawn, and named by its entity.
  await click(cv, WR, `.outline [data-path="root.children.${(await design(cv)).root.children.length - 1}"]`);
  await setInput(cv, SET, '#dz-set-at-h', '3', 'change');
  const small3 = await cv.evaluate(`[...${PR}.querySelectorAll('.prev-small')].map(n => n.textContent.replace(/\\s+/g, ' ').trim())`);
  const drawn = await cv.evaluate(`(() => { const c = ${PR}.querySelector('.prev-narrow-host ha-device-dashboard'); const st = c?.shadowRoot?.querySelector('.tile--free .dz-stepper');
    return st ? [...st.querySelectorAll('.dz-step-btn')].map(b => Math.round(b.getBoundingClientRect().height * 10) / 10) : null; })()`);
  const said3 = /(\d+) px high/.exec(small3[0] ?? '')?.[1];
  check('…made 3 high: "On a tile this narrow, Herbergi ofn stepper is N px high" (named by its thermostat), N its − and + as Preview\'s 150 px tile draws them (within a pixel)',
    small3.length === 1 && /^On a tile this narrow, Herbergi ofn stepper is \d+ px high: hard to press\.$/.test(small3[0]) && !!drawn && drawn.length === 2 && drawn.every(h => Math.abs(h - Number(said3)) <= 1),
    JSON.stringify([small3, drawn]));
  check('…no service call, no page error', (await actuations(cv)).length === 0 && cv.errors.length === 0, JSON.stringify(cv.errors));
  await cv.close();

  const sl = await newPage('dist', cfg, [1280, 800], false, 'module', 'off', false, 'controls');
  await startFree(sl, 'Stýriraufar', 'rows');
  await click(sl, R, '.create'); await sleep(300); await sl.evaluate(settle);
  await click(sl, WR, '#dz-layout');
  await atTile(sl);
  await sl.clickAt(await centre(sl, `${WR}.querySelector('.part[data-part="row"]')`)); await sl.evaluate(settle);
  const sRow = (await design(sl)).root.children.findIndex(c => c.type === 'row');
  await click(sl, WR, `.slot[data-parent="root.children.${sRow}"]`);
  await choose(sl, 'ljos');
  await pressKey(sl, `.from-buttons .part[data-part="button:${LIGHT}"]`);
  await pressKey(sl, `.from-buttons .part[data-part="button:${WARM}"]`);
  const sr = (await design(sl)).root.children[sRow].children;
  check('through a Row\'s layout slot: two buttons go into the Row, in order', JSON.stringify(sr) === JSON.stringify([{ type: 'button', entity: LIGHT, dim: true }, { type: 'button', entity: WARM, dim: true }]), JSON.stringify(sr));
  check('…no service call, no page error', (await actuations(sl)).length === 0 && sl.errors.length === 0, JSON.stringify(sl.errors));
  await sl.close();

  // ── a phone ──
  const ph = await newPage('dist', cfg, [412, 915], false, 'module', 'off', false, 'controls');
  await ph.phone();
  await startFree(ph, 'Síminn', 'rows');
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.create')`)); await sleep(300); await ph.evaluate(settle);
  await chooseTab(ph, 'parts');
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.from-device[data-from="ljos"]')`)); await ph.evaluate(settle);
  const pr = await ph.evaluate(`(() => { const ps = [...${WR}.querySelectorAll('.from-buttons .part, .from-sliders .part')].map(b => b.getBoundingClientRect());
    return { n: ps.length, min: Math.min(...ps.map(b => b.height)), right: Math.max(...ps.map(b => b.right)) }; })()`);
  check('on a phone: the Buttons and Sliders parts at least 40 px high, within 412 px', pr.n === 10 && pr.min >= 40 && pr.right <= 412, JSON.stringify(pr));
  if (CSHOT) await ph.shot(CSHOT.replace('{v}', '-phone'));
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.from-sliders .part[data-part="slider:brightness:${LIGHT}"]')`)); await ph.evaluate(settle);
  check('…a touch tap adds the slider', JSON.stringify(await last(ph)) === JSON.stringify({ type: 'slider', entity: LIGHT, of: 'brightness', style: { grow: 1 } }), JSON.stringify(await last(ph)));
  check('…nothing wider than the screen; no service call, no page error', (await ph.evaluate(`document.documentElement.scrollWidth <= 412`)) && (await actuations(ph)).length === 0 && ph.errors.length === 0, JSON.stringify(ph.errors));
  await ph.close();
}

async function freeFromDevice({ stillFree }) {
  section('free tiles: Add from a device');
  const typeIn = async (pg, t) => { await pg.S('Input.insertText', { text: t }); await pg.evaluate(settle); };
  const focusNow = (pg) => pg.evaluate(`(() => { const a = ${DEEP}; return a ? { cls: String(a.className ?? ''), from: a.dataset?.from ?? null, id: a.id ?? '', part: a.dataset?.part ?? null } : null; })()`);
  const devRows = (pg) => pg.evaluate(`[...${WR}.querySelectorAll('.from-devices .from-device')].map(b => b.textContent.replace(/\\s+/g, ' ').trim())`);
  const chosen = (pg) => pg.evaluate(`(() => { const w = ${WR}; const parts = (sel) => [...w.querySelectorAll(sel + ' .part')];
    return { name: w.querySelector('.from-name')?.textContent ?? null, heads: [...w.querySelectorAll('.from h5')].map(h => h.textContent.trim()),
      readings: parts('.from-readings').map(b => b.textContent.trim()), switches: parts('.from-switches').map(b => b.textContent.trim()),
      ids: [...parts('.from-readings'), ...parts('.from-switches')].map(b => b.title.split('\\n')[0]),
      nothing: w.querySelector('.from-nothing')?.textContent.trim() ?? null, several: !!w.querySelector('.sensors-several'),
      back: w.querySelector('.from-back')?.textContent.trim() ?? null }; })()`);
  const pressKey = async (pg, sel, k = 'Enter') => {
    await pg.evaluate(`${WR}.querySelector(${JSON.stringify(sel)}).focus()`);
    if (k === 'Enter') await pg.key('Enter', 'Enter', 13); else await pg.key(' ', 'Space', 32);
    await sleep(150); await pg.evaluate(settle);
  };
  const setState = (pg, id, state) => pg.evaluate(`(() => { const h = window.__hass; const n = { ...h, states: { ...h.states, ${JSON.stringify(id)}: { ...h.states[${JSON.stringify(id)}], state: ${JSON.stringify(state)} } } };
    window.__hass = n; ${D}.hass = n; return 1; })()`).then(() => sleep(300)).then(() => pg.evaluate(settle));
  /** An add with the tile's column selected, so it goes to the end of the tile. */
  const atTile = (pg) => click(pg, WR, '.outline [data-path="root"]');
  const freeTileText = (pg, card) => pg.evaluate(`${card}?.shadowRoot?.querySelector('.tile--free')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const PCARD1 = `${PR}.querySelector('.prev-host ha-device-dashboard')`;

  // ── 1280 × 800, Shelly mode (the card hides every device below but the Shelly ones) ──
  const a = await newPage('dist', freeCfg, [1280, 800], false, 'module', 'off', false, 'free');
  await startFree(a, 'Úti yfirlit', 'rows');
  await click(a, R, '.create'); await sleep(300); await a.evaluate(settle);
  const top = await a.evaluate(`(() => { const w = ${WR}; const i = w.querySelector('#dz-find');
    return { head: [...w.querySelectorAll('.palette h4')].map(h => h.textContent.trim()).at(-1), label: w.querySelector('label.find')?.textContent.trim(),
      forId: w.querySelector('label.find')?.htmlFor, placeholder: i?.placeholder, type: i?.type, next: !!w.querySelector('.free-next') }; })()`);
  check('Add from a device: its heading, "Find a device" labelling the search, "Search devices…" in it; no "come next" line',
    top.head === 'Add from a device' && top.label === 'Find a device' && top.forId === 'dz-find' && top.placeholder === 'Search devices…' && top.type === 'search' && !top.next, JSON.stringify(top));
  const all = await devRows(a);
  check('…every device Home Assistant has, by name, the room after it; Not on a device last — the Hue lamp, the weather station and the phone included, which the card does not show here',
    all.includes('Veðurstöð · Úti') && all.includes('Gangur pera · Stofa') && all.includes('Sími') && all.includes('Hnappaborð · Stofa')
    && all.includes('Eldhús relay · Eldhús') && all.at(-1) === 'Not on a device'
    && JSON.stringify(all.slice(0, -1)) === JSON.stringify([...all.slice(0, -1)].sort((x, y) => x.localeCompare(y))), JSON.stringify(all));
  const shown = await a.evaluate(`(async () => { const c = document.createElement('ha-device-dashboard'); c.setConfig(${JSON.stringify(CONFIG)}); c.hass = window.__hass;
    c.style.display = 'none'; document.body.appendChild(c); await c.updateComplete; await new Promise(r => setTimeout(r, 300)); await c.updateComplete;
    const t = c.shadowRoot.textContent; c.remove(); return { vs: t.includes('Veðurstöð'), relay: t.includes('Eldhús relay') }; })()`);
  check('…(the card itself, on the same hass, does not draw Veðurstöð: Shelly mode hides it)', !shown.vs && shown.relay, JSON.stringify(shown));
  const oddRow = await a.evaluate(`(() => { const b = [...${WR}.querySelectorAll('.from-device')].find(x => x.dataset.from === 'odd');
    return b ? { text: b.textContent.replace(/\\s+/g, ' ').trim(), els: b.querySelectorAll('*').length } : null; })()`);
  check('…a name with markup, quotes and an emoji is shown as text', oddRow?.text === '<Ský> "úti" ☁️ · Úti' && oddRow.els === 1, JSON.stringify(oddRow));
  // Keyboard: the search, an arrow to the device, Enter, back.
  await a.evaluate(`${WR}.querySelector('#dz-find').focus()`);
  for (const ch of ['v', 'e', 'ð']) await typeIn(a, ch);
  const typed = await devRows(a);
  check('typing "veð" in the search narrows the list as typed, to Veðurstöð', JSON.stringify(typed) === '["Veðurstöð · Úti"]', JSON.stringify(typed));
  await a.key('ArrowDown', 'ArrowDown', 40); await a.evaluate(settle);
  const f1 = await focusNow(a);
  await a.key('Enter', 'Enter', 13); await sleep(150); await a.evaluate(settle);
  const vs = await chosen(a);
  const f2 = await focusNow(a);
  check('…Down reaches the device, Enter chooses it and focus goes to "← All devices"',
    f1?.from === 'vs' && /from-back/.test(f2?.cls ?? '') && vs.back === '← All devices' && vs.name === 'Veðurstöð', JSON.stringify({ f1, f2, vs }));
  check('…its Readings and Switches, by name (and its switch again under Buttons); nothing without a state, disabled, unknown, a button or a number',
    vs.heads.join() === 'Readings,Switches,Buttons' && vs.readings.join() === 'Hiti,Raki,Rigning' && vs.switches.join() === 'Hitari'
    && vs.ids.join() === 'sensor.vedurstod_hiti,sensor.vedurstod_raki,binary_sensor.vedurstod_rigning,switch.vedurstod_hitari' && vs.several, JSON.stringify(vs));
  // The two boxes: Include device name greyed until Add with name.
  const boxes = (pg) => pg.evaluate(`(() => { const w = ${WR}; const n = w.querySelector('#dz-sensor-name'); const d = w.querySelector('#dz-sensor-device');
    return { name: n?.checked, device: d?.checked, aria: d?.getAttribute('aria-disabled') ?? null, why: w.querySelector('#dz-sensor-device-why')?.textContent.trim() ?? null,
      label: d?.closest('label')?.textContent.trim(), stored: localStorage.getItem('${SENSOR_DEVICE_NAME_KEY}') }; })()`);
  const b0 = await boxes(a);
  await pressKey(a, '#dz-sensor-device', ' ');
  const b1 = await boxes(a);
  const said = await a.evaluate(`[...${WR}.querySelectorAll('.from .sr[role="status"]')].map(s => s.textContent.trim()).join('|')`);
  check('Include device name: unticked, unavailable with "Tick Add with name first." while Add with name is off; Space on it changes nothing and says why',
    b0.label === 'Include device name' && b0.name === false && b0.device === false && b0.aria === 'true' && b0.why === 'Tick Add with name first.'
    && b1.device === false && b1.stored === null && said === 'Tick Add with name first.', JSON.stringify({ b0, b1, said }));
  await pressKey(a, '#dz-sensor-name', ' ');
  await pressKey(a, '#dz-sensor-device', ' ');
  const b2 = await boxes(a);
  check('…Add with name ticked by Space, then Include device name: available, ticked, remembered in this browser',
    b2.name === true && b2.device === true && b2.aria === null && b2.why === null && b2.stored === '1', JSON.stringify(b2));
  // Enter on a reading: its row, captioned "Veðurstöð Hiti", a Text.
  await pressKey(a, '.from-readings .part[data-part="entity:sensor.vedurstod_hiti"]');
  const d1 = await design(a);
  check('Enter on Hiti adds its row: a Text "Veðurstöð Hiti" (grow 1) and the value, under the first line',
    JSON.stringify(d1.root.children.at(-1)) === JSON.stringify({ type: 'row', style: { align: 'center', gap: 8 }, children: [
      { type: 'text', text: 'Veðurstöð Hiti', style: { grow: 1 } }, { type: 'value', entity: 'sensor.vedurstod_hiti' }] }), JSON.stringify(d1.root.children));
  await stillFree(a, 'a reading from a device');
  const valPath = `root.children.${d1.root.children.length - 1}.children.1`;
  check('…the reading draws on the workbench\'s free tile (3.5)', /3[.,]5/.test(await freeTileText(a, BCARD) ?? ''), await freeTileText(a, BCARD));
  await setState(a, 'sensor.vedurstod_hiti', '4.25');
  check('…and live: a state push shows 4.25 there and on Preview\'s tile',
    /4[.,]25/.test(await freeTileText(a, BCARD) ?? '') && /4[.,]25/.test(await freeTileText(a, PCARD1) ?? ''), JSON.stringify([await freeTileText(a, BCARD), await freeTileText(a, PCARD1)]));
  // Identity across a push: the device list, the chosen device's parts.
  await a.evaluate(`(() => { const w = ${WB}; window.__l0 = w._rc.list(w.hass); window.__p0 = w._fromParts(); return 1; })()`);
  await setState(a, 'sensor.vedurstod_raki', '82');
  const same = await a.evaluate(`(() => { const w = ${WB}; return { list: w._rc.list(w.hass) === window.__l0, parts: w._fromParts().readings === window.__p0.readings }; })()`);
  check('…a state push rebuilds nothing: the same device list and the same parts', same.list && same.parts, JSON.stringify(same));
  // A switch with its name; pressed on the workbench (inert) and on Preview.
  // (The row just added is selected, and would take the next part: the tile's column first.)
  await click(a, WR, '.outline [data-path="root"]');
  await pressKey(a, '.from-switches .part[data-part="entity:switch.vedurstod_hitari"]');
  const d2 = await design(a);
  check('Enter on Hitari adds its row: a Text "Veðurstöð Hitari" and a toggle of it',
    JSON.stringify(d2.root.children.at(-1)) === JSON.stringify({ type: 'row', style: { align: 'center', gap: 8 }, children: [
      { type: 'text', text: 'Veðurstöð Hitari', style: { grow: 1 } }, { type: 'toggle', entity: 'switch.vedurstod_hitari' }] }), JSON.stringify(d2.root.children.at(-1)));
  const swPath = `root.children.${d2.root.children.length - 1}.children.1`;
  const swIn = (card) => `${card}?.shadowRoot?.querySelector('[data-p="${swPath}"]')`;
  const benchSw = await centre(a, swIn(BCARD));
  if (benchSw) await a.clickAt(benchSw);
  await a.evaluate(`(() => { ${swIn(BCARD)}?.click(); return 1; })()`); await a.evaluate(settle);
  check('…pressed on the workbench tile (inert), by pointer and by script: no call', !!benchSw && (await actuations(a)).length === 0, JSON.stringify(await actuations(a)));
  const pvSw = await centre(a, swIn(PCARD1));
  if (pvSw) await a.clickAt(pvSw);
  await a.evaluate(`(() => { ${swIn(PCARD1)}?.click(); return 1; })()`); await a.evaluate(settle);
  check('…on Preview with Live controls off: no call', !!pvSw && (await actuations(a)).length === 0, JSON.stringify(await actuations(a)));
  await click(a, PR, '#dz-live');
  await a.clickAt(await centre(a, swIn(PCARD1)));
  const calls = await actuations(a);
  check('…with Live controls on, one press is exactly one call: switch.turn_on for switch.vedurstod_hitari',
    calls.length === 1 && calls[0].domain === 'switch' && calls[0].service === 'turn_on' && JSON.stringify(calls[0].data) === '{"entity_id":"switch.vedurstod_hitari"}', JSON.stringify(calls));
  await click(a, PR, '#dz-live');
  // Settings' Reads: the value's device's readings; the switch's, its switches.
  await click(a, WR, `.outline [data-path="${valPath}"]`);
  const rv = await a.evaluate(`[...(${SET}.querySelector('#dz-set-entity')?.options ?? [])].map(o => o.value + ':' + o.textContent.trim())`);
  check('Settings on that value: Reads lists Veðurstöð\'s readings, by name, the current one chosen',
    rv.join() === 'sensor.vedurstod_hiti:Hiti,sensor.vedurstod_raki:Raki,binary_sensor.vedurstod_rigning:Rigning'
    && (await a.evaluate(`${SET}.querySelector('#dz-set-entity').value`)) === 'sensor.vedurstod_hiti' && !(await a.evaluate(`!!${SET}.querySelector('.free-entity')`)), JSON.stringify(rv));
  await setInput(a, SET, '#dz-set-entity', 'sensor.vedurstod_raki', 'change');
  check('…choosing Raki changes the value\'s entity (one edit)', (await design(a)).root.children.at(-2).children[1].entity === 'sensor.vedurstod_raki');
  await click(a, WR, `.outline [data-path="${swPath}"]`);
  const rs = await a.evaluate(`[...(${SET}.querySelector('#dz-set-entity')?.options ?? [])].map(o => o.value)`);
  check('…on the switch: Reads lists its switches', rs.join() === 'switch.vedurstod_hitari', JSON.stringify(rs));
  // Back: focus on the device left; the search kept.
  await pressKey(a, '.from-back');
  const f3 = await focusNow(a);
  check('"← All devices" by Enter: the list again, focus on Veðurstöð, the search still "veð"',
    f3?.from === 'vs' && (await a.evaluate(`${WR}.querySelector('#dz-find').value`)) === 'veð', JSON.stringify(f3));
  // Up from the first row goes to the search; nothing found; the entities on no device.
  await a.key('ArrowUp', 'ArrowUp', 38); await a.evaluate(settle);
  check('…Up from the first row reaches the search', (await focusNow(a))?.id === 'dz-find');
  await a.key('End', 'End', 35);
  await typeIn(a, 'zzz');
  check('nothing found: "No device matches."', (await text(a, WR, '.from-none')) === 'No device matches.' && (await devRows(a)).length === 0);
  // Escape in the search clears it and goes no further: the designer's own
  // Escape would ask to leave, or close an unedited design at once.
  await a.key('Escape', 'Escape', 27); await a.evaluate(settle);
  const esc = await a.evaluate(`(() => ({ value: ${WR}.querySelector('#dz-find')?.value, focus: (${DEEP})?.id,
    open: !!${D} && ${D}.isConnected, prompt: !!${R}.querySelector('.prompt') }))()`);
  check('Escape in the search with text: the field emptied, every device listed again, focus kept, the designer open with no leave prompt',
    esc.value === '' && esc.focus === 'dz-find' && esc.open && !esc.prompt && (await devRows(a)).length > 1, JSON.stringify(esc));
  await setInput(a, WR, '#dz-find', 'sólar');
  check('a search for one of their names shows Not on a device alone', JSON.stringify(await devRows(a)) === '["Not on a device"]', JSON.stringify(await devRows(a)));
  await pressKey(a, '.from-device.loose');
  const lo = await chosen(a);
  await atTile(a);
  check('…chosen: its readings and switches by friendly name, or the id when it has none',
    lo.name === 'Not on a device' && lo.readings.join() === 'Sólarhæð' && lo.switches.join() === 'Gestir', JSON.stringify(lo));
  await pressKey(a, '.from-readings .part');
  check('…its caption is the name alone, with Include device name ticked', (await design(a)).root.children.at(-1).children[0].text === 'Sólarhæð',
    JSON.stringify((await design(a)).root.children.at(-1)));
  // A device with nothing to add.
  await pressKey(a, '.from-back');
  await setInput(a, WR, '#dz-find', 'hnapp');
  await pressKey(a, '.from-device');
  const hn = await chosen(a);
  check('a device with nothing a tile can show: "Nothing on this device can be added to a tile.", no boxes, no Add several…',
    hn.name === 'Hnappaborð' && hn.nothing === 'Nothing on this device can be added to a tile.' && !hn.several && hn.readings.length === 0 && hn.switches.length === 0
    && !(await a.evaluate(`!!${WR}.querySelector('#dz-sensor-name')`)), JSON.stringify(hn));
  // The odd name: text everywhere, the caption written as it is.
  await pressKey(a, '.from-back');
  await setInput(a, WR, '#dz-find', 'ský');
  await pressKey(a, '.from-device');
  const od = await chosen(a);
  await atTile(a);
  await pressKey(a, '.from-readings .part');
  const oc = (await design(a)).root.children.at(-1).children[0];
  const odDom = await a.evaluate(`(() => { const t = ${BCARD}.shadowRoot.querySelector('.tile--free'); return { b: !!t?.querySelector('b'), p: !!${WR}.querySelector('.palette b'), text: t?.textContent ?? '' }; })()`);
  check('the odd name: the part reads "Hiti <b>&amp;", the caption written as "<Ský> "úti" ☁️ Hiti <b>&amp;", drawn as text (no <b> element anywhere)',
    od.name === '<Ský> "úti" ☁️' && od.readings.join() === 'Hiti <b>&amp;' && oc.text === '<Ský> "úti" ☁️ Hiti <b>&amp;' && !odDom.b && !odDom.p
    && odDom.text.includes('<Ský> "úti" ☁️ Hiti <b>&amp;'), JSON.stringify({ od, oc, odDom }));
  // Add several… on Veðurstöð: its readings only, captions with the device name.
  await pressKey(a, '.from-back');
  await setInput(a, WR, '#dz-find', 'veð');
  await pressKey(a, '.from-device');
  await atTile(a);
  await pressKey(a, '.sensors-several');
  const dlg = await a.evaluate(`(() => { const d = ${WR}.querySelector('dialog.sensor-rows'); return d ? { open: d.open, items: [...d.querySelectorAll('.rows-item')].map(l => l.textContent.trim()),
    help: d.querySelector('#dz-rows-help')?.textContent.trim() } : null; })()`);
  check('Add several… lists Veðurstöð\'s readings only (no switch), named as their captions will be',
    dlg?.open && dlg.items.join() === 'Veðurstöð Hiti,Veðurstöð Raki,Veðurstöð Rigning'
    && dlg.help === 'Each one ticked becomes a row: its name, then its reading. Rename, move or remove the rows afterwards like any part.', JSON.stringify(dlg));
  await a.evaluate(`${WR}.querySelector('dialog.sensor-rows .rows-all').click()`); await a.evaluate(settle);
  await a.evaluate(`${WR}.querySelector('dialog.sensor-rows .rows-add').click()`); await sleep(150); await a.evaluate(settle);
  const blk = (await design(a)).root.children.at(-1);
  check('…Select all, Add: one Column of three rows, each a Text caption and the value',
    blk.type === 'column' && blk.children.length === 3 && blk.children.every(c => c.children[0].type === 'text' && c.children[1].type === 'value')
    && blk.children.map(c => c.children[0].text).join() === 'Veðurstöð Hiti,Veðurstöð Raki,Veðurstöð Rigning', JSON.stringify(blk));
  await stillFree(a, 'Add several… on a free tile');
  // Without the name: the part alone. A drag of one onto the tile.
  await pressKey(a, '#dz-sensor-name', ' ');
  const b3 = await boxes(a);
  check('…Add with name unticked: Include device name unavailable again, its tick kept', b3.name === false && b3.device === true && b3.aria === 'true', JSON.stringify(b3));
  const n0 = (await design(a)).root.children.length;
  const tileB = await centre(a, `${WR}.querySelector('.tile-wrap')`);
  await a.drag(await centre(a, `${WR}.querySelector('.from-readings .part[data-part="entity:sensor.vedurstod_raki"]')`), { x: tileB.x, y: tileB.b - 4 }, { steps: 12 });
  await a.evaluate(settle);
  const dr = (await design(a)).root.children;
  check('a reading dragged onto the tile without its name: the value alone', dr.length === n0 + 1 && JSON.stringify(dr.at(-1)) === '{"type":"value","entity":"sensor.vedurstod_raki"}', JSON.stringify(dr.at(-1)));
  // Kept across an edit (above), a state push (above) and a resize across 700 px.
  await a.S('Emulation.setDeviceMetricsOverride', { width: 600, height: 800, deviceScaleFactor: DPR, mobile: false }); await sleep(300); await a.evaluate(settle);
  await a.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: DPR, mobile: false }); await sleep(300); await a.evaluate(settle);
  const kept = await chosen(a);
  check('1280 → 600 → 1280 px: the chosen device kept', kept.name === 'Veðurstöð' && kept.readings.length === 3, JSON.stringify(kept));
  await pressKey(a, '.from-back');
  check('…and the search', (await a.evaluate(`${WR}.querySelector('#dz-find').value`)) === 'veð');
  check('the whole page: no service call but the one, no page error', (await actuations(a)).length === 1 && a.errors.length === 0, JSON.stringify(a.errors));
  // Another design opened: Add from a device starts again.
  await a.evaluate(`${R}.querySelector('.back').click()`); await a.evaluate(settle);
  if (await a.evaluate(`!!${R}.querySelector('.prompt')`)) await click(a, R, '.prompt .discard');
  await startFree(a, 'Annað', 'rows');
  await click(a, R, '.create'); await sleep(300); await a.evaluate(settle);
  check('another design: the device list again, the search empty', !(await a.evaluate(`!!${WR}.querySelector('.from-back')`))
    && (await a.evaluate(`${WR}.querySelector('#dz-find')?.value`)) === '' && (await devRows(a)).length > 5);
  await a.close();

  // ── a layout slot, and a free canvas ──
  const s = await newPage('dist', freeCfg, [1280, 800], false, 'module', 'unset', false, 'free');
  await startFree(s, 'Raufar', 'rows');
  await click(s, R, '.create'); await sleep(300); await s.evaluate(settle);
  await click(s, WR, '.outline [data-path="root"]');
  await s.clickAt(await centre(s, `${WR}.querySelector('.part[data-part="row"]')`)); await s.evaluate(settle);
  const rowAt = (await design(s)).root.children.findIndex(c => c.type === 'row');
  await setInput(s, WR, '#dz-find', 'veð');
  await click(s, WR, '.from-device');
  const slotSel = `.slot[data-parent="root.children.${rowAt}"]`;
  const hasSlot = await s.evaluate(`!!${WR}.querySelector('${slotSel}')`);
  if (hasSlot) { await click(s, WR, slotSel); await s.clickAt(await centre(s, `${WR}.querySelector('.from-readings .part')`)); await s.evaluate(settle); }
  const inRow = (await design(s)).root.children[rowAt]?.children ?? [];
  check('a reading through a Row\'s layout slot goes into the Row', hasSlot && JSON.stringify(inRow) === '[{"type":"value","entity":"sensor.vedurstod_hiti"}]', JSON.stringify(inRow));
  await s.close();
  const c = await newPage('dist', freeCfg, [1280, 800], false, 'module', 'off', false, 'free');
  await startFree(c, 'Veggur', 'canvas');
  await click(c, R, '.create'); await sleep(300); await c.evaluate(settle);
  await setInput(c, WR, '#dz-find', 'veð');
  await click(c, WR, '.from-device');
  await click(c, WR, '#dz-sensor-name');
  await c.clickAt(await centre(c, `${WR}.querySelector('.from-readings .part')`)); await c.evaluate(settle);
  await c.clickAt(await centre(c, `${WR}.querySelector('.from-switches .part')`)); await c.evaluate(settle);
  const at = (await design(c)).root.children.map(n => `${n.type}:${n.text ?? n.entity}@${n.at.x},${n.at.y},${n.at.w},${n.at.h}`);
  check('on a free canvas with the name: the caption 8 × 1 at column 1 and the reading 4 × 1 at column 9 on the first free row; a switch at its own 3 × 2',
    at.join('|') === 'text:Veggur@1,1,8,1|text:Hiti@1,2,8,1|value:sensor.vedurstod_hiti@9,2,4,1|text:Hitari@1,3,8,1|toggle:switch.vedurstod_hitari@9,3,3,2', JSON.stringify(at));
  await click(c, WR, '#dz-sensor-name');
  await c.clickAt(await centre(c, `${WR}.querySelector('.from-readings .part[data-part="entity:sensor.vedurstod_raki"]')`)); await c.evaluate(settle);
  const one = (await design(c)).root.children.at(-1);
  check('…without it: the reading alone, 4 × 1 at the first free place', one.type === 'value' && one.at.w === 4 && one.at.h === 1, JSON.stringify(one));
  await stillFree(c, 'a free canvas from a device');
  check('free canvas: no service call, no page error', (await actuations(c)).length === 0 && c.errors.length === 0, JSON.stringify(c.errors));
  await c.close();

  // ── universal mode: an integration the card leaves out by default ──
  const u = await newPage('dist', { ...freeCfg, mode: 'universal' }, [1280, 800], false, 'module', 'off', false, 'free');
  await startFree(u, 'Sími', 'rows');
  await click(u, R, '.create'); await sleep(300); await u.evaluate(settle);
  await setInput(u, WR, '#dz-find', 'sími');
  await click(u, WR, '.from-device');
  const si = await chosen(u);
  await click(u, WR, '.from-readings .part');
  check('universal mode: the phone (mobile_app, left out by the card) is listed, and its battery draws on the free tile (64)',
    si.name === 'Sími' && si.readings.join() === 'Rafhlaða' && /64/.test(await freeTileText(u, BCARD) ?? ''), JSON.stringify({ si, t: await freeTileText(u, BCARD) }));
  await u.close();

  // ── 300 devices, and one with 60 readings ──
  for (const [w, h] of [[1280, 800], [412, 915]]) {
    const g = await newPage('dist', freeCfg, [w, h], false, 'module', 'off', false, 'big');
    const narrow = w < 700;
    if (narrow) await g.phone();
    await startFree(g, 'Stórt', 'rows');
    if (narrow) await g.touch.tap(await centre(g, `${R}.querySelector('.create')`)); else await click(g, R, '.create');
    await sleep(300); await g.evaluate(settle);
    if (narrow) await chooseTab(g, 'parts');
    const n = (await devRows(g)).length;
    const size = await g.evaluate(`(() => { const w = ${WR}; const l = w.querySelector('.from-devices'); const p = w.querySelector('.palette');
      const rows = [...w.querySelectorAll('.from-device')].slice(0, 20).map(b => b.getBoundingClientRect().height);
      return { listScrolls: l.scrollHeight > l.clientHeight, listH: l.clientHeight, sideways: document.documentElement.scrollWidth > ${w} || p.scrollWidth > p.clientWidth + 1 || l.scrollWidth > l.clientWidth + 1,
        minRow: Math.min(...rows) }; })()`);
    check(`${w} px, 300 devices: every one listed, the list scrolling inside Parts, no sideways scroll${narrow ? ', rows 40 px' : ''}`,
      n >= 300 + 8 && size.listScrolls && !size.sideways && (!narrow || size.minRow >= 40), JSON.stringify({ n, size }));
    await g.evaluate(`${WR}.querySelector('#dz-find').focus()`);
    const counts = [];
    for (const ch of ['t', 'a', 'e', 'k', 'i', ' ', '2', '9']) { await typeIn(g, ch); counts.push((await devRows(g)).length); }
    check(`…typing "taeki 29" narrows it as typed (æ read as ae), down to 13`, counts.at(-1) === 13 && counts.every((v, i) => i === 0 || v <= counts[i - 1]), JSON.stringify(counts));
    await setInput(g, WR, '#dz-find', 'stórt');
    if (narrow) await g.touch.tap(await centre(g, `${WR}.querySelector('.from-device')`)); else await click(g, WR, '.from-device');
    const big = await chosen(g);
    await g.evaluate(`(() => { const w = ${WB}; window.__l0 = w._rc.list(w.hass); window.__p0 = w._fromParts(); return 1; })()`);
    await setState(g, 'sensor.taeki_001_hiti', '25');
    await setState(g, 'sensor.stortaeki_maeling_01', '99');
    const same = await g.evaluate(`(() => { const w = ${WB}; const p = w._fromParts(); return { list: w._rc.list(w.hass) === window.__l0, items: p.readings.length === window.__p0.readings.length,
      kept: p.readings.every((x, i) => x === window.__p0.readings[i]) }; })()`);
    const wide = await g.evaluate(`(() => { const p = ${WR}.querySelector('.palette'); return document.documentElement.scrollWidth > ${w} || p.scrollWidth > p.clientWidth + 1; })()`);
    check(`…the device with 60 readings: all listed, no sideways scroll; state pushes rebuild nothing (the same list, the same parts)`,
      big.readings.length === 60 && !wide && same.list && same.items && same.kept, JSON.stringify({ n: big.readings.length, wide, same }));
    check(`…no page error, no call`, g.errors.length === 0 && (await actuations(g)).length === 0, JSON.stringify(g.errors));
    await g.close();
  }

  // ── a phone, by touch ──
  const ph = await newPage('dist', freeCfg, [412, 915], false, 'module', 'off', false, 'free');
  await ph.phone();
  await openDesigner(ph);
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.new-design')`)); await ph.evaluate(settle);
  await setInput(ph, R, '#dz-new-name', 'Sími yfirlit');
  await ph.touch.tap(await centre(ph, `${R}.querySelector('input[name="dz-for"][value="free"]')`)); await ph.evaluate(settle);
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.create')`)); await sleep(300); await ph.evaluate(settle);
  await chooseTab(ph, 'parts');
  const pl = await ph.evaluate(`(() => { const w = ${WR}; const hs = (sel) => [...w.querySelectorAll(sel)].map(e => Math.round(e.getBoundingClientRect().height));
    return { rows: hs('.from-device'), find: hs('#dz-find')[0] }; })()`);
  check('on a phone: the device rows and the search 40 px tall', pl.rows.length > 5 && pl.rows.every(v => v >= 40) && pl.find >= 40, JSON.stringify(pl));
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.from-device[data-from="vs"]')`));
  const pc = await chosen(ph);
  const pb = await ph.evaluate(`(() => { const w = ${WR}; const h = (sel) => Math.round(w.querySelector(sel)?.getBoundingClientRect().height ?? 0);
    return { back: h('.from-back'), name: h('.sensor-name'), device: h('.sensor-device'), part: h('.from-readings .part') }; })()`);
  check('…a tap chooses Veðurstöð; "← All devices", both boxes and the parts 40 px', pc.name === 'Veðurstöð' && Object.values(pb).every(v => v >= 40), JSON.stringify({ pc, pb }));
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('#dz-sensor-name')`));
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('#dz-sensor-device')`));
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.from-readings .part')`));
  const pd = (await design(ph)).root.children.at(-1);
  check('…both boxes and a reading tapped: its row, captioned "Veðurstöð Hiti"', pd.type === 'row' && pd.children[0].text === 'Veðurstöð Hiti', JSON.stringify(pd));
  await chooseTab(ph, 'parts');
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('.from-back')`));
  const wideP = await ph.evaluate(`document.documentElement.scrollWidth <= 412`);
  check('…back by a tap; nothing wider than the screen; no call, no page error', (await devRows(ph)).length > 5 && wideP && (await actuations(ph)).length === 0 && ph.errors.length === 0,
    JSON.stringify(ph.errors));
  await ph.close();
}

/** Placing a free tile: Show on dashboard, Special tiles, Unpublish, Preview's Live controls. */
async function freePlace({ FIRST, VIEWS_NOTE, placeBits, toast, stored, stillFree }) {
  section('free tiles: Show on dashboard, Special tiles, Unpublish, Preview');
  const PLACED_TEXT = 'It is in Special tiles on this dashboard. Unpublishing takes it out of there too.';
  const NOT_SHOWN_TEXT = 'It is not shown on this dashboard.';
  /** The config the editor holds now: what it received from the designer. */
  const edCfg = (pg) => pg.evaluate('JSON.parse(JSON.stringify(window.__ed._config))');
  const specialIds = (c) => (Array.isArray(c?.special_tiles) ? c.special_tiles.map(e => e?.design) : c && 'special_tiles' in c ? ['not a list'] : null);
  /** No design rung anywhere names `id` (card, views, rooms, types, devices). */
  const noRung = (c, id) => { const has = (v) => (Array.isArray(v) ? v : [v]).includes(id);
    return !has(c.design) && !(c.views ?? []).some(v => has(v?.design))
      && !['area_styles', 'profile_styles', 'device_styles'].some(m => Object.values(c[m] ?? {}).some(b => has(b?.design))); };
  const box = (pg) => pg.evaluate(`(() => { const b = ${R}.querySelector('#dz-special-box'); return b ? b.checked : null; })()`);
  const focusIs = (pg, test) => pg.evaluate(`(() => { const a = ${DEEP}; return !!a && (${test})(a); })()`);
  const back = async (pg) => { await pg.evaluate(`${R}.querySelector('.back').click()`); await pg.evaluate(settle);
    if (await pg.evaluate(`!!${R}.querySelector('.prompt')`)) await click(pg, R, '.prompt .discard'); };
  const openMine = async (pg, id) => { await click(pg, R, `.mine .row[data-id="${id}"] .open`); await sleep(300); await pg.evaluate(settle); };
  const openDash = async (pg, id) => { await click(pg, R, `.dash .row[data-id="${id}"] .open`); await sleep(300); await pg.evaluate(settle); };

  // A device design whose id a free design's private copy also has (never published under it).
  const TVI_DEV = { name: 'Tvífari', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }] } };
  const TVI_FREE = { name: 'Tvífari', free: true, root: { type: 'column', children: [{ type: 'text', text: 'Tvífari' }] } };
  const cfgP = { ...freeCfg, designs: { ...freeCfg.designs, rofar: FREE_SW, tvifari: TVI_DEV } };
  const storeP = { version: 1, designs: [...FREE_STORE.designs,
    { id: 'rofar', design: FREE_SW, updated: T, publishedAs: 'rofar' }, { id: 'tvifari', design: TVI_FREE, updated: T }] };

  // ── a new free tile: publish from the panel by keyboard, tick, untick, update, unpublish ──
  const p = await newPage('dist', cfgP);
  await seedFree(p, storeP);
  await startFree(p, 'Gangur', 'rows');
  await click(p, R, '.create'); await sleep(300); await p.evaluate(settle);
  await p.evaluate(`${R}.querySelector('.special-btn').focus()`);
  await p.key('Enter', 'Enter', 13); await p.evaluate(settle);
  check('keyboard: Enter on Show on dashboard opens its panel, focus on its Publish',
    (await p.evaluate(`!!${R}.querySelector('#dz-special')`)) && (await focusIs(p, `a => a.classList.contains('useon-publish')`)));
  const n0 = await p.evaluate('window.__configs.length');
  await p.key('Enter', 'Enter', 13); await sleep(400); await p.evaluate(settle);
  const pub = await edCfg(p);
  check('…Enter on Publish: published, the editor receiving the free design under its id, nothing placed yet',
    pub.designs?.gangur?.free === true && JSON.stringify(pub.designs.gangur) === JSON.stringify(await design(p))
    && JSON.stringify(specialIds(pub)) === JSON.stringify(['yfirlit']) && (await p.evaluate('window.__configs.length')) > n0, JSON.stringify({ d: pub.designs?.gangur, s: pub.special_tiles }));
  check('…the toast after the first publish', (await toast(p)) === 'Published. Tick Show in Special tiles to put it on the dashboard.', await toast(p));
  const pnl = await p.evaluate(`(() => { const p = ${R}.querySelector('#dz-special'); return p ? { label: p.querySelector('label.check')?.textContent.trim(),
    views: p.querySelector('.special-views')?.textContent.trim() ?? null, desc: p.querySelector('#dz-special-box')?.getAttribute('aria-describedby') } : null; })()`);
  check('…the panel now holds the box Show in Special tiles, unticked, focus on it, and the views note (this card\'s view does not turn Special tiles on)',
    pnl?.label === 'Show in Special tiles' && (await box(p)) === false && (await focusIs(p, `a => a.id === 'dz-special-box'`))
    && pnl.views === VIEWS_NOTE && pnl.desc === 'dz-special-views', JSON.stringify(pnl));
  const plb = await placeBits(p);
  check('…Show on dashboard is available now, with nothing to say why not', plb.special && plb.disabled === null && plb.why === null && !plb.useon, JSON.stringify(plb));
  await p.key(' ', 'Space', 32); await p.evaluate(settle);
  const t1 = await edCfg(p);
  check('Space on the box ticks it: the editor\'s special_tiles gains the id once, at the end; focus stays on the box',
    (await box(p)) === true && JSON.stringify(specialIds(t1)) === JSON.stringify(['yfirlit', 'gangur']) && (await focusIs(p, `a => a.id === 'dz-special-box'`)), JSON.stringify(t1.special_tiles));
  check('…no design rung names a free design: it never gets a Use on rung', noRung(t1, 'gangur'), JSON.stringify(t1));
  await p.key(' ', 'Space', 32); await p.evaluate(settle);
  const t2 = await edCfg(p);
  check('…Space again unticks it: the entry gone, the others as they were', (await box(p)) === false && JSON.stringify(specialIds(t2)) === JSON.stringify(['yfirlit']), JSON.stringify(t2.special_tiles));
  await p.key(' ', 'Space', 32); await p.evaluate(settle);
  await p.key('Tab', 'Tab', 9); await p.evaluate(settle);
  const onDone = await focusIs(p, `a => a.classList.contains('done')`);
  await p.key('Enter', 'Enter', 13); await p.evaluate(settle);
  check('…Tab reaches Done, and Enter there closes the panel with focus back on Show on dashboard',
    onDone && !(await p.evaluate(`!!${R}.querySelector('#dz-special')`)) && (await focusIs(p, `a => a.classList.contains('special-btn')`)));
  // An edit, then Update published copy: the design updated, still placed once.
  await click(p, WR, '.outline [data-path="root.children.0"]');
  await setInput(p, SET, '#dz-set-text', 'Gangurinn', 'change');
  await click(p, R, 'header .update'); await sleep(400); await p.evaluate(settle);
  const up = await edCfg(p);
  check('Update published copy: the editor gets the edited design, Special tiles still names it once',
    up.designs?.gangur?.root?.children?.[0]?.text === 'Gangurinn' && JSON.stringify(specialIds(up)) === JSON.stringify(['yfirlit', 'gangur'])
    && (await toast(p)) === 'Published copy updated. Press Save in the card editor to keep it.', JSON.stringify({ s: up.special_tiles, t: await toast(p) }));
  await stillFree(p, 'publish, tick and update');
  // Unpublish from the bar: the prompt says it is in Special tiles; Confirm takes it out of there too.
  await click(p, R, 'header .unpublish');
  const ask = await p.evaluate(`(() => { const q = ${R}.querySelector('.prompt'); return q ? { desc: q.querySelector('#dz-prompt-desc')?.textContent.trim(), all: q.textContent.replace(/\\s+/g, ' ').trim() } : null; })()`);
  check('Unpublish (edit bar) on a placed free tile: the prompt says it comes out of Special tiles too',
    ask?.desc === PLACED_TEXT && /Your private copy is kept\./.test(ask.all) && !/normal tile/.test(ask.all), JSON.stringify(ask));
  await click(p, R, '.prompt .confirm');
  const un = await edCfg(p);
  check('…confirmed: the design and its Special tiles entry gone in the same edit, nothing left naming it; the others kept',
    !('gangur' in (un.designs ?? {})) && JSON.stringify(specialIds(un)) === JSON.stringify(['yfirlit']) && 'rofar' in un.designs
    && !JSON.stringify(un).includes('"gangur"'), JSON.stringify({ d: Object.keys(un.designs ?? {}), s: un.special_tiles }));
  check('…Show on dashboard unavailable again, its panel closed', (await placeBits(p)).disabled === 'true' && !(await p.evaluate(`!!${R}.querySelector('#dz-special')`)));

  // ── the lists: where a free tile is used, and Unpublish from "On this dashboard" ──
  await back(p);
  const where = await p.evaluate(`(() => { const out = {}; for (const [l, id] of [['dash', 'yfirlit'], ['dash', 'rofar'], ['mine', 'yfirlit'], ['mine', 'rofar'], ['dash', 'kort']]) {
    const w = ${R}.querySelector('.' + l + ' .row[data-id="' + id + '"]'); out[l + ':' + id] = w ? (w.querySelector('.where')?.textContent.trim() ?? null) : 'no row'; } return out; })()`);
  check('the lists say where a free tile is used: In Special tiles / Not shown; a device design\'s row as before',
    where['dash:yfirlit'] === 'In Special tiles' && where['dash:rofar'] === 'Not shown' && where['mine:yfirlit'] === 'In Special tiles'
    && where['mine:rofar'] === 'Not shown' && where['dash:kort'] === null, JSON.stringify(where));
  await click(p, R, '.dash .row[data-id="rofar"] .delete');
  const askR = await text(p, R, '.prompt #dz-prompt-desc');
  await click(p, R, '.prompt .cancel');
  check('Unpublish (list) on a free tile not placed: "It is not shown on this dashboard."; Cancel changes nothing', askR === NOT_SHOWN_TEXT
    && 'rofar' in ((await edCfg(p)).designs ?? {}), askR);
  await click(p, R, '.dash .row[data-id="yfirlit"] .delete');
  const askY = await text(p, R, '.prompt #dz-prompt-desc');
  await click(p, R, '.prompt .confirm');
  const unY = await edCfg(p);
  check('Unpublish (list) on a placed free tile: the placed line; confirmed, the design gone and special_tiles removed, not left as []',
    askY === PLACED_TEXT && !('yfirlit' in (unY.designs ?? {})) && !('special_tiles' in unY) && !JSON.stringify(unY).includes('"yfirlit"'), JSON.stringify({ askY, s: unY.special_tiles }));

  // ── publish under a new id: placed and unplaced under the id it went to ──
  await openMine(p, 'tvifari');
  await click(p, R, 'header .publish'); await sleep(400); await p.evaluate(settle);
  const nid = await p.evaluate(`${D}._publishedAs`);
  const pv = await edCfg(p);
  check('a free tile whose id the dashboard holds for a different design publishes beside it, under a new id',
    typeof nid === 'string' && nid !== 'tvifari' && pv.designs?.[nid]?.free === true && JSON.stringify(pv.designs.tvifari) === JSON.stringify(TVI_DEV), JSON.stringify({ nid, keys: Object.keys(pv.designs ?? {}) }));
  if (!(await p.evaluate(`!!${R}.querySelector('#dz-special')`))) await click(p, R, '.special-btn');
  await click(p, R, '#dz-special-box');
  check('…ticked: Special tiles names the id it was published under, not the dashboard\'s other design', JSON.stringify(specialIds(await edCfg(p))) === JSON.stringify([nid]),
    JSON.stringify((await edCfg(p)).special_tiles));
  await click(p, R, '#dz-special-box');
  check('…unticked: that entry gone (special_tiles removed)', !('special_tiles' in (await edCfg(p))), JSON.stringify((await edCfg(p)).special_tiles));
  await click(p, R, '#dz-special-box');
  await click(p, R, 'header .unpublish'); await click(p, R, '.prompt .confirm');
  const unN = await edCfg(p);
  check('…Unpublish takes out the new id and its entry; the dashboard\'s own design kept',
    !(nid in (unN.designs ?? {})) && !('special_tiles' in unN) && JSON.stringify(unN.designs?.tvifari) === JSON.stringify(TVI_DEV), JSON.stringify({ keys: Object.keys(unN.designs ?? {}), s: unN.special_tiles }));

  // ── a device design and a free one, one after the other: each its own panel only ──
  await back(p);
  await openDash(p, 'kort');
  const k1 = await placeBits(p);
  await click(p, R, '.useon-btn');
  const k1p = await placeBits(p);
  await p.key('Escape', 'Escape', 27); await p.evaluate(settle);
  await back(p);
  await openDash(p, 'rofar');
  const r1 = await placeBits(p);
  await click(p, R, '.special-btn');
  const r1p = await placeBits(p);
  await p.key('Escape', 'Escape', 27); await p.evaluate(settle);
  const r1f = await focusIs(p, `a => a.classList.contains('special-btn')`);
  await back(p);
  await openDash(p, 'kort');
  const k2 = await placeBits(p);
  await click(p, R, '.useon-btn');
  const k2p = await placeBits(p);
  check('device design → free → device design: the device design has Use on and its panel only, the free one Show on dashboard and its panel only',
    k1.useon && !k1.special && k1p.useonPanel && !k1p.specialPanel && r1.special && !r1.useon && r1p.specialPanel && !r1p.useonPanel && r1f
    && k2.useon && !k2.special && k2p.useonPanel && !k2p.specialPanel, JSON.stringify({ k1, k1p, r1, r1p, k2, k2p }));
  await p.key('Escape', 'Escape', 27); await p.evaluate(settle);
  check('placing: no service call and no page error', (await actuations(p)).length === 0 && p.errors.length === 0, JSON.stringify(p.errors));
  await p.close();

  // ── an id written twice by hand; a view that turns Special tiles on ──
  const tw = await newPage('dist', { ...cfgP, views: [{ id: 'allt', name: 'Allt', show_special: true }], special_tiles: [{ design: 'rofar' }, { design: 'yfirlit' }, { design: 'rofar' }] });
  await seedFree(tw, storeP);
  await openDesigner(tw);
  await openMine(tw, 'rofar');
  await click(tw, R, '.special-btn');
  const twv = await tw.evaluate(`!!${R}.querySelector('.special-views')`);
  check('special_tiles naming the id twice: the box reads ticked; a view with show_special: true, so no views note', (await box(tw)) === true && !twv, String(twv));
  await click(tw, R, '#dz-special-box');
  check('…unticked: both entries gone, the other kept', (await box(tw)) === false && JSON.stringify(specialIds(await edCfg(tw))) === JSON.stringify(['yfirlit']),
    JSON.stringify((await edCfg(tw)).special_tiles));
  await tw.close();

  // ── Preview: Live controls on a free tile's switch ──
  const lv = await newPage('dist', cfgP);
  await seedFree(lv, storeP);
  await openDesigner(lv);
  await openMine(lv, 'rofar');
  await sleep(400); await lv.evaluate(settle);
  const SW_PATH = 'root.children.1.children.1';
  const sw = (host) => `${PR}.querySelector('${host} ha-device-dashboard')?.shadowRoot?.querySelector('[data-p="${SW_PATH}"]')`;
  const realPress = async (host) => { const at = await centre(lv, sw(host)); if (at) await lv.clickAt(at); await lv.evaluate(settle); return !!at; };
  const scriptPress = async (host) => { await lv.evaluate(`(() => { const b = ${sw(host)}; b?.click(); return !!b; })()`); await lv.evaluate(settle); };
  const both = await lv.evaluate(`[!!(${sw('.prev-host')}), !!(${sw('.prev-narrow-host')})]`);
  check('Preview on a free tile with a switch: the switch on both tiles', both.join() === 'true,true', JSON.stringify(both));
  const pr1 = await realPress('.prev-host'); await scriptPress('.prev-host');
  await realPress('.prev-narrow-host'); await scriptPress('.prev-narrow-host');
  check('…Live controls off: real and scripted presses on either tile call nothing', pr1 && (await actuations(lv)).length === 0, JSON.stringify(await actuations(lv)));
  await click(lv, PR, '#dz-live');
  const warn = await text(lv, PR, '.live-warn');
  await realPress('.prev-host');
  const calls = await actuations(lv);
  check('…Live controls on: the line, and one press on the first tile\'s switch is exactly one call, for its entity',
    warn === 'Controls now switch real devices.' && calls.length === 1 && JSON.stringify(calls[0].data ?? {}).includes('switch.stofa_relay_switch_0'), JSON.stringify({ warn, calls }));
  await realPress('.prev-narrow-host'); await scriptPress('.prev-narrow-host');
  check('…the 150 px tile is never live: still exactly one call', (await actuations(lv)).length === 1
    && (await lv.evaluate(`${PR}.querySelector('.prev-narrow-host ha-device-dashboard').inert`)) === true, JSON.stringify(await actuations(lv)));
  await click(lv, PR, '#dz-live');
  await realPress('.prev-host');
  check('…Live controls off again: nothing more', (await actuations(lv)).length === 1 && lv.errors.length === 0, JSON.stringify(lv.errors));
  await lv.close();

  // ── a free canvas with a switch: the advice under its 150 px tile ──
  const CV_SW = { name: 'Litli', free: true, root: { type: 'canvas', children: [
    { type: 'text', text: 'Litli', at: { x: 1, y: 1, w: 8, h: 1 } }, { type: 'toggle', entity: 'switch.stofa_relay_switch_0', at: { x: 1, y: 2, w: 2, h: 1 } }] } };
  const cv = await newPage('dist', cfgP);
  await seedFree(cv, { version: 1, designs: [{ id: 'litli', design: CV_SW, updated: T }] });
  await openDesigner(cv);
  await openMine(cv, 'litli');
  await sleep(400); await cv.evaluate(settle);
  const small = await text(cv, PR, '.prev-small');
  check('a free canvas with a small switch: the advice under its 150 px tile', /^On a tile this narrow, Switch is \d+ px high: hard to press\.$/.test(small ?? ''), small);
  await cv.close();

  // ── a phone ──
  const ph = await newPage('dist', cfgP, [412, 915]);
  await ph.phone();
  await seedFree(ph, storeP);
  await openDesigner(ph);
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.mine .row[data-id="rofar"] .open')`)); await sleep(300); await ph.evaluate(settle);
  const inMore = await ph.evaluate(`!!${R}.querySelector('.more .special-btn') && !${R}.querySelector('.useon-btn')`);
  await ph.touch.tap(await centre(ph, `${R}.querySelector('.special-btn')`)); await ph.evaluate(settle);
  const pp = await ph.evaluate(`(() => { const p = ${R}.querySelector('.useon-under #dz-special'); if (!p) return null; const b = p.getBoundingClientRect();
    const c = p.querySelector('label.check').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, bt: b.bottom, check: c.height }; })()`);
  check('on a phone: Show on dashboard on the bar\'s second line; its panel under the bar, within the screen, its row 40 px',
    inMore && pp && pp.l >= 0 && pp.r <= 412 && pp.bt <= 915 && pp.check >= 40, JSON.stringify({ inMore, pp }));
  await ph.touch.tap(await centre(ph, `${R}.querySelector('#dz-special-box')`)); await ph.evaluate(settle);
  check('…a tap on the box places it', JSON.stringify(specialIds(await edCfg(ph))) === JSON.stringify(['yfirlit', 'rofar']), JSON.stringify((await edCfg(ph)).special_tiles));
  await ph.touch.tap(await centre(ph, `${R}.querySelector('#dz-special .done')`)); await ph.evaluate(settle);
  await chooseTab(ph, 'preview');
  await sleep(300); await ph.evaluate(settle);
  const ppv = await ph.evaluate(`(() => { const p = ${PR}; const w = (sel) => Math.round(p.querySelector(sel + ' ha-device-dashboard')?.shadowRoot?.querySelector('.tile--free')?.getBoundingClientRect().width ?? 0);
    return { cap: p.querySelector('.prev-free-cap')?.textContent.trim(), narrow: w('.prev-narrow-host'), main: w('.prev-host'), wide: document.documentElement.scrollWidth }; })()`);
  check('…the Preview tab: the caption, the free tile, and the 150 px one; nothing wider than the screen',
    ppv.cap === 'As it shows in Special tiles.' && ppv.main > 150 && Math.abs(ppv.narrow - 150) <= 1 && ppv.wide <= 412, JSON.stringify(ppv));
  check('phone: no service call and no page error', (await actuations(ph)).length === 0 && ph.errors.length === 0, JSON.stringify(ph.errors));
  await ph.close();
}

// ── work that must not be lost or written over ───────────────────────────────

/** `designSignature` (store.ts), the same algorithm: FNV-1a over sorted-key JSON. */
function sigOf(design) {
  const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
  const t = JSON.stringify(canon(design)) ?? '';
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

async function workSafety() {
  const RELAY = (name, extra = []) => ({ name, applies_to: ['relay'], root: { type: 'column', children: [
    { type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }, ...extra] }] } });
  const stored = (pg) => pg.evaluate(`JSON.parse(JSON.stringify(window.__userData.ha_device_dashboard_designs?.designs ?? []))`);
  const toastOf = (pg) => text(pg, R, '.toast-text');
  const edCfg = (pg) => pg.evaluate('JSON.parse(JSON.stringify(window.__ed._config))');
  const focusIs = (pg, test) => pg.evaluate(`(() => { const a = ${DEEP}; return !!a && (${test})(a); })()`);
  const open = async (pg, list, id) => { await click(pg, R, `.${list} .row[data-id="${id}"] .open`); await sleep(300); await pg.evaluate(settle); };
  const seed = (pg, designs) => pg.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = ${JSON.stringify({ version: 1, designs })}; return 1; })()`);
  const usable = (id) => typeof id === 'string' && id !== '' && id !== 'none' && id !== 'prototype' && !Object.prototype.hasOwnProperty.call(Object.prototype, id);

  section('a dashboard design kept under a reserved word ("constructor") is saved under a usable id');
  {
    const SMID = RELAY('Smíð');
    const p = await newPage('dist', { ...CONFIG, designs: { constructor: SMID } });
    await openDesigner(p);
    await open(p, 'dash', 'constructor');
    let st = await stored(p);
    check('opening it from the dashboard stores its private copy under a usable id, nothing lost',
      st.length === 1 && usable(st[0].id) && st[0].id !== 'constructor' && JSON.stringify(st[0].design) === JSON.stringify(SMID), JSON.stringify({ st, t: await toastOf(p) }));
    check('…and says it was made', /^A private copy was made/.test((await toastOf(p)) ?? ''), await toastOf(p));
    await setInput(p, R, '.name-input', 'Smíð breytt', 'change');
    await click(p, R, 'header .save'); await sleep(300); await p.evaluate(settle);
    st = await stored(p);
    check('…an edit and Save then save it', !/^Not saved/.test((await toastOf(p)) ?? '') && st.some(d => d.design.name === 'Smíð breytt' && usable(d.id)), JSON.stringify({ st, t: await toastOf(p) }));
    await click(p, R, 'header .publish'); await sleep(400); await p.evaluate(settle);
    const cfg = await edCfg(p);
    check('…Publish puts it under its own usable id, the YAML design under "constructor" left as it was',
      JSON.stringify(cfg.designs?.constructor) === JSON.stringify(SMID) && Object.keys(cfg.designs ?? {}).some(k => k !== 'constructor' && usable(k) && cfg.designs[k].name === 'Smíð breytt'),
      JSON.stringify({ keys: Object.keys(cfg.designs ?? {}), t: await toastOf(p) }));
    await p.close();

    // The account unreadable: the dashboard's version opens unsaved under its own id; a forced close keeps the edit.
    const q = await newPage('dist', { ...CONFIG, designs: { constructor: SMID } });
    await q.evaluate('window.__refuseGet = true; 1');
    await openDesigner(q);
    await open(q, 'dash', 'constructor');
    await setInput(q, R, '.name-input', 'Smíð lokað', 'change');
    await q.evaluate(`${D}.close()`); await sleep(500);
    const br = await q.evaluate(`JSON.parse(localStorage.getItem('ha_device_dashboard_designs') ?? 'null')?.designs ?? []`);
    check('…a forced close of it, the account unread, keeps the edit in this browser under a usable id',
      br.some(d => d.design?.name?.startsWith('Smíð lokað') && usable(d.id)), JSON.stringify(br));
    await q.close();
  }

  section('Update published copy and Unpublish over another card\'s design under the same id');
  {
    const MINE = RELAY('Mitt kort'), MINE2 = RELAY('Mitt kort breytt'), OTHER = RELAY('Annað kort');
    const cfg = { ...CONFIG, designs: { kort: OTHER } };
    // The copy remembers it published MINE; this dashboard holds OTHER under the id.
    const p = await newPage('dist', cfg);
    await seed(p, [{ id: 'kort', design: MINE2, updated: T, publishedAs: 'kort', publishedSig: sigOf(MINE) }]);
    await openDesigner(p);
    check('the list does not call it "Unpublished changes"', (await text(p, R, '.mine .row[data-id="kort"] .chip')) === 'Different design here', await text(p, R, '.mine .row[data-id="kort"] .chip'));
    await open(p, 'mine', 'kort');
    if (SAFETY_SHOT) await p.shot(SAFETY_SHOT.replace('{v}', '-bar'));
    check('the edit bar says plainly that this dashboard holds a different design there',
      (await text(p, R, 'header .chip.state')) === 'This dashboard holds a different design under this id', await text(p, R, 'header .chip.state'));
    const n0 = await p.evaluate('window.__configs.length');
    await p.evaluate(`${R}.querySelector('header .update').focus()`);
    await p.key('Enter', 'Enter', 13); await sleep(200); await p.evaluate(settle);
    if (SAFETY_SHOT) await p.shot(SAFETY_SHOT.replace('{v}', '-prompt'));
    const ask = await p.evaluate(`(() => { const q = ${R}.querySelector('.prompt'); return q ? { title: q.querySelector('h3')?.textContent.trim(), desc: q.querySelector('#dz-prompt-desc')?.textContent.trim(),
      acts: [...q.querySelectorAll('.acts button')].map(b => b.textContent.trim()), role: q.getAttribute('role') } : null; })()`);
    check('Update published copy asks first, naming the dashboard\'s design, before writing anything',
      ask?.title === 'Replace “Annað kort” on this dashboard?' && /is not the design you published from here/.test(ask.desc ?? '')
      && JSON.stringify(ask.acts) === JSON.stringify(['Replace it', 'Publish as a new design', 'Cancel']) && ask.role === 'alertdialog'
      && (await p.evaluate('window.__configs.length')) === n0, JSON.stringify(ask));
    check('…focus is on Cancel', await focusIs(p, `a => a.classList.contains('cancel')`));
    const esc0 = await p.evaluate('window.__docEsc');
    await p.key('Escape', 'Escape', 27); await p.evaluate(settle);
    check('…Escape is Cancel: the prompt goes, nothing is written, Escape never reaches the page, focus back on Update published copy',
      !(await p.evaluate(`!!${R}.querySelector('.prompt')`)) && (await p.evaluate('window.__configs.length')) === n0
      && (await p.evaluate('window.__docEsc')) === esc0 && (await focusIs(p, `a => a.classList.contains('update')`)) && !!(await p.evaluate(`!!${D}`)));
    await p.key('Enter', 'Enter', 13); await sleep(200); await p.evaluate(settle);
    await click(p, R, '.prompt .foreign-beside'); await sleep(500); await p.evaluate(settle);
    let c = await edCfg(p);
    const newId = Object.keys(c.designs ?? {}).find(k => k !== 'kort');
    check('Publish as a new design: published under a fresh id, the other card\'s design byte for byte as it was',
      JSON.stringify(c.designs?.kort) === JSON.stringify(OTHER) && newId && JSON.stringify(c.designs[newId]) === JSON.stringify(MINE2)
      && /is a different design and is kept as it is/.test((await toastOf(p)) ?? ''), JSON.stringify({ keys: Object.keys(c.designs ?? {}), t: await toastOf(p) }));
    const rec = (await stored(p)).find(d => d.id === 'kort');
    check('…the copy now names that id and what it published there', rec?.publishedAs === newId && rec?.publishedSig === sigOf(MINE2), JSON.stringify(rec));
    await p.close();

    // Replace it.
    const r = await newPage('dist', cfg);
    await seed(r, [{ id: 'kort', design: MINE2, updated: T, publishedAs: 'kort', publishedSig: sigOf(MINE) }]);
    await openDesigner(r);
    await open(r, 'mine', 'kort');
    await click(r, R, 'header .update'); await sleep(200);
    await click(r, R, '.prompt .foreign-replace'); await sleep(500); await r.evaluate(settle);
    c = await edCfg(r);
    const rrec = (await stored(r)).find(d => d.id === 'kort');
    check('Replace it: the dashboard\'s design is replaced, and the copy remembers it published it',
      JSON.stringify(c.designs?.kort) === JSON.stringify(MINE2) && Object.keys(c.designs).length === 1 && rrec?.publishedSig === sigOf(MINE2)
      && (await text(r, R, 'header .chip.state'))?.startsWith('Published'), JSON.stringify({ c: c.designs, rrec }));
    await r.close();

    // A copy made before signatures were kept: asked once, then known.
    const u = await newPage('dist', cfg);
    await seed(u, [{ id: 'kort', design: MINE2, updated: T, publishedAs: 'kort' }]);
    await openDesigner(u);
    await open(u, 'mine', 'kort');
    check('a copy with no signature: the bar is as before (it cannot tell)', (await text(u, R, 'header .chip.state')) === 'Published · unpublished changes', await text(u, R, 'header .chip.state'));
    await click(u, R, 'header .update'); await sleep(200);
    const uask = await u.evaluate(`${R}.querySelector('.prompt #dz-prompt-desc')?.textContent.trim() ?? null`);
    check('…Update published copy asks, saying it cannot tell', /cannot tell whether you published it from here/.test(uask ?? ''), uask);
    await click(u, R, '.prompt .foreign-replace'); await sleep(500); await u.evaluate(settle);
    await setInput(u, R, '.name-input', 'Mitt kort aftur', 'change');
    await click(u, R, 'header .update'); await sleep(500); await u.evaluate(settle);
    c = await edCfg(u);
    check('…once replaced it has a signature: the next Update asks nothing',
      !(await u.evaluate(`!!${R}.querySelector('.prompt')`)) && c.designs?.kort?.name === 'Mitt kort aftur', JSON.stringify(c.designs));
    await u.close();

    // Unpublish from the bar over the other card's design.
    const w = await newPage('dist', cfg);
    await seed(w, [{ id: 'kort', design: MINE2, updated: T, publishedAs: 'kort', publishedSig: sigOf(MINE) }]);
    await openDesigner(w);
    await open(w, 'mine', 'kort');
    const w0 = await w.evaluate('window.__configs.length');
    await w.evaluate(`${R}.querySelector('header .unpublish').focus()`);
    await w.key('Enter', 'Enter', 13); await sleep(200); await w.evaluate(settle);
    const wask = await w.evaluate(`(() => { const q = ${R}.querySelector('.prompt'); return q ? { desc: q.querySelector('#dz-prompt-desc')?.textContent.trim(),
      acts: [...q.querySelectorAll('.acts button')].map(b => b.textContent.trim()) } : null; })()`);
    check('the bar\'s Unpublish says the dashboard\'s design is not the one published from here, with no "new design" choice',
      /is not the design you published from here/.test(wask?.desc ?? '') && JSON.stringify(wask?.acts) === JSON.stringify(['Unpublish it', 'Cancel']), JSON.stringify(wask));
    await w.key('Escape', 'Escape', 27); await w.evaluate(settle);
    check('…Cancel (Escape) writes nothing and puts focus back on Unpublish', (await w.evaluate('window.__configs.length')) === w0
      && (await focusIs(w, `a => a.classList.contains('unpublish')`)));
    await w.close();

    // This copy's own earlier publish is never "a different design": the
    // dashboard still holds what it published before the last Update (made in
    // an edit dialog that was cancelled, or from another card).
    const own = await newPage('dist', { ...CONFIG, designs: { kort: MINE } });
    await seed(own, [{ id: 'kort', design: MINE2, updated: T, publishedAs: 'kort', publishedSig: sigOf(MINE2), publishedBefore: [sigOf(MINE)] }]);
    await openDesigner(own);
    check('a dashboard still holding what this copy published earlier reads "Unpublished changes", not a different design',
      (await text(own, R, '.mine .row[data-id="kort"] .chip')) === 'Unpublished changes', await text(own, R, '.mine .row[data-id="kort"] .chip'));
    await open(own, 'mine', 'kort');
    check('…the edit bar too', (await text(own, R, 'header .chip.state')) === 'Published · unpublished changes', await text(own, R, 'header .chip.state'));
    await click(own, R, 'header .update'); await sleep(500); await own.evaluate(settle);
    check('…and Update published copy asks nothing and writes it',
      !(await own.evaluate(`!!${R}.querySelector('.prompt')`)) && JSON.stringify((await edCfg(own)).designs?.kort) === JSON.stringify(MINE2), JSON.stringify((await edCfg(own)).designs));
    await setInput(own, R, '.name-input', 'Mitt kort þriðja', 'change');
    await click(own, R, 'header .update'); await sleep(500); await own.evaluate(settle);
    const orec = (await stored(own)).find(d => d.id === 'kort');
    check('…each Update keeps what it published before: the next one is remembered beside the earlier ones',
      orec?.publishedSig === sigOf({ ...MINE2, name: 'Mitt kort þriðja' })
      && JSON.stringify(orec?.publishedBefore) === JSON.stringify([sigOf(MINE), sigOf(MINE2)]), JSON.stringify(orec));
    await own.close();
  }

  section('an invalid design with two errors can be repaired in the designer');
  {
    const BAD = { name: 'Brotin', applies_to: ['relay'], root: { type: 'column', children: [
      { type: 'value', role: 'nope_role_a' }, { type: 'text', source: 'name' }, { type: 'value', role: 'nope_role_b' }] } };
    const p = await newPage('dist', CONFIG);
    await seed(p, [{ id: 'brotin', design: BAD, updated: T }]);
    await openDesigner(p);
    await open(p, 'mine', 'brotin');
    const line = () => p.evaluate(`${WR}.querySelector('.tile-status.warn')?.textContent.trim() ?? null`);
    if (SAFETY_SHOT) await p.shot(SAFETY_SHOT.replace('{v}', '-errors'));
    const l0 = await line();
    check('the line under the tile counts the errors, names the first part, and never says to undo',
      /^The design has 2 errors, so the card draws its error tile\. The first is in .+: remove it, or fix it in YAML\.$/.test(l0 ?? '') && !/undo/i.test(l0 ?? ''), l0);
    const pl = await text(p, PR, '.prev-fit');
    check('…Preview counts them too', pl === 'The design has 2 errors, so the card draws its error tile.', pl);
    await click(p, WR, '.outline [data-path="root.children.0"]');
    await click(p, SET, '.remove-part'); await p.evaluate(settle);
    let d = await design(p);
    check('Remove part on one bad part is taken: one error left', d.root.children.length === 2 && JSON.stringify(d).includes('nope_role_b') && !JSON.stringify(d).includes('nope_role_a'),
      JSON.stringify({ d: d.root, t: await toastOf(p) }));
    check('…the line now says one error', /^The design has an error, so the card draws its error tile/.test((await line()) ?? ''), await line());
    await click(p, WR, '.outline [data-path="root.children.1"]');
    await click(p, SET, '.remove-part'); await p.evaluate(settle);
    d = await design(p);
    check('…and the other: the design is valid', d.root.children.length === 1 && !(await line()), JSON.stringify({ d: d.root, l: await line() }));
    await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);
    await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);
    check('…two undos bring it back as it was opened', JSON.stringify(await design(p)) === JSON.stringify(BAD));
    // An edit that adds no error is taken on an invalid design: a new name.
    await setInput(p, R, '.name-input', 'Brotin endurnefnd', 'change'); await p.evaluate(settle);
    d = await design(p);
    check('a new name on the invalid design is taken, its parts as they were',
      d.name === 'Brotin endurnefnd' && JSON.stringify(d.root) === JSON.stringify(BAD.root), JSON.stringify({ n: d.name, t: await toastOf(p) }));
    await click(p, R, 'header .save'); await sleep(400); await p.evaluate(settle);
    check('…and Save stores it under that name',
      (await stored(p)).find(x => x.id === 'brotin')?.design?.name === 'Brotin endurnefnd', JSON.stringify(await stored(p)));
    await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);
    check('…one undo puts the old name back', JSON.stringify(await design(p)) === JSON.stringify(BAD));
    await click(p, R, 'header .publish'); await sleep(300); await p.evaluate(settle);
    check('…an invalid design is still not published', !(await edCfg(p)).designs?.brotin && /^Not published/.test((await toastOf(p)) ?? ''), await toastOf(p));
    check('…no page error', p.errors.length === 0, JSON.stringify(p.errors));
    await p.close();
  }

  section('Ctrl+Z during a drag ends the drag with no edit');
  {
    const p = await newPage('dist', CONFIG);
    await seed(p, [{ id: 'drag', design: RELAY('Drag', [{ type: 'value', role: 'power' }]), updated: T }]);
    await openDesigner(p);
    await open(p, 'mine', 'drag');
    // One edit to undo: the switch removed, so the line is the name and the value.
    await click(p, WR, `.outline [data-path="${L}.children.1"]`);
    await click(p, SET, '.remove-part'); await p.evaluate(settle);
    const before = JSON.stringify(await design(p));
    // Remove part selects the line, and a press inside the selected part drags it: select the value.
    await click(p, WR, `.outline [data-path="${L}.children.1"]`);
    // Drag the value (the line's second part) before the name; mid-drag, Undo brings the
    // switch back, so the second part is now the switch.
    const vl = (await rectsOf(p, `${L}.children.1`))[0], nm = (await rectsOf(p, `${L}.children.0`))[0];
    await p.drag({ x: vl.x + vl.w / 2, y: vl.y + vl.h / 2 }, { x: nm.x + 3, y: nm.y + nm.h / 2 }, { beforeRelease: async () => {
      await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);
    } });
    await p.evaluate(settle);
    const after = await design(p);
    check('an undo mid-drag: the release moves nothing (the undo stands, no part moved by its old path)',
      JSON.stringify(lineKinds(after)) === '["text:name","toggle:state","value:power"]', JSON.stringify(lineKinds(after)));
    await p.key('y', 'KeyY', 89, 2); await p.evaluate(settle);
    check('…and one redo is the design before the drag', JSON.stringify(await design(p)) === before);
    await p.close();
  }

  section('Use on: ticking a device found by search keeps focus on that box');
  {
    const R1 = RELAY('Merkt');
    const p = await newPage('dist', { ...CONFIG, designs: { merkt: R1 } });
    await seed(p, [{ id: 'merkt', design: R1, updated: T, publishedAs: 'merkt', publishedSig: sigOf(R1) }]);
    await openDesigner(p);
    await open(p, 'mine', 'merkt');
    await click(p, R, '.useon-btn');
    await setInput(p, R, '.device-search', 'relay');
    const keys = await p.evaluate(`[...${R}.querySelectorAll('.useon label.check[data-key]')].map(l => l.dataset.key)`);
    const devKeys = keys.filter(k => /pm2|una|loose|pm1/.test(k));
    const target = devKeys[1];
    await p.evaluate(`${R}.querySelector('.useon label[data-key="${target}"] input').focus()`);
    await p.key(' ', 'Space', 32); await p.evaluate(settle);
    const f = await p.evaluate(`(() => { const a = ${DEEP}; return { key: a?.closest('label')?.dataset.key ?? null, checked: a?.checked ?? null }; })()`);
    check('Space on the second match ticks it, and focus stays on its box (now first)', f.key === target && f.checked === true, JSON.stringify({ target, f, keys }));
    await p.key(' ', 'Space', 32); await p.evaluate(settle);
    const g = await p.evaluate(`(() => { const a = ${DEEP}; return { key: a?.closest('label')?.dataset.key ?? null, checked: a?.checked ?? null }; })()`);
    check('…Space again unticks that same device', g.key === target && g.checked === false, JSON.stringify(g));
    await p.close();
  }

  section('← Designs while a Publish runs waits for it, and the list is left alone');
  {
    const R2 = RELAY('Bíða');
    const p = await newPage('dist', CONFIG);
    await seed(p, [{ id: 'bida', design: R2, updated: T }]);
    await openDesigner(p);
    await open(p, 'mine', 'bida');
    await p.evaluate('window.__hold = true; 1');
    await p.evaluate(`${R}.querySelector('header .publish').click()`); await sleep(150);
    await p.evaluate(`${R}.querySelector('.back').click()`); await sleep(150); await p.evaluate(settle);
    const mid = await p.evaluate(`({ edit: !!${R}.querySelector('main.edit'), prompt: !!${R}.querySelector('.prompt') })`);
    check('pressed while the save is held: still editing, no leave prompt', mid.edit && !mid.prompt, JSON.stringify(mid));
    await p.evaluate('window.__hold = false; for (const f of window.__held.splice(0)) f(); 1'); await sleep(500); await p.evaluate(settle);
    const end = await p.evaluate(`({ list: !!${R}.querySelector('.new-design'), useon: !!${R}.querySelector('#dz-useon'), focus: ${DEEP}?.className ?? null })`);
    check('…once it finishes: published, then back on the list, Use on not opened and focus not sent after it',
      end.list && !end.useon && /new-design/.test(end.focus ?? '') && !!(await edCfg(p)).designs?.bida, JSON.stringify(end));
    await p.close();
  }

  section('a designer that failed to load is tried again on the next press');
  {
    const p = await newPage('flaky');
    const s1 = await openDesigner(p);
    check('the first press fails and says so', !s1.overlay && /could not be loaded/.test(s1.msg), JSON.stringify(s1));
    const s2 = await openDesigner(p);
    check('…the second press loads it', s2.overlay, JSON.stringify(s2));
    const left = await p.evaluate(`window.__ed.shadowRoot.querySelector('.dsn-tiles [role="alert"]')?.textContent.trim() ?? ''`);
    check('…and the message of the first press is gone', left === '', left);
    await p.close();
  }

  section('the leave prompt while its Save runs, and an editor gone before the designer loaded');
  {
    const sf = await newPage('dist');
    const named = (n) => sf.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).filter(d => d.design.name === ${JSON.stringify(n)}).map(d => d.id)`);
    const release = () => sf.evaluate('(() => { window.__hold = false; const n = window.__held.length; window.__held.splice(0).forEach(f => f()); return n; })()');
    await openDesigner(sf);
    await click(sf, R, '.new-design');
    await setInput(sf, R, '#dz-new-name', 'Beðið');
    await click(sf, R, '.pill[data-kind="relay"]');
    await click(sf, R, '.create');
    await sleep(300); await sf.evaluate(settle);
    await click(sf, R, '.close');
    await sf.evaluate('(() => { window.__hold = true; return 1; })()');
    await sf.evaluate(`(() => { ${R}.querySelector('.prompt .save').click(); return 1; })()`);
    await sleep(200); await sf.evaluate(settle);
    await sf.key('Escape', 'Escape', 27); await sleep(150); await sf.evaluate(settle);
    const esc = await sf.evaluate(`({ prompt: !!${R}.querySelector('.prompt'), open: !!${D}, inert: !!${R}.querySelector('.frame > .frame[inert]') })`);
    check('Escape while the prompt\'s Save runs: the prompt stays, the designer behind it still inert', esc.prompt && esc.open && esc.inert, JSON.stringify(esc));
    await release();
    await sleep(400); await sf.evaluate(settle);
    check('…once the save ends, the design is stored once and the designer closes as asked',
      (await named('Beðið')).length === 1 && !(await sf.evaluate(`!!${D}`)), JSON.stringify(await named('Beðið')));
    check('no uncaught exception on the page', sf.errors.length === 0, JSON.stringify(sf.errors));
    await sf.close();
    // Design tiles pressed, then the editor taken off the page before the designer arrived.
    const gone = await newPage('held');
    await gone.evaluate(`(() => { window.__ed.shadowRoot.querySelector('.dsn-tiles button').click(); return 1; })()`);
    await sleep(300);
    await gone.evaluate('(window.__ed.remove(), 1)');
    releaseHeld();
    await sleep(1500);
    check('a designer load that ends after the editor left the page opens no designer', (await gone.evaluate(`document.querySelectorAll('hdd-designer').length`)) === 0);
    await gone.close();
  }

  section('saved setups and palettes in this browser: a bad entry is skipped, never the menu');
  {
    const p = await newPage('dist', CONFIG);
    const good = { saved: T, config: { ...CONFIG, title: 'Vistað' } };
    await p.evaluate(`(async () => { localStorage.setItem('shelly-dashboard:cardSnapshots', ${JSON.stringify(JSON.stringify({ tomt: null, engin: { saved: 1 }, gott: good }))});
      localStorage.setItem('shelly-dashboard:palettes', ${JSON.stringify(JSON.stringify({ tomt: null, gott: { card_bg: '#111111' } }))});
      const ed = window.__ed; ed._loadSnapshots(); ed._loadPalettes(); ed._snapMenu = 'load'; ed.requestUpdate(); await ed.updateComplete;
      await new Promise(r => setTimeout(r, 200)); return 1; })()`);
    const menu = await p.evaluate(`[...window.__ed.shadowRoot.querySelectorAll('.snap-menu .snap-name')].map(n => n.textContent.trim())`);
    check('the Load menu draws, listing the good setup only', JSON.stringify(menu) === '["gott"]' && p.errors.length === 0, JSON.stringify({ menu, errors: p.errors }));
    check('…the palettes kept are the good one only', JSON.stringify(await p.evaluate('Object.keys(window.__ed._palettes)')) === '["gott"]');
    await p.close();
  }
}

// ── panels: one screen for the panel card on a wall display ────────────────

const PANEL_KEY = 'ha_device_dashboard_panels';
/** This browser's designs and panels from earlier sections (the same origin
 *  keeps its localStorage across pages) taken away, so the lists are the ones
 *  each check sets up. */
const forgetStored = (pg) => pg.evaluate(`(() => { localStorage.removeItem('ha_device_dashboard_designs'); localStorage.removeItem(${JSON.stringify(PANEL_KEY)}); return 1; })()`);
/** A panel as YAML gives it: blanks and a page, which the designer must keep byte for byte. */
const PANEL_YAML = { name: 'Eldhús veggur', panel: true, screen: { width: 464, height: 404 },
  blanks: { title: { kind: 'text', label: 'Room name' }, lights: { kind: 'light', list: true, label: 'Lights' } },
  pages: { vifta: { title: 'Vifta', root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: { x: 1, y: 1, w: 4, h: 4 } }] } } },
  root: { type: 'canvas', children: [
    { type: 'text', blank: 'title', at: { x: 1, y: 1, w: 12, h: 1 } },
    { type: 'each', of: 'lights', columns: 2, children: [{ type: 'button', blank: 'item', dim: true }], at: { x: 1, y: 2, w: 12, h: 6 } },
    { type: 'button', entity: 'light.stofa_loftljos_light_0', more: 'vifta', at: { x: 1, y: 8, w: 4, h: 3 } }] } };
const PANEL_STORE = { version: 1, designs: [
  { id: 'eldhus_veggur', name: 'Eldhús veggur', kind: 'panel', design: PANEL_YAML, updated: T, uses: [{ dashboard: 'veggur-eldhus', view: 0 }] }] };

async function panels() {
  section('panels: one screen for the panel card');
  const stored = (pg, key = PANEL_KEY) => pg.evaluate(`JSON.stringify(window.__userData[${JSON.stringify(key)}] ?? null)`);
  const errorsChip = (pg) => pg.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`);

  // ── New design: Panel by keyboard, its screens, Custom's sides, both starts ──
  const p = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(p);
  await p.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = ${JSON.stringify(FREE_STORE)}; return 1; })()`);
  const designsBefore = await stored(p, 'ha_device_dashboard_designs');
  await openDesigner(p);
  await click(p, R, '.new-design');
  await setInput(p, R, '#dz-new-name', 'Stofa veggur');
  await p.evaluate(`${R}.querySelector('#dz-new-name').focus()`);
  await p.key('Tab', 'Tab', 9);
  await p.key('ArrowDown', 'ArrowDown', 40); await p.key('ArrowDown', 'ArrowDown', 40); await p.evaluate(settle);
  const np = await p.evaluate(`(() => { const r = ${R}; const pn = r.querySelector('input[name="dz-for"][value="panel"]');
    return { checked: pn?.checked, focus: (${DEEP})?.value ?? null, label: pn?.closest('label')?.textContent.trim(), line: r.querySelector('#dz-panel-line')?.textContent.trim(),
      kinds: r.querySelectorAll('.pill').length, screens: [...r.querySelectorAll('input[name="dz-panel-screen"]')].map(i => i.value + ':' + i.checked),
      starts: [...r.querySelectorAll('input[name="dz-panel-start"]')].map(i => i.value + ':' + i.checked), why: r.querySelector('#dz-screen-why')?.textContent.trim(),
      create: r.querySelector('.create').disabled }; })()`);
  check('New design: a third kind, Panel, picked by Tab and two arrows; no kinds asked, its screens and starts, Create enabled',
    np.checked && np.focus === 'panel' && np.label === 'Panel' && np.line === 'One screen for a wall display, drawn by the panel card.' && np.kinds === 0
    && np.screens.join() === 'wall:true,wall_header:false,custom:false' && np.starts.join() === 'room:true,blank:false' && np.why === '464 × 404 px, 10 rows.' && !np.create, JSON.stringify(np));
  const kinds = await p.evaluate(`(() => { const r = ${R}; return [...r.querySelectorAll('input[name="dz-for"]')].map(i => {
    const l = i.closest('label').getBoundingClientRect(); const n = r.getElementById ? r.getElementById(i.getAttribute('aria-describedby')) : r.querySelector('#' + i.getAttribute('aria-describedby'));
    const b = n?.getBoundingClientRect();
    return [i.value, n?.textContent.trim() ?? null, b ? Math.round(b.top - l.bottom) : null, b ? Math.round(b.left - l.left) : null]; }); })()`);
  check('…each kind\'s line is tied to its radio (aria-describedby) and drawn just under it',
    JSON.stringify(kinds.map(k => [k[0], k[1]])) === JSON.stringify([['device', 'A tile for each device of the kinds you pick.'],
      ['free', 'A tile of its own, tied to no device. It shows in Special tiles.'], ['panel', 'One screen for a wall display, drawn by the panel card.']])
    && kinds.every(k => k[2] >= 0 && k[2] <= 8 && k[3] >= 0 && k[3] <= 30), JSON.stringify(kinds));
  if (PANEL_SHOT) { await p.mouse.move(2, 790, false); await sleep(200); await p.shot(PANEL_SHOT.replace('{v}', '-new')); }
  if (PANEL_SHOT) {
    // The same choice as the earlier picture: Free tile, named as it was.
    await setInput(p, R, '#dz-new-name', 'Stofa yfirlit');
    await click(p, R, 'input[name="dz-for"][value="free"]'); await p.evaluate(settle);
    await p.mouse.move(2, 790, false); await sleep(200); await p.shot(PANEL_SHOT.replace('{v}', '-new-free'));
    await setInput(p, R, '#dz-new-name', 'Stofa veggur');
    await click(p, R, 'input[name="dz-for"][value="panel"]'); await p.evaluate(settle);
    await p.evaluate(`${R}.querySelector('input[name="dz-for"][value="panel"]').focus()`);
  }
  // Custom: two sides, clamped and said, words refused with the reason, by keyboard.
  await p.key('Tab', 'Tab', 9); await p.key('ArrowDown', 'ArrowDown', 40); await p.key('ArrowDown', 'ArrowDown', 40); await p.evaluate(settle);
  const sides = await p.evaluate(`(() => { const r = ${R}; return { w: r.querySelector('#dz-panel-w')?.value, h: r.querySelector('#dz-panel-h')?.value, checked: r.querySelector('input[name="dz-panel-screen"][value="custom"]').checked }; })()`);
  check('…arrows to Custom show Width and Height, 800 × 480 to start', sides.checked && sides.w === '800' && sides.h === '480', JSON.stringify(sides));
  await setInput(p, R, '#dz-panel-w', '9000', 'change');
  let why = await text(p, R, '#dz-screen-why');
  check('…a width over 4000 is set to 4000 and said', (await p.evaluate(`${R}.querySelector('#dz-panel-w').value`)) === '4000' && why === 'Set to 4000: a side is 200 to 4000 px.', why);
  await setInput(p, R, '#dz-panel-h', 'hár', 'change');
  why = await text(p, R, '#dz-screen-why');
  check('…a height that is not a number is refused with the reason, the field set back', (await p.evaluate(`${R}.querySelector('#dz-panel-h').value`)) === '480' && why === 'Type a whole number of pixels, 200 to 4000.', why);
  await setInput(p, R, '#dz-panel-w', '800', 'change');
  // Back to the Wall Display, Blank, Enter creates.
  await click(p, R, 'input[name="dz-panel-screen"][value="wall"]');
  await click(p, R, 'input[name="dz-panel-start"][value="blank"]');
  await p.evaluate(`${R}.querySelector('input[name="dz-panel-start"][value="blank"]').focus()`);
  await p.key('Enter', 'Enter', 13); await sleep(300); await p.evaluate(settle);
  const blank = await design(p);
  check('Blank start: an empty panel on the Wall Display, opened unsaved under its own id',
    JSON.stringify(blank) === JSON.stringify({ name: 'Stofa veggur', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [] } })
    && (await text(p, R, 'header .id')) === 'stofa_veggur' && !(await errorsChip(p)), JSON.stringify(blank));
  await click(p, R, 'header .save');
  const sv = JSON.parse(await stored(p));
  check('Save puts it in the panels\' own store, as a panel entry', sv?.version === 1 && sv.designs.length === 1 && sv.designs[0].id === 'stofa_veggur'
    && sv.designs[0].kind === 'panel' && sv.designs[0].name === 'Stofa veggur' && JSON.stringify(sv.designs[0].design) === JSON.stringify(blank), JSON.stringify(sv));
  check('…and the designs\' store is byte for byte as it was', (await stored(p, 'ha_device_dashboard_designs')) === designsBefore, await stored(p, 'ha_device_dashboard_designs'));
  await click(p, R, '.back'); await p.evaluate(settle);
  const list = await p.evaluate(`(() => { const r = ${R}; const rows = [...r.querySelectorAll('.panels .row')];
    return { heading: r.querySelector('#dz-h-panels')?.textContent.trim(), rows: rows.map(x => [x.dataset.id, x.querySelector('.nm')?.textContent.trim(), x.querySelector('.chip.panel')?.textContent.trim(),
      x.querySelector('.kinds')?.textContent.trim(), [...x.querySelectorAll('.acts button')].map(b => b.textContent.trim()).join('/')]),
      mine: [...r.querySelectorAll('.mine .row')].map(x => x.dataset.id), dash: [...r.querySelectorAll('.dash .row')].map(x => x.dataset.id) }; })()`);
  check('the list: My panels with the panel, chip Panel, its screen, Open / Duplicate / Delete; My designs as before and no dashboard row for it',
    list.heading === 'My panels' && JSON.stringify(list.rows) === JSON.stringify([['stofa_veggur', 'Stofa veggur', 'Panel', '464 × 404 px, 10 rows', 'Open/Duplicate/Delete']])
    && list.mine.sort().join() === 'veggspjald,yfirlit' && !list.dash.includes('stofa_veggur'), JSON.stringify(list));
  // Room start on the screen with Home Assistant's header, in Stofa.
  await click(p, R, '.new-design');
  await setInput(p, R, '#dz-new-name', 'Stofa');
  await click(p, R, 'input[name="dz-for"][value="panel"]');
  await click(p, R, 'input[name="dz-panel-screen"][value="wall_header"]');
  const rooms = await p.evaluate(`[...${R}.querySelectorAll('#dz-panel-room option')].map(o => o.value + ':' + o.textContent.trim() + (o.selected ? '*' : ''))`);
  check('…the Room start asks which room: No room first and picked, then Home Assistant\'s rooms by name',
    JSON.stringify(rooms) === JSON.stringify([':No room*', 'bad:Baðherbergi', 'bilskur:Bílskúr', 'eldhus:Eldhús', 'geymsla:Geymsla', 'herbergi:Herbergi', 'stofa:Stofa', 'uti:Úti']), JSON.stringify(rooms));
  await setInput(p, R, '#dz-panel-room', 'stofa', 'change');
  await click(p, R, '.create'); await sleep(300); await p.evaluate(settle);
  const room = await design(p);
  check('Room start in Stofa: a valid panel on 464 × 348 with blanks — the title, temperature, humidity, power, lights and heating — laid out as before',
    room.panel === true && room.screen.height === 348 && !(await errorsChip(p))
    && JSON.stringify(Object.keys(room.blanks ?? {})) === JSON.stringify(['title', 'temperature', 'humidity', 'power', 'lights', 'heating'])
    && JSON.stringify(room.root.children.map(c => c.type + ':' + (c.blank ?? c.sum ?? c.of))) === JSON.stringify(['text:title', 'value:temperature', 'value:humidity', 'value:power', 'each:lights', 'each:heating']), JSON.stringify(room));
  await click(p, R, 'header .save');
  const roomUse = JSON.parse(await stored(p)).designs.find(d => d.id === 'stofa')?.uses;
  check('…and a first use named Stofa, filled from the room: its name and its three lights; no temperature or humidity, which Stofa has none of, and no power, which none of those lights\' devices reads',
    JSON.stringify(roomUse) === JSON.stringify([{ name: 'Stofa', fill: { title: 'Stofa',
      lights: ['light.gangur_pera', 'light.stofa_lampi', 'light.stofa_loftljos_light_0'] } }]), JSON.stringify(roomUse));
  await click(p, R, '.back'); await p.evaluate(settle);
  // Duplicate and Delete.
  await click(p, R, '.panels .row[data-id="stofa"] .duplicate');
  let ids = JSON.parse(await stored(p)).designs.map(d => d.id + ':' + d.name);
  check('Duplicate stores a copy under a fresh id, "(copy)" after the name', ids.includes('stofa_copy:Stofa (copy)') && ids.length === 3, JSON.stringify(ids));
  await click(p, R, '.panels .row[data-id="stofa_copy"] .delete');
  check('…Delete asks, saying a display keeps its pasted card', /A display that has its card config pasted keeps showing it/.test(await text(p, R, '.prompt') ?? ''), await text(p, R, '.prompt'));
  await click(p, R, '.prompt .confirm');
  ids = JSON.parse(await stored(p)).designs.map(d => d.id);
  check('…and removes it from the panels\' store alone', ids.join() === 'stofa_veggur,stofa' && (await stored(p, 'ha_device_dashboard_designs')) === designsBefore, JSON.stringify(ids));
  check('no service call was made', (await actuations(p)).length === 0, JSON.stringify(await actuations(p)));
  await p.close();

  // ── a panel from YAML: its blanks, its pages and `uses` kept byte for byte ──
  const q = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(q);
  await q.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PANEL_STORE)}; return 1; })()`);
  await openDesigner(q);
  await click(q, R, '.panels .row[data-id="eldhus_veggur"] .open');
  check('a panel saved with blanks and a page opens as it was, no errors', JSON.stringify(await design(q)) === JSON.stringify(PANEL_YAML) && !(await errorsChip(q)), JSON.stringify(await design(q)));
  await click(q, R, 'header .save');
  const kept = JSON.parse(await stored(q)).designs[0];
  check('…saved untouched: the design, its blanks and pages, and uses, byte for byte',
    JSON.stringify(kept.design) === JSON.stringify(PANEL_YAML) && JSON.stringify(kept.uses) === JSON.stringify(PANEL_STORE.designs[0].uses) && kept.kind === 'panel', JSON.stringify({ ...kept, design: kept.design === undefined ? 'none' : JSON.stringify(kept.design) === JSON.stringify(PANEL_YAML) }));
  const strip = await q.evaluate(`[...${WR}.querySelectorAll('.page-strip button')].map(b => b.textContent.trim() + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''))`);
  check('…the workbench draws the main page, its page strip Main (pressed), Vifta and + Page, no "Edit it in YAML" line',
    JSON.stringify(strip) === JSON.stringify(['Main*', 'Vifta', '+ Page']) && !(await q.evaluate(`!!${WR}.querySelector('.panel-pages')`))
    && (await q.evaluate(`${WR}.querySelector('hdd-room-panel')?._page`)) === '', JSON.stringify(strip));
  // An edit on the main page keeps the blanks and the page as they were.
  await click(q, WR, '.outline [data-path="root.children.2"]');
  await q.evaluate(`${WR}.querySelector('.outline [data-path="root.children.2"]').focus()`);
  await q.key('ArrowRight', 'ArrowRight', 39); await q.evaluate(settle);
  const edited = await design(q);
  check('…after an edit on the main page the blanks and the page are byte for byte as YAML gave them',
    JSON.stringify(edited.root.children[2].at) === '{"x":2,"y":8,"w":4,"h":3}'
    && JSON.stringify(edited.blanks) === JSON.stringify(PANEL_YAML.blanks) && JSON.stringify(edited.pages) === JSON.stringify(PANEL_YAML.pages), JSON.stringify({ at: edited.root.children[2].at, blanks: edited.blanks, pages: edited.pages }));
  await click(q, R, 'header .save');
  const kept2 = JSON.parse(await stored(q)).designs[0];
  check('…and so they are saved', JSON.stringify(kept2.design.blanks) === JSON.stringify(PANEL_YAML.blanks) && JSON.stringify(kept2.design.pages) === JSON.stringify(PANEL_YAML.pages));
  await q.close();

  await panelBench();
  await panelSafety();
}

/** What a phone's panel workbench measures: the panel frame, the sticky
 *  block, the scale line, the tabs, and every element (through every shadow
 *  root of the page) whose right edge is past the screen's own width (not
 *  innerWidth, which grows with what is too wide), named at the innermost
 *  such element by tag, class and right edge. The edit bar's second line (`.more`) scrolls sideways
 *  by design, so what it hides is not counted; a workbench that scrolls
 *  sideways is. */
const PHONE_PANEL_FIT = (width) => `(() => { const w = ${WR}; const W = ${width}; const f = w.querySelector('.panel-frame')?.getBoundingClientRect(); const s = w.querySelector('.stage');
  const wide = [], hidden = [];
  const inMore = (e) => { for (let a = e.parentElement; a; a = a.parentElement) if (a.classList.contains('more')) return true; return false; };
  const walk = (root) => { for (const e of root.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    const name = [e.tagName.toLowerCase(), String(e.className?.baseVal ?? e.className ?? '').trim(), Math.round(r.right)];
    // Named at the innermost element past the edge: none of its children (light or shadow) is.
    const past = (x) => x.getBoundingClientRect().right > W + 1;
    if (r.width > 0 && past(e) && ![...e.children, ...(e.shadowRoot?.children ?? [])].some(past)) (inMore(e) ? hidden : wide).push(name);
    if (e.shadowRoot) walk(e.shadowRoot); } };
  walk(document);
  return { f: f ? [f.x, f.y, f.width, f.height] : null, sticky: s ? getComputedStyle(s).position : null, scale: w.querySelector('.panel-scale')?.textContent.trim(),
    wide: wide.filter((_, i) => i < 8), more: hidden.filter((_, i) => i < 4), iw: innerWidth, sw: document.documentElement.scrollWidth, tabs: !!w.querySelector('[role="tablist"]') }; })()`;
/** The card's editor, behind the designer on the test page, hidden: it is not
 *  the designer, and with the saved looks earlier sections leave in this
 *  browser its toolbar is wider than a phone, which widens the page (and so the
 *  designer's dialog) by a few pixels. Hidden, not removed: the designer
 *  closes when the editor leaves the page. */
const HIDE_EDITOR = `(window.__ed.style.display = 'none', 1)`;
/** Wider text than this machine draws: a font with wide letters and extra
 *  spacing, put into the page and every shadow root of the designer. */
const WIDE_FONT = `(() => { const css = '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; letter-spacing: .04em !important; }';
  const add = (root) => { const st = document.createElement('style'); st.textContent = css; (root === document ? document.head : root).appendChild(st);
    for (const e of (root === document ? document : root).querySelectorAll('*')) if (e.shadowRoot) add(e.shadowRoot); };
  add(document); return 1; })()`;

/** The workbench and Preview on a panel: the panel card at the screen's pixels,
 *  scaled to fit, its parts, the bottom edge, the settings and Live controls. */
async function panelBench() {
  section('panels: the workbench draws the panel card at its screen\'s pixels');
  const PCD = `${WR}.querySelector('hdd-room-panel')`;
  const prects = (pg, path) => pg.evaluate(`(${PCD}?.designRects() ?? []).filter(r => r.path === ${JSON.stringify(path)}).map(r => ({ x: r.rect.x, y: r.rect.y, w: r.rect.width, h: r.rect.height }))`);
  const grid = async (pg) => { const r = (await prects(pg, 'root'))[0]; return r ? { ...r, cw: r.w / 12, ch: r.h / 10 } : null; };
  const cellXY = (g, x, y) => ({ x: g.x + (x - 0.5) * g.cw, y: g.y + (y - 0.5) * g.ch });
  const refusal = (pg) => text(pg, WR, '.refusal');
  const kid = (d, i) => d.root.children[i];
  const undoSteps = (pg) => pg.evaluate(`(() => { const h = ${D}._history; let n = 0; while (h.canUndo()) { h.undo(); n++; } for (let i = 0; i < n; i++) h.redo(); return n; })()`);
  const w = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(w);
  await openDesigner(w);
  await click(w, R, '.new-design');
  await setInput(w, R, '#dz-new-name', 'Gangur veggur');
  await click(w, R, 'input[name="dz-for"][value="panel"]');
  await click(w, R, 'input[name="dz-panel-start"][value="blank"]');
  await click(w, R, '.create'); await sleep(300); await w.evaluate(settle);
  const wb0 = await w.evaluate(`(() => { const w = ${WR}; const c = ${PCD}; const f = w.querySelector('.panel-frame'); const fr = f?.getBoundingClientRect();
    const mid = w.querySelector('.stage').getBoundingClientRect();
    return { card: !!c, inert: c?.inert, dash: !!w.querySelector('ha-device-dashboard'), cfg: c ? JSON.stringify(c._config) : null, height: c?.getBoundingClientRect().height,
      scale: w.querySelector('.panel-scale')?.textContent.trim(), bench: w.querySelector('.panel-bench')?.textContent.replace(/\\s+/g, ' ').trim(), full: !!w.querySelector('#dz-panel-full'),
      frame: fr ? [fr.width, fr.height, fr.right <= mid.right + 1] : null, picker: !!w.querySelector('#dz-device'), layout: !!w.querySelector('#dz-layout'),
      bar: [...${R}.querySelectorAll('header button')].map(b => b.className), parts: [...w.querySelectorAll('.palette .part')].map(b => b.dataset.part) }; })()`);
  const s0 = Number(/^(\d+) %$/.exec(wb0.scale ?? '')?.[1]);
  check('a panel card, inert, given the design and an empty fill at the screen\'s height; no tile card',
    wb0.card && wb0.inert === true && !wb0.dash && wb0.cfg === JSON.stringify({ type: 'custom:hdd-room-panel', design: await design(w), fill: {}, height: 404 }), JSON.stringify(wb0));
  check('…scaled to fit the middle column and the scale said ("464 × 404 px, 10 rows · shown at N %"), with a 100 % switch',
    s0 > 30 && s0 < 100 && wb0.bench === `464 × 404 px, 10 rows · shown at ${s0} %` && wb0.full && !!wb0.frame && Math.abs(wb0.frame[0] - 464 * s0 / 100) <= 2
    && Math.abs(wb0.frame[1] - 404 * s0 / 100) <= 2 && wb0.frame[2], JSON.stringify(wb0));
  check('no device picker, no Show layout; the bar has no Publish, Use on or Show on dashboard',
    !wb0.picker && !wb0.layout && !wb0.bar.some(c => /publish|useon|special|update/.test(c)), JSON.stringify(wb0.bar));
  check('Parts: Row, Column, Grid, Text, Label, Value, Bar, Button, Switch, both sliders and Stepper; no Space, Per channel or House info',
    ['row', 'column', 'grid', 'text', 'badge', 'value', 'bar', 'button', 'switch', 'slider-brightness', 'slider-warm', 'stepper'].every(x => wb0.parts.includes(x))
    && !wb0.parts.some(x => /^(space|each|info:)/.test(x)), JSON.stringify(wb0.parts));
  await click(w, WR, '#dz-panel-full');
  const full = await w.evaluate(`(() => { const w = ${WR}; const f = w.querySelector('.panel-frame').getBoundingClientRect(); const t = w.querySelector('.tile-wrap.panel');
    return { scale: w.querySelector('.panel-scale')?.textContent.trim(), f: [f.width, f.height], scrolls: t.scrollWidth > t.clientWidth, over: getComputedStyle(t).overflowX }; })()`);
  check('100 % on: the panel at 464 × 404, scrolling sideways', full.scale === '100 %' && Math.abs(full.f[0] - 464) <= 1 && Math.abs(full.f[1] - 404) <= 1 && full.scrolls && full.over === 'auto', JSON.stringify(full));
  await click(w, WR, '#dz-panel-full');

  section('panels: parts on the canvas, its rows ending at the bottom of the screen');
  let g = await grid(w);
  check('the canvas: 12 columns over 10 rows, cells not square', !!g && Math.abs(g.ch - g.cw) > 1, JSON.stringify(g));
  const dots = await w.evaluate(`(() => { const c = ${WR}.querySelector('.cells'); if (!c) return null; const b = c.getBoundingClientRect(); const s = getComputedStyle(c);
    return { x: b.x, y: b.y, w: b.width, h: b.height, cw: parseFloat(s.getPropertyValue('--cell-w')), ch: parseFloat(s.getPropertyValue('--cell-h')) }; })()`);
  check('…the cell dots follow the real cells, over the whole screen', !!dots && Math.abs(dots.cw - g.cw) <= 0.5 && Math.abs(dots.ch - g.ch) <= 0.5
    && Math.abs(dots.x - g.x) <= 1 && Math.abs(dots.y - g.y) <= 1 && Math.abs(dots.h - g.h) <= 1, JSON.stringify({ dots, g }));
  await w.clickAt(await centre(w, `${WR}.querySelector('[data-part="button"]')`)); await w.evaluate(settle);
  let d = await design(w);
  check('Button tapped in: 4 × 4 at column 1, row 1, reading the first light that dims, dimming on hold',
    JSON.stringify(kid(d, 0)) === JSON.stringify({ type: 'button', entity: 'light.gangur_pera', dim: true, at: { x: 1, y: 1, w: 4, h: 4 } })
    || (kid(d, 0)?.type === 'button' && JSON.stringify(kid(d, 0).at) === '{"x":1,"y":1,"w":4,"h":4}'), JSON.stringify(kid(d, 0)));
  const btnRect = (await prects(w, 'root.children.0'))[0];
  check('…drawn by the panel card inside its 4 × 4 cells, nearly filling them', !!btnRect && btnRect.x >= g.x - 1 && btnRect.y >= g.y - 1
    && btnRect.x + btnRect.w <= g.x + 4 * g.cw + 1 && btnRect.y + btnRect.h <= g.y + 4 * g.ch + 1 && btnRect.w >= 3.6 * g.cw && btnRect.h >= 3.6 * g.ch, JSON.stringify({ btnRect, g }));
  g = await grid(w);
  await w.drag(await centre(w, `${WR}.querySelector('[data-part="value"]')`), cellXY(g, 7, 2), { steps: 10 }); await w.evaluate(settle);
  d = await design(w);
  check('Value dragged onto the cells: 4 × 2 on row 2', kid(d, 1)?.type === 'value' && kid(d, 1).at.y === 2 && kid(d, 1).at.w === 4 && kid(d, 1).at.h === 2, JSON.stringify(kid(d, 1)));
  const keepA = JSON.stringify(d);
  let smid = null;
  await w.drag(await centre(w, `${WR}.querySelector('[data-part="stepper"]')`), cellXY(g, 6, 10), { steps: 10, beforeRelease: async () => {
    await w.evaluate(settle);
    smid = await w.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); return m ? { refused: m.classList.contains('refused') } : null; })()`);
  } });
  await w.evaluate(settle);
  d = await design(w);
  check('Stepper (12 × 3) let go on the last row: it takes the place that holds that row and ends on it, rows 8 to 10, the marker amber',
    !!smid && !smid.refused && kid(d, 2)?.type === 'stepper' && JSON.stringify(kid(d, 2).at) === '{"x":1,"y":8,"w":12,"h":3}' && JSON.stringify(d) !== keepA, JSON.stringify({ smid, n: kid(d, 2) }));
  const keepS = JSON.stringify(d);
  let smid2 = null;
  await w.drag(await centre(w, `${WR}.querySelector('[data-part="stepper"]')`), cellXY(g, 6, 8), { steps: 10, beforeRelease: async () => {
    await w.evaluate(settle);
    smid2 = await w.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); return m ? { refused: m.classList.contains('refused') } : null; })()`);
  } });
  await w.evaluate(settle);
  check('…a second one let go over it: nothing fits there, red, "Another part is there.", no edit',
    !!smid2?.refused && JSON.stringify(await design(w)) === keepS && (await refusal(w)) === 'Another part is there.', JSON.stringify({ smid2, why: await refusal(w) }));
  // A slider, tapped in on the first free rows, set, and removed again.
  await w.clickAt(await centre(w, `${WR}.querySelector('[data-part="slider-warm"]')`)); await w.evaluate(settle);
  const slider = () => design(w).then(x => kid(x, 3));
  const sets = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-of option')].map(o => o.value)`);
  const sreads = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-entity option')].map(o => o.value)`);
  check('Warm–cool slider tapped in: fitted 8 × 2 at column 5, row 4 (the free corner on row 1 is 4 wide, under the 6 a slider is fitted at); Reads only the light with a warm–cool scale, Sets offering brightness and colour temperature',
    (await slider())?.of === 'color_temp' && JSON.stringify((await slider()).at) === '{"x":5,"y":4,"w":8,"h":2}' && sets.includes('brightness') && sets.includes('color_temp')
    && JSON.stringify(sreads) === JSON.stringify(['light.stofa_lampi']), JSON.stringify({ n: await slider(), sets, sreads }));
  await setInput(w, SET, '#dz-set-of', 'brightness', 'change');
  const breads = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-entity option')].map(o => o.value)`);
  check('…Sets Brightness: Reads the lights that dim, no fan', (await slider()).of === 'brightness'
    && ['light.gangur_pera', 'light.herbergi_dimmer_light_0', 'light.stofa_lampi', 'light.stofa_loftljos_light_0'].every(x => breads.includes(x)) && breads.every(r => r.startsWith('light.')), JSON.stringify({ n: await slider(), breads }));
  // A slider's Name: its caption on the panel card, the name and the value; empty clears the key.
  const capOf = () => w.evaluate(`${PCD}?.shadowRoot.querySelector('[data-p="root.children.3"]')?.parentElement.querySelector(':scope > .dz-cap')?.textContent ?? null`);
  const noCap = await capOf();
  await setInput(w, SET, '#dz-set-slider-name', 'Birta', 'change');
  const named = await slider(), withCap = await capOf();
  await setInput(w, SET, '#dz-set-slider-name', '  ', 'change');
  const cleared = await slider(), clearedCap = await capOf();
  check('…its Name field writes the name, drawn on the panel card as its caption with the value ("Birta N %"); emptied, the key goes and so does the caption',
    noCap === null && named.name === 'Birta' && /^Birta \d+ %$/.test(withCap ?? '') && !('name' in cleared) && clearedCap === null,
    JSON.stringify({ noCap, named, withCap, cleared, clearedCap }));
  await w.evaluate(`${WR}.querySelector('.outline [data-path="root.children.3"]').focus()`);
  await w.key('Delete', 'Delete', 46); await w.evaluate(settle);
  check('…removed by Delete', (await design(w)).root.children.length === 3);
  // Arrows on the selected part, and Shift+arrows, stop at the last row.
  await click(w, WR, '.outline [data-path="root.children.0"]');
  await w.evaluate(`${WR}.querySelector('.outline [data-path="root.children.0"]').focus()`);
  await w.key('ArrowDown', 'ArrowDown', 40); await w.evaluate(settle);
  check('ArrowDown moves the button down a row', JSON.stringify(kid(await design(w), 0).at) === '{"x":1,"y":2,"w":4,"h":4}', JSON.stringify(kid(await design(w), 0).at));
  await w.key('ArrowDown', 'ArrowDown', 40); await w.key('ArrowDown', 'ArrowDown', 40); await w.key('ArrowDown', 'ArrowDown', 40); await w.evaluate(settle);
  const keepB = JSON.stringify(await design(w));
  check('…until the stepper is under it: refused, the reason said', JSON.stringify(kid(await design(w), 0).at) === '{"x":1,"y":4,"w":4,"h":4}' && (await refusal(w)) === 'Another part is there.',
    JSON.stringify({ at: kid(await design(w), 0).at, why: await refusal(w) }));
  await w.key('ArrowUp', 'ArrowUp', 38); await w.key('ArrowUp', 'ArrowUp', 38); await w.key('ArrowUp', 'ArrowUp', 38); await w.evaluate(settle);
  // The stepper removed, the button may reach the bottom and no further.
  await click(w, WR, '.outline [data-path="root.children.2"]');
  await w.evaluate(`${WR}.querySelector('.outline [data-path="root.children.2"]').focus()`);
  await w.key('Delete', 'Delete', 46); await w.evaluate(settle);
  await click(w, WR, '.outline [data-path="root.children.0"]');
  await w.evaluate(`${WR}.querySelector('.outline [data-path="root.children.0"]').focus()`);
  for (let i = 0; i < 8; i++) await w.key('ArrowDown', 'ArrowDown', 40, 8);
  await w.evaluate(settle);
  d = await design(w);
  check('Shift+ArrowDown grows the button to the last row and is refused there with "That is past the bottom of the panel."',
    JSON.stringify(kid(d, 0).at) === '{"x":1,"y":1,"w":4,"h":10}' && (await refusal(w)) === 'That is past the bottom of the panel.', JSON.stringify({ at: kid(d, 0).at, why: await refusal(w), keepB: keepB.length }));
  // A corner dragged past the bottom stops at the last row.
  for (let i = 0; i < 6; i++) await w.key('ArrowUp', 'ArrowUp', 38, 8);
  await w.evaluate(settle);
  g = await grid(w);
  const se = await centre(w, `${WR}.querySelector('.handle[data-corner="se"]')`);
  if (se) await w.drag({ x: se.x, y: se.y }, { x: se.x, y: g.y + g.h + 3 * g.ch }, { steps: 10 });
  await w.evaluate(settle);
  check('a corner dragged below the screen stops at the last row', JSON.stringify(kid(await design(w), 0).at) === '{"x":1,"y":1,"w":4,"h":10}', JSON.stringify({ se, at: kid(await design(w), 0).at }));

  section('panels: a new part fits the free space — a bar tapped in beside a button under a full-width bar');
  {
    const fw = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
    await forgetStored(fw);
    await openDesigner(fw);
    await click(fw, R, '.new-design');
    await setInput(fw, R, '#dz-new-name', 'Bil veggur');
    await click(fw, R, 'input[name="dz-for"][value="panel"]');
    await click(fw, R, 'input[name="dz-panel-start"][value="blank"]');
    await click(fw, R, '.create'); await sleep(300); await fw.evaluate(settle);
    const tap = async (part) => { await fw.clickAt(await centre(fw, `${WR}.querySelector('[data-part="${part}"]')`)); await fw.evaluate(settle); };
    await tap('bar'); await tap('button');
    let fd = await design(fw);
    check('(a Bar tapped in takes row 1, 12 × 1; a Button under it, 4 × 4 at column 1, row 2)',
      JSON.stringify(kid(fd, 0)?.at) === '{"x":1,"y":1,"w":12,"h":1}' && JSON.stringify(kid(fd, 1)?.at) === '{"x":1,"y":2,"w":4,"h":4}', JSON.stringify(fd.root.children));
    await tap('bar');
    fd = await design(fw);
    const why = await refusal(fw);
    check('a second Bar tapped in: beside the button at column 5, row 2, 8 wide — not on row 6 — and said so',
      kid(fd, 2)?.type === 'bar' && JSON.stringify(kid(fd, 2).at) === '{"x":5,"y":2,"w":8,"h":1}' && / added at column 5, row 2, 8 wide\.$/.test(why ?? ''),
      JSON.stringify({ at: kid(fd, 2)?.at, why }));
    if (FIT_SHOT) {
      await sleep(300); await fw.evaluate(settle); await fw.mouse.move(2, 790, false);
      await fw.evaluate(`${D}._toast = undefined`); await sleep(150);
      await fw.shot(FIT_SHOT); console.log(`(fitted bar screenshot saved to ${FIT_SHOT})`);
    }
    await tap('value');
    fd = await design(fw);
    check('…a Value (4 × 2) tapped in after it fits whole under that bar: column 5, row 3', JSON.stringify(kid(fd, 3)?.at) === '{"x":5,"y":3,"w":4,"h":2}', JSON.stringify(kid(fd, 3)));
    check('no service call, and no uncaught exception', (await actuations(fw)).length === 0 && fw.errors.length === 0, JSON.stringify(fw.errors));
    await fw.close();
  }

  section('panels: each part\'s settings');
  const node = async (i) => kid(await design(w), i);
  await click(w, WR, '.outline [data-path="root.children.0"]');
  // A Name typed while the states are pushed keeps what is typed; Enter writes it once.
  const pn0 = JSON.stringify(await design(w));
  await typeDuringPushes(w, '#dz-set-name', 'Loft', 'ljós', 'Enter');
  const pTyped = await readTyped(w);
  check('panel: a Name typed while the states are pushed (six pushes) keeps every letter and focus, Settings draws nothing for them, and Enter writes "Loftljós" once',
    pTyped.mid === 'Loft' && pTyped.end === 'Loftljós' && pTyped.focused && pTyped.renders === 0 && pTyped.edits === 1 && (await node(0)).name === 'Loftljós',
    JSON.stringify([pTyped, await node(0)]));
  await click(w, R, '.undo');
  check('…one undo step takes it back', JSON.stringify(await design(w)) === pn0);
  await setInput(w, SET, '#dz-set-name', 'Loftljós', 'change');
  await setInput(w, SET, '#dz-set-btn-icon', 'lampi', 'change');
  const iw = await w.evaluate(`(() => { const s = ${SET}; const i = s.querySelector('#dz-set-btn-icon'); const why = s.querySelector('#dz-set-icon-why');
    return { invalid: i.getAttribute('aria-invalid'), why: why.hidden ? null : why.textContent.trim() }; })()`);
  check('Button: Name written; an icon that is not an icon name refused with the reason, nothing written',
    (await node(0)).name === 'Loftljós' && !('icon' in (await node(0))) && iw.invalid === 'true' && iw.why === 'An icon must be an icon name such as mdi:lamp.', JSON.stringify({ n: await node(0), iw }));
  await setInput(w, SET, '#dz-set-btn-icon', 'mdi:ceiling-light', 'change');
  await click(w, SET, '#dz-set-dim');
  await setInput(w, SET, '#dz-set-look', 'heat', 'change');
  check('…then mdi:ceiling-light, Dim on hold off, Look Heating: the button\'s JSON',
    JSON.stringify(await node(0)) === JSON.stringify({ type: 'button', entity: (await node(0)).entity, at: { x: 1, y: 1, w: 4, h: 10 }, name: 'Loftljós', icon: 'mdi:ceiling-light', look: 'heat' }), JSON.stringify(await node(0)));
  const reads = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-entity option')].map(o => o.value)`);
  check('…Reads lists what a button presses: lights, switches, fans, scenes, scripts, thermostats',
    reads.includes('fan.stofa_vifta') && reads.includes('scene.stofa_kvold') && reads.includes('script.stofa_vifta_timi') && reads.includes('climate.stofa_ofn')
    && !reads.some(r => r.startsWith('sensor.')), JSON.stringify(reads));
  await setInput(w, SET, '#dz-set-entity', 'fan.stofa_vifta', 'change');
  const fanNode = await node(0);
  check('…a fan chosen: no Dim on hold, Cycle speeds offered', !(await w.evaluate(`!!${SET}.querySelector('#dz-set-dim')`)) && (await w.evaluate(`!!${SET}.querySelector('#dz-set-cycle')`))
    && fanNode.entity === 'fan.stofa_vifta' && !('dim' in fanNode), JSON.stringify(fanNode));
  await click(w, SET, '#dz-set-cycle');
  check('…Cycle speeds ticked', (await node(0)).cycle === true, JSON.stringify(await node(0)));
  await click(w, WR, '.outline [data-path="root.children.1"]');
  await setInput(w, SET, '#dz-set-digits', '1', 'change');
  await setInput(w, SET, '#dz-set-unit', 'kWh', 'change');
  check('Value: Decimals 1 and Unit kWh', (await node(1)).digits === 1 && (await node(1)).unit === 'kWh', JSON.stringify(await node(1)));
  await setInput(w, SET, '#dz-set-digits', '7', 'change');
  check('…Decimals 7 is set to 2 and shown back', (await node(1)).digits === 2 && (await w.evaluate(`${SET}.querySelector('#dz-set-digits').value`)) === '2', JSON.stringify(await node(1)));
  check('every edit left the panel valid', !(await w.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`)));

  section('panels: the Panel settings');
  await click(w, WR, '.crumbs button');
  const ps = await w.evaluate(`(() => { const s = ${SET}; return { h: s.querySelector('.panel-settings h4')?.textContent.trim(), screen: s.querySelector('#dz-set-screen')?.value,
    now: s.querySelector('#dz-set-screen-now')?.textContent.trim(), pad: !!s.querySelector('#dz-set-tile-padding'), bg: !!s.querySelector('#dz-set-tile-background-hex, [id^="dz-set-tile-background"]'),
    own: !!s.querySelector('#dz-set-own'), span: !!s.querySelector('#dz-set-tile-span') }; })()`);
  check('nothing selected: headed Panel, with Screen, Background and Padding; no width or Only on',
    ps.h === 'Panel' && ps.screen === 'wall' && ps.now === '464 × 404 px, 10 rows' && ps.pad && ps.bg && !ps.own && !ps.span, JSON.stringify(ps));
  const keepC = JSON.stringify(await design(w));
  const stepsC = await undoSteps(w);
  await setInput(w, SET, '#dz-set-screen', 'wall_header', 'change');
  const sw = await w.evaluate(`(() => { const s = ${SET}; return { value: s.querySelector('#dz-set-screen').value, why: s.querySelector('#dz-set-screen-why').textContent.trim() }; })()`);
  check('Screen to 464 × 348 (9 rows) refused while the button reaches row 10: which part, and why; the design unchanged',
    sw.value === 'wall' && /^Loftljós .*would be below the last row of a 464 × 348 px screen \(9 rows\)\. Move it up or make it smaller first\.$/.test(sw.why)
    && JSON.stringify(await design(w)) === keepC && (await undoSteps(w)) === stepsC, JSON.stringify(sw));
  await click(w, WR, '.outline [data-path="root.children.0"]');
  await w.evaluate(`${WR}.querySelector('.outline [data-path="root.children.0"]').focus()`);
  await w.key('ArrowUp', 'ArrowUp', 38, 8); await w.evaluate(settle);
  await click(w, WR, '.crumbs button');
  await setInput(w, SET, '#dz-set-screen', 'wall_header', 'change');
  check('…the button a row shorter: the screen changes, one undo step', JSON.stringify((await design(w)).screen) === '{"width":464,"height":348}' && (await undoSteps(w)) === stepsC + 2
    && (await w.evaluate(`${PCD}._config.height`)) === 348, JSON.stringify((await design(w)).screen));
  await setInput(w, SET, '#dz-set-tile-padding', '8', 'change');
  check('Padding 8: the design\'s tile block', JSON.stringify((await design(w)).tile) === '{"padding":8}', JSON.stringify((await design(w)).tile));

  section('panels: Preview and Live controls');
  const pv = await w.evaluate(`(() => { const p = ${PR}; const c = p.querySelector('hdd-room-panel'); const f = p.querySelector('.prev-panel-frame')?.getBoundingClientRect();
    return { card: !!c, inert: c?.inert, cap: p.querySelector('.prev-panel-cap')?.textContent.replace(/\\s+/g, ' ').trim(), f: f ? [f.width, f.height] : null,
      pane: ${PV}.getBoundingClientRect().width, dash: !!p.querySelector('ha-device-dashboard'), live: !!p.querySelector('#dz-live'), pins: !!p.querySelector('.pins, .pin') }; })()`);
  const ps0 = Number(/shown at (\d+) %/.exec(pv.cap ?? '')?.[1]);
  check('Preview: the panel card, inert, scaled to the pane and said; Live controls, no pins, no tile card',
    pv.card && pv.inert === true && !pv.dash && pv.live && !pv.pins && ps0 > 30 && ps0 <= 100 && /^As a display shows it: 464 × 348 px, 9 rows, shown at \d+ %\.$/.test(pv.cap)
    && Math.abs(pv.f[0] - 464 * ps0 / 100) <= 2 && pv.f[0] <= pv.pane, JSON.stringify(pv));
  // A press on the Preview's button, as a finger makes one.
  const pressPreview = async () => {
    await w.evaluate(`(() => { const b = ${PR}.querySelector('hdd-room-panel').renderRoot.querySelector('[data-p="root.children.0"]'); const t = b?.querySelector('button') ?? b;
      t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerId: 1, isPrimary: true, button: 0 }));
      t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true, pointerId: 1, isPrimary: true, button: 0 }));
      return 1; })()`);
    await sleep(700); await w.evaluate(settle);
  };
  const calls0 = (await actuations(w)).length;
  await pressPreview();
  check('Live controls off: a scripted press on the Preview\'s button calls nothing', (await actuations(w)).length === calls0, JSON.stringify(await actuations(w)));
  await w.evaluate(`(() => { const b = ${PCD}.renderRoot.querySelector('[data-p="root.children.0"]'); (b?.querySelector('button') ?? b).click(); return 1; })()`);
  await sleep(500);
  check('…nor one on the workbench\'s', (await actuations(w)).length === calls0);
  await click(w, PR, '#dz-live');
  check('Live controls on: the Preview card is live, the workbench\'s still inert', (await w.evaluate(`${PR}.querySelector('hdd-room-panel').inert`)) === false && (await w.evaluate(`${PCD}.inert`)) === true);
  await pressPreview();
  const live = (await actuations(w)).filter((_, i) => i >= calls0);
  check('…a press calls exactly one service, for the fan', live.length === 1 && JSON.stringify(live[0].msg?.target ?? live[0].data ?? live[0]).includes('fan.stofa_vifta'), JSON.stringify(live));
  await click(w, PR, '#dz-live');

  section('panels: Save and reopen');
  const before = JSON.stringify(await design(w));
  await click(w, R, 'header .save');
  await click(w, R, '.back'); await w.evaluate(settle);
  await click(w, R, '.panels .row[data-id="gangur_veggur"] .open');
  check('saved and reopened: the same JSON', JSON.stringify(await design(w)) === before, JSON.stringify(await design(w)));

  section('panels: Use on a display');
  const yamlLoad = createRequire(import.meta.url)('js-yaml').load;
  const bar = await w.evaluate(`[...${R}.querySelectorAll('header button')].map(b => [[...b.classList], b.textContent.replace(/\\s+/g, ' ').trim()])`);
  const di = bar.findIndex(b => b[0].includes('display-btn'));
  check('the bar has Use on a display where Publish stands, before Save; no Publish',
    di >= 0 && bar[di][1] === 'Use on a display ▾' && di === bar.findIndex(b => b[0].includes('save')) - 1
    && !bar.some(b => b[0].some(c => /^(publish|update|useon-btn|special-btn)$/.test(c))), JSON.stringify(bar));
  // An edit not yet saved: the YAML is the draft, and says so.
  await click(w, WR, '.crumbs button');
  await setInput(w, SET, '#dz-set-tile-padding', '6', 'change');
  await w.evaluate(`${R}.querySelector('.display-btn').focus()`);
  await w.key('Enter', 'Enter', 13); await w.evaluate(settle);
  const dp = await w.evaluate(`(() => { const r = ${R}; const t = r.querySelector('#dz-display textarea');
    return { open: r.querySelector('.display-btn').getAttribute('aria-expanded'), ro: t?.readOnly, yaml: t?.value, label: t ? (t.getAttribute('aria-label') ?? '') : null,
      paste: r.querySelector('#dz-display .display-paste')?.textContent.trim(), unsaved: r.querySelector('#dz-display .display-unsaved')?.textContent.trim() ?? null,
      focus: (${DEEP})?.className ?? null }; })()`);
  const draft = await design(w);
  check('Enter opens it: the card config as YAML in a read-only box, focus on Copy, the paste line, "Unsaved changes are included."',
    dp.open === 'true' && dp.ro === true && /copy/.test(dp.focus ?? '') && dp.paste === 'Paste it as the only card of a view of type Panel.' && dp.unsaved === 'Unsaved changes are included.', JSON.stringify(dp));
  check('…the YAML parsed back is the panel card with the draft (padding 6), no fill for a panel with no blanks',
    JSON.stringify(yamlLoad(dp.yaml)) === JSON.stringify({ type: 'custom:hdd-room-panel', design: draft }) && draft.tile.padding === 6, dp.yaml);
  await w.evaluate(`(() => { window.__clip = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__clip.push(t); } } }); return 1; })()`);
  await click(w, R, '#dz-display .copy');
  check('Copy: the clipboard gets the YAML, and "Copied." is said', JSON.stringify(await w.evaluate('window.__clip')) === JSON.stringify([dp.yaml])
    && (await text(w, R, '#dz-display .copy-done')) === 'Copied.', JSON.stringify([await w.evaluate('window.__clip.length'), await text(w, R, '#dz-display .copy-done')]));
  if (PANEL_SHOT) { await w.mouse.move(2, 790, false); await sleep(200); await w.shot(PANEL_SHOT.replace('{v}', '-display')); }
  await setInput(w, SET, '#dz-set-tile-padding', '7', 'change'); await w.evaluate(settle);
  const after = await w.evaluate(`(() => { const r = ${R}; return { open: !!r.querySelector('#dz-display'), done: r.querySelector('#dz-display .copy-done')?.textContent.trim() ?? null,
    yaml: r.querySelector('#dz-display textarea')?.value ?? '' }; })()`);
  check('…an edit with it open: the YAML follows and "Copied." goes', after.open && after.done === '' && after.yaml !== dp.yaml && /padding: 7/.test(after.yaml), JSON.stringify(after));
  await w.evaluate(`(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); window.__exec = [];
    document.execCommand = (c) => { const t = ${R}.querySelector('#dz-display textarea'); window.__exec.push([c, t.selectionStart, t.selectionEnd, t.value.length]); return true; }; return 1; })()`);
  await click(w, R, '#dz-display .copy');
  const ex = await w.evaluate('window.__exec');
  check('…with no clipboard (plain http): the text selected and copied by the browser, "Copied."', ex.length === 1 && ex[0][0] === 'copy' && ex[0][1] === 0 && ex[0][2] === ex[0][3]
    && (await text(w, R, '#dz-display .copy-done')) === 'Copied.', JSON.stringify(ex));
  await w.evaluate(`(() => { document.execCommand = () => false; return 1; })()`);
  await click(w, R, '#dz-display .copy');
  check('…and when that is refused too, the text is left selected and the line says to press Ctrl+C',
    (await text(w, R, '#dz-display .copy-done')) === 'Copying was not allowed here. The text is selected: press Ctrl+C.', await text(w, R, '#dz-display .copy-done'));
  await w.key('Escape', 'Escape', 27); await w.evaluate(settle);
  check('Escape closes it, focus back on its button, the designer still open', !(await w.evaluate(`!!${R}.querySelector('#dz-display')`))
    && (await w.evaluate(`(${DEEP})?.classList.contains('display-btn')`)) && (await w.evaluate(`!!${D}`)));
  await click(w, R, 'header .save');
  await click(w, R, '.display-btn');
  check('after Save it says nothing of unsaved changes', (await w.evaluate(`!${R}.querySelector('#dz-display .display-unsaved')`)));
  await click(w, R, '#dz-display .done');
  if (PANEL_SHOT) { await click(w, WR, '.outline [data-path="root.children.0"]'); await w.mouse.move(2, 790, false); await sleep(200); await w.shot(PANEL_SHOT.replace('{v}', '')); }
  await w.close();

  section('panels: a phone');
  const ph = await newPage('dist', CONFIG, [412, 915], false, 'module', 'off', false, 'panel');
  await forgetStored(ph);
  await ph.phone();
  await ph.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PANEL_STORE)}; return 1; })()`);
  await openDesigner(ph);
  await click(ph, R, '.panels .row[data-id="eldhus_veggur"] .open');
  await ph.evaluate(HIDE_EDITOR);
  await sleep(200);
  const pp = await ph.evaluate(PHONE_PANEL_FIT(412));
  await ph.evaluate(`(window.__ed.style.display = '', 1)`);
  check('on a phone: the panel scaled into the sticky tile block, within the screen, the tabs under it',
    !!pp.f && pp.f[0] >= 0 && pp.f[0] + pp.f[2] <= pp.iw + 1 && pp.sticky === 'sticky' && /^\d+ %$/.test(pp.scale ?? '') && pp.tabs && pp.wide.length === 0 && pp.iw <= 412 && pp.sw <= pp.iw, JSON.stringify(pp));
  // At 412, 360 and 320 px, with this machine's fonts and with wider text than
  // they give (CI's Linux Chrome draws wider): every line and row of the panel
  // workbench within the screen, the page no wider than it.
  for (const width of [412, 360, 320]) {
    for (const wideFont of [false, true]) {
      const pw = await newPage('dist', CONFIG, [width, 915], false, 'module', 'off', false, 'panel');
      await forgetStored(pw);
      await pw.phone();
      await pw.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PANEL_STORE)}; return 1; })()`);
      await openDesigner(pw);
      await click(pw, R, '.panels .row[data-id="eldhus_veggur"] .open');
      await pw.evaluate(HIDE_EDITOR);
      if (wideFont) await pw.evaluate(WIDE_FONT);
      await sleep(300);
      const wf = await pw.evaluate(PHONE_PANEL_FIT(width));
      check(`…at ${width} px${wideFont ? ', with a wider font forced' : ''}: the page no wider than the screen, the panel inside it, nothing in the designer past its right edge`,
        !!wf.f && wf.f[0] >= 0 && wf.f[0] + wf.f[2] <= wf.iw + 1 && wf.wide.length === 0 && wf.iw <= width && wf.sw <= wf.iw, JSON.stringify(wf));
      await pw.close();
    }
  }
  if (PANEL_SHOT) { await ph.shot(PANEL_SHOT.replace('{v}', '-phone')); }
  const dAt = await centre(ph, `${R}.querySelector('.display-btn')`);
  if (dAt) await ph.touch.tap(dAt);
  await ph.evaluate(settle);
  const pd = await ph.evaluate(`(() => { const p = ${R}.querySelector('#dz-display'); const t = p?.querySelector('textarea'); const r = p?.getBoundingClientRect();
    const c = p?.querySelector('.copy')?.getBoundingClientRect();
    return { yaml: t?.value ?? null, r: r ? [r.x, r.right] : null, iw: innerWidth, copy: c ? c.height : 0 }; })()`);
  const want = { type: 'custom:hdd-room-panel', design: PANEL_YAML, fill: { title: '', lights: [] } };
  check('on a phone Use on a display opens under the bar within the screen, Copy 40 px; the YAML of a panel with blanks carries an empty fill for each',
    !!pd.yaml && JSON.stringify(createRequire(import.meta.url)('js-yaml').load(pd.yaml)) === JSON.stringify(want) && pd.r[0] >= 0 && pd.r[1] <= pd.iw + 1 && pd.copy >= 40, JSON.stringify({ ...pd, yaml: pd.yaml?.substring(0, 200) }));
  check('no service call was made on the phone', (await actuations(ph)).length === 0);
  await ph.close();
}

/** Panels and the work that must not be lost: a forced close, a closed dialog,
 *  Discard, a create raced by another tab, an unread account (both keys, and
 *  one alone), a panel stored without a screen, entries under the panel key
 *  that are not panels or carry keys this version does not know, and a panel
 *  and a tile design in one session. */
async function panelSafety() {
  section('panels: work that must not be lost');
  const panelsOf = (pg) => pg.evaluate(`JSON.stringify(window.__userData[${JSON.stringify(PANEL_KEY)}] ?? null)`).then(JSON.parse);
  const designsOf = (pg) => pg.evaluate(`JSON.stringify(window.__userData.ha_device_dashboard_designs ?? null)`);
  const toast = (pg) => text(pg, R, '.toast-text');
  const newPanel = async (pg, name, start = 'blank') => {
    await click(pg, R, '.new-design');
    await setInput(pg, R, '#dz-new-name', name);
    await click(pg, R, 'input[name="dz-for"][value="panel"]');
    await click(pg, R, `input[name="dz-panel-start"][value="${start}"]`);
    await click(pg, R, '.create'); await sleep(300); await pg.evaluate(settle);
  };
  const padTo = async (pg, v) => { await click(pg, WR, '.crumbs button'); await setInput(pg, SET, '#dz-set-tile-padding', String(v), 'change'); await pg.evaluate(settle); };
  const reopenEditor = (pg) => pg.evaluate(`(async () => { const ed = window.__ed; document.body.appendChild(ed); await ed.updateComplete;
    ed._tab = 'design'; ed.requestUpdate(); await ed.updateComplete; await new Promise(r => setTimeout(r, 300)); return 1; })()`);

  // ── the editor going away with an unsaved panel edit ──
  const f = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(f);
  await f.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PANEL_STORE)}; window.__userData.ha_device_dashboard_designs = ${JSON.stringify(FREE_STORE)}; return 1; })()`);
  const fd0 = await designsOf(f);
  await openDesigner(f);
  await click(f, R, '.panels .row[data-id="eldhus_veggur"] .open');
  await padTo(f, 9);
  await f.evaluate('(() => { window.__ed.remove(); return 1; })()'); await sleep(500);
  let pk = await panelsOf(f);
  check('the editor going away with a panel edited: saved to the panel store, its uses kept, the designs\' store untouched',
    !(await f.evaluate(`!!${D}`)) && pk.designs.length === 1 && pk.designs[0].id === 'eldhus_veggur' && pk.designs[0].design.tile?.padding === 9
    && JSON.stringify(pk.designs[0].uses) === JSON.stringify(PANEL_STORE.designs[0].uses) && pk.designs[0].kind === 'panel' && (await designsOf(f)) === fd0, JSON.stringify(pk));
  // A new panel never saved, edited, then the editor goes away: stored create-only in the panel store.
  await reopenEditor(f); await openDesigner(f);
  await newPanel(f, 'Forstofa veggur');
  await padTo(f, 5);
  await f.evaluate('(() => { window.__ed.remove(); return 1; })()'); await sleep(500);
  pk = await panelsOf(f);
  check('…a new panel never saved, edited: stored in the panel store under its own id', pk.designs.some(d => d.id === 'forstofa_veggur' && d.kind === 'panel' && d.design.tile?.padding === 5)
    && (await designsOf(f)) === fd0, JSON.stringify(pk.designs.map(d => d.id)));
  // The dialog closed by the browser.
  await reopenEditor(f); await openDesigner(f);
  await click(f, R, '.panels .row[data-id="eldhus_veggur"] .open');
  await padTo(f, 11);
  await f.evaluate(`(() => { ${R}.querySelector('dialog').close(); return 1; })()`); await sleep(500);
  pk = await panelsOf(f);
  check('the dialog closed by the browser with a panel edited: saved to the panel store', pk.designs.find(d => d.id === 'eldhus_veggur')?.design.tile?.padding === 11
    && (await designsOf(f)) === fd0, JSON.stringify(pk.designs.map(d => [d.id, d.design.tile])));
  // Discard saves nothing.
  await reopenEditor(f); await openDesigner(f);
  const before = JSON.stringify(await panelsOf(f));
  await click(f, R, '.panels .row[data-id="eldhus_veggur"] .open');
  await padTo(f, 3);
  await click(f, R, 'header .close'); await f.evaluate(settle);
  await click(f, R, '.prompt .discard'); await sleep(400);
  check('Close, then Discard: nothing stored', JSON.stringify(await panelsOf(f)) === before, JSON.stringify(await panelsOf(f)));
  await f.evaluate('(() => { window.__ed.remove(); return 1; })()'); await sleep(400);
  check('…and the editor going away after it stores nothing either', JSON.stringify(await panelsOf(f)) === before && (await designsOf(f)) === fd0);
  check('no page error and no service call', f.errors.length === 0 && (await actuations(f)).length === 0, JSON.stringify(f.errors));
  await f.close();

  // ── a create raced by another tab, and the account unread ──
  const c = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(c);
  await openDesigner(c);
  await newPanel(c, 'Gangur veggur');
  const theirs = { id: 'gangur_veggur', kind: 'panel', name: 'Annar gangur', design: { ...PANEL_YAML, name: 'Annar gangur' }, updated: T };
  await c.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify({ version: 1, designs: [theirs] })}; return 1; })()`);
  await click(c, R, 'header .save'); await c.evaluate(settle);
  pk = await panelsOf(c);
  const mine = pk.designs.find(d => d.id !== 'gangur_veggur');
  check('a new panel whose id another tab took meanwhile: saved beside it under a fresh id, theirs byte for byte, and said',
    JSON.stringify(pk.designs.find(d => d.id === 'gangur_veggur')) === JSON.stringify(theirs) && !!mine && mine.design.name === 'Gangur veggur' && mine.kind === 'panel'
    && (await text(c, R, 'header .id')) === mine.id && (await toast(c)) === 'Saved to your account as a new design. Another design was already saved in its place, and is kept as it was.',
    JSON.stringify({ ids: pk.designs.map(d => d.id), toast: await toast(c) }));
  await c.close();

  const u = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(u);
  await u.evaluate('(() => { window.__refuseGet = true; return 1; })()');
  await openDesigner(u);
  await newPanel(u, 'Bílskúr veggur');
  const uid = await text(u, R, 'header .id');
  await click(u, R, 'header .save'); await u.evaluate(settle);
  const local = await u.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(PANEL_KEY)}) ?? 'null')`);
  check('the account unread: a new panel gets an id with a random end, and Save keeps it in this browser\'s panel store, nothing in the account',
    /^bilskur_veggur_[a-z0-9]{4}$/.test(uid ?? '') && local?.designs?.length === 1 && local.designs[0].id === uid && local.designs[0].kind === 'panel'
    && (await panelsOf(u)) === null && /in this browser only/.test(await toast(u) ?? ''), JSON.stringify({ uid, local, toast: await toast(u) }));
  await u.close();

  // ── the panel key alone unreadable: tile designs are not "unread" ──
  const k = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(k);
  await k.evaluate(`(() => { window.__refuseGetKeys = [${JSON.stringify(PANEL_KEY)}]; return 1; })()`);
  await openDesigner(k);
  await click(k, R, '.new-design');
  await setInput(k, R, '#dz-new-name', 'Skrifstofa yfirlit');
  await click(k, R, 'input[name="dz-for"][value="free"]');
  await click(k, R, '.create'); await sleep(300); await k.evaluate(settle);
  const tid = await text(k, R, 'header .id');
  await click(k, R, 'header .save'); await k.evaluate(settle);
  const tsaved = await k.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).map(d => d.id)`);
  await click(k, R, '.back'); await k.evaluate(settle);
  await newPanel(k, 'Skrifstofa veggur');
  const pid = await text(k, R, 'header .id');
  check('the panel key alone unreadable: a tile design is named and saved as with the account read; only a panel gets the random end',
    tid === 'skrifstofa_yfirlit' && JSON.stringify(tsaved) === JSON.stringify(['skrifstofa_yfirlit']) && /^skrifstofa_veggur_[a-z0-9]{4}$/.test(pid ?? ''), JSON.stringify({ tid, tsaved, pid }));
  await k.close();

  // ── stored entries: no screen, not a panel, keys this version does not know ──
  section('panels: what the panel store holds, as it was');
  const noScreen = { name: 'Skjálaus', panel: true, root: { type: 'canvas', children: [{ type: 'text', text: 'Halló', at: { x: 1, y: 1, w: 6, h: 1 } }] } };
  const goBtn = { name: 'Síður', panel: true, screen: { width: 464, height: 404 },
    pages: { vifta: { title: 'Vifta', root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: { x: 1, y: 1, w: 4, h: 4 } }] } } },
    root: { type: 'canvas', children: [{ type: 'button', go: 'vifta', look: 'heat', at: { x: 1, y: 1, w: 4, h: 4 } }] } };
  const tileThere = { id: 'flis', kind: 'panel', design: { name: 'Flís', root: { type: 'column', children: [] } }, updated: T };
  const extra = { id: 'sidur', kind: 'panel', name: 'Síður', design: goBtn, updated: T, uses: [{ dashboard: 'gangur', view: 1 }], fill: { title: 'Gangur' }, updatedBy: 'annar' };
  const stored = { version: 1, designs: [{ id: 'skjalaus', kind: 'panel', design: noScreen, updated: T }, ...[null, { width: 'x', height: 404 }].map((screen, i) => (
    { id: `skjalaus_${i + 2}`, kind: 'panel', design: { ...noScreen, name: `Skjálaus ${i + 2}`, screen }, updated: T })), tileThere, extra] };
  const e = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(e);
  await e.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(stored)}; return 1; })()`);
  await openDesigner(e);
  const rows = await e.evaluate(`[...${R}.querySelectorAll('.panels .row')].map(r => r.dataset.id).sort()`);
  check('an entry under the panel key whose design is not a panel is not listed in My panels, nor in My designs',
    JSON.stringify(rows) === JSON.stringify(['sidur', 'skjalaus', 'skjalaus_2', 'skjalaus_3']) && !(await e.evaluate(`!!${R}.querySelector('.row[data-id="flis"]')`)), JSON.stringify(rows));
  for (const id of ['skjalaus', 'skjalaus_2', 'skjalaus_3']) {
    await click(e, R, `.panels .row[data-id="${id}"] .open`); await sleep(200); await e.evaluate(settle);
    const ns = await e.evaluate(`(() => { const w = ${WR}; const f = w.querySelector('.panel-frame')?.getBoundingClientRect(); const s = w.querySelector('.panel-scale')?.textContent.trim();
      return { frame: f ? [f.width, f.height] : null, bench: w.querySelector('.panel-bench')?.textContent.replace(/\\s+/g, ' ').trim(), scale: s,
        prev: ${PR}.querySelector('.prev-panel-cap')?.textContent.trim(), card: !!w.querySelector('hdd-room-panel') }; })()`);
    const sc = Number(/(\d+) %/.exec(ns.scale ?? '')?.[1]) / 100;
    check(`a stored panel with ${id === 'skjalaus' ? 'no screen' : id === 'skjalaus_2' ? 'screen: null' : 'a screen that is not two numbers'}: the workbench and Preview draw it on 464 × 404, no page error`,
      e.errors.length === 0 && ns.card && !!ns.frame && Math.abs(ns.frame[0] - 464 * sc) <= 2 && Math.abs(ns.frame[1] - 404 * sc) <= 2
      && /^464 × 404 px, 10 rows/.test(ns.bench ?? '') && /464 × 404 px, 10 rows/.test(ns.prev ?? ''), JSON.stringify({ ns, errors: e.errors }));
    if (id !== 'skjalaus_3') { await click(e, R, '.back'); await e.evaluate(settle); if (await e.evaluate(`!!${R}.querySelector('.prompt')`)) await click(e, R, '.prompt .discard'); }
  }
  await click(e, WR, '.crumbs button');
  const miss = await e.evaluate(`(() => { const s = ${SET}; const sel = s.querySelector('#dz-set-screen');
    return { value: sel?.value, line: s.querySelector('#dz-set-screen-missing')?.textContent.trim(), desc: sel?.getAttribute('aria-describedby'), now: s.querySelector('#dz-set-screen-now')?.textContent.trim() }; })()`);
  check('…the Panel settings say the screen was missing, no screen picked in Screen', miss.value === ''
    && miss.line === 'This panel had no screen, so it is drawn on a 464 × 404 px one. Pick its screen.' && /dz-set-screen-missing/.test(miss.desc ?? '') && miss.now === '464 × 404 px, 10 rows', JSON.stringify(miss));
  await setInput(e, SET, '#dz-set-screen', 'wall', 'change'); await e.evaluate(settle);
  const fixed = await design(e);
  check('…picking the 4" Wall Display sets it: the design has its screen, the line goes, the design valid',
    JSON.stringify(fixed.screen) === '{"width":464,"height":404}' && !(await e.evaluate(`!!${SET}.querySelector('#dz-set-screen-missing')`))
    && !(await e.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`)), JSON.stringify(fixed));
  await click(e, R, 'header .save'); await e.evaluate(settle);
  await click(e, R, '.back'); await e.evaluate(settle);
  // A go button: no Look; the design invalid (look on a go button), Use on a display says so.
  await click(e, R, '.panels .row[data-id="sidur"] .open'); await sleep(200); await e.evaluate(settle);
  await click(e, WR, '.outline [data-path="root.children.0"]');
  check('a button that turns a page: no Look offered', !(await e.evaluate(`!!${SET}.querySelector('#dz-set-look')`)) && (await e.evaluate(`!!${SET}.querySelector('#dz-set-name, form')`)));
  await click(e, R, '.display-btn'); await e.evaluate(settle);
  const bad = await e.evaluate(`(() => { const p = ${R}.querySelector('#dz-display'); return { line: p?.querySelector('.display-bad')?.textContent.trim() ?? null,
    yaml: p?.querySelector('textarea')?.value ?? '', desc: p?.querySelector('textarea')?.getAttribute('aria-describedby') }; })()`);
  check('Use on a display for an invalid panel: the first error in the designer\'s words above the box, the YAML still shown',
    /^The design has an error, so the card draws its error tile/.test(bad.line ?? '') && /go: vifta/.test(bad.yaml) && /dz-display-bad/.test(bad.desc ?? ''), JSON.stringify(bad));
  await click(e, R, '#dz-display .done');
  // Keys this version does not know, beside uses, carried through a Save.
  await click(e, WR, '.crumbs button');
  await setInput(e, SET, '#dz-set-tile-padding', '6', 'change'); await e.evaluate(settle);
  await click(e, R, 'header .save'); await e.evaluate(settle);
  pk = await panelsOf(e);
  const sv = pk.designs.find(d => d.id === 'sidur');
  check('a panel entry with keys this version does not know: uses, fill and updatedBy carried through a Save as they were',
    JSON.stringify(sv.uses) === JSON.stringify(extra.uses) && JSON.stringify(sv.fill) === JSON.stringify(extra.fill) && sv.updatedBy === 'annar' && sv.design.tile?.padding === 6, JSON.stringify(sv));
  check('…and the entry that is not a panel left where it was, byte for byte; nothing written to the designs key',
    JSON.stringify(pk.designs.find(d => d.id === 'flis')) === JSON.stringify(tileThere) && (await designsOf(e)) === 'null', JSON.stringify(pk.designs.map(d => d.id)));
  await e.close();

  // ── a panel, then a tile design, then the panel, in one session ──
  section('panels: a panel and a tile design in one session');
  const x = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(x);
  await x.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PANEL_STORE)}; window.__userData.ha_device_dashboard_designs = ${JSON.stringify(FREE_STORE)}; return 1; })()`);
  await openDesigner(x);
  const look = () => x.evaluate(`(() => { const r = ${R}; const w = ${WR}; const h = ${D}._history;
    return { bar: [...r.querySelectorAll('header button')].map(b => b.className.split(' ').filter(c => /display-btn|publish|useon-btn|special-btn|save/.test(c)).join(' ')).filter(Boolean),
      undo: h?.canUndo(), sel: w?._sel ?? w?._selected ?? null, picker: !!w?.querySelector('#dz-device'), panelCard: !!w?.querySelector('hdd-room-panel'),
      tileCard: !!w?.querySelector('ha-device-dashboard'), parts: [...(w?.querySelectorAll('.palette .part') ?? [])].map(b => b.dataset.part) }; })()`);
  await click(x, R, '.panels .row[data-id="eldhus_veggur"] .open');
  await click(x, WR, '.outline [data-path="root.children.2"]');
  await padTo(x, 9);
  await click(x, R, 'header .save'); await x.evaluate(settle);
  const pa = await look();
  await click(x, R, '.back'); await x.evaluate(settle);
  await click(x, R, '.mine .row[data-id="veggspjald"] .open'); await sleep(300); await x.evaluate(settle);
  const tl = await look();
  check('a tile design after a panel: no history, no selection, the tile card and its parts, Show on dashboard and Publish, not Use on a display',
    tl.undo === false && !tl.sel && tl.tileCard && !tl.panelCard && !tl.parts.includes('stepper') && tl.bar.some(b => /special-btn/.test(b)) && tl.bar.some(b => /publish/.test(b))
    && !tl.bar.some(b => /display-btn/.test(b)), JSON.stringify({ pa, tl }));
  const pkBefore = JSON.stringify(await panelsOf(x));
  await setInput(x, R, '.name-input', 'Veggspjald 2', 'change');
  await click(x, R, 'header .save'); await x.evaluate(settle);
  const dsv = JSON.parse(await designsOf(x)).designs.find(d => d.id === 'veggspjald');
  check('…its Save writes the designs key alone, the panel store byte for byte', dsv?.design.name === 'Veggspjald 2' && !('kind' in dsv) && JSON.stringify(await panelsOf(x)) === pkBefore,
    JSON.stringify(dsv));
  await click(x, R, '.back'); await x.evaluate(settle);
  await click(x, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(300); await x.evaluate(settle);
  const pb = await look();
  check('…and the panel again: no history, no selection, the panel card and its parts, Use on a display and no Publish',
    pb.undo === false && !pb.sel && pb.panelCard && !pb.tileCard && pb.parts.includes('stepper') && pb.bar.some(b => /display-btn/.test(b))
    && !pb.bar.some(b => /publish|special-btn|useon-btn/.test(b)), JSON.stringify(pb));
  const dBefore = await designsOf(x);
  await padTo(x, 4);
  await click(x, R, 'header .save'); await x.evaluate(settle);
  check('…its Save writes the panel store alone, uses kept', (await panelsOf(x)).designs.find(d => d.id === 'eldhus_veggur').design.tile?.padding === 4
    && JSON.stringify((await panelsOf(x)).designs.find(d => d.id === 'eldhus_veggur').uses) === JSON.stringify(PANEL_STORE.designs[0].uses) && (await designsOf(x)) === dBefore);
  // Duplicate while a tile design is in the list: the copy goes to the panel store.
  await click(x, R, '.back'); await x.evaluate(settle);
  await click(x, R, '.panels .row[data-id="eldhus_veggur"] .duplicate'); await x.evaluate(settle);
  check('Duplicate stores the copy in the panel store, not the designs key, with a copy of its uses', (await panelsOf(x)).designs.some(d => d.id === 'eldhus_veggur_copy' && JSON.stringify(d.uses) === JSON.stringify(PANEL_STORE.designs[0].uses))
    && (await designsOf(x)) === dBefore, JSON.stringify((await panelsOf(x)).designs.map(d => d.id)));
  check('no page error and no service call', x.errors.length === 0 && (await actuations(x)).length === 0, JSON.stringify(x.errors));
  await x.close();

  // ── a 4000 px wide screen on a phone stays inside the column ──
  const ph = await newPage('dist', CONFIG, [412, 915], false, 'module', 'off', false, 'panel');
  await forgetStored(ph);
  await ph.phone();
  const huge = { name: 'Risaskjár', panel: true, screen: { width: 4000, height: 4000 }, root: { type: 'canvas', children: [] } };
  await ph.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify({ version: 1, designs: [{ id: 'risa', kind: 'panel', design: huge, updated: T }] })}; return 1; })()`);
  await openDesigner(ph);
  await click(ph, R, '.panels .row[data-id="risa"] .open'); await sleep(300); await ph.evaluate(settle);
  const hg = await ph.evaluate(`(() => { const w = ${WR}; const f = w.querySelector('.panel-frame').getBoundingClientRect(); const t = w.querySelector('.tile-wrap.panel').getBoundingClientRect();
    return { f: [f.left, f.right, f.width, f.height], t: [t.left, t.right], iw: innerWidth, scale: w.querySelector('.panel-scale')?.textContent.trim() }; })()`);
  check('a 4000 × 4000 px Custom screen on a phone: drawn inside the column and the screen', hg.f[0] >= hg.t[0] - 1 && hg.f[1] <= hg.t[1] + 1 && hg.f[1] <= hg.iw && /^\d+ %$/.test(hg.scale ?? ''), JSON.stringify(hg));
  await ph.close();
}

// ── panels: blanks, uses and a panel's fill ─────────────────────────────────

/** The YAML panel with two uses: Eldhús and Gangur. */
const PB_USES = [{ name: 'Eldhús', fill: { title: 'Eldhús', lights: ['light.stofa_loftljos_light_0', { entity: 'light.gangur_pera', name: 'Pera' }] } },
  { name: 'Gangur', fill: { title: 'Gangur', lights: ['light.gangur_pera'] } }];
const PB_STORE = { version: 1, designs: [{ id: 'eldhus_veggur', name: 'Eldhús veggur', kind: 'panel', design: PANEL_YAML, updated: T, uses: PB_USES }] };
/** What `panelCardConfig` gives: every blank in the fill, in the blanks' order. */
const cardWant = (d, fill) => {
  const blanks = d.blanks ?? {};
  if (!Object.keys(blanks).length) return { type: 'custom:hdd-room-panel', design: d };
  const out = {};
  for (const [k, b] of Object.entries(blanks)) out[k] = fill && Object.prototype.hasOwnProperty.call(fill, k) ? fill[k] : b.list ? [] : '';
  return { type: 'custom:hdd-room-panel', design: d, fill: out };
};
const BL = `${WR}.querySelector('hdd-dz-blanks').shadowRoot`;
const benchFill = (p) => p.evaluate(`JSON.stringify(${WR}.querySelector('hdd-room-panel')?._config?.fill ?? null)`);
const prevFill = (p) => p.evaluate(`JSON.stringify(${PR}.querySelector('hdd-room-panel')?._config?.fill ?? null)`);
const usesNow = (p) => p.evaluate(`JSON.parse(JSON.stringify(${WB}.uses))`);
const pickPath = (p, path) => click(p, WR, `.outline [data-path="${path}"]`);
/** JSON with every object's keys sorted: the same design whatever order an edit left its keys in. */
const sortedJson = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x));
const selectTo = (p, root, sel, value) => setInput(p, root, sel, value, 'change');
const benchCells = (p) => p.evaluate(`${WR}.querySelector('hdd-room-panel').shadowRoot.querySelectorAll('.dz-cv-list .dz-cv-cell').length`);
/** What the Reads select shows: its value and the shown option's words. */
const readsShown = (p) => p.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-reads-how'); return s ? s.value + '|' + (s.selectedOptions[0]?.textContent.trim() ?? '') : null; })()`);

async function panelBlanks() {
  const yamlLoad = createRequire(import.meta.url)('js-yaml').load;
  section('panels: Shown as, and the workbench drawn with a use\'s fill');
  const w = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(w);
  await w.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PB_STORE)}; return 1; })()`);
  await openDesigner(w);
  await click(w, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(300); await w.evaluate(settle);
  const sa = await w.evaluate(`(() => { const w = ${WR}; const s = w.querySelector('#dz-use');
    return { label: w.querySelector('label[for="dz-use"]')?.textContent.trim(), opts: [...(s?.options ?? [])].map(o => o.textContent.trim()), value: s?.value,
      rename: !!w.querySelector('.use-rename'), del: !!w.querySelector('.use-delete'), empty: !!w.querySelector('.blanks-empty') }; })()`);
  check('Shown as in the top line: the uses by name and New use…, the first shown, Rename and Delete, no "Blanks are empty"',
    sa.label === 'Shown as' && JSON.stringify(sa.opts) === JSON.stringify(['Eldhús', 'Gangur', 'New use…']) && sa.value === '0' && sa.rename && sa.del && !sa.empty, JSON.stringify(sa));
  check('…the workbench and Preview draw with Eldhús\'s fill', (await benchFill(w)) === JSON.stringify(PB_USES[0].fill) && (await prevFill(w)) === JSON.stringify(PB_USES[0].fill),
    JSON.stringify([await benchFill(w), await prevFill(w)]));
  // Untouched: Save writes the YAML panel and its uses byte for byte.
  await click(w, R, 'header .save');
  const st0 = JSON.parse(await w.evaluate(`JSON.stringify(window.__userData[${JSON.stringify(PANEL_KEY)}])`)).designs[0];
  check('an untouched YAML panel with blanks and pages, saved: its design and uses byte for byte',
    JSON.stringify(st0.design) === JSON.stringify(PANEL_YAML) && JSON.stringify(st0.uses) === JSON.stringify(PB_USES), JSON.stringify(st0));
  await selectTo(w, WR, '#dz-use', '1');
  check('choosing Gangur draws its fill, and is no edit (Undo stays off)', (await benchFill(w)) === JSON.stringify(PB_USES[1].fill) && (await prevFill(w)) === JSON.stringify(PB_USES[1].fill)
    && await w.evaluate(`${R}.querySelector('.undo').disabled`), await benchFill(w));
  // New use… from a room, and Empty.
  await selectTo(w, WR, '#dz-use', 'new');
  const nf = await w.evaluate(`(() => { const w = ${WR}; return { form: !!w.querySelector('.use-form'), focus: (${DEEP})?.id ?? null,
    from: [...(w.querySelector('#dz-use-room')?.options ?? [])].map(o => o.textContent.trim()), sel: w.querySelector('#dz-use')?.value }; })()`);
  check('New use… opens its form (Name, From: Empty or a room), focus on Name, Shown as still on Gangur',
    nf.form && nf.focus === 'dz-use-name' && nf.from[0] === 'Empty' && nf.from.includes('A room: Stofa') && nf.sel === '1', JSON.stringify(nf));
  await setInput(w, WR, '#dz-use-room', 'stofa', 'change');
  await w.evaluate(`${WR}.querySelector('#dz-use-name').focus()`);
  await w.key('Enter', 'Enter', 13); await w.evaluate(settle);
  const u3 = await usesNow(w);
  const stofaLights = u3[2]?.fill?.lights ?? [];
  check('…From Stofa, Enter: a third use named Stofa, shown, its lights the room\'s, the workbench redrawn with it',
    u3.length === 3 && u3[2].name === 'Stofa' && u3[2].fill.title === 'Stofa' && Array.isArray(stofaLights) && stofaLights.length > 0
    && stofaLights.every(id => typeof id === 'string' && id.startsWith('light.')) && (await w.evaluate(`${WR}.querySelector('#dz-use').value`)) === '2'
    && JSON.parse(await benchFill(w)).title === 'Stofa', JSON.stringify(u3));
  await selectTo(w, WR, '#dz-use', 'new');
  await setInput(w, WR, '#dz-use-name', 'Tómt');
  await click(w, WR, '.use-form .make');
  const u4 = await usesNow(w);
  check('…Empty: a use with an empty fill, the blanks drawn empty', u4.length === 4 && u4[3].name === 'Tómt' && JSON.stringify(u4[3].fill) === '{}'
    && (await benchFill(w)) === '{}', JSON.stringify(u4));
  await click(w, WR, '.use-rename');
  await setInput(w, WR, '#dz-use-name', 'Gangur');
  await click(w, WR, '.use-form .make');
  check('Rename to a name another use has is refused, said', (await usesNow(w))[3].name === 'Tómt' && /already a use called Gangur/.test(await text(w, WR, '.refusal') ?? ''), await text(w, WR, '.refusal'));
  await setInput(w, WR, '#dz-use-name', 'Autt');
  await click(w, WR, '.use-form .make');
  check('…to a free name, renamed', (await usesNow(w))[3].name === 'Autt' && !(await w.evaluate(`!!${WR}.querySelector('.use-form')`)));
  await click(w, WR, '.use-delete');
  const askDel = await w.evaluate(`(() => { const f = ${WR}.querySelector('.use-form'); return { text: f?.querySelector('.note')?.textContent.trim(), focus: (${DEEP})?.className ?? null }; })()`);
  check('Delete asks first, focus on Cancel', /^Delete the use Autt\?/.test(askDel.text ?? '') && /cancel/.test(askDel.focus ?? ''), JSON.stringify(askDel));
  await w.key('Escape', 'Escape', 27); await w.evaluate(settle);
  check('…Escape keeps it, the designer open', (await usesNow(w)).length === 4 && await w.evaluate(`!!${R}.querySelector('dialog[open]')`));
  await click(w, WR, '.use-delete'); await click(w, WR, '.use-form .confirm');
  check('…Delete removes it, the use before it shown', (await usesNow(w)).length === 3 && (await w.evaluate(`${WR}.querySelector('#dz-use').value`)) === '2');

  section('panels: the Blanks panel');
  await selectTo(w, WR, '#dz-use', '0');
  const bp = await w.evaluate(`(() => { const b = ${BL}; const s = ${WR}.querySelector('.side').getBoundingClientRect(); const p = ${WR}.querySelector('.blanks-panel').getBoundingClientRect();
    return { rows: [...b.querySelectorAll('.blank-row')].map(r => [r.dataset.blank, r.querySelector('.blank-label').value, r.querySelector('.blank-kind').value, r.querySelector('.blank-list').checked, r.querySelector('.blank-name').value]),
      add: b.querySelector('.blank-add-btn')?.textContent.trim(), fillH: b.querySelector('#dz-fill-h')?.textContent.replace(/\\s+/g, ' ').trim(),
      inSide: p.left >= s.left && p.right <= s.right + 1 }; })()`);
  check('the Blanks panel in the side column after Settings: a row per blank (label, kind, List, name), Add a blank, the Fill for Eldhús',
    JSON.stringify(bp.rows) === JSON.stringify([['title', 'Room name', 'text', false, 'title'], ['lights', 'Lights', 'light', true, 'lights']])
    && bp.add === 'Add a blank' && bp.fillH === 'Fill for Eldhús' && bp.inSide, JSON.stringify(bp));
  // By keyboard: the first label, then Tab through the row.
  await w.evaluate(`${BL}.querySelector('.blank-row[data-blank="title"] .blank-label').focus()`);
  const order = [];
  for (let i = 0; i < 5; i++) { order.push(await w.evaluate(`(${DEEP})?.className ?? ''`)); await w.key('Tab', 'Tab', 9); }
  check('…by Tab: label, kind, List, name, Remove', JSON.stringify(order) === JSON.stringify(['blank-label', 'blank-kind', 'blank-list', 'blank-name', 'blank-remove']), JSON.stringify(order));
  await setInput(w, BL, '.blank-row[data-blank="title"] .blank-label', 'Heiti', 'change');
  check('a label typed is one edit', (await design(w)).blanks.title.label === 'Heiti' && !(await w.evaluate(`${R}.querySelector('.undo').disabled`)));
  const why = () => text(w, BL, '.blanks-why');
  await selectTo(w, BL, '.blank-row[data-blank="lights"] .blank-kind', 'sensor');
  const k1 = await w.evaluate(`${BL}.querySelector('.blank-row[data-blank="lights"] .blank-kind').value`);
  check('a kind its readers cannot read is refused: set back, the reason said', (await design(w)).blanks.lights.kind === 'light' && k1 === 'light'
    && /^Lights is read by .+ on the main page\.$/.test(await why() ?? ''), JSON.stringify([k1, await why()]));
  await w.evaluate(`(() => { ${BL}.querySelector('.blank-row[data-blank="lights"] .blank-list').click(); return 1; })()`); await w.evaluate(settle);
  check('…List unticked under a repeating block is refused, ticked again, said again',
    (await design(w)).blanks.lights.list === true && await w.evaluate(`${BL}.querySelector('.blank-row[data-blank="lights"] .blank-list').checked`) && /is read by/.test(await why() ?? ''), await why());
  await click(w, BL, '.blank-row[data-blank="title"] .blank-remove');
  check('…Remove of a blank a part reads is refused, naming the part', !!(await design(w)).blanks.title && /^Heiti is read by Text on the main page\.$/.test(await why() ?? ''), await why());
  await setInput(w, BL, '.blank-row[data-blank="title"] .blank-name', 'item', 'change');
  check('…the name item is refused with its reason, set back', !!(await design(w)).blanks.title && /item is the name a repeating block gives/.test(await why() ?? '')
    && (await w.evaluate(`${BL}.querySelector('.blank-row[data-blank="title"] .blank-name').value`)) === 'title', await why());
  await setInput(w, BL, '.blank-row[data-blank="title"] .blank-name', 'heiti', 'change');
  const rn = await design(w), rnU = await usesNow(w);
  check('…renamed: the blank, the part reading it, and every use\'s fill, in one edit',
    !!rn.blanks.heiti && !rn.blanks.title && rn.root.children[0].blank === 'heiti' && rnU.every(u => !('title' in u.fill)) && rnU[0].fill.heiti === 'Eldhús', JSON.stringify({ b: rn.blanks, rnU }));
  await w.evaluate(`(${R}.querySelector('.undo').click(), 1)`); await w.evaluate(settle);
  check('…one Undo puts the name and the uses back', !!(await design(w)).blanks.title && (await usesNow(w))[0].fill.title === 'Eldhús');
  await w.evaluate(`(${R}.querySelector('.redo').click(), 1)`); await w.evaluate(settle);
  await selectTo(w, BL, '#dz-blank-add-kind', 'scene');
  await click(w, BL, '.blank-add-btn');
  const ab = await design(w);
  check('Add a blank: a Scene blank, its label focused', ab.blanks.scene?.kind === 'scene' && (await w.evaluate(`(${DEEP})?.className`)) === 'blank-label', JSON.stringify(ab.blanks));
  await click(w, BL, '.blank-row[data-blank="scene"] .blank-remove');
  check('…and removed, read by nothing', !(await design(w)).blanks.scene);
  const tlist = await w.evaluate(`(() => { const c = ${BL}.querySelector('.blank-row[data-blank="heiti"] .blank-list'); const id = c.getAttribute('aria-describedby');
    return { dis: c.getAttribute('aria-disabled'), why: id ? ${BL}.getElementById(id)?.textContent.trim() : null }; })()`);
  await w.evaluate(`(() => { ${BL}.querySelector('.blank-row[data-blank="heiti"] .blank-list').click(); return 1; })()`); await w.evaluate(settle);
  check('a text blank\'s List is unavailable, saying why; pressed, nothing changes and the reason is said',
    tlist.dis === 'true' && tlist.why === 'A text blank cannot be a list.' && (await design(w)).blanks.heiti.list === undefined
    && !(await w.evaluate(`${BL}.querySelector('.blank-row[data-blank="heiti"] .blank-list').checked`)) && (await why()) === 'A text blank cannot be a list.', JSON.stringify({ tlist, why: await why() }));
  await selectTo(w, BL, '#dz-blank-add-kind', 'text');
  await click(w, BL, '.blank-add-btn');
  await setInput(w, BL, '#dz-fill-text', 'Hæ', 'change');
  const fillHas = (await usesNow(w))[0].fill.text;
  const dT = sortedJson(await design(w)), uT = JSON.stringify(await usesNow(w));
  await click(w, BL, '.blank-row[data-blank="text"] .blank-remove');
  const goneD = await design(w), goneU = await usesNow(w);
  await w.evaluate(`(${R}.querySelector('.undo').click(), 1)`); await w.evaluate(settle);
  const backT = [sortedJson(await design(w)) === dT, JSON.stringify(await usesNow(w)) === uT];
  check('a blank filled in a use, removed: its key goes from every use in the same edit, and one Undo brings back both',
    fillHas === 'Hæ' && !goneD.blanks.text && goneU.every(u => !('text' in u.fill)) && backT.every(Boolean), JSON.stringify({ fillHas, goneU, backT }));
  await click(w, BL, '.blank-row[data-blank="text"] .blank-remove');

  section('panels: Reads to a blank and back, New blank');
  await pickPath(w, 'root.children.0');
  const r0 = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-reads-how option')].map(o => o.value + ':' + o.textContent.trim())`);
  check('a Text\'s Reads: Own text, the blank, New blank…', JSON.stringify(r0) === JSON.stringify(['own:Own text', 'blank:heiti:A blank: Heiti', 'new:New blank…']), JSON.stringify(r0));
  const before = sortedJson(await design(w));
  await selectTo(w, SET, '#dz-set-reads-how', 'own');
  const own = (await design(w)).root.children[0];
  const shownOwn = await readsShown(w);
  check('…Own text: the part has text and no blank, and Reads shows Own text', own.text === 'Text' && own.blank === undefined && await w.evaluate(`!!${SET}.querySelector('#dz-set-text')`)
    && shownOwn === 'own|Own text', JSON.stringify({ own, shownOwn }));
  await selectTo(w, SET, '#dz-set-reads-how', 'blank:heiti');
  const shownBack = await readsShown(w);
  check('…and back to the blank: the design as before (JSON compared, keys in order), Reads showing it', sortedJson(await design(w)) === before && shownBack === 'blank:heiti|A blank: Heiti',
    JSON.stringify({ p: (await design(w)).root.children[0], shownBack }));
  // Back and forth again on the same select: each option has been picked once
  // already, which is when a select stops following its options' `selected`.
  const trips = [];
  for (const v of ['own', 'blank:heiti', 'own', 'blank:heiti']) {
    await selectTo(w, SET, '#dz-set-reads-how', v);
    trips.push(await readsShown(w));
  }
  check('…picked back and forth twice more, Reads shows each pick',
    JSON.stringify(trips) === JSON.stringify(['own|Own text', 'blank:heiti|A blank: Heiti', 'own|Own text', 'blank:heiti|A blank: Heiti'])
    && sortedJson(await design(w)) === before, JSON.stringify(trips));
  // And as a person picks: the arrow keys on the focused select.
  const keyTrips = [];
  for (const v of ['own', 'blank:heiti', 'own', 'blank:heiti']) {
    const at = await w.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-reads-how'); s.focus(); const vs = [...s.options].map(o => o.value); return [vs.indexOf(s.value), vs.indexOf(${JSON.stringify(v)})]; })()`);
    const d = at[1] - at[0];
    for (let i = 0; i < Math.abs(d); i++) await w.key(d > 0 ? 'ArrowDown' : 'ArrowUp', d > 0 ? 'ArrowDown' : 'ArrowUp', d > 0 ? 40 : 38);
    await w.evaluate(settle);
    keyTrips.push(await readsShown(w) + '|' + JSON.stringify((await design(w)).root.children[0].blank ?? null));
  }
  check('…picked by the arrow keys, Reads shows each pick and the part reads it',
    JSON.stringify(keyTrips) === JSON.stringify(['own|Own text|null', 'blank:heiti|A blank: Heiti|"heiti"', 'own|Own text|null', 'blank:heiti|A blank: Heiti|"heiti"']),
    JSON.stringify(keyTrips));
  await pickPath(w, 'root.children.2');
  await selectTo(w, SET, '#dz-set-reads-how', 'new');
  const nb = await design(w);
  const nbName = nb.root.children[2].blank;
  const shownNew = await readsShown(w);
  check('a Button\'s New blank…: a light blank labelled after the part, and the button reading it, in one edit; Reads showing it',
    !!nbName && nb.blanks[nbName]?.kind === 'light' && !nb.blanks[nbName].list && typeof nb.blanks[nbName].label === 'string' && nb.root.children[2].entity === undefined
    && shownNew === `blank:${nbName}|A blank: ${nb.blanks[nbName]?.label}`, JSON.stringify({ b: nb.blanks, p: nb.root.children[2], shownNew }));
  await w.evaluate(`(${R}.querySelector('.undo').click(), 1)`); await w.evaluate(settle);
  check('…one Undo takes both away', sortedJson(await design(w)) === before);

  section('panels: a Repeating block, a list\'s fill, and a Total of a list');
  await click(w, R, 'header .save');
  await click(w, R, '.back'); await w.evaluate(settle);
  await click(w, R, '.new-design');
  await setInput(w, R, '#dz-new-name', 'Prufa');
  await click(w, R, 'input[name="dz-for"][value="panel"]');
  await click(w, R, 'input[name="dz-panel-start"][value="blank"]');
  await click(w, R, '.create'); await sleep(300); await w.evaluate(settle);
  check('a panel with no blanks: no "Blanks are empty" line, Shown as with No use', !(await w.evaluate(`!!${WR}.querySelector('.blanks-empty')`))
    && JSON.stringify(await w.evaluate(`[...${WR}.querySelectorAll('#dz-use option')].map(o => o.textContent.trim())`)) === JSON.stringify(['No use', 'New use…']));
  await click(w, WR, '.repeat-block');
  const ra = await w.evaluate(`(() => { const a = ${WR}.querySelector('.repeat-ask'); return { ask: a?.getAttribute('aria-label'), opts: [...(a?.querySelectorAll('option') ?? [])].map(o => o.value), focus: (${DEEP})?.tagName }; })()`);
  check('Repeating block with no list: it offers to make one, a kind picker focused, every kind but text', ra.ask === 'Make a list to repeat' && ra.opts.join() === 'light,switch,heating,climate,sensor,scene' && ra.focus === 'SELECT', JSON.stringify(ra));
  await click(w, WR, '.repeat-add');
  const rb = await design(w);
  const each = rb.root.children.find(c => c.type === 'each');
  check('…Add: a Lights list blank and the block over it, 12 × 6, its part a dimming button reading each item, one edit',
    rb.blanks?.lights?.kind === 'light' && rb.blanks.lights.list === true && each?.of === 'lights' && each.at.w === 12 && each.at.h === 6
    && each.children[0].type === 'button' && each.children[0].blank === 'item' && each.children[0].dim === true, JSON.stringify(rb));
  check('…the "Blanks are empty" line, with no use', (await text(w, WR, '.blanks-empty')) === 'Blanks are empty. Make a use to fill them.', await text(w, WR, '.blanks-empty'));
  await pickPath(w, `root.children.${rb.root.children.indexOf(each)}`);
  const rs = await w.evaluate(`(() => { const s = ${SET}; return { h: s.querySelector('h4')?.textContent.trim(), rep: [...(s.querySelector('#dz-set-repeats')?.options ?? [])].map(o => o.value + ':' + o.textContent.trim()),
    cols: !!s.querySelector('#dz-set-columns') }; })()`);
  check('the block\'s settings: Repeating block, Repeats (its list) and Columns', rs.h === 'Repeating block' && JSON.stringify(rs.rep) === JSON.stringify(['lights:Lights']) && rs.cols, JSON.stringify(rs));
  await setInput(w, SET, '#dz-set-columns', '9', 'change');
  check('…Columns 9 is set to 6', (await design(w)).root.children.find(c => c.type === 'each').columns === 6 && (await w.evaluate(`${SET}.querySelector('#dz-set-columns').value`)) === '6');
  await setInput(w, SET, '#dz-set-columns', '', 'change');
  await selectTo(w, WR, '#dz-use', 'new');
  await setInput(w, WR, '#dz-use-name', 'Prófun');
  await click(w, WR, '.use-form .make');
  const lights = await w.evaluate(`Object.keys(window.__hass.states).filter(id => id.startsWith('light.'))`);
  const fillN = async (n) => {
    const now = (await usesNow(w))[0].fill.lights ?? [];
    for (let i = now.length; i < n; i++) {
      await setInput(w, BL, '.fill-blank[data-blank="lights"] .fill-add input', lights[i % lights.length]);
      await click(w, BL, '.fill-blank[data-blank="lights"] .fill-add-btn');
    }
    return benchCells(w);
  };
  const drawn = [await fillN(1), await fillN(4), await fillN(7)];
  check('…filled with 1, 4 and 7 lights by Add: the block draws 1, 4 and 7 cells', drawn.join() === '1,4,7', JSON.stringify(drawn));
  const l0 = (await usesNow(w))[0].fill.lights;
  await click(w, BL, '.fill-blank[data-blank="lights"] .fill-item[data-index="1"] .fill-up');
  const l1 = (await usesNow(w))[0].fill.lights;
  check('Up moves an item, focus on its Up button in the new place', l1[0] === l0[1] && l1[1] === l0[0] && (await w.evaluate(`(${DEEP})?.className`)) === 'fill-up', JSON.stringify({ l0, l1, focus: await w.evaluate(`(${DEEP})?.className`) }));
  await w.key('Enter', 'Enter', 13); await w.evaluate(settle);
  check('…Enter on the first item\'s Up moves nothing and says why', JSON.stringify((await usesNow(w))[0].fill.lights) === JSON.stringify(l1) && (await text(w, BL, '.blanks-why')) === 'It is already the first.', await text(w, BL, '.blanks-why'));
  await setInput(w, BL, '.fill-blank[data-blank="lights"] .fill-item[data-index="0"] .fill-name', 'Lampi', 'change');
  check('…a Name typed: the item { entity, name }', JSON.stringify((await usesNow(w))[0].fill.lights[0]) === JSON.stringify({ entity: l0[1], name: 'Lampi' }),
    JSON.stringify((await usesNow(w))[0].fill.lights[0]));
  await setInput(w, BL, '.fill-blank[data-blank="lights"] .fill-add input', 'sensor.ekki_til');
  await click(w, BL, '.fill-blank[data-blank="lights"] .fill-add-btn');
  check('…an entity not of the kind is refused, said', (await usesNow(w))[0].fill.lights.length === 7 && (await text(w, BL, '.blanks-why')) === 'Pick a light from the list.', await text(w, BL, '.blanks-why'));
  // Undo and redo across a design edit and a fill edit.
  const dA = JSON.stringify(await design(w)), uA = JSON.stringify(await usesNow(w));
  await setInput(w, BL, '.blank-row[data-blank="lights"] .blank-label', 'Ljós', 'change');
  const dB = JSON.stringify(await design(w));
  await click(w, BL, '.fill-blank[data-blank="lights"] .fill-item[data-index="6"] .fill-remove');
  const uC = JSON.stringify(await usesNow(w));
  const undo = () => w.evaluate(`(${R}.querySelector('.undo').click(), 1)`).then(() => w.evaluate(settle));
  const redo = () => w.evaluate(`(${R}.querySelector('.redo').click(), 1)`).then(() => w.evaluate(settle));
  await undo();
  const s1 = [JSON.stringify(await design(w)) === dB, JSON.stringify(await usesNow(w)) === uA];
  await undo();
  const s2 = [JSON.stringify(await design(w)) === dA, JSON.stringify(await usesNow(w)) === uA];
  await redo(); await redo();
  const s3 = [JSON.stringify(await design(w)) === dB, JSON.stringify(await usesNow(w)) === uC, (await benchCells(w)) === 6];
  check('Undo and Redo step through a design edit and a fill edit, one step each, the workbench redrawn', [...s1, ...s2, ...s3].every(Boolean), JSON.stringify({ s1, s2, s3 }));
  // Total of a list: a sensor list and a value reading its total.
  await selectTo(w, BL, '#dz-blank-add-kind', 'sensor');
  await click(w, BL, '.blank-add-btn');
  const sb = Object.keys((await design(w)).blanks).find(k => k !== 'lights');
  await w.evaluate(`(() => { ${BL}.querySelector('.blank-row[data-blank="${sb}"] .blank-list').click(); return 1; })()`); await w.evaluate(settle);
  await click(w, WR, '.crumbs button');
  const valueBtn = await w.evaluate(`(() => { const b = [...${WR}.querySelectorAll('.palette .part')].find(x => x.textContent.trim() === 'Value'); if (!b) return false; b.click(); return true; })()`);
  await w.evaluate(settle);
  const dv = await design(w);
  const vi = dv.root.children.findIndex(c => c.type === 'value');
  if (valueBtn && vi >= 0) {
    await pickPath(w, `root.children.${vi}`);
    const vo = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-reads-how option')].map(o => o.value + ':' + o.textContent.trim())`);
    await selectTo(w, SET, '#dz-set-reads-how', `sum:${sb}`);
    const vv = (await design(w)).root.children[vi];
    const shownSum = await readsShown(w);
    check('a value\'s Reads offers Total of a sensor list; picked, it reads the sum and no entity, and Reads shows it', vo.some(o => o.startsWith(`sum:${sb}:Total of `)) && vv.sum === sb && vv.entity === undefined
      && shownSum?.startsWith(`sum:${sb}|Total of `), JSON.stringify({ vo, vv, shownSum, blanks: (await design(w)).blanks }));
  } else check('a value added from Parts', false, JSON.stringify({ valueBtn, kinds: dv.root.children.map(c => c.type), said: await text(w, WR, '.refusal'), parts: await w.evaluate(`[...${WR}.querySelectorAll('.palette .part')].map(x => x.textContent.trim() + (x.getAttribute('aria-disabled') ? '!' : ''))`) }));
  // Save and reopen equal; Duplicate copies the uses.
  const dS = JSON.stringify(await design(w)), uS = JSON.stringify(await usesNow(w));
  await click(w, R, 'header .save');
  await click(w, R, '.back'); await w.evaluate(settle);
  await click(w, R, '.panels .row[data-id="prufa"] .open'); await sleep(200); await w.evaluate(settle);
  check('Save and reopen: the same design and the same uses', JSON.stringify(await design(w)) === dS && JSON.stringify(await usesNow(w)) === uS, JSON.stringify(await usesNow(w)));
  await click(w, R, '.back'); await w.evaluate(settle);
  await click(w, R, '.panels .row[data-id="prufa"] .duplicate'); await w.evaluate(settle);
  const dup = JSON.parse(await w.evaluate(`JSON.stringify(window.__userData[${JSON.stringify(PANEL_KEY)}])`)).designs.find(d => d.id === 'prufa_copy');
  check('Duplicate copies the uses', !!dup && JSON.stringify(dup.uses) === uS, JSON.stringify(dup?.uses));

  section('panels: Use on a display for each use');
  await click(w, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(200); await w.evaluate(settle);
  await w.evaluate(`${R}.querySelector('.display-btn').focus()`);
  await w.key('Enter', 'Enter', 13); await w.evaluate(settle);
  const dd = await w.evaluate(`(() => { const p = ${R}.querySelector('#dz-display'); const s = p?.querySelector('#dz-display-use');
    return { opts: [...(s?.options ?? [])].map(o => o.textContent.trim()), yaml: p?.querySelector('textarea')?.value, paste: p?.querySelector('.display-paste')?.textContent.trim(),
      copyAll: !!p?.querySelector('.copy-all'), copy: !!p?.querySelector('.copy') }; })()`);
  const dEl = await design(w), uEl = await usesNow(w);
  check('Use on a display: a use picker (the uses), the YAML for the first, Copy and no Copy all, "For Eldhús. Paste it…"',
    JSON.stringify(dd.opts) === JSON.stringify(uEl.map(u => u.name)) && dd.copy && !dd.copyAll && dd.paste === `For ${uEl[0].name}. Paste it as the only card of a view of type Panel.`
    && JSON.stringify(yamlLoad(dd.yaml)) === JSON.stringify(cardWant(dEl, uEl[0].fill)), JSON.stringify({ ...dd, yaml: dd.yaml?.slice(0, 300) }));
  await setInput(w, R, '#dz-display-use', '1', 'change');
  const d2 = await w.evaluate(`(() => { const p = ${R}.querySelector('#dz-display'); return { yaml: p?.querySelector('textarea')?.value, paste: p?.querySelector('.display-paste')?.textContent.trim() }; })()`);
  check('…Gangur picked: its YAML, parsed back equal to the panel card\'s config for it, its line',
    JSON.stringify(yamlLoad(d2.yaml)) === JSON.stringify(cardWant(dEl, uEl[1].fill)) && d2.paste === `For ${uEl[1].name}. Paste it as the only card of a view of type Panel.`, JSON.stringify(d2));
  if (PANEL_SHOT) { await w.mouse.move(2, 790, false); await sleep(200); await w.shot(PANEL_SHOT.replace('{v}', '-display-uses')); }
  await w.key('Escape', 'Escape', 27); await w.evaluate(settle);
  if (PANEL_SHOT) {
    await pickPath(w, 'root.children.1');
    await w.evaluate(`${BL}.querySelector('.blank-row[data-blank="lights"] .blank-label')?.scrollIntoView({ block: 'center' })`);
    await w.mouse.move(2, 790, false); await sleep(200); await w.shot(PANEL_SHOT.replace('{v}', '-blanks'));
    await w.evaluate(`${BL}.querySelector('#dz-fill-h')?.scrollIntoView({ block: 'start' })`);
    await sleep(150); await w.shot(PANEL_SHOT.replace('{v}', '-fill'));
  }
  check('no page error and no service call', w.errors.length === 0 && (await actuations(w)).length === 0, JSON.stringify(w.errors));
  await w.close();

  section('panels: Blanks on a phone');
  for (const width of [412, 360, 320]) {
    const ph = await newPage('dist', CONFIG, [width, 915], false, 'module', 'off', false, 'panel');
    await forgetStored(ph);
    await ph.phone();
    await ph.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PB_STORE)}; return 1; })()`);
    await openDesigner(ph);
    await click(ph, R, '.panels .row[data-id="eldhus_veggur"] .open');
    await ph.evaluate(HIDE_EDITOR);
    await sleep(200);
    const tabs = await ph.evaluate(`[...${WR}.querySelectorAll('[role="tab"]')].map(t => t.dataset.tab)`);
    await chooseTab(ph, 'blanks');
    const fit = await ph.evaluate(PHONE_PANEL_FIT(width));
    const hs = await ph.evaluate(`(() => { const b = ${BL}; const vis = (e) => e.getClientRects().length > 0;
      return { shown: vis(${WR}.querySelector('hdd-dz-blanks')), settings: vis(${WR}.querySelector('hdd-dz-settings')),
        small: [...b.querySelectorAll('.blank-row input:not([type=checkbox]), .blank-row select, .blank-row button, .fill-item input, .fill-acts button, .fill-add input, .fill-add button, .blank-add select, .blank-add button, .fill-blank input')]
          .filter(e => vis(e) && e.getBoundingClientRect().height < 40).map(e => e.className).slice(0, 6) }; })()`);
    check(`on a phone at ${width} px: a Blanks tab after Settings shows the panel alone, its controls 40 px, nothing past the screen`,
      JSON.stringify(tabs) === JSON.stringify(['parts', 'outline', 'settings', 'blanks', 'preview']) && hs.shown && !hs.settings && hs.small.length === 0
      && fit.wide.length === 0 && fit.sw <= fit.iw, JSON.stringify({ tabs, hs, wide: fit.wide }));
    if (PANEL_SHOT && width === 412) { await ph.shot(PANEL_SHOT.replace('{v}', '-blanks-phone')); }
    await ph.evaluate(`(window.__ed.style.display = '', 1)`);
    check(`…no page error at ${width} px`, ph.errors.length === 0, JSON.stringify(ph.errors));
    await ph.close();
  }
}

// ── panels: a YAML text list, uses of shapes another version wrote, a low screen ──

/** A panel written in YAML with a text list blank and a repeating block over it. */
const PANEL_TEXTS = { name: 'Orð', panel: true, screen: { width: 464, height: 404 },
  blanks: { ord: { kind: 'text', list: true, label: 'Orð' }, heiti: { kind: 'text', label: 'Heiti' } },
  root: { type: 'canvas', children: [
    { type: 'text', blank: 'heiti', at: { x: 1, y: 1, w: 12, h: 1 } },
    { type: 'each', of: 'ord', children: [{ type: 'text', blank: 'item' }], at: { x: 1, y: 2, w: 12, h: 4 } }] } };
const ODD_STORE = { version: 1, designs: [
  { id: 'ord', name: 'Orð', kind: 'panel', design: PANEL_TEXTS, updated: T, uses: [{ name: 'Stofa', fill: { heiti: 'Stofa', ord: ['a', 'b'] }, skjar: 'veggur-stofa' }] },
  { id: 'skrytid', name: 'Skrýtið', kind: 'panel', design: { ...PANEL_TEXTS, name: 'Skrýtið' }, updated: T, uses: { gamalt: true } }] };

/** Typing in the Blanks panel while Home Assistant pushes; Settings' controls
 *  set back when a change is refused; the work each push costs on a panel; and
 *  a panel on a phone fitting its sticky block. */
async function panelFields() {
  section('panels: typing in the Blanks panel while Home Assistant pushes');
  const w = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(w);
  const effectYaml = { ...PANEL_YAML, root: { ...PANEL_YAML.root, children: PANEL_YAML.root.children.map((c, i) => (i === 2 ? { ...c, effect: 'Regnbogi' } : c)) } };
  await w.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify({ version: 1, designs: [{ ...PB_STORE.designs[0], design: effectYaml }] })}; return 1; })()`);
  await openDesigner(w);
  await click(w, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(300); await w.evaluate(settle);
  await selectTo(w, BL, '#dz-blank-add-kind', 'sensor');
  await click(w, BL, '.blank-add-btn');
  const single = await w.evaluate(`[...${BL}.querySelectorAll('.blank-row')].map(r => r.dataset.blank).find(n => n !== 'title' && n !== 'lights') ?? null`);
  const before = JSON.stringify(await design(w)), usesBefore = JSON.stringify(await usesNow(w));
  const item = '.fill-blank[data-blank="lights"] .fill-item[data-index="0"]';
  for (const [sel, first, rest] of [['.blank-row[data-blank="title"] .blank-label', 'Heit', 'i'], ['.blank-row[data-blank="title"] .blank-name', 'heit', 'i'],
    ['#dz-fill-title', 'Eld', 'hús'], [`#dz-fill-${single}`, 'sensor.stofa', '_hiti'], [`${item} .fill-entity`, 'light.stofa', '_lampi'],
    [`${item} .fill-name`, 'Loft', 'ljós'], [`${item} .fill-icon`, 'mdi:', 'lamp']]) {
    const t = await typeUnderPushes(w, BL, sel, first, rest, D);
    check(`the Blanks panel, ${sel} typed while Home Assistant adds entities and replaces the registry: the text kept, focus kept`,
      t.mid === first && t.end === first + rest && t.focused, JSON.stringify(t));
  }
  const nm = await typeUnderPushes(w, R, '.name-input', 'Eldhús', ' veggur', D);
  check('…the design\'s name typed while Home Assistant pushes: the text kept', nm.mid === 'Eldhús' && nm.end === 'Eldhús veggur' && nm.focused, JSON.stringify(nm));
  await w.evaluate(`(${R}.querySelector('.undo').focus(), 1)`); await w.evaluate(settle);
  check('…nothing edited by the typing: the design and the uses as they were', JSON.stringify(await design(w)) === before && JSON.stringify(await usesNow(w)) === usesBefore);
  // A push that changes no entity's id or name draws the Blanks panel no more.
  const drawn = await w.evaluate(`(async () => { const b = ${WR}.querySelector('hdd-dz-blanks'); let n = 0; const o = Object.getPrototypeOf(b).render;
    b.render = function () { n++; return o.call(this); };
    const h = window.__hass; const id = Object.keys(h.states).find(k => k.startsWith('light.'));
    for (let i = 0; i < 5; i++) { const x = { ...window.__hass, states: { ...window.__hass.states, [id]: { ...h.states[id], state: i % 2 ? 'on' : 'off', last_updated: String(i) } } }; window.__hass = x; ${D}.hass = x;
      await new Promise(r => setTimeout(r, 40)); await b.updateComplete; }
    delete b.render; return n; })()`);
  check('five pushes that change only a light\'s state: the Blanks panel draws none of them', drawn === 0, String(drawn));

  section('panels: a refused change sets its control back');
  // The workbench refuses: a listener in the capture phase on the workbench's
  // shadow root marks every patch refused, so its own listener never sees it.
  const refuseAll = `(() => { window.__refuseP = (e) => { e.stopPropagation(); e.detail.refused = 'no'; };
    ${WR}.addEventListener('hdd-dz-patch', window.__refuseP, true); return 1; })()`;
  const refuseOff = `(() => { ${WR}.removeEventListener('hdd-dz-patch', window.__refuseP, true); return 1; })()`;
  await pickPath(w, 'root.children.0');
  const sizeSel = await w.evaluate(`(() => { const s = ${SET}.querySelector('select[data-value]'); return s ? { id: s.id, value: s.value, other: [...s.options].map(o => o.value).find(v => v !== s.value) } : null; })()`);
  await w.evaluate(refuseAll);
  if (sizeSel) await selectTo(w, SET, `#${sizeSel.id}`, sizeSel.other);
  const sizeNow = sizeSel ? await w.evaluate(`${SET}.querySelector('#${sizeSel.id}').value`) : null;
  const sizeDesign = JSON.stringify(await design(w));
  check('a select in Settings whose change is refused shows what the part still has', !!sizeSel && sizeNow === sizeSel.value && sizeDesign === before, JSON.stringify({ sizeSel, sizeNow }));
  await w.evaluate(refuseOff);
  // The button with an effect: Dim on hold refused by the validator, the box set back.
  await pickPath(w, 'root.children.2');
  const dimBox = await w.evaluate(`!!${SET}.querySelector('#dz-set-dim')`);
  if (dimBox) await w.evaluate(`(() => { const b = ${SET}.querySelector('#dz-set-dim'); b.click(); return 1; })()`);
  await w.evaluate(settle);
  const dimNow = await w.evaluate(`({ checked: ${SET}.querySelector('#dz-set-dim')?.checked ?? null, dim: ${WB}.design.root.children[2].dim ?? null })`);
  check('Dim on hold on a button with an effect: refused by the validator, the box unticked again, the design unchanged',
    dimBox && dimNow.checked === false && dimNow.dim === null, JSON.stringify({ dimBox, ...dimNow }));
  await w.close();

  section('panels: the work a push costs');
  const big = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panelbig');
  await forgetStored(big);
  await big.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PB_STORE)}; return 1; })()`);
  await openDesigner(big);
  await click(big, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(300); await big.evaluate(settle);
  await pickPath(big, 'root.children.2');
  const TIMED = `[${WB}, ${WR}.querySelector('hdd-dz-blanks'), ${WR}.querySelector('hdd-dz-settings'), ${PV}]`;
  const timing = await big.evaluate(`(async () => { const els = ${TIMED}.filter(Boolean); let ms = 0;
    const each = new Map();
    const undo = els.map(el => { const upd = Object.getPrototypeOf(el).update; el.update = function (c) { const t = performance.now(); try { return upd.call(this, c); } finally { const d = performance.now() - t; ms += d; each.set(el.localName, (each.get(el.localName) ?? 0) + d); } }; return () => { delete el.update; }; });
    const h = window.__hass; const ids = Object.keys(h.states).filter(k => k.startsWith('sensor.taeki_'));
    const N = 20;
    for (let i = 0; i < N; i++) { const id = ids[i % ids.length]; const x = { ...window.__hass, states: { ...window.__hass.states, [id]: { ...window.__hass.states[id], state: String(100 + i) } } };
      window.__hass = x; ${D}.hass = x; await new Promise(r => setTimeout(r, 30)); for (const el of els) await el.updateComplete; }
    undo.forEach(f => f()); return { perPush: ms / N, each: [...each].map(([k, v]) => k + ' ' + (v / N).toFixed(2)).join(', ') }; })()`);
  console.log(`NOTE panel designer, 300 devices and 300 lights: ${timing.perPush.toFixed(2)} ms of workbench, Blanks, Settings and Preview update per state push (${timing.each})`);
  const tile = await centre(big, `${WR}.querySelector('.tile-wrap .panel-frame')`);
  const part = await centre(big, `${WR}.querySelector('.palette .part')`);
  const dragMs = await (async () => {
    await big.evaluate(`(() => { const el = ${WB}; window.__dms = 0; window.__dn = 0; const upd = Object.getPrototypeOf(el).update;
      el.update = function (c) { const t = performance.now(); try { return upd.call(this, c); } finally { window.__dms += performance.now() - t; window.__dn++; } }; return 1; })()`);
    await big.drag(part, { x: tile.x, y: tile.y }, { steps: 30, beforeRelease: () => big.key('Escape', 'Escape', 27) });
    return big.evaluate(`(() => { delete ${WB}.update; return { per: window.__dms / Math.max(1, window.__dn), n: window.__dn }; })()`);
  })();
  console.log(`NOTE …a drag over the panel: ${dragMs.per.toFixed(2)} ms of workbench update per render, ${dragMs.n} renders`);
  check('no uncaught exception on the page', big.errors.length === 0, JSON.stringify(big.errors));
  await big.close();

  section('panels: on a phone the whole panel shows in the sticky block');
  for (const [pw, ph] of [[412, 915], [360, 800], [915, 412]]) {
    const q = await newPage('dist', CONFIG, [pw, ph], false, 'module', 'off', false, 'panel');
    await forgetStored(q);
    await q.phone();
    await q.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PANEL_STORE)}; return 1; })()`);
    await openDesigner(q);
    await click(q, R, '.panels .row[data-id="eldhus_veggur"] .open');
    await q.evaluate(HIDE_EDITOR);
    await sleep(400); await q.evaluate(settle);
    const FIT = `(() => { const s = ${WR}.querySelector('.stage'); const f = ${WR}.querySelector('.panel-frame'); if (!s || !f) return null;
      const sr = s.getBoundingClientRect(), fr = f.getBoundingClientRect();
      return { narrow: ${WB}.narrow, block: [Math.round(sr.top), Math.round(sr.bottom)], frame: [Math.round(fr.top), Math.round(fr.bottom), Math.round(fr.width)], scrolls: s.scrollHeight > s.clientHeight + 1,
        sh: [s.scrollHeight, s.clientHeight, [...s.children].map(c => c.className.split(' ')[0] + ':' + Math.round(c.getBoundingClientRect().height)).join(' ')],
        scale: ${WR}.querySelector('.panel-scale')?.textContent ?? null }; })()`;
    const fit = await q.evaluate(FIT);
    check(`at ${pw} × ${ph}: the panel inside the sticky block, top to bottom, and the block does not scroll`,
      !!fit && fit.narrow && fit.frame[0] >= fit.block[0] && fit.frame[1] <= fit.block[1] + 1 && !fit.scrolls, JSON.stringify(fit));
    if (PANEL_SHOT) await q.shot(PANEL_SHOT.replace('{v}', `-phone-${pw}x${ph}`));
    // The panels hidden under the handle: the block fills the height above the
    // tab strip, and the panel takes that room.
    if (pw > ph) {
      await click(q, WR, '.sheet-handle'); await sleep(300); await q.evaluate(settle);
      const low = await q.evaluate(FIT);
      check(`…at ${pw} × ${ph} with the panels hidden: the panel drawn larger, still inside the block, nothing scrolling`,
        !!low && !!fit && parseInt(low.scale, 10) > parseInt(fit.scale, 10) && low.frame[0] >= low.block[0] && low.frame[1] <= low.block[1] + 1 && !low.scrolls, JSON.stringify(low));
    }
    await q.close();
  }
}

async function panelOdd() {
  section('panels: a text list written in YAML, odd stored uses, a low screen');
  const panelsOf = (pg) => pg.evaluate(`JSON.stringify(window.__userData[${JSON.stringify(PANEL_KEY)}] ?? null)`).then(JSON.parse);
  const w = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(w);
  await w.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(ODD_STORE)}; return 1; })()`);
  await openDesigner(w);
  await click(w, R, '.panels .row[data-id="ord"] .open'); await sleep(300); await w.evaluate(settle);
  const tl = await w.evaluate(`(() => { const b = ${BL}; const row = (n) => b.querySelector('.blank-row[data-blank="' + n + '"] .blank-list');
    return { note: b.querySelector('.fill-text-list')?.textContent.trim(), editor: !!b.querySelector('.fill-blank[data-blank="ord"] .fill-add'),
      ordList: [row('ord').checked, row('ord').getAttribute('aria-disabled')], heitiList: row('heiti').getAttribute('aria-disabled') }; })()`);
  check('a YAML text list opens: its Fill a line saying it is not filled here, its List ticked and available (it can stop being one), a single text\'s List unavailable',
    tl.note === 'Orð: a list of texts is not filled here.' && !tl.editor && tl.ordList[0] === true && tl.ordList[1] === null && tl.heitiList === 'true', JSON.stringify(tl));
  await click(w, WR, '.repeat-block');
  const ra = await w.evaluate(`${WR}.querySelector('.repeat-ask')?.getAttribute('aria-label') ?? null`);
  check('…Repeating block does not offer the text list: it asks to make a list', ra === 'Make a list to repeat', ra);
  await click(w, WR, '.repeat-cancel');
  await click(w, R, 'header .save'); await w.evaluate(settle);
  const s0 = (await panelsOf(w)).designs.find(d => d.id === 'ord');
  check('…saved untouched: its design and uses byte for byte', JSON.stringify(s0.design) === JSON.stringify(PANEL_TEXTS) && JSON.stringify(s0.uses) === JSON.stringify(ODD_STORE.designs[0].uses),
    JSON.stringify(s0));
  await setInput(w, BL, '#dz-fill-heiti', 'Stofan', 'change');
  await click(w, R, 'header .save'); await w.evaluate(settle);
  const s1 = (await panelsOf(w)).designs.find(d => d.id === 'ord');
  check('…a fill edited and saved: the use\'s own other keys kept, its text list fill as it was', JSON.stringify(s1.uses) === JSON.stringify([{ name: 'Stofa', fill: { heiti: 'Stofan', ord: ['a', 'b'] }, skjar: 'veggur-stofa' }]),
    JSON.stringify(s1.uses));
  // Stored uses that are not a list: no uses shown, kept as they are.
  await click(w, R, '.back'); await w.evaluate(settle);
  await click(w, R, '.panels .row[data-id="skrytid"] .open'); await sleep(300); await w.evaluate(settle);
  const opts = await w.evaluate(`[...${WR}.querySelectorAll('#dz-use option')].map(o => o.textContent.trim())`);
  await click(w, R, 'header .save'); await w.evaluate(settle);
  const s2 = (await panelsOf(w)).designs.find(d => d.id === 'skrytid');
  check('stored uses that are not a list: no use shown; saved untouched, kept as they are', JSON.stringify(opts) === JSON.stringify(['No use', 'New use…']) && JSON.stringify(s2.uses) === JSON.stringify({ gamalt: true }),
    JSON.stringify({ opts, uses: s2.uses }));
  await selectTo(w, WR, '#dz-use', 'new');
  await setInput(w, WR, '#dz-use-name', 'Ný');
  await click(w, WR, '.use-form .make');
  await click(w, R, 'header .save'); await w.evaluate(settle);
  const s3 = (await panelsOf(w)).designs.find(d => d.id === 'skrytid');
  check('…a use made and saved: the new use, then what was stored, whole, after it', JSON.stringify(s3.uses) === JSON.stringify([{ name: 'Ný', fill: {} }, { gamalt: true }]), JSON.stringify(s3.uses));
  check('no page error and no service call', w.errors.length === 0 && (await actuations(w)).length === 0, JSON.stringify(w.errors));
  await w.close();

  // A Custom screen of 4 rows (1280 × 400): the Room start is a valid design.
  const lo = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(lo);
  await openDesigner(lo);
  await click(lo, R, '.new-design');
  await setInput(lo, R, '#dz-new-name', 'Lágur');
  await click(lo, R, 'input[name="dz-for"][value="panel"]');
  await click(lo, R, 'input[name="dz-panel-screen"][value="custom"]');
  await setInput(lo, R, '#dz-panel-w', '1280', 'change');
  await setInput(lo, R, '#dz-panel-h', '400', 'change');
  await click(lo, R, 'input[name="dz-panel-start"][value="room"]');
  await click(lo, R, '.create'); await sleep(300); await lo.evaluate(settle);
  const ld = await design(lo);
  const errChip = await lo.evaluate(`[...${R}.querySelectorAll('.chip.warn')].some(c => / error/.test(c.textContent))`);
  check('a Room start on a 1280 × 400 screen (4 rows): no error, the lights a row and the heating the last', !errChip && JSON.stringify(ld.screen) === JSON.stringify({ width: 1280, height: 400 })
    && JSON.stringify(ld.root.children.slice(4).map(c => [c.of, c.at.y, c.at.h])) === JSON.stringify([['lights', 3, 1], ['heating', 4, 1]]), JSON.stringify({ errChip, at: ld.root?.children?.map(c => c.at) }));
  check('…no page error', lo.errors.length === 0, JSON.stringify(lo.errors));
  await lo.close();
}

// ── panels: pages ───────────────────────────────────────────────────────────

async function panelPages() {
  const whole = (p) => p.evaluate(`JSON.parse(JSON.stringify(${D}._history.current()))`);
  const strip = (p, root = WR) => p.evaluate(`[...${root}.querySelectorAll('.page-strip button')].map(b => b.textContent.trim() + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''))`);
  const benchRoot = (p) => p.evaluate(`JSON.stringify(${WR}.querySelector('hdd-room-panel')?._config?.design?.root ?? null)`);
  const PCARD2 = `${PR}.querySelector('hdd-room-panel')`;
  const undo = (p) => p.evaluate(`(${R}.querySelector('.undo').click(), 1)`).then(() => p.evaluate(settle));
  const redo = (p) => p.evaluate(`(${R}.querySelector('.redo').click(), 1)`).then(() => p.evaluate(settle));
  section('panels: pages');
  const w = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'off', false, 'panel');
  await forgetStored(w);
  await w.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PB_STORE)}; return 1; })()`);
  await openDesigner(w);
  await click(w, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(300); await w.evaluate(settle);
  // The pictures first: the same views before and after a change to them.
  if (PANEL_SHOT) {
    await pickPath(w, 'root.children.2');
    await w.mouse.move(2, 790, false); await sleep(200); await w.shot(PANEL_SHOT.replace('{v}', '-pages'));
    const ph = await newPage('dist', CONFIG, [412, 915], false, 'module', 'off', false, 'panel');
    await forgetStored(ph);
    await ph.phone();
    await ph.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PB_STORE)}; return 1; })()`);
    await openDesigner(ph);
    await click(ph, R, '.panels .row[data-id="eldhus_veggur"] .open');
    await ph.evaluate(HIDE_EDITOR);
    await sleep(300);
    await ph.shot(PANEL_SHOT.replace('{v}', '-pages-phone'));
    await ph.close();
    await click(w, WR, '.crumbs button');
  }
  const opened = await whole(w);
  check('a panel with a page: the strip Main (pressed), Vifta, + Page; the workbench on the main page', JSON.stringify(await strip(w)) === JSON.stringify(['Main*', 'Vifta', '+ Page'])
    && (await benchRoot(w)) === JSON.stringify(PANEL_YAML.root), JSON.stringify(await strip(w)));
  // Vifta pressed: the workbench draws and edits that page.
  await click(w, WR, '.page-strip .page-btn[data-page="vifta"]');
  const onV = { strip: await strip(w), root: await benchRoot(w), outline: await w.evaluate(`[...${WR}.querySelectorAll('.outline .node')].map(n => n.dataset.path)`),
    undo: await w.evaluate(`${R}.querySelector('.undo').disabled`), prev: await w.evaluate(`${PCARD2}?.page`), prevStrip: await strip(w, PR) };
  check('Vifta pressed: the workbench draws that page (its root), the outline lists its parts, no edit made; Preview follows (its strip and card on Vifta)',
    JSON.stringify(onV.strip) === JSON.stringify(['Main', 'Vifta*', '+ Page']) && onV.root === JSON.stringify(PANEL_YAML.pages.vifta.root)
    && JSON.stringify(onV.outline) === JSON.stringify(['root', 'root.children.0']) && onV.undo && onV.prev === 'vifta' && JSON.stringify(onV.prevStrip) === JSON.stringify(['Main', 'Vifta*']), JSON.stringify(onV));
  const ps = await w.evaluate(`(() => { const s = ${SET}; return { h: s.querySelector('.page-settings h4')?.textContent.trim(), title: s.querySelector('#dz-set-page-title')?.value,
    remove: s.querySelector('.remove-page')?.textContent.trim(), panel: s.querySelector('.panel-settings h4')?.textContent.trim() }; })()`);
  check('…nothing selected on a page: the page settings (Page · Vifta, Title, Remove page) above the Panel settings', ps.h === 'Page · Vifta' && ps.title === 'Vifta' && ps.remove === 'Remove page' && ps.panel === 'Panel', JSON.stringify(ps));
  await setInput(w, SET, '#dz-set-page-title', 'Vifta og ljós', 'change');
  check('…Title typed: one edit, the strip renamed', (await whole(w)).pages.vifta.title === 'Vifta og ljós' && (await strip(w)).includes('Vifta og ljós*'), JSON.stringify(await strip(w)));
  await undo(w);
  check('…one Undo puts the title back, still on the page', (await whole(w)).pages.vifta.title === 'Vifta' && (await strip(w)).includes('Vifta*'));
  // A fill edit is no design edit: on a page the workbench keeps its design
  // object (so a drag or a resize going on is not let go), and draws the fill.
  await w.evaluate(`(window.__wbDesign = ${WB}.design, 1)`);
  await setInput(w, BL, '#dz-fill-title', 'Eldhúsið', 'change');
  const sameObj = await w.evaluate(`${WB}.design === window.__wbDesign`);
  check('…a fill edit on a page: one undo step, the workbench handed the same design, the card drawn with the new fill',
    sameObj && (await usesNow(w))[0].fill.title === 'Eldhúsið' && JSON.parse(await benchFill(w)).title === 'Eldhúsið' && !(await w.evaluate(`${R}.querySelector('.undo').disabled`)),
    JSON.stringify({ sameObj, fill: await benchFill(w) }));
  await undo(w);
  check('…its Undo: the fill as it was, the workbench still handed that design', (await usesNow(w))[0].fill.title === 'Eldhús' && await w.evaluate(`${WB}.design === window.__wbDesign`));
  // A part placed on the page lands there; the main page is untouched.
  await w.clickAt(await centre(w, `${WR}.querySelector('.part[data-part="text"]')`)); await w.evaluate(settle);
  const t1 = await whole(w);
  check('a Text tapped in on the page: on that page, the main page and the blanks as they were', t1.pages.vifta.root.children.length === 2 && t1.pages.vifta.root.children[1].type === 'text'
    && JSON.stringify(t1.root) === JSON.stringify(PANEL_YAML.root) && JSON.stringify(t1.blanks) === JSON.stringify(PANEL_YAML.blanks), JSON.stringify(t1.pages));
  await pickPath(w, 'root.children.1');
  await selectTo(w, SET, '#dz-set-reads-how', 'blank:title');
  const t2 = await whole(w);
  const shownT2 = await readsShown(w);
  check('…its Reads to the blank Room name: the part on the page reads it, Reads showing it', t2.pages.vifta.root.children[1].blank === 'title' && t2.pages.vifta.root.children[1].text === undefined
    && shownT2 === 'blank:title|A blank: Room name', JSON.stringify({ p: t2.pages.vifta.root.children[1], shownT2 }));
  const names2 = await w.evaluate(`(() => { const w = ${WR}; return { outline: w.querySelector('.outline .node')?.textContent.trim(), crumb: w.querySelector('.crumbs button')?.textContent.trim() }; })()`);
  check('…on a page the outline\'s first row and the breadcrumb\'s first crumb name it: Page · Vifta', names2.outline === 'Page · Vifta' && names2.crumb === 'Page · Vifta', JSON.stringify(names2));
  // A repeating block on the page, drawn with the shown use's fill.
  await click(w, WR, '.crumbs button');
  await click(w, WR, '.repeat-block');
  const t3 = await whole(w);
  const eachV = t3.pages.vifta.root.children.find(c => c.type === 'each');
  const cells = await benchCells(w);
  check('…a Repeating block on the page: over Lights, drawn with Eldhús\'s two lights', eachV?.of === 'lights' && cells === 2 && JSON.stringify(t3.root) === JSON.stringify(PANEL_YAML.root), JSON.stringify({ eachV, cells }));
  // A blank renamed in the Blanks panel follows on every page.
  await setInput(w, BL, '.blank-row[data-blank="title"] .blank-name', 'heiti', 'change');
  const t4 = await whole(w), u4 = await usesNow(w);
  check('…a blank renamed on a page follows on the main page, the page and every use, in one edit',
    t4.root.children[0].blank === 'heiti' && t4.pages.vifta.root.children[1].blank === 'heiti' && !!t4.blanks.heiti && u4.every(u => 'heiti' in u.fill), JSON.stringify({ m: t4.root.children[0], p: t4.pages.vifta.root.children[1] }));
  await undo(w);
  check('…one Undo puts it back everywhere', (await whole(w)).root.children[0].blank === 'title' && (await whole(w)).pages.vifta.root.children[1].blank === 'title' && (await usesNow(w)).every(u => 'title' in u.fill));
  // + Page.
  await click(w, WR, '.page-add');
  const t5 = await whole(w);
  const np = Object.keys(t5.pages).find(k => k !== 'vifta');
  check('+ Page: a page "Page 2" with a Back button on its last rows, shown at once, nothing selected',
    !!np && t5.pages[np].title === 'Page 2' && t5.pages[np].root.children[0].go === 'back' && JSON.stringify(await strip(w)) === JSON.stringify(['Main', 'Vifta', 'Page 2*', '+ Page'])
    && (await benchRoot(w)) === JSON.stringify(t5.pages[np].root) && !(await w.evaluate(`!!${WR}.querySelector('.outline .node[aria-current="true"]')`)), JSON.stringify({ np, p: t5.pages?.[np], strip: await strip(w) }));
  const usesBefore = JSON.stringify(await usesNow(w));
  await undo(w);
  check('…one Undo: the page gone, the main page shown, the uses as they were', !(np in ((await whole(w)).pages ?? {})) && JSON.stringify(await strip(w)) === JSON.stringify(['Main*', 'Vifta', '+ Page'])
    && JSON.stringify(await usesNow(w)) === usesBefore, JSON.stringify(await strip(w)));
  await redo(w);
  check('…Redo brings the page back, the main page still shown', np in (await whole(w)).pages && (await strip(w))[0] === 'Main*');
  // A button on the new page made to turn to Vifta.
  await click(w, WR, `.page-strip .page-btn[data-page="${np}"]`);
  await w.clickAt(await centre(w, `${WR}.querySelector('.part[data-part="button"]')`)); await w.evaluate(settle);
  const b0 = (await whole(w)).pages[np].root.children[1];
  await pickPath(w, 'root.children.1');
  const oc = await w.evaluate(`[...${SET}.querySelectorAll('#dz-set-opens option')].map(x => x.value + ':' + x.textContent.trim())`);
  await selectTo(w, SET, '#dz-set-opens', 'vifta');
  const b1 = (await whole(w)).pages[np].root.children[1];
  const go = await w.evaluate(`(() => { const s = ${SET}; return { fields: [...s.querySelectorAll('.field label')].map(l => l.textContent.trim()), more: !!s.querySelector('#dz-set-more'), reads: !!s.querySelector('#dz-set-reads-how') }; })()`);
  check('a button on Page 2: Opens offers Nothing, Vifta and Back; Vifta picked, it turns the page (go), its entity and dim gone in the same edit; its settings Name, Icon and Opens, no Reads or More box',
    b0?.type === 'button' && JSON.stringify(oc) === JSON.stringify([':Nothing', 'vifta:Vifta', 'back:Back']) && b1.go === 'vifta' && b1.entity === undefined && b1.dim === undefined
    && !go.more && !go.reads && JSON.stringify(go.fields.slice(0, 3)) === JSON.stringify(['Name', 'Icon', 'Opens']), JSON.stringify({ b0, oc, b1, go }));
  await selectTo(w, SET, '#dz-set-opens', '');
  const b2 = (await whole(w)).pages[np].root.children[1];
  check('…Opens back to Nothing: the button presses the first entity a button is offered, no go; Reads again', b2.go === undefined && typeof b2.entity === 'string' && b2.entity.length > 0
    && await w.evaluate(`!!${SET}.querySelector('#dz-set-reads-how')`), JSON.stringify(b2));
  // A More box on the main page, and Vifta's Back made to open Page 2.
  await click(w, WR, '.page-strip .page-btn[data-page=""]');
  await pickPath(w, 'root.children.2');
  const mo = await w.evaluate(`(() => { const s = ${SET}; const o = (id) => [...(s.querySelector(id)?.options ?? [])].map(x => x.value + ':' + x.textContent.trim());
    return { opens: o('#dz-set-opens'), more: o('#dz-set-more'), moreNow: s.querySelector('#dz-set-more')?.value }; })()`);
  check('a button on the main page: Opens (Nothing, Vifta, Page 2; no Back) and More box (None, Vifta, Page 2; now Vifta)',
    JSON.stringify(mo.opens) === JSON.stringify([':Nothing', 'vifta:Vifta', `${np}:Page 2`]) && JSON.stringify(mo.more) === JSON.stringify([':None', 'vifta:Vifta', `${np}:Page 2`]) && mo.moreNow === 'vifta', JSON.stringify(mo));
  await selectTo(w, SET, '#dz-set-more', np);
  check('…More box to Page 2: one edit, the button still pressing its light', (await whole(w)).root.children[2].more === np && (await whole(w)).root.children[2].entity === 'light.stofa_loftljos_light_0');
  await click(w, WR, '.page-strip .page-btn[data-page="vifta"]');
  await pickPath(w, 'root.children.0');
  await selectTo(w, SET, '#dz-set-opens', np);
  check('…Vifta\'s Back button\'s Opens to Page 2', (await whole(w)).pages.vifta.root.children[0].go === np, JSON.stringify((await whole(w)).pages.vifta.root.children[0]));
  // Removing the page: refused while either opens it.
  await click(w, WR, `.page-strip .page-btn[data-page="${np}"]`);
  await click(w, SET, '.remove-page');
  const why1 = await text(w, SET, '.page-why');
  check('Remove page while buttons open it: refused, naming the first and its page', np in (await whole(w)).pages && /^Page 2 is opened by .+ on the main page\.$/.test(why1 ?? ''), why1);
  await click(w, WR, '.page-strip .page-btn[data-page=""]');
  await pickPath(w, 'root.children.2');
  await selectTo(w, SET, '#dz-set-more', '');
  await click(w, WR, `.page-strip .page-btn[data-page="${np}"]`);
  await click(w, SET, '.remove-page');
  check('…More box to None: still refused, now naming the button on Vifta', np in (await whole(w)).pages && /^Page 2 is opened by .+ on the Vifta page\.$/.test(await text(w, SET, '.page-why') ?? ''), await text(w, SET, '.page-why'));
  await click(w, WR, '.page-strip .page-btn[data-page="vifta"]');
  await pickPath(w, 'root.children.0');
  await selectTo(w, SET, '#dz-set-opens', 'back');
  check('…its Opens back to Back', (await whole(w)).pages.vifta.root.children[0].go === 'back');
  await click(w, WR, `.page-strip .page-btn[data-page="${np}"]`);
  // Two of the uses' light items open the page: Remove page says they lose their More box.
  await w.evaluate(`(() => { const b = ${WB}; b.uses = [...b.uses, { name: 'Prófun', fill: { lights: [{ entity: 'light.stofa_a', more: '${np}' }, { entity: 'light.stofa_b', more: '${np}' }, 'light.stofa_c'] } }]; return 1; })()`);
  await sleep(50);
  await click(w, SET, '.remove-page');
  const removedSaid = await text(w, WR, '.refusal');
  check('…Remove page says how many of the uses\' items opened it (their More boxes go)', removedSaid === 'Page 2 page removed; 2 items in the uses opened it and lose their More box', removedSaid);
  const t9 = await whole(w);
  check('…unlinked from both: removed, the main page shown', !(np in (t9.pages ?? {})) && 'vifta' in t9.pages && (await strip(w))[0] === 'Main*' && t9.root.children[2].more === undefined, JSON.stringify(await strip(w)));
  if (PANEL_SHOT) {
    await click(w, WR, '.page-strip .page-btn[data-page="vifta"]');
    await w.evaluate(`(${WR}.querySelector('.side').scrollTop = 0, 1)`);
    await w.mouse.move(2, 790, false); await sleep(200); await w.shot(PANEL_SHOT.replace('{v}', '-pages-page'));
    await click(w, WR, '.page-strip .page-btn[data-page=""]');
  }
  // A deleted use comes back with its fill on Undo.
  const usesNow0 = await usesNow(w);
  await selectTo(w, WR, '#dz-use', '1');
  await click(w, WR, '.use-delete'); await click(w, WR, '.use-form .confirm');
  const gone = await usesNow(w);
  await undo(w);
  const back = await usesNow(w);
  check('a use deleted, then Undo: the use back with its fill', gone.length === usesNow0.length - 1 && JSON.stringify(back) === JSON.stringify(usesNow0), JSON.stringify({ gone, back }));
  await selectTo(w, WR, '#dz-use', '0');
  // Preview: its strip, and Live controls (the main button's More box to Vifta again).
  await pickPath(w, 'root.children.2');
  await selectTo(w, SET, '#dz-set-more', 'vifta');
  await click(w, WR, '.crumbs button');
  check('Preview: a strip of Main and Vifta', JSON.stringify(await strip(w, PR)) === JSON.stringify(['Main*', 'Vifta']), JSON.stringify(await strip(w, PR)));
  await click(w, PR, '.page-strip .page-btn[data-page="vifta"]');
  const pv1 = { page: await w.evaluate(`${PCARD2}.page`), inert: await w.evaluate(`${PCARD2}.inert`), wb: await strip(w) };
  check('…Vifta pressed: the preview card (inert) shows it; the workbench stays on its page', pv1.page === 'vifta' && pv1.inert === true && pv1.wb[0] === 'Main*', JSON.stringify(pv1));
  const backBtn = `${PCARD2}.shadowRoot.querySelector('[data-p="pages.vifta.root.children.0"]')`;
  await w.clickAt(await centre(w, backBtn)); await w.evaluate(settle);
  check('…Live controls off: a press on its Back button turns nothing', (await w.evaluate(`${PCARD2}.page`)) === 'vifta');
  await w.evaluate(`(async () => { const b = ${backBtn}; const o = { pointerId: 91, pointerType: 'mouse', button: 0, isPrimary: true, bubbles: true, composed: true };
    b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); b.click();
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true })); await ${PCARD2}.updateComplete; return 1; })()`); await w.evaluate(settle);
  check('…scripted presses on it (pointer down and up, click, Enter): no page turned, nothing called', (await w.evaluate(`${PCARD2}.page`)) === 'vifta' && (await actuations(w)).length === 0,
    JSON.stringify({ page: await w.evaluate(`${PCARD2}.page`), calls: await actuations(w) }));
  await w.clickAt(await centre(w, `${PR}.querySelector('#dz-live')`)); await w.evaluate(settle);
  await w.clickAt(await centre(w, backBtn)); await w.evaluate(settle);
  const pv2 = { page: await w.evaluate(`${PCARD2}.page`), strip: await strip(w, PR) };
  await w.clickAt(await centre(w, `${PCARD2}.shadowRoot.querySelector('[data-p="root.children.2"]').parentElement.querySelector('.dz-more')`)); await w.evaluate(settle);
  const pv3 = { page: await w.evaluate(`${PCARD2}.page`), strip: await strip(w, PR) };
  check('…Live controls on: Back turns the preview card to the main page and a More box to Vifta, the strip following, nothing called',
    pv2.page === '' && pv2.strip[0] === 'Main*' && pv3.page === 'vifta' && pv3.strip[1] === 'Vifta*' && (await actuations(w)).length === 0, JSON.stringify({ pv2, pv3, calls: await actuations(w) }));
  const padTo = async (v) => { await click(w, WR, '.crumbs button'); await setInput(w, SET, '#dz-set-tile-padding', String(v), 'change'); await w.evaluate(settle); };
  await padTo(6);
  const pv4 = { page: await w.evaluate(`${PCARD2}.page`), strip: await strip(w, PR), pad: (await whole(w)).tile?.padding };
  check('…an edit with Live controls on: the preview keeps showing Vifta', pv4.page === 'vifta' && pv4.strip[1] === 'Vifta*' && pv4.pad === 6, JSON.stringify(pv4));
  await undo(w);
  await w.clickAt(await centre(w, `${PR}.querySelector('#dz-live')`)); await w.evaluate(settle);
  // Save and reopen: the pages as made.
  const saved = JSON.stringify(await whole(w)), savedUses = JSON.stringify(await usesNow(w));
  await click(w, R, 'header .save');
  await click(w, R, '.back'); await w.evaluate(settle);
  await click(w, R, '.panels .row[data-id="eldhus_veggur"] .open'); await sleep(200); await w.evaluate(settle);
  check('Save and reopen: the same design (its pages) and uses, the main page shown', JSON.stringify(await whole(w)) === saved && JSON.stringify(await usesNow(w)) === savedUses
    && (await strip(w))[0] === 'Main*' && saved !== JSON.stringify(opened), JSON.stringify(await strip(w)));
  // Live controls on from the start: a More box pressed, Live controls off,
  // then an edit: the preview stays on the page the press turned to.
  await w.clickAt(await centre(w, `${PR}.querySelector('#dz-live')`)); await w.evaluate(settle);
  await w.clickAt(await centre(w, `${PCARD2}.shadowRoot.querySelector('[data-p="root.children.2"]').parentElement.querySelector('.dz-more')`)); await w.evaluate(settle);
  const pv5 = await w.evaluate(`${PCARD2}.page`);
  await w.clickAt(await centre(w, `${PR}.querySelector('#dz-live')`)); await w.evaluate(settle);
  await click(w, WR, '.crumbs button'); await setInput(w, SET, '#dz-set-tile-padding', '7', 'change'); await w.evaluate(settle);
  const pv6 = { page: await w.evaluate(`${PCARD2}.page`), strip: await strip(w, PR), inert: await w.evaluate(`${PCARD2}.inert`) };
  check('…Live controls on from the start, a More box pressed, then off, then an edit: the preview stays on Vifta', pv5 === 'vifta' && pv6.page === 'vifta' && pv6.strip[1] === 'Vifta*' && pv6.inert === true,
    JSON.stringify({ pv5, pv6 }));
  check('no page error and no service call', w.errors.length === 0 && (await actuations(w)).length === 0, JSON.stringify(w.errors));
  await w.close();

  section('panels: pages on a phone');
  for (const width of [412, 360, 320]) {
    const ph = await newPage('dist', CONFIG, [width, 915], false, 'module', 'off', false, 'panel');
    await forgetStored(ph);
    await ph.phone();
    await ph.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(PB_STORE)}; return 1; })()`);
    await openDesigner(ph);
    await click(ph, R, '.panels .row[data-id="eldhus_veggur"] .open');
    await ph.evaluate(HIDE_EDITOR);
    await sleep(200);
    const fit = await ph.evaluate(PHONE_PANEL_FIT(width));
    const st = await ph.evaluate(`(() => { const bs = [...${WR}.querySelectorAll('.page-strip button')]; return { n: bs.length, small: bs.filter(b => b.getBoundingClientRect().height < 40).length,
      out: bs.filter(b => b.getBoundingClientRect().right > innerWidth + 0.5).length }; })()`);
    await click(ph, WR, '.page-strip .page-btn[data-page="vifta"]');
    const onPage = await benchRoot(ph);
    check(`on a phone at ${width} px: the page strip's buttons 40 px and on the screen, nothing past it; Vifta drawn when pressed`,
      st.n === 3 && st.small === 0 && st.out === 0 && fit.wide.length === 0 && fit.sw <= fit.iw && onPage === JSON.stringify(PANEL_YAML.pages.vifta.root), JSON.stringify({ st, wide: fit.wide }));
    await ph.evaluate(`(window.__ed.style.display = '', 1)`);
    check(`…no page error at ${width} px`, ph.errors.length === 0, JSON.stringify(ph.errors));
    await ph.close();
  }
}

// ── the panel card's own editor ─────────────────────────────────────────────

/** A panel with every kind of row the editor draws: words, a reading, a list of lights, heating. */
const PE_DESIGN = { name: 'Stofa', panel: true, screen: { width: 464, height: 404 },
  blanks: { title: { kind: 'text', label: 'Room name' }, temperature: { kind: 'sensor', label: 'Temperature' },
    lights: { kind: 'light', list: true, label: 'Lights' }, heating: { kind: 'heating', label: 'Heating' } },
  root: { type: 'canvas', children: [
    { type: 'text', blank: 'title', at: { x: 1, y: 1, w: 8, h: 1 } },
    { type: 'value', blank: 'temperature', at: { x: 9, y: 1, w: 4, h: 1 } },
    { type: 'each', of: 'lights', children: [{ type: 'button', blank: 'item', dim: true }], at: { x: 1, y: 2, w: 12, h: 6 } },
    { type: 'button', blank: 'heating', look: 'heat', at: { x: 1, y: 8, w: 12, h: 3 } }] } };
const PE_CFG = { type: 'custom:hdd-room-panel', design: PE_DESIGN, language: 'is', height: 404, aukalykill: { a: 1 },
  fill: { title: 'Stofa', lights: ['light.stofa_loftljos_light_0'], gamalt: 'light.gangur_pera' } };
/** #89's config, as the displays run it. */
const PE_OLD = { type: 'custom:hdd-room-panel', title: 'Stofa', temperature: 'sensor.stofa_hiti', aukalykill: 1,
  lights: [{ entity: 'light.stofa_lampi', name: 'Lampi', color_temp: true, scenes: ['scene.stofa_kvold'] }], heating: ['climate.stofa_ofn'] };
const PE_BAD = { type: 'custom:hdd-room-panel', design: { ...PE_DESIGN, root: { type: 'canvas', children: [{ type: 'text', blank: 'nafn', at: { x: 1, y: 1, w: 4, h: 1 } }] } } };

const PE = `window.__pe`;
const PER = `${PE}.shadowRoot`;
/** The panel's editor mounted alone, as Home Assistant's dialog does it: the
 *  card's getConfigElement(), a fake hass (a spy on every call), `config-changed`
 *  recorded. `picker`: a stand-in ha-entity-picker defined first. */
const PE_MOUNT = (config, { width = 560, picker = false, noHass = false } = {}) => `(async () => {
  const snap = await (await fetch('/fleet.json?x=panel')).json();
  window.__calls = []; window.__pcfg = []; window.__userData = {};
  const hass = { ...snap,
    callService: (domain, service, data) => { window.__calls.push({ kind: 'service', domain, service, data }); return Promise.resolve(); },
    callApi: (method, path) => { window.__calls.push({ kind: 'api', method, path }); return Promise.resolve([]); },
    callWS: (msg) => { if (msg.type === 'frontend/get_user_data') return Promise.resolve({ value: window.__userData[msg.key] ?? null });
      if (msg.type === 'frontend/set_user_data') { window.__userData[msg.key] = msg.value; return Promise.resolve(null); }
      window.__calls.push({ kind: 'ws', msg }); return Promise.reject(new Error('fake hass')); },
    connection: { subscribeMessage: () => Promise.resolve(() => {}), subscribeEvents: () => Promise.resolve(() => {}) }, localize: (k) => k };
  window.__hass = hass;
  for (let i = 0; i < 80 && !customElements.get('hdd-room-panel'); i++) await new Promise(r => setTimeout(r, 100));
  ${picker ? `if (!customElements.get('ha-entity-picker')) customElements.define('ha-entity-picker', class extends HTMLElement {
    constructor() { super(); this.value = ''; this.includeDomains = undefined; this.hass = undefined; this.label = ''; } });` : ''}
  document.body.style.width = 'auto'; document.body.style.background = '#fff';
  const box = document.createElement('div'); box.style.width = '${width - 32}px'; document.body.appendChild(box);
  const ed = customElements.get('hdd-room-panel').getConfigElement();
  ${noHass ? '' : 'ed.hass = hass;'}
  ed.setConfig(${JSON.stringify(config)});
  // As Home Assistant's edit dialog does: every config-changed comes back
  // through setConfig, frozen, a moment later. Any config-changed while that
  // runs is counted in __echoes: the round trip must send none.
  window.__echoes = 0; let echoing = false;
  const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
  ed.addEventListener('config-changed', (e) => {
    if (echoing) { window.__echoes++; return; }
    window.__pcfg.push(JSON.parse(JSON.stringify(e.detail.config)));
    const back = freeze(JSON.parse(JSON.stringify(e.detail.config)));
    setTimeout(async () => { echoing = true; try { ed.setConfig(back); await ed.updateComplete; } finally { echoing = false; } }, 0);
  });
  // How often the editor draws, and any picker event that gets out of it.
  window.__renders = 0; const draw = ed.render; ed.render = function () { window.__renders++; return draw.call(this); };
  window.__escaped = 0; box.addEventListener('value-changed', () => { window.__escaped++; });
  box.appendChild(ed);
  window.__pe = ed;
  await ed.updateComplete; await new Promise(r => setTimeout(r, 100)); await ed.updateComplete;
  return ed.tagName.toLowerCase();
})()`;
const peSettle = `(async () => { await new Promise(r => setTimeout(r, 60)); await ${PE}.updateComplete; await new Promise(r => requestAnimationFrame(r)); return 1; })()`;
/** Set a field's value and send `change`, as a user's typing and leaving it does. */
const peChange = (p, sel, value) => p.evaluate(`(() => { const i = ${PER}.querySelector(${JSON.stringify(sel)});
  if (!i) throw new Error('no ' + ${JSON.stringify(sel)}); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`).then(() => p.evaluate(peSettle));
const peClick = (p, sel) => p.evaluate(`(() => { const b = ${PER}.querySelector(${JSON.stringify(sel)}); if (!b) throw new Error('no ' + ${JSON.stringify(sel)}); b.click(); return 1; })()`).then(() => p.evaluate(peSettle));
const peEvents = (p) => p.evaluate('window.__pcfg.length');
const peLast = (p) => p.evaluate('window.__pcfg.at(-1) ?? null');
const peText = (p, sel) => p.evaluate(`${PER}.querySelector(${JSON.stringify(sel)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
const peFocus = `(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; })()`;
/** The editor and the 16 px around it, for a screenshot of the editor alone. */
const peClip = (p) => p.evaluate(`(() => { const b = ${PE}.getBoundingClientRect();
  return { x: 0, y: 0, width: Math.min(innerWidth, Math.ceil(b.right + 16)), height: Math.min(innerHeight, Math.ceil(Math.max(b.bottom + 16, 120))), scale: 1 }; })()`);
async function pePage(config, opts = {}) {
  const p = await browser.page(opts.width ?? 1280, 800);
  await p.S('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/?mode=${opts.mode ?? 'dist'}&load=${opts.load ?? 'module'}` });
  await sleep(700);
  const tag = await p.evaluate(PE_MOUNT(config, opts));
  return { p, tag };
}

async function panelEditor() {
  section('the panel card\'s own editor: four bodies, the fill as rows, one config-changed per edit');
  const shotOf = PANEL_EDITOR_SHOT ? (v) => PANEL_EDITOR_SHOT.replace('{v}', v) : null;

  // ── a panel design ──
  const { p, tag } = await pePage(PE_CFG);
  check('the panel card\'s getConfigElement() is hdd-room-panel-editor, defined by the card\'s own bundle', tag === 'hdd-room-panel-editor', tag);
  const top = await p.evaluate(`(() => { const r = ${PER};
    const tied = [...r.querySelectorAll('.blank:not(.list) > label')].map(l => !!l.htmlFor && !!r.getElementById(l.htmlFor));
    return { state: r.querySelector('.ed')?.className, name: r.querySelector('.pname')?.textContent, screen: r.querySelector('.screen')?.textContent,
      rows: [...r.querySelectorAll('.fill [data-blank]')].map(b => b.dataset.blank), labels: [...r.querySelectorAll('.fill [data-blank] > label, .fill [data-blank] > legend')].map(l => l.textContent.trim()),
      tied, strays: r.querySelector('.stray-keys')?.textContent, lang: r.querySelector('#hdd-lang')?.value, height: r.querySelector('#hdd-height')?.value,
      title: r.querySelector('#hdd-b-title')?.value, items: [...r.querySelectorAll('[data-blank="lights"] li.item code')].map(c => c.textContent),
      datalist: [...r.querySelectorAll('#hdd-dl-light option')].map(o => o.value), picker: r.querySelectorAll('ha-entity-picker').length }; })()`);
  check('the design body: its name and screen ("Stofa · 464 × 404"), Fill with a row per blank in the design\'s order, labelled by the blank\'s label',
    /state-design/.test(top.state) && top.name === 'Stofa' && top.screen === '464 × 404' && top.rows.join() === 'title,temperature,lights,heating'
    && top.labels.join() === 'Room name,Temperature,Lights,Heating', JSON.stringify(top));
  check('…every field\'s label is tied to it; the fill\'s values shown; Language and Height from the config; the stray under "Not used by this design"',
    top.tied.length === 5 && top.tied.every(Boolean) && top.title === 'Stofa' && top.items.join() === 'light.stofa_loftljos_light_0' && top.lang === 'is' && top.height === '404'
    && top.strays === 'gamalt' && (await peText(p, '.strays h4')) === 'Not used by this design', JSON.stringify(top));
  check('…without ha-entity-picker, a text field with a list of the kind\'s entities (the lights for Lights)',
    top.picker === 0 && top.datalist.length >= 2 && top.datalist.every(id => id.startsWith('light.')) && top.datalist.includes('light.stofa_lampi'), JSON.stringify(top.datalist));
  if (shotOf) await p.shot(shotOf('-design'), await peClip(p));

  // A single blank set, set again, cleared; a refused id.
  await peChange(p, '#hdd-b-temperature', 'sensor.stofa_hiti');
  let c = await peLast(p);
  check('a reading typed: one config-changed, the fill given the key; every other key and its place kept',
    (await peEvents(p)) === 1 && c.fill.temperature === 'sensor.stofa_hiti' && JSON.stringify(Object.keys(c)) === JSON.stringify(Object.keys(PE_CFG))
    && JSON.stringify(c.design) === JSON.stringify(PE_DESIGN) && JSON.stringify(c.aukalykill) === '{"a":1}', JSON.stringify(c));
  await peChange(p, '#hdd-b-temperature', 'sensor.stofa_hiti');
  check('…the same id again sends nothing', (await peEvents(p)) === 1);
  await peChange(p, '#hdd-b-temperature', 'stofa hiti');
  const why = await peText(p, '#hdd-why-temperature');
  check('…a typed name that is not an entity id is refused: nothing sent, the reason said under it, the field back to the id',
    (await peEvents(p)) === 1 && /not an entity id/.test(why) && (await p.evaluate(`${PER}.querySelector('#hdd-b-temperature').value`)) === 'sensor.stofa_hiti'
    && (await p.evaluate(`${PER}.querySelector('#hdd-b-temperature').getAttribute('aria-describedby')`)) === 'hdd-why-temperature', why);
  await peChange(p, '#hdd-b-title', '');
  c = await peLast(p);
  check('…the words cleared: one config-changed, the key gone from the fill', (await peEvents(p)) === 2 && !('title' in c.fill) && c.fill.temperature === 'sensor.stofa_hiti', JSON.stringify(c.fill));

  // A list: add by the keyboard, move, name, remove.
  await p.evaluate(`${PER}.querySelector('#hdd-add-lights').focus()`);
  await p.S('Input.insertText', { text: 'light.stofa_lampi' });
  await p.key('Enter', 'Enter', 13); await p.evaluate(peSettle);
  c = await peLast(p);
  check('a light added by typing its id and Enter: one config-changed, appended to the list; the field emptied',
    (await peEvents(p)) === 3 && JSON.stringify(c.fill.lights) === '["light.stofa_loftljos_light_0","light.stofa_lampi"]'
    && (await p.evaluate(`${PER}.querySelector('#hdd-add-lights').value`)) === '', JSON.stringify(c.fill));
  await peChange(p, '#hdd-add-lights', 'not an id');
  await peClick(p, '[data-blank="lights"] .add');
  check('…Add with a name that is not an entity id sends nothing and says why', (await peEvents(p)) === 3 && /not an entity id/.test(await peText(p, '#hdd-why-lights')));
  await p.evaluate(`${PER}.querySelector('[data-blank="lights"] li[data-i="1"] .up').focus()`);
  await p.key('Enter', 'Enter', 13); await p.evaluate(peSettle); await p.evaluate(peSettle);
  c = await peLast(p);
  const moved = await p.evaluate(`(() => { const a = ${peFocus}; return a?.classList.contains('up') ? a.closest('li')?.dataset.i : null; })()`);
  check('…Up on the second by Enter: one config-changed, the two swapped; focus follows it to the first place',
    (await peEvents(p)) === 4 && JSON.stringify(c.fill.lights) === '["light.stofa_lampi","light.stofa_loftljos_light_0"]' && moved === '0', JSON.stringify({ lights: c.fill.lights, moved }));
  await p.key('Enter', 'Enter', 13); await p.evaluate(peSettle);
  check('…Up on the first sends nothing: aria-disabled, and pressed it says why', (await peEvents(p)) === 4
    && (await p.evaluate(`${PER}.querySelector('[data-blank="lights"] li[data-i="0"] .up').getAttribute('aria-disabled')`)) === 'true'
    && (await peText(p, '#hdd-why-lights')) === 'It is already the first.');
  await peChange(p, '[data-blank="lights"] li[data-i="0"] .iname', 'Lampi');
  c = await peLast(p);
  check('…a name for the first: one config-changed, the item written as { entity, name }', (await peEvents(p)) === 5
    && JSON.stringify(c.fill.lights[0]) === '{"entity":"light.stofa_lampi","name":"Lampi"}', JSON.stringify(c.fill.lights));
  await peChange(p, '[data-blank="lights"] li[data-i="0"] .iname', 'Lampi');
  check('…the same name again sends nothing', (await peEvents(p)) === 5);
  await peChange(p, '[data-blank="lights"] li[data-i="0"] .iicon', 'lampi');
  check('…an icon that is not an icon name is refused and said', (await peEvents(p)) === 5 && /icon name/.test(await peText(p, '#hdd-why-lights')));
  await peChange(p, '[data-blank="lights"] li[data-i="0"] .iicon', 'mdi:lamp');
  c = await peLast(p);
  check('…mdi:lamp taken: one config-changed', (await peEvents(p)) === 6 && c.fill.lights[0].icon === 'mdi:lamp', JSON.stringify(c.fill.lights));
  await peClick(p, '[data-blank="lights"] li[data-i="1"] .remove');
  c = await peLast(p);
  check('…Remove on the second: one config-changed, the list of one left; focus on the Add field',
    (await peEvents(p)) === 7 && JSON.stringify(c.fill.lights) === '[{"entity":"light.stofa_lampi","name":"Lampi","icon":"mdi:lamp"}]'
    && (await p.evaluate(`${peFocus}?.id`)) === 'hdd-add-lights', JSON.stringify(c.fill.lights));

  // Strays, Language, Height.
  const beforeStray = await peLast(p);
  await peClick(p, '.remove-strays');
  c = await peLast(p);
  check('"Not used by this design": Remove takes out the stray alone, in one config-changed; the section then goes',
    (await peEvents(p)) === 8 && !('gamalt' in c.fill) && JSON.stringify({ ...beforeStray.fill, gamalt: undefined }) === JSON.stringify(c.fill)
    && !(await p.evaluate(`!!${PER}.querySelector('.strays')`)), JSON.stringify(c.fill));
  await peChange(p, '#hdd-lang', '');
  c = await peLast(p);
  check('Language: Home Assistant\'s removes the key, in one config-changed', (await peEvents(p)) === 9 && !('language' in c));
  await peChange(p, '#hdd-height', 'hátt');
  check('Height: words refused with the reason, nothing sent, the field back to 404', (await peEvents(p)) === 9
    && /whole number/.test(await peText(p, '#hdd-why-height')) && (await p.evaluate(`${PER}.querySelector('#hdd-height').value`)) === '404');
  await peChange(p, '#hdd-height', '');
  c = await peLast(p);
  check('…emptied: automatic, the key removed in one config-changed', (await peEvents(p)) === 10 && !('height' in c));
  check('each config-changed handed back through setConfig (frozen, as Home Assistant does) sends no second one, and the editor shows what it was given',
    (await p.evaluate('window.__echoes')) === 0 && (await p.evaluate(`${PER}.querySelector('#hdd-height').value`)) === '', String(await p.evaluate('window.__echoes')));
  check('no service call and no page error while editing the fill', (await p.evaluate('window.__calls.length')) === 0 && p.errors.length === 0, JSON.stringify(p.errors));
  await p.close();

  // ── a stand-in ha-entity-picker ──
  {
    const { p: q } = await pePage(PE_CFG, { picker: true });
    const pk = await q.evaluate(`(() => { const ps = [...${PER}.querySelectorAll('ha-entity-picker')];
      return ps.map(x => ({ id: x.id, value: x.value, domains: x.includeDomains, custom: x.hasAttribute('allow-custom-entity'), hass: x.hass === window.__hass })); })()`);
    check('with ha-entity-picker defined: a picker for each entity blank and each list\'s Add, the kind\'s domains and the value set, no text list',
      pk.map(x => x.id).join() === 'hdd-b-temperature,hdd-add-lights,hdd-b-heating' && pk[0].value === '' && pk[0].domains.join() === 'sensor'
      && pk[2].domains.join() === 'switch,climate,input_boolean,light' && pk[1].domains.join() === 'light' && pk.every(x => x.custom && x.hass)
      && !(await q.evaluate(`!!${PER}.querySelector('datalist')`)), JSON.stringify(pk));
    await q.evaluate(`(() => { const x = ${PER}.querySelector('#hdd-b-heating'); x.value = 'climate.stofa_ofn';
      x.dispatchEvent(new CustomEvent('value-changed', { detail: { value: 'climate.stofa_ofn' }, bubbles: true, composed: true })); return 1; })()`);
    await q.evaluate(peSettle);
    let qc = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('…its value-changed is taken: one config-changed, heating filled', (await q.evaluate('window.__pcfg.length')) === 1 && qc?.fill.heating === 'climate.stofa_ofn', JSON.stringify(qc));
    await q.evaluate(`(() => { const x = ${PER}.querySelector('#hdd-add-lights');
      x.dispatchEvent(new CustomEvent('value-changed', { detail: { value: 'light.stofa_lampi' }, bubbles: true, composed: true })); return 1; })()`);
    await q.evaluate(peSettle);
    qc = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('…the list\'s picker adds the light, and is emptied', (await q.evaluate('window.__pcfg.length')) === 2
      && JSON.stringify(qc.fill.lights) === '["light.stofa_loftljos_light_0","light.stofa_lampi"]' && (await q.evaluate(`${PER}.querySelector('#hdd-add-lights').value`)) === '', JSON.stringify(qc?.fill));
    await q.evaluate(`(() => { const x = ${PER}.querySelector('#hdd-b-heating');
      x.dispatchEvent(new CustomEvent('value-changed', { detail: { value: 'climate.stofa_ofn' }, bubbles: true, composed: true })); return 1; })()`);
    await q.evaluate(peSettle);
    check('…the same value again sends nothing', (await q.evaluate('window.__pcfg.length')) === 2);
    check('…no page error', q.errors.length === 0, JSON.stringify(q.errors));
    await q.close();
  }
  // The picker defined after the editor drew: the fields become pickers.
  {
    const { p: q } = await pePage(PE_CFG);
    await q.evaluate(`(() => { customElements.define('ha-entity-picker', class extends HTMLElement {}); return 1; })()`);
    await sleep(100); await q.evaluate(peSettle);
    check('ha-entity-picker defined after the editor drew: the fields become pickers', (await q.evaluate(`${PER}.querySelectorAll('ha-entity-picker').length`)) === 3);
    await q.close();
  }

  // ── a text list: words, not entities ──
  {
    const words = { type: 'custom:hdd-room-panel', design: PANEL_TEXTS, fill: { heiti: 'Stofa', ord: ['Góðan dag', 7] } };
    const { p: q } = await pePage(words);
    const w = await q.evaluate(`[...${PER}.querySelectorAll('[data-blank="ord"] .iword')].map(i => i.value)`);
    check('a text list: its words as fields (a number as its text), no Name or Icon', w.join('|') === 'Góðan dag|7'
      && !(await q.evaluate(`!!${PER}.querySelector('[data-blank="ord"] .iname')`)), JSON.stringify(w));
    await peChange(q, '#hdd-add-ord', 'Bless');
    await q.evaluate(`${PER}.querySelector('#hdd-add-ord').focus()`); await q.key('Enter', 'Enter', 13); await q.evaluate(peSettle);
    let qc = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('…words added by Enter: one config-changed, the other items kept as they were', (await q.evaluate('window.__pcfg.length')) === 1
      && JSON.stringify(qc.fill.ord) === '["Góðan dag",7,"Bless"]', JSON.stringify(qc?.fill));
    await peChange(q, '[data-blank="ord"] li[data-i="0"] .iword', '');
    qc = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('…an item\'s words emptied removes it', (await q.evaluate('window.__pcfg.length')) === 2 && JSON.stringify(qc.fill.ord) === '[7,"Bless"]', JSON.stringify(qc?.fill));
    await q.close();
  }

  // ── the earlier room settings ──
  {
    const { p: q } = await pePage(PE_OLD);
    const l = await q.evaluate(`({ cls: ${PER}.querySelector('.ed').className, line: ${PER}.querySelector('.legacy-line')?.textContent.replace(/\\s+/g, ' ').trim(),
      convert: !!${PER}.querySelector('.convert'), fill: !!${PER}.querySelector('.fill') })`);
    check('the earlier room settings: a paragraph saying it keeps working, and Convert to a design; no Fill', /state-legacy/.test(l.cls)
      && /keeps working as it is/.test(l.line) && l.convert && !l.fill, JSON.stringify(l));
    if (shotOf) await q.shot(shotOf('-legacy'), await peClip(q));
    await q.evaluate(`${PER}.querySelector('.convert').focus()`); await q.key('Enter', 'Enter', 13); await q.evaluate(peSettle);
    const ask = await q.evaluate(`({ q: ${PER}.querySelector('#hdd-conv-q')?.textContent, focus: ${peFocus}?.className })`);
    check('…Convert asks in the editor (no window.confirm), focus on Cancel; nothing sent yet', /Convert this display to a design\?/.test(ask.q) && ask.focus === 'cancel-convert'
      && (await q.evaluate('window.__pcfg.length')) === 0, JSON.stringify(ask));
    await q.key('Enter', 'Enter', 13); await q.evaluate(peSettle);
    check('…Cancel: nothing sent, the question gone, focus back on Convert', (await q.evaluate('window.__pcfg.length')) === 0
      && !(await q.evaluate(`!!${PER}.querySelector('.confirm')`)) && (await q.evaluate(`${peFocus}?.className`)) === 'primary convert');
    await peClick(q, '.convert'); await peClick(q, '.confirm-convert');
    const qc = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('…Convert after it: one config-changed with type, design and fill, the old keys gone and the rest kept; the design body then',
      (await q.evaluate('window.__pcfg.length')) === 1 && JSON.stringify(Object.keys(qc)) === '["type","design","fill","aukalykill"]' && qc.design?.panel === true
      && (await q.evaluate(`${PER}.querySelector('.ed').className`)).includes('state-design'), JSON.stringify(qc).slice(0, 300));
    await q.close();
  }

  // ── no design, an invalid one ──
  {
    const { p: q } = await pePage({ type: 'custom:hdd-room-panel' });
    check('no design: "This panel has no design yet."', (await peText(q, '.empty-line')) === 'This panel has no design yet.'
      && (await q.evaluate(`${PER}.querySelector('.ed').className`)).includes('state-empty'));
    if (shotOf) await q.shot(shotOf('-empty'), await peClip(q));
    await q.close();
    const { p: r } = await pePage(PE_BAD);
    const e = await r.evaluate(`({ cls: ${PER}.querySelector('.ed').className, name: ${PER}.querySelector('.pname')?.textContent, err: ${PER}.querySelector('.error-line')?.textContent,
      role: ${PER}.querySelector('.error-line')?.getAttribute('role') })`);
    check('an invalid design: its name and its first error in words', /state-invalid/.test(e.cls) && e.name === 'Stofa' && /nafn/.test(e.err) && e.role === 'alert', JSON.stringify(e));
    if (shotOf) await r.shot(shotOf('-invalid'), await peClip(r));
    await r.close();
    const { p: s } = await pePage('not a config');
    check('a config that is not an object: the empty body, no throw, no page error', (await peText(s, '.empty-line')) === 'This panel has no design yet.' && s.errors.length === 0, JSON.stringify(s.errors));
    await s.close();
  }

  // ── a phone ──
  {
    const { p: q } = await pePage(PE_CFG, { width: 412 });
    const small = await q.evaluate(`(() => { const r = ${PER}; const els = [...r.querySelectorAll('input, select, button')];
      return { n: els.length, small: els.filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.id || e.className),
        wide: els.filter(e => e.getBoundingClientRect().right > innerWidth + 0.5).map(e => e.id || e.className) }; })()`);
    check('at 412 px every field and button is at least 40 px high and none is past the screen', small.n > 10 && small.small.length === 0 && small.wide.length === 0, JSON.stringify(small));
    if (shotOf) await q.shot(shotOf('-phone'), await peClip(q));
    await q.close();
  }

  // ── an id of the wrong domain, in the text fields and in a picker ──
  {
    const { p: q } = await pePage(PE_CFG);
    await peChange(q, '#hdd-b-temperature', 'sensor.stofa_hiti');
    await peChange(q, '#hdd-b-temperature', 'light.stofa_lampi');
    check('a light typed into Temperature: refused with the domains it takes, nothing more sent, the field back to the stored id',
      (await q.evaluate('window.__pcfg.length')) === 1 && (await peText(q, '#hdd-why-temperature')) === 'Only sensor entities go here, such as sensor.stofa_loft.'
      && (await q.evaluate(`${PER}.querySelector('#hdd-b-temperature').value`)) === 'sensor.stofa_hiti', await peText(q, '#hdd-why-temperature'));
    await peChange(q, '#hdd-add-lights', 'sensor.stofa_hiti');
    await peClick(q, '[data-blank="lights"] .add');
    check('…a reading added to Lights: refused, said, nothing sent', (await q.evaluate('window.__pcfg.length')) === 1
      && (await peText(q, '#hdd-why-lights')) === 'Only light entities go here, such as light.stofa_loft.');
    await q.close();
  }
  {
    const { p: q } = await pePage({ ...PE_CFG, fill: { ...PE_CFG.fill, heating: 'climate.stofa_ofn' } }, { picker: true });
    const pick = (sel, value) => q.evaluate(`(() => { const x = ${PER}.querySelector(${JSON.stringify(sel)}); x.value = ${JSON.stringify(value)};
      x.dispatchEvent(new CustomEvent('value-changed', { detail: { value: ${JSON.stringify(value)} }, bubbles: true, composed: true })); return 1; })()`).then(() => q.evaluate(peSettle));
    await pick('#hdd-b-heating', 'stofa');
    const a = await q.evaluate(`({ n: window.__pcfg.length, v: ${PER}.querySelector('#hdd-b-heating').value })`);
    await pick('#hdd-b-heating', 'sensor.stofa_hiti');
    const b = await q.evaluate(`({ n: window.__pcfg.length, v: ${PER}.querySelector('#hdd-b-heating').value })`);
    check('a picker given text that is not an id, then a reading for Heating: each refused and said, nothing sent, the picker back to the stored climate.stofa_ofn',
      a.n === 0 && a.v === 'climate.stofa_ofn' && b.n === 0 && b.v === 'climate.stofa_ofn'
      && (await peText(q, '#hdd-why-heating')) === 'Only switch, climate, input_boolean or light entities go here, such as switch.stofa_loft.', JSON.stringify({ a, b }));
    await pick('#hdd-add-lights', 'switch.stofa_golfhiti');
    check('…a switch for the Lights list\'s picker: refused, nothing sent, the picker emptied', (await q.evaluate('window.__pcfg.length')) === 0
      && (await q.evaluate(`${PER}.querySelector('#hdd-add-lights').value`)) === '' && /Only light entities/.test(await peText(q, '#hdd-why-lights')));
    await pick('#hdd-b-heating', 'switch.stofa_golfhiti');
    check('…a switch taken; no picker\'s value-changed gets out of the editor', (await q.evaluate('window.__pcfg.length')) === 1 && (await q.evaluate('window.__escaped')) === 0,
      String(await q.evaluate('window.__escaped')));
    await q.close();
  }

  // ── a height written as "350px" ──
  {
    const { p: q } = await pePage({ ...PE_CFG, height: '350px' });
    const shown = await q.evaluate(`${PER}.querySelector('#hdd-height').value`);
    await peChange(q, '#hdd-height', '300px');
    const c1 = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('a stored height of "350px" shows as 350; "300px" typed is taken and written as the number 300', shown === '350' && (await q.evaluate('window.__pcfg.length')) === 1 && c1?.height === 300,
      JSON.stringify({ shown, h: c1?.height }));
    await q.close();
  }

  // ── a list past what the display draws ──
  {
    const many = Array.from({ length: 41 }, (_, i) => `light.stofa_pera_${i + 1}`);
    const { p: q } = await pePage({ ...PE_CFG, fill: { ...PE_CFG.fill, lights: many } });
    check('a list of 41 lights: a line under it says the display draws the first 40', (await peText(q, '[data-blank="lights"] .list-cap')) === 'The display draws the first 40 of these 41.');
    await q.close();
    const { p: r } = await pePage(PE_CFG);
    check('…none on a list of one', !(await r.evaluate(`!!${PER}.querySelector('.list-cap')`)));
    await r.close();
  }

  // ── typing while Home Assistant pushes: what is typed stays ──
  {
    const { p: q } = await pePage({ ...PE_CFG, fill: { ...PE_CFG.fill, lights: [{ entity: 'light.stofa_loftljos_light_0', name: 'Loft', icon: 'mdi:lamp' }] } });
    for (const [sel, first, rest] of [['#hdd-b-title', 'Stof', 'an'], ['#hdd-b-temperature', 'sensor.sto', 'fa_hiti'],
      ['[data-blank="lights"] li[data-i="0"] .iname', 'Loft', 'ljós'], ['[data-blank="lights"] li[data-i="0"] .iicon', 'mdi:', 'lamp'], ['#hdd-height', '3', '50']]) {
      const t = await typeUnderPushes(q, PER, sel, first, rest, PE);
      check(`the panel card's editor, ${sel} typed while Home Assistant adds entities and replaces the registry: the text kept, focus kept`,
        t.mid === first && t.end === first + rest && t.focused, JSON.stringify(t));
    }
    check('…nothing sent while typing', (await q.evaluate('window.__pcfg.length')) === 0, String(await q.evaluate('window.__pcfg.length')));
    await q.close();
  }

  // ── Home Assistant's pushes ──
  {
    const { p: q } = await pePage(PE_CFG);
    const n0 = await q.evaluate('window.__renders');
    await q.evaluate(`(() => { const h = window.__hass; const id = Object.keys(h.states).find(k => k.startsWith('light.'));
      for (let i = 0; i < 5; i++) window.__pe.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state: i % 2 ? 'on' : 'off', last_updated: String(i) } } }; return 1; })()`);
    await q.evaluate(peSettle);
    const n1 = await q.evaluate('window.__renders');
    await q.evaluate(`(() => { const h = window.__pe.hass; window.__pe.hass = { ...h, states: { ...h.states, 'light.stofa_ny': { entity_id: 'light.stofa_ny', state: 'off', attributes: { friendly_name: 'Stofa ný' } } } }; return 1; })()`);
    await q.evaluate(peSettle);
    const n2 = await q.evaluate('window.__renders');
    const listed = await q.evaluate(`[...${PER}.querySelectorAll('#hdd-dl-light option')].some(o => o.value === 'light.stofa_ny')`);
    await q.evaluate(`(() => { window.__pe.hass = { ...window.__pe.hass, language: 'is' }; return 1; })()`);
    await q.evaluate(peSettle);
    const n3 = await q.evaluate('window.__renders');
    check('five state pushes with the same entities draw the editor no more; a new entity draws it once and lists it; a new language draws it',
      n1 === n0 && n2 === n1 + 1 && listed && n3 === n2 + 1, JSON.stringify({ n0, n1, n2, n3, listed }));
    await q.close();
  }

  // ── the stand-alone panel file: no designer beside it ──
  {
    const { p: q } = await pePage(PE_CFG, { load: 'elsewhere' });
    const s = await q.evaluate(`({ btn: !!${PER}.querySelector('.design-panel'), line: ${PER}.querySelector('.designer-elsewhere')?.textContent.trim() ?? '', fill: !!${PER}.querySelector('.fill') })`);
    check('where the card cannot find its own URL (the stand-alone panel file): no Design panel, one line saying the designer comes with the card\'s own bundle; Fill still there',
      !s.btn && /comes with the card's own bundle/.test(s.line) && s.fill, JSON.stringify(s));
    await q.close();
  }
  await panelEditorDesigner();
}


/** Press Design panel (Enter on it); wait for the overlay or the line under it. */
async function peOpenDesigner(p) {
  await p.evaluate(`${PER}.querySelector('.design-panel').focus()`);
  await p.key('Enter', 'Enter', 13);
  let s;
  for (let i = 0; i < 50; i++) {
    await sleep(120);
    s = await p.evaluate(`({ overlay: !!${D}, msg: ${PER}.querySelector('.load-why')?.textContent.trim() ?? '' })`);
    if (s.overlay || s.msg) break;
  }
  if (s.overlay) { await sleep(300); await p.evaluate(settle); }
  return s;
}
/** The design with the Temperature blank and its part taken out: an edit as the Blanks panel makes it. */
const PE_LESS = { ...PE_DESIGN, name: 'Stofa nýtt', blanks: { title: PE_DESIGN.blanks.title, lights: PE_DESIGN.blanks.lights, heating: PE_DESIGN.blanks.heating },
  root: { type: 'canvas', children: PE_DESIGN.root.children.filter(c => c.blank !== 'temperature') } };
const peEdit = (p, design) => p.evaluate(`(() => { ${WB}.dispatchEvent(new CustomEvent('hdd-dz-edit', { detail: { design: ${JSON.stringify(design)}, full: true }, bubbles: true, composed: true })); return 1; })()`).then(() => p.evaluate(settle));
const peRename = (p, name) => setInput(p, R, '.name-input', name, 'change');
const panelsStored = (p) => p.evaluate(`(window.__userData[${JSON.stringify(PANEL_KEY)}]?.designs ?? [])`);

async function panelEditorDesigner() {
  section('the panel card\'s editor: Design panel opens the designer on this display');
  const shotOf = PANEL_EDITOR_SHOT ? (v) => PANEL_EDITOR_SHOT.replace('{v}', v) : null;

  const { p } = await pePage(PE_CFG);
  await forgetStored(p);
  const s0 = await peOpenDesigner(p);
  const bar = await p.evaluate(`(() => { const r = ${R}; return { mode: !!r.querySelector('main.edit'), back: !!r.querySelector('.back'), publish: !!r.querySelector('.publish'),
    display: !!r.querySelector('.display-btn'), useon: !!r.querySelector('.useon-btn'), apply: r.querySelector('header .apply')?.textContent.trim(),
    copy: r.querySelector('header .save-copy')?.textContent.trim(), undo: !!r.querySelector('.undo'), close: !!r.querySelector('header .close'),
    shown: ${WR}.querySelector('.use-fixed')?.textContent.replace(/\\s+/g, ' ').trim(), select: !!${WR}.querySelector('#dz-use'),
    rename: !!${WR}.querySelector('.use-rename'), del: !!${WR}.querySelector('.use-delete'), name: r.querySelector('.name-input')?.value, chip: [...r.querySelectorAll('.chip')].map(c => c.textContent.trim()) }; })()`);
  check('Design panel by Enter opens the designer straight on the edit view: no list, no ← Designs, no Publish, no Use on a display',
    s0.overlay && !s0.msg && bar.mode && !bar.back && !bar.publish && !bar.display && !bar.useon && bar.name === 'Stofa', JSON.stringify({ s0, bar }));
  check('…the bar: Apply where Save stands, Save a copy to My panels, Undo, Redo, Close; nothing unapplied yet',
    bar.apply === 'Apply' && bar.copy === 'Save a copy to My panels' && bar.undo && bar.close && !bar.chip.includes('not applied'), JSON.stringify(bar));
  check('…one use, "This display", shown by name: no New use, Rename or Delete', bar.shown === 'Shown as This display' && !bar.select && !bar.rename && !bar.del, JSON.stringify(bar));
  const fillShown = await p.evaluate(`JSON.stringify(${WB}.uses)`);
  check('…it holds the card\'s fill', fillShown === JSON.stringify([{ name: 'This display', fill: PE_CFG.fill }]), fillShown);
  if (shotOf) await p.shot(shotOf('-designer'));

  // An edit, Apply.
  await peEdit(p, PE_LESS);
  check('an edit (a blank and its part taken out): "not applied"', (await p.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'not applied')`)));
  await click(p, R, 'header .apply');
  let c = await peLast(p);
  check('Apply: exactly one config-changed, with the new design and the fill as it was (the stray kept: only the editor\'s Remove takes it out); the rest kept',
    (await peEvents(p)) === 1 && JSON.stringify(c.design) === JSON.stringify(PE_LESS) && JSON.stringify(c.fill) === JSON.stringify(PE_CFG.fill)
    && JSON.stringify(Object.keys(c)) === JSON.stringify(Object.keys(PE_CFG)) && c.language === 'is' && c.height === 404, JSON.stringify(c));
  check('…the designer stays open, says "Applied.", nothing unapplied; the editor shows the new design',
    (await p.evaluate(`!!${D}`)) && (await text(p, R, '.toast-text')) === 'Applied.' && !(await p.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'not applied')`))
    && (await peText(p, '.pname')) === 'Stofa nýtt');
  check('…the panel store is not touched by Apply', (await panelsStored(p)).length === 0);

  // Save a copy.
  await click(p, R, 'header .save-copy');
  await sleep(200); await p.evaluate(settle);
  const st = await panelsStored(p);
  check('Save a copy to My panels: the store gains one panel — the design, its use the display\'s fill under the panel\'s name —, no config-changed',
    st.length === 1 && st[0].kind === 'panel' && st[0].name === 'Stofa nýtt' && JSON.stringify(st[0].design) === JSON.stringify(PE_LESS)
    && JSON.stringify(st[0].uses) === JSON.stringify([{ name: 'Stofa nýtt', fill: PE_CFG.fill }]) && (await peEvents(p)) === 1
    && /Saved a copy to My panels/.test(await text(p, R, '.toast-text')), JSON.stringify(st).slice(0, 400));

  // Close with unapplied work: the prompt's three answers.
  await peRename(p, 'Stofa þrjú');
  await p.evaluate(`${R}.querySelector('header .close').focus()`); await p.key('Enter', 'Enter', 13); await p.evaluate(settle);
  const pr = await p.evaluate(`({ t: ${R}.querySelector('#dz-prompt-title')?.textContent, b: [...${R}.querySelectorAll('.prompt .acts button')].map(b => b.textContent.trim()), f: ${DEEP}?.className })`);
  check('Close with unapplied work asks: Apply your changes? — Apply, Discard, Cancel, focus on Cancel', pr.t === 'Apply your changes?' && pr.b.join() === 'Apply,Discard,Cancel' && pr.f === 'cancel', JSON.stringify(pr));
  if (shotOf) await p.shot(shotOf('-prompt'));
  await p.key('Enter', 'Enter', 13); await p.evaluate(settle);
  check('…Cancel: the designer stays, the work with it, nothing sent', (await p.evaluate(`!!${D} && !${R}.querySelector('.prompt')`)) && (await peEvents(p)) === 1
    && (await p.evaluate(`${R}.querySelector('.name-input').value`)) === 'Stofa þrjú');
  await click(p, R, 'header .close'); await click(p, R, '.prompt .discard');
  check('…Discard: the designer closes, nothing sent, focus back on Design panel', !(await p.evaluate(`!!${D}`)) && (await peEvents(p)) === 1
    && (await p.evaluate(`${peFocus}?.classList.contains('design-panel')`)));
  await peOpenDesigner(p);
  check('…opened again, it opens on the applied design', (await p.evaluate(`${R}.querySelector('.name-input').value`)) === 'Stofa nýtt');
  await peRename(p, 'Stofa fjögur');
  await click(p, R, 'header .close'); await click(p, R, '.prompt .apply');
  c = await peLast(p);
  check('…Apply in the prompt: one config-changed with the new name, the designer closed', (await peEvents(p)) === 2 && c.design.name === 'Stofa fjögur' && !(await p.evaluate(`!!${D}`)));

  // A fill edit (as the Blanks panel's Fill sends it) rides in the history, and Apply writes it.
  await peOpenDesigner(p);
  const fillEdit = (title) => p.evaluate(`(() => { ${WB}.dispatchEvent(new CustomEvent('hdd-dz-uses', { detail: { uses: [{ name: 'This display', fill: { title: ${JSON.stringify(title)}, lights: ${JSON.stringify(PE_CFG.fill.lights)} } }], index: 0 }, bubbles: true, composed: true })); return 1; })()`).then(() => p.evaluate(settle));
  const unapplied = () => p.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'not applied')`);
  await fillEdit('Stofa ný');
  const afterFill = await unapplied();
  await click(p, R, '.undo');
  check('a fill edit is "not applied"; Undo takes it back, nothing unapplied', afterFill && !(await unapplied()) && (await p.evaluate(`${WB}.uses[0].fill.title`)) === 'Stofa');
  await click(p, R, '.redo');
  await click(p, R, 'header .apply');
  c = await peLast(p);
  check('…Redo, Apply: one config-changed with the fill edited', (await peEvents(p)) === 3 && c.fill.title === 'Stofa ný' && c.design.name === 'Stofa fjögur', JSON.stringify(c?.fill));
  await sleep(100);
  check('…each Apply handed back through setConfig (frozen) sends no second config-changed, and the designer stays as it was',
    (await p.evaluate('window.__echoes')) === 0 && (await peEvents(p)) === 3 && (await p.evaluate(`${WB}.uses[0].fill.title`)) === 'Stofa ný', String(await p.evaluate('window.__echoes')));

  // The editor removed with unapplied work.
  await peRename(p, 'Stofa fimm');
  const before = (await panelsStored(p)).length;
  await p.evaluate(`(${PE}.remove(), 1)`);
  await sleep(400);
  const st2 = await panelsStored(p);
  const copy = st2.find(d => d.name === 'Stofa fimm (unsaved copy)');
  check('the editor removed with unapplied work: the designer closes, the work saved in My panels as "Stofa fimm (unsaved copy)", nothing sent',
    !(await p.evaluate(`!!${D}`)) && st2.length === before + 1 && !!copy && copy.design.name === 'Stofa fimm (unsaved copy)' && (await peEvents(p)) === 3, JSON.stringify(st2.map(d => d.name)));
  check('no service call and no page error through Design panel', (await p.evaluate(`window.__calls.filter(c => c.kind === 'service').length`)) === 0 && p.errors.length === 0, JSON.stringify(p.errors));
  await p.close();

  // A phone: Apply on the first line, the rest on the second.
  {
    const { p: q } = await pePage(PE_CFG, { width: 412 });
    await forgetStored(q);
    await q.phone();
    await peOpenDesigner(q);
    const ph = await q.evaluate(`(() => { const r = ${R}; const b1 = r.querySelector('.bar1'); const more = r.querySelector('.more');
      const out = [...r.querySelectorAll('.bar1 > *')].filter(e => e.getBoundingClientRect().right > innerWidth + 0.5).length;
      return { apply: !!b1?.querySelector('.apply'), name: !!b1?.querySelector('.name-input'), back: !!r.querySelector('.back'), copy: !!more?.querySelector('.save-copy'),
        first: more?.firstElementChild?.className, close: !!more?.querySelector('.close'), out, h: r.querySelector('.bar1 .apply')?.getBoundingClientRect().height }; })()`);
    check('on a phone: the name and Apply on the first line, Save a copy to My panels first on the second, then Undo, Redo and Close; nothing past the screen',
      ph.apply && ph.name && !ph.back && ph.copy && /save-copy/.test(ph.first) && ph.close && ph.out === 0, JSON.stringify(ph));
    if (shotOf) await q.shot(shotOf('-designer-phone'));
    await q.close();
  }

  // No design: New panel.
  {
    const { p: q } = await pePage({ type: 'custom:hdd-room-panel', fill: { title: 'Bað' } });
    await forgetStored(q);
    await peOpenDesigner(q);
    const nw = await q.evaluate(`(() => { const r = ${R}; return { title: r.querySelector('#dz-title')?.textContent, back: !!r.querySelector('.back'),
      kinds: [...r.querySelectorAll('input[name="dz-for"]')].map(i => i.value + ':' + i.checked) }; })()`);
    check('no design: Design panel opens New panel for this display — only Panel offered, no ← Designs',
      nw.title === 'New panel for this display' && !nw.back && nw.kinds.join() === 'panel:true', JSON.stringify(nw));
    if (shotOf) await q.shot(shotOf('-new'));
    await setInput(q, R, '#dz-new-name', 'Baðherbergi');
    await click(q, R, 'input[name="dz-panel-start"][value="blank"]');
    await q.evaluate(`(${R}.querySelector('.create').click(), 1)`); await q.evaluate(settle);
    const ed = await q.evaluate(`({ edit: !!${R}.querySelector('main.edit'), shown: ${WR}.querySelector('.use-fixed .use-name')?.textContent, uses: JSON.stringify(${WB}.uses),
      chip: [...${R}.querySelectorAll('.chip')].map(c => c.textContent.trim()) })`);
    check('…Create opens it with "This display" holding the card\'s fill, not applied yet', ed.edit && ed.shown === 'This display'
      && ed.uses === JSON.stringify([{ name: 'This display', fill: { title: 'Bað' } }]) && ed.chip.includes('not applied'), JSON.stringify(ed));
    await click(q, R, 'header .apply');
    const qc = await q.evaluate('window.__pcfg.at(-1) ?? null');
    check('…Apply: one config-changed with the new panel design and the card\'s fill kept (Blank has no blanks, so "title" is a stray the editor lists); the editor then shows it',
      (await q.evaluate('window.__pcfg.length')) === 1 && qc.design?.panel === true && qc.design.name === 'Baðherbergi' && JSON.stringify(qc.fill) === '{"title":"Bað"}'
      && (await q.evaluate(`${PER}.querySelector('.stray-keys')?.textContent`)) === 'title'
      && (await q.evaluate(`${PER}.querySelector('.ed').className`)).includes('state-design'), JSON.stringify(qc).slice(0, 300));
    await click(q, R, 'header .close'); await sleep(300);
    const back = await q.evaluate(`(() => { const a = ${DEEP}; return { cls: a?.className ?? null, inEditor: !!a && ${PER}.contains(a), body: document.activeElement === document.body }; })()`);
    check('…Close: the designer gone, focus on the Design panel button drawn for the design, never on the page', !(await q.evaluate(`!!${D}`)) && /design-panel/.test(back.cls ?? '') && back.inEditor && !back.body, JSON.stringify(back));
    await q.close();
  }

  // Home Assistant's updates reach an open designer; none yet, nothing opens.
  {
    const { p: q } = await pePage(PE_CFG);
    await forgetStored(q);
    await peOpenDesigner(q);
    await q.evaluate(`(() => { window.__pe.hass = { ...window.__hass, states: { ...window.__hass.states } }; return 1; })()`);
    await q.evaluate(settle);
    check('a new hass given to the editor reaches the open designer', (await q.evaluate(`${D}.hass === window.__pe.hass && ${D}.hass !== window.__hass`)));
    // Removed with no work: nothing stored.
    await q.evaluate(`(${PE}.remove(), 1)`); await sleep(400);
    check('the editor removed while the designer holds no work: the designer closes, nothing stored, nothing sent',
      !(await q.evaluate(`!!${D}`)) && (await panelsStored(q)).length === 0 && (await peEvents(q)) === 0);
    // A designer nobody takes Apply from: never "Applied.", the work kept as unapplied.
    for (const [how, fn] of [['an editor that cannot take it', 'onPanel: () => false, '], ['no editor at all', '']]) {
      await q.evaluate(`(() => { customElements.get('hdd-designer').open({ hass: window.__hass, ${fn}panel: { design: ${JSON.stringify(PE_DESIGN)}, fill: ${JSON.stringify(PE_CFG.fill)} } }); return 1; })()`);
      await sleep(300); await q.evaluate(settle);
      await peRename(q, 'Stofa sjö');
      await click(q, R, 'header .apply');
      const t = await text(q, R, '.toast-text');
      const chip = await q.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'not applied')`);
      check(`Apply with ${how}: says the display could not be reached, not "Applied."; the work stays unapplied`,
        t === "The display's editor could not be reached, so nothing was applied." && chip, JSON.stringify({ t, chip }));
      const n = (await panelsStored(q)).length;
      await q.evaluate(`(${D}.close(), 1)`); await sleep(400);
      const st = await panelsStored(q);
      check(`…closed from outside, that work is kept as "Stofa sjö (unsaved copy)" in My panels`, st.length === n + 1 && st.at(-1).name === 'Stofa sjö (unsaved copy)', JSON.stringify(st.map(d => d.name)));
    }
    check('…no config-changed from any of it', (await peEvents(q)) === 0);
    await q.close();
    const { p: r } = await pePage(PE_CFG, { noHass: true });
    const s = await peOpenDesigner(r);
    check('Design panel pressed before Home Assistant has given the editor its hass: no designer, the line says so',
      !s.overlay && s.msg === 'Home Assistant has not connected to this editor yet. Try again in a moment.', JSON.stringify(s));
    await r.close();
  }

  // Apply keeps the fill's strays; a blank removed in the designer takes its key.
  {
    const cfg = { ...PE_CFG, fill: { ...PE_CFG.fill, temperature: 'sensor.stofa_hiti' } };
    const unread = { ...PE_DESIGN, root: { type: 'canvas', children: PE_DESIGN.root.children.filter(c => c.blank !== 'temperature') } };
    const { p: q } = await pePage(cfg);
    await forgetStored(q);
    await peOpenDesigner(q);
    await peEdit(q, unread);
    await click(q, BL, '.blank-row[data-blank="temperature"] .blank-remove');
    await click(q, R, 'header .apply');
    const c = await peLast(q);
    check('Apply after the Temperature blank was removed in the designer: its key gone from the fill, the stray "gamalt" kept (only the editor\'s Remove takes it)',
      (await peEvents(q)) === 1 && !('temperature' in c.fill) && c.fill.gamalt === 'light.gangur_pera' && !('temperature' in (c.design.blanks ?? {})), JSON.stringify(c?.fill));
    check('…the editor still lists it under "Not used by this design"', (await peText(q, '.stray-keys')) === 'gamalt');
    // Removed after Apply, with nothing more done: nothing stored.
    await q.evaluate(`(${PE}.remove(), 1)`); await sleep(400);
    check('the editor removed after Apply, nothing more done: the designer closes, nothing stored, nothing more sent',
      !(await q.evaluate(`!!${D}`)) && (await panelsStored(q)).length === 0 && (await peEvents(q)) === 1);
    await q.close();
  }

  // Save a copy when My panels already holds a panel under the id it would take.
  {
    const { p: q } = await pePage(PE_CFG);
    await forgetStored(q);
    await peOpenDesigner(q);
    await click(q, R, 'header .save-copy'); await sleep(200); await q.evaluate(settle);
    const first = await panelsStored(q);
    const stored = await q.evaluate(`JSON.stringify(window.__userData[${JSON.stringify(PANEL_KEY)}])`);
    await q.close();
    const { p: r } = await pePage(PE_CFG);
    await forgetStored(r);
    // The same id held by another panel of another name.
    const other = JSON.parse(stored); other.designs[0].name = 'Eldhús'; other.designs[0].design = { ...other.designs[0].design, name: 'Eldhús' };
    await r.evaluate(`(() => { window.__userData[${JSON.stringify(PANEL_KEY)}] = ${JSON.stringify(other)}; return 1; })()`);
    await peOpenDesigner(r);
    await click(r, R, 'header .save-copy'); await sleep(200); await r.evaluate(settle);
    const st = await panelsStored(r);
    check('Save a copy when the id it would take is held: a second panel under another id, the one there byte for byte',
      first.length === 1 && st.length === 2 && st[1].id !== st[0].id && JSON.stringify(st[0]) === JSON.stringify(other.designs[0]) && st[1].name === 'Stofa', JSON.stringify(st.map(d => [d.id, d.name])));
    await r.close();
  }

  // A press during a slow first load, twice; and a load that ends after the editor left.
  {
    const { p: q } = await pePage(PE_CFG, { mode: 'held' });
    await forgetStored(q);
    await q.evaluate(`(() => { const b = ${PER}.querySelector('.design-panel'); b.click(); b.click(); return 1; })()`);
    await sleep(400);
    releaseHeld();
    for (let i = 0; i < 30 && !(await q.evaluate(`!!${D}`)); i++) await sleep(120);
    await sleep(400);
    check('Design panel pressed twice while the designer is still loading: one designer opens', (await q.evaluate(`document.querySelectorAll('hdd-designer').length`)) === 1,
      String(await q.evaluate(`document.querySelectorAll('hdd-designer').length`)));
    await q.close();
    const { p: r } = await pePage(PE_CFG, { mode: 'held' });
    await r.evaluate(`(() => { ${PER}.querySelector('.design-panel').click(); return 1; })()`);
    await sleep(300);
    await r.evaluate(`(${PE}.remove(), 1)`);
    releaseHeld();
    await sleep(1500);
    check('…a load that ends after the editor was removed opens no designer and sends nothing', (await r.evaluate(`document.querySelectorAll('hdd-designer').length`)) === 0 && (await peEvents(r)) === 0);
    await r.close();
  }

  // The designer not loaded.
  {
    const q = await browser.page(1280, 800);
    await q.S('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/?mode=missing&load=module` });
    await sleep(700);
    await q.evaluate(PE_MOUNT(PE_CFG));
    const s = await peOpenDesigner(q);
    check('a designer that cannot be loaded: no overlay, the line under Design panel', !s.overlay
      && /^The designer could not be loaded \(.+\)\. Reinstall or update the card, then hard-refresh\.$/.test(s.msg), JSON.stringify(s));
    await peChange(q, '#hdd-b-temperature', 'sensor.stofa_hiti');
    check('…the editor still edits: one config-changed', (await q.evaluate('window.__pcfg.length')) === 1);
    await q.close();
    flakyRequests = 0;
    const f = await browser.page(1280, 800);
    await f.S('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/?mode=flaky&load=module` });
    await sleep(700);
    await f.evaluate(PE_MOUNT(PE_CFG));
    const a = await peOpenDesigner(f);
    const b = a.overlay ? a : await peOpenDesigner(f);
    check('…a load that failed once is tried again on the next press, and opens', !!b.overlay && !(await f.evaluate(`!!${PER}.querySelector('.load-why')`)), JSON.stringify({ a, b }));
    await f.close();
  }
}

// ── run ──────────────────────────────────────────────────────────────────────

const browser = await launch();
try {
  if (EDITOR_ONLY) { await editorDesignRow(); } else if (PANEL_EDITOR_ONLY) { await panelEditor(); } else if (SAFETY_ONLY) { await workSafety(); } else if (PAGES_ONLY) { await panelPages(); } else if (FIELDS_ONLY) { await panelFields(); } else if (PANEL_ONLY) { await panels(); await panelBlanks(); await panelFields(); await panelOdd(); await panelPages(); } else {
  if (!SENSORS_ONLY && !FREE_ONLY && !VIEWS_ONLY) {
  if (!CANVAS_ONLY) {
  // ── the Design tiles button ──
  section('Design tiles: a missing designer file, and one from another release');
  for (const [mode, want] of [['missing', /^The designer could not be loaded \(.+\)\. Reinstall or update the card, then hard-refresh\.$/],
    ['stale', new RegExp(`\\(designer v0\\.0\\.0-stale, card ${TAG.replace(/\./g, '\\.')}\\)`)]]) {
    const p = await newPage(mode);
    const s = await openDesigner(p);
    check(`${mode}: no overlay, and the editor says why`, !s.overlay && want.test(s.msg), JSON.stringify(s));
    const n0 = await p.evaluate('window.__configs.length');
    await p.evaluate(`(() => { window.__ed._set('title', 'Eftir'); window.__ed._flushConfig(); return 1; })()`);
    check(`${mode}: the editor still emits config changes`, (await p.evaluate('window.__configs.length')) === n0 + 1
      && (await p.evaluate('window.__configs.at(-1).title')) === 'Eftir');
    await p.evaluate(`(async () => { window.__ed._tab = 'views'; window.__ed.requestUpdate(); await window.__ed.updateComplete; return 1; })()`);
    check(`${mode}: the editor still renders another tab`, await p.evaluate(`(window.__ed.shadowRoot.querySelector('.tab-body')?.textContent.length ?? 0) > 20`));
    check(`${mode}: no page error`, p.errors.length === 0, JSON.stringify(p.errors));
    await p.close();
  }

  // ── the card's own URL, however the page loaded it ──
  // currentScript only exists for a classic script. On the module and import
  // pages the resource timings are cleared before the press, so the designer is
  // found from the stack trace alone; on import-nostack the stack names no URL,
  // so it is found from resource timing alone, and with those cleared too the
  // editor says it could not find the card.
  section('the card loaded as a classic script, a module script and by import(): the designer is found beside it');
  for (const load of ['classic', 'classic-clash', 'module', 'import', 'import-nostack', 'import-nostack-cleared']) {
    const mode = `load-${load}`;
    const page = load === 'import-nostack-cleared' ? 'import-nostack' : load;
    let p;
    try {
      p = await newPage(mode, CONFIG, [1280, 800], false, page);
    } catch (e) {
      // The editor could not be mounted: the card bundle did not define its elements.
      check(`${load}: the card defines its element`, false, String(e.message).slice(0, 300));
      continue;
    }
    check(`${load}: the card defines its element`, await p.evaluate(`!!customElements.get('ha-device-dashboard') && !!window.__ed?.shadowRoot`));
    if (load === 'classic') {
      // What the card and Lit put on window on purpose; nothing else may appear.
      const allowed = ['customCards', 'litPropertyMetadata', 'reactiveElementVersions', 'litHtmlVersions', 'litElementVersions', '__keys0'];
      const added = await p.evaluate(`window.__keys1.filter((k) => !window.__keys0.includes(k))`);
      check('classic: loading the card adds only customCards and Lit\'s own globals to window',
        added.every((k) => allowed.includes(k)) && added.includes('customCards'), JSON.stringify(added));
    }
    if (page.startsWith('import-nostack')) {
      check(`${load}: the stack trace named no URL while the card first ran`,
        await p.evaluate(`window.__stackDuring === 'Error (no stack)' && !('prepareStackTrace' in Error)`));
    }
    if (load === 'module' || load === 'import' || load === 'import-nostack-cleared') {
      await p.evaluate(`(performance.clearResourceTimings(), performance.getEntriesByType('resource').length)`);
    }
    const s = await openDesigner(p);
    if (load === 'import-nostack-cleared') {
      check(`${load}: with no source left the editor says it could not find the card, and opens nothing`,
        !s.overlay && s.msg === 'The designer could not be loaded (The card could not find where it was loaded from.). Reinstall or update the card, then hard-refresh.',
        JSON.stringify(s));
      check(`${load}: no designer was requested`, !requests.some((r) => r.includes(`designer.js?v=${mode}`)));
    } else {
      check(`${load}: Design tiles opens the designer`, s.overlay && !s.msg, JSON.stringify(s));
      check(`${load}: the designer was requested from the card's directory with its query string`,
        requests.includes(`${DIR}ha-device-dashboard-designer.js?v=${mode}`), JSON.stringify(requests.filter((r) => r.includes(mode))));
    }
    check(`${load}: no page error`, p.errors.length === 0, JSON.stringify(p.errors));
    await p.close();
  }

  section('the shell');
  const p = await newPage('dist');
  const s0 = await openDesigner(p);
  check('Design tiles opens the designer: a modal dialog on document.body', s0.overlay
    && await p.evaluate(`${R}.querySelector('dialog').open && ${R}.querySelector('dialog').matches(':modal') && ${D}.parentElement === document.body`), JSON.stringify(s0));
  check('…fetched from beside the card, with the card\'s query string',
    requests.some(u => u === `${DIR}ha-device-dashboard-designer.js?v=dist`), JSON.stringify(requests.filter(u => /designer/.test(u))));
  check('the list: My designs and On this dashboard, read from the account store',
    (await text(p, R, '#dz-h-mine')) === 'My designs' && (await text(p, R, '#dz-h-dash')) === 'On this dashboard');

  await click(p, R, '.new-design');
  const pills = await p.evaluate(`Object.fromEntries([...${R}.querySelectorAll('.pill')].map(b => [b.dataset.kind, b.disabled]))`);
  check('New design: kinds on the dashboard can be picked, others cannot (relay, dimmer, sensor yes; lock no)',
    pills.relay === false && pills.dimmer === false && pills.sensor === false && pills.lock === true, JSON.stringify(pills));
  check('Create is disabled with no name and no kind', await p.evaluate(`${R}.querySelector('.create').disabled`));
  await setInput(p, R, '#dz-new-name', 'Eldhús rofi');
  check('…and with a name but no kind', await p.evaluate(`${R}.querySelector('.create').disabled`));
  await click(p, R, '.pill[data-kind="relay"]');
  check('…enabled with a name and a kind', !(await p.evaluate(`${R}.querySelector('.create').disabled`)));
  await click(p, R, '.create');
  await sleep(300); await p.evaluate(settle);
  check('Create opens it: id eldhus_rofi, Private, unsaved, Use on disabled',
    (await text(p, R, 'header .id')) === 'eldhus_rofi' && (await text(p, R, '.state')) === 'Private'
    && await p.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved') && ${R}.querySelector('.useon-btn').getAttribute('aria-disabled') === 'true'`));
  const why = await p.evaluate(`(() => { const b = ${R}.querySelector('.useon-btn'); const id = b.getAttribute('aria-describedby');
    return { native: b.disabled, desc: id ? ${R}.getElementById(id)?.textContent.trim() ?? null : null, title: b.title, panel: !!${R}.querySelector('.useon') }; })()`);
  check('…Use on is marked unavailable but stays a focusable button, its reason its description, nothing open',
    !why.native && why.desc === 'Publish first to choose where it is used.' && why.title === '' && !why.panel, JSON.stringify(why));
  /** Use on's panel while unpublished: the sentence and a Publish button, and where focus is. */
  const unpubPanel = (pg) => pg.evaluate(`(() => { const u = ${R}.querySelector('.useon'); const a = ${DEEP};
    return u ? { text: u.querySelector('.useon-why')?.textContent.trim() ?? null, publish: u.querySelector('.useon-publish')?.textContent.trim() ?? null,
      checks: u.querySelectorAll('.check').length, focus: a?.className ?? null, expanded: ${R}.querySelector('.useon-btn').getAttribute('aria-expanded'), inside: ${FOCUS_IN} } : null; })()`);
  await p.clickAt(await centre(p, `${R}.querySelector('.useon-btn')`));
  await p.evaluate(settle);
  const up1 = await unpubPanel(p);
  check('a mouse press on Use on while unpublished opens its panel: the sentence and a Publish button, focus on it',
    up1?.text === 'Publish first to choose where it is used.' && up1.publish === 'Publish' && up1.checks === 0 && /useon-publish/.test(up1.focus ?? '') && up1.expanded === 'true',
    JSON.stringify(up1));
  await p.key('Escape', 'Escape', 27);
  await p.evaluate(settle);
  check('…Escape closes it, focus back on Use on', await p.evaluate(`!${R}.querySelector('.useon') && ${DEEP}?.classList.contains('useon-btn')`));
  await p.key('Enter', 'Enter', 13);
  await p.evaluate(settle);
  const up2 = await unpubPanel(p);
  check('…Enter on Use on opens the same panel', up2?.text === 'Publish first to choose where it is used.' && up2.inside, JSON.stringify(up2));
  await p.key('Escape', 'Escape', 27);
  await p.evaluate(settle);
  check('…(and no config was sent by any of it)', (await p.evaluate('window.__configs.length')) === 0);

  section('the workbench');
  check('the workbench and the preview are drawn', await p.evaluate(`!!${WB} && !!${PV}`));
  check('the workbench tile is a real card, inert', await p.evaluate(`!!${BCARD} && ${BCARD}.inert === true && ${BCARD}.hasAttribute('inert')`));
  const bcfg = await p.evaluate(`(() => { const c = ${BCARD}._config; return { devices: c.devices, designs: Object.keys(c.designs), ds: c.device_styles[c.devices[0]]?.design, views: c.views, hc: c.header_cards }; })()`);
  check('…narrowed to one device, the draft its only design, no views or embedded cards',
    bcfg.devices.length === 1 && bcfg.designs.join() === '__draft' && bcfg.ds === '__draft' && !bcfg.views && !bcfg.hc, JSON.stringify(bcfg));
  const parts = await p.evaluate(`[...${WR}.querySelectorAll('.part')].map(b => b.dataset.part)`);
  check('the palette offers what relays have', ['row', 'column', 'name', 'room', 'value-power', 'switch'].every(x => parts.includes(x)) && !parts.includes('value-temperature'), JSON.stringify(parts));
  const d0 = await design(p);
  check('the design starts as a column (the tile) holding one line: name + switch',
    d0.root.type === 'column' && d0.root.children.length === 1 && d0.root.children[0].type === 'row'
    && JSON.stringify(lineKinds(d0)) === '["text:name","toggle:state"]', JSON.stringify(d0.root));

  section('the preview');
  const shown = () => p.evaluate(`[...${PCARD}.shadowRoot.querySelectorAll('.tile')].map(t => t.querySelector('.tile-name, .dz-text')?.textContent.trim() ?? t.textContent.trim().slice(0, 30))`);
  const previewIds = () => p.evaluate(`${PCARD}._config.devices`);
  check('the preview is a real card, inert', await p.evaluate(`!!${PCARD} && ${PCARD}.inert === true`));
  check('it shows the picked devices: one per channel count, then the unavailable one',
    JSON.stringify(await previewIds()) === '["pm1","pm3","una"]', JSON.stringify(await previewIds()));
  const pcfg = await p.evaluate(`(() => { const c = ${PCARD}._config; return { design: c.design, designs: Object.keys(c.designs), header: c.show_header, rooms: c.show_rooms, views: c.views }; })()`);
  check('…with the draft at the card rung and the chrome off', pcfg.design === '__draft' && pcfg.designs.join() === '__draft' && pcfg.header === false && pcfg.rooms === false && !pcfg.views, JSON.stringify(pcfg));
  const designedCount = () => p.evaluate(`${PCARD}.shadowRoot.querySelectorAll('.tile.tile--designed').length`);
  check('…and every one of them draws the design', (await designedCount()) === 3, String(await designedCount()));
  check('no "does not fit" line when the design fits them all', !(await p.evaluate(`!!${PR}.querySelector('.prev-fit')`)));
  check('Live controls is off, and its warning is not shown', await p.evaluate(`!${PR}.querySelector('#dz-live').checked && !${PR}.querySelector('.live-warn')`));

  section('notices: neither designer card shows one');
  check('the workbench tile shows no discovery or delegate notice', (await noticesOf(p, BCARD)).length === 0, JSON.stringify(await noticesOf(p, BCARD)));
  check('the preview shows no discovery or delegate notice', (await noticesOf(p, PCARD)).length === 0, JSON.stringify(await noticesOf(p, PCARD)));
  const control = await controlNotices(p, PCARD);
  check('(control: the same card without the designer\'s two fields shows the discovery notice, so the two checks above can fail)',
    control.includes('discovery'), JSON.stringify(control));

  section('layout at 1280 × 800');
  const lay = await p.evaluate(`(() => { const r = (el) => el.getBoundingClientRect(); const wb = r(${WB}), pv = r(${PV});
    const w = ${R}.querySelector('.workbench'); const st = ${WR}.querySelector('.stage'), side = ${WR}.querySelector('.side');
    return { wbR: wb.right, pvL: pv.left, pvR: pv.right, vw: innerWidth, overflow: w.scrollWidth - w.clientWidth,
      stageOverflow: st.scrollWidth - st.clientWidth, tileW: r(${WR}.querySelector('.tile-wrap')).width, side: r(side).width }; })()`);
  check('workbench and preview side by side, not overlapping, nothing scrolls sideways',
    lay.wbR <= lay.pvL + 0.5 && lay.pvR <= lay.vw + 0.5 && lay.overflow <= 0 && lay.stageOverflow <= 0 && lay.tileW >= 379 && lay.side >= 239, JSON.stringify(lay));
  const kr1280 = await p.evaluate(KEY_RECTS);
  keyRectsCheck(1280, kr1280);

  // ── edits on the workbench, watched in the preview ──
  section('drag "Power value" from the palette onto the tile');
  const partAt = await centre(p, `${WR}.querySelector('[data-part="value-power"]')`);
  const root = (await rectsOf(p, L))[0];
  const sw = (await rectsOf(p, `${L}.children.1`))[0];
  let mid = {};
  await p.drag(partAt, { x: root.x + root.w - 2, y: sw.y + sw.h / 2 }, { steps: 10, beforeRelease: async () => {
    await p.evaluate(settle);
    mid = await p.evaluate(`(() => { const m = ${WR}.querySelector('.marker'); const g = ${WR}.querySelector('.ghost');
      return { marker: !!m, w: m ? m.getBoundingClientRect().width : 0, h: m ? m.getBoundingClientRect().height : 0, ghost: g?.textContent.trim() ?? null }; })()`);
  } });
  await p.evaluate(settle);
  check('mid-drag: the drop marker is a thin line and the ghost names the part', mid.marker && mid.w <= 4 && mid.h > 10 && mid.ghost === 'Power value', JSON.stringify(mid));
  check('the line gained the node, at its end', JSON.stringify(lineKinds(await design(p))) === '["text:name","toggle:state","value:power"]', JSON.stringify(lineKinds(await design(p))));
  const tileNum = await p.evaluate(`[...${BCARD}.shadowRoot.querySelectorAll('[data-p="${L}.children.2"]')].map(e => e.textContent.trim())`);
  check('the tile shows a number', tileNum.length === 1 && /\d/.test(tileNum[0]), JSON.stringify(tileNum));
  const prevNums = () => p.evaluate(`[...${PCARD}.shadowRoot.querySelectorAll('[data-p="${L}.children.2"]')].map(e => e.closest('[data-d]')?.dataset.d)`);
  check('the preview redraws on the edit: every previewed device shows the value', JSON.stringify((await prevNums()).sort()) === '["pm1","pm3","una"]', JSON.stringify(await prevNums()));
  if (SHOT) {
    await p.evaluate(settle);
    await p.shot(SHOT);
    console.log(`(screenshot saved to ${SHOT})`);
  }

  section('reorder, a drop on its own place, Delete, undo and redo');
  const val = (await rectsOf(p, `${L}.children.2`))[0];
  const nm = (await rectsOf(p, `${L}.children.0`))[0];
  await p.drag({ x: val.x + val.w / 2, y: val.y + val.h / 2 }, { x: nm.x + 3, y: nm.y + nm.h / 2 });
  await p.evaluate(settle);
  check('dragging it before the name reorders: value, name, switch', JSON.stringify(lineKinds(await design(p))) === '["value:power","text:name","toggle:state"]', JSON.stringify(lineKinds(await design(p))));
  const v2 = (await rectsOf(p, `${L}.children.0`))[0];
  const before = JSON.stringify(await design(p));
  await p.drag({ x: v2.x + v2.w / 2, y: v2.y + v2.h / 2 }, { x: v2.x + 2, y: v2.y + v2.h / 2 });
  await p.evaluate(settle);
  check('a drop on its own place changes nothing and is no undo step', JSON.stringify(await design(p)) === before && !(await p.evaluate(`${D}._history.canRedo()`)));
  check('the tile area has focus', await p.evaluate(`${WR}.activeElement?.classList.contains('overlay')`));
  await p.key('Delete', 'Delete', 46);
  await p.evaluate(settle);
  check('Delete removes the selected part', JSON.stringify(lineKinds(await design(p))) === '["text:name","toggle:state"]', JSON.stringify(lineKinds(await design(p))));
  check('…and the preview drops it from every device', (await prevNums()).length === 0, JSON.stringify(await prevNums()));
  await p.key('z', 'KeyZ', 90, 2);
  await p.evaluate(settle);
  check('Ctrl+Z restores it', JSON.stringify(lineKinds(await design(p))) === '["value:power","text:name","toggle:state"]');
  check('…and the preview redraws on undo', (await p.evaluate(`[...${PCARD}.shadowRoot.querySelectorAll('[data-p="${L}.children.0"]')].length`)) === 3);
  await p.key('z', 'KeyZ', 90, 2 | 8);
  await p.evaluate(settle);
  check('Ctrl+Shift+Z redoes the delete', JSON.stringify(lineKinds(await design(p))) === '["text:name","toggle:state"]');
  await p.key('z', 'KeyZ', 90, 2);
  await p.evaluate(settle);

  section('Undo and Redo pressed until they disable themselves: focus stays in the designer');
  {
    const at = () => p.evaluate(`(() => { const a = ${DEEP}; return { cls: a?.className ?? null, inside: ${FOCUS_IN},
      undo: ${R}.querySelector('.undo').disabled, redo: ${R}.querySelector('.redo').disabled }; })()`);
    const keep = JSON.stringify(await design(p));
    await p.evaluate(`${R}.querySelector('.undo').focus()`);
    let n = 0, f = await at();
    while (!f.undo && n < 40) { await p.key('Enter', 'Enter', 13); await p.evaluate(settle); f = await at(); n++; }
    check('Undo by Enter until nothing is left: it disables itself and focus moves to Redo',
      n > 0 && f.undo && /\bredo\b/.test(f.cls ?? '') && f.inside, JSON.stringify({ n, f }));
    let m = 0;
    while (!f.redo && m < 40) { await p.key('Enter', 'Enter', 13); await p.evaluate(settle); f = await at(); m++; }
    // One more step than Undo took: the Delete undone just before is redone too.
    check('…Redo by Enter to the end: it disables itself and focus moves to Undo',
      m === n + 1 && f.redo && /\bundo\b/.test(f.cls ?? '') && f.inside, JSON.stringify({ n, m, f }));
    await p.key('z', 'KeyZ', 90, 2);
    await p.evaluate(settle);
    check('…and one Ctrl+Z puts the design back as it was', JSON.stringify(await design(p)) === keep);
  }

  section('keyboard: the outline, Enter on a part, Alt+Arrow');
  await click(p, WR, `.outline [data-path="${L}"]`);
  await p.evaluate(`${WR}.querySelector('[data-part="row"]').focus()`);
  await p.key('Enter', 'Enter', 13);
  await p.evaluate(settle);
  const d5 = await design(p);
  check('Enter on "Row" appends it to the selected line', JSON.stringify(lineKinds(d5)) === '["value:power","text:name","toggle:state","row"]', JSON.stringify(lineKinds(d5)));
  await p.key('ArrowUp', 'ArrowUp', 38, 1);
  await p.evaluate(settle);
  check('Alt+ArrowUp moves it one place earlier', JSON.stringify(lineKinds(await design(p))) === '["value:power","text:name","row","toggle:state"]');

  section('keyboard: Alt+ArrowRight into the line before it, Alt+ArrowLeft out again, one undo per step');
  const kb0 = JSON.stringify(await design(p));
  await click(p, WR, '.outline [data-path="root"]');
  await p.evaluate(`${WR}.querySelector('[data-part="value-power"]').focus()`);
  await p.key('Enter', 'Enter', 13);
  await p.evaluate(settle);
  const kb1 = JSON.stringify(await design(p));
  check('(a Power value at the tile\'s top level, after the line)', JSON.stringify(kinds(await design(p))) === '["row","value:power"]', JSON.stringify(kinds(await design(p))));
  await p.evaluate(`${WR}.querySelector('.outline [data-path="root.children.1"]').focus()`);
  const where = () => p.evaluate(`(() => { const set = ${WR}.querySelector('hdd-dz-settings');
    return { focus: ${WR}.activeElement?.dataset.path ?? null, current: ${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path ?? null,
      crumb: [...${WR}.querySelectorAll('.crumb')].at(-1)?.textContent.trim() ?? null, setPath: set.path,
      role: set.shadowRoot.querySelector('#dz-set-role')?.value ?? null, source: set.shadowRoot.querySelector('#dz-set-source')?.value ?? null }; })()`);
  await p.key('ArrowRight', 'ArrowRight', 39, 1);
  await p.evaluate(settle);
  const kb2 = JSON.stringify(await design(p));
  const dIn = await design(p);
  const wIn = await where();
  check('Alt+ArrowRight puts it at the end of the line before it', JSON.stringify(kinds(dIn)) === '["row"]'
    && JSON.stringify(lineKinds(dIn)) === '["value:power","text:name","row","toggle:state","value:power"]', JSON.stringify(dIn.root));
  check('…selection, focus, breadcrumb and settings follow it to its new place',
    wIn.focus === `${L}.children.4` && wIn.current === `${L}.children.4` && wIn.crumb === 'Power value' && wIn.setPath === `${L}.children.4` && wIn.role === 'power', JSON.stringify(wIn));
  await p.key('ArrowLeft', 'ArrowLeft', 37, 1);
  await p.evaluate(settle);
  const wOut = await where();
  check('Alt+ArrowLeft moves it out again, to just after the line', JSON.stringify(await design(p)) === kb1, JSON.stringify(kinds(await design(p))));
  check('…and the selection and focus follow', wOut.focus === 'root.children.1' && wOut.current === 'root.children.1' && wOut.setPath === 'root.children.1', JSON.stringify(wOut));
  await p.key('ArrowLeft', 'ArrowLeft', 37, 1);
  await p.evaluate(settle);
  check('Alt+ArrowLeft at the top level changes nothing and says why',
    JSON.stringify(await design(p)) === kb1 && (await text(p, WR, '.refusal')) === 'Already at the top level.', await text(p, WR, '.refusal'));
  await p.key('z', 'KeyZ', 90, 2);
  await p.evaluate(settle);
  check('Ctrl+Z undoes the move out, and only that', JSON.stringify(await design(p)) === kb2);
  await p.key('z', 'KeyZ', 90, 2);
  await p.evaluate(settle);
  check('…Ctrl+Z again undoes the move in', JSON.stringify(await design(p)) === kb1);
  await p.key('z', 'KeyZ', 90, 2);
  await p.evaluate(settle);
  check('…and once more the add', JSON.stringify(await design(p)) === kb0);

  section('settings follow the selection between two parts of one type');
  await click(p, WR, `.outline [data-path="${L}"]`);
  await p.evaluate(`${WR}.querySelector('[data-part="value-power"]').focus()`);
  await p.key('Enter', 'Enter', 13);
  await p.evaluate(settle);
  const A = `${L}.children.0`, B = `${L}.children.4`;
  const shownSettings = () => p.evaluate(`(() => { const s = ${SET}; const sel = s.querySelector('#dz-set-size');
    return { size: sel.value, sizeText: sel.selectedOptions[0]?.textContent.trim(), unit: s.querySelector('#dz-set-unit').value }; })()`);
  const pick = (path) => click(p, WR, `.outline [data-path="${path}"]`);
  await pick(A);
  await p.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-size'); s.value = 'l'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await p.evaluate(settle);
  check('A: size Large is written', (await design(p)).root.children[0].children[0].style?.size === 'l');
  await pick(B);
  await p.evaluate(`${SET}.querySelector('#dz-set-size').focus()`);
  await p.key('ArrowDown', 'ArrowDown', 40);
  await p.evaluate(settle);
  check('B: a size picked with the keyboard is written (Extra small)', (await design(p)).root.children[0].children[4].style?.size === 'xs');
  await pick(A);
  const a1 = await shownSettings();
  check('A shows Large', a1.size === 'l' && a1.sizeText === 'Large', JSON.stringify(a1));
  await pick(B);
  const b1 = await shownSettings();
  check('back on B: the select shows Extra small, the size B has', b1.size === 'xs' && b1.sizeText === 'Extra small', JSON.stringify(b1));
  await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);   // B's size
  await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);   // A's size
  await p.key('z', 'KeyZ', 90, 2); await p.evaluate(settle);   // B
  check('(B and both sizes undone)', (await design(p)).root.children[0].children.length === 4 && !(await design(p)).root.children[0].children[0].style?.size,
    JSON.stringify((await design(p)).root));

  section('a drop the model refuses');
  const rowEl = (await rectsOf(p, `${L}.children.2`))[0];
  const nm2 = (await rectsOf(p, `${L}.children.1`))[0];
  await p.drag({ x: nm2.x + nm2.w / 2, y: nm2.y + nm2.h / 2 }, { x: rowEl.x + rowEl.w / 2, y: rowEl.y + rowEl.h / 2 });
  await p.evaluate(settle);
  check('the name moved into the row replaces its spacer', JSON.stringify((await design(p)).root.children[0].children[1].children.map(c => c.type)) === '["text"]', JSON.stringify((await design(p)).root));
  await click(p, WR, `.outline [data-path="${L}.children.1"]`);
  const inner = (await rectsOf(p, `${L}.children.1.children.0`))[0];
  const beforeSelf = JSON.stringify(await design(p));
  await p.drag({ x: inner.x + 4, y: inner.y + inner.h / 2 }, { x: inner.x + inner.w - 4, y: inner.y + inner.h / 2 });
  await p.evaluate(settle);
  check('dragging the row into its own child is refused, with the reason under the tile',
    (await text(p, WR, '.refusal')) === 'A part cannot be moved into itself.' && JSON.stringify(await design(p)) === beforeSelf, await text(p, WR, '.refusal'));

  section('pin a device');
  await p.evaluate(`(() => { const s = ${PR}.querySelector('#dz-pin'); s.value = 'pm2'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await p.evaluate(settle);
  check('the pinned device comes first, and the others still show one per channel count',
    JSON.stringify(await previewIds()) === '["pm2","pm3","una"]', JSON.stringify(await previewIds()));
  check('it is listed as pinned, with an Unpin button', await p.evaluate(`!!${PR}.querySelector('.pins [data-id="pm2"] .unpin')`));
  const unpin = await p.evaluate(`(() => { const r = ${PR}.querySelector('.pins [data-id="pm2"] .unpin').getBoundingClientRect(); return [r.width, r.height]; })()`);
  check('…at least 24 × 24 px', unpin[0] >= 24 && unpin[1] >= 24, JSON.stringify(unpin));
  check('the preview\'s tiles are a named group', await p.evaluate(`(() => { const h = ${PR}.querySelector('.prev-host'); return h.getAttribute('role') === 'group' && h.getAttribute('aria-label') === 'Preview tiles'; })()`));
  check('the pin picker no longer offers it', await p.evaluate(`![...${PR}.querySelectorAll('#dz-pin option')].some(o => o.value === 'pm2')`));
  await click(p, PR, '.pins [data-id="pm2"] .unpin');
  check('Unpin puts the choice back', JSON.stringify(await previewIds()) === '["pm1","pm3","una"]', JSON.stringify(await previewIds()));

  section('a tap on the inert preview');
  const tog = await centre(p, `${PCARD}.shadowRoot.querySelector('[data-d="pm1"] .dz-toggle')`);
  await p.clickAt(tog);
  await p.evaluate(settle);
  check('a real click on a preview toggle with Live controls off makes no call', (await actuations(p)).length === 0, JSON.stringify(await actuations(p)));

  section('save, publish, Use on');
  await click(p, R, '.save');
  await p.evaluate(settle);
  check('Save says where: your account', (await text(p, R, '.toast-text')) === 'Saved to your account', await text(p, R, '.toast-text'));
  check('…the account holds it', await p.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).some(d => d.id === 'eldhus_rofi')`));
  check('…and a save sends no config to the editor', (await p.evaluate('window.__configs.length')) === 0);
  // By keyboard: the button pressed goes away, and focus must not go with it.
  await p.evaluate(`${R}.querySelector('.publish').focus()`);
  await p.key('Enter', 'Enter', 13);
  await sleep(200); await p.evaluate(settle);
  const pub = await lastConfig(p);
  check('Publish puts designs.eldhus_rofi in the editor\'s config', !!pub?.designs?.eldhus_rofi && JSON.stringify(pub.designs.eldhus_rofi.applies_to) === '["relay"]', JSON.stringify(pub?.designs));
  check('…the bar says it is stored when the dashboard is saved', (await text(p, R, '.state')) === 'Published · stored when the dashboard is saved', await text(p, R, '.state'));
  check('…and the toast says what comes next', (await text(p, R, '.toast-text')) === 'Published. Choose where it is used with Use on, then press Save in the card editor.', await text(p, R, '.toast-text'));
  const afterPub = await p.evaluate(`(() => { const a = ${DEEP}; return { open: !!${R}.querySelector('.useon'), unpub: a?.classList.contains('unpublish') ?? false, inside: ${FOCUS_IN} }; })()`);
  check('a first publish opens Use on, and focus is on the Unpublish button that took Publish\'s place', afterPub.open && afterPub.unpub && afterPub.inside, JSON.stringify(afterPub));
  check('…Use on names its panel and claims no popup', await p.evaluate(`(() => { const b = ${R}.querySelector('.useon-btn');
    return !b.hasAttribute('aria-haspopup') && b.getAttribute('aria-controls') === 'dz-useon' && b.getAttribute('aria-expanded') === 'true' && !!${R}.querySelector('#dz-useon'); })()`));
  check('…its note says to save in the card editor', (await text(p, R, '.use-on-note')) === 'Press Save in the card editor to keep these.', await text(p, R, '.use-on-note'));
  const keys = await p.evaluate(`[...${R}.querySelectorAll('.useon .check')].map(l => l.dataset.key)`);
  check('Use on lists the card, the view, every room and No room', ['everywhere', 'view:allt', 'room:Eldhús', 'room:Stofa', 'room:'].every(k => keys.includes(k)), JSON.stringify(keys));
  await click(p, R, '.useon .check[data-key="room:Stofa"] input');
  check('Use on room Stofa writes area_styles.Stofa.design', (await lastConfig(p))?.area_styles?.Stofa?.design === 'eldhus_rofi', JSON.stringify((await lastConfig(p))?.area_styles));
  await click(p, R, '.useon .check[data-key="room:"] input');
  const nr = (await lastConfig(p))?.area_styles ?? {};
  check('Use on No room writes the key the cascade reads (area_styles["No Area"]), not ""', nr['No Area']?.design === 'eldhus_rofi' && !('' in nr), JSON.stringify(nr));
  await p.key('Escape', 'Escape', 27);
  await p.evaluate(settle);
  check('Escape closes the Use on menu first; the designer stays', await p.evaluate(`!${R}.querySelector('.useon') && !!${D}`));
  check('no Escape reached the document', (await p.evaluate('window.__docEsc')) === 0);

  section('Live controls');
  check('the whole session so far, Live controls off: no service call and no replayed press', (await actuations(p)).length === 0, JSON.stringify(await actuations(p)));
  await p.evaluate(`(() => { const c = ${PR}.querySelector('#dz-live'); c.click(); return 1; })()`);
  await p.evaluate(settle);
  check('on: the warning shows and the preview card is no longer inert',
    (await text(p, PR, '.live-warn')) === 'Controls now switch real devices.' && await p.evaluate(`${PCARD}.inert === false`));
  check('…the workbench tile stays inert', await p.evaluate(`${BCARD}.inert === true`));
  const liveW = await p.evaluate(`({ host: ${PR}.querySelector('.prev-host').getBoundingClientRect().width, card: ${PCARD}.getBoundingClientRect().width })`);
  check('…and the preview card keeps its width (the host\'s "live" class is not the Live controls label\'s)', liveW.card >= liveW.host - 0.5 && liveW.card >= 300, JSON.stringify(liveW));
  const tog2 = await centre(p, `${PCARD}.shadowRoot.querySelector('[data-d="pm1"] .dz-toggle')`);
  await p.clickAt(tog2);
  await p.evaluate(settle);
  const live = await actuations(p);
  check('a real click on a preview toggle reaches the service spy', live.length === 1 && live[0].domain === 'switch' && /^turn_(on|off)$/.test(live[0].service), JSON.stringify(live));
  const nameAt = await centre(p, `${PCARD}.shadowRoot.querySelector('[data-d="pm1"] .dz-text')`);
  await p.clickAt(nameAt);
  await p.evaluate(settle);
  const tap = await p.evaluate(`({ sheet: !!${PCARD}._detailDevice, goto: window.__goto.length, mi: window.__moreInfo, open: !!${D}, url: location.pathname })`);
  check('a tap on a live tile opens the card\'s own detail sheet inside the preview, and nothing leaves the designer',
    tap.sheet && tap.goto === 0 && tap.mi === 0 && tap.open && tap.url === '/', JSON.stringify(tap));
  await p.evaluate(`${PR}.querySelector('#dz-live').focus()`);
  await p.key('Escape', 'Escape', 27);
  await p.evaluate(settle);
  check('Escape closes that sheet, not the designer', await p.evaluate(`!${PCARD}._detailDevice && !!${D}`));
  await p.evaluate(`${PCARD}.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: 'switch.eldhus_relay_switch_0' } }))`);
  check('a more-info request from the preview is stopped there (Home Assistant would open it beneath the designer)', (await p.evaluate('window.__moreInfo')) === 0);
  await p.evaluate(`(() => { const c = ${PR}.querySelector('#dz-live'); c.click(); return 1; })()`);
  await p.evaluate(settle);
  check('off again: no warning, and the preview card is inert', !(await p.evaluate(`!!${PR}.querySelector('.live-warn')`)) && await p.evaluate(`${PCARD}.inert === true`));
  await p.evaluate('window.__calls = window.__calls.filter(c => c.kind !== "service")');
  await p.clickAt(await centre(p, `${PCARD}.shadowRoot.querySelector('[data-d="pm1"] .dz-toggle')`));
  await p.evaluate(settle);
  check('…and the same click makes no call', (await actuations(p)).length === 0, JSON.stringify(await actuations(p)));

  section('closing with unsaved work, reopening');
  await setInput(p, R, '.name-input', 'Eldhús rofi 2', 'change');
  check('a rename is an undo step and leaves the design unsaved', await p.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`));
  await p.evaluate(`${R}.querySelector('.save').focus()`);
  await p.key('Escape', 'Escape', 27);
  await p.evaluate(settle);
  check('Escape with unsaved work asks: Save, Discard, Cancel',
    (await text(p, R, '#dz-prompt-title')) === 'Save your changes?'
    && JSON.stringify(await p.evaluate(`[...${R}.querySelectorAll('.prompt .acts button')].map(b => b.textContent.trim())`)) === '["Save","Discard","Cancel"]');
  check('…and the Escape never reached the document', (await p.evaluate('window.__docEsc')) === 0);
  await click(p, R, '.prompt .cancel');
  check('Cancel keeps the designer and the edit', await p.evaluate(`!${R}.querySelector('.prompt') && ${R}.querySelector('.name-input').value === 'Eldhús rofi 2'`));
  await click(p, R, '.close');
  check('Close with unsaved work asks too', (await text(p, R, '#dz-prompt-title')) === 'Save your changes?');
  await click(p, R, '.prompt .discard');
  await p.evaluate(settle);
  check('Discard closes the designer', !(await p.evaluate(`!!${D}`)));
  await sleep(300);
  check('…and saves nothing: the discarded name is in neither store',
    !(await p.evaluate(`JSON.stringify(window.__userData).includes('Eldhús rofi 2') || JSON.stringify({ ...localStorage }).includes('Eldhús rofi 2')`)));

  const s1 = await openDesigner(p);
  check('Design tiles opens it again', s1.overlay);
  await p.evaluate(settle); await sleep(200);
  const chip = await text(p, R, '.mine .row[data-id="eldhus_rofi"] .chip');
  check('reopened, the list\'s chip is the short word (the sentence is the edit bar\'s)', chip === 'Published', chip);
  const notes = await p.evaluate(`[...${R}.querySelectorAll('.list-note')].map(n => n.textContent.trim())`);
  check('…and each list says what it holds', JSON.stringify(notes) === JSON.stringify(['Private to you. A dashboard does not use these until you publish.',
    'Saved in this card\'s settings. These can be used on tiles.']), JSON.stringify(notes));
  const dashBtn = await p.evaluate(`(() => { const b = ${R}.querySelector('.dash .row[data-id="eldhus_rofi"] .delete'); return b ? [b.textContent.trim(), b.getAttribute('aria-label')] : null; })()`);
  check('On this dashboard: the button says Unpublish, as its accessible name does',
    JSON.stringify(dashBtn) === '["Unpublish","Unpublish Eldhús rofi"]', JSON.stringify(dashBtn));
  await click(p, R, '.dash .row[data-id="eldhus_rofi"] .open');
  await sleep(200); await p.evaluate(settle);
  check('…and so does the bar, never a plain "Published"', (await text(p, R, '.state')) === 'Published · stored when the dashboard is saved', await text(p, R, '.state'));
  check('Live controls starts off again', await p.evaluate(`!${PR}.querySelector('#dz-live').checked && ${PCARD}.inert === true`));

  section('unpublish');
  await click(p, R, '.unpublish');
  const promptText = await text(p, R, '.prompt');
  check('Unpublish asks first and names where it is used', /Unpublish “Eldhús rofi”\?/.test(promptText ?? '') && /Stofa/.test(promptText) && /no room/i.test(promptText), promptText);
  await click(p, R, '.prompt .cancel');

  section('Use on No room reaches the card');
  await click(p, R, '.useon-btn');
  await click(p, R, '.useon .check[data-key="room:Stofa"] input');
  await p.key('Escape', 'Escape', 27);
  await p.evaluate(settle);
  await click(p, R, '.close');
  await p.evaluate(settle);
  check('Close with nothing unsaved closes at once', !(await p.evaluate(`!!${D}`)));
  const drawn = await p.evaluate(`(async () => { const c = document.createElement('ha-device-dashboard');
    c.setConfig(window.__ed._config); c.hass = window.__hass; document.body.appendChild(c);
    await c.updateComplete; await new Promise(r => setTimeout(r, 300)); await c.updateComplete;
    const tiles = [...c.shadowRoot.querySelectorAll('.tile')];
    const of = (n) => tiles.find(t => t.textContent.includes(n));
    const r = { laus: of('Laus relay')?.classList.contains('tile--designed'), eld: of('Eldhús relay')?.classList.contains('tile--designed'),
      stofa: of('Stofa relay')?.classList.contains('tile--designed') };
    c.remove(); return r; })()`);
  check('with the editor\'s config, the device with no room draws the design and the others do not', drawn.laus === true && drawn.eld === false && drawn.stofa === false, JSON.stringify(drawn));

  section('the editor\'s config');
  const bad = await p.evaluate(ONLY_DESIGN_KEYS);
  check('every config the editor emitted changed design keys only', bad.length === 0 && (await p.evaluate('window.__configs.length')) > 0, JSON.stringify(bad));
  check('__draft never reached the editor\'s config', !(await p.evaluate(`JSON.stringify(window.__configs).includes('__draft') || JSON.stringify(window.__ed._config).includes('__draft')`)));
  check('after Live controls went off, the rest of the session made no service call', (await actuations(p)).length === 0, JSON.stringify(await actuations(p)));
  check('no uncaught exception on the page', p.errors.length === 0, JSON.stringify(p.errors));
  await p.close();

  // ── a design for a kind with no device, and one some devices do not fit ──
  section('a kind with no device');
  const lockCfg = { ...CONFIG, designs: { las: { name: 'Lás', applies_to: ['lock'], root: { type: 'row', children: [{ type: 'text', source: 'name' }] } } } };
  const q = await newPage('dist', lockCfg);
  await openDesigner(q);
  await click(q, R, '.dash .row[data-id="las"] .open');
  await sleep(300); await q.evaluate(settle);
  const parts2 = await q.evaluate(`[...${WR}.querySelectorAll('.part')].map(b => b.dataset.part)`);
  check('the palette offers layout parts, name, room and a label, and says why', JSON.stringify(parts2) === '["row","column","grid","space","name","room","badge"]'
    && /No device of the chosen types/.test(await text(q, WR, '.palette-note') ?? ''), JSON.stringify(parts2));
  check('the tile area says so, with no card and the device picker disabled',
    /no device of this kind/.test(await text(q, WR, '.tile-status') ?? '') && !(await q.evaluate(`!!${BCARD}`)) && await q.evaluate(`${WR}.querySelector('#dz-device').disabled`)
    && (await q.evaluate(`${WR}.querySelector('.tile-status').getAttribute('role')`)) === 'status');
  check('…and the empty Control group says why', /These devices have nothing to switch or slide\./.test(await text(q, WR, '.palette') ?? ''), await text(q, WR, '.palette'));
  check('the preview says no device of this kind is on this dashboard, and draws no card',
    (await text(q, PR, '.prev-empty')) === 'No device of this kind is on this dashboard.' && !(await q.evaluate(`!!${PCARD}`)));
  await click(q, WR, '.outline [data-path="root"]');
  await q.evaluate(`${WR}.querySelector('[data-part="room"]').focus()`);
  await q.key('Enter', 'Enter', 13);
  await q.evaluate(settle);
  check('parts can still be added from the keyboard', JSON.stringify(kinds(await design(q))) === '["text:name","text:area"]');
  await click(q, R, '.back');
  await click(q, R, '.prompt .discard');

  section('a design some previewed devices do not fit');
  await click(q, R, '.new-design');
  await setInput(q, R, '#dz-new-name', 'Rofi og mælir');
  await click(q, R, '.pill[data-kind="relay"]');
  await click(q, R, '.pill[data-kind="sensor"]');
  await click(q, R, '.create');
  await sleep(300); await q.evaluate(settle);
  await click(q, WR, `.outline [data-path="${L}.children.0"]`);
  await q.evaluate(`${WR}.querySelector('.outline [data-path="${L}.children.0"]').focus()`);
  await q.key('Delete', 'Delete', 46);
  await q.evaluate(settle); await sleep(300); await q.evaluate(settle);
  check('(the design is a switch only)', JSON.stringify(lineKinds(await design(q))) === '["toggle:state"]', JSON.stringify(lineKinds(await design(q))));
  const fit = await text(q, PR, '.prev-fit');
  check('the preview names the device it does not fit, which shows its normal tile',
    /does not fit a device, that device shows its normal tile: Baðherbergi H&T\.$/.test(fit ?? '')
    && await q.evaluate(`[...${PCARD}.shadowRoot.querySelectorAll('.tile')].some(t => t.textContent.includes('H&T') && !t.classList.contains('tile--designed'))`), fit);

  section('a save that nobody takes');
  await q.evaluate(`(() => { window.__refuseSet = true; Storage.prototype.setItem = () => { throw new Error('quota'); }; return 1; })()`);
  const n0 = await q.evaluate('window.__configs.length');
  await click(q, R, '.save');
  await q.evaluate(settle);
  check('a refused save says so, as an alert', /^Not saved:/.test(await text(q, R, '.toast-text') ?? '') && await q.evaluate(`${R}.querySelector('.toast').getAttribute('role') === 'alert'`), await text(q, R, '.toast-text'));
  check('…and the design is still unsaved', await q.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`));
  await click(q, R, '.publish');
  await q.evaluate(settle);
  check('…and Publish does not go ahead', (await q.evaluate('window.__configs.length')) === n0);
  check('nothing on this page made a service call', (await actuations(q)).length === 0, JSON.stringify(await actuations(q)));
  check('no uncaught exception on the page', q.errors.length === 0, JSON.stringify(q.errors));
  await q.close();

  section('the editor goes away with unsaved work');
  const g = await newPage('dist');
  await openDesigner(g);
  await click(g, R, '.new-design');
  await setInput(g, R, '#dz-new-name', 'Gleymt');
  await click(g, R, '.pill[data-kind="relay"]');
  await click(g, R, '.create');
  await sleep(300); await g.evaluate(settle);
  await setInput(g, R, '.name-input', 'Gleymt breytt', 'change');
  check('(the design is unsaved)', await g.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`));
  const gc0 = await g.evaluate('window.__configs.length');
  // What Home Assistant does when the edit dialog closes: the editor leaves the page.
  await g.evaluate('(() => { window.__ed.remove(); return 1; })()');
  await sleep(400);
  check('removing the editor closes the designer at once, without a prompt', !(await g.evaluate(`!!${D}`)));
  const kept = await g.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).find(d => d.id === 'gleymt')?.design.name ?? null`);
  check('…the edit was saved to the private copy', kept === 'Gleymt breytt', String(kept));
  check('…and nothing was published or sent to the editor', (await g.evaluate('window.__configs.length')) === gc0
    && !(await g.evaluate(`JSON.stringify(window.__ed._config).includes('gleymt')`)));
  await g.evaluate(`(async () => { const ed = window.__ed; document.body.appendChild(ed); await ed.updateComplete;
    ed._tab = 'design'; ed.requestUpdate(); await ed.updateComplete; await new Promise(r => setTimeout(r, 300)); return 1; })()`);
  const g1 = await openDesigner(g);
  await g.evaluate(settle); await sleep(200);
  check('reopened, My designs has the edit', g1.overlay && (await text(g, R, '.mine .row[data-id="gleymt"] .nm')) === 'Gleymt breytt',
    await text(g, R, '.mine .row[data-id="gleymt"] .nm'));
  check('nothing on this page made a service call', (await actuations(g)).length === 0, JSON.stringify(await actuations(g)));
  check('no uncaught exception on the page', g.errors.length === 0, JSON.stringify(g.errors));
  await g.close();

  section('phone (412 × 915): open which copy, "after <name>" in Use on, a delete the account refuses');
  const row2 = (...children) => ({ type: 'row', children });
  /** A design name long enough to widen a Use on row on a phone if nothing stops it. */
  const LONG_NAME = 'Fyrsta hönnunin fyrir öll ljósin í eldhúsinu og í stofunni';
  const twoCfg = { ...CONFIG, design: ['fyrsta', 'onnur'], designs: {
    fyrsta: { name: LONG_NAME, applies_to: ['relay'], root: row2({ type: 'text', source: 'name' }) },
    onnur: { name: 'Önnur', applies_to: ['relay'], root: row2({ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }) } } };
  const o = await newPage('dist', twoCfg, [412, 915]);
  await o.phone();
  await o.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
    { id: 'onnur', design: ${JSON.stringify({ ...twoCfg.designs.onnur, name: 'Önnur breytt' })}, updated: '${T}', publishedAs: 'onnur' }] }; return 1; })()`);
  await openDesigner(o);
  await o.evaluate(settle); await sleep(200);
  if (LIST_SHOT) { await o.shot(LIST_SHOT); console.log(`(list screenshot saved to ${LIST_SHOT})`); }
  {
    /** Each list row against its list and the screen: its width, and where its buttons are. */
    const listFit = () => o.evaluate(`(() => { const out = { vw: innerWidth, over: document.documentElement.scrollWidth - innerWidth, rows: [], ids: 0, chips: [] };
      for (const ul of ${R}.querySelectorAll('.list')) { const lr = ul.getBoundingClientRect();
        for (const li of ul.querySelectorAll('.row')) { const r = li.getBoundingClientRect();
          const btns = [...li.querySelectorAll('.acts button')].map(b => { const x = b.getBoundingClientRect(); return x.left >= 0 && x.right <= innerWidth + 0.5 && x.width > 0; });
          out.rows.push({ id: li.dataset.id, wide: r.right - lr.right, side: li.scrollWidth - li.clientWidth, btns }); } }
      out.ids = ${R}.querySelectorAll('.list .id').length;
      out.chips = [...${R}.querySelectorAll('.list .chip')].map(c => c.textContent.trim());
      return out; })()`);
    for (const [w, h] of [[412, 915], [360, 780], [320, 640]]) {
      await o.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: DPR, mobile: true });
      await sleep(250); await o.evaluate(settle);
      const lf = await listFit();
      check(`the design list at ${w} px: no row wider than its list, Open and Delete / Unpublish on screen, no raw id`,
        lf.vw === w && lf.over <= 0 && lf.rows.length === 3 && lf.rows.every(r => r.wide <= 0.5 && r.side <= 1 && r.btns.length === 2 && r.btns.every(Boolean)) && lf.ids === 0,
        JSON.stringify(lf));
    }
    check('…and its chips are the short words', JSON.stringify((await listFit()).chips) === '["Unpublished changes","No private copy"]', JSON.stringify((await listFit()).chips));
    await o.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: DPR, mobile: true });
    await sleep(250); await o.evaluate(settle);
  }
  await click(o, R, '.dash .row[data-id="onnur"] .open');
  const ask = await o.evaluate(`(() => { const p = ${R}.querySelector('.prompt'); if (!p) return null;
    return { title: p.querySelector('#dz-prompt-title').textContent.trim(), acts: [...p.querySelectorAll('.acts button')].map(b => b.textContent.trim()),
      fit: [...p.querySelectorAll('.acts button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1; }) }; })()`);
  check('Open on a dashboard design whose private copy differs asks which copy',
    ask?.title === 'Open which “Önnur”?' && JSON.stringify(ask.acts) === '["Open your private copy","Open the dashboard\'s version","Cancel"]', JSON.stringify(ask));
  check('…and every answer fits the phone\'s width, uncut', ask?.fit === true, JSON.stringify(ask));
  await click(o, R, '.prompt .open-mine');
  await sleep(200); await o.evaluate(settle);
  check('"Open your private copy" opens it, nothing unsaved',
    (await o.evaluate(`${R}.querySelector('.name-input')?.value`)) === 'Önnur breytt'
    && !(await o.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`)));
  await click(o, R, '.useon-btn');
  const checkH = await o.evaluate(`[...${R}.querySelectorAll('.useon .check')].map(l => Math.round(l.getBoundingClientRect().height))`);
  check('on the phone every Use on row is at least 40 px tall', checkH.length >= 4 && checkH.every(x => x >= 40), JSON.stringify(checkH));
  const afters =await o.evaluate(`Object.fromEntries([...${R}.querySelectorAll('.useon .check')].map(l => [l.dataset.key, [l.querySelector('input').checked, l.querySelector('.after')?.textContent.trim() ?? null]]))`);
  check('Use on: the card rung, where the long-named design comes first for relays, says "after <its name>" beside its tick',
    JSON.stringify(afters.everywhere) === JSON.stringify([true, `after ${LONG_NAME}`]), JSON.stringify(afters));
  const afterFit = await o.evaluate(`(() => { const p = ${R}.querySelector('.useon'); const l = p.querySelector('.check[data-key="everywhere"]'); const a = l.querySelector('.after');
    const r = (el) => el.getBoundingClientRect();
    return { vw: innerWidth, panelR: r(p).right, panelSide: p.scrollWidth - p.clientWidth, rowR: r(l).right, afterR: r(a).right, cut: a.scrollWidth > a.clientWidth + 1,
      ellipsis: getComputedStyle(a).textOverflow, title: a.title, rung: r(l.querySelector('span')).width }; })()`);
  check('…on the phone that note stays inside the panel and the screen: cut with an ellipsis, the full name in its title',
    afterFit.panelR <= afterFit.vw + 0.5 && afterFit.panelSide <= 0 && afterFit.afterR <= afterFit.panelR + 0.5 && afterFit.cut
    && afterFit.ellipsis === 'ellipsis' && afterFit.title.includes(LONG_NAME) && afterFit.rung >= 40, JSON.stringify(afterFit));
  check('…and a rung with nothing before it says nothing', afters['room:Stofa']?.[1] === null && afters['view:allt']?.[1] === null, JSON.stringify(afters));
  await o.key('Escape', 'Escape', 27);
  await o.evaluate(settle);
  await click(o, R, '.back');
  await click(o, R, '.dash .row[data-id="onnur"] .open');
  await click(o, R, '.prompt .open-dashboard');
  await sleep(200); await o.evaluate(settle);
  check('"Open the dashboard\'s version" opens it, as unsaved changes to the private copy',
    (await o.evaluate(`${R}.querySelector('.name-input')?.value`)) === 'Önnur'
    && await o.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`));
  check('…and has written nothing yet', (await o.evaluate(`window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'onnur').design.name`)) === 'Önnur breytt');
  await click(o, R, '.back');
  await click(o, R, '.prompt .discard');
  check('Discard leaves the private copy as it was', (await o.evaluate(`window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'onnur').design.name`)) === 'Önnur breytt');
  await o.evaluate('(() => { window.__refuseSet = true; return 1; })()');
  await click(o, R, '.mine .row[data-id="onnur"] .delete');
  await click(o, R, '.prompt .confirm');
  await sleep(200); await o.evaluate(settle);
  check('a delete Home Assistant refuses says so, as an alert', (await text(o, R, '.toast-text')) === 'Could not delete it from your account. Try again.'
    && await o.evaluate(`${R}.querySelector('.toast').getAttribute('role') === 'alert'`), await text(o, R, '.toast-text'));
  check('…and keeps the row, and the design', await o.evaluate(`!!${R}.querySelector('.mine .row[data-id="onnur"]')
    && window.__userData.ha_device_dashboard_designs.designs.some(d => d.id === 'onnur')`));
  await o.evaluate('(() => { window.__refuseSet = false; return 1; })()');
  await click(o, R, '.mine .row[data-id="onnur"] .delete');
  await click(o, R, '.prompt .confirm');
  await sleep(200); await o.evaluate(settle);
  check('tried again with Home Assistant answering: deleted, and the row goes', (await text(o, R, '.toast-text')) === 'Deleted from your designs.'
    && !(await o.evaluate(`!!${R}.querySelector('.mine .row[data-id="onnur"]')`)), await text(o, R, '.toast-text'));
  check('nothing on this page made a service call', (await actuations(o)).length === 0, JSON.stringify(await actuations(o)));
  check('no uncaught exception on the page', o.errors.length === 0, JSON.stringify(o.errors));
  await o.close();

  section('the editor goes away while the dashboard\'s version is open over a differing private copy');
  const ov = await newPage('dist', twoCfg);
  await ov.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
    { id: 'onnur', design: ${JSON.stringify({ ...twoCfg.designs.onnur, name: 'Önnur breytt' })}, updated: '${T}', publishedAs: 'onnur' }] }; return 1; })()`);
  const reattach = () => ov.evaluate(`(async () => { const ed = window.__ed; document.body.appendChild(ed); await ed.updateComplete;
    ed._tab = 'design'; ed.requestUpdate(); await ed.updateComplete; await new Promise(r => setTimeout(r, 300)); return 1; })()`);
  const openDashboardVersion = async () => {
    await openDesigner(ov);
    await ov.evaluate(settle); await sleep(200);
    await click(ov, R, '.dash .row[data-id="onnur"] .open');
    await click(ov, R, '.prompt .open-dashboard');
    await sleep(200); await ov.evaluate(settle);
  };
  await openDashboardVersion();
  check('(the dashboard\'s version is open, unsaved)', (await ov.evaluate(`${R}.querySelector('.name-input')?.value`)) === 'Önnur'
    && await ov.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`));
  const ud0 = await ov.evaluate('JSON.stringify(window.__userData)');
  const ls0 = await ov.evaluate('JSON.stringify({ ...localStorage })');
  const vc0 = await ov.evaluate('window.__configs.length');
  await ov.evaluate('(() => { window.__ed.remove(); return 1; })()');
  await sleep(400);
  check('untouched: removing the editor closes the designer', !(await ov.evaluate(`!!${D}`)));
  check('…and saves nothing: the account and this browser are exactly as they were',
    (await ov.evaluate('JSON.stringify(window.__userData)')) === ud0 && (await ov.evaluate('JSON.stringify({ ...localStorage })')) === ls0,
    await ov.evaluate('JSON.stringify(window.__userData)'));
  await reattach();
  await openDashboardVersion();
  await setInput(ov, R, '.name-input', 'Önnur á símanum', 'change');
  await ov.evaluate('(() => { window.__ed.remove(); return 1; })()');
  await sleep(400);
  const ovd = await ov.evaluate('window.__userData.ha_device_dashboard_designs.designs');
  check('edited: the private copy is exactly as it was',
    JSON.stringify(ovd.find(d => d.id === 'onnur')) === JSON.stringify(JSON.parse(ud0).ha_device_dashboard_designs.designs[0]), JSON.stringify(ovd));
  const extra = ovd.filter(d => d.id !== 'onnur');
  check('…and the edits are a new private design, "<name> (unsaved copy)", under a fresh id, not published',
    extra.length === 1 && extra[0].design.name === 'Önnur á símanum (unsaved copy)' && !['onnur', 'fyrsta'].includes(extra[0].id) && !('publishedAs' in extra[0]),
    JSON.stringify(extra));
  check('…and nothing was published or sent to the editor', (await ov.evaluate('window.__configs.length')) === vc0
    && !(await ov.evaluate(`JSON.stringify(window.__ed._config).includes('unsaved copy')`)));
  await reattach();
  await openDashboardVersion();
  await setInput(ov, R, '.name-input', 'Önnur vistuð', 'change');
  await click(ov, R, '.save');
  await sleep(300); await ov.evaluate(settle);
  await setInput(ov, R, '.name-input', 'Önnur eftir vistun', 'change');
  await ov.evaluate('(() => { window.__ed.remove(); return 1; })()');
  await sleep(400);
  check('after a Save, the ordinary rule: a forced close saves to the private copy',
    (await ov.evaluate(`window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'onnur').design.name`)) === 'Önnur eftir vistun');
  check('nothing on this page made a service call', (await actuations(ov)).length === 0, JSON.stringify(await actuations(ov)));
  check('no uncaught exception on the page', ov.errors.length === 0, JSON.stringify(ov.errors));
  await ov.close();

  section('Open on a dashboard design while the account cannot be read');
  const ur = await newPage('dist', twoCfg);
  await ur.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
    { id: 'onnur', design: ${JSON.stringify({ ...twoCfg.designs.onnur, name: 'Önnur breytt' })}, updated: '${T}', publishedAs: 'onnur' }] };
    window.__refuseGet = true; return 1; })()`);
  const urData = await ur.evaluate('JSON.stringify(window.__userData)');
  await openDesigner(ur);
  await ur.evaluate(settle); await sleep(200);
  await click(ur, R, '.dash .row[data-id="onnur"] .open');
  await sleep(300); await ur.evaluate(settle);
  check('the account unreadable, Open opens the dashboard\'s version unsaved and says why',
    (await ur.evaluate(`${R}.querySelector('.name-input')?.value`)) === 'Önnur'
    && await ur.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`)
    && (await text(ur, R, '.toast-text')) === 'Your designs could not be read from your account, so this opens unsaved. Nothing is stored until you save.',
    await text(ur, R, '.toast-text'));
  check('…and writes no copy over the private one the list could not see', (await ur.evaluate('JSON.stringify(window.__userData)')) === urData
    && !(await ur.evaluate(`localStorage.getItem('ha_device_dashboard_designs')`)), await ur.evaluate('JSON.stringify(window.__userData)'));
  await ur.evaluate('(() => { window.__refuseGet = false; window.__ed.remove(); return 1; })()');
  await sleep(400);
  check('…nor does the editor going away with it open untouched', (await ur.evaluate('JSON.stringify(window.__userData)')) === urData);
  check('no uncaught exception on the page', ur.errors.length === 0, JSON.stringify(ur.errors));
  await ur.close();

  section('Discard, then the editor goes away: nothing is saved, then or later');
  {
    const dd = await newPage('dist', twoCfg);
    await dd.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
      { id: 'onnur', design: ${JSON.stringify({ ...twoCfg.designs.onnur, name: 'Önnur breytt' })}, updated: '${T}', publishedAs: 'onnur' }] }; return 1; })()`);
    const stores = () => dd.evaluate(`JSON.stringify([window.__userData, localStorage.getItem('ha_device_dashboard_designs')])`);
    const reattachD = () => dd.evaluate(`(async () => { const ed = window.__ed; if (!ed.isConnected) document.body.appendChild(ed); await ed.updateComplete;
      ed._tab = 'design'; ed.requestUpdate(); await ed.updateComplete; await new Promise(r => setTimeout(r, 300)); return 1; })()`);
    const discardThenRemove = async (label, edit) => {
      await reattachD();
      await openDesigner(dd);
      await dd.evaluate(settle); await sleep(200);
      await edit();
      await setInput(dd, R, '.name-input', `Hent ${label}`, 'change');
      const before = await stores();
      await dd.evaluate(`(() => { window.__dz = ${D}; return 1; })()`);
      await click(dd, R, '.close');
      const asked = (await text(dd, R, '#dz-prompt-title')) === 'Save your changes?';
      await click(dd, R, '.prompt .discard');
      await sleep(300);
      const gone = !(await dd.evaluate(`!!${D}`));
      const dropped = await dd.evaluate('window.__ed._designerEl === undefined');
      // The designer's own guard, without the editor's: close() on the closed element.
      await dd.evaluate('(() => { window.__dz.close(); return 1; })()');
      await sleep(300);
      check(`${label}: close() called on the closed designer itself stores nothing`, (await stores()) === before);
      await dd.evaluate('(() => { window.__ed.remove(); return 1; })()');
      await sleep(400);
      const after = await stores();
      check(`${label}: Discard closes; the editor drops the closed designer; removing the editor afterwards saves nothing`,
        asked && gone && dropped && after === before && !after.includes(`Hent ${label}`), `${asked} ${gone} ${dropped} ${after.slice(0, 400)}`);
    };
    await discardThenRemove('private copy', async () => {
      await click(dd, R, '.mine .row[data-id="onnur"] .open');
      await sleep(200); await dd.evaluate(settle);
    });
    await discardThenRemove('dashboard version over a private copy', async () => {
      await click(dd, R, '.dash .row[data-id="onnur"] .open');
      await click(dd, R, '.prompt .open-dashboard');
      await sleep(200); await dd.evaluate(settle);
    });
    await discardThenRemove('never-saved new design', async () => {
      await click(dd, R, '.new-design');
      await setInput(dd, R, '#dz-new-name', 'Aldrei vistað');
      await click(dd, R, '.pill[data-kind="relay"]');
      await click(dd, R, '.create');
      await sleep(300); await dd.evaluate(settle);
    });
    check('…the private copy is exactly as it was, and no design was added',
      (await dd.evaluate(`JSON.stringify(window.__userData.ha_device_dashboard_designs.designs.map(d => [d.id, d.design.name]))`)) === '[["onnur","Önnur breytt"]]'
      && !(await dd.evaluate(`localStorage.getItem('ha_device_dashboard_designs')`)));
    check('no uncaught exception on the page', dd.errors.length === 0, JSON.stringify(dd.errors));
    await dd.close();
  }

  section('the dialog closed by the browser, not the designer: unsaved work is saved');
  {
    const bc = await newPage('dist');
    await openDesigner(bc);
    await click(bc, R, '.new-design');
    await setInput(bc, R, '#dz-new-name', 'Óvænt');
    await click(bc, R, '.pill[data-kind="relay"]');
    await click(bc, R, '.create');
    await sleep(300); await bc.evaluate(settle);
    await click(bc, R, '.save');
    await sleep(200); await bc.evaluate(settle);
    check('(saved: nothing is unsaved)', !(await bc.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`)));
    // Typed, never committed: a name still being typed counts as unsaved work.
    await setInput(bc, R, '.name-input', 'Óvænt lokað', 'input');
    check('a name typed but not committed makes the design unsaved', await bc.evaluate(`[...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved')`));
    const bc0 = await bc.evaluate('window.__configs.length');
    // First the real route: a user action, then Escape twice with nothing between.
    await bc.clickAt(await centre(bc, `${R}.querySelector('.undo')`));
    await bc.evaluate(`${R}.querySelector('.name-input').focus()`);
    await bc.key('Escape', 'Escape', 27);
    await sleep(150);
    await bc.key('Escape', 'Escape', 27);
    await sleep(400);
    const byKeys = !(await bc.evaluate(`!!${D}`));
    console.log(`  (Escape twice with no input between ${byKeys ? 'closed the dialog: the browser route reproduced' : 'did not close the dialog here; closing it from the page instead, the same close event'})`);
    if (!byKeys) {
      // The first Escape committed the name; type another, uncommitted, just before the close.
      await setInput(bc, R, '.name-input', 'Óvænt lokað aftur', 'input');
      await bc.evaluate(`(() => { const d = ${R}.querySelector('dialog'); d.close(); return 1; })()`);
      await sleep(400);
    }
    check('the dialog closing on its own closes the designer', !(await bc.evaluate(`!!${D}`)));
    const saved = await bc.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).map(d => [d.id, d.design.name, 'publishedAs' in d])`);
    check('…and the unsaved work, the typed name included, is saved as a private design, not published',
      saved.length === 1 && saved[0][1] === (byKeys ? 'Óvænt lokað' : 'Óvænt lokað aftur') && saved[0][2] === false && (await bc.evaluate('window.__configs.length')) === bc0, JSON.stringify(saved));
    check('no uncaught exception on the page', bc.errors.length === 0, JSON.stringify(bc.errors));
    await bc.close();
  }

  section('a private design that only shares its place with a dashboard design is not published');
  {
    const lampiDash = { name: 'Lampi', applies_to: ['relay'], root: { type: 'row', children: [{ type: 'text', source: 'name' }] } };
    const lampiMine = { name: 'Lampi minn', applies_to: ['relay'], root: { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] } };
    const lc = await newPage('dist', { ...CONFIG, designs: { lampi: lampiDash } });
    await lc.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
      { id: 'lampi', design: ${JSON.stringify(lampiMine)}, updated: '${T}' }] }; return 1; })()`);
    await openDesigner(lc);
    await lc.evaluate(settle); await sleep(200);
    check('(the list row says nothing about publishing)', !(await lc.evaluate(`!!${R}.querySelector('.mine .row[data-id="lampi"] .chip')`)));
    await click(lc, R, '.mine .row[data-id="lampi"] .open');
    await sleep(200); await lc.evaluate(settle);
    check('opened, the bar agrees: Private, Publish, no Unpublish or Update, Use on disabled',
      (await text(lc, R, '.state')) === 'Private' && await lc.evaluate(`!!${R}.querySelector('.publish:not(.unpublish)') && !${R}.querySelector('.unpublish') && !${R}.querySelector('.update') && ${R}.querySelector('.useon-btn').getAttribute('aria-disabled') === 'true'`),
      await text(lc, R, '.state'));
    await click(lc, R, '.publish');
    await sleep(200); await lc.evaluate(settle);
    const lp = await lastConfig(lc);
    const keysL = Object.keys(lp?.designs ?? {});
    check('Publish leaves the dashboard\'s own design byte for byte and adds a second one',
      JSON.stringify(lp?.designs?.lampi) === JSON.stringify(lampiDash) && keysL.length === 2 && JSON.stringify(lp.designs[keysL[1]]) === JSON.stringify(lampiMine), JSON.stringify(lp?.designs));
    check('…the bar says it is published, and the toast says the other was kept',
      (await text(lc, R, '.state')) === 'Published · stored when the dashboard is saved' && /“Lampi” is a different design and is kept as it is/.test(await text(lc, R, '.toast-text') ?? ''),
      await text(lc, R, '.toast-text'));
    check('…and the private copy now names where it is published',
      (await lc.evaluate(`window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'lampi')?.publishedAs`)) === keysL[1]);
    const mineAfter = await lc.evaluate(`JSON.stringify(window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'lampi'))`);
    await click(lc, R, '.back');
    check('On this dashboard: the dashboard\'s own "lampi" has no private copy (the private "lampi" is published beside it)',
      await lc.evaluate(`!!${R}.querySelector('.dash .row[data-id="lampi"] .chip')`));
    await click(lc, R, '.dash .row[data-id="lampi"] .open');
    await sleep(300); await lc.evaluate(settle);
    check('Open on it asks nothing and opens the dashboard\'s design as a copy of its own',
      !(await lc.evaluate(`!!${R}.querySelector('.prompt')`)) && (await lc.evaluate(`${R}.querySelector('.name-input')?.value`)) === 'Lampi'
      && (await text(lc, R, 'header .id')) !== 'lampi', await text(lc, R, 'header .id'));
    await setInput(lc, R, '.name-input', 'Lampi mælaborðs', 'change');
    await click(lc, R, '.save');
    await sleep(300); await lc.evaluate(settle);
    const lall = await lc.evaluate(`window.__userData.ha_device_dashboard_designs.designs.map(d => [d.id, d.design.name, d.publishedAs ?? null])`);
    check('…and saving it leaves the private "lampi" byte for byte as it was',
      (await lc.evaluate(`JSON.stringify(window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'lampi'))`)) === mineAfter
      && lall.some(d => d[0] !== 'lampi' && d[1] === 'Lampi mælaborðs' && d[2] === 'lampi'), JSON.stringify(lall));
    check('no uncaught exception on the page', lc.errors.length === 0, JSON.stringify(lc.errors));
    await lc.close();
  }

  section('a Save pressed twice, and a close, while a first save runs: stored once');
  {
    const sf = await newPage('dist');
    const named = (n) => sf.evaluate(`(window.__userData.ha_device_dashboard_designs?.designs ?? []).filter(d => d.design.name === ${JSON.stringify(n)}).map(d => d.id)`);
    const release = () => sf.evaluate('(() => { window.__hold = false; const n = window.__held.length; window.__held.splice(0).forEach(f => f()); return n; })()');
    const newRelay = async (name) => {
      await openDesigner(sf);
      await click(sf, R, '.new-design');
      await setInput(sf, R, '#dz-new-name', name);
      await click(sf, R, '.pill[data-kind="relay"]');
      await click(sf, R, '.create');
      await sleep(300); await sf.evaluate(settle);
    };
    await newRelay('Tvisvar');
    await click(sf, R, '.close');
    await sf.evaluate('(() => { window.__hold = true; return 1; })()');
    await sf.evaluate(`(() => { const b = ${R}.querySelector('.prompt .save'); b.click(); b.click(); return 1; })()`);
    await sleep(300); await sf.evaluate(settle);
    check('while the save runs, the prompt\'s Save, Discard and Cancel are disabled',
      await sf.evaluate(`[...${R}.querySelectorAll('.prompt .acts button')].every(b => b.disabled)`));
    const writes = await release();
    await sleep(400); await sf.evaluate(settle);
    check('the prompt\'s Save pressed twice on a never-saved design: one write, one design stored, then closed',
      writes === 1 && JSON.stringify(await named('Tvisvar')) === '["tvisvar"]' && !(await sf.evaluate(`!!${D}`)), `${writes} ${JSON.stringify(await named('Tvisvar'))}`);
    await newRelay('Lokað á meðan');
    await sf.evaluate('(() => { window.__hold = true; return 1; })()');
    await sf.evaluate(`(() => { ${R}.querySelector('header .save').click(); return 1; })()`);
    await sleep(200);
    await sf.evaluate('(() => { window.__ed.remove(); return 1; })()');
    await sleep(300);
    check('(the editor going away closes the designer while its first save is held)', !(await sf.evaluate(`!!${D}`)));
    await release();
    await sleep(800);
    check('a forced close during a first save: it waits, and stores the design once',
      (await named('Lokað á meðan')).length === 1, JSON.stringify(await named('Lokað á meðan')));
    check('no uncaught exception on the page', sf.errors.length === 0, JSON.stringify(sf.errors));
    await sf.close();
  }

  section('a new design whose name another tab saved meanwhile: saved beside it');
  {
    const tw = await newPage('dist');
    await openDesigner(tw);
    check('New design has focus once the list has loaded', await tw.evaluate(`${R}.activeElement?.classList.contains('new-design') === true && !${R}.querySelector('.new-design').disabled`));
    const other = { name: 'Tvífari', applies_to: ['relay'], root: { type: 'row', children: [{ type: 'text', source: 'name' }] } };
    await tw.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
      { id: 'tvifari', design: ${JSON.stringify(other)}, updated: '${T}' }] }; return 1; })()`);
    await click(tw, R, '.new-design');
    await setInput(tw, R, '#dz-new-name', 'Tvífari');
    await click(tw, R, '.pill[data-kind="relay"]');
    await click(tw, R, '.create');
    await sleep(300); await tw.evaluate(settle);
    check('(the list was made before: the new design is given the same place)', (await text(tw, R, 'header .id')) === 'tvifari');
    await click(tw, R, '.save');
    await sleep(200); await tw.evaluate(settle);
    const tws = await tw.evaluate(`window.__userData.ha_device_dashboard_designs.designs.map(d => [d.id, JSON.stringify(d.design)])`);
    check('Save keeps the other tab\'s design and saves this one under a place of its own',
      tws.length === 2 && tws[0][0] === 'tvifari' && tws[0][1] === JSON.stringify(other) && tws[1][0] === 'tvifari_2' && (await text(tw, R, 'header .id')) === 'tvifari_2', JSON.stringify(tws));
    check('…and says so', (await text(tw, R, '.toast-text')) === 'Saved to your account as a new design. Another design was already saved in its place, and is kept as it was.',
      await text(tw, R, '.toast-text'));
    check('no uncaught exception on the page', tw.errors.length === 0, JSON.stringify(tw.errors));
    await tw.close();
  }

  section('Save of the dashboard\'s version opened while the account could not be read');
  for (const readable of [true, false]) {
    const us = await newPage('dist', twoCfg);
    await us.evaluate(`(() => { window.__userData.ha_device_dashboard_designs = { version: 1, designs: [
      { id: 'onnur', design: ${JSON.stringify({ ...twoCfg.designs.onnur, name: 'Önnur breytt' })}, updated: '${T}', publishedAs: 'onnur' }] };
      window.__refuseGet = true; return 1; })()`);
    const mine0 = await us.evaluate(`JSON.stringify(window.__userData.ha_device_dashboard_designs.designs[0])`);
    await openDesigner(us);
    await us.evaluate(settle); await sleep(200);
    await click(us, R, '.dash .row[data-id="onnur"] .open');
    await sleep(300); await us.evaluate(settle);
    if (readable) await us.evaluate('(() => { window.__refuseGet = false; return 1; })()');
    await setInput(us, R, '.name-input', 'Önnur ný', 'change');
    await click(us, R, '.save');
    await sleep(300); await us.evaluate(settle);
    const toast = await text(us, R, '.toast-text');
    const where = await us.evaluate(`[...(window.__userData.ha_device_dashboard_designs?.designs ?? []), ...(JSON.parse(localStorage.getItem('ha_device_dashboard_designs') ?? '{"designs":[]}').designs)]
      .map(d => [d.id, d.design.name, d.publishedAs ?? null])`);
    const fresh = where.filter(d => d[0] !== 'onnur');
    check(`${readable ? 'readable again, a differing private copy there' : 'still unread'}: the private copy is untouched`,
      (await us.evaluate(`JSON.stringify(window.__userData.ha_device_dashboard_designs.designs.find(d => d.id === 'onnur'))`)) === mine0, JSON.stringify(where));
    check(`…the edit is saved as a new design that keeps its published place${readable ? '' : ', its place given the random suffix'}`,
      fresh.length === 1 && fresh[0][1] === 'Önnur ný' && fresh[0][2] === 'onnur' && (readable ? fresh[0][0] === 'onnur_ny' : /^onnur_ny_[a-z0-9]{4}$/.test(fresh[0][0])), JSON.stringify(where));
    check('…and the toast says so', readable
      ? toast === 'Saved to your account as a new design. Your private copy, which is different, is kept as it was.'
      : toast === "Saved in this browser only as a new design. Other phones and computers won't see it. Your designs could not be read from your account, so a private copy kept there is not replaced.", toast);
    check('no uncaught exception on the page', us.errors.length === 0, JSON.stringify(us.errors));
    await us.close();
  }

  section('a delete this browser cannot complete');
  const bw = await newPage('dist');
  await bw.evaluate(`(() => { localStorage.setItem('ha_device_dashboard_designs', JSON.stringify({ version: 1, designs: [
    { id: 'vafri', design: { name: 'Í vafra', applies_to: ['relay'], root: { type: 'row', children: [{ type: 'text', source: 'name' }] } }, updated: '${T}' }] }));
    Storage.prototype.setItem = () => { throw new Error('quota'); }; return 1; })()`);
  await openDesigner(bw);
  await bw.evaluate(settle); await sleep(200);
  await click(bw, R, '.mine .row[data-id="vafri"] .delete');
  await click(bw, R, '.prompt .confirm');
  await sleep(200); await bw.evaluate(settle);
  check('a design only this browser holds, which it cannot let go: "Could not delete it. Try again."',
    (await text(bw, R, '.toast-text')) === 'Could not delete it. Try again.', await text(bw, R, '.toast-text'));
  check('…and the row stays', await bw.evaluate(`!!${R}.querySelector('.mine .row[data-id="vafri"]')`));
  check('no uncaught exception on the page', bw.errors.length === 0, JSON.stringify(bw.errors));
  await bw.close();

  section('notices on a design for a device with native controls (fan)');
  const fanCfg = { ...CONFIG, designs: { vifta: { name: 'Vifta', applies_to: ['plug'], root: { type: 'row', children: [{ type: 'text', source: 'name' }] } } } };
  const f = await newPage('dist', fanCfg, [1280, 800], true);
  await openDesigner(f);
  await click(f, R, '.dash .row[data-id="vifta"] .open');
  await sleep(300); await f.evaluate(settle); await sleep(300); await f.evaluate(settle);
  check('(both designer cards show the fan device)',
    await f.evaluate(`${BCARD}?._config.devices.join() === 'fan' && ${PCARD}?._config.devices.join() === 'fan'`),
    await f.evaluate(`JSON.stringify([${BCARD}?._config.devices, ${PCARD}?._config.devices])`));
  const fanControl = await controlNotices(f, PCARD);
  check('control: the same card without the designer\'s fields shows both the discovery and the delegate notice',
    fanControl.includes('discovery') && fanControl.includes('delegate'), JSON.stringify(fanControl));
  check('the workbench tile shows neither notice', (await noticesOf(f, BCARD)).length === 0, JSON.stringify(await noticesOf(f, BCARD)));
  check('the preview shows neither notice', (await noticesOf(f, PCARD)).length === 0, JSON.stringify(await noticesOf(f, PCARD)));
  check('nothing on this page made a service call', (await actuations(f)).length === 0, JSON.stringify(await actuations(f)));
  check('no uncaught exception on the page', f.errors.length === 0, JSON.stringify(f.errors));
  await f.close();

  section('phone (412 × 915), touch: a Simple relay design, then Row, Power value, Energy value');
  const t = await newPage('dist', CONFIG, [412, 915]);
  await t.phone();
  await openDesigner(t);
  await click(t, R, '.new-design');
  await setInput(t, R, '#dz-new-name', 'Rofi');
  await click(t, R, '.pill[data-kind="relay"]');
  await click(t, R, '.create');
  await sleep(300); await t.evaluate(settle);
  const tapPart = async (id) => { await t.touch.tap(await centre(t, `${WR}.querySelector('[data-part="${id}"]')`)); await t.evaluate(settle); };
  check('(the palette offers Row, Power value and Energy value)',
    await t.evaluate(`['row', 'value-power', 'value-energy'].every(id => !!${WR}.querySelector('[data-part="' + id + '"]'))`));
  await tapPart('row');
  await tapPart('value-power');
  await tapPart('value-energy');
  await sleep(200); await t.evaluate(settle);
  const td = await design(t);
  const line2 = td.root.children[1];
  check('the Row is a second child of the tile (a column), under the first line, not inside it',
    td.root.type === 'column' && td.root.children.length === 2 && td.root.children[0].type === 'row' && line2?.type === 'row'
    && JSON.stringify(lineKinds(td)) === '["text:name","toggle:state"]', JSON.stringify(td.root));
  check('…it holds the two values and no placeholder spacer',
    JSON.stringify(kinds({ root: line2 ?? { children: [] } })) === '["value:power","value:energy"]', JSON.stringify(line2));
  const tr0 = (await rectsOf(t, 'root.children.0'))[0];
  const tr1 = (await rectsOf(t, 'root.children.1'))[0];
  check('…and is drawn under the first line: its top is at or below that line\'s bottom',
    !!tr0 && !!tr1 && tr1.y >= tr0.y + tr0.h - 0.5, JSON.stringify({ tr0, tr1 }));
  const tv0 = (await rectsOf(t, 'root.children.1.children.0'))[0];
  const tv1 = (await rectsOf(t, 'root.children.1.children.1'))[0];
  check('the two values do not touch (at least 4 px between them)', !!tv0 && !!tv1 && tv1.x - (tv0.x + tv0.w) >= 4, JSON.stringify({ tv0, tv1 }));
  if (PHONE_SHOT) {
    await t.evaluate(settle);
    await t.shot(PHONE_SHOT);
    console.log(`(phone screenshot saved to ${PHONE_SHOT})`);
  }
  await chooseTab(t, 'preview');   // the preview is a tab on the phone: measure it shown
  const reach = await t.evaluate(`(() => { const r = (el) => el.getBoundingClientRect(); const dlg = ${R}.querySelector('dialog');
    const sc = [dlg, ...dlg.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
    const set = ${WB}.shadowRoot.querySelector('hdd-dz-settings'); const prev = ${PV};
    return { vw: innerWidth, vh: innerHeight, scroller: !!sc, wide: Math.max(r(${WB}).right, r(prev).right) - innerWidth,
      settingsBottom: r(set).bottom, previewBottom: r(prev).bottom, previewShown: prev.getClientRects().length > 0, scrollMax: sc ? sc.scrollHeight - sc.clientHeight : 0 }; })()`);
  check('on the phone nothing is wider than the screen, and what is below the fold can be scrolled to',
    reach.previewShown && reach.wide <= 0.5 && (reach.previewBottom <= reach.vh || (reach.scroller && reach.scrollMax > 0)), JSON.stringify(reach));

  section('phone, touch: a part dragged just under the first line lands in a fresh Row');
  await chooseTab(t, 'outline');
  await t.touch.tap(await centre(t, `${WR}.querySelector('.outline [data-path="root"]')`));
  await t.evaluate(settle);
  await chooseTab(t, 'parts');
  await tapPart('row');
  await sleep(200); await t.evaluate(settle);
  check('(a second, empty Row under the others)', JSON.stringify(kinds(await design(t))) === '["row","row","row"]'
    && JSON.stringify((await design(t)).root.children[2].children) === '[{"type":"spacer"}]', JSON.stringify((await design(t)).root));
  const fresh = (await rectsOf(t, 'root.children.2'))[0];
  check('(the card draws that Row with no height — nothing to aim at without the workbench\'s help)', !!fresh && fresh.h < 1, JSON.stringify(fresh));
  await t.touch.drag(await centre(t, `${WR}.querySelector('[data-part="room"]')`), { x: fresh.x + fresh.w / 2, y: fresh.y + 4 }, 14, { hold: 500 });
  await t.evaluate(settle);
  const td2 = await design(t);
  check('a touch drag onto it puts the part in it, replacing its placeholder',
    JSON.stringify(td2.root.children[2]?.children) === '[{"type":"text","source":"area"}]', JSON.stringify(td2.root));
  const saidAdd = await t.evaluate(`(() => { const p = ${WR}.querySelector('.refusal'); return { text: p.textContent.trim(), role: p.getAttribute('role'), live: p.getAttribute('aria-live') }; })()`);
  check('…and "Room added to Row" is said in the polite status under the tile',
    saidAdd.text === 'Room added to Row' && saidAdd.role === 'status' && saidAdd.live === 'polite', JSON.stringify(saidAdd));
  const prd = (await rectsOf(t, 'root.children.1'))[0];
  const fr2 = (await rectsOf(t, 'root.children.2'))[0];
  check('…drawn under the Row before it', !!prd && !!fr2 && fr2.y >= prd.y + prd.h - 0.5, JSON.stringify({ prd, fr2 }));

  section('phone, touch: the selected outline row\'s four move buttons and Remove');
  const rowHeights = () => t.evaluate(`[...${WR}.querySelectorAll('.outline > li')].filter(li => !li.querySelector('[aria-current="true"]')).map(li => li.getBoundingClientRect().height)`);
  await chooseTab(t, 'outline');
  const h0 = await rowHeights();
  const targets = await t.evaluate(`(() => { const h = (els) => [...els].map(e => Math.round(e.getBoundingClientRect().height));
    return { rows: h(${WR}.querySelectorAll('.outline .node')), crumbs: h(${WR}.querySelectorAll('.crumb')) }; })()`);
  check('on the phone every outline row and breadcrumb button is at least 40 px tall',
    targets.rows.length > 2 && targets.rows.every(x => x >= 40) && targets.crumbs.length >= 1 && targets.crumbs.every(x => x >= 40), JSON.stringify(targets));
  const tapRow = async (path) => { await t.touch.tap(await centre(t, `${WR}.querySelector('.outline [data-path="${path}"]')`)); await t.evaluate(settle); };
  const moves = () => t.evaluate(`[...${WR}.querySelectorAll('.outline .moves .move')].map(b => { const r = b.getBoundingClientRect();
    return { dir: b.dataset.dir, name: b.getAttribute('aria-label'), disabled: b.getAttribute('aria-disabled') === 'true', native: b.disabled, type: b.type, w: r.width, h: r.height }; })`);
  const tapMove = async (dir) => { await t.touch.tap(await centre(t, `${WR}.querySelector('.outline .moves [data-dir="${dir}"]')`)); await t.evaluate(settle); };
  const tw = () => t.evaluate(`(() => { const set = ${WR}.querySelector('hdd-dz-settings');
    return { current: ${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path ?? null,
      label: ${WR}.querySelector('.outline [aria-current="true"]')?.textContent.trim() ?? null,
      crumb: [...${WR}.querySelectorAll('.crumb')].at(-1)?.textContent.trim() ?? null, setPath: set.path,
      role: set.shadowRoot.querySelector('#dz-set-role')?.value ?? null, source: set.shadowRoot.querySelector('#dz-set-source')?.value ?? null }; })()`);
  const undoSteps = () => t.evaluate(`(() => { const h = ${D}._history; let n = 0; while (h.canUndo()) { h.undo(); n++; } while (h.canRedo()) h.redo(); return n; })()`);
  await tapRow('root.children.2.children.0');
  const m0 = await moves();
  check('a tapped outline row shows four move buttons and Remove, named for the part and where it goes, each at least 40 × 40 px',
    m0.length === 5 && JSON.stringify(m0.map(b => b.name)) === '["Move Room up","Move Room down","Move Room out of Row","Move Room in","Remove Room"]'
    && m0.every(b => b.w >= 40 && b.h >= 40 && b.type === 'button'), JSON.stringify(m0));
  check('…marked unavailable where the move is refused, still focusable: alone in its Row, only Out (and Remove) can act',
    JSON.stringify(m0.map(b => b.disabled)) === '[true,true,false,true,false]' && m0.every(b => !b.native), JSON.stringify(m0));
  check('…and the other rows are no taller than before', JSON.stringify(await rowHeights()) === JSON.stringify(h0), JSON.stringify({ h0, now: await rowHeights() }));
  const why0 = await t.evaluate(`(() => { const b = ${WR}.querySelector('.outline .moves [data-dir="up"]'); const id = b.getAttribute('aria-describedby');
    return { id, reason: id ? ${WR}.getElementById(id)?.textContent.trim() ?? null : null, native: b.disabled }; })()`);
  check('…an unavailable button names its reason as its description', !!why0.reason && why0.native === false, JSON.stringify(why0));
  const dUp0 = JSON.stringify(await design(t));
  await tapMove('up');
  check('…and a tap on it says that reason under the tile and changes nothing',
    (await text(t, WR, '.refusal')) === why0.reason && JSON.stringify(await design(t)) === dUp0, JSON.stringify([await text(t, WR, '.refusal'), why0]));
  const u0 = await undoSteps();
  await tapMove('out');
  const dOut = await design(t);
  const wOut2 = await tw();
  check('Out: the Room leaves its Row, and the emptied Row goes in the same edit',
    JSON.stringify(kinds(dOut)) === '["row","row","text:area"]', JSON.stringify(dOut.root));
  check('…the outline, breadcrumb and settings show the Room at its new place, not what now sits at the old one',
    wOut2.current === 'root.children.2' && wOut2.label === 'Room' && wOut2.crumb === 'Room' && wOut2.setPath === 'root.children.2' && wOut2.source === 'area', JSON.stringify(wOut2));
  check('…one undo step', (await undoSteps()) === u0 + 1);
  await tapRow('root.children.0.children.0');
  await tapMove('down');
  check('Down: the name moves one place later in its line', JSON.stringify(lineKinds(await design(t))) === '["toggle:state","text:name"]', JSON.stringify(lineKinds(await design(t))));
  await tapMove('up');
  check('Up: and back', JSON.stringify(lineKinds(await design(t))) === '["text:name","toggle:state"]', JSON.stringify(lineKinds(await design(t))));
  await tapRow('root.children.2');
  await tapMove('in');
  const dIn2 = await design(t);
  check('In: the Room goes into the Row before it, at its end', JSON.stringify(kinds({ root: dIn2.root.children[1] })) === '["value:power","value:energy","text:area"]'
    && dIn2.root.children.length === 2, JSON.stringify(dIn2.root));
  check('…and stays selected there', (await tw()).current === 'root.children.1.children.2', JSON.stringify(await tw()));
  await tapMove('out');
  check('Out again: back to the top level, after that Row', JSON.stringify(kinds(await design(t))) === '["row","row","text:area"]'
    && (await tw()).current === 'root.children.2', JSON.stringify((await design(t)).root));
  check('…five taps, five undo steps', (await undoSteps()) === u0 + 5);
  check('…and the last move was said in the status under the tile', (await text(t, WR, '.refusal')) === 'Moved out of Row', await text(t, WR, '.refusal'));
  await tapMove('remove');
  const rm = await t.evaluate(`({ focus: ${WR}.activeElement?.dataset.path ?? null, current: ${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path ?? null, inside: ${FOCUS_IN} })`);
  check('Remove, by touch: the Room goes, one undo step', JSON.stringify(kinds(await design(t))) === '["row","row"]' && (await undoSteps()) === u0 + 6, JSON.stringify((await design(t)).root));
  check('…focus on its parent\'s outline row (the tile), which is selected', rm.focus === 'root' && rm.current === 'root' && rm.inside, JSON.stringify(rm));
  check('…and "Room removed" is said', (await text(t, WR, '.refusal')) === 'Room removed', await text(t, WR, '.refusal'));
  await tapRow('root.children.0.children.0');
  await chooseTab(t, 'settings');
  const rmBtn = await centre(t, `${SET}.querySelector('.remove-part')`);
  check('Settings for the name end with Remove part', !!rmBtn && (await text(t, SET, '.remove-part')) === 'Remove part', JSON.stringify(rmBtn));
  await t.touch.tap(rmBtn);
  await t.evaluate(settle);
  const rs = await t.evaluate(`({ tab: [...${WR}.querySelectorAll('[role="tab"][aria-selected="true"]')].map(b => b.dataset.tab),
    focus: ${WR}.activeElement?.dataset.path ?? null, inside: ${FOCUS_IN} })`);
  check('Remove part: the name goes, the Outline tab shows and focus is on its Row\'s outline row',
    JSON.stringify(lineKinds(await design(t))) === '["toggle:state"]' && JSON.stringify(rs.tab) === '["outline"]' && rs.focus === 'root.children.0' && rs.inside,
    JSON.stringify({ rs, line: lineKinds(await design(t)) }));
  check('…said as "Name removed"', (await text(t, WR, '.refusal')) === 'Name removed', await text(t, WR, '.refusal'));
  check('no service call on the phone', (await actuations(t)).length === 0, JSON.stringify(await actuations(t)));
  check('no uncaught exception on the phone', t.errors.length === 0, JSON.stringify(t.errors));
  await t.close();

  {
  section('phone layout (412 × 915, touch): one top bar of two lines, the tile on top, tabs under it');
  const ph = await newPage('dist', CONFIG, [412, 915]);
  await ph.phone();
  await openDesigner(ph);
  await click(ph, R, '.new-design');
  await setInput(ph, R, '#dz-new-name', 'Ganglýsing í forstofu');
  await click(ph, R, '.pill[data-kind="relay"]');
  await click(ph, R, '.create');
  await sleep(300); await ph.evaluate(settle);
  const bar = await ph.evaluate(`(() => { const h = ${R}.querySelector('header'); const r = (el) => el.getBoundingClientRect();
    const items = [...h.querySelectorAll('button, input, .chip, .id')].filter(e => e.getClientRects().length && !e.closest('.useon'));
    const tops = items.map(e => r(e).top).sort((a, b) => a - b);
    const lines = tops.filter((y, i) => i === 0 || y - tops[i - 1] > 12);
    const line = (sel) => { const e = h.querySelector(sel); return e ? Math.round(r(e).top) : null; };
    const more = h.querySelector('.more');
    return { lines: lines.length, height: r(h).height, back: line('.back'), name: line('.name-input'), save: line('.save'), close: line('.close'),
      undo: line('.undo'), publish: line('.publish'), moreScrolls: more ? getComputedStyle(more).overflowX : null,
      moreRight: more ? r(more).right : null, nameRight: r(h.querySelector('.name-input')).right, saveLeft: r(h.querySelector('.save')).left, vw: innerWidth }; })()`);
  check('the top bar is at most two lines: back, name and Save on the first',
    bar.lines <= 2 && Math.abs(bar.back - bar.name) <= 4 && bar.save !== null && Math.abs(bar.save - bar.name) <= 4 && bar.nameRight <= bar.saveLeft, JSON.stringify(bar));
  check('…id, Undo, Publish and Close on the second, which scrolls sideways and is no wider than the screen',
    bar.close > bar.save + 10 && Math.abs(bar.undo - bar.close) <= 4 && Math.abs(bar.publish - bar.close) <= 4 && bar.moreScrolls === 'auto' && bar.moreRight <= bar.vw + 0.5, JSON.stringify(bar));
  const moreLine = async () => ph.evaluate(`(() => { const m = ${R}.querySelector('header .more'); const first = [...m.querySelectorAll('button, input, .chip')].find(e => e.getClientRects().length);
    const p = m.querySelector('.publish').getBoundingClientRect();
    return { first: first?.className ?? null, pubL: p.left, pubR: p.right, vw: innerWidth, cls: [...m.classList].filter(c => c.startsWith('fade')),
      cut: m.scrollWidth - m.clientWidth, at: m.scrollLeft }; })()`);
  const ml = await moreLine();
  check('…Publish first on that line, within the screen at 412 px', /\bpublish\b/.test(ml.first ?? '') && ml.pubL >= 0 && ml.pubR <= ml.vw + 0.5, JSON.stringify(ml));
  check('…and the line shows it scrolls: a fade at the edge it is cut at', ml.cut > 0 && JSON.stringify(ml.cls) === '["fade-end"]', JSON.stringify(ml));
  await ph.evaluate(`(() => { const m = ${R}.querySelector('header .more'); m.scrollLeft = m.scrollWidth; m.dispatchEvent(new Event('scroll')); return 1; })()`);
  await ph.evaluate(settle);
  const ml2 = await moreLine();
  check('…scrolled to its end, the fade moves to the start', ml2.at > 0 && JSON.stringify(ml2.cls) === '["fade-start"]', JSON.stringify(ml2));
  await ph.evaluate(`(() => { const m = ${R}.querySelector('header .more'); m.scrollLeft = 0; m.dispatchEvent(new Event('scroll')); return 1; })()`);
  await ph.evaluate(settle);
  const tabs = await ph.evaluate(`[...${WR}.querySelectorAll('[role="tablist"] [role="tab"]')].map(b => [b.dataset.tab, b.textContent.trim(), b.getAttribute('aria-selected'), b.tabIndex])`);
  check('a tab strip: Parts · Outline · Settings · Preview, Parts selected, one tab stop',
    JSON.stringify(tabs) === '[["parts","Parts","true",0],["outline","Outline","false",-1],["settings","Settings","false",-1],["preview","Preview","false",-1]]', JSON.stringify(tabs));
  const order = await ph.evaluate(`(() => { const r = (el) => el.getBoundingClientRect(); const w = ${WR};
    return { picker: r(w.querySelector('#dz-device')).top, tile: r(w.querySelector('.tile-wrap')).top, tabs: r(w.querySelector('[role="tablist"]')).top,
      parts: r(w.querySelector('.palette')).top, stageSticky: getComputedStyle(w.querySelector('.stage')).position }; })()`);
  check('order: the device picker and the tile first (sticky), then the tabs, then the panel',
    order.picker < order.tile && order.tile < order.tabs && order.tabs < order.parts && order.stageSticky === 'sticky', JSON.stringify(order));
  const cols = await ph.evaluate(`[...${WR}.querySelectorAll('.part')].slice(0, 2).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; })`);
  check('Parts: two columns of buttons (the first two side by side)', cols.length === 2 && cols[0][1] === cols[1][1] && cols[1][0] > cols[0][0] + cols[0][2] - 1, JSON.stringify(cols));
  check('(the page is a phone\'s own width: 412 × 915)', await ph.evaluate(`innerWidth === 412 && innerHeight === 915`), await ph.evaluate(`[innerWidth, innerHeight].join()`));
  check('the dialog is 100dvh tall', await ph.evaluate(`Math.round(${R}.querySelector('dialog').getBoundingClientRect().height) === innerHeight`));

  for (const id of ['outline', 'settings', 'preview', 'parts']) {
    await chooseTab(ph, id);
    const pn = await ph.evaluate(PANELS);
    const want = { parts: id === 'parts', outline: id === 'outline', settings: id === 'settings', preview: id === 'preview', selected: [id] };
    check(`the ${id} tab shows its panel and hides the others`, JSON.stringify(pn) === JSON.stringify(want), JSON.stringify(pn));
    if (id !== 'preview') {
      const named = await ph.evaluate(`(() => { const t = ${WR}.querySelector('[role="tab"][data-tab="${id}"]'); const p = ${WR}.getElementById(t.getAttribute('aria-controls'));
        return { role: p?.getAttribute('role') ?? null, by: p?.getAttribute('aria-labelledby') ?? null, by2: p?.getAttribute('aria-labelledby') === t.id || (${JSON.stringify(id)} === 'parts' && !!p?.getAttribute('aria-labelledby')) }; })()`);
      check(`…its panel is a named tabpanel`, named.role === 'tabpanel' && named.by2, JSON.stringify(named));
    }
    const wide = await ph.evaluate(`(() => { const sc = ${SCROLLER} ?? ${R}.querySelector('.workbench'); const all = [${WB}, ${PV}, ...${WR}.querySelectorAll('*')].filter(e => e.getClientRects().length);
      return { right: Math.max(...all.map(e => e.getBoundingClientRect().right)), vw: innerWidth, sideways: sc.scrollWidth - sc.clientWidth }; })()`);
    check(`…and on ${id} nothing is wider than the screen`, wide.right <= wide.vw + 0.5 && wide.sideways <= 0, JSON.stringify(wide));
  }

  section('phone layout (412 × 640, so Parts scroll): the sticky tile, a touch drag from Parts with the page scrolled, a tap that selects');
  await ph.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 640, deviceScaleFactor: DPR, mobile: true });
  await sleep(300); await ph.evaluate(settle);
  const before = await design(ph);
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; sc.scrollTop = sc.scrollHeight; return 1; })()`);
  await ph.evaluate(settle);
  const stuck = await ph.evaluate(`(() => { const sc = ${SCROLLER}; const t = ${WR}.querySelector('.tile-wrap').getBoundingClientRect();
    return { scrolled: sc.scrollTop, top: t.top, bottom: t.bottom, vh: innerHeight, scTop: sc.getBoundingClientRect().top }; })()`);
  check('with Parts scrolled to the end, the tile is still in view at the top', stuck.scrolled > 0 && stuck.top >= stuck.scTop - 0.5 && stuck.top < stuck.vh, JSON.stringify(stuck));
  const reach = await ph.evaluate(`(async () => { const b = ${WR}.querySelector('.part'); b.focus(); await new Promise(r => setTimeout(r, 200));
    const st = ${WR}.querySelector('.stage').getBoundingClientRect(); const r = b.getBoundingClientRect(); b.blur();
    return { top: r.top, stageBottom: st.bottom, scrolled: ${SCROLLER}?.scrollTop ?? null }; })()`);
  check('focusing the first part from there scrolls it into view below the sticky tile, not under it',
    reach.top >= reach.stageBottom - 0.5, JSON.stringify(reach));
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; sc.scrollTop = sc.scrollHeight; return 1; })()`);
  await ph.evaluate(settle);
  const last = await ph.evaluate(`[...${WR}.querySelectorAll('.part')].at(-1).dataset.part`);
  const from = await ph.evaluate(`(() => { const r = [...${WR}.querySelectorAll('.part')].at(-1).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const hint = await ph.evaluate(`${WR}.querySelector('.palette .parts-hint')?.textContent.trim() ?? null`);
  check('Parts says how: "Tap a part to add it, or hold and drag it onto the tile."', hint === 'Tap a part to add it, or hold and drag it onto the tile.', String(hint));
  // The bottom of the tile, under the first line: a part dropped there goes last on the tile.
  const tileBox = await ph.evaluate(`(() => { const r = ${WR}.querySelector('.tile-wrap').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom - 6 }; })()`);
  const quick = JSON.stringify(await design(ph));
  await ph.touch.drag(from, tileBox);
  await ph.evaluate(settle);
  check(`a quick touch drag of "${last}" (no hold) from Parts onto the tile adds nothing`, JSON.stringify(await design(ph)) === quick,
    JSON.stringify((await design(ph)).root));
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; sc.scrollTop = sc.scrollHeight; return 1; })()`);
  await ph.evaluate(settle);
  const from2 = await ph.evaluate(`(() => { const r = [...${WR}.querySelectorAll('.part')].at(-1).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const line1 = (await rectsOf(ph, 'root.children.0'))[0];
  const tileBox2 = await ph.evaluate(`(() => { const r = ${WR}.querySelector('.tile-wrap').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom - 6 }; })()`);
  let heldAt = {}, markAt = {};
  await ph.touch.drag(from2, tileBox2, 14, { hold: 500,
    beforeMove: async () => { heldAt = await ph.evaluate(`(() => { const b = [...${WR}.querySelectorAll('.part')].at(-1); return { held: b.classList.contains('held'), scrolled: ${SCROLLER}.scrollTop }; })()`); },
    beforeRelease: async () => { await ph.evaluate(settle); markAt = await ph.evaluate(`(() => { const m = ${WR}.querySelector('.marker'); const g = ${WR}.querySelector('.ghost');
      const r = m?.getBoundingClientRect(); return { marker: !!m, y: r ? r.y : null, w: r ? r.width : 0, h: r ? r.height : 0, ghost: g?.textContent.trim() ?? null, scrolled: ${SCROLLER}.scrollTop }; })()`); } });
  await ph.evaluate(settle);
  const after = await design(ph);
  check('a finger held on a part shows it is held before it moves', heldAt.held === true, JSON.stringify(heldAt));
  check(`…then dragged up onto the sticky tile, the page does not scroll, and the marker stands under the first line`,
    markAt.marker && markAt.scrolled === heldAt.scrolled && markAt.w > markAt.h && markAt.y >= line1.y + line1.h - 4 && !!markAt.ghost, JSON.stringify({ markAt, heldAt, line1 }));
  check(`…and "${last}" is inserted there: after the first line, last on the tile, the rest unchanged`,
    after.root.children.length === before.root.children.length + 1
    && JSON.stringify(after.root.children.slice(0, -1)) === JSON.stringify(before.root.children), JSON.stringify({ before: before.root, after: after.root }));
  check('…and the user stays on Parts', JSON.stringify((await ph.evaluate(PANELS)).selected) === '["parts"]');
  // A swipe that starts on a part scrolls the list and adds nothing.
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; sc.scrollTop = 0; return 1; })()`);
  await ph.evaluate(settle);
  const sw0 = await ph.evaluate(`(() => { const sc = ${SCROLLER}; const st = ${WR}.querySelector('.stage').getBoundingClientRect();
    const b = [...${WR}.querySelectorAll('.part')].find(e => { const r = e.getBoundingClientRect(); return r.top > st.bottom + 40 && r.bottom < innerHeight - 20; });
    const r = b?.getBoundingClientRect(); return { scroller: !!sc, room: sc ? sc.scrollHeight - sc.clientHeight : 0, top: sc ? sc.scrollTop : null,
      at: r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null, part: b?.dataset.part ?? null }; })()`);
  check('(at 412 × 640 the Parts list overflows: there is a scroller with room to scroll, and a part well below the tile to start on)',
    sw0.scroller && sw0.room > 60 && !!sw0.at, JSON.stringify(sw0));
  const swiped = JSON.stringify(await design(ph));
  if (sw0.at) await ph.touch.drag(sw0.at, { x: sw0.at.x, y: sw0.at.y - 160 }, 10);
  await ph.evaluate(settle);
  const sw1 = await ph.evaluate(`${SCROLLER}.scrollTop`);
  check(`a touch swipe up that starts on "${sw0.part}" scrolls Parts and adds nothing`, sw1 > sw0.top + 20 && JSON.stringify(await design(ph)) === swiped,
    JSON.stringify({ before: sw0.top, after: sw1, changed: JSON.stringify(await design(ph)) !== swiped }));
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; sc.scrollTop = 0; return 1; })()`);
  await ph.evaluate(settle);
  const n0 = JSON.stringify(await design(ph)).length;
  await ph.touch.tap(await centre(ph, `${WR}.querySelector('[data-part="room"]')`));
  await ph.evaluate(settle);
  check('a tap on a part in Parts adds it and keeps the user on Parts',
    JSON.stringify(await design(ph)).length > n0 && JSON.stringify((await ph.evaluate(PANELS)).selected) === '["parts"]');
  // A finger that slides sideways past the 8 px allowance is not a tap, even
  // where the list cannot scroll that way and the browser still sends a click.
  {
    const at = await centre(ph, `${WR}.querySelector('[data-part="room"]')`);
    const was = JSON.stringify(await design(ph));
    await ph.touch.drag(at, { x: at.x + 12, y: at.y }, 3);
    await ph.evaluate(settle);
    check('a finger that slides 12 px sideways on a part in Parts and lifts adds nothing', JSON.stringify(await design(ph)) === was,
      JSON.stringify((await design(ph)).root));
  }
  // A hold whose timer runs late (a busy page) is still a hold: the drag that
  // follows adds the part instead of being taken for a scroll.
  {
    const at = await centre(ph, `${WR}.querySelector('[data-part="name"]')`);
    const tileAt = await ph.evaluate(`(() => { const r = ${WR}.querySelector('.tile-wrap').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom - 6 }; })()`);
    const was = await design(ph);
    let early = null;
    // Every 350 ms timer (the hold's) fires a minute late while this runs.
    await ph.evaluate(`(() => { window.__dzSetTimeout = window.setTimeout;
      window.setTimeout = (f, ms, ...a) => window.__dzSetTimeout(f, ms === 350 ? 60000 : ms, ...a); return 1; })()`);
    try {
      await ph.touch.drag(at, tileAt, 14, { hold: 500,
        beforeMove: async () => { early = await ph.evaluate(`${WR}.querySelector('[data-part="name"]').classList.contains('held')`); } });
    } finally {
      await ph.evaluate(`(() => { window.setTimeout = window.__dzSetTimeout; delete window.__dzSetTimeout; return 1; })()`);
    }
    await ph.evaluate(settle);
    const now = await design(ph);
    check('(the hold timer had not fired when the finger began to move)', early === false, String(early));
    check('a finger held 500 ms whose hold timer has not fired, then dragged onto the tile, adds the part there',
      now.root.children.length === was.root.children.length + 1 && JSON.stringify(now.root.children.at(-1)) === JSON.stringify({ type: 'text', source: 'name' }),
      JSON.stringify(now.root.children.slice(-2)));
  }
  const nm = (await rectsOf(ph, 'root.children.0.children.0'))[0];
  await ph.touch.tap({ x: nm.x + nm.w / 2, y: nm.y + nm.h / 2 });
  await ph.evaluate(settle);
  const afterTap = await ph.evaluate(PANELS);
  check('a tap on a part of the tile selects it and switches to Settings',
    JSON.stringify(afterTap.selected) === '["settings"]' && afterTap.settings && !afterTap.parts
    && (await ph.evaluate(`${WR}.querySelector('hdd-dz-settings').path`)) === 'root.children.0.children.0', JSON.stringify(afterTap));

  await ph.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: DPR, mobile: true });
  await sleep(300); await ph.evaluate(settle);

  section('phone layout: Settings clear the navigation bar; a focused field is scrolled into view');
  // At 412 × 520 the Settings tab is taller than the screen even without the
  // bottom padding, so "scrolled to the end" means something: the padding is
  // what keeps the last control clear of a navigation bar.
  await ph.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 520, deviceScaleFactor: DPR, mobile: true });
  await sleep(300); await ph.evaluate(settle);
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; if (sc) sc.scrollTop = sc.scrollHeight; return 1; })()`);
  await ph.evaluate(settle);
  const lastCtl = await ph.evaluate(`(() => { const ctl = [...${SET}.querySelectorAll('select, input, button')].filter(e => e.getClientRects().length).at(-1);
    const sc = ${SCROLLER}; return { bottom: ctl.getBoundingClientRect().bottom, vh: innerHeight, scroller: !!sc, scrolled: sc ? sc.scrollTop : 0,
      pad: sc ? parseFloat(getComputedStyle(sc).paddingBottom) : 0 }; })()`);
  check('(at 412 × 520 the Settings tab scrolls, and it was scrolled to the end)', lastCtl.scroller && lastCtl.scrolled > 0, JSON.stringify(lastCtl));
  check('the scrolling column is padded at the bottom by at least 72 px (16 + 56)', lastCtl.pad >= 72, JSON.stringify(lastCtl));
  check('scrolled to the end, the last settings control is at least 56 px above the bottom of the screen',
    lastCtl.bottom <= lastCtl.vh - 56, JSON.stringify(lastCtl));
  await ph.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: DPR, mobile: true });
  await sleep(300); await ph.evaluate(settle);
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; if (sc) sc.scrollTop = 0; return 1; })()`);
  await ph.evaluate(settle);
  await ph.evaluate(`(() => { [...${SET}.querySelectorAll('select, input')].filter(e => e.getClientRects().length).at(-1).focus(); return 1; })()`);
  const kb0 = await ph.evaluate(`[...${SET}.querySelectorAll('select, input')].filter(e => e.getClientRects().length).at(-1).getBoundingClientRect().bottom`);
  check('(before: the focused field\'s bottom is below 520 px, so a 520 px viewport would hide it unless it is scrolled)', kb0 > 520, String(kb0));
  // No on-screen keyboard in headless Chrome: shrink the viewport as one would.
  await ph.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 520, deviceScaleFactor: DPR, mobile: true });
  await sleep(500); await ph.evaluate(settle);
  const kb = await ph.evaluate(`(() => { const f = [...${SET}.querySelectorAll('select, input')].filter(e => e.getClientRects().length).at(-1).getBoundingClientRect();
    const st = ${WR}.querySelector('.stage').getBoundingClientRect(); const vv = window.visualViewport;
    return { top: f.top, bottom: f.bottom, stageBottom: st.bottom, vh: vv ? vv.height : innerHeight, focused: ${SET}.activeElement?.id ?? null }; })()`);
  check('with the viewport shrunk to 520 px (as by a keyboard), the focused field is below the sticky tile and on screen',
    kb.focused && kb.top >= kb.stageBottom - 0.5 && kb.bottom <= kb.vh + 0.5, JSON.stringify(kb));
  // The shrink alone proves little: the smaller 40dvh tile block moves the field
  // up by itself. So put the focused field under the sticky tile, then send the
  // resize the keyboard would: only the workbench's handler can bring it back.
  const FIELD = `[...${SET}.querySelectorAll('select, input')].filter(e => e.getClientRects().length).at(-1)`;
  const hid = await ph.evaluate(`(() => { const f = ${FIELD}; f.focus({ preventScroll: true }); const sc = ${SCROLLER};
    const st = ${WR}.querySelector('.stage').getBoundingClientRect(); if (!sc) return { sc: false };
    sc.dataset.pad = sc.style.paddingBottom; sc.style.paddingBottom = '900px';   // room to scroll (test only)
    sc.scrollTop += f.getBoundingClientRect().top - st.bottom + 20; const r = f.getBoundingClientRect();
    return { sc: true, top: r.top, bottom: r.bottom, stageBottom: st.bottom }; })()`);
  check('(the focused field is now under the sticky tile)', hid.sc && hid.bottom <= hid.stageBottom + 21 && hid.top < hid.stageBottom, JSON.stringify(hid));
  await ph.evaluate(`(() => { (window.visualViewport ?? window).dispatchEvent(new Event('resize')); return 1; })()`);
  await ph.evaluate(settle);
  const back = await ph.evaluate(`(() => { const f = ${FIELD}.getBoundingClientRect(); const st = ${WR}.querySelector('.stage').getBoundingClientRect();
    return { top: f.top, bottom: f.bottom, stageBottom: st.bottom, vh: window.visualViewport?.height ?? innerHeight }; })()`);
  check('a viewport resize (the keyboard opening) scrolls the focused settings field back into view, under the tile',
    back.top >= back.stageBottom - 0.5 && back.bottom <= back.vh + 0.5, JSON.stringify(back));
  await ph.evaluate(`(() => { const sc = ${SCROLLER}; if (sc) sc.style.paddingBottom = sc.dataset.pad ?? ''; return 1; })()`);
  await ph.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: DPR, mobile: true });
  await sleep(300); await ph.evaluate(settle);

  section('phone layout: tabs by keyboard; Alt+Arrow still moves the part');
  await ph.evaluate(`(() => { ${WR}.querySelector('[role="tab"][data-tab="settings"]').focus(); return 1; })()`);
  await ph.key('ArrowRight', 'ArrowRight', 39);
  await ph.evaluate(settle);
  const k1 = await ph.evaluate(`({ sel: [...${WR}.querySelectorAll('[role="tab"][aria-selected="true"]')].map(b => b.dataset.tab), focus: ${WR}.activeElement?.dataset?.tab ?? null })`);
  check('ArrowRight on Settings selects and focuses Preview', JSON.stringify(k1) === '{"sel":["preview"],"focus":"preview"}', JSON.stringify(k1));
  await ph.key('ArrowRight', 'ArrowRight', 39);
  await ph.evaluate(settle);
  check('…and once more wraps to Parts', (await ph.evaluate(`${WR}.activeElement?.dataset?.tab ?? null`)) === 'parts');
  await ph.key('End', 'End', 35);
  await ph.evaluate(settle);
  check('End goes to Preview', (await ph.evaluate(`${WR}.activeElement?.dataset?.tab ?? null`)) === 'preview');
  await ph.key('Home', 'Home', 36);
  await ph.evaluate(settle);
  const lk0 = lineKinds(await design(ph));
  await ph.key('ArrowDown', 'ArrowDown', 40, 1);   // Alt
  await ph.evaluate(settle);
  const lk1 = lineKinds(await design(ph));
  check('Alt+ArrowDown with a tab focused moves the selected part (the name) and leaves the tab alone',
    JSON.stringify(lk0) === '["text:name","toggle:state"]' && JSON.stringify(lk1) === '["toggle:state","text:name"]'
    && JSON.stringify((await ph.evaluate(PANELS)).selected) === '["parts"]', JSON.stringify({ lk0, lk1 }));
  await click(ph, R, '.undo');

  section('phone layout: Live controls goes off when the preview is hidden');
  await chooseTab(ph, 'preview');
  await ph.touch.tap(await centre(ph, `${PR}.querySelector('#dz-live')`));
  await ph.evaluate(settle);
  check('(Live controls on: the preview card is not inert)', await ph.evaluate(`${PR}.querySelector('#dz-live').checked && ${PCARD}.inert === false`));
  const liveW2 = await ph.evaluate(`({ host: ${PR}.querySelector('.prev-host').getBoundingClientRect().width, card: ${PCARD}.getBoundingClientRect().width })`);
  check('…and on the phone the preview card keeps its width', liveW2.card >= liveW2.host - 0.5 && liveW2.card >= 300, JSON.stringify(liveW2));
  if (PHONE_SHOT) { await ph.shot(PHONE_SHOT.replace(/\.png$/i, '') + '-preview.png'); }
  await chooseTab(ph, 'parts');
  check('leaving the Preview tab turns Live controls off and makes the preview card inert again',
    await ph.evaluate(`!${PR}.querySelector('#dz-live').checked && ${PCARD}.inert === true && !${PR}.querySelector('.live-warn')`));
  await chooseTab(ph, 'preview');
  check('…and coming back finds it off', await ph.evaluate(`!${PR}.querySelector('#dz-live').checked && ${PCARD}.inert === true`));
  if (PHONE_SHOT) {
    for (const id of ['outline', 'settings']) {
      await chooseTab(ph, id);
      if (id === 'outline') await ph.touch.tap(await centre(ph, `${WR}.querySelector('.outline [data-path="root.children.0.children.0"]')`));
      // The pointer away from the controls, so no hover box is left where the
      // finger last was once the page has moved under it.
      await ph.mouse.move(2, 900, false);
      await ph.evaluate(settle);
      await ph.shot(PHONE_SHOT.replace(/\.png$/i, '') + `-${id}.png`);
    }
    console.log(`(phone tab screenshots saved beside ${PHONE_SHOT})`);
  }
  check('no service call in the phone layout', (await actuations(ph)).length === 0, JSON.stringify(await actuations(ph)));
  check('no uncaught exception in the phone layout', ph.errors.length === 0, JSON.stringify(ph.errors));
  await ph.close();
  }

  {
  section('a dimmer (412 × 915, touch): the Simple start has a Brightness slider line, and a tap adds one');
  const m = await newPage('dist', CONFIG, [412, 915]);
  await m.phone();
  await openDesigner(m);
  await click(m, R, '.new-design');
  await setInput(m, R, '#dz-new-name', 'Loftljós');
  await click(m, R, '.pill[data-kind="dimmer"]');
  await click(m, R, '.create');
  await sleep(300); await m.evaluate(settle);
  const md0 = await design(m);
  check('the Simple start for a dimmer: the name + switch line, then a line holding the brightness slider',
    JSON.stringify(kinds(md0)) === '["row","row"]' && JSON.stringify(lineKinds(md0)) === '["text:name","toggle:state"]'
    && JSON.stringify(md0.root.children[1].children) === '[{"type":"slider","role":"brightness","style":{"grow":1}}]', JSON.stringify(md0.root));
  const dimParts = await m.evaluate(`[...${WR}.querySelectorAll('[data-part]')].map(b => [b.dataset.part, b.textContent.trim()])`);
  check('the palette offers "Brightness slider" under Control, and no position or temperature slider',
    dimParts.some(([id, l]) => id === 'slider-brightness' && l === 'Brightness slider') && !dimParts.some(([id]) => id === 'slider-cover' || id === 'slider-climate')
    && await m.evaluate(`!!${WR}.querySelector('[data-part="slider-brightness"]')?.closest('section, div, ul')`), JSON.stringify(dimParts));
  const sliderEl = (q, path) => q.evaluate(`(() => { const el = ${BCARD}.shadowRoot.querySelector('input.dz-slider[data-p="${path}"]');
    if (!el) return null; const r = el.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x, y: r.y, disabled: el.disabled }; })()`);
  const s1 = await sliderEl(m, 'root.children.1.children.0');
  check('the workbench tile draws the starter\'s slider with a real width (≥ 60 px) and height', !!s1 && s1.w >= 60 && s1.h >= 8, JSON.stringify(s1));
  const line1 = (await rectsOf(m, 'root.children.1'))[0];
  check('…its grow reaches the line: it fills at least 90% of it (a control\'s wrapper used to keep the browser\'s width)',
    !!s1 && !!line1 && s1.w >= line1.w * 0.9, JSON.stringify({ s1, line1 }));
  await m.touch.tap(await centre(m, `${WR}.querySelector('[data-part="slider-brightness"]')`));
  await m.evaluate(settle); await sleep(200); await m.evaluate(settle);
  const md1 = await design(m);
  check('a tap on "Brightness slider" adds a slider node with the brightness role, under the lines',
    JSON.stringify(md1.root.children[2]) === '{"type":"slider","role":"brightness","style":{"grow":1}}', JSON.stringify(md1.root));
  const s2 = await sliderEl(m, 'root.children.2');
  const l0 = (await rectsOf(m, 'root.children.1'))[0];
  check('…drawn under the slider line, at least 60 px wide', !!s2 && !!l0 && s2.w >= 60 && s2.y >= l0.y + l0.h - 0.5, JSON.stringify({ s2, l0 }));
  check('the outline and the settings call it "Brightness slider"',
    (await m.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].map(e => e.textContent.trim())`)).filter(t => t === 'Brightness slider').length === 2
    && (await text(m, SET, 'h4')) === 'Brightness slider', JSON.stringify([await text(m, SET, 'h4')]));
  const mset = await m.evaluate(`(() => { const r = ${SET}.querySelector('#dz-set-role'); const mn = ${SET}.querySelector('#dz-set-min'); const mx = ${SET}.querySelector('#dz-set-max');
    return { label: r && ${SET}.querySelector('label[for="dz-set-role"]').textContent.trim(), role: r?.value, opts: r ? [...r.options].map(o => o.textContent.trim()) : null,
      min: mn?.placeholder, max: mx?.placeholder, grow: ${SET}.querySelector('#dz-set-grow')?.value }; })()`);
  check('its settings: Drives Brightness (the only slider role a dimmer has), Min 0 and Max 100 by default, Grow 1',
    JSON.stringify(mset) === '{"label":"Drives","role":"brightness","opts":["Brightness"],"min":"0","max":"100","grow":"1"}', JSON.stringify(mset));
  const tap0 = await m.evaluate('window.__calls.length');
  await setInput(m, SET, '#dz-set-min', '10', 'change');
  await sleep(150); await m.evaluate(settle);
  const md2 = await design(m);
  check('Min 10 is written to the node, keeping its role and grow', JSON.stringify(md2.root.children[2]) === '{"type":"slider","role":"brightness","style":{"grow":1},"min":10}', JSON.stringify(md2.root.children[2]));
  check('…and the tile draws it from 10', (await m.evaluate(`${BCARD}.shadowRoot.querySelector('input.dz-slider[data-p="root.children.2"]')?.min`)) === '10');
  await click(m, R, '.undo');
  check('one Undo takes Min away again', JSON.stringify((await design(m)).root.children[2]) === '{"type":"slider","role":"brightness","style":{"grow":1}}');
  const mw = await m.evaluate(`(() => { const w = ${R}.querySelector('.workbench') ?? ${WB}; const t = ${BCARD}.shadowRoot.querySelector('input.dz-slider[data-p="root.children.2"]').getBoundingClientRect();
    return { vw: innerWidth, right: t.right, left: t.left, tile: ${BCARD}.getBoundingClientRect().right }; })()`);
  check('on the phone the slider stays inside the tile and the screen', mw.left >= 0 && mw.right <= mw.tile + 0.5 && mw.right <= mw.vw, JSON.stringify(mw));
  if (SLIDER_SHOT) {
    await m.evaluate(`${BCARD}.scrollIntoView({ block: 'start' })`);
    await m.evaluate(settle);
    await m.shot(SLIDER_SHOT);
    console.log(`(slider screenshot saved to ${SLIDER_SHOT})`);
  }
  check('no call on the phone', (await m.evaluate('window.__calls.length')) === tap0 && (await actuations(m)).length === 0, JSON.stringify(await actuations(m)));
  check('no uncaught exception on the phone', m.errors.length === 0, JSON.stringify(m.errors));
  await m.close();

  section('a dimmer (desktop, pointer): a Brightness slider dragged into the first line; inert tiles; Live controls');
  const k = await newPage('dist');
  await openDesigner(k);
  await click(k, R, '.new-design');
  await setInput(k, R, '#dz-new-name', 'Dimmir');
  await click(k, R, '.pill[data-kind="dimmer"]');
  await click(k, R, '.create');
  await sleep(300); await k.evaluate(settle);
  const sw = (await rectsOf(k, 'root.children.0.children.1'))[0];
  await k.drag(await centre(k, `${WR}.querySelector('[data-part="slider-brightness"]')`), { x: sw.x - 3, y: sw.y + sw.h / 2 }, { steps: 12 });
  await k.evaluate(settle); await sleep(200); await k.evaluate(settle);
  const kd = await design(k);
  check('a drag puts a brightness slider into the first line, before the switch',
    JSON.stringify(lineKinds(kd)) === '["text:name","slider:brightness","toggle:state"]', JSON.stringify(kd.root.children[0]));
  const inRow = await sliderEl(k, 'root.children.0.children.1');
  const under = await sliderEl(k, 'root.children.1.children.0');
  check('…drawn at least 60 px wide inside the line', !!inRow && inRow.w >= 60, JSON.stringify(inRow));
  const kline = (await rectsOf(k, 'root.children.1'))[0];
  check('…and the slider line under it too, filling that line', !!under && !!kline && under.w >= 60 && under.w >= kline.w * 0.9, JSON.stringify({ under, kline }));
  check('the settings show the slider\'s', (await text(k, SET, 'h4')) === 'Brightness slider' && await k.evaluate(`!!${SET}.querySelector('#dz-set-min') && !!${SET}.querySelector('#dz-set-max')`),
    await text(k, SET, 'h4'));

  // A slider YAML wrote with a field the panel does not show keeps it.
  check('(nothing has been called yet)', (await actuations(k)).length === 0, JSON.stringify(await actuations(k)));
  const before = JSON.stringify(await design(k));
  const bs = await sliderEl(k, 'root.children.1.children.0');
  await k.drag({ x: bs.x + 6, y: bs.y + bs.h / 2 }, { x: bs.x + bs.w - 6, y: bs.y + bs.h / 2 }, { steps: 10 });
  await k.evaluate(settle); await sleep(200); await k.evaluate(settle);
  check('a drag along the slider on the inert workbench tile makes no service call and moves no part',
    (await actuations(k)).length === 0 && JSON.stringify(await design(k)) === before, JSON.stringify(await actuations(k)));
  const pvSlider = `${PCARD}.shadowRoot.querySelector('input.dz-slider[data-p="root.children.1.children.0"]')`;
  const dragPreview = async () => {
    const r = await centre(k, pvSlider);
    await k.drag({ x: r.l + 6, y: r.y }, { x: r.l + r.w * 0.25, y: r.y }, { steps: 10 });
    await k.evaluate(settle);
    return r;
  };
  const pv0 = await k.evaluate(`${pvSlider}?.value`);
  const pr0 = await dragPreview();
  check('the preview draws the slider (≥ 60 px), and a drag on it while inert makes no call and moves nothing',
    !!pr0 && pr0.w >= 60 && (await actuations(k)).length === 0 && (await k.evaluate(`${pvSlider}.value`)) === pv0,
    JSON.stringify({ pr0, calls: await actuations(k) }));
  await k.evaluate(`(() => { const c = ${PR}.querySelector('#dz-live'); c.click(); return 1; })()`);
  await k.evaluate(settle);
  await dragPreview();
  await sleep(150);
  const kl = await actuations(k);
  check('Live controls on: a drag on the preview slider reaches the service spy with a brightness call',
    kl.length >= 1 && kl.every(c => c.domain === 'light' && c.service === 'turn_on' && /^light\.(herbergi_dimmer|stofa_loftljos)_light_0$/.test(c.data?.entity_id)
      && typeof c.data?.brightness_pct === 'number'), JSON.stringify(kl));
  await k.evaluate(`(() => { const c = ${PR}.querySelector('#dz-live'); c.click(); return 1; })()`);
  await k.evaluate(settle);
  await k.evaluate('window.__calls = window.__calls.filter(c => c.kind !== "service")');
  await dragPreview();
  check('…off again: the same drag makes no call', (await actuations(k)).length === 0, JSON.stringify(await actuations(k)));
  check('no uncaught exception on the page', k.errors.length === 0, JSON.stringify(k.errors));
  await k.close();

  section('a slider written in YAML keeps what the panel does not show; a relay-only kind offers no slider');
  const yCfg = { ...CONFIG, designs: { lodrett: { name: 'Lóðrétt', applies_to: ['dimmer'], root: { type: 'row', children: [
    { type: 'text', source: 'name' }, { type: 'slider', role: 'brightness', orientation: 'vertical', min: 5 }] } } } };
  const y = await newPage('dist', yCfg);
  await openDesigner(y);
  await click(y, R, '.dash .row[data-id="lodrett"] .open');
  await sleep(300); await y.evaluate(settle);
  await click(y, WR, '.outline [data-path="root.children.1"]');
  check('(the settings show its Min, 5)', (await y.evaluate(`${SET}.querySelector('#dz-set-min')?.value`)) === '5');
  await setInput(y, SET, '#dz-set-max', '80', 'change');
  await sleep(150); await y.evaluate(settle);
  check('editing Max keeps its orientation and Min', JSON.stringify((await design(y)).root.children[1]) === '{"type":"slider","role":"brightness","orientation":"vertical","min":5,"max":80}',
    JSON.stringify((await design(y)).root.children[1]));
  await setInput(y, SET, '#dz-set-max', '3', 'change');
  await sleep(150); await y.evaluate(settle);
  check('a Max under Min is refused, and the design keeps 80', (await design(y)).root.children[1].max === 80, JSON.stringify((await design(y)).root.children[1]));
  check('no call', (await actuations(y)).length === 0);
  await y.close();
  const rl = await newPage('dist');
  await openDesigner(rl);
  await click(rl, R, '.new-design');
  await setInput(rl, R, '#dz-new-name', 'Bara rofi');
  await click(rl, R, '.pill[data-kind="relay"]');
  await click(rl, R, '.create');
  await sleep(300); await rl.evaluate(settle);
  const rparts = await rl.evaluate(`[...${WR}.querySelectorAll('[data-part]')].map(b => b.dataset.part)`);
  check('a relay design offers no slider part, and its Simple start has no slider line',
    rparts.includes('switch') && !rparts.some(id => id.startsWith('slider')) && JSON.stringify(kinds(await design(rl))) === '["row"]', JSON.stringify(rparts));
  check('…nor a battery, humidity or brightness bar: only the Power bar its relays can fill',
    rparts.includes('bar-power') && !rparts.some(id => /^(bar|icon)-(battery|humidity|brightness|signal)$/.test(id)), JSON.stringify(rparts));
  await rl.close();

  }

  {
  section('a bar, an icon, a Label and a Space, by tap and by drag; a device without the bar\'s reading');
  const b = await newPage('dist');
  // ha-icon is Home Assistant's; on this page it is not defined, so an icon
  // would draw 0 × 0. A stand-in sized the way HA's is (by --mdc-icon-size).
  await b.evaluate(`(() => { if (!customElements.get('ha-icon')) customElements.define('ha-icon', class extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:inline-block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}</style>'; } });
    return 1; })()`);
  await openDesigner(b);
  await click(b, R, '.new-design');
  await setInput(b, R, '#dz-new-name', 'Mælir og rofi');
  await click(b, R, '.pill[data-kind="relay"]');
  await click(b, R, '.pill[data-kind="sensor"]');
  await click(b, R, '.create');
  await sleep(300); await b.evaluate(settle);
  const bparts = await b.evaluate(`[...${WR}.querySelectorAll('[data-part]')].map(e => [e.dataset.part, e.textContent.trim(), e.closest('ul').previousElementSibling?.textContent.trim()])`);
  const bIds = bparts.map(x => x[0]);
  check('the palette offers Space under Layout, and a Battery / Humidity / Power bar, State / Battery / Online icons and Label under Show',
    ['space:Space:Layout', 'bar-battery:Battery bar:Show', 'bar-humidity:Humidity bar:Show', 'bar-power:Power bar:Show',
      'icon-state:State icon:Show', 'icon-battery:Battery icon:Show', 'icon-online:Online icon:Show', 'badge:Label:Show']
      .every(want => bparts.some(x => x.join(':') === want))
    && bIds.indexOf('space') === bIds.indexOf('grid') + 1 && bIds.indexOf('bar-battery') === bIds.indexOf('value-battery') + 1,
    JSON.stringify(bparts));
  const pick = async (id) => { await b.evaluate(`(() => { const s = ${WR}.querySelector('#dz-device'); s.value = '${id}'; s.dispatchEvent(new Event('change')); return 1; })()`);
    await b.evaluate(settle); await sleep(300); await b.evaluate(settle); };
  await pick('ht');
  check('(the workbench shows the H&T)', (await b.evaluate(`${BCARD}._config.devices.join()`)) === 'ht');
  const tapOn = async (id) => { await b.clickAt(await centre(b, `${WR}.querySelector('[data-part="${id}"]')`)); await b.evaluate(settle); await sleep(150); await b.evaluate(settle); };
  const elRect = (sel) => b.evaluate(`(() => { const el = ${BCARD}.shadowRoot.querySelector(${JSON.stringify(sel)});
    if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, text: el.textContent.trim() }; })()`);
  const tileW = (await rectsOf(b, 'root'))[0]?.w ?? 0;

  // Bar: a tap adds it under the line (the tile is a column), a drag puts one into the line.
  await click(b, WR, '.outline [data-path="root"]');
  await tapOn('bar-battery');
  let bd = await design(b);
  check('a tap on "Battery bar" adds it to the tile, under the line',
    JSON.stringify(bd.root.children[1]) === '{"type":"bar","role":"battery","style":{"grow":1}}', JSON.stringify(bd.root));
  const barCol = await elRect('.dz-bar[data-p="root.children.1"]');
  check('…drawn across the tile (in a column, ≥ 90% of it) and with a height', !!barCol && barCol.w >= tileW * 0.9 && barCol.w >= 60 && barCol.h >= 4,
    JSON.stringify({ barCol, tileW }));
  check('the outline and the settings call it "Battery bar"; its settings: Reads, Min, Max, Direction, Size, Grow',
    (await text(b, SET, 'h4')) === 'Battery bar' && await b.evaluate(`['#dz-set-role', '#dz-set-min', '#dz-set-max', '#dz-set-orient', '#dz-set-size', '#dz-set-grow']
      .every(q => !!${SET}.querySelector(q)) && ${SET}.querySelector('#dz-set-role').value === 'battery' && ${SET}.querySelector('#dz-set-orient').value === 'horizontal'`),
    await text(b, SET, 'h4'));
  // The H&T has no on/off, so its line draws only the name (the card leaves the switch out).
  const nm0 = (await rectsOf(b, 'root.children.0.children.0'))[0];
  await b.drag(await centre(b, `${WR}.querySelector('[data-part="bar-humidity"]')`), { x: nm0.x + 3, y: nm0.y + nm0.h / 2 }, { steps: 12 });
  await b.evaluate(settle); await sleep(200); await b.evaluate(settle);
  bd = await design(b);
  check('a drag puts a Humidity bar into the line, before the name',
    JSON.stringify(lineKinds(bd)) === '["bar:humidity","text:name","toggle:state"]', JSON.stringify(bd.root.children[0]));
  const barRow = await elRect('.dz-bar[data-p="root.children.0.children.0"]');
  check('…drawn at least 60 px wide in the row', !!barRow && barRow.w >= 60 && barRow.h >= 4, JSON.stringify(barRow));
  await b.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-orient'); s.value = 'vertical'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await b.evaluate(settle); await sleep(150); await b.evaluate(settle);
  const vbar = await elRect('.dz-bar[data-p="root.children.0.children.0"]');
  check('Direction Vertical writes orientation and the tile draws it upright',
    (await design(b)).root.children[0].children[0].orientation === 'vertical' && !!vbar && vbar.h > vbar.w, JSON.stringify(vbar));
  await click(b, R, '.undo');

  // Icon: by tap (after the selected part) and by drag (into the line).
  await click(b, WR, '.outline [data-path="root.children.1"]');
  await tapOn('icon-battery');
  bd = await design(b);
  check('a tap on "Battery icon" adds it after the selected bar', JSON.stringify(bd.root.children[2]) === '{"type":"icon","role":"battery"}', JSON.stringify(bd.root));
  const ic1 = await elRect('ha-icon[data-p="root.children.2"]');
  check('…drawn with a real size', !!ic1 && ic1.w >= 8 && ic1.h >= 8, JSON.stringify(ic1));
  check('…its settings: Reads (Battery), Size, Grow', (await text(b, SET, 'h4')) === 'Battery icon'
    && await b.evaluate(`${SET}.querySelector('#dz-set-role')?.value === 'battery' && !!${SET}.querySelector('#dz-set-size') && !${SET}.querySelector('#dz-set-min')`));
  const nm = (await rectsOf(b, 'root.children.0.children.0'))[0];
  await b.drag(await centre(b, `${WR}.querySelector('[data-part="icon-online"]')`), { x: nm.x + 3, y: nm.y + nm.h / 2 }, { steps: 12 });
  await b.evaluate(settle); await sleep(200); await b.evaluate(settle);
  bd = await design(b);
  check('a drag puts an Online icon at the start of the line', JSON.stringify(lineKinds(bd)) === '["icon:online","bar:humidity","text:name","toggle:state"]', JSON.stringify(bd.root.children[0]));
  const ic2 = await elRect('ha-icon[data-p="root.children.0.children.0"]');
  check('…drawn with a real size', !!ic2 && ic2.w >= 8 && ic2.h >= 8, JSON.stringify(ic2));

  // Label: by drag (to the end of the line) and by tap; its text edited.
  const line = (await rectsOf(b, L))[0];
  const nmL = (await rectsOf(b, `${L}.children.2`))[0];
  await b.drag(await centre(b, `${WR}.querySelector('[data-part="badge"]')`), { x: line.x + line.w - 2, y: nmL.y + nmL.h / 2 }, { steps: 12 });
  await b.evaluate(settle); await sleep(200); await b.evaluate(settle);
  bd = await design(b);
  check('a drag puts a Label at the end of the line', JSON.stringify(bd.root.children[0].children[4]) === '{"type":"badge","text":"Label"}', JSON.stringify(bd.root.children[0]));
  const bg1 = await elRect(`.dz-badge[data-p="${L}.children.4"]`);
  check('…drawn with a real size, saying "Label"', !!bg1 && bg1.w >= 20 && bg1.h >= 10 && bg1.text === 'Label', JSON.stringify(bg1));
  check('its settings: Shows Own text, Text, Size', (await text(b, SET, 'h4')) === 'Label'
    && await b.evaluate(`${SET}.querySelector('#dz-set-shows')?.value === 'own' && ${SET}.querySelector('#dz-set-text')?.value === 'Label' && !!${SET}.querySelector('#dz-set-size')`));
  await setInput(b, SET, '#dz-set-text', 'Heitt vatn', 'change');
  await sleep(150); await b.evaluate(settle);
  const bg2 = await elRect(`.dz-badge[data-p="${L}.children.4"]`);
  check('editing its Text shows on the tile, and in the outline', !!bg2 && bg2.text === 'Heitt vatn'
    && (await b.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].some(e => e.textContent.trim() === 'Heitt vatn')`)), JSON.stringify(bg2));
  await b.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-shows'); s.value = 'reading'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await b.evaluate(settle); await sleep(150); await b.evaluate(settle);
  const bgR = (await design(b)).root.children[0].children[4];
  check('Shows "A reading" swaps the text for a role, offered in a Reads choice', bgR.text === undefined && typeof bgR.role === 'string'
    && await b.evaluate(`!${SET}.querySelector('#dz-set-text') && [...(${SET}.querySelector('#dz-set-role')?.options ?? [])].some(o => o.value === 'battery')`), JSON.stringify(bgR));
  await b.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-role'); s.value = 'battery'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await b.evaluate(settle); await sleep(150); await b.evaluate(settle);
  const bg3 = await elRect(`.dz-badge[data-p="${L}.children.4"]`);
  check('…Reads Battery: the tile shows the H&T\'s battery', JSON.stringify((await design(b)).root.children[0].children[4]) === '{"type":"badge","role":"battery"}'
    && !!bg3 && bg3.text === '87 %', JSON.stringify(bg3));
  await click(b, R, '.undo');
  await click(b, R, '.undo');
  await click(b, WR, '.outline [data-path="root.children.2"]');
  await tapOn('badge');
  bd = await design(b);
  check('a tap on "Label" adds one after the selected icon', JSON.stringify(bd.root.children[3]) === '{"type":"badge","text":"Label"}', JSON.stringify(bd.root));
  const bg4 = await elRect('.dz-badge[data-p="root.children.3"]');
  check('…drawn with a real size', !!bg4 && bg4.w >= 20 && bg4.h >= 10, JSON.stringify(bg4));

  // Space: by tap into the selected line, and by drag.
  await click(b, WR, `.outline [data-path="${L}"]`);
  await tapOn('space');
  bd = await design(b);
  check('a tap on "Space" with the line selected adds it at the line\'s end, with grow 1',
    JSON.stringify(bd.root.children[0].children.at(-1)) === '{"type":"spacer","style":{"grow":1}}' && bd.root.children[0].children.length === 6, JSON.stringify(bd.root.children[0]));
  const sp1 = (await rectsOf(b, `${L}.children.5`))[0];
  check('…in a row it takes the spare width (it has no height of its own)', !!sp1 && sp1.w > 0, JSON.stringify(sp1));
  check('…the outline lists it as "Space" and the settings offer only Grow',
    (await text(b, SET, 'h4')) === 'Space' && await b.evaluate(`!!${SET}.querySelector('#dz-set-grow') && ${SET}.querySelector('#dz-set-grow').value === '1' && !${SET}.querySelector('#dz-set-size')`));
  const before = JSON.stringify(await design(b));
  const nm2 = (await rectsOf(b, `${L}.children.1`))[0];
  await b.drag(await centre(b, `${WR}.querySelector('[data-part="space"]')`), { x: nm2.x + 3, y: nm2.y + nm2.h / 2 }, { steps: 12 });
  await b.evaluate(settle); await sleep(200); await b.evaluate(settle);
  bd = await design(b);
  check('a drag puts a Space into the line too', bd.root.children[0].children.filter(c => c.type === 'spacer').length === 2 && JSON.stringify(bd) !== before,
    JSON.stringify(bd.root.children[0]));
  // A Space added beside the line's parts is not taken for a placeholder: the next part dropped next to it keeps it.
  await click(b, WR, `.outline [data-path="${L}.children.6"]`);
  await tapOn('value-temperature');
  check('a part added after a Space keeps the Space', (await design(b)).root.children[0].children.filter(c => c.type === 'spacer').length === 2,
    JSON.stringify((await design(b)).root.children[0]));
  await click(b, WR, `.outline [data-path="${L}.children.6"]`);
  await b.evaluate(`${WR}.querySelector('.outline [data-path="${L}.children.6"]').focus()`);
  await b.key('Delete', 'Delete', 46);
  await b.evaluate(settle);
  check('a Space selected in the outline can be deleted', (await design(b)).root.children[0].children.filter(c => c.type === 'spacer').length === 1);
  // A Space in a column draws nothing, so the outline's buttons are the only way to move it there.
  const inLine = JSON.stringify(await design(b));
  const spI = (await design(b)).root.children[0].children.findIndex(c => c.type === 'spacer');
  await click(b, WR, `.outline [data-path="${L}.children.${spI}"]`);
  await click(b, WR, '.outline .moves [data-dir="out"]');
  const spOut = await design(b);
  check('the outline\'s Out button moves the Space out of the line into the tile\'s column, still selected',
    JSON.stringify(spOut.root.children[1]) === '{"type":"spacer","style":{"grow":1}}'
    && (await b.evaluate(`${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path`)) === 'root.children.1', JSON.stringify(spOut.root.children.map(c => c.type)));
  check('…where it draws no height', ((await rectsOf(b, 'root.children.1'))[0]?.h ?? 0) < 1, JSON.stringify(await rectsOf(b, 'root.children.1')));
  check('…its In button is enabled there (the line is before it), Out is not (top level)',
    await b.evaluate(`${WR}.querySelector('.outline .moves [data-dir="in"]').getAttribute('aria-disabled') !== 'true' && ${WR}.querySelector('.outline .moves [data-dir="out"]').getAttribute('aria-disabled') === 'true'`));
  await click(b, WR, '.outline .moves [data-dir="in"]');
  check('…In puts it back at the end of the line', JSON.stringify((await design(b)).root.children[0].children.at(-1)) === '{"type":"spacer","style":{"grow":1}}'
    && (await design(b)).root.children.length === JSON.parse(inLine).root.children.length, JSON.stringify((await design(b)).root.children[0]));
  await click(b, R, '.undo');
  await click(b, R, '.undo');
  check('…and two undos give the line back as it was', JSON.stringify(await design(b)) === inLine);

  // The device without the bar's reading.
  check('on the H&T the line names only what it lacks: the on/off, so the switch',
    (await text(b, WR, '.tile-status')) === 'Baðherbergi H&T has no On/off reading, so the card leaves out: Switch.', await text(b, WR, '.tile-status'));
  await pick('pm1');
  check('(the workbench shows a relay)', (await b.evaluate(`${BCARD}._config.devices.join()`)) === 'pm1');
  const miss = await text(b, WR, '.tile-status');
  check('on a relay the line names the missing readings and the parts the card leaves out',
    /^Eldhús relay has no .*Battery.* reading, so the card leaves out: .*Battery bar.*Battery icon/.test(miss ?? '') && /Humidity bar/.test(miss ?? ''), miss);
  check('…and the tile draws no bar for them', !(await b.evaluate(`!!${BCARD}.shadowRoot.querySelector('.dz-bar[data-p="root.children.1"]')`)));
  check('nothing on this page made a service call', (await actuations(b)).length === 0, JSON.stringify(await actuations(b)));
  check('no uncaught exception on the page', b.errors.length === 0, JSON.stringify(b.errors));
  await b.close();
  }

  {
  section('Grid: four parts dragged into a 2-column grid, reordered across lines, then 3 columns');
  const g = await newPage('dist');
  await openDesigner(g);
  await click(g, R, '.new-design');
  await setInput(g, R, '#dz-new-name', 'Rist');
  await click(g, R, '.pill[data-kind="sensor"]');
  await click(g, R, '.create');
  await sleep(300); await g.evaluate(settle);
  check('(the workbench shows the H&T)', (await g.evaluate(`${BCARD}._config.devices.join()`)) === 'ht');
  const gparts = await g.evaluate(`[...${WR}.querySelectorAll('[data-part]')].map(e => [e.dataset.part, e.textContent.trim(), e.closest('ul').previousElementSibling?.textContent.trim()])`);
  const gIds = gparts.map(x => x[0]);
  check('the palette offers Grid under Layout, after Column', gparts.some(x => x.join(':') === 'grid:Grid:Layout')
    && gIds.indexOf('grid') === gIds.indexOf('column') + 1, JSON.stringify(gparts));
  const settled = async () => { await g.evaluate(settle); await sleep(200); await g.evaluate(settle); };
  const G = 'root.children.1';
  const cellOf = async (i) => (await rectsOf(g, `${G}.children.${i}`))[0];
  const partAt = async (id) => centre(g, `${WR}.querySelector('[data-part="${id}"]')`);
  /** Drags a palette part to `to`, reading the marker (viewport rect) just before release. */
  const dragIn = async (id, to) => {
    let marker = null;
    await g.drag(await partAt(id), to, { steps: 12, beforeRelease: async () => {
      marker = await g.evaluate(`(() => { const m = ${WR}.querySelector('.marker'); if (!m) return null; const r = m.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    } });
    await settled();
    return marker;
  };
  const cells = async () => (await design(g)).root.children[1]?.children?.map(c => c.type + ':' + (c.role ?? c.text ?? '')) ?? [];

  await click(g, WR, '.outline [data-path="root"]');
  await g.clickAt(await partAt('grid')); await settled();
  check('a tap on "Grid" adds a 2-column grid holding the placeholder, under the line',
    JSON.stringify((await design(g)).root.children[1]) === '{"type":"grid","columns":2,"style":{"gap":8},"children":[{"type":"spacer"}]}',
    JSON.stringify((await design(g)).root));
  const g0 = (await rectsOf(g, G))[0];
  await dragIn('value-temperature', { x: g0.x + g0.w / 2, y: g0.y + g0.h / 2 });
  check('a part dragged onto the fresh grid replaces its placeholder', JSON.stringify(await cells()) === '["value:temperature"]', JSON.stringify(await cells()));
  let c0 = await cellOf(0), gr = (await rectsOf(g, G))[0];
  const m1 = await dragIn('value-humidity', { x: gr.x + gr.w - 4, y: c0.y + c0.h / 2 });
  check('a drag into the empty cell beside it lands second', JSON.stringify(await cells()) === '["value:temperature","value:humidity"]', JSON.stringify(await cells()));
  check('…the marker stood right of the first cell, on its line', !!m1 && Math.abs(m1.x + m1.w / 2 - (c0.x + c0.w)) <= 3
    && m1.w <= 4 && m1.y <= c0.y + c0.h / 2 && m1.y + m1.h >= c0.y + c0.h / 2, JSON.stringify({ m1, c0 }));
  const c1 = await cellOf(1);
  await dragIn('value-battery', { x: c1.x + c1.w - 3, y: c1.y + c1.h / 2 });
  let c2 = await cellOf(2);
  gr = (await rectsOf(g, G))[0];
  const m3 = await dragIn('badge', { x: gr.x + gr.w - 4, y: c2.y + c2.h / 2 });
  check('…four parts: Temperature, Humidity, Battery, Label', JSON.stringify(await cells()) === '["value:temperature","value:humidity","value:battery","badge:Label"]',
    JSON.stringify(await cells()));
  check('…the Label\'s marker stood in line 2, right of the Battery value', !!m3 && Math.abs(m3.x + m3.w / 2 - (c2.x + c2.w)) <= 3
    && m3.y <= c2.y + c2.h / 2 && m3.y + m3.h >= c2.y + c2.h / 2, JSON.stringify({ m3, c2 }));
  const four = await Promise.all([0, 1, 2, 3].map(cellOf));
  const sameLine = (a, b) => Math.abs((a.y + a.h / 2) - (b.y + b.h / 2)) <= 2;
  check('the cells sit in two lines of two', four.every(Boolean) && sameLine(four[0], four[1]) && sameLine(four[2], four[3])
    && four[2].y >= four[0].y + four[0].h - 0.5 && four[1].x > four[0].x && four[3].x > four[2].x && Math.abs(four[2].x - four[0].x) <= 1,
    JSON.stringify(four));

  // The fourth dragged before the first: across lines.
  let mv = null;
  await g.drag({ x: four[3].x + four[3].w / 2, y: four[3].y + four[3].h / 2 }, { x: four[0].x + 3, y: four[0].y + four[0].h / 2 }, { steps: 12, beforeRelease: async () => {
    mv = await g.evaluate(`(() => { const m = ${WR}.querySelector('.marker'); if (!m) return null; const r = m.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  } });
  await settled();
  check('the fourth dragged before the first changes the order', JSON.stringify(await cells()) === '["badge:Label","value:temperature","value:humidity","value:battery"]',
    JSON.stringify(await cells()));
  check('…its marker stood at the first cell\'s start', !!mv && Math.abs(mv.x - four[0].x) <= 4 && mv.y <= four[0].y + four[0].h / 2 && mv.y + mv.h >= four[0].y + four[0].h / 2,
    JSON.stringify({ mv, c: four[0] }));

  // Settings: Direction (Grid) and Columns.
  await click(g, WR, `.outline [data-path="${G}"]`);
  const gset = await g.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-dir'), c = ${SET}.querySelector('#dz-set-columns');
    return { h4: ${SET}.querySelector('h4')?.textContent.trim(), dir: s?.value, opts: s ? [...s.options].map(o => o.textContent.trim()) : null,
      cols: c?.value, min: c?.min, max: c?.max, gap: !!${SET}.querySelector('#dz-set-gap') }; })()`);
  check('the grid\'s settings: Direction (Grid), Columns 2 (1–6), Gap', gset.h4 === 'Grid' && gset.dir === 'grid'
    && JSON.stringify(gset.opts) === '["Side by side","Stacked","Grid"]' && gset.cols === '2' && gset.min === '1' && gset.max === '6' && gset.gap, JSON.stringify(gset));
  await setInput(g, SET, '#dz-set-columns', '3', 'change');
  await settled();
  const three = await Promise.all([0, 1, 2, 3].map(cellOf));
  check('Columns 3: three on the first line, the fourth under them', (await design(g)).root.children[1].columns === 3 && three.every(Boolean)
    && sameLine(three[0], three[1]) && sameLine(three[1], three[2]) && three[3].y >= three[0].y + three[0].h - 0.5
    && three[0].x < three[1].x && three[1].x < three[2].x, JSON.stringify(three));
  await g.evaluate(`(() => { window.__g3 = ${D}._history.current(); return 1; })()`);
  await setInput(g, SET, '#dz-set-columns', '3.2', 'change');
  await settled();
  const g32 = await g.evaluate(`({ field: ${SET}.querySelector('#dz-set-columns').value, same: ${D}._history.current() === window.__g3 })`);
  check('…3.2 typed rounds to the 3 already there: the field reads 3 again, and no undo step is added', g32.field === '3' && g32.same, JSON.stringify(g32));
  await g.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-dir'); s.value = 'column'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await settled();
  const asCol = (await design(g)).root.children[1];
  check('Direction Stacked makes it a column, without columns, children kept', asCol.type === 'column' && !('columns' in asCol) && asCol.children.length === 4
    && !(await g.evaluate(`!!${SET}.querySelector('#dz-set-columns')`)), JSON.stringify(asCol));
  await click(g, R, '.undo');
  check('…one Undo brings the 3-column grid back', JSON.stringify((await design(g)).root.children[1].columns) === '3' && (await design(g)).root.children[1].type === 'grid');
  check('nothing on this page made a service call', (await actuations(g)).length === 0, JSON.stringify(await actuations(g)));
  check('no uncaught exception on the page', g.errors.length === 0, JSON.stringify(g.errors));
  await g.close();
  }

  {
  section('Per channel: a block on the 2PM, a fixed channel, a block into a block');
  const chCfg = { ...CONFIG, designs: { kanalar: { name: 'Kanalar', applies_to: ['relay'], root: { type: 'column', children: [
    { type: 'row', children: [{ type: 'text', source: 'name' }] }, { type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }] }] } } } };
  const c = await newPage('dist', chCfg);
  await openDesigner(c);
  await click(c, R, '.dash .row[data-id="kanalar"] .open');
  await sleep(300); await c.evaluate(settle);
  const settledC = async () => { await c.evaluate(settle); await sleep(200); await c.evaluate(settle); };
  check('a design with a per-channel block opens on the 2-channel relay', (await c.evaluate(`${BCARD}._config.devices.join()`)) === 'pm3',
    await c.evaluate(`${BCARD}._config.devices.join()`));
  check('…and the preview shows the 2-channel relay too', (await c.evaluate(`${PCARD}._config.devices`)).includes('pm3'), JSON.stringify(await c.evaluate(`${PCARD}._config.devices`)));
  await click(c, R, '.back');
  await click(c, R, '.new-design');
  await setInput(c, R, '#dz-new-name', 'Rásir');
  await click(c, R, '.pill[data-kind="relay"]');
  await click(c, R, '.create');
  await sleep(300); await c.evaluate(settle);
  const pickC = async (id) => { await c.evaluate(`(() => { const s = ${WR}.querySelector('#dz-device'); s.value = '${id}'; s.dispatchEvent(new Event('change')); return 1; })()`);
    await settledC(); await sleep(150); await settledC(); };
  const benchDev = () => c.evaluate(`[${WR}.querySelector('#dz-device').value, ${BCARD}._config.devices.join()].join()`);
  check('(a new relay design opens on a 1-channel relay)', (await benchDev()) === 'pm1,pm1', await benchDev());
  await c.clickAt(await centre(c, `${WR}.querySelector('[data-part="each"]')`)); await settledC();
  check('adding its first Per channel block moves the workbench to the 2-channel relay, so the repeats show',
    (await benchDev()) === 'pm3,pm3' && (await rectsOf(c, 'root.children.1')).length === 2, JSON.stringify([await benchDev(), await rectsOf(c, 'root.children.1')]));
  await click(c, R, '.undo');
  await pickC('pm2');
  await c.clickAt(await centre(c, `${WR}.querySelector('[data-part="each"]')`)); await settledC();
  check('…but a device the user picked is kept when a block is added', (await benchDev()) === 'pm2,pm2', await benchDev());
  await click(c, R, '.undo');
  await pickC('pm3');
  check('(the workbench shows the 2PM)', (await c.evaluate(`${BCARD}._config.devices.join()`)) === 'pm3');
  const cparts = await c.evaluate(`[...${WR}.querySelectorAll('[data-part]')].map(e => [e.dataset.part, e.textContent.trim(), e.closest('ul').previousElementSibling?.textContent.trim()])`);
  check('the palette offers "Per channel" under Layout', cparts.some(x => x.join(':') === 'each:Per channel:Layout'), JSON.stringify(cparts));
  const E = 'root.children.1';
  const tapC = async (id) => { await c.clickAt(await centre(c, `${WR}.querySelector('[data-part="${id}"]')`)); await settledC(); };
  const selBoxes = () => c.evaluate(`[...${WR}.querySelectorAll('.overlay .sel')].map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`);
  await click(c, WR, '.outline [data-path="root"]');
  await tapC('each');
  check('a tap on "Per channel" adds the block under the line, holding the placeholder',
    JSON.stringify((await design(c)).root.children[1]) === '{"type":"each","of":"channels","children":[{"type":"spacer"}]}', JSON.stringify((await design(c)).root));
  const reps0 = await rectsOf(c, E);
  check('…the card draws it once per channel: two repeats', reps0.length === 2, JSON.stringify(reps0));
  check('…the outline and the settings call it "Per channel": no Direction, one line on how it lays out, a Gap',
    (await text(c, SET, 'h4')) === 'Per channel' && await c.evaluate(`!${SET}.querySelector('#dz-set-dir') && !!${SET}.querySelector('.each-layout') && !!${SET}.querySelector('#dz-set-gap')`)
    && (await c.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].some(e => e.dataset.path === '${E}' && e.textContent.trim() === 'Per channel')`)),
    await text(c, SET, 'h4'));
  check('…the selection outline covers both repeats, each at least 24 px tall', (await selBoxes()).length === 2 && (await selBoxes()).every(b => b.h >= 24), JSON.stringify(await selBoxes()));
  await c.drag(await centre(c, `${WR}.querySelector('[data-part="switch"]')`), { x: reps0[0].x + reps0[0].w / 2, y: reps0[0].y + reps0[0].h / 2 }, { steps: 12 });
  await settledC();
  check('a Switch dragged onto the block replaces its placeholder', JSON.stringify((await design(c)).root.children[1].children) === '[{"type":"toggle","role":"state"}]',
    JSON.stringify((await design(c)).root.children[1]));
  const reps1 = await rectsOf(c, E);
  await c.drag(await centre(c, `${WR}.querySelector('[data-part="value-power"]')`), { x: reps1[0].x + reps1[0].w / 2, y: reps1[0].y + reps1[0].h - 2 }, { steps: 12 });
  await settledC();
  check('a Power value dragged into the first repeat, under its switch, joins the block',
    JSON.stringify(kinds({ root: (await design(c)).root.children[1] })) === '["toggle:state","value:power"]', JSON.stringify((await design(c)).root.children[1]));
  const drawnIn = (sel) => c.evaluate(`[...${BCARD}.shadowRoot.querySelectorAll(${JSON.stringify(sel)})].map(e => e.textContent.trim())`);
  const sw2 = await drawnIn(`.dz-toggle[data-p="${E}.children.0"]`);
  const val2 = await drawnIn(`.dz-value[data-p="${E}.children.1"]`);
  check('on the 2PM the tile shows two switches and two readings, one per channel', sw2.length === 2 && JSON.stringify(val2) === '["60 W","0 W"]', JSON.stringify({ sw2, val2 }));
  await click(c, WR, `.outline [data-path="${E}.children.0"]`);
  const swRects = await rectsOf(c, `${E}.children.0`);
  const sb = await selBoxes();
  check('the selected Switch is outlined on both repeats', sb.length === 2 && swRects.length === 2
    && sb.every((b, i) => Math.abs(b.x - swRects[i].x) <= 1 && Math.abs(b.y - swRects[i].y) <= 1), JSON.stringify({ sb, swRects }));
  check('…its settings read "Channel: every channel (from the Per channel block)" and offer no channel to pick', (await text(c, SET, '.channel-each')) === 'Channel: every channel (from the Per channel block)'
    && !(await c.evaluate(`!!${SET}.querySelector('#dz-set-channel')`)), await text(c, SET, '.channel-each'));
  await pickC('pm1');
  check('on a 1-channel relay the block shows once', (await drawnIn(`.dz-toggle[data-p="${E}.children.0"]`)).length === 1
    && (await drawnIn(`.dz-value[data-p="${E}.children.1"]`)).length === 1);

  // A Power value outside the block, set to channel 2.
  await pickC('pm3');
  await click(c, WR, '.outline [data-path="root"]');
  await tapC('value-power');
  const V = 'root.children.2';
  check('(a Power value added under the block)', JSON.stringify((await design(c)).root.children[2]) === '{"type":"value","role":"power"}', JSON.stringify((await design(c)).root));
  const chSel = await c.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-channel'); return s ? [s.value, [...s.options].map(o => o.textContent.trim())] : null; })()`);
  check('outside the block its settings offer Channel: First, 1, 2 — First chosen', JSON.stringify(chSel) === '["",["First","1","2"]]', JSON.stringify(chSel));
  await c.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-channel'); s.value = '2'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await settledC();
  check('Channel 2 is written, and the outline says "Power value 2"', (await design(c)).root.children[2].channel === 2
    && (await c.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].some(e => e.dataset.path === '${V}' && e.textContent.trim() === 'Power value 2')`)),
    JSON.stringify((await design(c)).root.children[2]));
  check('…the 2PM shows channel 2\'s reading', JSON.stringify(await drawnIn(`.dz-value[data-p="${V}"]`)) === '["0 W"]', JSON.stringify(await drawnIn(`.dz-value[data-p="${V}"]`)));
  await pickC('pm1');
  check('…the 1-channel relay leaves it out and the line under the tile says why',
    (await drawnIn(`.dz-value[data-p="${V}"]`)).length === 0
    && (await text(c, WR, '.tile-status')) === 'Eldhús relay has no channel 2, so the card leaves out: Power value 2.', await text(c, WR, '.tile-status'));
  await pickC('pm3');

  // That part moved into the block loses its channel; Undo brings it back.
  const vr2 = (await rectsOf(c, V))[0];
  const reps2 = await rectsOf(c, E);
  await click(c, WR, `.outline [data-path="${V}"]`);
  await c.drag({ x: vr2.x + vr2.w / 2, y: vr2.y + vr2.h / 2 }, { x: reps2[0].x + reps2[0].w / 2, y: reps2[0].y + reps2[0].h - 2 }, { steps: 12 });
  await settledC();
  const inBlock = await design(c);
  check('moved into the block, the Power value 2 loses its channel in the same edit', inBlock.root.children.length === 2
    && inBlock.root.children[1].children.length === 3 && inBlock.root.children[1].children.every(n => !('channel' in n)), JSON.stringify(inBlock.root));
  await click(c, R, '.undo');
  check('…one Undo puts it back outside, on channel 2', (await design(c)).root.children[2]?.channel === 2, JSON.stringify((await design(c)).root));

  // A block into a block.
  const before = JSON.stringify(await design(c));
  const reps3 = await rectsOf(c, E);
  await c.drag(await centre(c, `${WR}.querySelector('[data-part="each"]')`), { x: reps3[0].x + reps3[0].w / 2, y: reps3[0].y + reps3[0].h - 2 }, { steps: 12 });
  await settledC();
  check('"Per channel" dropped into a block is refused: the reason under the tile, in the designer\'s words, the design unchanged',
    (await text(c, WR, '.refusal')) === 'A Per channel block cannot go inside another Per channel block.' && JSON.stringify(await design(c)) === before, await text(c, WR, '.refusal'));
  check('nothing on this page made a service call', (await actuations(c)).length === 0, JSON.stringify(await actuations(c)));
  check('no uncaught exception on the page', c.errors.length === 0, JSON.stringify(c.errors));
  await c.close();
  }

  section('Direction: a design made as one line is turned to stack');
  const lineCfg = { ...CONFIG, designs: { lina: { name: 'Lína', applies_to: ['relay'], root: { type: 'row', style: { align: 'center', gap: 8 }, children: [
    { type: 'text', source: 'name', style: { grow: 1 } }, { type: 'toggle', role: 'state' },
    { type: 'row', children: [{ type: 'value', role: 'power' }, { type: 'grid', columns: 2, children: [{ type: 'text', source: 'area' }] }] }] } } } };
  const v = await newPage('dist', lineCfg);
  await openDesigner(v);
  await click(v, R, '.dash .row[data-id="lina"] .open');
  await sleep(300); await v.evaluate(settle);
  await click(v, WR, '.outline [data-path="root"]');
  const dir0 = await v.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-dir'); return s ? [s.value, [...s.options].map(o => o.textContent.trim())] : null; })()`);
  check('the tile (a row) has a Direction setting: Side by side, Stacked, Grid', JSON.stringify(dir0) === '["row",["Side by side","Stacked","Grid"]]', JSON.stringify(dir0));
  const undo0 = await v.evaluate(`${D}._history.canUndo()`);
  await v.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-dir'); s.value = 'column'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await v.evaluate(settle); await sleep(200); await v.evaluate(settle);
  const vd = await design(v);
  check('Stacked turns the root into a column, keeping its children and style',
    vd.root.type === 'column' && JSON.stringify(vd.root.style) === '{"align":"center","gap":8}'
    && JSON.stringify(kinds(vd)) === '["text:name","toggle:state","row"]', JSON.stringify(vd.root));
  const vr = await Promise.all(['root.children.0', 'root.children.1', 'root.children.2'].map(async (q) => (await rectsOf(v, q))[0]));
  check('…and the tile draws them stacked, each under the one before',
    vr.every(Boolean) && vr[1].y >= vr[0].y + vr[0].h - 0.5 && vr[2].y >= vr[1].y + vr[1].h - 0.5, JSON.stringify(vr));
  check('…the setting now says Stacked', (await v.evaluate(`${SET}.querySelector('#dz-set-dir').value`)) === 'column');
  await click(v, R, '.undo');
  check('one Undo puts the line back: it was one undo step', !undo0 && (await design(v)).root.type === 'row'
    && !(await v.evaluate(`${D}._history.canUndo()`)), JSON.stringify((await design(v)).root.type));
  await click(v, WR, '.outline [data-path="root.children.2.children.1"]');
  check('a grid written in YAML gets a Direction setting (Grid) and its Columns', (await text(v, SET, 'h4')) === 'Grid'
    && (await v.evaluate(`${SET}.querySelector('#dz-set-dir')?.value === 'grid' && ${SET}.querySelector('#dz-set-columns')?.value === '2'`)));
  await click(v, WR, '.outline [data-path="root.children.2"]');
  check('an inner row does', (await v.evaluate(`${SET}.querySelector('#dz-set-dir')?.value`)) === 'row');
  check('nothing on this page made a service call', (await actuations(v)).length === 0, JSON.stringify(await actuations(v)));
  check('no uncaught exception on the page', v.errors.length === 0, JSON.stringify(v.errors));
  await v.close();

  section('the look: Colour, Background, Weight and Show icon on a value, a text and a Row');
  const lookCfg = { ...CONFIG, designs: { utlit: { name: 'Útlit', applies_to: ['relay'], root: { type: 'column', children: [
    { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
    { type: 'row', children: [{ type: 'value', role: 'power' }, { type: 'text', text: 'Afl' }] }] } } } };
  const VAL = 'root.children.1.children.0', OWN = 'root.children.1.children.1', ROW = 'root.children.1';
  const openLook = async (pg) => {
    await openDesigner(pg);
    await click(pg, R, '.dash .row[data-id="utlit"] .open');
    await sleep(300); await pg.evaluate(settle);
  };
  const lk = await newPage('dist', lookCfg);
  await openLook(lk);
  await click(lk, WR, `.outline [data-path="${VAL}"]`);
  await sleep(200); await lk.evaluate(settle);
  if (LOOK_SHOT) {
    // Without the "private copy" toast, which would cover the foot of the settings.
    await lk.evaluate(`${R}.querySelector('.toast button')?.click()`);
    await lk.evaluate(settle);
    await lk.shot(LOOK_SHOT); console.log(`(look screenshot saved to ${LOOK_SHOT})`);
  }
  {
    const settledL = async () => { await lk.evaluate(settle); await sleep(150); await lk.evaluate(settle); };
    const at = (d, path) => path.split('.').slice(1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), d.root);
    const nodeOf = async (path) => at(await design(lk), path);
    const drawn = (path) => `${BCARD}.shadowRoot.querySelector('[data-p="${path}"]')`;
    const cssOf = (path, prop) => lk.evaluate(`getComputedStyle(${drawn(path)})[${JSON.stringify(prop)}]`);
    const sw = (key, c) => `${SET}.querySelector('.colour[data-key="${key}"] [data-colour="${c}"]')`;
    const swatchColour = (key, c) => lk.evaluate(`getComputedStyle(${sw(key, c)}.querySelector('.sw')).backgroundColor`);
    /** Focus a control in the settings and press a key on it, as a keyboard user does. */
    const press = async (expr, k = 'Enter') => {
      await lk.evaluate(`(() => { const e = ${expr}; if (!e) throw new Error('no control'); e.focus(); return 1; })()`);
      if (k === ' ') {
        await lk.S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ', unmodifiedText: ' ' });
        await lk.S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
      } else if (k === 'ArrowDown') await lk.key('ArrowDown', 'ArrowDown', 40);
      else await lk.key('Enter', 'Enter', 13);
      await settledL();
    };
    const sets = await lk.evaluate(`(() => { const s = ${SET};
      return { colour: [...s.querySelectorAll('.colour[data-key="color"] .swatch')].map(b => [b.dataset.colour, b.getAttribute('aria-label'), b.getAttribute('aria-pressed')]),
        background: !!s.querySelector('.colour[data-key="background"]'), weight: [...(s.querySelector('#dz-set-weight')?.options ?? [])].map(o => o.textContent.trim()),
        icon: s.querySelector('#dz-set-icon')?.type ?? null, label: s.querySelector('#dz-set-color-l')?.textContent.trim() ?? null }; })()`);
    check('a value\'s settings: Colour — Theme default (pressed), the six theme colours and Custom, each a named button',
      sets.label === 'Colour' && JSON.stringify(sets.colour) === JSON.stringify([['', 'Theme default', 'true'], ['accent', 'Accent', 'false'], ['text', 'Text', 'false'],
        ['muted', 'Muted', 'false'], ['surface', 'Surface', 'false'], ['warn', 'Warning', 'false'], ['ok', 'OK', 'false'], ['custom', 'Custom', 'false']]), JSON.stringify(sets));
    check('…Weight (Default, Normal, Medium, Bold) and a Show icon checkbox; no Background on a value',
      !sets.background && JSON.stringify(sets.weight) === '["Default","Normal","Medium","Bold"]' && sets.icon === 'checkbox', JSON.stringify(sets));
    const themeAccent = await lk.evaluate(`(() => { const t = ${BCARD}.shadowRoot.querySelector('.tile'); const d = document.createElement('span');
      d.style.color = getComputedStyle(t).getPropertyValue('--sc-accent'); document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })()`);
    const accentSw = await swatchColour('color', 'accent');
    check('the Accent swatch is drawn in the theme\'s real accent, read from the workbench card', accentSw === themeAccent && accentSw !== 'rgba(0, 0, 0, 0)', `${accentSw} vs ${themeAccent}`);
    const tabOrder = await lk.evaluate(`(() => { const s = ${SET}; return [...s.querySelectorAll('.colour[data-key="color"] .swatch')].every(b => b.tabIndex === 0 && !b.disabled); })()`);
    check('every swatch is a keyboard stop', tabOrder);
    {
      const before = JSON.stringify(await design(lk));
      await lk.evaluate(`${sw('color', 'accent')}.focus()`);
      await lk.key('Backspace', 'Backspace', 8);
      await lk.key('Delete', 'Delete', 46);
      await settledL();
      check('Backspace or Delete on a colour swatch removes nothing (only the outline, breadcrumb and tile take them)',
        JSON.stringify(await design(lk)) === before && (await lk.evaluate(`${WB}._selected`)) === VAL, JSON.stringify((await design(lk)).root));
      const rp = await lk.evaluate(`(() => { const b = ${SET}.querySelector('.remove-part'); return b ? { text: b.textContent.trim(), dis: b.getAttribute('aria-disabled') } : null; })()`);
      check('…and the settings end with a Remove part button', rp?.text === 'Remove part' && rp.dis === null, JSON.stringify(rp));
      const inSide = await lk.evaluate(`(() => { const o = ${WR}.querySelector('.outline').getBoundingClientRect();
        return [...${WR}.querySelectorAll('.outline .moves button')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.dir, Math.round(r.left - o.left), Math.round(o.right - r.right)]; }); })()`);
      check('at 1280 px the outline\'s move and Remove buttons all sit inside the side column', inSide.length === 5 && inSide.every(([, l, r]) => l >= 0 && r >= 0), JSON.stringify(inSide));
    }
    const c0 = await cssOf(VAL, 'color');
    const calls0 = (await actuations(lk)).length;

    await press(sw('color', 'accent'));
    check('Accent by keyboard (Enter): written as the token, the tile\'s value turns the accent, the swatch is pressed',
      (await nodeOf(VAL)).style?.color === 'accent' && (await cssOf(VAL, 'color')) === accentSw
      && (await lk.evaluate(`${sw('color', 'accent')}.getAttribute('aria-pressed')`)) === 'true', JSON.stringify([await nodeOf(VAL), await cssOf(VAL, 'color')]));

    await press(sw('color', 'custom'));
    const opened = await lk.evaluate(`(() => { const s = ${SET}; return { pick: s.querySelector('#dz-set-color-pick')?.type ?? null, hex: s.querySelector('#dz-set-color-hex')?.value ?? null,
      expanded: ${sw('color', 'custom')}.getAttribute('aria-expanded') }; })()`);
    check('Custom opens the browser\'s colour picker and a hex field, and writes nothing yet',
      opened.pick === 'color' && opened.hex === '' && opened.expanded === 'true' && (await nodeOf(VAL)).style?.color === 'accent', JSON.stringify(opened));
    await setInput(lk, SET, '#dz-set-color-hex', '38D9C0', 'change');
    await settledL();
    check('a custom hex typed (38D9C0) is written as #38d9c0 and the tile\'s value computes rgb(56, 217, 192)',
      (await nodeOf(VAL)).style?.color === '#38d9c0' && (await cssOf(VAL, 'color')) === 'rgb(56, 217, 192)', JSON.stringify([await nodeOf(VAL), await cssOf(VAL, 'color')]));
    const before = JSON.stringify(await design(lk));
    await setInput(lk, SET, '#dz-set-color-hex', '#12345', 'change');
    await settledL();
    const half = await lk.evaluate(`(() => { const s = ${SET}; const e = s.querySelector('#dz-set-color-err');
      return { text: e?.textContent.trim(), shown: !!e && e.getClientRects().length > 0, invalid: s.querySelector('#dz-set-color-hex').getAttribute('aria-invalid'),
        typed: s.querySelector('#dz-set-color-hex').value }; })()`);
    check('a half-typed hex (#12345) writes nothing: the design and the tile\'s colour are as they were',
      JSON.stringify(await design(lk)) === before && (await cssOf(VAL, 'color')) === 'rgb(56, 217, 192)');
    check('…and the reason shows under the field, which keeps what was typed',
      half.shown && half.text === 'Use a theme colour or a hex colour such as #38d9c0.' && half.invalid === 'true' && half.typed === '#12345', JSON.stringify(half));

    const pickedMid = await lk.evaluate(`(async () => { const i = ${SET}.querySelector('#dz-set-color-pick');
      for (let k = 0; k < 24; k++) { i.value = '#' + (0x102030 + k * 0x050403).toString(16).padStart(6, '0'); i.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(r => setTimeout(r, 16)); }
      i.value = '#ff8800'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`).then(async () => {
      await settledL();
      return { tile: await cssOf(VAL, 'color'), sent: (await nodeOf(VAL)).style?.color, history: await lk.evaluate(`JSON.stringify(${D}._history.current())`) === before };
    });
    check('dragging the native picker: each input redraws the tile (now rgb(255, 136, 0)), nothing is sent and the history is untouched',
      pickedMid.tile === 'rgb(255, 136, 0)' && pickedMid.sent === '#38d9c0' && pickedMid.history, JSON.stringify(pickedMid));
    await lk.evaluate(`(() => { const i = ${SET}.querySelector('#dz-set-color-pick'); i.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
    await settledL();
    check('…its change writes #ff8800 once', (await nodeOf(VAL)).style?.color === '#ff8800' && (await cssOf(VAL, 'color')) === 'rgb(255, 136, 0)');
    await click(lk, R, '.undo'); await settledL();
    check('one Undo takes the whole pick back to #38d9c0: one pick, one undo step',
      JSON.stringify(await design(lk)) === before && (await cssOf(VAL, 'color')) === 'rgb(56, 217, 192)', JSON.stringify(await nodeOf(VAL)));
    await click(lk, R, '.redo'); await settledL();
    check('…and Redo brings #ff8800 back', (await nodeOf(VAL)).style?.color === '#ff8800');

    await press(sw('color', ''));
    check('Theme default by keyboard: the colour key is gone (and with it the empty style), the tile\'s value has its colour from before',
      !('style' in (await nodeOf(VAL))) && (await cssOf(VAL, 'color')) === c0 && !(await lk.evaluate(`!!${SET}.querySelector('#dz-set-color-pick')`)),
      JSON.stringify([await nodeOf(VAL), await cssOf(VAL, 'color'), c0]));

    // A picker closed without a `change` (dragged back to where it started, or
    // cancelled): its draft must not stay on the tile.
    const dragNoChange = async (focus) => {
      await press(sw('color', 'custom'));
      await lk.evaluate(`(async () => { window.__h0 = ${D}._history.current(); const i = ${SET}.querySelector('#dz-set-color-pick');
        ${focus ? 'i.focus();' : ''}
        for (const c of ['#204060', '#406080', '#a01030']) { i.value = c; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 16)); }
        return 1; })()`);
      await settledL();
      return cssOf(VAL, 'color');
    };
    const noStep = () => lk.evaluate(`${D}._history.current() === window.__h0`);
    const dragged1 = await dragNoChange(true);
    await lk.evaluate(`(() => { ${SET}.querySelector('#dz-set-color-hex').focus(); return 1; })()`);   // the picker loses focus
    await settledL();
    check('picker inputs with no change, then the picker loses focus: the tile drops the draft and shows the colour from before; nothing written, no undo step',
      dragged1 === 'rgb(160, 16, 48)' && (await cssOf(VAL, 'color')) === c0 && !('style' in (await nodeOf(VAL))) && await noStep(),
      JSON.stringify([dragged1, await cssOf(VAL, 'color'), c0, await nodeOf(VAL)]));
    const dragged2 = await dragNoChange(false);
    await press(sw('color', ''));
    check('picker inputs with no change, then Theme default (the colour already there): the tile shows the colour from before; nothing written, no undo step',
      dragged2 === 'rgb(160, 16, 48)' && (await cssOf(VAL, 'color')) === c0 && !('style' in (await nodeOf(VAL))) && await noStep()
      && (await lk.evaluate(`${sw('color', '')}.getAttribute('aria-pressed')`)) === 'true',
      JSON.stringify([dragged2, await cssOf(VAL, 'color'), c0, await nodeOf(VAL)]));

    const w0 = await cssOf(VAL, 'fontWeight');
    await press(`${SET}.querySelector('#dz-set-weight')`, 'ArrowDown');
    await press(`${SET}.querySelector('#dz-set-weight')`, 'ArrowDown');
    await press(`${SET}.querySelector('#dz-set-weight')`, 'ArrowDown');
    check('Weight Bold by keyboard: written, and the tile\'s value computes 700',
      (await nodeOf(VAL)).style?.weight === 'bold' && (await cssOf(VAL, 'fontWeight')) === '700' && w0 !== '700', JSON.stringify([await nodeOf(VAL), w0]));

    await press(`${SET}.querySelector('#dz-set-icon')`, ' ');
    const iconNow = await lk.evaluate(`(() => { const e = ${drawn(VAL)}; const i = e?.querySelector('ha-icon.dz-value-icon');
      return { icon: !!i, first: e?.firstElementChild === i, text: e?.textContent.trim() ?? '' }; })()`);
    check('Show icon by keyboard (Space): icon: true, and the tile\'s value draws the icon before its number',
      (await nodeOf(VAL)).icon === true && iconNow.icon && iconNow.first && /\d/.test(iconNow.text), JSON.stringify([await nodeOf(VAL), iconNow]));
    await press(`${SET}.querySelector('#dz-set-icon')`, ' ');
    check('…and Space again removes the key', !('icon' in (await nodeOf(VAL))));

    await click(lk, WR, `.outline [data-path="${OWN}"]`);
    const ownSets = await lk.evaluate(`(() => { const s = ${SET}; return { colour: !!s.querySelector('.colour[data-key="color"]'), background: !!s.querySelector('.colour[data-key="background"]'),
      weight: !!s.querySelector('#dz-set-weight'), icon: !!s.querySelector('#dz-set-icon') }; })()`);
    check('a text: Colour and Weight, no Background, no Show icon', ownSets.colour && !ownSets.background && ownSets.weight && !ownSets.icon, JSON.stringify(ownSets));

    await click(lk, WR, `.outline [data-path="${ROW}"]`);
    const rowSets = await lk.evaluate(`(() => { const s = ${SET}; return { colour: !!s.querySelector('.colour[data-key="color"]'), background: s.querySelector('#dz-set-background-l')?.textContent.trim() ?? null,
      weight: !!s.querySelector('#dz-set-weight') }; })()`);
    check('a Row: Background only', !rowSets.colour && rowSets.background === 'Background' && !rowSets.weight, JSON.stringify(rowSets));
    const surfaceSw = await swatchColour('background', 'surface');
    await press(sw('background', 'surface'));
    check('Background Surface on the Row: written to its style, and the Row on the tile computes that background',
      JSON.stringify((await nodeOf(ROW)).style) === '{"background":"surface"}' && (await cssOf(ROW, 'backgroundColor')) === surfaceSw && surfaceSw !== 'rgba(0, 0, 0, 0)',
      JSON.stringify([(await nodeOf(ROW)).style, await cssOf(ROW, 'backgroundColor'), surfaceSw]));
    check('the workbench card stayed inert through all of it', await lk.evaluate(`${BCARD}.inert === true`));
    check('nothing on this page made a service call', (await actuations(lk)).length === calls0 && calls0 === 0, JSON.stringify(await actuations(lk)));
    check('no uncaught exception on the page', lk.errors.length === 0, JSON.stringify(lk.errors));
  }
  await lk.close();
  {
    const lp = await newPage('dist', lookCfg, [412, 915]);
    await lp.phone();
    await openLook(lp);
    await click(lp, WR, `.outline [data-path="${VAL}"]`);
    await chooseTab(lp, 'settings');
    await sleep(200); await lp.evaluate(settle);
    if (LOOK_SHOT) { const f = LOOK_SHOT.replace(/\.png$/i, '') + '-phone.png'; await lp.shot(f); console.log(`(phone look screenshot saved to ${f})`); }
    await lp.touch.tap(await centre(lp, `${SET}.querySelector('.colour[data-key="color"] [data-colour="custom"]')`));
    await lp.evaluate(settle);
    const fit = await lp.evaluate(`(() => { const s = ${SET}; const sw = [...s.querySelectorAll('.colour[data-key="color"] .swatch')];
      const tops = new Set(sw.map(b => Math.round(b.getBoundingClientRect().top)));
      const all = [...sw, s.querySelector('#dz-set-color-pick'), s.querySelector('#dz-set-color-hex')].filter(Boolean);
      const host = ${WR}.querySelector('hdd-dz-settings');
      return { wrap: getComputedStyle(s.querySelector('.swatches')).flexWrap, lines: tops.size, n: all.length,
        right: Math.max(...all.map(e => e.getBoundingClientRect().right)), vw: innerWidth, hostOver: host.scrollWidth - host.clientWidth,
        pageOver: document.documentElement.scrollWidth - innerWidth, minSide: Math.min(...sw.map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height))) }; })()`);
    check('phone (412 px): the swatch row wraps and nothing in it, nor the picker and hex field, is wider than the screen',
      fit.wrap === 'wrap' && fit.n === 10 && fit.right <= fit.vw + 0.5 && fit.hostOver <= 0 && fit.pageOver <= 0, JSON.stringify(fit));
    check('…a swatch is a 40 px touch target', fit.minSide >= 40, JSON.stringify(fit));
    check('…and nothing on the phone page made a service call', (await actuations(lp)).length === 0);
    await lp.close();
  }

  section('the tile\'s own look: Tile settings with nothing selected, a toggle\'s Shape, a slider\'s Thickness');
  {
    const tileCfg = { ...CONFIG, designs: { flis: { name: 'Flís', applies_to: ['relay'], root: { type: 'column', children: [
      { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
      { type: 'row', children: [{ type: 'value', role: 'power' }] }] } },
      dimmir: { name: 'Dimmir', applies_to: ['dimmer'], root: { type: 'column', children: [
        { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
        { type: 'slider', role: 'brightness' }] } } } };
    const TOG = 'root.children.0.children.1';
    const SLD = 'root.children.1';
    const openTile = async (pg) => {
      await openDesigner(pg);
      await click(pg, R, '.dash .row[data-id="flis"] .open');
      await sleep(300); await pg.evaluate(settle);
    };
    const shotName = (v) => TILE_SHOT.replace('{v}', v);
    const tk = await newPage('dist', tileCfg);
    await openTile(tk);
    await sleep(200); await tk.evaluate(settle);
    if (TILE_SHOT) { await tk.shot(shotName('')); console.log(`(tile screenshot saved to ${shotName('')})`); }
    await click(tk, WR, `.outline [data-path="${TOG}"]`);
    await sleep(200); await tk.evaluate(settle);
    if (TILE_SHOT) { await tk.shot(shotName('-toggle')); console.log(`(toggle screenshot saved to ${shotName('-toggle')})`); }
    {
      const settledT = async () => { await tk.evaluate(settle); await sleep(250); await tk.evaluate(settle); };
      const at = (d, path) => path.split('.').slice(1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), d.root);
      const sw = (key, c) => `${SET}.querySelector('.colour[data-key="${key}"] [data-colour="${c}"]')`;
      const tileSets = () => tk.evaluate(`(() => { const s = ${SET}; return { h: s.querySelector('h4')?.textContent.trim() ?? null,
        colours: [...s.querySelectorAll('.colour')].map(c => c.dataset.key + ':' + c.querySelector('.label').textContent.trim()),
        fields: [...s.querySelectorAll('.field label')].map(l => l.textContent.replace(/\\s+/g, ' ').trim()),
        note: s.querySelector('.tile-editor-note')?.textContent.trim() ?? null, span: s.querySelector('.span-note')?.textContent.trim() ?? null,
        crumbs: ${WR}.querySelector('.crumbs').textContent.replace(/\\s*›\\s*/g, ' › ').replace(/\\s+/g, ' ').trim(), current: ${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path ?? null }; })()`);
      const TILE_FIELDS = ['Corner radius px, 0–32', 'Padding px, 0–32', 'Minimum height px, 0–400', 'Width in columns 1–4'];
      const NOTE = 'Tile size, columns and gap are set in the editor\'s Design tab.';
      /** The tile as the card draws it: its own box, and its background (drawn on ::after). */
      const LOOK = `((t) => { const c = getComputedStyle(t); const r = t.getBoundingClientRect();
        const s = document.createElement('span'); s.style.color = c.getPropertyValue('--sc-accent'); document.body.appendChild(s); const accent = getComputedStyle(s).color; s.remove();
        return { bg: getComputedStyle(t, '::after').backgroundColor, accent, radius: c.borderTopLeftRadius, pad: c.paddingTop, minH: c.minHeight, w: Math.round(r.width), h: Math.round(r.height), cls: t.className }; })`;
      const looks = () => tk.evaluate(`({ bench: ${LOOK}(${BCARD}.shadowRoot.querySelector('.tile')),
        preview: [...${PCARD}.shadowRoot.querySelectorAll('.tile.tile--designed')].map(${LOOK}) })`);
      const allLook = (l, f) => [l.bench, ...l.preview].every(f) && l.preview.length === 3;

      const t0 = await tileSets();
      // The shot above left the toggle selected; the breadcrumb's first crumb clears it.
      check('(the toggle is selected: Tile › Row › Switch)', t0.crumbs === 'Tile › Row › Switch' && t0.current === TOG, JSON.stringify(t0));
      // Pressed with the keyboard: focus must stay in the breadcrumb, on its Tile.
      await tk.evaluate(`(() => { ${WR}.querySelector('.crumbs .crumb').focus(); return 1; })()`);
      await tk.key('Enter', 'Enter', 13);
      await tk.evaluate(settle);
      const t1 = await tileSets();
      check('the breadcrumb\'s first crumb, Tile, selects nothing: the settings are the Tile settings, and the breadcrumb reads Tile',
        t1.crumbs === 'Tile' && t1.current === null && t1.h === 'Tile', JSON.stringify(t1));
      const focusT = await tk.evaluate(`(() => { let a = document.activeElement; const chain = [];
        while (a) { chain.push(a.tagName.toLowerCase() + (a.className && typeof a.className === 'string' ? '.' + a.className.trim().split(/\\s+/).join('.') : ''));
          if (!a.shadowRoot?.activeElement) break; a = a.shadowRoot.activeElement; }
        const c = ${WR}.querySelector('.crumbs .crumb');
        return { inCrumbs: !!a?.closest?.('.crumbs'), onTile: a === c, current: c?.getAttribute('aria-current') ?? null, chain }; })()`);
      check('…pressed with Enter, focus stays on that crumb, which is marked current',
        focusT.inCrumbs && focusT.onTile && focusT.current === 'true', JSON.stringify(focusT));
      check('…Background and Accent (the colour control), Corner radius, Padding, Minimum height, Width in columns',
        JSON.stringify(t1.colours) === '["tile-background:Background","tile-accent:Accent"]' && JSON.stringify(t1.fields) === JSON.stringify(TILE_FIELDS), JSON.stringify(t1));
      check('…and the line that the grid\'s tile size, columns and gap are the editor\'s; no width note', t1.note === NOTE && t1.span === null, JSON.stringify(t1));
      await click(tk, WR, '.outline [data-path="root"]');
      const rootSets = await tk.evaluate(`(() => { const s = ${SET}; return { h: s.querySelector('h4')?.textContent.trim(), dir: s.querySelector('#dz-set-dir')?.value ?? null,
        colours: [...s.querySelectorAll('.colour')].map(c => c.dataset.key) }; })()`);
      check('the outline\'s Tile row still selects the tile\'s own column (Direction, Gap…), which has no Background of its own now',
        rootSets.h === 'Tile · Column' && rootSets.dir === 'column' && rootSets.colours.length === 0, JSON.stringify(rootSets));
      await click(tk, WR, '.crumbs .crumb');

      const L0 = await looks();
      const history = [JSON.stringify(await design(tk))];
      const step = async () => { await settledT(); history.push(JSON.stringify(await design(tk))); };
      const calls0 = (await actuations(tk)).length;

      // Background: a custom hex typed; Accent: the Warning swatch, by keyboard.
      await click(tk, SET, '.colour[data-key="tile-background"] [data-colour="custom"]');
      await setInput(tk, SET, '#dz-set-tile-background-hex', '204060', 'change');
      await step();
      const L1 = await looks();
      check('Background #204060: written to tile.background, and the workbench tile and every preview tile draw it',
        (await design(tk)).tile?.background === '#204060' && allLook(L1, t => t.bg === 'rgb(32, 64, 96)'), JSON.stringify([(await design(tk)).tile, L1]));
      const warnSw = await tk.evaluate(`getComputedStyle(${sw('tile-accent', 'warn')}.querySelector('.sw')).backgroundColor`);
      await tk.evaluate(`(() => { ${sw('tile-accent', 'warn')}.focus(); return 1; })()`);
      await tk.key('Enter', 'Enter', 13);
      await step();
      const L2 = await looks();
      check('Accent Warning by keyboard: tile.accent is the token, and every tile\'s accent is that colour',
        (await design(tk)).tile?.accent === 'warn' && allLook(L2, t => t.accent === warnSw) && L0.bench.accent !== warnSw, JSON.stringify([(await design(tk)).tile, warnSw, L2.bench.accent]));
      // A picker draft on the tile's Background: drawn, never sent, dropped when the picker loses focus.
      const drafted = await tk.evaluate(`(async () => { window.__h0 = ${D}._history.current(); const i = ${SET}.querySelector('#dz-set-tile-background-pick'); i.focus();
        for (const c of ['#405060', '#a01030']) { i.value = c; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 16)); } return 1; })()`)
        .then(async () => { await settledT(); return (await looks()).bench.bg; });
      await tk.evaluate(`(() => { ${SET}.querySelector('#dz-set-tile-background-hex').focus(); return 1; })()`);
      await settledT();
      check('a Background picker dragged with no change draws on the tile, sends nothing, and goes when the picker loses focus',
        drafted === 'rgb(160, 16, 48)' && (await looks()).bench.bg === 'rgb(32, 64, 96)' && (await design(tk)).tile?.background === '#204060'
        && await tk.evaluate(`${D}._history.current() === window.__h0`), JSON.stringify([drafted, (await looks()).bench.bg]));
      await tk.evaluate(`(async () => { const i = ${SET}.querySelector('#dz-set-tile-background-pick');
        for (const c of ['#112233', '#305070']) { i.value = c; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 16)); }
        i.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
      await step();
      check('…and a pick with its change is one edit: #305070', (await design(tk)).tile?.background === '#305070' && (await looks()).bench.bg === 'rgb(48, 80, 112)');

      for (const [key, raw, want, css, f] of [['radius', '20', 20, '20px', (t) => t.radius === '20px'], ['padding', '4', 4, '4px', (t) => t.pad === '4px'],
        ['min_height', '150', 150, '150px', (t) => t.minH === '150px' && t.h >= 150]]) {
        await setInput(tk, SET, `#dz-set-tile-${key}`, raw, 'change');
        await step();
        const L = await looks();
        check(`${key.replace('_', ' ')} ${raw}: tile.${key} is ${want}, and the workbench tile and every preview tile compute ${css}`,
          (await design(tk)).tile?.[key] === want && allLook(L, f), JSON.stringify([(await design(tk)).tile, L]));
      }
      await setInput(tk, SET, '#dz-set-tile-radius', '50.4', 'change');
      await step();
      check('a corner radius past 32 is written as 32 (the field clamps, as Columns does)', (await design(tk)).tile?.radius === 32 && (await looks()).bench.radius === '32px');
      // Clamped to the value already there: the design does not change, so
      // nothing re-renders — the field itself must say 32 again.
      await tk.evaluate(`(() => { window.__h32 = ${D}._history.current(); return 1; })()`);
      await setInput(tk, SET, '#dz-set-tile-radius', '50', 'change');
      await settledT();
      const f32 = await tk.evaluate(`({ field: ${SET}.querySelector('#dz-set-tile-radius').value, same: ${D}._history.current() === window.__h32, radius: ${D}._history.current().tile?.radius })`);
      check('…at 32 already, 50 typed: the field reads 32 again, and no undo step is added', f32.field === '32' && f32.same && f32.radius === 32, JSON.stringify(f32));

      await setInput(tk, SET, '#dz-set-tile-span', '4', 'change');
      await step();
      const s4 = await tileSets();
      check('Width in columns 4 on a card of 3 columns: span 4 is written, and the note says the tile is 3 wide here',
        (await design(tk)).tile?.span === 4 && s4.span === 'This room has 3 columns, so the tile is 3 wide here.'
        && await tk.evaluate(`${SET}.querySelector('#dz-set-tile-span').getAttribute('aria-describedby') === 'dz-set-span-note'`), JSON.stringify([(await design(tk)).tile, s4]));
      const benchNote = () => tk.evaluate(`${WR}.querySelector('.tile-wide')?.textContent.trim() ?? null`);
      check('…and under the workbench tile: on the dashboard it is 3 columns wide', (await benchNote()) === 'On the dashboard this tile is 3 columns wide. See Preview.',
        String(await benchNote()));
      const wideCls = await tk.evaluate(`${WR}.querySelector('.tile-wide')?.className ?? null`);
      check('…a plain note, not the amber warning style (it is information)', wideCls === 'note tile-status tile-wide', String(wideCls));
      /** Each preview tile's width by device, and whether the preview scrolls sideways. */
      const widths = () => tk.evaluate(`(() => { const s = ${PCARD}.shadowRoot; const w = {};
        for (const t of s.querySelectorAll('.tile')) { const d = t.querySelector('[data-d]')?.dataset.d; if (d) w[d] = t.getBoundingClientRect().width; }
        const host = ${PR}.querySelector('.prev-host') ?? ${PV};
        return { w, cols: ${PCARD}._config.columns, over: Math.max(s.querySelector('ha-card').scrollWidth - s.querySelector('ha-card').clientWidth, host.scrollWidth - host.clientWidth),
          pvRight: ${PV}.getBoundingClientRect().right, cardRight: ${PCARD}.getBoundingClientRect().right }; })()`);
      await setInput(tk, SET, '#dz-set-tile-span', '2', 'change');
      await step();
      check('…Width 2 fits, so no note', (await design(tk)).tile?.span === 2 && (await tileSets()).span === null);
      const W2 = await widths();
      check('Width 2: the workbench tile keeps its width, and the line under it says it is 2 columns wide on the dashboard',
        (await looks()).bench.w === L0.bench.w && (await benchNote()) === 'On the dashboard this tile is 2 columns wide. See Preview.', JSON.stringify([(await looks()).bench.w, L0.bench.w, await benchNote()]));
      const ratio = W2.w.pm1 / Math.min(W2.w.pm3, W2.w.una);
      check('…in the preview (two columns) the draft tile is about twice as wide as the others, and nothing scrolls sideways',
        W2.cols === 2 && ratio > 1.9 && ratio < 2.2 && Math.abs(W2.w.pm3 - W2.w.una) < 1 && W2.over <= 0 && W2.cardRight <= W2.pvRight + 0.5, JSON.stringify(W2));
      const caption = () => tk.evaluate(`(() => { const n = ${PR}.querySelector('.prev-wide'); return n ? { text: n.textContent.trim(), cls: n.className,
        shown: n.getClientRects().length > 0, aboveCard: n.getBoundingClientRect().bottom <= ${PCARD}.getBoundingClientRect().top + 0.5 } : null; })()`);
      const cap2 = await caption();
      check('…and a plain caption above the preview says so (not the amber warning style)',
        cap2?.text === 'Eldhús relay shows the width. The others are one column wide for comparison.' && cap2.shown && cap2.aboveCard
        && cap2.cls === 'note prev-wide', JSON.stringify(cap2));
      const named = await tk.evaluate(`(() => { const s = ${PCARD}.shadowRoot; const tiles = [...s.querySelectorAll('.tile')];
        const wide = tiles.filter(t => t.classList.contains('tile-span-2'));
        return { wide: wide.map(t => t.querySelector('[data-d]')?.dataset.d ?? null), names: wide.map(t => t.textContent.includes('Eldhús relay')),
          others: tiles.filter(t => !wide.includes(t)).some(t => t.textContent.includes('Eldhús relay')),
          widest: tiles.reduce((a, t) => (t.getBoundingClientRect().width > (a?.getBoundingClientRect().width ?? 0) ? t : a), null)?.querySelector('[data-d]')?.dataset.d ?? null }; })()`);
      check('…and the device it names is the wide tile (whatever order the card draws them in)',
        JSON.stringify(named.wide) === '["pm1"]' && named.names[0] === true && !named.others && named.widest === 'pm1', JSON.stringify(named));
      if (TILE_SHOT) { await sleep(200); await tk.shot(shotName('-wide')); console.log(`(wide tile screenshot saved to ${shotName('-wide')})`); }
      await setInput(tk, SET, '#dz-set-tile-span', '1', 'change');
      await step();
      const W1 = await widths();
      check('Width back to 1: no line under the tile, and the preview tiles are one width again',
        (await design(tk)).tile?.span === 1 && (await benchNote()) === null && W1.cols === 1
        && Math.max(...Object.values(W1.w)) - Math.min(...Object.values(W1.w)) < 1, JSON.stringify([await benchNote(), W1]));
      check('…and the preview\'s caption is gone', (await caption()) === null, JSON.stringify(await caption()));

      // Shape: the toggle as a round button, a pill, and a switch again.
      await click(tk, WR, `.outline [data-path="${TOG}"]`);
      const shapes = await tk.evaluate(`[...${SET}.querySelector('#dz-set-shape').options].map(o => o.value + ':' + o.textContent.trim())`);
      check('a toggle has Shape: Switch (chosen), Round button, Pill',
        JSON.stringify(shapes) === '["switch:Switch","button:Round button","pill:Pill"]' && (await tk.evaluate(`${SET}.querySelector('#dz-set-shape').value`)) === 'switch', JSON.stringify(shapes));
      const togBox = () => tk.evaluate(`(() => { const t = ${BCARD}.shadowRoot.querySelector('[data-p="${TOG}"]'); const b = t.matches('.dz-toggle') ? t : t.querySelector('.dz-toggle');
        const r = b.getBoundingClientRect(); return { cls: b.className, w: Math.round(r.width), h: Math.round(r.height), text: b.textContent.trim() }; })()`);
      const sw0 = await togBox();
      await setInput(tk, SET, '#dz-set-shape', 'button', 'change');
      await step();
      const btn = await togBox();
      check('Round button: shape is button, and the toggle is drawn round — as wide as it is tall, wider than the switch is tall',
        at(await design(tk), TOG).shape === 'button' && /dz-t-button/.test(btn.cls) && Math.abs(btn.w - btn.h) <= 1 && btn.h > sw0.h, JSON.stringify([sw0, btn]));
      await setInput(tk, SET, '#dz-set-shape', 'pill', 'change');
      await step();
      const pill = await togBox();
      check('Pill: shape is pill, and the toggle is a pill holding its word', at(await design(tk), TOG).shape === 'pill' && /dz-t-pill/.test(pill.cls) && pill.w > pill.h && /\S/.test(pill.text),
        JSON.stringify(pill));
      await setInput(tk, SET, '#dz-set-shape', 'switch', 'change');
      await step();
      const sw1 = await togBox();
      check('Switch again: the shape key is gone, and the toggle is the switch it was', !('shape' in at(await design(tk), TOG)) && sw1.w === sw0.w && sw1.h === sw0.h && !/dz-t-/.test(sw1.cls),
        JSON.stringify(sw1));

      // Undo walks every step back, one at a time.
      let walked = true;
      const steps = history.length - 1;
      for (let i = history.length - 2; i >= 0; i--) {
        await click(tk, R, '.undo'); await settledT();
        if (JSON.stringify(await design(tk)) !== history[i]) { walked = false; break; }
      }
      check(`undo walks all ${steps} steps back, one per edit, to the design as it was opened`, walked && steps === 13, `${steps} steps`);
      const Lb = await looks();
      check('…and the tiles are drawn as they were', JSON.stringify(Lb) === JSON.stringify(L0), JSON.stringify([Lb.bench, L0.bench]));

      // Live controls: a Round button toggle on the preview.
      await setInput(tk, SET, '#dz-set-shape', 'button', 'change');
      await settledT();
      const pvBtn = `${PCARD}.shadowRoot.querySelector('[data-d="pm1"] .dz-toggle')`;
      check('(the preview draws it as a round button too)', await tk.evaluate(`${pvBtn}.classList.contains('dz-t-button')`));
      await tk.clickAt(await centre(tk, pvBtn));
      await tk.evaluate(settle);
      check('Live controls off: a click on the preview\'s round button sends nothing', (await actuations(tk)).length === calls0 && calls0 === 0, JSON.stringify(await actuations(tk)));
      await tk.evaluate(`(() => { ${PR}.querySelector('#dz-live').click(); return 1; })()`);
      await tk.evaluate(settle);
      await tk.clickAt(await centre(tk, pvBtn));
      await tk.evaluate(settle);
      const liveCalls = await actuations(tk);
      check('Live controls on: one click on it is one call', liveCalls.length === 1 && liveCalls[0].domain === 'switch' && /^turn_(on|off)$/.test(liveCalls[0].service), JSON.stringify(liveCalls));
      await tk.evaluate(`(() => { ${PR}.querySelector('#dz-live').click(); return 1; })()`);
      await tk.evaluate(settle);
      check('the workbench card stayed inert through all of it', await tk.evaluate(`${BCARD}.inert === true`));
      check('no uncaught exception on the page', tk.errors.length === 0, JSON.stringify(tk.errors));
    }
    await tk.close();

    // Thickness: a dimmer design's slider.
    const th = await newPage('dist', tileCfg);
    await openDesigner(th);
    await click(th, R, '.dash .row[data-id="dimmir"] .open');
    await sleep(300); await th.evaluate(settle);
    await click(th, WR, `.outline [data-path="${SLD}"]`);
    {
      const settledH = async () => { await th.evaluate(settle); await sleep(200); await th.evaluate(settle); };
      const opts = await th.evaluate(`[...${SET}.querySelector('#dz-set-thickness').options].map(o => o.value + ':' + o.textContent.trim())`);
      check('a slider has Thickness: Default (chosen), Thin, Medium, Thick',
        JSON.stringify(opts) === '[":Default","s:Thin","m:Medium","l:Thick"]' && (await th.evaluate(`${SET}.querySelector('#dz-set-thickness').value`)) === '', JSON.stringify(opts));
      const slider = () => th.evaluate(`(() => { const e = ${BCARD}.shadowRoot.querySelector('[data-p="${SLD}"]'); const s = e.matches('.dz-slider') ? e : e.querySelector('.dz-slider');
        return { cls: s.className, h: Math.round(s.getBoundingClientRect().height) }; })()`);
      const before = JSON.stringify(await design(th));
      const s0 = await slider();
      const seen = {};
      for (const v of ['s', 'm', 'l']) {
        await setInput(th, SET, '#dz-set-thickness', v, 'change');
        await settledH();
        seen[v] = { node: (await design(th)).root.children[1].thickness, ...(await slider()) };
      }
      check('Thin, Medium, Thick: written, and the slider is drawn 12, 18 and 24 px thick',
        seen.s.node === 's' && seen.s.h === 12 && seen.m.node === 'm' && seen.m.h === 18 && seen.l.node === 'l' && seen.l.h === 24, JSON.stringify([s0, seen]));
      await setInput(th, SET, '#dz-set-thickness', '', 'change');
      await settledH();
      check('Default takes the key away: the design and the slider are as they were',
        JSON.stringify(await design(th)) === before && JSON.stringify(await slider()) === JSON.stringify(s0), JSON.stringify([await slider(), s0]));
      for (let i = 0; i < 4; i++) { await click(th, R, '.undo'); await settledH(); }
      check('…and four undos walk back through Thick, Medium, Thin to the opened design', JSON.stringify(await design(th)) === before);
      check('nothing on this page made a service call', (await actuations(th)).length === 0, JSON.stringify(await actuations(th)));
    }
    await th.close();
    const tp = await newPage('dist', tileCfg, [412, 915]);
    await tp.phone();
    await openTile(tp);
    await chooseTab(tp, 'settings');
    await sleep(200); await tp.evaluate(settle);
    if (TILE_SHOT) { await tp.shot(shotName('-phone')); console.log(`(phone tile screenshot saved to ${shotName('-phone')})`); }
    const phoneTile = () => tp.evaluate(`(() => { const s = ${SET}; const host = ${WR}.querySelector('hdd-dz-settings');
      const all = [...s.querySelectorAll('.swatch, input, .note')].filter(e => e.getClientRects().length);
      return { shown: host.getClientRects().length > 0, h: s.querySelector('h4')?.textContent.trim() ?? null,
        fields: ['radius', 'padding', 'min_height', 'span'].every(k => !!s.querySelector('#dz-set-tile-' + k)), colours: s.querySelectorAll('.colour').length,
        right: Math.max(...all.map(e => e.getBoundingClientRect().right)), vw: innerWidth, hostOver: host.scrollWidth - host.clientWidth,
        pageOver: document.documentElement.scrollWidth - innerWidth, tab: ${WR}.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tab ?? null }; })()`);
    const pt1 = await phoneTile();
    check('phone: with no part selected, the Settings tab shows the Tile settings, all of it within the screen',
      pt1.shown && pt1.h === 'Tile' && pt1.fields && pt1.colours === 2 && pt1.tab === 'settings' && pt1.right <= pt1.vw + 0.5 && pt1.hostOver <= 0 && pt1.pageOver <= 0, JSON.stringify(pt1));
    await chooseTab(tp, 'outline');
    await click(tp, WR, `.outline [data-path="${TOG}"]`);
    await chooseTab(tp, 'settings');
    await sleep(200); await tp.evaluate(settle);
    if (TILE_SHOT) { await tp.shot(shotName('-phone-toggle')); console.log(`(phone toggle screenshot saved to ${shotName('-phone-toggle')})`); }
    check('phone: a toggle\'s settings have Shape', await tp.evaluate(`!!${SET}.querySelector('#dz-set-shape')`));
    await tp.touch.tap(await centre(tp, `${WR}.querySelector('.crumbs .crumb')`));
    await tp.evaluate(settle);
    const pt2 = await phoneTile();
    check('phone: a tap on the breadcrumb\'s Tile shows the Tile settings, on the Settings tab', pt2.shown && pt2.h === 'Tile' && pt2.tab === 'settings', JSON.stringify(pt2));
    await setInput(tp, SET, '#dz-set-tile-radius', '24', 'change');
    check('…where a setting works as on the desktop', (await design(tp)).tile?.radius === 24
      && (await tp.evaluate(`getComputedStyle(${BCARD}.shadowRoot.querySelector('.tile')).borderTopLeftRadius`)) === '24px');
    await setInput(tp, SET, '#dz-set-tile-span', '2', 'change');
    await sleep(200); await tp.evaluate(settle);
    const pnote = await tp.evaluate(`(() => { const n = ${WR}.querySelector('.tile-wide'); if (!n) return null; const r = n.getBoundingClientRect();
      return { text: n.textContent.trim(), left: r.left, right: r.right, w: r.width, vw: innerWidth, pageOver: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('phone: Width 2 puts the line under the tile, within the screen',
      pnote?.text === 'On the dashboard this tile is 2 columns wide. See Preview.' && pnote.w > 0 && pnote.left >= 0 && pnote.right <= pnote.vw + 0.5 && pnote.pageOver <= 0, JSON.stringify(pnote));
    await chooseTab(tp, 'preview');
    await sleep(200); await tp.evaluate(settle);
    const pcap = await tp.evaluate(`(() => { const n = ${PR}.querySelector('.prev-wide'); if (!n) return null; const r = n.getBoundingClientRect();
      return { text: n.textContent.trim(), left: r.left, right: r.right, w: r.width, vw: innerWidth, pageOver: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('phone: on the Preview tab the caption is shown within the screen',
      pcap?.text === 'Eldhús relay shows the width. The others are one column wide for comparison.' && pcap.w > 0 && pcap.left >= 0
      && pcap.right <= pcap.vw + 0.5 && pcap.pageOver <= 0, JSON.stringify(pcap));
    check('…and nothing on the phone page made a service call', (await actuations(tp)).length === 0);
    await tp.close();
  }

  section('a design\'s colour that is not a colour: drawn as none, fetched never; a root background from YAML can be cleared');
  {
    // Invalid designs open as they are. Their colours are CSS-shaped strings
    // pointing at same-origin probe paths on this test page; request
    // interception records any request for them (and answers it here).
    const probeCfg = { ...CONFIG, designs: {
      probe: { name: 'Prófun', applies_to: ['relay'], tile: { background: 'url(/probe-tile)' }, root: { type: 'column', children: [
        { type: 'text', source: 'name', style: { color: 'url(/probe-part)' } }, { type: 'toggle', role: 'state' }] } },
      einn: { name: 'Einn litur', applies_to: ['relay'], tile: { background: 'url(/probe-one)' }, root: { type: 'column', children: [
        { type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] } },
      rotbak: { name: 'Rótarbakgrunnur', applies_to: ['relay'], root: { type: 'column', style: { background: '#123456', gap: 4 }, children: [
        { type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] } } } };
    const pp = await newPage('dist', probeCfg);
    const probes = [];
    pp.on('Fetch.requestPaused', (params) => {
      probes.push(new URL(params.request.url).pathname);
      void pp.S('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 204, responseHeaders: [] }).catch(() => {});
    });
    await pp.S('Fetch.enable', { patterns: [{ urlPattern: '*/probe-*' }] });
    await pp.evaluate(`fetch('/probe-control').then(() => 1, () => 0)`);
    await sleep(100);
    check('(control: a request for a probe path is seen by the interception, so the checks below can fail)', probes.includes('/probe-control'), JSON.stringify(probes));
    /** Every inline style in the designer (its shadow roots, the cards inside them included) holding `url(`. */
    const INLINE_URLS = `(() => { const out = []; const walk = (root) => { for (const el of root.querySelectorAll('*')) {
      const s = el.getAttribute('style'); if (s && /url\\(/i.test(s)) out.push(el.tagName.toLowerCase() + ': ' + s); if (el.shadowRoot) walk(el.shadowRoot); } };
      if (${D}) walk(${D}.shadowRoot); return out; })()`;
    const swatchOf = (key) => pp.evaluate(`(() => { const c = ${SET}.querySelector('.colour[data-key="${key}"]'); if (!c) return null;
      const s = c.querySelector('[data-colour="custom"] .sw'); const cs = getComputedStyle(s);
      return { bgImage: cs.backgroundImage, bg: cs.backgroundColor, hex: c.querySelector('input[type="text"]')?.value ?? null,
        pick: c.querySelector('input[type="color"]')?.value ?? null, err: c.querySelector('.colour-error')?.textContent.trim() ?? null,
        errShown: !!c.querySelector('.colour-error') && !c.querySelector('.colour-error').hidden }; })()`);
    await openDesigner(pp);
    await click(pp, R, '.dash .row[data-id="probe"] .open');
    await sleep(500); await pp.evaluate(settle);
    const REASON = 'Use a theme colour or a hex colour such as #38d9c0.';
    const tb = await swatchOf('tile-background');
    check('a design whose tile background is url(/probe-tile) opens; its Tile settings show it in the hex field with the reason',
      tb?.hex === 'url(/probe-tile)' && tb.errShown && tb.err === REASON, JSON.stringify(tb));
    check('…its swatch draws no colour and no image, and the picker starts from a colour', tb?.bgImage === 'none' && tb.bg === 'rgba(0, 0, 0, 0)' && /^#[0-9a-f]{6}$/.test(tb.pick), JSON.stringify(tb));
    await sleep(300);
    check('…no request for /probe-tile was made', !probes.includes('/probe-tile'), JSON.stringify(probes));
    check('…and no inline style in the designer holds url(', (await pp.evaluate(INLINE_URLS)).length === 0, JSON.stringify(await pp.evaluate(INLINE_URLS)));
    await click(pp, WR, '.outline [data-path="root.children.0"]');
    await sleep(300); await pp.evaluate(settle);
    const pc = await swatchOf('color');
    check('the part whose colour is url(/probe-part), selected: the same — the text with the reason, a swatch of no colour',
      pc?.hex === 'url(/probe-part)' && pc.errShown && pc.err === REASON && pc.bgImage === 'none' && pc.bg === 'rgba(0, 0, 0, 0)', JSON.stringify(pc));
    await sleep(300);
    check('…no request for /probe-part (nor /probe-tile) was made', !probes.includes('/probe-part') && !probes.includes('/probe-tile'), JSON.stringify(probes));
    check('…and still no inline style in the designer holds url(', (await pp.evaluate(INLINE_URLS)).length === 0, JSON.stringify(await pp.evaluate(INLINE_URLS)));
    check('nothing on this page made a service call', (await actuations(pp)).length === 0);
    check('no uncaught exception on the page', pp.errors.length === 0, JSON.stringify(pp.errors));
    await pp.close();

    // One such colour: typing a hex over it replaces it.
    const p1 = await newPage('dist', probeCfg);
    const probes1 = [];
    p1.on('Fetch.requestPaused', (params) => {
      probes1.push(new URL(params.request.url).pathname);
      void p1.S('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 204, responseHeaders: [] }).catch(() => {});
    });
    await p1.S('Fetch.enable', { patterns: [{ urlPattern: '*/probe-*' }] });
    await openDesigner(p1);
    await click(p1, R, '.dash .row[data-id="einn"] .open');
    await sleep(500); await p1.evaluate(settle);
    await setInput(p1, SET, '#dz-set-tile-background-hex', '#204060', 'change');
    await sleep(200); await p1.evaluate(settle);
    const fixed = await p1.evaluate(`(() => { const c = ${SET}.querySelector('.colour[data-key="tile-background"]'); const e = c.querySelector('.colour-error');
      return { bg: getComputedStyle(c.querySelector('[data-colour="custom"] .sw')).backgroundColor, errShown: !e.hidden && !!e.textContent.trim() }; })()`);
    check('a design with one such colour: typing a hex over it replaces it — written, drawn on the swatch, the reason gone, nothing fetched',
      (await design(p1)).tile?.background === '#204060' && fixed.bg === 'rgb(32, 64, 96)' && !fixed.errShown && probes1.length === 0,
      JSON.stringify([(await design(p1)).tile, fixed, probes1]));
    await p1.close();

    // A root background written in YAML: offered while it is there, so it can be cleared.
    const rb = await newPage('dist', probeCfg);
    await openDesigner(rb);
    await click(rb, R, '.dash .row[data-id="rotbak"] .open');
    await sleep(300); await rb.evaluate(settle);
    await click(rb, WR, '.outline [data-path="root"]');
    const rootCols = () => rb.evaluate(`[...${SET}.querySelectorAll('.colour')].map(c => c.dataset.key)`);
    check('the tile\'s own column with a background from YAML has Background', JSON.stringify(await rootCols()) === '["background"]', JSON.stringify(await rootCols()));
    await click(rb, SET, '.colour[data-key="background"] [data-colour=""]');
    await sleep(200); await rb.evaluate(settle);
    const rootAfter = (await design(rb)).root;
    check('…Theme default clears it (the other style keys kept), and then Background is gone',
      !('background' in (rootAfter.style ?? {})) && rootAfter.style?.gap === 4 && (await rootCols()).length === 0, JSON.stringify([rootAfter.style, await rootCols()]));
    check('nothing on this page made a service call', (await actuations(rb)).length === 0);
    await rb.close();
  }

  {
  section('crossing 700 px in place: the same workbench and preview, the selection, the device and a typed name kept');
  const rz = await newPage('dist');
  await openDesigner(rz);
  await click(rz, R, '.new-design');
  await setInput(rz, R, '#dz-new-name', 'Snúningur');
  await click(rz, R, '.pill[data-kind="relay"]');
  await click(rz, R, '.create');
  await sleep(300); await rz.evaluate(settle);
  const settledR = async () => { await rz.evaluate(settle); await sleep(250); await rz.evaluate(settle); };
  await rz.evaluate(`(() => { const s = ${WR}.querySelector('#dz-device'); s.value = 'pm2'; s.dispatchEvent(new Event('change')); return 1; })()`);
  await settledR();
  await click(rz, WR, '.outline [data-path="root.children.0.children.0"]');
  await rz.evaluate(`(() => { const i = ${R}.querySelector('.name-input'); i.value = 'Snúningur í stofu'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
  await click(rz, PR, '#dz-live');
  await rz.evaluate(`(() => { window.__wb0 = ${WB}; window.__pv0 = ${PV}; return 1; })()`);
  const now = () => rz.evaluate(`({ narrow: ${R}.querySelector('dialog').classList.contains('narrow'), sameWb: ${WB} === window.__wb0, samePv: ${PV} === window.__pv0,
    sel: ${WR}.querySelector('hdd-dz-settings').path, current: ${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path ?? null,
    device: ${WR}.querySelector('#dz-device').value, bench: ${BCARD}?._config.devices.join() ?? null,
    name: ${R}.querySelector('.name-input').value, live: ${PR}.querySelector('#dz-live').checked, inert: ${PCARD}?.inert ?? null })`);
  const r0 = await now();
  check('(at 1280: the Stofa relay chosen, the name part selected, a name typed but not committed, Live controls on)',
    !r0.narrow && r0.sel === 'root.children.0.children.0' && r0.device === 'pm2' && r0.bench === 'pm2' && r0.name === 'Snúningur í stofu' && r0.live && r0.inert === false, JSON.stringify(r0));
  await rz.S('Emulation.setDeviceMetricsOverride', { width: 600, height: 800, deviceScaleFactor: DPR, mobile: false });
  await settledR();
  const r1 = await now();
  check('resized to 600 px: the phone layout, with the same workbench and preview elements', r1.narrow && r1.sameWb && r1.samePv, JSON.stringify(r1));
  check('…the selection, the chosen device (on the tile too) and the typed name are kept',
    r1.sel === r0.sel && r1.current === r0.sel && r1.device === 'pm2' && r1.bench === 'pm2' && r1.name === 'Snúningur í stofu', JSON.stringify(r1));
  check('…and Live controls went off with the preview hidden behind the Parts tab', !r1.live && r1.inert === true, JSON.stringify(r1));
  await click(rz, WR, '[role="tab"][data-tab="settings"]');
  const rset = await rz.evaluate(`({ shown: ${WR}.querySelector('hdd-dz-settings').getClientRects().length > 0, h: ${SET}.querySelector('h4')?.textContent.trim() ?? null,
    source: ${SET}.querySelector('#dz-set-source')?.value ?? null })`);
  check('…the Settings tab shows that part\'s settings', rset.shown && rset.h === 'Name' && rset.source === 'name', JSON.stringify(rset));
  await rz.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: DPR, mobile: false });
  await settledR();
  const r2 = await now();
  check('back at 1280 px: the desktop layout, the same elements, the selection, the device and the typed name',
    !r2.narrow && r2.sameWb && r2.samePv && r2.sel === r0.sel && r2.device === 'pm2' && r2.bench === 'pm2' && r2.name === 'Snúningur í stofu', JSON.stringify(r2));
  const order = await rz.evaluate(`[...${R}.querySelector('.frame .frame').children].map(e => e.tagName.toLowerCase() + (e.className ? '.' + e.className : ''))`);
  check('…and the edit view is h2, header, main, as before', JSON.stringify(order) === '["h2.sr","header","main.edit"]', JSON.stringify(order));
  check('nothing on this page made a service call', (await actuations(rz)).length === 0, JSON.stringify(await actuations(rz)));
  check('no uncaught exception on the page', rz.errors.length === 0, JSON.stringify(rz.errors));
  await rz.close();
  }

  section('layout at 900 px: stacked');
  const n = await newPage('dist', CONFIG, [900, 800]);
  await openDesigner(n);
  await click(n, R, '.new-design');
  await setInput(n, R, '#dz-new-name', 'Mjór');
  await click(n, R, '.pill[data-kind="relay"]');
  await click(n, R, '.create');
  await sleep(300); await n.evaluate(settle);
  const nl = await n.evaluate(`(() => { const r = (el) => el.getBoundingClientRect(); const wb = r(${WB}), pv = r(${PV});
    const w = ${R}.querySelector('.workbench');
    return { wbB: wb.bottom, pvT: pv.top, wbR: wb.right, pvR: pv.right, vw: innerWidth, overflow: w.scrollWidth - w.clientWidth }; })()`);
  check('the preview sits below the workbench, and nothing is wider than the screen',
    nl.pvT >= nl.wbB - 0.5 && nl.wbR <= nl.vw + 0.5 && nl.pvR <= nl.vw + 0.5 && nl.overflow <= 0, JSON.stringify(nl));
  const kr900 = await n.evaluate(KEY_RECTS);
  keyRectsCheck(900, kr900);
  check('no service call with Live controls off', (await actuations(n)).length === 0);
  await n.close();

  section('layout at 720 px: just above the phone layout');
  const b7 = await newPage('dist', CONFIG, [720, 800]);
  await openDesigner(b7);
  await click(b7, R, '.new-design');
  await setInput(b7, R, '#dz-new-name', 'Breidd');
  await click(b7, R, '.pill[data-kind="relay"]');
  await click(b7, R, '.create');
  await sleep(300); await b7.evaluate(settle);
  const kr720 = await b7.evaluate(KEY_RECTS);
  keyRectsCheck(720, kr720);
  await b7.close();

  section('a phone on its side (915 × 412): wide but short, so the phone layout');
  const ls = await newPage('dist', CONFIG, [915, 412]);
  await ls.phone();
  await openDesigner(ls);
  await click(ls, R, '.new-design');
  await setInput(ls, R, '#dz-new-name', 'Á hlið');
  await click(ls, R, '.pill[data-kind="relay"]');
  await click(ls, R, '.create');
  await sleep(300); await ls.evaluate(settle);
  const land = await ls.evaluate(`({ vw: innerWidth, vh: innerHeight, narrow: ${R}.querySelector('dialog').classList.contains('narrow'),
    tabs: ${WR}.querySelectorAll('[role="tablist"] [role="tab"]').length, more: !!${R}.querySelector('header .more'), wbNarrow: ${WB}.hasAttribute('narrow') })`);
  check('915 × 412: the dialog takes the phone layout — the two-line bar and the tab strip',
    land.vw === 915 && land.vh === 412 && land.narrow && land.tabs === 4 && land.more && land.wbNarrow, JSON.stringify(land));
  check('…and nothing on it made a service call', (await actuations(ls)).length === 0);
  await ls.close();

  section('a keyboard that shrinks the page while a field has focus: the layout stays wide');
  const kb = await newPage('dist', CONFIG, [1280, 800]);
  await openDesigner(kb);
  await click(kb, R, '.new-design');
  await setInput(kb, R, '#dz-new-name', 'Lyklaborð');
  await click(kb, R, '.pill[data-kind="relay"]');
  await click(kb, R, '.create');
  await sleep(300); await kb.evaluate(settle);
  await kb.evaluate(`${R}.querySelector('.name-input').focus()`);
  await kb.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 420, deviceScaleFactor: DPR, mobile: false });
  await sleep(300); await kb.evaluate(settle);
  const kbs = await kb.evaluate(`({ vh: innerHeight, narrow: ${R}.querySelector('dialog').classList.contains('narrow'), tabs: !!${WR}.querySelector('[role="tablist"]'),
    focus: ${DEEP}?.classList.contains('name-input') ?? false, inside: ${FOCUS_IN} })`);
  check('1280 × 800, the name field focused, the page shrunk to 1280 × 420: still the wide layout, focus still in the field',
    kbs.vh === 420 && !kbs.narrow && !kbs.tabs && kbs.focus && kbs.inside, JSON.stringify(kbs));
  await kb.evaluate(`${R}.querySelector('.name-input').blur()`);
  await kb.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 400, deviceScaleFactor: DPR, mobile: false });
  await sleep(300); await kb.evaluate(settle);
  check('…and with nothing focused a shorter height at that width still does not count (the tallest seen does)',
    !(await kb.evaluate(`${R}.querySelector('dialog').classList.contains('narrow')`)));
  await kb.close();

  section('phone (412 × 915, touch): Use on before the first publish, its Publish button; Use on opens after the first publish only');
  const uo = await newPage('dist', CONFIG, [412, 915]);
  await uo.phone();
  await openDesigner(uo);
  await click(uo, R, '.new-design');
  await setInput(uo, R, '#dz-new-name', 'Notað á');
  await click(uo, R, '.pill[data-kind="relay"]');
  await click(uo, R, '.create');
  await sleep(300); await uo.evaluate(settle);
  const uid = await text(uo, R, 'header .id');
  await uo.touch.tap(await centre(uo, `${R}.querySelector('.useon-btn')`));
  await uo.evaluate(settle);
  const uoP = await uo.evaluate(`(() => { const u = ${R}.querySelector('.useon'); if (!u) return null; const r = u.getBoundingClientRect(); const b = u.querySelector('.useon-publish').getBoundingClientRect();
    return { text: u.querySelector('.useon-why')?.textContent.trim() ?? null, left: r.left, right: r.right, vw: innerWidth, btnIn: b.left >= 0 && b.right <= innerWidth && b.width > 0 }; })()`);
  check('a tap on Use on while unpublished opens its panel under the bar, within the screen, with the sentence and Publish',
    uoP?.text === 'Publish first to choose where it is used.' && uoP.left >= 0 && uoP.right <= uoP.vw + 0.5 && uoP.btnIn, JSON.stringify(uoP));
  await uo.touch.tap(await centre(uo, `${R}.querySelector('.useon .useon-publish')`));
  await sleep(300); await uo.evaluate(settle);
  const uoCfg = await lastConfig(uo);
  const uoAfter = await uo.evaluate(`({ checks: ${R}.querySelectorAll('.useon .check').length, why: !!${R}.querySelector('.useon .useon-why'),
    unpub: !!${R}.querySelector('.unpublish'), toast: ${R}.querySelector('.toast-text')?.textContent.trim() ?? null, inside: ${FOCUS_IN} })`);
  check('…its Publish publishes as the bar\'s does: the design in the editor\'s config, Unpublish in the bar, the same toast',
    !!uid && !!uoCfg?.designs?.[uid] && uoAfter.unpub && uoAfter.toast === 'Published. Choose where it is used with Use on, then press Save in the card editor.',
    JSON.stringify({ designs: Object.keys(uoCfg?.designs ?? {}), uoAfter }));
  check('…and the panel then shows its choices (the first publish keeps it open), focus inside the designer',
    uoAfter.checks >= 4 && !uoAfter.why && uoAfter.inside, JSON.stringify(uoAfter));
  await uo.key('Escape', 'Escape', 27);
  await uo.evaluate(settle);
  await setInput(uo, R, '.name-input', 'Notað á 2', 'change');
  await uo.evaluate(settle);
  check('(a rename makes the published copy differ: Update published copy shows)', await uo.evaluate(`!!${R}.querySelector('.update')`));
  await uo.touch.tap(await centre(uo, `${R}.querySelector('.update')`));
  await sleep(300); await uo.evaluate(settle);
  check('Update published copy does not open Use on', await uo.evaluate(`!${R}.querySelector('.useon') && ${R}.querySelector('.useon-btn').getAttribute('aria-expanded') === 'false'`)
    && (await lastConfig(uo))?.designs?.[uid]?.name === 'Notað á 2', JSON.stringify([uid, (await lastConfig(uo))?.designs]));
  await setInput(uo, R, '.name-input', 'Notað á 3', 'change');
  await uo.evaluate(settle);
  await uo.touch.tap(await centre(uo, `${R}.querySelector('.update')`));
  await sleep(300); await uo.evaluate(settle);
  check('…nor does a later one', await uo.evaluate(`!${R}.querySelector('.useon')`) && (await lastConfig(uo))?.designs?.[uid]?.name === 'Notað á 3');
  check('…and nothing on this page made a service call', (await actuations(uo)).length === 0);
  await uo.close();

  {
  // ── the layout view ──
  // Every page above remembered the switch as off, so their tiles were measured
  // at the real spacing. Here the same design is made twice — with the view off
  // (the outline selects where parts go) and with it on (slots do) — and what
  // is saved, published and saved by a forced close must be the same JSON.
  section('layout view: the stored design never carries its spacing (made with the view off, then on)');
  const lvDesign = { name: 'Uppsetning', applies_to: ['relay'], root: { type: 'column', children: [
    { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
    { type: 'grid', columns: 2, children: [{ type: 'value', role: 'power' }] },
    { type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }] }] } };
  const lvCfg = { ...CONFIG, designs: { uppsetning: lvDesign } };
  const LROW = 'root.children.0', LGRID = 'root.children.1', LEACH = 'root.children.2';
  const storedOf = (pg) => pg.evaluate(`(() => { const d = (window.__userData.ha_device_dashboard_designs?.designs ?? []).find(x => x.id === 'uppsetning');
    return d ? JSON.stringify(d.design) : null; })()`);
  const publishedOf = async (pg) => JSON.stringify((await lastConfig(pg))?.designs?.uppsetning ?? null);
  const openLv = async (pg, where = '.dash') => { await click(pg, R, `${where} .row[data-id="uppsetning"] .open`); await sleep(300); await pg.evaluate(settle); await sleep(200); await pg.evaluate(settle); };
  const clickPart = async (pg, id) => { await pg.clickAt(await centre(pg, `${WR}.querySelector('[data-part="${id}"]')`)); await pg.evaluate(settle); await sleep(100); await pg.evaluate(settle); };
  const reopen = async (pg) => {
    await pg.evaluate(`(async () => { const ed = window.__ed; document.body.appendChild(ed); await ed.updateComplete;
      ed._tab = 'design'; ed.requestUpdate(); await ed.updateComplete; await new Promise(r => setTimeout(r, 300)); return 1; })()`);
    return openDesigner(pg);
  };

  // With the view off: the outline picks the place.
  const lo = await newPage('dist', lvCfg);
  await openDesigner(lo);
  await openLv(lo);
  check('(with the switch remembered off: no outlines, no slots, no layout line, and the tile draws the design as it is)',
    await lo.evaluate(`!${WR}.querySelector('#dz-layout').checked && !${WR}.querySelector('.lm, .slot, .layout-note')
      && JSON.stringify(${BCARD}._config.designs.__draft) === JSON.stringify(${WB}.design)`));
  await click(lo, WR, `.outline [data-path="${LROW}"]`);
  await clickPart(lo, 'room');
  await clickPart(lo, 'value-power');
  await click(lo, R, '.save'); await lo.evaluate(settle);
  const off1 = await storedOf(lo);
  // Already on the dashboard, so its new version is published by Update published copy.
  await click(lo, R, '.update'); await sleep(200); await lo.evaluate(settle);
  const off2 = await publishedOf(lo);
  await click(lo, WR, '.outline [data-path="root"]');
  await clickPart(lo, 'name');
  await lo.evaluate('(() => { window.__ed.remove(); return 1; })()');
  await sleep(400);
  const off3 = await storedOf(lo);
  check('(view off: saved, published and force-closed copies were stored)', !!off1 && off2 === off1 && !!off3 && off1 !== off3, JSON.stringify([off1, off2, off3]));
  check('(view off: nothing on this page made a service call)', (await actuations(lo)).length === 0);
  await lo.close();

  // With the view on: nothing remembered, so the switch is on.
  const lv = await newPage('dist', lvCfg, [1280, 800], false, 'module', 'unset');
  await openDesigner(lv);
  await openLv(lv);
  const lvState = await lv.evaluate(`(() => { const draft = JSON.stringify(${BCARD}._config.designs.__draft); const real = JSON.stringify(${WB}.design);
    return { on: ${WR}.querySelector('#dz-layout').checked, label: ${WR}.querySelector('.layout-switch')?.textContent.trim(),
      inPicker: !!${WR}.querySelector('.picker #dz-layout'), note: ${WR}.querySelector('.layout-note')?.textContent.trim() ?? null,
      standIns: (draft.match(/"text":"\\+"/g) ?? []).length, realStandIns: (real.match(/"text":"\\+"/g) ?? []).length,
      rowPad: ${BCARD}._config.designs.__draft.root.children[0].style?.padding ?? null, realRowStyle: ${WB}.design.root.children[0].style ?? null,
      device: ${BCARD}._config.devices.join() }; })()`);
  check('with no choice remembered, "Show layout" (beside the device picker) is on', lvState.on && lvState.label === 'Show layout' && lvState.inPicker, JSON.stringify(lvState));
  check('…the line under the tile says what it does', lvState.note === 'Layout view adds space between parts. Preview shows the real tile.', JSON.stringify(lvState.note));
  check('…the tile draws a spaced-out copy (a stand-in at the end of each of the four containers, padding 6) and the design itself has neither',
    lvState.standIns === 4 && lvState.realStandIns === 0 && lvState.rowPad === 6 && lvState.realRowStyle === null && lvState.device === 'pm3', JSON.stringify(lvState));
  const lvMarks = await lv.evaluate(`[...${WR}.querySelectorAll('.overlay .lm')].map(m => [m.dataset.path, m.textContent.trim(), m.getAttribute('aria-hidden')])`);
  check('outlines with labels: Column (the tile), Row, Grid · 2, and Per channel once per repeat (two on the 2PM), hidden from screen readers',
    JSON.stringify(lvMarks.map(m => m[1]).sort()) === JSON.stringify(['Column', 'Grid · 2', 'Per channel', 'Per channel', 'Row'])
    && lvMarks.every(m => m[2] === 'true'), JSON.stringify(lvMarks));
  const lvSlots = () => lv.evaluate(`[...${WR}.querySelectorAll('.overlay .slot')].map(b => { const r = b.getBoundingClientRect();
    return { parent: b.dataset.parent, index: Number(b.dataset.index), name: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), x: r.x, y: r.y, w: r.width, h: r.height }; })`);
  const s0 = await lvSlots();
  check('a slot per container drawn, named for its place: a new line, the end of the Row, of the Grid, and of each channel\'s repeat',
    JSON.stringify(s0.map(s => s.name).sort()) === JSON.stringify(['Add a new line', 'Add at the end of Grid · 2', 'Add at the end of Per channel, each channel',
      'Add at the end of Per channel, each channel', 'Add at the end of Row'])
    && s0.every(s => s.w >= 24 && s.h >= 24 && s.pressed === 'false'), JSON.stringify(s0));
  const rowSlot0 = s0.find(s => s.parent === LROW);
  const swR = (await rectsOf(lv, `${LROW}.children.1`))[0];
  check('…the Row\'s slot is at its right end, after the switch, at the end of its children (index 2)',
    !!rowSlot0 && !!swR && rowSlot0.x >= swR.x + swR.w - 0.5 && rowSlot0.index === 2, JSON.stringify({ rowSlot0, swR }));
  const rootSlot0 = s0.find(s => s.parent === 'root');
  const tileR = await centre(lv, `${WR}.querySelector('.tile-wrap')`);
  const eachBottom = Math.max(...(await rectsOf(lv, LEACH)).map(r => r.y + r.h));
  const rootR = (await rectsOf(lv, 'root'))[0];
  check('…the new line\'s slot spans the tile\'s own column, under everything in it', !!rootSlot0 && !!rootR && Math.abs(rootSlot0.w - rootR.w) <= 1
    && Math.abs(rootSlot0.x - rootR.x) <= 1 && rootSlot0.y + rootSlot0.h <= tileR.b + 0.5 && rootSlot0.y >= eachBottom - 0.5, JSON.stringify({ rootSlot0, rootR, tileR, eachBottom }));
  const standInsDrawn = await lv.evaluate(`${BCARD}.designRects().filter(r => r.path === '${LROW}.children.2').length`);
  await lv.clickAt({ x: rowSlot0.x + rowSlot0.w / 2, y: rowSlot0.y + rowSlot0.h / 2 });
  await lv.evaluate(settle);
  const s1 = await lvSlots();
  check('a click on the Row\'s slot chooses it (pressed), and selects nothing', standInsDrawn === 1
    && s1.find(s => s.parent === LROW)?.pressed === 'true' && s1.filter(s => s.pressed === 'true').length === 1
    && !(await lv.evaluate(`${WR}.querySelector('.overlay .sel')`)), JSON.stringify(s1));
  await clickPart(lv, 'room');
  await clickPart(lv, 'value-power');
  const lvD1 = await design(lv);
  check('two palette taps fill the Row in order: Room, then Power value after it', JSON.stringify(kinds({ root: lvD1.root.children[0] })) === '["text:name","toggle:state","text:area","value:power"]',
    JSON.stringify(lvD1.root.children[0]));
  check('…the slot stays chosen, moved along to the Row\'s new end', (await lvSlots()).some(s => s.parent === LROW && s.index === 4 && s.pressed === 'true'), JSON.stringify(await lvSlots()));
  await click(lv, R, '.save'); await lv.evaluate(settle);
  const on1 = await storedOf(lv);
  check('Save with the view on stores the same JSON as with it off', on1 === off1 && !on1.includes('"text":"+"'), JSON.stringify([on1, off1]));
  await click(lv, R, '.update'); await sleep(200); await lv.evaluate(settle);
  const on2 = await publishedOf(lv);
  check('Publish (Update published copy) with the view on puts the same JSON in the editor\'s config', on2 === off2 && on2 !== 'null', JSON.stringify([on2, off2]));

  section('layout view: a Per channel slot refuses Per channel; Tab, Enter and Escape');
  const eachSlot = (await lvSlots()).find(s => s.parent === LEACH);
  const lvBefore = JSON.stringify(await design(lv));
  await lv.clickAt({ x: eachSlot.x + eachSlot.w / 2, y: eachSlot.y + eachSlot.h / 2 });
  await lv.evaluate(settle);
  check('a Per channel repeat\'s slot chosen: both repeats\' slots are pressed, they mean one place',
    (await lvSlots()).filter(s => s.parent === LEACH).every(s => s.pressed === 'true') && (await lvSlots()).filter(s => s.pressed === 'true').length === 2, JSON.stringify(await lvSlots()));
  const eachPart = await lv.evaluate(`(() => { const b = ${WR}.querySelector('[data-part="each"]'); const ids = (b.getAttribute('aria-describedby') ?? '').split(' ');
    return { dis: b.getAttribute('aria-disabled'), native: b.disabled, why: ids.map(id => ${WR}.getElementById(id)?.textContent.trim()).filter(Boolean),
      row: ${WR}.querySelector('[data-part="row"]').getAttribute('aria-disabled') }; })()`);
  check('…the Per channel part is marked unavailable but stays a focusable button, its reason in its description; a Row is still offered',
    eachPart.dis === 'true' && !eachPart.native && eachPart.why.includes('A Per channel block cannot go inside another Per channel block.') && eachPart.row === null, JSON.stringify(eachPart));
  await clickPart(lv, 'each');
  check('…pressed, it says why under the tile and adds nothing', (await text(lv, WR, '.refusal')) === 'A Per channel block cannot go inside another Per channel block.'
    && JSON.stringify(await design(lv)) === lvBefore, await text(lv, WR, '.refusal'));
  await clickPart(lv, 'room');
  const lvD2 = await design(lv);
  check('…while a Room added there goes into the block, once, without a channel',
    JSON.stringify(kinds({ root: lvD2.root.children[2] })) === '["toggle:state","text:area"]' && lvD2.root.children[2].children.every(n => !('channel' in n)), JSON.stringify(lvD2.root.children[2]));
  await click(lv, R, '.undo');
  await lv.evaluate(`(() => { ${WR}.querySelector('.overlay').focus(); return 1; })()`);
  await lv.key('Tab', 'Tab', 9);
  await lv.evaluate(settle);
  const tabbed = await lv.evaluate(`(() => { const a = ${DEEP}; return { slot: a?.classList.contains('slot') ?? false, name: a?.getAttribute('aria-label') ?? null }; })()`);
  check('Tab from the tile reaches a slot, a button named for its place', tabbed.slot && tabbed.name === 'Add a new line', JSON.stringify(tabbed));
  await lv.key('Enter', 'Enter', 13);
  await lv.evaluate(settle);
  check('…Enter chooses it', (await lvSlots()).find(s => s.parent === 'root')?.pressed === 'true', JSON.stringify(await lvSlots()));
  const esc0 = await lv.evaluate('window.__docEsc');
  await lv.key('Escape', 'Escape', 27);
  await lv.evaluate(settle);
  check('…Escape lets go of it, and the designer stays open with no prompt', (await lvSlots()).every(s => s.pressed === 'false')
    && await lv.evaluate(`!!${D} && !${R}.querySelector('.prompt')`) && (await lv.evaluate('window.__docEsc')) === esc0, JSON.stringify(await lvSlots()));

  section('layout view: a slot let go when its container changes; selecting a part lets go too');
  await lv.clickAt(await (async () => { const s = (await lvSlots()).find(x => x.parent === LROW); return { x: s.x + s.w / 2, y: s.y + s.h / 2 }; })());
  await lv.evaluate(settle);
  await clickPart(lv, 'badge');
  check('(a Label added at the Row\'s slot)', (await design(lv)).root.children[0].children.at(-1)?.type === 'badge');
  await click(lv, R, '.undo');
  await lv.evaluate(settle);
  check('Undo takes the Label back out of the Row: the slot is let go', (await lvSlots()).every(s => s.pressed === 'false'), JSON.stringify(await lvSlots()));
  await clickPart(lv, 'badge');
  const lvD3 = await design(lv);
  check('…and the next palette tap adds at the usual place (the end of the tile), not in the Row',
    lvD3.root.children.at(-1)?.type === 'badge' && lvD3.root.children[0].children.length === 4, JSON.stringify(lvD3.root));
  await click(lv, R, '.undo');
  await lv.clickAt(await (async () => { const s = (await lvSlots()).find(x => x.parent === LGRID); return { x: s.x + s.w / 2, y: s.y + s.h / 2 }; })());
  await lv.evaluate(settle);
  await click(lv, WR, `.outline [data-path="${LROW}.children.0"]`);
  check('selecting a part in the outline lets go of a chosen slot', (await lvSlots()).every(s => s.pressed === 'false'));

  section('layout view: a colour picker dragged keeps the spacing; its change is one undo step with none in it');
  await click(lv, WR, `.outline [data-path="${LROW}.children.3"]`);
  const lvCol0 = JSON.stringify(await design(lv));
  await lv.evaluate(`${SET}.querySelector('.colour[data-key="color"] [data-colour="custom"]').click()`);
  await lv.evaluate(settle);
  await lv.evaluate(`(async () => { const i = ${SET}.querySelector('#dz-set-color-pick');
    for (let k = 0; k < 12; k++) { i.value = '#' + (0x203040 + k * 0x040302).toString(16).padStart(6, '0'); i.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 16)); }
    i.value = '#ff8800'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
  await lv.evaluate(settle); await sleep(150); await lv.evaluate(settle);
  const mid = await lv.evaluate(`(() => { const d = ${BCARD}._config.designs.__draft;
    return { colour: d.root.children[0].children[3].style?.color ?? null, standIns: (JSON.stringify(d).match(/"text":"\\+"/g) ?? []).length, pad: d.root.children[0].style?.padding ?? null,
      same: JSON.stringify(${D}._history.current()) === ${JSON.stringify(lvCol0)}, marks: ${WR}.querySelectorAll('.overlay .lm').length }; })()`);
  check('mid-drag the tile draws the picked colour with the layout spacing and its marks, and nothing is in the history',
    mid.colour === '#ff8800' && mid.standIns === 4 && mid.pad === 6 && mid.same && mid.marks === 5, JSON.stringify(mid));
  await lv.evaluate(`(() => { ${SET}.querySelector('#dz-set-color-pick').dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
  await lv.evaluate(settle);
  const lvCol1 = await design(lv);
  check('…its change writes the colour once, with no spacing and no stand-in in the design',
    lvCol1.root.children[0].children[3].style?.color === '#ff8800' && !('style' in lvCol1.root.children[0]) && !JSON.stringify(lvCol1).includes('"text":"+"'), JSON.stringify(lvCol1.root.children[0]));
  await click(lv, R, '.undo');
  check('…and one Undo takes it back', JSON.stringify(await design(lv)) === lvCol0);

  section('layout view: a drag shows what fits, and a drop on a slot lands there');
  const tileC = await centre(lv, `${WR}.querySelector('.tile-wrap')`);
  let dragSaw = {};
  const offTile = { x: tileC.l + tileC.w / 2, y: tileC.b + 120 };
  await lv.drag(await centre(lv, `${WR}.querySelector('[data-part="each"]')`), offTile, { steps: 10, beforeRelease: async () => {
    await lv.evaluate(settle);
    dragSaw = await lv.evaluate(`({ each: [...${WR}.querySelectorAll('.lm[data-path="${LEACH}"]')].map(m => m.classList.contains('refuses')),
      row: ${WR}.querySelector('.lm[data-path="${LROW}"]').classList.contains('refuses') })`);
  } });
  await lv.evaluate(settle);
  check('dragging Per channel dims both repeats of the Per channel block (it cannot go there) and not the Row',
    JSON.stringify(dragSaw.each) === '[true,true]' && dragSaw.row === false, JSON.stringify(dragSaw));
  const gridSlot = (await lvSlots()).find(s => s.parent === LGRID);
  let stack = {};
  await lv.drag(await centre(lv, `${WR}.querySelector('[data-part="room"]')`), { x: gridSlot.x + gridSlot.w / 2, y: gridSlot.y + gridSlot.h / 2 }, { steps: 12, beforeRelease: async () => {
    await lv.evaluate(settle);
    // The marker takes no pointer, so elementsFromPoint skips it: let it take
    // one for the read, then put it back. What is painted on top comes first.
    stack = await lv.evaluate(`(() => { const w = ${WR}; const m = w.querySelector('.overlay .marker'); if (!m) return { marker: false };
      const r = m.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2;
      m.style.pointerEvents = 'auto'; const at = w.elementsFromPoint(x, y); m.style.pointerEvents = '';
      const slot = at.findIndex(e => e.classList?.contains('slot')); return { marker: true, mi: at.indexOf(m), slot,
        slotParent: slot >= 0 ? at[slot].dataset.parent : null }; })()`);
  } });
  await lv.evaluate(settle);
  check('the amber drop marker on the Grid\'s slot draws above that slot, not under it',
    stack.marker && stack.slot >= 0 && stack.slotParent === LGRID && stack.mi >= 0 && stack.mi < stack.slot, JSON.stringify(stack));
  check('a Room dropped on the Grid\'s slot lands at the Grid\'s end', JSON.stringify(kinds({ root: (await design(lv)).root.children[1] })) === '["value:power","text:area"]',
    JSON.stringify((await design(lv)).root.children[1]));
  await click(lv, R, '.undo');
  await lv.evaluate(`${WR}.querySelector('#dz-layout').click()`);
  await lv.evaluate(settle); await sleep(150); await lv.evaluate(settle);
  const offNow = await lv.evaluate(`({ lm: ${WR}.querySelectorAll('.lm, .slot').length, note: !!${WR}.querySelector('.layout-note'),
    same: JSON.stringify(${BCARD}._config.designs.__draft) === JSON.stringify(${WB}.design), stored: localStorage.getItem('${LAYOUT_KEY}') })`);
  check('the switch turned off: no marks, no line, the tile draws the design as it is, and the choice is remembered',
    offNow.lm === 0 && !offNow.note && offNow.same && offNow.stored === '0', JSON.stringify(offNow));
  let offDrag = {};
  await lv.drag(await centre(lv, `${WR}.querySelector('[data-part="name"]')`), offTile, { steps: 10, beforeRelease: async () => {
    await lv.evaluate(settle);
    offDrag = await lv.evaluate(`({ lm: ${WR}.querySelectorAll('.overlay .lm').length, slots: ${WR}.querySelectorAll('.overlay .slot').length,
      same: JSON.stringify(${BCARD}._config.designs.__draft) === JSON.stringify(${WB}.design) })`);
  } });
  await lv.evaluate(settle);
  check('…but during a drag the outlines and slots show, with no spacing added', offDrag.lm === 5 && offDrag.slots === 5 && offDrag.same, JSON.stringify(offDrag));
  check('…and go again when it ends', (await lv.evaluate(`${WR}.querySelectorAll('.lm, .slot').length`)) === 0);

  section('layout view: the choice survives closing and reopening; a forced close stores no spacing');
  await click(lv, R, '.close');
  if (await lv.evaluate(`!!${D}?.shadowRoot.querySelector('.prompt')`)) await click(lv, R, '.prompt .discard');
  await lv.evaluate(settle);
  await openDesigner(lv);
  await openLv(lv, '.mine');
  check('reopened, "Show layout" is still off', await lv.evaluate(`!${WR}.querySelector('#dz-layout').checked && !${WR}.querySelector('.lm, .slot')`));
  await lv.evaluate(`${WR}.querySelector('#dz-layout').click()`);
  await lv.evaluate(settle); await sleep(150); await lv.evaluate(settle);
  check('…turned on again, it is remembered on', await lv.evaluate(`${WR}.querySelector('#dz-layout').checked && localStorage.getItem('${LAYOUT_KEY}') === '1'
    && ${WR}.querySelectorAll('.overlay .slot').length === 5`));
  check('(the reopened design is the one saved with the view on)', JSON.stringify(await design(lv)) === on1);
  const rootSlot = (await lvSlots()).find(s => s.parent === 'root');
  await lv.clickAt({ x: rootSlot.x + rootSlot.w / 2, y: rootSlot.y + rootSlot.h / 2 });
  await lv.evaluate(settle);
  await clickPart(lv, 'name');
  await lv.evaluate('(() => { window.__ed.remove(); return 1; })()');
  await sleep(400);
  const on3 = await storedOf(lv);
  check('a forced close with the view on stores the same JSON as with it off', on3 === off3 && !on3.includes('"text":"+"'), JSON.stringify([on3, off3]));
  check('nothing on this page made a service call', (await actuations(lv)).length === 0, JSON.stringify(await actuations(lv)));
  check('no uncaught exception on the page', lv.errors.length === 0, JSON.stringify(lv.errors));
  await lv.close();

  section('layout view on a new design at 1280 × 800, as a person first sees it');
  const ld = await newPage('dist', CONFIG, [1280, 800], false, 'module', 'unset');
  await openDesigner(ld);
  await click(ld, R, '.new-design');
  await setInput(ld, R, '#dz-new-name', 'Eldhús rofi');
  await click(ld, R, '.pill[data-kind="relay"]');
  await click(ld, R, '.create');
  await sleep(300); await ld.evaluate(settle);
  await click(ld, WR, `.outline [data-path="${L}"]`);
  await ld.clickAt(await centre(ld, `${WR}.querySelector('[data-part="value-power"]')`));
  await ld.evaluate(settle); await sleep(200); await ld.evaluate(settle);
  const ldS = await ld.evaluate(`(() => { const w = ${WR}; const st = w.querySelector('.stage');
    return { on: w.querySelector('#dz-layout').checked, marks: [...w.querySelectorAll('.lm')].map(m => m.textContent.trim()), slots: w.querySelectorAll('.slot').length,
      over: st.scrollWidth - st.clientWidth, line: JSON.stringify(${WB}.design.root.children[0].children.map(c => c.type)) }; })()`);
  check('a new design opens with the layout view on: the tile\'s Column and the line\'s Row outlined, a slot for each, nothing scrolls sideways',
    ldS.on && JSON.stringify(ldS.marks) === '["Column","Row"]' && ldS.slots === 2 && ldS.over <= 0 && ldS.line === '["text","toggle","value"]', JSON.stringify(ldS));
  if (LAYOUT_SHOT) { await ld.evaluate(settle); await ld.shot(LAYOUT_SHOT.replace('{v}', '')); console.log(`(layout screenshot saved to ${LAYOUT_SHOT.replace('{v}', '')})`); }

  section('layout view: a fresh Row filled through its slot; a slot let go by an undo that brings back another Row at its path');
  const ldPart = async (id) => { await ld.clickAt(await centre(ld, `${WR}.querySelector('[data-part="${id}"]')`)); await ld.evaluate(settle); await sleep(100); await ld.evaluate(settle); };
  const ldSlot = async (parent) => { await ld.clickAt(await centre(ld, `${WR}.querySelector('.slot[data-parent="${parent}"]')`)); await ld.evaluate(settle); };
  const pressedSlots = () => ld.evaluate(`[...${WR}.querySelectorAll('.overlay .slot[aria-pressed="true"]')].map(b => b.dataset.parent + '@' + b.dataset.index)`);
  await click(ld, WR, '.outline [data-path="root"]');
  await ldPart('row');
  check('(a fresh Row at the end of the tile, holding only the placeholder)', JSON.stringify((await design(ld)).root.children[1]?.children) === '[{"type":"spacer"}]',
    JSON.stringify((await design(ld)).root));
  await ldSlot('root.children.1');
  await ldPart('value-energy');
  const fr1 = await design(ld);
  check('its slot tapped, then one part: the Row holds that part, the placeholder gone',
    JSON.stringify(kinds({ root: fr1.root.children[1] })) === '["value:energy"]', JSON.stringify(fr1.root.children[1]));
  check('…the slot is still chosen, now after it', JSON.stringify(await pressedSlots()) === '["root.children.1@1"]', JSON.stringify(await pressedSlots()));
  await ldPart('room');
  check('…and a second tap lands after the first', JSON.stringify(kinds({ root: (await design(ld)).root.children[1] })) === '["value:energy","text:area"]',
    JSON.stringify((await design(ld)).root.children[1]));
  await ldPart('badge');
  const two = await design(ld);
  check('(two Rows of three parts each)', two.root.children.length === 2 && two.root.children.every(c => c.type === 'row' && c.children.length === 3), JSON.stringify(two.root));
  await click(ld, WR, '.outline [data-path="root.children.0"]');
  await click(ld, WR, '.outline .moves [data-dir="remove"]');
  await ld.evaluate(settle);
  check('(the first Row removed: the second is now at its path)', JSON.stringify(kinds({ root: (await design(ld)).root.children[0] })) === '["value:energy","text:area","badge"]',
    JSON.stringify((await design(ld)).root));
  await ldSlot('root.children.0');
  check('(its slot chosen)', JSON.stringify(await pressedSlots()) === '["root.children.0@3"]', JSON.stringify(await pressedSlots()));
  await click(ld, R, '.undo');
  await ld.evaluate(settle);
  check('Undo brings the first Row back at that path, the same size: the slot is let go', (await pressedSlots()).length === 0
    && JSON.stringify(kinds({ root: (await design(ld)).root.children[0] })) === '["text:name","toggle:state","value:power"]', JSON.stringify(await pressedSlots()));
  await ldPart('name');
  const after = await design(ld);
  check('…and the next palette tap goes where it goes with no slot (the end of the tile), not into the first Row',
    after.root.children.length === 3 && after.root.children[2]?.type === 'text' && after.root.children[2]?.source === 'name'
    && after.root.children[0].children.length === 3 && after.root.children[1].children.length === 3,
    JSON.stringify(after.root));
  check('nothing on this page made a service call', (await actuations(ld)).length === 0);
  await ld.close();

  section('layout view on a phone (412 × 915, touch): 24 px slots, within the screen, none over another, and a tapped slot');
  const lp2 = await newPage('dist', CONFIG, [412, 915], false, 'module', 'unset');
  await lp2.phone();
  await openDesigner(lp2);
  await click(lp2, R, '.new-design');
  await setInput(lp2, R, '#dz-new-name', 'Rofi');
  await click(lp2, R, '.pill[data-kind="relay"]');
  await click(lp2, R, '.create');
  await sleep(300); await lp2.evaluate(settle);
  const tap2 = async (id) => { await lp2.touch.tap(await centre(lp2, `${WR}.querySelector('[data-part="${id}"]')`)); await lp2.evaluate(settle); };
  await tap2('row');
  await tap2('value-power');
  await tap2('value-energy');
  await sleep(200); await lp2.evaluate(settle);
  const ph = await lp2.evaluate(`(() => { const w = ${WR}; const st = w.querySelector('.stage');
    const slots = [...w.querySelectorAll('.slot')].map(b => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, p: b.dataset.parent }; });
    const pk = w.querySelector('.picker').getBoundingClientRect(); const sw = w.querySelector('.layout-switch').getBoundingClientRect();
    return { on: w.querySelector('#dz-layout').checked, slots, vw: innerWidth, doc: document.documentElement.scrollWidth, stage: st.scrollWidth - st.clientWidth,
      wbRight: ${WB}.getBoundingClientRect().right, tileRight: w.querySelector('.tile-wrap').getBoundingClientRect().right,
      switchIn: sw.right <= innerWidth && sw.width > 0, pickerRight: pk.right,
      pad: [${BCARD}._config.designs.__draft.root.style?.padding, ${BCARD}._config.designs.__draft.root.children[1].style?.padding] }; })()`);
  check('the switch is on and fits the picker line within the screen', ph.on && ph.switchIn && ph.pickerRight <= ph.vw + 0.5, JSON.stringify(ph));
  check('the phone\'s drawing copy pads its containers by 4 px, not 6', JSON.stringify(ph.pad) === '[4,4]', JSON.stringify(ph.pad));
  check('every slot is 24 px across (its short side), and within the screen', ph.slots.length === 3
    && ph.slots.every(s => s.w >= 24 && s.h >= 24 && Math.min(s.w, s.h) <= 24.5 && s.l >= 0 && s.r <= ph.vw + 0.5), JSON.stringify(ph.slots));
  const cross = (a, b) => Math.min(Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t));
  const slotPairs = ph.slots.flatMap((a, i) => ph.slots.slice(i + 1).map(b => cross(a, b)));
  check('…and no two slots overlap', slotPairs.every(o => o <= 0), JSON.stringify({ slotPairs, slots: ph.slots }));
  check('…and nothing is wider than the screen', ph.doc <= ph.vw && ph.stage <= 0 && ph.wbRight <= ph.vw + 0.5 && ph.tileRight <= ph.vw + 0.5, JSON.stringify(ph));
  if (LAYOUT_SHOT) { await lp2.evaluate(settle); await lp2.shot(LAYOUT_SHOT.replace('{v}', '-phone')); console.log(`(phone layout screenshot saved to ${LAYOUT_SHOT.replace('{v}', '-phone')})`); }
  const row2 = await centre(lp2, `${WR}.querySelector('.slot[data-parent="root.children.1"]')`);
  await lp2.touch.tap(row2);
  await lp2.evaluate(settle);
  check('a tap on the Row\'s slot chooses it, and Parts stays shown', await lp2.evaluate(`${WR}.querySelector('.slot[data-parent="root.children.1"]').getAttribute('aria-pressed') === 'true'
    && ${WR}.querySelector('.palette').getClientRects().length > 0`));
  await tap2('room');
  check('…then a tap on Room adds it at the end of that Row', JSON.stringify(kinds({ root: (await design(lp2)).root.children[1] })) === '["value:power","value:energy","text:area"]',
    JSON.stringify((await design(lp2)).root.children[1]));
  check('nothing on this page made a service call', (await actuations(lp2)).length === 0);
  check('no uncaught exception on the page', lp2.errors.length === 0, JSON.stringify(lp2.errors));
  await lp2.close();

  section('layout view on a phone, a nested design (Row > Column > Row of two values): the slots leave the values clear');
  const nest = { name: 'Hreiður', applies_to: ['relay'], root: { type: 'column', children: [
    { type: 'row', children: [{ type: 'text', source: 'name' },
      { type: 'column', children: [{ type: 'row', children: [{ type: 'value', role: 'power' }, { type: 'value', role: 'energy' }] }] },
      { type: 'toggle', role: 'state' }] }] } };
  const ln = await newPage('dist', { ...CONFIG, designs: { hreidur: nest } }, [412, 915], false, 'module', 'unset');
  await ln.phone();
  await openDesigner(ln);
  await click(ln, R, '.dash .row[data-id="hreidur"] .open'); await sleep(300); await ln.evaluate(settle); await sleep(200); await ln.evaluate(settle);
  const nm = await ln.evaluate(`(() => { const w = ${WR}; const d = ${WB}.design;
    const at = (p) => p.split('.').reduce((n, k) => n?.[k], { root: d.root });
    const box = (r) => ({ l: r.x, r: r.x + r.width, t: r.y, b: r.y + r.height });
    const values = ${BCARD}.designRects().filter(x => at(x.path)?.type === 'value').map(x => ({ p: x.path, ...box(x.rect) }));
    const slots = [...w.querySelectorAll('.slot')].map(b => { const r = b.getBoundingClientRect(); return { p: b.dataset.parent, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
    return { values, slots, vw: innerWidth }; })()`);
  const over = nm.slots.flatMap(sl => nm.values.map(v => ({ slot: sl.p, value: v.p, by: Math.round(cross(sl, v) * 10) / 10 })));
  check('(a slot for each of the four containers, both values drawn)', nm.slots.length === 4 && nm.values.length === 2, JSON.stringify(nm));
  check('no slot covers a value by more than 2 px', over.every(o => o.by <= 2), JSON.stringify(over.filter(o => o.by > 0)));
  const nPairs = nm.slots.flatMap((a, i) => nm.slots.slice(i + 1).map(b => cross(a, b)));
  check('…none overlaps another, and all are within the screen', nPairs.every(o => o <= 0) && nm.slots.every(s => s.l >= 0 && s.r <= nm.vw + 0.5),
    JSON.stringify({ nPairs, slots: nm.slots }));
  check('nothing on this page made a service call', (await actuations(ln)).length === 0);
  check('no uncaught exception on the page', ln.errors.length === 0, JSON.stringify(ln.errors));
  await ln.close();
  }
  {
  // ── the phone's panel sheet: its handle, collapsed and open ──
  section('phone (412 × 915, touch): the handle over the tab strip, tapped, dragged and pressed');
  const sp = await newPage('dist', CONFIG, [412, 915], false, 'module', 'unset');
  await sp.phone();
  await openDesigner(sp);
  await click(sp, R, '.new-design');
  await setInput(sp, R, '#dz-new-name', 'Rofi');
  await click(sp, R, '.pill[data-kind="relay"]');
  await click(sp, R, '.create');
  await sleep(300); await sp.evaluate(settle);
  const tapS = async (id) => { await sp.touch.tap(await centre(sp, `${WR}.querySelector('[data-part="${id}"]')`)); await sp.evaluate(settle); };
  await tapS('row');
  await tapS('value-power');
  await tapS('value-energy');
  await sp.evaluate(`(() => { ${SCROLLER}?.scrollTo(0, 0); return 1; })()`);
  await sleep(200); await sp.evaluate(settle);
  if (SHEET_SHOT) { await sp.shot(SHEET_SHOT.replace('{v}', '')); console.log(`(sheet screenshot saved to ${SHEET_SHOT.replace('{v}', '')})`); }
  const HANDLE = `${WR}.querySelector('.sheet-handle')`;
  const sheet = () => sp.evaluate(`(() => { const w = ${WR}; const h = w.querySelector('.sheet-handle'); const st = w.querySelector('.stage');
    const strip = w.querySelector('.sheet-bar') ?? w.querySelector('.tabs'); const tabs = w.querySelector('.tabs'); const dlg = ${R}.querySelector('dialog');
    const rb = (e) => e ? e.getBoundingClientRect() : null; const hr = rb(h);
    return { handle: h ? { h: hr.height, w: hr.width, l: hr.left, label: h.getAttribute('aria-label'), exp: h.getAttribute('aria-expanded'), ctl: h.getAttribute('aria-controls'), tag: h.tagName } : null,
      tabsW: rb(tabs)?.width ?? 0, tabsL: rb(tabs)?.left ?? 0, stageH: rb(st).height, stageMax: getComputedStyle(st).maxHeight, stripBottom: rb(strip).bottom,
      dlgBottom: rb(dlg).bottom, vh: innerHeight, vw: innerWidth, doc: document.documentElement.scrollWidth, wbW: ${WB}.getBoundingClientRect().right,
      reserve: parseFloat(getComputedStyle(${R}.querySelector('.workbench')).paddingBottom) }; })()`);
  const panels = () => sp.evaluate(PANELS);
  const s0 = await sheet();
  check('a handle over the tab strip: a button, at least 20 px tall, the strip\'s full width',
    !!s0.handle && s0.handle.tag === 'BUTTON' && s0.handle.h >= 20 && Math.abs(s0.handle.w - s0.tabsW) <= 1 && Math.abs(s0.handle.l - s0.tabsL) <= 1, JSON.stringify(s0));
  check('…open: named "Hide panel", aria-expanded true, controlling the panels',
    s0.handle?.label === 'Hide panel' && s0.handle?.exp === 'true' && /dz-panel-parts/.test(s0.handle?.ctl ?? '') && /dz-panel-settings/.test(s0.handle?.ctl ?? ''), JSON.stringify(s0.handle));
  const handleAt = () => centre(sp, HANDLE);
  await sp.touch.tap(await handleAt());
  await sp.evaluate(settle);
  const s1 = await sheet(), p1 = await panels();
  check('a tap collapses: every panel hidden, "Show panel", aria-expanded false',
    !p1.parts && !p1.outline && !p1.settings && !p1.preview && s1.handle?.label === 'Show panel' && s1.handle?.exp === 'false', JSON.stringify({ p1, h: s1.handle }));
  check('…the strip sits at the bottom, above the same reserve for a phone\'s navigation bar as when open (56 px + at least 16)',
    s1.reserve >= 72 && Math.abs(s1.dlgBottom - s1.reserve - s1.stripBottom) <= 2 && s1.dlgBottom <= s1.vh + 0.5, JSON.stringify(s1));
  // What a finger at the reserve would press: the element under it, through every shadow root.
  const under = await sp.evaluate(`(() => { const x = innerWidth / 2, y = ${s1.dlgBottom} - 10; let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) { const n = el.shadowRoot.elementFromPoint(x, y); if (!n || n === el) break; el = n; }
    return { tag: el?.tagName ?? null, cls: el?.className ?? null, pressable: !!el?.closest?.('button, [role="tab"], input, select, a') }; })()`);
  check('…and the reserve is background, nothing to press', !under.pressable, JSON.stringify(under));
  check('…the tile block is taller than before and no longer capped, and nothing scrolls sideways',
    s1.stageH > s0.stageH + 50 && s1.stageMax === 'none' && s1.doc <= s1.vw && s1.wbW <= s1.vw + 0.5, JSON.stringify({ s0, s1 }));
  if (SHEET_SHOT) { await sp.shot(SHEET_SHOT.replace('{v}', '-collapsed')); console.log(`(collapsed sheet screenshot saved to ${SHEET_SHOT.replace('{v}', '-collapsed')})`); }
  await chooseTab(sp, 'outline');
  const p2 = await panels();
  check('a tab tapped while collapsed opens the panel on that tab', p2.outline && !p2.parts && JSON.stringify(p2.selected) === '["outline"]'
    && (await sheet()).handle?.exp === 'true', JSON.stringify(p2));
  const dragHandle = async (dy) => { const a = await handleAt(); await sp.touch.drag(a, { x: a.x, y: a.y + dy }, 8); await sp.evaluate(settle); return (await sheet()).handle?.exp; };
  check('a finger dragged down 10 px on the handle does nothing (not a tap either)', (await dragHandle(10)) === 'true');
  check('…down 30 px collapses', (await dragHandle(30)) === 'false');
  check('…down 30 px again leaves it collapsed', (await dragHandle(30)) === 'false');
  check('…up 30 px opens it', (await dragHandle(-30)) === 'true');
  check('…and up 30 px again leaves it open', (await dragHandle(-30)) === 'true');
  // The same by mouse: only the primary button presses the handle.
  const mouseDrag = async (dy, button = 'left') => {
    const a = await handleAt(); const b = button === 'left' ? { button: 'left', buttons: 1 } : { button: 'right', buttons: 2 };
    await sp.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y, button: 'none', buttons: 0 });
    await sp.S('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, ...b, clickCount: 1 });
    for (let i = 1; i <= 6; i++) await sp.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y + dy * i / 6, ...b });
    await sleep(60);
    await sp.S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: a.x, y: a.y + dy, button: b.button, buttons: 0, clickCount: 1 });
    await sleep(200); await sp.evaluate(settle);
    return (await sheet()).handle?.exp;
  };
  check('a mouse dragged down 10 px on the handle changes nothing', (await mouseDrag(10)) === 'true');
  check('…down 30 px collapses, and the click after the drag does not open it again', (await mouseDrag(30)) === 'false');
  await sp.clickAt(await handleAt()); await sp.evaluate(settle);
  check('…a plain mouse click opens it', (await sheet()).handle?.exp === 'true');
  check('…and a right-button drag of 30 px down changes nothing', (await mouseDrag(30, 'right')) === 'true');
  await sp.evaluate(`(() => { ${HANDLE}.focus(); return 1; })()`);
  await sp.key('Enter', 'Enter', 13); await sp.evaluate(settle);
  const k1 = (await sheet()).handle;
  await sp.key('Enter', 'Enter', 13); await sp.evaluate(settle);
  const k2 = (await sheet()).handle;
  check('Enter on the handle collapses, and again opens; aria-expanded follows',
    k1?.exp === 'false' && k1?.label === 'Show panel' && k2?.exp === 'true' && k2?.label === 'Hide panel', JSON.stringify([k1, k2]));
  const space = async () => {
    await sp.S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ', unmodifiedText: ' ' });
    await sp.S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    await sp.evaluate(settle);
  };
  await space();
  const k3 = (await sheet()).handle;
  await space();
  const k4 = (await sheet()).handle;
  check('Space on the handle collapses, and again opens', k3?.exp === 'false' && k4?.exp === 'true', JSON.stringify([k3, k4]));
  check('…focus stays on the handle, with a visible focus ring', await sp.evaluate(`(() => { const a = ${DEEP}; return a?.classList.contains('sheet-handle')
    && getComputedStyle(a).outlineStyle !== 'none' && parseFloat(getComputedStyle(a).outlineWidth) >= 1; })()`));
  // Parts scrolled to its end, then Shift+Tab back up to the handle: focus
  // must not land under the sticky tile block.
  await chooseTab(sp, 'parts');
  await sp.evaluate(`(() => { [...${WR}.querySelectorAll('.palette .part')].at(-1).focus(); return 1; })()`);
  await sp.evaluate(settle);
  const scrolledDown = await sp.evaluate(`(${SCROLLER})?.scrollTop ?? 0`);
  for (let i = 0; i < 80 && !(await sp.evaluate(`${DEEP}?.classList.contains('sheet-handle') ?? false`)); i++) await sp.key('Tab', 'Tab', 9, 8);
  await sp.evaluate(settle);
  const fh = await sp.evaluate(`(() => { const a = ${DEEP}; const st = ${WR}.querySelector('.stage').getBoundingClientRect();
    return { on: a?.classList.contains('sheet-handle') ?? false, top: a?.getBoundingClientRect().top ?? null, stageBottom: st.bottom }; })()`);
  check('Shift+Tab from the end of Parts reaches the handle, and it is not under the sticky tile', scrolledDown > 0 && fh.on && fh.top >= fh.stageBottom - 1,
    JSON.stringify({ scrolledDown, fh }));
  await chooseTab(sp, 'settings');
  await sp.evaluate(`(() => { const f = ${SET}.querySelector('input, select, button'); f.focus(); return 1; })()`);
  const inSet = await sp.evaluate(`(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) { if (a.tagName === 'HDD-DZ-SETTINGS') return true; a = a.shadowRoot.activeElement; } return false; })()`);
  // Collapse without the pointer or keys touching the handle (they would focus it).
  await sp.evaluate(`(() => { ${WB}.dispatchEvent(new CustomEvent('hdd-dz-tab', { detail: { event: { kind: 'sheet-tap' } }, bubbles: true, composed: true })); return 1; })()`);
  await sp.evaluate(settle);
  check('focus in Settings, then collapsed: focus moves to the handle', inSet && await sp.evaluate(`${DEEP}?.classList.contains('sheet-handle') ?? false`) && (await sheet()).handle?.exp === 'false',
    JSON.stringify({ inSet, at: await sp.evaluate(`${DEEP}?.className ?? null`) }));
  await sp.touch.tap(await handleAt()); await sp.evaluate(settle);
  check('…opening again leaves focus where it was (the handle)', await sp.evaluate(`${DEEP}?.classList.contains('sheet-handle') ?? false`) && (await sheet()).handle?.exp === 'true');
  check('…and the tile block\'s measured height is the open block\'s again', await sp.evaluate(`(() => { const h = parseFloat(${WB}.style.getPropertyValue('--dz-stage-h'));
    return Math.abs(h - (Math.ceil(${WR}.querySelector('.stage').getBoundingClientRect().height) + 8)) <= 1; })()`));
  await chooseTab(sp, 'preview');
  await sp.evaluate(`(() => { ${PR}.querySelector('#dz-live').click(); return 1; })()`);
  await sp.evaluate(settle);
  const liveOn = await sp.evaluate(`({ on: ${PR}.querySelector('#dz-live').checked, inert: ${PCARD}.inert })`);
  await sp.touch.tap(await handleAt()); await sp.evaluate(settle);
  const liveOff = await sp.evaluate(`({ on: ${PR}.querySelector('#dz-live').checked, shown: ${PV}.shown, inert: ${PCARD}.inert })`);
  check('Live controls on (the preview card not inert), then collapsed: Live controls goes off, the card is inert again, and no service call was made',
    liveOn.on && liveOn.inert === false && !liveOff.on && liveOff.shown === false && liveOff.inert === true && (await actuations(sp)).length === 0, JSON.stringify({ liveOn, liveOff }));
  const pressed = await sp.evaluate(`(() => { const t = ${PCARD}.shadowRoot.querySelector('.dz-toggle'); if (!t) return false; t.click();
    t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true })); return true; })()`);
  await sp.evaluate(settle);
  check('…a toggle on the preview card pressed by script then calls nothing', pressed && (await actuations(sp)).length === 0, JSON.stringify({ pressed, calls: await actuations(sp) }));
  const pw = (await rectsOf(sp, 'root.children.1.children.0'))[0];
  await sp.touch.tap({ x: pw.x + pw.w / 2, y: pw.y + pw.h / 2 }); await sp.evaluate(settle);
  const tt = await sp.evaluate(`({ sel: ${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path ?? null, tab: ${WB}.tab })`);
  check('a tile tap while collapsed selects the part and picks Settings, but stays collapsed',
    tt.sel === 'root.children.1.children.0' && tt.tab === 'settings' && (await sheet()).handle?.exp === 'false' && !(await panels()).settings, JSON.stringify(tt));
  await sp.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 915, deviceScaleFactor: DPR, mobile: false });
  await sleep(300); await sp.evaluate(settle);
  check('at 1280 px wide there is no handle, and every panel shows', await sp.evaluate(`!${HANDLE}`) && Object.entries(await panels()).filter(([k]) => k !== 'selected').every(([, v]) => v));
  await sp.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: DPR, mobile: true });
  await sleep(300); await sp.evaluate(settle);
  check('back at 412 px it is open again', (await sheet()).handle?.exp === 'true' && (await panels()).settings, JSON.stringify(await panels()));
  check('nothing on this page made a service call', (await actuations(sp)).length === 0);
  check('no uncaught exception on the page', sp.errors.length === 0, JSON.stringify(sp.errors));
  await sp.close();
  }
  {
  // ── a phone that draws the page under its status bar and home indicator ──
  section('phone (412 × 915, touch) with safe-area insets: top 59, bottom 34 (an iPhone in the Home Assistant app)');
  const sa = await newPage('dist', CONFIG, [412, 915], false, 'module', 'unset');
  await sa.phone();
  // Chrome's own override of env(safe-area-inset-*); where Chrome lacks it, the
  // designer's --dz-safe-* properties are set on its dialog instead.
  let viaCdp = true;
  const insets = async (top, right, bottom, left) => {
    if (viaCdp) {
      try { await sa.S('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } }); }
      catch { viaCdp = false; }
    }
    if (!viaCdp) await sa.evaluate(`(() => { const d = ${R}?.querySelector('dialog'); if (!d) return 0;
      for (const [k, v] of Object.entries({ top: ${top}, right: ${right}, bottom: ${bottom}, left: ${left} })) d.style.setProperty('--dz-safe-' + k, v + 'px'); return 1; })()`);
    await sleep(150); await sa.evaluate(settle);
  };
  await insets(59, 0, 34, 0);
  await openDesigner(sa);
  await insets(59, 0, 34, 0);
  console.log(`(insets emulated by ${viaCdp ? 'CDP Emulation.setSafeAreaInsetsOverride' : 'the dialog\'s --dz-safe-* properties'})`);
  const HEAD = `(() => { const h = ${R}.querySelector('header'); const first = h.querySelector('.bar1') ?? h;
    const kids = [...first.children].filter(e => e.getBoundingClientRect().width > 0).map(e => e.getBoundingClientRect());
    const rb = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const save = h.querySelector('.save');
    return { header: rb(h), rowTop: Math.min(...kids.map(k => k.top)), rowLeft: Math.min(...kids.map(k => k.left)), rowRight: Math.max(...kids.map(k => k.right)),
      save: save ? rb(save) : null, vw: innerWidth, vh: innerHeight }; })()`;
  const l1 = await sa.evaluate(HEAD);
  check('the design list: its top bar and the first row in it start at or below 59 px', l1.header.t >= 58.5 && l1.rowTop >= 59, JSON.stringify(l1));
  await click(sa, R, '.new-design');
  const n1 = await sa.evaluate(HEAD);
  check('New design: its top bar and the first row in it start at or below 59 px', n1.header.t >= 58.5 && n1.rowTop >= 59, JSON.stringify(n1));
  const mainPad = await sa.evaluate(`parseFloat(getComputedStyle(${R}.querySelector('main')).paddingBottom)`);
  check('…its body is padded 42 px at the bottom (the inset + 8), clear of the home indicator', Math.abs(mainPad - 42) <= 0.5, String(mainPad));
  await setInput(sa, R, '#dz-new-name', 'Skjöldur');
  await click(sa, R, '.pill[data-kind="relay"]');
  await click(sa, R, '.create');
  await sleep(300); await sa.evaluate(settle);
  const e1 = await sa.evaluate(HEAD);
  check('the edit view: back, the name and Save start at or below 59 px', e1.rowTop >= 59 && e1.header.t >= 58.5, JSON.stringify(e1));
  check('…Save is wholly below 59 px, and inside the screen', !!e1.save && e1.save.t >= 59 && e1.save.r <= e1.vw + 0.5, JSON.stringify(e1.save));
  if (SAFE_SHOT) {
    // The status bar and the home indicator drawn over the picture (red, in the
    // top layer above the dialog), so where they fall can be seen; then removed.
    await sa.evaluate(`(() => { for (const [cls, css] of [['t', 'top:0;height:59px'], ['b', 'bottom:0;height:34px']]) {
      const m = document.createElement('div'); m.className = 'safe-mark'; m.popover = 'manual';
      m.style.cssText = 'position:fixed;inset:auto 0;margin:0;padding:0;border:0;width:100%;background:rgba(248,113,113,0.35);pointer-events:none;' + css;
      document.body.append(m); m.showPopover(); } return 1; })()`);
    await sleep(100);
    await sa.shot(SAFE_SHOT.replace('{v}', ''));
    await sa.evaluate(`(() => { document.querySelectorAll('.safe-mark').forEach(m => m.remove()); return 1; })()`);
    console.log(`(safe-area screenshot saved to ${SAFE_SHOT.replace('{v}', '')})`);
  }
  const STRIP = `(() => { const w = ${WR}; const strip = w.querySelector('.sheet-bar') ?? w.querySelector('.tabs'); const dlg = ${R}.querySelector('dialog');
    return { stripBottom: strip.getBoundingClientRect().bottom, dlgBottom: dlg.getBoundingClientRect().bottom, vh: innerHeight,
      reserve: parseFloat(getComputedStyle(${R}.querySelector('.workbench')).paddingBottom),
      exp: w.querySelector('.sheet-handle')?.getAttribute('aria-expanded') ?? null }; })()`;
  const o1 = await sa.evaluate(STRIP);
  check('open: the scrolling column\'s bottom reserve is 42 px (the inset + 8)', Math.abs(o1.reserve - 42) <= 0.5, JSON.stringify(o1));
  await sa.touch.tap(await centre(sa, `${WR}.querySelector('.sheet-handle')`));
  await sa.evaluate(settle);
  const c1 = await sa.evaluate(STRIP);
  check('collapsed: the tab strip ends 42 px (± 2) above the designer\'s bottom', c1.exp === 'false' && Math.abs(c1.dlgBottom - c1.stripBottom - 42) <= 2 && c1.dlgBottom <= c1.vh + 0.5, JSON.stringify(c1));
  await insets(59, 0, 0, 0);
  const c0 = await sa.evaluate(STRIP);
  check('…with no bottom inset it ends 72 px (± 2) above, as before', c0.exp === 'false' && Math.abs(c0.dlgBottom - c0.stripBottom - 72) <= 2, JSON.stringify(c0));
  // Toast and prompt: inside the safe area.
  await insets(59, 0, 34, 0);
  await sa.touch.tap(await centre(sa, `${WR}.querySelector('.sheet-handle')`));
  await sa.evaluate(settle);
  await click(sa, R, '.save');
  await sleep(200); await sa.evaluate(settle);
  const toast = await sa.evaluate(`(() => { const t = ${R}.querySelector('.toast'); if (!t) return null; const r = t.getBoundingClientRect(); return { t: r.top, b: r.bottom, vh: innerHeight }; })()`);
  check('a toast ends at least 34 px above the screen\'s bottom', !!toast && toast.b <= toast.vh - 34, JSON.stringify(toast));
  await sa.touch.tap(await centre(sa, `${WR}.querySelector('[data-part="value-power"]')`)); await sa.evaluate(settle);
  await sa.evaluate(`(() => { ${R}.querySelector('.more .close').click(); return 1; })()`); await sa.evaluate(settle);
  const pr = await sa.evaluate(`(() => { const s = ${R}.querySelector('.scrim'), p = ${R}.querySelector('.prompt'); if (!s || !p) return null;
    const a = s.getBoundingClientRect(), b = p.getBoundingClientRect(); return { scrimTop: a.top, scrimBottom: a.bottom, top: b.top, bottom: b.bottom, vh: innerHeight }; })()`);
  check('the leave prompt and its scrim start below 59 px; the prompt ends above the home indicator', !!pr && pr.scrimTop >= 58.5 && pr.top >= 59 && pr.bottom <= pr.vh - 34, JSON.stringify(pr));
  await sa.evaluate(`(() => { [...${R}.querySelectorAll('.prompt button')].find(b => /cancel/i.test(b.textContent)).click(); return 1; })()`); await sa.evaluate(settle);
  // On its side: the notch on the left.
  await sa.S('Emulation.setDeviceMetricsOverride', { width: 915, height: 412, deviceScaleFactor: DPR, mobile: true });
  await insets(0, 0, 21, 59);
  await sleep(300); await sa.evaluate(settle);
  const s1 = await sa.evaluate(HEAD);
  check('915 × 412, notch on the left (59 px): the bar and its content start at or right of 59 px', s1.header.l >= 58.5 && s1.rowLeft >= 59, JSON.stringify(s1));
  const wbL = await sa.evaluate(`${R}.querySelector('main').getBoundingClientRect().left`);
  check('…and so does the body under it', wbL >= 58.5, String(wbL));
  await sa.S('Emulation.setDeviceMetricsOverride', { width: 915, height: 412, deviceScaleFactor: DPR, mobile: true });
  await insets(0, 59, 21, 0);
  const s2 = await sa.evaluate(HEAD);
  check('…notch on the right: the bar\'s content ends at or left of 59 px from the right edge', s2.header.r <= s2.vw - 58.5 && s2.rowRight <= s2.vw - 59, JSON.stringify(s2));
  // No insets: nothing moves.
  await sa.S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: DPR, mobile: true });
  await insets(0, 0, 0, 0);
  await sleep(300); await sa.evaluate(settle);
  const z = await sa.evaluate(HEAD);
  const zr = await sa.evaluate(STRIP);
  check('all insets 0: the bar starts at 0, the reserve is 72 px', z.header.t === 0 && z.header.l === 0 && Math.abs(zr.reserve - 72) <= 0.5, JSON.stringify({ z, zr }));
  check('nothing on this page made a service call', (await actuations(sa)).length === 0);
  check('no uncaught exception on the page', sa.errors.length === 0, JSON.stringify(sa.errors));
  await sa.close();
  }

  }
  // ── a canvas design: New design → Canvas, place, move, the outline, Column / Row ──
  {
  section('canvas (1280 × 800): New design offers Canvas; its starter on the tile; no Show layout');
  /** The design used for the pictures, as YAML would give it. */
  const KANVAS = { name: 'Ljós á striga', applies_to: ['dimmer'], root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: { x: 1, y: 1, w: 9, h: 1 } },
    { type: 'toggle', role: 'state', at: { x: 10, y: 1, w: 3, h: 2 } },
    { type: 'slider', role: 'brightness', at: { x: 1, y: 3, w: 12, h: 2 } },
    { type: 'value', role: 'brightness', at: { x: 1, y: 5, w: 4, h: 1 } }] } };
  /** A Power value on a canvas and the same parts in a column, for dimmers (which measure no power);
   *  and a canvas with a channel-bound value beside a Per channel block. */
  const AFL_CV = { name: 'Afl á striga', applies_to: ['dimmer'], root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: { x: 1, y: 1, w: 8, h: 1 } }, { type: 'toggle', role: 'state', at: { x: 10, y: 1, w: 3, h: 2 } },
    { type: 'value', role: 'power', at: { x: 1, y: 3, w: 4, h: 1 } }] } };
  const AFL_ROD = { name: 'Afl í línu', applies_to: ['dimmer'], root: { type: 'column', children: [
    { type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }, { type: 'value', role: 'power' }] } };
  const KANAL = { name: 'Rásir á striga', applies_to: ['dimmer'], root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: { x: 1, y: 1, w: 8, h: 1 } },
    { type: 'value', role: 'brightness', channel: 1, at: { x: 1, y: 2, w: 4, h: 1 } },
    { type: 'each', of: 'channels', at: { x: 1, y: 4, w: 6, h: 4 }, children: [{ type: 'text', source: 'name' }] }] } };
  const cvCfg = { ...CONFIG, designs: { ljos_a_striga: KANVAS, afl_a_striga: AFL_CV, afl_i_linu: AFL_ROD, rasir_a_striga: KANAL } };
  /** Undo steps the shell holds: stepped back and forward again, so nothing changes. */
  const undoSteps = (pg) => pg.evaluate(`(() => { const h = ${D}._history; let n = 0; while (h.canUndo()) { h.undo(); n++; } for (let i = 0; i < n; i++) h.redo(); return n; })()`);
  /** The canvas's rectangle (the cells), a cell's size, and a cell's centre in viewport coordinates. */
  const grid = async (pg) => { const r = (await rectsOf(pg, 'root'))[0]; return r ? { ...r, cell: r.w / 12 } : null; };
  const cellXY = (g, x, y) => ({ x: g.x + (x - 0.5) * g.cell, y: g.y + (y - 0.5) * g.cell });
  const refusal = (pg) => text(pg, WR, '.refusal');
  const atOf = (d, i) => JSON.stringify(d.root.children[i]?.at ?? null);
  const cv = await newPage('dist', cvCfg);
  await openDesigner(cv);
  await click(cv, R, '.new-design');
  await setInput(cv, R, '#dz-new-name', 'Eldhús ljós');
  await click(cv, R, '.pill[data-kind="dimmer"]');
  const starts = await cv.evaluate(`[...${R}.querySelectorAll('input[name="dz-start"]')].map(i => [i.value, i.closest('label').textContent.trim()])`);
  check('New design: Start from offers Simple, Blank and Canvas, in that order',
    JSON.stringify(starts.map(s => s[0])) === '["simple","blank","canvas"]' && /^Canvas — /.test(starts[2]?.[1] ?? ''), JSON.stringify(starts));
  await click(cv, R, 'input[name="dz-start"][value="canvas"]');
  if (CANVAS_SHOT) { await cv.evaluate(settle); await cv.shot(CANVAS_SHOT.replace('{v}', '-new')); console.log(`(New design screenshot saved to ${CANVAS_SHOT.replace('{v}', '-new')})`); }
  await click(cv, R, '.create');
  await sleep(300); await cv.evaluate(settle);
  const c0 = await design(cv);
  check('Create with Canvas: a canvas root with the dimmer\'s starter — name 9 × 1 beside a 3 × 2 switch, a 12 × 2 slider on row 3',
    JSON.stringify(c0.root) === JSON.stringify({ type: 'canvas', children: [
      { type: 'text', source: 'name', at: { x: 1, y: 1, w: 9, h: 1 } }, { type: 'toggle', role: 'state', at: { x: 10, y: 1, w: 3, h: 2 } },
      { type: 'slider', role: 'brightness', at: { x: 1, y: 3, w: 12, h: 2 } }] }) && JSON.stringify(c0.applies_to) === '["dimmer"]', JSON.stringify(c0));
  check('no Show layout on a canvas, no layout line, no outlines or slots, and the tile draws the design as it is',
    await cv.evaluate(`!${WR}.querySelector('#dz-layout') && !${WR}.querySelector('.layout-note, .lm, .slot')
      && JSON.stringify(${BCARD}._config.designs.__draft) === JSON.stringify(${WB}.design)`));
  const cvParts = await cv.evaluate(`[...${WR}.querySelectorAll('.part')].map(b => b.dataset.part)`);
  check('Parts offers no Space on a canvas (an empty cell is the space), and the rest as on any design',
    !cvParts.includes('space') && ['row', 'column', 'grid', 'name', 'room', 'value-brightness', 'switch', 'slider-brightness'].every(x => cvParts.includes(x)), JSON.stringify(cvParts));
  let g = await grid(cv);
  const nm0 = (await rectsOf(cv, 'root.children.0'))[0], sw0 = (await rectsOf(cv, 'root.children.1'))[0], sl0 = (await rectsOf(cv, 'root.children.2'))[0];
  check('the starter on the tile: square cells, 4 rows; the name in the first 9 columns, the switch in the last 3, the slider from row 3',
    !!g && Math.abs(g.h - 4 * g.cell) <= 1 && nm0 && nm0.x >= g.x - 1 && nm0.x + nm0.w <= g.x + 9 * g.cell + 1 && nm0.y < g.y + g.cell
    && sw0 && sw0.x >= g.x + 9 * g.cell - 1 && sw0.x + sw0.w <= g.x + 12 * g.cell + 1 && sl0 && sl0.y >= g.y + 2 * g.cell - 1 && sl0.w >= 11 * g.cell,
    JSON.stringify({ g, nm0, sw0, sl0 }));
  const dots = await cv.evaluate(`(() => { const c = ${WR}.querySelector('.cells'); if (!c) return null; const b = c.getBoundingClientRect();
    return { w: b.width, x: b.x, cell: parseFloat(getComputedStyle(c).getPropertyValue('--cell')), hidden: c.getAttribute('aria-hidden') }; })()`);
  check('faint cell dots over the canvas, a cell apart, hidden from assistive technology',
    !!dots && Math.abs(dots.w - g.w) <= 1 && Math.abs(dots.x - g.x) <= 1 && Math.abs(dots.cell - g.cell) <= 0.5 && dots.hidden === 'true', JSON.stringify({ dots, g }));
  const outl = await cv.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].map(b => [b.dataset.path, b.textContent.trim()])`);
  check('the outline: Tile, then the parts row by row', JSON.stringify(outl) === JSON.stringify([['root', 'Tile'], ['root.children.0', 'Name'], ['root.children.1', 'Switch'], ['root.children.2', 'Brightness slider']]), JSON.stringify(outl));
  await click(cv, WR, '.outline [data-path="root"]');
  check('the canvas selected: a line on how parts sit on it, no Direction, Gap, Align or Grow',
    await cv.evaluate(`!!${SET}.querySelector('.canvas-note') && !${SET}.querySelector('#dz-set-dir, #dz-set-gap, #dz-set-align, #dz-set-grow')`));

  section('canvas: a part dragged from Parts onto free cells, onto a part (refused), and tapped in');
  const steps0 = await undoSteps(cv);
  let cmid = {};
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="value-brightness"]')`), cellXY(g, 1, 5), { steps: 10, beforeRelease: async () => {
    await cv.evaluate(settle);
    cmid = await cv.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); const o = ${WR}.querySelector('.overlay').getBoundingClientRect();
      if (!m) return null; const b = m.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, refused: m.classList.contains('refused'), line: !!${WR}.querySelector('.marker:not(.cells)') }; })()`);
  } });
  await cv.evaluate(settle);
  check('mid-drag: a marker over the cells the part would take — 4 × 1 at column 1, row 5 (under the tile\'s rows) — not refused',
    !!cmid && !cmid.refused && !cmid.line && Math.abs(cmid.x - g.x) <= 1 && Math.abs(cmid.y - (g.y + 4 * g.cell)) <= 1 && Math.abs(cmid.w - 4 * g.cell) <= 1 && Math.abs(cmid.h - g.cell) <= 1,
    JSON.stringify({ cmid, g }));
  let c1 = await design(cv);
  check('dropped: a Brightness value at column 1, row 5, 4 × 1, one undo step, selected',
    atOf(c1, 3) === JSON.stringify({ x: 1, y: 5, w: 4, h: 1 }) && c1.root.children[3].type === 'value' && (await undoSteps(cv)) === steps0 + 1
    && (await cv.evaluate(`${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path`)) === 'root.children.3', JSON.stringify(c1.root.children[3]));
  g = await grid(cv);
  check('…the canvas grew to 5 rows, cells still square', Math.abs(g.h - 5 * g.cell) <= 1, JSON.stringify(g));
  const keep1 = JSON.stringify(c1);
  let rmid = {};
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="room"]')`), cellXY(g, 2, 1), { steps: 10, beforeRelease: async () => {
    await cv.evaluate(settle);
    rmid = await cv.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); return m ? { refused: m.classList.contains('refused'), colour: getComputedStyle(m).outlineColor } : null; })()`);
  } });
  await cv.evaluate(settle);
  check('Room dragged onto the name: the marker is refused (red), the drop changes nothing and says why',
    !!rmid?.refused && JSON.stringify(await design(cv)) === keep1 && (await refusal(cv)) === 'Another part is there.' && (await undoSteps(cv)) === steps0 + 1,
    JSON.stringify({ rmid, why: await refusal(cv) }));
  await cv.clickAt(await centre(cv, `${WR}.querySelector('[data-part="icon-state"]')`));
  await cv.evaluate(settle);
  c1 = await design(cv);
  check('State icon tapped in: 2 × 2 at the first free place in reading order (column 5, row 5)',
    atOf(c1, 4) === JSON.stringify({ x: 5, y: 5, w: 2, h: 2 }) && c1.root.children[4].type === 'icon', JSON.stringify(c1.root.children[4]));
  check('…and said: "State icon added to the tile"', (await refusal(cv)) === 'State icon added to the tile', await refusal(cv));

  section('canvas: a part moved by drag, a move ending where it began, and one kept inside at the right edge');
  g = await grid(cv);
  const s1 = await undoSteps(cv);
  await cv.drag(cellXY(g, 1, 5), cellXY(g, 8, 6), { steps: 10 });
  await cv.evaluate(settle);
  c1 = await design(cv);
  check('the Brightness value dragged from column 1, row 5 to column 8, row 6: it keeps its size and its path, one undo step',
    atOf(c1, 3) === JSON.stringify({ x: 8, y: 6, w: 4, h: 1 }) && (await undoSteps(cv)) === s1 + 1, atOf(c1, 3));
  check('…said as "Brightness value moved to column 8, row 6"', (await refusal(cv)) === 'Brightness value moved to column 8, row 6', await refusal(cv));
  g = await grid(cv);
  // Picked up by its second cell: the part keeps that hold while it moves.
  const keep2 = JSON.stringify(c1);
  const s2 = await undoSteps(cv);
  {
    const a0 = cellXY(g, 9, 6), a1 = cellXY(g, 9, 2);
    await cv.mouse.move(a0.x, a0.y, false); await cv.mouse.down(a0.x, a0.y);
    for (let i = 1; i <= 6; i++) await cv.mouse.move(a0.x, a0.y + (a1.y - a0.y) * i / 6, true);
    for (let i = 5; i >= 0; i--) await cv.mouse.move(a0.x, a0.y + (a1.y - a0.y) * i / 6, true);
    await sleep(60); await cv.mouse.up(a0.x, a0.y); await sleep(60);
  }
  await cv.evaluate(settle);
  check('a move dragged away and back to where it began: no edit, no undo step', JSON.stringify(await design(cv)) === keep2 && (await undoSteps(cv)) === s2);
  let emid = {};
  await cv.drag(cellXY(g, 8, 6), cellXY(g, 12, 6), { steps: 8, beforeRelease: async () => {
    await cv.evaluate(settle);
    emid = await cv.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); if (!m) return null; const b = m.getBoundingClientRect();
      return { refused: m.classList.contains('refused'), x: b.x, w: b.width }; })()`);
  } });
  await cv.evaluate(settle);
  check('a move dragged past the right edge (picked up by its first cell, let go over column 12) ends flush with it: column 9, the marker there, one undo step',
    !!emid && !emid.refused && Math.abs(emid.x + emid.w - (g.x + 12 * g.cell)) <= 1 && atOf(await design(cv), 3) === JSON.stringify({ x: 9, y: 6, w: 4, h: 1 })
    && (await undoSteps(cv)) === s2 + 1, JSON.stringify({ emid, at: atOf(await design(cv), 3) }));

  section('canvas: the outline\'s buttons move a part one cell; refused ones say why');
  await click(cv, WR, '.outline [data-path="root.children.0"]');
  const btn = () => cv.evaluate(`[...${WR}.querySelectorAll('.outline .moves .move')].map(b => [b.dataset.dir, b.getAttribute('aria-label'), b.getAttribute('aria-disabled') === 'true',
    b.getAttribute('aria-describedby') ? ${WR}.getElementById(b.getAttribute('aria-describedby'))?.textContent.trim() ?? null : null])`);
  const b0 = await btn();
  check('Name selected: up, down, left, right by one cell and Remove; up and left past the edge, right onto the switch, each with its reason',
    JSON.stringify(b0) === JSON.stringify([['up', 'Move Name up one cell', true, 'That is past the edge of the tile.'], ['down', 'Move Name down one cell', false, null],
      ['left', 'Move Name left one cell', true, 'That is past the edge of the tile.'], ['right', 'Move Name right one cell', true, 'Another part is there.'],
      ['remove', 'Remove Name', false, null]]), JSON.stringify(b0));
  const b40 = await cv.evaluate(`[...${WR}.querySelectorAll('.outline .moves .move')].every(b => b.getBoundingClientRect().height >= 40)`);
  check('…each 40 px tall', b40);
  const keep3 = JSON.stringify(await design(cv));
  await click(cv, WR, '.outline .moves [data-dir="left"]');
  check('a disabled one pressed: the reason said, the design unchanged', JSON.stringify(await design(cv)) === keep3 && (await refusal(cv)) === 'That is past the edge of the tile.', await refusal(cv));
  const downAt = await centre(cv, `${WR}.querySelector('.outline .moves [data-dir="down"]')`);
  await cv.clickAt(downAt); await cv.evaluate(settle);
  check('Down: the name one row down and said; Down is now refused (the slider is under it), so focus is on the Name row',
    atOf(await design(cv), 0) === JSON.stringify({ x: 1, y: 2, w: 9, h: 1 }) && (await refusal(cv)) === 'Name moved to column 1, row 2'
    && (await cv.evaluate(`${DEEP}?.dataset?.path`)) === 'root.children.0'
    && (await cv.evaluate(`${WR}.querySelector('.outline .moves [data-dir="down"]')?.getAttribute('aria-disabled')`)) === 'true',
    JSON.stringify({ at: atOf(await design(cv), 0), why: await refusal(cv), focus: await cv.evaluate(`${DEEP}?.dataset?.path ?? ${DEEP}?.dataset?.dir ?? null`) }));
  await cv.key('ArrowUp', 'ArrowUp', 38, 1); await cv.evaluate(settle);
  check('Alt+Up (focus in the outline) moves it back a row: the keys and the buttons are one move', atOf(await design(cv), 0) === JSON.stringify({ x: 1, y: 1, w: 9, h: 1 }), atOf(await design(cv), 0));

  section('canvas: Column and Row in a part\'s settings; undo and redo');
  await click(cv, WR, '.outline [data-path="root.children.3"]');
  check('a canvas part\'s settings: Column and Row, no Size and no Grow',
    await cv.evaluate(`!!${SET}.querySelector('#dz-set-at-x') && !!${SET}.querySelector('#dz-set-at-y') && !${SET}.querySelector('#dz-set-size, #dz-set-grow')
      && ${SET}.querySelector('#dz-set-at-x').value === '9' && ${SET}.querySelector('#dz-set-at-y').value === '6'`));
  const s3 = await undoSteps(cv);
  await setInput(cv, SET, '#dz-set-at-x', '1', 'change');
  check('Column 1: the value moves to column 1, one undo step', atOf(await design(cv), 3) === JSON.stringify({ x: 1, y: 6, w: 4, h: 1 }) && (await undoSteps(cv)) === s3 + 1, atOf(await design(cv), 3));
  await setInput(cv, SET, '#dz-set-at-y', '1', 'change');
  check('Row 1, onto the name: refused — the design unchanged, the field back at 6, the reason said',
    atOf(await design(cv), 3) === JSON.stringify({ x: 1, y: 6, w: 4, h: 1 }) && (await cv.evaluate(`${SET}.querySelector('#dz-set-at-y').value`)) === '6'
    && (await refusal(cv)) === 'Another part is there.' && (await undoSteps(cv)) === s3 + 1, JSON.stringify({ at: atOf(await design(cv), 3), why: await refusal(cv) }));
  await setInput(cv, SET, '#dz-set-at-x', '20', 'change');
  check('Column 20: kept inside the 12 columns — column 9 for a part 4 wide, and the field says 9',
    atOf(await design(cv), 3) === JSON.stringify({ x: 9, y: 6, w: 4, h: 1 }) && (await cv.evaluate(`${SET}.querySelector('#dz-set-at-x').value`)) === '9', atOf(await design(cv), 3));
  await click(cv, WR, '.outline [data-path="root.children.3"]');
  await cv.key('z', 'KeyZ', 90, 2); await cv.evaluate(settle);
  check('Ctrl+Z: back to column 1', atOf(await design(cv), 3) === JSON.stringify({ x: 1, y: 6, w: 4, h: 1 }), atOf(await design(cv), 3));
  await cv.key('z', 'KeyZ', 90, 2 | 8); await cv.evaluate(settle);
  check('Ctrl+Shift+Z: column 9 again', atOf(await design(cv), 3) === JSON.stringify({ x: 9, y: 6, w: 4, h: 1 }), atOf(await design(cv), 3));

  section('canvas: a Row placed on it takes a part inside it; Save and reopen give the same design');
  g = await grid(cv);
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="row"]')`), cellXY(g, 1, 7), { steps: 10 });
  await cv.evaluate(settle);
  c1 = await design(cv);
  const ri = c1.root.children.findIndex(c => c.type === 'row');
  check('the Row dropped at column 1, row 7: one box 6 × 4 holding its placeholder',
    ri >= 0 && atOf(c1, ri) === JSON.stringify({ x: 1, y: 7, w: 6, h: 4 }) && JSON.stringify(c1.root.children[ri].children) === '[{"type":"spacer"}]', JSON.stringify(c1.root.children[ri]));
  g = await grid(cv);
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="room"]')`), cellXY(g, 3, 8), { steps: 10, beforeRelease: async () => {
    await cv.evaluate(settle);
    rmid = await cv.evaluate(`({ cells: !!${WR}.querySelector('.marker.cells'), line: !!${WR}.querySelector('.marker:not(.cells)') })`);
  } });
  await cv.evaluate(settle);
  c1 = await design(cv);
  check('Room dropped over the Row goes into it (the drop line, no cell marker): it replaces the placeholder and has no at',
    rmid.line && !rmid.cells && JSON.stringify(c1.root.children[ri].children) === JSON.stringify([{ type: 'text', source: 'area' }]) && c1.root.children.length === 6,
    JSON.stringify({ rmid, row: c1.root.children[ri] }));
  g = await grid(cv);
  // Centred on the pointer's column: a block 6 wide let go over column 10 starts at column 7.
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="each"]')`), cellXY(g, 10, 7), { steps: 10 });
  await cv.evaluate(settle);
  g = await grid(cv);
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="switch"]')`), cellXY(g, 9, 8), { steps: 10 });
  await cv.evaluate(settle);
  c1 = await design(cv);
  const ei = c1.root.children.findIndex(c => c.type === 'each');
  check('a Per channel block let go over column 10 is placed at column 7, row 7 (6 × 4); a Switch dropped over it goes into the block, not onto the canvas',
    ei >= 0 && atOf(c1, ei) === JSON.stringify({ x: 7, y: 7, w: 6, h: 4 }) && JSON.stringify(c1.root.children[ei].children) === JSON.stringify([{ type: 'toggle', role: 'state' }])
    && c1.root.children.length === 7, JSON.stringify(c1.root.children[ei] ?? c1.root.children));
  g = await grid(cv);
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="slider-brightness"]')`), cellXY(g, 9, 11), { steps: 10 });
  await cv.evaluate(settle);
  c1 = await design(cv);
  check('a Brightness slider (12 wide) let go with the pointer over column 9 lands at column 1, row 11',
    atOf(c1, c1.root.children.length - 1) === JSON.stringify({ x: 1, y: 11, w: 12, h: 2 }), atOf(c1, c1.root.children.length - 1));
  g = await grid(cv);
  await cv.drag(await centre(cv, `${WR}.querySelector('[data-part="name"]')`), cellXY(g, 11, 13), { steps: 10 });
  await cv.evaluate(settle);
  c1 = await design(cv);
  check('a Name (8 wide) let go over column 11 lands at column 5 (13 − 8), row 13',
    atOf(c1, c1.root.children.length - 1) === JSON.stringify({ x: 5, y: 13, w: 8, h: 1 }), atOf(c1, c1.root.children.length - 1));
  // Room, inside the Row, dragged out onto free cells: the Row it empties goes with it.
  const roomPath = `root.children.${ri}.children.0`;
  const sOut = await undoSteps(cv);
  const n0 = c1.root.children.length;
  g = await grid(cv);
  const roomR = (await rectsOf(cv, roomPath))[0];
  await cv.drag({ x: roomR.x + roomR.w / 2, y: roomR.y + roomR.h / 2 }, cellXY(g, 4, 14), { steps: 10 });
  await cv.evaluate(settle);
  c1 = await design(cv);
  const roomAt = c1.root.children.find(c => c.source === 'area');
  check('Room dragged out of the Row onto free cells: on the canvas at column 1, row 14 (centred, kept inside), the emptied Row gone, one undo step',
    JSON.stringify(roomAt?.at) === JSON.stringify({ x: 1, y: 14, w: 8, h: 1 }) && !c1.root.children.some(c => c.type === 'row') && c1.root.children.length === n0
    && (await undoSteps(cv)) === sOut + 1, JSON.stringify(c1.root.children));
  await click(cv, WR, '.outline [data-path="root"]');
  await cv.key('z', 'KeyZ', 90, 2); await cv.evaluate(settle);
  c1 = await design(cv);
  check('(Ctrl+Z: Room back in its Row)', JSON.stringify(c1.root.children[ri]?.children) === JSON.stringify([{ type: 'text', source: 'area' }]), JSON.stringify(c1.root.children[ri]));
  await click(cv, WR, `.outline [data-path="${roomPath}"]`);
  await cv.key('ArrowLeft', 'ArrowLeft', 37, 1); await cv.evaluate(settle);
  c1 = await design(cv);
  const outAt = c1.root.children.find(c => c.source === 'area');
  check('Alt+Left on Room in a Row on the canvas: out onto the canvas at the first free place of its size (column 1, row 2), the emptied Row gone',
    JSON.stringify(outAt?.at) === JSON.stringify({ x: 1, y: 2, w: 8, h: 1 }) && !c1.root.children.some(c => c.type === 'row'), JSON.stringify(c1.root.children));
  const outPath = `root.children.${c1.root.children.findIndex(c => c.source === 'area')}`;
  const nDel = c1.root.children.length;
  await click(cv, WR, `.outline [data-path="${outPath}"]`);
  await cv.key('Delete', 'Delete', 46); await cv.evaluate(settle);
  c1 = await design(cv);
  check('Delete (focus on its outline row) removes a part on the canvas, and says so',
    !c1.root.children.some(c => c.source === 'area') && c1.root.children.length === nDel - 1 && (await refusal(cv)) === 'Room removed', JSON.stringify({ n: c1.root.children.length, why: await refusal(cv) }));
  await cv.clickAt(await centre(cv, `${R}.querySelector('header .save')`)); await sleep(300); await cv.evaluate(settle);
  const savedCv = await cv.evaluate(`(() => { const d = (window.__userData.ha_device_dashboard_designs?.designs ?? []).find(x => x.id === 'eldhus_ljos'); return d ? JSON.stringify(d.design) : null; })()`);
  check('Save stores the design as it is on the workbench', savedCv === JSON.stringify(await design(cv)), savedCv);
  await click(cv, R, '.back');
  await click(cv, R, '.mine .row[data-id="eldhus_ljos"] .open'); await sleep(300); await cv.evaluate(settle);
  check('…and reopened it is the same JSON, still a canvas, with no Show layout', JSON.stringify(await design(cv)) === savedCv && await cv.evaluate(`!${WR}.querySelector('#dz-layout')`));

  section('canvas: the missing-reading line, a Row design after a canvas one, a channel-bound part into Per channel');
  await click(cv, R, '.back');
  await click(cv, R, '.dash .row[data-id="afl_a_striga"] .open'); await sleep(300); await cv.evaluate(settle);
  const missCv = await text(cv, WR, '.tile-status');
  await click(cv, R, '.back');
  await click(cv, R, '.dash .row[data-id="afl_i_linu"] .open'); await sleep(300); await cv.evaluate(settle);
  const missRow = await text(cv, WR, '.tile-status');
  check('a Power value on a canvas, on a dimmer (no power reading): the line under the tile, the same as for the same parts in a column',
    /^(Herbergi dimmer|Stofa loftljós) has no Power reading, so the card leaves out: Power value\.$/.test(missCv ?? '') && missCv === missRow, JSON.stringify({ missCv, missRow }));
  const lay = await cv.evaluate(`(() => { const b = ${WR}.querySelector('#dz-layout'); const v = localStorage.getItem('ha_device_dashboard_layout_view');
    return b ? { checked: b.checked, remembered: v !== '0', note: !!${WR}.querySelector('.layout-note') } : null; })()`);
  check('…and that column design, opened after canvas designs in the same session, has Show layout with the choice this browser remembers',
    !!lay && lay.checked === lay.remembered && lay.note === lay.checked, JSON.stringify(lay));
  await click(cv, R, '.back');
  await click(cv, R, '.dash .row[data-id="rasir_a_striga"] .open'); await sleep(300); await cv.evaluate(settle);
  const valR = (await rectsOf(cv, 'root.children.1'))[0], inEach = (await rectsOf(cv, 'root.children.2.children.0'))[0];
  await cv.drag({ x: valR.x + valR.w / 2, y: valR.y + valR.h / 2 }, { x: inEach.x + inEach.w / 2, y: inEach.y + inEach.h - 2 }, { steps: 10 });
  await cv.evaluate(settle);
  const kd = await design(cv);
  const eachKids = kd.root.children.find(c => c.type === 'each')?.children ?? [];
  const moved = eachKids.find(c => c.type === 'value');
  check('a Brightness value with channel 1, dragged from the canvas into a Per channel block on it: inside, with no channel and no at',
    !!moved && JSON.stringify(moved) === JSON.stringify({ type: 'value', role: 'brightness' }) && !kd.root.children.some(c => c.type === 'value'), JSON.stringify(kd.root.children));
  check('no service call, and no uncaught exception', (await actuations(cv)).length === 0 && cv.errors.length === 0, JSON.stringify(cv.errors));
  await cv.close();

  section('canvas on a phone (412 × 915, touch): hold and drag a part from Parts; a touch move of the selected part');
  const cp = await newPage('dist', CONFIG, [412, 915]);
  await cp.phone();
  await openDesigner(cp);
  await click(cp, R, '.new-design');
  await setInput(cp, R, '#dz-new-name', 'Striga');
  await click(cp, R, '.pill[data-kind="dimmer"]');
  await click(cp, R, 'input[name="dz-start"][value="canvas"]');
  await click(cp, R, '.create');
  await sleep(300); await cp.evaluate(settle);
  check('(the phone layout: Parts shown, no Show layout)', (await cp.evaluate(PANELS)).parts && await cp.evaluate(`!${WR}.querySelector('#dz-layout')`));
  let pg = await grid(cp);
  const pPart = await centre(cp, `${WR}.querySelector('[data-part="value-brightness"]')`);
  await cp.touch.drag(pPart, cellXY(pg, 1, 5), 14, { hold: 500 });
  await cp.evaluate(settle);
  let pd = await design(cp);
  check('a Brightness value held and dragged onto the tile: placed at column 1, row 5',
    atOf(pd, 3) === JSON.stringify({ x: 1, y: 5, w: 4, h: 1 }), JSON.stringify(pd.root.children));
  pg = await grid(cp);
  await cp.touch.tap(cellXY(pg, 2, 5)); await cp.evaluate(settle);
  check('a tap on it selects it (and shows Settings)', (await cp.evaluate(`${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path`)) === 'root.children.3'
    && (await cp.evaluate(`${WB}.tab`)) === 'settings');
  pg = await grid(cp);
  await cp.touch.drag(cellXY(pg, 1, 5), cellXY(pg, 7, 5), 12);
  await cp.evaluate(settle);
  pd = await design(cp);
  check('a finger dragging the selected part moves it: column 7, row 5', atOf(pd, 3) === JSON.stringify({ x: 7, y: 5, w: 4, h: 1 }), atOf(pd, 3));
  // As on any design, a finger drags the part under it whether or not it is
  // selected: the switch (not selected) picked up by its second column and
  // moved down to row 6 — the selected value stays, and the switch is selected.
  pg = await grid(cp);
  await cp.touch.drag(cellXY(pg, 11, 1), cellXY(pg, 11, 6), 12);
  await cp.evaluate(settle);
  pd = await design(cp);
  check('a finger on a part that is not selected drags that part, not the selected one: the switch to column 10, row 6; the value stays at column 7',
    atOf(pd, 1) === JSON.stringify({ x: 10, y: 6, w: 3, h: 2 }) && atOf(pd, 3) === JSON.stringify({ x: 7, y: 5, w: 4, h: 1 })
    && (await cp.evaluate(`${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path`)) === 'root.children.1', JSON.stringify(pd.root.children));
  const pwide = await cp.evaluate(`(() => { const w = ${R}.querySelector('.workbench') ?? ${R}.querySelector('main'); return w.scrollWidth - w.clientWidth; })()`);
  check('nothing wider than the screen', pwide <= 0, String(pwide));
  check('no service call, and no uncaught exception', (await actuations(cp)).length === 0 && cp.errors.length === 0, JSON.stringify(cp.errors));
  await cp.close();

  section('canvas: a new part fits the free space — a tap and a drag beside a 4 × 4 under a full-width bar; a move keeps its size');
  {
    /** A bar across row 1 and a 4 × 4 icon under it at column 1: columns 5 to 12 free beside the icon. */
    const BIL = { name: 'Bil á striga', applies_to: ['dimmer'], root: { type: 'canvas', children: [
      { type: 'bar', role: 'brightness', at: { x: 1, y: 1, w: 12, h: 1 } }, { type: 'icon', role: 'state', at: { x: 1, y: 2, w: 4, h: 4 } }] } };
    const fitCfg = { ...cvCfg, designs: { ...cvCfg.designs, bil_a_striga: BIL } };
    const fp = await newPage('dist', fitCfg);
    await openDesigner(fp);
    await click(fp, R, '.dash .row[data-id="bil_a_striga"] .open'); await sleep(300); await fp.evaluate(settle);
    const tapPart = async (pg, part) => { await pg.clickAt(await centre(pg, `${WR}.querySelector('.part[data-part="${part}"]')`)); await pg.evaluate(settle); };
    await tapPart(fp, 'badge');
    let fd = await design(fp);
    check('a Label tapped in: 4 × 1 at column 5, row 2, beside the 4 × 4 — never under it at column 1, row 6; said as any add',
      atOf(fd, 2) === JSON.stringify({ x: 5, y: 2, w: 4, h: 1 }) && (await refusal(fp)) === 'Label added to the tile', JSON.stringify({ at: atOf(fd, 2), why: await refusal(fp) }));
    await click(fp, R, '.undo'); await fp.evaluate(settle);
    const fSteps = await undoSteps(fp);
    await tapPart(fp, 'bar-brightness');
    fd = await design(fp);
    check('a Brightness bar (12 × 2) tapped in: fitted into the gap beside the 4 × 4, column 5, row 2, 8 wide — not on row 6; one undo step',
      atOf(fd, 2) === JSON.stringify({ x: 5, y: 2, w: 8, h: 2 }) && fd.root.children[2].type === 'bar' && (await undoSteps(fp)) === fSteps + 1, atOf(fd, 2));
    check('…said with its place and width: "Brightness bar added at column 5, row 2, 8 wide."',
      (await refusal(fp)) === 'Brightness bar added at column 5, row 2, 8 wide.', await refusal(fp));
    await click(fp, R, '.undo'); await fp.evaluate(settle);
    let fg = await grid(fp);
    let fmid = null;
    await fp.drag(await centre(fp, `${WR}.querySelector('[data-part="bar-brightness"]')`), cellXY(fg, 7, 3), { steps: 10, beforeRelease: async () => {
      await fp.evaluate(settle);
      fmid = await fp.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); if (!m) return null; const b = m.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height, refused: m.classList.contains('refused') }; })()`);
    } });
    await fp.evaluate(settle);
    check('a Brightness bar dragged from Parts over column 7, row 3: the marker takes the shape that fits there — 8 × 2 from column 5, amber',
      !!fmid && !fmid.refused && Math.abs(fmid.x - (fg.x + 4 * fg.cell)) <= 1 && Math.abs(fmid.y - (fg.y + 2 * fg.cell)) <= 1
      && Math.abs(fmid.w - 8 * fg.cell) <= 1 && Math.abs(fmid.h - 2 * fg.cell) <= 1, JSON.stringify({ fmid, fg }));
    fd = await design(fp);
    check('…dropped there: column 5, row 3, 8 × 2, and said so', atOf(fd, 2) === JSON.stringify({ x: 5, y: 3, w: 8, h: 2 })
      && (await refusal(fp)) === 'Brightness bar added at column 5, row 3, 8 wide.', JSON.stringify({ at: atOf(fd, 2), why: await refusal(fp) }));
    const keepF = JSON.stringify(fd);
    fg = await grid(fp);
    let mmid = null;
    await fp.drag(cellXY(fg, 5, 3), cellXY(fg, 3, 3), { steps: 8, beforeRelease: async () => {
      await fp.evaluate(settle);
      mmid = await fp.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); if (!m) return null; const b = m.getBoundingClientRect();
        return { w: b.width, refused: m.classList.contains('refused') }; })()`);
    } });
    await fp.evaluate(settle);
    check('that bar moved by drag onto the 4 × 4 keeps its size: the marker 8 wide and red, the drop refused with "Another part is there.", no edit',
      !!mmid && mmid.refused && Math.abs(mmid.w - 8 * fg.cell) <= 1 && JSON.stringify(await design(fp)) === keepF && (await refusal(fp)) === 'Another part is there.',
      JSON.stringify({ mmid, why: await refusal(fp) }));
    let rmid2 = null;
    await fp.drag(await centre(fp, `${WR}.querySelector('[data-part="bar-brightness"]')`), cellXY(fg, 2, 3), { steps: 10, beforeRelease: async () => {
      await fp.evaluate(settle);
      rmid2 = await fp.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); return m ? { refused: m.classList.contains('refused') } : null; })()`);
    } });
    await fp.evaluate(settle);
    check('a new bar dragged over the 4 × 4 itself: nothing fits there, so the marker is red and the drop says why, no edit',
      !!rmid2?.refused && JSON.stringify(await design(fp)) === keepF && (await refusal(fp)) === 'Another part is there.', JSON.stringify({ rmid2, why: await refusal(fp) }));
    check('no service call, and no uncaught exception', (await actuations(fp)).length === 0 && fp.errors.length === 0, JSON.stringify(fp.errors));
    await fp.close();
    const fph = await newPage('dist', fitCfg, [412, 915]);
    await fph.phone();
    await openDesigner(fph);
    await click(fph, R, '.dash .row[data-id="bil_a_striga"] .open'); await sleep(400); await fph.evaluate(settle);
    await chooseTab(fph, 'parts');
    await fph.touch.tap(await centre(fph, `${WR}.querySelector('.part[data-part="bar-brightness"]')`)); await fph.evaluate(settle);
    const fpd = await design(fph);
    check('phone (412 × 915, touch): the Brightness bar tapped in lands in the same place, column 5, row 2, 8 wide',
      atOf(fpd, 2) === JSON.stringify({ x: 5, y: 2, w: 8, h: 2 }), JSON.stringify(fpd.root.children));
    check('…no service call, and no uncaught exception', (await actuations(fph)).length === 0 && fph.errors.length === 0, JSON.stringify(fph.errors));
    await fph.close();
  }

  section('canvas resize (1280 × 800): the corner handles, by mouse');
  const LITID ={ name: 'Lítið á striga', applies_to: ['dimmer'], root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: { x: 1, y: 1, w: 7, h: 1 } }, { type: 'toggle', role: 'state', at: { x: 8, y: 1, w: 3, h: 2 } }] } };
  const rzCfg = { ...cvCfg, designs: { ...cvCfg.designs, litid_a_striga: LITID } };
  const rs = await newPage('dist', rzCfg);
  await openDesigner(rs);
  await click(rs, R, '.dash .row[data-id="ljos_a_striga"] .open'); await sleep(300); await rs.evaluate(settle);
  /** The four handles: corner name, the area that takes a press, and the drawn square's centre and width. */
  const handlesOf = (pg) => pg.evaluate(`[...${WR}.querySelectorAll('.handle')].map(h => { const b = h.getBoundingClientRect(); const s = getComputedStyle(h, '::before');
    return { c: h.dataset.corner, x: b.x, y: b.y, w: b.width, h: b.height, dx: b.x + parseFloat(s.left), dy: b.y + parseFloat(s.top), dw: parseFloat(s.width), hidden: h.getAttribute('aria-hidden') }; })`);
  const selBox = (pg) => pg.evaluate(`(() => { const s = ${WR}.querySelector('.sel'); if (!s) return null; const b = s.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
  const corner = (g, col, row) => ({ x: g.x + col * g.cell, y: g.y + row * g.cell });
  /** A handle's corner — the drawn square's centre, where a person aims. */
  const handleAt = async (pg, c) => { const h = (await handlesOf(pg)).find(k => k.c === c); return h ? { x: h.dx, y: h.dy } : null; };
  const say = (pg) => text(pg, WR, '.refusal');
  /** The handle's area as handleHitBox gives it: half `size` outward, at most a quarter of the box inward. */
  const hitOk = (h, box, size) => {
    const inX = Math.min(size / 2, box.w / 4), inY = Math.min(size / 2, box.h / 4);
    const cx = h.c.endsWith('e') ? box.x + box.w : box.x, cy = h.c.startsWith('s') ? box.y + box.h : box.y;
    return Math.abs(h.w - (size / 2 + inX)) < 0.6 && Math.abs(h.h - (size / 2 + inY)) < 0.6 && Math.abs(h.dx - cx) <= 1 && Math.abs(h.dy - cy) <= 1 && Math.abs(h.dw - 12) < 0.5 && h.hidden === 'true';
  };
  /** The selection outline sits on the box the selected part's `at` gives. */
  const selMatches = async (pg, i) => {
    const g = await grid(pg), s = await selBox(pg), a = (await design(pg)).root.children[i]?.at;
    return !!g && !!s && !!a && Math.abs(s.x - (g.x + (a.x - 1) * g.cell)) <= 1.5 && Math.abs(s.w - a.w * g.cell) <= 1.5 && Math.abs(s.y - (g.y + (a.y - 1) * g.cell)) <= 1.5 && Math.abs(s.h - a.h * g.cell) <= 1.5;
  };
  check('no advice line under the workbench tile (it is under Preview\'s narrow tile)', await rs.evaluate(`!${WR}.querySelector('.too-small')`));
  const adv0 = await text(rs, PR, '.prev-small');
  check('Preview\'s note under the 150 px tile: the starter\'s switch drawn 16 px high, the slider\'s box 20 px; a plain note, not a live region',
    adv0 === 'On a tile this narrow, Switch is 16 px high: hard to press. On a tile this narrow, Brightness slider is 20 px high: hard to press.'
    && await rs.evaluate(`(() => { const n = ${PR}.querySelector('.prev-small'); return !n.hasAttribute('role') && !n.hasAttribute('aria-live'); })()`), adv0);
  check('nothing selected: no handles', (await handlesOf(rs)).length === 0);
  await click(rs, WR, '.outline [data-path="root.children.0"]');
  {
    const g = await grid(rs);
    await rs.clickAt({ x: g.x + 10.5 * g.cell, y: g.y + g.cell }); await rs.evaluate(settle);
  }
  check('the starter\'s name selected, a press at the centre of the switch selects the switch (no handle of the name takes it)',
    (await rs.evaluate(`${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path`)) === 'root.children.1' && atOf(await design(rs), 0) === JSON.stringify({ x: 1, y: 1, w: 9, h: 1 }),
    await rs.evaluate(`${WR}.querySelector('.outline [aria-current="true"]')?.dataset.path`));
  await click(rs, WR, '.outline [data-path="root.children.3"]');
  await rs.evaluate(settle);
  let rg = await grid(rs);
  let hs = await handlesOf(rs);
  {
    const box = { x: rg.x, y: rg.y + 4 * rg.cell, w: 4 * rg.cell, h: rg.cell };
    check('the Brightness value (4 × 1) selected: four handles on its corners, 12 px drawn, hidden from assistive technology; each takes 12 px outward and at most a quarter of the box inward',
      JSON.stringify(hs.map(h => h.c)) === '["nw","ne","sw","se"]' && hs.every(h => hitOk(h, box, 24)), JSON.stringify({ hs, box }));
  }
  let r0 = await undoSteps(rs);
  let mid = null;
  await rs.drag(await handleAt(rs, 'se'), corner(rg, 6, 6), { steps: 10, beforeRelease: async () => { await rs.evaluate(settle); mid = await selBox(rs); } });
  await rs.evaluate(settle);
  check('the bottom right handle dragged two cells right and one down: a live outline 6 × 2 while dragging',
    !!mid && Math.abs(mid.w - 6 * rg.cell) <= 1 && Math.abs(mid.h - 2 * rg.cell) <= 1 && Math.abs(mid.x - rg.x) <= 1, JSON.stringify({ mid, rg }));
  check('…let go: 6 × 2 at column 1, row 5 (the top left kept), one undo step, said',
    atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 6, h: 2 }) && (await undoSteps(rs)) === r0 + 1 && (await say(rs)) === 'Brightness value is now 6 wide, 2 high',
    JSON.stringify({ at: atOf(await design(rs), 3), why: await say(rs) }));
  // The top left handle dragged up over the slider (rows 3–4) and back.
  rg = await grid(rs);
  const keepR = JSON.stringify(await design(rs));
  r0 = await undoSteps(rs);
  let over = null, overWhy = null;
  {
    const a = await handleAt(rs, 'nw'), b = corner(rg, 0, 3);
    await rs.mouse.move(a.x, a.y, false); await rs.mouse.down(a.x, a.y);
    for (let i = 1; i <= 6; i++) await rs.mouse.move(a.x, a.y + (b.y - a.y) * i / 6, true);
    await sleep(60); await rs.evaluate(settle);
    over = await selBox(rs); overWhy = await say(rs);
    for (let i = 5; i >= 0; i--) await rs.mouse.move(a.x, a.y + (b.y - a.y) * i / 6, true);
    await sleep(60); await rs.mouse.up(a.x, a.y); await sleep(60);
  }
  await rs.evaluate(settle);
  check('the top left handle dragged up over the slider: the outline keeps the last size that fits (rows 5–6), the reason said',
    !!over && Math.abs(over.y - (rg.y + 4 * rg.cell)) <= 1 && Math.abs(over.h - 2 * rg.cell) <= 1 && overWhy === 'Another part is there.', JSON.stringify({ over, overWhy, rg }));
  check('…and back to where it began: no edit, no undo step', JSON.stringify(await design(rs)) === keepR && (await undoSteps(rs)) === r0);
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'se'), { x: rg.x + rg.w + 200, y: corner(rg, 0, 6).y }, { steps: 10 });
  await rs.evaluate(settle);
  check('the bottom right handle dragged far past the right edge: 12 wide, flush with it', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 12, h: 2 }), atOf(await design(rs), 3));
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'se'), { x: rg.x - 100, y: rg.y + 2 * rg.cell }, { steps: 12 });
  await rs.evaluate(settle);
  check('…and up past its own top left: least 1 × 1, at its top left cell', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 1, h: 1 }), atOf(await design(rs), 3));
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'ne'), corner(rg, 4, 4), { steps: 8 });
  await rs.evaluate(settle);
  check('the top right handle: the bottom left kept — 4 wide', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 4, h: 1 }), atOf(await design(rs), 3));
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'sw'), corner(rg, 0, 6), { steps: 8 });
  await rs.evaluate(settle);
  check('the bottom left handle: the top right kept — 2 high', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 4, h: 2 }), atOf(await design(rs), 3));
  // The corners that move the top left cell.
  await setInput(rs, SET, '#dz-set-at-x', '5', 'change'); await rs.evaluate(settle);
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'nw'), corner(rg, 2, 4), { steps: 8 });
  await rs.evaluate(settle);
  check('the top left handle dragged two cells left: the left edge moves to column 3, the bottom right kept', atOf(await design(rs), 3) === JSON.stringify({ x: 3, y: 5, w: 6, h: 2 }), atOf(await design(rs), 3));
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'ne'), corner(rg, 10, 5), { steps: 8 });
  await rs.evaluate(settle);
  check('the top right handle dragged right and down: the top moves to row 6, the right edge to column 10', atOf(await design(rs), 3) === JSON.stringify({ x: 3, y: 6, w: 8, h: 1 }), atOf(await design(rs), 3));
  rg = await grid(rs);
  await rs.drag(await handleAt(rs, 'sw'), corner(rg, 1, 8), { steps: 8 });
  await rs.evaluate(settle);
  check('the bottom left handle dragged left and down: the left edge to column 2, the bottom to row 8', atOf(await design(rs), 3) === JSON.stringify({ x: 2, y: 6, w: 9, h: 3 }), atOf(await design(rs), 3));
  for (const [k, v] of [['w', '4'], ['h', '2'], ['x', '1'], ['y', '5']]) await setInput(rs, SET, `#dz-set-at-${k}`, v, 'change');
  await rs.evaluate(settle);
  check('(back to 4 × 2 at column 1, row 5 by the fields)', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 4, h: 2 }), atOf(await design(rs), 3));

  section('canvas resize: a resize ended by Escape, by Ctrl+Z and by its handle leaving the page');
  {
    rg = await grid(rs);
    const keep = JSON.stringify(await design(rs));
    r0 = await undoSteps(rs);
    const a = await handleAt(rs, 'se'), b = corner(rg, 8, 7);
    await rs.evaluate(`${WR}.querySelector('.overlay').focus()`);
    await rs.mouse.move(a.x, a.y, false); await rs.mouse.down(a.x, a.y);
    for (let i = 1; i <= 6; i++) await rs.mouse.move(a.x + (b.x - a.x) * i / 6, a.y + (b.y - a.y) * i / 6, true);
    await rs.key('Escape', 'Escape', 27);
    await rs.mouse.up(b.x, b.y); await sleep(80); await rs.evaluate(settle);
    check('Escape mid-resize, then let go: no edit, no undo step, the outline back on the part',
      JSON.stringify(await design(rs)) === keep && (await undoSteps(rs)) === r0 && await rs.evaluate(`!${WB}._resizing`) && await selMatches(rs, 3));
  }
  {
    rg = await grid(rs);
    r0 = await undoSteps(rs);
    const now = JSON.stringify(await design(rs));
    const a = await handleAt(rs, 'se'), b = corner(rg, 8, 7);
    await rs.evaluate(`${WR}.querySelector('.overlay').focus()`);
    await rs.mouse.move(a.x, a.y, false); await rs.mouse.down(a.x, a.y);
    for (let i = 1; i <= 6; i++) await rs.mouse.move(a.x + (b.x - a.x) * i / 6, a.y + (b.y - a.y) * i / 6, true);
    await rs.key('z', 'KeyZ', 90, 2); await rs.evaluate(settle);
    const undone = JSON.stringify(await design(rs));
    await rs.mouse.up(b.x, b.y); await sleep(80); await rs.evaluate(settle);
    check('Ctrl+Z mid-resize, then let go: only the undo — the release commits nothing',
      undone !== now && JSON.stringify(await design(rs)) === undone && (await undoSteps(rs)) === r0 - 1 && await rs.evaluate(`!${WB}._resizing`), JSON.stringify({ steps: await undoSteps(rs), r0 }));
    await rs.evaluate(`${WR}.querySelector('.overlay').focus()`);
    await rs.key('Z', 'KeyZ', 90, 2 | 8); await rs.evaluate(settle);
    await click(rs, WR, '.outline [data-path="root.children.3"]');
    check('(Ctrl+Shift+Z: back to where it was; the outline on the part)', JSON.stringify(await design(rs)) === now && await selMatches(rs, 3));
  }
  {
    // Another part selected from the outline while a corner is held: the handle leaves the page.
    rg = await grid(rs);
    const keep = JSON.stringify(await design(rs));
    r0 = await undoSteps(rs);
    const a = await handleAt(rs, 'se'), b = corner(rg, 8, 7);
    await rs.mouse.move(a.x, a.y, false); await rs.mouse.down(a.x, a.y);
    for (let i = 1; i <= 4; i++) await rs.mouse.move(a.x + (b.x - a.x) * i / 4, a.y + (b.y - a.y) * i / 4, true);
    await rs.evaluate(`${WR}.querySelector('.outline [data-path="root.children.0"]').click()`); await rs.evaluate(settle);
    await rs.mouse.up(b.x, b.y); await sleep(80); await rs.evaluate(settle);
    check('another part selected mid-resize, then let go: no edit, the resize gone, the outline on the new selection',
      JSON.stringify(await design(rs)) === keep && (await undoSteps(rs)) === r0 && await rs.evaluate(`!${WB}._resizing`) && await selMatches(rs, 0));
    await click(rs, WR, '.outline [data-path="root.children.3"]');
    rg = await grid(rs);
    await rs.drag(await handleAt(rs, 'se'), corner(rg, 5, 6), { steps: 6 });
    await rs.evaluate(settle);
    check('…and a new resize then works: 5 wide', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 5, h: 2 }), atOf(await design(rs), 3));
    await setInput(rs, SET, '#dz-set-at-w', '4', 'change'); await rs.evaluate(settle);
  }

  section('canvas resize: arrow keys move, Shift+arrows size, and keep their own meaning elsewhere');
  await rs.evaluate(`${WR}.querySelector('.overlay').focus()`);
  r0 = await undoSteps(rs);
  await rs.key('ArrowRight', 'ArrowRight', 39); await rs.evaluate(settle);
  check('Right (focus on the tile): one cell right, said', atOf(await design(rs), 3) === JSON.stringify({ x: 2, y: 5, w: 4, h: 2 }) && (await say(rs)) === 'Brightness value moved to column 2, row 5',
    JSON.stringify({ at: atOf(await design(rs), 3), why: await say(rs) }));
  await rs.key('ArrowRight', 'ArrowRight', 39, 8); await rs.evaluate(settle);
  check('Shift+Right: one cell wider, the top left kept, said', atOf(await design(rs), 3) === JSON.stringify({ x: 2, y: 5, w: 5, h: 2 }) && (await say(rs)) === 'Brightness value is now 5 wide, 2 high',
    JSON.stringify({ at: atOf(await design(rs), 3), why: await say(rs) }));
  await rs.key('ArrowUp', 'ArrowUp', 38, 8); await rs.evaluate(settle);
  check('Shift+Up: one cell lower', atOf(await design(rs), 3) === JSON.stringify({ x: 2, y: 5, w: 5, h: 1 }), atOf(await design(rs), 3));
  await rs.key('ArrowUp', 'ArrowUp', 38, 8); await rs.evaluate(settle);
  check('Shift+Up at one cell high: refused, said', atOf(await design(rs), 3) === JSON.stringify({ x: 2, y: 5, w: 5, h: 1 }) && (await say(rs)) === 'It is already one cell high.', await say(rs));
  await rs.key('ArrowUp', 'ArrowUp', 38); await rs.evaluate(settle);
  check('Up onto the slider: refused, said', atOf(await design(rs), 3) === JSON.stringify({ x: 2, y: 5, w: 5, h: 1 }) && (await say(rs)) === 'Another part is there.', await say(rs));
  check('…three edits, three undo steps', (await undoSteps(rs)) === r0 + 3);
  await click(rs, WR, '.outline [data-path="root.children.3"]');
  await rs.evaluate(`${WR}.querySelector('.outline [data-path="root.children.3"]').focus()`);
  await rs.key('ArrowLeft', 'ArrowLeft', 37); await rs.evaluate(settle);
  check('Left with focus on its outline row: one cell left, and focus stays on that row',
    atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 5, h: 1 }) && (await rs.evaluate(`${DEEP}?.dataset?.path`)) === 'root.children.3', atOf(await design(rs), 3));
  await rs.key('ArrowDown', 'ArrowDown', 40, 8); await rs.evaluate(settle);
  check('Shift+Down there: one cell higher', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 5, h: 2 }), atOf(await design(rs), 3));
  const keepK = JSON.stringify(await design(rs));
  await rs.evaluate(`${WR}.querySelector('.outline .moves [data-dir="down"]').focus()`);
  await rs.key('ArrowRight', 'ArrowRight', 39); await rs.key('ArrowRight', 'ArrowRight', 39, 8);
  await rs.evaluate(`${SET}.querySelector('#dz-set-unit').focus()`);
  await rs.key('ArrowLeft', 'ArrowLeft', 37); await rs.key('ArrowLeft', 'ArrowLeft', 37, 8);
  await rs.evaluate(`${WR}.querySelector('#dz-device').focus()`);
  await rs.key('ArrowDown', 'ArrowDown', 40, 8);
  await rs.evaluate(settle);
  check('arrows on a move button, in a text field and on the device picker (with Shift) move or size nothing', JSON.stringify(await design(rs)) === keepK);
  await click(rs, WR, '.outline [data-path="root.children.3"]');

  section('canvas resize: Width and Height in a part\'s settings');
  const fieldVals = () => rs.evaluate(`['x', 'y', 'w', 'h'].map(k => [${SET}.querySelector('#dz-set-at-' + k)?.value ?? null, ${SET}.querySelector('label[for="dz-set-at-' + k + '"]')?.textContent.replace(/\\s+/g, ' ').trim() ?? null])`);
  const fv = await fieldVals();
  check('Column, Row, Width and Height, with their ranges', JSON.stringify(fv) === JSON.stringify([['1', 'Column 1–8'], ['5', 'Row 1–47'], ['5', 'Width cells, 1–12'], ['2', 'Height cells, 1–44']]), JSON.stringify(fv));
  r0 = await undoSteps(rs);
  await setInput(rs, SET, '#dz-set-at-w', '3', 'change');
  check('Width 3: one undo step, said', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 3, h: 2 }) && (await undoSteps(rs)) === r0 + 1 && (await say(rs)) === 'Brightness value is now 3 wide, 2 high',
    JSON.stringify({ at: atOf(await design(rs), 3), why: await say(rs) }));
  await setInput(rs, SET, '#dz-set-at-w', '40', 'change');
  check('Width 40: kept inside the 12 columns, and the field says 12', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 12, h: 2 }) && (await rs.evaluate(`${SET}.querySelector('#dz-set-at-w').value`)) === '12', atOf(await design(rs), 3));
  await setInput(rs, SET, '#dz-set-at-h', '1', 'change');
  check('Height 1', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 12, h: 1 }), atOf(await design(rs), 3));
  await rs.evaluate(`${WR}.querySelector('.overlay').focus()`);
  await rs.key('ArrowRight', 'ArrowRight', 39, 8); await rs.evaluate(settle);
  check('Shift+Right at column 12: refused, said', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 12, h: 1 }) && (await say(rs)) === 'That is past the edge of the tile.', await say(rs));
  await setInput(rs, SET, '#dz-set-at-y', '48', 'change'); await rs.evaluate(settle);
  await rs.evaluate(`${WR}.querySelector('.overlay').focus()`);
  await rs.key('ArrowDown', 'ArrowDown', 40, 8); await rs.evaluate(settle);
  check('Shift+Down on the last row (48): refused, said', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 48, w: 12, h: 1 }) && (await say(rs)) === 'That is past the edge of the tile.',
    JSON.stringify({ at: atOf(await design(rs), 3), why: await say(rs) }));
  await setInput(rs, SET, '#dz-set-at-y', '5', 'change'); await rs.evaluate(settle);
  await setInput(rs, SET, '#dz-set-at-y', '3', 'change');
  check('(Row 3, onto the slider: refused, the field back at 5)', atOf(await design(rs), 3) === JSON.stringify({ x: 1, y: 5, w: 12, h: 1 }) && (await rs.evaluate(`${SET}.querySelector('#dz-set-at-y').value`)) === '5');
  // Width and Height refused, and emptied, on the name beside the switch and over the slider.
  await click(rs, WR, '.outline [data-path="root.children.0"]');
  r0 = await undoSteps(rs);
  await setInput(rs, SET, '#dz-set-at-w', '10', 'change');
  check('the name\'s Width 10, onto the switch: refused, the field back at 9, the reason said',
    atOf(await design(rs), 0) === JSON.stringify({ x: 1, y: 1, w: 9, h: 1 }) && (await rs.evaluate(`${SET}.querySelector('#dz-set-at-w').value`)) === '9' && (await say(rs)) === 'Another part is there.',
    JSON.stringify({ at: atOf(await design(rs), 0), why: await say(rs) }));
  await setInput(rs, SET, '#dz-set-at-h', '3', 'change');
  check('…its Height 3, onto the slider: refused, the field back at 1',
    atOf(await design(rs), 0) === JSON.stringify({ x: 1, y: 1, w: 9, h: 1 }) && (await rs.evaluate(`${SET}.querySelector('#dz-set-at-h').value`)) === '1' && (await say(rs)) === 'Another part is there.',
    JSON.stringify({ at: atOf(await design(rs), 0), why: await say(rs) }));
  await setInput(rs, SET, '#dz-set-at-w', '', 'change');
  await setInput(rs, SET, '#dz-set-at-h', '', 'change');
  {
    const wh = await rs.evaluate(`[${SET}.querySelector('#dz-set-at-w').value, ${SET}.querySelector('#dz-set-at-h').value]`);
    check('…Width and Height emptied: nothing changes, the fields show 9 and 1, no undo step',
      atOf(await design(rs), 0) === JSON.stringify({ x: 1, y: 1, w: 9, h: 1 }) && (await undoSteps(rs)) === r0 && JSON.stringify(wh) === '["9","1"]', JSON.stringify(wh));
  }
  // A 1 × 1 part: its middle moves it, its corner sizes it.
  await click(rs, WR, '.outline [data-path="root.children.3"]');
  await setInput(rs, SET, '#dz-set-at-w', '1', 'change'); await rs.evaluate(settle);
  rg = await grid(rs);
  await rs.drag(cellXY(rg, 1, 5), cellXY(rg, 3, 6), { steps: 8 });
  await rs.evaluate(settle);
  check('a selected 1 × 1 part pressed at its centre and dragged: it moves (column 3, row 6)', atOf(await design(rs), 3) === JSON.stringify({ x: 3, y: 6, w: 1, h: 1 }), atOf(await design(rs), 3));
  rg = await grid(rs);
  await rs.drag({ x: rg.x + 3 * rg.cell - 2, y: rg.y + 6 * rg.cell - 2 }, corner(rg, 4, 7), { steps: 8 });
  await rs.evaluate(settle);
  check('…pressed 2 px inside its bottom right corner: it is sized (2 × 2), not moved', atOf(await design(rs), 3) === JSON.stringify({ x: 3, y: 6, w: 2, h: 2 }), atOf(await design(rs), 3));
  await rs.clickAt(await centre(rs, `${R}.querySelector('header .save')`)); await sleep(300); await rs.evaluate(settle);
  const savedRz = await rs.evaluate(`(() => { const d = (window.__userData.ha_device_dashboard_designs?.designs ?? []).find(x => x.id === 'ljos_a_striga'); return d ? JSON.stringify(d.design) : null; })()`);
  check('Save stores the resized design as it is on the workbench', savedRz === JSON.stringify(await design(rs)), savedRz);

  section('canvas resize: Preview\'s 150 px tile and its note; Live controls leaves that tile inert');
  await click(rs, R, '.back');
  await click(rs, R, '.dash .row[data-id="litid_a_striga"] .open'); await sleep(300); await rs.evaluate(settle); await sleep(200); await rs.evaluate(settle);
  check('a 3 × 2 switch: the note under the narrow tile', (await text(rs, PR, '.prev-small')) === 'On a tile this narrow, Switch is 16 px high: hard to press.', await text(rs, PR, '.prev-small'));
  const nw = await rs.evaluate(`(() => { const h = ${PR}.querySelector('.prev-narrow-host'); const c = h?.querySelector('ha-device-dashboard'); const t = c?.shadowRoot?.querySelector('.tile');
    const sw = c?.shadowRoot?.querySelector('.dz-toggle'); return h ? { tile: t?.getBoundingClientRect().width ?? null, inert: c?.inert, sw: sw ? sw.getBoundingClientRect().height : null,
      cap: ${PR}.querySelector('.prev-narrow-cap')?.textContent.trim(), main: ${PCARD} !== c, after: !!h.nextElementSibling?.classList.contains('prev-small') } : null; })()`);
  check('Preview: one more tile, 150 px wide, inert, captioned, the note under it; the switch drawn there is the 16 px the note says (15.6 worked out)',
    !!nw && Math.abs(nw.tile - 150) <= 1 && nw.inert === true && nw.main && nw.after && /^(Herbergi dimmer|Stofa loftljós) on a narrow tile \(150 px\), as a wall panel shows it\.$/.test(nw.cap ?? '')
    && Math.abs(nw.sw - 15.64) <= 1, JSON.stringify(nw));
  await rs.clickAt(await centre(rs, `${PR}.querySelector('#dz-live')`)); await rs.evaluate(settle);
  const liveN = await rs.evaluate(`(() => { const c = ${PR}.querySelector('.prev-narrow-host ha-device-dashboard'); const t = c?.shadowRoot?.querySelector('.dz-toggle'); t?.click();
    t?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true })); t?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true }));
    return { live: ${PR}.querySelector('#dz-live').checked && ${PCARD}.inert === false, inert: c?.inert, pressed: !!t }; })()`);
  await sleep(300);
  check('Live controls on: the preview card is live, the narrow tile stays inert, and a scripted press on its switch makes no service call',
    liveN.live && liveN.inert === true && liveN.pressed && (await actuations(rs)).length === 0, JSON.stringify({ liveN, calls: await actuations(rs) }));
  await rs.clickAt(await centre(rs, `${PR}.querySelector('#dz-live')`)); await rs.evaluate(settle);
  await click(rs, WR, '.outline [data-path="root.children.1"]');
  await rs.evaluate(`${WR}.querySelector('.outline [data-path="root.children.1"]').focus()`);
  await rs.key('ArrowRight', 'ArrowRight', 39, 8); await rs.key('ArrowRight', 'ArrowRight', 39, 8); await rs.evaluate(settle);
  check('Shift+Right twice: a 5 × 2 switch is held back by its height, 19 px — the note stays',
    atOf(await design(rs), 1) === JSON.stringify({ x: 8, y: 1, w: 5, h: 2 }) && (await text(rs, PR, '.prev-small')) === 'On a tile this narrow, Switch is 19 px high: hard to press.',
    JSON.stringify({ at: atOf(await design(rs), 1), note: await text(rs, PR, '.prev-small') }));
  await rs.key('ArrowDown', 'ArrowDown', 40, 8); await rs.evaluate(settle);
  check('Shift+Down: 5 × 3, 27 px, and the note goes', atOf(await design(rs), 1) === JSON.stringify({ x: 8, y: 1, w: 5, h: 3 }) && !(await rs.evaluate(`!!${PR}.querySelector('.prev-small')`)),
    atOf(await design(rs), 1));
  rg = await grid(rs);
  await rs.drag(await centre(rs, `${WR}.querySelector('[data-part="row"]')`), { x: rg.x + 3.5 * rg.cell, y: rg.y + 4.5 * rg.cell }, { steps: 10 });
  await rs.evaluate(settle);
  let lz = await design(rs);
  const rowI = lz.root.children.findIndex(c => c.type === 'row');
  await rs.clickAt(await centre(rs, `${WR}.querySelector('[data-part="switch"]')`)); await rs.evaluate(settle);
  lz = await design(rs);
  check('(a Row 6 × 4 on the canvas, a Switch tapped into it: 40 px, no note)', rowI >= 0 && lz.root.children[rowI]?.children?.[0]?.type === 'toggle' && !(await rs.evaluate(`!!${PR}.querySelector('.prev-small')`)),
    JSON.stringify(lz.root.children));
  await click(rs, WR, `.outline [data-path="root.children.${rowI}"]`);
  await setInput(rs, SET, '#dz-set-at-h', '2', 'change'); await rs.evaluate(settle);
  check('the Row made 2 high: the note names the Row and the switch in it', (await text(rs, PR, '.prev-small')) === 'On a tile this narrow, Row (with Switch in it) is 20 px high: hard to press.', await text(rs, PR, '.prev-small'));
  check('a part inside the Row selected: no handles (its Row sizes it)', await (async () => {
    await click(rs, WR, `.outline [data-path="root.children.${rowI}.children.0"]`); return (await handlesOf(rs)).length === 0; })());
  await rs.clickAt(await centre(rs, `${R}.querySelector('header .save')`)); await sleep(300); await rs.evaluate(settle);
  await click(rs, R, '.back');
  await click(rs, R, '.dash .row[data-id="afl_i_linu"] .open'); await sleep(300); await rs.evaluate(settle);
  await click(rs, WR, '.outline [data-path="root.children.1"]');
  check('a column design: no handles, no note, no 150 px tile in Preview',
    await rs.evaluate(`!${WR}.querySelector('.handle, .too-small') && !${PR}.querySelector('.prev-narrow-host, .prev-narrow-cap, .prev-small')`));
  check('no service call, and no uncaught exception', (await actuations(rs)).length === 0 && rs.errors.length === 0, JSON.stringify(rs.errors));
  await rs.close();

  section('canvas resize on a phone (412 × 915, touch): 28 px handles, every corner by a finger');
  const rp = await newPage('dist', cvCfg, [412, 915]);
  await rp.phone();
  await openDesigner(rp);
  await click(rp, R, '.dash .row[data-id="ljos_a_striga"] .open'); await sleep(400); await rp.evaluate(settle);
  let pgr = await grid(rp);
  await rp.touch.tap(cellXY(pgr, 2, 5)); await rp.evaluate(settle);
  hs = await handlesOf(rp);
  {
    const box = { x: pgr.x, y: pgr.y + 4 * pgr.cell, w: 4 * pgr.cell, h: pgr.cell };
    check('a tap selects the value: four handles, 14 px outward and at most a quarter of the box inward (28 px areas)', hs.length === 4 && hs.every(h => hitOk(h, box, 28)), JSON.stringify({ hs, box }));
  }
  const rp0 = await undoSteps(rp);
  pgr = await grid(rp);
  await rp.touch.drag(await handleAt(rp, 'se'), corner(pgr, 7, 6), 12);
  await rp.evaluate(settle);
  check('a finger drags the bottom right handle: 7 × 2, one undo step',
    atOf(await design(rp), 3) === JSON.stringify({ x: 1, y: 5, w: 7, h: 2 }) && (await undoSteps(rp)) === rp0 + 1, atOf(await design(rp), 3));
  pgr = await grid(rp);
  await rp.touch.drag(cellXY(pgr, 3, 5), cellXY(pgr, 6, 5), 12);
  await rp.evaluate(settle);
  check('…and a finger inside the part still moves it: column 4', atOf(await design(rp), 3) === JSON.stringify({ x: 4, y: 5, w: 7, h: 2 }), atOf(await design(rp), 3));
  pgr = await grid(rp);
  await rp.touch.drag(await handleAt(rp, 'nw'), corner(pgr, 2, 4), 12);
  await rp.evaluate(settle);
  check('the top left handle by a finger: the left edge to column 3', atOf(await design(rp), 3) === JSON.stringify({ x: 3, y: 5, w: 8, h: 2 }), atOf(await design(rp), 3));
  pgr = await grid(rp);
  await rp.touch.drag(await handleAt(rp, 'ne'), corner(pgr, 9, 5), 12);
  await rp.evaluate(settle);
  check('the top right handle by a finger: the top to row 6, the right edge to column 9', atOf(await design(rp), 3) === JSON.stringify({ x: 3, y: 6, w: 7, h: 1 }), atOf(await design(rp), 3));
  pgr = await grid(rp);
  await rp.touch.drag(await handleAt(rp, 'sw'), corner(pgr, 1, 8), 12);
  await rp.evaluate(settle);
  check('the bottom left handle by a finger: the left edge to column 2, the bottom to row 8', atOf(await design(rp), 3) === JSON.stringify({ x: 2, y: 6, w: 8, h: 3 }), atOf(await design(rp), 3));
  {
    // A touch the browser cancels (pointercancel) mid-resize.
    pgr = await grid(rp);
    const keep = JSON.stringify(await design(rp)), s0 = await undoSteps(rp);
    const a = await handleAt(rp, 'se'), b = corner(pgr, 12, 10);
    await rp.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] }); await sleep(50);
    for (let i = 1; i <= 6; i++) { await rp.S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }] }); await sleep(20); }
    await rp.S('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await sleep(300); await rp.evaluate(settle);
    check('pointercancel mid-resize (a cancelled touch): no edit, no undo step, the outline on the part',
      JSON.stringify(await design(rp)) === keep && (await undoSteps(rp)) === s0 && await rp.evaluate(`!${WB}._resizing`) && await selMatches(rp, 3));
  }
  {
    // A second finger on the tile while a corner is held: it starts nothing; both lifted, the next resize works.
    pgr = await grid(rp);
    const keep = JSON.stringify(await design(rp));
    const a = await handleAt(rp, 'se'), b = corner(pgr, 11, 8), two = cellXY(pgr, 2, 1);
    await rp.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] }); await sleep(50);
    for (let i = 1; i <= 4; i++) { await rp.S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4, id: 1 }] }); await sleep(20); }
    await rp.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x, y: b.y, id: 1 }, { x: two.x, y: two.y, id: 2 }] }); await sleep(50);
    for (let i = 1; i <= 4; i++) { await rp.S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x, y: b.y, id: 1 }, { x: two.x, y: two.y + 15 * i, id: 2 }] }); await sleep(20); }
    await rp.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300); await rp.evaluate(settle);
    const d2 = await design(rp);
    const name0 = JSON.parse(keep).root.children[0].at;
    check('a second finger on the tile mid-resize moves no part; both lifted, nothing is left held',
      atOf(d2, 0) === JSON.stringify(name0) && await rp.evaluate(`!${WB}._resizing && !${WB}._drag`),
      JSON.stringify({ value: atOf(d2, 3), name: atOf(d2, 0) }));
    await rp.evaluate(settle);
    for (const [k, v] of [['w', '8'], ['h', '3']]) await setInput(rp, SET, `#dz-set-at-${k}`, v, 'change');
    await rp.evaluate(settle);
    pgr = await grid(rp);
    await rp.touch.drag(await handleAt(rp, 'se'), corner(pgr, 10, 8), 10);
    await rp.evaluate(settle);
    check('…a new resize then works (9 wide), and the outline is on the selected part', atOf(await design(rp), 3) === JSON.stringify({ x: 2, y: 6, w: 9, h: 3 }) && await selMatches(rp, 3), atOf(await design(rp), 3));
  }
  {
    // A 1 × 1 part on the phone: the middle half is the part's own.
    await setInput(rp, SET, '#dz-set-at-w', '1', 'change'); await setInput(rp, SET, '#dz-set-at-h', '1', 'change');
    await rp.evaluate(settle);
    pgr = await grid(rp);
    await rp.touch.drag(cellXY(pgr, 2, 6), cellXY(pgr, 5, 7), 12);
    await rp.evaluate(settle);
    check('a selected 1 × 1 part, a finger on its centre: it moves (column 5, row 7)', atOf(await design(rp), 3) === JSON.stringify({ x: 5, y: 7, w: 1, h: 1 }), atOf(await design(rp), 3));
    pgr = await grid(rp);
    await rp.touch.drag({ x: pgr.x + 5 * pgr.cell - 2, y: pgr.y + 7 * pgr.cell - 2 }, corner(pgr, 7, 8), 12);
    await rp.evaluate(settle);
    check('…a finger 2 px inside its bottom right corner: it is sized (3 × 2)', atOf(await design(rp), 3) === JSON.stringify({ x: 5, y: 7, w: 3, h: 2 }), atOf(await design(rp), 3));
  }
  {
    const keep = JSON.stringify(await design(rp));
    const t0 = await rp.evaluate(`${WB}.tab`);
    await rp.evaluate(`${WR}.querySelector('[role="tab"][aria-selected="true"]').focus()`);
    await rp.key('ArrowRight', 'ArrowRight', 39); await rp.evaluate(settle); await sleep(100);
    const t1 = await rp.evaluate(`${WB}.tab`);
    check('a canvas part selected, an arrow on the tab strip still changes the tab and moves nothing', t1 !== t0 && JSON.stringify(await design(rp)) === keep, JSON.stringify({ t0, t1 }));
  }
  check('no service call, and no uncaught exception', (await actuations(rp)).length === 0 && rp.errors.length === 0, JSON.stringify(rp.errors));
  await rp.close();

  if (CANVAS_SHOT) {
    // The same design as YAML gives it, opened from the dashboard, desktop and phone.
    const sa = await newPage('dist', cvCfg);
    await openDesigner(sa);
    await click(sa, R, '.dash .row[data-id="ljos_a_striga"] .open');
    await sleep(400); await sa.evaluate(settle); await sleep(300); await sa.evaluate(settle);
    await sa.shot(CANVAS_SHOT.replace('{v}', ''));
    await sa.close();
    const sb = await newPage('dist', cvCfg, [412, 915]);
    await sb.phone();
    await openDesigner(sb);
    await click(sb, R, '.dash .row[data-id="ljos_a_striga"] .open');
    await sleep(400); await sb.evaluate(settle); await sleep(300); await sb.evaluate(settle);
    await sb.shot(CANVAS_SHOT.replace('{v}', '-phone'));
    await sb.close();
    console.log(`(canvas screenshots saved beside ${CANVAS_SHOT.replace('{v}', '')})`);
  }
  if (RESIZE_SHOT) {
    // The same design with its switch selected, desktop and phone, and the phone's Preview tab.
    const sa = await newPage('dist', cvCfg);
    await openDesigner(sa);
    await click(sa, R, '.dash .row[data-id="ljos_a_striga"] .open');
    await sleep(400); await sa.evaluate(settle);
    await click(sa, WR, '.outline [data-path="root.children.1"]');
    await sleep(300); await sa.evaluate(settle); await sa.mouse.move(2, 790, false);
    await sa.evaluate(`${D}._toast = undefined`); await sleep(150);
    await sa.shot(RESIZE_SHOT.replace('{v}', ''));
    await sa.close();
    const sb = await newPage('dist', cvCfg, [412, 915]);
    await sb.phone();
    await openDesigner(sb);
    await click(sb, R, '.dash .row[data-id="ljos_a_striga"] .open');
    await sleep(400); await sb.evaluate(settle);
    await chooseTab(sb, 'outline');
    await sb.touch.tap(await centre(sb, `${WR}.querySelector('.outline [data-path="root.children.1"]')`));
    await sleep(300); await sb.evaluate(settle); await sb.mouse.move(2, 900, false);
    await sb.evaluate(`${D}._toast = undefined`); await sleep(150);
    await sb.shot(RESIZE_SHOT.replace('{v}', '-phone'));
    await chooseTab(sb, 'preview');
    await sleep(400); await sb.evaluate(settle); await sleep(300); await sb.evaluate(settle);
    // The narrow tile's note sits below a phone's fold: bring it into view.
    await sb.evaluate(`${PR}.querySelector('.prev-small')?.scrollIntoView({ block: 'end' })`); await sleep(200);
    await sb.shot(RESIZE_SHOT.replace('{v}', '-preview'));
    await sb.close();
    console.log(`(resize screenshots saved beside ${RESIZE_SHOT.replace('{v}', '')})`);
  }
  }
  }

  // ── a device's own sensors: a PC whose readings have no role ──
  if (!FREE_ONLY && !VIEWS_ONLY && !CANVAS_ONLY) {
  /** The node at a path such as `root.children.0.children.1`. */
  const nodeAtPath = (d, path) => path.split('.').slice(1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), d.root);
  /** A design for the PC holding one of its sensors, as YAML gives it. */
  const TOLVA = { name: 'Tölvan', applies_to: ['sensor'], root: { type: 'column', style: { gap: 8 }, children: [
    { type: 'text', source: 'name' }, { type: 'value', entity: 'sensor.bordtolva_cpu_load' }] } };
  /** A bar and the PC's role-bound CPU temperature, by entity (YAML). */
  const TOLVUSTIKA = { name: 'Tölvustika', applies_to: ['sensor'], root: { type: 'column', children: [
    { type: 'bar', entity: 'sensor.bordtolva_disk_use' }, { type: 'value', entity: 'sensor.bordtolva_cpu_temperature' }] } };
  /** Sensors of two devices; one no device holds; the PC's on a relay design; a relay's own switch. */
  const TVAER = { name: 'Tvær tölvur', applies_to: ['sensor'], root: { type: 'column', children: [
    { type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'value', entity: 'sensor.netthjonn_temperature' }] } };
  const HORFIN = { name: 'Horfin', applies_to: ['sensor'], root: { type: 'column', children: [{ type: 'value', entity: 'sensor.horfin_maeling' }] } };
  const UTAN = { name: 'Utan', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }] } };
  const ROFI = { name: 'Rofi', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }, { type: 'toggle', entity: 'switch.skrifstofa_2pm_switch_0' }] } };
  const pcCfg = { ...CONFIG, mode: 'universal', designs: { tolvan: TOLVA, tolvustika: TOLVUSTIKA, tvaer: TVAER, horfin: HORFIN, utan: UTAN, rofi: ROFI } };
  /** Open the PC's design from the dashboard list, the PC chosen on the workbench. */
  const openTolva = async (pg) => {
    await openDesigner(pg);
    await click(pg, R, '.dash .row[data-id="tolvan"] .open');
    await sleep(400); await pg.evaluate(settle);
    await pg.evaluate(`(() => { const s = ${WR}.querySelector('#dz-device'); s.value = 'pc'; s.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
    await sleep(300); await pg.evaluate(settle);
  };
  if (SENSORS_SHOT) {
    const sa = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
    await openTolva(sa);
    await click(sa, WR, '.outline [data-path="root.children.1"]');
    await sleep(300); await sa.evaluate(settle); await sa.mouse.move(2, 790, false);
    await sa.evaluate(`${D}._toast = undefined`); await sleep(150);
    await sa.shot(SENSORS_SHOT.replace('{v}', ''));
    await sa.close();
    const sb = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
    await sb.phone();
    await openTolva(sb);
    await chooseTab(sb, 'parts');
    await sleep(300); await sb.evaluate(settle);
    // The sensors sit below the role parts: bring the end of Parts into view.
    await sb.evaluate(`[...${WR}.querySelectorAll('.palette .part')].at(-1)?.scrollIntoView({ block: 'end' })`);
    await sb.evaluate(`${D}._toast = undefined`); await sleep(200);
    await sb.shot(SENSORS_SHOT.replace('{v}', '-phone'));
    await chooseTab(sb, 'outline');
    await sb.touch.tap(await centre(sb, `${WR}.querySelector('.outline [data-path="root.children.1"]')`));
    await sleep(300); await sb.evaluate(settle);
    await chooseTab(sb, 'settings');
    await sleep(300); await sb.evaluate(settle); await sb.mouse.move(2, 900, false);
    await sb.evaluate(`${D}._toast = undefined`); await sleep(150);
    await sb.shot(SENSORS_SHOT.replace('{v}', '-phone-settings'));
    await sb.close();
    console.log(`(sensor screenshots saved beside ${SENSORS_SHOT.replace('{v}', '')})`);
  }

  section('a device\'s own sensors (1280 × 800): Parts lists the PC\'s readings that have no role');
  const sn = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  /** Choose a device in the workbench's picker, as a person does. */
  const pickDevice = async (pg, id) => {
    await pg.evaluate(`(() => { const s = ${WR}.querySelector('#dz-device'); s.value = ${JSON.stringify(id)}; s.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
    await sleep(300); await pg.evaluate(settle);
  };
  const sensorParts = (pg) => pg.evaluate(`[...${WR}.querySelectorAll('.palette .sensors .part')].map(b => [b.dataset.part, b.textContent.trim()])`);
  /** A new sensor design on the laptop with two of its seven same-named
   *  adapters added, the first of them selected. */
  const lapTwins = async (pg) => {
    await openDesigner(pg);
    await click(pg, R, '.new-design');
    await setInput(pg, R, '#dz-new-name', 'Fartölva net');
    await click(pg, R, '.pill[data-kind="sensor"]');
    await click(pg, R, '.create');
    await sleep(300); await pg.evaluate(settle);
    await pickDevice(pg, 'lap');
    for (const h of LAP_HASHES.slice(0, 2)) {
      await pg.evaluate(`${WR}.querySelector('[data-part="sensor:sensor.fartolva_network_${h}"]')?.scrollIntoView({ block: 'nearest' })`);
      await pg.clickAt(await centre(pg, `${WR}.querySelector('[data-part="sensor:sensor.fartolva_network_${h}"]')`));
      await pg.evaluate(settle);
    }
    const said = await text(pg, WR, '.refusal');
    const first = await pg.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].find(b => b.textContent.trim().startsWith('vEthernet'))?.dataset.path ?? null`);
    if (first) await click(pg, WR, `.outline [data-path="${first}"]`);
    await sleep(300); await pg.evaluate(settle);
    await pg.evaluate(`[...${WR}.querySelectorAll('.palette .sensors .part')][0]?.scrollIntoView({ block: 'start' })`);
    return { first, said };
  };
  if (TWINS_SHOT) {
    const sa = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', 2);
    await lapTwins(sa);
    await sa.mouse.move(2, 790, false);
    await sa.evaluate(`${D}._toast = undefined`); await sleep(200);
    await sa.shot(TWINS_SHOT);
    await sa.close();
    console.log(`(twin sensors screenshot saved to ${TWINS_SHOT})`);
  }
  /** Every node reading an entity: its path and entity. */
  const entityNodes = (d) => { const out = []; const walk = (n, path) => { if (n.entity) out.push([path, n.entity, n.type]);
    (n.children ?? []).forEach((c, i) => walk(c, `${path}.children.${i}`)); }; walk(d.root, 'root'); return out; };
  const steps = (pg) => pg.evaluate(`(() => { const h = ${D}._history; let n = 0; while (h.canUndo()) { h.undo(); n++; } for (let i = 0; i < n; i++) h.redo(); return n; })()`);
  const LONG_ID = 'bordtolva_heildarlestur_af_disknum_fra_raesingu_i_baetum_samtals';
  const PC_LIST = [[LONG_ID, LONG_ID], ['cpu_load', 'CPU load'], ['disk_free', 'Disk free'], ['disk_use', 'Disk use'], ['hiti_a', 'Hiti (a)'],
    ['hiti_b', 'Hiti (b)'], ['memory_use', 'Memory use'], ['network_in', 'Network in'],
    ['network_out', 'Network out'], ['processes', 'Processes']].map(([id, l]) => [`sensor:sensor.${id.startsWith('bordtolva_') ? id : `bordtolva_${id}`}`, l])
    .concat([['sensor:binary_sensor.bordtolva_running', 'Running'], ['sensor:sensor.bordtolva_styrikerfi', 'Stýrikerfi'],
      ['sensor:sensor.bordtolva_swap_use', 'Swap use'], ['sensor:sensor.bordtolva_uptime', 'Uptime']]);
  await openDesigner(sn);
  await click(sn, R, '.new-design');
  await setInput(sn, R, '#dz-new-name', 'Skrifstofa tölva');
  await click(sn, R, '.pill[data-kind="sensor"]');
  await click(sn, R, '.create');
  await sleep(300); await sn.evaluate(settle);
  await pickDevice(sn, 'pc');
  const sp0 = await sensorParts(sn);
  const head = await sn.evaluate(`(() => { const hs = [...${WR}.querySelectorAll('.palette h4')]; return { last: hs.at(-1)?.textContent.trim() ?? null, ids: hs.map(h => h.id) }; })()`);
  check('Parts: a last section "This device\'s sensors" with the PC\'s readings no role reads — primary by name, then the two diagnostic ones',
    head.last === 'This device\'s sensors' && JSON.stringify(sp0) === JSON.stringify(PC_LIST), JSON.stringify({ head, sp0 }));
  check('…two with one name told apart by what differs in their object ids ("Hiti (a)")', sp0.filter(s => s[1].startsWith('Hiti (')).length === 2);
  const longW = await sn.evaluate(`(() => { const pal = ${WR}.querySelector('.palette'); const b = ${WR}.querySelector('[data-part="sensor:sensor.${LONG_ID}"]');
    const pr = pal.getBoundingClientRect(), br = b.getBoundingClientRect(); return { wide: pal.scrollWidth - pal.clientWidth, right: br.right, palRight: pr.right, h: br.height }; })()`);
  check('a sensor with no friendly name goes by its object id, one long word: it wraps inside Parts, nothing scrolls sideways (1280 px)',
    longW.wide <= 0 && longW.right <= longW.palRight + 0.5 && longW.h > 30, JSON.stringify(longW));
  const pcParts = await sn.evaluate(`[...${WR}.querySelectorAll('.part')].map(b => b.dataset.part)`);
  check('…not the CPU temperature (the Temperature value reads it) nor the GPU load, which has no reading; the role parts stay',
    !pcParts.some(p => /cpu_temperature|gpu_load/.test(p)) && pcParts.includes('value-temperature'), JSON.stringify(pcParts));
  check('a design with no sensor part: no line about fitting one device', !(await sn.evaluate(`!!${WR}.querySelector('.tile-tied, .tile-foreign')`)));
  await pickDevice(sn, 'ht');
  check('on the H&T, whose every reading has a role, the section is not drawn',
    (await sensorParts(sn)).length === 0 && !(await sn.evaluate(`!!${WR}.querySelector('#dz-sensors-h')`)));
  await pickDevice(sn, 'pc');

  section('sensors: added by a tap and by a drag, named by their reading');
  const st0 = await steps(sn);
  await sn.clickAt(await centre(sn, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_cpu_load"]')`));
  await sn.evaluate(settle);
  let sd = await design(sn);
  check('CPU load tapped in: a value reading sensor.bordtolva_cpu_load, nothing else with it, under the first line; one undo step',
    JSON.stringify(sd.root.children.at(-1)) === JSON.stringify({ type: 'value', entity: 'sensor.bordtolva_cpu_load' }) && entityNodes(sd).length === 1
    && (await steps(sn)) === st0 + 1, JSON.stringify(sd.root));
  const cpuPath = entityNodes(sd)[0][0];
  check('…said by its reading: "CPU load value added to the tile"', (await text(sn, WR, '.refusal')) === 'CPU load value added to the tile', await text(sn, WR, '.refusal'));
  check('…the tile draws its reading', (await sn.evaluate(`${BCARD}.shadowRoot.querySelector('[data-p="${cpuPath}"]')?.textContent.trim()`)) === '17 %',
    await sn.evaluate(`${BCARD}.shadowRoot.querySelector('[data-p="${cpuPath}"]')?.textContent.trim() ?? null`));
  const lineR = (await rectsOf(sn, L))[0];
  let smid = {};
  await sn.drag(await centre(sn, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_memory_use"]')`), { x: lineR.x + lineR.w - 2, y: lineR.y + lineR.h / 2 }, { steps: 10,
    beforeRelease: async () => { await sn.evaluate(settle); smid = await sn.evaluate(`({ ghost: ${WR}.querySelector('.ghost')?.textContent.trim() ?? null, marker: !!${WR}.querySelector('.marker') })`); } });
  await sn.evaluate(settle);
  sd = await design(sn);
  check('Memory use dragged onto the first line: the ghost names it, it lands at the line\'s end',
    smid.ghost === 'Memory use' && smid.marker && JSON.stringify(sd.root.children[0].children.at(-1)) === JSON.stringify({ type: 'value', entity: 'sensor.bordtolva_memory_use' }),
    JSON.stringify({ smid, line: sd.root.children[0] }));
  check('…said: "Memory use value added to Row"', (await text(sn, WR, '.refusal')) === 'Memory use value added to Row', await text(sn, WR, '.refusal'));
  const souts = await sn.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].map(b => b.textContent.trim())`);
  check('the outline names both by their reading', souts.includes('CPU load value') && souts.includes('Memory use value'), JSON.stringify(souts));
  check('under the tile: "This design reads Borðtölva\'s own sensors, so it fits that device only." and nothing about another device',
    (await text(sn, WR, '.tile-tied')) === 'This design reads Borðtölva\'s own sensors, so it fits that device only.' && !(await sn.evaluate(`!!${WR}.querySelector('.tile-foreign')`)),
    await text(sn, WR, '.tile-tied'));
  await sn.clickAt(await centre(sn, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_hiti_a"]')`));
  await sn.evaluate(settle);
  await sn.clickAt(await centre(sn, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_hiti_b"]')`));
  await sn.evaluate(settle);
  const twins = { said: await text(sn, WR, '.refusal'),
    rows: await sn.evaluate(`[...${WR}.querySelectorAll('.outline [data-path]')].map(b => b.textContent.trim()).filter(t => t.startsWith('Hiti'))`) };
  check('the two Hiti sensors added: the outline rows differ, named as Parts names them, and the add is said with the suffix',
    JSON.stringify(twins.rows) === JSON.stringify(['Hiti (a) value', 'Hiti (b) value'])
    && /^Hiti \(b\) value added to /.test(twins.said ?? ''), JSON.stringify(twins));
  await click(sn, R, '.undo'); await click(sn, R, '.undo');
  await sn.evaluate(settle);

  section('sensors: Reads in the settings swaps the reading, one undo step');
  const cpuNow = entityNodes(await design(sn)).find(e => e[1] === 'sensor.bordtolva_cpu_load')[0];
  await click(sn, WR, `.outline [data-path="${cpuNow}"]`);
  const reads = await sn.evaluate(`(() => { const s = ${SET}.querySelector('#dz-set-entity'); return s ? { value: s.value, label: ${SET}.querySelector('label[for="dz-set-entity"]')?.textContent.trim(),
    opts: [...s.options].map(o => [o.value, o.textContent.trim()]), head: ${SET}.querySelector('h4')?.textContent.trim(), yaml: /YAML/.test(${SET}.textContent) } : null; })()`);
  check('selected: the heading "CPU load value", Reads lists the PC\'s sensors with CPU load chosen, and no "Edit it in YAML"',
    !!reads && reads.head === 'CPU load value' && reads.label === 'Reads' && reads.value === 'sensor.bordtolva_cpu_load' && !reads.yaml
    && JSON.stringify(reads.opts.map(o => o[1])) === JSON.stringify(PC_LIST.map(p => p[1])), JSON.stringify(reads));
  const st1 = await steps(sn);
  await setInput(sn, SET, '#dz-set-entity', 'sensor.bordtolva_disk_use', 'change');
  sd = await design(sn);
  check('Disk use chosen: the part reads it, one undo step, the outline calls it "Disk use value"',
    entityNodes(sd).some(e => e[0] === cpuNow && e[1] === 'sensor.bordtolva_disk_use') && (await steps(sn)) === st1 + 1
    && (await sn.evaluate(`${WR}.querySelector('.outline [data-path="${cpuNow}"]').textContent.trim()`)) === 'Disk use value', JSON.stringify(entityNodes(sd)));
  await click(sn, R, '.undo');
  check('Undo puts CPU load back, in the design and in Reads', entityNodes(await design(sn)).some(e => e[0] === cpuNow && e[1] === 'sensor.bordtolva_cpu_load')
    && (await sn.evaluate(`${SET}.querySelector('#dz-set-entity')?.value`)) === 'sensor.bordtolva_cpu_load');

  section('sensors: on another device the parts still draw, and the designer says whose sensors they are');
  await pickDevice(sn, 'ht');
  check('the H&T chosen: "Memory use value and CPU load value read sensors of Borðtölva." (design order) under the tile, beside the line that it fits Borðtölva only',
    (await text(sn, WR, '.tile-foreign')) === 'Memory use value and CPU load value read sensors of Borðtölva.' && !!(await text(sn, WR, '.tile-tied')),
    JSON.stringify([await text(sn, WR, '.tile-foreign'), await text(sn, WR, '.tile-tied')]));
  check('…and the H&T tile draws them, as the card would', (await sn.evaluate(`${BCARD}.designRects().filter(r => r.deviceId === 'ht').map(r => r.path)`)).includes(cpuNow));
  await pickDevice(sn, 'pc');
  check('back on the PC: no line about another device', !(await sn.evaluate(`!!${WR}.querySelector('.tile-foreign')`)));

  section('sensors: the preview shows the PC alone');
  check('the preview card holds only the PC, with a caption saying why', JSON.stringify(await sn.evaluate(`${PCARD}._config.devices`)) === '["pc"]'
    && (await text(sn, PR, '.prev-tied')) === 'Shown on Borðtölva only: this design reads its own sensors.', JSON.stringify([await sn.evaluate(`${PCARD}._config.devices`), await text(sn, PR, '.prev-tied')]));
  check('…one tile, drawing the design', (await sn.evaluate(`${PCARD}.shadowRoot.querySelectorAll('.tile').length`)) === 1
    && (await sn.evaluate(`${PCARD}.shadowRoot.querySelectorAll('.tile.tile--designed').length`)) === 1);

  section('sensors: a reading that goes away');
  const setState = (pg, id, state) => pg.evaluate(`(() => { const h = window.__hass; const n = { ...h, states: { ...h.states, ${JSON.stringify(id)}: { ...h.states[${JSON.stringify(id)}], state: ${JSON.stringify(state)} } } };
    window.__hass = n; ${D}.hass = n; return 1; })()`).then(() => sleep(300)).then(() => pg.evaluate(settle));
  await setState(sn, 'sensor.bordtolva_cpu_load', 'unavailable');
  await click(sn, WR, `.outline [data-path="${cpuNow}"]`);
  const gone = await sn.evaluate(`({ parts: [...${WR}.querySelectorAll('.palette .sensors .part')].map(b => b.dataset.part),
    tile: ${BCARD}.shadowRoot.querySelector('[data-p="${cpuNow}"]')?.textContent.trim() ?? null,
    opts: [...(${SET}.querySelector('#dz-set-entity')?.options ?? [])].map(o => [o.value, o.textContent.trim()]), value: ${SET}.querySelector('#dz-set-entity')?.value })`);
  check('CPU load unavailable: gone from Parts; the part stays and draws "—"; Reads still shows it (the PC\'s own, so by its name), so it can be swapped',
    !gone.parts.includes('sensor:sensor.bordtolva_cpu_load') && gone.parts.length === PC_LIST.length - 1 && gone.tile === '—' && gone.value === 'sensor.bordtolva_cpu_load'
    && JSON.stringify(gone.opts.at(-1)) === JSON.stringify(['sensor.bordtolva_cpu_load', 'CPU load']), JSON.stringify(gone));
  await setState(sn, 'sensor.bordtolva_cpu_load', '17');
  check('…back again: listed again', (await sensorParts(sn)).length === PC_LIST.length);
  // Nothing about the sensors is made again for a push that changes only a reading, or for a render.
  const ident = () => sn.evaluate(`(() => { const w = ${WB}; window.__id = window.__id ?? {}; const now = { names: w._names, owners: w._owners, items: w._sensorMemo?.items, notes: w._tiedNotes() };
    const same = Object.fromEntries(Object.keys(now).map(k => [k, window.__id[k] === now[k]])); window.__id = now; return same; })()`);
  await ident();
  await setState(sn, 'sensor.bordtolva_processes', '215');
  const afterPush = await ident();
  await sn.evaluate(`${WB}.requestUpdate()`); await sn.evaluate(settle);
  const afterRender = await ident();
  check('a push changing only a reading: the same names, owners, Parts items and tile notes (the same objects); and again after a render',
    Object.values(afterPush).every(Boolean) && Object.values(afterRender).every(Boolean), JSON.stringify({ afterPush, afterRender }));
  const pal0 = await sn.evaluate(`(() => { const r = ${WR}.querySelector('.palette').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width }; })()`);
  const dragSame = [];
  await sn.drag(await centre(sn, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_disk_free"]')`), { x: pal0.x + pal0.width / 2, y: pal0.y + 20 }, { steps: 8,
    beforeRelease: async () => { dragSame.push(await ident()); } });
  await sn.evaluate(settle);
  check('…and during a drag\'s pointer moves', dragSame.length === 1 && Object.values(dragSame[0]).every(Boolean), JSON.stringify(dragSame));

  section('sensors: a device with 45 of them');
  await pickDevice(sn, 'srv');
  const many = await sn.evaluate(`(() => { const pal = ${WR}.querySelector('.palette'); const parts = [...pal.querySelectorAll('.sensors .part')];
    const last = parts.at(-1); last?.scrollIntoView({ block: 'nearest' }); const pr = pal.getBoundingClientRect(), lr = last?.getBoundingClientRect();
    return { n: parts.length, first: parts[0]?.textContent.trim(), last: last?.textContent.trim(), scrolls: pal.scrollHeight > pal.clientHeight,
      inView: !!lr && lr.top >= pr.top - 0.5 && lr.bottom <= pr.bottom + 0.5, wide: pal.scrollWidth - pal.clientWidth }; })()`);
  check('Netþjónn: all 45 listed in order; Parts scrolls to the last one, nothing sideways',
    many.n === 45 && many.first === 'Mæling 01' && many.last === 'Mæling 45' && many.scrolls && many.inView && many.wide <= 0, JSON.stringify(many));
  await pickDevice(sn, 'pc');

  section('sensors: on a canvas a sensor takes a value\'s 4 × 1 at the first free place');
  await click(sn, R, '.back');
  await sn.evaluate(settle);
  if (await sn.evaluate(`!!${R}.querySelector('.discard')`)) await click(sn, R, '.discard');
  await click(sn, R, '.new-design');
  await setInput(sn, R, '#dz-new-name', 'Tölva á striga');
  await click(sn, R, '.pill[data-kind="sensor"]');
  await click(sn, R, 'input[name="dz-start"][value="canvas"]');
  await click(sn, R, '.create');
  await sleep(300); await sn.evaluate(settle);
  await pickDevice(sn, 'pc');
  await sn.clickAt(await centre(sn, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_network_in"]')`));
  await sn.evaluate(settle);
  sd = await design(sn);
  check('Network in tapped onto the canvas: a value at column 1, row 2, 4 × 1, said by its reading',
    sd.root.type === 'canvas' && JSON.stringify(sd.root.children.at(-1)) === JSON.stringify({ type: 'value', entity: 'sensor.bordtolva_network_in', at: { x: 1, y: 2, w: 4, h: 1 } })
    && (await text(sn, WR, '.refusal')) === 'Network in value added to the tile', JSON.stringify({ last: sd.root.children.at(-1), said: await text(sn, WR, '.refusal') }));
  check('nothing on this page made a service call', (await actuations(sn)).length === 0, JSON.stringify(await actuations(sn)));
  check('no uncaught exception on the page', sn.errors.length === 0, JSON.stringify(sn.errors));
  await sn.close();

  section('sensors: seven adapters of one name, ids ending in a 32-character hash (1280 × 800)');
  const tw = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', 2);
  const twinAdd = await lapTwins(tw);
  const lapIds = LAP_HASHES.map(h => `sensor.fartolva_network_${h}`);
  const twParts = await sensorParts(tw);
  check('Parts: the seven named "vEthernet (Default Switch) (…" and the last six of the hash, all different',
    twParts.length === 7 && twParts.every(([id, l]) => l === `vEthernet (Default Switch) (…${id.slice(-6)})`) && new Set(twParts.map(p => p[1])).size === 7, JSON.stringify(twParts));
  const twBox = await tw.evaluate(`(() => { const b = ${WR}.querySelector('[data-part="sensor:${lapIds[0]}"]'); const rg = document.createRange();
    rg.selectNodeContents(b); const tops = new Set([...rg.getClientRects()].filter(c => c.width > 0).map(c => Math.round(c.top)));
    return { lines: tops.size, h: b.getBoundingClientRect().height, title: b.title }; })()`);
  check('…a twin\'s Parts button is no taller than two lines at 1280 px; its title holds the whole entity id',
    twBox.lines >= 1 && twBox.lines <= 2 && twBox.title.split('\n')[0] === lapIds[0], JSON.stringify(twBox));
  /** The text an element shows: the characters drawn inside its content box
   *  and inside the box of the span holding them (each span cuts its own). */
  const visibleText = (sel) => tw.evaluate(`(() => { const b = ${sel}; if (!b) return null; const cs = getComputedStyle(b);
    const r = b.getBoundingClientRect(); const right = r.right - (parseFloat(cs.paddingRight) || 0) - (parseFloat(cs.borderRightWidth) || 0) + 0.5;
    const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); const rg = document.createRange(); let out = '';
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const box = t.parentElement === b ? r : t.parentElement.getBoundingClientRect();
      for (let i = 0; i < t.length; i++) { rg.setStart(t, i); rg.setEnd(t, i + 1); const cr = rg.getBoundingClientRect();
        if (cr.right <= Math.min(right, box.right + 0.5) && cr.left >= box.left - 0.5) out += t.textContent[i]; } }
    return { shown: out.trim(), full: b.textContent.trim(), title: b.title || b.querySelector('[title]')?.title || '' }; })()`);
  const rowSel = (e) => `[...${WR}.querySelectorAll('.outline [data-path]')].find(b => (b.title || b.querySelector('[title]')?.title) === ${JSON.stringify(e)})`;
  const twRows = [await visibleText(rowSel(lapIds[0])), await visibleText(rowSel(lapIds[1]))];
  check('the outline rows of two twins differ in the text they show, not only past the cut; each row\'s title is its entity id',
    !!twRows[0] && !!twRows[1] && twRows[0].shown !== twRows[1].shown && twRows[0].full.startsWith('vEthernet') && twRows[1].full.startsWith('vEthernet')
    && twRows[0].title === lapIds[0] && twRows[1].title === lapIds[1], JSON.stringify(twRows));
  const twFit = await tw.evaluate(`(() => { const st = ${WR}.querySelector('.stage'), nav = ${WR}.querySelector('.crumbs'), side = ${WR}.querySelector('.side');
    const crumbs = [...nav.querySelectorAll('.crumb')]; const sr = st.getBoundingClientRect();
    const h4 = ${SET}.querySelector('h4'); const hr = h4.getBoundingClientRect(), sd = side.getBoundingClientRect();
    return { right: Math.max(...crumbs.map(c => c.getBoundingClientRect().right)), stageRight: sr.right, stageWide: st.scrollWidth - st.clientWidth,
      last: crumbs.at(-1)?.textContent.trim(), lastTitle: crumbs.at(-1)?.querySelector('[title]')?.title || crumbs.at(-1)?.title || null, sideWide: side.scrollWidth - side.clientWidth,
      head: h4.textContent.trim(), headRight: hr.right, sideRight: sd.right }; })()`);
  check('the breadcrumb stays within the workbench\'s width, nothing scrolls sideways; the last crumb is the twin, its title the entity id',
    twFit.right <= twFit.stageRight + 0.5 && twFit.stageWide <= 0 && twFit.last === `vEthernet (Default Switch) (…${lapIds[0].slice(-6)}) value`
    && twFit.lastTitle === lapIds[0], JSON.stringify(twFit));
  check('…the Settings heading names the same twin inside its panel, and the outline and settings panel do not scroll sideways',
    twFit.head === twFit.last && twFit.headRight <= twFit.sideRight + 0.5 && twFit.sideWide <= 0, JSON.stringify(twFit));
  const twReads = await tw.evaluate(`[...(${SET}.querySelector('#dz-set-entity')?.options ?? [])].map(o => [o.value, o.textContent.trim(), o.title])`);
  check('Reads lists the seven by the same names, each option\'s title its entity id',
    twReads.length === 7 && twReads.every(([v, l, t]) => t === v && l === `vEthernet (Default Switch) (…${v.slice(-6)})`)
    && (await tw.evaluate(`${SET}.querySelector('#dz-set-entity').value`)) === lapIds[0], JSON.stringify(twReads));
  check('…an add is said by the same name', twinAdd.said === `vEthernet (Default Switch) (…${lapIds[1].slice(-6)}) value added to the tile` && !!twinAdd.first, JSON.stringify(twinAdd));
  check('nothing on this page made a service call', (await actuations(tw)).length === 0);
  check('no uncaught exception on the page', tw.errors.length === 0, JSON.stringify(tw.errors));
  await tw.close();

  section('sensors: a design from the dashboard opens on its device; Use on says it fits that device and lists it first');
  const su = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  await openDesigner(su);
  await click(su, R, '.dash .row[data-id="tolvan"] .open');
  await sleep(400); await su.evaluate(settle);
  check('the workbench opened it on the PC, the device its sensor belongs to', (await su.evaluate(`${WR}.querySelector('#dz-device').value`)) === 'pc');
  await click(su, R, '.useon-btn');
  const uo = await su.evaluate(`(() => { const u = ${R}.querySelector('.useon'); if (!u) return null;
    return { tied: u.querySelector('.useon-tied')?.textContent.trim() ?? null, first: u.querySelector('.check[data-key^="device:"]')?.dataset.key ?? null,
      firstText: u.querySelector('.check[data-key^="device:"]')?.textContent.trim() ?? null, before: u.firstElementChild?.classList.contains('useon-tied'),
      disabled: [...u.querySelectorAll('input[type="checkbox"]')].filter(i => i.disabled).length, boxes: u.querySelectorAll('input[type="checkbox"]').length }; })()`);
  check('Use on: the same sentence above its list, Borðtölva the first device, nothing disabled',
    !!uo && uo.tied === 'This design reads Borðtölva\'s own sensors, so it fits that device only.' && uo.before && uo.first === 'device:pc'
    && /^Borðtölva/.test(uo.firstText ?? '') && uo.disabled === 0 && uo.boxes > 2, JSON.stringify(uo));
  if (USEON_SHOT) {
    await su.mouse.move(2, 790, false); await su.evaluate(`${D}._toast = undefined`); await sleep(200);
    const f = USEON_SHOT.replace('{v}', ''); await su.shot(f); console.log(`(Use on screenshot saved to ${f})`);
  }
  await su.evaluate(`${R}.querySelector('.useon .check[data-key="device:pc"] input').click()`);
  await su.evaluate(settle);
  const used = await lastConfig(su);
  check('…ticking it writes the design to the PC\'s device style', used?.device_styles?.pc?.design === 'tolvan', JSON.stringify(used?.device_styles ?? null));
  await su.evaluate(`${R}.querySelector('.useon-btn')?.click()`); await su.evaluate(settle);
  const pinOf = () => su.evaluate(`(() => { const s = ${PR}.querySelector('#dz-pin'); return { aria: s?.getAttribute('aria-disabled') ?? null, disabled: !!s?.disabled,
    desc: s?.getAttribute('aria-describedby') ?? null, why: ${PR}.querySelector('#dz-pin-why')?.textContent.trim() ?? null, pinned: ${PV}._pinned.length,
    devices: ${PCARD}?._config?.devices ?? null }; })()`);
  const pin0 = await pinOf();
  await su.evaluate(`(() => { const s = ${PR}.querySelector('#dz-pin'); s.value = 'srv'; s.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
  await sleep(200); await su.evaluate(settle);
  const pin1 = await pinOf();
  check('Preview while shown on the PC alone: Pin a device is aria-disabled (not disabled), says why, and choosing one pins nothing',
    pin0.aria === 'true' && !pin0.disabled && pin0.desc === 'dz-pin-why' && pin0.why === 'Pins do not apply: this design is shown on Borðtölva only.'
    && pin1.pinned === 0 && JSON.stringify(pin1.devices) === '["pc"]', JSON.stringify({ pin0, pin1 }));
  check('nothing on this page made a service call', (await actuations(su)).length === 0);
  check('no uncaught exception on the page', su.errors.length === 0, JSON.stringify(su.errors));
  await su.close();

  section('sensors: own_only follows the fixed entities — opened untouched, written by Save, sent by Update, said under Use on');
  const so = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  await openDesigner(so);
  await click(so, R, '.dash .row[data-id="tolvan"] .open');
  await sleep(400); await so.evaluate(settle);
  const ownState = () => so.evaluate(`({ own: ${D}._history.current().own_only ?? null, dirty: ${D}._dirty(), unsaved: [...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved'),
    stored: (window.__userData.ha_device_dashboard_designs?.designs ?? []).find(d => d.id === 'tolvan')?.design?.own_only ?? null,
    update: !!${R}.querySelector('.update'), undo: !${R}.querySelector('.undo')?.disabled })`);
  const o0 = await ownState();
  check('a design saved before own_only opens as it was: no key, not unsaved, Undo off, its copy stored without it',
    o0.own === null && !o0.dirty && !o0.unsaved && !o0.undo && o0.stored === null && !o0.update, JSON.stringify(o0));
  if (OWN_SHOT) {
    await so.mouse.move(2, 790, false); await so.evaluate(`${D}._toast = undefined`); await sleep(200);
    const f = OWN_SHOT.replace('{v}', ''); await so.shot(f); console.log(`(Tile settings screenshot saved to ${f})`);
  }
  await click(so, R, '.useon-btn');
  check('…Use on, with the published copy unmarked, has the tied sentence and not the line about other devices',
    !!(await text(so, R, '.useon-tied')) && (await text(so, R, '.useon-own')) === null);
  await click(so, R, '.useon .done');
  await click(so, R, 'header .save');
  await sleep(300); await so.evaluate(settle);
  const o1 = await ownState();
  check('Save with no other edit writes own_only: true (the copy and the open design), and leaves it saved, no undo step',
    o1.own === true && o1.stored === true && !o1.dirty && !o1.unsaved && !o1.undo, JSON.stringify(o1));
  check('…the dashboard\'s copy now differs: Update published copy is offered', o1.update, JSON.stringify(o1));
  await click(so, R, '.update');
  await sleep(300); await so.evaluate(settle);
  const sent = await lastConfig(so);
  check('Update published copy sends the design with own_only: true, nothing else changed in it',
    sent?.designs?.tolvan?.own_only === true && JSON.stringify({ ...sent.designs.tolvan, own_only: undefined }) === JSON.stringify({ ...TOLVA, own_only: undefined }),
    JSON.stringify(sent?.designs?.tolvan ?? null));
  await click(so, R, '.useon-btn');
  const own = await so.evaluate(`(() => { const u = ${R}.querySelector('.useon'); const t = u?.querySelector('.useon-tied'), o = u?.querySelector('.useon-own');
    return { own: o?.textContent.trim() ?? null, after: !!t && t.nextElementSibling === o }; })()`);
  check('Use on: under the tied sentence, "Other devices skip this design."',
    own.own === 'Other devices skip this design.' && own.after, JSON.stringify(own));
  if (USEON_SHOT) {
    await so.mouse.move(2, 790, false); await so.evaluate(`${D}._toast = undefined`); await sleep(200);
    const f = USEON_SHOT.replace('{v}', '-own'); await so.shot(f); console.log(`(Use on screenshot saved to ${f})`);
  }
  await click(so, R, '.useon .done');
  await pickDevice(so, 'srv');
  const benchSrv = await so.evaluate(`({ drawn: ${BCARD}.shadowRoot.querySelectorAll('.tile.tile--designed').length, own: ${BCARD}._config.designs.__draft.own_only ?? null })`);
  check('the workbench on another device still draws the draft (own_only is not sent to its card)',
    benchSrv.drawn === 1 && benchSrv.own === null, JSON.stringify(benchSrv));
  const srvPart = `${WR}.querySelector('[data-part="sensor:sensor.netthjonn_maeling_01"]')`;
  await so.clickAt(await centre(so, srvPart));
  await so.evaluate(settle);
  const o2 = await ownState();
  const tied2 = await text(so, WR, '.tile-tied');
  check('adding the server\'s sensor (two owners) leaves own_only: true as it was; the tied line says every tile skips it and names the checkbox',
    o2.own === true && o2.dirty && o2.undo
    && tied2 === 'This design reads sensors of Borðtölva and Netþjónn and is set to draw only on the device they belong to, so every tile skips it. '
      + 'Untick "Only on the device whose sensors it reads" in the Tile settings to show it.', JSON.stringify({ ...o2, tied2 }));
  await click(so, R, '.undo');
  const o3 = await ownState();
  check('…one Undo brings back the design with own_only: true and nothing of the server\'s',
    o3.own === true && !JSON.stringify(await so.evaluate(`${D}._history.current()`)).includes('netthjonn'), JSON.stringify(o3));

  // The Tile settings' checkbox: own_only true or false, by keyboard, one undo step.
  await pickDevice(so, 'pc');
  await so.evaluate(`(async () => { ${WB}._selected = undefined; await ${WB}.updateComplete; await ${WB}.updateComplete; return 1; })()`);
  await so.evaluate(settle);
  const boxState = () => so.evaluate(`(() => { const s = ${SET}; const b = s.querySelector('#dz-set-own-only');
    return { box: !!b, checked: b?.checked ?? null, label: b?.closest('label')?.textContent.trim() ?? null,
      note: s.querySelector('#dz-set-own-note')?.textContent.trim() ?? null, described: b?.getAttribute('aria-describedby') ?? null,
      own: ${D}._history.current().own_only ?? null, undo: !${R}.querySelector('.undo').disabled, redo: !${R}.querySelector('.redo').disabled,
      tied: ${WR}.querySelector('.tile-tied')?.textContent.trim() ?? null, prev: ${PR}.querySelector('.prev-tied')?.textContent.trim() ?? null,
      devices: ${PCARD}?._config?.devices ?? null, pin: ${PR}.querySelector('#dz-pin')?.getAttribute('aria-disabled') ?? null }; })()`);
  const b0 = await boxState();
  check('Tile settings (nothing selected): "Only on Borðtölva", ticked, "Other devices skip this design." under it and read with it; Preview on the PC alone',
    b0.box && b0.checked === true && b0.label === 'Only on Borðtölva' && b0.note === 'Other devices skip this design.' && b0.described === 'dz-set-own-note'
    && JSON.stringify(b0.devices) === '["pc"]' && b0.pin === 'true', JSON.stringify(b0));
  const undoSteps0 = await so.evaluate(`${D}._history.canUndo()`);
  await so.evaluate(`${SET}.querySelector('#dz-set-own-only').focus()`);
  await so.S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ', unmodifiedText: ' ' });
  await so.S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await so.evaluate(settle); await sleep(200); await so.evaluate(settle);
  const b1 = await boxState();
  check('Space on it unticks it: own_only: false, "Every tile this design is on shows these readings.", focus kept on the box',
    b1.checked === false && b1.own === false && b1.note === 'Every tile this design is on shows these readings.' && b1.undo
    && await so.evaluate(`${SET}.activeElement?.id === 'dz-set-own-only'`), JSON.stringify(b1));
  check('…the tied line and Preview\'s caption say the readings show on every tile; Preview picks devices as for any design, pins live',
    b1.tied === "This design shows Borðtölva's readings on every tile it is on." && b1.prev === b1.tied
    && !!b1.devices?.length && JSON.stringify(b1.devices) !== '["pc"]' && b1.pin === null, JSON.stringify(b1));
  if (OWN_SHOT) {
    await so.mouse.move(2, 790, false); await so.evaluate(`${D}._toast = undefined`); await sleep(200);
    const f = OWN_SHOT.replace('{v}', '-off'); await so.shot(f); console.log(`(Tile settings screenshot saved to ${f})`);
  }
  await click(so, R, '.undo'); await so.evaluate(settle);
  const b2 = await boxState();
  check('…one Undo ticks it again (own_only: true, Preview on the PC alone); Redo unticks it', b2.own === true && b2.checked === true && JSON.stringify(b2.devices) === '["pc"]'
    && undoSteps0 === await so.evaluate(`${D}._history.canUndo()`), JSON.stringify(b2));
  await click(so, R, '.redo'); await so.evaluate(settle);
  check('…(after Redo: own_only: false)', (await boxState()).own === false);
  // An explicit false is the user's: adding sensors does not change it.
  const pcPart = await so.evaluate(`(() => { const b = [...${WR}.querySelectorAll('[data-part^="sensor:sensor.bordtolva"]')].find(x => !x.dataset.part.endsWith('cpu_load'));
    return b ? b.dataset.part : null; })()`);
  await so.clickAt(await centre(so, `${WR}.querySelector('[data-part="${pcPart}"]')`));
  await so.evaluate(settle);
  const f1 = await ownState();
  await pickDevice(so, 'srv');
  await so.clickAt(await centre(so, srvPart));
  await so.evaluate(settle);
  const f2 = await ownState();
  check('own_only: false survives adding another of the PC\'s sensors and then the server\'s', !!pcPart && f1.own === false && f2.own === false,
    JSON.stringify({ pcPart, f1, f2 }));
  await click(so, R, '.undo'); await so.evaluate(settle);
  await click(so, R, '.undo'); await so.evaluate(settle);
  await click(so, R, 'header .save');
  await sleep(300); await so.evaluate(settle);
  const f3 = await ownState();
  check('Save writes own_only: false (the two adds undone), and it reads as saved', f3.own === false && f3.stored === false && !f3.dirty && !f3.unsaved, JSON.stringify(f3));
  await click(so, R, '.update');
  await sleep(300); await so.evaluate(settle);
  const sentF = await lastConfig(so);
  check('Update published copy sends own_only: false', sentF?.designs?.tolvan?.own_only === false
    && JSON.stringify({ ...sentF.designs.tolvan, own_only: undefined }) === JSON.stringify({ ...TOLVA, own_only: undefined }), JSON.stringify(sentF?.designs?.tolvan ?? null));
  await click(so, R, '.useon-btn');
  const useF = await so.evaluate(`({ tied: ${R}.querySelector('.useon-tied')?.textContent.trim() ?? null, own: !!${R}.querySelector('.useon-own') })`);
  check('Use on with own_only: false: the tied sentence says every tile shows the readings, no "Other devices skip this design."',
    useF.tied === "This design shows Borðtölva's readings on every tile it is on." && !useF.own, JSON.stringify(useF));
  await click(so, R, '.useon .done');
  await click(so, R, '.back'); await so.evaluate(settle);
  await click(so, R, '.dash .row[data-id="tolvan"] .open');
  await sleep(400); await so.evaluate(settle);
  await so.evaluate(`(async () => { ${WB}._selected = undefined; await ${WB}.updateComplete; return 1; })()`); await so.evaluate(settle);
  const f4 = await ownState(), b4 = await boxState();
  check('reopened: own_only: false as saved, not unsaved, the box unticked', f4.own === false && !f4.dirty && b4.checked === false, JSON.stringify({ f4, b4 }));
  check('nothing on this page made a service call', (await actuations(so)).length === 0);
  check('no uncaught exception on the page', so.errors.length === 0, JSON.stringify(so.errors));
  await so.close();

  section('sensors: a Save that fails leaves a design saved before own_only as it was');
  const sf = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  await openDesigner(sf);
  await click(sf, R, '.dash .row[data-id="tolvan"] .open');
  await sleep(400); await sf.evaluate(settle);
  const sfState = () => sf.evaluate(`({ own: ${D}._history.current().own_only ?? null, dirty: ${D}._dirty(), unsaved: [...${R}.querySelectorAll('.chip')].some(c => c.textContent.trim() === 'unsaved'),
    undo: !${R}.querySelector('.undo')?.disabled, canUndo: ${D}._history.canUndo() })`);
  const s0 = await sfState();
  await sf.evaluate(`(() => { window.__refuseSet = true; Storage.prototype.setItem = () => { throw new Error('quota'); }; return 1; })()`);
  await click(sf, R, 'header .save');
  await sleep(300); await sf.evaluate(settle);
  const s1 = await sfState();
  check('the refused Save says so', /^Not saved:/.test(await text(sf, R, '.toast-text') ?? ''), await text(sf, R, '.toast-text'));
  check('…and the design reads as before it: no own_only, not unsaved, Undo off', s0.own === null && !s0.dirty
    && s1.own === null && !s1.dirty && !s1.unsaved && !s1.undo && !s1.canUndo, JSON.stringify({ s0, s1 }));
  check('nothing on this page made a service call', (await actuations(sf)).length === 0);
  check('no uncaught exception on the page', sf.errors.length === 0, JSON.stringify(sf.errors));
  await sf.close();

  section('sensors: who a design is tied to — two devices, one not on this card, one of another kind, a relay\'s own switch, a bar');
  const sx = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  await openDesigner(sx);
  /** Open a dashboard design from the list (back to the list first). */
  const openDash = async (id) => {
    if (await sx.evaluate(`!!${R}.querySelector('.back')`)) {
      await click(sx, R, '.back'); await sx.evaluate(settle);
      if (await sx.evaluate(`!!${R}.querySelector('.discard')`)) await click(sx, R, '.discard');
      await sx.evaluate(settle);
    }
    await click(sx, R, `.dash .row[data-id="${id}"] .open`);
    await sleep(400); await sx.evaluate(settle);
  };
  const tieState = () => sx.evaluate(`({ device: ${WR}.querySelector('#dz-device')?.value ?? null, tied: ${WR}.querySelector('.tile-tied')?.textContent.trim() ?? null,
    prev: ${PR}.querySelector('.prev-tied')?.textContent.trim() ?? null, devices: ${PCARD}?._config?.devices ?? null,
    designed: ${PCARD}?.shadowRoot?.querySelectorAll('.tile.tile--designed').length ?? null, pin: ${PR}.querySelector('#dz-pin')?.getAttribute('aria-disabled') ?? null })`);
  await openDash('tvaer');
  const tv = await tieState();
  /** Preview's usual pick: not narrowed to the PC or the server, pins live. */
  const notNarrowed = (s) => !!s.devices?.length && !(s.devices.length === 1 && ['pc', 'srv'].includes(s.devices[0])) && s.pin === null;
  check('sensors of the PC and the server: the line names both; Preview is not narrowed to either, its caption says so; pins work',
    tv.tied === 'This design reads sensors of Borðtölva and Netþjónn, so every tile it is on shows those readings.' && tv.prev === tv.tied
    && notNarrowed(tv), JSON.stringify(tv));
  check('…and the workbench is not moved to one of them', (await sx.evaluate(`${WB}._tie.owner === undefined`)));
  await openDash('horfin');
  const hf = await tieState();
  check('a sensor no device on this card holds: the workbench says it fits one device, by name; Preview says that device is not on this card',
    hf.tied === 'This design reads sensors by name, so it fits one device only.'
    && hf.prev === 'The device whose sensors this design reads is not on this card, so every tile here shows that same reading.' && notNarrowed(hf), JSON.stringify(hf));
  await openDash('utan');
  const ut = await tieState();
  check('the PC\'s sensor on a relay design: Preview shows the PC and says plainly the design does not apply to its kind; no designed tile; the workbench stays on a relay',
    JSON.stringify(ut.devices) === '["pc"]' && ut.designed === 0 && ut.device !== 'pc'
    && ut.prev === "Shown on Borðtölva only, whose sensors it reads. This design does not apply to Borðtölva's kind, so the card draws its normal tile.", JSON.stringify(ut));
  await openDash('rofi');
  const rf = await tieState();
  check('a relay\'s own switch by entity: tied too, in the words for an entity, not a sensor; opened on that relay, Preview on it alone',
    rf.device === 'pm4' && rf.tied === "This design reads Skrifstofa 2PM's own entities, so it fits that device only."
    && JSON.stringify(rf.devices) === '["pm4"]' && rf.prev === 'Shown on Skrifstofa 2PM only: this design reads its own entities.', JSON.stringify(rf));
  await openDash('tolvustika');
  await click(sx, WR, '.outline [data-path="root.children.0"]');
  const barReads = await sx.evaluate(`[...(${SET}.querySelector('#dz-set-entity')?.options ?? [])].map(o => [o.value, o.textContent.trim()])`);
  check('a bar\'s Reads: only the PC\'s sensors with a number — no Running, no Stýrikerfi — Disk use chosen',
    barReads.length > 5 && !barReads.some(o => /running|styrikerfi/.test(o[0])) && barReads.some(o => o[0] === 'sensor.bordtolva_disk_use')
    && (await sx.evaluate(`${SET}.querySelector('#dz-set-entity').value`)) === 'sensor.bordtolva_disk_use', JSON.stringify(barReads));
  await click(sx, WR, '.outline [data-path="root.children.1"]');
  const tempReads = await sx.evaluate(`[...(${SET}.querySelector('#dz-set-entity')?.options ?? [])].map(o => [o.value, o.textContent.trim()])`);
  check('a value reading the PC\'s CPU temperature (a role reads it too): in Reads by its name, not its id; a value\'s list keeps Running',
    JSON.stringify(tempReads.at(-1)) === JSON.stringify(['sensor.bordtolva_cpu_temperature', 'CPU temperature']) && tempReads.some(o => /running/.test(o[0])), JSON.stringify(tempReads));
  check('nothing on this page made a service call', (await actuations(sx)).length === 0);
  check('no uncaught exception on the page', sx.errors.length === 0, JSON.stringify(sx.errors));
  await sx.close();

  section('sensors: a Per channel block on a 2-channel relay');
  const sc = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  await openDesigner(sc);
  await click(sc, R, '.new-design');
  await setInput(sc, R, '#dz-new-name', 'Skrifstofa rásir');
  await click(sc, R, '.pill[data-kind="relay"]');
  await click(sc, R, 'input[name="dz-start"][value="blank"]');
  await click(sc, R, '.create');
  await sleep(300); await sc.evaluate(settle);
  await pickDevice(sc, 'pm4');
  check('Skrifstofa 2PM: its voltage only — the power and energy sensors of both channels have roles, so they are not listed',
    JSON.stringify(await sensorParts(sc)) === JSON.stringify([['sensor:sensor.skrifstofa_2pm_voltage', 'Voltage']]), JSON.stringify(await sensorParts(sc)));
  await sc.clickAt(await centre(sc, `${WR}.querySelector('[data-part="each"]')`)); await sc.evaluate(settle);
  const pathOf = (d, type) => { let out; const walk = (n, path) => { if (!out && n.type === type && (type !== 'value' || n.entity)) out = path;
    (n.children ?? []).forEach((c, i) => walk(c, `${path}.children.${i}`)); }; walk(d.root, 'root'); return out; };
  const eachPath = pathOf(await design(sc), 'each');
  await click(sc, WR, `.outline [data-path="${eachPath}"]`);
  await sc.clickAt(await centre(sc, `${WR}.querySelector('[data-part="sensor:sensor.skrifstofa_2pm_voltage"]')`)); await sc.evaluate(settle);
  const pcd = await design(sc);
  const vPath = pathOf(pcd, 'value');
  await click(sc, WR, `.outline [data-path="${vPath}"]`);
  const pcl = await sc.evaluate(`({ line: ${SET}.querySelector('.reads-each')?.textContent.trim() ?? null,
    tile: [...${BCARD}.shadowRoot.querySelectorAll('[data-p="${vPath}"]')].map(e => e.textContent.trim()) })`);
  check('Voltage into the block: kept as a value of the entity inside it; Settings says every channel shows the same reading; the tile shows it once per channel',
    !!eachPath && !!vPath && vPath.startsWith(`${eachPath}.children.`) && JSON.stringify(nodeAtPath(pcd, vPath)) === JSON.stringify({ type: 'value', entity: 'sensor.skrifstofa_2pm_voltage' })
    && pcl.line === 'Every channel shows this same reading: a sensor has no channel.' && JSON.stringify(pcl.tile) === JSON.stringify(['231 V', '231 V']), JSON.stringify({ eachPath, vPath, pcl }));
  check('nothing on this page made a service call', (await actuations(sc)).length === 0);
  check('no uncaught exception on the page', sc.errors.length === 0, JSON.stringify(sc.errors));
  await sc.close();

  section('sensors on a phone (412 × 915, touch)');
  const sph = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
  await sph.phone();
  await openDesigner(sph);
  await click(sph, R, '.dash .row[data-id="tolvan"] .open');
  await sleep(400); await sph.evaluate(settle);
  await chooseTab(sph, 'parts');
  const wideP = await sph.evaluate(`(() => { const parts = [...${WR}.querySelectorAll('.palette .part')]; const pal = ${WR}.querySelector('.palette');
    return { n: ${WR}.querySelectorAll('.palette .sensors .part').length, right: Math.max(...parts.map(b => b.getBoundingClientRect().right)),
      doc: document.documentElement.scrollWidth, pal: pal.scrollWidth - pal.clientWidth, vw: innerWidth }; })()`);
  check('Parts on the phone: the PC\'s sensors, the long-named one included, nothing wider than the screen', wideP.n === PC_LIST.length && wideP.right <= 412 && wideP.doc <= 412 && wideP.pal <= 0 && wideP.vw === 412, JSON.stringify(wideP));
  const tall = await sph.evaluate(`[...${WR}.querySelectorAll('.palette .sensors .part')].map(b => Math.round(b.getBoundingClientRect().height * 10) / 10)`);
  check('…every sensor part at least 40 px high on the phone', tall.length === PC_LIST.length && tall.every(h => h >= 40), JSON.stringify(tall));
  const pst = await steps(sph);
  // Out from under the toast the open left ("A private copy was made…").
  await sph.evaluate(`${D}._toast = undefined`);
  await sph.evaluate(`${WR}.querySelector('[data-part="sensor:sensor.bordtolva_disk_free"]').scrollIntoView({ block: 'center' })`);
  await sleep(150); await sph.evaluate(settle);
  const dfAt = await centre(sph, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_disk_free"]')`);
  await sph.touch.tap(dfAt);
  await sph.evaluate(settle);
  const pd = await design(sph);
  check('Disk free tapped by a finger: added, one undo step', entityNodes(pd).some(e => e[1] === 'sensor.bordtolva_disk_free') && (await steps(sph)) === pst + 1, JSON.stringify(entityNodes(pd)));
  await sph.evaluate(`(() => { const s = ${WR}.querySelector('#dz-device'); s.value = 'srv'; s.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
  await sleep(300); await sph.evaluate(settle);
  const manyP = await sph.evaluate(`(() => { const parts = [...${WR}.querySelectorAll('.palette .sensors .part')]; const last = parts.at(-1);
    last?.scrollIntoView({ block: 'end' }); const r = last?.getBoundingClientRect();
    return { n: parts.length, right: Math.max(...parts.map(b => b.getBoundingClientRect().right)), bottom: r?.bottom ?? null, top: r?.top ?? null, vh: innerHeight,
      doc: document.documentElement.scrollWidth }; })()`);
  check('Netþjónn on the phone: 45 listed, the last scrolled into view, nothing wider than the screen',
    manyP.n === 45 && manyP.right <= 412 && manyP.doc <= 412 && manyP.bottom !== null && manyP.bottom <= manyP.vh + 0.5 && manyP.top >= 0, JSON.stringify(manyP));
  check('nothing on this page made a service call', (await actuations(sph)).length === 0);
  check('no uncaught exception on the page', sph.errors.length === 0, JSON.stringify(sph.errors));
  await sph.close();

  /** A new design of `kind` (sensor: on the PC), the workbench on `device`. */
  const newPcDesign = async (pg, name, start, kind = 'sensor', device = 'pc') => {
    if (!(await pg.evaluate(`!!${D}`))) await openDesigner(pg);
    await click(pg, R, '.new-design');
    await setInput(pg, R, '#dz-new-name', name);
    await click(pg, R, `.pill[data-kind="${kind}"]`);
    if (start) await click(pg, R, `input[name="dz-start"][value="${start}"]`);
    await click(pg, R, '.create');
    await sleep(300); await pg.evaluate(settle);
    await pickDevice(pg, device);
  };

  // ── twin rows: what a screen reader is given, and how a split row sits on a phone ──
  {
  section('sensors: a twin\'s outline row and crumb, as the accessibility tree gives them; a split row on a phone');
  const lapIds2 = LAP_HASHES.slice(0, 2).map(h => `sensor.fartolva_network_${h}`);
  const TVIBUR = { name: 'Tvíburar', applies_to: ['sensor'], root: { type: 'column', children: [
    { type: 'text', source: 'name' }, ...lapIds2.map(e => ({ type: 'value', entity: e }))] } };
  const twCfg = { ...pcCfg, designs: { ...pcCfg.designs, tvibur: TVIBUR } };
  /** The accessible name and description Chrome computes for the element `expr`. */
  const axOf = async (pg, expr) => {
    await pg.S('Accessibility.enable');
    const r = await pg.S('Runtime.evaluate', { expression: expr, returnByValue: false });
    if (!r.result?.objectId) return null;
    const t = await pg.S('Accessibility.getPartialAXTree', { objectId: r.result.objectId, fetchRelatives: false });
    const n = t.nodes.find(x => !x.ignored) ?? t.nodes[0];
    return { role: n?.role?.value ?? null, name: n?.name?.value ?? null, description: n?.description?.value ?? '' };
  };
  const ta = await newPage('dist', twCfg, [1280, 800], false, 'module', 'off', 2);
  await openDesigner(ta);
  await click(ta, R, '.dash .row[data-id="tvibur"] .open'); await sleep(400); await ta.evaluate(settle);
  const twinRow = `[...${WR}.querySelectorAll('.outline .node.split')].find(b => b.textContent.startsWith('vEthernet'))`;
  await ta.evaluate(`${twinRow}.click()`); await ta.evaluate(settle);
  const rowVis = await ta.evaluate(`(() => { const b = ${twinRow}; return b ? { text: b.textContent, hover: b.title || b.querySelector('[title]')?.title || '' } : null; })()`);
  const rowAx = await axOf(ta, twinRow);
  const noId = (s) => !/fartolva_network|sensor\./.test(s ?? '');
  check('a split twin row: its accessible name is its visible text, once, with no doubled space; no description; no entity id in either',
    !!rowVis && !!rowAx && rowAx.name === rowVis.text && !/\s{2}/.test(rowAx.name) && rowAx.description === '' && noId(rowAx.name) && noId(rowAx.description),
    JSON.stringify({ rowVis, rowAx }));
  check('…the entity id is still a hover away on the row', !!rowVis && rowVis.hover === lapIds2[0], JSON.stringify(rowVis));
  const crumb = `[...${WR}.querySelectorAll('.crumbs .crumb')].at(-1)`;
  const crumbVis = await ta.evaluate(`(() => { const b = ${crumb}; return b ? { text: b.textContent.trim(), hover: b.title || b.querySelector('[title]')?.title || '' } : null; })()`);
  const crumbAx = await axOf(ta, crumb);
  check('…the crumb likewise: its name is its text, no description, the id only on hover',
    !!crumbVis && !!crumbAx && crumbAx.name === crumbVis.text && crumbAx.description === '' && noId(crumbAx.name) && crumbVis.hover === lapIds2[0],
    JSON.stringify({ crumbVis, crumbAx }));
  check('no uncaught exception on the page', ta.errors.length === 0, JSON.stringify(ta.errors));
  await ta.close();
  const tp = await newPage('dist', twCfg, [412, 915], false, 'module', 'off', 2);
  await tp.phone();
  await openDesigner(tp);
  await click(tp, R, '.dash .row[data-id="tvibur"] .open'); await sleep(400); await tp.evaluate(settle);
  await tp.evaluate(`${D}._toast = undefined`);
  await chooseTab(tp, 'outline');
  const mid = await tp.evaluate(`(() => { const rows = [...${WR}.querySelectorAll('.outline .node')];
    const off = (b) => { const r = b.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(b);
      const t = [...rg.getClientRects()].filter(c => c.width > 0); const top = Math.min(...t.map(c => c.top)), bottom = Math.max(...t.map(c => c.bottom));
      return { h: Math.round(r.height), off: Math.round(((top + bottom) / 2 - (r.top + r.height / 2)) * 10) / 10 }; };
    const split = rows.find(b => b.classList.contains('split')), plain = rows.find(b => !b.classList.contains('split') && !b.classList.contains('box'));
    return split && plain ? { split: off(split), plain: off(plain) } : null; })()`);
  check('on the phone a split row is 40 px and its text centred as a plain row\'s is (within 1 px)',
    !!mid && mid.split.h >= 40 && Math.abs(mid.split.off - mid.plain.off) <= 1 && Math.abs(mid.split.off) <= 1.5, JSON.stringify(mid));
  check('no uncaught exception on the page', tp.errors.length === 0, JSON.stringify(tp.errors));
  await tp.close();
  }

  // ── several sensors at once: "Add several…" and its dialog ──
  {
  section('sensors: "Add several…" ticks sensors and adds rows of a caption and a reading (1280 × 800)');
  const sr = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  const DLG = `${WR}.querySelector('dialog.sensor-rows')`;
  /** Space as a person presses it: keyDown with its text, then keyUp. */
  const space = async (pg) => {
    await pg.S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ', unmodifiedText: ' ' });
    await pg.S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    await sleep(60);
  };
  const dlgState = (pg) => pg.evaluate(`(() => { const d = ${DLG}; const a = ${DEEP};
    return { open: !!d?.open, count: d?.querySelector('.rows-count')?.textContent.trim() ?? null, why: d?.querySelector('.rows-why')?.textContent.trim() ?? null,
      addAria: d?.querySelector('.rows-add')?.getAttribute('aria-disabled') ?? null,
      addDesc: (() => { const b = d?.querySelector('.rows-add'); const id = b?.getAttribute('aria-describedby'); return id ? d.querySelector('#' + id)?.textContent.trim() ?? null : null; })(),
      items: [...(d?.querySelectorAll('.rows-item') ?? [])].map(l => [l.querySelector('input').value, l.textContent.trim(), l.querySelector('input').checked]),
      focusIn: !!d && d.contains(a), focusOnSeveral: !!a?.classList?.contains('sensors-several'), designer: !!${D}?.shadowRoot.querySelector('dialog')?.open,
      prompt: !!${R}.querySelector('.prompt'), docEsc: window.__docEsc }; })()`);
  await newPcDesign(sr, 'Tölvuyfirlit');
  const sev = await sr.evaluate(`(() => { const b = ${WR}.querySelector('.sensors-several'); const list = ${WR}.querySelector('.palette .sensors');
    return b ? { text: b.textContent.trim(), before: !!(b.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING), popup: b.getAttribute('aria-haspopup') } : null; })()`);
  check('the PC\'s sensors section has "Add several…" at its head, before the list', !!sev && sev.text === 'Add several…' && sev.before && sev.popup === 'dialog', JSON.stringify(sev));
  const d0 = await design(sr);
  const st0 = await steps(sr);
  await sr.evaluate(`${WR}.querySelector('.sensors-several').focus()`);
  await sr.key('Enter', 'Enter', 13); await sr.evaluate(settle);
  let ds = await dlgState(sr);
  check('Enter on it opens the dialog: the section\'s sensors in its order and names, none ticked, "0 selected", focus on the first tick box',
    ds.open && ds.count === '0 selected' && ds.focusIn && JSON.stringify(ds.items.map(i => [`sensor:${i[0]}`, i[1]])) === JSON.stringify(PC_LIST) && ds.items.every(i => !i[2]),
    JSON.stringify(ds));
  check('…Add looks disabled (aria-disabled) and its description says why', ds.addAria === 'true' && ds.addDesc === 'Tick at least one sensor to add.', JSON.stringify(ds));
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sr.evaluate(settle);
  ds = await dlgState(sr);
  check('…pressed anyway: it says so in the dialog and adds nothing', ds.open && ds.why === 'Tick at least one sensor to add.' && JSON.stringify(await design(sr)) === JSON.stringify(d0), JSON.stringify(ds));
  // From the first box (the long object id): Tab to CPU load, Space; on to Disk use, Space; to Memory use, Space.
  await sr.key('Tab', 'Tab', 9); await space(sr);
  await sr.key('Tab', 'Tab', 9); await sr.key('Tab', 'Tab', 9); await space(sr);
  await sr.key('Tab', 'Tab', 9); await sr.key('Tab', 'Tab', 9); await sr.key('Tab', 'Tab', 9); await space(sr);
  await sr.evaluate(settle);
  ds = await dlgState(sr);
  const TICKED = ['cpu_load', 'disk_use', 'memory_use'].map(i => `sensor.bordtolva_${i}`);
  check('three ticked by keyboard (Tab, Space): "3 selected", Add no longer disabled, the reason gone',
    ds.count === '3 selected' && JSON.stringify(ds.items.filter(i => i[2]).map(i => i[0])) === JSON.stringify(TICKED) && ds.addAria === null && ds.why === '', JSON.stringify(ds));
  await sr.evaluate(`${DLG}.querySelector('.rows-add').focus()`);
  await sr.key('Enter', 'Enter', 13); await sleep(200); await sr.evaluate(settle);
  let sd2 = await design(sr);
  ds = await dlgState(sr);
  const ROWS = (ids, labels) => ({ type: 'column', style: { gap: 4 }, children: ids.map((e, i) => ({ type: 'row', style: { align: 'center', gap: 8 },
    children: [{ type: 'badge', text: labels[i], style: { grow: 1 } }, { type: 'value', entity: e }] })) });
  const want3 = ROWS(TICKED, ['CPU load', 'Disk use', 'Memory use']);
  const blockPath = `root.children.${d0.root.children.length}`;
  check('Enter on Add: the design gains exactly one Column of three Rows, each a Label with the sensor\'s name and a value of its entity, at the end of the tile',
    sd2.root.children.length === d0.root.children.length + 1 && JSON.stringify(sd2.root.children.slice(0, -1)) === JSON.stringify(d0.root.children)
    && JSON.stringify(sd2.root.children.at(-1)) === JSON.stringify(want3), JSON.stringify(sd2.root));
  const drawn3 = await sr.evaluate(`(() => { const c = ${BCARD}.shadowRoot; return { block: !!c.querySelector('[data-p="${blockPath}"]'),
    rows: [0, 1, 2].map(i => c.querySelector('[data-p="${blockPath}.children.' + i + '.children.1"]')?.textContent.trim() ?? null), error: !!c.querySelector('.dz-error') }; })()`);
  check('…valid: the workbench card draws the block and its three readings, no error tile', drawn3.block && JSON.stringify(drawn3.rows) === '["17 %","71 %","62 %"]' && !drawn3.error && !(await text(sr, WR, '.tile-status.warn')),
    JSON.stringify(drawn3));
  check('…the dialog closed, focus back on "Add several…", the block selected, "3 sensors added to the tile" said; one undo step',
    !ds.open && ds.focusOnSeveral && (await sr.evaluate(`${WB}._selected`)) === blockPath && (await text(sr, WR, '.refusal')) === '3 sensors added to the tile'
    && (await steps(sr)) === st0 + 1, JSON.stringify({ ds, sel: await sr.evaluate(`${WB}._selected`), said: await text(sr, WR, '.refusal') }));
  check('…under the tile: the design fits that device only', (await text(sr, WR, '.tile-tied')) === 'This design reads Borðtölva\'s own sensors, so it fits that device only.',
    await text(sr, WR, '.tile-tied'));
  const outl = await sr.evaluate(`[...${WR}.querySelectorAll('.outline [data-path^="${blockPath}"]')].map(b => b.textContent.trim())`);
  check('…the outline names each row\'s parts as any part: "CPU load", "CPU load value"…', JSON.stringify(outl) === JSON.stringify(['Column', 'Row', 'CPU load', 'CPU load value', 'Row', 'Disk use', 'Disk use value', 'Row', 'Memory use', 'Memory use value']),
    JSON.stringify(outl));
  await sr.key('z', 'KeyZ', 90, 2); await sr.evaluate(settle);
  check('one Ctrl+Z removes all of it', JSON.stringify(await design(sr)) === JSON.stringify(d0), JSON.stringify((await design(sr)).root));
  await click(sr, R, '.redo');

  section('sensors: Cancel and Escape add nothing; the designer stays open');
  const d1 = await design(sr);
  await sr.clickAt(await centre(sr, `${WR}.querySelector('.sensors-several')`)); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('input[value="sensor.bordtolva_disk_free"]').click()`); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-cancel').click()`); await sr.evaluate(settle);
  ds = await dlgState(sr);
  check('Cancel: closed, nothing added, focus on "Add several…", the designer open with no prompt', !ds.open && ds.focusOnSeveral && ds.designer && !ds.prompt
    && JSON.stringify(await design(sr)) === JSON.stringify(d1), JSON.stringify(ds));
  const esc0 = ds.docEsc;
  await sr.key('Enter', 'Enter', 13); await sr.evaluate(settle);
  check('…Enter opens it again, nothing ticked from before', (await dlgState(sr)).open && (await dlgState(sr)).count === '0 selected');
  await space(sr); await sr.evaluate(settle);
  check('…Space on the focused box ticks it', (await dlgState(sr)).count === '1 selected');
  await sr.key('Escape', 'Escape', 27); await sr.evaluate(settle);
  ds = await dlgState(sr);
  check('Escape: closed, nothing added, focus back on the button; it reached neither the designer (no leave prompt; still open) nor the page',
    !ds.open && ds.focusOnSeveral && ds.designer && !ds.prompt && ds.docEsc === esc0 && JSON.stringify(await design(sr)) === JSON.stringify(d1), JSON.stringify(ds));

  section('sensors: Select all on a device with 45, and the node cap');
  await pickDevice(sr, 'srv');
  // The tile's own column selected: a block goes at its end, not into the selected block.
  await click(sr, WR, '.outline [data-path="root"]');
  await sr.clickAt(await centre(sr, `${WR}.querySelector('.sensors-several')`)); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-all').click()`); await sr.evaluate(settle);
  ds = await dlgState(sr);
  const box = await sr.evaluate(`(() => { const d = ${DLG}, l = d.querySelector('.rows-list'), r = d.getBoundingClientRect();
    return { listScrolls: l.scrollHeight > l.clientHeight, inView: r.top >= 0 && r.bottom <= innerHeight, wide: d.scrollWidth - d.clientWidth, doc: document.documentElement.scrollWidth - innerWidth }; })()`);
  check('Netþjónn: Select all ticks all 45, "45 selected"; the list scrolls inside the dialog, which fits the screen',
    ds.count === '45 selected' && ds.items.length === 45 && ds.items.every(i => i[2]) && box.listScrolls && box.inView && box.wide <= 0 && box.doc <= 0, JSON.stringify({ count: ds.count, box }));
  await sr.evaluate(`${DLG}.querySelector('.rows-clear').click()`); await sr.evaluate(settle);
  check('…Clear unticks them', (await dlgState(sr)).count === '0 selected');
  await sr.evaluate(`${DLG}.querySelector('.rows-all').click()`); await sr.evaluate(settle);
  const d2 = await design(sr);
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sleep(300); await sr.evaluate(settle);
  sd2 = await design(sr);
  const srvIds = (await sr.evaluate(`${WB}._sensors.map(s => [s.entityId, s.label])`));
  check('…Add with the tile\'s column selected: one Column of 45 rows in the list\'s order, at the end of the tile',
    !(await dlgState(sr)).open && sd2.root.children.length === d2.root.children.length + 1
    && JSON.stringify(sd2.root.children.at(-1)) === JSON.stringify(ROWS(srvIds.map(s => s[0]), srvIds.map(s => s[1]))) && (await text(sr, WR, '.refusal')) === '45 sensors added to the tile',
    JSON.stringify({ n: sd2.root.children.length, said: await text(sr, WR, '.refusal') }));
  const nodes = (d) => { let n = 0; const w = (x) => { n++; (x.children ?? []).forEach(w); }; w(d.root); return n; };
  const fitsNow = Math.floor((200 - nodes(sd2) - 1) / 3);
  await sr.clickAt(await centre(sr, `${WR}.querySelector('.sensors-several')`)); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-all').click()`); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sr.evaluate(settle);
  ds = await dlgState(sr);
  check(`a design of ${nodes(sd2)} nodes and 45 ticked: Add refused in the dialog, "Only ${fitsNow} more sensors fit in this design.", nothing added, the dialog still open`,
    fitsNow > 1 && fitsNow < 45 && ds.open && ds.why === `Only ${fitsNow} more sensors fit in this design.` && JSON.stringify(await design(sr)) === JSON.stringify(sd2), JSON.stringify(ds));
  await sr.key('Escape', 'Escape', 27); await sr.evaluate(settle);
  await click(sr, R, '.undo');
  await pickDevice(sr, 'pc');

  section('sensors: Save and reopen give the same JSON');
  await sr.clickAt(await centre(sr, `${R}.querySelector('header .save')`)); await sleep(300); await sr.evaluate(settle);
  const savedR = await sr.evaluate(`(() => { const d = (window.__userData.ha_device_dashboard_designs?.designs ?? []).find(x => x.id === 'tolvuyfirlit'); return d ? JSON.stringify(d.design) : null; })()`);
  check('Save stores the design with its block as on the workbench', !!savedR && savedR === JSON.stringify(await design(sr)) && savedR.includes('"sensor.bordtolva_memory_use"'), savedR);
  await click(sr, R, '.back');
  await click(sr, R, '.mine .row[data-id="tolvuyfirlit"] .open'); await sleep(300); await sr.evaluate(settle);
  check('…reopened it is the same JSON', JSON.stringify(await design(sr)) === savedR);

  section('sensors: onto a canvas each caption and reading is its own part, a row a sensor, the rows together');
  await click(sr, R, '.back');
  if (await sr.evaluate(`!!${R}.querySelector('.discard')`)) await click(sr, R, '.discard');
  await newPcDesign(sr, 'Tölvurúðunet', 'canvas');
  const c0 = await design(sr);
  const cst0 = await steps(sr);
  await sr.clickAt(await centre(sr, `${WR}.querySelector('.sensors-several')`)); await sr.evaluate(settle);
  await sr.evaluate(`(() => { const d = ${DLG}; for (const id of ${JSON.stringify(TICKED)}) d.querySelector('input[value="' + id + '"]').click(); return 1; })()`); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sleep(300); await sr.evaluate(settle);
  const c1 = await design(sr);
  const top = Math.max(...c0.root.children.map(c => c.at.y + c.at.h));
  /** The parts "Add several…" places on a canvas from row `row`: per sensor a Label 8 × 1 at column 1 and its value 4 × 1 at column 9. */
  const CV_PARTS = (ids, labels, row) => ids.flatMap((e, i) => [{ type: 'badge', text: labels[i], at: { x: 1, y: row + i, w: 8, h: 1 } },
    { type: 'value', entity: e, at: { x: 9, y: row + i, w: 4, h: 1 } }]);
  check('three on the canvas: six parts under the starter, per sensor a Label (its name, 8 × 1, column 1) and its value (4 × 1, column 9), one row each; no Column, the starter unchanged',
    c1.root.type === 'canvas' && JSON.stringify(c1.root.children) === JSON.stringify([...c0.root.children, ...CV_PARTS(TICKED, ['CPU load', 'Disk use', 'Memory use'], top)]),
    JSON.stringify(c1.root.children.slice(c0.root.children.length)));
  const firstCap = `root.children.${c0.root.children.length}`;
  ds = await dlgState(sr);
  check('…the dialog closed, the first caption selected, "3 sensors added to the tile" said; one undo step',
    !ds.open && (await sr.evaluate(`${WB}._selected`)) === firstCap && (await text(sr, WR, '.refusal')) === '3 sensors added to the tile' && (await steps(sr)) === cst0 + 1,
    JSON.stringify({ sel: await sr.evaluate(`${WB}._selected`), said: await text(sr, WR, '.refusal') }));
  const cvOut = await sr.evaluate(`[...${WR}.querySelectorAll('.outline .node')].map(b => b.textContent.trim()).slice(-6)`);
  check('…the outline lists them in reading order, each by its name: "CPU load", "CPU load value"…', JSON.stringify(cvOut) === JSON.stringify(['CPU load', 'CPU load value', 'Disk use', 'Disk use value', 'Memory use', 'Memory use value']),
    JSON.stringify(cvOut));
  check('…the design fits that device only (own_only follows the edit)', (await text(sr, WR, '.tile-tied')) === 'This design reads Borðtölva\'s own sensors, so it fits that device only.' && c1.own_only === true,
    JSON.stringify({ tied: await text(sr, WR, '.tile-tied'), own: c1.own_only }));
  await sr.key('z', 'KeyZ', 90, 2); await sr.evaluate(settle);
  check('…one Ctrl+Z removes all six', JSON.stringify((await design(sr)).root) === JSON.stringify(c0.root), JSON.stringify((await design(sr)).root));
  await click(sr, R, '.redo');
  await pickDevice(sr, 'srv');
  await click(sr, WR, '.outline [data-path="root"]');
  const c2 = await design(sr);
  /** The longest run of rows, 1–48, no part touches: what a block 12 wide can have. */
  const freeRun = (d) => { const used = new Set(); for (const c of d.root.children) for (let y = c.at.y; y < c.at.y + c.at.h; y++) used.add(y);
    let best = 0, run = 0; for (let y = 1; y <= 48; y++) { run = used.has(y) ? 0 : run + 1; best = Math.max(best, run); } return best; };
  const fitNow = Math.min(freeRun(c2), Math.floor((200 - nodes(c2)) / 2));
  await sr.clickAt(await centre(sr, `${WR}.querySelector('.sensors-several')`)); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-all').click()`); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sr.evaluate(settle);
  ds = await dlgState(sr);
  check(`45 more with ${freeRun(c2)} rows free: refused in the dialog, "Only ${fitNow} more sensors fit in this design.", nothing added`,
    fitNow > 1 && fitNow < 45 && ds.open && ds.why === `Only ${fitNow} more sensors fit in this design.` && JSON.stringify(await design(sr)) === JSON.stringify(c2), JSON.stringify(ds));
  await sr.evaluate(`${DLG}.querySelector('.rows-clear').click()`); await sr.evaluate(settle);
  await sr.evaluate(`(() => { [...${DLG}.querySelectorAll('.rows-list input')].slice(0, ${fitNow}).forEach(b => b.click()); return 1; })()`); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sleep(300); await sr.evaluate(settle);
  const c3 = await design(sr);
  const lastAt = c3.root.children.at(-1)?.at;
  check(`…${fitNow} ticked: added, ${fitNow * 2} parts, the last on row 48, the design drawn with no error tile`,
    !(await dlgState(sr)).open && c3.root.children.length === c2.root.children.length + fitNow * 2 && lastAt?.y === 48
    && !(await sr.evaluate(`!!${BCARD}.shadowRoot.querySelector('.dz-error')`)), JSON.stringify({ n: c3.root.children.length, lastAt }));
  await sr.clickAt(await centre(sr, `${WR}.querySelector('.sensors-several')`)); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-list input').click()`); await sr.evaluate(settle);
  await sr.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sr.evaluate(settle);
  ds = await dlgState(sr);
  check('…then one more, no row left free 12 wide: "No free place that size. Make room or resize a part." in the dialog, nothing added',
    ds.open && ds.count === '1 selected' && ds.why === 'No free place that size. Make room or resize a part.' && JSON.stringify(await design(sr)) === JSON.stringify(c3), JSON.stringify(ds));
  await sr.evaluate(`${DLG}.querySelector('.rows-cancel').click()`); await sr.evaluate(settle);

  section('sensors: a device with one sensor has no "Add several…"');
  await click(sr, R, '.back');
  if (await sr.evaluate(`!!${R}.querySelector('.discard')`)) await click(sr, R, '.discard');
  await newPcDesign(sr, 'Skrifstofa spenna', 'blank', 'relay', 'pm4');
  check('Skrifstofa 2PM, its Voltage alone: listed, and no "Add several…"', JSON.stringify(await sensorParts(sr)) === JSON.stringify([['sensor:sensor.skrifstofa_2pm_voltage', 'Voltage']])
    && !(await sr.evaluate(`!!${WR}.querySelector('.sensors-several')`)), JSON.stringify(await sensorParts(sr)));
  check('nothing on this page made a service call', (await actuations(sr)).length === 0, JSON.stringify(await actuations(sr)));
  check('no uncaught exception on the page', sr.errors.length === 0, JSON.stringify(sr.errors));
  await sr.close();

  section('sensors: "Add several…" on a phone (412 × 915, touch)');
  const sq = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
  await sq.phone();
  await newPcDesign(sq, 'Tölva í síma');
  await chooseTab(sq, 'parts');
  const sevP = await centre(sq, `${WR}.querySelector('.sensors-several')`);
  check('the button is on Parts, at least 40 px high, within the screen', !!sevP && sevP.h >= 40 && sevP.r <= 412, JSON.stringify(sevP));
  await sq.touch.tap(sevP); await sq.evaluate(settle);
  const ph = await sq.evaluate(`(() => { const d = ${DLG}; const r = d.getBoundingClientRect(); const rows = [...d.querySelectorAll('.rows-item')].map(l => l.getBoundingClientRect());
    const l = d.querySelector('.rows-list');
    return { open: d.open, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, minRow: Math.min(...rows.map(x => x.height)),
      maxRight: Math.max(...rows.map(x => x.right)), wide: d.scrollWidth - d.clientWidth, listWide: l.scrollWidth - l.clientWidth, doc: document.documentElement.scrollWidth,
      add: d.querySelector('.rows-add').getBoundingClientRect().height }; })()`);
  check('the dialog on the phone: the screen\'s width (within 412 px), inside its height, every row at least 40 px, nothing sideways',
    ph.open && ph.left >= 0 && ph.right <= 412 && ph.right - ph.left >= 400 && ph.top >= 0 && ph.bottom <= ph.vh && ph.minRow >= 40 && ph.maxRight <= 412
    && ph.wide <= 0 && ph.listWide <= 0 && ph.doc <= 412 && ph.add >= 40, JSON.stringify(ph));
  await sq.touch.tap(await centre(sq, `${DLG}.querySelector('input[value="sensor.bordtolva_cpu_load"]').closest('label')`));
  await sq.touch.tap(await centre(sq, `${DLG}.querySelector('input[value="sensor.bordtolva_uptime"]').closest('label')`));
  check('…two rows tapped by a finger: "2 selected"', (await dlgState(sq)).count === '2 selected', JSON.stringify(await dlgState(sq)));
  await sq.touch.tap(await centre(sq, `${DLG}.querySelector('.rows-add')`)); await sq.evaluate(settle);
  const pq = await design(sq);
  check('…Add by a finger: the Column of two rows (CPU load, Uptime) at the end; the Parts tab still shown',
    JSON.stringify(pq.root.children.at(-1)) === JSON.stringify(ROWS(['sensor.bordtolva_cpu_load', 'sensor.bordtolva_uptime'], ['CPU load', 'Uptime']))
    && (await sq.evaluate(PANELS)).parts, JSON.stringify(pq.root.children.at(-1)));
  check('nothing on this page made a service call', (await actuations(sq)).length === 0);
  check('no uncaught exception on the page', sq.errors.length === 0, JSON.stringify(sq.errors));
  await sq.close();
  }
  // ── "Add several…" lands where a single part would, and the dialog's edges ──
  {
  section('sensors: "Add several…" into a selected Row, a fresh Row (its placeholder replaced) and a chosen layout slot (1280 × 800)');
  const sw = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  const DLG = `${WR}.querySelector('dialog.sensor-rows')`;
  const ROWS = (ids, labels) => ({ type: 'column', style: { gap: 4 }, children: ids.map((e, i) => ({ type: 'row', style: { align: 'center', gap: 8 },
    children: [{ type: 'badge', text: labels[i], style: { grow: 1 } }, { type: 'value', entity: e }] })) });
  const labelsOf = async (pg, ids) => { const all = new Map(await pg.evaluate(`${WB}._sensors.map(s => [s.entityId, s.label])`)); return ids.map(i => all.get(i)); };
  /** "Add several…" opened, `ids` ticked, Add pressed. */
  const addSeveral = async (pg, ids) => {
    await pg.evaluate(`${WR}.querySelector('.sensors-several').click()`); await pg.evaluate(settle);
    await pg.evaluate(`(() => { const d = ${DLG}; for (const id of ${JSON.stringify(ids)}) d.querySelector('input[value="' + id + '"]').click(); return 1; })()`); await pg.evaluate(settle);
    await pg.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sleep(200); await pg.evaluate(settle);
  };
  const TWO = ['sensor.bordtolva_cpu_load', 'sensor.bordtolva_uptime'];
  await newPcDesign(sw, 'Tölvuraðir');
  const w0 = await design(sw);
  check('(Simple\'s first line is a Row)', w0.root.children[0]?.type === 'row', JSON.stringify(w0.root));
  await click(sw, WR, '.outline [data-path="root.children.0"]');
  await addSeveral(sw, TWO);
  const w1 = await design(sw);
  const two = ROWS(TWO, await labelsOf(sw, TWO));
  check('the Row selected: the block lands at the end of that Row, the rest of the design unchanged, the block selected',
    JSON.stringify(w1.root.children[0].children) === JSON.stringify([...w0.root.children[0].children, two]) && JSON.stringify(w1.root.children.slice(1)) === JSON.stringify(w0.root.children.slice(1))
    && (await sw.evaluate(`${WB}._selected`)) === `root.children.0.children.${w0.root.children[0].children.length}`, JSON.stringify(w1.root.children[0]));
  await click(sw, WR, '.outline [data-path="root"]');
  await click(sw, WR, '[data-part="row"]');
  const w2 = await design(sw);
  const freshPath = `root.children.${w2.root.children.length - 1}`;
  check('(a fresh Row added and selected, holding only its placeholder)', JSON.stringify(w2.root.children.at(-1).children) === '[{"type":"spacer"}]' && (await sw.evaluate(`${WB}._selected`)) === freshPath,
    JSON.stringify(w2.root.children.at(-1)));
  await addSeveral(sw, TWO);
  const w3 = await design(sw);
  check('…"Add several…" into it: the placeholder replaced by the block, "2 sensors added to Row"',
    JSON.stringify(w3.root.children.at(-1).children) === JSON.stringify([two]) && w3.root.children.length === w2.root.children.length && (await text(sw, WR, '.refusal')) === '2 sensors added to Row',
    JSON.stringify({ row: w3.root.children.at(-1), said: await text(sw, WR, '.refusal') }));
  // A chosen slot wins over the selection, as for a single part.
  await sw.evaluate(`${WR}.querySelector('#dz-layout').click()`); await sw.evaluate(settle);
  await click(sw, WR, '.outline [data-path="root.children.0.children.0"]');
  const w4 = await design(sw);
  await sw.clickAt(await centre(sw, `${WR}.querySelector('.overlay .slot[data-parent="root"]')`)); await sw.evaluate(settle);
  const slot0 = await sw.evaluate(`[...${WR}.querySelectorAll('.overlay .slot[aria-pressed="true"]')].map(b => b.dataset.parent + '@' + b.dataset.index)`);
  await addSeveral(sw, TWO);
  const w5 = await design(sw);
  const slot1 = await sw.evaluate(`[...${WR}.querySelectorAll('.overlay .slot[aria-pressed="true"]')].map(b => b.dataset.parent + '@' + b.dataset.index)`);
  check('the tile\'s slot chosen with a part in the first Row selected: the block lands at the slot (the end of the tile), not after that part; the slot moves on past it',
    JSON.stringify(slot0) === JSON.stringify([`root@${w4.root.children.length}`]) && w5.root.children.length === w4.root.children.length + 1
    && JSON.stringify(w5.root.children.at(-1)) === JSON.stringify(two) && JSON.stringify(w5.root.children[0]) === JSON.stringify(w4.root.children[0])
    && JSON.stringify(slot1) === JSON.stringify([`root@${w5.root.children.length}`]), JSON.stringify({ slot0, slot1, n: [w4.root.children.length, w5.root.children.length] }));
  check('…the design the layout view drew is the design, no stand-in in it', !JSON.stringify(w5).includes('__slot') && JSON.stringify(w5) === JSON.stringify(await design(sw)));
  await sw.evaluate(`${WR}.querySelector('#dz-layout').click()`); await sw.evaluate(settle);

  section('sensors: the dialog\'s status line says a refusal again; the dialog closes when the design changes under it');
  await sw.evaluate(`${WR}.querySelector('.sensors-several').click()`); await sw.evaluate(settle);
  await sw.evaluate(`(() => { const p = ${DLG}.querySelector('.rows-why'); window.__whys = []; new MutationObserver(() => window.__whys.push(p.textContent.trim())).observe(p, { childList: true, characterData: true, subtree: true }); return 1; })()`);
  await sw.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sw.evaluate(settle);
  await sw.evaluate(`${DLG}.querySelector('.rows-add').click()`); await sw.evaluate(settle);
  const whys = (await sw.evaluate('window.__whys')).filter((t, i, a) => i === 0 || t !== a[i - 1]);
  check('Add pressed twice with nothing ticked: the line is emptied and set again, so the reason is said twice',
    JSON.stringify(whys) === JSON.stringify(['Tick at least one sensor to add.', '', 'Tick at least one sensor to add.']), JSON.stringify(whys));
  const w6 = await design(sw);
  await sw.evaluate(`${WB}.design = JSON.parse(JSON.stringify(${WB}.design))`); await sw.evaluate(settle);
  const gone = await sw.evaluate(`(() => { const a = ${DEEP}; return { open: !!${DLG}?.open, onSeveral: !!a?.classList?.contains('sensors-several') }; })()`);
  check('another design object arriving (an undo, a new design): the dialog closes, focus on "Add several…", nothing added',
    !gone.open && gone.onSeveral && JSON.stringify(await design(sw)) === JSON.stringify(w6), JSON.stringify(gone));

  section('sensors: "Add several…" into a Per channel block on the 2-channel relay');
  // The relay gains a second reading of its own (invented), so it has the button.
  await sw.evaluate(`(() => { const h = window.__hass, id = 'sensor.skrifstofa_2pm_tidni';
    const n = { ...h, entities: { ...h.entities, [id]: { entity_id: id, device_id: 'pm4', platform: 'shelly' } },
      states: { ...h.states, [id]: { entity_id: id, state: '50', attributes: { friendly_name: 'Skrifstofa 2PM Tíðni', device_class: 'frequency', unit_of_measurement: 'Hz' } } } };
    window.__hass = n; ${D}.hass = n; return 1; })()`); await sleep(300); await sw.evaluate(settle);
  await click(sw, R, '.back');
  if (await sw.evaluate(`!!${R}.querySelector('.discard')`)) await click(sw, R, '.discard');
  await newPcDesign(sw, 'Skrifstofa raðir', 'blank', 'relay', 'pm4');
  const RELAY = ['sensor.skrifstofa_2pm_tidni', 'sensor.skrifstofa_2pm_voltage'];
  check('(Skrifstofa 2PM lists Tíðni and Voltage, and has "Add several…")', JSON.stringify((await sw.evaluate(`${WB}._sensors.map(s => s.entityId)`)).sort()) === JSON.stringify(RELAY)
    && (await sw.evaluate(`!!${WR}.querySelector('.sensors-several')`)));
  await click(sw, WR, '[data-part="each"]');
  const e0 = await design(sw);
  const eachPath = await sw.evaluate(`${WB}._selected`);
  const eachNode = eachPath.split('.').slice(1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), e0.root);
  check('(a Per channel block added and selected, holding its placeholder)', eachNode?.type === 'each' && JSON.stringify(eachNode.children) === '[{"type":"spacer"}]', JSON.stringify({ eachPath, eachNode }));
  const order = (await sw.evaluate(`${WB}._sensors.map(s => s.entityId)`));
  await addSeveral(sw, order);
  const e1 = await design(sw);
  const eachNow = eachPath.split('.').slice(1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), e1.root);
  const relayRows = ROWS(order, await labelsOf(sw, order));
  check('…the block replaces the placeholder inside it, its values keeping their entities (a sensor has no channel)',
    JSON.stringify(eachNow?.children) === JSON.stringify([relayRows]), JSON.stringify(eachNow));
  const vPath = `${eachPath}.children.0.children.0.children.1`;
  await click(sw, WR, `.outline [data-path="${vPath}"]`);
  const rel = await sw.evaluate(`({ line: ${SET}.querySelector('.reads-each')?.textContent.trim() ?? null,
    tile: [...${BCARD}.shadowRoot.querySelectorAll('[data-p="${vPath}"]')].map(e => e.textContent.trim()), error: !!${BCARD}.shadowRoot.querySelector('.dz-error') })`);
  check('…a value in it selected: Settings says every channel shows the same reading; the tile draws it once per channel, no error tile',
    rel.line === 'Every channel shows this same reading: a sensor has no channel.' && rel.tile.length === 2 && rel.tile[0] === rel.tile[1] && !rel.error, JSON.stringify(rel));

  section('sensors: the list dropping below two while the dialog is open closes it, focus on the sensor part left');
  const r0 = await design(sw);
  await sw.evaluate(`${WR}.querySelector('.sensors-several').click()`); await sw.evaluate(settle);
  await sw.evaluate(`${DLG}.querySelector('input').click()`); await sw.evaluate(settle);
  await sw.evaluate(`(() => { const h = window.__hass, id = 'sensor.skrifstofa_2pm_tidni';
    const n = { ...h, states: { ...h.states, [id]: { ...h.states[id], state: 'unavailable' } } }; window.__hass = n; ${D}.hass = n; return 1; })()`); await sleep(300); await sw.evaluate(settle);
  const drop = await sw.evaluate(`(() => { const a = ${DEEP}; return { open: !!${DLG}?.open, button: !!${WR}.querySelector('.sensors-several'), focus: a?.dataset?.part ?? a?.tagName ?? null }; })()`);
  check('Tíðni unavailable: the button gone, the dialog closed, focus on Voltage (the section\'s first part), not on the page; nothing added',
    !drop.open && !drop.button && drop.focus === 'sensor:sensor.skrifstofa_2pm_voltage' && JSON.stringify(await design(sw)) === JSON.stringify(r0), JSON.stringify(drop));

  section('sensors: on a canvas each caption and reading draws inside its own box at a 280 px tile; into a Column on the canvas it is still the block of rows');
  await click(sw, R, '.back');
  if (await sw.evaluate(`!!${R}.querySelector('.discard')`)) await click(sw, R, '.discard');
  await newPcDesign(sw, 'Tölvurúður', 'canvas');
  const THREE = ['cpu_load', 'disk_use', 'memory_use'].map(i => `sensor.bordtolva_${i}`);
  await click(sw, WR, '.outline [data-path="root"]');
  const cv0 = await design(sw);
  await addSeveral(sw, THREE);
  const cvD = await design(sw);
  const n0 = cv0.root.children.length;
  check('(six parts on the canvas, no Column)', cvD.root.children.length === n0 + 6 && cvD.root.children.slice(n0).every(c => c.type === 'badge' || c.type === 'value'), JSON.stringify(cvD.root.children.slice(n0)));
  await sw.evaluate(`(() => { const t = ${BCARD}.shadowRoot.querySelector('.tile'); t.style.boxSizing = 'border-box'; t.style.width = '280px'; t.style.justifySelf = 'start';
    return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1)))); })()`);
  await sleep(150);
  const geo = await sw.evaluate(`(() => { const c = ${BCARD}.shadowRoot; const rb = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const tile = c.querySelector('.tile');
    const parts = Array.from({ length: 6 }, (_, k) => { const el = c.querySelector('[data-p="root.children.' + (${n0} + k) + '"]');
      return { el: rb(el), box: rb(el?.closest('.dz-cv-item')), text: el?.textContent.trim() ?? null }; });
    return { tile: tile.getBoundingClientRect().width, tileBox: rb(tile), parts }; })()`);
  const inBox = (r, b) => !!r && !!b && r.l >= b.l - 0.5 && r.r <= b.r + 0.5 && r.t >= b.t - 0.5 && r.b <= b.b + 0.5;
  const apart = (a, b) => a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5;
  check('at a 280 px tile: every caption and value inside its own box and the tile, no two overlapping, the three names and readings drawn',
    Math.abs(geo.tile - 280) <= 1 && geo.parts.every(p => inBox(p.el, p.box) && inBox(p.box, geo.tileBox))
    && geo.parts.every((p, i) => geo.parts.every((q, j) => i === j || apart(p.el, q.el)))
    && JSON.stringify(geo.parts.map(p => p.text)) === '["CPU load","17 %","Disk use","71 %","Memory use","62 %"]', JSON.stringify(geo));
  // A Column placed on the canvas and selected: the block goes into it, as on any design.
  await click(sw, WR, '.outline [data-path="root"]');
  await click(sw, WR, '[data-part="column"]');
  const colPath = await sw.evaluate(`${WB}._selected`);
  const nodeIn = (d, path) => path.split('.').slice(1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), d.root);
  const cb0 = await design(sw);
  await addSeveral(sw, TWO);
  const cb1 = await design(sw);
  const colNow = nodeIn(cb1, colPath);
  check('a Column on the canvas selected: the block of rows replaces its placeholder, the Column keeping its place; nothing else changed',
    colNow?.type === 'column' && JSON.stringify(colNow.at) === JSON.stringify(nodeIn(cb0, colPath)?.at) && JSON.stringify(colNow.children) === JSON.stringify([ROWS(TWO, await labelsOf(sw, TWO))])
    && cb1.root.children.length === cb0.root.children.length && (await text(sw, WR, '.refusal')) === '2 sensors added to Column', JSON.stringify({ colPath, colNow, said: await text(sw, WR, '.refusal') }));
  check('nothing on this page made a service call', (await actuations(sw)).length === 0, JSON.stringify(await actuations(sw)));
  check('no uncaught exception on the page', sw.errors.length === 0, JSON.stringify(sw.errors));
  await sw.close();

  section('sensors: "Add several…" on a phone with safe-area insets (top 59, bottom 34; then on its side, 47 each side, bottom 21)');
  const ss = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
  await ss.phone();
  let viaCdp = true;
  const insets = async (top, right, bottom, left) => {
    if (viaCdp) {
      try { await ss.S('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } }); }
      catch { viaCdp = false; }
    }
    if (!viaCdp) await ss.evaluate(`(() => { const d = ${R}?.querySelector('dialog'); if (!d) return 0;
      for (const [k, v] of Object.entries({ top: ${top}, right: ${right}, bottom: ${bottom}, left: ${left} })) d.style.setProperty('--dz-safe-' + k, v + 'px'); return 1; })()`);
    await sleep(150); await ss.evaluate(settle);
  };
  await insets(59, 0, 34, 0);
  await newPcDesign(ss, 'Netþjónn í síma', undefined, 'sensor', 'srv');
  await insets(59, 0, 34, 0);
  console.log(`(insets emulated by ${viaCdp ? 'CDP Emulation.setSafeAreaInsetsOverride' : 'the dialog\'s --dz-safe-* properties'})`);
  await chooseTab(ss, 'parts');
  await ss.evaluate(`${WR}.querySelector('.sensors-several').click()`); await ss.evaluate(settle);
  const sbox = () => ss.evaluate(`(() => { const d = ${DLG}; const r = d.getBoundingClientRect(); const l = d.querySelector('.rows-list');
    return { open: d.open, l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, scrolls: l.scrollHeight > l.clientHeight }; })()`);
  const s1 = await sbox();
  check('upright, 45 sensors: the dialog starts 8 px below the 59 px top inset and ends 8 px above the 34 px bottom one, the list scrolling inside it, the screen\'s width',
    s1.open && s1.scrolls && s1.t >= 59 + 8 - 0.5 && s1.b <= s1.vh - 34 - 8 + 0.5 && s1.l >= -0.5 && s1.r <= s1.vw + 0.5 && s1.r - s1.l >= s1.vw - 1, JSON.stringify(s1));
  await ss.evaluate(`${DLG}.querySelector('.rows-cancel').click()`); await ss.evaluate(settle);
  await ss.S('Emulation.setDeviceMetricsOverride', { width: 915, height: 412, deviceScaleFactor: DPR, mobile: true });
  await insets(0, 47, 21, 47);
  await sleep(300); await ss.evaluate(settle);
  await chooseTab(ss, 'parts');
  await ss.evaluate(`${WR}.querySelector('.sensors-several').click()`); await ss.evaluate(settle);
  const s2 = await sbox();
  check('on its side (915 × 412, the phone layout): inside the 47 px side insets, 8 px clear of the top and of the 21 px bottom inset',
    s2.open && s2.l >= 47 - 0.5 && s2.r <= s2.vw - 47 + 0.5 && s2.t >= 8 - 0.5 && s2.b <= s2.vh - 21 - 8 + 0.5 && s2.r - s2.l >= s2.vw - 94 - 1, JSON.stringify(s2));
  await ss.evaluate(`${DLG}.querySelector('.rows-cancel').click()`); await ss.evaluate(settle);
  check('nothing on this page made a service call', (await actuations(ss)).length === 0);
  check('no uncaught exception on the page', ss.errors.length === 0, JSON.stringify(ss.errors));
  await ss.close();
  }
  // ── one sensor with its name: Parts' "Add with name" box ──
  {
  section('sensors: "Add with name" — the box beside "Add several…", ticked unless remembered off, by keyboard (1280 × 800)');
  const nw = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
  const BOX = `${WR}.querySelector('#dz-sensor-name')`;
  const boxNow = (pg) => pg.evaluate(`(() => { const b = ${BOX}; const sev = ${WR}.querySelector('.sensors-several'); const list = ${WR}.querySelector('.palette .sensors');
    return b ? { checked: b.checked, type: b.type, label: b.closest('label')?.textContent.trim() ?? null, line: b.closest('.sensors-tools') === (sev?.parentElement ?? b.closest('.sensors-tools')),
      withSeveral: !!sev, before: !!(b.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING), stored: localStorage.getItem('${SENSOR_NAME_KEY}') } : null; })()`);
  /** Space as a person presses it. */
  const spaceKey = async (pg) => {
    await pg.S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ', unmodifiedText: ' ' });
    await pg.S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    await sleep(60); await pg.evaluate(settle);
  };
  const ROW_OF = (entity, label) => ({ type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'badge', text: label, style: { grow: 1 } }, { type: 'value', entity }] });
  /** The items of `list` from index `i` on. */
  const from = (list, i) => list.filter((_, k) => k >= i);
  const nSteps = (pg) => pg.evaluate(`(() => { const h = ${D}._history; let n = 0; while (h.canUndo()) { h.undo(); n++; } for (let i = 0; i < n; i++) h.redo(); return n; })()`);
  const TIED = 'This design reads Borðtölva\'s own sensors, so it fits that device only.';
  const partSel = (id) => `${WR}.querySelector('[data-part="sensor:${id}"]')`;
  const tapPart = async (pg, id) => {
    await pg.evaluate(`${partSel(id)}.scrollIntoView({ block: 'nearest' })`);
    await pg.clickAt(await centre(pg, partSel(id))); await pg.evaluate(settle);
  };
  // Nothing remembered: the workbench reads the choice when it is made.
  await nw.evaluate(`localStorage.removeItem('${SENSOR_NAME_KEY}')`);
  await newPcDesign(nw, 'Tölva með nöfnum');
  const nb0 = await boxNow(nw);
  check('the PC\'s sensors: an "Add with name" checkbox on "Add several…"\'s line, before the list, ticked with nothing remembered',
    !!nb0 && nb0.type === 'checkbox' && nb0.label === 'Add with name' && nb0.withSeveral && nb0.line && nb0.before && nb0.checked === true && nb0.stored === null, JSON.stringify(nb0));
  await nw.evaluate(`${BOX}.focus()`);
  await spaceKey(nw);
  const nbOff = await boxNow(nw);
  check('…Space unticks it, remembered off in this browser', nbOff.checked === false && nbOff.stored === '0', JSON.stringify(nbOff));
  const sevRect = await nw.evaluate(`(() => { const b = ${WR}.querySelector('.sensors-several').getBoundingClientRect(), p = ${WR}.querySelector('.palette').getBoundingClientRect(), x = ${BOX}.closest('label').getBoundingClientRect();
    return { sevW: b.width, palW: p.width, boxRight: x.right, palRight: p.right, below: x.top >= b.bottom - 0.5 }; })()`);
  check('…in Parts\' column the box wraps under the button, which keeps its full width; nothing past the column',
    sevRect.below && sevRect.boxRight <= sevRect.palRight + 0.5 && sevRect.sevW >= sevRect.palW - 30, JSON.stringify(sevRect));
  await nw.evaluate(`${WR}.querySelector('.sensors-several').focus()`);
  await nw.key('Tab', 'Tab', 9);
  const onBox = await nw.evaluate(`${WR}.activeElement?.id ?? null`);
  await spaceKey(nw);
  const nb1 = await boxNow(nw);
  check('Tab from "Add several…" reaches the box; Space ticks it, remembered in this browser, focus kept',
    onBox === 'dz-sensor-name' && nb1.checked === true && nb1.stored === '1' && (await nw.evaluate(`${WR}.activeElement?.id ?? null`)) === 'dz-sensor-name', JSON.stringify({ onBox, nb1 }));

  section('sensors: "Add with name" ticked — a tap, a drag and a slot add the row of a caption and the reading');
  const n0 = await design(nw);
  const ns0 = await nSteps(nw);
  await tapPart(nw, 'sensor.bordtolva_cpu_load');
  const n1 = await design(nw);
  const cpuRow = ROW_OF('sensor.bordtolva_cpu_load', 'CPU load');
  const rowPath = `root.children.${n0.root.children.length}`;
  check('CPU load tapped: exactly one part added at the end of the tile, the row "Add several…" makes for it (a Label with its name, then its value)',
    JSON.stringify(n1.root.children) === JSON.stringify([...n0.root.children, cpuRow]), JSON.stringify(n1.root));
  check('…one undo step, the row selected, said "CPU load added to the tile"',
    (await nSteps(nw)) === ns0 + 1 && (await nw.evaluate(`${WB}._selected`)) === rowPath && (await text(nw, WR, '.refusal')) === 'CPU load added to the tile',
    JSON.stringify({ sel: await nw.evaluate(`${WB}._selected`), said: await text(nw, WR, '.refusal') }));
  check('…in the same step own_only set and the line that it fits Borðtölva only', n0.own_only === undefined && n1.own_only === true && (await text(nw, WR, '.tile-tied')) === TIED,
    JSON.stringify({ own: [n0.own_only, n1.own_only], tied: await text(nw, WR, '.tile-tied') }));
  const drawnN = await nw.evaluate(`(() => { const c = ${BCARD}.shadowRoot; return { cap: c.querySelector('[data-p="${rowPath}.children.0"]')?.textContent.trim() ?? null,
    val: c.querySelector('[data-p="${rowPath}.children.1"]')?.textContent.trim() ?? null, error: !!c.querySelector('.dz-error') }; })()`);
  check('…the tile draws the name and the reading', drawnN.cap === 'CPU load' && drawnN.val === '17 %' && !drawnN.error, JSON.stringify(drawnN));
  await nw.key('z', 'KeyZ', 90, 2); await nw.evaluate(settle);
  check('one Ctrl+Z removes it, own_only and all', JSON.stringify(await design(nw)) === JSON.stringify(n0), JSON.stringify(await design(nw)));
  const lineR = (await rectsOf(nw, L))[0];
  let nmid = {};
  await nw.drag(await centre(nw, partSel('sensor.bordtolva_memory_use')), { x: lineR.x + lineR.w - 2, y: lineR.y + lineR.h / 2 }, { steps: 10,
    beforeRelease: async () => { await nw.evaluate(settle); nmid = await nw.evaluate(`({ ghost: ${WR}.querySelector('.ghost')?.textContent.trim() ?? null, marker: !!${WR}.querySelector('.marker') })`); } });
  await nw.evaluate(settle);
  const n2 = await design(nw);
  check('Memory use dragged onto the first line: the ghost names it as before; the row lands at the line\'s end, nothing else changed; one undo step',
    nmid.ghost === 'Memory use' && nmid.marker && JSON.stringify(n2.root.children[0].children) === JSON.stringify([...n0.root.children[0].children, ROW_OF('sensor.bordtolva_memory_use', 'Memory use')])
    && JSON.stringify(from(n2.root.children, 1)) === JSON.stringify(from(n0.root.children, 1)) && (await nSteps(nw)) === ns0 + 1, JSON.stringify({ nmid, line: n2.root.children[0] }));
  check('…said "Memory use added to Row"', (await text(nw, WR, '.refusal')) === 'Memory use added to Row', await text(nw, WR, '.refusal'));
  await nw.key('z', 'KeyZ', 90, 2); await nw.evaluate(settle);
  await nw.evaluate(`${WR}.querySelector('#dz-layout').click()`); await nw.evaluate(settle);
  await click(nw, WR, '.outline [data-path="root.children.0.children.0"]');
  const n3 = await design(nw);
  await nw.clickAt(await centre(nw, `${WR}.querySelector('.overlay .slot[data-parent="root"]')`)); await nw.evaluate(settle);
  await tapPart(nw, 'sensor.bordtolva_disk_use');
  const n4 = await design(nw);
  check('the layout view on, the tile\'s slot chosen with a part in the first Row selected: the row lands at the slot, the end of the tile',
    JSON.stringify(n4.root.children) === JSON.stringify([...n3.root.children, ROW_OF('sensor.bordtolva_disk_use', 'Disk use')]), JSON.stringify(n4.root));
  await nw.evaluate(`${WR}.querySelector('#dz-layout').click()`); await nw.evaluate(settle);
  await nw.key('z', 'KeyZ', 90, 2); await nw.evaluate(settle);
  // "Add several…" ignores the box: the same Column of rows as with it off.
  await click(nw, WR, '.outline [data-path="root"]');
  const n5 = await design(nw);
  await nw.evaluate(`${WR}.querySelector('.sensors-several').click()`); await nw.evaluate(settle);
  await nw.evaluate(`(() => { const d = ${WR}.querySelector('dialog.sensor-rows'); for (const id of ['sensor.bordtolva_cpu_load', 'sensor.bordtolva_uptime']) d.querySelector('input[value="' + id + '"]').click(); return 1; })()`);
  await nw.evaluate(settle);
  await nw.evaluate(`${WR}.querySelector('dialog.sensor-rows .rows-add').click()`); await sleep(200); await nw.evaluate(settle);
  const n6 = await design(nw);
  check('"Add several…" with the box ticked: the same one Column of rows, "2 sensors added to the tile"',
    JSON.stringify(n6.root.children.at(-1)) === JSON.stringify({ type: 'column', style: { gap: 4 }, children: [ROW_OF('sensor.bordtolva_cpu_load', 'CPU load'), ROW_OF('sensor.bordtolva_uptime', 'Uptime')] })
    && n6.root.children.length === n5.root.children.length + 1 && (await text(nw, WR, '.refusal')) === '2 sensors added to the tile', JSON.stringify(n6.root.children.at(-1)));
  await nw.key('z', 'KeyZ', 90, 2); await nw.evaluate(settle);

  section('sensors: "Add with name" remembered across a reopen and a 1280 → 600 → 1280 resize; unticked, a tap adds the value alone');
  await click(nw, R, '.close');
  if (await nw.evaluate(`!!${D} && !!${R}.querySelector('.prompt .discard')`)) await click(nw, R, '.prompt .discard');
  await nw.evaluate(settle);
  const closed = !(await nw.evaluate(`!!${D}`));
  await newPcDesign(nw, 'Tölva aftur');
  check('the designer closed and opened again: the box still ticked', closed && (await boxNow(nw))?.checked === true, JSON.stringify({ closed, box: await boxNow(nw) }));
  const wbEl = await nw.evaluate(`(() => { window.__wbBefore = ${WB}; return 1; })()`);
  await nw.S('Emulation.setDeviceMetricsOverride', { width: 600, height: 800, deviceScaleFactor: DPR, mobile: false });
  await sleep(400); await nw.evaluate(settle);
  const at600 = await nw.evaluate(`({ narrow: ${WB}.narrow, same: window.__wbBefore === ${WB}, checked: ${BOX}?.checked ?? null })`);
  await nw.S('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: DPR, mobile: false });
  await sleep(400); await nw.evaluate(settle);
  const at1280 = await nw.evaluate(`({ narrow: ${WB}.narrow, checked: ${BOX}?.checked ?? null })`);
  check('…at 600 px (the phone layout) still ticked; back at 1280 px still ticked', wbEl === 1 && at600.narrow && at600.checked === true && !at1280.narrow && at1280.checked === true,
    JSON.stringify({ at600, at1280 }));
  await nw.evaluate(`${BOX}.click()`); await nw.evaluate(settle);
  const u0 = await design(nw);
  await tapPart(nw, 'sensor.bordtolva_cpu_load');
  const u1 = await design(nw);
  check('unticked (remembered off): CPU load tapped adds the value alone, said by its reading, as before',
    (await boxNow(nw)).stored === '0' && JSON.stringify(u1.root.children) === JSON.stringify([...u0.root.children, { type: 'value', entity: 'sensor.bordtolva_cpu_load' }])
    && (await text(nw, WR, '.refusal')) === 'CPU load value added to the tile', JSON.stringify({ last: u1.root.children.at(-1), said: await text(nw, WR, '.refusal') }));
  await nw.evaluate(`${BOX}.click()`); await nw.evaluate(settle);

  section('sensors: "Add with name" into a Per channel block on the 2-channel relay, whose one sensor has the box alone');
  await click(nw, R, '.back');
  if (await nw.evaluate(`!!${R}.querySelector('.discard')`)) await click(nw, R, '.discard');
  await newPcDesign(nw, 'Skrifstofa með nafni', 'blank', 'relay', 'pm4');
  const rb0 = await boxNow(nw);
  check('Skrifstofa 2PM, Voltage alone: the box there, ticked, with no "Add several…"', !!rb0 && rb0.checked === true && !rb0.withSeveral && rb0.before, JSON.stringify(rb0));
  await click(nw, WR, '[data-part="each"]');
  const eachP = await nw.evaluate(`${WB}._selected`);
  await tapPart(nw, 'sensor.skrifstofa_2pm_voltage');
  const ed = await design(nw);
  const eachN = from(eachP.split('.'), 1).reduce((n, k) => (k === 'children' ? n : n?.children?.[Number(k)]), ed.root);
  const relayDrawn = await nw.evaluate(`[...${BCARD}.shadowRoot.querySelectorAll('[data-p="${eachP}.children.0.children.1"]')].map(e => e.textContent.trim())`);
  check('…tapped into the block: the row replaces its placeholder, no channel on either part; the tile draws the reading once per channel',
    eachN?.type === 'each' && JSON.stringify(eachN.children) === JSON.stringify([ROW_OF('sensor.skrifstofa_2pm_voltage', 'Voltage')]) && JSON.stringify(relayDrawn) === '["231 V","231 V"]'
    && (await text(nw, WR, '.refusal')) === 'Voltage added to Per channel', JSON.stringify({ eachN, relayDrawn, said: await text(nw, WR, '.refusal') }));

  section('sensors: "Add with name" on a canvas — two parts on one row by tap and by drag (a 12 × 1 marker), refused on taken cells, into a Row as the row');
  await click(nw, R, '.back');
  if (await nw.evaluate(`!!${R}.querySelector('.discard')`)) await click(nw, R, '.discard');
  await newPcDesign(nw, 'Striga með nöfnum', 'canvas');
  await click(nw, WR, '.outline [data-path="root"]');
  const k0 = await design(nw);
  const ks0 = await nSteps(nw);
  const kTop = Math.max(...k0.root.children.map(c => c.at.y + c.at.h));
  const PAIR = (entity, label, y) => [{ type: 'badge', text: label, at: { x: 1, y, w: 8, h: 1 } }, { type: 'value', entity, at: { x: 9, y, w: 4, h: 1 } }];
  await tapPart(nw, 'sensor.bordtolva_cpu_load');
  const k1 = await design(nw);
  check('CPU load tapped onto the canvas: its caption 8 × 1 at column 1 and its reading 4 × 1 at column 9 on the first free full-width row; nothing else changed',
    JSON.stringify(k1.root.children) === JSON.stringify([...k0.root.children, ...PAIR('sensor.bordtolva_cpu_load', 'CPU load', kTop)]), JSON.stringify(from(k1.root.children, k0.root.children.length)));
  check('…one undo step, the caption selected, "CPU load added to the tile", own_only set and the tied line',
    (await nSteps(nw)) === ks0 + 1 && (await nw.evaluate(`${WB}._selected`)) === `root.children.${k0.root.children.length}` && (await text(nw, WR, '.refusal')) === 'CPU load added to the tile'
    && k1.own_only === true && (await text(nw, WR, '.tile-tied')) === TIED, JSON.stringify({ sel: await nw.evaluate(`${WB}._selected`), said: await text(nw, WR, '.refusal'), own: k1.own_only }));
  const kg = async () => { const r = (await rectsOf(nw, 'root'))[0]; return r ? { ...r, cell: r.w / 12 } : null; };
  const kxy = (g, x, y) => ({ x: g.x + (x - 0.5) * g.cell, y: g.y + (y - 0.5) * g.cell });
  let g1 = await kg();
  let kmid = {};
  await nw.drag(await centre(nw, partSel('sensor.bordtolva_disk_use')), kxy(g1, 6, kTop + 2), { steps: 10, beforeRelease: async () => {
    await nw.evaluate(settle);
    kmid = await nw.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); if (!m) return null; const b = m.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, refused: m.classList.contains('refused') }; })()`);
  } });
  await nw.evaluate(settle);
  const k2 = await design(nw);
  check('Disk use dragged to column 6 two rows lower: mid-drag a 12 × 1 marker across that row, not refused',
    !!kmid && !kmid.refused && Math.abs(kmid.x - g1.x) <= 1 && Math.abs(kmid.y - (g1.y + (kTop + 1) * g1.cell)) <= 1 && Math.abs(kmid.w - 12 * g1.cell) <= 1 && Math.abs(kmid.h - g1.cell) <= 1,
    JSON.stringify({ kmid, g1 }));
  check('…dropped: the caption and the reading on that row, one undo step',
    JSON.stringify(k2.root.children) === JSON.stringify([...k1.root.children, ...PAIR('sensor.bordtolva_disk_use', 'Disk use', kTop + 2)]) && (await nSteps(nw)) === ks0 + 2,
    JSON.stringify(from(k2.root.children, k1.root.children.length)));
  g1 = await kg();
  let kref = {};
  await nw.drag(await centre(nw, partSel('sensor.bordtolva_uptime')), kxy(g1, 3, kTop), { steps: 10, beforeRelease: async () => {
    await nw.evaluate(settle);
    kref = await nw.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); return m ? { refused: m.classList.contains('refused'), w: m.getBoundingClientRect().width } : null; })()`);
  } });
  await nw.evaluate(settle);
  check('Uptime dragged onto CPU load\'s row: the marker refused (red), the drop changes nothing and says why',
    !!kref?.refused && Math.abs(kref.w - 12 * g1.cell) <= 1 && JSON.stringify(await design(nw)) === JSON.stringify(k2) && (await text(nw, WR, '.refusal')) === 'Another part is there.'
    && (await nSteps(nw)) === ks0 + 2, JSON.stringify({ kref, why: await text(nw, WR, '.refusal') }));
  const k2b = { ...k2, root: { ...k2.root, children: [...k2.root.children, { type: 'text', source: 'name', at: { x: 11, y: kTop + 4, w: 1, h: 1 } }] } };
  await nw.evaluate(`(async () => { ${WB}.dispatchEvent(new CustomEvent('hdd-dz-edit', { detail: { design: ${JSON.stringify(k2b)} }, bubbles: true, composed: true })); return 1; })()`);
  await sleep(200); await nw.evaluate(settle);
  g1 = await kg();
  let kref2 = {};
  await nw.drag(await centre(nw, partSel('sensor.bordtolva_uptime')), kxy(g1, 2, kTop + 4), { steps: 10, beforeRelease: async () => {
    await nw.evaluate(settle);
    kref2 = await nw.evaluate(`(() => { const m = ${WR}.querySelector('.marker.cells'); if (!m) return null; const b = m.getBoundingClientRect(); return { refused: m.classList.contains('refused'), x: b.x, y: b.y, w: b.width }; })()`);
  } });
  await nw.evaluate(settle);
  check('…and onto a row where only the reading\'s cells are taken (a part at column 11): the 12 × 1 marker on that row refused, nothing added, the reason said',
    !!kref2?.refused && Math.abs(kref2.x - g1.x) <= 1 && Math.abs(kref2.y - (g1.y + (kTop + 3) * g1.cell)) <= 1 && Math.abs(kref2.w - 12 * g1.cell) <= 1
    && JSON.stringify(await design(nw)) === JSON.stringify(k2b) && (await text(nw, WR, '.refusal')) === 'Another part is there.', JSON.stringify({ kref2, last: (await design(nw)).root.children.at(-1) }));
  await click(nw, R, '.undo'); await nw.evaluate(settle);
  await click(nw, WR, '.outline [data-path="root"]');
  await click(nw, WR, '[data-part="row"]');
  const kRow = await nw.evaluate(`${WB}._selected`);
  await tapPart(nw, 'sensor.bordtolva_memory_use');
  const k3 = await design(nw);
  const kRowN = k3.root.children[Number(kRow.split('.').pop())];
  check('a Row placed on the canvas and selected: the row goes into it, replacing its placeholder, "Memory use added to Row"',
    kRowN?.type === 'row' && !!kRowN.at && JSON.stringify(kRowN.children) === JSON.stringify([ROW_OF('sensor.bordtolva_memory_use', 'Memory use')]) && (await text(nw, WR, '.refusal')) === 'Memory use added to Row',
    JSON.stringify({ kRow, kRowN, said: await text(nw, WR, '.refusal') }));
  check('nothing on this page made a service call', (await actuations(nw)).length === 0, JSON.stringify(await actuations(nw)));
  check('no uncaught exception on the page', nw.errors.length === 0, JSON.stringify(nw.errors));
  await nw.close();

  section('sensors: "Add with name" on a phone (412 × 915, touch)');
  const np = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
  await np.phone();
  await newPcDesign(np, 'Tölva í síma með nafni');
  await chooseTab(np, 'parts');
  await np.evaluate(`${BOX}.scrollIntoView({ block: 'center' })`); await sleep(150); await np.evaluate(settle);
  const npBox = await np.evaluate(`(() => { const l = ${BOX}.closest('label').getBoundingClientRect(), s = ${WR}.querySelector('.sensors-several').getBoundingClientRect();
    return { h: l.height, l: l.left, r: l.right, sameLine: Math.abs((l.top + l.bottom) / 2 - (s.top + s.bottom) / 2) <= 2, doc: document.documentElement.scrollWidth }; })()`);
  check('the box on the phone: its label at least 40 px high, inside 412 px, on the line of "Add several…"',
    npBox.h >= 40 && npBox.l >= 0 && npBox.r <= 412 && npBox.sameLine && npBox.doc <= 412, JSON.stringify(npBox));
  await np.touch.tap(await centre(np, `${BOX}.closest('label')`)); await np.evaluate(settle);
  check('…tapped by a finger: ticked', (await boxNow(np))?.checked === true);
  await np.evaluate(`${D}._toast = undefined`);
  const p0 = await design(np);
  await np.evaluate(`${partSel('sensor.bordtolva_cpu_load')}.scrollIntoView({ block: 'center' })`); await sleep(150); await np.evaluate(settle);
  await np.touch.tap(await centre(np, partSel('sensor.bordtolva_cpu_load'))); await np.evaluate(settle);
  const p1 = await design(np);
  check('…CPU load tapped by a finger: the caption and reading row added at the end of the tile',
    JSON.stringify(p1.root.children) === JSON.stringify([...p0.root.children, ROW_OF('sensor.bordtolva_cpu_load', 'CPU load')]), JSON.stringify(p1.root));
  check('nothing on this page made a service call', (await actuations(np)).length === 0);
  check('no uncaught exception on the page', np.errors.length === 0, JSON.stringify(np.errors));
  await np.close();
  }
  if (SENSOR_ROWS_SHOT) {
    // Parts with the sensors section at the top of its scroll, at 1280 × 800 and on a
    // phone; then, when the designer has it, the dialog with three ticked, and the
    // tile after Add; and the workbench after adding three to a Canvas design.
    // The first two and the canvas pair are the pictures a "before" is taken of.
    const shotOf = (v) => SENSOR_ROWS_SHOT.replace('{v}', v);
    const quiet = async (pg, y) => { await pg.mouse.move(2, y, false); await pg.evaluate(`${D}._toast = undefined`); await sleep(200); };
    const TICK = ['cpu_load', 'disk_use', 'memory_use'];
    const tickThree = (pg) => pg.evaluate(`(() => { const d = ${WR}.querySelector('dialog.sensor-rows');
      for (const id of ${JSON.stringify(TICK)}) d.querySelector('input[value="sensor.bordtolva_' + id + '"]')?.click(); return 1; })()`).then(() => pg.evaluate(settle));
    const ra = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
    await newPcDesign(ra, 'Tölvuyfirlit');
    await ra.evaluate(`${WR}.querySelector('#dz-sensors-h')?.scrollIntoView({ block: 'start' })`);
    await quiet(ra, 790);
    await ra.shot(shotOf(''));
    if (await ra.evaluate(`!!${WR}.querySelector('.sensors-several')`)) {
      await click(ra, WR, '.sensors-several');
      await tickThree(ra);
      await quiet(ra, 790);
      await ra.shot(shotOf('-dialog'));
      await click(ra, WR, 'dialog.sensor-rows .rows-add');
      await sleep(300); await ra.evaluate(settle);
      await quiet(ra, 790);
      await ra.shot(shotOf('-added'));
    }
    await ra.close();
    const rb = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
    await rb.phone();
    await newPcDesign(rb, 'Tölvuyfirlit');
    await chooseTab(rb, 'parts');
    await rb.evaluate(`${WR}.querySelector('#dz-sensors-h')?.scrollIntoView({ block: 'center' })`);
    await quiet(rb, 900);
    await rb.shot(shotOf('-phone'));
    if (await rb.evaluate(`!!${WR}.querySelector('.sensors-several')`)) {
      await rb.touch.tap(await centre(rb, `${WR}.querySelector('.sensors-several')`));
      await rb.evaluate(settle);
      await tickThree(rb);
      await quiet(rb, 900);
      await rb.shot(shotOf('-dialog-phone'));
    }
    await rb.close();
    // The same three added to a new Canvas design, the workbench after Add, at
    // 1280 × 800 (`-canvas`) and on a phone (`-canvas-phone`).
    const rc = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
    await newPcDesign(rc, 'Tölvurúður', 'canvas');
    if (await rc.evaluate(`!!${WR}.querySelector('.sensors-several')`)) {
      await click(rc, WR, '.outline [data-path="root"]');
      await click(rc, WR, '.sensors-several');
      await tickThree(rc);
      await click(rc, WR, 'dialog.sensor-rows .rows-add');
      await sleep(300); await rc.evaluate(settle);
      await quiet(rc, 790);
      await rc.shot(shotOf('-canvas'));
    }
    await rc.close();
    const rd = await newPage('dist', pcCfg, [412, 915], false, 'module', 'off', true);
    await rd.phone();
    await newPcDesign(rd, 'Tölvurúður', 'canvas');
    await chooseTab(rd, 'parts');
    if (await rd.evaluate(`!!${WR}.querySelector('.sensors-several')`)) {
      await rd.touch.tap(await centre(rd, `${WR}.querySelector('.sensors-several')`));
      await rd.evaluate(settle);
      await tickThree(rd);
      await rd.touch.tap(await centre(rd, `${WR}.querySelector('dialog.sensor-rows .rows-add')`));
      await sleep(300); await rd.evaluate(settle);
      await chooseTab(rd, 'outline');
      await quiet(rd, 900);
      await rd.shot(shotOf('-canvas-phone'));
    }
    await rd.close();
    // When the designer has "Add with name": ticked, CPU load tapped onto a new
    // Simple design, the workbench after it at 1280 × 800 (`-named`).
    const re = await newPage('dist', pcCfg, [1280, 800], false, 'module', 'off', true);
    await newPcDesign(re, 'Tölva með nafni');
    if (await re.evaluate(`!!${WR}.querySelector('#dz-sensor-name')`)) {
      await re.evaluate(`${WR}.querySelector('#dz-sensor-name').click()`); await re.evaluate(settle);
      await re.evaluate(`${WR}.querySelector('#dz-sensors-h')?.scrollIntoView({ block: 'start' })`);
      await re.clickAt(await centre(re, `${WR}.querySelector('[data-part="sensor:sensor.bordtolva_cpu_load"]')`));
      await sleep(300); await re.evaluate(settle);
      await quiet(re, 790);
      await re.shot(shotOf('-named'));
    }
    await re.close();
    console.log(`(sensor rows screenshots saved beside ${shotOf('')})`);
  }
  }

  if (CONTROLS_ONLY) await freeControls();
  else if (!SENSORS_ONLY && !VIEWS_ONLY && !CANVAS_ONLY) await freeTiles();
  if (!SENSORS_ONLY && !FREE_ONLY && !CANVAS_ONLY) await viewsSwitch();
  if (!SENSORS_ONLY && !FREE_ONLY && !VIEWS_ONLY && !CANVAS_ONLY) await workSafety();
  if (!SENSORS_ONLY && !FREE_ONLY && !VIEWS_ONLY && !CANVAS_ONLY) await editorDesignRow();
  if (!SENSORS_ONLY && !FREE_ONLY && !VIEWS_ONLY && !CANVAS_ONLY) { await panels(); await panelBlanks(); await panelFields(); await panelOdd(); await panelPages(); await panelEditor(); }
  }
} finally {
  browser.close();
  srv.close();
}

const skipNote = skipped ? `, ${skipped} skipped (--no-pixels: the key rectangles against DESKTOP_RECTS)` : '';
console.log(failed ? `\nCHECK DESIGNER: ${failed} FAILED, ${passed} passed${skipNote}` : `\nCHECK DESIGNER OK: ${passed} of ${passed} passed${skipNote}`);
process.exitCode = failed ? 1 : 0;
