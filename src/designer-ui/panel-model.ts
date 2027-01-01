/**
 * Panels in the tile designer: a design with `panel: true`, one screen for the
 * panel card (`custom:hdd-room-panel`), made on a canvas whose rows are the
 * screen's (`panelRows`).
 *
 * - `PANEL_SCREENS`: the screens New design offers — the 4" Wall Display
 *   (464 × 404), the same with Home Assistant's header (464 × 348) — and Custom,
 *   whose sides `screenSide` reads (a whole number of px, clamped to
 *   `SCREEN_MIN`–`SCREEN_MAX`; text that is not a number refused with a reason).
 * - `starterPanel(name, screen, start)`: Blank is an empty canvas; Room is
 *   `roomDesign` (panel-blanks.ts): a title, readings, lights and heating, all
 *   blanks, over the rooms `panelRooms` lists.
 * - `screenOf(design)`: the screen to draw a panel on — its own when that is
 *   two positive numbers, else the 464 × 404 default (`screenMissing` true).
 * - `panelCardConfig` / `panelYaml`: the card config to paste — `type`, the
 *   design, and `fill` only when the design has blanks (each blank given,
 *   empty unless the use's fill names it) — and that config as YAML (`toYaml`).
 * - `screenChangeLosers(design, screen)`: the parts, main page and pages, that
 *   would end below the last row of another screen; `withScreen` refuses the
 *   change while there are any (`screenChangeText`).
 * - `panelPicks` / `panelPaletteItems`: what Parts offers on a panel, each part
 *   that reads something given the first suitable entity Home Assistant has
 *   (a part with no such entity is not offered); `panelEntityPart` turns an
 *   entity chosen in Add from a device into its part.
 * - `PANEL_SIZE`: a part's size when it is first put on a panel.
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type { BlankDef, DesignNode, DesignNodeType, PanelScreen, TileDesign } from '../types';
import { BUTTON_DOMAINS, CANVAS_COLUMNS, ICON_NAME, SCREEN_MAX, SCREEN_MIN, TOGGLE_ENTITY_DOMAINS, panelRows, validateDesign } from '../designer/validate';
import { fanSpeeds, hasColorTemp, isDimmable } from '../designer/press';
import { toYaml } from '../yaml-out';
import { ROOM_TAG_DEFAULT } from '../room-panel-logic';
import { nodeLabel, type EntityNames } from './bench-model';
import { designErrorLine } from './model';
import type { DeviceSensor, PaletteItem } from './palette';
import { fromDeviceItems, sliderKinds, SLIDER_KINDS, type Addable, type AddableEntity } from './from-device';
import { cleanFill, roomDesign, type Use } from './panel-blanks';

type StateLike = { state: string; attributes: Record<string, any> };
type StatesLike = Record<string, StateLike | undefined>;

/** A screen New design offers. Custom has no screen of its own. */
export interface PanelScreenChoice { id: 'wall' | 'wall_header' | 'custom'; label: string; screen?: PanelScreen }

export const PANEL_SCREENS: readonly PanelScreenChoice[] = [
  { id: 'wall', label: '4" Wall Display', screen: { width: 464, height: 404 } },
  { id: 'wall_header', label: '4" with Home Assistant\'s header', screen: { width: 464, height: 348 } },
  { id: 'custom', label: 'Custom' },
];

/** The words for a side typed that is not a number. */
export const SCREEN_SIDE_WHY = `Type a whole number of pixels, ${SCREEN_MIN} to ${SCREEN_MAX}.`;

/** A Custom side as typed: a whole number of px, clamped to `SCREEN_MIN`–
 *  `SCREEN_MAX` (and then `note` says so), or refused with the reason. */
export function screenSide(raw: string): { ok: true; value: number; note?: string } | { ok: false; reason: string } {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  if (t === '' || !Number.isFinite(v)) return { ok: false, reason: SCREEN_SIDE_WHY };
  const r = Math.round(v);
  const value = Math.max(SCREEN_MIN, Math.min(SCREEN_MAX, r));
  return value === r ? { ok: true, value } : { ok: true, value, note: `Set to ${value}: a side is ${SCREEN_MIN} to ${SCREEN_MAX} px.` };
}

/** Which offered screen `screen` is: a preset's id, else `custom`. */
export function screenChoiceOf(screen: PanelScreen | undefined): PanelScreenChoice['id'] {
  const hit = PANEL_SCREENS.find(s => s.screen && screen && s.screen.width === screen.width && s.screen.height === screen.height);
  return hit?.id ?? 'custom';
}

