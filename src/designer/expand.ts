/**
 * Expanding a tile design: a compiled design plus one device's roles becomes the
 * tree the renderer draws as-is.
 *
 * - A role-bound node reads its role through `readRole`. A channel role reads
 *   the iteration's channel inside an `each` (where the validator refuses a
 *   `channel` of the node's own), else `channel` when the node sets it, else
 *   channel 1. A role or channel the device lacks drops the node.
 * - A toggle, slider or bar carries a `label` for its accessible name: the
 *   entity's name from `opts.entityName` (the card passes `entityLabel`), else
 *   the role and channel.
 * - A fixed `entity` leaf reads through `readEntity` and is kept even when the
 *   entity is missing (it draws `—`). It does not count toward `bound`.
 * - A toggle or slider that binds nothing, a badge with nothing to say and a text
 *   whose source is empty are dropped. A container left with no children is
 *   dropped, so an emptied row disappears with its last child.
 * - `each` yields ONE `column` group per channel, in channel order, and the groups
 *   are spliced into the parent as direct children: in a row or grid they sit side
 *   by side as its items, in a column they stack. So a row holding an `each` has
 *   two children on a 2PM and four on an i4. Each group carries the `each` node's
 *   own style. An iteration whose children all drop yields no group; an `each` at
 *   the root yields a `column` holding the groups, or `null` when there are none.
 * - Only the named `DrawNode` fields are copied; the raw node is never spread. A
 *   toggle's `shape` and a slider's `thickness` are copied only onto those types;
 *   a `pill` also gets `text`, the On / Off word from `labels` (Off for an `input`
 *   toggle, which is momentary).
 * - Every drawn node carries `path`, the source node's place in the design
 *   (`root.children.1.children.0`). The index is the source's, so a dropped
 *   sibling does not shift it, and every repeat of an `each` shares it.
 * - A `canvas` root is always drawn, even with nothing on it, and carries `rows`:
 *   the lowest row any of its children reaches in the DESIGN (at least
 *   `CANVAS_EMPTY_ROWS`), so a part the device cannot draw leaves its cells empty
 *   and the canvas is the same height on every device. Each child drawn on it
 *   carries a copy of its `at`, and they are listed in reading order (row, then
 *   column), whatever order the design lists them in. An `each` on a canvas is ONE `column` with the
 *   block's `at` and `perChannel: true`, holding the per-channel groups (it is
 *   dropped when no group draws); its groups and their parts carry no `at`.
 *
 * What a `states[].style` applies to:
 * - `tileStyle` is every state whose `when` matches at device level — a channel
 *   role reads `when.channel`, or channel 1 when absent — merged in order, the
 *   later winning.
 * - A role-bound leaf whose `role` equals `when.role` (and whose channel equals
 *   `when.channel` when that is given) ALSO gets the state's style merged over its
 *   own when ITS OWN reading matches, so inside an `each` a per-channel `value` or
 *   `toggle` is styled per channel. Containers and every other leaf keep their own
 *   style.
 *
 * A `when` matches when all of the tests it carries hold: `is` against the
 * entity's raw state (`'on'` / `'off'` from the reading for `online`, which has no
 * entity); `above` / `below` strictly against the numeric reading, never when it
 * is unavailable or has no number. A `when` whose role does not resolve never
 * matches.
 *
 * A free design (`free: true`) has no device: `expandFree` expands it with no
 * roles, so only its fixed entities, house info parts (read through
 * `opts.info`; `—` without it), own text and Labels draw. A house info part
 * with `alert: true` carries `tone`, and its `max` (the list's length) is not
 * copied. Every device rung
 * skips a free design (`skippedBeforeRoles`), valid or not.
 *
 * Pure: no DOM, no Lit. Never mutates the compiled design (`compiledFor` hands
 * the same object to every tile), the roles or the states. A style with nothing
 * merged into it is the design's own object, or a frozen empty one.
 */
import type {
  ChannelRole, DesignAt, DesignNode, DesignNodeType, DesignRole, DesignState, DesignStyle,
  DeviceProfile, DeviceRole, HADevice, ResolvedRoles, RoleBinding, RoleReading,
} from '../types';
import type { States } from '../channels';
import type { CompiledDesign } from './compile';
import { CANVAS_EMPTY_ROWS, CANVAS_MAX_ROWS, DEVICE_ROLES } from './validate';
import { ENGLISH_ROLE_LABELS, readEntity, readRole, type RoleLabels } from './roles';

