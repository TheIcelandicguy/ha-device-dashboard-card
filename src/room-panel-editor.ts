/**
 * The panel card's editor (`hdd-room-panel-editor`, the card's tag with
 * `-editor` under a `ROOM_TAG` build): what Home Assistant's edit dialog shows
 * for a `custom:hdd-room-panel` card in place of YAML. It sits in Home
 * Assistant's dialog, so it draws with the theme's variables, not the panel's
 * dark palette.
 *
 * One of four bodies (`editorState`): a panel design — its name and screen,
 * then Fill, one row per blank (an entity picker, a text field, or a list's
 * items with Add, Remove, Up, Down, Name and Icon), the fill's keys no blank
 * declares under "Not used by this design", then Language and Height —; an
 * invalid design, its name and first error; the earlier room settings, with
 * Convert to a design behind a confirm; or no design at all.
 *
 * Design panel (on the design, invalid and empty bodies) loads the designer
 * as the main editor's Design tiles does and opens it on this display's panel
 * (`HddDesigner.open({ panel, onPanel })`); its Apply comes back here as one
 * config with the new design and fill (`withDesign`). Whether one is open, and
 * whether this editor is still on the page, is asked after the load, so two
 * presses open one designer and a load that ends after the editor left opens
 * none; every new `hass` is handed to it. Where the card cannot find its own
 * URL (the stand-alone panel file of `npm run build:room`, which has no
 * designer beside it), the button is not drawn: one line says the designer
 * comes with the card's own bundle.
 *
 * A `hass` push draws the editor only when something it shows changed: the
 * entity list (`hass.states`' keys, `hass.entities`) or the language. The
 * pickers are given each new `hass` directly.
 *
 * Every edit is a pure function of `room-panel-editor-logic.ts` and goes out
 * as one `config-changed` (`{ config }`, bubbling, composed), never for a
 * config equal to the one it has: a config is changed only when its user
 * presses something. Home Assistant's `ha-entity-picker` is used when the page
 * has it (Home Assistant defines it; this file never loads it); without it a
 * text field with a list of the matching entities does the same. It never
 * throws, whatever the config.
 */
