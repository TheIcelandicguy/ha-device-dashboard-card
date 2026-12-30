/**
 * The pure half of the panel card (`src/room-panel.ts`): what its config
 * means, and #89's config (title, readings, lights, heating) turned into a
 * panel design and its fill (`legacyToDesign`), so a panel set up before
 * panel designs draws as it did, on the design engine. No DOM and no `hass`,
 * so `npm run test:card` can exercise it.
 */
import type { BlankDef, DesignNode, TileDesign } from './types';
import type { FillItem, PanelFill } from './designer/expand';
import { namedEntities } from './designer/compile';
import { BUTTON_DOMAINS, MAX_BLANKS } from './designer/validate';
import { panelColumns } from './designer/press';

/** One light, switch or heating entity in #89's config. */
export interface RoomPanelItem {
  entity: string;
  name?: string;
  icon?: string;
  /** The power sensor(s) that count towards the room's watts. */
  power?: string | string[];
  /** Scenes for this light, as a row of buttons under the tiles. */
  scenes?: (string | RoomPanelScene)[];
  /** A warm–cool slider for this light under the tiles. */
  color_temp?: boolean;
}

export interface RoomPanelScene { entity: string; name?: string; icon?: string }

export interface RoomPanelConfig {
  type: string;
  /** A panel design (`panel: true`). With it the keys of #89 below are not read. */
  design?: unknown;
  /** What this display fills the design's blanks with. */
  fill?: unknown;
  /** #89's config: drawn through `legacyToDesign` when there is no `design`. */
  title?: string;
  temperature?: string;
  humidity?: string;
  lights?: (string | RoomPanelItem)[];
  heating?: (string | RoomPanelItem)[];
  /** `en` or `is`; Home Assistant's own language when unset. */
  language?: string;
  /** Pixels, or unset to fill the window from where the card starts. */
  height?: number | string;
}

type StateLike = { state: string; attributes: Record<string, any> };
export type StatesLike = Record<string, StateLike | undefined>;

/** An entity id, as the validator and the expander read one. */
const ENTITY = /^[a-z0-9_]+\.[^.\s]+$/;
const isId = (x: unknown): x is string => typeof x === 'string' && ENTITY.test(x);
const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A screen of #89's size, whose 10 rows the layout is worked out in. */
export const LEGACY_SCREEN = { width: 464, height: 404 } as const;
/** The rows of `LEGACY_SCREEN` (`panelRows`). */
export const LEGACY_ROWS = 10;
/** A list read from the config keeps at most this many items (the expander's own cap). */
export const LEGACY_MAX_ITEMS = 40;
const COLS = 12;
const MAX_ROWS = 48;
/** #89's colours: the readings grey, the watts teal. */
const READING_COLOR = '#b4bcc4';
const WATTS_COLOR = '#38d9c0';
/** Heating domains a button switches; a thermostat gets a stepper. */
const HEAT_SWITCH = new Set(['switch', 'input_boolean', 'light', 'fan']);

/** A list as the YAML gives it: a list, or one item read as a list of one. */
function asList(x: unknown): unknown[] {
  if (Array.isArray(x)) return x;
  return x === undefined || x === null ? [] : [x];
}

/** Read a key that may throw (a getter in hand-made config) as absent. */
function read(o: unknown, key: string): unknown {
  try { return isObj(o) ? o[key] : undefined; } catch { return undefined; }
}

/** Words from a string or a number; nothing else, and never empty. */
function words(x: unknown): string | undefined {
  if (typeof x === 'number' && Number.isFinite(x)) return String(x);
  return typeof x === 'string' && x.trim() ? x : undefined;
}

interface Item { entity: string; name?: string; icon?: string; raw: unknown }

/** One row of a list: a bare id, or an object with an `entity`. */
function itemOf(x: unknown, domainOk: (d: string) => boolean): Item | null {
  try {
    const entity = typeof x === 'string' ? x : read(x, 'entity');
    if (!isId(entity) || !domainOk(domainOf(entity))) return null;
    const out: Item = { entity, raw: x };
    if (typeof x !== 'string') {
      const name = words(read(x, 'name'));
      const icon = read(x, 'icon');
      if (name) out.name = name;
      if (typeof icon === 'string' && icon) out.icon = icon;
    }
    return out;
  } catch { return null; }
}

/** Rows from a list of ids or objects; anything without an entity is dropped. */
export function panelItems(list: unknown): RoomPanelItem[] {
  return asList(list).map(x => itemOf(x, () => true)).filter((x): x is Item => !!x)
    .map(({ entity, name, icon }) => ({ entity, ...(name ? { name } : {}), ...(icon ? { icon } : {}) }));
}

