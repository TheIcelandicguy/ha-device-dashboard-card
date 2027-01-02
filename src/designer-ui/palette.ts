/**
 * What the tile designer offers to drop: the parts that make sense for the
 * devices a design is for, the simple design a new one starts from, and the id
 * a new design gets.
 *
 * The palette is built from the roles the chosen devices really have
 * (`rolesAvailable`, the union of `resolveRoles` over them), so nobody is offered
 * a power reading for a fleet with no meter. With no device of the chosen kinds —
 * or none with a reading or a switch — it is the layout parts and the name and
 * room text alone, and `paletteNote` says why.
 *
 * Every node here passes `validateDesign` on its own and inside a row: a
 * container must have a child, so the Row and Column parts carry a spacer. They
 * also carry the gap (and the Row the centring) of the Simple start's row, so
 * parts put into them do not touch. A slider carries `grow: 1`: it has no width
 * of its own worth the name, so in a row it takes the room the row has spare.
 * A bar and a Space carry it for the same reason.
 *
 * The parts: Row, Column, Grid (two columns, holding a spacer like the Row),
 * Space, and Per channel (an `each` over the channels, holding a spacer like the
 * Row) when a device of the chosen kinds has more than one channel or any
 * channel role; the name and room; a value per reading, a bar per reading with
 * a natural range, an icon per role an icon can show and a Label (a badge with
 * its own text); the switch, the input button and a slider per slider role.
 *
 * Below those, "This device's sensors": the chosen device's own sensors that no
 * role reads (`deviceSensors`), each a value bound to that entity
 * (`sensorPart`). A design holding one reads that device's entities by id, so it
 * fits that device only; the workbench says so (`tiedNote`).
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type {
  ChannelRole, DesignNode, DesignRole, DeviceProfile, DeviceRole, HADevice,
  HADeviceDashboardConfig, TileDesign,
} from '../types';
import type { States } from '../channels';
import { entityLabel, nameWords } from '../helpers';
import { isOwn } from '../attention';
import { resolveRoles } from '../designer/roles';
import { CHANNEL_ROLES, DEVICE_ROLES, MAX_DESIGN_NODES } from '../designer/validate';
import { isUsableDesignId } from './config-ops';

export interface AvailableRoles {
  /** Device roles at least one device has, in `DEVICE_ROLES` order. */
  device: DeviceRole[];
  /** Channel roles at least one channel has, in `CHANNEL_ROLES` order. */
  channel: ChannelRole[];
  /** The most channels any one device has. */
  maxChannels: number;
}

export interface PaletteItem {
  id: string;
  label: string;
  /** `sensor`: one of the chosen device's own sensors (`sensorItems`); `info`:
   *  a house info item on a free tile (`infoItems` in house-info-parts.ts). */
  group: 'layout' | 'show' | 'control' | 'sensor' | 'info';
  node: DesignNode;
  /** A sensor item made with "Add with name" (`sensorItems(…, true)`): the
   *  sensor its row reads, which on the canvas itself is placed as two parts
   *  (`placeSensorParts`) rather than as the row. A house info item carries its
   *  part as `part` and `entityId` ''. */
  named?: { entityId: string; label: string; kind?: 'value' | 'toggle'; part?: DesignNode };
}

export function rolesAvailable(
  devices: HADevice[], states: States, config: HADeviceDashboardConfig,
): AvailableRoles {
  const device = new Set<string>();
  const channel = new Set<string>();
  let maxChannels = 0;
  for (const d of devices ?? []) {
    const r = resolveRoles(d, states, config);
    for (const k of Object.keys(r.device)) device.add(k);
    for (const ch of r.channels) for (const k of Object.keys(ch)) channel.add(k);
    maxChannels = Math.max(maxChannels, r.channels.length);
  }
  return {
    device: DEVICE_ROLES.filter(r => device.has(r)),
    channel: CHANNEL_ROLES.filter(r => channel.has(r)),
    maxChannels,
  };
}

/** Roles that read as a number with a unit, in the order the palette lists them. */
const READINGS: ReadonlyArray<{ role: DesignRole; label: string }> = [
  { role: 'power', label: 'Power' },
  { role: 'energy', label: 'Energy' },
  { role: 'brightness', label: 'Brightness' },
  { role: 'temperature', label: 'Temperature' },
  { role: 'humidity', label: 'Humidity' },
  { role: 'battery', label: 'Battery' },
  { role: 'signal', label: 'Signal' },
];

