/**
 * `custom:hdd-room-panel` — one screen on one small wall display, drawn from a
 * panel design (`design:` with `panel: true`, filled in by `fill:`), by the
 * same engine that draws the dashboard's tile designs.
 *
 * A panel set up before panel designs — `title`, `temperature`, `humidity`,
 * `lights`, `heating` — still draws and presses as before: `legacyToDesign`
 * turns it into a design and its fill, part for part and in the same order
 * (the README lists what looks different).
 *
 * The box is the config's `height`, else the window's height below where the
 * card starts; the design's rows share it, so it never scrolls. It reads only
 * the entities its design and fill name and does no discovery, because these
 * displays are slow and the main card's work grows with the whole fleet. Every
 * press, hold and drag is the engine's (`src/designer/gestures.ts`); this file
 * makes the calls, keeps what a press asked for until Home Assistant answers,
 * and redraws only when something it shows changed.
 *
 * A design's `pages` are other screens of the same box: a More box or a `go`
 * button turns to one, `go: back` to the main one. The page shown (`_page`,
 * `''` the main one) is this element's alone: a new config, the card leaving
 * the page or `PAGE_IDLE_MS` with no pointer or key on it turn it back.
 *
 * `page`, set by the tile designer on its inert copies, asks for a page: it
 * turns there at once, and while the card is inert that page holds — a new
 * config, the card leaving the page and the idle timer leave it there. Not
 * inert (Live controls on), it turns by press and idle as a display does, but
 * a new config (an edit) keeps the page shown while the design has it. A card
 * never given `page` (a display) behaves as above. Every turn, however made,
 * is said as `hdd-panel-page` (`detail: { page }`), so the designer's page
 * strip can follow a press with Live controls on.
 */
import { LitElement, html, css, PropertyValues, TemplateResult } from 'lit';
import { translate } from './localize';
import { compiledFor, type CompiledDesign } from './designer/compile';
import { expandFree, type PanelFill } from './designer/expand';
import { renderDesign, colorValue, type DesignActions } from './designer/render';
import type { RoleLabels } from './designer/roles';
import type { States } from './channels';
import {
  buttonCall, cycleCall, effectCall, hueData, overlayPending, satData, pendingAsk, pendingDrop, pendingGrip, pendingHold, pendingNextExpiry, pendingSettle,
  speedCall, whiteData, type PendingMap, type PendingValues,
} from './designer/press';
import { TILE_NUMBERS, TOGGLE_ENTITY_DOMAINS } from './designer/validate';
import { readableError } from './designer/error-words';
import { designerStyles } from './styles/designer';
import {
  fillNames, goPage, panelHeight, panelSource, pickerEntry, stubConfig, watchedIds, PAGE_IDLE_MS, ROOM_TAG_DEFAULT,
  type RoomPanelConfig, type StatesLike,
} from './room-panel-logic';
import { HddRoomPanelEditor } from './room-panel-editor';

/** The element's tag: `ROOM_TAG` at build time (a second panel beside the
 *  first, under its own type), else `hdd-room-panel`. */
declare const __ROOM_TAG__: string | undefined;
const TAG = typeof __ROOM_TAG__ === 'string' ? __ROOM_TAG__ : ROOM_TAG_DEFAULT;
/** The card's editor follows the card's tag. */
const EDITOR_TAG = `${TAG}-editor`;

interface PanelHass {
  states: StatesLike;
  language?: string;
  callService(domain: string, service: string, data: Record<string, unknown>): Promise<unknown> | unknown;
}

/** What the card draws for its config, worked out once per config. */
type Drawn =
  | { kind: 'error'; title: string; message: string; errors?: CompiledDesign['errors'] }
  | { kind: 'panel'; compiled: CompiledDesign; fill: PanelFill; names: Record<string, string>; style: string };

