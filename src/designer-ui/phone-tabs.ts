/**
 * The tile designer below 700 px: which of its four panels shows. Pure — no DOM.
 *
 * On a narrow designer the tile (and the device picker, the breadcrumb and the
 * line under the tile) stays at the top, and Parts, Outline, Settings and
 * Preview take turns under it, one at a time, behind a tab strip. Which tab is
 * showing is view state, never config. At 700 px and wider every panel shows as
 * on a desktop and there is no tab strip: `panelShown` is then true for all.
 *
 * "Narrow" is the designer's own width (its dialog's box), not a device check.
 */

export type DzTab = 'parts' | 'outline' | 'settings' | 'preview';

export const DZ_TABS: ReadonlyArray<{ id: DzTab; label: string }> = [
  { id: 'parts', label: 'Parts' },
  { id: 'outline', label: 'Outline' },
  { id: 'settings', label: 'Settings' },
  { id: 'preview', label: 'Preview' },
];

/** The tab a design opens on. */
export const DEFAULT_TAB: DzTab = 'parts';

/** Below this many px of the designer's width the panels become tabs. */
export const NARROW_BELOW = 700;

/** True below 700 px. A width of 0 (not laid out yet) is not narrow. */
export function isNarrow(width: number): boolean {
  return width > 0 && width < NARROW_BELOW;
}

/** What happened, as far as the chosen tab is concerned. */
export type TabEvent =
  | { kind: 'choose'; tab: DzTab }          // the user picked a tab
  | { kind: 'tile-tap'; hit: boolean }      // a tap on the tile; `hit` when it selected a part
  | { kind: 'crumb' }                       // a breadcrumb selected a part of the tile
  | { kind: 'outline' }                     // a row of the outline was selected
  | { kind: 'add' }                         // a part was added from Parts (tap or drag)
  | { kind: 'open' }                        // another design was opened
  | { kind: 'width'; narrow: boolean };     // the designer crossed 700 px

const isTab = (t: unknown): t is DzTab => DZ_TABS.some(x => x.id === t);

/**
 * The tab after an event. Adding a part keeps the user where they are (on
 * Parts, to add the next one); selecting a part on the tile or by its
 * breadcrumb shows its Settings; the outline keeps its own tab, where the move
 * buttons are; another design starts on Parts; crossing 700 px keeps the tab.
 */
export function tabAfter(tab: DzTab, ev: TabEvent): DzTab {
  switch (ev.kind) {
    case 'choose': return isTab(ev.tab) ? ev.tab : tab;
    case 'tile-tap': return ev.hit ? 'settings' : tab;
    case 'crumb': return 'settings';
    case 'open': return DEFAULT_TAB;
    default: return tab;
  }
}

/**
 * The tab a key moves to in the tab strip — Left / Right (wrapping), Home and
 * End — or undefined when the key is not the strip's. A key with Alt, Ctrl or
 * Meta never is: Alt+Arrow moves the selected part, Ctrl+Z undoes.
 */
export function tabByKey(tab: DzTab, key: string, mods: { alt?: boolean; ctrl?: boolean; meta?: boolean } = {}): DzTab | undefined {
  if (mods.alt || mods.ctrl || mods.meta) return undefined;
  const i = DZ_TABS.findIndex(t => t.id === tab);
  const n = DZ_TABS.length;
  if (key === 'ArrowRight') return DZ_TABS[(i + 1) % n].id;
  if (key === 'ArrowLeft') return DZ_TABS[(i - 1 + n) % n].id;
  if (key === 'Home') return DZ_TABS[0].id;
  if (key === 'End') return DZ_TABS[n - 1].id;
  return undefined;
}

/** Whether a panel shows: always when wide; when narrow, only the chosen tab's. */
export function panelShown(panel: DzTab, tab: DzTab, narrow: boolean): boolean {
  return !narrow || panel === tab;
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

/** Live controls may stay on only while the preview can be seen: a hidden
 *  preview must not keep switching real devices out of sight. */
export function liveAllowed(tab: DzTab, narrow: boolean): boolean {
  return panelShown('preview', tab, narrow);
}
