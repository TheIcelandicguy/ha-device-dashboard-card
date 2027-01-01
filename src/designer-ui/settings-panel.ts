/**
 * `hdd-dz-settings` — the settings of the part selected in the tile designer's
 * workbench.
 *
 * - text: what it shows (name, room, model or its own text) and its size
 * - value: the role it reads (among those the devices have), its unit, its size.
 *   A value or bar reading a fixed entity has Reads over the workbench device's
 *   own sensors (`readsChoices`: a bar's only numeric ones; its own entity kept,
 *   by name when it is the device's own, else by id), one
 *   `{ entity }` patch, and inside a Per channel block a line that every channel
 *   shows the same reading (`readsNote`). A toggle or Label bound to an entity
 *   keeps the "Edit it in YAML" note.
 * - nothing selected: the **Tile settings** — the design's `tile` block: Background
 *   and Accent (the colour control below), Corner radius, Padding, Minimum height
 *   and Width in columns (`tileNumberPatch`: rounded and clamped, empty clears),
 *   the line `spanNote` gives when the room has fewer columns than that, and one
 *   line saying the grid's tile size, columns and gap are the editor's. Each
 *   change is one `hdd-dz-tile` event — `detail: { patch, draft? }`, a
 *   `Partial<DesignTile>` — which the workbench turns into one `updateTile`.
 * - toggle: the role it drives, and its Shape (Switch — no `shape` —, Round
 *   button, Pill; `shapePatch`). An input (press) toggle is not offered Pill
 *   unless it already is one (`shapeChoices`).
 * - a number field (the Tile numbers, Min / Max, Columns) shows, once changed,
 *   the value it wrote — rounded, clamped or cleared (`shownBack`).
 * - slider: the role it drives (brightness, position, temperature), its Min
 *   and Max and its Thickness (Default — the browser's track, no key —, Thin,
 *   Medium, Thick). There is no step: the card uses 1, or a thermostat's own. A
 *   field the panel does not show (orientation) is kept, since a patch names only
 *   what it changes.
 * - bar: the reading it shows (among those with a natural range the devices
 *   have), Min, Max, Direction (horizontal or vertical — its `orientation`), Size
 * - icon: the role whose state it shows, its size
 * - a value or Label reading a house info item (`info`, a free design only):
 *   **Shows** (every item, grouped House / System; `infoShowsPatch` drops what
 *   the new item does not take), **Room** (device items: Whole house, each room
 *   the card's devices are in — `rooms` — by name, No room), **As** (items with
 *   names: Number / List), **Names shown** (List only, 1–10, empty clears),
 *   a value's Unit, **Highlight when not zero** (items with a number) and Size;
 *   no Reads.
 * - label (a badge): what it shows — its own text, or a reading — and its size.
 *   Choosing its own text clears the role (and a channel with it, which only a
 *   role may carry); choosing a reading clears the text, which would win.
 * - space: grow only
 * - row, column, grid: direction (side by side, stacked or a grid — the tile's
 *   own one too, so a design started as one line can be made to stack), then as
 *   below; a grid also its Columns (1–6)
 * - row, column, grid, each: gap, align, justify. A per-channel block (`each`)
 *   has no Direction: one line says how it lays out — each channel's parts
 *   stack (the card draws a column per channel), and those columns are items of
 *   the container holding the block. Its gap, align and justify are each
 *   column's.
 * - a part bound to a channel role: Channel — First (unset, which the card reads
 *   as 1) or 1…n, n the most channels a device of the kinds has; inside a
 *   per-channel block "Channel: every channel (from the Per channel block)",
 *   not editable (`channelSetting`). A Reads
 *   change to a role of the whole device drops the channel (`rolePatch`).
 * - a part placed on a canvas (it has `at`): **Column** and **Row**, number
 *   fields (`atNumberPatch`: rounded, kept inside the canvas with the part's
 *   size, empty leaves it), and **Width** and **Height** in cells
 *   (`atSizePatch`: the top left kept, rounded, at least 1, kept inside the
 *   canvas from where it starts), each one `hdd-dz-place` event — `detail:
 *   { path, at }`, cancelable — which the workbench turns into one `movePartTo`
 *   (a new size, `resizePart`); when it is refused the workbench cancels the
 *   event and the field shows the value the part still has. No Size and no Grow there: its box sizes it. The canvas
 *   itself (the tile's root) has one line saying how parts sit on it, no Grow.
 * - every part: grow, then **Remove part** (`removal`, the workbench's
 *   `removeButton`): one `hdd-dz-remove` event — `detail: { path }` — which the
 *   workbench turns into what Delete does
 * - the look (`colour.ts`): **Colour** on a text, value, icon, Label, bar, switch
 *   and slider, **Background** on a row, column, grid, Per channel block and
 *   Label (`colourTargets`) — not on the tile's own column, whose Background is
 *   the Tile settings', unless it already has one (from YAML), so it can be
 *   changed or cleared — a row of swatches: Theme default (clears the key),
 *   the six theme colours drawn in the theme's real colours (`theme`, which the
 *   workbench reads from its card), and Custom, which opens the browser's colour
 *   picker and a hex field (the field is what allows alpha). A typed colour goes
 *   through `parseColour`: a refused one writes nothing and shows the reason
 *   under the field. A design is opened as it is, so a colour in it may be any
 *   string: only a hex colour or a token is ever drawn (`swatchColour`); any
 *   other draws as no colour, and the hex field shows its text with the reason
 *   (`colourRefusal`) so it can be replaced. **Weight** (Normal / Medium / Bold) on a text, a value and
 *   a Label (`weightChoices`); **Show icon** on a value bound to a role
 *   (`iconPatch`).
 *
 * It edits nothing itself: each change is one `hdd-dz-patch` event, which the workbench
 * turns into one `updateNode` and so one undo step (a Direction change is a
 * `type` patch, which the workbench sends through `setDirection`, adding or
 * dropping a grid's `columns`). A text field reports on
 * `change` (Enter or leaving it), not on every key. The colour picker sends
 * each `input` as a patch marked `draft`: the workbench draws it on the tile and
 * keeps it out of the history; its `change` sends the one patch that is the
 * undo step. When the picker loses focus, `hdd-dz-draft-end` tells the workbench
 * to drop whatever draft is left (a picker closed without a `change`).
 *
 * On a panel (`panel`, the design's `screen` and `rows`, and `states`):
 * - button: **Reads** (what it presses: `sensors`, which the workbench fills
 *   from `panelReads`; a new entity drops what it no longer takes,
 *   `buttonReadsPatch`), **Name**, **Icon** (an icon name, `iconNamePatch`; a
 *   refused one writes nothing and says why), **Dim on hold** (a light only),
 *   **Look** (Normal / Heating) and, for a fan, **Cycle speeds**
 * - slider with `of`: **Reads** (lights and fans; `sliderReadsPatch`) and
 *   **Sets** (`sliderSets`: what the entity allows), **Name** (its caption
 *   and accessible name; empty clears the key)
 * - stepper: **Reads** (thermostats)
 * - value: Reads, **Decimals** (0–2, `digitsPatch`) and Unit
 * - nothing selected: the **Panel** settings — Background, Padding and
 *   **Screen** (`PANEL_SCREENS`, Custom with its two sides, `screenSide`). A
 *   new screen is one cancelable `hdd-dz-screen { screen }`, which the
 *   workbench turns into one `withScreen`; refused, it puts the reason in
 *   `detail.reason` and the settings show it.
 * - Column, Row, Width and Height are kept inside the screen's rows.
 *
 * Properties: `node` (the selected node), `path`, `roles` (what the devices of
 * the design's kinds have), `inEach` (the node is inside a per-channel block),
 * `theme` (each token's colour as the card draws it), `tile` (the design's tile
 * block) and `columns` (the chosen device's room's column count, `spanColumns`). Event (bubbling, composed): `hdd-dz-patch` —
 * `detail: { path, patch, draft? }`, a `Partial<DesignNode>`; a key set to undefined is
 * removed from the node; `draft` marks a colour picker's in-between value.
 *
 * May import pure modules only.
 */