export class HddRoomPanel extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _height: { state: true },
    _pending: { state: true },
    _page: { state: true },
  };

  declare hass?: PanelHass;
  declare _config?: RoomPanelConfig;
  declare _height: number;
  declare _pending: PendingMap;
  /** The page shown: a name under the design's `pages`, `''` the main one. */
  declare _page: string;

  private _drawn?: Drawn;
  private _watched: string[] = [];
  private _timer: number | null = null;
  private _inertWatch: MutationObserver | null = null;
  private _labelCache?: { lang: string; labels: RoleLabels };
  private _frame: number | null = null;
  private _settle: number | null = null;
  /** The box measured again when what holds the card changes size (the view's
   *  padding settling, a header shown) or the visible viewport does (a
   *  keyboard, a browser's toolbar): no polling. */
  private _resize: ResizeObserver | null = null;
  private _idle: number | null = null;
  /** On the designer's copies, the page to show: the one `page` asked for,
   *  then whichever a press or the idle timer turned to. Undefined until `page`
   *  is set (a display never sets it). */
  private _asked?: string;

  constructor() {
    super();
    this._pending = {};
    this._height = 0;
    this._page = '';
  }

  /** The page shown (`''` the main one). Setting it turns there (a page the
   *  design does not have is the main one); while the card is inert the page
   *  asked for holds (`_held`). */
  get page(): string { return this._page; }
  set page(page: string) {
    this._asked = typeof page === 'string' ? page : '';
    this._turn(this._pageFor(this._asked), true);
  }

  /** The asked-for page holds: the designer set `page` and the card is inert. */
  private get _held(): boolean { return this._asked !== undefined && this.inert; }

  /** `page` if the drawn design has it, else the main page. */
  private _pageFor(page: string): string {
    const d = this._drawn;
    return d?.kind === 'panel' ? goPage(d.compiled.design, page) : '';
  }

  static getStubConfig(hass?: PanelHass) { return stubConfig(hass?.states, TAG); }
  /** Home Assistant's edit dialog shows this in place of YAML: the card's
   *  editor, under the card's tag with `-editor`. */
  static getConfigElement(): HTMLElement { return document.createElement(EDITOR_TAG); }
  getCardSize(): number { return 8; }

  setConfig(config: RoomPanelConfig): void {
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Invalid configuration');
    this._config = config;
    this._drawn = this._work(config);
    // A display starts on its main page. The designer's copy (an edit, Live
    // controls on or off) stays on its page while the design has it.
    this._turn(this._asked !== undefined ? this._pageFor(this._asked) : '', true);
    this._clearPending();
    this._measure();
  }

  /** Show a page (`''` the main one) and watch what it reads. The idle timer
   *  runs while a page other than the main one is shown. On the designer's
   *  copy a turn that was not asked for (a press, the idle timer) is the page
   *  it then keeps; `asked` keeps the page asked for, which a design may have
   *  only once its config comes. */
  private _turn(page: string, asked = false): void {
    const was = this._page;
    this._page = page;
    if (this._asked !== undefined && !asked) this._asked = page;
    const d = this._drawn;
    this._watched = d?.kind === 'panel' ? watchedIds(d.compiled.design, d.fill, page) : [];
    this._armIdle();
    if (page !== was) this.dispatchEvent(new CustomEvent('hdd-panel-page', { detail: { page } }));
  }

  private _armIdle = (): void => {
    if (this._idle != null) { clearTimeout(this._idle); this._idle = null; }
    if (!this._page || !this.isConnected || this._held) return;
    this._idle = window.setTimeout(() => { this._idle = null; if (this._page) this._turn(''); }, PAGE_IDLE_MS);
  };

  /** The design, its fill and the box's own style; or the error the card shows. */
  private _work(config: RoomPanelConfig): Drawn {
    try {
      const src = panelSource(config);
      if ('error' in src) return { kind: 'error', title: '', message: 'room.no_design' };
      const compiled = compiledFor(src.design);
      if (!compiled.panel) return { kind: 'error', title: '', message: 'room.not_panel' };
      const raw = src.design as { name?: unknown };
      const title = typeof raw?.name === 'string' ? raw.name : '';
      // The first error, in words: a person at the wall reads one line.
      if (!compiled.ok) return { kind: 'error', title, message: 'room.invalid', errors: compiled.errors.slice(0, 1) };
      // The design's tile block: a panel takes only its background and padding.
      const tile = compiled.design?.tile;
      const bg = colorValue(tile?.background);
      const [lo, hi] = TILE_NUMBERS.padding;
      const pad = typeof tile?.padding === 'number' && Number.isFinite(tile.padding) ? Math.min(hi, Math.max(lo, tile.padding)) : 4;
      const style = `padding:${pad}px;${bg ? `background:${bg};` : ''}`;
      return { kind: 'panel', compiled, fill: src.fill, names: fillNames(src.fill), style };
    } catch {
      return { kind: 'error', title: '', message: 'room.no_design' };
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this._measure);
    window.addEventListener('orientationchange', this._measure);
    // Any pointer or key on the card keeps a page other than the main one up.
    this.addEventListener('pointerdown', this._armIdle, true);
    this.addEventListener('keydown', this._armIdle, true);
    // Back on the page, the panel starts on its main page (unless it holds one).
    if (this._page && !this._held) this._turn('');
    // The view settles its own padding and header after the card is attached.
    this._frame = requestAnimationFrame(() => { this._frame = null; this._measure(); });
    this._settle = window.setTimeout(() => { this._settle = null; this._measure(); }, 600);
    if (typeof ResizeObserver !== 'undefined') {
      this._resize ??= new ResizeObserver(() => this._measure());
      if (this.parentElement) this._resize.observe(this.parentElement, { box: 'border-box' });
    }
    window.visualViewport?.addEventListener('resize', this._measure);
    // A value asked while off the page gets its expiry now (no timer ran then).
    if (Object.keys(this._pending).length) {
      this._setPending(pendingSettle(this._pending, (this.hass?.states ?? {}) as unknown as States, Date.now()));
    }
    // Turned inert (a preview, say): nothing it asked for is kept.
    if (typeof MutationObserver !== 'undefined') {
      // The designer's copy: inert holds its page (no idle timer), and turning
      // Live controls on makes it a display again, idle timer and all.
      this._inertWatch ??= new MutationObserver(() => { if (this.inert) this._clearPending(); if (this._asked !== undefined) this._armIdle(); });
      this._inertWatch.observe(this, { attributes: true, attributeFilter: ['inert'] });
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('resize', this._measure);
    window.removeEventListener('orientationchange', this._measure);
    this.removeEventListener('pointerdown', this._armIdle, true);
    this.removeEventListener('keydown', this._armIdle, true);
    this._inertWatch?.disconnect();
    if (this._idle != null) { clearTimeout(this._idle); this._idle = null; }
    if (this._page && !this._held) this._turn('');
    if (this._frame != null) { cancelAnimationFrame(this._frame); this._frame = null; }
    if (this._settle != null) { clearTimeout(this._settle); this._settle = null; }
    this._resize?.disconnect();
    window.visualViewport?.removeEventListener('resize', this._measure);
    this._clearPending();
  }

  private _measure = (): void => {
    if (!this.isConnected) return;
    const top = Math.max(0, this.getBoundingClientRect().top + window.scrollY);
    const h = panelHeight(this._config?.height, window.innerHeight, top);
    if (h !== this._height) this._height = h;
  };

  /** The config's `language` when it is a string, else Home Assistant's. */
  private _lang(): string | undefined {
    const own = this._config?.language;
    if (typeof own === 'string' && own) return own;
    return typeof this.hass?.language === 'string' ? this.hass.language : undefined;
  }
  private _t(key: string): string { return translate(this._lang(), key); }

  protected shouldUpdate(ch: PropertyValues): boolean {
    if ([...ch.keys()].some((k) => k !== 'hass')) return true;
    const old = ch.get('hass') as PanelHass | undefined;
    if (!old || !this.hass || old.language !== this.hass.language) return true;
    return this._watched.some((id) => old.states[id] !== this.hass!.states[id]);
  }

  protected willUpdate(ch: PropertyValues): void {
    // Home Assistant has answered: its word replaces the press's.
    if (ch.has('hass') && this.hass) this._setPending(pendingSettle(this._pending, this.hass.states as unknown as States, Date.now()));
  }

  // ── pending ────────────────────────────────────────────────────────────────

  private _ask(entityId: string, values: PendingValues): void {
    this._setPending(pendingAsk(this._pending, entityId, values, Date.now()));
  }

  /** Store the pending map (a redraw only when it changed) and keep the one
   *  timer at its next expiry. */
  private _setPending(next: PendingMap): void {
    if (next !== this._pending) this._pending = next;
    if (this._timer != null) { clearTimeout(this._timer); this._timer = null; }
    const at = pendingNextExpiry(next);
    if (at === undefined || !this.isConnected) return;
    this._timer = window.setTimeout(() => {
      this._timer = null;
      this._setPending(pendingSettle(this._pending, (this.hass?.states ?? {}) as unknown as States, Date.now()));
    }, Math.max(0, at - Date.now()) + 5);
  }

  private _clearPending(): void {
    if (this._timer != null) { clearTimeout(this._timer); this._timer = null; }
    if (Object.keys(this._pending).length) this._pending = {};
  }

  /** A service call; refused or lost, what it asked for is dropped, so the
   *  real state shows. Never while inert. */
  private _call(domain: string, service: string, data: Record<string, unknown>): void {
    if (this.inert || !this.hass) return;
    // The values asked go; a finger still on a button keeps its held look.
    const drop = () => { this._setPending(pendingDrop(this._pending, String(data.entity_id))); };
    try {
      Promise.resolve(this.hass.callService(domain, service, data)).catch(drop);
    } catch { drop(); }
  }

  // ── actions ────────────────────────────────────────────────────────────────

  private readonly _actions: DesignActions = {
    tap: (entityId, data) => {
      if (this.inert || !this.hass) return;
      const st = overlayPending(this.hass.states as unknown as States, this._pending)[entityId];
      const call = buttonCall(entityId, st, data);
      if (!call) return;
      if (call.on !== undefined) this._ask(entityId, { on: call.on });
      this._call(call.domain, call.service, call.data);
    },
    // Ending a held look is never blocked.
    hold: (entityId, held) => {
      if (held && this.inert) return;
      this._setPending(pendingHold(this._pending, entityId, held, Date.now()));
    },
    // A brightness slider held keeps what it shows; letting go is never blocked.
    grip: (entityId, on) => {
      if (on && this.inert) return;
      this._setPending(pendingGrip(this._pending, entityId, on, Date.now()));
    },
    // A brightness below 1 (a slider with `min: 0` at its bottom) is the light off.
    dim: (entityId, pct, send) => {
      if (this.inert) return;
      this._ask(entityId, pct >= 1 ? { on: true, brightness: pct } : { on: false });
      if (send) this._call('light', 'turn_on', { entity_id: entityId, brightness_pct: pct });
    },
    kelvin: (entityId, kelvin, send) => {
      if (this.inert) return;
      this._ask(entityId, { on: true, kelvin });
      if (send) this._call('light', 'turn_on', { entity_id: entityId, color_temp_kelvin: kelvin });
    },
    setTemperature: (entityId, temperature, send = true) => {
      if (this.inert) return;
      this._ask(entityId, { temperature });
      if (send) this._call('climate', 'set_temperature', { entity_id: entityId, temperature });
    },
    // A More box or a go button: the page turns here, and nothing is called.
    go: (page) => {
      if (this.inert || this._drawn?.kind !== 'panel') return;
      this._turn(goPage(this._drawn.compiled.design, page));
    },
    cycle: (entityId) => {
      if (this.inert || !this.hass) return;
      const st = overlayPending(this.hass.states as unknown as States, this._pending)[entityId];
      const c = cycleCall(entityId, st);
      if (!c) return;
      this._ask(entityId, c.pending);
      this._call(c.domain, c.service, c.data);
    },
    effect: (entityId, effect) => {
      if (this.inert) return;
      const c = effectCall(entityId, effect);
      this._call(c.domain, c.service, c.data);
    },
    // The hue keeps the light's saturation in a colour mode (`hueSat`), the saturation its hue,
    // each read with what is pending laid over, so the two sliders never fight;
    // both halves of what is sent are pending, so one slider's answer does not
    // set the other back while the light has not answered.
    hue: (entityId, hue, send) => {
      if (this.inert || !this.hass) return;
      const st = overlayPending(this.hass.states as never, this._pending)[entityId] as never;
      const data = hueData(hue, st, this._pending[entityId]?.saturation);
      this._ask(entityId, { on: true, hue, saturation: data.hs_color[1] });
      if (send) this._call('light', 'turn_on', { entity_id: entityId, ...data });
    },
    saturation: (entityId, saturation, send) => {
      if (this.inert || !this.hass) return;
      const st = overlayPending(this.hass.states as never, this._pending)[entityId] as never;
      const data = satData(st, saturation);
      this._ask(entityId, { on: true, hue: data.hs_color[0], saturation });
      if (send) this._call('light', 'turn_on', { entity_id: entityId, ...data });
    },
    white: (entityId, white, send) => {
      if (this.inert || !this.hass) return;
      // The colour just asked for is kept (the states with pending laid over).
      const data = whiteData(overlayPending(this.hass.states as unknown as States, this._pending)[entityId], white);
      if (!data) return;
      const cur = this._pending[entityId];
      this._ask(entityId, { on: true, white, ...(cur?.hue !== undefined ? { hue: cur.hue } : {}), ...(cur?.saturation !== undefined ? { saturation: cur.saturation } : {}) });
      if (send) this._call('light', 'turn_on', { entity_id: entityId, ...data });
    },
    speed: (entityId, percentage, send) => {
      if (this.inert) return;
      this._ask(entityId, { percentage });
      if (send) { const c = speedCall(entityId, percentage); this._call(c.domain, c.service, c.data); }
    },
    // A toggle with a fixed entity (a free tile's part, on a panel too).
    toggle: (entityId) => {
      const st = this.hass?.states[entityId];
      if (this.inert || !st || st.state === 'unavailable' || st.state === 'unknown') return;
      const domain = entityId.split('.')[0];
      if (domain === 'valve') {
        this._call('valve', st.state === 'open' || st.state === 'opening' ? 'close_valve' : 'open_valve', { entity_id: entityId });
        return;
      }
      // Only what a toggle can switch (the validator's list), as on the main card.
      if (!TOGGLE_ENTITY_DOMAINS.includes(domain)) return;
      this._call('homeassistant', st.state === 'on' ? 'turn_off' : 'turn_on', { entity_id: entityId });
    },
    setValue: (role, entityId, value) => {
      if (role === 'brightness') this._call('light', 'turn_on', { entity_id: entityId, brightness_pct: value });
      else if (role === 'cover') this._call('cover', 'set_cover_position', { entity_id: entityId, position: value });
      else if (role === 'climate') this._call('climate', 'set_temperature', { entity_id: entityId, temperature: value });
    },
    // A panel has no input channels.
    press: () => {},
  };

  /** The words the parts print, in the panel's language. */
  private _labels(): RoleLabels {
    const lang = this._lang() ?? '';
    if (this._labelCache?.lang !== lang) {
      const t = (k: string) => this._t(k);
      this._labelCache = { lang, labels: {
        on: t('design.on'), off: t('design.off'), open: t('design.open'), closed: t('design.closed'),
        online: t('design.online'), offline: t('design.offline'),
        upToDate: t('design.up_to_date'), update: t('design.update'),
        lower: t('design.lower'), raise: t('design.raise'),
        colourTemp: t('design.colour_temp'), dimHint: t('design.dim_hint'),
        more: t('design.more'), back: t('design.back'),
        hue: t('design.hue'), saturation: t('design.saturation'), white: t('design.white'), speed: t('design.speed'),
        low: t('design.low'), mid: t('design.mid'), high: t('design.high'),
      } };
    }
    return this._labelCache.labels;
  }

  /** Where every drawn part is on screen: each `[data-p]` element with its
   *  design path (as the main card's `designRects`). */
  designRects(): Array<{ path: string; rect: DOMRect; deviceId: string }> {
    return [...this.renderRoot.querySelectorAll<HTMLElement>('[data-p]')].map(el => ({
      path: el.dataset.p!, rect: el.getBoundingClientRect(),
      deviceId: el.closest<HTMLElement>('[data-d]')?.dataset.d ?? '',
    }));
  }

  // ── render ─────────────────────────────────────────────────────────────────

  /** The error tile: the design's name, then one line in words — never a
   *  path into the design, which a person at the wall cannot use. */
  private _error(title: string, message: string, lead = ''): TemplateResult {
    return html`<div class="panel err" style="height:${this._box()}"><div class="dz-error" role="alert"><strong>${title}</strong>
      ${lead ? html`<div>${lead}</div>` : ''}<div>${message}</div></div></div>`;
  }

  private _box(): string { return this._height ? `${this._height}px` : '100vh'; }

  protected render() {
    const d = this._drawn;
    if (!d) return html``;
    if (d.kind === 'error') {
      return d.errors?.length
        ? this._error(d.title, readableError(d.errors[0].message), this._t(d.message))
        : this._error(d.title, this._t(d.message));
    }
    if (!this.hass) return html`<div class="panel" style="height:${this._box()};${d.style}"></div>`;
    try {
      const states = this.hass.states as unknown as States;
      const x = expandFree(d.compiled, states, {
        fill: d.fill,
        pending: this._pending,
        page: this._page,
        labels: this._labels(),
        entityName: (id) => d.names[id] ?? (states[id]?.attributes?.friendly_name as string | undefined) ?? id,
      });
      return html`<div class="panel" style="height:${this._box()};${d.style}">${renderDesign(x, this._actions, 'panel')}</div>`;
    } catch (err) {
      return this._error('', String((err as Error)?.message ?? err).slice(0, 200));
    }
  }

  static styles = [designerStyles, css`
    :host { display: block; }
    .panel {
      box-sizing: border-box; overflow: hidden;
      background: #0d0f12; color: #e8ecef;
      font-family: var(--ha-font-family-body, Roboto, sans-serif); font-variant-numeric: tabular-nums;
      user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
      /* #89's palette, for the design's parts. */
      --sc-text-primary: #e8ecef; --sc-text-secondary: #b4bcc4; --sc-text-value: #e8ecef; --sc-text-muted: #7d868f;
      --sc-sensor-bg: #181c21; --sc-tile-border: #2b3138; --sc-tog-off-bg: #2b3138; --sc-tog-off-border: #3c444d;
      --sc-accent: #f5a623; --sc-focus-ring: #e8ecef; --sc-offline-dot: #f04438; --sc-online-color: #38d9c0;
    }
    .panel.err { padding: 8px; overflow: auto; }
  `];
}

// Guarded: the panel is also built as a file of its own (`npm run build:room`),
// and a dashboard may load both — or two of these under different tags.
if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, HddRoomPanelEditor);
if (!customElements.get(TAG)) {
  customElements.define(TAG, HddRoomPanel);
  window.customCards = window.customCards || [];
  window.customCards.push(pickerEntry(TAG));
}
