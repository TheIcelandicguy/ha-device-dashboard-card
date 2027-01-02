/**
 * The pointer and key handling of a free tile's or a panel's acting parts,
 * bound by `render.ts` on the elements it draws, so a host writes no pointer
 * code: it implements `DesignActions` and nothing else. Every decision (the
 * hold, the slop, the drag's brightness, the send rate) is `press.ts`'s; this
 * file only reads events and keeps the press in progress, per element.
 *
 * A pointer tap acts on its release (`pointerup`), however long it was held:
 * Android sends no `click` after a long touch, so a slow press on a button
 * that does not dim would otherwise do nothing. The click that follows a
 * pointer press is then suppressed, so nothing acts twice; a click with no
 * pointer behind it (`detail` 0: Enter, Space, a script) is the press itself.
 * A press that was held to dim or wandered past the slop is no tap.
 * A press that acts on its release may change what is under the finger (a
 * page turned, a prompt opened); the click the browser sends after it then
 * lands on that. That click — the first pointer click after such a release,
 * with no pointer pressed since — is marked as it passes the document
 * (`ghostClick`; the mark is forgotten after `GHOST_CLICK_MS`) and dropped by
 * any design button; the host's own prompt asks the same (`clickIsGhost`). A
 * person's next tap starts with a new press, so it always acts, however soon. A dimming button (`dim: true` on a dimmable light)
 * held `HOLD_MS` then dragged up or down sets brightness through
 * `actions.dim`; the held look comes and goes through `actions.hold`. When the
 * hold fires, a button that fills a canvas box or a list cell and is at least
 * `DIM_SIDEWAYS_RATIO` times as wide as high (`dimAxis` over its rectangle) is
 * dragged sideways instead, toward the inline end brighter: the way its fill
 * grows, which the CSS decides from the same ratio. Anywhere else, up and down.
 *
 * Touch: a button's `touch-action` is `pan-y` on a page that scrolls (the main
 * card), so a quick swipe over it still scrolls the dashboard; once the hold
 * has fired, a non-passive `touchmove` listener stops the scroll, so the drag
 * dims instead, and neither it nor the pointer moves reach a swipe handler on
 * the page. On a panel's screen-sized canvas (`dz-cv-fit`) the CSS makes it
 * `none`: that screen never scrolls.
 *
 * Reads no state and imports nothing from a host: what a part shows comes from
 * its `DrawNode`, what it does from the host's `DesignActions`.
 */
import type { DesignActions } from './render';
import {
  HOLD_MS, PENDING_MS, SEND_MS, dimAxis, dimKey, ghostClick, kelvinStops, pressBegin, pressEnd, pressFlush, pressHold, pressMove, throttleStep,
  type DimAxis, type Press, type Throttle,
} from './press';

/** The axis a hold firing now takes, from the button's drawn box: sideways only
 *  where the fill can follow it, a button that fills a canvas box or a list
 *  cell (the size containers the fill's CSS queries), else up and down. */
function shapeOf(el: HTMLElement): { axis: DimAxis; rtl: boolean } {
  const fills = el.parentElement?.matches('.dz-cv-item, .dz-cv-cell') === true;
  const b = el.getBoundingClientRect();
  return { axis: fills ? dimAxis(b.width, b.height) : 'y', rtl: getComputedStyle(el).direction === 'rtl' };
}

/** What a button's handlers need from its drawn node. `act`, when given, is
 *  what a press does in place of `actions.tap` (a go button, the More box, an
 *  effect button). */
export interface ButtonInfo { entityId: string; dim: boolean; on: boolean; pct: number; act?: () => void }

interface Live {
  pointerId: number; press: Press; info: ButtonInfo; a: DesignActions;
  timer?: ReturnType<typeof setTimeout>; trail?: ReturnType<typeof setTimeout>;
  /** While held: the held look asked for again every `PENDING_MS / 2`, so it
   *  lasts as long as the finger rests. */
  keep?: ReturnType<typeof setInterval>;
}

const live = new WeakMap<Element, Live>();
/** A button whose next click is not a tap (the press was held or wandered). */
const suppressed = new WeakSet<Element>();
/** A key held down or a slider dragged, per element: what was last sent, and
 *  the trailing send waiting for the latest value. */
interface Rate { t?: Throttle; latest: number; timer?: ReturnType<typeof setTimeout> }
const rates = new WeakMap<Element, Rate>();

const now = () => Date.now();

/** When a pointer press last acted on its release, on any design button, and
 *  whether a pointer has been pressed since; `null` once its click has passed. */
let mark: { at: number; pressed: boolean; doc: Document } | null = null;
/** The clicks judged to be the ghost of such a press. */
const ghosts = new WeakSet<Event>();

