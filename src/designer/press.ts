/**
 * The numbers behind a free tile's or a panel's acting parts — a `button`, the
 * warm–cool, colour, saturation, white and speed sliders (`slider` with `of:
 * color_temp`, `hue`, `saturation`, `white`, `speed`) and a `stepper` — and the
 * press, hold and drag a dimming button is worked by. Pure: no DOM, no timers,
 * no `hass`. `src/designer/gestures.ts` feeds it pointer events, `expand.ts`
 * reads entities through it, and a host (the main card for a free tile, the
 * panel card for a panel) asks it which call a press makes (`buttonCall`) and
 * whether Home Assistant has answered a value it laid over the states
 * (`pendingSettled`).
 *
 * Ported from the room panel of #89 (the hold, the slop, the send rate, the
 * pending window, the drag scale, the kelvin and setpoint rules), so a panel
 * drawn by the engine answers a finger as that panel did.
 */

/** How long a finger rests on a dimming button before a drag dims it. */
export const HOLD_MS = 400;
/** A press that wandered this far before the hold was not a tap. */
export const SLOP_PX = 14;
/** At most one brightness or kelvin call per this many ms while dragging. */
export const SEND_MS = 200;
/** How long a press's own answer stands in for a state that has not arrived. */
export const PENDING_MS = 4000;
/** The warm–cool slider sets kelvin to the nearest this many. */
export const KELVIN_STEP = 50;
/** Arrow keys on a dimming button move brightness this many percent. */
export const DIM_KEY_STEP = 10;
/** A thermostat's step when it reports none. */
export const SETPOINT_STEP = 0.5;
/** A dimming button at least this many times as wide as it is high dims by a
 *  drag sideways; any other, up and down. The fill's CSS uses the same ratio
 *  (`min-aspect-ratio:2/1` in `src/styles/designer.ts`). */
export const DIM_SIDEWAYS_RATIO = 2;
/** A slider held (pointer down, no `change` yet) keeps its pending value this
 *  long at most: a safety net for a release the page never saw. */
export const GRIP_MS = 60000;
/** How long the mark of a press that acted on its release is kept, at most,
 *  for its click. Only an upper bound for forgetting it: the rule is
 *  `ghostClick`'s, and a click that never comes (Android sends none after a
 *  long touch) is forgotten at the next press anyway. */
export const GHOST_CLICK_MS = 1000;

/** Whether a click is the ghost of a press that acted on its release at
 *  `lastAct`: that press's own click, landing on what is drawn there now (a
 *  page turned, a prompt opened). It is the first pointer click (`detail` not
 *  0) after the release with no pointer pressed since (`pressedSince`), within
 *  `GHOST_CLICK_MS`; a click after a new press is a person's tap, however soon,
 *  and a keyboard or scripted click never is a ghost. */
export function ghostClick(detail: number, now: number, lastAct: number, pressedSince: boolean): boolean {
  return detail !== 0 && !pressedSince && now - lastAct >= 0 && now - lastAct < GHOST_CLICK_MS;
}

type StateLike = { state: string; attributes: Record<string, any> };
type StatesLike = Readonly<Record<string, StateLike | undefined>>;

/** What a host lays over an entity's state until Home Assistant answers (or
 *  `PENDING_MS` passes): the light on or off, its brightness (1–100), its
 *  kelvin, its hue (0–359), its saturation (0–100), its white channel (0–100), a fan's percentage, a
 *  thermostat's setpoint; `held` while a dimming button is held, for
 *  its held look; `grip` while a slider is held (pointer down, no `change`
 *  yet), which keeps the values however long the thumb rests. `at` is when the
 *  values were asked for, `heldAt` when the hold (or a drag under it) last
 *  moved and `gripAt` when the grip began, all on the host's clock; the pending
 *  functions below keep them. */
export interface Pending {
  on?: boolean; brightness?: number; kelvin?: number; temperature?: number;
  hue?: number; saturation?: number; white?: number; percentage?: number;
  held?: true; at?: number; heldAt?: number;
  grip?: true; gripAt?: number;
}
/** The values a press asks for, without the bookkeeping. */
export type PendingValues = Pick<Pending, 'on' | 'brightness' | 'kelvin' | 'temperature' | 'hue' | 'saturation' | 'white' | 'percentage'>;
/** Every value field of `Pending`, in one place. */
const VALUE_KEYS = ['on', 'brightness', 'kelvin', 'temperature', 'hue', 'saturation', 'white', 'percentage'] as const;
export type PendingMap = Readonly<Record<string, Pending | undefined>>;

const domainOf = (id: string): string => id.slice(0, Math.max(0, id.indexOf('.')));
const finite = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : undefined;
};

/** Columns for n items of a list block on a near-square screen: 1; 2 for 2 or
 *  4; 3 up to 6; else 4. */
export function panelColumns(n: number): number {
  if (n <= 1) return 1;
  if (n === 2 || n === 4) return 2;
  return n <= 6 ? 3 : 4;
}

/** Watts over the sensors that have a number; null when none has. A kW sensor
 *  counts as kW, and an entity named twice counts once. */
