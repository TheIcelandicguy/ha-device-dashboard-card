/**
 * Tests for the card's core logic — discovery, device merging, input-channel
 * detection, relevance, layout utilities and config migration.
 *
 * These are the functions every real bug this week lived in: duplicate registry
 * rows rendering twice, an i4's only button never appearing, labels off by one,
 * cascades disagreeing. All were found by eye, after shipping. This is the net.
 *
 * Fixtures use anonymous devices but real-world *shapes*, which is where the
 * bugs live: two registry rows sharing one MAC (an integration shadowing another
 * integration's device), a Gen1 switch whose channels are all `event.` entities,
 * a Gen3 switch whose inputs are tagged `device_class: power` and whose event
 * entity has been renamed by its owner.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = '.tmp-cardtest';
let failures = 0;
/** Where `a` and `b` first differ, as a path (`''` is the top), or null when
 *  they are deeply equal. Own enumerable keys are compared as sets, so a key
 *  set to `undefined` is not a missing key; arrays by length and element;
 *  dates by time, maps and sets by their entries in order; everything else with
 *  `===`, except that NaN equals NaN. */
function firstDiff(a, b, path = '') {
  if (a === b || (Number.isNaN(a) && Number.isNaN(b))) return null;
  const isObj = (v) => v !== null && typeof v === 'object';
  if (!isObj(a) || !isObj(b)) return { path, why: 'values differ' };
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime() ? null : { path, why: 'dates differ' };
  }
  for (const C of [Map, Set]) {
    if (a instanceof C || b instanceof C) {
      if (!(a instanceof C && b instanceof C)) return { path, why: `a ${C.name} and a non-${C.name}` };
      return firstDiff([...a], [...b], `${path}<${C.name}>`);
    }
  }
  if (Array.isArray(a) !== Array.isArray(b)) return { path, why: 'an array and a non-array' };
  if (Array.isArray(a)) {
    if (a.length !== b.length) return { path, why: `length ${a.length} vs ${b.length}` };
    for (let i = 0; i < a.length; i++) {
      const d = firstDiff(a[i], b[i], `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  const onlyA = ka.filter(k => !Object.prototype.hasOwnProperty.call(b, k));
  const onlyB = kb.filter(k => !Object.prototype.hasOwnProperty.call(a, k));
  if (onlyA.length || onlyB.length) {
    return { path, why: [onlyA.length && `only in got: ${onlyA.join(', ')}`, onlyB.length && `only in want: ${onlyB.join(', ')}`].filter(Boolean).join('; ') };
  }
  for (const k of ka) {
    const d = firstDiff(a[k], b[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
}
/** JSON for the failure line, with `undefined` spelled out (JSON drops it). */
const show = (v) => v === undefined ? 'undefined'
  : JSON.stringify(v, (_k, x) => x === undefined ? '«undefined»' : x)?.replace(/"«undefined»"/g, 'undefined');
const eq = (name, got, want) => {
  const d = firstDiff(got, want);
  if (!d) console.log('  ✓ ' + name);
  else { failures++; console.log(`  ✗ ${name}\n      got  ${show(got)}\n      want ${show(want)}\n      at   ${d.path || '(top)'}: ${d.why}`); }
};
const ok = (name, cond, detail = '') => {
  if (cond) console.log('  ✓ ' + name);
  else { failures++; console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
};

// ── fixtures ──────────────────────────────────────────────────────────────────

const st = (state, attributes = {}) => ({ state, attributes, last_changed: '2026-08-22T10:00:00Z' });

/** entity registry entry */
const ent = (device_id, platform, extra = {}) => ({ device_id, platform, ...extra });

function fleet() {
  const devices = {
    // A Shelly Dimmer 2 and the device_pulse shadow that shares its MAC.
    dimmer: {
      name: 'Bedroom dimmer', manufacturer: 'Shelly', model: 'Shelly Dimmer 2',
      configuration_url: 'http://10.0.0.11', area_id: 'bed',
      connections: [['mac', 'aa:bb:cc:00:00:01']], identifiers: [['shelly', 'AABBCC000001']],
    },
    dimmerShadow: {
      name: 'Bedroom dimmer', manufacturer: 'Shelly', model: 'Shelly Dimmer 2', area_id: 'bed',
      connections: [['mac', 'aa:bb:cc:00:00:01']], identifiers: [['shelly', 'AABBCC000001']],
    },
    // A Gen1 i3: channels are event entities only.
    i3: {
      name: 'Garage switch', manufacturer: 'Shelly', model: 'Shelly i3',
      configuration_url: 'http://10.0.0.12', area_id: 'garage',
      connections: [['mac', 'aa:bb:cc:00:00:02']], identifiers: [['shelly', 'AABBCC000002']],
    },
    // A Gen3 i4: binary_sensor inputs tagged `power`, plus a renamed event.
    i4: {
      name: 'Bedroom switch', manufacturer: 'Shelly', model: 'Shelly I4 Gen3',
      configuration_url: 'http://10.0.0.13', area_id: 'bed',
      connections: [['mac', 'aa:bb:cc:00:00:03']], identifiers: [['shelly', 'AABBCC000003']],
    },
    // A 2.5 parent + per-channel sub-device on the same host.
    relay: {
      name: 'Shelly 2.5', manufacturer: 'Shelly', model: 'Shelly 2.5',
      configuration_url: 'http://10.0.0.14', area_id: 'hall',
      connections: [['mac', 'aa:bb:cc:00:00:04']], identifiers: [['shelly', 'AABBCC000004']],
    },
    relayCh2: {
      name: 'Shelly 2.5 Channel 2', manufacturer: 'Shelly', model: 'Shelly 2.5',
      configuration_url: 'http://10.0.0.14', via_device_id: 'relay', area_id: 'hall',
    },
    // A Plus 1PM: one switch-kind input wired to its relay (input_0 ↔ switch_0).
    pm1: {
      name: 'Oven relay', manufacturer: 'Shelly', model: 'Shelly Plus 1PM',
      configuration_url: 'http://10.0.0.15', area_id: 'kitchen',
      connections: [['mac', 'aa:bb:cc:00:00:05']], identifiers: [['shelly', 'AABBCC000005']],
    },
    // Something that is not Shelly at all.
    hue: { name: 'Hue lamp', manufacturer: 'Signify', model: 'LCT001', area_id: 'hall' },
    phone: { name: 'Pixel', manufacturer: 'Google', model: 'Pixel 8', area_id: 'hall' },
    // Nothing controllable and no recognised sensor — only an update entity.
    bare: { name: 'Bare device', manufacturer: 'Shelly', model: 'Shelly Plus 1', area_id: 'hall' },
    // BTHome from a non-Shelly vendor.
    blu: { name: 'Tuya BLE', manufacturer: 'Tuya', model: 'T100', area_id: 'hall' },
  };

  const entities = {
    'light.dimmer': ent('dimmer', 'shelly'),
    'sensor.dimmer_power': ent('dimmer', 'shelly'),
    'sensor.dimmer_energy': ent('dimmer', 'shelly'),
    'binary_sensor.dimmer_ping': ent('dimmerShadow', 'device_pulse'),
    'sensor.dimmer_failed_pings': ent('dimmerShadow', 'device_pulse'),

    'event.garage_switch_channel_1': ent('i3', 'shelly'),
    'event.garage_switch_channel_2': ent('i3', 'shelly'),
    'event.garage_switch_channel_3': ent('i3', 'shelly'),
    'binary_sensor.garage_switch_cloud': ent('i3', 'shelly'),
    'sensor.garage_switch_rssi': ent('i3', 'shelly'),

    'binary_sensor.bedroom_switch_input_2': ent('i4', 'shelly'),
    'binary_sensor.bedroom_switch_input_3': ent('i4', 'shelly'),
    'event.bedroom_switch_bedside_lamp': ent('i4', 'shelly'),
    'binary_sensor.bedroom_switch_restart_required': ent('i4', 'shelly'),
    'binary_sensor.bedroom_switch_cloud': ent('i4', 'shelly'),
    'sensor.bedroom_switch_uptime': ent('i4', 'shelly'),

    'switch.relay_1': ent('relay', 'shelly'),
    'switch.relay_2': ent('relayCh2', 'shelly'),

    'binary_sensor.oven_relay_input_0_input': ent('pm1', 'shelly'),
    'switch.oven_relay_switch_0': ent('pm1', 'shelly'),
    'button.oven_relay_reboot': ent('pm1', 'shelly', { entity_category: 'config' }),
    'sensor.oven_relay_switch_0_power': ent('pm1', 'shelly'),

    'light.hue': ent('hue', 'hue'),

    'sensor.phone_battery': ent('phone', 'mobile_app'),
    'update.bare_firmware': ent('bare', 'shelly'),
    'sensor.blu_temp': ent('blu', 'bthome'),
    'sensor.dimmer_hidden': ent('dimmer', 'shelly', { hidden_by: 'user' }),
    // The shape `hass.entities` actually carries: a display entry says
    // `hidden: true` and has no `hidden_by` at all.
    'sensor.dimmer_hidden_display': ent('dimmer', 'shelly', { hidden: true }),
  };

  const states = {
    'light.dimmer': st('on', { friendly_name: 'Bedroom dimmer', brightness: 180 }),
    'sensor.dimmer_power': st('4.2', { device_class: 'power', friendly_name: 'Bedroom dimmer Power' }),
    'sensor.dimmer_energy': st('1.5', { device_class: 'energy' }),
    'binary_sensor.dimmer_ping': st('on', { device_class: 'connectivity' }),
    'sensor.dimmer_failed_pings': st('0'),

    'event.garage_switch_channel_1': st('2026-08-20T10:00:00Z', { device_class: 'button', event_type: 'single', friendly_name: 'Garage switch Input 1' }),
    'event.garage_switch_channel_2': st('2026-08-20T10:00:00Z', { device_class: 'button', event_type: 'double', friendly_name: 'Garage switch Input 2' }),
    'event.garage_switch_channel_3': st('2026-08-20T10:00:00Z', { device_class: 'button', friendly_name: 'Garage switch Input 3' }),
    'binary_sensor.garage_switch_cloud': st('on', { device_class: 'connectivity', friendly_name: 'Garage switch Cloud' }),
    'sensor.garage_switch_rssi': st('-58', { device_class: 'signal_strength' }),

    'binary_sensor.bedroom_switch_input_2': st('off', { device_class: 'power', friendly_name: 'Bedroom switch Input 2' }),
    'binary_sensor.bedroom_switch_input_3': st('off', { device_class: 'power', friendly_name: 'Bedroom switch Input 3' }),
    'event.bedroom_switch_bedside_lamp': st('2026-08-15T02:59:44Z', { device_class: 'button', event_type: 'single_push', friendly_name: 'Bedroom switch Bedside lamp' }),
    'binary_sensor.bedroom_switch_restart_required': st('off', { device_class: 'problem', friendly_name: 'Bedroom switch Restart required' }),
    'binary_sensor.bedroom_switch_cloud': st('on', { device_class: 'connectivity', friendly_name: 'Bedroom switch Cloud' }),
    'sensor.bedroom_switch_uptime': st('1200', { friendly_name: 'Bedroom switch Uptime' }),

    'switch.relay_1': st('on', { friendly_name: 'Shelly 2.5 Channel 1' }),
    'switch.relay_2': st('off', { friendly_name: 'Shelly 2.5 Channel 2' }),

    'binary_sensor.oven_relay_input_0_input': st('off', { friendly_name: 'Oven relay Input 0' }),
    'switch.oven_relay_switch_0': st('on', { friendly_name: 'Oven relay' }),
    'button.oven_relay_reboot': st('unknown', { device_class: 'restart', friendly_name: 'Oven relay Restart' }),
    'sensor.oven_relay_switch_0_power': st('12.5', { device_class: 'power', unit_of_measurement: 'W', friendly_name: 'Oven relay power' }),
    'light.hue': st('off', { friendly_name: 'Hue lamp' }),
    'sensor.phone_battery': st('72', { device_class: 'battery', friendly_name: 'Pixel Battery' }),
    'update.bare_firmware': st('off', { friendly_name: 'Bare device Firmware' }),
    'sensor.blu_temp': st('19.5', { device_class: 'temperature', friendly_name: 'Tuya BLE Temperature' }),
    'sensor.dimmer_hidden': st('1', { device_class: 'power' }),
    'sensor.dimmer_hidden_display': st('1', { device_class: 'power' }),
  };

  return { states, entities, devices, areas: { bed: { name: 'Bedroom' }, garage: { name: 'Garage' }, hall: { name: 'Hall' } } };
}

// ── run ───────────────────────────────────────────────────────────────────────

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
try {
  execFileSync(process.execPath, [
    join('node_modules', 'typescript', 'bin', 'tsc'),
    'src/helpers.ts', 'src/cascade.ts', 'src/attention.ts', 'src/shelly-cloud-import.ts',
    'src/design-scope.ts', 'src/localize.ts', 'src/update-policy.ts', 'src/font-options.ts',
    'src/sensor-pick.ts', 'src/sensor-keys.ts', 'src/room-filter.ts', 'src/view-filter.ts',
    'src/detection-report.ts', 'src/glance.ts', 'src/house-info.ts', 'src/yaml-out.ts', 'src/import-guards.ts', 'src/channels.ts', 'src/states-ready.ts', 'src/room-panel-logic.ts', 'src/room-panel-editor-logic.ts',
    'src/designer/roles.ts', 'src/designer/validate.ts', 'src/designer/compile.ts', 'src/designer/expand.ts',
    'src/designer/render.ts', 'src/designer/tile-look.ts', 'src/designer-loader.ts',
    'src/designer-ui/model.ts', 'src/designer-ui/history.ts', 'src/designer-ui/palette.ts', 'src/designer-ui/preview-pick.ts',
    'src/designer-ui/config-ops.ts', 'src/designer-ui/store.ts', 'src/designer-ui/shell-model.ts',
    'src/designer-ui/drop.ts', 'src/designer-ui/bench-model.ts', 'src/designer-ui/phone-tabs.ts', 'src/designer-ui/colour.ts',
    'src/designer-ui/canvas-model.ts', 'src/designer-ui/from-device.ts', 'src/designer-ui/house-info-parts.ts',
    'src/designer-ui/panel-model.ts', 'src/designer-ui/panel-blanks.ts',
    '--outDir', OUT,
    '--module', 'commonjs', '--target', 'es2020', '--skipLibCheck', '--moduleResolution', 'node',
  ], { stdio: 'inherit' });
  // The project is "type": "module", which would make these .js files ESM.
  writeFileSync(join(OUT, 'package.json'), '{"type":"commonjs"}');

  const req = createRequire(import.meta.url);
  const h = req(join(process.cwd(), OUT, 'helpers.js'));
  const cas = req(join(process.cwd(), OUT, 'cascade.js'));
  const ds  = req(join(process.cwd(), OUT, 'design-scope.js'));
  const att = req(join(process.cwd(), OUT, 'attention.js'));
  const loc = req(join(process.cwd(), OUT, 'localize.js'));
  const up  = req(join(process.cwd(), OUT, 'update-policy.js'));
  const fo  = req(join(process.cwd(), OUT, 'font-options.js'));
  const sp  = req(join(process.cwd(), OUT, 'sensor-pick.js'));
  const sk  = req(join(process.cwd(), OUT, 'sensor-keys.js'));
  const rf  = req(join(process.cwd(), OUT, 'room-filter.js'));
  const vf  = req(join(process.cwd(), OUT, 'view-filter.js'));
  const chn = req(join(process.cwd(), OUT, 'channels.js'));
  const srd = req(join(process.cwd(), OUT, 'states-ready.js'));
  const rl  = req(join(process.cwd(), OUT, 'designer', 'roles.js'));
  const dv  = req(join(process.cwd(), OUT, 'designer', 'validate.js'));
  const dc  = req(join(process.cwd(), OUT, 'designer', 'compile.js'));
  const xp  = req(join(process.cwd(), OUT, 'designer', 'expand.js'));
  // render.ts imports Lit, which is ESM: Node's require(esm) loads its node build.
  const drn = req(join(process.cwd(), OUT, 'designer', 'render.js'));
  const tl  = req(join(process.cwd(), OUT, 'designer', 'tile-look.js'));
  const dl  = req(join(process.cwd(), OUT, 'designer-loader.js'));
  const um  = req(join(process.cwd(), OUT, 'designer-ui', 'model.js'));
  const uh  = req(join(process.cwd(), OUT, 'designer-ui', 'history.js'));
  const upl = req(join(process.cwd(), OUT, 'designer-ui', 'palette.js'));
  const upp = req(join(process.cwd(), OUT, 'designer-ui', 'preview-pick.js'));
  const co  = req(join(process.cwd(), OUT, 'designer-ui', 'config-ops.js'));
  const ust = req(join(process.cwd(), OUT, 'designer-ui', 'store.js'));
  const ush = req(join(process.cwd(), OUT, 'designer-ui', 'shell-model.js'));
  const dr  = req(join(process.cwd(), OUT, 'designer-ui', 'drop.js'));
  const bm  = req(join(process.cwd(), OUT, 'designer-ui', 'bench-model.js'));
  const pt  = req(join(process.cwd(), OUT, 'designer-ui', 'phone-tabs.js'));
  const uc  = req(join(process.cwd(), OUT, 'designer-ui', 'colour.js'));
  const cm  = req(join(process.cwd(), OUT, 'designer-ui', 'canvas-model.js'));
  const fd  = req(join(process.cwd(), OUT, 'designer-ui', 'from-device.js'));
  const hip = req(join(process.cwd(), OUT, 'designer-ui', 'house-info-parts.js'));
  const hass = fleet();
  const byName = (list, name) => list.find(d => d.name === name);

  console.log('\ngetAllDevices — Shelly mode');
  const shelly = h.getAllDevices(hass);
  ok('drops non-Shelly integrations', !byName(shelly, 'Hue lamp'));
  ok('drops the device_pulse shadow', shelly.filter(d => d.name === 'Bedroom dimmer').length === 1);
  eq('keeps exactly the Shelly devices', shelly.map(d => d.name).sort(),
    ['Bare device', 'Bedroom dimmer', 'Bedroom switch', 'Garage switch', 'Oven relay', 'Shelly 2.5']);

  console.log('\ngetAllDevices — universal mode');
  const uni = h.getAllDevices(hass, { universal: true, scope: 'all' });
  ok('includes non-Shelly devices', !!byName(uni, 'Hue lamp'));
  const dimmer = byName(uni, 'Bedroom dimmer');
  ok('the MAC-twin shadow is merged away', uni.filter(d => d.name === 'Bedroom dimmer').length === 1);
  eq('merged device keeps every entity', dimmer.entities.length, 5);
  eq('a Shelly entity wins the integration field', dimmer.integration, 'shelly');
  eq('the surviving row keeps the config-URL IP', dimmer.ip, '10.0.0.11');

  console.log('\ngetAllDevices — sub-device merge');
  const relay = byName(uni, 'Shelly 2.5');
  ok('per-channel sub-device folds into its parent', uni.every(d => d.name !== 'Shelly 2.5 Channel 2'));
  eq('parent gained the channel entity', relay.entities.length, 2);

  console.log('\ndetectInputChannels — Gen1 i3 (event-only)');
  const i3 = byName(uni, 'Garage switch');
  const ch3 = h.detectInputChannels(i3, hass.states);
  eq('finds three channels', ch3.length, 3);
  eq('labels match HA, not shifted by one', ch3.map(c => c.label), ['Input 1', 'Input 2', 'Input 3']);
  eq('channel numbers', ch3.map(c => c.channel), [1, 2, 3]);
  ok('all are button-style', ch3.every(c => c.kind === 'button'));
  eq('last event is carried', ch3[0].lastEvent, 'single');
  ok('the cloud binary_sensor is not an input', !ch3.some(c => c.entityId.includes('cloud')));

  console.log('\ndetectInputChannels — Gen3 i4 (binary + renamed event)');
  const i4 = byName(uni, 'Bedroom switch');
  const ch4 = h.detectInputChannels(i4, hass.states);
  ok('the renamed event channel is present', ch4.some(c => c.entityId === 'event.bedroom_switch_bedside_lamp'),
    'this is the bug that hid an i4\'s only button');
  eq('finds all three channels', ch4.length, 3);
  ok('a rename survives', ch4.some(c => c.label === 'Bedside lamp'));
  eq('binary input labels are not shifted', ch4.filter(c => c.label.startsWith('Input')).map(c => c.label), ['Input 2', 'Input 3']);
  ok('restart_required is not treated as an input', !ch4.some(c => c.entityId.includes('restart')));
  eq('an event-only channel is a button', ch3[0].kind, 'button');
  eq('a binary-only channel is a switch', ch4.find(c => c.label === 'Input 2').kind, 'switch');
  ok('input-only hardware pairs no output', ch4.every(c => c.output === undefined));

  console.log('\ndetectInputChannels — Plus 1PM (input wired to its relay)');
  const pm1 = byName(uni, 'Oven relay');
  const chPm = h.detectInputChannels(pm1, hass.states);
  eq('one channel', chPm.length, 1);
  eq('it is a switch-kind input', chPm[0].kind, 'switch');
  eq('paired with switch_0 by channel number', chPm[0].output, 'switch.oven_relay_switch_0');
  ok('the reboot button is never mistaken for an output', chPm[0].output !== 'button.oven_relay_reboot');

  console.log('\npress replay — shelly.click event pieces');
  const gen2Types = ['double_push', 'btn_up', 'triple_push', 'single_push', 'btn_down', 'long_push'];
  eq('Gen2 click types', h.shellyClickTypes(gen2Types), { single: 'single_push', double: 'double_push', long: 'long_push' });
  eq('Gen1 click types', h.shellyClickTypes(['single', 'double', 'long', 'single_long', 'long_single', 'triple']),
    { single: 'single', double: 'double', long: 'long' });
  eq('edges are never a press', h.shellyClickTypes(['btn_down', 'btn_up']), { single: undefined, double: undefined, long: undefined });
  eq('Gen2 unique_id is 0-based → Button N+1', h.shellyInputChannel('event.eldhus_rofi_bordljos', 2, 'AABBCCDDEEFF-input:1'), 2);
  eq('Gen1 unique_id already ends in the 1-based channel', h.shellyInputChannel('event.garage_switch_input_2', 1, 'AABBCC-sensor_1-2'), 2);
  eq('Gen2 entity id is 0-based', h.shellyInputChannel('event.shellyplusi4_aabbccddeeff_input_3', 2), 4);
  eq('Gen1 entity id is 1-based', h.shellyInputChannel('event.shellyix3_aabbcc_input_3', 1), 3);
  eq('an unnumbered input is a single-input device', h.shellyInputChannel('event.shellyplus1_abcdef123456_input', 2), 1);
  eq('hostname from an un-renamed entity id',
    h.shellyHostname({ entities: [{ entity_id: 'event.eldhus_rofi_loftljos' }, { entity_id: 'sensor.shellyplusi4_aabbccddeeff_rssi' }] }),
    'shellyplusi4-aabbccddeeff');
  eq('Gen1 hostnames carry a 6-hex id', h.shellyHostname({ entities: [{ entity_id: 'sensor.shellyix3_a4cf12_rssi' }] }), 'shellyix3-a4cf12');
  eq('no hostname when every entity is renamed', h.shellyHostname({ entities: [{ entity_id: 'event.hall_switch_input_1' }] }), undefined);

  console.log('\nattachExtraSensors — readings lent by another device');
  const lend = Object.keys(hass.states).find(id => id.startsWith('sensor.') && hass.states[id].attributes?.device_class === 'temperature');
  ok('fixture has a temperature sensor to lend', !!lend);
  const lent = h.attachExtraSensors(uni, { [i4.device_id]: { extra_sensors: [lend, 'sensor.does_not_exist', lend] } }, hass);
  const i4b = lent.find(d => d.device_id === i4.device_id);
  eq('borrower gains exactly one entity (missing skipped, repeat not doubled)', i4b.entities.length, i4.entities.length + 1);
  const bor = i4b.entities.find(e => e.entity_id === lend);
  ok('borrowed entity is flagged with the lender\'s name', typeof bor.borrowed_from === 'string' && bor.borrowed_from.length > 0);
  eq('borrowed entity carries the live state', bor.state, hass.states[lend].state);
  ok('the original device object is untouched', !i4.entities.some(e => e.entity_id === lend));
  ok('devices that borrow nothing keep their reference', lent.find(d => d.device_id === i3.device_id) === i3);
  eq('no device_styles → same array back', h.attachExtraSensors(uni, undefined, hass), uni);
  ok('a borrowed reading reaches the gauge values', h.deviceSensorValues(i4b, hass.states).temperature != null);

  console.log('\ngauge rings follow the device');
  // Readings carry where they came from: a relay's only temperature is its own
  // board (diagnostic) at 45–65 °C, which must not share a room-temperature range.
  const prim = (v) => ({ value: v, diagnostic: false });
  const diag = (v) => ({ value: v, diagnostic: true });
  const wdVals = { temperature: prim(25.9), humidity: prim(37.6), illuminance: prim(5), signal_strength: prim(-60) };
  const wdRings = h.gaugeRings(wdVals, { accent: '#f00' });
  eq('one ring per reported class, in ring order', wdRings.map(r => r.key), ['temperature', 'humidity', 'illuminance']);
  eq('humidity range defaults to 0–100', [wdRings[1].min, wdRings[1].max], [0, 100]);
  eq('a configured range wins', h.gaugeRings(wdVals, { accent: '#f00', ranges: { temperature: { min: 15, max: 30 } } })[0].max, 30);
  eq('power takes the accent (flat), humidity its default gradient',
    h.gaugeRings({ power: prim(5), humidity: prim(1) }, { accent: '#f00' }).map(r => r.stops), [['#f00'], ['#fde68a', '#2dd4bf', '#0ea5e9']]);
  eq('a room sensor keeps the −10…40 °C range', [wdRings[0].min, wdRings[0].max], [-10, 40]);
  eq("a relay's board temperature gets the 0–100 range instead",
    (r => [r.min, r.max, +r.pct.toFixed(2)])(h.gaugeRings({ temperature: diag(52) }, { accent: '#f00' })[0]), [0, 100, 0.52]);
  eq('a configured range still wins over both',
    h.gaugeRings({ temperature: diag(52) }, { accent: '#f00', ranges: { temperature: { min: 40, max: 80 } } })[0].max, 80);
  eq('temperature runs blue → yellow → red by default', wdRings[0].stops, ['#38bdf8', '#fde047', '#f87171']);
  eq('a flat graph_sensor_colors entry overrides the gradient',
    h.gaugeRings(wdVals, { accent: '#f00', colors: { temperature: '#123456' } })[0].stops, ['#123456']);
  eq('gauge_gradients wins over everything',
    h.gaugeRings(wdVals, { accent: '#f00', colors: { temperature: '#123456' }, gradients: { temperature: ['#000000', '#ffffff'] } })[0].stops, ['#000000', '#ffffff']);
  eq('colorAt blends between stops', h.colorAt(['#000000', '#ffffff'], 0.5), '#808080');
  eq('hex ↔ hsv round-trips', h.hsvToHex(h.hexToHsv('#f4601e').h, h.hexToHsv('#f4601e').s, h.hexToHsv('#f4601e').v), '#f4601e');
  eq('pure red is hue 0, full sat and value', h.hexToHsv('#ff0000'), { h: 0, s: 1, v: 1 });
  eq('hsv → hex for cyan', h.hsvToHex(180, 1, 1), '#00ffff');
  eq('grey has no saturation', h.hexToHsv('#808080').s, 0);
  eq('colorAt at the ends', [h.colorAt(['#000000', '#ffffff'], 0), h.colorAt(['#000000', '#ffffff'], 1)], ['#000000', '#ffffff']);
  eq('colorAt with three stops picks the middle at 0.5', h.colorAt(['#38bdf8', '#fde047', '#f87171'], 0.5), '#fde047');
  ok('the label colour is the gradient at the reading', wdRings[0].color === h.colorAt(wdRings[0].stops, wdRings[0].pct));
  eq('capped at four rings', h.gaugeRings({ power: prim(1), voltage: prim(2), current: prim(3), temperature: prim(4), humidity: prim(5) }, { accent: '#f00' }).length, 4);
  // Hand-written YAML puts scalars where lists belong; a throw here would take
  // the whole card's render down.
  eq('a scalar gauge_gradients entry is ignored, not thrown on',
    h.gaugeRings(wdVals, { accent: '#f00', gradients: { temperature: '#38bdf8' } })[0].stops, ['#38bdf8', '#fde047', '#f87171']);
  eq('a one-stop gradient is not a gradient', h.gaugeStops('temperature', { accent: '#f00', gradients: { temperature: ['#123456'] } }), ['#38bdf8', '#fde047', '#f87171']);
  eq('gaugeStops is what the editor and the tile share', h.gaugeStops('power', { accent: '#f00' }), ['#f00']);
  const wd = { entities: [
    { entity_id: 'sensor.d_temp', domain: 'sensor' },
    { entity_id: 'sensor.d_hum', domain: 'sensor' },
    { entity_id: 'sensor.d_devtemp', domain: 'sensor', entity_category: 'diagnostic' },
  ] };
  const wdSt = {
    'sensor.d_temp':    { state: '25.9', attributes: { device_class: 'temperature' } },
    'sensor.d_hum':     { state: '37.6', attributes: { device_class: 'humidity' } },
    'sensor.d_devtemp': { state: '48',   attributes: { device_class: 'temperature' } },
  };
  eq('first non-diagnostic reading per class', h.deviceSensorValues(wd, wdSt),
    { temperature: { value: 25.9, diagnostic: false }, humidity: { value: 37.6, diagnostic: false } });
  eq('a diagnostic reading stands in only when nothing else reports the class, and says so',
    h.deviceSensorValues({ entities: [wd.entities[2]] }, wdSt), { temperature: { value: 48, diagnostic: true } });

  console.log('\ncolour parsing — the wheel must not eat an alpha');
  eq('rgba keeps its alpha', h.parseCssColor('rgba(255, 244, 232, 0.035)'), { hex: '#fff4e8', alpha: 0.035 });
  eq('plain hex is opaque', h.parseCssColor('#f4601e'), { hex: '#f4601e', alpha: 1 });
  eq('short hex expands', h.parseCssColor('#abc'), { hex: '#aabbcc', alpha: 1 });
  eq('8-digit hex carries alpha', h.parseCssColor('#ff000080').alpha > 0.49, true);
  eq('transparent is not a colour', h.parseCssColor('transparent'), null);
  eq('a CSS var is not a colour', h.parseCssColor('var(--accent)'), null);
  eq('an alpha survives a round trip', h.withAlpha(h.parseCssColor('rgba(255, 244, 232, 0.035)').hex, 0.035), 'rgba(255, 244, 232, 0.035)');
  eq('full alpha stays a plain hex', h.withAlpha('#f4601e', 1), '#f4601e');

  console.log('\nmigrateConfig — a pinned layout keeps its media controls');
  const pinned = h.migrateConfig({ tile_layout: ['name_row', 'delegated_controls', 'badges'] });
  eq('media_controls is inserted before the old block', pinned.tile_layout, ['name_row', 'media_controls', 'delegated_controls', 'badges']);
  eq('a layout that already has it is untouched',
    h.migrateConfig({ tile_layout: ['media_controls', 'delegated_controls'] }).tile_layout, ['media_controls', 'delegated_controls']);
  eq('row-form layouts are repaired too',
    h.migrateConfig({ tile_layout: [['name_row'], ['delegated_controls', 'badges']] }).tile_layout,
    [['name_row'], ['media_controls', 'delegated_controls', 'badges']]);
  eq('a device style layout is repaired',
    h.migrateConfig({ device_styles: { abc: { tile_layout: ['delegated_controls'] } } }).device_styles.abc.tile_layout,
    ['media_controls', 'delegated_controls']);
  ok('a config with no layouts is returned unchanged',
    (c => h.migrateConfig(c) === c)({ tile_layout: ['name_row', 'sensors'] }));

  console.log('\ndeviceRelevance — media player');
  const radio = { entities: [{ entity_id: 'media_player.display', domain: 'media_player', attributes: {} }, { entity_id: 'switch.display', domain: 'switch', attributes: {} }] };
  const relM = h.deviceRelevance(radio, {});
  ok('a media player offers the card\'s own media block', relM.blocks.has('media_controls'));
  ok('and is no longer a delegated (native) control', !relM.blocks.has('delegated_controls'));
  eq('delegatableEntities skips media players', h.delegatableEntities(radio).length, 0);

  console.log('\ndeviceRelevance');
  const rel4 = h.deviceRelevance(i4, hass.states);
  ok('no energy controls for a switch that meters nothing', !rel4.hasEnergy);
  ok('offers the input_channels block', rel4.blocks.has('input_channels'));
  ok('does not offer power_bar', !rel4.blocks.has('power_bar'));
  ok('does not offer dimmer', !rel4.blocks.has('dimmer'));
  const relD = h.deviceRelevance(dimmer, hass.states);
  ok('a dimmer does offer energy', relD.hasEnergy);
  ok('a dimmer offers the dimmer block', relD.blocks.has('dimmer'));

  console.log('\ntile layout utilities');
  const flat = ['name_row', 'sensors', 'graph'];
  eq('flat → rows → flat round-trips', h.flattenTileLayout(h.normalizeTileLayout(flat)), flat);
  const rows = [['name_row', 'sensors'], ['graph']];
  eq('side-by-side rows survive normalise', h.normalizeTileLayout(rows), rows);
  const hidden = h.setBlockInLayout(rows, 'graph', false, flat);
  ok('hiding a block keeps the paired row intact',
    JSON.stringify(hidden).includes('["name_row","sensors"]'), JSON.stringify(hidden));

  console.log('\nmigrateConfig');
  const preset = { ...h.PROFILE_LABELS && {} };
  void preset;
  const themes = createRequire(import.meta.url)(join(process.cwd(), OUT, 'themes.js'));
  const full = { theme: 'frosted_light', style: { ...themes.THEME_PRESETS.frosted_light } };
  const migrated = h.migrateConfig(full);
  ok('a materialised palette collapses to the theme name',
    !migrated.style || Object.keys(migrated.style).length === 0, JSON.stringify(migrated.style));
  eq('the theme name survives', migrated.theme, 'frosted_light');
  const partial = { theme: 'frosted_light', style: { accent_color: '#ff0000' } };
  eq('a genuine override is left alone', h.migrateConfig(partial).style, { accent_color: '#ff0000' });
  eq('legacy graph keys normalise', h.migrateConfig({ graph_sensors: ['co2', 'rssi'] }).graph_sensors,
    ['carbon_dioxide', 'signal_strength']);
  console.log('\ndiscovery scoping');
  const all = h.getAllDevices(hass, { universal: true, scope: 'all' });
  const real = h.getAllDevices(hass, { universal: true, scope: 'devices' });
  const ctrl = h.getAllDevices(hass, { universal: true, scope: 'controllable' });
  ok('scope=all keeps a device with only an update entity', !!byName(all, 'Bare device'));
  ok('scope=devices drops it', !byName(real, 'Bare device'));
  ok('scope=controllable keeps the Hue lamp', !!byName(ctrl, 'Hue lamp'));
  ok('scope=controllable drops a sensor-only device', !byName(ctrl, 'Tuya BLE'));

  console.log('\nintegration deny-list');
  ok('a phone is dropped by the built-in deny-list', !byName(all, 'Pixel'));
  const forced = h.getAllDevices(hass, { universal: true, scope: 'all', includeIntegrations: ['mobile_app'] });
  ok('include_integrations forces it back', !!byName(forced, 'Pixel'));
  const banned = h.getAllDevices(hass, { universal: true, scope: 'all', excludeIntegrations: ['hue'] });
  {
    // Hand-written YAML: a single word, a number, nothing.
    const odd = (o) => { try { return h.getAllDevices(hass, { universal: true, scope: 'all', ...o }).length; } catch (e) { return String(e); } };
    eq('discovery lists read a single word as a list of one, and a number or nothing without throwing',
      [odd({ excludeIntegrations: 'hue' }), odd({ excludeIntegrations: [123] }), odd({ includeIntegrations: 7, excludeDomains: null, includeDomains: '' })],
      [banned.length, odd({}), odd({})]);
    eq('readList: a bare empty word is no list; inside a list it is the No Room key',
      [vf.readList(''), vf.readList(['']), vf.readList('Stofa'), vf.readList([101, true, null, ['x'], {}])], [[], [''], ['Stofa'], ['101', 'true']]);
  }
  ok('exclude_integrations drops an allowed one', !byName(banned, 'Hue lamp'));

  console.log('\ndomain filters');
  const noLights = h.getAllDevices(hass, { universal: true, scope: 'all', excludeDomains: ['light'] });
  ok('exclude_domains removes the entities', !byName(noLights, 'Hue lamp'));
  const onlyLights = h.getAllDevices(hass, { universal: true, scope: 'all', includeDomains: ['light'] });
  ok('include_domains restricts to those domains', !byName(onlyLights, 'Bedroom switch'));
  const both = h.getAllDevices(hass, {
    universal: true, scope: 'all', includeDomains: ['light'], excludeDomains: ['light'],
  });
  ok('excluding beats including for a domain in both lists', !byName(both, 'Hue lamp'));

  console.log('\nhidden entities');
  ok('a hidden entity is not collected',
    !byName(all, 'Bedroom dimmer').entities.some(e => e.entity_id === 'sensor.dimmer_hidden'));
  ok('nor one hidden the way the frontend says it (hidden: true)',
    !byName(all, 'Bedroom dimmer').entities.some(e => e.entity_id === 'sensor.dimmer_hidden_display'));
  ok('and the editor\'s discovery sources skip both the same way',
    (() => {
      const only = { entities: {
        'lock.a': ent('x', 'nuki', { hidden: true }),
        'fan.b': ent('x', 'tuya', { hidden_by: 'user' }),
        'light.c': ent('x', 'hue'),
      } };
      const src = h.getDiscoverySources(only);
      return JSON.stringify([src.integrations, src.domains]) === JSON.stringify([['hue'], ['light']]);
    })());

  console.log('\nShelly mode vendor filtering');
  ok('BTHome from another vendor is dropped in Shelly mode', !byName(shelly, 'Tuya BLE'));
  ok('…but kept in universal mode', !!byName(all, 'Tuya BLE'));

  console.log('\ngetDeviceProfile');
  eq('i3 is an input device', h.getDeviceProfile(byName(all, 'Garage switch')).type, 'input');
  eq('i4 is an input device', h.getDeviceProfile(byName(all, 'Bedroom switch')).type, 'input');
  eq('a Dimmer 2 is a dimmer', h.getDeviceProfile(byName(all, 'Bedroom dimmer')).type, 'dimmer');
  eq('a Hue lamp is a dimmer-ish light', h.getDeviceProfile(byName(all, 'Hue lamp')).type, 'dimmer');

  console.log('\nper-profile tables are complete');
  const profiles = Object.keys(h.PROFILE_LABELS);
  const noBlocks = profiles.filter(p => !h.PROFILE_DEFAULT_BLOCKS[p]);
  ok('every profile has a default block order', noBlocks.length === 0, noBlocks.join(', '));
  // An absent entry is the documented "show all chips" signal, so absence is
  // fine — what matters is that every listed set uses real chip keys.
  const chipVocab = new Set(['power', 'voltage', 'current', 'energy', 'frequency', 'apparent_power',
    'reactive_power', 'power_factor', 'temperature', 'humidity', 'illuminance', 'co2', 'gas',
    'battery', 'cloud', 'mqtt', 'eth', 'rssi', 'uptime', 'ip', 'ssid', 'fw_version', 'mac',
    'overtemp', 'overpower', 'motion', 'door', 'flood', 'smoke', 'vibration']);
  const strayChips = [...new Set(Object.values(h.PROFILE_DEFAULT_SENSORS).flat())].filter(c => !chipVocab.has(c));
  ok('profile chip defaults use real chip keys', strayChips.length === 0, strayChips.join(', '));
  ok('the show-all profiles have no entry',
    !('generic' in h.PROFILE_DEFAULT_SENSORS) && !('media' in h.PROFILE_DEFAULT_SENSORS));

  console.log('\ndeviceChipKeys');
  const keysI4 = [...h.deviceChipKeys(byName(all, 'Bedroom switch'))].sort();
  eq('i4 produces exactly its diagnostics', keysI4, ['cloud', 'uptime']);
  const keysDim = [...h.deviceChipKeys(byName(all, 'Bedroom dimmer'))].sort();
  ok('a dimmer produces power and energy', keysDim.includes('power') && keysDim.includes('energy'));

  // ── cascades ───────────────────────────────────────────────────────────────
  // These used to be methods on the card element, untestable without a DOM —
  // which is how the renderer and the Customize panel came to resolve blocks
  // differently without anyone noticing.
  const dev = byName(all, 'Bedroom dimmer');
  const cin = (config, view) => ({ config, device: dev, profile: 'dimmer', view });

  console.log('\ncascade — tile style precedence');
  eq('card-wide is the floor', cas.rawTileStyle(cin({ tile_style: 'sensor-card' })), 'sensor-card');
  eq('a view beats the card', cas.rawTileStyle(cin(
    { tile_style: 'sensor-card' }, { id: 'v', name: 'V', tile_style: 'cover-control' })), 'cover-control');
  eq('a room beats a view', cas.rawTileStyle(cin(
    { tile_style: 'sensor-card', area_styles: { Bedroom: { tile_style: 'power-monitor' } } },
    { id: 'v', name: 'V', tile_style: 'cover-control' })), 'power-monitor');
  eq('a device type beats a room', cas.rawTileStyle(cin(
    { area_styles: { Bedroom: { tile_style: 'power-monitor' } }, profile_styles: { dimmer: { tile_style: 'light-control' } } })),
    'light-control');
  eq('the device itself wins', cas.rawTileStyle(cin({
    profile_styles: { dimmer: { tile_style: 'light-control' } },
    device_styles: { dimmer: { tile_style: 'scene-button' } },
  })), 'scene-button');
  eq('smart styles apply when nothing is set',
    cas.rawTileStyle(cin({ smart_tile_styles: true })), 'light-control');
  // A GUI-created card is seeded with tile_style: 'default'. Read as a choice,
  // that masked the smart fallback on every card not written by hand.
  eq('a card-level "default" is the seeded value and does not mask them',
    cas.rawTileStyle(cin({ smart_tile_styles: true, tile_style: 'default' })), 'light-control');
  eq('a real card-wide style still masks them (documented, and the trap people hit)',
    cas.rawTileStyle(cin({ smart_tile_styles: true, tile_style: 'sensor-card' })), 'sensor-card');
  eq('with smart styles off a card-level "default" is still what resolves',
    cas.rawTileStyle(cin({ tile_style: 'default' })), 'default');
  eq('below the card "default" is a real answer and stops the fallback',
    cas.rawTileStyle(cin({ smart_tile_styles: true, area_styles: { Bedroom: { tile_style: 'default' } } })), 'default');
  eq('a view can force it back too',
    cas.rawTileStyle(cin({ smart_tile_styles: true }, { id: 'v', name: 'V', tile_style: 'default' })), 'default');

  console.log('\ncascade — blocks');
  const blocksOf = (config) => JSON.stringify(cas.blockLayout(cin(config)));
  ok('falls back to the profile default',
    blocksOf({}) === JSON.stringify(h.PROFILE_DEFAULT_BLOCKS.dimmer));
  eq('a card-wide layout applies', cas.blockLayout(cin({ tile_layout: ['name_row'] })), ['name_row']);
  eq('a saved style outranks the card-wide layout — the bug that made custom styles do nothing',
    cas.blockLayout(cin({
      tile_layout: ['name_row'],
      tile_style: 'custom:mine',
      custom_styles: { mine: { base: 'default', tile_layout: ['sensors'] } },
    })), ['sensors']);
  eq('a style preset outranks it too', cas.blockLayout(cin({
    tile_layout: ['name_row'], style_presets: { default: { tile_layout: ['graph'] } },
  })), ['graph']);
  eq('the device still wins', cas.blockLayout(cin({
    tile_layout: ['name_row'], device_styles: { dimmer: { tile_layout: ['badges'] } },
  })), ['badges']);

  console.log('\ncascade — chips, graphs, energy, columns');
  eq('an explicit [] means no chips and stops the cascade',
    cas.sensorSelection(cin({ sensors: ['power'], device_styles: { dimmer: { sensors: [] } } })), []);
  eq('unset falls through to the profile default',
    cas.sensorSelection(cin({})), h.PROFILE_DEFAULT_SENSORS.dimmer);
  eq('graphs default off (opt-in)', cas.showGraphs(cin({})), false);
  eq('a room can turn graphs off', cas.showGraphs(cin({ area_styles: { Bedroom: { show_graphs: false } } })), false);
  eq('a device overrides its room', cas.showGraphs(cin({
    area_styles: { Bedroom: { show_graphs: false } }, device_styles: { dimmer: { show_graphs: true } },
  })), true);
  eq('energy defaults to lifetime total', cas.energyPeriod(cin({})), 'total');
  eq('a view sets the energy window',
    cas.energyPeriod(cin({}, { id: 'v', name: 'V', energy_period: 'week' })), 'week');
  eq('a device type sets it too',
    cas.energyPeriod(cin({ profile_styles: { dimmer: { energy_period: 'today' } } })), 'today');
  eq('columns: room beats view beats card',
    [cas.columnsFor({ columns: 3 }, undefined, undefined),
      cas.columnsFor({ columns: 3 }, { columns: 4 }, undefined),
      cas.columnsFor({ columns: 3 }, { columns: 4 }, { columns: 5 })], [3, 4, 5]);

  console.log('\ncascade — theme');
  eq('nothing set: the card theme stands',
    cas.themeFor({ theme: 'warm_dusk' }, undefined, undefined), 'warm_dusk');
  eq('a view re-bases the palette',
    cas.themeFor({ theme: 'warm_dusk' }, { theme: 'midnight_purple' }, undefined), 'midnight_purple');
  eq('a room beats the view',
    cas.themeFor({ theme: 'warm_dusk' }, { theme: 'midnight_purple' }, { theme: 'nordic_warm' }), 'nordic_warm');
  eq('a room theme alone beats the card',
    cas.themeFor({ theme: 'warm_dusk' }, undefined, { theme: 'nordic_warm' }), 'nordic_warm');
  eq('no theme anywhere is undefined, not a default',
    cas.themeFor({}, undefined, undefined), undefined);
  // 'custom' means "the colours in the card's `style` ARE the palette" — a card-level
  // idea. A view/room carries no `style`, so it must fall through, not blank out.
  eq("a view's 'custom' falls through to the card",
    cas.themeFor({ theme: 'warm_dusk' }, { theme: 'custom' }, undefined), 'warm_dusk');
  eq("a room's 'custom' falls through to the view",
    cas.themeFor({ theme: 'warm_dusk' }, { theme: 'midnight_purple' }, { theme: 'custom' }), 'midnight_purple');
  eq('the card may still be custom itself',
    cas.themeFor({ theme: 'custom' }, undefined, undefined), 'custom');
  eq('overrideTheme reports only what is BELOW the card',
    [cas.overrideTheme(undefined, undefined),
      cas.overrideTheme({ theme: 'midnight_purple' }, undefined),
      cas.overrideTheme(undefined, { theme: 'nordic_warm' }),
      cas.overrideTheme({ theme: 'custom' }, undefined)],
    [undefined, 'midnight_purple', 'nordic_warm', undefined]);

  console.log('\ncascade - family ladders (uniform within a family)');
  // Tile family: device -> type -> room -> view -> card, for every option in it.
  eq('blocks: a room now has a layer (it had none)',
    cas.blockLayout(cin({ tile_layout: ['name_row'], area_styles: { Bedroom: { tile_layout: ['sensors'] } } })), ['sensors']);
  eq('blocks: a view now has a layer too',
    cas.blockLayout(cin({ tile_layout: ['name_row'] }, { id: 'v', name: 'V', tile_layout: ['graph'] })), ['graph']);
  eq('blocks: the room still beats the view',
    cas.blockLayout(cin({ area_styles: { Bedroom: { tile_layout: ['sensors'] } } },
      { id: 'v', name: 'V', tile_layout: ['graph'] })), ['sensors']);
  eq('blocks: the device beats them both',
    cas.blockLayout(cin({ area_styles: { Bedroom: { tile_layout: ['sensors'] } },
      device_styles: { dimmer: { tile_layout: ['badges'] } } }, { id: 'v', name: 'V', tile_layout: ['graph'] })), ['badges']);
  eq('chips: a view now has a layer',
    cas.sensorSelection(cin({ sensors: ['power'] }, { id: 'v', name: 'V', sensors: ['voltage'] })), ['voltage']);
  eq('chips: the room still beats the view',
    cas.sensorSelection(cin({ area_styles: { Bedroom: { sensors: ['current'] } } },
      { id: 'v', name: 'V', sensors: ['voltage'] })), ['current']);
  eq("chips: a view's explicit [] stops the cascade like any other layer",
    cas.sensorSelection(cin({ sensors: ['power'] }, { id: 'v', name: 'V', sensors: [] })), []);
  eq('graphs: a view now has a layer',
    cas.showGraphs(cin({ show_graphs: false }, { id: 'v', name: 'V', show_graphs: true })), true);
  eq('graphs: the room still beats the view',
    cas.showGraphs(cin({ area_styles: { Bedroom: { show_graphs: false } } },
      { id: 'v', name: 'V', show_graphs: true })), false);

  // A tile paints its own palette only when the device or its TYPE sets one.
  eq('tile theme: nothing set means no work for the renderer',
    cas.tileTheme(cin({ theme: 'nordic_warm', area_styles: { Bedroom: { theme: 'brutalist' } } })), undefined);
  eq('tile theme: a device sets one',
    cas.tileTheme(cin({ device_styles: { dimmer: { theme: 'brutalist' } } })), 'brutalist');
  eq('tile theme: a device TYPE sets one',
    cas.tileTheme(cin({ profile_styles: { dimmer: { theme: 'teal_terminal' } } })), 'teal_terminal');
  eq('tile theme: the device beats its type',
    cas.tileTheme(cin({ device_styles: { dimmer: { theme: 'brutalist' } }, profile_styles: { dimmer: { theme: 'teal_terminal' } } })), 'brutalist');
  eq("tile theme: 'custom' is not an override here either",
    cas.tileTheme(cin({ device_styles: { dimmer: { theme: 'custom' } }, profile_styles: { dimmer: { theme: 'teal_terminal' } } })), 'teal_terminal');

  // Container family: room -> view -> card. No device layer, by design.
  eq('tile size: room beats view beats card',
    [cas.tileSizeFor({ tile_size: 'sm' }, undefined, undefined),
      cas.tileSizeFor({ tile_size: 'sm' }, { id: 'v', name: 'V', tile_size: 'md' }, undefined),
      cas.tileSizeFor({ tile_size: 'sm' }, { id: 'v', name: 'V', tile_size: 'md' }, { tile_size: 'lg' })],
    ['sm', 'md', 'lg']);
  eq('tile size: unset anywhere is md', cas.tileSizeFor({}, undefined, undefined), 'md');
  eq('tile gap: room beats view beats card',
    [cas.tileGapFor({ style: { tile_gap: 4 } }, undefined, undefined),
      cas.tileGapFor({ style: { tile_gap: 4 } }, { id: 'v', name: 'V', tile_gap: 8 }, undefined),
      cas.tileGapFor({ style: { tile_gap: 4 } }, { id: 'v', name: 'V', tile_gap: 8 }, { tileGap: 12 })],
    [4, 8, 12]);
  eq('tile gap: unset anywhere is undefined, not a number',
    cas.tileGapFor({}, undefined, undefined), undefined);

  console.log('\ndesign scope - what each rung may set');
  const sG = { kind: 'global' }, sV = { kind: 'view', id: 'v' }, sR = { kind: 'room', name: 'Bedroom' },
        sT = { kind: 'type', profile: 'dimmer' }, sD = { kind: 'device', id: 'dimmer' };
  eq('tile family reaches every rung',
    [sG, sV, sR, sT, sD].map(s => ds.scopeCanSet(s, 'tile')), [true, true, true, true, true]);
  eq('container stops at the room - a device has no grid',
    [sG, sV, sR, sT, sD].map(s => ds.scopeCanSet(s, 'container')), [true, true, true, false, false]);
  eq('chrome stops at the view - a room has no card header',
    [sG, sV, sR, sT, sD].map(s => ds.scopeCanSet(s, 'chrome')), [true, true, false, false, false]);
  ok('an unavailable family explains itself', !!ds.whyUnavailable(sD, 'container'));
  eq('an available one has nothing to explain', ds.whyUnavailable(sR, 'container'), undefined);

  console.log('\ndesign scope - keys survive a round trip');
  eq('every kind round-trips', [sG, sV, sR, sT, sD].map(s => ds.scopeKey(s)),
    ['global', 'view:v', 'room:Bedroom', 'type:dimmer', 'device:dimmer']);
  const known = { views: ['v'], rooms: ['Bedroom'], types: ['dimmer'], devices: ['dimmer'] };
  eq('a known key parses back', ds.parseScopeKey('room:Bedroom', known), sR);
  // A persisted scope outlives what it names; reopening onto a deleted device
  // would show controls writing into nothing.
  eq('a room that no longer exists falls back to global',
    ds.parseScopeKey('room:Attic', known), sG);
  eq('a device that no longer exists falls back to global',
    ds.parseScopeKey('device:gone', known), sG);
  eq('junk falls back to global', ds.parseScopeKey('nonsense', known), sG);
  eq('nothing stored falls back to global', ds.parseScopeKey(null, known), sG);

  console.log('\ndesign scope - grouping the picker');
  const devs = [
    { device_id: 'a', name: 'Zeta lamp', area: 'Bedroom', integration: 'shelly' },
    { device_id: 'b', name: 'Alpha lamp', area: 'Bedroom', integration: 'hue' },
    { device_id: 'c', name: 'Hall relay', area: '', integration: 'shelly' },
  ];
  const prof = (d) => (d.device_id === 'c' ? 'relay' : 'dimmer');
  const byRoom = ds.groupDevices(devs, 'room', prof);
  eq('rooms group and sort, devices sorted inside',
    byRoom.map(g => [g.label, g.devices.map(d => d.name)]),
    [['Bedroom', ['Alpha lamp', 'Zeta lamp']], ['No room', ['Hall relay']]]);
  eq('the empty area keeps its real key, not its label',
    byRoom.find(g => g.label === 'No room').scope, { kind: 'room', name: '' });
  eq('a room heading selects the room scope',
    byRoom[0].scope, { kind: 'room', name: 'Bedroom' });
  eq('a type heading selects the type scope',
    ds.groupDevices(devs, 'type', prof).map(g => g.scope),
    [{ kind: 'type', profile: 'dimmer' }, { kind: 'type', profile: 'relay' }]);
  // Integration is a real property but not a rung, so its heading selects nothing.
  eq('integration grouping is browse-only',
    ds.groupDevices(devs, 'integration', prof).map(g => g.scope), [undefined, undefined]);

  console.log('\ndesign scope - where a scope writes');
  const cfg = { theme: 'nordic_warm', area_styles: { Bedroom: { theme: 'brutalist', columns: 2 } },
                device_styles: { a: { color: '#fff' } }, views: [{ id: 'v', name: 'V', theme: 'ha' }] };
  eq('a room block is found', ds.scopeBlock(cfg, sR).theme, 'brutalist');
  eq('a view block is found', ds.scopeBlock(cfg, sV).theme, 'ha');
  eq('an untouched scope has no block', ds.scopeBlock(cfg, sT), undefined);
  eq('override counts drive the "n set here" badge',
    ds.overrideCount(cfg, sR, ['theme', 'columns', 'sensors']), 2);
  eq('a scope with nothing set counts zero',
    ds.overrideCount(cfg, sT, ['theme', 'columns']), 0);

  console.log('\ndesign scope - what have I customised?');
  const pal = { accent_color: '#c98a63', card_bg: '#1e1a17', text_primary: '#ece5dc' };
  eq('a bare card has changed nothing', ds.collectOverrides({}, pal).length, 0);
  // What "Add card" seeds. It used to open on "3 changes".
  eq('nor has a card holding only the factory look',
    ds.collectOverrides({ type: 'custom:ha-device-dashboard', ...h.factoryLook() }, pal).length, 0);
  eq('a value away from the factory default is a change',
    ds.collectOverrides({ ...h.factoryLook(), columns: 4, tile_style: 'sensor-card' }, pal).map(o => o.key).sort(),
    ['columns', 'tile_style']);
  eq('below the card the factory value is an override of the card, so it counts',
    ds.collectOverrides({ columns: 5, area_styles: { Hall: { columns: 3 } } }, pal).map(o => [o.scope.kind, o.key]),
    [['global', 'columns'], ['room', 'columns']]);

  console.log('\ndesign scope - Reset look keeps what a device does');
  eq('look keys go, behaviour stays', ds.keepDeviceContent({
    a: { theme: 'nordic_warm', tile_style: 'power-monitor', bg_image: 'x', elements: { toggle: false },
      input_actions: { 0: { action: 'toggle' } }, confirm_off: true, extra_sensors: ['sensor.t'],
      energy_entity: 'sensor.e', profile: 'light', hidden_entities: ['sensor.h'],
      radio_stations: [{ name: 'R', url: 'u' }] },
  }), { a: { input_actions: { 0: { action: 'toggle' } }, confirm_off: true, extra_sensors: ['sensor.t'],
    energy_entity: 'sensor.e', profile: 'light', hidden_entities: ['sensor.h'],
    radio_stations: [{ name: 'R', url: 'u' }] } });
  eq('a device with only a look drops out', ds.keepDeviceContent({ a: { color: '#fff' }, b: { confirm_off: true } }),
    { b: { confirm_off: true } });
  eq('nothing left is unset, not an empty map', ds.keepDeviceContent({ a: { color: '#fff' } }), undefined);
  eq('no map in, none out', ds.keepDeviceContent(undefined), undefined);
  {
    const src = { a: { color: '#fff', confirm_off: true } };
    ds.keepDeviceContent(src);
    eq('the config passed in is not touched', src, { a: { color: '#fff', confirm_off: true } });
  }
  {
    // Every config key is either kept by Reset look or named as look it clears,
    // so a new key has to be put in one list or the other.
    const keep = ds.RESET_LOOK_KEEP ?? [], clears = ds.RESET_LOOK_CLEARS ?? [];
    const unclassed = h.CONFIG_KEYS.filter(k => !keep.includes(k) && !clears.includes(k));
    eq('Reset look: every config key is kept or cleared on purpose', unclassed, []);
    eq('…and none is both', keep.filter(k => clears.includes(k)), []);
    eq('…and neither list names a key the card does not have', [...keep, ...clears].filter(k => !h.CONFIG_KEYS.includes(k)), []);
    ok('…free tiles and their title are kept, and the firmware spread with Needs attention',
      ['special_tiles', 'special_tiles_title', 'show_firmware_summary'].every(k => keep.includes(k)));
  }
  // A themed card must not report a permanent "change" just for having a theme.
  eq('palette keys equal to the theme are not changes',
    ds.collectOverrides({ theme: 'warm_dusk', style: { accent_color: '#c98a63' } }, pal).length, 0);
  eq('a palette key that differs IS a change',
    ds.collectOverrides({ theme: 'warm_dusk', style: { accent_color: '#ff0000' } }, pal)
      .map(o => [o.key, o.palette]), [['accent_color', true]]);
  // Radius/fonts/header geometry are in `style` but no theme sets them, so they
  // are always a deliberate change rather than a palette override.
  eq('a non-palette style key is a change, and not a palette one',
    ds.collectOverrides({ style: { tile_radius: 14 } }, pal).map(o => [o.key, !!o.palette]),
    [['tile_radius', false]]);
  eq('every scope is walked', ds.collectOverrides({
    columns: 4,
    views: [{ id: 'v', name: 'V', theme: 'ha' }],
    area_styles: { Bedroom: { columns: 2, theme: 'brutalist' } },
    profile_styles: { dimmer: { tile_style: 'light-control' } },
    device_styles: { a: { color: '#fff' } },
  }, pal).map(o => ds.scopeKey(o.scope) + '/' + o.key).sort(),
    ['device:a/color', 'global/columns', 'room:Bedroom/columns', 'room:Bedroom/theme',
      'type:dimmer/tile_style', 'view:v/theme']);
  eq('the card theme itself is not counted as an override',
    ds.collectOverrides({ theme: 'nordic_warm' }, pal).length, 0);
  ok('the key list is shared, not copied',
    ds.ALL_DESIGN_KEYS.includes('theme') && ds.ALL_DESIGN_KEYS.includes('columns')
    && ds.ALL_DESIGN_KEYS.includes('style'));

  ok('design is a Tile-family key', ds.DESIGN_KEYS.tile.includes('design'));
  eq('a design counts in the "n set here" badge at every rung',
    [{ kind: 'global' }, { kind: 'view', id: 'v' }, { kind: 'room', name: 'Stofa' },
      { kind: 'type', profile: 'relay' }, { kind: 'device', id: 'a' }].map(sc => ds.overrideCount({
      design: 'x', views: [{ id: 'v', design: 'x' }], area_styles: { Stofa: { design: 'x' } },
      profile_styles: { relay: { design: 'x' } }, device_styles: { a: { design: 'none' } },
    }, sc, ds.keysForScope(sc))), [1, 1, 1, 1, 1]);
  ok('a design is part of a device\'s look', ds.DEVICE_LOOK_KEYS.includes('design'));
  eq('designAssignments names every layer, card first, none included, empty skipped',
    ds.designAssignments({
      design: 'a', views: [{ id: 'v1', design: 'b' }, { id: 'v2' }, { id: 'v3', design: '' }],
      area_styles: { Stofa: { design: 'none' }, Hall: {} }, profile_styles: { relay: { design: 'c' } },
      device_styles: { d1: { design: 'a' }, d2: { color: '#fff' } },
    }).map(x => ds.scopeKey(x.scope) + '=' + x.id),
    ['global=a', 'view:v1=b', 'room:Stofa=none', 'type:relay=c', 'device:d1=a']);
  eq('and nothing for a config without designs', ds.designAssignments({}), []);
  eq('a list at a rung yields one entry per id',
    ds.designAssignments({ design: ['a', 'b'] }).map(x => ds.scopeKey(x.scope) + '=' + x.id),
    ['global=a', 'global=b']);
  eq('a list skips empty and non-string entries and keeps none',
    ds.designAssignments({ area_styles: { Stofa: { design: ['', 3, 'c', 'none'] } } }).map(x => x.id), ['c', 'none']);
  eq('a null view entry is skipped, not a throw',
    ds.designAssignments({ views: [null, { id: 'v', design: 'a' }] }).map(a => a.id), ['a']);

  // ── design conflicts ──
  {
    const rows = { root: { type: 'row', children: [{ type: 'toggle', role: 'state' }] } };
    const opts = { layerName: sc => sc.kind === 'global' ? 'Card' : `${sc.kind}:${sc.id ?? sc.name ?? sc.profile}`,
      profileOf: id => ({ d_relay: 'relay', d_dimmer: 'dimmer' })[id] };
    const titles = cfg => ds.designConflicts(cfg, opts).map(x => x.title);
    eq('no designs and no design: nothing', titles({}), []);
    eq('a design with no designs map', titles({ design: 'x' }), ['A tile design is set but there are no designs']);
    eq('none alone with no designs map is not a conflict', titles({ design: 'none' }), []);
    eq('an id that is not under designs', titles({ designs: { a: rows }, device_styles: { d_relay: { design: 'b' } } }), ['Tile design not found: b']);
    eq('a list with one missing id flags that id only',
      titles({ designs: { a: rows, c: rows }, design: ['a', 'b', 'c'] }), ['Tile design not found: b']);
    eq('a list at a type flags applies_to per id',
      titles({ designs: { d: { ...rows, applies_to: ['dimmer'] }, a: rows }, profile_styles: { relay: { design: ['d', 'a'] } } }),
      ['Tile design "d" does not apply to Relay']);
    eq('a card-wide list every view stops before never shows',
      titles({ designs: { a: rows }, design: ['a'], views: [{ id: 'v', design: ['none'] }] }), ['The card-wide tile design never shows']);
    eq('a card-wide list of only none is not a design that never shows',
      titles({ designs: { a: rows }, design: ['none'], views: [{ id: 'v', design: 'none' }] }), []);
    eq('a design with errors',
      titles({ designs: { a: { root: { type: 'bogus' } } } }), ['Tile design "a" has 1 error']);
    const dimOnly = { ...rows, applies_to: ['dimmer'] };
    eq('a type that picks a design its applies_to leaves out',
      titles({ designs: { d: dimOnly }, profile_styles: { relay: { design: 'd' }, dimmer: { design: 'd' } } }),
      ['Tile design "d" does not apply to Relay']);
    eq('a device that picks a design its applies_to leaves out (by the device\'s type)',
      titles({ designs: { d: dimOnly }, device_styles: { d_relay: { design: 'd' }, d_dimmer: { design: 'd' }, d_gone: { design: 'd' } } }),
      ['Tile design "d" does not apply to Relay']);
    eq('an empty applies_to applies everywhere',
      titles({ designs: { d: { ...rows, applies_to: [] } }, profile_styles: { relay: { design: 'd' } } }), []);
    eq('a design keyed none',
      titles({ designs: { none: rows } }), ['A tile design is called none']);
    // A view's design that does not fit a device falls through to the card's, so
    // only a view that stops the lookup with none hides the card-wide design.
    eq('every view stopping the lookup with none (null views skipped)',
      titles({ designs: { a: rows, b: rows }, design: 'a', views: [{ id: 'v', design: ['b', 'none'] }, { id: 'w', design: 'none' }, null] }),
      ['The card-wide tile design never shows']);
    eq('…but a view that lists the card\'s own id before its none still draws it: no line',
      titles({ designs: { a: rows }, design: 'a', views: [{ id: 'v', design: ['a', 'none'] }, { id: 'w', design: 'none' }, null] }), []);
    eq('…and a card list names only the ids no view reaches',
      ds.designConflicts({ designs: { a: rows, b: rows }, design: ['a', 'b'], views: [{ id: 'v', design: ['a', 'none'] }] }, opts).map(x => x.detail),
      ['Every view\'s design holds none, which stops the lookup before the card\'s (b). Take none out of one view, or remove the card-wide design.']);
    eq('ids after a none at a rung are never tried: no missing, free or applies_to line for them', titles({
      designs: { a: rows, d: { ...rows, applies_to: ['dimmer'] }, uti: { free: true, root: { type: 'text', text: 'Úti' } } },
      design: ['none', 'uti'], device_styles: { d_relay: { design: ['none', 'vantar', 'd'] } }, special_tiles: [{ design: 'uti' }],
    }), []);
    eq('a view that sets a design without none still lets the card-wide one through',
      titles({ designs: { a: rows }, design: 'a', views: [{ id: 'v', design: 'a' }, { id: 'w', design: 'none' }] }), []);
    // own_only: a device that picks a design tied to another device's entities
    // draws its normal tile there, every time.
    const ownOpts = { ...opts, entitiesOf: id => ({ d_pc: [{ entity_id: 'sensor.pc_disk' }], d_relay: [{ entity_id: 'switch.r' }],
      d_lend: [{ entity_id: 'sensor.pc_disk', borrowed_from: 'PC' }] })[id] };
    const ownTitles = cfg => ds.designConflicts(cfg, ownOpts).map(x => x.title);
    const tiedD = { own_only: true, root: { type: 'column', children: [{ type: 'value', entity: 'sensor.pc_disk' }] } };
    eq('a device that picks an own_only design whose entities it does not own (not on its owner; a borrowed copy is not owned; an unknown device is left out)',
      ownTitles({ designs: { t: tiedD }, device_styles: { d_pc: { design: 't' }, d_relay: { design: 't' }, d_lend: { design: 't' }, d_gone: { design: 't' } } }),
      ['Tile design "t" is drawn only on the device it reads', 'Tile design "t" is drawn only on the device it reads']);
    eq('…the detail names the device and what the tile does',
      ds.designConflicts({ designs: { t: tiedD }, device_styles: { d_relay: { design: 't' } } }, ownOpts)[0]?.detail,
      'device:d_relay picks t, which reads another device\'s entities and is set to draw only on that device. Other devices skip this design. '
      + 'Pick another design there, or open t in the designer and untick "Only on …" in its Tile settings.');
    eq('…with the registry: the owner with the sensor hidden (not in its list) is no conflict; the relay still is', ds.designConflicts(
      { designs: { t: tiedD }, device_styles: { d_pc: { design: 't' }, d_relay: { design: 't' } } },
      { ...ownOpts, entitiesOf: id => ({ d_pc: [{ entity_id: 'sensor.pc_cpu', device_id: 'd_pc' }], d_relay: [{ entity_id: 'switch.r', device_id: 'd_relay' }] })[id],
        registry: { 'sensor.pc_disk': { device_id: 'd_pc', hidden: true } } }).map(x => x.detail.split(' ')[0]), ['device:d_relay']);
    eq('…not without own_only, not at a room or the card, and not without entitiesOf', [
      ownTitles({ designs: { t: { ...tiedD, own_only: false } }, device_styles: { d_relay: { design: 't' } } }),
      ownTitles({ designs: { t: tiedD }, design: 't', area_styles: { Stofa: { design: 't' } } }),
      titles({ designs: { t: tiedD }, device_styles: { d_relay: { design: 't' } } }),
    ], [[], [], []]);
    // Free tiles: special_tiles names a free design; device rungs never draw one.
    const freeD = { free: true, root: { type: 'column', children: [{ type: 'text', text: 'Úti' }, { type: 'value', entity: 'sensor.uti_hiti' }] } };
    eq('special_tiles: a missing id, a design that is not free, each once; a repeated free id is fine', titles({
      designs: { uti: freeD, a: rows }, special_tiles: [{ design: 'uti' }, { design: 'uti' }, { design: 'vantar' }, { design: 'vantar' }, { design: 'a' }],
    }), ['Special tile not found: vantar', 'Special tile "a" is not a free tile']);
    eq('…with no designs map at all, the missing id is still said', titles({ special_tiles: [{ design: 'uti' }] }), ['Special tile not found: uti']);
    eq('special_tiles written wrongly: a bare id, a list that is not one, an entry without design — each said, the bare id with how to write it', [
      ds.designConflicts({ designs: { uti: freeD }, special_tiles: ['uti'] }, opts).map(x => [x.title, x.detail]),
      titles({ designs: { uti: freeD }, special_tiles: { design: 'uti' } }),
      titles({ designs: { uti: freeD }, special_tiles: 'uti' }),
      titles({ designs: { uti: freeD }, special_tiles: [{ desing: 'uti' }, null, 7, { design: 'uti' }] }),
    ], [
      [['special_tiles lists uti as a bare id', 'Special tiles draws nothing for it. Write each entry as - design: uti (a design: key under the dash).']],
      ['special_tiles is not a list'], ['special_tiles is not a list'],
      ['A special_tiles entry has no design', 'A special_tiles entry has no design', 'A special_tiles entry has no design'],
    ]);
    eq('a card with views where none shows Special tiles, while something would draw there; a glance view does not count', [
      titles({ designs: { uti: freeD }, special_tiles: [{ design: 'uti' }], views: [{ id: 'v' }, { id: 'g', layout: 'glance', show_special: true }] }),
      titles({ designs: { uti: freeD }, special_tiles: [{ design: 'uti' }], views: [{ id: 'v' }, { id: 'w', show_special: true }] }),
      titles({ designs: { uti: freeD }, special_tiles: [{ design: 'uti' }] }),
      titles({ designs: { uti: freeD }, special_tiles: [{ design: 'vantar' }], views: [{ id: 'v' }] }),
    ], [['No view shows Special tiles'], [], [], ['Special tile not found: vantar']]);
    eq('…the details say what the card does', ds.designConflicts({ designs: { a: rows }, special_tiles: [{ design: 'vantar' }, { design: 'a' }] }, opts).map(x => x.detail), [
      'special_tiles lists vantar, and there is no vantar under designs:, so Special tiles draws nothing for it. Add it, or remove it from special_tiles.',
      'special_tiles lists a, which is a device tile design (no free: true), so Special tiles draws nothing for it. A free tile is made with free: true and reads only fixed entities.',
    ]);
    eq('a free design picked at a device rung, once per rung, valid or not; none of it without a pick', [
      titles({ designs: { uti: freeD }, design: 'uti', device_styles: { d_relay: { design: ['uti', 'none'] } } }),
      titles({ designs: { uti: { ...freeD, states: [] } }, area_styles: { Stofa: { design: 'uti' } } }),
      titles({ designs: { uti: freeD }, special_tiles: [{ design: 'uti' }] }),
    ], [
      ['Tile design "uti" is a free tile', 'Tile design "uti" is a free tile'],
      ['Tile design "uti" has 1 error', 'Tile design "uti" is a free tile'],
      [],
    ]);
    eq('…the detail names the rung; an invalid free design\'s error line says where its errors show', [
      ds.designConflicts({ designs: { uti: freeD }, design: 'uti' }, opts)[0]?.detail,
      ds.designConflicts({ designs: { uti: { ...freeD, states: [] } } }, opts)[0]?.detail,
    ], [
      'Card picks uti, a free tile, which is drawn only in Special tiles; device tiles skip it. List it under special_tiles instead, or pick another design there.',
      'states: a free tile has no states: every when reads a device role. Special tiles shows the errors in its place until the design is fixed.',
    ]);
    // Panels: drawn by the panel card, never by this card.
    const panelD = { name: 'Herbergi', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [{ type: 'text', text: 'Herbergi', at: { x: 1, y: 1, w: 6, h: 1 } }] } };
    const panelBad = { ...panelD, states: [] };
    eq('a panel in special_tiles and a panel at a rung, each once, valid or not, never as a free tile', [
      titles({ designs: { herb: panelD, uti: freeD }, special_tiles: [{ design: 'herb' }, { design: 'herb' }, { design: 'uti' }] }),
      titles({ designs: { herb: panelD }, design: 'herb', device_styles: { d_relay: { design: ['herb', 'none'] } } }),
      titles({ designs: { herb: panelBad }, special_tiles: [{ design: 'herb' }], area_styles: { Stofa: { design: 'herb' } } }),
      titles({ designs: { herb: panelD } }),
      titles({ designs: { herb: panelD }, special_tiles: [{ design: 'herb' }], views: [{ id: 'v' }] }),
    ], [
      ['Special tile "herb" is a panel'],
      ['Tile design "herb" is a panel', 'Tile design "herb" is a panel'],
      ['Special tile "herb" is a panel', 'Tile design "herb" has 1 error', 'Tile design "herb" is a panel'],
      [],
      ['Special tile "herb" is a panel'],
    ]);
    eq('…the details say the panel card draws it, and an invalid panel\'s error line says so too', [
      ds.designConflicts({ designs: { herb: panelD }, special_tiles: [{ design: 'herb' }] }, opts)[0]?.detail,
      ds.designConflicts({ designs: { herb: panelD }, design: 'herb' }, opts)[0]?.detail,
      ds.designConflicts({ designs: { herb: panelBad } }, opts)[0]?.detail,
    ], [
      'special_tiles lists herb, a panel (panel: true), which is drawn by the panel card, not here, so Special tiles draws nothing for it. Remove it from special_tiles.',
      'Card picks herb, a panel, which is drawn by the panel card, not here; device tiles skip it. Pick another design there.',
      'states: a panel has no states: a button\'s look gives it its colours. A panel is drawn by the panel card, not here.',
    ]);
  }

  // confirm_off is device-only: it must count towards the device badge, the
  // Changes panel and Reset all, and must NOT be offered at any other scope.
  ok('confirm_off is a device-only key', ds.DEVICE_ONLY_KEYS.includes('confirm_off'));
  ok('a device scope can hold confirm_off',
    ds.keysForScope({ kind: 'device', id: 'a' }).includes('confirm_off'));
  ok('a room scope cannot',
    !ds.keysForScope({ kind: 'room', name: 'Bedroom' }).includes('confirm_off'));
  eq('confirm_off shows up in the Changes panel',
    ds.collectOverrides({ device_styles: { a: { confirm_off: true } } }, pal)
      .map(o => ds.scopeKey(o.scope) + '/' + o.key),
    ['device:a/confirm_off']);
  eq('and in the "n set here" badge',
    ds.overrideCount({ device_styles: { a: { confirm_off: true } } },
      { kind: 'device', id: 'a' }, ds.keysForScope({ kind: 'device', id: 'a' })), 1);

  console.log('\ncascade — embedded chrome cards (view → card)');
  const A = [{ type: 'markdown', content: 'a' }];
  const B = [{ type: 'markdown', content: 'b' }];
  const view = (extra) => ({ id: 'v', name: 'V', ...extra });
  eq('unset anywhere is undefined', cas.chromeCards({}, undefined, 'header_cards'), undefined);
  eq('the card-wide list is the fallback',
    cas.chromeCards({ header_cards: A }, view({}), 'header_cards'), A);
  eq('a view replaces it, it does not append',
    cas.chromeCards({ header_cards: A }, view({ header_cards: B }), 'header_cards'), B);
  // The reason replace beats append: it is the only way a view can say "none".
  eq('an empty list on a view means none here',
    cas.chromeCards({ header_cards: A }, view({ header_cards: [] }), 'header_cards'), []);
  eq('header and footer do not cross',
    cas.chromeCards({ header_cards: A, footer_cards: B }, view({ header_cards: B }), 'footer_cards'), B);
  eq('with no active view the card-wide list stands',
    cas.chromeCards({ footer_cards: A }, undefined, 'footer_cards'), A);
  // They cascade like chrome but they are not a *look*: they hold cards the user
  // authored. As design keys, the Changes panel's "Reset all" deleted them.
  ok('the card lists are not design keys',
    !ds.DESIGN_KEYS.chrome.includes('header_cards') && !ds.DESIGN_KEYS.chrome.includes('footer_cards'));

  eq('embedded cards use HA\'s theme by default', cas.extraCardStyle({}, undefined), 'ha');
  eq('the card can ask them to match it',
    cas.extraCardStyle({ extra_card_style: 'match' }, undefined), 'match');
  eq('a view overrides the card',
    cas.extraCardStyle({ extra_card_style: 'match' }, view({ extra_card_style: 'ha' })), 'ha');
  eq('and can opt in on its own',
    cas.extraCardStyle({}, view({ extra_card_style: 'match' })), 'match');
  ok('it is a chrome-family design key', ds.DESIGN_KEYS.chrome.includes('extra_card_style'));

  eq('room cards sit above the tiles by default', cas.areaCardPlacement({}, undefined), 'above');
  eq('the card can move them into the grid',
    cas.areaCardPlacement({ area_card_placement: 'grid' }, undefined), 'grid');
  eq('a view overrides the card',
    cas.areaCardPlacement({ area_card_placement: 'grid' }, view({ area_card_placement: 'above' })), 'above');
  ok('placement is a chrome-family design key',
    ds.DESIGN_KEYS.chrome.includes('area_card_placement'));
  eq('how they are painted shows up in the Changes panel',
    ds.collectOverrides({ views: [view({ extra_card_style: 'match' })] }, pal)
      .map(o => ds.scopeKey(o.scope) + '/' + o.key),
    ['view:v/extra_card_style']);
  // "Reset all" walks collectOverrides and clears every key it returns, so a
  // list appearing here is a list about to be deleted.
  eq('the cards themselves never do', ds.collectOverrides({
    header_cards: A, views: [view({ header_cards: B, footer_cards: A })],
  }, pal).length, 0);

  console.log('\ncascade — elements');
  eq('unset elements are shown', cas.elementVisible(cin({}), 'toggle'), true);
  eq('a preset can hide one', cas.elementVisible(cin({
    tile_style: 'power-monitor', style_presets: { 'power-monitor': { elements: { toggle: false } } },
  }), 'toggle'), false);
  eq('a view overrides the preset', cas.elementVisible(cin({
    tile_style: 'power-monitor', style_presets: { 'power-monitor': { elements: { toggle: false } } },
  }, { id: 'v', name: 'V', elements: { toggle: true } }), 'toggle'), true);
  eq('the device overrides everything', cas.elementVisible(cin({
    tile_style: 'power-monitor',
    style_presets: { 'power-monitor': { elements: { toggle: true } } },
    device_styles: { dimmer: { elements: { toggle: false } } },
  }, { id: 'v', name: 'V', elements: { toggle: true } }), 'toggle'), false);
  // Opt-in defaults come from STYLE_ELEMENTS (def: false), not from call sites —
  // a renderer that forgets a literal cannot flip the default for everyone.
  eq('header_chips defaults OFF via STYLE_ELEMENTS',
    cas.elementVisible(cin({ tile_style: 'power-monitor' }), 'header_chips'), false);
  eq('elementDefault reads the table', cas.elementDefault('power-monitor', 'header_chips'), false);
  eq('elementDefault falls back to shown', cas.elementDefault('power-monitor', 'toggle'), true);
  // Every style that draws a primary on/off button must offer the element that
  // hides it, or the button is the one control the editor cannot reach.
  for (const style of ['default', 'power-monitor', 'light-control']) {
    ok(`${style} can hide its on/off button`,
      (h.STYLE_ELEMENTS[style] ?? []).some(e => e.id === 'toggle'));
    eq(`${style}'s on/off button is shown by default`,
      cas.elementDefault(style, 'toggle'), true);
  }
  eq('and it can be hidden per device', cas.elementVisible(cin({
    tile_style: 'light-control', device_styles: { dimmer: { elements: { toggle: false } } },
  }), 'toggle'), false);
  eq('a layer can still opt in', cas.elementVisible(cin({
    tile_style: 'power-monitor',
    device_styles: { dimmer: { elements: { header_chips: true } } },
  }), 'header_chips'), true);

  console.log('\ncascade — legacy aliases');
  eq('hero remaps to a power-monitor variant', cas.resolveStyle('hero'), { style: 'power-monitor', variant: 'big-number' });
  eq('ring remaps to the gauge', cas.resolveStyle('ring'), { style: 'power-monitor', variant: 'gauge' });
  eq('command remaps to the scene button', cas.resolveStyle('command'), { style: 'scene-button', variant: 'big-number' });
  eq('a missing custom style falls back to default',
    cas.resolveCustomStyle({}, 'custom:gone').base, 'default');

  // ── needs attention ────────────────────────────────────────────────────────
  console.log('\nattention — what gets flagged');
  const D = (name, entities, sw) => ({ device_id: name, name, area: 'Hall', sw_version: sw, entities });
  const E = (entity_id, domain) => ({ entity_id, domain });
  const S = {
    'sensor.a_batt': { state: '9', attributes: { device_class: 'battery' } },
    'sensor.b_batt': { state: '80', attributes: { device_class: 'battery' } },
    'binary_sensor.c_overtemp': { state: 'on', attributes: { device_class: 'heat' } },
    'sensor.c_power': { state: '5', attributes: { device_class: 'power' } },
    'update.d_fw': { state: 'on', attributes: { installed_version: '1.7.5', latest_version: '2.0.0' } },
    'sensor.d_power': { state: '1', attributes: {} },
    'sensor.e_power': { state: 'unavailable', attributes: {} },
    // an offline device that also has a stale alert reading
    'binary_sensor.e_overtemp': { state: 'on', attributes: { device_class: 'heat' } },
  };
  S['binary_sensor.e_overtemp'].state = 'unavailable';

  const lowBatt = D('Flat battery', [E('sensor.a_batt', 'sensor')], '1.7.5');
  const fine = D('Healthy', [E('sensor.b_batt', 'sensor')], '1.7.5');
  const hot = D('Overheating', [E('binary_sensor.c_overtemp', 'binary_sensor'), E('sensor.c_power', 'sensor')], '2.0.0');
  const old_fw = D('Needs update', [E('update.d_fw', 'update'), E('sensor.d_power', 'sensor')], '1.7.5');
  const gone = D('Offline', [E('sensor.e_power', 'sensor'), E('binary_sensor.e_overtemp', 'binary_sensor')], '1.6.0');
  const fleetD = [fine, lowBatt, hot, old_fw, gone];

  const items = att.attentionItems(fleetD, S);
  eq('a healthy device is not listed', items.some(i => i.device.name === 'Healthy'), false);
  eq('flags the right devices', items.map(i => i.device.name),
    ['Offline', 'Overheating', 'Flat battery', 'Needs update']);
  eq('worst first: offline, alert, battery, update', items.map(i => i.kinds[0]),
    ['offline', 'alert', 'battery', 'update']);
  ok('an offline device is not also reported for its stale alert',
    items.find(i => i.device.name === 'Offline').kinds.join() === 'offline');
  ok('the update detail names the version', items.find(i => i.device.name === 'Needs update').detail.join().includes('2.0.0'));
  eq('the battery threshold is configurable',
    att.attentionItems([lowBatt], S, { batteryBelow: 5 }).length, 0);

  console.log('\nattention — lights on');
  const LS = {
    'light.a': { state: 'on', attributes: { friendly_name: 'Hall lamp' } },
    'light.b': { state: 'off', attributes: {} },
    'light.c': { state: 'unavailable', attributes: {} },
    'switch.d': { state: 'on', attributes: {} },
  };
  const lightDev = D('Lights', [E('light.a', 'light'), E('light.b', 'light'),
    E('light.c', 'light'), E('switch.d', 'switch')], '1.0.0');
  const lc = att.lightCounts([lightDev], LS);
  eq('counts lights that are on', lc.on, 1);
  eq('an unavailable light is not counted at all', lc.total, 2);
  eq('a switch is not a light', lc.onNames.length, 1);
  eq('names the ones that are on', lc.onNames, ['Hall lamp']);
  eq('no lights means nothing to show', att.lightCounts([D('X', [], '1')], LS).total, 0);

  console.log('\nattention — labelled lights');
  const LL = {
    'switch.relay_lamp': { state: 'on', attributes: { friendly_name: 'Hall relay' } },
    'switch.relay_pump': { state: 'on', attributes: { friendly_name: 'Pump' } },
    'switch.plug_lamp': { state: 'off', attributes: {} },
    'light.real': { state: 'on', attributes: { friendly_name: 'Real light' } },
  };
  const lampRelay = { device_id: 'r', name: 'Relay', labels: ['dimming_lights'],
    entities: [E('switch.relay_lamp', 'switch')] };
  const pumpRelay = { device_id: 'p', name: 'Pump relay', labels: [],
    entities: [E('switch.relay_pump', 'switch')] };
  const plug = { device_id: 'g', name: 'Plug', entities: [E('switch.plug_lamp', 'switch')] };
  const realLight = { device_id: 'l', name: 'Lamp', entities: [E('light.real', 'light')] };
  const mixed = [lampRelay, pumpRelay, plug, realLight];

  eq('without labels, only real lights count', att.lightCounts(mixed, LL).total, 1);
  const labelled = att.lightCounts(mixed, LL, { labels: ['dimming_lights'] });
  eq('a labelled relay counts as a light', labelled.total, 2);
  eq('and is included when on', labelled.on, 2);
  ok('an unlabelled relay is left alone', !labelled.onNames.includes('Pump'));
  const withExtra = att.lightCounts(mixed, LL, { entities: ['switch.plug_lamp'] });
  eq('an explicitly named entity counts', withExtra.total, 2);
  eq('and its off state is respected', withExtra.on, 1);
  const viaBoth = att.lightCounts(mixed, LL, { labels: ['dimming_lights'], entities: ['switch.relay_lamp'] });
  eq('a device counted by both routes is only counted once', viaBoth.total, 2);

  console.log('\nattention — faults vs alarms');
  const AS = {
    'binary_sensor.hot': { state: 'on', attributes: { device_class: 'heat' } },
    'binary_sensor.smoke': { state: 'on', attributes: { device_class: 'smoke' } },
    'binary_sensor.wet': { state: 'on', attributes: { device_class: 'moisture' } },
    'sensor.alive': { state: '1', attributes: {} },
  };
  const faulty = D('Hot relay', [E('binary_sensor.hot', 'binary_sensor'), E('sensor.alive', 'sensor')], '1');
  const alarming = D('Smoke alarm', [E('binary_sensor.smoke', 'binary_sensor'), E('sensor.alive', 'sensor')], '1');
  const leaking = D('Leak', [E('binary_sensor.wet', 'binary_sensor'), E('sensor.alive', 'sensor')], '1');
  eq('a fault is the device complaining about itself', att.deviceFaults(faulty, AS), ['overtemp']);
  eq('an alarm is the world being wrong', att.environmentAlarms(alarming, AS), ['smoke']);
  eq('a fault is not an alarm', att.environmentAlarms(faulty, AS), []);
  eq('an alarm is not a fault', att.deviceFaults(alarming, AS), []);
  eq('both surface together', att.firingAlerts(leaking, AS), ['water']);
  eq('and a firing alarm reaches the attention list',
    att.attentionItems([alarming], AS).map(i => i.detail.join()), ['smoke']);

  console.log('\nattention — beta firmware');
  const BS = {
    // What a real Shelly looks like: a beta on offer permanently, and sometimes
    // a real release alongside it.
    'update.dev_beta_firmware': { state: 'on', attributes: { friendly_name: 'Dev Beta firmware', installed_version: '1.7.5', latest_version: '1.8.0-beta1' } },
    'update.dev_firmware': { state: 'on', attributes: { friendly_name: 'Dev Firmware', installed_version: '1.7.5', latest_version: '2.0.0' } },
    'update.betaonly_beta_firmware': { state: 'on', attributes: { friendly_name: 'Beta only Beta firmware', installed_version: '1.7.5', latest_version: '1.8.0-beta1' } },
    'sensor.dev_alive': { state: '1', attributes: {} },
    'sensor.betaonly_alive': { state: '1', attributes: {} },
  };
  const both2 = D('Real and beta', [E('update.dev_beta_firmware', 'update'), E('update.dev_firmware', 'update'), E('sensor.dev_alive', 'sensor')], '1.7.5');
  const betaOnly = D('Beta only', [E('update.betaonly_beta_firmware', 'update'), E('sensor.betaonly_alive', 'sensor')], '1.7.5');

  eq('a beta-only offer is not an update', att.hasUpdate(betaOnly, BS), false);
  eq('a real release still is', att.hasUpdate(both2, BS), true);
  eq('and the real one is the version reported', att.pendingUpdate(both2, BS).next, '2.0.0');
  eq('betas can be opted into', att.hasUpdate(betaOnly, BS, { includeBeta: true }), true);
  eq('a beta-only device stays out of the attention list',
    att.attentionItems([betaOnly], BS).length, 0);
  eq('but appears when betas are wanted',
    att.attentionItems([betaOnly], BS, { includeBeta: true }).length, 1);
  eq('detection covers the id and the name',
    [att.isBetaUpdate('update.x_beta_firmware'), att.isBetaUpdate('update.x', { friendly_name: 'X Beta firmware' }),
      att.isBetaUpdate('update.x_firmware', { friendly_name: 'X Firmware' })],
    [true, true, false]);

  console.log('\nattention — update predicate');
  const US = {
    'update.real': { state: 'on', attributes: { installed_version: '1.0', latest_version: '2.0' } },
    'update.same': { state: 'on', attributes: { installed_version: '2.0', latest_version: '2.0' } },
    'sensor.up': { state: '1', attributes: {} },
  };
  const realUpd = D('Has update', [E('update.real', 'update'), E('sensor.up', 'sensor')], '1');
  const fakeUpd = D('No real update', [E('update.same', 'update'), E('sensor.up', 'sensor')], '1');
  eq('an update to a different version counts', att.hasUpdate(realUpd, US), true);
  eq('an "update" to the same version does not', att.hasUpdate(fakeUpd, US), false);
  eq('the attention list uses the same rule',
    att.attentionItems([fakeUpd], US).length, 0);

  console.log('\nattention — firmware spread');
  const groups = att.firmwareGroups(fleetD);
  eq('groups by semantic version', groups.map(g => g.version), ['2.0.0', '1.7.5', '1.6.0']);
  eq('counts each', groups.map(g => g.devices.length), [1, 3, 1]);
  ok('the highest version is marked current', groups[0].current && !groups[1].current);
  eq('a Shelly build string reduces to its version',
    att.shortVersion('20260311-095847/1.7.5-g9979d16'), '1.7.5');
  eq('1.10 sorts above 1.9, not below', att.compareVersions('1.10.0', '1.9.9') > 0, true);
  eq('devices with no version are skipped',
    att.firmwareGroups([D('No version', [], undefined)]).length, 0);

  console.log('\nshelly-cloud-import — server + image URL resolution');
  const sci = req(join(process.cwd(), OUT, 'shelly-cloud-import.js'));
  eq('bare host normalizes', sci.normalizeCloudServer('shelly-59-eu.shelly.cloud'), 'https://shelly-59-eu.shelly.cloud');
  eq('device cloud-config paste (port + /jrpc) normalizes',
    sci.normalizeCloudServer('shelly-59-eu.shelly.cloud:6022/jrpc'), 'https://shelly-59-eu.shelly.cloud');
  eq('full URL paste normalizes', sci.normalizeCloudServer('https://shelly-1-eu.shelly.cloud/'), 'https://shelly-1-eu.shelly.cloud');
  eq('garbage is rejected', sci.normalizeCloudServer('not a server'), undefined);
  const SRV = 'https://shelly-59-eu.shelly.cloud';
  eq('stock room image goes to the public CDN',
    sci.resolveCloudImage('images/room_def/living_room_img_def_m.jpg', SRV),
    'https://control.shelly.cloud/images/room_def/living_room_img_def_m.jpg');
  eq('fullSize swaps _m for _l on stock images',
    sci.resolveCloudImage('images/room_def/living_room_img_def_m.jpg', SRV, true),
    'https://control.shelly.cloud/images/room_def/living_room_img_def_l.jpg');
  eq('product image resolves (no size variants)',
    sci.resolveCloudImage('images/device_images/SNSW-001P16EU.png', SRV, true),
    'https://control.shelly.cloud/images/device_images/SNSW-001P16EU.png');
  eq('custom upload goes to the user shard under /shelly_files/',
    sci.resolveCloudImage('assets/user_images/hash/room/thumb_abc.jpg', SRV),
    'https://shelly-59-eu.shelly.cloud/shelly_files/assets/user_images/hash/room/thumb_abc.jpg');
  eq('fullSize drops the thumb_ prefix on custom uploads',
    sci.resolveCloudImage('assets/user_images/hash/room/thumb_abc.jpg', SRV, true),
    'https://shelly-59-eu.shelly.cloud/shelly_files/assets/user_images/hash/room/abc.jpg');
  eq('unknown path shapes resolve to nothing', sci.resolveCloudImage('weird/thing.png', SRV), undefined);
  ok('stock detector', sci.isStockRoomImage('images/room_def/x.jpg') && !sci.isStockRoomImage('assets/user_images/h/room/t.jpg'));

  console.log('\nshelly-cloud-import — a reply is not trusted to have the documented shape');
  eq('an https URL passes through', sci.resolveCloudImage('https://cdn.example/x.png', SRV), 'https://cdn.example/x.png');
  eq('plain http does not', sci.resolveCloudImage('http://cdn.example/x.png', SRV), undefined);
  eq('nor any other scheme',
    ['javascript:alert(1)', 'data:image/png;base64,AA', '//cdn.example/x.png', 'file:///etc/passwd']
      .map(p => sci.resolveCloudImage(p, SRV)), [undefined, undefined, undefined, undefined]);
  eq('a non-string image resolves to nothing instead of throwing',
    [42, {}, null, ['images/x.png']].map(p => sci.resolveCloudImage(p, SRV)), [undefined, undefined, undefined, undefined]);
  eq('and is not a stock image', [sci.isStockRoomImage(42), sci.isStockRoomImage({})], [false, false]);
  eq('a non-string device id has no MAC', [sci.cloudMac(12), sci.cloudMac(null)], [undefined, undefined]);
  {
    const lists = sci.sanitizeCloudLists(
      { 1: { id: 1, name: 'Stofa', image: 'images/room_def/a_m.jpg', floor: 0 },
        2: { id: 2, name: 7, image: { url: 'x' } },
        3: { id: 'three', name: 'no numeric id' }, 4: null, 5: 'junk' },
      { a: { id: 'aabbcc000001', name: ['x'], image: 5, type: 'SNSW-001P16EU', room_id: '1' },
        b: { name: 'no id' }, c: 3 });
    // Every field is present on every row; a bad or absent one is `undefined`.
    eq('rooms keep their good fields, lose the bad ones, and rows without an id go',
      lists.rooms, [{ id: 1, name: 'Stofa', image: 'images/room_def/a_m.jpg', floor: 0, position: undefined },
        { id: 2, name: '', image: undefined, floor: undefined, position: undefined }]);
    eq('devices likewise', lists.devices,
      [{ id: 'aabbcc000001', name: undefined, type: 'SNSW-001P16EU', image: undefined, room_id: undefined, category: undefined }]);
    eq('lists that are not objects come back empty', sci.sanitizeCloudLists(null, 'x'), { rooms: [], devices: [] });
    eq('matching survives a room with no usable name',
      [...sci.matchCloudRooms(lists.rooms, ['Stofa', 'Eldhús'])], [[1, 'Stofa'], [2, undefined]]);
    eq('and a registry row with a malformed connection',
      [...sci.matchCloudDevices(lists.devices, [{ id: 'd1', connections: [['mac', 5], ['mac', 'aa:bb:cc:00:00:01']], identifiers: [['shelly', 9]] }])],
      [['aabbcc000001', ['d1']]]);
  }

  console.log('\nshelly-cloud-import — room + device matching');
  const rooms = [
    { id: 1, name: 'Stofa' }, { id: 2, name: 'Bílskúr' }, { id: 3, name: 'Hol' }, { id: 4, name: 'Wc' },
  ];
  const areas = ['Living Room', 'Bilskur', 'Hol'];
  const rm = sci.matchCloudRooms(rooms, areas);
  eq('exact name pairs', rm.get(3), 'Hol');
  eq('accents are ignored (Bílskúr ↔ Bilskur)', rm.get(2), 'Bilskur');
  eq('no match maps to undefined', rm.get(1), undefined);
  eq('cloud MAC of a channel id strips the suffix', sci.cloudMac('a1b2c3d4e5f6_1'), 'a1b2c3d4e5f6');
  eq('virtual-group ids are not MACs', sci.cloudMac('group-3'), undefined);
  const registry = [
    { id: 'ha1', connections: [['mac', 'AA:BB:CC:00:00:01']] },
    { id: 'ha1shadow', identifiers: [['shelly', 'AABBCC000001']] },
    { id: 'ha2', connections: [['mac', 'aa:bb:cc:00:00:02']] },
    { id: 'other', identifiers: [['hue', 'abc']] },
  ];
  const dm = sci.matchCloudDevices(
    [{ id: 'aabbcc000001' }, { id: 'aabbcc000002_1' }, { id: 'ffffff000000' }], registry);
  eq('MAC matches every registry row that carries it (connection AND identifier)',
    dm.get('aabbcc000001').sort(), ['ha1', 'ha1shadow']);
  eq('channel-suffixed cloud id still matches', dm.get('aabbcc000002'), ['ha2']);
  eq('unknown MACs are absent', dm.has('ffffff000000'), false);



  console.log('\nupdate policy - when the card re-renders');
  {
    const dev = (id, domain) => ({ device_id: 'd', entities: [{ entity_id: id, domain }] });
    // Every call needs a baseline; these are the "nothing interesting happened"
    // defaults that each case then varies one thing from.
    const base = {
      changedKeys: ['hass'],
      oldStates: { 'sensor.a': 1, 'switch.b': 'off' },
      newStates: { 'sensor.a': 1, 'switch.b': 'off' },
      devices: [dev('sensor.a', 'sensor'), dev('switch.b', 'switch')],
      inputTargets: [],
      now: 10_000,
      lastSensorRender: 0,
    };
    const run = (over) => up.computeUpdateReason({ ...base, ...over });

    eq('nothing of ours changed - skip', run({}).render, false);
    eq('and says so', run({}).reason, 'none');

    eq('a config change always renders', run({ changedKeys: ['_config'] }).reason, 'local-state');
    eq('so does UI state', run({ changedKeys: ['_detailDevice'] }).reason, 'local-state');
    // Batched with a hass push that touches nothing of ours, a key missing from
    // the list falls through to the state diff and the render is skipped: the
    // confirm prompt, the attention list and a dismissed notice all could.
    eq('UI state arriving with an unrelated hass push still renders',
      ['_confirmOff', '_attentionOpen', '_dimFeedback', '_delegateNoticeDismissed', '_discoveryNoticeDismissed']
        .filter(k => !run({ changedKeys: ['hass', k] }).render), []);
    // An energy_entity override (a Utility Meter helper) and a light_entities id
    // belong to no discovered device; the card hands them in with the input targets.
    eq('a watched entity outside the device list renders', run({
      inputTargets: ['sensor.meter_today'],
      oldStates: { 'sensor.meter_today': '1.2' },
      newStates: { 'sensor.meter_today': '1.3' },
    }).render, true);
    eq('a non-hass property renders rather than guessing',
      run({ changedKeys: ['somethingNew'] }).reason, 'non-hass');

    // The guard that matters most: every key in LOCAL_RENDER_KEYS must force a
    // render. A new piece of UI state forgotten from that list is the failure
    // this whole extraction exists to make visible.
    eq('every local key forces a render',
      up.LOCAL_RENDER_KEYS.filter((k) => !run({ changedKeys: [k] }).render), []);

    eq('no old hass yet', run({ oldStates: undefined }).reason, 'no-baseline');
    eq('no device cache yet', run({ devices: null }).reason, 'no-baseline');

    eq('a switch changing renders at once', run({
      newStates: { 'sensor.a': 1, 'switch.b': 'on' },
    }).reason, 'interactive');

    // An input target usually belongs to another device entirely, so the
    // per-device scan would never see it.
    eq('an input target on no discovered device still renders', run({
      inputTargets: ['light.elsewhere'],
      oldStates: { 'light.elsewhere': 'off' },
      newStates: { 'light.elsewhere': 'on' },
    }).reason, 'input-target');

    // Sensor churn: render once, then coalesce until the window elapses.
    const churn = { newStates: { 'sensor.a': 2, 'switch.b': 'off' } };
    const due = run({ ...churn, now: 10_000, lastSensorRender: 0 });
    eq('a sensor change past the window renders', due.reason, 'sensor-due');
    ok('and asks the caller to stamp the clock', due.stampSensorRender === true);

    const soon = run({ ...churn, now: 10_500, lastSensorRender: 10_000 });
    eq('a sensor change inside the window defers', soon.reason, 'sensor-throttled');
    eq('and does not render', soon.render, false);
    eq('scheduling the remainder of the window', soon.scheduleIn, 1500);
    ok('a deferred render never stamps the clock', soon.stampSensorRender === false);

    // A switch and a sensor changing together must not be throttled.
    eq('interactive beats sensor throttling', run({
      newStates: { 'sensor.a': 2, 'switch.b': 'on' },
      now: 10_100, lastSensorRender: 10_000,
    }).reason, 'interactive');

    // A free tile reads entities of devices the card may not discover. They
    // join the scan as any device's entities do: a sensor waits out the window,
    // anything else renders at once.
    const free = { freeEntities: ['sensor.uti_hiti', 'switch.uti_ljos'],
      oldStates: { ...base.oldStates, 'sensor.uti_hiti': '1', 'switch.uti_ljos': 'off' } };
    const freeRun = (newStates, extra = {}) => run({ ...free, newStates: { ...free.oldStates, ...newStates }, ...extra });
    eq('a free tile\'s sensor on no discovered device: rendered past the window, deferred inside it, as any sensor', [
      freeRun({ 'sensor.uti_hiti': '2' }).reason, freeRun({ 'sensor.uti_hiti': '2' }, { now: 10_500, lastSensorRender: 10_000 }).reason,
      freeRun({ 'sensor.uti_hiti': '2' }, { now: 10_500, lastSensorRender: 10_000 }).scheduleIn,
    ], ['sensor-due', 'sensor-throttled', 1500]);
    eq('…its switch renders at once, even inside the window', freeRun({ 'switch.uti_ljos': 'on' }, { now: 10_100, lastSensorRender: 10_000 }).reason, 'interactive');
    eq('…an entity no free tile names changes nothing', freeRun({ 'sensor.annad': '5' }).reason, 'none');

    // House info reads the whole house: with freeInfo any new states object is a
    // sensor change — throttled, never at once — and without it nothing changes.
    const person = { oldStates: { ...base.oldStates, 'person.anna': 'not_home' } };
    const infoRun = (extra = {}) => run({ ...person, newStates: { ...person.oldStates, 'person.anna': 'home' }, ...extra });
    eq('freeInfo: a change on no device and no free entity renders past the window, deferred inside it; without freeInfo nothing', [
      infoRun({ freeInfo: true }).reason, infoRun({ freeInfo: true, now: 10_500, lastSensorRender: 10_000 }).reason,
      infoRun({ freeInfo: true, now: 10_500, lastSensorRender: 10_000 }).scheduleIn, infoRun().reason, infoRun({ freeInfo: false }).reason,
    ], ['sensor-due', 'sensor-throttled', 1500, 'none', 'none']);
    eq('…the same states object is no change, and a switch of a device still renders at once', [
      run({ freeInfo: true, newStates: base.oldStates }).reason,
      run({ freeInfo: true, newStates: { ...base.oldStates, 'switch.b': 'on' }, now: 10_100, lastSensorRender: 10_000 }).reason,
    ], ['none', 'interactive']);

    // A device renamed, moved to another room or paired: Home Assistant hands
    // over new entities / devices / areas objects and often the same states.
    // The states diff sees nothing, so the registries are compared by identity.
    const reg = [{ e: 1 }, { d: 1 }, { a: 1 }];
    const regRun = (next, extra = {}) => run({ oldRegistries: reg, newRegistries: next, ...extra });
    eq('a new entities, devices or areas object renders at once, inside the window too; the same three are no change', [
      regRun([{ e: 2 }, reg[1], reg[2]]).reason, regRun([reg[0], { d: 2 }, reg[2]]).reason,
      regRun([reg[0], reg[1], { a: 2 }], { now: 10_100, lastSensorRender: 10_000 }).reason,
      regRun([reg[0], reg[1], { a: 2 }], { now: 10_100, lastSensorRender: 10_000 }).render,
      regRun([...reg]).reason,
    ], ['registry', 'registry', 'registry', true, 'none']);
    eq('…a new state for an entity on no cached device (a device just paired) comes with new registries, and renders', regRun(
      [{ e: 2 }, { d: 2 }, reg[2]], { newStates: { ...base.oldStates, 'switch.nytt': 'on' } }).reason, 'registry');
    eq('…without registries given, the old answer', run({}).reason, 'none');
  }

  console.log('\nfont catalogue - one list');
  {
    // The card's <link> and the editor's picker read the same array, so a font
    // offered in the editor is always one the stylesheet actually loads.
    const cdn = fo.FONT_OPTIONS.filter((f) => f.cdn).map((f) => f.cdn);
    eq('CDN list is derived from the catalogue', fo.CDN_FONT_FAMILIES, cdn);
    ok('there are display fonts to load', fo.CDN_FONT_FAMILIES.length > 0);
    ok('every CDN family is in Google Fonts + form',
      fo.CDN_FONT_FAMILIES.every((f) => !f.includes(' ')));
    ok('the href names every family',
      fo.CDN_FONT_FAMILIES.every((f) => fo.cdnFontHref().includes(`family=${f}`)));
    // usesCdnFont drives whether the stylesheet is fetched at all.
    ok('a CDN font is recognised from a css font-family value',
      fo.usesCdnFont("'Bebas Neue', sans-serif"));
    ok('a bundled font does not trigger the CDN fetch',
      !fo.usesCdnFont("'Pacifico', cursive"));
    ok('nor does a system font', !fo.usesCdnFont('Inter, sans-serif'));
    // Bundled fonts must not also be fetched from the CDN.
    eq('bundled and CDN groups do not overlap',
      fo.FONT_OPTIONS.filter((f) => f.group === 'Bundled' && f.cdn), []);
  }

  console.log('\nsensor tile - what it leads with');
  {
    const ent = (id, domain, category) => ({ entity_id: id, domain, entity_category: category });
    const st = (state, unit, dc) => ({ state, attributes: { unit_of_measurement: unit, device_class: dc } });

    // A room sensor: a priority class present and live.
    const room = { device_id: 'r', entities: [
      ent('sensor.rssi', 'sensor'), ent('sensor.temp', 'sensor'), ent('sensor.hum', 'sensor'),
    ]};
    const roomStates = {
      'sensor.rssi': st('-60', 'dBm', 'signal_strength'),
      'sensor.temp': st('21.5', '°C', 'temperature'),
      'sensor.hum':  st('44', '%', 'humidity'),
    };
    eq('a priority class wins over other readings',
      sp.pickPrimarySensor(room, roomStates).entity_id, 'sensor.temp');

    // The regression that prompted this: a machine whose only recognised class
    // is a dead battery, and whose real readings carry no device_class at all.
    const pc = { device_id: 'pc', entities: [
      ent('sensor.batt', 'sensor'), ent('sensor.cpu', 'sensor'), ent('sensor.mem', 'sensor'),
      ent('sensor.disk', 'sensor'), ent('sensor.fw', 'sensor'),
    ]};
    const pcStates = {
      'sensor.batt': st('unavailable', '%', 'battery'),
      'sensor.cpu':  st('24', '%', undefined),
      'sensor.mem':  st('49.2', '%', undefined),
      'sensor.disk': st('476.4', 'GB', 'data_size'),
      'sensor.fw':   { state: '20260311-095847/1.7.5', attributes: {} },
    };
    eq('an unavailable priority class is skipped, not preferred',
      sp.pickPrimarySensor(pc, pcStates).entity_id, 'sensor.cpu');
    ok('a classless reading is usable', sp.isMeasurement(ent('sensor.cpu', 'sensor'), pcStates));
    ok('an unavailable one is not', !sp.isMeasurement(ent('sensor.batt', 'sensor'), pcStates));
    // The unit test is load-bearing: without it this parses to a "2026.0" chip.
    ok('a firmware string is not a measurement',
      !sp.isMeasurement(ent('sensor.fw', 'sensor'), pcStates));

    eq('the rest become chips, primary excluded',
      sp.pickSecondarySensors(pc, pcStates, 'sensor.cpu').map(e => e.entity_id),
      ['sensor.mem', 'sensor.disk']);

    // Diagnostic readings are a last resort, not a chip. A door sensor or a
    // phone reports nothing BUT its battery, and HA files battery as
    // diagnostic - excluding it outright blanked nine real devices.
    const doorSensor = { device_id: 'ds', entities: [
      ent('sensor.rssi', 'sensor', 'diagnostic'), ent('sensor.batt', 'sensor', 'diagnostic'),
    ]};
    const doorStates = {
      'sensor.rssi': st('-71', 'dBm', 'signal_strength'),
      'sensor.batt': st('50', '%', 'battery'),
    };
    eq('a battery-only device leads with its battery',
      sp.pickPrimarySensor(doorSensor, doorStates).entity_id, 'sensor.batt');
    eq('but a diagnostic reading never becomes a chip',
      sp.pickSecondarySensors(doorSensor, doorStates, 'sensor.batt'), []);
    // Only a priority class earns the last resort, or every device would lead
    // with its signal strength.
    const rssiOnly = { device_id: 'ro', entities: [ent('sensor.rssi', 'sensor', 'diagnostic')] };
    eq('an off-list diagnostic is still not a headline',
      sp.pickPrimarySensor(rssiOnly, { 'sensor.rssi': st('-71', 'dBm', 'signal_strength') }), undefined);
    // A real reading always outranks the diagnostic fallback.
    const relay = { device_id: 'rl', entities: [
      ent('sensor.devtemp', 'sensor', 'diagnostic'), ent('sensor.power', 'sensor'),
    ]};
    eq('a live power reading beats a diagnostic temperature',
      sp.pickPrimarySensor(relay, {
        'sensor.devtemp': st('63.5', '°C', 'temperature'),
        'sensor.power': st('2.8', 'W', 'power'),
      }).entity_id, 'sensor.power');

    // Nothing numeric at all: fall through to the binary sensor.
    const motion = { device_id: 'm', entities: [
      ent('binary_sensor.motion', 'binary_sensor'), ent('sensor.batt', 'sensor'),
    ]};
    const motionStates = {
      'binary_sensor.motion': st('on', undefined, 'motion'),
      'sensor.batt': st('unavailable', '%', 'battery'),
    };
    eq('no usable number means no primary',
      sp.pickPrimarySensor(motion, motionStates), undefined);
    eq('and the binary sensor carries the tile',
      sp.pickPrimaryBinary(motion, motionStates).entity_id, 'binary_sensor.motion');

    // A device reporting nothing usable renders "No sensor" — still correct.
    const dead = { device_id: 'x', entities: [ent('sensor.a', 'sensor')] };
    eq('a device with nothing live has no primary',
      sp.pickPrimarySensor(dead, { 'sensor.a': st('unknown', '%', undefined) }), undefined);
  }

  console.log('\ndiscovery stats - saying what was hidden');
  {
    const stats = () => ({ notShelly: 0, byIntegration: 0, byDomain: 0, byScope: 0, integrations: [] });

    // Shelly mode drops everything that is not a Shelly, and that is the whole
    // mode rather than a filter - most "my device is missing" reports are this.
    const sh = stats();
    const shOut = h.getAllDevices(hass, {}, sh);
    ok('shelly mode reports what it left out', sh.notShelly > 0);
    eq('and blames nothing else', [sh.byIntegration, sh.byDomain, sh.byScope], [0, 0, 0]);
    // The Hue lamp is the non-Shelly device in the fixture fleet.
    ok('the dropped device really is absent', !shOut.some(d => d.name === 'Hue lamp'));

    // Universal mode with everything in scope hides nothing at all.
    const uni = stats();
    const uniOut = h.getAllDevices(hass, { universal: true, scope: 'all' }, uni);
    // The fixture carries one mobile_app device, and mobile_app is on the
    // built-in deny list - so "hides nothing" would be the wrong claim here.
    eq('universal mode still applies the built-in deny list',
      [uni.notShelly, uni.byDomain, uni.byScope], [0, 0, 0]);
    eq('and names the integration responsible', uni.integrations, ['mobile_app']);
    eq('one device, counted once', uni.byIntegration, 1);
    ok('and shows more than shelly mode did', uniOut.length > shOut.length);

    // A domain filter is attributed to the domain, not to the integration.
    const dom = stats();
    h.getAllDevices(hass, { universal: true, scope: 'all', excludeDomains: ['light'] }, dom);
    ok('excluding a domain is reported as such', dom.byDomain > 0);
    eq('and does not inflate the integration count', dom.byIntegration, 1);

    // Scope is counted after the device is built, so it is exact: the two
    // scopes differ by precisely the number the stats claim.
    const narrow = stats();
    const narrowOut = h.getAllDevices(hass, { universal: true, scope: 'controllable' }, narrow);
    eq('scope accounting balances', narrowOut.length + narrow.byScope, uniOut.length);

    // Attribution is per device, not per entity: a device only counts as hidden
    // when nothing of it survived. Every count must be within the fleet size.
    ok('no count exceeds the fleet',
      sh.notShelly <= Object.keys(hass.devices).length);
  }

  console.log('\nattention - grouping and muting by integration');
  {
    const item = (name, integration, kinds) => ({
      device: { device_id: name, name, integration }, kinds, detail: kinds,
    });
    // Shaped like the real measurement: one integration drowning the rest.
    const items = [
      item('Speaker 1', 'music_assistant', ['offline']),
      item('Speaker 2', 'music_assistant', ['offline']),
      item('Speaker 3', 'music_assistant', ['offline']),
      item('Relay',     'shelly',          ['offline']),
      item('Dimmer',    'shelly',          ['update']),
      item('Repo A',    'hacs',            ['update']),
      item('Nameless',  '',                ['battery']),
    ];

    const groups = att.groupAttention(items);
    // Order is by worst kind first: a flat battery outranks an available
    // update, so 'other' sits above 'hacs' despite being smaller.
    eq('one group per integration, worst first', groups.map(g => g.integration),
      ['music_assistant', 'shelly', 'other', 'hacs']);
    eq('and every item is kept', att.countItems(groups), items.length);
    eq('a missing integration lands under "other"',
      groups.find(g => g.integration === 'other').items.length, 1);

    // Ordering: worst kind first, then size. shelly has an offline too, so it
    // outranks hacs (updates only) despite being smaller than music_assistant.
    eq('worst kind orders above size', groups.map(g => g.worst),
      ['offline', 'offline', 'battery', 'update']);
    ok('the bigger offline group leads',
      groups[0].integration === 'music_assistant' && groups[0].items.length === 3);

    // Muting sets aside rather than deletes: a setting you cannot see is a
    // setting you cannot undo, which is what the No Room filter taught.
    const split = att.splitMuted(groups, ['music_assistant']);
    eq('muted groups leave the shown list',
      split.shown.map(g => g.integration), ['shelly', 'other', 'hacs']);
    eq('but are still returned, with their items',
      [split.muted.length, split.muted[0].items.length], [1, 3]);
    eq('the count drops by exactly what was muted', att.countItems(split.shown), 4);

    eq('muting is case-insensitive',
      att.splitMuted(groups, ['MUSIC_ASSISTANT']).shown.length, 3);
    eq('muting nothing changes nothing', att.splitMuted(groups, []).shown.length, 4);
    eq('and neither does an unset list', att.splitMuted(groups, undefined).shown.length, 4);
    eq('muting an integration that is not there is harmless',
      att.splitMuted(groups, ['zwave']).shown.length, 4);
    eq('muting everything leaves a zero count',
      att.countItems(att.splitMuted(groups, ['music_assistant', 'shelly', 'hacs', 'other']).shown), 0);
    eq('an empty list groups to nothing', att.groupAttention([]), []);
  }

  console.log('\nfirmware spread - per integration, or it means nothing');
  {
    const dev = (name, integration, sw) => ({ device_id: name, name, integration, sw_version: sw, entities: [] });
    // Shaped like the real fleet: one integration drifting badly, one mildly,
    // several settled, and a vendor whose version string is not a number.
    const fleet = [
      dev('s1', 'shelly', '1.7.5'), dev('s2', 'shelly', '1.7.5'),
      dev('s3', 'shelly', '2.7.4'), dev('s4', 'shelly', '1.4.4'),
      dev('h1', 'hue', '1.2.3'), dev('h2', 'hue', '1.2.4'),
      dev('w1', 'wled', '16.0.1'), dev('w2', 'wled', '16.0.1'),
      dev('b1', 'bthome', 'BTHome BLE v2'),
      dev('n1', 'nofw', undefined),
    ];

    // The old flat call is what put "newest" on a BTHome label: version strings
    // from different vendors are not on a common scale.
    const flat = att.firmwareGroups(fleet);
    ok('flat grouping still mixes vendors', flat.length > 3);
    ok('and its "newest" is whatever sorted highest, not per vendor',
      flat.find(g => g.current).devices[0].integration !== 'shelly');

    const byInt = att.firmwareByIntegration(fleet);
    eq('only integrations that disagree with themselves',
      byInt.map(x => x.integration), ['shelly', 'hue']);
    eq('the widest spread leads', byInt[0].groups.length, 3);
    eq('and counts only its own devices', byInt[0].total, 4);

    // The whole point: newest is now newest WITHIN the integration.
    eq('newest is the top version of that integration',
      byInt[0].groups.find(g => g.current).version, '2.7.4');
    eq('and hue gets its own newest', byInt[1].groups.find(g => g.current).version, '1.2.4');

    ok('a settled integration is dropped', !byInt.some(x => x.integration === 'wled'));
    ok('so is one with a single odd version string',
      !byInt.some(x => x.integration === 'bthome'));
    eq('a device with no firmware is not counted',
      byInt.reduce((n, x) => n + x.total, 0), 6);

    // Muting reaches the firmware block too - it lives inside the same section.
    eq('a muted integration drops out of the spread',
      att.firmwareByIntegration(fleet, ['shelly']).map(x => x.integration), ['hue']);
    eq('case-insensitively',
      att.firmwareByIntegration(fleet, ['SHELLY']).map(x => x.integration), ['hue']);
    eq('a settled fleet reports no drift',
      att.firmwareByIntegration([dev('a', 'shelly', '1.0.0'), dev('b', 'shelly', '1.0.0')]), []);
    eq('and an empty fleet likewise', att.firmwareByIntegration([]), []);
  }

  console.log('\nsensor keys - one list, classes and entity ids');
  {
    const ent = (id, domain, category) => ({ entity_id: id, domain, entity_category: category });
    const st = (state, unit, dc) => ({ state, attributes: { unit_of_measurement: unit, device_class: dc } });

    ok('an entity id is recognised by its dot', sk.isEntityKey('sensor.bordtolva_cpu_load'));
    ok('a device_class is not', !sk.isEntityKey('temperature'));
    // The keys the card already ships must never be mistaken for entity ids.
    eq('no existing chip key contains a dot',
      ['power','energy','temperature','humidity','co2','rssi','fw_version','power_factor']
        .filter(sk.isEntityKey), []);

    const mixed = ['temperature', 'sensor.pc_cpu', 'power', 'sensor.pc_mem'];
    eq('classes split out in order', sk.classKeys(mixed), ['temperature', 'power']);
    eq('entity ids split out in order', sk.entityKeys(mixed), ['sensor.pc_cpu', 'sensor.pc_mem']);

    // The list reaches every tile, so a named entity must apply only to the
    // device that owns it - otherwise one CPU sensor draws a chip on all of them.
    const pc = { device_id: 'pc', entities: [ent('sensor.pc_cpu', 'sensor'), ent('sensor.pc_mem', 'sensor')] };
    const lamp = { device_id: 'l', entities: [ent('sensor.lamp_power', 'sensor')] };
    eq('a device gets the ids it owns',
      sk.namedEntitiesOn(pc, mixed).map(e => e.entity_id), ['sensor.pc_cpu', 'sensor.pc_mem']);
    eq('and another device gets none of them', sk.namedEntitiesOn(lamp, mixed), []);
    eq('config order wins over registry order',
      sk.namedEntitiesOn(pc, ['sensor.pc_mem', 'sensor.pc_cpu']).map(e => e.entity_id),
      ['sensor.pc_mem', 'sensor.pc_cpu']);
    eq('an id naming nothing on this device is skipped',
      sk.namedEntitiesOn(pc, ['sensor.nope', 'sensor.pc_cpu']).map(e => e.entity_id), ['sensor.pc_cpu']);
    eq('no list at all is no named entities', sk.namedEntitiesOn(pc, undefined), []);

    // "Select all" is about the class pills. No pill stands for a named entity,
    // so wiping them there deletes a choice the user cannot see on screen.
    eq('select-all keeps the entity ids',
      sk.selectAllKeys(['sensor.pc_cpu', 'temperature'], ['temperature', 'humidity']),
      ['sensor.pc_cpu', 'temperature', 'humidity']);
    eq('select-all from nothing is just the classes',
      sk.selectAllKeys(undefined, ['temperature']), ['temperature']);

    // THE BUG the audit found: while inheriting, the editor's entity field was
    // seeded from this scope's own list (undefined) rather than what is in
    // force, so it showed nothing while entities were live - and because the
    // field commits what it shows, adding one deleted every inherited one.
    const INHERITED = ['temperature', 'sensor.pc_cpu'];
    eq('an inheriting scope shows the ids in force',
      sk.namedEntitiesInForce(undefined, INHERITED), ['sensor.pc_cpu']);
    eq('a scope with its own list shows its own',
      sk.namedEntitiesInForce(['sensor.pc_mem'], INHERITED), ['sensor.pc_mem']);
    eq('adding one while inheriting keeps the inherited one',
      sk.withNamedEntities(undefined, INHERITED, ['temperature', 'power'],
        ['sensor.pc_cpu', 'sensor.pc_mem']),
      ['temperature', 'sensor.pc_cpu', 'sensor.pc_mem']);
    eq('and keeps the class half too',
      sk.withNamedEntities(['power', 'sensor.pc_cpu'], INHERITED, ['temperature', 'power'],
        ['sensor.pc_cpu']),
      ['power', 'sensor.pc_cpu']);
    eq('removing the last of everything clears the override',
      sk.withNamedEntities([], INHERITED, ['temperature', 'power'], []), undefined);
    // An inherited class key that is not on offer here must not be invented.
    eq('only offered class keys survive the inherit path',
      sk.withNamedEntities(undefined, ['temperature', 'ghost'], ['temperature'], []),
      ['temperature']);

    // Naming entities is how you build a tile the class vocabulary cannot reach.
    const pcStates = {
      'sensor.pc_cpu': st('24', '%', undefined),
      'sensor.pc_mem': st('49.48', '%', undefined),
    };
    eq('a named entity leads the tile',
      sp.pickPrimarySensor(pc, pcStates, ['sensor.pc_mem']).entity_id, 'sensor.pc_mem');
    eq('and the rest follow in the order named',
      sp.pickSecondarySensors(pc, pcStates, 'sensor.pc_mem', 4, ['sensor.pc_mem', 'sensor.pc_cpu'])
        .map(e => e.entity_id), ['sensor.pc_cpu']);

    // Naming adds to the automatic selection rather than replacing it - the
    // chip list is a general "what shows here" setting, and naming one reading
    // must not silently switch the rest off.
    const box = { device_id: 'b', entities: [
      ent('sensor.a', 'sensor'), ent('sensor.b', 'sensor'),
      ent('sensor.c', 'sensor'), ent('sensor.d', 'sensor'),
    ]};
    const boxStates = {
      'sensor.a': st('1', 'W', 'power'),   'sensor.b': st('2', 'W', 'power'),
      'sensor.c': st('3', 'W', 'power'),   'sensor.d': st('4', 'W', 'power'),
    };
    eq('a named chip leads and the others still follow',
      sp.pickSecondarySensors(box, boxStates, undefined, 4, ['sensor.c'])
        .map(e => e.entity_id), ['sensor.c', 'sensor.a', 'sensor.b', 'sensor.d']);
    eq('a named entity is never chipped twice',
      sp.pickSecondarySensors(box, boxStates, undefined, 4, ['sensor.c', 'sensor.a'])
        .map(e => e.entity_id), ['sensor.c', 'sensor.a', 'sensor.b', 'sensor.d']);
    eq('the cap still holds, and names win the slots',
      sp.pickSecondarySensors(box, boxStates, undefined, 2, ['sensor.d'])
        .map(e => e.entity_id), ['sensor.d', 'sensor.a']);
    // Naming as many as the cap allows is how you get exactly your own list.
    eq('name enough and the list is exactly yours',
      sp.pickSecondarySensors(box, boxStates, undefined, 2, ['sensor.d', 'sensor.c'])
        .map(e => e.entity_id), ['sensor.d', 'sensor.c']);
    // A dead named entity drops out and does not hold a slot open.
    eq('an unavailable named chip is skipped',
      sp.pickSecondarySensors(box, { ...boxStates, 'sensor.c': st('unavailable', 'W', 'power') },
        undefined, 4, ['sensor.c']).map(e => e.entity_id),
      ['sensor.a', 'sensor.b', 'sensor.d']);

    // A named entity is shown as it reads. The unit test guards the AUTOMATIC
    // selection from firmware strings; it must not filter something the user
    // typed an entity id for. Before this, naming a unitless sensor gave a chip
    // on the default tile and nothing at all on a sensor-card.
    const box2 = { device_id: 'b2', entities: [
      ent('sensor.health', 'sensor'), ent('sensor.count', 'sensor'),
      ent('sensor.watts', 'sensor'), ent('binary_sensor.up', 'binary_sensor'),
      ent('sensor.dead', 'sensor'),
    ]};
    const box2States = {
      'sensor.health': { state: 'OK', attributes: {} },          // no unit, not a number
      'sensor.count':  { state: '8', attributes: {} },           // a number, still no unit
      'sensor.watts':  st('4.1', 'W', 'power'),
      'binary_sensor.up': { state: 'on', attributes: {} },
      'sensor.dead':   { state: 'unavailable', attributes: {} },
    };
    ok('a named unitless string is readable', sp.isNamedReadable(ent('sensor.health', 'sensor'), box2States));
    ok('so is a named unitless number', sp.isNamedReadable(ent('sensor.count', 'sensor'), box2States));
    ok('and a named binary sensor', sp.isNamedReadable(ent('binary_sensor.up', 'binary_sensor'), box2States));
    ok('a dead one is still refused', !sp.isNamedReadable(ent('sensor.dead', 'sensor'), box2States));
    ok('and a domain that is not a reading',
      !sp.isNamedReadable({ entity_id: 'switch.x', domain: 'switch' }, { 'switch.x': { state: 'on' } }));
    // The automatic path keeps its guard - that is what stops "2026.0".
    ok('the automatic test still demands a unit',
      !sp.isMeasurement(ent('sensor.health', 'sensor'), box2States));

    eq('a named unitless sensor can lead the tile',
      sp.pickPrimarySensor(box2, box2States, ['sensor.health']).entity_id, 'sensor.health');
    eq('and can be a chip',
      sp.pickSecondarySensors(box2, box2States, 'sensor.watts', 4,
        ['sensor.health', 'sensor.count']).map(e => e.entity_id),
      ['sensor.health', 'sensor.count']);
    eq('a named dead entity is still skipped',
      sp.pickSecondarySensors(box2, box2States, undefined, 4, ['sensor.dead', 'sensor.count'])
        .map(e => e.entity_id)[0], 'sensor.count');

    // An explicit choice outranks the class preference - that is the point.
    const room = { device_id: 'r', entities: [ent('sensor.temp', 'sensor'), ent('sensor.co', 'sensor')] };
    const roomStates = {
      'sensor.temp': st('21.5', '°C', 'temperature'),
      'sensor.co': st('412', 'ppm', 'carbon_dioxide'),
    };
    eq('a named entity beats a priority class',
      sp.pickPrimarySensor(room, roomStates, ['sensor.co']).entity_id, 'sensor.co');
    eq('with no name given the class preference still decides',
      sp.pickPrimarySensor(room, roomStates).entity_id, 'sensor.temp');
    eq('a class-only list does not count as naming anything',
      sp.pickPrimarySensor(room, roomStates, ['carbon_dioxide']).entity_id, 'sensor.temp');

    // A named diagnostic is honoured: asking for it by id says you meant it.
    const dev = { device_id: 'd', entities: [ent('sensor.rssi', 'sensor', 'diagnostic'), ent('sensor.w', 'sensor')] };
    const devStates = { 'sensor.rssi': st('-71', 'dBm', 'signal_strength'), 'sensor.w': st('4.1', 'W', 'power') };
    eq('a named diagnostic leads when asked for by id',
      sp.pickPrimarySensor(dev, devStates, ['sensor.rssi']).entity_id, 'sensor.rssi');
    eq('but is still not chosen on its own',
      sp.pickPrimarySensor(dev, devStates).entity_id, 'sensor.w');
    // A dead named entity must not blank the tile.
    eq('an unavailable named entity falls through to the heuristic',
      sp.pickPrimarySensor(dev, { ...devStates, 'sensor.rssi': st('unavailable', 'dBm', 'signal_strength') },
        ['sensor.rssi']).entity_id, 'sensor.w');
  }

  console.log('\nformatReading - a value someone chose');
  {
    eq('two decimals at most', h.formatReading(49.480000000000004, '%'), '49.48 %');
    eq('trailing zeros trimmed', h.formatReading(2.10, 'W'), '2.1 W');
    eq('an integer stays whole', h.formatReading(24, '%'), '24 %');
    eq('big numbers lose the noise', h.formatReading(1123826285.4, 'B'), '1123826285 B');
    eq('no unit, no trailing space', h.formatReading(7, ''), '7');
    eq('nonsense is the placeholder', h.formatReading(NaN, '%'), '—');
  }

  console.log('\nroom filter - the unassigned bucket is a room too');
  {
    const ROOMS = ['Kitchen', 'Stofa', 'Bilskur'];
    const uni = rf.areaKeyUniverse(ROOMS, true);
    eq('the universe carries the No Room key', uni, ['Kitchen', 'Stofa', 'Bilskur', '']);
    eq('and omits it when nothing is unassigned',
      rf.areaKeyUniverse(ROOMS, false), ROOMS);

    ok('everything is on when there is no filter', rf.isAreaOn(undefined, ''));
    ok('an explicit list decides', rf.isAreaOn(['Kitchen'], 'Kitchen'));
    ok('and excludes what it omits', !rf.isAreaOn(['Kitchen'], ''));

    // THE BUG: switching one room off wrote a list built from the real areas
    // only, so '' could never be in it and every unassigned device vanished
    // from the card at the same time. The user reported it as "turning it off
    // hides the devices".
    const afterKitchenOff = rf.toggleAreaSelection(uni, undefined, 'Kitchen');
    ok('switching a room off leaves No Room on', afterKitchenOff.includes(''));
    eq('and keeps every other room', afterKitchenOff, ['Stofa', 'Bilskur', '']);

    // With the old universe (no ''), this is what used to be written - kept as
    // the shape that caused it.
    eq('the old universe is what dropped it',
      rf.toggleAreaSelection(ROOMS, undefined, 'Kitchen'), ['Stofa', 'Bilskur']);

    // No Room must be switchable in its own right. It never was: the toggle
    // read as on, and clicking it added '' to a set that lacked it, so the row
    // stayed on however many times you pressed it.
    const afterNoRoomOff = rf.toggleAreaSelection(uni, undefined, '');
    ok('No Room can actually be switched off', !afterNoRoomOff.includes(''));
    eq('leaving the real rooms alone', afterNoRoomOff, ROOMS);

    // Turning the last one back on returns to "no filter" rather than freezing
    // a list that would silently exclude a room added later.
    eq('switching everything back on clears the filter',
      rf.toggleAreaSelection(uni, ['Stofa', 'Bilskur', ''], 'Kitchen'), undefined);
    eq('and restoring No Room does the same',
      rf.toggleAreaSelection(uni, ROOMS, ''), undefined);

    // A stale key from a deleted room must not make an incomplete selection
    // look complete - counting by size alone would have said "all on" here.
    eq('a stale key does not fake a full selection',
      rf.toggleAreaSelection(uni, ['Kitchen', 'Stofa', 'Ghost'], ''),
      ['Kitchen', 'Stofa', 'Ghost', '']);

    // Show/hide a whole room at once. hidden_devices is card-wide, so the one
    // thing this must never do is disturb another room's hidden devices.
    const KITCHEN = ['d1', 'd2'];
    eq('hiding a room hides exactly its devices',
      rf.setDevicesHidden([], KITCHEN, true), ['d1', 'd2']);
    eq('and leaves another room alone',
      rf.setDevicesHidden(['other'], KITCHEN, true), ['other', 'd1', 'd2']);
    eq('showing a room clears only its own',
      rf.setDevicesHidden(['other', 'd1', 'd2'], KITCHEN, false), ['other']);
    eq('an empty result is undefined, not []',
      rf.setDevicesHidden(['d1'], KITCHEN, false), undefined);
    eq('hiding twice does not duplicate',
      rf.setDevicesHidden(['d1'], KITCHEN, true), ['d1', 'd2']);
    eq('showing an already-shown room is a no-op',
      rf.setDevicesHidden(['other'], KITCHEN, false), ['other']);
    eq('a room with nothing in it changes nothing',
      rf.setDevicesHidden(['other'], [], true), ['other']);
    // hidden_devices is persisted, so a repeated id would live in config
    // forever with nothing on screen explaining it.
    eq('a repeated device id is only stored once',
      rf.setDevicesHidden(['a'], ['a', 'a'], true), ['a']);
    eq('and an already-hidden device is not duplicated',
      rf.setDevicesHidden(['a', 'b'], ['a'], true), ['b', 'a']);

    // Round trip: off then on again is where you started.
    eq('off then on is a no-op',
      rf.toggleAreaSelection(uni, rf.toggleAreaSelection(uni, undefined, 'Stofa'), 'Stofa'),
      undefined);
  }

  console.log('\nshelly generation - integration first, then guesswork');
  {
    // Fixtures are real registry values from a live instance, not invented.
    const gen = h.detectShellyGen;
    eq('hw_version wins outright', gen('Shelly Plus 1PM', 'gen2', 'SNSW-001P16EU'), 2);
    eq('gen1 from the integration', gen('Shelly Plug S', 'gen1', 'SHPLG-S'), 1);
    eq('gen3 from the integration', gen('Shelly 1PM Gen3', 'gen3', 'S3SW-001P16EU'), 3);
    eq('the Wall Display is gen2', gen('Shelly Wall Display', 'gen2', 'SAWD-0A1XX10EU1'), 2);

    // The integration's answer beats a model name that disagrees: a device
    // renamed in HA must not change its hardware generation.
    eq('hw_version beats a misleading name', gen('Renamed by the user', 'gen3'), 3);

    // model_id prefixes, for a Shelly whose hw_version is missing.
    eq('SN prefix is gen2', gen('', undefined, 'SNSW-001P16EU'), 2);
    eq('S3 prefix is gen3', gen('', undefined, 'S3DM-0A101WWL'), 3);
    eq('SH prefix is gen1', gen('', undefined, 'SHDM-2'), 1);
    // Constructed, not observed: there is no Gen4 hardware on the instance these
    // fixtures came from. The S4 rule is extrapolated from Shelly's own scheme
    // (SH/SN/S3 by generation), so treat this one as a guard on the rule rather
    // than evidence about a real device.
    eq('S4 prefix is gen4 (synthetic fixture)', gen('', undefined, 'S4SW-001X16EU'), 4);

    // BLU, and the trap in it. Real BLU hardware carries no hw_version, so it
    // reaches the SB prefix or the name and reports 'ble'. The BLU *Gateway* is
    // a mains-powered Gen3 WiFi bridge whose name merely contains "BLU" —
    // testing the name first reported it as 'ble' and discarded a good gen3.
    eq('BLU H&T falls to the name', gen('BLU H&T', undefined, undefined), 'ble');
    eq('the BLU TRV is ble by its SB prefix', gen('Shelly BLU TRV', undefined, 'SBTR-001AEU'), 'ble');
    eq('the BLU Gateway is gen3, not ble',
      gen('Shelly BLU Gateway Gen3', 'gen3', 'S3GW-1DBT001'), 3);
    eq('and still gen3 on model_id alone',
      gen('Shelly BLU Gateway Gen3', undefined, 'S3GW-1DBT001'), 3);
    // Both Shelly gateways are mains WiFi units whose names say Bluetooth. The
    // Bluetooth Gateway is SN — Gen2 hardware — despite being the first of its
    // product line. On name alone a gateway must never resolve to 'ble': with
    // nothing else to go on, 'gen3' in the name still wins, and a name carrying
    // no generation at all is honestly unknown rather than wrongly Bluetooth.
    eq('the Bluetooth Gateway is gen2 by its SN prefix',
      gen('Shelly Bluetooth Gateway', undefined, 'SNGW-BT01'), 2);
    eq('a gateway is never ble on the name alone',
      gen('Shelly Bluetooth Gateway'), 'other');
    eq('BLU Gateway falls back to the gen in its name',
      gen('Shelly BLU Gateway Gen3'), 3);
    // SB and SH are a transposition apart and mean opposite things. Both codes
    // below are real, read off the devices in the Shelly app: SBHT-003C is the
    // BLU H&T, SHBTN-2 the Shelly Button 2 (Gen1, firmware v1.14). Pinned as a
    // pair so neither rule can be loosened without this failing.
    eq('SBHT is a BLU sensor', gen('Shelly BLU HT', undefined, 'SBHT-003C'), 'ble');
    eq('SHBTN is gen1, not ble', gen('Shelly Button 2', undefined, 'SHBTN-2'), 1);

    // Name heuristics still stand when nothing better is available.
    eq('plus in the name is gen2', gen('Shelly Plus I4'), 2);
    eq('gen3 in the name', gen('Shelly Dimmer Gen3'), 3);

    // The point of the change: an unrecognised device says so rather than
    // asserting Gen 1 - which was both wrong and, through the click-replay
    // path, the wrong button numbering.
    eq('an unknown device is not silently gen1', gen('Shelly Something 2029'), 'other');
    eq('nothing at all is other', gen(''), 'other');
    // A non-Shelly hw_version string must not be mistaken for a generation.
    eq('arbitrary hw_version is ignored', gen('Some Router', 'RAX50'), 'other');
    eq('esp32 is not a generation', gen('Node', 'esp32'), 'other');
  }

  console.log('\ngeneration label - one home for the rule');
  {
    // How a generation is written on screen. It lived inline in block-tile.ts,
    // and the firmware spread wanting it too would otherwise have made a second
    // copy to keep in step.
    eq('a numbered generation', [1, 2, 3, 4].map(h.genLabel), ['G1', 'G2', 'G3', 'G4']);
    eq('BLU is not a number', h.genLabel('ble'), 'BLE');
    // 'other' means "no idea" - a badge saying so is worse than no badge.
    eq('unknown renders as nothing', h.genLabel('other'), '');
  }

  console.log('\nfilter pills - "All" has to mean all');
  {
    // The editor's view filter had hand-written lists: twelve profiles of
    // seventeen, ten domains of twenty-one. Ticking All therefore selected a
    // subset and silently dropped every device of a missing kind - 34 on a real
    // fleet - which is what made the pills read as an exclude rather than an
    // include. Both lists now derive from the source of truth.
    ok('every profile with a label is offered',
      h.ALL_PROFILES.length === Object.keys(h.PROFILE_LABELS).length);
    // The three the editor's own list left out. Most of a mixed fleet's media
    // players are 'media', which is why the profiles gate dropped 34 devices
    // on a real instance with every pill ticked.
    for (const p of ['generic', 'lock', 'media']) {
      ok(`the ${p} profile is offered`, h.ALL_PROFILES.includes(p));
    }
    ok('and the familiar ones still are', h.ALL_PROFILES.includes('relay'));

    ok('every discovered domain is offered',
      h.ALL_DEVICE_DOMAINS.length === h.DEVICE_DOMAINS.size);
    for (const d of ['media_player', 'lock', 'fan', 'vacuum', 'update', 'camera', 'event']) {
      ok(`the ${d} domain is offered`, h.ALL_DEVICE_DOMAINS.includes(d));
    }
    // device_tracker is deliberately not discovered, so it must not appear.
    ok('a domain discovery skips is not offered', !h.ALL_DEVICE_DOMAINS.includes('device_tracker'));

    // The consequence that matters: selecting every pill is the same as
    // selecting none. That is what "All" promises and what it did not deliver.
    const dev = (id, profile, domain) => ({
      device_id: id, entities: [{ domain, entity_id: `${domain}.${id}` }],
    });
    const fleet = [dev('a', 'relay', 'switch'), dev('b', 'media', 'media_player'),
                   dev('c', 'lock', 'lock'), dev('d', 'generic', 'update')];
    const profileOf = (d) => ({ a: 'relay', b: 'media', c: 'lock', d: 'generic' })[d.device_id];
    eq('every profile pill on matches everything',
      vf.applyViewFilter(fleet, { profiles: h.ALL_PROFILES }, profileOf).length, fleet.length);
    eq('every domain pill on matches everything',
      vf.applyViewFilter(fleet, { domains: h.ALL_DEVICE_DOMAINS }, profileOf).length, fleet.length);
    eq('and no filter at all agrees with them',
      vf.applyViewFilter(fleet, undefined, profileOf).length, fleet.length);
  }

  console.log('\nview include list - migrated away');
  {
    // The view include list is gone from the editor, so it must not survive in a
    // saved config: a view filtered by a setting nobody can see or clear is the
    // failure this card keeps making. Davíð's real config had every room listed
    // plus two devices that have none, and matched nothing.
    {
      const cfg = { views: [
        { id: 'a', filter: { areas: ['Kitchen'], devices: ['d1', 'd2'], domains: ['light'] } },
        { id: 'b', filter: { areas: ['Garage'] } },
        { id: 'c' },
      ] };
      const out = h.migrateConfig(cfg);
      eq('the include list is dropped', out.views[0].filter.devices, undefined);
      eq('and the rest of that filter survives',
        [out.views[0].filter.areas, out.views[0].filter.domains], [['Kitchen'], ['light']]);
      eq('a view without one is untouched', out.views[1].filter.areas, ['Garage']);
      eq('and a view with no filter at all is fine', out.views[2].filter, undefined);
      ok('the original config is not mutated', Array.isArray(cfg.views[0].filter.devices));
      // The identity contract: unchanged configs must return the same reference
      // or the card's memoisation is busted on every load.
      const clean = { views: [{ id: 'a', filter: { areas: ['Kitchen'] } }] };
      ok('an already-clean config returns the same object', h.migrateConfig(clean) === clean);
    }
  }

  console.log('\nview filter - six AND-ed gates, one implementation');
  {
    const dev = (id, integration, area, domains) => ({
      device_id: id, integration, area,
      entities: (domains ?? ['sensor']).map((d, i) => ({ domain: d, entity_id: `${d}.${id}_${i}` })),
    });
    const fleet = [
      dev('kitchen_light', 'shelly', 'Kitchen', ['light']),
      dev('garage_relay', 'shelly', 'Garage', ['switch']),
      dev('hue_lamp', 'hue', 'Kitchen', ['light']),
      dev('pc', 'mqtt', undefined, ['sensor']),      // no room
      dev('nas', 'mqtt', undefined, ['sensor']),     // no room
    ];
    const profileOf = (d) => (d.integration === 'shelly' ? 'relay' : 'sensor');
    const run = (f, trace) => vf.applyViewFilter(fleet, f, profileOf, trace).map(d => d.device_id);

    eq('no filter is everything', run(undefined).length, 5);
    eq('an empty filter is everything', run({}).length, 5);

    // The new gate.
    eq('by integration', run({ integrations: ['shelly'] }), ['kitchen_light', 'garage_relay']);
    eq('and it is case-insensitive', run({ integrations: ['SHELLY'] }).length, 2);
    eq('several integrations', run({ integrations: ['hue', 'mqtt'] }), ['hue_lamp', 'pc', 'nas']);

    // THE BUG: a list of every room still excludes devices that have none.
    eq('every room named still drops the roomless',
      run({ areas: ['Kitchen', 'Garage'] }), ['kitchen_light', 'garage_relay', 'hue_lamp']);
    eq('until the unassigned bucket is named too',
      run({ areas: ['Kitchen', 'Garage', vf.NO_AREA] }).length, 5);
    eq('the bucket alone selects exactly the roomless',
      run({ areas: [vf.NO_AREA] }), ['pc', 'nas']);

    // And the compounding half: devices ANDs, it does not add.
    eq('naming a device outside the area gate matches nothing',
      run({ areas: ['Kitchen'], devices: ['pc'] }), []);
    eq('naming one inside it narrows to that one',
      run({ areas: ['Kitchen'], devices: ['hue_lamp'] }), ['hue_lamp']);

    // What the empty-view message is built from.
    const trace = [];
    run({ areas: ['Kitchen'], devices: ['pc'] }, trace);
    eq('every gate that ran is recorded', trace.map(g => g.gate), ['areas', 'devices']);
    eq('and the one that emptied it is findable', vf.emptiedBy(trace).gate, 'devices');
    eq('a gate that removed nothing is not blamed',
      vf.emptiedBy([{ gate: 'areas', before: 5, after: 5 }]), undefined);
    // A gate that starts empty did not empty anything - something before it did.
    eq('an already-empty pool does not steal the blame',
      vf.emptiedBy([{ gate: 'areas', before: 5, after: 0 }, { gate: 'devices', before: 0, after: 0 }]).gate,
      'areas');

    ok('the No Room trap is detectable',
      vf.missesNoRoom({ areas: ['Kitchen'] }, 2));
    ok('not when the bucket is named', !vf.missesNoRoom({ areas: ['Kitchen', ''] }, 2));
    ok('not when nothing is unassigned', !vf.missesNoRoom({ areas: ['Kitchen'] }, 0));
    ok('and not when no areas are filtered at all', !vf.missesNoRoom({ devices: ['pc'] }, 2));

    // A half-typed regex in the editor must not blank the card being edited.
    eq('an invalid pattern filters nothing', run({ entity_id_pattern: '([' }).length, 5);
    eq('a valid one matches on any entity', run({ entity_id_pattern: '^light\\.' }),
      ['kitchen_light', 'hue_lamp']);
    eq('exclude runs after the include gates',
      run({ integrations: ['shelly'], exclude_devices: ['garage_relay'] }), ['kitchen_light']);
  }

  console.log('\nview filter - hand-written lists that are not lists of strings');
  {
    // YAML reads `areas: [101]` as a number and `areas: Stofa` as one string.
    // Each gate reads a list as a list, a single value as a list of one, a
    // number or a boolean as its text, and drops anything else (null, objects).
    const dev = (id, integration, area, domain = 'switch') => ({
      device_id: id, integration, area, entities: [{ domain, entity_id: `${domain}.${id}` }] });
    const fleet = [dev('eldhus', 'shelly', 'Eldhús'), dev('stofa', 'shelly', 'Stofa', 'light'),
      dev('herbergi', 'hue', '101', 'light'), dev('bilskur', 'mqtt', undefined, 'sensor')];
    const profileOf = (d) => (d.integration === 'shelly' ? 'relay' : 'light');
    const safe = (fn) => { try { return fn(); } catch (e) { return 'threw: ' + e.message; } };
    const view = (f) => safe(() => vf.applyViewFilter(fleet, f, profileOf).map(d => d.device_id));
    const card = (c) => safe(() => vf.applyCardFilter(fleet, c).map(d => d.device_id));
    eq('a view: a room written as a number, a room as one string, null members, an integration as one string', [
      view({ areas: [101] }), view({ areas: 'Stofa' }), view({ areas: [null, 'Eldhús', { x: 1 }] }), view({ areas: [null] }),
      view({ integrations: 'HUE' }), view({ integrations: [null, 'mqtt'] }),
    ], [['herbergi'], ['stofa'], ['eldhus'], ['eldhus', 'stofa', 'herbergi', 'bilskur'], ['herbergi'], ['bilskur']]);
    eq('…profiles, domains and exclude_devices as one string or with junk members', [
      view({ profiles: 'light' }), view({ domains: ['light', null] }), view({ domains: 'sensor' }),
      view({ exclude_devices: 'stofa' }), view({ exclude_devices: [7, null, 'eldhus'] }),
    ], [['herbergi', 'bilskur'], ['stofa', 'herbergi'], ['bilskur'], ['eldhus', 'herbergi', 'bilskur'], ['stofa', 'herbergi', 'bilskur']]);
    eq('card-wide: a number room, one string, null (as absent), devices and hidden_devices as one string', [
      card({ areas: [101, 'stofa'] }), card({ areas: 'Eldhús' }), card({ areas: null }),
      card({ devices: 'stofa' }), card({ hidden_devices: 'stofa' }),
    ], [['stofa', 'herbergi'], ['eldhus'], ['eldhus', 'stofa', 'herbergi', 'bilskur'], ['stofa'], ['eldhus', 'herbergi', 'bilskur']]);
    eq('…the No Room hint reads the same list', [
      safe(() => vf.missesNoRoom({ areas: 'Stofa' }, 1)), safe(() => vf.missesNoRoom({ areas: [101] }, 1)), safe(() => vf.missesNoRoom({ areas: [null] }, 1)),
    ], [true, true, false]);
    eq('the editor\'s room switches read the same list', [
      safe(() => rf.isAreaOn(101, '101')), safe(() => rf.isAreaOn('Stofa', 'Sto')), safe(() => rf.toggleAreaSelection(['Stofa', '101'], 101, 'Stofa')),
    ], [true, false, undefined]);
  }

  console.log('\nlocalize - catalogues and lookup');
  {
    const keys = loc.knownKeys();
    ok('English defines the key set', keys.length > 100);

    // The gate that stops a locale rotting: adding a string to English without
    // translating it, or leaving a key behind after English drops it, fails
    // here rather than rendering blank on someone's dashboard.
    for (const [code, cat] of Object.entries(loc.LOCALES)) {
      if (code === 'en') continue;
      eq(code + ' translates every English key', keys.filter(k => !(k in cat)), []);
      eq(code + ' carries no key English lacks',
        Object.keys(cat).filter(k => !keys.includes(k)), []);
      // A placeholder dropped in translation silently loses the value it
      // carried, and nothing else would catch it. Reported as one line naming
      // the offending keys: one assertion per key drowned the whole run.
      const ph = (v) => (v.match(/\{\w+\}/g) ?? []).sort().join(',');
      eq(code + ' keeps every placeholder',
        keys.filter(k => ph(cat[k] ?? '') !== ph(loc.LOCALES.en[k])), []);
    }

    eq('an exact language matches', loc.resolveLanguage('is'), 'is');
    eq('a region falls back to its base language', loc.resolveLanguage('is-IS'), 'is');
    eq('case is ignored', loc.resolveLanguage('IS'), 'is');
    eq('an unknown language falls back to English', loc.resolveLanguage('sv-SE'), 'en');
    eq('no language at all is English', loc.resolveLanguage(undefined), 'en');

    ok('a translated key really differs from English',
      loc.translate('is', 'action.cancel') !== loc.translate('en', 'action.cancel'));
    eq('an unknown key returns the key itself',
      loc.translate('is', 'nope.missing'), 'nope.missing');
    eq('placeholders are substituted',
      loc.translate('en', 'confirm.title', { name: 'Lamp' }), 'Turn off Lamp?');
    eq('a placeholder with no var is left as written',
      loc.translate('en', 'confirm.title', {}), 'Turn off {name}?');

    // 'No Area' is the area_styles config key for the unassigned bucket as well
    // as a label. The English value is what the card looks that block up by, so
    // it is not free to drift.
    eq('the No Area label still matches its config key',
      loc.translate('en', 'header.no_area'), 'No Area');

    // The ambient wrapper the render path uses: this checks the plumbing, that
    // t() routes through the language setLanguage was given.
    loc.setLanguage('is-IS');
    eq('t() answers in the set language', loc.t('state.open'), loc.LOCALES.is['state.open']);
    eq('and resolves the region to its base', loc.getLanguage(), 'is');
    loc.setLanguage('en');
    eq('t() switches back', loc.t('state.open'), 'Open');

    // tOr backs the open-ended tables (device profiles, graph device_classes),
    // where HA can hand us a class the catalogue has no key for.
    eq('tOr prefers the catalogue', loc.tOr('graph.power', 'Watts'), 'Power');
    eq('tOr falls back on an unknown key', loc.tOr('graph.nonsense', 'Nonsense'), 'Nonsense');
  }

  // ── glance layout ──────────────────────────────────────────────────────────
  // The glance view shows two things and both must agree with the full view:
  // the Needs attention count (same items, same muting) and lights per room
  // (same "what counts as a light").
  {
    const gl = req(join(process.cwd(), OUT, 'glance.js'));
    console.log('\nglance layout — one count, and lights per room');
    const dev = (id, area, integration, entities, extra = {}) => ({
      device_id: id, name: id, area, integration, isShelly: integration === 'shelly', entities, ...extra });
    const e = (entity_id, attributes = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: '', attributes });
    const devs = [
      dev('lamp1', 'Stofa', 'shelly', [e('light.stofa_1')]),
      dev('lamp2', 'Stofa', 'shelly', [e('light.stofa_2')]),
      dev('relay', 'Eldhús', 'shelly', [e('switch.eldhus_ljos')], { labels: ['ljos'] }),
      dev('plug', 'Eldhús', 'shelly', [e('switch.eldhus_ketill')]),
      dev('door', 'Forstofa', 'bthome', [e('sensor.door_battery', { device_class: 'battery' })]),
      dev('loose', undefined, 'hue', [e('light.loose')]),
      dev('dead', 'Bílskúr', 'hue', [e('light.bilskur')]),
    ];
    const states = {
      'light.stofa_1': { state: 'on' }, 'light.stofa_2': { state: 'off' },
      'switch.eldhus_ljos': { state: 'on' }, 'switch.eldhus_ketill': { state: 'on' },
      'sensor.door_battery': { state: '8', attributes: { device_class: 'battery' } },
      'light.loose': { state: 'off' },
      'light.bilskur': { state: 'unavailable' },
    };
    const g = gl.glanceSummary(devs, states, { lights: { labels: ['ljos'] } });
    const full = att.countItems(att.splitMuted(att.groupAttention(att.attentionItems(devs, states)), undefined).shown);
    eq('the count is the Needs attention count', g.count, full);
    eq('which here is a flat battery and an offline lamp', [g.count, g.kinds], [2, { offline: 1, alert: 0, battery: 1, update: 0 }]);
    eq('kinds sum to the count', Object.values(g.kinds).reduce((a, b) => a + b, 0), g.count);
    eq('rooms with lights, in name order, No Room last — a labelled relay counts, a plug does not, a dead light is no light',
      g.rooms, [{ area: 'Eldhús', on: 1, total: 1 }, { area: 'Stofa', on: 1, total: 2 }, { area: '', on: 0, total: 1 }]);
    eq('the totals are the rooms added up', [g.lightsOn, g.lightsTotal], [2, 4]);

    const flipped = gl.glanceSummary(devs, { ...states, 'light.stofa_1': { state: 'off' }, 'light.loose': { state: 'on' } }, { lights: { labels: ['ljos'] } });
    eq('the room order does not move when lights change', flipped.rooms.map(r => r.area), g.rooms.map(r => r.area));

    const muted = gl.glanceSummary(devs, states, { muted: ['HUE'] });
    eq('a muted integration leaves the count', [muted.count, muted.kinds.offline], [1, 0]);

    const named = gl.glanceSummary(devs, states, { lights: { entities: ['switch.eldhus_ketill', 'switch.nowhere'] } });
    eq('a named light entity counts once, in its own room only',
      named.rooms.find(r => r.area === 'Eldhús'), { area: 'Eldhús', on: 1, total: 1 });
    eq('and is not added to every other room', named.rooms.find(r => r.area === 'Stofa'), { area: 'Stofa', on: 1, total: 2 });

    const calm = gl.glanceSummary([devs[0]], states);
    eq('nothing wrong is zero, not absent', [calm.count, calm.rooms.length], [0, 1]);
    eq('no devices is an empty summary', gl.glanceSummary([], {}), {
      count: 0, kinds: { offline: 0, alert: 0, battery: 0, update: 0 }, rooms: [], lightsOn: 0, lightsTotal: 0 });
  }

  // ── house info ─────────────────────────────────────────────────────────────
  // A free tile's `info` parts: facts about the house the card already works
  // out, composed from the same functions, so they agree with the rest.
  {
    const hi = req(join(process.cwd(), OUT, 'house-info.js'));
    const gl = req(join(process.cwd(), OUT, 'glance.js'));
    console.log('\nhouse info — counts, lists and rooms from the card\'s own functions');
    const dev = (id, name, area, integration, entities, extra = {}) => ({
      device_id: id, name, area, integration, isShelly: integration === 'shelly', entities, ...extra });
    const e = (entity_id, extra = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: '', attributes: {}, ...extra });
    const devs = [
      dev('l1', 'Stofa loftljós', 'Stofa', 'shelly', [e('light.stofa_loft'), e('sensor.stofa_loft_power')]),
      dev('l2', 'Stofa lampi', 'Stofa', 'shelly', [e('light.stofa_lampi')]),
      dev('rel', 'Eldhús ljós', 'Eldhús', 'shelly', [e('switch.eldhus_ljos')], { labels: ['ljos'] }),
      dev('plug', 'Eldhús ketill', 'Eldhús', 'shelly', [e('switch.eldhus_ketill'), e('sensor.eldhus_ketill_power')]),
      dev('gard', 'Stofa gardínur', 'Stofa', 'shelly', [e('cover.stofa_vestur'), e('cover.stofa_austur'), e('cover.stofa_daud')]),
      dev('dyr', 'Forstofa hurð', 'Forstofa', 'bthome', [e('binary_sensor.forstofa_hurd'), e('binary_sensor.forstofa_hreyfing'),
        e('sensor.forstofa_hurd_battery')]),
      dev('las', 'Forstofa lás', 'Forstofa', 'zwave', [e('lock.forstofa_las')]),
      dev('vatn', 'Baðherbergi lekaskynjari', 'Baðherbergi', 'shelly', [e('binary_sensor.bad_leki'), e('sensor.bad_leki_battery')]),
      dev('dead', 'Bílskúr relay', 'Bílskúr', 'hue', [e('switch.bilskur_relay'), e('light.bilskur')]),
      dev('upd', 'Úti relay', undefined, 'shelly', [e('switch.uti_relay'), e('update.uti_relay_firmware'), e('update.uti_relay_beta_firmware')]),
      // A borrowed light is the lender's: never counted twice.
      dev('lend', 'Herbergi hitamælir', 'Herbergi', 'shelly', [e('sensor.herbergi_hiti'), e('light.stofa_lampi', { borrowed_from: 'Stofa lampi' }),
        e('switch.eldhus_ketill', { borrowed_from: 'Eldhús ketill' })]),
    ];
    const states = {
      'light.stofa_loft': { state: 'on', attributes: { friendly_name: 'Loftljós' } },
      'sensor.stofa_loft_power': { state: '12.5', attributes: { device_class: 'power' } },
      'light.stofa_lampi': { state: 'on', attributes: { friendly_name: 'Lampi' } },
      'switch.eldhus_ljos': { state: 'on', attributes: { friendly_name: 'Eldhúsljós' } },
      'switch.eldhus_ketill': { state: 'on', attributes: { friendly_name: 'Ketill' } },
      'sensor.eldhus_ketill_power': { state: '1800', attributes: { device_class: 'power' } },
      'cover.stofa_vestur': { state: 'open', attributes: { friendly_name: 'Vestur' } },
      'cover.stofa_austur': { state: 'closed', attributes: { friendly_name: 'Austur' } },
      'cover.stofa_daud': { state: 'unavailable', attributes: {} },
      'binary_sensor.forstofa_hurd': { state: 'on', attributes: { device_class: 'door', friendly_name: 'Útidyr' } },
      'binary_sensor.forstofa_hreyfing': { state: 'on', attributes: { device_class: 'motion' } },
      'sensor.forstofa_hurd_battery': { state: '12', attributes: { device_class: 'battery' } },
      'lock.forstofa_las': { state: 'unlocked', attributes: { friendly_name: 'Útidyralás' } },
      'binary_sensor.bad_leki': { state: 'on', attributes: { device_class: 'moisture' } },
      'sensor.bad_leki_battery': { state: '64', attributes: { device_class: 'battery' } },
      'switch.bilskur_relay': { state: 'unavailable' }, 'light.bilskur': { state: 'unknown' },
      'switch.uti_relay': { state: 'off' },
      'update.uti_relay_firmware': { state: 'on', attributes: { installed_version: '1.4.4', latest_version: '1.5.0' } },
      'update.uti_relay_beta_firmware': { state: 'on', attributes: { installed_version: '1.4.4', latest_version: '1.6.0-beta1' } },
      'sensor.herbergi_hiti': { state: '21' },
      'person.anna': { state: 'home', attributes: { friendly_name: 'Anna' } },
      'person.bjarni': { state: 'not_home', attributes: { friendly_name: 'Bjarni' } },
      'person.gunna': { state: 'home', attributes: { friendly_name: 'Gunna' } },
    };
    const lights = { labels: ['ljos'] };
    const input = { devices: devs, states, lights, attention: { batteryBelow: 20 }, noneWord: 'Ekkert', haVersion: '2026.12.3' };
    const n = (key, opts) => hi.houseInfo(key, input, opts);
    const counts = (keys, opts) => keys.map(k => n(k, opts).text);
    eq('each count: lights, switches (a labelled relay is a light, not a switch), covers, openings, locks, alerts, offline, attention, low battery, updates, devices, people', counts([
      'lights_on', 'switches_on', 'covers_open', 'openings_open', 'locks_unlocked', 'alerts', 'offline', 'attention', 'low_battery', 'updates', 'devices', 'people_home',
    ]), ['3', '1', '1', '1', '1', '1', '1', '4', '1', '1', '11', '2']);
    eq('a count is its number as text and value, available', n('lights_on'), { text: '3', value: 3, available: true });
    eq('power_now adds each device\'s own power (a borrowed reading not again), written as formatPower', n('power_now'),
      { text: '1.81 kW', value: 1812.5, unit: 'W', available: true });
    eq('lowest_battery names the device and its percentage', n('lowest_battery'), { text: 'Forstofa hurð 12 %', value: 12, unit: '%', available: true });
    eq('ha_version is text only; without one it reads —', [n('ha_version'), hi.houseInfo('ha_version', { ...input, haVersion: undefined })],
      [{ text: '2026.12.3', available: true }, { text: '—', available: false }]);
    eq('lights_on is lightCounts on the same devices and options', n('lights_on').value, att.lightCounts(devs, states, lights).on);
    const g = gl.glanceSummary(devs, states, { attention: { batteryBelow: 20 }, lights });
    eq('attention is the glance summary\'s count (the Needs attention header count) on the same fixture', n('attention').value, g.count);
    eq('…and muting leaves it the same way', hi.houseInfo('attention', { ...input, muted: ['HUE'] }).value,
      gl.glanceSummary(devs, states, { attention: { batteryBelow: 20 }, muted: ['HUE'] }).count);
    eq('updates counts a beta only with include_beta_updates; on a beta-only device none without it', [
      hi.houseInfo('updates', { ...input, attention: { includeBeta: true } }).value,
      hi.houseInfo('updates', { ...input, states: { ...states, 'update.uti_relay_firmware': { state: 'off' } } }).value,
    ], [1, 0]);

    // A card that hides offline devices (show_offline: false): `devices` is what it
    // shows, `all` the fleet with the hidden ones. Only `offline` reads `all`.
    const hid = { ...input, devices: devs.filter(d => d.device_id !== 'dead'), all: devs };
    eq('hidden offline devices: offline still counts and names them, in their room too; attention and devices are of what the card shows',
      [hi.houseInfo('offline', hid).value, hi.houseInfo('offline', hid, { show: 'list' }).text, hi.houseInfo('offline', hid, { area: 'bílskúr' }).value,
        hi.houseInfo('offline', hid, { area: 'Stofa' }).value, hi.houseInfo('attention', hid).value, hi.houseInfo('devices', hid).value],
      [1, 'Bílskúr relay', 1, 0, 3, 10]);
    eq('…and attention is then the glance summary\'s count over the shown devices',
      hi.houseInfo('attention', hid).value, gl.glanceSummary(hid.devices, states, { attention: hid.attention }).count);
    console.log('\nhouse info — lists, rooms and none');
    eq('a list is the names joined, the count still the value', n('lights_on', { show: 'list' }),
      { text: 'Loftljós, Lampi, Eldhúsljós', value: 3, available: true });
    eq('…cut at max with +N for the rest; max 3 when absent', [
      n('lights_on', { show: 'list', max: 1 }).text, n('lights_on', { show: 'list', max: 2 }).text, n('devices', { show: 'count' }).text,
      n('attention', { show: 'list' }).text,
    ], ['Loftljós +2', 'Loftljós, Lampi +1', '11', 'Bílskúr relay, Baðherbergi lekaskynjari, Úti relay +1']);
    eq('…an empty list is the none word, its value 0', n('locks_unlocked', { show: 'list', area: 'Stofa' }), { text: 'Ekkert', value: 0, available: true });
    eq('…and "None" when no word is given', hi.houseInfo('alerts', { devices: [], states: {} }, { show: 'list' }).text, 'None');
    eq('people_home lists friendly names', n('people_home', { show: 'list' }).text, 'Anna, Gunna');
    eq('area narrows to one room, any case: lights, covers, devices, power in Stofa; locks in forstofa', [
      n('lights_on', { area: 'Stofa' }).text, n('lights_on', { area: 'stofa', show: 'list' }).text, n('covers_open', { area: 'Stofa' }).text,
      n('devices', { area: 'STOFA' }).text, n('power_now', { area: 'Stofa' }).text, n('locks_unlocked', { area: 'forstofa' }).text,
      n('lights_on', { area: 'Eldhús' }).text, n('lights_on', { area: 'Hvergi' }).text,
    ], ['2', 'Loftljós, Lampi', '1', '3', '12.5 W', '1', '1', '0']);
    eq('…the unassigned bucket is area \'\': the device with no room', [n('devices', { area: '' }).text, n('updates', { area: '' }).text, n('offline', { area: '' }).text],
      ['1', '1', '0']);
    const named = { ...input, lights: { entities: ['switch.eldhus_ketill', 'switch.lampi_hvergi'] } };
    const loose = { ...states, 'switch.lampi_hvergi': { state: 'on', attributes: { friendly_name: 'Laus lampi' } } };
    eq('a named light on no device counts for the whole house and in No room only, as the glance view counts it', [
      hi.houseInfo('lights_on', { ...named, states: loose }).value, hi.houseInfo('lights_on', { ...named, states: loose }, { area: '' }).value,
      hi.houseInfo('lights_on', { ...named, states: loose }, { area: 'Eldhús' }).value, hi.houseInfo('switches_on', { ...named, states: loose }).value,
    ], [4, 1, 1, 1]);
    eq('dead states never count: a dead light, switch, cover; a power reading of an unknown state is no power', [
      hi.houseInfo('lights_on', input, { area: 'Bílskúr' }).value, hi.houseInfo('switches_on', input, { area: 'Bílskúr' }).value,
      hi.houseInfo('covers_open', { ...input, states: { ...states, 'cover.stofa_vestur': { state: 'unknown' } } }).value,
      hi.houseInfo('power_now', { ...input, states: { ...states, 'sensor.stofa_loft_power': { state: 'unknown', attributes: { device_class: 'power' } } } }, { area: 'Stofa' }).text,
    ], [0, 0, 0, '—']);
    eq('no battery and no power read —', [hi.houseInfo('lowest_battery', { devices: [devs[0]], states }).text,
      hi.houseInfo('power_now', { devices: [devs[1]], states }).available], ['—', false]);

    console.log('\nhouse info — the clock, the date, and one pass per states');
    const at = Date.UTC(2026, 11, 27, 14, 5);
    const clock = hi.houseInfo('clock', { devices: [], states: {}, now: at, locale: 'en-GB', hour12: false });
    const want = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at));
    eq('clock: hours and minutes in the language, no number', clock, { text: want, available: true });
    eq('…12-hour when the user asks', hi.houseInfo('clock', { devices: [], states: {}, now: at, locale: 'en', hour12: true }).text,
      new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(at)));
    // hass.locale.time_format: '12' / '24' as said, 'language' the language's
    // own (undefined), 'system' what this browser formats an hour with — as
    // Home Assistant's own frontend reads it.
    eq('hour12For: 12, 24, language, system, absent', [
      typeof hi.hour12For === 'function' && hi.hour12For('12'), typeof hi.hour12For === 'function' && hi.hour12For('24'),
      typeof hi.hour12For === 'function' ? hi.hour12For('language') : 'missing',
      typeof hi.hour12For === 'function' ? hi.hour12For('system') : 'missing',
      typeof hi.hour12For === 'function' ? hi.hour12For(undefined) : 'missing',
    ], [true, false, undefined, new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12, undefined]);
    eq('date: weekday, day and month in the language', hi.houseInfo('date', { devices: [], states: {}, now: at, locale: 'is' }).text,
      new Intl.DateTimeFormat('is', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(at)));
    eq('…a language Intl refuses falls back rather than throwing', hi.houseInfo('date', { devices: [], states: {}, now: at, locale: 'x-not a tag' }).available, true);
    let reads = 0;
    const counted = new Proxy(states, { get: (t, k) => { reads++; return t[k]; } });
    const once = { ...input, states: counted };
    hi.houseInfo('offline', once); const first = reads;
    for (let i = 0; i < 9; i++) hi.houseInfo('offline', once, i % 2 ? { show: 'list' } : {});
    eq('ten parts on one states object work the fleet out once', [first > 0, reads], [true, first]);
    hi.houseInfo('offline', { ...once, states: new Proxy({ ...states }, { get: (t, k) => { reads++; return t[k]; } }) });
    ok('…a new states object works it out again', reads > first);
  }

  // ── entity labels under their device ───────────────────────────────────────
  // HA composes "<device> <entity>". On the device's own tile the first half is
  // noise, so it is stripped — by whole word, compared without case or accents.
  {
    console.log('\nentity labels — the device name is not said twice');
    const strip = h.stripDevicePrefix;
    eq('the device half goes', strip('Oven relay Power', 'Oven relay'), 'Power');
    eq('case does not matter', strip('OVEN RELAY Power', 'oven relay'), 'Power');
    eq('a prefix of a WORD is not a prefix', strip('Backpack light', 'Back'), 'Backpack light');
    eq('nor a prefix of the last word', strip('Kitchen lights Power', 'Kitchen light'), 'Kitchen lights Power');
    eq('an Icelandic name matches itself', strip('Bílskúr ljós yfir eyju Afl', 'Bílskúr ljós yfir eyju'), 'Afl');
    eq('with or without its accents', strip('Bilskur ljos yfir eyju Afl', 'Bílskúr ljós yfir eyju'), 'Afl');
    eq('þ, ð and æ fold the way entity ids do', strip('Thvottahus Baedi Afl', 'Þvottahús Bæði'), 'Afl');
    eq('the entity named as its device reads once, not twice',
      strip('Bílskúr ljós yfir eyju Bílskúr Ljós yfir eyju', 'Bílskúr ljós yfir eyju'), 'Bílskúr Ljós yfir eyju');
    eq('whatever joined the halves goes too', strip('Oven relay - Power', 'Oven relay'), 'Power');
    eq('a bracketed remainder keeps its bracket', strip('Oven relay (channel 2)', 'Oven relay'), '(channel 2)');
    eq('nothing left is reported as nothing', strip('Oven relay', 'Oven relay'), '');
    eq('an unrelated name is untouched', strip('Hall sensor Temperature', 'Oven relay'), 'Hall sensor Temperature');
    eq('no device name, no change', strip('Hall sensor', undefined), 'Hall sensor');
    eq('a longer device name than the label is no match', strip('Oven', 'Oven relay'), 'Oven');

    const label = h.entityLabel;
    eq('entityLabel strips', label('Oven relay Power', 'Oven relay', 'sensor.x'), 'Power');
    eq('entityLabel never returns empty — the name stays', label('Oven relay', 'Oven relay', 'switch.x'), 'Oven relay');
    eq('entityLabel falls back when there is no friendly name', label(undefined, 'Oven relay', 'switch.x'), 'switch.x');
    eq('and when it is blank', label('  ', 'Oven relay', 'switch.x'), 'switch.x');
  }

  // ── detection report ───────────────────────────────────────────────────────
  // Two promises, both checked over every real fixture row rather than a few
  // invented ones: nothing personal gets out, and nothing detection reads is
  // lost — a report row pasted into the fixtures detects exactly like the
  // device it was made from.
  {
    const dr = req(join(process.cwd(), OUT, 'detection-report.js'));
    const { devices: rows } = JSON.parse(readFileSync(join('scripts', 'fixtures', 'detection-devices.json'), 'utf8'));
    console.log(`\ndetection report — over ${rows.length} real device shapes`);

    // Every field the report must not carry gets a value that could only have
    // come from that field, so finding it in the output names the leak.
    const fleetDevs = rows.map((row, i) => ({
      device_id: `SECRETDEVID${i}x`,
      name: `SECRETNAME${i}x ${row.name}`,
      area: `SECRETAREA${i}x`,
      ip: `192.168.${1 + (i >> 8)}.${i & 255}`,
      labels: [`SECRETLABEL${i}x`],
      integration: row.integration,
      isShelly: h.isShellyDevice(row.manufacturer, row.integration),
      manufacturer: row.manufacturer,
      model: row.model,
      model_id: row.model_id,
      hw_version: row.hw_version,
      sw_version: row.sw_version,
      entities: row.entities.map((e, k) => ({
        entity_id: e.entity_id.replace('.', `.secretobj${i}x${k}x_`),
        domain: e.domain,
        state: `SECRETSTATE${i}x`,
        device_id: `SECRETDEVID${i}x`,
        area_id: `SECRETAREA${i}x`,
        platform: row.integration,
        entity_category: e.entity_category,
        attributes: { ...(e.attributes ?? {}), friendly_name: `SECRETFRIENDLY${i}x`, ip_address: '192.168.9.9' },
      })),
    }));
    const stats = { notShelly: 3, byIntegration: 2, byDomain: 1, byScope: 4, integrations: ['mobile_app'] };
    const report = dr.buildDetectionReport(fleetDevs, { build: 'vTEST', mode: 'universal', scope: 'all', stats });
    const text = dr.formatDetectionReport(report);

    // The fixtures are already one row per shape, except where two rows differ
    // only by firmware or by words in an entity id that detection never reads.
    ok('one row per hardware shape', report.devices.length <= rows.length && report.devices.length > rows.length * 0.8,
      `${report.devices.length} of ${rows.length}`);
    eq('the counts add back up to the fleet', report.devices.reduce((n, d) => n + (d.count ?? 1), 0), rows.length);
    eq('the text is valid JSON that round-trips', JSON.parse(text), JSON.parse(JSON.stringify(report)));
    eq('one device per line', text.split('\n').filter(l => l.startsWith('  {"name"')).length, report.devices.length);
    for (const marker of ['SECRETNAME', 'SECRETAREA', 'SECRETDEVID', 'SECRETLABEL', 'SECRETSTATE', 'SECRETFRIENDLY', 'secretobj', '192.168.']) {
      ok(`carries no ${marker}`, !text.includes(marker));
    }
    // A device's own name is covered by SECRETNAME above. The fixture rows
    // are named after their model, which the report carries on purpose.
    const allowed = new Set(['name', 'integration', 'manufacturer', 'model', 'model_id', 'hw_version', 'sw_version', 'count', 'detected', 'entities']);
    eq('a device row has only allow-listed keys',
      [...new Set(report.devices.flatMap(d => Object.keys(d)))].filter(k => !allowed.has(k)), []);
    const entAllowed = new Set(['entity_id', 'domain', 'entity_category', 'attributes', 'count']);
    eq('an entity row has only allow-listed keys',
      [...new Set(report.devices.flatMap(d => d.entities.flatMap(e => Object.keys(e))))].filter(k => !entAllowed.has(k)), []);
    eq('an entity carries only the attributes detection reads',
      [...new Set(report.devices.flatMap(d => d.entities.flatMap(e => Object.keys(e.attributes ?? {}))))].sort()
        .filter(k => k !== 'device_class' && k !== 'supported_color_modes'), []);

    // Pasteable: rebuild a device from the report row exactly as
    // test-detection.mjs does from a fixture row, and detect it again.
    // Every source device must detect as the row that stands for it says, and
    // the row itself, rebuilt as a fixture, must detect that way too.
    const tally = new Map();
    for (const d of fleetDevs) {
      const p = h.getDeviceProfile(d);
      const k = `${p.type}/${p.gen}/${p.label}`;
      tally.set(k, (tally.get(k) ?? 0) + 1);
    }
    const differs = [];
    report.devices.forEach((row, i) => {
      const got = h.getDeviceProfile({
        device_id: `fixture-${i}`, name: row.name, integration: row.integration,
        isShelly: h.isShellyDevice(row.manufacturer, row.integration),
        manufacturer: row.manufacturer, model: row.model, model_id: row.model_id,
        hw_version: row.hw_version, sw_version: row.sw_version,
        entities: row.entities.map(e => ({ entity_id: e.entity_id, domain: e.domain,
          entity_category: e.entity_category, attributes: e.attributes ?? {} })),
      });
      if (row.detected.profile !== got.type || row.detected.gen !== got.gen || row.detected.label !== got.label) {
        differs.push(`${row.integration}/${row.model}: said ${row.detected.profile}/${row.detected.gen}, pasted ${got.type}/${got.gen}`);
      }
      const k = `${got.type}/${got.gen}/${got.label}`;
      tally.set(k, (tally.get(k) ?? 0) - (row.count ?? 1));
    });
    eq('rows stand only for devices that detect the same way',
      [...tally.entries()].filter(([, n]) => n !== 0), []);
    eq('a pasted report row detects exactly as the device did', differs, []);

    eq('the header quotes the discovery counts',
      report.not_shown, { not_shelly: 3, by_integration: 2, by_domain: 1, by_scope: 4, integrations: ['mobile_app'] });
    eq('and the mode, scope and build', [report.mode, report.scope, report.build, report.shown], ['universal', 'all', 'vTEST', rows.length]);
    eq('Shelly mode reports no scope',
      'scope' in dr.buildDetectionReport([], { build: 'x' }), false);

    // The tokens detection matches on survive the synthetic id; the words around
    // them do not.
    const one = dr.buildDetectionReport([{
      device_id: 'x', name: 'Davids kitchen', integration: 'shelly', isShelly: true, model: 'Shelly Plus 2PM',
      entities: [
        { entity_id: 'switch.davids_kitchen_oven_switch_1', domain: 'switch', state: 'on', attributes: {} },
        { entity_id: 'binary_sensor.davids_kitchen_input_0', domain: 'binary_sensor', state: 'off', attributes: {} },
        { entity_id: 'sensor.neighbours_meter', domain: 'sensor', state: '1', attributes: { device_class: 'power' }, borrowed_from: 'Next door' },
      ],
    }], { build: 'x' });
    eq('synthetic ids keep the matched tokens only',
      one.devices[0].entities.map(e => e.entity_id), ['binary_sensor.d1_input_2', 'switch.d1_switch_1_1']);
    const many = dr.buildDetectionReport([{
      device_id: 'x', name: 'TV', integration: 'cast', isShelly: false, model: 'TV',
      entities: [
        { entity_id: 'sensor.tv_a', domain: 'sensor', state: '1', entity_category: 'diagnostic', attributes: {} },
        { entity_id: 'sensor.tv_b', domain: 'sensor', state: '1', entity_category: 'diagnostic', attributes: {} },
        { entity_id: 'sensor.tv_c', domain: 'sensor', state: '1', attributes: { device_class: 'power' } },
        { entity_id: 'switch.tv_switch_0', domain: 'switch', state: 'on', attributes: {} },
        { entity_id: 'switch.tv_switch_1', domain: 'switch', state: 'on', attributes: {} },
      ],
    }], { build: 'x' });
    eq('look-alike entities collapse to one with a count, channels do not',
      many.devices[0].entities.map(e => [e.entity_id, e.count ?? 1]),
      [['sensor.d1_1', 2], ['sensor.d1_3', 1], ['switch.d1_switch_0_4', 1], ['switch.d1_switch_1_5', 1]]);
    ok('a borrowed entity is not reported as the device\'s own', one.devices[0].entities.length === 2);

    const sc = dr.createScrubber();
    const createScrub = () => { const x = dr.createScrubber(); return (t) => x.scrub(t); };
    eq('the scrubber replaces a MAC, a bare hex id and an IP',
      sc.scrub('shellyplus1pm-C0FFEE123456 at 192.168.1.40 (aa:bb:cc:dd:ee:ff)'),
      'shellyplus1pm-aabbcc000001 at 10.0.0.1 (aabbcc000002)');
    eq('the same real value maps to the same fake', sc.scrub('c0ffee123456'), 'aabbcc000001');
    eq('a firmware date is not an identifier', sc.scrub('20260311-091223/1.4.4'), '20260311-091223/1.4.4');
    eq('it counts what it replaced', [sc.macs(), sc.ips()], [2, 1]);
    // An underscore is a word character, so a `\b`-edged pattern never fired
    // here — and between underscores is where an entity id keeps its MAC.
    eq('a MAC between underscores is still a MAC',
      createScrub()('binary_sensor.shellydw2_c0ffee654321_ping'), 'binary_sensor.shellydw2_aabbcc000001_ping');
    eq('a four-part version is not an address', createScrub()('3.0.0.646'), '3.0.0.646');
    eq('ordinary words are left alone', createScrub()('sensor.kitchen_fridge_power'), 'sensor.kitchen_fridge_power');

    // The fixture file is public. An entity id is mostly a name someone typed,
    // so the harvest replaces every one; a real id reappearing here means a
    // harvest bypassed that step.
    const fixtureRows = JSON.parse(readFileSync(join('scripts', 'fixtures', 'detection-devices.json'), 'utf8')).devices;
    const realIds = fixtureRows.flatMap(r => r.entities.map(e => e.entity_id))
      .filter(id => !/^[a-z_]+\.d\d+_(?:(?:(?:switch|relay)_\d+|input|button|channel)_)*\d+$/.test(id));
    eq('every fixture entity id is synthetic', realIds.slice(0, 5), []);
  }

  // ── review fixes ───────────────────────────────────────────────────────────
  {
    console.log('\ncascade — the area key a tile is drawn under');
    const fav = byName(all, 'Bedroom dimmer');
    const loose = { ...fav, device_id: 'loose', area: undefined };
    const cfg = {
      area_styles: {
        Bedroom: { tile_style: 'power-monitor', elements: { toggle: false }, sensors: ['power'] },
        Favourites: { tile_style: 'light-control', elements: { brightness: false } },
        'No Area': { tile_style: 'sensor-card', sensors: [], energy_period: 'week' },
      },
    };
    const at = (device, areaKey) => ({ config: cfg, device, profile: 'dimmer', areaKey });
    eq('with no key it is the device\'s own room', cas.effectiveStyle(at(fav)), 'power-monitor');
    eq('the Favourites strip resolves against its own block', cas.effectiveStyle(at(fav, cas.FAVOURITES_STYLE_KEY)), 'light-control');
    eq('and so do the parts of that style',
      [cas.elementVisible(at(fav, 'Favourites'), 'brightness'), cas.elementVisible(at(fav, 'Favourites'), 'toggle')],
      [false, true]);
    eq('the room\'s own parts still apply in the room', cas.elementVisible(at(fav), 'toggle'), false);
    eq('a pinned tile does not take its room\'s style when the strip sets none',
      cas.rawTileStyle({ config: { area_styles: { Bedroom: { tile_style: 'power-monitor' } }, tile_style: 'default' },
        device: fav, profile: 'dimmer', areaKey: 'Favourites' }), 'default');
    eq('a device with no room resolves against the No Area block', cas.effectiveStyle(at(loose)), 'sensor-card');
    eq('for every tile-family key, not only the style',
      [cas.sensorSelection(at(loose)), cas.energyPeriod(at(loose))], [[], 'week']);
    eq('the key is the config key, whatever the language', cas.NO_AREA_STYLE_KEY, 'No Area');

    console.log('\ncascade — room energy window and tile gap');
    eq('a room header takes the view\'s window', cas.roomEnergyPeriod({ energy_period: 'month' }, { id: 'v', energy_period: 'today' }), 'today');
    eq('the room\'s own wins over it', cas.roomEnergyPeriod({}, { id: 'v', energy_period: 'today' }, { energy_period: 'week' }), 'week');
    eq('then the card, then the lifetime total',
      [cas.roomEnergyPeriod({ energy_period: 'month' }), cas.roomEnergyPeriod({})], ['month', 'total']);
    eq('tile gap: room, then view, then card', [
      cas.tileGapFor({ style: { tile_gap: 4 } }, { id: 'v', tile_gap: 8 }, { tileGap: 12 }),
      cas.tileGapFor({ style: { tile_gap: 4 } }, { id: 'v', tile_gap: 8 }),
      cas.tileGapFor({ style: { tile_gap: 4 } }, { id: 'v' }),
      cas.tileGapFor({}, undefined, {}),
    ], [12, 8, 4, undefined]);
    eq('a gap of zero is a gap', cas.tileGapFor({ style: { tile_gap: 4 } }, { id: 'v', tile_gap: 0 }), 0);

    console.log('\nactive view — a stored id is checked against the views that exist');
    const views = [{ id: 'all' }, { id: 'wall' }, { id: 'energy' }];
    eq('the stored view wins', vf.pickActiveView(views, 'energy', 'wall').id, 'energy');
    eq('a stored view that is gone falls to default_view, not to the first', vf.pickActiveView(views, 'deleted', 'wall').id, 'wall');
    eq('nothing stored is default_view', vf.pickActiveView(views, null, 'wall').id, 'wall');
    eq('a default_view that is gone too is the first', vf.pickActiveView(views, 'deleted', 'gone').id, 'all');
    eq('no views is no view', [vf.pickActiveView([], 'all', 'all'), vf.pickActiveView(undefined, null, undefined)], [null, null]);

    console.log('\nglance — light entities that belong to no device');
    const gl = req(join(process.cwd(), OUT, 'glance.js'));
    const e = (entity_id) => ({ entity_id, domain: entity_id.split('.')[0], state: '', attributes: {} });
    const roomed = [{ device_id: 'a', name: 'a', area: 'Stofa', integration: 'shelly', entities: [e('light.stofa')] }];
    const gStates = { 'light.stofa': { state: 'on' }, 'switch.lamp_plug': { state: 'on' }, 'switch.gone': { state: 'unavailable' } };
    const lights = { entities: ['switch.lamp_plug', 'switch.gone', 'switch.never_existed'] };
    const g = gl.glanceSummary(roomed, gStates, { lights });
    const whole = att.lightCounts(roomed, gStates, lights);
    eq('a deviceless light is counted, under No Room', g.rooms,
      [{ area: 'Stofa', on: 1, total: 1 }, { area: '', on: 1, total: 1 }]);
    eq('so the rooms add up to the full view\'s count', [g.lightsOn, g.lightsTotal], [whole.on, whole.total]);
    const mixed = [...roomed, { device_id: 'b', name: 'b', area: undefined, integration: 'hue', entities: [e('light.loose')] }];
    const g2 = gl.glanceSummary(mixed, { ...gStates, 'light.loose': { state: 'off' } }, { lights });
    eq('and joins an existing No Room bucket rather than making a second', g2.rooms.filter(r => r.area === ''), [{ area: '', on: 1, total: 2 }]);
    eq('with none configured there is no phantom room', gl.glanceSummary(roomed, gStates).rooms.length, 1);

    console.log('\nlights — on/off only is not dimmable');
    eq('onoff only', h.lightIsDimmable({ supported_color_modes: ['onoff'] }), false);
    eq('a plain dimmer', h.lightIsDimmable({ supported_color_modes: ['brightness'] }), true);
    eq('a colour light', h.lightIsDimmable({ supported_color_modes: ['color_temp', 'xy'] }), true);
    eq('no modes listed: goes by whether it reports a brightness',
      [h.lightIsDimmable({ brightness: 128 }), h.lightIsDimmable({}), h.lightIsDimmable(undefined)], [true, false, false]);

    console.log('\nmigrateConfig — two rewrites of style_presets in one pass');
    const both = h.migrateConfig({
      tile_style: 'power-monitor',
      elements: { graph: false },
      style_presets: {
        default: { tile_layout: ['name_row', 'delegated_controls'] },
        'power-monitor': { elements: { toggle: false } },
      },
    });
    eq('the stray elements key is relocated into its preset',
      [both.elements, both.style_presets['power-monitor'].elements], [undefined, { graph: false, toggle: false }]);
    eq('and the layout rewrite of another preset survives it',
      both.style_presets.default.tile_layout, ['name_row', 'media_controls', 'delegated_controls']);

    console.log('\ndetection report — a version is not an address');
    const dr = req(join(process.cwd(), OUT, 'detection-report.js'));
    const sv = dr.createScrubber();
    eq('a four-part version that fits in bytes survives', sv.scrubVersion('1.0.10.0'), '1.0.10.0');
    eq('a MAC inside a version string still goes', sv.scrubVersion('fw-c0ffee123456/1.0.10.0'), 'fw-aabbcc000001/1.0.10.0');
    eq('and nothing was counted as an address', sv.ips(), 0);
    const rep = dr.buildDetectionReport([{
      device_id: 'x', name: 'x', integration: 'tuya', manufacturer: 'Tuya', model: 'TS011F',
      sw_version: '1.0.10.0', hw_version: '1.0.0.1', entities: [],
    }], { build: 'x' });
    eq('the report keeps both versions as written',
      [rep.devices[0].sw_version, rep.devices[0].hw_version], ['1.0.10.0', '1.0.0.1']);
    eq('while a model string is still scrubbed for one', dr.createScrubber().scrub('cam at 192.168.1.9'), 'cam at 10.0.0.1');
  }

  // ── the card-wide gates a view's count starts from ──────────────────────────
  {
    console.log('\nview filter - the card-wide gates, shared by the card and the editor count');
    const devs = [
      { device_id: 'a', area: 'Hall' }, { device_id: 'b', area: 'hall' },
      { device_id: 'c', area: 'Bedroom' }, { device_id: 'd' },
    ];
    const ids = (list) => list.map(d => d.device_id);
    eq('no gates keeps everything', ids(vf.applyCardFilter(devs, {})), ['a', 'b', 'c', 'd']);
    eq('rooms match case-insensitively', ids(vf.applyCardFilter(devs, { areas: ['HALL'] })), ['a', 'b']);
    eq('an empty room list shows nothing', ids(vf.applyCardFilter(devs, { areas: [] })), []);
    eq('the No Room bucket is the empty string', ids(vf.applyCardFilter(devs, { areas: [''] })), ['d']);
    eq('the devices whitelist narrows', ids(vf.applyCardFilter(devs, { devices: ['a', 'c'] })), ['a', 'c']);
    eq('an empty whitelist is no whitelist', ids(vf.applyCardFilter(devs, { devices: [] })), ['a', 'b', 'c', 'd']);
    eq('hidden wins over named', ids(vf.applyCardFilter(devs, { devices: ['a', 'c'], hidden_devices: ['a'] })), ['c']);
    const online = (d) => d.device_id !== 'c';
    eq('show_offline: false drops the offline ones',
      ids(vf.applyCardFilter(devs, { show_offline: false }, online)), ['a', 'b', 'd']);
    eq('unset, offline devices stay', ids(vf.applyCardFilter(devs, {}, online)), ['a', 'b', 'c', 'd']);
    eq('without an online test the step is left to the caller',
      ids(vf.applyCardFilter(devs, { show_offline: false })), ['a', 'b', 'c', 'd']);
    eq('the input list is not reordered or mutated', ids(devs), ['a', 'b', 'c', 'd']);
    // The count on a view card: the card's list, then the view's gates, with a
    // forced type honoured.
    const fleetDevs = h.getAllDevices(hass, { universal: true, scope: 'all' });
    const hue = byName(fleetDevs, 'Hue lamp');
    const forced = { [hue.device_id]: { profile: 'sensor' } };
    const profileOf = (d) => forced[d.device_id]?.profile ?? h.getDeviceProfile(d).type;
    const card = vf.applyCardFilter(fleetDevs, { hidden_devices: [byName(fleetDevs, 'Bedroom dimmer').device_id] });
    ok('a hidden device is out of the total', !card.some(d => d.name === 'Bedroom dimmer') && card.length === fleetDevs.length - 1);
    ok('a forced type decides the profiles gate',
      vf.applyViewFilter(card, { profiles: ['sensor'] }, profileOf).some(d => d.name === 'Hue lamp')
      && !vf.applyViewFilter(card, { profiles: ['sensor'] }, d => h.getDeviceProfile(d).type).some(d => d.name === 'Hue lamp'));
  }

  // ── YAML tab ────────────────────────────────────────────────────────────────
  {
    console.log('\nyaml-out — what the YAML tab shows parses back to the config');
    const y = req(join(process.cwd(), OUT, 'yaml-out.js'));
    eq('a hex colour is quoted, or it is a comment', y.toYaml({ accent_color: '#f4601e' }), 'accent_color: "#f4601e"');
    eq('a title holding ": " is quoted', y.toYaml({ title: 'Home: upstairs' }), 'title: "Home: upstairs"');
    eq('the Special tiles keys are written like any other', y.toYaml({ special_tiles: [{ design: 'uti' }, { design: 'uti' }], special_tiles_title: 'Sérflísar', views: [{ id: 'v', show_special: true }] }),
      'special_tiles:\n  - design: uti\n  - design: uti\nspecial_tiles_title: Sérflísar\nviews:\n  - id: v\n    show_special: true');
    eq('" #" mid-string is quoted', y.toYaml({ t: 'a #b' }), 't: "a #b"');
    eq('a "#" with no space before it is not a comment', y.toYaml({ t: 'a#b' }), 't: a#b');
    eq('an empty string is written, not dropped', y.toYaml({ t: '' }), 't: ""');
    eq('an empty-string list item too', y.toYaml({ areas: ['', 'Hall'] }), 'areas:\n  - ""\n  - Hall');
    eq('leading and trailing space is kept', y.toYaml({ t: ' x ' }), 't: " x "');
    eq('strings that look like something else are quoted',
      ['true', 'False', 'null', '~', 'yes', 'No', 'on', 'OFF', '12', '-3.5', '1e3', '0x1F', '.5', '12:30', '2026-01-02']
        .map(s => y.yamlString(s)),
      ['"true"', '"False"', '"null"', '"~"', '"yes"', '"No"', '"on"', '"OFF"', '"12"', '"-3.5"', '"1e3"', '"0x1F"', '".5"', '"12:30"', '"2026-01-02"']);
    // Home Assistant reads YAML 1.1, where these are booleans, numbers and a
    // merge key. js-yaml below reads 1.2 and would pass them bare, so the
    // quoting is asserted directly.
    eq('what only YAML 1.1 retypes is quoted too',
      ['y', 'N', '1_000', '0o17', '017', '<<', '=', '+.inf', '.NaN'].every(s => y.yamlString(s) === JSON.stringify(s)), true);
    eq('special first characters are quoted',
      ['- x', '[a]', '{a}', '*a', '&a', '!a', '|', '>', '@a', '`a', '%a', "'a", '"a', '?a', ': a', ',a']
        .every(s => y.yamlString(s) === JSON.stringify(s)), true);
    eq('ordinary strings stay bare',
      ['warm_dusk', 'custom:my-style', 'light.kitchen', 'Eldhús', 'rgba(0,0,0,0.1)', 'mdi:home', '1.7.0', 'a-b'].map(s => y.yamlString(s)),
      ['warm_dusk', 'custom:my-style', 'light.kitchen', 'Eldhús', 'rgba(0,0,0,0.1)', 'mdi:home', '1.7.0', 'a-b']);
    eq('a line break survives inside quotes', y.yamlString('a\nb'), '"a\\nb"');
    eq('numbers, booleans and null are bare', y.toYaml({ a: 3, b: false, c: null, d: 0.5 }), 'a: 3\nb: false\nc: null\nd: 0.5');
    eq('undefined keys are skipped', y.toYaml({ a: 1, b: undefined }), 'a: 1');
    eq('empty collections are flow-style', y.toYaml({ areas: [], style: {} }), 'areas: []\nstyle: {}');
    eq('a list of maps', y.toYaml({ views: [{ id: 'a', name: 'A' }, { id: 'b' }] }),
      'views:\n  - id: a\n    name: A\n  - id: b');
    eq('a list inside a list is a list, not a map', y.toYaml({ tile_layout: [['name_row', 'badges'], ['sensors']] }),
      'tile_layout:\n  - - name_row\n    - badges\n  - - sensors');
    eq('maps nest', y.toYaml({ a: { b: { c: [1, { d: 'x' }] } } }), 'a:\n  b:\n    c:\n      - 1\n      - d: x');
    eq('a key that needs quoting gets it', y.toYaml({ 'a: b': 1, '': 2 }), '"a: b": 1\n"": 2');
    eq('a nested empty list in a list', y.toYaml({ r: [[], {}] }), 'r:\n  - []\n  - {}');
    eq('a bare scalar or empty root', [y.toYaml('#x'), y.toYaml({}), y.toYaml([])], ['"#x"', '{}', '[]']);
    // The real check, through a real YAML parser (js-yaml is a devDependency: a
    // missing one fails the run instead of skipping it).
    let jsYaml = null;
    try { jsYaml = req('js-yaml'); } catch { jsYaml = null; }
    if (jsYaml) {
      const cfg = {
        type: 'custom:ha-device-dashboard', title: 'Heima: efri hæð # 2', theme: 'warm_dusk',
        style: { accent_color: '#f4601e', tile_radius: 12, font_family: '' },
        areas: ['', 'Eldhús', 'Bílskúr', 'on', '007', '1:30'], show_offline: false, columns: 3,
        tile_layout: [['name_row', 'badges'], ['sensors'], []],
        views: [{ id: 'v1', name: ' Yfirlit ', filter: { areas: [''], entity_id_pattern: '^light\\..*: x' }, header_cards: [] },
          { id: 'null', name: 'a\nb', style: {} }],
        device_styles: { abc123: { input_actions: { 0: { action: 'toggle', target: 'light.x' } }, color: 'rgba(1,2,3,0.5)' } },
        header_cards: [{ type: 'markdown', content: '# Title\n- item: one' }],
        odd: { '- k': 'v', 'k: k': '{x}', n: null, e: '~', neg: -1.5, q: 'say "hi"', back: 'a\\b', tab: 'a\tb' },
      };
      eq('a whole config round-trips through a real YAML parser', jsYaml.load(y.toYaml(cfg)), cfg);
      const retyped = ['y', 'N', 'yes', 'off', '1_000', '0o17', '017', '<<', '=', '+.inf', '.NaN'];
      eq('so do the strings only a YAML 1.1 reader retypes', jsYaml.load(y.toYaml({ a: retyped })), { a: retyped });
      // Designs are written by hand in YAML, so the YAML tab and migrateConfig
      // must hand them back exactly, nested trees, states and the `none` undo.
      const designed = {
        type: 'custom:ha-device-dashboard', design: 'compact',
        designs: {
          compact: { name: 'Compact: small # tile', applies_to: ['relay', 'light'],
            root: { type: 'row', style: { gap: 4, justify: 'between' }, children: [
              { type: 'text', source: 'name' },
              { type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }] },
              { type: 'value', role: 'power', channel: 1, unit: 'W' }] },
            states: [{ when: { role: 'state', channel: 1, is: ['on', 'yes'] }, style: { color: 'accent' } }] },
          draft: { root: { type: 'gauge' } },
        },
        views: [{ id: 'v', name: 'V', design: 'none' }],
        area_styles: { Stofa: { design: 'draft' } },
        profile_styles: { relay: { design: 'compact' } },
        device_styles: { abc: { design: 'none' } },
      };
      eq('designs and design round-trip through the YAML tab', jsYaml.load(y.toYaml(designed)), designed);
      eq('and through migrateConfig', h.migrateConfig(JSON.parse(JSON.stringify(designed))), designed);
    } else {
      ok('js-yaml is installed (npm ci), so the YAML round trip can run', false);
    }
  }

  // ── values the editor did not write ─────────────────────────────────────────
  {
    console.log('\nimport guards — a file or a stored value is not trusted to be a config');
    const ig = req(join(process.cwd(), OUT, 'import-guards.js'));
    const T = 'custom:ha-device-dashboard';
    eq('a stored null falls back', ig.plainObjectOr(null, {}), {});
    eq('so does a number, a string and an array',
      [ig.plainObjectOr(3, {}), ig.plainObjectOr('x', {}), ig.plainObjectOr([1], {})], [{}, {}, {}]);
    eq('a real object is kept', ig.plainObjectOr({ a: 1 }, {}), { a: 1 });
    eq('an exported config loads', ig.snapshotConfigFrom({ type: T, title: 'x' }), { type: T, title: 'x' });
    eq('so does the { card: … } backup shape', ig.snapshotConfigFrom({ card: { type: T } }), { type: T });
    eq('another card\'s config does not', ig.snapshotConfigFrom({ type: 'entities' }), undefined);
    eq('nor a root that is not an object',
      [null, 3, 'x', [{ type: T }]].map(v => ig.snapshotConfigFrom(v)), [undefined, undefined, undefined, undefined]);
    eq('nor a card field that is not an object', ig.snapshotConfigFrom({ card: [1] }), undefined);
    eq('views must be a list', ig.snapshotConfigFrom({ type: T, views: 'all' }), undefined);
    eq('of objects', ig.snapshotConfigFrom({ type: T, views: [{ id: 'a' }, null] }), undefined);
    eq('a proper views list passes', ig.snapshotConfigFrom({ type: T, views: [{ id: 'a' }] }), { type: T, views: [{ id: 'a' }] });
    eq('unset keys are dropped from a block', ig.dropUndefined({ a: 1, theme: undefined, b: null, c: false, d: '' }),
      { a: 1, b: null, c: false, d: '' });
    eq('a block of only unset keys is empty, so its entry can go',
      Object.keys(ig.dropUndefined({ theme: undefined, radio_stations: undefined })).length, 0);
    // Saved setups and palettes read back from this browser: each entry is
    // checked, and one that is not the shape is skipped on its own.
    const good = { saved: '2026-12-20T10:00:00Z', config: { type: T, title: 'Heimili' } };
    eq('snapshotsFrom: a good entry kept, a null, one without a config, one whose config is not one, and a non-object skipped',
      Object.keys(ig.snapshotsFrom?.({ a: good, b: null, c: { saved: 1 }, d: { saved: 'x', config: { type: T, views: 'x' } }, e: 7 }) ?? {}), ['a']);
    eq('…the good entry as it was', ig.snapshotsFrom?.({ a: good })?.a, good);
    eq('…an entry without a type, as older builds saved, is kept', Object.keys(ig.snapshotsFrom?.({ a: { saved: 'x', config: { title: 'x' } } }) ?? {}), ['a']);
    eq('…a stored value that is not a map is none', [ig.snapshotsFrom?.(null), ig.snapshotsFrom?.([good])], [{}, {}]);
    eq('palettesFrom: a palette of colours kept; a null, a list and one holding a non-string skipped',
      Object.keys(ig.palettesFrom?.({ a: { card_bg: '#111' }, b: null, c: ['#111'], d: { card_bg: { x: 1 } } }) ?? {}), ['a']);
    ok('…a "__proto__" name never becomes the prototype', Object.getPrototypeOf(ig.palettesFrom?.(JSON.parse('{"__proto__": {"card_bg": "#111"}}')) ?? {}) === Object.prototype);
  }

  // ── channels ────────────────────────────────────────────────────────────────
  console.log('\nchannels — deviceChannels');
  {
    const E = (entity_id, extra = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: 'on', attributes: {}, ...extra });
    const dev = (name, entities) => ({ device_id: name, name, integration: 'shelly', isShelly: true, manufacturer: 'Shelly', entities });
    const S = (entities, cls = {}) => Object.fromEntries(entities.map(e =>
      [e.entity_id, { state: 'on', attributes: cls[e.entity_id] ? { device_class: cls[e.entity_id] } : {} }]));

    // 1PM
    const pmEnts = [
      E('binary_sensor.pm_input_0_input'), E('switch.pm_switch_0'),
      E('sensor.pm_switch_0_power'), E('sensor.pm_switch_0_energy'),
      E('switch.pm_aioshelly_ble_integration'), E('button.pm_reboot', { entity_category: 'config' }),
    ];
    const pmCls = { 'sensor.pm_switch_0_power': 'power', 'sensor.pm_switch_0_energy': 'energy', 'binary_sensor.pm_input_0_input': 'power' };
    const pm = chn.deviceChannels(dev('pm', pmEnts), S(pmEnts, pmCls));
    eq('a 1PM has one switch channel with its power and energy', pm,
      [{ index: 1, kind: 'switch', entityId: 'switch.pm_switch_0', power: 'sensor.pm_switch_0_power', energy: 'sensor.pm_switch_0_energy' }]);

    // 2PM, sensors listed out of order
    const p2 = [
      E('switch.x_switch_0'), E('switch.x_switch_1'),
      E('sensor.x_switch_1_power'), E('sensor.x_switch_0_power'),
    ];
    const p2c = chn.deviceChannels(dev('x', p2), S(p2, { 'sensor.x_switch_1_power': 'power', 'sensor.x_switch_0_power': 'power' }));
    eq('a 2PM has two channels in registry order, each with its own power',
      p2c.map(c => [c.index, c.entityId, c.power]),
      [[1, 'switch.x_switch_0', 'sensor.x_switch_0_power'], [2, 'switch.x_switch_1', 'sensor.x_switch_1_power']]);
    // The registry order wins over the number in the id, as `_getPrimarySwitch` did.
    const p2r = [E('switch.y_switch_1'), E('switch.y_switch_0')];
    eq('channel order is the registry order even when the ids say otherwise',
      chn.outputChannels(dev('y', p2r), S(p2r)).map(c => c.entityId), ['switch.y_switch_1', 'switch.y_switch_0']);

    // RGBW2 in two-light mode
    const rg = [E('light.rg_light_0'), E('light.rg_light_1'), E('sensor.rg_power')];
    const rgc = chn.deviceChannels(dev('rg', rg), S(rg, { 'sensor.rg_power': 'power' }));
    eq('an RGBW2 with two lights has two light channels', rgc.map(c => [c.kind, c.entityId]),
      [['light', 'light.rg_light_0'], ['light', 'light.rg_light_1']]);
    eq('and a multi-channel device leaves an unmatched power undefined', rgc.map(c => c.power), [undefined, undefined]);

    // i4
    const i4e = [
      E('binary_sensor.i4_input_0'), E('binary_sensor.i4_input_1'), E('binary_sensor.i4_input_2'), E('binary_sensor.i4_input_3'),
      E('event.i4_input_0'), E('event.i4_input_1'), E('event.i4_input_2'), E('event.i4_input_3'),
    ];
    const i4cls = Object.fromEntries(i4e.filter(e => e.domain === 'binary_sensor').map(e => [e.entity_id, 'power']));
    const i4c = chn.deviceChannels(dev('i4', i4e), S(i4e, i4cls));
    eq('an i4 has four input channels and no output', i4c.map(c => c.kind), ['input', 'input', 'input', 'input']);
    eq('numbered 1..4', i4c.map(c => c.index), [1, 2, 3, 4]);

    ok('a 1PM\'s inputs are not channels', !pm.some(c => c.kind === 'input' || c.entityId.includes('input')));

    const cfgEnts = [E('switch.c_switch_0', { entity_category: 'config' }), E('switch.c_aioshelly_ble_integration')];
    eq('a config switch is never a channel', chn.deviceChannels(dev('c', cfgEnts), S(cfgEnts)), []);
    ok('isConfigSwitch names the BLE gateway toggle', chn.isConfigSwitch('switch.x_aioshelly_ble_integration') && !chn.isConfigSwitch('switch.x_switch_0'));

    // A config-only switch is not a channel, but the card's primary pick keeps it, as before.
    eq('a config-only switch is still the primary pick', chn.primarySwitchId(dev('c2', cfgEnts.slice(1)), S(cfgEnts.slice(1))), 'switch.c_aioshelly_ble_integration');
    eq('but a real relay beats it', chn.primarySwitchId(dev('c3', [...cfgEnts.slice(1), E('switch.c_switch_0')]), S([...cfgEnts.slice(1), E('switch.c_switch_0')])), 'switch.c_switch_0');
    eq('outputChannels carries no inputs, power or energy',
      chn.outputChannels(dev('pm', pmEnts), S(pmEnts, pmCls)), [{ index: 1, kind: 'switch', entityId: 'switch.pm_switch_0' }]);
    eq('outputChannels of an i4 is empty', chn.outputChannels(dev('i4', i4e), S(i4e, i4cls)), []);

    // renamed ids carry no channel number: keep them all, in registry order
    const rn = [E('switch.zeta_lamp'), E('switch.alpha_lamp'), E('switch.mid_lamp')];
    eq('outputs with renamed ids are all kept, in registry order',
      chn.deviceChannels(dev('rn', rn), S(rn)).map(c => c.entityId),
      ['switch.zeta_lamp', 'switch.alpha_lamp', 'switch.mid_lamp']);
    eq('a 2PM whose relays were renamed keeps the registry-first one as its on/off',
      chn.primarySwitchId(dev('rn', rn), S(rn)), 'switch.zeta_lamp');
    for (const kind of ['cover', 'valve', 'climate']) {
      const two = [E(`${kind}.zeta_side`), E(`${kind}.alpha_side`)];
      eq(`a dual ${kind} with renamed ids: the first ${kind} is the registry-first one`,
        chn.firstOutputEntity(dev('d' + kind, two), S(two), kind)?.entity_id, `${kind}.zeta_side`);
    }

    const mx = [E('switch.kitchen'), E('switch.x_switch_1'), E('sensor.x_switch_1_power'), E('sensor.k_power')];
    const mxc = chn.deviceChannels(dev('mx', mx), S(mx, { 'sensor.x_switch_1_power': 'power', 'sensor.k_power': 'power' }));
    eq('a numbered id sorts before a renamed one', mxc.map(c => c.entityId), ['switch.x_switch_1', 'switch.kitchen']);
    eq('the renamed one has no power', [mxc[0].power, mxc[1].power], ['sensor.x_switch_1_power', undefined]);

    // every fixture device: first channel == the old primary-switch pick
    const { devices: rows } = JSON.parse(readFileSync(join('scripts', 'fixtures', 'detection-devices.json'), 'utf8'));
    // The ranking `_getPrimarySwitch` used before it moved into channels.ts.
    const oldRank = (e) => e.domain === 'light' ? 0
      : /aioshelly_ble|ble_integration|bluetooth_gateway/i.test(e.entity_id) ? 3
      : /_switch_\d|_relay|_output/i.test(e.entity_id) ? 1 : 2;
    let compared = 0; const bad = [];
    rows.forEach((row, i) => {
      const ents = row.entities.map(e => ({ entity_id: e.entity_id, domain: e.domain, state: 'on',
        attributes: e.attributes ?? {}, entity_category: e.entity_category }));
      const d = { device_id: 'f' + i, name: row.name, integration: row.integration, isShelly: true, entities: ents };
      const states = Object.fromEntries(ents.map(e => [e.entity_id, { state: 'on', attributes: e.attributes }]));
      const old = ents
        .filter(e => (e.domain === 'switch' || e.domain === 'light') && !e.entity_category)
        .sort((a, b) => oldRank(a) - oldRank(b))[0];
      const mineId = chn.primarySwitchId(d, states);
      const mine = mineId ? { entityId: mineId } : null;
      // `_getCover` / `_getValve` / `_getTrv` on master: the first entity of the domain.
      for (const kind of ['cover', 'valve', 'climate']) {
        const was = ents.find(e => e.domain === kind)?.entity_id;
        const now = chn.firstOutputEntity(d, states, kind)?.entity_id;
        if (was !== now) bad.push(`${row.name}: ${kind} old ${was} new ${now}`);
      }
      if (!old) { if (mine) bad.push(`${row.name}: gained ${mine.entityId}`); return; }
      compared++;
      if (!mine || mine.entityId !== old.entity_id) bad.push(`${row.name}: old ${old.entity_id} new ${mine?.entityId}`);
    });
    ok('the first channel is the primary switch for every fixture device (and the first cover / valve / climate is master\'s)',
      bad.length === 0 && compared > 20, `${compared} compared of ${rows.length}; ${bad.join('; ')}`);
  }

  // ── designer roles ──────────────────────────────────────────────────────────
  console.log('\ndesigner roles — resolveRoles / readRole');
  {
    const E = (entity_id, extra = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: 'on', attributes: {}, ...extra });
    const dev = (name, entities) => ({ device_id: name, name, integration: 'shelly', isShelly: true, manufacturer: 'Shelly', entities });
    const mk = (entities, st = {}) => Object.fromEntries(entities.map(e =>
      [e.entity_id, st[e.entity_id] ?? { state: 'on', attributes: {} }]));

    // a dimmer
    const dm = [E('light.dm_light_0'), E('sensor.dm_power'), E('sensor.dm_energy'), E('sensor.dm_temp', { entity_category: 'diagnostic' })];
    const dmS = mk(dm, {
      'light.dm_light_0': { state: 'on', attributes: { supported_color_modes: ['brightness'], brightness: 128 } },
      'sensor.dm_power': { state: '12.345', attributes: { device_class: 'power', unit_of_measurement: 'W' } },
      'sensor.dm_energy': { state: '3', attributes: { device_class: 'energy', unit_of_measurement: 'kWh' } },
      'sensor.dm_temp': { state: '41', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } },
    });
    const dmr = rl.resolveRoles(dev('dm', dm), dmS, {});
    eq('a dimmer resolves state and brightness on channel 1',
      [dmr.channels[0].state, dmr.channels[0].brightness, dmr.channels[0].power, dmr.channels[0].energy],
      [{ entityId: 'light.dm_light_0' }, { entityId: 'light.dm_light_0' }, { entityId: 'sensor.dm_power' }, { entityId: 'sensor.dm_energy' }]);
    eq('brightness reads 0–100 from the 0–255 attribute',
      rl.readRole('brightness', dmr.channels[0].brightness, dev('dm', dm), dmS).value, 50);
    eq('power reads a number and its unit',
      [rl.readRole('power', dmr.channels[0].power, dev('dm', dm), dmS).value, rl.readRole('power', dmr.channels[0].power, dev('dm', dm), dmS).unit], [12.345, 'W']);

    // on/off-only light
    const oo = [E('light.oo_light_0')];
    const ooS = mk(oo, { 'light.oo_light_0': { state: 'on', attributes: { supported_color_modes: ['onoff'] } } });
    const oor = rl.resolveRoles(dev('oo', oo), ooS, {});
    ok('an on/off-only light has no brightness role', !('brightness' in oor.channels[0]) && 'state' in oor.channels[0]);

    // energy_entity override
    const sw = [E('switch.s_switch_0'), E('sensor.s_energy')];
    const swS = mk(sw, { 'sensor.s_energy': { state: '1', attributes: { device_class: 'energy' } } });
    const swr = rl.resolveRoles(dev('s', sw), swS, { device_styles: { s: { energy_entity: 'sensor.meter' } } });
    eq('energy_entity overrides the energy role on channel 1', swr.channels[0].energy, { entityId: 'sensor.meter' });
    eq('without it the channel keeps its own energy sensor',
      rl.resolveRoles(dev('s', sw), swS, {}).channels[0].energy, { entityId: 'sensor.s_energy' });

    // a sensor device
    const se = [E('sensor.ht_t'), E('sensor.ht_h'), E('sensor.ht_b'), E('sensor.ht_rssi', { entity_category: 'diagnostic' })];
    const seS = mk(se, {
      'sensor.ht_t': { state: '21.5', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } },
      'sensor.ht_h': { state: '40', attributes: { device_class: 'humidity', unit_of_measurement: '%' } },
      'sensor.ht_b': { state: '88', attributes: { device_class: 'battery', unit_of_measurement: '%' } },
      'sensor.ht_rssi': { state: '-70', attributes: { device_class: 'signal_strength', unit_of_measurement: 'dBm' } },
    });
    const ser = rl.resolveRoles(dev('ht', se), seS, {});
    eq('a sensor device has device roles and no channels',
      [ser.channels.length, ser.device.temperature, ser.device.humidity, ser.device.battery, ser.device.signal, 'update' in ser.device],
      [0, { entityId: 'sensor.ht_t' }, { entityId: 'sensor.ht_h' }, { entityId: 'sensor.ht_b' }, { entityId: 'sensor.ht_rssi' }, false]);
    eq('a battery reads its percentage', rl.readRole('battery', ser.device.battery, dev('ht', se), seS).text, '88 %');

    ok('a role the device lacks is absent, not undefined-valued',
      ('power' in oor.channels[0]) === false && ('energy' in oor.channels[0]) === false);

    // online
    const on = rl.resolveRoles(dev('ht', se), seS, {});
    eq('online is always bound', on.device.online, {});
    const deadS = mk(se, Object.fromEntries(se.map(e => [e.entity_id, { state: 'unavailable', attributes: {} }])));
    eq('online reads isOnline',
      [rl.readRole('online', on.device.online, dev('ht', se), seS).on, rl.readRole('online', on.device.online, dev('ht', se), deadS).on],
      [true, false]);

    // unavailable
    const unS = { ...dmS, 'sensor.dm_power': { state: 'unavailable', attributes: { device_class: 'power', unit_of_measurement: 'W' } } };
    eq('an unavailable entity reads as "—" and not available',
      rl.readRole('power', { entityId: 'sensor.dm_power' }, dev('dm', dm), unS), { text: '—', available: false });
    eq('a missing entity reads the same',
      rl.readRole('power', { entityId: 'sensor.gone' }, dev('dm', dm), dmS), { text: '—', available: false });
    eq('and unknown too',
      rl.readRole('battery', { entityId: 'sensor.ht_b' }, dev('ht', se), { 'sensor.ht_b': { state: 'unknown', attributes: {} } }),
      { text: '—', available: false });

    // state, cover, climate
    const st = rl.readRole('state', { entityId: 'light.dm_light_0' }, dev('dm', dm), dmS);
    eq('state reads on', [st.on, st.available], [true, true]);
    const cv = [E('cover.c_cover_0')];
    const cvS = mk(cv, { 'cover.c_cover_0': { state: 'open', attributes: { current_position: 70 } } });
    const cvr = rl.resolveRoles(dev('c', cv), cvS, {});
    eq('a cover channel binds the cover role and reads its position',
      [cvr.channels[0].cover, rl.readRole('cover', cvr.channels[0].cover, dev('c', cv), cvS).value], [{ entityId: 'cover.c_cover_0' }, 70]);
    const cl = [E('climate.t_thermostat_0')];
    const clS = mk(cl, { 'climate.t_thermostat_0': { state: 'heat', attributes: { temperature: 21 } } });
    const clr = rl.resolveRoles(dev('t', cl), clS, {});
    eq('a climate channel reads its target temperature',
      rl.readRole('climate', clr.channels[0].climate, dev('t', cl), clS).value, 21);

    // update: the installable one, never the beta unless asked for
    const up = [E('update.u_beta_firmware'), E('update.u_firmware')];
    const upOn = { 'update.u_beta_firmware': { state: 'on', attributes: { latest_version: '2.0.0-beta1' } },
      'update.u_firmware': { state: 'on', attributes: { latest_version: '1.9.0', installed_version: '1.8.0' } } };
    eq('update binds the non-beta entity even when the beta one comes first',
      rl.resolveRoles(dev('u', up), upOn, {}).device.update, { entityId: 'update.u_firmware' });
    eq('and reads its new version', rl.readRole('update', { entityId: 'update.u_firmware' }, dev('u', up), upOn).text, '1.9.0');
    const upCur = { ...upOn, 'update.u_firmware': { state: 'off', attributes: {} } };
    eq('with the stable one current, update reads Up to date and the beta is ignored',
      [rl.resolveRoles(dev('u', up), upCur, {}).device.update, rl.readRole('update', { entityId: 'update.u_firmware' }, dev('u', up), upCur).text],
      [{ entityId: 'update.u_firmware' }, 'Up to date']);
    eq('include_beta_updates lets the beta one bind, as Needs attention counts it',
      rl.resolveRoles(dev('u', up), upCur, { include_beta_updates: true }).device.update, { entityId: 'update.u_beta_firmware' });
    eq('a device whose only update entity is beta has no update role',
      'update' in rl.resolveRoles(dev('u', [up[0]]), upOn, {}).device, false);

    // battery: the lowest, as Needs attention judges it
    const bt = [E('sensor.b_battery'), E('sensor.b_remote_battery')];
    const btS = { 'sensor.b_battery': { state: '80', attributes: { device_class: 'battery', unit_of_measurement: '%' } },
      'sensor.b_remote_battery': { state: '12', attributes: { device_class: 'battery', unit_of_measurement: '%' } } };
    eq('battery binds the lowest battery sensor', rl.resolveRoles(dev('b', bt), btS, {}).device.battery, { entityId: 'sensor.b_remote_battery' });
    ok('which is the one attention reports', att.batteryLevel(dev('b', bt), btS) === 12);

    // signal, input, a valve channel
    const sg = [E('sensor.s_rssi', { entity_category: 'diagnostic' })];
    const sgS = { 'sensor.s_rssi': { state: '-61', attributes: { device_class: 'signal_strength', unit_of_measurement: 'dBm' } } };
    eq('signal binds a diagnostic signal sensor and reads dBm',
      [rl.resolveRoles(dev('s', sg), sgS, {}).device.signal, rl.readRole('signal', { entityId: 'sensor.s_rssi' }, dev('s', sg), sgS).text],
      [{ entityId: 'sensor.s_rssi' }, '-61 dBm']);
    const ip = [E('binary_sensor.k_input_0'), E('binary_sensor.k_input_1')];
    const ipS = { 'binary_sensor.k_input_0': { state: 'on', attributes: {} }, 'binary_sensor.k_input_1': { state: 'off', attributes: {} } };
    const ipr = rl.resolveRoles(dev('k', ip), ipS, {});
    eq('an input-only device has one input role per channel, read as On / Off',
      [ipr.channels.map(c => c.input?.entityId), ipr.channels.map(c => rl.readRole('input', c.input, dev('k', ip), ipS).text)],
      [['binary_sensor.k_input_0', 'binary_sensor.k_input_1'], ['On', 'Off']]);
    const vl = [E('valve.w_valve_0')];
    const vlS = { 'valve.w_valve_0': { state: 'open', attributes: { current_position: 100 } } };
    const vlr = rl.resolveRoles(dev('w', vl), vlS, {});
    eq('a valve channel binds state and reads Open / Closed, on while open',
      [vlr.channels[0].state, rl.readRole('state', vlr.channels[0].state, dev('w', vl), vlS),
        rl.readRole('state', vlr.channels[0].state, dev('w', vl), { 'valve.w_valve_0': { state: 'closed', attributes: {} } }).text],
      [{ entityId: 'valve.w_valve_0' }, { text: 'Open', on: true, available: true }, 'Closed']);

    // climate carries the thermostat's own range and step
    const clRange = { 'climate.t_thermostat_0': { state: 'heat', attributes: { temperature: 21, min_temp: 7, max_temp: 35, target_temp_step: 1 } } };
    eq('a climate reading carries min_temp / max_temp / target_temp_step',
      rl.readRole('climate', { entityId: 'climate.t_thermostat_0' }, dev('t', cl), clRange),
      { text: '21', value: 21, available: true, min: 7, max: 35, step: 1 });
    eq('and none of them when the entity has none', Object.keys(rl.readRole('climate', clr.channels[0].climate, dev('t', cl), clS)), ['text', 'value', 'available']);

    // every fixture row
    const { devices: rows } = JSON.parse(readFileSync(join('scripts', 'fixtures', 'detection-devices.json'), 'utf8'));
    let n = 0; const bad = [];
    rows.forEach((row, i) => {
      const ents = row.entities.map(e => ({ entity_id: e.entity_id, domain: e.domain, state: 'on',
        attributes: e.attributes ?? {}, entity_category: e.entity_category }));
      const d = { device_id: 'f' + i, name: row.name, integration: row.integration, isShelly: true, entities: ents };
      const states = Object.fromEntries(ents.map(e => [e.entity_id, { state: 'on', attributes: e.attributes ?? {} }]));
      try {
        const r = rl.resolveRoles(d, states, {});
        if (r.channels.length !== chn.deviceChannels(d, states).length) bad.push(`${row.name}: length`);
        for (const [role, b] of Object.entries(r.device)) rl.readRole(role, b, d, states);
        r.channels.forEach(c => { for (const [role, b] of Object.entries(c)) rl.readRole(role, b, d, states); });
        n++;
      } catch (err) { bad.push(`${row.name}: ${err.message}`); }
    });
    ok('every fixture row resolves without throwing, and channels.length equals deviceChannels().length',
      bad.length === 0 && n === rows.length && n > 200, `${n}/${rows.length}; ${bad.join('; ')}`);
  }

  // ── designer validate ───────────────────────────────────────────────────────
  console.log('\ndesigner validate — validateDesign');
  {
    const row = (...children) => ({ type: 'row', children });
    const design = root => ({ root });
    const accepts = (name, d) => {
      const r = dv.validateDesign(d);
      ok(name, r.ok === true && r.design === d, r.ok ? '' : JSON.stringify(r.errors));
    };
    const paths = d => { const r = dv.validateDesign(d); return r.ok ? [] : r.errors.map(e => e.path); };
    const rejects = (name, d, path) => {
      const p = paths(d);
      ok(name, p.includes(path), `wanted ${JSON.stringify(path)}, got ${JSON.stringify(p)}`);
    };

    accepts('accepts a row', design(row({ type: 'spacer' })));
    accepts('accepts a column', design({ type: 'column', children: [{ type: 'spacer' }] }));
    accepts('accepts a grid', design({ type: 'grid', columns: 3, children: [{ type: 'spacer' }] }));
    accepts('accepts an each over channels', design(row({ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }] })));
    accepts('accepts text from a source', design(row({ type: 'text', source: 'name' })));
    accepts('accepts text with literal text', design(row({ type: 'text', text: 'Hi', style: { color: 'muted', size: 'l' } })));
    accepts('accepts an icon on a role', design(row({ type: 'icon', role: 'state', channel: 2 })));
    accepts('accepts a value on a fixed entity', design(row({ type: 'value', entity: 'sensor.x', unit: 'W' })));
    accepts('accepts a bar', design(row({ type: 'bar', role: 'power', min: 0, max: 100, orientation: 'vertical' })));
    accepts('accepts a badge', design(row({ type: 'badge', text: 'New' })));
    accepts('accepts a toggle on state', design(row({ type: 'toggle', role: 'state' })));
    accepts('accepts a toggle on input (a press)', design(row({ type: 'toggle', role: 'input' })));
    accepts('accepts own_only true', { own_only: true, root: row({ type: 'value', entity: 'sensor.x' }) });
    accepts('accepts own_only false', { own_only: false, root: row({ type: 'value', entity: 'sensor.x' }) });
    rejects('rejects own_only true on a design that names no entity', { own_only: true, root: row({ type: 'text', text: 'x' }) }, 'own_only');
    rejects('rejects own_only that is not a boolean', { own_only: 'yes', root: row({ type: 'spacer' }) }, 'own_only');
    rejects('rejects own_only written as 1', { own_only: 1, root: row({ type: 'spacer' }) }, 'own_only');
    accepts('accepts a toggle on input inside an each', design(row({ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'input' }] })));
    accepts('accepts a slider on brightness', design(row({ type: 'slider', role: 'brightness' })));
    accepts('accepts a full design',
      { name: 'x', applies_to: ['relay', 'dimmer'], root: row({ type: 'spacer', style: { grow: 4, gap: 32, padding: 0, align: 'center', justify: 'between' } }),
        states: [{ when: { role: 'battery', below: 20 }, style: { color: 'warn' } }, { when: { role: 'state', channel: 1, is: ['on', 'off'] }, style: { background: 'accent' } }] });

    // a design survives untouched
    const frozen = JSON.stringify(design(row({ type: 'spacer' })));
    const input = JSON.parse(frozen);
    dv.validateDesign(input);
    eq('validation does not mutate its input', JSON.stringify(input), frozen);

    rejects('not an object', 'nope', '');
    rejects('missing root', {}, 'root');
    rejects('unknown type', design(row({ type: 'bogus' })), 'root.children[0].type');
    rejects('a container with no children', design({ type: 'row' }), 'root.children');
    rejects('a leaf with children', design(row({ type: 'text', text: 'a', children: [] })), 'root.children[0].children');
    rejects('each without of: channels', design(row({ type: 'each', children: [{ type: 'spacer' }] })), 'root.children[0].of');
    rejects('each inside each', design(row({ type: 'each', of: 'channels', children: [{ type: 'each', of: 'channels', children: [{ type: 'spacer' }] }] })), 'root.children[0].children[0]');
    rejects('role not in the lists', design(row({ type: 'icon', role: 'bogus' })), 'root.children[0].role');
    rejects('channel on a device role', design(row({ type: 'value', role: 'battery', channel: 1 })), 'root.children[0].channel');
    rejects('channel not a positive integer', design(row({ type: 'value', role: 'power', channel: 0 })), 'root.children[0].channel');
    rejects('channel with a fraction', design(row({ type: 'value', role: 'power', channel: 1.5 })), 'root.children[0].channel');
    rejects('channel inside an each', design(row({ type: 'each', of: 'channels', children: [{ type: 'value', role: 'power', channel: 1 }] })), 'root.children[0].children[0].channel');
    rejects('both role and entity', design(row({ type: 'value', role: 'power', entity: 'sensor.x' })), 'root.children[0].entity');
    rejects('toggle on a role other than state or input: power', design(row({ type: 'toggle', role: 'power' })), 'root.children[0].role');
    rejects('toggle on a role other than state or input: brightness', design(row({ type: 'toggle', role: 'brightness' })), 'root.children[0].role');
    rejects('toggle on a device role', design(row({ type: 'toggle', role: 'battery' })), 'root.children[0].role');
    eq('the toggle rule names both roles it allows',
      (() => { const r = dv.validateDesign(design(row({ type: 'toggle', role: 'power' }))); return r.ok ? '' : r.errors[0].message; })(),
      'a toggle can only be bound to the state or input role');
    rejects('slider on a role other than brightness/cover/climate', design(row({ type: 'slider', role: 'state' })), 'root.children[0].role');
    rejects('value with neither role nor entity', design(row({ type: 'value' })), 'root.children[0]');
    rejects('bar with neither role nor entity', design(row({ type: 'bar' })), 'root.children[0]');
    rejects('icon with neither role nor entity', design(row({ type: 'icon' })), 'root.children[0]');
    rejects('text with neither source nor text', design(row({ type: 'text' })), 'root.children[0]');
    rejects('a style key outside DesignStyle', design(row({ type: 'spacer', style: { margin: 4 } })), 'root.children[0].style.margin');
    rejects('a colour that is neither a token nor a hex colour', design(row({ type: 'spacer', style: { color: 'red' } })), 'root.children[0].style.color');
    rejects('a number out of range', design(row({ type: 'spacer', style: { gap: 33 } })), 'root.children[0].style.gap');
    rejects('grow out of range', design(row({ type: 'spacer', style: { grow: 5 } })), 'root.children[0].style.grow');
    rejects('grid columns out of range', design({ type: 'grid', columns: 7, children: [{ type: 'spacer' }] }), 'root.columns');
    // the tile block: the tile's own look and how many grid cells it asks for
    accepts('accepts a tile block with every field at its limits',
      { root: row({ type: 'spacer' }), tile: { background: '#102030', accent: 'warn', radius: 32, padding: 0, min_height: 400, span: 4 } });
    accepts('accepts a tile block at the other limits', { root: row({ type: 'spacer' }), tile: { background: 'surface', accent: '#38D9C080', radius: 0, padding: 32, min_height: 0, span: 1 } });
    accepts('accepts an empty tile block', { root: row({ type: 'spacer' }), tile: {} });
    rejects('a tile block that is not an object', { root: row({ type: 'spacer' }), tile: 'big' }, 'tile');
    rejects('an unknown tile key', { root: row({ type: 'spacer' }), tile: { columns: 2 } }, 'tile.columns');
    eq('an unknown tile key is named, with the keys a tile has',
      (() => { const r = dv.validateDesign({ root: row({ type: 'spacer' }), tile: { gap: 4 } }); return r.ok ? '' : r.errors[0].message; })(),
      'unknown key "gap" on a tile; expected one of background, accent, radius, padding, min_height, span');
    rejects('a tile background that is not a colour', { root: row({ type: 'spacer' }), tile: { background: 'url(x)' } }, 'tile.background');
    rejects('a tile accent that is not a colour', { root: row({ type: 'spacer' }), tile: { accent: 'red' } }, 'tile.accent');
    for (const [k, bad] of [['radius', 33], ['radius', -1], ['padding', 33], ['min_height', 401], ['min_height', -1], ['radius', '8'], ['padding', NaN]]) {
      rejects(`tile ${k} ${JSON.stringify(bad)} is out of range`, { root: row({ type: 'spacer' }), tile: { [k]: bad } }, `tile.${k}`);
    }
    for (const bad of [0, 5, 1.5, '2', Infinity]) {
      rejects(`tile span ${String(bad)} is refused`, { root: row({ type: 'spacer' }), tile: { span: bad } }, 'tile.span');
    }

    rejects('applies_to entry not a profile', { root: row({ type: 'spacer' }), applies_to: ['relay', 'dimmer', 'toaster'] }, 'applies_to[2]');
    rejects('a state naming an unknown role', { root: row({ type: 'spacer' }), states: [{ when: { role: 'nope' }, style: {} }] }, 'states[0].when.role');
    rejects('a state with a bad style colour', { root: row({ type: 'spacer' }), states: [{ when: { role: 'state' }, style: { color: 'red' } }] }, 'states[0].style.color');

    // the look: hex colours, weight, an icon on a value
    {
      const colourIn = (key, v) => [design(row({ type: 'text', text: 'x', style: { [key]: v } })),
        { root: row({ type: 'spacer' }), states: [{ when: { role: 'state' }, style: { [key]: v } }] }];
      for (const v of ['#38d9c0', '#ABC', '#38d9c080']) {
        for (const key of ['color', 'background']) {
          const [onNode, inState] = colourIn(key, v);
          accepts(`${key}: ${v} validates on a node`, onNode);
          accepts(`${key}: ${v} validates in states[].style`, inState);
        }
      }
      for (const v of ['#12', '#12345', '#gggggg', 'red', 'rgb(1,2,3)', '#fff; background:url(x)', ' #fff', '38d9c0']) {
        for (const key of ['color', 'background']) {
          const [onNode, inState] = colourIn(key, v);
          const r1 = dv.validateDesign(onNode); const r2 = dv.validateDesign(inState);
          ok(`${key}: ${JSON.stringify(v)} is one error naming the key, on a node and in a state`,
            !r1.ok && r1.errors.length === 1 && r1.errors[0].path === `root.children[0].style.${key}`
            && !r2.ok && r2.errors.length === 1 && r2.errors[0].path === `states[0].style.${key}`,
            JSON.stringify([r1.errors, r2.errors]));
        }
      }
      const colourMsg = (() => { const r = dv.validateDesign(colourIn('color', 'red')[0]); return r.ok ? '' : r.errors[0].message; })();
      ok('the colour error names the tokens and a hex colour such as #38d9c0',
        colourMsg.includes('accent, text, muted, surface, warn, ok') && colourMsg.includes('or a hex colour such as #38d9c0'), colourMsg);
      ok('HEX_COLOR takes #rgb, #rrggbb and #rrggbbaa, any case, and nothing else',
        ['#abc', '#ABCDEF', '#38d9c080'].every(v => dv.HEX_COLOR.test(v)) && !['#abcd', '#abcde', 'abc', '#abc ', '#abc\n'].some(v => dv.HEX_COLOR.test(v)));
      ok('isDesignColor: tokens and hex colours only',
        dv.isDesignColor('accent') && dv.isDesignColor('#fff') && !dv.isDesignColor('red') && !dv.isDesignColor(3) && !dv.isDesignColor('constructor'));
      accepts('weight: bold validates', design(row({ type: 'text', text: 'x', style: { weight: 'bold' } })));
      accepts('weight: normal and medium validate, in a state too',
        { root: row({ type: 'text', text: 'x', style: { weight: 'normal' } }), states: [{ when: { role: 'state' }, style: { weight: 'medium' } }] });
      rejects('weight: 900 does not', design(row({ type: 'text', text: 'x', style: { weight: 900 } })), 'root.children[0].style.weight');
      accepts('icon: true on a value with a role validates', design(row({ type: 'value', role: 'power', icon: true })));
      accepts('icon: false on a value with a role validates', design(row({ type: 'value', role: 'power', icon: false })));
      rejects('icon on a text node does not', design(row({ type: 'text', text: 'x', icon: true })), 'root.children[0].icon');
      rejects('icon on an entity-bound value does not', design(row({ type: 'value', entity: 'sensor.x', icon: true })), 'root.children[0].icon');
      rejects('icon that is not a boolean does not', design(row({ type: 'value', role: 'power', icon: 'mdi:flash' })), 'root.children[0].icon');
    }

    // the look: toggle shapes and slider thickness
    {
      for (const shape of ['switch', 'button', 'pill']) {
        accepts(`shape: ${shape} validates on a toggle`, design(row({ type: 'toggle', role: 'state', shape })));
        for (const other of [{ type: 'slider', role: 'brightness' }, { type: 'value', role: 'power' }, { type: 'text', text: 'x' }, { type: 'badge', text: 'x' }]) {
          rejects(`shape: ${shape} on a ${other.type} does not`, design(row({ ...other, shape })), 'root.children[0].shape');
        }
        rejects(`shape: ${shape} on a row does not`, design({ type: 'row', shape, children: [{ type: 'spacer' }] }), 'root.shape');
      }
      for (const thickness of ['s', 'm', 'l']) {
        accepts(`thickness: ${thickness} validates on a slider`, design(row({ type: 'slider', role: 'brightness', thickness })));
        accepts(`thickness: ${thickness} validates on a vertical slider`, design(row({ type: 'slider', role: 'cover', orientation: 'vertical', thickness })));
        for (const other of [{ type: 'toggle', role: 'state' }, { type: 'bar', role: 'power' }, { type: 'value', role: 'power' }]) {
          rejects(`thickness: ${thickness} on a ${other.type} does not`, design(row({ ...other, thickness })), 'root.children[0].thickness');
        }
      }
      const msg = (n) => { const r = dv.validateDesign(design(row(n))); return r.ok ? '' : r.errors.map(e => `${e.path}: ${e.message}`).join(' | '); };
      const badShape = msg({ type: 'toggle', role: 'state', shape: 'round' });
      ok('an unknown shape is one error naming switch, button, pill', /^root\.children\[0\]\.shape: /.test(badShape)
        && badShape.includes('switch, button, pill') && !badShape.includes(' | '), badShape);
      const badThick = msg({ type: 'slider', role: 'brightness', thickness: 'xl' });
      ok('an unknown thickness is one error naming s, m, l', /^root\.children\[0\]\.thickness: /.test(badThick)
        && badThick.includes('s, m, l') && !badThick.includes(' | '), badThick);
      ok('a shape that is not text is an error too', /shape/.test(msg({ type: 'toggle', role: 'state', shape: 2 })));
      ok('a shape on a slider says it is a toggle\'s', /toggle/.test(msg({ type: 'slider', role: 'brightness', shape: 'pill' })));
      ok('a thickness on a toggle says it is a slider\'s', /slider/.test(msg({ type: 'toggle', role: 'state', thickness: 's' })));
      accepts('a shape on an entity-bound toggle validates', design(row({ type: 'toggle', entity: 'light.x', shape: 'pill' })));
    }

    // unknown keys are named, wherever they are
    rejects('an unknown key on a node', design(row({ type: 'bar', role: 'power', orientaton: 'vertical' })), 'root.children[0].orientaton');
    eq('and the error names the key',
      (() => { const r = dv.validateDesign(design(row({ type: 'text', text: 'x', bogus: 1 }))); return r.ok ? '' : r.errors[0].message.split(';')[0]; })(),
      'unknown key "bogus" on a node');
    rejects('an unknown key at the top level', { root: row({ type: 'spacer' }), aplies_to: ['relay'] }, 'aplies_to');
    rejects('an unknown key on a state', { root: row({ type: 'spacer' }), states: [{ when: { role: 'state' }, style: {}, colour: 'warn' }] }, 'states[0].colour');
    rejects('an unknown key on a when', { root: row({ type: 'spacer' }), states: [{ when: { role: 'state', equals: 'on' }, style: {} }] }, 'states[0].when.equals');
    // controls that drive nothing, or the wrong thing
    rejects('a toggle with neither role nor entity', design(row({ type: 'toggle' })), 'root.children[0]');
    rejects('a slider with neither role nor entity', design(row({ type: 'slider' })), 'root.children[0]');
    rejects('a slider with an entity', design(row({ type: 'slider', entity: 'light.x' })), 'root.children[0].entity');
    rejects('min equal to max', design(row({ type: 'bar', role: 'power', min: 10, max: 10 })), 'root.children[0].max');
    rejects('min above max', design(row({ type: 'slider', role: 'climate', min: 30, max: 5 })), 'root.children[0].max');
    accepts('min below max', design(row({ type: 'bar', role: 'power', min: -5, max: 5 })));
    for (const d of dv.TOGGLE_ENTITY_DOMAINS) accepts(`a toggle may switch a fixed ${d} entity`, design(row({ type: 'toggle', entity: `${d}.x` })));
    rejects('a toggle on a fixed cover entity', design(row({ type: 'toggle', entity: 'cover.x' })), 'root.children[0].entity');
    rejects('a toggle on a fixed climate entity', design(row({ type: 'toggle', entity: 'climate.x' })), 'root.children[0].entity');
    rejects('a toggle on a fixed sensor entity', design(row({ type: 'toggle', entity: 'sensor.x' })), 'root.children[0].entity');
    accepts('an empty applies_to is valid', { applies_to: [], root: row({ type: 'spacer' }) });

    // depth: the root is level 1, so twelve levels pass and a thirteenth fails
    const nest = levels => { let n = { type: 'spacer' }; for (let i = 1; i < levels; i++) n = row(n); return n; };
    ok('twelve levels deep is accepted', dv.validateDesign(design(nest(12))).ok === true);
    const deep = paths(design(nest(13)));
    ok('thirteen levels deep is refused at the thirteenth', deep.length === 1 && deep[0].split('.children').length === 13, JSON.stringify(deep));
    eq('a 10,000-deep nesting stops the walk', paths(design(nest(10000))).length, 1);

    // node count
    const wide = n => ({ type: 'row', children: Array.from({ length: n - 1 }, () => ({ type: 'spacer' })) });
    ok('200 nodes are accepted', dv.validateDesign(design(wide(200))).ok === true);
    eq('201 nodes are refused, once', paths(design(wide(201))), ['root.children[199]']);
    eq('a million siblings are refused without walking them', paths(design(wide(1000000))).length, 1);

    // never throws, and the error list is capped
    const cyc = { type: 'row' }; cyc.children = [cyc];
    const cycd = { root: cyc };
    const garbage = [null, undefined, 'x', 42, true, [], [1, 2], () => 1, cycd, { root: null }, { root: 'x' },
      { root: { type: 'row', children: 'no' } }, { root: { type: 'row', children: [null, 5, 'x', []] } },
      { root: row({ type: 'spacer' }), states: 'x', applies_to: 'y' },
      { get root() { throw new Error('boom'); } }];
    const threw = [];
    for (const g of garbage) { try { const r = dv.validateDesign(g); if (r.ok === undefined) threw.push('shape'); } catch (e) { threw.push(String(e)); } }
    ok('never throws on null, a string, an array, a cyclic object', threw.length === 0, threw.join('; '));
    ok('a cyclic object ends in errors, not a hang', dv.validateDesign(cycd).ok === false);
    const bad = design(row(...Array.from({ length: 150 }, () => ({ type: 'bogus' }))));
    eq('the error list is capped', paths(bad).length, dv.MAX_DESIGN_ERRORS);

    // a canvas: parts placed on a 12-column grid of square cells
    {
      const at = (x, y, w, h) => ({ x, y, w, h });
      const cv = (...children) => ({ root: { type: 'canvas', children } });
      const msgs = d => { const r = dv.validateDesign(d); return r.ok ? [] : r.errors.map(e => `${e.path}: ${e.message}`); };
      eq('the canvas numbers: 12 columns, at most 48 rows, 4 rows when empty',
        [dv.CANVAS_COLUMNS, dv.CANVAS_MAX_ROWS, dv.CANVAS_EMPTY_ROWS], [12, 48, 4]);
      const dimmer = cv(
        { type: 'text', source: 'name', at: at(1, 1, 9, 2) },
        { type: 'toggle', role: 'state', at: at(10, 1, 3, 2) },
        { type: 'slider', role: 'brightness', at: at(1, 3, 12, 2) },
        { type: 'value', role: 'power', at: at(1, 5, 5, 2) });
      accepts('accepts a canvas root whose parts each have at', dimmer);
      const json = JSON.stringify(dimmer);
      eq('a canvas design round-trips through JSON unchanged and still validates',
        [JSON.stringify(JSON.parse(json)) === json, dv.validateDesign(JSON.parse(json)).ok], [true, true]);
      accepts('accepts an empty canvas', cv());
      accepts('accepts a canvas filled to its last cell', cv({ type: 'badge', text: 'x', at: at(1, 1, 12, 48) }));
      accepts('accepts padding and background on a canvas', { root: { type: 'canvas', style: { padding: 8, background: 'surface' }, children: [] } });
      accepts('accepts a row, a grid and a Per channel block placed on a canvas, their insides without at', cv(
        { type: 'row', at: at(1, 1, 6, 4), children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
        { type: 'grid', columns: 2, at: at(7, 1, 6, 4), children: [{ type: 'value', role: 'power' }, { type: 'badge', text: 'x' }] },
        { type: 'each', of: 'channels', at: at(1, 5, 12, 4), children: [{ type: 'toggle', role: 'state' }] }));
      accepts('parts that touch edge to edge do not overlap', cv(
        { type: 'text', text: 'a', at: at(1, 1, 6, 2) }, { type: 'text', text: 'b', at: at(7, 1, 6, 2) }, { type: 'text', text: 'c', at: at(1, 3, 12, 1) }));

      // at from YAML the designer never writes
      rejects('a fraction in at', cv({ type: 'text', text: 'x', at: at(1.5, 1, 2, 2) }), 'root.children[0].at.x');
      rejects('a string in at', cv({ type: 'text', text: 'x', at: at(1, '1', 2, 2) }), 'root.children[0].at.y');
      rejects('a zero width', cv({ type: 'text', text: 'x', at: at(1, 1, 0, 2) }), 'root.children[0].at.w');
      rejects('a zero height', cv({ type: 'text', text: 'x', at: at(1, 1, 2, 0) }), 'root.children[0].at.h');
      rejects('column 0', cv({ type: 'text', text: 'x', at: at(0, 1, 2, 2) }), 'root.children[0].at.x');
      rejects('column 13', cv({ type: 'text', text: 'x', at: at(13, 1, 1, 1) }), 'root.children[0].at.x');
      rejects('row 49', cv({ type: 'text', text: 'x', at: at(1, 49, 1, 1) }), 'root.children[0].at.y');
      rejects('x + w past 13: column 10, 4 wide', cv({ type: 'text', text: 'x', at: at(10, 1, 4, 2) }), 'root.children[0].at.w');
      rejects('y + h past 49: row 47, 3 high', cv({ type: 'text', text: 'x', at: at(1, 47, 2, 3) }), 'root.children[0].at.h');
      rejects('NaN and Infinity', cv({ type: 'text', text: 'x', at: at(NaN, 1, Infinity, 2) }), 'root.children[0].at.w');
      rejects('a missing number in at', cv({ type: 'text', text: 'x', at: { x: 1, y: 1, w: 2 } }), 'root.children[0].at.h');
      rejects('an unknown key in at, by name', cv({ type: 'text', text: 'x', at: { ...at(1, 1, 2, 2), z: 1 } }), 'root.children[0].at.z');
      rejects('at that is not an object', cv({ type: 'text', text: 'x', at: '1 1 2 2' }), 'root.children[0].at');
      rejects('a canvas child without at', cv({ type: 'text', text: 'x' }), 'root.children[0]');
      rejects('at on a part in a row', design(row({ type: 'text', text: 'x', at: at(1, 1, 2, 2) })), 'root.children[0].at');
      rejects('at on a part inside a row that sits on a canvas', cv({ type: 'row', at: at(1, 1, 6, 2), children: [{ type: 'text', text: 'x', at: at(1, 1, 2, 2) }] }),
        'root.children[0].children[0].at');
      rejects('at on the canvas itself', { root: { type: 'canvas', at: at(1, 1, 2, 2), children: [] } }, 'root.at');
      rejects('at on a root that is not a canvas', { root: { type: 'text', text: 'x', at: at(1, 1, 2, 2) } }, 'root.at');
      rejects('a canvas inside a row', design(row({ type: 'canvas', children: [] })), 'root.children[0]');
      rejects('a canvas on a canvas', cv({ type: 'canvas', at: at(1, 1, 4, 4), children: [] }), 'root.children[0]');
      rejects('a canvas with no children list', { root: { type: 'canvas' } }, 'root.children');
      rejects('a Space on a canvas', cv({ type: 'spacer', at: at(1, 1, 2, 2) }), 'root.children[0]');
      for (const k of ['gap', 'align', 'justify']) {
        const v = k === 'gap' ? 4 : 'center';
        rejects(`${k} on a canvas, by name`, { root: { type: 'canvas', style: { [k]: v }, children: [] } }, `root.style.${k}`);
      }
      const two = msgs(cv({ type: 'text', text: 'a', at: at(1, 1, 6, 2) }, { type: 'toggle', role: 'state', at: at(6, 2, 3, 2) }));
      ok('two parts on one cell: one error at the second, naming the first', two.length === 1
        && two[0].startsWith('root.children[1].at: ') && two[0].includes('root.children[0]'), JSON.stringify(two));
      const three = msgs(cv({ type: 'text', text: 'a', at: at(1, 1, 12, 2) }, { type: 'text', text: 'b', at: at(3, 2, 2, 2) }, { type: 'text', text: 'c', at: at(5, 1, 2, 1) }));
      ok('every overlapping pair is named', three.length === 2 && three.some(m => m.startsWith('root.children[1].at: ') && m.includes('root.children[0]'))
        && three.some(m => m.startsWith('root.children[2].at: ') && m.includes('root.children[0]')), JSON.stringify(three));
      eq('an out-of-bounds part is not also reported as overlapping',
        msgs(cv({ type: 'text', text: 'a', at: at(1, 1, 12, 2) }, { type: 'text', text: 'b', at: at(12, 1, 2, 1) })).length, 1);
      const sentences = [
        ...msgs(cv({ type: 'text', text: 'x', at: at(10, 1, 4, 2) })), ...msgs(cv({ type: 'text', text: 'x' })),
        ...msgs(design(row({ type: 'canvas', children: [] }))), ...msgs(cv({ type: 'spacer', at: at(1, 1, 1, 1) })),
        ...msgs({ root: { type: 'canvas', style: { gap: 4 }, children: [] } }), ...msgs(design(row({ type: 'text', text: 'x', at: at(1, 1, 1, 1) }))),
      ];
      ok('every canvas message is a plain sentence with no braces or code', sentences.length === 6
        && sentences.every(m => !/[{}]/.test(m.split(': ').slice(1).join(': '))), JSON.stringify(sentences));
      ok('atInBounds: inside the 12 columns and 48 rows, whole numbers only',
        dv.atInBounds(at(1, 1, 12, 48)) && dv.atInBounds(at(12, 48, 1, 1)) && !dv.atInBounds(at(12, 1, 2, 1))
        && !dv.atInBounds(at(1, 48, 1, 2)) && !dv.atInBounds(at(0, 1, 1, 1)) && !dv.atInBounds(at(1, 1, 1.5, 1))
        && !dv.atInBounds({ x: 1, y: 1, w: 1 }) && !dv.atInBounds(null) && !dv.atInBounds('x') && !dv.atInBounds(at('1', 1, 1, 1)));
      ok('atOverlap: sharing a cell overlaps, touching an edge does not',
        dv.atOverlap(at(1, 1, 2, 2), at(2, 2, 2, 2)) && dv.atOverlap(at(1, 1, 12, 1), at(5, 1, 1, 1)) && dv.atOverlap(at(3, 3, 1, 1), at(1, 1, 4, 4))
        && !dv.atOverlap(at(1, 1, 2, 2), at(3, 1, 2, 2)) && !dv.atOverlap(at(1, 1, 2, 2), at(1, 3, 2, 2)));
      const typeMsg = d => { const r = dv.validateDesign(d); return r.ok ? '' : r.errors[0].message; };
      ok('an unknown type offers canvas at the root only, so a message below the root reads as before',
        typeMsg({ root: { type: 'bogus' } }).includes('each, canvas, text')
        && typeMsg(design(row({ type: 'bogus' }))).endsWith('expected one of row, column, grid, each, text, icon, value, bar, badge, toggle, slider, spacer'),
        JSON.stringify([typeMsg({ root: { type: 'bogus' } }), typeMsg(design(row({ type: 'bogus' })))]));
      eq('a leaf with children below the root reads as before; at the root it names canvas', [
        typeMsg(design(row({ type: 'text', text: 'x', children: [] }))),
        typeMsg({ root: { type: 'text', text: 'x', children: [] } }),
      ], [
        'text cannot have children; only row, column, grid and each can',
        'text cannot have children; only row, column, grid, each and canvas can',
      ]);
      const wideCv = { root: { type: 'canvas', children: Array.from({ length: 199 }, (_, i) => ({ type: 'badge', text: 'x', at: at(1 + (i % 12), 1 + Math.floor(i / 12), 1, 1) })) } };
      ok('a canvas of 199 one-cell parts (200 nodes) validates', dv.validateDesign(wideCv).ok === true);
    }

    // a config carrying designs passes through migrateConfig unchanged
    const withDesigns = { designs: { mine: { root: row({ type: 'spacer' }) } }, columns: 3 };
    ok('migrateConfig leaves a config with designs alone', h.migrateConfig(withDesigns) === withDesigns);
    ok('and designs is a known config key', h.CONFIG_KEYS.includes('designs'));
  }

  // ── designer compile ────────────────────────────────────────────────────────
  console.log('\ndesigner compile — compileDesign / compiledFor');
  {
    const textOnly = (t = 'Hi') => ({ root: { type: 'row', children: [{ type: 'text', text: t }] } });

    dc.clearCompileCache();
    const bad = dc.compileDesign({ root: { type: 'bogus' } });
    ok('an invalid design compiles to ok:false with its errors',
      bad.ok === false && bad.errors.length > 0 && bad.design === undefined && bad.usesRoles === false);

    dc.clearCompileCache();
    const a = textOnly();
    const c1 = dc.compiledFor(a);
    const c2 = dc.compiledFor(a);
    const s1 = dc.compileCacheStats();
    ok('the same design object hits the cache', c1 === c2 && s1.hits === 1 && s1.misses === 1 && s1.size === 1, JSON.stringify(s1));

    dc.clearCompileCache();
    dc.compiledFor(textOnly());
    const eqHit = dc.compiledFor(textOnly());
    const s2 = dc.compileCacheStats();
    ok('an equal design from a different object hits the cache', s2.hits === 1 && s2.misses === 1 && s2.size === 1 && eqHit.ok, JSON.stringify(s2));

    dc.clearCompileCache();
    const x = dc.compiledFor(textOnly('A'));
    const y = dc.compiledFor(textOnly('B'));
    const s3 = dc.compileCacheStats();
    ok('a changed design misses', x !== y && x.hash !== y.hash && s3.misses === 2 && s3.hits === 0 && s3.size === 2, JSON.stringify(s3));

    dc.clearCompileCache();
    const first = textOnly('d0');
    const firstCompiled = dc.compiledFor(first);
    for (let i = 1; i <= 64; i++) dc.compiledFor(textOnly('d' + i));
    eq('the cache holds at most 64', dc.compileCacheStats().size, 64);
    const before = dc.compileCacheStats();
    const again = dc.compiledFor(textOnly('d0'));
    ok('the 65th design evicts the first', again !== firstCompiled && dc.compileCacheStats().misses === before.misses + 1);

    ok('usesRoles is false for a text-only design', dc.compileDesign(textOnly()).usesRoles === false);
    ok('usesRoles is true when a node binds a role',
      dc.compileDesign({ root: { type: 'row', children: [{ type: 'toggle', role: 'state' }] } }).usesRoles === true);
    ok('usesRoles is false when only a state binds a role (such a design draws everywhere)',
      dc.compileDesign({ root: { type: 'row', children: [{ type: 'text', text: 'x' }] },
        states: [{ when: { role: 'battery', below: 20 }, style: { color: 'warn' } }] }).usesRoles === false);

    // never throws on what JSON cannot carry
    dc.clearCompileCache();
    const cyc = { type: 'row' }; cyc.children = [cyc];
    let cr, threw = '';
    try { cr = dc.compiledFor({ root: cyc }); dc.compileDesign({ root: cyc }); dc.compiledFor(undefined); dc.compiledFor(() => 1); } catch (e) { threw = String(e); }
    ok('a cyclic object compiles to ok:false and does not throw', threw === '' && cr.ok === false && cr.errors.length >= 1, threw);
    eq('and is not stored in the keyed cache', dc.compileCacheStats().size, 0);

    // an identity hit does not re-serialise
    dc.clearCompileCache();
    let calls = 0;
    const counted = { root: { type: 'row', children: [{ type: 'spacer' }] } };
    Object.defineProperty(counted, 'toJSON', { enumerable: false, value: () => { calls++; return { root: counted.root }; } });
    dc.compiledFor(counted); const afterFirst = calls;
    dc.compiledFor(counted); dc.compiledFor(counted);
    ok('an identity hit does not re-serialise', afterFirst === 1 && calls === 1, `calls=${calls}`);
  }

  // ── designer panel designs: the format ─────────────────────────────────────
  console.log('\ndesigner panel — panel designs: validateDesign / compileDesign');
  {
    const at = (x, y, w, h) => ({ x, y, w, h });
    const row = (...children) => ({ type: 'row', children });
    const errs = (d) => { const v = dv.validateDesign(d); return v.ok ? [] : v.errors.map(e => `${e.path}: ${e.message}`); };
    const SCREEN = { width: 464, height: 404 };
    const BL = {
      title: { kind: 'text', label: 'Nafn herbergis' },
      temperature: { kind: 'sensor', label: 'Hiti' },
      lights: { kind: 'light', label: 'Ljós', list: true },
      heating: { kind: 'heating', label: 'Gólfhiti', list: true },
      power: { kind: 'sensor', label: 'Afl', list: true },
    };
    const P = (children, extra = {}) => ({ name: 'Herbergi', panel: true, screen: SCREEN, blanks: BL, ...extra, root: { type: 'canvas', children } });
    const herbergi = P([
      { type: 'text', blank: 'title', at: at(1, 1, 6, 1) },
      { type: 'value', blank: 'temperature', digits: 1, at: at(7, 1, 2, 1) },
      { type: 'value', sum: 'power', unit: 'W', digits: 0, at: at(10, 1, 3, 1) },
      { type: 'each', of: 'lights', at: at(1, 2, 12, 6), children: [{ type: 'button', blank: 'item', dim: true }] },
      { type: 'each', of: 'heating', columns: 2, at: at(1, 8, 12, 2), children: [{ type: 'button', blank: 'item', look: 'heat' }] },
      { type: 'button', entity: 'scene.stofa_kvold', icon: 'mdi:weather-night', name: 'Kvöld', at: at(1, 10, 3, 1) },
      { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(4, 10, 5, 1) },
      { type: 'stepper', entity: 'climate.herbergi_ofn', at: at(9, 10, 4, 1) },
    ], { tile: { background: '#0d0f12', padding: 8 } });

    eq('the vocabulary: blank kinds, at most 40 blanks, names, item, the screen range, button domains', [
      dv.BLANK_KINDS, dv.MAX_BLANKS, dv.BLANK_NAME.source, dv.ITEM_BLANK, dv.SCREEN_MIN, dv.SCREEN_MAX, dv.BUTTON_DOMAINS, dv.MAX_LABEL_LENGTH,
    ], [
      ['light', 'switch', 'heating', 'climate', 'sensor', 'scene', 'text'], 40, '^[a-z][a-z0-9_]*$', 'item', 200, 4000,
      ['light', 'switch', 'input_boolean', 'fan', 'scene', 'climate', 'script'], 60,
    ]);
    eq('panelRows: round(12 × height / width), clamped 4–48 (10 on the 4" display, 9 under the header)', [
      dv.panelRows({ width: 464, height: 404 }), dv.panelRows({ width: 464, height: 348 }), dv.panelRows({ width: 200, height: 4000 }),
      dv.panelRows({ width: 4000, height: 200 }), dv.panelRows({ width: 800, height: 480 }),
    ], [10, 9, 48, 4, 7]);
    {
      const v = dv.validateDesign(herbergi);
      ok('a panel with blanks, a list block, a sum, buttons, a warm–cool slider and a stepper validates, as given', v.ok === true && v.design === herbergi, JSON.stringify(v.errors));
    }
    ok('…an empty panel canvas with no blanks validates', dv.validateDesign({ panel: true, screen: SCREEN, root: { type: 'canvas', children: [] } }).ok);
    ok('…free: true beside panel is allowed', dv.validateDesign({ ...P([]), free: true }).ok);

    // the design-level keys
    eq('panel must be true; screen is required with it; free cannot be false', [
      errs({ panel: 'já', screen: SCREEN, root: { type: 'canvas', children: [] } }),
      errs({ panel: true, root: { type: 'canvas', children: [] } }),
      errs({ ...P([]), free: false }),
    ], [
      ['panel: panel must be true; leave it out for a tile'],
      ['screen: a panel needs a screen: its width and height in px'],
      ['free: a panel is always free; leave free out or set it to true'],
    ]);
    eq('…each side of the screen a whole number 200–4000, unknown keys refused', [
      errs(P([], { screen: { width: 199, height: 4001 } })),
      errs(P([], { screen: { width: 464.5, height: '404' } })),
      errs(P([], { screen: { width: 464, height: 404, depth: 2 } })),
      errs(P([], { screen: [464, 404] })),
    ], [
      ['screen.width: width must be a whole number from 200 to 4000 (px)', 'screen.height: height must be a whole number from 200 to 4000 (px)'],
      ['screen.width: width must be a whole number from 200 to 4000 (px)', 'screen.height: height must be a whole number from 200 to 4000 (px)'],
      ['screen.depth: unknown key "depth" on a screen; expected one of width, height'],
      ['screen: screen must be an object with width and height, in px'],
    ]);
    eq('…screen and blanks without panel are refused by name, on a tile and a free tile', [
      errs({ screen: SCREEN, blanks: BL, root: row({ type: 'text', text: 'Stofa' }) }),
      errs({ free: true, screen: SCREEN, root: row({ type: 'text', text: 'Stofa' }) }),
    ], [
      ['screen: screen applies only to a panel (panel: true)', 'blanks: blanks apply only to a panel (panel: true)'],
      ['screen: screen applies only to a panel (panel: true)'],
    ]);
    eq('a panel follows the free rules, in a panel\'s words: no applies_to, own_only, states, roles, channels, source, icon part, info', errs(P([
      { type: 'value', role: 'temperature', at: at(1, 1, 2, 1) },
      { type: 'toggle', entity: 'switch.stofa_ljos', channel: 2, at: at(3, 1, 2, 1) },
      { type: 'text', source: 'name', at: at(5, 1, 2, 1) },
      { type: 'icon', role: 'state', at: at(7, 1, 1, 1) },
      { type: 'value', info: 'lights_on', at: at(8, 1, 2, 1) },
      { type: 'slider', role: 'brightness', at: at(1, 2, 6, 1) },
    ], { applies_to: ['relay'], own_only: true, states: [{ when: { role: 'state', is: 'on' }, style: { color: 'accent' } }] })), [
      'applies_to: a panel is drawn by the panel card, never on a device tile, so it has no applies_to',
      'own_only: a panel is drawn by the panel card, never on a device tile, so it has no own_only',
      'states: a panel has no states: a button\'s look gives it its colours',
      'root.children[0].role: value on a panel cannot read a role: a panel belongs to no device. Give it an entity or a blank instead',
      'root.children[1].channel: toggle on a panel has no channel: a panel belongs to no device',
      'root.children[2].source: text on a panel cannot show the device\'s name: a panel belongs to no device. Give it its own text or a blank',
      'root.children[3]: a panel cannot hold an icon: an icon reads a device\'s roles',
      'root.children[3].role: icon on a panel cannot read a role: a panel belongs to no device. Give it an entity or a blank instead',
      'root.children[4].info: info is not on a panel: house info counts the main card\'s devices, and the panel card discovers none',
      'root.children[5]: a slider on a panel needs of: brightness, color_temp, hue, saturation, white or speed, what it sets',
      'root.children[5].role: slider on a panel cannot read a role: a panel belongs to no device. Give it an entity or a blank instead',
    ]);
    eq('…a part needs something to read, in a panel\'s words', errs(P([
      { type: 'value', at: at(1, 1, 1, 1) }, { type: 'bar', at: at(2, 1, 1, 1) }, { type: 'toggle', at: at(3, 1, 1, 1) },
      { type: 'badge', at: at(4, 1, 1, 1) }, { type: 'text', at: at(5, 1, 1, 1) }, { type: 'button', at: at(6, 1, 1, 1) },
      { type: 'stepper', at: at(7, 1, 1, 1) }, { type: 'slider', of: 'brightness', at: at(8, 1, 1, 1) },
    ])), [
      'root.children[0]: value on a panel needs an entity, a blank or a sum to read',
      'root.children[1]: bar on a panel needs an entity or a blank to read',
      'root.children[2]: toggle on a panel needs an entity or a blank to switch',
      'root.children[3]: badge on a panel needs a text, an entity or a blank',
      'root.children[4]: text on a panel needs a text or a blank',
      'root.children[5]: button on a panel needs an entity or a blank to press',
      'root.children[6]: stepper on a panel needs an entity or a blank to set',
      'root.children[7]: slider on a panel needs an entity or a blank to drive',
    ]);
    eq('a panel\'s root is a canvas; a part reaching below the screen\'s last row is named', [
      errs({ panel: true, screen: SCREEN, root: row({ type: 'text', text: 'Stofa' }) }),
      errs(P([{ type: 'text', text: 'Stofa', at: at(1, 1, 12, 1) }, { type: 'button', entity: 'light.stofa_loft', at: at(1, 9, 4, 2) },
        { type: 'value', entity: 'sensor.stofa_hiti', at: at(5, 10, 2, 2) }, { type: 'each', of: 'lights', at: at(1, 12, 12, 2), children: [{ type: 'button', blank: 'item' }] }])),
      errs(P([{ type: 'button', entity: 'light.stofa_loft', at: at(1, 9, 4, 2) }], { screen: { width: 464, height: 348 } })),
    ], [
      ['root: a panel\'s root must be a canvas: the whole screen'],
      ['root.children[2].at: value reaches row 11; a 464 × 404 screen has 10 rows',
        'root.children[3].at: each reaches row 13; a 464 × 404 screen has 10 rows'],
      ['root.children[0].at: button reaches row 10; a 464 × 348 screen has 9 rows'],
    ]);
    eq('…of the tile block a panel takes background and padding only', errs(P([], { tile: { background: 'surface', padding: 4, accent: 'warn', radius: 8, span: 2 } })), [
      'tile.accent: a panel takes only background and padding from tile',
      'tile.radius: a panel takes only background and padding from tile',
      'tile.span: a panel takes only background and padding from tile',
    ]);

    // blanks
    {
      const many = {}; for (let i = 0; i < 41; i++) many['b' + i] = { kind: 'sensor' };
      const forty = {}; for (let i = 0; i < 40; i++) forty['b' + i] = { kind: 'sensor' };
      eq('blanks: at most 40; an object', [errs(P([], { blanks: many })), dv.validateDesign(P([], { blanks: forty })).ok, errs(P([], { blanks: ['title'] }))], [
        ['blanks: at most 40 blanks'], true, ['blanks: blanks must be an object: each blank\'s name, then its kind'],
      ]);
    }
    eq('…a name is a lower-case word, not item; kind from the list; label a capped string; list only true; unknown keys refused', errs(P([], { blanks: {
      Ljos: { kind: 'light' }, '1ljos': { kind: 'light' }, 'ljós': { kind: 'light' }, item: { kind: 'light' },
      a: { kind: 'lampi' }, b: {}, c: 'light', d: { kind: 'text', label: 7 }, e: { kind: 'text', label: 'x'.repeat(61) },
      f: { kind: 'light', list: false }, g: { kind: 'light', multi: true }, ok_2: { kind: 'scene', label: 'x'.repeat(60), list: true },
    } })), [
      'blanks.Ljos: a blank\'s name is a lower-case word: a letter, then letters, digits or _',
      'blanks.1ljos: a blank\'s name is a lower-case word: a letter, then letters, digits or _',
      'blanks.ljós: a blank\'s name is a lower-case word: a letter, then letters, digits or _',
      'blanks.item: item is the name a list block gives each of its items; call the blank something else',
      'blanks.a.kind: kind must be one of light, switch, heating, climate, sensor, scene, text',
      'blanks.b.kind: kind must be one of light, switch, heating, climate, sensor, scene, text',
      'blanks.c: a blank must be an object with a kind',
      'blanks.d.label: label must be a string',
      'blanks.e.label: label is at most 60 characters',
      'blanks.f.list: list must be true, or left out',
      'blanks.g.multi: unknown key "multi" on a blank; expected one of kind, label, list',
    ]);
    eq('a part\'s blank must be declared; item only inside a list block; a list blank only as each.of or sum; a non-list one not there', errs(P([
      { type: 'value', blank: 'raki', at: at(1, 1, 2, 1) },
      { type: 'button', blank: 'item', at: at(3, 1, 2, 1) },
      { type: 'button', blank: 'lights', at: at(5, 1, 2, 1) },
      { type: 'each', of: 'temperature', at: at(1, 2, 12, 2), children: [{ type: 'value', blank: 'item' }] },
      { type: 'value', sum: 'temperature', at: at(7, 1, 2, 1) },
      { type: 'value', sum: 'raki', at: at(9, 1, 2, 1) },
      { type: 'value', blank: 7, at: at(11, 1, 1, 1) },
      { type: 'each', of: 'gluggi', at: at(1, 4, 12, 2), children: [{ type: 'button', blank: 'item' }] },
      { type: 'value', sum: 'item', at: at(12, 1, 1, 1) },
    ])), [
      'root.children[0].blank: "raki" is not under blanks; declare it there first',
      'root.children[1].blank: blank: item is the item of a list block, so it goes only inside an each over a list blank',
      'root.children[2].blank: lights is a list: put the part in an each with of: lights and read blank: item',
      'root.children[3].of: temperature is not a list, so an each cannot repeat over it',
      'root.children[4].sum: sum adds up a list; temperature is not a list',
      'root.children[5].sum: "raki" is not under blanks; declare it there first',
      'root.children[6].blank: blank must be the name of a blank',
      'root.children[7].of: "gluggi" is not under blanks; declare it there first',
      'root.children[8].sum: sum adds up a list blank; item is one entity',
    ]);
    eq('…inside a list block blank: item reads its item, in a row too, beside a non-list blank', dv.validateDesign(P([
      { type: 'each', of: 'lights', at: at(1, 1, 12, 4), children: [row({ type: 'button', blank: 'item' }, { type: 'text', blank: 'title' }, { type: 'slider', of: 'brightness', blank: 'item' })] },
    ])).ok, true);
    eq('…a text blank only on a text or a badge, and a text reads only a text blank', errs(P([
      { type: 'value', blank: 'title', at: at(1, 1, 2, 1) },
      { type: 'text', blank: 'temperature', at: at(3, 1, 2, 1) },
      { type: 'badge', blank: 'title', at: at(5, 1, 2, 1) },
      { type: 'badge', blank: 'temperature', text: 'Hiti', at: at(7, 1, 2, 1) },
      { type: 'each', of: 'lights', at: at(1, 2, 12, 2), children: [{ type: 'text', blank: 'item' }] },
    ])), [
      'root.children[0].blank: title is a text blank, words a display fills in; only a text or a badge can show it',
      'root.children[1].blank: a text shows words, so it reads a text blank; temperature is a sensor blank',
      'root.children[4].children[0].blank: a text shows words, so it reads a text blank; lights is a light blank',
    ]);
    eq('exactly one of entity, blank and sum; a Label\'s text beside an entity or a blank stays valid', errs(P([
      { type: 'value', entity: 'sensor.stofa_hiti', blank: 'temperature', at: at(1, 1, 2, 1) },
      { type: 'value', entity: 'sensor.stofa_afl', sum: 'power', at: at(3, 1, 2, 1) },
      { type: 'value', blank: 'temperature', sum: 'power', at: at(5, 1, 2, 1) },
      { type: 'badge', entity: 'sensor.stofa_hiti', text: 'Hiti', at: at(7, 1, 2, 1) },
    ])), [
      'root.children[0].blank: use either entity or blank, not both',
      'root.children[1].sum: use either entity or sum, not both',
      'root.children[2].sum: use either blank or sum, not both',
    ]);
    eq('sum and digits on a value only; digits a whole 0–2', errs(P([
      { type: 'bar', sum: 'power', at: at(1, 1, 2, 1) },
      { type: 'value', entity: 'sensor.stofa_hiti', digits: 3, at: at(3, 1, 2, 1) },
      { type: 'value', entity: 'sensor.stofa_hiti', digits: 1.5, at: at(5, 1, 2, 1) },
      { type: 'badge', entity: 'sensor.stofa_hiti', digits: 1, at: at(7, 1, 2, 1) },
    ])), [
      'root.children[0].sum: bar has no sum',
      'root.children[0]: bar on a panel needs an entity or a blank to read',
      'root.children[1].digits: digits must be a whole number from 0 to 2',
      'root.children[2].digits: digits must be a whole number from 0 to 2',
      'root.children[3].digits: badge has no digits',
    ]);
    eq('a list block: columns 1–6; no channels on a panel; no each inside an each; of must name a list', errs(P([
      { type: 'each', of: 'lights', columns: 7, at: at(1, 1, 12, 2), children: [{ type: 'button', blank: 'item' }] },
      { type: 'each', of: 'channels', at: at(1, 3, 12, 2), children: [{ type: 'button', entity: 'light.stofa_loft' }] },
      { type: 'each', of: 'lights', at: at(1, 5, 12, 2), children: [{ type: 'each', of: 'heating', children: [{ type: 'button', blank: 'item' }] }] },
      { type: 'each', at: at(1, 7, 12, 2), children: [{ type: 'button', entity: 'light.stofa_loft' }] },
    ])), [
      'root.children[0].columns: columns must be a whole number from 1 to 6',
      'root.children[1].of: a panel has no channels: an each on a panel repeats over a list blank (of: <name>)',
      'root.children[2].children[0]: each cannot be nested inside another each',
      'root.children[3].of: each on a panel needs of: the name of a list blank',
    ]);

    // the new parts
    eq('button, stepper and a slider with of validate on a free tile with a fixed entity', [
      dv.validateDesign({ free: true, root: row(
        { type: 'button', entity: 'light.stofa_loft', dim: true, icon: 'mdi:ceiling-light', name: 'Loft' },
        { type: 'button', entity: 'switch.stofa_golfhiti', look: 'heat', dim: false },
        { type: 'stepper', entity: 'climate.stofa_ofn' },
        { type: 'slider', of: 'brightness', entity: 'light.stofa_loft', min: 10, max: 90, thickness: 'l' },
        { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', orientation: 'vertical' },
      ) }).ok,
      dv.validateDesign({ free: true, root: { type: 'canvas', children: [{ type: 'button', entity: 'scene.stofa_kvold', at: at(1, 1, 3, 2) }] } }).ok,
    ], [true, true]);
    eq('…on a free tile they need an entity, and blank, sum, digits and a list block are refused by name', errs({ free: true, root: row(
      { type: 'button' }, { type: 'stepper' }, { type: 'slider', of: 'brightness' },
      { type: 'value', blank: 'temperature' }, { type: 'value', entity: 'sensor.stofa_hiti', sum: 'power', digits: 1 },
      { type: 'each', of: 'lights', columns: 2, children: [{ type: 'button', entity: 'light.stofa_loft' }] },
    ) }), [
      'root.children[0]: button on a free tile needs an entity to press',
      'root.children[1]: stepper on a free tile needs an entity to set',
      'root.children[2]: slider on a free tile needs an entity to drive',
      'root.children[3].blank: blank is for panels: a blank is what each display fills in. Give the part an entity',
      'root.children[4].sum: sum is for panels: it adds up the readings of a list blank',
      'root.children[4].digits: digits is for a value on a panel',
      'root.children[5].of: each needs of: channels',
      'root.children[5].columns: each has no columns',
      'root.children[5]: a free tile cannot hold an each: an each reads a device\'s roles',
    ]);
    eq('…on a device design button, stepper and a slider\'s of are refused by name', errs({ root: row(
      { type: 'button', entity: 'light.stofa_loft' }, { type: 'stepper', entity: 'climate.stofa_ofn' },
      { type: 'slider', role: 'brightness', of: 'brightness' }, { type: 'value', role: 'power', blank: 'power' },
    ) }), [
      'root.children[0]: button is for free tiles and panels: on a device tile a toggle switches the device',
      'root.children[1]: stepper is for free tiles and panels: on a device tile a slider with the climate role sets the thermostat',
      'root.children[2].of: of on a slider is for free tiles and panels: on a device tile a slider\'s role says what it drives',
      'root.children[3].blank: blank is for panels: a blank is what each display fills in. Give the part an entity',
    ]);
    eq('a button presses only its domains; a stepper sets a climate; a slider with of drives a light', errs({ free: true, root: row(
      { type: 'button', entity: 'cover.stofa_gardina' }, { type: 'button', entity: 'input_boolean.gestir' }, { type: 'button', entity: 'fan.badherbergi_vifta' },
      { type: 'stepper', entity: 'sensor.stofa_hiti' }, { type: 'slider', of: 'brightness', entity: 'switch.stofa_ljos' },
      { type: 'slider', of: 'color_temp', entity: 'fan.badherbergi_vifta' }, { type: 'slider', of: 'mettun', entity: 'light.stofa_loft' },
      { type: 'button', entity: 'stofa' },
    ) }), [
      'root.children[0].entity: a button cannot press "cover" entities; it can press light, switch, input_boolean, fan, scene, climate, script',
      'root.children[3].entity: a stepper sets a thermostat, so it reads a climate entity, not "sensor"',
      'root.children[4].entity: a slider sets a light\'s brightness, so it cannot drive "switch" entities',
      'root.children[5].entity: a slider sets a light\'s colour temperature, so it cannot drive "fan" entities',
      'root.children[6].of: of must be brightness, color_temp, hue, saturation, white or speed: what the slider sets',
      'root.children[7].entity: entity must be an entity id such as sensor.stofa_hiti',
    ]);
    eq('…a button\'s icon is an icon name and its name a capped string; look heat; dim a boolean; a value keeps a boolean icon', errs({ free: true, root: row(
      { type: 'button', entity: 'light.stofa_loft', icon: true }, { type: 'button', entity: 'light.stofa_loft', icon: 'url(x)' },
      { type: 'button', entity: 'light.stofa_loft', icon: '<b>mdi:lamp</b>' }, { type: 'button', entity: 'light.stofa_loft', icon: 'mdi:' + 'a'.repeat(70) },
      { type: 'button', entity: 'light.stofa_loft', name: 4 }, { type: 'button', entity: 'light.stofa_loft', name: 'x'.repeat(61) },
      { type: 'button', entity: 'light.stofa_loft', look: 'cool' }, { type: 'button', entity: 'light.stofa_loft', dim: 'já' },
      { type: 'value', entity: 'sensor.stofa_hiti', icon: 'mdi:lamp' }, { type: 'toggle', entity: 'light.stofa_loft', look: 'heat' },
      { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', min: 2700 },
    ) }), [
      'root.children[0].icon: icon on a button must be an icon name such as mdi:lamp',
      'root.children[1].icon: icon on a button must be an icon name such as mdi:lamp',
      'root.children[2].icon: icon on a button must be an icon name such as mdi:lamp',
      'root.children[3].icon: icon on a button must be an icon name such as mdi:lamp',
      'root.children[4].name: name must be a string',
      'root.children[5].name: name is at most 60 characters',
      'root.children[6].look: look must be heat, or left out',
      'root.children[7].dim: dim must be true or false',
      'root.children[8].icon: icon must be true or false',
      'root.children[9].look: toggle has no look',
      'root.children[10].min: a warm–cool slider runs over the light\'s own range, so it has no min',
    ]);

    // messages a design without the new keys gets are as they were
    eq('…a design without the new keys keeps its messages, word for word', [
      errs({ root: row({ type: 'bar', role: 'power', bogus: 1 }) }),
      errs({ root: row({ type: 'spacer' }), aplies_to: ['relay'] }),
      errs({ free: true, root: row({ type: 'flís' }) }),
      errs({ free: true, root: row({ type: 'slider', entity: 'light.stofa_loft' }) }),
    ], [
      ['root.children[0].bogus: unknown key "bogus" on a node; expected one of type, children, at, of, columns, role, channel, entity, source, text, unit, icon, shape, thickness, orientation, min, max, style, info, area, show, alert'],
      ['aplies_to: unknown key "aplies_to" on a design; expected one of name, applies_to, own_only, free, root, states, tile'],
      ['root.children[0].type: unknown node type "flís"; expected one of row, column, grid, each, text, icon, value, bar, badge, toggle, slider, spacer'],
      ['root.children[0]: a free tile cannot hold a slider: a slider reads a device\'s roles', 'root.children[0].entity: a slider needs a role (brightness, cover or climate), not an entity'],
    ]);
    ok('…a panel\'s own messages list the panel vocabulary', (() => {
      const m = errs(P([{ type: 'flís', at: at(1, 1, 1, 1) }, { type: 'value', entity: 'sensor.stofa_hiti', bogus: 1, at: at(2, 1, 1, 1) }], { pannel: 1 }));
      return m.length === 3 && m[0].endsWith('free, root, states, tile, panel, screen, blanks, pages') && m[1].endsWith('slider, spacer, button, stepper')
        && m[2].endsWith('info, area, show, alert, blank, sum, digits, dim, look, name, go, more, effect, data, cycle');
    })(), JSON.stringify(errs(P([{ type: 'flís', at: at(1, 1, 1, 1) }], { pannel: 1 }))));

    // compile
    {
      const c = dc.compileDesign(herbergi);
      eq('compile: a panel is free, carries panel, its rows and its blanks', [c.ok, c.free, c.panel, c.rows, c.blanks, c.usesRoles], [true, true, true, 10, BL, false]);
      const none = dc.compileDesign({ panel: true, screen: { width: 464, height: 348 }, root: { type: 'canvas', children: [] } });
      eq('…a panel with no blanks has blanks {}, rows from its screen', [none.panel, none.rows, none.blanks], [true, 9, {}]);
      const bad = dc.compileDesign(P([{ type: 'value', blank: 'raki', at: at(1, 1, 1, 1) }]));
      eq('…an invalid panel still says panel and free, never rows or blanks', [bad.ok, bad.free, bad.panel, bad.rows, bad.blanks], [false, true, true, undefined, undefined]);
      eq('…a device design and a free tile carry no panel, rows or blanks', [
        dc.compileDesign({ root: row({ type: 'toggle', role: 'state' }) }), dc.compileDesign({ free: true, root: row({ type: 'button', entity: 'light.stofa_loft' }) }),
      ].map(x => [x.ok, x.panel, x.rows, x.blanks, 'panel' in x, 'rows' in x, 'blanks' in x]), [
        [true, undefined, undefined, undefined, false, false, false], [true, undefined, undefined, undefined, false, false, false],
      ]);
      eq('…namedEntities lists the fixed entities only, never a blank or a sum', dc.namedEntities(herbergi), ['scene.stofa_kvold', 'light.stofa_loft', 'climate.herbergi_ofn']);
    }

    // nothing downstream throws on the new things (drawing them is for later)
    {
      let threw = '';
      try {
        xp.expandFree(dc.compileDesign(herbergi), {}, {});
        xp.expandFree(dc.compileDesign({ free: true, root: { type: 'canvas', children: [
          { type: 'button', entity: 'light.stofa_loft', at: at(1, 1, 3, 2) }, { type: 'stepper', entity: 'climate.stofa_ofn', at: at(4, 1, 3, 2) },
          { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(1, 3, 12, 1) }] } }), { 'light.stofa_loft': { state: 'on', attributes: {} } }, {});
        const cfgP = { designs: { herbergi, stofa: { name: 'Stofa', root: row({ type: 'toggle', role: 'state' }) } } };
        const privs = [{ id: 'herbergi', design: herbergi, updated: '2026-12-30T10:00:00Z' }];
        ush.myDesignRows(privs, cfgP); ush.dashboardRows(privs, cfgP);
        ush.devicesForDesign([], cfgP, herbergi); ush.designName(herbergi, 'herbergi'); ush.kindsLabel(herbergi.applies_to);
      } catch (e) { threw = String(e && e.stack || e); }
      ok('expandFree and the designer\'s lists take a panel design and the new parts without throwing', threw === '', threw);
    }
    {
      // Until the designer learns panels, it does not offer one, and nothing it writes places one.
      const bare = { name: 'Herbergi', panel: true, screen: SCREEN, root: { type: 'canvas', children: [] } };
      const stofa = { name: 'Stofa', root: row({ type: 'toggle', role: 'state' }) };
      const cfgP = { type: 'custom:ha-device-dashboard', designs: { herbergi: bare, stofa, brot: { ...bare, states: [] } } };
      const privs = [{ id: 'herbergi', design: bare, updated: '2026-12-30T10:00:00Z' }, { id: 'stofa', design: stofa, updated: '2026-12-30T10:00:00Z' }];
      eq('the designer\'s lists leave a panel out, valid or not, private and on the dashboard', [
        ush.myDesignRows(privs, cfgP).map(r => r.id), ush.dashboardRows(privs, cfgP).map(r => r.id),
      ], [['stofa'], ['stofa']]);
      const pm = { device_id: 'pm1', name: 'Eldhús', profile: 'relay', entities: [] };
      eq('…offers it no device, and reads it as belonging to none', [ush.devicesForDesign([pm], cfgP, bare).length, bm.isFree(bare)], [0, true]);
      eq('…and no config op places a panel on a rung, in special_tiles or under designs', [
        co.setUseOn(cfgP, 'herbergi', { kind: 'everywhere' }, true) === cfgP,
        co.setUseOn(cfgP, 'herbergi', { kind: 'device', id: 'pm1' }, true) === cfgP,
        co.setSpecial(cfgP, 'herbergi', true) === cfgP,
        co.setSpecial(cfgP, 'brot', true) === cfgP,
        co.publishDesign(cfgP, 'annad', bare) === cfgP,
        co.whyNotPublishable('annad', bare),
        co.setUseOn(cfgP, 'stofa', { kind: 'everywhere' }, true).design,
      ], [true, true, true, true, true, 'A panel is drawn by the panel card, not by this card.', 'stofa']);
      const placed = { ...cfgP, design: 'herbergi', special_tiles: [{ design: 'herbergi' }] };
      eq('…but takes one out of both, so a hand-written one can be undone', [
        co.setUseOn(placed, 'herbergi', { kind: 'everywhere' }, false).design, co.setSpecial(placed, 'herbergi', false).special_tiles,
      ], [undefined, undefined]);
    }
    {
      // blank names: no reserved word, no long name; names in messages cut to 40
      const ms = errs(P([], { blanks: { constructor: { kind: 'sensor' }, prototype: { kind: 'light', list: true }, ['a'.repeat(33)]: { kind: 'sensor' }, ['b'.repeat(32)]: { kind: 'sensor' } } }));
      eq('a blank cannot be called constructor or prototype, or be longer than 32', ms, [
        'blanks.constructor: a blank cannot be called constructor: that name is reserved',
        'blanks.prototype: a blank cannot be called prototype: that name is reserved',
        `blanks.${'a'.repeat(33)}: a blank's name is at most 32 characters`,
      ]);
      eq('…the limit is a constant', dv.MAX_BLANK_NAME, 32);
      const long = 'l' + 'x'.repeat(399);
      const longMsgs = errs(P([
        { type: 'button', blank: long, at: at(1, 1, 2, 1) },
        { type: 'each', of: long + 't', at: at(1, 2, 12, 2), children: [{ type: 'value', blank: 'item' }] },
        { type: 'value', sum: long + 't', at: at(3, 1, 2, 1) },
        { type: 'each', of: long, at: at(1, 4, 12, 2), children: [{ type: 'value', blank: 'item' }] },
      ], { blanks: { [long]: { kind: 'text', list: true }, [long + 't']: { kind: 'sensor' } } }));
      ok('…a long name in a message is cut to 40', longMsgs.length === 6 && longMsgs.every(m => m.length < 250 && !m.includes('x'.repeat(41))), JSON.stringify(longMsgs.map(m => m.length)));
      eq('of: item, and a sum that is not a string, each with its own message', errs(P([
        { type: 'each', of: 'item', at: at(1, 1, 12, 2), children: [{ type: 'button', entity: 'light.stofa_loft' }] },
        { type: 'value', sum: 7, at: at(1, 3, 2, 1) },
      ])), [
        'root.children[0].of: an each repeats over a list blank; item is one entity',
        'root.children[1].sum: sum must be the name of a list blank',
      ]);
      eq('panelRows never throws: anything that is not a finite number reads 4', [
        dv.panelRows({ width: Symbol('w'), height: 404 }), dv.panelRows({ width: { valueOf() { throw new Error('x'); } }, height: 404 }),
        dv.panelRows({ width: '464', height: '404' }), dv.panelRows(null), dv.panelRows(undefined), dv.panelRows({ width: 464, height: Infinity }),
        dv.panelRows({ width: 0, height: 404 }), dv.panelRows({ get width() { throw new Error('x'); }, height: 1 }),
      ], [4, 4, 4, 4, 4, 4, 4, 4]);
      const raw = P([], { blanks: { a: { kind: 'sensor', label: undefined }, b: undefined, c: { kind: 'light', list: true, label: 'Ljós' } } });
      const cb = dc.compileDesign(raw).blanks;
      eq('compile hands out a clean copy of blanks: own keys, no undefined entries', [cb, Object.keys(cb), cb === raw.blanks, cb.c === raw.blanks.c],
        [{ a: { kind: 'sensor' }, c: { kind: 'light', list: true, label: 'Ljós' } }, ['a', 'c'], false, false]);
    }
    {
      // Old against new: designs in the vocabulary before panels, and the errors
      // the validator gave each of them then. Every one reads the same today.
      const before = JSON.parse(readFileSync('scripts/fixtures/designs-before-panels.json', 'utf8'));
      const diffs = [];
      for (const { design: d, errors: want } of before.cases) {
        const r = dv.validateDesign(d);
        const got = r.ok ? null : r.errors.map(e => `${e.path}: ${e.message}`);
        if (JSON.stringify(got) !== JSON.stringify(want) || (r.ok && r.design !== d)) diffs.push(JSON.stringify({ d, got, want }).slice(0, 400));
      }
      ok(`${before.cases.length} designs from before panels validate as they did, message for message`, before.cases.length >= 300 && diffs.length === 0, diffs.slice(0, 3).join(' | '));
    }
    {
      // untrusted panels: odd values everywhere end in errors, never a throw
      const odd = [null, 7, 'x', [], [1], {}, { kind: null }, () => 1, true];
      const bad = [];
      for (const v of odd) {
        for (const d of [
          { panel: true, screen: v, root: { type: 'canvas', children: [] } },
          { panel: true, screen: SCREEN, blanks: v, root: { type: 'canvas', children: [{ type: 'value', blank: 'x', at: at(1, 1, 1, 1) }] } },
          { panel: true, screen: SCREEN, blanks: { x: v }, root: { type: 'canvas', children: [{ type: 'each', of: 'x', at: at(1, 1, 2, 2), children: [{ type: 'button', blank: 'item', icon: v, name: v, look: v, dim: v }] }] } },
          P([{ type: 'value', blank: v, sum: v, digits: v, at: at(1, 1, 1, 1) }, { type: 'each', of: v, columns: v, at: at(2, 1, 2, 2), children: [{ type: 'slider', of: v, blank: 'item' }] }]),
        ]) {
          try { const r = dv.validateDesign(d); dc.compileDesign(d); if (r.ok === undefined) bad.push('shape'); } catch (e) { bad.push(String(e)); }
        }
      }
      ok('odd values in a panel\'s screen, blanks and new keys end in errors, never a throw', bad.length === 0, bad.join('; '));
    }
    {
      // pages: a second screen of the same panel, a More box and a go button
      const PG = (pages, children = [], extra = {}) => P(children, { pages, ...extra });
      const back = { type: 'button', go: 'back', at: at(1, 1, 3, 2) };
      const eldhus = PG({
        meira: { title: 'Eldhús meira', root: { type: 'canvas', children: [
          { type: 'button', entity: 'script.eldhus_kaffi', name: 'Kaffi', at: at(1, 1, 4, 3) },
          { type: 'button', entity: 'light.eldhus_rond', effect: 'Regnbogi', at: at(5, 1, 4, 3) },
          { type: 'slider', of: 'hue', entity: 'light.eldhus_rond', at: at(1, 4, 12, 1) },
          { type: 'slider', of: 'white', entity: 'light.eldhus_rond', at: at(1, 5, 12, 1) },
          { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', at: at(1, 6, 12, 1) },
          { ...back, at: at(1, 9, 3, 2) },
        ] } },
      }, [
        { type: 'button', entity: 'light.eldhus_rond', more: 'meira', at: at(1, 1, 4, 3) },
        { type: 'each', of: 'lights', at: at(5, 1, 8, 3), children: [{ type: 'button', blank: 'item', dim: true, more: 'meira' }] },
        { type: 'button', go: 'meira', at: at(1, 9, 3, 2) },
      ]);
      eq('the page vocabulary: at most 12 pages, back, script a button domain', [dv.MAX_PANEL_PAGES, dv.PAGE_BACK, dv.BUTTON_DOMAINS.includes('script')], [12, 'back', true]);
      {
        const v = dv.validateDesign(eldhus);
        ok('a panel with a page: script, effect, hue, white and speed parts, a More box on a button and on a list block\'s button, go and back, validates as given',
          v.ok === true && v.design === eldhus, JSON.stringify(v.errors));
      }
      eq('pages: an object, names as blanks\' names, never back, at most 12; a page an object of title and root', [
        errs(PG([])), errs(PG({ Meira: { root: { type: 'canvas', children: [] } }, back: { root: { type: 'canvas', children: [] } },
          constructor: { root: { type: 'canvas', children: [] } }, ['p'.repeat(33)]: { root: { type: 'canvas', children: [] } } })),
        errs(PG(Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`s${i}`, { root: { type: 'canvas', children: [] } }])))),
        errs(PG({ a: 7, b: { title: 4, root: { type: 'canvas', children: [] } }, c: { title: 'x'.repeat(61), root: { type: 'canvas', children: [] } },
          d: {}, e: { root: { type: 'row', children: [{ type: 'spacer' }] } }, f: { root: { type: 'canvas', children: [] }, haus: 1 } })),
      ], [
        ['pages: pages must be an object: each page\'s name, then its root'],
        ['pages.Meira: a page\'s name is a lower-case word: a letter, then letters, digits or _',
          'pages.back: a page cannot be called back: go: back returns to the main page',
          'pages.constructor: a page cannot be called constructor: that name is reserved',
          `pages.${'p'.repeat(33)}: a page's name is at most 32 characters`],
        ['pages: at most 12 pages'],
        ['pages.a: a page must be an object with a root',
          'pages.b.title: title must be a string',
          'pages.c.title: title is at most 60 characters',
          'pages.d.root: a page needs a root: a canvas, the whole screen',
          'pages.e.root: a page\'s root must be a canvas: the whole screen',
          'pages.f.haus: unknown key "haus" on a page; expected one of title, root'],
      ]);
      eq('a page\'s root is walked as the main one: its parts, its rows, its overlaps', errs(PG({ meira: { root: { type: 'canvas', children: [
        { type: 'value', role: 'power', at: at(1, 1, 2, 1) }, { type: 'button', entity: 'light.eldhus_rond', at: at(1, 9, 3, 3) },
        { type: 'text', text: 'Eldhús', at: at(2, 1, 2, 1) }, { type: 'value', blank: 'raki', at: at(5, 1, 1, 1) },
      ] } } })), [
        'pages.meira.root.children[2].at: shares a cell with pages.meira.root.children[0]; two parts on a canvas cannot overlap',
        'pages.meira.root.children[0].role: value on a panel cannot read a role: a panel belongs to no device. Give it an entity or a blank instead',
        'pages.meira.root.children[1].at: button reaches row 11; a 464 × 404 screen has 10 rows',
        'pages.meira.root.children[3].blank: "raki" is not under blanks; declare it there first',
      ]);
      {
        const many = (n) => ({ type: 'canvas', children: Array.from({ length: n }, (_, i) => ({ type: 'text', text: 'x', at: at(1 + (i % 12), 1 + Math.floor(i / 12) % 10, 1, 1) })) });
        // 1 root + 99 parts + 1 page root + 99 parts = 200: fits; one more is the 201st.
        ok('the node cap counts the pages: 200 nodes over the root and a page fit', dv.validateDesign(PG({ a: { root: many(99) } }, many(99).children)).ok);
        eq('…the 201st, on the page, is refused there', errs(PG({ a: { root: many(100) } }, many(99).children)), ['pages.a.root.children[99]: more than 200 nodes']);
      }
      eq('pages on a tile and on a free tile are refused by name; so are go and more', [
        errs({ free: true, pages: { a: { root: { type: 'canvas', children: [] } } }, root: row({ type: 'button', entity: 'light.stofa_loft', more: 'a' }, { type: 'button', go: 'back' }) }),
        errs({ pages: {}, root: row({ type: 'spacer' }) }),
      ], [
        ['pages: pages apply only to a panel (panel: true)',
          'root.children[0].more: more is for panels: it opens another page of the panel',
          'root.children[1].go: go is for panels: it turns the panel to another of its pages',
          'root.children[1]: button on a free tile needs an entity to press'],
        ['pages: pages apply only to a panel (panel: true)'],
      ]);
      eq('go: a page or back, alone; more: a page, on a button that fills its box', errs(PG({ meira: { root: { type: 'canvas', children: [] } } }, [
        { type: 'button', go: 'kjallari', at: at(1, 1, 1, 1) }, { type: 'button', go: 7, at: at(2, 1, 1, 1) },
        { type: 'button', go: 'meira', entity: 'light.eldhus_rond', at: at(3, 1, 1, 1) }, { type: 'button', go: 'back', blank: 'temperature', at: at(4, 1, 1, 1) },
        { type: 'button', go: 'back', dim: true, look: 'heat', effect: 'Regnbogi', more: 'meira', at: at(5, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', more: 'kjallari' + 'x'.repeat(50), at: at(6, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', more: 4, at: at(7, 1, 1, 1) },
        { type: 'each', of: 'lights', at: at(1, 2, 12, 2), children: [{ type: 'button', blank: 'item', more: 'meira' }, { type: 'text', text: 'x' }] },
        { type: 'value', entity: 'sensor.eldhus_hiti', more: 'meira', go: 'back', at: at(8, 1, 1, 1) },
      ])), [
        'root.children[0].go: "kjallari" is not under pages; declare the page there first',
        'root.children[1].go: go must be the name of a page, or back',
        'root.children[2].go: use either entity or go, not both',
        'root.children[3].go: use either blank or go, not both',
        'root.children[4].dim: a button with go turns the page, so it has no dim',
        'root.children[4].look: a button with go turns the page, so it has no look',
        'root.children[4].effect: a button with go turns the page, so it has no effect',
        'root.children[4].more: a button with go turns the page, so it has no more',
        `root.children[5].more: ${JSON.stringify(('kjallari' + 'x'.repeat(50)).slice(0, 40))} is not under pages; declare the page there first`,
        'root.children[6].more: more must be the name of a page',
        'root.children[7].children[0].more: more goes on a button that fills its box: a part placed on the canvas, or the only part of an each',
        'root.children[8].more: value has no more',
        'root.children[8].go: value has no go',
      ]);
      eq('effect: a capped string, on a light, not with dim; script presses', errs(P([
        { type: 'button', entity: 'light.eldhus_rond', effect: 3, at: at(1, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', effect: '', at: at(2, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', effect: 'x'.repeat(61), at: at(3, 1, 1, 1) },
        { type: 'button', entity: 'switch.eldhus_kaffivel', effect: 'Regnbogi', at: at(4, 1, 1, 1) },
        { type: 'button', blank: 'temperature', effect: 'Regnbogi', at: at(5, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', effect: 'Regnbogi', dim: true, at: at(6, 1, 1, 1) },
        { type: 'each', of: 'lights', at: at(1, 2, 12, 2), children: [{ type: 'button', blank: 'item', effect: 'Regnbogi' }] },
        { type: 'button', entity: 'script.eldhus_kaffi', at: at(7, 1, 1, 1) },
        { type: 'toggle', entity: 'light.eldhus_rond', effect: 'Regnbogi', at: at(8, 1, 1, 1) },
      ])), [
        'root.children[0].effect: effect must be the name of one of the light\'s effects, at most 60 characters',
        'root.children[1].effect: effect must be the name of one of the light\'s effects, at most 60 characters',
        'root.children[2].effect: effect must be the name of one of the light\'s effects, at most 60 characters',
        'root.children[3].entity: an effect button sets a light\'s effect, so it cannot drive "switch" entities',
        'root.children[4].blank: an effect button sets a light\'s effect; temperature is a sensor blank',
        'root.children[5].dim: a button with an effect sets that effect, so it has no dim',
        'root.children[8].effect: toggle has no effect',
      ]);
      eq('data: a script button\'s own values, a flat map of at most 8 named texts, numbers and booleans; refused by name and path, and on a fixed entity that is not a script', errs(P([
        { type: 'button', entity: 'script.eldhus_timi', data: { hours: '1', n: 4, quiet: true, _a1: '' }, at: at(1, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', data: { hours: '1' }, at: at(2, 1, 1, 1) },
        { type: 'button', entity: 'script.eldhus_timi', data: ['1'], at: at(3, 1, 1, 1) },
        { type: 'button', entity: 'script.eldhus_timi', data: Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['k' + i, i])), at: at(4, 1, 1, 1) },
        { type: 'button', entity: 'script.eldhus_timi', data: { Hours: '1', ['x'.repeat(33)]: 1, '1a': 2 }, at: at(5, 1, 1, 1) },
        { type: 'button', entity: 'script.eldhus_timi', data: { a: null, b: { c: 1 }, d: [1], e: Infinity, f: 'x'.repeat(101), g: 'x'.repeat(100) }, at: at(6, 1, 1, 1) },
        { type: 'button', go: 'back', data: { hours: '1' }, at: at(7, 1, 1, 1) },
        { type: 'each', of: 'lights', at: at(1, 2, 12, 2), children: [{ type: 'button', blank: 'item', data: { hours: '4' } }] },
        { type: 'toggle', entity: 'script.eldhus_timi', data: { hours: '1' }, at: at(8, 1, 1, 1) },
        { type: 'button', entity: 'script.eldhus_timi', data: { ['__proto__']: 'x', constructor: 'y', prototype: 'z' }, at: at(9, 1, 1, 1) },
        { type: 'each', of: 'senur', at: at(1, 4, 12, 2), children: [{ type: 'button', blank: 'item', data: { hours: '4' } }] },
      ], { blanks: { ...BL, senur: { kind: 'scene', list: true } } })), [
        'root.children[1].data: button has no data here: data is what a script is given, so it goes on a button on a script',
        'root.children[2].data: data must be a map of names to values: what the script is given',
        'root.children[3].data: data holds at most 8 values',
        'root.children[4].data: "Hours" is not a name a script takes: lower-case letters, digits and _, at most 32 characters',
        `root.children[4].data: ${JSON.stringify('x'.repeat(33))} is not a name a script takes: lower-case letters, digits and _, at most 32 characters`,
        'root.children[4].data: "1a" is not a name a script takes: lower-case letters, digits and _, at most 32 characters',
        'root.children[5].data.a: a value in data must be text (at most 100 characters), a number or true / false',
        'root.children[5].data.b: a value in data must be text (at most 100 characters), a number or true / false',
        'root.children[5].data.d: a value in data must be text (at most 100 characters), a number or true / false',
        'root.children[5].data.e: a value in data must be text (at most 100 characters), a number or true / false',
        'root.children[5].data.f: a value in data must be text (at most 100 characters), a number or true / false',
        'root.children[6].data: button has no data here: data is what a script is given, so it goes on a button on a script',
        'root.children[7].children[0].blank: a button with data runs a script; lights is a light blank',
        'root.children[8].data: toggle has no data',
        'root.children[8].entity: a toggle cannot switch "script" entities; it can switch light, switch, fan, input_boolean, valve',
        'root.children[9].data: a value in data cannot be called __proto__: that name is reserved',
        'root.children[9].data: a value in data cannot be called constructor: that name is reserved',
        'root.children[9].data: a value in data cannot be called prototype: that name is reserved',
      ]);
      eq('…a free tile takes a script button with data', errs({ free: true, root: row({ type: 'button', entity: 'script.eldhus_timi', data: { hours: '4' } }) }), []);
      eq('cycle: true on a fan button; refused on another fixed domain, not a boolean, with dim, effect, data or go; a blank allowed', errs(P([
        { type: 'button', entity: 'fan.eldhus_vifta', cycle: true, at: at(1, 1, 1, 1) },
        { type: 'button', entity: 'light.eldhus_rond', cycle: true, at: at(2, 1, 1, 1) },
        { type: 'button', entity: 'fan.eldhus_vifta', cycle: 'yes', at: at(3, 1, 1, 1) },
        { type: 'button', entity: 'fan.eldhus_vifta', cycle: true, dim: true, data: { a: 1 }, at: at(4, 1, 1, 1) },
        { type: 'button', go: 'back', cycle: true, at: at(5, 1, 1, 1) },
        { type: 'button', entity: 'fan.eldhus_vifta', cycle: false, at: at(6, 1, 1, 1) },
        { type: 'each', of: 'lights', at: at(1, 2, 12, 2), children: [{ type: 'button', blank: 'item', cycle: true }] },
        { type: 'toggle', entity: 'fan.eldhus_vifta', cycle: true, at: at(7, 1, 1, 1) },
        { type: 'each', of: 'rofar', at: at(1, 4, 12, 2), children: [{ type: 'button', blank: 'item', cycle: true }] },
      ], { blanks: { ...BL, rofar: { kind: 'switch', list: true } } })), [
        'root.children[1].entity: a button with cycle steps a fan\'s speed, so it cannot drive "light" entities',
        'root.children[2].cycle: cycle must be true or false: true steps the fan\'s speed with each press',
        'root.children[3].dim: a button with cycle steps the fan\'s speed, so it has no dim',
        'root.children[3].data: a button with cycle steps the fan\'s speed, so it has no data',
        'root.children[4].cycle: a button with go turns the page, so it has no cycle',
        'root.children[6].children[0].blank: a button with cycle steps a fan\'s speed; lights is a light blank',
        'root.children[7].cycle: toggle has no cycle',
      ]);
      eq('…a free tile takes a fan cycle button', errs({ free: true, root: row({ type: 'button', entity: 'fan.eldhus_vifta', cycle: true }) }), []);
      eq('…a free tile takes a script button, an effect button and the new sliders on fixed entities', errs({ free: true, root: row(
        { type: 'button', entity: 'script.eldhus_kaffi' }, { type: 'button', entity: 'light.eldhus_rond', effect: 'Regnbogi' },
        { type: 'slider', of: 'hue', entity: 'light.eldhus_rond' }, { type: 'slider', of: 'white', entity: 'light.eldhus_rond' },
        { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta' },
      ) }), []);
      eq('the new sliders: hue and white drive a light, speed a fan, none takes min or max', errs({ free: true, root: row(
        { type: 'slider', of: 'hue', entity: 'fan.eldhus_vifta' }, { type: 'slider', of: 'white', entity: 'switch.eldhus_kaffivel' },
        { type: 'slider', of: 'speed', entity: 'light.eldhus_rond' }, { type: 'slider', of: 'hue', entity: 'light.eldhus_rond', min: 10 },
        { type: 'slider', of: 'white', entity: 'light.eldhus_rond', max: 50 }, { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', min: 20, max: 80 },
      ) }), [
        'root.children[0].entity: a slider sets a light\'s colour, so it cannot drive "fan" entities',
        'root.children[1].entity: a slider sets a light\'s white channel, so it cannot drive "switch" entities',
        'root.children[2].entity: a slider sets a fan\'s speed, so it cannot drive "light" entities',
        'root.children[3].min: a colour slider runs round the whole colour wheel, so it has no min',
        'root.children[4].max: a white slider runs from 0 to 100 %, so it has no max',
        'root.children[5].min: a speed slider runs over the fan\'s own steps, so it has no min',
        'root.children[5].max: a speed slider runs over the fan\'s own steps, so it has no max',
      ]);
      eq('…namedEntities reads the main root; a page\'s entities are read off its own root', [
        dc.namedEntities(eldhus), dc.namedEntities({ root: eldhus.pages.meira.root }),
      ], [['light.eldhus_rond'], ['script.eldhus_kaffi', 'light.eldhus_rond', 'fan.eldhus_vifta']]);
      {
        const odd = [null, 7, 'x', [], [1], {}, () => 1, true, { root: null }, { root: { type: 'canvas', children: null } }];
        const bad = [];
        for (const v of odd) {
          for (const d of [PG(v), PG({ a: v }), PG({ a: { title: v, root: v } }),
            P([{ type: 'button', entity: 'light.eldhus_rond', go: v, more: v, effect: v, at: at(1, 1, 1, 1) }], { pages: { a: { root: { type: 'canvas', children: [] } } } })]) {
            try { const r = dv.validateDesign(d); dc.compileDesign(d); if (r.ok === undefined) bad.push('shape'); } catch (e) { bad.push(String(e)); }
          }
        }
        ok('odd values in pages, go, more and effect end in errors, never a throw', bad.length === 0, bad.join('; '));
      }
    }
  }

  // ── designer render — colorValue ───────────────────────────────────────────
  console.log('\ndesigner render — colorValue');
  {
    eq('a token is its palette variable', drn.colorValue('accent'), 'var(--sc-accent)');
    eq('a hex colour is re-checked and lower-cased', drn.colorValue('#ABC'), '#abc');
    eq('an 8-digit hex keeps its alpha', drn.colorValue('#38D9C080'), '#38d9c080');
    eq('anything else is undefined', [drn.colorValue('red'), drn.colorValue('#fff; background:url(x)'), drn.colorValue(' #fff'),
      drn.colorValue('constructor'), drn.colorValue(undefined), drn.colorValue(7)], [undefined, undefined, undefined, undefined, undefined, undefined]);
    eq('the weight classes', drn.WEIGHT_CLASS, { normal: 'dz-w-normal', medium: 'dz-w-medium', bold: 'dz-w-bold' });
    eq('the shape classes (a switch is today\'s toggle, no class)', drn.SHAPE_CLASS, { switch: '', button: 'dz-t-button', pill: 'dz-t-pill' });
    eq('the thickness classes', drn.THICK_CLASS, { s: 'dz-th-s', m: 'dz-th-m', l: 'dz-th-l' });
  }

  // ── designer tile look — tileLook ──────────────────────────────────────────
  console.log('\ndesigner tile look — tileLook');
  {
    eq('no tile block is no look and one cell', tl.tileLook(undefined, 3), { style: {}, span: 1 });
    eq('an empty tile block is the same', tl.tileLook({}, 3), { style: {}, span: 1 });
    eq('background is the tile\'s --sc-tile-bg (hex lower-cased, a token its variable)',
      [tl.tileLook({ background: '#ABCDEF' }, 3).style, tl.tileLook({ background: 'surface' }, 3).style],
      [{ '--sc-tile-bg': '#abcdef' }, { '--sc-tile-bg': 'var(--sc-sensor-bg)' }]);
    eq('a 6-digit accent sets the accent, the graph line and a glow at 59',
      tl.tileLook({ accent: '#E0A030' }, 3).style,
      { '--sc-accent': '#e0a030', '--sc-graph-line': '#e0a030', '--sc-accent-glow': '#e0a03059' });
    eq('an 8-digit or 3-digit accent, or a token, sets no glow',
      [tl.tileLook({ accent: '#e0a03080' }, 3).style, tl.tileLook({ accent: '#abc' }, 3).style, tl.tileLook({ accent: 'warn' }, 3).style],
      [{ '--sc-accent': '#e0a03080', '--sc-graph-line': '#e0a03080' }, { '--sc-accent': '#abc', '--sc-graph-line': '#abc' },
        { '--sc-accent': 'var(--sc-offline-dot)', '--sc-graph-line': 'var(--sc-offline-dot)' }]);
    eq('the accent token leaves --sc-accent alone (it would name itself) but still sets the graph line',
      tl.tileLook({ accent: 'accent' }, 3).style, { '--sc-graph-line': 'var(--sc-accent)' });
    eq('radius, padding and min_height in px',
      tl.tileLook({ radius: 8, padding: 4, min_height: 120 }, 3).style, { '--tile-radius': '8px', padding: '4px', 'min-height': '120px' });
    eq('numbers are clamped again where they are drawn',
      [tl.tileLook({ radius: 99 }, 3).style, tl.tileLook({ padding: -5 }, 3).style, tl.tileLook({ min_height: 9999 }, 3).style],
      [{ '--tile-radius': '32px' }, { padding: '0px' }, { 'min-height': '400px' }]);
    eq('a colour or number that skipped the validator is never written',
      tl.tileLook({ background: 'red; x:y', accent: 'constructor', radius: 'big', padding: NaN, min_height: Infinity }, 3), { style: {}, span: 1 });
    eq('span 4 asks for 4 cells and gets the grid\'s columns: 3, 2, 1 and 0 columns',
      [3, 2, 1, 0].map(c => tl.tileLook({ span: 4 }, c).span), [3, 2, 1, 1]);
    eq('span 2 in a 4-column grid is 2; span is clamped to 1–4 and rounded',
      [tl.tileLook({ span: 2 }, 4).span, tl.tileLook({ span: 9 }, 6).span, tl.tileLook({ span: -3 }, 3).span, tl.tileLook({ span: 2.6 }, 4).span, tl.tileLook({ span: NaN }, 4).span],
      [2, 4, 1, 3, 1]);
    eq('span never adds to the style', tl.tileLook({ span: 2 }, 3).style, {});
  }

  // ── designer expand ─────────────────────────────────────────────────────────
  console.log('\ndesigner expand — expandDesign / shouldFallBack');
  {
    const E = (entity_id, extra = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: 'on', attributes: {}, ...extra });
    const dev = (name, entities, extra = {}) => ({ device_id: name, name, integration: 'shelly', isShelly: true, manufacturer: 'Shelly', entities, ...extra });
    const W = v => ({ state: String(v), attributes: { device_class: 'power', unit_of_measurement: 'W' } });
    const OFF = { state: 'off', attributes: {} };
    const ON = { state: 'on', attributes: {} };

    // a 1PM: one relay and its power
    const pm = dev('pm', [E('switch.pm_switch_0'), E('sensor.pm_switch_0_power')], { area: 'Eldhús', model: 'Shelly Plus 1PM' });
    const pmS = (relay = 'on', watts = 12.5) => ({ 'switch.pm_switch_0': { state: relay, attributes: {} }, 'sensor.pm_switch_0_power': W(watts) });
    // a 2PM: two relays, a power sensor each
    const p2 = dev('p2', [E('switch.p2_switch_0'), E('switch.p2_switch_1'), E('sensor.p2_switch_0_power'), E('sensor.p2_switch_1_power')]);
    const p2S = { 'switch.p2_switch_0': ON, 'switch.p2_switch_1': OFF, 'sensor.p2_switch_0_power': W(40), 'sensor.p2_switch_1_power': W(0) };
    // an i4: four inputs, nothing to switch
    const i4 = dev('i4', [0, 1, 2, 3].map(n => E(`binary_sensor.i4_input_${n}`)));
    const i4S = Object.fromEntries([0, 1, 2, 3].map(n => [`binary_sensor.i4_input_${n}`, OFF]));
    // an H&T: device roles only
    const ht = dev('ht', [E('sensor.ht_t'), E('sensor.ht_b')]);
    const htS = { 'sensor.ht_t': { state: '21.5', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } },
      'sensor.ht_b': { state: '88', attributes: { device_class: 'battery', unit_of_measurement: '%' } } };

    const ex = (design, device, states) => {
      const c = dc.compileDesign(design);
      return { c, x: xp.expandDesign(c, device, rl.resolveRoles(device, states, {}), states) };
    };
    const row = (...children) => ({ type: 'row', children });
    const relay = { root: row({ type: 'toggle', role: 'state' }, { type: 'value', role: 'power' }) };

    {
      const { x } = ex(relay, pm, pmS());
      const kids = x.root?.children ?? [];
      eq('a relay design on a 1PM yields one toggle and one value',
        [x.root?.type, kids.map(k => k.type), kids.map(k => k.entityId), kids[1]?.reading?.value, x.bound],
        ['row', ['toggle', 'value'], ['switch.pm_switch_0', 'sensor.pm_switch_0_power'], 12.5, 2]);
    }

    {
      const withIcon = ex({ root: row({ type: 'value', role: 'power', icon: true }, { type: 'value', role: 'power' }) }, pm, pmS()).x;
      eq('a value\'s icon is carried to its draw node, and absent where it was not set',
        (withIcon.root?.children ?? []).map(k => k.icon), [true, undefined]);
      ok('…the key is not present at all without it', !('icon' in (withIcon.root?.children?.[1] ?? { icon: 1 })));
    }

    {
      const kids = (design, device, states, opts) => {
        const c = dc.compileDesign(design);
        return xp.expandDesign(c, device, rl.resolveRoles(device, states, {}), states, opts).root?.children ?? [];
      };
      const shaped = kids({ root: row({ type: 'toggle', role: 'state', shape: 'button' }, { type: 'toggle', role: 'state', shape: 'pill' },
        { type: 'toggle', role: 'state', shape: 'switch' }, { type: 'toggle', role: 'state' }) }, pm, pmS());
      eq('a toggle\'s shape is carried to its draw node, and absent where it was not set',
        shaped.map(k => k.shape), ['button', 'pill', 'switch', undefined]);
      ok('…the key is not present at all without it', !('shape' in (shaped[3] ?? { shape: 1 })));
      eq('a pill carries the On / Off word for its reading; the other shapes carry no text',
        shaped.map(k => k.text), [undefined, 'On', undefined, undefined]);
      const IS = { on: 'Kveikt', off: 'Slökkt', open: 'Opið', closed: 'Lokað', online: 'Tengt', offline: 'Ótengt', upToDate: 'Nýjasta', update: 'Uppfærsla' };
      eq('…in the labels the card passes: Kveikt on, Slökkt off',
        [kids({ root: row({ type: 'toggle', role: 'state', shape: 'pill' }) }, pm, pmS('on'), { labels: IS })[0]?.text,
          kids({ root: row({ type: 'toggle', role: 'state', shape: 'pill' }) }, pm, pmS('off'), { labels: IS })[0]?.text], ['Kveikt', 'Slökkt']);
      const i4on = Object.fromEntries([0, 1, 2, 3].map(n => [`binary_sensor.i4_input_${n}`, ON]));
      eq('an input pill is momentary: it reads Off even while its input is on',
        kids({ root: row({ type: 'toggle', role: 'input', shape: 'pill' }) }, i4, i4on)[0]?.text, 'Off');
      const sl = kids({ root: row({ type: 'slider', role: 'brightness', thickness: 'l' }, { type: 'slider', role: 'brightness' }) },
        dev('dl', [E('light.dl_0')]), { 'light.dl_0': { state: 'on', attributes: { brightness: 128, supported_color_modes: ['brightness'] } } });
      eq('a slider\'s thickness is carried, and absent where it was not set', sl.map(k => k.thickness), ['l', undefined]);
      ok('…the key is not present at all without it', sl.length === 2 && !('thickness' in sl[1]), JSON.stringify(sl));
    }

    {
      const perChannel = { root: row({ type: 'each', of: 'channels', children: [{ type: 'icon', role: 'state' }, { type: 'icon', role: 'input' }] }) };
      const two = ex(perChannel, p2, p2S).x;
      const four = ex(perChannel, i4, i4S).x;
      const shape = x => (x.root?.children ?? []).map(g => [g.type, ...(g.children ?? []).map(k => k.entityId)]);
      eq('each yields one group per channel on a 2PM, four on an i4',
        [shape(two), shape(four), two.bound, four.bound],
        [[['column', 'switch.p2_switch_0'], ['column', 'switch.p2_switch_1']],
          [0, 1, 2, 3].map(n => ['column', `binary_sensor.i4_input_${n}`]), 2, 4]);
      const atRoot = { root: { type: 'each', of: 'channels', children: [{ type: 'icon', role: 'state' }] } };
      eq('an each at the root yields a column of groups, or null when no channel draws',
        [ex(atRoot, p2, p2S).x.root?.type, ex(atRoot, p2, p2S).x.root?.children?.length, ex(atRoot, ht, htS).x.root], ['column', 2, null]);
    }

    {
      const press = { root: row({ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'input' }] }) };
      const { c, x } = ex(press, i4, i4S);
      eq('a toggle bound to input is kept on an i4, one per channel, and it does not fall back',
        [c.ok, (x.root?.children ?? []).map(g => g.children?.map(k => [k.type, k.role, k.entityId])), x.bound, xp.shouldFallBack(c, x, 'input')],
        [true, [0, 1, 2, 3].map(n => [['toggle', 'input', `binary_sensor.i4_input_${n}`]]), 4, false]);
    }

    {
      const { x } = ex({ root: row({ type: 'toggle', role: 'state' }, { type: 'value', role: 'battery' }) }, pm, pmS());
      eq('a role the device lacks drops its node', x.root?.children?.map(k => k.type), ['toggle']);
    }

    {
      const { x } = ex({ root: row({ type: 'value', role: 'power', channel: 3 }, { type: 'toggle', role: 'state', channel: 2 }) }, p2, p2S);
      eq('channel: 3 on a two-channel device drops the node',
        x.root?.children?.map(k => [k.type, k.entityId]), [['toggle', 'switch.p2_switch_1']]);
    }

    {
      const { x } = ex({ root: { type: 'column', children: [{ type: 'text', text: 'Hi' }, row({ type: 'value', role: 'power', channel: 3 })] } }, p2, p2S);
      eq('a row emptied by dropped children is itself dropped', x.root?.children?.map(k => k.type), ['text']);
    }

    const onStyle = { ...relay, states: [{ when: { role: 'state', is: 'on' }, style: { background: 'accent' } }] };
    {
      const on = ex(onStyle, pm, pmS('on')).x;
      const off = ex(onStyle, pm, pmS('off')).x;
      eq('a state with is: on applies its style only while on',
        [on.tileStyle, on.root?.children?.[0]?.style, on.root?.children?.[1]?.style, off.tileStyle, off.root?.children?.[0]?.style],
        [{ background: 'accent' }, { background: 'accent' }, {}, {}, {}]);
    }

    {
      const d = { root: row({ type: 'value', role: 'power' }),
        states: [{ when: { role: 'power', above: 10 }, style: { color: 'warn' } }, { when: { role: 'power', below: 5 }, style: { color: 'ok' } }] };
      const at = w => ex(d, pm, pmS('on', w)).x.tileStyle;
      eq('above and below compare the numeric reading',
        [at(12.5), at(3), at(7), at(10), at('unavailable')], [{ color: 'warn' }, { color: 'ok' }, {}, {}, {}]);
      const both = { root: row({ type: 'value', role: 'power' }), states: [{ when: { role: 'power', above: 5, below: 10 }, style: { color: 'warn' } }] };
      eq('a when with above and below needs both', [ex(both, pm, pmS('on', 7)).x.tileStyle, ex(both, pm, pmS('on', 12)).x.tileStyle], [{ color: 'warn' }, {}]);
    }

    {
      const d = { ...relay, states: [
        { when: { role: 'state', is: ['on', 'open'] }, style: { color: 'warn', size: 'l' } },
        { when: { role: 'power', above: 1 }, style: { color: 'ok' } },
        { when: { role: 'battery', below: 101 }, style: { color: 'muted' } }] };
      eq('a later matching state overrides an earlier one', ex(d, pm, pmS()).x.tileStyle, { color: 'ok', size: 'l' });
    }

    {
      const gone = ex(relay, ht, htS);
      eq('bound is 0 when nothing resolves, and shouldFallBack is true',
        [gone.x.bound, gone.x.root, xp.shouldFallBack(gone.c, gone.x, 'sensor')], [0, null, true]);
      const half = ex({ root: row({ type: 'text', text: 'Hi' }, { type: 'value', role: 'power' }) }, ht, htS);
      eq('a design whose only roles miss falls back even with text left to draw',
        [half.x.root?.children?.length, half.x.bound, xp.shouldFallBack(half.c, half.x, 'sensor')], [1, 0, true]);
      const fits = ex(relay, pm, pmS());
      ok('a design that binds does not fall back', xp.shouldFallBack(fits.c, fits.x, 'relay') === false);
    }

    {
      const { c, x } = ex({ ...relay, applies_to: ['dimmer'] }, pm, pmS());
      eq('applies_to: [dimmer] falls back on a relay',
        [xp.shouldFallBack(c, x, 'relay'), xp.shouldFallBack(c, x, 'dimmer')], [true, false]);
      const empty = ex({ ...relay, applies_to: [] }, pm, pmS());
      eq('an empty applies_to is no gate, like an absent one',
        [xp.excludedByAppliesTo(empty.c, 'relay'), xp.excludedByAppliesTo(empty.c, 'sensor'), xp.shouldFallBack(empty.c, empty.x, 'relay')],
        [false, false, false]);
    }

    {
      // `is` against online (no entity: on/off from the reading) and against unavailable
      const d = { root: row({ type: 'badge', role: 'online' }, { type: 'value', role: 'power' }),
        states: [{ when: { role: 'online', is: 'off' }, style: { color: 'warn' } },
          { when: { role: 'power', is: 'unavailable' }, style: { color: 'muted' } },
          { when: { role: 'online', is: 'on' }, style: { background: 'surface' } }] };
      const up = ex(d, pm, pmS('on', 5)).x;
      const deadS = { 'switch.pm_switch_0': { state: 'unavailable', attributes: {} }, 'sensor.pm_switch_0_power': { state: 'unavailable', attributes: { device_class: 'power' } } };
      const down = ex(d, pm, deadS).x;
      eq('is: "on" / "off" on the online role follows reachability',
        [up.tileStyle, up.root?.children?.[0]?.text, down.tileStyle.color, down.root?.children?.[0]?.text, down.root?.children?.[0]?.style],
        [{ background: 'surface' }, 'Online', 'muted', 'Offline', { color: 'warn' }]);
      eq('is: "unavailable" matches the raw state even though the reading is —',
        [down.root?.children?.[1]?.style, down.root?.children?.[1]?.reading?.text, up.root?.children?.[1]?.style], [{ color: 'muted' }, '—', {}]);
    }

    {
      // translated words come in from the card; fixed entities use the same ones
      const IS = { on: 'Kveikt', off: 'Slökkt', open: 'Opið', closed: 'Lokað', online: 'Tengt', offline: 'Ótengt', upToDate: 'Nýjasta útgáfa', update: 'Uppfærsla' };
      const d = { root: row({ type: 'badge', role: 'state' }, { type: 'badge', role: 'online' }, { type: 'badge', entity: 'switch.pm_switch_0' }) };
      const c = dc.compileDesign(d);
      const x = xp.expandDesign(c, pm, rl.resolveRoles(pm, pmS('off'), {}), pmS('off'), { labels: IS });
      eq('a role and a fixed entity read in the labels the card passes, with the same word for one state',
        x.root?.children?.map(k => k.text), ['Slökkt', 'Tengt', 'Slökkt']);
      eq('and in English by default, On for a role and for a fixed entity alike',
        ex(d, pm, pmS('on')).x.root?.children?.map(k => k.text), ['On', 'Online', 'On']);
    }

    {
      // accessible names: the card's entity name, else the role and channel
      const d = { root: row({ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }, { type: 'bar', role: 'power' }, { type: 'value', role: 'power' }] }) };
      const c = dc.compileDesign(d);
      const named = xp.expandDesign(c, p2, rl.resolveRoles(p2, p2S, {}), p2S, { entityName: id => id === 'switch.p2_switch_1' ? 'Ketill' : undefined });
      const kids = (named.root?.children ?? []).map(g => g.children.map(k => k.label));
      eq('a toggle and a bar carry a label; a value does not',
        kids, [['state 1', 'power 1', undefined], ['Ketill', 'power 2', undefined]]);
    }

    {
      const t = { root: row({ type: 'text', text: 'Hello' }) };
      const a = ex(t, ht, htS); const b = ex(t, pm, pmS());
      eq('a text-only design never falls back',
        [xp.shouldFallBack(a.c, a.x, 'sensor'), xp.shouldFallBack(b.c, b.x, 'relay'), a.x.bound], [false, false, 0]);
    }

    {
      const outside = { 'sensor.outside': { state: '4.5', attributes: { unit_of_measurement: '°C' } } };
      const d = { root: row({ type: 'value', entity: 'sensor.outside' }, { type: 'toggle', entity: 'switch.pm_switch_0' }) };
      const { c, x } = ex(d, ht, { ...htS, ...outside, 'switch.pm_switch_0': ON });
      const [v, t] = x.root?.children ?? [];
      eq('a fixed entity is used as given, with no role',
        [v?.entityId, 'role' in (v ?? {}), v?.reading, t?.reading?.on, x.bound, xp.shouldFallBack(c, x, 'sensor')],
        ['sensor.outside', false, { text: '4.5 °C', value: 4.5, unit: '°C', available: true }, true, 0, false]);
      const missing = ex(d, ht, htS).x.root?.children?.[0];
      eq('a fixed entity missing from states is kept and draws —', [missing?.entityId, missing?.reading], ['sensor.outside', { text: '—', available: false }]);
    }

    {
      const { x } = ex(relay, pm, pmS('on', 'unavailable'));
      const v = x.root?.children?.[1];
      eq('an unavailable entity keeps its node with reading.available false',
        [v?.type, v?.entityId, v?.reading, x.bound], ['value', 'sensor.pm_switch_0_power', { text: '—', available: false }, 2]);
    }

    {
      const d = { root: row({ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }, { type: 'value', role: 'power' }] }),
        states: [{ when: { role: 'state', is: 'on' }, style: { background: 'accent' } },
          { when: { role: 'power', channel: 2, below: 1 }, style: { color: 'muted' } }] };
      const { x } = ex(d, p2, p2S);
      const [g1, g2] = x.root?.children ?? [{ children: [] }, { children: [] }];
      eq('a state style reaches only the leaf bound to its role, per channel, inside an each',
        [g1.children[0]?.style, g1.children[1]?.style, g2.children[0]?.style, g2.children[1]?.style, g1.style, x.root?.style, x.tileStyle],
        [{ background: 'accent' }, {}, {}, { color: 'muted' }, {}, {}, { background: 'accent', color: 'muted' }]);
    }

    {
      const d = { root: row({ type: 'each', of: 'channels', style: { gap: 4 }, children: [{ type: 'toggle', role: 'state', style: { size: 's' } }] }),
        states: [{ when: { role: 'state', is: 'on' }, style: { background: 'accent' } }] };
      const before = JSON.stringify(d);
      const c = dc.compileDesign(d);
      const cBefore = JSON.stringify(c);
      const r1 = xp.expandDesign(c, p2, rl.resolveRoles(p2, p2S, {}), p2S);
      xp.expandDesign(c, pm, rl.resolveRoles(pm, pmS(), {}), pmS());
      ok('expanding twice does not mutate the design',
        JSON.stringify(d) === before && JSON.stringify(c) === cBefore && d.root.children[0].children[0].style.background === undefined,
        JSON.stringify(d));
      const own = d.root.children[0].children[0].style;
      ok('a merged style is a fresh object; an unmerged one may be the design\'s own',
        r1.root?.children?.[0]?.children?.[0]?.style !== own && r1.root?.children?.[1]?.children?.[0]?.style === own);
      const plain = xp.expandDesign(c, ht, rl.resolveRoles(ht, htS, {}), htS);
      try { plain.tileStyle.color = 'warn'; } catch { /* frozen: the write is refused */ }
      eq('the empty style cannot be written through to the next tile',
        xp.expandDesign(c, ht, rl.resolveRoles(ht, htS, {}), htS).tileStyle, {});
    }

    {
      const c = dc.compileDesign({ root: { type: 'bogus' } });
      let x, threw = '';
      try { x = xp.expandDesign(c, pm, rl.resolveRoles(pm, pmS(), {}), pmS()); } catch (e) { threw = String(e); }
      eq('an invalid compiled design expands to a null root and shouldFallBack is false',
        [threw, x?.root, x?.bound, x?.tileStyle, x && xp.shouldFallBack(c, x, 'relay')], ['', null, 0, {}, false]);
    }

    {
      // An invalid design still says which types it was for, when that part is sound,
      // so a lookup can skip it on other types instead of drawing its error tile.
      const dimBroken = dc.compileDesign({ applies_to: ['dimmer'], root: { type: 'bogus' } });
      const badList = dc.compileDesign({ applies_to: ['dimmer', 'toaster'], root: { type: 'bogus' } });
      const noList = dc.compileDesign({ root: { type: 'bogus' } });
      eq('an invalid design keeps an applies_to that validated, and only that', [
        dimBroken.ok, dimBroken.appliesTo, badList.appliesTo, noList.appliesTo,
        dc.compileDesign(null).appliesTo, dc.compileDesign({ applies_to: ['dimmer'], root: { type: 'text', text: 'x' } }).appliesTo,
      ], [false, ['dimmer'], undefined, undefined, undefined, undefined]);
      eq('excludedByAppliesTo reads it: skipped on a relay, not on a dimmer; unreadable never excludes', [
        xp.excludedByAppliesTo(dimBroken, 'relay'), xp.excludedByAppliesTo(dimBroken, 'dimmer'),
        xp.excludedByAppliesTo(badList, 'relay'), xp.excludedByAppliesTo(noList, 'relay'),
      ], [true, false, false, false]);
      const full = { applies_to: ['dimmer'], root: { type: 'text', text: 'x' } };
      for (let n = 0; n < 60; n++) full[`junk${n}`] = 1;
      eq('a full error list reads as unknown', dc.compileDesign(full).appliesTo, undefined);
    }

    {
      // free: a design that belongs to no device. Only fixed entities, own text
      // and containers; anything that reads a device is refused by name and path.
      const F = (root, extra = {}) => ({ free: true, ...extra, root });
      const errs = (d) => { const v = dv.validateDesign(d); return v.ok ? [] : v.errors.map(e => `${e.path}: ${e.message}`); };
      const val = { type: 'value', entity: 'sensor.uti_hiti' };
      const sw = { type: 'toggle', entity: 'switch.uti_ljos' };
      eq('free must be true or false', errs({ free: 'já', root: row({ type: 'text', text: 'Úti' }) }), ['free: free must be true or false']);
      const at = (x, y, w, h) => ({ x, y, w, h });
      eq('a free design validates with a row, a column, a grid or a canvas root', [
        F(row({ type: 'text', text: 'Úti' }, val, sw, { type: 'badge', text: 'Hiti' }, { type: 'bar', entity: 'sensor.uti_raki' }, { type: 'spacer' })),
        F({ type: 'column', children: [{ type: 'text', text: 'Úti' }, val] }),
        F({ type: 'grid', columns: 2, children: [val, { type: 'badge', entity: 'sensor.uti_raki' }] }),
        F({ type: 'canvas', children: [{ ...val, at: at(1, 1, 4, 1) }, { ...sw, at: at(5, 1, 3, 2) }] }, { tile: { span: 2 } }),
      ].map(d => dv.validateDesign(d).ok), [true, true, true, true]);
      eq('…every part that reads a device is refused, its message naming the part', errs(F(row(
        { type: 'value', role: 'power' },
        { type: 'toggle', entity: 'switch.uti_ljos', channel: 2 },
        { type: 'text', source: 'name' },
        { type: 'slider', role: 'brightness' },
        { type: 'icon', role: 'state' },
        { type: 'each', of: 'channels', children: [val] },
      ))), [
        'root.children[0].role: value on a free tile cannot read a role: a free tile belongs to no device. Give it an entity instead',
        'root.children[1].channel: toggle on a free tile has no channel: a free tile belongs to no device',
        'root.children[2].source: text on a free tile cannot show the device\'s name: a free tile belongs to no device. Give it its own text',
        'root.children[3]: a free tile cannot hold a slider: a slider reads a device\'s roles',
        'root.children[3].role: slider on a free tile cannot read a role: a free tile belongs to no device. Give it an entity instead',
        'root.children[4]: a free tile cannot hold an icon: an icon reads a device\'s roles',
        'root.children[4].role: icon on a free tile cannot read a role: a free tile belongs to no device. Give it an entity instead',
        'root.children[5]: a free tile cannot hold an each: an each reads a device\'s roles',
      ]);
      eq('…a design-level key that reads a device is refused by name', errs(F(row(val), {
        states: [{ when: { role: 'state', is: 'on' }, style: { color: 'accent' } }], applies_to: ['relay'], own_only: true,
      })), [
        'applies_to: a free tile is drawn in Special tiles, never on a device tile, so it has no applies_to',
        'own_only: a free tile is drawn in Special tiles, never on a device tile, so it has no own_only',
        'states: a free tile has no states: every when reads a device role',
      ]);
      eq('…a value, bar or toggle needs an entity and a badge a text or an entity, each once', errs(F(row(
        { type: 'value' }, { type: 'bar' }, { type: 'toggle' }, { type: 'badge' },
      ))), [
        'root.children[0]: value on a free tile needs an entity to read',
        'root.children[1]: bar on a free tile needs an entity to read',
        'root.children[2]: toggle on a free tile needs an entity to switch',
        'root.children[3]: badge on a free tile needs a text or an entity',
      ]);
      // info: a house info item, on a free design's value or Label only.
      eq('info: every item validates on a value and a Label; area on device items, show: list with max on items with names, alert', [
        dv.INFO_KEYS.every(k => dv.validateDesign(F(row({ type: 'value', info: k }, { type: 'badge', info: k, alert: hip.infoHasNumber(k) ? true : undefined }))).ok),
        dv.INFO_AREA_KEYS.every(k => dv.validateDesign(F(row({ type: 'value', info: k, area: 'Stofa' }, { type: 'value', info: k, area: '' }))).ok),
        dv.INFO_LIST_KEYS.every(k => dv.validateDesign(F(row({ type: 'value', info: k, show: 'list', max: 10 }, { type: 'badge', info: k, show: 'count' }))).ok),
        dv.INFO_KEYS.length, dv.INFO_KEYS.includes('energy_today'),
      ], [true, true, true, 17, false]);
      eq('…the vocabulary: device items take area, items with names take a list', [dv.INFO_AREA_KEYS, dv.INFO_LIST_KEYS], [
        ['lights_on', 'switches_on', 'covers_open', 'openings_open', 'locks_unlocked', 'alerts', 'power_now', 'offline', 'attention',
          'low_battery', 'lowest_battery', 'updates', 'devices'],
        ['lights_on', 'switches_on', 'covers_open', 'openings_open', 'locks_unlocked', 'alerts', 'offline', 'attention', 'low_battery',
          'updates', 'people_home'],
      ]);
      eq('…on a device design info is refused by name', errs({ root: row({ type: 'value', info: 'lights_on' }, { type: 'badge', info: 'clock' }) }), [
        'root.children[0].info: info is for free tiles: a device tile shows its own device',
        'root.children[0]: value needs a role or an entity to read',
        'root.children[1].info: info is for free tiles: a device tile shows its own device',
      ]);
      const longKey = 'x'.repeat(60);
      eq('…on a free design: another part, an unknown item (cut to 40), with an entity, with min', errs(F(row(
        { type: 'text', text: 'Hús', info: 'lights_on' }, { type: 'bar', entity: 'sensor.uti_raki', info: 'devices' },
        { type: 'value', info: 'ljos_kveikt' }, { type: 'badge', info: longKey }, { type: 'value', info: 7 },
        { type: 'value', info: 'lights_on', entity: 'light.stofa' }, { type: 'value', info: 'devices', min: 1 },
      ))), [
        'root.children[0].info: info applies only to a value or a badge, not a text',
        'root.children[1].info: info applies only to a value or a badge, not a bar',
        `root.children[2].info: unknown info "ljos_kveikt"; expected one of ${dv.INFO_KEYS.join(', ')}`,
        `root.children[3].info: unknown info "${'x'.repeat(40)}"; expected one of ${dv.INFO_KEYS.join(', ')}`,
        `root.children[4].info: unknown info (not text); expected one of ${dv.INFO_KEYS.join(', ')}`,
        'root.children[5].entity: use either info or entity, not both',
        'root.children[6].min: value has no min',
      ]);
      eq('…area, show and alert without info, by name and path', errs(F(row(
        { type: 'value', entity: 'sensor.uti_hiti', area: 'Stofa', show: 'list', alert: true },
      ))), [
        'root.children[0].area: area applies only to a part with info',
        'root.children[0].show: show applies only to a part with info',
        'root.children[0].alert: alert applies only to a part with info',
      ]);
      eq('…area on an item not about devices, show: list on one without names, bad values, max out of range or without a list', errs(F(row(
        { type: 'value', info: 'clock', area: 'Stofa' }, { type: 'value', info: 'power_now', show: 'list' },
        { type: 'value', info: 'offline', area: 3, show: 'nafn', alert: 'já' },
        { type: 'value', info: 'offline', show: 'list', max: 11 }, { type: 'value', info: 'offline', show: 'list', max: 2.5 },
        { type: 'value', info: 'offline', max: 3 },
      ))), [
        'root.children[0].area: clock is not about the card\'s devices, so it has no area',
        'root.children[1].show: power_now has no names to list',
        'root.children[2].area: area must be the name of a room (\'\' for devices with no room)',
        'root.children[2].show: show must be count or list',
        'root.children[2].alert: alert must be true or false',
        'root.children[3].max: max must be a whole number from 1 to 10: how many names are listed',
        'root.children[4].max: max must be a whole number from 1 to 10: how many names are listed',
        'root.children[5].max: max applies to house info only with show: list',
      ]);
      eq('…a bar and a slider keep their own max, on a free design and a device design, unchanged', [
        dv.validateDesign(F(row({ type: 'bar', entity: 'sensor.uti_raki', min: 0, max: 250 }))).ok,
        dv.validateDesign({ root: row({ type: 'slider', role: 'brightness', max: 80 }, { type: 'bar', role: 'power', max: 3000 }) }).ok,
      ], [true, true]);
      eq('a device design keeps its own-text part, its name part and a bare badge as before', [
        dv.validateDesign({ root: row({ type: 'text', text: 'Úti' }, { type: 'text', source: 'name' }, { type: 'badge', role: 'online' }) }).ok,
        dv.validateDesign({ free: false, root: row({ type: 'value', role: 'power' }) }).ok,
      ], [true, true]);
      // compile: `free` is readable off an invalid design too, so its error tile
      // never reaches a device tile.
      const good = dc.compileDesign(F(row(val)));
      const broken = dc.compileDesign(F(row(val, { type: 'slider', role: 'cover' })));
      const badKey = dc.compileDesign({ free: 'já', root: row(val) });
      const fullFree = F(row(val)); for (let n = 0; n < 60; n++) fullFree[`rusl${n}`] = 1;
      eq('compile: free on a valid design and on an invalid one whose free validated, never on a bad free or a device design', [
        good.ok, good.free, good.usesRoles, broken.ok, broken.free, badKey.free, dc.compileDesign(fullFree).free,
        dc.compileDesign({ root: row(val) }).free, dc.compileDesign({ free: false, root: row(val) }).free,
      ], [true, true, false, false, true, undefined, true, undefined, undefined]);
      // On a device tile a free design, valid or invalid, is skipped before roles
      // like a type applies_to leaves out: never drawn there, never its error tile.
      eq('skippedBeforeRoles: a free design is skipped on every device tile, valid or invalid; a bad free is not', [
        xp.skippedBeforeRoles(good, 'relay', pm), xp.skippedBeforeRoles(good, 'sensor', ht), xp.skippedBeforeRoles(broken, 'relay', pm),
        xp.skippedBeforeRoles(badKey, 'relay', pm), xp.skippedBeforeRoles(dc.compileDesign({ root: row(val) }), 'relay', pm),
      ], [true, true, true, false, false]);
      let freeReads = 0;
      const plainCounted = new Proxy(dc.compileDesign({ root: row({ type: 'toggle', role: 'state' }) }), { get: (t, k) => { if (k === 'free') freeReads++; return t[k]; } });
      xp.skippedBeforeRoles(plainCounted, 'relay', pm);
      eq('…a device design pays one read of free for it', freeReads, 1);
      // Drawn with no device: fixed entities, own text, Labels and containers.
      const S = { 'sensor.uti_hiti': { state: '-3.5', attributes: { unit_of_measurement: '°C', friendly_name: 'Úti hiti' } },
        'switch.uti_ljos': { state: 'on', attributes: { friendly_name: 'Úti ljós' } } };
      const tile = dc.compileDesign(F({ type: 'column', children: [{ type: 'text', text: 'Úti' },
        row(val, sw, { type: 'badge', text: 'Hiti' }, { type: 'value', entity: 'sensor.engin' })] }));
      const fx = xp.expandFree(tile, S, { entityName: (id) => S[id]?.attributes.friendly_name });
      const kids = fx.root?.children?.[1]?.children ?? [];
      eq('expandFree: own text, a reading, a switch named by its entity, a Label and a missing reading drawn as —', [
        fx.root?.type, fx.root?.children?.[0]?.text, kids.map(k => k.type), kids[0]?.reading?.text, kids[1]?.reading?.on, kids[1]?.label,
        kids[2]?.text, kids[3]?.reading?.available, fx.bound, fx.tileStyle,
      ], ['column', 'Úti', ['value', 'toggle', 'badge', 'value'], '-3.5 °C', true, 'Úti ljós', 'Hiti', false, 0, {}]);
      const canvasFree = xp.expandFree(dc.compileDesign(F({ type: 'canvas', children: [{ ...val, at: at(1, 1, 4, 1) }] })), S);
      eq('…a canvas keeps its rows and the part its cells', [canvasFree.root?.type, canvasFree.root?.rows, canvasFree.root?.children?.[0]?.at],
        ['canvas', 4, at(1, 1, 4, 1)]);
      // A house info part reads through opts.info; without it, it is —.
      const infoTile = dc.compileDesign(F(row(
        { type: 'value', info: 'lights_on', alert: true }, { type: 'badge', info: 'offline', show: 'list', max: 2, alert: true },
        { type: 'value', info: 'clock' }, { type: 'value', info: 'devices', unit: 'tæki' }, val,
      )));
      const asked = [];
      const info = (node) => { asked.push([node.info, node.area, node.show, node.max]);
        return node.info === 'lights_on' ? { text: '3', value: 3, available: true } : node.info === 'offline' ? { text: 'Ekkert', value: 0, available: true }
          : node.info === 'devices' ? { text: '11', value: 11, available: true } : { text: '14:05', available: true }; };
      const withInfo = xp.expandFree(infoTile, S, { info }).root?.children ?? [];
      eq('expandFree with opts.info: each part asked once with its node, read as an entity reading, alert as a tone, max not drawn', [
        asked, withInfo.map(k => [k.type, k.reading?.text, k.text, k.tone, k.max, k.entityId]), withInfo[3].unit,
      ], [
        [['lights_on', undefined, undefined, undefined], ['offline', undefined, 'list', 2], ['clock', undefined, undefined, undefined], ['devices', undefined, undefined, undefined]],
        [['value', '3', undefined, 'warn', undefined, undefined], ['badge', 'Ekkert', 'Ekkert', 'clear', undefined, undefined],
          ['value', '14:05', undefined, undefined, undefined, undefined], ['value', '11', undefined, undefined, undefined, undefined],
          ['value', '-3.5 °C', undefined, undefined, undefined, 'sensor.uti_hiti']],
        'tæki',
      ]);
      const noInfo = xp.expandFree(infoTile, S).root?.children ?? [];
      eq('…without opts.info every info part is unavailable (—) and has no tone; the entity part reads as before', [
        noInfo.map(k => [k.reading?.text, k.reading?.available, k.tone, k.text]), noInfo[4].reading?.text,
      ], [[['—', false, undefined, undefined], ['—', false, undefined, '—'], ['—', false, undefined, undefined], ['—', false, undefined, undefined], ['-3.5 °C', true, undefined, undefined]], '-3.5 °C']);
      const drawnTone = drn.renderDesign(xp.expandFree(infoTile, S, { info }), { toggle() {}, setValue() {}, press() {} }, 'special:0');
      const toneHtml = JSON.stringify(drawnTone.values) + drawnTone.strings.join('');
      ok('render: a tone is a dz-info-warn / dz-info-clear class, nothing else', JSON.stringify(drawnTone).includes('dz-info-warn') && JSON.stringify(drawnTone).includes('dz-info-clear'), toneHtml.slice(0, 200));
      eq('…a design without info keys expands exactly as before with or without opts.info', JSON.stringify(xp.expandFree(tile, S, { info })), JSON.stringify(xp.expandFree(tile, S)));
      eq('…an invalid free design and a device design draw nothing as a free tile', [
        xp.expandFree(broken, S).root, xp.expandFree(dc.compileDesign({ root: row(val) }), S).root,
      ], [null, null]);
    }

    {
      // own_only: a design tied to one device's entities skips every other device,
      // before roles, exactly as an applies_to that leaves the type out does.
      const pc = dev('pc', [E('sensor.pc_disk_c'), E('sensor.pc_disk_d'), E('switch.pc_wake')]);
      const lender = dev('lend', [E('sensor.pc_disk_c', { borrowed_from: 'pc' }), E('sensor.pc_disk_d', { borrowed_from: 'pc' })]);
      const disks = (extra = {}) => ({ ...extra, root: row({ type: 'value', entity: 'sensor.pc_disk_c' }, { type: 'value', entity: 'sensor.pc_disk_d' }, { type: 'value', entity: 'sensor.pc_disk_c' }) });
      const tied = dc.compileDesign(disks({ own_only: true }));
      const loose = dc.compileDesign(disks());
      const off = dc.compileDesign(disks({ own_only: false }));
      eq('compile lists an own_only design\'s entities once each, in tree order; none without the key or with false',
        [tied.ok, tied.ownEntities, loose.ownEntities, off.ownEntities], [true, ['sensor.pc_disk_c', 'sensor.pc_disk_d'], undefined, undefined]);
      eq('excludedByOwnOnly: not on the owner; on a device lacking one, on one that only borrows them, on one with no entities', [
        xp.excludedByOwnOnly(tied, pc), xp.excludedByOwnOnly(tied, pm), xp.excludedByOwnOnly(tied, lender), xp.excludedByOwnOnly(tied, { entities: [] }),
        xp.excludedByOwnOnly(tied, {}),
      ], [false, true, true, true, true]);
      eq('…without a registry a device holding one of two keeps it; without the key or with false nothing is excluded', [
        xp.excludedByOwnOnly(tied, dev('half', [E('sensor.pc_disk_c')])), xp.excludedByOwnOnly(loose, pm), xp.excludedByOwnOnly(off, pm),
      ], [false, false, false]);
      // With the registry (hass.entities): a named entity on another device skips
      // the design; one the device holds — listed, or by the registry on it or a
      // device merged into it, hidden or not — keeps it; a deleted one counts
      // neither way.
      const RE = (id, device_id, extra = {}) => E(id, { device_id, ...extra });
      const owner = { ...dev('pc', [RE('sensor.pc_disk_c', 'pc'), RE('switch.pc_wake', 'pc')]), device_id: 'pc' };
      const reg = { 'sensor.pc_disk_c': { device_id: 'pc' }, 'sensor.pc_disk_d': { device_id: 'pc', hidden: true }, 'switch.pc_wake': { device_id: 'pc' },
        'sensor.ink': { device_id: 'printer' } };
      const printer = { ...dev('printer', [RE('sensor.ink', 'printer')]), device_id: 'printer' };
      const { 'sensor.pc_disk_d': _gone, ...regDeleted } = reg;
      const bare = { ...dev('pc', [RE('switch.pc_wake', 'pc')]), device_id: 'pc' };
      eq('registry: the owner with one named sensor hidden keeps it; with one deleted keeps it; a printer in the room is skipped', [
        xp.excludedByOwnOnly(tied, owner, reg), xp.excludedByOwnOnly(tied, owner, regDeleted), xp.excludedByOwnOnly(tied, printer, reg),
      ], [false, false, true]);
      eq('…every named entity gone: skipped on the owner and everywhere else; every one hidden: the owner keeps it by the registry alone', [
        xp.excludedByOwnOnly(tied, bare, { 'switch.pc_wake': { device_id: 'pc' } }), xp.excludedByOwnOnly(tied, printer, { 'sensor.ink': { device_id: 'printer' } }),
        xp.excludedByOwnOnly(tied, bare, reg),
      ], [true, true, false]);
      const merged = { ...dev('pc', [RE('sensor.pc_disk_c', 'pc_ch1'), RE('switch.pc_wake', 'pc')]), device_id: 'pc' };
      eq('…an entity on a device merged into it counts as its own (listed, or hidden by the registry on that sub-device)', [
        xp.excludedByOwnOnly(tied, merged, { ...reg, 'sensor.pc_disk_c': { device_id: 'pc_ch1' }, 'sensor.pc_disk_d': { device_id: 'pc_ch1', hidden: true } }),
      ], [false]);
      const lenderReg = { ...dev('lend', [RE('sensor.pc_disk_c', 'pc', { borrowed_from: 'pc' }), RE('sensor.pc_disk_d', 'pc', { borrowed_from: 'pc' })]), device_id: 'lend' };
      eq('…a borrowed copy does not count; a registry entry with no device and an id missing from it count neither way', [
        xp.excludedByOwnOnly(tied, lenderReg, reg),
        xp.excludedByOwnOnly(tied, owner, { ...reg, 'sensor.pc_disk_d': { device_id: null } }),
        xp.excludedByOwnOnly(tied, printer, { 'sensor.pc_disk_c': {}, 'sensor.pc_disk_d': {} }),
      ], [true, false, true]);
      let regReads = 0;
      const counting = new Proxy(reg, { get: (t, k) => { regReads++; return t[k]; } });
      xp.excludedByOwnOnly(tied, owner, counting);
      eq('…only the design\'s own ids are looked up in the registry', regReads, 2);
      let keyReads = 0;
      const looseCounted = new Proxy(loose, { get: (t, k) => { keyReads++; return t[k]; } });
      xp.excludedByOwnOnly(looseCounted, owner, counting);
      eq('…and a design without the key costs one property read, the registry untouched', [keyReads, regReads], [1, 2]);
      eq('an own_only design naming no entity (refused by the validator) excludes no device',
        xp.excludedByOwnOnly(dc.compileDesign({ own_only: true, root: row({ type: 'text', text: 'x' }) }), pm), false);
      const grow = [E('switch.pc_wake')];
      const growing = { entities: grow };
      const before = xp.excludedByOwnOnly(tied, growing);
      grow.push(E('sensor.pc_disk_d'));
      eq('a list that grows after it was asked about is read again', [before, xp.excludedByOwnOnly(tied, growing)], [true, false]);
      // An invalid design with a readable own_only skips the same way.
      const broken = dc.compileDesign({ own_only: true, root: row({ type: 'value', entity: 'sensor.pc_disk_c' }, { type: 'bogus' }) });
      const badKey = dc.compileDesign({ own_only: 'yes', root: row({ type: 'value', entity: 'sensor.pc_disk_c' }, { type: 'bogus' }) });
      const fullOwn = disks({ own_only: true }); fullOwn.root.children.push({ type: 'bogus' });
      for (let n = 0; n < 60; n++) fullOwn[`junk${n}`] = 1;
      eq('an invalid design keeps a readable own_only and its ids; a bad own_only or a full error list reads as unknown', [
        broken.ok, broken.ownEntities, badKey.ownEntities, dc.compileDesign(fullOwn).ownEntities,
      ], [false, ['sensor.pc_disk_c'], undefined, undefined]);
      eq('…so the broken design is skipped on another device and reaches the owner (its error tile)', [
        xp.excludedByOwnOnly(broken, pm), xp.excludedByOwnOnly(broken, pc), xp.excludedByOwnOnly(badKey, pm),
      ], [true, false, false]);
      eq('skippedBeforeRoles is applies_to or own_only', [
        xp.skippedBeforeRoles(tied, 'relay', pc), xp.skippedBeforeRoles(tied, 'relay', pm),
        xp.skippedBeforeRoles(dc.compileDesign(disks({ own_only: true, applies_to: ['sensor'] })), 'relay', pc),
        xp.skippedBeforeRoles(loose, 'relay', pm),
      ], [false, true, true, false]);
      // The card walks its candidates and draws the first not skipped (and that
      // does not fall back): a tied design first, a loose one after it.
      const designs = { tolva: disks({ own_only: true }), almennt: { root: row({ type: 'toggle', role: 'state' }) } };
      const pick = (device, profile) => {
        for (const id of ['tolva', 'almennt']) {
          const c = dc.compileDesign(designs[id]);
          if (xp.skippedBeforeRoles(c, profile, device)) continue;
          const states = { ...pmS(), 'sensor.pc_disk_c': W(1), 'sensor.pc_disk_d': W(2), 'switch.pc_wake': OFF };
          const x = xp.expandDesign(c, device, rl.resolveRoles(device, states, {}), states);
          if (xp.shouldFallBack(c, x, profile)) continue;
          return id;
        }
        return 'normal tile';
      };
      eq('candidates fall through: the owner draws the tied design, a relay the next one, an H&T the normal tile',
        [pick(pc, 'relay'), pick(pm, 'relay'), pick(ht, 'sensor')], ['tolva', 'almennt', 'normal tile']);
    }

    {
      // The validator refuses a control that binds nothing; the expander still
      // drops one if a compiled design carrying it ever reaches it.
      const raw = { root: row({ type: 'toggle' }, { type: 'slider', style: { grow: 1 } }, { type: 'text', text: 'x' }) };
      ok('a toggle or slider that binds nothing does not validate', dc.compileDesign(raw).ok === false);
      const forced = { ok: true, errors: [], design: raw, usesRoles: false, hash: 'x' };
      const x = xp.expandDesign(forced, pm, rl.resolveRoles(pm, pmS(), {}), pmS());
      eq('and is dropped by the expander anyway', x.root?.children, [{ type: 'text', style: {}, path: 'root.children.2', text: 'x' }]);
    }

    {
      const d = { root: row({ type: 'text', source: 'name' }, { type: 'text', source: 'area' }, { type: 'text', source: 'model' }, { type: 'badge', role: 'state' }, { type: 'badge', text: 'New' }) };
      eq('text reads name / area / model, an empty source drops, a badge reads its role',
        [ex(d, pm, pmS()).x.root?.children?.map(k => k.text), ex(d, ht, htS).x.root?.children?.map(k => k.text)],
        [['pm', 'Eldhús', 'Shelly Plus 1PM', 'On', 'New'], ['ht', 'New']]);
    }

    // The three example files under docs/examples are what users paste, so they
    // must stay valid and must draw something on a device they were written for.
    {
      let yml = null;
      try { yml = req('js-yaml'); } catch { yml = null; }
      if (!yml) ok('js-yaml is installed (npm ci), so the example designs can be checked', false);
      else {
        const lamp = dev('lamp', [E('light.stofa_lampi')], { area: 'Stofa', model: 'Shelly Plus Dimmer' });
        const lampS = { 'light.stofa_lampi': { state: 'on', attributes: { brightness: 128, supported_color_modes: ['brightness'] } } };
        const cases = [
          ['design-light.yaml', 'light_slider', ['dimmer', 'rgb'], lamp, lampS],
          ['design-power-monitor.yaml', 'power_rows', ['relay', 'plug'], p2, p2S],
          ['design-wide-tile.yaml', 'wide_relay', ['relay', 'plug'], p2, p2S],
        ];
        for (const [file, id, types, device, states] of cases) {
          const doc = yml.load(readFileSync(join('docs', 'examples', file), 'utf8'));
          const raw = doc?.designs?.[id];
          const v = dv.validateDesign(raw);
          eq(`${file} holds exactly one design, and it validates`,
            [Object.keys(doc?.designs ?? {}), v.ok, v.ok ? undefined : v.errors], [[id], true, undefined]);
          const { c, x } = ex(raw, device, states);
          eq(`${file} expands to a drawn tile with bound roles on its own device type`,
            [x.root !== null, x.bound > 0, raw.applies_to, xp.shouldFallBack(c, x, types[0])], [true, true, types, false]);
        }
        // The wide-tile example uses every field of the tile block, and they reach tileLook.
        const wide = yml.load(readFileSync(join('docs', 'examples', 'design-wide-tile.yaml'), 'utf8')).designs.wide_relay;
        eq('the wide-tile example sets every tile field, and in a 3-column room it is 2 cells with its own look',
          [Object.keys(wide.tile).sort(), tl.tileLook(wide.tile, 3)],
          [['accent', 'background', 'min_height', 'padding', 'radius', 'span'], { style: {
            '--sc-tile-bg': '#1b2a3a', '--sc-accent': '#e0a030', '--sc-graph-line': '#e0a030', '--sc-accent-glow': '#e0a03059',
            '--tile-radius': '18px', padding: '16px', 'min-height': '120px' }, span: 2 }]);
        // README's `tile` example is pasted too: it must be a whole design, not a fragment.
        {
          const md = readFileSync('README.md', 'utf8');
          const block = md.match(/### The tile: `tile`[\s\S]*?```yaml\n([\s\S]*?)```/)?.[1];
          const readmeWide = block ? yml.load(block)?.designs?.wide_relay : undefined;
          const v = dv.validateDesign(readmeWide);
          eq('README\'s tile example (wide_relay) validates', [v.ok, v.ok ? undefined : v.errors], [true, undefined]);
        }
        // One design covers any channel count: the power rows repeat per channel.
        const raw2 = yml.load(readFileSync(join('docs', 'examples', 'design-power-monitor.yaml'), 'utf8')).designs.power_rows;
        const rows = x => x.root?.children?.filter(k => k.type === 'column').length;
        eq('the power-monitor example draws one row per channel (1PM: 1, 2PM: 2)',
          [rows(ex(raw2, pm, pmS()).x), rows(ex(raw2, p2, p2S).x)], [1, 2]);
        // Every drawn node names the source node it came from, so the designer can
        // map a click on the preview back to the design; the repeats of an each
        // all name the same source node.
        const px = ex(raw2, p2, p2S).x;
        const groups = px.root?.children?.filter(k => k.type === 'column') ?? [];
        eq('the power-monitor example on a 2PM: root is root, both channel rows share one path', [
          px.root?.path, px.root?.children?.[0]?.path, px.root?.children?.[0]?.children?.map(k => k.path),
          groups.map(g => g.path), groups.map(g => g.children?.[0]?.path),
          groups.map(g => g.children?.[0]?.children?.map(k => k.path)),
        ], [
          'root', 'root.children.0', ['root.children.0.children.0', 'root.children.0.children.1'],
          ['root.children.1', 'root.children.1'], ['root.children.1.children.0', 'root.children.1.children.0'],
          [0, 1].map(() => [0, 1, 2].map(n => `root.children.1.children.0.children.${n}`)),
        ]);
      }
    }

    {
      // An each at the root: the wrapping column and its groups are all that each.
      const atRoot = { root: { type: 'each', of: 'channels', children: [{ type: 'icon', role: 'state' }] } };
      const x = ex(atRoot, p2, p2S).x;
      eq('an each at the root: the column, each group and each repeat carry the source paths',
        [x.root?.path, x.root?.children?.map(g => g.path), x.root?.children?.map(g => g.children?.[0]?.path)],
        ['root', ['root', 'root'], ['root.children.0', 'root.children.0']]);
      // A dropped sibling does not shift a later node's path: the index is the source's.
      const gap = ex({ root: row({ type: 'value', role: 'battery' }, { type: 'toggle', role: 'state' }) }, pm, pmS()).x;
      eq('a path is the source index, not the drawn one, when an earlier sibling drops',
        gap.root?.children?.map(k => [k.type, k.path]), [['toggle', 'root.children.1']]);
    }

    {
      // A canvas: every part keeps its at; a part the device cannot draw leaves a hole
      // and the canvas keeps the rows of the whole design.
      const at = (x, y, w, h) => ({ x, y, w, h });
      const cv = (...children) => ({ root: { type: 'canvas', children } });
      const d = cv(
        { type: 'text', source: 'name', at: at(1, 1, 9, 2) },
        { type: 'toggle', role: 'state', at: at(10, 1, 3, 2) },
        { type: 'value', role: 'power', at: at(1, 3, 5, 2) },
        { type: 'value', role: 'battery', at: at(1, 9, 4, 2) });
      const onPm = ex(d, pm, pmS());
      eq('a canvas on a 1PM: the canvas, its parts with their at and paths, the hole for battery, 10 rows', [
        onPm.x.root?.type, onPm.x.root?.path, onPm.x.root?.rows,
        onPm.x.root?.children?.map(k => [k.type, k.path, k.at]), onPm.x.bound, xp.shouldFallBack(onPm.c, onPm.x, 'relay'),
      ], ['canvas', 'root', 10, [
        ['text', 'root.children.0', at(1, 1, 9, 2)], ['toggle', 'root.children.1', at(10, 1, 3, 2)], ['value', 'root.children.2', at(1, 3, 5, 2)],
      ], 2, false]);
      const onHt = ex(d, ht, htS);
      eq('the same canvas on an H&T: the battery is drawn, the switch and power leave holes, still 10 rows', [
        onHt.x.root?.children?.map(k => [k.type, k.path]), onHt.x.root?.rows, xp.shouldFallBack(onHt.c, onHt.x, 'sensor'),
      ], [[['text', 'root.children.0'], ['value', 'root.children.3']], 10, false]);
      const mixed = cv(
        { type: 'toggle', role: 'state', at: at(10, 1, 3, 2) },
        { type: 'value', role: 'power', at: at(1, 3, 5, 1) },
        { type: 'text', source: 'name', at: at(1, 1, 9, 1) },
        { type: 'text', text: 'b', at: at(6, 3, 3, 1) });
      eq('a canvas listed out of order draws in reading order (row, then column), each part keeping its own path',
        ex(mixed, pm, pmS()).x.root?.children?.map(k => [k.type, k.path]), [
          ['text', 'root.children.2'], ['toggle', 'root.children.0'], ['value', 'root.children.1'], ['text', 'root.children.3'],
        ]);
      ok('…at is a copy on the drawn node, not the design\'s own object',
        onPm.x.root?.children?.[0]?.at !== d.root.children[0].at);
      eq('a short canvas is still 4 rows; an empty canvas draws, 4 rows, and does not fall back', [
        ex(cv({ type: 'text', text: 'x', at: at(1, 1, 3, 1) }), pm, pmS()).x.root?.rows,
        (() => { const e = ex(cv(), pm, pmS()); return [e.x.root?.type, e.x.root?.children, e.x.root?.rows, xp.shouldFallBack(e.c, e.x, 'relay')]; })(),
      ], [4, ['canvas', [], 4, false]]);
      eq('a canvas filled to row 48 is 48 rows', ex(cv({ type: 'badge', text: 'x', at: at(1, 1, 12, 48) }), pm, pmS()).x.root?.rows, 48);
      const powerOnly = cv({ type: 'value', role: 'power', at: at(1, 1, 6, 2) }, { type: 'text', text: 'x', at: at(7, 1, 6, 2) });
      const po = ex(powerOnly, ht, htS);
      eq('shouldFallBack is unchanged for a canvas: binding nothing falls back, text or not',
        [po.x.bound, xp.shouldFallBack(po.c, po.x, 'sensor'), xp.shouldFallBack(ex(powerOnly, pm, pmS()).c, ex(powerOnly, pm, pmS()).x, 'relay'),
          (() => { const e = ex({ ...powerOnly, applies_to: ['dimmer'] }, pm, pmS()); return xp.shouldFallBack(e.c, e.x, 'relay'); })()],
        [0, true, false, true]);

      // a Per channel block on a canvas is one box holding the repeats
      const pc = cv({ type: 'text', source: 'name', at: at(1, 1, 12, 2) },
        { type: 'each', of: 'channels', at: at(1, 3, 12, 6), style: { gap: 2 }, children: [{ type: 'toggle', role: 'state' }, { type: 'value', role: 'power' }] });
      const box = x => x.root?.children?.find(k => k.path === 'root.children.1');
      const one = box(ex(pc, pm, pmS()).x); const twoCh = box(ex(pc, p2, p2S).x);
      const i4box = box(ex(cv({ type: 'each', of: 'channels', at: at(1, 1, 12, 8), children: [{ type: 'toggle', role: 'input' }] }), i4, i4S).x)
        ?? ex(cv({ type: 'each', of: 'channels', at: at(1, 1, 12, 8), children: [{ type: 'toggle', role: 'input' }] }), i4, i4S).x.root?.children?.[0];
      eq('Per channel on a canvas: one box with the block\'s at, one repeat per channel (1PM 1, 2PM 2, i4 4)', [
        [one?.type, one?.perChannel, one?.at, one?.children?.length],
        [twoCh?.type, twoCh?.perChannel, twoCh?.at, twoCh?.children?.length, twoCh?.children?.map(g => [g.type, g.path, g.style, 'at' in g])],
        [i4box?.perChannel, i4box?.children?.length, i4box?.at],
      ], [
        ['column', true, at(1, 3, 12, 6), 1],
        ['column', true, at(1, 3, 12, 6), 2, [['column', 'root.children.1', { gap: 2 }, false], ['column', 'root.children.1', { gap: 2 }, false]]],
        [true, 4, at(1, 1, 12, 8)],
      ]);
      eq('…the repeats\' parts keep their own paths and carry no at',
        twoCh?.children?.map(g => g.children?.map(k => [k.path, 'at' in k])),
        [0, 1].map(() => [['root.children.1.children.0', false], ['root.children.1.children.1', false]]));
      const noCh = ex(pc, ht, htS).x;
      eq('on a device with no channels the block leaves its cells empty, and the rows stay 8',
        [noCh.root?.children?.map(k => k.path), noCh.root?.rows], [['root.children.0'], 8]);
      ok('a node off a canvas never carries at or perChannel', (() => {
        const x = ex({ root: row({ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }] }, { type: 'text', text: 'x' }) }, p2, p2S).x;
        const all = []; const walk = n => { all.push(n); (n.children ?? []).forEach(walk); }; walk(x.root);
        return all.every(n => !('at' in n) && !('perChannel' in n) && !('rows' in n));
      })());
      // a container placed on a canvas keeps at and lays its children out as before
      const boxed = ex(cv({ type: 'row', at: at(1, 1, 12, 3), style: { gap: 4 }, children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] }), pm, pmS()).x;
      eq('a row on a canvas keeps its at; its children have none', [boxed.root?.children?.[0]?.type, boxed.root?.children?.[0]?.at,
        boxed.root?.children?.[0]?.children?.map(k => [k.type, 'at' in k])], ['row', at(1, 1, 12, 3), [['text', false], ['toggle', false]]]);
    }

    {
      // The renderer places a part from checked whole numbers, never from the design's text.
      const pl = drn.canvasPlacement;
      eq('canvasPlacement: grid-column and grid-row from at', pl({ x: 10, y: 1, w: 3, h: 2 }),
        { 'grid-column': '10 / span 3', 'grid-row': '1 / span 2' });
      eq('canvasPlacement: clamped into the 12 columns and 48 rows, rounded, junk read as 1', [
        pl({ x: 13, y: 0, w: 4, h: 60 }), pl({ x: 10, y: 47, w: 9, h: 9 }), pl({ x: 2.6, y: 1.2, w: 1.4, h: 2.5 }),
        pl({ x: '3; background:url(x)', y: NaN, w: Infinity, h: -2 }), pl(undefined), pl(null),
      ], [
        { 'grid-column': '12 / span 1', 'grid-row': '1 / span 48' }, { 'grid-column': '10 / span 3', 'grid-row': '47 / span 2' },
        { 'grid-column': '3 / span 1', 'grid-row': '1 / span 3' }, { 'grid-column': '1 / span 1', 'grid-row': '1 / span 1' },
        { 'grid-column': '1 / span 1', 'grid-row': '1 / span 1' }, { 'grid-column': '1 / span 1', 'grid-row': '1 / span 1' },
      ]);
      eq('canvasRows: 4 to 48 whole rows', [4, 1, 0, 48, 49, 7.6, 'x', NaN].map(drn.canvasRows), [4, 4, 4, 48, 48, 8, 4, 4]);
    }
  }

  // ── designer cascade ────────────────────────────────────────────────────────
  // `design` is a Tile-family key: device → type → room → view → card, the same
  // ladder as tile_style. `none` at a layer is a value, so it stops the walk.
  console.log('\ndesigner cascade — designCandidates');
  {
    const view = (design) => ({ id: 'v', name: 'V', design });
    // The first candidate is what the one-id cascade used to return.
    const first = (i) => cas.designCandidates(i)[0];
    eq('a list at a rung is tried in order, after the rungs below it',
      cas.designCandidates(cin({ design: ['a', 'b'], area_styles: { Bedroom: { design: 'c' } } })), ['c', 'a', 'b']);
    eq('none at the device leaves no candidate',
      cas.designCandidates(cin({ design: 'a', device_styles: { dimmer: { design: 'none' } } })), []);
    eq('none inside a list keeps the ids before it and stops there',
      cas.designCandidates(cin({ design: 'a', area_styles: { Bedroom: { design: ['c', 'none'] } } })), ['c']);
    eq('empty strings and non-strings are ignored',
      cas.designCandidates(cin({ design: ['', 42, 'a'], device_styles: { dimmer: { design: '' } }, profile_styles: { dimmer: { design: 42 } } })), ['a']);
    eq('an id set at two rungs is a candidate once',
      cas.designCandidates(cin({ design: 'a' }, view('a'))), ['a']);
    eq('designIdsAt normalises one rung', [
      cas.designIdsAt('a'), cas.designIdsAt(['a', 'b']), cas.designIdsAt(undefined), cas.designIdsAt(''),
      cas.designIdsAt(7), cas.designIdsAt(['', null, 'x']), cas.designIdsAt({ a: 1 }),
    ], [['a'], ['a', 'b'], [], [], [], ['x'], []]);
    ok('designId is gone (designCandidates replaces it)', !('designId' in cas));
    const all5 = {
      design: 'card',
      area_styles: { Bedroom: { design: 'room' } },
      profile_styles: { dimmer: { design: 'type' } },
      device_styles: { dimmer: { design: 'device' } },
    };
    const strip = (cfg, ...keys) => {
      const c = JSON.parse(JSON.stringify(cfg));
      for (const k of keys) {
        if (k === 'card') delete c.design;
        if (k === 'room') delete c.area_styles.Bedroom.design;
        if (k === 'type') delete c.profile_styles.dimmer.design;
        if (k === 'device') delete c.device_styles.dimmer.design;
      }
      return c;
    };
    eq('device beats type beats room beats view beats card', [
      first(cin(all5, view('view'))),
      first(cin(strip(all5, 'device'), view('view'))),
      first(cin(strip(all5, 'device', 'type'), view('view'))),
      first(cin(strip(all5, 'device', 'type', 'room'), view('view'))),
      first(cin(strip(all5, 'device', 'type', 'room'))),
    ], ['device', 'type', 'room', 'view', 'card']);
    eq('type beats room', first(cin({
      area_styles: { Bedroom: { design: 'room' } }, profile_styles: { dimmer: { design: 'type' } },
    })), 'type');
    eq('none at the device undoes a card-level design',
      first(cin({ design: 'card', device_styles: { dimmer: { design: cas.NO_DESIGN } } })), undefined);
    eq('none at the room undoes a view-level design but a device-level design still wins', [
      first(cin({ area_styles: { Bedroom: { design: 'none' } } }, view('view'))),
      first(cin({ area_styles: { Bedroom: { design: 'none' } }, device_styles: { dimmer: { design: 'device' } } }, view('view'))),
    ], [undefined, 'device']);
    eq('a Favourites tile takes area_styles.Favourites.design', [
      first({ ...cin({ area_styles: { Bedroom: { design: 'room' }, Favourites: { design: 'fav' } } }), areaKey: cas.FAVOURITES_STYLE_KEY }),
      first(cin({ area_styles: { Bedroom: { design: 'room' }, Favourites: { design: 'fav' } } })),
    ], ['fav', 'room']);
    eq('unset everywhere is undefined', first(cin({})), undefined);
    eq('an empty string is unset', [
      first(cin({ design: 'card', device_styles: { dimmer: { design: '' } } })),
      first(cin({ design: '' })),
    ], ['card', undefined]);
    eq('NO_DESIGN is the string none', cas.NO_DESIGN, 'none');

    const withDesigns = {
      design: 'a', designs: { a: { root: { type: 'text', text: 'x' } } },
      device_styles: { d: { design: 'a' } }, profile_styles: { relay: { design: 'a' } },
      area_styles: { Hall: { design: 'none' } }, views: [{ id: 'v', name: 'V', design: 'a' }],
    };
    eq('migrateConfig leaves design and designs alone at every layer',
      h.migrateConfig(JSON.parse(JSON.stringify(withDesigns))), withDesigns);
    const withLists = { ...withDesigns, design: ['a', 'b'], area_styles: { Hall: { design: ['a', 'none'] } } };
    eq('and leaves a list of designs alone',
      h.migrateConfig(JSON.parse(JSON.stringify(withLists))), withLists);
  }

  console.log('\ndesigner loader — designerUrl');
  {
    const base = 'http://h/local/community/ha-device-dashboard/';
    eq('same directory and query string', dl.designerUrl(base + 'ha-device-dashboard.js?v=v1.8.0-ab12cd34'),
      base + 'ha-device-dashboard-designer.js?v=v1.8.0-ab12cd34');
    eq('no query gives no query', dl.designerUrl(base + 'ha-device-dashboard.js'),
      base + 'ha-device-dashboard-designer.js');
    eq('an hacsfiles path keeps its directory',
      dl.designerUrl('http://h/hacsfiles/ha-device-dashboard/ha-device-dashboard.js?hacstag=123456'),
      'http://h/hacsfiles/ha-device-dashboard/ha-device-dashboard-designer.js?hacstag=123456');
    eq('a fragment is dropped, the query kept', dl.designerUrl(base + 'ha-device-dashboard.js?v=1#x'),
      base + 'ha-device-dashboard-designer.js?v=1');
    eq('a slash inside the query is not the directory', dl.designerUrl(base + 'ha-device-dashboard.js?p=a/b'),
      base + 'ha-device-dashboard-designer.js?p=a/b');
    eq('the file name is exported', dl.DESIGNER_FILE, 'ha-device-dashboard-designer.js');
  }

  console.log('\ndesigner loader — cardScriptUrl');
  {
    const card = 'http://h/local/community/ha-device-dashboard/ha-device-dashboard.js?v=v1.8.0-ab12cd34';
    const hacs = 'http://h/hacsfiles/ha-device-dashboard/ha-device-dashboard.js?hacstag=123456';
    const bare = 'https://h:8123/local/community/ha-device-dashboard/ha-device-dashboard.js';
    const designer = 'http://h/local/community/ha-device-dashboard/ha-device-dashboard-designer.js?v=1';
    const chrome = (u) => `Error\n    at http://h/frontend_latest/app.js:2:100\n    at ${u}:1:23456\n    at async fn (${u}:1:99)`;
    const chromeFn = (u) => `Error\n    at Object.x (${u}:12:7)\n    at http://h/frontend_latest/app.js:2:100`;
    const firefox = (u) => `@${u}:1:23456\nfn@http://h/frontend_latest/app.js:2:100\n`;
    const safari = (u) => `module code@${u}:1:23456\nglobal code@http://h/frontend_latest/app.js:2:100`;
    eq('currentScript wins when it names the card', dl.cardScriptUrl(card, chrome(hacs), [bare]), card);
    eq('currentScript naming another file is skipped', dl.cardScriptUrl('http://h/other.js', chrome(hacs), []), hacs);
    eq('an empty currentScript is skipped', dl.cardScriptUrl('', firefox(card), []), card);
    eq('a Chrome stack, query kept', dl.cardScriptUrl(undefined, chrome(card), []), card);
    eq('a Chrome stack inside a function frame', dl.cardScriptUrl(null, chromeFn(hacs), []), hacs);
    eq('a Chrome stack without a query, port kept', dl.cardScriptUrl(null, chrome(bare), []), bare);
    eq('a Firefox stack', dl.cardScriptUrl(null, firefox(hacs), []), hacs);
    eq('a Firefox stack without a query', dl.cardScriptUrl(null, firefox(bare), []), bare);
    eq('a Safari stack', dl.cardScriptUrl(null, safari(card), []), card);
    eq('a Safari stack without a query', dl.cardScriptUrl(null, safari(bare), []), bare);
    eq('the designer first in a stack is passed over',
      dl.cardScriptUrl(null, `Error\n    at ${designer}:1:5\n    at ${card}:1:9`, []), card);
    eq('a stack naming only the designer finds nothing', dl.cardScriptUrl(null, firefox(designer), []), undefined);
    eq('resources: the last card entry', dl.cardScriptUrl(null, 'Error\n    at <anonymous>:1:1',
      ['http://h/frontend_latest/app.js', bare, designer, card, 'http://h/api/x']), card);
    eq('resources: the designer is not the card', dl.cardScriptUrl(null, undefined, [designer]), undefined);
    eq('a similar file name is not the card',
      dl.cardScriptUrl('http://h/x/my-ha-device-dashboard.js', undefined, ['http://h/x/ha-device-dashboard.js.map']), undefined);
    eq('nothing found', dl.cardScriptUrl(undefined, undefined, []), undefined);
    eq('the card file name is exported', dl.CARD_FILE, 'ha-device-dashboard.js');
    eq('the match is kept in step with CARD_FILE', dl.cardScriptUrl('http://h/x/' + dl.CARD_FILE, undefined, []), 'http://h/x/' + dl.CARD_FILE);
    eq('the message when nothing is found', dl.NO_CARD_URL, 'The card could not find where it was loaded from.');
    eq('loadDesigner with no URL says so', await dl.loadDesigner(undefined), { error: dl.NO_CARD_URL });
  }

  // ── designer model — tree edits by path ─────────────────────────────────────
  console.log('\ndesigner model — nodeAt / insertNode / moveNode / removeNode / updateNode');
  {
    const T = (text) => ({ type: 'text', text });
    const base = () => ({
      name: 'Stofa',
      root: { type: 'row', children: [
        T('a'),
        { type: 'column', children: [T('b'), T('c')] },
        T('d'),
      ] },
    });
    const d0 = base();
    const frozen = JSON.stringify(d0);
    const texts = (n) => (n.children ?? []).map(c => c.text ?? c.type);

    eq('nodeAt root', um.nodeAt(d0, 'root').type, 'row');
    eq('nodeAt a nested child, by the expander\'s path format', um.nodeAt(d0, 'root.children.1.children.1').text, 'c');
    eq('nodeAt a missing path is undefined', [um.nodeAt(d0, 'root.children.9'), um.nodeAt(d0, 'nope'), um.nodeAt(d0, 'root.children.0.children.0'), um.nodeAt(d0, 'root.kids.0')],
      [undefined, undefined, undefined, undefined]);

    const i0 = um.insertNode(d0, 'root', 0, T('x'));
    eq('insert at index 0', [i0.ok, texts(i0.design.root), i0.path], [true, ['x', 'a', 'column', 'd'], 'root.children.0']);
    const iEnd = um.insertNode(d0, 'root', 3, T('x'));
    eq('insert at the end', [iEnd.ok, texts(iEnd.design.root), iEnd.path], [true, ['a', 'column', 'd', 'x'], 'root.children.3']);
    const iDeep = um.insertNode(d0, 'root.children.1', 1, T('x'));
    eq('insert into a nested container', texts(iDeep.design.root.children[1]), ['b', 'x', 'c']);
    ok('an untouched sibling keeps its identity', iDeep.design.root.children[0] === d0.root.children[0]);
    const leafIns = um.insertNode(d0, 'root.children.0', 0, T('x'));
    eq('a leaf cannot take children', [leafIns.ok, leafIns.reason], [false, 'Only a row, column, grid or Per channel block can hold parts.']);
    const goneIns = um.insertNode(d0, 'root.children.7', 0, T('x'));
    ok('inserting under a missing path is refused', goneIns.ok === false && typeof goneIns.reason === 'string');
    const badIns = um.insertNode(d0, 'root', 0, { type: 'value' });
    eq('an insert the validator refuses gives its message', [badIns.ok, badIns.reason], [false, 'value needs a role or an entity to read']);

    // move within one parent: the index is a gap in the list as it was
    const m1 = um.moveNode(d0, 'root.children.0', 'root', 2);
    eq('move within a parent adjusts for the removed index', [texts(m1.design.root), m1.path], [['column', 'a', 'd'], 'root.children.1']);
    const m2 = um.moveNode(d0, 'root.children.2', 'root', 0);
    eq('move to an earlier gap', [texts(m2.design.root), m2.path], [['d', 'a', 'column'], 'root.children.0']);
    const m3 = um.moveNode(d0, 'root.children.0', 'root.children.1', 2);
    eq('move into a later sibling container (its path shifts after the removal)',
      [texts(m3.design.root), texts(m3.design.root.children[0]), m3.path], [['column', 'd'], ['b', 'c', 'a'], 'root.children.0.children.2']);
    const m4 = um.moveNode(d0, 'root.children.1.children.0', 'root', 3);
    eq('move out of a container', [texts(m4.design.root), texts(m4.design.root.children[1])], [['a', 'column', 'd', 'b'], ['c']]);
    const self = um.moveNode(d0, 'root.children.1', 'root.children.1', 0);
    eq('move into itself refused', [self.ok, self.reason], [false, 'A part cannot be moved into itself.']);
    const nested = { root: { type: 'row', children: [{ type: 'column', children: [{ type: 'row', children: [T('z')] }] }] } };
    const desc = um.moveNode(nested, 'root.children.0', 'root.children.0.children.0', 0);
    eq('move into its own descendant refused', [desc.ok, desc.reason], [false, 'A part cannot be moved into itself.']);
    ok('a lookalike sibling path is not a descendant', um.moveNode(
      { root: { type: 'row', children: [T('a'), T('b'), T('c'), T('d'), T('e'), T('f'), T('g'), T('h'), T('i'), T('j'), { type: 'column', children: [T('k')] }] } },
      'root.children.1', 'root.children.10', 0).ok);
    ok('moving the root is refused', um.moveNode(d0, 'root', 'root.children.1', 0).ok === false);
    const empties = um.moveNode(d0, 'root.children.1.children.0', 'root', 0);
    ok('a move that would leave a container empty passes once its sibling remains', empties.ok);
    const lone = { root: { type: 'row', children: [{ type: 'column', children: [T('b')] }, T('a')] } };
    const lastOut = um.moveNode(lone, 'root.children.0.children.0', 'root', 2);
    eq('moving a container\'s last part out is refused with the validator\'s reason',
      [lastOut.ok, lastOut.reason], [false, 'column needs a non-empty children list']);

    // remove / update
    const r1 = um.removeNode(d0, 'root.children.1.children.0');
    eq('remove a node', [r1.ok, texts(r1.design.root.children[1])], [true, ['c']]);
    eq('removing the root is refused', [um.removeNode(d0, 'root').ok, um.removeNode(d0, 'root').reason], [false, 'The tile itself cannot be removed.']);
    eq('…and moving it, in the designer\'s words', um.moveNode(d0, 'root', 'root.children.1', 0).reason, 'The tile itself cannot be moved.');
    const u1 = um.updateNode(d0, 'root.children.0', { text: 'Loftljós', style: { size: 'l' } });
    eq('update merges the patch', u1.design.root.children[0], { type: 'text', text: 'Loftljós', style: { size: 'l' } });
    const u2 = um.updateNode(u1.design, 'root.children.0', { style: undefined });
    ok('an undefined value in the patch removes the key', u2.ok && !('style' in u2.design.root.children[0]));
    const u3 = um.updateNode(d0, 'root.children.0', { type: 'row' });
    ok('an update the validator refuses is refused', u3.ok === false && /children|row has no text/.test(u3.reason));
    const u4 = um.updateNode(d0, 'root', { style: { gap: 4 } });
    eq('the root can be updated', [u4.ok, u4.design.root.style, u4.design.root.children === d0.root.children], [true, { gap: 4 }, true]);

    // limits
    const wide = { root: { type: 'row', children: Array.from({ length: 199 }, (_, i) => T(String(i))) } };
    ok('a 200-node design is valid', dv.validateDesign(wide).ok);
    const n201 = um.insertNode(wide, 'root', 199, T('one too many'));
    eq('the 201st node is refused with the validator\'s message', [n201.ok, n201.reason], [false, `more than ${dv.MAX_DESIGN_NODES} nodes`]);
    let deep = T('leaf');
    for (let i = 0; i < 11; i++) deep = { type: 'column', children: [deep] }; // leaf at depth 12
    const deepD = { root: deep };
    ok('a design 12 deep is valid', dv.validateDesign(deepD).ok);
    let leafParent = 'root';
    for (let i = 0; i < 10; i++) leafParent += '.children.0';
    const d13 = um.insertNode(deepD, leafParent + '.children.0', 0, T('x'));
    ok('wrapping at depth 12 is still refused as a leaf', d13.ok === false);
    const d13b = um.insertNode(deepD, leafParent, 0, { type: 'row', children: [T('x')] });
    eq('a node at depth 13 is refused, in the designer\'s words', [d13b.ok, d13b.reason], [false, 'That is too many levels of rows and columns inside each other.']);
    ok('a refused edit hands back no design', !('design' in d13b));
    let ten = T('leaf');
    for (let i = 0; i < 10; i++) ten = { type: 'column', children: [ten] }; // under a row: leaf at depth 12
    const tenD = { root: { type: 'row', children: [ten, { type: 'row', children: [T('y')] }] } };
    ok('the move fixture is valid', dv.validateDesign(tenD).ok);
    const moveDeep = um.moveNode(tenD, 'root.children.1', 'root' + '.children.0'.repeat(10), 0);
    eq('a move past the depth limit is refused', [moveDeep.ok, moveDeep.reason], [false, 'That is too many levels of rows and columns inside each other.']);

    eq('no edit ever mutated its input', JSON.stringify(d0), frozen);
    const inserted = T('shared');
    const twice = um.insertNode(um.insertNode(d0, 'root', 0, inserted).design, 'root', 0, inserted);
    ok('an inserted node is copied, never shared with the caller', twice.design.root.children[0] !== inserted && twice.design.root.children[1] !== inserted);
    const eachD = { root: { type: 'row', children: [{ type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state' }] }] } };
    eq('an each child is addressed like any container\'s', um.nodeAt(eachD, 'root.children.0.children.0').role, 'state');
    const eachIns = um.insertNode(eachD, 'root.children.0', 1, { type: 'value', role: 'power' });
    eq('each accepts children', [eachIns.ok, eachIns.path], [true, 'root.children.0.children.1']);
  }

  console.log('\ndesigner history — undo / redo / dirty');
  {
    const a = { root: { type: 'text', text: 'a' } };
    const b = { root: { type: 'text', text: 'b' } };
    const c = { root: { type: 'text', text: 'c' } };
    const d = { root: { type: 'text', text: 'd' } };
    const hi = uh.createHistory(a);
    eq('starts clean, nothing to undo or redo', [hi.current() === a, hi.canUndo(), hi.canRedo(), hi.dirty()], [true, false, false, false]);
    hi.push(b); hi.push(c); hi.push(d);
    ok('three pushes: d is current and dirty', hi.current() === d && hi.dirty() && hi.canUndo());
    ok('undo returns c, then b, then a', hi.undo() === c && hi.undo() === b && hi.undo() === a);
    ok('nothing left to undo stays at a', !hi.canUndo() && hi.undo() === a);
    ok('back at the saved design is not dirty', !hi.dirty());
    ok('redo restores b, c, d', hi.redo() === b && hi.redo() === c && hi.redo() === d && !hi.canRedo());
    hi.markSaved();
    ok('dirty() is false after markSaved()', !hi.dirty());
    hi.undo();
    ok('undoing past the save is dirty again', hi.dirty());
    hi.push(a);
    ok('a push after undo drops the redo branch', !hi.canRedo() && hi.current() === a);
    ok('pushing the current design again adds no step', (() => { const h2 = uh.createHistory(a); h2.push(a); return !h2.canUndo(); })());
    const lim = uh.createHistory(0, 3);
    for (let i = 1; i <= 10; i++) lim.push(i);
    let steps = 0;
    while (lim.canUndo()) { lim.undo(); steps++; }
    eq('the limit caps the undo steps', [steps, lim.current()], [3, 7]);
  }

  console.log('\ndesigner palette — rolesAvailable / paletteFor / simpleDesign / newDesignId');
  {
    const E = (entity_id, extra = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: 'on', attributes: {}, ...extra });
    const dev = (name, entities, model) => ({ device_id: name, name, model, integration: 'shelly', isShelly: true, manufacturer: 'Shelly', entities });
    const empty = upl.rolesAvailable([], {}, {});
    eq('rolesAvailable([]) is empty', empty, { device: [], channel: [], maxChannels: 0 });
    eq('paletteFor and paletteNote take the roles alone', [upl.paletteFor.length, upl.paletteNote.length], [1, 1]);
    eq('with no device the palette is layout, name / room and a Label',
      upl.paletteFor(empty).map(p => p.label), ['Row', 'Column', 'Grid', 'Space', 'Name', 'Room', 'Label']);
    ok('and says why', /No device/.test(upl.paletteNote(empty)));

    // A device with no reading and no switch (only its online role)
    const bare = dev('Geymsla', [E('button.geymsla_reboot')]);
    const bareR = upl.rolesAvailable([bare], { 'button.geymsla_reboot': { state: 'unknown', attributes: {} } }, {});
    eq('a device with nothing to read offers only layout, text and the online icon',
      upl.paletteFor(bareR).map(p => p.id), ['row', 'column', 'grid', 'space', 'name', 'room', 'icon-online', 'badge']);
    ok('with a reason of its own', /reading/.test(upl.paletteNote(bareR) ?? ''));

    const pm = [E('switch.eldhus_switch_0'), E('sensor.eldhus_power'), E('sensor.eldhus_energy')];
    const ht = [E('sensor.stofa_t'), E('sensor.stofa_b')];
    const i4 = [E('event.forstofa_input_0', { state: '2026-01-01T00:00:00' })];
    const states = {
      'switch.eldhus_switch_0': { state: 'on', attributes: {} },
      'sensor.eldhus_power': { state: '5', attributes: { device_class: 'power', unit_of_measurement: 'W' } },
      'sensor.eldhus_energy': { state: '1', attributes: { device_class: 'energy', unit_of_measurement: 'kWh' } },
      'sensor.stofa_t': { state: '21', attributes: { device_class: 'temperature' } },
      'sensor.stofa_b': { state: '90', attributes: { device_class: 'battery' } },
      'event.forstofa_input_0': { state: '2026-01-01T00:00:00', attributes: { event_types: ['single_push'] } },
    };
    const roles = upl.rolesAvailable([dev('Eldhús', pm), dev('Stofa', ht), dev('Forstofa', i4)], states, {});
    eq('the union of every device\'s roles', [roles.device, roles.channel, roles.maxChannels],
      [['battery', 'online', 'temperature'], ['state', 'power', 'energy', 'input'], 1]);
    const pal = upl.paletteFor(roles);
    eq('layout, then one value (and bar) per role with a reading, the icons and a Label, then the controls', pal.map(p => p.label),
      ['Row', 'Column', 'Grid', 'Space', 'Per channel', 'Name', 'Room', 'Power value', 'Power bar', 'Energy value', 'Temperature value',
        'Battery value', 'Battery bar', 'State icon', 'Battery icon', 'Online icon', 'Label', 'Switch', 'Input button']);
    eq('groups', [...new Set(pal.map(p => p.group))], ['layout', 'show', 'control']);
    eq('the switch toggles state, the input button toggles input',
      pal.filter(p => p.group === 'control').map(p => p.node), [{ type: 'toggle', role: 'state' }, { type: 'toggle', role: 'input' }]);
    ok('no note once there is something to bind', upl.paletteNote(roles) === undefined);
    const rowItem = pal.find(p => p.id === 'row');
    ok('every palette part, dropped on its own, is a valid design',
      pal.every(p => dv.validateDesign({ root: { type: 'row', children: [p.node] } }).ok && dv.validateDesign({ root: p.node }).ok));
    ok('a palette row can be dropped into a design', um.insertNode({ root: { type: 'row', children: [{ type: 'text', source: 'name' }] } }, 'root', 1, rowItem.node).ok);

    const bad = [];
    for (const p of h.ALL_PROFILES) {
      for (const r of [empty, roles]) {
        const sd = upl.simpleDesign('Stofa', [p], r);
        const v = dv.validateDesign(sd);
        if (!v.ok) bad.push(`${p}: ${v.errors[0].message}`);
      }
    }
    ok('simpleDesign passes validateDesign for every profile', bad.length === 0, bad.join('; '));
    eq('simpleDesign: a column (the tile stacks) whose first line is a row with the name and, with state, a toggle',
      upl.simpleDesign('Ljós', ['relay', 'plug'], roles),
      { name: 'Ljós', applies_to: ['relay', 'plug'], root: { type: 'column', style: { gap: 8 }, children: [
        { type: 'row', style: { align: 'center', gap: 8 }, children: [
          { type: 'text', source: 'name', style: { grow: 1 } }, { type: 'toggle', role: 'state' }] }] } });
    eq('without state, just the name', upl.simpleDesign('Hiti', ['sensor'], empty).root.children[0].children, [{ type: 'text', source: 'name', style: { grow: 1 } }]);
    eq('the palette Row carries the Simple row\'s look, the Column a gap', [rowItem.node, pal.find(p => p.id === 'column').node], [
      { type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'spacer' }] },
      { type: 'column', style: { gap: 8 }, children: [{ type: 'spacer' }] }]);
    ok('…and both still count as holding only the placeholder (the rule reads the child, not the style)',
      bm.holdsOnlyPlaceholder(rowItem.node) && bm.holdsOnlyPlaceholder(pal.find(p => p.id === 'column').node));
    {
      // The user's flow: a Simple relay design, then Row, Power value, Energy value,
      // each added where the workbench adds a part (nothing selected: the end of
      // the tile; then into the selected Row).
      const sd = upl.simpleDesign('Rofi', ['relay'], roles);
      const sdJson = JSON.stringify(sd);
      const a1 = bm.insertPart(sd, 'root', sd.root.children.length, rowItem.node);
      eq('a Row added to the tile goes under the first line, not beside it', [a1.ok && a1.design.root.type, a1.path,
        a1.ok && a1.design.root.children.map(c => c.type)], ['column', 'root.children.1', ['row', 'row']]);
      const a2 = bm.insertPart(a1.design, a1.path, 1, pal.find(p => p.id === 'value-power').node);
      const a3 = bm.insertPart(a2.design, 'root.children.1', 1, pal.find(p => p.id === 'value-energy').node);
      eq('…the first value replaces its placeholder and the second follows it, with the Row\'s gap',
        a3.ok && a3.design.root.children[1], { type: 'row', style: { align: 'center', gap: 8 },
          children: [{ type: 'value', role: 'power' }, { type: 'value', role: 'energy' }] });
      eq('…the starter is never written', JSON.stringify(sd), sdJson);
      const dl = bm.deletePart(sd, 'root.children.0');
      eq('deleting the Simple start\'s only line leaves the tile a spacer', dl.ok && dl.design.root, { type: 'column', style: { gap: 8 }, children: [{ type: 'spacer' }] });
      eq('the outline still calls the column root "Tile"', bm.outlineOf(sd).map(o => o.label), ['Tile', 'Row', 'Name', 'Switch']);
    }

    {
      // Sliders: one per slider role the devices have, each usable where it lands.
      const all = { device: ['online'], channel: ['state', 'brightness', 'cover', 'climate'], maxChannels: 1 };
      const sl = upl.paletteFor(all).filter(p => p.node.type === 'slider');
      eq('a slider part for each slider role the devices have, under Control',
        sl.map(p => [p.id, p.label, p.group, p.node.role]),
        [['slider-brightness', 'Brightness slider', 'control', 'brightness'], ['slider-cover', 'Position slider', 'control', 'cover'],
          ['slider-climate', 'Temperature slider', 'control', 'climate']]);
      ok('…each carries grow 1, so it takes the room a row has spare', sl.every(p => p.node.style?.grow === 1));
      const kindsFor = { brightness: ['dimmer', 'rgb'], cover: ['cover'], climate: ['climate'] };
      const badSl = [];
      let tried = 0;
      for (const p of sl) {
        for (const kind of kindsFor[p.node.role]) {
          if (!h.ALL_PROFILES.includes(kind)) badSl.push(`${kind} is not a profile`);
          tried++;
          for (const root of [{ type: 'row', children: [{ type: 'text', source: 'name' }, p.node] },
            { type: 'column', children: [{ type: 'row', children: [p.node] }, p.node] }, p.node]) {
            const v = dv.validateDesign({ name: 'x', applies_to: [kind], root });
            if (!v.ok) badSl.push(`${p.id}/${kind}: ${v.errors[0].message}`);
          }
        }
      }
      ok('every slider part passes validateDesign inside a design for a kind that has the role', tried === 4 && badSl.length === 0, badSl.join('; '));
      ok('…and the roles are exactly the ones the validator lets a slider drive', ['power', 'state', 'temperature'].every(r =>
        !dv.validateDesign({ root: { type: 'slider', role: r } }).ok) && upl.SLIDERS.every(x => dv.validateDesign({ root: { type: 'slider', role: x.role } }).ok));
      eq('a relay-only fleet is offered no slider', roles.channel.includes('brightness') || upl.paletteFor(roles).some(p => p.node.type === 'slider'), false);
      eq('only the slider roles the fleet has', upl.paletteFor({ device: [], channel: ['cover'], maxChannels: 1 }).filter(p => p.group === 'control').map(p => p.id), ['slider-cover']);
      ok('a cover-only fleet gets no "nothing to bind" note', upl.paletteNote({ device: ['online'], channel: ['cover'], maxChannels: 1 }) === undefined);

      const dimR = { device: ['online'], channel: ['state', 'brightness'], maxChannels: 1 };
      eq('simpleDesign with brightness: a second line holding the brightness slider',
        upl.simpleDesign('Loftljós', ['dimmer'], dimR).root.children,
        [{ type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'text', source: 'name', style: { grow: 1 } }, { type: 'toggle', role: 'state' }] },
          { type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'slider', role: 'brightness', style: { grow: 1 } }] }]);
      const badD = h.ALL_PROFILES.filter(p => !dv.validateDesign(upl.simpleDesign('Ljós', [p], dimR)).ok);
      ok('…valid for every profile', badD.length === 0, badD.join(', '));
      eq('…and a fleet without brightness keeps the one line', upl.simpleDesign('Rofi', ['relay'], roles).root.children.length, 1);
      eq('the outline calls the starter\'s parts by name', bm.outlineOf(upl.simpleDesign('Loftljós', ['dimmer'], dimR)).map(o => o.label),
        ['Tile', 'Row', 'Name', 'Switch', 'Row', 'Brightness slider']);
    }

    {
      // Grid, Space, Per channel, bars, icons and a Label.
      const rich = { device: ['battery', 'signal', 'online', 'update', 'humidity'], channel: ['state', 'power', 'brightness', 'cover'], maxChannels: 1 };
      const p2 = upl.paletteFor(rich);
      eq('Grid, Space and Per channel after Column; each bar after its value; Position bar, the icons, then Label', p2.map(p => p.id), [
        'row', 'column', 'grid', 'space', 'each', 'name', 'room',
        'value-power', 'bar-power', 'value-brightness', 'bar-brightness', 'value-humidity', 'bar-humidity',
        'value-battery', 'bar-battery', 'value-signal', 'bar-signal', 'bar-cover',
        'icon-state', 'icon-battery', 'icon-signal', 'icon-online', 'icon-update', 'badge',
        'switch', 'slider-brightness', 'slider-cover']);
      eq('…labelled as the brief names them', p2.filter(p => /^(space|bar-|icon-|badge)/.test(p.id)).map(p => p.label), [
        'Space', 'Power bar', 'Brightness bar', 'Humidity bar', 'Battery bar', 'Signal bar', 'Position bar',
        'State icon', 'Battery icon', 'Signal icon', 'Online icon', 'Update icon', 'Label']);
      eq('…the nodes', [p2.find(p => p.id === 'space').node, p2.find(p => p.id === 'bar-battery').node,
        p2.find(p => p.id === 'icon-state').node, p2.find(p => p.id === 'badge').node, p2.find(p => p.id === 'space').group],
        [{ type: 'spacer', style: { grow: 1 } }, { type: 'bar', role: 'battery', style: { grow: 1 } }, { type: 'icon', role: 'state' },
          { type: 'badge', text: 'Label' }, 'layout']);
      eq('…a signal bar fills over -100 to 0 dBm, or it would always draw empty',
        p2.find(p => p.id === 'bar-signal').node, { type: 'bar', role: 'signal', min: -100, max: 0, style: { grow: 1 } });
      ok('…no energy or temperature bar (no natural range)', !p2.some(p => p.id === 'bar-energy' || p.id === 'bar-temperature'));
      eq('with no device: layout, Grid, Space, name, room and a Label', upl.paletteFor(empty).map(p => p.id),
        ['row', 'column', 'grid', 'space', 'name', 'room', 'badge']);
      eq('the Grid part: two columns, the containers\' gap, one placeholder', p2.find(p => p.id === 'grid'),
        { id: 'grid', label: 'Grid', group: 'layout', node: { type: 'grid', columns: 2, style: { gap: 8 }, children: [{ type: 'spacer' }] } });
      ok('…it passes validateDesign as the root, in a row and in a column', [
        p2.find(p => p.id === 'grid').node,
        { type: 'row', children: [p2.find(p => p.id === 'grid').node] },
        { type: 'column', children: [{ type: 'text', source: 'name' }, p2.find(p => p.id === 'grid').node] },
      ].every(root => dv.validateDesign({ name: 'x', applies_to: ['relay'], root }).ok));
      ok('…and a fresh Grid holds only the placeholder, like a fresh Row', bm.holdsOnlyPlaceholder(p2.find(p => p.id === 'grid').node));
      eq('a relay-only fleet gets no battery bar or icon', upl.paletteFor(roles.device.includes('battery')
        ? { ...roles, device: roles.device.filter(r => r !== 'battery') } : roles).filter(p => /battery/.test(p.id)).map(p => p.id), []);
      {
        const relayR = upl.rolesAvailable([dev('Eldhús', pm)], states, {});
        const ids = upl.paletteFor(relayR).map(p => p.id);
        ok('…a real relay fleet: a Power bar, the State and Online icons, and no battery part',
          ids.includes('bar-power') && ids.includes('icon-state') && ids.includes('icon-online') && !ids.some(i => /battery|signal|humidity/.test(i)), ids.join());
      }
      ok('the note says why for no device, and is quiet with readings',
        /No device of the chosen types/.test(upl.paletteNote(empty) ?? '') && upl.paletteNote(rich) === undefined
        && /online icon/.test(upl.paletteNote(bareR) ?? ''));
      // Every Space, bar, icon and Label validates in a design for a kind that has its role, in a row and in a column.
      const kindFor = { power: 'relay', brightness: 'dimmer', humidity: 'sensor', battery: 'sensor', signal: 'relay', cover: 'cover',
        state: 'relay', online: 'relay', update: 'relay' };
      const bad2 = [];
      for (const p of p2.filter(x => /^(space|bar-|icon-|badge)/.test(x.id))) {
        const kind = p.node.role ? kindFor[p.node.role] : 'relay';
        if (!h.ALL_PROFILES.includes(kind)) bad2.push(`${kind} is not a profile`);
        for (const root of [{ type: 'row', children: [{ type: 'text', source: 'name' }, p.node] },
          { type: 'column', children: [{ type: 'row', children: [p.node] }, p.node] }]) {
          const v = dv.validateDesign({ name: 'x', applies_to: [kind], root });
          if (!v.ok) bad2.push(`${p.id}: ${v.errors[0].message}`);
        }
      }
      ok('every Space, bar, icon and Label passes validateDesign in a row and in a column', bad2.length === 0, bad2.join('; '));
      ok('…and every bar / icon role is one the expander binds (a resolved role)', p2.filter(p => p.node.role).every(p =>
        dv.DEVICE_ROLES.includes(p.node.role) || dv.CHANNEL_ROLES.includes(p.node.role)));
      eq('paletteFor never writes its nodes back: a second call is equal and fresh',
        [JSON.stringify(upl.paletteFor(rich)) === JSON.stringify(p2), upl.paletteFor(rich)[2].node !== p2[2].node], [true, true]);

      // The placeholder rules: a user Space is a part, the bare spacer a placeholder.
      const space = p2.find(p => p.id === 'space').node;
      const rowItem2 = p2.find(p => p.id === 'row').node;
      ok('a Space is not a placeholder; the bare spacer is', !bm.isPlaceholder(space) && bm.isPlaceholder({ type: 'spacer' }));
      const withSpace = { name: 'x', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'row', style: { gap: 8 }, children: [space] }] } };
      const wsJson = JSON.stringify(withSpace);
      const dropped = bm.insertPart(withSpace, 'root.children.0', 1, { type: 'value', role: 'power' });
      eq('a part dropped beside a user Space keeps the Space', dropped.ok && dropped.design.root.children[0].children,
        [{ type: 'spacer', style: { grow: 1 } }, { type: 'value', role: 'power' }]);
      ok('…a row holding only a Space does not count as an empty one', !bm.holdsOnlyPlaceholder(withSpace.root.children[0]));
      const fresh = bm.insertPart(withSpace, 'root', 1, rowItem2);
      const filled = bm.insertPart(fresh.design, 'root.children.1', 0, { type: 'value', role: 'power' });
      eq('…while a fresh Row\'s placeholder is still replaced', filled.ok && filled.design.root.children[1].children, [{ type: 'value', role: 'power' }]);
      const spaced = bm.insertPart(fresh.design, 'root.children.1', 0, space);
      eq('…and a Space dropped into a fresh Row replaces its placeholder too', spaced.ok && spaced.design.root.children[1].children, [{ type: 'spacer', style: { grow: 1 } }]);
      const moved = bm.movePart({ ...withSpace, root: { ...withSpace.root, children: [...withSpace.root.children, rowItem2,
        { type: 'text', source: 'name' }] } }, 'root.children.0.children.0', 'root.children.1', 0);
      eq('…a Space moved into a fresh Row replaces its placeholder, and the row it left goes', moved.ok && moved.design.root.children,
        [{ type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'spacer', style: { grow: 1 } }] }, { type: 'text', source: 'name' }]);
      const delSpace = bm.deletePart({ name: 'x', root: { type: 'column', children: [space] } }, 'root.children.0');
      eq('…deleting a Space that is the tile\'s only part leaves the placeholder', delSpace.ok && delSpace.design.root.children, [{ type: 'spacer' }]);
      eq('…the inputs are never written', JSON.stringify(withSpace), wsJson);

      // Labels.
      eq('labels: bar, icon, Label (its text, cut at 20), Space',
        [bm.nodeLabel({ type: 'bar', role: 'battery' }), bm.nodeLabel({ type: 'bar', role: 'cover', channel: 2 }), bm.nodeLabel({ type: 'bar', role: 'energy' }),
          bm.nodeLabel({ type: 'bar' }), bm.nodeLabel({ type: 'icon', role: 'state' }), bm.nodeLabel({ type: 'icon', role: 'online' }),
          bm.nodeLabel({ type: 'icon', role: 'power' }), bm.nodeLabel({ type: 'icon', entity: 'sensor.x' }),
          bm.nodeLabel({ type: 'badge', text: 'Label' }), bm.nodeLabel({ type: 'badge', text: 'Þvottavélin er búin núna' }),
          bm.nodeLabel({ type: 'badge', text: '12345678901234567890' }), bm.nodeLabel({ type: 'badge', role: 'battery' }), bm.nodeLabel({ type: 'badge' }),
          bm.nodeLabel(space), bm.nodeLabel({ type: 'spacer' })],
        ['Battery bar', 'Position bar 2', 'Energy bar', 'Bar', 'State icon', 'Online icon', 'Power icon', 'Icon',
          'Label', 'Þvottavélin er búin…', '12345678901234567890', 'Battery label', 'Label', 'Space', 'Space']);
      eq('bar roles: readings with a range the devices have, the node\'s own kept',
        [bm.barRoles(rich), bm.barRoles(roles), bm.barRoles(roles, 'humidity')],
        [['power', 'brightness', 'humidity', 'battery', 'signal', 'cover'], ['power', 'battery'], ['power', 'battery', 'humidity']]);
      eq('icon roles: state, battery, signal, online, update where the devices have them',
        [bm.iconRoles(rich), bm.iconRoles(roles), bm.iconRoles({ device: [], channel: [], maxChannels: 0 }, 'power')],
        [['state', 'battery', 'signal', 'online', 'update'], ['state', 'battery', 'online'], ['power']]);
      ok('barBoundPatch is the slider\'s rule', bm.barBoundPatch === bm.sliderBoundPatch);
      {
        const yb = { name: 'x', applies_to: ['sensor'], root: { type: 'row', children: [{ type: 'text', source: 'name' },
          { type: 'bar', role: 'battery', orientation: 'vertical', min: 10, style: { grow: 1 } }] } };
        const ybJson = JSON.stringify(yb);
        const r1 = um.updateNode(yb, 'root.children.1', bm.barBoundPatch('max', '5'));
        ok('a bar\'s Max below its Min is refused, with a reason', !r1.ok && /greater than min/.test(r1.reason), JSON.stringify(r1));
        eq('…and the design is unchanged', JSON.stringify(yb), ybJson);
        const r2 = um.updateNode(yb, 'root.children.1', bm.barBoundPatch('max', '90'));
        eq('a Max above it keeps the orientation, Min and grow', r2.ok && r2.design.root.children[1],
          { type: 'bar', role: 'battery', orientation: 'vertical', min: 10, style: { grow: 1 }, max: 90 });
        const r3 = um.updateNode(yb, 'root.children.1', { orientation: undefined });
        eq('Direction Horizontal removes the orientation (the default)', r3.ok && 'orientation' in r3.design.root.children[1], false);
      }
      {
        // What the chosen device lacks.
        const sensorDev = dev('Baðherbergi', ht);
        const relayDev = dev('Eldhús', pm);
        const rs = rl.resolveRoles(sensorDev, states, {});
        const rr = rl.resolveRoles(relayDev, states, {});
        const md = { name: 'x', applies_to: ['relay', 'sensor'], root: { type: 'column', children: [
          { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
          { type: 'bar', role: 'battery', style: { grow: 1 } }, { type: 'icon', role: 'online' }, { type: 'badge', text: 'Label' },
          { type: 'value', entity: 'sensor.gone' }] } };
        eq('missingFor: the battery bar on a relay; the online icon, the label and a fixed entity never',
          bm.missingFor(md, rr), [{ path: 'root.children.1', role: 'battery', label: 'Battery bar' }]);
        eq('…on the sensor, the switch', bm.missingFor(md, rs).map(m => m.label), ['Switch']);
        eq('missingLine names the reading and the part', bm.missingLine(md, rr, 'Eldhús'),
          'Eldhús has no Battery reading, so the card leaves out: Battery bar.');
        eq('…nothing missing, no line', bm.missingLine({ name: 'x', root: { type: 'row', children: [{ type: 'bar', role: 'power' }] } }, rr, 'Eldhús'), undefined);
        eq('…two readings', bm.missingLine({ name: 'x', root: { type: 'row', children: [{ type: 'bar', role: 'battery' }, { type: 'icon', role: 'signal' },
          { type: 'bar', role: 'battery' }] } }, rr, 'Eldhús'), 'Eldhús has no Battery or Signal reading, so the card leaves out: Battery bar, Signal icon.');
        eq('…a channel role on a channel the device lacks', bm.missingFor({ name: 'x', root: { type: 'row', children: [{ type: 'value', role: 'power', channel: 2 }] } }, rr).length, 1);
        eq('…inside an each, a role any channel has is there', bm.missingFor({ name: 'x', root: { type: 'each', of: 'channels', children: [{ type: 'value', role: 'power' }] } }, rr), []);
        {
          // A fixed channel the device does not have.
          const ch2 = { name: 'x', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' },
            { type: 'value', role: 'power', channel: 2 }, { type: 'toggle', role: 'state', channel: 2 }, { type: 'bar', role: 'battery' }] } };
          eq('missingFor names a fixed channel the device lacks, with the channel', bm.missingFor(ch2, rr), [
            { path: 'root.children.1', role: 'power', label: 'Power value 2', channel: 2 },
            { path: 'root.children.2', role: 'state', label: 'Switch 2', channel: 2 },
            { path: 'root.children.3', role: 'battery', label: 'Battery bar' }]);
          eq('missingLine: "This device has no channel 2", in the one line',
            bm.missingLine({ name: 'x', root: { type: 'row', children: [{ type: 'value', role: 'power', channel: 2 }] } }, rr, ''),
            'This device has no channel 2, so the card leaves out: Power value 2.');
          eq('…with a missing reading too, both in one line', bm.missingLine(ch2, rr, 'Eldhús'),
            'Eldhús has no channel 2 and no Battery reading, so the card leaves out: Power value 2, Switch 2, Battery bar.');
          eq('…two channels', bm.missingLine({ name: 'x', root: { type: 'row', children: [{ type: 'value', role: 'power', channel: 3 },
            { type: 'value', role: 'power', channel: 2 }] } }, rr, 'Eldhús'), 'Eldhús has no channel 2 or 3, so the card leaves out: Power value 3, Power value 2.');
          const two = dev('Herbergi', [E('switch.herb_switch_0'), E('switch.herb_switch_1'), E('sensor.herb_switch_0_power'), E('sensor.herb_switch_1_power')]);
          const twoS = { ...states, 'switch.herb_switch_0': { state: 'on', attributes: {} }, 'switch.herb_switch_1': { state: 'off', attributes: {} },
            'sensor.herb_switch_0_power': { state: '60', attributes: { device_class: 'power', unit_of_measurement: 'W' } },
            'sensor.herb_switch_1_power': { state: '0', attributes: { device_class: 'power', unit_of_measurement: 'W' } } };
          const r2 = rl.resolveRoles(two, twoS, {});
          eq('(the 2-channel fixture has two channels with power)', r2.channels.map(c => [!!c.state, !!c.power]), [[true, true], [true, true]]);
          eq('…on a device with channel 2, nothing but the battery is missing', bm.missingFor(ch2, r2).map(m => m.label), ['Battery bar']);
          // missingFor lists exactly what the card leaves out, for fixed channels too.
          const leaves = ch2.root.children.map((c, i) => [`root.children.${i}`, c]).filter(([, n]) => n.role !== undefined).map(([p]) => p);
          for (const [device, r, s] of [[relayDev, rr, states], [two, r2, twoS]]) {
            const out = new Set(); const walk = (n) => { if (!n) return; out.add(n.path); (n.children ?? []).forEach(walk); };
            walk(xp.expandDesign(dc.compiledFor(ch2), device, r, s).root);
            eq(`…a fixed channel: missingFor is exactly what the card leaves out (${device.name})`, bm.missingFor(ch2, r).map(m => m.path), leaves.filter(p => !out.has(p)));
          }
        }
        // The rule matches the card: what missingFor lists is exactly what expandDesign leaves out.
        const drawnPaths = (dsg, device, r) => { const out = new Set(); const walk = (n) => { if (!n) return; out.add(n.path); (n.children ?? []).forEach(walk); };
          walk(xp.expandDesign(dc.compiledFor(dsg), device, r, states).root); return out; };
        for (const [device, r] of [[relayDev, rr], [sensorDev, rs]]) {
          const drawn = drawnPaths(md, device, r);
          const roleLeaves = md.root.children.flatMap((c, i) => c.children ? c.children.map((g, j) => [`root.children.${i}.children.${j}`, g]) : [[`root.children.${i}`, c]])
            .filter(([, n]) => n.role !== undefined).map(([path]) => path);
          eq(`…what missingFor lists is exactly what the card leaves out (${device.name})`,
            bm.missingFor(md, r).map(m => m.path), roleLeaves.filter(path => !drawn.has(path)));
        }
      }
      {
        // Per channel: the part, where it is offered, and that it validates.
        const each = p2.find(p => p.id === 'each');
        eq('the Per channel part, verbatim', each, { id: 'each', label: 'Per channel', group: 'layout',
          node: { type: 'each', of: 'channels', children: [{ type: 'spacer' }] } });
        ok('…it passes validateDesign as the root, in a row and in a column', [each.node, { type: 'row', children: [each.node] },
          { type: 'column', children: [{ type: 'text', source: 'name' }, each.node] }].every(root => dv.validateDesign({ name: 'x', applies_to: ['relay'], root }).ok));
        ok('…and a fresh one holds only the placeholder, like a fresh Row', bm.holdsOnlyPlaceholder(each.node));
        eq('…the outline calls it "Per channel"', bm.nodeLabel(each.node), 'Per channel');
        eq('…not offered to a fleet with only single-output, no-channel-role devices',
          [upl.paletteFor(bareR).some(p => p.id === 'each'), upl.paletteFor({ device: ['online', 'battery'], channel: [], maxChannels: 1 }).some(p => p.id === 'each'),
            upl.paletteFor(empty).some(p => p.id === 'each')], [false, false, false]);
        eq('…offered when a device has more than one channel, or any channel role',
          [upl.paletteFor({ device: ['online'], channel: [], maxChannels: 2 }).some(p => p.id === 'each'),
            upl.paletteFor(upl.rolesAvailable([dev('Eldhús', pm)], states, {})).some(p => p.id === 'each')], [true, true]);
      }
    }

    eq('newDesignId slugs the name', upl.newDesignId('Loftljós í Eldhúsi', []), 'loftljos_i_eldhusi');
    eq('a clash takes _2, then _3', [upl.newDesignId('Stofa', ['stofa']), upl.newDesignId('Stofa', ['stofa', 'stofa_2'])], ['stofa_2', 'stofa_3']);
    ok('newDesignId(\'None\', []) is never none', upl.newDesignId('None', []) !== 'none');
    eq('none becomes none_2', upl.newDesignId('none', []), 'none_2');
    {
      // A name whose slug is a key Object.prototype carries, or `prototype`,
      // steps past it as `none` does: every id newDesignId gives is usable.
      const names = [...Object.getOwnPropertyNames(Object.prototype), 'prototype', 'Prototype', 'Constructor', 'toString', 'valueOf', 'hasOwnProperty'];
      const bad = names.map(n => [n, upl.newDesignId(n, [])]).filter(([, id]) => !co.isUsableDesignId(id));
      eq('newDesignId never gives an id isUsableDesignId refuses', bad, []);
      eq('…Prototype and Constructor take _2', [upl.newDesignId('Prototype', []), upl.newDesignId('Constructor', ['constructor_2'])], ['prototype_2', 'constructor_3']);
    }
    eq('Icelandic letters are spelled out', upl.newDesignId('Þvottahús ÆÐ', []), 'thvottahus_aed');
    eq('nothing usable gives design', [upl.newDesignId('', []), upl.newDesignId('!!!', ['design'])], ['design', 'design_2']);
    {
      // With the account unread, the ids it holds are unknown: a new id must not take one.
      const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
      eq('account unread: the id takes a 4-character random suffix (a-z, 0-9)',
        upl.newDesignId('Stofa', [], false, seq(0, 0.5, 0.99, 0.1)), 'stofa_as9d');
      eq('…a random() of 1 or more still picks a character', upl.newDesignId('Stofa', [], false, seq(1, 0, 0, 0)), 'stofa_aaaa');
      ok('…Math.random by default', /^loftljos_[a-z0-9]{4}$/.test(upl.newDesignId('Loftljós', [], false)));
      eq('…a clash still takes _2', upl.newDesignId('Stofa', ['stofa_as9d'], false, seq(0, 0.5, 0.99, 0.1)), 'stofa_as9d_2');
      eq('…none gets its suffix too, so it is never none', upl.newDesignId('none', [], false, seq(0)), 'none_aaaa');
      eq('account read (the default): no suffix', [upl.newDesignId('Stofa', [], true, seq(0.5)), upl.newDesignId('Stofa', [])], ['stofa', 'stofa']);
    }
  }

  console.log('\ndesigner preview — pickPreviewDevices');
  {
    const E = (entity_id) => ({ entity_id, domain: entity_id.split('.')[0], state: 'on', attributes: {} });
    const dev = (name, model, entities) => ({ device_id: 'id_' + name, name, model, integration: 'shelly', isShelly: true, manufacturer: 'Shelly', entities });
    const pm1 = dev('Eldhúsljós', 'Shelly Plus 1PM', [E('switch.eldhusljos_switch_0')]);
    const pm2a = dev('Stofa A', 'Shelly Plus 2PM', [E('switch.stofa_a_switch_0'), E('switch.stofa_a_switch_1')]);
    const pm2b = dev('Stofa B', 'Shelly Plus 2PM', [E('switch.stofa_b_switch_0'), E('switch.stofa_b_switch_1')]);
    const plug = dev('Útiinnstunga', 'Shelly Plus Plug S', [E('switch.uti_switch_0')]);
    const ht = dev('Baðherbergi', 'Shelly H&T', [E('sensor.bad_t')]);
    const on = { state: 'on', attributes: {} };
    const states = {
      'switch.eldhusljos_switch_0': on, 'switch.stofa_a_switch_0': on, 'switch.stofa_a_switch_1': on,
      'switch.stofa_b_switch_0': on, 'switch.stofa_b_switch_1': on,
      'switch.uti_switch_0': { state: 'unavailable', attributes: {} },
      'sensor.bad_t': { state: '21', attributes: { device_class: 'temperature' } },
    };
    const all = [plug, pm2b, ht, pm2a, pm1];
    const profs = ['relay', 'plug'];
    eq('fixture profiles', [pm1, pm2a, plug, ht].map(d => h.getDeviceProfile(d).type), ['relay', 'relay', 'plug', 'sensor']);
    const names = (list) => list.map(d => d.name);
    eq('1PM, 2PM, 2PM, offline plug → the 1PM, one 2PM, the offline plug',
      names(upp.pickPreviewDevices(all, states, profs, [])), ['Eldhúsljós', 'Stofa A', 'Útiinnstunga']);
    eq('pinned come first, in pinned order, and cover their channel count',
      names(upp.pickPreviewDevices(all, states, profs, ['id_Stofa B', 'id_gone', 'id_Eldhúsljós'])), ['Stofa B', 'Eldhúsljós', 'Útiinnstunga']);
    eq('a device whose type is not chosen is never picked',
      names(upp.pickPreviewDevices(all, states, ['sensor'], ['id_Stofa A'])), ['Baðherbergi']);
    eq('max caps the list', names(upp.pickPreviewDevices(all, states, profs, [], 2)), ['Eldhúsljós', 'Stofa A']);
    eq('no device of the chosen kind gives an empty list', upp.pickPreviewDevices(all, states, ['cover'], []), []);
    eq('the order of the input does not matter',
      names(upp.pickPreviewDevices([pm1, pm2a, pm2b, plug, ht], states, profs, [])), ['Eldhúsljós', 'Stofa A', 'Útiinnstunga']);
    // The workbench's one device: a design with a per-channel block is shown on
    // the online device with the most channels, so its repeats are seen.
    eq('pickBenchDevice: with a per-channel block, the online device with the most channels (name order on a tie)',
      [upp.pickBenchDevice([pm1, pm2b, plug, pm2a], states, true)?.name, upp.pickBenchDevice([pm1, plug], states, true)?.name],
      ['Stofa A', 'Eldhúsljós']);
    eq('…without one, the preview\'s first pick', upp.pickBenchDevice([pm2b, pm1, pm2a, plug], states, false)?.name,
      upp.pickPreviewDevices([pm2b, pm1, pm2a, plug], states, [], [], 1)[0]?.name);
    eq('…none at all, none', upp.pickBenchDevice([], states, true), undefined);
    const repick = (o) => upp.benchNeedsPick({ inList: true, userPicked: false, perChannelBefore: false, perChannelNow: false, ...o });
    eq('benchNeedsPick: the device left the list (or none was chosen yet) → pick again, whoever chose it',
      [repick({ inList: false }), repick({ inList: false, userPicked: true })], [true, true]);
    eq('…the design gains its first Per channel block and the device was picked for the user → pick again',
      repick({ perChannelNow: true }), true);
    eq('…but never over the user\'s own pick', repick({ perChannelNow: true, userPicked: true }), false);
    eq('…a design that already had a block, or still has none, keeps its device',
      [repick({ perChannelBefore: true, perChannelNow: true }), repick({}), repick({ perChannelBefore: true })], [false, false, false]);
    eq('the preview shows a 2-channel device for a design with a per-channel block (one per channel count)',
      upp.pickPreviewDevices(all, states, profs, []).some(d => d.name === 'Stofa A'), true);
  }

  console.log('\ndesigner config — publish, unpublish, use on');
  {
    const deepFreeze = (o) => {
      if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); }
      return o;
    };
    const D = (text) => ({ root: { type: 'text', text } });
    const base = () => deepFreeze({
      type: 'custom:ha-device-dashboard', title: 'Heimili', theme: 'midnight', columns: 3,
      design: ['ljos', 'hiti'],
      designs: { ljos: D('Ljós'), hiti: D('Hiti') },
      views: [{ id: 'allt', name: 'Allt' }, { id: 'eldhus', name: 'Eldhús', design: 'ljos' }],
      area_styles: { Stofa: { design: 'ljos', columns: 4 }, Eldhús: { design: 'ljos' } },
      profile_styles: { relay: { design: ['hiti', 'ljos'] } },
      device_styles: { dev_lampi: { design: 'ljos' }, dev_ofn: { design: ['none', 'ljos'], confirm_off: true } },
    });

    // publishDesign
    const c0 = base();
    const p1 = co.publishDesign(c0, 'nytt', D('Nýtt'));
    eq('publishDesign sets designs[id]', p1.designs.nytt, D('Nýtt'));
    const { designs: _d0, ...rest0 } = c0;
    const { designs: _d1, ...rest1 } = p1;
    eq('publishDesign leaves every other key identical', rest1, rest0);
    eq('publishDesign keeps the other designs', Object.keys(p1.designs), ['ljos', 'hiti', 'nytt']);
    ok('publishDesign returns a new object and leaves the input alone', p1 !== c0 && !('nytt' in c0.designs));
    ok('publishing the same design again is a no-op (same object)', co.publishDesign(p1, 'nytt', D('Nýtt')) === p1);
    ok('publishing changed content replaces it', co.publishDesign(p1, 'nytt', D('Annað')).designs.nytt.root.text === 'Annað');
    for (const bad of ['none', '__proto__', 'constructor', 'prototype', 'toString', '', ' bil']) {
      ok(`publishDesign refuses the id ${JSON.stringify(bad)}`, co.publishDesign(c0, bad, D('x')) === c0);
    }
    ok('publishDesign refuses a design that fails validateDesign', co.publishDesign(c0, 'brotid', { root: { type: 'nope' } }) === c0);
    ok('whyNotPublishable says why', typeof co.whyNotPublishable('brotid', { root: { type: 'nope' } }) === 'string'
      && co.whyNotPublishable('gott', D('x')) === undefined && /none/.test(co.whyNotPublishable('none', D('x'))));
    eq('publishDesign creates designs when the card has none',
      co.publishDesign(deepFreeze({ type: 'custom:ha-device-dashboard' }), 'ljos', D('Ljós')),
      { type: 'custom:ha-device-dashboard', designs: { ljos: D('Ljós') } });
    eq('publishedStatus: unpublished / same / differs',
      [co.publishedStatus(c0, 'nytt', D('Nýtt')), co.publishedStatus(p1, 'nytt', D('Nýtt')), co.publishedStatus(p1, 'nytt', D('Annað'))],
      ['unpublished', 'same', 'differs']);
    ok('PUBLISH_NOTE names saving the dashboard', /saved/.test(co.PUBLISH_NOTE));

    // unpublishDesign
    const u = co.unpublishDesign(c0, 'ljos');
    eq('unpublish removes designs[id] only', u.config.designs, { hiti: D('Hiti') });
    eq('a card list loses the id and a single id left is a string', u.config.design, 'hiti');
    eq('a view holding only the id loses the key', u.config.views, [{ id: 'allt', name: 'Allt' }, { id: 'eldhus', name: 'Eldhús' }]);
    eq('a room keeps its other keys; a room left empty is removed', u.config.area_styles, { Stofa: { columns: 4 } });
    eq('a type list loses the id', u.config.profile_styles, { relay: { design: 'hiti' } });
    eq('none is kept; a device left empty is removed', u.config.device_styles, { dev_ofn: { design: 'none', confirm_off: true } });
    eq('removedFrom names every rung, card first',
      u.removedFrom.map(ds.scopeKey),
      ['global', 'view:eldhus', 'room:Stofa', 'room:Eldhús', 'type:relay', 'device:dev_lampi', 'device:dev_ofn']);
    eq('unpublish leaves keys it does not own identical', [u.config.title, u.config.theme, u.config.columns], ['Heimili', 'midnight', 3]);
    {
      const two = deepFreeze({ design: ['a', 'b'], area_styles: { Stofa: { design: 'a' } }, designs: { a: D('A'), b: D('B') } });
      const r = co.unpublishDesign(two, 'a');
      eq('unpublish of an id at card (list) and room (string) removes both', [r.config.design, r.config.area_styles], ['b', undefined]);
      eq('…and reports both', r.removedFrom.map(ds.scopeKey), ['global', 'room:Stofa']);
      eq('the last design gone removes designs', 'designs' in co.unpublishDesign(deepFreeze({ designs: { a: D('A') } }), 'a').config, false);
    }
    {
      const r = co.unpublishDesign(c0, 'none');
      ok('unpublish never removes none', r.config === c0 && r.removedFrom.length === 0);
      const r2 = co.unpublishDesign(c0, 'ekkert');
      ok('unpublishing an unknown id returns the same config', r2.config === c0 && r2.removedFrom.length === 0);
    }

    // setUseOn
    const bare = deepFreeze({ type: 'custom:ha-device-dashboard', designs: { ljos: D('Ljós'), hiti: D('Hiti') }, views: [{ id: 'allt', name: 'Allt' }] });
    const s1 = co.setUseOn(bare, 'ljos', { kind: 'everywhere' }, true);
    eq('everywhere sets the card rung, as a string', s1.design, 'ljos');
    ok('setUseOn twice is idempotent (same object back)', co.setUseOn(s1, 'ljos', { kind: 'everywhere' }, true) === s1);
    const s2 = co.setUseOn(s1, 'hiti', { kind: 'everywhere' }, true);
    eq('a second id extends the rung to a list, keeping the first', s2.design, ['ljos', 'hiti']);
    eq('removing one of two leaves a string', co.setUseOn(s2, 'ljos', { kind: 'everywhere' }, false).design, 'hiti');
    const s3 = co.setUseOn(s1, 'ljos', { kind: 'everywhere' }, false);
    ok('removing the last id deletes the key rather than leaving []', !('design' in s3));
    eq('…and the rest of the config is as it was', s3, bare);
    eq('added before none, so the lookup reaches it',
      co.setUseOn(deepFreeze({ design: 'none' }), 'ljos', { kind: 'everywhere' }, true).design, ['ljos', 'none']);
    eq('added before the first none of a list',
      co.setUseOn(deepFreeze({ design: ['a', 'none', 'b'] }), 'ljos', { kind: 'everywhere' }, true).design, ['a', 'ljos', 'none', 'b']);
    eq('removing leaves none alone',
      co.setUseOn(deepFreeze({ design: ['ljos', 'none'] }), 'ljos', { kind: 'everywhere' }, false).design, 'none');
    const r1 = co.setUseOn(bare, 'ljos', { kind: 'room', area: 'Eldhús' }, true);
    eq('a room rung is created when needed', r1.area_styles, { 'Eldhús': { design: 'ljos' } });
    ok('…and removing it again takes the block and the map it created', !('area_styles' in co.setUseOn(r1, 'ljos', { kind: 'room', area: 'Eldhús' }, false)));
    {
      // The room pills name the unassigned bucket '' (NO_AREA); the cascade reads
      // its styles from area_styles['No Area'] (NO_AREA_STYLE_KEY).
      const nr = co.setUseOn(bare, 'ljos', { kind: 'room', area: vf.NO_AREA }, true);
      eq('No room (area "") is written under area_styles["No Area"]', nr.area_styles, { [cas.NO_AREA_STYLE_KEY]: { design: 'ljos' } });
      const roomless = { device_id: 'dev_rofi', name: 'Rofi', area: undefined, entities: [] };
      eq('…which the cascade picks up for a device with no room',
        cas.designCandidates({ config: nr, device: roomless, profile: 'relay' }), ['ljos']);
      eq('…and a device in a room is not affected',
        cas.designCandidates({ config: nr, device: { ...roomless, area: 'Stofa' }, profile: 'relay' }), []);
      eq('usesOf reports it back as area ""', co.usesOf(nr, 'ljos'), [{ kind: 'room', area: '' }]);
      ok('setUseOn(…, false) with area "" removes it again', !('area_styles' in co.setUseOn(nr, 'ljos', { kind: 'room', area: '' }, false)));
      ok('…and adding it twice is idempotent', co.setUseOn(nr, 'ljos', { kind: 'room', area: '' }, true) === nr);
      eq('unpublish reports that rung as room "" too, like usesOf',
        co.unpublishDesign(nr, 'ljos').removedFrom, [{ kind: 'room', name: '' }]);
      eq('a literal "" key is not a rung the card reads, so usesOf skips it',
        co.usesOf(deepFreeze({ area_styles: { '': { design: 'ljos' } } }), 'ljos'), []);
      const fav = co.setUseOn(bare, 'ljos', { kind: 'room', area: cas.FAVOURITES_STYLE_KEY }, true);
      eq('Favourites passes through as its own key', fav.area_styles, { Favourites: { design: 'ljos' } });
      eq('…and the Favourites strip picks it up',
        cas.designCandidates({ config: fav, device: { ...roomless, area: 'Stofa' }, profile: 'relay', areaKey: cas.FAVOURITES_STYLE_KEY }), ['ljos']);
      eq('…and usesOf reports it as Favourites', co.usesOf(fav, 'ljos'), [{ kind: 'room', area: 'Favourites' }]);
    }
    eq('a room keeps its other keys when the design goes',
      co.setUseOn(deepFreeze({ area_styles: { Stofa: { design: 'ljos', columns: 4 }, Bílskúr: { columns: 2 } } }), 'ljos', { kind: 'room', area: 'Stofa' }, false).area_styles,
      { Stofa: { columns: 4 }, 'Bílskúr': { columns: 2 } });
    const dv1 = co.setUseOn(bare, 'ljos', { kind: 'device', id: 'dev_lampi' }, true);
    eq('a device rung', dv1.device_styles, { dev_lampi: { design: 'ljos' } });
    ok('removing it leaves no empty device_styles', !('device_styles' in co.setUseOn(dv1, 'ljos', { kind: 'device', id: 'dev_lampi' }, false)));
    const v1 = co.setUseOn(bare, 'hiti', { kind: 'view', id: 'allt' }, true);
    eq('a view rung', v1.views, [{ id: 'allt', name: 'Allt', design: 'hiti' }]);
    ok('a view that does not exist is not created', co.setUseOn(bare, 'hiti', { kind: 'view', id: 'engin' }, true) === bare);
    {
      const dupViews = deepFreeze({ views: [{ id: 'v', name: 'A' }, { id: 'v', name: 'B', design: 'ljos' }, { name: 'C' }] });
      ok('a view id shared by two views is written to neither',
        co.setUseOn(dupViews, 'hiti', { kind: 'view', id: 'v' }, true) === dupViews
        && co.setUseOn(dupViews, 'ljos', { kind: 'view', id: 'v' }, false) === dupViews);
      ok('a view UseOn without an id writes no id-less view',
        co.setUseOn(dupViews, 'hiti', { kind: 'view', id: undefined }, true) === dupViews);
    }
    ok('setUseOn(…, false) where the id is not set is a no-op', co.setUseOn(bare, 'ljos', { kind: 'room', area: 'Stofa' }, false) === bare);
    ok('setUseOn refuses none and __proto__',
      co.setUseOn(bare, 'none', { kind: 'everywhere' }, true) === bare
      && co.setUseOn(bare, '__proto__', { kind: 'everywhere' }, true) === bare
      && co.setUseOn(bare, 'ljos', { kind: 'room', area: '__proto__' }, true) === bare);
    ok('a room block that is not an object is not rewritten',
      co.setUseOn(deepFreeze({ area_styles: { Stofa: 'rusl' } }), 'ljos', { kind: 'room', area: 'Stofa' }, true).area_styles.Stofa === 'rusl');

    // usesOf
    eq('usesOf lists card, views, rooms, devices (no type rung)', co.usesOf(c0, 'ljos'), [
      { kind: 'everywhere' }, { kind: 'view', id: 'eldhus' },
      { kind: 'room', area: 'Stofa' }, { kind: 'room', area: 'Eldhús' },
      { kind: 'device', id: 'dev_lampi' }, { kind: 'device', id: 'dev_ofn' },
    ]);
    eq('usesOf of an unused id is empty', co.usesOf(c0, 'ekkert'), []);
    eq('usesOf never answers for none', co.usesOf(c0, 'none'), []);
  }

  console.log('\ndesigner store — account storage with a browser fallback');
  {
    const KEY = 'ha_device_dashboard_designs';
    const D = (text) => ({ root: { type: 'text', text } });
    const P = (id, updated, text = id) => ({ id, design: D(text), updated });
    const clone = (v) => JSON.parse(JSON.stringify(v));
    const fakeHass = (value, opts = {}) => {
      const h = {
        value, failGet: !!opts.failGet, failSet: !!opts.failSet, sets: 0, calls: [],
        failSetTimes: opts.failSetTimes ?? 0,
        callWS(msg) {
          // A real round trip: the reply arrives later, so overlapping calls interleave.
          const later = (fn) => (opts.delay ? new Promise((res, rej) => setTimeout(() => { try { res(fn()); } catch (e) { rej(e); } }, opts.delay)) : Promise.resolve().then(fn));
          h.calls.push(msg.type);
          if (opts.throwSync) throw new Error('not connected');
          if (msg.type === 'frontend/get_user_data') {
            if (msg.key !== KEY) return Promise.reject(new Error('wrong key'));
            if (h.failGet) return Promise.reject(new Error('no'));
            const snapshot = clone(h.value);   // read now, answered later
            return later(() => ({ value: snapshot }));
          }
          if (msg.type === 'frontend/set_user_data') {
            if (msg.key !== KEY) return Promise.reject(new Error('wrong key'));
            if (h.failSet) return Promise.reject(new Error('refused'));
            if (h.failSetTimes > 0) { h.failSetTimes--; return Promise.reject(new Error('refused once')); }
            return later(() => { h.sets++; h.value = clone(msg.value); return null; });
          }
          return Promise.reject(new Error('unknown'));
        },
      };
      return h;
    };
    const fakeStorage = (text, opts = {}) => {
      const s = {
        text: text ?? null, failGet: !!opts.failGet, failSet: !!opts.failSet,
        getItem(k) { if (s.failGet) throw new Error('SecurityError'); return k === KEY ? s.text : null; },
        setItem(k, v) { if (s.failSet) throw new Error('QuotaExceededError'); if (k === KEY) s.text = String(v); },
      };
      return s;
    };
    const ids = (list) => list.map(d => d.id);
    const browserIds = (s) => (JSON.parse(s.text).designs || []).map(d => d.id);

    {
      const h = fakeHass(null), s = fakeStorage(null);
      const store = ust.createUserStore(h, s);
      eq('save with Home Assistant answering → where: account', await store.save(P('ljos', '2026-12-20T10:00:00Z')), { where: 'account' });
      eq('…stored as { version: 1, designs }', [h.value.version, h.value.designs.map(d => d.id)], [1, ['ljos']]);
      eq('…and the browser is left alone', s.text, null);
      eq('list returns it', ids(await store.list()), ['ljos']);
    }
    {
      // Home Assistant refuses the write.
      const h = fakeHass({ version: 1, designs: [P('eldra', '2026-12-19T09:00:00Z')] }, { failSet: true });
      const s = fakeStorage(null);
      const store = ust.createUserStore(h, s);
      eq('set_user_data rejects → where: browser', await store.save(P('nytt', '2026-12-20T10:00:00Z')), { where: 'browser' });
      eq('…the design is in storage', browserIds(s), ['nytt']);
      eq('…the earlier account copy is untouched', h.value.designs.map(d => d.id), ['eldra']);
      eq('…and both are listed, newest first', ids(await store.list()), ['nytt', 'eldra']);
      h.failSet = false;
      eq('Home Assistant answering again still lists the browser-only design', ids(await store.list()), ['nytt', 'eldra']);
      await store.save(P('thridja', '2026-12-20T11:00:00Z'));
      eq('a later account save does not drop it', ids(await store.list()), ['thridja', 'nytt', 'eldra']);
      eq('…and the browser copy is still there', browserIds(s), ['nytt']);
    }
    {
      const h = fakeHass({ version: 1, designs: [P('eldra', '2026-12-19T09:00:00Z')] }, { failGet: true });
      const s = fakeStorage(null);
      const store = ust.createUserStore(h, s);
      eq('a failed read is not followed by a write (no clobbering) → browser', await store.save(P('nytt', '2026-12-20T10:00:00Z')), { where: 'browser' });
      ok('…set_user_data was never called', !h.calls.includes('frontend/set_user_data') && h.value.designs[0].id === 'eldra');
      eq('list still answers from the browser', ids(await store.list()), ['nytt']);
      const all = await store.listAll();
      eq('listAll says the account was not read', [ids(all.designs), all.accountRead], [['nytt'], false]);
      h.failGet = false;
      eq('…and that it was, once Home Assistant answers', [ids((await store.listAll()).designs), (await store.listAll()).accountRead], [['nytt', 'eldra'], true]);
    }
    {
      const h = fakeHass(null, { throwSync: true }), s = fakeStorage(null);
      const store = ust.createUserStore(h, s);
      eq('callWS throwing synchronously falls back too', await store.save(P('ljos', '2026-12-20T10:00:00Z')), { where: 'browser' });
    }
    {
      const h = fakeHass({ version: 1, designs: [P('eldra', '2026-12-19T09:00:00Z')] }, { failSet: true });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('vafri', '2026-12-18T09:00:00Z')] }), { failSet: true });
      const store = ust.createUserStore(h, s);
      let err;
      try { await store.save(P('nytt', '2026-12-20T10:00:00Z')); } catch (e) { err = e; }
      ok('neither place takes it → save rejects with a message', err instanceof Error && /could not be saved/.test(err.message));
      eq('…and nothing already saved is lost', ids(await store.list()), ['eldra', 'vafri']);
    }
    {
      const h = fakeHass({ version: 1, designs: [P('eldra', '2026-12-19T09:00:00Z')] });
      const s = fakeStorage('x', { failGet: true });
      const store = ust.createUserStore(h, s);
      eq('localStorage throwing on read: list still answers from the account', ids(await store.list()), ['eldra']);
      let threw = false, gone;
      try { gone = await store.remove('eldra'); } catch { threw = true; }
      ok('…and remove does not throw', !threw);
      eq('…and removed it from the account, and says it is gone', [h.value.designs, gone], [[], { gone: true }]);
    }
    {
      for (const garbage of ['{not json', 'null', '[1,2]', '"text"', '{"version":1,"designs":"nope"}', '42']) {
        const store = ust.createUserStore(fakeHass(null), fakeStorage(garbage));
        eq(`garbage in storage (${garbage}) is ignored`, await store.list(), []);
      }
      const mixed = {
        version: 1,
        designs: [null, 5, 'x', [],
          { id: '__proto__', design: D('a'), updated: '2026-12-20T10:00:00Z' },
          { id: 'none', design: D('a'), updated: '2026-12-20T10:00:00Z' },
          { id: 'strengur', design: 'ekki hönnun', updated: '2026-12-20T10:00:00Z' },
          { id: 'tima_vantar', design: D('a') },
          { id: 'gott', design: D('Gott'), updated: '2026-12-20T10:00:00Z', publishedAs: 'gott' },
          { id: 'brotid', design: { root: { type: 'nope' } }, updated: '2026-12-20T09:00:00Z', publishedAs: 'none' },
        ],
      };
      const h = fakeHass(mixed), s = fakeStorage('{"version":1,"designs":[{"id":7}]}');
      const store = ust.createUserStore(h, s);
      const listed = await store.list();
      eq('a corrupt entry does not take the others down', ids(listed), ['gott', 'brotid']);
      eq('publishedAs is kept when usable and dropped when not', listed.map(d => d.publishedAs), ['gott', undefined]);
      ok('a design that fails validateDesign is still listed', !dv.validateDesign(listed[1].design).ok);
      await store.save(P('nytt', '2026-12-20T11:00:00Z'));
      eq('entries the store does not recognise are carried over on a write', h.value.designs.length, mixed.designs.length + 1);
      eq('account garbage (not an object) reads as empty', ids(await ust.createUserStore(fakeHass('rusl'), fakeStorage(null)).list()), []);
    }
    {
      const h = fakeHass({ version: 2, designs: [{ whatever: true }] });
      const s = fakeStorage(null);
      const store = ust.createUserStore(h, s);
      eq('a value of another version is never overwritten → browser', await store.save(P('ljos', '2026-12-20T10:00:00Z')), { where: 'browser' });
      eq('…the account value is as it was', h.value, { version: 2, designs: [{ whatever: true }] });
    }
    {
      const h = fakeHass({ version: 1, designs: [P('ljos', '2026-12-20T10:00:00Z', 'Reikningur')] });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('ljos', '2026-12-20T11:00:00Z', 'Vafri')] }));
      const store = ust.createUserStore(h, s);
      eq('newest updated wins per id', (await store.list()).map(d => d.design.root.text), ['Vafri']);
      h.value.designs[0].updated = '2026-12-20T12:00:00Z';
      eq('…either way round', (await store.list()).map(d => d.design.root.text), ['Reikningur']);
      await store.save(P('ljos', '2026-12-20T13:00:00Z', 'Nýjast'));
      eq('an account save of an id drops its stale browser copy', browserIds(s), []);
      eq('…and replaces the account entry rather than adding one', h.value.designs.map(d => d.design.root.text), ['Nýjast']);
    }
    {
      const h = fakeHass({ version: 1, designs: [P('a', '2026-12-20T10:00:00Z'), P('b', '2026-12-20T10:00:00Z')] });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('a', '2026-12-20T09:00:00Z'), P('c', '2026-12-20T09:00:00Z')] }));
      const store = ust.createUserStore(h, s);
      eq('remove takes the id out of both places, and says it is gone', [await store.remove('a'), h.value.designs.map(d => d.id), browserIds(s)], [{ gone: true }, ['b'], ['c']]);
      h.failSet = true;
      let threw = false, gone;
      try { gone = await store.remove('b'); } catch { threw = true; }
      ok('remove never rejects when Home Assistant refuses', !threw);
      eq('…it says the account kept it, and the account still holds it', [gone, h.value.designs.map(d => d.id)], [{ gone: false, where: 'account' }, ['b']]);
      eq('a design only this browser holds: no account write to refuse → gone', [await store.remove('c'), browserIds(s)], [{ gone: true }, []]);
    }
    {
      // The account refuses while this browser also has a copy: neither is
      // touched, so the row and the design stay together.
      const h = fakeHass({ version: 1, designs: [P('bada', '2026-12-20T10:00:00Z')] }, { failSet: true });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('bada', '2026-12-20T09:00:00Z')] }));
      const store = ust.createUserStore(h, s);
      eq('account refused, a browser copy too → not gone (account), both kept', [await store.remove('bada'), h.value.designs.map(d => d.id), browserIds(s)], [{ gone: false, where: 'account' }, ['bada'], ['bada']]);
      eq('…and it is still listed', ids(await store.list()), ['bada']);
    }
    {
      // Home Assistant cannot be read. The store cannot tell that from a
      // browser with no Home Assistant at all (both are a rejected callWS), and
      // the account may hold the design: nothing is touched, and it is not gone.
      const h = fakeHass({ version: 1, designs: [P('vafri', '2026-12-20T10:00:00Z')] }, { failGet: true });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('vafri', '2026-12-20T09:00:00Z')] }));
      const store = ust.createUserStore(h, s);
      eq('account unreadable → not gone (account); the browser copy is left too',
        [await store.remove('vafri'), browserIds(s), h.value.designs.map(d => d.id)], [{ gone: false, where: 'account' }, ['vafri'], ['vafri']]);
      const s2 = fakeStorage(JSON.stringify({ version: 1, designs: [P('vafri', '2026-12-20T09:00:00Z')] }));
      const store2 = ust.createUserStore(fakeHass(null), s2);
      s2.failSet = true;
      eq('the browser copy cannot be written → not gone (browser)', [await store2.remove('vafri'), browserIds(s2)], [{ gone: false, where: 'browser' }, ['vafri']]);
      const s3 = fakeStorage(JSON.stringify({ version: 1, designs: [P('vafri', '2026-12-20T09:00:00Z')] }));
      eq('an id that is not a string → not gone, nothing touched',
        [await ust.createUserStore(fakeHass(null), s3).remove(7), browserIds(s3)], [{ gone: false, where: 'browser' }, ['vafri']]);
      eq('deleteFailedText: an account refusal, or an account that could not be read',
        ush.deleteFailedText('account'), 'Could not delete it from your account. Try again.');
      eq('deleteFailedText: this browser could not let it go', ush.deleteFailedText('browser'), 'Could not delete it. Try again.');
    }
    {
      // Publish, then cancel the dashboard's edit dialog.
      const h = fakeHass(null), s = fakeStorage(null);
      const store = ust.createUserStore(h, s);
      const mine = { ...P('ljos', '2026-12-20T10:00:00Z'), publishedAs: 'ljos' };
      await store.save(mine);
      const card = Object.freeze({ type: 'custom:ha-device-dashboard' });
      const published = co.publishDesign(card, 'ljos', mine.design);
      ok('publish returns a config carrying the design', published.designs.ljos === mine.design);
      // Cancel: the published config is thrown away; the card keeps `card`.
      eq('…cancelling leaves the private copy in the store', ids(await store.list()), ['ljos']);
      eq('…and saving the dashboard leaves it too', (co.unpublishDesign(published, 'ljos'), ids(await store.list())), ['ljos']);
    }
    {
      // Two saves at once: without ordering both read [old] and the second write
      // drops the first, which had already been reported saved.
      const h = fakeHass({ version: 1, designs: [P('eldra', '2026-12-19T09:00:00Z')] }, { delay: 5 });
      const store = ust.createUserStore(h, fakeStorage(null));
      const [ra, rb] = await Promise.all([store.save(P('stofa', '2026-12-20T10:00:00Z')), store.save(P('eldhus', '2026-12-20T10:01:00Z'))]);
      eq('two overlapping saves both report the account', [ra, rb], [{ where: 'account' }, { where: 'account' }]);
      eq('…and both are in the account', h.value.designs.map(d => d.id), ['eldra', 'stofa', 'eldhus']);
      const pSave = store.save(P('bad', '2026-12-20T11:00:00Z'));
      const pRemove = store.remove('stofa');
      await Promise.all([pSave, pRemove]);
      eq('a save overlapping a remove keeps the save and does the remove', h.value.designs.map(d => d.id), ['eldra', 'eldhus', 'bad']);
      const pRemove2 = store.remove('eldra');
      const pSave2 = store.save(P('gangur', '2026-12-20T12:00:00Z'));
      await Promise.all([pRemove2, pSave2]);
      eq('…and a remove overlapping a save, the other way round', h.value.designs.map(d => d.id), ['eldhus', 'bad', 'gangur']);
    }
    {
      // A rejected operation must not stop the ones queued after it.
      const h = fakeHass(null, { delay: 2, failSetTimes: 1 });
      const store = ust.createUserStore(h, fakeStorage(null, { failSet: true }));
      const p1 = store.save(P('fyrst', '2026-12-20T10:00:00Z'));
      const p2 = store.save({ id: 'none', design: D('x'), updated: '2026-12-20T10:00:00Z' });
      const p3 = store.save(P('naest', '2026-12-20T10:01:00Z'));
      const settled = await Promise.allSettled([p1, p2, p3]);
      eq('a rejected save does not poison the queue', settled.map(r => r.status), ['rejected', 'rejected', 'fulfilled']);
      eq('…the save after it reaches the account', [settled[2].value, h.value.designs.map(d => d.id)], [{ where: 'account' }, ['naest']]);
      eq('…and list still answers', ids(await store.list()), ['naest']);
    }
    {
      let threw = false;
      try { await ust.createUserStore(fakeHass(null), fakeStorage(null)).save({ id: 'none', design: D('x'), updated: 'x' }); } catch { threw = true; }
      ok('save refuses an entry that could never be listed (id none)', threw);
    }
    {
      // create: the first save of a design new to the store never overwrites.
      const h = fakeHass({ version: 1, designs: [P('ljos', '2026-12-19T09:00:00Z', 'Gamla')] });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('vafri', '2026-12-18T09:00:00Z')] }));
      const store = ust.createUserStore(h, s);
      eq('create of a free id → stored, where: account', await store.create(P('nytt', '2026-12-20T10:00:00Z')), { where: 'account' });
      eq('…and it is in the account', h.value.designs.map(d => d.id), ['ljos', 'nytt']);
      const sets = h.sets;
      const r = await store.create(P('ljos', '2026-12-20T11:00:00Z', 'Ný'));
      eq('create of an id the account holds → refused, with every id held, read just now',
        [r.where, [...r.taken].sort(), r.accountRead], [undefined, ['ljos', 'nytt', 'vafri'], true]);
      eq('…and nothing is written: the account design is as it was', [h.sets, h.value.designs.find(d => d.id === 'ljos').design.root.text], [sets, 'Gamla']);
      const rb = await store.create(P('vafri', '2026-12-20T11:00:00Z', 'Ný'));
      eq('create of an id only this browser holds → refused too', [rb.where, rb.taken.includes('vafri')], [undefined, true]);
      eq('…the browser copy is as it was', JSON.parse(s.text).designs[0].design.root.text, 'vafri');
      // Another tab saved the name after this one's list was made: the store reads again.
      h.value.designs.push(P('seinna', '2026-12-20T12:00:00Z', 'Hinn flipinn'));
      eq('an id saved after the list was made is still refused (the store reads again)', !!(await store.create(P('seinna', '2026-12-20T12:01:00Z'))).taken, true);
      eq('…and kept', h.value.designs.find(d => d.id === 'seinna').design.root.text, 'Hinn flipinn');
    }
    {
      // create while the account cannot be read: only this browser is checked,
      // and the answer says the account was not read.
      const h = fakeHass({ version: 1, designs: [P('ljos', '2026-12-19T09:00:00Z')] }, { failGet: true });
      const s = fakeStorage(JSON.stringify({ version: 1, designs: [P('vafri', '2026-12-18T09:00:00Z')] }));
      const store = ust.createUserStore(h, s);
      const r = await store.create(P('vafri', '2026-12-20T10:00:00Z', 'Ný'));
      eq('browser path: an id this browser holds is refused, accountRead false', [r.taken, r.accountRead], [['vafri'], false]);
      eq('…a free one goes to this browser, as save would put it', await store.create(P('annad', '2026-12-20T10:00:00Z')), { where: 'browser' });
      eq('…and the account was never written', [h.calls.includes('frontend/set_user_data'), browserIds(s)], [false, ['vafri', 'annad']]);
    }
    {
      // create runs in the same one-at-a-time chain: two creates of one id at
      // once store the first and refuse the second.
      const h = fakeHass(null, { delay: 5 });
      const store = ust.createUserStore(h, fakeStorage(null));
      const [a, b] = await Promise.all([store.create(P('tvi', '2026-12-20T10:00:00Z', 'fyrri')), store.create(P('tvi', '2026-12-20T10:00:01Z', 'seinni'))]);
      eq('two overlapping creates of one id: the first is stored, the second refused', [a, !!b.taken, h.value.designs.map(d => d.design.root.text)], [{ where: 'account' }, true, ['fyrri']]);
      let threw = false;
      try { await store.create({ id: 'none', design: D('x'), updated: 'x' }); } catch { threw = true; }
      ok('create refuses an entry that could never be listed, as save does', threw);
    }
  }

  console.log('\ndesigner shell — lists, use on, fleet');
  {
    const D = (name, applies_to) => ({ name, applies_to, root: { type: 'text', text: 'x' } });
    const cfg = {
      type: 'custom:ha-device-dashboard',
      designs: { stofa_ljos: D('Stofa ljós', ['dimmer']), hiti: D('Hiti', ['climate']), nafnlaus: { root: { type: 'spacer' } } },
      design: 'hiti',
      views: [{ id: 'allt', name: 'Allt' }, { id: 'eldhus', name: '', design: 'stofa_ljos' }],
      area_styles: { Stofa: { design: 'stofa_ljos' }, 'No Area': { design: 'stofa_ljos' }, Gamalt: { design: 'stofa_ljos' } },
      device_styles: { dev_x: { design: 'stofa_ljos' } },
    };
    const priv = [
      { id: 'stofa_ljos', design: D('Stofa ljós', ['dimmer']), updated: '2026-12-20T10:00:00Z', publishedAs: 'stofa_ljos' },
      { id: 'hiti', design: D('Hiti breytt', ['climate']), updated: '2026-12-20T10:00:00Z', publishedAs: 'hiti' },
      { id: 'drog', design: D('Drög', []), updated: '2026-12-20T10:00:00Z' },
      { id: 'farinn', design: D('Farinn', ['relay']), updated: '2026-12-20T10:00:00Z', publishedAs: 'farinn' },
    ];
    eq('myDesignRows: name, kinds and whether the card holds it',
      ush.myDesignRows(priv, cfg).map(r => [r.id, r.name, r.kinds, r.published]),
      [['stofa_ljos', 'Stofa ljós', 'Dimmer', 'same'], ['hiti', 'Hiti breytt', 'TRV', 'differs'],
       ['drog', 'Drög', 'Any kind', 'no'], ['farinn', 'Farinn', 'Relay', 'no']]);
    eq('dashboardRows: config order, name or id, and whether a private copy exists',
      ush.dashboardRows(priv, cfg).map(r => [r.id, r.name, r.hasPrivate]),
      [['stofa_ljos', 'Stofa ljós', true], ['hiti', 'Hiti', true], ['nafnlaus', 'nafnlaus', false]]);
    eq('dashboardRows with no designs map is empty', ush.dashboardRows(priv, { type: 'x' }), []);
    const copy = ush.privateFromPublished(cfg, 'nafnlaus', '2026-12-20T11:00:00Z');
    eq('privateFromPublished: a copy published under its own id', [copy.id, copy.publishedAs, copy.updated], ['nafnlaus', 'nafnlaus', '2026-12-20T11:00:00Z']);
    ok('…which does not share objects with the config', copy.design !== cfg.designs.nafnlaus && copy.design.root !== cfg.designs.nafnlaus.root);
    eq('privateFromPublished: no such design', ush.privateFromPublished(cfg, 'ekki', 'x'), undefined);
    eq('privateFor: the private design published as it, else an unlinked one under its id that is the same design',
      [ush.privateFor([{ id: 'a', publishedAs: 'b' }], cfg, 'b')?.id, ush.privateFor(priv, cfg, 'stofa_ljos')?.id,
        ush.privateFor([{ id: 'hiti', design: cfg.designs.hiti, updated: 'T' }], cfg, 'hiti')?.id, ush.privateFor(priv, cfg, 'ekki')],
      ['a', 'stofa_ljos', 'hiti', undefined]);
    eq('…a private design that only shares the id is not its copy: unlinked and different, or linked to another id',
      [ush.privateFor([{ id: 'hiti', design: D('Annar hiti', ['climate']), updated: 'T' }], cfg, 'hiti'),
        ush.privateFor([{ id: 'hiti', design: cfg.designs.hiti, updated: 'T', publishedAs: 'hiti_2' }], cfg, 'hiti'),
        ush.dashboardRows([{ id: 'hiti', design: D('Annar hiti', ['climate']), updated: 'T' }], cfg).find(r => r.id === 'hiti').hasPrivate],
      [undefined, undefined, false]);
    eq('kindsLabel: generic reads Other, unknown kinds are dropped', [ush.kindsLabel(['generic', 'rgb']), ush.kindsLabel(['bogus']), ush.kindsLabel(undefined)],
      ['Other, RGB', 'Any kind', 'Any kind']);
    eq('designName: name, else id', [ush.designName({ name: '  Ljós ' }, 'a'), ush.designName({ name: ' ' }, 'a'), ush.designName(null, 'b')], ['Ljós', 'a', 'b']);
    const blank = ush.blankDesign('Autt', ['relay']);
    eq('blankDesign: one column holding only a spacer', blank, { name: 'Autt', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'spacer' }] } });
    ok('…which passes validateDesign', 'design' in dv.validateDesign(blank));
    ok('…for every profile', h.ALL_PROFILES.every(p => 'design' in dv.validateDesign(ush.blankDesign('Autt', [p]))));
    const b1 = bm.insertPart(blank, 'root', 1, { type: 'text', source: 'name' });
    eq('…and the first part replaces its spacer', b1.ok && b1.design.root.children, [{ type: 'text', source: 'name' }]);

    // The fleet, with the editor's per-device kind override.
    const devs = h.getAllDevices(hass, { universal: true, scope: 'all' });
    const fl = ush.fleetOf(devs, { device_styles: { [byName(devs, 'Oven relay').device_id]: { profile: 'plug' }, x: { profile: 'bogus' } } });
    const fOven = fl.find(d => d.name === 'Oven relay');
    eq('fleetOf honours device_styles[id].profile', fOven.profile, 'plug');
    eq('fleetOf otherwise detects', fl.find(d => d.name === 'Bedroom dimmer').profile, h.getDeviceProfile(byName(devs, 'Bedroom dimmer')).type);
    eq('fleetOf keeps the room name', fl.find(d => d.name === 'Hue lamp').area, 'Hall');
    ok('fleetOf: a device with no room gets ""', fl.some(d => d.area === ''));
    ok('profilesPresent holds the overridden kind', ush.profilesPresent(fl).has('plug'));
    const ovenCfg = { device_styles: { [byName(devs, 'Oven relay').device_id]: { profile: 'plug' } } };
    const plugs = ush.devicesOfKinds(devs, ovenCfg, ['plug']);
    ok('devicesOfKinds goes by the editor\'s kind override', plugs.some(d => d.name === 'Oven relay'));
    eq('devicesOfKinds: in name order', plugs.map(d => d.name), [...plugs.map(d => d.name)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    eq('devicesOfKinds: no kinds is every device', ush.devicesOfKinds(devs, {}, []).length, devs.length);
    eq('discoverDevices: the card\'s own discovery with the config\'s settings',
      ush.discoverDevices(hass, { mode: 'universal', universal_scope: 'all' }).map(d => d.device_id).sort(), devs.map(d => d.device_id).sort());
    eq('discoverDevices with no hass is empty', ush.discoverDevices(undefined, {}), []);

    // matchDevices: words as prefixes, accents folded.
    const F = [
      { id: 'a', name: 'Stofa lampi', area: 'Stofa', profile: 'dimmer' },
      { id: 'b', name: 'Eldhús relay', area: 'Eldhús', profile: 'relay' },
      { id: 'c', name: 'Baðherbergi vifta', area: '', profile: 'relay' },
    ];
    eq('matchDevices: a word prefix', ush.matchDevices(F, 'lam').map(d => d.id), ['a']);
    eq('matchDevices: accents folded, every word must match', [ush.matchDevices(F, 'eldhus rel').map(d => d.id), ush.matchDevices(F, 'badh').map(d => d.id), ush.matchDevices(F, 'stofa relay').map(d => d.id)],
      [['b'], ['c'], []]);
    eq('matchDevices: an empty query matches nothing', ush.matchDevices(F, '  '), []);

    // useOnChoices
    const ch = ush.useOnChoices(cfg, 'stofa_ljos', F, 'eld');
    eq('useOnChoices: everywhere unticked for a design the card rung does not name', [ch.everywhere.key, ch.everywhere.ticked], ['everywhere', false]);
    eq('useOnChoices: views, labelled by name or id, ticked from the config',
      ch.views.map(c => [c.key, c.label, c.ticked]), [['view:allt', 'Allt', false], ['view:eldhus', 'eldhus', true]]);
    eq('useOnChoices: rooms from the fleet, No room last, plus a room only the config names',
      ch.rooms.map(c => [c.key, c.label, c.ticked]),
      [['room:Eldhús', 'Eldhús', false], ['room:Stofa', 'Stofa', true], ['room:', 'No room', true], ['room:Gamalt', 'Gamalt', true]]);
    eq('useOnChoices: devices already using it first (even unknown), then search matches',
      ch.devices.map(c => [c.key, c.label, c.ticked]), [['device:dev_x', 'dev_x (not found)', true], ['device:b', 'Eldhús relay · Eldhús', false]]);
    eq('useOnChoices for the card-wide design ticks Everywhere', ush.useOnChoices(cfg, 'hiti', F).everywhere.ticked, true);
    eq('useOnChoices offers no id-less view and no view whose id another shares',
      ush.useOnChoices({ type: 'x', views: [{ name: 'Úti' }, { id: 'v', name: 'A' }, null, { id: 'v', name: 'B' }, { id: 'w', name: 'W' }] }, 'hiti', F)
        .views.map(c => c.key), ['view:w']);

    // forcedCloseCopy: what the editor's teardown saves.
    {
      const d = { name: 'Ljós', applies_to: ['light'], root: { type: 'spacer' } };
      const T = '2026-12-20T12:00:00.000Z';
      eq('forcedCloseCopy: unsaved changes give the private copy, with publishedAs',
        ush.forcedCloseCopy({ dirty: true, id: 'ljos', design: d, publishedAs: 'ljos_2' }, T),
        { id: 'ljos', design: d, updated: T, publishedAs: 'ljos_2' });
      eq('…and without publishedAs when it was never published',
        ush.forcedCloseCopy({ dirty: true, id: 'ljos', design: d }, T), { id: 'ljos', design: d, updated: T });
      ok('forcedCloseCopy: nothing when nothing is unsaved, or no design is open',
        ush.forcedCloseCopy({ dirty: false, id: 'ljos', design: d }, T) === undefined
        && ush.forcedCloseCopy({ dirty: true, design: d }, T) === undefined
        && ush.forcedCloseCopy({ dirty: true, id: 'ljos' }, T) === undefined);

      // The dashboard's version opened over a private copy that differs, not
      // saved yet: neither copy may be lost.
      const over = { dirty: true, id: 'ljos', design: d, publishedAs: 'ljos', overPrivate: true };
      eq('over the private copy, untouched → nothing (the private copy stays as it was)',
        ush.forcedCloseCopy({ ...over, edited: false, taken: ['ljos'] }, T), undefined);
      const edited = { ...d, name: 'Ljós', root: { type: 'text', role: 'name' } };
      const c = ush.forcedCloseCopy({ ...over, design: edited, edited: true, taken: ['ljos'] }, T);
      eq('over the private copy, edited → a new private design: fresh id, "(unsaved copy)" name, not published',
        c, { id: 'ljos_unsaved_copy', design: { ...edited, name: 'Ljós (unsaved copy)' }, updated: T });
      ok('…the old copy\'s id is not reused, and the edited design is not changed in place', c.id !== 'ljos' && edited.name === 'Ljós');
      eq('…the fresh id avoids private ids, published-as ids and dashboard ids alike',
        ush.forcedCloseCopy({ ...over, design: edited, edited: true, taken: ['ljos', 'ljos_unsaved_copy', 'ljos_unsaved_copy_2', 'ljos_unsaved_copy_3'] }, T).id,
        'ljos_unsaved_copy_4');
      eq('…and the open id is avoided even when the caller left it out of taken',
        ush.forcedCloseCopy({ ...over, id: 'ljos_unsaved_copy', design: edited, edited: true, taken: [] }, T).id, 'ljos_unsaved_copy_2');
      eq('after the first Save (no longer over the private copy) → the ordinary rule',
        ush.forcedCloseCopy({ ...over, overPrivate: false, design: edited, edited: true, taken: ['ljos'] }, T),
        { id: 'ljos', design: edited, updated: T, publishedAs: 'ljos' });
      // With the account unread, `taken` may lack ids the account holds: the
      // fresh id gets New design's random suffix.
      const unread = ush.forcedCloseCopy({ ...over, design: edited, edited: true, taken: ['ljos'], accountRead: false, random: () => 0 }, T);
      eq('…with the account unread, the fresh id gets four random characters (as New design\'s does), the name does not',
        [unread?.id, unread?.design.name], ['ljos_unsaved_copy_aaaa', 'Ljós (unsaved copy)']);
      eq('…and with it read (or not said), no suffix',
        [ush.forcedCloseCopy({ ...over, design: edited, edited: true, taken: ['ljos'], accountRead: true, random: () => 0 }, T).id,
          ush.forcedCloseCopy({ ...over, design: edited, edited: true, taken: ['ljos'], random: () => 0 }, T).id],
        ['ljos_unsaved_copy', 'ljos_unsaved_copy']);
    }
    // Each choice round-trips through setUseOn.
    const on = co.setUseOn(cfg, 'stofa_ljos', ch.views[0].on, true);
    eq('a choice\'s UseOn goes straight into setUseOn', on.views[0].design, 'stofa_ljos');
    eq('…and the No room choice writes the cascade\'s key', co.setUseOn({ type: 'x' }, 'stofa_ljos', ch.rooms[2].on, true).area_styles, { 'No Area': { design: 'stofa_ljos' } });

    // scopeLabel, for the unpublish prompt.
    const r = co.unpublishDesign(cfg, 'stofa_ljos');
    eq('scopeLabel names each place unpublish took the design out of',
      r.removedFrom.map(s => ush.scopeLabel(s, cfg, F)),
      ['view “eldhus”', 'room “Stofa”', 'devices with no room', 'room “Gamalt”', 'device “dev_x”']);
    // The designer sees only the dashboard's working config, never the saved one.
    eq('publishLabel: the bar', ['unpublished', 'same', 'differs'].map(x => ush.publishLabel(x)),
      ['Private', 'Published · stored when the dashboard is saved', 'Published · unpublished changes']);
    eq('publishLabel: the list chip is the short word', ['unpublished', 'same', 'differs'].map(x => ush.publishLabel(x, true)),
      ['', 'Published', 'Unpublished changes']);
    ok('the bar\'s published label never claims more than when it is stored',
      ['same', 'differs'].every(x => /stored when the dashboard is saved|unpublished changes/.test(ush.publishLabel(x))));
    ok('one source for the wording: PUBLISH_NOTE and the unpublish note carry STORED_WHEN',
      [co.PUBLISH_NOTE, ush.UNPUBLISH_NOTE].every(t => t.includes(co.STORED_WHEN))
      && co.PUBLISH_NOTE === 'A published design is stored when the dashboard is saved.');
    eq('the Use on note, the two list notes, the browser-only save and the line beside a disabled Use on',
      [ush.USE_ON_NOTE, ush.MINE_NOTE, ush.DASH_NOTE, ush.BROWSER_ONLY, ush.USE_ON_FIRST],
      ['Press Save in the card editor to keep these.', 'Private to you. A dashboard does not use these until you publish.',
        "Saved in this card's settings. These can be used on tiles.", "Saved in this browser only. Other phones and computers won't see it.",
        'Publish first to choose where it is used.']);
    eq('publishedText: a publish says what is left to do; saved to the account it says nothing more',
      ush.publishedText({ where: 'account' }), 'Published. Choose where it is used with Use on, then press Save in the card editor.');
    eq('…saved only in this browser, it says so; under a new id, that note; beside a different design, that too',
      [ush.publishedText({ where: 'browser' }), ush.publishedText({ where: 'account', note: 'Saved to your account as a new design. X.' }),
        ush.publishedText({ where: 'account', beside: 'Lampi' })],
      ["Published. Saved in this browser only. Other phones and computers won't see it. Choose where it is used with Use on, then press Save in the card editor.",
        'Published. Saved to your account as a new design. X. Choose where it is used with Use on, then press Save in the card editor.',
        'Published. This dashboard\'s own “Lampi” is a different design and is kept as it is. Choose where it is used with Use on, then press Save in the card editor.']);
    eq('…an update of the published copy says only to save', ush.publishedText({ where: 'account', update: true }),
      'Published copy updated. Press Save in the card editor to keep it.');
    eq('historyFocusAfter: nowhere new while the pressed button can still act; else the other, else the name field',
      [ush.historyFocusAfter('undo', true, false), ush.historyFocusAfter('undo', false, true), ush.historyFocusAfter('undo', false, false),
        ush.historyFocusAfter('redo', false, true), ush.historyFocusAfter('redo', true, false), ush.historyFocusAfter('redo', false, false)],
      [undefined, 'redo', 'name', undefined, 'undo', 'name']);
    eq('scopeLabel: card and type', [ush.scopeLabel({ kind: 'global' }, cfg, F), ush.scopeLabel({ kind: 'type', profile: 'climate' }, cfg, F)],
      ['the whole card', 'every TRV (type)']);
  }

  console.log('\nstatesReadyCount — the one readiness count');
  {
    // What the card's `_statesReadyCount` computed before it moved, verbatim but
    // for reading `hass` as an argument: the shared function must agree with it.
    const before = (hs) => {
      const reg = hs.entities;
      if (!reg) return 0;
      const states = hs.states;
      let n = 0, classed = 0;
      for (const id in reg) {
        const s = states[id];
        if (!s || !h.DEVICE_DOMAINS.has(id.slice(0, id.indexOf('.')))) continue;
        n++;
        if (s.attributes?.device_class) classed++;
      }
      return n * 1_000_000 + classed;
    };
    const noStates = { ...hass, states: {} };
    const half = { ...hass, states: Object.fromEntries(Object.entries(hass.states).filter((_, i) => i % 2 === 0)) };
    const unclassed = { ...hass, states: Object.fromEntries(Object.entries(hass.states).map(([k, v]) => [k, { ...v, attributes: {} }])) };
    const tracker = { ...hass, entities: { ...hass.entities, 'device_tracker.pixel': ent('phone', 'mobile_app') },
      states: { ...hass.states, 'device_tracker.pixel': st('home', { device_class: 'gps' }) } };
    const fixtures = [['the fleet', hass], ['no states yet', noStates], ['half the states', half], ['states without a class', unclassed],
      ['a device_tracker (not a discovered domain)', tracker], ['no entity registry', { states: hass.states }]];
    eq('statesReadyCount gives the card\'s old value on every fixture', fixtures.map(([, hs]) => srd.statesReadyCount(hs)), fixtures.map(([, hs]) => before(hs)));
    eq('…which on the fleet is 28 entities with a state, 19 of them with a class', srd.statesReadyCount(hass), 28_000_019);
    eq('…and no hass at all is 0', srd.statesReadyCount(undefined), 0);
  }

  console.log('\ndesigner shell — work per hass push');
  {
    // Home Assistant replaces `hass` and `hass.states` on every state change;
    // the registries keep their identity until a registry changes.
    const push = (base, edit = {}) => ({ ...base, states: { ...Object.fromEntries(Object.entries(base.states).map(([k, v]) => [k, { ...v }])), ...edit } });
    let calls = 0;
    const fc = ush.createFleetCache((hs, c) => { calls++; return ush.discoverDevices(hs, c); });
    const cfgU = { mode: 'universal', universal_scope: 'all' };
    let hs = hass;
    const first = fc.devices(hs, cfgU);
    eq('(the cache discovers what discoverDevices does)', first.map(d => d.device_id), ush.discoverDevices(hass, cfgU).map(d => d.device_id));
    for (let i = 0; i < 10; i++) { hs = push(hs); fc.devices(hs, cfgU); }
    eq('ten state pushes with unchanged registries run discovery once', calls, 1);
    ok('…and hand back the same list', fc.devices(hs, cfgU) === first);
    const fl0 = fc.fleet(hs, cfgU);
    ok('the fleet (kinds and rooms) is the same array across pushes', fc.fleet(push(hs), cfgU) === fl0);
    const oven = byName(first, 'Oven relay');
    const ovenKind = ush.fleetOf([oven], cfgU)[0].profile;
    const kd0 = fc.ofKinds(hs, cfgU, [ovenKind]);
    ok('the devices of a design\'s kinds are the same array across pushes, for an equal list of kinds',
      fc.ofKinds(push(hs), cfgU, [ovenKind]) === kd0 && kd0.some(d => d.name === 'Oven relay'));
    const r0 = fc.roles(hs, cfgU, [ovenKind]);
    const hasPower = (r) => [...r.device, ...r.channel].includes('power');
    ok('the roles they have are the same object after a push that changes no role', fc.roles(push(hs), cfgU, [ovenKind]) === r0 && hasPower(r0), JSON.stringify(r0));
    // A state change that alters a role without touching what discovery reads:
    // the meter now says it measures something else.
    const pw = hs.states['sensor.oven_relay_switch_0_power'];
    hs = push(hs, { 'sensor.oven_relay_switch_0_power': { ...pw, attributes: { ...pw.attributes, device_class: 'voltage' } } });
    const r1 = fc.roles(hs, cfgU, [ovenKind]);
    ok('…and are worked out again from the states when the states change a role (roles read states)', r1 !== r0 && !hasPower(r1), JSON.stringify(r1));
    eq('…with discovery still run once', calls, 1);
    fc.devices({ ...hs, entities: { ...hs.entities } }, cfgU);
    eq('a registry change runs discovery again', calls, 2);
    fc.devices({ ...hs, entities: hs.entities }, { ...cfgU });
    eq('so does another config', calls, 3);
    const late = { ...hs, entities: { ...hs.entities, 'sensor.late_power': { device_id: 'pm1', platform: 'shelly' } } };
    fc.devices(late, cfgU);
    eq('(a registry entry whose state has not arrived)', calls, 4);
    fc.devices(push(late, { 'sensor.late_power': st('3', { device_class: 'power' }) }), cfgU);
    eq('its state arriving runs discovery again, as the card\'s own cache does', calls, 5);
    eq('no hass: nothing, and no discovery', [fc.devices(undefined, cfgU), calls], [[], 5]);
  }

  console.log('\ndesigner shell — a published copy remembers what it published');
  {
    const D = (name) => ({ name, applies_to: ['relay'], root: { type: 'text', source: 'name' } });
    const sig = ust.designSignature;
    ok('designSignature: eight hex characters, the same for the same design whatever its key order',
      /^[0-9a-f]{8}$/.test(sig(D('A'))) && sig(D('A')) === sig({ root: { source: 'name', type: 'text' }, applies_to: ['relay'], name: 'A' }));
    ok('…and different for a different design', sig(D('A')) !== sig(D('B')));
    eq('privateDesignFrom keeps publishedSig only beside publishedAs, and only as a signature',
      [ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedAs: 'a', publishedSig: sig(D('A')) })?.publishedSig,
        ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedSig: sig(D('A')) })?.publishedSig,
        ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedAs: 'a', publishedSig: '<x>' })?.publishedSig],
      [sig(D('A')), undefined, undefined]);
    const cfg = { type: 'x', designs: { a: D('A'), b: D('Annað kort') } };
    const own = (o) => ush.publishedOwnership({ config: cfg, ...o });
    eq('publishedOwnership: nothing there, what it last published, or the design about to be written is mine',
      [own({ publishedAs: 'ekki', sig: sig(D('X')), design: D('X') }), own({ publishedAs: 'a', sig: sig(D('A')), design: D('A breytt') }),
        own({ publishedAs: 'a', sig: sig(D('Z')), design: D('A') })], ['mine', 'mine', 'mine']);
    eq('…another design under the id is foreign; with no signature remembered it is unknown',
      [own({ publishedAs: 'b', sig: sig(D('B')), design: D('B breytt') }), own({ publishedAs: 'b', design: D('B breytt') })], ['foreign', 'unknown']);
    eq('…and no publishedAs is mine (nothing of the dashboard is written over)', own({ design: D('B') }), 'mine');
    // Published v1, then v2 from another card (or in an edit dialog that was
    // then cancelled): this card still holds v1, which this copy published.
    eq('publishedOwnership: a design this copy published earlier is mine; one it never did is still foreign',
      [own({ publishedAs: 'a', sig: sig(D('A v2')), earlier: [sig(D('A'))], design: D('A v3') }),
        own({ publishedAs: 'b', sig: sig(D('A v2')), earlier: [sig(D('A'))], design: D('A v3') })], ['mine', 'foreign']);
    eq('earlierSigs: the last signature joins the earlier ones, the new one leaves them, no repeats',
      [ust.earlierSigs(undefined, undefined, 'aaaaaaaa'), ust.earlierSigs(undefined, 'aaaaaaaa', 'bbbbbbbb'),
        ust.earlierSigs(['aaaaaaaa'], 'bbbbbbbb', 'aaaaaaaa'), ust.earlierSigs(['aaaaaaaa'], 'bbbbbbbb', 'bbbbbbbb')],
      [undefined, ['aaaaaaaa'], ['bbbbbbbb'], ['aaaaaaaa']]);
    const many = Array.from({ length: 12 }, (_, i) => i.toString(16).padStart(8, '0'));
    eq('…and at most MAX_PUBLISHED_BEFORE, the newest kept',
      [ust.MAX_PUBLISHED_BEFORE, ust.earlierSigs(many, 'ffffffff', 'eeeeeeee')], [8, [...many.slice(5), 'ffffffff']]);
    eq('privateDesignFrom keeps publishedBefore only beside publishedAs: signatures only, capped',
      [ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedAs: 'a', publishedSig: 'bbbbbbbb', publishedBefore: ['aaaaaaaa', '<x>', 7] })?.publishedBefore,
        ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedBefore: ['aaaaaaaa'] })?.publishedBefore,
        ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedAs: 'a', publishedBefore: 'aaaaaaaa' })?.publishedBefore,
        ust.privateDesignFrom({ id: 'a', design: D('A'), updated: 'T', publishedAs: 'a', publishedBefore: many })?.publishedBefore?.length],
      [['aaaaaaaa'], undefined, undefined, 8]);
    eq('myDesignRows: a copy updated elsewhere, this card holding what it published before, has changes, not a different design',
      ush.myDesignRows([{ id: 'a', design: D('A v2'), updated: 'T', publishedAs: 'a', publishedSig: sig(D('A v2')), publishedBefore: [sig(D('A'))] }], cfg)[0].published, 'differs');
    eq('forcedCloseCopy carries the earlier signatures too',
      ush.forcedCloseCopy({ dirty: true, id: 'a', design: D('A2'), publishedAs: 'a', publishedSig: 'bbbbbbbb', publishedBefore: ['aaaaaaaa'] }, 'T').publishedBefore, ['aaaaaaaa']);
    eq('openChoice: linking a copy that published something else there keeps that as earlier',
      ush.openChoice([{ id: 'a', design: D('A'), updated: 'T1', publishedAs: 'a', publishedSig: 'bbbbbbbb' }], cfg, 'a', 'T2').copy?.publishedBefore, ['bbbbbbbb']);
    eq('privateFromPublished remembers the dashboard design it was made from',
      ush.privateFromPublished(cfg, 'b', 'T').publishedSig, sig(D('Annað kort')));
    eq('openChoice: opening the private copy links it with the dashboard design\'s signature',
      ush.openChoice([{ id: 'a', design: D('A'), updated: 'T1' }], cfg, 'a', 'T2').copy?.publishedSig, sig(D('A')));
    eq('forcedCloseCopy carries the signature with publishedAs',
      ush.forcedCloseCopy({ dirty: true, id: 'a', design: D('A2'), publishedAs: 'a', publishedSig: sig(D('A')) }, 'T').publishedSig, sig(D('A')));
    eq('publishLabel: a different design under the id is said plainly',
      [ush.publishLabel('foreign'), ush.publishLabel('foreign', true)], ['This dashboard holds a different design under this id', 'Different design here']);
  }

  console.log('\ndesigner shell — open the right copy');
  {
    const D = (name) => ({ name, applies_to: ['relay'], root: { type: 'text', source: 'name' } });
    const cfg = { type: 'x', designs: { a: D('A'), b: D('B'), c: D('C') } };
    const mine = [
      { id: 'a', design: D('A'), updated: 'T1', publishedAs: 'a' },
      { id: 'b', design: D('B breytt'), updated: 'T1', publishedAs: 'b' },
    ];
    eq('the private copy is the dashboard\'s design: open it', [ush.openChoice(mine, cfg, 'a', 'T2').kind, ush.openChoice(mine, cfg, 'a', 'T2').copy?.design.name], ['private', 'A']);
    const sameNoLink = ush.openChoice([{ id: 'a', design: D('A'), updated: 'T1' }], cfg, 'a', 'T2');
    eq('…a copy with the same design but no link to it is opened as that design (publishedAs set to it)',
      [sameNoLink.kind, sameNoLink.copy?.publishedAs], ['private', 'a']);
    const otherLink = ush.openChoice([{ id: 'a', design: D('A'), updated: 'T1', publishedAs: 'annad' }], cfg, 'a', 'T2');
    eq('…a design under the id that is linked to another id is not its copy: a new copy is made', otherLink.kind, 'copy');
    const beside = [{ id: 'a', design: D('A minn'), updated: 'T1', publishedAs: 'a_minn' }];
    eq('…nor is one published beside it (a differing design under the same id): no prompt, a new copy',
      [ush.openChoice(beside, cfg, 'a', 'T2').kind, ush.openChoice([{ id: 'a', design: D('A minn'), updated: 'T1' }], cfg, 'a', 'T2').kind], ['copy', 'copy']);
    eq('no private copy: make one', ush.openChoice(mine, cfg, 'c', 'T2').kind, 'copy');
    const ask = ush.openChoice(mine, cfg, 'b', 'T2');
    eq('a private copy that differs: ask', ask.kind, 'ask');
    eq('…"Open your private copy" is the private copy', ask.mine, mine[1]);
    eq('…"Open the dashboard\'s version" is the published design under the private copy\'s id and publish id',
      [ask.dashboard.id, ask.dashboard.publishedAs, ask.dashboard.design.name, ask.dashboard.updated], ['b', 'b', 'B', 'T2']);
    ok('…sharing nothing with the config', ask.dashboard.design !== cfg.designs.b && ask.dashboard.design.root !== cfg.designs.b.root);
    const linked = [{ id: 'mitt', design: D('Annað'), updated: 'T1', publishedAs: 'b' }];
    const askL = ush.openChoice(linked, cfg, 'b', 'T2');
    eq('a copy published under another id is compared the same way', [askL.kind, askL.dashboard?.id, askL.dashboard?.publishedAs], ['ask', 'mitt', 'b']);
    eq('"differs" is the published-status rule', ush.openChoice(mine, cfg, 'b', 'T2').kind === 'ask', co.publishedStatus(cfg, 'b', mine[1].design) === 'differs');
    eq('a design the dashboard does not have: nothing to open', ush.openChoice(mine, cfg, 'ekki', 'T2').kind, 'none');
    const unread = ush.openChoice(mine, cfg, 'c', 'T2', false);
    eq('no private copy listed, but the account could not be read: open the dashboard\'s version unsaved, make no copy',
      [unread.kind, unread.dashboard?.id, unread.dashboard?.publishedAs, unread.dashboard?.design.name], ['unread', 'c', 'c', 'C']);
    eq('…a private copy that was listed is opened as before, account read or not',
      [ush.openChoice(mine, cfg, 'a', 'T2', false).kind, ush.openChoice(mine, cfg, 'b', 'T2', false).kind], ['private', 'ask']);
    eq('…and with the account read, no private copy still makes one', ush.openChoice(mine, cfg, 'c', 'T2', true).kind, 'copy');
  }

  console.log('\ndesigner shell — where Save and Publish write, never over another design');
  {
    const D = (name, text = 'x') => ({ name, applies_to: ['relay'], root: { type: 'text', text } });
    eq('saveKind: a stored design writes', ush.saveKind({ neverSaved: false, overPrivate: false, openedUnread: false }), 'write');
    eq('saveKind: a design new to the store is create-only', ush.saveKind({ neverSaved: true, overPrivate: false, openedUnread: false }), 'create');
    eq('saveKind: the dashboard\'s version the user chose over a differing copy writes over it',
      ush.saveKind({ neverSaved: true, overPrivate: true, openedUnread: false }), 'write');
    eq('saveKind: the dashboard\'s version opened unread reads again first', ush.saveKind({ neverSaved: true, overPrivate: true, openedUnread: true }), 'unread');
    eq('…and once saved, any of them writes', ush.saveKind({ neverSaved: false, overPrivate: true, openedUnread: true }), 'write');

    eq('idAfterRefusal: the next free id over the ids the store read, those known, and the one tried',
      ush.idAfterRefusal('Eldhús rofi', { taken: ['eldhus_rofi', 'eldhus_rofi_2'], accountRead: true }, ['eldhus_rofi_3'], 'eldhus_rofi'), 'eldhus_rofi_4');
    eq('…with the random suffix when the account could not be read',
      ush.idAfterRefusal('Eldhús rofi', { taken: ['eldhus_rofi'], accountRead: false }, [], 'eldhus_rofi', () => 0), 'eldhus_rofi_aaaa');

    const cfg = { type: 'x', designs: { onnur: D('Önnur', 'mælaborð') } };
    const U = (privates, accountRead = true, design = D('Önnur', 'mælaborð breytt')) => ush.unreadSaveTarget({
      id: 'onnur', publishedAs: 'onnur', design, privates, config: cfg, accountRead, taken: ['onnur', ...privates.map(p => p.id)], random: () => 0,
    });
    eq('unread save, still unread: a fresh id with the suffix', U([], false), { id: 'onnur_aaaa', replace: false, fresh: 'unread' });
    eq('unread save, now read, no private copy: its own id, create-only', U([]), { id: 'onnur', replace: false });
    eq('…a private copy that is the dashboard\'s design: replaced',
      U([{ id: 'onnur', design: D('Önnur', 'mælaborð'), updated: 'T', publishedAs: 'onnur' }]), { id: 'onnur', replace: true });
    eq('…a private copy that is already this design: replaced (no change)',
      U([{ id: 'onnur', design: D('Önnur', 'mælaborð breytt'), updated: 'T', publishedAs: 'onnur' }]), { id: 'onnur', replace: true });
    eq('…a copy linked to it under another id: that copy is the one replaced, no duplicate',
      U([{ id: 'min_onnur', design: D('Önnur', 'mælaborð'), updated: 'T', publishedAs: 'onnur' }]), { id: 'min_onnur', replace: true });
    eq('…an unrelated private design that only shares the id is not its copy: create-only under the id (the store refuses, a fresh id follows)',
      U([{ id: 'onnur', design: D('Önnur', 'allt annað'), updated: 'T' }]), { id: 'onnur', replace: false });
    eq('…a private copy that differs: a fresh id, the copy kept',
      U([{ id: 'onnur', design: D('Önnur', 'mín eigin'), updated: 'T', publishedAs: 'onnur' }]), { id: 'onnur_2', replace: false, fresh: 'private' });
    eq('savedAsNewText names where and why, in plain words',
      [ush.savedAsNewText('account', 'private'), ush.savedAsNewText('browser', 'unread'), ush.savedAsNewText('account', 'taken')],
      ['Saved to your account as a new design. Your private copy, which is different, is kept as it was.',
        "Saved in this browser only as a new design. Other phones and computers won't see it. Your designs could not be read from your account, so a private copy kept there is not replaced.",
        'Saved to your account as a new design. Another design was already saved in its place, and is kept as it was.']);
    ok('…and never says "id"', !/\bid\b/i.test(['account', 'browser'].flatMap(w => ['unread', 'private', 'taken', 'reserved'].map(y => ush.savedAsNewText(w, y))).join(' ')));
    eq('…a design whose key is a reserved word says so', ush.savedAsNewText('account', 'reserved'),
      "Saved to your account as a new design. Its key in the card's YAML is a reserved word, which no design can be kept under.");

    const dash = { type: 'x', designs: { lampi: D('Lampi', 'mælaborðsins'), lampi_2: D('x') } };
    const privates = [{ id: 'lampi', design: D('Lampi', 'minn'), updated: 'T' }, { id: 'lampi_3', design: D('y'), updated: 'T' }];
    const PT = (o) => ush.publishTarget({ config: dash, privates, ...o });
    eq('publishTarget: a design whose copy names its published id goes there', PT({ id: 'lampi', publishedAs: 'lampi', design: D('Lampi', 'minn') }), { id: 'lampi' });
    eq('…an id the dashboard does not hold: that id', PT({ id: 'ljos', design: D('Ljós') }), { id: 'ljos' });
    eq('…the dashboard holds this very design under the id: adopted', PT({ id: 'lampi', design: D('Lampi', 'mælaborðsins') }), { id: 'lampi' });
    eq('…the dashboard holds a different design there: a fresh id over the dashboard\'s and the private ids, never that one',
      PT({ id: 'lampi', design: D('Lampi', 'minn') }), { id: 'lampi_4', beside: 'Lampi' });
    const pub = co.publishDesign(dash, PT({ id: 'lampi', design: D('Lampi', 'minn') }).id, D('Lampi', 'minn'));
    eq('…and publishing there leaves the dashboard\'s own design byte for byte, beside the new one',
      [JSON.stringify(pub.designs.lampi), Object.keys(pub.designs)], [JSON.stringify(dash.designs.lampi), ['lampi', 'lampi_2', 'lampi_4']]);
    eq('a row without publishedAs is unpublished, whatever its id matches', ush.myDesignRows(privates, dash)[0].published, 'no');
    eq('…adopting ignores own_only on both sides: a settled copy of an older dashboard design, or a dashboard copy marked when this one is not, goes to the id',
      [PT({ id: 'lampi', design: { ...D('Lampi', 'mælaborðsins'), own_only: true } }),
        ush.publishTarget({ config: { designs: { lampi: { ...D('Lampi', 'mælaborðsins'), own_only: true } } }, privates, id: 'lampi', design: D('Lampi', 'mælaborðsins') })],
      [{ id: 'lampi' }, { id: 'lampi' }]);
    eq('…a design that differs in more than own_only still goes beside it, the dashboard\'s copy untouched',
      PT({ id: 'lampi', design: { ...D('Lampi', 'minn'), own_only: true } }), { id: 'lampi_4', beside: 'Lampi' });
    ok('…and the check does not change the config it reads', !('own_only' in dash.designs.lampi));
    eq('USE_ON_OWN_ONLY says other devices skip the design', ush.USE_ON_OWN_ONLY, 'Other devices skip this design.');

    eq('withNameDraft: a typed name counts', ush.withNameDraft(D('Gamalt'), ' Nýtt ')?.name, 'Nýtt');
    eq('…no draft, a blank one, or the name it has: nothing',
      [ush.withNameDraft(D('A'), undefined), ush.withNameDraft(D('A'), '   '), ush.withNameDraft(D('A'), 'A '), ush.withNameDraft(undefined, 'B')],
      [undefined, undefined, undefined, undefined]);
  }

  console.log('\ndesigner shell — Use on says when a tick does nothing ("after <name>")');
  {
    const D = (name, applies_to) => ({ ...(name ? { name } : {}), ...(applies_to ? { applies_to } : {}), root: { type: 'text', source: 'name' } });
    const cfg = {
      type: 'x',
      designs: { a: D('Fyrsta', ['relay']), b: D('Önnur', ['relay', 'plug']), l: D('Ljós', ['dimmer']), n: D(undefined, undefined) },
      design: ['l', 'a', 'b'],
      views: [{ id: 'v', design: 'a' }, { id: 'w' }],
      area_styles: { 'No Area': { design: ['a', 'none'] }, Stofa: { design: 'l' } },
      device_styles: { d1: { design: ['none', 'a'] } },
    };
    const after = (id, on, c = cfg) => ush.useOnAfter(c, id, on);
    eq('a ticked rung with an earlier design for the same kinds: after its name', after('b', { kind: 'everywhere' }), 'Fyrsta');
    eq('an earlier design for other kinds only: nothing', after('a', { kind: 'everywhere' }), undefined);
    eq('an unticked rung: where a tick would put it, after a single string', after('b', { kind: 'view', id: 'v' }), 'Fyrsta');
    eq('…and an empty rung says nothing', after('b', { kind: 'view', id: 'w' }), undefined);
    eq('the No room rung reads area_styles["No Area"], and a tick lands before its none', after('b', { kind: 'room', area: '' }), 'Fyrsta');
    eq('an earlier design whose applies_to leaves the kinds out: nothing', after('b', { kind: 'room', area: 'Stofa' }), undefined);
    eq('ids after a none are never reached, and say nothing', [after('a', { kind: 'device', id: 'd1' }), after('b', { kind: 'device', id: 'd1' })], [undefined, undefined]);
    eq('a design for any kind sits behind any earlier design', after('n', { kind: 'everywhere' }), 'Ljós');
    eq('an earlier design for any kind, with no name: its id', after('b', { kind: 'everywhere' }, { ...cfg, design: ['n', 'b'] }), 'n');
    eq('an earlier id the card has no design for is skipped, as the card skips it', after('b', { kind: 'everywhere' }, { ...cfg, design: ['ghost', 'b'] }), undefined);
    eq('the design itself first: nothing', after('a', { kind: 'view', id: 'v' }), undefined);
    const F = [{ id: 'd1', name: 'Tæki', area: 'Stofa', profile: 'relay' }, { id: 'd2', name: 'Laust', area: '', profile: 'relay' }];
    const ch = ush.useOnChoices(cfg, 'b', F);
    eq('useOnChoices carries it on each choice',
      [ch.everywhere.after, ch.views.map(c => c.after), ch.rooms.map(c => [c.key, c.after])],
      ['Fyrsta', ['Fyrsta', undefined], [['room:Stofa', undefined], ['room:', 'Fyrsta']]]);
  }

  console.log('\ntakeDesignKeys — what the editor takes from the designer');
  {
    const base = {
      type: 'custom:ha-device-dashboard', title: 'Heimili', theme: 'midnight',
      designs: { a: { root: { type: 'spacer' } } }, design: 'a',
      views: [{ id: 'v1', name: 'V1', columns: 2 }, { id: 'v2', name: 'V2', design: 'a' }],
      area_styles: { Stofa: { columns: 4 }, Eldhús: { design: 'a' }, Tómt: {} },
      device_styles: { d1: { confirm_off: true, design: 'a' } },
    };
    const snapshot = JSON.stringify(base);
    // The designer's copy: every other key changed too, which must be ignored.
    const from = {
      ...base, title: 'HACKED', theme: 'x', columns: 9,
      designs: { a: { root: { type: 'spacer' } }, b: { root: { type: 'spacer' } } }, design: undefined,
      views: [{ id: 'v1', name: 'X', design: 'b' }, { id: 'v2', name: 'V2' }],
      area_styles: { Stofa: { columns: 1, design: 'b' }, 'No Area': { design: 'b' }, Tómt: {} },
      device_styles: { d1: { confirm_off: false } },
      profile_styles: { relay: { design: 'b' } },
    };
    const out = ds.takeDesignKeys(base, from);
    eq('takes designs', Object.keys(out.designs), ['a', 'b']);
    ok('a design key the designer removed is removed', !('design' in out));
    eq('other top-level keys stay the editor\'s', [out.title, out.theme, out.columns], ['Heimili', 'midnight', undefined]);
    eq('views: only design changes, matched by position and id',
      out.views, [{ id: 'v1', name: 'V1', columns: 2, design: 'b' }, { id: 'v2', name: 'V2' }]);
    eq('rooms: design only, a new block for a new room, an emptied block removed',
      out.area_styles, { Stofa: { columns: 4, design: 'b' }, Tómt: {}, 'No Area': { design: 'b' } });
    eq('devices: design removed, the rest kept', out.device_styles, { d1: { confirm_off: true } });
    eq('types: taken too', out.profile_styles, { relay: { design: 'b' } });
    eq('the input is not written', JSON.stringify(base), snapshot);
    const same = ds.takeDesignKeys(base, base);
    ok('nothing changed: untouched views and blocks keep their identity',
      same.views.every((v, i) => v === base.views[i]) && same.area_styles.Stofa === base.area_styles.Stofa
      && same.device_styles.d1 === base.device_styles.d1);
    eq('…and the config reads the same', JSON.stringify(same), snapshot);
    const gone = ds.takeDesignKeys({ type: 'x', device_styles: { d1: { design: 'a' } } }, { device_styles: {} });
    ok('a map emptied by the change is removed', !('device_styles' in gone));
    const odd = ds.takeDesignKeys({ type: 'x', area_styles: 'nonsense', device_styles: { d1: 'bad' } }, { area_styles: { S: { design: 'a' } }, device_styles: { d1: { design: 'a' } } });
    eq('a map or block that is not a plain object is left alone', [odd.area_styles, odd.device_styles], ['nonsense', { d1: 'bad' }]);
    // special_tiles travels with the designs; the title and a view's show_special stay the editor's.
    const sp = ds.takeDesignKeys({ ...base, special_tiles_title: 'Yfirlit', special_tiles: [{ design: 'a' }] },
      { ...from, special_tiles: [{ design: 'a' }, { design: 'b' }], special_tiles_title: 'X', views: [{ id: 'v1', name: 'V1', show_special: true }, { id: 'v2', name: 'V2' }] });
    eq('special_tiles is taken; special_tiles_title and show_special are not', [sp.special_tiles, sp.special_tiles_title, sp.views[0].show_special],
      [[{ design: 'a' }, { design: 'b' }], 'Yfirlit', undefined]);
    ok('…special_tiles removed by the designer is removed', !('special_tiles' in ds.takeDesignKeys({ type: 'x', special_tiles: [{ design: 'a' }] }, {})));
    const kept = { type: 'custom:ha-device-dashboard', special_tiles: [{ design: 'a' }, { design: 'a' }], special_tiles_title: 'Sér', views: [{ id: 'v', name: 'V', show_special: true }] };
    const mig = h.migrateConfig(JSON.parse(JSON.stringify(kept)));
    eq('migrateConfig leaves special_tiles, special_tiles_title and show_special alone', [mig.special_tiles, mig.special_tiles_title, mig.views[0].show_special],
      [kept.special_tiles, 'Sér', true]);
    ok('…and they are known config keys', ['special_tiles', 'special_tiles_title'].every(k => h.CONFIG_KEYS.includes(k)));

    // Views without a usable id: each must keep its own design.
    const take = (views, fromViews) => ds.takeDesignKeys({ type: 'x', views }, { views: fromViews }).views;
    const idless = [{ name: 'Úti', design: 'a' }, { name: 'Inni' }, { name: 'Kjallari', design: 'c' }];
    eq('id-less views: an unchanged emit moves no design',
      take(idless, structuredClone(idless)), idless);
    eq('id-less views: a change to the second applies there only',
      take(idless, [{ name: 'Úti', design: 'a' }, { name: 'Inni', design: 'b' }, { name: 'Kjallari', design: 'c' }]),
      [{ name: 'Úti', design: 'a' }, { name: 'Inni', design: 'b' }, { name: 'Kjallari', design: 'c' }]);
    eq('id-less views: a removal on the third applies there only',
      take(idless, [{ name: 'Úti', design: 'a' }, { name: 'Inni' }, { name: 'Kjallari' }]),
      [{ name: 'Úti', design: 'a' }, { name: 'Inni' }, { name: 'Kjallari' }]);
    const dup = [{ id: 'v', name: 'A', design: 'a' }, { id: 'v', name: 'B' }];
    eq('duplicate ids: an unchanged emit moves no design', take(dup, structuredClone(dup)), dup);
    eq('duplicate ids: a change to the second applies there only',
      take(dup, [{ id: 'v', name: 'A', design: 'a' }, { id: 'v', name: 'B', design: 'b' }]),
      [{ id: 'v', name: 'A', design: 'a' }, { id: 'v', name: 'B', design: 'b' }]);
    eq('duplicate ids: a removal on the first applies there only',
      take(dup, [{ id: 'v', name: 'A' }, { id: 'v', name: 'B' }]), [{ id: 'v', name: 'A' }, { id: 'v', name: 'B' }]);
    eq('a view whose only key was its design loses it, and stays a view in its place',
      take([{ design: 'a' }, { name: 'Inni', design: 'b' }], [{}, { name: 'Inni', design: 'b' }]), [{}, { name: 'Inni', design: 'b' }]);
    eq('…and with an id the same: the view keeps its id only',
      take([{ id: 'v', design: 'a' }], [{ id: 'v' }]), [{ id: 'v' }]);
    const withNull = [null, { id: 'v1', design: 'a' }, { name: 'Bílskúr', design: 'c' }];
    eq('a null entry: kept, and no design moves', take(withNull, structuredClone(withNull)), withNull);
    eq('a null entry: a change after it still applies to its own view',
      take(withNull, [null, { id: 'v1' }, { name: 'Bílskúr', design: 'b' }]), [null, { id: 'v1' }, { name: 'Bílskúr', design: 'b' }]);
    eq('a null in the emit is not read as a view without a design',
      take([{ name: 'Úti', design: 'a' }], [null]), [{ name: 'Úti', design: 'a' }]);
    eq('a different id at the same index: that view is left alone',
      take([{ id: 'v1', design: 'a' }, { id: 'v2' }], [{ id: 'v2' }, { id: 'v1', design: 'b' }]), [{ id: 'v1', design: 'a' }, { id: 'v2' }]);
    const two = [{ id: 'v1', design: 'a' }, { id: 'v2' }];
    const longer = take(two, [{ id: 'v1' }, { id: 'v2', design: 'b' }, { id: 'v3', design: 'b' }]);
    const shorter = take(two, [{ id: 'v2', design: 'b' }]);
    ok('differing lengths: no view is taken and none created', longer === two && shorter === two, JSON.stringify([longer, shorter]));
  }

  console.log('\ndesigner workbench — drop targets');
  {
    const R = (x, y, width, height) => ({ x, y, width, height });
    const leaf = (path, rect) => ({ path, rect, container: null, childPaths: [] });
    // A row (0,0)–(300,40) holding three leaves 100 wide.
    const row = [
      { path: 'root', rect: R(0, 0, 300, 40), container: 'row', childPaths: ['root.children.0', 'root.children.1', 'root.children.2'] },
      leaf('root.children.0', R(0, 0, 100, 40)), leaf('root.children.1', R(100, 0, 100, 40)), leaf('root.children.2', R(200, 0, 100, 40)),
    ];
    const a = dr.dropTarget({ x: 20, y: 20 }, row);
    eq('over the left half of the first child of a row → index 0', a && [a.parentPath, a.index], ['root', 0]);
    ok('…the marker is a thin vertical line at the row\'s start', a && a.marker.x <= 1 && a.marker.width <= 4 && a.marker.height === 40, JSON.stringify(a));
    const b = dr.dropTarget({ x: 280, y: 20 }, row);
    eq('right half of the last → index n', b && [b.parentPath, b.index], ['root', 3]);
    const mid = dr.dropTarget({ x: 160, y: 20 }, row);
    eq('right half of the middle child → after it', mid && mid.index, 2);
    ok('…the marker sits in the gap between the second and the third', mid && Math.abs(mid.marker.x + mid.marker.width / 2 - 200) <= 1, JSON.stringify(mid));
    eq('outside every box → null', dr.dropTarget({ x: 400, y: 20 }, row), null);
    // The middle child is an empty column.
    const withCol = [row[0], row[1], { path: 'root.children.1', rect: R(100, 0, 100, 40), container: 'column', childPaths: [] }, row[3]];
    const c = dr.dropTarget({ x: 150, y: 20 }, withCol);
    eq('over an empty column → index 0 inside it', c && [c.parentPath, c.index], ['root.children.1', 0]);
    ok('…the marker is a horizontal line inside the column', c && c.marker.width >= 90 && c.marker.height <= 4
      && c.marker.x >= 100 && c.marker.x + c.marker.width <= 200, JSON.stringify(c));
    // A column (0,0)–(100,90) holding three leaves 30 tall.
    const col = [
      { path: 'root', rect: R(0, 0, 100, 90), container: 'column', childPaths: ['root.children.0', 'root.children.1', 'root.children.2'] },
      leaf('root.children.0', R(0, 0, 100, 30)), leaf('root.children.1', R(0, 30, 100, 30)), leaf('root.children.2', R(0, 60, 100, 30)),
    ];
    const d = dr.dropTarget({ x: 50, y: 50 }, col);
    eq('over a leaf in a column, below its middle → after it', d && [d.parentPath, d.index], ['root', 2]);
    eq('…above its middle → before it', dr.dropTarget({ x: 50, y: 35 }, col)?.index, 1);
    // Dragging a row over its own child.
    const nested = [
      { path: 'root', rect: R(0, 0, 300, 100), container: 'column', childPaths: ['root.children.0', 'root.children.1'] },
      { path: 'root.children.0', rect: R(0, 0, 300, 50), container: 'row', childPaths: ['root.children.0.children.0'] },
      leaf('root.children.0.children.0', R(0, 0, 100, 50)), leaf('root.children.1', R(0, 50, 300, 50)),
    ];
    const f = dr.dropTarget({ x: 50, y: 20 }, nested, 'root.children.0');
    ok('dragging a row over its own child → the row\'s parent or null, never the row or inside it',
      f === null || (f.parentPath !== 'root.children.0' && !f.parentPath.startsWith('root.children.0.')), JSON.stringify(f));
    eq('…here, its parent', f && f.parentPath, 'root');
    eq('without dragging, the same point is inside the row', dr.dropTarget({ x: 50, y: 20 }, nested)?.parentPath, 'root.children.0');
    eq('dragging the root → nowhere', dr.dropTarget({ x: 50, y: 20 }, nested, 'root'), null);
    // Every repeat of an each carries the same path; the index comes from the repeat under the pointer.
    const kids = ['root.children.0.children.0', 'root.children.0.children.1'];
    const each = [
      { path: 'root', rect: R(0, 0, 200, 60), container: 'row', childPaths: ['root.children.0'] },
      { path: 'root.children.0', rect: R(0, 0, 100, 60), container: 'column', childPaths: kids },
      { path: 'root.children.0', rect: R(100, 0, 100, 60), container: 'column', childPaths: kids },
      leaf(kids[0], R(0, 0, 100, 30)), leaf(kids[1], R(0, 30, 100, 30)),
      leaf(kids[0], R(100, 0, 100, 30)), leaf(kids[1], R(100, 30, 100, 30)),
    ];
    const h1 = dr.dropTarget({ x: 150, y: 50 }, each);
    eq('in the second repeat of an each → the source container, index from that repeat', h1 && [h1.parentPath, h1.index], ['root.children.0', 2]);
    ok('…and the marker is drawn in that repeat', h1 && h1.marker.x >= 100 && h1.marker.y >= 55, JSON.stringify(h1));

    // A 2 × 2 grid (0,0)–(200,120): cells 100 × 40, lines at y 0–40 and 50–90, room under them.
    const gk = [0, 1, 2, 3].map(i => `root.children.${i}`);
    const cell = (i, dx = 0, p = gk) => leaf(p[i], R(dx + (i % 2) * 100, Math.floor(i / 2) * 50, 100, 40));
    const grid = [{ path: 'root', rect: R(0, 0, 200, 120), container: 'grid', childPaths: gk }, ...[0, 1, 2, 3].map(i => cell(i))];
    const vbar = (m, x, y, h) => m && Math.abs(m.x + m.width / 2 - x) <= 2 && m.width === dr.MARKER_THICKNESS && m.y === y && m.height === h;
    const g1 = dr.dropTarget({ x: 120, y: 20 }, grid);
    eq('grid: between the two cells of line 1 → 1', g1 && [g1.parentPath, g1.index], ['root', 1]);
    ok('…a vertical bar between them, as tall as the line', vbar(g1?.marker, 100, 0, 40), JSON.stringify(g1));
    const g2 = dr.dropTarget({ x: 180, y: 20 }, grid);
    eq('grid: right of line 1\'s last cell → 2 (the next line\'s first)', g2 && g2.index, 2);
    ok('…the bar sits beside that last cell, on line 1', vbar(g2?.marker, 198.5, 0, 40), JSON.stringify(g2));
    const g3d = dr.dropTarget({ x: 20, y: 70 }, grid);
    eq('grid: left half of line 2\'s first cell → 2', g3d && g3d.index, 2);
    ok('…the bar sits at that cell\'s start, on line 2', vbar(g3d?.marker, 1.5, 50, 40), JSON.stringify(g3d));
    const g4 = dr.dropTarget({ x: 60, y: 110 }, grid);
    eq('grid: below everything → 4', g4 && g4.index, 4);
    ok('…the bar sits beside the last cell', vbar(g4?.marker, 198.5, 50, 40), JSON.stringify(g4));
    eq('grid: a point in the gap between lines picks the nearer line', [dr.dropTarget({ x: 20, y: 42 }, grid)?.index,
      dr.dropTarget({ x: 20, y: 48 }, grid)?.index], [0, 2]);
    // Three cells in two columns: line 2 has an empty trailing cell.
    const three = [{ path: 'root', rect: R(0, 0, 200, 90), container: 'grid', childPaths: gk.slice(0, 3) }, cell(0), cell(1), cell(2)];
    const g5 = dr.dropTarget({ x: 150, y: 70 }, three);
    eq('grid: in the empty cell after the last → n', g5 && g5.index, 3);
    ok('…the bar sits right of the last cell, on its line', vbar(g5?.marker, 100, 50, 40), JSON.stringify(g5));
    const g6 = dr.dropTarget({ x: 50, y: 20 }, [{ path: 'root', rect: R(0, 0, 200, 24), container: 'grid', childPaths: [] }]);
    eq('an empty grid → 0', g6 && [g6.parentPath, g6.index], ['root', 0]);
    ok('…a vertical bar at its start', vbar(g6?.marker, 1.5, 0, 24), JSON.stringify(g6));
    // A grid inside each repeat of an each, side by side: judged within the repeat under the pointer.
    const eg = gk.map(p => `root.children.0.children.0.${p.slice(5)}`);
    const gridInEach = [
      { path: 'root', rect: R(0, 0, 400, 90), container: 'row', childPaths: ['root.children.0'] },
      ...[0, 200].flatMap(dx => [
        { path: 'root.children.0', rect: R(dx, 0, 200, 90), container: 'column', childPaths: ['root.children.0.children.0'] },
        { path: 'root.children.0.children.0', rect: R(dx, 0, 200, 90), container: 'grid', childPaths: eg },
        ...[0, 1, 2, 3].map(i => cell(i, dx, eg))]),
    ];
    const g7 = dr.dropTarget({ x: 380, y: 20 }, gridInEach);
    eq('a grid in the second repeat of an each: that repeat\'s cells decide', g7 && [g7.parentPath, g7.index], ['root.children.0.children.0', 2]);
    ok('…and the bar is drawn in that repeat', vbar(g7?.marker, 398.5, 0, 40), JSON.stringify(g7));
    const g8 = dr.dropTarget({ x: 220, y: 70 }, gridInEach);
    eq('…its line 2 first cell, not the first repeat\'s', g8 && g8.index, 2);
    ok('…drawn at x 200', vbar(g8?.marker, 201.5, 50, 40), JSON.stringify(g8));
    ok('withinPath: a path is within itself and its ancestors only',
      dr.withinPath('root.children.1.children.0', 'root.children.1') && dr.withinPath('root.children.1', 'root.children.1')
      && !dr.withinPath('root.children.10', 'root.children.1'));
  }

  console.log('\ndesigner workbench — edits from the tile area');
  {
    const text = (s) => ({ type: 'text', source: s });
    const D = (root) => ({ name: 'T', applies_to: ['relay'], root });
    const base = D({ type: 'row', children: [text('name'), { type: 'toggle', role: 'state' }] });
    const baseJson = JSON.stringify(base);
    const kinds = (r) => r.ok ? r.design.root.children.map(c => c.type) : r.reason;

    const r1 = bm.insertPart(base, 'root', 0, { type: 'value', role: 'power' });
    eq('a part from the palette goes where it is dropped', kinds(r1), ['value', 'text', 'toggle']);
    eq('…and says where it landed', r1.path, 'root.children.0');
    const fresh = D({ type: 'row', children: [text('name'), { type: 'row', children: [{ type: 'spacer' }] }] });
    const r2 = bm.insertPart(fresh, 'root.children.1', 0, { type: 'value', role: 'power' });
    eq('the first real part in a fresh Row replaces its spacer, in one edit', r2.ok && r2.design.root.children[1].children, [{ type: 'value', role: 'power' }]);
    eq('…landing first', r2.path, 'root.children.1.children.0');
    eq('a spacer dropped beside the placeholder is a second spacer', bm.insertPart(fresh, 'root.children.1', 1, { type: 'spacer' }).design.root.children[1].children.length, 2);
    const intoLeaf = bm.insertPart(base, 'root.children.0', 0, text('area'));
    ok('a part dropped into a leaf is refused with a reason', !intoLeaf.ok && intoLeaf.reason.length > 0);

    const m1 = bm.movePart(base, 'root.children.1', 'root', 0);
    eq('moving the switch before the name reorders', kinds(m1), ['toggle', 'text']);
    eq('…and says where it landed', m1.path, 'root.children.0');
    const same = bm.movePart(base, 'root.children.0', 'root', 1);
    ok('moving a part to its own place gives the same design (no edit)', same.ok && bm.sameDesign(same.design, base));
    ok('…as does the gap before it', bm.sameDesign(bm.movePart(base, 'root.children.0', 'root', 0).design, base));
    const nest = D({ type: 'column', children: [{ type: 'row', children: [text('name')] }, text('area')] });
    const m2 = bm.movePart(nest, 'root.children.0.children.0', 'root', 2);
    eq('moving out a container\'s last child takes the emptied container away, in one edit', m2.ok && m2.design.root.children, [text('area'), text('name')]);
    eq('…and says where the part landed', m2.path, 'root.children.1');
    const m2b = bm.movePart(nest, 'root.children.0.children.0', 'root', 0);
    eq('…also when it lands before the emptied container', m2b.ok && m2b.design.root.children, [text('name'), text('area')]);
    eq('…path', m2b.path, 'root.children.0');
    const two = D({ type: 'column', children: [{ type: 'row', children: [{ type: 'column', children: [text('name')] }] }, { type: 'row', children: [text('area'), text('model')] }] });
    const m2c = bm.movePart(two, 'root.children.0.children.0.children.0', 'root.children.1', 1);
    eq('…every container the move empties goes, up to one that still holds something',
      m2c.ok && m2c.design.root.children, [{ type: 'row', children: [text('area'), text('name'), text('model')] }]);
    eq('…path', m2c.path, 'root.children.0.children.1');
    const m3 = bm.movePart(nest, 'root.children.0', 'root.children.0.children.0', 0);
    ok('a container dropped into its own child is refused with a reason', !m3.ok && m3.reason === 'A part cannot be moved into itself.', m3.reason);
    const m4 = bm.movePart(nest, 'root.children.0', 'root.children.0', 0);
    ok('…and into itself', !m4.ok && m4.reason === 'A part cannot be moved into itself.', m4.reason);
    const intoFresh = D({ type: 'column', children: [text('name'), text('area'), { type: 'row', children: [{ type: 'spacer' }] }] });
    const m5 = bm.movePart(intoFresh, 'root.children.0', 'root.children.2', 0);
    eq('moving a part into a fresh Row replaces its spacer', m5.ok && m5.design.root.children, [text('area'), { type: 'row', children: [text('name')] }]);
    eq('…path', m5.path, 'root.children.1.children.0');

    let deep = text('name');
    for (let i = 0; i < 10; i++) deep = { type: 'column', children: [deep] };
    const deepD = D({ type: 'row', children: [deep, text('area')] });
    ok('(the deep fixture is valid)', !('errors' in dv.validateDesign(deepD)));
    const innermost = 'root.children.0' + '.children.0'.repeat(9);
    const tooDeep = bm.insertPart(deepD, innermost, 0, { type: 'column', children: [{ type: 'spacer' }] });
    eq('a drop past the depth limit is refused with a reason', [tooDeep.ok, tooDeep.reason], [false, 'That is too many levels of rows and columns inside each other.']);
    const deepTwo = D({ type: 'row', children: [deep, { type: 'row', children: [text('area'), text('model')] }] });
    const tooDeepMove = bm.movePart(deepTwo, 'root.children.1', innermost, 0);
    eq('…and a move past it', [tooDeepMove.ok, tooDeepMove.reason], [false, 'That is too many levels of rows and columns inside each other.']);
    const many = D({ type: 'row', children: Array.from({ length: 199 }, () => text('name')) });
    const tooMany = bm.insertPart(many, 'root', 0, text('area'));
    ok('a drop past the node limit is refused with a reason', !tooMany.ok && /more than 200/.test(tooMany.reason), tooMany.reason);

    eq('Delete removes the part', bm.deletePart(base, 'root.children.1').design.root.children, [text('name')]);
    eq('…and selects its parent', bm.deletePart(base, 'root.children.1').path, 'root');
    eq('deleting a container\'s last child removes the container too, in one edit', bm.deletePart(nest, 'root.children.0.children.0').design.root.children, [text('area')]);
    const lone = D({ type: 'row', children: [text('name')] });
    const d3 = bm.deletePart(lone, 'root.children.0');
    eq('deleting the root\'s last part leaves a spacer, not a refusal', d3.ok && d3.design.root.children, [{ type: 'spacer' }]);
    const lone2 = D({ type: 'row', children: [{ type: 'column', children: [{ type: 'row', children: [text('name')] }] }] });
    eq('…also when the emptied containers go all the way up', bm.deletePart(lone2, 'root.children.0.children.0.children.0').design.root.children, [{ type: 'spacer' }]);
    const d5 = bm.deletePart(D({ type: 'row', children: [{ type: 'spacer' }] }), 'root.children.0');
    ok('the root\'s last spacer stays, and says why', !d5.ok && d5.reason.length > 0);
    eq('the root itself cannot be deleted, and says so in the designer\'s words', bm.deletePart(base, 'root').reason, 'The tile itself cannot be removed.');

    const s1 = bm.shiftPart(base, 'root.children.0', 1);
    eq('Alt+Arrow moves a part one place later', [kinds(s1), s1.path], [['toggle', 'text'], 'root.children.1']);
    eq('…and back', kinds(bm.shiftPart(s1.design, 'root.children.1', -1)), ['text', 'toggle']);
    ok('…not past either end', !bm.shiftPart(base, 'root.children.0', -1).ok && !bm.shiftPart(base, 'root.children.1', 1).ok);
    eq('the input design is never written', JSON.stringify(base), baseJson);

    {
      // Out of a container and into one, without a pointer (Alt+Left / Alt+Right, the outline's buttons).
      const row = (...children) => ({ type: 'row', children });
      const each = (...children) => ({ type: 'each', of: 'channels', children });
      const pw = { type: 'value', role: 'power' };
      const inRow = D({ type: 'column', children: [row(text('name'), pw), text('model')] });
      const inRowJson = JSON.stringify(inRow);
      const o1 = bm.outdentPart(inRow, 'root.children.0.children.1');
      eq('outdent: a part in a row inside the root moves out, to just after the row', o1.ok && o1.design.root.children,
        [row(text('name')), pw, text('model')]);
      eq('…and says where it landed', o1.path, 'root.children.1');
      const o2 = bm.outdentPart(nest, 'root.children.0.children.0');
      eq('outdent that empties its row removes the row, in the same edit', o2.ok && o2.design.root.children, [text('name'), text('area')]);
      eq('…and the path is where the part is now, not after the row that went', o2.path, 'root.children.0');
      const deepOut = D({ type: 'column', children: [text('model'), row({ type: 'column', children: [pw] }, text('name'))] });
      const o3 = bm.outdentPart(deepOut, 'root.children.1.children.0.children.0');
      eq('…also one level down: the emptied column goes and the part takes its place', o3.ok && o3.design.root.children,
        [text('model'), row(pw, text('name'))]);
      eq('…path', o3.path, 'root.children.1.children.0');
      const top = bm.outdentPart(inRow, 'root.children.1');
      ok('outdent at the root\'s own children is refused: "Already at the top level."', !top.ok && top.reason === 'Already at the top level.', top.reason);
      ok('…and the tile itself cannot be moved out', !bm.outdentPart(inRow, 'root').ok);

      const ind = D({ type: 'column', children: [row(text('name')), pw, text('model')] });
      const i1 = bm.indentPart(ind, 'root.children.1');
      eq('indent: a part moves into the container directly before it, at its end', i1.ok && i1.design.root.children,
        [row(text('name'), pw), text('model')]);
      eq('…path', i1.path, 'root.children.0.children.1');
      const after = D({ type: 'column', children: [pw, row(text('name'))] });
      const i2 = bm.indentPart(after, 'root.children.0');
      eq('…with no container before it, into the one directly after it, at its start', i2.ok && i2.design.root.children, [row(pw, text('name'))]);
      eq('…path (the container moved up one place)', i2.path, 'root.children.0.children.0');
      const both = D({ type: 'column', children: [row(text('name')), pw, row(text('model'))] });
      eq('…the one before wins over the one after', bm.indentPart(both, 'root.children.1').path, 'root.children.0.children.1');
      const fresh2 = D({ type: 'column', children: [row({ type: 'spacer' }), pw] });
      const i3 = bm.indentPart(D({ type: 'column', children: [pw, row({ type: 'spacer' })] }), 'root.children.0');
      eq('…into a fresh Row it replaces the placeholder', i3.ok && i3.design.root.children, [row(pw)]);
      eq('…path', i3.path, 'root.children.0.children.0');
      eq('…a leaf before it is not a container: the one after is used', bm.indentPart(D({ type: 'column', children: [text('name'), pw, row(text('model'))] }), 'root.children.1').path,
        'root.children.1.children.0');
      const f2 = bm.indentPart(fresh2, 'root.children.1');
      eq('…into a fresh Row before it, the placeholder is replaced too', f2.ok && f2.design.root.children, [row(pw)]);
      eq('…path', f2.path, 'root.children.0.children.0');
      const none = bm.indentPart(base, 'root.children.0');
      ok('indent with no container beside it is refused: "No row, column, grid or Per channel block beside it to move into."',
        !none.ok && none.reason === 'No row, column, grid or Per channel block beside it to move into.', none.reason);
      ok('…and the tile itself cannot be moved in', !bm.indentPart(base, 'root').ok);

      const blocks = D({ type: 'column', children: [each(text('name')), each(text('area'))] });
      const blocksJson = JSON.stringify(blocks);
      const vReason = dv.validateDesign(D({ type: 'column', children: [each(each({ type: 'spacer' }))] }));
      const ib = bm.indentPart(blocks, 'root.children.1');
      ok('indenting a Per channel block into the one before it is refused, in the designer\'s words',
        !ib.ok && !vReason.ok && ib.reason === 'A Per channel block cannot go inside another Per channel block.', ib.reason);
      eq('…and leaves the design identical', JSON.stringify(blocks), blocksJson);
      const ic = bm.indentPart(D({ type: 'column', children: [each(text('name')), { type: 'value', role: 'power', channel: 2 }] }), 'root.children.1');
      eq('a part with a channel indented into a block loses the channel', ic.ok && ic.design.root.children, [each(text('name'), pw)]);
      const oc = bm.outdentPart(D({ type: 'column', children: [each(text('name'), pw)] }), 'root.children.0.children.1');
      eq('…and outdented out of one has none to get back', oc.ok && oc.design.root.children, [each(text('name')), pw]);

      const ph = D({ type: 'column', children: [row({ type: 'spacer' }), text('name')] });
      const phJson = JSON.stringify(ph);
      const po = bm.outdentPart(ph, 'root.children.0.children.0');
      ok('a placeholder spacer is not a part: it cannot be moved out', !po.ok && po.reason.length > 0, JSON.stringify(po));
      const pi = bm.indentPart(D({ type: 'column', children: [{ type: 'spacer' }, row(text('name'))] }), 'root.children.0');
      ok('…or in', !pi.ok && pi.reason === po.reason, JSON.stringify(pi));
      const userSpace = { type: 'spacer', style: { grow: 1 } };
      const us = bm.indentPart(D({ type: 'column', children: [row(text('name')), userSpace] }), 'root.children.1');
      eq('…a Space the user added is a part and moves', us.ok && us.design.root.children, [row(text('name'), userSpace)]);
      eq('refused moves leave their input identical', [JSON.stringify(ph), JSON.stringify(inRow)], [phJson, inRowJson]);
      ok('a refused move returns no design', !('design' in top) && !('design' in none) && !('design' in ib));

      // partMove: the one decision the keys and the outline's buttons share.
      eq('partMove up / down are the sibling moves', [bm.partMove(base, 'root.children.0', 'down').path, bm.partMove(base, 'root.children.1', 'up').path],
        ['root.children.1', 'root.children.0']);
      eq('partMove out / in are outdent / indent', [bm.partMove(inRow, 'root.children.0.children.1', 'out').path, bm.partMove(ind, 'root.children.1', 'in').path],
        ['root.children.1', 'root.children.0.children.1']);
      const mb = bm.moveButtons(inRow, 'root.children.0.children.1');
      eq('moveButtons: four, up, down, out, in, each named for the part, Out for the container it leaves', mb.map(b => [b.dir, b.name]), [
        ['up', 'Move Power value up'], ['down', 'Move Power value down'], ['out', 'Move Power value out of Row'], ['in', 'Move Power value in']]);
      eq('…In for the container it would land in; Out of the tile itself at the top level',
        bm.moveButtons(ind, 'root.children.1').map(b => b.name).slice(2), ['Move Power value out of the tile', 'Move Power value into Row']);
      eq('removeButton: named for the part, what Delete does', [bm.removeButton(inRow, 'root.children.0.children.1'), bm.removeButton(ind, 'root.children.1')],
        [{ name: 'Remove Power value', disabled: false }, { name: 'Remove Power value', disabled: false }]);
      eq('…disabled with the reason where Delete is refused (the tile\'s last space); none for the tile or a missing path',
        [bm.removeButton(D({ type: 'column', children: [{ type: 'spacer' }] }), 'root.children.0'), bm.removeButton(ind, 'root'), bm.removeButton(ind, 'root.children.9')],
        [{ name: 'Remove Space', disabled: true, reason: 'The tile needs at least one part, so its last space stays.' }, undefined, undefined]);
      // What each edit says, in the polite status under the tile.
      const addR = bm.insertPart(ind, 'root.children.0', 1, text('area'));
      const addT = bm.insertPart(ind, 'root', 3, text('area'));
      eq('addedText: the part and the container it went into; the root is "the tile"',
        [bm.addedText(addR.design, addR.path), bm.addedText(addT.design, addT.path)], ['Room added to Row', 'Room added to the tile']);
      eq('removedText: the part, from the design it was removed from', bm.removedText(ind, 'root.children.1'), 'Power value removed');
      const mvIn = bm.partMove(ind, 'root.children.1', 'in');
      const mvOut = bm.partMove(inRow, 'root.children.0.children.1', 'out');
      eq('movedText: up, down, out of the container it left, into the one it entered',
        [bm.movedText(ind, 'root.children.1', ind, 'root.children.0', 'up'), bm.movedText(ind, 'root.children.1', ind, 'root.children.2', 'down'),
          bm.movedText(inRow, 'root.children.0.children.1', mvOut.design, mvOut.path, 'out'), bm.movedText(ind, 'root.children.1', mvIn.design, mvIn.path, 'in')],
        ['Moved up', 'Moved down', 'Moved out of Row', 'Moved into Row']);
      eq('…a drag reads as up or down within its container, else into where it landed',
        [bm.movedText(ind, 'root.children.2', ind, 'root.children.0'), bm.movedText(ind, 'root.children.0', ind, 'root.children.2'),
          bm.movedText(ind, 'root.children.1', mvIn.design, mvIn.path)], ['Moved up', 'Moved down', 'Moved into Row']);
      {
        // The only part of the first Row dragged into the second: the first Row
        // goes, so the second becomes root.children.0 — the same parent path
        // as where the part came from, but another container.
        const two = D({ type: 'column', children: [{ type: 'row', children: [text('name')] }, { type: 'row', children: [{ type: 'toggle', role: 'state' }] }] });
        const drag = bm.movePart(two, 'root.children.0.children.0', 'root.children.1', 1);
        eq('…a drag that empties and removes its Row lands at a path under the same parent path (the case below)',
          [drag.ok, drag.path], [true, 'root.children.0.children.1']);
        eq('…and reads as into the other Row, decided on the containers, not the paths',
          bm.movedText(two, 'root.children.0.children.0', drag.design, drag.path, undefined, 'root.children.1'), 'Moved into Row');
        const one = D({ type: 'column', children: [{ type: 'row', children: [text('name'), text('area')] }] });
        const back = bm.movePart(one, 'root.children.0.children.1', 'root.children.0', 0);
        eq('…a drag within one Row still reads as up or down',
          bm.movedText(one, 'root.children.0.children.1', back.design, back.path, undefined, 'root.children.0'), 'Moved up');
      }
      eq('containerName: the root is "the tile", anything else its outline label',
        [bm.containerName(ind, 'root'), bm.containerName(ind, undefined), bm.containerName(ind, 'root.children.0')], ['the tile', 'the tile', 'Row']);
      eq('…disabled where the move is refused (the last in its row; nothing beside it to go into)', mb.map(b => b.disabled), [false, true, false, true]);
      ok('…a disabled one carries the reason', mb[3].reason === 'No row, column, grid or Per channel block beside it to move into.' && mb[0].reason === undefined, JSON.stringify(mb));
      eq('…at the root\'s own children Out is disabled', bm.moveButtons(ind, 'root.children.1').map(b => b.disabled), [false, false, true, false]);
      eq('…none for the tile itself or a path the design does not have', [bm.moveButtons(ind, 'root'), bm.moveButtons(ind, 'root.children.9')], [[], []]);
      const mph = bm.moveButtons(ph, 'root.children.0.children.0');
      eq('…a placeholder\'s Out and In are disabled', mph.map(b => b.disabled).slice(2), [true, true]);
      eq('no move writes its input', [JSON.stringify(inRow), JSON.stringify(ph)], [inRowJson, phJson]);
    }

    const boxes = bm.boxesFor(nest, [
      { path: 'root', rect: { x: 0, y: 0, width: 10, height: 10 } },
      { path: 'root.children.0', rect: { x: 0, y: 0, width: 10, height: 5 } },
      { path: 'root.children.0.children.0', rect: { x: 0, y: 0, width: 5, height: 5 } },
      { path: 'root.children.9', rect: { x: 0, y: 0, width: 1, height: 1 } },
    ]);
    eq('boxes: axis and child paths come from the design, not the DOM', boxes.map(x => [x.path, x.container, x.childPaths]), [
      ['root', 'column', ['root.children.0', 'root.children.1']],
      ['root.children.0', 'row', ['root.children.0.children.0']],
      ['root.children.0.children.0', null, []],
    ]);
    const freshRow = D({ type: 'column', children: [{ type: 'row', children: [text('name')] }, { type: 'row', style: { gap: 8 }, children: [{ type: 'spacer' }] }] });
    const fb = bm.boxesFor(freshRow, [
      { path: 'root', rect: { x: 0, y: 0, width: 300, height: 48 } },
      { path: 'root.children.0', rect: { x: 0, y: 0, width: 300, height: 40 } },
      { path: 'root.children.1', rect: { x: 0, y: 48, width: 300, height: 0 } },
      { path: 'root.children.1.children.0', rect: { x: 0, y: 48, width: 0, height: 0 } },
    ]);
    eq('a container holding only the placeholder (drawn 0 tall) gets a 24 px drop box around its centre; others keep their rects',
      fb.map(b => [b.path, b.rect]), [
        ['root', { x: 0, y: 0, width: 300, height: 48 }], ['root.children.0', { x: 0, y: 0, width: 300, height: 40 }],
        ['root.children.1', { x: 0, y: 36, width: 300, height: 24 }], ['root.children.1.children.0', { x: 0, y: 48, width: 0, height: 0 }]]);
    const fdrop = dr.dropTarget({ x: 150, y: 55 }, fb);
    eq('…so a drop just under the first line lands in the fresh Row', fdrop && fdrop.parentPath, 'root.children.1');
    const fins = bm.insertPart(freshRow, fdrop.parentPath, fdrop.index, { type: 'value', role: 'power' });
    eq('…and replaces its placeholder', fins.ok && fins.design.root.children[1].children, [{ type: 'value', role: 'power' }]);
    const oneLine = D({ type: 'column', children: [{ type: 'row', children: [text('name')] }] });
    const ob = bm.boxesFor(oneLine, [
      { path: 'root', rect: { x: 10, y: 10, width: 300, height: 40 } },
      { path: 'root.children.0', rect: { x: 10, y: 10, width: 300, height: 40 } },
      { path: 'root.children.0.children.0', rect: { x: 10, y: 20, width: 100, height: 20 } },
    ], { x: 0, y: 0, width: 320, height: 90 });
    eq('with the tile\'s area, the root\'s box takes in all of it; nothing else changes', ob.map(b => b.rect), [
      { x: 0, y: 0, width: 320, height: 90 }, { x: 10, y: 10, width: 300, height: 40 }, { x: 10, y: 20, width: 100, height: 20 }]);
    const under = dr.dropTarget({ x: 150, y: 70 }, ob);
    eq('…so a drop under a column root\'s only line lands in the tile, after the line', under && [under.parentPath, under.index], ['root', 1]);
    const over = dr.dropTarget({ x: 150, y: 30 }, ob);
    eq('…and a drop on the line still lands in the line', over && over.parentPath, 'root.children.0');
    eq('targetRect: a 0 × 0 empty Row is 24 × 24 around its point; a leaf or a filled container keeps its rect', [
      bm.targetRect({ type: 'row', children: [{ type: 'spacer' }] }, { x: 100, y: 20, width: 0, height: 0 }),
      bm.targetRect({ type: 'spacer' }, { x: 1, y: 2, width: 0, height: 0 }),
      bm.targetRect({ type: 'row', children: [text('name')] }, { x: 1, y: 2, width: 3, height: 4 }),
      bm.targetRect({ type: 'row', children: [{ type: 'spacer' }] }, { x: 0, y: 0, width: 50, height: 30 })],
      [{ x: 88, y: 8, width: 24, height: 24 }, { x: 1, y: 2, width: 0, height: 0 }, { x: 1, y: 2, width: 3, height: 4 }, { x: 0, y: 0, width: 50, height: 30 }]);

    // Direction: a row turned into a column and back.
    const lineD = D({ type: 'row', style: { align: 'center', gap: 8 }, children: [text('name'), { type: 'toggle', role: 'state' }, { type: 'row', children: [{ type: 'value', role: 'power' }] }] });
    const lineJson = JSON.stringify(lineD);
    const sd1 = bm.setDirection(lineD, 'root', 'column');
    eq('setDirection: the row root becomes a column, children and style kept', sd1.ok && [sd1.design.root.type, sd1.design.root.style, sd1.path],
      ['column', { align: 'center', gap: 8 }, 'root']);
    ok('…the children are the same objects (only the turned node is copied)', sd1.ok && sd1.design.root.children === lineD.root.children);
    eq('…and back', bm.setDirection(sd1.design, 'root', 'row').design.root, lineD.root);
    eq('…an inner row too', bm.setDirection(lineD, 'root.children.2', 'column').design.root.children[2].type, 'column');
    ok('…the same direction gives the same design', bm.sameDesign(bm.setDirection(lineD, 'root', 'row').design, lineD));
    ok('an each or a leaf cannot change direction', [
      bm.setDirection(D({ type: 'column', children: [{ type: 'each', of: 'channels', children: [text('name')] }] }), 'root.children.0', 'row'),
      bm.setDirection(D({ type: 'column', children: [{ type: 'each', of: 'channels', children: [text('name')] }] }), 'root.children.0', 'grid'),
      bm.setDirection(lineD, 'root.children.0', 'column'),
      bm.setDirection(lineD, 'root.children.0', 'grid')].every(r => !r.ok && r.reason.length > 0));
    ok('…nor a part that is gone', !bm.setDirection(lineD, 'root.children.9', 'column').ok);
    ok('…nor to something that is not a direction', !bm.setDirection(lineD, 'root', 'each').ok && !bm.setDirection(lineD, 'root', 'text').ok);
    eq('directionOf', [bm.directionOf({ type: 'row' }), bm.directionOf({ type: 'column' }), bm.directionOf({ type: 'grid' }),
      bm.directionOf({ type: 'each' }), bm.directionOf(undefined)], ['row', 'column', 'grid', undefined, undefined]);
    // Row → grid → column: children and style kept, columns added and dropped.
    const toGrid = bm.setDirection(lineD, 'root', 'grid');
    eq('setDirection: a row becomes a grid of 2 columns, children and style kept', toGrid.ok && [toGrid.design.root.type,
      toGrid.design.root.columns, toGrid.design.root.style, toGrid.path], ['grid', 2, { align: 'center', gap: 8 }, 'root']);
    ok('…the same children', toGrid.ok && toGrid.design.root.children === lineD.root.children);
    const toCol = toGrid.ok && bm.setDirection(toGrid.design, 'root', 'column');
    eq('…and the grid a column, without columns', toCol && toCol.ok && toCol.design.root,
      { type: 'column', style: { align: 'center', gap: 8 }, children: lineD.root.children });
    ok('…the column is a valid design', toCol && dv.validateDesign(toCol.design).ok);
    const g3 = D({ type: 'grid', columns: 3, children: [text('name'), text('area')] });
    eq('a grid\'s own columns stay when it is already a grid', bm.setDirection(g3, 'root', 'grid').design.root.columns, 3);
    eq('…and a grid turned into a row loses them', 'columns' in bm.setDirection(g3, 'root', 'row').design.root, false);
    eq('a row that already says columns (YAML) keeps that number as a grid',
      bm.setDirection(D({ type: 'row', columns: 4, children: [text('name')] }), 'root', 'grid').design.root.columns, 4);
    eq('setDirection never writes its input', JSON.stringify(lineD), lineJson);

    eq('gridColumnsPatch: a whole number 1–6; out of range is clamped, empty or unreadable clears', [
      bm.gridColumnsPatch('3'), bm.gridColumnsPatch(' 9 '), bm.gridColumnsPatch('0'), bm.gridColumnsPatch('2.6'),
      bm.gridColumnsPatch(''), bm.gridColumnsPatch('x')],
      [{ columns: 3 }, { columns: 6 }, { columns: 1 }, { columns: 3 }, { columns: undefined }, { columns: undefined }]);
    eq('…the field\'s default is the card\'s: one column', bm.GRID_COLUMNS_DEFAULT, 1);
    eq('missingFor walks a grid\'s cells', bm.missingFor(D({ type: 'grid', columns: 2, children: [
      text('name'), { type: 'value', role: 'power' }, { type: 'value', role: 'battery' }] }),
    { device: { online: {} }, channels: [{ state: {} }] }).map(m => m.path), ['root.children.1', 'root.children.2']);

    eq('an each lays out as a column, a grid as a grid, a leaf holds nothing',
      [bm.axisOf({ type: 'each' }), bm.axisOf({ type: 'grid' }), bm.axisOf({ type: 'text' })], ['column', 'grid', null]);
    eq('boxesFor marks a grid as a grid', bm.boxesFor(g3, [{ path: 'root', rect: { x: 0, y: 0, width: 10, height: 10 } }])[0].container, 'grid');

    const vD = D({ type: 'column', children: [{ type: 'row', children: [{ type: 'value', role: 'power' }] }] });
    eq('crumbs: Tile › Row › Power value', bm.crumbsOf(vD, 'root.children.0.children.0').map(x => x.label), ['Tile', 'Row', 'Power value']);
    eq('crumbs of a path that is gone: none', bm.crumbsOf(vD, 'root.children.5'), []);
    eq('breadcrumb: the selection\'s crumbs; with nothing selected (or a selection that is gone) the one crumb Tile, which stands for the Tile settings',
      [bm.breadcrumb(vD, 'root.children.0.children.0').map(x => x.label), bm.breadcrumb(vD, undefined), bm.breadcrumb(vD, 'root.children.5'), bm.breadcrumb(undefined, undefined)],
      [['Tile', 'Row', 'Power value'], [{ path: '', label: 'Tile' }], [{ path: '', label: 'Tile' }], []]);
    eq('outline: every node with its depth and label', bm.outlineOf(base).map(o => [o.path, o.depth, o.label]),
      [['root', 0, 'Tile'], ['root.children.0', 1, 'Name'], ['root.children.1', 1, 'Switch']]);
    eq('labels', [bm.nodeLabel({ type: 'text', text: 'Halló' }), bm.nodeLabel({ type: 'text', source: 'area' }),
      bm.nodeLabel({ type: 'toggle', role: 'input' }), bm.nodeLabel({ type: 'each', of: 'channels', children: [] }), bm.nodeLabel({ type: 'spacer' })],
      ['Text “Halló”', 'Room', 'Input button', 'Per channel', 'Space']);

    const user = {
      type: 'custom:ha-device-dashboard', title: 'Heimili', theme: 'midnight', views: [{ id: 'v' }], header_cards: [{ type: 'x' }],
      footer_cards: [{ type: 'x' }], area_cards: { Stofa: [{ type: 'x' }] }, areas: ['Stofa'], hidden_devices: ['d1'], favorites: ['d1'],
      show_offline: false, design: 'other', designs: { other: base }, device_styles: { d1: { confirm_off: true, design: 'other' } },
    };
    const userJson = JSON.stringify(user);
    const bc = bm.benchConfig(user, 'd1', base);
    eq('bench config: the one device', bc.devices, ['d1']);
    eq('…designs holds only the draft, and the device uses it',
      [Object.keys(bc.designs), bc.designs[bm.DRAFT_ID] === base, bc.device_styles.d1], [['__draft'], true, { confirm_off: true, design: '__draft' }]);
    ok('…no header, attention, rooms, views, embedded cards, pins or other filters',
      bc.show_header === false && bc.show_attention === false && bc.show_rooms === false && bc.show_collapse_all === false
      && ['views', 'header_cards', 'footer_cards', 'area_cards', 'areas', 'hidden_devices', 'favorites', 'design'].every(k => !(k in bc))
      && bc.show_offline !== false && bc.columns === 1);
    eq('…the look is the user\'s', [bc.theme, bc.type, bc.title], ['midnight', 'custom:ha-device-dashboard', 'Heimili']);
    eq('…and the user\'s config is not written', JSON.stringify(user), userJson);

    // The preview's card: the same narrowing over several devices, the draft at the card rung.
    const puser = { ...user, design: ['other', 'none'], views: [{ id: 'v', design: 'other' }],
      device_styles: { d1: { confirm_off: true, design: 'other' }, d2: { design: 'none' }, d3: 'bogus' },
      profile_styles: { relay: { color: '#f00', design: ['other'] } }, area_styles: { Stofa: { design: 'other', tile_gap: 4 }, 'No Area': { design: 'none' } } };
    const puserJson = JSON.stringify(puser);
    const pc = bm.previewConfig(puser, ['d1', 'd2'], base);
    eq('preview config: the devices shown', pc.devices, ['d1', 'd2']);
    eq('…the draft is the only design, at the card rung', [Object.keys(pc.designs), pc.designs[bm.DRAFT_ID] === base, pc.design], [['__draft'], true, '__draft']);
    eq('…no device, type or room block keeps a design that could outrank the draft; the rest of each block stays',
      [pc.device_styles, pc.profile_styles, pc.area_styles],
      [{ d1: { confirm_off: true }, d2: {}, d3: 'bogus' }, { relay: { color: '#f00' } }, { Stofa: { tile_gap: 4 }, 'No Area': {} }]);
    ok('…the same chrome off as the workbench, and no views',
      ['show_header', 'show_attention', 'show_firmware_summary', 'show_rooms', 'show_collapse_all'].every(k => pc[k] === false)
      && !('views' in pc) && !('header_cards' in pc) && !('favorites' in pc) && pc.show_offline === true && pc.columns === 1);
    eq('…the look is the user\'s', [pc.theme, pc.title], ['midnight', 'Heimili']);
    eq('…and the user\'s config is not written', JSON.stringify(puser), puserJson);
    eq('preview config with no config at all', [bm.previewConfig(undefined, [], base).design, bm.previewConfig(undefined, [], base).devices], ['__draft', []]);
    ok('preview config: a draft that does not fit a device still reaches it — the card decides, and draws the normal tile',
      bm.previewConfig(puser, ['d3'], { ...base, applies_to: ['lock'] }).design === '__draft');

    const roles = { device: ['battery', 'online'], channel: ['state', 'power', 'input'], maxChannels: 2 };
    eq('value roles: what the devices have, readings first, no input', bm.valueRoles(roles), ['power', 'battery', 'state', 'online']);
    eq('…plus the node\'s own role when the devices lack it', bm.valueRoles(roles, 'energy'), ['power', 'battery', 'state', 'online', 'energy']);
    eq('toggle roles', [bm.toggleRoles(roles), bm.toggleRoles({ device: [], channel: [], maxChannels: 0 }, 'state')], [['state', 'input'], ['state']]);
    eq('slider roles: the slider roles the devices have, the node\'s own kept',
      [bm.sliderRoles({ device: [], channel: ['state', 'brightness', 'climate'], maxChannels: 1 }), bm.sliderRoles(roles), bm.sliderRoles(roles, 'cover')],
      [['brightness', 'climate'], [], ['cover']]);
    eq('slider labels, as the palette names them',
      [bm.nodeLabel({ type: 'slider', role: 'brightness' }), bm.nodeLabel({ type: 'slider', role: 'cover' }),
        bm.nodeLabel({ type: 'slider', role: 'climate', channel: 2 }), bm.nodeLabel({ type: 'slider' })],
      ['Brightness slider', 'Position slider', 'Temperature slider 2', 'Slider']);
    eq('slider Min / Max defaults: 0–100, a thermostat its own',
      [bm.sliderBoundDefault('brightness', 'min'), bm.sliderBoundDefault('cover', 'max'), bm.sliderBoundDefault('climate', 'min')],
      ['0', '100', "The thermostat's own"]);
    eq('slider Min / Max patch: a number sets it, empty or junk clears it',
      [bm.sliderBoundPatch('min', ' 10 '), bm.sliderBoundPatch('max', '22.5'), bm.sliderBoundPatch('min', ''), bm.sliderBoundPatch('max', 'abc')],
      [{ min: 10 }, { max: 22.5 }, { min: undefined }, { max: undefined }]);
    {
      const yaml = D({ type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'slider', role: 'brightness', orientation: 'vertical', channel: 1, min: 5 }] });
      const r1 = um.updateNode(yaml, 'root.children.1', bm.sliderBoundPatch('max', '80'));
      eq('a Max edit keeps what YAML wrote that the panel does not show', r1.ok && r1.design.root.children[1],
        { type: 'slider', role: 'brightness', orientation: 'vertical', channel: 1, min: 5, max: 80 });
      const r2 = um.updateNode(yaml, 'root.children.1', bm.sliderBoundPatch('max', '3'));
      ok('a Max under Min is refused by the validator, not written', !r2.ok);
      const r3 = um.updateNode(yaml, 'root.children.1', bm.sliderBoundPatch('min', ''));
      eq('clearing Min removes the key', r3.ok && 'min' in r3.design.root.children[1], false);
    }
    eq('a style change merges into the node\'s style', bm.stylePatch({ type: 'row', style: { gap: 8 } }, 'align', 'center'), { style: { gap: 8, align: 'center' } });
    ok('…and clearing its last key removes the style', (() => { const p = bm.stylePatch({ type: 'row', style: { gap: 8 } }, 'gap', undefined); return 'style' in p && p.style === undefined; })());
    {
      const bound = { type: 'text', role: 'power', text: 'Afl' };
      eq('textBindingNote: a text bound to a role is shown read-only, never as Own text',
        bm.textBindingNote(bound), `Reads ${bm.roleLabel('power')}. Edit it in YAML.`);
      eq('…a text bound to a fixed entity likewise',
        bm.textBindingNote({ type: 'text', entity: 'sensor.eldhus_afl', text: 'x' }), 'Reads a fixed entity, sensor.eldhus_afl. Edit it in YAML.');
      eq('…and an ordinary text node, own or sourced, is not',
        [bm.textBindingNote({ type: 'text', text: 'Halló' }), bm.textBindingNote({ type: 'text', source: 'name' }), bm.textBindingNote({ type: 'value', role: 'power' })],
        [undefined, undefined, undefined]);
      const sized = um.updateNode({ name: 'x', applies_to: ['relay'], root: { type: 'row', children: [bound] } }, 'root.children.0',
        bm.stylePatch(bound, 'size', 'l'));
      eq('the field still offered on it (Size) keeps the role', sized.ok && sized.design.root.children[0], { ...bound, style: { size: 'l' } });
    }

    {
      // Per channel, and a fixed channel on a part.
      const each = (...children) => ({ type: 'each', of: 'channels', children });
      const pd = D({ type: 'column', children: [
        { type: 'row', children: [text('name'), { type: 'value', role: 'power', channel: 2 }] },
        each({ type: 'toggle', role: 'state' }, { type: 'row', children: [{ type: 'value', role: 'energy' }] }),
        { type: 'row', children: [{ type: 'bar', role: 'power', channel: 2 }, { type: 'value', role: 'power', channel: 3 }] }] });
      const pdJson = JSON.stringify(pd);
      eq('insideEach: a part in a per-channel block (at any depth) is; the block itself, and parts outside, are not',
        [bm.insideEach(pd, 'root.children.1.children.0'), bm.insideEach(pd, 'root.children.1.children.1.children.0'),
          bm.insideEach(pd, 'root.children.1'), bm.insideEach(pd, 'root.children.0.children.1'), bm.insideEach(pd, 'root')],
        [true, true, false, false, false]);
      eq('…a gap inside a block counts as inside it, even before a part is there', bm.insideEach(pd, 'root.children.1.children.5'), true);
      eq('hasEach', [bm.hasEach(pd), bm.hasEach(base), bm.hasEach(undefined)], [true, false, false]);

      const mv = bm.movePart(pd, 'root.children.0.children.1', 'root.children.1', 1);
      eq('moving a part with channel: 2 into a block clears its channel, in the same edit', mv.ok && mv.design.root.children[1].children,
        [{ type: 'toggle', role: 'state' }, { type: 'value', role: 'power' }, { type: 'row', children: [{ type: 'value', role: 'energy' }] }]);
      eq('…and says where it landed', mv.path, 'root.children.1.children.1');
      ok('…the result is valid', mv.ok && dv.validateDesign(mv.design).ok);
      const back = bm.movePart(mv.design, 'root.children.1.children.1', 'root.children.0', 2);
      eq('…moving it back out leaves it unset (the first channel)', back.ok && back.design.root.children[0].children,
        [text('name'), { type: 'value', role: 'power' }]);
      const mvRow = bm.movePart(pd, 'root.children.2', 'root.children.1', 2);
      eq('a Row holding parts with a channel moved into a block: every channel in it goes', mvRow.ok && mvRow.design.root.children[1].children[2],
        { type: 'row', children: [{ type: 'bar', role: 'power' }, { type: 'value', role: 'power' }] });
      ok('…valid', mvRow.ok && dv.validateDesign(mvRow.design).ok, mvRow.reason);
      const mvDeep = bm.movePart(pd, 'root.children.2', 'root.children.1.children.1', 0);
      eq('…also into a row that is itself inside a block', mvDeep.ok && mvDeep.design.root.children[1].children[1].children[0],
        { type: 'row', children: [{ type: 'bar', role: 'power' }, { type: 'value', role: 'power' }] });
      const ins = bm.insertPart(pd, 'root.children.1', 0, { type: 'row', children: [{ type: 'value', role: 'power', channel: 2 }] });
      eq('insertPart: a part carrying a channel dropped into a block loses it', ins.ok && ins.design.root.children[1].children[0],
        { type: 'row', children: [{ type: 'value', role: 'power' }] });
      const insOut = bm.insertPart(pd, 'root', 0, { type: 'value', role: 'power', channel: 2 });
      eq('…outside a block it keeps it', insOut.ok && insOut.design.root.children[0], { type: 'value', role: 'power', channel: 2 });
      const freshEach = D({ type: 'column', children: [text('name'), each({ type: 'spacer' })] });
      const fill = bm.insertPart(freshEach, 'root.children.1', 0, { type: 'toggle', role: 'state' });
      eq('the first part in a fresh Per channel block replaces its placeholder', fill.ok && fill.design.root.children[1].children, [{ type: 'toggle', role: 'state' }]);
      const fillMove = bm.movePart(D({ type: 'column', children: [{ type: 'value', role: 'power', channel: 2 }, each({ type: 'spacer' })] }), 'root.children.0', 'root.children.1', 0);
      eq('…a part with a channel moved into a fresh block replaces the placeholder and loses its channel', fillMove.ok && fillMove.design.root.children,
        [each({ type: 'value', role: 'power' })]);

      // A block into a block: refused in the designer's words (the validator's
      // own message names `each`), the design unchanged.
      const BLOCK_IN_BLOCK = 'A Per channel block cannot go inside another Per channel block.';
      const nested = bm.insertPart(pd, 'root.children.1', 0, each({ type: 'spacer' }));
      const vReason = dv.validateDesign(D({ type: 'column', children: [each(each({ type: 'spacer' }))] }));
      ok('(the validator still says each cannot be nested)', !vReason.ok && /nested/.test(vReason.errors[0].message));
      ok('a Per channel block dropped into another is refused, in the designer\'s words',
        !nested.ok && nested.reason === BLOCK_IN_BLOCK, nested.reason);
      const inRow = D({ type: 'column', children: [each(text('name')), { type: 'row', children: [each(text('area'))] }] });
      const nestedMove = bm.movePart(inRow, 'root.children.1', 'root.children.0', 0);
      ok('…and so is a Row that holds one, moved into a block', !nestedMove.ok && nestedMove.reason === BLOCK_IN_BLOCK, nestedMove.reason);
      const nestedDeep = bm.insertPart(pd, 'root.children.1.children.1', 0, { type: 'column', children: [each({ type: 'spacer' })] });
      ok('…and a Column holding one, dropped into a row inside a block', !nestedDeep.ok && nestedDeep.reason === BLOCK_IN_BLOCK, nestedDeep.reason);
      eq('no edit writes its input', JSON.stringify(pd), pdJson);

      // The Channel setting.
      eq('channelChoices(2) → [1, 2]; (4) → 1–4; none for no channel', [bm.channelChoices(2), bm.channelChoices(4), bm.channelChoices(0)],
        [[1, 2], [1, 2, 3, 4], []]);
      eq('…the node\'s own channel is kept when no device has it', bm.channelChoices(2, 3), [1, 2, 3]);
      eq('channelPatch: empty is First (unset); a channel number sets it; junk clears',
        [bm.channelPatch(''), bm.channelPatch('2'), bm.channelPatch(' 3 '), bm.channelPatch('0'), bm.channelPatch('1.5'), bm.channelPatch('x')],
        [{ channel: undefined }, { channel: 2 }, { channel: 3 }, { channel: undefined }, { channel: undefined }, { channel: undefined }]);
      const r2 = { device: ['online', 'battery'], channel: ['state', 'power'], maxChannels: 2 };
      eq('channelSetting: a channel-role part outside a block picks First or 1…n; inside one it reads "each"; a device role has none',
        [bm.channelSetting({ type: 'value', role: 'power' }, false, r2), bm.channelSetting({ type: 'value', role: 'power', channel: 2 }, false, r2),
          bm.channelSetting({ type: 'toggle', role: 'state' }, true, r2), bm.channelSetting({ type: 'value', role: 'battery' }, false, r2),
          bm.channelSetting({ type: 'text', source: 'name' }, false, r2), bm.channelSetting({ type: 'badge', text: 'Label' }, false, r2)],
        [{ kind: 'pick', choices: [1, 2] }, { kind: 'pick', choices: [1, 2], value: 2 }, { kind: 'each' }, undefined, undefined, undefined]);
      eq('…with one channel in the fleet and none set, nothing to pick', bm.channelSetting({ type: 'value', role: 'power' }, false, { ...r2, maxChannels: 1 }), undefined);
      eq('…but a channel YAML set is still shown', bm.channelSetting({ type: 'value', role: 'power', channel: 3 }, false, { ...r2, maxChannels: 1 }),
        { kind: 'pick', choices: [1, 3], value: 3 });
      const set2 = um.updateNode(pd, 'root.children.0.children.1', bm.channelPatch(''));
      eq('Channel First removes the key', set2.ok && set2.design.root.children[0].children[1], { type: 'value', role: 'power' });
      eq('rolePatch: a device role takes the channel away (only a channel role may carry one); a channel role keeps it',
        [bm.rolePatch({ type: 'value', role: 'power', channel: 2 }, 'battery'), bm.rolePatch({ type: 'value', role: 'power', channel: 2 }, 'energy'),
          bm.rolePatch({ type: 'value', role: 'power' }, 'battery')],
        [{ role: 'battery', channel: undefined }, { role: 'energy' }, { role: 'battery' }]);
      const toBattery = um.updateNode(pd, 'root.children.0.children.1', bm.rolePatch(pd.root.children[0].children[1], 'battery'));
      ok('…so a Reads change to Battery on a part set to channel 2 is accepted', toBattery.ok && !('channel' in toBattery.design.root.children[0].children[1]), toBattery.reason);
    }
  }

  console.log('\ndesigner look — colour, weight and the value icon');
  {
    const REASON = 'Use a theme colour or a hex colour such as #38d9c0.';
    eq('COLOUR_TOKENS: the six theme colours, in this order, with these names', uc.COLOUR_TOKENS.map(t => [t.value, t.label]),
      [['accent', 'Accent'], ['text', 'Text'], ['muted', 'Muted'], ['surface', 'Surface'], ['warn', 'Warning'], ['ok', 'OK']]);
    eq('…every one of them is a colour the validator takes', uc.COLOUR_TOKENS.every(t => dv.isDesignColor(t.value)), true);
    eq('parseColour: empty, or only spaces, is the theme default (undefined)', [uc.parseColour(''), uc.parseColour('   ')],
      [{ ok: true, value: undefined }, { ok: true, value: undefined }]);
    eq('…a token name is the token', uc.COLOUR_TOKENS.map(t => uc.parseColour(t.value)), uc.COLOUR_TOKENS.map(t => ({ ok: true, value: t.value })));
    eq('…a hex, with or without #, lower-cased and written with #',
      ['#38d9c0', '38D9C0', '#ABC', 'abc', '#38D9C0FF', '#38d9c0 ', ' 38d9c0\t'].map(uc.parseColour),
      ['#38d9c0', '#38d9c0', '#abc', '#abc', '#38d9c0ff', '#38d9c0', '#38d9c0'].map(value => ({ ok: true, value })));
    eq('…a half-typed, pasted or named colour is refused with the reason',
      ['#1', '#12345', 'rgb(1,2,3)', 'red', '#0000', '##38d9c0', '#38d9c0;', '#38d9c0 x', 'var(--sc-accent)', 'url(x)', '#ggg'].map(uc.parseColour),
      Array(11).fill({ ok: false, reason: REASON }));
    eq('…whatever it accepts passes the validator', ['#38d9c0', '38D9C0', 'abc', '#00000000', 'muted'].every(s => dv.isDesignColor(uc.parseColour(s).value)), true);
    eq('colourKind: unset, a token, a hex', [uc.colourKind(undefined), uc.colourKind('accent'), uc.colourKind('#38d9c0')], ['default', 'token', 'custom']);
    const types = ['text', 'value', 'icon', 'badge', 'bar', 'toggle', 'slider', 'row', 'column', 'grid', 'each', 'spacer'];
    eq('colourTargets: Colour on text, value, icon, badge, bar, toggle, slider; Background on row, column, grid, each and badge',
      Object.fromEntries(types.map(type => [type, uc.colourTargets({ type })])), {
        text: { color: true, background: false }, value: { color: true, background: false }, icon: { color: true, background: false },
        badge: { color: true, background: true }, bar: { color: true, background: false }, toggle: { color: true, background: false },
        slider: { color: true, background: false }, row: { color: false, background: true }, column: { color: false, background: true },
        grid: { color: false, background: true }, each: { color: false, background: true }, spacer: { color: false, background: false } });
    eq('…and nothing for no node', uc.colourTargets(undefined), { color: false, background: false });
    eq('TOKEN_PROPERTY names the variables the card draws a token with (render.ts colorValue)',
      uc.COLOUR_TOKENS.map(t => `var(${uc.TOKEN_PROPERTY[t.value]})`), uc.COLOUR_TOKENS.map(t => drn.colorValue(t.value)));
    eq('themeColours: each token\'s variable read and trimmed; one the card does not set is left out',
      uc.themeColours((p) => ({ '--sc-accent': ' #c98a63', '--sc-text-primary': 'rgb(240, 240, 240) ', '--sc-online-color': '' })[p] ?? ''),
      { accent: '#c98a63', text: 'rgb(240, 240, 240)' });
    eq('pickerHex: the native picker\'s #rrggbb for a custom colour (alpha dropped, #rgb spelled out), none for a token or unset',
      [uc.pickerHex('#38d9c0'), uc.pickerHex('#AbC'), uc.pickerHex('#38d9c080'), uc.pickerHex('accent'), uc.pickerHex(undefined)],
      ['#38d9c0', '#aabbcc', '#38d9c0', undefined, undefined]);
    // What a swatch may draw: a design opened as it is can hold any string, and a
    // swatch's colour becomes CSS — `url(…)` there would make the browser fetch it.
    eq('swatchColour: a hex colour or a theme token is drawn; anything else, as no colour',
      ['#abc', '#38D9C0', '#38d9c080', 'accent', 'ok'].map(uc.swatchColour)
        .concat(['url(x)', 'url(/probe)', 'red', 'var(--x)', '#12345', '#38d9c0;background:url(x)', 'rgb(1,2,3)', '', ' #abc', 42, null, undefined, {}].map(uc.swatchColour)),
      ['#abc', '#38D9C0', '#38d9c080', 'accent', 'ok', ...Array(13).fill(undefined)]);
    eq('colourRefusal: the reason for a colour the designer cannot draw; nothing for unset, a token or a hex',
      [uc.colourRefusal('url(/probe)'), uc.colourRefusal('red'), uc.colourRefusal(undefined), uc.colourRefusal('muted'), uc.colourRefusal('#38d9c0')],
      [REASON, REASON, undefined, undefined, undefined]);

    eq('weightChoices: Normal, Medium, Bold on a text, a value and a Label; none elsewhere',
      ['text', 'value', 'badge', 'icon', 'row', 'toggle', 'bar'].map(type => bm.weightChoices({ type }).map(c => c.value + ':' + c.label).join()),
      ['normal:Normal,medium:Medium,bold:Bold', 'normal:Normal,medium:Medium,bold:Bold', 'normal:Normal,medium:Medium,bold:Bold', '', '', '', '']);
    eq('iconOffered: only a value bound to a role',
      [bm.iconOffered({ type: 'value', role: 'power' }), bm.iconOffered({ type: 'value', entity: 'sensor.eldhus_afl' }),
        bm.iconOffered({ type: 'text', role: 'power' }), bm.iconOffered({ type: 'badge', role: 'power' }), bm.iconOffered(undefined)],
      [true, false, false, false, false]);
    eq('iconPatch: on sets icon, off clears it; never set where it is not offered',
      [bm.iconPatch({ type: 'value', role: 'power' }, true), bm.iconPatch({ type: 'value', role: 'power', icon: true }, false),
        bm.iconPatch({ type: 'value', entity: 'sensor.eldhus_afl' }, true)],
      [{ icon: true }, { icon: undefined }, { icon: undefined }]);

    const L3 = (root) => ({ name: 'Útlit', applies_to: ['relay', 'dimmer'], root });
    const slider = { type: 'slider', role: 'brightness', orientation: 'vertical', thickness: 'l', min: 5, style: { grow: 1, size: 's', weight: 'bold' } };
    const sd = L3({ type: 'column', children: [slider] });
    const coloured = um.updateNode(sd, 'root.children.0', bm.stylePatch(slider, 'color', uc.parseColour('38D9C0').value));
    eq('a colour patch keeps every other style key and the YAML-only fields (orientation, thickness)', coloured.ok && coloured.design.root.children[0],
      { ...slider, style: { grow: 1, size: 's', weight: 'bold', color: '#38d9c0' } });
    const onlyColour = { type: 'text', text: 'Afl', style: { color: 'accent' } };
    const cleared = um.updateNode(L3({ type: 'column', children: [onlyColour] }), 'root.children.0', bm.stylePatch(onlyColour, 'color', undefined));
    eq('clearing the last style key (Theme default) removes style', cleared.ok && cleared.design.root.children[0], { type: 'text', text: 'Afl' });
    const row = { type: 'row', children: [{ type: 'value', role: 'power' }] };
    const bg = um.updateNode(L3({ type: 'column', children: [row] }), 'root.children.0', bm.stylePatch(row, 'background', 'surface'));
    eq('Background on a Row is written to its style', bg.ok && bg.design.root.children[0].style, { background: 'surface' });
    const iconOn = um.updateNode(L3({ type: 'column', children: [row] }), 'root.children.0.children.0', bm.iconPatch(row.children[0], true));
    eq('Show icon on a role-bound value validates', iconOn.ok && iconOn.design.root.children[0].children[0], { type: 'value', role: 'power', icon: true });

    // A design with none of the look's keys (colour, background, weight, icon)
    // gains no key from an edit it did not ask for.
    const freeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
    const plainDesign = freeze(L3({ type: 'column', style: { gap: 8 }, children: [
      { type: 'row', style: { align: 'center' }, children: [{ type: 'text', source: 'name', style: { grow: 1 } }, { type: 'toggle', role: 'state' }] },
      { type: 'row', children: [{ type: 'value', role: 'power', unit: 'W' }, { type: 'bar', role: 'power', style: { grow: 1 } }, { type: 'badge', text: 'Afl' }] }] }));
    const json2 = JSON.stringify(plainDesign);
    const at = (d, path) => um.nodeAt(d, path);
    const step = (d, path, patch) => { const r = um.updateNode(d, path, patch); return r.ok ? r.design : (() => { throw new Error(r.reason); })(); };
    let e = plainDesign;
    e = step(e, 'root.children.1.children.0', bm.stylePatch(at(e, 'root.children.1.children.0'), 'color', 'accent'));
    e = step(e, 'root.children.1.children.0', bm.stylePatch(at(e, 'root.children.1.children.0'), 'color', undefined));
    e = step(e, 'root.children.1', bm.stylePatch(at(e, 'root.children.1'), 'background', '#123456'));
    e = step(e, 'root.children.1', bm.stylePatch(at(e, 'root.children.1'), 'background', undefined));
    e = step(e, 'root.children.0.children.0', bm.stylePatch(at(e, 'root.children.0.children.0'), 'weight', 'bold'));
    e = step(e, 'root.children.0.children.0', bm.stylePatch(at(e, 'root.children.0.children.0'), 'weight', undefined));
    e = step(e, 'root.children.1.children.0', bm.iconPatch(at(e, 'root.children.1.children.0'), true));
    e = step(e, 'root.children.1.children.0', bm.iconPatch(at(e, 'root.children.1.children.0'), false));
    eq('a design with none of the look\'s keys, given a colour, a background, a weight and an icon and each taken away again, is the design it was',
      JSON.stringify(e), json2);
    const sized = step(plainDesign, 'root.children.1.children.2', bm.stylePatch(at(plainDesign, 'root.children.1.children.2'), 'size', 'l'));
    const diff = (a, b, p = '') => a && typeof a === 'object'
      ? [...new Set([...Object.keys(a), ...Object.keys(b ?? {})])].flatMap(k => diff(a[k], b?.[k], `${p}.${k}`))
      : (JSON.stringify(a) === JSON.stringify(b) ? [] : [p]);
    eq('…and an unrelated edit (a Label\'s Size) adds only the key it set', diff(sized, plainDesign), ['.root.children.1.children.2.style.size']);
  }

  console.log('\ndesigner look — the tile\'s own settings, a toggle\'s shape, a slider\'s thickness');
  {
    const freeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
    const diff = (a, b, p = '') => a && typeof a === 'object'
      ? [...new Set([...Object.keys(a), ...Object.keys(b ?? {})])].flatMap(k => diff(a[k], b?.[k], `${p}.${k}`))
      : (JSON.stringify(a) === JSON.stringify(b) ? [] : [p]);
    const base = freeze({ name: 'Flís', applies_to: ['relay'], root: { type: 'column', children: [
      { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] }] } });

    const set1 = um.updateTile(base, { background: 'surface', radius: 12 });
    eq('updateTile: sets the tile block on a design that had none', set1.ok && set1.design.tile, { background: 'surface', radius: 12 });
    ok('…without writing the design it was given', !('tile' in base));
    ok('…and keeps the root\'s identity (only the tile block is new)', set1.ok && set1.design.root === base.root);
    const set2 = set1.ok && um.updateTile(set1.design, { span: 2, radius: undefined });
    eq('…merges a patch over what is there; a key set to undefined is removed', set2.ok && set2.design.tile, { background: 'surface', span: 2 });
    const set3 = set2.ok && um.updateTile(set2.design, { background: undefined, span: undefined });
    eq('…and the tile block goes when its last key does', set3.ok && 'tile' in set3.design, false);
    eq('…a design with no tile given an empty patch stays without one', um.updateTile(base, {}).design, base);
    const bad = um.updateTile(set1.design, { radius: 99 });
    eq('…a value the validator refuses is refused with its reason, and no design', [bad.ok, typeof bad.reason, 'design' in bad], [false, 'string', false]);
    eq('…span 5, and a fraction, are refused too', [um.updateTile(base, { span: 5 }).ok, um.updateTile(base, { span: 1.5 }).ok, um.updateTile(base, { background: 'red' }).ok],
      [false, false, false]);
    eq('…and the design it was given is unchanged', set1.design.tile, { background: 'surface', radius: 12 });
    eq('…an unknown key is the validator\'s refusal', um.updateTile(base, { shadow: 3 }).ok, false);

    eq('tileNumberPatch: a number in range is written', ['radius', 'padding', 'min_height', 'span'].map(k => bm.tileNumberPatch(k, '2')),
      [{ radius: 2 }, { padding: 2 }, { min_height: 2 }, { span: 2 }]);
    eq('…empty, spaces or unreadable clears it', [bm.tileNumberPatch('radius', ''), bm.tileNumberPatch('padding', '  '), bm.tileNumberPatch('span', 'x')],
      [{ radius: undefined }, { padding: undefined }, { span: undefined }]);
    eq('…out of range clamps: radius and padding 0–32, minimum height 0–400, width 1–4',
      [bm.tileNumberPatch('radius', '40'), bm.tileNumberPatch('radius', '-3'), bm.tileNumberPatch('padding', '33'), bm.tileNumberPatch('min_height', '401'),
        bm.tileNumberPatch('min_height', '-1'), bm.tileNumberPatch('span', '9'), bm.tileNumberPatch('span', '0')],
      [{ radius: 32 }, { radius: 0 }, { padding: 32 }, { min_height: 400 }, { min_height: 0 }, { span: 4 }, { span: 1 }]);
    eq('…a fraction rounds (the Columns rule), edges included', [bm.tileNumberPatch('radius', '7.6'), bm.tileNumberPatch('span', '2.4'),
      bm.tileNumberPatch('span', '3.5'), bm.tileNumberPatch('min_height', '399.7'), bm.tileNumberPatch('padding', '0.4')],
      [{ radius: 8 }, { span: 2 }, { span: 4 }, { min_height: 400 }, { padding: 0 }]);
    ok('…whatever it writes, the validator takes', ['radius', 'padding', 'min_height', 'span'].every(k => ['-9', '0', '1.5', '17', '999', ''].every(raw =>
      um.updateTile(base, bm.tileNumberPatch(k, raw)).ok)));

    eq('spanNote: says so when the room has fewer columns than the width asks for',
      [bm.spanNote(4, 3), bm.spanNote(3, 2), bm.spanNote(2, 1)],
      ['This room has 3 columns, so the tile is 3 wide here.', 'This room has 2 columns, so the tile is 2 wide here.',
        'This room has 1 column, so the tile is 1 wide here.']);
    eq('…and nothing when it fits, or no width is set', [bm.spanNote(3, 3), bm.spanNote(2, 4), bm.spanNote(undefined, 3), bm.spanNote(1, 1)],
      [undefined, undefined, undefined, undefined]);
    eq('spanColumns: the room\'s own columns, else the card\'s, else 3 (the card\'s default); No room is "No Area"',
      [bm.spanColumns({ columns: 4, area_styles: { Stofa: { columns: 2 } } }, 'Stofa'), bm.spanColumns({ columns: 4 }, 'Eldhús'), bm.spanColumns({}, 'Eldhús'),
        bm.spanColumns({ columns: 4, area_styles: { 'No Area': { columns: 1 } } }, ''), bm.spanColumns(undefined, undefined)],
      [2, 4, 3, 1, 3]);

    eq('spanBenchNote: a width of 2 or more says how wide the tile is on the dashboard (after the room\'s clamp)',
      [bm.spanBenchNote(2, 3), bm.spanBenchNote(4, 3), bm.spanBenchNote(3, 4), bm.spanBenchNote(4, 2)],
      ['On the dashboard this tile is 2 columns wide. See Preview.', 'On the dashboard this tile is 3 columns wide. See Preview.',
        'On the dashboard this tile is 3 columns wide. See Preview.', 'On the dashboard this tile is 2 columns wide. See Preview.']);
    eq('…and nothing with no width, a width of 1, or a room of one column', [bm.spanBenchNote(undefined, 3), bm.spanBenchNote(1, 3), bm.spanBenchNote(3, 1)],
      [undefined, undefined, undefined]);
    const pcfg = (tile) => bm.previewConfig({ type: 'custom:ha-device-dashboard', columns: 4, device_styles: { pm1: { color: '#123456', design: 'x' } } },
      ['pm1', 'pm3', 'una'], { ...base, ...(tile ? { tile } : {}) });
    const p0 = pcfg(undefined), p1 = pcfg({ span: 1 }), p2 = pcfg({ span: 2, radius: 8 }), p4 = pcfg({ span: 4 });
    eq('previewConfig columns: 1 with no width and with width 1, 2 with width 2 and with 4 (the card shows 3–4 as 2 at that width)',
      [p0.columns, p1.columns, p2.columns, p4.columns], [1, 1, 2, 2]);
    eq('…below 2 the draft is the card rung\'s only design, as before', [p0.design, Object.keys(p0.designs), p1.design, Object.keys(p1.designs)],
      ['__draft', ['__draft'], '__draft', ['__draft']]);
    eq('…at 2 the first device draws the draft and the others draw it without its span (the wide tile among normal ones)',
      [p2.design, p2.device_styles.pm1, p2.designs.__draft.tile, p2.designs.__draft_one.tile, 'tile' in p4.designs.__draft_one],
      ['__draft_one', { color: '#123456', design: '__draft' }, { span: 2, radius: 8 }, { radius: 8 }, false]);
    eq('…and the draft itself is not written', [JSON.stringify(p2.designs.__draft.root) === JSON.stringify(base.root), p2.designs.__draft_one.root === base.root], [true, true]);
    const CAPTION = 'Eldhús relay shows the width. The others are one column wide for comparison.';
    const withSpan = (span) => ({ ...base, ...(span === undefined ? {} : { tile: { span } }) });
    eq('previewSpanNote: the preview\'s caption with a width of 2 or more, naming the device drawn wide; nothing below',
      [undefined, 1, 2, 4].map(s => bm.previewSpanNote(withSpan(s), 'Eldhús relay')).concat(bm.previewSpanNote(undefined, 'Eldhús relay')),
      [undefined, undefined, CAPTION, CAPTION, undefined]);
    eq('…with no name it still says one tile does', [bm.previewSpanNote(withSpan(2)), bm.previewSpanNote(withSpan(2), ' ')],
      ['One tile shows the width. The others are one column wide for comparison.', 'One tile shows the width. The others are one column wide for comparison.']);
    eq('…shown exactly when previewConfig draws two columns (previewWide, one rule for both)',
      [undefined, 1, 2, 3, 4].map(s => [bm.previewWide(withSpan(s)), bm.previewSpanNote(withSpan(s)) !== undefined,
        bm.previewConfig({}, ['pm1', 'pm3'], withSpan(s)).columns === 2]),
      [[false, false, false], [false, false, false], [true, true, true], [true, true, true], [true, true, true]]);
    const shapes = (n) => bm.shapeChoices(n).map(c => [c.value, c.label]);
    const ALL_SHAPES = [['switch', 'Switch'], ['button', 'Round button'], ['pill', 'Pill']];
    eq('shapeChoices: Switch, Round button, Pill for an on/off toggle (shaped or not) and with no node',
      [shapes({ type: 'toggle', role: 'state' }), shapes({ type: 'toggle', role: 'state', shape: 'pill' }), shapes({ type: 'toggle', entity: 'switch.eldhus' }), shapes(undefined)],
      [ALL_SHAPES, ALL_SHAPES, ALL_SHAPES, ALL_SHAPES]);
    eq('…an input (press) toggle has no Pill — a press button would always read "Off" — unless it already is one, so the choice shows what is set',
      [shapes({ type: 'toggle', role: 'input' }), shapes({ type: 'toggle', role: 'input', shape: 'button' }), shapes({ type: 'toggle', role: 'input', shape: 'pill' })],
      [ALL_SHAPES.slice(0, 2), ALL_SHAPES.slice(0, 2), ALL_SHAPES]);
    eq('shapePatch: Switch is the default and clears the key; the others set it',
      ['switch', 'button', 'pill', ''].map(bm.shapePatch), [{ shape: undefined }, { shape: 'button' }, { shape: 'pill' }, { shape: undefined }]);
    eq('thicknessChoices: Thin, Medium, Thick (Default, which clears, is the select\'s own first option)',
      bm.thicknessChoices.map(c => [c.value, c.label]), [['s', 'Thin'], ['m', 'Medium'], ['l', 'Thick']]);
    const tog = um.updateNode(base, 'root.children.0.children.1', bm.shapePatch('pill'));
    eq('a Pill toggle validates', tog.ok && tog.design.root.children[0].children[1], { type: 'toggle', role: 'state', shape: 'pill' });
    const back = tog.ok && um.updateNode(tog.design, 'root.children.0.children.1', bm.shapePatch('switch'));
    eq('…and Switch takes the key away again: the design it was', back.ok && JSON.stringify(back.design), JSON.stringify(base));
    const sl = freeze({ name: 'Dimmir', applies_to: ['dimmer'], root: { type: 'column', children: [{ type: 'slider', role: 'brightness', orientation: 'vertical', min: 5 }] } });
    const thick = um.updateNode(sl, 'root.children.0', { thickness: 'l' });
    eq('a Thick slider validates and keeps the YAML-only orientation and its min', thick.ok && thick.design.root.children[0],
      { type: 'slider', role: 'brightness', orientation: 'vertical', min: 5, thickness: 'l' });
    const thin = thick.ok && um.updateNode(thick.design, 'root.children.0', { thickness: undefined });
    eq('…Default takes it away again', thin.ok && JSON.stringify(thin.design), JSON.stringify(sl));

    eq('colourTargets: the tile\'s own column has no Background in the designer (the tile\'s Background is the one); nested containers keep theirs',
      [uc.colourTargets({ type: 'column' }, 'root'), uc.colourTargets({ type: 'row' }, 'root'), uc.colourTargets({ type: 'column' }, 'root.children.0'),
        uc.colourTargets({ type: 'column' })],
      [{ color: false, background: false }, { color: false, background: false }, { color: false, background: true }, { color: false, background: true }]);
    eq('…but a tile\'s own column that already has a background (from YAML) has Background, so it can be changed or cleared; other style keys do not count',
      [uc.colourTargets({ type: 'column', style: { background: 'surface', gap: 4 } }, 'root'), uc.colourTargets({ type: 'column', style: { gap: 4 } }, 'root'),
        uc.colourTargets({ type: 'row', style: { background: '#123456' } }, 'root'), uc.colourTargets({ type: 'column', style: {} }, 'root')],
      [{ color: false, background: true }, { color: false, background: false }, { color: false, background: true }, { color: false, background: false }]);

    // A YAML design with a tile block and a root background keeps every key an
    // edit did not name.
    const yaml = freeze({ name: 'Úr YAML', applies_to: ['relay'], tile: { background: '#123456', accent: 'ok', radius: 8, padding: 6, min_height: 90, span: 2 },
      states: [{ when: { role: 'state', is: 'on' }, style: { background: 'accent' } }],
      root: { type: 'column', style: { background: 'surface', gap: 4 }, children: [
        { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state', shape: 'button' }] }] } });
    const r1 = um.updateTile(yaml, bm.tileNumberPatch('radius', '12'));
    eq('a YAML design\'s tile: one Corner radius edit changes only tile.radius', r1.ok && diff(r1.design, yaml), ['.tile.radius']);
    const r2 = um.updateTile(yaml, { accent: undefined });
    eq('…Accent back to the theme removes only tile.accent', r2.ok && diff(r2.design, yaml), ['.tile.accent']);
    const r3 = um.updateNode(yaml, 'root.children.0.children.0', bm.stylePatch(yaml.root.children[0].children[0], 'weight', 'bold'));
    eq('…a part\'s edit leaves the tile, the states and the root\'s background alone', r3.ok && diff(r3.design, yaml), ['.root.children.0.children.0.style.weight']);
    const r4 = um.updateNode(yaml, 'root', bm.stylePatch(yaml.root, 'gap', 8));
    eq('…and a Gap edit on the tile\'s own column keeps its YAML background', r4.ok && r4.design.root.style, { background: 'surface', gap: 8 });
  }

  console.log('\nphone-tabs — the designer below 700 px: which panel shows');
  {
    eq('four tabs, in this order, with these names', pt.DZ_TABS.map(t => [t.id, t.label]),
      [['parts', 'Parts'], ['outline', 'Outline'], ['settings', 'Settings'], ['preview', 'Preview']]);
    eq('the default tab is Parts', pt.DEFAULT_TAB, 'parts');
    eq('narrow below 700 px of the designer\'s own width; 700 is wide; 0 (not laid out yet) is not narrow',
      [412, 699, 699.5, 700, 1280, 0].map(w => pt.isNarrow(w)), [true, true, true, false, false, false]);
    eq('…or below 500 px of its height (a phone on its side); no height, or 0, is not short',
      [[915, 412], [1280, 499], [1280, 500], [1280, 800], [915, 0], [0, 300]].map(([w, h]) => pt.isNarrow(w, h)), [true, true, false, false, false, false]);
    {
      const s0 = pt.sizeAfter(undefined, 1280, 800);
      const s1 = pt.sizeAfter(s0, 1280, 420);
      const s2 = pt.sizeAfter(s1, 1280, 900);
      const s3 = pt.sizeAfter(s2, 915, 412);
      eq('sizeAfter: the tallest height at this width; a new width starts over',
        [s0, s1, s2, s3], [{ width: 1280, tallest: 800 }, { width: 1280, tallest: 800 }, { width: 1280, tallest: 900 }, { width: 915, tallest: 412 }]);
      ok('…an unchanged size is the same object', pt.sizeAfter(s0, 1280, 700) === s0);
      eq('narrowAfter: a keyboard shrinking the page at the same width never makes it narrow, typing or not',
        [pt.narrowAfter(s1, false, true), pt.narrowAfter(s1, false, false)], [false, false]);
      eq('…a real short start (915 × 412) is narrow; below 700 px wide is narrow even while typing',
        [pt.narrowAfter(s3, false, false), pt.narrowAfter({ width: 412, tallest: 915 }, false, true)], [true, true]);
      eq('…height alone never switches wide to narrow while typing, and an already narrow layout stays narrow',
        [pt.narrowAfter(s3, false, true), pt.narrowAfter(s3, true, true), pt.narrowAfter({ width: 1280, tallest: 800 }, true, false)], [false, true, false]);
      eq('isTypingTarget: text-like inputs, number, search, select and textarea; not a checkbox, button, range or colour picker',
        [['INPUT', null], ['input', 'number'], ['input', 'search'], ['SELECT'], ['textarea'], ['input', 'checkbox'], ['input', 'range'], ['input', 'color'], ['button'], ['input', 'radio']]
          .map(([t, y]) => pt.isTypingTarget(t, y)), [true, true, true, true, true, false, false, false, false, false]);
    }
    eq('Remove part in Settings shows the Outline, where its parent is', [pt.tabAfter('settings', { kind: 'removed' })], ['outline']);
    eq('moreFade: the phone bar\'s second line fades the edge that hides more',
      [pt.moreFade(0, 300, 300), pt.moreFade(0, 300, 500), pt.moreFade(100, 300, 500), pt.moreFade(200, 300, 500), pt.moreFade(199.5, 300, 500)],
      ['', 'fade-end', 'fade-start fade-end', 'fade-start', 'fade-start']);
    const after = (tab, ev) => pt.tabAfter(tab, ev);
    eq('choosing a tab shows it', pt.DZ_TABS.map(t => after('parts', { kind: 'choose', tab: t.id })), ['parts', 'outline', 'settings', 'preview']);
    eq('…an unknown tab changes nothing', after('outline', { kind: 'choose', tab: 'nope' }), 'outline');
    eq('adding a part from Parts keeps the user on Parts (and on any other tab)',
      [after('parts', { kind: 'add' }), after('outline', { kind: 'add' })], ['parts', 'outline']);
    eq('a tap that selects a part on the tile switches to Settings, from any tab',
      pt.DZ_TABS.map(t => after(t.id, { kind: 'tile-tap', hit: true })), ['settings', 'settings', 'settings', 'settings']);
    eq('…a tap on nothing (it clears the selection) leaves the tab', after('parts', { kind: 'tile-tap', hit: false }), 'parts');
    eq('a breadcrumb (it selects a part of the tile) switches to Settings', after('outline', { kind: 'crumb' }), 'settings');
    eq('selecting in the outline stays on Outline (its move buttons are there)', after('outline', { kind: 'outline' }), 'outline');
    eq('opening another design starts on Parts', after('settings', { kind: 'open' }), 'parts');
    eq('crossing 700 px either way keeps the chosen tab',
      [after('settings', { kind: 'width', narrow: false }), after('preview', { kind: 'width', narrow: true })], ['settings', 'preview']);
    eq('arrow keys move between tabs and wrap; Home and End go to the ends',
      [pt.tabByKey('parts', 'ArrowRight'), pt.tabByKey('preview', 'ArrowRight'), pt.tabByKey('parts', 'ArrowLeft'),
        pt.tabByKey('settings', 'ArrowLeft'), pt.tabByKey('settings', 'Home'), pt.tabByKey('outline', 'End')],
      ['outline', 'parts', 'preview', 'outline', 'parts', 'preview']);
    eq('…Alt, Ctrl or Meta with an arrow is not the tab strip\'s (Alt+Arrow moves the selected part)',
      [pt.tabByKey('parts', 'ArrowRight', { alt: true }), pt.tabByKey('parts', 'ArrowLeft', { ctrl: true }),
        pt.tabByKey('parts', 'End', { meta: true }), pt.tabByKey('parts', 'ArrowDown'), pt.tabByKey('parts', 'Enter')],
      [undefined, undefined, undefined, undefined, undefined]);
    eq('a panel has a Blanks tab after Settings; arrows walk it, a tile design never reaches it', [pt.tabsFor(true).map(t => t.id), pt.tabsFor(false) === pt.DZ_TABS,
      pt.tabByKey('settings', 'ArrowRight', {}, pt.tabsFor(true)), pt.tabByKey('preview', 'ArrowLeft', {}, pt.tabsFor(true)), pt.tabByKey('settings', 'ArrowRight'),
      pt.tabAfter('parts', { kind: 'choose', tab: 'blanks' })],
    [['parts', 'outline', 'settings', 'blanks', 'preview'], true, 'blanks', 'blanks', 'preview', 'blanks']);
    eq('wide: every panel shows, whatever the tab', pt.DZ_TABS.map(t => pt.panelShown(t.id, 'outline', false)), [true, true, true, true]);
    eq('narrow: only the chosen tab\'s panel', pt.DZ_TABS.map(t => pt.panelShown(t.id, 'outline', true)), [false, true, false, false]);
    eq('fieldScrollDelta: a field already between the sticky tile and the keyboard stays put',
      pt.fieldScrollDelta({ top: 400, bottom: 430 }, 300, 585), 0);
    eq('…one under the keyboard is brought up to the middle of what is visible',
      pt.fieldScrollDelta({ top: 700, bottom: 730 }, 300, 585), 715 - 442.5);
    eq('…one under the sticky tile is brought down to it', pt.fieldScrollDelta({ top: 250, bottom: 280 }, 300, 585), 265 - 442.5);
    eq('…a field taller than the gap lines its top up under the tile', pt.fieldScrollDelta({ top: 600, bottom: 900 }, 300, 585), 300);
    eq('…no gap at all: nothing to do', pt.fieldScrollDelta({ top: 700, bottom: 730 }, 500, 480), 0);
    const press = (o) => pt.partPress({ pointerType: 'touch', narrow: true, elapsed: 0, moved: 0, held: false, ...o });
    eq('partPress: a finger on a part in the phone layout waits; held still for 350 ms it is held',
      [press({}), press({ elapsed: 349 }), press({ elapsed: 350 }), press({ elapsed: 350, moved: 8 })], ['wait', 'wait', 'held', 'held']);
    eq('…moving more than 8 px before that is a scroll, however long it took',
      [press({ moved: 9 }), press({ moved: 9, elapsed: 600 }), press({ moved: 30, elapsed: 100 })], ['scroll', 'scroll', 'scroll']);
    eq('…once held, a move of 4 px starts the drag', [press({ held: true, moved: 3 }), press({ held: true, moved: 4, elapsed: 900 })], ['held', 'drag']);
    eq('…a mouse or a pen, and a finger in the wide layout, drag after 4 px with no hold, as before',
      [press({ pointerType: 'mouse', moved: 4 }), press({ pointerType: 'pen', moved: 4 }), press({ narrow: false, moved: 4 }),
        press({ pointerType: 'mouse', moved: 3, elapsed: 900 }), press({ pointerType: 'mouse', moved: 40 })], ['drag', 'drag', 'drag', 'wait', 'drag']);
    eq('pressNeedsHold: only a finger in the phone layout',
      [pt.pressNeedsHold('touch', true), pt.pressNeedsHold('touch', false), pt.pressNeedsHold('pen', true), pt.pressNeedsHold('mouse', true)], [true, false, false, false]);
    eq('pressBlocksScroll: a finger in the phone layout scrolls until the hold, never after',
      ['wait', 'held', 'drag'].map(state => pt.pressBlocksScroll({ pointerType: 'touch', narrow: true, state })), [false, true, true]);
    eq('…every other press blocks it from the start, as before',
      [pt.pressBlocksScroll({ pointerType: 'pen', narrow: true, state: 'wait' }), pt.pressBlocksScroll({ pointerType: 'touch', narrow: false, state: 'wait' })], [true, true]);
    eq('pressRelease: lifted while waiting it is a tap (the part is added), while held nothing, after a drag a drop',
      ['wait', 'held', 'drag', 'scroll'].map(pt.pressRelease), ['add', 'nothing', 'drop', 'nothing']);
    {
      // pressAfterMove: one pointer move, as the workbench feeds them in.
      const walk = (moves, o = {}) => {
        let s = { far: 0, held: false, state: 'wait' };
        for (const [elapsed, distance] of moves) {
          const n = pt.pressAfterMove({ pointerType: 'touch', narrow: true, held: s.held, far: s.far, elapsed, distance, ...o });
          s = n;
        }
        return s;
      };
      eq('pressAfterMove: a finger that wanders more than 8 px and comes back is still a scroll, and its release adds nothing',
        [walk([[40, 3], [80, 12], [120, 5], [160, 0]]).state, pt.pressRelease(walk([[40, 3], [80, 12], [120, 5], [160, 0]]).state),
          walk([[40, 3], [80, 12], [120, 5]]).far], ['scroll', 'nothing', 12]);
      eq('…a wobble within 8 px is still a tap', [walk([[40, 3], [80, 8], [120, 2]]).state, pt.pressRelease(walk([[40, 3], [80, 8]]).state)], ['wait', 'add']);
      eq('…a hold whose timer has not fired yet is a hold: the first move after 350 ms drags, it does not scroll',
        [walk([[100, 2], [500, 20]]), walk([[500, 40]])], [{ state: 'drag', far: 20, held: true }, { state: 'drag', far: 40, held: true }]);
      eq('…while a swipe before 350 ms scrolls, and stays a scroll once 350 ms are past',
        [walk([[100, 20]]).state, walk([[100, 20], [600, 21]]).state, walk([[100, 20], [600, 21]]).held], ['scroll', 'scroll', false]);
      eq('…a held press that has not moved 4 px is held, then drags',
        [walk([[500, 3]]).state, walk([[500, 3], [520, 4]]).state], ['held', 'drag']);
      eq('paletteClickAdds: a pointer click adds unless its press suppressed it; a keyboard click (detail 0) always adds',
        [pt.paletteClickAdds(false, 1), pt.paletteClickAdds(true, 1), pt.paletteClickAdds(true, 2), pt.paletteClickAdds(true, 0), pt.paletteClickAdds(false, 0)],
        [true, false, false, true, true]);
      eq('…a mouse never holds and drags after 4 px', [walk([[500, 3]], { pointerType: 'mouse' }), walk([[500, 3], [510, 4]], { pointerType: 'mouse' }).state],
        [{ state: 'wait', far: 3, held: false }, 'drag']);
    }
    eq('Live controls may stay on only while the preview shows',
      [pt.liveAllowed('preview', true), pt.liveAllowed('parts', true), pt.liveAllowed('parts', false)], [true, false, true]);

    // The phone's panel sheet: the handle over the tab strip hides the panels.
    eq('the handle\'s drag threshold and tap slop', [pt.SHEET_DRAG, pt.SHEET_TAP_SLOP], [24, 8]);
    eq('sheetAfter: a tap toggles', [pt.sheetAfter(false, { kind: 'sheet-tap' }), pt.sheetAfter(true, { kind: 'sheet-tap' })], [true, false]);
    eq('…a drag of 24 px or more down collapses, up opens; less does nothing',
      [pt.sheetAfter(false, { kind: 'sheet-drag', dy: 24 }), pt.sheetAfter(false, { kind: 'sheet-drag', dy: 23 }), pt.sheetAfter(true, { kind: 'sheet-drag', dy: 30 }),
        pt.sheetAfter(true, { kind: 'sheet-drag', dy: -24 }), pt.sheetAfter(true, { kind: 'sheet-drag', dy: -10 }), pt.sheetAfter(false, { kind: 'sheet-drag', dy: -30 })],
      [true, false, true, false, true, false]);
    eq('…a tab pressed opens it; another design opens it; a tile tap, an add or the outline leave it',
      [pt.sheetAfter(true, { kind: 'choose', tab: 'outline' }), pt.sheetAfter(true, { kind: 'open' }), pt.sheetAfter(true, { kind: 'tile-tap', hit: true }),
        pt.sheetAfter(true, { kind: 'crumb' }), pt.sheetAfter(true, { kind: 'add' }), pt.sheetAfter(true, { kind: 'outline' }), pt.sheetAfter(true, { kind: 'removed' })],
      [false, false, true, true, true, true, true]);
    eq('…leaving the narrow layout clears it; crossing into it keeps it open',
      [pt.sheetAfter(true, { kind: 'width', narrow: false }), pt.sheetAfter(true, { kind: 'width', narrow: true }), pt.sheetAfter(false, { kind: 'width', narrow: true })],
      [false, true, false]);
    eq('the tab is not changed by the handle', [pt.tabAfter('outline', { kind: 'sheet-tap' }), pt.tabAfter('parts', { kind: 'sheet-drag', dy: 40 })], ['outline', 'parts']);
    eq('handleGesture: under the slop a tap, from it a drag with its distance',
      [pt.handleGesture(0, 0), pt.handleGesture(7, 5), pt.handleGesture(8, 3), pt.handleGesture(30, -30)],
      [{ kind: 'sheet-tap' }, { kind: 'sheet-tap' }, { kind: 'sheet-drag', dy: 3 }, { kind: 'sheet-drag', dy: -30 }]);
    eq('collapsed and narrow, no panel shows; wide, collapsed means nothing',
      [pt.DZ_TABS.map(t => pt.panelShown(t.id, 'outline', true, true)), pt.DZ_TABS.map(t => pt.panelShown(t.id, 'outline', false, true))],
      [[false, false, false, false], [true, true, true, true]]);
    eq('…so the preview counts as hidden, and Live controls goes off',
      [pt.liveAllowed('preview', true, true), pt.liveAllowed('preview', true, false), pt.liveAllowed('preview', false, true)], [false, true, true]);
  }

  console.log('\ndesigner wording — a design error under the tile');
  {
    eq('designErrorLine: a validator message the designer rewords is shown in its words',
      um.designErrorLine([{ path: 'root.children.0', message: 'each cannot be nested inside another each' }]),
      'The design has an error, so the card draws its error tile: A Per channel block cannot go inside another Per channel block.');
    eq('…one it does not reword is not printed (it names the format): the part it is in is named',
      um.designErrorLine([{ path: 'root.children.0.style.gap', message: 'gap must be a number from 0 to 32' }], 'Row'),
      'The design has an error, so the card draws its error tile. The first is in Row: remove it, or fix it in YAML.');
    eq('…no part to name, and an empty list: fix it in YAML, never "undo"',
      [um.designErrorLine([{ path: 'tile.radius', message: 'radius must be a number from 0 to 32' }]), um.designErrorLine([])],
      ['The design has an error, so the card draws its error tile. Fix it in YAML.', 'The design has an error, so the card draws its error tile. Fix it in YAML.']);
    eq('…two or more: how many, and the first in the designer\'s words',
      [um.designErrorLine([{ path: 'root.children.0', message: 'each cannot be nested inside another each' }, { path: 'root.children.1.role', message: 'x' }]),
        um.designErrorLine([{ path: 'root.children.1.role', message: 'x' }, { path: 'root.children.2.role', message: 'y' }], 'Power value')],
      ['The design has 2 errors, so the card draws its error tile. The first: A Per channel block cannot go inside another Per channel block.',
        'The design has 2 errors, so the card draws its error tile. The first is in Power value: remove it, or fix it in YAML.']);
    ok('…and no line ever says to undo', ![um.designErrorLine([]), um.designErrorLine([{ path: 'root', message: 'odd' }])].some(t => /undo/i.test(t)));
    // designErrorText names the part on a device design too.
    const twoBad = { name: 'Brotin', applies_to: ['relay'], root: { type: 'column', children: [
      { type: 'value', role: 'nope_role_a' }, { type: 'text', source: 'name' }, { type: 'value', role: 'nope_role_b' }] } };
    const tbErr = dv.validateDesign(twoBad).errors;
    eq('…a device design with two unknown roles: the count and the first part by name',
      [tbErr.length, bm.designErrorText(twoBad, tbErr)],
      [2, `The design has 2 errors, so the card draws its error tile. The first is in ${bm.nodeLabel(twoBad.root.children[0])}: remove it, or fix it in YAML.`]);
  }

  console.log('\ndesigner edits — an invalid design can be repaired, never made worse');
  {
    const twoBad = { name: 'Brotin', applies_to: ['relay'], root: { type: 'column', children: [
      { type: 'value', role: 'nope_role_a' }, { type: 'text', source: 'name' }, { type: 'value', role: 'nope_role_b' }] } };
    const n = (d) => { const v = dv.validateDesign(d); return 'errors' in v ? v.errors.length : 0; };
    const r0 = um.removeNode(twoBad, 'root.children.0');
    eq('removing one of two bad parts is accepted, one error left', [r0.ok, r0.ok && n(r0.design)], [true, 1]);
    const r2 = um.removeNode(twoBad, 'root.children.2');
    eq('…either of them', [r2.ok, r2.ok && n(r2.design)], [true, 1]);
    const r00 = r0.ok ? um.removeNode(r0.design, 'root.children.1') : { ok: false };
    eq('…then the other: the design is valid', [r00.ok, r00.ok && n(r00.design)], [true, 0]);
    const fixed = um.updateNode(twoBad, 'root.children.0', { role: 'power' });
    eq('a setting that fixes one error is accepted', [fixed.ok, fixed.ok && n(fixed.design)], [true, 1]);
    const worse = um.insertNode(twoBad, 'root', 0, { type: 'value', role: 'nope_role_c' });
    eq('an edit that adds an error is refused, naming the new one',
      [worse.ok, !worse.ok && /nope_role_c/.test(worse.reason)], [false, true]);
    // The model takes a step that makes nothing worse, so an edit made of
    // several (Remove's placeholder, then the removal) can finish; the shell
    // uses the same rule, so a rename or a Tile setting is taken too.
    const same = um.removeNode(twoBad, 'root.children.1');
    eq('the model: an edit that fixes nothing but adds nothing is taken', [same.ok, same.ok && n(same.design)], [true, 2]);
    const errs = (d) => dv.validateDesign(d).errors ?? [];
    eq('invalidEditRefusal: fewer errors, the same errors, a new name or a Tile setting is no refusal',
      [um.invalidEditRefusal(errs(twoBad), errs(r0.design)), um.invalidEditRefusal(errs(twoBad), errs(same.design)),
        um.invalidEditRefusal(errs(twoBad), errs({ ...twoBad, name: 'Nýtt nafn' })),
        um.invalidEditRefusal(errs(twoBad), errs({ ...twoBad, tile: { radius: 8 } })), um.invalidEditRefusal.length],
      [undefined, undefined, undefined, undefined, 2]);
    ok('…a new error is refused by its own message',
      /nope_role_c/.test(um.invalidEditRefusal(errs(twoBad), errs({ ...twoBad, root: { ...twoBad.root, children: [...twoBad.root.children, { type: 'value', role: 'nope_role_c' }] } })) ?? ''));
    const onlyBad = { name: 'Eitt', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'value', role: 'nope_role_a' }] } };
    const lone = bm.deletePart(onlyBad, 'root.children.0');
    eq('the root\'s only part, invalid, can be removed (its placeholder step is taken)', [lone.ok, lone.ok && n(lone.design)], [true, 0]);
    ok('the input design is never written', JSON.stringify(twoBad).includes('nope_role_a') && twoBad.root.children.length === 3);
    // A valid design still refuses every edit that breaks it, with the validator's first message.
    const good = { name: 'Gott', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }] } };
    const broke = um.insertNode(good, 'root', 0, { type: 'value', role: 'nope_role_c' });
    eq('a valid design: an edit that breaks it is refused as before', broke.ok, false);
    // The canvas edits follow the same rule.
    const cvBad = { name: 'Strigi', applies_to: ['relay'], root: { type: 'canvas', children: [
      { type: 'value', role: 'nope_role_a', at: { x: 1, y: 1, w: 4, h: 1 } }, { type: 'value', role: 'nope_role_b', at: { x: 5, y: 1, w: 4, h: 1 } }] } };
    const cvDel = cm.canvasDelete(cvBad, 'root.children.0');
    eq('a canvas with two bad parts: deleting one is accepted', [cvDel.ok, cvDel.ok && n(cvDel.design)], [true, 1]);
  }

  console.log('\ndesigner look — informational text is readable on its panel (WCAG AA, 4.5:1)');
  {
    // Read from the stylesheet source: the tokens' fallback colours, and every
    // rule that sets a text colour.
    const src = readFileSync(join('src', 'designer-ui', 'styles.ts'), 'utf8');
    const token = (name) => {
      const m = new RegExp(`--${name}:\\s*var\\(--hdd-dz-${name},\\s*(#[0-9a-fA-F]{6})\\)`).exec(src);
      return m ? m[1] : null;
    };
    const lum = (hex) => {
      const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const surfaces = ['bg', 's1', 's2'];
    const texts = ['text', 't2', 'teal', 'amber', 'red'];
    const all = [...surfaces, ...texts, 't3'].map(n => [n, token(n)]);
    ok('(every token\'s fallback colour is read from styles.ts)', all.every(([, v]) => v), JSON.stringify(all));
    const low = [];
    for (const t of texts) for (const s of surfaces) { const r = ratio(token(t), token(s)); if (r < 4.5) low.push(`${t} on ${s}: ${r.toFixed(2)}`); }
    eq('every text colour the designer uses for words is at least 4.5:1 on every panel surface (bg, s1, s2)', low, []);
    ok('(--t3 is not: below 4.5:1, so it is for decoration only)', ratio(token('t3'), token('s1')) < 4.5);
    // Rules (naively split at braces) whose declarations set color to a token.
    const rules = [...src.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim().split('\n').at(-1).trim(), m[2]]);
    const colourOf = (body) => [...body.matchAll(/(?:^|[;\s])color:\s*var\(--([a-z0-9]+)\)/g)].map(m => m[1]);
    const t3 = rules.filter(([, body]) => colourOf(body).includes('t3')).map(([sel]) => sel);
    eq('--t3 colours only the breadcrumb\'s › separator', t3, ['.crumb-sep']);
    const used = [...new Set(rules.flatMap(([, body]) => colourOf(body)))].filter(t => t !== 't3').sort();
    eq('…and every other text colour a rule sets is one of the checked tokens', used.filter(t => !texts.includes(t)), []);
  }

  // ── layout view: marks, slots and the spaced-out draft ────────────────────
  console.log('\nbench-model — layout view');
  {
    const R = (x, y, width, height) => ({ x, y, width, height });
    const tile = R(0, 0, 300, 200);
    const d = {
      root: { type: 'column', children: [
        { type: 'row', children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] },
        { type: 'grid', columns: 2, children: [{ type: 'value', role: 'power' }, { type: 'value', role: 'energy' }, { type: 'value', role: 'humidity' }] },
        { type: 'each', of: 'channels', children: [{ type: 'value', role: 'power' }] },
        { type: 'row', children: [{ type: 'spacer' }] },
      ] },
    };
    const rects = [
      { path: 'root', rect: R(0, 0, 300, 150) },
      { path: 'root.children.0', rect: R(0, 0, 300, 30) },
      { path: 'root.children.1', rect: R(0, 40, 300, 60) },
      { path: 'root.children.1.children.0', rect: R(0, 40, 150, 20) },
      { path: 'root.children.1.children.1', rect: R(150, 40, 150, 20) },
      { path: 'root.children.1.children.2', rect: R(0, 70, 150, 20) },
      { path: 'root.children.2', rect: R(0, 100, 100, 40) },
      { path: 'root.children.2', rect: R(100, 100, 100, 40) },
      { path: 'root.children.2', rect: R(200, 100, 100, 40) },
      { path: 'root.children.3', rect: R(10, 145, 0, 0) },
    ];
    const { marks, slots } = bm.layoutMarks(d, rects, tile);
    eq('marks: labels by container, depth by nesting, the root first',
      marks.map(m => [m.path, m.label, m.depth]), [
        ['root', 'Column', 0], ['root.children.0', 'Row', 1], ['root.children.1', 'Grid · 2', 1],
        ['root.children.2', 'Per channel', 1], ['root.children.2', 'Per channel', 1], ['root.children.2', 'Per channel', 1],
        ['root.children.3', 'Row', 1]]);
    eq('slots: one per container rect, with parent and the gap at the end',
      slots.map(sl => [sl.parent, sl.index]), [
        ['root', 4], ['root.children.0', 2], ['root.children.1', 3],
        ['root.children.2', 1], ['root.children.2', 1], ['root.children.2', 1], ['root.children.3', 0]]);
    eq('the root\'s slot spans the tile at the bottom, "Add a new line"', [slots[0].rect, slots[0].label, slots[0].each],
      [R(0, 176, 300, 24), 'Add a new line', false]);
    eq('a row\'s slot is at its right end, over its height', [slots[1].rect, slots[1].label], [R(276, 0, 24, 30), 'Add at the end of Row']);
    eq('a grid with a free cell: the next cell, on the last line', [slots[2].rect, slots[2].label],
      [R(150, 70, 150, 20), 'Add at the end of Grid · 2']);
    eq('three repeats: three slots, one meaning, each channel', slots.slice(3, 6).map(sl => [sl.parent, sl.index, sl.each, sl.label]), [
      ['root.children.2', 1, true, 'Add at the end of Per channel, each channel'],
      ['root.children.2', 1, true, 'Add at the end of Per channel, each channel'],
      ['root.children.2', 1, true, 'Add at the end of Per channel, each channel']]);
    eq('…each along its own repeat\'s bottom', slots.slice(3, 6).map(sl => sl.rect.x), [0, 100, 200]);
    eq('a container holding only the placeholder: its grown 24 px box, index 0', slots[6].rect, R(-2, 133, 24, 24));
    const full = { root: { type: 'column', children: [{ type: 'grid', columns: 2, children: [
      { type: 'value', role: 'power' }, { type: 'value', role: 'energy' }] }] } };
    const g = bm.layoutMarks(full, [{ path: 'root.children.0', rect: R(0, 0, 200, 40) }], tile).slots[0];
    eq('a grid whose last line is full: the start of a new line', [g.index, g.rect], [2, R(0, 16, 200, 24)]);
    const col = bm.layoutMarks(d, [{ path: 'root.children.0', rect: R(0, 0, 100, 60) }], tile).slots[0];
    eq('(a Row\'s slot never reaches past its own rect)', col.rect.x + col.rect.width, 100);
    {
      // The card lays the slot out: rects under each stand-in's path.
      const withIn = [...rects.filter(r => r.path !== 'root.children.3'), { path: 'root.children.3', rect: R(10, 145, 14, 14) },
        { path: 'root.children.4', rect: R(0, 130, 40, 10) },
        { path: 'root.children.0.children.2', rect: R(250, 4, 40, 22) },
        { path: 'root.children.2.children.1', rect: R(5, 125, 30, 12) },
        { path: 'root.children.2.children.1', rect: R(105, 125, 30, 12) },
        { path: 'root.children.2.children.1', rect: R(205, 125, 30, 12) },
        { path: 'root.children.3.children.1', rect: R(12, 146, 10, 10) }];
      const r2 = bm.layoutMarks(d, withIn, tile);
      eq('a slot is its stand-in\'s rect: the root\'s widened to the tile, a row\'s as drawn, a short one grown to 24 px',
        [r2.slots[0].rect, r2.slots[1].rect], [R(0, 123, 300, 24), R(250, 3, 40, 24)]);
      eq('three repeats: each takes the stand-in rect inside its own repeat', r2.slots.slice(3, 6).map(sl => sl.rect.x), [5, 105, 205]);
      eq('…and the empty container: stand-in rect grown, index still 0', [r2.slots[6].rect, r2.slots[6].index], [R(5, 139, 24, 24), 0]);
      eq('a stand-in\'s own rect gives neither mark nor slot', r2.marks.length + r2.slots.length, 14);
      // The same rects with the stand-ins taken out: the slots go back to the
      // geometry ones (`slots`, from `rects`), but for the empty Row, whose own
      // rect was drawn 14 px here instead of 0.
      const bare = bm.layoutMarks(d, withIn.filter(r => !bm.isSlotStandIn(d, r.path)), tile);
      eq('without the stand-in rects the slots are the geometry ones again', bare.slots.slice(0, 6), slots.slice(0, 6));
      eq('…and the empty Row\'s is its own rect grown, as with no stand-in', [bare.slots[6].index, bare.slots[6].rect], [0, R(5, 140, 24, 24)]);
    }
    eq('a leaf rect gives neither mark nor slot', bm.layoutMarks(d, [{ path: 'root.children.0.children.0', rect: R(0, 0, 10, 10) }], tile),
      { marks: [], slots: [] });

    // layoutDraft
    const before = JSON.parse(JSON.stringify(d));
    const ld = bm.layoutDraft(d);
    ok('…which passes the validator', dv.validateDesign(ld).ok);
    eq('layoutDraft leaves its input as it was', d, before);
    const stand = bm.SLOT_STAND_IN;
    const shape = (n) => [n.type, (n.children ?? []).map(shape)];
    const strip = (n) => ({ ...n, ...(n.children ? { children: n.children.filter(c => c !== undefined && !(c.type === 'badge' && c.text === '+')).map(strip) } : {}) });
    eq('…keeps the tree\'s shape, plus a stand-in at the end of every container', shape(ld.root), [
      'column', [['row', [['text', []], ['toggle', []], ['badge', []]]],
        ['grid', [['value', []], ['value', []], ['value', []], ['badge', []]]],
        ['each', [['value', []], ['badge', []]]],
        ['row', [['spacer', []], ['badge', []]]], ['badge', []]]]);
    eq('the stand-in is a "+" badge, with no channel', [stand, ld.root.children[2].children[1]], [{ type: 'badge', text: '+' }, { type: 'badge', text: '+' }]);
    eq('real nodes keep their indices: the real paths hold the same parts', ld.root.children[1].children.slice(0, 3), d.root.children[1].children);
    eq('(taking the stand-ins off gives the design, spaced out)', strip(bm.layoutDraft(d).root).children[2].children, d.root.children[2].children);
    ok('(a stand-in alone validates in a row, a grid, an each and the root)',
      dv.validateDesign({ root: { type: 'column', children: [{ type: 'each', of: 'channels', children: [{ type: 'value', role: 'power' }, stand] },
        { type: 'grid', columns: 2, children: [stand] }, { type: 'row', children: [{ type: 'spacer' }, stand] }, stand] } }).ok);
    const flat = (n) => ({ root: { type: 'column', children: Array.from({ length: n }, () => ({ type: 'spacer', style: { grow: 1 } })) } });
    let most = 1; while (dv.validateDesign(flat(most + 1)).ok) most++;
    const cap = flat(most);
    ok('(the cap design itself validates)', dv.validateDesign(cap).ok);
    const capDraft = bm.layoutDraft(cap);
    eq('over the node cap with stand-ins: the padded copy without them', [capDraft.root.children.length, capDraft.root.style], [most, { padding: 6, gap: 6 }]);
    ok('…and that validates', dv.validateDesign(capDraft).ok);
    ok('draftHasStandIns: yes for the draft, no at the cap, no for the design itself',
      bm.draftHasStandIns(d, ld) && !bm.draftHasStandIns(cap, capDraft) && !bm.draftHasStandIns(d, d));
    ok('a design that is already invalid comes back as it is', (() => { const bad = { root: { type: 'nope' } }; return bm.layoutDraft(bad) === bad; })());
    ok('isSlotStandIn: the gap at the end of a container only', bm.isSlotStandIn(d, 'root.children.4') && bm.isSlotStandIn(d, 'root.children.0.children.2')
      && !bm.isSlotStandIn(d, 'root.children.0') && !bm.isSlotStandIn(d, 'root.children.5') && !bm.isSlotStandIn(d, 'root.children.0.children.0.children.0')
      && !bm.isSlotStandIn(d, 'root') && !bm.isSlotStandIn(undefined, 'root.children.4'));
    eq('every container has at least the padding and gap; leaves are untouched',
      [ld.root.style, ld.root.children[2].style, ld.root.children[0].children[0]],
      [{ padding: 6, gap: 6 }, { padding: 6, gap: 6 }, { type: 'text', source: 'name' }]);
    const big = bm.layoutDraft({ root: { type: 'column', style: { padding: 12, gap: 2, color: 'accent' }, children: [{ type: 'spacer' }] } });
    eq('a larger padding stays, a smaller gap is raised, other style is kept', big.root.style, { padding: 12, gap: 6, color: 'accent' });
    eq('the constants: 6 px, and 4 px on the phone layout', [bm.LAYOUT_PAD, bm.LAYOUT_GAP, bm.LAYOUT_PAD_NARROW, bm.LAYOUT_GAP_NARROW], [6, 6, 4, 4]);
    const nd = bm.layoutDraft(d, bm.LAYOUT_PAD_NARROW, bm.LAYOUT_GAP_NARROW);
    eq('given 4 and 4, every container is spaced by 4, with the same stand-ins', [nd.root.style, nd.root.children[1].style, shape(nd.root)],
      [{ padding: 4, gap: 4 }, { padding: 4, gap: 4 }, shape(ld.root)]);
    eq('…and a larger spacing of its own still stays', bm.layoutDraft({ root: { type: 'column', style: { padding: 5, gap: 2 }, children: [{ type: 'spacer' }] } }, 4, 4).root.style,
      { padding: 5, gap: 4 });

    // slotStillThere / slotAfterAdd / slotRefusal
    ok('slotStillThere: a container and a gap in it', bm.slotStillThere(d, { parent: 'root.children.0', index: 2 })
      && !bm.slotStillThere(d, { parent: 'root.children.0', index: 3 }));
    const gone = bm.deletePart(d, 'root.children.0');
    ok('…not after its container is removed, nor when the path is now a leaf',
      gone.ok && !bm.slotStillThere(gone.design, { parent: 'root.children.3', index: 1 })
        && !bm.slotStillThere(d, { parent: 'root.children.0.children.0', index: 0 }));
    ok('…not for a path that is not there', !bm.slotStillThere(d, { parent: 'root.children.9', index: 0 }));
    const emptyRow = { root: { type: 'column', children: [{ type: 'row', children: [{ type: 'spacer' }] }] } };
    const added = bm.insertPart(emptyRow, 'root.children.0', 0, { type: 'value', role: 'power' });
    eq('into an empty container the part replaces the placeholder', added.ok && added.design.root.children[0].children, [{ type: 'value', role: 'power' }]);
    eq('slotAfterAdd: the next index is 1', bm.slotAfterAdd(added.design, { parent: 'root.children.0', index: 0 }, added.path),
      { parent: 'root.children.0', index: 1 });
    const more = bm.insertPart(added.design, 'root.children.0', 1, { type: 'value', role: 'energy' });
    eq('…and then 2', bm.slotAfterAdd(more.design, { parent: 'root.children.0', index: 1 }, more.path), { parent: 'root.children.0', index: 2 });

    const block = { type: 'each', of: 'channels', children: [{ type: 'spacer' }] };
    const inEach = { parent: 'root.children.2', index: 1 };
    const refusal = 'A Per channel block cannot go inside another Per channel block.';
    eq('slotRefusal: a Per channel block into a Per channel block', bm.slotRefusal(d, inEach, block), refusal);
    eq('…a Row holding one', bm.slotRefusal(d, inEach, { type: 'row', children: [block] }), refusal);
    eq('…a plain value fits', bm.slotRefusal(d, inEach, { type: 'value', role: 'power' }), undefined);
    eq('…a Per channel block into a Row fits', bm.slotRefusal(d, { parent: 'root.children.0', index: 0 }, block), undefined);

    // readLayoutView / writeLayoutView: the switch remembered in this browser
    const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
    const st = mem();
    ok('nothing remembered: on', bm.readLayoutView(st) === true);
    bm.writeLayoutView(st, false);
    ok('turned off: remembered off, under its key', bm.readLayoutView(st) === false && st.m.get(bm.LAYOUT_VIEW_KEY) === '0');
    bm.writeLayoutView(st, true);
    ok('turned on again: remembered on', bm.readLayoutView(st) === true && st.m.get(bm.LAYOUT_VIEW_KEY) === '1');
    const broken = { getItem: () => { throw new Error('no storage'); }, setItem: () => { throw new Error('no storage'); } };
    ok('a storage that cannot be read: on, and no error', bm.readLayoutView(broken) === true);
    ok('…nor written: no error', (() => { bm.writeLayoutView(broken, false); return true; })());
    ok('no storage at all: on', bm.readLayoutView(undefined) === true);

    // readSensorName / writeSensorName: "Add with name", on unless remembered off
    const sn = mem();
    ok('Add with name, nothing remembered: on', bm.readSensorName(sn) === true);
    bm.writeSensorName(sn, true);
    ok('…ticked: remembered on, under its own key', bm.readSensorName(sn) === true && sn.m.get(bm.SENSOR_NAME_KEY) === '1' && bm.SENSOR_NAME_KEY !== bm.LAYOUT_VIEW_KEY);
    bm.writeSensorName(sn, false);
    ok('…unticked: remembered off', bm.readSensorName(sn) === false && sn.m.get(bm.SENSOR_NAME_KEY) === '0');
    ok('…a storage that cannot be read: on, and no error', bm.readSensorName(broken) === true);
    ok('…nor written: no error', (() => { bm.writeSensorName(broken, true); return true; })());
    ok('…no storage at all: on', bm.readSensorName(undefined) === true);
  }

  console.log('\ncanvas-model — a design whose root is a canvas: cells, free places, place and move');
  {
    const cv = (children, extra = {}) => ({ name: 'Striga', applies_to: ['relay'], root: { type: 'canvas', children }, ...extra });
    const at = (x, y, w, h) => ({ x, y, w, h });
    const nameAt = (x, y, w, h) => ({ type: 'text', source: 'name', at: at(x, y, w, h) });
    const swAt = (x, y, w, h) => ({ type: 'toggle', role: 'state', at: at(x, y, w, h) });
    const valid = (d) => !('errors' in dv.validateDesign(d));

    // isCanvas
    ok('isCanvas: a canvas root is', cm.isCanvas(cv([])) === true);
    ok('…a Row / Column design is not, nor nothing',
      cm.isCanvas({ name: 'x', root: { type: 'column', children: [{ type: 'spacer' }] } }) === false && cm.isCanvas(undefined) === false);

    // cellAt: 12 columns, square cells, clamped to the canvas's columns and rows
    const grid = { x: 100, y: 50, width: 240, height: 80 };   // 20 px cells, 4 rows drawn
    eq('cellAt: the top left corner is column 1, row 1', cm.cellAt(grid, { x: 100, y: 50 }), { x: 1, y: 1 });
    eq('…the last pixel of the first row is column 12', cm.cellAt(grid, { x: 339.9, y: 69.9 }), { x: 12, y: 1 });
    eq('…one cell in and down', cm.cellAt(grid, { x: 121, y: 71 }), { x: 2, y: 2 });
    eq('…left of and above the canvas clamps to 1, 1', cm.cellAt(grid, { x: 20, y: 0 }), { x: 1, y: 1 });
    eq('…right of it clamps to column 12', cm.cellAt(grid, { x: 900, y: 60 }), { x: 12, y: 1 });
    eq('…below the drawn rows is a new row (the canvas grows)', cm.cellAt(grid, { x: 101, y: 135 }), { x: 1, y: 5 });
    eq('…far below clamps to row 48', cm.cellAt(grid, { x: 101, y: 5000 }), { x: 1, y: 48 });
    eq('…a canvas drawn 0 wide is column 1, row 1', cm.cellAt({ x: 0, y: 0, width: 0, height: 0 }, { x: 5, y: 5 }), { x: 1, y: 1 });
    eq('boxOf: a part\'s box from its at and the canvas rect', cm.boxOf(at(3, 2, 4, 2), grid), { x: 140, y: 70, width: 80, height: 40 });

    // DEFAULT_SIZE: text one cell high
    eq('DEFAULT_SIZE: text 8×1, value 4×1, label 4×1, switch 3×2, slider and bar 12×2, icon 2×2, containers 6×4',
      ['text', 'value', 'badge', 'toggle', 'slider', 'bar', 'icon', 'row', 'column', 'grid', 'each'].map(t => [t, cm.DEFAULT_SIZE[t].w, cm.DEFAULT_SIZE[t].h]),
      [['text', 8, 1], ['value', 4, 1], ['badge', 4, 1], ['toggle', 3, 2], ['slider', 12, 2], ['bar', 12, 2], ['icon', 2, 2],
        ['row', 6, 4], ['column', 6, 4], ['grid', 6, 4], ['each', 6, 4]]);

    // firstFree: reading order, within 48 rows
    eq('firstFree: an empty canvas starts at 1, 1', cm.firstFree(cv([]), 8, 1), at(1, 1, 8, 1));
    const two = cv([nameAt(1, 1, 8, 1), swAt(10, 1, 3, 2)]);
    eq('…beside the name, where 1 cell is free on row 1', cm.firstFree(two, 1, 1), at(9, 1, 1, 1));
    eq('…a value 4 wide goes on row 2, under the name', cm.firstFree(two, 4, 1), at(1, 2, 4, 1));
    eq('…a slider 12 wide goes under the switch', cm.firstFree(two, 12, 2), at(1, 3, 12, 2));
    const full = cv([nameAt(1, 1, 12, 48)]);
    ok('…a full canvas has none', cm.firstFree(full, 1, 1) === undefined);
    ok('…nor is there one wider than the canvas', cm.firstFree(cv([]), 13, 1) === undefined);
    eq('…except the part named, which may move into its own cells', cm.firstFree(full, 4, 1, 'root.children.0'), at(1, 1, 4, 1));

    // fits
    eq('fits: a free place', cm.fits(two, at(1, 2, 4, 1)), { ok: true });
    eq('…another part there', cm.fits(two, at(8, 1, 3, 1)), { ok: false, reason: 'Another part is there.' });
    eq('…past the right edge', cm.fits(two, at(10, 3, 4, 1)), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('…past the left edge (column 0)', cm.fits(two, at(0, 3, 2, 1)), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('…past row 48', cm.fits(two, at(1, 48, 2, 2)), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('…not whole numbers', cm.fits(two, at(1.5, 3, 2, 1)), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('…its own cells do not count for the part named', cm.fits(two, at(2, 1, 8, 1), 'root.children.0'), { ok: true });
    eq('…but another part\'s still do', cm.fits(two, at(3, 1, 8, 1), 'root.children.0'), { ok: false, reason: 'Another part is there.' });

    // placePart
    const before2 = JSON.stringify(two);
    const pv = { type: 'value', role: 'power' };
    const p1 = cm.placePart(two, pv, at(1, 2, 4, 1));
    ok('placePart: placed, valid, path the new child', p1.ok && valid(p1.design) && p1.path === 'root.children.2', JSON.stringify(p1));
    eq('…with its at, and the part given is not shared', p1.ok && p1.design.root.children[2], { type: 'value', role: 'power', at: at(1, 2, 4, 1) });
    ok('…the node passed in is untouched, and so is the design', !('at' in pv) && JSON.stringify(two) === before2);
    eq('…a palette part\'s grow is dropped: a box sizes it on a canvas',
      (() => { const r = cm.placePart(cv([]), { type: 'slider', role: 'brightness', style: { grow: 1 } }, at(1, 1, 12, 2)); return r.ok && r.design.root.children[0]; })(),
      { type: 'slider', role: 'brightness', at: at(1, 1, 12, 2) });
    eq('…a style with more than grow keeps the rest',
      (() => { const r = cm.placePart(cv([]), { type: 'bar', role: 'power', style: { grow: 1, color: 'accent' } }, at(1, 1, 12, 2)); return r.ok && r.design.root.children[0].style; })(),
      { color: 'accent' });
    eq('…onto another part: refused, with the reason', cm.placePart(two, pv, at(9, 1, 4, 1)), { ok: false, reason: 'Another part is there.' });
    eq('…past the edge: refused', cm.placePart(two, pv, at(11, 3, 4, 1)), { ok: false, reason: 'That is past the edge of the tile.' });
    ok('…a design that is not a canvas: refused', cm.placePart({ name: 'x', root: { type: 'column', children: [{ type: 'spacer' }] } }, pv, at(1, 1, 4, 1)).ok === false);
    const rowPart = { type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'spacer' }] };
    const p2 = cm.placePart(two, rowPart, at(1, 3, 6, 4));
    ok('…a Row with its placeholder is one box', p2.ok && valid(p2.design) && p2.design.root.children[2].type === 'row', JSON.stringify(p2));

    // movePartTo
    const m0 = cm.movePartTo(two, 'root.children.0', at(1, 1, 8, 1));
    ok('movePartTo: to its own place is the same design (no edit)', m0.ok && bm.sameDesign(m0.design, two), JSON.stringify(m0));
    const m1 = cm.movePartTo(two, 'root.children.1', at(10, 3, 3, 2));
    ok('…a move: the part keeps its path and gets the new at', m1.ok && m1.path === 'root.children.1' && JSON.stringify(m1.design.root.children[1].at) === JSON.stringify(at(10, 3, 3, 2)) && valid(m1.design), JSON.stringify(m1));
    ok('…the design moved from is untouched', JSON.stringify(two) === before2);
    eq('…onto another part: refused, design unchanged', cm.movePartTo(two, 'root.children.1', at(7, 1, 3, 2)), { ok: false, reason: 'Another part is there.' });
    eq('…past the right edge: refused', cm.movePartTo(two, 'root.children.1', at(11, 1, 3, 2)), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('…a path the design lacks', cm.movePartTo(two, 'root.children.5', at(1, 5, 1, 1)), { ok: false, reason: 'That part is no longer in the design.' });
    eq('…the tile itself', cm.movePartTo(two, 'root', at(1, 5, 1, 1)), { ok: false, reason: 'The tile itself cannot be moved.' });
    // out of a container on the canvas
    const withRow = cv([nameAt(1, 1, 8, 1), { type: 'row', at: at(1, 2, 6, 2), children: [{ type: 'value', role: 'power' }, { type: 'value', role: 'energy' }] }]);
    const m2 = cm.movePartTo(withRow, 'root.children.1.children.1', at(7, 2, 4, 1));
    ok('…a part inside a Row on the canvas moves out onto it: the Row keeps the other',
      m2.ok && valid(m2.design) && m2.path === 'root.children.2' && m2.design.root.children[1].children.length === 1
      && JSON.stringify(m2.design.root.children[2]) === JSON.stringify({ type: 'value', role: 'energy', at: at(7, 2, 4, 1) }), JSON.stringify(m2));
    const lone = cv([{ type: 'row', at: at(1, 1, 6, 2), children: [{ type: 'value', role: 'power' }] }]);
    const m3 = cm.movePartTo(lone, 'root.children.0.children.0', at(1, 1, 4, 1));
    ok('…its last part: the emptied Row goes in the same edit, and its cells are free',
      m3.ok && valid(m3.design) && m3.design.root.children.length === 1 && m3.path === 'root.children.0'
      && m3.design.root.children[0].type === 'value', JSON.stringify(m3));

    // readingOrder and the outline
    const mixed = cv([swAt(10, 1, 3, 2), { type: 'value', role: 'power', at: at(1, 3, 5, 1) }, nameAt(1, 1, 9, 1)]);
    eq('readingOrder: by row, then column; paths keep the design\'s index', cm.readingOrder(mixed),
      ['root.children.2', 'root.children.0', 'root.children.1']);
    eq('canvasOutline: Tile, then the parts in reading order, a container\'s inside as before',
      cm.canvasOutline(cv([{ type: 'row', at: at(1, 2, 6, 2), children: [{ type: 'value', role: 'power' }] }, nameAt(1, 1, 8, 1)])).map(r => [r.path, r.depth, r.label, r.container]),
      [['root', 0, 'Tile', true], ['root.children.1', 1, 'Name', false], ['root.children.0', 1, 'Row', true], ['root.children.0.children.0', 2, 'Power value', false]]);
    eq('movedToText', cm.movedToText('Name', at(3, 1, 8, 1)), 'Name moved to column 3, row 1');
    eq('nodeLabel: a canvas is Canvas', bm.nodeLabel({ type: 'canvas', children: [] }), 'Canvas');

    // one cell at a time, and the outline's buttons
    eq('nudge: right one cell', (() => { const r = cm.nudge(two, 'root.children.0', 'right'); return r.ok && r.design.root.children[0].at; })(), at(2, 1, 8, 1));
    eq('…left at column 1: past the edge', cm.nudge(two, 'root.children.0', 'left'), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('…right into the switch: another part', cm.nudge(cv([nameAt(1, 1, 9, 1), swAt(10, 1, 3, 2)]), 'root.children.0', 'right'), { ok: false, reason: 'Another part is there.' });
    eq('…down one row', (() => { const r = cm.nudge(two, 'root.children.1', 'down'); return r.ok && r.design.root.children[1].at; })(), at(10, 2, 3, 2));
    const btns = cm.canvasMoveButtons(two, 'root.children.0');
    eq('canvasMoveButtons: up, down, left, right by one cell, each with its name; refused ones say why',
      btns.map(b => [b.dir, b.glyph, b.name, b.disabled, b.reason ?? null]),
      [['up', '↑', 'Move Name up one cell', true, 'That is past the edge of the tile.'],
        ['down', '↓', 'Move Name down one cell', false, null],
        ['left', '←', 'Move Name left one cell', true, 'That is past the edge of the tile.'],
        ['right', '→', 'Move Name right one cell', false, null]]);
    const inner = cm.canvasMoveButtons(withRow, 'root.children.1.children.0');
    eq('…inside a Row on the canvas: the four moves as anywhere, Out lands on the canvas',
      inner.map(b => [b.dir, b.disabled]), [['up', true], ['down', false], ['out', false], ['in', true]]);
    ok('…and Out is named for the Row', inner.find(b => b.dir === 'out')?.name === 'Move Power value out of Row', JSON.stringify(inner));
    const out = cm.canvasPartMove(withRow, 'root.children.1.children.0', 'out');
    ok('canvasPartMove out of a Row on the canvas: at the first free place of its size',
      out.ok && valid(out.design) && JSON.stringify(out.design.root.children[2].at) === JSON.stringify(at(9, 1, 4, 1)) && out.path === 'root.children.2', JSON.stringify(out));
    eq('…the canvas full: refused with the reason', cm.canvasPartMove(cv([{ type: 'row', at: at(1, 1, 12, 48), children: [{ type: 'value', role: 'power' }, { type: 'value', role: 'energy' }] }]), 'root.children.0.children.0', 'out'),
      { ok: false, reason: 'No free place that size. Make room or resize a part.' });
    const upInRow = cm.canvasPartMove(withRow, 'root.children.1.children.1', 'up');
    ok('…up inside the Row is the Row\'s own order, as before', upInRow.ok && upInRow.design.root.children[1].children[0].role === 'energy', JSON.stringify(upInRow));

    // into a container on the canvas, and removing
    const intoRow = cm.canvasMove(withRow, 'root.children.0', 'root.children.1', 2);
    ok('canvasMove: a canvas part dragged into a Row on it loses its at, and lands at the gap',
      intoRow.ok && valid(intoRow.design) && intoRow.design.root.children.length === 1
      && JSON.stringify(intoRow.design.root.children[0].children[2]) === JSON.stringify({ type: 'text', source: 'name' }) && intoRow.path === 'root.children.0.children.2',
      JSON.stringify(intoRow));
    const fresh = cv([nameAt(1, 1, 8, 1), { type: 'row', at: at(1, 2, 6, 4), children: [{ type: 'spacer' }] }]);
    const intoFresh = cm.canvasMove(fresh, 'root.children.0', 'root.children.1', 0);
    ok('…into a fresh Row: it replaces the placeholder', intoFresh.ok && JSON.stringify(intoFresh.design.root.children[0].children) === JSON.stringify([{ type: 'text', source: 'name' }]), JSON.stringify(intoFresh));
    eq('…into itself: refused', cm.canvasMove(withRow, 'root.children.1', 'root.children.1', 0), { ok: false, reason: 'A part cannot be moved into itself.' });
    const eachIn = cm.canvasMove(cv([{ type: 'each', of: 'channels', at: at(1, 1, 6, 4), children: [{ type: 'spacer' }] }, { type: 'value', role: 'power', channel: 2, at: at(7, 1, 4, 1) }]), 'root.children.1', 'root.children.0', 0);
    ok('…into a Per channel block: its channel goes too', eachIn.ok && JSON.stringify(eachIn.design.root.children[0].children) === JSON.stringify([{ type: 'value', role: 'power' }]), JSON.stringify(eachIn));
    const across = cm.canvasMove(cv([{ type: 'row', at: at(1, 1, 6, 2), children: [{ type: 'value', role: 'power' }] }, { type: 'row', at: at(7, 1, 6, 2), children: [{ type: 'spacer' }] }]),
      'root.children.0.children.0', 'root.children.1', 0);
    ok('…a part from one Row to another on the canvas: the emptied Row goes', across.ok && valid(across.design) && across.design.root.children.length === 1
      && across.design.root.children[0].children[0].role === 'power', JSON.stringify(across));
    const del = cm.canvasDelete(two, 'root.children.0');
    ok('canvasDelete: a canvas part goes, the canvas may be left with one; the selection goes to the tile',
      del.ok && valid(del.design) && del.design.root.children.length === 1 && del.path === 'root', JSON.stringify(del));
    const delLast = cm.canvasDelete(cv([nameAt(1, 1, 8, 1)]), 'root.children.0');
    ok('…the last part too: an empty canvas, no spacer', delLast.ok && valid(delLast.design) && delLast.design.root.children.length === 0, JSON.stringify(delLast));
    const delInner = cm.canvasDelete(lone, 'root.children.0.children.0');
    ok('…a Row\'s last part: the Row goes with it, no spacer put on the canvas',
      delInner.ok && valid(delInner.design) && delInner.design.root.children.length === 0 && delInner.path === 'root', JSON.stringify(delInner));
    const delKeep = cm.canvasDelete(withRow, 'root.children.1.children.0');
    ok('…a part beside others in a Row: as before', delKeep.ok && delKeep.design.root.children[1].children.length === 1 && delKeep.path === 'root.children.1', JSON.stringify(delKeep));
    eq('canvasRemoveButton: Remove Name', cm.canvasRemoveButton(two, 'root.children.0'), { name: 'Remove Name', disabled: false });
    ok('…none for the tile', cm.canvasRemoveButton(two, 'root') === undefined);

    // Column and Row fields
    eq('atNumberPatch: Column 3', cm.atNumberPatch(at(1, 1, 8, 1), 'x', '3'), at(3, 1, 8, 1));
    eq('…rounded', cm.atNumberPatch(at(1, 1, 8, 1), 'y', '2.6'), at(1, 3, 8, 1));
    eq('…clamped so the part stays inside the 12 columns', cm.atNumberPatch(at(1, 1, 8, 1), 'x', '12'), at(5, 1, 8, 1));
    eq('…and to 1', cm.atNumberPatch(at(4, 2, 2, 1), 'x', '-3'), at(1, 2, 2, 1));
    eq('…a Row past 48 stops where the part still fits', cm.atNumberPatch(at(1, 1, 2, 2), 'y', '99'), at(1, 47, 2, 2));
    eq('…empty or not a number: unchanged', [cm.atNumberPatch(at(4, 2, 2, 1), 'x', ''), cm.atNumberPatch(at(4, 2, 2, 1), 'y', 'abc')], [at(4, 2, 2, 1), at(4, 2, 2, 1)]);

    // the starter and the palette
    const relayR = { device: ['online'], channel: ['state', 'power'], maxChannels: 1 };
    const dimR = { device: ['online'], channel: ['state', 'brightness'], maxChannels: 1 };
    const both = { device: ['online'], channel: ['state', 'power', 'brightness'], maxChannels: 1 };
    eq('starterCanvas: name 9×1 at 1,1 beside a 3×2 switch, a 12×2 slider at row 3, a 5×1 power value under it',
      upl.starterCanvas(both), { type: 'canvas', children: [
        { type: 'text', source: 'name', at: at(1, 1, 9, 1) }, { type: 'toggle', role: 'state', at: at(10, 1, 3, 2) },
        { type: 'slider', role: 'brightness', at: at(1, 3, 12, 2) }, { type: 'value', role: 'power', at: at(1, 5, 5, 1) }] });
    eq('…a relay: no slider, the value at row 3', upl.starterCanvas(relayR).children.map(c => [c.type, c.at.y]), [['text', 1], ['toggle', 1], ['value', 3]]);
    eq('…a dimmer without power: name, switch, slider', upl.starterCanvas(dimR).children.map(c => c.type), ['text', 'toggle', 'slider']);
    eq('…nothing to switch: the name across the tile', upl.starterCanvas({ device: ['online', 'temperature'], channel: [], maxChannels: 0 }).children,
      [{ type: 'text', source: 'name', at: at(1, 1, 12, 1) }]);
    const startBad = [];
    for (const r of [relayR, dimR, both, { device: [], channel: [], maxChannels: 0 }]) {
      const d = { name: 'S', applies_to: ['relay'], root: upl.starterCanvas(r) };
      if (!valid(d)) startBad.push(JSON.stringify(dv.validateDesign(d)));
    }
    ok('…every starter passes validateDesign', startBad.length === 0, startBad.join('; '));
    ok('paletteFor on a canvas: no Space (an empty cell is the space), the rest as before',
      !upl.paletteFor(relayR, { canvas: true }).some(i => i.id === 'space')
      && JSON.stringify(upl.paletteFor(relayR, { canvas: true }).map(i => i.id)) === JSON.stringify(upl.paletteFor(relayR).map(i => i.id).filter(id => id !== 'space')));
    ok('…and without the option, Space is offered as before', upl.paletteFor(relayR).some(i => i.id === 'space'));
    const palBad = upl.paletteFor(both, { canvas: true }).filter(i => {
      const r = cm.placePart(cv([]), i.node, at(1, 1, cm.DEFAULT_SIZE[i.node.type].w, cm.DEFAULT_SIZE[i.node.type].h));
      return !r.ok;
    }).map(i => i.id);
    ok('…every part it offers can be placed on an empty canvas at its default size', palBad.length === 0, palBad.join(', '));

    // where a drag lands: centred from Parts, the grab kept on a move, kept inside the columns
    eq('dropPlace from Parts: centred on the pointer\'s column, its top row on the pointer\'s row',
      cm.dropPlace({ x: 6, y: 3 }, { w: 4, h: 1 }), at(4, 3, 4, 1));
    eq('…a slider 12 wide with the pointer at column 9 lands at column 1', cm.dropPlace({ x: 9, y: 5 }, { w: 12, h: 2 }), at(1, 5, 12, 2));
    eq('…a name 8 wide at column 11 lands at column 5 (13 − 8)', cm.dropPlace({ x: 11, y: 2 }, { w: 8, h: 1 }), at(5, 2, 8, 1));
    eq('…near the left edge it stops at column 1', cm.dropPlace({ x: 1, y: 2 }, { w: 6, h: 4 }), at(1, 2, 6, 4));
    eq('…a part 1 wide sits on the pointer\'s own column', cm.dropPlace({ x: 12, y: 1 }, { w: 1, h: 1 }), at(12, 1, 1, 1));
    eq('…the rows are not clamped at the bottom: fits refuses past row 48',
      cm.fits(cv([]), cm.dropPlace({ x: 1, y: 48 }, { w: 2, h: 2 })), { ok: false, reason: 'That is past the edge of the tile.' });
    eq('dropPlace for a move: the cell it was picked up by stays under the pointer', cm.dropPlace({ x: 7, y: 4 }, { w: 4, h: 1 }, { dx: 1, dy: 0 }), at(6, 4, 4, 1));
    eq('…dragged past the right edge it ends flush with it', cm.dropPlace({ x: 12, y: 4 }, { w: 4, h: 1 }, { dx: 0, dy: 0 }), at(9, 4, 4, 1));
    eq('…and past the left edge, at column 1', cm.dropPlace({ x: 1, y: 4 }, { w: 4, h: 1 }, { dx: 3, dy: 0 }), at(1, 4, 4, 1));
    eq('…never above row 1', cm.dropPlace({ x: 3, y: 1 }, { w: 2, h: 2 }, { dx: 0, dy: 1 }), at(3, 1, 2, 2));
    // a new part fits the free space: fitFree (a tap) and fitAt (a drag from Parts)
    {
      const bar1 = { type: 'bar', role: 'power', at: at(1, 1, 12, 1) };
      const box44 = { type: 'text', text: 'Hnappur', at: at(1, 2, 4, 4) };
      const ex = cv([bar1, box44]);
      const wall = (children) => ({ name: 'Veggur', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children } });
      eq('MIN_SIZE: text 3×1, value and Label 2×1, switch 2×1, icon 1×1, bar 3×1, button 2×2, stepper 6×2, containers 3×2; a slider 4 wide',
        ['text', 'value', 'badge', 'toggle', 'icon', 'bar', 'button', 'stepper', 'row', 'column', 'grid', 'each', 'slider'].map(t => [t, cm.MIN_SIZE[t].w, cm.MIN_SIZE[t].h ?? null]),
        [['text', 3, 1], ['value', 2, 1], ['badge', 2, 1], ['toggle', 2, 1], ['icon', 1, 1], ['bar', 3, 1], ['button', 2, 2], ['stepper', 6, 2],
          ['row', 3, 2], ['column', 3, 2], ['grid', 3, 2], ['each', 3, 2], ['slider', 4, null]]);
      eq('minSizeOf: a slider keeps its default height (device 2, free tile 3, panel 2); a bar 3 × 1; never bigger than the default',
        [cm.minSizeOf({ type: 'slider', role: 'brightness' }, cv([])), cm.minSizeOf({ type: 'slider', of: 'brightness', entity: 'light.stofa_loft' }, { ...cv([]), free: true }),
          cm.minSizeOf({ type: 'slider', of: 'brightness', entity: 'light.stofa_loft' }, wall([])), cm.minSizeOf({ type: 'bar', role: 'power' }, wall([])),
          cm.minSizeOf({ type: 'icon', role: 'state' }, cv([])), cm.minSizeOf({ type: 'text', text: 'x', at: at(1, 1, 2, 1) }, cv([])), cm.minSizeOf({ type: 'spacer' }, cv([]))],
        [{ w: 4, h: 2 }, { w: 4, h: 3 }, { w: 4, h: 2 }, { w: 3, h: 1 }, { w: 1, h: 1 }, { w: 2, h: 1 }, { w: 4, h: 1 }]);
      eq('today: a Label 4 × 1 tapped in beside a 4 × 4 under a full-width bar goes to column 5, row 2', cm.firstFree(ex, 4, 1), at(5, 2, 4, 1));
      eq('fitFree: the same Label, at its own size', cm.fitFree(ex, { w: 4, h: 1 }, { w: 2, h: 1 }), at(5, 2, 4, 1));
      eq('…a bar 12 × 1 goes beside the 4 × 4 at column 5, row 2, 8 wide — not on row 6', cm.fitFree(ex, { w: 12, h: 1 }, { w: 3, h: 1 }), at(5, 2, 8, 1));
      eq('…a value 4 × 2 fits there at its own size', cm.fitFree(ex, { w: 4, h: 2 }, { w: 2, h: 1 }), at(5, 2, 4, 2));
      eq('…the default size wins when it fits as high as a narrower one', cm.fitFree(cv([nameAt(1, 1, 8, 1)]), { w: 4, h: 1 }, { w: 2, h: 1 }), at(9, 1, 4, 1));
      eq('…a narrower one on a higher row wins over the default lower down: a bar 12 × 2 beside an 8-wide name, 4 wide',
        cm.fitFree(cv([nameAt(1, 1, 8, 1)]), { w: 12, h: 2 }, { w: 3, h: 1 }), at(9, 1, 4, 2));
      eq('…a gap narrower than the least width is passed over: a bar beside a 10-wide name goes on row 2 at full width',
        cm.fitFree(cv([nameAt(1, 1, 10, 1)]), { w: 12, h: 1 }, { w: 3, h: 1 }), at(1, 2, 12, 1));
      eq('…with no room at its height anywhere, it goes lower: a panel\'s last row takes a value 4 × 2 one high',
        cm.fitFree(wall([{ type: 'text', text: 'A', at: at(1, 1, 12, 9) }]), { w: 4, h: 2 }, { w: 2, h: 1 }), at(1, 10, 4, 1));
      ok('…a full canvas has none (the caller says FULL)', cm.fitFree(cv([nameAt(1, 1, 12, 48)]), { w: 4, h: 1 }, { w: 2, h: 1 }) === undefined);
      ok('…nor a full panel', cm.fitFree(wall([{ type: 'text', text: 'A', at: at(1, 1, 12, 10) }]), { w: 4, h: 2 }, { w: 2, h: 1 }) === undefined);
      eq('…except the part named, whose cells count as free', cm.fitFree(cv([nameAt(1, 1, 12, 48)]), { w: 12, h: 2 }, { w: 3, h: 1 }, 'root.children.0'), at(1, 1, 12, 2));
      eq('…a least size bigger than the default is the default', cm.fitFree(ex, { w: 4, h: 1 }, { w: 6, h: 3 }), at(5, 2, 4, 1));

      eq('fitAt: where dropPlace fits, that place', cm.fitAt(cv([]), { x: 6, y: 3 }, { w: 4, h: 1 }, { w: 2, h: 1 }), at(4, 3, 4, 1));
      eq('…a bar over column 7, row 3 beside the 4 × 4: the widest box holding the pointer\'s cell, 8 wide from column 5',
        cm.fitAt(ex, { x: 7, y: 3 }, { w: 12, h: 1 }, { w: 3, h: 1 }), at(5, 3, 8, 1));
      eq('…a value 4 × 2 over column 12, row 5 where it fits whole: kept inside the columns', cm.fitAt(ex, { x: 12, y: 5 }, { w: 4, h: 2 }, { w: 2, h: 1 }), at(9, 5, 4, 2));
      eq('…a value 4 × 2 over the 2 free cells between two parts: 2 wide, between them',
        cm.fitAt(cv([nameAt(1, 1, 5, 2), nameAt(8, 1, 5, 2)]), { x: 6, y: 1 }, { w: 4, h: 2 }, { w: 2, h: 1 }), at(6, 1, 2, 2));
      eq('…width first, then height: over a panel\'s last free row a value 4 × 2 is 4 × 1',
        cm.fitAt(wall([{ type: 'text', text: 'A', at: at(1, 1, 12, 9) }]), { x: 3, y: 10 }, { w: 4, h: 2 }, { w: 2, h: 1 }), at(1, 10, 4, 1));
      ok('…over a part: none (the marker is red with fits\' reason)', cm.fitAt(ex, { x: 2, y: 3 }, { w: 12, h: 1 }, { w: 3, h: 1 }) === undefined);
      ok('…a gap narrower than the least width: none',
        cm.fitAt(cv([nameAt(1, 1, 5, 1), nameAt(7, 1, 6, 1)]), { x: 6, y: 1 }, { w: 4, h: 1 }, { w: 2, h: 1 }) === undefined);
      ok('…past a panel\'s last row: none', cm.fitAt(wall([]), { x: 1, y: 11 }, { w: 4, h: 1 }, { w: 2, h: 1 }) === undefined);

      eq('fittedText: what a fitted add says, naming what changed', [
        cm.fittedText('Bar', at(5, 2, 8, 1), { w: 12, h: 1 }), cm.fittedText('Value', at(1, 10, 4, 1), { w: 4, h: 2 }), cm.fittedText('Power bar', at(9, 1, 4, 1), { w: 12, h: 2 }),
      ], ['Bar added at column 5, row 2, 8 wide.', 'Value added at column 1, row 10, 1 high.', 'Power bar added at column 9, row 1, 4 wide, 1 high.']);
    }
    eq('grabOffset: the pressed cell counted from the part\'s top left', cm.grabOffset(at(3, 2, 4, 2), { x: 5, y: 3 }), { dx: 2, dy: 1 });
    eq('…kept inside the part', cm.grabOffset(at(3, 2, 4, 2), { x: 12, y: 1 }), { dx: 3, dy: 0 });

    // Out on a fresh Row's placeholder: the words a Row design uses
    eq('canvasPartMove: Out on the placeholder of a fresh Row on the canvas stays, in the Row design\'s words',
      cm.canvasPartMove(cv([nameAt(1, 1, 8, 1), { type: 'row', at: at(1, 2, 6, 4), children: [{ type: 'spacer' }] }]), 'root.children.1.children.0', 'out'),
      { ok: false, reason: 'This space only keeps its container open, so it stays where it is.' });
    {
      const fr = cv([nameAt(1, 1, 8, 1), { type: 'row', at: at(1, 2, 6, 4), children: [{ type: 'spacer' }] }]);
      const ob = cm.canvasMoveButtons(fr, 'root.children.1.children.0').find(b => b.dir === 'out');
      ok('…and its Out button says the same', ob?.disabled === true && ob.reason === 'This space only keeps its container open, so it stays where it is.', JSON.stringify(ob));
    }

    // the missing-reading line looks inside a canvas
    {
      // A dimmer as resolveRoles gives it: on/off and brightness on its one channel, no power.
      const dr = { device: { online: { entity: 'light.herb_dim' } }, channels: [{ state: { entity: 'light.herb_dim' }, brightness: { entity: 'light.herb_dim' } }] };
      const parts = [{ type: 'text', source: 'name' }, { type: 'value', role: 'power' }];
      const onCv = { name: 'x', applies_to: ['dimmer'], root: { type: 'canvas', children: [{ ...parts[0], at: at(1, 1, 8, 1) }, { ...parts[1], at: at(1, 2, 4, 1) }] } };
      const inCol = { name: 'x', applies_to: ['dimmer'], root: { type: 'column', children: parts } };
      eq('missingFor on a canvas: a Power value the dimmer cannot draw is named', bm.missingFor(onCv, dr), [{ path: 'root.children.1', role: 'power', label: 'Power value' }]);
      ok('missingLine on a canvas: the same line as the same parts in a column',
        bm.missingLine(onCv, dr, 'Herbergi dimmer') !== undefined && bm.missingLine(onCv, dr, 'Herbergi dimmer') === bm.missingLine(inCol, dr, 'Herbergi dimmer'),
        `${bm.missingLine(onCv, dr, 'Herbergi dimmer')} / ${bm.missingLine(inCol, dr, 'Herbergi dimmer')}`);
      const nested = { name: 'x', applies_to: ['dimmer'], root: { type: 'canvas', children: [{ type: 'row', at: at(1, 1, 6, 4), children: [{ type: 'value', role: 'power' }] }] } };
      eq('…and inside a Row on the canvas', bm.missingFor(nested, dr).map(m => m.path), ['root.children.0.children.0']);
    }

    // resizing: from a corner, by a key, by a field
    {
      const box = at(4, 3, 4, 2);   // columns 4–7, rows 3–4
      const CORNERS_OK = () => cm.CORNERS.every(c => {
        const g = { x: 100, y: 50, width: 240, height: 80 };
        const b = cm.boxOf(box, g);
        const pt = { x: c.endsWith('e') ? b.x + b.width : b.x, y: c.startsWith('s') ? b.y + b.height : b.y };
        return JSON.stringify(cm.resizeFrom(box, c, cm.cornerCell(g, pt, c))) === JSON.stringify(box);
      });
      eq('resizeFrom se: the top left stays, the corner follows the cell', cm.resizeFrom(box, 'se', { x: 9, y: 6 }), at(4, 3, 6, 4));
      eq('…nw: the bottom right stays', cm.resizeFrom(box, 'nw', { x: 2, y: 1 }), at(2, 1, 6, 4));
      eq('…ne: the bottom left stays', cm.resizeFrom(box, 'ne', { x: 10, y: 2 }), at(4, 2, 7, 3));
      eq('…sw: the top right stays', cm.resizeFrom(box, 'sw', { x: 1, y: 5 }), at(1, 3, 7, 3));
      eq('…dragged past the opposite corner: least 1 × 1 at that corner', [cm.resizeFrom(box, 'se', { x: 1, y: 1 }), cm.resizeFrom(box, 'nw', { x: 12, y: 9 })],
        [at(4, 3, 1, 1), at(7, 4, 1, 1)]);
      eq('…kept inside the 12 columns and 48 rows', [cm.resizeFrom(box, 'se', { x: 20, y: 60 }), cm.resizeFrom(box, 'nw', { x: -3, y: 0 })],
        [at(4, 3, 9, 46), at(1, 1, 7, 4)]);
      eq('…on its own corner cell: the same place', cm.resizeFrom(box, 'se', { x: 7, y: 4 }), box);
      // the cell a dragged corner stands for: the grid line nearest the corner, so a corner moves at half a cell
      const g20 = { x: 100, y: 50, width: 240, height: 80 };   // 20 px cells
      eq('cornerCell se: on the corner of columns 4–7, rows 3–4 is column 7, row 4', cm.cornerCell(g20, { x: 240, y: 130 }, 'se'), { x: 7, y: 4 });
      eq('…just over half a cell right is column 8', cm.cornerCell(g20, { x: 251, y: 130 }, 'se'), { x: 8, y: 4 });
      eq('…just under half a cell, still column 7', cm.cornerCell(g20, { x: 249, y: 139 }, 'se'), { x: 7, y: 4 });
      eq('…nw: the line before the box\'s first column and row', cm.cornerCell(g20, { x: 160, y: 90 }, 'nw'), { x: 4, y: 3 });
      eq('…ne and sw', [cm.cornerCell(g20, { x: 240, y: 90 }, 'ne'), cm.cornerCell(g20, { x: 160, y: 130 }, 'sw')], [{ x: 7, y: 3 }, { x: 4, y: 4 }]);
      eq('…with resizeFrom, the corner itself is the same place', CORNERS_OK(), true);

      const pair = cv([nameAt(1, 1, 8, 1), swAt(10, 1, 3, 2)]);
      const keepPair = JSON.stringify(pair);
      const r1 = cm.resizePart(pair, 'root.children.0', at(1, 1, 9, 2));
      ok('resizePart: a new size, the path kept, valid', r1.ok && r1.path === 'root.children.0' && JSON.stringify(r1.design.root.children[0].at) === JSON.stringify(at(1, 1, 9, 2)) && valid(r1.design), JSON.stringify(r1));
      ok('…the design resized from is untouched', JSON.stringify(pair) === keepPair);
      eq('…into the switch: refused, with the reason', cm.resizePart(pair, 'root.children.0', at(1, 1, 10, 1)), { ok: false, reason: 'Another part is there.' });
      eq('…past the edge: refused', cm.resizePart(pair, 'root.children.1', at(10, 1, 4, 2)), { ok: false, reason: 'That is past the edge of the tile.' });
      const same = cm.resizePart(pair, 'root.children.0', at(1, 1, 8, 1));
      ok('…back to the size it has: the same design (no edit, no undo step)', same.ok && bm.sameDesign(same.design, pair), JSON.stringify(same));
      ok('…a part inside a Row on the canvas has no size of its own: refused',
        cm.resizePart(cv([{ type: 'row', at: at(1, 1, 6, 2), children: [{ type: 'value', role: 'power' }] }]), 'root.children.0.children.0', at(1, 1, 2, 2)).ok === false);
      ok('…nor the tile', cm.resizePart(pair, 'root', at(1, 1, 2, 2)).ok === false);
      // a resize dragged through an occupied cell and back, as the workbench does it: only the last valid size counts
      {
        let last = pair.root.children[0].at;
        for (const c of [{ x: 9, y: 1 }, { x: 10, y: 1 }, { x: 11, y: 1 }, { x: 8, y: 1 }]) {
          const next = cm.resizeFrom(pair.root.children[0].at, 'se', c);
          if (cm.fits(pair, next, 'root.children.0').ok) last = next;
        }
        const back = cm.resizePart(pair, 'root.children.0', last);
        ok('…dragged over the switch and back to its corner: the last valid size is its own, no edit', back.ok && bm.sameDesign(back.design, pair), JSON.stringify(last));
      }

      eq('resizeBy: one wider, the top left kept', (() => { const r = cm.resizeBy(pair, 'root.children.1', 0, 1); return r.ok && r.design.root.children[1].at; })(), at(10, 1, 3, 3));
      eq('…one narrower', (() => { const r = cm.resizeBy(pair, 'root.children.0', -1, 0); return r.ok && r.design.root.children[0].at; })(), at(1, 1, 7, 1));
      eq('…one cell wide already', cm.resizeBy(cv([nameAt(1, 1, 1, 1)]), 'root.children.0', -1, 0), { ok: false, reason: 'It is already one cell wide.' });
      eq('…one cell high already', cm.resizeBy(pair, 'root.children.0', 0, -1), { ok: false, reason: 'It is already one cell high.' });
      eq('…wider into the switch', cm.resizeBy(cv([nameAt(1, 1, 9, 1), swAt(10, 1, 3, 2)]), 'root.children.0', 1, 0), { ok: false, reason: 'Another part is there.' });
      eq('…wider past the right edge', cm.resizeBy(pair, 'root.children.1', 1, 0), { ok: false, reason: 'That is past the edge of the tile.' });

      eq('atSizePatch: Width 6', cm.atSizePatch(at(3, 2, 4, 1), 'w', '6'), at(3, 2, 6, 1));
      eq('…rounded', cm.atSizePatch(at(3, 2, 4, 1), 'h', '2.4'), at(3, 2, 4, 2));
      eq('…kept inside the 12 columns from where it starts', cm.atSizePatch(at(9, 2, 2, 1), 'w', '12'), at(9, 2, 4, 1));
      eq('…and within 48 rows', cm.atSizePatch(at(1, 47, 2, 1), 'h', '9'), at(1, 47, 2, 2));
      eq('…at least 1', cm.atSizePatch(at(3, 2, 4, 3), 'h', '0'), at(3, 2, 4, 1));
      eq('…empty or not a number: unchanged', [cm.atSizePatch(at(3, 2, 4, 1), 'w', ''), cm.atSizePatch(at(3, 2, 4, 1), 'h', 'x')], [at(3, 2, 4, 1), at(3, 2, 4, 1)]);

      eq('sizedText', cm.sizedText('Name', at(1, 1, 6, 2)), 'Name is now 6 wide, 2 high');
    }

    // the narrow-tile advice: a control a finger would find hard to press on a 150 px tile
    {
      // A 150 px tile: 1 px border and 13 px padding each side leave a 122 px canvas, cells of 10.17 px.
      ok('canvasCellPx: 150 px tile, the card\'s own padding', Math.abs(cm.canvasCellPx(cv([]), 150) - 122 / 12) < 1e-9, String(cm.canvasCellPx(cv([]), 150)));
      ok('…the design\'s tile padding and the canvas\'s own padding count',
        Math.abs(cm.canvasCellPx(cv([], { tile: { padding: 4 } }), 150) - 140 / 12) < 1e-9
        && Math.abs(cm.canvasCellPx({ name: 'x', root: { type: 'canvas', style: { padding: 6 }, children: [] } }, 150) - 110 / 12) < 1e-9);
      const st = cv([nameAt(1, 1, 9, 1), swAt(10, 1, 3, 2), { type: 'slider', role: 'brightness', at: at(1, 3, 12, 3) }]);
      // The switch as drawn: its box less 8 % of a cell each side (18.7 × 28.9 px), at 1.3 : 2.4 — 15.6 px.
      eq('tooSmallLine: the starter\'s 3 × 2 switch is drawn 16 px high there', cm.tooSmallLine(st, 'root.children.1'), 'On a tile this narrow, Switch is 16 px high: hard to press.');
      ok('…a 12 × 3 slider is 30 px high: no line', cm.tooSmallLine(st, 'root.children.2') === undefined);
      ok('…a name is never pressed: no line', cm.tooSmallLine(st, 'root.children.0') === undefined);
      ok('…a wider tile: the same switch is big enough', cm.tooSmallLine(st, 'root.children.1', { tileWidth: 400 }) === undefined);
      eq('…a 3 × 3 switch is still 16 px: a switch 3 cells wide is held back by its width',
        cm.tooSmallLine(cv([swAt(1, 1, 3, 3)]), 'root.children.0'), 'On a tile this narrow, Switch is 16 px high: hard to press.');
      ok('…a 5 × 3 switch is 27 px: no line', cm.tooSmallLine(cv([swAt(1, 1, 5, 3)]), 'root.children.0') === undefined);
      eq('…a Round button 2 × 2 is as high as its box\'s content (19 px); a Pill 4 × 2 too',
        [cm.tooSmallLine(cv([{ ...swAt(1, 1, 2, 2), shape: 'button' }]), 'root.children.0'), cm.tooSmallLine(cv([{ ...swAt(1, 1, 4, 2), shape: 'pill' }]), 'root.children.0')],
        ['On a tile this narrow, Switch is 19 px high: hard to press.', 'On a tile this narrow, Switch is 19 px high: hard to press.']);
      eq('…a slider 1 high is its box\'s height', cm.tooSmallLine(cv([{ type: 'slider', role: 'brightness', at: at(1, 1, 12, 1) }]), 'root.children.0'),
        'On a tile this narrow, Brightness slider is 10 px high: hard to press.');
      const inRow = cv([{ type: 'row', at: at(1, 1, 12, 2), children: [{ type: 'text', source: 'name' }, { type: 'toggle', role: 'state' }] }]);
      eq('…a Row on the canvas holding a switch, its box 20 px high', cm.tooSmallLine(inRow, 'root.children.0'),
        'On a tile this narrow, Row (with Switch in it) is 20 px high: hard to press.');
      const deep = cv([{ type: 'each', of: 'channels', at: at(1, 1, 6, 2), children: [{ type: 'grid', columns: 2, children: [{ type: 'slider', role: 'brightness' }] }] }]);
      eq('…a Per channel block with a slider deeper inside, on one channel', cm.tooSmallLine(deep, 'root.children.0'),
        'On a tile this narrow, Per channel (with Brightness slider in it) is 20 px high: hard to press.');
      const each4 = cv([{ type: 'each', of: 'channels', at: at(1, 1, 12, 4), children: [{ type: 'toggle', role: 'state' }] }]);
      ok('…a Per channel block 4 high: 40 px on one channel, no line', cm.tooSmallLine(each4, 'root.children.0', { channels: 1 }) === undefined);
      eq('…the same block on a 4-channel device: 10 px for each channel', cm.tooSmallLine(each4, 'root.children.0', { channels: 4 }),
        'On a tile this narrow, Per channel (with Switch in it) is 10 px high for each channel: hard to press.');
      ok('…a Row 4 high holding a switch: 40 px, no line (channels do not divide a Row)',
        cm.tooSmallLine(cv([{ type: 'row', at: at(1, 1, 12, 4), children: [{ type: 'toggle', role: 'state' }] }]), 'root.children.0', { channels: 4 }) === undefined);
      ok('…a Row holding no switch or slider: no line', cm.tooSmallLine(cv([{ type: 'row', at: at(1, 1, 12, 1), children: [{ type: 'text', source: 'name' }] }]), 'root.children.0') === undefined);
      ok('…a part inside a Row is judged by its Row, not on its own', cm.tooSmallLine(inRow, 'root.children.0.children.1') === undefined);
      ok('…a Row / Column design: never', cm.tooSmallLine({ name: 'x', root: { type: 'column', children: [{ type: 'toggle', role: 'state' }] } }, 'root.children.0') === undefined);
      ok('…a path the design lacks, or none', cm.tooSmallLine(st, 'root.children.9') === undefined && cm.tooSmallLine(st, undefined) === undefined);
      const four = cv([swAt(1, 5, 3, 2), swAt(10, 1, 3, 2), { type: 'slider', role: 'brightness', at: at(1, 3, 12, 1) }, swAt(5, 5, 3, 2), nameAt(1, 1, 8, 1)]);
      eq('tooSmallLines: up to three, in reading order', cm.tooSmallLines(four).length === 3 && cm.tooSmallLines(four)[1], 'On a tile this narrow, Brightness slider is 10 px high: hard to press.');
      eq('…as many as asked', cm.tooSmallLines(four, {}, 5).length, 4);
      eq('…none too small, or a Row design: none', [cm.tooSmallLines(cv([nameAt(1, 1, 9, 1), swAt(1, 2, 5, 3)])), cm.tooSmallLines({ name: 'x', root: { type: 'column', children: [] } })], [[], []]);
    }

    // where a corner handle takes presses
    {
      const b = { x: 100, y: 50, width: 40, height: 20 };
      eq('handleHitBox nw on a small box: half the size outward, a quarter of the box inward', cm.handleHitBox(b, 'nw', 24),
        { rect: { x: 88, y: 38, width: 22, height: 17 }, dot: { x: 12, y: 12 } });
      eq('…se', cm.handleHitBox(b, 'se', 24), { rect: { x: 130, y: 65, width: 22, height: 17 }, dot: { x: 10, y: 5 } });
      eq('…ne and sw', [cm.handleHitBox(b, 'ne', 24).rect, cm.handleHitBox(b, 'sw', 24).rect],
        [{ x: 130, y: 38, width: 22, height: 17 }, { x: 88, y: 65, width: 22, height: 17 }]);
      eq('…on a big box it is centred on the corner, the full size', cm.handleHitBox({ x: 100, y: 50, width: 200, height: 100 }, 'nw', 28),
        { rect: { x: 86, y: 36, width: 28, height: 28 }, dot: { x: 14, y: 14 } });
      const mid = [];
      for (const box of [{ x: 0, y: 0, width: 30, height: 30 }, { x: 10, y: 10, width: 12, height: 60 }, { x: 0, y: 0, width: 300, height: 30 }]) {
        for (const c of cm.CORNERS) for (const s of [24, 28]) {
          const r = cm.handleHitBox(box, c, s).rect;
          const cx0 = box.x + box.width / 4, cx1 = box.x + 3 * box.width / 4, cy0 = box.y + box.height / 4, cy1 = box.y + 3 * box.height / 4;
          if (r.x < cx1 - 1e-9 && r.x + r.width > cx0 + 1e-9 && r.y < cy1 - 1e-9 && r.y + r.height > cy0 + 1e-9) mid.push(`${JSON.stringify(box)} ${c} ${s}`);
        }
      }
      ok('…never over the middle half of the part, whatever its size', mid.length === 0, mid.join('; '));
    }
  }

  console.log('\ndesigner — a device\'s own sensors as parts');
  {
    const E = (entity_id, extra = {}) => ({ entity_id, domain: entity_id.split('.')[0], state: 'on', attributes: {}, ...extra });
    // A PC: its CPU temperature has a role; the rest have none. One reading is
    // gone, one unknown, two diagnostic, one borrowed from another device.
    const pcIds = ['sensor.bordtolva_cpu_temperature', 'sensor.bordtolva_cpu_load', 'sensor.bordtolva_memory_use', 'sensor.bordtolva_uptime',
      'sensor.bordtolva_gpu_load', 'sensor.bordtolva_fan', 'binary_sensor.bordtolva_running', 'sensor.bordtolva_swap_use',
      'switch.bordtolva_wake', 'sensor.bordtolva_lent'];
    const cat = { 'sensor.bordtolva_uptime': 'diagnostic', 'sensor.bordtolva_swap_use': 'diagnostic' };
    const pc = { device_id: 'pc', name: 'Borðtölva', integration: 'glances', isShelly: false,
      entities: pcIds.map(id => E(id, { ...(cat[id] ? { entity_category: cat[id] } : {}), ...(id.endsWith('_lent') ? { borrowed_from: 'Stofa H&T' } : {}) })) };
    const fn = (n, extra = {}) => ({ friendly_name: `Borðtölva ${n}`, ...extra });
    const states = {
      'sensor.bordtolva_cpu_temperature': { state: '48', attributes: fn('CPU temperature', { device_class: 'temperature', unit_of_measurement: '°C' }) },
      'sensor.bordtolva_cpu_load': { state: '17', attributes: fn('CPU load', { unit_of_measurement: '%' }) },
      'sensor.bordtolva_memory_use': { state: '62', attributes: fn('Memory use', { unit_of_measurement: '%' }) },
      'sensor.bordtolva_uptime': { state: '76', attributes: fn('Uptime') },
      'sensor.bordtolva_gpu_load': { state: 'unavailable', attributes: fn('GPU load') },
      'sensor.bordtolva_fan': { state: 'unknown', attributes: fn('Fan') },
      'binary_sensor.bordtolva_running': { state: 'on', attributes: fn('Running') },
      'sensor.bordtolva_swap_use': { state: '4', attributes: fn('Swap use') },
      'switch.bordtolva_wake': { state: 'off', attributes: fn('Wake') },
      'sensor.bordtolva_lent': { state: '21', attributes: { friendly_name: 'Stofa hiti' } },
    };
    const entities = Object.fromEntries(pcIds.map(id => [id, { entity_id: id, device_id: 'pc', ...(cat[id] ? { entity_category: cat[id] } : {}) }]));
    const hs = { states, entities };
    const bound = upl.boundEntityIds(pc, hs, {});
    eq('boundEntityIds: what a role binds on the PC — its CPU temperature, and its switch (a channel)', [...bound].sort(), ['sensor.bordtolva_cpu_temperature', 'switch.bordtolva_wake']);
    const list = upl.deviceSensors(pc, hs, bound);
    eq('deviceSensors: sensors and binary sensors with a state, not bound, own only; primary by label, then diagnostic',
      list.map(s => [s.entityId, s.label, s.diagnostic]), [
        ['sensor.bordtolva_cpu_load', 'CPU load', false], ['sensor.bordtolva_memory_use', 'Memory use', false],
        ['binary_sensor.bordtolva_running', 'Running', false],
        ['sensor.bordtolva_swap_use', 'Swap use', true], ['sensor.bordtolva_uptime', 'Uptime', true]]);
    ok('…an unavailable or unknown reading, a switch and a borrowed sensor are left out',
      !list.some(s => /gpu|fan|wake|lent/.test(s.entityId)));
    eq('…the category is read from the registry too', upl.deviceSensors({ ...pc, entities: pc.entities.map(e => ({ ...e, entity_category: undefined })) }, hs, bound)
      .filter(s => s.diagnostic).map(s => s.label), ['Swap use', 'Uptime']);
    eq('a device with none gives []', upl.deviceSensors({ ...pc, entities: [E('switch.bordtolva_wake')] }, hs, new Set()), []);
    eq('…and no device gives []', upl.deviceSensors(undefined, hs, new Set()), []);
    // A relay: the power and energy sensors of each channel are what roles bind.
    const twoPm = { device_id: 'r2', name: 'Herbergi 2PM', integration: 'shelly', isShelly: true, manufacturer: 'Shelly', model: 'Shelly Plus 2PM', entities: [
      E('switch.herbergi_2pm_switch_0'), E('switch.herbergi_2pm_switch_1'), E('sensor.herbergi_2pm_switch_0_power'), E('sensor.herbergi_2pm_switch_1_power'),
      E('sensor.herbergi_2pm_switch_0_energy'), E('sensor.herbergi_2pm_switch_1_energy'), E('sensor.herbergi_2pm_voltage')] };
    const rs = {
      'switch.herbergi_2pm_switch_0': { state: 'on', attributes: { friendly_name: 'Herbergi 2PM Switch 0' } },
      'switch.herbergi_2pm_switch_1': { state: 'off', attributes: { friendly_name: 'Herbergi 2PM Switch 1' } },
      'sensor.herbergi_2pm_switch_0_power': { state: '60', attributes: { device_class: 'power', unit_of_measurement: 'W' } },
      'sensor.herbergi_2pm_switch_1_power': { state: '0', attributes: { device_class: 'power', unit_of_measurement: 'W' } },
      'sensor.herbergi_2pm_switch_0_energy': { state: '3', attributes: { device_class: 'energy', unit_of_measurement: 'kWh' } },
      'sensor.herbergi_2pm_switch_1_energy': { state: '1', attributes: { device_class: 'energy', unit_of_measurement: 'kWh' } },
      'sensor.herbergi_2pm_voltage': { state: '231', attributes: { friendly_name: 'Herbergi 2PM Voltage', device_class: 'voltage', unit_of_measurement: 'V' } },
    };
    const rb = upl.boundEntityIds(twoPm, { states: rs }, {});
    eq('per-channel power and energy sensors are bound, so not offered; the voltage is',
      upl.deviceSensors(twoPm, { states: rs }, rb).map(s => s.label), ['Voltage']);
    // 45 sensors
    const many = { device_id: 'srv', name: 'Netþjónn', integration: 'glances', isShelly: false,
      entities: Array.from({ length: 45 }, (_, i) => E(`sensor.netthjonn_m${45 - i}`)) };
    const ms = Object.fromEntries(many.entities.map(e => [e.entity_id, { state: '1', attributes: { friendly_name: `Netþjónn Mæling ${e.entity_id.slice(18).padStart(2, '0')}` } }]));
    const ml = upl.deviceSensors(many, { states: ms }, new Set());
    eq('45 sensors: all of them, in label order', [ml.length, ml[0].label, ml[1].label, ml[44].label], [45, 'Mæling 01', 'Mæling 02', 'Mæling 45']);
    eq('sensorPart: a value reading the entity', upl.sensorPart('sensor.bordtolva_cpu_load'), { type: 'value', entity: 'sensor.bordtolva_cpu_load' });
    ok('…fresh each call', upl.sensorPart('sensor.x') !== upl.sensorPart('sensor.x'));
    eq('sensorItems: a Parts item per sensor, its label the sensor\'s, group sensor',
      upl.sensorItems(list.slice(0, 2)).map(i => [i.id, i.label, i.group, i.node]),
      [['sensor:sensor.bordtolva_cpu_load', 'CPU load', 'sensor', { type: 'value', entity: 'sensor.bordtolva_cpu_load' }],
        ['sensor:sensor.bordtolva_memory_use', 'Memory use', 'sensor', { type: 'value', entity: 'sensor.bordtolva_memory_use' }]]);

    // names and owners
    const stofa = { device_id: 'ht', name: 'Stofa H&T', integration: 'shelly', isShelly: true, entities: [E('sensor.stofa_ht_temperature')] };
    const st2 = { ...states, 'sensor.stofa_ht_temperature': { state: '21', attributes: { friendly_name: 'Stofa H&T Temperature' } } };
    const owners = upl.entityOwners(['sensor.bordtolva_cpu_load', 'sensor.stofa_ht_temperature', 'sensor.horfin'], [pc, stofa]);
    eq('entityOwners: the device each entity is an own entity of; none for one no device has',
      [owners.get('sensor.bordtolva_cpu_load')?.name, owners.get('sensor.stofa_ht_temperature')?.name, owners.has('sensor.horfin')], ['Borðtölva', 'Stofa H&T', false]);
    eq('…a borrowed entity is not the borrower\'s', upl.entityOwners(['sensor.bordtolva_lent'], [pc]).has('sensor.bordtolva_lent'), false);
    const names = upl.entityNames(['sensor.bordtolva_cpu_load', 'sensor.stofa_ht_temperature', 'sensor.horfin'], { states: st2 }, [pc, stofa]);
    eq('entityNames: each label under its own device; an entity nobody has goes by its id',
      [...names], [['sensor.bordtolva_cpu_load', 'CPU load'], ['sensor.stofa_ht_temperature', 'Temperature'], ['sensor.horfin', 'sensor.horfin']]);

    // the design side
    const dsn = (children, type = 'column') => ({ name: 'Tölvan', root: { type, children } });
    const tied = dsn([{ type: 'text', source: 'name' }, { type: 'row', children: [{ type: 'value', entity: 'sensor.bordtolva_cpu_load' },
      { type: 'bar', entity: 'sensor.bordtolva_memory_use' }] }, { type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'value', role: 'power' }]);
    eq('fixedEntities: every entity in tree order, once each', bm.fixedEntities(tied), ['sensor.bordtolva_cpu_load', 'sensor.bordtolva_memory_use']);
    eq('…on a canvas too, and none in a design without', [bm.fixedEntities(dsn([{ type: 'value', entity: 'sensor.a', at: { x: 1, y: 1, w: 4, h: 1 } }], 'canvas')),
      bm.fixedEntities(dsn([{ type: 'value', role: 'power' }])), bm.fixedEntities(undefined)], [['sensor.a'], [], []]);
    const srv = { device_id: 'srv', name: 'Netþjónn', integration: 'glances', isShelly: false, entities: [E('sensor.netthjonn_temperature')] };
    const relay = { device_id: 'r1', name: 'Skrifstofa relay', integration: 'shelly', isShelly: true, entities: [E('switch.skrifstofa_relay_switch_0')] };
    const fleet = [pc, stofa, srv, relay];
    const tie = bm.tieOf(tied, fleet);
    eq('tieOf: one owner, nothing unknown, all sensors', [tie.ids, tie.owners.map(o => o.name), tie.unknown, tie.sensorsOnly, tie.owner?.name],
      [['sensor.bordtolva_cpu_load', 'sensor.bordtolva_memory_use'], ['Borðtölva'], [], true, 'Borðtölva']);
    ok('…designTie over the owners looked up gives the same', JSON.stringify(bm.designTie(tied, bm.entityOwnersOf(tied, fleet))) === JSON.stringify(tie));
    eq('designOwner: that owner', bm.designOwner(tied, fleet)?.name, 'Borðtölva');
    eq('tiedNote: names the owner', bm.tiedNote(tie), "This design reads Borðtölva's own sensors, so it fits that device only.");
    const gone = dsn([{ type: 'value', entity: 'sensor.horfin' }]);
    eq('…owner not found', [bm.tiedNote(bm.tieOf(gone, fleet)), bm.designOwner(gone, fleet)], ['This design reads sensors by name, so it fits one device only.', undefined]);
    const goneTwo = bm.tieOf(dsn([{ type: 'value', entity: 'sensor.horfin' }, { type: 'value', entity: 'sensor.farin' }]), fleet);
    eq('…two or more whose owner is not found: not said to be one device\'s, since they may be of two',
      [bm.tiedNote(goneTwo), goneTwo.owner, bm.previewTieNote(goneTwo, false)],
      ['This design reads sensors that no device on this card has, so every tile it is on shows those readings.', undefined,
        'No device on this card has the sensors this design reads, so every tile here shows those same readings.']);
    eq('…nothing for a design with no fixed entity', bm.tiedNote(bm.tieOf(dsn([{ type: 'value', role: 'power' }]), fleet)), undefined);
    const sw = dsn([{ type: 'toggle', entity: 'switch.skrifstofa_relay_switch_0' }]);
    eq('a fixed switch ties a design too, and the line says entities, not sensors',
      [bm.tiedNote(bm.tieOf(sw, fleet)), bm.designOwner(sw, fleet)?.name], ["This design reads Skrifstofa relay's own entities, so it fits that device only.", 'Skrifstofa relay']);
    eq('…a sensor and a switch of one device: entities', bm.tiedNote(bm.tieOf(dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'toggle', entity: 'switch.bordtolva_wake' }]), fleet)),
      "This design reads Borðtölva's own entities, so it fits that device only.");
    const two = dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'value', entity: 'sensor.netthjonn_temperature' }]);
    const tie2 = bm.tieOf(two, fleet);
    eq('two owners: both named, no one owner (so nothing is narrowed or moved)', [bm.tiedNote(tie2), tie2.owner, bm.designOwner(two, fleet)],
      ['This design reads sensors of Borðtölva and Netþjónn, so every tile it is on shows those readings.', undefined, undefined]);
    eq('three: "X, Y and others"', bm.tiedNote(bm.tieOf(dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'value', entity: 'sensor.netthjonn_temperature' },
      { type: 'toggle', entity: 'switch.skrifstofa_relay_switch_0' }]), fleet)), 'This design reads entities of Borðtölva, Netþjónn and others, so every tile it is on shows those readings.');
    const half = bm.tieOf(dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'value', entity: 'sensor.horfin' }]), fleet);
    eq('one owner and one entity nobody has: no one owner; the other named as not on this card', [half.owner, half.unknown, bm.tiedNote(half)],
      [undefined, ['sensor.horfin'], 'This design reads sensors of Borðtölva and a device not on this card, so every tile it is on shows those readings.']);
    // own_only follows the tie as far as the designer may: an absent key set for
    // one owner on this card, true dropped when no fixed entity is left, and
    // anything else (false, an owner not here, two owners) left as it is.
    const wo = (d) => bm.withOwnOnly(d, bm.tieOf(d, fleet));
    eq('withOwnOnly: one owner sets own_only: true; the rest of the design is kept',
      [wo(tied).own_only, JSON.stringify({ ...wo(tied), own_only: undefined }) === JSON.stringify(tied)], [true, true]);
    // A free design belongs to no device, and the validator refuses own_only on
    // one: it is handed back untouched, the same object.
    const freeTied = { ...tied, free: true };
    eq('withOwnOnly: a free design is never given own_only (the same object back)',
      [wo(freeTied) === freeTied, 'own_only' in wo(freeTied)], [true, false]);
    const marked = wo(tied);
    ok('…a design already marked is returned as it is (no edit)', wo(marked) === marked);
    const plainD = dsn([{ type: 'value', role: 'power' }]);
    ok('…a design with no fixed entity and no key is returned as it is', wo(plainD) === plainD);
    eq('…true removed only when no fixed entity is left', [
      'own_only' in wo({ ...dsn([{ type: 'value', role: 'power' }]), own_only: true }),
    ], [false]);
    const falseD = { ...tied, own_only: false };
    const goneD = dsn([{ type: 'value', entity: 'sensor.horfin' }]);
    const halfD = dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }, { type: 'value', entity: 'sensor.horfin' }]);
    eq('…an explicit false is never changed: one owner, two owners, no fixed entity left', [
      wo(falseD) === falseD, wo({ ...two, own_only: false }).own_only, wo({ ...plainD, own_only: false }).own_only,
    ], [true, false, false]);
    eq('…an owner not on this card, or entities of two devices, leave the key as it is: absent stays absent, true stays true', [
      'own_only' in wo(goneD), wo({ ...goneD, own_only: true }).own_only, 'own_only' in wo(halfD), wo({ ...halfD, own_only: true }).own_only,
      'own_only' in wo(two), wo({ ...two, own_only: true }).own_only,
    ], [false, true, false, true, false, true]);
    ok('…an owner-only fixed switch counts as well', wo(sw).own_only === true);
    eq('sameApartFromOwnOnly: the copy withOwnOnly makes is the same edit; another root, or nothing, is not', [
      bm.sameApartFromOwnOnly(tied, marked), bm.sameApartFromOwnOnly(marked, tied), bm.sameApartFromOwnOnly(tied, tied),
      bm.sameApartFromOwnOnly(tied, { ...tied, root: { ...tied.root } }), bm.sameApartFromOwnOnly(tied, { ...tied, name: 'x' }),
      bm.sameApartFromOwnOnly(undefined, tied), bm.sameApartFromOwnOnly(undefined, undefined),
    ], [true, true, true, false, false, false, false]);
    const bc = bm.benchConfig({ type: 'custom:ha-device-dashboard' }, 'stofa', marked);
    eq('benchConfig: the workbench card gets the draft without own_only (it draws on any device chosen), the rest the same',
      ['own_only' in bc.designs.__draft, JSON.stringify(bc.designs.__draft) === JSON.stringify({ ...marked, own_only: undefined })], [false, true]);
    ok('…a design without the key is passed as it is', bm.benchConfig({}, 'stofa', tied).designs.__draft === tied);
    const pcf = bm.previewConfig({}, ['pc'], marked);
    ok('previewConfig keeps own_only: the preview shows what the card does', pcf.designs.__draft === marked);
    eq('previewTieNote: on the owner, of the design\'s kinds', bm.previewTieNote(tie, true), 'Shown on Borðtölva only: this design reads its own sensors.');
    eq('…the owner outside the design\'s kinds: the design does not apply there, said plainly', bm.previewTieNote(tie, false),
      "Shown on Borðtölva only, whose sensors it reads. This design does not apply to Borðtölva's kind, so the card draws its normal tile.");
    eq('…owner not on this card', bm.previewTieNote(bm.tieOf(gone, fleet), false), 'The device whose sensors this design reads is not on this card, so every tile here shows that same reading.');
    eq('…two owners: the tied line', bm.previewTieNote(tie2, false), bm.tiedNote(tie2));
    eq('…a fixed switch: entities', bm.previewTieNote(bm.tieOf(sw, fleet), true), 'Shown on Skrifstofa relay only: this design reads its own entities.');
    eq('…none', bm.previewTieNote(bm.tieOf(dsn([{ type: 'value', role: 'power' }]), fleet), true), undefined);
    eq('pinsTiedText', bm.pinsTiedText('Borðtölva'), 'Pins do not apply: this design is shown on Borðtölva only.');
    // The key decides: off, Preview picks as for any design and the lines say
    // the readings show on every tile; on with no one owner here, every tile skips.
    const tieOff = bm.tieOf(falseD, fleet);
    eq('tiedTo: the owner while the key is true or absent; nobody with false, two owners or none', [
      bm.tiedTo(tie)?.name, bm.tiedTo(bm.tieOf(marked, fleet))?.name, bm.tiedTo(tieOff), bm.tiedTo(tie2), bm.tiedTo(bm.tieOf(goneD, fleet)),
    ], ['Borðtölva', 'Borðtölva', undefined, undefined, undefined]);
    eq('own_only: false: the tied line and Preview\'s caption say the readings show on every tile', [bm.tiedNote(tieOff), bm.previewTieNote(tieOff, true)],
      ["This design shows Borðtölva's readings on every tile it is on.", "This design shows Borðtölva's readings on every tile it is on."]);
    eq('own_only: true over two owners: every tile skips it, and the checkbox is named', bm.tiedNote(bm.tieOf({ ...two, own_only: true }, fleet)),
      'This design reads sensors of Borðtölva and Netþjónn and is set to draw only on the device they belong to, so every tile skips it. '
      + 'Untick "Only on the device whose sensors it reads" in the Tile settings to show it.');
    eq('…over an owner not on this card: every tile here skips it (Preview says the same); one owner and one unknown: that owner may skip it too', [
      bm.tiedNote(bm.tieOf({ ...goneD, own_only: true }, fleet)), bm.previewTieNote(bm.tieOf({ ...goneD, own_only: true }, fleet), false),
      bm.tiedNote(bm.tieOf({ ...halfD, own_only: true }, fleet)),
    ], ['This design draws only on the device whose sensors it reads, which is not on this card, so every tile here skips it.',
      'This design draws only on the device whose sensors it reads, which is not on this card, so every tile here skips it.',
      'This design draws only on the device whose sensors it reads. Some of them are on no device on this card, so Borðtölva may skip it too.']);
    eq('ownOnlyChoice: the owner named, ticked for true and for an absent key with one owner; unticked for false; the line under it', [
      bm.ownOnlyChoice(bm.tieOf(marked, fleet)), bm.ownOnlyChoice(tie), bm.ownOnlyChoice(tieOff),
    ], [{ label: 'Only on Borðtölva', on: true, note: 'Other devices skip this design.' },
      { label: 'Only on Borðtölva', on: true, note: 'Other devices skip this design.' },
      { label: 'Only on Borðtölva', on: false, note: 'Every tile this design is on shows these readings.' }]);
    eq('…no one owner: the device whose sensors it reads; absent unticked; none for a design with no fixed entity', [
      bm.ownOnlyChoice(tie2), bm.ownOnlyChoice(bm.tieOf({ ...goneD, own_only: true }, fleet))?.on, bm.ownOnlyChoice(bm.tieOf(plainD, fleet)),
    ], [{ label: 'Only on the device whose sensors it reads', on: false, note: 'Every tile this design is on shows these readings.' }, true, undefined]);
    const oe = bm.ownOnlyEdit(tied, false);
    eq('ownOnlyEdit: own_only as the box says, the rest the same objects', [oe.ok, oe.design.own_only, oe.design.root === tied.root, bm.ownOnlyEdit(falseD, true).design.own_only],
      [true, false, true, true]);
    const ownerMap = upl.entityOwners(bm.fixedEntities(tied), [pc, stofa]);
    eq('foreignSensorNote: nothing on the device that owns them', bm.foreignSensorNote(tied, pc, ownerMap, names), undefined);
    const nm2 = new Map([...names, ['sensor.bordtolva_memory_use', 'Memory use']]);
    eq('…on another device: the parts and their owner',
      bm.foreignSensorNote(tied, stofa, ownerMap, nm2), 'CPU load value and Memory use bar read sensors of Borðtölva.');
    eq('…one part', bm.foreignSensorNote(dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load' }]), stofa, ownerMap, names), 'CPU load value reads a sensor of Borðtölva.');
    eq('…owner unknown: the sensor is not this device\'s',
      bm.foreignSensorNote(dsn([{ type: 'value', entity: 'sensor.horfin' }]), stofa, new Map(), names), "sensor.horfin value reads a sensor that is not Stofa H&T's.");
    eq('…no device: nothing, and nothing throws', bm.foreignSensorNote(tied, undefined, ownerMap, names), undefined);
    eq('…a fixed switch of another device: an entity, not a sensor', bm.foreignSensorNote(sw, stofa, upl.entityOwners(bm.fixedEntities(sw), fleet), names),
      'Switch reads an entity of Skrifstofa relay.');
    eq('readsChoices: the list', bm.readsChoices(list.slice(0, 2), 'sensor.bordtolva_cpu_load'),
      [{ value: 'sensor.bordtolva_cpu_load', label: 'CPU load' }, { value: 'sensor.bordtolva_memory_use', label: 'Memory use' }]);
    eq('…plus the current entity by id when it is not in it (gone, or another device\'s)', bm.readsChoices(list.slice(0, 1), 'sensor.bordtolva_gpu_load'),
      [{ value: 'sensor.bordtolva_cpu_load', label: 'CPU load' }, { value: 'sensor.bordtolva_gpu_load', label: 'sensor.bordtolva_gpu_load' }]);
    eq('…an empty list still shows the current one', bm.readsChoices([], 'sensor.x'), [{ value: 'sensor.x', label: 'sensor.x' }]);
    eq('deviceSensors: numeric is whether the state is a number', list.map(s => [s.label, s.numeric]),
      [['CPU load', true], ['Memory use', true], ['Running', false], ['Swap use', true], ['Uptime', true]]);
    eq('readsChoices for a bar: only sensors with a number', bm.readsChoices(list, 'sensor.bordtolva_cpu_load', { numeric: true }).map(o => o.label),
      ['CPU load', 'Memory use', 'Swap use', 'Uptime']);
    eq('…the current one kept even when it has none', bm.readsChoices(list, 'binary_sensor.bordtolva_running', { numeric: true }).map(o => o.label),
      ['CPU load', 'Memory use', 'Running', 'Swap use', 'Uptime']);
    const ownSet = new Set(pc.entities.map(e => e.entity_id));
    const nmT = new Map([['sensor.bordtolva_cpu_temperature', 'CPU temperature']]);
    eq('…the device\'s own reading a role also reads: by its name, not its id', bm.readsChoices(list.slice(0, 1), 'sensor.bordtolva_cpu_temperature', { own: ownSet, names: nmT }).at(-1),
      { value: 'sensor.bordtolva_cpu_temperature', label: 'CPU temperature' });
    eq('…another device\'s: by id', bm.readsChoices(list.slice(0, 1), 'sensor.stofa_ht_temperature', { own: ownSet, names }).at(-1),
      { value: 'sensor.stofa_ht_temperature', label: 'sensor.stofa_ht_temperature' });
    // Two with one name, and one with no name at all.
    const dup = { ...pc, entities: [E('sensor.bordtolva_hiti_b'), E('sensor.bordtolva_hiti_a'), E('sensor.bordtolva_cpu_load'), E('sensor.bordtolva_ekkert_nafn')] };
    const dupSt = { states: { 'sensor.bordtolva_hiti_a': { state: '40', attributes: fn('Hiti') }, 'sensor.bordtolva_hiti_b': { state: '41', attributes: fn('Hiti') },
      'sensor.bordtolva_cpu_load': { state: '17', attributes: fn('CPU load') }, 'sensor.bordtolva_ekkert_nafn': { state: 'x', attributes: {} } } };
    eq('two sensors with one label: each gets what differs in their object ids after it; the others as they are; no name: the object id',
      upl.deviceSensors(dup, dupSt, new Set()).map(s => s.label), ['bordtolva_ekkert_nafn', 'CPU load', 'Hiti (a)', 'Hiti (b)']);
    eq('sensorLabels: every own sensor\'s name under its device, the twins with what tells them apart',
      [...upl.sensorLabels(dup, dupSt.states)].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
      [['sensor.bordtolva_cpu_load', 'CPU load'], ['sensor.bordtolva_ekkert_nafn', 'bordtolva_ekkert_nafn'],
        ['sensor.bordtolva_hiti_a', 'Hiti (a)'], ['sensor.bordtolva_hiti_b', 'Hiti (b)']]);
    eq('…and no device gives an empty map', upl.sensorLabels(undefined, dupSt.states).size, 0);
    const twinNames = upl.entityNames(['sensor.bordtolva_hiti_a', 'sensor.bordtolva_hiti_b'], dupSt, [dup]);
    eq('entityNames: two sensors with one label are named as Parts names them',
      [...twinNames.values()], upl.deviceSensors(dup, dupSt, new Set()).filter(s => s.label.startsWith('Hiti')).map(s => s.label));
    eq('…also with only one of them in the design', [...upl.entityNames(['sensor.bordtolva_hiti_b'], dupSt, [dup]).values()], ['Hiti (b)']);
    const halfGone = { states: { ...dupSt.states, 'sensor.bordtolva_hiti_b': { state: 'unavailable', attributes: fn('Hiti') } } };
    eq('…and while its twin is unavailable: Parts, Reads and the outline keep the name they had',
      [upl.deviceSensors(dup, halfGone, new Set()).find(s => s.entityId === 'sensor.bordtolva_hiti_a')?.label,
        upl.entityNames(['sensor.bordtolva_hiti_a', 'sensor.bordtolva_hiti_b'], halfGone, [dup]).get('sensor.bordtolva_hiti_b')],
      ['Hiti (a)', 'Hiti (b)']);
    const twins = dsn([{ type: 'row', children: [{ type: 'value', entity: 'sensor.bordtolva_hiti_a' }, { type: 'value', entity: 'sensor.bordtolva_hiti_b' }] }]);
    eq('…so the outline, the breadcrumb and what an add says tell them apart',
      [bm.outlineOf(twins, twinNames).map(r => r.label).slice(-2), bm.breadcrumb(twins, 'root.children.0.children.1', twinNames).at(-1).label,
        bm.addedText(twins, 'root.children.0.children.1', twinNames)],
      [['Hiti (a) value', 'Hiti (b) value'], 'Hiti (b) value', 'Hiti (b) value added to Row']);
    // Twins told apart by what differs, short.
    const HEX7 = ['5e0c1a9b7d3f42e8a6c4b2d0f8e6a4c2', '9a7f3e1c5b0d48f6a2e4c6b8d0f2a4e6', '2c4e6a8b0d1f43a5c7e9b1d3f5a7c9e1',
      'f0e1d2c3b4a5469788a9bacbdcedfe0f', '6b5a4f3e2d1c40b9a8f7e6d5c4b3a291', 'b1c2d3e4f5a6478899aabbccddeeff10', '47e9c1a3b5d7409f2e4c6a8b0d2f4e63'];
    const nic = { device_id: 'lap', name: 'Fartölva', integration: 'glances', isShelly: false,
      entities: [...HEX7.map(h => E(`sensor.fartolva_network_${h}`)), E('sensor.fartolva_cpu_load')] };
    const nicSt = Object.fromEntries([...HEX7.map((h, i) => [`sensor.fartolva_network_${h}`, { state: String(i), attributes: { friendly_name: 'Fartölva vEthernet (Default Switch)' } }]),
      ['sensor.fartolva_cpu_load', { state: '5', attributes: { friendly_name: 'Fartölva CPU load' } }]]);
    const nicNames = upl.sensorLabels(nic, nicSt);
    eq('seven adapters of one name, ids ending in a 32-character hash: each told apart by the last six of its hash behind an ellipsis',
      HEX7.map(h => nicNames.get(`sensor.fartolva_network_${h}`)),
      HEX7.map(h => `vEthernet (Default Switch) (…${h.slice(-6)})`));
    eq('…the one sensor of its name keeps its name alone', nicNames.get('sensor.fartolva_cpu_load'), 'CPU load');
    const nicHalf = { ...nicSt, [`sensor.fartolva_network_${HEX7[3]}`]: { state: 'unavailable', attributes: { friendly_name: 'Fartölva vEthernet (Default Switch)' } } };
    eq('…and the names hold while one of them is unavailable (Parts lists six, named as before)',
      upl.deviceSensors(nic, { states: nicHalf }, new Set()).filter(s => s.label.startsWith('vEthernet')).map(s => s.label).sort(),
      HEX7.filter((_, i) => i !== 3).map(h => `vEthernet (Default Switch) (…${h.slice(-6)})`).sort());
    eq('twinSuffixes: short ids read naturally', upl.twinSuffixes(['bordtolva_hiti_a', 'bordtolva_hiti_b']), ['a', 'b']);
    eq('…a part six long or shorter shown whole', upl.twinSuffixes(['stofa_ljos_loft', 'stofa_ljos_vegg']), ['loft', 'vegg']);
    eq('…cut by character, mid-word or not', upl.twinSuffixes(['stofa_lampi_inni', 'stofa_lampi_uti']), ['inn', 'ut']);
    eq('…what all share at the end is taken off too', upl.twinSuffixes(['eldhus_1_hiti', 'eldhus_2_hiti']), ['1', '2']);
    eq('…one id the start of another: the empty one falls back to the tail of its own id',
      upl.twinSuffixes(['bordtolva_netkort', 'bordtolva_netkort_2']), ['…etkort', '2']);
    eq('…two whose tails read the same: the whole group gets a longer tail until all differ',
      upl.twinSuffixes(['tolva_1_aaa111111', 'tolva_2_bbb111111', 'tolva_3_ccc222222']), ['…a111111', '…b111111', '…c222222']);
    eq('…one sensor: no suffix', upl.twinSuffixes(['bordtolva_hiti']), ['']);
    const both = { ...pc, entities: [E('sensor.bordtolva_tengt'), E('binary_sensor.bordtolva_tengt')] };
    const bothSt = { 'sensor.bordtolva_tengt': { state: '1', attributes: fn('Tengt') }, 'binary_sensor.bordtolva_tengt': { state: 'on', attributes: fn('Tengt') } };
    eq('…a sensor and a binary_sensor with one object id: told apart by their domains',
      [...upl.sensorLabels(both, bothSt).values()], ['Tengt (sensor)', 'Tengt (binary_sensor)']);
    const three = { ...pc, entities: [E('sensor.bordtolva_tengt'), E('binary_sensor.bordtolva_tengt'), E('sensor.bordtolva_annad')] };
    const threeSt = { ...bothSt, 'sensor.bordtolva_annad': { state: '2', attributes: fn('Tengt') } };
    eq('…with a third of that name: all by what differs, and the two sharing an object id add their domain',
      [...upl.sensorLabels(three, threeSt).values()], ['Tengt (tengt, sensor)', 'Tengt (tengt, binary_sensor)', 'Tengt (annad)']);
    const hA = '3f1a9c07d2b84e6f9a05c1e7b3d2f4a8', hB = '8b02e4c6a9f14d3e8c7b6a5f40e1d2c9';
    const hashes = { ...pc, entities: [E(`sensor.bordtolva_net_${hA}`), E(`sensor.bordtolva_net_${hB}`), E(`binary_sensor.bordtolva_net_${hA}`)] };
    const hashSt = Object.fromEntries(hashes.entities.map(e => [e.entity_id, { state: '1', attributes: fn('Net') }]));
    eq('…hashes: what differs is worked out over the distinct object ids, so the short tails hold; only the pair sharing one adds its domain',
      [...upl.sensorLabels(hashes, hashSt).values()], ['Net (…d2f4a8, sensor)', 'Net (…e1d2c9)', 'Net (…d2f4a8, binary_sensor)']);
    // A twin that joins a group can change the others' names: each name is worked
    // out from the whole group (pinned here, not a promise that they never move).
    eq('twinSuffixes: hiti_a and hiti_b read a and b…', upl.twinSuffixes(['bordtolva_hiti_a', 'bordtolva_hiti_b']), ['a', 'b']);
    eq('…with x_hiti_a joining, the shared "hiti_" is no longer shared, so all three read longer',
      upl.twinSuffixes(['bordtolva_hiti_a', 'bordtolva_hiti_b', 'bordtolva_x_hiti_a']), ['hiti_a', 'hiti_b', '…hiti_a']);
    eq('…and one leaving puts them back', upl.twinSuffixes(['bordtolva_hiti_a', 'bordtolva_hiti_b']), ['a', 'b']);
    eq('rowSplit: a twin\'s row cut before its bracketed part, which stays in view; none without one',
      [bm.rowSplit('vEthernet (Default Switch) (…d2f4a8) value'), bm.rowSplit('Hiti (a) value'), bm.rowSplit('CPU load value'), bm.rowSplit('(a) value')],
      [['vEthernet (Default Switch)', ' (…d2f4a8) value'], ['Hiti', ' (a) value'], undefined, undefined]);
    eq('nodeLabel: a slider still by its kind', [bm.nodeLabel({ type: 'slider', role: 'brightness' }), bm.nodeLabel({ type: 'slider' })], ['Brightness slider', 'Slider']);
    eq('readsNote: a fixed-entity part inside a Per channel block reads the same on every channel; nothing elsewhere',
      [bm.readsNote({ type: 'value', entity: 'sensor.x' }, true), bm.readsNote({ type: 'value', entity: 'sensor.x' }, false), bm.readsNote({ type: 'value', role: 'power' }, true)],
      ['Every channel shows this same reading: a sensor has no channel.', undefined, undefined]);

    // naming
    eq('nodeLabel: a fixed-entity value by its sensor\'s label, a bar likewise', [bm.nodeLabel({ type: 'value', entity: 'sensor.bordtolva_cpu_load' }, names),
      bm.nodeLabel({ type: 'bar', entity: 'sensor.bordtolva_memory_use' }, nm2)], ['CPU load value', 'Memory use bar']);
    eq('…with no names, as before', [bm.nodeLabel({ type: 'value', entity: 'sensor.bordtolva_cpu_load' }), bm.nodeLabel({ type: 'bar', entity: 'sensor.x' }),
      bm.nodeLabel({ type: 'value', role: 'power' }, names)], ['Value', 'Bar', 'Power value']);
    eq('the outline and breadcrumb name it', [bm.outlineOf(tied, nm2).map(r => r.label), bm.breadcrumb(tied, 'root.children.1.children.0', nm2).map(c => c.label)],
      [['Tile', 'Name', 'Row', 'CPU load value', 'Memory use bar', 'CPU load value', 'Power value'], ['Tile', 'Row', 'CPU load value']]);
    eq('…the canvas outline too', cm.canvasOutline(dsn([{ type: 'value', entity: 'sensor.bordtolva_cpu_load', at: { x: 1, y: 1, w: 4, h: 1 } }], 'canvas'), names).map(r => r.label),
      ['Tile', 'CPU load value']);

    // adding one
    const row = { name: 'R', root: { type: 'column', children: [{ type: 'row', style: { gap: 8 }, children: [{ type: 'spacer' }] }] } };
    const r1 = bm.insertPart(row, 'root.children.0', 0, upl.sensorPart('sensor.bordtolva_cpu_load'));
    ok('insertPart into a fresh Row: it replaces the placeholder, the design valid', r1.ok && JSON.stringify(r1.design.root.children[0].children) === '[{"type":"value","entity":"sensor.bordtolva_cpu_load"}]'
      && dv.validateDesign(r1.design).ok, JSON.stringify(r1));
    eq('…and is said by its sensor\'s label', bm.addedText(r1.design, r1.path, names), 'CPU load value added to Row');
    eq('…and the remove and move buttons name it', [bm.removeButton(r1.design, r1.path, names)?.name, bm.moveButtons(r1.design, r1.path, names).find(b => b.dir === 'out')?.name,
      bm.removedText(r1.design, r1.path, names)], ['Remove CPU load value', 'Move CPU load value out of Row', 'CPU load value removed']);
    const canvas = { name: 'C', root: upl.starterCanvas({ device: ['online'], channel: ['state'], maxChannels: 1 }) };
    const node = upl.sensorPart('sensor.bordtolva_cpu_load');
    eq('on a canvas a sensor value takes a value\'s size, 4 × 1', cm.sizeOf(node), { w: 4, h: 1 });
    const at = cm.firstFree(canvas.design ?? canvas, 4, 1);
    const r2 = cm.placePart(canvas, node, at);
    ok('…placed at the first free place (row 2, beside the switch), the design valid', r2.ok && JSON.stringify(r2.design.root.children.at(-1)) === JSON.stringify({ type: 'value', entity: 'sensor.bordtolva_cpu_load', at: { x: 1, y: 2, w: 4, h: 1 } })
      && dv.validateDesign(r2.design).ok, JSON.stringify(r2.ok ? r2.design.root.children.at(-1) : r2));
    const each = { name: 'E', root: { type: 'column', children: [{ type: 'each', of: 'channels', children: [{ type: 'spacer' }] }] } };
    const r3 = bm.insertPart(each, 'root.children.0', 0, upl.sensorPart('sensor.bordtolva_cpu_load'));
    ok('into a Per channel block: allowed, the entity kept (a sensor has no channel), the design valid',
      r3.ok && JSON.stringify(r3.design.root.children[0].children) === '[{"type":"value","entity":"sensor.bordtolva_cpu_load"}]' && dv.validateDesign(r3.design).ok, JSON.stringify(r3));
    const swapped = um.updateNode(r1.design, r1.path, { entity: 'sensor.bordtolva_memory_use' });
    ok('a Reads swap is one updateNode, the design valid', swapped.ok && bm.nodeLabel(um.nodeAt(swapped.design, r1.path), nm2) === 'Memory use value' && dv.validateDesign(swapped.design).ok);
  }

  console.log('\ndesigner — several sensors at once, as rows');
  {
    const S = (id, label) => ({ entityId: `sensor.bordtolva_${id}`, label, diagnostic: false, numeric: true });
    const three = [S('cpu_load', 'CPU load'), S('hiti_a', 'Hiti (a)'), S('disk_use', 'Disk use')];
    const block = upl.sensorRows(three);
    const rowOf = (s) => ({ type: 'row', style: { align: 'center', gap: 8 }, children: [
      { type: 'badge', text: s.label, style: { grow: 1 } }, { type: 'value', entity: s.entityId }] });
    eq('sensorRows: one Column, gap 4, a Row per sensor in the order given: a Label with its name, then its value',
      block, { type: 'column', style: { gap: 4 }, children: three.map(rowOf) });
    const pal = upl.paletteFor({ device: ['online'], channel: [], maxChannels: 1 });
    eq('…each Row shaped as the palette\'s Row, each Label as its Label (style keys where theirs are)',
      [Object.keys(block.children[0].style), Object.keys(pal.find(p => p.id === 'row').node.style), block.children[0].children[0].type, pal.find(p => p.id === 'badge').node.type],
      [['align', 'gap'], ['align', 'gap'], 'badge', 'badge']);
    ok('…fresh nodes each call', upl.sensorRows(three) !== block && upl.sensorRows(three).children[0] !== block.children[0]);
    const simple = upl.simpleDesign('Tölva', ['sensor'], { device: ['online'], channel: [], maxChannels: 1 });
    const into = bm.insertPart(simple, 'root', simple.root.children.length, block);
    ok('…inserted at the end of a Simple design: one edit, the design valid, the block at the end',
      into.ok && dv.validateDesign(into.design).ok && JSON.stringify(um.nodeAt(into.design, into.path)) === JSON.stringify(block) && into.path === 'root.children.1', JSON.stringify(into));
    ok('…valid on its own as a root, and inside a Per channel block (the sensors keep their entity)', dv.validateDesign({ root: block }).ok
      && (() => { const e = { name: 'E', root: { type: 'column', children: [{ type: 'each', of: 'channels', children: [{ type: 'spacer' }] }] } };
        const r = bm.insertPart(e, 'root.children.0', 0, block); return r.ok && dv.validateDesign(r.design).ok && JSON.stringify(um.nodeAt(r.design, r.path)) === JSON.stringify(block); })());
    eq('…the twins keep their short names in the captions', block.children[1].children[0].text, 'Hiti (a)');
    eq('…an empty list is an empty Column (never added: the dialog needs one ticked)', upl.sensorRows([]).children, []);

    // the node cap: a block of n rows is 1 + 3n nodes
    const filled = (n) => ({ name: 'F', root: { type: 'column', children: Array.from({ length: n }, () => ({ type: 'text', source: 'name' })) } });
    eq('sensorRowsRoom: a design of 2 nodes takes all 16 wanted', upl.sensorRowsRoom(filled(1), 16), 16);
    eq('…one of 161 nodes has room for 39 more, so 12 rows', upl.sensorRowsRoom(filled(160), 45), 12);
    eq('…of 196: one row (4 nodes)', upl.sensorRowsRoom(filled(195), 3), 1);
    eq('…of 197: none', upl.sensorRowsRoom(filled(196), 3), 0);
    eq('…never more than wanted, never less than 0', [upl.sensorRowsRoom(filled(1), 0), upl.sensorRowsRoom(filled(199), 2)], [0, 0]);
    const at12 = bm.insertPart(filled(160), 'root', 160, upl.sensorRows(Array.from({ length: 12 }, (_, i) => S(`m${i}`, `M ${i}`))));
    const at13 = bm.insertPart(filled(160), 'root', 160, upl.sensorRows(Array.from({ length: 13 }, (_, i) => S(`m${i}`, `M ${i}`))));
    ok('…and the validator agrees: 12 rows fit there, 13 do not', at12.ok && !at13.ok, JSON.stringify([at12.ok, at13.ok]));
    eq('sensorRowsRefusal: the number that still fits, in a sentence', [upl.sensorRowsRefusal(12), upl.sensorRowsRefusal(1), upl.sensorRowsRefusal(0)],
      ['Only 12 more sensors fit in this design.', 'Only 1 more sensor fits in this design.', 'No more sensors fit in this design.']);
    eq('sensorsAddedText: "5 sensors added to Tile", one in the singular', [upl.sensorsAddedText(5, 'Tile'), upl.sensorsAddedText(1, 'Tile'), upl.sensorsAddedText(3, 'Row')],
      ['5 sensors added to Tile', '1 sensor added to Tile', '3 sensors added to Row']);

    // a block into a container that sits on a canvas: still the Column of rows
    const cvBox = { name: 'C', root: { type: 'canvas', children: [{ type: 'column', at: { x: 1, y: 1, w: 12, h: 8 }, children: [{ type: 'text', source: 'name' }] }] } };
    const inBox = bm.insertPart(cvBox, 'root.children.0', 1, upl.sensorRows(three));
    ok('into a Column on a canvas: the block goes in as on any design (no at of its own), the design valid',
      inBox.ok && JSON.stringify(um.nodeAt(inBox.design, inBox.path)) === JSON.stringify(upl.sensorRows(three)) && dv.validateDesign(inBox.design).ok, JSON.stringify(inBox));

    // onto the canvas itself: each caption and reading its own part
    const cv = { name: 'C', root: upl.starterCanvas({ device: ['online'], channel: ['state'], maxChannels: 1 }) };
    const top = Math.max(...cv.root.children.map(c => c.at.y + c.at.h));
    const partsFor = (list, row) => list.flatMap((s, i) => [
      { type: 'badge', text: s.label, at: { x: 1, y: row + i, w: 8, h: 1 } },
      { type: 'value', entity: s.entityId, at: { x: 9, y: row + i, w: 4, h: 1 } }]);
    const sp = cm.placeSensorParts(cv, three);
    ok('placeSensorParts: per sensor in order a Label (8 × 1 at column 1, its name) and its value (4 × 1 at column 9), one row each, under the starter; the rest unchanged',
      sp.ok && JSON.stringify(sp.design.root.children) === JSON.stringify([...cv.root.children, ...partsFor(three, top)]), JSON.stringify(sp.ok ? sp.design.root.children.slice(cv.root.children.length) : sp));
    ok('…the design valid; the path is the first caption', sp.ok && dv.validateDesign(sp.design).ok && sp.path === `root.children.${cv.root.children.length}`, JSON.stringify(sp.ok && sp.path));
    ok('…no grow and no style on the Labels (a box sizes a part on a canvas); the twin keeps its short name',
      sp.ok && sp.design.root.children.slice(cv.root.children.length).every(n => !('style' in n)) && sp.design.root.children.at(-4).text === 'Hiti (a)');
    ok('…the sizes are DEFAULT_SIZE\'s text and value', JSON.stringify([cm.DEFAULT_SIZE.text, cm.DEFAULT_SIZE.value]) === '[{"w":8,"h":1},{"w":4,"h":1}]');
    ok('…the design it was given untouched', cv.root.children.length === 2 && !JSON.stringify(cv).includes('bordtolva'));
    eq('…a design that is not a canvas: refused', cm.placeSensorParts({ name: 'R', root: { type: 'column', children: [] } }, three).ok, false);
    eq('…no sensors: refused, nothing added', cm.placeSensorParts(cv, []).ok, false);
    // the list stays together: the first rows where a block 12 wide and n high is free
    const gapCv = { name: 'C', root: { type: 'canvas', children: [
      { type: 'text', source: 'name', at: { x: 1, y: 1, w: 6, h: 1 } },
      { type: 'text', source: 'area', at: { x: 10, y: 3, w: 3, h: 1 } },
      { type: 'text', source: 'name', at: { x: 1, y: 7, w: 12, h: 1 } }] } };
    const g3 = cm.placeSensorParts(gapCv, three);
    ok('…rows 2 and 4–6 free but row 3 half taken: three sensors start at row 4 (12 wide, together), not row 2',
      g3.ok && JSON.stringify(g3.design.root.children.slice(3)) === JSON.stringify(partsFor(three, 4)), JSON.stringify(g3.ok ? g3.design.root.children.slice(3).map(n => n.at) : g3));
    const four = [...three, S('uptime', 'Uptime')];
    const g4 = cm.placeSensorParts(gapCv, four);
    ok('…four do not fit in rows 4–6: they start under the part on row 7, at row 8',
      g4.ok && JSON.stringify(g4.design.root.children.slice(3)) === JSON.stringify(partsFor(four, 8)), JSON.stringify(g4.ok ? g4.design.root.children.slice(3).map(n => n.at) : g4));
    const sixteen = Array.from({ length: 16 }, (_, i) => S(`diskur_${i}`, `Diskur ${i}`));
    const s16 = cm.placeSensorParts(cv, sixteen);
    ok('…sixteen: 32 parts on rows 3–18, valid', s16.ok && s16.design.root.children.length === 2 + 32 && dv.validateDesign(s16.design).ok
      && s16.design.root.children.at(-1).at.y === top + 15, JSON.stringify(s16.ok ? s16.design.root.children.at(-1) : s16));
    // refusals: the rows under 48, the node cap, no row free
    const empty = { name: 'C', root: { type: 'canvas', children: [] } };
    const many = (n) => Array.from({ length: n }, (_, i) => S(`m${i}`, `M ${i}`));
    eq('…48 on an empty canvas fit (rows 1–48); 49: refused, saying 48 fit', [cm.placeSensorParts(empty, many(48)).ok, cm.placeSensorParts(empty, many(49)).reason],
      [true, 'Only 48 more sensors fit in this design.']);
    const to46 = { name: 'C', root: { type: 'canvas', children: [{ type: 'text', source: 'name', at: { x: 1, y: 1, w: 12, h: 46 } }] } };
    eq('…a canvas filled to row 46: two fit, three refused, saying so', [cm.placeSensorParts(to46, many(2)).ok, cm.placeSensorParts(to46, many(3)).reason],
      [true, 'Only 2 more sensors fit in this design.']);
    const to48 = { name: 'C', root: { type: 'canvas', children: [{ type: 'text', source: 'name', at: { x: 1, y: 1, w: 12, h: 47 } }, { type: 'text', source: 'area', at: { x: 5, y: 48, w: 1, h: 1 } }] } };
    eq('…no row left 12 wide: FULL', cm.placeSensorParts(to48, many(1)).reason, cm.FULL);
    const cells = (n) => ({ name: 'C', root: { type: 'canvas', children: Array.from({ length: n }, (_, i) => ({ type: 'text', source: 'name', at: { x: (i % 12) + 1, y: Math.floor(i / 12) + 1, w: 1, h: 1 } })) } });
    eq('…the node cap at two a sensor: 191 nodes leave room for 4, so 5 are refused; 198 for 1; 199 for none',
      [cm.placeSensorParts(cells(190), many(4)).ok, cm.placeSensorParts(cells(190), many(5)).reason, cm.placeSensorParts(cells(197), many(2)).reason, cm.placeSensorParts(cells(198), many(1)).reason],
      [true, 'Only 4 more sensors fit in this design.', 'Only 1 more sensor fits in this design.', 'No more sensors fit in this design.']);
    ok('…the validator agrees at the cap: 4 there are valid', (() => { const r = cm.placeSensorParts(cells(190), many(4)); return r.ok && dv.validateDesign(r.design).ok; })());

    // depth: a block is three levels (Column > Row > Label and value)
    const DEEP_WHY = 'That is too many levels of rows and columns inside each other.';
    let deep10 = { type: 'column', children: [{ type: 'spacer' }] };
    for (let i = 0; i < 9; i++) deep10 = { type: 'column', children: [deep10] }; // the innermost column at depth 10
    const d10 = { name: 'D', root: deep10 };
    ok('(a design whose innermost column is 10 deep is valid)', dv.validateDesign(d10).ok);
    const in10 = 'root' + '.children.0'.repeat(9);
    const deepRows = bm.insertPart(d10, in10, 0, upl.sensorRows(three));
    eq('rows into a container 10 deep: refused (their values would be 13 deep), in the designer\'s words, no design',
      [deepRows.ok, deepRows.reason, 'design' in deepRows], [false, DEEP_WHY, false]);
    ok('…one sensor there still fits (11 deep)', bm.insertPart(d10, in10, 0, upl.sensorPart('sensor.bordtolva_cpu_load')).ok);
    eq('uiReason: the validator\'s depth message in the designer\'s words; the validator\'s own unchanged',
      [um.uiReason(`nested deeper than ${dv.MAX_DESIGN_DEPTH} levels`), dv.validateDesign({ root: (() => { let n = { type: 'text', source: 'name' }; for (let i = 0; i < 12; i++) n = { type: 'column', children: [n] }; return n; })() }).errors?.[0]?.message],
      [DEEP_WHY, `nested deeper than ${dv.MAX_DESIGN_DEPTH} levels`]);
  }

  console.log('\ndesigner — one sensor with its name ("Add with name")');
  {
    const S = (id, label) => ({ entityId: `sensor.bordtolva_${id}`, label, diagnostic: false, numeric: true });
    const cpu = S('cpu_load', 'CPU load'), twin = S('hiti_a', 'Hiti (a)');
    const rowOf = (s) => ({ type: 'row', style: { align: 'center', gap: 8 }, children: [
      { type: 'badge', text: s.label, style: { grow: 1 } }, { type: 'value', entity: s.entityId }] });
    eq('sensorRow: the row "Add several…" makes for one sensor: a Label with its name (grow 1) and its value', upl.sensorRow(cpu), rowOf(cpu));
    eq('…the same row sensorRows puts in its Column, for each sensor', upl.sensorRows([cpu, twin]).children, [upl.sensorRow(cpu), upl.sensorRow(twin)]);
    ok('…fresh nodes each call', upl.sensorRow(cpu) !== upl.sensorRow(cpu) && upl.sensorRow(cpu).children[1] !== upl.sensorRow(cpu).children[1]);
    eq('sensorItems with the name: the same ids and labels, each node the row, the sensor named on the item',
      upl.sensorItems([cpu, twin], true).map(i => [i.id, i.label, i.group, i.node, i.named]),
      [['sensor:sensor.bordtolva_cpu_load', 'CPU load', 'sensor', rowOf(cpu), { entityId: cpu.entityId, label: 'CPU load' }],
        ['sensor:sensor.bordtolva_hiti_a', 'Hiti (a)', 'sensor', rowOf(twin), { entityId: twin.entityId, label: 'Hiti (a)' }]]);
    eq('…without it: exactly the items as before, no named key', upl.sensorItems([cpu], false).map(i => Object.keys(i).sort()), [['group', 'id', 'label', 'node']]);
    eq('namedSensorText: "CPU load added to Row"', [upl.namedSensorText('CPU load', 'Row'), upl.namedSensorText('Hiti (a)', 'the tile')],
      ['CPU load added to Row', 'Hiti (a) added to the tile']);

    // the row is an ordinary part wherever one goes
    const simple = upl.simpleDesign('Tölva', ['sensor'], { device: ['online'], channel: [], maxChannels: 1 });
    const r1 = bm.insertPart(simple, 'root', simple.root.children.length, upl.sensorRow(cpu));
    ok('into a Row / Column design: one insert, the row at the end, valid', r1.ok && JSON.stringify(um.nodeAt(r1.design, r1.path)) === JSON.stringify(rowOf(cpu)) && dv.validateDesign(r1.design).ok);
    const each = { name: 'E', root: { type: 'column', children: [{ type: 'each', of: 'channels', children: [{ type: 'spacer' }] }] } };
    const r2 = bm.insertPart(each, 'root.children.0', 0, upl.sensorRow(cpu));
    ok('…into a Per channel block: the placeholder replaced, no channel on either part, valid',
      r2.ok && JSON.stringify(r2.design.root.children[0].children) === JSON.stringify([rowOf(cpu)]) && dv.validateDesign(r2.design).ok, JSON.stringify(r2));
    const cvBox = { name: 'C', root: { type: 'canvas', children: [{ type: 'row', at: { x: 1, y: 1, w: 12, h: 4 }, children: [{ type: 'spacer' }] }] } };
    const r3 = bm.insertPart(cvBox, 'root.children.0', 0, upl.sensorRow(cpu));
    ok('…into a Row on a canvas: the row goes in, no at of its own, valid',
      r3.ok && JSON.stringify(um.nodeAt(r3.design, r3.path)) === JSON.stringify(rowOf(cpu)) && dv.validateDesign(r3.design).ok, JSON.stringify(r3));

    // onto the canvas itself, at a chosen row (a drag)
    const cv = { name: 'C', root: upl.starterCanvas({ device: ['online'], channel: ['state'], maxChannels: 1 }) };
    const pair = (s, y) => [{ type: 'badge', text: s.label, at: { x: 1, y, w: 8, h: 1 } }, { type: 'value', entity: s.entityId, at: { x: 9, y, w: 4, h: 1 } }];
    eq('SENSOR_PAIR_SIZE: the two parts\' row, 12 × 1', cm.SENSOR_PAIR_SIZE, { w: 12, h: 1 });
    const free = Math.max(...cv.root.children.map(c => c.at.y + c.at.h));
    const t1 = cm.placeSensorParts(cv, [cpu]);
    ok('placeSensorParts for one sensor: the caption 8 × 1 at column 1 and the reading 4 × 1 at column 9, on the first free full-width row; the caption\'s path',
      t1.ok && JSON.stringify(t1.design.root.children.filter((_, i) => i >= 2)) === JSON.stringify(pair(cpu, free)) && t1.path === 'root.children.2', JSON.stringify(t1));
    const at6 = cm.placeSensorParts(cv, [cpu], 6);
    ok('…given a row: on that row, the rest unchanged, valid, the caption\'s path',
      at6.ok && JSON.stringify(at6.design.root.children) === JSON.stringify([...cv.root.children, ...pair(cpu, 6)]) && at6.path === 'root.children.2' && dv.validateDesign(at6.design).ok, JSON.stringify(at6));
    const half = { name: 'C', root: { type: 'canvas', children: [{ type: 'text', source: 'name', at: { x: 10, y: 3, w: 2, h: 1 } }] } };
    eq('…a row where the reading\'s cells are taken: refused, Another part is there., no design',
      [cm.placeSensorParts(half, [cpu], 3).ok, cm.placeSensorParts(half, [cpu], 3).reason, 'design' in cm.placeSensorParts(half, [cpu], 3)], [false, cm.TAKEN, false]);
    const left = { name: 'C', root: { type: 'canvas', children: [{ type: 'text', source: 'name', at: { x: 2, y: 3, w: 1, h: 1 } }] } };
    eq('…where the caption\'s cells are taken: refused the same way', cm.placeSensorParts(left, [cpu], 3).reason, cm.TAKEN);
    eq('…row 48 takes it; past it: past the edge', [cm.placeSensorParts(cv, [cpu], 48).ok, cm.placeSensorParts(cv, [cpu], 49).reason], [true, cm.PAST_EDGE]);
    const cells = (n) => ({ name: 'C', root: { type: 'canvas', children: Array.from({ length: n }, (_, i) => ({ type: 'text', source: 'name', at: { x: (i % 12) + 1, y: Math.floor(i / 12) + 1, w: 1, h: 1 } })) } });
    eq('…at the node cap: the words "Add several…" uses', [cm.placeSensorParts(cells(197), [cpu], 30).ok, cm.placeSensorParts(cells(198), [cpu], 30).reason],
      [true, 'No more sensors fit in this design.']);
    eq('…not a canvas: refused', cm.placeSensorParts(simple, [cpu], 2).ok, false);
  }

  console.log('\ndesigner shell — the workbench device\'s sensors, per hass push');
  {
    const push = (base, edit = {}) => ({ ...base, states: { ...base.states, ...edit } });
    const pc = { device_id: 'pc', name: 'Borðtölva', integration: 'glances', isShelly: false, entities: [
      { entity_id: 'sensor.bordtolva_cpu_load', domain: 'sensor', state: '1', attributes: {} },
      { entity_id: 'sensor.bordtolva_gpu_load', domain: 'sensor', state: '1', attributes: {} }] };
    const base = { states: {
      'sensor.bordtolva_cpu_load': { state: '17', attributes: { friendly_name: 'Borðtölva CPU load' } },
      'sensor.bordtolva_gpu_load': { state: 'unavailable', attributes: { friendly_name: 'Borðtölva GPU load' } } }, entities: {} };
    const fc = ush.createFleetCache(() => []);
    const s0 = fc.sensors(base, {}, pc);
    eq('the cache lists the device\'s sensors', s0.map(s => s.label), ['CPU load']);
    ok('…the same array after a push that changes only a reading', fc.sensors(push(base, { 'sensor.bordtolva_cpu_load': { state: '40', attributes: { friendly_name: 'Borðtölva CPU load' } } }), {}, pc) === s0);
    const s1 = fc.sensors(push(base, { 'sensor.bordtolva_gpu_load': { state: '3', attributes: { friendly_name: 'Borðtölva GPU load' } } }), {}, pc);
    ok('…a new one when a sensor gains a state', s1 !== s0 && s1.length === 2, JSON.stringify(s1));
    eq('…none without a device or hass', [fc.sensors(base, {}, undefined), fc.sensors(undefined, {}, pc)], [[], []]);
  }

  console.log('\ndesigner — a free tile: its starts, its parts, its rows in the lists, its workbench card');
  {
    const valid = (d) => !('errors' in dv.validateDesign(d));
    const errs = (d) => ('errors' in dv.validateDesign(d) ? dv.validateDesign(d).errors : []);
    // The two starts: one Text part reading the name, in a column or on a canvas.
    eq('starterFree rows: a free design, a column holding one Text part with the name',
      upl.starterFree('Stofa yfirlit', 'rows'),
      { name: 'Stofa yfirlit', free: true, root: { type: 'column', children: [{ type: 'text', text: 'Stofa yfirlit' }] } });
    eq('starterFree canvas: the Text part 8 × 1 at the top left of a canvas',
      upl.starterFree('Veggur', 'canvas'),
      { name: 'Veggur', free: true, root: { type: 'canvas', children: [{ type: 'text', text: 'Veggur', at: { x: 1, y: 1, w: 8, h: 1 } }] } });
    ok('…both pass the validator', valid(upl.starterFree('A', 'rows')) && valid(upl.starterFree('A', 'canvas')));
    // Parts on a free design: layout, Text and Label; nothing that reads a device,
    // whatever roles the devices on the card have.
    const rich = { device: ['online', 'battery', 'signal', 'temperature'], channel: ['state', 'power', 'energy', 'brightness'], maxChannels: 2 };
    eq('paletteFor free: Row, Column, Grid, Space, Text, Label — no role parts, no Per channel',
      upl.paletteFor(rich, { free: true }).map(i => [i.id, i.label, i.group]),
      [['row', 'Row', 'layout'], ['column', 'Column', 'layout'], ['grid', 'Grid', 'layout'], ['space', 'Space', 'layout'],
        ['text', 'Text', 'show'], ['badge', 'Label', 'show']]);
    eq('…on a canvas no Space', upl.paletteFor(rich, { free: true, canvas: true }).map(i => i.id), ['row', 'column', 'grid', 'text', 'badge']);
    eq('…the Text part is own text, "Text"', upl.paletteFor(rich, { free: true }).find(i => i.id === 'text').node, { type: 'text', text: 'Text' });
    ok('…every free part is valid on a free tile, in a column and on a canvas',
      upl.paletteFor(rich, { free: true }).every(i => valid({ free: true, root: { type: 'column', children: [JSON.parse(JSON.stringify(i.node))] } }))
      && upl.paletteFor(rich, { free: true, canvas: true }).every(i => valid({ free: true, root: { type: 'canvas', children: [{ ...JSON.parse(JSON.stringify(i.node)), at: { x: 1, y: 1, w: 4, h: 1 } }] } })));
    ok('…a device design\'s palette is as before (no Text item)', !upl.paletteFor(rich).some(i => i.id === 'text') && upl.paletteFor(rich).some(i => i.id === 'name'));
    // The "come next" line is gone: Add from a device is in its place.
    ok('the line under a free tile\'s parts is gone (Add from a device replaces it)', !('FREE_PARTS_NEXT' in upl));
    // "Include device name": remembered per browser, off by default, its own key.
    {
      const st = { m: new Map(), getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }, setItem(k, v) { this.m.set(k, v); } };
      ok('Include device name, nothing remembered: off', bm.readSensorDeviceName(st) === false);
      bm.writeSensorDeviceName(st, true);
      ok('…ticked: remembered on, under its own key', bm.readSensorDeviceName(st) === true && st.m.get(bm.SENSOR_DEVICE_NAME_KEY) === '1'
        && bm.SENSOR_DEVICE_NAME_KEY !== bm.SENSOR_NAME_KEY && bm.SENSOR_DEVICE_NAME_KEY !== bm.LAYOUT_VIEW_KEY);
      bm.writeSensorDeviceName(st, false);
      ok('…unticked: remembered off', bm.readSensorDeviceName(st) === false && st.m.get(bm.SENSOR_DEVICE_NAME_KEY) === '0');
      ok('…a storage that cannot be read: off, and no error', bm.readSensorDeviceName({ getItem() { throw new Error('x'); } }) === false);
      ok('…no storage: off', bm.readSensorDeviceName(undefined) === false);
    }
    // isFree: what the card reads, `free: true`, valid or not.
    eq('isFree', [bm.isFree({ free: true, root: {} }), bm.isFree({ name: 'x', root: {} }), bm.isFree({ free: 'yes' }), bm.isFree(undefined)], [true, false, false, false]);
    // The lists: a free row is marked, valid or not, and has no kinds.
    const yf = upl.starterFree('Yfirlit', 'rows');
    const broken = { name: 'Brotin', free: true, root: { type: 'column', children: [{ type: 'value', role: 'power' }] } };
    const kort = { name: 'Kort', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }] } };
    ok('(the broken one is invalid)', !valid(broken));
    const cfgL = { designs: { yfirlit: yf, brotin: broken, kort } };
    eq('myDesignRows: free rows marked, with no kinds; a device design as before',
      ush.myDesignRows([{ id: 'yfirlit', design: yf, updated: 'x' }, { id: 'brotin', design: broken, updated: 'x' }, { id: 'kort', design: kort, updated: 'x' }], cfgL)
        .map(r => [r.id, r.free, r.kinds]),
      [['yfirlit', true, ''], ['brotin', true, ''], ['kort', false, 'Relay']]);
    eq('dashboardRows: the same', ush.dashboardRows([], cfgL).map(r => [r.id, r.free, r.kinds]),
      [['yfirlit', true, ''], ['brotin', true, ''], ['kort', false, 'Relay']]);
    eq('the chip\'s word', ush.FREE_CHIP, 'Free tile');
    // A free design fits no device kind: never "after" in Use on, no devices to draw on.
    const cfgU = { design: ['yfirlit', 'kort'], designs: { yfirlit: yf, kort } };
    eq('useOnAfter: a free design before a device design at a rung is never the one it sits behind',
      ush.useOnAfter(cfgU, 'kort', { kind: 'everywhere' }), undefined);
    eq('…nor does a free design sit behind a device design', ush.useOnAfter({ design: ['kort', 'yfirlit'], designs: { yfirlit: yf, kort } }, 'yfirlit', { kind: 'everywhere' }), undefined);
    const devs = [{ device_id: 'a', name: 'A', entities: [] }];
    eq('devicesForDesign: a free design has none; a device design its kinds\' devices',
      [ush.devicesForDesign(devs, {}, yf).length, ush.devicesForDesign(devs, {}, broken).length, ush.devicesForDesign(devs, {}, { name: 'n', root: {} }).length], [0, 0, 1]);
    eq('Publish works on a free design: there is no reason it gives in place of publishing any more', ush.FREE_PUBLISH_LATER, undefined);
    // The workbench card for a free design: no device, the draft as the one free tile.
    const user = { type: 'custom:ha-device-dashboard', theme: 'nord', columns: 3, devices: ['a'], areas: ['Eldhús'], hidden_devices: ['b'],
      favorites: ['a'], views: [{ id: 'v' }], header_cards: [{ type: 'markdown' }], footer_cards: [{}], area_cards: {}, design: 'kort',
      designs: { kort }, special_tiles: [{ design: 'kort' }, { design: 'yfirlit' }], special_tiles_title: 'Sérflísar', device_styles: { a: { design: 'kort', color: 'red' } } };
    // A draft with no house info part needs no fleet: no device at all, as before
    // house info, so nothing in the house redraws the designer's cards.
    const plain = bm.benchConfigFree(user, yf);
    eq('benchConfigFree, a draft with no house info part: no device (areas: []), no views, the draft the only special tile',
      [plain.areas, 'devices' in plain, 'views' in plain, plain.designs, plain.special_tiles, plain.theme], [[], false, false, { __draft: yf }, [{ design: '__draft' }], 'nord']);
    const yfInfo = { ...yf, root: { ...yf.root, children: [...yf.root.children, { type: 'row', children: [{ type: 'value', info: 'lights_on' }] }] } };
    eq('hasInfoPart: a part anywhere in the design that reads house info', [bm.hasInfoPart(yf), bm.hasInfoPart(yfInfo), bm.hasInfoPart(undefined)], [false, true, false]);
    const fc = bm.benchConfigFree(user, yfInfo);
    eq('benchConfigFree: the user\'s card-wide filters kept (house info counts their fleet), the draft the only design and the only special tile; the user\'s theme kept',
      [fc.areas, fc.devices, fc.hidden_devices, 'show_offline' in fc, fc.designs, fc.special_tiles, fc.theme, fc.special_tiles_title, fc.columns],
      [['Eldhús'], ['a'], ['b'], false, { __draft: yfInfo }, [{ design: '__draft' }], 'nord', 'Sérflísar', 1]);
    eq('…the devices kept off the card by one view that filters every device out and shows Special tiles (one view: no tabs)',
      fc.views, [{ id: 'hdd_free_tile', name: 'Free tile', filter: { entity_id_pattern: '(?!)' }, show_special: true }]);
    ok('…that view\'s pattern matches no entity id', !['light.stofa', 'sensor.x', 'binary_sensor.hurd'].some(id => new RegExp(fc.views[0].filter.entity_id_pattern).test(id)));
    eq('…show_offline: false kept; default_view dropped', [bm.benchConfigFree({ show_offline: false, default_view: 'v' }, yfInfo).show_offline, 'default_view' in bm.benchConfigFree({ default_view: 'v' }, yfInfo)], [false, false]);
    eq('…no header, attention, rooms, pins, embedded cards, or design at the card rung',
      [fc.show_header, fc.show_attention, fc.show_rooms, 'favorites' in fc, 'header_cards' in fc, 'footer_cards' in fc, 'area_cards' in fc, 'design' in fc],
      [false, false, false, false, false, false, false, false]);
    ok('…the user\'s config is not changed', user.special_tiles.length === 2 && user.areas[0] === 'Eldhús');
    eq('benchConfig and previewConfig for a device design drop the user\'s special_tiles',
      ['special_tiles' in bm.benchConfig(user, 'a', kort), 'special_tiles' in bm.previewConfig(user, ['a'], kort)], [false, false]);
    // Settings on a free design: Text shows only Own text.
    eq('textShowsChoices: a device design\'s four; a free design\'s one',
      [bm.textShowsChoices(false).map(c => c.value), bm.textShowsChoices(true).map(c => [c.value, c.label])],
      [['name', 'area', 'model', 'own'], [['own', 'Own text']]]);
    // The read-only note under a free part's entity is gone: Reads lists its device's entities.
    ok('the note under a free part\'s entity is gone (Reads replaces it)', !('FREE_ENTITY_NOTE' in bm));
    {
      const r = (id, numeric) => ({ entityId: id, label: id, numeric, diagnostic: false, kind: id.startsWith('sensor') ? 'value' : 'toggle', title: id });
      const lists = { readings: [r('sensor.a', true), r('sensor.b', false)], switches: [r('switch.c')] };
      eq('readsListFor: a value its device\'s readings, a bar the same (Reads keeps the numeric ones), a toggle its switches; anything else none',
        [fd.readsListFor(lists, 'value').map(e => e.entityId), fd.readsListFor(lists, 'bar').map(e => e.entityId),
          fd.readsListFor(lists, 'toggle').map(e => e.entityId), fd.readsListFor(lists, 'badge')],
        [['sensor.a', 'sensor.b'], ['sensor.a', 'sensor.b'], ['switch.c'], undefined]);
      ok('…the same arrays, not copies', fd.readsListFor(lists, 'value') === lists.readings && fd.readsListFor(lists, 'toggle') === lists.switches);
    }
    // A hand-written free design with a part that reads a device: said in the designer's words.
    eq('designErrorText: a free design\'s part that reads a role, named',
      bm.designErrorText(broken, errs(broken)), 'The design has an error, so the card draws its error tile: Power value reads a device, and a free tile belongs to none. Remove it to fix this.');
    const named = { name: 'N', free: true, root: { type: 'row', children: [{ type: 'text', text: 'x' }, { type: 'text', source: 'name' }] } };
    eq('…a text showing the device name', bm.designErrorText(named, errs(named)),
      'The design has an error, so the card draws its error tile: Name reads a device, and a free tile belongs to none. Remove it to fix this.');
    const kinds = { name: 'K', free: true, applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', text: 'x' }] } };
    eq('…a design-level key a free tile cannot have', bm.designErrorText(kinds, errs(kinds)),
      'The design has an error, so the card draws its error tile: a free tile has no device kinds. Remove applies_to in YAML to fix this.');
    eq('…a device design, or any other error, as before',
      [bm.designErrorText(kort, [{ path: 'root', message: 'x' }]), bm.designErrorText({ free: true, root: {} }, [{ path: 'root', message: 'odd' }])],
      [um.designErrorLine([{ message: 'x' }]), um.designErrorLine([{ message: 'odd' }])]);
    const oo = { name: 'O', free: true, own_only: true, root: { type: 'column', children: [{ type: 'text', text: 'x' }] } };
    eq('…own_only on a free design reads as a sentence', bm.designErrorText(oo, errs(oo)),
      'The design has an error, so the card draws its error tile: a free tile has no "Only on" setting. Remove own_only in YAML to fix this.');
  }

  console.log('\ndesigner — a free tile on the dashboard: Special tiles, Unpublish, Preview');
  {
    const deepFreeze = (o) => {
      if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); }
      return o;
    };
    const yf = upl.starterFree('Yfirlit', 'rows');
    const kort = { name: 'Kort', applies_to: ['relay'], root: { type: 'column', children: [{ type: 'text', source: 'name' }] } };
    const base = deepFreeze({ title: 'Heimili', designs: { yfirlit: yf, kort }, special_tiles: [{ design: 'annad' }] });
    // specialPlaced: an entry naming the id; never a guess on a malformed list.
    eq('specialPlaced: named, not named, no list, a malformed list',
      [co.specialPlaced(base, 'annad'), co.specialPlaced(base, 'yfirlit'), co.specialPlaced({}, 'yfirlit'),
        co.specialPlaced({ special_tiles: 'yfirlit' }, 'yfirlit'), co.specialPlaced({ special_tiles: ['yfirlit', null] }, 'yfirlit')],
      [true, false, false, false, false]);
    // setSpecial on: appended once at the end, the other entries and their order kept.
    const on = co.setSpecial(base, 'yfirlit', true);
    eq('setSpecial on: appended at the end, the others kept in order', on.special_tiles, [{ design: 'annad' }, { design: 'yfirlit' }]);
    ok('…the input is not written', base.special_tiles.length === 1);
    ok('…on again: the same object back', co.setSpecial(on, 'yfirlit', true) === on);
    eq('…on a config with no list: the list made', co.setSpecial({ designs: { yfirlit: yf } }, 'yfirlit', true).special_tiles, [{ design: 'yfirlit' }]);
    ok('…a list that is not a list is not ours to rewrite: the same object', (() => { const c = { special_tiles: 'x' }; return co.setSpecial(c, 'yfirlit', true) === c; })());
    ok('…an id that cannot be a design id: the same object', co.setSpecial(base, 'none', true) === base && co.setSpecial(base, '', true) === base);
    // setSpecial off: every entry naming it goes; an emptied list goes too.
    const twice = deepFreeze({ special_tiles: [{ design: 'yfirlit' }, { design: 'annad', extra: 1 }, { design: 'yfirlit' }] });
    eq('setSpecial off: both entries of an id named twice go, the rest as it was', co.setSpecial(twice, 'yfirlit', false).special_tiles, [{ design: 'annad', extra: 1 }]);
    ok('…named twice reads as placed', co.specialPlaced(twice, 'yfirlit'));
    const only = co.setSpecial(deepFreeze({ title: 'H', special_tiles: [{ design: 'yfirlit' }, { design: 'yfirlit' }] }), 'yfirlit', false);
    eq('…an emptied list is removed, not left as []', ['special_tiles' in only, only.title], [false, 'H']);
    ok('…off when not there: the same object back', co.setSpecial(base, 'yfirlit', false) === base && co.setSpecial({}, 'yfirlit', false).special_tiles === undefined);
    // Unpublish of a free design takes it out of Special tiles in the same edit.
    const placed = deepFreeze({ designs: { yfirlit: yf, kort }, special_tiles: [{ design: 'yfirlit' }, { design: 'annad' }, { design: 'yfirlit' }], design: 'kort' });
    const up = co.unpublishDesign(placed, 'yfirlit');
    eq('unpublishDesign of a placed free design: the design and every entry naming it gone; the rest kept',
      [Object.keys(up.config.designs), up.config.special_tiles, up.config.design, up.special], [['kort'], [{ design: 'annad' }], 'kort', true]);
    const upLast = co.unpublishDesign(deepFreeze({ designs: { yfirlit: yf }, special_tiles: [{ design: 'yfirlit' }] }), 'yfirlit');
    eq('…the last entry gone removes the key', ['special_tiles' in upLast.config, 'designs' in upLast.config], [false, false]);
    const upDev = co.unpublishDesign(deepFreeze({ designs: { kort }, special_tiles: [{ design: 'kort' }] }), 'kort');
    eq('…a device design leaves special_tiles as it is (only a free design is placed there)', [upDev.config.special_tiles, upDev.special], [[{ design: 'kort' }], false]);
    eq('…a free design not placed: no special', co.unpublishDesign(deepFreeze({ designs: { yfirlit: yf } }), 'yfirlit').special, false);
    // The views note.
    const NOTE = 'This card has views. Special tiles shows only in a view that turns it on (Views tab, Show Special tiles section).';
    eq('specialViewsNote: views and none turns it on; one does; no views; an empty list',
      [co.specialViewsNote({ views: [{ id: 'a' }, { id: 'b', show_special: false }] }), co.specialViewsNote({ views: [{ id: 'a' }, { id: 'b', show_special: true }] }),
        co.specialViewsNote({}), co.specialViewsNote({ views: [] })],
      [NOTE, undefined, undefined, undefined]);
    // The words the shell shows.
    eq('the first publish of a free design', ush.publishedText({ where: 'account', free: true }), 'Published. Tick Show in Special tiles to put it on the dashboard.');
    eq('…an update says what it always did', ush.publishedText({ where: 'account', free: true, update: true }), ush.publishedText({ where: 'account', update: true }));
    eq('…a device design\'s as before', ush.publishedText({ where: 'account' }), 'Published. Choose where it is used with Use on, then press Save in the card editor.');
    eq('Unpublish\'s line for a free design, placed and not',
      [ush.unpublishFreeText(true), ush.unpublishFreeText(false)],
      ['It is in Special tiles on this dashboard. Unpublishing takes it out of there too.', 'It is not shown on this dashboard.']);
    eq('the button, the box and the panel\'s words', [ush.SPECIAL_BUTTON, ush.SPECIAL_BOX, ush.SPECIAL_FIRST], ['Show on dashboard', 'Show in Special tiles', 'Publish this tile to show it on the dashboard.']);
    const cfgR = { designs: { yfirlit: yf, kort, laus: { ...yf, name: 'Laus' } }, special_tiles: [{ design: 'yfirlit' }] };
    eq('dashboardRows: where a free design is used; nothing for a device design',
      ush.dashboardRows([], cfgR).map(r => [r.id, r.where]), [['yfirlit', 'In Special tiles'], ['kort', undefined], ['laus', 'Not shown']]);
    eq('myDesignRows: the same, by the id it is published as',
      ush.myDesignRows([{ id: 'mitt', design: yf, updated: 'x', publishedAs: 'yfirlit' }, { id: 'laus', design: yf, updated: 'x' }, { id: 'kort', design: kort, updated: 'x' }], cfgR)
        .map(r => [r.id, r.where]), [['mitt', 'In Special tiles'], ['laus', 'Not shown'], ['kort', undefined]]);
    // Preview's cards for a free design.
    const user = { type: 'custom:ha-device-dashboard', theme: 'nord', columns: 3, devices: ['a'], views: [{ id: 'v' }], special_tiles: [{ design: 'kort' }],
      special_tiles_title: 'Sérflísar', designs: { kort } };
    const plainPv = bm.previewConfigFree(user, { ...yf, tile: { span: 2, radius: 8 } }, { narrow: false });
    eq('previewConfigFree, a draft with no house info part: no device (areas: []) and no views', [plainPv.areas, 'devices' in plainPv, 'views' in plainPv], [[], false, false]);
    const wideYf = { ...yf, tile: { span: 2, radius: 8 }, root: { ...yf.root, children: [...yf.root.children, { type: 'value', info: 'offline' }] } };
    const pv = bm.previewConfigFree(user, wideYf, { narrow: false });
    eq('previewConfigFree: no device tile (the one view), the user\'s devices filter kept, the draft the one special tile and the only design, the user\'s theme and title kept',
      [pv.devices, pv.designs, pv.special_tiles, pv.theme, pv.special_tiles_title, pv.views.map(v => v.id)],
      [['a'], { __draft: wideYf }, [{ design: '__draft' }], 'nord', 'Sérflísar', ['hdd_free_tile']]);
    const pn = bm.previewConfigFree(user, wideYf, { narrow: true });
    eq('…narrow: the draft without its width (a 150 px tile is one column), the rest the same', [pn.designs.__draft.tile, pn.special_tiles], [{ radius: 8 }, [{ design: '__draft' }]]);
    ok('…never the user\'s special_tiles; the input untouched', user.special_tiles[0].design === 'kort' && wideYf.tile.span === 2);
    // A hand-written Text showing the device's name on a free design: shown as it is, with why.
    eq('textShowsChoices on a free design keeps what a hand-written Text shows, then Own text',
      [bm.textShowsChoices(true, 'name').map(c => c.value), bm.textShowsChoices(true, 'area').map(c => c.label), bm.textShowsChoices(true, 'own').map(c => c.value),
        bm.textShowsChoices(true).map(c => c.value), bm.textShowsChoices(false, 'name').map(c => c.value)],
      [['name', 'own'], ['Room', 'Own text'], ['own'], ['own'], ['name', 'area', 'model', 'own']]);
    eq('freeTextNote: why, in the designer\'s words; nothing for own text or a device design',
      [bm.freeTextNote(true, 'name'), bm.freeTextNote(true, 'model'), bm.freeTextNote(true, undefined), bm.freeTextNote(false, 'name')],
      ['Device name comes from a device, and a free tile belongs to none. Choose Own text to fix this.',
        'Model comes from a device, and a free tile belongs to none. Choose Own text to fix this.', undefined, undefined]);
  }

  console.log('\ndesigner — a free tile: Add from a device');
  {
    const S = (state, attributes = {}) => ({ state, attributes });
    const E = (id, device, extra = {}) => [id, { entity_id: id, ...(device === undefined ? {} : { device_id: device }), platform: 'x', ...extra }];
    const base = {
      devices: {
        pc: { id: 'pc', name: 'Borðtölva', name_by_user: null, area_id: 'skrif' },
        lamp: { id: 'lamp', name: 'Gangur pera', area_id: null },
        btn: { id: 'btn', name: 'Hnappar', area_id: 'stofa' },
        odd: { id: 'odd', name: '<Ský> "úti" ☁️', area_id: null },
        ren: { id: 'ren', name: 'Verksmiðjunafn', name_by_user: 'Ármann', area_id: 'stofa' },
        off: { id: 'off', name: 'Óvirkt', area_id: null, disabled_by: 'user' },
      },
      areas: { skrif: { area_id: 'skrif', name: 'Skrifstofa' }, stofa: { area_id: 'stofa', name: 'Stofa' } },
      entities: Object.fromEntries([
        E('sensor.bordtolva_cpu_load', 'pc'), E('sensor.bordtolva_hiti_a', 'pc'), E('sensor.bordtolva_hiti_b', 'pc'),
        E('binary_sensor.bordtolva_running', 'pc'), E('sensor.bordtolva_uptime', 'pc', { entity_category: 'diagnostic' }),
        E('sensor.bordtolva_gone', 'pc'), E('sensor.bordtolva_off', 'pc', { disabled_by: 'user' }), E('sensor.bordtolva_falinn', 'pc', { hidden: true }),
        E('switch.bordtolva_vifta', 'pc'), E('sensor.bordtolva_texti', 'pc'), E('event.bordtolva_hnappur', 'pc'),
        E('light.gangur_pera', 'lamp'), E('button.hnappar_a', 'btn'), E('number.hnappar_b', 'btn'), E('sensor.sky_hiti', 'odd'),
        E('input_boolean.gestir', null), E('sensor.sol', undefined), E('sensor.ekki_til', null), E('sensor.horfinn', null),
      ]),
      states: {
        'sensor.bordtolva_cpu_load': S('17', { friendly_name: 'Borðtölva CPU load', unit_of_measurement: '%' }),
        'sensor.bordtolva_hiti_a': S('40', { friendly_name: 'Borðtölva Hiti' }),
        'sensor.bordtolva_hiti_b': S('41', { friendly_name: 'Borðtölva Hiti' }),
        'binary_sensor.bordtolva_running': S('on', { friendly_name: 'Borðtölva Running' }),
        'sensor.bordtolva_uptime': S('76', { friendly_name: 'Borðtölva Uptime' }),
        'sensor.bordtolva_off': S('1', { friendly_name: 'Borðtölva Off' }),
        'sensor.bordtolva_falinn': S('3', { friendly_name: 'Borðtölva Falinn' }),
        'switch.bordtolva_vifta': S('off', { friendly_name: 'Borðtölva Vifta' }),
        'sensor.bordtolva_texti': S('Linux', { friendly_name: 'Borðtölva Texti' }),
        'event.bordtolva_hnappur': S('2026-12-20T10:00:00Z', { friendly_name: 'Borðtölva Hnappur' }),
        'light.gangur_pera': S('on', { friendly_name: 'Gangur pera' }),
        'button.hnappar_a': S('unknown', { friendly_name: 'Hnappar A' }), 'number.hnappar_b': S('3', { friendly_name: 'Hnappar B' }),
        'sensor.sky_hiti': S('2', { friendly_name: '<Ský> "úti" ☁️ Hiti' }),
        'input_boolean.gestir': S('off', { friendly_name: 'Gestir' }),
        'sensor.sol': S('5', { friendly_name: 'Sól' }),
        'sensor.ekki_til': S('unavailable', { friendly_name: 'Ekki til' }),
        'sensor.yaml_hiti': S('3.5', { friendly_name: 'Úti hiti' }),
        'switch.yaml_rofi': S('on'),
        'sun.sun': S('above_horizon', { friendly_name: 'Sun' }),
      },
    };
    const push = (h, edit) => ({ ...h, states: { ...h.states, ...edit } });

    // The device list: every device in the registry, by its name (the user's first), area after it.
    const list = fd.allDevices(base);
    eq('allDevices: every device but a disabled one, by name (locale-aware), the user\'s name first, the area\'s name or none',
      list.devices.map(d => [d.id, d.name, d.area]),
      [['odd', '<Ský> "úti" ☁️', ''], ['ren', 'Ármann', 'Stofa'], ['pc', 'Borðtölva', 'Skrifstofa'], ['lamp', 'Gangur pera', ''], ['btn', 'Hnappar', 'Stofa']]);
    eq('…and entities on no device exist (a helper, a template sensor, one only in the states)', list.loose, true);
    eq('…a registry with none of those has no Not on a device group',
      fd.allDevices({ ...base, entities: Object.fromEntries(Object.entries(base.entities).filter(([, e]) => e.device_id)),
        states: Object.fromEntries(Object.entries(base.states).filter(([id]) => base.entities[id]?.device_id || id === 'sun.sun')) }).loose, false);
    eq('…no hass: nothing', [fd.allDevices(undefined).devices.length, fd.allDevices(undefined).loose], [0, false]);
    eq('the group\'s name', fd.NOT_ON_DEVICE, 'Not on a device');

    // What a device offers: its readings and its switches, named as Parts names a device's sensors.
    const pc = fd.addable(base, 'pc');
    eq('addable: the readings, primary by name then diagnostic, twins told apart; one with no state, a disabled one, an event are left out; a hidden one offered',
      pc.readings.map(r => [r.entityId, r.label, r.numeric, r.diagnostic, r.kind]),
      [['sensor.bordtolva_cpu_load', 'CPU load', true, false, 'value'], ['sensor.bordtolva_falinn', 'Falinn', true, false, 'value'],
        ['sensor.bordtolva_hiti_a', 'Hiti (a)', true, false, 'value'], ['sensor.bordtolva_hiti_b', 'Hiti (b)', true, false, 'value'],
        ['binary_sensor.bordtolva_running', 'Running', false, false, 'value'], ['sensor.bordtolva_texti', 'Texti', false, false, 'value'],
        ['sensor.bordtolva_uptime', 'Uptime', true, true, 'value']]);
    eq('…the switches, of the toggle domains only', pc.switches.map(s => [s.entityId, s.label, s.kind]), [['switch.bordtolva_vifta', 'Vifta', 'toggle']]);
    eq('…each with its whole entity id as its title', pc.readings.every(r => r.title === r.entityId) && pc.switches.every(s => s.title === s.entityId), true);
    eq('a light named as its device keeps the name', fd.addable(base, 'lamp').switches.map(s => s.label), ['Gangur pera']);
    eq('a device with only a button and a number: nothing offered', [fd.addable(base, 'btn').readings, fd.addable(base, 'btn').switches], [[], []]);
    eq('a name with <, quotes and emoji is kept as text, stripped as any device name', fd.addable(base, 'odd').readings.map(r => r.label), ['Hiti']);
    eq('Not on a device (null): by friendly name, the entity id when there is none; unavailable and other domains left out',
      [fd.addable(base, null).readings.map(r => [r.entityId, r.label]), fd.addable(base, null).switches.map(s => [s.entityId, s.label])],
      [[['sensor.sol', 'Sól'], ['sensor.yaml_hiti', 'Úti hiti']], [['input_boolean.gestir', 'Gestir'], ['switch.yaml_rofi', 'switch.yaml_rofi']]]);
    const twinLoose = { ...base, entities: {}, devices: {}, states: { 'sensor.a_hiti': S('1', { friendly_name: 'Hiti' }), 'sensor.b_hiti': S('2', { friendly_name: 'Hiti' }) } };
    eq('…twins on no device told apart the same way', fd.addable(twinLoose, null).readings.map(r => r.label), ['Hiti (a)', 'Hiti (b)']);
    eq('an unknown device: nothing', [fd.addable(base, 'nope').readings.length, fd.addable(base, 'nope').switches.length], [0, 0]);
    const twinSw = { ...base, entities: { ...base.entities, ...Object.fromEntries([E('switch.bordtolva_rofi_1', 'pc'), E('switch.bordtolva_rofi_2', 'pc')]) },
      states: push(base, { 'switch.bordtolva_rofi_1': S('on', { friendly_name: 'Borðtölva Rofi' }), 'switch.bordtolva_rofi_2': S('off', { friendly_name: 'Borðtölva Rofi' }) }).states };
    eq('two switches of one name are told apart as twin sensors are', fd.addable(twinSw, 'pc').switches.map(s => s.label), ['Rofi (1)', 'Rofi (2)', 'Vifta']);
    ok('sensorLabels is as it was (entityLabels with the reading domains)',
      JSON.stringify([...upl.sensorLabels({ name: 'Borðtölva', entities: [{ entity_id: 'sensor.bordtolva_x', domain: 'sensor', attributes: {} }, { entity_id: 'switch.bordtolva_y', domain: 'switch', attributes: {} }] }, {})])
        === JSON.stringify([['sensor.bordtolva_x', 'bordtolva_x']]));

    // Search: case and accent folded, as names are compared; by name or area.
    const rows = list.devices;
    eq('matchDevices: folded, as typed; by name or area; empty matches all; nothing matches nothing',
      [fd.matchDevices(rows, 'bord').map(d => d.id), fd.matchDevices(rows, 'BORÐ').map(d => d.id), fd.matchDevices(rows, 'arm').map(d => d.id),
        fd.matchDevices(rows, 'stofa').map(d => d.id), fd.matchDevices(rows, '').length, fd.matchDevices(rows, 'zzz'), fd.matchDevices(rows, 'ský úti').map(d => d.id)],
      [['pc'], ['pc'], ['ren'], ['ren', 'pc', 'btn'], 5, [], ['odd']]);
    ok('…the same array back for an empty search', fd.matchDevices(rows, '  ') === rows);
    const loose = fd.addable(base, null);
    eq('looseShown: an empty search, its own name, or one of its entities by name or id',
      [fd.looseShown(loose, ''), fd.looseShown(loose, 'not on'), fd.looseShown(loose, 'gest'), fd.looseShown(loose, 'yaml_rofi'), fd.looseShown(loose, 'zzz'),
        fd.looseShown({ readings: [], switches: [] }, '')],
      [true, true, true, true, false, false]);
    eq('the words', [fd.FIND_LABEL, fd.FIND_PLACEHOLDER, fd.NO_MATCH, fd.NOTHING_HERE, fd.FROM_HEADING, fd.BACK_LABEL, fd.WITH_DEVICE, fd.WITH_DEVICE_WHY],
      ['Find a device', 'Search devices…', 'No device matches.', 'Nothing on this device can be added to a tile.', 'Add from a device', '← All devices',
        'Include device name', 'Tick Add with name first.']);

    // Captions.
    const cpu = pc.readings[0];
    eq('captionText: the label; with the device name "<device> <label>"; on no device the label either way; never the device name twice',
      [fd.captionText(cpu, 'Borðtölva', false), fd.captionText(cpu, 'Borðtölva', true), fd.captionText(cpu, undefined, true),
        fd.captionText({ label: 'Gangur pera' }, 'Gangur pera', true)],
      ['CPU load', 'Borðtölva CPU load', 'CPU load', 'Gangur pera']);
    const freeRows = { name: 'F', free: true, root: { type: 'column', children: [{ type: 'text', text: 'F' }] } };
    const devRows = { name: 'D', applies_to: ['sensor'], root: { type: 'column', children: [{ type: 'text', source: 'name' }] } };
    eq('captionType: a free design\'s caption is a Text, any other a Label', [upl.captionType(freeRows), upl.captionType(devRows), upl.captionType(undefined)], ['text', 'badge', 'badge']);
    const c1 = { entityId: cpu.entityId, label: 'CPU load' };
    eq('sensorRow on a free design: the caption a Text (grow 1), then the value', upl.sensorRow(c1, freeRows),
      { type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'text', text: 'CPU load', style: { grow: 1 } }, { type: 'value', entity: cpu.entityId }] });
    eq('…a switch: the caption, then a toggle of its entity', upl.sensorRow({ entityId: 'switch.bordtolva_vifta', label: 'Vifta', kind: 'toggle' }, freeRows).children,
      [{ type: 'text', text: 'Vifta', style: { grow: 1 } }, { type: 'toggle', entity: 'switch.bordtolva_vifta' }]);
    ok('…on a device design, or with none, byte for byte the row as before',
      JSON.stringify(upl.sensorRow(c1, devRows)) === JSON.stringify({ type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'badge', text: 'CPU load', style: { grow: 1 } }, { type: 'value', entity: cpu.entityId }] })
      && JSON.stringify(upl.sensorRow(c1)) === JSON.stringify(upl.sensorRow(c1, devRows)));
    eq('sensorRows on a free design: Text captions', upl.sensorRows([c1, { entityId: 'sensor.bordtolva_hiti_a', label: 'Hiti (a)' }], freeRows).children.map(r => r.children[0].type), ['text', 'text']);
    ok('…on a device design byte for byte as before', JSON.stringify(upl.sensorRows([c1], devRows)) === JSON.stringify(upl.sensorRows([c1])));
    eq('sensorItems with the name on a free design: Text captions', upl.sensorItems([cpu], true, freeRows)[0].node.children[0].type, 'text');
    ok('…on a device design as before', JSON.stringify(upl.sensorItems([cpu], true, devRows)) === JSON.stringify(upl.sensorItems([cpu], true)));
    const validIn = (d, node) => { const r = bm.insertPart(d, 'root', d.root.children.length, node); return r.ok && dv.validateDesign(r.design).ok; };
    ok('every row added to a free design is valid: a reading and a switch, with and without the name',
      validIn(freeRows, upl.sensorRow(c1, freeRows)) && validIn(freeRows, upl.sensorRow({ entityId: 'light.gangur_pera', label: 'Pera', kind: 'toggle' }, freeRows))
      && validIn(freeRows, { type: 'value', entity: cpu.entityId }) && validIn(freeRows, { type: 'toggle', entity: 'input_boolean.gestir' }));

    // Parts items for a chosen device.
    const capOf = (e) => fd.captionText(e, 'Borðtölva', true);
    const items = fd.fromDeviceItems([cpu, pc.switches[0]], false, freeRows, capOf);
    eq('fromDeviceItems: one part per entity, its label and id; a reading a value, a switch a toggle',
      items.map(i => [i.id, i.label, i.group, i.node, i.named]),
      [['entity:sensor.bordtolva_cpu_load', 'CPU load', 'sensor', { type: 'value', entity: 'sensor.bordtolva_cpu_load' }, undefined],
        ['entity:switch.bordtolva_vifta', 'Vifta', 'sensor', { type: 'toggle', entity: 'switch.bordtolva_vifta' }, undefined]]);
    const named = fd.fromDeviceItems([cpu, pc.switches[0]], true, freeRows, capOf);
    eq('…with the name: the row, captioned as captionText says, and the entity named on the item (a switch with its kind)',
      named.map(i => [i.node.children[0], i.named]),
      [[{ type: 'text', text: 'Borðtölva CPU load', style: { grow: 1 } }, { entityId: 'sensor.bordtolva_cpu_load', label: 'Borðtölva CPU load' }],
        [{ type: 'text', text: 'Borðtölva Vifta', style: { grow: 1 } }, { entityId: 'switch.bordtolva_vifta', label: 'Borðtölva Vifta', kind: 'toggle' }]]);
    ok('…fresh nodes each call', fd.fromDeviceItems([cpu], false, freeRows, capOf)[0].node !== fd.fromDeviceItems([cpu], false, freeRows, capOf)[0].node);

    // On a canvas: the caption a Text on a free design; a switch keeps its own size.
    const fcv = upl.starterFree('Veggur', 'canvas');
    const p1 = cm.placeSensorParts(fcv, [c1]);
    ok('placeSensorParts on a free canvas: a Text caption 8 × 1 at column 1 and the value 4 × 1 at column 9, on the first free row',
      p1.ok && JSON.stringify(p1.design.root.children.slice(1)) === JSON.stringify([{ type: 'text', text: 'CPU load', at: { x: 1, y: 2, w: 8, h: 1 } }, { type: 'value', entity: cpu.entityId, at: { x: 9, y: 2, w: 4, h: 1 } }])
      && dv.validateDesign(p1.design).ok, JSON.stringify(p1));
    const sw = { entityId: 'switch.bordtolva_vifta', label: 'Vifta', kind: 'toggle' };
    const p2 = cm.placeSensorParts(fcv, [sw]);
    ok('…a switch: its caption 8 × 1 and the switch at its own size, 3 × 2, at column 9; the row two high',
      p2.ok && JSON.stringify(p2.design.root.children.slice(1)) === JSON.stringify([{ type: 'text', text: 'Vifta', at: { x: 1, y: 2, w: 8, h: 1 } }, { type: 'toggle', entity: sw.entityId, at: { x: 9, y: 2, w: 3, h: 2 } }])
      && dv.validateDesign(p2.design).ok, JSON.stringify(p2));
    const p3 = cm.placeSensorParts(p2.design, [c1]);
    ok('…the next one under it, on row 4', p3.ok && p3.design.root.children.at(-1).at.y === 4, JSON.stringify(p3.design?.root.children.at(-1)));
    eq('…at a given row: the switch\'s two rows must be free', [cm.placeSensorParts(fcv, [sw], 47).ok, cm.placeSensorParts(fcv, [sw], 48).reason], [true, cm.PAST_EDGE]);
    eq('pairSize: a reading\'s pair 12 × 1, a switch\'s 12 × 2', [cm.pairSize(), cm.pairSize('value'), cm.pairSize('toggle')], [{ w: 12, h: 1 }, { w: 12, h: 1 }, { w: 12, h: 2 }]);
    const dcv = { name: 'C', root: upl.starterCanvas({ device: ['online'], channel: ['state'], maxChannels: 1 }) };
    ok('…on a device canvas the caption is a Label, as before', cm.placeSensorParts(dcv, [c1]).design.root.children.at(-2).type === 'badge');

    // The cache: a state push rebuilds nothing.
    const rc = fd.createRegistryCache();
    const l0 = rc.list(base);
    const a0 = rc.addable(base, 'pc');
    const p = push(base, { 'sensor.bordtolva_cpu_load': S('40', { friendly_name: 'Borðtölva CPU load', unit_of_measurement: '%' }) });
    ok('createRegistryCache: a push changing a reading returns the same list and the same entities', rc.list(p) === l0 && rc.addable(p, 'pc') === a0);
    const p2s = push(p, { 'sensor.bordtolva_gone': S('1', { friendly_name: 'Borðtölva Gone' }) });
    const a1 = rc.addable(p2s, 'pc');
    ok('…a sensor gaining a state: a new entity list, the same device list', a1 !== a0 && a1.readings.some(r => r.entityId === 'sensor.bordtolva_gone') && rc.list(p2s).devices === l0.devices);
    const p3s = push(p2s, { 'sensor.nyr': S('1', { friendly_name: 'Nýr' }) });
    ok('…a new entity on no device: the same device array', rc.list(p3s).devices === l0.devices);
    ok('…a new device registry: a new list', rc.list({ ...p3s, devices: { ...p3s.devices, nyr: { id: 'nyr', name: 'Nýtt' } } }).devices !== l0.devices);
    eq('names: what Parts calls each entity; an unknown one by its id',
      [...rc.names(base, ['sensor.bordtolva_hiti_a', 'switch.bordtolva_vifta', 'input_boolean.gestir', 'sensor.yaml_hiti', 'sensor.engin'])],
      [['sensor.bordtolva_hiti_a', 'Hiti (a)'], ['switch.bordtolva_vifta', 'Vifta'], ['input_boolean.gestir', 'Gestir'], ['sensor.yaml_hiti', 'Úti hiti'], ['sensor.engin', 'sensor.engin']]);
    eq('ownerOf: the device an entity is on, null for none', [rc.ownerOf(base, 'switch.bordtolva_vifta'), rc.ownerOf(base, 'input_boolean.gestir'), rc.ownerOf(base, 'sensor.yaml_hiti'), rc.ownerOf(base, 'sensor.engin')],
      ['pc', null, null, null]);
    eq('deviceName: the name the list shows; none for no device', [rc.deviceName(base, 'ren'), rc.deviceName(base, null), rc.deviceName(base, 'nope')], ['Ármann', undefined, undefined]);

    // Many devices, one with 60 entities.
    const big = { devices: {}, entities: {}, areas: {}, states: {} };
    for (let i = 0; i < 300; i++) big.devices[`d${i}`] = { id: `d${i}`, name: `Tæki ${String(i).padStart(3, '0')}`, area_id: null };
    for (let i = 0; i < 60; i++) {
      const id = `sensor.taeki_000_m${i}`;
      big.entities[id] = { entity_id: id, device_id: 'd0' }; big.states[id] = S(String(i), { friendly_name: `Tæki 000 Mæling ${String(i).padStart(2, '0')}` });
    }
    const rcb = fd.createRegistryCache();
    const t0 = Date.now();
    const bl = rcb.list(big), ba = rcb.addable(big, 'd0');
    eq('300 devices listed, one with 60 readings', [bl.devices.length, ba.readings.length, ba.readings[0].label], [300, 60, 'Mæling 00']);
    ok('…worked out quickly (under 200 ms here)', Date.now() - t0 < 200, String(Date.now() - t0));
    const bp = { ...big, states: { ...big.states, 'sensor.taeki_000_m1': S('99', { friendly_name: 'Tæki 000 Mæling 01' }) } };
    ok('…a push: the same objects', rcb.list(bp) === bl && rcb.addable(bp, 'd0') === ba);
    eq('…search narrows as typed', [fd.matchDevices(bl.devices, 'taeki 29').length, fd.matchDevices(bl.devices, 'tæki 299').map(d => d.id)], [13, ['d299']]);
  }

  console.log('\ndesigner — a free tile: buttons, sliders and a stepper from a device');
  {
    const pm = req(join(process.cwd(), OUT, 'designer-ui', 'panel-model.js'));
    const S = (state, attributes = {}) => ({ state, attributes });
    const E = (id, device) => [id, { entity_id: id, device_id: device ?? null, platform: 'x' }];
    const ctl = {
      devices: { st: { id: 'st', name: 'Stofa', area_id: 'stofa' } },
      areas: { stofa: { area_id: 'stofa', name: 'Stofa' } },
      entities: Object.fromEntries([
        E('light.stofa_loftljos', 'st'), E('light.stofa_pera', 'st'), E('light.stofa_hvit', 'st'), E('fan.stofa_vifta', 'st'),
        E('fan.stofa_blasari', 'st'), E('climate.stofa_ofn', 'st'), E('scene.stofa_kvold', 'st'), E('script.stofa_timi', 'st'),
        E('switch.stofa_rofi', 'st'), E('sensor.stofa_hiti', 'st'), E('scene.gone', 'st'),
        E('scene.kvold_laus', null), E('script.laus', null),
      ]),
      states: {
        'light.stofa_loftljos': S('on', { friendly_name: 'Stofa Loftljós', brightness: 120, supported_color_modes: ['rgbw'], color_mode: 'rgbw', effect_list: ['Regnbogi', 'Kerti'] }),
        'light.stofa_pera': S('off', { friendly_name: 'Stofa Pera', supported_color_modes: ['onoff'] }),
        'light.stofa_hvit': S('on', { friendly_name: 'Stofa Hvít', supported_color_modes: ['color_temp'], color_temp_kelvin: 3000 }),
        'fan.stofa_vifta': S('on', { friendly_name: 'Stofa Vifta', percentage: 33, percentage_step: 33.333333333333336, supported_features: 1 }),
        'fan.stofa_blasari': S('off', { friendly_name: 'Stofa Blásari', supported_features: 0 }),
        'climate.stofa_ofn': S('heat', { friendly_name: 'Stofa Ofn', temperature: 21 }),
        'scene.stofa_kvold': S('unknown', { friendly_name: 'Stofa Kvöld' }),
        'script.stofa_timi': S('off', { friendly_name: 'Stofa Tími' }),
        'switch.stofa_rofi': S('unavailable', { friendly_name: 'Stofa Rofi' }),
        'sensor.stofa_hiti': S('21', { friendly_name: 'Stofa Hiti' }),
        'scene.gone': S('unavailable', { friendly_name: 'Stofa Farin' }),
        'scene.kvold_laus': S('2026-12-31T20:00:00Z', { friendly_name: 'Áramót' }),
        'script.laus': S('off', { friendly_name: 'Gestahamur' }),
      },
    };
    const a = fd.addable(ctl, 'st');
    eq('addable: Buttons — every entity a button presses, by name; a scene that was never run (unknown) offered, an unavailable one not',
      a.buttons.map(e => [e.entityId, e.label, e.kind]),
      [['fan.stofa_blasari', 'Blásari', 'button'], ['light.stofa_hvit', 'Hvít', 'button'], ['scene.stofa_kvold', 'Kvöld', 'button'],
        ['light.stofa_loftljos', 'Loftljós', 'button'], ['climate.stofa_ofn', 'Ofn', 'button'], ['light.stofa_pera', 'Pera', 'button'],
        ['script.stofa_timi', 'Tími', 'button'], ['fan.stofa_vifta', 'Vifta', 'button']]);
    eq('…Thermostats: the climate entities', a.thermostats.map(e => [e.entityId, e.label, e.kind]), [['climate.stofa_ofn', 'Ofn', 'stepper']]);
    eq('…Sliders: per light what it can take, per fan with speeds its speed; grouped by entity in the lists\' order',
      a.sliders.map(e => [e.entityId, e.of, e.label, e.sets]),
      [['light.stofa_hvit', 'brightness', 'Hvít', 'Brightness'], ['light.stofa_hvit', 'color_temp', 'Hvít', 'Warm–cool'],
        ['light.stofa_loftljos', 'brightness', 'Loftljós', 'Brightness'], ['light.stofa_loftljos', 'hue', 'Loftljós', 'Colour'],
        ['light.stofa_loftljos', 'saturation', 'Loftljós', 'Saturation'], ['light.stofa_loftljos', 'white', 'Loftljós', 'White'],
        ['fan.stofa_vifta', 'speed', 'Vifta', 'Speed']]);
    ok('…a light with no white scale has no Warm–cool; an on / off light and a fan without speeds no slider at all',
      !a.sliders.some(e => e.entityId === 'light.stofa_loftljos' && e.of === 'color_temp')
      && !a.sliders.some(e => e.entityId === 'light.stofa_pera' || e.entityId === 'fan.stofa_blasari'));
    eq('…the readings and switches are as they were', [a.readings.map(e => e.entityId), a.switches.map(e => e.entityId)],
      [['sensor.stofa_hiti'], ['fan.stofa_blasari', 'light.stofa_hvit', 'light.stofa_loftljos', 'light.stofa_pera', 'fan.stofa_vifta']]);
    eq('…the same predicates as the card and the panel\'s Sets', a.sliders.filter(e => e.entityId === 'light.stofa_loftljos').map(e => e.of),
      pm.sliderSets('light.stofa_loftljos', ctl.states).map(o => o.value));
    const loose = fd.addable(ctl, null);
    eq('Not on a device: scenes and scripts on no device are buttons', loose.buttons.map(e => [e.entityId, e.label]),
      [['scene.kvold_laus', 'Áramót'], ['script.laus', 'Gestahamur']]);
    ok('…and make the group shown', fd.allDevices(ctl).loose && fd.looseShown(loose, 'áramót') && fd.looseShown({ readings: [], switches: [] }, '') === false);
    eq('a device with nothing of any kind: every list empty', Object.values(fd.addable({ ...ctl, states: {} }, 'st')).map(l => l.length), [0, 0, 0, 0, 0]);
    eq('the headings', [fd.BUTTONS_HEADING, fd.SLIDERS_HEADING, fd.THERMOSTATS_HEADING], ['Buttons', 'Sliders', 'Thermostats']);

    // The parts: one item, one part.
    const freeD = { name: 'F', free: true, root: { type: 'column', children: [{ type: 'text', text: 'F' }] } };
    const cap = (e) => fd.captionText(e, 'Stofa', false);
    const cap2 = (e) => fd.captionText(e, 'Stofa', true);
    const btn = fd.controlItems(a.buttons, false, freeD, cap);
    eq('controlItems: a button of its entity, dim on a light that dims; a fan\'s cycle offered, not set; ids of their own',
      btn.map(i => [i.id, i.label, i.node]),
      [['button:fan.stofa_blasari', 'Blásari', { type: 'button', entity: 'fan.stofa_blasari' }],
        ['button:light.stofa_hvit', 'Hvít', { type: 'button', entity: 'light.stofa_hvit', dim: true }],
        ['button:scene.stofa_kvold', 'Kvöld', { type: 'button', entity: 'scene.stofa_kvold' }],
        ['button:light.stofa_loftljos', 'Loftljós', { type: 'button', entity: 'light.stofa_loftljos', dim: true }],
        ['button:climate.stofa_ofn', 'Ofn', { type: 'button', entity: 'climate.stofa_ofn' }],
        ['button:light.stofa_pera', 'Pera', { type: 'button', entity: 'light.stofa_pera' }],
        ['button:script.stofa_timi', 'Tími', { type: 'button', entity: 'script.stofa_timi' }],
        ['button:fan.stofa_vifta', 'Vifta', { type: 'button', entity: 'fan.stofa_vifta' }]]);
    ok('…Add with name changes nothing for a button or a stepper (they show their name)',
      JSON.stringify(fd.controlItems(a.buttons, true, freeD, cap2)) === JSON.stringify(btn)
      && JSON.stringify(fd.controlItems(a.thermostats, true, freeD, cap2)) === JSON.stringify(fd.controlItems(a.thermostats, false, freeD, cap)));
    eq('…a stepper', fd.controlItems(a.thermostats, false, freeD, cap).map(i => [i.id, i.label, i.node]),
      [['stepper:climate.stofa_ofn', 'Ofn', { type: 'stepper', entity: 'climate.stofa_ofn' }]]);
    const sl = fd.controlItems(a.sliders, false, freeD, cap);
    eq('…a slider: of what it sets, grown, labelled "<entity> · <sets>", no name without Add with name',
      sl.slice(0, 2).map(i => [i.id, i.label, i.node]),
      [['slider:brightness:light.stofa_hvit', 'Hvít · Brightness', { type: 'slider', entity: 'light.stofa_hvit', of: 'brightness', style: { grow: 1 } }],
        ['slider:color_temp:light.stofa_hvit', 'Hvít · Warm–cool', { type: 'slider', entity: 'light.stofa_hvit', of: 'color_temp', style: { grow: 1 } }]]);
    eq('…with Add with name its own caption as name; with Include device name captionText\'s',
      [fd.controlItems(a.sliders, true, freeD, cap)[0].node, fd.controlItems(a.sliders, true, freeD, cap2)[0].node],
      [{ type: 'slider', entity: 'light.stofa_hvit', of: 'brightness', name: 'Hvít', style: { grow: 1 } }, { type: 'slider', entity: 'light.stofa_hvit', of: 'brightness', name: 'Stofa Hvít', style: { grow: 1 } }]);
    ok('…no item is a row or carries a name to place as a pair', [...btn, ...sl].every(i => !i.named && i.node.type !== 'row'));
    ok('…fresh nodes each call', fd.controlItems(a.buttons, false, freeD, cap)[0].node !== btn[0].node);
    const validIn = (d, node) => { const r = bm.insertPart(d, 'root', d.root.children.length, node); return r.ok && dv.validateDesign(r.design).ok; };
    ok('every one is valid on a free design, and refused on a device design',
      [...btn, ...sl, ...fd.controlItems(a.thermostats, true, freeD, cap2), ...fd.controlItems(a.sliders, true, freeD, cap2)].every(i => validIn(freeD, i.node))
      && !validIn({ name: 'D', root: { type: 'column', children: [{ type: 'text', source: 'name' }] } }, btn[0].node));

    // Reads on a free design.
    eq('readsListFor: a button its device\'s buttons, a stepper its thermostats, a slider its lights and fans that take a slider (once each)',
      [fd.readsListFor(a, 'button').map(e => e.entityId).length, fd.readsListFor(a, 'stepper').map(e => e.entityId), fd.readsListFor(a, 'slider').map(e => e.entityId)],
      [8, ['climate.stofa_ofn'], ['light.stofa_hvit', 'light.stofa_loftljos', 'fan.stofa_vifta']]);
    ok('…the same array for the same lists', fd.readsListFor(a, 'slider') === fd.readsListFor(a, 'slider'));

    // The cache.
    const rc = fd.createRegistryCache();
    const c0 = rc.addable(ctl, 'st');
    const pushed = { ...ctl, states: { ...ctl.states, 'light.stofa_loftljos': S('on', { ...ctl.states['light.stofa_loftljos'].attributes, brightness: 40 }), 'climate.stofa_ofn': S('heat', { friendly_name: 'Stofa Ofn', temperature: 22 }) } };
    ok('createRegistryCache: a push that changes none of the lists returns the same objects', rc.addable(pushed, 'st') === c0);
    const lost = { ...pushed, states: { ...pushed.states, 'light.stofa_hvit': S('on', { friendly_name: 'Stofa Hvít', supported_color_modes: ['brightness'] }) } };
    const c1 = rc.addable(lost, 'st');
    ok('…a light losing its white scale: new lists, the warm–cool slider gone', c1 !== c0 && !c1.sliders.some(e => e.of === 'color_temp'));

    // Sizes on a free canvas, and the narrow-tile advice.
    eq('DEFAULT_SIZE: a button 4 × 3, a stepper 12 × 4 (a slider stays 12 × 2)',
      [cm.DEFAULT_SIZE.button, cm.DEFAULT_SIZE.stepper, cm.DEFAULT_SIZE.slider], [{ w: 4, h: 3 }, { w: 12, h: 4 }, { w: 12, h: 2 }]);
    const fcv = (children) => ({ name: 'F', free: true, root: { type: 'canvas', children } });
    const at = (x, y, w, h) => ({ x, y, w, h });
    ok('tooSmallLine: a 4 × 3 button on a 150 px tile is 31 px high: no line',
      cm.tooSmallLine(fcv([{ type: 'button', entity: 'light.stofa_pera', at: at(1, 1, 4, 3) }]), 'root.children.0') === undefined);
    eq('…a button 2 high is judged as a switch is: by its box, 20 px',
      cm.tooSmallLine(fcv([{ type: 'button', entity: 'light.stofa_pera', at: at(1, 1, 4, 2) }]), 'root.children.0'), 'On a tile this narrow, Button is 20 px high: hard to press.');
    eq('…a stepper 2 high: its − and + as drawn, 80 % of the box inside its inset and border', cm.tooSmallLine(fcv([{ type: 'stepper', entity: 'climate.stofa_ofn', at: at(1, 1, 12, 2) }]), 'root.children.0'),
      'On a tile this narrow, Stepper is 13 px high: hard to press.');
    ok('…at 280 px a 4 × 2 button is 42 px: no line', cm.tooSmallLine(fcv([{ type: 'button', entity: 'light.stofa_pera', at: at(1, 1, 4, 2) }]), 'root.children.0', { tileWidth: 280 }) === undefined);

    // No bare items on a free tile.
    ok('paletteFor on a free design: no bare Button, Slider or Stepper', !upl.paletteFor({ device: [], channel: [], maxChannels: 0 }, { free: true })
      .some(i => ['button', 'slider', 'stepper'].includes(i.node.type)));

    // Settings choices.
    eq('effectChoices: None, then the light\'s effects; none without an effect list; the current one kept',
      [fd.effectChoices(ctl.states['light.stofa_loftljos']).map(o => [o.value, o.label]), fd.effectChoices(ctl.states['light.stofa_pera']), fd.effectChoices(ctl.states['light.stofa_pera'], 'Gamalt').map(o => o.value)],
      [[['', 'None'], ['Regnbogi', 'Regnbogi'], ['Kerti', 'Kerti']], [], ['', 'Gamalt']]);
    eq('scriptDataText: a script button\'s data as a line, nothing without', [fd.scriptDataText({ hours: 1, hljod: 'lagt', kalt: true }), fd.scriptDataText(undefined), fd.scriptDataText({})],
      ['hours = 1, hljod = lagt, kalt = true', undefined, undefined]);
    eq('cycleOffered: a fan with speeds, or one that already cycles', [fd.cycleOffered(ctl.states['fan.stofa_vifta']), fd.cycleOffered(ctl.states['fan.stofa_blasari']), fd.cycleOffered(ctl.states['fan.stofa_blasari'], true)],
      [true, false, true]);
    eq('setsPatch: what a slider sets; a Min or Max dropped when it stops being a brightness slider',
      [pm.setsPatch({ type: 'slider', entity: 'light.x', of: 'brightness', min: 10 }, 'hue'), pm.setsPatch({ type: 'slider', entity: 'light.x', of: 'hue' }, 'brightness'),
        pm.setsPatch({ type: 'slider', entity: 'light.x', of: 'brightness', max: 80 }, 'brightness')],
      [{ of: 'hue', min: undefined }, { of: 'brightness' }, { of: 'brightness' }]);
    eq('the outline names them', [bm.nodeLabel({ type: 'button', entity: 'light.stofa_loftljos' }, new Map([['light.stofa_loftljos', 'Loftljós']])),
      bm.nodeLabel({ type: 'slider', entity: 'light.stofa_loftljos', of: 'brightness' }, new Map([['light.stofa_loftljos', 'Loftljós']])),
      bm.nodeLabel({ type: 'slider', entity: 'light.stofa_loftljos', of: 'saturation' }, new Map([['light.stofa_loftljos', 'Loftljós']])),
      bm.nodeLabel({ type: 'stepper', entity: 'climate.stofa_ofn' }, new Map([['climate.stofa_ofn', 'Ofn']]))],
      ['Loftljós button', 'Loftljós brightness slider', 'Loftljós saturation slider', 'Ofn stepper']);

    // A slider's Reads to an entity that cannot take what it sets, or its Min / Max.
    const sl20 = { type: 'slider', entity: 'light.stofa_loftljos', of: 'brightness', min: 20, max: 90 };
    eq('sliderReadsPatch: a brightness slider with Min and Max moved to a fan sets its speed and drops Min and Max in the same patch',
      pm.sliderReadsPatch('fan.stofa_vifta', ctl.states, 'brightness', sl20), { entity: 'fan.stofa_vifta', of: 'speed', min: undefined, max: undefined });
    eq('…moved to another light that dims: brightness, Min and Max kept', pm.sliderReadsPatch('light.stofa_hvit', ctl.states, 'brightness', sl20), { entity: 'light.stofa_hvit', of: 'brightness' });
    eq('…a colour slider moved to a light with no hue: its first (brightness)', pm.sliderReadsPatch('light.stofa_hvit', ctl.states, 'hue', { type: 'slider', entity: 'light.stofa_loftljos', of: 'hue' }),
      { entity: 'light.stofa_hvit', of: 'brightness' });
    {
      const d = { name: 'F', free: true, root: { type: 'column', children: [sl20] } };
      const r = um.updateNode(d, 'root.children.0', pm.sliderReadsPatch('fan.stofa_vifta', ctl.states, 'brightness', sl20));
      ok('…and the validator takes it', r.ok && dv.validateDesign(r.design).ok && !('min' in r.design.root.children[0]), JSON.stringify(r));
    }

    // Add with name never makes a slider name the validator refuses.
    {
      const long = { entityId: 'light.stofa_loftljos', label: 'Loftljós vinstri megin', kind: 'slider', of: 'brightness', sets: 'Brightness', title: 'light.stofa_loftljos' };
      const capL = (e) => fd.captionText(e, 'Shelly Pro Dimmer 2PM Stofa loftljós vinstri hlið', true);
      const it = fd.controlItems([long], true, freeD, capL)[0];
      const full = capL(long);
      ok('controlItems: a caption past 60 characters is cut to 60 on a word, no trailing space, and the slider is valid',
        full.length > 60 && it.node.name.length <= 60 && !/\s$/.test(it.node.name) && full.startsWith(it.node.name) && /\s/.test(full[it.node.name.length]) && validIn(freeD, it.node),
        JSON.stringify([full, it.node.name]));
      eq('capName: a name of 60 or fewer as it is; one word past 60 cut at 60', [fd.capName('Stofa'), fd.capName('x'.repeat(70)).length], ['Stofa', 60]);
    }

    // Effect and Dim on hold on one button: each choice takes the other off.
    eq('effectPatch: an effect on a button that dims turns Dim on hold off in the same patch, and says so',
      pm.effectPatch({ type: 'button', entity: 'light.stofa_loftljos', dim: true }, 'Kerti'),
      { patch: { effect: 'Kerti', dim: undefined }, say: pm.EFFECT_UNDIMS });
    eq('…None, or a button that does not dim: the effect alone, nothing said',
      [pm.effectPatch({ type: 'button', entity: 'light.stofa_loftljos', dim: true }, ''), pm.effectPatch({ type: 'button', entity: 'light.stofa_loftljos' }, 'Kerti')],
      [{ patch: { effect: undefined } }, { patch: { effect: 'Kerti' } }]);
    eq('dimPatch: Dim on hold on clears an effect, and says so; off, or no effect, alone',
      [pm.dimPatch({ type: 'button', entity: 'light.stofa_loftljos', effect: 'Kerti' }, true), pm.dimPatch({ type: 'button', entity: 'light.stofa_loftljos', dim: true }, false),
        pm.dimPatch({ type: 'button', entity: 'light.stofa_loftljos' }, true)],
      [{ patch: { dim: true, effect: undefined }, say: pm.DIM_CLEARS_EFFECT }, { patch: { dim: undefined } }, { patch: { dim: true } }]);
    ok('…both results validate', [pm.effectPatch({ type: 'button', entity: 'light.stofa_loftljos', dim: true }, 'Kerti'), pm.dimPatch({ type: 'button', entity: 'light.stofa_loftljos', effect: 'Kerti' }, true)]
      .every(r => { const n = { type: 'button', entity: 'light.stofa_loftljos', dim: true, effect: 'Kerti', ...r.patch }; for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k]; return dv.validateDesign({ name: 'F', free: true, root: { type: 'column', children: [n] } }).ok; }));

    // A button's Reads to another entity drops what that entity cannot take.
    eq('buttonReadsPatch: to a light without that effect the effect goes; to a light that does not dim Dim on hold goes; Look stays',
      [pm.buttonReadsPatch({ type: 'button', entity: 'light.stofa_loftljos', effect: 'Kerti', look: 'heat' }, 'light.stofa_hvit', ctl.states),
        pm.buttonReadsPatch({ type: 'button', entity: 'light.stofa_loftljos', dim: true }, 'light.stofa_pera', ctl.states),
        pm.buttonReadsPatch({ type: 'button', entity: 'light.stofa_loftljos', dim: true, effect: 'Kerti' }, 'light.stofa_loftljos', ctl.states),
        pm.buttonReadsPatch({ type: 'button', entity: 'fan.stofa_vifta', cycle: true, look: 'heat' }, 'switch.stofa_rofi', ctl.states)],
      [{ entity: 'light.stofa_hvit', effect: undefined }, { entity: 'light.stofa_pera', dim: undefined }, { entity: 'light.stofa_loftljos' },
        { entity: 'switch.stofa_rofi', cycle: undefined }]);

    // The narrow-tile advice on a stepper: its − and + as drawn, named by its entity.
    const names = new Map([['climate.stofa_ofn', 'Ofn']]);
    eq('tooSmallLine: a 12 × 3 stepper on a 150 px tile: its − and + are 21 px high, named "Ofn stepper"',
      cm.tooSmallLine(fcv([{ type: 'stepper', entity: 'climate.stofa_ofn', at: at(1, 1, 12, 3) }]), 'root.children.0', { names }), 'On a tile this narrow, Ofn stepper is 21 px high: hard to press.');
    ok('…a 12 × 4 stepper: 30 px, no line', cm.tooSmallLine(fcv([{ type: 'stepper', entity: 'climate.stofa_ofn', at: at(1, 1, 12, 4) }]), 'root.children.0', { names }) === undefined);
    eq('sizeOf on a free canvas: a slider 12 × 3 and a stepper 12 × 4 (a device design\'s slider 12 × 2)',
      [cm.sizeOf({ type: 'slider', entity: 'light.x', of: 'brightness' }, fcv([])), cm.sizeOf({ type: 'stepper', entity: 'climate.x' }, fcv([])),
        cm.sizeOf({ type: 'slider', role: 'brightness' }, { name: 'D', root: { type: 'canvas', children: [] } })],
      [{ w: 12, h: 3 }, { w: 12, h: 4 }, { w: 12, h: 2 }]);
    ok('…a new 12 × 3 slider on a 150 px free tile: no line', cm.tooSmallLine(fcv([{ type: 'slider', entity: 'light.x', of: 'brightness', at: at(1, 1, 12, 3) }]), 'root.children.0') === undefined);

    // Twins: each list is named on its own.
    {
      const tw = {
        devices: { ho: { id: 'ho', name: 'Herbergi', area_id: null } },
        entities: Object.fromEntries([E('switch.herbergi_ofn', 'ho'), E('climate.herbergi_ofn', 'ho'), E('scene.herbergi_ofn', 'ho')]),
        states: { 'switch.herbergi_ofn': S('on', { friendly_name: 'Herbergi Ofn' }), 'climate.herbergi_ofn': S('heat', { friendly_name: 'Herbergi Ofn', temperature: 21 }),
          'scene.herbergi_ofn': S('unknown', { friendly_name: 'Herbergi Ofn' }) },
      };
      const t = fd.addable(tw, 'ho');
      eq('a switch, a climate and a scene of one name: Switches says "Ofn", Thermostats "Ofn"; Buttons tells the three apart',
        [t.switches.map(e => e.label), t.thermostats.map(e => e.label), t.buttons.map(e => e.label).sort()],
        [['Ofn'], ['Ofn'], ['Ofn (climate)', 'Ofn (scene)', 'Ofn (switch)']]);
      eq('…the outline names the switch and the thermostat as their lists do', [...fd.createRegistryCache().names(tw, ['switch.herbergi_ofn', 'climate.herbergi_ofn'])],
        [['switch.herbergi_ofn', 'Ofn'], ['climate.herbergi_ofn', 'Ofn']]);
    }

    // A thermostat with no single setpoint is not a stepper.
    {
      const th = { ...ctl, states: { ...ctl.states,
        'climate.stofa_ofn': S('heat_cool', { friendly_name: 'Stofa Ofn', temperature: null, target_temp_low: 19, target_temp_high: 24, supported_features: 2 }) } };
      const t = fd.addable(th, 'st');
      ok('a thermostat in heat_cool with only a low and a high: not under Thermostats (still a button)', t.thermostats.length === 0 && t.buttons.some(e => e.entityId === 'climate.stofa_ofn'));
      const none = { ...ctl, states: { ...ctl.states, 'climate.stofa_ofn': S('off', { friendly_name: 'Stofa Ofn', supported_features: 0 }) } };
      ok('…one with no temperature support: not either', fd.addable(none, 'st').thermostats.length === 0);
      const off = { ...ctl, states: { ...ctl.states, 'climate.stofa_ofn': S('off', { friendly_name: 'Stofa Ofn', temperature: null, supported_features: 1 }) } };
      ok('…one that is off but takes a single setpoint (supported_features 1): offered', fd.addable(off, 'st').thermostats.length === 1);
    }
  }

  // ── house info in the designer (house-info-parts.ts) ──
  {
    // Every item of the card's vocabulary has a name and a heading here.
    const grouped = hip.INFO_GROUPS.flatMap(g => g.keys);
    eq('every INFO_KEYS item has an English name', dv.INFO_KEYS.filter(k => typeof hip.INFO_NAMES[k] !== 'string' || !hip.INFO_NAMES[k]), []);
    eq('every INFO_KEYS item is under exactly one heading, and nothing else is', [dv.INFO_KEYS.filter(k => grouped.filter(g => g === k).length !== 1), grouped.filter(k => !dv.INFO_KEYS.includes(k))], [[], []]);
    eq('no name for anything not in INFO_KEYS', Object.keys(hip.INFO_NAMES).filter(k => !dv.INFO_KEYS.includes(k)), []);
    eq('the headings: House, then System', hip.INFO_GROUPS.map(g => [g.id, g.label, g.keys.length]), [['house', 'House', 10], ['system', 'System', 7]]);
    eq('the items read as problems carry alert', [...hip.INFO_ALERT_KEYS].sort(),
      ['alerts', 'attention', 'locks_unlocked', 'low_battery', 'offline', 'openings_open', 'updates']);
    eq('infoPart: a value reading the item; alert on a problem item only',
      [hip.infoPart('lights_on'), hip.infoPart('offline')], [{ type: 'value', info: 'lights_on' }, { type: 'value', info: 'offline', alert: true }]);
    const free = { name: 'Yfirlit', free: true, root: { type: 'column', children: [] } };
    const items = hip.infoItems(false, free);
    eq('infoItems: every item once, in heading order, ids info:<key>, group info, the part as node',
      [items.map(i => i.id.slice(5)), items.every(i => i.group === 'info' && !i.named), items[0].label, items[0].node], [grouped, true, 'Lights on', { type: 'value', info: 'lights_on' }]);
    const named = hip.infoItems(true, free);
    const lo = named.find(i => i.id === 'info:locks_unlocked');
    eq('…with Add with name: the row, captioned by a Text with the item\'s name, and named with the part',
      [lo.node, lo.named], [{ type: 'row', style: { align: 'center', gap: 8 }, children: [{ type: 'text', text: 'Locks unlocked', style: { grow: 1 } }, { type: 'value', info: 'locks_unlocked', alert: true }] },
        { entityId: '', label: 'Locks unlocked', part: { type: 'value', info: 'locks_unlocked', alert: true } }]);
    ok('…each part valid on a free design (alone and as the row)', [...items, ...named].every(i => dv.validateDesign({ ...free, root: { type: 'column', children: [i.node] } }).ok));
    ok('…fresh nodes each call', hip.infoItems(false, free)[0].node !== items[0].node);
    // The canvas pair through placeSensorParts.
    const fcv = { name: 'V', free: true, root: { type: 'canvas', children: [] } };
    const pr = cm.placeSensorParts(fcv, [lo.named]);
    eq('placeSensorParts with a house info item: a Text 8 × 1 and the item\'s value 4 × 1 on one row',
      pr.ok && pr.design.root.children, [{ type: 'text', text: 'Locks unlocked', at: { x: 1, y: 1, w: 8, h: 1 } }, { type: 'value', info: 'locks_unlocked', alert: true, at: { x: 9, y: 1, w: 4, h: 1 } }]);
    ok('…the item\'s part is not changed by it', !('at' in lo.named.part));
    eq('…and a plain info part on the canvas is the value size', cm.sizeOf(hip.infoPart('devices')), { w: 4, h: 1 });
    // Names.
    eq('infoLabel / nodeLabel: the item, with its room; a Label without its own text the same',
      [hip.infoLabel({ info: 'lights_on' }), hip.infoLabel({ info: 'lights_on', area: 'Stofa' }), hip.infoLabel({ info: 'offline', area: '' }), hip.infoLabel({ info: 'clock', area: 'Stofa' }),
        bm.nodeLabel({ type: 'value', info: 'lights_on' }), bm.nodeLabel({ type: 'value', info: 'lights_on', area: 'Stofa' }), bm.nodeLabel({ type: 'badge', info: 'people_home' }), bm.nodeLabel({ type: 'badge', info: 'people_home', text: 'Heima' })],
      ['Lights on', 'Lights on in Stofa', 'Devices offline in No room', 'Clock', 'Lights on value', 'Lights on in Stofa value', 'People home label', 'Heima']);
    const withRow = { name: 'Y', free: true, root: { type: 'column', children: [{ type: 'row', children: [{ type: 'value', info: 'lights_on' }] }] } };
    eq('addedText, the breadcrumb and the outline name an info part by its item',
      [bm.addedText(withRow, 'root.children.0.children.0'), bm.breadcrumb(withRow, 'root.children.0.children.0').map(c => c.label).pop(), bm.outlineOf(withRow).map(r => r.label).pop()],
      ['Lights on value added to Row', 'Lights on value', 'Lights on value']);
    // Settings' patches.
    eq('infoShowsChoices: every item, under House and System', hip.infoShowsChoices().map(g => [g.label, g.options.map(o => o.value)]), hip.INFO_GROUPS.map(g => [g.label, g.keys]));
    eq('infoShowsPatch: drops area for an item not about devices, show and max for one with no names, alert for one with no number',
      [hip.infoShowsPatch({ type: 'value', info: 'lights_on', area: 'Stofa', show: 'list', max: 2, alert: true }, 'people_home'),
        hip.infoShowsPatch({ type: 'value', info: 'lights_on', area: 'Stofa', show: 'list', max: 2 }, 'power_now'),
        hip.infoShowsPatch({ type: 'value', info: 'lights_on', area: 'Stofa', show: 'list', max: 2, alert: true }, 'offline'),
        hip.infoShowsPatch({ type: 'value', info: 'offline', alert: true }, 'clock'),
        hip.infoShowsPatch({ type: 'value', info: 'offline' }, 'clock')],
      [{ info: 'people_home', area: undefined }, { info: 'power_now', show: undefined, max: undefined }, { info: 'offline' }, { info: 'clock', alert: undefined }, { info: 'clock' }]);
    eq('the offers: Room for device items, As for items with names, Highlight for items with a number',
      [dv.INFO_KEYS.filter(k => !hip.infoTakesArea(k)), dv.INFO_KEYS.filter(k => !hip.infoTakesList(k)), dv.INFO_KEYS.filter(k => !hip.infoHasNumber(k))],
      [['people_home', 'ha_version', 'clock', 'date'], ['power_now', 'lowest_battery', 'devices', 'ha_version', 'clock', 'date'], ['ha_version', 'clock', 'date']]);
    eq('infoRoomNames: the devices\' rooms, by name, each once; no room adds none',
      hip.infoRoomNames([{ area: 'Stofa' }, { area: 'Eldhús' }, { area: '' }, { area: null }, {}, { area: 'stofa' }, { area: 'Bílskúr' }]), ['Bílskúr', 'Eldhús', 'Stofa']);
    const rc = hip.infoRoomChoices(['Eldhús', 'Stofa'], undefined);
    eq('infoRoomChoices: Whole house, each room, No room; Whole house when no area',
      [rc.value, rc.options.map(o => o.label)], ['all', ['Whole house', 'Eldhús', 'Stofa', 'No room']]);
    eq('…a room (any case), No room, and a room not among the devices\' kept',
      [hip.infoRoomChoices(['Eldhús', 'Stofa'], 'stofa').value, hip.infoRoomChoices(['Stofa'], '').value, hip.infoRoomChoices(['Stofa'], 'Gangur').value, hip.infoRoomChoices(['Stofa'], 'Gangur').options.map(o => o.label)],
      ['room:Stofa', 'none', 'room:Gangur', ['Whole house', 'Stofa', 'Gangur', 'No room']]);
    eq('infoRoomPatch: Whole house removes area, No room is \'\', a room its name',
      [hip.infoRoomPatch('all'), hip.infoRoomPatch('none'), hip.infoRoomPatch('room:Stofa')], [{ area: undefined }, { area: '' }, { area: 'Stofa' }]);
    eq('infoAsPatch: List sets show; Number removes show and max', [hip.infoAsPatch('list'), hip.infoAsPatch('count')], [{ show: 'list' }, { show: undefined, max: undefined }]);
    eq('infoNamesPatch: rounded and clamped to 1–10, empty or not a number clears',
      ['4', '0', '12', '2.6', '', 'x'].map(r => hip.infoNamesPatch(r).max), [4, 1, 10, 3, undefined, undefined]);
    eq('infoAlertPatch: on sets alert, off removes it', [hip.infoAlertPatch(true), hip.infoAlertPatch(false)], [{ alert: true }, { alert: undefined }]);
    // Each patch keeps the design valid.
    const one = (n) => ({ name: 'Y', free: true, root: { type: 'column', children: [n] } });
    const applied = (n, patch) => { const out = { ...n }; for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete out[k]; else out[k] = v; } return out; };
    const start = { type: 'value', info: 'lights_on', area: 'Stofa', show: 'list', max: 2, alert: true };
    ok('…every patch leaves a valid design', [hip.infoShowsPatch(start, 'people_home'), hip.infoShowsPatch(start, 'clock'), hip.infoShowsPatch(start, 'power_now'), hip.infoRoomPatch('none'), hip.infoAsPatch('count'), hip.infoNamesPatch('9'), hip.infoAlertPatch(false)]
      .every(p => dv.validateDesign(one(applied(start, p))).ok));
    // A unit goes only on a plain count shown as a number.
    eq('infoTakesUnit: a count item shown as a number, and devices; not a list, not an item that prints its own unit or is text', [
      dv.INFO_KEYS.filter(k => hip.infoTakesUnit({ info: k })),
      dv.INFO_KEYS.filter(k => hip.infoTakesUnit({ info: k, show: 'list' })),
    ], [['lights_on', 'switches_on', 'covers_open', 'openings_open', 'locks_unlocked', 'alerts', 'offline', 'attention', 'low_battery', 'updates', 'devices', 'people_home'], []]);
    const withUnit = { type: 'value', info: 'lights_on', unit: 'ljós' };
    eq('…As → List drops the unit in the same patch; Number keeps it; a node with no unit gets no unit key', [
      hip.infoAsPatch('list', withUnit), hip.infoAsPatch('count', withUnit), hip.infoAsPatch('list', { type: 'value', info: 'lights_on' })],
    [{ show: 'list', unit: undefined }, { show: undefined, max: undefined }, { show: 'list' }]);
    eq('…Shows → an item that takes no unit drops it; one that takes it keeps it; a list part keeps none', [
      hip.infoShowsPatch(withUnit, 'power_now'), hip.infoShowsPatch(withUnit, 'clock'), hip.infoShowsPatch(withUnit, 'devices'), hip.infoShowsPatch(withUnit, 'offline')],
    [{ info: 'power_now', unit: undefined }, { info: 'clock', unit: undefined }, { info: 'devices' }, { info: 'offline' }]);
    ok('…and each of those leaves a valid design', [hip.infoAsPatch('list', withUnit), hip.infoShowsPatch(withUnit, 'power_now'), hip.infoShowsPatch(withUnit, 'clock'), hip.infoShowsPatch(withUnit, 'lowest_battery')]
      .every(p => dv.validateDesign(one(applied(withUnit, p))).ok));
    // A design saved with a unit the validator now refuses: Unit cleared is an
    // edit with fewer errors, so the designer takes it.
    const savedList = one({ type: 'value', info: 'openings_open', show: 'list', unit: 'opin' });
    const cleared = um.updateNode(savedList, 'root.children.0', { unit: undefined });
    eq('…a design saved with a unit on a list is invalid, and clearing Unit repairs it', [dv.validateDesign(savedList).ok, cleared.ok, cleared.ok && dv.validateDesign(cleared.design).ok],
      [false, true, true]);
  }

  // ── the design format's engine: what is accepted is what draws ──
  {
    console.log('\ndesign format — what the validator accepts');
    const F = (...kids) => ({ free: true, root: { type: 'column', children: kids } });
    const D = (...kids) => ({ root: { type: 'row', children: kids } });
    const errs = (d) => { const v = dv.validateDesign(d); return v.ok ? [] : v.errors.map(e => `${e.path}: ${e.message}`); };
    // A unit on a house info part: only on a plain count shown as a number.
    eq('unit on a house info list, power_now, lowest_battery, ha_version, clock and date is refused by name', errs(F(
      { type: 'value', info: 'openings_open', show: 'list', unit: 'opin' }, { type: 'value', info: 'power_now', unit: 'kW' },
      { type: 'value', info: 'lowest_battery', unit: '%' }, { type: 'value', info: 'ha_version', unit: 'v' },
      { type: 'value', info: 'clock', unit: 'kl' }, { type: 'value', info: 'date', unit: 'd' },
    )), [
      'root.children[0].unit: unit is written after a number; with show: list the part prints names, so it has no unit',
      'root.children[1].unit: power_now prints its own unit, so it has no unit of its own',
      'root.children[2].unit: lowest_battery prints its own unit, so it has no unit of its own',
      'root.children[3].unit: ha_version is text, not a number, so it has no unit',
      'root.children[4].unit: clock is text, not a number, so it has no unit',
      'root.children[5].unit: date is text, not a number, so it has no unit',
    ]);
    eq('…a count shown as a number, devices and people_home take one', errs(F(
      { type: 'value', info: 'lights_on', area: 'Stofa', unit: 'í stofu' }, { type: 'value', info: 'devices', unit: 'tæki' },
      { type: 'value', info: 'people_home', unit: 'heima' }, { type: 'value', info: 'offline', show: 'count', unit: 'tæki' },
    )), []);
    // alert on an item with no number.
    eq('alert on ha_version, clock or date is refused; on a number it stays', errs(F(
      { type: 'value', info: 'ha_version', alert: true }, { type: 'badge', info: 'clock', alert: false }, { type: 'value', info: 'date', alert: true },
      { type: 'value', info: 'power_now', alert: true }, { type: 'value', info: 'offline', show: 'list', alert: true },
    )), [
      'root.children[0].alert: ha_version is text, not a number, so there is nothing for alert to highlight',
      'root.children[1].alert: clock is text, not a number, so there is nothing for alert to highlight',
      'root.children[2].alert: date is text, not a number, so there is nothing for alert to highlight',
    ]);
    // own_only with no entity.
    eq('own_only: true on a design that reads no entity is refused; false stays allowed; with an entity it stays', [
      errs({ own_only: true, root: { type: 'text', text: 'Hæ' } }),
      errs({ own_only: false, root: { type: 'text', text: 'Hæ' } }),
      errs({ own_only: true, root: D({ type: 'value', entity: 'sensor.bordtolva_cpu' }).root }),
    ], [['own_only: own_only needs a part that reads an entity: with none there is no device for it to keep to'], [], []]);
    // A key on a type that does not read it.
    eq('a key the format has, on a type that does not read it, is refused by name', errs(D(
      { type: 'row', entity: 'sensor.stofa_hiti', role: 'state', children: [{ type: 'text', text: 'a' }] },
      { type: 'value', role: 'power', columns: 2, source: 'name', min: 0 },
      { type: 'toggle', role: 'state', text: 'Á', orientation: 'vertical' },
      { type: 'text', text: 'b', unit: 'W', min: 1, max: 2, entity: 'sensor.stofa_hiti' },
      { type: 'spacer', role: 'state' },
      { type: 'column', of: 'channels', children: [{ type: 'text', text: 'c' }] },
    )), [
      'root.children[0].entity: row has no entity',
      'root.children[0].role: row has no role',
      'root.children[1].columns: value has no columns',
      'root.children[1].source: value has no source',
      'root.children[1].min: value has no min',
      'root.children[2].text: toggle has no text',
      'root.children[2].orientation: toggle has no orientation',
      'root.children[3].unit: text has no unit',
      'root.children[3].min: text has no min',
      'root.children[3].max: text has no max',
      'root.children[3].entity: text has no entity',
      'root.children[4].role: spacer has no role',
      'root.children[5].of: column has no of',
    ]);
    eq('…every key each type reads still validates there', errs(D(
      { type: 'grid', columns: 2, children: [{ type: 'text', source: 'name', role: 'state' }, { type: 'text', text: 'a' }] },
      { type: 'each', of: 'channels', children: [{ type: 'toggle', role: 'state', shape: 'pill' }, { type: 'value', role: 'power', unit: 'W', icon: true }] },
      { type: 'icon', role: 'battery' }, { type: 'icon', entity: 'sensor.stofa_hiti' }, { type: 'bar', role: 'power', min: 0, max: 3000, orientation: 'vertical' },
      { type: 'badge', role: 'online' }, { type: 'badge', text: 'x', entity: 'sensor.stofa_hiti' }, { type: 'slider', role: 'brightness', min: 1, max: 80, thickness: 'l', orientation: 'vertical' },
      { type: 'toggle', entity: 'switch.stofa' }, { type: 'spacer', style: { grow: 1 } },
    )), []);
    const ownRow = { own_only: true, root: { type: 'row', entity: 'sensor.annad', children: [{ type: 'value', entity: 'sensor.mitt' }] } };
    ok('…so an entity on a container no longer reaches own_only (the design is refused)', dv.validateDesign(ownRow).ok === false);
    // Lists have caps.
    const st = (i) => ({ when: { role: 'state', is: 'on' }, style: { color: 'accent' } });
    eq('caps: states, applies_to and when.is, exported', [dv.MAX_DESIGN_STATES, dv.MAX_APPLIES_TO, dv.MAX_WHEN_IS], [50, 15, 20]);
    eq('…at the cap they validate; one past it is one error, by name', [
      errs({ root: D({ type: 'toggle', role: 'state' }).root, states: Array.from({ length: 50 }, st) }),
      errs({ root: D({ type: 'toggle', role: 'state' }).root, states: Array.from({ length: 200000 }, st) }),
      errs({ applies_to: [...h.ALL_PROFILES, 'relay'], root: D({ type: 'toggle', role: 'state' }).root }),
      errs({ root: D({ type: 'toggle', role: 'state' }).root, states: [{ when: { role: 'state', is: Array.from({ length: 21 }, (_, i) => 's' + i) }, style: { color: 'accent' } }] }),
      errs({ root: D({ type: 'toggle', role: 'state' }).root, states: [{ when: { role: 'state', is: Array.from({ length: 20 }, (_, i) => 's' + i) }, style: { color: 'accent' } }] }),
    ], [[], ['states: at most 50 states'], [`applies_to: at most ${h.ALL_PROFILES.length} device types`], ['states[0].when.is: is lists at most 20 states'], []]);
    // Odd values.
    eq('a lone min at or above the default max, a lone max at or below the default min, refused; a climate slider\'s is its own', errs(D(
      { type: 'bar', role: 'power', min: 500 }, { type: 'bar', role: 'power', max: -5 }, { type: 'slider', role: 'brightness', min: 100 },
      { type: 'slider', role: 'climate', min: 35 }, { type: 'bar', role: 'power', min: 20 }, { type: 'bar', role: 'power', max: 3000 },
    )), [
      'root.children[0].min: min (500) must be below max, which is 100 when max is not given',
      'root.children[1].max: max (-5) must be above min, which is 0 when min is not given',
      'root.children[2].min: min (100) must be below max, which is 100 when max is not given',
    ]);
    eq('an entity that is not an entity id is refused (empty, no dot); a toggle\'s domain is checked after', errs(D(
      { type: 'toggle', entity: 'switch' }, { type: 'value', entity: '' }, { type: 'toggle', entity: 'sensor.stofa' }, { type: 'value', entity: 'sensor.stofa_hiti' },
    )), [
      'root.children[0].entity: entity must be an entity id such as sensor.stofa_hiti',
      'root.children[1].entity: entity must be an entity id such as sensor.stofa_hiti',
      `root.children[2].entity: a toggle cannot switch "sensor" entities; it can switch ${dv.TOGGLE_ENTITY_DOMAINS.join(', ')}`,
    ]);
    // compiledFor: one answer per design, whatever the key holds.
    dc.clearCompileCache();
    const good = { root: { type: 'text', text: 'a' } };
    const withUndef = { root: { type: 'text', text: 'a' }, bogus: undefined };
    eq('a key set to undefined is the key left out: the same verdict either way round', [
      dc.compiledFor(good).ok, dc.compiledFor(withUndef).ok, (dc.clearCompileCache(), dc.compiledFor(withUndef).ok), dc.compiledFor(good).ok,
      dv.validateDesign({ root: { type: 'text', text: 'a', unit: undefined } }).ok,
    ], [true, true, true, true, true]);
    dc.clearCompileCache();
    const styleUndef = { root: { type: 'text', text: 'a', style: { color: undefined, bogus: undefined } } };
    eq('…a style key set to undefined too', [dc.compiledFor(styleUndef).ok, dc.compiledFor(JSON.parse(JSON.stringify(styleUndef))).ok], [true, true]);
    // The last part with an entity gone: own_only: true goes with it, false stays.
    const tied = (own) => ({ name: 'T', applies_to: ['relay'], own_only: own, root: { type: 'column', children: [{ type: 'text', source: 'name' }, { type: 'value', entity: 'sensor.pc_cpu' }] } });
    const gone = um.removeNode(tied(true), 'root.children.1'), kept = um.removeNode(tied(false), 'root.children.1');
    const swapped = um.updateNode(tied(true), 'root.children.1', { entity: undefined, role: 'power' });
    eq('removing or re-binding the last part with an entity drops own_only: true in the same edit, and keeps false',
      [gone.ok, gone.ok && 'own_only' in gone.design, kept.ok && kept.design.own_only, swapped.ok, swapped.ok && 'own_only' in swapped.design],
      [true, false, false, true, false]);
    // States only: draws where the roles resolve, rather than never.
    console.log('\ndesign format — a design whose roles are in states only');
    const nameTile = { root: { type: 'text', source: 'name' }, states: [{ when: { role: 'state', is: 'on' }, style: { background: 'accent' } }] };
    const c1 = dc.compileDesign(nameTile);
    const dev = { device_id: 'd1', name: 'Eldhús rofi', area: 'Eldhús', entities: [{ entity_id: 'switch.eldhus', domain: 'switch' }] };
    const roles1 = { device: {}, channels: [{ state: { entityId: 'switch.eldhus' } }] };
    const on = xp.expandDesign(c1, dev, roles1, { 'switch.eldhus': { state: 'on' } });
    const off = xp.expandDesign(c1, dev, roles1, { 'switch.eldhus': { state: 'off' } });
    const none = xp.expandDesign(c1, dev, { device: {}, channels: [] }, {});
    eq('…usesRoles counts parts only, so it draws on every device, the state where it resolves', [
      c1.usesRoles, xp.shouldFallBack(c1, on, 'relay'), on.tileStyle, off.tileStyle, xp.shouldFallBack(c1, none, 'sensor')],
    [false, false, { background: 'accent' }, {}, false]);
  }

  // ── designer panel designs: drawing and acting ─────────────────────────────
  console.log('\ndesigner panel — drawing and acting: press.ts, expandFree with fill and pending, render');
  {
    const pr = req(join(process.cwd(), OUT, 'designer', 'press.js'));
    const at = (x, y, w, h) => ({ x, y, w, h });
    const row = (...children) => ({ type: 'row', children });
    /** A TemplateResult as text: its strings with every value in place (a
     *  directive by its values, a listener as nothing), so markup can be read. */
    const flat = (v) => {
      if (v === null || v === undefined || typeof v === 'symbol' || typeof v === 'function') return '';
      if (Array.isArray(v)) return v.map(flat).join('');
      if (typeof v === 'object' && Array.isArray(v.strings) && Array.isArray(v.values)) {
        return v.strings.reduce((acc, s, i) => acc + s + (i < v.values.length ? flat(v.values[i]) : ''), '');
      }
      if (typeof v === 'object' && v._$litDirective$) return JSON.stringify(v.values ?? []);
      if (typeof v === 'object') return '';
      return String(v);
    };
    /** As flat, but as the browser gets it: an attribute bound to `nothing`
     *  is not written at all (flat prints it empty). */
    const rendered = (v) => {
      if (v === null || v === undefined || typeof v === 'symbol' || typeof v === 'function') return '';
      if (Array.isArray(v)) return v.map(rendered).join('');
      if (typeof v === 'object' && Array.isArray(v.strings) && Array.isArray(v.values)) {
        return v.strings.reduce((acc, s, i) => {
          if (i >= v.values.length) return acc + s;
          const val = v.values[i], before = acc + s;
          if (typeof val === 'symbol' && /\s[^\s=<>]+=$/.test(before)) return before.replace(/\s[^\s=<>]+=$/, '');
          return before + rendered(val);
        }, '');
      }
      if (typeof v === 'object' && v._$litDirective$) return JSON.stringify(v.values ?? []);
      if (typeof v === 'object') return '';
      return String(v);
    };
    const NOOP = { toggle() {}, setValue() {}, press() {}, tap() {}, hold() {}, dim() {}, kelvin() {}, setTemperature() {}, go() {}, effect() {}, cycle() {}, hue() {}, saturation() {}, white() {}, speed() {} };
    const draw = (x) => flat(drn.renderDesign(x, NOOP, 'special:0'));
    const drawR = (x) => rendered(drn.renderDesign(x, NOOP, 'special:0')).replace(/"/g, '');

    eq('press.ts: #89\'s numbers', [pr.HOLD_MS, pr.SLOP_PX, pr.SEND_MS, pr.PENDING_MS, pr.KELVIN_STEP, pr.SETPOINT_STEP, pr.DIM_KEY_STEP], [400, 14, 200, 4000, 50, 0.5, 10]);
    eq('panelColumns: 1; 2 for 2 or 4; 3 up to 6; else 4',
      [1, 2, 3, 4, 5, 6, 7, 8, 0].map(pr.panelColumns), [1, 2, 3, 2, 3, 3, 4, 4, 1]);

    const S0 = {
      'light.stofa_loft': { state: 'on', attributes: { friendly_name: 'Stofa loft', brightness: 128, supported_color_modes: ['color_temp'], color_mode: 'color_temp',
        color_temp_kelvin: 3000, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 } },
      'light.stofa_lampi': { state: 'off', attributes: { friendly_name: 'Stofa lampi', supported_color_modes: ['brightness'] } },
      'light.stofa_ljosrond': { state: 'on', attributes: { friendly_name: 'Stofa ljósrönd', supported_color_modes: ['onoff'] } },
      'switch.herbergi_golfhiti': { state: 'off', attributes: { friendly_name: 'Herbergi gólfhiti' } },
      'switch.eldhus_vifta': { state: 'unavailable', attributes: { friendly_name: 'Eldhús vifta' } },
      'scene.stofa_kvold': { state: 'unknown', attributes: { friendly_name: 'Stofa kvöld', name: 'Kvöld' } },
      'scene.stofa_horfa': { state: 'unavailable', attributes: { friendly_name: 'Stofa horfa' } },
      'climate.herbergi_ofn': { state: 'heat', attributes: { friendly_name: 'Herbergi ofn', temperature: 21, current_temperature: 19.46,
        hvac_action: 'heating', min_temp: 7, max_temp: 26 } },
      'climate.stofa_ofn': { state: 'off', attributes: { friendly_name: 'Stofa ofn', temperature: 20, target_temp_step: 1, min_temp: 7, max_temp: 26 } },
      'cover.stofa_gluggi': { state: 'open', attributes: {} },
      'sensor.herbergi_hiti': { state: '21.348', attributes: { unit_of_measurement: '°C', device_class: 'temperature' } },
      'sensor.herbergi_raki': { state: 'unavailable', attributes: { unit_of_measurement: '%' } },
      'sensor.stofa_afl': { state: '42.5', attributes: { unit_of_measurement: 'W', device_class: 'power' } },
      'sensor.eldhus_afl': { state: '1.2', attributes: { unit_of_measurement: 'kW', device_class: 'power' } },
      'sensor.bilskur_afl': { state: 'unavailable', attributes: { unit_of_measurement: 'W' } },
    };

    // buttonCall: which call a press makes for the state drawn.
    eq('buttonCall: homeassistant.turn_off / turn_on for a light, switch, helper or fan; a scene is turned on (unknown is fine); a climate off or back on; nothing for the gone or a domain no button presses', [
      pr.buttonCall('light.stofa_loft', S0['light.stofa_loft']), pr.buttonCall('switch.herbergi_golfhiti', S0['switch.herbergi_golfhiti']),
      pr.buttonCall('input_boolean.gestir', { state: 'off', attributes: {} }), pr.buttonCall('fan.bad', { state: 'on', attributes: {} }),
      pr.buttonCall('scene.stofa_kvold', S0['scene.stofa_kvold']), pr.buttonCall('climate.herbergi_ofn', S0['climate.herbergi_ofn']),
      pr.buttonCall('climate.stofa_ofn', S0['climate.stofa_ofn']),
      pr.buttonCall('scene.stofa_horfa', S0['scene.stofa_horfa']), pr.buttonCall('switch.eldhus_vifta', S0['switch.eldhus_vifta']),
      pr.buttonCall('light.engin', undefined), pr.buttonCall('cover.stofa_gluggi', S0['cover.stofa_gluggi']),
      pr.buttonCall('light.x', { state: 'unknown', attributes: {} }),
    ], [
      { domain: 'homeassistant', service: 'turn_off', data: { entity_id: 'light.stofa_loft' }, on: false },
      { domain: 'homeassistant', service: 'turn_on', data: { entity_id: 'switch.herbergi_golfhiti' }, on: true },
      { domain: 'homeassistant', service: 'turn_on', data: { entity_id: 'input_boolean.gestir' }, on: true },
      { domain: 'homeassistant', service: 'turn_off', data: { entity_id: 'fan.bad' }, on: false },
      { domain: 'scene', service: 'turn_on', data: { entity_id: 'scene.stofa_kvold' } },
      { domain: 'climate', service: 'turn_off', data: { entity_id: 'climate.herbergi_ofn' }, on: false },
      { domain: 'climate', service: 'turn_on', data: { entity_id: 'climate.stofa_ofn' }, on: true },
      null, null, null, null, null,
    ]);

    // The press: a tap, a wander, a hold (late timer included), a drag and its send rate.
    {
      const b = pr.pressBegin({ x: 10, y: 100, now: 1000, dim: true, on: true, pct: 50 });
      eq('pressBegin: a lit light drags from its brightness, an unlit one from 1', [b.startPct, pr.pressBegin({ x: 0, y: 0, now: 0, dim: true, on: false, pct: 0 }).startPct, b.held, b.moved, b.sent],
        [50, 1, false, false, -1]);
      eq('…let go at once it is a tap; a wander past 14 px is not', [pr.pressEnd(b), pr.pressEnd(pr.pressMove(b, { x: 10, y: 115, now: 1100, height: 100 }).press),
        pr.pressEnd(pr.pressMove(b, { x: 10, y: 113, now: 1100, height: 100 }).press)], [{ tap: true }, { tap: false }, { tap: true }]);
      eq('…the hold comes at 400 ms (not before), only on a dimming press that has not wandered', [
        pr.pressHold(b, 1399).heldNow, pr.pressHold(b, 1400).heldNow, pr.pressHold(b, 1400).press.held,
        pr.pressHold({ ...b, dim: false }, 2000).heldNow, pr.pressHold({ ...b, moved: true }, 2000).heldNow,
      ], [undefined, true, true, undefined, undefined]);
      const late = pr.pressMove(b, { x: 10, y: 60, now: 1500, height: 100 });
      eq('…a move after 400 ms with no timer yet is held first, then dims (40 px up a 100 px button: +40)', [late.heldNow, late.press.held, late.show, late.send, late.press.sent], [true, true, 90, true, 90]);
      const h = pr.pressHold(b, 1400).press;
      eq('…held, the hold alone changes nothing; a drag shows and sends, then waits 200 ms before sending again', [
        pr.pressMove(h, { x: 10, y: 100, now: 1450, height: 100 }).show,
        (() => { const m1 = pr.pressMove(h, { x: 10, y: 90, now: 1450, height: 100 }); const m2 = pr.pressMove(m1.press, { x: 10, y: 80, now: 1500, height: 100 });
          const m3 = pr.pressMove(m2.press, { x: 10, y: 70, now: 1660, height: 100 }); return [m1.show, m1.send, m2.show, m2.send, m3.show, m3.send, pr.pressEnd(m2.press)]; })(),
        pr.pressMove(h, { x: 10, y: 500, now: 1450, height: 100 }).show, pr.pressMove(h, { x: 10, y: -500, now: 1450, height: 100 }).show,
        pr.pressMove(h, { x: 10, y: 70, now: 1450, height: 20 }).show,
      ], [undefined, [60, true, 70, false, 80, true, { tap: false, send: 70 }], 1, 100, 100]);
      eq('…a held press let go sends its last brightness unless it was sent; never a tap', [
        pr.pressEnd(h), pr.pressEnd(pr.pressMove(h, { x: 10, y: 90, now: 1450, height: 100 }).press),
      ], [{ tap: false }, { tap: false }]);
      eq('sendDue and dimKey', [pr.sendDue(3000, undefined, 0, 10, false), pr.sendDue(3000, 3000, 0, 9999, true), pr.sendDue(3050, 3000, 900, 1000, false),
        pr.sendDue(3050, 3000, 900, 1100, false), pr.sendDue(3050, 3000, 900, 950, true),
        pr.dimKey('ArrowUp', true, 50), pr.dimKey('ArrowLeft', true, 5), pr.dimKey('ArrowRight', false, 70), pr.dimKey('Enter', true, 50), pr.dimKey('ArrowDown', true, 100)],
        [true, false, false, true, true, 60, 1, 10, undefined, 90]);
      eq('dimAxis: sideways from twice as wide as high (DIM_SIDEWAYS_RATIO 2), else up and down; nothing drawn is up and down', [
        pr.DIM_SIDEWAYS_RATIO, pr.dimAxis(440, 60), pr.dimAxis(120, 60), pr.dimAxis(119, 60), pr.dimAxis(60, 60), pr.dimAxis(60, 120), pr.dimAxis(0, 0), pr.dimAxis(100, 0)],
        [2, 'x', 'x', 'y', 'y', 'y', 'y', 'y']);
      eq('dimDragPct: up the height on y; toward the inline end over the width on x (right, or left right to left); a short one counts as 60 px', [
        pr.dimDragPct('y', 50, { dx: 300, dy: -50 }, { width: 400, height: 100 }), pr.dimDragPct('x', 25, { dx: 200, dy: -50 }, { width: 400, height: 60 }),
        pr.dimDragPct('x', 25, { dx: 200, dy: 0 }, { width: 400, height: 60 }, true), pr.dimDragPct('x', 25, { dx: -200, dy: 0 }, { width: 400, height: 60 }, true),
        pr.dimDragPct('x', 50, { dx: 0, dy: -300 }, { width: 400, height: 60 }), pr.dimDragPct('x', 1, { dx: 30, dy: 0 }, { width: 20, height: 10 })],
        [100, 75, 1, 75, 50, 51]);
      // The axis is fixed when the hold fires, from the shape the host passes; a drag then reads only that axis.
      const bx = pr.pressBegin({ x: 100, y: 30, now: 0, dim: true, on: true, pct: 25 });
      const hx = pr.pressHold(bx, 400, 'x').press;
      const lx = pr.pressMove(bx, { x: 300, y: 30, now: 500, height: 60, width: 400, axis: 'x' });
      const rtl = pr.pressMove(pr.pressHold(bx, 400, 'x', true).press, { x: 0, y: 30, now: 500, height: 60, width: 400 });
      eq('…a press held sideways: begun up and down, the hold sets the axis; 200 px right on 400 is +50; vertical moves do nothing; right to left, left is brighter', [
        bx.axis, pr.pressHold(bx, 400).press.axis, hx.axis, hx.rtl,
        pr.pressMove(hx, { x: 300, y: 30, now: 500, height: 60, width: 400 }).show,
        pr.pressMove(hx, { x: 100, y: -200, now: 500, height: 60, width: 400 }).show,
        lx.heldNow, lx.press.axis, lx.show, rtl.show,
        pr.pressMove(hx, { x: 300, y: 30, now: 500, height: 60, width: 400, axis: 'y' }).show],
        ['y', 'y', 'x', false, 75, undefined, true, 'x', 75, 50, 75]);
    }
    eq('kelvin to the nearest 50 inside the light\'s range; a setpoint on the thermostat\'s step (0.5 without one) inside its range', [
      pr.nearestKelvin(3024, [2200, 6500]), pr.nearestKelvin(1000, [2200, 6500]), pr.kelvinRange(S0['light.stofa_loft']),
      pr.nextSetpoint(21, 1), pr.nextSetpoint(21, -1, { step: 1 }), pr.nextSetpoint(25.8, 1, { max: 26 }), pr.nextSetpoint(7, -1, { min: 7, step: 0.5 }), pr.nextSetpoint(20, 1, { step: 0 }),
    ], [3000, 2200, [2200, 6500], 21.5, 20, 26, 7, 20.5]);

    // Pending values over the states.
    {
      const P = { 'light.stofa_lampi': { on: true, brightness: 50 }, 'light.stofa_loft': { kelvin: 4000 }, 'climate.herbergi_ofn': { temperature: 22.5 },
        'climate.stofa_ofn': { on: true }, 'climate.herbergi_ofn2': { on: false }, 'switch.herbergi_golfhiti': { held: true }, 'light.engin': { on: true } };
      const before = JSON.stringify(S0);
      const o = pr.overlayPending(S0, P);
      eq('overlayPending: on, brightness 0–255, kelvin with the light on in white, a setpoint; a climate turned on reads on; an entity with no state stays missing; neither argument written', [
        o['light.stofa_lampi'].state, o['light.stofa_lampi'].attributes.brightness, o['light.stofa_loft'].attributes.color_temp_kelvin, o['light.stofa_loft'].attributes.color_mode,
        o['climate.herbergi_ofn'].attributes.temperature, o['climate.herbergi_ofn'].state, o['climate.stofa_ofn'].state, 'light.engin' in o,
        JSON.stringify(S0) === before, o['sensor.stofa_afl'] === S0['sensor.stofa_afl'],
      ], ['on', 128, 4000, 'color_temp', 22.5, 'heat', 'on', false, true, true]);
      eq('…the same states object when nothing is pending', [pr.overlayPending(S0, undefined) === S0, pr.overlayPending(S0, {}) === S0], [true, true]);
      eq('pendingSettled: on / off as asked (brightness within 1 %), kelvin nearer than half a stop (3020 for 3000 is, 3050 is the next stop), the setpoint, a gone entity; a held look never', [
        pr.pendingSettled('light.stofa_loft', { kelvin: 3020 }, S0['light.stofa_loft']),
        pr.pendingSettled('light.stofa_loft', { on: true, brightness: 50 }, S0['light.stofa_loft']),
        pr.pendingSettled('light.stofa_loft', { on: true, brightness: 80 }, S0['light.stofa_loft']),
        pr.pendingSettled('light.stofa_loft', { on: false }, S0['light.stofa_loft']),
        pr.pendingSettled('light.stofa_loft', { kelvin: 3050 }, S0['light.stofa_loft']),
        pr.pendingSettled('light.stofa_loft', { kelvin: 4000 }, S0['light.stofa_loft']),
        pr.pendingSettled('climate.herbergi_ofn', { temperature: 21 }, S0['climate.herbergi_ofn']),
        pr.pendingSettled('climate.herbergi_ofn', { on: true }, S0['climate.herbergi_ofn']),
        pr.pendingSettled('light.engin', { on: true }, undefined),
        pr.pendingSettled('switch.herbergi_golfhiti', { held: true }, S0['switch.herbergi_golfhiti']),
      ], [true, true, false, false, false, false, true, true, true, false]);
    }

    // Pages' new controls: a script, an effect, the hue, white and speed sliders.
    {
      const RGBW = { state: 'on', attributes: { supported_color_modes: ['rgbw'], color_mode: 'rgbw', rgbw_color: [255, 0, 0, 0], rgb_color: [255, 0, 0], hs_color: [0, 100], brightness: 200 } };
      const RGBWW = { state: 'on', attributes: { supported_color_modes: ['rgbww'], color_mode: 'rgbww', rgbww_color: [0, 0, 255, 200, 100], hs_color: [240.4, 100] } };
      const RGBWW0 = { state: 'on', attributes: { supported_color_modes: ['rgbww'], rgbww_color: [10, 20, 30, 0, 0] } };
      const HS = { state: 'on', attributes: { supported_color_modes: ['hs', 'color_temp'], color_mode: 'color_temp', color_temp_kelvin: 3000 } };
      const CT = { state: 'on', attributes: { supported_color_modes: ['color_temp'] } };
      const FAN = { state: 'on', attributes: { percentage: 67, percentage_step: 33.333333333333336 } };
      eq('buttonCall: a script is turned on, unknown and off alike, with no on (so no confirm_off and no pending)', [
        pr.buttonCall('script.eldhus_kaffi', { state: 'off', attributes: {} }), pr.buttonCall('script.eldhus_kaffi', { state: 'unknown', attributes: {} }),
        pr.buttonCall('script.eldhus_kaffi', { state: 'unavailable', attributes: {} }),
        pr.buttonOn('script.eldhus_kaffi', { state: 'on', attributes: {} }), pr.buttonGone('script.eldhus_kaffi', { state: 'unknown', attributes: {} }),
      ], [
        { domain: 'script', service: 'turn_on', data: { entity_id: 'script.eldhus_kaffi' } },
        { domain: 'script', service: 'turn_on', data: { entity_id: 'script.eldhus_kaffi' } },
        null, false, false,
      ]);
      eq('buttonCall with data: script.turn_on with the data as its variables (a copy), which starts the script and returns at once; another domain ignores data', (() => {
        const d = { hours: '1' };
        const c = pr.buttonCall('script.vifta_timi', { state: 'off', attributes: {} }, d);
        return [c, c.data.variables !== d, pr.buttonCall('script.vifta_timi', { state: 'off', attributes: {} }, { hours: '4', quiet: true, n: 2 }),
          pr.buttonCall('script.vifta_timi', { state: 'unavailable', attributes: {} }, d),
          pr.buttonCall('light.eldhus_rond', { state: 'off', attributes: {} }, d)];
      })(), [
        { domain: 'script', service: 'turn_on', data: { entity_id: 'script.vifta_timi', variables: { hours: '1' } } }, true,
        { domain: 'script', service: 'turn_on', data: { entity_id: 'script.vifta_timi', variables: { hours: '4', quiet: true, n: 2 } } },
        null,
        { domain: 'homeassistant', service: 'turn_on', data: { entity_id: 'light.eldhus_rond' }, on: true },
      ]);
      {
        const F = (state, percentage, step, features) => ({ state, attributes: { ...(percentage !== undefined ? { percentage } : {}), ...(step !== undefined ? { percentage_step: step } : {}),
          ...(features !== undefined ? { supported_features: features } : {}) } });
        const next = (st) => { const c = pr.cycleCall('fan.eldhus_vifta', st); return c && (c.service === 'turn_off' ? 'off' : c.service === 'turn_on' ? 'on' : c.data.percentage); };
        const W = { off: 'Off', on: 'On', low: 'Low', mid: 'Mid', high: 'High' };
        eq('cycleStops: the fan\'s speeds above off; more than MAX_CYCLE_SPEEDS (6) speeds step 25, 50, 75, 100', [
          pr.MAX_CYCLE_SPEEDS, pr.cycleStops(100 / 3), pr.cycleStops(25), pr.cycleStops(50), pr.cycleStops(1), pr.cycleStops(100 / 6), pr.cycleStops(100 / 7),
        ], [6, [33, 66, 100], [25, 50, 75, 100], [50, 100], [25, 50, 75, 100], [16, 33, 50, 66, 83, 100], [25, 50, 75, 100]]);
        eq('cycleCall: the next speed from each, wrapping to fan.turn_off from the top; off or at 0 is Off whatever percentage says (steps 33.33, 25, 50, 1)', [
          [F('off', 67, 100 / 3), F('on', 0, 100 / 3), F('on', 33, 100 / 3), F('on', 66, 100 / 3), F('on', 67, 100 / 3), F('on', 100, 100 / 3), F('on', 40, 100 / 3)].map(next),
          [F('off', 50, 25), F('on', 25, 25), F('on', 50, 25), F('on', 75, 25), F('on', 100, 25)].map(next),
          [F('off', undefined, 50), F('on', 50, 50), F('on', 100, 50)].map(next),
          [F('off', 3, 1), F('on', 3, 1), F('on', 25, 1), F('on', 60, 1), F('on', 100, 1)].map(next),
          [F('on', 50), F('off'), F('on', undefined, undefined, 0), F('off', undefined, undefined, 1), F('on', 50, undefined, 1)].map(next),
          next({ state: 'unavailable', attributes: {} }), pr.cycleCall('light.eldhus_rond', F('on', 50)),
          [pr.cycleCall('fan.eldhus_vifta', F('off')).pending, pr.cycleCall('fan.eldhus_vifta', F('on')).pending, pr.cycleCall('fan.eldhus_vifta', F('on', 33, 100 / 3)).pending],
        ], [
          [33, 33, 66, 100, 100, 'off', 66],
          [25, 50, 75, 100, 'off'],
          [50, 100, 'off'],
          [25, 50, 50, 75, 'off'],
          ['off', 'on', 'off', 25, 75], null, null,
          [{ on: true }, { on: false }, { percentage: 66 }],
        ]);
        eq('…a fan with no speeds (no SET_SPEED feature and no percentage_step) is Off and On: fan.turn_on / fan.turn_off', [
          pr.cycleCall('fan.eldhus_vifta', F('off')), pr.cycleCall('fan.eldhus_vifta', F('on', 100)), pr.fanSpeeds(F('on')), pr.fanSpeeds(F('on', 50, undefined, 1)), pr.fanSpeeds(F('on', 50, 25)),
        ], [
          { domain: 'fan', service: 'turn_on', data: { entity_id: 'fan.eldhus_vifta' }, pending: { on: true } },
          { domain: 'fan', service: 'turn_off', data: { entity_id: 'fan.eldhus_vifta' }, pending: { on: false } }, false, true, true,
        ]);
        eq('…quick presses step on from the pending speed: twice from Off is 33 then 66', (() => {
          const S = { 'fan.eldhus_vifta': F('off', 0, 100 / 3) };
          const a = pr.cycleCall('fan.eldhus_vifta', pr.overlayPending(S, {})['fan.eldhus_vifta']);
          const P1 = pr.pendingAsk({}, 'fan.eldhus_vifta', a.pending, 0);
          const b = pr.cycleCall('fan.eldhus_vifta', pr.overlayPending(S, P1)['fan.eldhus_vifta']);
          return [a.data.percentage, b.data.percentage];
        })(), [33, 66]);
        eq('cycleWord: three speeds Off / Low / Mid / High; any other number Off or the percentage', [
          [F('off', 67, 100 / 3), F('on', 33, 100 / 3), F('on', 67, 100 / 3), F('on', 100, 100 / 3)].map(st => pr.cycleWord(st, W)),
          [F('off', 50, 25), F('on', 75, 25), F('on', 50, 50), F('on', 42, 1)].map(st => pr.cycleWord(st, W)),
          [F('on', 66, 100 / 3), F('on'), F('off')].map(st => pr.cycleWord(st, W)),
          [F('off', 0, 100 / 3), F('on', 33, 100 / 3), F('on', 66, 100 / 3), F('on', 100, 100 / 3)].map(st => pr.cycleWord(st, {
            off: loc.translate('is', 'design.off'), on: loc.translate('is', 'design.on'), low: loc.translate('is', 'design.low'), mid: loc.translate('is', 'design.mid'), high: loc.translate('is', 'design.high') })),
        ], [['Off', 'Low', 'Mid', 'High'], ['Off', '75%', '50%', '42%'], ['Mid', 'On', 'Off'], [loc.translate('is', 'design.off'), 'Lágt', 'Mið', 'Hátt']]);
      }
      eq('effectOn: the light on and its effect the name; effectCall turns the light on with it', [
        pr.effectOn({ state: 'on', attributes: { effect: 'Regnbogi' } }, 'Regnbogi'), pr.effectOn({ state: 'off', attributes: { effect: 'Regnbogi' } }, 'Regnbogi'),
        pr.effectOn({ state: 'on', attributes: { effect: 'Kerti' } }, 'Regnbogi'), pr.effectOn(undefined, 'Regnbogi'),
        pr.effectCall('light.eldhus_rond', 'Regnbogi'),
      ], [true, false, false, false, { domain: 'light', service: 'turn_on', data: { entity_id: 'light.eldhus_rond', effect: 'Regnbogi' } }]);
      eq('hue: a colour light has one; its hue off hs_color rounded, 0 when none is set, 0–359', [
        pr.hasHue(RGBW), pr.hasHue(HS), pr.hasHue(CT), pr.hasHue(undefined),
        pr.hueOf(RGBWW), pr.hueOf(HS), pr.hueOf({ state: 'on', attributes: { hs_color: [359.7, 50] } }), pr.hueOf(undefined),
        pr.hueData(120), pr.hueData(400), pr.hueData(-20.4),
      ], [true, true, false, false, 240, 0, 0, 0, { hs_color: [120, 100] }, { hs_color: [359, 100] }, { hs_color: [0, 100] }]);
      eq('white: rgbw or rgbww, else none; its value 0–100 off the white channel (rgbww the larger of cool and warm)', [
        pr.whiteMode(RGBW), pr.whiteMode(RGBWW), pr.whiteMode(HS), pr.whiteMode({ state: 'on', attributes: { supported_color_modes: ['rgbw', 'rgbww'] } }),
        pr.whitePct(RGBW), pr.whitePct(RGBWW), pr.whitePct({ ...RGBW, state: 'off' }), pr.whitePct(HS),
      ], ['rgbw', 'rgbww', undefined, 'rgbww', 0, 78, 0, 0]);
      eq('whiteData: the colour kept, the white set (255 × %); rgbww keeps its cool / warm ratio, both alike from none', [
        pr.whiteData(RGBW, 50), pr.whiteData(RGBW, 100), pr.whiteData({ state: 'on', attributes: { supported_color_modes: ['rgbw'], rgb_color: [1, 2, 3] } }, 10),
        pr.whiteData({ state: 'on', attributes: { supported_color_modes: ['rgbw'] } }, 20),
        pr.whiteData(RGBWW, 50), pr.whiteData(RGBWW0, 40), pr.whiteData(HS, 50),
      ], [
        { rgbw_color: [255, 0, 0, 128] }, { rgbw_color: [255, 0, 0, 255] }, { rgbw_color: [1, 2, 3, 26] }, { rgbw_color: [0, 0, 0, 51] },
        { rgbww_color: [0, 0, 255, 128, 64] }, { rgbww_color: [10, 20, 30, 102, 102] }, undefined,
      ]);
      eq('speed: the fan\'s step (1 when it names none); stops on it, the last 100, whole numbers; its percentage, 0 when off', [
        pr.fanStep(FAN), pr.fanStep({ state: 'on', attributes: {} }), pr.fanStep({ state: 'on', attributes: { percentage_step: 0 } }),
        pr.fanStops(33.333333333333336), pr.fanStops(25), pr.fanStops(1).length, pr.fanStops(1)[1], pr.fanStops(30), pr.fanStops(200),
        pr.fanPct(FAN), pr.fanPct({ ...FAN, state: 'off' }), pr.fanPct({ state: 'on', attributes: {} }), pr.fanPct(undefined),
        pr.speedCall('fan.eldhus_vifta', 33), pr.speedCall('fan.eldhus_vifta', 0),
      ], [
        33.333333333333336, 1, 1, [0, 33, 66, 100], [0, 25, 50, 75, 100], 101, 1, [0, 33, 66, 100], [0, 100],
        67, 0, 100, 0,
        { domain: 'fan', service: 'set_percentage', data: { entity_id: 'fan.eldhus_vifta', percentage: 33 } },
        { domain: 'fan', service: 'set_percentage', data: { entity_id: 'fan.eldhus_vifta', percentage: 0 } },
      ]);
      const S = { 'light.rgbw': RGBW, 'light.rgbww': RGBWW, 'fan.v': FAN, 'light.hs': HS };
      const o = pr.overlayPending(S, { 'light.hs': { hue: 120 }, 'light.rgbw': { white: 50 }, 'light.rgbww': { white: 0 }, 'fan.v': { percentage: 0 } });
      eq('overlayPending: a hue as hs_color (the light on, in hs); a white as the colour array with the colour kept; a percentage, 0 off', [
        o['light.hs'].state, o['light.hs'].attributes.hs_color, o['light.hs'].attributes.color_mode,
        o['light.rgbw'].attributes.rgbw_color, o['light.rgbww'].attributes.rgbww_color, o['fan.v'].state, o['fan.v'].attributes.percentage,
        pr.overlayPending(S, { 'fan.v': { percentage: 33 } })['fan.v'].state, RGBW.attributes.rgbw_color,
      ], ['on', [120, 100], 'hs', [255, 0, 0, 128], [0, 0, 255, 0, 0], 'off', 0, 'on', [255, 0, 0, 0]]);
      eq('pendingSettled: each new field by its own reading — hue within 1° round the wheel, white within 1, a percentage within 1 (0: off)', [
        pr.pendingSettled('light.rgbww', { hue: 240 }, RGBWW), pr.pendingSettled('light.rgbww', { hue: 242 }, RGBWW),
        pr.pendingSettled('light.x', { hue: 0 }, { state: 'on', attributes: { hs_color: [359.4, 100] } }), pr.pendingSettled('light.x', { hue: 10 }, { state: 'off', attributes: { hs_color: [10, 100] } }),
        pr.pendingSettled('light.rgbww', { white: 78 }, RGBWW), pr.pendingSettled('light.rgbww', { white: 50 }, RGBWW),
        pr.pendingSettled('fan.v', { percentage: 67 }, FAN), pr.pendingSettled('fan.v', { percentage: 33 }, FAN),
        pr.pendingSettled('fan.v', { percentage: 0 }, { state: 'off', attributes: { percentage: 0 } }), pr.pendingSettled('fan.v', { percentage: 0 }, FAN),
      ], [true, false, true, false, true, false, true, false, true, false]);
      const m1 = pr.pendingAsk({}, 'light.hs', { hue: 120 }, 1000);
      eq('pendingAsk keeps the new fields; the same values are the same map; pendingSettle drops each by its own answer or by time', [
        m1, pr.pendingAsk(m1, 'light.hs', { hue: 120 }, 2000) === m1, pr.pendingAsk(m1, 'light.hs', { hue: 121 }, 2000)['light.hs'],
        pr.pendingAsk({}, 'fan.v', { percentage: 0 }, 5), pr.pendingAsk({}, 'light.rgbw', { white: 30 }, 5),
        pr.pendingSettle(m1, { 'light.hs': { state: 'on', attributes: { hs_color: [120.3, 100] } } }, 1100),
        pr.pendingSettle(m1, { 'light.hs': HS }, 1100) === m1, pr.pendingSettle(m1, { 'light.hs': HS }, 5000), pr.pendingNextExpiry(m1),
      ], [
        { 'light.hs': { hue: 120, at: 1000 } }, true, { hue: 121, at: 2000 }, { 'fan.v': { percentage: 0, at: 5 } }, { 'light.rgbw': { white: 30, at: 5 } },
        {}, true, {}, 5000,
      ]);
    }

    // expandFree on a panel: fill, blanks, the list block, sum, digits, the fit canvas.
    const BL = {
      title: { kind: 'text', label: 'Nafn' }, temperature: { kind: 'sensor' }, humidity: { kind: 'sensor' },
      lights: { kind: 'light', list: true }, heating: { kind: 'heating', list: true }, power: { kind: 'sensor', list: true },
      scenes: { kind: 'scene', list: true }, ofn: { kind: 'climate' }, adal: { kind: 'light' },
    };
    const PANEL = { name: 'Herbergi', panel: true, screen: { width: 464, height: 404 }, blanks: BL, root: { type: 'canvas', children: [
      { type: 'text', blank: 'title', text: 'Herbergi', at: at(1, 1, 5, 1) },
      { type: 'value', blank: 'temperature', digits: 1, at: at(6, 1, 2, 1) },
      { type: 'value', blank: 'humidity', digits: 0, at: at(8, 1, 2, 1) },
      { type: 'value', sum: 'power', at: at(10, 1, 3, 1) },
      { type: 'each', of: 'lights', at: at(1, 2, 12, 5), children: [{ type: 'button', blank: 'item', dim: true, name: 'Ljós' }] },
      { type: 'each', of: 'heating', columns: 1, at: at(1, 7, 12, 1), children: [{ type: 'button', blank: 'item', look: 'heat' }] },
      { type: 'each', of: 'scenes', at: at(1, 8, 6, 1), children: [{ type: 'button', blank: 'item' }] },
      { type: 'slider', of: 'color_temp', blank: 'adal', at: at(7, 8, 6, 1) },
      { type: 'stepper', blank: 'ofn', at: at(1, 9, 12, 1) },
      { type: 'slider', of: 'brightness', blank: 'adal', at: at(1, 10, 12, 1) },
    ] } };
    const cp = dc.compileDesign(PANEL);
    ok('the panel used here validates', cp.ok, JSON.stringify(cp.errors));
    const FILL = {
      title: 'Barnaherbergi', temperature: 'sensor.herbergi_hiti', humidity: 'sensor.herbergi_raki',
      lights: ['light.stofa_loft', { entity: 'light.stofa_lampi', name: 'Lampi', icon: 'mdi:lamp' }, 'light.stofa_ljosrond', 'switch.eldhus_vifta'],
      heating: ['switch.herbergi_golfhiti', 'climate.herbergi_ofn'], power: ['sensor.stofa_afl', 'sensor.eldhus_afl', 'sensor.stofa_afl', 'sensor.bilskur_afl'],
      scenes: ['scene.stofa_kvold', 'scene.stofa_horfa'], ofn: 'climate.herbergi_ofn', adal: 'light.stofa_loft',
    };
    const xs = xp.expandFree(cp, S0, { fill: FILL, entityName: (id) => S0[id]?.attributes.friendly_name });
    const kid = (path) => xs.root?.children?.find(c => c.path === path);
    eq('a panel\'s canvas is fit, its rows its screen\'s (10 for 464 × 404), its parts in reading order', [
      xs.root?.type, xs.root?.fit, xs.root?.rows, xs.root?.children?.map(c => c.path),
    ], ['canvas', true, 10, ['root.children.0', 'root.children.1', 'root.children.3', 'root.children.4', 'root.children.5', 'root.children.6', 'root.children.7', 'root.children.8', 'root.children.9']]);
    eq('…a text blank\'s words win over its own text; a reading with digits; a filled reading that is unavailable draws nothing; a sum in watts, a kW sensor as kW, an entity once', [
      kid('root.children.0')?.text, kid('root.children.1')?.reading?.text, kid('root.children.1')?.unit, kid('root.children.2'), kid('root.children.3')?.reading,
    ], ['Barnaherbergi', '21.3 °C', undefined, undefined, { text: '1243 W', value: 1242.5, unit: 'W', available: true }]);
    const lights = kid('root.children.4');
    eq('…a list block is one grid box with a cell per item, columns by panelColumns (4 items: 2)', [
      lights?.type, lights?.list, lights?.columns, lights?.at, lights?.children?.length, lights?.children?.map(c => [c.type, c.children.length, c.path]),
    ], ['grid', true, 2, at(1, 2, 12, 5), 4, [['column', 1, 'root.children.4'], ['column', 1, 'root.children.4'], ['column', 1, 'root.children.4'], ['column', 1, 'root.children.4']]]);
    const btn = (i) => lights.children[i].children[0];
    eq('…buttons: name from the fill item, then the part, then the entity; icon from the fill item, the part, the entity, else its kind; a dimmable light that is on reads its percentage and dims; an on/off light On; a gone switch Offline', [0, 1, 2, 3].map(i => {
      const b = btn(i); return [b.type, b.path, b.entityId, b.name, b.iconName, b.word, b.reading.on, b.reading.available, b.dim, b.look]; }), [
      ['button', 'root.children.4.children.0', 'light.stofa_loft', 'Ljós', 'mdi:lightbulb', '50%', true, true, true, undefined],
      ['button', 'root.children.4.children.0', 'light.stofa_lampi', 'Lampi', 'mdi:lamp', 'Off', false, true, true, undefined],
      ['button', 'root.children.4.children.0', 'light.stofa_ljosrond', 'Ljós', 'mdi:lightbulb', 'On', true, true, undefined, undefined],
      ['button', 'root.children.4.children.0', 'switch.eldhus_vifta', 'Ljós', 'mdi:lightbulb', 'Offline', false, false, undefined, undefined],
    ]);
    const heat = kid('root.children.5');
    const scenes = kid('root.children.6');
    eq('…the heating block takes its own columns; heating buttons have the heat look, a climate on while heating; a scene reads its name, no word and no on, an unavailable one is gone', [
      heat.columns, heat.children.map(c => [c.children[0].name, c.children[0].look, c.children[0].reading.on, c.children[0].iconName, c.children[0].word]),
      scenes.columns, scenes.children.map(c => [c.children[0].name, c.children[0].word, 'on' in c.children[0].reading, c.children[0].reading.available, c.children[0].iconName]),
    ], [1, [['Herbergi gólfhiti', 'heat', false, 'mdi:heating-coil', 'Off'], ['Herbergi ofn', 'heat', true, 'mdi:radiator', 'On']],
      2, [['Kvöld', undefined, false, true, 'mdi:palette'], ['Stofa horfa', 'Offline', false, false, 'mdi:palette']]]);
    const kel = kid('root.children.7');
    const stp = kid('root.children.8');
    const bri = kid('root.children.9');
    eq('…the warm–cool slider over the light\'s own range at its kelvin; the stepper\'s setpoint, the temperature now, its step and range, named buttons; a brightness slider reads the light as the brightness role does', [
      [kel.type, kel.of, kel.min, kel.max, kel.reading.value, kel.reading.text, kel.label, kel.entityId],
      [stp.type, stp.reading.text, stp.reading.value, stp.word, stp.step, stp.min, stp.max, stp.stepLabels, stp.reading.on, stp.look],
      [bri.type, bri.of, bri.role, bri.reading.value, bri.reading.text],
    ], [['slider', 'color_temp', 2200, 6500, 3000, '3000 K', 'Stofa loft colour temperature', 'light.stofa_loft'],
      ['stepper', '21.0°', 21, '19.5°', 0.5, 7, 26, ['Lower Herbergi ofn', 'Raise Herbergi ofn'], true, 'heat'],
      ['slider', 'brightness', 'brightness', 50, '50%']]);
    {
      // Unfilled: nothing drawn, the cells stay empty; an empty list is an empty box; a text falls back to its own words.
      const none = xp.expandFree(cp, S0, {});
      eq('unfilled blanks draw nothing (their cells stay empty); an empty list is an empty box; a text with its own words shows them; the root still fills its screen', [
        none.root?.fit, none.root?.rows, none.root?.children?.map(c => [c.path, c.type, c.list ?? false, c.children?.length ?? null, c.text ?? null]),
      ], [true, 10, [['root.children.0', 'text', false, null, 'Herbergi'], ['root.children.4', 'grid', true, 0, null],
        ['root.children.5', 'grid', true, 0, null], ['root.children.6', 'grid', true, 0, null]]]);
      const bad = xp.expandFree(cp, S0, { fill: { title: ['x'], temperature: 7, lights: [7, null, { entity: 'nopunkt' }, { entity: 'light.stofa_loft', name: 3 }, 'light.stofa_lampi'], ofn: { entity: 'climate.herbergi_ofn', name: 'Ofn' }, power: 'sensor.stofa_afl', adal: ['light.stofa_loft'] } });
      const bk = (p) => bad.root.children.find(c => c.path === p);
      eq('…a fill of the wrong shape is unfilled; a list item that is not an item is left out (a name that is not text ignored); one item for a list is a list of one', [
        bk('root.children.0').text, bk('root.children.1'), bk('root.children.4').children.map(c => [c.children[0].entityId, c.children[0].name]), bk('root.children.8').name,
        bk('root.children.3').reading.text, bk('root.children.7'),
      ], ['Herbergi', undefined, [['light.stofa_loft', 'Ljós'], ['light.stofa_lampi', 'Ljós']], 'Ofn', '43 W', undefined]);
      const seven = xp.expandFree(cp, S0, { fill: { lights: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(x => `light.${x}`) } });
      const one = xp.expandFree(cp, S0, { fill: { lights: ['light.stofa_loft'] } });
      eq('…7 items take 4 columns, 1 item 1; entities with no state are Offline buttons', [
        seven.root.children.find(c => c.path === 'root.children.4').columns, seven.root.children.find(c => c.path === 'root.children.4').children.length,
        seven.root.children.find(c => c.path === 'root.children.4').children[0].children[0].word, one.root.children.find(c => c.path === 'root.children.4').columns,
      ], [4, 7, 'Offline', 1]);
      const noSum = xp.expandFree(cp, S0, { fill: { power: ['sensor.bilskur_afl', 'sensor.engin'] } });
      ok('…a sum with nothing numeric draws nothing', !noSum.root.children.some(c => c.path === 'root.children.3'));
      const noCt = xp.expandFree(cp, { ...S0, 'light.stofa_lampi': S0['light.stofa_lampi'] }, { fill: { adal: 'light.stofa_lampi' } });
      const offK = xp.expandFree(cp, { ...S0, 'light.stofa_loft': { ...S0['light.stofa_loft'], state: 'off' } }, { fill: { adal: 'light.stofa_loft' } });
      eq('…a warm–cool slider on a light with no white scale is not drawn; on a light that is off it has no kelvin', [
        noCt.root.children.some(c => c.path === 'root.children.7'), offK.root.children.find(c => c.path === 'root.children.7').reading.value,
        offK.root.children.find(c => c.path === 'root.children.7').reading.available,
      ], [false, undefined, true]);
    }
    {
      // Pending over the states: a press, a drag, a held look, a setpoint.
      const pend = { 'light.stofa_lampi': { on: true, brightness: 30, held: true }, 'climate.herbergi_ofn': { temperature: 22 }, 'light.stofa_loft': { kelvin: 4500 } };
      const xp2 = xp.expandFree(cp, S0, { fill: FILL, pending: pend });
      const lp = xp2.root.children.find(c => c.path === 'root.children.4').children[1].children[0];
      eq('pending is read as the states: the lamp lit at 30 % and held, the setpoint 22, the kelvin 4500; the states are not written', [
        lp.word, lp.reading.on, lp.reading.value, lp.held, xp2.root.children.find(c => c.path === 'root.children.8').reading.text,
        xp2.root.children.find(c => c.path === 'root.children.7').reading.value, S0['light.stofa_lampi'].state,
      ], ['30%', true, 30, true, '22.0°', 4500, 'off']);
    }
    {
      // A free tile gets the parts on fixed entities; a free design that uses none of them expands as before.
      const F = (root) => ({ free: true, root });
      const ft = dc.compileDesign(F({ type: 'canvas', children: [
        { type: 'button', entity: 'light.stofa_loft', dim: true, at: at(1, 1, 4, 3) },
        { type: 'button', entity: 'scene.stofa_kvold', icon: 'mdi:weather-night', name: 'Kvöldið', at: at(5, 1, 4, 3) },
        { type: 'stepper', entity: 'climate.stofa_ofn', at: at(1, 4, 12, 2) },
        { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(1, 6, 12, 1) },
        { type: 'text', blank: 'x', at: at(9, 1, 4, 1) },
      ] }));
      ok('a free canvas with a button, a scene button, a stepper and a warm–cool slider validates (a blank does not)', !ft.ok && ft.errors.length === 1 && /blank/.test(ft.errors[0].message), JSON.stringify(ft.errors));
      const ft2 = dc.compileDesign(F({ type: 'canvas', children: [
        { type: 'button', entity: 'light.stofa_loft', dim: true, at: at(1, 1, 4, 3) },
        { type: 'button', entity: 'scene.stofa_kvold', icon: 'mdi:weather-night', name: 'Kvöldið', at: at(5, 1, 4, 3) },
        { type: 'stepper', entity: 'climate.stofa_ofn', at: at(1, 4, 12, 2) },
        { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(1, 6, 12, 1) },
      ] }));
      const readme = dc.compileDesign({ name: 'Stofa', free: true, root: { type: 'canvas', children: [
        { type: 'button', entity: 'light.stofa_loft', dim: true, at: at(1, 1, 4, 3) },
        { type: 'button', entity: 'scene.stofa_kvold', name: 'Kvöld', icon: 'mdi:weather-night', at: at(5, 1, 4, 3) },
        { type: 'button', entity: 'switch.herbergi_golfhiti', look: 'heat', at: at(9, 1, 4, 3) },
        { type: 'slider', of: 'color_temp', entity: 'light.stofa_loft', at: at(1, 4, 12, 1) },
        { type: 'stepper', entity: 'climate.herbergi_ofn', at: at(1, 5, 12, 2) }] } });
      ok('…the README\'s free tile with buttons, a warm–cool slider and a stepper validates', readme.ok, JSON.stringify(readme.errors));
      const fx = xp.expandFree(ft2, S0, { fill: FILL });
      eq('…drawn on a free tile: no fit (a tile canvas keeps square cells and its own rows), the part\'s name and icon over the entity\'s, a fill ignored', [
        ft2.ok, fx.root.fit, fx.root.rows, fx.root.children.map(c => [c.type, c.name ?? c.label, c.iconName ?? null, c.word ?? null]),
      ], [true, undefined, 6, [['button', 'Stofa loft', 'mdi:lightbulb', '50%'], ['button', 'Kvöldið', 'mdi:weather-night', null], ['stepper', 'Stofa ofn', 'mdi:radiator', ''], ['slider', 'light.stofa_loft colour temperature', null, null]]]);
      const S = { 'sensor.uti_hiti': { state: '-3.5', attributes: { unit_of_measurement: '°C' } }, 'switch.uti_ljos': { state: 'on', attributes: { friendly_name: 'Úti ljós' } } };
      const plain = dc.compileDesign(F({ type: 'column', children: [{ type: 'text', text: 'Úti' }, row({ type: 'value', entity: 'sensor.uti_hiti' }, { type: 'toggle', entity: 'switch.uti_ljos' }, { type: 'value', entity: 'sensor.engin' })] }));
      const plainCanvas = dc.compileDesign(F({ type: 'canvas', children: [{ type: 'value', entity: 'sensor.uti_hiti', at: at(1, 1, 4, 1) }] }));
      eq('…a free design with none of the new parts expands and draws exactly as before, whatever fill and pending are given', [
        JSON.stringify(xp.expandFree(plain, S, { fill: FILL, pending: { 'switch.uti_ljos': { on: false } } })) === JSON.stringify(xp.expandFree(plain, S)),
        draw(xp.expandFree(plainCanvas, S, { pending: {} })) === draw(xp.expandFree(plainCanvas, S)),
        /dz-cv-fit|dz-fit|minmax\(0, 1fr\)\)?"?\}/.test(draw(xp.expandFree(plainCanvas, S))), /calc\(100cqw \/ 12\)/.test(draw(xp.expandFree(plainCanvas, S))),
      ], [false, true, false, true]);
      // (the first is false on purpose: pending { on: false } is read over the switch, so its toggle reads off.)
      const pendOff = xp.expandFree(plain, S, { pending: { 'switch.uti_ljos': { on: false } } });
      eq('…a pending value reaches a toggle too, as the state it will be', pendOff.root.children[1].children[1].reading.on, false);
    }

    // render: the markup of the new parts (read without quotes: an attribute bound
    // whole is written without them, a styleMap as its JSON).
    {
      const q = (x) => draw(x).replace(/"/g, '');
      const html = q(xs);
      ok('render: a panel\'s root is dz-root dz-fit, its canvas dz-cv-fit with rows of minmax(0, 1fr)',
        html.includes('class=dz-root dz-fit ') && html.includes('class=dz-canvas dz-cv-fit ') && html.includes('grid-template-rows:repeat(10, minmax(0, 1fr))'), html.slice(0, 300));
      ok('…a list block is one dz-cv-item dz-cv-list carrying its data-p, an even grid of cells', /class=dz-cv-item dz-cv-list [^>]*data-p=root\.children\.4>/.test(html)
        && html.includes('grid-template-columns:repeat(2, minmax(0, 1fr))') && (html.match(/class=dz-cv-cell/g) ?? []).length === 4 + 2 + 2, html.match(/dz-cv-list[^>]*>/)?.[0]);
      const b = drawR({ root: btn(0), bound: 0, tileStyle: {} });
      ok('…a dimming button is a <button> with dz-button dz-btn dz-on dz-dim, aria-pressed true, its fill as --dz-fill, icon, name and word',
        b.includes('<button class=dz-button dz-btn dz-on dz-dim ') && b.includes('--dz-fill:50%') && b.includes('aria-pressed=true aria-description=Arrow keys change the brightness. ?disabled=false') && !b.includes('aria-label')
        && b.includes('.icon=mdi:lightbulb') && b.includes('<span class=dz-btn-name>Ljós</span>') && b.includes('<span class=dz-btn-word>50%</span>'), b);
      const g = q({ root: btn(3), bound: 0, tileStyle: {} });
      ok('…a gone one is dz-unavailable and disabled', g.includes('dz-unavailable') && g.includes('?disabled=true'), g);
      const sc = q({ root: scenes.children[0].children[0], bound: 0, tileStyle: {} });
      ok('…a scene button has no pressed state and no word', !/aria-pressed=(true|false)/.test(sc) && !sc.includes('dz-btn-word') && sc.includes('.icon=mdi:palette'), sc);
      const hb = q({ root: heat.children[1].children[0], bound: 0, tileStyle: {} });
      ok('…a heating button is dz-heat, dz-on while on', hb.includes('class=dz-button dz-btn dz-heat dz-on '), hb);
      const s = q({ root: stp, bound: 0, tileStyle: {} });
      ok('…a stepper is a group named by its thermostat, its − and + buttons named, the setpoint between them',
        s.includes('class=dz-stepper dz-heat dz-on ') && s.includes('role=group aria-label=Herbergi ofn>') && s.includes('aria-label=Lower Herbergi ofn ')
        && s.includes('aria-label=Raise Herbergi ofn ') && s.includes('<span class=dz-step-val aria-live=polite>21.0°</span>') && s.includes('<span class=dz-step-now>19.5°</span>'), s);
      const k = q({ root: kel, bound: 0, tileStyle: {} });
      ok('…the warm–cool slider is a range input over the stops of 2200–6500 (0 to 86, one a step), at 3000 (stop 16), with its kelvin as text',
        k.includes('<input type=range class=dz-slider dz-kelvin ') && k.includes('min=0 max=86 step=1') && k.includes('.value=16')
        && k.includes('aria-valuetext=3000 K') && k.includes('aria-label=Stofa loft colour temperature'), k);
      const fx = q(xp.expandFree(dc.compileDesign({ free: true, root: { type: 'canvas', children: [
        { type: 'button', entity: 'light.stofa_loft', at: at(1, 1, 4, 3) }] } }), S0));
      ok('…a tile canvas holding them keeps its square rows and no fit class', fx.includes('calc(100cqw / 12)') && !/dz-fit|dz-cv-fit/.test(fx) && fx.includes('dz-cv-item dz-cv-button'), fx);
    }
    // ── A pending entry is answered only when every value it holds is ──
    {
      const L = (state, a = {}) => ({ state, attributes: { supported_color_modes: ['color_temp'], ...a } });
      eq('pendingSettled with the shapes the host stores: { on: true, kelvin } waits for the kelvin (the stop beside it is no answer), { on: true, brightness } for the brightness; every value present must be answered', [
        pr.pendingSettled('light.x', { on: true, kelvin: 4500 }, L('on', { color_temp_kelvin: 3000 })),
        pr.pendingSettled('light.x', { on: true, kelvin: 4500 }, L('on', { color_temp_kelvin: 4480 })),
        pr.pendingSettled('light.x', { on: true, kelvin: 2950 }, L('on', { color_temp_kelvin: 3000 })),
        pr.pendingSettled('light.x', { on: true, kelvin: 4500 }, L('off', { color_temp_kelvin: 4500 })),
        pr.pendingSettled('light.x', { on: true, brightness: 50 }, L('on', { brightness: 200 })),
        pr.pendingSettled('light.x', { on: true, brightness: 50 }, L('on', { brightness: 128 })),
        pr.pendingSettled('light.x', { on: false }, L('off')),
        pr.pendingSettled('climate.y', { temperature: 21.5 }, { state: 'heat', attributes: { temperature: 21 } }),
        pr.pendingSettled('light.x', { on: true, kelvin: 4500, held: true }, L('on', { color_temp_kelvin: 4500 })),
        pr.pendingSettled('light.x', { held: true }, L('on')),
      ], [false, true, false, false, false, true, true, false, true, false]);
    }
    // ── The pending bookkeeping a host keeps, as pure functions ──
    {
      const L = (state, a = {}) => ({ state, attributes: { supported_color_modes: ['color_temp', 'brightness'], ...a } });
      const S = { 'light.x': L('on', { brightness: 128, color_temp_kelvin: 3000 }), 'climate.y': { state: 'heat', attributes: { temperature: 21 } } };
      const m0 = {};
      const m1 = pr.pendingAsk(m0, 'light.x', { on: true, kelvin: 4500 }, 1000);
      const m1b = pr.pendingAsk(m1, 'light.x', { on: true, kelvin: 4500 }, 1100);
      const m2 = pr.pendingHold(m1, 'light.x', true, 1200);
      const m3 = pr.pendingAsk(m2, 'light.x', { on: true, brightness: 70 }, 1300);
      eq('pendingAsk: the values asked replace the last, a held look stays; the same map when nothing changes; pendingHold sets and clears the look', [
        m0 !== m1, m1['light.x'].kelvin, m1b === m1, m2['light.x'].held, m3['light.x'].kelvin, m3['light.x'].brightness, m3['light.x'].held,
        pr.pendingHold(m2, 'light.x', true, 1200) === m2, pr.pendingHold(m1, 'light.x', false, 1250) === m1,
        pr.pendingHold(m3, 'light.x', false, 1400)['light.x'].held, pr.pendingHold(pr.pendingHold({}, 'light.z', true, 0), 'light.z', false, 1)['light.z'],
        JSON.stringify(m0),
      ], [true, 4500, true, true, undefined, 70, true, true, true, undefined, undefined, '{}']);
      const s1 = pr.pendingSettle(m1, S, 1500);
      const s2 = pr.pendingSettle(m1, { ...S, 'light.x': L('on', { color_temp_kelvin: 4500 }) }, 1500);
      const s3 = pr.pendingSettle(m1, S, 1000 + pr.PENDING_MS);
      const held = pr.pendingHold({}, 'light.x', true, 1000);
      eq('pendingSettle: kept while Home Assistant has not answered (the same map), gone once it has, or PENDING_MS after it was asked; a held look ends PENDING_MS after the last hold or drag, never by a state',
        [s1 === m1, s2['light.x'], s3['light.x'], pr.pendingSettle(held, S, 4999) === held, pr.pendingSettle(held, S, 5000)['light.x'],
          pr.pendingSettle(pr.pendingAsk(held, 'light.x', { on: true, brightness: 50 }, 4000), S, 6000)['light.x']?.held, pr.pendingSettle({}, S, 9) !== undefined],
        [true, undefined, undefined, true, undefined, true, true]);
      eq('pendingNextExpiry: the earliest time something must go, undefined when nothing is pending',
        [pr.pendingNextExpiry({}), pr.pendingNextExpiry(m1), pr.pendingNextExpiry(pr.pendingAsk(m1, 'climate.y', { temperature: 22 }, 500)), pr.pendingNextExpiry(held)],
        [undefined, 1000 + pr.PENDING_MS, 500 + pr.PENDING_MS, 1000 + pr.PENDING_MS]);
    }
    // ── A finger resting on a held button; a refused call; a colour not answered yet ──
    {
      const h0 = pr.pendingHold({}, 'light.x', true, 1000);
      const h1 = pr.pendingHold(h0, 'light.x', true, 3000);
      eq('pendingHold: held again while held counts from then (a resting finger keeps the look past PENDING_MS); the same map at the same time',
        [h1 !== h0, h1['light.x'].heldAt, pr.pendingHold(h1, 'light.x', true, 3000) === h1, pr.pendingSettle(h1, {}, 1000 + pr.PENDING_MS)['light.x']?.held,
          pr.pendingSettle(h1, {}, 3000 + pr.PENDING_MS)['light.x']], [true, 3000, true, true, undefined]);
      const asked = pr.pendingAsk(h1, 'light.x', { on: true, brightness: 40 }, 3100);
      const gripped = pr.pendingGrip(pr.pendingAsk({}, 'light.y', { on: false }, 10), 'light.y', true, 20);
      eq('pendingDrop: a refused call\'s values go at once; a held look and a grip stay; the same map when nothing was asked',
        [pr.pendingDrop(asked, 'light.x')['light.x'], pr.pendingDrop(gripped, 'light.y')['light.y'], pr.pendingDrop(h0, 'light.x') === h0, pr.pendingDrop({}, 'light.z') !== undefined,
          JSON.stringify(pr.pendingDrop(pr.pendingAsk({}, 'light.z', { on: true }, 5), 'light.z'))],
        [{ held: true, heldAt: 3100 }, { grip: true, gripAt: 20 }, true, true, '{}']);
      const RGBW = { 'light.r': { state: 'on', attributes: { supported_color_modes: ['rgbw'], color_mode: 'rgbw', rgbw_color: [255, 0, 0, 50], rgb_color: [255, 0, 0], hs_color: [0, 100] } },
        'light.ww': { state: 'on', attributes: { supported_color_modes: ['rgbww'], color_mode: 'rgbww', rgbww_color: [255, 0, 0, 10, 20], hs_color: [0, 100] } } };
      const ov = pr.overlayPending(RGBW, { 'light.r': { on: true, hue: 120, saturation: 100, at: 1 }, 'light.ww': { on: true, hue: 240, saturation: 100, at: 1 } });
      const ovw = pr.overlayPending(RGBW, { 'light.r': { on: true, hue: 120, saturation: 100, white: 40, at: 1 } });
      eq('overlayPending: a colour asked is laid over as RGB too (rgb_color, and an RGBW / RGBWW light\'s colour with its white kept), so a white set next keeps it',
        [ov['light.r'].attributes.rgb_color, ov['light.r'].attributes.rgbw_color, ov['light.ww'].attributes.rgbww_color, pr.whiteData(ov['light.r'], 40),
          ovw['light.r'].attributes.rgbw_color, RGBW['light.r'].attributes.rgbw_color, pr.hsToRgb(0, 100), pr.hsToRgb(60, 50), pr.hsToRgb(300, 0)],
        [[0, 255, 0], [0, 255, 0, 50], [0, 0, 255, 10, 20], { rgbw_color: [0, 255, 0, 102] }, [0, 255, 0, 102], [255, 0, 0, 50], [255, 0, 0], [255, 255, 128], [255, 255, 255]]);
      eq('ghostClick: the first pointer click after a release that acted, with no pointer pressed since, is its ghost — however late it comes (800 ms), up to GHOST_CLICK_MS, when the mark is forgotten; a click after a new press is a person\'s tap, however soon (50 ms); a keyboard or scripted click (detail 0) never; nothing acted yet, never',
        [pr.GHOST_CLICK_MS, pr.ghostClick(1, 1500, 1000, false), pr.ghostClick(1, 1800, 1000, false), pr.ghostClick(1, 1999, 1000, false), pr.ghostClick(1, 2000, 1000, false),
          pr.ghostClick(1, 1050, 1000, true), pr.ghostClick(0, 1100, 1000, false), pr.ghostClick(1, 5, -Infinity, false)],
        [1000, true, true, true, false, false, false, false]);
    }
    // ── The warm–cool slider's stops: multiples of 50 inside the light's range, its ends reachable ──
    eq('kelvinStops: the range\'s ends and every multiple of 50 between; kelvinStopIndex the nearest', [
      pr.kelvinStops([2202, 6535]).slice(0, 3), pr.kelvinStops([2202, 6535]).slice(-3), pr.kelvinStops([2202, 6535]).length,
      pr.kelvinStops([2200, 6500]).length, pr.kelvinStops([2200, 6500])[0], pr.kelvinStops([2200, 6500]).at(-1),
      pr.kelvinStops([2202, 6535]).slice(1, -1).every(k => k % 50 === 0),
      pr.kelvinStopIndex(3000, pr.kelvinStops([2202, 6535])), pr.kelvinStopIndex(9000, pr.kelvinStops([2202, 6535])), pr.kelvinStopIndex(2210, pr.kelvinStops([2202, 6535])),
    ], [[2202, 2250, 2300], [6450, 6500, 6535], 88, 87, 2200, 6500, true, 16, 87, 0]);
    // ── A key repeat or a resting drag: throttled, with the last value always sent ──
    {
      const t1 = pr.throttleStep(undefined, 60, 1000, false);
      const t2 = pr.throttleStep(t1.t, 70, 1050, false);
      const t3 = pr.throttleStep(t2.t, 70, 1210, false);
      const t4 = pr.throttleStep(t3.t, 70, 1300, true);
      const t5 = pr.throttleStep(t3.t, 80, 1300, true);
      eq('throttleStep: the first value sent at once; the next within SEND_MS waits, with how long to wait for the trailing send; a final value sent unless it was the last',
        [t1.send, t2.send, t2.waitMs, t3.send, t4.send, t4.waitMs, t5.send], [true, false, 150, true, false, undefined, true]);
      // The entity may move after a slider is let go: the same value chosen again must go.
      eq('throttleStep: a final value sent is forgotten, so the same value later is sent again; a value sent mid-gesture is remembered',
        [t5.t.sent, pr.throttleStep(t5.t, 80, 5000, false).send, pr.throttleStep(t3.t, 70, 5000, false).send], [undefined, true, false]);
      const h = pr.pressHold(pr.pressBegin({ x: 0, y: 100, now: 0, dim: true, on: true, pct: 50 }), 400).press;
      const m1 = pr.pressMove(h, { x: 0, y: 90, now: 500, height: 100 });
      const m2 = pr.pressMove(m1.press, { x: 0, y: 80, now: 550, height: 100 });
      eq('pressFlush: a held drag resting on a value not sent yet sends it; nothing when it was sent or the press is not held',
        [m2.send, pr.pressFlush(m2.press, 700).send, pr.pressFlush(pr.pressFlush(m2.press, 700).press, 800).send, pr.pressFlush(m1.press, 700).send,
          pr.pressFlush(pr.pressBegin({ x: 0, y: 0, now: 0, dim: true, on: true, pct: 50 }), 10).send],
        [false, 70, undefined, undefined, undefined]);
    }
    eq('nextSetpoint keeps to the thermostat\'s own step (a 0.25 grid stays on it) and never moves the other way from outside its range', [
      pr.nextSetpoint(21, 1, { step: 0.25 }), pr.nextSetpoint(21.25, -1, { step: 0.25 }), pr.nextSetpoint(0.1, 1, { step: 0.1, min: 0 }),
      pr.nextSetpoint(10, -1, { min: 16 }), pr.nextSetpoint(40, 1, { max: 30 }), pr.nextSetpoint(40, -1, { max: 30 }),
    ], [21.25, 21, 0.2, 10, 40, 30]);
    {
      // A fill of the wrong kind draws nothing; a list fill is capped.
      const KB = { ofn: { kind: 'climate' }, adal: { kind: 'light' }, lights: { kind: 'light', list: true } };
      const kd = dc.compileDesign({ name: 'Herbergi', panel: true, screen: { width: 464, height: 404 }, blanks: KB, root: { type: 'canvas', children: [
        { type: 'stepper', blank: 'ofn', at: at(1, 1, 12, 1) },
        { type: 'button', blank: 'adal', at: at(1, 2, 4, 2) },
        { type: 'slider', of: 'brightness', blank: 'adal', at: at(1, 4, 12, 1) },
        { type: 'slider', of: 'color_temp', blank: 'adal', at: at(1, 5, 12, 1) },
        { type: 'each', of: 'lights', at: at(1, 6, 12, 4), children: [{ type: 'button', blank: 'item' }] },
      ] } });
      ok('the kind check panel validates', kd.ok, JSON.stringify(kd.errors));
      const wrong = xp.expandFree(kd, { ...S0, 'lock.dyr': { state: 'locked', attributes: {} } }, { fill: { ofn: 'light.stofa_loft', adal: 'lock.dyr', lights: ['lock.dyr', 'light.stofa_lampi'] } });
      const many = xp.expandFree(kd, S0, { fill: { lights: Array.from({ length: 500 }, (_, i) => `light.ljos_${i}`) } });
      eq('a stepper filled with a light and a brightness or warm–cool slider with a lock draw nothing; a button with a lock is drawn in the offline look, with its name and no word; a list of 500 draws the first MAX_FILL_ITEMS (40)', [
        wrong.root.children.map(c => c.path), wrong.root.children.find(c => c.path === 'root.children.4').children.map(c => c.children.length),
        (({ reading, word, name }) => [reading.available, word, name])(wrong.root.children.find(c => c.path === 'root.children.1')),
        xp.MAX_FILL_ITEMS, many.root.children.find(c => c.path === 'root.children.4').children.length,
      ], [['root.children.1', 'root.children.4'], [1, 1], [false, undefined, 'lock.dyr'], 40, 40]);
    }
    {
      // Words a screen reader needs.
      const kx = xp.expandFree(cp, S0, { fill: FILL, labels: { ...rl.ENGLISH_ROLE_LABELS, colourTemp: 'colour temperature', dimHint: 'Arrow keys change the brightness.' } });
      const kel2 = kx.root.children.find(c => c.path === 'root.children.7');
      const k2 = draw({ root: kel2, bound: 0, tileStyle: {} }).replace(/"/g, '');
      const lb = kx.root.children.find(c => c.path === 'root.children.4').children[0].children[0];
      const b2 = draw({ root: lb, bound: 0, tileStyle: {} }).replace(/"/g, '');
      const st2 = draw({ root: kx.root.children.find(c => c.path === 'root.children.8'), bound: 0, tileStyle: {} }).replace(/"/g, '');
      const odd = xp.expandFree(cp, { ...S0, 'light.stofa_loft': { ...S0['light.stofa_loft'], attributes: { ...S0['light.stofa_loft'].attributes, min_color_temp_kelvin: 2202, max_color_temp_kelvin: 6535, color_temp_kelvin: 6535 } } }, { fill: FILL });
      const ko = draw({ root: odd.root.children.find(c => c.path === 'root.children.7'), bound: 0, tileStyle: {} }).replace(/"/g, '');
      ok('the warm–cool slider is named "<light> colour temperature" and steps over its stops (0 – 86 on 2200–6500, at 3000 the 16th); a dimming button says arrow keys dim it; the setpoint is a polite live region',
        k2.includes(' colour temperature aria-valuetext') && k2.includes('min=0 max=86 step=1') && k2.includes('.value=16') && k2.includes('aria-valuetext=3000 K')
        && b2.includes('aria-description=Arrow keys change the brightness.') && st2.includes('<span class=dz-step-val aria-live=polite>21.0°</span>'), [k2, b2, st2].join('\n'));
      ok('…on a 2202–6535 K light at 6535 K the slider is at its last stop, 87, and says 6535 K', ko.includes('min=0 max=87 step=1') && ko.includes('.value=87') && ko.includes('aria-valuetext=6535 K'), ko);
    }
    {
      // Pages: a second screen drawn in place of the main one; the More box; go; the new controls.
      const SP = {
        'light.eldhus_rond': { state: 'on', attributes: { friendly_name: 'Eldhús rönd', supported_color_modes: ['rgbw'], color_mode: 'rgbw', rgbw_color: [255, 0, 0, 51],
          hs_color: [0, 100], brightness: 128, effect: 'Regnbogi', effect_list: ['Regnbogi', 'Kerti'] } },
        'light.eldhus_loft': { state: 'on', attributes: { friendly_name: 'Eldhús loft', supported_color_modes: ['color_temp'], brightness: 255 } },
        'script.eldhus_kaffi': { state: 'off', attributes: { friendly_name: 'Eldhús kaffi' } },
        'fan.eldhus_vifta': { state: 'on', attributes: { friendly_name: 'Eldhús vifta', percentage: 67, percentage_step: 33.333333333333336 } },
      };
      const PD = { name: 'Eldhús', panel: true, screen: { width: 464, height: 404 }, blanks: { lights: { kind: 'light', list: true } },
        pages: { meira: { title: 'Meira', root: { type: 'canvas', children: [
          { type: 'button', entity: 'script.eldhus_kaffi', name: 'Kaffi', at: at(1, 1, 4, 3) },
          { type: 'button', entity: 'light.eldhus_rond', effect: 'Regnbogi', at: at(5, 1, 4, 3) },
          { type: 'button', entity: 'light.eldhus_rond', effect: 'Kerti', name: 'Kertaljós', at: at(9, 1, 4, 3) },
          { type: 'slider', of: 'hue', entity: 'light.eldhus_rond', at: at(1, 4, 12, 1) },
          { type: 'slider', of: 'white', entity: 'light.eldhus_rond', at: at(1, 5, 12, 1) },
          { type: 'slider', of: 'white', entity: 'light.eldhus_loft', at: at(1, 6, 12, 1) },
          { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', at: at(1, 7, 12, 1) },
          { type: 'slider', of: 'hue', entity: 'light.eldhus_loft', at: at(1, 8, 12, 1) },
          { type: 'button', go: 'back', at: at(1, 9, 3, 2) },
        ] } } },
        root: { type: 'canvas', children: [
          { type: 'button', entity: 'light.eldhus_rond', more: 'meira', at: at(1, 1, 4, 3) },
          { type: 'each', of: 'lights', at: at(5, 1, 8, 3), children: [{ type: 'button', blank: 'item' }] },
          { type: 'button', go: 'meira', at: at(1, 9, 3, 2) },
        ] } };
      const cpd = dc.compileDesign(PD);
      ok('the pages panel validates', cpd.ok, JSON.stringify(cpd.errors));
      const LBL = { ...rl.ENGLISH_ROLE_LABELS, more: 'More', back: 'Back', hue: 'colour', white: 'white', speed: 'speed' };
      const NAME = (id) => SP[id]?.attributes.friendly_name;
      const FILLP = { lights: [{ entity: 'light.eldhus_loft', more: 'meira' }, { entity: 'light.eldhus_rond', more: 'kjallari' }] };
      const main = xp.expandFree(cpd, SP, { fill: FILLP, labels: LBL, entityName: NAME });
      const page = xp.expandFree(cpd, SP, { fill: FILLP, labels: LBL, entityName: NAME, page: 'meira' });
      const nopage = xp.expandFree(cpd, SP, { fill: FILLP, labels: LBL, entityName: NAME, page: 'kjallari' });
      eq('expandFree with page: the page\'s root drawn as the panel\'s screen, its paths pages.<name>.root…; an unknown page or none is the main one', [
        main.root.path, main.root.fit, main.root.rows, page.root.path, page.root.fit, page.root.rows, page.root.children.map(c => c.path).slice(0, 3),
        nopage.root.path, xp.expandFree(cpd, SP, { fill: FILLP, page: 'back' }).root.path, xp.expandFree(cpd, SP, { fill: FILLP, page: 'constructor' }).root.path,
      ], ['root', true, 10, 'pages.meira.root', true, 10, ['pages.meira.root.children.0', 'pages.meira.root.children.1', 'pages.meira.root.children.2'], 'root', 'root', 'root']);
      const [rond, list, more] = main.root.children;
      eq('the More box: on a button with more (its own, or its fill item\'s), named "More: <name>"; a fill item naming no page has none; a go button turns the page', [
        rond.more, list.children.map(c => c.children[0].more), more.go, more.name, more.iconName, more.word, more.reading, more.entityId,
      ], [{ page: 'meira', label: 'More: Eldhús rönd' }, [{ page: 'meira', label: 'More: Eldhús loft' }, undefined], 'meira', 'More', 'mdi:dots-horizontal', undefined,
        { text: '', available: true }, undefined]);
      const [kaffi, regnbogi, kerti, hue, white, whiteNone, speed, hueNone, back] = page.root.children;
      eq('a script button: no word, no on, a script icon, momentary; an effect button: its name, on while the light runs that effect; Back', [
        [kaffi.word, kaffi.reading.on, kaffi.reading.available, kaffi.iconName, kaffi.momentary],
        [regnbogi.name, regnbogi.effect, regnbogi.reading.on, regnbogi.word, regnbogi.iconName], [kerti.name, kerti.reading.on],
        [back.go, back.name, back.iconName],
      ], [[undefined, undefined, true, 'mdi:script-text-outline', true], ['Regnbogi', 'Regnbogi', true, undefined, 'mdi:creation'], ['Kertaljós', false], ['back', 'Back', 'mdi:arrow-left']]);
      eq('the new sliders: hue off hs_color, white off the white channel (disabled on a light with none), speed a stop on the fan\'s step', [
        [hue.of, hue.reading.value, hue.reading.available, hue.label, hue.min, hue.max],
        [white.of, white.reading.value, white.reading.available, white.label], [whiteNone.reading.available, hueNone.reading.available],
        [speed.of, speed.reading.value, speed.reading.text, speed.step, speed.label],
      ], [['hue', 0, true, 'Eldhús rönd colour', undefined, undefined], ['white', 20, true, 'Eldhús rönd white'], [false, false],
        ['speed', 67, '67%', 33.333333333333336, 'Eldhús vifta speed']]);
      const pen = xp.expandFree(cpd, SP, { fill: FILLP, labels: LBL, entityName: NAME, page: 'meira', pending: { 'light.eldhus_rond': { hue: 200, white: 80 }, 'fan.eldhus_vifta': { percentage: 0 } } });
      eq('…pending: the hue, the white and the speed asked for are drawn', [pen.root.children[3].reading.value, pen.root.children[4].reading.value, pen.root.children[6].reading.value], [200, 80, 0]);
      const q = (x) => draw(x).replace(/"/g, '');
      const one = (n) => q({ root: n, bound: 0, tileStyle: {} });
      const placed = (n) => q({ root: { type: 'canvas', children: [n], style: {}, path: 'root', rows: 10, fit: true }, bound: 0, tileStyle: {} });
      const mb = placed(rond);
      ok('render: a button with more is the button (dz-has-more) and after it a <button class=dz-more> named More: …, three dots, offset by the item\'s padding',
        mb.includes('dz-btn dz-on dz-has-more') && /<\/button><button class=dz-more [^>]*aria-label=More: Eldhús rönd/.test(mb) && mb.includes('.icon=mdi:dots-horizontal')
        && mb.includes('margin:calc(8% / 4)'), mb);
      const lc = q({ root: list, bound: 0, tileStyle: {} });
      ok('…in a list cell, no offset', lc.includes('class=dz-more ') && lc.includes('aria-label=More: Eldhús loft') && !lc.includes('margin:calc'), lc);
      ok('…a button without more draws as before (no dz-has-more, no dz-more)', !one(list.children[1].children[0]).includes('dz-more') && !one(list.children[1].children[0]).includes('dz-has-more'));
      const gb = one(back), sb = one(kaffi), eb = one(regnbogi);
      ok('…a go button: no pressed state, no word; a script button: no pressed state, dz-script; an effect button: aria-pressed and dz-on while on',
        !/aria-pressed=(true|false)/.test(gb) && !gb.includes('dz-btn-word') && gb.includes('dz-go') && gb.includes('<span class=dz-btn-name>Back</span>')
        && !/aria-pressed=(true|false)/.test(sb) && sb.includes('dz-script') && !sb.includes('dz-btn-word')
        && eb.includes('aria-pressed=true') && eb.includes('dz-on'), [gb, sb, eb].join('\n'));
      const hs = one(hue), ws = one(white), wn = one(whiteNone), ss = one(speed);
      ok('…the strips: a hue strip 0–359 named "<light> colour", a white strip 0–100 (disabled on a light with none), a speed strip over the stops (0–3, at 2: 67%)',
        hs.includes('class=dz-slider dz-kelvin dz-hue ') && hs.includes('min=0 max=359 step=1') && hs.includes('.value=0') && hs.includes('aria-label=Eldhús rönd colour') && hs.includes('aria-valuetext=0°')
        && ws.includes('dz-kelvin dz-white') && ws.includes('min=0 max=100 step=1') && ws.includes('.value=20') && ws.includes('aria-valuetext=20%') && !ws.includes(' disabled')
        && wn.includes(' disabled') && ss.includes('dz-kelvin dz-speed') && ss.includes('min=0 max=3 step=1') && ss.includes('.value=2') && ss.includes('aria-valuetext=67%'), [hs, ws, wn, ss].join('\n'));
      ok('…placed on a canvas, a strip fills its box as the warm–cool one does', placed(hue).includes('dz-cv-slider dz-cv-kelvin') && placed(speed).includes('dz-cv-slider dz-cv-kelvin'), placed(hue));
      {
        const DD = dc.compileDesign({ name: 'Tími', panel: true, screen: { width: 464, height: 404 }, blanks: { senur: { kind: 'scene', list: true } }, root: { type: 'canvas', children: [
          { type: 'button', entity: 'script.eldhus_timi', name: '1 klst', data: { hours: 'HOURS-ONE' }, at: at(1, 1, 4, 3) },
          { type: 'each', of: 'senur', at: at(5, 1, 8, 3), children: [{ type: 'button', blank: 'item', data: { hours: 'HOURS-FOUR' } }] },
        ] } });
        const SD = { ...SP, 'script.eldhus_timi': { state: 'off', attributes: { friendly_name: 'Eldhús tími' } } };
        const dx = xp.expandFree(DD, SD, { fill: { senur: ['script.eldhus_timi', 'light.eldhus_loft'] }, labels: LBL, entityName: NAME });
        const [tb, tl] = dx.root.children;
        const markup = q(dx);
        eq('a script button keeps its data for the call (a frozen copy), a blank filled with a script too, one filled with a light none', [
          tb.scriptData, Object.isFrozen(tb.scriptData), tl.children[0].children[0].scriptData, tl.children[1].children[0].scriptData,
        ], [{ hours: 'HOURS-ONE' }, true, { hours: 'HOURS-FOUR' }, undefined]);
        ok('…and its data is never drawn: not in the markup, no style, no attribute', !markup.includes('HOURS') && !markup.includes('hours'), markup);
        const CD = dc.compileDesign({ name: 'Vifta', panel: true, screen: { width: 464, height: 404 }, blanks: { rofar: { kind: 'switch', list: true } }, root: { type: 'canvas', children: [
          { type: 'button', entity: 'fan.eldhus_vifta', cycle: true, at: at(1, 1, 4, 3) },
          { type: 'button', entity: 'fan.eldhus_vifta', at: at(5, 1, 4, 3) },
          { type: 'each', of: 'rofar', at: at(1, 4, 12, 3), children: [{ type: 'button', blank: 'item', cycle: true }] },
        ] } });
        const LC = { ...LBL, low: 'Low', mid: 'Mid', high: 'High' };
        const cx = (st) => xp.expandFree(CD, { ...SP, 'fan.eldhus_vifta': st }, { fill: { rofar: ['light.eldhus_loft'] }, labels: LC, entityName: NAME });
        const c67 = cx(SP['fan.eldhus_vifta']), cOff = cx({ state: 'off', attributes: { friendly_name: 'Eldhús vifta', percentage: 67, percentage_step: 100 / 3 } });
        const cGone = cx({ state: 'unavailable', attributes: { friendly_name: 'Eldhús vifta' } });
        const [cb, plain, cl] = c67.root.children;
        eq('a cycle button: its speed as the word (Mid at 67 of three speeds, Off when off), on while the fan runs, Offline when gone; a plain fan button toggles as before; a blank filled with a light ignores cycle', [
          cb.cycle, cb.word, cb.reading.on, cOff.root.children[0].word, cOff.root.children[0].reading.on, cGone.root.children[0].word, cGone.root.children[0].reading.available,
          plain.cycle, cl.children[0].children[0].cycle,
        ], [true, 'Mid', true, 'Off', false, 'Offline', false, undefined, undefined]);
        const cm = drawR({ root: cb, bound: 0, tileStyle: {} }), pm = drawR({ root: plain, bound: 0, tileStyle: {} });
        ok('…drawn with the on look, named "<name>, <word>" in the rendered markup; a plain fan button has no label of its own',
          cm.includes('dz-btn dz-on') && cm.includes('aria-label=Eldhús vifta, Mid') && !pm.includes('aria-label'), [cm, pm].join('\n'));
      }
    }
    {
      // A slider's name and its caption; of: saturation; a brightness slider never sends 0.
      const ID = 'light.eldhus_rond';
      const HSL = (hs, state = 'on') => ({ state, attributes: { friendly_name: 'Eldhús rönd', supported_color_modes: ['hs'], color_mode: 'hs', ...(hs ? { hs_color: hs } : {}) } });
      eq('satOf: the saturation off hs_color, whole, 0–100; 0 when none', [
        pr.satOf(HSL([10, 40.4])), pr.satOf(HSL(undefined)), pr.satOf(undefined), pr.satOf(HSL([10, 140])), pr.satOf(HSL([10, -3]))], [40, 0, 0, 100, 0]);
      const MODE = (color_mode, hs) => ({ state: 'on', attributes: { supported_color_modes: ['hs', 'color_temp'], ...(color_mode ? { color_mode } : {}), hs_color: hs } });
      eq('hueData keeps the light\'s saturation only in a colour mode (hs, xy, rgb, rgbw, rgbww) and above 0; in color_temp, white, brightness, onoff or no mode it sends 100', [
        ...['hs', 'xy', 'rgb', 'rgbw', 'rgbww', 'color_temp', 'white', 'brightness', 'onoff', undefined, 'unknown'].map(m => pr.hueData(120, MODE(m, [10, 40])).hs_color[1]),
        pr.hueSat(MODE('hs', [10, 40])), pr.hueSat(MODE('color_temp', [10, 40])), pr.hueSat(MODE('hs', [10, 0])), pr.hueSat(undefined)],
        [40, 40, 40, 40, 40, 100, 100, 100, 100, 100, 100, 40, 100, 100, 100]);
      eq('hueData sends 100 from 0 or none; satData keeps the light\'s hue (0 when none)', [
        pr.hueData(120, HSL([10, 40])), pr.hueData(120, HSL([10, 0])), pr.hueData(120), pr.hueData(400, HSL([10, 55.6])),
        pr.satData(HSL([200, 30]), 55), pr.satData(HSL(undefined), 70), pr.satData(undefined, 140), pr.satData(HSL([200.4, 30]), -3)], [
        { hs_color: [120, 40] }, { hs_color: [120, 100] }, { hs_color: [120, 100] }, { hs_color: [359, 56] },
        { hs_color: [200, 55] }, { hs_color: [0, 70] }, { hs_color: [0, 100] }, { hs_color: [200, 0] }]);
      const ov = (hs, p) => pr.overlayPending({ [ID]: HSL(hs) }, { [ID]: p })[ID].attributes.hs_color;
      eq('overlayPending: a hue keeps the saturation above 0 (100 from 0 or none); a saturation keeps the hue; both together', [
        ov([10, 40], { hue: 200 }), ov([10, 0], { hue: 200 }), ov(undefined, { hue: 200 }), ov([10, 40], { saturation: 60 }), ov(undefined, { saturation: 60 }),
        ov([10, 40], { hue: 50, saturation: 20 }), ov([10, 40], { hue: 50, saturation: 0 }),
        pr.overlayPending({ [ID]: MODE('color_temp', [10, 40]) }, { [ID]: { hue: 200 } })[ID].attributes.hs_color],
        [[200, 40], [200, 100], [200, 100], [10, 60], [0, 60], [50, 20], [50, 0], [200, 100]]);
      eq('pendingSettled: a saturation of 0 is answered by the light at 0 whatever hue it reports (no 4 s wait); above 0 the hue still counts', [
        pr.pendingSettled(ID, { on: true, hue: 200, saturation: 0 }, HSL([0, 0])), pr.pendingSettled(ID, { on: true, hue: 200, saturation: 0.6 }, HSL([0, 0])),
        pr.pendingSettled(ID, { on: true, hue: 200, saturation: 30 }, HSL([0, 30])), pr.pendingSettled(ID, { on: true, hue: 200, saturation: 0 }, HSL([0, 20]))],
        [true, true, false, false]);
      eq('pendingSettled: a saturation within 1 with the light on; pendingAsk keeps it', [
        pr.pendingSettled(ID, { saturation: 60 }, HSL([10, 60.8])), pr.pendingSettled(ID, { saturation: 60 }, HSL([10, 58])),
        pr.pendingSettled(ID, { saturation: 60 }, HSL([10, 60], 'off')), pr.pendingAsk({}, ID, { on: true, saturation: 30 }, 5)[ID].saturation], [true, false, false, 30]);
      // A slider held: its value stays however long the thumb rests, and stands PENDING_MS from the release.
      {
        const B = 'light.eldhus_birta', S0 = { [B]: { state: 'on', attributes: { brightness: 102 } } };
        const g1 = pr.pendingAsk({}, B, { on: true, brightness: 70 }, 1000);
        const g2 = pr.pendingGrip(g1, B, true, 1000);
        const held = pr.pendingSettle(g2, S0, 9000);
        const g3 = pr.pendingGrip(held, B, false, 9000);
        eq('pendingGrip: a slider held keeps its pending value past PENDING_MS (still there 8 s on); let go, the value stands PENDING_MS from the release; the grip itself goes GRIP_MS after it began; asking and a held look keep the grip; the same map when nothing changes', [
          pr.GRIP_MS, g2[B].grip, g2[B].gripAt, held[B]?.brightness, g3[B].grip, g3[B].at,
          pr.pendingSettle(g3, S0, 12999)[B]?.brightness, pr.pendingSettle(g3, S0, 13000)[B],
          pr.pendingNextExpiry(g2), pr.pendingNextExpiry(g3), pr.pendingSettle(g2, S0, 1000 + pr.GRIP_MS)[B],
          pr.pendingAsk(g2, B, { on: true, brightness: 50 }, 2000)[B].grip, pr.pendingHold(g2, B, true, 2000)[B].grip,
          pr.pendingGrip(g2, B, true, 5000) === g2, pr.pendingGrip(g1, B, false, 5000) === g1,
          pr.pendingSettle(g2, { [B]: { state: 'on', attributes: { brightness: 179 } } }, 2000)[B]?.brightness],
          [60000, true, 1000, 70, undefined, 9000, 70, undefined, 61000, 13000, undefined, true, true, true, true, undefined]);
      }
      const CT = (hs) => ({ state: 'on', attributes: { supported_color_modes: ['hs', 'color_temp'], color_mode: 'color_temp', color_temp_kelvin: 2700, hs_color: hs } });
      eq('hueData keeps a pending saturation as it is (0 too); only a light that is really white gets 100', [
        pr.hueData(120, HSL([10, 0]), 0), pr.hueData(120, HSL([10, 0])), pr.hueData(120, HSL([10, 40]), 25), pr.hueData(120, CT([30, 50]), 0), pr.hueData(120, CT([30, 50]))],
        [{ hs_color: [120, 0] }, { hs_color: [120, 100] }, { hs_color: [120, 25] }, { hs_color: [120, 0] }, { hs_color: [120, 100] }]);
      eq('a saturation from white or colour temperature: the hue as a colour is 0, not the white point\'s (satData [0, 60]); colourHue / colourSat read a colour mode only', [
        pr.satData(CT([30, 50]), 60), pr.colourHue(CT([30, 50])), pr.colourSat(CT([30, 50])), pr.colourHue(HSL([30, 50])), pr.colourSat(HSL([30, 50])),
        pr.overlayPending({ [ID]: CT([30, 50]) }, { [ID]: { saturation: 60 } })[ID].attributes.hs_color],
        [{ hs_color: [0, 60] }, 0, 0, 30, 50, [0, 60]]);
      const errs = (d) => { const v = dv.validateDesign(d); return v.ok ? [] : v.errors.map(e => `${e.path}: ${e.message}`); };
      const PN = (children) => ({ name: 'Eldhús', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children } });
      eq('a slider\'s name: on a panel and a free tile a capped string; a device design\'s slider has none; of: saturation drives a light', [
        errs(PN([{ type: 'slider', of: 'brightness', entity: ID, name: 'Birta', at: at(1, 1, 12, 1) }, { type: 'slider', of: 'saturation', entity: ID, name: 'Mettun', at: at(1, 2, 12, 1) }])),
        errs({ free: true, root: row({ type: 'slider', of: 'hue', entity: ID, name: 'Litur' }) }),
        errs({ root: row({ type: 'slider', role: 'brightness', name: 'Birta' }) }),
        errs({ free: true, root: row({ type: 'slider', of: 'white', entity: ID, name: 'x'.repeat(61) }, { type: 'slider', of: 'white', entity: ID, name: 3 }) }),
        errs({ free: true, root: row({ type: 'slider', of: 'saturation', entity: 'fan.eldhus_vifta' }, { type: 'slider', of: 'saturation', entity: ID, min: 10 }) }),
      ], [[], [], ['root.children[0].name: slider has no name'],
        ['root.children[0].name: name is at most 60 characters', 'root.children[1].name: name must be a string'],
        ['root.children[0].entity: a slider sets a light\'s saturation, so it cannot drive "fan" entities', 'root.children[1].min: a saturation slider runs from 0 to 100 %, so it has no min']]);
      const SN = {
        'light.eldhus_birta': { state: 'on', attributes: { friendly_name: 'Eldhús birta', supported_color_modes: ['brightness'], color_mode: 'brightness', brightness: 102 } },
        [ID]: { state: 'on', attributes: { friendly_name: 'Eldhús rönd', supported_color_modes: ['rgbw'], color_mode: 'rgbw', rgbw_color: [255, 0, 0, 0], hs_color: [355, 100], brightness: 255 } },
        'light.eldhus_loft': { state: 'on', attributes: { friendly_name: 'Eldhús loft', supported_color_modes: ['color_temp'], color_mode: 'color_temp', color_temp_kelvin: 3000, min_color_temp_kelvin: 2700, max_color_temp_kelvin: 6500, brightness: 255 } },
        'fan.eldhus_vifta': { state: 'on', attributes: { friendly_name: 'Eldhús vifta', percentage: 67, percentage_step: 100 / 3, supported_features: 1 } },
        'fan.bad_vifta': { state: 'on', attributes: { friendly_name: 'Bað vifta', percentage: 40, percentage_step: 20, supported_features: 1 } },
        'light.eldhus_slokkt': { state: 'off', attributes: { friendly_name: 'Eldhús slökkt', supported_color_modes: ['brightness'] } },
        'light.eldhus_dauf': { state: 'on', attributes: { friendly_name: 'Eldhús dauf', supported_color_modes: ['brightness'], color_mode: 'brightness', brightness: 26 } },
        'light.eldhus_hvitt': { state: 'on', attributes: { friendly_name: 'Eldhús hvítt', supported_color_modes: ['hs', 'color_temp'], color_mode: 'color_temp', color_temp_kelvin: 2700, hs_color: [30, 50], brightness: 200 } },
      };
      const ND = dc.compileDesign(PN([
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', name: 'Birta', at: at(1, 1, 12, 1) },
        { type: 'slider', of: 'white', entity: ID, name: 'Hvítt', at: at(1, 2, 12, 1) },
        { type: 'slider', of: 'saturation', entity: ID, name: 'Mettun', at: at(1, 3, 12, 1) },
        { type: 'slider', of: 'hue', entity: ID, name: 'Litur', at: at(1, 4, 12, 1) },
        { type: 'slider', of: 'color_temp', entity: 'light.eldhus_loft', name: 'Hlýtt', at: at(1, 5, 12, 1) },
        { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', name: 'Vifta', at: at(1, 6, 12, 1) },
        { type: 'slider', of: 'speed', entity: 'fan.bad_vifta', name: 'Bað', at: at(1, 7, 12, 1) },
        { type: 'slider', of: 'saturation', entity: 'light.eldhus_loft', at: at(1, 8, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', at: at(1, 9, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', min: 0, at: at(1, 10, 12, 1) },
      ]));
      const ND2 = dc.compileDesign(PN([
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', name: '   ', at: at(1, 1, 11, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', name: 'Birta', orientation: 'vertical', at: at(12, 1, 1, 3) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', name: 'Birta', thickness: 'l', at: at(1, 2, 11, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_slokkt', name: 'Slökkt', at: at(1, 3, 11, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', name: 'Hámark', max: 30, at: at(1, 4, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', max: 0.5, at: at(1, 5, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_birta', max: 1, at: at(1, 6, 12, 1) },
        { type: 'slider', of: 'brightness', entity: 'light.eldhus_dauf', name: 'Dauf', at: at(1, 7, 12, 1) },
        { type: 'slider', of: 'saturation', entity: 'light.eldhus_hvitt', name: 'Mettun', at: at(1, 8, 12, 1) },
      ]));
      ok('the named panels validate', ND.ok && ND2.ok, JSON.stringify([ND.errors, ND2.errors]));
      const LN = { ...rl.ENGLISH_ROLE_LABELS, hue: 'litur', white: 'hvítt', saturation: 'mettun', speed: 'hraði', low: 'Lágt', mid: 'Mið', high: 'Hátt', colourTemp: 'litahiti' };
      const NM = (id) => SN[id]?.attributes.friendly_name;
      const nx = [...xp.expandFree(ND, SN, { labels: LN, entityName: NM }).root.children, ...xp.expandFree(ND2, SN, { labels: LN, entityName: NM }).root.children];
      eq('a named slider: its caption is the name and the value (brightness, white and saturation "N %", hue "N°", warm–cool "N K", speed the cycle word of a three-speed fan, else "N %"), and its label the name', [
        nx.filter((_, i) => i < 7).map(c => [c.caption, c.label])], [[['Birta 40 %', 'Birta'], ['Hvítt 0 %', 'Hvítt'], ['Mettun 100 %', 'Mettun'], ['Litur 355°', 'Litur'], ['Hlýtt 3000 K', 'Hlýtt'], ['Vifta Mið', 'Vifta'], ['Bað 40 %', 'Bað']]]);
      eq('…without a name no caption; a saturation slider: the saturation off hs_color, the hue for its track, disabled on a light with no colour, named "<light> mettun"', [
        nx.filter((_, i) => i >= 7 && i < 10).map(c => c.caption), [nx[2].of, nx[2].reading.value, nx[2].reading.text, nx[2].reading.available, nx[2].hue],
        [nx[7].reading.available, nx[7].label]], [[undefined, undefined, undefined], ['saturation', 100, '100%', true, 355], [false, 'Eldhús loft mettun']]);
      eq('a brightness slider\'s lowest value is 1 unless the design sets min (0 kept)', [nx[0].min, nx[8].min, nx[9].min, drn.sliderRange(nx[8]).lo, drn.sliderRange(nx[9]).lo], [1, 1, 0, 1, 0]);
      eq('a name of only spaces is no name; a vertical or thick named slider draws no caption but is named by it; a light that is off says the off word alone (not "1 %"), and a max below its level what the thumb shows', [
        [nx[10].caption, nx[10].label], [nx[11].caption, nx[11].label], [nx[12].caption, nx[12].label], nx[13].caption, nx[14].caption],
        [[undefined, 'Eldhús birta'], [undefined, 'Birta'], [undefined, 'Birta'], 'Slökkt Off', 'Hámark 30 %']);
      eq('a saturation slider on a light in colour temperature reads 0 (no colour), its track from the strip\'s start (hue 0), not the white point\'s', [
        nx[18].reading.value, nx[18].reading.text, nx[18].hue, nx[18].reading.available, nx[18].caption], [0, '0%', 0, true, 'Mettun 0 %']);
      eq('…max at or below 1 with no min keeps today\'s bounds (no floor): 0–max', [nx[15].min, drn.sliderRange(nx[15]).lo, nx[16].min, drn.sliderRange(nx[16]).lo], [undefined, 0, undefined, 0]);
      const pen = xp.expandFree(ND, SN, { labels: LN, entityName: NM, pending: { [ID]: { saturation: 30, white: 80, hue: 120 }, 'light.eldhus_loft': { kelvin: 4000 }, 'fan.bad_vifta': { percentage: 60 } } }).root.children;
      eq('…the caption follows what is pending', [pen[1].caption, pen[2].caption, pen[3].caption, pen[4].caption, pen[6].caption], ['Hvítt 80 %', 'Mettun 30 %', 'Litur 120°', 'Hlýtt 4000 K', 'Bað 60 %']);
      const one = (n) => drawR({ root: { type: 'canvas', children: [n], style: {}, path: 'root', rows: 10, fit: true }, bound: 0, tileStyle: {} });
      const bm = one(nx[0]), sm = one(nx[2]), hm = one(nx[3]), un = one(nx[8]);
      ok('render: a named slider draws its caption inside its box (aria-hidden), named by its name; saturation a strip 0–100 with the hue on its track; an unnamed slider has no caption',
        bm.includes('<span class=dz-cap aria-hidden=true>Birta 40 %</span>') && bm.includes('aria-label=Birta') && bm.includes('class=dz-ctl dz-named')
        && sm.includes('dz-kelvin dz-saturation') && sm.includes('min=0 max=100 step=1') && sm.includes('--dz-hue:355') && sm.includes('aria-label=Mettun') && sm.includes('>Mettun 100 %</span>')
        && one(nx[2]).includes('dz-cv-kelvin') && hm.includes('>Litur 355°</span>')
        && !un.includes('dz-cap') && !un.includes('dz-named') && un.includes('min=1 max=100'), [bm, sm, hm, un].join('\n'));
      const dm = one(nx[17]), km = one(nx[4]), vm = one(nx[11]), tm = one(nx[12]);
      ok('…the caption moves to the inline end while the thumb is in the first third (brightness at 10 %, warm–cool at 3000 K of 2700–6500), else at the start; a vertical or thick slider draws none',
        dm.includes('<span class=dz-cap dz-cap-end aria-hidden=true>Dauf 10 %</span>') && km.includes('dz-cap dz-cap-end') && !bm.includes('dz-cap-end') && !hm.includes('dz-cap-end')
        && !vm.includes('dz-cap') && vm.includes('aria-label=Birta') && !tm.includes('dz-cap') && tm.includes('aria-label=Birta'), [dm, km, vm, tm].join('\n'));
    }
    eq('the main card redraws on a pending value at once (_designPending is local state)', up.LOCAL_RENDER_KEYS.includes('_designPending'), true);
  }

  console.log('\nroom panel — the panel card\'s config: legacyToDesign, panelSource, watching, the box');
  {
    const rp = req(join(process.cwd(), OUT, 'room-panel-logic.js'));
    const at = (x, y, w, h) => ({ x, y, w, h });
    const valid = (d) => { const r = dv.validateDesign(d); return r.ok ? true : r.errors.slice(0, 3); };
    const TYP = { type: 'custom:hdd-room-panel', title: 'Stofa', temperature: 'sensor.stofa_hiti', humidity: 'sensor.stofa_raki',
      lights: [
        { entity: 'light.stofa_loft', name: 'Loft', power: 'sensor.stofa_loft_afl', color_temp: true,
          scenes: [{ entity: 'scene.stofa_kvold', name: 'Kvöld', icon: 'mdi:weather-night' }, 'scene.stofa_lestur'] },
        'light.stofa_lampi', { entity: 'light.stofa_veggljos', name: 'Veggljós' }, { entity: 'switch.stofa_seria', icon: 'mdi:string-lights' }],
      heating: [{ entity: 'switch.stofa_golfhiti', name: 'Gólfhiti', power: ['sensor.stofa_golfhiti_afl', 'sensor.stofa_loft_afl'] }, 'climate.stofa_ofn'] };
    const typ = rp.legacyToDesign(TYP);
    const key = (c) => c.blank ?? c.sum ?? c.entity ?? c.of ?? null;
    eq('legacyToDesign: #89\'s config as a panel of 30 rows (a 464 × 1160 screen, stretched to the box) that validates', [typ.design.panel, typ.design.name, typ.design.screen, dv.panelRows(typ.design.screen), valid(typ.design)],
      [true, 'Stofa', { width: 464, height: 1160 }, 30, true]);
    eq('…the worked example: the header one row part over rows 1–3, the lights 4–11, Loft\'s scenes 12–16 (58 px of 404), its warm–cool strip 17–20 (44 px), each heating row five rows (60 px)',
      typ.design.root.children.map(c => [c.type, key(c), c.at]), [
        ['row', null, at(1, 1, 12, 3)], ['each', 'lights', at(1, 4, 12, 8)], ['each', 'scenes_1', at(1, 12, 12, 5)], ['slider', 'light.stofa_loft', at(1, 17, 12, 4)],
        ['button', 'heating_1', at(1, 21, 12, 5)], ['stepper', 'heating_2', at(1, 26, 12, 5)]]);
    eq('…the header: the title growing on the left, so the readings sit at the right, as #89 drew them — temperature with one decimal and a degree sign, humidity with none and a per cent sign, watts teal and larger',
      typ.design.root.children[0], { type: 'row', style: { gap: 12 }, at: at(1, 1, 12, 3), children: [
        { type: 'text', blank: 'title', style: { weight: 'medium', size: 'l', grow: 1 } },
        { type: 'value', blank: 'temperature', digits: 1, unit: '°', style: { color: '#b4bcc4', size: 'm' } },
        { type: 'value', blank: 'humidity', digits: 0, unit: '%', style: { color: '#b4bcc4', size: 'm' } },
        { type: 'value', sum: 'power', style: { color: '#38d9c0', size: 'xl' } }] });
    eq('…the parts: the lights dim, a scene row as many columns as scenes, a switch heats, a climate steps', [
      typ.design.root.children[1].children, typ.design.root.children[2].columns, typ.design.root.children[2].children, typ.design.root.children[3].of,
      typ.design.root.children[4].look, typ.design.root.children[5].look,
    ], [[{ type: 'button', blank: 'item', dim: true }], 2, [{ type: 'button', blank: 'item' }], 'color_temp', 'heat', undefined]);
    eq('…and the fill: names and icons where the config gave them, the power sensors once each',
      typ.fill, {
        title: 'Stofa', temperature: 'sensor.stofa_hiti', humidity: 'sensor.stofa_raki', power: ['sensor.stofa_loft_afl', 'sensor.stofa_golfhiti_afl'],
        lights: [{ entity: 'light.stofa_loft', name: 'Loft' }, 'light.stofa_lampi', { entity: 'light.stofa_veggljos', name: 'Veggljós' }, { entity: 'switch.stofa_seria', icon: 'mdi:string-lights' }],
        scenes_1: [{ entity: 'scene.stofa_kvold', name: 'Kvöld', icon: 'mdi:weather-night' }, 'scene.stofa_lestur'],
        heating_1: { entity: 'switch.stofa_golfhiti', name: 'Gólfhiti' }, heating_2: 'climate.stofa_ofn',
      });
    eq('…every blank it fills is declared, with its kind', Object.fromEntries(Object.entries(typ.design.blanks).map(([k, v]) => [k, [v.kind, v.list ?? false]])), {
      title: ['text', false], temperature: ['sensor', false], humidity: ['sensor', false], power: ['sensor', true], lights: ['light', true],
      scenes_1: ['scene', true], heating_1: ['heating', false], heating_2: ['heating', false] });

    // Drawn: every override shows, the strip is named after its light.
    {
      const S = {
        'light.stofa_loft': st('on', { friendly_name: 'Stofa loftljós', brightness: 128, supported_color_modes: ['color_temp'], color_mode: 'color_temp', color_temp_kelvin: 3000 }),
        'light.stofa_lampi': st('off', { friendly_name: 'Stofa lampi', supported_color_modes: ['brightness'] }),
        'light.stofa_veggljos': st('on', { friendly_name: 'Stofa veggljós', supported_color_modes: ['onoff'] }),
        'switch.stofa_seria': st('off', { friendly_name: 'Stofa sería' }),
        'scene.stofa_kvold': st('unknown', { friendly_name: 'Stofa kvöld' }), 'scene.stofa_lestur': st('unknown', { friendly_name: 'Stofa lestur' }),
        'switch.stofa_golfhiti': st('on', { friendly_name: 'Stofa gólfhiti' }),
        'climate.stofa_ofn': st('heat', { friendly_name: 'Stofa ofn', temperature: 21, current_temperature: 19.5, hvac_action: 'idle' }),
        'sensor.stofa_hiti': st('21.36', { unit_of_measurement: '°C' }), 'sensor.stofa_raki': st('45.2', { unit_of_measurement: '%' }),
        'sensor.stofa_loft_afl': st('12.5', { unit_of_measurement: 'W' }), 'sensor.stofa_golfhiti_afl': st('1.2', { unit_of_measurement: 'kW' }),
      };
      const names = rp.fillNames(typ.fill);
      const x = xp.expandFree(dc.compiledFor(typ.design), S, { fill: typ.fill, entityName: (id) => names[id] ?? S[id]?.attributes.friendly_name });
      const k = (p) => x.root.children.find(c => c.path === p);
      const head = k('root.children.0').children;
      eq('…drawn: the title, 21.4°, 45%, 1213 W as #89 wrote them (the watts\' W drawn smaller); the lights by their own names and icons; the scenes; the strip named for Loft; the heating rows', [
        head.map(c => c.text ?? c.reading.text), head.slice(1).map(c => c.split),
        k('root.children.1').children.map(c => [c.children[0].name, c.children[0].iconName, c.children[0].word]),
        k('root.children.2').children.map(c => c.children[0].name), k('root.children.3').label,
        [k('root.children.4').name, k('root.children.4').look, k('root.children.4').word], [k('root.children.5').type, k('root.children.5').name, k('root.children.5').reading.text],
      ], [['Stofa', '21.4°', '45%', '1213 W'], [{ num: '21.4', unit: '°', small: false }, { num: '45', unit: '%', small: false }, { num: '1213', unit: ' W', small: true }],
        [['Loft', 'mdi:lightbulb', '50%'], ['Stofa lampi', 'mdi:lightbulb', 'Off'], ['Veggljós', 'mdi:lightbulb', 'On'], ['Stofa sería', 'mdi:string-lights', 'Off']],
        ['Kvöld', 'Stofa lestur'], 'Loft colour temperature', ['Gólfhiti', 'heat', 'On'], ['stepper', 'Stofa ofn', '21.0°']]);
      eq('fillNames: the names a fill gives its entities', names, { 'light.stofa_loft': 'Loft', 'light.stofa_veggljos': 'Veggljós', 'scene.stofa_kvold': 'Kvöld', 'switch.stofa_golfhiti': 'Gólfhiti' });
      // A value on a panel writes a sign against the number and a word after a space.
      const U = { name: 'U', panel: true, screen: { width: 464, height: 404 }, blanks: { t: { kind: 'sensor' } }, root: { type: 'canvas', children: [
        { type: 'value', blank: 't', digits: 1, at: at(1, 1, 3, 1) }, { type: 'value', blank: 't', digits: 1, unit: '°', at: at(4, 1, 3, 1) },
        { type: 'value', blank: 't', digits: 0, unit: '%', at: at(7, 1, 3, 1) }, { type: 'value', blank: 't', digits: 2, unit: 'kWh', at: at(10, 1, 3, 1) }] } };
      const ux = xp.expandFree(dc.compiledFor(U), { 'sensor.t': st('21.36', { unit_of_measurement: '°C' }) }, { fill: { t: 'sensor.t' } });
      eq('…a panel\'s value with digits: "21.4 °C" from the sensor\'s own unit, "21.4°" and "21%" against the number, "21.36 kWh" with the unit smaller', ux.root.children.map(c => [c.reading.text, c.split]), [
        ['21.4 °C', { num: '21.4', unit: ' °C', small: true }], ['21.4°', { num: '21.4', unit: '°', small: false }], ['21%', { num: '21', unit: '%', small: false }],
        ['21.36 kWh', { num: '21.36', unit: ' kWh', small: true }]]);
    }

    // How many lights, and what the header has.
    const lightsOf = (n) => Array.from({ length: n }, (_, i) => `light.stofa_ljos_${i + 1}`);
    const lightRows = [1, 2, 4, 6, 8].map(n => {
      const g = rp.legacyToDesign({ title: 'Stofa', lights: lightsOf(n), heating: ['switch.stofa_golfhiti'] });
      const each = g.design.root.children.find(c => c.of === 'lights');
      return [n, valid(g.design), each.at, g.fill.lights.length, g.design.root.children.at(-1).at];
    });
    eq('1, 2, 4, 6 and 8 lights with one heating row: the lights take what the heating row and the title leave', lightRows, [
      [1, true, at(1, 4, 12, 21), 1, at(1, 25, 12, 6)], [2, true, at(1, 4, 12, 21), 2, at(1, 25, 12, 6)], [4, true, at(1, 4, 12, 21), 4, at(1, 25, 12, 6)],
      [6, true, at(1, 4, 12, 21), 6, at(1, 25, 12, 6)], [8, true, at(1, 4, 12, 21), 8, at(1, 25, 12, 6)]]);
    const bare = rp.legacyToDesign({ lights: ['light.stofa_loft'] });
    eq('…no title, readings or power: no header, the lights from row 1', [valid(bare.design), bare.design.root.children.map(c => [c.type, c.at])], [true, [['each', at(1, 1, 12, 30)]]]);
    const readingsOnly = rp.legacyToDesign({ temperature: 'sensor.stofa_hiti', lights: ['light.stofa_loft'] });
    eq('…a reading with no title sits at the right of the header, a Space before it', [valid(readingsOnly.design),
      readingsOnly.design.root.children.map(c => [c.type, c.at]), readingsOnly.design.root.children[0].children.map(c => [c.type, c.blank ?? null, c.style])],
    [true, [['row', at(1, 1, 12, 3)], ['each', at(1, 4, 12, 27)]], [['spacer', null, { grow: 1 }], ['value', 'temperature', { color: '#b4bcc4', size: 'm' }]]]);
    const noLights = rp.legacyToDesign({ title: 'Forstofa', heating: ['switch.forstofa_golfhiti', 'climate.forstofa_ofn'] });
    eq('…no lights: the heating rows under the title, the rest of the screen empty', [valid(noLights.design), noLights.design.root.children.map(c => [c.type, c.at])],
      [true, [['row', at(1, 1, 12, 3)], ['button', at(1, 4, 12, 6)], ['stepper', at(1, 10, 12, 5)]]]);
    eq('…an empty config is an empty, valid panel', [valid(rp.legacyToDesign({}).design), rp.legacyToDesign({}).design.root.children, rp.legacyToDesign({}).fill], [true, [], {}]);

    // Six scenes: three columns of two rows, so a name is never cut to a few letters.
    {
      const six = rp.legacyToDesign({ title: 'Herbergi', temperature: 'sensor.herbergi_hiti', humidity: 'sensor.herbergi_raki',
        lights: [{ entity: 'light.herbergi_loft', color_temp: true, scenes: ['Morgunn', 'Lestur', 'Kvöldstemning', 'Bíó', 'Næturljós', 'Hreingerning']
          .map((name, i) => ({ entity: `scene.herbergi_${i + 1}`, name, icon: 'mdi:weather-night' })) }], heating: ['switch.herbergi_hiti'] });
      eq('scenes: up to four in one row; five to twelve in two rows; six are three columns of two, each row 58 px of 404', [valid(six.design),
        six.design.root.children.map(c => [c.type, key(c), c.at]), six.design.root.children[2].columns,
        [1, 2, 4, 5, 6, 8, 12, 13].map(n => rp.legacyToDesign({ lights: [{ entity: 'light.a', scenes: Array.from({ length: n }, (_, i) => `scene.s_${i}`) }] }).design.root.children[1].columns)],
      [true, [['row', null, at(1, 1, 12, 3)], ['each', 'lights', at(1, 4, 12, 7)], ['each', 'scenes_1', at(1, 11, 12, 10)], ['slider', 'light.herbergi_loft', at(1, 21, 12, 4)],
        ['button', 'heating_1', at(1, 25, 12, 6)]], 3, [1, 2, 4, 3, 3, 4, 6, 6]]);
    }

    // Shape a: six named lights with icons, three with power; heating with an icon and three power sensors.
    {
      const icons = ['mdi:ceiling-light', 'mdi:lamp', 'mdi:wall-sconce', 'mdi:desk-lamp', 'mdi:window-closed', 'mdi:bookshelf'];
      const A = { title: 'Stofa', temperature: 'sensor.stofa_hiti', humidity: 'sensor.stofa_raki',
        lights: ['Loftljós', 'Lampi', 'Veggljós', 'Borðljós', 'Gluggi', 'Hilla'].map((n, i) => ({ entity: `light.stofa_${i + 1}`, name: n, icon: icons[i], ...(i < 3 ? { power: `sensor.stofa_afl_${i + 1}` } : {}) })),
        heating: [{ entity: 'switch.stofa_golfhiti', name: 'Gólfhiti', icon: 'mdi:heating-coil', power: ['sensor.stofa_afl_4', 'sensor.stofa_afl_5', 'sensor.stofa_afl_kw'] }] };
      const a = rp.legacyToDesign(A);
      const S = { 'switch.stofa_golfhiti': st('on'), 'sensor.stofa_afl_kw': st('1.2', { unit_of_measurement: 'kW' }) };
      for (let i = 1; i <= 6; i++) S[`light.stofa_${i}`] = st('on', { brightness: 128, supported_color_modes: ['brightness'] });
      for (let i = 1; i <= 5; i++) S[`sensor.stofa_afl_${i}`] = st(String(i * 10), { unit_of_measurement: 'W' });
      const x = xp.expandFree(dc.compiledFor(a.design), S, { fill: a.fill });
      const heat = x.root.children.find(c => c.path === 'root.children.2');
      eq('a heating row\'s icon is drawn, its power given as a list counts each sensor; every light keeps its icon and its percentage', [valid(a.design),
        a.design.root.children.map(c => [c.type, c.at]), a.fill.power, [heat.name, heat.iconName, heat.word],
        x.root.children[0].children.at(-1).reading.text, x.root.children[1].children.map(c => [c.children[0].iconName, c.children[0].word])],
      [true, [['row', at(1, 1, 12, 3)], ['each', at(1, 4, 12, 21)], ['button', at(1, 25, 12, 6)]],
        ['sensor.stofa_afl_1', 'sensor.stofa_afl_2', 'sensor.stofa_afl_3', 'sensor.stofa_afl_4', 'sensor.stofa_afl_5', 'sensor.stofa_afl_kw'],
        ['Gólfhiti', 'mdi:heating-coil', 'On'], '1350 W', icons.map(i => [i, '50%'])]);
    }

    // A row of a domain a button cannot press is drawn, in the offline look, and presses nothing.
    {
      const g = rp.legacyToDesign({ lights: ['group.stofa_ljos', 'cover.stofa_gardina', 'light.stofa_loft', { entity: 'script.stofa', name: 'Kvöldið' }],
        heating: ['water_heater.stofa', 'climate.stofa_ofn', 'group.stofa_hiti'] });
      const S = { 'group.stofa_ljos': st('on', { friendly_name: 'Stofa ljós' }), 'cover.stofa_gardina': st('open', { friendly_name: 'Stofa gardína' }),
        'light.stofa_loft': st('off'), 'script.stofa': st('off'), 'water_heater.stofa': st('eco', { friendly_name: 'Hitakútur' }),
        'climate.stofa_ofn': st('heat', { temperature: 21 }), 'group.stofa_hiti': st('on') };
      const pq = req(join(process.cwd(), OUT, 'designer', 'press.js'));
      const x = xp.expandFree(dc.compiledFor(g.design), S, { fill: g.fill });
      const btns = x.root.children[0].children.map(c => c.children[0]);
      eq('lights and heating of any domain are kept: a light, switch, input_boolean, fan, scene, climate or script presses (a script with no word), anything else is drawn offline with its name and no word', [valid(g.design),
        g.fill.lights, [g.fill.heating_1, g.fill.heating_2, g.fill.heating_3], g.design.root.children.map(c => c.type),
        btns.map(b => [b.name, b.reading.available, b.word ?? null]), [x.root.children[1].name, x.root.children[1].reading.available, x.root.children[1].word ?? null, x.root.children[1].look],
        pq.buttonCall('cover.stofa_gardina', S['cover.stofa_gardina']), pq.buttonCall('group.stofa_ljos', S['group.stofa_ljos'])],
      [true, ['group.stofa_ljos', 'cover.stofa_gardina', 'light.stofa_loft', { entity: 'script.stofa', name: 'Kvöldið' }], ['water_heater.stofa', 'climate.stofa_ofn', 'group.stofa_hiti'],
        ['each', 'button', 'stepper', 'button'],
        [['Stofa ljós', false, null], ['Stofa gardína', false, null], ['light.stofa_loft', true, 'Off'], ['Kvöldið', true, null]],
        ['Hitakútur', false, null, 'heat'], null, null]);
    }

    // More than the screen holds: shrink, keeping the order.
    {
      const tight = rp.legacyToDesign({ title: 'Stofa', lights: [{ entity: 'light.stofa_loft', color_temp: true, scenes: ['scene.stofa_kvold'] }, 'light.stofa_lampi'],
        heating: ['switch.a_hiti', 'switch.b_hiti', 'switch.c_hiti'] });
      eq('three heating rows with a scene row and a strip: first the heating rows give a row each (4), the lights keep the rest: still 30 rows', [tight.design.screen, valid(tight.design), tight.design.root.children.map(c => c.at.y + ':' + c.at.h)],
        [{ width: 464, height: 1160 }, true, ['1:3', '4:6', '10:5', '15:4', '19:4', '23:4', '27:4']]);
      const tighter = rp.legacyToDesign({ title: 'Stofa', lights: [{ entity: 'light.stofa_loft', color_temp: true, scenes: ['scene.stofa_kvold'] }, 'light.stofa_lampi'],
        heating: ['switch.a_hiti', 'switch.b_hiti', 'switch.c_hiti', 'switch.d_hiti'] });
      eq('…a fourth: the scene row and the strip give one each too, the lights at their least (4 a row of tiles): still 30 rows', [tighter.design.screen, valid(tighter.design), tighter.design.root.children.map(c => c.at.y + ':' + c.at.h)],
        [{ width: 464, height: 1160 }, true, ['1:3', '4:4', '8:4', '12:3', '15:4', '19:4', '23:4', '27:4']]);
      const tall = rp.legacyToDesign({ title: 'Stofa', lights: lightsOf(8).map(e => ({ entity: e, color_temp: true })), heating: ['switch.a_hiti', 'climate.b_ofn'] });
      const rows = dv.panelRows(tall.design.screen);
      eq('…then more rows on the same screen (shorter cells: everything drawn smaller), in #89\'s order', [rows, valid(tall.design),
        tall.design.root.children.map(c => [c.type, c.at.y, c.at.h])], [47, true, [['row', 1, 3], ['each', 4, 12],
        ...lightsOf(8).map((e, i) => ['slider', 16 + 3 * i, 3]), ['button', 40, 4], ['stepper', 44, 4]]]);
      const many = rp.legacyToDesign({ title: 'Stofa', temperature: 'sensor.stofa_hiti', lights: lightsOf(40).map((e, i) => ({ entity: e, color_temp: true,
        scenes: Array.from({ length: 7 }, (_, j) => `scene.stofa_${i}_${j}`), power: `sensor.afl_${i}` })),
        heating: Array.from({ length: 12 }, (_, i) => (i % 2 ? `climate.ofn_${i}` : `switch.hiti_${i}`)) });
      const ch = many.design.root.children;
      const inRows = ch.every(c => c.at.y + c.at.h - 1 <= dv.panelRows(many.design.screen));
      const order = ch.map(c => c.type === 'each' ? (c.of === 'lights' ? 'L' : 'S') : c.type === 'slider' ? 'K' : c.type === 'button' || c.type === 'stepper' ? 'H' : 'h');
      eq('40 lights, each with seven scenes and a strip, and 12 heating rows: valid, inside 48 rows, the lights at 4 rows a row of tiles, the rest packed four a row in #89\'s order, what does not fit left out with its blank', [
        valid(many.design), inRows, dv.panelRows(many.design.screen), many.fill.lights.length, ch.find(c => c.of === 'lights').at,
        order.join(''), ch.filter(c => c.type === 'slider').map(c => c.at), Object.keys(many.design.blanks).sort(),
      ], [true, true, 46, 40, at(1, 4, 12, 40), 'hLSKSK', [at(4, 44, 3, 3), at(10, 44, 3, 3)], ['lights', 'power', 'scenes_1', 'scenes_2', 'temperature', 'title']]);
    }

    // Sloppy and hostile YAML: never a throw, always a valid design, what cannot be used left out.
    {
      const odd = [
        undefined, null, 7, 'Stofa', [], {}, { lights: null }, { lights: {} }, { lights: 'light.stofa_loft' }, { lights: [[]] },
        { lights: [7, null, {}, { entity: 5 }, 'nodot', 'light.stofa_loft', 'light.stofa_loft', 'cover.stofa_gardina', 'group.stofa'] },
        { heating: { entity: 'switch.stofa_golfhiti' } }, { heating: ['water_heater.stofa', 'sensor.stofa_hiti'] }, { title: 101 }, { title: { x: 1 } }, { title: '' },
        { temperature: 7, humidity: 'nodot' }, { lights: [{ entity: 'light.a', scenes: 'scene.x', name: 7, icon: {} }] },
        { lights: [{ entity: 'light.a', scenes: [7, 'light.b', 'scene.x', { entity: 'scene.y', name: 'Y' }], power: [1, 'sensor.p', 'sensor.p'] }] },
        { lights: [{ entity: 'switch.a', color_temp: true }] }, { lights: [{ entity: 'light.a', name: 'N'.repeat(200), icon: 'Not An Icon!' }] },
        { lights: Array(100).fill('light.stofa_loft') }, { heating: Array(60).fill(0).map((_, i) => `switch.h_${i}`) },
        { lights: [{ entity: 'light.a', scenes: Array(80).fill(0).map((_, i) => `scene.s_${i}`) }] },
        Object.assign(Object.create(null), { lights: ['light.a'] }), { lights: ['light.a'], heating: ['switch.a'], design: undefined },
        { lights: [{ entity: 'light.a', get name() { throw new Error('x'); } }] },
      ];
      const results = odd.map((c) => { try { const g = rp.legacyToDesign(c); return valid(g.design) === true ? 'ok' : JSON.stringify(valid(g.design)); } catch (e) { return 'threw ' + e.message; } });
      eq('legacyToDesign never throws and always gives a valid design, whatever the YAML', results, odd.map(() => 'ok'));
      const g1 = rp.legacyToDesign({ title: 101, lights: [7, null, { entity: 5 }, 'nodot', 'light.stofa_loft', 'light.stofa_loft', 'cover.stofa_gardina', 'climate.stofa_ofn'],
        heating: { entity: 'switch.stofa_golfhiti' } });
      eq('…a number as a title is words; items that are not entities are left out, any domain kept (one a button cannot press is drawn offline); a light twice is two tiles (as #89); one row where a list is wanted is a list of one',
        [g1.fill.title, g1.fill.lights, g1.fill.heating_1], ['101', ['light.stofa_loft', 'light.stofa_loft', 'cover.stofa_gardina', 'climate.stofa_ofn'], 'switch.stofa_golfhiti']);
      const g2 = rp.legacyToDesign({ lights: [{ entity: 'light.a', scenes: [7, 'light.b', 'scene.x', { entity: 'scene.y', name: 'Y' }], power: [1, 'sensor.p', 'sensor.p'], name: 7, icon: {} }, { entity: 'switch.b', color_temp: true }] });
      eq('…scenes keep only scene entities; a name that is a number is words, an icon that is not text is dropped; a switch gets no warm–cool strip; power once',
        [g2.fill.scenes_1, g2.fill.lights, g2.fill.power, g2.design.root.children.filter(c => c.type === 'slider').length], [['scene.x', { entity: 'scene.y', name: 'Y' }], [{ entity: 'light.a', name: '7' }, 'switch.b'], ['sensor.p'], 0]);
      const g3 = rp.legacyToDesign({ lights: Array(100).fill('light.stofa_loft') });
      eq('…at most 40 lights', g3.fill.lights.length, 40);
      const long = rp.legacyToDesign({ lights: [{ entity: 'light.a', name: 'N'.repeat(200), icon: 'mdi:lamp' }] });
      eq('…a name of any length and the icon reach the button unchanged (the fill is not the design)', [long.fill.lights[0].name.length, long.fill.lights[0].icon], [200, 'mdi:lamp']);
    }

    // The card's config.
    {
      const D = { name: 'Herbergi', panel: true, screen: { width: 464, height: 404 }, blanks: { title: { kind: 'text' } }, root: { type: 'canvas', children: [{ type: 'text', blank: 'title', at: at(1, 1, 12, 1) }] } };
      const a = rp.panelSource({ type: 'custom:hdd-room-panel', design: D, fill: { title: 'Herbergi' } });
      const b = rp.panelSource({ type: 'custom:hdd-room-panel', design: D, fill: 'Herbergi', lights: ['light.herbergi_loft'] });
      const c = rp.panelSource({ type: 'custom:hdd-room-panel', lights: ['light.herbergi_loft'] });
      const d = rp.panelSource({ type: 'custom:hdd-room-panel' });
      const e = rp.panelSource({ type: 'custom:hdd-room-panel', title: 'Herbergi' });
      const f = rp.panelSource({ type: 'custom:hdd-room-panel', design: null, lights: ['light.herbergi_loft'] });
      const g = rp.panelSource({ type: 'custom:hdd-room-panel', design: null });
      eq('panelSource: a design and its fill; a design wins over the old keys, a fill that is not an object is empty; the old keys alone are converted; neither is an error; an empty design: (null) is no design', [
        a.design === D, a.fill, a.legacy, b.design === D, b.fill, c.legacy, c.design.panel, c.fill.lights, 'error' in d, d.error, e.legacy, f.legacy, f.fill.lights, g.error,
      ], [true, { title: 'Herbergi' }, false, true, {}, true, true, ['light.herbergi_loft'], true, 'none', true, true, ['light.herbergi_loft'], 'none']);
      eq('watchedIds: every entity the design names and the fill fills in, once each', rp.watchedIds(typ.design, typ.fill).slice().sort(), [
        'climate.stofa_ofn', 'light.stofa_lampi', 'light.stofa_loft', 'light.stofa_veggljos', 'scene.stofa_kvold', 'scene.stofa_lestur',
        'sensor.stofa_golfhiti_afl', 'sensor.stofa_hiti', 'sensor.stofa_loft_afl', 'sensor.stofa_raki', 'switch.stofa_golfhiti', 'switch.stofa_seria']);
      eq('…a text blank\'s words are not an entity', rp.watchedIds(D, { title: 'stofa.loft' }), []);
      {
        // Pages on the panel card: which page shows, what it watches, and #89's config with pages.
        const MEIRA = { title: 'Meira', root: { type: 'canvas', children: [
          { type: 'button', entity: 'script.eldhus_kaffi', at: at(1, 1, 4, 4) },
          { type: 'slider', of: 'speed', entity: 'fan.eldhus_vifta', at: at(1, 5, 12, 3) },
          { type: 'button', go: 'back', at: at(1, 26, 3, 4) },
        ] } };
        const PD = { ...D, pages: { meira: MEIRA }, root: { type: 'canvas', children: [{ type: 'text', blank: 'title', at: at(1, 1, 12, 1) },
          { type: 'button', entity: 'light.eldhus_rond', more: 'meira', at: at(1, 2, 4, 4) }] } };
        eq('the page rule: PAGE_IDLE_MS 60 s; goPage turns to a declared page, back or anything else is the main one (\'\')', [
          rp.PAGE_IDLE_MS, rp.goPage(PD, 'meira'), rp.goPage(PD, 'back'), rp.goPage(PD, 'kjallari'), rp.goPage(PD, 'constructor'), rp.goPage(D, 'meira'), rp.goPage(null, 'meira'),
        ], [60000, 'meira', '', '', '', '', '']);
        eq('watchedIds of a page: the shown page\'s entities and the fill\'s; a page not shown is not watched', [
          rp.watchedIds(PD, { title: 'Eldhús' }), rp.watchedIds(PD, { title: 'Eldhús' }, 'meira'), rp.watchedIds(PD, { title: 'Eldhús' }, 'kjallari'),
        ], [['light.eldhus_rond'], ['script.eldhus_kaffi', 'fan.eldhus_vifta'], ['light.eldhus_rond']]);
        const old = rp.legacyToDesign({ title: 'Eldhús', lights: [{ entity: 'light.eldhus_rond', name: 'Rönd', more: 'meira' }, { entity: 'light.eldhus_loft', more: 'kjallari' }, 'light.eldhus_lampi'],
          pages: { meira: MEIRA } });
        eq('#89\'s config takes pages: and a light\'s more: the pages passed through, a more to a page in the fill, one to no page dropped; valid', [
          old.design.pages, old.fill.lights, valid(old.design), dv.panelRows(old.design.screen),
        ], [{ meira: MEIRA }, [{ entity: 'light.eldhus_rond', name: 'Rönd', more: 'meira' }, 'light.eldhus_loft', 'light.eldhus_lampi'], true, 30]);
        const bad = rp.legacyToDesign({ lights: ['light.eldhus_rond'], pages: { meira: { root: { type: 'row', children: [] } } } });
        eq('…pages that are not valid make the design invalid, with its first message in words; pages: with nothing after it is none', [
          dv.validateDesign(bad.design).errors?.[0]?.message, rp.legacyToDesign({ lights: ['light.a'], pages: null }).design.pages,
          rp.legacyToDesign({ lights: [{ entity: 'light.a', more: 'meira' }], pages: null }).fill.lights,
        ], ['a page\'s root must be a canvas: the whole screen', undefined, ['light.a']]);
        eq('…pages that is not a map (a list, words) is ignored as before: no pages, a light\'s more dropped, the design valid', [
          ...[[MEIRA], 'meira', 3].flatMap(pg => { const o = rp.legacyToDesign({ lights: [{ entity: 'light.a', more: 'meira' }], pages: pg }); return [o.design.pages, o.fill.lights, valid(o.design)]; }),
        ], [undefined, ['light.a'], true, undefined, ['light.a'], true, undefined, ['light.a'], true]);
      }
      eq('panelHeight: the config\'s height (a number, or its text with or without px), else the window below the card, at least 240', [
        rp.panelHeight(348, 900, 0), rp.panelHeight('404', 900, 0), rp.panelHeight('350px', 900, 0), rp.panelHeight(' 320.6 PX ', 900, 0), rp.panelHeight('350 em', 600, 0),
        rp.panelHeight(undefined, 404, 0), rp.panelHeight(undefined, 404, 56), rp.panelHeight(-3, 300, 100), rp.panelHeight('x', 1000, 10.4),
      ], [348, 404, 350, 320, 600, 404, 348, 240, 989]);
      const stub = rp.stubConfig({ 'light.stofa_b': st('on'), 'switch.x': st('on'), 'light.stofa_a': st('off'), 'light.c': st('on'), 'light.d': st('on'), 'light.e': st('on') });
      eq('stubConfig: a small panel in the new shape, filled with the first lights Home Assistant has', [stub.type, valid(stub.design), stub.fill, rp.panelSource(stub).legacy],
        ['custom:hdd-room-panel', true, { title: 'Stofa', lights: ['light.c', 'light.d', 'light.e', 'light.stofa_a'] }, false]);
      eq('…with no hass, no lights; under another tag, that tag\'s type', [rp.stubConfig(undefined).fill, rp.stubConfig(undefined, 'hdd-room-panel-next').type],
        [{ title: 'Stofa', lights: [] }, 'custom:hdd-room-panel-next']);
    }

    // The stand-alone build under another tag (ROOM_TAG), the default unchanged.
    {
      const rt = await import(pathToFileURL(join(process.cwd(), 'scripts', 'room-tag.mjs')).href);
      const rc = await import(pathToFileURL(join(process.cwd(), 'rollup.config.mjs')).href);
      const thrown = (f) => { try { f(); return 'no'; } catch (e) { return 'threw'; } };
      const def = rc.roomBuild({});
      const next = rc.roomBuild({ ROOM_TAG: 'hdd-room-panel-next' });
      eq('ROOM_TAG: unset is hdd-room-panel and ddc-room-panel.js, the card\'s own default; another tag names its file; a tag that is not a custom element name stops the build', [
        rt.ROOM_TAG_DEFAULT, rp.ROOM_TAG_DEFAULT, rt.roomTag(undefined), rt.roomTag(''), rt.roomTag('hdd-room-panel-next'), rt.roomFile('hdd-room-panel'), rt.roomFile('hdd-room-panel-next'),
        rt.roomFile('stofa-skjar'), thrown(() => rt.roomTag('Stofa')), thrown(() => rt.roomTag('stofa')), thrown(() => rt.roomTag('stofa-<b>')),
      ], ['hdd-room-panel', 'hdd-room-panel', 'hdd-room-panel', 'hdd-room-panel', 'hdd-room-panel-next', 'ddc-room-panel.js', 'ddc-room-panel-next.js', 'ddc-stofa-skjar.js', 'threw', 'threw', 'threw']);
      eq('…the room build: by default the file and the code it always had (no tag written in); under another tag its file and the tag written in; neither copies anywhere', [
        def.output.file, def.output.intro, next.output.file, next.output.intro, [def, next].map(c => c.plugins.some(pl => pl && pl.name === 'auto-deploy')),
      ], ['.tmp-room/ddc-room-panel.js', undefined, '.tmp-room/ddc-room-panel-next.js', 'var __ROOM_TAG__ = "hdd-room-panel-next";', [false, false]]);
      eq('…the card picker\'s entry follows the tag', [rp.pickerEntry('hdd-room-panel').type, rp.pickerEntry('hdd-room-panel').name, rp.pickerEntry('hdd-room-panel-next').type, rp.pickerEntry('hdd-room-panel-next').name],
        ['hdd-room-panel', 'HA Device Dashboard: Room panel', 'hdd-room-panel-next', 'HA Device Dashboard: Room panel (hdd-room-panel-next)']);
    }

    // A Label with its own text on an unfilled blank shows the text, as a Text does.
    {
      const L = { name: 'L', panel: true, screen: { width: 464, height: 404 }, blanks: { title: { kind: 'text' }, hiti: { kind: 'sensor' } }, root: { type: 'canvas', children: [
        { type: 'badge', blank: 'title', text: 'Herbergi', at: at(1, 1, 6, 1) }, { type: 'badge', blank: 'hiti', text: 'Hiti', at: at(7, 1, 6, 1) },
        { type: 'badge', blank: 'hiti', at: at(1, 2, 6, 1) }] } };
      const cl = dc.compiledFor(L);
      const lab = (fill) => xp.expandFree(cl, { 'sensor.herbergi_hiti': st('21') }, { fill }).root.children.map(c => [c.path, c.text]);
      eq('a Label with text on an unfilled blank draws its text; filled, a text blank\'s words win and an entity\'s Label keeps its own text; with no text of its own, unfilled draws nothing', [
        lab({}), lab({ title: 'Barnaherbergi', hiti: 'sensor.herbergi_hiti' })], [
        [['root.children.0', 'Herbergi'], ['root.children.1', 'Hiti']],
        [['root.children.0', 'Barnaherbergi'], ['root.children.1', 'Hiti'], ['root.children.2', '21']]]);
    }

    // The README's two examples: the panel design validates and its fill fills every blank; the old config converts.
    {
      const readme = readFileSync('README.md', 'utf8');
      const sec = readme.slice(readme.indexOf('## Room panel\n'), readme.indexOf('## Visual editor\n'));
      const blocks = [...sec.matchAll(/```yaml\n([\s\S]*?)```/g)].map(m => req('js-yaml').load(m[1]));
      const [ex, old] = blocks;
      const src = rp.panelSource(ex);
      const oldSrc = rp.panelSource(old);
      eq('README: the panel design example validates, its fill names every blank, and #89\'s example converts to a valid panel with its lights, scenes and heating', [
        blocks.length, valid(ex.design), Object.keys(ex.design.blanks).every(k => k in ex.fill), src.legacy, oldSrc.legacy, valid(oldSrc.design),
        oldSrc.design.root.children.map(c => c.type)], [3, true, true, false, true, true, ['row', 'each', 'each', 'slider', 'button', 'stepper']]);
      const pagesSrc = rp.panelSource(blocks[2]);
      eq('README: the pages example converts to a valid panel with its page, a More box on Rönd, two timer buttons on one script with their own data, a fan cycle button and Back', [
        pagesSrc.legacy, valid(pagesSrc.design), Object.keys(pagesSrc.design.pages), pagesSrc.fill.lights?.[0]?.more ?? pagesSrc.design.root.children.flatMap(c => c.children ?? []).length,
        pagesSrc.design.pages.vifta.root.children.filter(c => c.data).map(c => [c.entity, c.data.hours]),
        pagesSrc.design.pages.vifta.root.children.map(c => c.cycle ?? c.go ?? c.of ?? null),
      ], [true, true, ['vifta'], 'vifta', [['script.eldhus_vifta_timi', '1'], ['script.eldhus_vifta_timi', '4']], [null, null, null, null, true, 'speed', 'back']]);
    }

    // #89's helpers the panel's parts draw with, now read from press.ts alone.
    const pp = req(join(process.cwd(), OUT, 'designer', 'press.js'));
    eq('sums numbers only, kW as kW', pp.sumPower({ 'sensor.a': st('2.5'), 'sensor.b': st('unavailable'), 'sensor.c': st('1.2', { unit_of_measurement: 'kW' }) }, ['sensor.a', 'sensor.b', 'sensor.c', 'sensor.none']), 1202.5);
    eq('no reading at all is null, not 0', pp.sumPower({ 'sensor.b': st('unavailable') }, ['sensor.b']), null);
    eq('dimmable: brightness and colour, not onoff', [['brightness'], ['rgbw'], ['onoff'], undefined].map(m => pp.isDimmable(st('on', { supported_color_modes: m }))), [true, true, false, false]);
    eq('brightness: a lit light is never 0, an unlit one is', [pp.brightnessPct(st('on', { brightness: 1 })), pp.brightnessPct(st('on', { brightness: 255 })), pp.brightnessPct(st('off', { brightness: 90 }))], [1, 100, 0]);
    eq('a drag of the full height is the whole range, clamped', [pp.dragPct(50, 50, 100), pp.dragPct(50, -200, 100), pp.dragPct(1, 20, 100)], [100, 1, 21]);
    eq('the helpers no part uses are gone', [pp.stepTemp, pp.kelvinAt, rp.panelItems], [undefined, undefined, undefined]);
  }

  console.log('\npanels in the designer — screens, starts, the card config and the panel store');
  {
    const pm = req(join(process.cwd(), OUT, 'designer-ui', 'panel-model.js'));
    const yaml = req('js-yaml');
    const errorsOf = (d) => { const r = dv.validateDesign(d); return 'errors' in r ? r.errors : []; };
    eq('the screens: the Wall Display, with the header, and Custom', pm.PANEL_SCREENS.map(s => [s.id, s.screen ? [s.screen.width, s.screen.height] : null]),
      [['wall', [464, 404]], ['wall_header', [464, 348]], ['custom', null]]);
    eq('a Custom side: whole px, clamped and said, and words refused with the reason', [
      pm.screenSide('500'), pm.screenSide(' 600.4 '), pm.screenSide('90'), pm.screenSide('9000'), pm.screenSide('stór'), pm.screenSide(''),
    ], [{ ok: true, value: 500 }, { ok: true, value: 600 }, { ok: true, value: 200, note: 'Set to 200: a side is 200 to 4000 px.' },
      { ok: true, value: 4000, note: 'Set to 4000: a side is 200 to 4000 px.' }, { ok: false, reason: pm.SCREEN_SIDE_WHY }, { ok: false, reason: pm.SCREEN_SIDE_WHY }]);
    eq('which screen a design is on', [pm.screenChoiceOf({ width: 464, height: 404 }), pm.screenChoiceOf({ width: 464, height: 348 }), pm.screenChoiceOf({ width: 800, height: 480 })],
      ['wall', 'wall_header', 'custom']);
    const states = {
      'light.stofa_loft': st('on', { brightness: 120, supported_color_modes: ['color_temp'], min_color_temp_kelvin: 2700, max_color_temp_kelvin: 6500 }),
      'light.stofa_lampi': st('off', { supported_color_modes: ['onoff'] }),
      'sensor.stofa_hiti': st('21.4', { device_class: 'temperature', unit_of_measurement: '°C' }),
      'sensor.stofa_raki': st('44', { device_class: 'humidity', unit_of_measurement: '%' }),
      'sensor.stofa_afl': st('120', { device_class: 'power', unit_of_measurement: 'W' }),
      'climate.stofa_ofn': st('heat', { temperature: 21 }),
      'switch.stofa_vifta': st('off'),
    };
    // The registry: Stofa's entities by their device's room or their own, one
    // reading and one light in Eldhús, and a light whose own room overrides its device's.
    const reg = {
      areas: { stofa: { area_id: 'stofa', name: 'Stofa' }, eldhus: { area_id: 'eldhus', name: 'Eldhús' }, bad: { area_id: 'bad', name: 'Baðherbergi' } },
      devices: { d1: { id: 'd1', area_id: 'stofa' }, d2: { id: 'd2', area_id: 'eldhus' } },
      entities: {
        'light.stofa_loft': { entity_id: 'light.stofa_loft', device_id: 'd1', area_id: null }, 'light.stofa_lampi': { entity_id: 'light.stofa_lampi', device_id: null, area_id: 'stofa' },
        'sensor.stofa_hiti': { entity_id: 'sensor.stofa_hiti', device_id: 'd1' }, 'sensor.stofa_raki': { entity_id: 'sensor.stofa_raki', device_id: 'd1' },
        'sensor.stofa_afl': { entity_id: 'sensor.stofa_afl', device_id: 'd2', area_id: 'stofa' },
        'sensor.eldhus_hiti': { entity_id: 'sensor.eldhus_hiti', device_id: 'd2' }, 'light.eldhus_rond': { entity_id: 'light.eldhus_rond', device_id: 'd2' },
        'light.gangur': { entity_id: 'light.gangur', device_id: 'd1', area_id: 'eldhus' },
      },
    };
    eq('the rooms New design offers: Home Assistant\'s, by name', pm.panelRooms(reg), [{ id: 'bad', name: 'Baðherbergi' }, { id: 'eldhus', name: 'Eldhús' }, { id: 'stofa', name: 'Stofa' }]);
    // A panel of fixed entities, as the Room start made before blanks.
    const room = { name: 'Stofa', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [
      { type: 'text', text: 'Stofa', style: { weight: 'medium' }, at: { x: 1, y: 1, w: 6, h: 2 } }, { type: 'value', entity: 'sensor.stofa_hiti', digits: 1, at: { x: 7, y: 1, w: 2, h: 2 } },
      { type: 'value', entity: 'sensor.stofa_raki', digits: 0, at: { x: 9, y: 1, w: 2, h: 2 } }, { type: 'value', entity: 'sensor.stofa_afl', digits: 0, at: { x: 11, y: 1, w: 2, h: 2 } },
      { type: 'button', entity: 'light.stofa_lampi', at: { x: 1, y: 3, w: 6, h: 8 } }, { type: 'button', entity: 'light.stofa_loft', dim: true, at: { x: 7, y: 3, w: 6, h: 8 } }] } };
    const four = { ...room, screen: { width: 464, height: 348 }, root: { type: 'canvas', children: [room.root.children[0],
      ...['light.a', 'light.b', 'light.c', 'light.d'].map((entity, i) => ({ type: 'button', entity, at: { x: i % 2 ? 7 : 1, y: 3 + Math.floor(i / 2) * 3, w: 6, h: 3 } }))] } };
    eq('that panel is valid', [errorsOf(room), errorsOf(four)], [[], []]);
    const blank = pm.starterPanel('Tómt', { width: 800, height: 480 }, 'blank');
    eq('Blank start: an empty canvas on the screen given, valid', [blank, errorsOf(blank)],
      [{ name: 'Tómt', panel: true, screen: { width: 800, height: 480 }, root: { type: 'canvas', children: [] } }, []]);
    eq('isPanel', [pm.isPanel(blank), pm.isPanel({ free: true, root: {} }), pm.isPanel(undefined), pm.isPanel({ panel: 'yes' })], [true, false, false, false]);

    eq('the card config: type and design, no fill without blanks', pm.panelCardConfig(room), { type: 'custom:hdd-room-panel', design: room });
    const withBlanks = { ...blank, blanks: { title: { kind: 'text' }, lights: { kind: 'light', list: true } } };
    eq('…with blanks, fill names each, empty unless given', [pm.panelCardConfig(withBlanks).fill, pm.panelCardConfig(withBlanks, { name: 'Stofa', fill: { title: 'Stofa', other: 1 } }).fill],
      [{ title: '', lights: [] }, { title: 'Stofa', lights: [] }]);
    const paged = { ...room, blanks: { lights: { kind: 'light', list: true } }, pages: { vifta: { title: 'Vifta', root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: { x: 1, y: 1, w: 4, h: 4 } }] } } } };
    eq('the YAML parses back to the config, pages and blanks kept', yaml.load(pm.panelYaml(paged)), pm.panelCardConfig(paged));
    eq('…for a panel of fixed entities too', yaml.load(pm.panelYaml(room)), pm.panelCardConfig(room));

    eq('a screen change loses the parts below its last row, main page and pages', [
      pm.screenChangeLosers(room, { width: 464, height: 348 }), pm.screenChangeLosers(room, { width: 464, height: 404 }),
      pm.screenChangeLosers({ ...paged, pages: { vifta: { root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: { x: 1, y: 7, w: 4, h: 4 } }] } } } }, { width: 464, height: 348 }),
    ], [['root.children.4', 'root.children.5'], [], ['root.children.4', 'root.children.5', 'pages.vifta.root.children.0']]);
    const refused = pm.withScreen(room, { width: 464, height: 348 });
    eq('…and withScreen refuses it, naming them', [refused.ok, refused.reason],
      [false, 'Button, Button would be below the last row of a 464 × 348 px screen (9 rows). Move them up or make them smaller first.']);
    const moved = pm.withScreen(four, { width: 464, height: 404 });
    eq('a screen every part fits on is taken, the rest of the design as it was', [moved.ok, moved.design.screen, moved.design.root === four.root], [true, { width: 464, height: 404 }, true]);

    const pp = pm.panelPicks(states);
    eq('Parts\' entities: the first of each kind', pp, { button: 'light.stofa_loft', dimmable: 'light.stofa_loft', warm: 'light.stofa_loft',
      toggle: 'light.stofa_lampi', climate: 'climate.stofa_ofn', reading: 'sensor.stofa_afl' });
    const items = pm.panelPaletteItems(pp, states);
    eq('Parts on a panel, every part valid on a panel', [items.map(i => i.id), items.map(i => errorsOf({ ...blank, root: { type: 'canvas', children: [{ ...i.node, at: { x: 1, y: 1, w: 4, h: 2 } }] } }))],
      [['row', 'column', 'grid', 'text', 'badge', 'value', 'bar', 'button', 'switch', 'slider-brightness', 'slider-warm', 'stepper'], items.map(() => [])]);
    eq('…the button dims a light that dims', items.find(i => i.id === 'button').node, { type: 'button', entity: 'light.stofa_loft', dim: true });
    eq('…a part with nothing to read is not offered, and the note says so', [pm.panelPaletteItems({}).map(i => i.id), pm.panelPaletteNote({})],
      [['row', 'column', 'grid', 'text', 'badge'], 'Not offered, as Home Assistant has nothing for them: Value and Bar (no sensor with a number), Button (nothing to press), Brightness slider (no light that dims), Warm–cool slider (no light with colour temperature), Stepper (no thermostat).']);
    eq('Add from a device on a panel: each entity its part', ['light.stofa_loft', 'light.stofa_lampi', 'climate.stofa_ofn', 'scene.kvold', 'script.vifta', 'switch.stofa_vifta', 'valve.krani', 'sensor.stofa_hiti']
      .map(id => pm.panelEntityPart(id, states)), [
      { type: 'button', entity: 'light.stofa_loft', dim: true }, { type: 'button', entity: 'light.stofa_lampi' }, { type: 'stepper', entity: 'climate.stofa_ofn' },
      { type: 'button', entity: 'scene.kvold' }, { type: 'button', entity: 'script.vifta' }, { type: 'button', entity: 'switch.stofa_vifta' },
      { type: 'toggle', entity: 'valve.krani' }, { type: 'value', entity: 'sensor.stofa_hiti' }]);
    eq('a slider sets what its light allows, the current one kept', [pm.sliderSets('light.stofa_loft', states).map(o => o.value), pm.sliderSets('light.stofa_lampi', states, 'brightness').map(o => o.value)],
      [['brightness', 'color_temp'], ['brightness']]);
    eq('own_only never follows a panel\'s fixed entities: a panel belongs to no device', bm.withOwnOnly(room, { ids: ['sensor.stofa_hiti'], owner: { name: 'H&T' }, owners: [], unknown: [] }) === room, true);
    eq('Decimals: 0–2, empty clears', ['1', '7', '-1', '', 'x'].map(pm.digitsPatch), [{ digits: 1 }, { digits: 2 }, { digits: 0 }, { digits: undefined }, { digits: undefined }]);

    // A stored panel with no usable screen still has one to draw on.
    {
      const noScreen = { name: 'X', panel: true, root: { type: 'canvas', children: [] } };
      const odd = [noScreen, { ...noScreen, screen: null }, { ...noScreen, screen: { width: 'x', height: 404 } }, { ...noScreen, screen: { width: -5, height: 404 } }, { ...noScreen, screen: [464, 404] }];
      eq('screenOf: a usable screen as it is; none, null or not two positive numbers the 464 × 404 default, and said missing', [
        pm.screenOf(room), pm.screenMissing(room), odd.map(pm.screenOf), odd.map(pm.screenMissing),
      ], [{ width: 464, height: 404 }, false, odd.map(() => ({ width: 464, height: 404 })), odd.map(() => true)]);
      eq('…what the workbench reads through it: the card\'s height, the rows and the canvas\'s bottom edge, the screen line', [
        pm.panelBenchConfig(noScreen).height, pm.rowsOf(noScreen), cm.canvasRowLimit(noScreen), pm.screenText(pm.screenOf({ ...noScreen, screen: null }))], [404, 10, 10, '464 × 404 px, 10 rows']);
      eq('…and the line the Panel settings show', pm.SCREEN_MISSING, 'This panel had no screen, so it is drawn on a 464 × 404 px one. Pick its screen.');
    }
    eq('the scale on an extreme screen stays inside the column: 4000 × 4000 in 388 × 270 px', [pm.panelScale({ width: 4000, height: 4000 }, 388, 270), pm.panelScale({ width: 4000, height: 200 }, 388) * 4000 <= 388], [0.06, true]);
    eq('a Value starts 4 × 2', pm.PANEL_SIZE.value, { w: 4, h: 2 });
    eq('Look: offered on a button that presses, not on one that turns a page', [pm.lookOffered({ type: 'button', entity: 'light.a' }), pm.lookOffered({ type: 'button', go: 'back' }), pm.lookOffered({ type: 'button', blank: 'item' })], [true, false, true]);
    {
      const sst = {
        'light.dimmer': st('on', { supported_color_modes: ['brightness'], friendly_name: 'A dimmer' }), 'light.onoff': st('on', { supported_color_modes: ['onoff'], friendly_name: 'B onoff' }),
        'light.warm': st('on', { supported_color_modes: ['color_temp'], friendly_name: 'C warm' }), 'fan.speeds': st('off', { percentage_step: 33.3, supported_features: 1, friendly_name: 'D fan' }),
        'fan.plain': st('off', { supported_features: 0, friendly_name: 'E plain fan' }), 'light.rgb': st('on', { supported_color_modes: ['rgbw'], friendly_name: 'F rgb' }),
      };
      const ids = (of, current) => pm.panelReads('slider', sst, { of, current }).map(e => e.entityId);
      eq('a slider\'s Reads offers only what its Sets drives; the current one always kept', [
        ids('brightness'), ids('color_temp'), ids('speed'), ids('white'), ids('brightness', 'fan.plain'),
      ], [['light.dimmer', 'light.warm', 'light.rgb'], ['light.warm'], ['fan.speeds'], ['light.rgb'], ['light.dimmer', 'light.warm', 'fan.plain', 'light.rgb']]);
      eq('…Saturation is offered on a light with colour, after Colour, and its Reads are the lights with colour', [
        pm.sliderSets('light.rgb', sst).map(o => [o.value, o.label]), pm.sliderSets('light.warm', sst).map(o => o.value), ids('saturation'), ids('saturation', 'light.warm')],
        [[['brightness', 'Brightness'], ['hue', 'Colour'], ['saturation', 'Saturation'], ['white', 'White']], ['brightness', 'color_temp'], ['light.rgb'], ['light.warm', 'light.rgb']]);
    }
    {
      const bad = { ...room, root: { type: 'canvas', children: [{ type: 'button', go: 'back', look: 'heat', at: { x: 1, y: 1, w: 4, h: 4 } }] } };
      eq('Use on a display\'s line: the first error in the designer\'s words for an invalid design, nothing for a valid one',
        [pm.displayErrorLine(room), pm.displayErrorLine(bad)], [undefined, um.designErrorLine(errorsOf(bad))]);
    }

    // The panel store: its own key, the same rules, and `uses` carried untouched.
    const mem = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
    const acct = () => { const m = new Map(); return { m, callWS: async (msg) => {
      if (msg.type === 'frontend/get_user_data') return { value: m.has(msg.key) ? JSON.parse(JSON.stringify(m.get(msg.key))) : null };
      if (msg.type === 'frontend/set_user_data') { m.set(msg.key, JSON.parse(JSON.stringify(msg.value))); return null; }
      throw new Error('unknown'); } }; };
    {
      const h = acct(), s = mem();
      const designs = ust.createUserStore(h, s), panels = ust.createPanelStore(h, s);
      await designs.save({ id: 'ljos', design: { root: { type: 'text', text: 'a' } }, updated: '2026-12-30T10:00:00Z' });
      const before = JSON.stringify(h.m.get(ust.DESIGNS_STORAGE_KEY));
      const uses = [{ dashboard: 'veggur', view: 0 }];
      eq('a panel saves under its own key', await panels.save({ id: 'stofa', name: 'Stofa', design: room, updated: '2026-12-31T10:00:00Z', uses }), { where: 'account' });
      eq('…the designs\' key byte for byte as it was', JSON.stringify(h.m.get(ust.DESIGNS_STORAGE_KEY)), before);
      eq('…stored as { id, name, design, kind, updated, uses }', h.m.get(ust.PANELS_STORAGE_KEY), { version: 1, designs: [{ id: 'stofa', design: room, updated: '2026-12-31T10:00:00Z', kind: 'panel', name: 'Stofa', uses }] });
      const listed = await panels.list();
      eq('…listed with kind, name and uses as they were', listed.map(p => [p.id, p.kind, p.name, p.uses]), [['stofa', 'panel', 'Stofa', uses]]);
      eq('…and never among the designs', (await designs.list()).map(p => p.id), ['ljos']);
      eq('create refuses a taken id there too', await panels.create({ id: 'stofa', design: blank, updated: '2026-12-31T11:00:00Z' }), { taken: ['stofa'], accountRead: true });
      h.m.set(ust.PANELS_STORAGE_KEY, { version: 1, designs: [...h.m.get(ust.PANELS_STORAGE_KEY).designs, { id: 'annad', kind: 'tile', design: blank, updated: 'x' }, { id: 'nafnlaus', design: blank, updated: '2026-12-29T00:00:00Z', uses: { a: [1, { b: 2 }] } }] });
      eq('an entry of another kind is not a panel; one with no kind or name reads as one, named by its design, uses untouched',
        (await panels.list()).map(p => [p.id, p.kind, p.name, p.uses]), [['stofa', 'panel', 'Stofa', uses], ['nafnlaus', 'panel', 'Tómt', { a: [1, { b: 2 }] }]]);
      eq('remove takes it out', [await panels.remove('stofa'), (await panels.list()).map(p => p.id)], [{ gone: true }, ['nafnlaus']]);
      eq('…the entry it did not know kept as it was', h.m.get(ust.PANELS_STORAGE_KEY).designs.find(d => d.id === 'annad'), { id: 'annad', kind: 'tile', design: blank, updated: 'x' });
    }
    {
      const h = acct(), s = mem();
      const panels = ust.createPanelStore(h, s);
      const tile = { name: 'Flís', root: { type: 'column', children: [] } };
      h.m.set(ust.PANELS_STORAGE_KEY, { version: 1, designs: [
        { id: 'flis', kind: 'panel', design: tile, updated: '2026-12-30T00:00:00Z' },
        { id: 'veggur', kind: 'panel', name: 'Veggur', design: blank, updated: '2026-12-30T00:00:00Z', uses: [1], fill: { title: 'Stofa' }, updatedBy: 'annar', __proto__x: 1 }] });
      const listed = await panels.list();
      eq('an entry under the panel key whose design is not a panel is not listed', listed.map(p => p.id), ['veggur']);
      eq('…unknown keys beside uses are read as the record\'s own', ust.panelRecordExtras(listed[0]), { uses: [1], fill: { title: 'Stofa' }, updatedBy: 'annar', __proto__x: 1 });
      await panels.save({ id: 'veggur', design: { ...blank, name: 'Veggur 2' }, updated: '2026-12-31T00:00:00Z', kind: 'panel', name: 'Veggur 2', ...ust.panelRecordExtras(listed[0]) });
      const raw = h.m.get(ust.PANELS_STORAGE_KEY).designs;
      eq('…carried through a save untouched; the non-panel entry left where it is', [raw.find(d => d.id === 'veggur'), raw.find(d => d.id === 'flis')], [
        { id: 'veggur', design: { ...blank, name: 'Veggur 2' }, updated: '2026-12-31T00:00:00Z', kind: 'panel', name: 'Veggur 2', uses: [1], fill: { title: 'Stofa' }, updatedBy: 'annar', __proto__x: 1 },
        { id: 'flis', kind: 'panel', design: tile, updated: '2026-12-30T00:00:00Z' }]);
      const evil = JSON.parse('{"id":"e","design":{"panel":true,"screen":{"width":464,"height":404},"root":{"type":"canvas","children":[]}},"updated":"2026-12-31T00:00:00Z","__proto__":{"polluted":1},"constructor":1}');
      const ev = ust.privateDesignFrom(evil, true);
      eq('…never a __proto__ or constructor key', [ev.id, ({}).polluted, Object.prototype.hasOwnProperty.call(ust.panelRecordExtras(ev), '__proto__'), 'constructor' in ust.panelRecordExtras(ev) && ust.panelRecordExtras(ev).constructor === 1], ['e', undefined, false, false]);
    }

    // The canvas on a panel: the screen's rows are the bottom edge, and a cell
    // is as high as the screen's height shared among them.
    {
      const wall = pm.starterPanel('Veggur', { width: 464, height: 404 }, 'blank');
      const tile = { root: { type: 'canvas', children: [] } };
      eq('a panel\'s rows are its screen\'s; a tile\'s canvas has 48', [cm.canvasRowLimit(wall), cm.canvasRowLimit(tile), cm.canvasRowLimit(blank)], [10, 48, 7]);
      eq('the outline and the breadcrumb call a panel\'s root Panel, a tile\'s Tile', [cm.canvasOutline(wall)[0].label, cm.canvasOutline(tile)[0].label,
        bm.breadcrumb(wall, undefined)[0].label, bm.breadcrumb(tile, undefined)[0].label], ['Panel', 'Tile', 'Panel', 'Tile']);
      const paged = { ...wall, pages: { vifta: { title: 'Vifta', root: { type: 'canvas', children: [{ type: 'text', text: 'x', at: { x: 1, y: 1, w: 4, h: 1 } }] } }, an: { root: { type: 'canvas', children: [] } } } };
      eq('…while a page is shown, they name it: Page · its title (its name without one); the main page, or a page not there, Panel', [
        cm.canvasOutline(paged, undefined, 'vifta')[0].label, bm.breadcrumb(paged, undefined, undefined, 'vifta')[0].label, bm.crumbsOf(paged, 'root', undefined, 'an')[0].label,
        cm.canvasOutline(paged, undefined, '')[0].label, bm.breadcrumb(paged, undefined, undefined, 'nope')[0].label, bm.breadcrumb(tile, undefined, undefined, 'vifta')[0].label,
      ], ['Page · Vifta', 'Page · Vifta', 'Page · an', 'Panel', 'Panel', 'Tile']);
      const rect = { x: 10, y: 20, width: 464, height: 400 };
      eq('the cell under a point: 40 px rows on a 400 px high panel, clamped to its 10 rows', [
        cm.cellAt(rect, { x: 10 + 100, y: 20 + 395 }, 10), cm.cellAt(rect, { x: 10, y: 20 + 900 }, 10), cm.cellAt(rect, { x: 10, y: 20 + 45 }),
      ], [{ x: 3, y: 10 }, { x: 1, y: 10 }, { x: 1, y: 2 }]);
      eq('a place\'s box on it, a cell 464 / 12 wide and 40 high', cm.boxOf({ x: 2, y: 3, w: 3, h: 2 }, rect, 10),
        { x: 10 + 464 / 12, y: 20 + 80, width: 3 * 464 / 12, height: 80 });
      eq('…and the corner a drag stands for', cm.cornerCell(rect, { x: 10 + 464 / 2, y: 20 + 161 }, 'se', 10), { x: 6, y: 4 });
      eq('past the last row is refused on a panel, in its words; a tile has room there', [
        cm.fits(wall, { x: 1, y: 9, w: 4, h: 3 }), cm.fits(wall, { x: 1, y: 8, w: 4, h: 3 }), cm.fits(tile, { x: 1, y: 9, w: 4, h: 3 }),
      ], [{ ok: false, reason: cm.PAST_BOTTOM }, { ok: true }, { ok: true }]);
      const full = { ...wall, root: { type: 'canvas', children: [{ type: 'text', text: 'A', at: { x: 1, y: 1, w: 12, h: 8 } }] } };
      eq('the first free place stops at the last row', [cm.firstFree(full, 12, 3), cm.firstFree(full, 12, 2), cm.firstFree(full, 4, 4)],
        [undefined, { x: 1, y: 9, w: 12, h: 2 }, undefined]);
      eq('a part placed, moved or nudged past the bottom is refused', [
        cm.placePart(full, { type: 'text', text: 'B' }, { x: 1, y: 10, w: 2, h: 2 }).reason,
        cm.movePartTo(full, 'root.children.0', { x: 1, y: 4, w: 12, h: 8 }).reason,
        cm.nudge({ ...wall, root: { type: 'canvas', children: [{ type: 'text', text: 'A', at: { x: 1, y: 9, w: 2, h: 2 } }] } }, 'root.children.0', 'down').reason,
      ], [cm.PAST_BOTTOM, cm.PAST_BOTTOM, cm.PAST_BOTTOM]);
      eq('a corner dragged below the screen stops at its last row', cm.resizeFrom({ x: 1, y: 2, w: 2, h: 2 }, 'se', { x: 5, y: 30 }, 10), { x: 1, y: 2, w: 5, h: 9 });
      eq('Row and Height are kept inside the panel\'s rows', [
        cm.atNumberPatch({ x: 1, y: 1, w: 2, h: 3 }, 'y', '20', 10), cm.atSizePatch({ x: 1, y: 4, w: 2, h: 3 }, 'h', '20', 10), cm.atNumberPatch({ x: 1, y: 1, w: 2, h: 3 }, 'y', '20'),
      ], [{ x: 1, y: 8, w: 2, h: 3 }, { x: 1, y: 4, w: 2, h: 7 }, { x: 1, y: 20, w: 2, h: 3 }]);
      eq('a part\'s size when first put on a panel is the panel\'s; on a tile the canvas\'s', [
        cm.sizeOf({ type: 'button', entity: 'light.a' }, wall), cm.sizeOf({ type: 'value', entity: 'sensor.a' }, wall), cm.sizeOf({ type: 'value', entity: 'sensor.a' }, tile),
        cm.sizeOf({ type: 'value', entity: 'sensor.a', at: { x: 1, y: 1, w: 5, h: 1 } }, wall),
      ], [{ w: 4, h: 4 }, { w: 4, h: 2 }, { w: 4, h: 1 }, { w: 5, h: 1 }]);
      const pagedWall = { ...wall, blanks: { ljos: { kind: 'light' } }, pages: { vifta: { root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: { x: 1, y: 1, w: 4, h: 4 } }] } } } };
      const placed = cm.placePart(pagedWall, { type: 'button', entity: 'light.a' }, { x: 1, y: 1, w: 4, h: 4 });
      const nudged = cm.nudge(placed.design, 'root.children.0', 'right');
      const sized = cm.resizeBy(nudged.design, 'root.children.0', 1, 1);
      const gone = cm.canvasDelete(sized.design, 'root.children.0');
      eq('pages and blanks survive every canvas edit byte for byte', [placed, nudged, sized, gone].map(r => [r.ok,
        JSON.stringify(r.design.pages) === JSON.stringify(pagedWall.pages), JSON.stringify(r.design.blanks) === JSON.stringify(pagedWall.blanks), r.design.panel, r.design.screen]),
        Array(4).fill([true, true, true, true, { width: 464, height: 404 }]));
      eq('a sensor with its name on a panel: a Text caption and the value', cm.placeSensorParts(wall, [{ entityId: 'sensor.a', label: 'Hiti' }]).design.root.children.map(c => [c.type, c.at]),
        [['text', { x: 1, y: 1, w: 8, h: 1 }], ['value', { x: 9, y: 1, w: 4, h: 1 }]]);
      eq('the bench draws a panel at its screen: the design, no fill, the screen\'s height', pm.panelBenchConfig(pagedWall),
        { type: pm.PANEL_CARD_TYPE, design: pagedWall, fill: {}, height: 404 });
      eq('the scale a panel is drawn at: whole when it fits, else what fits, as a percentage', [
        pm.panelScale({ width: 464, height: 404 }, 600), pm.panelScale({ width: 800, height: 480 }, 496), pm.panelScale({ width: 800, height: 480 }, 600, 240),
        pm.scaleText(1), pm.scaleText(0.62), pm.scaleText(0.6249),
      ], [1, 0.62, 0.5, '100 %', '62 %', '62 %']);
    }

    // Parts, Add from a device and Settings on a panel.
    {
      const s2 = {
        ...states,
        'scene.kvold': st('2026-12-31T10:00:00Z', { friendly_name: 'Kvöld' }),
        'fan.vifta': st('on', { friendly_name: 'Vifta', percentage: 33, percentage_step: 33.33 }),
        'button.hringja': st('unknown', { friendly_name: 'Dyrabjalla' }),
      };
      eq('a panel\'s Reads: a Button what it can press, a Stepper thermostats, a Slider lights and fans, a Switch what it switches (no doorbell button: a Button cannot press one)', [
        pm.panelReads('button', s2).map(e => e.entityId), pm.panelReads('stepper', s2).map(e => e.entityId),
        pm.panelReads('slider', s2).map(e => e.entityId), pm.panelReads('toggle', s2).map(e => e.entityId), pm.panelReads('value', s2),
      ], [
        ['climate.stofa_ofn', 'scene.kvold', 'light.stofa_lampi', 'light.stofa_loft', 'switch.stofa_vifta', 'fan.vifta'],
        ['climate.stofa_ofn'], ['light.stofa_lampi', 'light.stofa_loft', 'fan.vifta'], ['light.stofa_lampi', 'light.stofa_loft', 'switch.stofa_vifta', 'fan.vifta'], undefined,
      ]);
      eq('…named by their friendly name, else their id', pm.panelReads('stepper', s2)[0], { entityId: 'climate.stofa_ofn', label: 'climate.stofa_ofn', diagnostic: false, numeric: false });
      const hass = {
        devices: { d1: { name: 'Stofa' } },
        entities: { 'light.stofa_loft': { entity_id: 'light.stofa_loft', device_id: 'd1' }, 'scene.kvold': { entity_id: 'scene.kvold', device_id: 'd1' },
          'climate.stofa_ofn': { entity_id: 'climate.stofa_ofn', device_id: 'd1' }, 'sensor.stofa_hiti': { entity_id: 'sensor.stofa_hiti', device_id: 'd1' } },
        states: s2,
      };
      const src = fd.addable(hass, 'd1', pm.PANEL_PRESS_DOMAINS);
      eq('Add from a device on a panel also offers scenes and thermostats', [src.readings.map(e => e.entityId), src.switches.map(e => e.entityId).sort()],
        [['sensor.stofa_hiti'], ['climate.stofa_ofn', 'light.stofa_loft', 'scene.kvold']]);
      eq('…while a tile\'s offers what a toggle switches', fd.addable(hass, 'd1').switches.map(e => e.entityId), ['light.stofa_loft']);
      const items = pm.panelFromItems(src, true, blank, e => e.label, s2);
      eq('…each control as its panel part, alone; a reading with its name', items.map(i => [i.id, i.node.type, i.node.entity ?? null, i.node.dim ?? null, !!i.named]), [
        ['entity:sensor.stofa_hiti', 'row', null, null, true],
        ...src.switches.map(e => [`entity:${e.entityId}`, e.entityId.startsWith('climate') ? 'stepper' : 'button', e.entityId, e.entityId === 'light.stofa_loft' ? true : null, false]),
      ]);
      eq('a button\'s Icon: an icon name, empty clears, anything else refused in the validator\'s words', [
        pm.iconNamePatch('mdi:lamp'), pm.iconNamePatch(' '), pm.iconNamePatch('lampi'), pm.iconNamePatch('MDI:Lamp'),
      ], [{ ok: true, patch: { icon: 'mdi:lamp' } }, { ok: true, patch: { icon: undefined } }, { ok: false, reason: pm.ICON_WHY }, { ok: false, reason: pm.ICON_WHY }]);
      eq('a slider pointed at another entity keeps what it sets when it can, else the first it can', [
        pm.sliderReadsPatch('light.stofa_lampi', s2, 'brightness'), pm.sliderReadsPatch('fan.vifta', s2, 'brightness'), pm.sliderReadsPatch('light.stofa_loft', s2, 'color_temp'),
      ], [{ entity: 'light.stofa_lampi', of: 'brightness' }, { entity: 'fan.vifta', of: 'speed' }, { entity: 'light.stofa_loft', of: 'color_temp' }]);
      eq('a button\'s Reads: a new entity drops what it no longer takes (dim off a scene, cycle off a light)', [
        pm.buttonReadsPatch({ type: 'button', entity: 'light.stofa_loft', dim: true }, 'scene.kvold'),
        pm.buttonReadsPatch({ type: 'button', entity: 'fan.vifta', cycle: true }, 'light.stofa_loft'),
        pm.buttonReadsPatch({ type: 'button', entity: 'light.stofa_lampi' }, 'light.stofa_loft'),
      ], [{ entity: 'scene.kvold', dim: undefined }, { entity: 'light.stofa_loft', cycle: undefined }, { entity: 'light.stofa_loft' }]);
      eq('every panel part made here is valid on a panel', [...items.map(i => i.node), { type: 'button', entity: 'light.stofa_loft', icon: 'mdi:lamp', name: 'Loft', look: 'heat' }]
        .map(n => errorsOf({ ...blank, root: { type: 'canvas', children: [{ ...n, at: { x: 1, y: 1, w: 4, h: 3 } }] } })), Array(items.length + 1).fill([]));
    }
  }
  console.log('\npanel blanks, uses, a room\'s fill and pages');
  {
    const pb = req(join(process.cwd(), OUT, 'designer-ui', 'panel-blanks.js'));
    const pm = req(join(process.cwd(), OUT, 'designer-ui', 'panel-model.js'));
    const yaml = req('js-yaml');
    const errorsOf = (d) => { const r = dv.validateDesign(d); return 'errors' in r ? r.errors.map(e => e.message) : []; };
    const base = {
      name: 'Stofa', panel: true, screen: { width: 464, height: 404 },
      blanks: { title: { kind: 'text', label: 'Title' }, lights: { kind: 'light', label: 'Lights', list: true }, power: { kind: 'sensor', label: 'Power', list: true }, lampi: { kind: 'light', label: 'Lampi' } },
      root: { type: 'canvas', children: [
        { type: 'text', blank: 'title', at: { x: 1, y: 1, w: 6, h: 2 } },
        { type: 'value', sum: 'power', digits: 0, at: { x: 7, y: 1, w: 2, h: 2 } },
        { type: 'each', of: 'lights', at: { x: 1, y: 3, w: 12, h: 6 }, children: [{ type: 'button', blank: 'item', dim: true }] },
        { type: 'button', go: 'vifta', at: { x: 1, y: 9, w: 6, h: 2 } },
      ] },
      pages: { vifta: { title: 'Vifta', root: { type: 'canvas', children: [
        { type: 'button', blank: 'lampi', at: { x: 1, y: 1, w: 4, h: 4 } },
        { type: 'button', go: 'back', at: { x: 1, y: 9, w: 12, h: 2 } },
      ] } } },
    };
    eq('the fixture is a valid panel', errorsOf(base), []);

    eq('a blank\'s name from its label: folded, lower case, unique, never item or a reserved name, at most 32', [
      pb.blankName('Ljós í stofu', []), pb.blankName('Þvottahús ÆÐ', []), pb.blankName('Lights', ['lights']), pb.blankName('Lights', ['lights', 'lights_2']),
      pb.blankName('Item', []), pb.blankName('constructor', []), pb.blankName('12 ljós', []), pb.blankName('  ', []), pb.blankName('!!!', []),
      pb.blankName('a'.repeat(50), []).length, pb.blankName('a'.repeat(50), ['a'.repeat(32)]),
    ], ['ljos_i_stofu', 'thvottahus_aed', 'lights_2', 'lights_3', 'item_2', 'constructor_2', 'blank_12_ljos', 'blank', 'blank', 32, `${'a'.repeat(30)}_2`]);

    const added = pb.addBlank(base, { kind: 'heating', label: 'Hiti', list: true });
    eq('addBlank: named after its label, the kind and list kept, the design still valid', [added.ok, added.name, added.design.blanks.hiti, errorsOf(added.design), base.blanks.hiti],
      [true, 'hiti', { kind: 'heating', label: 'Hiti', list: true }, [], undefined]);
    eq('…with no label it is called after its kind; a label is cut to 60', [
      pb.addBlank(base, { kind: 'climate' }).design.blanks.thermostat, pb.addBlank(base, { kind: 'sensor', label: 'x'.repeat(80) }).design.blanks['x'.repeat(32)].label.length,
    ], [{ kind: 'climate', label: 'Thermostat' }, 60]);
    const full = { ...base, blanks: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`b${i}`, { kind: 'text' }])) , root: { type: 'canvas', children: [] }, pages: undefined };
    eq('…refused past 40 blanks', pb.addBlank(full, { kind: 'text', label: 'One more' }), { ok: false, reason: 'A panel has at most 40 blanks.' });

    const ren = pb.renameBlank(base, 'lights', 'ljos');
    eq('renameBlank: the key, its place among the blanks and every each of: follow', [ren.ok, Object.keys(ren.design.blanks), ren.design.root.children[2].of, errorsOf(ren.design)],
      [true, ['title', 'ljos', 'power', 'lampi'], 'ljos', []]);
    eq('…a sum: follows, and a blank: on another page', [pb.renameBlank(base, 'power', 'afl').design.root.children[1].sum, pb.renameBlank(base, 'lampi', 'lampi_2').design.pages.vifta.root.children[0].blank],
      ['afl', 'lampi_2']);
    eq('…refused: a name in use, a bad name, item, a reserved one, an unknown blank; the same name changes nothing', [
      pb.renameBlank(base, 'lights', 'power'), pb.renameBlank(base, 'lights', 'Ljós'), pb.renameBlank(base, 'lights', 'item'), pb.renameBlank(base, 'lights', 'constructor'),
      pb.renameBlank(base, 'nope', 'x'), pb.renameBlank(base, 'lights', 'lights').design === base,
    ], [{ ok: false, reason: 'There is already a blank called power.' }, { ok: false, reason: pb.BLANK_NAME_WHY }, { ok: false, reason: 'item is the name a repeating block gives each of its items. Call the blank something else.' },
      { ok: false, reason: 'A blank cannot be called constructor: that name is reserved.' }, { ok: false, reason: 'That blank is not there any more.' }, true]);
    const uses = [{ name: 'Stofa', fill: { lights: ['light.stofa_loft'], title: 'Stofa' } }, { name: 'Tómt', fill: {} }];
    eq('…and every use\'s fill key, the uses not held changed', [pb.renameBlankInUses(uses, 'lights', 'ljos'), uses[0].fill.lights !== undefined, pb.renameBlankInUses(uses, 'x', 'y') === uses],
      [[{ name: 'Stofa', fill: { ljos: ['light.stofa_loft'], title: 'Stofa' } }, { name: 'Tómt', fill: {} }], true, true]);
    eq('…onto a key a blank gone before left in a fill: the renamed blank\'s fill wins, whatever the order', [
      pb.renameBlankInUses([{ name: 'A', fill: { lamps: ['light.a'], lights: ['light.gamalt'] } }], 'lamps', 'lights')[0].fill,
      pb.renameBlankInUses([{ name: 'A', fill: { lights: ['light.gamalt'], lamps: ['light.a'] } }], 'lamps', 'lights')[0].fill,
    ], [{ lights: ['light.a'] }, { lights: ['light.a'] }]);
    eq('removeBlankInUses: the key gone from every use, other keys and uses as they were, the same array when none has it', [
      pb.removeBlankInUses(uses, 'title'), pb.removeBlankInUses(uses, 'nope') === uses, uses[0].fill.title,
    ], [[{ name: 'Stofa', fill: { lights: ['light.stofa_loft'] } }, { name: 'Tómt', fill: {} }], true, 'Stofa']);

    eq('setBlankLabel: set, cut to 60, empty removes it', [
      pb.setBlankLabel(base, 'lights', ' Ljós ').design.blanks.lights, pb.setBlankLabel(base, 'lights', 'y'.repeat(70)).design.blanks.lights.label.length, pb.setBlankLabel(base, 'lights', '').design.blanks.lights,
    ], [{ kind: 'light', label: 'Ljós', list: true }, 60, { kind: 'light', list: true }]);

    eq('blankReaders: the parts reading a blank, its list block and that block\'s items, on every page', [
      pb.blankReaders(base, 'lights').map(r => [r.path, r.page, r.how]), pb.blankReaders(base, 'lampi').map(r => [r.path, r.page, r.how]), pb.blankReaders(base, 'power').map(r => [r.path, r.how]), pb.blankReaders(base, 'nope'),
    ], [[['root.children.2', '', 'each'], ['root.children.2.children.0', '', 'item']], [['pages.vifta.root.children.0', 'vifta', 'blank']], [['root.children.1', 'sum']], []]);

    eq('setBlankKind: refused while a part that cannot read the kind reads it, naming the part and its page', [
      pb.setBlankKind(base, 'lights', 'sensor'), pb.setBlankKind(base, 'lampi', 'sensor'), pb.setBlankKind(base, 'power', 'light'), pb.setBlankKind(base, 'title', 'light'),
    ], [{ ok: false, reason: 'Lights is read by Button on the main page.' }, { ok: false, reason: 'Lampi is read by Button on the Vifta page.' },
      { ok: false, reason: 'Power is read by Value on the main page.' }, { ok: false, reason: 'Title is read by Text on the main page.' }]);
    eq('…taken where every reader can read it', [pb.setBlankKind(base, 'lampi', 'switch').design.blanks.lampi.kind, pb.setBlankKind(base, 'lights', 'scene').design.blanks.lights.kind,
      errorsOf(pb.setBlankKind(base, 'lights', 'heating').design)], ['switch', 'scene', []]);
    eq('setBlankList: refused while read as one entity, or as a list', [
      pb.setBlankList(base, 'lights', false), pb.setBlankList(base, 'lampi', true), pb.setBlankList(base, 'power', false),
    ], [{ ok: false, reason: 'Lights is read by Repeating block on the main page.' }, { ok: false, reason: 'Lampi is read by Button on the Vifta page.' },
      { ok: false, reason: 'Power is read by Value on the main page.' }]);
    const unread = pb.addBlank(base, { kind: 'sensor', label: 'CO2' }).design;
    eq('a text blank is never made a list: List, a kind for a list, and a new text list are refused', [
      pb.setBlankList(base, 'title', true), pb.setBlankKind(base, 'power', 'text'), pb.addBlank(base, { kind: 'text', list: true }),
      pb.LIST_KINDS, pb.TEXT_LIST_WHY,
    ], [{ ok: false, reason: 'A text blank cannot be a list.' }, { ok: false, reason: 'A text blank cannot be a list.' }, { ok: false, reason: 'A text blank cannot be a list.' },
      ['light', 'switch', 'heating', 'climate', 'sensor', 'scene'], 'A text blank cannot be a list.']);
    const yamlTextList = { ...base, blanks: { ...base.blanks, ord: { kind: 'text', list: true } } };
    eq('…one written in YAML may stop being one, and is left as it is otherwise', [pb.setBlankList(yamlTextList, 'ord', false).design.blanks.ord, errorsOf(yamlTextList)],
      [{ kind: 'text' }, []]);
    eq('…taken on a blank nothing reads, and off removes the key', [pb.setBlankList(unread, 'co2', true).design.blanks.co2, pb.setBlankList(pb.setBlankList(unread, 'co2', true).design, 'co2', false).design.blanks.co2],
      [{ kind: 'sensor', label: 'CO2', list: true }, { kind: 'sensor', label: 'CO2' }]);
    eq('removeBlank: refused while read, else gone; a blanks left empty removed', [
      pb.removeBlank(base, 'title'), pb.removeBlank(unread, 'co2').design.blanks.co2, Object.keys(pb.removeBlank(unread, 'co2').design.blanks).length,
      'blanks' in pb.removeBlank({ ...base, blanks: { x: { kind: 'text' } }, root: { type: 'canvas', children: [] }, pages: undefined }, 'x').design,
    ], [{ ok: false, reason: 'Title is read by Text on the main page.' }, undefined, 4, false]);

    eq('readsBlankChoices: the blanks of a kind the part can read, a list block\'s item first, a value\'s totals', [
      pb.readsBlankChoices(base, { type: 'button' }), pb.readsBlankChoices(base, { type: 'button', blank: 'item' }, 'lights'),
      pb.readsBlankChoices(base, { type: 'value' }), pb.readsBlankChoices(base, { type: 'text' }), pb.readsBlankChoices(base, { type: 'badge' }),
      pb.readsBlankChoices(base, { type: 'stepper' }), pb.readsBlankChoices(base, { type: 'value', blank: 'item' }, 'lights'),
      pb.readsBlankChoices(pb.addBlank(base, { kind: 'switch', label: 'Vifta' }).design, { type: 'slider', of: 'speed' }).map(c => c.name),
      pb.readsBlankChoices(pb.addBlank(base, { kind: 'switch', label: 'Vifta' }).design, { type: 'slider', of: 'brightness' }).map(c => c.name),
    ], [
      [{ kind: 'blank', name: 'lampi', label: 'Lampi' }], [{ kind: 'item', name: 'lights', label: 'Each item of Lights' }, { kind: 'blank', name: 'lampi', label: 'Lampi' }],
      [{ kind: 'sum', name: 'power', label: 'Total of Power' }], [{ kind: 'blank', name: 'title', label: 'Title' }], [{ kind: 'blank', name: 'title', label: 'Title' }],
      [], [{ kind: 'sum', name: 'power', label: 'Total of Power' }], ['vifta'], ['lampi'],
    ]);
    eq('the kinds a part reads', [{ type: 'button' }, { type: 'button', effect: 'Rainbow' }, { type: 'button', cycle: true }, { type: 'stepper' }, { type: 'slider' }, { type: 'slider', of: 'speed' }, { type: 'bar' }, { type: 'badge' }, { type: 'row' }].map(pb.readsKinds),
      [['light', 'switch', 'heating', 'climate', 'scene'], ['light'], ['switch'], ['climate', 'heating'], ['light'], ['switch'], ['sensor'], ['text'], []]);
    eq('readsPatch: exactly one of entity, blank and sum', [
      pb.readsPatch({ type: 'button', entity: 'light.a' }, { blank: 'lampi' }), pb.readsPatch({ type: 'value', sum: 'power' }, { entity: 'sensor.a' }), pb.readsPatch({ type: 'value', blank: 'x' }, { sum: 'power' }),
    ], [{ entity: undefined, blank: 'lampi', sum: undefined }, { entity: 'sensor.a', blank: undefined, sum: undefined }, { entity: undefined, blank: undefined, sum: 'power' }]);
    eq('…and on a text, own text and a blank', [pb.readsPatch({ type: 'text', text: 'Hæ' }, { blank: 'title' }), pb.readsPatch({ type: 'text', blank: 'title' }, { text: 'Stofa' })],
      [{ text: undefined, blank: 'title' }, { text: 'Stofa', blank: undefined }]);

    eq('repeatPart: the kind\'s part reading item, in an each over the blank', ['light', 'heating', 'scene', 'sensor', 'switch', 'climate', 'text'].map(k => pb.repeatPart('b', k)), [
      { type: 'each', of: 'b', children: [{ type: 'button', blank: 'item', dim: true }] }, { type: 'each', of: 'b', children: [{ type: 'button', blank: 'item', look: 'heat' }] },
      { type: 'each', of: 'b', children: [{ type: 'button', blank: 'item' }] }, { type: 'each', of: 'b', children: [{ type: 'value', blank: 'item' }] },
      { type: 'each', of: 'b', children: [{ type: 'button', blank: 'item' }] }, { type: 'each', of: 'b', children: [{ type: 'stepper', blank: 'item' }] },
      { type: 'each', of: 'b', children: [{ type: 'text', blank: 'item' }] },
    ]);
    eq('…each valid on a canvas over a list blank of its kind, 12 × 6 when placed', [
      ['light', 'heating', 'scene', 'sensor', 'switch', 'climate', 'text'].map(k => errorsOf({ name: 'x', panel: true, screen: { width: 464, height: 404 }, blanks: { b: { kind: k, list: true } },
        root: { type: 'canvas', children: [{ ...pb.repeatPart('b', k), at: { x: 1, y: 1, ...pb.REPEAT_SIZE } }] } })), pb.REPEAT_SIZE,
    ], [Array(7).fill([]), { w: 12, h: 6 }]);
    eq('Columns: 1–6, empty clears, words change nothing', ['3', '9', '0', ' 2.6 ', '', 'x'].map(pb.columnsPatch), [{ columns: 3 }, { columns: 6 }, { columns: 1 }, { columns: 3 }, { columns: undefined }, undefined]);

    // Uses.
    const one = pb.addUse([], 'Stofa');
    eq('addUse: a name of its own, an empty fill', [one, pb.addUse(one, 'Stofa').map(u => u.name), pb.addUse(one, '  ').map(u => u.name), pb.useNames(pb.addUse(one, 'Eldhús'))],
      [[{ name: 'Stofa', fill: {} }], ['Stofa', 'Stofa 2'], ['Stofa', 'Use 2'], ['Stofa', 'Eldhús']]);
    eq('renameUse and removeUse', [pb.renameUse(pb.addUse(one, 'Eldhús'), 1, 'Herbergi'), pb.renameUse(pb.addUse(one, 'Eldhús'), 1, 'stofa'), pb.renameUse(one, 0, ''), pb.removeUse(pb.addUse(one, 'Eldhús'), 0)],
      [{ ok: true, uses: [{ name: 'Stofa', fill: {} }, { name: 'Herbergi', fill: {} }] }, { ok: false, reason: 'There is already a use called Stofa.' }, { ok: false, reason: 'A use needs a name.' }, [{ name: 'Eldhús', fill: {} }]]);
    const u0 = { name: 'Stofa', fill: { lights: ['light.a', { entity: 'light.b', name: 'Lampi' }, 'light.c'], title: 'Stofa' } };
    eq('setFill: a value set, undefined removes it, the use given unchanged', [pb.setFill(u0, 'lampi', 'light.d').fill.lampi, 'title' in pb.setFill(u0, 'title', undefined).fill, u0.fill.lampi],
      ['light.d', false, undefined]);
    eq('moveFillItem: one item to another place, out of range unchanged', [pb.moveFillItem(u0, 'lights', 0, 2).fill.lights, pb.moveFillItem(u0, 'lights', 0, 5) === u0, pb.moveFillItem(u0, 'title', 0, 1) === u0],
      [[{ entity: 'light.b', name: 'Lampi' }, 'light.c', 'light.a'], true, true]);
    eq('cleanFill: keys of blanks the design no longer has dropped, the rest as they are', pb.cleanFill(base, { lights: ['light.a'], gone: 'x', title: 'S' }), { lights: ['light.a'], title: 'S' });
    eq('usesFrom: a stored list read leniently, every key an entry has kept; a list fill or a value that is not a list no use',
      [pb.usesFrom([{ name: 'A', fill: { x: 'light.a' }, skjar: 'Eldhús', v: 2 }, 5, { name: 3 }, { name: 'B' }, { name: 'C', fill: [1] }]), pb.usesFrom('x'), pb.usesFrom(undefined), pb.usesFrom({ name: 'A', fill: {} })],
      [[{ name: 'A', fill: { x: 'light.a' }, skjar: 'Eldhús', v: 2 }, { name: 'B', fill: {} }], [], [], []]);
    {
      const stored = [{ name: 'A', fill: { x: 'light.a' }, skjar: 'Eldhús' }, { dashboard: 'veggur', view: 0 }, { name: 'C', fill: [1] }, 'gamalt'];
      const read = pb.usesFrom(stored);
      const edited = pb.renameUse(read, 0, 'Á').uses.map(u => pb.setFill(u, 'y', 'Hæ'));
      eq('usesOut: the uses, then whatever was stored that is no use, as it was; an entry\'s own keys kept through edits', [
        pb.usesOut(stored, edited), pb.usesOut({ name: 'A', fill: {} }, [{ name: 'Ný', fill: {} }]), pb.usesOut('texti', []), pb.usesOut(undefined, read), pb.usesOut(null, []),
      ], [
        [{ name: 'Á', fill: { x: 'light.a', y: 'Hæ' }, skjar: 'Eldhús' }, { dashboard: 'veggur', view: 0 }, { name: 'C', fill: [1] }, 'gamalt'],
        [{ name: 'Ný', fill: {} }, { name: 'A', fill: {} }], ['texti'], [{ name: 'A', fill: { x: 'light.a' }, skjar: 'Eldhús' }], [null],
      ]);
      eq('…an entry\'s keys survive renameBlankInUses and removeBlankInUses', [pb.renameBlankInUses(read, 'x', 'z')[0].skjar, pb.removeBlankInUses(read, 'x')[0].skjar], ['Eldhús', 'Eldhús']);
    }
    eq('the card config for a use: its fill cleaned, every blank given', [pm.panelCardConfig(base, { name: 'S', fill: { title: 'Stofa', gone: 1 } }).fill, pm.panelCardConfig(base).fill],
      [{ title: 'Stofa', lights: [], power: [], lampi: '' }, { title: '', lights: [], power: [], lampi: '' }]);
    eq('…and its YAML parses back to it', yaml.load(pm.panelYaml(base, u0)), pm.panelCardConfig(base, u0));

    // From a room: an invented house.
    const hass = {
      areas: { stofa: { area_id: 'stofa', name: 'Stofa' }, herbergi: { area_id: 'herbergi', name: 'Herbergi' }, bad: { area_id: 'bad', name: 'Baðherbergi' } },
      devices: {
        loft: { id: 'loft', area_id: 'stofa', model: 'Dimmer 2' }, lampi: { id: 'lampi', area_id: 'stofa', model: 'Plug S' },
        skjar: { id: 'skjar', area_id: 'stofa', model: 'Wall Display' }, wled: { id: 'wled', area_id: 'stofa', model: 'FOSS' },
        vel: { id: 'vel', area_id: 'stofa', model: 'Camera' }, golf: { id: 'golf', area_id: 'herbergi', model: 'Plus 1' },
      },
      entities: {
        'light.stofa_loft': { entity_id: 'light.stofa_loft', device_id: 'loft', platform: 'shelly' }, 'sensor.stofa_loft_afl': { entity_id: 'sensor.stofa_loft_afl', device_id: 'loft', platform: 'shelly' },
        'light.stofa_lampi': { entity_id: 'light.stofa_lampi', device_id: 'lampi', platform: 'shelly' }, 'sensor.stofa_lampi_afl': { entity_id: 'sensor.stofa_lampi_afl', device_id: 'lampi', platform: 'shelly' },
        'light.stofa_skjar': { entity_id: 'light.stofa_skjar', device_id: 'skjar', platform: 'shelly' }, 'sensor.stofa_skjar_afl': { entity_id: 'sensor.stofa_skjar_afl', device_id: 'skjar', platform: 'shelly' },
        'light.stofa_bordi': { entity_id: 'light.stofa_bordi', device_id: 'wled', platform: 'wled' }, 'light.stofa_bordi_main': { entity_id: 'light.stofa_bordi_main', device_id: 'wled', platform: 'wled' },
        'camera.stofa_vel': { entity_id: 'camera.stofa_vel', device_id: 'vel', platform: 'reolink' }, 'light.stofa_vel_ljos': { entity_id: 'light.stofa_vel_ljos', device_id: 'vel', platform: 'reolink' },
        'sensor.stofa_hiti': { entity_id: 'sensor.stofa_hiti', device_id: 'loft' }, 'sensor.stofa_raki': { entity_id: 'sensor.stofa_raki', device_id: null, area_id: 'stofa' },
        'scene.stofa_kvold': { entity_id: 'scene.stofa_kvold', device_id: null, area_id: 'stofa' },
        'switch.herbergi_golfhiti': { entity_id: 'switch.herbergi_golfhiti', device_id: 'golf' }, 'sensor.herbergi_hiti': { entity_id: 'sensor.herbergi_hiti', device_id: 'golf' },
      },
      states: {
        'light.stofa_loft': st('on', { brightness: 120, supported_color_modes: ['brightness'] }), 'sensor.stofa_loft_afl': st('12', { device_class: 'power', unit_of_measurement: 'W' }),
        'light.stofa_lampi': st('off', { supported_color_modes: ['onoff'] }), 'sensor.stofa_lampi_afl': st('0', { device_class: 'power', unit_of_measurement: 'W' }),
        'light.stofa_skjar': st('off'), 'sensor.stofa_skjar_afl': st('3', { device_class: 'power' }),
        'light.stofa_bordi': st('on'), 'light.stofa_bordi_main': st('on'), 'camera.stofa_vel': st('idle'), 'light.stofa_vel_ljos': st('on'),
        'sensor.stofa_hiti': st('21.4', { device_class: 'temperature' }), 'sensor.stofa_raki': st('44', { device_class: 'humidity' }),
        'scene.stofa_kvold': st('2026-12-01T20:00:00Z', { friendly_name: 'Kvöld' }),
        'switch.herbergi_golfhiti': st('off', { friendly_name: 'Gólfhiti' }), 'sensor.herbergi_hiti': st('19', { device_class: 'temperature' }),
      },
    };
    const start = pb.roomStart(hass, 'stofa', 'Stofa', { width: 464, height: 404 });
    eq('the Room start: a valid panel with blanks, laid out as before, and a use named after the room', [
      errorsOf(start.design), Object.entries(start.design.blanks).map(([k, b]) => [k, b.kind, b.list ?? false]), start.use.name,
      start.design.root.children.map(c => [c.type, c.blank ?? c.sum ?? c.of, c.at.x, c.at.y, c.at.w, c.at.h]),
    ], [[], [['title', 'text', false], ['temperature', 'sensor', false], ['humidity', 'sensor', false], ['power', 'sensor', true], ['lights', 'light', true], ['heating', 'heating', true]], 'Stofa', [
      ['text', 'title', 1, 1, 6, 2], ['value', 'temperature', 7, 1, 2, 2], ['value', 'humidity', 9, 1, 2, 2], ['value', 'power', 11, 1, 2, 2],
      ['each', 'lights', 1, 3, 12, 6], ['each', 'heating', 1, 9, 12, 2]]]);
    eq('roomFill: the room\'s name, its readings by device class, its lights and their devices\' power; heating offered, not filled', [start.use.fill, start.offered], [{
      title: 'Stofa', temperature: 'sensor.stofa_hiti', humidity: 'sensor.stofa_raki',
      lights: ['light.stofa_bordi', 'light.stofa_lampi', 'light.stofa_loft'], power: ['sensor.stofa_lampi_afl', 'sensor.stofa_loft_afl'],
    }, { heating: ['switch.herbergi_golfhiti'] }]);
    eq('…left out: a wall display\'s own relay, a WLED main light and a light on a camera', ['light.stofa_skjar', 'light.stofa_bordi_main', 'light.stofa_vel_ljos'].map(id => pb.leftOutOfRoom(id, hass)), [true, true, true]);
    const extra = { ...start.design, blanks: { ...start.design.blanks, scenes: { kind: 'scene', list: true }, loft: { kind: 'light' }, co2: { kind: 'sensor', label: 'CO2' }, raki: { kind: 'sensor', label: 'Humidity' } } };
    eq('…a scene list the room\'s scenes, one light its first, a reading labelled Humidity by class, one of no known class left empty', (({ scenes, loft, co2, raki }) => [scenes, loft, co2, raki])(pb.roomFill(hass, 'stofa', extra).fill),
      [['scene.stofa_kvold'], 'light.stofa_bordi', undefined, 'sensor.stofa_raki']);
    const empty = pb.roomStart(hass, 'bad', 'Baðherbergi', { width: 464, height: 348 });
    eq('a room with nothing in it: the same design on its screen, a use with the title alone, heating still offered', [errorsOf(empty.design), empty.use, empty.offered, empty.design.root.children.map(c => [c.at.y, c.at.h])],
      [[], { name: 'Baðherbergi', fill: { title: 'Baðherbergi' } }, { heating: ['switch.herbergi_golfhiti'] }, [[1, 2], [1, 2], [1, 2], [1, 2], [3, 5], [8, 2]]]);
    eq('no room: the design and an empty use', [pb.roomStart(hass, '', 'Nýtt', { width: 464, height: 404 }).use, pb.roomStart(undefined, 'stofa', 'Nýtt', { width: 464, height: 404 }).use],
      [{ name: 'Nýtt', fill: {} }, { name: 'Nýtt', fill: {} }]);
    eq('the Room start\'s YAML for its use parses back to the card config', yaml.load(pm.panelYaml(start.design, start.use)), pm.panelCardConfig(start.design, start.use));

    {
      // A light group (shown) and its hidden members, a switch's status light, a
      // disabled light, an unavailable power sensor, a power sensor of a light's
      // device placed in another room, and a temperature sensor reading words.
      const h2 = JSON.parse(JSON.stringify(hass));
      const add = (id, e, s) => { h2.entities[id] = { entity_id: id, ...e }; h2.states[id] = s; };
      add('light.stofa_hopur', { device_id: null, area_id: 'stofa', platform: 'group' }, st('on'));
      add('light.stofa_hopur_a', { device_id: null, area_id: 'stofa', hidden: true }, st('on'));
      add('light.stofa_hopur_b', { device_id: null, area_id: 'stofa', hidden_by: 'integration' }, st('on'));
      add('light.stofa_lampi_staða', { device_id: 'lampi', entity_category: 'config' }, st('on'));
      add('light.stofa_lampi_greining', { device_id: 'lampi', entity_category: 'diagnostic' }, st('on'));
      add('light.stofa_slokkt', { device_id: 'loft', disabled_by: 'user' }, st('off'));
      add('sensor.stofa_loft_afl_2', { device_id: 'loft' }, st('unavailable', { device_class: 'power' }));
      add('sensor.stofa_loft_afl_3', { device_id: 'loft' }, st('unknown', { device_class: 'power' }));
      add('sensor.stofa_loft_afl_4', { device_id: 'loft', area_id: 'herbergi' }, st('7', { device_class: 'power' }));
      add('sensor.stofa_a_hiti', { device_id: null, area_id: 'stofa' }, st('heitt', { device_class: 'temperature' }));
      add('sensor.stofa_a_raki', { device_id: null, area_id: 'stofa', entity_category: 'diagnostic' }, st('50', { device_class: 'humidity' }));
      add('switch.stofa_hiti_falinn', { device_id: null, area_id: 'stofa', hidden: true }, st('off'));
      add('switch.stofa_hiti_stilling', { device_id: 'loft', entity_category: 'config' }, st('off'));
      const f2 = pb.roomFill(h2, 'stofa', start.design);
      eq('roomFill leaves out what is hidden or disabled, a device\'s settings and diagnostics, unavailable or unknown power, power placed in another room, and a reading that is no number; a group stays',
        [f2.fill.lights, f2.fill.power, f2.fill.temperature, f2.fill.humidity, f2.offered.heating],
        [['light.stofa_bordi', 'light.stofa_hopur', 'light.stofa_lampi', 'light.stofa_loft'], ['sensor.stofa_lampi_afl', 'sensor.stofa_loft_afl'], 'sensor.stofa_hiti', 'sensor.stofa_raki',
          ['switch.herbergi_golfhiti']]);
    }
    {
      // Every screen from 4 rows to 48 (600 wide, 50 px a row): a valid Room
      // start, the lights block at least one row high.
      const bad = [];
      for (let rows = 4; rows <= 48; rows++) {
        const d = pb.roomDesign('Stofa', { width: 600, height: rows * 50 });
        const ls = d.root.children.find(c => c.of === 'lights'), hs = d.root.children.find(c => c.of === 'heating');
        const errs = errorsOf(d);
        if (dv.panelRows(d.screen) !== rows || errs.length || !ls || ls.at.h < 1 || !hs || hs.at.y + hs.at.h - 1 > rows) bad.push([rows, errs, ls?.at, hs?.at]);
      }
      eq('the Room start on every screen from 4 rows to 48: valid, the lights at least one row', bad, []);
      eq('…on 4 rows: the lights one row, the heating the last row; on 5 as before', [
        pb.roomDesign('S', { width: 1280, height: 400 }).root.children.slice(4).map(c => [c.at.y, c.at.h]), pb.roomDesign('S', { width: 600, height: 250 }).root.children.slice(4).map(c => [c.at.y, c.at.h]),
      ], [[[3, 1], [4, 1]], [[3, 1], [4, 2]]]);
    }
    eq('heatingOffers alone, and what each kind is filled from, by name', [pb.heatingOffers(hass), pb.kindEntities(hass.states, 'scene'), pb.kindEntities(hass.states, 'switch').map(e => e.id), pb.kindEntities(hass.states, 'text')],
      [['switch.herbergi_golfhiti'], [{ id: 'scene.stofa_kvold', label: 'Kvöld' }], ['switch.herbergi_golfhiti'], []]);

    // Pages.
    const pg = pb.addPage(base, 'Lýsing');
    eq('addPage: named after its title, one Back button 12 wide on the last rows', [pg.ok, pg.page, pg.design.pages.lysing, errorsOf(pg.design), Object.keys(pg.design.pages)],
      [true, 'lysing', { title: 'Lýsing', root: { type: 'canvas', children: [{ type: 'button', go: 'back', at: { x: 1, y: 9, w: 12, h: 2 } }] } }, [], ['vifta', 'lysing']]);
    eq('…never back, never another page\'s name (a blank\'s is another list); refused past 12', [pb.addPage(base, 'Back').page, pb.addPage(base, 'Vifta').page, pb.addPage(base, 'Lampi').page,
      pb.addPage({ ...base, pages: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`p${i}`, { root: { type: 'canvas', children: [] } }])), root: { type: 'canvas', children: [] } }, 'X')],
    ['back_2', 'vifta_2', 'lampi', { ok: false, reason: 'A panel has at most 12 pages.' }]);
    eq('renamePageTitle: set, cut to 60, empty removes it', [pb.renamePageTitle(base, 'vifta', 'Loftun').design.pages.vifta.title, 'title' in pb.renamePageTitle(base, 'vifta', ' ').design.pages.vifta],
      ['Loftun', false]);
    eq('removePage: refused while a button opens it, naming the part and its page, else gone', [
      pb.removePage(base, 'vifta'), pb.removePage({ ...base, root: { type: 'canvas', children: [{ type: 'button', entity: 'light.a', more: 'vifta', at: { x: 1, y: 1, w: 4, h: 4 } }] } }, 'vifta'),
      'pages' in pb.removePage({ ...base, root: { type: 'canvas', children: [] } }, 'vifta').design,
    ], [{ ok: false, reason: 'Vifta is opened by Button to vifta on the main page.' }, { ok: false, reason: 'Vifta is opened by Button on the main page.' }, false]);
    eq('pageNames, pageRoot and withPageRoot', [pb.pageNames(base), pb.pageRoot(base, '') === base.root, pb.pageRoot(base, 'vifta') === base.pages.vifta.root, pb.pageRoot(base, 'nope'),
      pb.withPageRoot(base, 'vifta', { type: 'canvas', children: [] }).pages.vifta, pb.withPageRoot(base, '', { type: 'canvas', children: [] }).root.children.length],
    [['vifta'], true, true, undefined, { title: 'Vifta', root: { type: 'canvas', children: [] } }, 0]);
    eq('Opens and More box choices', [pb.goChoices(base, ''), pb.goChoices(base, 'vifta'), pb.moreChoices(base)], [
      [{ value: '', label: 'Nothing' }, { value: 'vifta', label: 'Vifta' }], [{ value: '', label: 'Nothing' }, { value: 'back', label: 'Back' }],
      [{ value: '', label: 'None' }, { value: 'vifta', label: 'Vifta' }]]);
    eq('…a More box never offers the page it is on', [pb.moreChoices(base, 'vifta'), pb.moreChoices(base, '')],
      [[{ value: '', label: 'None' }], [{ value: '', label: 'None' }, { value: 'vifta', label: 'Vifta' }]]);

    // A page seen as a design of its own: its root is the design's root, the main
    // root waits in its place, so every canvas edit runs on it unchanged.
    const pv = pb.pageView(base, 'vifta');
    eq('pageView: the main page and a page not there are the design itself', [pb.pageView(base, '') === base, pb.pageView(base, 'nope') === base], [true, true]);
    eq('…a page: its root the root, the main root in the page\'s place, its title and every other key kept, still valid',
      [pv.root === base.pages.vifta.root, pv.pages.vifta.root === base.root, pv.pages.vifta.title, pv.blanks === base.blanks, pv.screen === base.screen, errorsOf(pv)],
      [true, true, 'Vifta', true, true, []]);
    eq('…seen again, the design as it was (the same roots, the same key order)', [JSON.stringify(pb.pageView(pv, 'vifta')) === JSON.stringify(base),
      pb.pageView(pv, 'vifta').root === base.root, pb.pageView(pv, 'vifta').pages.vifta.root === base.pages.vifta.root], [true, true, true]);
    const pvEdit = pb.pageView({ ...pv, root: { ...pv.root, children: [...pv.root.children, { type: 'text', text: 'Vifta', at: { x: 5, y: 1, w: 8, h: 1 } }] } }, 'vifta');
    eq('…an edit made on the view lands on the page, the main page untouched', [pvEdit.pages.vifta.root.children.length, pvEdit.root === base.root, errorsOf(pvEdit)], [3, true, []]);
    const renamed = pb.renameBlank(pv, 'lampi', 'ljos');
    eq('…a blank renamed on the view follows on every page', renamed.ok && [pb.pageView(renamed.design, 'vifta').pages.vifta.root.children[0].blank, Object.keys(renamed.design.blanks).includes('ljos')],
      ['ljos', true]);

    eq('fillsBox: a part placed on the canvas (a block too), or an each\'s only part; nothing else', [
      pb.fillsBox(base, 'root.children.3'), pb.fillsBox(base, 'root.children.2.children.0'), pb.fillsBox(base, 'root.children.2'),
      pb.fillsBox({ ...base, root: { type: 'canvas', children: [{ type: 'row', at: { x: 1, y: 1, w: 6, h: 2 }, children: [{ type: 'button', entity: 'light.a' }] }] } }, 'root.children.0.children.0'),
      pb.fillsBox({ ...base, root: { type: 'canvas', children: [{ type: 'each', of: 'lights', at: { x: 1, y: 1, w: 6, h: 2 }, children: [{ type: 'button', blank: 'item' }, { type: 'text', text: 'a' }] }] } }, 'root.children.0.children.0'),
      pb.fillsBox(base, 'root'), pb.fillsBox(base, 'root.children.9'),
    ], [true, true, true, false, false, false, false]);

    const btn = { type: 'button', entity: 'light.a', dim: true, look: 'heat', more: 'vifta', name: 'Lampi', icon: 'mdi:lamp', at: { x: 1, y: 1, w: 4, h: 4 } };
    eq('opensPatch: a page or Back takes away what a button that turns the page cannot have, keeping Name and Icon', [
      pb.opensPatch(btn, 'vifta', 'light.b'), pb.opensPatch({ type: 'button', blank: 'lampi', effect: 'Regnbogi', cycle: true, data: { a: 1 } }, 'back'),
    ], [
      { ok: true, patch: { go: 'vifta', entity: undefined, blank: undefined, dim: undefined, look: undefined, effect: undefined, more: undefined, cycle: undefined, data: undefined } },
      { ok: true, patch: { go: 'back', entity: undefined, blank: undefined, dim: undefined, look: undefined, effect: undefined, more: undefined, cycle: undefined, data: undefined } },
    ]);
    eq('…Nothing on a button that turns the page: it presses the first entity offered; with none, refused; on any other button nothing changes', [
      pb.opensPatch({ type: 'button', go: 'back' }, '', 'light.b'), pb.opensPatch({ type: 'button', go: 'back' }, ''), pb.opensPatch(btn, '', 'light.b'),
    ], [
      { ok: true, patch: { go: undefined, entity: 'light.b' } }, { ok: false, reason: 'Home Assistant has nothing a button can press, so it keeps turning the page.' }, { ok: true, patch: {} },
    ]);
  }
  console.log('\nthe panel card\'s editor: its bodies, the fill as rows, edits that keep the config\'s keys');
  {
    const pe = req(join(process.cwd(), OUT, 'room-panel-editor-logic.js'));
    const rp = req(join(process.cwd(), OUT, 'room-panel-logic.js'));
    const pb = req(join(process.cwd(), OUT, 'designer-ui', 'panel-blanks.js'));
    const valid = (d) => { const r = dv.validateDesign(d); return r.ok ? true : r.errors.slice(0, 3); };
    const DESIGN = { name: 'Stofa', panel: true, screen: { width: 464, height: 404 },
      blanks: { title: { kind: 'text', label: 'Room name' }, temperature: { kind: 'sensor' }, lights: { kind: 'light', list: true, label: 'Lights' }, heating: { kind: 'heating', label: 'Heating' } },
      root: { type: 'canvas', children: [
        { type: 'text', blank: 'title', at: { x: 1, y: 1, w: 8, h: 1 } },
        { type: 'value', blank: 'temperature', at: { x: 9, y: 1, w: 4, h: 1 } },
        { type: 'each', of: 'lights', children: [{ type: 'button', blank: 'item', dim: true }], at: { x: 1, y: 2, w: 12, h: 6 } },
        { type: 'button', blank: 'heating', look: 'heat', at: { x: 1, y: 8, w: 12, h: 3 } }] } };
    const CFG = { type: 'custom:hdd-room-panel', language: 'is', design: DESIGN,
      fill: { title: 'Stofa', lights: ['light.stofa_loft', { entity: 'light.stofa_lampi', name: 'Lampi', icon: 'mdi:lamp', more: 'vifta' }], gamalt: 'light.x' },
      height: 404, aukalykill: { a: 1 } };
    const keys = (c) => Object.keys(c);

    // editorState: the four bodies.
    eq('editorState: a valid panel design is `design`, with its name and screen', pe.editorState(CFG),
      { kind: 'design', design: DESIGN, name: 'Stofa', screen: '464 × 404' });
    const bad = { ...DESIGN, root: { type: 'canvas', children: [{ type: 'text', blank: 'nafn', at: { x: 1, y: 1, w: 4, h: 1 } }] } };
    const inv = pe.editorState({ type: 'x', design: bad });
    eq('…a panel that does not validate is `invalid`, its name and the first error in words', [inv.kind, inv.name, typeof inv.error, inv.error.length > 0, /nafn/.test(inv.error)], ['invalid', 'Stofa', 'string', true, true]);
    eq('…a design that is not a panel is `invalid`, with the card\'s own line',
      pe.editorState({ design: { name: 'Flís', free: true, root: { type: 'canvas', children: [] } } }),
      { kind: 'invalid', name: 'Flís', error: 'This design is not a panel. A panel design has panel: true and a screen.' });
    eq('…#89\'s keys and no design are `legacy`; a design of null is no design; neither is `empty`; odd configs never throw', [
      pe.editorState({ type: 'x', title: 'Stofa', lights: ['light.a'] }).kind, pe.editorState({ design: null, heating: ['switch.a'] }).kind,
      pe.editorState({ type: 'x' }).kind, pe.editorState({ design: null }).kind, pe.editorState(null).kind, pe.editorState([1, 2]).kind, pe.editorState('text').kind,
      pe.editorState({ design: 7 }).kind, pe.editorState({ design: [] }).kind,
    ], ['legacy', 'legacy', 'empty', 'empty', 'empty', 'empty', 'empty', 'invalid', 'invalid']);

    // blankRows: declared order, values as shown, strays apart.
    eq('blankRows: one row per declared blank in their order — label (the name when none), kind, list, the value; strays apart',
      pe.blankRows(DESIGN, CFG.fill), { rows: [
        { name: 'title', label: 'Room name', kind: 'text', list: false, value: 'Stofa', items: [] },
        { name: 'temperature', label: 'temperature', kind: 'sensor', list: false, value: '', items: [] },
        { name: 'lights', label: 'Lights', kind: 'light', list: true, value: '', items: [{ entity: 'light.stofa_loft' }, { entity: 'light.stofa_lampi', name: 'Lampi', icon: 'mdi:lamp' }] },
        { name: 'heating', label: 'Heating', kind: 'heating', list: false, value: '', items: [] },
      ], strays: ['gamalt'] });
    const odd = pe.blankRows(DESIGN, { title: 12, temperature: { entity: 'sensor.stofa_hiti', name: 'Hiti' }, lights: 'light.stofa_loft', heating: 5 });
    eq('…values of odd types: a number as words, an item object as its id, one item alone as a list of one, a number as nothing',
      odd.rows.map(r => r.list ? r.items : r.value), ['12', 'sensor.stofa_hiti', [{ entity: 'light.stofa_loft' }], '']);
    eq('…a fill that is a list, or no fill, fills nothing and has no strays; a design without blanks has no rows', [
      pe.blankRows(DESIGN, ['light.a']).rows.map(r => r.value + r.items.length), pe.blankRows(DESIGN, ['light.a']).strays,
      pe.blankRows(DESIGN, undefined).strays, pe.blankRows({ ...DESIGN, blanks: undefined }, { a: 1 }), pe.blankRows(null, null),
    ], [['0', '0', '0', '0'], [], [], { rows: [], strays: ['a'] }, { rows: [], strays: [] }]);
    eq('…list items that are not entities are kept in their places as odd ones (so Remove is what takes them out); a blank of an unknown kind is not a row',
      [pe.blankRows(DESIGN, { lights: [1, 'nope', { entity: 'light.a' }, null] }).rows[2].items,
        pe.blankRows({ ...DESIGN, blanks: { a: { kind: 'lampi' }, b: 'x', c: { kind: 'light' } } }, {}).rows.map(r => r.name)],
      [[{ entity: '', odd: true }, { entity: '', odd: true }, { entity: 'light.a' }, { entity: '', odd: true }], ['c']]);
    const ODD_LIST = { fill: { lights: [1, 'light.a', 'nope'] } };
    eq('…an edit keeps the odd items where they were: a move, an add, a name; Remove takes one out', [
      pe.moveItem(ODD_LIST, 'lights', 1, 0).fill.lights, pe.addItem(ODD_LIST, 'lights', 'light.b').fill.lights, pe.setItemName(ODD_LIST, 'lights', 1, 'A').fill.lights,
      pe.setItemName(ODD_LIST, 'lights', 0, 'A') === ODD_LIST, pe.removeItem(ODD_LIST, 'lights', 2).fill.lights],
      [['light.a', 1, 'nope'], [1, 'light.a', 'nope', 'light.b'], [1, { entity: 'light.a', name: 'A' }, 'nope'], true, [1, 'light.a']]);
    const WORDS = { name: 'Orð', panel: true, screen: { width: 464, height: 404 }, blanks: { ord: { kind: 'text', list: true } },
      root: { type: 'canvas', children: [{ type: 'each', of: 'ord', children: [{ type: 'text', blank: 'item' }], at: { x: 1, y: 1, w: 12, h: 4 } }] } };
    const WCFG = { design: WORDS, fill: { ord: ['Góðan dag', 3, { a: 1 }] } };
    eq('…a text list\'s items are its words (a number as its text); anything else is odd', pe.blankRows(WORDS, WCFG.fill).rows[0].items,
      [{ entity: '', text: 'Góðan dag' }, { entity: '', text: '3' }, { entity: '', odd: true }]);
    eq('…words added to a text list, new words for one, empty words removing it; an entity id is refused unless the list is of entities', [
      pe.addItem(WCFG, 'ord', '  Bless ', 'text').fill.ord, pe.addItem(WCFG, 'ord', '  ', 'text') === WCFG, pe.addItem(WCFG, 'ord', 'Bless') === WCFG,
      pe.setItemText(WCFG, 'ord', 1, 'Þrír').fill.ord, pe.setItemText(WCFG, 'ord', 0, ' ').fill.ord, pe.setItemText(WCFG, 'ord', 7, 'x') === WCFG],
      [['Góðan dag', 3, { a: 1 }, 'Bless'], true, true, ['Góðan dag', 'Þrír', { a: 1 }], [3, { a: 1 }], true]);

    // setBlank and the list edits: a new config, the rest untouched.
    const s1 = pe.setBlank(CFG, 'temperature', 'sensor.stofa_hiti');
    eq('setBlank: a new config, the key added to the fill; every other key and its order untouched', [keys(s1), s1.fill, CFG.fill.temperature, s1.aukalykill === CFG.aukalykill],
      [keys(CFG), { ...CFG.fill, temperature: 'sensor.stofa_hiti' }, undefined, true]);
    eq('…replacing a value keeps its place in the fill', keys(pe.setBlank(CFG, 'title', 'Eldhús').fill), keys(CFG.fill));
    const s2 = pe.setBlank(CFG, 'title', '');
    eq('…an emptied blank\'s key is removed; an emptied fill stays {}', [keys(s2.fill), pe.setBlank({ type: 'x', fill: { title: 'a' } }, 'title', '   ').fill], [['lights', 'gamalt'], {}]);
    eq('…on a config with no fill, the fill is added last; a fill that is a list is replaced', [keys(pe.setBlank({ type: 'x', design: DESIGN }, 'title', 'Bað')), pe.setBlank({ fill: ['a'] }, 'title', 'Bað').fill],
      [['type', 'design', 'fill'], { title: 'Bað' }]);
    eq('…a list set: items as ids, a one-item list written as a list; [] removes it', [
      pe.setBlank(CFG, 'lights', [{ entity: 'light.a' }, { entity: 'light.b', name: 'B' }]).fill.lights, pe.setBlank(CFG, 'lights', [{ entity: 'light.a' }]).fill.lights,
      'lights' in pe.setBlank(CFG, 'lights', []).fill], [['light.a', { entity: 'light.b', name: 'B' }], ['light.a'], false]);
    const a1 = pe.addItem({ type: 'x', fill: {} }, 'lights', 'light.a');
    eq('addItem: the first item is written as a list of one; the next appended', [a1.fill, pe.addItem(a1, 'lights', 'light.b').fill], [{ lights: ['light.a'] }, { lights: ['light.a', 'light.b'] }]);
    eq('…an item added to a blank whose value was one item alone makes it a list', pe.addItem({ fill: { lights: 'light.a' } }, 'lights', 'light.b').fill, { lights: ['light.a', 'light.b'] });
    eq('removeItem: the item goes; the last one takes the key with it', [pe.removeItem(CFG, 'lights', 0).fill.lights, 'lights' in pe.removeItem(pe.removeItem(CFG, 'lights', 0), 'lights', 0).fill],
      [[{ entity: 'light.stofa_lampi', name: 'Lampi', icon: 'mdi:lamp', more: 'vifta' }], false]);
    eq('moveItem: an item moves, its name, icon and other keys kept; out of range or in place is the same config', [
      pe.moveItem(CFG, 'lights', 1, 0).fill.lights, pe.moveItem(CFG, 'lights', 0, 5) === CFG, pe.moveItem(CFG, 'lights', 1, 1) === CFG, pe.moveItem(CFG, 'lights', -1, 0) === CFG],
      [[{ entity: 'light.stofa_lampi', name: 'Lampi', icon: 'mdi:lamp', more: 'vifta' }, 'light.stofa_loft'], true, true, true]);
    eq('setItemName / setItemIcon: an id becomes an item with a name; clearing both makes it an id again; other keys kept', [
      pe.setItemName(CFG, 'lights', 0, 'Loft').fill.lights[0], pe.setItemIcon(CFG, 'lights', 0, 'mdi:ceiling-light').fill.lights[0],
      pe.setItemIcon(pe.setItemName(pe.setItemName(CFG, 'lights', 0, 'Loft'), 'lights', 0, ''), 'lights', 0, '').fill.lights[0],
      pe.setItemName(CFG, 'lights', 1, '').fill.lights[1], pe.setItemName(CFG, 'lights', 9, 'X') === CFG],
      [{ entity: 'light.stofa_loft', name: 'Loft' }, { entity: 'light.stofa_loft', icon: 'mdi:ceiling-light' }, 'light.stofa_loft',
        { entity: 'light.stofa_lampi', icon: 'mdi:lamp', more: 'vifta' }, true]);
    eq('…every list edit keeps the config\'s other keys and their order', [keys(pe.addItem(CFG, 'lights', 'light.c')), keys(pe.removeItem(CFG, 'lights', 0)),
      keys(pe.moveItem(CFG, 'lights', 1, 0)), keys(pe.setItemName(CFG, 'lights', 0, 'x')), keys(pe.setItemIcon(CFG, 'lights', 0, 'mdi:x'))].every(k => JSON.stringify(k) === JSON.stringify(keys(CFG))), true);
    eq('removeStrays: only the keys of no declared blank go; with none, the same config', [pe.removeStrays(CFG).fill, keys(pe.removeStrays(CFG))],
      [{ title: 'Stofa', lights: CFG.fill.lights }, keys(CFG)]);
    const clean = pe.removeStrays(CFG);
    eq('…on a fill with no strays it is the same config', pe.removeStrays(clean) === clean, true);
    eq('edits on odd configs never throw: null, a list, a fill of numbers', [
      pe.setBlank(null, 'title', 'a').fill, pe.addItem([1], 'lights', 'light.a').fill, pe.removeItem({ fill: { lights: 7 } }, 'lights', 0).fill, pe.setItemName({ fill: 3 }, 'lights', 0, 'a').fill ?? null],
      [{ title: 'a' }, { lights: ['light.a'] }, {}, 3]);

    // The domains, shared with the designer's Fill.
    eq('kindDomains: the same table the designer\'s Fill offers by (one table, not two)', [pe.kindDomains('light'), pe.kindDomains('heating'), pe.kindDomains('text'), pe.kindDomains('nope'),
      pe.kindDomains('scene') === pb.KIND_DOMAINS.scene], [['light'], ['switch', 'climate', 'input_boolean', 'light'], [], [], true]);

    // convertLegacy.
    const OLD = { type: 'custom:hdd-room-panel', title: 'Stofa', temperature: 'sensor.stofa_hiti', humidity: 'sensor.stofa_raki', height: 350, aukalykill: 1, language: 'is',
      lights: [{ entity: 'light.stofa_loft', name: 'Loft', power: 'sensor.stofa_loft_afl', color_temp: true, scenes: ['scene.stofa_kvold'] }, 'light.stofa_lampi'],
      heating: ['switch.stofa_golfhiti', 'climate.stofa_ofn'] };
    const conv = pe.convertLegacy(OLD);
    const gen = rp.legacyToDesign(OLD);
    eq('convertLegacy: type, design and fill from legacyToDesign, then the other keys in their order; the old keys gone',
      [keys(conv), conv.design, conv.fill, conv.height, conv.language, conv.aukalykill], [['type', 'design', 'fill', 'height', 'aukalykill', 'language'], gen.design, gen.fill, 350, 'is', 1]);
    eq('…it compiles valid, is a design the editor shows, and watches the same entities the old config did', [valid(conv.design), pe.editorState(conv).kind,
      rp.watchedIds(conv.design, conv.fill).sort(), rp.panelSource(conv).legacy],
      [true, 'design', (() => { const s = rp.panelSource(OLD); return rp.watchedIds(s.design, s.fill).sort(); })(), false]);
    eq('…pages are carried into the design, not kept as a key', (() => { const c = pe.convertLegacy({ ...OLD, pages: { vifta: { root: { type: 'canvas', children: [] } } } });
      return ['pages' in c, !!c.design.pages?.vifta]; })(), [false, true]);
    eq('…never throws on an odd config', [keys(pe.convertLegacy(null)), keys(pe.convertLegacy({ lights: 5 }))], [['type', 'design', 'fill'], ['type', 'design', 'fill']]);

    // withDesign, setHeight, setLanguage.
    const NEW = { ...DESIGN, name: 'Eldhús' };
    const wd = pe.withDesign(CFG, NEW, { title: 'Eldhús' });
    eq('withDesign: the design and fill replaced in their places, the rest as it was', [keys(wd), wd.design, wd.fill, wd.aukalykill === CFG.aukalykill], [keys(CFG), NEW, { title: 'Eldhús' }, true]);
    eq('…on an empty config they are added after type', keys(pe.withDesign({ type: 'x' }, NEW, {})), ['type', 'design', 'fill']);
    eq('setHeight: a whole number of px is written as a number; empty removes the key; anything else is the same config, and parseHeight says why', [
      pe.setHeight(CFG, '348').height, keys(pe.setHeight(CFG, '348')), 'height' in pe.setHeight(CFG, ' '), pe.setHeight(CFG, 'hátt') === CFG, pe.setHeight(CFG, '0') === CFG, pe.setHeight(CFG, '12.5') === CFG,
      pe.parseHeight('300'), pe.parseHeight(''), pe.parseHeight('-3').ok],
      [348, keys(CFG), false, true, true, true, { ok: true, value: 300 }, { ok: true }, false]);
    eq('setLanguage: a code is written, empty removes the key, the rest untouched', [pe.setLanguage(CFG, 'en').language, 'language' in pe.setLanguage(CFG, ''), keys(pe.setLanguage({ type: 'x' }, 'is'))],
      ['en', false, ['type', 'language']]);
    // The designer's panel mode (Design panel in this editor).
    const pmm = req(join(process.cwd(), OUT, 'designer-ui', 'panel-model.js'));
    eq('displayUse: the card\'s fill as the one use "This display", a copy; a fill that is not a map is empty', [
      pmm.displayUse(CFG.fill), pmm.displayUse(CFG.fill).fill === CFG.fill, pmm.displayUse(['a']), pmm.displayUse(undefined)],
      [{ name: 'This display', fill: CFG.fill }, false, { name: 'This display', fill: {} }, { name: 'This display', fill: {} }]);
    const ap = pmm.appliedPanel(DESIGN, { ...CFG.fill, temperature: 'sensor.stofa_hiti' });
    eq('appliedPanel: the design and the fill as the use holds it (a stray kept: only the editor\'s Remove takes one out; a blank removed in the designer has left the use already) — or why not, for an invalid design', [
      ap.ok, ap.design === DESIGN, ap.fill, ap.fill === CFG.fill, pmm.appliedPanel(bad, {}).ok, pmm.appliedPanel(bad, {}).reason, pmm.appliedPanel(DESIGN, undefined).fill],
      [true, true, { ...CFG.fill, temperature: 'sensor.stofa_hiti' }, false, false, pmm.APPLY_INVALID, {}]);
    eq('panelCopy: a new panel record for My panels, named by the design, its use the display\'s fill under that name', pmm.panelCopy('stofa_2', DESIGN, CFG.fill, 'T'),
      { id: 'stofa_2', design: DESIGN, updated: 'T', kind: 'panel', name: 'Stofa', uses: [{ name: 'Stofa', fill: CFG.fill }] });
    eq('…an unsaved copy is named "<name> (unsaved copy)", in the design too', (() => { const c = pmm.panelCopy('s', DESIGN, {}, 'T', true); return [c.name, c.design.name, c.uses[0].name, DESIGN.name]; })(),
      ['Stofa (unsaved copy)', 'Stofa (unsaved copy)', 'Stofa', 'Stofa']);
    eq('isEntityId: what the validator and the panel read as an id', ['light.stofa_loft', 'Light.x', 'light', 'light.', 'light.a b', ''].map(pe.isEntityId), [true, false, false, false, false, false]);
    // A blank takes the domains of its kind: anything else is refused with a reason.
    eq('wrongDomain: an id of another domain than the kind takes is refused, naming the domains; the right domain, words and an unknown kind pass', [
      pe.wrongDomain('light', 'sensor.stofa_hiti'), pe.wrongDomain('heating', 'light.stofa_loft'), pe.wrongDomain('sensor', 'switch.x'),
      pe.wrongDomain('text', 'sensor.x'), pe.wrongDomain('nope', 'sensor.x'), pe.wrongDomain('light', '')],
      ['Only light entities go here, such as light.stofa_loft.', '', 'Only sensor entities go here, such as sensor.stofa_loft.', '', '', '']);
    eq('…heating names all four', pe.wrongDomain('heating', 'scene.x'), 'Only switch, climate, input_boolean or light entities go here, such as switch.stofa_loft.');
    eq('addItem: an id of the wrong domain for the list\'s kind is the same config', [pe.addItem(CFG, 'lights', 'sensor.stofa_hiti', 'light') === CFG,
      pe.addItem(CFG, 'lights', 'light.stofa_ny', 'light').fill.lights.at(-1)], [true, 'light.stofa_ny']);
    // A single blank's item keeps its name and icon while its entity stays; a new entity starts clean.
    const ITEMCFG = { fill: { heating_1: { entity: 'switch.stofa_golfhiti', name: 'Gólfhiti', icon: 'mdi:heating-coil' } } };
    eq('setBlank: the same entity again keeps the item (same config); another entity is a bare id', [pe.setBlank(ITEMCFG, 'heating_1', 'switch.stofa_golfhiti') === ITEMCFG,
      pe.setBlank(ITEMCFG, 'heating_1', ' switch.stofa_golfhiti ').fill.heating_1, pe.setBlank(ITEMCFG, 'heating_1', 'switch.stofa_ofn').fill.heating_1],
      [true, ITEMCFG.fill.heating_1, 'switch.stofa_ofn']);
    // Height as the card reads it.
    eq('parseHeight: "350px" is 350 as the card reads it; heightShown shows a stored "350px" as 350', [pe.parseHeight('350px'), pe.parseHeight(' 350 PX '), pe.parseHeight('350p').ok,
      pe.setHeight(CFG, '300px').height, pe.heightShown(350), pe.heightShown('350px'), pe.heightShown(' 280 '), pe.heightShown('hátt'), pe.heightShown(undefined)],
      [{ ok: true, value: 350 }, { ok: true, value: 350 }, false, 300, '350', '350', '280', 'hátt', '']);
    // A list past what the display draws.
    eq('listNote: nothing up to 40 items; past it, how many the display draws', [pe.listNote(40), pe.listNote(41), pe.listNote(0)],
      ['', 'The display draws the first 40 of these 41.', '']);
  }

  console.log('\nacting and the format: text lists, toggles filled wrong, thermostat readings, brightness bounds, error words, page openers');
  {
    const rpx = req(join(process.cwd(), OUT, 'room-panel-logic.js'));
    const pbx = req(join(process.cwd(), OUT, 'designer-ui', 'panel-blanks.js'));
    const at = (x, y, w, h) => ({ x, y, w, h });
    const flat = (n) => (n ? [n, ...(n.children ?? []).flatMap(flat)] : []);
    const P = (children, blanks) => dc.compileDesign({ name: 'P', panel: true, screen: { width: 464, height: 404 }, blanks, root: { type: 'canvas', children } });
    const S = {
      'switch.stofa_a': { state: 'on', attributes: {} }, 'scene.stofa_kvold': { state: 'scening', attributes: {} },
      'climate.stofa_ofn': { state: 'heat', attributes: { current_temperature: 19.5, temperature: 21 } },
      'climate.stofa_nytt': { state: 'heat', attributes: { temperature: 21 } },
      'sensor.stofa_raki': { state: '45.2', attributes: { device_class: 'humidity' } },
    };
    const tl = P([{ type: 'each', of: 'ord', at: at(1, 1, 12, 4), children: [{ type: 'text', blank: 'item' }] }, { type: 'text', blank: 'tala', at: at(1, 5, 6, 1) }],
      { ord: { kind: 'text', list: true }, tala: { kind: 'text' } });
    const tlx = xp.expandFree(tl, S, { fill: { ord: ['Morgunn', 7, '', null, Number.NaN, { entity: 'light.x' }, 'Kvöld'], tala: 21 } });
    eq('a text list blank: each item a word (a string, or a finite number as its text), drawn by the each\'s text on item; a number on a text blank is its text', [
      tl.ok, flat(tlx.root).filter(n => n.type === 'text').map(n => n.text),
      flat(xp.expandFree(tl, S, { fill: { ord: 'Einn', tala: Number.POSITIVE_INFINITY } }).root).filter(n => n.type === 'text').map(n => n.text),
    ], [true, ['Morgunn', '7', 'Kvöld', '21'], ['Einn']]);
    const tg = P([{ type: 'toggle', blank: 'r', at: at(1, 1, 3, 2) }, { type: 'toggle', blank: 's', at: at(4, 1, 3, 2) }], { r: { kind: 'switch' }, s: { kind: 'switch' } });
    eq('a toggle whose blank is filled with what a toggle cannot switch (a scene) draws nothing; one filled with a switch draws', [
      tg.ok, flat(xp.expandFree(tg, S, { fill: { r: 'scene.stofa_kvold', s: 'switch.stofa_a' } }).root).filter(n => n.type === 'toggle').map(n => n.entityId),
    ], [true, ['switch.stofa_a']]);
    const th = P([{ type: 'value', blank: 't', digits: 1, unit: '°', at: at(1, 1, 4, 1) }, { type: 'value', entity: 'climate.stofa_nytt', digits: 1, at: at(5, 1, 4, 1) }], { t: { kind: 'sensor' } });
    eq('a value with digits on a thermostat reads the room\'s temperature, never its mode; with none, nothing is drawn', [
      th.ok, flat(xp.expandFree(th, S, { fill: { t: 'climate.stofa_ofn' } }).root).filter(n => n.type === 'value').map(n => n.reading.text),
    ], [true, ['19.5°']]);
    const lg = rpx.legacyToDesign({ title: 'Stofa', temperature: 'climate.stofa_ofn', humidity: 'sensor.stofa_raki' });
    eq('an old config\'s header: a thermostat as the temperature reads 19.5°; humidity with no unit reads 45%', [
      flat(xp.expandFree(dc.compileDesign(lg.design), S, { fill: lg.fill }).root).filter(n => n.type === 'value').map(n => n.reading.text),
    ], [['19.5°', '45%']]);
    const bs = (extra, free = true) => {
      const r = dv.validateDesign(free ? { free: true, root: { type: 'column', children: [{ type: 'slider', of: 'brightness', entity: 'light.stofa_loft', ...extra }] } }
        : { root: { type: 'column', children: [{ type: 'slider', role: 'brightness', ...extra }] } });
      return r.ok ? true : r.errors.map(e => e.message);
    };
    eq('a brightness slider\'s min and max are 0–100 (of: brightness and role: brightness); inside, valid', [
      bs({ min: -5 }), bs({ max: 150 }), bs({ min: 0, max: 100 }), bs({ min: 10, max: 90 }), bs({ min: 120, max: 130 }, false), bs({ min: 0 }, false),
    ], [['min (-5) must be from 0 to 100 on a brightness slider'], ['max (150) must be from 0 to 100 on a brightness slider'], true, true,
      ['min (120) must be from 0 to 100 on a brightness slider', 'max (130) must be from 0 to 100 on a brightness slider'], true]);
    eq('readableError: the designer\'s words where it has them, else the message with every path said as "another part"; designErrorLine as before', [
      um.readableError('shares a cell with root.children[0]; two parts on a canvas cannot overlap'),
      um.readableError('shares a cell with pages.vifta.root.children[2]; two parts on a canvas cannot overlap'),
      um.readableError('each cannot be nested inside another each'), um.readableError('unknown type "bogus"'), um.readableError("a page's root must be a canvas: the whole screen"),
      um.designErrorLine([{ message: 'each cannot be nested inside another each' }]),
    ], ['shares a cell with another part; two parts on a canvas cannot overlap', 'shares a cell with another part; two parts on a canvas cannot overlap',
      'A Per channel block cannot go inside another Per channel block.', 'unknown type "bogus"', "a page's root must be a canvas: the whole screen",
      'The design has an error, so the card draws its error tile: A Per channel block cannot go inside another Per channel block.']);
    const USES = [{ name: 'a', fill: { lights: [{ entity: 'light.a', more: 'p' }, 'light.b'], h: { entity: 'switch.x', more: 'p' } } }, { name: 'b', fill: { lights: { entity: 'light.c', more: 'q' } } }];
    eq('fillOpeners: the uses\' fill items that open a page; pageRemovedText says how many lose their More box', [
      pbx.fillOpeners(USES, 'p'), pbx.fillOpeners(USES, 'q'), pbx.fillOpeners(USES, 'r'), pbx.fillOpeners([], 'p'),
      pbx.pageRemovedText('Vifta', 0), pbx.pageRemovedText('Vifta', 1), pbx.pageRemovedText('Vifta', 2),
    ], [2, 1, 0, 0, 'Vifta page removed', 'Vifta page removed; 1 item in the uses opened it and loses its More box', 'Vifta page removed; 2 items in the uses opened it and lose their More box']);
  }

  // ── the designer keeps what it cannot read, and counts what the card counts ──
  console.log('\ndesigner — unknown records, copies, data and the node cap over pages');
  {
    // compiledFor: a data value set to undefined is absent, as JSON has it.
    dc.clearCompileCache();
    const btn = (data) => ({ free: true, root: { type: 'column', children: [{ type: 'button', entity: 'script.stofa_kvold', data }] } });
    const withU = dc.compiledFor(btn({ hours: 1, x: undefined }));
    const plain = dc.compiledFor(btn({ hours: 1 }));
    dc.clearCompileCache();
    const plainFirst = dc.compiledFor(btn({ hours: 1 }));
    const withUAfter = dc.compiledFor(btn({ hours: 1, x: undefined }));
    eq('a script button\'s data value set to undefined counts as absent: valid, whichever of the two equal-JSON designs is compiled first',
      [withU.ok, plain.ok, plainFirst.ok, withUAfter.ok, dv.validateDesign(btn({ hours: 1, x: undefined })).ok], [true, true, true, true, true]);
    eq('…nine values with one undefined: eight counted, valid', dv.validateDesign(btn(Object.fromEntries([...'abcdefgh'].map(k => [k, 1]).concat([['i', undefined]])))).ok, true);

    // The node cap over a panel's pages: "Add several…" counts what the validator counts.
    const pcv = (n) => ({ type: 'canvas', children: Array.from({ length: n }, (_, i) => ({ type: 'text', text: 'x', at: { x: 1, y: (i % 10) + 1, w: 1, h: 1 } })) });
    const paged = { name: 'Veggur', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [] },
      pages: { a: { root: pcv(0) }, b: { root: { type: 'canvas', children: Array.from({ length: 190 }, () => ({ type: 'text', text: 'x', at: { x: 1, y: 1, w: 1, h: 1 } })) } } } };
    // (page b's parts overlap, so it is not valid: only the count matters here)
    eq('sensorRowsRoom counts every page\'s parts: 193 nodes leave room for 2 rows, not 66', upl.sensorRowsRoom(paged, 45), 2);
    const room = { name: 'Veggur', panel: true, screen: { width: 464, height: 1856 }, root: { type: 'canvas', children: [] },
      pages: { vifta: { root: { type: 'canvas', children: Array.from({ length: 190 }, (_, i) => ({ type: 'text', text: 'x', at: { x: (i % 12) + 1, y: Math.floor(i / 12) + 1, w: 1, h: 1 } })) } } } };
    eq('…a panel with a page of 190 parts is valid', dv.validateDesign(room).ok, true);
    const many = Array.from({ length: 10 }, (_, i) => ({ entityId: `sensor.stofa_${i}`, label: `Mælir ${i}` }));
    const r = cm.placeSensorParts(room, many);
    eq('placeSensorParts on its main page: refused in its own words, saying how many fit (192 nodes with the page\'s)', [r.ok, r.reason], [false, upl.sensorRowsRefusal(4)]);
    const pb2 = req(join(process.cwd(), OUT, 'designer-ui', 'panel-blanks.js'));
    const rv = cm.placeSensorParts(pb2.pageView({ ...room, root: { type: 'canvas', children: [] }, pages: { vifta: { root: { type: 'canvas', children: [] } }, main: room.pages.vifta } }, 'vifta'), many);
    eq('…on a page\'s view the main root and the other pages are counted too', [rv.ok, rv.reason], [false, upl.sensorRowsRefusal(3)]);

    // The panel store never writes over, or removes, a record it does not list.
    const mem = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
    const acct = () => { const m = new Map(); return { m, callWS: async (msg) => {
      if (msg.type === 'frontend/get_user_data') return { value: m.has(msg.key) ? JSON.parse(JSON.stringify(m.get(msg.key))) : null };
      if (msg.type === 'frontend/set_user_data') { m.set(msg.key, JSON.parse(JSON.stringify(msg.value))); return null; }
      throw new Error('unknown'); } }; };
    const wall = { name: 'Veggur', panel: true, screen: { width: 464, height: 404 }, root: { type: 'canvas', children: [] } };
    const odd = { id: 'veggur', kind: 'gluggi', design: { root: { type: 'column', children: [] } }, updated: '2026-12-01T00:00:00Z', annad: 1 };
    {
      const h = acct(), s = mem();
      const panels = ust.createPanelStore(h, s);
      h.m.set(ust.PANELS_STORAGE_KEY, { version: 1, designs: [odd] });
      const sv = await panels.save({ id: 'veggur', design: wall, updated: '2026-12-31T00:00:00Z', kind: 'panel', name: 'Veggur' });
      eq('save under the id of a record the panel store does not list: nothing written, answered as a refused create', [sv, h.m.get(ust.PANELS_STORAGE_KEY).designs],
        [{ taken: ['veggur'], accountRead: true }, [odd]]);
      s.setItem(ust.PANELS_STORAGE_KEY, JSON.stringify({ version: 1, designs: [{ id: 'veggur', design: wall, updated: '2026-12-30T00:00:00Z', kind: 'panel', name: 'Veggur' }] }));
      eq('…listed from this browser, the account\'s unknown record under the id: the list shows this browser\'s', (await panels.list()).map(p => p.id), ['veggur']);
      eq('…Delete removes the browser\'s record it listed and leaves the account\'s', [await panels.remove('veggur'), h.m.get(ust.PANELS_STORAGE_KEY).designs, JSON.parse(s.getItem(ust.PANELS_STORAGE_KEY)).designs],
        [{ gone: true }, [odd], []]);
      h.m.set(ust.PANELS_STORAGE_KEY, { version: 1, designs: [odd, { id: 'stofa', design: wall, updated: '2026-12-30T00:00:00Z', kind: 'panel', name: 'Stofa' }] });
      eq('…a save of a listed panel keeps the unknown record beside it', [await panels.save({ id: 'stofa', design: { ...wall, name: 'Stofa 2' }, updated: '2026-12-31T00:00:00Z', kind: 'panel', name: 'Stofa 2' }),
        h.m.get(ust.PANELS_STORAGE_KEY).designs.map(d => [d.id, d.kind])], [{ where: 'account' }, [['veggur', 'gluggi'], ['stofa', 'panel']]]);
    }
    {
      const h = acct(), s = mem();
      const designs = ust.createUserStore(h, s);
      eq('the designs\' store saves as before', await designs.save({ id: 'ljos', design: { root: { type: 'text', text: 'a' } }, updated: '2026-12-30T10:00:00Z' }), { where: 'account' });
    }
    // Duplicate: every key but the id and the name, deep-copied.
    const rec = { id: 'veggur', design: wall, updated: '2026-12-30T00:00:00Z', kind: 'panel', name: 'Veggur', uses: [{ name: 'Eldhús', fill: { lights: ['light.eldhus_loft'] } }], fill: { title: 'Eldhús' }, updatedBy: 'annar' };
    const cp = ust.panelRecordCopy(rec, 'veggur_copy', 'Veggur (copy)', '2026-12-31T00:00:00Z');
    eq('panelRecordCopy: its own id, name, design name and time; every other stored key kept', cp, { id: 'veggur_copy', design: { ...wall, name: 'Veggur (copy)' }, updated: '2026-12-31T00:00:00Z', kind: 'panel', name: 'Veggur (copy)',
      uses: rec.uses, fill: { title: 'Eldhús' }, updatedBy: 'annar' });
    ok('…deep copies: nothing shared with the record', cp.uses !== rec.uses && cp.uses[0].fill !== rec.uses[0].fill && cp.fill !== rec.fill && cp.design.root !== rec.design.root);
  }
} finally {
  rmSync(OUT, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} failure(s)` : '\nOK');
process.exitCode = failures ? 1 : 0;