/** Roles a slider drives (the validator's `SLIDER_ROLES`), in palette order. */
export const SLIDERS: ReadonlyArray<{ role: DesignRole; label: string }> = [
  { role: 'brightness', label: 'Brightness slider' },
  { role: 'cover', label: 'Position slider' },
  { role: 'climate', label: 'Temperature slider' },
];

/** Readings a bar can show, each with a range it fills over (the card's
 *  default is 0–100, `barFraction`). A signal strength is in dBm, so its bar
 *  carries -100 to 0, or it would always draw empty. In palette order. */
export const BARS: ReadonlyArray<{ role: DesignRole; label: string; min?: number; max?: number }> = [
  { role: 'power', label: 'Power bar' },
  { role: 'brightness', label: 'Brightness bar' },
  { role: 'humidity', label: 'Humidity bar' },
  { role: 'battery', label: 'Battery bar' },
  { role: 'signal', label: 'Signal bar', min: -100, max: 0 },
  { role: 'cover', label: 'Position bar' },
];

/** Roles an icon shows a state of, in palette order. */
export const ICONS: ReadonlyArray<{ role: DesignRole; label: string }> = [
  { role: 'state', label: 'State icon' },
  { role: 'battery', label: 'Battery icon' },
  { role: 'signal', label: 'Signal icon' },
  { role: 'online', label: 'Online icon' },
  { role: 'update', label: 'Update icon' },
];

/** The palette's Space: unlike the placeholder a Row comes with, it has `grow`,
 *  so the workbench never takes it for one. */
const SPACE: DesignNode = { type: 'spacer', style: { grow: 1 } };

function barNode(role: DesignRole): DesignNode {
  const b = BARS.find(x => x.role === role);
  const n: DesignNode = { type: 'bar', role };
  if (b?.min !== undefined) n.min = b.min;
  if (b?.max !== undefined) n.max = b.max;
  n.style = { grow: 1 };
  return n;
}

/** A slider for `role`, as the palette and the Simple start put it down. */
const sliderNode = (role: DesignRole): DesignNode => ({ type: 'slider', role, style: { grow: 1 } });

function has(roles: AvailableRoles, role: DesignRole): boolean {
  return (roles.device as string[]).includes(role) || (roles.channel as string[]).includes(role);
}

/** The space between parts the starters and the palette's containers keep. */
const GAP = 8;
/** One line of parts, centred across: the Simple start's row and the Row part. */
const ROW_STYLE = { align: 'center', gap: GAP } as const;


/** The parts offered for these roles. A fresh array of fresh nodes each call.
 *  On a canvas (`canvas`) there is no Space: an empty cell is the space. A free
 *  design (`free`) belongs to no device, so it is offered the layout parts, a
 *  Text (`{ type: 'text', text: 'Text' }`) and a Label, whatever the roles. */
