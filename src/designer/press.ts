/**
 * The numbers behind a free tile's or a panel's acting parts — a `button`, the
 * warm–cool slider (`slider` with `of: color_temp`) and a `stepper` — and the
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

type StateLike = { state: string; attributes: Record<string, any> };
type StatesLike = Readonly<Record<string, StateLike | undefined>>;

/** What a host lays over an entity's state until Home Assistant answers (or
 *  `PENDING_MS` passes): the light on or off, its brightness (1–100), its
 *  kelvin, a thermostat's setpoint; `held` while a dimming button is held, for
 *  its held look. */
export interface Pending { on?: boolean; brightness?: number; kelvin?: number; temperature?: number; held?: true }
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

/** Kelvin to the nearest `KELVIN_STEP`, inside the range. */
export function nearestKelvin(k: number, [lo, hi]: [number, number]): number {
  return Math.max(lo, Math.min(hi, Math.round(k / KELVIN_STEP) * KELVIN_STEP));
}

/** A place along the slider (0 warm – 1 cool) as kelvin, to the nearest 50. */
export function kelvinAt(frac: number, range: [number, number]): number {
  return nearestKelvin(range[0] + Math.max(0, Math.min(1, frac)) * (range[1] - range[0]), range);
}

/** The next setpoint, `delta` away, inside the thermostat's range (5–35 when it
 *  names none), to a tenth. */
export function stepTemp(target: number, delta: number, min = 5, max = 35): number {
  return Math.max(min, Math.min(max, Math.round((target + delta) * 10) / 10));
}

/** One step up (`dir` 1) or down (-1) on the thermostat's own step
 *  (`SETPOINT_STEP` when it reports none) inside its range. */
export function nextSetpoint(target: number, dir: 1 | -1, r: { min?: number; max?: number; step?: number } = {}): number {
  const step = r.step !== undefined && r.step > 0 ? r.step : SETPOINT_STEP;
  return stepTemp(target, dir * step, r.min, r.max);
}

/** A button's entity cannot be pressed: missing, unavailable, or unknown (a
 *  scene nobody has run yet reads unknown, which is not a fault). */
export function buttonGone(entityId: string, st: StateLike | undefined): boolean {
  if (!st || st.state === 'unavailable') return true;
  return st.state === 'unknown' && domainOf(entityId) !== 'scene';
}

/** Whether a button shows as on: a climate in any mode but off, a scene never,
 *  anything else `on`. */
export function buttonOn(entityId: string, st: StateLike | undefined): boolean {
  if (!st || buttonGone(entityId, st)) return false;
  const d = domainOf(entityId);
  if (d === 'scene') return false;
  return d === 'climate' ? st.state !== 'off' : st.state === 'on';
}

/** The call a button press makes, or null when it makes none (gone, or a
 *  domain a button does not press): a scene is turned on; a climate goes off,
 *  or back on to its last mode; anything else through `homeassistant.turn_on`
 *  / `turn_off`, so a group or a helper works as well as a light. `on` is
 *  what the press leaves it as, for the host's pending value (absent for a
 *  scene). */
export function buttonCall(entityId: string, st: StateLike | undefined):
  { domain: string; service: string; data: { entity_id: string }; on?: boolean } | null {
  if (buttonGone(entityId, st)) return null;
  const d = domainOf(entityId);
  const data = { entity_id: entityId };
  if (d === 'scene') return { domain: 'scene', service: 'turn_on', data };
  const on = !buttonOn(entityId, st);
  if (d === 'climate') return { domain: 'climate', service: on ? 'turn_on' : 'turn_off', data, on };
  if (!['light', 'switch', 'input_boolean', 'fan'].includes(d)) return null;
  return { domain: 'homeassistant', service: on ? 'turn_on' : 'turn_off', data, on };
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
    out ??= { ...states };
    out[id] = { ...st, state, attributes };
  }
  return (out ?? states) as S;
}

/** Whether Home Assistant's own state has answered a pending value, so the
 *  host can drop it before `PENDING_MS`: the entity gone, its on / off (and
 *  brightness within 1 %) as asked, its kelvin within 3 % (a bridge stores
 *  mireds, so what comes back is near, not equal), or its setpoint. A held
 *  look alone is never answered by a state. */
