/**
 * `hdd-dz-settings` — the settings of the part selected in the tile designer's
 * workbench.
 *
 * - text: what it shows (name, room, model or its own text) and its size
 * - value: the role it reads (among those the devices have), its unit, its size
 * - toggle: the role it drives
 * - slider: the role it drives (brightness, position, temperature) and its Min
 *   and Max — the format's only slider fields besides orientation. There is no
 *   step: the card uses 1, or a thermostat's own. Fields the panel does not show
 *   (orientation, channel) are kept, since a patch names only what it changes.
 * - row, column: direction (side by side or stacked — the tile's own one too,
 *   so a design started as one line can be made to stack), then as below
 * - row, column, grid, each: gap, align, justify
 * - every part: grow
 *
 * Colour and the rest of the look come later; this panel offers none. It edits
 * nothing itself: each change is one `hdd-dz-patch` event, which the workbench
 * turns into one `updateNode` and so one undo step (a Direction change is a
 * `type` patch, which the workbench sends through `setDirection`). A text field reports on
 * `change` (Enter or leaving it), not on every key.
 *
 * Properties: `node` (the selected node), `path`, `roles` (what the devices of
 * the design's kinds have). Event (bubbling, composed): `hdd-dz-patch` —
 * `detail: { path, patch }`, a `Partial<DesignNode>`; a key set to undefined is
 * removed from the node.
 *
 * May import pure modules only.
 */
