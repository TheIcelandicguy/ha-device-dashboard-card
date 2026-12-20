/**
 * The tile designer — entry of the second bundle, `ha-device-dashboard-designer.js`.
 *
 * Loaded on demand by `src/designer-loader.ts` when someone presses "Design
 * tiles" in the editor, never by the card itself. It registers `hdd-designer`, a
 * full-screen overlay the editor appends to `document.body`.
 *
 * The overlay is a native modal `<dialog>`: that puts it in the browser's top
 * layer, above Home Assistant's edit dialog whether that dialog is stacked by
 * z-index or is itself a top-layer `<dialog>` — a later modal is always the
 * topmost — and it makes the page beneath inert while it is open. Escape and the
 * Close button both end in the dialog's `close` event, which is the one place
 * the overlay tears itself down.
 *
 * May import pure modules only; never the card, the editor, tiles or the detail
 * sheet (that would pull the card into this bundle).
 *
 * Properties: `hass`, `config`. Events (bubbling, composed):
 *   `hdd-designer-config` — `detail: { config }`, a config whose `designs` /
 *                           `design` keys the editor should take.
 *   `hdd-designer-close`  — the overlay closed and removed itself.
 */
import { LitElement, html, css } from 'lit';
import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import type { HomeAssistant } from 'custom-card-helpers';
import { BUILD_TAG } from '../build-tag';
import type { HADeviceDashboardConfig } from '../types';

/** The element that has focus, looking through open shadow roots. */
function deepActiveElement(): HTMLElement | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el instanceof HTMLElement ? el : null;
}

export class HddDesigner extends LitElement {
  /** Compared by the loader with the card's own tag; a mismatch is refused. */
  static buildTag = BUILD_TAG;

  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) config?: HADeviceDashboardConfig;

  private _returnFocus: HTMLElement | null = null;
  private _closed = false;
  private _inertGuard?: MutationObserver;

  /**
   * Create the overlay, put it on document.body and wire its events. The
   * editor calls this once `loadDesigner` says 'ok', so the opening code lives
   * here, in the bundle that is only fetched on demand, and not in the card's.
   *
   * `onConfig` gets each config the designer sends — a plain object, never
   * anything else; the caller decides which keys it takes. `onClose` runs once,
   * after the overlay has removed itself. `returnFocus` is where focus goes on
   * close; by default, whatever had it when the overlay opened.
   */
  static open(o: {
    hass?: HomeAssistant;
    config?: HADeviceDashboardConfig;
    onConfig?: (config: Record<string, unknown>) => void;
    onClose?: () => void;
    returnFocus?: HTMLElement | null;
  }): HddDesigner {
    const el = document.createElement('hdd-designer');
    el.hass = o.hass;
    el.config = o.config;
    el.addEventListener('hdd-designer-config', (e) => {
      const c = (e as CustomEvent<{ config?: unknown } | undefined>).detail?.config;
      if (c && typeof c === 'object' && !Array.isArray(c)) o.onConfig?.(c as Record<string, unknown>);
    });
    if (o.onClose) el.addEventListener('hdd-designer-close', o.onClose, { once: true });
    document.body.appendChild(el);
    if (o.returnFocus) el._returnFocus = o.returnFocus;
    return el;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._returnFocus = deepActiveElement();
    // Older Home Assistant dialogs (mwc-dialog) trap focus with blocking-elements,
    // which sets `inert` on every new sibling of their ancestors — this element
    // included, since it sits on document.body. An inert ancestor would make the
    // modal unusable, so the attribute is not allowed to stay.
    this.removeAttribute('inert');
    this._inertGuard = new MutationObserver(() => { if (this.hasAttribute('inert')) this.removeAttribute('inert'); });
    this._inertGuard.observe(this, { attributes: true, attributeFilter: ['inert'] });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._inertGuard?.disconnect();
  }

  protected firstUpdated(_changed: PropertyValues): void {
    const dlg = this._dialog;
    if (!dlg) return;
    try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    this.renderRoot.querySelector<HTMLElement>('.close')?.focus();
  }

  private get _dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  /** Close from code or the Close button. Escape closes the dialog natively. */
  close(): void {
    const dlg = this._dialog;
    if (dlg?.open) dlg.close();
    else this._onClosed();
  }

  /** Home Assistant's own dialogs close on an Escape that reaches `document`;
   *  this one is for the overlay only. The browser's cancel still runs, since
   *  stopping propagation does not prevent the default action. */
  private _onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') e.stopPropagation();
  }

  private _onClosed(): void {
    if (this._closed) return;
    this._closed = true;
    this.dispatchEvent(new CustomEvent('hdd-designer-close', { bubbles: true, composed: true }));
    this.remove();
    const back = this._returnFocus;
    this._returnFocus = null;
    if (back?.isConnected) back.focus();
  }

  protected render() {
    return html`
      <dialog aria-labelledby="dz-title" @keydown=${this._onKeydown} @close=${this._onClosed}>
        <header>
          <h2 id="dz-title">Tile designer</h2>
          <button class="close" type="button" @click=${() => this.close()}>Close</button>
        </header>
        <main>
          <p>Your tile designs will appear here.</p>
        </main>
      </dialog>`;
  }

  static styles = css`
    :host { display: contents; }
    dialog {
      position: fixed; inset: 0;
      width: 100vw; height: 100vh; max-width: none; max-height: none;
      margin: 0; padding: 0; border: 0; box-sizing: border-box;
      background: #0f0f12; color: #e8e8ee;
      font-family: 'DM Sans', system-ui, sans-serif;
      display: flex; flex-direction: column;
    }
    dialog:not([open]) { display: none; }
    dialog::backdrop { background: rgba(0, 0, 0, 0.6); }
    header {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      background: #17171c;
    }
    h2 { margin: 0; flex: 1; font-size: 16px; font-weight: 600; letter-spacing: 0.02em; }
    .close {
      font: inherit; font-size: 13px; color: inherit; cursor: pointer;
      background: #25252f; border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 8px; padding: 6px 14px;
    }
    .close:hover { background: #2e2e3a; }
    .close:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
    main { flex: 1; overflow: auto; padding: 24px 16px; }
    main p { margin: 0; color: #9a9aa8; font-size: 14px; }
  `;
}

if (!customElements.get('hdd-designer')) customElements.define('hdd-designer', HddDesigner);

declare global {
  interface HTMLElementTagNameMap { 'hdd-designer': HddDesigner }
}