export function paletteFor(roles: AvailableRoles, opts: { canvas?: boolean; free?: boolean } = {}): PaletteItem[] {
  const items: PaletteItem[] = [
    { id: 'row', label: 'Row', group: 'layout', node: { type: 'row', style: { ...ROW_STYLE }, children: [{ type: 'spacer' }] } },
    { id: 'column', label: 'Column', group: 'layout', node: { type: 'column', style: { gap: GAP }, children: [{ type: 'spacer' }] } },
    { id: 'grid', label: 'Grid', group: 'layout', node: { type: 'grid', columns: 2, style: { gap: GAP }, children: [{ type: 'spacer' }] } },
  ];
  if (!opts.canvas) items.push({ id: 'space', label: 'Space', group: 'layout', node: JSON.parse(JSON.stringify(SPACE)) as DesignNode });
  if (opts.free) {
    items.push(
      { id: 'text', label: 'Text', group: 'show', node: { type: 'text', text: 'Text' } },
      { id: 'badge', label: 'Label', group: 'show', node: { type: 'badge', text: 'Label' } },
    );
    return items;
  }
  // A block repeated once per channel: worth offering only when a device has
  // more than one channel, or a channel role to repeat.
  if (roles.maxChannels > 1 || roles.channel.length > 0) {
    items.push({ id: 'each', label: 'Per channel', group: 'layout', node: { type: 'each', of: 'channels', children: [{ type: 'spacer' }] } });
  }
  items.push(
    { id: 'name', label: 'Name', group: 'show', node: { type: 'text', source: 'name' } },
    { id: 'room', label: 'Room', group: 'show', node: { type: 'text', source: 'area' } },
  );
  const bar = (role: DesignRole): void => {
    const b = BARS.find(x => x.role === role);
    if (b && has(roles, role)) items.push({ id: `bar-${role}`, label: b.label, group: 'show', node: barNode(role) });
  };
  for (const { role, label } of READINGS) {
    if (has(roles, role)) items.push({ id: `value-${role}`, label: `${label} value`, group: 'show', node: { type: 'value', role } });
    bar(role);
  }
  // A cover's position has no value part of its own; its bar follows the readings.
  bar('cover');
  for (const { role, label } of ICONS) {
    if (has(roles, role)) items.push({ id: `icon-${role}`, label, group: 'show', node: { type: 'icon', role } });
  }
  items.push({ id: 'badge', label: 'Label', group: 'show', node: { type: 'badge', text: 'Label' } });
  if (has(roles, 'state')) items.push({ id: 'switch', label: 'Switch', group: 'control', node: { type: 'toggle', role: 'state' } });
  if (has(roles, 'input')) items.push({ id: 'input', label: 'Input button', group: 'control', node: { type: 'toggle', role: 'input' } });
  for (const { role, label } of SLIDERS) {
    if (has(roles, role)) items.push({ id: `slider-${role}`, label, group: 'control', node: sliderNode(role) });
  }
  return items;
}

/** Parts every fleet is offered, device or not (and the online icon, which
 *  every device has): they say nothing about what the devices can do. */
const ALWAYS = new Set(['row', 'column', 'grid', 'space', 'name', 'room', 'badge', 'icon-online']);

/** One line saying why the palette holds only layout and text, or undefined
 *  when it offers more. */
export function paletteNote(roles: AvailableRoles): string | undefined {
  // Every device has the `online` role, so no device roles means no devices.
  if (roles.device.length === 0 && roles.channel.length === 0) {
    return 'No device of the chosen types is on this dashboard, so only layout parts, the name and room, and a label are offered.';
  }
  if (paletteFor(roles).some(i => !ALWAYS.has(i.id))) return undefined;
  return 'None of the chosen devices has a reading or a switch, so only layout parts, the name and room, the online icon and a label are offered.';
}

/** The design a new one starts from: the tile stacks its parts top to bottom (a
 *  column), and its first line is a row with the device's name and, when the
 *  devices have an on/off, its switch. When they have a brightness, a second
 *  line holds its slider, so a new dimmer design can dim from the start. A part
 *  added to the tile goes under those lines; a Row is one more line. */
export function simpleDesign(name: string, profiles: DeviceProfile[], roles: AvailableRoles): TileDesign {
  const children: DesignNode[] = [{ type: 'text', source: 'name', style: { grow: 1 } }];
  if (has(roles, 'state')) children.push({ type: 'toggle', role: 'state' });
  const lines: DesignNode[] = [{ type: 'row', style: { ...ROW_STYLE }, children }];
  if (has(roles, 'brightness')) lines.push({ type: 'row', style: { ...ROW_STYLE }, children: [sliderNode('brightness')] });
  return {
    name,
    applies_to: [...(profiles ?? [])],
    root: { type: 'column', style: { gap: GAP }, children: lines },
  };
}

/**
 * The root a new Canvas design starts from: the device's name across the top,
 * one cell high — 9 columns beside a switch 3 × 2 when the devices have an
 * on/off, else all 12 —, then on the next free row a brightness slider 12 × 2
 * when they dim, then a power value 5 × 1 when they measure it. Places as on a
 * canvas: `at` in cells, 1-based.
 */
export function starterCanvas(roles: AvailableRoles): DesignNode {
  const state = has(roles, 'state');
  const children: DesignNode[] = [{ type: 'text', source: 'name', at: { x: 1, y: 1, w: state ? 9 : 12, h: 1 } }];
  if (state) children.push({ type: 'toggle', role: 'state', at: { x: 10, y: 1, w: 3, h: 2 } });
  let row = state ? 3 : 2;
  if (has(roles, 'brightness')) { children.push({ type: 'slider', role: 'brightness', at: { x: 1, y: row, w: 12, h: 2 } }); row += 2; }
  if (has(roles, 'power')) children.push({ type: 'value', role: 'power', at: { x: 1, y: row, w: 5, h: 1 } });
  return { type: 'canvas', children };
}