import { LitElement, html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import type { DesignNode, DesignRole, DesignStyle } from '../types';
import type { AvailableRoles } from './palette';
import {
  directionOf, isContainer, nodeLabel, roleLabel, sliderBoundDefault, sliderBoundPatch, sliderRoles, stylePatch,
  textBindingNote, toggleRoles, valueRoles,
} from './bench-model';
import { controlStyles, settingsStyles } from './styles';

const SIZES: ReadonlyArray<NonNullable<DesignStyle['size']>> = ['xs', 's', 'm', 'l', 'xl'];
const SIZE_LABELS: Record<string, string> = { xs: 'Extra small', s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large' };
const ALIGNS: ReadonlyArray<NonNullable<DesignStyle['align']>> = ['start', 'center', 'end', 'stretch'];
const JUSTIFIES: ReadonlyArray<NonNullable<DesignStyle['justify']>> = ['start', 'center', 'end', 'between'];
const GROWS = [0, 1, 2, 3, 4];
const DIRECTIONS = [{ value: 'row', label: 'Side by side' }, { value: 'column', label: 'Stacked' }];
const NO_ROLES: AvailableRoles = { device: [], channel: [], maxChannels: 0 };

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export class HddDzSettings extends LitElement {
  @property({ attribute: false }) node?: DesignNode;
  @property() path = '';
  @property({ attribute: false }) roles?: AvailableRoles;

  private _patch(patch: Partial<DesignNode>): void {
    this.dispatchEvent(new CustomEvent('hdd-dz-patch', {
      detail: { path: this.path, patch }, bubbles: true, composed: true,
    }));
  }

  private _style<K extends keyof DesignStyle>(key: K, value: DesignStyle[K] | undefined): void {
    if (!this.node) return;
    this._patch(stylePatch(this.node, key, value));
  }

  /**
   * Each select shows what the node has. `?selected` on the options is not
   * enough: once the user picks an option it is "dirty" (HTML spec), and adding
   * `selected` to it later no longer selects it — so moving between two parts
   * of one type could show the other part's value, or Default. After every
   * render each select's own `value` is set from its `data-value`, once the
   * options it needs exist.
   */
  protected updated(): void {
    for (const sel of this.renderRoot.querySelectorAll<HTMLSelectElement>('select[data-value]')) {
      const want = sel.dataset.value ?? '';
      if (sel.value !== want) sel.value = want;
    }
  }

  /** A `<select>` whose first option ("Default") clears the key. */
  private _select(id: string, label: string, value: string | undefined,
    options: ReadonlyArray<{ value: string; label: string }>, onPick: (v: string | undefined) => void,
    withDefault = true): TemplateResult {
    return html`
      <div class="field">
        <label for=${id}>${label}</label>
        <select id=${id} data-value=${value ?? ''} @change=${(e: Event) => { const v = (e.target as HTMLSelectElement).value; onPick(v === '' ? undefined : v); }}>
          ${withDefault ? html`<option value="" ?selected=${value === undefined}>Default</option>` : nothing}
          ${options.map(o => html`<option value=${o.value} ?selected=${o.value === value}>${o.label}</option>`)}
        </select>
      </div>`;
  }

  private _size(n: DesignNode): TemplateResult {
    return this._select('dz-set-size', 'Size', n.style?.size, SIZES.map(s => ({ value: s, label: SIZE_LABELS[s] })),
      v => this._style('size', v as DesignStyle['size']));
  }

  private _roleSelect(n: DesignNode, roles: DesignRole[], label = 'Reads'): TemplateResult {
    if (n.entity !== undefined && n.role === undefined) {
      return html`<p class="note">Reads a fixed entity, <span class="id">${n.entity}</span>. Edit it in YAML.</p>`;
    }
    return this._select('dz-set-role', label, n.role, roles.map(r => ({ value: r, label: roleLabel(r) })),
      v => { if (v) this._patch({ role: v as DesignRole }); }, false);
  }

  private _textBody(n: DesignNode): TemplateResult {
    // Bound to a role or an entity (YAML only): read-only, and Size patches only
    // `style`, so the binding is kept.
    const bound = textBindingNote(n);
    if (bound) return html`<p class="note text-binding">${bound}</p>${this._size(n)}`;
    const own = n.source === undefined;
    return html`
      ${this._select('dz-set-source', 'Shows', own ? 'own' : n.source,
        [{ value: 'name', label: 'Device name' }, { value: 'area', label: 'Room' }, { value: 'model', label: 'Model' }, { value: 'own', label: 'Own text' }],
        v => {
          if (v === 'own') { if (!own) this._patch({ source: undefined, text: n.text ?? 'Text' }); }
          else if (v) this._patch({ source: v as DesignNode['source'], text: undefined });
        }, false)}
      ${own ? html`
        <div class="field">
          <label for="dz-set-text">Text</label>
          <input id="dz-set-text" type="text" autocomplete="off" .value=${live(n.text ?? '')}
            @change=${(e: Event) => this._patch({ text: (e.target as HTMLInputElement).value })}>
        </div>` : nothing}
      ${this._size(n)}`;
  }

  private _valueBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    return html`
      ${this._roleSelect(n, valueRoles(roles, n.role))}
      <div class="field">
        <label for="dz-set-unit">Unit</label>
        <input id="dz-set-unit" type="text" autocomplete="off" placeholder="The device's own" .value=${live(n.unit ?? '')}
          @change=${(e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); this._patch({ unit: v || undefined }); }}>
      </div>
      ${this._size(n)}`;
  }

  private _sliderBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    const bound = (key: 'min' | 'max', label: string) => html`
      <div class="field">
        <label for="dz-set-${key}">${label}</label>
        <input id="dz-set-${key}" type="number" step="any" placeholder=${sliderBoundDefault(n.role, key)}
          .value=${live(n[key] === undefined ? '' : String(n[key]))}
          @change=${(e: Event) => this._patch(sliderBoundPatch(key, (e.target as HTMLInputElement).value))}>
      </div>`;
    return html`
      ${this._roleSelect(n, sliderRoles(roles, n.role), 'Drives')}
      ${bound('min', 'Min')}
      ${bound('max', 'Max')}`;
  }

  private _containerBody(n: DesignNode): TemplateResult {
    const gap = n.style?.gap;
    const dir = directionOf(n);
    return html`
      ${dir ? this._select('dz-set-dir', 'Direction', dir, DIRECTIONS,
        v => { if (v && v !== dir) this._patch({ type: v as 'row' | 'column' }); }, false) : nothing}
      <div class="field">
        <label for="dz-set-gap">Gap <span class="hint">px, 0–32</span></label>
        <input id="dz-set-gap" type="number" min="0" max="32" step="1" placeholder="Default" .value=${live(gap === undefined ? '' : String(gap))}
          @change=${(e: Event) => {
            const raw = (e.target as HTMLInputElement).value.trim();
            const v = Number(raw);
            this._style('gap', raw === '' || !Number.isFinite(v) ? undefined : Math.max(0, Math.min(32, Math.round(v))));
          }}>
      </div>
      ${this._select('dz-set-align', 'Align', n.style?.align, ALIGNS.map(a => ({ value: a, label: cap(a) })),
        v => this._style('align', v as DesignStyle['align']))}
      ${this._select('dz-set-justify', 'Justify', n.style?.justify,
        JUSTIFIES.map(j => ({ value: j, label: j === 'between' ? 'Space between' : cap(j) })),
        v => this._style('justify', v as DesignStyle['justify']))}`;
  }

  protected render(): TemplateResult {
    const n = this.node;
    if (!n) return html`<p class="note">Select a part on the tile or in the outline to change it.</p>`;
    const roles = this.roles ?? NO_ROLES;
    const isRoot = this.path === 'root';
    let body: TemplateResult | typeof nothing = nothing;
    if (n.type === 'text') body = this._textBody(n);
    else if (n.type === 'value') body = this._valueBody(n, roles);
    else if (n.type === 'toggle') body = this._roleSelect(n, toggleRoles(roles, n.role));
    else if (n.type === 'slider') body = this._sliderBody(n, roles);
    else if (isContainer(n)) body = this._containerBody(n);
    return html`
      <form class="settings" aria-label="Settings for ${isRoot ? 'the tile' : nodeLabel(n)}" @submit=${(e: Event) => e.preventDefault()}>
        <h4>${isRoot ? `Tile · ${nodeLabel(n)}` : nodeLabel(n)}</h4>
        ${body}
        ${this._select('dz-set-grow', 'Grow', n.style?.grow === undefined ? undefined : String(n.style.grow),
          GROWS.map(g => ({ value: String(g), label: g === 0 ? '0 — keep its own size' : `${g}` })),
          v => this._style('grow', v === undefined ? undefined : Number(v)))}
      </form>`;
  }

  static styles = [controlStyles, settingsStyles];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-dz-settings': HddDzSettings }
}