/** On the document, capturing, while a mark is kept: a new press is noted, and
 *  the first pointer click after the release is judged (and the mark let go)
 *  before any element sees it. */
function onDocDown(): void { if (mark) mark.pressed = true; }
function onDocClick(e: Event): void {
  const m = mark;
  const me = e as MouseEvent;
  if (!m || me.detail === 0) return;
  if (ghostClick(me.detail, now(), m.at, m.pressed)) ghosts.add(e);
  unmark();
}
function unmark(): void {
  if (!mark) return;
  mark.doc.removeEventListener('pointerdown', onDocDown, true);
  mark.doc.removeEventListener('click', onDocClick, true);
  mark = null;
}
function markAct(el: Element): void {
  unmark();
  const doc = el.ownerDocument;
  mark = { at: now(), pressed: false, doc };
  doc.addEventListener('pointerdown', onDocDown, true);
  doc.addEventListener('click', onDocClick, true);
}

/** Whether this click is the ghost of a pointer press that just acted on its
 *  release (`ghostClick`): a host's prompt opened by that press drops it. */
export function clickIsGhost(e: MouseEvent): boolean {
  return ghosts.has(e);
}

function finish(el: Element, l: Live): void {
  if (l.timer !== undefined) clearTimeout(l.timer);
  if (l.trail !== undefined) clearTimeout(l.trail);
  if (l.keep !== undefined) clearInterval(l.keep);
  live.delete(el);
  if (l.press.held) l.a.hold(l.info.entityId, false);
}

/** Whether a press is still the element's own: on the page, with the pointer
 *  captured. A card taken off the page mid-press loses the capture (its
 *  `lostpointercapture` goes to the document, not here), so a press that is
 *  not is over. */
const stillPressed = (el: Element, l: Live): boolean =>
  live.get(el) === l && el.isConnected && (el.hasPointerCapture?.(l.pointerId) ?? true);

/** `send(value, true)` now or after the wait `throttleStep` says, the latest
 *  value then; `send(value, false)` (show only) in between. `final` is the
 *  gesture's end (a `change`); a send the host answers with `false` did not go
 *  (it waits for the end: a switch-off that asks first), and is not counted. */
type Send = (v: number, now: boolean, final: boolean) => boolean | void;
function rated(el: Element, value: number, final: boolean, send: Send): void {
  const r = rates.get(el) ?? { latest: value };
  rates.set(el, r);
  r.latest = value;
  const before = r.t;
  const s = throttleStep(r.t, value, now(), final);
  r.t = s.t;
  if (r.timer !== undefined) { clearTimeout(r.timer); r.timer = undefined; }
  if (send(value, s.send, final && s.send) === false && s.send) r.t = before;
  if (s.waitMs !== undefined) {
    r.timer = setTimeout(() => {
      r.timer = undefined;
      if (!el.isConnected) return;
      const v = r.latest;
      // The trailing send of a value resting mid-gesture: remembered, so a key
      // still repeating is still throttled.
      if (v === r.t?.sent) return;
      const prev = r.t;
      r.t = { sent: v, at: now() };
      if (send(v, true, false) === false) r.t = prev;
    }, s.waitMs);
  }
}

/** A strip or the warm–cool slider taken up again (a pointer down on it, or
 *  focus): what it sent last is forgotten, so the same value chosen again is
 *  sent again — the entity may have moved since. */
export function forgetSent(e: Event): void {
  const el = e.currentTarget as Element | null;
  if (!el) return;
  // A pointer's press focuses the slider after its own input has been sent:
  // only focus from the keyboard starts a gesture.
  if (e.type === 'focus') {
    try { if (!el.matches(':focus-visible')) return; } catch { return; }
  }
  const r = rates.get(el);
  if (r?.timer !== undefined) return; // a trailing send still to go: it is this gesture's
  rates.delete(el);
}

export function buttonDown(e: PointerEvent, info: ButtonInfo, a: DesignActions): void {
  const el = e.currentTarget as HTMLElement | null;
  if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
  // A second pointer on a button being pressed is ignored; a press left over
  // from a card taken off the page mid-press is ended, so the button works.
  const old = live.get(el);
  if (old) { if (stillPressed(el, old)) return; finish(el, old); }
  suppressed.delete(el);
  const l: Live = { pointerId: e.pointerId, info, a, press: pressBegin({ x: e.clientX, y: e.clientY, now: now(), dim: info.dim, on: info.on, pct: info.pct }) };
  live.set(el, l);
  try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already up */ }
  if (info.dim) {
    l.timer = setTimeout(() => {
      l.timer = undefined;
      if (!stillPressed(el, l)) { if (live.get(el) === l) finish(el, l); return; }
      const s = shapeOf(el);
      const h = pressHold(l.press, now() + 1, s.axis, s.rtl);
      l.press = h.press;
      if (h.heldNow) held(el, l);
    }, HOLD_MS);
  }
}