export function sumPower(states: StatesLike, ids: readonly string[]): number | null {
  let sum = 0;
  let any = false;
  for (const id of new Set(ids)) {
    const st = states[id];
    const v = st && st.state !== '' ? Number(st.state) : NaN;
    if (!Number.isFinite(v)) continue;
    any = true;
    sum += v * (st!.attributes?.unit_of_measurement === 'kW' ? 1000 : 1);
  }
  return any ? sum : null;
}

/** A light that can be dimmed: a colour mode other than on / off. */
export function isDimmable(st: StateLike | undefined): boolean {
  const modes: unknown = st?.attributes?.supported_color_modes;
  return Array.isArray(modes) && modes.some((m) => m !== 'onoff' && m !== 'unknown');
}

/** 0–100; a light that is on is never shown as 0. */
export function brightnessPct(st: StateLike | undefined): number {
  const b = Number(st?.attributes?.brightness);
  return st?.state === 'on' && b > 0 ? Math.max(1, Math.round((b / 255) * 100)) : 0;
}

/** A drag over the button's full height is the whole range (a short one counts
 *  as 60 px), 1–100. */
export function dragPct(startPct: number, dyUp: number, height: number): number {
  const pct = startPct + (dyUp / Math.max(60, height)) * 100;
  return Math.max(1, Math.min(100, Math.round(pct)));
}

/** Which way a dimming button is dragged: `x` (sideways) when its drawn box is
 *  at least `DIM_SIDEWAYS_RATIO` times as wide as it is high, else `y`. */
export type DimAxis = 'x' | 'y';
export function dimAxis(width: number, height: number): DimAxis {
  return height > 0 && width >= DIM_SIDEWAYS_RATIO * height ? 'x' : 'y';
}

/** A drag's brightness along its axis, from where it started (`d` is the
 *  pointer's move): on `y` up the height; on `x` toward the inline end over
 *  the width — right, or left on a right-to-left page (`rtl`). The other axis
 *  counts for nothing. */
export function dimDragPct(axis: DimAxis, startPct: number, d: { dx: number; dy: number }, size: { width: number; height: number }, rtl = false): number {
  return axis === 'x' ? dragPct(startPct, rtl ? -d.dx : d.dx, size.width) : dragPct(startPct, -d.dy, size.height);
}

/** Whether the light can be set along the white scale at all. */
export function hasColorTemp(st: StateLike | undefined): boolean {
  const modes: unknown = st?.attributes?.supported_color_modes;
  return Array.isArray(modes) && modes.includes('color_temp');
}

/** The light's own white range, warm to cool; 2000–6500 when it names none. */
export function kelvinRange(st: StateLike | undefined): [number, number] {
  const lo = Number(st?.attributes?.min_color_temp_kelvin) || 2000;
  const hi = Number(st?.attributes?.max_color_temp_kelvin) || 6500;
  return hi > lo ? [lo, hi] : [2000, 6500];
}

/** The warm–cool slider's stops: the range's two ends and every multiple of
 *  `KELVIN_STEP` between them, warm to cool. A light whose range is not on
 *  the 50s (2202–6535 K) still steps on the 50s, and both its ends can be set. */
export function kelvinStops([lo, hi]: [number, number]): number[] {
  const out = [lo];
  for (let k = Math.floor(lo / KELVIN_STEP) * KELVIN_STEP + KELVIN_STEP; k < hi; k += KELVIN_STEP) out.push(k);
  out.push(hi);
  return out;
}

/** The stop nearest a kelvin (the first on a tie). */
export function kelvinStopIndex(k: number, stops: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < stops.length; i++) if (Math.abs(stops[i] - k) < Math.abs(stops[best] - k)) best = i;
  return best;
}

/** Kelvin to the nearest `KELVIN_STEP`, inside the range. */
export function nearestKelvin(k: number, [lo, hi]: [number, number]): number {
  return Math.max(lo, Math.min(hi, Math.round(k / KELVIN_STEP) * KELVIN_STEP));
}

/** One step up (`dir` 1) or down (-1) on the thermostat's own step
 *  (`SETPOINT_STEP` when it reports none) inside its range. */
export function nextSetpoint(target: number, dir: 1 | -1, r: { min?: number; max?: number; step?: number } = {}): number {
  const step = r.step !== undefined && r.step > 0 ? r.step : SETPOINT_STEP;
  const places = Math.min(4, (String(step).split('.')[1] ?? '').length);
  // On the step's own grid, to its own decimals (0.25 stays 0.25, 0.1 loses its float noise).
  const v = Number((Math.round((target + dir * step) / step) * step).toFixed(places));
  const out = Math.max(r.min ?? 5, Math.min(r.max ?? 35, v));
  // From outside the range a press never moves the other way.
  return (dir > 0 && out < target) || (dir < 0 && out > target) ? target : out;
}

/** A button's entity cannot be pressed: missing, unavailable, or unknown (a
 *  scene or a script nobody has run yet reads unknown, which is not a fault). */
export function buttonGone(entityId: string, st: StateLike | undefined): boolean {
  if (!st || st.state === 'unavailable') return true;
  const d = domainOf(entityId);
  return st.state === 'unknown' && d !== 'scene' && d !== 'script';
}

/** Whether a button shows as on: a climate in any mode but off, a scene or a
 *  script never (it runs and is done), anything else `on`. */