/** "464 × 404 px, 10 rows". */
export function screenText(screen: PanelScreen): string {
  return `${screen.width} × ${screen.height} px, ${panelRows(screen)} rows`;
}

/** The screen a panel is drawn on when its own is missing or unusable. */
export const DEFAULT_SCREEN: Readonly<PanelScreen> = { width: 464, height: 404 };

const goodSide = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** True when `design.screen` is not two positive numbers (none, `null`, text…). */
export function screenMissing(design: TileDesign | undefined): boolean {
  const s = (design as { screen?: unknown } | undefined)?.screen as { width?: unknown; height?: unknown } | null | undefined;
  return !s || typeof s !== 'object' || Array.isArray(s) || !goodSide(s.width) || !goodSide(s.height);
}

/** The screen to draw and measure a panel on: its own, else `DEFAULT_SCREEN`. */
export function screenOf(design: TileDesign | undefined): PanelScreen {
  if (screenMissing(design)) return { width: DEFAULT_SCREEN.width, height: DEFAULT_SCREEN.height };
  const s = design!.screen as PanelScreen;
  return { width: s.width, height: s.height };
}

/** The Panel settings' line for a panel stored without a usable screen. */
export const SCREEN_MISSING = `This panel had no screen, so it is drawn on a ${DEFAULT_SCREEN.width} × ${DEFAULT_SCREEN.height} px one. Pick its screen.`;

/** True for a panel (`panel: true`). */
export function isPanel(design: unknown): design is TileDesign {
  return !!design && typeof design === 'object' && (design as { panel?: unknown }).panel === true;
}

/** A panel's rows: its screen's (`panelRows`). */
export function rowsOf(design: TileDesign): number {
  return panelRows(screenOf(design));
}

/** A part's size when it is first put on a panel, by kind: a button big enough
 *  to press from across a room (three across, two down under a title), the long
 *  controls the full width. */
export const PANEL_SIZE: Readonly<Partial<Record<DesignNodeType, { w: number; h: number }>>> = {
  text: { w: 8, h: 1 }, value: { w: 4, h: 2 }, badge: { w: 4, h: 1 },
  button: { w: 4, h: 4 }, stepper: { w: 12, h: 3 }, slider: { w: 12, h: 2 }, bar: { w: 12, h: 1 }, toggle: { w: 3, h: 2 },
  row: { w: 6, h: 4 }, column: { w: 6, h: 4 }, grid: { w: 6, h: 4 },
};

const domain = (id: string): string => id.split('.')[0] ?? '';
const numeric = (s: StateLike | undefined): boolean => !!s && s.state.trim() !== '' && Number.isFinite(Number(s.state));
const usable = (s: StateLike | undefined): boolean => !!s && s.state !== 'unavailable' && s.state !== 'unknown';

/** The registries a Room start reads a room from (`hass.areas`, `devices`,
 *  `entities`). */
export interface RoomRegistry {
  areas?: Record<string, { area_id?: string; name?: string } | undefined>;
  devices?: Record<string, { area_id?: string | null } | undefined>;
  entities?: Record<string, { device_id?: string | null; area_id?: string | null } | undefined>;
}

/** The rooms New design's Room start offers: Home Assistant's, by name. */
export function panelRooms(reg: RoomRegistry | undefined): Array<{ id: string; name: string }> {
  return Object.entries(reg?.areas ?? {})
    .map(([id, a]) => ({ id: a?.area_id ?? id, name: typeof a?.name === 'string' && a.name.trim() ? a.name : id }))
    .sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
}

/**
 * A new panel. `blank`: an empty canvas. `room`: `roomDesign` — a title, the
 * temperature, humidity and power, the lights and the heating, all blanks a
 * use fills (`roomStart` gives it with a first use filled from a room).
 */
export function starterPanel(name: string, screen: PanelScreen, start: 'room' | 'blank'): TileDesign {
  if (start === 'room') return roomDesign(name, screen);
  return { name, panel: true, screen: { width: screen.width, height: screen.height }, root: { type: 'canvas', children: [] } };
}

/** The type a panel card is written with. */
export const PANEL_CARD_TYPE = `custom:${ROOM_TAG_DEFAULT}`;

