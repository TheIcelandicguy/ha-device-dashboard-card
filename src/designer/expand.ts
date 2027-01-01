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
 * A panel's pages: `opts.page` names one of `design.pages`, whose root is drawn
 * in place of the main one, as the same screen (`fit`, the panel's rows), its
 * paths `pages.<name>.root…`. Any other value, `back` included, is the main
 * page. A button that fills its box (placed on the canvas, or a list block's
 * only part) and names a page in `more` (or its fill item does) carries
 * `more`, the page and the More box's name; a `more` naming no page is
 * dropped. A button with `go` turns the page: no entity, no word.
 *
 * Pure: no DOM, no Lit. Never mutates the compiled design (`compiledFor` hands
 * the same object to every tile), the roles or the states. A style with nothing
 * merged into it is the design's own object, or a frozen empty one.
 */
import type {
  ChannelRole, DesignAt, DesignNode, DesignNodeType, DesignRole, DesignState, DesignStyle,
  DeviceProfile, DeviceRole, HADevice, PanelPage, ResolvedRoles, RoleBinding, RoleReading, SliderOf,
} from '../types';
import type { States } from '../channels';
import type { CompiledDesign } from './compile';
import { BUTTON_DOMAINS, CANVAS_EMPTY_ROWS, CANVAS_MAX_ROWS, DEVICE_ROLES, ITEM_BLANK, PAGE_BACK, TOGGLE_ENTITY_DOMAINS } from './validate';
import { ENGLISH_ROLE_LABELS, readEntity, readRole, type RoleLabels } from './roles';
import {
  brightnessPct, buttonGone, buttonOn, cycleStops, cycleWord, effectOn, fanPct, fanSpeeds, fanStep, hasColorTemp, hasHue, hueOf, isDimmable, kelvinRange,
  overlayPending, panelColumns, colourHue, colourSat, sumPower, whiteMode, whitePct, SETPOINT_STEP, type PendingMap,
} from './press';

/** One item of a panel's fill: an entity id (or, for a `text` blank, the
 *  words), or an entity with the name and icon this display gives it, which
 *  win over the part's and the entity's own, and the page its More box opens
 *  (`more`, drawn only where the part's button fills its box). */
export type FillItem = string | { entity: string; name?: string; icon?: string; more?: string };
/** What a blank is filled with: one item, or for a list blank a list of them. */
export type FillValue = FillItem | readonly FillItem[];
/** A display's fill: per blank name, what it reads. */
export type PanelFill = Readonly<Record<string, FillValue>>;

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
  /** A panel's blanks filled in, by name. A blank with nothing here (or with
   *  something that is not an item) is unfilled: its part is not drawn. */
  fill?: PanelFill;
  /** What the host laid over the states until Home Assistant answers (a press,
   *  a drag): read as the states themselves (`overlayPending`). */
  pending?: PendingMap;
  /** A panel's page to draw (`design.pages`); anything else is the main page. */
  page?: string;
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
  /** A panel's canvas: a fixed number of rows (`rows`, from its screen) that
   *  fill the box the host gives it. */
  fit?: true;
  /** An each over a list blank: one box (on a canvas) whose children are its
   *  items, one `column` each, laid out as an even grid of `columns`. */
  list?: true;
  /** button, stepper: the name shown (the fill item's, the part's, else the
   *  entity's). */
  name?: string;
  /** button, stepper: the icon drawn (the fill item's, the part's, the
   *  entity's own, else one for its kind). */
  iconName?: string;
  /** button: On / Off / a percentage / Offline (none on a scene); stepper: the
   *  room's temperature now, or Offline. */
  word?: string;
  /** button: draw the brightness as a fill, and take a hold-and-drag. */
  dim?: true;
  /** button, stepper: the heating colours. */
  look?: 'heat';
  /** button: held by the host's press (the dimming look). */
  held?: true;
  /** slider: what it sets, for a slider with `of` (a free tile's or a panel's). */
  of?: SliderOf;
  /** stepper: the thermostat's step; a speed slider: the fan's. */
  step?: number;
  /** button: the page a `go` turns to (a page's name, or `back`). */
  go?: string;
  /** button: the More box beside it — the page it opens and its accessible name. */
  more?: { page: string; label: string };
  /** button: the light effect it sets. */
  effect?: string;
  /** button: a script — a short pressed look, no state. */
  momentary?: true;
  /** button on a fan with `cycle`: each press steps its speed. */
  cycle?: true;
  /** button on a script: the `data` it is called with. Never drawn. */
  scriptData?: Readonly<Record<string, string | number | boolean>>;
  /** stepper: the accessible names of its − and + buttons. */
  stepLabels?: [lower: string, raise: string];
  /** A dimming button's description (`aria-description`): arrow keys dim it. */
  hint?: string;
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
  /** A slider with a `name` (a free tile's or a panel's): the name and its
   *  value ("Birta 40 %"), drawn inside its box. Absent without a name. */
  caption?: string;
  /** A saturation slider: the light's hue, for its track. */
  hue?: number;
  /** A house info part with `alert: true`: `warn` while its number is above
   *  zero, `clear` at zero; absent when the reading has no number. */
  tone?: 'warn' | 'clear';
  /** A panel's value (`digits` or `sum`): its number and unit apart, so the
   *  unit can be drawn smaller. `°` and `%` sit against the number at its size;
   *  any other unit has a space before it and `small`. */
  split?: { num: string; unit: string; small: boolean };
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
  /** A panel's fill and blanks; inside an each over a list blank, `item` is
   *  the item and `itemKind` the list's kind. */
  fill?: PanelFill;
  blanks?: CompiledDesign['blanks'];
  pending?: PendingMap;
  item?: FillItem;
  itemKind?: string;
  /** A panel's pages, for a `more` to name. */
  pages?: Record<string, PanelPage>;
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

const own = (o: object | undefined, k: string): boolean => !!o && Object.prototype.hasOwnProperty.call(o, k);
/** An entity id as a fill may give it: `domain.object`. */
const FILL_ENTITY = /^[a-z0-9_]+\.[^.\s]+$/;

/** An each over one of the panel's list blanks (never `of: channels`). */
function isListEach(node: DesignNode, ctx: Ctx): boolean {
  return typeof node.of === 'string' && node.of !== 'channels' && own(ctx.blanks, node.of) && ctx.blanks![node.of]?.list === true;
}

/** At most this many items of one list blank are drawn (or summed). */
export const MAX_FILL_ITEMS = 40;

/** A list blank's items as the fill gives them: a list, or one item read as a
 *  list of one; anything that is not an item is left out, and past
 *  `MAX_FILL_ITEMS` the rest. A `text` list's items are words: each a
 *  non-empty string or a finite number (as its text); any other's entities. */
function listItems(fill: PanelFill | undefined, name: string, kind?: string): FillItem[] {
  const raw = own(fill, name) ? fill![name] : undefined;
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const id = (x: unknown): boolean => typeof x === 'string' && FILL_ENTITY.test(x);
  const out: FillItem[] = [];
  for (const x of list as unknown[]) {
    if (out.length >= MAX_FILL_ITEMS) break;
    if (kind === 'text') {
      if (typeof x === 'string' && x) out.push(x);
      else if (typeof x === 'number' && Number.isFinite(x)) out.push(String(x));
    } else if (id(x) || (typeof x === 'object' && x !== null && id((x as { entity?: unknown }).entity))) out.push(x as FillItem);
  }
  return out;
}

interface Ref { entityId?: string; words?: string; name?: string; icon?: string; more?: string }

/** What a part reads: its fixed `entity`, or its blank filled in (`item`
 *  inside a list block). A `text` blank's fill is its words; any other's an
 *  entity id, or an entity with a name and an icon. Null when the blank is
 *  unfilled, or filled with something that is not an item of its kind. */
function refOf(node: DesignNode, ctx: Ctx): Ref | null {
  if (node.blank === undefined) return node.entity !== undefined ? { entityId: node.entity } : null;
  let raw: unknown;
  let kind: string | undefined;
  if (node.blank === ITEM_BLANK) { raw = ctx.item; kind = ctx.itemKind; }
  else { raw = own(ctx.fill, node.blank) ? ctx.fill![node.blank] : undefined; kind = own(ctx.blanks, node.blank) ? ctx.blanks![node.blank]?.kind : undefined; }
  // A text blank's words: a string, or a number as its text.
  if (kind === 'text' && typeof raw === 'number') return Number.isFinite(raw) ? { words: String(raw) } : null;
  if (typeof raw === 'string') {
    if (kind === 'text') return raw ? { words: raw } : null;
    return FILL_ENTITY.test(raw) ? { entityId: raw } : null;
  }
  if (kind === 'text' || typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as { entity?: unknown; name?: unknown; icon?: unknown; more?: unknown };
  if (typeof o.entity !== 'string' || !FILL_ENTITY.test(o.entity)) return null;
  const ref: Ref = { entityId: o.entity };
  if (typeof o.name === 'string' && o.name) ref.name = o.name;
  if (typeof o.icon === 'string' && o.icon) ref.icon = o.icon;
  if (typeof o.more === 'string' && o.more) ref.more = o.more;
  return ref;
}

/** A panel's number and its unit: `°` and `%` against the number ("21.4°",
 *  "45%"), as #89's panel wrote them; any other unit after a space, drawn
 *  smaller ("1213 W", "21.4 °C"). */
function panelSplit(num: string, unit: string | undefined): { num: string; unit: string; small: boolean } {
  if (!unit) return { num, unit: '', small: false };
  return unit === '°' || unit === '%' ? { num, unit, small: false } : { num, unit: ` ${unit}`, small: true };
}

const domainOf = (id: string): string => id.slice(0, Math.max(0, id.indexOf('.')));
const attrNum = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : undefined;
};

/** The name a button or stepper shows: the fill item's, the part's, then a
 *  scene's own name, the host's name for the entity, its friendly name, its id. */
function partName(ref: Ref, node: DesignNode, ctx: Ctx, id: string): string {
  const st = ctx.states[id];
  const attrs = (st?.attributes ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  return ref.name ?? str(node.name)
    ?? (domainOf(id) === 'scene' ? str(attrs.name) : undefined)
    ?? str(ctx.entityName?.(id)) ?? str(attrs.friendly_name) ?? id;
}

/** The icon a button shows when neither the fill item nor the part names one
 *  and the entity has none of its own. */
function defaultIcon(id: string, heat: boolean, effect = false): string {
  const d = domainOf(id);
  if (d === 'scene') return 'mdi:palette';
  if (d === 'script') return 'mdi:script-text-outline';
  if (effect) return 'mdi:creation';
  if (d === 'climate') return 'mdi:radiator';
  if (heat) return 'mdi:heating-coil';
  return d === 'fan' ? 'mdi:fan' : 'mdi:lightbulb';
}

function partIcon(ref: Ref, node: DesignNode, ctx: Ctx, id: string, heat: boolean): string {
  // An effect button is about the effect, not the light: the light's own icon is not its.
  const own = node.effect === undefined ? ctx.states[id]?.attributes?.icon : undefined;
  return ref.icon ?? (typeof node.icon === 'string' ? node.icon : undefined)
    ?? (typeof own === 'string' && own ? own : undefined) ?? defaultIcon(id, heat, node.effect !== undefined);
}

/** A page this panel declares. */
const isPage = (ctx: Ctx, name: unknown): name is string =>
  typeof name === 'string' && name !== PAGE_BACK && own(ctx.pages, name) && ctx.pages![name] !== undefined;

/** A button that turns the page: its name (the More or Back word unless it
 *  names its own) and an icon for which way it goes. No entity, no word. */
function goNode(node: DesignNode, ctx: Ctx, path: string): DrawNode | null {
  const back = node.go === PAGE_BACK;
  if (!back && !isPage(ctx, node.go)) return null;
  return {
    type: 'button', style: node.style ?? EMPTY, path, go: node.go!, reading: { text: '', available: true },
    name: str(node.name) ?? (back ? ctx.labels.back ?? 'Back' : ctx.labels.more ?? 'More'),
    iconName: typeof node.icon === 'string' ? node.icon : back ? 'mdi:arrow-left' : 'mdi:dots-horizontal',
  };
}

/** A button: its entity pressed. Grey and Offline while the entity is gone; a
 *  dimmable light that is on reads its percentage, anything else On / Off, a
 *  scene no word. Unfilled, or with no entity, it is not drawn. */
function buttonNode(node: DesignNode, ctx: Ctx, path: string, fills: boolean): DrawNode | null {
  if (node.go !== undefined) return goNode(node, ctx, path);
  const ref = refOf(node, ctx);
  if (!ref?.entityId) return null;
  const id = ref.entityId;
  const d = pressNode(node, ctx, path, ref, id);
  // The More box: only where the button fills its box, and only to a page there is.
  const page = ref.more ?? node.more;
  if (d && fills && isPage(ctx, page)) d.more = { page, label: `${ctx.labels.more ?? 'More'}: ${d.name}` };
  return d;
}

function pressNode(node: DesignNode, ctx: Ctx, path: string, ref: Ref, id: string): DrawNode | null {
  // A kind a button cannot press is still drawn, with its name, in the
  // offline look; pressing it asks for nothing (`buttonCall` has no call).
  if (!BUTTON_DOMAINS.includes(domainOf(id))) {
    return {
      type: 'button', style: node.style ?? EMPTY, path, entityId: id, reading: { text: '', available: false },
      name: partName(ref, node, ctx, id), iconName: partIcon(ref, node, ctx, id, node.look === 'heat'),
      ...(node.look === 'heat' ? { look: 'heat' as const } : {}),
    };
  }
  const st = ctx.states[id];
  const gone = buttonGone(id, st);
  if (node.effect !== undefined) {
    // A light effect: on while the light runs it; a fill may name anything, and only a light has effects.
    if (domainOf(id) !== 'light') return null;
    const lit = !gone && effectOn(st, node.effect);
    return {
      type: 'button', style: node.style ?? EMPTY, path, entityId: id, effect: node.effect,
      reading: { text: '', available: !gone, on: lit },
      name: ref.name ?? str(node.name) ?? node.effect, iconName: partIcon(ref, node, ctx, id, false),
      ...(gone ? { word: ctx.labels.offline } : {}),
    };
  }
  if (node.cycle === true && domainOf(id) === 'fan') {
    // A fan's speed, stepped: on while it runs, the word its speed (On / Off
    // for a fan with no speeds).
    const on = !gone && st?.state === 'on';
    const word = gone ? ctx.labels.offline : cycleWord(st, { off: ctx.labels.off, on: ctx.labels.on, low: ctx.labels.low ?? 'Low', mid: ctx.labels.mid ?? 'Mid', high: ctx.labels.high ?? 'High' });
    return {
      type: 'button', style: node.style ?? EMPTY, path, entityId: id, cycle: true, word,
      reading: { text: word, available: !gone, on },
      name: partName(ref, node, ctx, id), iconName: partIcon(ref, node, ctx, id, false),
    };
  }
  // A scene and a script run and are done: no on, no word.
  const scene = domainOf(id) === 'scene' || domainOf(id) === 'script';
  const on = buttonOn(id, st);
  const dimmable = domainOf(id) === 'light' && isDimmable(st);
  const pct = on && dimmable ? brightnessPct(st) : 0;
  const word = gone ? ctx.labels.offline : scene ? undefined : pct ? `${pct}%` : on ? ctx.labels.on : ctx.labels.off;
  const reading: RoleReading = { text: word ?? '', available: !gone, ...(scene ? {} : { on }), ...(dimmable ? { value: pct } : {}) };
  const d: DrawNode = {
    type: 'button', style: node.style ?? EMPTY, path, entityId: id, reading,
    name: partName(ref, node, ctx, id), iconName: partIcon(ref, node, ctx, id, node.look === 'heat'),
  };
  if (word !== undefined) d.word = word;
  if (node.dim === true && dimmable) { d.dim = true; d.hint = ctx.labels.dimHint ?? 'Arrow keys change the brightness.'; }
  if (node.look === 'heat') d.look = 'heat';
  if (domainOf(id) === 'script') {
    d.momentary = true;
    if (node.data && typeof node.data === 'object') d.scriptData = Object.freeze({ ...node.data });
  }
  if (ctx.pending?.[id]?.held === true) d.held = true;
  return d;
}

/** A thermostat's setpoint with − and +: its own step (`SETPOINT_STEP` when it
 *  reports none) and range, the room's temperature now as its word, red while
 *  it heats. */
function stepperNode(node: DesignNode, ctx: Ctx, path: string): DrawNode | null {
  const ref = refOf(node, ctx);
  // A fill may name anything: only a thermostat has a setpoint to step.
  if (!ref?.entityId || domainOf(ref.entityId) !== 'climate') return null;
  const id = ref.entityId;
  const st = ctx.states[id];
  const a = (st?.attributes ?? {}) as Record<string, unknown>;
  const gone = !st || st.state === 'unavailable' || st.state === 'unknown';
  const target = attrNum(a.temperature);
  const now = attrNum(a.current_temperature);
  const step = attrNum(a.target_temp_step);
  const reading: RoleReading = {
    text: !gone && target !== undefined ? `${target.toFixed(1)}°` : '–', available: !gone && target !== undefined,
    on: !gone && a.hvac_action === 'heating', ...(target !== undefined ? { value: target } : {}),
  };
  const name = partName(ref, node, ctx, id);
  const d: DrawNode = {
    type: 'stepper', style: node.style ?? EMPTY, path, entityId: id, reading, name, label: name,
    iconName: partIcon(ref, node, ctx, id, true), look: 'heat',
    word: gone ? ctx.labels.offline : now !== undefined ? `${now.toFixed(1)}°` : '',
    step: step !== undefined && step > 0 ? step : SETPOINT_STEP,
    stepLabels: [`${ctx.labels.lower ?? 'Lower'} ${name}`, `${ctx.labels.raise ?? 'Raise'} ${name}`],
  };
  const min = attrNum(a.min_temp);
  const max = attrNum(a.max_temp);
  if (min !== undefined) d.min = min;
  if (max !== undefined) d.max = max;
  return d;
}

/** A slider with `of` on a free tile or a panel. Brightness: the light's
 *  percentage, driven as the brightness role is. Warm–cool: the light's own
 *  kelvin range, its kelvin while it is on in white (none otherwise), and not
 *  drawn at all on a light with no white scale. */
function ofSliderNode(node: DesignNode, ctx: Ctx, path: string): DrawNode | null {
  const ref = refOf(node, ctx);
  // A speed is a fan's; brightness, colour and the white scale a light's.
  if (!ref?.entityId || domainOf(ref.entityId) !== (node.of === 'speed' ? 'fan' : 'light')) return null;
  const id = ref.entityId;
  const st = ctx.states[id];
  const gone = !st || st.state === 'unavailable' || st.state === 'unknown';
  const label = ref.name ?? str(ctx.entityName?.(id)) ?? id;
  const d: DrawNode = { type: 'slider', style: node.style ?? EMPTY, path, entityId: id, label, of: node.of as SliderOf };
  const lit = !gone && st!.state === 'on';
  // A named slider says its value in its caption: "Birta 40 %".
  let said: string | undefined;
  if (node.of === 'hue') {
    // The knob at the light's hue, at the start when none is set; disabled on a light with no colour.
    const h = hueOf(st);
    d.label = `${label} ${ctx.labels.hue ?? 'colour'}`;
    d.reading = { text: `${h}°`, value: h, available: !gone && hasHue(st), on: lit };
    said = `${h}°`;
  } else if (node.of === 'saturation') {
    // From white to the light's hue; disabled on a light with no colour, as the hue slider.
    // In white or colour temperature `hs_color` is the white point: the light
    // has no saturation (0) and no hue to tint it with (the strip's start, 0).
    const s = colourSat(st);
    d.label = `${label} ${ctx.labels.saturation ?? 'saturation'}`;
    d.hue = colourHue(st);
    d.reading = { text: `${s}%`, value: s, available: !gone && hasHue(st), on: lit };
    said = `${s} %`;
  } else if (node.of === 'white') {
    const w = whitePct(st);
    d.label = `${label} ${ctx.labels.white ?? 'white'}`;
    d.reading = { text: `${w}%`, value: w, available: !gone && whiteMode(st) !== undefined, on: lit };
    said = `${w} %`;
  } else if (node.of === 'speed') {
    const v = fanPct(st);
    d.label = `${label} ${ctx.labels.speed ?? 'speed'}`;
    d.step = fanStep(st);
    d.reading = { text: `${v}%`, value: v, available: !gone, on: lit };
    // A three-speed fan says its speed as the cycle button does.
    said = !gone && fanSpeeds(st) && cycleStops(d.step).length === 3
      ? cycleWord(st, { off: ctx.labels.off, on: ctx.labels.on, low: ctx.labels.low ?? 'Low', mid: ctx.labels.mid ?? 'Mid', high: ctx.labels.high ?? 'High' })
      : `${v} %`;
  } else if (node.of === 'brightness') {
    const value = gone ? 0 : brightnessPct(st);
    d.role = 'brightness';
    d.reading = gone ? { text: '—', available: false } : { text: `${value}%`, value, unit: '%', on: st!.state === 'on', available: true };
    // Brightness never sends 0 unless the design asks (`min: 0` turns the light
    // off at the bottom); the floor of 1 only where it leaves a range, so a
    // `max` of 1 or less with no `min` keeps the slider's own 0.
    if (node.min !== undefined) d.min = node.min;
    else if (node.max === undefined || node.max > 1) d.min = 1;
    if (node.max !== undefined) d.max = node.max;
    // The caption says what the thumb shows: clamped as the slider clamps it
    // (a level above `max` at the top). A light that is off says the off word
    // alone, never the bottom's "1 %".
    if (!gone && st!.state !== 'on') said = ctx.labels.off;
    else if (!gone) {
      const lo = d.min ?? 0;
      let hi = d.max ?? 100;
      if (!(hi > lo)) hi = lo + 1;
      said = `${Math.round(Math.min(hi, Math.max(lo, value)))} %`;
    }
  } else {
    if (!hasColorTemp(st)) return null;
    const [lo, hi] = kelvinRange(st);
    const k = !gone && st!.state === 'on' ? attrNum(st!.attributes?.color_temp_kelvin) : undefined;
    d.min = lo; d.max = hi;
    d.label = `${label} ${ctx.labels.colourTemp ?? 'colour temperature'}`;
    d.reading = { text: k !== undefined ? `${Math.round(k)} K` : '', available: !gone, on: !gone && st!.state === 'on', ...(k !== undefined ? { value: k } : {}) };
    if (k !== undefined) said = `${Math.round(k)} K`;
  }
  if (node.thickness !== undefined) d.thickness = node.thickness;
  if (node.orientation !== undefined) d.orientation = node.orientation;
  // A name names the slider and starts its caption; the value follows when there is
  // one. A name of only spaces is none. A vertical or thick slider has no room
  // for a caption: the name still names it.
  const name = typeof node.name === 'string' ? node.name.trim() : '';
  if (name) {
    d.label = name;
    if (node.orientation !== 'vertical' && node.thickness === undefined) d.caption = said === undefined ? name : `${name} ${said}`;
  }
  return d;
}
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** A value that adds up a list blank's readings: watts, a kW sensor counted
 *  as kW, an entity once. Nothing numeric (or an unfilled list) draws nothing.
 *  Printed with `digits`, else one decimal under 10 W and none above. */
function sumNode(node: DesignNode, ctx: Ctx, path: string): DrawNode | null {
  const ids = listItems(ctx.fill, node.sum!).map((x) => (typeof x === 'string' ? x : x.entity)).filter((x) => FILL_ENTITY.test(x));
  const w = sumPower(ctx.states, ids);
  if (w === null) return null;
  const num = node.digits !== undefined ? w.toFixed(node.digits) : String(w < 10 ? Number(w.toFixed(1)) : Math.round(w));
  const split = panelSplit(num, node.unit ?? 'W');
  const reading: RoleReading = { text: split.num + split.unit, value: w, unit: node.unit ?? 'W', available: true };
  return { type: 'value', style: node.style ?? EMPTY, path, reading, split };
}

/** `fills`: the node fills its box — a part placed straight on a canvas, or a
 *  list block's only part — where a button may carry a More box. */
function expandInto(node: DesignNode, ctx: Ctx, out: DrawNode[], eachChannel: number | undefined, path: string, fills = false): void {
  const sub = path + '.children.';
  if (node.type === 'canvas') {
    const kids: DrawNode[] = [];
    (node.children ?? []).forEach((c, i) => {
      const placed: DrawNode[] = [];
      const list = c.type === 'each' && isListEach(c, ctx);
      expandInto(c, ctx, placed, eachChannel, sub + i, true);
      if ((!placed.length && !list) || !c.at) return;
      const at = { x: c.at.x, y: c.at.y, w: c.at.w, h: c.at.h };
      // An each yields a group per channel; on a canvas they share one box. An
      // each over a list blank is one box too, an even grid of its items (an
      // empty list an empty box).
      const d: DrawNode = list
        ? { type: 'grid', children: placed, style: c.style ?? EMPTY, path: sub + i, list: true,
          columns: c.columns ?? panelColumns(placed.length) }
        : c.type === 'each'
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
    if (isListEach(node, ctx)) {
      // One group per item, in the fill's order; `blank: item` inside reads it.
      const kind = ctx.blanks?.[node.of!]?.kind;
      for (const item of listItems(ctx.fill, node.of!, kind)) {
        const kids: DrawNode[] = [];
        const inner: Ctx = { ...ctx, item, itemKind: kind };
        const alone = (node.children ?? []).length === 1;
        (node.children ?? []).forEach((c, i) => expandInto(c, inner, kids, eachChannel, sub + i, alone));
        ctx.bound += inner.bound;
        // An item whose parts all drop keeps its cell, so the grid stays even.
        out.push({ type: 'column', children: kids, style, path });
      }
      return;
    }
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
  if (node.type === 'button') { const d = buttonNode(node, ctx, path, fills); if (d) out.push(d); return; }
  if (node.type === 'stepper') { const d = stepperNode(node, ctx, path); if (d) out.push(d); return; }
  if (node.type === 'slider' && node.of !== undefined) {
    const d = ofSliderNode(node, ctx, path); if (d) out.push(d); return;
  }
  if (node.type === 'value' && node.sum !== undefined) { const d = sumNode(node, ctx, path); if (d) out.push(d); return; }
  let entityId: string | undefined;
  let reading: RoleReading | undefined;
  let words: string | undefined;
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
  } else if (node.blank !== undefined) {
    // A panel's blank: its words, or the entity it was filled with.
    const ref = refOf(node, ctx);
    if (ref?.words !== undefined) words = ref.words;
    else if (ref?.entityId !== undefined) {
      entityId = ref.entityId;
      reading = readEntity(entityId, ctx.states, ctx.labels);
      // A filled reading that is unavailable or gone draws nothing.
      if (node.type === 'value' && !reading.available) return;
      // A toggle filled with what a toggle cannot switch draws nothing (its
      // fixed entity is the validator's to refuse).
      if (node.type === 'toggle' && !TOGGLE_ENTITY_DOMAINS.includes(entityId.split('.')[0])) return;
    // Unfilled: only a Text or a Label with words of its own draws them.
    } else if ((node.type !== 'text' && node.type !== 'badge') || node.text === undefined) return;
  } else if (node.type === 'toggle' || node.type === 'slider') {
    return; // a control that binds nothing
  }

  let text: string | undefined;
  if (node.type === 'text') {
    // A filled blank wins; the text's own words stand in while it is unfilled.
    text = words ?? (node.source !== undefined ? ctx.device?.[node.source] : node.text);
    if (!text) return;
  } else if (node.type === 'badge') {
    text = words ?? node.text ?? reading?.text;
    if (text === undefined) return;
  }
  // A value's decimals (`digits`, a panel's) on a thermostat read the room's
  // temperature (`current_temperature`), never its mode; none, nothing drawn.
  if (node.digits !== undefined && node.type === 'value' && entityId?.startsWith('climate.') && reading?.available) {
    const now: unknown = ctx.states[entityId]?.attributes?.current_temperature;
    const n = typeof now === 'number' ? now : typeof now === 'string' && now.trim() ? Number(now) : NaN;
    if (!Number.isFinite(n)) return;
    reading = { text: String(n), value: n, available: true };
  }
  // A value's decimals (`digits`, a panel's): the unit written with them here.
  let split: DrawNode['split'];
  if (node.digits !== undefined && node.type === 'value' && reading?.available && reading.value !== undefined) {
    split = panelSplit(reading.value.toFixed(node.digits), node.unit ?? reading.unit);
    reading = { ...reading, text: split.num + split.unit };
  }

  const d: DrawNode = { type: node.type, style, path };
  if (entityId !== undefined) d.entityId = entityId;
  if (node.role !== undefined) d.role = node.role;
  if (reading !== undefined) d.reading = reading;
  if (text !== undefined) d.text = text;
  if (split !== undefined) d.split = split;
  if (node.unit !== undefined && node.digits === undefined) d.unit = node.unit;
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
    roles: NO_ROLES, states: opts.pending ? overlayPending(states, opts.pending) : states, designStates: [],
    labels: opts.labels ?? ENGLISH_ROLE_LABELS, entityName: opts.entityName, info: opts.info, bound: 0,
    ...(compiled.panel ? { fill: opts.fill, blanks: compiled.blanks } : {}),
    ...(compiled.panel && design.pages ? { pages: design.pages } : {}),
    ...(opts.pending ? { pending: opts.pending } : {}),
  };
  // A page is drawn in place of the main one, its paths under its own name.
  const page = isPage(ctx, opts.page) ? opts.page : undefined;
  const out: DrawNode[] = [];
  if (page) expandInto(ctx.pages![page].root, ctx, out, undefined, `pages.${page}.root`);
  else expandInto(design.root, ctx, out, undefined, 'root');
  const root = out[0] ?? null;
  // A panel's canvas is its screen: a fixed number of rows that fill the box.
  if (root && compiled.panel && root.type === 'canvas') { root.fit = true; root.rows = compiled.rows; }
  return { root, bound: 0, tileStyle: EMPTY };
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