/** A fill item: the bare id, or the id with the name and icon the config gave. */
function fillItem(i: Item): FillItem {
  if (!i.name && !i.icon) return i.entity;
  return { entity: i.entity, ...(i.name ? { name: i.name } : {}), ...(i.icon ? { icon: i.icon } : {}) };
}

/** The columns a scene row draws its buttons in: one row of up to six, else two rows. */
function sceneColumns(k: number): number {
  return k <= 6 ? k : Math.min(6, Math.ceil(k / 2));
}

/** A part placed under the header: its kind and the rows it wants. */
interface Extra { node: DesignNode; wrap?: boolean; heat?: boolean }

/**
 * #89's config as a panel design and its fill. Every part #89 drew is a part
 * here, in its order: the header (title, temperature, humidity, the watts of
 * every `power` sensor, summed), the lights as an even grid of dimming buttons,
 * then for each light its scene row and its warm–cool strip, then one row per
 * heating entity (a switch a heating button, a thermostat a stepper).
 *
 * The layout is worked out in the 10 rows of a 464 × 404 screen. Each part
 * asks for #89's proportions — the header 1 row, the lights as many as their
 * grid has rows, a scene row 1 (2 when it wraps), a strip 1, a heating row 2 —
 * and the lights take what is left. When that is more than 10 rows it shrinks,
 * in order: each heating row to 1; each wrapping scene row to 1, on as many
 * rows as it then needs (a taller screen of the same width, so every cell is
 * shorter when the panel fills its box); the parts under the lights side by
 * side, 2, 3 or 4 a row; then the last ones left out. Order is never changed.
 *
 * Never throws: whatever cannot be read is left out, and the result always
 * passes `validateDesign`.
 */
export function legacyToDesign(config: unknown): { design: TileDesign; fill: PanelFill } {
  try {
    return build(config);
  } catch {
    return { design: emptyPanel('Room panel'), fill: {} };
  }
}

function emptyPanel(name: string): TileDesign {
  return { name, panel: true, screen: { ...LEGACY_SCREEN }, blanks: {}, root: { type: 'canvas', children: [] } } as TileDesign;
}

