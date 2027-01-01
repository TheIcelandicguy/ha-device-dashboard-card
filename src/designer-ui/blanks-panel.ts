/**
 * `hdd-dz-blanks`: a panel's Fill and Blanks, beside its Settings (on the
 * phone layout, the Blanks tab).
 *
 * - **Fill**, for the use the workbench shows (`uses[useIndex]`): per blank a
 *   text field (a text blank), an entity field over what its kind is filled
 *   from (`kindEntities`, the browser's own list to type and search), or a
 *   list blank's items, each with its entity, Name, Icon, Up, Down and Remove,
 *   and Add. A heating blank lists `heatingOffers` not in it yet, unticked;
 *   ticking one adds it. Each change is one `hdd-dz-uses { uses }`, one undo
 *   step in the shell.
 * - **Blanks**: a row per blank — its label, kind, List, name and Remove — and
 *   Add a blank. Blanks are the whole design's, shared by every page: it is
 *   given the whole design, and each change is one `hdd-dz-edit { design,
 *   full: true, uses? }` (a rename
 *   carries the uses with the fill key renamed); a refused one sets its control
 *   back and says the reason in the status line, said again when it is the same.
 *   A removal carries the uses with the blank's fill key gone, so one undo
 *   brings both back. A text blank is never made a list (its List is
 *   `aria-disabled`, saying why); one written so in YAML is left as it is, its
 *   Fill a line saying it is not filled here.
 *
 * Holds no design or uses of its own: what it draws is what it is given.
 */
