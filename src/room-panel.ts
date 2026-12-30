/**
 * `custom:hdd-room-panel` — one room on one small wall display.
 *
 * Built for a screen that shows a single dashboard view all day (a 4" Shelly
 * Wall Display's page is 464 × 404 px with its own bar showing): the display's
 * name, the room's temperature and watts, its lights, and its heating. It fills
 * the screen and never scrolls.
 *
 * A tap toggles. Press and hold a dimmable light, then drag up or down, to dim.
 * It reads only the entities its config names and does no discovery, because
 * these displays are slow and the main card's work grows with the whole fleet.
 */
import { LitElement, html, css, nothing, PropertyValues, TemplateResult } from 'lit';
import { translate } from './localize';
import {
  RoomPanelConfig, RoomPanelItem, StatesLike,
  brightnessPct, dragPct, hasColorTemp, isDimmable, kelvinAt, kelvinRange, panelColumns, panelItems, powerIds, stepTemp, sumPower, watchedIds,
} from './room-panel-logic';

interface PanelHass {
  states: StatesLike;
  language?: string;
  callService(domain: string, service: string, data: Record<string, unknown>): Promise<unknown>;
}

const HOLD_MS = 400;
const SEND_MS = 200;
const KNOB_PX = 40;
/** How long a tap's own answer stands in for a state that has not arrived. */
const PENDING_MS = 4000;
/** A finger that wandered this far before the hold was not a tap. */
const SLOP_PX = 14;

interface Press {
  item: RoomPanelItem; el: HTMLElement; pointerId: number; y: number; x: number;
  startPct: number; dimmable: boolean; dimming: boolean; moved: boolean; pct?: number; sent: number; sentAt: number; timer?: number;
}