/** What `fill` holds for each of the design's blanks: what `fill` names, else
 *  a list blank an empty list and any other an empty text, for a display to
 *  fill in. */
function fillFor(blanks: Record<string, BlankDef>, fill: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, b] of Object.entries(blanks)) {
    out[k] = fill && Object.prototype.hasOwnProperty.call(fill, k) ? fill[k] : b?.list ? [] : '';
  }
  return out;
}

/** The panel card's config for `design` shown as `use`: its type, the design,
 *  and `fill` only when the design has blanks — the use's, without keys of
 *  blanks no longer there (`cleanFill`). */
export function panelCardConfig(design: TileDesign, use?: Use): Record<string, unknown> {
  const blanks = design.blanks && typeof design.blanks === 'object' ? design.blanks : undefined;
  const has = !!blanks && Object.keys(blanks).length > 0;
  return { type: PANEL_CARD_TYPE, design, ...(has ? { fill: fillFor(blanks!, use ? cleanFill(design, use.fill) : undefined) } : {}) };
}

/** `panelCardConfig` as YAML, to paste as the card of a view. */
export function panelYaml(design: TileDesign, use?: Use): string {
  return toYaml(panelCardConfig(design, use));
}

/** The paths of the parts — the main page's (`root.children.N`) and every
 *  page's (`pages.<name>.root.children.N`) — that end below the last row of
 *  `screen`. */
export function screenChangeLosers(design: TileDesign, screen: PanelScreen): string[] {
  const rows = panelRows(screen);
  const out: string[] = [];
  const scan = (root: DesignNode | undefined, base: string): void => {
    (Array.isArray(root?.children) ? root!.children : []).forEach((c, i) => {
      const at = c?.at;
      if (at && typeof at.y === 'number' && typeof at.h === 'number' && at.y + at.h - 1 > rows) out.push(`${base}.children.${i}`);
    });
  };
  scan(design.root, 'root');
  for (const [name, page] of Object.entries(design.pages && typeof design.pages === 'object' ? design.pages : {})) {
    scan(page?.root, `pages.${name}.root`);
  }
  return out;
}

/** The node at a path `screenChangeLosers` gives. */
function nodeAtPath(design: TileDesign, path: string): DesignNode | undefined {
  const m = /^pages\.([^.]+)\.root\.children\.(\d+)$/.exec(path);
  if (m) return design.pages?.[m[1]]?.root?.children?.[Number(m[2])];
  const r = /^root\.children\.(\d+)$/.exec(path);
  return r ? design.root?.children?.[Number(r[1])] : undefined;
}

/** Why a screen was refused: the parts that would fall off, named (at most
 *  three, then how many more), and the rows the screen has. */
export function screenChangeText(design: TileDesign, losers: readonly string[], screen: PanelScreen, names?: EntityNames): string {
  const named = losers.slice(0, 3).map(p => {
    const label = nodeLabel(nodeAtPath(design, p), names);
    const page = /^pages\.([^.]+)\./.exec(p)?.[1];
    return page ? `${label} (page ${page})` : label;
  });
  const more = losers.length > 3 ? ` and ${losers.length - 3} more` : '';
  const one = losers.length === 1;
  return `${named.join(', ')}${more} would be below the last row of a ${screen.width} × ${screen.height} px screen (${panelRows(screen)} rows). Move ${one ? 'it' : 'them'} up or make ${one ? 'it' : 'them'} smaller first.`;
}

/** The design on another screen, or refused while a part would fall off it. */
export function withScreen(design: TileDesign, screen: PanelScreen, names?: EntityNames): { ok: true; design: TileDesign } | { ok: false; reason: string } {
  const losers = screenChangeLosers(design, screen);
  if (losers.length) return { ok: false, reason: screenChangeText(design, losers, screen, names) };
  return { ok: true, design: { ...design, screen: { width: screen.width, height: screen.height } } };
}

/** The entities Parts gives a panel's parts until they are pointed elsewhere:
 *  the first of each kind Home Assistant has, by entity id. */
export interface PanelPicks {
  button?: string; dimmable?: string; warm?: string; toggle?: string; climate?: string; reading?: string;
}