import { LitElement, html, noChange, nothing } from 'lit';
import type { PropertyPart, PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { live } from 'lit/directives/live.js';
import { Directive, directive, PartType, type PartInfo } from 'lit/directive.js';
import { setCommittedValue } from 'lit/directive-helpers.js';
import { styleMap } from 'lit/directives/style-map.js';
import type { DesignAt, DesignColor, DesignNode, DesignRole, DesignStyle, DesignTile, DesignToken } from '../types';
import type { AvailableRoles, DeviceSensor } from './palette';
import { CANVAS_COLUMNS, CANVAS_MAX_ROWS, INFO_MAX_NAMES, MAX_LABEL_LENGTH } from '../designer/validate';
import {
  barBoundPatch, barRoles, channelPatch, channelSetting, directionOf, GRID_COLUMNS_DEFAULT, gridColumnsPatch, iconRoles,
  iconOffered, iconPatch, isContainer, nodeLabel, readsChoices, readsNote, rolePatch, type EntityNames, roleLabel, shapeChoices, shapePatch, sliderBoundDefault, sliderBoundPatch,
  sliderRoles, spanNote, stylePatch, textBindingNote, freeTextNote, textShowsChoices, thicknessChoices, tileNumberPatch, toggleRoles, valueRoles, weightChoices, type Direction,
} from './bench-model';
import { atNumberPatch, atSizePatch } from './canvas-model';
import { cycleOffered, effectChoices, scriptDataText } from './from-device';
import { isDimmable } from '../designer/press';
import {
  ICON_WHY, PANEL_HEADING, PANEL_SCREENS, SCREEN_MISSING, buttonReadsPatch, digitsPatch, iconNamePatch, lookOffered, screenChoiceOf, screenSide, screenText,
  dimPatch, effectPatch, setsPatch, sliderReadsPatch, sliderSets,
} from './panel-model';
import type { PanelScreen, TileDesign } from '../types';
import { ITEM_BLANK } from '../designer/validate';
import { KIND_WORDS, blankLabel, columnsPatch, fillsBox, goChoices, moreChoices, opensPatch, pageTitle, readsBlankChoices, readsKinds, readsPatch } from './panel-blanks';
import {
  INFO_AS_CHOICES, INFO_NAMES_DEFAULT, infoAlertPatch, infoAsPatch, infoHasNumber, infoNamesPatch, infoRoomChoices, infoRoomPatch,
  infoShowsChoices, infoShowsPatch, infoTakesArea, infoTakesList, infoTakesUnit, isInfo,
} from './house-info-parts';
import { COLOUR_TOKENS, TOKEN_PROPERTY, colourKind, colourRefusal, colourTargets, parseColour, pickerHex, swatchColour } from './colour';
import { controlStyles, settingsStyles } from './styles';

const SIZES: ReadonlyArray<NonNullable<DesignStyle['size']>> = ['xs', 's', 'm', 'l', 'xl'];
const SIZE_LABELS: Record<string, string> = { xs: 'Extra small', s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large' };
const ALIGNS: ReadonlyArray<NonNullable<DesignStyle['align']>> = ['start', 'center', 'end', 'stretch'];
const JUSTIFIES: ReadonlyArray<NonNullable<DesignStyle['justify']>> = ['start', 'center', 'end', 'between'];
const GROWS = [0, 1, 2, 3, 4];
const DIRECTIONS = [{ value: 'row', label: 'Side by side' }, { value: 'column', label: 'Stacked' }, { value: 'grid', label: 'Grid' }];
const ORIENTATIONS = [{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }];
const NO_ROLES: AvailableRoles = { device: [], channel: [], maxChannels: 0 };

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** An Align / Justify word as the settings print it (British spelling). */
const placeWord = (s: string): string => (s === 'center' ? 'Centre' : cap(s));
/** A part's Colour / Background, or the tile's own Background / Accent. */
type ColourKey = 'color' | 'background' | 'tile-background' | 'tile-accent';
/** Writes one colour: a part's style key, or a key of the tile block. */
type ColourSend = (value: DesignColor | undefined, draft?: boolean) => void;
type TileNumber = 'radius' | 'padding' | 'min_height' | 'span';
const TILE_FIELDS: ReadonlyArray<{ key: TileNumber; label: string; hint: string; placeholder: string; min: number; max: number }> = [
  { key: 'radius', label: 'Corner radius', hint: 'px, 0–32', placeholder: 'Default', min: 0, max: 32 },
  { key: 'padding', label: 'Padding', hint: 'px, 0–32', placeholder: 'Default', min: 0, max: 32 },
  { key: 'min_height', label: 'Minimum height', hint: 'px, 0–400', placeholder: 'Default', min: 0, max: 400 },
  { key: 'span', label: 'Width in columns', hint: '1–4', placeholder: '1', min: 1, max: 4 },
];
/**
 * A number field's `change`: the value its patch writes (rounded, clamped, or
 * cleared) is put back into the field, then the patch is returned to be sent.
 * When that value is the one already there the design does not change and
 * nothing re-renders, so without this the field would keep what was typed.
 */
function shownBack<P extends object>(e: Event, patch: P, key: keyof P): P {
  const v = patch[key];
  (e.target as HTMLInputElement).value = v === undefined ? '' : String(v);
  return patch;
}
/**
 * A text or number field's `.value`: `live`, except that a field with focus
 * is only written when the value bound changed since the last render — so a
 * render for anything else (a state push, a note shown) never takes back what
 * is being typed. A field without focus shows the design's value, as `live`
 * does; one that committed a refused value is set back by its own handler.
 */
class TypedDirective extends Directive {
  private _last: unknown;
  private _seen = false;
  constructor(info: PartInfo) {
    super(info);
    if (info.type !== PartType.PROPERTY) throw new Error('typed() is for a property binding');
  }
  render(value: string): string { return value; }
  update(part: PropertyPart, [value]: [string]): unknown {
    const el = part.element as HTMLInputElement;
    const changed = !this._seen || value !== this._last;
    this._seen = true;
    this._last = value;
    if ((el as unknown as Record<string, unknown>)[part.name] === value) return noChange;
    const root = el.getRootNode() as Document | ShadowRoot;
    if (!changed && root.activeElement === el) return noChange;
    setCommittedValue(part);
    return value;
  }
}
const typed = directive(TypedDirective);

/** Properties the workbench may hand over as a fresh object equal to the
 *  last: compared by what they hold (`sameValue`), not by identity. */
const EQUAL_WHEN_SAME: ReadonlySet<string> = new Set(['sensors', 'removal', 'screen', 'rooms', 'theme', 'names', 'own', 'roles', 'tile']);
/** `a` and `b` hold the same: a Map or Set by its entries, anything else by its JSON. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const flat = (v: unknown): unknown => (v instanceof Map || v instanceof Set ? [...v] : v);
  try { return JSON.stringify(flat(a)) === JSON.stringify(flat(b)); } catch { return false; }
}

/** The native picker's start when the part has no custom colour yet. */
const PICKER_START = '#38d9c0';

export class HddDzSettings extends LitElement {
  @property({ attribute: false }) node?: DesignNode;
  @property() path = '';
  @property({ attribute: false }) roles?: AvailableRoles;
  /** The node sits inside a per-channel block, which supplies its channel. */
  @property({ type: Boolean }) inEach = false;
  /** Each theme colour as the card draws it (`themeColours`), for the swatches. */
  @property({ attribute: false }) theme: Partial<Record<DesignToken, string>> = {};
  /** The design's `tile` block, shown as the Tile settings when no part is selected. */
  @property({ attribute: false }) tile?: DesignTile;
  /** The columns of the grid the chosen device's tile sits in (`spanColumns`). */
  @property({ type: Number }) columns = 3;
  /** The selected part's Remove (`removeButton`): its name, and why not when it cannot. */
  @property({ attribute: false }) removal?: { name: string; disabled: boolean; reason?: string };
  /** The workbench device's own sensors: what a fixed-entity value's or bar's Reads offers. */
  @property({ attribute: false }) sensors: DeviceSensor[] = [];
  /** What each entity the design reads is called, for the heading ("CPU load value"). */
  @property({ attribute: false }) names?: EntityNames;
  /** The workbench device's entity ids: a part's own entity there is named in Reads, not shown by id. */
  @property({ attribute: false }) own?: ReadonlySet<string>;
  /** For a design that reads fixed entities, the Tile settings' checkbox
   *  (`ownOnlyChoice`): its label, whether it is ticked and the line under it.
   *  A change is `hdd-dz-own { on }`. */
  @property({ attribute: false }) ownOnly?: { label: string; on: boolean; note: string };
  /** The design is a free tile: no part reads a device, so a text shows only
   *  its own text and a part's fixed entity is shown, not chosen. */
  @property({ type: Boolean }) free = false;
  /** The rooms the card's devices are in (`infoRoomNames`): an info part's Room. */
  @property({ attribute: false }) rooms: string[] = [];
  /** The design is a panel: its own parts' settings, and the Panel settings. */
  @property({ type: Boolean }) panel = false;
  /** A panel's screen, and its rows (0 on a tile: 48). */
  @property({ attribute: false }) screen?: PanelScreen;
  /** The panel was stored with no usable screen: `screen` is the default it is
   *  drawn on, and the settings say so (`SCREEN_MISSING`). */
  @property({ type: Boolean }) screenMissing = false;
  @property({ type: Number }) rows = 0;
  /** A panel's design (its blanks), and the list blank the part repeats inside. */
  @property({ attribute: false }) design?: TileDesign;
  @property({ attribute: false }) listOf?: string;
  /** A panel's page these settings are on (`''` the main one): what a button's
   *  Opens and More box offer, and the page settings with nothing selected. */
  @property({ attribute: false }) page = '';
  /** Home Assistant's states, on a panel: what a slider's Sets and a button's
   *  Dim on hold and Cycle speeds offer for its entity. */
  @property({ attribute: false }) states?: Record<string, { state: string; attributes: Record<string, unknown> } | undefined>;

  /** The Screen select is on Custom (also whenever the screen is no preset). */
  @state() private _customScreen = false;
  /** The line under Screen: a refusal, or what a typed side was set to. */
  @state() private _screenWhy = '';
  /** Why the Icon typed was refused. */
  @state() private _iconWhy = '';
  /** Why an Opens picked was refused. */
  @state() private _opensWhy = '';
  /** Why Remove page was refused. */
  @state() private _pageWhy = '';

  /** Custom is open for these keys (also shown whenever the colour is custom). */
  @state() private _custom: ReadonlySet<ColourKey> = new Set();
  /** Why the hex typed for a key was refused. */
  @state() private _colourError: Partial<Record<ColourKey, string>> = {};

  /** What the settings last drew from `states` (`_fromStates`). */
  private _statesDrawn?: string;

  /** What these settings read of `states` for the selected part: what a
   *  slider can set, a light's effects and whether it dims, whether a fan
   *  cycles. A push that changes none of it is no reason to draw again. */
  private _fromStates(): string {
    const n = this.node;
    const e = typeof n?.entity === 'string' ? n.entity : undefined;
    if (!n || !e || !this.states) return '';
    const st = this.states[e] as never;
    return JSON.stringify([sliderSets(e, this.states as never, typeof n.of === 'string' ? n.of : undefined),
      effectChoices(st, typeof n.effect === 'string' ? n.effect : undefined), cycleOffered(st, n.cycle === true), isDimmable(st)]);
  }

  /** A new `states` (every push), and a fresh object equal to the last for a
   *  list the workbench hands over, draw nothing: only a change to what the
   *  settings show does. A field being typed in keeps its text either way
   *  (`typed`). */
  protected shouldUpdate(changed: PropertyValues): boolean {
    for (const key of changed.keys()) {
      if (key === 'states') { if (this._fromStates() !== this._statesDrawn) return true; continue; }
      if (EQUAL_WHEN_SAME.has(key as string) && sameValue((this as unknown as Record<string, unknown>)[key as string], changed.get(key))) continue;
      return true;
    }
    return false;
  }

  protected willUpdate(changed: PropertyValues): void {
    this._statesDrawn = this._fromStates();
    if (changed.has('path')) { this._custom = new Set(); this._iconWhy = ''; this._screenWhy = ''; this._opensWhy = ''; }
    if (changed.has('page')) this._pageWhy = '';
    if (changed.has('path') || changed.has('node') || changed.has('tile')) this._colourError = {};
  }

  private _patch(patch: Partial<DesignNode>, draft = false): void {
    this._patchOr(patch, () => undefined, draft);
  }

  /** `_patch`, with `back` run when the workbench refused the change (its
   *  reason is said under the tile): a box or select that showed the change
   *  shows what the design still has. */
  private _patchOr(patch: Partial<DesignNode>, back: () => void, draft = false, say?: string): void {
    const detail: { path: string; patch: Partial<DesignNode>; draft?: boolean; refused?: string; say?: string } = draft ? { path: this.path, patch, draft } : { path: this.path, patch };
    // A line the workbench says once the edit is made (one choice took another off).
    if (say) detail.say = say;
    this.dispatchEvent(new CustomEvent('hdd-dz-patch', { detail, bubbles: true, composed: true }));
    if (detail.refused !== undefined) back();
  }

  /** A checkbox that patches `key` true (or removes it), set back when refused. */
  private _check(id: string, label: string, n: DesignNode, key: 'dim' | 'cycle'): TemplateResult {
    return html`
        <div class="field check">
          <label for=${id}>${label}</label>
          <input id=${id} type="checkbox" .checked=${live(n[key] === true)}
            @change=${(e: Event) => { const box = e.target as HTMLInputElement; this._patchOr({ [key]: box.checked || undefined }, () => { box.checked = n[key] === true; }); }}>
        </div>`;
  }

  private _tilePatch(patch: Partial<DesignTile>, draft = false): void {
    this.dispatchEvent(new CustomEvent('hdd-dz-tile', {
      detail: draft ? { patch, draft } : { patch }, bubbles: true, composed: true,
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
    options: ReadonlyArray<{ value: string; label: string; title?: string }>, onPick: (v: string | undefined) => void,
    withDefault = true): TemplateResult {
    return html`
      <div class="field">
        <label for=${id}>${label}</label>
        <select id=${id} data-value=${value ?? ''} @change=${(e: Event) => { const v = (e.target as HTMLSelectElement).value; onPick(v === '' ? undefined : v); }}>
          ${withDefault ? html`<option value="" ?selected=${value === undefined}>Default</option>` : nothing}
          ${options.map(o => html`<option value=${o.value} ?selected=${o.value === value} title=${o.title ?? nothing}>${o.label}</option>`)}
        </select>
      </div>`;
  }

  private _size(n: DesignNode): TemplateResult | typeof nothing {
    // On a canvas a part's box sizes it; Size is not used there.
    if (n.at) return nothing;
    return this._select('dz-set-size', 'Size', n.style?.size, SIZES.map(s => ({ value: s, label: SIZE_LABELS[s] })),
      v => this._style('size', v as DesignStyle['size']));
  }

  private _roleSelect(n: DesignNode, roles: DesignRole[], label = 'Reads'): TemplateResult {
    if (n.entity !== undefined && n.role === undefined) {
      // On a free tile `sensors` is the entity's own device's readings (or,
      // for a switch, its switches), as Add from a device lists them.
      if (this.free && n.type === 'toggle') return this._readsSelect(n);
      // A value or bar picks another of the device's sensors; a toggle or a
      // Label bound to an entity stays YAML's.
      if (n.type === 'value' || n.type === 'bar') return this._readsSelect(n);
      return html`<p class="note">Reads a fixed entity, <span class="id">${n.entity}</span>. Edit it in YAML.</p>`;
    }
    return this._select('dz-set-role', label, n.role, roles.map(r => ({ value: r, label: roleLabel(r) })),
      v => { if (v) this._patch(rolePatch(n, v as DesignRole)); }, false);
  }

  /** Reads for a value or bar bound to an entity: the workbench device's sensors
   *  (`readsChoices`: a bar's only those with a number; the part's own entity
   *  kept, by name when it is the device's own, else by id). A choice is one
   *  `{ entity }` patch, so one undo step. */
  private _readsSelect(n: DesignNode, patch: (entity: string) => Partial<DesignNode> = entity => ({ entity })): TemplateResult {
    // Under a panel's Reads (which says how) this one names the entity.
    const word = this.panel ? 'Entity' : 'Reads';
    const note = readsNote(n, this.inEach);
    return html`
      ${this._select('dz-set-entity', word, n.entity, readsChoices(this.sensors ?? [], n.entity ?? '', { numeric: n.type === 'bar', own: this.own, names: this.names })
        .map(o => ({ ...o, title: o.value })),
        v => { if (v && v !== n.entity) this._patchOr(patch(v), () => this._setBack('dz-set-entity', n.entity ?? '')); }, false)}
      ${note ? html`<p class="note reads-each">${note}</p>` : nothing}`;
  }

  /** A field or select of these settings shows `value` again (a refused change). */
  private _setBack(id: string, value: string): void {
    const el = this.renderRoot.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (el) el.value = value;
  }

  /** A Name field (a button's, a slider's): at most `MAX_LABEL_LENGTH`, empty
   *  clears the key; a refused name is set back to the one the part has. */
  private _nameField(id: string, n: DesignNode, placeholder: string): TemplateResult {
    return html`
        <div class="field">
          <label for=${id}>Name</label>
          <input id=${id} type="text" autocomplete="off" maxlength=${MAX_LABEL_LENGTH} placeholder=${placeholder} .value=${typed(n.name ?? '')}
            @change=${(e: Event) => {
              const input = e.target as HTMLInputElement;
              const v = input.value.trim();
              if ((v || undefined) !== n.name) this._patchOr({ name: v || undefined }, () => { input.value = n.name ?? ''; });
            }}>
        </div>`;
  }

  /** Which channel a part bound to a channel role reads (`channelSetting`):
   *  First or 1…n outside a per-channel block, "each" inside one. */
  private _channel(n: DesignNode, roles: AvailableRoles): TemplateResult | typeof nothing {
    const c = channelSetting(n, this.inEach, roles);
    if (!c) return nothing;
    if (c.kind === 'each') return html`<p class="note channel-each">Channel: every channel (from the Per channel block)</p>`;
    return this._select('dz-set-channel', 'Channel', c.value === undefined ? '' : String(c.value),
      [{ value: '', label: 'First' }, ...c.choices.map(ch => ({ value: String(ch), label: String(ch) }))],
      v => this._patch(channelPatch(v ?? '')), false);
  }

  /** A panel part's Reads: what it reads, as one select — This entity… (or
   *  Own text on a Text or Label), Each item of a list it repeats inside, a
   *  blank of a kind it reads, a value's Total of a list, New blank… — and,
   *  under it, `fixed` for an entity (or the Text field). Each pick is one
   *  patch; New blank… asks the workbench (`hdd-dz-new-blank`), which adds
   *  the blank and reads it in one edit. A pick refused is set back, and one
   *  taken shows (the select's value bound with `live`, as Opens is: a select
   *  once picked from no longer follows its options' `selected`). */
  private _panelReads(n: DesignNode, fixed: () => TemplateResult | typeof nothing): TemplateResult {
    const d = this.design;
    const texty = n.type === 'text' || n.type === 'badge';
    const choices = d ? readsBlankChoices(d, n, this.listOf) : [];
    const kinds = readsKinds(n);
    const cur = n.blank === ITEM_BLANK ? `item:${this.listOf ?? ''}` : n.blank !== undefined ? `blank:${n.blank}`
      : n.sum !== undefined ? `sum:${n.sum}` : texty ? 'own' : n.entity !== undefined ? 'entity' : '';
    const known = cur === 'own' || cur === 'entity' || choices.some(c => `${c.kind}:${c.name}` === cur);
    const label = (): string => (n.name ?? (texty ? n.text : undefined) ?? (n.entity ? this.names?.get(n.entity) : undefined) ?? KIND_WORDS[kinds[0]] ?? 'Blank').trim().slice(0, 60);
    const pick = (sel: HTMLSelectElement): void => {
      const v = sel.value;
      sel.value = cur;
      if (v === cur) return;
      if (v === 'new') {
        if (!kinds.length) return;
        this.dispatchEvent(new CustomEvent('hdd-dz-new-blank', { detail: { path: this.path, kind: kinds[0], label: label() }, bubbles: true, composed: true }));
        return;
      }
      if (v === 'own') { this._patch(readsPatch(n, { text: n.text ?? (n.type === 'badge' ? 'Label' : 'Text') })); return; }
      if (v === 'entity') {
        const first = this.sensors[0]?.entityId;
        if (first) this._patch(readsPatch(n, { entity: first }));
        return;
      }
      const [how, name] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
      if (how === 'item') this._patch(readsPatch(n, { blank: ITEM_BLANK }));
      else if (how === 'blank') this._patch(readsPatch(n, { blank: name }));
      else if (how === 'sum') this._patch(readsPatch(n, { sum: name }));
    };
    const blankNote = n.blank !== undefined && d && n.blank !== ITEM_BLANK && !(d.blanks && Object.prototype.hasOwnProperty.call(d.blanks, n.blank));
    return html`
      <div class="field">
        <label for="dz-set-reads-how">Reads</label>
        <select id="dz-set-reads-how" data-value=${cur} .value=${live(cur)} @change=${(e: Event) => pick(e.target as HTMLSelectElement)}>
          ${known ? nothing : html`<option value=${cur} selected>${n.blank ?? n.sum ?? 'Nothing'}</option>`}
          ${texty ? html`<option value="own" ?selected=${cur === 'own'}>Own text</option>`
            : html`<option value="entity" ?selected=${cur === 'entity'} ?disabled=${!this.sensors.length && cur !== 'entity'}>This entity…</option>`}
          ${choices.map(c => html`<option value=${`${c.kind}:${c.name}`} ?selected=${`${c.kind}:${c.name}` === cur}>${c.kind === 'blank' ? `A blank: ${c.label}` : c.label}</option>`)}
          ${kinds.length ? html`<option value="new">New blank…</option>` : nothing}
        </select>
      </div>
      ${blankNote ? html`<p class="note warn">The blank ${n.blank} is not declared.</p>` : nothing}
      ${cur === 'entity' || cur === 'own' ? fixed() : nothing}`;
  }

  /** The note under a part reading a blank: which one, and that a use fills it. */
  private _blankNote(n: DesignNode): TemplateResult | typeof nothing {
    if (n.blank === undefined && n.sum === undefined) return nothing;
    const d = this.design;
    const what = n.blank === ITEM_BLANK ? `each item of ${d && this.listOf ? blankLabel(d, this.listOf) : 'its list'}`
      : n.sum !== undefined ? `the total of ${d ? blankLabel(d, n.sum) : n.sum}` : d ? blankLabel(d, n.blank!) : n.blank!;
    return html`<p class="note blank-reads">Reads ${what}. A use fills it (Shown as, above the panel).</p>`;
  }

  private _textBody(n: DesignNode): TemplateResult {
    if (this.panel) {
      return html`${this._panelReads(n, () => html`
        <div class="field">
          <label for="dz-set-text">Text</label>
          <input id="dz-set-text" type="text" autocomplete="off" .value=${typed(n.text ?? '')}
            @change=${(e: Event) => this._patch({ text: (e.target as HTMLInputElement).value })}>
        </div>`)}${this._blankNote(n)}${this._size(n)}`;
    }
    // Bound to a role or an entity (YAML only): read-only, and Size patches only
    // `style`, so the binding is kept.
    const bound = textBindingNote(n);
    if (bound) return html`<p class="note text-binding">${bound}</p>${this._size(n)}`;
    const own = n.source === undefined;
    // A free design's Text showing the device's name (hand-written, invalid):
    // Shows says so, a line says why, and Own text fixes it.
    const why = freeTextNote(this.free, n.source);
    return html`
      ${this._select('dz-set-source', 'Shows', own ? 'own' : n.source,
        textShowsChoices(this.free, n.source),
        v => {
          if (v === 'own') { if (!own) this._patch({ source: undefined, text: n.text ?? 'Text' }); }
          else if (v) this._patch({ source: v as DesignNode['source'], text: undefined });
        }, false)}
      ${why ? html`<p class="note warn free-text-why">${why}</p>` : nothing}
      ${own ? html`
        <div class="field">
          <label for="dz-set-text">Text</label>
          <input id="dz-set-text" type="text" autocomplete="off" .value=${typed(n.text ?? '')}
            @change=${(e: Event) => this._patch({ text: (e.target as HTMLInputElement).value })}>
        </div>` : nothing}
      ${this._size(n)}`;
  }

  /** A part reading a house info item (`info`, a value or a Label): Shows (every
   *  item, grouped House / System), Room (device items: Whole house, each room,
   *  No room), As (items with names: Number / List), Names shown (a list's
   *  length, 1–10), a value's Unit (written after the number, on a count shown
   *  as the number — and on a part that has one where it takes none, so it can
   *  be cleared), Highlight when not zero (items with a number), then Size.
   *  Each change is one patch (`house-info-parts.ts`), so one undo step. */
  private _infoBody(n: DesignNode): TemplateResult {
    const key = isInfo(n.info) ? n.info : undefined;
    const room = infoTakesArea(key) ? infoRoomChoices(this.rooms ?? [], n.area) : undefined;
    const list = n.show === 'list';
    return html`
      <div class="field">
        <label for="dz-set-info">Shows</label>
        <select id="dz-set-info" data-value=${n.info ?? ''}
          @change=${(e: Event) => { const v = (e.target as HTMLSelectElement).value; if (isInfo(v) && v !== n.info) this._patch(infoShowsPatch(n, v)); }}>
          ${key ? nothing : html`<option value=${String(n.info ?? '')} selected>${String(n.info ?? '')}</option>`}
          ${infoShowsChoices().map(g => html`<optgroup label=${g.label}>${g.options.map(o => html`
            <option value=${o.value} ?selected=${o.value === n.info}>${o.label}</option>`)}</optgroup>`)}
        </select>
      </div>
      ${room ? this._select('dz-set-area', 'Room', room.value, room.options,
        v => { const p = infoRoomPatch(v ?? ''); if (p.area !== n.area) this._patch(p); }, false) : nothing}
      ${infoTakesList(key) ? this._select('dz-set-as', 'As', list ? 'list' : 'count', INFO_AS_CHOICES,
        v => { if ((v === 'list') !== list) this._patch(infoAsPatch(v ?? 'count', n)); }, false) : nothing}
      ${infoTakesList(key) && list ? html`
        <div class="field">
          <label for="dz-set-names">Names shown <span class="hint">1–${INFO_MAX_NAMES}</span></label>
          <input id="dz-set-names" type="number" min="1" max=${INFO_MAX_NAMES} step="1" placeholder=${String(INFO_NAMES_DEFAULT)}
            .value=${typed(n.max === undefined ? '' : String(n.max))}
            @change=${(e: Event) => this._patch(shownBack(e, infoNamesPatch((e.target as HTMLInputElement).value), 'max'))}>
        </div>` : nothing}
      ${n.type === 'value' && (infoTakesUnit(n) || n.unit !== undefined) ? html`
        <div class="field">
          <label for="dz-set-unit">Unit</label>
          <input id="dz-set-unit" type="text" autocomplete="off" placeholder="None" .value=${typed(n.unit ?? '')}
            @change=${(e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); this._patch({ unit: v || undefined }); }}>
        </div>` : nothing}
      ${infoHasNumber(key) ? html`
        <div class="field check">
          <label for="dz-set-alert">Highlight when not zero</label>
          <input id="dz-set-alert" type="checkbox" .checked=${live(n.alert === true)}
            @change=${(e: Event) => this._patch(infoAlertPatch((e.target as HTMLInputElement).checked))}>
        </div>` : nothing}
      ${this._size(n)}`;
  }

  private _valueBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    if (n.info !== undefined) return this._infoBody(n);
    return html`
      ${this.panel ? html`${this._panelReads(n, () => this._readsSelect(n, entity => readsPatch(n, { entity })))}${this._blankNote(n)}` : this._roleSelect(n, valueRoles(roles, n.role))}
      ${this.panel ? html`
        <div class="field">
          <label for="dz-set-digits">Decimals <span class="hint">0–2</span></label>
          <input id="dz-set-digits" type="number" min="0" max="2" step="1" placeholder="As read" .value=${typed(n.digits === undefined ? '' : String(n.digits))}
            @change=${(e: Event) => this._patch(shownBack(e, digitsPatch((e.target as HTMLInputElement).value), 'digits'))}>
        </div>` : nothing}
      <div class="field">
        <label for="dz-set-unit">Unit</label>
        <input id="dz-set-unit" type="text" autocomplete="off" placeholder="The device's own" .value=${typed(n.unit ?? '')}
          @change=${(e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); this._patch({ unit: v || undefined }); }}>
      </div>
      ${iconOffered(n) ? html`
        <div class="field check">
          <label for="dz-set-icon">Show icon</label>
          <input id="dz-set-icon" type="checkbox" .checked=${live(n.icon === true)}
            @change=${(e: Event) => this._patch(iconPatch(n, (e.target as HTMLInputElement).checked))}>
        </div>` : nothing}
      ${this._size(n)}`;
  }

  private _sliderBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    // A free tile's or a panel's slider: an entity and what it sets (`of`).
    if (this.panel && n.entity === undefined && n.role === undefined) {
      return html`${this._panelReads(n, () => nothing)}${this._blankNote(n)}
        ${this._nameField('dz-set-slider-name', n, 'No caption')}`;
    }
    if (n.entity !== undefined && n.role === undefined && (this.panel || n.of !== undefined)) {
      const sets = sliderSets(n.entity, this.states as never, typeof n.of === 'string' ? n.of : undefined);
      const reads = (): TemplateResult => this._readsSelect(n, entity => sliderReadsPatch(entity, this.states as never, typeof n.of === 'string' ? n.of : undefined, n));
      return html`
        ${this.panel ? this._panelReads(n, reads) : reads()}
        ${this._pagePick('dz-set-of', 'Sets', typeof n.of === 'string' ? n.of : '', sets,
          v => { if (v && v !== n.of) this._patch(setsPatch(n, v)); })}
        ${!this.panel && n.of === 'brightness' ? html`
          ${this._bound(n, 'min', 'Min', '0', sliderBoundPatch)}
          ${this._bound(n, 'max', 'Max', '100', sliderBoundPatch)}` : nothing}
        ${this._nameField('dz-set-slider-name', n, 'No caption')}`;
    }
    return html`
      ${this._roleSelect(n, sliderRoles(roles, n.role), 'Drives')}
      ${this._bound(n, 'min', 'Min', sliderBoundDefault(n.role, 'min'), sliderBoundPatch)}
      ${this._bound(n, 'max', 'Max', sliderBoundDefault(n.role, 'max'), sliderBoundPatch)}
      ${this._select('dz-set-thickness', 'Thickness', n.thickness, thicknessChoices,
        v => this._patch({ thickness: v as DesignNode['thickness'] }))}`;
  }

  /** A toggle: what it drives, and its Shape — Switch (no `shape`), Round
   *  button or Pill (`shapePatch`). */
  private _toggleBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    return html`
      ${this._roleSelect(n, toggleRoles(roles, n.role))}
      ${this._select('dz-set-shape', 'Shape', n.shape ?? 'switch', shapeChoices(n),
        v => { const p = shapePatch(v ?? ''); if (p.shape !== n.shape) this._patch(p); }, false)}`;
  }

  /** A panel's Button: Reads, Name, Icon, Dim on hold (a light), Look, on a
   *  fan Cycle speeds, Opens (`opensPatch`) and, where the button fills its
   *  box (`fillsBox`), More box. A button that opens a page (`go`) has Name,
   *  Icon and Opens alone. Each change is one patch. */
  private _buttonBody(n: DesignNode): TemplateResult {
    const d = typeof n.entity === 'string' ? n.entity.split('.')[0] : this._blankKind(n) === 'light' ? 'light' : '';
    if (!this.panel) return this._freeButtonBody(n, d);
    // A button that turns the page has Name, Icon and Opens alone.
    if (n.go !== undefined) return html`${this._buttonNameIcon(n)}${this._opens(n)}`;
    return html`
      ${this._panelReads(n, () => this._readsSelect(n, entity => buttonReadsPatch(n, entity)))}${this._blankNote(n)}
      ${this._buttonNameIcon(n)}
      ${d === 'light' ? html`
        <div class="field check">
          <label for="dz-set-dim">Dim on hold</label>
          <input id="dz-set-dim" type="checkbox" .checked=${live(n.dim === true)}
            @change=${(e: Event) => this._patch({ dim: (e.target as HTMLInputElement).checked || undefined })}>
        </div>` : nothing}
      ${lookOffered(n) ? this._select('dz-set-look', 'Look', n.look ?? 'normal', [{ value: 'normal', label: 'Normal' }, { value: 'heat', label: 'Heating' }],
        v => { const look = v === 'heat' ? 'heat' : undefined; if (look !== n.look) this._patch({ look }); }, false) : nothing}
      ${d === 'fan' ? html`
        <div class="field check">
          <label for="dz-set-cycle">Cycle speeds</label>
          <input id="dz-set-cycle" type="checkbox" .checked=${live(n.cycle === true)}
            @change=${(e: Event) => this._patch({ cycle: (e.target as HTMLInputElement).checked || undefined })}>
        </div>` : nothing}
      ${this._opens(n)}
      ${this.design && fillsBox(this.design, this.path) ? this._pagePick('dz-set-more', 'More box', n.more ?? '', moreChoices(this.design, this.page),
        v => { if ((v || undefined) !== n.more) this._patch({ more: v || undefined }); }) : nothing}`;
  }

  /** A free tile's Button: Reads (its device's buttons), Name, Icon, Dim on
   *  hold (a light), Look, Effect (a light with effects), Cycle speeds (a fan
   *  with speeds) and, on a script, its data shown and left to YAML. No
   *  Opens, More box or blanks: those are a panel's. Each change is one patch;
   *  a refused one is set back. */
  private _freeButtonBody(n: DesignNode, d: string): TemplateResult {
    const st = typeof n.entity === 'string' ? this.states?.[n.entity] : undefined;
    const effects = d === 'light' ? effectChoices(st as never, typeof n.effect === 'string' ? n.effect : undefined) : [];
    const data = d === 'script' ? scriptDataText(n.data) : undefined;
    // Dim on hold on a light that dims (or a button that already has it, so it
    // can be taken off); an Effect and Dim on hold each take the other off.
    const dims = d === 'light' && (isDimmable(st as never) || n.dim === true);
    return html`
      ${this._readsSelect(n, entity => buttonReadsPatch(n, entity, this.states as never))}
      ${this._buttonNameIcon(n)}
      ${dims ? html`
        <div class="field check">
          <label for="dz-set-dim">Dim on hold</label>
          <input id="dz-set-dim" type="checkbox" .checked=${live(n.dim === true)}
            @change=${(e: Event) => {
              const box = e.target as HTMLInputElement;
              const r = dimPatch(n, box.checked);
              this._patchOr(r.patch, () => { box.checked = n.dim === true; }, false, r.say);
            }}>
        </div>` : nothing}
      ${lookOffered(n) ? this._pagePick('dz-set-look', 'Look', n.look ?? 'normal', [{ value: 'normal', label: 'Normal' }, { value: 'heat', label: 'Heating' }],
        v => { const look = v === 'heat' ? 'heat' as const : undefined; if (look !== n.look) this._patch({ look }); }) : nothing}
      ${effects.length ? this._pagePick('dz-set-effect', 'Effect', typeof n.effect === 'string' ? n.effect : '', effects,
        v => { if ((v || undefined) !== n.effect) { const r = effectPatch(n, v); this._patchOr(r.patch, () => undefined, false, r.say); } }) : nothing}
      ${d === 'fan' && cycleOffered(st as never, n.cycle === true) ? this._check('dz-set-cycle', 'Cycle speeds', n, 'cycle') : nothing}
      ${data ? html`<p class="note script-data">Sends ${data}. Edit it in YAML.</p>` : nothing}`;
  }

  /** A select over a panel's pages that a refused pick sets back (`live`), and
   *  that shows a value it does not offer (from YAML) as it is. */
  private _pagePick(id: string, label: string, value: string, options: ReadonlyArray<{ value: string; label: string }>,
    onPick: (v: string) => void, describedBy?: string): TemplateResult {
    const known = options.some(o => o.value === value);
    return html`
      <div class="field">
        <label for=${id}>${label}</label>
        <select id=${id} data-value=${value} .value=${live(value)} aria-describedby=${describedBy ?? nothing}
          @change=${(e: Event) => { const sel = e.target as HTMLSelectElement; const v = sel.value; sel.value = value; onPick(v); }}>
          ${known ? nothing : html`<option value=${value}>${value === 'back' ? 'Back' : value}</option>`}
          ${options.map(o => html`<option value=${o.value} ?selected=${o.value === value}>${o.label}</option>`)}
        </select>
      </div>`;
  }

  /** A panel button's Opens: Nothing, another page or Back (`opensPatch`); a
   *  refusal (Nothing with nothing to press) is said under it. */
  private _opens(n: DesignNode): TemplateResult {
    const choices = this.design ? goChoices(this.design, this.page) : [{ value: '', label: 'Nothing' }];
    return html`
      ${this._pagePick('dz-set-opens', 'Opens', n.go ?? '', choices, v => {
        const r = opensPatch(n, v, this.sensors[0]?.entityId);
        this._opensWhy = '';
        if (!r.ok) { void this.updateComplete.then(() => { this._opensWhy = r.reason; }); return; }
        if (Object.keys(r.patch).length) this._patch(r.patch);
      }, 'dz-set-opens-why')}
      <p class="note warn opens-why" id="dz-set-opens-why" role="status">${this._opensWhy}</p>`;
  }

  /** A panel button's Name and Icon. */
  private _buttonNameIcon(n: DesignNode): TemplateResult {
    return html`
      ${this._nameField('dz-set-name', n, "The entity's own")}
      <div class="field">
        <label for="dz-set-btn-icon">Icon</label>
        <input id="dz-set-btn-icon" type="text" autocomplete="off" spellcheck="false" placeholder="The entity's own, or mdi:lamp"
          aria-invalid=${this._iconWhy ? 'true' : 'false'} aria-describedby=${this._iconWhy ? 'dz-set-icon-why' : nothing}
          .value=${typed(typeof n.icon === 'string' ? n.icon : '')}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            const r = iconNamePatch(input.value);
            if (!r.ok) { this._iconWhy = ''; void this.updateComplete.then(() => { this._iconWhy = r.reason; }); return; }
            this._iconWhy = '';
            if (r.patch.icon !== n.icon) this._patch(r.patch);
          }}>
      </div>
      <p class="note warn icon-why" id="dz-set-icon-why" role="status" ?hidden=${!this._iconWhy}>${this._iconWhy || ICON_WHY}</p>`;
  }

  /** A panel's Stepper: Reads, over the thermostats. */
  private _stepperBody(n: DesignNode): TemplateResult {
    // A free tile's: Reads over its device's thermostats.
    if (!this.panel) return this._readsSelect(n);
    return html`${this._panelReads(n, () => this._readsSelect(n))}${this._blankNote(n)}`;
  }

  /** The kind of the blank a part reads (an item: its list's). */
  private _blankKind(n: DesignNode): string | undefined {
    const b = this.design?.blanks;
    const name = n.blank === ITEM_BLANK ? this.listOf : n.blank;
    return b && name && Object.prototype.hasOwnProperty.call(b, name) ? b[name].kind : undefined;
  }

  /** A new screen from the Panel settings: sent, and when refused the reason
   *  shown under Screen (said again if it is the same). */
  private _sendScreen(screen: PanelScreen, note = ''): boolean {
    const detail: { screen: PanelScreen; reason?: string } = { screen };
    const ev = new CustomEvent('hdd-dz-screen', { detail, bubbles: true, composed: true, cancelable: true });
    this.dispatchEvent(ev);
    this._screenWhy = '';
    const why = ev.defaultPrevented ? detail.reason ?? '' : note;
    if (why) void this.updateComplete.then(() => { this._screenWhy = why; });
    return !ev.defaultPrevented;
  }

  /** A page's own settings, above the Panel's: Title (`hdd-dz-page-title
   *  { title }`) and Remove page (`hdd-dz-page-remove`, cancelable: refused
   *  while a button opens the page, the reason said under it). */
  private _pageSettings(): TemplateResult {
    const d = this.design;
    const title = d ? pageTitle(d, this.page) : this.page;
    const raw = d?.pages?.[this.page]?.title;
    return html`
      <form class="settings page-settings" aria-label="Settings for the page" @submit=${(e: Event) => e.preventDefault()}>
        <h4>Page · ${title}</h4>
        <div class="field">
          <label for="dz-set-page-title">Title</label>
          <input id="dz-set-page-title" type="text" autocomplete="off" maxlength="60" placeholder=${this.page} .value=${typed(typeof raw === 'string' ? raw : '')}
            @change=${(e: Event) => this.dispatchEvent(new CustomEvent('hdd-dz-page-title', { detail: { title: (e.target as HTMLInputElement).value }, bubbles: true, composed: true }))}>
        </div>
        <button type="button" class="remove-page" aria-describedby="dz-set-page-why" @click=${() => {
          const detail: { reason?: string } = {};
          const ev = new CustomEvent('hdd-dz-page-remove', { detail, bubbles: true, composed: true, cancelable: true });
          this.dispatchEvent(ev);
          this._pageWhy = '';
          if (ev.defaultPrevented && detail.reason) { const why = detail.reason; void this.updateComplete.then(() => { this._pageWhy = why; }); }
        }}>Remove page</button>
        <p class="note warn page-why" id="dz-set-page-why" role="status">${this._pageWhy}</p>
      </form>`;
  }

  /** The Panel settings: Background, Padding and Screen. */
  private _panelSettings(): TemplateResult {
    const t = this.tile ?? {};
    const screen = this.screen ?? { width: 464, height: 404 };
    const missing = this.screenMissing && !this._customScreen;
    const choice = this._customScreen ? 'custom' : missing ? '' : screenChoiceOf(screen);
    const side = (key: 'width' | 'height', label: string): TemplateResult => html`
      <div class="field">
        <label for="dz-set-screen-${key}">${label} <span class="hint">px</span></label>
        <input id="dz-set-screen-${key}" type="number" min="200" max="4000" step="1" .value=${typed(String(screen[key]))}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            const r = screenSide(input.value);
            if (!r.ok) { this._screenWhy = ''; void this.updateComplete.then(() => { this._screenWhy = r.reason; }); input.value = String(screen[key]); return; }
            if (r.value === screen[key] && !this.screenMissing) { input.value = String(r.value); this._screenWhy = r.note ?? ''; return; }
            const ok = this._sendScreen({ ...screen, [key]: r.value }, r.note);
            input.value = String(ok ? r.value : screen[key]);
          }}>
      </div>`;
    const f = TILE_FIELDS.find(x => x.key === 'padding')!;
    return html`
      ${this.page ? this._pageSettings() : nothing}
      <form class="settings tile-settings panel-settings" aria-label="Settings for the panel" @submit=${(e: Event) => e.preventDefault()}>
        <h4>${PANEL_HEADING}</h4>
        <div class="field">
          <label for="dz-set-screen">Screen</label>
          <select id="dz-set-screen" data-value=${choice} aria-describedby="${missing ? 'dz-set-screen-missing ' : ''}dz-set-screen-now dz-set-screen-why"
            @change=${(e: Event) => {
              const v = (e.target as HTMLSelectElement).value;
              if (v === 'custom') { this._customScreen = true; return; }
              const pre = PANEL_SCREENS.find(x => x.id === v)?.screen;
              if (!pre) return;
              if (this._sendScreen(pre)) this._customScreen = false;
              else (e.target as HTMLSelectElement).value = choice;
            }}>
            ${missing ? html`<option value="" selected disabled>Pick a screen</option>` : nothing}
            ${PANEL_SCREENS.map(x => html`<option value=${x.id} ?selected=${x.id === choice}>${x.label}</option>`)}
          </select>
        </div>
        ${missing ? html`<p class="note warn screen-missing" id="dz-set-screen-missing">${SCREEN_MISSING}</p>` : nothing}
        ${choice === 'custom' ? html`${side('width', 'Width')}${side('height', 'Height')}` : nothing}
        <p class="note screen-now" id="dz-set-screen-now">${screenText(screen)}</p>
        <p class="note warn screen-why" id="dz-set-screen-why" role="status">${this._screenWhy}</p>
        ${this._colour('tile-background', 'Background', t.background, (value, draft) => this._tilePatch({ background: value }, draft))}
        <div class="field">
          <label for="dz-set-tile-padding">${f.label} <span class="hint">${f.hint}</span></label>
          <input id="dz-set-tile-padding" type="number" min=${f.min} max=${f.max} step="1" placeholder=${f.placeholder}
            .value=${typed(t.padding === undefined ? '' : String(t.padding))}
            @change=${(e: Event) => this._tilePatch(shownBack(e, tileNumberPatch('padding', (e.target as HTMLInputElement).value), 'padding'))}>
        </div>
      </form>`;
  }

  /** The Tile settings, shown when no part is selected: for a design that
   *  reads fixed entities whether it draws on their device only (`ownOnly`),
   *  then the tile's own look and width (the design's `tile` block,
   *  `hdd-dz-tile`). Not the grid's tile size, columns or gap, which are the
   *  editor's. */
  private _tileSettings(): TemplateResult {
    const t = this.tile ?? {};
    const note = spanNote(t.span, this.columns);
    return html`
      <form class="settings tile-settings" aria-label="Settings for the tile" @submit=${(e: Event) => e.preventDefault()}>
        <h4>Tile</h4>
        ${this.ownOnly ? html`
          <label class="own-only"><input id="dz-set-own-only" type="checkbox" .checked=${live(this.ownOnly.on)}
            aria-describedby="dz-set-own-note"
            @change=${(e: Event) => this.dispatchEvent(new CustomEvent('hdd-dz-own', {
              detail: { on: (e.target as HTMLInputElement).checked }, bubbles: true, composed: true }))}><span>${this.ownOnly.label}</span></label>
          <p class="note own-note" id="dz-set-own-note">${this.ownOnly.note}</p>` : nothing}
        ${this._colour('tile-background', 'Background', t.background, (value, draft) => this._tilePatch({ background: value }, draft))}
        ${this._colour('tile-accent', 'Accent', t.accent, (value, draft) => this._tilePatch({ accent: value }, draft))}
        ${TILE_FIELDS.map(f => html`
          <div class="field">
            <label for="dz-set-tile-${f.key}">${f.label} <span class="hint">${f.hint}</span></label>
            <input id="dz-set-tile-${f.key}" type="number" min=${f.min} max=${f.max} step="1" placeholder=${f.placeholder}
              aria-describedby=${f.key === 'span' && note ? 'dz-set-span-note' : nothing}
              .value=${typed(t[f.key] === undefined ? '' : String(t[f.key]))}
              @change=${(e: Event) => this._tilePatch(shownBack(e, tileNumberPatch(f.key, (e.target as HTMLInputElement).value), f.key))}>
          </div>`)}
        ${note ? html`<p class="note span-note" id="dz-set-span-note">${note}</p>` : nothing}
        <p class="note tile-editor-note">Tile size, columns and gap are set in the editor's Design tab.</p>
      </form>`;
  }

  /** A number field for one of the node's numbers (a slider's or a bar's Min or
   *  Max, a grid's Columns); `patch` turns its text into the node's patch. */
  private _bound<K extends 'min' | 'max' | 'columns'>(n: DesignNode, key: K, label: string, placeholder: string,
    patch: (key: K, raw: string) => Partial<DesignNode>, range?: { min: number; max: number }): TemplateResult {
    return html`
      <div class="field">
        <label for="dz-set-${key}">${label}${range ? html` <span class="hint">${range.min}–${range.max}</span>` : nothing}</label>
        <input id="dz-set-${key}" type="number" step=${range ? '1' : 'any'} min=${range?.min ?? nothing} max=${range?.max ?? nothing}
          placeholder=${placeholder}
          .value=${typed(n[key] === undefined ? '' : String(n[key]))}
          @change=${(e: Event) => this._patchOr(shownBack(e, patch(key, (e.target as HTMLInputElement).value), key),
            () => { (e.target as HTMLInputElement).value = n[key] === undefined ? '' : String(n[key]); })}>
      </div>`;
  }

  /** Column, Row, Width and Height of a part placed on a canvas: each change
   *  is one `hdd-dz-place`. The field shows the value written, or — when the
   *  workbench refused it and cancelled the event — the one the part still has. */
  private _place(n: DesignNode): TemplateResult | typeof nothing {
    const at = n.at;
    if (!at) return nothing;
    // A panel's rows end at its screen's last.
    const rows = this.rows > 0 ? this.rows : CANVAS_MAX_ROWS;
    const fields = [
      { key: 'x' as const, label: 'Column', hi: CANVAS_COLUMNS - at.w + 1 }, { key: 'y' as const, label: 'Row', hi: rows - at.h + 1 },
      { key: 'w' as const, label: 'Width', hi: CANVAS_COLUMNS - at.x + 1 }, { key: 'h' as const, label: 'Height', hi: rows - at.y + 1 },
    ];
    return html`${fields.map(f => html`
      <div class="field">
        <label for="dz-set-at-${f.key}">${f.label} <span class="hint">${f.key === 'w' || f.key === 'h' ? 'cells, ' : ''}1–${Math.max(1, f.hi)}</span></label>
        <input id="dz-set-at-${f.key}" type="number" min="1" max=${Math.max(1, f.hi)} step="1" .value=${typed(String(at[f.key]))}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            const next: DesignAt = f.key === 'w' || f.key === 'h' ? atSizePatch(at, f.key, input.value, rows) : atNumberPatch(at, f.key, input.value, rows);
            const ev = new CustomEvent('hdd-dz-place', { detail: { path: this.path, at: next }, bubbles: true, composed: true, cancelable: true });
            this.dispatchEvent(ev);
            input.value = String(ev.defaultPrevented ? at[f.key] : next[f.key]);
          }}>
      </div>`)}`;
  }

  private _barBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    // The card fills a bar over 0–100 unless it says otherwise (`barFraction`).
    return html`
      ${this._roleSelect(n, barRoles(roles, n.role))}
      ${this._bound(n, 'min', 'Min', '0', barBoundPatch)}
      ${this._bound(n, 'max', 'Max', '100', barBoundPatch)}
      ${this._select('dz-set-orient', 'Direction', n.orientation ?? 'horizontal', ORIENTATIONS,
        v => { const o = v === 'vertical' ? 'vertical' : undefined; if (o !== n.orientation) this._patch({ orientation: o }); }, false)}
      ${this._size(n)}`;
  }

  private _iconBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    return html`${this._roleSelect(n, iconRoles(roles, n.role))}${this._size(n)}`;
  }

  private _badgeBody(n: DesignNode, roles: AvailableRoles): TemplateResult {
    // A house info item (from YAML): the same settings as a value reading one.
    if (n.info !== undefined && n.entity === undefined) return this._infoBody(n);
    if (this.panel) {
      return html`${this._panelReads(n, () => n.entity !== undefined
        ? html`<p class="note">Reads a fixed entity, <span class="id">${n.entity}</span>. Edit it in YAML.</p>`
        : html`
        <div class="field">
          <label for="dz-set-text">Text</label>
          <input id="dz-set-text" type="text" autocomplete="off" .value=${typed(n.text ?? '')}
            @change=${(e: Event) => this._patch({ text: (e.target as HTMLInputElement).value })}>
        </div>`)}${this._blankNote(n)}${this._size(n)}`;
    }
    // A fixed entity is YAML's: the note, and Size, which patches only `style`.
    if (n.entity !== undefined) {
      return html`<p class="note">Reads a fixed entity, <span class="id">${n.entity}</span>. Edit it in YAML.</p>${this._size(n)}`;
    }
    // Its own text wins over a role in the card, so a badge with text shows text.
    const own = n.text !== undefined || n.role === undefined;
    const choices = valueRoles(roles, n.role);
    return html`
      ${this._select('dz-set-shows', 'Shows', own ? 'own' : 'reading',
        [{ value: 'own', label: 'Own text' }, ...(choices.length ? [{ value: 'reading', label: 'A reading' }] : [])],
        v => {
          if (v === 'own') { if (!own) this._patch({ role: undefined, channel: undefined, text: 'Label' }); }
          else if (v === 'reading' && own) this._patch({ text: undefined, role: n.role ?? choices[0] });
        }, false)}
      ${own ? html`
        <div class="field">
          <label for="dz-set-text">Text</label>
          <input id="dz-set-text" type="text" autocomplete="off" .value=${typed(n.text ?? '')}
            @change=${(e: Event) => this._patch({ text: (e.target as HTMLInputElement).value })}>
        </div>` : this._roleSelect(n, choices)}
      ${this._size(n)}`;
  }

  private _setCustom(key: ColourKey, open: boolean): void {
    const next = new Set(this._custom);
    if (open) next.add(key); else next.delete(key);
    this._custom = next;
  }

  /** A swatch pick: Theme default or a theme colour. Closes Custom. Always
   *  sent, also when it is the colour already there: the workbench drops a
   *  picker draft on any patch and writes nothing for an unchanged design. */
  private _pickColour(key: ColourKey, value: DesignColor | undefined, send: ColourSend): void {
    this._setCustom(key, false);
    this._colourError = { ...this._colourError, [key]: undefined };
    send(value);
  }

  /** The hex field: a refused value writes nothing and says why. */
  private _typedColour(key: ColourKey, raw: string, send: ColourSend): void {
    const r = parseColour(raw);
    if (!r.ok) { this._colourError = { ...this._colourError, [key]: r.reason }; return; }
    this._colourError = { ...this._colourError, [key]: undefined };
    send(r.value);
  }

  /** The picker lost focus: whatever it drew without a `change` (a cancel, or a
   *  drag back to where it started, which fires none) is dropped from the tile. */
  private _endDraft(): void {
    this.dispatchEvent(new CustomEvent('hdd-dz-draft-end', { detail: { path: this.path }, bubbles: true, composed: true }));
  }

  /** The native picker: every `input` a draft, the `change` the one edit. Its
   *  value is bound without `live`, so a render while it is dragged never sets
   *  it back to the colour last committed. */
  private _pickedColour(key: ColourKey, e: Event, draft: boolean, send: ColourSend): void {
    const r = parseColour((e.target as HTMLInputElement).value);
    if (!r.ok || r.value === undefined) return;
    // Only when there is a reason to clear: a render mid-drag must not happen.
    if (this._colourError[key]) this._colourError = { ...this._colourError, [key]: undefined };
    send(r.value, draft);
  }

  /** A part's Colour or Background: one of its style keys. */
  private _partColour(n: DesignNode, key: 'color' | 'background', label: string): TemplateResult {
    return this._colour(key, label, n.style?.[key], (value, draft) => this._patch(stylePatch(n, key, value), draft));
  }

  /** Colour, Background or Accent: Theme default, the six theme colours, Custom.
   *  `v` is the colour now; `send` writes one (a part's style key, or the tile's). */
  private _colour(key: ColourKey, label: string, v: DesignColor | undefined, send: ColourSend): TemplateResult {
    const kind = colourKind(v);
    const open = kind === 'custom' || this._custom.has(key);
    // A design is opened as it is, so `v` may be any string. Only a hex colour
    // or a token is ever drawn (`swatchColour`); anything else draws as no
    // colour, and the hex field shows the text with the reason, to be replaced.
    const drawable = swatchColour(v);
    const err = this._colourError[key] ?? colourRefusal(v);
    const token = COLOUR_TOKENS.find(t => t.value === v);
    const current = kind === 'default' ? 'Theme default' : token ? token.label : String(v);
    const start = pickerHex(v) ?? (() => { const t = token ? this.theme[token.value] : undefined; const r = t ? parseColour(t) : undefined;
      return (r?.ok ? pickerHex(r.value) : undefined) ?? PICKER_START; })();
    const sw = (value: string, extra = ''): TemplateResult => html`<span class="sw ${extra}" style=${styleMap({ '--sw': value })}></span>`;
    return html`
      <div class="colour" role="group" aria-labelledby="dz-set-${key}-l" data-key=${key}>
        <div class="colour-head"><span class="label" id="dz-set-${key}-l">${label}</span><span class="current">${current}</span></div>
        <div class="swatches">
          <button type="button" class="swatch" data-colour="" aria-pressed=${!open && kind === 'default' ? 'true' : 'false'}
            aria-label="Theme default" title="Theme default" @click=${() => this._pickColour(key, undefined, send)}>${sw('transparent', 'none')}</button>
          ${COLOUR_TOKENS.map(t => html`<button type="button" class="swatch" data-colour=${t.value}
            aria-pressed=${!open && v === t.value ? 'true' : 'false'} aria-label=${t.label} title=${t.label}
            @click=${() => this._pickColour(key, t.value, send)}>${sw(this.theme[t.value] ?? `var(${TOKEN_PROPERTY[t.value]})`)}</button>`)}
          <button type="button" class="swatch" data-colour="custom" aria-pressed=${open ? 'true' : 'false'} aria-expanded=${open ? 'true' : 'false'}
            aria-label="Custom" title="Custom" @click=${() => this._setCustom(key, true)}>${kind !== 'custom' ? sw('', 'any') : sw(drawable ?? 'transparent')}</button>
        </div>
        ${open ? keyed(`${this.path} ${key}`, html`
          <div class="custom">
            <input type="color" id="dz-set-${key}-pick" aria-label="${label}: pick a colour" .value=${start}
              @input=${(e: Event) => this._pickedColour(key, e, true, send)} @change=${(e: Event) => this._pickedColour(key, e, false, send)}
              @blur=${() => this._endDraft()}>
            <input type="text" id="dz-set-${key}-hex" autocomplete="off" spellcheck="false" placeholder="#38d9c0"
              aria-label="${label}: hex colour" aria-invalid=${err ? 'true' : 'false'} aria-describedby=${err ? `dz-set-${key}-err` : nothing}
              .value=${kind === 'custom' ? String(v) : ''} @change=${(e: Event) => this._typedColour(key, (e.target as HTMLInputElement).value, send)}>
          </div>`) : nothing}
        <p class="note warn colour-error" id="dz-set-${key}-err" role="status" ?hidden=${!err}>${err ?? ''}</p>
      </div>`;
  }

  /** Colour, Background and Weight, where the part has them. */
  private _look(n: DesignNode): TemplateResult {
    const t = colourTargets(n, this.path);
    const weights = weightChoices(n);
    return html`
      ${t.color ? this._partColour(n, 'color', 'Colour') : nothing}
      ${t.background ? this._partColour(n, 'background', 'Background') : nothing}
      ${weights.length ? this._select('dz-set-weight', 'Weight', n.style?.weight, weights,
        v => this._style('weight', v as DesignStyle['weight'])) : nothing}`;
  }

  private _containerBody(n: DesignNode): TemplateResult {
    if (n.type === 'each' && this.panel && n.of !== 'channels') return this._repeatBody(n);
    const gap = n.style?.gap;
    const dir = directionOf(n);
    return html`
      ${dir ? this._select('dz-set-dir', 'Direction', dir, DIRECTIONS,
        v => { if (v && v !== dir) this._patch({ type: v as Direction }); }, false) : nothing}
      ${n.type === 'each' ? html`<p class="note each-layout">Each channel's parts stack; the channels follow what holds this block: side by side in a row, a cell each in a grid, stacked in a column.</p>` : nothing}
      ${n.type === 'grid' ? this._bound(n, 'columns', 'Columns', String(GRID_COLUMNS_DEFAULT), (_k, raw) => gridColumnsPatch(raw),
        { min: 1, max: 6 }) : nothing}
      <div class="field">
        <label for="dz-set-gap">Gap <span class="hint">px, 0–32</span></label>
        <input id="dz-set-gap" type="number" min="0" max="32" step="1" placeholder="Default" .value=${typed(gap === undefined ? '' : String(gap))}
          @change=${(e: Event) => {
            const raw = (e.target as HTMLInputElement).value.trim();
            const v = Number(raw);
            this._style('gap', raw === '' || !Number.isFinite(v) ? undefined : Math.max(0, Math.min(32, Math.round(v))));
          }}>
      </div>
      ${this._select('dz-set-align', 'Align', n.style?.align, ALIGNS.map(a => ({ value: a, label: placeWord(a) })),
        v => this._style('align', v as DesignStyle['align']))}
      ${this._select('dz-set-justify', 'Justify', n.style?.justify,
        JUSTIFIES.map(j => ({ value: j, label: j === 'between' ? 'Space between' : placeWord(j) })),
        v => this._style('justify', v as DesignStyle['justify']))}`;
  }

  /** A panel's Repeating block: Repeats (its list blanks) and Columns (1–6,
   *  empty: the panel picks). */
  private _repeatBody(n: DesignNode): TemplateResult {
    const d = this.design;
    const lists = d?.blanks ? Object.entries(d.blanks).filter(([, b]) => b?.list === true) : [];
    const of = typeof n.of === 'string' ? n.of : '';
    return html`
      ${this._select('dz-set-repeats', 'Repeats', of, [
        ...(lists.some(([k]) => k === of) ? [] : [{ value: of, label: of || 'Nothing' }]),
        ...lists.map(([k]) => ({ value: k, label: blankLabel(d!, k) }))], v => { if (v && v !== of) this._patch({ of: v }); }, false)}
      ${this._bound(n, 'columns', 'Columns', 'The panel picks', (_k, raw) => columnsPatch(raw) ?? {}, { min: 1, max: 6 })}
      <p class="note each-layout">One part for each item of the list, in an even grid. A use fills the list.</p>`;
  }

  protected render(): TemplateResult {
    const n = this.node;
    if (!n) return this.panel ? this._panelSettings() : this._tileSettings();
    const roles = this.roles ?? NO_ROLES;
    const isRoot = this.path === 'root';
    let body: TemplateResult | typeof nothing = nothing;
    if (n.type === 'text') body = this._textBody(n);
    else if (n.type === 'value') body = this._valueBody(n, roles);
    else if (n.type === 'toggle') body = this._toggleBody(n, roles);
    else if (n.type === 'slider') body = this._sliderBody(n, roles);
    else if (n.type === 'bar') body = this._barBody(n, roles);
    else if (n.type === 'icon') body = this._iconBody(n, roles);
    else if (n.type === 'badge') body = this._badgeBody(n, roles);
    else if (n.type === 'button') body = this._buttonBody(n);
    else if (n.type === 'stepper') body = this._stepperBody(n);
    else if (isContainer(n)) body = this._containerBody(n);
    else if (n.type === 'canvas' && this.panel) body = html`<p class="note canvas-note">Parts sit on 12 columns and the screen's ${this.rows} rows. Drag a part to move it and a corner of the selected part to size it; a part's Column, Row, Width and Height set them exactly.</p>`;
    else if (n.type === 'canvas') body = html`<p class="note canvas-note">Parts sit on 12 columns of square cells. Drag a part to move it and a corner of the selected part to size it; a part's Column, Row, Width and Height set them exactly.</p>`;
    // Grow means nothing to a canvas or to a part on one: cells give the size.
    const grows = n.type !== 'canvas' && !n.at;
    return html`
      <form class="settings" aria-label="Settings for ${isRoot ? 'the tile' : nodeLabel(n, this.names)}" @submit=${(e: Event) => e.preventDefault()}>
        <h4>${isRoot ? `${this.panel ? PANEL_HEADING : 'Tile'} · ${nodeLabel(n)}` : nodeLabel(n, this.names)}</h4>
        ${body}
        ${this._place(n)}
        ${this._channel(n, roles)}
        ${this._look(n)}
        ${grows ? this._select('dz-set-grow', 'Grow', n.style?.grow === undefined ? undefined : String(n.style.grow),
          GROWS.map(g => ({ value: String(g), label: g === 0 ? '0 — keep its own size' : `${g}` })),
          v => this._style('grow', v === undefined ? undefined : Number(v))) : nothing}
        ${this._removePart()}
      </form>`;
  }

  /** "Remove part": what Delete does (`hdd-dz-remove`; the workbench removes
   *  it). Where that is refused it stays focusable, says why in its description,
   *  and the workbench says the reason when it is pressed. */
  private _removePart(): TemplateResult | typeof nothing {
    const r = this.removal;
    if (!r) return nothing;
    return html`
      <button type="button" class="remove-part" aria-disabled=${r.disabled ? 'true' : nothing}
        aria-describedby=${r.disabled ? 'dz-set-remove-why' : nothing}
        @click=${() => this.dispatchEvent(new CustomEvent('hdd-dz-remove', { detail: { path: this.path }, bubbles: true, composed: true }))}>Remove part</button>
      ${r.disabled ? html`<span class="sr" id="dz-set-remove-why">${r.reason ?? ''}</span>` : nothing}`;
  }

  static styles = [controlStyles, settingsStyles];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-dz-settings': HddDzSettings }
}