function build(config: unknown): { design: TileDesign; fill: PanelFill } {
  const fill: Record<string, PanelFill[string]> = {};
  const blanks: Record<string, BlankDef> = {};
  const title = words(read(config, 'title'));
  const temperature = read(config, 'temperature');
  const humidity = read(config, 'humidity');
  const lights = asList(read(config, 'lights')).map(x => itemOf(x, d => BUTTON_DOMAINS.includes(d)))
    .filter((x): x is Item => !!x).slice(0, LEGACY_MAX_ITEMS);
  const heating = asList(read(config, 'heating')).map(x => itemOf(x, d => d === 'climate' || HEAT_SWITCH.has(d)))
    .filter((x): x is Item => !!x).slice(0, LEGACY_MAX_ITEMS);

  const power: string[] = [];
  for (const i of [...lights, ...heating]) {
    for (const p of asList(read(i.raw, 'power'))) if (isId(p) && !power.includes(p) && power.length < LEGACY_MAX_ITEMS) power.push(p);
  }

  // Header: the title on the left, the readings at the right.
  const header: DesignNode[] = [];
  const readings: { node: DesignNode; w: number }[] = [];
  if (title) { blanks.title = { kind: 'text', label: 'Room name' }; fill.title = title; }
  if (isId(temperature)) {
    blanks.temperature = { kind: 'sensor', label: 'Temperature' }; fill.temperature = temperature;
    readings.push({ node: { type: 'value', blank: 'temperature', digits: 1, style: { color: READING_COLOR } } as DesignNode, w: 3 });
  }
  if (isId(humidity)) {
    blanks.humidity = { kind: 'sensor', label: 'Humidity' }; fill.humidity = humidity;
    readings.push({ node: { type: 'value', blank: 'humidity', digits: 0, style: { color: READING_COLOR } } as DesignNode, w: 2 });
  }
  if (power.length) {
    blanks.power = { kind: 'sensor', list: true, label: 'Power meters' }; fill.power = power;
    readings.push({ node: { type: 'value', sum: 'power', style: { color: WATTS_COLOR } } as DesignNode, w: 3 });
  }
  const readW = readings.reduce((s, r) => s + r.w, 0);
  if (title) header.push({ type: 'text', blank: 'title', style: { weight: 'medium' }, at: { x: 1, y: 1, w: COLS - readW, h: 1 } } as DesignNode);
  let x = COLS + 1 - readW;
  for (const r of readings) { header.push({ ...r.node, at: { x, y: 1, w: r.w, h: 1 } } as DesignNode); x += r.w; }
  const headerRows = header.length ? 1 : 0;

  let lightsNode: DesignNode | null = null;
  const tileRows = lights.length ? Math.ceil(lights.length / panelColumns(lights.length)) : 0;
  if (lights.length) {
    blanks.lights = { kind: 'light', list: true, label: 'Lights' };
    fill.lights = lights.map(fillItem);
    lightsNode = { type: 'each', of: 'lights', columns: panelColumns(lights.length), children: [{ type: 'button', blank: 'item', dim: true }] } as DesignNode;
  }

  // Blanks left: heating rows first (one each), then the scene rows, in order.
  let budget = MAX_BLANKS - Object.keys(blanks).length;
  const heatKept = heating.slice(0, Math.max(0, budget));
  budget -= heatKept.length;
  const extras: Extra[] = [];
  lights.forEach((l, i) => {
    const scenes = asList(read(l.raw, 'scenes')).map(s => itemOf(s, d => d === 'scene'))
      .filter((s): s is Item => !!s).slice(0, LEGACY_MAX_ITEMS);
    if (scenes.length && budget > 0) {
      budget--;
      const name = `scenes_${i + 1}`;
      blanks[name] = { kind: 'scene', list: true, label: `Scenes ${i + 1}` };
      fill[name] = scenes.map(fillItem);
      extras.push({ node: { type: 'each', of: name, columns: sceneColumns(scenes.length), children: [{ type: 'button', blank: 'item' }] } as DesignNode, wrap: scenes.length > 6 });
    }
    if (read(l.raw, 'color_temp') === true && domainOf(l.entity) === 'light') {
      extras.push({ node: { type: 'slider', of: 'color_temp', entity: l.entity } as DesignNode });
    }
  });
  heatKept.forEach((h, i) => {
    const name = `heating_${i + 1}`;
    blanks[name] = { kind: 'heating', label: `Heating ${i + 1}` };
    fill[name] = fillItem(h);
    const node = domainOf(h.entity) === 'climate'
      ? { type: 'stepper', blank: name } : { type: 'button', blank: name, look: 'heat' };
    extras.push({ node: node as DesignNode, heat: true });
  });

  // Rows: try #89's proportions, then shrink.
  const want = (heatH: number, wrapH: number) => extras.map(e => (e.heat ? heatH : e.wrap ? wrapH : 1));
  const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
  let rows = LEGACY_ROWS;
  let lightH = tileRows;
  let placed: { node: DesignNode; at: { x: number; y: number; w: number; h: number } }[] = [];
  const stack = (hs: number[], top: number) => {
    let y = top;
    return extras.map((e, i) => { const at = { x: 1, y, w: COLS, h: hs[i] }; y += hs[i]; return { node: e.node, at }; });
  };
  let done = false;
  for (const [heatH, wrapH] of [[2, 2], [1, 2], [1, 1]]) {
    const hs = want(heatH, wrapH);
    const total = headerRows + tileRows + sum(hs);
    if (total <= LEGACY_ROWS || (heatH === 1 && wrapH === 1 && total <= MAX_ROWS)) {
      rows = Math.max(LEGACY_ROWS, total);
      if (lights.length) lightH = tileRows + (rows - total);
      placed = stack(hs, headerRows + lightH + 1);
      done = true;
      break;
    }
  }
  if (!done) {
    // Side by side, 2, 3 or 4 a row; with 4 a row, the last ones left out until it fits.
    const room = MAX_ROWS - headerRows - tileRows;
    const k = [2, 3, 4].find(n => Math.ceil(extras.length / n) <= room) ?? 4;
    const kept = extras.slice(0, Math.max(0, room) * k);
    const w = COLS / k;
    const top = headerRows + tileRows + 1;
    placed = kept.map((e, i) => ({ node: e.node, at: { x: 1 + (i % k) * w, y: top + Math.floor(i / k), w, h: 1 } }));
    rows = Math.max(LEGACY_ROWS, headerRows + tileRows + Math.ceil(kept.length / k));
    lightH = tileRows;
    // A scene row or heating row left out takes its blank with it.
    const used = new Set(kept.map(e => (e.node as { of?: string; blank?: string }).of ?? (e.node as { blank?: string }).blank));
    for (const name of Object.keys(blanks)) {
      if (/^(scenes|heating)_\d+$/.test(name) && !used.has(name)) { delete blanks[name]; delete fill[name]; }
    }
  }

  const children: DesignNode[] = [...header];
  if (lightsNode) children.push({ ...lightsNode, at: { x: 1, y: headerRows + 1, w: COLS, h: lightH } } as DesignNode);
  for (const p of placed) children.push({ ...p.node, at: p.at } as DesignNode);

  const screen = rows === LEGACY_ROWS ? { ...LEGACY_SCREEN } : { width: LEGACY_SCREEN.width, height: Math.round((rows * LEGACY_SCREEN.width) / COLS) };
  const design = { name: (title ?? 'Room panel').slice(0, 60), panel: true, screen, blanks, root: { type: 'canvas', children } } as TileDesign;
  return { design, fill };
}

