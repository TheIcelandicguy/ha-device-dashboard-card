/**
 * The designer's real cards — the workbench's one tile and the preview — made
 * the same way, here and only here.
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
 * DOM code, not pure; imports nothing from the card.
 */
import type { HomeAssistant } from 'custom-card-helpers';
import type { HADeviceDashboardConfig } from '../types';

/** What the designer needs of the card element. */
export interface DesignerCard extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(c: HADeviceDashboardConfig): void;
  updateComplete?: Promise<unknown>;
  designRects?(): Array<{ path: string; rect: DOMRect; deviceId: string }>;
}

/** The card's own fields the designer sets; a rename in the card must be made here too. */
const NOTICES_OFF = { _discoveryNoticeDismissed: true, _delegateNoticeDismissed: true };

/** The card element is on the page (the card bundle defined it). */
export const cardDefined = (): boolean => !!customElements.get('ha-device-dashboard');

/**
 * Create an inert card with this config and `hass`, put it in `host`, and turn
 * its notices off. `connectedCallback` reads the dismissals from localStorage,
 * so they are set after the card is connected.
 */
export function mountCard(host: HTMLElement, config: HADeviceDashboardConfig, hass: HomeAssistant | undefined): DesignerCard {
  const card = document.createElement('ha-device-dashboard') as DesignerCard;
  card.inert = true;
  card.setConfig(config);
  card.hass = hass;
  host.appendChild(card);
  Object.assign(card, NOTICES_OFF);
  return card;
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
