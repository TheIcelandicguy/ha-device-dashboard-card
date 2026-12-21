/**
 * `hdd-dz-preview` — the design being edited, drawn on a few of the user's own
 * devices as the dashboard would draw it.
 *
 * One real `<ha-device-dashboard>` (made by `card-host.ts`, inert) showing the
 * devices `pickPreviewDevices` chooses: the ones the user pinned, then one per
 * distinct number of channels, then an unavailable one. Its config is the user's
 * narrowed to those devices with the draft at the card rung (`previewConfig`), so
 * a device the draft does not fit shows its normal tile — and the pane says so,
 * in one line, rather than leaving the user guessing. It is handed the new
 * design on every history move (an edit, an undo, a redo), so it redraws with
 * the workbench.
 *
 * "Live controls" turns `inert` off on this card only — never the workbench
 * tile — and the line "Controls now switch real devices." shows for as long as
 * it is on. It starts off every time the pane is created and whenever another
 * design is opened (`designId` changes). With it on, a tap on a tile opens the
 * card's own detail sheet inside the pane (Escape closes it here, since the
 * designer keeps Escape from reaching `window`), and a more-info request is
 * stopped at the pane: Home Assistant would open that dialog beneath the
 * designer, out of sight.
 *
 * In the phone layout the preview is a tab. When it is hidden (`shown` goes
 * false: another tab chosen, or the designer narrowed onto another tab) Live
 * controls turns off and the card is inert again — a hidden preview must not
 * keep switching real devices out of sight. Coming back finds it off.
 *
 * Properties: `design`, `hass`, `config` (the designer's working copy),
 * `profiles` (the kinds the design is for), `designId`, `shown` (false while
 * the phone layout hides it; true by default). Sends no events: the
 * preview never edits the design.
 *
 * May import pure modules only; never the card, the editor, tiles or the detail
 * sheet.
 */