/**
 * The design New design's Free tile start makes: a free design (`free: true`,
 * no kinds — it belongs to no device) holding one Text part that reads its
 * name. `rows`: in a column, so parts stack under it; `canvas`: on a canvas,
 * 8 × 1 at the top left.
 */
export function starterFree(name: string, layout: 'rows' | 'canvas'): TileDesign {
  const text: DesignNode = { type: 'text', text: name };
  return layout === 'canvas'
    ? { name, free: true, root: { type: 'canvas', children: [{ ...text, at: { x: 1, y: 1, w: 8, h: 1 } }] } }
    : { name, free: true, root: { type: 'column', children: [text] } };
}

// ── the chosen device's own sensors ─────────────────────────────────────────

/** One of a device's own sensors no role reads, as Parts lists it. */
export interface DeviceSensor {
  entityId: string;
  /** Its name under the device (`entityLabel`): "CPU load" on "Borðtölva". */
  label: string;
  /** It has an `entity_category` (diagnostic or config): listed after the rest. */
  diagnostic: boolean;
  /** Its state is a number: what a bar can read. */
  numeric: boolean;
}

type SensorHass = { states?: States; entities?: Record<string, { entity_category?: string | null } | undefined> };

/** A state a value can show: there, and not `unavailable` or `unknown`. */
const hasReading = (s: States[string] | undefined): boolean => !!s && s.state !== 'unavailable' && s.state !== 'unknown';

/** Every entity a role resolves to on this device — its device roles and every
 *  channel's (a relay's per-channel power and energy sensors included). */
export function boundEntityIds(device: HADevice | undefined, hass: { states?: States } | undefined, config: HADeviceDashboardConfig | undefined): Set<string> {
  const out = new Set<string>();
  if (!device) return out;
  const r = resolveRoles(device, (hass?.states ?? {}) as States, config ?? ({} as HADeviceDashboardConfig));
  for (const b of Object.values(r.device)) if (b?.entityId) out.add(b.entityId);
  for (const ch of r.channels) for (const b of Object.values(ch)) if (b?.entityId) out.add(b.entityId);
  return out;
}

/** How many characters of a twin's distinguishing part a name shows before
 *  it is cut to its tail behind an ellipsis. */
export const TWIN_TAIL = 6;

/** `part`, or its last `n` characters behind an ellipsis when it is longer. */
const tailOf = (part: string, n: number): string => (part.length > n ? `…${part.slice(-n)}` : part);

/**
 * What tells same-label sensors apart, short, in the order of `objectIds`: the
 * object ids with the longest prefix and the longest suffix they all share
 * taken off (by character, mid-word or not), underscores at either end of what
 * is left dropped, and a part longer than `TWIN_TAIL` shown as its last six
 * behind "…". When that makes two read the same, the whole group shows a longer
 * tail, up to the whole part. A part that comes out empty (one id the start of
 * another) is the object id's own tail by the same rule. Twins `bordtolva_hiti_a`
 * and `bordtolva_hiti_b` give `a` and `b`; hash-tailed ids give `…d2f4a8`.
 */
export function twinSuffixes(objectIds: readonly string[]): string[] {
  const ids = [...(objectIds ?? [])];
  if (ids.length < 2) return ids.map(() => '');
  const shortest = Math.min(...ids.map(i => i.length));
  let pre = 0;
  while (pre < shortest && ids.every(i => i[pre] === ids[0][pre])) pre++;
  let suf = 0;
  while (suf < shortest - pre && ids.every(i => i[i.length - 1 - suf] === ids[0][ids[0].length - 1 - suf])) suf++;
  const parts = ids.map(i => {
    const core = i.slice(pre, i.length - suf);
    const trimmed = core.replace(/^_+|_+$/g, '');
    return trimmed || core || i;
  });
  const longest = Math.max(...parts.map(p => p.length));
  for (let n = TWIN_TAIL; ; n++) {
    const shown = parts.map(p => tailOf(p, n));
    if (new Set(shown).size === shown.length || n >= longest) {
      // Still two alike only when the parts themselves are: those show the whole object id.
      const count = new Map<string, number>();
      for (const s of shown) count.set(s, (count.get(s) ?? 0) + 1);
      return shown.map((s, k) => ((count.get(s) ?? 0) > 1 ? ids[k] : s));
    }
  }
}

