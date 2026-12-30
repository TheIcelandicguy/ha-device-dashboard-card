/**
 * The pointer and key handling of a free tile's or a panel's acting parts,
 * bound by `render.ts` on the elements it draws, so a host writes no pointer
 * code: it implements `DesignActions` and nothing else. Every decision (the
 * hold, the slop, the drag's brightness, the send rate) is `press.ts`'s; this
 * file only reads events and keeps the press in progress, per element.
 *
 * A tap is the button's own `click`, so Enter and Space press it as they press
 * any button, and a press that was held or wandered past the slop suppresses
 * the click that follows. A dimming button (`dim: true` on a dimmable light)
 * held `HOLD_MS` then dragged up or down sets brightness through
 * `actions.dim`; the held look comes and goes through `actions.hold`.
 *
 * Touch: a button's `touch-action` is `pan-y` on a page that scrolls (the main
 * card), so a quick swipe over it still scrolls the dashboard; once the hold
 * has fired, a non-passive `touchmove` listener stops the scroll, so the drag
 * dims instead. On a panel's screen-sized canvas (`dz-cv-fit`) the CSS makes it
 * `none`: that screen never scrolls.
 *
 * Reads no state and imports nothing from a host: what a part shows comes from
 * its `DrawNode`, what it does from the host's `DesignActions`.
 */
import type { DesignActions } from './render';
import { HOLD_MS, dimKey, pressBegin, pressEnd, pressHold, pressMove, sendDue, type Press } from './press';

/** What a button's handlers need from its drawn node. */
export interface ButtonInfo { entityId: string; dim: boolean; on: boolean; pct: number }

interface Live { pointerId: number; press: Press; info: ButtonInfo; a: DesignActions; timer?: ReturnType<typeof setTimeout> }

const live = new WeakMap<Element, Live>();
/** A button whose next click is not a tap (the press was held or wandered). */
const suppressed = new WeakSet<Element>();
/** A warm–cool slider's last value sent and when. */
const kelvinSent = new WeakMap<Element, { k: number; at: number }>();

const now = () => Date.now();

function finish(el: Element, l: Live): void {
  if (l.timer !== undefined) clearTimeout(l.timer);
  live.delete(el);
  if (l.press.held) l.a.hold(l.info.entityId, false);
}

export function buttonDown(e: PointerEvent, info: ButtonInfo, a: DesignActions): void {
  const el = e.currentTarget as HTMLElement | null;
  if (!el || live.has(el) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  suppressed.delete(el);
  const l: Live = { pointerId: e.pointerId, info, a, press: pressBegin({ x: e.clientX, y: e.clientY, now: now(), dim: info.dim, on: info.on, pct: info.pct }) };
  if (info.dim) {
    try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already up */ }
    l.timer = setTimeout(() => {
      if (live.get(el) !== l) return;
      const h = pressHold(l.press, now() + 1);
      l.press = h.press;
      if (h.heldNow) held(l);
    }, HOLD_MS);
  }
  live.set(el, l);
}

function held(l: Live): void {
  l.a.hold(l.info.entityId, true);
  try { navigator.vibrate?.(15); } catch { /* not every browser has it */ }
}

export function buttonMove(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  const l = el && live.get(el);
  if (!el || !l || l.pointerId !== e.pointerId) return;
  const r = pressMove(l.press, { x: e.clientX, y: e.clientY, now: now(), height: el.clientHeight });
  l.press = r.press;
  if (r.heldNow) held(l);
  if (r.show !== undefined) l.a.dim(l.info.entityId, r.show, r.send === true);
}

export function buttonUp(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  const l = el && live.get(el);
  if (!el || !l || l.pointerId !== e.pointerId) return;
  const r = pressEnd(l.press);
  if (!r.tap) suppressed.add(el);
  if (r.send !== undefined) l.a.dim(l.info.entityId, r.send, true);
  finish(el, l);
}

/** A cancelled press (the page scrolled, the capture was lost): nothing sent,
 *  and no click follows. */
export function buttonCancel(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  const l = el && live.get(el);
  if (!el || !l || l.pointerId !== e.pointerId) return;
  finish(el, l);
}

/** Not passive: once a dimming press is held, the page must not scroll under it. */
export const buttonTouchMove = {
  handleEvent(e: TouchEvent): void {
    const l = e.currentTarget ? live.get(e.currentTarget as Element) : undefined;
    if (l?.press.held && e.cancelable) e.preventDefault();
  },
  passive: false,
};

/** A long press opens no menu on a dimming button. */
export const noMenu = (e: Event): void => e.preventDefault();

/** The press itself: a click, a tap, Enter or Space. A click that ends a held
 *  or wandering pointer press is not one; a click with no pointer behind it
 *  (`detail` 0: a key or a script) always is. */
export function buttonClick(e: MouseEvent, entityId: string, a: DesignActions): void {
  e.stopPropagation();
  const el = e.currentTarget as Element | null;
  if (el && suppressed.has(el)) {
    suppressed.delete(el);
    if (e.detail !== 0) return;
  }
  a.tap(entityId);
}

/** Arrow keys on a dimming button change its brightness. */
export function buttonKey(e: KeyboardEvent, info: ButtonInfo, a: DesignActions): void {
  const pct = info.dim ? dimKey(e.key, info.on, info.pct) : undefined;
  if (pct === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  a.dim(info.entityId, pct, true);
}

/** The warm–cool slider's `input` (while dragging; sent at most every
 *  `SEND_MS`) and `change` (the end: sent unless it was the last sent). */
export function kelvinInput(e: Event, entityId: string, a: DesignActions, final: boolean): void {
  const el = e.target as HTMLInputElement;
  const k = Number(el.value);
  if (!Number.isFinite(k)) return;
  const last = kelvinSent.get(el);
  const t = now();
  const send = sendDue(k, last?.k, last?.at ?? 0, t, final);
  if (send) kelvinSent.set(el, { k, at: t });
  a.kelvin(entityId, k, send);
}

/** The stepper's − and + by arrow keys too: up or right raises, down or left lowers. */
export function stepperKey(e: KeyboardEvent, entityId: string, up: number, down: number, a: DesignActions): void {
  const t = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? up : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? down : undefined;
  if (t === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  a.setTemperature(entityId, t);
}