export function panelPicks(states: StatesLike | undefined): PanelPicks {
  const ids = Object.keys(states ?? {}).sort().filter(id => usable(states![id]));
  const first = (ok: (id: string) => boolean): string | undefined => ids.find(ok);
  const dimmable = first(id => domain(id) === 'light' && isDimmable(states![id]));
  const button = dimmable ?? first(id => domain(id) === 'light') ?? first(id => BUTTON_DOMAINS.includes(domain(id)) && domain(id) !== 'climate');
  const out: PanelPicks = {
    button, dimmable,
    warm: first(id => domain(id) === 'light' && hasColorTemp(states![id])),
    toggle: first(id => TOGGLE_ENTITY_DOMAINS.includes(domain(id))),
    climate: first(id => domain(id) === 'climate'),
    reading: first(id => domain(id) === 'sensor' && numeric(states![id])),
  };
  for (const k of Object.keys(out) as Array<keyof PanelPicks>) if (out[k] === undefined) delete out[k];
  return out;
}

const GAP = 8;

/**
 * What Parts offers on a panel: Row, Column, Grid, Text, Label, Value, Bar,
 * Button, Switch, a Brightness and a Warm–cool slider, Stepper. A part that
 * reads something reads the entity `picks` gives it, and is left out when
 * there is none. No Space, Per channel or house info.
 */
export function panelPaletteItems(picks: PanelPicks, states?: StatesLike): PaletteItem[] {
  const items: PaletteItem[] = [
    { id: 'row', label: 'Row', group: 'layout', node: { type: 'row', style: { gap: GAP, align: 'center' }, children: [{ type: 'spacer' }] } },
    { id: 'column', label: 'Column', group: 'layout', node: { type: 'column', style: { gap: GAP }, children: [{ type: 'spacer' }] } },
    { id: 'grid', label: 'Grid', group: 'layout', node: { type: 'grid', columns: 2, style: { gap: GAP }, children: [{ type: 'spacer' }] } },
    { id: 'text', label: 'Text', group: 'show', node: { type: 'text', text: 'Text' } },
    { id: 'badge', label: 'Label', group: 'show', node: { type: 'badge', text: 'Label' } },
  ];
  if (picks.reading) {
    items.push({ id: 'value', label: 'Value', group: 'show', node: { type: 'value', entity: picks.reading } });
    items.push({ id: 'bar', label: 'Bar', group: 'show', node: { type: 'bar', entity: picks.reading } });
  }
  if (picks.button) items.push({ id: 'button', label: 'Button', group: 'control', node: panelEntityPart(picks.button, states) });
  if (picks.toggle) items.push({ id: 'switch', label: 'Switch', group: 'control', node: { type: 'toggle', entity: picks.toggle } });
  if (picks.dimmable) items.push({ id: 'slider-brightness', label: 'Brightness slider', group: 'control', node: { type: 'slider', entity: picks.dimmable, of: 'brightness' } });
  if (picks.warm) items.push({ id: 'slider-warm', label: 'Warm–cool slider', group: 'control', node: { type: 'slider', entity: picks.warm, of: 'color_temp' } });
  if (picks.climate) items.push({ id: 'stepper', label: 'Stepper', group: 'control', node: { type: 'stepper', entity: picks.climate } });
  return items;
}

/** The line under Parts when a panel's parts were left out for want of an entity. */
export function panelPaletteNote(picks: PanelPicks): string | undefined {
  const missing: string[] = [];
  if (!picks.reading) missing.push('Value and Bar (no sensor with a number)');
  if (!picks.button) missing.push('Button (nothing to press)');
  if (!picks.dimmable) missing.push('Brightness slider (no light that dims)');
  if (!picks.warm) missing.push('Warm–cool slider (no light with colour temperature)');
  if (!picks.climate) missing.push('Stepper (no thermostat)');
  return missing.length ? `Not offered, as Home Assistant has nothing for them: ${missing.join(', ')}.` : undefined;
}

/** An entity chosen in Add from a device as a panel part: a light a Button
 *  (`dim: true` when it dims), a thermostat a Stepper, a switch, fan,
 *  scene, script or helper a Button (a fan with speeds steps them), a valve a
 *  Switch, anything else (a sensor) a Value. */
export function panelEntityPart(entity: string, states?: StatesLike): DesignNode {
  const d = domain(entity);
  if (d === 'light') return isDimmable(states?.[entity]) ? { type: 'button', entity, dim: true } : { type: 'button', entity };
  if (d === 'climate') return { type: 'stepper', entity };
  if (d === 'fan' && fanSpeeds(states?.[entity])) return { type: 'button', entity, cycle: true };
  if (BUTTON_DOMAINS.includes(d)) return { type: 'button', entity };
  if (TOGGLE_ENTITY_DOMAINS.includes(d)) return { type: 'toggle', entity };
  return { type: 'value', entity };
}