/**
 * The name of each of the device's own `sensor` / `binary_sensor` entities, as
 * Parts, Reads, the outline, the breadcrumb, the Settings heading and the
 * announcements all give it: `entityLabel` (the device's name taken off the
 * front, the object id when it has no name), and when two or more share that
 * label, each with what tells them apart after it (`twinSuffixes`: "Hiti (a)",
 * "vEthernet (Default Switch) (…d2f4a8)"). The twins are counted over every own
 * sensor, with a reading or not, so a name does not change when its twin goes
 * unavailable. A borrowed entity is not the device's own. Empty for no device.
 */
export function sensorLabels(device: HADevice | undefined, states: States | undefined): Map<string, string> {
  return entityLabels(device, states, READING_DOMAINS);
}

/** The domains a reading part reads: what `sensorLabels` names. */
export const READING_DOMAINS: readonly string[] = ['sensor', 'binary_sensor'];

/**
 * `sensorLabels` for the device's own entities of `domains`: the same name
 * (`entityLabel` under the device's name) and the same twin rule, counted over
 * those domains. With no friendly name the object id, or with `fallback`
 * `'id'` the whole entity id (what an entity on no device shows).
 */
export function entityLabels(device: Pick<HADevice, 'name' | 'entities'> | undefined, states: States | undefined,
  domains: readonly string[], fallback: 'object' | 'id' = 'object'): Map<string, string> {
  const out = new Map<string, string>();
  if (!device) return out;
  for (const e of device.entities ?? []) {
    const id = e.entity_id;
    if (!domains.includes(e.domain) || !isOwn(e) || out.has(id)) continue;
    out.set(id, entityLabel(states?.[id]?.attributes?.friendly_name ?? e.attributes?.friendly_name, device.name, fallback === 'id' ? id : (id.split('.')[1] ?? id)));
  }
  const groups = new Map<string, string[]>();
  for (const [id, label] of out) groups.set(label, [...(groups.get(label) ?? []), id]);
  for (const [label, ids] of groups) {
    if (ids.length < 2) continue;
    // What differs is worked out over the distinct object ids, so a pair sharing
    // one does not lengthen the others'. A sensor and a binary_sensor sharing an
    // object id (and only those) add their domain: alone when theirs is the
    // group's only object id, else after what differs ("Tengt (tengt, sensor)").
    const objects = ids.map(id => id.split('.')[1] ?? id);
    const unique = [...new Set(objects)];
    const uniqueTails = twinSuffixes(unique);
    const tailOfObject = new Map(unique.map((o, k) => [o, uniqueTails[k]] as const));
    const seen = new Map<string, number>();
    for (const o of objects) seen.set(o, (seen.get(o) ?? 0) + 1);
    ids.forEach((id, k) => {
      const tail = tailOfObject.get(objects[k]) ?? '';
      const shared = (seen.get(objects[k]) ?? 0) > 1;
      out.set(id, `${label} (${shared ? (tail ? `${tail}, ${id.split('.')[0]}` : id.split('.')[0]) : tail})`);
    });
  }
  return out;
}

/**
 * The device's own `sensor` / `binary_sensor` entities that have a reading and
 * that no role reads (`bound`), named by `sensorLabels`, primary ones before
 * diagnostic ones, each by label. Empty for no device.
 */
export function deviceSensors(device: HADevice | undefined, hass: SensorHass | undefined, bound: ReadonlySet<string>): DeviceSensor[] {
  if (!device) return [];
  const states = (hass?.states ?? {}) as States;
  const labels = sensorLabels(device, states);
  const seen = new Set<string>();
  const out: DeviceSensor[] = [];
  for (const e of device.entities ?? []) {
    const id = e.entity_id;
    const label = labels.get(id);
    if (label === undefined || seen.has(id) || bound?.has(id)) continue;
    const s = states[id];
    if (!hasReading(s)) continue;
    seen.add(id);
    const state = String(s?.state ?? '').trim();
    out.push({ entityId: id, label, diagnostic: !!(e.entity_category ?? hass?.entities?.[id]?.entity_category),
      numeric: state !== '' && Number.isFinite(Number(state)) });
  }
  return out.sort((a, b) => Number(a.diagnostic) - Number(b.diagnostic) || a.label.localeCompare(b.label) || (a.entityId < b.entityId ? -1 : 1));
}

