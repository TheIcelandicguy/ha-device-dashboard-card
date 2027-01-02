#!/usr/bin/env node
/**
 * Headless checks for tile designs, on a FAKE `hass`. Not part of `npm test`: it
 * needs Chrome, and the off-state half needs `master`'s bundle. CI runs both
 * halves on the runner's Chrome with `--no-pixels` and `--reference`.
 *
 *   npm run check:designs                 both halves
 *   npm run check:designs -- off          the off-state comparison only
 *   npm run check:designs -- on           the on-state checks only
 *
 * Options:
 *   --reference <file>   the bundle the off-state half compares against
 *                        (default: `git show master:dist/ha-device-dashboard.js`,
 *                        read into memory, never written anywhere)
 *   --bundle <file>      the bundle under test (default: dist/ha-device-dashboard.js)
 *   --write-baseline     record the on-state baseline (below) instead of comparing
 *                        against it; run it on a bundle whose designs draw right
 *   --no-pixels          compare the baseline's markup only, not the recorded
 *                        part sizes, which depend on the machine's fonts (CI
 *                        runs on Linux); says so in the output
 *   --snapshot <file>    also compare on a hass snapshot JSON you saved yourself
 *                        ({ states, entities, devices, areas }); local only —
 *                        never commit one, it is your household
 *   --panel-shot <name{v}.png>  save the panel card with #89's config at
 *                        464 × 404 ({v} -464x404) and 464 × 348 (-464x348), and
 *                        each of the six shapes ({v} -a-404 … -f-348), dpr 2
 *   --room-next <file>   the panel file built under another tag (ROOM_TAG,
 *                        `npm run build:room:local`), loaded beside the card;
 *                        CI builds it and passes it
 *   --acting-only        only the section on how the cards act (touch, at full
 *                        speed and with the CPU slowed six times; strips,
 *                        confirm_off, refused calls)
 *   --pages-shot <dir>   save the pages panel's main page, its fan page and the
 *                        named sliders (pages-main.png, pages-more.png,
 *                        panel-named-sliders.png) there
 *
 * #89's own bundle, for the panel's "same calls" comparison, is read from
 * `scripts/fixtures/room-panel-first.js` (else `git show 55e9927:…`). With `CI`
 * set, a missing bundle or a missing --room-next file is a FAIL.
 *   CHROME=<path>        Chrome's path, when it is not in the default place
 *   CHROME_NO_SANDBOX=1  add --no-sandbox --disable-dev-shm-usage (CI on Linux)
 *
 * OFF STATE. With no `designs` in the config, the bundle under test must render
 * the same shadow-root `innerHTML` as the reference for the same `hass` — after
 * the first render AND after one state push. That is the promise that a card
 * with no designs is unchanged. The fake fleet includes a 2PM whose relays were
 * renamed and a device with two renamed covers, listed out of alphabetical
 * order, so the primary switch and the first cover are picked by registry order.
 *
 * ON STATE. One design at card level on the same fleet: what draws, what falls
 * back, the error tile, every tap and slider, colour reaching the fills, the
 * accessible names, translated readings and the control hit area. Then lists:
 * a card-wide list plus a room design, where each tile draws the first design
 * that fits it and a design that does not fit hands the tile on. Then the look:
 * custom hex colours on text, a toggle and a bar, weight, a value's icon, a
 * Label in a grid, and that a toggle in a transparent colour keeps the card's
 * focus ring and its tile's offline dimming. Then toggle shapes (button, pill:
 * on / off, click, Space, Enter, disabled, momentary input, size, Icelandic
 * words) and slider thickness (each track's height from the input's user-agent
 * shadow tree, a vertical one's 7em, a real drag). Then the `tile` block: the
 * tile's background, accent, radius, padding and min-height, none of it on a tile
 * that falls back; span 2 and 4 in a room, at 560 and 360 px, order, overflow,
 * Favourites and a glance view unchanged; a 400 px compact tile beside its
 * neighbours; and the offline dimming under a background in the text colour.
 * Then a canvas design: the same height whatever a device draws, holes, a Per
 * channel box with equal repeats, an invalid canvas's error tile, and at three
 * tile widths square cells and parts filling their boxes; then taps, a slider
 * drag, the detail sheet and an inert card on canvas tiles.
 * Then house info on a free tile (`info`): the numbers and a list drawn, a
 * room's devices, the alert tones and their colours, an unknown item's error
 * tile, a light going off and a person coming home redrawn (the second inside
 * the 2 s window), the none word in Icelandic, and a clock redrawn by the
 * minute tick with the page's clock moved to just before the minute turns.
 * Then the panel card (`custom:hdd-room-panel`) from the same bundle, on a page
 * the wall display's size: #89's config at 464 × 404 and 464 × 348 (inside the
 * box, nothing cut or scrolling, in #89's order), its gestures' calls, a push it
 * does not show drawing nothing, inert, an explicit height and a resize, many
 * sizes of config, Icelandic, the error tiles, and a YAML panel design's fit
 * canvas, list blocks and holes.
 *
 * BASELINE. For the fixed fleet and the fixed on-state configs, every designed
 * tile's `innerHTML` and the size of each `[data-p]` element are kept in
 * `scripts/fixtures/designs-on-baseline.json`. The on half compares against it,
 * so a format change that should leave old designs alone is shown to; none of
 * those designs uses a field added after the baseline was recorded.
 * `--write-baseline` re-records it.
 *
 * Safety: the page gets a fake `hass` whose callService / callWS / callApi push
 * to a spy array and resolve. Nothing talks to Home Assistant, nothing writes to
 * Z: or to any dashboard, and no file is written except Chrome's throwaway
 * profile under the OS temp directory.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const modes = args.filter(a => a === 'off' || a === 'on');
/** `--acting-only`: the section on how the cards act (touch, strips, confirm_off, refused calls), alone. */
const ACTING_ONLY = args.includes('--acting-only');
const RUN_OFF = !ACTING_ONLY && (!modes.length || modes.includes('off'));
const RUN_ON = !ACTING_ONLY && (!modes.length || modes.includes('on'));
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** #89's card bundle (55e9927), byte for byte but one example entity id in
 *  the editor's help text, which named a real computer. */
const FIRST_PANEL_FILE = join('scripts', 'fixtures', 'room-panel-first.js');
/** Under CI (`CI` set, as GitHub Actions sets it) a comparison this check
 *  cannot make is a failure, not a note. */
const IN_CI = !!process.env.CI;

const bundles = {
  branch: readFileSync(opt('--bundle') ?? join('dist', 'ha-device-dashboard.js')),
  reference: RUN_OFF
    ? (opt('--reference') ? readFileSync(opt('--reference'))
      : execFileSync('git', ['show', 'master:dist/ha-device-dashboard.js'], { maxBuffer: 64 << 20 }))
    : Buffer.from(''),
  // The room panel as #89 shipped it, for the "same calls" comparison: the
  // committed copy (`FIRST_PANEL_FILE`), else `git show 55e9927:…` from this
  // clone's history; with neither it says so and skips — a FAIL under CI.
  original: (() => {
    if (existsSync(FIRST_PANEL_FILE)) return readFileSync(FIRST_PANEL_FILE);
    try { return execFileSync('git', ['show', '55e9927:dist/ha-device-dashboard.js'], { maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
  })(),
  // `--room-next <file>`: the stand-alone panel built under another tag
  // (`ROOM_TAG=hdd-room-panel-next npm run build:room:local`), loaded beside the card.
  next: opt('--room-next') ? readFileSync(opt('--room-next')) : null,
};
const SNAPSHOT = opt('--snapshot') ? readFileSync(opt('--snapshot')) : undefined;
const BASELINE_FILE = join('scripts', 'fixtures', 'designs-on-baseline.json');
const WRITE_BASELINE = args.includes('--write-baseline');
const NO_PIXELS = args.includes('--no-pixels');
if (NO_PIXELS && WRITE_BASELINE) throw new Error('--no-pixels cannot record a baseline: the sizes are part of it.');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── the fake fleet ───────────────────────────────────────────────────────────
// Shelly devices, so Shelly mode discovers them too. Names are invented.

const T = '2026-12-20T10:00:00Z';
const st = (state, attributes = {}) => ({ entity_id: '', state, attributes, last_changed: T, last_updated: T, context: { id: 'c' } });
const dev = (id, name, model, area, n) => ({
  id, name, manufacturer: 'Shelly', model, area_id: area, configuration_url: `http://192.0.2.${n}`,
  connections: [['mac', `02:00:00:00:00:${String(n).padStart(2, '0')}`]], identifiers: [['shelly', `020000000${n}`]],
  sw_version: '1.4.4', hw_version: 'gen2',
});
const W = (v, name) => st(String(v), { device_class: 'power', unit_of_measurement: 'W', friendly_name: name });

function fakeFleet() {
  const devices = {
    pm1: dev('pm1', 'Eldhús relay', 'Shelly Plus 1PM', 'eldhus', 21),
    pm2: dev('pm2', 'Stofa 2PM', 'Shelly Plus 2PM', 'stofa', 22),
    dim: dev('dim', 'Herbergi dimmer', 'Shelly Plus Wall Dimmer', 'herbergi', 23),
    i4: dev('i4', 'Forstofa i4', 'Shelly Plus I4', 'forstofa', 24),
    ht: dev('ht', 'Baðherbergi H&T', 'Shelly Plus H&T', 'bad', 25),
    cov: dev('cov', 'Stofa gluggatjöld', 'Shelly Plus 2PM', 'stofa', 26),
    una: dev('una', 'Bílskúr relay', 'Shelly Plus 1PM', 'bilskur', 27),
    spare: dev('spare', 'Úti relay', 'Shelly Plus 1PM', 'uti', 28),
    // Renamed relays, registry order not alphabetical: vifta (channel 0), then lampi.
    ren: dev('ren', 'Herbergi 2PM', 'Shelly Plus 2PM', 'herbergi', 29),
    // Two renamed covers on one device, vestur registered first.
    gar: dev('gar', 'Stofa gardínur', 'Shelly Pro Dual Cover PM', 'stofa', 30),
    trv: dev('trv', 'Stofa ofn', 'Shelly BLU TRV', 'stofa', 31),
  };
  const e = (device_id) => ({ device_id, platform: 'shelly' });
  const ev = (name) => st(T, { device_class: 'button', event_type: 'single_push',
    event_types: ['single_push', 'double_push', 'long_push'], friendly_name: name });
  // [entity id, device, state] in registry order — the order `hass.entities` keeps.
  const rows = [
    ['switch.eldhus_relay_switch_0', 'pm1', st('on', { friendly_name: 'Eldhús relay' })],
    ['sensor.eldhus_relay_switch_0_power', 'pm1', W(42.5, 'Eldhús relay Power')],
    ['sensor.eldhus_relay_switch_0_energy', 'pm1', st('12.3', { device_class: 'energy', unit_of_measurement: 'kWh', friendly_name: 'Eldhús relay Energy' })],
    ['binary_sensor.eldhus_relay_input_0_input', 'pm1', st('off', { device_class: 'power', friendly_name: 'Eldhús relay Input 0' })],

    ['switch.stofa_2pm_switch_0', 'pm2', st('on', { friendly_name: 'Stofa 2PM Switch 0' })],
    ['switch.stofa_2pm_switch_1', 'pm2', st('off', { friendly_name: 'Stofa 2PM Switch 1' })],
    ['sensor.stofa_2pm_switch_0_power', 'pm2', W(60, 'Stofa 2PM Switch 0 Power')],
    ['sensor.stofa_2pm_switch_1_power', 'pm2', W(0, 'Stofa 2PM Switch 1 Power')],

    ['light.herbergi_dimmer_light_0', 'dim', st('on', { friendly_name: 'Herbergi dimmer', brightness: 128,
      supported_color_modes: ['brightness'], color_mode: 'brightness', supported_features: 0 })],
    ['sensor.herbergi_dimmer_light_0_power', 'dim', W(8.1, 'Herbergi dimmer Power')],

    ['event.forstofa_i4_input_0', 'i4', ev('Forstofa i4 Input 0')],
    ['event.forstofa_i4_input_1', 'i4', ev('Forstofa i4 Input 1')],
    ['event.forstofa_i4_input_2', 'i4', ev('Forstofa i4 Input 2')],
    ['event.forstofa_i4_input_3', 'i4', ev('Forstofa i4 Input 3')],

    ['sensor.badherbergi_ht_temperature', 'ht', st('21.4', { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Baðherbergi H&T Temperature' })],
    ['sensor.badherbergi_ht_humidity', 'ht', st('48', { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Baðherbergi H&T Humidity' })],
    ['sensor.badherbergi_ht_battery', 'ht', st('87', { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Baðherbergi H&T Battery' })],

    ['cover.stofa_gluggatjold_cover_0', 'cov', st('open', { friendly_name: 'Stofa gluggatjöld', current_position: 40, supported_features: 15 })],
    ['sensor.stofa_gluggatjold_cover_0_power', 'cov', W(0, 'Stofa gluggatjöld Power')],

    ['switch.bilskur_relay_switch_0', 'una', st('unavailable', { friendly_name: 'Bílskúr relay' })],
    ['sensor.bilskur_relay_switch_0_power', 'una', W(0, 'Bílskúr relay Power')],

    ['switch.uti_relay_switch_0', 'spare', st('off', { friendly_name: 'Úti relay' })],
    ['sensor.uti_relay_switch_0_power', 'spare', W(0, 'Úti relay Power')],

    ['switch.herbergi_vifta', 'ren', st('off', { friendly_name: 'Herbergi 2PM Vifta' })],
    ['switch.herbergi_lampi', 'ren', st('on', { friendly_name: 'Herbergi 2PM Lampi' })],
    ['sensor.herbergi_2pm_power', 'ren', W(15, 'Herbergi 2PM Power')],

    ['cover.stofa_vestur', 'gar', st('open', { friendly_name: 'Stofa gardínur Vestur', current_position: 70, supported_features: 15 })],
    ['cover.stofa_austur', 'gar', st('closed', { friendly_name: 'Stofa gardínur Austur', current_position: 0, supported_features: 15 })],

    ['climate.stofa_ofn', 'trv', st('heat', { friendly_name: 'Stofa ofn', temperature: 21, current_temperature: 19.5,
      min_temp: 7, max_temp: 26, target_temp_step: 1, hvac_modes: ['off', 'heat'], hvac_action: 'heating' })],
    ['sensor.stofa_ofn_battery', 'trv', st('64', { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Stofa ofn Battery' })],
  ];
  const states = {};
  const entities = {};
  for (const [id, device, s] of rows) {
    s.entity_id = id;
    states[id] = s;
    entities[id] = { entity_id: id, ...e(device) };
  }
  const areas = Object.fromEntries([['eldhus', 'Eldhús'], ['stofa', 'Stofa'], ['herbergi', 'Herbergi'],
    ['forstofa', 'Forstofa'], ['bad', 'Baðherbergi'], ['bilskur', 'Bílskúr'], ['uti', 'Úti']]
    .map(([area_id, name]) => [area_id, { area_id, name }]));
  return { states, entities, devices, areas, language: 'en',
    locale: { language: 'en', number_format: 'language', time_format: 'language' },
    config: { unit_system: { temperature: '°C', length: 'km' }, time_zone: 'Atlantic/Reykjavik' },
    user: { is_admin: true, name: 'x' } };
}

/** The fake fleet and a PC holding sixteen sensors and nothing a role reads
 *  (no switch, brightness or power): what "Add several…" on a canvas is for. */
const PC_SENSORS = 16;
function pcFleet() {
  const f = fakeFleet();
  f.devices.pc = { ...dev('pc', 'Borðtölva', 'Shelly Plus H&T', 'stofa', 40), connections: [], identifiers: [['shelly', 'pc']] };
  for (let i = 0; i < PC_SENSORS; i++) {
    const id = `sensor.bordtolva_diskur_${i}`;
    f.states[id] = { ...st(String(10 + i), { unit_of_measurement: '%', friendly_name: `Borðtölva Diskur ${i}` }), entity_id: id };
    f.entities[id] = { entity_id: id, device_id: 'pc', platform: 'shelly' };
  }
  return f;
}

/** The fake fleet and what a free tile reads beyond it: a weather station's
 *  temperature on a device the card does not discover (not Shelly) and a helper
 *  on no device. Neither is any tile's own entity. */
function freeFleet() {
  const f = fakeFleet();
  f.devices.vedur = { id: 'vedur', name: 'Veðurstöð', manufacturer: 'Veðurstofa', model: 'Stöð', area_id: 'uti', connections: [], identifiers: [['met', 'vedur']] };
  f.states['sensor.vedurstod_hiti'] = { ...st('-3.5', { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Veðurstöð hiti' }), entity_id: 'sensor.vedurstod_hiti' };
  f.entities['sensor.vedurstod_hiti'] = { entity_id: 'sensor.vedurstod_hiti', device_id: 'vedur', platform: 'met' };
  f.states['input_boolean.gestir'] = { ...st('off', { friendly_name: 'Gestir' }), entity_id: 'input_boolean.gestir' };
  f.entities['input_boolean.gestir'] = { entity_id: 'input_boolean.gestir', platform: 'input_boolean' };
  return f;
}

/** The free fleet and what a free tile's buttons, warm–cool slider and stepper
 *  act on, all on no device: two lights (one with a white scale), a scene and a
 *  thermostat. */
function actFleet() {
  const f = freeFleet();
  const add = (id, state, attributes) => { f.states[id] = { ...st(state, attributes), entity_id: id }; f.entities[id] = { entity_id: id, platform: 'template' }; };
  add('light.stofa_loft', 'on', { friendly_name: 'Stofa loft', brightness: 128, supported_color_modes: ['color_temp'], color_mode: 'color_temp',
    color_temp_kelvin: 3000, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 });
  add('light.stofa_lampi', 'off', { friendly_name: 'Stofa lampi', supported_color_modes: ['brightness'] });
  add('scene.stofa_kvold', 'unknown', { friendly_name: 'Stofa kvöld' });
  add('light.stofa_rond', 'on', { friendly_name: 'Stofa rönd', brightness: 200, supported_color_modes: ['color_temp'], color_mode: 'color_temp',
    color_temp_kelvin: 3002, min_color_temp_kelvin: 2202, max_color_temp_kelvin: 6535 });
  add('climate.herbergi_ofn', 'heat', { friendly_name: 'Herbergi ofn', temperature: 21, current_temperature: 19.5, hvac_action: 'heating', min_temp: 7, max_temp: 26 });
  return f;
}

/** The panel card's room: invented Stofa lights, scenes, heating and sensors,
 *  an unavailable light, and a sensor no panel shows. No registry: the panel
 *  card reads states only. */
function panelFleet() {
  const states = {};
  const add = (id, state, attributes) => { states[id] = { ...st(state, attributes), entity_id: id }; };
  add('light.stofa_loft', 'on', { friendly_name: 'Stofa loftljós', brightness: 128, supported_color_modes: ['color_temp'], color_mode: 'color_temp',
    color_temp_kelvin: 3000, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 });
  add('light.stofa_lampi', 'off', { friendly_name: 'Stofa lampi', supported_color_modes: ['brightness'] });
  add('light.stofa_veggljos', 'on', { friendly_name: 'Stofa veggljós', supported_color_modes: ['onoff'] });
  add('light.stofa_ovirkt', 'unavailable', { friendly_name: 'Stofa óvirkt' });
  for (let i = 1; i <= 8; i++) add(`light.stofa_ljos_${i}`, i % 2 ? 'on' : 'off', { friendly_name: `Stofa ljós ${i}`, brightness: 200, supported_color_modes: ['brightness'] });
  add('switch.stofa_seria', 'off', { friendly_name: 'Stofa sería' });
  add('scene.stofa_kvold', 'unknown', { friendly_name: 'Stofa kvöld' });
  add('scene.stofa_lestur', 'unknown', { friendly_name: 'Stofa lestur' });
  add('switch.stofa_golfhiti', 'on', { friendly_name: 'Stofa gólfhiti' });
  add('climate.stofa_ofn', 'heat', { friendly_name: 'Stofa ofn', temperature: 21, current_temperature: 19.5, hvac_action: 'heating', min_temp: 5, max_temp: 30, target_temp_step: 0.5 });
  add('sensor.stofa_hiti', '21.36', { unit_of_measurement: '°C', device_class: 'temperature' });
  add('sensor.stofa_raki', '45.2', { unit_of_measurement: '%', device_class: 'humidity' });
  add('sensor.stofa_loft_afl', '12.5', { unit_of_measurement: 'W', device_class: 'power' });
  add('sensor.stofa_golfhiti_afl', '1.2', { unit_of_measurement: 'kW', device_class: 'power' });
  add('sensor.stofa_ovidkomandi', '3', { unit_of_measurement: 'W' });
  return { states, language: 'en' };
}

/** Six rooms of #89 configs, a–f: lights by name and icon, power on some, a
 *  heating switch with three power sensors, a light with six scenes, switches
 *  as lights, names with soft hyphens, a thermostat. Invented Icelandic names. */
function shapeFleet() {
  const states = {};
  const add = (id, state, attributes) => { states[id] = { ...st(state, attributes), entity_id: id }; };
  const dim = (b) => ({ brightness: b, supported_color_modes: ['brightness'] });
  add('sensor.rymi_hiti', '21.36', { unit_of_measurement: '°C', device_class: 'temperature' });
  add('sensor.rymi_raki', '45.2', { unit_of_measurement: '%', device_class: 'humidity' });
  for (let i = 1; i <= 10; i++) add(`sensor.rymi_afl_${i}`, String(5 + i * 7.25), { unit_of_measurement: 'W', device_class: 'power' });
  add('sensor.rymi_afl_kw', '1.2', { unit_of_measurement: 'kW', device_class: 'power' });
  ['Loftljós', 'Lampi', 'Veggljós', 'Borðljós', 'Gluggi', 'Hilla'].forEach((n, i) => add(`light.stofa_${i + 1}`, i % 2 ? 'off' : 'on', { friendly_name: `Stofa ${n}`, ...dim(60 + i * 30) }));
  add('switch.stofa_golfhiti', 'on', { friendly_name: 'Stofa gólfhiti' });
  ['Loft', 'Lampi', 'Spegill'].forEach((n, i) => add(`light.bad_${i + 1}`, i ? 'off' : 'on', { friendly_name: `Bað ${n}`, ...dim(180) }));
  add('light.eldhus_loft', 'on', { friendly_name: 'Eldhús loft', ...dim(200) });
  add('switch.eldhus_bekkur', 'off', { friendly_name: 'Eldhús bekkur' });
  add('switch.eldhus_golfhiti', 'off', { friendly_name: 'Eldhús gólfhiti' });
  add('light.forstofa_loft', 'off', { friendly_name: 'Forstofa loft', ...dim(100) });
  add('switch.forstofa_hiti', 'on', { friendly_name: 'Forstofa hiti' });
  add('light.herbergi_loft', 'on', { friendly_name: 'Herbergi loft', brightness: 150, supported_color_modes: ['color_temp'], color_mode: 'color_temp',
    color_temp_kelvin: 3000, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 });
  ['Morgunn', 'Lestur', 'Kvöldstemning', 'Bíó', 'Næturljós', 'Hreingerning'].forEach((n, i) => add(`scene.herbergi_${i + 1}`, 'unknown', { friendly_name: `Herbergi ${n}` }));
  add('switch.herbergi_hiti', 'off', { friendly_name: 'Herbergi hiti' });
  for (let i = 1; i <= 3; i++) add(`light.hus_${i}`, i === 2 ? 'off' : 'on', { friendly_name: `Hús ljós ${i}`, ...dim(90 + i * 40) });
  for (let i = 1; i <= 4; i++) add(`switch.hus_${i}`, i % 2 ? 'on' : 'off', { friendly_name: `Hús rofi ${i}` });
  add('climate.hus_ofn', 'heat', { friendly_name: 'Hús ofn', temperature: 21, current_temperature: 19.5, hvac_action: 'heating', min_temp: 5, max_temp: 30, target_temp_step: 0.5 });
  return { states, language: 'is' };
}

/** The panel fleet and a kitchen for pages: an RGBW light in an effect, an
 *  RGBWW one, plain lights, four scripts and a fan in thirds. Invented names. */
function pagesFleet() {
  const f = panelFleet();
  const add = (id, state, attributes) => { f.states[id] = { ...st(state, attributes), entity_id: id }; };
  add('light.eldhus_rond', 'on', { friendly_name: 'Eldhús rönd', brightness: 200, supported_color_modes: ['rgbw'], color_mode: 'rgbw',
    rgbw_color: [255, 128, 0, 50], hs_color: [30, 100], effect_list: ['Regnbogi', 'Kertaljós'], effect: 'Regnbogi' });
  add('light.eldhus_bord', 'on', { friendly_name: 'Eldhús borð', brightness: 150, supported_color_modes: ['rgbww'], color_mode: 'rgbww',
    rgbww_color: [0, 0, 255, 100, 50], hs_color: [240, 100] });
  add('light.eldhus_lampi', 'off', { friendly_name: 'Eldhús lampi', supported_color_modes: ['brightness'] });
  add('light.eldhus_loft', 'on', { friendly_name: 'Eldhús loft', brightness: 120, supported_color_modes: ['brightness'] });
  add('light.eldhus_vegg', 'off', { friendly_name: 'Eldhús veggljós', supported_color_modes: ['onoff'] });
  add('light.eldhus_hilla', 'off', { friendly_name: 'Eldhús hilla', supported_color_modes: ['onoff'] });
  for (const [id, n] of [['kaffi', 'Kaffi'], ['timi', 'Vifta tími'], ['bless', 'Bless']]) add(`script.eldhus_${id}`, 'off', { friendly_name: n });
  add('fan.eldhus_vifta', 'on', { friendly_name: 'Eldhús vifta', percentage: 33, percentage_step: 100 / 3 });
  add('fan.eldhus_hetta', 'off', { friendly_name: 'Eldhús hetta', percentage: 0, percentage_step: 100 / 3 });
  return f;
}

const ROOM = 'custom:hdd-room-panel';
const SHAPE_HEAD = (title) => ({ type: ROOM, title, temperature: 'sensor.rymi_hiti', humidity: 'sensor.rymi_raki', language: 'is' });
const SHAPE_ICONS = ['mdi:ceiling-light', 'mdi:lamp', 'mdi:wall-sconce', 'mdi:desk-lamp', 'mdi:window-closed', 'mdi:bookshelf'];
/** #89 configs of six shapes, each at 464 × 404 and 464 × 348. */
const PANEL_SHAPES = {
  a: { ...SHAPE_HEAD('Stofa'),
    lights: ['Loftljós', 'Lampi', 'Veggljós', 'Borðljós', 'Gluggi', 'Hilla'].map((n, i) => ({ entity: `light.stofa_${i + 1}`, name: n, icon: SHAPE_ICONS[i], ...(i < 3 ? { power: `sensor.rymi_afl_${i + 1}` } : {}) })),
    heating: [{ entity: 'switch.stofa_golfhiti', name: 'Gólfhiti', icon: 'mdi:heating-coil', power: ['sensor.rymi_afl_4', 'sensor.rymi_afl_5', 'sensor.rymi_afl_kw'] }] },
  b: { ...SHAPE_HEAD('Baðherbergi'), lights: [1, 2, 3].map(i => ({ entity: `light.bad_${i}`, power: `sensor.rymi_afl_${i}` })) },
  c: { ...SHAPE_HEAD('Eldhús'), lights: ['light.eldhus_loft', 'switch.eldhus_bekkur'], heating: ['switch.eldhus_golfhiti'] },
  d: { ...SHAPE_HEAD('Forstofa'), lights: ['light.forstofa_loft'], heating: ['switch.forstofa_hiti'] },
  e: { ...SHAPE_HEAD('Herbergi'),
    lights: [{ entity: 'light.herbergi_loft', color_temp: true, scenes: [['Morgunn', 'mdi:weather-sunny'], ['Lestur', 'mdi:book-open'], ['Kvöldstemning', 'mdi:weather-night'],
      ['Bíó', 'mdi:movie'], ['Næturljós', 'mdi:lightbulb-night'], ['Hreingerning', 'mdi:broom']].map(([name, icon], i) => ({ entity: `scene.herbergi_${i + 1}`, name, icon })) }],
    heating: ['switch.herbergi_hiti'] },
  f: { ...SHAPE_HEAD('Hús'),
    lights: [
      { entity: 'light.hus_1', name: 'Barna\u00ADherbergis\u00ADljós', power: 'sensor.rymi_afl_1' },
      { entity: 'light.hus_2', name: 'Herbergi + stofa', power: 'sensor.rymi_afl_2' },
      { entity: 'light.hus_3', name: 'Gangur', power: 'sensor.rymi_afl_3' },
      { entity: 'switch.hus_1', name: 'Baðherbergis\u00ADspegill', power: 'sensor.rymi_afl_4' },
      { entity: 'switch.hus_2', name: 'Sería', power: 'sensor.rymi_afl_5' },
      { entity: 'switch.hus_3', name: 'Útiljós', power: 'sensor.rymi_afl_6' },
      { entity: 'switch.hus_4', name: 'Pallur', power: 'sensor.rymi_afl_7' }],
    heating: [{ entity: 'climate.hus_ofn', name: 'Ofn' }] },
};

/** The free fleet, two people and Home Assistant's version: what house info
 *  reads beyond the card's devices. */
function infoFleet() {
  const f = freeFleet();
  for (const [id, name, state] of [['person.anna', 'Anna', 'home'], ['person.bjarni', 'Bjarni', 'not_home']]) {
    f.states[id] = { ...st(state, { friendly_name: name }), entity_id: id };
    f.entities[id] = { entity_id: id, platform: 'person' };
  }
  f.config = { ...f.config, version: '2026.12.3' };
  return f;
}

/** One state push: a relay flips, a light dims, a cover moves, a sensor ticks. */
const PUSH = {
  'switch.eldhus_relay_switch_0': { state: 'off' },
  'switch.herbergi_vifta': { state: 'on' },
  'light.herbergi_dimmer_light_0': { attributes: { brightness: 200 } },
  'cover.stofa_vestur': { attributes: { current_position: 35 } },
  'sensor.stofa_2pm_switch_0_power': { state: '75' },
};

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

async function launch(port) {
  const profile = join(tmpdir(), `hdd-check-designs-${port}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', ...SANDBOX_ARGS,
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const said = stderrTail(chrome);
  let version;
  for (let i = 0; i < 60 && !version; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); }
    catch { await sleep(250); }
  }
  if (!version) { chrome.kill(); throw notStarted(said()); }
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const send = (method, params = {}, sessionId) => {
    const id = ++msgId;
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((res, rej) => pending.set(id, { res, rej }));
  };
  async function page() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    await S('Runtime.enable');
    const evaluate = async (expression) => {
      const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 800));
      return r.result.value;
    };
    return { S, evaluate, close: () => send('Target.closeTarget', { targetId }) };
  }
  const close = () => {
    try { ws.close(); } catch { /* already closed */ }
    chrome.kill();
  };
  return { page, close };
}

function serve(port, extra) {
  const srv = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const b = u.pathname.match(/^\/(reference|branch|original|next)\.js$/);
    if (b && bundles[b[1]]) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(bundles[b[1]]); }
    if (extra[u.pathname]) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(extra[u.pathname]); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#111;font-family:sans-serif}
      #host{width:1180px;padding:10px}</style></head><body><div id="host"></div>
      <script type="module" src="/${u.searchParams.get('b')}.js"></script>${
  u.searchParams.get('also') ? `<script src="/${u.searchParams.get('also')}.js"></script>` : ''}</body></html>`);
  });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r(srv)));
}

/** Seeded Math.random (Lit's template marker is random per load) and a clock that
 *  starts at a fixed instant but still moves, so the 2s coalescing works. */
const INIT = `(() => {
  let a = 0x9e3779b9;
  Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const FIXED = Date.parse('2026-12-20T12:00:00Z'); const t0 = performance.now();
  const RealDate = Date;
  // __clockShift (ms, 0 unless a check sets it first) moves this page's clock.
  const now = () => FIXED + Math.floor(performance.now() - t0) + (globalThis.__clockShift || 0);
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now()])); } static now() { return now(); } }
  globalThis.Date = FakeDate;
  try { localStorage.clear(); } catch {}
})();`;

/** Page side: build the fake hass with its spies, mount, wait for it to settle. */
const MOUNT = (fleetUrl, config) => `(async () => {
  const snap = await (await fetch(${JSON.stringify(fleetUrl)})).json();
  window.__calls = [];
  const spy = {
    // \`window.__refuseService\` set: Home Assistant refuses the call (still recorded).
    callService: (domain, service, data) => { window.__calls.push({ kind: 'service', domain, service, data });
      return window.__refuseService ? Promise.reject(new Error('refused')) : Promise.resolve(); },
    callWS: (msg) => { window.__calls.push({ kind: 'ws', msg }); return msg.type === 'fire_event' ? Promise.resolve({}) : Promise.reject(new Error('fake hass')); },
    callApi: (method, path) => { window.__calls.push({ kind: 'api', method, path }); return Promise.resolve([]); },
    connection: { subscribeMessage: () => Promise.resolve(() => {}), subscribeEvents: () => Promise.resolve(() => {}) },
    localize: (k) => k, themes: { darkMode: true, themes: {} }, selectedTheme: null,
  };
  const hass = { ...snap, ...spy };
  window.__hass = hass;
  window.__push = async (changes) => {
    const states = { ...window.__hass.states };
    for (const [id, c] of Object.entries(changes)) {
      if (!states[id]) continue;
      states[id] = { ...states[id], ...(c.state !== undefined ? { state: c.state } : {}),
        attributes: { ...states[id].attributes, ...(c.attributes ?? {}) } };
    }
    const next = { ...window.__hass, states };
    window.__hass = next; window.__card.hass = next;
    await new Promise(r => setTimeout(r, 2600));   // past the 2s coalescing window
    await window.__card.updateComplete;
  };
  await customElements.whenDefined('ha-device-dashboard');
  const card = document.createElement('ha-device-dashboard');
  window.__card = card;
  card.setConfig(${JSON.stringify(config)});
  card.hass = hass;
  document.getElementById('host').appendChild(card);
  await card.updateComplete;
  await new Promise(r => setTimeout(r, 600));
  await card.updateComplete;
  window.__calls.length = 0;   // what mounting fetched is not what a tap did
  return true;
})()`;

// ── off state ────────────────────────────────────────────────────────────────

const OFF_CONFIGS = {
  'shelly-default': { type: 'custom:ha-device-dashboard' },
  'universal': { type: 'custom:ha-device-dashboard', mode: 'universal' },
  'universal-all-smart': { type: 'custom:ha-device-dashboard', mode: 'universal', universal_scope: 'all', smart_tile_styles: true, show_rooms: false },
  'views+styles': { type: 'custom:ha-device-dashboard', mode: 'universal', tile_style: 'power-monitor',
    views: [{ id: 'a', name: 'A', tile_style: 'sensor-card' }], area_styles: { Stofa: { tile_style: 'light-control' } } },
  // A design key with no (or empty) designs: the reference ignores it, so must this bundle.
  'design-key-no-designs': { type: 'custom:ha-device-dashboard', mode: 'universal', design: 'main' },
  'design-key-empty-designs': { type: 'custom:ha-device-dashboard', mode: 'universal', design: 'main', designs: {} },
};

async function runOff(b, port) {
  const fleets = { fake: '/fake.json', ...(SNAPSHOT ? { snapshot: '/snapshot.json' } : {}) };
  const render = async (bundle, fleet, config) => {
    const p = await b.page();
    await p.S('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    await p.S('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.S('Page.navigate', { url: `http://127.0.0.1:${port}/?b=${bundle}` });
    await sleep(800);
    await p.evaluate(MOUNT(fleet, config));
    const first = await p.evaluate('window.__card.shadowRoot.innerHTML');
    const info = await p.evaluate(`JSON.stringify({ tiles: window.__card.shadowRoot.querySelectorAll('.tile').length,
      dz: window.__card.shadowRoot.querySelectorAll('[class*="dz-"]').length,
      designed: window.__card.shadowRoot.querySelectorAll('.tile--designed').length })`);
    await p.evaluate(`window.__push(${JSON.stringify(PUSH)}).then(() => 1)`);
    const pushed = await p.evaluate('window.__card.shadowRoot.innerHTML');
    await p.close();
    return { first, pushed, info: JSON.parse(info) };
  };
  const diffAt = (a, c) => { let i = 0; while (i < a.length && a[i] === c[i]) i++; return i; };
  let same = 0; let bad = 0;
  for (const [fleet, url] of Object.entries(fleets)) {
    for (const [name, cfg] of Object.entries(OFF_CONFIGS)) {
      const ref = await render('reference', url, cfg);
      const br = await render('branch', url, cfg);
      for (const when of ['first', 'pushed']) {
        const ok = ref[when] === br[when] && !br.info.dz && !br.info.designed;
        ok ? same++ : bad++;
        let where = '';
        if (ref[when] !== br[when]) {
          const i = diffAt(ref[when], br[when]);
          where = ` first diff at ${i}: reference «${ref[when].slice(i - 80, i + 80)}» bundle «${br[when].slice(i - 80, i + 80)}»`;
        }
        console.log(`${ok ? 'SAME' : 'DIFF'} ${fleet}/${name}/${when}: ${ref[when].length} vs ${br[when].length} chars, `
          + `tiles ${ref.info.tiles}/${br.info.tiles}, dz- elements ${br.info.dz}, tile--designed ${br.info.designed}${where}`);
      }
    }
  }
  console.log(bad ? `\nOFF STATE: ${bad} differ, ${same} identical` : `\nOFF STATE OK: ${same} of ${same} identical`);
  return bad;
}

// ── on state ─────────────────────────────────────────────────────────────────

const MAIN = {
  name: 'Main',
  root: { type: 'column', style: { gap: 6 }, children: [
    { type: 'row', style: { justify: 'between' }, children: [
      { type: 'text', source: 'name', style: { size: 'm' } },
      { type: 'badge', role: 'online' },
    ] },
    { type: 'row', style: { gap: 8, align: 'start' }, children: [
      { type: 'each', of: 'channels', style: { gap: 4, padding: 4, background: 'surface' }, children: [
        { type: 'toggle', role: 'state' },
        { type: 'icon', role: 'state' },
        { type: 'badge', role: 'input' },
        { type: 'value', role: 'power', style: { size: 's' } },
        { type: 'bar', role: 'power', max: 100 },
        { type: 'slider', role: 'brightness' },
        { type: 'slider', role: 'cover' },
        { type: 'slider', role: 'climate' },
      ] },
    ] },
  ] },
  states: [
    { when: { role: 'state', is: 'on' }, style: { color: 'accent' } },
    { when: { role: 'power', above: 50 }, style: { color: 'warn' } },
  ],
};
const BROKEN = { root: { type: 'row', children: [{ type: 'toggle', role: 'power' }, { type: 'bogus' }] } };
/** Every input channel as a key. */
const PRESSY = { root: { type: 'column', children: [
  { type: 'text', source: 'name' },
  { type: 'row', style: { gap: 6 }, children: [{ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'input' }] }] },
] } };
/** Binds only power, which an H&T does not have: it must fall back. */
const POWER_ONLY = { root: { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'value', role: 'power' }] } };
const ON_CONFIG = {
  type: 'custom:ha-device-dashboard', show_rooms: false,
  design: 'main', designs: { main: MAIN, broken: BROKEN, pressy: PRESSY, power_only: POWER_ONLY },
  device_styles: {
    spare: { design: 'broken' },
    // none after it: without it the H&T would fall through to the card's design.
    ht: { design: ['power_only', 'none'] },
    i4: { design: 'pressy', input_actions: { 'event.forstofa_i4_input_0': { action: 'toggle', entity: 'switch.uti_relay_switch_0' } } },
  },
};

async function runOn(b, port) {
  let fails = 0;
  const check = (name, cond, detail = '') => {
    console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail && !cond ? ' — ' + detail : ''}`);
    if (!cond) fails++;
  };
  const mount = async (config, fleet = '/fake.json') => {
    const p = await b.page();
    await p.S('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    await p.S('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1400, deviceScaleFactor: 1, mobile: false });
    await p.S('Page.navigate', { url: `http://127.0.0.1:${port}/?b=branch` });
    await sleep(800);
    await p.evaluate(MOUNT(fleet, config));
    await p.evaluate(`(() => {
      window.__tile = (name) => [...window.__card.shadowRoot.querySelectorAll('.tile')].find(t => name === 'ERROR' ? !!t.querySelector('.dz-error') : t.textContent.includes(name));
      window.__moreInfo = [];
      window.__card.addEventListener('hass-more-info', (e) => window.__moreInfo.push(e.detail));
      window.__center = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
      return 1; })()`);
    return p;
  };
  const J = (p, expr) => p.evaluate(`(async () => JSON.stringify(await (${expr})))()`).then((s) => JSON.parse(s));
  /** A brightness slider (`el`, a JS expression; `cap` its caption's text or
   *  null) dragged and let go, the thumb resting 4.6 s mid-drag; then ten
   *  ArrowRight repeats 30 ms apart; then the same drag on the card made inert.
   *  What was called mid-drag, what the thumb and caption showed before and
   *  after the rest, what the release sent, the keys' calls and where the thumb
   *  ended, and the inert card's calls. */
  const brightnessRelease = async (p, el, cap) => {
    const calls = () => J(p, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
    const reset = () => p.evaluate(`(window.__calls.length = 0, 1)`);
    const drag = async (rest) => {
      const r = await J(p, `(() => { const s = ${el}; s.scrollIntoView({ block: 'center' }); const b = s.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
      const y = r.t + r.h / 2;
      const m = (type, x, buttons) => p.S('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
      await m('mousePressed', r.l + r.w * 0.8, 1);
      for (let i = 1; i <= 10; i++) { await sleep(30); await m('mouseMoved', r.l + r.w * (0.8 - 0.3 * i / 10), 1); }
      const mid = (await calls()).length;
      const before = await J(p, `[${el}.value, ${cap}]`);
      if (rest) await sleep(4600);
      const rested = await J(p, `[${el}.value, ${cap}]`);
      await m('mouseReleased', r.l + r.w * 0.5, 0);
      await sleep(300);
      return { mid, before, rested, sent: await calls() };
    };
    await sleep(4300); await reset();
    const d = await drag(true);
    await sleep(4300); await reset();
    await p.evaluate(`(${el}.focus(), 1)`);
    const k0 = Date.now();
    for (let i = 0; i < 10; i++) {
      await p.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, autoRepeat: i > 0 });
      await sleep(30);
    }
    const span = Date.now() - k0;
    await p.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await sleep(400);
    const keys = (await calls()).map(c => c[2].brightness_pct);
    const keyEnd = Number(await J(p, `${el}.value`));
    await sleep(4300);
    await p.evaluate(`(window.__card.inert = true, window.__calls.length = 0, 1)`);
    const inert = await drag(false);
    await p.evaluate(`(window.__card.inert = false, 1)`);
    return { ...d, keys, span, keyEnd, inertCalls: inert.sent.length };
  };
  /** A brightness slider (`el`) by touch: dragged and lifted, then dragged and
   *  cancelled (a `touchCancel`); then, by script, a pointer press whose
   *  release ends on the value the one before ended on (the light moved in
   *  between) and whose `change` comes after the release's own moment has
   *  passed (a browser that fires it a task later). Each one's calls and the
   *  value the thumb was let go at. */
  const brightnessEdges = async (p, el) => {
    const calls = () => J(p, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
    const reset = () => p.evaluate(`(window.__calls.length = 0, 1)`);
    const touch = (type, pts) => p.S('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const tdrag = async (end) => {
      const r = await J(p, `(() => { const s = ${el}; s.scrollIntoView({ block: 'center' }); const b = s.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
      const y = r.t + r.h / 2;
      // The value the thumb is let go at is the last one the input reported:
      // read from the event, since the last one comes a frame after its move.
      await p.evaluate(`(() => { const s = ${el}; window.__lastIn = null; window.__inRec = e => { window.__lastIn = e.target.value; }; s.addEventListener('input', window.__inRec); return 1; })()`);
      await touch('touchStart', [{ x: r.l + r.w * 0.85, y }]);
      for (let i = 1; i <= 10; i++) { await sleep(30); await touch('touchMove', [{ x: r.l + r.w * (0.85 - 0.45 * i / 10), y }]); }
      await sleep(120);   // the last move's input comes a frame later
      const at = Number(await J(p, `(() => { ${el}.removeEventListener('input', window.__inRec); return window.__lastIn; })()`));
      await touch(end, []);
      await sleep(300);
      return { at, sent: await calls() };
    };
    await sleep(4300); await reset();
    const lifted = await tdrag('touchEnd');
    await sleep(4300); await reset();
    const cancelled = await tdrag('touchCancel');
    await sleep(4300);
    // Pressed and let go at 40 (the change before the release), then again,
    // moved and back to 40, its change after the release's moment.
    const press = (id, steps, lateChange) => p.evaluate(`(async () => { const s = ${el};
      s.dispatchEvent(new PointerEvent('pointerdown', { pointerId: ${id}, pointerType: 'mouse', button: 0, isPrimary: true, bubbles: true, composed: true }));
      for (const v of ${JSON.stringify(steps)}) { s.value = String(v); s.dispatchEvent(new Event('input', { bubbles: true, composed: true })); }
      if (!${lateChange}) s.dispatchEvent(new Event('change', { bubbles: true }));
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: ${id}, pointerType: 'mouse', button: 0, isPrimary: true, bubbles: true }));
      await new Promise(r => setTimeout(r, 60));
      if (${lateChange}) s.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 300)); return 1; })()`);
    await press(77, [55, 40], false);
    await reset();
    await press(78, [60, 40], true);
    const late = await calls();
    return { lifted, cancelled, late };
  };
  /** `brightnessEdges`' verdict for `entity`: one call each, with the value let go at. */
  const oneCallEachEdge = (r, entity) => {
    const one = (sent, v) => JSON.stringify(sent) === JSON.stringify([['light', 'turn_on', { entity_id: entity, brightness_pct: v }]]);
    return one(r.lifted.sent, r.lifted.at) && one(r.cancelled.sent, r.cancelled.at) && one(r.late, 40);
  };
  /** `brightnessRelease`'s verdict for `entity`. */
  const oneCallPerRelease = (r, entity) => r.mid === 0 && r.rested[0] === r.before[0] && r.rested[1] === r.before[1]
    && JSON.stringify(r.sent) === JSON.stringify([['light', 'turn_on', { entity_id: entity, brightness_pct: Number(r.before[0]) }]])
    && r.keys.length >= 1 && r.keys.length <= Math.floor(r.span / 200) + 2 && r.keys.at(-1) === r.keyEnd && r.inertCalls === 0;
  // Every designed tile: its innerHTML and each [data-p] element's size, keyed by
  // the device id on its dz-root (an error tile has none: its place among them).
  const baseline = WRITE_BASELINE || !existsSync(BASELINE_FILE) ? {} : JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
  const recorded = {};
  const snapshotTiles = (p) => J(p, `(() => { const out = {};
    [...window.__card.shadowRoot.querySelectorAll('.tile--designed')].forEach((t, i) => {
      const key = t.querySelector('[data-d]')?.dataset.d || 'error#' + i;
      out[key] = { html: t.innerHTML, rects: [...t.querySelectorAll('[data-p]')].map(el => {
        const r = el.getBoundingClientRect(); return [el.dataset.p, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }) };
    }); return out; })()`);
  const againstBaseline = async (p, name) => {
    const now = await snapshotTiles(p);
    recorded[name] = now;
    if (WRITE_BASELINE) return;
    const was = baseline[name];
    if (!was) { check(`baseline: ${name} has a recorded baseline`, false, 'run with --write-baseline'); return; }
    const keys = [...new Set([...Object.keys(was), ...Object.keys(now)])];
    // --no-pixels: the markup, and which parts there are, but not their sizes.
    const cmp = (t) => !t ? t : NO_PIXELS ? { html: t.html, parts: t.rects.map(r => r[0]) } : t;
    const diff = keys.filter(k => JSON.stringify(cmp(was[k])) !== JSON.stringify(cmp(now[k])));
    const first = diff[0];
    let detail = '';
    if (first) {
      const a = was[first]?.html ?? ''; const b = now[first]?.html ?? '';
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      detail = `${diff.length} tile(s) differ: ${diff.join(', ')}; ${first} at ${i}: baseline «${a.slice(Math.max(0, i - 60), i + 60)}» now «${b.slice(Math.max(0, i - 60), i + 60)}»`
        + (a === b ? ` rects ${JSON.stringify(was[first]?.rects)} vs ${JSON.stringify(now[first]?.rects)}` : '');
    }
    check(`baseline: ${name} — ${keys.length} designed tiles draw as recorded (${NO_PIXELS ? 'markup only: part sizes SKIPPED, --no-pixels' : "markup and every part's size"})`, keys.length > 0 && diff.length === 0, detail);
  };
  const click = async (p, xy) => {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await p.S('Input.dispatchMouseEvent', { type, x: xy.x, y: xy.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
      await sleep(40);
    }
    await sleep(150);
  };
  const calls = (p) => J(p, `window.__calls.filter(c => c.kind === 'service' || (c.kind === 'ws' && c.msg.type === 'fire_event'))`);
  const reset = (p) => p.evaluate(`(window.__calls.length = 0, window.__moreInfo.length = 0, window.__card._detailDevice = null, window.__card._confirmOff = null, window.__card.updateComplete.then(() => 1))`);

  const p = await mount(ON_CONFIG);
  await againstBaseline(p, 'on-config');
  const shape = await J(p, `(() => {
    const info = (n) => { const el = window.__tile(n); return el && {
      cls: el.className.replace(/\\s+/g, ' ').trim(),
      designed: el.classList.contains('tile--designed'),
      groups: el.querySelectorAll('.dz-root > .dz-column > .dz-row:nth-child(2) > .dz-column').length,
      toggles: [...el.querySelectorAll('.dz-toggle')].map(t => ({ label: t.getAttribute('aria-label'), disabled: t.hasAttribute('disabled') })),
      sliders: [...el.querySelectorAll('.dz-slider')].map(s => ({ label: s.getAttribute('aria-label'), min: s.min, max: s.max, step: s.step, value: s.value })),
      bars: [...el.querySelectorAll('.dz-bar')].map(r => ({ label: r.getAttribute('aria-label'), now: r.getAttribute('aria-valuenow'), text: r.getAttribute('aria-valuetext') })),
      iconsHidden: el.querySelectorAll('.dz-icon').length > 0 && [...el.querySelectorAll('.dz-icon')].every(i => i.getAttribute('aria-hidden') === 'true'),
      ctl: [...el.querySelectorAll('.dz-ctl')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }),
      error: el.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
      text: el.textContent.replace(/\\s+/g, ' ').trim().slice(0, 160),
    }; };
    return { pm1: info('Eldhús relay'), pm2: info('Stofa 2PM'), dim: info('Herbergi dimmer'), i4: info('Forstofa i4'),
      ht: info('H&T'), cov: info('Stofa gluggatjöld'), una: info('Bílskúr relay'), spare: info('ERROR'),
      ren: info('Herbergi 2PM'), gar: info('Stofa gardínur'), trv: info('Stofa ofn') }; })()`);

  check('1PM draws the design (one group, one toggle)', shape.pm1?.designed && shape.pm1.groups === 1 && shape.pm1.toggles.length === 1, JSON.stringify(shape.pm1));
  check('the shell keeps the standard classes plus tile--designed', /\btile\b/.test(shape.pm1.cls) && /tile--clickable/.test(shape.pm1.cls), shape.pm1.cls);
  check('2PM draws two groups, toggles named after their entities',
    shape.pm2?.designed && shape.pm2.groups === 2 && shape.pm2.toggles.map(t => t.label).join('|') === 'Switch 0|Switch 1', JSON.stringify(shape.pm2?.toggles));
  check('renamed 2PM: channels in registry order (Vifta, then Lampi)',
    shape.ren?.toggles.map(t => t.label).join('|') === 'Vifta|Lampi', JSON.stringify(shape.ren?.toggles));
  check('dual cover with renamed ids: sliders in registry order (Vestur, then Austur)',
    shape.gar?.sliders.map(s => s.label).join('|') === 'Vestur|Austur', JSON.stringify(shape.gar?.sliders));
  check('dimmer: a toggle and a 0–100 brightness slider', shape.dim?.toggles.length === 1
    && shape.dim.sliders.length === 1 && shape.dim.sliders[0].min === '0' && shape.dim.sliders[0].max === '100' && shape.dim.sliders[0].value === '50', JSON.stringify(shape.dim?.sliders));
  check('thermostat: the slider takes min_temp / max_temp / target_temp_step from the entity',
    shape.trv?.designed && shape.trv.sliders[0]?.min === '7' && shape.trv.sliders[0].max === '26' && shape.trv.sliders[0].step === '1' && shape.trv.sliders[0].value === '21', JSON.stringify(shape.trv?.sliders));
  check('i4 draws four pressable input toggles', shape.i4?.designed && shape.i4.toggles.length === 4 && shape.i4.toggles.every(t => !t.disabled), JSON.stringify(shape.i4));
  check('cover draws a cover slider', shape.cov?.designed && shape.cov.sliders.length === 1, JSON.stringify(shape.cov?.sliders));
  check('H&T with a design that binds only power keeps its normal tile', shape.ht && !shape.ht.designed, shape.ht?.cls);
  check('the error tile names the device and the design, with the paths',
    /Úti relay/.test(shape.spare?.error ?? '') && /broken/.test(shape.spare.error) && /root\.children\[0\]\.role/.test(shape.spare.error), shape.spare?.error);
  check('a control bound to an unavailable entity is disabled', shape.una?.toggles[0]?.disabled === true, JSON.stringify(shape.una?.toggles));
  check('bars are named after their entity and report their reading',
    shape.pm1.bars[0]?.label === 'Power' && shape.pm1.bars[0].now === '42.5' && shape.pm1.bars[0].text === '42.5 W', JSON.stringify(shape.pm1.bars));
  check('role icons are hidden from assistive technology', shape.pm1.iconsHidden && shape.pm2.iconsHidden);
  check('every control wrapper is at least 40×40 px',
    [shape.pm1, shape.pm2, shape.dim, shape.i4].every(s => s.ctl.length && s.ctl.every(([w, h]) => w >= 40 && h >= 40)), JSON.stringify(shape.pm2.ctl));
  check('online reads in English by default', /Online/.test(shape.pm1.text), shape.pm1.text);

  // colour reaches the fills
  const colour = await J(p, `(() => {
    const cs = (el) => getComputedStyle(el);
    const hot = window.__tile('Stofa 2PM').querySelectorAll('.dz-bar');          // channel 1: 60 W, above 50
    const cold = window.__tile('Eldhús relay').querySelector('.dz-bar');         // 42.5 W
    const onTog = window.__tile('Eldhús relay').querySelector('.dz-toggle.dz-on');
    return {
      hotFill: cs(hot[0].querySelector('.dz-bar-fill')).backgroundColor, hotColor: cs(hot[0]).color,
      coldFill: cs(cold.querySelector('.dz-bar-fill')).backgroundColor, ch2Fill: cs(hot[1].querySelector('.dz-bar-fill')).backgroundColor,
      onBg: onTog && cs(onTog).backgroundColor, onColor: onTog && cs(onTog).color,
      slider: cs(window.__tile('Herbergi dimmer').querySelector('.dz-slider')).accentColor,
      sliderColor: cs(window.__tile('Herbergi dimmer').querySelector('.dz-slider')).color,
    }; })()`);
  check('a matching state colours the bar fill (warn above 50 W), others keep the accent',
    colour.hotFill === colour.hotColor && colour.hotFill !== colour.coldFill && colour.coldFill === colour.ch2Fill, JSON.stringify(colour));
  check('an on toggle and a slider draw in their own colour', colour.onBg === colour.onColor && colour.slider === colour.sliderColor, JSON.stringify(colour));

  // taps
  await reset(p);
  await click(p, await J(p, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-toggle'))`));
  let c = await calls(p);
  check('tapping the 1PM toggle calls switch.turn_off on its relay',
    c.length === 1 && c[0].domain === 'switch' && c[0].service === 'turn_off' && c[0].data.entity_id === 'switch.eldhus_relay_switch_0', JSON.stringify(c));
  check('the toggle tap does not open the detail sheet', !(await J(p, `window.__card._detailDevice`)));

  await reset(p);
  await click(p, (await J(p, `[...window.__tile('Herbergi 2PM').querySelectorAll('.dz-toggle')].map(window.__center)`))[0]);
  c = await calls(p);
  check('renamed 2PM: the first toggle switches the registry-first relay',
    c.length === 1 && c[0].service === 'turn_on' && c[0].data.entity_id === 'switch.herbergi_vifta', JSON.stringify(c));

  await reset(p);
  await click(p, (await J(p, `[...window.__tile('Stofa 2PM').querySelectorAll('.dz-toggle')].map(window.__center)`))[1]);
  c = await calls(p);
  check('tapping the 2PM second-channel toggle turns switch_1 on',
    c.length === 1 && c[0].service === 'turn_on' && c[0].data.entity_id === 'switch.stofa_2pm_switch_1', JSON.stringify(c));

  await reset(p);
  await click(p, await J(p, `window.__center(window.__tile('Bílskúr relay').querySelector('.dz-toggle'))`));
  check('tapping a disabled toggle makes no call', (await calls(p)).length === 0);

  await reset(p);
  await click(p, await J(p, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-text'))`));
  await p.evaluate(`window.__card.updateComplete.then(() => 1)`);
  const sheet = await J(p, `({ dev: window.__card._detailDevice, sheet: !!window.__card.shadowRoot.querySelector('.ds-sheet') })`);
  check('tapping the design\'s text opens the detail sheet, with no service call', sheet.dev === 'pm1' && sheet.sheet && (await calls(p)).length === 0, JSON.stringify(sheet));

  await reset(p);
  const sliders = await J(p, `(() => {
    const set = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    set(window.__tile('Herbergi dimmer').querySelector('.dz-slider'), 70);
    set(window.__tile('Herbergi dimmer').querySelector('.dz-slider'), 0);
    set(window.__tile('Stofa gluggatjöld').querySelector('.dz-slider'), 75);
    set(window.__tile('Stofa ofn').querySelector('.dz-slider'), 24);
    return window.__calls.filter(c => c.kind === 'service'); })()`);
  check('brightness 70 → light.turn_on brightness_pct 70', sliders[0]?.domain === 'light' && sliders[0].data.brightness_pct === 70, JSON.stringify(sliders[0]));
  check('brightness dragged to 0 sets 1 %, as the normal tile does', sliders[1]?.data.brightness_pct === 1, JSON.stringify(sliders[1]));
  check('cover slider → cover.set_cover_position 75', sliders[2]?.service === 'set_cover_position' && sliders[2].data.position === 75, JSON.stringify(sliders[2]));
  check('climate slider → climate.set_temperature 24', sliders[3]?.service === 'set_temperature' && sliders[3].data.temperature === 24, JSON.stringify(sliders[3]));

  await reset(p);
  const pos = await J(p, `[...window.__tile('Forstofa i4').querySelectorAll('.dz-toggle')].map(window.__center)`);
  const i4lbl = await J(p, `[...window.__tile('Forstofa i4').querySelectorAll('.dz-toggle')].map(t => t.getAttribute('aria-label'))`);
  check('i4 input toggles are named Input 0…3', i4lbl.join('|') === 'Input 0|Input 1|Input 2|Input 3', JSON.stringify(i4lbl));
  await click(p, pos[0]);
  c = await calls(p);
  check('a bound input toggle runs its input action (homeassistant.toggle)',
    c.length === 1 && c[0].domain === 'homeassistant' && c[0].service === 'toggle' && c[0].data.entity_id[0] === 'switch.uti_relay_switch_0', JSON.stringify(c));
  await reset(p);
  await click(p, pos[1]);
  const mi = await J(p, `window.__moreInfo`);
  check('an unbound input toggle opens its more-info, no call', (await calls(p)).length === 0 && mi[0]?.entityId === 'event.forstofa_i4_input_1', JSON.stringify(mi));

  await reset(p);
  const direct = await J(p, `(async () => { const a = window.__card._designActions;
    a.toggle('cover.stofa_gluggatjold_cover_0'); a.toggle('climate.stofa_ofn'); a.toggle('sensor.uti_relay_switch_0_power');
    a.toggle('switch.bilskur_relay_switch_0'); a.press('event.nobody');
    await new Promise(r => setTimeout(r, 50)); return window.__calls.filter(c => c.kind === 'service'); })()`);
  check('the toggle action refuses cover, climate, sensor and unavailable entities', direct.length === 0, JSON.stringify(direct));
  await p.close();

  // confirm_off, design: none, a missing id
  const p2 = await mount({ ...ON_CONFIG, device_styles: { ...ON_CONFIG.device_styles, pm1: { confirm_off: true }, pm2: { design: 'none' }, cov: { design: 'nope' } } });
  await click(p2, await J(p2, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-toggle'))`));
  await p2.evaluate(`window.__card.updateComplete.then(() => 1)`);
  const cf = await J(p2, `({ calls: window.__calls.filter(c => c.kind === 'service'), dialog: !!window.__card.shadowRoot.querySelector('.cf-box') })`);
  check('confirm_off: a design toggle switching off asks first and makes no call', cf.dialog && cf.calls.length === 0, JSON.stringify(cf));
  const lay = await J(p2, `({ pm2: window.__tile('Stofa 2PM').classList.contains('tile--designed'), cov: window.__tile('Stofa gluggatjöld').classList.contains('tile--designed'), pm1: window.__tile('Eldhús relay').classList.contains('tile--designed') })`);
  check('design: none on a device undoes the card-level design; a missing id is skipped for the card\'s; others keep it',
    lay.pm2 === false && lay.cov === true && lay.pm1 === true, JSON.stringify(lay));
  await p2.close();

  // design paths and rectangles, for the designer's hit-testing
  const p6 = await mount({ ...ON_CONFIG, device_styles: { ...ON_CONFIG.device_styles, pm1: { confirm_off: true } } });
  const rects = await J(p6, `(() => {
    const all = window.__card.designRects();
    const els = window.__card.shadowRoot.querySelectorAll('[data-p]');
    const pm2 = all.filter(r => r.deviceId === 'pm2');
    const tog = [...window.__tile('Stofa 2PM').querySelectorAll('.dz-toggle')].map(t => t.dataset.p);
    return { n: all.length, els: els.length, // ha-icon is not defined on the test page, so an icon draws at 0×0 here
      sized: all.filter(r => r.rect.width > 0 && r.rect.height > 0).length, icons: window.__card.shadowRoot.querySelectorAll('ha-icon[data-p]').length,
      noDev: all.filter(r => !r.deviceId).length, pm2: pm2.length, roots: pm2.filter(r => r.path === 'root').length,
      tog, outside: window.__card.shadowRoot.querySelectorAll('.tile:not(.tile--designed) [data-p]').length,
      htNormal: !window.__tile('H&T').querySelector('[data-p], [data-d]') }; })()`);
  check('designRects lists every [data-p] element, each sized and tied to a device',
    rects.n > 0 && rects.n === rects.els && rects.sized === rects.n - rects.icons && rects.noDev === 0, JSON.stringify(rects));
  check('a 2PM\'s two toggles both carry the toggle\'s source path; the root column is root',
    rects.tog.length === 2 && rects.tog.every(t => t === 'root.children.1.children.0.children.0') && rects.roots === 1, JSON.stringify(rects));
  check('a normal tile carries no data-p / data-d', rects.outside === 0 && rects.htNormal, JSON.stringify(rects));

  // inert: the designer's preview can never actuate anything
  await p6.evaluate(`(() => { window.__goto = []; window.__notes = [];
    window.addEventListener('hdd-editor-goto', (e) => window.__goto.push(e.detail));
    window.__card.addEventListener('hass-notification', (e) => window.__notes.push(e.detail));
    window.__card.inert = true; return window.__card.updateComplete.then(() => 1); })()`);
  await reset(p6);
  const inertOpened = (p) => J(p, `(async () => { await window.__card.updateComplete;
    return { goto: window.__goto.length, mi: window.__moreInfo.length, notes: window.__notes.length,
      dev: window.__card._detailDevice, sheet: !!window.__card.shadowRoot.querySelector('.ds-sheet'),
      confirm: !!window.__card.shadowRoot.querySelector('.cf-box') }; })()`);
  const nothingOpened = (o) => !o.goto && !o.mi && !o.notes && !o.dev && !o.sheet && !o.confirm;
  // real input through the browser: the platform's inert drops it before the card sees it
  await click(p6, await J(p6, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-toggle'))`));
  await click(p6, (await J(p6, `[...window.__tile('Stofa 2PM').querySelectorAll('.dz-toggle')].map(window.__center)`))[1]);
  await click(p6, await J(p6, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-text'))`));
  await click(p6, (await J(p6, `[...window.__tile('Forstofa i4').querySelectorAll('.dz-toggle')].map(window.__center)`))[1]);
  let o = await inertOpened(p6);
  check('inert: real clicks on toggles, an input key and the tile make no call and open nothing',
    (await calls(p6)).length === 0 && nothingOpened(o), JSON.stringify({ c: await calls(p6), o }));
  // scripted events reach the handlers anyway: the card's own guards must hold
  await p6.evaluate(`(async () => {
    const set = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    for (const n of ['Eldhús relay', 'Stofa 2PM', 'Herbergi 2PM', 'Forstofa i4', 'Herbergi dimmer']) window.__tile(n).querySelectorAll('.dz-toggle').forEach(t => t.click());
    set(window.__tile('Herbergi dimmer').querySelector('.dz-slider'), 70);
    set(window.__tile('Stofa gluggatjöld').querySelector('.dz-slider'), 75);
    set(window.__tile('Stofa ofn').querySelector('.dz-slider'), 24);
    const tile = window.__tile('Eldhús relay'); const text = tile.querySelector('.dz-text');
    const pe = (type) => new PointerEvent(type, { bubbles: true, composed: true, clientX: 10, clientY: 10, pointerType: 'mouse', button: 0, buttons: 1 });
    text.dispatchEvent(pe('pointerdown')); text.dispatchEvent(pe('pointerup'));
    tile.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const a = window.__card._designActions;
    a.toggle('switch.stofa_2pm_switch_1'); a.press('event.forstofa_i4_input_0'); a.press('event.forstofa_i4_input_1');
    a.setValue('brightness', 'light.herbergi_dimmer_light_0', 40);
    await new Promise(r => setTimeout(r, 600)); return 1; })()`);
  o = await inertOpened(p6);
  check('inert: scripted toggle clicks, slider drags, a tile tap, Enter and direct actions make no call and open nothing',
    (await calls(p6)).length === 0 && nothingOpened(o), JSON.stringify({ c: await calls(p6), o }));
  // in the edit-dialog preview a tile tap would jump the editor: inert does not dispatch it
  await p6.evaluate(`(async () => { window.__card.preview = true; await window.__card.updateComplete;
    const text = window.__tile('Stofa 2PM').querySelector('.dz-text');
    const pe = (type) => new PointerEvent(type, { bubbles: true, composed: true, clientX: 10, clientY: 10, pointerType: 'mouse', button: 0, buttons: 1 });
    text.dispatchEvent(pe('pointerdown')); text.dispatchEvent(pe('pointerup'));
    window.__card._detailDevice = 'pm2'; await window.__card.updateComplete; return 1; })()`);
  o = await inertOpened(p6);
  check('inert: in the edit preview a tile tap dispatches no hdd-editor-goto, and a set _detailDevice draws no sheet',
    !o.goto && !o.sheet && (await calls(p6)).length === 0, JSON.stringify(o));
  const flags = await J(p6, `({ attr: window.__card.hasAttribute('inert'), prop: window.__card.inert })`);
  check('inert is the element\'s own inert property (it reflects to the attribute)', flags.attr && flags.prop, JSON.stringify(flags));
  // Live controls: inert off, and the same tap acts again
  await p6.evaluate(`(async () => { window.__card.preview = false; window.__card.inert = false; window.__card._detailDevice = null; await window.__card.updateComplete; return 1; })()`);
  await reset(p6);
  await click(p6, (await J(p6, `[...window.__tile('Stofa 2PM').querySelectorAll('.dz-toggle')].map(window.__center)`))[1]);
  c = await calls(p6);
  check('inert set back to false: the 2PM second toggle calls switch.turn_on again',
    c.length === 1 && c[0].service === 'turn_on' && c[0].data.entity_id === 'switch.stofa_2pm_switch_1', JSON.stringify(c));
  await p6.close();

  // lists: each tile draws the first design in line that fits it
  const marked = (mark, design) => ({ ...design, root: { type: 'column', children: [{ type: 'text', text: mark }, { type: 'text', source: 'name' }, design.root] } });
  const LIGHT_SLIDER = marked('MARK-LIGHT', { applies_to: ['dimmer', 'rgb'], root: { type: 'row', children: [
    { type: 'text', source: 'name' }, { type: 'slider', role: 'brightness', orientation: 'vertical' }] } });
  const POWER_ROWS = marked('MARK-POWER', { applies_to: ['relay', 'plug'], root: { type: 'each', of: 'channels', children: [
    { type: 'row', children: [{ type: 'toggle', role: 'state' }, { type: 'value', role: 'power' }] }] } });
  const ROOM_LIGHT = marked('MARK-ROOM', { applies_to: ['dimmer'], root: { type: 'row', children: [{ type: 'toggle', role: 'state' }] } });
  const LISTS = { type: 'custom:ha-device-dashboard', show_rooms: false,
    design: ['light_slider', 'power_rows'],
    designs: { light_slider: LIGHT_SLIDER, power_rows: POWER_ROWS, room_light: ROOM_LIGHT },
    area_styles: { Herbergi: { design: 'room_light' } } };
  const marks = (p) => J(p, `(() => { const m = (n) => { const el = window.__tile(n); if (!el) return 'missing';
    if (el.querySelector('.dz-error')) return 'error';
    return el.classList.contains('tile--designed') ? (el.textContent.match(/MARK-(ROOM|POWER|LIGHT|ANY)/) ?? ['designed'])[0] : 'normal'; };
    return { dim: m('Herbergi dimmer'), ren: m('Herbergi 2PM'), pm1: m('Eldhús relay'), ht: m('H&T'), trv: m('Stofa ofn') }; })()`);
  const p4 = await mount(LISTS);
  await againstBaseline(p4, 'lists');
  const l4 = await marks(p4);
  check('lists: the dimmer in the room draws the room\'s lights-only design', l4.dim === 'MARK-ROOM', JSON.stringify(l4));
  check('lists: the 2PM in that room skips the room design and the card\'s light design for power_rows', l4.ren === 'MARK-POWER', JSON.stringify(l4));
  check('lists: a relay elsewhere draws power_rows', l4.pm1 === 'MARK-POWER', JSON.stringify(l4));
  check('lists: a sensor and a thermostat, which no design in line fits, draw their normal tiles', l4.ht === 'normal' && l4.trv === 'normal', JSON.stringify(l4));
  await p4.close();

  // an invalid design is drawn as its error tile only where it might apply
  const BROKEN_DIM = { applies_to: ['dimmer'], root: { type: 'row', children: [{ type: 'bogus' }] } };
  const p5 = await mount({ ...LISTS, area_styles: undefined, design: ['broken_dim', 'power_rows', 'none', 'any'],
    designs: { ...LISTS.designs, broken_dim: BROKEN_DIM, any: marked('MARK-ANY', { root: { type: 'text', text: 'any' } }) }, views: [{ id: 'v', name: 'V', design: 'nope' }] });
  await againstBaseline(p5, 'lists-invalid');
  const l5 = await marks(p5);
  check('lists: an invalid dimmer design draws the error tile on the dimmer', l5.dim === 'error', JSON.stringify(l5));
  check('lists: and is skipped on a relay, which takes the next design', l5.ren === 'MARK-POWER' && l5.pm1 === 'MARK-POWER', JSON.stringify(l5));
  check('lists: nothing after none is tried — a design for any type stays out, and a missing view id is skipped', l5.trv === 'normal' && l5.ht === 'normal', JSON.stringify(l5));
  await p5.close();

  // the look: custom colours, weight, an icon on a value, a Label in a grid
  const LOOK = { name: 'Útlit', root: { type: 'column', style: { gap: 6 }, children: [
    { type: 'text', source: 'name', style: { color: '#38d9c0', weight: 'bold' } },
    { type: 'row', style: { gap: 8 }, children: [
      { type: 'toggle', role: 'state', style: { color: '#E0A030' } },
      { type: 'bar', role: 'power', max: 100, style: { color: '#e0a030' } },
    ] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'value', role: 'power', icon: true }, { type: 'value', role: 'power' }] },
    { type: 'grid', columns: 2, style: { gap: 8 }, children: [{ type: 'badge', text: 'Merki' }, { type: 'text', text: 'Annað' }] },
  ] } };
  /** A toggle drawn in a fully transparent colour: the focus ring and the offline dimming are the card's. */
  const CLEAR = { root: { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state', style: { color: '#00000000' } }] } };
  const p7 = await mount({ type: 'custom:ha-device-dashboard', show_rooms: false, design: 'look', designs: { look: LOOK, clear: CLEAR },
    device_styles: { pm1: { design: 'clear' }, una: { design: 'clear' } } });
  const look = await J(p7, `(() => {
    const cs = (el) => getComputedStyle(el);
    const t = window.__tile('Stofa 2PM');
    const name = t.querySelector('.dz-text');
    const tog = t.querySelector('.dz-toggle');
    const bar = t.querySelector('.dz-bar');
    const [withIcon, plain] = t.querySelectorAll('.dz-value');
    const grid = t.querySelector('.dz-grid');
    const badge = grid.querySelector('.dz-badge');
    const gap = parseFloat(cs(grid).columnGap) || 0;
    const icon = withIcon.firstElementChild;
    return {
      nameColor: cs(name).color, nameWeight: cs(name).fontWeight,
      togOn: tog.classList.contains('dz-on'), togBg: cs(tog).backgroundColor, togStyle: tog.getAttribute('style'),
      barFill: cs(bar.querySelector('.dz-bar-fill')).backgroundColor,
      iconTag: icon?.tagName, iconCls: icon?.className, iconHidden: icon?.getAttribute('aria-hidden'), iconName: icon?.icon,
      iconFirst: withIcon.innerHTML.indexOf('<ha-icon') >= 0 && withIcon.innerHTML.indexOf('<ha-icon') < withIcon.innerHTML.indexOf(plain.textContent.trim()),
      withText: withIcon.textContent.trim(), plainText: plain.textContent.trim(), plainHasIcon: !!plain.querySelector('ha-icon'),
      badgeW: badge.getBoundingClientRect().width, cellW: (grid.getBoundingClientRect().width - gap) / 2,
    }; })()`);
  check('look: a text with color #38d9c0 computes that colour', look.nameColor === 'rgb(56, 217, 192)', JSON.stringify(look));
  check('look: weight bold computes 700', look.nameWeight === '700', JSON.stringify(look));
  check('look: an on toggle with a custom colour fills in it, written lower-cased', look.togOn && look.togBg === 'rgb(224, 160, 48)'
    && /color: ?#e0a030/.test(look.togStyle ?? ''), JSON.stringify(look));
  check('look: a bar with a custom colour fills in it', look.barFill === 'rgb(224, 160, 48)', JSON.stringify(look));
  check('look: a value with icon draws the role\'s icon first, hidden from assistive technology',
    look.iconTag === 'HA-ICON' && /dz-value-icon/.test(look.iconCls) && look.iconHidden === 'true' && look.iconName === 'mdi:flash' && look.iconFirst, JSON.stringify(look));
  check('look: …its accessible text is the number alone, the same as the value without one',
    look.withText === look.plainText && /W$/.test(look.plainText) && !look.plainHasIcon, JSON.stringify(look));
  check('look: a Label in a 2-column grid is narrower than its cell', look.badgeW > 0 && look.badgeW < look.cellW - 4, JSON.stringify(look));
  const clear = await J(p7, `(async () => {
    const tog = window.__tile('Eldhús relay').querySelector('.dz-toggle');
    tog.focus(); await new Promise(r => setTimeout(r, 50));
    const cs = getComputedStyle(tog);
    // Bílskúr's relay is unavailable but its power sensor still reads: take that too, so the device is offline.
    await window.__push({ 'sensor.bilskur_relay_switch_0_power': { state: 'unavailable' } });
    const una = window.__tile('Bílskúr relay');
    return { focused: window.__card.shadowRoot.activeElement === tog, visible: tog.matches(':focus-visible'), bg: cs.backgroundColor,
      outline: cs.outlineStyle, outlineW: cs.outlineWidth, outlineColor: cs.outlineColor,
      unaDesigned: una.classList.contains('tile--designed'), unaOffline: una.classList.contains('offline'), unaOpacity: getComputedStyle(una).opacity }; })()`);
  check('look: a toggle in #00000000 (transparent), focused, still shows the card\'s focus ring', clear.focused && clear.visible && clear.bg === 'rgba(0, 0, 0, 0)'
    && clear.outline === 'solid' && clear.outlineW === '2px' && !/rgba\(0, 0, 0, 0\)/.test(clear.outlineColor), JSON.stringify(clear));
  check('look: the same design on an offline device is still dimmed', clear.unaDesigned && clear.unaOffline && Number(clear.unaOpacity) < 1, JSON.stringify(clear));
  await p7.close();

  // the look: toggle shapes and slider thickness
  const SHAPES = { name: 'Lögun', root: { type: 'column', style: { gap: 6 }, children: [
    { type: 'text', source: 'name' },
    { type: 'row', style: { gap: 8 }, children: [
      { type: 'toggle', role: 'state', shape: 'button' }, { type: 'toggle', role: 'state', shape: 'pill' },
      { type: 'toggle', role: 'state', shape: 'button', style: { size: 'xl' } }, { type: 'toggle', role: 'state', shape: 'pill', style: { size: 'xl' } },
      { type: 'toggle', role: 'input', shape: 'button' }, { type: 'toggle', role: 'input', shape: 'pill' },
    ] },
    { type: 'row', style: { gap: 8 }, children: [
      { type: 'slider', role: 'brightness', thickness: 's', style: { grow: 1 } },
      { type: 'slider', role: 'brightness', thickness: 'm', style: { grow: 1 } },
      { type: 'slider', role: 'brightness', thickness: 'l', style: { grow: 1 } },
      { type: 'slider', role: 'brightness', thickness: 'l', orientation: 'vertical' },
      { type: 'slider', role: 'brightness', orientation: 'vertical' },
    ] },
  ] } };
  const SHAPE_CONFIG = { type: 'custom:ha-device-dashboard', show_rooms: false, design: 'shapes', designs: { shapes: SHAPES },
    device_styles: { i4: { input_actions: { 'event.forstofa_i4_input_0': { action: 'toggle', entity: 'switch.uti_relay_switch_0' } } } } };
  const p8 = await mount(SHAPE_CONFIG);
  await p8.evaluate(`(window.__at = (tile, sel, i = 0) => { const el = window.__tile(tile).querySelectorAll(sel)[i];
    el.scrollIntoView({ block: 'center' }); return window.__center(el); }, 1)`);
  const shapes = await J(p8, `(() => {
    const look = (tile, sel) => { const el = window.__tile(tile)?.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      return { bg: cs.backgroundColor, checked: el.getAttribute('aria-checked'), role: el.getAttribute('role'), label: el.getAttribute('aria-label'),
        on: el.classList.contains('dz-on'), disabled: el.disabled, una: el.classList.contains('dz-unavailable'), text: el.textContent.trim(),
        w: r.width, h: r.height, before: getComputedStyle(el, '::before').content, after: getComputedStyle(el, '::after').display }; };
    const ctl = [...window.__card.shadowRoot.querySelectorAll('.tile--designed .dz-ctl')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    const out = { ctl };
    for (const s of ['button', 'pill']) {
      out[s] = { on: look('Eldhús relay', '.dz-t-' + s), off: look('Úti relay', '.dz-t-' + s), una: look('Bílskúr relay', '.dz-t-' + s),
        xl: (() => { const el = window.__tile('Úti relay').querySelectorAll('.dz-t-' + s)[1]; const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
        input: [...window.__tile('Forstofa i4').querySelectorAll('.dz-t-' + s)].map(t => ({ on: t.classList.contains('dz-on'), checked: t.getAttribute('aria-checked') })) };
    }
    return out; })()`);
  for (const s of ['button', 'pill']) {
    const v = shapes[s];
    check(`shape ${s}: on and off look different (computed background)`, v.on && v.off && v.on.on && !v.off.on && v.on.bg !== v.off.bg, JSON.stringify(v));
    check(`shape ${s}: role switch, aria-checked follows, named after the entity`, v.on.role === 'switch' && v.on.checked === 'true' && v.off.checked === 'false'
      && v.on.label === 'Eldhús relay' && v.off.label === 'Úti relay', JSON.stringify(v));
    check(`shape ${s}: an unavailable one is disabled and dimmed`, v.una?.disabled === true && v.una.una, JSON.stringify(v.una));
    check(`shape ${s}: size xl scales it`, v.xl.w > v.off.w * 1.4 && v.xl.h > v.off.h * 1.4, JSON.stringify([v.off, v.xl]));
    check(`shape ${s}: an input one is momentary, never on`, v.input.length === 1 && v.input.every(t => !t.on && t.checked === 'false'), JSON.stringify(v.input));
  }
  check('shape button: round, 2.2em, with its power glyph drawn in CSS', Math.abs(shapes.button.off.w - shapes.button.off.h) < 1 && shapes.button.off.before !== 'none'
    && shapes.button.off.text === '', JSON.stringify(shapes.button.off));
  check('shape button: outlined (transparent) when off', shapes.button.off.bg === 'rgba(0, 0, 0, 0)', shapes.button.off.bg);
  check('shape pill: at least 3.2em wide, no knob, the English word', shapes.pill.off.w >= shapes.pill.off.h * 1.5 && shapes.pill.off.after === 'none'
    && shapes.pill.on.text === 'On' && shapes.pill.off.text === 'Off', JSON.stringify(shapes.pill));
  check('shapes and thickness: every control wrapper is at least 40×40 px', shapes.ctl.length > 0 && shapes.ctl.every(([w, h]) => w >= 40 && h >= 40), JSON.stringify(shapes.ctl));
  const key = async (p, k) => {
    const d = k === 'Enter' ? { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' } : { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' };
    await p.S('Input.dispatchKeyEvent', { type: 'keyDown', ...d });
    await p.S('Input.dispatchKeyEvent', { type: 'keyUp', ...d });
    await sleep(150);
  };
  for (const s of ['button', 'pill']) {
    await reset(p8);
    await click(p8, await J(p8, `window.__at('Úti relay', '.dz-t-${s}')`));
    c = await calls(p8);
    check(`shape ${s}: a click sends exactly one toggle call`, c.length === 1 && c[0].service === 'turn_on' && c[0].data.entity_id === 'switch.uti_relay_switch_0'
      && !(await J(p8, `window.__card._detailDevice`)), JSON.stringify(c));
    for (const k of ['Space', 'Enter']) {
      await reset(p8);
      await p8.evaluate(`(window.__tile('Úti relay').querySelector('.dz-t-${s}').focus(), 1)`);
      await key(p8, k);
      c = await calls(p8);
      check(`shape ${s}: ${k} on it sends one toggle call`, c.length === 1 && c[0].data.entity_id === 'switch.uti_relay_switch_0', JSON.stringify(c));
    }
    await reset(p8);
    await click(p8, await J(p8, `window.__at('Bílskúr relay', '.dz-t-${s}')`));
    check(`shape ${s}: the unavailable one sends nothing`, (await calls(p8)).length === 0);
    await reset(p8);
    await click(p8, await J(p8, `window.__at('Forstofa i4', '.dz-t-${s}')`));
    c = await calls(p8);
    check(`shape ${s}: a momentary input one presses its input`, c.length === 1 && c[0].service === 'toggle' && c[0].data.entity_id[0] === 'switch.uti_relay_switch_0', JSON.stringify(c));
  }
  await p8.evaluate(`window.__push({ 'switch.uti_relay_switch_0': { state: 'on' } }).then(() => 1)`);
  const flipped = await J(p8, `['.dz-t-button', '.dz-t-pill'].map(s => { const el = window.__tile('Úti relay').querySelector(s); return [el.classList.contains('dz-on'), el.getAttribute('aria-checked'), el.textContent.trim()]; })`);
  check('shapes: after the relay turns on, both show on and aria-checked follows', JSON.stringify(flipped) === JSON.stringify([[true, 'true', ''], [true, 'true', 'On']]), JSON.stringify(flipped));

  // thickness: the track's own height, read from the slider's user-agent shadow tree
  await p8.evaluate(`([...window.__tile('Herbergi dimmer').querySelectorAll('.dz-slider')].forEach((s, i) => s.setAttribute('data-thk', String(i))), 1)`);
  const { root } = await p8.S('DOM.getDocument', { depth: -1, pierce: true });
  const tracks = {};
  const walk = (n, owner) => {
    const attrs = n.attributes ?? [];
    const at = (name) => { const i = attrs.indexOf(name); return i >= 0 && i % 2 === 0 ? attrs[i + 1] : undefined; };
    const own = at('data-thk') ?? owner;
    if (owner !== undefined && at('pseudo') === '-webkit-slider-runnable-track') tracks[owner] = n.nodeId;
    for (const k of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) walk(k, own);
  };
  walk(root, undefined);
  const trackSize = {};
  for (const [i, nodeId] of Object.entries(tracks)) {
    const { model } = await p8.S('DOM.getBoxModel', { nodeId });
    trackSize[i] = [model.width, model.height];
  }
  const sl = await J(p8, `[...window.__tile('Herbergi dimmer').querySelectorAll('.dz-slider')].map(s => { const r = s.getBoundingClientRect();
    return { cls: s.className, w: r.width, h: r.height, font: parseFloat(getComputedStyle(s).fontSize), fill: s.style.getPropertyValue('--dz-f') }; })`);
  check('thickness: s / m / l tracks are 4 / 8 / 14 px tall (±1)', [4, 8, 14].every((h, i) => trackSize[i] && Math.abs(trackSize[i][1] - h) <= 1 && trackSize[i][0] > 20),
    JSON.stringify(trackSize));
  check('thickness: a vertical l track is 14 px wide (±1) and runs the slider\'s height', trackSize[3] && Math.abs(trackSize[3][0] - 14) <= 1 && trackSize[3][1] > 50, JSON.stringify(trackSize));
  check('thickness: a vertical one keeps its 7em height, like the one without', Math.abs(sl[3].h - 7 * sl[3].font) <= 1 && Math.abs(sl[3].h - sl[4].h) <= 1, JSON.stringify(sl));
  check('thickness: the fill starts at the reading (brightness 50 %)', sl.slice(0, 4).every(s => s.fill === '50%') && sl[4].fill === '', JSON.stringify(sl));
  for (let i = 0; i < 4; i++) {
    await reset(p8);
    const r = await J(p8, `(() => { const el = window.__tile('Herbergi dimmer').querySelectorAll('.dz-slider')[${i}]; el.scrollIntoView({ block: 'center' });
      const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const vert = i === 3;
    const from = vert ? { x: r.x + r.w / 2, y: r.y + r.h * 0.7 } : { x: r.x + r.w * 0.3, y: r.y + r.h / 2 };
    const to = vert ? { x: from.x, y: r.y + r.h * 0.15 } : { x: r.x + r.w * 0.85, y: from.y };
    await p8.S('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', buttons: 1, clickCount: 1 });
    for (let s = 1; s <= 5; s++) {
      await p8.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * s / 5, y: from.y + (to.y - from.y) * s / 5, button: 'left', buttons: 1 });
      await sleep(20);
    }
    const mid = await J(p8, `window.__tile('Herbergi dimmer').querySelectorAll('.dz-slider')[${i}].style.getPropertyValue('--dz-f')`);
    await p8.S('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(200);
    c = await calls(p8);
    check(`thickness ${['s', 'm', 'l', 'l vertical'][i]}: a drag sends one brightness call, and the fill follows it`, c.length === 1 && c[0].domain === 'light'
      && c[0].data.entity_id === 'light.herbergi_dimmer_light_0' && c[0].data.brightness_pct > 60 && parseFloat(mid) > 60, JSON.stringify({ c, mid }));
  }
  await p8.close();
  const p9 = await mount(SHAPE_CONFIG, '/fake-is.json');
  const isPill = await J(p9, `[window.__tile('Eldhús relay').querySelector('.dz-t-pill').textContent.trim(), window.__tile('Úti relay').querySelector('.dz-t-pill').textContent.trim()]`);
  check('shape pill: in Icelandic it reads Kveikt / Slökkt', isPill[0] === 'Kveikt' && isPill[1] === 'Slökkt', JSON.stringify(isPill));
  await p9.close();

  // the tile block: the tile's own look, measured on the tile
  const TILED = { name: 'Flís', root: { type: 'column', children: [{ type: 'text', source: 'name' },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'toggle', role: 'state' }, { type: 'bar', role: 'power', max: 100 }] }] },
  tile: { background: '#203040', accent: '#E0A030', radius: 20, padding: 18, min_height: 150 } };
  const pT = await mount({ type: 'custom:ha-device-dashboard', show_rooms: false, design: 'tiled', designs: { tiled: TILED },
    device_styles: { pm1: { color: '#ff0000' } } });
  const tl = await J(pT, `(() => {
    const cs = (el, ps) => getComputedStyle(el, ps);
    const m = (n) => { const t = window.__tile(n); const s = t.getAttribute('style') ?? ''; return { designed: t.classList.contains('tile--designed'),
      bg: cs(t, '::after').backgroundColor, radius: cs(t).borderTopLeftRadius, pad: cs(t).paddingTop, h: t.getBoundingClientRect().height,
      border: cs(t).borderTopColor, glow: cs(t).getPropertyValue('--sc-accent-glow').trim(), style: s,
      tog: t.querySelector('.dz-toggle.dz-on') && cs(t.querySelector('.dz-toggle.dz-on')).backgroundColor,
      fill: t.querySelector('.dz-bar-fill') && cs(t.querySelector('.dz-bar-fill')).backgroundColor }; };
    return { pm1: m('Eldhús relay'), pm2: m('Stofa 2PM'), ht: m('H&T') }; })()`);
  check('tile: background, radius, padding and min-height are measured on the tile',
    tl.pm2.designed && tl.pm2.bg === 'rgb(32, 48, 64)' && tl.pm2.radius === '20px' && tl.pm2.pad === '18px' && tl.pm2.h >= 150, JSON.stringify(tl.pm2));
  check('tile: the accent reaches an on toggle and a bar inside, and a 6-digit accent sets the glow',
    tl.pm2.tog === 'rgb(224, 160, 48)' && tl.pm2.fill === 'rgb(224, 160, 48)' && tl.pm2.glow === '#e0a03059', JSON.stringify(tl.pm2));
  check('tile: a device_styles color still draws the border over the design\'s look',
    tl.pm1.designed && tl.pm1.border === 'rgb(255, 0, 0)' && tl.pm1.bg === 'rgb(32, 48, 64)', JSON.stringify(tl.pm1));
  check('tile: a tile whose design falls back has none of it',
    !tl.ht.designed && !/--sc-tile-bg|--sc-accent|--tile-radius|padding|min-height/.test(tl.ht.style) && tl.ht.bg !== 'rgb(32, 48, 64)'
    && tl.ht.radius !== '20px' && tl.ht.pad !== '18px', JSON.stringify(tl.ht));
  await pT.close();

  // the tile block: span, in a room grid
  const NAMED = { root: { type: 'column', children: [{ type: 'text', source: 'name' }, { type: 'badge', role: 'online' }] } };
  const spanCfg = (pm2, extra = {}) => ({ type: 'custom:ha-device-dashboard', design: 'n',
    designs: { n: NAMED, wide2: { ...NAMED, tile: { span: 2 } }, wide4: { ...NAMED, tile: { span: 4 } } },
    device_styles: { pm2: { design: pm2 } }, ...extra });
  const spanInfo = (p) => J(p, `(() => {
    const tiles = [...window.__card.shadowRoot.querySelectorAll('.tile')];
    const t = window.__tile('Stofa 2PM'); const grid = t.parentElement; const gs = getComputedStyle(grid);
    const cols = gs.gridTemplateColumns.split(' ').length; const gap = parseFloat(gs.columnGap) || 0;
    const inner = grid.clientWidth - parseFloat(gs.paddingLeft) - parseFloat(gs.paddingRight);
    const cell = (inner - gap * (cols - 1)) / cols;
    const order = [...window.__card.shadowRoot.querySelectorAll('[data-d]')].map(e => e.dataset.d);
    const seen = tiles.map(x => ({ d: x.querySelector('[data-d]')?.dataset.d ?? '', r: x.getBoundingClientRect() }))
      .sort((a, b) => Math.round(a.r.y) - Math.round(b.r.y) || a.r.x - b.r.x).map(x => x.d).filter(Boolean);
    const over = [window.__card, ...window.__card.shadowRoot.querySelectorAll('.device-grid, .dash-body')].filter(e => e.scrollWidth > e.clientWidth).length;
    return { cls: t.className, cells: Math.round((t.getBoundingClientRect().width + gap) / (cell + gap) * 10) / 10, cols, order, seen, over }; })()`);
  // The card's width rules are container queries on ha-card, which Home Assistant
  // draws as a block. The test page has no ha-card, and an unknown element is
  // inline, which no container query can measure: give it HA's display first.
  const widthAt = async (p, w) => { await p.evaluate(`(() => {
    if (!customElements.get('ha-card')) customElements.define('ha-card', class extends HTMLElement {
      constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block}</style><slot></slot>'; } });
    document.getElementById('host').style.width = '${w}px';
    return window.__card.updateComplete.then(() => new Promise(r => setTimeout(r, 200))).then(() => 1); })()`); return spanInfo(p); };
  const pS0 = await mount(spanCfg('n'));
  const s0 = await spanInfo(pS0);
  await pS0.close();
  const pS2 = await mount(spanCfg('wide2'));
  const s2 = await spanInfo(pS2);
  check('span: span 2 is two cells wide among normal-width tiles, with tile-span-2', s2.cells === 2 && /\btile-span-2\b/.test(s2.cls) && s2.cols === 3, JSON.stringify(s2));
  check('span: the order of the tiles (data-d) is the order without the span, on screen too, and nothing overflows',
    JSON.stringify(s2.order) === JSON.stringify(s0.order) && JSON.stringify(s2.seen) === JSON.stringify(s2.order) && s2.over === 0, JSON.stringify({ s0: s0.order, s2 }));
  await pS2.close();
  const pS4 = await mount(spanCfg('wide4'));
  const s4 = await spanInfo(pS4);
  check('span: span 4 in a 3-column room is 3 cells (tile-span-3)', s4.cells === 3 && /\btile-span-3\b/.test(s4.cls) && s4.over === 0, JSON.stringify(s4));
  const s4m = await widthAt(pS4, 560);
  check('span: at a 560 px card it is 2 cells, nothing overflows', s4m.cells === 2 && s4m.over === 0, JSON.stringify(s4m));
  const s4s = await widthAt(pS4, 360);
  check('span: at a 360 px card it is 1 cell, nothing overflows', s4s.cells === 1 && s4s.over === 0, JSON.stringify(s4s));
  check('span: the order of the tiles is unchanged at every width', [s4, s4m, s4s].every(s => JSON.stringify(s.order) === JSON.stringify(s0.order)
    && JSON.stringify(s.seen) === JSON.stringify(s.order)), JSON.stringify([s4.seen, s4m.seen, s4s.seen]));
  await pS4.close();
  const room3 = await mount(spanCfg('wide4', { area_styles: { Stofa: { columns: 2 } } }));
  const r2 = await spanInfo(room3);
  check('span: a room set to 2 columns gives span 4 two cells', r2.cells === 2 && r2.cols === 2 && /\btile-span-2\b/.test(r2.cls) && r2.over === 0, JSON.stringify(r2));
  await room3.close();
  // span is ignored outside the room grid: Favourites, and a glance view draws no tiles
  const shadowOf = async (cfg, sel) => { const p = await mount(cfg); const h = await J(p, `[...window.__card.shadowRoot.querySelectorAll(${JSON.stringify(sel)})].map(e => e.outerHTML)`); await p.close(); return h; };
  const favN = await shadowOf(spanCfg('n', { favorites: ['pm2', 'pm1'] }), '.fav-section');
  const favW = await shadowOf(spanCfg('wide4', { favorites: ['pm2', 'pm1'] }), '.fav-section');
  check('span: the Favourites strip is unchanged (no tile-span class there)', favN.length === 1 && JSON.stringify(favN) === JSON.stringify(favW)
    && !/tile-span-/.test(favW[0]), favW[0]?.slice(0, 300));
  const GL = { views: [{ id: 'g', name: 'G', layout: 'glance' }] };
  const glN = await shadowOf(spanCfg('n', GL), 'ha-card');
  const glW = await shadowOf(spanCfg('wide4', GL), 'ha-card');
  check('span: a glance view is unchanged', glN.length === 1 && JSON.stringify(glN) === JSON.stringify(glW) && /glance/.test(glW[0]), glW[0]?.slice(0, 200));

  // the tile block: a tall tile, and a padded one with a slider
  const TALL = { root: { type: 'column', children: [{ type: 'text', source: 'name' }, { type: 'slider', role: 'brightness' }, { type: 'toggle', role: 'state' }] },
    tile: { min_height: 400, padding: 32 } };
  const tallCfg = (dim) => ({ type: 'custom:ha-device-dashboard', show_rooms: false, tile_size: 'sm', design: 'n',
    designs: { n: NAMED, tall: TALL }, device_styles: { dim: { design: dim } } });
  const rectsOf = (p) => J(p, `(() => { const t = window.__tile('Herbergi dimmer');
    const tiles = [...window.__card.shadowRoot.querySelectorAll('.tile')].map(x => { const r = x.getBoundingClientRect(); return { n: x.textContent.trim().slice(0, 18), x: r.x, y: r.y, w: r.width, h: r.height }; });
    return { tiles, dim: { h: t.getBoundingClientRect().height, sh: t.scrollHeight, ch: t.clientHeight, sw: t.scrollWidth, cw: t.clientWidth, sm: t.classList.contains('tile-sm'),
      ctl: [...t.querySelectorAll('.dz-ctl')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }) } }; })()`);
  const pN = await mount(tallCfg('n'));
  const plain = await rectsOf(pN);
  await pN.close();
  const pTall = await mount(tallCfg('tall'));
  const tall = await rectsOf(pTall);
  await pTall.close();
  check('tall: min_height 400 on a compact (sm) tile is at least 400 px, nothing clipped', tall.dim.sm && tall.dim.h >= 400
    && tall.dim.sh <= tall.dim.ch && tall.dim.sw <= tall.dim.cw, JSON.stringify(tall.dim));
  check('tall: with padding 32 and a slider, no control is under 40 px', tall.dim.ctl.length >= 2 && tall.dim.ctl.every(([w, h]) => w >= 40 && h >= 40), JSON.stringify(tall.dim.ctl));
  const dimAt = plain.tiles.findIndex(t => t.n.startsWith('Herbergi dimmer'));
  const dimY = plain.tiles[dimAt]?.y;
  const neighbours = plain.tiles.map((t, i) => {
    const u = tall.tiles[i];
    if (i === dimAt) return true;
    const same = u && u.n === t.n && Math.abs(u.x - t.x) < 0.5 && Math.abs(u.w - t.w) < 0.5;
    // rows above the tall tile do not move at all; its own row and those below only grow or shift down
    return same && (t.y < dimY - 0.5 ? Math.abs(u.y - t.y) < 0.5 && Math.abs(u.h - t.h) < 0.5 : u.y >= t.y - 0.5);
  });
  check('tall: the neighbours keep their rects except for row height', dimAt >= 0 && neighbours.every(Boolean), JSON.stringify({ dimAt, bad: neighbours.map((ok, i) => ok ? null : [plain.tiles[i], tall.tiles[i]]).filter(Boolean) }));

  // A background in the text colour does not undo the offline dimming
  const pO = await mount({ type: 'custom:ha-device-dashboard', show_rooms: false, design: 'n',
    designs: { n: NAMED, same: { ...NAMED, tile: { background: 'text', accent: 'text' } } }, device_styles: { una: { design: 'same' } } });
  const off = await J(pO, `(async () => {
    await window.__push({ 'sensor.bilskur_relay_switch_0_power': { state: 'unavailable' } });
    const t = window.__tile('Bílskúr relay'); const cs = getComputedStyle(t);
    return { designed: t.classList.contains('tile--designed'), offline: t.classList.contains('offline'), opacity: cs.opacity, filter: cs.filter,
      bg: getComputedStyle(t, '::after').backgroundColor, text: cs.getPropertyValue('--sc-text-primary').trim() }; })()`);
  check('tile: a background in the text colour on an offline device is still dimmed', off.designed && off.offline && Number(off.opacity) < 1
    && /grayscale/.test(off.filter) && off.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(off));
  await pO.close();

  // a canvas: parts placed on 12 columns of square cells
  const at = (x, y, w, h) => ({ x, y, w, h });
  const CANVAS = { name: 'Strigi', root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: at(1, 1, 9, 1) },
    { type: 'toggle', role: 'state', at: at(10, 1, 3, 2) },
    { type: 'slider', role: 'brightness', at: at(1, 3, 12, 2) },
    { type: 'value', role: 'power', at: at(1, 5, 5, 1) },
    { type: 'badge', role: 'online', at: at(6, 5, 4, 1) },
    { type: 'icon', role: 'state', at: at(11, 5, 2, 2) },
    { type: 'bar', role: 'power', max: 100, at: at(1, 7, 12, 1) },
    { type: 'each', of: 'channels', at: at(1, 8, 12, 4), children: [
      { type: 'row', style: { gap: 4 }, children: [{ type: 'badge', role: 'input' }, { type: 'value', role: 'power' }] }] },
    { type: 'row', at: at(1, 12, 12, 2), style: { gap: 4 }, children: [{ type: 'text', source: 'area' }, { type: 'toggle', role: 'state' }] },
    { type: 'toggle', role: 'state', at: at(1, 14, 12, 2) },
  ] } };
  /** Listed out of order: the card draws, and so tabs, row by row, left to right. */
  const CANVAS_ORDER = { root: { type: 'canvas', children: [
    { type: 'toggle', role: 'state', channel: 2, at: at(7, 1, 3, 2) },
    { type: 'toggle', role: 'state', at: at(1, 1, 3, 2) },
    { type: 'text', source: 'name', at: at(1, 3, 12, 1) },
  ] } };
  /** Invalid: two parts on one cell, and an at that is text. Neither may reach a style. */
  const CANVAS_BAD = { root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: at(1, 1, 6, 2) },
    { type: 'toggle', role: 'state', at: at(5, 2, 3, 2) },
    { type: 'value', role: 'power', at: { x: '1; background:url(/probe)', y: 5, w: 2, h: 2 } },
  ] } };
  const CANVAS_CONFIG = { type: 'custom:ha-device-dashboard', show_rooms: false, design: 'cv',
    designs: { cv: CANVAS, cv_bad: CANVAS_BAD, cv_order: CANVAS_ORDER }, device_styles: { spare: { design: 'cv_bad' }, ren: { design: 'cv_order' } } };
  const pC = await mount(CANVAS_CONFIG);
  await againstBaseline(pC, 'canvas');
  const cvInfo = () => J(pC, `(() => {
    const R = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const out = {};
    for (const [k, n] of [['pm1', 'Eldhús relay'], ['pm2', 'Stofa 2PM'], ['dim', 'Herbergi dimmer'], ['i4', 'Forstofa i4'], ['ht', 'H&T'], ['spare', 'ERROR']]) {
      const t = window.__tile(n); if (!t) { out[k] = null; continue; }
      const grid = t.querySelector('.dz-cv-grid');
      const items = [...t.querySelectorAll('.dz-cv-item')];
      const inner = (el) => { const r = R(el); const cs = getComputedStyle(el); const p = parseFloat(cs.paddingTop);
        return { ...r, cw: r.w - 2 * p, ch: r.h - 2 * p, pad: p }; };
      const part = (sel) => { const el = t.querySelector(sel); return el ? { ...R(el), item: inner(el.closest('.dz-cv-item')) } : null; };
      const each = t.querySelector('.dz-cv-each');
      out[k] = {
        designed: t.classList.contains('tile--designed'),
        tileH: R(t).h,
        grid: grid && { ...R(grid), p: grid.dataset.p, rows: getComputedStyle(grid).gridTemplateRows.split(' ').length },
        canvas: !!t.querySelector('.dz-canvas'),
        styles: items.map(i => i.getAttribute('style')),
        classes: items.map(i => i.className),
        text: part('.dz-cv-text > .dz-text'), textFont: t.querySelector('.dz-cv-text > .dz-text') && parseFloat(getComputedStyle(t.querySelector('.dz-cv-text > .dz-text')).fontSize),
        toggle: part('.dz-cv-toggle .dz-toggle'), ctl: part('.dz-cv-toggle > .dz-ctl'),
        boxCtl: (() => { const c = t.querySelector('.dz-cv-box .dz-ctl'); return c ? R(c) : null; })(),
        slider: part('.dz-cv-slider .dz-slider'), bar: part('.dz-cv-bar > .dz-bar'), icon: part('.dz-cv-icon > .dz-icon'),
        value: part('.dz-cv-value > .dz-value'), badge: part('.dz-cv-badge > .dz-badge'),
        each: each && { ...inner(each), reps: [...each.children].map(R), p: each.dataset.p ?? null, repP: [...each.children].map(c => c.dataset.p) },
        eachCount: t.querySelectorAll('.dz-cv-each').length,
        error: t.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
        rel: grid ? Object.fromEntries([...t.querySelectorAll('[data-p]')].filter(e => e !== grid).map(e => { const r = R(e); const g = R(grid);
          return [e.dataset.p, [Math.round(r.x - g.x), Math.round(r.y - g.y)]]; })) : {},
      };
    }
    return out; })()`);
  const cv = await cvInfo();
  const near = (a, b, d = 1) => Math.abs(a - b) <= d;
  check('canvas: every device draws it on the canvas grid, carrying the root path; the H&T too',
    ['pm1', 'pm2', 'dim', 'i4', 'ht'].every(k => cv[k]?.designed && cv[k].canvas && cv[k].grid?.p === 'root'), JSON.stringify(Object.fromEntries(Object.entries(cv).map(([k, v]) => [k, v && [v.designed, v.grid?.p]]))));
  check('canvas: 15 rows, the lowest row in the design, on every device',
    ['pm1', 'pm2', 'dim', 'i4', 'ht'].every(k => cv[k].grid.rows === 15), JSON.stringify(['pm1', 'i4', 'ht'].map(k => cv[k].grid.rows)));
  check('canvas: the same height on a device with a power reading (1PM) and without (i4, H&T), within 1 px',
    near(cv.pm1.grid.h, cv.i4.grid.h) && near(cv.pm1.grid.h, cv.ht.grid.h) && near(cv.pm1.grid.h, cv.pm2.grid.h) && near(cv.pm1.grid.h, cv.dim.grid.h),
    JSON.stringify(['pm1', 'pm2', 'dim', 'i4', 'ht'].map(k => cv[k].grid.h)));
  check('canvas: …and the tiles are the same height too, within 1 px',
    ['pm2', 'dim', 'i4', 'ht'].every(k => near(cv.pm1.tileH, cv[k].tileH)), JSON.stringify(['pm1', 'pm2', 'dim', 'i4', 'ht'].map(k => cv[k].tileH)));
  check('canvas: a part the device cannot draw leaves its cells empty and nothing else moves',
    !cv.ht.toggle && !cv.ht.slider && !cv.ht.value && !cv.ht.bar && !cv.i4.toggle && !cv.i4.value
    && ['root.children.0', 'root.children.4'].every(p => JSON.stringify(cv.ht.rel[p]) === JSON.stringify(cv.pm1.rel[p]) && JSON.stringify(cv.i4.rel[p]) === JSON.stringify(cv.pm1.rel[p])),
    JSON.stringify({ pm1: cv.pm1.rel, ht: cv.ht.rel, i4: cv.i4.rel }));
  check('canvas: every item is placed by grid-column / grid-row alone, as whole numbers',
    cv.pm1.styles.length === 9 && cv.dim.styles.length === 10 && [cv.pm1, cv.ht, cv.i4].every(t => t.styles.every(s => /^grid-column: ?\d+ \/ span \d+; ?grid-row: ?\d+ \/ span \d+;?$/.test(s ?? ''))), JSON.stringify(cv.pm1.styles));
  check('canvas: a Per channel block is one box: 1 repeat on a 1PM, 2 on a 2PM, 4 on an i4, none on an H&T',
    [cv.pm1, cv.pm2, cv.i4].every(t => t.eachCount === 1) && cv.pm1.each.reps.length === 1 && cv.pm2.each.reps.length === 2 && cv.i4.each.reps.length === 4
    && cv.ht.eachCount === 0, JSON.stringify([cv.pm1.each, cv.pm2.each, cv.i4.each]));
  check('canvas: the block\'s box is the same size on every device, and its repeats share it equally',
    [cv.pm2, cv.i4].every(t => near(t.each.h, cv.pm1.each.h) && near(t.each.w, cv.pm1.each.w)
      && t.each.reps.every(r => near(r.h, t.each.ch / t.each.reps.length)) && near(t.each.reps.reduce((s, r) => s + r.h, 0), t.each.ch)),
    JSON.stringify([cv.pm1.each, cv.pm2.each, cv.i4.each]));
  check('canvas: the box carries no path; its repeats carry the block\'s, as elsewhere',
    cv.i4.each.p === null && cv.i4.each.repP.every(p => p === 'root.children.7'), JSON.stringify(cv.i4.each));
  check('canvas: an invalid canvas draws the error tile naming the overlap and the at, and no canvas',
    /root\.children\[1\]\.at/.test(cv.spare?.error ?? '') && /root\.children\[2\]\.at\.x/.test(cv.spare.error) && !cv.spare.canvas && cv.spare.styles.length === 0
    && !(await J(pC, `[...window.__card.shadowRoot.querySelectorAll('[style]')].some(e => /url\\(/.test(e.getAttribute('style')))`)), cv.spare?.error);
  check('canvas: a part in a row on the canvas keeps today\'s 40 px control', cv.pm1.boxCtl && cv.pm1.boxCtl.w >= 40 && cv.pm1.boxCtl.h >= 40, JSON.stringify(cv.pm1.boxCtl));

  // at three tile widths: square cells, parts filling their boxes
  const widths = {};
  for (const w of [150, 280, 400]) {
    await pC.evaluate(`(() => { for (const n of ['Eldhús relay', 'Herbergi dimmer']) { const t = window.__tile(n); t.style.boxSizing = 'border-box'; t.style.width = '${w}px'; t.style.justifySelf = 'start'; }
      return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1)))); })()`);
    const all = await cvInfo();
    widths[w] = { pm1: all.pm1, dim: all.dim, tileW: await J(pC, `window.__tile('Eldhús relay').getBoundingClientRect().width`) };
  }
  for (const [w, { pm1, dim, tileW }] of Object.entries(widths)) {
    const cell = pm1.grid.w / 12;
    check(`canvas at ${w} px: the tile is ${w} px; a 2×2 box is square and a 12-wide part spans the canvas (±1 px)`,
      near(tileW, Number(w)) && near(pm1.icon.item.w, pm1.icon.item.h) && near(pm1.icon.item.w, 2 * cell) && near(dim.slider.item.w, pm1.grid.w)
      && near(pm1.bar.item.w, pm1.grid.w) && near(pm1.grid.h, 15 * cell, 1.5),
      JSON.stringify({ tileW, grid: pm1.grid, icon: pm1.icon.item, slider: dim.slider.item, cell }));
    check(`canvas at ${w} px: text is one line at about 60 % of its box, never under 10 px`,
      pm1.textFont >= 10 && (pm1.textFont === 10 ? 0.6 * pm1.text.item.ch <= 10.5 : near(pm1.textFont, 0.6 * pm1.text.item.ch, 0.6)), JSON.stringify({ font: pm1.textFont, text: pm1.text }));
    check(`canvas at ${w} px: the icon is the smaller side of its box, the bar fills its box`,
      near(pm1.icon.w, Math.min(pm1.icon.item.cw, pm1.icon.item.ch)) && near(pm1.icon.h, pm1.icon.w)
      && near(pm1.bar.w, pm1.bar.item.cw) && near(pm1.bar.h, pm1.bar.item.ch), JSON.stringify({ icon: pm1.icon, bar: pm1.bar }));
    check(`canvas at ${w} px: the switch fits its box at its own ratio, as tall as it or as wide`,
      pm1.toggle.w <= pm1.toggle.item.cw + 1 && pm1.toggle.h <= pm1.toggle.item.ch + 1
      && (near(pm1.toggle.h, pm1.toggle.item.ch, 1.5) || near(pm1.toggle.w, pm1.toggle.item.cw, 1.5)) && near(pm1.toggle.w / pm1.toggle.h, 2.4 / 1.3, 0.12),
      JSON.stringify(pm1.toggle));
    check(`canvas at ${w} px: the slider is as wide as its box`, near(dim.slider.w, dim.slider.item.cw, 1.5), JSON.stringify(dim.slider));
  }
  check('canvas: a control placed on the canvas has no 40 px minimum — at 150 px its wrapper is the switch\'s own size, under 40 px high',
    widths[150].pm1.ctl.h < 40 && near(widths[150].pm1.ctl.h, widths[150].pm1.toggle.h, 1) && near(widths[150].pm1.ctl.w, widths[150].pm1.toggle.w, 1),
    JSON.stringify({ ctl: widths[150].pm1.ctl, toggle: widths[150].pm1.toggle }));
  await pC.close();

  // a canvas acts like any designed tile: taps, a slider drag, the tile tap, inert
  const pA = await mount(CANVAS_CONFIG);
  await reset(pA);
  await click(pA, await J(pA, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-cv-toggle .dz-toggle'))`));
  c = await calls(pA);
  check('canvas: tapping the 1PM switch calls switch.turn_off on its relay, no sheet',
    c.length === 1 && c[0].service === 'turn_off' && c[0].data.entity_id === 'switch.eldhus_relay_switch_0' && !(await J(pA, `window.__card._detailDevice`)), JSON.stringify(c));
  await reset(pA);
  {
    const r = await J(pA, `(() => { const el = window.__tile('Herbergi dimmer').querySelector('.dz-cv-slider .dz-slider'); el.scrollIntoView({ block: 'center' });
      const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const from = { x: r.x + r.w * 0.3, y: r.y + r.h / 2 }; const to = { x: r.x + r.w * 0.85, y: from.y };
    await pA.S('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', buttons: 1, clickCount: 1 });
    for (let s = 1; s <= 5; s++) {
      await pA.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * s / 5, y: from.y, button: 'left', buttons: 1 });
      await sleep(20);
    }
    await pA.S('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(200);
  }
  c = await calls(pA);
  check('canvas: a drag on the dimmer\'s slider sends one brightness call', c.length === 1 && c[0].domain === 'light'
    && c[0].data.entity_id === 'light.herbergi_dimmer_light_0' && c[0].data.brightness_pct > 60, JSON.stringify(c));
  await reset(pA);
  await click(pA, await J(pA, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-cv-text .dz-text'))`));
  await pA.evaluate(`window.__card.updateComplete.then(() => 1)`);
  const cvSheet = await J(pA, `({ dev: window.__card._detailDevice, sheet: !!window.__card.shadowRoot.querySelector('.ds-sheet') })`);
  check('canvas: tapping its text opens the detail sheet, with no call', cvSheet.dev === 'pm1' && cvSheet.sheet && (await calls(pA)).length === 0, JSON.stringify(cvSheet));
  // a switch in a 12-wide box: the box's empty part is the tile, the switch is the switch
  await reset(pA);
  const wide = await J(pA, `(() => { const t = window.__tile('Eldhús relay'); const item = [...t.querySelectorAll('.dz-cv-toggle')].at(-1);
    item.scrollIntoView({ block: 'center' }); const b = item.getBoundingClientRect(); const s = item.querySelector('.dz-toggle').getBoundingClientRect();
    return { edge: { x: b.x + 4, y: b.y + b.height / 2 }, sw: window.__center(item.querySelector('.dz-toggle')), boxW: b.width, swW: s.width, p: item.querySelector('[data-p]')?.dataset.p }; })()`);
  await click(pA, wide.edge);
  await pA.evaluate(`window.__card.updateComplete.then(() => 1)`);
  const wideSheet = await J(pA, `({ dev: window.__card._detailDevice, sheet: !!window.__card.shadowRoot.querySelector('.ds-sheet') })`);
  check('canvas: a tap on the empty part of a wide switch\'s box opens the detail sheet, with no call',
    wide.swW < wide.boxW / 2 && wideSheet.dev === 'pm1' && wideSheet.sheet && (await calls(pA)).length === 0, JSON.stringify({ wide, wideSheet }));
  await reset(pA);
  await click(pA, wide.sw);
  c = await calls(pA);
  check('canvas: a tap on that switch toggles the relay, no sheet', c.length === 1 && c[0].domain === 'switch'
    && c[0].data.entity_id === 'switch.eldhus_relay_switch_0' && !(await J(pA, `window.__card._detailDevice`)), JSON.stringify(c));
  await reset(pA);
  // a canvas listed out of order tabs in reading order, its paths the design's
  const tabbed = [];
  await pA.evaluate(`(() => { const t = window.__tile('Herbergi 2PM'); t.scrollIntoView({ block: 'center' }); t.focus(); return 1; })()`);
  for (let i = 0; i < 2; i++) {
    await pA.S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await pA.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await sleep(80);
    tabbed.push(await J(pA, `(() => { const a = window.__card.shadowRoot.activeElement; return a ? [a.closest('[data-p]')?.dataset.p ?? null, a.closest('.tile')?.querySelector('[data-d]')?.dataset.d ?? null] : null; })()`));
  }
  check('canvas: parts listed out of order are tabbed in reading order, each keeping its own path',
    JSON.stringify(tabbed) === JSON.stringify([['root.children.1', 'ren'], ['root.children.0', 'ren']]), JSON.stringify(tabbed));
  const ring = await J(pA, `(() => { const a = window.__card.shadowRoot.activeElement; const cs = getComputedStyle(a);
    return { visible: a.matches(':focus-visible'), style: cs.outlineStyle, width: cs.outlineWidth, offset: cs.outlineOffset }; })()`);
  check('canvas: a focused switch on a canvas draws its focus ring inside itself, where no clip can cut it',
    ring.visible && ring.style === 'solid' && ring.offset === '-2px', JSON.stringify(ring));
  const cvRects = await J(pA, `window.__card.designRects().filter(r => r.deviceId === 'pm1').map(r => r.path)`);
  const RECT_PATHS = ['root', 'root.children.0', 'root.children.1', 'root.children.3', 'root.children.4', 'root.children.5', 'root.children.6',
    'root.children.7', 'root.children.7.children.0', 'root.children.7.children.0.children.1',
    'root.children.8', 'root.children.8.children.0', 'root.children.8.children.1', 'root.children.9'];
  check('canvas: designRects lists the canvas as root and each part by its own path, and nothing else',
    JSON.stringify([...new Set(cvRects)].sort()) === JSON.stringify([...RECT_PATHS].sort()) && cvRects.filter(p => p === 'root').length === 1, JSON.stringify(cvRects));
  await pA.evaluate(`(async () => { window.__card._detailDevice = null; window.__card.inert = true; await window.__card.updateComplete; return 1; })()`);
  await reset(pA);
  await click(pA, await J(pA, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-cv-toggle .dz-toggle'))`));
  await click(pA, await J(pA, `window.__center(window.__tile('Eldhús relay').querySelector('.dz-cv-text .dz-text'))`));
  await pA.evaluate(`(async () => {
    window.__tile('Eldhús relay').querySelectorAll('.dz-toggle').forEach(t => t.click());
    const s = window.__tile('Herbergi dimmer').querySelector('.dz-cv-slider .dz-slider');
    s.value = '70'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300)); await window.__card.updateComplete; return 1; })()`);
  check('canvas: an inert card makes no call and opens nothing on real and scripted taps and a slider change',
    (await calls(pA)).length === 0 && !(await J(pA, `window.__card._detailDevice`)) && !(await J(pA, `!!window.__card.shadowRoot.querySelector('.ds-sheet')`)));
  await pA.close();

  // own_only: a design reading one device's own sensors, used card-wide over the
  // whole fleet, draws on that device only; every other tile is the normal tile.
  const OWN = { name: 'Rakamælir', own_only: true, root: { type: 'column', style: { gap: 4 }, children: [
    { type: 'text', source: 'name' },
    { type: 'value', entity: 'sensor.badherbergi_ht_temperature' },
    { type: 'value', entity: 'sensor.badherbergi_ht_humidity' }] } };
  const OWN_BASE = { type: 'custom:ha-device-dashboard', show_rooms: false };
  const tilesBut = (p, name) => J(p, `[...window.__card.shadowRoot.querySelectorAll('.tile')].filter(t => !t.textContent.includes(${JSON.stringify(name)})).map(t => t.outerHTML)`);
  const pOwn = await mount({ ...OWN_BASE, design: 'own', designs: { own: OWN } });
  await againstBaseline(pOwn, 'own-only');
  const ownInfo = await J(pOwn, `(() => { const d = [...window.__card.shadowRoot.querySelectorAll('.tile--designed')];
    return { designed: d.map(t => t.querySelector('[data-d]')?.dataset.d ?? null), tiles: window.__card.shadowRoot.querySelectorAll('.tile').length,
      text: d[0]?.textContent.replace(/\\s+/g, ' ').trim() ?? null }; })()`);
  const ownOthers = await tilesBut(pOwn, 'H&T');
  await pOwn.close();
  const pPlain = await mount(OWN_BASE);
  const plainOthers = await tilesBut(pPlain, 'H&T');
  await pPlain.close();
  check('own_only at the card rung: only the H&T, whose sensors it reads, draws it',
    JSON.stringify(ownInfo.designed) === '["ht"]' && ownInfo.tiles > 5 && /21\.4/.test(ownInfo.text ?? ''), JSON.stringify(ownInfo));
  check(`own_only: every other tile (${ownOthers.length}) is the normal tile, identical to the same fleet with no design`,
    ownOthers.length === ownInfo.tiles - 1 && JSON.stringify(ownOthers) === JSON.stringify(plainOthers),
    `${ownOthers.findIndex((h, i) => h !== plainOthers[i])} of ${ownOthers.length} vs ${plainOthers.length}`);
  // The same design without the key draws everywhere: what own_only stops.
  const { own_only: _o, ...LOOSE } = OWN;
  const pLoose = await mount({ ...OWN_BASE, design: 'own', designs: { own: LOOSE } });
  const loose = await J(pLoose, `window.__card.shadowRoot.querySelectorAll('.tile--designed').length`);
  await pLoose.close();
  check('…without own_only the same design draws on every tile, each showing the H&T\'s readings', loose === ownInfo.tiles, String(loose));
  // own_only: false is the designer's "show these readings everywhere": drawn on
  // every tile, the non-owners included.
  const pFalse = await mount({ ...OWN_BASE, design: 'own', designs: { own: { ...OWN, own_only: false } } });
  const falseInfo = await J(pFalse, `(() => { const d = [...window.__card.shadowRoot.querySelectorAll('.tile--designed')];
    return { n: d.length, relay: d.find(t => t.querySelector('[data-d="pm1"]'))?.textContent.includes('21.4') ?? false }; })()`);
  await pFalse.close();
  check('own_only: false draws on every tile, a relay that is not the owner showing the H&T\'s reading',
    falseInfo.n === ownInfo.tiles && falseInfo.relay, JSON.stringify(falseInfo));
  // The owner with one of the named sensors hidden (not in its entity list, still
  // in the registry on the H&T) keeps the design; the others still skip it.
  const pHid = await mount({ ...OWN_BASE, design: 'own', designs: { own: OWN } }, '/fake-hidden.json');
  const hid = await J(pHid, `(() => { const d = [...window.__card.shadowRoot.querySelectorAll('.tile--designed')];
    return { designed: d.map(t => t.querySelector('[data-d]')?.dataset.d ?? null),
      listed: window.__card._cachedDevices?.find?.(x => x.device_id === 'ht')?.entities.some(e => e.entity_id === 'sensor.badherbergi_ht_humidity') ?? null,
      text: d[0]?.textContent.replace(/\\s+/g, ' ').trim() ?? null }; })()`);
  await pHid.close();
  check('own_only: the owner with one named sensor hidden in the registry still draws the design (both readings), and only the owner',
    JSON.stringify(hid.designed) === '["ht"]' && /21\.4/.test(hid.text ?? '') && /48/.test(hid.text ?? '') && hid.listed === false, JSON.stringify(hid));
  // A tied design first, a role design after it: the others fall through to the second.
  const pFall = await mount({ ...OWN_BASE, design: ['own', 'main'], designs: { own: OWN, main: MAIN } });
  const fall = await J(pFall, `(() => { const t = [...window.__card.shadowRoot.querySelectorAll('.tile--designed')];
    return { ht: t.find(x => x.textContent.includes('H&T'))?.textContent.includes('21.4') ?? null, pm1: !!t.find(x => x.textContent.includes('Eldhús relay')),
      leaked: t.filter(x => !x.textContent.includes('H&T') && x.textContent.includes('21.4')).length }; })()`);
  await pFall.close();
  check('own_only first, a role design second: the H&T draws the first, a relay the second, no tile shows the H&T\'s readings',
    fall.ht === true && fall.pm1 && fall.leaked === 0, JSON.stringify(fall));

  // A sensors block made before "Add several…" placed parts on the canvas (a
  // Column of rows, 12 wide and two cells high a row) under the name, rows 2–5
  // left empty, on the PC alone: such a design still draws as it did, its last
  // row inside its box and the tile at 340 px.
  const rowsBlock = { type: 'column', style: { gap: 4 }, children: Array.from({ length: PC_SENSORS }, (_, i) => ({
    type: 'row', style: { align: 'center', gap: 8 },
    children: [{ type: 'badge', text: `Diskur ${i}`, style: { grow: 1 } }, { type: 'value', entity: `sensor.bordtolva_diskur_${i}` }] })) };
  const PC_CANVAS = { name: 'Diskar', own_only: true, root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: at(1, 1, 9, 1) },
    { ...rowsBlock, at: at(1, 6, 12, PC_SENSORS * 2) }] } };
  /** The PC's card with design `d`, its tile `width` px wide. */
  const pcAt = async (d, width) => {
    const pr = await mount({ type: 'custom:ha-device-dashboard', show_rooms: false, columns: 1, devices: ['pc'], design: 'd', designs: { d } }, '/fake-pc.json');
    for (let k = 0; k < 4; k++) {   // the host's width, so the tile is that wide
      const [tw, hw] = await J(pr, `[window.__card.shadowRoot.querySelector('.tile').getBoundingClientRect().width, document.getElementById('host').getBoundingClientRect().width]`);
      if (Math.abs(tw - width) < 0.5) break;
      await pr.evaluate(`(document.getElementById('host').style.width = '${hw - 20 + width - tw}px', window.__card.updateComplete.then(() => 1))`);
      await sleep(150);
    }
    return pr;
  };
  const rowsAt = async (width) => {
    const pr = await pcAt(PC_CANVAS, width);
    const m = await J(pr, `(() => { const t = window.__card.shadowRoot.querySelector('.tile'); const box = t.querySelector('.dz-cv-box');
      const rows = [...(box?.querySelectorAll(':scope > .dz-column > .dz-row') ?? [])].map(r => r.getBoundingClientRect().bottom);
      const tb = t.getBoundingClientRect(), bb = box?.getBoundingClientRect();
      return { tile: Math.round(tb.width), designed: t.classList.contains('tile--designed'), rows: rows.length,
        inside: rows.filter(b => b <= Math.min(bb.bottom, tb.bottom) + 0.5).length,
        last: Math.round(rows.at(-1) * 10) / 10, box: bb && Math.round(bb.bottom * 10) / 10, tileBottom: Math.round(tb.bottom * 10) / 10 }; })()`);
    await pr.close();
    return m;
  };
  const r340 = await rowsAt(340);
  check('a sensors block saved earlier, on a canvas, 340 px tile: drawn as before, all 16 rows, the last row\'s bottom inside its box and the tile',
    r340.designed && r340.tile === 340 && r340.rows === PC_SENSORS && r340.inside === PC_SENSORS, JSON.stringify(r340));

  // "Add several…" onto a canvas now: per sensor a Label 8 × 1 at column 1 and its
  // value 4 × 1 at column 9, one row each, under the name. The first caption is
  // longer than its 8 cells.
  const LONG = 'Diskur 0 með mjög löngu nafni sem kemst ekki fyrir';
  const PC_PARTS = { name: 'Diskar', own_only: true, root: { type: 'canvas', children: [
    { type: 'text', source: 'name', at: at(1, 1, 9, 1) },
    ...Array.from({ length: PC_SENSORS }, (_, i) => [
      { type: 'badge', text: i === 0 ? LONG : `Diskur ${i}`, at: at(1, 2 + i, 8, 1) },
      { type: 'value', entity: `sensor.bordtolva_diskur_${i}`, at: at(9, 2 + i, 4, 1) }]).flat()] } };
  const partsAt = async (width) => {
    const pr = await pcAt(PC_PARTS, width);
    const m = await J(pr, `(() => { const t = window.__card.shadowRoot.querySelector('.tile'); const tb = t.getBoundingClientRect();
      const rb = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
      const items = Array.from({ length: ${PC_SENSORS * 2} }, (_, k) => { const el = t.querySelector('[data-p="root.children.' + (k + 1) + '"]'); const box = el?.closest('.dz-cv-item');
        const cs = el && getComputedStyle(el);
        return { kind: k % 2 ? 'value' : 'caption', el: el && rb(el.getBoundingClientRect()), box: box && rb(box.getBoundingClientRect()),
          font: cs ? parseFloat(cs.fontSize) : null, text: el?.textContent.trim() ?? null, cut: el ? el.scrollWidth > el.clientWidth + 0.5 : null, ellipsis: cs?.textOverflow ?? null }; });
      const cell = (t.querySelector('.dz-cv-grid')?.getBoundingClientRect().width ?? 0) / 12;
      return { tile: Math.round(tb.width), tileBox: rb(tb), designed: t.classList.contains('tile--designed'), cell, items }; })()`);
    await pr.close();
    const inside = (r, b) => !!r && !!b && r.l >= b.l - 0.5 && r.r <= b.r + 0.5 && r.t >= b.t - 0.5 && r.b <= b.b + 0.5;
    const across = (r, b) => !!r && !!b && r.l >= b.l - 0.5 && r.r <= b.r + 0.5;
    const apart = (a, b) => a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5;
    const r1 = (v) => Math.round(v * 10) / 10;
    const clip = (x) => ({ l: Math.max(x.el.l, x.box.l), t: Math.max(x.el.t, x.box.t), r: Math.min(x.el.r, x.box.r), b: Math.min(x.el.b, x.box.b) });
    const it = m.items;
    return { ...m,
      all: it.length === PC_SENSORS * 2 && it.every(x => x.el && x.box),
      elInBox: it.every(x => inside(x.el, x.box)), elAcross: it.every(x => across(x.el, x.box)),
      boxInTile: it.every(x => inside(x.box, m.tileBox)),
      boxesApart: it.every((x, i) => it.every((y, j) => i === j || apart(x.box, y.box))),
      elsApart: it.every((x, i) => it.every((y, j) => i === j || apart(x.el, y.el))),
      // What shows: the part's rectangle cut to its box (the box clips it).
      shownApart: it.every((x, i) => it.every((y, j) => i === j || apart(clip(x), clip(y)))),
      readings: it.filter(x => x.kind === 'value').every((x, i) => x.text === `${10 + i} %`),
      long: it[0], capH: r1(it[0]?.el ? it[0].el.b - it[0].el.t : 0), valH: r1(it[1]?.el ? it[1].el.b - it[1].el.t : 0),
      boxH: r1(it[1]?.box ? it[1].box.b - it[1].box.t : 0),
      capCut: r1(Math.max(0, ...it.filter(x => x.kind === 'caption').map(x => (x.el.b - x.el.t) - (x.box.b - x.box.t)))),
      valCut: r1(Math.max(0, ...it.filter(x => x.kind === 'value').map(x => (x.el.b - x.el.t) - (x.box.b - x.box.t)))),
      fonts: [...new Set(it.map(x => r1(x.font)))] };
  };
  for (const w of [340, 280]) {
    const p = await partsAt(w);
    check(`sensors placed as parts on a canvas, ${w} px tile: all 16 captions and values drawn, each inside its own box, every box inside the tile, no two overlapping, the readings in order`,
      p.designed && p.tile === w && p.all && p.elInBox && p.boxInTile && p.boxesApart && p.elsApart && p.readings,
      JSON.stringify({ tile: p.tile, elInBox: p.elInBox, boxInTile: p.boxInTile, boxesApart: p.boxesApart, elsApart: p.elsApart, readings: p.readings, capH: p.capH, valH: p.valH, boxH: p.boxH }));
    check(`…${w} px: the long caption is cut with an ellipsis inside its 8 cells, short of the value beside it`,
      p.long.cut && p.long.ellipsis === 'ellipsis' && p.long.el.r <= p.long.box.r + 0.5 && p.long.el.r <= p.items[1].box.l + 0.5, JSON.stringify(p.long));
    console.log(`  ${w} px: cell ${Math.round(p.cell * 10) / 10} px, text ${p.fonts.join('/')} px, caption ${p.capH} px and value ${p.valH} px high in a ${p.boxH} px box`);
  }
  // At 150 px a cell is about 10 px and the text is at its 10 px floor: each part
  // still sits in its own box and the boxes in the tile, side by side and row
  // under row; whether the drawn text is taller than its box (the box clips it,
  // .dz-cv-text/value/badge overflow: hidden) is printed with its numbers.
  const p150 = await partsAt(150);
  check('sensors placed as parts on a canvas, 150 px tile: all 16 captions and values drawn, every box inside the tile, no two boxes overlapping, each part across its own box, nothing shown over another, the readings in order',
    p150.designed && p150.tile === 150 && p150.all && p150.boxInTile && p150.boxesApart && p150.elAcross && p150.shownApart && p150.readings,
    JSON.stringify({ tile: p150.tile, boxInTile: p150.boxInTile, boxesApart: p150.boxesApart, elAcross: p150.elAcross, shownApart: p150.shownApart, readings: p150.readings }));
  check('…150 px: the long caption is cut with an ellipsis inside its 8 cells, short of the value beside it',
    p150.long.cut && p150.long.ellipsis === 'ellipsis' && p150.long.el.r <= p150.items[1].box.l + 0.5, JSON.stringify(p150.long));
  console.log(`NOTE sensors placed as parts, 150 px tile: cell ${Math.round(p150.cell * 100) / 100} px, text ${p150.fonts.join('/')} px; `
    + `caption ${p150.capH} px and value ${p150.valH} px high in a ${p150.boxH} px box, so the box clips up to ${p150.capCut} px of a caption and ${p150.valCut} px of a value `
    + `(half above, half below); their unclipped rectangles ${p150.elsApart ? 'do not reach' : 'reach'} into the next row's box, what shows does not`);

  // ── Special tiles: free designs, in their own section ──
  // A free design reads fixed entities on any device, discovered or not. The
  // card draws `special_tiles` after Favourites; a device rung that names a
  // free design (valid or not) skips it, so no device tile shows it or its errors.
  const FREE_ROWS = { name: 'Úti', free: true, root: { type: 'column', style: { gap: 6 }, children: [
    { type: 'text', text: 'Úti', style: { size: 'm' } },
    { type: 'row', style: { gap: 8, align: 'center' }, children: [
      { type: 'value', entity: 'sensor.vedurstod_hiti' },
      { type: 'badge', text: 'Gestir' },
      { type: 'toggle', entity: 'input_boolean.gestir' },
      { type: 'value', entity: 'sensor.eldhus_relay_switch_0_power' },
    ] },
  ] } };
  const FREE_CANVAS = { name: 'Reitur', free: true, tile: { span: 2 }, root: { type: 'canvas', children: [
    { type: 'text', text: 'Reitur', at: at(1, 1, 8, 1) },
    { type: 'value', entity: 'sensor.vedurstod_hiti', at: at(9, 1, 4, 1) },
    { type: 'toggle', entity: 'switch.uti_relay_switch_0', at: at(1, 2, 3, 2) },
  ] } };
  const FREE_BROKEN = { free: true, root: { type: 'row', children: [{ type: 'value', role: 'power' }] } };
  const FREE_CONFIG = {
    type: 'custom:ha-device-dashboard', favorites: ['pm1'],
    // The card rung names a free design and the 1PM an invalid free one: both skipped on device tiles.
    design: 'uti', device_styles: { pm1: { design: 'brotin' } },
    designs: { uti: FREE_ROWS, reitur: FREE_CANVAS, brotin: FREE_BROKEN, main: MAIN },
    // A missing id and a device design draw nothing; a repeated id draws twice.
    special_tiles: [{ design: 'uti' }, { design: 'vantar' }, { design: 'main' }, { design: 'uti' }, { design: 'reitur' }, { design: 'brotin' }],
  };
  const pf = await mount(FREE_CONFIG, '/fake-free.json');
  await againstBaseline(pf, 'free-tiles');
  const fr = await J(pf, `(() => { const r = window.__card.shadowRoot; const sec = r.querySelector('.special-section');
    const before = (a, b) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const tiles = [...(sec?.querySelectorAll('.special-grid > .tile') ?? [])];
    const devTiles = [...r.querySelectorAll('.tile')].filter(t => !t.closest('.special-section'));
    return { title: sec?.querySelector('.special-header')?.textContent.trim() ?? null,
      header: sec ? [...sec.querySelector('.special-header').children].map(c => c.className) : null,
      afterFav: before(r.querySelector('.fav-section'), sec), beforeRooms: before(sec, r.querySelector('.area-section')),
      keys: tiles.map(t => t.querySelector('[data-d]')?.dataset.d ?? (t.querySelector('.dz-error') ? 'error' : '?')),
      cls: tiles.map(t => t.className.replace(/\\s+/g, ' ').trim()),
      tabindex: tiles.some(t => t.hasAttribute('tabindex')),
      error: sec?.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
      first: tiles[0]?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
      label: tiles[0]?.querySelector('.dz-toggle')?.getAttribute('aria-label') ?? null,
      devDesigned: devTiles.filter(t => t.classList.contains('tile--designed')).length, devErrors: devTiles.filter(t => t.querySelector('.dz-error')).length,
      devTiles: devTiles.length,
      rects: window.__card.designRects().filter(x => x.deviceId.startsWith('special:')).map(x => x.deviceId + ' ' + x.path),
      wide: (() => { const t = tiles[2]; const one = tiles[0]; return t && one ? Math.round(t.getBoundingClientRect().width / one.getBoundingClientRect().width * 10) / 10 : null; })() }; })()`);
  check('Special tiles: drawn after Favourites and before the rooms, its header the title alone',
    fr.afterFav && fr.beforeRooms && fr.title === 'Special tiles' && JSON.stringify(fr.header) === '["special-label"]', JSON.stringify(fr));
  check('…a missing id and a device design draw nothing, a repeated id draws twice, each keyed by its place: special:0, special:3, special:4, then the error tile',
    JSON.stringify(fr.keys) === '["special:0","special:3","special:4","error"]', JSON.stringify(fr.keys));
  check('…each free tile is tile--designed tile--free, not focusable, not clickable, not offline',
    fr.cls.every(c => /\btile\b/.test(c) && /tile--designed/.test(c) && /tile--free/.test(c) && !/tile--clickable|offline/.test(c)) && !fr.tabindex, JSON.stringify(fr.cls));
  check('…the invalid free design draws its error tile in Special tiles, naming the design and no device',
    /brotin/.test(fr.error ?? '') && /root\.children\[0\]\.role/.test(fr.error ?? '') && !/Eldhús|Stofa|Herbergi|relay/.test(fr.error ?? ''), fr.error);
  check('…a reading of a device the card does not discover, own text, a Label and a discovered reading, the switch named by its entity',
    /Úti/.test(fr.first ?? '') && /-3\.5 °C/.test(fr.first ?? '') && /Gestir/.test(fr.first ?? '') && /42\.5 W/.test(fr.first ?? '') && fr.label === 'Gestir', `${fr.first} / ${fr.label}`);
  check(`…no device tile (${fr.devTiles}) draws a free design or its error tile, though the card and the 1PM name one`,
    fr.devTiles >= 11 && fr.devDesigned === 0 && fr.devErrors === 0, JSON.stringify({ devDesigned: fr.devDesigned, devErrors: fr.devErrors }));
  check('…designRects() names the free tiles special:<index> with their paths',
    fr.rects.includes('special:0 root') && fr.rects.includes('special:3 root.children.1.children.2') && fr.rects.includes('special:4 root.children.2'), JSON.stringify(fr.rects));
  check('…a span-2 canvas tile is about twice as wide as a one-column one', fr.wide >= 1.9 && fr.wide <= 2.2 && /tile-span-2/.test(fr.cls[2]), `${fr.wide} ${fr.cls[2]}`);

  // A tap on a free tile's switch: one call, on that entity. A tap on its text: nothing.
  await reset(pf);
  await click(pf, await J(pf, `window.__center(window.__card.shadowRoot.querySelector('.special-grid > .tile .dz-toggle'))`));
  let fc = await calls(pf);
  check('…tapping a free tile\'s switch calls input_boolean.turn_on on its helper, once',
    fc.length === 1 && fc[0].domain === 'input_boolean' && fc[0].service === 'turn_on' && fc[0].data.entity_id === 'input_boolean.gestir', JSON.stringify(fc));
  await reset(pf);
  await click(pf, await J(pf, `window.__center(window.__card.shadowRoot.querySelector('.special-grid > .tile .dz-text'))`));
  const sheetFree = await J(pf, `({ dev: window.__card._detailDevice ?? null, more: window.__moreInfo.length, goto: 0 })`);
  check('…tapping its text opens no detail sheet and calls nothing', !sheetFree.dev && sheetFree.more === 0 && (await calls(pf)).length === 0, JSON.stringify(sheetFree));
  await reset(pf);
  await click(pf, await J(pf, `window.__center(window.__card.shadowRoot.querySelectorAll('.special-grid > .tile')[2].querySelector('.dz-toggle'))`));
  fc = await calls(pf);
  check('…on the canvas tile the switch calls switch.turn_on on the relay it names', fc.length === 1 && fc[0].service === 'turn_on' && fc[0].data.entity_id === 'switch.uti_relay_switch_0', JSON.stringify(fc));

  // The reading updates on a state push that touches nothing a device tile reads,
  // and a second change within the 2 s window waits for it, as any sensor does.
  const readHiti = `window.__card.shadowRoot.querySelector('.special-grid > .tile [data-p="root.children.1.children.0"]').textContent.trim()`;
  const pushNow = (v) => `(async () => { const s = { ...window.__hass.states }; s['sensor.vedurstod_hiti'] = { ...s['sensor.vedurstod_hiti'], state: '${v}' };
    window.__hass = { ...window.__hass, states: s }; window.__card.hass = window.__hass; await new Promise(r => setTimeout(r, 200)); await window.__card.updateComplete; return 1; })()`;
  await sleep(2200);
  await pf.evaluate(pushNow('-4.0'));
  const firstPush = await J(pf, readHiti);
  await pf.evaluate(pushNow('-4.5'));
  const inWindow = await J(pf, readHiti);
  await sleep(2400);
  await pf.evaluate(`window.__card.updateComplete.then(() => 1)`);
  const afterWindow = await J(pf, readHiti);
  check('…a push changing only the weather station\'s temperature redraws it; a second within 2 s waits, then shows',
    firstPush === '-4 °C' && inWindow === '-4 °C' && afterWindow === '-4.5 °C', JSON.stringify([firstPush, inWindow, afterWindow]));

  // Inert: a scripted press on a free tile's switch makes no call.
  await reset(pf);
  const inertCalls = await J(pf, `(async () => { const c = window.__card; c.inert = true; await c.updateComplete;
    c.shadowRoot.querySelector('.special-grid > .tile .dz-toggle').click();
    c.shadowRoot.querySelectorAll('.special-grid > .tile')[2].querySelector('.dz-toggle').click();
    await new Promise(r => setTimeout(r, 200)); c.inert = false;
    return window.__calls.filter(x => x.kind === 'service').length; })()`);
  check('…on an inert card a scripted press on a free tile\'s switch calls nothing', inertCalls === 0, String(inertCalls));
  await pf.close();

  // In Icelandic the section is Sérflísar; a title of one's own wins in any language.
  const pfi = await mount(FREE_CONFIG, '/fake-free-is.json');
  const isTitle = await J(pfi, `window.__card.shadowRoot.querySelector('.special-label')?.textContent.trim() ?? null`);
  await pfi.close();
  const pft = await mount({ ...FREE_CONFIG, special_tiles_title: 'Yfirlit' }, '/fake-free-is.json');
  const ownTitle = await J(pft, `window.__card.shadowRoot.querySelector('.special-label')?.textContent.trim() ?? null`);
  await pft.close();
  check('…the title reads Sérflísar in Icelandic, and special_tiles_title when set', isTitle === 'Sérflísar' && ownTitle === 'Yfirlit', `${isTitle} / ${ownTitle}`);

  // Views: shown only where show_special is true, never in a glance view; a view
  // that filters every device out still draws it; so does a card with no devices.
  const sectionState = (pp) => J(pp, `(() => { const r = window.__card.shadowRoot;
    return { special: r.querySelectorAll('.special-grid > .tile').length, empty: !!r.querySelector('.empty'),
      devTiles: [...r.querySelectorAll('.tile')].filter(t => !t.closest('.special-section')).length }; })()`);
  const viewsCfg = { ...FREE_CONFIG, views: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', show_special: true },
    { id: 'g', name: 'G', show_special: true, layout: 'glance' }, { id: 'tom', name: 'Tóm', show_special: true, filter: { integrations: ['ekki_til'] } },
    { id: 'tom2', name: 'Tóm 2', filter: { integrations: ['ekki_til'] } }] };
  const pv = await mount(viewsCfg, '/fake-free.json');
  const inView = {};
  for (const v of ['a', 'b', 'g', 'tom', 'tom2']) {
    await pv.evaluate(`(window.__card._activeViewId = '${v}', window.__card.updateComplete.then(() => 1))`);
    inView[v] = await sectionState(pv);
  }
  await pv.close();
  check('…views: not in a view without show_special, in one with it, not in a glance view',
    inView.a.special === 0 && inView.b.special === 4 && inView.g.special === 0, JSON.stringify(inView));
  check('…a view that filters every device out still draws Special tiles when it shows them, and explains itself otherwise',
    inView.tom.special === 4 && !inView.tom.empty && inView.tom.devTiles === 0 && inView.tom2.special === 0 && inView.tom2.empty, JSON.stringify([inView.tom, inView.tom2]));
  const pz = await mount({ ...FREE_CONFIG, areas: [] }, '/fake-free.json');
  const zero = await sectionState(pz);
  await pz.close();
  const pz2 = await mount({ type: 'custom:ha-device-dashboard', areas: [], designs: { main: MAIN }, special_tiles: [{ design: 'main' }] }, '/fake-free.json');
  const zero2 = await sectionState(pz2);
  await pz2.close();
  check('…a card with no devices draws its free tiles instead of "No devices found", and says it when nothing free is listed',
    zero.special === 4 && !zero.empty && zero.devTiles === 0 && zero2.special === 0 && zero2.empty, JSON.stringify([zero, zero2]));
  // A panel is the panel card's: Special tiles never draws one, valid or not.
  const PANEL = { name: 'Herbergi', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
    { type: 'text', text: 'Herbergi', at: at(1, 1, 6, 1) }, { type: 'button', entity: 'light.stofa_loft', at: at(1, 2, 4, 2) }] } };
  const ppn = await mount({ type: 'custom:ha-device-dashboard', areas: [], designs: { uti: FREE_ROWS, herb: PANEL, brot: { ...PANEL, states: [] } },
    special_tiles: [{ design: 'herb' }, { design: 'uti' }, { design: 'brot' }] }, '/fake-free.json');
  const pn = await J(ppn, `(() => { const r = window.__card.shadowRoot;
    return { special: r.querySelectorAll('.special-grid > .tile').length, errors: r.querySelectorAll('.special-grid .dz-error').length,
      ids: [...r.querySelectorAll('.special-grid .dz-root')].map(e => e.dataset.d) }; })()`);
  await ppn.close();
  check('…a panel in special_tiles, valid or not, draws nothing there; the free tile beside it still draws',
    pn.special === 1 && pn.errors === 0 && JSON.stringify(pn.ids) === '["special:1"]', JSON.stringify(pn));
  // special_tiles written wrongly: a bare id, a map, a string, entries with no
  // design. Each draws no free tile and throws nothing; the device tiles stay.
  const pw = await mount(FREE_CONFIG, '/fake-free.json');
  const wrongShapes = await J(pw, `(async () => { const errs = [];
    const onErr = (e) => errs.push(String(e.message ?? e.reason ?? e)); window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
    const out = [];
    for (const st of [['uti'], { design: 'uti' }, 'uti', [{ desing: 'uti' }, null, 7, ['uti']]]) {
      try { window.__card.setConfig({ ...${JSON.stringify(FREE_CONFIG)}, special_tiles: st }); await window.__card.updateComplete; await new Promise(r => setTimeout(r, 50)); }
      catch (e) { errs.push(String(e?.message ?? e)); }
      const r = window.__card.shadowRoot;
      out.push([r.querySelectorAll('.special-grid > .tile').length, [...r.querySelectorAll('.tile')].filter(t => !t.closest('.special-section')).length > 0]);
    }
    window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr);
    return { out, errs }; })()`);
  await pw.close();
  check('…special_tiles written wrongly (a bare id, a map, a string, entries with no design) draws no free tile, throws nothing, and keeps the device tiles',
    JSON.stringify(wrongShapes.out) === JSON.stringify([[0, true], [0, true], [0, true], [0, true]]) && !wrongShapes.errs.length, JSON.stringify(wrongShapes));

  // ── House info: facts about the house on a free tile ──
  // `info` parts read what the card works out: lights on, switches, devices in a
  // room, offline, power, people at home, the version, the clock.
  const INFO_ROWS = { name: 'Hús', free: true, root: { type: 'column', style: { gap: 4 }, children: [
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', text: 'Ljós' }, { type: 'value', info: 'lights_on', alert: true }] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', text: 'Rofar' }, { type: 'value', info: 'switches_on', show: 'list', max: 2 }] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', text: 'Stofa' }, { type: 'value', info: 'devices', area: 'stofa', unit: 'tæki' }] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', text: 'Ótengd' }, { type: 'value', info: 'offline', alert: true }] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', text: 'Afl' }, { type: 'value', info: 'power_now' }] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', info: 'people_home', show: 'list' }, { type: 'value', info: 'ha_version' }] },
    { type: 'row', style: { gap: 8 }, children: [{ type: 'badge', text: 'Lásar' }, { type: 'value', info: 'locks_unlocked', show: 'list' }] },
  ] } };
  const INFO_BAD = { free: true, root: { type: 'row', children: [{ type: 'value', info: 'ljos_kveikt' }] } };
  const INFO_CONFIG = { type: 'custom:ha-device-dashboard', designs: { hus: INFO_ROWS, villa: INFO_BAD }, special_tiles: [{ design: 'hus' }, { design: 'villa' }] };
  const ph = await mount(INFO_CONFIG, '/fake-info.json');
  await againstBaseline(ph, 'house-info');
  const readInfo = (pp) => J(pp, `(() => { const t = window.__card.shadowRoot.querySelectorAll('.special-grid > .tile');
    const at = (path) => { const el = t[0]?.querySelector('[data-p="' + path + '"]'); return el ? { text: el.textContent.trim(), cls: el.className } : null; };
    return { lights: at('root.children.0.children.1'), switches: at('root.children.1.children.1'), stofa: at('root.children.2.children.1'),
      offline: at('root.children.3.children.1'), power: at('root.children.4.children.1'), people: at('root.children.5.children.0'),
      version: at('root.children.5.children.1'), locks: at('root.children.6.children.1'),
      error: t[1]?.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
      timer: window.__card._clockTimeout != null || window.__card._clockInterval != null }; })()`);
  const hi0 = await readInfo(ph);
  check('House info: lights on, a list of switches cut at 2 with +1, the devices in Stofa (any case) with a unit, offline, power, people at home, the version, an empty list',
    hi0.lights?.text === '1' && hi0.switches?.text === 'Eldhús relay, Herbergi 2PM Lampi +1' && hi0.stofa?.text === '4 tæki'
    && hi0.offline?.text === '0' && hi0.power?.text === '125.6 W' && hi0.people?.text === 'Anna' && hi0.version?.text === '2026.12.3'
    && hi0.locks?.text === 'None', JSON.stringify(hi0));
  check('…alert: amber (dz-info-warn) at 1 light, teal (dz-info-clear) at 0 offline; no tone without alert',
    /\bdz-info-warn\b/.test(hi0.lights?.cls ?? '') && /\bdz-info-clear\b/.test(hi0.offline?.cls ?? '')
    && !/dz-info/.test(hi0.switches?.cls ?? '') && !/dz-info/.test(hi0.power?.cls ?? ''), JSON.stringify([hi0.lights?.cls, hi0.offline?.cls, hi0.switches?.cls]));
  check('…an unknown item is the error tile, naming it', /villa/.test(hi0.error ?? '') && /root\.children\[0\]\.info/.test(hi0.error ?? '') && /ljos_kveikt/.test(hi0.error ?? ''), hi0.error);
  check('…a card whose free tiles show no clock or date has no minute timer', hi0.timer === false, String(hi0.timer));
  const amber = await J(ph, `(() => { const el = window.__card.shadowRoot.querySelector('.special-grid > .tile [data-p="root.children.0.children.1"]');
    const el2 = window.__card.shadowRoot.querySelector('.special-grid > .tile [data-p="root.children.3.children.1"]');
    return [getComputedStyle(el).color, getComputedStyle(el2).color]; })()`);
  check('…drawn in the glance view\'s fixed amber and teal', amber[0] === 'rgb(245, 166, 35)' && amber[1] === 'rgb(56, 217, 192)', JSON.stringify(amber));
  // A light going off is a device's change: the count follows within the window.
  await ph.evaluate(`window.__push({ 'light.herbergi_dimmer_light_0': { state: 'off' } })`);
  const hi1 = await readInfo(ph);
  check('…a push turning the light off redraws the count (0) and its tone (dz-info-clear)', hi1.lights?.text === '0' && /\bdz-info-clear\b/.test(hi1.lights?.cls ?? ''), JSON.stringify(hi1.lights));
  // A person on no device and named by no part: house info reads it, so the push
  // counts as a sensor change and shows after the 2 s window, not before.
  await sleep(2200);
  const personNow = (who, state) => `(async () => { const s = { ...window.__hass.states }; s['${who}'] = { ...s['${who}'], state: '${state}' };
    window.__hass = { ...window.__hass, states: s }; window.__card.hass = window.__hass; await new Promise(r => setTimeout(r, 200)); await window.__card.updateComplete; return 1; })()`;
  await ph.evaluate(personNow('person.bjarni', 'home'));
  const ppl1 = (await readInfo(ph)).people?.text;
  await ph.evaluate(personNow('person.anna', 'not_home'));
  const ppl2 = (await readInfo(ph)).people?.text;
  await sleep(2400);
  await ph.evaluate(`window.__card.updateComplete.then(() => 1)`);
  const ppl3 = (await readInfo(ph)).people?.text;
  check('…a person coming home redraws the list; a second change within 2 s waits for the window, then shows',
    ppl1 === 'Anna, Bjarni' && ppl2 === 'Anna, Bjarni' && ppl3 === 'Bjarni', JSON.stringify([ppl1, ppl2, ppl3]));
  await ph.close();
  const phi = await mount(INFO_CONFIG, '/fake-info-is.json');
  const isNone = (await readInfo(phi)).locks?.text;
  await phi.close();
  check('…in Icelandic an empty list reads Ekkert', isNone === 'Ekkert', isNone);

  // The clock: the page's clock set to just before a minute turns over; the
  // card's minute tick redraws it, and the timer goes with the card.
  const INFO_CLOCK = { name: 'Klukka', free: true, root: { type: 'column', children: [{ type: 'value', info: 'clock' }, { type: 'badge', info: 'date' }] } };
  const pc = await b.page();
  await pc.S('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
  await pc.S('Page.addScriptToEvaluateOnNewDocument', { source: 'globalThis.__clockShift = 50000;' });
  await pc.S('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1400, deviceScaleFactor: 1, mobile: false });
  await pc.S('Page.navigate', { url: `http://127.0.0.1:${port}/?b=branch` });
  await sleep(800);
  await pc.evaluate(MOUNT('/fake-info.json', { type: 'custom:ha-device-dashboard', designs: { klukka: INFO_CLOCK }, special_tiles: [{ design: 'klukka' }] }));
  const readClock = `(() => { const t = window.__card.shadowRoot.querySelector('.special-grid > .tile');
    const fmt = (o) => new Intl.DateTimeFormat('en', o).format(new Date(Date.now()));
    return { clock: t?.querySelector('[data-p="root.children.0"]')?.textContent.trim(), date: t?.querySelector('[data-p="root.children.1"]')?.textContent.trim(),
      want: fmt({ hour: '2-digit', minute: '2-digit' }), wantDate: fmt({ weekday: 'long', day: 'numeric', month: 'long' }),
      second: new Date(Date.now()).getUTCSeconds(), timer: window.__card._clockTimeout != null || window.__card._clockInterval != null }; })()`;
  const c0 = await J(pc, readClock);
  await sleep(Math.max(0, (61 - c0.second) * 1000) + 800);
  const c1 = await J(pc, readClock);
  // Taken off the page (a view switch) and put back after the clock moved on:
  // it draws the time now at once, not the time it left with.
  // (Leaving the page sets state, so the card draws once while it is off it.)
  await J(pc, `(async () => { const c = window.__card; const host = c.parentNode; const wait = () => new Promise(r => setTimeout(r, 300));
    c.remove(); await wait(); await c.updateComplete;
    globalThis.__clockShift += 120000; host.appendChild(c); await wait(); await c.updateComplete; return 1; })()`);
  const c2 = await J(pc, readClock);
  check('…put back on the page two minutes later, it shows the time now at once, and its timer runs again',
    c2.clock === c2.want && c2.clock !== c1.clock && c2.timer, JSON.stringify([c1, c2]));
  const gone = await J(pc, `(() => { const c = window.__card; c.remove(); return c._clockTimeout != null || c._clockInterval != null; })()`);
  await pc.close();
  check('…a clock and a date in the language; the minute tick redraws the clock when the minute turns over, with no state push',
    c0.clock === c0.want && c0.date === c0.wantDate && c0.second >= 50 && c1.clock === c1.want && c1.clock !== c0.clock && c0.timer, JSON.stringify([c0, c1]));
  check('…the minute timer stops when the card leaves the page', gone === false, String(gone));

  // ── A free tile's buttons, warm–cool slider and stepper: what a press does ──
  // On entities on no device (the card discovers none of them): a dimmable light
  // with a white scale, a second light, a scene, a helper and a thermostat.
  {
    const ACT = { name: 'Stofa', free: true, root: { type: 'canvas', children: [
      { type: 'button', entity: 'light.stofa_loft', dim: true, at: at(1, 1, 4, 3) },
      { type: 'button', entity: 'scene.stofa_kvold', at: at(5, 1, 4, 3) },
      { type: 'button', entity: 'input_boolean.gestir', name: 'Gestir', at: at(9, 1, 4, 3) },
      { type: 'stepper', entity: 'climate.herbergi_ofn', at: at(1, 4, 12, 2) },
      { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(1, 6, 12, 1) },
      // Five columns, not six: a box twice as wide as high would be dimmed sideways.
      { type: 'button', entity: 'light.stofa_lampi', dim: true, at: at(1, 7, 5, 3) },
      { type: 'slider', of: 'color_temp', entity: 'light.stofa_rond', at: at(7, 7, 6, 1) },
      { type: 'button', entity: 'switch.eldhus_relay_switch_0', at: at(7, 8, 6, 2) },
    ] } };
    const ACT_CONFIG = { type: 'custom:ha-device-dashboard', designs: { stofa: ACT }, special_tiles: [{ design: 'stofa' }], device_styles: { pm1: { confirm_off: true } } };
    // The same controls in a Row and in a Column on a rows design: recorded
    // on their own, so a change to how a button, a named slider or a stepper
    // draws there shows.
    const ACT_ROWS = { name: 'Stofa í röðum', free: true, root: { type: 'column', style: { gap: 8 }, children: [
      { type: 'row', style: { gap: 8, align: 'center' }, children: [
        { type: 'button', entity: 'light.stofa_loft', dim: true },
        { type: 'slider', of: 'brightness', entity: 'light.stofa_lampi', name: 'Lampi', style: { grow: 1 } },
        { type: 'stepper', entity: 'climate.herbergi_ofn' }] },
      { type: 'column', style: { gap: 6 }, children: [
        { type: 'button', entity: 'scene.stofa_kvold' },
        { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', name: 'Hlýtt–kalt' },
        { type: 'stepper', entity: 'climate.herbergi_ofn' }] }] } };
    const pRows = await mount({ type: 'custom:ha-device-dashboard', designs: { rodun: ACT_ROWS }, special_tiles: [{ design: 'rodun' }] }, '/fake-act.json');
    await againstBaseline(pRows, 'free-controls-rows');
    await pRows.close();
    const actMount = async () => {
      const pp = await mount(ACT_CONFIG, '/fake-act.json');
      await pp.evaluate(`(() => { const r = window.__card.shadowRoot;
        window.__part = (path) => r.querySelector('.special-grid [data-p="' + path + '"]');
        window.__btn = (path) => { const el = window.__part(path); return el && { cls: el.className, word: el.querySelector('.dz-btn-word')?.textContent ?? null,
          pressed: el.getAttribute('aria-pressed'), fill: el.style.getPropertyValue('--dz-fill') }; };
        return 1; })()`);
      return pp;
    };
    const svc = (pp) => J(pp, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
    const centre = (pp, path) => J(pp, `window.__center(window.__part(${JSON.stringify(path)}))`);
    const mouse = (pp, type, xy, buttons) => pp.S('Input.dispatchMouseEvent', { type, x: xy.x, y: xy.y, button: 'left', buttons, clickCount: 1 });
    const LOFT = 'root.children.0', SCENE = 'root.children.1', GEST = 'root.children.2', STEP = 'root.children.3', KEL = 'root.children.4', LAMPI = 'root.children.5', ODD = 'root.children.6', RELAY = 'root.children.7';

    const pa = await actMount();
    const drawn = await J(pa, `(() => { const s = window.__part('${STEP}');
      return { loft: window.__btn('${LOFT}'), scene: window.__btn('${SCENE}'), gest: window.__btn('${GEST}'), tag: window.__part('${LOFT}').tagName,
        stepper: s && { role: s.getAttribute('role'), label: s.getAttribute('aria-label'), buttons: [...s.querySelectorAll('button')].map(b => b.getAttribute('aria-label')), val: s.querySelector('.dz-step-val')?.textContent },
        kel: (() => { const k = window.__part('${KEL}'); return k && { min: k.min, max: k.max, step: k.step, value: k.value, text: k.getAttribute('aria-valuetext') }; })() }; })()`);
    check('A free tile\'s buttons are <button>s with pressed states (none on a scene), the stepper a named group, the warm–cool slider at the light\'s kelvin',
      drawn.tag === 'BUTTON' && drawn.loft?.pressed === 'true' && drawn.loft.word === '50%' && drawn.loft.fill === '50%' && /\bdz-dim\b/.test(drawn.loft.cls)
      && drawn.scene?.pressed === null && drawn.gest?.pressed === 'false' && drawn.gest.word === 'Off'
      && drawn.stepper?.role === 'group' && drawn.stepper.label === 'Herbergi ofn' && JSON.stringify(drawn.stepper.buttons) === '["Lower Herbergi ofn","Raise Herbergi ofn"]' && drawn.stepper.val === '21.0°'
      && drawn.kel?.min === '0' && drawn.kel.max === '86' && drawn.kel.step === '1' && drawn.kel.value === '16' && drawn.kel.text === '3000 K', JSON.stringify(drawn));
    await click(pa, await centre(pa, LOFT));
    const tap1 = await svc(pa);
    const shown1 = await J(pa, `window.__btn('${LOFT}')`);
    check('…a tap on the light is one homeassistant.turn_off, and the button shows Off at once, before any state comes back',
      JSON.stringify(tap1) === JSON.stringify([['homeassistant', 'turn_off', { entity_id: 'light.stofa_loft' }]]) && shown1.word === 'Off' && shown1.pressed === 'false', JSON.stringify([tap1, shown1]));
    await sleep(4300);
    const back = await J(pa, `window.__card.updateComplete.then(() => window.__btn('${LOFT}'))`);
    check('…with no state coming back, the button returns to what Home Assistant says after 4 s', back.word === '50%' && back.pressed === 'true', JSON.stringify(back));
    await reset(pa);
    await click(pa, await centre(pa, SCENE));
    await click(pa, await centre(pa, GEST));
    const tap2 = await svc(pa);
    check('…a scene button is scene.turn_on; a helper\'s is homeassistant.turn_on', JSON.stringify(tap2) === JSON.stringify([
      ['scene', 'turn_on', { entity_id: 'scene.stofa_kvold' }], ['homeassistant', 'turn_on', { entity_id: 'input_boolean.gestir' }]]), JSON.stringify(tap2));
    // The state comes back: the pending value is dropped at once, not after 4 s.
    await pa.evaluate(`window.__push({ 'input_boolean.gestir': { state: 'on' } })`);
    const settled = await J(pa, `({ p: window.__card._designPending['input_boolean.gestir'] ?? null, b: window.__btn('${GEST}') })`);
    check('…when Home Assistant reports the new state, the pending value goes', settled.p === null && settled.b.word === 'On', JSON.stringify(settled));
    // A press that wanders before the hold is neither a tap nor a dim.
    await reset(pa);
    const lc = await centre(pa, LAMPI);
    await mouse(pa, 'mousePressed', lc, 1);
    for (let i = 1; i <= 4; i++) { await sleep(20); await mouse(pa, 'mouseMoved', { x: lc.x + i * 8, y: lc.y }, 1); }
    await mouse(pa, 'mouseReleased', { x: lc.x + 32, y: lc.y }, 0);
    await sleep(200);
    check('…a press that slides 32 px before 400 ms calls nothing', (await svc(pa)).length === 0, JSON.stringify(await svc(pa)));
    // Hold and drag up: light.turn_on with brightness_pct, a few at most, never a toggle.
    await reset(pa);
    await mouse(pa, 'mousePressed', lc, 1);
    await sleep(520);
    const heldLook = await J(pa, `window.__btn('${LAMPI}').cls`);
    const ys = [];
    for (let i = 1; i <= 12; i++) { await sleep(50); ys.push(lc.y - i * 4); await mouse(pa, 'mouseMoved', { x: lc.x, y: lc.y - i * 4 }, 1); }
    const during = await J(pa, `window.__btn('${LAMPI}')`);
    await mouse(pa, 'mouseReleased', { x: lc.x, y: lc.y - 48 }, 0);
    await sleep(300);
    const dimCalls = await svc(pa);
    const after = await J(pa, `window.__btn('${LAMPI}')`);
    const h = await J(pa, `window.__part('${LAMPI}').clientHeight`);
    const want = Math.max(1, Math.min(100, Math.round(1 + 48 / Math.max(60, h) * 100)));
    check('…held 400 ms the lamp turns held; dragged 48 px up it sends light.turn_on brightness_pct a few times (200 ms apart), ending at the drag\'s value, no toggle',
      /\bdz-held\b/.test(heldLook) && dimCalls.length >= 2 && dimCalls.length <= 5 && dimCalls.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === 'light.stofa_lampi' && Number.isInteger(c[2].brightness_pct))
      && dimCalls.at(-1)[2].brightness_pct === want && during.word === `${want}%` && !/\bdz-held\b/.test(after.cls) && after.word === `${want}%`,
      JSON.stringify({ heldLook, dimCalls, during, after, want, h }));
    // Keyboard: Enter and Space on a button, arrows on a dimming one, the stepper, the slider.
    await reset(pa);
    const keys = async (path, ...ks) => {
      await pa.evaluate(`(window.__part(${JSON.stringify(path)}).focus(), 1)`);
      for (const k of ks) {
        const def = { Enter: ['Enter', 13, '\r'], ' ': ['Space', 32, ' '], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowRight: ['ArrowRight', 39], ArrowLeft: ['ArrowLeft', 37] }[k];
        await pa.S('Input.dispatchKeyEvent', { type: def[2] ? 'keyDown' : 'rawKeyDown', key: k, code: def[0], windowsVirtualKeyCode: def[1], ...(def[2] ? { text: def[2] } : {}) });
        await pa.S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: def[0], windowsVirtualKeyCode: def[1] });
        await sleep(120);
      }
    };
    await keys(SCENE, 'Enter', ' ');
    const kb1 = await svc(pa);
    await reset(pa);
    await keys(LOFT, 'ArrowUp');
    const kb2 = await svc(pa);
    await reset(pa);
    await pa.evaluate(`(window.__part('${STEP}').querySelectorAll('button')[1].focus(), 1)`);
    await click(pa, await J(pa, `window.__center(window.__part('${STEP}').querySelectorAll('button')[1])`));
    const st1 = await svc(pa);
    const stVal = await J(pa, `window.__part('${STEP}').querySelector('.dz-step-val').textContent`);
    await reset(pa);
    await pa.evaluate(`(window.__part('${STEP}').querySelectorAll('button')[0].focus(), 1)`);
    for (const k of ['ArrowDown', 'ArrowDown']) {
      await pa.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: 40 });
      await pa.S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: 40 });
      await sleep(150);
    }
    const st2 = await svc(pa);
    check('…by keyboard: Enter and Space press a button (one call each); an arrow dims a dimming button by 10',
      JSON.stringify(kb1) === JSON.stringify([['scene', 'turn_on', { entity_id: 'scene.stofa_kvold' }], ['scene', 'turn_on', { entity_id: 'scene.stofa_kvold' }]])
      && JSON.stringify(kb2) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_loft', brightness_pct: 60 }]]), JSON.stringify([kb1, kb2]));
    check('…the stepper: + is one climate.set_temperature half a degree up, shown at once; arrow keys step from what it shows',
      JSON.stringify(st1) === JSON.stringify([['climate', 'set_temperature', { entity_id: 'climate.herbergi_ofn', temperature: 21.5 }]]) && stVal === '21.5°'
      && JSON.stringify(st2.map(c => c[2].temperature)) === '[21,20.5]', JSON.stringify([st1, stVal, st2]));
    await reset(pa);
    await keys(KEL, 'ArrowRight', 'ArrowRight');
    const kk = await svc(pa);
    await reset(pa);
    // A mouse drag along the slider: kelvin in steps of 50, sent at most every 200 ms, the last one sent.
    const kr = await J(pa, `(() => { const r = window.__part('${KEL}').getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`);
    await mouse(pa, 'mousePressed', { x: kr.x + kr.w * 0.2, y: kr.y }, 1);
    for (let i = 1; i <= 15; i++) { await sleep(30); await mouse(pa, 'mouseMoved', { x: kr.x + kr.w * (0.2 + i * 0.04), y: kr.y }, 1); }
    await mouse(pa, 'mouseReleased', { x: kr.x + kr.w * 0.8, y: kr.y }, 0);
    await sleep(300);
    const kd = await svc(pa);
    const kv = await J(pa, `parseInt(window.__part('${KEL}').getAttribute('aria-valuetext'))`);
    check('…the warm–cool slider: arrow keys send light.turn_on color_temp_kelvin 50 at a time; a drag sends a few, each a multiple of 50, the last the slider\'s',
      JSON.stringify(kk.map(c => [c[0], c[1], c[2].color_temp_kelvin])) === JSON.stringify([['light', 'turn_on', 3050], ['light', 'turn_on', 3100]])
      && kd.length >= 2 && kd.length < 15 && kd.every(c => c[0] === 'light' && c[2].color_temp_kelvin % 50 === 0 && c[2].color_temp_kelvin >= 2200 && c[2].color_temp_kelvin <= 6500)
      && kd.at(-1)[2].color_temp_kelvin === kv, JSON.stringify([kk, kd, kv]));
    // A kelvin asked for stays while an unrelated entity changes: only the light's own answer (or 4 s) ends it.
    await sleep(4500);
    await reset(pa);
    await keys(KEL, 'ArrowLeft');
    const kAsk = await J(pa, `({ v: window.__part('${KEL}').getAttribute('aria-valuetext'), p: window.__card._designPending['light.stofa_loft'] ?? null })`);
    await pa.evaluate(`window.__push({ 'input_boolean.gestir': { state: 'off' } })`);
    const kKept = await J(pa, `({ v: window.__part('${KEL}').getAttribute('aria-valuetext'), p: window.__card._designPending['light.stofa_loft'] ?? null })`);
    check('…a kelvin asked for stays over an unrelated push (Home Assistant has not answered it)',
      kAsk.p?.kelvin !== undefined && kKept.p?.kelvin === kAsk.p.kelvin && kKept.v === kAsk.v && kKept.v !== '3000 K', JSON.stringify([kAsk, kKept]));
    // A light whose white range is not on the 50s: stops on multiples of 50, both ends reachable.
    await sleep(4500);
    await reset(pa);
    await keys(ODD, 'ArrowRight');
    await pa.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 });
    await pa.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'End', code: 'End', windowsVirtualKeyCode: 35 });
    await sleep(300);
    await pa.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 });
    await pa.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 });
    await sleep(300);
    const oddCalls = (await svc(pa)).map(c => c[2].color_temp_kelvin);
    check('…on a 2202–6535 K light the slider sends 3050 from 3002 K, then its two ends, 6535 and 2202',
      JSON.stringify(oddCalls) === '[3050,6535,2202]', JSON.stringify(oddCalls));
    // A key held down on a dimming button: a few calls, the last the value it ended on.
    await sleep(4500);
    await reset(pa);
    await pa.evaluate(`(window.__part('${LOFT}').focus(), 1)`);
    for (let i = 0; i < 10; i++) {
      await pa.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, autoRepeat: i > 0 });
      await sleep(30);
    }
    await pa.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
    await sleep(400);
    const rep = (await svc(pa)).map(c => c[2].brightness_pct);
    check('…ArrowUp held on a dimming button (10 repeats in 300 ms) sends at most 3 calls, the last 100',
      rep.length >= 1 && rep.length <= 3 && rep.at(-1) === 100, JSON.stringify(rep));
    // The held look ends however the press ends: the card turned inert mid-press, or taken off the page mid-press.
    await sleep(4500);
    await reset(pa);
    const lc2 = await centre(pa, LAMPI);
    await mouse(pa, 'mousePressed', lc2, 1);
    await sleep(550);
    const wasHeld = await J(pa, `window.__btn('${LAMPI}').cls`);
    await pa.evaluate(`(window.__card.inert = true, 1)`);
    await mouse(pa, 'mouseMoved', { x: lc2.x, y: lc2.y - 20 }, 1);
    await mouse(pa, 'mouseReleased', { x: lc2.x, y: lc2.y - 20 }, 0);
    await sleep(200);
    const inertEnd = await J(pa, `window.__card.updateComplete.then(() => ({ cls: window.__btn('${LAMPI}').cls, p: window.__card._designPending, calls: window.__calls.filter(c => c.kind === 'service').length }))`);
    await pa.evaluate(`(window.__card.inert = false, 1)`);
    check('…a dimming button held, then the card made inert, then let go: the held look and every pending value are gone, nothing called',
      /\bdz-held\b/.test(wasHeld) && !/\bdz-held\b/.test(inertEnd.cls) && JSON.stringify(inertEnd.p) === '{}' && inertEnd.calls === 0, JSON.stringify([wasHeld, inertEnd]));
    await reset(pa);
    await click(pa, await centre(pa, LOFT));
    const inertPend = await J(pa, `(async () => { const before = Object.keys(window.__card._designPending); window.__card.inert = true;
      await new Promise(r => setTimeout(r, 100)); await window.__card.updateComplete; const after = window.__card._designPending;
      window.__card.inert = false; return { before, after, word: window.__btn('${LOFT}').word }; })()`);
    check('…a card turning inert drops what was pending at once (the button shows Home Assistant\'s state again)',
      JSON.stringify(inertPend.before) === '["light.stofa_loft"]' && JSON.stringify(inertPend.after) === '{}' && inertPend.word === '50%', JSON.stringify(inertPend));
    await sleep(300);
    await reset(pa);
    await mouse(pa, 'mousePressed', lc2, 1);
    await sleep(100);
    await pa.evaluate(`(() => { const c = window.__card; window.__host = c.parentNode; c.remove(); return 1; })()`);
    await sleep(100);
    await pa.evaluate(`(window.__host.appendChild(window.__card), 1)`);
    await sleep(600);
    await mouse(pa, 'mouseReleased', lc2, 0);
    await sleep(200);
    const back1 = await J(pa, `window.__card.updateComplete.then(() => ({ cls: window.__btn('${LAMPI}').cls, p: window.__card._designPending }))`);
    // …and taken off, let go while off the page, put back after the hold's time.
    await mouse(pa, 'mousePressed', lc2, 1);
    await sleep(100);
    await pa.evaluate(`(() => { const c = window.__card; window.__host = c.parentNode; c.remove(); return 1; })()`);
    await sleep(100);
    await mouse(pa, 'mouseReleased', lc2, 0);
    await sleep(500);
    await pa.evaluate(`(window.__host.appendChild(window.__card), 1)`);
    await sleep(300);
    const back2 = await J(pa, `window.__card.updateComplete.then(() => ({ cls: window.__btn('${LAMPI}').cls, p: window.__card._designPending }))`);
    await reset(pa);
    await click(pa, await centre(pa, LAMPI));
    const after2 = await svc(pa);
    check('…a press when the card is taken off the page and put back: no held look stays, and the next tap presses the button',
      !/\bdz-held\b/.test(back1.cls) && !back1.p['light.stofa_lampi']?.held && !/\bdz-held\b/.test(back2.cls) && !back2.p['light.stofa_lampi']?.held
      && JSON.stringify(after2) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'light.stofa_lampi' }]]), JSON.stringify([back1, back2, after2]));
    // confirm_off on the device a free tile's button switches: the card asks first, as its own toggle does.
    await sleep(4500);
    await reset(pa);
    await click(pa, await centre(pa, RELAY));
    const asked = await J(pa, `({ calls: window.__calls.filter(c => c.kind === 'service').length, box: !!window.__card.shadowRoot.querySelector('.cf-box'),
      title: window.__card.shadowRoot.querySelector('.cf-title')?.textContent ?? null })`);
    // A deliberate press on the prompt: a new press, so it acts however soon.
    await sleep(100);
    if (asked.box) await click(pa, await J(pa, `window.__center(window.__card.shadowRoot.querySelector('.cf-go'))`));
    const confirmed = await J(pa, `window.__card.updateComplete.then(() => ({ calls: window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data]),
      box: !!window.__card.shadowRoot.querySelector('.cf-box'), word: window.__btn('${RELAY}').word }))`);
    await reset(pa);
    await click(pa, await centre(pa, RELAY));
    const turnOn = await svc(pa);
    check('…confirm_off on Eldhús relay: its free-tile button asks before turning it off (no call), Turn off makes the one call and shows Off; turning it on asks nothing',
      asked.calls === 0 && asked.box && /Eldhús relay/.test(asked.title ?? '')
      && JSON.stringify(confirmed.calls) === JSON.stringify([['homeassistant', 'turn_off', { entity_id: 'switch.eldhus_relay_switch_0' }]]) && !confirmed.box && confirmed.word === 'Off'
      && JSON.stringify(turnOn) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'switch.eldhus_relay_switch_0' }]]), JSON.stringify([asked, confirmed, turnOn]));
    // Inert: real and scripted presses call nothing (once what was asked above has run out).
    await sleep(4500);
    await reset(pa);
    await pa.evaluate(`(window.__card.inert = true, 1)`);
    await click(pa, await centre(pa, GEST));
    await pa.evaluate(`(() => { window.__part('${GEST}').click(); window.__part('${STEP}').querySelectorAll('button')[1].click();
      const k = window.__part('${KEL}'); k.value = '4000'; k.dispatchEvent(new Event('input', { bubbles: true })); k.dispatchEvent(new Event('change', { bubbles: true }));
      const b = window.__part('${LAMPI}'); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); return 1; })()`);
    await sleep(600);
    const inertCalls = await J(pa, `({ calls: window.__calls.filter(c => c.kind === 'service'), pending: Object.keys(window.__card._designPending) })`);
    check('…an inert card calls nothing and shows nothing pending, from real or scripted presses, keys and slider changes',
      inertCalls.calls.length === 0 && inertCalls.pending.length === 0, JSON.stringify(inertCalls));
    await pa.close();

    // Touch: a quick swipe over a button scrolls the page and presses nothing; a
    // hold then a drag dims, and the page does not move.
    const pt = await actMount();
    await pt.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await pt.evaluate(`(() => { const s = document.createElement('div'); s.style.height = '3000px'; document.body.appendChild(s); window.scrollTo(0, 0); return 1; })()`);
    const touch = async (type, pts) => pt.S('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y })) });
    const tc = await J(pt, `window.__center(window.__part('${LAMPI}'))`);
    await touch('touchStart', [tc]);
    for (let i = 1; i <= 8; i++) { await sleep(16); await touch('touchMove', [{ x: tc.x, y: tc.y - i * 15 }]); }
    await touch('touchEnd', []);
    await sleep(500);
    const swipe = await J(pt, `({ y: window.scrollY, calls: window.__calls.filter(c => c.kind === 'service').length })`);
    await pt.evaluate(`(window.scrollTo(0, 0), 1)`);
    await sleep(200);
    await reset(pt);
    const tc2 = await J(pt, `window.__center(window.__part('${LAMPI}'))`);
    await touch('touchStart', [tc2]);
    await sleep(550);
    for (let i = 1; i <= 10; i++) { await sleep(40); await touch('touchMove', [{ x: tc2.x, y: tc2.y - i * 5 }]); }
    await touch('touchEnd', []);
    await sleep(400);
    const holdDrag = await J(pt, `({ y: window.scrollY, calls: window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data.brightness_pct ?? null]) })`);
    // A slow touch press on a button that does not dim, with no click after it
    // (Android sends none after a long press): pressed once, when the finger lifts.
    await reset(pt);
    await pt.evaluate(`(async () => { const b = window.__part('${GEST}'); const c = window.__center(b);
      const ev = (t) => b.dispatchEvent(new PointerEvent(t, { pointerId: 42, pointerType: 'touch', isPrimary: true, clientX: c.x, clientY: c.y, bubbles: true, cancelable: true }));
      ev('pointerdown'); await new Promise(r => setTimeout(r, 900)); ev('pointerup'); return 1; })()`);
    await sleep(200);
    const slowFree = await svc(pt);
    await pt.close();
    check('…by touch: a 900 ms press on a free tile\'s helper button with no click after it switches it once',
      JSON.stringify(slowFree) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'input_boolean.gestir' }]]), JSON.stringify(slowFree));
    check('…by touch: a quick swipe over a dimming button scrolls the page and calls nothing', swipe.y > 0 && swipe.calls === 0, JSON.stringify(swipe));
    check('…by touch: held, then dragged up 50 px, it dims (light.turn_on brightness_pct only) and the page stays put',
      holdDrag.y === 0 && holdDrag.calls.length >= 1 && holdDrag.calls.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2] > 1), JSON.stringify(holdDrag));

    // A wide dimming button on a free tile, on a page that scrolls both ways: a
    // quick swipe still scrolls; held, a sideways drag dims, the page stays put
    // and no touchmove reaches the page.
    const WIDE_FREE = { type: 'custom:ha-device-dashboard', special_tiles: [{ design: 'breidur' }], designs: { breidur: { name: 'Stofa', free: true, root: { type: 'canvas', children: [
      { type: 'button', entity: 'light.stofa_lampi', dim: true, at: at(1, 1, 12, 2) }] } } } };
    const pw = await mount(WIDE_FREE, '/fake-act.json');
    await pw.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await pw.evaluate(`(() => { const s = document.createElement('div'); s.style.cssText = 'height:3000px;width:3000px'; document.body.appendChild(s); window.scrollTo(0, 0);
      window.__wb = window.__card.shadowRoot.querySelector('.special-grid [data-p="root.children.0"]'); window.__seen = 0;
      window.addEventListener('touchmove', () => { window.__seen++; }, { passive: true }); return 1; })()`);
    const wtouch = async (type, pts) => pw.S('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y })) });
    const wb = await J(pw, `(() => { const r = window.__wb.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()`);
    const wc = { x: wb.l + wb.w * 0.25, y: wb.t + wb.h / 2 };
    await wtouch('touchStart', [wc]);
    for (let i = 1; i <= 8; i++) { await sleep(16); await wtouch('touchMove', [{ x: wc.x, y: wc.y - i * 15 }]); }
    await wtouch('touchEnd', []);
    await sleep(500);
    const wSwipe = await J(pw, `({ y: window.scrollY, calls: window.__calls.filter(c => c.kind === 'service').length })`);
    await pw.evaluate(`(window.scrollTo(0, 0), window.__calls.length = 0, 1)`);
    await sleep(300);
    const wc2 = await J(pw, `(() => { const r = window.__wb.getBoundingClientRect(); return { x: r.left + r.width * 0.25, y: r.top + r.height / 2 }; })()`);
    await wtouch('touchStart', [wc2]);
    await sleep(550);
    await pw.evaluate(`(window.__seen = 0, 1)`);
    for (let i = 1; i <= 10; i++) { await sleep(40); await wtouch('touchMove', [{ x: wc2.x + i * 8, y: wc2.y + (i % 2 ? 3 : -3) }]); }
    await wtouch('touchEnd', []);
    await sleep(400);
    const wHeld = await J(pw, `({ x: window.scrollX, y: window.scrollY, seen: window.__seen, calls: window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data.brightness_pct ?? null]) })`);
    await pw.close();
    check('…a wide dimming button on a free tile: a quick swipe over it still scrolls the page and calls nothing', wSwipe.y > 0 && wSwipe.calls === 0, JSON.stringify(wSwipe));
    check('…held, then dragged 80 px sideways, it dims (light.turn_on brightness_pct only); the page scrolls neither way and sees no touchmove',
      wb.w >= 2 * wb.h && wHeld.x === 0 && wHeld.y === 0 && wHeld.seen === 0 && wHeld.calls.length >= 1 && wHeld.calls.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2] > 1),
      JSON.stringify({ wb, wHeld }));
  }

  // ── The panel card (custom:hdd-room-panel): a panel design on a wall display ──
  // The real card from the bundle under test, on a page the display's size with
  // the card at its top, so its box is the window's height. The fleet is
  // invented; every call goes to the spy.
  {
    const PANEL_TYP = { type: 'custom:hdd-room-panel', title: 'Stofa', temperature: 'sensor.stofa_hiti', humidity: 'sensor.stofa_raki',
      lights: [
        { entity: 'light.stofa_loft', name: 'Loft', power: 'sensor.stofa_loft_afl', color_temp: true,
          scenes: [{ entity: 'scene.stofa_kvold', name: 'Kvöld', icon: 'mdi:weather-night' }, 'scene.stofa_lestur'] },
        'light.stofa_lampi', { entity: 'light.stofa_veggljos', name: 'Veggljós' }, { entity: 'switch.stofa_seria', icon: 'mdi:string-lights' }],
      heating: [{ entity: 'switch.stofa_golfhiti', name: 'Gólfhiti', power: ['sensor.stofa_golfhiti_afl', 'sensor.stofa_loft_afl'] }, 'climate.stofa_ofn'] };
    const PANEL_MOUNT = (config, fleetUrl) => `(async () => {
      const snap = await (await fetch(${JSON.stringify(fleetUrl)})).json();
      window.__calls = [];
      const hass = { ...snap, callService: (domain, service, data) => { window.__calls.push({ kind: 'service', domain, service, data }); return Promise.resolve(); } };
      window.__hass = hass;
      const host = document.getElementById('host'); host.style.cssText = 'width:464px;padding:0';
      await customElements.whenDefined('hdd-room-panel');
      const card = document.createElement('hdd-room-panel');
      window.__card = card; card.__renders = 0;
      const render = card.render.bind(card); card.render = () => { card.__renders++; return render(); };
      let threw = null;
      try { card.setConfig(${JSON.stringify(config)}); } catch (e) { threw = String(e.message); }
      card.hass = hass;
      host.appendChild(card);
      await card.updateComplete; await new Promise(r => setTimeout(r, 750)); await card.updateComplete;
      window.__calls.length = 0;
      window.__push = async (changes) => {
        const states = { ...window.__hass.states };
        for (const [id, c] of Object.entries(changes)) states[id] = { ...states[id], ...(c.state !== undefined ? { state: c.state } : {}), attributes: { ...states[id]?.attributes, ...(c.attributes ?? {}) } };
        window.__hass = { ...window.__hass, states }; card.hass = window.__hass;
        await new Promise(r => setTimeout(r, 60)); await card.updateComplete;
      };
      const r = card.shadowRoot;
      window.__part = (path) => r.querySelector('[data-p="' + path + '"]');
      window.__cell = (path, i) => window.__part(path)?.querySelectorAll(':scope > .dz-cv-cell')[i]?.firstElementChild;
      window.__center = (el) => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      return threw;
    })()`;
    // `icons`: a stand-in ha-icon, a square of --mdc-icon-size in its colour, so an
    // icon's size and colour can be measured (the page has no Home Assistant).
    const ICON_STAND_IN = `customElements.define('ha-icon', class extends HTMLElement {
      connectedCallback() { Object.assign(this.style, { display: 'inline-block', width: 'var(--mdc-icon-size, 24px)', height: 'var(--mdc-icon-size, 24px)',
        background: 'currentColor', borderRadius: '30%', flex: 'none' }); } });`;
    const panelPage = async (config, { w = 464, h = 404, fleet = '/fake-panel.json', bundle = 'branch', also = '', icons = false } = {}) => {
      const p = await b.page();
      await p.S('Page.addScriptToEvaluateOnNewDocument', { source: INIT + (icons ? ';\n' + ICON_STAND_IN : '') });
      await p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
      await p.S('Page.navigate', { url: `http://127.0.0.1:${port}/?b=${bundle}${also ? `&also=${also}` : ''}` });
      await sleep(800);
      p.threw = await p.evaluate(PANEL_MOUNT(config, fleet));
      return p;
    };
    const svc = (p) => J(p, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
    const clear = (p) => p.evaluate(`(window.__calls.length = 0, 1)`);
    const mouseP = (p, type, xy, buttons) => p.S('Input.dispatchMouseEvent', { type, x: xy.x, y: xy.y, button: 'left', buttons, clickCount: 1 });
    const keyP = async (p, k) => {
      const code = { ArrowUp: 38, ArrowDown: 40, ArrowRight: 39, ArrowLeft: 37 }[k];
      await p.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code });
      await p.S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
      await sleep(150);
    };
    /** The box, every part, and whatever is cut or scrolls. */
    const geometry = (p) => J(p, `(() => { const r = window.__card.shadowRoot; const panel = r.querySelector('.panel');
      const R = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
      const box = R(panel);
      // Each placed part by its box on the canvas (its element can be smaller).
      const parts = [...r.querySelectorAll('[data-p]')].filter(el => /^root\\.children\\.\\d+$/.test(el.dataset.p))
        .map(el => ({ p: el.dataset.p, ...R(el.closest('.dz-cv-item') ?? el) }));
      const inside = (a, o) => a.l >= o.l - .5 && a.r <= o.r + .5 && a.t >= o.t - .5 && a.b <= o.b + .5;
      const cut = [];
      for (const el of r.querySelectorAll('.dz-btn-name, .dz-btn-word, .dz-step-val, .dz-step-now, .dz-text, .dz-value, .dz-btn-icon, .dz-step-btn, .dz-kelvin')) {
        const holder = el.closest('.dz-cv-cell, .dz-cv-item');
        const b = R(el);
        if (!b.w && !b.h) continue;
        if (el.scrollWidth > el.clientWidth + 1 || (holder && !inside(b, R(holder))) || !inside(b, box)) cut.push([el.className, el.textContent.trim(), b, holder && R(holder)]);
      }
      return { box, vh: innerHeight, scroll: [panel.scrollHeight - panel.clientHeight, document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth],
        outside: parts.filter(q => !inside(q, box)).map(q => q.p), parts: parts.map(q => [q.p, Math.round(q.t), Math.round(q.l)]), cut,
        text: panel.textContent.replace(/\\s+/g, ' ').trim() }; })()`);
    const shot = async (p, v) => {
      const name = opt('--panel-shot');
      if (!name) return;
      const { data } = await p.S('Page.captureScreenshot', { format: 'png' });
      writeFileSync(name.replace('{v}', v), Buffer.from(data, 'base64'));
    };
    // --pages-shot <dir>: the pages section's two screens, saved there.
    const shot2 = async (p, file) => {
      const dir = opt('--pages-shot');
      if (!dir) return;
      const { data } = await p.S('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(dir, file), Buffer.from(data, 'base64'));
    };
    const fits = (g) => Math.abs(g.box.h - g.vh) < 1 && !g.outside.length && g.scroll.every(s => s <= 1) && !g.cut.length;

    // #89's config, unchanged, at both screen heights.
    const ORDER = ['root.children.0', 'root.children.1', 'root.children.2', 'root.children.3', 'root.children.4', 'root.children.5'];
    for (const h of [404, 348]) {
      const p = await panelPage(PANEL_TYP, { h });
      const g = await geometry(p);
      await shot(p, `-464x${h}`);
      const tops = g.parts.map(q => q[1]);
      const ordered = JSON.stringify(g.parts.map(q => q[0])) === JSON.stringify(ORDER)
        && tops.every((t, i, a) => i === 0 || t > a[i - 1]);
      check(`Panel card, #89's config at 464 × ${h}: the box is the window's height, every part inside it, nothing scrolls or is cut, in #89's order (header, lights, scenes, warm–cool, heating)`,
        !p.threw && fits(g) && ordered, JSON.stringify({ threw: p.threw, box: g.box, vh: g.vh, scroll: g.scroll, outside: g.outside, parts: g.parts, cut: g.cut.slice(0, 4) }));
      check(`…at ${h}: the title, 21.4°, 45%, 1213 W (12.5 W and 1.2 kW) as #89 wrote them, the lights by their names, both scenes, the heating rows`,
        ['Stofa', '21.4°', '45%', '1213 W', 'Loft', 'Stofa lampi', 'Veggljós', 'Stofa sería', 'Kvöld', 'Stofa lestur', 'Gólfhiti', 'Stofa ofn'].every(s => g.text.includes(s)), g.text);
      await p.close();
    }

    // The card's own editor, and #89's config converted by it.
    {
      const p = await panelPage(PANEL_TYP);
      const conv = await J(p, `(async () => { const ed = customElements.get('hdd-room-panel').getConfigElement();
        const tag = ed.tagName.toLowerCase(); const got = [];
        ed.addEventListener('config-changed', (e) => got.push(e.detail.config));
        ed.hass = window.__hass; ed.setConfig(${JSON.stringify(PANEL_TYP)});
        ed.style.display = 'none'; document.body.appendChild(ed); await ed.updateComplete;
        ed.shadowRoot.querySelector('.convert').click(); await ed.updateComplete;
        ed.shadowRoot.querySelector('.confirm-convert').click(); await ed.updateComplete;
        ed.remove();
        return { tag, n: got.length, config: got[0] ?? null,
          html: window.__card.shadowRoot.querySelector('.panel')?.innerHTML.replace(/<!--[^>]*-->/g, '') ?? '' }; })()`);
      await p.close();
      check('Panel card: getConfigElement() is its own editor, hdd-room-panel-editor', conv.tag === 'hdd-room-panel-editor', conv.tag);
      const c = conv.config;
      check('…the editor converts #89\'s config in one config-changed: type, design, fill, no old keys',
        conv.n === 1 && !!c && JSON.stringify(Object.keys(c)) === '["type","design","fill"]' && c.design?.panel === true, JSON.stringify(c).slice(0, 300));
      for (const h of [404, 348]) {
        const q = await panelPage(c ?? {}, { h });
        const g = await geometry(q);
        const html = await J(q, `window.__card.shadowRoot.querySelector('.panel')?.innerHTML.replace(/<!--[^>]*-->/g, '') ?? ''`);
        const o = await panelPage(PANEL_TYP, { h });
        const go = await geometry(o);
        const htmlOld = await J(o, `window.__card.shadowRoot.querySelector('.panel')?.innerHTML.replace(/<!--[^>]*-->/g, '') ?? ''`);
        check(`…the converted config at 464 × ${h} draws as #89's config does: the same markup, parts in the same places, the same text, fitting`,
          !q.threw && html === htmlOld && html.length > 100 && JSON.stringify(g.parts) === JSON.stringify(go.parts) && g.text === go.text && fits(g),
          JSON.stringify({ threw: q.threw, same: html === htmlOld, parts: [g.parts, go.parts], text: [g.text, go.text] }).slice(0, 600));
        await q.close(); await o.close();
      }
    }

    // The same gestures make the same calls as #89.
    {
      const p = await panelPage(PANEL_TYP);
      const LIGHTS = 'root.children.1', SCENES = 'root.children.2', STRIP = 'root.children.3', HEAT = 'root.children.4', OFN = 'root.children.5';
      await click(p, await J(p, `window.__center(window.__cell('${LIGHTS}', 1))`));
      const tap = await svc(p);
      const tapWord = await J(p, `window.__cell('${LIGHTS}', 1).querySelector('.dz-btn-word').textContent`);
      await clear(p);
      const lc = await J(p, `window.__center(window.__cell('${LIGHTS}', 0))`);
      const lr = await J(p, `(() => { const r = window.__cell('${LIGHTS}', 0).getBoundingClientRect(); return [r.width, r.height]; })()`);
      await mouseP(p, 'mousePressed', lc, 1);
      await sleep(520);
      // Four lights' cells are wide and short (about 222 × 47): dragged sideways.
      for (let i = 1; i <= 10; i++) { await sleep(50); await mouseP(p, 'mouseMoved', { x: lc.x + i * 4, y: lc.y }, 1); }
      await mouseP(p, 'mouseReleased', { x: lc.x + 40, y: lc.y }, 0);
      await sleep(300);
      const dim = await svc(p);
      await clear(p);
      await click(p, await J(p, `window.__center(window.__cell('${SCENES}', 0))`));
      const scene = await svc(p);
      await clear(p);
      await p.evaluate(`(window.__part('${STRIP}').focus(), 1)`);
      await keyP(p, 'ArrowRight');
      const strip = await svc(p);
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${HEAT}'))`));
      const heat = await svc(p);
      await clear(p);
      const plus = await J(p, `window.__center(window.__part('${OFN}').querySelectorAll('button')[1])`);
      const minus = await J(p, `window.__center(window.__part('${OFN}').querySelectorAll('button')[0])`);
      await click(p, plus);
      await sleep(300);
      await click(p, minus);
      await sleep(300);
      const step = await svc(p);
      check('Panel card, gestures: a tap on an unlit light is homeassistant.turn_on, shown at once', JSON.stringify(tap) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'light.stofa_lampi' }]]) && tapWord === 'On', JSON.stringify([tap, tapWord]));
      check('…held and dragged right (its cell is over twice as wide as high), a light dims (light.turn_on brightness_pct, no toggle)', lr[0] >= 2 * lr[1] && dim.length >= 1 && dim.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === 'light.stofa_loft' && Number.isInteger(c[2].brightness_pct)), JSON.stringify({ dim, lr }));
      check('…a scene button is scene.turn_on; the warm–cool strip sends light.turn_on color_temp_kelvin; a heating switch is homeassistant.turn_off',
        JSON.stringify(scene) === JSON.stringify([['scene', 'turn_on', { entity_id: 'scene.stofa_kvold' }]])
        && strip.length === 1 && strip[0][0] === 'light' && strip[0][2].entity_id === 'light.stofa_loft' && strip[0][2].color_temp_kelvin === 3050
        && JSON.stringify(heat) === JSON.stringify([['homeassistant', 'turn_off', { entity_id: 'switch.stofa_golfhiti' }]]), JSON.stringify([scene, strip, heat]));
      check('…a thermostat\'s + then − set 21.5 then 21', JSON.stringify(step.map(c => [c[0], c[1], c[2].temperature])) === JSON.stringify([['climate', 'set_temperature', 21.5], ['climate', 'set_temperature', 21]]), JSON.stringify(step));

      // A slow press on a button that does not dim acts when the finger lifts, as
      // #89 did: Android sends no click after a long press. The click that may
      // follow is not a second press, and Enter presses it once.
      await sleep(4500);
      await clear(p);
      await p.evaluate(`(async () => { const b = window.__part('${HEAT}'); const c = window.__center(b);
        const ev = (t) => b.dispatchEvent(new PointerEvent(t, { pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: c.x, clientY: c.y, bubbles: true, cancelable: true }));
        ev('pointerdown'); await new Promise(r => setTimeout(r, 900)); ev('pointerup'); return 1; })()`);
      await sleep(200);
      const slow = await svc(p);
      await sleep(4500);
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${HEAT}'))`));
      await sleep(300);
      const once = await svc(p);
      await sleep(4500);
      await clear(p);
      await p.evaluate(`(window.__part('${HEAT}').focus(), 1)`);
      await p.S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await p.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await sleep(300);
      const enter = await svc(p);
      const OFF = JSON.stringify([['homeassistant', 'turn_off', { entity_id: 'switch.stofa_golfhiti' }]]);
      check('…a 900 ms touch press on the heating switch with no click after it (as Android sends none) switches it once; a mouse click once, not twice; Enter once',
        JSON.stringify(slow) === OFF && JSON.stringify(once) === OFF && JSON.stringify(enter) === OFF, JSON.stringify({ slow, once, enter }));

      // Redraws: only for what it shows (once what the presses asked for has expired).
      await sleep(4500);
      const before = await J(p, `window.__card.__renders`);
      await p.evaluate(`window.__push({ 'sensor.stofa_ovidkomandi': { state: '7' } })`);
      const unrelated = await J(p, `window.__card.__renders`);
      await p.evaluate(`window.__push({ 'sensor.stofa_hiti': { state: '22.04' } })`);
      const related = await J(p, `({ n: window.__card.__renders, t: window.__card.shadowRoot.textContent.includes('22.0°') })`);
      check('…a push changing nothing it shows draws nothing; one changing its temperature draws it at once', unrelated === before && related.n === before + 1 && related.t, JSON.stringify({ before, unrelated, related }));

      // Inert: nothing calls, nothing kept.
      await clear(p);
      await click(p, await J(p, `window.__center(window.__cell('${LIGHTS}', 2))`));
      // What the press asked for is pending before the card turns inert, or "dropped" would prove nothing.
      const pendingBefore = await J(p, `Object.keys(window.__card._pending)`);
      await p.evaluate(`(window.__card.inert = true, 1)`);
      await sleep(100);
      const pendingGone = await J(p, `Object.keys(window.__card._pending).length`);
      await clear(p);
      await p.evaluate(`(() => { const r = window.__card.shadowRoot;
        window.__cell('${LIGHTS}', 0).click(); window.__cell('${SCENES}', 0).click();
        window.__part('${OFN}').querySelectorAll('button')[1].click(); return 1; })()`);
      await sleep(300);
      check('…turned inert, what a press asked for (one light, pending before) is dropped, and scripted presses call nothing',
        pendingBefore.length === 1 && pendingGone === 0 && (await svc(p)).length === 0, JSON.stringify({ pendingBefore, pendingGone, calls: await svc(p) }));
      await p.close();
    }

    // The box: an explicit height, and a window that changes size.
    {
      const p = await panelPage({ ...PANEL_TYP, height: 300 });
      const g1 = await geometry(p);
      await p.close();
      const q = await panelPage(PANEL_TYP);
      await q.S('Emulation.setDeviceMetricsOverride', { width: 464, height: 348, deviceScaleFactor: 2, mobile: false });
      await sleep(400);
      const g2 = await geometry(q);
      await q.close();
      check('Panel card, the box: height: 300 is 300 px whatever the window; turned to 348 px high it follows, nothing outside', Math.abs(g1.box.h - 300) < 1 && !g1.outside.length && fits(g2), JSON.stringify({ g1: g1.box, g2: { box: g2.box, vh: g2.vh, outside: g2.outside, cut: g2.cut.slice(0, 3) } }));
    }

    // Many sizes of #89's config, every one inside both screens.
    {
      const lightsOf = (n) => Array.from({ length: n }, (_, i) => `light.stofa_ljos_${i + 1}`);
      const cases = {
        '1 light': { title: 'Stofa', lights: lightsOf(1), heating: ['switch.stofa_golfhiti'] },
        '2 lights': { title: 'Stofa', lights: lightsOf(2), heating: ['climate.stofa_ofn'] },
        '4 lights': { title: 'Stofa', temperature: 'sensor.stofa_hiti', lights: lightsOf(4), heating: ['switch.stofa_golfhiti', 'climate.stofa_ofn'] },
        '6 lights, no readings': { title: 'Stofa', lights: lightsOf(6), heating: ['switch.stofa_golfhiti'] },
        '8 lights with scenes and warm–cool': { title: 'Stofa', humidity: 'sensor.stofa_raki',
          lights: [{ entity: 'light.stofa_loft', color_temp: true, scenes: ['scene.stofa_kvold', 'scene.stofa_lestur'], power: 'sensor.stofa_loft_afl' }, ...lightsOf(7)],
          heating: ['switch.stofa_golfhiti', 'climate.stofa_ofn'] },
        'an unavailable and a missing light': { title: 'Stofa', lights: ['light.stofa_lampi', 'light.stofa_ovirkt', 'light.stofa_engin'] },
        'kW power alone': { lights: [{ entity: 'light.stofa_lampi', power: 'sensor.stofa_golfhiti_afl' }] },
      };
      const bad = [];
      let offline = null;
      for (const [name, c] of Object.entries(cases)) {
        for (const h of [404, 348]) {
          const p = await panelPage({ type: 'custom:hdd-room-panel', ...c }, { h });
          const g = await geometry(p);
          if (!fits(g) || p.threw) bad.push([name, h, { outside: g.outside, scroll: g.scroll, cut: g.cut.slice(0, 2), threw: p.threw }]);
          if (name.startsWith('an unavailable') && h === 404) offline = await J(p, `[...window.__part('root.children.1').querySelectorAll('.dz-btn')].map(b => [b.classList.contains('dz-unavailable'), b.disabled, b.querySelector('.dz-btn-word')?.textContent])`);
          if (name === 'kW power alone' && h === 404 && !g.text.includes('1200 W')) bad.push([name, 'watts', g.text]);
          await p.close();
        }
      }
      check('Panel card: 1, 2, 4, 6 and 8 lights, scenes and warm–cool, heating as a switch and a thermostat, readings present and absent, kW power — every one inside 464 × 404 and 464 × 348, nothing cut or scrolling', bad.length === 0, JSON.stringify(bad));
      check('…an unavailable light and one that does not exist are drawn grey, disabled, Offline', JSON.stringify(offline) === JSON.stringify([[false, false, 'Off'], [true, true, 'Offline'], [true, true, 'Offline']]), JSON.stringify(offline));
    }

    // Icelandic.
    {
      const p = await panelPage({ ...PANEL_TYP, language: 'is' });
      const w = await J(p, `({ words: [...window.__card.shadowRoot.querySelectorAll('.dz-btn-word')].map(e => e.textContent), strip: window.__part('root.children.3').getAttribute('aria-label') })`);
      await p.close();
      check('Panel card in Icelandic: Kveikt / Slökkt, and the strip is Loft litahiti', w.words.includes('Kveikt') && w.words.includes('Slökkt') && !w.words.includes('On') && w.strip === 'Loft litahiti', JSON.stringify(w));
    }

    // Six shapes of #89 config: nothing harder to read or press than #89 drew it.
    // #89 drew light names and words at 16 px (a long name wrapped at its soft hyphens, onto three lines at four tiles a row), scene
    // rows 58 px of 404 with a 24 px amber icon over a 13 px name, the warm–cool
    // strip 44 px, a heating row 60 px (at both heights), the header's title 22 px, temperature and
    // humidity 17 px ("21.4°  45%") and the watts 26 px teal with a 16 px W, all
    // at the right. Scene rows and the strip scale with the screen (×348 / 404);
    // type does not shrink.
    {
      const SHAPE_M = `(() => { const r = window.__card.shadowRoot; const panel = r.querySelector('.panel');
        const R = (el) => el.getBoundingClientRect(); const fs = (el) => parseFloat(getComputedStyle(el).fontSize);
        const pb = R(panel);
        const btns = [...r.querySelectorAll('.dz-btn')].map(b => { const n = b.querySelector('.dz-btn-name'), w = b.querySelector('.dz-btn-word'), i = b.querySelector('.dz-btn-icon');
          const bb = R(b), nb = R(n), ib = R(i), lh = parseFloat(getComputedStyle(n).lineHeight);
          const out = (e) => { const x = R(e); return x.top < bb.top - .5 || x.bottom > bb.bottom + .5 || x.left < bb.left - .5 || x.right > bb.right + .5; };
          return { scene: b.classList.contains('dz-scene'), heat: b.classList.contains('dz-heat'), name: n.textContent, word: w?.textContent ?? null, nfs: fs(n), wfs: w ? fs(w) : null,
            cut: n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1 || out(n) || (w ? out(w) : false) || out(i) || ib.width < 1,
            lines: Math.round(nb.height / lh), h: Math.round(bb.height * 10) / 10, icon: i.icon, iconPx: Math.round(ib.width), iconColour: getComputedStyle(i).color }; });
        const head = [...r.querySelectorAll('[data-p^="root.children.0.children."]')].map(e => { const b = R(e); const u = e.querySelector('.dz-unit-sm');
          return { t: e.textContent, fs: fs(e), l: b.left - pb.left, r: pb.right - b.right, w: b.width, colour: getComputedStyle(e).color, unit: u ? fs(u) : null }; });
        const strip = r.querySelector('input.dz-kelvin'); const stepper = r.querySelector('.dz-stepper');
        return { btns, head, strip: strip && R(strip).height, stepper: stepper && R(stepper).height,
          steps: [...r.querySelectorAll('.dz-step-btn')].map(e => Math.min(R(e).width, R(e).height)) }; })()`;
      const bad = [];
      for (const [name, c] of Object.entries(PANEL_SHAPES)) {
        for (const h of [404, 348]) {
          const p = await panelPage(c, { h, fleet: '/fake-shapes.json', icons: true });
          const drawn = await J(p, `!!window.__card?.shadowRoot?.querySelector('.panel')`);
          if (p.threw || !drawn) { bad.push([name, h, 'not drawn', p.threw]); await p.close(); continue; }
          const g = await geometry(p);
          const m = await J(p, SHAPE_M);
          await shot(p, `-${name}-${h}`);
          await p.close();
          const k = h / 404;
          const why = [];
          if (p.threw || !fits(g)) why.push(['fits', p.threw, g.outside, g.scroll, g.cut.slice(0, 2)]);
          const lights = m.btns.filter(x => !x.scene && !x.heat);
          if (lights.some(x => x.nfs < 16 || (x.wfs !== null && x.wfs < 16))) why.push(['light text under 16 px', lights.map(x => [x.name, x.nfs, x.wfs])]);
          if (m.btns.some(x => x.cut)) why.push(['cut', m.btns.filter(x => x.cut).map(x => x.name)]);
          if (lights.some(x => x.iconPx < 24)) why.push(['light icon', lights.map(x => x.iconPx)]);
          const heat = m.btns.filter(x => x.heat);
          if (heat.some(x => x.h < 59)) why.push(['heating row', heat.map(x => x.h)]);
          if (m.steps.some(x => x < 48)) why.push(['stepper buttons', m.steps]);
          const [title, ...reads] = m.head;
          const watts = reads.find(x => /W$/.test(x.t));
          if (!title || title.fs < 22 || title.l > 14) why.push(['title', title]);
          if (reads.length < 2 || reads[0].t !== '21.4°' || reads[1].t !== '45%' || reads.slice(0, 2).some(x => x.fs < 17 || x.colour !== 'rgb(180, 188, 196)')) why.push(['readings', reads]);
          if (!reads.length) why.push(['no readings', m.head]);
          else if (reads.at(-1).r > 14 || reads.some((x, i) => i && reads[i - 1].r - x.r - x.w > 14)) why.push(['not packed at the right', reads.map(x => [x.t, Math.round(x.l), Math.round(x.r)])]);
          if (c.lights.some(l => l.power) || c.heating?.some(l => l.power)) {
            if (!watts || watts.fs < 26 || watts.colour !== 'rgb(56, 217, 192)' || Math.abs(watts.unit - 16) > 0.6) why.push(['watts', watts]);
          }
          if (name === 'a') {
            if (JSON.stringify(lights.map(x => x.icon)) !== JSON.stringify(SHAPE_ICONS) || heat[0]?.icon !== 'mdi:heating-coil' || watts?.t !== '1334 W'
              || lights.some((x, i) => (i % 2 === 0) !== /%$/.test(x.word))) why.push(['a: icons, percentages, watts', lights.map(x => [x.icon, x.word]), heat[0]?.icon, watts?.t]);
          }
          if (name === 'e') {
            const sc = m.btns.filter(x => x.scene);
            if (sc.length !== 6 || sc.some(x => x.nfs < 13 || x.lines !== 1 || x.h < 58 * k - 1 || x.iconColour !== 'rgb(245, 166, 35)' || x.iconPx < 22)) why.push(['scenes', sc]);
            if (!(m.strip >= 44 * k - 1)) why.push(['strip', m.strip]);
          }
          if (name === 'f') {
            const two = lights.filter(x => /\u00AD/.test(x.name));
            if (two.length !== 2 || two.some(x => x.lines < 2 || x.lines > 3) || !lights.some(x => x.name === 'Herbergi + stofa')) why.push(['soft hyphens', two]);
          }
          if (why.length) bad.push([name, h, why]);
        }
      }
      check('Panel card, six shapes of #89 config at 464 × 404 and 464 × 348: light names and words at 16 px or more (a long name wrapping at its soft hyphens onto two or three lines, as #89 did), nothing cut, every icon; scene rows and the strip at #89\'s heights (scaled), six scene names whole, icons amber; heating buttons 60 px and a thermostat\'s − and + 48 px at both heights, as #89 drew them; the header 22 / 17 / 26 px, "21.4°" and "45%", packed at the right, the watts teal with a 16 px W',
        bad.length === 0, JSON.stringify(bad));
    }

    // Under another tag (ROOM_TAG), the stand-alone file loads beside the card's own panel, each its own element.
    if (bundles.next) {
      const p = await panelPage({ ...PANEL_TYP }, { also: 'next' });
      const two = await J(p, `(async () => { await customElements.whenDefined('hdd-room-panel-next');
        const a = customElements.get('hdd-room-panel'), n = customElements.get('hdd-room-panel-next');
        const c = document.createElement('hdd-room-panel-next'); c.setConfig({ ...${JSON.stringify(PANEL_TYP)}, type: 'custom:hdd-room-panel-next', height: 200 });
        c.hass = window.__hass; document.body.appendChild(c); await c.updateComplete; await new Promise(r => setTimeout(r, 300));
        return { distinct: !!a && !!n && a !== n, both: [window.__card, c].map(x => x.shadowRoot.querySelectorAll('.dz-btn').length),
          types: (window.customCards || []).map(x => x.type).filter(t => /room-panel/.test(t)) }; })()`);
      await p.close();
      check('ROOM_TAG: the stand-alone file built as hdd-room-panel-next defines that element beside the card\'s hdd-room-panel on one page; both draw; the card picker lists both',
        two.distinct && two.both.every(n => n > 5) && JSON.stringify([...two.types].sort()) === JSON.stringify(['hdd-room-panel', 'hdd-room-panel-next']), JSON.stringify(two));
    } else if (IN_CI) check('ROOM_TAG: the stand-alone file built under another tag is given (--room-next); CI builds it', false, 'no --room-next file');
    else console.log('  NOTE: no --room-next file, so the panel under another tag was not loaded');

    // The same presses as #89 itself makes them: #89's own bundle on the same config.
    if (bundles.original) {
      const SEL = { original: { light: '.tile', scene: '.scenes button', step: '.thermo button' }, branch: { light: '.dz-btn', scene: '.dz-btn.dz-scene', step: '.dz-step-btn' } };
      const calls = {};
      for (const bundle of ['original', 'branch']) {
        const p = await panelPage(PANEL_TYP, { bundle });
        const at = (sel, text, i = 0) => J(p, `(() => { const els = [...window.__card.shadowRoot.querySelectorAll(${JSON.stringify(sel)})].filter(e => !${JSON.stringify(text)} || e.textContent.includes(${JSON.stringify(text)}));
          return window.__center(els[${i}]); })()`);
        const s = SEL[bundle];
        const out = [];
        for (const [sel, text, i] of [[s.light, 'Stofa lampi'], [s.light, 'Loft'], [s.scene, 'Kvöld'], [s.scene, 'lestur'], [s.light, 'Gólfhiti'], [s.step, '', 1], [s.step, '', 0]]) {
          await click(p, await at(sel, text, i));
          await sleep(300);
          out.push(await svc(p));
          await clear(p);
        }
        calls[bundle] = out;
        await p.close();
      }
      check('…and the same taps make the same calls as #89\'s own bundle (55e9927): two lights, two scenes, the heating switch, the thermostat\'s + and −',
        JSON.stringify(calls.original) === JSON.stringify(calls.branch) && calls.branch.every(c => c.length === 1), JSON.stringify(calls));
    } else if (IN_CI) check('…#89\'s own bundle is here to compare the calls with (' + FIRST_PANEL_FILE + ', or 55e9927 in the history)', false, 'missing');
    else console.log('  NOTE: #89\'s bundle (55e9927) is not in this clone, so the calls were not compared with it');

    // Errors, in words, never a blank screen or a throw.
    {
      const p1 = await panelPage({ type: 'custom:hdd-room-panel' });
      const e1 = await J(p1, `window.__card.shadowRoot.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
      const thrown = await J(p1, `(() => { const c = document.createElement('hdd-room-panel'); const out = [];
        for (const x of [null, 7, 'Stofa', []]) { try { c.setConfig(x); out.push('ok'); } catch { out.push('threw'); } }
        try { c.setConfig({ lights: 'light.a', heating: { x: 1 } }); out.push('ok'); } catch { out.push('threw'); }
        return out; })()`);
      await p1.close();
      const p2 = await panelPage({ type: 'custom:hdd-room-panel', design: { name: 'Flís', free: true, root: { type: 'canvas', children: [] } } });
      const e2 = await J(p2, `window.__card.shadowRoot.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
      await p2.close();
      const p3 = await panelPage({ type: 'custom:hdd-room-panel', design: { name: 'Brotið', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
        { type: 'bogus', at: at(1, 1, 2, 2) }, { type: 'text', text: 'Stofa', at: at(1, 1, 30, 1) }] } } });
      const e3 = await J(p3, `window.__card.shadowRoot.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
      await p3.close();
      const p4 = await panelPage({ ...PANEL_TYP, language: 5 });
      const e4 = await J(p4, `({ err: !!window.__card.shadowRoot.querySelector('.dz-error'), btns: window.__card.shadowRoot.querySelectorAll('.dz-btn').length })`);
      await p4.close();
      const p5 = await panelPage({ ...PANEL_TYP, design: null, height: '300px' });
      const e5 = await J(p5, `({ btns: window.__card.shadowRoot.querySelectorAll('.dz-btn').length, h: window.__card.shadowRoot.querySelector('.panel').getBoundingClientRect().height })`);
      await p5.close();
      check('Panel card errors: no design and no lights says so; a design that is not a panel says so; an invalid panel names itself and its first error in words, no path; setConfig throws only for a config that is not an object',
        /nothing to draw/.test(e1 ?? '') && /not a panel/.test(e2 ?? '') && /Brotið/.test(e3 ?? '') && /bogus/.test(e3 ?? '') && !/root\./.test(e3 ?? '') && !/whole number/.test(e3 ?? '')
        && JSON.stringify(thrown) === JSON.stringify(['threw', 'threw', 'threw', 'threw', 'ok']), JSON.stringify({ e1, e2, e3, thrown }));
      check('…a language that is not text is Home Assistant\'s; an empty design: beside the old keys draws the old keys; height: "300px" is read',
        !e4.err && e4.btns > 5 && e5.btns > 5 && Math.abs(e5.h - 300) < 1, JSON.stringify({ e4, e5 }));
    }

    // A panel design written in YAML, with a fill: the fit canvas, list blocks, holes and the heat look.
    {
      const BL = { title: { kind: 'text' }, temperature: { kind: 'sensor' }, lights: { kind: 'light', list: true },
        heating: { kind: 'heating', list: true }, scenes: { kind: 'scene', list: true }, ofn: { kind: 'climate' }, raki: { kind: 'sensor' } };
      const PANEL = { name: 'Stofa', panel: true, screen: { width: 464, height: 404 }, blanks: BL, root: { type: 'canvas', children: [
        { type: 'text', blank: 'title', text: 'Stofa', at: at(1, 1, 6, 1) },
        { type: 'value', blank: 'temperature', digits: 1, at: at(7, 1, 3, 1) },
        { type: 'value', blank: 'raki', at: at(10, 1, 3, 1) },
        { type: 'each', of: 'lights', at: at(1, 2, 8, 4), children: [{ type: 'button', blank: 'item', dim: true }] },
        { type: 'each', of: 'heating', at: at(1, 6, 12, 1), children: [{ type: 'button', blank: 'item', look: 'heat' }] },
        { type: 'each', of: 'scenes', at: at(1, 7, 12, 1), children: [{ type: 'button', blank: 'item' }] },
        { type: 'stepper', blank: 'ofn', at: at(1, 8, 12, 1) },
      ] } };
      const fillOf = (n) => ({ title: 'Stofa', temperature: 'sensor.stofa_hiti', lights: Array.from({ length: n }, (_, i) => `light.stofa_ljos_${i + 1}`),
        heating: ['climate.stofa_ofn', 'switch.stofa_seria'], scenes: [], ofn: 'climate.stofa_ofn' });
      const measure = async (h, n) => {
        const p = await panelPage({ type: 'custom:hdd-room-panel', design: PANEL, fill: fillOf(n) }, { h });
        const m = await J(p, `(() => { const root = window.__card.shadowRoot;
          const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
          const box = R(root.querySelector('.panel')); const grid = root.querySelector('.dz-cv-grid');
          const parts = [...root.querySelectorAll('[data-p]')].map(el => ({ p: el.dataset.p, ...R(el) }));
          const list = (p) => { const el = root.querySelector('.dz-cv-list[data-p="' + p + '"]'); if (!el) return null;
            const cells = [...el.querySelectorAll(':scope > .dz-cv-cell')].map(R);
            return { box: R(el), cells: cells.length, cols: new Set(cells.map(c => Math.round(c.l))).size,
              inside: cells.every(c => c.l >= R(el).l - .5 && c.r <= R(el).r + .5 && c.t >= R(el).t - .5 && c.b <= R(el).b + .5),
              even: new Set(cells.map(c => Math.round(c.w))).size <= 1 }; };
          const heat = [...root.querySelectorAll('.dz-btn.dz-heat')].map(el => ({ on: el.classList.contains('dz-on'), border: getComputedStyle(el).borderTopColor }));
          const btns = [...root.querySelectorAll('.dz-cv-cell > .dz-btn')].map(el => { const c = R(el.parentElement); return { wide: c.w / c.h >= 3, dir: getComputedStyle(el).flexDirection }; });
          const btn = root.querySelector('.dz-cv-list .dz-btn');
          return { root: root.querySelector('.dz-root')?.className, canvas: root.querySelector('.dz-canvas')?.className, box, grid: grid && R(grid),
            rows: grid && getComputedStyle(grid).gridTemplateRows.split(' ').map(Number.parseFloat),
            outside: parts.filter(q => q.l < box.l - .5 || q.r > box.r + .5 || q.t < box.t - .5 || q.b > box.b + .5).map(q => q.p),
            paths: parts.map(q => q.p), lights: list('root.children.3'), heating: list('root.children.4'), scenes: list('root.children.5'), heat, btns,
            touch: btn && getComputedStyle(btn).touchAction }; })()`);
        await p.close();
        return m;
      };
      const tall = await measure(404, 4);
      const short = await measure(348, 4);
      const counts = [];
      for (const n of [1, 4, 7]) { const m = await measure(404, n); counts.push([m.lights?.cells, m.lights?.cols, m.lights?.inside, m.lights?.even]); }
      // The box's own padding (4 px) is the only space the rows do not share.
      const shares = (m) => m.grid && Math.abs(m.grid.b - (m.box.b - 4)) < 1 && Math.abs(m.grid.t - (m.box.t + 4)) < 1 && m.rows.length === 10
        && new Set(m.rows.map(r => Math.round(r))).size === 1;
      check('Panel card, a YAML panel design: dz-fit / dz-cv-fit, its 10 rows sharing the whole box at 464 × 404 and 464 × 348, every part inside',
        /\bdz-fit\b/.test(tall.root) && /\bdz-cv-fit\b/.test(tall.canvas) && shares(tall) && shares(short) && !tall.outside.length && !short.outside.length,
        JSON.stringify({ tall: { root: tall.root, canvas: tall.canvas, box: tall.box, grid: tall.grid, rows: tall.rows, outside: tall.outside },
          short: { grid: short.grid, rows: short.rows, outside: short.outside } }));
      check('…a list block is an even grid: 1, 4 and 7 lights take 1, 2 and 4 columns, every cell inside the block',
        JSON.stringify(counts) === JSON.stringify([[1, 1, true, true], [4, 2, true, true], [7, 4, true, true]]), JSON.stringify(counts));
      check('…an empty list is an empty box in its place; an unfilled blank leaves its cells empty (no element)',
        tall.scenes?.cells === 0 && tall.scenes.box.w > 50 && tall.paths.includes('root.children.5') && !tall.paths.includes('root.children.2') && tall.paths.includes('root.children.1'),
        JSON.stringify({ scenes: tall.scenes, paths: tall.paths }));
      check('…heating buttons: red while heating, blue when off; a button in a cell three times as wide as high lies along it, the others stand; no touch scrolling on a panel',
        JSON.stringify(tall.heat) === JSON.stringify([{ on: true, border: 'rgb(240, 68, 56)' }, { on: false, border: 'rgb(61, 139, 253)' }])
        && tall.btns.some(x => x.wide) && tall.btns.some(x => !x.wide) && tall.btns.every(x => (x.dir === 'row') === x.wide) && tall.touch === 'none', JSON.stringify({ heat: tall.heat, btns: tall.btns, touch: tall.touch }));
    }

    // Hold to dim follows the button's shape: a lone light across the panel (wide
    // and short) is dragged sideways and fills from the left; a squarish one is
    // dragged up and fills from the foot, as before.
    {
      const DIMS = { type: 'custom:hdd-room-panel', design: { name: 'Stofa', panel: true, screen: { width: 464, height: 348 }, root: { type: 'canvas', children: [
        { type: 'button', entity: 'light.stofa_loft', dim: true, at: at(1, 1, 12, 1) },
        { type: 'button', entity: 'light.stofa_lampi', dim: true, at: at(1, 2, 4, 3) },
        { type: 'text', text: 'Stofa', at: at(1, 6, 4, 1) },
      ] } } };
      const WIDE = 'root.children.0', SQUARE = 'root.children.1';
      const p = await panelPage(DIMS, { h: 348 });
      // Loft at 25 %, lampi at 50 %.
      const start = () => p.evaluate(`window.__push({ 'light.stofa_loft': { state: 'on', attributes: { brightness: 64 } }, 'light.stofa_lampi': { state: 'on', attributes: { brightness: 128 } } }).then(() => 1)`);
      await start();
      const geom = (path) => J(p, `(() => { const b = window.__part(${JSON.stringify(path)}); const r = b.getBoundingClientRect(); const f = getComputedStyle(b, '::before');
        return { l: r.left, t: r.top, w: r.width, h: r.height, cw: b.clientWidth, ch: b.clientHeight, fw: parseFloat(f.width), fh: parseFloat(f.height), fl: parseFloat(f.left), ft: parseFloat(f.top),
          fill: b.style.getPropertyValue('--dz-fill'), held: b.classList.contains('dz-held') }; })()`);
      const pcts = (calls, id) => calls.filter(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === id).map(c => c[2].brightness_pct);
      const onlyDims = (calls, id) => calls.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === id && Number.isInteger(c[2].brightness_pct));
      const near = (a, b, d) => Math.abs(a - b) <= d;
      const wide0 = await geom(WIDE), sq0 = await geom(SQUARE);
      // A held mouse drag along the wide button, 25 % to 75 % of its width.
      await clear(p);
      const y = wide0.t + wide0.h / 2, x25 = wide0.l + wide0.w * 0.25, x75 = wide0.l + wide0.w * 0.75;
      await mouseP(p, 'mousePressed', { x: x25, y }, 1);
      await sleep(520);
      for (let i = 1; i <= 20; i++) { await sleep(30); await mouseP(p, 'mouseMoved', { x: x25 + (x75 - x25) * i / 20, y }, 1); }
      await sleep(60);
      const midWide = await geom(WIDE);
      await mouseP(p, 'mouseReleased', { x: x75, y }, 0);
      await sleep(300);
      const sideCalls = await svc(p);
      const sidePcts = pcts(sideCalls, 'light.stofa_loft');
      check('Panel card, hold to dim on a wide button (a lone light across the panel): held and dragged from 25 % to 75 % of its width, it sends light.turn_on brightness_pct from about 25 to about 75',
        wide0.w >= 2 * wide0.h && sidePcts.length >= 2 && onlyDims(sideCalls, 'light.stofa_loft') && sidePcts[0] <= 31 && near(sidePcts.at(-1), 75, 2) && sidePcts.every((v, i, a) => i === 0 || v >= a[i - 1]),
        JSON.stringify({ wide0, sideCalls }));
      check('…its fill is drawn from the left, full height, as wide as the brightness (about 75 % of the button)',
        midWide.held && near(midWide.fw / midWide.cw, 0.75, 0.03) && near(midWide.fh, midWide.ch, 1) && near(midWide.fl, 0, 1) && near(midWide.ft, 0, 1)
        && near(wide0.fw / wide0.cw, 0.25, 0.02), JSON.stringify({ wide0, midWide }));
      // Up and down on the same wide button, the same distance: next to nothing.
      await sleep(4300);
      await start();
      await clear(p);
      const cx = wide0.l + wide0.w / 2;
      await mouseP(p, 'mousePressed', { x: cx, y }, 1);
      await sleep(520);
      const dy = wide0.w / 2;
      for (let i = 1; i <= 20; i++) { await sleep(30); await mouseP(p, 'mouseMoved', { x: cx, y: y + dy * i / 20 }, 1); }
      await mouseP(p, 'mouseReleased', { x: cx, y: y + dy }, 0);
      await sleep(300);
      const vertCalls = await svc(p);
      check('…a held drag of the same distance down it changes little (no call, or within 3 % of 25)',
        pcts(vertCalls, 'light.stofa_loft').every(v => near(v, 25, 3)) && onlyDims(vertCalls, 'light.stofa_loft'), JSON.stringify(vertCalls));
      // The squarish button still dims up and down, its fill rising from the foot.
      await sleep(4300);
      await start();
      await clear(p);
      const sc = { x: sq0.l + sq0.w / 2, y: sq0.t + sq0.h / 2 };
      await mouseP(p, 'mousePressed', sc, 1);
      await sleep(520);
      for (let i = 1; i <= 10; i++) { await sleep(40); await mouseP(p, 'mouseMoved', { x: sc.x, y: sc.y - i * 4 }, 1); }
      await sleep(60);
      const midSq = await geom(SQUARE);
      await mouseP(p, 'mouseReleased', { x: sc.x, y: sc.y - 40 }, 0);
      await sleep(300);
      const upCalls = await svc(p);
      const want = Math.round(50 + 40 / Math.max(60, sq0.ch) * 100);
      await sleep(4300);
      await start();
      await clear(p);
      await mouseP(p, 'mousePressed', sc, 1);
      await sleep(520);
      for (let i = 1; i <= 10; i++) { await sleep(40); await mouseP(p, 'mouseMoved', { x: sc.x + i * 4, y: sc.y }, 1); }
      await mouseP(p, 'mouseReleased', { x: sc.x + 40, y: sc.y }, 0);
      await sleep(300);
      const sideSq = await svc(p);
      check('…a squarish dimming button is still dragged up (40 px up: brightness_pct from 50 to its height\'s share), and a sideways drag on it calls nothing',
        sq0.w < 2 * sq0.h && pcts(upCalls, 'light.stofa_lampi').length >= 1 && onlyDims(upCalls, 'light.stofa_lampi') && pcts(upCalls, 'light.stofa_lampi').at(-1) === want && sideSq.length === 0,
        JSON.stringify({ sq0, upCalls, want, sideSq }));
      check('…and its fill still rises from the foot: full width, as high as the brightness',
        near(sq0.fw, sq0.cw, 1) && near(sq0.fh / sq0.ch, 0.5, 0.02) && near(midSq.fw, midSq.cw, 1) && near(midSq.fh / midSq.ch, want / 100, 0.03) && near(midSq.ft + midSq.fh, midSq.ch, 1),
        JSON.stringify({ sq0, midSq, want }));
      // Arrow keys on either shape: Right and Up brighter, Left and Down dimmer.
      await sleep(4300);
      await start();
      await clear(p);
      const keyed = [];
      for (const path of [WIDE, SQUARE]) {
        await p.evaluate(`(window.__part(${JSON.stringify(path)}).focus(), 1)`);
        for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) { await keyP(p, k); await sleep(120); }
      }
      await sleep(300);
      keyed.push(...pcts(await svc(p), 'light.stofa_loft'), '|', ...pcts(await svc(p), 'light.stofa_lampi'));
      check('…arrow keys on either: Right and Up brighter, Left and Down dimmer, 10 a press',
        JSON.stringify(keyed) === JSON.stringify([35, 45, 35, 25, '|', 60, 70, 60, 50]), JSON.stringify(keyed));
      // The wide button by touch, and the shot halfway.
      await sleep(4300);
      await start();
      await clear(p);
      await p.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      const touchP = (type, pts) => p.S('Input.dispatchTouchEvent', { type, touchPoints: pts.map(q => ({ x: q.x, y: q.y })) });
      await touchP('touchStart', [{ x: x25, y }]);
      await sleep(550);
      for (let i = 1; i <= 20; i++) { await sleep(30); await touchP('touchMove', [{ x: x25 + (x75 - x25) * i / 20, y }]); }
      await touchP('touchEnd', []);
      await sleep(300);
      const touchCalls = await svc(p);
      check('…the wide button by touch: held and dragged from 25 % to 75 % of its width, it dims to about 75',
        pcts(touchCalls, 'light.stofa_loft').length >= 1 && onlyDims(touchCalls, 'light.stofa_loft') && near(pcts(touchCalls, 'light.stofa_loft').at(-1), 75, 2), JSON.stringify(touchCalls));
      const dimShot = opt('--dim-shot');
      if (dimShot) {
        await sleep(4300);
        await start();
        const x50 = wide0.l + wide0.w * 0.5;
        await touchP('touchStart', [{ x: x25, y }]);
        await sleep(550);
        for (let i = 1; i <= 10; i++) { await sleep(30); await touchP('touchMove', [{ x: x25 + (x50 - x25) * i / 10, y }]); }
        await sleep(300);
        const { data } = await p.S('Page.captureScreenshot', { format: 'png' });
        writeFileSync(dimShot, Buffer.from(data, 'base64'));
        await touchP('touchEnd', []);
      }
      await p.close();
    }

    // Pages: a More box on a tile opens another page of the panel, a go button
    // turns back. Kitchen lights, four scripts and a fan, all invented. A page
    // not shown is not watched: a push for an entity only it names draws
    // nothing, and turning to it draws it from the states of that moment.
    {
      const PD = { name: 'Eldhús', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
        { type: 'text', text: 'Eldhús', at: at(1, 1, 12, 1) },
        { type: 'button', entity: 'light.eldhus_rond', dim: true, more: 'litur', at: at(1, 2, 4, 4) },
        { type: 'button', entity: 'light.eldhus_bord', dim: true, more: 'vifta', at: at(5, 2, 4, 4) },
        { type: 'button', entity: 'light.eldhus_lampi', dim: true, at: at(9, 2, 4, 4) },
        { type: 'button', entity: 'light.eldhus_loft', dim: true, at: at(1, 6, 4, 4) },
        { type: 'button', entity: 'light.eldhus_vegg', at: at(5, 6, 4, 4) },
        { type: 'button', entity: 'light.eldhus_hilla', at: at(9, 6, 4, 4) },
      ] }, pages: {
        litur: { title: 'Litur', root: { type: 'canvas', children: [
          { type: 'slider', of: 'hue', entity: 'light.eldhus_rond', at: at(1, 1, 12, 2) },
          { type: 'slider', of: 'white', entity: 'light.eldhus_rond', at: at(1, 3, 12, 2) },
          { type: 'slider', of: 'white', entity: 'light.eldhus_lampi', at: at(1, 5, 12, 2) },
          { type: 'button', entity: 'light.eldhus_rond', effect: 'Regnbogi', at: at(1, 7, 4, 3) },
          { type: 'button', entity: 'light.eldhus_rond', effect: 'Kertaljós', at: at(5, 7, 4, 3) },
          { type: 'button', go: 'back', at: at(9, 7, 4, 3) },
        ] } },
        vifta: { title: 'Vifta', root: { type: 'canvas', children: [
          { type: 'button', entity: 'script.eldhus_kaffi', at: at(1, 1, 3, 3) },
          { type: 'button', entity: 'script.eldhus_timi', name: '1 klst', data: { hours: '1' }, at: at(4, 1, 3, 3) },
          { type: 'button', entity: 'script.eldhus_timi', name: '4 klst', data: { hours: '4' }, at: at(7, 1, 3, 3) },
          { type: 'button', entity: 'script.eldhus_bless', at: at(10, 1, 3, 3) },
          { type: 'button', entity: 'fan.eldhus_vifta', at: at(1, 4, 4, 3) },
          { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', at: at(5, 4, 8, 3) },
          { type: 'button', go: 'back', at: at(1, 7, 12, 3) },
        ] } },
      } };
      const CFG = { type: 'custom:hdd-room-panel', design: PD };
      const RO = 'root.children.1', BO = 'root.children.2', LA = 'root.children.3';
      const L = 'pages.litur.root.children.', V = 'pages.vifta.root.children.';
      // The idle timer is driven by hand: every timeout of a minute or more is kept, not run.
      const LONG = `(() => { window.__long = []; const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window);
        window.setTimeout = (f, d, ...x) => d >= 60000 ? (window.__long.push({ f, d }), -window.__long.length) : st(f, d, ...x);
        window.clearTimeout = (id) => id < 0 ? (window.__long[-id - 1] = null) : ct(id);
        window.__liveLong = () => window.__long.filter(Boolean).map(t => t.d);
        window.__fireLong = async () => { const fs = window.__long.filter(Boolean); window.__long = []; fs.forEach(t => t.f()); await window.__card.updateComplete; };
        return 1; })()`;
      const page = (p) => J(p, `window.__card._page`);
      const shown = (p) => J(p, `[...window.__card.shadowRoot.querySelectorAll('[data-p]')].map(e => e.dataset.p).filter(x => /^(root|pages\\.\\w+\\.root)\\.children\\.\\d+$/.test(x))`);
      const p = await panelPage(CFG, { fleet: '/fake-pages.json', icons: true });
      await p.evaluate(LONG);
      const more = (path) => `window.__part('${path}').parentElement.querySelector('.dz-more')`;
      const g = await J(p, `(() => { const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const one = (path) => { const t = window.__part(path), m = t.parentElement.querySelector('.dz-more');
          return m && { tile: R(t), box: R(m), tag: m.tagName, label: m.getAttribute('aria-label'), icon: m.querySelector('ha-icon')?.icon, cls: t.className }; };
        return { ro: one('${RO}'), bo: one('${BO}'), la: window.__part('${LA}').parentElement.querySelector('.dz-more'), n: window.__card.shadowRoot.querySelectorAll('.dz-more').length }; })()`);
      const sized = (m) => m && m.box.w === m.box.h && m.box.w >= 36 && m.box.w <= Math.min(m.tile.w, m.tile.h) * 0.34 + 0.5
        && Math.abs(m.box.t - m.tile.t) <= 1 && Math.abs(m.box.r - m.tile.r) <= 1 && m.box.l >= m.tile.l && m.box.b <= m.tile.b;
      check('Panel pages: two tiles with more: have a More box, a <button> in the top inline-end corner of the tile, square, at least 36 px and at most 34 % (about a third) of the shorter side, named "More: <name>" with three dots; a tile without more has none',
        sized(g.ro) && sized(g.bo) && g.ro.tag === 'BUTTON' && g.ro.label === 'More: Eldhús rönd' && g.bo.label === 'More: Eldhús borð' && g.ro.icon === 'mdi:dots-horizontal'
        && /dz-has-more/.test(g.ro.cls) && g.la === null && g.n === 2, JSON.stringify(g));
      await shot2(p, 'pages-main.png');
      // A tap on the box: the page, no call.
      await clear(p);
      await click(p, await J(p, `window.__center(${more(RO)})`));
      await sleep(200);
      const toLitur = { page: await page(p), parts: await shown(p), calls: await svc(p), long: await J(p, `window.__liveLong()`) };
      check('…a tap on the More box shows that page (its parts by pages.<name>.root.children.N) and calls nothing; the idle timer runs (60 s)',
        toLitur.page === 'litur' && toLitur.parts.length === 6 && toLitur.parts.every(x => x.startsWith(L)) && toLitur.calls.length === 0
        && JSON.stringify(toLitur.long) === '[60000]', JSON.stringify(toLitur));
      const rects = await J(p, `window.__card.designRects().map(r => r.path)`);
      check('…designRects names the shown page\'s parts only, by the same paths', rects.length > 0 && rects.every(x => x.startsWith('pages.litur.root')), JSON.stringify(rects));
      const looks = await J(p, `(() => { const q = (path) => window.__part(path); const s = (path) => { const e = q(path); return e && { cls: e.className, min: e.min, max: e.max, value: e.value, label: e.getAttribute('aria-label'), text: e.getAttribute('aria-valuetext'), disabled: e.disabled }; };
        return { hue: s('${L}0'), white: s('${L}1'), plain: s('${L}2'), rain: q('${L}3').className, candle: q('${L}4').className, back: [q('${L}5').className, q('${L}5').textContent.trim()],
          title: window.__card.shadowRoot.textContent.includes('Litur') }; })()`);
      check('…the page: a hue strip at the light\'s hue (0 to 359), a white strip at its white (50 of 255: 20 %), a white strip on a light with no white channel disabled; the Regnbogi effect button on (the light is on in it), Kertaljós not; Back with no on look; the page\'s title not drawn',
        /dz-hue/.test(looks.hue.cls) && looks.hue.min === '0' && looks.hue.max === '359' && looks.hue.value === '30' && looks.hue.label === 'Eldhús rönd colour'
        && /dz-white/.test(looks.white.cls) && looks.white.value === '20' && !looks.white.disabled && looks.plain.disabled
        && /dz-on/.test(looks.rain) && !/dz-on/.test(looks.candle) && /dz-go/.test(looks.back[0]) && !/dz-on/.test(looks.back[0]) && looks.back[1] === 'Back' && !looks.title, JSON.stringify(looks));
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${L}4'))`));
      await sleep(200);
      const eff = await svc(p);
      await clear(p);
      await p.evaluate(`(window.__part('${L}0').focus(), 1)`);
      await keyP(p, 'ArrowRight');
      await sleep(200);
      const hue = await svc(p);
      await clear(p);
      await p.evaluate(`(window.__part('${L}1').focus(), 1)`);
      await keyP(p, 'ArrowRight');
      await sleep(200);
      const white = await svc(p);
      check('…Kertaljós sends light.turn_on effect; the hue strip by arrow key light.turn_on hs_color [31, 100]; the white strip light.turn_on rgbw_color with the colour just set kept (31°: 255, 132, 0; 21 %: 54)',
        JSON.stringify(eff) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', effect: 'Kertaljós' }]])
        && JSON.stringify(hue) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', hs_color: [31, 100] }]])
        && JSON.stringify(white) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', rgbw_color: [255, 132, 0, 54] }]]), JSON.stringify({ eff, hue, white }));
      // Back.
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${L}5'))`));
      await sleep(200);
      const back = { page: await page(p), parts: (await shown(p)).length, calls: await svc(p), long: await J(p, `window.__liveLong()`) };
      check('…Back returns to the main page, calls nothing, and stops the idle timer', back.page === '' && back.parts === 7 && back.calls.length === 0 && back.long.length === 0, JSON.stringify(back));
      // The tile itself still toggles once, and a hold-and-drag over the box still dims.
      await sleep(4500);
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${RO}'))`));
      await sleep(300);
      const tap = { calls: await svc(p), page: await page(p) };
      await sleep(4500);
      await clear(p);
      const tr = await J(p, `(() => { const r = window.__part('${RO}').getBoundingClientRect(), m = ${more(RO)}.getBoundingClientRect();
        return { x: r.left + r.width * 0.4, y: r.bottom - r.height * 0.2, mx: m.left + m.width / 2, my: m.top + m.height / 2 }; })()`);
      await mouseP(p, 'mousePressed', { x: tr.x, y: tr.y }, 1);
      await sleep(520);
      for (let i = 1; i <= 12; i++) { await sleep(30); await mouseP(p, 'mouseMoved', { x: tr.x + (tr.mx - tr.x) * i / 12, y: tr.y + (tr.my - tr.y) * i / 12 }, 1); }
      await mouseP(p, 'mouseReleased', { x: tr.mx, y: tr.my }, 0);
      await sleep(300);
      const drag = { calls: await svc(p), page: await page(p) };
      check('…a tap on the tile with a More box toggles it once and turns no page; held and dragged up over the box it dims (light.turn_on brightness_pct only) and turns no page',
        JSON.stringify(tap.calls) === JSON.stringify([['homeassistant', 'turn_off', { entity_id: 'light.eldhus_rond' }]]) && tap.page === ''
        && drag.calls.length >= 1 && drag.calls.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === 'light.eldhus_rond' && Number.isInteger(c[2].brightness_pct))
        && drag.calls.at(-1)[2].brightness_pct > 78 && drag.page === '', JSON.stringify({ tap, drag }));
      // Idle: a minute with no pointer or key returns; a press re-arms it.
      await sleep(4500);
      await clear(p);
      await p.evaluate(`(${more(BO)}.focus(), 1)`);
      await p.S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await p.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await sleep(200);
      const byKey = await page(p);
      const armed = await J(p, `window.__long.length`);
      await p.evaluate(`(window.__card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), 1)`);
      await sleep(100);
      const rearmed = { all: await J(p, `window.__long.length`), live: await J(p, `window.__liveLong()`) };
      await p.evaluate(`window.__fireLong()`);
      await sleep(100);
      const idle = { page: await page(p), parts: (await shown(p)).length, calls: await svc(p) };
      check('…Enter on the other More box opens its page; a press on the card re-arms the one idle timer; when it runs out the main page is back, nothing called',
        byKey === 'vifta' && rearmed.all > armed && rearmed.live.length === 1 && idle.page === '' && idle.parts === 7 && idle.calls.length === 0, JSON.stringify({ byKey, armed, rearmed, idle }));
      // The fan page: scripts, the fan, its speed.
      await click(p, await J(p, `window.__center(${more(BO)})`));
      await sleep(200);
      await shot2(p, 'pages-more.png');
      const fanLook = await J(p, `(() => { const s = window.__part('${V}5'); const k = window.__part('${V}0');
        return { max: s.max, value: s.value, text: s.getAttribute('aria-valuetext'), label: s.getAttribute('aria-label'), cls: s.className, script: k.className, word: k.querySelector('.dz-btn-word')?.textContent ?? null }; })()`);
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${V}0'))`));
      await sleep(300);
      const script = await svc(p);
      await clear(p);
      await click(p, await J(p, `window.__center(window.__part('${V}1'))`));
      await sleep(300);
      await click(p, await J(p, `window.__center(window.__part('${V}2'))`));
      await sleep(300);
      const timers = await svc(p);
      await clear(p);
      await p.evaluate(`(window.__part('${V}5').focus(), 1)`);
      await keyP(p, 'ArrowRight');
      await sleep(300);
      const up = await svc(p);
      await clear(p);
      await keyP(p, 'ArrowLeft'); await sleep(300);
      await keyP(p, 'ArrowLeft'); await sleep(300);
      const down = await svc(p);
      const fanOff = await J(p, `({ on: window.__part('${V}4').classList.contains('dz-on'), value: window.__part('${V}5').value })`);
      check('…the fan page: a script button with no on look and no word, the speed strip in 33.33 % steps (4 stops, at 33 %)',
        /dz-script/.test(fanLook.script) && !/dz-on/.test(fanLook.script) && !fanLook.word && /dz-speed/.test(fanLook.cls) && fanLook.max === '3' && fanLook.value === '1' && fanLook.text === '33%' && fanLook.label === 'Eldhús vifta speed', JSON.stringify(fanLook));
      check('…a script runs by script.turn_on once; two buttons on one script with data start it by script.turn_on with their own as variables (hours 1, then 4); the speed strip sends fan.set_percentage 66, then 33 and 0, and at 0 the fan shows off',
        JSON.stringify(script) === JSON.stringify([['script', 'turn_on', { entity_id: 'script.eldhus_kaffi' }]])
        && JSON.stringify(timers) === JSON.stringify([['script', 'turn_on', { entity_id: 'script.eldhus_timi', variables: { hours: '1' } }], ['script', 'turn_on', { entity_id: 'script.eldhus_timi', variables: { hours: '4' } }]])
        && JSON.stringify(up) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.eldhus_vifta', percentage: 66 }]])
        && JSON.stringify(down) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.eldhus_vifta', percentage: 33 }], ['fan', 'set_percentage', { entity_id: 'fan.eldhus_vifta', percentage: 0 }]])
        && !fanOff.on && fanOff.value === '0', JSON.stringify({ script, timers, up, down, fanOff }));
      // Redraws: the shown page's entities only.
      await sleep(4500);
      let n0 = await J(p, `window.__card.__renders`);
      await p.evaluate(`window.__push({ 'light.eldhus_hilla': { state: 'on' } })`);
      const hidMain = await J(p, `window.__card.__renders`);
      await p.evaluate(`window.__push({ 'fan.eldhus_vifta': { state: 'on', attributes: { percentage: 100 } } })`);
      const fanPush = { n: await J(p, `window.__card.__renders`), v: await J(p, `window.__part('${V}5').value`) };
      check('…on the fan page, a push for a light only the main page shows draws nothing; one for the fan draws it',
        hidMain === n0 && fanPush.n === n0 + 1 && fanPush.v === '3', JSON.stringify({ n0, hidMain, fanPush }));
      await click(p, await J(p, `window.__center(window.__part('${V}6'))`));
      await sleep(200);
      n0 = await J(p, `window.__card.__renders`);
      await p.evaluate(`window.__push({ 'sensor.stofa_ovidkomandi': { state: '9' } })`);
      const unrel = await J(p, `window.__card.__renders`);
      await p.evaluate(`window.__push({ 'fan.eldhus_vifta': { state: 'on', attributes: { percentage: 67 } }, 'script.eldhus_kaffi': { state: 'on' } })`);
      const hidden = await J(p, `window.__card.__renders`);
      await click(p, await J(p, `window.__center(${more(BO)})`));
      await sleep(200);
      const fresh = await J(p, `window.__part('${V}5').value`);
      check('…on the main page an unrelated push draws nothing, nor does one for entities only the hidden fan page names; turning to it draws the fan as it is now (67 %, read as the middle stop)',
        unrel === n0 && hidden === n0 && fresh === '2', JSON.stringify({ n0, unrel, hidden, fresh }));
      // A config change returns to the main page.
      await p.evaluate(`(window.__card.setConfig(JSON.parse(${JSON.stringify(JSON.stringify(CFG))})), window.__card.updateComplete.then(() => 1))`);
      const cfgPage = { page: await page(p), parts: (await shown(p)).length, long: await J(p, `window.__liveLong()`) };
      check('…a new config shows the main page, with no idle timer', cfgPage.page === '' && cfgPage.parts === 7 && cfgPage.long.length === 0, JSON.stringify(cfgPage));
      // Off the page and back: the main page.
      await click(p, await J(p, `window.__center(${more(BO)})`));
      await sleep(200);
      const before = await page(p);
      await p.evaluate(`(async () => { const c = window.__card, h = c.parentElement; h.removeChild(c); const gone = window.__liveLong().length; h.appendChild(c); await c.updateComplete; window.__gone = gone; return 1; })()`);
      const reconnect = { before, page: await page(p), gone: await J(p, `window.__gone`) };
      check('…taken off the page and put back, the panel shows its main page (the idle timer cleared on the way)', reconnect.before === 'vifta' && reconnect.page === '' && reconnect.gone === 0, JSON.stringify(reconnect));
      // Inert: no page turns, nothing called.
      await click(p, await J(p, `window.__center(${more(RO)})`));
      await sleep(200);
      await p.evaluate(`(window.__card.inert = true, 1)`);
      await sleep(100);
      await clear(p);
      await p.evaluate(`(() => { window.__part('${L}5').click(); window.__part('${L}3').click();
        const h = window.__part('${L}0'); h.value = '200'; h.dispatchEvent(new Event('input', { bubbles: true })); h.dispatchEvent(new Event('change', { bubbles: true }));
        const w = window.__part('${L}1'); w.value = '80'; w.dispatchEvent(new Event('input', { bubbles: true })); w.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
      await click(p, await J(p, `window.__center(window.__part('${L}5'))`));
      await sleep(300);
      const inertOn = { page: await page(p), calls: await svc(p) };
      await p.evaluate(`(window.__card.inert = false, 1)`);
      await click(p, await J(p, `window.__center(window.__part('${L}5'))`));
      await sleep(200);
      await p.evaluate(`(window.__card.inert = true, 1)`);
      await p.evaluate(`(${more(RO)}.click(), 1)`);
      await sleep(200);
      const inertMain = { page: await page(p), calls: await svc(p) };
      check('…an inert panel turns no page (Back, a More box) and calls nothing (an effect, the hue and white strips)',
        inertOn.page === 'litur' && inertOn.calls.length === 0 && inertMain.page === '' && inertMain.calls.length === 0, JSON.stringify({ inertOn, inertMain }));
      await p.close();

      // The designer's `page`: what an inert panel shows, held there.
      const pq = await panelPage(CFG, { fleet: '/fake-pages.json' });
      await pq.evaluate(LONG);
      await pq.evaluate(`(() => { window.__turns = []; window.__card.addEventListener('hdd-panel-page', (e) => window.__turns.push(e.detail.page)); return 1; })()`);
      const pageOf = (pg) => J(pg, `window.__card.page`);
      await clear(pq);
      await pq.evaluate(`(window.__card.inert = true, window.__card.page = 'litur', window.__card.updateComplete.then(() => 1))`);
      const held = { page: await pageOf(pq), parts: await shown(pq), long: await J(pq, `window.__liveLong()`) };
      await pq.evaluate(`(window.__card.setConfig(JSON.parse(${JSON.stringify(JSON.stringify(CFG))})), window.__card.updateComplete.then(() => 1))`);
      const heldCfg = await pageOf(pq);
      await pq.evaluate(`(async () => { const c = window.__card, h = c.parentElement; h.removeChild(c); h.appendChild(c); await c.updateComplete; return 1; })()`);
      const heldBack = { page: await pageOf(pq), long: await J(pq, `window.__liveLong()`) };
      await pq.evaluate(`(window.__card.page = 'nope', window.__card.updateComplete.then(() => 1))`);
      const nope = await pageOf(pq);
      await pq.evaluate(`(window.__card.page = 'vifta', window.__card.updateComplete.then(() => 1))`);
      const heldCalls = await svc(pq);
      check('Panel page property: on an inert panel page = litur shows that page (its parts by pages.litur.root.children.N) with no idle timer; a new config and taken off the page and put back keep it; an unknown page is the main one; nothing called',
        held.page === 'litur' && held.parts.length === 6 && held.parts.every(x => x.startsWith(L)) && held.long.length === 0 && heldCfg === 'litur'
        && heldBack.page === 'litur' && heldBack.long.length === 0 && nope === '' && (await pageOf(pq)) === 'vifta' && heldCalls.length === 0,
        JSON.stringify({ held, heldCfg, heldBack, nope, heldCalls }));
      await pq.evaluate(`(window.__card.inert = false, window.__card.updateComplete.then(() => 1))`);
      await sleep(100);
      const live = { page: await pageOf(pq), long: await J(pq, `window.__liveLong()`) };
      await pq.evaluate(`window.__fireLong()`);
      const after = await pageOf(pq);
      await pq.evaluate(`(window.__card.page = 'litur', window.__card.updateComplete.then(() => 1))`);
      const liveSet = { page: await pageOf(pq), long: await J(pq, `window.__liveLong()`) };
      await pq.evaluate(`(window.__card.setConfig(JSON.parse(${JSON.stringify(JSON.stringify(CFG))})), window.__card.updateComplete.then(() => 1))`);
      const liveCfg = await pageOf(pq);
      check('…no longer inert, it is a display again: the idle timer runs (60 s) and turns it to the main page; page set while not inert turns it once; a new config (an edit in the designer) keeps the page it shows while the design has it',
        live.page === 'vifta' && JSON.stringify(live.long) === '[60000]' && after === '' && liveSet.page === 'litur' && JSON.stringify(liveSet.long) === '[60000]' && liveCfg === 'litur',
        JSON.stringify({ live, after, liveSet, liveCfg }));
      // Turned by a press while not inert (Live controls on), then made inert
      // again (Live controls off): that page holds over a new config.
      await pq.evaluate(`(window.__card.page = '', window.__card.updateComplete.then(() => 1))`);
      await click(pq, await J(pq, `window.__center(window.__part('${RO}').parentElement.querySelector('.dz-more'))`));
      await sleep(200);
      const pressed = await pageOf(pq);
      await pq.evaluate(`(window.__card.inert = true, window.__card.setConfig(JSON.parse(${JSON.stringify(JSON.stringify(CFG))})), window.__card.updateComplete.then(() => 1))`);
      const pressedCfg = { page: await pageOf(pq), long: await J(pq, `window.__liveLong()`) };
      const noLitur = { ...CFG, design: { ...PD, root: { ...PD.root, children: PD.root.children.map(c => ({ ...c, more: undefined })) }, pages: { vifta: PD.pages.vifta } } };
      await pq.evaluate(`(window.__card.setConfig(JSON.parse(${JSON.stringify(JSON.stringify(noLitur))})), window.__card.updateComplete.then(() => 1))`);
      const goneCfg = await pageOf(pq);
      check('…a page turned by a press while not inert, then made inert: a new config keeps it, with no idle timer; a config without that page shows the main one',
        pressed === 'litur' && pressedCfg.page === 'litur' && pressedCfg.long.length === 0 && goneCfg === '', JSON.stringify({ pressed, pressedCfg, goneCfg }));
      check('…each turn says so (hdd-panel-page with the page), whatever turned it', JSON.stringify(await J(pq, `window.__turns`)) === JSON.stringify(['litur', '', 'vifta', '', 'litur', '', 'litur', '']),
        JSON.stringify(await J(pq, `window.__turns`)));
      await pq.close();

      // The More box on a 108 × 110 tile.
      const SMALL = { type: 'custom:hdd-room-panel', design: { name: 'Lítið', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
        { type: 'button', entity: 'light.eldhus_rond', more: 'litur', at: at(1, 1, 3, 3) },
        { type: 'text', text: 'Eldhús', at: at(4, 4, 9, 1) },
      ] }, pages: { litur: { root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: at(1, 1, 4, 1) }] } } } } };
      const ps = await panelPage(SMALL, { h: 396, fleet: '/fake-pages.json' });
      const sm = await J(ps, `(() => { const t = window.__part('root.children.0'), m = t.parentElement.querySelector('.dz-more'); const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        return { tile: R(t), box: R(m) }; })()`);
      check('…on a 108 × 110 tile the More box is about 37 px (34 % of the shorter side, capped at 44 px), inside the tile in its top inline-end corner',
        Math.abs(sm.tile.w - 108) <= 2 && Math.abs(sm.tile.h - 110) <= 4 && sm.box.w >= 36 && sm.box.w <= 38 && sized(sm), JSON.stringify(sm));
      await ps.close();

      // A cycle button on a fan of three speeds: each press the next, the word its speed.
      const CYC = { type: 'custom:hdd-room-panel', design: { name: 'Hetta', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
        { type: 'button', entity: 'fan.eldhus_hetta', cycle: true, at: at(1, 1, 4, 4) },
      ] } } };
      const pc = await panelPage(CYC, { fleet: '/fake-pages.json' });
      const cyc = [];
      const cword = () => J(pc, `(() => { const b = window.__part('root.children.0'); return [b.querySelector('.dz-btn-word')?.textContent ?? null, b.classList.contains('dz-on'), b.getAttribute('aria-label')]; })()`);
      const cbtn = await J(pc, `window.__center(window.__part('root.children.0'))`);
      for (let i = 0; i < 4; i++) { await click(pc, cbtn); await sleep(250); cyc.push(await cword()); }
      const cycCalls = await svc(pc);
      await sleep(4500);
      await clear(pc);
      await pc.evaluate(`(window.__part('root.children.0').focus(), 1)`);
      await pc.S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await pc.S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await sleep(250);
      const cycKey = await svc(pc);
      check('…a cycle button on a fan of three speeds: four quick presses from Off send fan.set_percentage 33, 66, 100, then fan.turn_off, the word Low, Mid, High, Off and the on look while it runs, named "<name>, <word>"; Enter steps it',
        JSON.stringify(cycCalls) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 33 }], ['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 66 }],
          ['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 100 }], ['fan', 'turn_off', { entity_id: 'fan.eldhus_hetta' }]])
        && JSON.stringify(cyc) === JSON.stringify([['Low', true, 'Eldhús hetta, Low'], ['Mid', true, 'Eldhús hetta, Mid'], ['High', true, 'Eldhús hetta, High'], ['Off', false, 'Eldhús hetta, Off']])
        && JSON.stringify(cycKey) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 33 }]]), JSON.stringify({ cycCalls, cyc, cycKey }));
      await pc.evaluate(`(window.__card.inert = true, window.__calls.length = 0, window.__part('root.children.0').click(), 1)`);
      await sleep(200);
      check('…an inert panel\'s cycle button calls nothing', (await svc(pc)).length === 0, JSON.stringify(await svc(pc)));
      await pc.close();

      // A series of presses with Home Assistant answering late and out of order
      // (each answer arriving after the next press was asked): what shows ends
      // at the last thing asked for, and nothing is left pending once it is answered.
      const SER = { type: 'custom:hdd-room-panel', design: { name: 'Röð', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
        { type: 'button', entity: 'fan.eldhus_hetta', cycle: true, at: at(1, 1, 4, 4) },
        { type: 'stepper', entity: 'climate.stofa_ofn', at: at(5, 1, 8, 4) },
      ] } } };
      const pr2 = await panelPage(SER, { fleet: '/fake-pages.json' });
      const fanWord = () => J(pr2, `window.__part('root.children.0').querySelector('.dz-btn-word')?.textContent ?? null`);
      const setVal = () => J(pr2, `window.__part('root.children.1').querySelector('.dz-step-val')?.textContent ?? null`);
      const fanAt = await J(pr2, `window.__center(window.__part('root.children.0'))`);
      const plusAt = await J(pr2, `window.__center(window.__part('root.children.1').querySelectorAll('button')[1])`);
      const serFan = (pct) => pr2.evaluate(`window.__push({ 'fan.eldhus_hetta': { state: 'on', attributes: { percentage: ${pct} } } })`);
      const serSet = (t) => pr2.evaluate(`window.__push({ 'climate.stofa_ofn': { attributes: { temperature: ${t} } } })`);
      const series = {};
      await click(pr2, fanAt); await click(pr2, fanAt);
      await serFan(33);
      series.fanStale1 = await fanWord();
      await click(pr2, fanAt);
      await serFan(66);
      series.fanStale2 = await fanWord();
      await serFan(100);
      series.fanDone = [await fanWord(), await J(pr2, `window.__card._pending['fan.eldhus_hetta'] ?? null`)];
      await click(pr2, plusAt); await click(pr2, plusAt);
      await serSet(21.5);
      series.setStale1 = await setVal();
      await click(pr2, plusAt);
      await serSet(22);
      series.setStale2 = await setVal();
      await serSet(22.5);
      series.setDone = [await setVal(), await J(pr2, `window.__card._pending['climate.stofa_ofn'] ?? null`)];
      series.calls = await svc(pr2);
      await pr2.close();
      check('…presses answered late and out of order: a cycle button pressed to Mid then High shows Mid, then High, over the answers for Low and Mid; a thermostat\'s + three times shows 22.0°, then 22.5°, over the answers for 21.5 and 22; each ends with nothing pending',
        series.fanStale1 === 'Mid' && series.fanStale2 === 'High' && JSON.stringify(series.fanDone) === JSON.stringify(['High', null])
        && series.setStale1 === '22.0°' && series.setStale2 === '22.5°' && JSON.stringify(series.setDone) === JSON.stringify(['22.5°', null])
        && JSON.stringify(series.calls) === JSON.stringify([
          ['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 33 }], ['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 66 }],
          ['fan', 'set_percentage', { entity_id: 'fan.eldhus_hetta', percentage: 100 }],
          ['climate', 'set_temperature', { entity_id: 'climate.stofa_ofn', temperature: 21.5 }], ['climate', 'set_temperature', { entity_id: 'climate.stofa_ofn', temperature: 22 }],
          ['climate', 'set_temperature', { entity_id: 'climate.stofa_ofn', temperature: 22.5 }]]), JSON.stringify(series));

      // A fill entity Home Assistant does not have yet when the panel is drawn,
      // then added by a push: the button goes from offline to pressable.
      const LATE = { type: 'custom:hdd-room-panel', fill: { ljos: 'light.eldhus_seinn' }, design: { name: 'Seinn', panel: true, screen: { width: 464, height: 404 },
        blanks: { ljos: { kind: 'light' } }, root: { type: 'canvas', children: [{ type: 'button', blank: 'ljos', at: at(1, 1, 6, 4) }] } } };
      const pl = await panelPage(LATE, { fleet: '/fake-pages.json' });
      const lateBtn = () => J(pl, `(() => { const b = window.__part('root.children.0'); return b ? { off: b.classList.contains('dz-unavailable'), disabled: b.disabled, word: b.querySelector('.dz-btn-word')?.textContent ?? null } : null; })()`);
      const lateBefore = await lateBtn();
      await click(pl, await J(pl, `window.__center(window.__part('root.children.0'))`));
      const lateCallsBefore = await svc(pl);
      await pl.evaluate(`window.__push({ 'light.eldhus_seinn': { state: 'off', attributes: { friendly_name: 'Eldhús seinn', supported_color_modes: ['onoff'] } } })`);
      const lateAfter = await lateBtn();
      await click(pl, await J(pl, `window.__center(window.__part('root.children.0'))`));
      const lateCalls = await svc(pl);
      await pl.close();
      check('…a fill entity missing when the panel is drawn: offline and pressing nothing; once a push brings it, pressable, and a tap turns it on once',
        lateBefore?.off === true && lateBefore.disabled === true && lateCallsBefore.length === 0 && lateAfter?.off === false && lateAfter.disabled === false
        && JSON.stringify(lateCalls) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'light.eldhus_seinn' }]]), JSON.stringify({ lateBefore, lateCallsBefore, lateAfter, lateCalls }));

      // #89's config: a light's more: and pages:.
      const OLD = { type: 'custom:hdd-room-panel', title: 'Eldhús', temperature: 'sensor.stofa_hiti',
        lights: [{ entity: 'light.eldhus_rond', name: 'Rönd', more: 'vifta' }, 'light.eldhus_lampi', { entity: 'light.eldhus_loft', more: 'enginn' }],
        pages: { vifta: { root: { type: 'canvas', children: [
          { type: 'button', entity: 'script.eldhus_kaffi', at: at(1, 1, 6, 10) },
          { type: 'button', entity: 'script.eldhus_bless', at: at(7, 1, 6, 10) },
          { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', at: at(1, 11, 12, 8) },
          { type: 'button', go: 'back', at: at(1, 19, 12, 8) },
        ] } } } };
      const po = await panelPage(OLD, { fleet: '/fake-pages.json' });
      const om = await J(po, `(() => { const ms = [...window.__card.shadowRoot.querySelectorAll('.dz-more')]; return { n: ms.length, label: ms[0]?.getAttribute('aria-label') ?? null }; })()`);
      await clear(po);
      await click(po, await J(po, `window.__center(window.__card.shadowRoot.querySelector('.dz-more'))`));
      await sleep(200);
      const oPage = { page: await page(po), parts: await shown(po), calls: await svc(po) };
      await click(po, await J(po, `window.__center(window.__part('pages.vifta.root.children.0'))`));
      await sleep(200);
      const oScript = await svc(po);
      await click(po, await J(po, `window.__center(window.__part('pages.vifta.root.children.3'))`));
      await sleep(200);
      const oBack = await page(po);
      check('…#89\'s config with pages: and a light\'s more: one More box (the more naming no page dropped, no error), its page by a tap with no call, a script on it, Back',
        !po.threw && om.n === 1 && om.label === 'More: Rönd' && oPage.page === 'vifta' && oPage.parts.length === 4 && oPage.calls.length === 0
        && JSON.stringify(oScript) === JSON.stringify([['script', 'turn_on', { entity_id: 'script.eldhus_kaffi' }]]) && oBack === '', JSON.stringify({ om, oPage, oScript, oBack }));
      await po.close();
      const BAD = { ...OLD, pages: { vifta: { root: { type: 'row', children: [] } } } };
      const pb = await panelPage(BAD, { fleet: '/fake-pages.json' });
      const bad = await J(pb, `window.__card.shadowRoot.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
      check('…pages that are not valid draw the error tile with the first message in words', !!bad && bad.includes("a page's root must be a canvas: the whole screen") && !bad.includes('pages.'), JSON.stringify(bad));
      await pb.close();

      // A slider's name: its caption over the slider, the name and the value.
      // Saturation; the hue keeping the light's saturation; a brightness slider
      // and a dim drag that never send 0 (unless the design sets min: 0).
      const NS = { type: 'custom:hdd-room-panel', design: { name: 'Eldhús', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
        { type: 'slider', of: 'brightness', entity: 'light.stofa_ljos_1', name: 'Birta', at: at(1, 1, 12, 1) },
        { type: 'slider', of: 'white', entity: 'light.eldhus_rond', name: 'Hvítt', at: at(1, 2, 12, 1) },
        { type: 'slider', of: 'saturation', entity: 'light.eldhus_rond', name: 'Mettun', at: at(1, 3, 12, 1) },
        { type: 'slider', of: 'hue', entity: 'light.eldhus_rond', name: 'Litur', at: at(1, 4, 12, 1) },
        { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', name: 'Hlýtt', at: at(1, 5, 12, 1) },
        { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', name: 'Vifta', at: at(1, 6, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.stofa_ljos_3', at: at(1, 7, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.stofa_ljos_3', min: 0, at: at(1, 8, 12, 1) },
        { type: 'button', entity: 'light.eldhus_loft', dim: true, at: at(1, 9, 12, 2) },
      ] } } };
      const pn = await panelPage(NS, { fleet: '/fake-pages.json' });
      const nsErr = await J(pn, `window.__card.shadowRoot.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
      check('Panel card: a design with named sliders, a saturation slider and min: 0 is drawn (no error tile)', nsErr === null, JSON.stringify(nsErr));
      if (nsErr === null) {
      const caps = () => J(pn, `[0, 1, 2, 3, 4, 5, 6].map(i => { const s = window.__part('root.children.' + i); if (!s) return { missing: i }; const c = s.parentElement.querySelector(':scope > .dz-cap');
        if (!c) return { label: s.getAttribute('aria-label'), text: null };
        const cr = c.getBoundingClientRect(), sr = s.getBoundingClientRect(); const x = cr.left + Math.min(cr.width, 20) / 2, y = cr.top + cr.height / 2;
        return { text: c.textContent, label: s.getAttribute('aria-label'), hidden: c.getAttribute('aria-hidden'), pe: getComputedStyle(c).pointerEvents,
          inside: cr.left >= sr.left - .5 && cr.top >= sr.top - .5 && cr.right <= sr.right + .5 && cr.bottom <= sr.bottom + .5 && cr.top - sr.top < 10,
          side: cr.left - sr.left < 16 ? 'start' : sr.right - cr.right < 16 ? 'end' : 'middle',
          under: window.__card.shadowRoot.elementFromPoint(x, y) === s, h: cr.height, fs: parseFloat(getComputedStyle(c).fontSize) }; })`);
      const c0 = await caps();
      // The thumb in the first third puts the caption at the end: white 20 of 100, hue 30 of 359, 3000 K of 2200–6500.
      const SIDES = ['start', 'end', 'start', 'end', 'end', 'start'];
      await shot2(pn, 'panel-named-sliders.png');
      check('Panel card, a slider\'s name: each named slider draws its caption inside its box, at the top inline-start corner, or the inline-end one while the thumb is in the first third — "Birta 78 %", "Hvítt 20 %" (end), "Mettun 100 %", "Litur 30°" (end), "Hlýtt 3000 K" (end), "Vifta Low" (a three-speed fan\'s word) —, hidden from a screen reader, taking no pointer events, over the slider itself, at least 10 px; the slider named by the name; an unnamed slider has none',
        JSON.stringify(c0.filter((_, i) => i < 6).map(c => c.text)) === JSON.stringify(['Birta 78 %', 'Hvítt 20 %', 'Mettun 100 %', 'Litur 30°', 'Hlýtt 3000 K', 'Vifta Low'])
        && JSON.stringify(c0.filter((_, i) => i < 6).map(c => c.label)) === JSON.stringify(['Birta', 'Hvítt', 'Mettun', 'Litur', 'Hlýtt', 'Vifta'])
        && c0.filter((_, i) => i < 6).every(c => c.hidden === 'true' && c.pe === 'none' && c.inside && c.under && c.fs >= 10)
        && JSON.stringify(c0.filter((_, i) => i < 6).map(c => c.side)) === JSON.stringify(SIDES)
        && c0[6].text === null && c0[6].label === 'Stofa ljós 3', JSON.stringify(c0));
      const sat = await J(pn, `(() => { const s = window.__part('root.children.2'); return { cls: s.className, min: s.min, max: s.max, value: s.value, hue: s.style.getPropertyValue('--dz-hue'), bg: getComputedStyle(s).backgroundImage }; })()`);
      check('…a saturation slider: a strip 0–100 at the light\'s saturation (100), its track white to the light\'s hue (30°)',
        /dz-kelvin dz-saturation/.test(sat.cls) && sat.min === '0' && sat.max === '100' && sat.value === '100' && sat.hue === '30' && /rgb\(255, 255, 255\)/.test(sat.bg) && /rgb\(255, 128, 0\)/.test(sat.bg), JSON.stringify(sat));
      // A press on the caption drags the slider under it: the saturation, from its start to two thirds along.
      await clear(pn);
      const sr = await J(pn, `(() => { const s = window.__part('root.children.2').getBoundingClientRect(), c = window.__part('root.children.2').parentElement.querySelector('.dz-cap').getBoundingClientRect();
        return { l: s.left, w: s.width, cx: c.left + Math.min(c.width, 20) / 2, cy: c.top + c.height / 2 }; })()`);
      await mouseP(pn, 'mousePressed', { x: sr.cx, y: sr.cy }, 1);
      for (let i = 1; i <= 10; i++) { await sleep(40); await mouseP(pn, 'mouseMoved', { x: sr.cx + (sr.l + sr.w * 2 / 3 - sr.cx) * i / 10, y: sr.cy }, 1); }
      const midCap = (await caps())[2].text;
      await mouseP(pn, 'mouseReleased', { x: sr.l + sr.w * 2 / 3, y: sr.cy }, 0);
      await sleep(300);
      const dragSat = await svc(pn);
      const lastSat = dragSat.at(-1)?.[2].hs_color?.[1];
      const endCap = (await caps())[2].text;
      check('…a press on the caption drags the slider: light.turn_on hs_color with the light\'s hue (30) kept, ending about two thirds along; the caption follows the drag',
        dragSat.length >= 1 && dragSat.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === 'light.eldhus_rond' && Object.keys(c[2]).join() === 'entity_id,hs_color' && c[2].hs_color[0] === 30)
        && Math.abs(lastSat - 67) <= 3 && /^Mettun \d+ %$/.test(midCap) && midCap !== 'Mettun 100 %' && endCap === `Mettun ${lastSat} %`, JSON.stringify({ dragSat, midCap, endCap }));
      // By arrow keys, once each pending value has had its time: saturation keeps the hue; the hue keeps a saturation of 40, and sends 100 from 0.
      await sleep(4300);
      await pn.evaluate(`window.__push({ 'light.eldhus_rond': { attributes: { hs_color: [200, 40] } } }).then(() => 1)`);
      await clear(pn);
      await pn.evaluate(`(window.__part('root.children.2').focus(), 1)`);
      await keyP(pn, 'ArrowLeft');
      await sleep(200);
      const satKey = await svc(pn);
      await sleep(4300);
      await pn.evaluate(`window.__push({ 'light.eldhus_rond': { attributes: { hs_color: [30, 40] } } }).then(() => 1)`);
      await clear(pn);
      await pn.evaluate(`(window.__part('root.children.3').focus(), 1)`);
      await keyP(pn, 'ArrowRight');
      await sleep(200);
      const hue40 = await svc(pn);
      const hueCap = (await caps())[3].text;
      await sleep(4300);
      await pn.evaluate(`window.__push({ 'light.eldhus_rond': { attributes: { hs_color: [31, 0] } } }).then(() => 1)`);
      await clear(pn);
      await pn.evaluate(`(window.__part('root.children.3').focus(), 1)`);
      await keyP(pn, 'ArrowRight');
      await sleep(200);
      const hue0 = await svc(pn);
      check('…the saturation by arrow key keeps the light\'s hue (hs_color [200, 39]); the hue keeps a saturation of 40 ([31, 40], the caption "Litur 31°") and sends 100 from 0 ([32, 100])',
        JSON.stringify(satKey) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', hs_color: [200, 39] }]])
        && JSON.stringify(hue40) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', hs_color: [31, 40] }]]) && hueCap === 'Litur 31°'
        && JSON.stringify(hue0) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', hs_color: [32, 100] }]]), JSON.stringify({ satKey, hue40, hueCap, hue0 }));
      // Brightness: dragged past its bottom, 1; with min: 0, 0. A named one's caption follows the drag.
      const toBottom = async (path) => {
        await clear(pn);
        const r = await J(pn, `(() => { const b = window.__part('${path}').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
        const y = r.t + r.h / 2;
        await mouseP(pn, 'mousePressed', { x: r.l + r.w / 2, y }, 1);
        for (let i = 1; i <= 10; i++) { await sleep(30); await mouseP(pn, 'mouseMoved', { x: r.l + r.w / 2 - (r.w / 2 + 40) * i / 10, y }, 1); }
        await mouseP(pn, 'mouseReleased', { x: r.l - 40, y }, 0);
        await sleep(300);
        return svc(pn);
      };
      const mins = await J(pn, `['root.children.0', 'root.children.6', 'root.children.7'].map(p => window.__part(p).min)`);
      const b1 = await toBottom('root.children.6'), b0 = await toBottom('root.children.7'), bn = await toBottom('root.children.0');
      const bnCap = (await caps())[0].text;
      check('…a brightness slider\'s lowest value is 1: dragged past its bottom it sends light.turn_on brightness_pct 1; with min: 0 it sends 0; a named one says "Birta 1 %" at the bottom',
        JSON.stringify(mins) === JSON.stringify(['1', '1', '0'])
        && JSON.stringify(b1) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_ljos_3', brightness_pct: 1 }]])
        && JSON.stringify(b0) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_ljos_3', brightness_pct: 0 }]])
        && JSON.stringify(bn) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_ljos_1', brightness_pct: 1 }]]) && bnCap === 'Birta 1 %', JSON.stringify({ mins, b1, b0, bn, bnCap }));
      // A dimming button held and dragged past its start: the light stays on at 1 %.
      await clear(pn);
      const dr = await J(pn, `(() => { const b = window.__part('root.children.8').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
      const dy = dr.t + dr.h / 2, dx = dr.l + dr.w * 0.5;
      await mouseP(pn, 'mousePressed', { x: dx, y: dy }, 1);
      await sleep(520);
      for (let i = 1; i <= 16; i++) { await sleep(30); await mouseP(pn, 'mouseMoved', { x: dx - (dr.w * 0.5 + 60) * i / 16, y: dy }, 1); }
      await sleep(250);
      await mouseP(pn, 'mouseReleased', { x: dr.l - 60, y: dy }, 0);
      await sleep(300);
      const dimLow = await svc(pn);
      check('…a dimming button held and dragged past its start sends light.turn_on brightness_pct down to 1, never 0 and never a turn_off',
        dimLow.length >= 1 && dimLow.every(c => c[0] === 'light' && c[1] === 'turn_on' && c[2].entity_id === 'light.eldhus_loft' && c[2].brightness_pct >= 1) && dimLow.at(-1)[2].brightness_pct === 1,
        JSON.stringify(dimLow));
      // A named brightness slider dragged, then any state push: the caption is
      // Lit's and still redraws, and so does every other part (the hue slider);
      // nothing throws in a render.
      await sleep(4300);
      await pn.evaluate(`(() => { window.__errs = []; addEventListener('error', (e) => window.__errs.push(String(e.message)));
        addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason?.message ?? e.reason))); return 1; })()`);
      await clear(pn);
      const br = await J(pn, `(() => { const b = window.__part('root.children.0').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
      const by = br.t + br.h / 2;
      await mouseP(pn, 'mousePressed', { x: br.l + br.w * 0.9, y: by }, 1);
      for (let i = 1; i <= 10; i++) { await sleep(30); await mouseP(pn, 'mouseMoved', { x: br.l + br.w * (0.9 - 0.4 * i / 10), y: by }, 1); }
      const midB = (await caps())[0].text;
      await mouseP(pn, 'mouseReleased', { x: br.l + br.w * 0.5, y: by }, 0);
      await sleep(300);
      const sentB = (await svc(pn)).at(-1)?.[2]?.brightness_pct;
      const push1 = await J(pn, `window.__push({ 'light.stofa_ljos_1': { state: 'on', attributes: { brightness: ${Math.round(((sentB ?? 50) * 255) / 100)} } }, 'light.eldhus_rond': { attributes: { hs_color: [100, 50] } } }).then(() => 'ok', (e) => String(e?.message ?? e))`);
      const after1 = await J(pn, `({ caps: [0, 3].map(i => window.__part('root.children.' + i)?.parentElement.querySelector(':scope > .dz-cap')?.textContent ?? null), hue: window.__part('root.children.3')?.value })`);
      const push2 = await J(pn, `window.__push({ 'light.stofa_ljos_1': { state: 'on', attributes: { brightness: 230 } }, 'light.eldhus_rond': { attributes: { hs_color: [150, 50] } } }).then(() => 'ok', (e) => String(e?.message ?? e))`);
      await sleep(200);
      const after2 = await J(pn, `({ caps: [0, 3].map(i => window.__part('root.children.' + i)?.parentElement.querySelector(':scope > .dz-cap')?.textContent ?? null), hue: window.__part('root.children.3')?.value, b: window.__part('root.children.0')?.value, errs: window.__errs })`);
      check('…a named brightness slider dragged, then a state push changing its caption: the caption follows the drag ("Birta N %"), and after each push it and the hue slider redraw ("Birta 90 %", "Litur 150°", the hue at 150), nothing thrown',
        /^Birta \d+ %$/.test(midB ?? '') && midB !== 'Birta 78 %' && typeof sentB === 'number' && push1 === 'ok' && push2 === 'ok'
        && after1.caps[0] === `Birta ${sentB} %` && after1.caps[1] === 'Litur 100°' && after1.hue === '100'
        && JSON.stringify(after2.caps) === JSON.stringify(['Birta 90 %', 'Litur 150°']) && after2.hue === '150' && after2.b === '90' && after2.errs.length === 0,
        JSON.stringify({ midB, sentB, push1, after1, push2, after2 }));
      const rel = await brightnessRelease(pn, `window.__part('root.children.0')`, `window.__part('root.children.0').parentElement.querySelector(':scope > .dz-cap')?.textContent ?? null`);
      check('…a brightness slider dragged and let go makes exactly one call, on the release (none mid-drag); a thumb resting 4.6 s mid-drag keeps its value and caption, and the release sends that value; ten ArrowRight repeats send one call at once, then at most one every 200 ms and the last, where the thumb ended; an inert panel calls nothing',
        oneCallPerRelease(rel, 'light.stofa_ljos_1'), JSON.stringify(rel));
      const edges = await brightnessEdges(pn, `window.__part('root.children.0')`);
      check('…by touch, dragged and lifted, and dragged and cancelled: one call each, the value the thumb was let go at; a release ending where the one before ended, its change coming after the release: one call, that value',
        oneCallEachEdge(edges, 'light.stofa_ljos_1'), JSON.stringify(edges));
      await pn.evaluate(`(window.__card.inert = true, window.__calls.length = 0, 1)`);
      await pn.evaluate(`(window.__part('root.children.2').focus(), 1)`);
      await keyP(pn, 'ArrowLeft');
      await sleep(200);
      check('…an inert panel\'s saturation slider calls nothing', (await svc(pn)).length === 0, JSON.stringify(await svc(pn)));
      }
      await pn.close();
    }
  }

  // ── The page controls on the main card: a free tile's script button with data
  // and a cycling fan, on entities on no device ──
  {
    const T = { name: 'Vifta', free: true, root: { type: 'canvas', children: [
      { type: 'button', entity: 'script.stofa_timi', name: '4 klst', data: { hours: '4', quiet: true }, at: at(1, 1, 4, 3) },
      { type: 'button', entity: 'fan.stofa_vifta', cycle: true, at: at(5, 1, 4, 3) },
      { type: 'button', entity: 'fan.stofa_sog', cycle: true, at: at(9, 1, 4, 3) },
    ] } };
    const pv = await mount({ type: 'custom:ha-device-dashboard', designs: { vifta: T }, special_tiles: [{ design: 'vifta' }] }, '/fake-act2.json');
    await pv.evaluate(`(() => { const r = window.__card.shadowRoot;
      window.__part = (path) => r.querySelector('.special-grid [data-p="' + path + '"]');
      window.__w = (path) => { const b = window.__part(path); return b && [b.querySelector('.dz-btn-word')?.textContent ?? null, b.classList.contains('dz-on'), b.getAttribute('aria-label')]; };
      return 1; })()`);
    const calls = () => J(pv, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
    const at0 = await J(pv, `[window.__w('root.children.0'), window.__w('root.children.1'), window.__w('root.children.2')]`);
    await click(pv, await J(pv, `window.__center(window.__part('root.children.0'))`));
    await sleep(200);
    const scr = await calls();
    await pv.evaluate(`(window.__calls.length = 0, 1)`);
    const words = [];
    const fan = await J(pv, `window.__center(window.__part('root.children.1'))`);
    for (let i = 0; i < 2; i++) { await click(pv, fan); await sleep(250); words.push(await J(pv, `window.__w('root.children.1')`)); }
    const sog = await J(pv, `window.__center(window.__part('root.children.2'))`);
    await click(pv, sog); await sleep(250); words.push(await J(pv, `window.__w('root.children.2')`));
    const fans = await calls();
    check('The main card\'s free tile: a script button with data is one script.turn_on with the data as variables; a cycling fan of three speeds steps 33, then 66 (Low, Mid), one with no speeds turns on (On), each named "<name>, <word>"',
      JSON.stringify(scr) === JSON.stringify([['script', 'turn_on', { entity_id: 'script.stofa_timi', variables: { hours: '4', quiet: true } }]])
      && JSON.stringify(fans) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.stofa_vifta', percentage: 33 }], ['fan', 'set_percentage', { entity_id: 'fan.stofa_vifta', percentage: 66 }],
        ['fan', 'turn_on', { entity_id: 'fan.stofa_sog' }]])
      && JSON.stringify(at0.slice(1)) === JSON.stringify([['Off', false, 'Stofa vifta, Off'], ['Off', false, 'Stofa sog, Off']]) && at0[0][2] === null
      && JSON.stringify(words) === JSON.stringify([['Low', true, 'Stofa vifta, Low'], ['Mid', true, 'Stofa vifta, Mid'], ['On', true, 'Stofa sog, On']]), JSON.stringify({ at0, scr, fans, words }));
    await pv.evaluate(`(window.__card.inert = true, window.__calls.length = 0, window.__part('root.children.0').click(), window.__part('root.children.1').click(), 1)`);
    await sleep(200);
    check('…an inert card\'s script and cycle buttons call nothing', (await calls()).length === 0, JSON.stringify(await calls()));
    await pv.close();
  }

  // ── A free tile's named sliders, saturation and a brightness slider that
  // never sends 0, on a colour light on no device ──
  {
    const T = { name: 'Litur', free: true, root: { type: 'canvas', children: [
      { type: 'slider', of: 'saturation', entity: 'light.stofa_litur', name: 'Mettun', at: at(1, 1, 12, 2) },
      { type: 'slider', of: 'hue', entity: 'light.stofa_litur', name: 'Litur', at: at(1, 3, 12, 2) },
      { type: 'slider', of: 'brightness', entity: 'light.stofa_litur', at: at(1, 5, 12, 2) },
      { type: 'slider', of: 'brightness', entity: 'light.stofa_litur', name: 'Birta', at: at(1, 7, 12, 2) },
    ] } };
    const pf = await mount({ type: 'custom:ha-device-dashboard', designs: { litur: T }, special_tiles: [{ design: 'litur' }] }, '/fake-act2.json');
    await pf.evaluate(`(() => { const r = window.__card.shadowRoot;
      window.__part = (path) => r.querySelector('.special-grid [data-p="' + path + '"]');
      window.__cap = (path) => window.__part(path)?.parentElement.querySelector(':scope > .dz-cap')?.textContent ?? null;
      return 1; })()`);
    const calls = () => J(pf, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
    const key = async (path, k) => {
      const code = { ArrowRight: 39, ArrowLeft: 37 }[k];
      await pf.evaluate(`(window.__part('${path}')?.focus(), 1)`);
      await pf.S('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code });
      await pf.S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
      await sleep(250);
    };
    const look = await J(pf, `({ caps: [window.__cap('root.children.0'), window.__cap('root.children.1'), window.__cap('root.children.2')],
      labels: ['root.children.0', 'root.children.1'].map(p => window.__part(p)?.getAttribute('aria-label') ?? null), min: window.__part('root.children.2')?.min ?? null })`);
    await pf.evaluate(`(window.__calls.length = 0, 1)`);
    await key('root.children.0', 'ArrowLeft');
    await key('root.children.1', 'ArrowRight');
    const hs = await calls();
    const after = await J(pf, `[window.__cap('root.children.0'), window.__cap('root.children.1')]`);
    check('The main card\'s free tile: named sliders draw "Mettun 40 %" and "Litur 120°" and are named by their names, an unnamed one has no caption; the saturation keeps the hue ([120, 39]) and the hue then keeps the saturation asked for ([121, 39]), the captions following; a brightness slider starts at 1',
      JSON.stringify(look) === JSON.stringify({ caps: ['Mettun 40 %', 'Litur 120°', null], labels: ['Mettun', 'Litur'], min: '1' })
      && JSON.stringify(hs) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_litur', hs_color: [120, 39] }], ['light', 'turn_on', { entity_id: 'light.stofa_litur', hs_color: [121, 39] }]])
      && JSON.stringify(after) === JSON.stringify(['Mettun 39 %', 'Litur 121°']), JSON.stringify({ look, hs, after }));
    await pf.evaluate(`(window.__calls.length = 0, 1)`);
    const r = await J(pf, `(() => { const b = window.__part('root.children.2')?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 }; return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
    const y = r.t + r.h / 2;
    await pf.S('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.l + r.w / 2, y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 10; i++) { await sleep(30); await pf.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.l + r.w / 2 - (r.w / 2 + 40) * i / 10, y, button: 'left', buttons: 1 }); }
    await pf.S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.l - 40, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
    const low = await calls();
    check('…its brightness slider dragged past its bottom sends light.turn_on brightness_pct 1',
      JSON.stringify(low) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_litur', brightness_pct: 1 }]]), JSON.stringify(low));
    // The named brightness slider dragged, then pushes: its caption and the hue
    // slider redraw, nothing thrown.
    await sleep(4300);
    await pf.evaluate(`(() => { window.__errs = []; addEventListener('error', (e) => window.__errs.push(String(e.message)));
      addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason?.message ?? e.reason))); return 1; })()`);
    await pf.evaluate(`(window.__calls.length = 0, 1)`);
    const fr = await J(pf, `(() => { window.__part('root.children.3')?.scrollIntoView({ block: 'center' }); const b = window.__part('root.children.3')?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 }; return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
    const fy = fr.t + fr.h / 2;
    await pf.S('Input.dispatchMouseEvent', { type: 'mousePressed', x: fr.l + fr.w * 0.9, y: fy, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 10; i++) { await sleep(30); await pf.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fr.l + fr.w * (0.9 - 0.6 * i / 10), y: fy, button: 'left', buttons: 1 }); }
    const fMid = await J(pf, `window.__cap('root.children.3')`);
    await pf.S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: fr.l + fr.w * 0.3, y: fy, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
    const fSent = (await calls()).at(-1)?.[2]?.brightness_pct;
    const fPush = async (b, hs) => J(pf, `(async () => { const states = { ...window.__hass.states }; const st = states['light.stofa_litur'];
      states['light.stofa_litur'] = { ...st, state: 'on', attributes: { ...st.attributes, brightness: ${b}, hs_color: ${JSON.stringify(hs)} } };
      window.__hass = { ...window.__hass, states }; window.__card.hass = window.__hass;
      await new Promise(r => setTimeout(r, 120)); return window.__card.updateComplete.then(() => 'ok', (e) => String(e?.message ?? e)); })()`);
    const fp1 = await fPush(Math.round(((fSent ?? 50) * 255) / 100), [100, 40]);
    const fa1 = await J(pf, `[window.__cap('root.children.3'), window.__cap('root.children.1'), window.__part('root.children.1')?.value]`);
    const fp2 = await fPush(230, [150, 40]);
    await sleep(200);
    const fa2 = await J(pf, `({ v: [window.__cap('root.children.3'), window.__cap('root.children.1'), window.__part('root.children.1')?.value, window.__part('root.children.3')?.value], errs: window.__errs })`);
    check('…its named brightness slider dragged, then a state push changing its caption: the caption follows the drag, and after each push it and the hue slider redraw ("Birta 90 %", "Litur 150°"), nothing thrown',
      /^Birta \d+ %$/.test(fMid ?? '') && typeof fSent === 'number' && fp1 === 'ok' && fp2 === 'ok'
      && JSON.stringify(fa1) === JSON.stringify([`Birta ${fSent} %`, 'Litur 100°', '100'])
      && JSON.stringify(fa2.v) === JSON.stringify(['Birta 90 %', 'Litur 150°', '150', '90']) && fa2.errs.length === 0, JSON.stringify({ fMid, fSent, fp1, fa1, fp2, fa2 }));
    const frel = await brightnessRelease(pf, `window.__part('root.children.3')`, `window.__cap('root.children.3')`);
    check('…its brightness slider dragged and let go makes exactly one call, on the release (none mid-drag); a thumb resting 4.6 s keeps its value and caption, the release sending that value; ten ArrowRight repeats send one call at once, then at most one every 200 ms and the last, where the thumb ended; an inert card calls nothing',
      oneCallPerRelease(frel, 'light.stofa_litur'), JSON.stringify(frel));
    const fedges = await brightnessEdges(pf, `window.__part('root.children.3')`);
    check('…by touch, dragged and lifted, and dragged and cancelled: one call each, the value the thumb was let go at; a release ending where the one before ended, its change coming after the release: one call, that value',
      oneCallEachEdge(fedges, 'light.stofa_litur'), JSON.stringify(fedges));
    await pf.evaluate(`(window.__card.inert = true, window.__calls.length = 0, 1)`);
    await key('root.children.0', 'ArrowLeft');
    check('…an inert card\'s saturation slider calls nothing', (await calls()).length === 0, JSON.stringify(await calls()));
    await pf.close();
  }

  // A registry change with the same states: a device renamed in Home Assistant,
  // then a room renamed. Home Assistant hands over new devices / areas objects
  // and nothing else changes, so no state push would ever redraw the card.
  const pr = await mount({ type: 'custom:ha-device-dashboard' });
  const renamed = await J(pr, `(async () => {
    const c = window.__card; const settle = async () => { await new Promise(r => setTimeout(r, 300)); await c.updateComplete; };
    const h1 = { ...window.__hass, devices: { ...window.__hass.devices, pm2: { ...window.__hass.devices.pm2, name_by_user: 'Stofa tvöfaldur' } } };
    window.__hass = h1; c.hass = h1; await settle();
    const dev = c.shadowRoot.textContent.includes('Stofa tvöfaldur');
    const h2 = { ...h1, areas: { ...h1.areas, eldhus: { ...h1.areas.eldhus, name: 'Eldhúsið' } } };
    window.__hass = h2; c.hass = h2; await settle();
    return { dev, area: c.shadowRoot.textContent.includes('Eldhúsið') }; })()`);
  await pr.close();
  check('a device renamed in Home Assistant, then a room renamed, with no state change: each redraws at once',
    renamed.dev && renamed.area, JSON.stringify(renamed));

  // One tile whose entity has an attribute of a shape nobody expected (an
  // effect list as one string): that tile says it could not be drawn, the
  // others draw as always, in the block tile and in the light tile.
  for (const style of [undefined, 'light-control']) {
    let thrown;
    try {
      const pt = await mount({ type: 'custom:ha-device-dashboard', show_rooms: false, ...(style ? { tile_style: style } : {}) }, '/fake-throw.json');
      thrown = await J(pt, `(() => { const r = window.__card.shadowRoot;
        const failed = [...r.querySelectorAll('.tile--failed')].map(t => [...t.children].map(c => c.textContent.trim()).join(' | '));
        return { failed, tiles: r.querySelectorAll('.tile').length, eldhus: !!window.__tile('Eldhús relay') }; })()`);
      await pt.close();
    } catch (err) { thrown = { failed: [], mount: String(err.message).substring(0, 200) }; }
    check(`a tile that throws while it is built (${style ?? 'default'} style) draws its name and one line; every other tile draws`,
      thrown.failed.length === 1 && thrown.failed[0] === 'Herbergi dimmer | This device could not be drawn.' && thrown.tiles > 5 && thrown.eldhus,
      JSON.stringify(thrown));
  }

  // translated readings
  const p3 = await mount(ON_CONFIG, '/fake-is.json');
  const is = await J(p3, `({ pm1: window.__tile('Eldhús relay').textContent.replace(/\\s+/g, ' '),
    una: window.__tile('Bílskúr relay').textContent.replace(/\\s+/g, ' ') })`);
  check('in Icelandic, online reads Tengt', /Tengt/.test(is.pm1) && !/Online/.test(is.pm1), is.pm1);
  await p3.close();

  if (WRITE_BASELINE) {
    writeFileSync(BASELINE_FILE, JSON.stringify(recorded, null, 1) + '\n');
    console.log(`\nwrote ${BASELINE_FILE}: ${Object.entries(recorded).map(([k, v]) => `${k} ${Object.keys(v).length} tiles`).join(', ')}`);
  }
  console.log(fails ? `\nON STATE: ${fails} FAILED` : '\nON STATE OK');
  return fails;
}

// ── How the cards act: touch, strips, confirm_off, refused calls ─────────────
// Both hosts, by real touch events (CDP) where a finger matters. Invented
// names; every call goes to the spy, which refuses when `__refuseService` is set.

const ACT_PANEL_MOUNT = (config, fleetUrl) => `(async () => {
  const snap = await (await fetch(${JSON.stringify(fleetUrl)})).json();
  window.__calls = [];
  const hass = { ...snap, callService: (domain, service, data) => { window.__calls.push({ kind: 'service', domain, service, data });
    return window.__refuseService ? Promise.reject(new Error('refused')) : Promise.resolve(); } };
  window.__hass = hass;
  const host = document.getElementById('host'); host.style.cssText = 'width:464px;padding:0';
  await customElements.whenDefined('hdd-room-panel');
  const card = document.createElement('hdd-room-panel');
  window.__card = card;
  card.setConfig(${JSON.stringify(config)});
  card.hass = hass;
  host.appendChild(card);
  await card.updateComplete; await new Promise(r => setTimeout(r, 750)); await card.updateComplete;
  window.__calls.length = 0;
  window.__push = async (changes) => {
    const states = { ...window.__hass.states };
    for (const [id, c] of Object.entries(changes)) states[id] = { ...states[id], ...(c.state !== undefined ? { state: c.state } : {}), attributes: { ...states[id]?.attributes, ...(c.attributes ?? {}) } };
    window.__hass = { ...window.__hass, states }; card.hass = window.__hass;
    await new Promise(r => setTimeout(r, 60)); await card.updateComplete;
  };
  const r = card.shadowRoot;
  window.__part = (path) => r.querySelector('[data-p="' + path + '"]');
  window.__center = (el) => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  return 1; })()`;

/** The CPU slow-downs the touch checks run at (`Emulation.setCPUThrottlingRate`). */
const THROTTLES = [1, 6];

async function runActing(b, port) {
  let fails = 0;
  const check = (name, cond, detail = '') => {
    console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail && !cond ? ' — ' + detail : ''}`);
    if (!cond) fails++;
  };
  const J = (p, expr) => p.evaluate(`(async () => JSON.stringify(await (${expr})))()`).then((s) => JSON.parse(s));
  const svc = (p) => J(p, `window.__calls.filter(c => c.kind === 'service').map(c => [c.domain, c.service, c.data])`);
  const clear = (p) => p.evaluate(`(window.__calls.length = 0, 1)`);
  const at = (x, y, w, h) => ({ x, y, w, h });
  const click = async (p, xy) => {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await p.S('Input.dispatchMouseEvent', { type, x: xy.x, y: xy.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
      await sleep(40);
    }
    await sleep(200);
  };
  const touch = (p, type, pts) => p.S('Input.dispatchTouchEvent', { type, touchPoints: pts.map(q => ({ x: q.x, y: q.y })) });
  /** A finger's quick tap, as a wall display's touch screen sends it. */
  const tapAt = async (p, xy) => { await touch(p, 'touchStart', [xy]); await sleep(60); await touch(p, 'touchEnd', []); await sleep(500); };
  const centre = (p, path) => J(p, `window.__center(window.__part(${JSON.stringify(path)}))`);
  /** `throttle` slows the page's CPU that many times (CDP), as a slow phone or
   *  CI's runner is: the touch checks run at 1 and at 6. */
  const panel = async (config, { fleet = '/fake-pages.json', w = 464, h = 404, touchOn = false, throttle = 1 } = {}) => {
    const p = await b.page();
    await p.S('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    await p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    if (touchOn) await p.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (throttle > 1) await p.S('Emulation.setCPUThrottlingRate', { rate: throttle });
    await p.S('Page.navigate', { url: `http://127.0.0.1:${port}/?b=branch` });
    await sleep(800);
    await p.evaluate(ACT_PANEL_MOUNT(config, fleet));
    return p;
  };
  const card = async (config, fleet, { touchOn = false, throttle = 1 } = {}) => {
    const p = await b.page();
    await p.S('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    await p.S('Emulation.setDeviceMetricsOverride', { width: 1200, height: 1400, deviceScaleFactor: 1, mobile: false });
    if (touchOn) await p.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (throttle > 1) await p.S('Emulation.setCPUThrottlingRate', { rate: throttle });
    await p.S('Page.navigate', { url: `http://127.0.0.1:${port}/?b=branch` });
    await sleep(800);
    await p.evaluate(MOUNT(fleet, config));
    await p.evaluate(`(() => { const r = window.__card.shadowRoot;
      window.__part = (path) => r.querySelector('.special-grid [data-p="' + path + '"]');
      window.__center = (el) => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      window.__prompt = () => !!r.querySelector('.cf-box');
      return 1; })()`);
    return p;
  };
  const page = (p) => J(p, `window.__card._page`);

  // A page turn by a finger: the More box and the page's Back button each sit
  // over a button of the page the turn shows. The tap turns the page and
  // presses nothing; a deliberate tap a moment later still presses. Each touch
  // check runs at full speed and with the CPU slowed six times.
  for (const throttle of THROTTLES) {
    const sx = throttle > 1 ? ` (CPU ×${throttle})` : '';
    const D = { name: 'Eldhús', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
      { type: 'button', entity: 'light.eldhus_loft', more: 'p2', at: at(1, 1, 12, 5) },
      { type: 'button', entity: 'light.eldhus_lampi', at: at(1, 6, 12, 5) },
    ] }, pages: { p2: { root: { type: 'canvas', children: [
      { type: 'button', entity: 'script.eldhus_kaffi', at: at(1, 1, 12, 5) },
      { type: 'button', go: 'back', at: at(1, 6, 12, 5) },
    ] } } } };
    const p = await panel({ type: ROOM, design: D }, { touchOn: true, throttle });
    const box = await J(p, `window.__center(window.__part('root.children.0').parentElement.querySelector('.dz-more'))`);
    await tapAt(p, box);
    const turned = { page: await page(p), calls: await svc(p) };
    await sleep(400);
    await clear(p);
    await tapAt(p, await centre(p, 'pages.p2.root.children.0'));
    const meant = await svc(p);
    await sleep(400);
    await clear(p);
    await tapAt(p, await centre(p, 'pages.p2.root.children.1'));
    const back = { page: await page(p), calls: await svc(p) };
    await sleep(400);
    await clear(p);
    await tapAt(p, await centre(p, 'root.children.1'));
    const meant2 = await svc(p);
    check('Touch: a finger\'s tap on the More box turns the page and presses nothing on the new page under the finger (a script there)' + sx,
      turned.page === 'p2' && turned.calls.length === 0, JSON.stringify(turned));
    check('…a deliberate tap on that script a moment later runs it once' + sx,
      JSON.stringify(meant) === JSON.stringify([['script', 'turn_on', { entity_id: 'script.eldhus_kaffi' }]]), JSON.stringify(meant));
    check('…a tap on Back turns back and presses nothing on the main page under the finger (a light there)' + sx,
      back.page === '' && back.calls.length === 0, JSON.stringify(back));
    check('…a deliberate tap on that light a moment later switches it once' + sx,
      JSON.stringify(meant2) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'light.eldhus_lampi' }]]), JSON.stringify(meant2));
    await p.close();
  }

  // The stepper's − and + act on the finger's release, as a button does: a slow
  // press with no click after it (Android sends none) steps once; a quick tap
  // steps once, not twice.
  for (const throttle of THROTTLES) {
    const sx = throttle > 1 ? ` (CPU ×${throttle})` : '';
    const D = { name: 'Ofn', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
      { type: 'stepper', entity: 'climate.stofa_ofn', at: at(1, 1, 12, 4) },
    ] } };
    const p = await panel({ type: ROOM, design: D }, { touchOn: true, throttle });
    const plus = `window.__part('root.children.0').querySelectorAll('button')[1]`;
    await p.evaluate(`(async () => { const b = ${plus}; const c = window.__center(b);
      const ev = (t) => b.dispatchEvent(new PointerEvent(t, { pointerId: 43, pointerType: 'touch', isPrimary: true, clientX: c.x, clientY: c.y, bubbles: true, cancelable: true, composed: true }));
      ev('pointerdown'); await new Promise(r => setTimeout(r, 900)); ev('pointerup'); return 1; })()`);
    await sleep(300);
    const slow = await svc(p);
    await sleep(700);
    await clear(p);
    await tapAt(p, await J(p, `window.__center(${plus})`));
    const quick = await svc(p);
    check('Stepper: a 900 ms touch press on + with no click after it raises the setpoint once (21.5)' + sx,
      JSON.stringify(slow) === JSON.stringify([['climate', 'set_temperature', { entity_id: 'climate.stofa_ofn', temperature: 21.5 }]]), JSON.stringify(slow));
    check('…a quick tap on + by touch raises it once more (22), not twice' + sx,
      JSON.stringify(quick) === JSON.stringify([['climate', 'set_temperature', { entity_id: 'climate.stofa_ofn', temperature: 22 }]]), JSON.stringify(quick));
    await p.close();
  }

  // A strip chosen again after the entity moved elsewhere sends again: Low set
  // from the strip, the fan set to High from outside, Low tapped once more.
  {
    const D = { name: 'Strimlar', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
      { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', at: at(1, 1, 12, 3) },
      { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(1, 4, 12, 3) },
    ] } };
    const p = await panel({ type: ROOM, design: D });
    const R = (path) => J(p, `(() => { const r = window.__part(${JSON.stringify(path)}).getBoundingClientRect(); return { l: r.left, w: r.width, y: r.top + r.height / 2 }; })()`);
    const sp = await R('root.children.0');
    const stop = (i) => ({ x: sp.l + Math.max(6, Math.min(sp.w - 6, sp.w * i / 3)), y: sp.y });
    await click(p, stop(2));
    await sleep(300);
    await click(p, stop(1));
    await sleep(300);
    const first = await svc(p);
    await p.evaluate(`window.__push({ 'fan.eldhus_vifta': { state: 'on', attributes: { percentage: 100 } } })`);
    await sleep(4500);
    await clear(p);
    const high = await J(p, `window.__part('root.children.0').value`);
    await click(p, stop(1));
    await sleep(400);
    const again = await svc(p);
    const kl = await R('root.children.1');
    const kx = { x: kl.l + kl.w * 0.3, y: kl.y };
    await clear(p);
    await click(p, kx);
    await sleep(400);
    const k1 = await svc(p);
    await p.evaluate(`window.__push({ 'light.stofa_loft': { state: 'on', attributes: { color_temp_kelvin: 5000 } } })`);
    await sleep(4500);
    await clear(p);
    await click(p, kx);
    await sleep(400);
    const k2 = await svc(p);
    check('Strips: the speed strip set Mid then Low sends 66 then 33',
      JSON.stringify(first.map(c => c[2].percentage)) === '[66,33]', JSON.stringify(first));
    check('…the fan set to High from outside (the strip shows High), Low tapped again: one fan.set_percentage 33',
      high === '3' && JSON.stringify(again) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.eldhus_vifta', percentage: 33 }]]), JSON.stringify({ high, again }));
    check('…the warm–cool strip: a kelvin chosen, the light moved to 5000 K from outside, the same kelvin tapped again sends it again',
      k1.length === 1 && JSON.stringify(k2) === JSON.stringify(k1), JSON.stringify({ k1, k2 }));
    await p.close();
  }

  // confirm_off on every free-tile part that can switch a device off: a fan's
  // cycle step from its top speed, a switch's toggle, a brightness slider let go
  // at 0, a speed strip let go at 0 and a button — on Kjallari, a device the card
  // does not discover (the registry names it). Turning on never asks.
  const K = { name: 'Kjallari', free: true, root: { type: 'canvas', children: [
    { type: 'button', entity: 'fan.kjallari_vifta', cycle: true, at: at(1, 1, 4, 3) },
    { type: 'toggle', entity: 'switch.kjallari_dala', at: at(5, 1, 4, 3) },
    { type: 'slider', of: 'brightness', entity: 'light.kjallari_ljos', min: 0, at: at(1, 4, 12, 1) },
    { type: 'slider', of: 'speed', entity: 'fan.kjallari_vifta', at: at(1, 5, 12, 1) },
    { type: 'button', entity: 'light.kjallari_ljos', at: at(9, 1, 4, 3) },
    { type: 'slider', of: 'hue', entity: 'light.stofa_rgbw', at: at(1, 6, 12, 1) },
    { type: 'slider', of: 'white', entity: 'light.stofa_rgbw', at: at(1, 7, 12, 1) },
    { type: 'button', entity: 'switch.eldhus_relay_switch_0', at: at(1, 8, 6, 3) },
  ] } };
  const K_CONFIG = { type: 'custom:ha-device-dashboard', designs: { kjallari: K }, special_tiles: [{ design: 'kjallari' }],
    device_styles: { kjallari: { confirm_off: true }, pm1: { confirm_off: true } } };
  const scripted = (path, v) => `(() => { const s = window.__part(${JSON.stringify(path)}); s.value = ${JSON.stringify(String(v))};
    s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`;
  {
    const p = await card(K_CONFIG, '/fake-act3.json');
    const go = () => J(p, `window.__card.shadowRoot.querySelector('.cf-go') ? (window.__card.shadowRoot.querySelector('.cf-go').click(), window.__card.updateComplete.then(() => 1)) : 0`);
    const cancel = () => J(p, `window.__card.shadowRoot.querySelector('.cf-cancel') ? (window.__card.shadowRoot.querySelector('.cf-cancel').click(), window.__card.updateComplete.then(() => 1)) : 0`);
    const word = (path) => J(p, `window.__part(${JSON.stringify(path)}).querySelector('.dz-btn-word')?.textContent ?? null`);
    const st = async () => ({ prompt: await J(p, `window.__prompt()`), calls: await svc(p) });
    // The cycle button on a fan at its top speed.
    await click(p, await centre(p, 'root.children.0'));
    const cyc = await st();
    await cancel();
    const cycCancel = { ...(await st()), word: await word('root.children.0'), pend: await J(p, `window.__card._designPending['fan.kjallari_vifta'] ?? null`) };
    await click(p, await centre(p, 'root.children.0'));
    await go();
    const cycGo = await svc(p);
    check('confirm_off (a device only the registry names): a cycle step from the fan\'s top speed asks first and calls nothing; Cancel leaves it at High with nothing pending; Turn off sends fan.turn_off once',
      cyc.prompt && cyc.calls.length === 0 && !cycCancel.prompt && cycCancel.calls.length === 0 && cycCancel.word === 'High' && cycCancel.pend === null
      && JSON.stringify(cycGo) === JSON.stringify([['fan', 'turn_off', { entity_id: 'fan.kjallari_vifta' }]]), JSON.stringify({ cyc, cycCancel, cycGo }));
    await clear(p);
    await sleep(4300);
    // The toggle on a switch that is on.
    await click(p, await centre(p, 'root.children.1'));
    const tog = await st();
    await go();
    const togGo = await svc(p);
    check('…a toggle turning the switch off asks first (registry fallback), Turn off makes the one call',
      tog.prompt && tog.calls.length === 0 && togGo.length === 1 && togGo[0][1] === 'turn_off' && togGo[0][2].entity_id === 'switch.kjallari_dala', JSON.stringify({ tog, togGo }));
    await clear(p);
    // The brightness slider let go at 0 (min: 0), then at 40.
    await p.evaluate(scripted('root.children.2', 0));
    await sleep(300);
    const dim0 = { ...(await st()), value: await J(p, `window.__part('root.children.2').value`) };
    await cancel();
    await sleep(100);
    const dimCancel = { ...(await st()), value: await J(p, `window.__part('root.children.2').value`), pend: await J(p, `window.__card._designPending['light.kjallari_ljos'] ?? null`) };
    await p.evaluate(scripted('root.children.2', 40));
    await sleep(300);
    const dim40 = await st();
    check('…a brightness slider let go at 0 asks first and calls nothing; Cancel puts it back at the light\'s brightness with nothing pending; let go at 40 it sends with no prompt',
      dim0.prompt && dim0.calls.length === 0 && !dimCancel.prompt && dimCancel.calls.length === 0 && dimCancel.value === '50' && dimCancel.pend === null
      && !dim40.prompt && JSON.stringify(dim40.calls) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.kjallari_ljos', brightness_pct: 40 }]]), JSON.stringify({ dim0, dimCancel, dim40 }));
    await clear(p);
    await sleep(4300);
    // The speed strip let go at 0, then dragged by a pointer through 0 and let go at Mid.
    await p.evaluate(scripted('root.children.3', 0));
    await sleep(300);
    const sp0 = await st();
    await go();
    const sp0Go = await svc(p);
    await clear(p);
    await sleep(4300);
    await p.evaluate(scripted('root.children.3', 2));
    await sleep(300);
    const sp2 = await st();
    check('…a speed strip let go at 0 asks first, Turn off sends fan.set_percentage 0; let go at Mid it sends 66 with no prompt',
      sp0.prompt && sp0.calls.length === 0 && JSON.stringify(sp0Go) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.kjallari_vifta', percentage: 0 }]])
      && !sp2.prompt && JSON.stringify(sp2.calls) === JSON.stringify([['fan', 'set_percentage', { entity_id: 'fan.kjallari_vifta', percentage: 66 }]]), JSON.stringify({ sp0, sp0Go, sp2 }));
    await clear(p);
    await sleep(4300);
    // A pointer drag along the strip passing 0 and let go at High: no prompt, no 0 sent.
    const sr = await J(p, `(() => { const r = window.__part('root.children.3').getBoundingClientRect(); return { l: r.left, w: r.width, y: r.top + r.height / 2 }; })()`);
    const mouse = (type, x, buttons) => p.S('Input.dispatchMouseEvent', { type, x, y: sr.y, button: 'left', buttons, clickCount: 1 });
    await mouse('mousePressed', sr.l + sr.w * 0.6, 1);
    for (let i = 1; i <= 6; i++) { await sleep(40); await mouse('mouseMoved', sr.l + sr.w * (0.6 - i * 0.1), 1); }
    for (let i = 1; i <= 9; i++) { await sleep(40); await mouse('mouseMoved', sr.l + sr.w * Math.min(0.98, i * 0.11), 1); }
    await mouse('mouseReleased', sr.l + sr.w * 0.98, 0);
    await sleep(400);
    const drag = await st();
    check('…a speed strip dragged through 0 and let go at High sends no 0 and asks nothing',
      !drag.prompt && drag.calls.length >= 1 && drag.calls.every(c => c[2].percentage !== 0) && drag.calls.at(-1)[2].percentage === 100, JSON.stringify(drag));
    await clear(p);
    // A button on the light, which is on: asks; turning it back on asks nothing.
    await click(p, await centre(p, 'root.children.4'));
    const btn = await st();
    await go();
    await clear(p);
    await p.evaluate(`window.__push({ 'light.kjallari_ljos': { state: 'off' } })`);
    await click(p, await centre(p, 'root.children.4'));
    const btnOn = await st();
    check('…a button turning the light off asks first; turning it on asks nothing',
      btn.prompt && btn.calls.length === 0 && !btnOn.prompt && JSON.stringify(btnOn.calls) === JSON.stringify([['homeassistant', 'turn_on', { entity_id: 'light.kjallari_ljos' }]]), JSON.stringify({ btn, btnOn }));
    await clear(p);
    // The white strip right after the colour strip, before the light answers: the colour just chosen is kept.
    await p.evaluate(scripted('root.children.5', 120));
    await sleep(300);
    await p.evaluate(scripted('root.children.6', 40));
    await sleep(300);
    const white = await svc(p);
    check('White after a colour not answered yet (main card): the white call keeps the colour just chosen (green), not the light\'s old red',
      JSON.stringify(white) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.stofa_rgbw', hs_color: [120, 100] }], ['light', 'turn_on', { entity_id: 'light.stofa_rgbw', rgbw_color: [0, 255, 0, 102] }]]),
      JSON.stringify(white));
    // A refused call: what the press asked for goes at once.
    await clear(p);
    await sleep(4300);
    await p.evaluate(`(window.__refuseService = true, 1)`);
    await click(p, await centre(p, 'root.children.4'));
    await sleep(150);
    const refused = { word: await word('root.children.4'), pend: await J(p, `window.__card._designPending['light.kjallari_ljos'] ?? null`), calls: (await svc(p)).length };
    await p.evaluate(`(window.__refuseService = false, 1)`);
    check('A refused call (main card): the button shows Home Assistant\'s state again at once, nothing pending',
      refused.calls === 1 && refused.word === 'Off' && refused.pend === null, JSON.stringify(refused));
    // A value asked while the card is off the page expires once it is back.
    await p.evaluate(`(() => { const c = window.__card; window.__host = c.parentNode; c.remove(); c._designActions.dim('light.stofa_loft', 30, false); window.__host.appendChild(c); return 1; })()`);
    await sleep(4600);
    const detached = await J(p, `window.__card._designPending['light.stofa_loft'] ?? null`);
    check('A value asked while the main card is off the page goes PENDING_MS after, once it is back', detached === null, JSON.stringify(detached));
    await p.close();
  }
  // The same tile by touch: a tap on the relay's button opens the prompt, and
  // the finger's click after it presses neither the prompt's buttons nor its
  // backdrop — even when that click comes late, the page busy — while a person's
  // tap on the prompt, however soon after it opens, acts.
  for (const throttle of THROTTLES) {
    const sx = throttle > 1 ? ` (CPU ×${throttle})` : '';
    const p = await card(K_CONFIG, '/fake-act3.json', { touchOn: true, throttle });
    const at2 = (sel) => J(p, `(() => { const e = window.__card.shadowRoot.querySelector(${JSON.stringify(sel)}); return e ? window.__center(e) : null; })()`);
    /** A finger's tap, then as soon as the prompt shows and 50 ms more. */
    const tapThenPrompt = async (xy) => {
      await touch(p, 'touchStart', [xy]); await sleep(60); await touch(p, 'touchEnd', []);
      for (let i = 0; i < 100 && !(await J(p, `window.__prompt()`)); i++) await sleep(10);
      await sleep(50);
    };
    await tapAt(p, await centre(p, 'root.children.7'));
    const t = { prompt: await J(p, `window.__prompt()`), calls: await svc(p) };
    const cancelAt = await at2('.cf-cancel');
    if (cancelAt) await tapAt(p, cancelAt);
    const c = { cancel: !!cancelAt, prompt: await J(p, `window.__prompt()`), calls: await svc(p) };
    check('Touch: a finger\'s tap that opens the confirm_off prompt leaves it open and calls nothing; Cancel tapped then closes it, nothing called' + sx,
      t.prompt && t.calls.length === 0 && c.cancel && !c.prompt && c.calls.length === 0, JSON.stringify({ t, c }));
    await sleep(400);
    await clear(p);
    // Cancel, then Turn off, each tapped 50 ms after the prompt shows.
    await tapThenPrompt(await centre(p, 'root.children.7'));
    const quickCancelAt = await at2('.cf-cancel');
    if (quickCancelAt) await tapAt(p, quickCancelAt);
    const qc = { cancel: !!quickCancelAt, prompt: await J(p, `window.__prompt()`), calls: await svc(p) };
    await sleep(400);
    await tapThenPrompt(await centre(p, 'root.children.7'));
    const goAt = await at2('.cf-go');
    if (goAt) await tapAt(p, goAt);
    const qg = { go: !!goAt, prompt: await J(p, `window.__prompt()`), calls: await svc(p) };
    check('Touch: Cancel tapped 50 ms after the prompt shows closes it, nothing called; Turn off tapped 50 ms after it shows makes the one call' + sx,
      qc.cancel && !qc.prompt && qc.calls.length === 0
      && qg.go && !qg.prompt && JSON.stringify(qg.calls) === JSON.stringify([['homeassistant', 'turn_off', { entity_id: 'switch.eldhus_relay_switch_0' }]]), JSON.stringify({ qc, qg }));
    await p.evaluate(`window.__push({ 'switch.eldhus_relay_switch_0': { state: 'on' } })`);
    await sleep(4300);
    await clear(p);
    // The page held busy 800 ms between the release and its click: that click is still the finger's.
    await p.evaluate(`(document.addEventListener('pointerup', () => { const t = performance.now(); while (performance.now() - t < 800) { /* busy */ } }, { once: true }), 1)`);
    await tapAt(p, await centre(p, 'root.children.7'));
    await sleep(300);
    const busy = { prompt: await J(p, `window.__prompt()`), calls: await svc(p) };
    check('Touch: with the page busy 800 ms between the release and its click, the click still leaves the prompt open, nothing called' + sx,
      busy.prompt && busy.calls.length === 0, JSON.stringify(busy));
    await p.close();
  }

  // The panel card: the white strip after the colour strip; a refused call; a
  // value asked while off the page; a toggle on an entity it cannot switch.
  {
    const D = { name: 'Litur', panel: true, screen: { width: 464, height: 404 }, blanks: { rofi: { kind: 'switch' } }, root: { type: 'canvas', children: [
      { type: 'slider', of: 'hue', entity: 'light.eldhus_rond', at: at(1, 1, 12, 2) },
      { type: 'slider', of: 'white', entity: 'light.eldhus_rond', at: at(1, 3, 12, 2) },
      { type: 'button', entity: 'light.eldhus_vegg', at: at(1, 5, 6, 3) },
      { type: 'toggle', blank: 'rofi', at: at(7, 5, 6, 3) },
      { type: 'button', entity: 'light.eldhus_lampi', dim: true, at: at(1, 8, 6, 3) },
    ] } };
    const p = await panel({ type: ROOM, design: D, fill: { rofi: 'scene.stofa_kvold' } });
    await p.evaluate(scripted('root.children.0', 240));
    await sleep(300);
    await p.evaluate(scripted('root.children.1', 40));
    await sleep(300);
    const white = await svc(p);
    check('White after a colour not answered yet (panel card): the white call keeps the colour just chosen (blue)',
      JSON.stringify(white) === JSON.stringify([['light', 'turn_on', { entity_id: 'light.eldhus_rond', hs_color: [240, 100] }], ['light', 'turn_on', { entity_id: 'light.eldhus_rond', rgbw_color: [0, 0, 255, 102] }]]),
      JSON.stringify(white));
    const tog = await J(p, `(() => { const had = !!window.__part('root.children.3'); window.__card._actions.toggle('scene.stofa_kvold'); window.__card._actions.toggle('sensor.stofa_hiti');
      return { had, calls: window.__calls.filter(c => c.kind === 'service' && (c.data.entity_id === 'scene.stofa_kvold' || c.data.entity_id === 'sensor.stofa_hiti')).length }; })()`);
    check('A panel toggle filled with a scene draws nothing, and the card\'s toggle switches nothing it cannot switch (a scene, a sensor)',
      !tog.had && tog.calls === 0, JSON.stringify(tog));
    await clear(p);
    await p.evaluate(`(window.__refuseService = true, 1)`);
    await click(p, await centre(p, 'root.children.2'));
    await sleep(150);
    const refused = { cls: await J(p, `window.__part('root.children.2').className`), pend: await J(p, `window.__card._pending['light.eldhus_vegg'] ?? null`), calls: (await svc(p)).length };
    await p.evaluate(`(window.__refuseService = false, 1)`);
    check('A refused call (panel card): the button shows Home Assistant\'s state again at once, nothing pending',
      refused.calls === 1 && !/\bdz-on\b/.test(refused.cls) && refused.pend === null, JSON.stringify(refused));
    await p.evaluate(`(() => { const c = window.__card; window.__host = c.parentNode; c.remove(); c._actions.kelvin('light.stofa_loft', 4000, false); window.__host.appendChild(c); return 1; })()`);
    await sleep(4600);
    const detached = await J(p, `window.__card._pending['light.stofa_loft'] ?? null`);
    check('A value asked while the panel card is off the page goes PENDING_MS after, once it is back', detached === null, JSON.stringify(detached));
    // A dimming button held, the finger resting 5 s: still held.
    const lc = await centre(p, 'root.children.4');
    await p.S('Input.dispatchMouseEvent', { type: 'mousePressed', x: lc.x, y: lc.y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(550);
    for (let i = 1; i <= 4; i++) { await sleep(40); await p.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: lc.x, y: lc.y - i * 6, button: 'left', buttons: 1 }); }
    await sleep(5000);
    const rest = await J(p, `window.__part('root.children.4').className`);
    await p.S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lc.x, y: lc.y - 24, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
    const gone = await J(p, `window.__part('root.children.4').className`);
    check('A dimming button held and dragged, the finger then resting 5 s: the held look stays until it is let go',
      /\bdz-held\b/.test(rest) && !/\bdz-held\b/.test(gone), JSON.stringify({ rest, gone }));
    await p.close();
  }

  // The old config's header: a thermostat given as the temperature shows its
  // current temperature, a humidity sensor with no unit its %.
  {
    const p = await panel({ type: ROOM, title: 'Stofa', temperature: 'climate.stofa_ofn', humidity: 'sensor.stofa_raki_an', lights: ['light.stofa_lampi'] }, { fleet: '/fake-act4.json' });
    const text = await J(p, `window.__card.shadowRoot.querySelector('.panel').textContent.replace(/\\s+/g, ' ').trim()`);
    check('Old config\'s header: a thermostat as the temperature reads 19.5°, never its state word; a humidity with no unit reads 45%',
      text.includes('19.5°') && !/\bheat\b/.test(text) && text.includes('45%'), text);
    // The box follows its parent's size: a header above it that shows later.
    const h0 = await J(p, `window.__card.shadowRoot.querySelector('.panel').getBoundingClientRect().height`);
    await p.evaluate(`(document.getElementById('host').style.paddingTop = '40px', 1)`);
    await sleep(400);
    const h1 = await J(p, `window.__card.shadowRoot.querySelector('.panel').getBoundingClientRect().height`);
    check('The box is measured again when its parent changes size (40 px of padding above it: 40 px lower), no window resize',
      Math.abs(h0 - 404) < 1 && Math.abs(h1 - 364) < 1, JSON.stringify({ h0, h1 }));
    await p.close();
  }

  // An invalid panel's error tile: the first error in words, never a path.
  {
    const D = { name: 'Skakkt', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
      { type: 'button', entity: 'light.eldhus_loft', at: at(1, 1, 6, 4) },
      { type: 'button', entity: 'light.eldhus_lampi', at: at(3, 2, 6, 4) },
    ] } };
    const p = await panel({ type: ROOM, design: D });
    const err = await J(p, `window.__card.shadowRoot.querySelector('.dz-error')?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
    check('An invalid panel\'s error tile names no path into the design (two parts sharing a cell)',
      !!err && err.includes('Skakkt') && /overlap|share/.test(err) && !/root|children|\[\d/.test(err), JSON.stringify(err));
    await p.close();
  }

  console.log(fails ? `\nACTING: ${fails} FAILED` : '\nACTING OK');
  return fails;
}

// ── run ──────────────────────────────────────────────────────────────────────

const PORT = 8781;
const fleet = fakeFleet();
const srv = await serve(PORT, {
  '/fake.json': JSON.stringify(fleet),
  '/fake-is.json': JSON.stringify({ ...fleet, language: 'is', locale: { ...fleet.locale, language: 'is' } }),
  '/fake-pc.json': JSON.stringify(pcFleet()),
  '/fake-free.json': JSON.stringify(freeFleet()),
  '/fake-free-is.json': JSON.stringify({ ...freeFleet(), language: 'is', locale: { ...fleet.locale, language: 'is' } }),
  '/fake-info.json': JSON.stringify(infoFleet()),
  '/fake-panel.json': JSON.stringify(panelFleet()),
  '/fake-pages.json': JSON.stringify(pagesFleet()),
  '/fake-shapes.json': JSON.stringify(shapeFleet()),
  '/fake-act.json': JSON.stringify(actFleet()),
  // The act fleet and a script and two fans on no device: one of three speeds, one with none.
  '/fake-act2.json': JSON.stringify((() => { const f = actFleet();
    const add = (id, state, attributes) => { f.states[id] = { ...st(state, attributes), entity_id: id }; f.entities[id] = { entity_id: id, platform: 'template' }; };
    add('script.stofa_timi', 'off', { friendly_name: 'Stofa tími' });
    add('fan.stofa_vifta', 'off', { friendly_name: 'Stofa vifta', percentage: 0, percentage_step: 100 / 3, supported_features: 1 });
    add('fan.stofa_sog', 'off', { friendly_name: 'Stofa sog', supported_features: 0 });
    add('light.stofa_litur', 'on', { friendly_name: 'Stofa litur', brightness: 128, supported_color_modes: ['hs'], color_mode: 'hs', hs_color: [120, 40] });
    return f; })()),
  // The act2 fleet and Kjallari, a device the card does not discover (the
  // registry names it): a fan at its top speed, a dimmable light, a switch;
  // and an RGBW light on no device.
  '/fake-act3.json': JSON.stringify((() => { const f = actFleet();
    const add = (id, state, attributes, device_id) => { f.states[id] = { ...st(state, attributes), entity_id: id }; f.entities[id] = { entity_id: id, platform: 'template', ...(device_id ? { device_id } : {}) }; };
    f.devices.kjallari = { id: 'kjallari', name: 'Kjallari', manufacturer: 'Smiðja', model: 'Kassi', area_id: null, connections: [], identifiers: [['smidja', 'kjallari']] };
    add('fan.kjallari_vifta', 'on', { friendly_name: 'Kjallari vifta', percentage: 100, percentage_step: 100 / 3, supported_features: 1 }, 'kjallari');
    add('light.kjallari_ljos', 'on', { friendly_name: 'Kjallari ljós', brightness: 128, supported_color_modes: ['brightness'], color_mode: 'brightness' }, 'kjallari');
    add('switch.kjallari_dala', 'on', { friendly_name: 'Kjallari dæla' }, 'kjallari');
    add('light.stofa_rgbw', 'on', { friendly_name: 'Stofa rgbw', brightness: 200, supported_color_modes: ['rgbw'], color_mode: 'rgbw', rgbw_color: [255, 0, 0, 50], hs_color: [0, 100] });
    return f; })()),
  // The pages fleet and a humidity sensor that gives no unit.
  '/fake-act4.json': JSON.stringify((() => { const f = pagesFleet(); f.states['sensor.stofa_raki_an'] = { ...st('45.2', { device_class: 'humidity' }), entity_id: 'sensor.stofa_raki_an' }; return f; })()),
  // The dimmer's effect list as one string, as a broken integration might send it.
  '/fake-throw.json': JSON.stringify({ ...fleet, states: { ...fleet.states, 'light.herbergi_dimmer_light_0': {
    ...fleet.states['light.herbergi_dimmer_light_0'], attributes: { ...fleet.states['light.herbergi_dimmer_light_0'].attributes, effect_list: 'Regnbogi' } } } }),
  '/fake-info-is.json': JSON.stringify({ ...infoFleet(), language: 'is', locale: { ...fleet.locale, language: 'is' } }),
  // The H&T's humidity sensor hidden in the registry: discovery leaves it out
  // of the device's entities, the registry still says whose it is.
  '/fake-hidden.json': JSON.stringify({ ...fleet, entities: { ...fleet.entities,
    'sensor.badherbergi_ht_humidity': { ...fleet.entities['sensor.badherbergi_ht_humidity'], hidden: true } } }),
  ...(SNAPSHOT ? { '/snapshot.json': SNAPSHOT } : {}),
});
const browser = await launch(9251);
if (NO_PIXELS && RUN_ON) console.log('--no-pixels: the baseline\'s recorded part sizes are SKIPPED; its markup is still compared.\n');
let failed = 0;
try {
  if (RUN_OFF) failed += await runOff(browser, PORT);
  if (RUN_ON) failed += await runOn(browser, PORT);
  if (RUN_ON || ACTING_ONLY) failed += await runActing(browser, PORT);
} finally {
  browser.close();
  srv.close();
}
process.exitCode = failed ? 1 : 0;