/** The domains Add from a device offers on a panel beside the readings: what
 *  a Button presses, what a Switch drives, a thermostat. */
export const PANEL_PRESS_DOMAINS: readonly string[] = [...new Set([...BUTTON_DOMAINS, ...TOGGLE_ENTITY_DOMAINS])];

/** A Button's Reads: entities of `BUTTON_DOMAINS` in `states`, by id. */
export function buttonEntities(states: StatesLike | undefined): string[] {
  return Object.keys(states ?? {}).filter(id => BUTTON_DOMAINS.includes(domain(id))).sort();
}

/** What a slider on `entity` may set (`SliderOf`), as its light or fan allows:
 *  the one it sets now is kept, so it can always be shown. */
export function sliderSets(entity: string | undefined, states: StatesLike | undefined, current?: string): Array<{ value: string; label: string }> {
  // What the entity can set (`sliderKinds`, over press.ts's predicates), and
  // the one set now kept in its place.
  const can = new Set(entity ? sliderKinds(entity, states?.[entity]).map(k => k.value) : []);
  return SLIDER_KINDS.filter(k => can.has(k.value) || k.value === current).map(k => ({ ...k }));
}

/** The decimals a panel value shows: a whole number 0–2, empty clears. */
export function digitsPatch(raw: string): { digits?: number } {
  const t = String(raw ?? '').trim();
  const v = Number(t);
  if (t === '' || !Number.isFinite(v)) return { digits: undefined };
  return { digits: Math.max(0, Math.min(2, Math.round(v))) };
}

/** What the workbench and Preview hand the panel card: the design, the chosen
 *  use's fill (none: a blank draws nothing; keys of blanks gone dropped), and
 *  the screen's height, so its rows are the screen's. The card is drawn the
 *  screen's width (`screen.width` px). */
export function panelBenchConfig(design: TileDesign, fill?: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return { type: PANEL_CARD_TYPE, design, fill: fill ? cleanFill(design, fill) : {}, height: screenOf(design).height };
}

/** The scale a panel is drawn at to fit `width` (and, when given, `height`)
 *  px: 1 when it fits, else what fits, down to the hundredth (never under one
 *  hundredth, which a 4000 px screen in a 388 px column does not reach). */
export function panelScale(screen: PanelScreen, width: number, height?: number): number {
  const fit = Math.min(1, width / screen.width, height === undefined ? 1 : height / screen.height);
  return Number.isFinite(fit) && fit > 0 ? Math.max(0.01, Math.floor(fit * 100 + 1e-9) / 100) : 1;
}

/** "62 %". */
export function scaleText(scale: number): string {
  return `${Math.round(scale * 100)} %`;
}

/** What a panel part's Reads lists, from every entity Home Assistant has: a
 *  Button what it can press (`BUTTON_DOMAINS`), a Stepper thermostats, a Slider
 *  the lights and fans that can do what it sets (`opts.of`, by `sliderSets`), a
 *  Switch what a toggle switches; each by its friendly name, else its id, in
 *  that order. `opts.current`, the entity read now, is always listed. Undefined
 *  for a part whose Reads is a device's readings (a value, a bar), as on a free
 *  tile. */
export function panelReads(type: string | undefined, states: StatesLike | undefined,
  opts: { of?: string; current?: string } = {}): DeviceSensor[] | undefined {
  const domains = type === 'button' ? BUTTON_DOMAINS : type === 'stepper' ? ['climate'] : type === 'slider' ? ['light', 'fan']
    : type === 'toggle' ? TOGGLE_ENTITY_DOMAINS : undefined;
  if (!domains) return undefined;
  const label = (id: string): string => {
    const n = states?.[id]?.attributes?.friendly_name;
    return typeof n === 'string' && n.trim() ? n : id;
  };
  const can = (id: string): boolean => type !== 'slider' || !opts.of || sliderSets(id, states).some(o => o.value === opts.of);
  return Object.keys(states ?? {}).filter(id => id === opts.current || (domains.includes(domain(id)) && can(id)))
    .map(id => ({ entityId: id, label: label(id), diagnostic: false, numeric: false }))
    .sort((a, b) => a.label.localeCompare(b.label) || (a.entityId < b.entityId ? -1 : 1));
}

