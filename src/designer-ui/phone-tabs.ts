/**
 * The tile designer below 700 px: which of its four panels shows. Pure — no DOM.
 *
 * On a narrow designer the tile (and the device picker, the breadcrumb and the
 * line under the tile) stays at the top, and Parts, Outline, Settings and
 * Preview take turns under it, one at a time, behind a tab strip. Which tab is
 * showing is view state, never config. At 700 px and wider every panel shows as
 * on a desktop and there is no tab strip: `panelShown` is then true for all.
 *
 * "Narrow" is the designer's own box (its dialog's), not a device check: below
 * 700 px wide, or below 500 px tall — a phone turned on its side is wide enough
 * for the desktop layout but has no room for its columns' height. The height is
 * the tallest seen at the current width (`sizeAfter`), so a keyboard that
 * shrinks the page does not count, and height alone never switches the layout
 * while a field has focus (`narrowAfter`).
 *
 * Also what a press on a part in Parts is (`partPress`): on a phone a finger
 * swipes the list, taps a part to add it, and holds one before dragging it.
 */

export type DzTab = 'parts' | 'outline' | 'settings' | 'blanks' | 'preview';

export const DZ_TABS: ReadonlyArray<{ id: DzTab; label: string }> = [
  { id: 'parts', label: 'Parts' },
  { id: 'outline', label: 'Outline' },
  { id: 'settings', label: 'Settings' },
  { id: 'preview', label: 'Preview' },
];

/** A panel's tabs: Blanks after Settings. */
export const PANEL_TABS: ReadonlyArray<{ id: DzTab; label: string }> = [
  ...DZ_TABS.slice(0, 3), { id: 'blanks', label: 'Blanks' }, ...DZ_TABS.slice(3),
];

/** The tabs a design shows: a panel's, else the four. */
export function tabsFor(panel: boolean): ReadonlyArray<{ id: DzTab; label: string }> {
  return panel ? PANEL_TABS : DZ_TABS;
}

/** The tab a design opens on. */
export const DEFAULT_TAB: DzTab = 'parts';

/** Below this many px of the designer's width the panels become tabs. */
export const NARROW_BELOW = 700;
/** …and below this many px of its height (a phone on its side). */
export const SHORT_BELOW = 500;

/** True below 700 px wide or 500 px tall. A width of 0 (not laid out yet) is
 *  not narrow, and a height of 0 or none is not short. */
export function isNarrow(width: number, height = 0): boolean {
  return width > 0 && (width < NARROW_BELOW || (height > 0 && height < SHORT_BELOW));
}

/** The designer's size as the layout reads it: its width, and the tallest it
 *  has been at that width. */
export interface SizeSeen { width: number; tallest: number }

/** The size after a resize. A new width starts over; at the same width only
 *  a taller height counts, so a keyboard opening — which shrinks the height
 *  and leaves the width — never makes the designer "short". */
export function sizeAfter(prev: SizeSeen | undefined, width: number, height: number): SizeSeen {
  if (!prev || Math.round(prev.width) !== Math.round(width)) return { width, tallest: height };
  return height > prev.tallest ? { width, tallest: height } : prev;
}

/**
 * Whether the layout is narrow after a resize. Width below 700 px always is.
 * Height is read as `seen.tallest` (`sizeAfter`), and height alone never
 * switches a wide layout to narrow while the user is typing in a field of the
 * designer (`typing`): swapping layouts would take the field away mid-word.
 */
export function narrowAfter(seen: SizeSeen, narrow: boolean, typing: boolean): boolean {
  if (seen.width > 0 && seen.width < NARROW_BELOW) return true;
  const short = isNarrow(seen.width, seen.tallest);
  if (short && !narrow && typing) return false;
  return short;
}

/** Whether a focused element is one a user types into or picks from: a text,
 *  number or other typed input (not a checkbox, radio, button, range or colour
 *  picker), a select or a textarea. */
export function isTypingTarget(tag: string, type?: string | null): boolean {
  const t = tag.toLowerCase();
  if (t === 'textarea' || t === 'select') return true;
  if (t !== 'input') return false;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image', 'hidden']
    .includes((type ?? 'text').toLowerCase());
}

/** What happened, as far as the chosen tab is concerned. */
export type TabEvent =
  | { kind: 'choose'; tab: DzTab }          // the user picked a tab
  | { kind: 'tile-tap'; hit: boolean }      // a tap on the tile; `hit` when it selected a part
  | { kind: 'crumb' }                       // a breadcrumb selected a part of the tile
  | { kind: 'outline' }                     // a row of the outline was selected
  | { kind: 'add' }                         // a part was added from Parts (tap or drag)
  | { kind: 'removed' }                     // Settings' Remove part removed the selected part
  | { kind: 'open' }                        // another design was opened
  | { kind: 'width'; narrow: boolean }      // the designer crossed 700 px
  | { kind: 'sheet-tap' }                   // the handle over the tab strip: a tap, Enter or Space
  | { kind: 'sheet-drag'; dy: number };     // …a drag on it, `dy` px down (negative: up)