export function buttonOn(entityId: string, st: StateLike | undefined): boolean {
  if (!st || buttonGone(entityId, st)) return false;
  const d = domainOf(entityId);
  if (d === 'scene' || d === 'script') return false;
  return d === 'climate' ? st.state !== 'off' : st.state === 'on';
}

/** The call a button press makes, or null when it makes none (gone, or a
 *  domain a button does not press): a scene is turned on; a climate goes off,
 *  or back on to its last mode; anything else through `homeassistant.turn_on`
 *  / `turn_off`, so a group or a helper works as well as a light; a script is
 *  run (`script.turn_on`). `on` is what the press leaves it as, for the host's
 *  pending value — absent for a scene and a script, which have no on to keep
 *  and so no `confirm_off` either. */
export function buttonCall(entityId: string, st: StateLike | undefined, scriptData?: Readonly<Record<string, unknown>>):
  { domain: string; service: string; data: Record<string, unknown>; on?: boolean } | null {
  if (buttonGone(entityId, st)) return null;
  const d = domainOf(entityId);
  const data = { entity_id: entityId };
  // A script given data is started with it as its variables: `script.turn_on`
  // returns at once, where calling the script by name waits for it to finish.
  if (d === 'script' && scriptData) return { domain: 'script', service: 'turn_on', data: { entity_id: entityId, variables: { ...scriptData } } };
  if (d === 'scene' || d === 'script') return { domain: d, service: 'turn_on', data };
  const on = !buttonOn(entityId, st);
  if (d === 'climate') return { domain: 'climate', service: on ? 'turn_on' : 'turn_off', data, on };
  if (!['light', 'switch', 'input_boolean', 'fan'].includes(d)) return null;
  return { domain: 'homeassistant', service: on ? 'turn_on' : 'turn_off', data, on };
}

/** A button with an `effect` shows as on while the light is on and its
 *  `effect` attribute is that name. */
export function effectOn(st: StateLike | undefined, effect: string): boolean {
  return st?.state === 'on' && st.attributes?.effect === effect;
}

/** The call an effect button makes: the light turned on with that effect. */
export function effectCall(entityId: string, effect: string): { domain: string; service: string; data: { entity_id: string; effect: string } } {
  return { domain: 'light', service: 'turn_on', data: { entity_id: entityId, effect } };
}

const COLOUR_MODES = ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'];
const modesOf = (st: StateLike | undefined): unknown[] => {
  const m: unknown = st?.attributes?.supported_color_modes;
  return Array.isArray(m) ? m : [];
};

/** Whether the light takes a colour (a mode of hs, xy, rgb, rgbw or rgbww). */
export function hasHue(st: StateLike | undefined): boolean {
  return modesOf(st).some(m => COLOUR_MODES.includes(String(m)));
}

/** The light's hue, whole degrees 0–359, off `hs_color`; 0 (the strip's start)
 *  when none is set. */
export function hueOf(st: StateLike | undefined): number {
  const hs: unknown = st?.attributes?.hs_color;
  const h = Array.isArray(hs) ? finite(hs[0]) : undefined;
  return h === undefined ? 0 : ((Math.round(h) % 360) + 360) % 360;
}

/** The light's saturation, a whole percent 0–100, off `hs_color`; 0 when none
 *  is set. */
export function satOf(st: StateLike | undefined): number {
  const hs: unknown = st?.attributes?.hs_color;
  const s = Array.isArray(hs) ? finite(hs[1]) : undefined;
  return s === undefined ? 0 : Math.max(0, Math.min(100, Math.round(s)));
}

/** The saturation a new hue goes with: the light's own while it is in a colour
 *  mode (`color_mode` hs, xy, rgb, rgbw or rgbww) and above 0, else 100. In
 *  color_temp, white, brightness, onoff or no mode `hs_color` is only the white
 *  the light shows, and keeping it would turn a colour into a pale one. */
export function hueSat(st: StateLike | undefined): number {
  const mode: unknown = st?.attributes?.color_mode;
  const s = satOf(st);
  return COLOUR_MODES.includes(String(mode)) && s > 0 ? s : 100;
}

/** Whether the light is in a colour mode now (`color_mode` hs, xy, rgb, rgbw or
 *  rgbww): only then is its `hs_color` a colour rather than its white point. */
export function inColour(st: StateLike | undefined): boolean {
  return COLOUR_MODES.includes(String(st?.attributes?.color_mode));
}

/** The light's hue as a colour: `hueOf` in a colour mode, else 0 (the colour
 *  strip's start). In white or colour temperature `hs_color` is the white
 *  point, and its hue would tint the light orange. */
export function colourHue(st: StateLike | undefined): number {
  return inColour(st) ? hueOf(st) : 0;
}

/** The light's saturation as a colour: `satOf` in a colour mode, else 0 — a
 *  light showing white has none. */
export function colourSat(st: StateLike | undefined): number {
  return inColour(st) ? satOf(st) : 0;
}

/** What a hue slider sends: that hue, whole degrees 0–359, at `hueSat` of the
 *  light — so a hue slider and a saturation slider on one light do not undo
 *  each other, and a light with no colour yet gets a full one. `keep`, a
 *  saturation the user has just asked for and Home Assistant has not answered
 *  (the host's pending one), is kept as it is, 0 included. */