/** What the card passes in so a design reads in the dashboard's language and
 *  names its controls the way the rest of the tile does. Both optional. */
export interface ExpandOptions {
  labels?: RoleLabels;
  /** The name an entity goes by under its device, for an accessible label. */
  entityName?: (entityId: string) => string | undefined;
  /** A free design's house info part (`info`) as a reading: the card passes
   *  `houseInfo` over its fleet. Without it such a part reads as unavailable
   *  (`—`), as a missing entity does. */
  info?: (node: DesignNode) => RoleReading;
}

export interface DrawNode {
  type: Exclude<DesignNodeType, 'each'>;
  /** Where the source node sits in the design: `root`, `root.children.1`, … Every
   *  repeat of an `each` names the same source node, and the groups an `each`
   *  yields carry the `each` node's own path. The renderer puts it on the element
   *  as `data-p`, which is how the designer maps the preview back to the design. */
  path: string;
  children?: DrawNode[];
  /** A node drawn on a canvas: its cells, copied from the design. */
  at?: DesignAt;
  /** canvas: how many rows it is tall — the lowest row its design reaches,
   *  at least `CANVAS_EMPTY_ROWS`, whatever this device draws. */
  rows?: number;
  /** The Per channel block on a canvas: one box whose children are its repeats. */
  perChannel?: true;
  /** The entity a leaf reads and acts on. */
  entityId?: string;
  role?: DesignRole;
  reading?: RoleReading;
  text?: string;
  unit?: string;
  /** value: draw the role's icon before the number. */
  icon?: boolean;
  /** toggle: its shape. A pill's word is in `text`. */
  shape?: 'switch' | 'button' | 'pill';
  /** slider: its track thickness. */
  thickness?: 's' | 'm' | 'l';
  columns?: number;
  orientation?: 'horizontal' | 'vertical';
  min?: number; max?: number;
  /** Accessible name of a toggle, slider or bar. */
  label?: string;
  /** A house info part with `alert: true`: `warn` while its number is above
   *  zero, `clear` at zero; absent when the reading has no number. */
  tone?: 'warn' | 'clear';
  /** Node style with every matching `states` style applied over it. */
  style: DesignStyle;
}

export interface Expanded {
  root: DrawNode | null;
  /** How many role-bound leaves resolved. 0 with `usesRoles` means fall back. */
  bound: number;
  /** Tile-level style from matching `states`. */
  tileStyle: DesignStyle;
}

const EMPTY: DesignStyle = Object.freeze({});
const DEVICE_ROLE_SET = new Set<string>(DEVICE_ROLES);

/** Everything one expansion reads, plus the bound-leaf counter. */
interface Ctx {
  /** Absent for a free tile, which binds no role and shows no device's name. */
  device?: HADevice;
  roles: ResolvedRoles;
  states: States;
  designStates: DesignState[];
  labels: RoleLabels;
  entityName?: (entityId: string) => string | undefined;
  info?: (node: DesignNode) => RoleReading;
  bound: number;
}

/** Leaves that need an accessible name; the others show their text or are decorative. */
const LABELLED = new Set<string>(['toggle', 'slider', 'bar']);

/** The binding a role resolves to on `channel` (1-based; ignored for a device role). */
function bindingFor(roles: ResolvedRoles, role: DesignRole, channel: number): RoleBinding | undefined {
  if (DEVICE_ROLE_SET.has(role)) return roles.device[role as DeviceRole];
  return roles.channels[channel - 1]?.[role as ChannelRole];
}

/** The raw state an `is` compares against. */
function rawState(role: DesignRole, binding: RoleBinding, reading: RoleReading, states: States): string | undefined {
  if (role === 'online') return reading.on ? 'on' : 'off';
  return binding.entityId ? states[binding.entityId]?.state : undefined;
}

function matches(when: DesignState['when'], reading: RoleReading, raw: string | undefined): boolean {
  if (when.is !== undefined) {
    if (raw === undefined) return false;
    if (typeof when.is === 'string' ? when.is !== raw : !when.is.includes(raw)) return false;
  }
  if (when.above !== undefined || when.below !== undefined) {
    const v = reading.value;
    if (!reading.available || v === undefined) return false;
    if (when.above !== undefined && !(v > when.above)) return false;
    if (when.below !== undefined && !(v < when.below)) return false;
  }
  return true;
}