const isTab = (t: unknown): t is DzTab => PANEL_TABS.some(x => x.id === t);

/**
 * The tab after an event. Adding a part keeps the user where they are (on
 * Parts, to add the next one); selecting a part on the tile or by its
 * breadcrumb shows its Settings; the outline keeps its own tab, where the move
 * buttons are; another design starts on Parts; crossing 700 px keeps the tab.
 * Remove part in Settings shows the Outline, where the parent it selects — and
 * focuses — is.
 */
export function tabAfter(tab: DzTab, ev: TabEvent): DzTab {
  switch (ev.kind) {
    case 'choose': return isTab(ev.tab) ? ev.tab : tab;
    case 'tile-tap': return ev.hit ? 'settings' : tab;
    case 'crumb': return 'settings';
    case 'removed': return 'outline';
    case 'open': return DEFAULT_TAB;
    default: return tab;
  }
}

/**
 * The tab a key moves to in the tab strip — Left / Right (wrapping), Home and
 * End — or undefined when the key is not the strip's. A key with Alt, Ctrl or
 * Meta never is: Alt+Arrow moves the selected part, Ctrl+Z undoes.
 */
export function tabByKey(tab: DzTab, key: string, mods: { alt?: boolean; ctrl?: boolean; meta?: boolean } = {},
  tabs: ReadonlyArray<{ id: DzTab }> = DZ_TABS): DzTab | undefined {
  if (mods.alt || mods.ctrl || mods.meta) return undefined;
  const i = Math.max(0, tabs.findIndex(t => t.id === tab));
  const n = tabs.length;
  if (key === 'ArrowRight') return tabs[(i + 1) % n].id;
  if (key === 'ArrowLeft') return tabs[(i - 1 + n) % n].id;
  if (key === 'Home') return tabs[0].id;
  if (key === 'End') return tabs[n - 1].id;
  return undefined;
}

/** Whether a panel shows: always when wide; when narrow, only the chosen tab's,
 *  and none while the panels are collapsed under their handle. */
export function panelShown(panel: DzTab, tab: DzTab, narrow: boolean, collapsed = false): boolean {
  return !narrow || (!collapsed && panel === tab);
}

/** How far a drag on the handle must go, down or up, to collapse or open the panels. */
export const SHEET_DRAG = 24;
/** A press on the handle that moves less than this is a tap; from it, a drag. */
export const SHEET_TAP_SLOP = 8;

/**
 * A finished press on the handle: a tap while it stayed within `SHEET_TAP_SLOP`
 * (`far`, the furthest it went), else a drag that ended `dy` px down — which
 * only counts from `SHEET_DRAG`, so a short drag does nothing and is never
 * also a tap.
 */
export function handleGesture(far: number, dy: number): TabEvent {
  return far < SHEET_TAP_SLOP ? { kind: 'sheet-tap' } : { kind: 'sheet-drag', dy };
}

/**
 * Whether the phone layout's panels are collapsed after an event, leaving the
 * tile block and the tab strip with its handle. A tap on the handle toggles; a
 * drag of `SHEET_DRAG` or more down collapses and up opens; a tab pressed opens
 * on that tab; another design opens; leaving the narrow layout clears it, so it
 * is never remembered. Anything else — a tile tap that picks Settings, an add —
 * leaves it as it is.
 */
export function sheetAfter(collapsed: boolean, ev: TabEvent): boolean {
  switch (ev.kind) {
    case 'sheet-tap': return !collapsed;
    case 'sheet-drag': return ev.dy >= SHEET_DRAG ? true : ev.dy <= -SHEET_DRAG ? false : collapsed;
    case 'choose': return false;
    case 'open': return false;
    case 'width': return ev.narrow ? collapsed : false;
    default: return collapsed;
  }
}

/**
 * How far to scroll (added to `scrollTop`) so a focused field can be seen
 * between the sticky tile (`visibleTop`) and the bottom of what is visible —
 * the top of the on-screen keyboard (`visibleBottom`). A field already wholly
 * inside stays put (0); otherwise its middle goes to the middle of that gap, or,
 * when it is taller than the gap, its top to the gap's top. No gap: 0.
 */
export function fieldScrollDelta(field: { top: number; bottom: number }, visibleTop: number, visibleBottom: number): number {
  if (visibleBottom <= visibleTop) return 0;
  if (field.top >= visibleTop && field.bottom <= visibleBottom) return 0;
  if (field.bottom - field.top > visibleBottom - visibleTop) return field.top - visibleTop;
  return (field.top + field.bottom) / 2 - (visibleTop + visibleBottom) / 2;
}