/** The design the card draws and where it came from: the config's `design` and
 *  `fill`, or #89's keys converted; `{ error: 'none' }` when it has neither. */
export type PanelSource = { design: unknown; fill: PanelFill; legacy: boolean } | { error: 'none' };

const LEGACY_KEYS = ['title', 'temperature', 'humidity', 'lights', 'heating'];

export function panelSource(config: unknown): PanelSource {
  const design = read(config, 'design');
  if (design !== undefined) {
    const f = read(config, 'fill');
    return { design, fill: isObj(f) ? (f as PanelFill) : {}, legacy: false };
  }
  if (LEGACY_KEYS.some(k => read(config, k) !== undefined)) return { ...legacyToDesign(config), legacy: true };
  return { error: 'none' };
}

/** The entities a fill fills in: every non-text blank's id, or ids in a list. */
function fillIds(design: unknown, fill: PanelFill): string[] {
  const blanks = read(design, 'blanks');
  const out: string[] = [];
  if (!isObj(blanks) || !isObj(fill)) return out;
  for (const name of Object.keys(blanks)) {
    if (read(read(blanks, name), 'kind') === 'text' || !Object.prototype.hasOwnProperty.call(fill, name)) continue;
    for (const x of asList(read(fill, name))) {
      const id = typeof x === 'string' ? x : read(x, 'entity');
      if (isId(id)) out.push(id);
    }
  }
  return out;
}

/** Every entity the panel reads — the design's fixed ones and the fill's —
 *  once each, so a push that changes none of them draws nothing. */
export function watchedIds(design: unknown, fill: PanelFill): string[] {
  let named: string[] = [];
  try { named = namedEntities(design); } catch { /* an odd design names none */ }
  return [...new Set([...named, ...fillIds(design, fill)])];
}

/** The names a fill gives its entities (`{ entity, name }` items), for the parts
 *  that name an entity themselves, such as a warm–cool strip. */
export function fillNames(fill: PanelFill): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isObj(fill)) return out;
  for (const k of Object.keys(fill)) {
    for (const x of asList(read(fill, k))) {
      const id = read(x, 'entity');
      const name = read(x, 'name');
      if (isId(id) && typeof name === 'string' && name && !(id in out)) out[id] = name;
    }
  }
  return out;
}

/** The least height the panel takes when it measures the window. */
export const PANEL_MIN_HEIGHT = 240;

/** The panel's box height, px: the config's `height` (a number or its text,
 *  above 0), else the window's height below where the card starts, at least
 *  `PANEL_MIN_HEIGHT`. */
export function panelHeight(height: unknown, windowHeight: number, top: number): number {
  const h = typeof height === 'number' ? height : typeof height === 'string' && height.trim() ? Number(height) : NaN;
  if (Number.isFinite(h) && h > 0) return Math.floor(h);
  return Math.max(PANEL_MIN_HEIGHT, Math.floor(windowHeight - top));
}

/** The card picker's example: a title and a grid of dimming lights, filled
 *  with the first four lights Home Assistant has. */
export function stubConfig(states: StatesLike | undefined): { type: string; design: TileDesign; fill: PanelFill } {
  const lights = Object.keys(states ?? {}).filter(id => id.startsWith('light.') && isId(id)).sort().slice(0, 4);
  const design = {
    name: 'Stofa', panel: true, screen: { ...LEGACY_SCREEN },
    blanks: { title: { kind: 'text', label: 'Room name' }, lights: { kind: 'light', list: true, label: 'Lights' } },
    root: { type: 'canvas', children: [
      { type: 'text', blank: 'title', style: { weight: 'medium' }, at: { x: 1, y: 1, w: 12, h: 1 } },
      { type: 'each', of: 'lights', columns: 2, children: [{ type: 'button', blank: 'item', dim: true }], at: { x: 1, y: 2, w: 12, h: 9 } },
    ] },
  } as TileDesign;
  return { type: 'custom:hdd-room-panel', design, fill: { title: 'Stofa', lights } };
}
