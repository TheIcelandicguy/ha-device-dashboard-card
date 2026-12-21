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
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type {
  ChannelRole, DesignNode, DesignRole, DeviceProfile, DeviceRole, HADevice,
  HADeviceDashboardConfig, TileDesign,
} from '../types';
import type { States } from '../channels';
import { nameWords } from '../helpers';
import { resolveRoles } from '../designer/roles';
import { CHANNEL_ROLES, DEVICE_ROLES } from '../designer/validate';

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
  group: 'layout' | 'show' | 'control';
  node: DesignNode;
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

/** A slider for `role`, as the palette and the Simple start put it down. */
const sliderNode = (role: DesignRole): DesignNode => ({ type: 'slider', role, style: { grow: 1 } });

function has(roles: AvailableRoles, role: DesignRole): boolean {
  return (roles.device as string[]).includes(role) || (roles.channel as string[]).includes(role);
}

/** The space between parts the starters and the palette's containers keep. */
const GAP = 8;
/** One line of parts, centred across: the Simple start's row and the Row part. */
const ROW_STYLE = { align: 'center', gap: GAP } as const;

/** The parts slice 1 offers for these roles. A fresh array of fresh nodes each call. */
export function paletteFor(roles: AvailableRoles, slice: 1): PaletteItem[] {
  void slice; // only slice 1 exists; the parameter keeps later slices' parts out of reach
  const items: PaletteItem[] = [
    { id: 'row', label: 'Row', group: 'layout', node: { type: 'row', style: { ...ROW_STYLE }, children: [{ type: 'spacer' }] } },
    { id: 'column', label: 'Column', group: 'layout', node: { type: 'column', style: { gap: GAP }, children: [{ type: 'spacer' }] } },
    { id: 'name', label: 'Name', group: 'show', node: { type: 'text', source: 'name' } },
    { id: 'room', label: 'Room', group: 'show', node: { type: 'text', source: 'area' } },
  ];
  for (const { role, label } of READINGS) {
    if (has(roles, role)) items.push({ id: `value-${role}`, label: `${label} value`, group: 'show', node: { type: 'value', role } });
  }
  if (has(roles, 'state')) items.push({ id: 'switch', label: 'Switch', group: 'control', node: { type: 'toggle', role: 'state' } });
  if (has(roles, 'input')) items.push({ id: 'input', label: 'Input button', group: 'control', node: { type: 'toggle', role: 'input' } });
  for (const { role, label } of SLIDERS) {
    if (has(roles, role)) items.push({ id: `slider-${role}`, label, group: 'control', node: sliderNode(role) });
  }
  return items;
}

/** One line saying why the palette holds only layout and text, or undefined
 *  when it offers more. */
export function paletteNote(roles: AvailableRoles): string | undefined {
  // Every device has the `online` role, so no device roles means no devices.
  if (roles.device.length === 0 && roles.channel.length === 0) {
    return 'No device of the chosen types is on this dashboard, so only layout parts and the name and room are offered.';
  }
  const offersMore = READINGS.some(r => has(roles, r.role)) || SLIDERS.some(r => has(roles, r.role))
    || has(roles, 'state') || has(roles, 'input');
  return offersMore ? undefined
    : 'None of the chosen devices has a reading or a switch, so only layout parts and the name and room are offered.';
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

/** A `designs` key for a new design: the name as a lower-case slug (accents
 *  folded, þ / ð / æ spelled out), `_2`, `_3`… on a clash, never `none` — that
 *  word turns designs off at a rung. */
export function newDesignId(name: string, taken: string[]): string {
  const base = nameWords(String(name ?? ''))
    .map(w => w.word.replace(/[^a-z0-9]+/g, ''))
    .filter(Boolean)
    .join('_') || 'design';
  const used = new Set(taken ?? []);
  if (base !== 'none' && !used.has(base)) return base;
  for (let n = 2; ; n++) {
    const id = `${base}_${n}`;
    if (!used.has(id)) return id;
  }
}