/** How far a press must move before it is a drag. */
export const DRAG_START = 4;
/** How long a finger rests on a part in the phone layout before it can drag it. */
export const HOLD_MS = 350;
/** How far that finger may wander meanwhile and still be holding. */
export const HOLD_SLOP = 8;

/** A press on a part in Parts, so far: `wait` (a tap if lifted now), `held`
 *  (the hold is complete: the next move drags), `drag`, or `scroll` (the
 *  browser scrolls the list; the press is over). */
export type PressState = 'wait' | 'held' | 'drag' | 'scroll';

/** Only a finger in the phone layout has to hold before it drags a part. */
export function pressNeedsHold(pointerType: string, narrow: boolean): boolean {
  return narrow && pointerType === 'touch';
}

/**
 * What a press on a part in Parts is, from the pointer, the layout, the time
 * since it went down (ms) and how far it has moved from there (px). In the
 * phone layout a finger that moves more than `HOLD_SLOP` before `HOLD_MS` is
 * scrolling the list; one that stays put that long is held, and a move of
 * `DRAG_START` from then on drags the part. A mouse, a pen, and a finger in the
 * wide layout drag after `DRAG_START`, with no hold.
 */
export function partPress(p: { pointerType: string; narrow: boolean; elapsed: number; moved: number; held: boolean }): PressState {
  if (!pressNeedsHold(p.pointerType, p.narrow)) return p.moved >= DRAG_START ? 'drag' : 'wait';
  if (p.held) return p.moved >= DRAG_START ? 'drag' : 'held';
  if (p.moved > HOLD_SLOP) return 'scroll';
  return p.elapsed >= HOLD_MS ? 'held' : 'wait';
}

/**
 * A press on a part in Parts after one pointer move: `distance` is how far the
 * pointer now is from where it went down, `far` the furthest it had been before
 * this move, `held` whether the hold was already complete. Returns the press's
 * state and the new `far` and `held`, which the next move passes back.
 *
 * - The hold is decided before this move counts: a finger that stayed within
 *   `HOLD_SLOP` for `HOLD_MS` is held even when the hold timer has not fired yet
 *   (a busy page runs it late), so the move after it drags rather than scrolls.
 * - `far` only grows, so a finger that went past `HOLD_SLOP` and came back is
 *   still scrolling, and its release adds nothing (`pressRelease`).
 */
export function pressAfterMove(p: { pointerType: string; narrow: boolean; elapsed: number; far: number; distance: number; held: boolean }):
  { state: PressState; far: number; held: boolean } {
  const base = { pointerType: p.pointerType, narrow: p.narrow, elapsed: p.elapsed };
  const held = p.held || partPress({ ...base, moved: p.far, held: false }) === 'held';
  const far = Math.max(p.far, p.distance);
  return { state: partPress({ ...base, moved: far, held }), far, held };
}

/** Whether the page must not scroll under this press: in the phone layout a
 *  finger scrolls the list until its hold is complete, never after (so a part
 *  can be dragged up onto the sticky tile); every other press blocks it from the
 *  start, as the parts' `touch-action: none` does outside the phone layout. */
export function pressBlocksScroll(p: { pointerType: string; narrow: boolean; state: PressState }): boolean {
  if (!pressNeedsHold(p.pointerType, p.narrow)) return true;
  return p.state === 'held' || p.state === 'drag';
}

/** What lifting the pointer does: a tap adds the part (the button's click),
 *  a drag drops it, a completed hold that never moved does nothing. */
export function pressRelease(state: PressState): 'add' | 'drop' | 'nothing' {
  return state === 'wait' ? 'add' : state === 'drag' ? 'drop' : 'nothing';
}

/** Whether a part's click adds it. A press whose release adds nothing (a drag,
 *  a hold, a scroll) suppresses the click that may follow, however late — a
 *  finger's click can come a task or more after its pointerup — until the next
 *  press. A click with `detail` 0 (Enter, Space, or a script) is never a
 *  pointer's, and always adds. */
export function paletteClickAdds(suppressed: boolean, detail: number): boolean {
  return !suppressed || detail === 0;
}

/** The phone bar's second line scrolls sideways: the classes that fade the
 *  edge where more of it is hidden — 'fade-start' (scrolled away from the
 *  start), 'fade-end' (more past the end), both, or '' when it all fits. */
export function moreFade(scrollLeft: number, clientWidth: number, scrollWidth: number): string {
  const out: string[] = [];
  if (scrollLeft > 1) out.push('fade-start');
  if (scrollLeft + clientWidth < scrollWidth - 1) out.push('fade-end');
  return out.join(' ');
}

/** Live controls may stay on only while the preview can be seen: a hidden
 *  preview must not keep switching real devices out of sight. */
export function liveAllowed(tab: DzTab, narrow: boolean, collapsed = false): boolean {
  return panelShown('preview', tab, narrow, collapsed);
}
