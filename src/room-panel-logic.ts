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
import { MAX_BLANKS, PAGE_BACK } from './designer/validate';
import { panelColumns } from './designer/press';

/** One light, switch or heating entity in #89's config. */
export interface RoomPanelItem {
  entity: string;
  name?: string;
  icon?: string;
  /** The power sensor(s) that count towards the room's watts. */
  power?: string | string[];
  /** A page of `pages` its More box opens; a page there is not is dropped. */
  more?: string;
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
  /** Pages for #89's config, in a panel design's shape (`pages` of
   *  `TileDesign`), each laid out on the generated screen: 12 columns and
   *  `LEGACY_ROWS` rows, more when the lights and their rows needed them. */
  pages?: unknown;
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

/** #89's display: 464 × 404 px, which the design's proportions are taken from. */
export const LEGACY_SCREEN = { width: 464, height: 404 } as const;
/** The rows the generated design is worked out in: 30, so a row is about 13.5
 *  px of 404 and #89's heights are whole rows — the header 40 px of it (3), a
 *  scene row 66 (5: a 58 px button and its gap), the warm–cool strip 52 (4:
 *  44 px), a heating button's row 81 (6: #89's fixed 60 px still at 348 px
 *  high), a thermostat's 66 (5: its 48 px − and +, at 348 too).
 *  Its screen is 464 wide and as high as 30 square cells (464 × 1160); the card's box stretches the rows to fill
 *  whatever height the display has, so only the proportions matter. */
export const LEGACY_ROWS = 30;
/** A list read from the config keeps at most this many items (the expander's own cap). */
export const LEGACY_MAX_ITEMS = 40;
const COLS = 12;
const MAX_ROWS = 48;
const HEADER_ROWS = 3;
/** The rows each part asks for — a scene row (per line of buttons), the strip,
 *  a heating row — at #89's heights, then shorter, step by step, while the
 *  lights would get less than their least. */
const STEPS: readonly [scene: number, strip: number, heat: number][] = [[5, 4, 6], [5, 4, 5], [5, 4, 4], [4, 3, 4]];
/** The least rows a line of light tiles keeps: 4 (53 px of 404) where a tile is
 *  as wide as two or more columns, so it lies along its cell, icon beside the
 *  name; 6 where tiles are narrower and stand. */
const lightMin = (cols: number): number => (cols <= 2 ? 4 : 6);
/** A packed part, when nothing else fits: this many rows high. */
const PACK_ROWS = 3;
/** #89's colours: the readings grey, the watts teal. */
const READING_COLOR = '#b4bcc4';
const WATTS_COLOR = '#38d9c0';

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

interface Item { entity: string; name?: string; icon?: string; more?: string; raw: unknown }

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

/** A fill item: the bare id, or the id with the name, icon and More page the config gave. */
function fillItem(i: Item): FillItem {
  if (!i.name && !i.icon && !i.more) return i.entity;
  return { entity: i.entity, ...(i.name ? { name: i.name } : {}), ...(i.icon ? { icon: i.icon } : {}), ...(i.more ? { more: i.more } : {}) };
}

/** The columns a scene row draws its buttons in: up to four in one row, more in
 *  two rows (six as three columns of two, so no name is cut to a few letters),
 *  never more than six across. */
function sceneColumns(k: number): number {
  return k <= 4 ? k : Math.min(6, Math.ceil(k / 2));
}

/** A part placed under the header: its kind and, for a scene row, its lines. */
interface Extra { node: DesignNode; kind: 'scene' | 'strip' | 'heat'; lines: number }

/**
 * #89's config as a panel design and its fill. Every part #89 drew is a part
 * here, in its order: the header (title, temperature, humidity, the watts of
 * every `power` sensor, summed) as one row with the readings at its right, the
 * lights as an even grid of dimming buttons, then for each light its scene row
 * and its warm–cool strip, then one row per heating entity (a thermostat a
 * stepper, anything else a heating button). A light or heating row of a domain
 * a button cannot press is kept, and drawn offline.
 *
 * The layout is worked out in `LEGACY_ROWS` (30) rows. Each part asks for its
 * height in #89 (`STEPS`' first) and the lights take what is left; while that
 * leaves the lights under their least (`lightMin`), the parts ask less, a step
 * at a time — the heating rows first. When even the last step leaves too
 * little, the design gets more rows (a taller screen of the same width, so
 * every cell is shorter when the panel fills its box), up to 48; past that the
 * parts under the lights go side by side, 2, 3 or 4 a row, the last ones left
 * out. Order is never changed.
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

const screenOf = (rows: number) => ({ width: LEGACY_SCREEN.width, height: Math.round((rows * LEGACY_SCREEN.width) / COLS) });

function emptyPanel(name: string): TileDesign {
  return { name, panel: true, screen: screenOf(LEGACY_ROWS), blanks: {}, root: { type: 'canvas', children: [] } } as TileDesign;
}

type At = { x: number; y: number; w: number; h: number };

function build(config: unknown): { design: TileDesign; fill: PanelFill } {
  const fill: Record<string, PanelFill[string]> = {};
  const blanks: Record<string, BlankDef> = {};
  const title = words(read(config, 'title'));
  const temperature = read(config, 'temperature');
  const humidity = read(config, 'humidity');
  const lights = asList(read(config, 'lights')).map(x => itemOf(x, () => true))
    .filter((x): x is Item => !!x).slice(0, LEGACY_MAX_ITEMS);
  const heating = asList(read(config, 'heating')).map(x => itemOf(x, () => true))
    .filter((x): x is Item => !!x).slice(0, LEGACY_MAX_ITEMS);
  // Pages pass through as written (the validator judges them); a light's
  // `more` reaches its fill item only when it names one of them.
  const pages = read(config, 'pages');
  // Only a map is pages: a list or words there was ignored before pages
  // existed, and still is.
  const hasPages = isObj(pages);
  for (const l of lights) {
    const m = read(l.raw, 'more');
    if (hasPages && typeof m === 'string' && m !== PAGE_BACK && isObj(pages) && Object.prototype.hasOwnProperty.call(pages, m) && isObj(pages[m])) l.more = m;
  }

  const power: string[] = [];
  for (const i of [...lights, ...heating]) {
    for (const p of asList(read(i.raw, 'power'))) if (isId(p) && !power.includes(p) && power.length < LEGACY_MAX_ITEMS) power.push(p);
  }

  // Header: one row, the title growing on the left so the readings sit at the
  // right, as #89 drew them: "21.4°" and "45%" grey, the watts larger and teal.
  const head: DesignNode[] = [];
  if (title) { blanks.title = { kind: 'text', label: 'Room name' }; fill.title = title; }
  head.push(title ? { type: 'text', blank: 'title', style: { weight: 'medium', size: 'l', grow: 1 } } as DesignNode
    : { type: 'spacer', style: { grow: 1 } } as DesignNode);
  if (isId(temperature)) {
    blanks.temperature = { kind: 'sensor', label: 'Temperature' }; fill.temperature = temperature;
    head.push({ type: 'value', blank: 'temperature', digits: 1, unit: '°', style: { color: READING_COLOR, size: 'm' } } as DesignNode);
  }
  if (isId(humidity)) {
    blanks.humidity = { kind: 'sensor', label: 'Humidity' }; fill.humidity = humidity;
    // `%` written: a humidity sensor with no unit still reads "45%".
    head.push({ type: 'value', blank: 'humidity', digits: 0, unit: '%', style: { color: READING_COLOR, size: 'm' } } as DesignNode);
  }
  if (power.length) {
    blanks.power = { kind: 'sensor', list: true, label: 'Power meters' }; fill.power = power;
    head.push({ type: 'value', sum: 'power', style: { color: WATTS_COLOR, size: 'xl' } } as DesignNode);
  }
  const hasHeader = !!title || head.length > 1;
  const headerRows = hasHeader ? HEADER_ROWS : 0;

  let lightsNode: DesignNode | null = null;
  const cols = lights.length ? panelColumns(lights.length) : 1;
  const tileRows = lights.length ? Math.ceil(lights.length / cols) : 0;
  if (lights.length) {
    blanks.lights = { kind: 'light', list: true, label: 'Lights' };
    fill.lights = lights.map(fillItem);
    lightsNode = { type: 'each', of: 'lights', columns: cols, children: [{ type: 'button', blank: 'item', dim: true }] } as DesignNode;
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
      const columns = sceneColumns(scenes.length);
      blanks[name] = { kind: 'scene', list: true, label: `Scenes ${i + 1}` };
      fill[name] = scenes.map(fillItem);
      extras.push({ node: { type: 'each', of: name, columns, children: [{ type: 'button', blank: 'item' }] } as DesignNode, kind: 'scene', lines: Math.ceil(scenes.length / columns) });
    }
    if (read(l.raw, 'color_temp') === true && domainOf(l.entity) === 'light') {
      extras.push({ node: { type: 'slider', of: 'color_temp', entity: l.entity } as DesignNode, kind: 'strip', lines: 1 });
    }
  });
  heatKept.forEach((h, i) => {
    const name = `heating_${i + 1}`;
    blanks[name] = { kind: 'heating', label: `Heating ${i + 1}` };
    fill[name] = fillItem(h);
    const node = domainOf(h.entity) === 'climate'
      ? { type: 'stepper', blank: name } : { type: 'button', blank: name, look: 'heat' };
    extras.push({ node: node as DesignNode, kind: 'heat', lines: 1 });
  });

  // Rows: #89's heights, then shorter, then more rows, then side by side.
  const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
  const least = tileRows * lightMin(cols);
  let rows = LEGACY_ROWS;
  let lightH = 0;
  let placed: { node: DesignNode; at: At }[] = [];
  const stack = (hs: number[], top: number) => {
    let y = top;
    return extras.map((e, i) => { const at = { x: 1, y, w: COLS, h: hs[i] }; y += hs[i]; return { node: e.node, at }; });
  };
  let done = false;
  for (let s = 0; s < STEPS.length && !done; s++) {
    const [scene, strip, heat] = STEPS[s];
    // A thermostat's row is never above 5: its − and + are #89's 48 px there.
    const hs = extras.map(e => (e.kind === 'heat' ? (e.node.type === 'stepper' ? Math.min(heat, 5) : heat)
      : e.kind === 'strip' ? strip : scene * e.lines));
    const total = headerRows + least + sum(hs);
    const last = s === STEPS.length - 1;
    if (total <= LEGACY_ROWS || (last && total <= MAX_ROWS)) {
      rows = Math.max(LEGACY_ROWS, total);
      lightH = rows - headerRows - sum(hs);
      if (!lights.length) lightH = 0;
      placed = stack(hs, headerRows + lightH + 1);
      done = true;
    }
  }
  if (!done) {
    // The lights at their least (fewer rows when even that is too many), then
    // the rest side by side, 2, 3 or 4 a row, the last ones left out.
    const per = Math.max(1, Math.min(lightMin(cols), Math.floor((MAX_ROWS - headerRows - PACK_ROWS) / Math.max(1, tileRows))));
    lightH = tileRows * per;
    const room = Math.max(0, Math.floor((MAX_ROWS - headerRows - lightH) / PACK_ROWS));
    const k = [2, 3, 4].find(n => Math.ceil(extras.length / n) <= room) ?? 4;
    const kept = extras.slice(0, room * k);
    const w = COLS / k;
    const top = headerRows + lightH + 1;
    placed = kept.map((e, i) => ({ node: e.node, at: { x: 1 + (i % k) * w, y: top + PACK_ROWS * Math.floor(i / k), w, h: PACK_ROWS } }));
    rows = Math.max(LEGACY_ROWS, headerRows + lightH + PACK_ROWS * Math.ceil(kept.length / k));
    // A scene row or heating row left out takes its blank with it.
    const used = new Set(kept.map(e => (e.node as { of?: string; blank?: string }).of ?? (e.node as { blank?: string }).blank));
    for (const name of Object.keys(blanks)) {
      if (/^(scenes|heating)_\d+$/.test(name) && !used.has(name)) { delete blanks[name]; delete fill[name]; }
    }
  }

  const children: DesignNode[] = [];
  if (hasHeader) children.push({ type: 'row', style: { gap: 12 }, at: { x: 1, y: 1, w: COLS, h: HEADER_ROWS }, children: head } as DesignNode);
  if (lightsNode) children.push({ ...lightsNode, at: { x: 1, y: headerRows + 1, w: COLS, h: lightH } } as DesignNode);
  for (const p of placed) children.push({ ...p.node, at: p.at } as DesignNode);

  const design = { name: (title ?? 'Room panel').slice(0, 60), panel: true, screen: screenOf(rows), blanks, root: { type: 'canvas', children },
    ...(hasPages ? { pages } : {}) } as TileDesign;
  return { design, fill };
}

/** The design the card draws and where it came from: the config's `design` and
 *  `fill`, or #89's keys converted; `{ error: 'none' }` when it has neither. */
export type PanelSource = { design: unknown; fill: PanelFill; legacy: boolean } | { error: 'none' };

const LEGACY_KEYS = ['title', 'temperature', 'humidity', 'lights', 'heating'];

export function panelSource(config: unknown): PanelSource {
  const design = read(config, 'design');
  // `design:` with nothing after it is YAML's null: no design, so the old keys count.
  if (design !== undefined && design !== null) {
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

/** Every entity the panel reads on the page it shows (`page`, the main one
 *  when absent or not declared) — that page's fixed entities and the fill's —
 *  once each, so a push that changes none of them draws nothing. A page not
 *  shown is not watched: it cannot show the change, and turning to it draws it
 *  from the states of that moment. */
export function watchedIds(design: unknown, fill: PanelFill, page?: string): string[] {
  let named: string[] = [];
  const shown = page !== undefined ? goPage(design, page) : '';
  try { named = namedEntities(shown ? { root: read(read(read(design, 'pages'), shown), 'root') } : design); } catch { /* an odd design names none */ }
  return [...new Set([...named, ...fillIds(design, fill)])];
}

/** A page shown with no pointer or key on the card this long turns back to
 *  the main one: a wall display is left as it is found. */
export const PAGE_IDLE_MS = 60000;

/** The page a `go` (or a More box) turns to: a page the design declares, by
 *  name; `back`, or anything the design does not declare, is the main page,
 *  `''`. There is no history: back is always the main page. */
export function goPage(design: unknown, to: string): string {
  if (typeof to !== 'string' || to === PAGE_BACK || !to) return '';
  const pages = read(design, 'pages');
  return isObj(pages) && Object.prototype.hasOwnProperty.call(pages, to) && isObj(pages[to]) ? to : '';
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

/** The panel's box height, px: the config's `height` (a number, or its text
 *  with or without `px`, above 0), else the window's height below where the
 *  card starts, at least `PANEL_MIN_HEIGHT`. */
export function panelHeight(height: unknown, windowHeight: number, top: number): number {
  const m = typeof height === 'string' ? /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(height) : null;
  const h = typeof height === 'number' ? height : m ? Number(m[1]) : NaN;
  if (Number.isFinite(h) && h > 0) return Math.floor(h);
  return Math.max(PANEL_MIN_HEIGHT, Math.floor(windowHeight - top));
}

/** The element the panel card is defined as, unless a build names another
 *  (`ROOM_TAG`, `scripts/room-tag.mjs`, which keeps the same default). */
export const ROOM_TAG_DEFAULT = 'hdd-room-panel';

/** The card picker's entry for the panel under `tag`: the default as it always
 *  was, another tag named in its title, so the two can be told apart. */
export function pickerEntry(tag: string): { type: string; name: string; description: string; preview: false; documentationURL: string } {
  return {
    type: tag,
    name: tag === ROOM_TAG_DEFAULT ? 'HA Device Dashboard: Room panel' : `HA Device Dashboard: Room panel (${tag})`,
    description: 'One room on one small wall display, drawn from a panel design: lights, heating and watts. Hold a light to dim.',
    preview: false,
    documentationURL: 'https://github.com/TheIcelandicguy/ha-device-dashboard-card',
  };
}

/** The card picker's example: a title and a grid of dimming lights, filled
 *  with the first four lights Home Assistant has; its type is `tag`'s. */
export function stubConfig(states: StatesLike | undefined, tag: string = ROOM_TAG_DEFAULT): { type: string; design: TileDesign; fill: PanelFill } {
  const lights = Object.keys(states ?? {}).filter(id => id.startsWith('light.') && isId(id)).sort().slice(0, 4);
  const design = {
    name: 'Stofa', panel: true, screen: { ...LEGACY_SCREEN },
    blanks: { title: { kind: 'text', label: 'Room name' }, lights: { kind: 'light', list: true, label: 'Lights' } },
    root: { type: 'canvas', children: [
      { type: 'text', blank: 'title', style: { weight: 'medium' }, at: { x: 1, y: 1, w: 12, h: 1 } },
      { type: 'each', of: 'lights', columns: 2, children: [{ type: 'button', blank: 'item', dim: true }], at: { x: 1, y: 2, w: 12, h: 9 } },
    ] },
  } as TileDesign;
  return { type: `custom:${tag}`, design, fill: { title: 'Stofa', lights } };
}