/** The canvas's rows from its design: the lowest row any child's `at` reaches, clamped. */
function designRows(node: DesignNode): number {
  let rows = CANVAS_EMPTY_ROWS;
  for (const c of node.children ?? []) {
    if (c.at) rows = Math.max(rows, c.at.y + c.at.h - 1);
  }
  return Math.min(CANVAS_MAX_ROWS, rows);
}

function expandInto(node: DesignNode, ctx: Ctx, out: DrawNode[], eachChannel: number | undefined, path: string): void {
  const sub = path + '.children.';
  if (node.type === 'canvas') {
    const kids: DrawNode[] = [];
    (node.children ?? []).forEach((c, i) => {
      const placed: DrawNode[] = [];
      expandInto(c, ctx, placed, eachChannel, sub + i);
      if (!placed.length || !c.at) return;
      const at = { x: c.at.x, y: c.at.y, w: c.at.w, h: c.at.h };
      // An each yields a group per channel; on a canvas they share one box.
      const d: DrawNode = c.type === 'each'
        ? { type: 'column', children: placed, style: EMPTY, path: sub + i, perChannel: true }
        : placed[0];
      d.at = at;
      kids.push(d);
    });
    // Drawn in reading order (row, then column), so focus and a screen reader go
    // the way the eye does; every path stays the design's own index.
    kids.sort((a, b) => a.at!.y - b.at!.y || a.at!.x - b.at!.x);
    out.push({ type: 'canvas', children: kids, style: node.style ?? EMPTY, path, rows: designRows(node) });
    return;
  }
  if (node.type === 'each') {
    const style = node.style ?? EMPTY;
    for (let ch = 1; ch <= ctx.roles.channels.length; ch++) {
      const kids: DrawNode[] = [];
      (node.children ?? []).forEach((c, i) => expandInto(c, ctx, kids, ch, sub + i));
      if (kids.length) out.push({ type: 'column', children: kids, style, path });
    }
    return;
  }

  if (node.type === 'row' || node.type === 'column' || node.type === 'grid') {
    const kids: DrawNode[] = [];
    (node.children ?? []).forEach((c, i) => expandInto(c, ctx, kids, eachChannel, sub + i));
    if (!kids.length) return;
    const d: DrawNode = { type: node.type, children: kids, style: node.style ?? EMPTY, path };
    if (node.columns !== undefined) d.columns = node.columns;
    out.push(d);
    return;
  }

  // A leaf.
  let entityId: string | undefined;
  let reading: RoleReading | undefined;
  let style = node.style ?? EMPTY;
  if (node.role !== undefined) {
    const channel = eachChannel ?? node.channel ?? 1;
    const binding = bindingFor(ctx.roles, node.role, channel);
    if (!binding || !ctx.device) return;
    entityId = binding.entityId;
    reading = readRole(node.role, binding, ctx.device, ctx.states, ctx.labels);
    let raw: string | undefined;
    let rawRead = false;
    let merged = false;
    for (const s of ctx.designStates) {
      const w = s.when;
      if (w.role !== node.role || (w.channel !== undefined && w.channel !== channel)) continue;
      if (!rawRead) { raw = rawState(node.role, binding, reading, ctx.states); rawRead = true; }
      if (!matches(w, reading, raw)) continue;
      // The first merge copies, so the design's own style object is never written.
      style = merged ? Object.assign(style, s.style) : { ...style, ...s.style };
      merged = true;
    }
  } else if (node.info !== undefined) {
    // A house info item: worked out by the card, or unavailable without it.
    reading = ctx.info ? ctx.info(node) : { text: '—', available: false };
  } else if (node.entity !== undefined) {
    entityId = node.entity;
    reading = readEntity(node.entity, ctx.states, ctx.labels);
  } else if (node.type === 'toggle' || node.type === 'slider') {
    return; // a control that binds nothing
  }

  let text: string | undefined;
  if (node.type === 'text') {
    text = node.source !== undefined ? ctx.device?.[node.source] : node.text;
    if (!text) return;
  } else if (node.type === 'badge') {
    text = node.text ?? reading?.text;
    if (text === undefined) return;
  }

  const d: DrawNode = { type: node.type, style, path };
  if (entityId !== undefined) d.entityId = entityId;
  if (node.role !== undefined) d.role = node.role;
  if (reading !== undefined) d.reading = reading;
  if (text !== undefined) d.text = text;
  if (node.unit !== undefined) d.unit = node.unit;
  if (node.icon === true && node.type === 'value' && node.role !== undefined) d.icon = true;
  if (node.shape !== undefined && node.type === 'toggle') {
    d.shape = node.shape;
    // A pill says On / Off in the dashboard's language; an input one is momentary
    // and never on (render.ts reads `on` the same way).
    if (node.shape === 'pill') d.text = reading?.on === true && node.role !== 'input' ? ctx.labels.on : ctx.labels.off;
  }
  if (node.thickness !== undefined && node.type === 'slider') d.thickness = node.thickness;
  if (node.orientation !== undefined) d.orientation = node.orientation;
  if (node.min !== undefined) d.min = node.min;
  // On a house info part `max` is the list's length, which the reading has used.
  if (node.max !== undefined && node.info === undefined) d.max = node.max;
  if (node.alert === true && reading?.available && reading.value !== undefined) d.tone = reading.value > 0 ? 'warn' : 'clear';
  if (LABELLED.has(node.type)) {
    const named = entityId !== undefined ? ctx.entityName?.(entityId) : undefined;
    d.label = named
      || (node.role !== undefined
        ? (DEVICE_ROLE_SET.has(node.role) ? node.role : `${node.role} ${eachChannel ?? node.channel ?? 1}`)
        : entityId ?? node.type);
  }
  if (node.role !== undefined) ctx.bound++;
  out.push(d);
}