import { LitElement, html, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import type { HomeAssistant } from 'custom-card-helpers';
import type { DeviceProfile, HADevice, HADeviceDashboardConfig, TileDesign } from '../types';
import type { States } from '../channels';
import { validateDesign } from '../designer/validate';
import { pickPreviewDevices } from './preview-pick';
import { devicesOfKinds, discoverDevices, roomLabel } from './shell-model';
import { previewConfig } from './bench-model';
import { cardDefined, closeDetailSheet, mountCard, type DesignerCard } from './card-host';
import { controlStyles, previewStyles } from './styles';

type Config = HADeviceDashboardConfig;

/** How many devices the preview shows, pinned ones included. */
export const PREVIEW_MAX = 4;
/** The coalescing window of the card's sensor-only renders, plus a margin. */
const SENSOR_SETTLE_MS = 2200;

export class HddDzPreview extends LitElement {
  @property({ attribute: false }) design?: TileDesign;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) config?: Config;
  @property({ attribute: false }) profiles: DeviceProfile[] = [];
  @property({ attribute: false }) designId?: string;
  /** False while the phone layout shows another tab. */
  @property({ attribute: false }) shown = true;

  @state() private _pinned: string[] = [];
  @state() private _live = false;
  /** Names of shown devices the draft draws nothing on, once the card settled. */
  @state() private _missing: string[] = [];

  private _card?: DesignerCard;
  private _cardKey?: unknown[];
  private _sentHass?: HomeAssistant;
  private _sync = 0;
  private _settleTimer?: ReturnType<typeof setTimeout>;
  private _fleetKey?: { hass: unknown; config: unknown; profiles: unknown };
  private _kindDevices: HADevice[] = [];
  private _shown: HADevice[] = [];
  private _seenDesignId?: string;

  disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._settleTimer);
  }

  protected willUpdate(changed: PropertyValues): void {
    // Another design opened in the same element: Live controls starts off again.
    if (changed.has('designId') && this.designId !== this._seenDesignId) {
      if (this._seenDesignId !== undefined) { this._live = false; this._pinned = []; }
      this._seenDesignId = this.designId;
    }
    if (changed.has('shown') && !this.shown && this._live) this._setLive(false);
    const cfg = this.config ?? ({} as Config);
    if (this._fleetKey?.hass !== this.hass || this._fleetKey?.config !== cfg || this._fleetKey?.profiles !== this.profiles) {
      this._fleetKey = { hass: this.hass, config: cfg, profiles: this.profiles };
      this._kindDevices = devicesOfKinds(discoverDevices(this.hass, cfg), cfg, this.profiles ?? []);
      const ids = new Set(this._kindDevices.map(d => d.device_id));
      if (this._pinned.some(id => !ids.has(id))) this._pinned = this._pinned.filter(id => ids.has(id));
    }
    // Already of the design's kinds (by the editor's override too): no type filter here.
    this._shown = pickPreviewDevices(this._kindDevices, (this.hass?.states ?? {}) as States, [], this._pinned, PREVIEW_MAX);
  }

  protected updated(): void {
    void this._syncCard();
  }

  // ── the card ────────────────────────────────────────────────────────────

  /** Create the card once; hand it the narrowed config when the design, config
   *  or devices change and `hass` when that does; keep `inert` in step with
   *  Live controls; then see which devices the draft was drawn on. */
  private async _syncCard(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.prev-host');
    if (!host || !this.design || !this._shown.length || !cardDefined()) {
      if (this._card && !host?.contains(this._card)) this._card = undefined;
      return;
    }
    const ids = this._shown.map(d => d.device_id);
    const key = [this.design, this.config, ids.join('\n')];
    const configChanged = !this._cardKey || key.some((v, i) => v !== this._cardKey![i]);
    const hassChanged = this.hass !== this._sentHass;
    if (this._card && !host.contains(this._card)) this._card = undefined;
    const created = !this._card;
    if (!this._card) this._card = mountCard(host, previewConfig(this.config, ids, this.design), this.hass);
    else {
      if (configChanged) this._card.setConfig(previewConfig(this.config, ids, this.design));
      if (hassChanged) this._card.hass = this.hass;
    }
    this._card.inert = !this._live;
    if (!created && !configChanged && !hassChanged) return;
    this._cardKey = key;
    this._sentHass = this.hass;
    const run = ++this._sync;
    await this._card.updateComplete;
    await new Promise(r => requestAnimationFrame(() => r(undefined)));
    if (run !== this._sync) return;
    this._readMissing();
    if (hassChanged) {
      // A sensor-only push is drawn up to ~2 s later; look again after it.
      clearTimeout(this._settleTimer);
      this._settleTimer = setTimeout(() => this._readMissing(), SENSOR_SETTLE_MS);
    }
  }

  /** The shown devices the card drew no part of the draft on. */
  private _readMissing(): void {
    const card = this._card;
    if (!card?.isConnected) return;
    const drawn = new Set((card.designRects?.() ?? []).map(r => r.deviceId));
    const missing = this._shown.filter(d => !drawn.has(d.device_id)).map(d => d.name);
    if (missing.join('\n') !== this._missing.join('\n')) this._missing = missing;
  }

  // ── controls ────────────────────────────────────────────────────────────

  private _setLive(on: boolean): void {
    this._live = on;
    if (this._card) {
      this._card.inert = !on;
      // An inert card hides its sheet only at its next render; close it now.
      if (!on) closeDetailSheet(this._card);
    }
  }

  private _pin(id: string): void {
    if (id && !this._pinned.includes(id) && this._pinned.length < PREVIEW_MAX) this._pinned = [...this._pinned, id];
  }

  private _unpin(id: string): void {
    this._pinned = this._pinned.filter(p => p !== id);
  }

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && closeDetailSheet(this._card)) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  /** Home Assistant would open more-info beneath the designer's modal. */
  private _stopMoreInfo = (e: Event): void => { e.stopPropagation(); };

  // ── render ──────────────────────────────────────────────────────────────

  private _renderPins(): TemplateResult {
    const byId = new Map(this._kindDevices.map(d => [d.device_id, d]));
    const free = this._kindDevices.filter(d => !this._pinned.includes(d.device_id));
    const full = this._pinned.length >= PREVIEW_MAX;
    return html`
      <div class="pin">
        <label for="dz-pin">Pin a device</label>
        <select id="dz-pin" ?disabled=${!free.length || full}
          @change=${(e: Event) => { const s = e.target as HTMLSelectElement; this._pin(s.value); s.value = ''; }}>
          <option value="" selected>${full ? `${PREVIEW_MAX} pinned` : free.length ? 'Choose…' : 'No other device'}</option>
          ${free.map(d => html`<option value=${d.device_id}>${d.name} · ${roomLabel(d.area ?? '')}</option>`)}
        </select>
      </div>
      ${this._pinned.length ? html`
        <ul class="pins" aria-label="Pinned devices">${this._pinned.map(id => {
          const name = byId.get(id)?.name ?? id;
          return html`<li class="chip pinned" data-id=${id}>${name}<button type="button" class="quiet unpin"
            aria-label="Unpin ${name}" @click=${() => this._unpin(id)}>×</button></li>`;
        })}</ul>` : nothing}`;
  }

  private _status(): string {
    if (!this.design || !this._shown.length || !cardDefined()) return '';
    if ('errors' in validateDesign(this.design)) return 'The design has an error, so the card draws its error tile.';
    return this._missing.length
      ? `Where the design does not fit a device, that device shows its normal tile: ${this._missing.join(', ')}.`
      : '';
  }

  protected render(): TemplateResult {
    if (!this.design) return html`<p class="note">No design is open.</p>`;
    const names = this._shown.map(d => d.name).join(', ');
    const status = this._status();
    return html`
      <section class="preview" aria-labelledby="dz-prev-h" @keydown=${this._onKeydown} @hass-more-info=${this._stopMoreInfo}>
        <div class="prev-head">
          <h3 id="dz-prev-h">Preview</h3>
          <label class="live">
            <input type="checkbox" id="dz-live" .checked=${this._live}
              @change=${(e: Event) => this._setLive((e.target as HTMLInputElement).checked)}>
            Live controls
          </label>
        </div>
        ${this._live ? html`<p class="live-warn" role="status">Controls now switch real devices.</p>` : nothing}
        ${this._renderPins()}
        ${!this._kindDevices.length ? html`<p class="note warn prev-empty">No devices of this kind</p>`
          : !cardDefined() ? html`<p class="note warn prev-empty">The card is not loaded on this page, so the preview cannot be shown.</p>`
          : html`
            <p class="sr" id="dz-prev-desc">The design on ${names}.${this._live ? ''
              : ' The preview cannot be read by a screen reader; the outline lists the design\'s parts.'}</p>
            <div class="prev-host ${this._live ? 'live' : ''}" aria-describedby="dz-prev-desc"></div>`}
        ${status ? html`<p class="note prev-fit">${status}</p>` : nothing}
      </section>`;
  }

  static styles = [controlStyles, previewStyles];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-dz-preview': HddDzPreview }
}