/** The part a sensor adds: a value reading that entity, and nothing else. */
export function sensorPart(entityId: string): DesignNode {
  return { type: 'value', entity: entityId };
}

/** Parts items for the sensors, in their order. Fresh nodes each call. With
 *  `withName` ("Add with name") each item's node is the sensor's row
 *  (`sensorRow`, its caption as `captionType(design)` says) and the item
 *  carries the sensor as `named`; the ids and labels are the same either way. */
export function sensorItems(sensors: readonly DeviceSensor[], withName = false, design?: TileDesign): PaletteItem[] {
  return (sensors ?? []).map(s => (withName
    ? { id: `sensor:${s.entityId}`, label: s.label, group: 'sensor' as const, node: sensorRow(s, design), named: { entityId: s.entityId, label: s.label } }
    : { id: `sensor:${s.entityId}`, label: s.label, group: 'sensor' as const, node: sensorPart(s.entityId) }));
}

/** What a caption is in `design`: a Text on a free tile (it belongs to no
 *  device, and a pill reads wrong as a title), a Label anywhere else. The one
 *  place that decides it, for "Add with name", "Add several…" and the canvas
 *  pairs (`placeSensorParts`). */
export function captionType(design: TileDesign | undefined): 'text' | 'badge' {
  return design?.free === true || design?.panel === true ? 'text' : 'badge';
}

/** A reading's or a switch's part: a value, or a toggle of that entity. */
export function entityPart(entityId: string, kind?: 'value' | 'toggle'): DesignNode {
  return kind === 'toggle' ? { type: 'toggle', entity: entityId } : sensorPart(entityId);
}

/** What adding one sensor with its name says: "CPU load added to Row". */
export function namedSensorText(name: string, container: string): string {
  return `${name} added to ${container}`;
}

/** The gap between the rows of a sensors block ("Add several…"). */
const ROWS_GAP = 4;

/**
 * Several sensors as ordinary parts: one Column (`gap` 4) holding, per sensor
 * in the order given, a Row (the palette Row's style) of a Label (on a free
 * tile a Text: `captionType`) with the sensor's name as its own text (`grow` 1)
 * and the value reading it (`sensorRow`). Every row
 * can afterwards be renamed, moved or removed like any part. A block of n rows
 * is 1 + 3n nodes. Fresh nodes each call.
 */
export function sensorRows(sensors: ReadonlyArray<{ entityId: string; label: string }>, design?: TileDesign): DesignNode {
  return { type: 'column', style: { gap: ROWS_GAP }, children: (sensors ?? []).map(s => sensorRow(s, design)) };
}

/**
 * One sensor with its name, as a single part: a Row (the palette Row's style)
 * of a caption with the sensor's name as its own text (`grow` 1) and the value
 * reading it — or, for a switch (`kind` `'toggle'`), a toggle of it. The
 * caption is a Label, or on a free tile a Text (`captionType`). The row
 * `sensorRows` makes for each sensor, and what a tap or a drag of a sensor adds
 * while "Add with name" is ticked. Fresh nodes each call.
 */
export function sensorRow(sensor: { entityId: string; label: string; kind?: 'value' | 'toggle'; part?: DesignNode }, design?: TileDesign): DesignNode {
  return {
    type: 'row', style: { ...ROW_STYLE },
    children: [{ type: captionType(design), text: sensor.label, style: { grow: 1 } }, readingPart(sensor)],
  };
}

/** The reading a row or a canvas pair holds: `part` when given (a house info
 *  item's value), else the entity's (`entityPart`). A fresh node each call. */
export function readingPart(sensor: { entityId: string; kind?: 'value' | 'toggle'; part?: DesignNode }): DesignNode {
  return sensor.part ? JSON.parse(JSON.stringify(sensor.part)) as DesignNode : entityPart(sensor.entityId, sensor.kind);
}

/** Every node of a design, the root included, as the validator counts them:
 *  each page's root and its parts too (`pages`, a panel's; in a page's view
 *  the main root waits there). */