/** Every state whose `when` matches at device level, merged in order. */
function tileStyleOf(ctx: Ctx): DesignStyle {
  let style: DesignStyle = EMPTY;
  for (const s of ctx.designStates) {
    const w = s.when;
    const binding = bindingFor(ctx.roles, w.role, w.channel ?? 1);
    if (!binding || !ctx.device) continue;
    const reading = readRole(w.role, binding, ctx.device, ctx.states, ctx.labels);
    if (!matches(w, reading, rawState(w.role, binding, reading, ctx.states))) continue;
    style = style === EMPTY ? { ...s.style } : Object.assign(style, s.style);
  }
  return style;
}

export function expandDesign(
  compiled: CompiledDesign, device: HADevice, roles: ResolvedRoles, states: States,
  opts: ExpandOptions = {},
): Expanded {
  const design = compiled.ok ? compiled.design : undefined;
  if (!design) return { root: null, bound: 0, tileStyle: EMPTY };

  const ctx: Ctx = {
    device, roles, states, designStates: design.states ?? [],
    labels: opts.labels ?? ENGLISH_ROLE_LABELS, entityName: opts.entityName, bound: 0,
  };
  const out: DrawNode[] = [];
  expandInto(design.root, ctx, out, undefined, 'root');
  const root = design.root.type === 'each'
    ? (out.length ? { type: 'column' as const, children: out, style: EMPTY, path: 'root' } : null)
    : out[0] ?? null;
  return { root, bound: ctx.bound, tileStyle: tileStyleOf(ctx) };
}

/** No roles: what a free tile resolves to. */
const NO_ROLES: ResolvedRoles = Object.freeze({ device: Object.freeze({}), channels: Object.freeze([]) as unknown as ResolvedRoles['channels'] }) as ResolvedRoles;

/** A free design (`free: true`) expanded with no device: its fixed entities
 *  read through `readEntity`, its own text and Labels as written. A design that
 *  is not free, or not valid, expands to a null root — a device design is never
 *  drawn as a free tile, and an invalid free one is the caller's error tile. */
export function expandFree(compiled: CompiledDesign, states: States, opts: ExpandOptions = {}): Expanded {
  const design = compiled.ok && compiled.free === true ? compiled.design : undefined;
  if (!design) return { root: null, bound: 0, tileStyle: EMPTY };
  const ctx: Ctx = {
    roles: NO_ROLES, states, designStates: [],
    labels: opts.labels ?? ENGLISH_ROLE_LABELS, entityName: opts.entityName, info: opts.info, bound: 0,
  };
  const out: DrawNode[] = [];
  expandInto(design.root, ctx, out, undefined, 'root');
  return { root: out[0] ?? null, bound: 0, tileStyle: EMPTY };
}

/** True when a valid design's `applies_to` leaves this device type out. Absent or
 *  empty is no gate — the rule a view's filter lists follow, and what the editor
 *  promises ("Applies to any device type"). It needs no roles or expansion, so the
 *  card asks it first and skips both for a device the design will never draw
 *  (most of a mixed fleet). `shouldFallBack` includes it.
 *
 *  An invalid design answers from the `applies_to` it could still read
 *  (`compiled.appliesTo`): one meant for dimmers that has a typo is skipped on a
 *  relay rather than drawing its error tile there. Unreadable means "might
 *  apply", so the error shows. */
