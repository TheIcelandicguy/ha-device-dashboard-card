/**
 * Drawing an expanded tile design. The expanded tree is already resolved for one
 * device, so this reads no entity state: everything shown is on the `DrawNode`.
 *
 * A design supplies strings and numbers, never CSS. Sizes and alignment map through
 * fixed tables to `dz-` classes, tokens through a fixed table to `var(--…)` names,
 * a custom colour only after `HEX_COLOR` passes it again here (`colorValue`),
 * and the numbers (gap, padding, grow, columns) are clamped again here and given
 * their units here. Design text only ever reaches the DOM through Lit's escaping.
 *
 * Every node's element carries `data-p` — the source node's path in the design
 * (`DrawNode.path`) — and the wrapper carries `data-d`, the device id (a free
 * tile's is `special:<index>`, its place in `special_tiles`), so the
 * designer can hit-test the preview by rectangle (the card's `designRects()`).
 * Only designed tiles draw through here; nothing else on the card has either.
 *
 * A house info part with `alert: true` gets `dz-info-warn` (its number above
 * zero) or `dz-info-clear` (zero) from `DrawNode.tone`; a part without a tone
 * gets neither, so its markup is as before.
 *
 * A canvas is two elements: `dz-canvas`, the size container that takes the
 * canvas's padding and background, and inside it `dz-cv-grid`, 12 columns of
 * square cells (each row `100cqw / 12` tall), which carries the canvas's
 * `data-p`, so its rectangle is the cells' own. Each part sits in a `dz-cv-item`
 * placed by `canvasPlacement` — whole numbers clamped here again, never the
 * design's text — and the part's element inside it keeps its own `data-p`. A
 * Per channel block is one item holding its repeats; the item has no `data-p`,
 * so the block's rectangles are its repeats', as anywhere else.
 */