function held(el: Element, l: Live): void {
  l.a.hold(l.info.entityId, true);
  // A finger resting keeps the held look: asked again while the press lasts.
  l.keep = setInterval(() => {
    if (!stillPressed(el, l)) { if (live.get(el) === l) finish(el, l); else if (l.keep !== undefined) clearInterval(l.keep); return; }
    l.a.hold(l.info.entityId, true);
  }, PENDING_MS / 2);
  try { navigator.vibrate?.(15); } catch { /* not every browser has it */ }
}

export function buttonMove(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  const l = el && live.get(el);
  if (!el || !l || l.pointerId !== e.pointerId) return;
  // Measured only while the hold may still fire here (a late timer); held, the axis is fixed.
  const s = l.press.held || !l.press.dim ? undefined : shapeOf(el);
  const r = pressMove(l.press, { x: e.clientX, y: e.clientY, now: now(), height: el.clientHeight, width: el.clientWidth, ...s });
  l.press = r.press;
  if (r.heldNow) held(el, l);
  // Held, the drag is the button's: a swipe handler on the page does not see it.
  if (l.press.held) e.stopPropagation();
  if (r.show === undefined) return;
  l.a.dim(l.info.entityId, r.show, r.send === true);
  // A finger that rests on a value not sent yet: send it SEND_MS after the last.
  if (l.trail !== undefined) clearTimeout(l.trail);
  l.trail = r.send ? undefined : setTimeout(() => {
    l.trail = undefined;
    if (!stillPressed(el, l)) return;
    const f = pressFlush(l.press, now());
    l.press = f.press;
    if (f.send !== undefined) l.a.dim(l.info.entityId, f.send, true);
  }, Math.max(0, SEND_MS - (now() - l.press.sentAt)));
}

export function buttonUp(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  const l = el && live.get(el);
  if (!el || !l || l.pointerId !== e.pointerId) return;
  const r = pressEnd(l.press);
  // The click after this release, if one comes, is this press's: not again.
  suppressed.add(el);
  if (r.send !== undefined) l.a.dim(l.info.entityId, r.send, true);
  finish(el, l);
  if (r.tap) {
    markAct(el);
    if (l.info.act) l.info.act(); else l.a.tap(l.info.entityId);
  }
}

/** A cancelled press (the page scrolled, the capture was lost): no click
 *  follows; a held drag sends the brightness it showed, so what is drawn is
 *  what was asked for. */
export function buttonCancel(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  const l = el && live.get(el);
  if (!el || !l || l.pointerId !== e.pointerId) return;
  const r = pressEnd(l.press);
  if (!r.tap) suppressed.add(el);
  if (r.send !== undefined) l.a.dim(l.info.entityId, r.send, true);
  finish(el, l);
}

/** Not passive: once a dimming press is held, the page must not scroll under it
 *  either way, nor a swipe handler above the card see the drag (a sideways one
 *  could read as a swipe between views). */
export const buttonTouchMove = {
  handleEvent(e: TouchEvent): void {
    const l = e.currentTarget ? live.get(e.currentTarget as Element) : undefined;
    if (!l?.press.held) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  },
  passive: false,
};

/** A long press opens no menu on a dimming button. */
export const noMenu = (e: Event): void => e.preventDefault();

/** A click: Enter, Space or a script (`detail` 0) press the button; a click
 *  that ends a pointer press is not one, since its release already acted (or
 *  was held or wandered); a pointer click with no press seen here (a browser
 *  that sent none) still is. */
export function buttonClick(e: MouseEvent, entityId: string, a: DesignActions, act?: () => void): void {
  e.stopPropagation();
  const el = e.currentTarget as Element | null;
  if (el && suppressed.has(el)) {
    suppressed.delete(el);
    if (e.detail !== 0) return;
  }
  // Another button's release just acted, and this click is its finger's.
  if (clickIsGhost(e)) return;
  if (act) act(); else a.tap(entityId);
}

/** Arrow keys on a dimming button change its brightness: shown at once, sent
 *  at most every `SEND_MS` while a key repeats, the last value always. */