export function excludedByAppliesTo(compiled: CompiledDesign, profile: DeviceProfile): boolean {
  const appliesTo = compiled.ok ? compiled.design?.applies_to : compiled.appliesTo;
  return !!appliesTo && appliesTo.length > 0 && !appliesTo.includes(profile);
}

/** What a device holds, per `entities` list: its own entity ids (borrowed ones
 *  left out) and the device ids they come from — its own and those of the
 *  sub-devices the merge passes folded into it, which `HADevice` does not keep
 *  as such but each own entity still carries (`device_id`, from the registry). */
const holdings = new WeakMap<readonly HAEntityLike[], { n: number; own: Set<string>; devices: Set<string> }>();
interface HAEntityLike { entity_id: string; borrowed_from?: string; device_id?: string }
/** The entity registry as the card has it (`hass.entities`): only `device_id`
 *  is read. */
export type OwnerRegistry = Readonly<Record<string, { device_id?: string | null } | undefined>>;
interface OwnOnlyDevice { device_id?: string; entities?: readonly HAEntityLike[] }

/** True when a design marked `own_only` is not for this device. Asked with
 *  `excludedByAppliesTo`, before roles, and skipped the same way: the next
 *  candidate is tried. Skipped when
 *  (a) an entity the design names is, by the registry, attached to a device that
 *      is neither this one nor one merged into it, or
 *  (b) the device holds none of the design's entities — in its entity list, or
 *      by the registry on it or a device merged into it, hidden or not; a
 *      borrowed `extra_sensors` reading does not count.
 *  An entity missing from the registry (deleted) counts neither way, so the
 *  owner keeps the design when it hides or deletes one of its sensors (that
 *  part draws its state, or `—`), and a design whose entities are all gone is
 *  skipped everywhere. Only the design's own ids are looked up. A design without
 *  `own_only` (or an invalid one whose `own_only` could not be read) is never
 *  excluded here. Without a registry only (b) over the entity list applies. */
export function excludedByOwnOnly(compiled: CompiledDesign, device: OwnOnlyDevice, registry?: OwnerRegistry): boolean {
  const ids = compiled.ownEntities;
  if (!ids || !ids.length) return false;
  const list = device.entities ?? [];
  let hit = holdings.get(list);
  // The length too: discovery builds a list by pushing, so a list asked about
  // while it grows is read again rather than answered from a short copy.
  if (!hit || hit.n !== list.length) {
    const own = new Set<string>(), devices = new Set<string>();
    for (const e of list) {
      if (e.borrowed_from) continue;
      own.add(e.entity_id);
      if (e.device_id) devices.add(e.device_id);
    }
    hit = { n: list.length, own, devices };
    holdings.set(list, hit);
  }
  const mine = (dev: string) => dev === device.device_id || hit.devices.has(dev);
  let holds = false;
  for (const id of ids) {
    const dev = registry?.[id]?.device_id;
    if (dev && !mine(dev)) return true;
    if (hit.own.has(id) || (dev && mine(dev))) holds = true;
  }
  return !holds;
}

/** The skips the card asks before resolving roles: a free design (valid or
 *  not: `compiled.free`) is never a device's tile, `applies_to` leaves the type
 *  out, or `own_only` says the design is not this device's. True means try the
 *  next candidate; an invalid design answers from what it could still read, so
 *  it skips the same way. A device design pays one read of `free` for the first. */
export function skippedBeforeRoles(compiled: CompiledDesign, profile: DeviceProfile, device: OwnOnlyDevice, registry?: OwnerRegistry): boolean {
  return compiled.free === true || excludedByAppliesTo(compiled, profile) || excludedByOwnOnly(compiled, device, registry);
}

/** True when the design should not be used for this device and the normal tile
 *  drawn. An invalid design is NOT a fallback: the caller draws an error tile. */
export function shouldFallBack(compiled: CompiledDesign, expanded: Expanded, profile: DeviceProfile): boolean {
  if (!compiled.ok) return false; // before excludedByAppliesTo, which can be true for an invalid design
  return excludedByAppliesTo(compiled, profile)
    || (compiled.usesRoles && expanded.bound === 0)
    || expanded.root === null;
}