export function hueData(h: number, st?: StateLike, keep?: number): { hs_color: [number, number] } {
  const s = typeof keep === 'number' && Number.isFinite(keep) ? Math.max(0, Math.min(100, Math.round(keep))) : hueSat(st);
  return { hs_color: [Math.max(0, Math.min(359, Math.round(h))), s] };
}

/** What a saturation slider sends: the light's hue as a colour (`colourHue`:
 *  0 in white or colour temperature) at that saturation, a whole percent 0–100. */
export function satData(st: StateLike | undefined, pct: number): { hs_color: [number, number] } {
  return { hs_color: [colourHue(st), Math.max(0, Math.min(100, Math.round(pct)))] };
}

/** Which white channel a light has: `rgbww` (cool and warm), else `rgbw`, else
 *  none — a white slider on any other light is drawn disabled. */
export function whiteMode(st: StateLike | undefined): 'rgbw' | 'rgbww' | undefined {
  const m = modesOf(st);
  return m.includes('rgbww') ? 'rgbww' : m.includes('rgbw') ? 'rgbw' : undefined;
}

const channel = (v: unknown): number => {
  const n = finite(v);
  return n === undefined ? 0 : Math.max(0, Math.min(255, Math.round(n)));
};

/** The white channel, 0–100, of a light that is on: an RGBW light's fourth
 *  value, an RGBWW light's larger of cool and warm; 0 when off or none. */
export function whitePct(st: StateLike | undefined): number {
  const mode = whiteMode(st);
  if (!mode || st?.state !== 'on') return 0;
  const c: unknown = st.attributes?.[`${mode}_color`];
  if (!Array.isArray(c)) return 0;
  const w = mode === 'rgbw' ? channel(c[3]) : Math.max(channel(c[3]), channel(c[4]));
  return Math.round((w / 255) * 100);
}

/**
 * What a white slider sends at `pct` (0–100): the light's colour kept and its
 * white set to W = round(pct × 2.55). An RGBW light gets `rgbw_color: [r, g,
 * b, W]`, its colour from `rgbw_color`, else `rgb_color`, else black. An RGBWW
 * light gets `rgbww_color: [r, g, b, cw, ww]` with cool and warm scaled so the
 * larger is W and their ratio kept; with both at 0 there is no ratio to keep,
 * and both are W. Undefined for a light with no white channel.
 */
export function whiteData(st: StateLike | undefined, pct: number): { rgbw_color: number[] } | { rgbww_color: number[] } | undefined {
  const mode = whiteMode(st);
  if (!mode) return undefined;
  const a = st!.attributes ?? {};
  const W = Math.round((Math.max(0, Math.min(100, pct)) * 255) / 100);
  const own: unknown = a[`${mode}_color`];
  const rgbSrc: unknown = Array.isArray(own) ? own : a.rgb_color;
  const rgb = [0, 1, 2].map(i => (Array.isArray(rgbSrc) ? channel(rgbSrc[i]) : 0));
  if (mode === 'rgbw') return { rgbw_color: [...rgb, W] };
  const cw = Array.isArray(own) ? channel(own[3]) : 0;
  const ww = Array.isArray(own) ? channel(own[4]) : 0;
  const top = Math.max(cw, ww);
  return { rgbww_color: top === 0 ? [...rgb, W, W] : [...rgb, Math.round((cw * W) / top), Math.round((ww * W) / top)] };
}

/** A hue (degrees) and saturation (percent) at full value as `[r, g, b]`,
 *  0–255 each. */
