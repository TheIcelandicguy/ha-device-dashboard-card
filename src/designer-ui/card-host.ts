/**
 * The designer's real cards — the workbench's one tile and the preview — made
 * the same way, here and only here.
 *
 * `syncCard` keeps either card in step with what its element was last given.
 *
 * The card element is the one the card bundle already defined on the page:
 * `document.createElement('ha-device-dashboard')`, never an import (that would
 * pull the card into this bundle). Each one starts `inert` (the browser's own
 * property: no input reaches it, and the card's guards refuse scripted taps), so
 * nothing on it switches a device until the preview's Live controls says so.
 *
 * Two of the card's own fields are set from here, because config cannot reach
 * them: `_discoveryNoticeDismissed` and `_delegateNoticeDismissed`. Those notices
 * are dismissed per browser, and a designer card is not a dashboard. The
 * headless check (`npm run check:designer`) asserts that neither card shows a
 * notice, so a rename in the card is caught there.
 *
 * A panel design is drawn on the panel card instead, `hdd-room-panel`
 * (`PANEL_TAG`), which the card bundle defines too: `mountCard` and `syncCard`
 * take the tag, and a card of another tag in `host` is replaced. The panel card
 * has no notices, so none are turned off on it.
 *
 * DOM code, not pure; imports nothing from the card.
 */
import type { HomeAssistant } from 'custom-card-helpers';
import type { HADeviceDashboardConfig } from '../types';

/** What a designer card is handed: the dashboard card's config, or the panel card's. */
export type CardConfig = HADeviceDashboardConfig | Record<string, unknown>;

/** The dashboard card's tag, and the panel card's (`ROOM_TAG_DEFAULT`). */
export const CARD_TAG = 'ha-device-dashboard';
export const PANEL_TAG = 'hdd-room-panel';

/** What the designer needs of the card element. */
export interface DesignerCard extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(c: CardConfig): void;
  updateComplete?: Promise<unknown>;
  designRects?(): Array<{ path: string; rect: DOMRect; deviceId: string }>;
}

/** The card's own fields the designer sets; a rename in the card must be made here too. */
const NOTICES_OFF = { _discoveryNoticeDismissed: true, _delegateNoticeDismissed: true };

/** The card element is on the page (the card bundle defined it). */
export const cardDefined = (tag: string = CARD_TAG): boolean => !!customElements.get(tag);

/**
 * Create an inert card with this config and `hass`, put it in `host`, and turn
 * its notices off. `connectedCallback` reads the dismissals from localStorage,
 * so they are set after the card is connected.
 */
export function mountCard(host: HTMLElement, config: CardConfig, hass: HomeAssistant | undefined, tag: string = CARD_TAG): DesignerCard {
  const card = document.createElement(tag) as DesignerCard;
  card.inert = true;
  card.setConfig(config);
  card.hass = hass;
  host.appendChild(card);
  if (tag === CARD_TAG) Object.assign(card, NOTICES_OFF);
  return card;
}

/** One designer card and what it was last handed. Owned by the element that
 *  draws it; `syncCard` reads and writes it. */
export interface CardSync {
  card?: DesignerCard;
  /** What the config was last built from (compared item by item, by identity). */
  key?: unknown[];
  hass?: HomeAssistant;
  run: number;
}

export const newCardSync = (): CardSync => ({ run: 0 });

/**
 * Keep the card in `host` in step: create it once (`mountCard`, inert), hand it
 * `configFn()` when `next.key` changed and `next.hass` when that did, then wait
 * until it has drawn. Resolves `{ hassChanged }` once drawn — the caller then
 * reads what it drew — or undefined when there was nothing to do (`again` asks
 * to wait for a draw anyway), no `host` (the caller passes null when it has
 * nothing to show), no card element on the page, or a newer call took over.
 *
 * It never touches `inert` after creating the card: the workbench's card stays
 * inert, and the preview's belongs to Live controls, which sets it after this
 * returns its promise (the card exists by then: everything up to the first
 * `await` runs at once).
 */
export async function syncCard(host: HTMLElement | null, s: CardSync, configFn: () => CardConfig,
  next: { key: unknown[]; hass: HomeAssistant | undefined; again?: boolean; tag?: string }): Promise<{ hassChanged: boolean } | undefined> {
  const tag = next.tag ?? CARD_TAG;
  if (!host || !cardDefined(tag)) {
    // Forget a card that has left the page, never one still attached: with no
    // host to ask (the pane not drawn yet this render), `isConnected` is the
    // only test, and forgetting a live card would mount a second one.
    if (s.card && !(host ? host.contains(s.card) : s.card.isConnected)) s.card = undefined;
    return undefined;
  }
  const configChanged = !s.key || s.key.length !== next.key.length || next.key.some((v, i) => v !== s.key![i]);
  const hassChanged = next.hass !== s.hass;
  if (s.card && !host.contains(s.card)) s.card = undefined;
  // A design of the other kind: its card goes, and the other card is mounted.
  if (s.card && s.card.localName !== tag) { s.card.remove(); s.card = undefined; }
  const created = !s.card;
  const card = s.card ??= mountCard(host, configFn(), next.hass, tag);
  if (!created) {
    if (configChanged) card.setConfig(configFn());
    if (hassChanged) card.hass = next.hass;
  }
  if (!created && !configChanged && !hassChanged && !next.again) return undefined;
  s.key = next.key;
  s.hass = next.hass;
  const run = ++s.run;
  await card.updateComplete;
  await new Promise(r => requestAnimationFrame(() => r(undefined)));
  return run === s.run ? { hassChanged } : undefined;
}

/**
 * Close the card's detail sheet when one is open; true when it was. A live
 * preview opens the sheet on a tile tap, and the card closes it on an Escape
 * that reaches `window` — which the designer stops at its dialog, so the
 * preview asks here instead.
 */
export function closeDetailSheet(card: DesignerCard | undefined): boolean {
  const c = card as (DesignerCard & { _detailDevice?: string | null; _closeDetailSheet?: () => void }) | undefined;
  if (!c?._detailDevice) return false;
  if (typeof c._closeDetailSheet === 'function') c._closeDetailSheet();
  else c._detailDevice = null;
  return true;
}