import { LitElement, html, css, nothing, type TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { typed } from './typed';
import { ICON_NAME } from './designer/validate';
import { CARD_FILE, cardUrl, loadDesigner } from './designer-loader';
import {
  addItem, blankRows, convertLegacy, editorState, withDesign, heightShown, isEntityId, kindDomains, listNote, moveItem, parseHeight, removeItem, removeStrays,
  setBlank, setHeight, setItemIcon, setItemName, setItemText, setLanguage, wrongDomain, type BlankRow, type EditorState,
} from './room-panel-editor-logic';

type Config = Record<string, unknown>;
/** The designer overlay, as far as this editor uses it. */
interface DesignerEl extends HTMLElement { close(): void; hass?: unknown }
interface DesignerClass {
  open(o: {
    hass?: unknown; config?: unknown; returnFocus?: HTMLElement | null; onClose?: () => void;
    panel: { design?: unknown; fill?: unknown; name?: string };
    onPanel: (r: { design: unknown; fill: Record<string, unknown> }) => boolean;
  }): DesignerEl;
}
interface EditorHass { states?: Record<string, { attributes?: Record<string, unknown> } | undefined>; entities?: unknown; language?: string }

/** Why a typed entity id was refused. */
export const ID_WHY = 'That is not an entity id. An entity id is a domain, a dot and a name, such as light.stofa_loft.';
/** Why a typed icon was refused. */
export const ICON_WHY = 'An icon is an icon name such as mdi:lamp.';
/** Design panel pressed before Home Assistant gave the editor its `hass`. */
export const NO_HASS_WHY = 'Home Assistant has not connected to this editor yet. Try again in a moment.';
/** In place of Design panel where the card cannot find its own URL. */
export const DESIGNER_ELSEWHERE = `Design panel comes with the card's own bundle (${CARD_FILE}): add it as a dashboard resource to design this display here.`;
const FIRST_WHY = 'It is already the first.';
const LAST_WHY = 'It is already the last.';

const isObj = (x: unknown): x is Config => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Whether two `states` maps hold the same entity ids (not the same states). */
function sameKeys(a: object | undefined, b: object | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  let n = 0;
  for (const k in b) { if (!Object.prototype.hasOwnProperty.call(a, k)) return false; n++; }
  return n === Object.keys(a).length;
}
/** A kind's domains as the picker's `includeDomains`, one array per kind. */
const PICKER_DOMAINS = new Map<string, string[]>();
function pickerDomains(kind: string): string[] {
  let d = PICKER_DOMAINS.get(kind);
  if (!d) PICKER_DOMAINS.set(kind, d = [...kindDomains(kind)]);
  return d;
}
/** The same config, as JSON: what decides whether an edit changed anything. */
function same(a: unknown, b: unknown): boolean {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
}

export class HddRoomPanelEditor extends LitElement {
  static properties = {
    _config: { state: true },
    _why: { state: true },
    _confirm: { state: true },
    _loadWhy: { state: true },
  };

  private _hass?: EditorHass;
  /** Counts the `hass` changes the editor shows (its entity lists' key). */
  private _hassRev = 0;
  /** The sorted entity lists by kind, for `_hassRev`. */
  private _lists = new Map<string, Array<{ id: string; name: string }>>();
  private _listsRev = -1;
  declare _config: Config;
  /** A refusal said under a field, by the field's key (a blank's name, `height`). */
  declare _why: Record<string, string>;
  /** Convert to a design is being asked. */
  declare _confirm: boolean;
  /** Why the designer could not be loaded or opened, under Design panel. */
  declare _loadWhy: string;
  private _pickerWatch = false;
  /** The designer this editor opened, while it is open. */
  private _designer?: DesignerEl;

  constructor() {
    super();
    this._config = {};
    this._why = {};
    this._confirm = false;
    this._loadWhy = '';
  }

  get hass(): EditorHass | undefined { return this._hass; }
  /** Every new `hass` goes to an open designer and to the pickers; the editor
   *  draws again only for what it shows (entity ids, the registry, the language). */
  set hass(h: EditorHass | undefined) {
    const old = this._hass;
    this._hass = h;
    if (this._designer) this._designer.hass = h;
    if (old === h) return;
    const shown = !old || !h || old.entities !== h.entities || old.language !== h.language || !sameKeys(old.states, h.states);
    if (shown) { this._hassRev++; this.requestUpdate('hass', old); return; }
    for (const el of this.renderRoot?.querySelectorAll?.('ha-entity-picker') ?? []) (el as HTMLElement & { hass?: unknown }).hass = h;
  }

  setConfig(config: unknown): void {
    this._config = isObj(config) ? config : {};
  }

  connectedCallback(): void {
    super.connectedCallback();
    // Home Assistant defines its picker when its own code needs it: once it
    // does, the fields become pickers.
    if (!this._pickerWatch && !customElements.get('ha-entity-picker')) {
      this._pickerWatch = true;
      void customElements.whenDefined('ha-entity-picker').then(() => this.requestUpdate());
    }
  }

  /** Going away: an open designer closes with it (saving unapplied work as a
   *  copy in My panels; nothing is sent here). */
  disconnectedCallback(): void {
    super.disconnectedCallback();
    const d = this._designer;
    this._designer = undefined;
    if (d?.isConnected) { try { d.close(); } catch { /* it goes with the page */ } }
  }

  /** Design panel: the designer loaded as the main card's editor loads it,
   *  then opened on this display's panel. A failure is said under the button,
   *  and the next press tries again. Apply writes the design and its fill. */
  private async _openDesigner(button: HTMLElement): Promise<void> {
    if (this._designer?.isConnected) return;
    if (!this.hass) { this._loadWhy = NO_HASS_WHY; return; }
    const r = await loadDesigner(cardUrl());
    // Asked after the load: a second press during it, or an editor that left
    // the page meanwhile, opens nothing.
    if (!this.isConnected || this._designer?.isConnected) return;
    if (r !== 'ok') {
      this._loadWhy = `The designer could not be loaded (${r.error}). Reinstall or update the card, then hard-refresh.`;
      return;
    }
    try {
      const cls = customElements.get('hdd-designer') as unknown as DesignerClass;
      const st = editorState(this._config);
      const design = st.kind === 'empty' ? undefined : this._config.design;
      const el = cls.open({
        hass: this.hass, returnFocus: button,
        panel: { design, fill: this._config.fill },
        onPanel: ({ design: d, fill }) => {
          if (!this.isConnected) return false;
          this._emit(withDesign(this._config, d, fill));
          return true;
        },
        onClose: () => {
          if (this._designer === el) this._designer = undefined;
          // The button that opened it is gone when Apply changed which body
          // this editor draws (no design → a design): focus goes to the one
          // drawn now, never to the page.
          if (!button.isConnected) void this.updateComplete.then(() => { if (this.isConnected) this.renderRoot.querySelector<HTMLElement>('.design-panel')?.focus(); });
        },
      });
      this._designer = el;
      this._loadWhy = '';
    } catch (e) {
      this._loadWhy = `The designer could not be opened (${String((e as Error)?.message ?? e)}).`;
    }
  }

  /** Send a config that differs from the one held; an equal one sends nothing. */
  protected _emit(next: Config): void {
    if (same(next, this._config)) return;
    this._config = next;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: next }, bubbles: true, composed: true }));
  }

  private _say(key: string, why = ''): void {
    if ((this._why[key] ?? '') === why) return;
    this._why = { ...this._why, [key]: why };
  }

  /** An entity's friendly name, else its id. */
  private _nameOf(id: string): string {
    const n = this.hass?.states?.[id]?.attributes?.friendly_name;
    return typeof n === 'string' && n.trim() ? n : id;
  }

  /** The entities Home Assistant has of a kind's domains, by name; worked out
   *  again only when the editor's `hass` key moves. */
  private _entitiesOf(kind: string): Array<{ id: string; name: string }> {
    if (this._listsRev !== this._hassRev) { this._lists.clear(); this._listsRev = this._hassRev; }
    const kept = this._lists.get(kind);
    if (kept) return kept;
    const domains = kindDomains(kind);
    const out = Object.keys(this.hass?.states ?? {}).filter(id => domains.includes(id.slice(0, id.indexOf('.'))))
      .map(id => ({ id, name: this._nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    this._lists.set(kind, out);
    return out;
  }

  // ── edits ──────────────────────────────────────────────────────────────────

  /** A typed or picked id for a single blank: an id of the kind's domains, or
   *  empty to clear; else refused, said, and the field (a text field or the
   *  picker) set back to the stored value. */
  private _setEntity(row: BlankRow, raw: string, field?: HTMLElement & { value?: string }): void {
    const id = raw.trim();
    const why = id && !isEntityId(id) ? ID_WHY : wrongDomain(row.kind, id);
    if (why) {
      this._say(row.name, why);
      if (field) field.value = row.value;
      return;
    }
    this._say(row.name);
    this._emit(setBlank(this._config, row.name, id));
  }

  private _add(row: BlankRow, raw: string, field?: HTMLInputElement | null): void {
    const id = raw.trim();
    if (!id) return;
    if (row.kind !== 'text') {
      const why = !isEntityId(id) ? ID_WHY : wrongDomain(row.kind, id);
      if (why) { this._say(row.name, why); return; }
    }
    this._say(row.name);
    if (field) field.value = '';
    this._emit(addItem(this._config, row.name, id, row.kind));
  }

  private _move(row: BlankRow, i: number, by: -1 | 1): void {
    const to = i + by;
    if (to < 0 || to >= row.items.length) { this._say(row.name, by < 0 ? FIRST_WHY : LAST_WHY); return; }
    this._say(row.name);
    this._emit(moveItem(this._config, row.name, i, to));
    // Focus follows the item to its new place.
    const sel = `[data-blank="${row.name}"] li[data-i="${to}"] .${by < 0 ? 'up' : 'down'}`;
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(sel)?.focus());
  }

  private _icon(row: BlankRow, i: number, raw: string, field: HTMLInputElement): void {
    const icon = raw.trim();
    if (icon && !ICON_NAME.test(icon)) { this._say(row.name, ICON_WHY); field.value = row.items[i]?.icon ?? ''; return; }
    this._say(row.name);
    this._emit(setItemIcon(this._config, row.name, i, icon));
  }

  private _height(field: HTMLInputElement): void {
    const h = parseHeight(field.value);
    if (!h.ok) { this._say('height', h.reason); field.value = heightShown(this._config.height); return; }
    this._say('height');
    this._emit(setHeight(this._config, field.value));
  }

  // ── render ─────────────────────────────────────────────────────────────────

  protected render(): TemplateResult {
    let st: EditorState;
    try { st = editorState(this._config); } catch { st = { kind: 'empty' }; }
    try {
      return html`<div class="ed state-${st.kind}">${this._body(st)}</div>`;
    } catch (e) {
      return html`<div class="ed"><p class="note">${String((e as Error)?.message ?? e).slice(0, 200)}</p></div>`;
    }
  }

  /** Design panel, and what a failed load said under it. */
  private _designButton(st: EditorState): TemplateResult {
    if (!cardUrl()) return html`<p class="note designer-elsewhere">${DESIGNER_ELSEWHERE}</p>`;
    return html`
      <div class="dsn-panel">
        <button type="button" class="primary design-panel" aria-describedby=${this._loadWhy ? 'hdd-load-why' : nothing}
          @click=${(e: Event) => { void this._openDesigner(e.currentTarget as HTMLElement); }}>Design panel</button>
        ${st.kind === 'empty' ? html`<p class="note">Opens the designer on a new panel for this display.</p>` : nothing}
        ${this._loadWhy ? html`<p class="note warn load-why" id="hdd-load-why" role="alert">${this._loadWhy}</p>` : nothing}
      </div>`;
  }

  private _body(st: EditorState): TemplateResult {
    if (st.kind === 'legacy') return this._legacy();
    if (st.kind === 'empty') {
      return html`<p class="lead empty-line">This panel has no design yet.</p>${this._designButton(st)}`;
    }
    if (st.kind === 'invalid') {
      return html`
        <p class="lead"><strong class="pname">${st.name || 'This panel'}</strong></p>
        <p class="note warn error-line" role="alert">${st.error}</p>
        ${this._designButton(st)}`;
    }
    const { rows, strays } = blankRows(st.design, this._config.fill);
    const kinds = [...new Set(rows.filter(r => r.kind !== 'text').map(r => r.kind))];
    const picker = !!customElements.get('ha-entity-picker');
    return html`
      <p class="lead"><strong class="pname">${st.name || 'Panel'}</strong>${st.screen ? html` · <span class="screen">${st.screen}</span>` : nothing}</p>
      ${this._designButton(st)}
      <section class="fill" aria-labelledby="hdd-fill-h">
        <h3 id="hdd-fill-h">Fill</h3>
        ${rows.length ? rows.map(r => this._row(r, picker))
          : html`<p class="note no-blanks">This design has no blanks: every display that has it shows the same.</p>`}
        ${strays.length ? html`
          <div class="strays" role="group" aria-labelledby="hdd-strays-h">
            <h4 id="hdd-strays-h">Not used by this design</h4>
            <p class="note stray-keys">${strays.join(', ')}</p>
            <p class="note strays-why">The display reads none of these. They stay, through Apply in the designer too, until Remove takes them out.</p>
            <button type="button" class="remove-strays" @click=${() => this._emit(removeStrays(this._config))}>Remove</button>
          </div>` : nothing}
      </section>
      ${picker ? nothing : kinds.map(k => html`<datalist id="hdd-dl-${k}">${this._entitiesOf(k).map(e => html`<option value=${e.id}>${e.name}</option>`)}</datalist>`)}
      ${this._settings()}`;
  }

  /** One blank: its label and its field, and the line a refusal is said on. */
  private _row(r: BlankRow, picker: boolean): TemplateResult {
    const id = `hdd-b-${r.name}`;
    const whyId = `hdd-why-${r.name}`;
    const why = html`<p class="note why" id=${whyId} role="status">${this._why[r.name] ?? ''}</p>`;
    if (r.list) return this._list(r, picker, why, whyId);
    let field: TemplateResult;
    if (r.kind === 'text') {
      field = html`<input id=${id} type="text" autocomplete="off" .value=${typed(r.value)}
        @change=${(e: Event) => this._emit(setBlank(this._config, r.name, (e.target as HTMLInputElement).value))}>`;
    } else if (picker) {
      field = html`<ha-entity-picker id=${id} .hass=${this.hass} .value=${live(r.value)} .includeDomains=${pickerDomains(r.kind)} .label=${r.label}
        allow-custom-entity @value-changed=${(e: CustomEvent<{ value?: unknown }>) => {
          e.stopPropagation();
          this._setEntity(r, String(e.detail?.value ?? ''), e.currentTarget as HTMLElement & { value?: string });
        }}></ha-entity-picker>`;
    } else {
      field = html`<input id=${id} type="text" autocomplete="off" spellcheck="false" list="hdd-dl-${r.kind}" .value=${typed(r.value)}
        aria-describedby=${whyId} placeholder=${`${kindDomains(r.kind)[0] ?? 'light'}.…`}
        @change=${(e: Event) => this._setEntity(r, (e.target as HTMLInputElement).value, e.target as HTMLInputElement)}>`;
    }
    return html`
      <div class="blank" data-blank=${r.name}>
        <label for=${id}>${r.label}</label>
        ${field}
        ${r.value && r.kind !== 'text' ? html`<span class="note ent-name">${this._nameOf(r.value)}</span>` : nothing}
        ${why}
      </div>`;
  }

  /** A list blank: its items, each with Name, Icon, Up, Down and Remove, then Add. */
  private _list(r: BlankRow, picker: boolean, why: TemplateResult, whyId: string): TemplateResult {
    const addId = `hdd-add-${r.name}`;
    const n = r.items.length;
    return html`
      <fieldset class="blank list" data-blank=${r.name}>
        <legend>${r.label}</legend>
        ${n ? html`<ul class="items">${r.items.map((it, i) => {
          const who = it.odd ? `item ${i + 1}` : r.kind === 'text' ? (it.text ?? '') : it.name || this._nameOf(it.entity);
          return html`
          <li class="item" data-i=${String(i)}>
            ${it.odd ? html`<span class="ent note odd">Item ${i + 1} is not ${r.kind === 'text' ? 'words' : 'an entity'}: the display leaves it out.</span>`
            : r.kind === 'text' ? html`<label class="sub words">Words <input class="iword" type="text" autocomplete="off" .value=${typed(it.text ?? '')}
                @change=${(e: Event) => this._emit(setItemText(this._config, r.name, i, (e.target as HTMLInputElement).value))}></label>`
            : html`
            <span class="ent"><span class="ent-name">${this._nameOf(it.entity)}</span> <code>${it.entity}</code></span>
            <label class="sub">Name <input class="iname" type="text" autocomplete="off" .value=${typed(it.name ?? '')} placeholder=${this._nameOf(it.entity)}
              @change=${(e: Event) => this._emit(setItemName(this._config, r.name, i, (e.target as HTMLInputElement).value))}></label>
            <label class="sub">Icon <input class="iicon" type="text" autocomplete="off" spellcheck="false" .value=${typed(it.icon ?? '')} placeholder="mdi:…"
              aria-describedby=${whyId} @change=${(e: Event) => this._icon(r, i, (e.target as HTMLInputElement).value, e.target as HTMLInputElement)}></label>`}
            <span class="acts">
              <button type="button" class="up" aria-label="Move ${who} up" aria-disabled=${i === 0 ? 'true' : nothing} @click=${() => this._move(r, i, -1)}>Up</button>
              <button type="button" class="down" aria-label="Move ${who} down" aria-disabled=${i === n - 1 ? 'true' : nothing} @click=${() => this._move(r, i, 1)}>Down</button>
              <button type="button" class="remove" aria-label="Remove ${who}" @click=${() => {
                this._say(r.name);
                this._emit(removeItem(this._config, r.name, i));
                void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`#${addId}`)?.focus());
              }}>Remove</button>
            </span>
          </li>`; })}</ul>` : html`<p class="note none">None yet.</p>`}
        <div class="add-line">
          ${picker && r.kind !== 'text' ? html`<ha-entity-picker id=${addId} .hass=${this.hass} .value=${''} .includeDomains=${pickerDomains(r.kind)} .label=${`Add to ${r.label}`}
              allow-custom-entity @value-changed=${(e: CustomEvent<{ value?: unknown }>) => {
                e.stopPropagation();
                const v = String(e.detail?.value ?? '');
                const el = e.target as HTMLElement & { value?: string };
                this._add(r, v);
                el.value = '';
              }}></ha-entity-picker>`
            : html`<label class="sr" for=${addId}>Add to ${r.label}</label>
              <input id=${addId} type="text" autocomplete="off" spellcheck="false" list=${r.kind === 'text' ? nothing : `hdd-dl-${r.kind}`} aria-describedby=${whyId}
                placeholder=${r.kind === 'text' ? 'Add words' : `Add: ${kindDomains(r.kind)[0] ?? 'light'}.…`}
                @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); const f = e.target as HTMLInputElement; this._add(r, f.value, f); } }}>
              <button type="button" class="add" @click=${() => { const f = this.renderRoot.querySelector<HTMLInputElement>(`#${addId}`); this._add(r, f?.value ?? '', f); }}>Add</button>`}
        </div>
        ${listNote(n) ? html`<p class="note list-cap">${listNote(n)}</p>` : nothing}
        ${why}
      </fieldset>`;
  }

  private _settings(): TemplateResult {
    const lang = typeof this._config.language === 'string' ? this._config.language : '';
    const h = this._config.height;
    return html`
      <section class="settings" aria-label="Display">
        <div class="blank">
          <label for="hdd-lang">Language</label>
          <select id="hdd-lang" .value=${live(lang)} @change=${(e: Event) => this._emit(setLanguage(this._config, (e.target as HTMLSelectElement).value))}>
            <option value="" ?selected=${lang === ''}>Home Assistant's</option>
            <option value="en" ?selected=${lang === 'en'}>English</option>
            <option value="is" ?selected=${lang === 'is'}>Íslenska</option>
            ${lang && lang !== 'en' && lang !== 'is' ? html`<option value=${lang} selected>${lang}</option>` : nothing}
          </select>
        </div>
        <div class="blank">
          <label for="hdd-height">Height</label>
          <input id="hdd-height" type="text" inputmode="numeric" autocomplete="off" placeholder="Automatic" aria-describedby="hdd-why-height"
            .value=${typed(heightShown(h))} @change=${(e: Event) => this._height(e.target as HTMLInputElement)}>
          <p class="note why" id="hdd-why-height" role="status">${this._why.height ?? 'Pixels; empty fills the window.'}</p>
        </div>
      </section>`;
  }

  private _legacy(): TemplateResult {
    return html`
      <p class="lead legacy-line">This display uses the earlier room settings (lights and heating in YAML) and keeps working as it is.
        Convert it to a design to fill it in here and change its layout in the designer.</p>
      ${this._confirm ? html`
        <div class="confirm" role="group" aria-labelledby="hdd-conv-q">
          <p id="hdd-conv-q">Convert this display to a design? It draws the same parts; the earlier settings are replaced in its config.</p>
          <button type="button" class="primary confirm-convert" @click=${() => { this._confirm = false; this._emit(convertLegacy(this._config)); }}>Convert</button>
          <button type="button" class="cancel-convert" @click=${() => {
            this._confirm = false;
            void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.convert')?.focus());
          }}>Cancel</button>
        </div>`
      : html`<button type="button" class="primary convert" @click=${() => {
          this._confirm = true;
          void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.cancel-convert')?.focus());
        }}>Convert to a design</button>`}`;
  }

  static styles = css`
    :host { display: block; container-type: inline-size; color: var(--primary-text-color, #212121); font-family: var(--ha-font-family-body, Roboto, sans-serif); }
    .ed { display: grid; gap: 12px; }
    .ed > button { justify-self: start; }
    .lead { margin: 0; }
    h3 { margin: 4px 0; font-size: 1.05em; }
    h4 { margin: 0; font-size: 1em; }
    .note { margin: 0; color: var(--secondary-text-color, #727272); font-size: .9em; }
    .note.warn { color: var(--error-color, #db4437); }
    .fill, .settings { display: grid; gap: 10px; }
    .blank { display: grid; gap: 4px; margin: 0; }
    fieldset.blank { border: 1px solid var(--divider-color, #e0e0e0); border-radius: 8px; padding: 8px 10px; }
    legend, label { font-weight: 500; }
    label.sub { font-weight: 400; display: inline-flex; gap: 4px; align-items: center; }
    input, select, button { font: inherit; color: inherit; box-sizing: border-box; min-height: 32px; }
    input, select { background: var(--card-background-color, #fff); border: 1px solid var(--divider-color, #e0e0e0); border-radius: 6px; padding: 4px 8px; max-width: 100%; }
    button { background: var(--secondary-background-color, #f3f3f3); border: 1px solid var(--divider-color, #e0e0e0); border-radius: 6px; padding: 4px 12px; cursor: pointer; }
    button.primary { background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); border-color: transparent; }
    button[aria-disabled="true"] { opacity: .5; cursor: default; }
    :focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
    .items { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .item { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; padding-bottom: 8px; border-bottom: 1px solid var(--divider-color, #e0e0e0); }
    .ent, label.words { flex: 1 1 100%; }
    .iword { flex: 1 1 auto; }
    code { font-size: .85em; color: var(--secondary-text-color, #727272); }
    .acts { display: inline-flex; gap: 6px; }
    .iname { width: 10em; } .iicon { width: 9em; }
    .add-line { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .add-line input, .add-line ha-entity-picker { flex: 1 1 12em; }
    .strays { display: grid; gap: 6px; padding: 8px 10px; border: 1px dashed var(--divider-color, #e0e0e0); border-radius: 8px; justify-items: start; }
    .dsn-panel { display: grid; gap: 4px; justify-items: start; }
    .confirm { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .confirm p { flex: 1 1 100%; margin: 0; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    @container (max-width: 500px) {
      input, select, button { min-height: 40px; }
      .iname, .iicon { width: 100%; }
      label.sub { flex: 1 1 100%; }
    }
  `;
}