export function buttonKey(e: KeyboardEvent, info: ButtonInfo, a: DesignActions): void {
  const pct = info.dim ? dimKey(e.key, info.on, info.pct) : undefined;
  if (pct === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  rated(e.currentTarget as Element, pct, false, (v, send) => a.dim(info.entityId, v, send));
}

/** The warm–cool slider's `input` (while dragging or on a key) and `change`
 *  (the end). Its value is a stop's index (`kelvinStops` over `range`), so it
 *  steps on the 50s and reaches both ends; sent at most every `SEND_MS`, the
 *  last always. */
export function kelvinInput(e: Event, entityId: string, range: [number, number], a: DesignActions, final: boolean): void {
  const el = e.target as HTMLInputElement;
  const stops = kelvinStops(range);
  const i = Math.round(Number(el.value));
  if (!Number.isFinite(i)) return;
  const k = stops[Math.max(0, Math.min(stops.length - 1, i))];
  rated(el, k, final, (v, send) => a.kelvin(entityId, v, send));
}

/** The colour, saturation, white and speed strips' `input` and `change`: the
 *  value is degrees (0–359), a percent (0–100), or a speed stop's index over
 *  `stops`; sent at most every `SEND_MS`, the last always. */
export function stripInput(e: Event, entityId: string, kind: 'hue' | 'saturation' | 'white' | 'speed', stops: readonly number[] | undefined, a: DesignActions, final: boolean): void {
  const el = e.target as HTMLInputElement;
  const i = Math.round(Number(el.value));
  if (!Number.isFinite(i)) return;
  const v = stops ? stops[Math.max(0, Math.min(stops.length - 1, i))] : Math.max(0, Math.min(kind === 'hue' ? 359 : 100, i));
  rated(el, v, final, (x, send, end) => {
    if (kind === 'hue') a.hue(entityId, x, send);
    else if (kind === 'saturation') a.saturation(entityId, x, send);
    else if (kind === 'white') a.white(entityId, x, send);
    else return a.speed(entityId, x, send, end);
  });
}

/** A brightness slider (`of: brightness`) held by a pointer: from its
 *  `pointerdown` to its `change` (or, when the value never moved, the
 *  pointer's release). */
const gripped = new WeakSet<Element>();
/** Where a held brightness slider's thumb was last moved to, not sent yet. */
const dragged = new WeakMap<Element, number>();

/** A held brightness slider let go at `v`: sent once, and the keys' rate
 *  starts from it, so a `change` for the same value after it sends nothing. */
function sendRelease(el: Element, entityId: string, v: number, a: DesignActions): void {
  const r = rates.get(el);
  if (r?.timer !== undefined) clearTimeout(r.timer);
  rates.set(el, { t: { sent: v, at: now() }, latest: v });
  a.dim(entityId, v, true);
}

/** A brightness slider's `pointerdown`: held, its pending value stays however
 *  long the thumb rests (`actions.grip`). Let go by the `change` that follows
 *  the release, or by the release itself a moment later when no `change` has
 *  come — then the thumb's last place is sent, if it moved: a browser may fire
 *  that `change` a task later, a cancelled press none. The release sends the
 *  last value exactly once either way. */
export function sliderGrip(e: PointerEvent, entityId: string, a: DesignActions): void {
  const el = e.currentTarget as HTMLInputElement | null;
  if (!el || el.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
  gripped.add(el);
  a.grip(entityId, true);
  const up = (ev: PointerEvent): void => {
    if (ev.pointerId !== e.pointerId) return;
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
    // The release's own `change` usually comes before this runs, and sends and
    // lets go itself; when it has not, the last place moved to is sent here.
    setTimeout(() => {
      if (!gripped.delete(el)) return;
      const v = dragged.get(el);
      dragged.delete(el);
      if (v !== undefined) sendRelease(el, entityId, v, a);
      a.grip(entityId, false);
    }, 0);
  };
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
}

/** A brightness slider's `input` and `change`. Dragged by a pointer: shown
 *  while it moves, sent once, on the release (`change`). By keys (each fires
 *  `input` then `change`): shown at once and sent at most every `SEND_MS`
 *  while a key repeats, the last value always — the `change` after an `input`
 *  adds nothing. A `change` with no `input` before it (a script) sends. */
export function brightnessInput(e: Event, entityId: string, a: DesignActions, final: boolean): void {
  const el = e.target as HTMLInputElement;
  const v = Number(el.value);
  if (!Number.isFinite(v)) return;
  if (gripped.has(el)) {
    if (!final) { dragged.set(el, v); a.dim(entityId, v, false); return; }
    // One call per release, whatever was sent before: the light may have
    // moved since. The keys' rate starts from it.
    gripped.delete(el);
    dragged.delete(el);
    sendRelease(el, entityId, v, a);
    a.grip(entityId, false);
    return;
  }
  if (final && rates.get(el)?.latest === v) return;
  rated(el, v, final, (x, send) => a.dim(entityId, x, send));
}

/** The stepper's − and + by arrow keys too: up or right raises, down or left
 *  lowers; a key held down shows every step and sends at most every `SEND_MS`. */
export function stepperKey(e: KeyboardEvent, entityId: string, up: number, down: number, a: DesignActions): void {
  const t = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? up : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? down : undefined;
  if (t === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  const group = (e.currentTarget as Element).parentElement ?? (e.currentTarget as Element);
  rated(group, t, false, (v, send) => a.setTemperature(entityId, v, send));
}
