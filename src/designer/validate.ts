/**
 * Validating a tile design: untrusted, YAML-derived data in, either a typed
 * `TileDesign` or a list of errors out.
 *
 * Pure: no DOM, no Lit. It never throws and never recurses — the tree is walked
 * with an explicit stack, and the depth and node limits stop the walk instead of
 * being reported after it, so a cyclic object or a 10,000-deep nesting costs a
 * bounded amount of work. Every problem is collected rather than stopping at the
 * first, but the list is capped at `MAX_DESIGN_ERRORS`.
 *
 * Error paths read like `root.children[1].role`. A problem with the value as a
 * whole has the empty path `''`.
 */
import type {
  ChannelRole, DesignAt, DesignColor, DesignNode, DesignNodeType, DesignRole, DesignState, DesignTile, DesignToken, DeviceRole, InfoKey, TileDesign,
} from '../types';
import { ALL_PROFILES } from '../helpers';

export interface DesignError { path: string; message: string }

/** A node deeper than this (the root is depth 1) is an error and is not walked. */
export const MAX_DESIGN_DEPTH = 12;
/** Past this many nodes the walk stops. */
export const MAX_DESIGN_NODES = 200;
/** The error list never grows past this, whatever it is fed. */
export const MAX_DESIGN_ERRORS = 50;
/** A design's `states` list holds at most this many: every tile walks them on every push. */
export const MAX_DESIGN_STATES = 50;
/** A `when.is` list holds at most this many states. */
export const MAX_WHEN_IS = 20;
/** `applies_to` holds at most one entry per device type. */
export const MAX_APPLIES_TO = ALL_PROFILES.length;

/** A canvas is this many columns wide; its cells are square. */
export const CANVAS_COLUMNS = 12;
/** A part on a canvas ends on this row or above. */
export const CANVAS_MAX_ROWS = 48;
/** The least height of a canvas, in rows: an empty one, or one whose parts end higher up. */
export const CANVAS_EMPTY_ROWS = 4;

// Keyed by the unions so a role added to a type cannot be forgotten here.
const DEVICE_ROLE_SET: Record<DeviceRole, true> = {
  battery: true, signal: true, online: true, update: true, temperature: true, humidity: true,
};
const CHANNEL_ROLE_SET: Record<ChannelRole, true> = {
  state: true, power: true, energy: true, brightness: true, cover: true, climate: true, input: true,
};
const NODE_TYPE_SET: Record<DesignNodeType, true> = {
  row: true, column: true, grid: true, each: true, canvas: true, text: true, icon: true, value: true,
  bar: true, badge: true, toggle: true, slider: true, spacer: true,
};
const TOKEN_SET: Record<DesignToken, true> = {
  accent: true, text: true, muted: true, surface: true, warn: true, ok: true,
};

/** A custom design colour: `#rgb`, `#rrggbb` or `#rrggbbaa`, any case, and nothing
 *  else — no spaces, no names, no functions. render.ts tests it again. */
export const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export const DEVICE_ROLES = Object.keys(DEVICE_ROLE_SET) as DeviceRole[];
export const CHANNEL_ROLES = Object.keys(CHANNEL_ROLE_SET) as ChannelRole[];

const CONTAINERS = new Set<string>(['row', 'column', 'grid', 'each', 'canvas']);
/** Style keys a canvas does not take: its cells place and space the parts. */
const NOT_ON_CANVAS = ['gap', 'align', 'justify'] as const;
const SLIDER_ROLES = new Set<string>(['brightness', 'cover', 'climate']);
/** Parts a free design cannot hold: each reads a device's roles. */
const NOT_FREE: Record<string, string> = { slider: 'a slider', icon: 'an icon', each: 'an each' };
/** What a free design's design-level key is refused with. */
const NOT_ON_FREE = (key: string): string => `a free tile is drawn in Special tiles, never on a device tile, so it has no ${key}`;
const ENUMS: Record<string, readonly string[]> = {
  align: ['start', 'center', 'end', 'stretch'],
  justify: ['start', 'center', 'end', 'between'],
  size: ['xs', 's', 'm', 'l', 'xl'],
  weight: ['normal', 'medium', 'bold'],
};
const NUMERIC_STYLE: Record<string, [number, number]> = { gap: [0, 32], padding: [0, 32], grow: [0, 4] };
const STYLE_KEYS = new Set(['color', 'background', ...Object.keys(ENUMS), ...Object.keys(NUMERIC_STYLE)]);

