/**
 * `hdd-dz-preview` — the design being edited, drawn on a few of the user's own
 * devices as the dashboard would draw it.
 *
 * One real `<ha-device-dashboard>` (made by `card-host.ts`, inert) showing the
 * devices `pickPreviewDevices` chooses: the ones the user pinned, then one per
 * distinct number of channels, then an unavailable one. Its config is the user's
 * narrowed to those devices with the draft at the card rung (`previewConfig`), so
 * a device the draft does not fit shows its normal tile — and the pane says so,
 * in one line, rather than leaving the user guessing. A draft wider than one
 * column is drawn on two columns, on the first device only, among the others'
 * one-column tiles (see `previewConfig`), and a plain caption above the card names
 * that device (`previewSpanNote`): the card orders the tiles itself, so the wide
 * one is not always drawn first. A design that reads one device's entities by
 * id (`designTie`'s `owner`) is drawn on that device alone, with a caption
 * saying so (`previewTieNote`; or that the design does not apply to that
 * device's kind) and Pin a device aria-disabled with the reason: on any other
 * device it would show that device's readings. Two or more owners, or one not
 * on this card, narrow nothing and are said in the caption; so does a design
 * marked `own_only: false`, which is meant to show those readings everywhere. It is handed the new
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
 * A canvas design also gets one more tile, 150 px wide (`NARROW_TILE`), on the
 * first device: a wall panel's tile, where its cells are smallest, so a
 * switch too small to press is seen before publishing. It is its own inert card
 * with the workbench's one-device config (`benchConfig`), never live — Live
 * controls is for the tiles above it — and the host's width is set so the
 * card's tile, measured, is 150 px. Under it, a plain note names up to three
 * parts a finger would find hard to press at that size (`tooSmallLines`, a
 * Per channel block judged on that device's channels). A Row / Column design
 * has no such tile.
 *
 * A free design (`free: true`) belongs to no device: the preview draws it as
 * Special tiles does, on a card drawing no device tile (`previewConfigFree`), captioned
 * "As it shows in Special tiles.", and on a second card at a 150 px tile ("On a
 * 150 px tile.", the same width correction), rows or canvas. Live controls
 * works on the first card only; the narrow one is never live. There are no pins
 * (no device to pin) and no line about devices the draft does not fit. A free
 * canvas gets the same advice under its narrow tile.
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
 * A panel is drawn on the panel card (`hdd-room-panel`, `PANEL_TAG`) at its
 * screen's pixels, scaled down to fit the pane (a CSS transform), with Live
 * controls as for any design; no pins, no narrow tile. A panel with pages has
 * a page strip (Main and each page): the page pressed is set on the card
 * (its `page`, which an inert card holds), it follows the workbench's page,
 * and with Live controls on a go button or a More box turns the card itself,
 * which the strip follows (`hdd-panel-page`).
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
import { errorHead } from './model';
import { pickPreviewDevices } from './preview-pick';
import { createFleetCache, roomLabel } from './shell-model';
import { FREE_PREVIEW_CAPTION, FREE_PREVIEW_NARROW, benchConfig, designTie, isFree, entityOwnersOf, pinsTiedText, previewConfig, previewConfigFree, previewSpanNote, previewTieNote, tiedTo, type DesignTie } from './bench-model';
import { NARROW_TILE, isCanvas, tooSmallLines } from './canvas-model';
import { createRegistryCache } from './from-device';
import { compiledFor, namedEntities } from '../designer/compile';
import { resolveRoles } from '../designer/roles';
import { PANEL_TAG, cardDefined, closeDetailSheet, newCardSync, syncCard } from './card-host';
import { isPanel, panelBenchConfig, panelScale, scaleText, screenOf, screenText } from './panel-model';
import { pageNames, pageTitle } from './panel-blanks';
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
  /** A panel's chosen use's fill, which the panel card draws with. */
  @property({ attribute: false }) fill?: Readonly<Record<string, unknown>>;
  /** False while the phone layout shows another tab. */
  @property({ attribute: false }) shown = true;
  /** A panel: the page the workbench is on, which the preview follows. */
  @property({ attribute: false }) page = '';
  /** A panel: the page the preview card shows (its page strip's, or what a
   *  press on the card turned it to with Live controls on). */
  @state() private _page = '';
  /** Panel cards already listened to for their page turns. */
  private _pageHeard = new WeakSet<Element>();

  @state() private _pinned: string[] = [];
  @state() private _live = false;
  /** Names of shown devices the draft draws nothing on, once the card settled. */
  @state() private _missing: string[] = [];
  /** A panel: the scale it is drawn at to fit the pane. */
  @state() private _fit = 1;
  private _panelWatch?: ResizeObserver;
  private _panelObserved?: Element;

  /** The preview card (`syncCard`). Its `inert` is Live controls' alone. */
  private _cs = newCardSync();
  /** The canvas design's narrow tile (`NARROW_TILE`), always inert. */
  private _ns = newCardSync();
  /** The narrow tile's host width, px, as last measured to give a 150 px tile. */
  private _narrowW = NARROW_TILE + 32;
  /** The narrow tile's advice, for what it was worked out from. */
  private _small?: { key: unknown[]; lines: string[] };
  private _settleTimer?: ReturnType<typeof setTimeout>;
  /** Discovery, worked out once per change that can alter it, not per `hass` push. */
  private _fc = createFleetCache();
  private _kindDevices: HADevice[] = [];
  private _shown: HADevice[] = [];
  /** Who the design's fixed entities belong to; its `owner`, when there is one,
   *  is the only device shown. */
  private _tie: DesignTie<HADevice> = designTie(undefined, new Map());
  /** The caption for a design that reads entities by id (`previewTieNote`). */
  private _tieLine?: string;
  private _seenDesignId?: string;

  disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._settleTimer);
    this._panelWatch?.disconnect();
    this._panelWatch = undefined;
    this._panelObserved = undefined;
  }

  protected willUpdate(changed: PropertyValues): void {
    // Another design opened in the same element: Live controls starts off again.
    if (changed.has('designId') && this.designId !== this._seenDesignId) {
      if (this._seenDesignId !== undefined) { this._live = false; this._pinned = []; }
      this._seenDesignId = this.designId;
    }
    if (changed.has('shown') && !this.shown && this._live) this._setLive(false);
    // A panel's page: the workbench's when it turns; the main one when the page goes.
    if (changed.has('page')) this._page = this.page;
    if (this._page && !(isPanel(this.design) && pageNames(this.design!).includes(this._page))) this._page = '';
    if (isFree(this.design)) {
      // A free tile belongs to no device: no device to show, pin or tie it to.
      this._kindDevices = []; this._shown = []; this._pinned = []; this._tieLine = ''; this._missing = [];
      return;
    }
    const kinds = this._fc.ofKinds(this.hass, this.config, this.profiles ?? []);
    if (kinds !== this._kindDevices) {
      this._kindDevices = kinds;
      const ids = new Set(kinds.map(d => d.device_id));
      if (this._pinned.some(id => !ids.has(id))) this._pinned = this._pinned.filter(id => ids.has(id));
    }
    // Already of the design's kinds (by the editor's override too): no type filter
    // here. Read on every push: which device is online is in the states.
    this._shown = pickPreviewDevices(this._kindDevices, (this.hass?.states ?? {}) as States, [], this._pinned, PREVIEW_MAX);
    // A design that reads one device's own entities by id is shown on that
    // device alone: on any other it would show that device's readings. The same
    // lookup as the workbench's and Use on's, over every discovered device.
    this._tie = designTie(this.design, entityOwnersOf(this.design, this._fc.devices(this.hass, this.config)));
    const owner = this._tie.owner;
    const alone = tiedTo(this._tie);
    if (alone) this._shown = [alone];
    this._tieLine = previewTieNote(this._tie, !!owner && this._kindDevices.some(d => d.device_id === owner.device_id));
  }

  protected updated(): void {
    void this._syncCard();
    void this._syncNarrow();
    const pane = isPanel(this.design) ? this.renderRoot.querySelector('.preview') ?? undefined : undefined;
    if (pane !== this._panelObserved) {
      this._panelWatch ??= new ResizeObserver(() => this._measurePanel());
      if (this._panelObserved) this._panelWatch.unobserve(this._panelObserved);
      if (pane) this._panelWatch.observe(pane);
      this._panelObserved = pane;
    }
    if (pane) this._measurePanel();
  }

  /** The scale a panel is drawn at: what fits the pane's width. */
  private _measurePanel(): void {
    const pane = this._panelObserved as HTMLElement | undefined;
    const screen = isPanel(this.design) ? screenOf(this.design) : undefined;
    if (!pane || !screen) return;
    const cs = getComputedStyle(pane);
    const w = pane.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    if (!(w > 0)) return;
    const fit = panelScale(screen, w);
    if (fit !== this._fit) this._fit = fit;
  }

  /** The narrow tile: drawn on the first shown device for a canvas design only,
   *  inert, and its host widened or narrowed until the card's tile is 150 px. */
  private async _syncNarrow(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.prev-narrow-host');
    const design = this.design, id = this._shown[0]?.device_id;
    // A panel has no narrow tile: it is one screen.
    if (isPanel(design)) return;
    if (host) host.style.width = `${this._narrowW}px`;
    // A free design: its 150 px tile, rows or canvas, as Special tiles draws it.
    const free = isFree(design);
    const drawn = free
      ? await syncCard(host, this._ns, () => previewConfigFree(this.config, design!, { narrow: true }),
        { key: [design, this.config, 'free'], hass: this.hass })
      : await syncCard(host && design && id && isCanvas(design) ? host : null, this._ns, () => benchConfig(this.config, id!, design!),
        { key: [design, this.config, id], hass: this.hass });
    // A free design's tile is measured on every update, not only after a draw:
    // the phone layout draws it while its tab is hidden (nothing to measure),
    // and showing the tab draws nothing new.
    if ((!drawn && !free) || !host || !this._ns.card) return;
    for (let i = 0; i < 3; i++) {
      const tile = this._ns.card?.shadowRoot?.querySelector('.tile')?.getBoundingClientRect().width;
      if (!tile || Math.abs(tile - NARROW_TILE) <= 0.5) return;
      this._narrowW = Math.max(NARROW_TILE, Math.round((this._narrowW + NARROW_TILE - tile) * 2) / 2);
      host.style.width = `${this._narrowW}px`;
      await this._ns.card?.updateComplete;
      await new Promise(r => requestAnimationFrame(() => r(undefined)));
    }
  }

  // ── the card ────────────────────────────────────────────────────────────

  /** Keep the card in step (`syncCard`: the narrowed config when the design,
   *  config or devices change, `hass` when that does); keep `inert` in step with
   *  Live controls; then see which devices the draft was drawn on. */
  private async _syncCard(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.prev-host');
    const design = this.design;
    const ids = this._shown.map(d => d.device_id);
    const free = isFree(design);
    const drawing = isPanel(design)
      ? syncCard(host, this._cs, () => panelBenchConfig(design!, this.fill), { key: [design, this.fill], hass: this.hass, tag: PANEL_TAG })
      : free
      ? syncCard(host, this._cs, () => previewConfigFree(this.config, design!, { narrow: false }),
        { key: [design, this.config, 'free'], hass: this.hass })
      : syncCard(design && ids.length ? host : null, this._cs, () => previewConfig(this.config, ids, design!),
        { key: [design, this.config, ids.join('\n')], hass: this.hass });
    // The card exists by now (syncCard creates it before it first waits).
    if (this._cs.card) this._cs.card.inert = !this._live;
    // A panel card shows the strip's page (`page`, held while it is inert; an
    // edit keeps it while Live controls is on), and says when a press turned
    // it, so the strip follows. Set on a card's first sight too, the main page
    // included, so the card knows from the start it is the designer's copy.
    const pc = this._cs.card as (HTMLElement & { page?: string }) | undefined;
    if (pc && isPanel(design) && pc.localName === PANEL_TAG) {
      const fresh = !this._pageHeard.has(pc);
      if (fresh) { pc.addEventListener('hdd-panel-page', this._onCardPage); this._pageHeard.add(pc); }
      if (fresh || pc.page !== this._page) pc.page = this._page;
    }
    const drawn = await drawing;
    if (!drawn || free) return;
    this._readMissing();
    if (drawn.hassChanged) {
      // A sensor-only push is drawn up to ~2 s later; look again after it.
      clearTimeout(this._settleTimer);
      this._settleTimer = setTimeout(() => this._readMissing(), SENSOR_SETTLE_MS);
    }
  }

  /** The shown devices the card drew no part of the draft on. */
  private _readMissing(): void {
    const card = this._cs.card;
    if (!card?.isConnected) return;
    const drawn = new Set((card.designRects?.() ?? []).map(r => r.deviceId));
    const missing = this._shown.filter(d => !drawn.has(d.device_id)).map(d => d.name);
    if (missing.join('\n') !== this._missing.join('\n')) this._missing = missing;
  }

  // ── controls ────────────────────────────────────────────────────────────

  private _onCardPage = (e: Event): void => {
    const p = (e as CustomEvent<{ page?: string }>).detail?.page;
    if (typeof p === 'string' && p !== this._page) this._page = p;
  };

  private _setLive(on: boolean): void {
    this._live = on;
    const card = this._cs.card;
    if (card) {
      card.inert = !on;
      // An inert card hides its sheet only at its next render; close it now.
      if (!on) closeDetailSheet(card);
    }
  }

  private _pin(id: string): void {
    if (id && !this._pinned.includes(id) && this._pinned.length < PREVIEW_MAX) this._pinned = [...this._pinned, id];
  }

  private _unpin(id: string): void {
    this._pinned = this._pinned.filter(p => p !== id);
  }

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && closeDetailSheet(this._cs.card)) {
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
    // Shown on its owner alone: pins would do nothing, so they say so and stay
    // focusable (aria-disabled, never disabled) rather than quietly doing nothing.
    const tied = tiedTo(this._tie);
    const why = tied ? pinsTiedText(tied.name) : undefined;
    return html`
      <div class="pin">
        <label for="dz-pin">Pin a device</label>
        <select id="dz-pin" ?disabled=${!tied && (!free.length || full)} aria-disabled=${tied ? 'true' : nothing}
          aria-describedby=${why ? 'dz-pin-why' : nothing}
          @change=${(e: Event) => { const s = e.target as HTMLSelectElement; if (!tied) this._pin(s.value); s.value = ''; }}>
          <option value="" selected>${full ? `${PREVIEW_MAX} pinned` : free.length ? 'Choose…' : 'No other device'}</option>
          ${free.map(d => html`<option value=${d.device_id}>${d.name} · ${roomLabel(d.area ?? '')}</option>`)}
        </select>
      </div>
      ${this._pinned.length ? html`
        <ul class="pins" aria-label="Pinned devices">${this._pinned.map(id => {
          const name = byId.get(id)?.name ?? id;
          return html`<li class="chip pinned" data-id=${id}>${name}<button type="button" class="quiet unpin"
            aria-label="Unpin ${name}" aria-disabled=${tied ? 'true' : nothing} aria-describedby=${why ? 'dz-pin-why' : nothing}
            @click=${() => { if (!tied) this._unpin(id); }}>×</button></li>`;
        })}</ul>` : nothing}
      ${why ? html`<p class="note pin-why" id="dz-pin-why">${why}</p>` : nothing}`;
  }

  private _status(): string {
    if (!this.design || (!this._shown.length && !isFree(this.design)) || !cardDefined()) return '';
    // compiledFor: validated once per design object, not on every push.
    const v = compiledFor(this.design);
    if (!v.ok) return `${errorHead(v.errors.length)}.`;
    return this._missing.length
      ? `Where the design does not fit a device, that device shows its normal tile: ${this._missing.join(', ')}.`
      : '';
  }

  /** The advice under the narrow tile: worked out again only when the design,
   *  the device, its states or the config change. */
  /** Entity names on a free tile, as Add from a device gives them. */
  private _reg = createRegistryCache();

  private _smallLines(): string[] {
    const design = this.design, device = this._shown[0];
    // A free canvas is judged as drawn: it has no Per channel block, so one channel.
    const free = isFree(design);
    if (!design || (!device && !free) || !isCanvas(design)) return [];
    const key = [design, device, this.hass?.states, this.config];
    const m = this._small;
    if (m && m.key.every((v, i) => v === key[i])) return m.lines;
    const channels = device ? resolveRoles(device, (this.hass?.states ?? {}) as States, this.config ?? ({} as Config)).channels.length : 1;
    // A free tile's parts are named by their entity, as the outline names them ("Ofn stepper").
    const names = free ? this._reg.names(this.hass as never, namedEntities(design)) : undefined;
    const lines = tooSmallLines(design, { tileWidth: NARROW_TILE, channels, names });
    this._small = { key, lines };
    return lines;
  }

  protected render(): TemplateResult {
    if (!this.design) return html`<p class="note">No design is open.</p>`;
    if (isPanel(this.design)) return this._renderPanel();
    if (isFree(this.design)) return this._renderFree();
    const names = this._shown.map(d => d.name).join(', ');
    const status = this._status();
    // Two columns, one tile wide and the others one column: say which. The card
    // orders the tiles itself, so the wide one — the first device given — is
    // named rather than placed.
    const wide = previewSpanNote(this.design, this._shown[0]?.name);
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
        ${!this._kindDevices.length ? html`<p class="note warn prev-empty">No device of this kind is on this dashboard.</p>`
          : !cardDefined() ? html`<p class="note warn prev-empty">The card is not loaded on this page, so the preview cannot be shown.</p>`
          : html`
            <p class="sr" id="dz-prev-desc">The design on ${names}.${this._live ? ''
              : ' The preview cannot be read by a screen reader; the outline lists the design\'s parts.'}</p>
            ${wide ? html`<p class="note prev-wide">${wide}</p>` : nothing}
            ${this._tieLine ? html`<p class="note prev-tied">${this._tieLine}</p>` : nothing}
            <div class="prev-host ${this._live ? 'live' : ''}" role="group" aria-label="Preview tiles" aria-describedby="dz-prev-desc"></div>
            ${isCanvas(this.design) && this._shown.length ? html`
              <p class="note prev-narrow-cap" id="dz-prev-narrow-h">${this._shown[0].name} on a narrow tile (${NARROW_TILE} px), as a wall panel shows it.</p>
              <div class="prev-narrow-host" role="group" aria-labelledby="dz-prev-narrow-h"></div>
              ${this._smallLines().length ? html`<p class="note prev-small">${this._smallLines().join(' ')}</p>` : nothing}` : nothing}`}
        ${status ? html`<p class="note prev-fit">${status}</p>` : nothing}
      </section>`;
  }

  /** Live controls, as a device design's preview draws it. */
  private _renderLive(): TemplateResult {
    return html`
      <label class="live">
        <input type="checkbox" id="dz-live" .checked=${this._live}
          @change=${(e: Event) => this._setLive((e.target as HTMLInputElement).checked)}>
        Live controls
      </label>`;
  }

  /** A panel: the panel card at its screen's size, scaled to fit the pane. */
  private _renderPanel(): TemplateResult {
    const status = this._status();
    const screen = screenOf(this.design);
    const s = this._fit;
    return html`
      <section class="preview" aria-labelledby="dz-prev-h" @keydown=${this._onKeydown} @hass-more-info=${this._stopMoreInfo}>
        <div class="prev-head">
          <h3 id="dz-prev-h">Preview</h3>
          ${this._renderLive()}
        </div>
        ${this._live ? html`<p class="live-warn" role="status">Controls now switch real devices.</p>` : nothing}
        ${!cardDefined(PANEL_TAG) ? html`<p class="note warn prev-empty">The card is not loaded on this page, so the preview cannot be shown.</p>`
          : html`
            <p class="note prev-panel-cap" id="dz-prev-panel-h">As a display shows it: ${screenText(screen)}${s < 1 ? `, shown at ${scaleText(s)}` : ''}.</p>
            ${this._renderPages()}
            <div class="prev-panel-frame" style="width:${screen.width * s}px;height:${screen.height * s}px">
              <div class="prev-host ${this._live ? 'live' : ''}" role="group" aria-labelledby="dz-prev-panel-h"
                style="width:${screen.width}px;height:${screen.height}px;transform:scale(${s})"></div>
            </div>`}
        ${status ? html`<p class="note prev-fit">${status}</p>` : nothing}
      </section>`;
  }

  /** A panel with pages: Main and each page by title; the one pressed is
   *  what the preview card shows. */
  private _renderPages(): TemplateResult | typeof nothing {
    const d = this.design!;
    const names = pageNames(d);
    if (!names.length) return nothing;
    return html`
      <div class="page-strip prev-pages" role="group" aria-label="Pages in Preview">
        ${['', ...names].map(p => html`<button type="button" class="page-btn" data-page=${p} aria-pressed=${p === this._page ? 'true' : 'false'}
          @click=${() => { this._page = p; }}>${p ? pageTitle(d, p) : 'Main'}</button>`)}
      </div>`;
  }

  /** A free design: the draft as Special tiles draws it, then at 150 px. */
  private _renderFree(): TemplateResult {
    const status = this._status();
    const small = this._smallLines();
    return html`
      <section class="preview" aria-labelledby="dz-prev-h" @keydown=${this._onKeydown} @hass-more-info=${this._stopMoreInfo}>
        <div class="prev-head">
          <h3 id="dz-prev-h">Preview</h3>
          ${this._renderLive()}
        </div>
        ${this._live ? html`<p class="live-warn" role="status">Controls now switch real devices.</p>` : nothing}
        ${!cardDefined() ? html`<p class="note warn prev-empty">The card is not loaded on this page, so the preview cannot be shown.</p>`
          : html`
            <p class="note prev-free-cap" id="dz-prev-free-h">${FREE_PREVIEW_CAPTION}</p>
            <div class="prev-host ${this._live ? 'live' : ''}" role="group" aria-labelledby="dz-prev-free-h"></div>
            <p class="note prev-narrow-cap" id="dz-prev-narrow-h">${FREE_PREVIEW_NARROW}</p>
            <div class="prev-narrow-host" role="group" aria-labelledby="dz-prev-narrow-h"></div>
            ${small.length ? html`<p class="note prev-small">${small.join(' ')}</p>` : nothing}`}
        ${status ? html`<p class="note prev-fit">${status}</p>` : nothing}
      </section>`;
  }

  static styles = [controlStyles, previewStyles];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-dz-preview': HddDzPreview }
}