export function hsToRgb(h: number, s: number): [number, number, number] {
  const hh = (((Number.isFinite(h) ? h : 0) % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, Number.isFinite(s) ? s : 0)) / 100;
  const f = (n: number): number => {
    const k = (n + hh / 60) % 6;
    return Math.round(255 * (1 - ss * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

/** A fan's speed step, percent: its `percentage_step`, 1 when it names none. */
export function fanStep(st: StateLike | undefined): number {
  const s = finite(st?.attributes?.percentage_step);
  return s !== undefined && s > 0 ? s : 1;
}

/** A speed slider's stops: 0 and every step to 100, as whole percents. With n =
 *  round(100 / step) speeds (at least 1, at most 100) stop i is floor(i × 100 /
 *  n), the last 100, so a fan of three speeds (step 33.33…) is 0, 33, 66, 100,
 *  the percentages Home Assistant gives its speeds: 67 would read as the top
 *  one. The slider's value is the stop's index, as the warm–cool one's. */
export function fanStops(step: number): number[] {
  const n = Math.max(1, Math.min(100, Math.round(100 / (step > 0 ? step : 1))));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(i === n ? 100 : Math.floor((i * 100) / n));
  return out;
}

/** A fan's speed 0–100: 0 when off, its `percentage` when on (100 when it
 *  gives none). */
export function fanPct(st: StateLike | undefined): number {
  if (!st || st.state !== 'on') return 0;
  const p = finite(st.attributes?.percentage);
  return p === undefined ? 100 : Math.max(0, Math.min(100, Math.round(p)));
}

/** Whether a fan has speeds: the SET_SPEED feature (bit 1 of
 *  `supported_features`) or a `percentage_step`. One without is Off and On. */
export function fanSpeeds(st: StateLike | undefined): boolean {
  const f = finite(st?.attributes?.supported_features);
  const s = finite(st?.attributes?.percentage_step);
  return (f !== undefined && (Math.trunc(f) & 1) === 1) || (s !== undefined && s > 0);
}

/** A cycle button steps a fan through at most this many speeds; a fan with
 *  more (a step of 1, say) steps 25, 50, 75 and 100. */
export const MAX_CYCLE_SPEEDS = 6;

/** The speeds a cycle button steps through, above Off: the fan's own stops
 *  (`fanStops`, 0 left out; 33.33 → 33, 66, 100), or 25, 50, 75, 100 when it
 *  has more than `MAX_CYCLE_SPEEDS`. */
export function cycleStops(step: number): number[] {
  const all = fanStops(step).slice(1);
  return all.length > MAX_CYCLE_SPEEDS ? [25, 50, 75, 100] : all;
}

/** Where a fan is among its cycle speeds: 0 for Off (off, or at 0 whatever
 *  its percentage says), else 1 + the nearest stop's index. */
export function cycleIndex(st: StateLike | undefined, stops: readonly number[]): number {
  const p = fanPct(st);
  if (p <= 0) return 0;
  let best = 0;
  for (let i = 1; i < stops.length; i++) if (Math.abs(stops[i] - p) < Math.abs(stops[best] - p)) best = i;
  return best + 1;
}

/** A cycle button's press: the next speed (`fan.set_percentage`), or from
 *  the top one `fan.turn_off`; a fan with no speeds (`fanSpeeds`) is turned
 *  on or off. `pending` is what the press leaves it at, for the host's
 *  pending value. Read from the states with the pending overlay, so quick
 *  presses step on from the speed already asked for. */
export function cycleCall(entityId: string, st: StateLike | undefined):
  { domain: 'fan'; service: string; data: Record<string, unknown>; pending: PendingValues } | null {
  if (domainOf(entityId) !== 'fan' || buttonGone(entityId, st)) return null;
  const data = { entity_id: entityId };
  if (!fanSpeeds(st)) {
    const on = st?.state !== 'on';
    return { domain: 'fan', service: on ? 'turn_on' : 'turn_off', data, pending: { on } };
  }
  const stops = cycleStops(fanStep(st));
  const i = cycleIndex(st, stops);
  if (i >= stops.length) return { domain: 'fan', service: 'turn_off', data, pending: { percentage: 0 } };
  return { domain: 'fan', service: 'set_percentage', data: { entity_id: entityId, percentage: stops[i] }, pending: { percentage: stops[i] } };
}

/** A cycle button's word: with three speeds Off / Low / Mid / High (`words`),
 *  with any other number Off or the percentage ("66%"); a fan with no speeds
 *  Off or On. */
export function cycleWord(st: StateLike | undefined, words: { off: string; on: string; low: string; mid: string; high: string }): string {
  if (!fanSpeeds(st)) return st?.state === 'on' ? words.on : words.off;
  const stops = cycleStops(fanStep(st));
  const i = cycleIndex(st, stops);
  if (i === 0) return words.off;
  if (stops.length === 3) return [words.low, words.mid, words.high][i - 1];
  return `${fanPct(st)}%`;
}

/** The call a speed slider makes: `fan.set_percentage`, 0 turning it off. */
export function speedCall(entityId: string, pct: number): { domain: string; service: string; data: { entity_id: string; percentage: number } } {
  return { domain: 'fan', service: 'set_percentage', data: { entity_id: entityId, percentage: pct } };
}

/** The states with every pending value laid over its entity, as the engine
 *  draws them: on / off as the state, brightness as the 0–255 attribute,
 *  kelvin as `color_temp_kelvin` (and the light on), a setpoint as
 *  `temperature`. An entity with no state stays missing. The same object when
 *  nothing is pending; never writes either argument. */
export function overlayPending<S extends StatesLike>(states: S, pending: PendingMap | undefined): S {
  if (!pending) return states;
  let out: Record<string, StateLike | undefined> | undefined;
  for (const id of Object.keys(pending)) {
    const p = pending[id];
    const st = states[id];
    if (!p || !st) continue;
    let state = st.state;
    const attributes: Record<string, any> = { ...st.attributes };
    if (p.on !== undefined) state = p.on ? (domainOf(id) === 'climate' && st.state !== 'off' ? st.state : 'on') : 'off';
    if (p.brightness !== undefined) { state = 'on'; attributes.brightness = Math.round((p.brightness / 100) * 255); }
    if (p.kelvin !== undefined) { state = 'on'; attributes.color_temp_kelvin = p.kelvin; attributes.color_mode = 'color_temp'; }
    if (p.temperature !== undefined) attributes.temperature = p.temperature;
    if (p.hue !== undefined || p.saturation !== undefined) {
      // A hue keeps the saturation the light has (`hueSat`), a saturation the hue.
      state = 'on';
      attributes.hs_color = [p.hue ?? colourHue(st), p.saturation ?? hueSat(st)];
      attributes.color_mode = 'hs';
      // The colour as RGB too, so a white channel set before Home Assistant
      // answers keeps the colour just asked for (`whiteData` reads these).
      const rgb = hsToRgb(attributes.hs_color[0], attributes.hs_color[1]);
      attributes.rgb_color = rgb;
      if (Array.isArray(attributes.rgbw_color)) attributes.rgbw_color = [...rgb, channel(attributes.rgbw_color[3])];
      if (Array.isArray(attributes.rgbww_color)) attributes.rgbww_color = [...rgb, channel(attributes.rgbww_color[3]), channel(attributes.rgbww_color[4])];
    }
    if (p.white !== undefined) {
      const d = whiteData({ ...st, state, attributes }, p.white) as Record<string, number[]> | undefined;
      if (d) { state = 'on'; Object.assign(attributes, d); attributes.color_mode = whiteMode(st); }
    }
    if (p.percentage !== undefined) { state = p.percentage > 0 ? 'on' : 'off'; attributes.percentage = p.percentage; }
    out ??= { ...states };
    out[id] = { ...st, state, attributes };
  }
  return (out ?? states) as S;
}

/** Whether Home Assistant's own state has answered a pending value, so the
 *  host can drop it before `PENDING_MS`: the entity gone, its on / off (and
 *  brightness within 1 %) as asked, its kelvin nearer than half a stop,
 *  `KELVIN_STEP / 2` (a bridge stores mireds, so what comes back is near, not
 *  equal, and the stop beside it is not an answer), its setpoint, its hue
 *  within 1° round the wheel (the light on; not asked at a saturation below 1), its saturation within 1 (on), its white within 1 (on), a fan's
 *  percentage within 1 (0: off, or at 0). A held look alone is never answered
 *  by a state. */
export function pendingSettled(entityId: string, p: Pending, st: StateLike | undefined): boolean {
  if (!hasValues(p)) return false;
  if (!st) return true;
  // Every value the entry holds must be answered, not just one of them: a
  // kelvin asked for with `on: true` is not answered by a light that is on.
  const a = st.attributes ?? {};
  const isOn = domainOf(entityId) === 'climate' ? st.state !== 'off' : st.state === 'on';
  if (p.on !== undefined && isOn !== p.on) return false;
  if (p.brightness !== undefined && !(st.state === 'on' && Math.abs(brightnessPct(st) - p.brightness) <= 1)) return false;
  if (p.kelvin !== undefined) {
    const k = finite(a.color_temp_kelvin);
    if (st.state !== 'on' || k === undefined || Math.abs(k - p.kelvin) >= KELVIN_STEP / 2) return false;
  }
  if (p.temperature !== undefined && finite(a.temperature) !== p.temperature) return false;
  // At saturation 0 a light has no hue to report (it often says 0): the hue
  // asked with it is kept in the pending entry, not waited for.
  if (p.hue !== undefined && !(p.saturation !== undefined && p.saturation < 1)) {
    const hs: unknown = a.hs_color;
    const h = Array.isArray(hs) ? finite(hs[0]) : undefined;
    const d = h === undefined ? Infinity : Math.abs((((h - p.hue) % 360) + 540) % 360 - 180);
    if (st.state !== 'on' || d > 1) return false;
  }
  if (p.saturation !== undefined) {
    const hs: unknown = a.hs_color;
    const s = Array.isArray(hs) ? finite(hs[1]) : undefined;
    if (st.state !== 'on' || s === undefined || Math.abs(s - p.saturation) > 1) return false;
  }
  if (p.white !== undefined && !(st.state === 'on' && Math.abs(whitePct(st) - p.white) <= 1)) return false;
  if (p.percentage !== undefined) {
    const v = finite(a.percentage);
    if (p.percentage === 0 ? !(st.state === 'off' || v === 0) : !(st.state === 'on' && v !== undefined && Math.abs(v - p.percentage) <= 1)) return false;
  }
  return true;
}

const hasValues = (p: Pending | undefined): boolean => !!p && VALUE_KEYS.some(k => p[k] !== undefined);

/** An entry with only what is left of it, or undefined when nothing is. */
function entryOf(values: PendingValues | undefined, at: number | undefined, heldAt: number | undefined, gripAt?: number): Pending | undefined {
  const e: Pending = {};
  if (values && hasValues(values)) {
    for (const k of VALUE_KEYS) if (values[k] !== undefined) (e as Record<string, unknown>)[k] = values[k];
    if (at !== undefined) e.at = at;
  }
  if (heldAt !== undefined) { e.held = true; e.heldAt = heldAt; }
  if (gripAt !== undefined) { e.grip = true; e.gripAt = gripAt; }
  return Object.keys(e).length ? e : undefined;
}

const sameValues = (a: Pending | undefined, b: PendingValues): boolean => !!a && VALUE_KEYS.every(k => a[k] === b[k]);

function withEntry(map: PendingMap, id: string, e: Pending | undefined): PendingMap {
  const out: Record<string, Pending | undefined> = { ...map };
  if (e) out[id] = e; else delete out[id];
  return out;
}

/**
 * The pending bookkeeping a host keeps, as pure functions over an immutable
 * map, so the main card and the panel card hold only the map and one timer.
 * Each returns the same map when nothing changed, so a host that stores the
 * result redraws only on a change.
 *
 * `pendingAsk`: a press asked for these values at `now` — they replace the
 * entity's last ones; a held look stays (and counts as moved now).
 */
export function pendingAsk(map: PendingMap, entityId: string, values: PendingValues, now: number): PendingMap {
  const cur = map[entityId];
  if (sameValues(cur, values)) return map;
  return withEntry(map, entityId, entryOf(values, now, cur?.held ? now : undefined, cur?.grip ? cur.gripAt : undefined));
}

/** A dimming button's held look on (`held` true, at `now`) or off. Held again
 *  while held, it counts from `now`: a finger resting on the button keeps it
 *  (the press re-arms it), however long. */
export function pendingHold(map: PendingMap, entityId: string, held: boolean, now: number): PendingMap {
  const cur = map[entityId];
  if (held === (cur?.held === true) && !held) return map;
  if (held && cur?.held && cur.heldAt === now) return map;
  return withEntry(map, entityId, entryOf(cur, cur?.at, held ? now : undefined, cur?.grip ? cur.gripAt : undefined));
}

/** A slider taken hold of (`on`, at `now`) or let go. While held its values
 *  stay however long the thumb rests (`GRIP_MS` at most, a safety net); let go,
 *  they count as asked for `now`, so they stand `PENDING_MS` from the release —
 *  the release's own send is answered or not in that time. A held look is not
 *  touched. The same map when nothing changes. */
export function pendingGrip(map: PendingMap, entityId: string, on: boolean, now: number): PendingMap {
  const cur = map[entityId];
  if (on) return cur?.grip ? map : withEntry(map, entityId, entryOf(cur, cur?.at, cur?.held ? cur.heldAt : undefined, now));
  if (!cur?.grip) return map;
  return withEntry(map, entityId, entryOf(cur, now, cur.held ? cur.heldAt : undefined));
}

/** A call Home Assistant refused: the values asked for the entity go at once,
 *  so it is drawn as it is; a held look and a grip stay (the finger is still
 *  there). The same map when nothing was pending. */
export function pendingDrop(map: PendingMap, entityId: string): PendingMap {
  const cur = map[entityId];
  if (!cur || !hasValues(cur)) return map;
  return withEntry(map, entityId, entryOf(undefined, undefined, cur.held ? cur.heldAt : undefined, cur.grip ? cur.gripAt : undefined));
}

/** What is left at `now` over these states: values Home Assistant has answered
 *  (`pendingSettled`) or asked for `PENDING_MS` ago or more go — not by time
 *  while a slider holds them (`grip`); a held look goes `PENDING_MS` after it
 *  last moved and a grip `GRIP_MS` after it began (safety nets: their release
 *  ends them), never because of a state. */
export function pendingSettle(map: PendingMap, states: StatesLike, now: number): PendingMap {
  let out: PendingMap = map;
  for (const id of Object.keys(map)) {
    const p = map[id];
    if (!p) { out = withEntry(out, id, undefined); continue; }
    const gripGoes = p.grip === true && (p.gripAt ?? -Infinity) + GRIP_MS <= now;
    const gripped = p.grip === true && !gripGoes;
    const valuesGo = hasValues(p) && ((!gripped && (p.at ?? -Infinity) + PENDING_MS <= now) || pendingSettled(id, p, states[id]));
    const heldGoes = p.held === true && (p.heldAt ?? -Infinity) + PENDING_MS <= now;
    if (!valuesGo && !heldGoes && !gripGoes) continue;
    out = withEntry(out, id, entryOf(valuesGo ? undefined : p, p.at, p.held && !heldGoes ? p.heldAt : undefined, gripped ? p.gripAt : undefined));
  }
  return out;
}

/** When the host's one timer should next run `pendingSettle`: the earliest
 *  time a value, a held look or a grip runs out; undefined when nothing is
 *  pending. A gripped entry's values wait for its release. */
export function pendingNextExpiry(map: PendingMap): number | undefined {
  let t: number | undefined;
  const take = (v: number | undefined): void => { if (v !== undefined && (t === undefined || v < t)) t = v; };
  for (const id of Object.keys(map)) {
    const p = map[id];
    if (!p) continue;
    if (hasValues(p) && !p.grip && p.at !== undefined) take(p.at + PENDING_MS);
    if (p.held && p.heldAt !== undefined) take(p.heldAt + PENDING_MS);
    if (p.grip && p.gripAt !== undefined) take(p.gripAt + GRIP_MS);
  }
  return t;
}

/** One press on a button so far. `dim` is whether a hold may dim it (a
 *  `dim: true` button on a dimmable light); `startPct` is where a drag starts
 *  (an unlit light from 1, so the drag turns it on gently). */
export interface Press {
  x: number; y: number; t0: number;
  dim: boolean; startPct: number;
  held: boolean; moved: boolean;
  /** The drag's axis and the page's direction, fixed when the hold fires
   *  (`y` and false until then). */
  axis: DimAxis; rtl: boolean;
  /** The brightness the drag is at, once it has moved it. */
  pct?: number;
  /** The last brightness sent (-1: none yet) and when. */
  sent: number; sentAt: number;
}

export function pressBegin(p: { x: number; y: number; now: number; dim: boolean; on: boolean; pct: number }): Press {
  return { x: p.x, y: p.y, t0: p.now, dim: p.dim, startPct: p.on ? Math.max(1, p.pct) : 1, held: false, moved: false, axis: 'y', rtl: false, sent: -1, sentAt: 0 };
}

/** The hold, when its time has come: a dimming press that has not wandered is
 *  held from `HOLD_MS` on, its drag along `axis` (`dimAxis` of the button's
 *  drawn box, which the host measures then) in a page that is `rtl` or not.
 *  `heldNow` when this call made it so. */
export function pressHold(press: Press, now: number, axis: DimAxis = 'y', rtl = false): { press: Press; heldNow?: true } {
  if (press.held || !press.dim || press.moved || now - press.t0 < HOLD_MS) return { press };
  return { press: { ...press, held: true, axis, rtl }, heldNow: true };
}

/**
 * One pointer move. The hold is decided from the time before this move counts,
 * so a hold whose timer is late (a busy page) still dims rather than reading as
 * a wander; `axis` and `rtl` are what that hold takes (ignored once held).
 * Before the hold, a move past `SLOP_PX` makes it no tap. After it, the drag's
 * brightness along the press's axis (`dimDragPct`: up the button's `height`,
 * or sideways over its `width`) is `show`n, and `send` is true when it differs
 * from the last sent and `SEND_MS` has passed. The hold alone changes nothing:
 * until the drag leaves `startPct` nothing is shown.
 */
export function pressMove(press: Press, m: { x: number; y: number; now: number; height: number; width?: number; axis?: DimAxis; rtl?: boolean }):
  { press: Press; heldNow?: true; show?: number; send?: boolean } {
  const h = pressHold(press, m.now, m.axis, m.rtl);
  let p = h.press;
  if (!p.held) {
    if (!p.moved && Math.hypot(m.x - p.x, m.y - p.y) > SLOP_PX) p = { ...p, moved: true };
    return { press: p, ...(h.heldNow ? { heldNow: true as const } : {}) };
  }
  const pct = dimDragPct(p.axis, p.startPct, { dx: m.x - p.x, dy: m.y - p.y }, { width: m.width ?? 0, height: m.height }, p.rtl);
  if (p.sent < 0 && pct === p.startPct && p.pct === undefined) return { press: p, ...(h.heldNow ? { heldNow: true as const } : {}) };
  const send = pct !== p.sent && m.now - p.sentAt >= SEND_MS;
  p = { ...p, pct, ...(send ? { sent: pct, sentAt: m.now } : {}) };
  return { press: p, ...(h.heldNow ? { heldNow: true as const } : {}), show: pct, send };
}

/** The press let go: a tap when it was neither held nor moved (the button's
 *  click then presses it); a held drag sends its last brightness if that was
 *  not sent yet. */
export function pressEnd(press: Press): { tap: boolean; send?: number } {
  if (press.held) return { tap: false, ...(press.pct !== undefined && press.pct !== press.sent ? { send: press.pct } : {}) };
  return { tap: !press.moved };
}

/** A held drag resting on a value not sent yet: send it now (the trailing send
 *  `gestures.ts` schedules `SEND_MS` after the last). Nothing otherwise. */
export function pressFlush(press: Press, now: number): { press: Press; send?: number } {
  if (!press.held || press.pct === undefined || press.pct === press.sent) return { press };
  return { press: { ...press, sent: press.pct, sentAt: now }, send: press.pct };
}

/** A key held down or a slider dragged: the last value sent and when. */
export interface Throttle { sent?: number; at: number }

/** One value from a key or a slider: `send` it now (the first at once, then at
 *  most every `SEND_MS`; a `final` one always, unless it was the last sent),
 *  or wait `waitMs` and send the latest then, so the last value always goes.
 *  A `final` value sent is not remembered: the gesture is over, and the same
 *  value chosen again later (the entity moved meanwhile) is sent again. */
export function throttleStep(t: Throttle | undefined, value: number, now: number, final: boolean):
  { t: Throttle; send: boolean; waitMs?: number } {
  const at = t?.at ?? 0;
  if (sendDue(value, t?.sent, at, now, final)) return { t: final ? { at: now } : { sent: value, at: now }, send: true };
  const base: Throttle = t ?? { at };
  return value === base.sent ? { t: base, send: false } : { t: base, send: false, waitMs: Math.max(0, SEND_MS - (now - at)) };
}

/** Whether a slider's value is due to be sent: not the last one sent, and
 *  either the end of the drag or `SEND_MS` since the last. */
export function sendDue(value: number, sent: number | undefined, sentAt: number, now: number, final: boolean): boolean {
  return value !== sent && (final || sent === undefined || now - sentAt >= SEND_MS);
}

/** Arrow keys on a dimming button, whichever way it is dragged (Up and Right
 *  brighter, Down and Left dimmer): the brightness one `DIM_KEY_STEP` up or down
 *  from what it shows (an unlit light from 0), 1–100; undefined for any other key. */
export function dimKey(key: string, on: boolean, pct: number): number | undefined {
  const d = key === 'ArrowUp' || key === 'ArrowRight' ? 1 : key === 'ArrowDown' || key === 'ArrowLeft' ? -1 : 0;
  if (!d) return undefined;
  return Math.max(1, Math.min(100, (on ? pct : 0) + d * DIM_KEY_STEP));
}