import { LitElement, css, html, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { typed } from '../typed';
import type { BlankDef, BlankKind, TileDesign } from '../types';
import type { HomeAssistant } from 'custom-card-helpers';
import { BLANK_KINDS, ICON_NAME, MAX_BLANKS } from '../designer/validate';
import type { FillItem } from '../designer/expand';
import {
  KIND_WORDS, TEXT_LIST_WHY, addBlank, blankLabel, heatingOffersMemo, kindEntitiesMemo, moveFillItem, removeBlank, removeBlankInUses, renameBlank, renameBlankInUses,
  setBlankKind, setBlankLabel, setBlankList, setFill, type Use,
} from './panel-blanks';
import type { EditResult } from './model';
import { controlStyles, settingsStyles } from './styles';

type States = Record<string, { state: string; attributes: Record<string, any> } | undefined>;

const itemId = (it: FillItem): string => (typeof it === 'string' ? it : it?.entity ?? '');
const itemObj = (it: FillItem): { entity: string; name?: string; icon?: string } => (typeof it === 'string' ? { entity: it } : { ...it });
/** An item back to an id alone when it has nothing else. */
const itemOut = (o: { entity: string; name?: string; icon?: string }): FillItem => {
  const out: { entity: string; name?: string; icon?: string } = { entity: o.entity };
  if (o.name) out.name = o.name;
  if (o.icon) out.icon = o.icon;
  return out.name || out.icon ? out : out.entity;
};

export class HddDzBlanks extends LitElement {
  @property({ attribute: false }) design?: TileDesign;
  @property({ attribute: false }) uses: Use[] = [];
  /** The use the Fill is for (-1: none). */
  @property({ attribute: false }) useIndex = -1;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ type: Boolean, reflect: true }) narrow = false;

  @state() private _why = '';
  private _focusAfter?: string;
  /** The entity lists, worked out again only when the ids or names they show change. */
  private _kindList = kindEntitiesMemo();
  private _heating = heatingOffersMemo();
  /** What the last render read of `hass` (`_fromHass`). */
  private _hassDrawn: readonly unknown[] = [];

  /** What this panel shows of `hass`: the entity lists of the kinds filled
   *  here, the heating offers and the names of the list items. */
  private _fromHass(): unknown[] {
    const out: unknown[] = [];
    const use = this._use;
    if (!use) return out;
    for (const [name, b] of Object.entries(this._blanks)) {
      if (b.kind !== 'text') out.push(this._kindList(this._states, b.kind));
      if (b.kind === 'heating' && b.list) out.push(this._heating(this.hass as never));
      const v = use.fill[name];
      if (b.list && b.kind !== 'text') for (const it of Array.isArray(v) ? v as FillItem[] : v ? [v as FillItem] : []) out.push(this._states[itemId(it)]?.attributes?.friendly_name);
    }
    return out;
  }

  /** A new `hass` that changes nothing this panel shows draws nothing (a
   *  field being typed in keeps its text either way: `typed`). */
  protected shouldUpdate(changed: PropertyValues): boolean {
    if (changed.size === 1 && changed.has('hass')) {
      const now = this._fromHass();
      return now.length !== this._hassDrawn.length || now.some((x, i) => x !== this._hassDrawn[i]);
    }
    return true;
  }

  protected willUpdate(): void {
    this._hassDrawn = this._fromHass();
  }

  private get _blanks(): Record<string, BlankDef> {
    const b = this.design?.blanks;
    return b && typeof b === 'object' ? b as Record<string, BlankDef> : {};
  }

  private get _states(): States {
    return (this.hass?.states ?? {}) as States;
  }

  /** Say `why` in the status line: emptied first, so the same reason is said again. */
  private _say(why: string): void {
    this._why = '';
    if (why) void this.updateComplete.then(() => { this._why = why; });
    else this.requestUpdate();
  }

  private _edit(r: EditResult, uses?: Use[]): boolean {
    if (!r.ok) { this._say(r.reason); return false; }
    this._say('');
    this.dispatchEvent(new CustomEvent('hdd-dz-edit', { detail: { design: r.design, full: true, ...(uses ? { uses } : {}) }, bubbles: true, composed: true }));
    return true;
  }

  private _sendUses(uses: Use[]): void {
    this._say('');
    this.dispatchEvent(new CustomEvent('hdd-dz-uses', { detail: { uses }, bubbles: true, composed: true }));
  }

  private get _use(): Use | undefined {
    return this.useIndex >= 0 ? this.uses[this.useIndex] : undefined;
  }

  private _setUse(next: Use): void {
    this._sendUses(this.uses.map((u, i) => (i === this.useIndex ? next : u)));
  }

  /** An entity typed or picked: one of `kind`'s, else refused (and set back). */
  private _pick(kind: BlankKind, value: string): string | undefined {
    const v = value.trim();
    if (this._kindList(this._states, kind).some(e => e.id === v)) return v;
    this._say(`Pick ${KIND_WORDS[kind].toLowerCase() === 'thermostat' ? 'a thermostat' : `a ${KIND_WORDS[kind].toLowerCase()}`} from the list.`);
    return undefined;
  }

  /** Focus after an edit goes where `_focusAfter` names, once that element is
   *  drawn: the edit comes back as a new design or uses a render later. */
  protected updated(changed: PropertyValues): void {
    if (!this._focusAfter) return;
    const el = this.renderRoot.querySelector<HTMLElement>(this._focusAfter);
    if (el) { this._focusAfter = undefined; el.focus(); }
    else if (changed.has('design') || changed.has('uses')) this._focusAfter = undefined;
  }

  // ── Fill ──────────────────────────────────────────────────────────────────

  private _fillField(name: string, b: BlankDef, use: Use): TemplateResult {
    const id = `dz-fill-${name}`;
    const label = blankLabel(this.design!, name);
    const v = use.fill[name];
    if (b.kind === 'text' && b.list) {
      return html`<p class="note fill-blank fill-text-list" data-blank=${name}>${label}: a list of texts is not filled here.</p>`;
    }
    if (b.kind === 'text' && !b.list) {
      return html`
        <div class="field fill-blank" data-blank=${name}>
          <label for=${id}>${label} <span class="hint">Text</span></label>
          <input id=${id} type="text" autocomplete="off" placeholder="Empty" .value=${typed(typeof v === 'string' ? v : '')}
            @change=${(e: Event) => { const t = (e.target as HTMLInputElement).value.trim(); this._setUse(setFill(use, name, t || undefined)); }}>
        </div>`;
    }
    if (!b.list) {
      const cur = typeof v === 'string' ? v : v && !Array.isArray(v) ? itemId(v as FillItem) : '';
      return html`
        <div class="field fill-blank" data-blank=${name}>
          <label for=${id}>${label} <span class="hint">${KIND_WORDS[b.kind]}</span></label>
          <input id=${id} type="text" autocomplete="off" spellcheck="false" list="dz-fill-list-${b.kind}" placeholder="Empty"
            .value=${typed(cur)}
            @change=${(e: Event) => {
              const field = e.target as HTMLInputElement;
              const t = field.value.trim();
              if (!t) { this._setUse(setFill(use, name, undefined)); return; }
              const pick = this._pick(b.kind, t);
              if (pick) this._setUse(setFill(use, name, pick));
              else field.value = cur;
            }}>
        </div>`;
    }
    const items: FillItem[] = Array.isArray(v) ? v as FillItem[] : v ? [v as FillItem] : [];
    const setItems = (next: FillItem[]): void => this._setUse(setFill(use, name, next.length ? next : undefined));
    const offers = b.kind === 'heating' ? this._heating(this.hass as never).filter(o => !items.some(it => itemId(it) === o)) : [];
    return html`
      <fieldset class="fill-blank fill-list" data-blank=${name}>
        <legend>${label} <span class="hint">${KIND_WORDS[b.kind]} list, ${items.length}</span></legend>
        <ul role="list">${items.map((it, i) => {
          const o = itemObj(it);
          const named = this._states[o.entity]?.attributes?.friendly_name ?? o.entity;
          return html`
          <li class="fill-item" data-index=${String(i)}>
            <input class="fill-entity" type="text" autocomplete="off" spellcheck="false" list="dz-fill-list-${b.kind}"
              aria-label="${label} item ${i + 1}" .value=${typed(o.entity)}
              @change=${(e: Event) => {
                const field = e.target as HTMLInputElement;
                const pick = this._pick(b.kind, field.value);
                if (pick) setItems(items.map((x, j) => (j === i ? itemOut({ ...o, entity: pick }) : x)));
                else field.value = o.entity;
              }}>
            <input class="fill-name" type="text" autocomplete="off" aria-label="Name of ${label} item ${i + 1}" placeholder=${String(named)} .value=${typed(o.name ?? '')}
              @change=${(e: Event) => setItems(items.map((x, j) => (j === i ? itemOut({ ...o, name: (e.target as HTMLInputElement).value.trim() || undefined }) : x)))}>
            <input class="fill-icon" type="text" autocomplete="off" spellcheck="false" aria-label="Icon of ${label} item ${i + 1}" placeholder="mdi:lamp" .value=${typed(o.icon ?? '')}
              @change=${(e: Event) => {
                const field = e.target as HTMLInputElement;
                const t = field.value.trim();
                if (t && !ICON_NAME.test(t)) { this._say('An icon is written as mdi:lamp: letters, digits, - and _, a colon between.'); field.value = o.icon ?? ''; return; }
                setItems(items.map((x, j) => (j === i ? itemOut({ ...o, icon: t || undefined }) : x)));
              }}>
            <span class="fill-acts">
              <button type="button" class="fill-up" aria-label="Move ${label} item ${i + 1} up" aria-disabled=${i === 0 ? 'true' : nothing}
                @click=${() => { if (i === 0) { this._say('It is already the first.'); return; } this._focusAfter = `.fill-blank[data-blank="${name}"] .fill-item[data-index="${i - 1}"] .fill-up`; this._setUse(moveFillItem(use, name, i, i - 1)); }}>↑</button>
              <button type="button" class="fill-down" aria-label="Move ${label} item ${i + 1} down" aria-disabled=${i === items.length - 1 ? 'true' : nothing}
                @click=${() => { if (i === items.length - 1) { this._say('It is already the last.'); return; } this._focusAfter = `.fill-blank[data-blank="${name}"] .fill-item[data-index="${i + 1}"] .fill-down`; this._setUse(moveFillItem(use, name, i, i + 1)); }}>↓</button>
              <button type="button" class="fill-remove" aria-label="Remove ${label} item ${i + 1}"
                @click=${() => { this._focusAfter = `.fill-blank[data-blank="${name}"] .fill-add input`; setItems(items.filter((_, j) => j !== i)); }}>Remove</button>
            </span>
          </li>`; })}
        </ul>
        <div class="fill-add">
          <input type="text" autocomplete="off" spellcheck="false" list="dz-fill-list-${b.kind}" aria-label="Add to ${label}" placeholder="Add…"
            @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLElement).parentElement?.querySelector<HTMLButtonElement>('button')?.click(); } }}>
          <button type="button" class="fill-add-btn" @click=${(e: Event) => {
            const input = (e.currentTarget as HTMLElement).parentElement!.querySelector('input')!;
            const pick = this._pick(b.kind, input.value);
            if (!pick) return;
            input.value = '';
            this._focusAfter = `.fill-blank[data-blank="${name}"] .fill-add input`;
            setItems([...items, pick]);
          }}>Add</button>
        </div>
        ${offers.length ? html`
          <div class="offers" role="group" aria-label="Offered for ${label}">
            <p class="note">Found by name in the house. Tick one to add it.</p>
            ${offers.map(o => html`<label class="offer"><input type="checkbox" value=${o} .checked=${live(false)}
              @change=${() => setItems([...items, o])}>${this._states[o]?.attributes?.friendly_name ?? o} <span class="id">${o}</span></label>`)}
          </div>` : nothing}
      </fieldset>`;
  }

  private _renderFill(): TemplateResult {
    const use = this._use;
    const blanks = Object.entries(this._blanks);
    const kinds = [...new Set(blanks.map(([, b]) => b.kind))].filter(k => k !== 'text');
    return html`
      <section class="fill" aria-labelledby="dz-fill-h">
        <h3 id="dz-fill-h">Fill${use ? html` <span class="for">for ${use.name}</span>` : nothing}</h3>
        ${!blanks.length ? html`<p class="note">This panel has no blanks to fill.</p>`
          : !use ? html`<p class="note fill-none">Make a use (Shown as, above the panel) to fill the blanks.</p>`
          : html`${blanks.map(([n, b]) => this._fillField(n, b, use))}
            ${kinds.map(k => html`<datalist id="dz-fill-list-${k}">${this._kindList(this._states, k).map(e => html`<option value=${e.id}>${e.label}</option>`)}</datalist>`)}`}
      </section>`;
  }

  // ── Blanks ────────────────────────────────────────────────────────────────

  private _renderRow(name: string, b: BlankDef): TemplateResult {
    const label = blankLabel(this.design!, name);
    // A text blank cannot be made a list; one that is (YAML) can stop being one.
    const noList = b.kind === 'text' && b.list !== true;
    return html`
      <li class="blank-row" data-blank=${name}>
        <input class="blank-label" type="text" autocomplete="off" aria-label="Label of ${label}" placeholder=${name} .value=${typed(b.label ?? '')}
          @change=${(e: Event) => { const field = e.target as HTMLInputElement; if (!this._edit(setBlankLabel(this.design!, name, field.value))) field.value = b.label ?? ''; }}>
        <select class="blank-kind" aria-label="Kind of ${label}"
          @change=${(e: Event) => this._edit(setBlankKind(this.design!, name, (e.target as HTMLSelectElement).value as BlankKind))}>
          ${BLANK_KINDS.map(k => html`<option value=${k} ?selected=${k === b.kind} .selected=${live(k === b.kind)}>${KIND_WORDS[k]}</option>`)}
        </select>
        <label class="blank-list-l"><input class="blank-list" type="checkbox" .checked=${live(b.list === true)}
          aria-disabled=${noList ? 'true' : nothing} aria-describedby=${noList ? `dz-blank-list-why-${name}` : nothing}
          @change=${(e: Event) => this._edit(setBlankList(this.design!, name, (e.target as HTMLInputElement).checked))}>List</label>
        ${noList ? html`<span class="sr" id="dz-blank-list-why-${name}">${TEXT_LIST_WHY}</span>` : nothing}
        <input class="blank-name" type="text" autocomplete="off" spellcheck="false" aria-label="Name of ${label}" .value=${typed(name)}
          @change=${(e: Event) => {
            const field = e.target as HTMLInputElement;
            const to = field.value.trim();
            const r = renameBlank(this.design!, name, to);
            if (r.ok && r.design !== this.design) this._focusAfter = `.blank-row[data-blank="${to}"] .blank-name`;
            if (!this._edit(r, r.ok ? renameBlankInUses(this.uses, name, to) : undefined)) field.value = name;
          }}>
        <button type="button" class="blank-remove" aria-label="Remove ${label}"
          @click=${() => { if (this._edit(removeBlank(this.design!, name), removeBlankInUses(this.uses, name))) this._focusAfter = '.blank-add-btn'; }}>Remove</button>
      </li>`;
  }

  private _renderBlanks(): TemplateResult {
    const blanks = Object.entries(this._blanks);
    const full = blanks.length >= MAX_BLANKS;
    return html`
      <section class="blanks" aria-labelledby="dz-blanks-h">
        <h3 id="dz-blanks-h">Blanks</h3>
        <p class="note">What each use fills in. A part reads a blank in its Reads.</p>
        ${blanks.length ? html`<ul role="list" class="blank-rows">${blanks.map(([n, b]) => this._renderRow(n, b))}</ul>` : html`<p class="note">No blanks yet.</p>`}
        <div class="blank-add">
          <select id="dz-blank-add-kind" aria-label="Kind of the new blank">
            ${BLANK_KINDS.map(k => html`<option value=${k}>${KIND_WORDS[k]}</option>`)}
          </select>
          <button type="button" class="blank-add-btn" aria-disabled=${full ? 'true' : nothing}
            @click=${() => {
              const kind = this.renderRoot.querySelector<HTMLSelectElement>('#dz-blank-add-kind')?.value as BlankKind ?? 'light';
              const r = addBlank(this.design!, { kind });
              if (r.ok && r.name) this._focusAfter = `.blank-row[data-blank="${r.name}"] .blank-label`;
              this._edit(r);
            }}>Add a blank</button>
        </div>
        <p class="blanks-why" role="status" aria-live="polite">${this._why}</p>
      </section>`;
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this.design) return nothing;
    return html`${this._renderFill()}${this._renderBlanks()}`;
  }

  static styles = [controlStyles, settingsStyles, css`
    :host { display: flex; flex-direction: column; gap: 14px; }
    h3 { margin: 0 0 6px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--t2); }
    h3 .for { font-weight: 400; color: var(--t2); text-transform: none; letter-spacing: 0; }
    section { display: flex; flex-direction: column; gap: 8px; }
    fieldset { border: 1px solid var(--border2); border-radius: 6px; padding: 6px 8px; margin: 0; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    legend { font-size: 12px; color: var(--text); padding: 0 4px; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .fill-item { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4px; align-items: center; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
    .fill-entity { grid-column: 1 / -1; }
    .fill-acts { grid-column: 1 / -1; display: flex; gap: 4px; }
    .fill-acts button { min-width: 28px; }
    .fill-acts button[aria-disabled='true'] { opacity: 0.45; }
    .fill-add { display: flex; gap: 4px; }
    .fill-add input { flex: 1; }
    .offers { display: flex; flex-direction: column; gap: 4px; }
    .offer { display: flex; gap: 6px; align-items: center; font-size: 12px; color: var(--text); }
    .offer input { width: 16px; height: 16px; margin: 0; }
    .id { font-family: var(--mono); font-size: 10px; color: var(--t2); }
    .blank-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 4px 6px; align-items: center; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
    .blank-label { grid-column: 1 / -1; }
    .blank-kind { grid-column: 1 / 2; }
    .blank-list-l { grid-column: 2 / 4; }
    .blank-name { grid-column: 1 / 3; font-family: var(--mono); font-size: 10px !important; color: var(--t2); }
    .blank-list-l { display: flex; gap: 4px; align-items: center; }
    .blank-list { width: 16px; height: 16px; margin: 0; }
    .blank-list[aria-disabled='true'] { opacity: 0.45; }
    .blank-remove { color: var(--red); }
    .blank-add { display: flex; gap: 6px; }
    .blank-add select { flex: 1; }
    .blank-add-btn[aria-disabled='true'] { opacity: 0.45; }
    .blanks-why { margin: 0; font-size: 12px; color: var(--amber); min-height: 1em; }
    :host([narrow]) .blank-row > *, :host([narrow]) .fill-item > input, :host([narrow]) .fill-acts button,
    :host([narrow]) .fill-add > *, :host([narrow]) .blank-add > *, :host([narrow]) .fill-blank input { min-height: 40px; }
  `];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-dz-blanks': HddDzBlanks }
}