export class HddRoomPanel extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _tick: { state: true },
    _height: { state: true },
  };

  declare hass?: PanelHass;
  declare _config?: RoomPanelConfig;
  declare _tick: number;
  declare _height: number;

  private _watched: string[] = [];
  private _pending = new Map<string, { on?: boolean; pct?: number; temp?: number; kelvin?: number; timer: number }>();
  private _slide?: { id: string; pointerId: number; kelvin: number; sent: number; sentAt: number };
  private _press?: Press;

  static getStubConfig() { return { title: 'Room', lights: [], heating: [] }; }
  getCardSize(): number { return 8; }

  setConfig(config: RoomPanelConfig): void {
    if (!config || typeof config !== 'object') throw new Error('Invalid configuration');
    for (const key of ['lights', 'heating'] as const) {
      const list = config[key];
      if (list !== undefined && !Array.isArray(list)) throw new Error(`${key} must be a list`);
      if (list && panelItems(list).length !== list.length) throw new Error(`Every row in ${key} needs an entity`);
      for (const i of panelItems(list)) {
        if (i.scenes !== undefined && (!Array.isArray(i.scenes) || panelItems(i.scenes).length !== i.scenes.length)) {
          throw new Error(`scenes of ${i.entity} must be a list of scene entities`);
        }
      }
    }
    this._config = config;
    this._watched = watchedIds(config);
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this._measure);
    // The view settles its own padding and header after the card is attached.
    requestAnimationFrame(this._measure);
    window.setTimeout(this._measure, 600);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('resize', this._measure);
    this._endPress();
    this._slide = undefined;
    this._pending.forEach((p) => clearTimeout(p.timer));
    this._pending.clear();
  }

  private _measure = (): void => {
    if (!this.isConnected) return;
    const top = Math.max(0, this.getBoundingClientRect().top + window.scrollY);
    this._height = this._config?.height ?? Math.max(240, Math.floor(window.innerHeight - top));
  };

  protected shouldUpdate(ch: PropertyValues): boolean {
    if ([...ch.keys()].some((k) => k !== 'hass')) return true;
    const old = ch.get('hass') as PanelHass | undefined;
    if (!old || !this.hass || old.language !== this.hass.language) return true;
    return this._watched.some((id) => old.states[id] !== this.hass!.states[id]);
  }

  protected willUpdate(ch: PropertyValues): void {
    if (!ch.has('hass') || !this.hass) return;
    // Home Assistant has answered: its word replaces the tap's.
    for (const [id, p] of this._pending) {
      const st = this.hass.states[id];
      const done = !st
        || (p.on !== undefined && (st.state === 'on') === p.on && (p.pct === undefined || Math.abs(brightnessPct(st) - p.pct) <= 1))
        // The bridge stores mireds, so what comes back is near, not equal.
        || (p.kelvin !== undefined && st.state === 'on'
          && Math.abs(Number(st.attributes.color_temp_kelvin ?? NaN) - p.kelvin) <= p.kelvin * 0.03)
        || (p.temp !== undefined && Number(st.attributes.temperature) === p.temp);
      if (done) { clearTimeout(p.timer); this._pending.delete(id); }
    }
  }

  // ── state ──────────────────────────────────────────────────────────────────

  private _st(id: string) { return this.hass?.states[id]; }
  private _gone(id: string): boolean {
    const s = this._st(id)?.state;
    return s === undefined || s === 'unavailable' || s === 'unknown';
  }
  private _isOn(id: string): boolean { 
    const p = this._pending.get(id);
    return p?.on ?? (p?.kelvin !== undefined || this._st(id)?.state === 'on');
  }
  private _pct(id: string): number { return this._pending.get(id)?.pct ?? brightnessPct(this._st(id)); }
  private _t(key: string): string { return translate(this._config?.language ?? this.hass?.language, key); }
  private _name(i: RoomPanelItem): string {
    return i.name ?? String(this._st(i.entity)?.attributes.friendly_name ?? i.entity);
  }

  private _expect(id: string, want: { on?: boolean; pct?: number; temp?: number; kelvin?: number }): void {
    const old = this._pending.get(id);
    if (old) clearTimeout(old.timer);
    const timer = window.setTimeout(() => { this._pending.delete(id); this._tick = (this._tick ?? 0) + 1; }, PENDING_MS);
    this._pending.set(id, { ...want, timer });
    this._tick = (this._tick ?? 0) + 1;
  }

  private _call(domain: string, service: string, data: Record<string, unknown>): void {
    this.hass?.callService(domain, service, data).catch(() => {
      // Refused or lost: show what is really there.
      const id = String(data.entity_id);
      const p = this._pending.get(id);
      if (p) { clearTimeout(p.timer); this._pending.delete(id); this._tick = (this._tick ?? 0) + 1; }
    });
  }

  private _toggle(id: string): void {
    if (this._gone(id)) return;
    const on = !this._isOn(id);
    this._expect(id, { on });
    // homeassistant.* rather than the entity's domain, so a helper group or an
    // input_boolean works as well as a light or a switch.
    this._call('homeassistant', on ? 'turn_on' : 'turn_off', { entity_id: id });
  }

  // ── press, hold, drag ──────────────────────────────────────────────────────

  private _down(item: RoomPanelItem, e: PointerEvent): void {
    if (this._press || this._gone(item.entity) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.currentTarget as HTMLElement;
    const dimmable = isDimmable(this._st(item.entity));
    const p: Press = {
      item, el, pointerId: e.pointerId, x: e.clientX, y: e.clientY,
      // An unlit light starts at the bottom, so the drag turns it on gently.
      startPct: this._isOn(item.entity) ? Math.max(1, this._pct(item.entity)) : 1,
      dimmable, dimming: false, moved: false, sent: -1, sentAt: 0,
    };
    try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already up */ }
    if (dimmable) {
      p.timer = window.setTimeout(() => {
        if (this._press !== p || p.moved) return;
        p.dimming = true;
        this._tick = (this._tick ?? 0) + 1;
        try { navigator.vibrate?.(15); } catch { /* not every browser has it */ }
      }, HOLD_MS);
    }
    this._press = p;
  }

  private _move(e: PointerEvent): void {
    const p = this._press;
    if (!p || p.pointerId !== e.pointerId) return;
    if (!p.dimming) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP_PX) p.moved = true;
      return;
    }
    const pct = dragPct(p.startPct, p.y - e.clientY, p.el.clientHeight);
    // The hold on its own changes nothing; only a drag does.
    if (p.sent < 0 && pct === p.startPct) return;
    p.pct = pct;
    this._expect(p.item.entity, { on: true, pct });
    const now = Date.now();
    if (pct !== p.sent && now - p.sentAt >= SEND_MS) this._send(p, pct, now);
  }

  private _send(p: Press, pct: number, now: number): void {
    p.sent = pct; p.sentAt = now;
    this._call('light', 'turn_on', { entity_id: p.item.entity, brightness_pct: pct });
  }

  private _up(e: PointerEvent): void {
    const p = this._press;
    if (!p || p.pointerId !== e.pointerId) return;
    this._endPress();
    if (p.dimming) {
      if (p.pct !== undefined && p.pct !== p.sent) this._send(p, p.pct, Date.now());
    } else if (!p.moved) {
      this._toggle(p.item.entity);
    }
  }

  private _cancel(e: PointerEvent): void {
    if (this._press?.pointerId === e.pointerId) this._endPress();
  }

  private _endPress(): void {
    if (!this._press) return;
    clearTimeout(this._press.timer);
    this._press = undefined;
    this._tick = (this._tick ?? 0) + 1;
  }

  private _key(id: string, e: KeyboardEvent): void {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    this._toggle(id);
  }

  // ── render ─────────────────────────────────────────────────────────────────

  private _reading(id: string | undefined, digits: number, unit: string): string | null {
    const v = id && !this._gone(id) ? Number(this._st(id)!.state) : NaN;
    return Number.isFinite(v) ? `${v.toFixed(digits)}${unit}` : null;
  }

  private _tile(i: RoomPanelItem, heat: boolean): TemplateResult {
    const gone = this._gone(i.entity);
    const on = !gone && this._isOn(i.entity);
    const dim = isDimmable(this._st(i.entity));
    const pct = on && dim ? this._pct(i.entity) : 0;
    const word = gone ? this._t('state.offline') : pct ? `${pct}%` : this._t(on ? 'room.on' : 'room.off');
    const icon = i.icon ?? (this._st(i.entity)?.attributes.icon as string | undefined)
      ?? (heat ? 'mdi:heating-coil' : 'mdi:lightbulb');
    return html`
      <div class="tile ${heat ? 'heat' : ''} ${on ? 'on' : ''} ${gone ? 'gone' : ''} ${this._press?.dimming && this._press.item.entity === i.entity ? 'dimming' : ''}"
        role="button" tabindex="0" aria-pressed=${on ? 'true' : 'false'} aria-disabled=${gone ? 'true' : 'false'}
        @pointerdown=${(e: PointerEvent) => this._down(i, e)}
        @pointermove=${this._move} @pointerup=${this._up} @pointercancel=${this._cancel}
        @contextmenu=${(e: Event) => e.preventDefault()}
        @keydown=${(e: KeyboardEvent) => this._key(i.entity, e)}>
        ${dim ? html`<div class="fill" style="height:${pct}%"></div>` : nothing}
        <ha-icon .icon=${icon}></ha-icon>
        <span class="name" lang="is">${this._name(i)}</span>
        <span class="val">${word}</span>
      </div>`;
  }

  /** A thermostat has no off to tap to, so it gets steps instead. */
  private _thermostat(i: RoomPanelItem): TemplateResult {
    const st = this._st(i.entity);
    const gone = this._gone(i.entity);
    const a = st?.attributes ?? {};
    // Read when asked, not when drawn: a second quick tap must step from the first.
    const goal = () => this._pending.get(i.entity)?.temp ?? Number(this._st(i.entity)?.attributes.temperature);
    const target = goal();
    const now = Number(a.current_temperature);
    const step = (d: number) => {
      if (gone || !Number.isFinite(goal())) return;
      const temp = stepTemp(goal(), d, a.min_temp, a.max_temp);
      this._expect(i.entity, { temp });
      this._call('climate', 'set_temperature', { entity_id: i.entity, temperature: temp });
    };
    return html`
      <div class="tile heat thermo ${a.hvac_action === 'heating' ? 'on' : ''} ${gone ? 'gone' : ''}">
        <ha-icon .icon=${i.icon ?? 'mdi:radiator'}></ha-icon>
        <span class="name" lang="is">${this._name(i)}</span>
        <span class="now">${gone ? this._t('state.offline') : Number.isFinite(now) ? `${now.toFixed(1)}°` : ''}</span>
        <button aria-label="−0.5°" @click=${() => step(-0.5)}>−</button>
        <span class="val">${!gone && Number.isFinite(target) ? `${target.toFixed(1)}°` : '–'}</span>
        <button aria-label="+0.5°" @click=${() => step(0.5)}>+</button>
      </div>`;
  }

  // ── scenes and white temperature ───────────────────────────────────────────

  private _scenes(i: RoomPanelItem): TemplateResult | typeof nothing {
    const scenes = panelItems(i.scenes);
    if (!scenes.length) return nothing;
    return html`<div class="scenes" style="grid-template-columns:repeat(${scenes.length > 6 ? Math.ceil(scenes.length / 2) : scenes.length},minmax(0,1fr))">
      ${scenes.map((s) => {
        // A scene nobody has run yet reads "unknown", which is not a fault.
        const st = this._st(s.entity);
        const gone = !st || st.state === 'unavailable';
        return html`<button class=${gone ? 'gone' : ''} ?disabled=${gone}
          @click=${() => this._call('scene', 'turn_on', { entity_id: s.entity })}>
          <ha-icon .icon=${s.icon ?? 'mdi:palette'}></ha-icon>
          <span lang="is">${s.name ?? String(st?.attributes.name ?? st?.attributes.friendly_name ?? s.entity)}</span>
        </button>`;
      })}
    </div>`;
  }

  private _kelvin(id: string): number | null {
    if (this._slide?.id === id) return this._slide.kelvin;
    if (this._gone(id) || !this._isOn(id)) return null;
    // Null too while the light shows a colour: it has no place on this scale.
    const k = Number(this._pending.get(id)?.kelvin ?? this._st(id)?.attributes.color_temp_kelvin ?? NaN);
    return Number.isFinite(k) ? k : null;
  }

  private _slideTo(id: string, e: PointerEvent, last: boolean): void {
    const s = this._slide;
    if (!s || s.id !== id || s.pointerId !== e.pointerId) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    // The knob's centre runs from half a knob in to half a knob from the end.
    if (e.type !== 'pointerup') {
      s.kelvin = kelvinAt((e.clientX - box.left - KNOB_PX / 2) / Math.max(1, box.width - KNOB_PX), kelvinRange(this._st(id)));
    }
    this._expect(id, { kelvin: s.kelvin });
    const now = Date.now();
    if (s.kelvin !== s.sent && (last || now - s.sentAt >= SEND_MS)) this._setKelvin(id, s.kelvin, s, now);
    if (last) { this._slide = undefined; this._tick = (this._tick ?? 0) + 1; }
  }

  private _setKelvin(id: string, kelvin: number, s?: { sent: number; sentAt: number }, now = 0): void {
    if (s) { s.sent = kelvin; s.sentAt = now; }
    this._call('light', 'turn_on', { entity_id: id, color_temp_kelvin: kelvin });
  }

  private _temperature(i: RoomPanelItem): TemplateResult | typeof nothing {
    const id = i.entity;
    const st = this._st(id);
    if (!i.color_temp || !hasColorTemp(st)) return nothing;
    const gone = this._gone(id);
    const range = kelvinRange(st);
    const k = this._kelvin(id);
    const frac = k === null ? 0 : Math.max(0, Math.min(1, (k - range[0]) / (range[1] - range[0])));
    return html`<div class="white ${gone ? 'gone' : ''}" role="slider" tabindex="0"
      aria-label=${`${this._name(i)} K`} aria-valuemin=${range[0]} aria-valuemax=${range[1]} aria-valuenow=${k ?? range[0]}
      @pointerdown=${(e: PointerEvent) => {
        if (gone || this._slide || (e.pointerType === 'mouse' && e.button !== 0)) return;
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* already up */ }
        this._slide = { id, pointerId: e.pointerId, kelvin: range[0], sent: -1, sentAt: 0 };
        this._slideTo(id, e, false);
      }}
      @pointermove=${(e: PointerEvent) => this._slideTo(id, e, false)}
      @pointerup=${(e: PointerEvent) => this._slideTo(id, e, true)}
      @pointercancel=${(e: PointerEvent) => {
        if (this._slide?.pointerId === e.pointerId) { this._slide = undefined; this._tick = (this._tick ?? 0) + 1; }
      }}
      @keydown=${(e: KeyboardEvent) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 200 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -200 : 0;
        if (!d || gone) return;
        e.preventDefault();
        const next = Math.max(range[0], Math.min(range[1], (k ?? range[0]) + d));
        this._expect(id, { kelvin: next });
        this._setKelvin(id, next);
      }}>
      ${k === null ? nothing : html`<div class="knob" style="left:calc(${frac} * (100% - ${KNOB_PX}px))"></div>`}
    </div>`;
  }

  protected render() {
    const c = this._config;
    if (!c || !this.hass) return nothing;
    const lights = panelItems(c.lights);
    const heating = panelItems(c.heating);
    const w = sumPower(this.hass.states, powerIds([...lights, ...heating]));
    const air = [this._reading(c.temperature, 1, '°'), this._reading(c.humidity, 0, '%')].filter(Boolean).join('  ');
    return html`
      <div class="panel" style="height:${this._height ? `${this._height}px` : '100vh'}">
        <header>
          <h1>${c.title ?? ''}</h1>
          <span class="air">${air}</span>
          ${w === null ? nothing : html`<span class="watts">${w < 10 ? w.toFixed(1) : Math.round(w)}<small> W</small></span>`}
        </header>
        <div class="lights" style="grid-template-columns:repeat(${panelColumns(lights.length)},minmax(0,1fr))">
          ${lights.map((i) => this._tile(i, false))}
        </div>
        ${lights.map((i) => html`${this._scenes(i)}${this._temperature(i)}`)}
        ${heating.map((i) => (i.entity.startsWith('climate.') ? this._thermostat(i) : this._tile(i, true)))}
      </div>`;
  }

  static styles = css`
    :host { display: block; }
    .panel {
      box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; padding: 8px;
      background: #0d0f12; color: #e8ecef; overflow: hidden;
      font-family: var(--ha-font-family-body, Roboto, sans-serif); font-variant-numeric: tabular-nums;
      user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
    }
    header { flex: none; display: flex; align-items: baseline; gap: 12px; padding: 0 4px; }
    h1 { margin: 0; flex: 1; min-width: 0; font-size: 22px; line-height: 32px; font-weight: 500;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .air { font-size: 17px; color: #b4bcc4; white-space: pre; }
    .watts { font-size: 26px; font-weight: 500; color: #38d9c0; white-space: nowrap; }
    .watts small { font-size: 16px; }
    .lights { flex: 1; min-height: 0; display: grid; grid-auto-rows: minmax(0, 1fr); gap: 8px; }
    .tile {
      position: relative; overflow: hidden; box-sizing: border-box; min-width: 0; min-height: 0;
      display: flex; flex-direction: column; justify-content: flex-end; padding: 8px 10px;
      background: #181c21; border: 1px solid #2b3138; border-radius: 6px; color: #b4bcc4;
      cursor: pointer; touch-action: none; outline: none;
    }
    .tile:focus-visible { box-shadow: 0 0 0 2px #e8ecef; }
    .tile > *:not(.fill) { position: relative; pointer-events: none; }
    .tile ha-icon { --mdc-icon-size: 30px; margin-bottom: auto; }
    .fill { position: absolute; inset: auto 0 0 0; background: #5a3f12; pointer-events: none; }
    .name { font-size: 16px; line-height: 19px; font-weight: 500; hyphens: auto; overflow-wrap: anywhere; }
    .val { font-size: 16px; line-height: 21px; }
    .on { color: #fff; border-color: #f5a623; background: #2b2213; }
    .on ha-icon { color: #f5a623; }
    .dimming { box-shadow: inset 0 0 0 2px #f5a623; }
    .dimming .val { font-size: 28px; line-height: 32px; font-weight: 500; }
    .gone { opacity: .5; cursor: default; }
    .heat { flex: none; height: 60px; flex-direction: row; align-items: center; justify-content: flex-start; gap: 12px; }
    .heat ha-icon { margin: 0; }
    .heat .name { flex: 1; }
    .heat:not(.gone) { color: #fff; border-color: #3d8bfd; background: #10233f; }
    .heat:not(.gone) ha-icon { color: #5aa0ff; }
    .heat.on:not(.gone) { border-color: #f04438; background: #3d1512; }
    .heat.on:not(.gone) ha-icon { color: #ff5a4d; }
    .scenes { flex: none; display: grid; gap: 6px; }
    .scenes button { box-sizing: border-box; min-width: 0; height: 58px; padding: 4px 2px; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 3px; font-family: inherit; font-size: 13px; line-height: 16px;
      color: #e8ecef; background: #181c21; border: 1px solid #2b3138; border-radius: 6px; cursor: pointer; }
    .scenes button:active { background: #5a3f12; border-color: #f5a623; }
    .scenes ha-icon { --mdc-icon-size: 24px; color: #f5a623; pointer-events: none; }
    .scenes span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .white { flex: none; position: relative; height: 44px; border-radius: 6px; cursor: pointer; touch-action: none; outline: none;
      background: linear-gradient(90deg, #ff9a3c, #ffd9a8 38%, #fff 66%, #c9deff); }
    .white:focus-visible { box-shadow: 0 0 0 2px #38d9c0; }
    .knob { position: absolute; top: 3px; bottom: 3px; width: 40px; box-sizing: border-box; border-radius: 4px;
      background: #0d0f12; border: 3px solid #fff; pointer-events: none; }
    .thermo { cursor: default; padding: 0 4px 0 10px; gap: 8px; }
    .thermo .now { font-size: 16px; margin-right: 6px; }
    .thermo .val { font-size: 20px; font-weight: 500; min-width: 54px; text-align: center; }
    .thermo button { pointer-events: auto !important; width: 56px; height: 48px; padding: 0; font-family: inherit; font-weight: 500;
      font-size: 26px; line-height: 1; color: #e8ecef; background: #2b3138; border: 0; border-radius: 4px; cursor: pointer; }
    .thermo button:active { background: #3c444d; }
  `;
}

// Guarded: the panel is also built as a file of its own (`npm run build:room`),
// and a dashboard may load both.
if (!customElements.get('hdd-room-panel')) {
  customElements.define('hdd-room-panel', HddRoomPanel);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'hdd-room-panel',
    name: 'HA Device Dashboard: Room panel',
    description: 'One room on one small wall display: lights, heating and watts. Hold a light to dim.',
    preview: false,
    documentationURL: 'https://github.com/TheIcelandicguy/ha-device-dashboard-card',
  });
}