// Keyed by the interfaces in types.ts, so a field added there must be added here
// (and then to the expander and render.ts) before a design can use it. An unknown
// key is an error rather than ignored: a misspelt `orientaton` used to vanish.
const NODE_KEY_SET: Record<keyof DesignNode, true> = {
  type: true, children: true, at: true, of: true, columns: true, role: true, channel: true, entity: true,
  source: true, text: true, unit: true, icon: true, shape: true, thickness: true, orientation: true, min: true, max: true, style: true,
  info: true, area: true, show: true, alert: true,
};

/** The keys each node type reads, beside `type`, `at` and `style`, which every
 *  node has. A key the format has on a type that does not read it is an error
 *  that names both ("row has no entity"): it would otherwise do nothing, as a
 *  misspelt key used to. Keys with their own message for the wrong type are
 *  judged there instead (`OWN_TYPE_MESSAGE`). */
const TYPE_KEYS: Record<DesignNodeType, ReadonlyArray<keyof DesignNode>> = {
  row: ['children'], column: ['children'], canvas: ['children'],
  grid: ['children', 'columns'],
  each: ['children', 'of'],
  // A text given a role takes that role's `states` style.
  text: ['source', 'text', 'role', 'channel'],
  icon: ['role', 'channel', 'entity'],
  // `max` on a value is a house info list's length.
  value: ['role', 'channel', 'entity', 'unit', 'info', 'area', 'show', 'alert', 'max'],
  bar: ['role', 'channel', 'entity', 'min', 'max', 'orientation'],
  badge: ['role', 'channel', 'entity', 'text', 'info', 'area', 'show', 'alert', 'max'],
  toggle: ['role', 'channel', 'entity'],
  slider: ['role', 'channel', 'entity', 'min', 'max', 'orientation'],
  spacer: [],
};
/** Keys whose wrong-type message is their own: `children` ("cannot have
 *  children"), `icon`, `shape`, `thickness`, and `info` with the keys that only
 *  go with it ("applies only to …"), and `at` (a canvas's children only). */
const OWN_TYPE_MESSAGE = new Set<string>(['type', 'at', 'style', 'children', 'icon', 'shape', 'thickness', 'info', 'area', 'show', 'alert']);
/** An entity id: a domain, a dot, an object id. */
const ENTITY_ID = /^[a-z0-9_]+\.[^.\s]+$/;

/**
 * House info items, the vocabulary of a free design's `info` (src/house-info.ts
 * works them out). `area`: the item is about the card's devices, so `area` can
 * narrow it to one room. `list`: the item has names, so `show: list` can print
 * them. `number`: its reading has a number, so `alert` can highlight it.
 * `count`: the number is a plain count, so a value shown as the number takes a
 * `unit` written after it (`power_now` and `lowest_battery` print their own).
 * Keyed by `InfoKey`, so an item added there must be added here.
 */
const INFO_KEY_SET: Record<InfoKey, { area: boolean; list: boolean; number: boolean; count: boolean }> = {
  lights_on: { area: true, list: true, number: true, count: true },
  switches_on: { area: true, list: true, number: true, count: true },
  covers_open: { area: true, list: true, number: true, count: true },
  openings_open: { area: true, list: true, number: true, count: true },
  locks_unlocked: { area: true, list: true, number: true, count: true },
  alerts: { area: true, list: true, number: true, count: true },
  power_now: { area: true, list: false, number: true, count: false },
  offline: { area: true, list: true, number: true, count: true },
  attention: { area: true, list: true, number: true, count: true },
  low_battery: { area: true, list: true, number: true, count: true },
  lowest_battery: { area: true, list: false, number: true, count: false },
  updates: { area: true, list: true, number: true, count: true },
  devices: { area: true, list: false, number: true, count: true },
  people_home: { area: false, list: true, number: true, count: true },
  ha_version: { area: false, list: false, number: false, count: false },
  clock: { area: false, list: false, number: false, count: false },
  date: { area: false, list: false, number: false, count: false },
};
/** Every house info item, in the order above. */
export const INFO_KEYS = Object.keys(INFO_KEY_SET) as InfoKey[];
/** Items about the card's devices: these take `area`. */
export const INFO_AREA_KEYS = INFO_KEYS.filter(k => INFO_KEY_SET[k].area);
/** Items with names: these take `show: list`. */
export const INFO_LIST_KEYS = INFO_KEYS.filter(k => INFO_KEY_SET[k].list);
/** Items whose reading has a number: these take `alert`. */
export const INFO_NUMBER_KEYS = INFO_KEYS.filter(k => INFO_KEY_SET[k].number);
/** Items whose number is a plain count: a value showing it as the number takes `unit`. */
export const INFO_COUNT_KEYS = INFO_KEYS.filter(k => INFO_KEY_SET[k].count);
/** `max` on a list: how many names, 1–10. */
export const INFO_MAX_NAMES = 10;
/** A list's names when `max` is absent. */
export const INFO_DEFAULT_NAMES = 3;
/** True when `v` is a house info item. */
export const isInfoKey = (v: unknown): v is InfoKey => typeof v === 'string' && Object.prototype.hasOwnProperty.call(INFO_KEY_SET, v);
const SHAPE_SET: Record<NonNullable<DesignNode['shape']>, true> = { switch: true, button: true, pill: true };
const THICK_SET: Record<NonNullable<DesignNode['thickness']>, true> = { s: true, m: true, l: true };
const DESIGN_KEY_SET: Record<keyof TileDesign, true> = { name: true, applies_to: true, own_only: true, free: true, root: true, states: true, tile: true };
const TILE_KEY_SET: Record<keyof DesignTile, true> = {
  background: true, accent: true, radius: true, padding: true, min_height: true, span: true,
};
/** The tile block's numbers, px. `span` is a whole number of its own (1–4). */
export const TILE_NUMBERS: Record<'radius' | 'padding' | 'min_height', [number, number]> = {
  radius: [0, 32], padding: [0, 32], min_height: [0, 400],
};
export const MAX_TILE_SPAN = 4;
const STATE_KEY_SET: Record<keyof DesignState, true> = { when: true, style: true };
const AT_KEY_SET: Record<keyof DesignAt, true> = { x: true, y: true, w: true, h: true };
/** Each `at` number's range, and the edge it may not pass with its size. */
const AT_RANGE: Record<keyof DesignAt, number> = { x: CANVAS_COLUMNS, w: CANVAS_COLUMNS, y: CANVAS_MAX_ROWS, h: CANVAS_MAX_ROWS };
const WHEN_KEY_SET: Record<keyof DesignState['when'], true> = { role: true, channel: true, is: true, above: true, below: true };