function nodeCount(design: TileDesign | undefined): number {
  let n = 0;
  const stack: unknown[] = design?.root ? [design?.root] : [];
  const pages = design?.pages;
  if (pages && typeof pages === 'object') {
    for (const k of Object.keys(pages)) {
      const pg = (pages as Record<string, { root?: unknown } | undefined>)[k];
      if (pg && typeof pg === 'object' && pg.root) stack.push(pg.root);
    }
  }
  while (stack.length) {
    const node = stack.pop() as DesignNode | undefined;
    n++;
    if (Array.isArray(node?.children)) stack.push(...node!.children);
  }
  return n;
}

/** How many of `wanted` rows still fit in `design` under `MAX_DESIGN_NODES`
 *  (a block is 1 + 3 per row); 0 to `wanted`. */
export function sensorRowsRoom(design: TileDesign | undefined, wanted: number): number {
  const free = MAX_DESIGN_NODES - nodeCount(design);
  const fit = Math.max(0, Math.floor((free - 1) / 3));
  return Math.max(0, Math.min(Math.floor(wanted) || 0, fit));
}

/** Why Add is refused when the ticked sensors pass the node cap: how many still fit. */
export function sensorRowsRefusal(fits: number): string {
  if (fits <= 0) return 'No more sensors fit in this design.';
  if (fits === 1) return 'Only 1 more sensor fits in this design.';
  return `Only ${fits} more sensors fit in this design.`;
}

/** What Add says: "5 sensors added to Row", "1 sensor added to the tile". */
export function sensorsAddedText(count: number, container: string): string {
  return `${count} ${count === 1 ? 'sensor' : 'sensors'} added to ${container}`;
}

/** For each entity, the device it is an own entity of; absent when none is. */
export function entityOwners(ids: readonly string[], devices: readonly HADevice[]): Map<string, HADevice> {
  const want = new Set(ids ?? []);
  const out = new Map<string, HADevice>();
  for (const d of devices ?? []) {
    for (const e of d.entities ?? []) {
      if (want.has(e.entity_id) && isOwn(e) && !out.has(e.entity_id)) out.set(e.entity_id, d);
    }
  }
  return out;
}

/** What the outline, the breadcrumb and the announcements call each entity: a
 *  sensor of the device that owns it by `sensorLabels` (the name Parts and Reads
 *  give it, twins told apart), any other by its name under its owner
 *  (`entityLabel`), or its id when no device has it and no state names it. In
 *  the order given. */
export function entityNames(ids: readonly string[], hass: { states?: States } | undefined, devices: readonly HADevice[]): Map<string, string> {
  const owners = entityOwners(ids, devices);
  const states = (hass?.states ?? {}) as States;
  const byOwner = new Map<HADevice, Map<string, string>>();
  const out = new Map<string, string>();
  for (const id of ids ?? []) {
    const owner = owners.get(id);
    let labels = owner ? byOwner.get(owner) : undefined;
    if (owner && !labels) { labels = sensorLabels(owner, states); byOwner.set(owner, labels); }
    out.set(id, labels?.get(id) ?? entityLabel(states[id]?.attributes?.friendly_name, owner?.name, id));
  }
  return out;
}

/** The characters of the suffix an id gets while the account is unread. */
const SUFFIX_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A `designs` key for a new design: the name as a lower-case slug (accents
 *  folded, þ / ð / æ spelled out), `_2`, `_3`… on a clash, never `none` — that
 *  word turns designs off at a rung — nor any other id `isUsableDesignId`
 *  refuses (`constructor`, `prototype`: no design could be stored under one). With the account unread (`accountRead`
 *  false) `taken` may lack ids the account holds, so the slug gets four random
 *  characters (`_k3qz`, from `random`) and a later save cannot land on one. */
export function newDesignId(name: string, taken: string[], accountRead = true, random: () => number = Math.random): string {
  let base = nameWords(String(name ?? ''))
    .map(w => w.word.replace(/[^a-z0-9]+/g, ''))
    .filter(Boolean)
    .join('_') || 'design';
  if (!accountRead) {
    let s = '';
    for (let i = 0; i < 4; i++) s += SUFFIX_CHARS[Math.floor(Math.abs(random()) * SUFFIX_CHARS.length) % SUFFIX_CHARS.length];
    base += `_${s}`;
  }
  const used = new Set(taken ?? []);
  if (isUsableDesignId(base) && !used.has(base)) return base;
  for (let n = 2; ; n++) {
    const id = `${base}_${n}`;
    if (isUsableDesignId(id) && !used.has(id)) return id;
  }
}