/** Add from a device's parts on a panel: a reading as on a free tile (with its
 *  name when Add with name is ticked), and each control (`PANEL_PRESS_DOMAINS`)
 *  as its panel part (`panelEntityPart`) alone: a Button or a Stepper says its
 *  own name. */
export function panelFromItems(src: Addable, withName: boolean, design: TileDesign | undefined,
  caption: (e: AddableEntity) => string, states?: StatesLike): PaletteItem[] {
  return [
    ...fromDeviceItems(src.readings, withName, design, caption),
    ...src.switches.map((e): PaletteItem => ({ id: `entity:${e.entityId}`, label: e.label, group: 'sensor', node: panelEntityPart(e.entityId, states) })),
  ];
}

/** Why a button's Icon was refused: the validator's words. */
export const ICON_WHY = 'An icon must be an icon name such as mdi:lamp.';

/** A button's Icon as typed: an icon name, empty clears, anything else refused. */
export function iconNamePatch(raw: string): { ok: true; patch: { icon?: string } } | { ok: false; reason: string } {
  const t = String(raw ?? '').trim();
  if (!t) return { ok: true, patch: { icon: undefined } };
  return ICON_NAME.test(t) && t.length <= 64 ? { ok: true, patch: { icon: t } } : { ok: false, reason: ICON_WHY };
}

/** A slider pointed at `entity`: what it sets kept when the entity allows it,
 *  else the first the entity allows (`sliderKinds`); and, when it then no
 *  longer sets brightness, the Min and Max `node` has dropped in the same
 *  patch (only a brightness slider takes them). An entity that allows
 *  nothing keeps `of`, and the validator says why. */
export function sliderReadsPatch(entity: string, states: StatesLike | undefined, of: string | undefined, node?: DesignNode): Partial<DesignNode> {
  const sets = sliderKinds(entity, states?.[entity]).map(o => o.value);
  const next = of && sets.includes(of) ? of : sets[0] ?? of;
  const out: Partial<DesignNode> = { entity, of: next as DesignNode['of'] };
  if (next !== 'brightness' && node?.min !== undefined) out.min = undefined;
  if (next !== 'brightness' && node?.max !== undefined) out.max = undefined;
  return out;
}

/** What the status line says when an Effect turns Dim on hold off, and when
 *  Dim on hold clears an Effect: a button has one or the other. */
export const EFFECT_UNDIMS = 'Dim on hold is off: a button with an effect does not dim.';
export const DIM_CLEARS_EFFECT = 'Effect cleared: a button that dims on hold has no effect.';

/** A free button's Effect: `''` is None. On a button that dims on hold the
 *  effect turns that off in the same patch, with the line to say. */
export function effectPatch(node: DesignNode, effect: string): { patch: Partial<DesignNode>; say?: string } {
  if (!effect) return { patch: { effect: undefined } };
  return node.dim === true ? { patch: { effect, dim: undefined }, say: EFFECT_UNDIMS } : { patch: { effect } };
}

/** A free button's Dim on hold: on, it clears an effect in the same patch,
 *  with the line to say. */
export function dimPatch(node: DesignNode, on: boolean): { patch: Partial<DesignNode>; say?: string } {
  if (!on) return { patch: { dim: undefined } };
  return node.effect !== undefined ? { patch: { dim: true, effect: undefined }, say: DIM_CLEARS_EFFECT } : { patch: { dim: true } };
}

/** A slider's Sets changed to `of`: a Min or Max it had goes with a
 *  brightness slider, the only kind that takes them. */
export function setsPatch(node: DesignNode, of: string): Partial<DesignNode> {
  const out: Partial<DesignNode> = { of: of as DesignNode['of'] };
  if (of !== 'brightness' && node.min !== undefined) out.min = undefined;
  if (of !== 'brightness' && node.max !== undefined) out.max = undefined;
  return out;
}

/** A button pointed at `entity`: what only a light (dim, effect), a fan (cycle)
 *  or a script (data) takes is dropped when the new entity is not one; with
 *  `states`, also an effect the new light does not list and Dim on hold on a
 *  light that does not dim. Look stays. */