import { html, nothing, type TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { live } from 'lit/directives/live.js';
import type { ChannelRole, DesignColor, DesignStyle, DesignToken } from '../types';
import type { DrawNode, Expanded } from './expand';
import { CANVAS_COLUMNS, CANVAS_EMPTY_ROWS, CANVAS_MAX_ROWS, HEX_COLOR, type DesignError } from './validate';
import { fanStops, kelvinStopIndex, kelvinStops, nextSetpoint } from './press';
import {
  brightnessInput, buttonCancel, buttonClick, buttonDown, buttonKey, buttonMove, buttonTouchMove, buttonUp, forgetSent, kelvinInput, noMenu, sliderGrip, stepperKey, stripInput,
  type ButtonInfo,
} from './gestures';

/**
 * What a design's controls do, implemented by the host that draws it (the main
 * card; the panel card). `render.ts` binds these and calls nothing itself; the
 * timing of a hold and a drag is `gestures.ts` over `press.ts`, so a host only
 * acts. Every member is given entity ids the design named or a fill filled in.
 */
export interface DesignActions {
  toggle(entityId: string): void;
  /** `role` is 'brightness' | 'cover' | 'climate'; `value` is in the role's own unit.
   *  A slider with `of: brightness` sends 'brightness'. */
  setValue(role: ChannelRole, entityId: string, value: number): void;
  press(entityId: string): void; // an input channel
  /** A button pressed (a tap, a click, Enter or Space): the host makes the call
   *  `buttonCall` gives for the entity's state, and may lay its `on` over the
   *  states as pending. `data`: a script button's own (`buttonCall` passes it). */
  tap(entityId: string, data?: Readonly<Record<string, string | number | boolean>>): void;
  /** A dimming button's hold began (true) or ended (false): the held look,
   *  passed back as `pending[entityId].held`. */
  hold(entityId: string, held: boolean): void;
  /** A brightness slider taken hold of by a pointer (true) or let go (false):
   *  while held, what it shows stays pending however long the thumb rests
   *  (`pendingGrip`). */
  grip(entityId: string, on: boolean): void;
  /** A dimming button's brightness, 1–100, from a drag or an arrow key: show it
   *  (pending), and call `light.turn_on` with `brightness_pct` when `send`
   *  (at most every `SEND_MS` while dragging or a key repeats; the last value
   *  always). */
  dim(entityId: string, pct: number, send: boolean): void;
  /** The warm–cool slider's kelvin (a multiple of 50 inside the light's own
   *  range, or one of its ends): show it, and call `light.turn_on` with
   *  `color_temp_kelvin` when `send`. */
  kelvin(entityId: string, kelvin: number, send: boolean): void;
  /** A stepper's − or +: the next setpoint, already on the thermostat's step
   *  and inside its range: show it, and call `climate.set_temperature` unless
   *  `send` is false (a key repeating, between sends). */
  setTemperature(entityId: string, temperature: number, send?: boolean): void;
  /** A panel's go button or More box: show that page (`back`: the main one).
   *  Calls nothing; a host that is not a panel does nothing. */
  go(page: string): void;
  /** A cycle button pressed: the fan's next speed (`cycleCall` over the
   *  states with what is pending laid over them). */
  cycle(entityId: string): void;
  /** An effect button pressed: `light.turn_on` with that `effect`. */
  effect(entityId: string, effect: string): void;
  /** The colour slider's hue, whole degrees 0–359: show it, and call
   *  `light.turn_on` with `hs_color` at that hue and the light's own
   *  saturation, or 100 when that is 0 or unknown (`hueData`), when `send`. */
  hue(entityId: string, hue: number, send: boolean): void;
  /** The saturation slider, 0–100: show it, and call `light.turn_on` with
   *  `hs_color` at the light's hue (0 when none) and that saturation
   *  (`satData`) when `send`. */
  saturation(entityId: string, pct: number, send: boolean): void;
  /** The white slider, 0–100: show it, and call `light.turn_on` with the
   *  colour kept and the white set (`whiteData`) when `send`. */
  white(entityId: string, pct: number, send: boolean): void;
  /** The speed slider, a whole percent on the fan's step: show it, and call
   *  `fan.set_percentage` when `send` (0 turns the fan off). `final`: the
   *  slider let go (its `change`). A host that answers `false` did not send
   *  (a 0 mid-drag on a fan whose device asks before turning off: it asks
   *  only when the slider is let go there), and the send is not counted. */
  speed(entityId: string, pct: number, send: boolean, final?: boolean): boolean | void;
}

// Fixed lookup tables: a design value picks a row, it is never pasted in.
const TOKEN_VAR: Record<DesignToken, string> = {
  accent: 'var(--sc-accent)', text: 'var(--sc-text-primary)', muted: 'var(--sc-text-muted)',
  surface: 'var(--sc-sensor-bg)', warn: 'var(--sc-offline-dot)', ok: 'var(--sc-online-color)',
};
/** An own key of a fixed table, never one inherited from Object.prototype. */
const has = (o: object, k: unknown): boolean => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
/** The CSS a design colour becomes: a token's palette variable, or a hex colour
 *  that passes `HEX_COLOR` again, lower-cased. Anything else is undefined, so it
 *  is never written: a design that skipped the validator still cannot reach CSS. */
export function colorValue(c: DesignColor | undefined): string | undefined {
  if (has(TOKEN_VAR, c)) return TOKEN_VAR[c as DesignToken];
  return typeof c === 'string' && HEX_COLOR.test(c) ? c.toLowerCase() : undefined;
}
export const WEIGHT_CLASS = { normal: 'dz-w-normal', medium: 'dz-w-medium', bold: 'dz-w-bold' } as const;
/** A toggle's shape; `switch` is today's toggle and adds nothing. */
export const SHAPE_CLASS = { switch: '', button: 'dz-t-button', pill: 'dz-t-pill' } as const;
/** A slider's track; absent is the browser's own slider. */
export const THICK_CLASS = { s: 'dz-th-s', m: 'dz-th-m', l: 'dz-th-l' } as const;
const SIZE_CLASS = { xs: 'dz-xs', s: 'dz-s', m: 'dz-m', l: 'dz-l', xl: 'dz-xl' } as const;
const ALIGN_CLASS = { start: 'dz-a-start', center: 'dz-a-center', end: 'dz-a-end', stretch: 'dz-a-stretch' } as const;
const JUSTIFY_CLASS = { start: 'dz-j-start', center: 'dz-j-center', end: 'dz-j-end', between: 'dz-j-between' } as const;
const ROLE_ICON: Record<string, [on: string, off: string]> = {
  state: ['mdi:toggle-switch', 'mdi:toggle-switch-off'], power: ['mdi:flash', 'mdi:flash'],
  energy: ['mdi:lightning-bolt', 'mdi:lightning-bolt'], brightness: ['mdi:lightbulb-on', 'mdi:lightbulb-outline'],
  cover: ['mdi:window-shutter-open', 'mdi:window-shutter'], climate: ['mdi:thermostat', 'mdi:thermostat'],
  input: ['mdi:gesture-tap-button', 'mdi:gesture-tap-button'], battery: ['mdi:battery', 'mdi:battery'],
  signal: ['mdi:wifi', 'mdi:wifi'], online: ['mdi:lan-connect', 'mdi:lan-disconnect'],
  update: ['mdi:update', 'mdi:update'], temperature: ['mdi:thermometer', 'mdi:thermometer'],
  humidity: ['mdi:water-percent', 'mdi:water-percent'],
};
/** A fixed-entity icon: `ha-state-icon` needs `hass`, which the existing tiles never pass in. */
const GENERIC_ICON = 'mdi:information-outline';

const clamp = (n: unknown, lo: number, hi: number, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
/** A whole number in lo–hi: rounded, clamped, and `lo` for anything not a finite number. */
const whole = (n: unknown, lo: number, hi: number): number => Math.round(clamp(n, lo, hi, lo));

/** Where a part sits on the canvas grid, as `grid-column` / `grid-row`. Read
 *  from `at` again here: rounded, clamped into the 12 columns and 48 rows (a
 *  size to what is left after its start), and 1 for anything not a number. */
export function canvasPlacement(at: unknown): { 'grid-column': string; 'grid-row': string } {
  const a = (typeof at === 'object' && at !== null ? at : {}) as Record<string, unknown>;
  const x = whole(a.x, 1, CANVAS_COLUMNS);
  const y = whole(a.y, 1, CANVAS_MAX_ROWS);
  const w = whole(a.w, 1, CANVAS_COLUMNS - x + 1);
  const h = whole(a.h, 1, CANVAS_MAX_ROWS - y + 1);
  return { 'grid-column': `${x} / span ${w}`, 'grid-row': `${y} / span ${h}` };
}

/** A canvas's height in rows, a whole number from 4 to 48. */
export function canvasRows(rows: unknown): number {
  return whole(rows, CANVAS_EMPTY_ROWS, CANVAS_MAX_ROWS);
}

/** The class a placed part's item gets, per kind of part: a fixed table. A
 *  container on a canvas is a `dz-cv-box`, a Per channel block a `dz-cv-each`,
 *  a list block a `dz-cv-list`. */
const CV_CLASS: Record<Exclude<DrawNode['type'], 'canvas'>, string> = {
  row: 'dz-cv-box', column: 'dz-cv-box', grid: 'dz-cv-box', text: 'dz-cv-text', icon: 'dz-cv-icon',
  value: 'dz-cv-value', bar: 'dz-cv-bar', badge: 'dz-cv-badge', toggle: 'dz-cv-toggle', slider: 'dz-cv-slider',
  spacer: 'dz-cv-spacer', button: 'dz-cv-button', stepper: 'dz-cv-stepper',
};

/** Fill fraction of a bar, 0–1; an unreadable value is empty. */
export function barFraction(value: number | undefined, min = 0, max = 100): number {
  if (value === undefined || !Number.isFinite(value) || !(max > min)) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** Layout and colour from a node's style, as numbers with units added here.
 *  `m` starts with what the renderer itself computed (a slider's fill). */
function boxStyle(s: DesignStyle, n: DrawNode, m: Record<string, string> = {}) {
  if (s.gap !== undefined) m.gap = `${clamp(s.gap, 0, 32, 0)}px`;
  if (s.padding !== undefined) m.padding = `${clamp(s.padding, 0, 32, 0)}px`;
  if (s.grow !== undefined) m['flex-grow'] = String(clamp(s.grow, 0, 4, 0));
  const color = colorValue(s.color);
  if (color) m.color = color;
  const background = colorValue(s.background);
  if (background) m.background = background;
  if (n.type === 'grid') m['grid-template-columns'] = `repeat(${Math.round(clamp(n.columns, 1, 6, 1))}, minmax(0, 1fr))`;
  return styleMap(m);
}

/** The size / weight / align / justify classes a style maps to, through the fixed tables. */
function styleClasses(s: DesignStyle, out: string[]): string[] {
  if (s.size && SIZE_CLASS[s.size]) out.push(SIZE_CLASS[s.size]);
  if (has(WEIGHT_CLASS, s.weight)) out.push(WEIGHT_CLASS[s.weight!]);
  if (s.align && ALIGN_CLASS[s.align]) out.push(ALIGN_CLASS[s.align]);
  if (s.justify && JUSTIFY_CLASS[s.justify]) out.push(JUSTIFY_CLASS[s.justify]);
  return out;
}

/** A house info part's tone (`alert: true`): a fixed table, as the others. */
const TONE_CLASS = { warn: 'dz-info-warn', clear: 'dz-info-clear' } as const;

function classes(n: DrawNode, extra: string): string {
  const out = styleClasses(n.style, ['dz-' + n.type, extra]);
  if (n.reading && !n.reading.available) out.push('dz-unavailable');
  if (has(TONE_CLASS, n.tone)) out.push(TONE_CLASS[n.tone as keyof typeof TONE_CLASS]);
  return out.filter(Boolean).join(' ');
}

/** Only controls stop events, so a tap on the design's text still opens the detail sheet.
 *  The wrapper is what its row lays out, so a control's `grow` goes on it too: on the
 *  control alone it never reached the row, and a slider kept its browser width. */
const stop = (e: Event) => e.stopPropagation();
const control = (n: DrawNode, inner: TemplateResult) => html`<span class="dz-ctl"
  style=${n.style.grow === undefined ? nothing : `flex-grow:${clamp(n.style.grow, 0, 4, 0)}`}
  @pointerdown=${stop} @pointerup=${stop} @click=${stop} @keydown=${stop}>${inner}</span>`;
/** A named slider's wrapper: the control's own, with its caption drawn over the
 *  control's top inline-start corner — the inline-end one (`dz-cap-end`) while
 *  the thumb is in the first third (`at` below 1/3), so the two never meet. The
 *  caption is hidden from a screen reader (the slider is named by the name and
 *  says its value) and takes no pointer events, so a press on it reaches the
 *  slider. Its text is only ever Lit's: it follows a drag because the drag is
 *  pending (`DesignActions`), and a pending value redraws. A slider without a
 *  name goes through `control`, its markup as it was. */
const captioned = (n: DrawNode, inner: TemplateResult, cap: string, at: number) => html`<span class="dz-ctl dz-named"
  style=${n.style.grow === undefined ? nothing : `flex-grow:${clamp(n.style.grow, 0, 4, 0)}`}
  @pointerdown=${stop} @pointerup=${stop} @click=${stop} @keydown=${stop}>${inner}<span class=${at < 1 / 3 ? 'dz-cap dz-cap-end' : 'dz-cap'} aria-hidden="true">${cap}</span></span>`;
const sliderBox = (n: DrawNode, inner: TemplateResult, at: number) => n.caption === undefined ? control(n, inner) : captioned(n, inner, n.caption, at);

function valueText(n: DrawNode): string {
  const r = n.reading;
  if (!r || !r.available) return '—';
  if (n.unit !== undefined && r.value !== undefined) return `${Number(r.value.toFixed(2))} ${n.unit}`;
  return r.text;
}

/** A slider with no `min` / `max` of its own: a thermostat's own range and step
 *  (`min_temp` / `max_temp` / `target_temp_step`), else 4–30 °C in 0.5 steps — the
 *  normal thermostat tile's fallbacks; brightness and cover positions 0–100 in 1s. */
export function sliderRange(n: Pick<DrawNode, 'role' | 'min' | 'max' | 'reading'>): { lo: number; hi: number; step: number } {
  const climate = n.role === 'climate';
  const step = climate ? (n.reading?.step ?? 0.5) : 1;
  const lo = n.min ?? (climate ? (n.reading?.min ?? 4) : 0);
  let hi = n.max ?? (climate ? (n.reading?.max ?? 30) : 100);
  // A design min above the entity's own max: keep the slider usable rather than inverted.
  if (!(hi > lo)) hi = lo + step;
  return { lo, hi, step };
}

/** A toggle. A `button` shape is the same element with one more class (its glyph is
 *  CSS); a `pill` has its own template, since it holds a word, so a toggle without a
 *  shape keeps its markup exactly. An `input` toggle shaped `button` or `pill` is momentary: never on. */
function drawToggle(n: DrawNode, a: DesignActions): TemplateResult {
  const shape = has(SHAPE_CLASS, n.shape) ? SHAPE_CLASS[n.shape as keyof typeof SHAPE_CLASS] : '';
  const on = n.reading?.on === true && !(shape && n.role === 'input');
  const off = !n.reading?.available || !n.entityId;
  const id = n.entityId ?? '';
  const label = n.label ?? n.role ?? 'toggle';
  const click = n.role === 'input' ? () => a.press(id) : () => a.toggle(id);
  const cls = classes(n, 'dz-toggle' + (shape ? ' ' + shape : '') + (on ? ' dz-on' : ''));
  if (shape === SHAPE_CLASS.pill) {
    return control(n, html`<button class=${cls} style=${boxStyle(n.style, n)} data-p=${n.path} role="switch"
      aria-checked=${on ? 'true' : 'false'} aria-label=${label} ?disabled=${off} @click=${off ? nothing : click}>${n.text}</button>`);
  }
  return control(n, off
    ? html`<button class="${cls}" style=${boxStyle(n.style, n)} data-p=${n.path}
        role="switch" aria-checked=${on ? 'true' : 'false'} aria-label=${label} disabled></button>`
    : html`<button class="${cls}" style=${boxStyle(n.style, n)} data-p=${n.path}
        role="switch" aria-checked=${on ? 'true' : 'false'} aria-label=${label} @click=${click}></button>`);
}

function drawSlider(n: DrawNode, a: DesignActions): TemplateResult {
  if (n.of === 'color_temp') return drawKelvin(n, a);
  if (n.of === 'hue' || n.of === 'saturation' || n.of === 'white' || n.of === 'speed') return drawStrip(n, a);
  const role = n.role;
  const { lo, hi, step } = sliderRange(n);
  const val = clamp(n.reading?.value, lo, hi, lo);
  const id = n.entityId ?? '';
  const known = role === 'brightness' || role === 'cover' || role === 'climate';
  // A thickness draws its own track, filled to `--dz-f` (computed here, and kept up
  // with a drag); without one the browser's slider is left exactly as it was.
  const thick = has(THICK_CLASS, n.thickness) ? THICK_CLASS[n.thickness as keyof typeof THICK_CLASS] : '';
  const cls = classes(n, 'dz-slider' + (n.orientation === 'vertical' ? ' dz-vert' : '') + (thick ? ' dz-th ' + thick : ''));
  const label = n.label ?? role ?? 'slider';
  const off = !n.reading?.available || !n.entityId || !known;
  const pct = (v: number) => `${Math.round(((v - lo) / (hi - lo)) * 1000) / 10}%`;
  const style = boxStyle(n.style, n, thick ? { '--dz-f': pct(val) } : {});
  // A panel's or free tile's brightness (`of: brightness`) is pending while it is
  // dragged, so the fill, the caption and the thumb follow the drag by redrawing;
  // held (`sliderGrip`), it stays however long the thumb rests, and it is sent
  // once on release, by keys at most every `SEND_MS` (`brightnessInput`). Its
  // thumb is `live`, so a value set back (a call refused) is drawn again even
  // when the render before had the same one. A device tile's slider sends on
  // `change` alone, as before, and writes its fill itself while it is dragged:
  // `styleMap` writes only the values that changed since its last render, so a
  // render with the value it had leaves what was written here (a call refused
  // leaves fill and thumb where the drag let go, until the state changes).
  const own = n.of === 'brightness';
  const fill = thick && !own ? (e: Event) => {
    const el = e.target as HTMLInputElement;
    el.style.setProperty('--dz-f', pct(clamp(Number(el.value), lo, hi, lo)));
  } : undefined;
  const input = own ? (e: Event) => brightnessInput(e, id, a, false) : fill ?? nothing;
  const change = (e: Event) => {
    if (own) { brightnessInput(e, id, a, true); return; }
    const v = Number((e.target as HTMLInputElement).value);
    if (!Number.isFinite(v)) return;
    if (role) a.setValue(role as ChannelRole, id, v);
  };
  const value = own ? live(String(val)) : String(val);
  return sliderBox(n, off
    ? html`<input type="range" class=${cls} style=${style} data-p=${n.path} min=${lo} max=${hi}
        step=${step} .value=${value} aria-label=${label} disabled>`
    : html`<input type="range" class=${cls} style=${style} data-p=${n.path} min=${lo} max=${hi}
        step=${step} .value=${value} aria-label=${label} @pointerdown=${own ? (e: PointerEvent) => sliderGrip(e, id, a) : nothing}
        @input=${input} @change=${change}>`, (val - lo) / (hi - lo));
}

/** The warm–cool strip: a range input over the light's own kelvin range, its
 *  track the white scale; no knob while the light is off or in a colour. Its
 *  value is a stop's index (`kelvinStops`: the range's ends and every multiple
 *  of 50 between), so it steps on the 50s whatever the light's range and both
 *  ends can be set; `aria-valuetext` says the kelvin. Native, so arrow keys,
 *  Home, End and a screen reader work as on any slider. */
function drawKelvin(n: DrawNode, a: DesignActions): TemplateResult {
  const lo = clamp(n.min, 1000, 12000, 2000);
  const hi = Math.max(lo + 50, clamp(n.max, 1000, 12000, 6500));
  const range: [number, number] = [lo, hi];
  const stops = kelvinStops(range);
  const k = n.reading?.value;
  const id = n.entityId ?? '';
  const off = !n.reading?.available || !n.entityId;
  const cls = classes(n, 'dz-kelvin' + (k === undefined ? ' dz-k-none' : ''));
  const val = String(k === undefined ? 0 : kelvinStopIndex(k, stops));
  return sliderBox(n, off
    ? html`<input type="range" class=${cls} style=${boxStyle(n.style, n)} data-p=${n.path} min="0" max=${stops.length - 1} step="1"
        .value=${val} aria-label=${n.label ?? 'kelvin'} aria-valuetext=${n.reading?.text || '—'} disabled>`
    : html`<input type="range" class=${cls} style=${boxStyle(n.style, n)} data-p=${n.path} min="0" max=${stops.length - 1} step="1"
        .value=${val} aria-label=${n.label ?? 'kelvin'} aria-valuetext=${n.reading?.text || '—'} @pointerdown=${forgetSent} @focus=${forgetSent}
        @input=${(e: Event) => kelvinInput(e, id, range, a, false)} @change=${(e: Event) => kelvinInput(e, id, range, a, true)}>`,
    k === undefined ? 1 : Number(val) / Math.max(1, stops.length - 1));
}

/** The colour, saturation, white and speed strips: a range input with the warm–cool
 *  strip's look and its track drawn for what it sets (a rainbow, white to the
 *  light's hue — `--dz-hue` —, black to white, off to full). Colour is 0–359
 *  degrees, saturation and white 0–100 %, a speed a stop's index
 *  over `fanStops` of the fan's step (so 33.33 steps send 33, 67, 100);
 *  `aria-valuetext` says the degrees or the percent. Disabled while the entity is
 *  gone, and a white strip on a light with no white channel, a colour or
 *  saturation strip on one with no colour. */
function drawStrip(n: DrawNode, a: DesignActions): TemplateResult {
  const kind = n.of as 'hue' | 'saturation' | 'white' | 'speed';
  const id = n.entityId ?? '';
  const off = !n.reading?.available || !n.entityId;
  const stops = kind === 'speed' ? fanStops(n.step ?? 1) : undefined;
  const max = stops ? stops.length - 1 : kind === 'hue' ? 359 : 100;
  const v = clamp(n.reading?.value, 0, kind === 'hue' ? 359 : 100, 0);
  const val = String(stops ? kelvinStopIndex(v, stops) : Math.round(v));
  const cls = classes(n, 'dz-kelvin dz-' + kind);
  const label = n.label ?? kind;
  const style = kind === 'saturation' ? boxStyle(n.style, n, { '--dz-hue': String(Math.round(clamp(n.hue, 0, 359, 0))) }) : boxStyle(n.style, n);
  return sliderBox(n, off
    ? html`<input type="range" class=${cls} style=${style} data-p=${n.path} min="0" max=${max} step="1"
        .value=${val} aria-label=${label} aria-valuetext=${n.reading?.text || '—'} disabled>`
    : html`<input type="range" class=${cls} style=${style} data-p=${n.path} min="0" max=${max} step="1"
        .value=${val} aria-label=${label} aria-valuetext=${n.reading?.text || '—'} @pointerdown=${forgetSent} @focus=${forgetSent}
        @input=${(e: Event) => stripInput(e, id, kind, stops, a, false)} @change=${(e: Event) => stripInput(e, id, kind, stops, a, true)}>`,
    Number(val) / Math.max(1, max));
}

/** A button: icon, name and word, pressed by a click, a tap, Enter or Space.
 *  A scene has no pressed state; a dimming one draws its brightness as a fill
 *  (`--dz-fill`) and takes a hold-and-drag and arrow keys. Grey and disabled
 *  while its entity is gone. */
function drawButton(n: DrawNode, a: DesignActions, cells = 0): TemplateResult {
  const id = n.entityId ?? '';
  const off = !n.reading?.available;
  const on = !off && n.reading?.on === true;
  // A go button turns the page, an effect button sets its effect; any other is a tap.
  const go = n.go, effect = n.effect;
  const sd = n.scriptData;
  const act = go !== undefined ? () => a.go(go) : effect !== undefined ? () => a.effect(id, effect)
    : n.cycle ? () => a.cycle(id) : sd ? () => a.tap(id, sd) : undefined;
  const info: ButtonInfo = { entityId: id, dim: n.dim === true, on, pct: n.reading?.value ?? 0, ...(act ? { act } : {}) };
  const cls = classes(n, 'dz-btn' + (n.look === 'heat' ? ' dz-heat' : '') + (on ? ' dz-on' : '')
    + (n.dim ? ' dz-dim' : '') + (n.held ? ' dz-held' : '') + (id.startsWith('scene.') ? ' dz-scene' : '')
    + (n.go !== undefined ? ' dz-go' : '') + (n.momentary ? ' dz-script' : '') + (n.more ? ' dz-has-more' : ''));
  const fill: Record<string, string> = n.dim ? { '--dz-fill': `${on ? clamp(n.reading?.value, 0, 100, 0) : 0}%` } : {};
  const btn = html`<button class=${cls} style=${boxStyle(n.style, n, fill)} data-p=${n.path}
    aria-pressed=${n.reading?.on === undefined ? nothing : on ? 'true' : 'false'} aria-description=${n.hint ?? nothing} aria-label=${n.cycle ? `${n.name}, ${n.word ?? ''}` : nothing} ?disabled=${off}
    @pointerdown=${off ? nothing : (e: PointerEvent) => buttonDown(e, info, a)} @pointermove=${buttonMove}
    @pointerup=${buttonUp} @pointercancel=${buttonCancel} @lostpointercapture=${buttonCancel}
    @touchmove=${buttonTouchMove} @contextmenu=${n.dim ? noMenu : nothing}
    @click=${(e: MouseEvent) => buttonClick(e, id, a, act)}
    @keydown=${n.dim ? (e: KeyboardEvent) => buttonKey(e, info, a) : nothing}><ha-icon class="dz-btn-icon" aria-hidden="true" .icon=${n.iconName}></ha-icon><span class="dz-btn-name">${n.name}</span>${
    n.word !== undefined ? html`<span class="dz-btn-word">${n.word}</span>` : nothing}</button>`;
  return n.more ? html`${btn}${drawMore(n.more, a, cells)}` : btn;
}

/**
 * The More box: a button of its own after the tile's (one cannot hold the
 * other), in the box's top inline-end corner, opening `page`. A square of
 * min(44px, 34cqmin) — a third of the box's shorter side, so 36.7 px on a
 * 108 × 110 cell and 44 px from a 130 px side, never more — drawn by
 * `.dz-more`. `cells` is the width in cells of a part placed on a canvas,
 * whose item pads its box by 8 % of a cell: the margin, 8 % of the item's
 * width over its cells, puts the box on the tile's own corner. In a list
 * cell there is no padding. Pressed as a button is (on the pointer's release
 * within the slop, Enter or Space); a press on it is never the tile's.
 */
function drawMore(more: { page: string; label: string }, a: DesignActions, cells: number): TemplateResult {
  const act = () => a.go(more.page);
  const info: ButtonInfo = { entityId: '', dim: false, on: false, pct: 0, act };
  const w = Math.round(clamp(cells, 0, CANVAS_COLUMNS, 0));
  return html`<button class="dz-more" style=${styleMap(w ? { margin: `calc(8% / ${w})` } : {})} aria-label=${more.label}
    @pointerdown=${(e: PointerEvent) => buttonDown(e, info, a)} @pointermove=${buttonMove} @pointerup=${buttonUp}
    @pointercancel=${buttonCancel} @lostpointercapture=${buttonCancel} @contextmenu=${noMenu}
    @click=${(e: MouseEvent) => buttonClick(e, '', a, act)}><ha-icon aria-hidden="true" .icon=${'mdi:dots-horizontal'}></ha-icon></button>`;
}

/** A thermostat's setpoint between − and +, the room's temperature beside its
 *  name; arrow keys on either button step it too. The next values are worked
 *  out here from what the node carries (`nextSetpoint`), so two quick presses
 *  step from the value drawn. */
function drawStepper(n: DrawNode, a: DesignActions): TemplateResult {
  const id = n.entityId ?? '';
  const off = !n.reading?.available;
  const t = n.reading?.value;
  const r = { min: n.min, max: n.max, step: n.step };
  const up = t !== undefined ? nextSetpoint(t, 1, r) : 0;
  const down = t !== undefined ? nextSetpoint(t, -1, r) : 0;
  const [lower, raise] = n.stepLabels ?? ['Lower', 'Raise'];
  const key = (e: KeyboardEvent) => stepperKey(e, id, up, down, a);
  // Each of − and + presses as a button does: on the pointer's release (a slow
  // press on a phone sends no click), the click after it not again, a click
  // with no pointer (Enter, Space) itself.
  const lowerAct = () => a.setTemperature(id, down);
  const raiseAct = () => a.setTemperature(id, up);
  const lowerInfo: ButtonInfo = { entityId: id, dim: false, on: false, pct: 0, act: lowerAct };
  const raiseInfo: ButtonInfo = { entityId: id, dim: false, on: false, pct: 0, act: raiseAct };
  return html`<div class=${classes(n, 'dz-heat' + (n.reading?.on ? ' dz-on' : ''))} style=${boxStyle(n.style, n)} data-p=${n.path}
    role="group" aria-label=${n.label ?? n.name ?? id}><ha-icon class="dz-btn-icon" aria-hidden="true" .icon=${n.iconName}></ha-icon><span class="dz-btn-name">${n.name}</span><span class="dz-step-now">${n.word ?? ''}</span><button class="dz-step-btn" aria-label=${lower} ?disabled=${off}
    @pointerdown=${off ? nothing : (e: PointerEvent) => buttonDown(e, lowerInfo, a)} @pointermove=${buttonMove} @pointerup=${buttonUp}
    @pointercancel=${buttonCancel} @lostpointercapture=${buttonCancel}
    @click=${off ? nothing : (e: MouseEvent) => buttonClick(e, id, a, lowerAct)} @keydown=${off ? nothing : key}>−</button><span class="dz-step-val" aria-live="polite">${n.reading?.text ?? '–'}</span><button class="dz-step-btn" aria-label=${raise} ?disabled=${off}
    @pointerdown=${off ? nothing : (e: PointerEvent) => buttonDown(e, raiseInfo, a)} @pointermove=${buttonMove} @pointerup=${buttonUp}
    @pointercancel=${buttonCancel} @lostpointercapture=${buttonCancel}
    @click=${off ? nothing : (e: MouseEvent) => buttonClick(e, id, a, raiseAct)} @keydown=${off ? nothing : key}>+</button></div>`;
}

/** The icon a role shows: its off icon when the reading is off, else its on icon. */
function roleIcon(n: DrawNode): string {
  const pair = n.role ? ROLE_ICON[n.role] : undefined;
  return pair ? (n.reading?.on === false ? pair[1] : pair[0]) : GENERIC_ICON;
}

/** A value with `icon`: the role's icon inside the value's element, before the text.
 *  Its own template, so a value without one keeps its markup exactly. Decorative —
 *  the accessible name is the text, as before. */
function drawValueWithIcon(n: DrawNode): TemplateResult {
  return html`<span class=${classes(n, 'dz-value')} style=${boxStyle(n.style, n)} data-p=${n.path}><ha-icon class="dz-icon dz-value-icon" aria-hidden="true" .icon=${roleIcon(n)}></ha-icon>${valueText(n)}</span>`;
}

function drawIcon(n: DrawNode): TemplateResult {
  const icon = roleIcon(n);
  // Decorative: the state it shows is the toggle's or the text's to announce.
  return html`<ha-icon class="${classes(n, 'dz-icon')}" style=${boxStyle(n.style, n)} data-p=${n.path} aria-hidden="true" .icon=${icon}></ha-icon>`;
}

function drawBar(n: DrawNode): TemplateResult {
  const r = n.reading;
  const v = r?.available ? r.value : undefined;
  const f = barFraction(v, n.min, n.max);
  const vert = n.orientation === 'vertical';
  const fill = styleMap(vert ? { height: `${f * 100}%` } : { width: `${f * 100}%` });
  // Named after the entity, valued in the reading's own unit; an unreadable one has no value.
  return html`<div class="${classes(n, 'dz-bar' + (vert ? ' dz-vert' : ''))}" style=${boxStyle(n.style, n)} data-p=${n.path}
    role="progressbar" aria-label=${n.label ?? n.role ?? 'bar'} aria-valuemin=${n.min ?? 0} aria-valuemax=${n.max ?? 100}
    aria-valuenow=${v ?? nothing} aria-valuetext=${r?.text ?? '—'}><div class="dz-bar-fill" style=${fill}></div></div>`;
}

/** One part on a canvas: an item placed on the grid, the part filling it. */
function drawPlaced(n: DrawNode, a: DesignActions): TemplateResult {
  if (n.list) return drawList(n, a);
  const kind = n.perChannel ? 'dz-cv-each' : has(CV_CLASS, n.type) ? CV_CLASS[n.type as keyof typeof CV_CLASS] : '';
  // A vertical slider's control runs the box's height instead of its width.
  const strip = n.of === 'color_temp' || n.of === 'hue' || n.of === 'saturation' || n.of === 'white' || n.of === 'speed';
  const vert = n.type === 'slider' && n.orientation === 'vertical' ? ' dz-cv-vert' : strip ? ' dz-cv-kelvin' : '';
  return html`<div class="dz-cv-item ${kind}${vert}" style=${styleMap(canvasPlacement(n.at))}>${n.perChannel
    ? (n.children ?? []).map((c) => drawNode(c, a)) : n.more ? drawButton(n, a, n.at?.w) : drawNode(n, a)}</div>`;
}

/** A list block on a canvas: one item placed on the grid, an even grid of
 *  `columns` inside it, one cell (a size container) per item holding that
 *  item's parts. An empty list is the empty box. The item carries the block's
 *  `data-p`, so an empty one can still be found. */
function drawList(n: DrawNode, a: DesignActions): TemplateResult {
  const kids = n.children ?? [];
  const cols = Math.round(clamp(n.columns, 1, 6, 1));
  const rows = Math.max(1, Math.ceil(kids.length / cols));
  const grid = { ...canvasPlacement(n.at), 'grid-template-columns': `repeat(${cols}, minmax(0, 1fr))`, 'grid-template-rows': `repeat(${rows}, minmax(0, 1fr))` };
  return html`<div class="dz-cv-item dz-cv-list" style=${boxStyle(n.style, n, grid)} data-p=${n.path}>${
    kids.map((c) => html`<div class="dz-cv-cell">${(c.children ?? []).map((k) => drawNode(k, a))}</div>`)}</div>`;
}

function drawCanvas(n: DrawNode, a: DesignActions): TemplateResult {
  // A panel's rows fill the box it is given; a tile's are square, 100cqw / 12.
  const rows = styleMap({ 'grid-template-rows': n.fit
    ? `repeat(${canvasRows(n.rows)}, minmax(0, 1fr))` : `repeat(${canvasRows(n.rows)}, calc(100cqw / ${CANVAS_COLUMNS}))` });
  return html`<div class=${classes(n, n.fit ? 'dz-cv-fit' : '')} style=${boxStyle(n.style, n)}><div class="dz-cv-grid" style=${rows} data-p=${n.path}>${
    (n.children ?? []).map((c) => drawPlaced(c, a))}</div></div>`;
}

function drawNode(n: DrawNode, a: DesignActions): TemplateResult {
  switch (n.type) {
    case 'canvas': return drawCanvas(n, a);
    case 'row': case 'column': case 'grid':
      return html`<div class=${classes(n, 'dz-box')} style=${boxStyle(n.style, n)} data-p=${n.path}>${(n.children ?? []).map((c) => drawNode(c, a))}</div>`;
    case 'text': return html`<span class=${classes(n, 'dz-text')} style=${boxStyle(n.style, n)} data-p=${n.path}>${n.text}</span>`;
    case 'value': if (n.icon) return drawValueWithIcon(n);
      // A panel's number: a unit after a space drawn smaller ("1213 W").
      if (n.split?.small) return html`<span class=${classes(n, 'dz-value')} style=${boxStyle(n.style, n)} data-p=${n.path}>${n.split.num}<span class="dz-unit-sm">${n.split.unit}</span></span>`;
      return html`<span class=${classes(n, 'dz-value')} style=${boxStyle(n.style, n)} data-p=${n.path}>${valueText(n)}</span>`;
    case 'badge': return html`<span class=${classes(n, 'dz-badge')} style=${boxStyle(n.style, n)} data-p=${n.path}>${n.text}</span>`;
    case 'spacer': return html`<span class=${classes(n, 'dz-spacer')} style=${boxStyle(n.style, n)} data-p=${n.path}></span>`;
    case 'icon': return drawIcon(n);
    case 'bar': return drawBar(n);
    case 'toggle': return drawToggle(n, a);
    case 'slider': return drawSlider(n, a);
    case 'button': return drawButton(n, a);
    case 'stepper': return drawStepper(n, a);
    default: return html`${nothing}`;
  }
}

export function renderDesign(expanded: Expanded, actions: DesignActions, deviceId = ''): TemplateResult {
  if (expanded.root === null) return nothing as unknown as TemplateResult;
  const wrap = { type: 'column', style: expanded.tileStyle, path: '' } as DrawNode;
  // A state's tile-level size / align / justify reach the wrapper as classes, the
  // same mapping a container gets; box styles go through boxStyle as before.
  const cls = styleClasses(expanded.tileStyle, ['dz-root', expanded.root.fit ? 'dz-fit' : '']).filter(Boolean).join(' ');
  return html`<div class=${cls} style=${boxStyle(wrap.style, wrap)} data-d=${deviceId}>${drawNode(expanded.root, actions)}</div>`;
}

/** The error tile: which device, which design, and the first few errors. */
export function renderDesignError(designId: string, errors: DesignError[], deviceName = ''): TemplateResult {
  const shown = errors.slice(0, 3);
  const more = errors.length - shown.length;
  return html`<div class="dz-error" role="alert"><div class="dz-error-name">${deviceName}</div><strong>${designId}</strong>
    ${shown.map((e) => html`<div>${e.path}: ${e.message}</div>`)}
    ${more > 0 ? html`<div>+${more} more</div>` : nothing}</div>`;
}