export function pendingSettled(entityId: string, p: Pending, st: StateLike | undefined): boolean {
  if (!st) return true;
  const a = st.attributes ?? {};
  if (p.on !== undefined || p.brightness !== undefined) {
    const want = p.on ?? true;
    const isOn = domainOf(entityId) === 'climate' ? st.state !== 'off' : st.state === 'on';
    if (isOn === want && (p.brightness === undefined || Math.abs(brightnessPct(st) - p.brightness) <= 1)) return true;
  }
  if (p.kelvin !== undefined && st.state === 'on') {
    const k = finite(a.color_temp_kelvin);
    if (k !== undefined && Math.abs(k - p.kelvin) <= p.kelvin * 0.03) return true;
  }
  if (p.temperature !== undefined && finite(a.temperature) === p.temperature) return true;
  return false;
}

/** One press on a button so far. `dim` is whether a hold may dim it (a
 *  `dim: true` button on a dimmable light); `startPct` is where a drag starts
 *  (an unlit light from 1, so the drag turns it on gently). */
export interface Press {
  x: number; y: number; t0: number;
  dim: boolean; startPct: number;
  held: boolean; moved: boolean;
  /** The brightness the drag is at, once it has moved it. */
  pct?: number;
  /** The last brightness sent (-1: none yet) and when. */
  sent: number; sentAt: number;
}

export function pressBegin(p: { x: number; y: number; now: number; dim: boolean; on: boolean; pct: number }): Press {
  return { x: p.x, y: p.y, t0: p.now, dim: p.dim, startPct: p.on ? Math.max(1, p.pct) : 1, held: false, moved: false, sent: -1, sentAt: 0 };
}

/** The hold, when its time has come: a dimming press that has not wandered is
 *  held from `HOLD_MS` on. `heldNow` when this call made it so. */
export function pressHold(press: Press, now: number): { press: Press; heldNow?: true } {
  if (press.held || !press.dim || press.moved || now - press.t0 < HOLD_MS) return { press };
  return { press: { ...press, held: true }, heldNow: true };
}

/**
 * One pointer move. The hold is decided from the time before this move counts,
 * so a hold whose timer is late (a busy page) still dims rather than reading as
 * a wander. Before the hold, a move past `SLOP_PX` makes it no tap. After it,
 * the drag's brightness over the button's `height` is `show`n, and `send` is
 * true when it differs from the last sent and `SEND_MS` has passed. The hold
 * alone changes nothing: until the drag leaves `startPct` nothing is shown.
 */
export function pressMove(press: Press, m: { x: number; y: number; now: number; height: number }):
  { press: Press; heldNow?: true; show?: number; send?: boolean } {
  const h = pressHold(press, m.now);
  let p = h.press;
  if (!p.held) {
    if (!p.moved && Math.hypot(m.x - p.x, m.y - p.y) > SLOP_PX) p = { ...p, moved: true };
    return { press: p, ...(h.heldNow ? { heldNow: true as const } : {}) };
  }
  const pct = dragPct(p.startPct, p.y - m.y, m.height);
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

/** Whether a slider's value is due to be sent: not the last one sent, and
 *  either the end of the drag or `SEND_MS` since the last. */
export function sendDue(value: number, sent: number | undefined, sentAt: number, now: number, final: boolean): boolean {
  return value !== sent && (final || sent === undefined || now - sentAt >= SEND_MS);
}

/** Arrow keys on a dimming button: the brightness one `DIM_KEY_STEP` up or down
 *  from what it shows (an unlit light from 0), 1–100; undefined for any other key. */
export function dimKey(key: string, on: boolean, pct: number): number | undefined {
  const d = key === 'ArrowUp' || key === 'ArrowRight' ? 1 : key === 'ArrowDown' || key === 'ArrowLeft' ? -1 : 0;
  if (!d) return undefined;
  return Math.max(1, Math.min(100, (on ? pct : 0) + d * DIM_KEY_STEP));
}