/**
 * Domains a `toggle` with a fixed `entity:` may name: the ones the card's toggle
 * action really drives (`turn_on` / `turn_off`, or open / close for a valve). A
 * cover or a thermostat has no on/off the action could send, so naming one is an
 * error rather than a switch that does nothing.
 */
export const TOGGLE_ENTITY_DOMAINS: readonly string[] = ['light', 'switch', 'fan', 'input_boolean', 'valve'];

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isRole = (v: unknown): v is DesignRole =>
  typeof v === 'string' && (own(DEVICE_ROLE_SET, v) || own(CHANNEL_ROLE_SET, v));
const isDeviceRole = (v: unknown): boolean => typeof v === 'string' && own(DEVICE_ROLE_SET, v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const isWhole = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** True when `at` is a place on a canvas: four whole numbers, inside the
 *  12 columns and 48 rows. Nothing else is read, so any value is safe to pass. */
export function atInBounds(at: unknown): at is DesignAt {
  if (!isObj(at)) return false;
  const { x, y, w, h } = at;
  return isWhole(x, 1, CANVAS_COLUMNS) && isWhole(w, 1, CANVAS_COLUMNS) && x + w - 1 <= CANVAS_COLUMNS
    && isWhole(y, 1, CANVAS_MAX_ROWS) && isWhole(h, 1, CANVAS_MAX_ROWS) && y + h - 1 <= CANVAS_MAX_ROWS;
}

/** True when two places share at least one cell. Touching edges do not. */
export function atOverlap(a: DesignAt, b: DesignAt): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** A token or a hex colour (`HEX_COLOR`). */
export function isDesignColor(v: unknown): v is DesignColor {
  return typeof v === 'string' && (own(TOKEN_SET, v) || HEX_COLOR.test(v));
}

export function validateDesign(raw: unknown):
  { ok: true; design: TileDesign } | { ok: false; errors: DesignError[] } {
  const errors: DesignError[] = [];
  const err = (path: string, message: string): void => {
    if (errors.length < MAX_DESIGN_ERRORS) errors.push({ path, message });
  };
  const full = (): boolean => errors.length >= MAX_DESIGN_ERRORS;
  /** `free: true` on the design: its nodes may read no device. */
  let free = false;
  /** A node reads a fixed entity: what `own_only` keeps the design to. */
  let namesEntity = false;

  /** `role` / `channel` pair, shared by nodes and `states[].when`. */
  const checkRoleChannel = (o: Record<string, unknown>, path: string, inEach: boolean): void => {
    if (o.role !== undefined && !isRole(o.role)) {
      err(`${path}.role`, `unknown role ${JSON.stringify(String(o.role)).slice(0, 40)}; expected one of ${[...DEVICE_ROLES, ...CHANNEL_ROLES].join(', ')}`);
    }
    if (o.channel === undefined) return;
    if (typeof o.channel !== 'number' || !Number.isInteger(o.channel) || o.channel < 1) {
      err(`${path}.channel`, 'channel must be a positive whole number (1 is the first channel)');
    } else if (inEach) {
      err(`${path}.channel`, 'channel cannot be set inside an each; each already supplies the channel');
    } else if (isDeviceRole(o.role)) {
      err(`${path}.channel`, `${String(o.role)} belongs to the whole device; channel applies only to channel roles`);
    } else if (o.role === undefined) {
      err(`${path}.channel`, 'channel needs a channel role');
    }
  };

  const checkStyle = (style: unknown, path: string): void => {
    if (style === undefined) return;
    if (!isObj(style)) { err(path, 'style must be an object'); return; }
    for (const key of Object.keys(style)) {
      const v = style[key];
      if (v === undefined) continue;   // as a key left out
      const p = `${path}.${key}`;
      if (!STYLE_KEYS.has(key)) { err(p, `unknown style key "${key}"`); continue; }
      if (key === 'color' || key === 'background') {
        if (!isDesignColor(v)) {
          err(p, `${key} must be one of ${Object.keys(TOKEN_SET).join(', ')}, or a hex colour such as #38d9c0`);
        }
      } else if (own(ENUMS, key)) {
        if (typeof v !== 'string' || !ENUMS[key].includes(v)) err(p, `${key} must be one of ${ENUMS[key].join(', ')}`);
      } else {
        const [lo, hi] = NUMERIC_STYLE[key];
        if (!isFiniteNum(v) || v < lo || v > hi) err(p, `${key} must be a number from ${lo} to ${hi}`);
      }
    }
  };

  /** One error per key the format does not have, naming it. A key set to
   *  `undefined` is a key left out, as JSON (and so the compile cache's key)
   *  has it. */
  const checkKeys = (o: Record<string, unknown>, allowed: Record<string, true>, path: string, what: string): void => {
    for (const key of Object.keys(o)) {
      if (o[key] !== undefined && !own(allowed, key)) {
        err(path ? `${path}.${key}` : key, `unknown key ${JSON.stringify(key.slice(0, 40))} on ${what}; expected one of ${Object.keys(allowed).join(', ')}`);
      }
    }
  };

  /** A canvas child's `at`: an object of four whole numbers inside the canvas. */
  const checkAt = (at: unknown, path: string): void => {
    const p = `${path}.at`;
    if (!isObj(at)) { err(p, 'at must be an object with x, y, w and h, in cells'); return; }
    checkKeys(at, AT_KEY_SET, p, 'at');
    for (const k of Object.keys(AT_KEY_SET) as Array<keyof DesignAt>) {
      if (!isWhole(at[k], 1, AT_RANGE[k])) err(`${p}.${k}`, `${k} must be a whole number from 1 to ${AT_RANGE[k]}`);
    }
    const { x, y, w, h } = at;
    if (isWhole(x, 1, CANVAS_COLUMNS) && isWhole(w, 1, CANVAS_COLUMNS) && x + w - 1 > CANVAS_COLUMNS) {
      err(`${p}.w`, `a part ${w} wide from column ${x} goes past column ${CANVAS_COLUMNS}, the right edge of the canvas`);
    }
    if (isWhole(y, 1, CANVAS_MAX_ROWS) && isWhole(h, 1, CANVAS_MAX_ROWS) && y + h - 1 > CANVAS_MAX_ROWS) {
      err(`${p}.h`, `a part ${h} high from row ${y} goes past row ${CANVAS_MAX_ROWS}, the last row of a canvas`);
    }
  };

  /** A house info item (`info`) and the keys that only go with one: `area`,
   *  `show`, `alert`, and `max` as a list's length. Only a free design's value or
   *  Label takes it, and never with an `entity`. */
  const checkInfo = (n: Record<string, unknown>, path: string, type: string): void => {
    const has = n.info !== undefined;
    for (const k of ['area', 'show', 'alert'] as const) {
      if (n[k] !== undefined && !has) err(`${path}.${k}`, `${k} applies only to a part with info`);
    }
    // A value or a Label reads `max` only as a house info list's length.
    if (!has && n.max !== undefined && (type === 'value' || type === 'badge')) err(`${path}.max`, 'max applies to a value or a badge only with info and show: list');
    if (!has) return;
    if (!free) { err(`${path}.info`, 'info is for free tiles: a device tile shows its own device'); return; }
    if (type !== 'value' && type !== 'badge') { err(`${path}.info`, `info applies only to a value or a badge, not a ${type}`); return; }
    const key = isInfoKey(n.info) ? INFO_KEY_SET[n.info] : undefined;
    if (!key) {
      err(`${path}.info`, `unknown info ${typeof n.info === 'string' ? JSON.stringify(n.info.slice(0, 40)) : '(not text)'}; expected one of ${INFO_KEYS.join(', ')}`);
    }
    if (n.entity !== undefined) err(`${path}.entity`, 'use either info or entity, not both');
    if (n.area !== undefined) {
      if (typeof n.area !== 'string') err(`${path}.area`, 'area must be the name of a room (\'\' for devices with no room)');
      else if (key && !key.area) err(`${path}.area`, `${String(n.info)} is not about the card's devices, so it has no area`);
    }
    if (n.show !== undefined) {
      if (n.show !== 'count' && n.show !== 'list') err(`${path}.show`, 'show must be count or list');
      else if (n.show === 'list' && key && !key.list) err(`${path}.show`, `${String(n.info)} has no names to list`);
    }
    if (n.alert !== undefined && typeof n.alert !== 'boolean') err(`${path}.alert`, 'alert must be true or false');
    else if (n.alert !== undefined && key && !key.number) err(`${path}.alert`, `${String(n.info)} is text, not a number, so there is nothing for alert to highlight`);
    // A unit is written after a plain count (house-info.ts: valueText prefers
    // the number and the unit to the reading's own text).
    if (n.unit !== undefined && key) {
      if (n.show === 'list') err(`${path}.unit`, 'unit is written after a number; with show: list the part prints names, so it has no unit');
      else if (!key.number) err(`${path}.unit`, `${String(n.info)} is text, not a number, so it has no unit`);
      else if (!key.count) err(`${path}.unit`, `${String(n.info)} prints its own unit, so it has no unit of its own`);
    }
    if (n.max !== undefined) {
      if (!isWhole(n.max, 1, INFO_MAX_NAMES)) err(`${path}.max`, `max must be a whole number from 1 to ${INFO_MAX_NAMES}: how many names are listed`);
      else if (n.show !== 'list') err(`${path}.max`, 'max applies to house info only with show: list');
    }
  };

  /** `parent` is the type of the node holding this one; the root has none. */
  const checkNode = (n: Record<string, unknown>, path: string, inEach: boolean, parent: string | undefined): void => {
    checkKeys(n, NODE_KEY_SET, path, 'a node');
    const type = n.type;
    if (typeof type !== 'string' || !own(NODE_TYPE_SET, type)) {
      // A canvas is offered only where it may go: at the root.
      const types = Object.keys(NODE_TYPE_SET).filter(t => t !== 'canvas' || path === 'root');
      err(`${path}.type`, `unknown node type ${typeof type === 'string' ? JSON.stringify(type.slice(0, 40)) : '(missing)'}; expected one of ${types.join(', ')}`);
      return;
    }
    // A key this type does not read: said once, by name, and the rest of the
    // node judged without it, so it adds no second message.
    const reads = TYPE_KEYS[type as DesignNodeType] as readonly string[];
    const wrong = Object.keys(n).filter(k => n[k] !== undefined && own(NODE_KEY_SET, k) && !OWN_TYPE_MESSAGE.has(k) && !reads.includes(k));
    if (wrong.length) {
      for (const k of wrong) err(`${path}.${k}`, `${type} has no ${k}`);
      n = { ...n };
      for (const k of wrong) delete n[k];
    }
    const isContainer = CONTAINERS.has(type);
    if (type === 'canvas') {
      // A canvas may be empty: that is where a design made on one starts.
      if (!Array.isArray(n.children)) err(`${path}.children`, 'canvas needs a children list, which may be empty');
      if (parent !== undefined) err(path, 'a canvas can only be the root of a design, the whole tile');
      if (isObj(n.style)) {
        for (const k of NOT_ON_CANVAS) {
          if (n.style[k] !== undefined) err(`${path}.style.${k}`, `a canvas has no ${k}; its cells place and space the parts`);
        }
      }
    } else if (isContainer) {
      if (!Array.isArray(n.children) || n.children.length === 0) err(`${path}.children`, `${type} needs a non-empty children list`);
    } else if (n.children !== undefined) {
      // Only a root may be a canvas, so below the root the message reads as it always has.
      err(`${path}.children`, `${type} cannot have children; only row, column, grid${path === 'root' ? ', each and canvas' : ' and each'} can`);
    }
    if (parent === 'canvas') {
      if (type === 'spacer') err(path, 'a spacer cannot go on a canvas; an empty cell is the space');
      if (n.at === undefined) err(path, 'a part on a canvas needs at: its column x, row y, width w and height h, in cells');
      else checkAt(n.at, path);
    } else if (n.at !== undefined) {
      err(`${path}.at`, 'at applies only to a part placed on a canvas');
    }
    if (type === 'each') {
      if (n.of !== 'channels') err(`${path}.of`, 'each needs of: channels');
      if (inEach) err(path, 'each cannot be nested inside another each');
    }
    if (type === 'grid' && n.columns !== undefined &&
        (typeof n.columns !== 'number' || !Number.isInteger(n.columns) || n.columns < 1 || n.columns > 6)) {
      err(`${path}.columns`, 'columns must be a whole number from 1 to 6');
    }

    if (free) {
      // A free tile belongs to no device: nothing on it may read one.
      if (own(NOT_FREE, type)) err(path, `a free tile cannot hold ${NOT_FREE[type]}: ${NOT_FREE[type]} reads a device's roles`);
      if (n.role !== undefined && isRole(n.role)) {
        err(`${path}.role`, `${type} on a free tile cannot read a role: a free tile belongs to no device. Give it an entity instead`);
      }
      if (n.channel !== undefined) err(`${path}.channel`, `${type} on a free tile has no channel: a free tile belongs to no device`);
      if (type === 'text' && n.source !== undefined) {
        err(`${path}.source`, `text on a free tile cannot show the device's ${String(n.source).slice(0, 40)}: a free tile belongs to no device. Give it its own text`);
      }
      if ((type === 'value' || type === 'bar' || type === 'toggle') && n.role === undefined && n.entity === undefined && n.info === undefined) {
        err(path, `${type} on a free tile needs an entity to ${type === 'toggle' ? 'switch' : 'read'}`);
      }
      if (type === 'badge' && n.role === undefined && n.entity === undefined && n.text === undefined && n.info === undefined) {
        err(path, 'badge on a free tile needs a text or an entity');
      }
    }
    checkInfo(n, path, type);
    // On a free design a channel has had its one message above.
    checkRoleChannel(free ? { ...n, channel: undefined } : n, path, inEach);
    if (n.role !== undefined && n.entity !== undefined) err(`${path}.entity`, 'use either role or entity, not both');
    if (n.entity !== undefined && typeof n.entity !== 'string') err(`${path}.entity`, 'entity must be an entity id string');
    else if (typeof n.entity === 'string' && !ENTITY_ID.test(n.entity)) err(`${path}.entity`, 'entity must be an entity id such as sensor.stofa_hiti');
    else if (typeof n.entity === 'string') namesEntity = true;
    if (!free && (type === 'value' || type === 'bar' || type === 'icon') && n.role === undefined && n.entity === undefined) {
      err(path, `${type} needs a role or an entity to read`);
    }
    // `state` switches an output; `input` presses an input channel (render.ts
    // routes it to DesignActions.press).
    if (type === 'toggle' && n.role !== undefined && isRole(n.role) && n.role !== 'state' && n.role !== 'input') {
      err(`${path}.role`, 'a toggle can only be bound to the state or input role');
    }
    if (type === 'slider' && n.role !== undefined && isRole(n.role) && !SLIDER_ROLES.has(n.role)) {
      err(`${path}.role`, 'a slider can only be bound to brightness, cover or climate');
    }
    if (!free && (type === 'toggle' || type === 'slider') && n.role === undefined && n.entity === undefined) {
      err(path, type === 'toggle' ? 'toggle needs a role (state or input) or an entity to switch' : 'slider needs a role (brightness, cover or climate) to drive');
    }
    // A slider's action is chosen by its role (brightness, position, temperature);
    // a bare entity gives it nothing to send.
    if (type === 'slider' && n.entity !== undefined) {
      err(`${path}.entity`, 'a slider needs a role (brightness, cover or climate), not an entity');
    }
    if (type === 'toggle' && typeof n.entity === 'string' && ENTITY_ID.test(n.entity) && n.role === undefined) {
      const domain = n.entity.split('.')[0];
      if (!TOGGLE_ENTITY_DOMAINS.includes(domain)) {
        err(`${path}.entity`, `a toggle cannot switch ${JSON.stringify(domain.slice(0, 40))} entities; it can switch ${TOGGLE_ENTITY_DOMAINS.join(', ')}`);
      }
    }
    if (type === 'text') {
      if (n.source === undefined && n.text === undefined) err(path, free ? 'text on a free tile needs a text' : 'text needs a source (name, area, model) or a text');
      else if (!free && n.source !== undefined && n.source !== 'name' && n.source !== 'area' && n.source !== 'model') {
        err(`${path}.source`, 'source must be name, area or model');
      }
    }
    if ((type === 'text' || type === 'badge') && n.text !== undefined && typeof n.text !== 'string') {
      err(`${path}.text`, 'text must be a string');
    }
    if (n.unit !== undefined && typeof n.unit !== 'string') err(`${path}.unit`, 'unit must be a string');
    if (n.icon !== undefined) {
      if (typeof n.icon !== 'boolean') err(`${path}.icon`, 'icon must be true or false');
      else if (type !== 'value') err(`${path}.icon`, 'icon applies only to a value');
      else if (n.role === undefined) err(`${path}.icon`, 'icon needs a role; a fixed entity has no role icon');
    }
    for (const [k, set, on] of [['shape', SHAPE_SET, 'toggle'], ['thickness', THICK_SET, 'slider']] as const) {
      const v = n[k];
      if (v === undefined) continue;
      if (typeof v !== 'string' || !own(set, v)) err(`${path}.${k}`, `${k} must be one of ${Object.keys(set).join(', ')}`);
      else if (type !== on) err(`${path}.${k}`, `${k} applies only to a ${on}`);
    }
    if (n.orientation !== undefined && n.orientation !== 'horizontal' && n.orientation !== 'vertical') {
      err(`${path}.orientation`, 'orientation must be horizontal or vertical');
    }
    // A part with info reads `max` as its list's length (checkInfo).
    for (const k of n.info === undefined ? ['min', 'max'] as const : [] as const) {
      if (n[k] !== undefined && !isFiniteNum(n[k])) err(`${path}.${k}`, `${k} must be a number`);
    }
    if (isFiniteNum(n.min) && isFiniteNum(n.max) && n.min >= n.max) {
      err(`${path}.max`, `max (${n.max}) must be greater than min (${n.min})`);
    }
    // One bound alone against the other's default: 0–100 for a bar and a
    // brightness or cover slider (render.ts). A climate slider's other bound is
    // the thermostat's own, unknown here.
    if (n.info === undefined && (type === 'bar' || (type === 'slider' && n.role !== 'climate'))) {
      if (isFiniteNum(n.min) && n.max === undefined && n.min >= 100) err(`${path}.min`, `min (${n.min}) must be below max, which is 100 when max is not given`);
      if (isFiniteNum(n.max) && n.min === undefined && n.max <= 0) err(`${path}.max`, `max (${n.max}) must be above min, which is 0 when min is not given`);
    }
    checkStyle(n.style, `${path}.style`);
  };

  /** One error for each child of a canvas that shares a cell with an earlier
   *  one, at the later child, naming the earlier. Only places that are themselves valid are compared,
   *  so a part past the edge is reported once, for that. Bounded: the node cap
   *  limits the list, and the error cap stops it. */
  const checkOverlap = (children: unknown[], path: string): void => {
    const placed: Array<{ i: number; at: DesignAt }> = [];
    for (let i = 0; i < children.length && i < MAX_DESIGN_NODES && !full(); i++) {
      const c = children[i];
      if (!isObj(c) || !atInBounds(c.at)) continue;
      const clash = placed.find(p => atOverlap(p.at, c.at as DesignAt));
      if (clash) err(`${path}.children[${i}].at`, `shares a cell with ${path}.children[${clash.i}]; two parts on a canvas cannot overlap`);
      placed.push({ i, at: c.at });
    }
  };

  try {
    if (!isObj(raw)) {
      err('', 'a design must be an object with a root node');
      return { ok: false, errors };
    }
    checkKeys(raw, DESIGN_KEY_SET, '', 'a design');
    if (raw.name !== undefined && typeof raw.name !== 'string') err('name', 'name must be a string');
    if (raw.free !== undefined && typeof raw.free !== 'boolean') err('free', 'free must be true or false');
    free = raw.free === true;

    if (free && raw.applies_to !== undefined) err('applies_to', NOT_ON_FREE('applies_to'));
    else if (raw.applies_to !== undefined) {
      if (!Array.isArray(raw.applies_to)) err('applies_to', 'applies_to must be a list of device types');
      else if (raw.applies_to.length > MAX_APPLIES_TO) err('applies_to', `at most ${MAX_APPLIES_TO} device types`);
      else {
        const known = ALL_PROFILES as readonly string[];
        for (let i = 0; i < raw.applies_to.length && !full(); i++) {
          const v = raw.applies_to[i];
          if (typeof v !== 'string' || !known.includes(v)) {
            err(`applies_to[${i}]`, `unknown device type ${typeof v === 'string' ? JSON.stringify(v.slice(0, 40)) : '(not text)'}; expected one of ${known.join(', ')}`);
          }
        }
      }
    }

    if (free && raw.own_only !== undefined) err('own_only', NOT_ON_FREE('own_only'));
    else if (raw.own_only !== undefined && typeof raw.own_only !== 'boolean') err('own_only', 'own_only must be true or false');

    if (raw.tile !== undefined) {
      const t = raw.tile;
      if (!isObj(t)) err('tile', 'tile must be an object');
      else {
        checkKeys(t, TILE_KEY_SET, 'tile', 'a tile');
        for (const k of ['background', 'accent'] as const) {
          if (t[k] !== undefined && !isDesignColor(t[k])) {
            err(`tile.${k}`, `${k} must be one of ${Object.keys(TOKEN_SET).join(', ')}, or a hex colour such as #38d9c0`);
          }
        }
        for (const [k, [lo, hi]] of Object.entries(TILE_NUMBERS)) {
          const v = t[k];
          if (v !== undefined && (!isFiniteNum(v) || v < lo || v > hi)) err(`tile.${k}`, `${k} must be a number from ${lo} to ${hi} (px)`);
        }
        if (t.span !== undefined && (typeof t.span !== 'number' || !Number.isInteger(t.span) || t.span < 1 || t.span > MAX_TILE_SPAN)) {
          err('tile.span', `span must be a whole number from 1 to ${MAX_TILE_SPAN}`);
        }
      }
    }

    if (free && raw.states !== undefined) err('states', 'a free tile has no states: every when reads a device role');
    else if (raw.states !== undefined) {
      if (!Array.isArray(raw.states)) err('states', 'states must be a list');
      else if (raw.states.length > MAX_DESIGN_STATES) err('states', `at most ${MAX_DESIGN_STATES} states`);
      else {
        for (let i = 0; i < raw.states.length && !full(); i++) {
          const s: unknown = raw.states[i];
          const p = `states[${i}]`;
          if (!isObj(s)) { err(p, 'a state must be an object with when and style'); continue; }
          checkKeys(s, STATE_KEY_SET, p, 'a state');
          const w = s.when;
          if (!isObj(w)) err(`${p}.when`, 'when must be an object with a role');
          else {
            checkKeys(w, WHEN_KEY_SET, `${p}.when`, 'a when');
            if (w.role === undefined) err(`${p}.when.role`, 'when needs a role');
            checkRoleChannel(w, `${p}.when`, false);
            if (w.is !== undefined && typeof w.is !== 'string' &&
                !(Array.isArray(w.is) && w.is.every(x => typeof x === 'string'))) {
              err(`${p}.when.is`, 'is must be a string or a list of strings');
            } else if (Array.isArray(w.is) && w.is.length > MAX_WHEN_IS) {
              err(`${p}.when.is`, `is lists at most ${MAX_WHEN_IS} states`);
            }
            for (const k of ['above', 'below'] as const) {
              if (w[k] !== undefined && !isFiniteNum(w[k])) err(`${p}.when.${k}`, `${k} must be a number`);
            }
          }
          if (!isObj(s.style)) err(`${p}.style`, 'a state needs a style');
          else checkStyle(s.style, `${p}.style`);
        }
      }
    }

    if (raw.root === undefined) err('root', 'a design needs a root node');
    else {
      // Explicit stack: depth and node count are checked before a node is queued,
      // so the walk is bounded however the input is shaped.
      interface Item { node: unknown; path: string; depth: number; inEach: boolean; parent: string | undefined }
      const stack: Item[] = [{ node: raw.root, path: 'root', depth: 1, inEach: false, parent: undefined }];
      let count = 1;
      let tooMany = false;
      while (stack.length && !full()) {
        const { node, path, depth, inEach, parent } = stack.pop()!;
        if (depth > MAX_DESIGN_DEPTH) {
          err(path, `nested deeper than ${MAX_DESIGN_DEPTH} levels`);
          continue;
        }
        if (!isObj(node)) { err(path, 'a node must be an object with a type'); continue; }
        checkNode(node, path, inEach, parent);
        if (!Array.isArray(node.children) || !CONTAINERS.has(String(node.type))) continue;
        if (node.type === 'canvas') checkOverlap(node.children, path);
        const childInEach = inEach || node.type === 'each';
        const queued: Item[] = [];
        for (let i = 0; i < node.children.length; i++) {
          if (count >= MAX_DESIGN_NODES) {
            if (!tooMany) err(`${path}.children[${i}]`, `more than ${MAX_DESIGN_NODES} nodes`);
            tooMany = true;
            break;
          }
          count++;
          queued.push({ node: node.children[i], path: `${path}.children[${i}]`, depth: depth + 1, inEach: childInEach, parent: String(node.type) });
        }
        for (let i = queued.length - 1; i >= 0; i--) stack.push(queued[i]);
      }
    }

    // Only once the walk is whole: a tree cut short may hold its entity further on.
    if (raw.own_only === true && !free && !namesEntity && !full()) {
      err('own_only', 'own_only needs a part that reads an entity: with none there is no device for it to keep to');
    }
    return errors.length ? { ok: false, errors } : { ok: true, design: raw as unknown as TileDesign };
  } catch (e) {
    // A getter or proxy that throws: report it, never propagate.
    err('', `the design could not be read: ${e instanceof Error ? e.message : 'unreadable'}`);
    return { ok: false, errors };
  }
}