export function buttonReadsPatch(node: DesignNode, entity: string, states?: StatesLike): Partial<DesignNode> {
  const d = domain(entity);
  const out: Partial<DesignNode> = { entity };
  const st = states?.[entity];
  const effects: unknown = st?.attributes?.effect_list;
  const hasEffect = typeof node.effect === 'string' && Array.isArray(effects) && effects.includes(node.effect);
  if (node.dim !== undefined && (d !== 'light' || (states && !isDimmable(st)))) out.dim = undefined;
  if (node.effect !== undefined && (d !== 'light' || (states && !hasEffect))) out.effect = undefined;
  if (d !== 'fan' && node.cycle !== undefined) out.cycle = undefined;
  if (d !== 'script' && node.data !== undefined) out.data = undefined;
  return out;
}

/** Look is offered on a button that presses something, never on one that
 *  turns a page (`go`), where the validator refuses it. */
export function lookOffered(node: DesignNode | undefined): boolean {
  return !!node && node.type === 'button' && node.go === undefined;
}

/** Use on a display's line above the YAML for an invalid design: the first
 *  error in the designer's words; nothing for a valid one. */
export function displayErrorLine(design: TileDesign): string | undefined {
  const r = validateDesign(design);
  return 'errors' in r ? designErrorLine(r.errors) : undefined;
}

/** The Tile settings' heading on a panel. */
export const PANEL_HEADING = 'Panel';
/** Add from a device's second list on a panel: what its controls press. */
export const PANEL_CONTROLS_HEADING = 'Controls';

/** The full width of a panel's canvas: every part is placed in its 12 columns. */
export const PANEL_COLUMNS = CANVAS_COLUMNS;

/** Use on a display's lines. */
export const USE_ON_DISPLAY = 'Use on a display';
export const DISPLAY_PASTE = 'Paste it as the only card of a view of type Panel.';
export const DISPLAY_UNSAVED = 'Unsaved changes are included.';
export const DISPLAY_COPIED = 'Copied.';
export const DISPLAY_COPY_MANUAL = 'Copying was not allowed here. The text is selected: press Ctrl+C.';
export const PANEL_CHIP = 'Panel';

// ── a display's own panel (Design panel in the panel card's editor) ────────

/** The one use the designer holds while it edits a display's own panel. */
export const THIS_DISPLAY = 'This display';
/** The bar's button that writes the design and fill back to the display. */
export const APPLY = 'Apply';
export const APPLIED = 'Applied.';
export const SAVE_COPY = 'Save a copy to My panels';
export const APPLY_INVALID = 'This panel has errors, so it was not applied. Fix them first.';

/** The display's fill as the one use "This display" (a copy; a fill that is
 *  not a map is empty). */
export function displayUse(fill: unknown): Use {
  const f = typeof fill === 'object' && fill !== null && !Array.isArray(fill) ? { ...(fill as Record<string, unknown>) } : {};
  return { name: THIS_DISPLAY, fill: f as Use['fill'] };
}

/** Apply, when no editor took what it sent: nothing was applied. */
export const APPLY_UNREACHED = "The display's editor could not be reached, so nothing was applied.";

/** What Apply writes: the design and the fill as "This display" holds it (a
 *  copy) — keys of no blank included, which only the panel card's editor's
 *  Remove takes out; a blank removed in the designer has already taken its key
 *  from the use (`removeBlankInUses`) —, or why not: a design that does not
 *  validate is never applied. */
export function appliedPanel(design: TileDesign, fill: Readonly<Record<string, unknown>> | undefined):
  { ok: true; design: TileDesign; fill: Record<string, unknown> } | { ok: false; reason: string } {
  if ('errors' in validateDesign(design)) return { ok: false, reason: APPLY_INVALID };
  return { ok: true, design, fill: { ...(fill ?? {}) } };
}

/** A new record for My panels from the display's panel: named by the design
 *  (`unsaved`: "<name> (unsaved copy)", in the design too), its one use the
 *  display's fill under the panel's name. */
export function panelCopy(id: string, design: TileDesign, fill: Readonly<Record<string, unknown>> | undefined, updated: string, unsaved = false):
  { id: string; design: TileDesign; updated: string; kind: 'panel'; name: string; uses: Use[] } {
  const base = typeof design.name === 'string' && design.name.trim() ? design.name : 'Panel';
  const name = unsaved ? `${base} (unsaved copy)` : base;
  return { id, design: unsaved ? { ...design, name } : design, updated, kind: 'panel', name, uses: [{ name: base, fill: { ...(fill ?? {}) } as Use['fill'] }] };
}
