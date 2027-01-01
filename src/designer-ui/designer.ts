/**
 * `hdd-designer` — the tile designer's shell: the full-screen overlay, the two
 * design lists, the new-design form, and the bar above a design being edited
 * (name, undo / redo, Use on — Show on dashboard on a free tile, Use on a
 * display on a panel —, private or published, Save, Close). The editing
 * surface itself is `<hdd-dz-workbench>` and the preview `<hdd-dz-preview>`;
 * this element renders them when they are registered and keeps the state they
 * work on.
 *
 * The overlay is a native modal `<dialog>`: that puts it in the browser's top
 * layer, above Home Assistant's edit dialog whether that dialog is stacked by
 * z-index or is itself a top-layer `<dialog>`, and it makes the page beneath
 * inert while it is open. Escape is handled here, never by `document` (Home
 * Assistant's dialog would close on it): with unsaved work it asks first.
 *
 * Config: the editor sets `config` once, when it opens the designer, and does
 * not hand it back. The designer therefore keeps its own working copy and sends
 * every change as a whole config (`hdd-designer-config`), computed from that
 * copy, so change N+1 is never built on a config without change N. Only the
 * design keys and `special_tiles` change (`config-ops.ts`: a free tile is
 * placed there by `setSpecial`, and taken out by its Unpublish); the editor
 * takes only those.
 *
 * Panels (`panel: true`, `panel-model.ts`) are kept apart: their own store
 * (`createPanelStore`, its own key), their own list section (My panels: Open,
 * Duplicate, Delete), never published or put on a rung. A panel is used by
 * pasting its card config, which Use on a display shows as YAML.
 *
 * Decisions live in pure modules — `shell-model.ts`, `config-ops.ts`,
 * `store.ts`, `history.ts`, `palette.ts` — and this file only wires them up.
 * May import pure modules only; never the card, the editor, tiles or the
 * detail sheet (that would pull the card into this bundle).
 *
 * Properties: `hass`, `config`. Events (bubbling, composed):
 *   `hdd-designer-config` — `detail: { config }`, a config whose design keys
 *                           the editor should take.
 *   `hdd-designer-close`  — the overlay closed and removed itself.
 * Listens for, from the workbench: `hdd-dz-edit` — `detail: { design }`, the
 *   design after one edit; it becomes an undo step; `hdd-dz-tab` —
 *   `detail: { event }`, something that may change the phone layout's tab.
 *
 * Phone layout: below 700 px of the dialog's own width, or 500 px of its height
 * (a ResizeObserver on the dialog, not a device or viewport check — `isNarrow`) the top bar is two lines,
 * the second scrolling sideways, and the workbench's panels and the preview take
 * turns behind a tab strip the workbench draws. The tab is view state here
 * (`tabAfter` in `phone-tabs.ts`), and so is whether the panels are collapsed
 * under the handle over the tab strip (`sheetAfter`, `_sheet`); the preview
 * gets `shown`, and turns Live controls off when it is hidden — by another tab
 * or by the collapse. Only the bar differs between the layouts: the
 * workbench and preview are the same elements on either side of 700 px.
 */
import { LitElement, html, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { HomeAssistant } from 'custom-card-helpers';
import { BUILD_TAG } from '../build-tag';
import type { DeviceProfile, HADevice, HADeviceDashboardConfig, TileDesign } from '../types';
import { ALL_PROFILES } from '../helpers';
import { validateDesign } from '../designer/validate';
import { createHistory, type History } from './history';
import { invalidEditRefusal } from './model';
import { createPanelStore, createUserStore, designSignature, earlierSigs, panelRecordCopy, panelRecordExtras, type DesignStore, type PrivateDesign, type RemoveResult } from './store';
import {
  isUsableDesignId, publishDesign, publishedStatus, setSpecial, setUseOn, specialPlaced, specialViewsNote, unpublishDesign, whyNotPublishable, type UseOn,
} from './config-ops';
import { newDesignId, simpleDesign, starterCanvas, starterFree } from './palette';
import { isFree, tieOf, tiedNote, tiedTo, withOwnOnly, type DesignTie } from './bench-model';
import {
  BROWSER_ONLY, DASH_NOTE, FREE_CHIP, MINE_NOTE, SPECIAL_BOX, SPECIAL_BUTTON, SPECIAL_FIRST, UNPUBLISH_NOTE, USE_ON_FIRST, USE_ON_NOTE, USE_ON_OWN_ONLY, blankDesign, createFleetCache, dashboardRows, deleteFailedText, designName, forcedCloseCopy,
  historyFocusAfter, idAfterRefusal, kindsLabel, myDesignRows, openChoice, publishLabel, publishTarget, publishedText, saveKind, savedAsNewText,
  foreignDesignText, privateFromPublished, profileLabel, publishedOwnership, profilesPresent, scopeLabel, unpublishFreeText, unreadSaveTarget, useOnChoices, withNameDraft,
  type FleetDevice, type SaveKind, type UseOnChoice,
} from './shell-model';
import {
  APPLIED, APPLY, APPLY_UNREACHED, DISPLAY_COPIED, DISPLAY_COPY_MANUAL, DISPLAY_PASTE, DISPLAY_UNSAVED, PANEL_CHIP, PANEL_SCREENS, SAVE_COPY, USE_ON_DISPLAY, appliedPanel,
  displayErrorLine, displayUse, isPanel, panelCopy, panelRooms, panelYaml, screenSide, screenText, starterPanel, type RoomRegistry,
} from './panel-model';
import { pageNames, pageView, roomStart, usesFrom, usesOut, type Use } from './panel-blanks';
import { DEFAULT_TAB, isTypingTarget, liveAllowed, moreFade, narrowAfter, sheetAfter, sizeAfter, tabAfter, type DzTab, type SizeSeen, type TabEvent } from './phone-tabs';
import { controlStyles, designerStyles } from './styles';

type Config = HADeviceDashboardConfig;
type PublishStatus = ReturnType<typeof publishedStatus> | 'foreign';
type Mode = 'list' | 'new' | 'edit';
type Prompt =
  | { kind: 'leave'; then: 'close' | 'list' }
  | { kind: 'unpublish'; id: string; name: string; places: string[]; next: Config; free?: { placed: boolean };
      /** The bar's Unpublish over a design this copy never published there. */
      foreign?: 'foreign' | 'unknown' }
  /** Update published copy over a design this copy never published there. */
  | { kind: 'foreign'; name: string; known: boolean; fromButton: boolean }
  | { kind: 'delete'; id: string; name: string; published: boolean; panel?: boolean }
  | { kind: 'open'; name: string; mine: PrivateDesign; dashboard: PrivateDesign };
interface Toast { text: string; error?: boolean }
/** A Save that went through: where, and the words when it went under a new id. */
interface Saved { where: 'account' | 'browser'; note?: string }

/** The element that has focus, looking through open shadow roots. */
function deepActiveElement(): HTMLElement | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el instanceof HTMLElement ? el : null;
}

const errText = (e: unknown): string => String((e as Error | undefined)?.message ?? e);

export class HddDesigner extends LitElement {
  /** Compared by the loader with the card's own tag; a mismatch is refused. */
  static buildTag = BUILD_TAG;

  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) config?: HADeviceDashboardConfig;

  @state() private _mode: Mode = 'list';
  @state() private _privates: PrivateDesign[] = [];
  @state() private _loaded = false;
  /** The working copy of the card config: `config` plus every change sent. */
  @state() private _cfg?: Config;
  @state() private _newName = '';
  @state() private _newKinds: DeviceProfile[] = [];
  @state() private _newStart: 'simple' | 'blank' | 'canvas' = 'simple';
  /** New design's first question: a tile of a device kind, or a free tile. */
  @state() private _newFor: 'device' | 'free' | 'panel' = 'device';
  /** A free tile's start: rows that stack, or a canvas. */
  @state() private _newFreeLayout: 'rows' | 'canvas' = 'rows';
  /** A panel's screen: a preset's id, or Custom with `_newW` × `_newH`. */
  @state() private _newScreen: 'wall' | 'wall_header' | 'custom' = 'wall';
  @state() private _newW = 800;
  @state() private _newH = 480;
  /** What a Custom side typed came to: clamped, or refused and why. */
  @state() private _newScreenWhy?: string;
  /** A panel's start: the room's title, readings and lights, or nothing. */
  @state() private _newPanelStart: 'room' | 'blank' = 'room';
  /** The Room start's room (an area id), '' for none. */
  @state() private _newPanelRoom = '';
  /** Saved panels (`createPanelStore`). */
  @state() private _panels: PrivateDesign[] = [];
  @state() private _id?: string;
  /** Bumped on every history move, so Lit re-renders. */
  @state() private _rev = 0;
  /** Use on's panel — or, on a free design, Show on dashboard's — is open. */
  @state() private _useOnOpen = false;
  /** What Use on a display's Copy said last: '' nothing yet. */
  @state() private _displayCopy = '';
  /** The YAML `_displayCopy` is about: once an edit changes it, the line goes. */
  private _displayCopyOf?: string;
  /** A panel's uses, by the design object each history step holds: a fill
   *  edit is a step of its own (a shallow copy of the design), so undo, redo,
   *  unsaved and Save see the uses as they see the design. */
  private _usesOf = new WeakMap<TileDesign, Use[]>();
  /** The uses as opened: while they are current, Save writes the stored ones back as they were. */
  private _usesOpened?: Use[];
  /** The use the workbench and Preview draw with (an index into the uses). */
  @state() private _useIdx = 0;
  /** A panel's page the workbench draws and edits (`''` the main one). Not an
   *  edit: it is not in the history, and it goes back to the main page when the
   *  page is no longer in the design (an undo of its add) or another design opens. */
  @state() private _page = '';
  /** Each design's page as the workbench edits it (`pageView`), kept per design
   *  object so the workbench gets back the very object its edit made. */
  private _viewOf = new WeakMap<TileDesign, { page: string; view: TileDesign }>();
  /** A step that changed only the uses (a fill edit), to the design it copies:
   *  the workbench is handed that design's object, so a fill edit — no design
   *  edit — keeps a chosen slot, a drag and a resize going on any page. */
  private _copyOf = new WeakMap<TileDesign, TileDesign>();
  /** The use Use on a display shows. */
  @state() private _displayUse = 0;
  @state() private _deviceQuery = '';
  @state() private _toast?: Toast;
  @state() private _prompt?: Prompt;
  @state() private _busy = false;
  /** Below 700 px of the dialog's width: the phone layout. */
  @state() private _narrow = false;
  /** The phone layout's tab; kept, unseen, while wide. */
  @state() private _tab: DzTab = DEFAULT_TAB;
  /** The phone layout's panels hidden under the handle over the tab strip
   *  (`sheetAfter`); never remembered: a design opens with them shown. */
  @state() private _sheet = false;
  /** The phone bar's second line: 'fade-start' / 'fade-end' where it hides more. */
  @state() private _moreFade = '';
  private _widthWatch?: ResizeObserver;
  /** The dialog's width and the tallest it has been at that width. */
  private _seen?: SizeSeen;
  /** The name field's text while it is being typed (until `change`). */
  private _nameDraft?: string;
  /** Whether the last list of private designs included the account's. */
  private _accountRead = true;
  /** The same for the panels' key, judged on its own: one key unreadable does
   *  not make the other's designs "account unread". */
  private _panelAccountRead = true;

  private _history?: History<TileDesign>;
  /** The id the design is (or will be) published under. */
  private _publishedAs?: string;
  /** What this copy last published there (`designSignature`), when known. */
  private _publishedSig?: string;
  /** What it published there before that (`PrivateDesign.publishedBefore`). */
  private _publishedBefore?: string[];
  /** The Publish running now, if one is: ← Designs and Close wait for it. */
  private _publishing?: Promise<boolean>;
  /** A new design, or a copy made from the dashboard, not yet in the store. */
  private _neverSaved = false;
  /** The dashboard's version is open over a private copy that differs, and
   *  has not been saved yet: a forced close must not write over that copy. */
  private _overPrivate = false;
  /** Opened from the dashboard while the account could not be read, and not
   *  saved yet: Save reads the list again first (`unreadSaveTarget`). */
  private _openedUnread = false;
  private _configSeen?: Config;
  private _store?: DesignStore;
  private _panelStore?: DesignStore;
  /** The design open is a panel: it saves to the panel store. */
  private _panelOpen = false;
  /** The open panel's `uses` and any other key its record was stored with,
   *  carried to every save untouched. */
  private _panelKept: Record<string, unknown> = {};
  /** Discovery and kinds, worked out once per change that can alter them —
   *  a registry or the config — not on every `hass` push. */
  private _fc = createFleetCache();
  private _toastTimer?: ReturnType<typeof setTimeout>;
  private _promptReturn: HTMLElement | null = null;
  private _focusAfterRender?: string;
  /** What had focus as the overlay opened, before the list loaded. */
  private _openFocus: HTMLElement | null = null;

  private _returnFocus: HTMLElement | null = null;
  /** The Save running now, if one is (`_save` is one at a time). */
  private _saving?: Promise<Saved | undefined>;
  private _closed = false;
  /** The designer itself started the close (`_closeNow`): nothing to save. */
  private _selfClose = false;
  private _inertGuard?: MutationObserver;
  /** Set by `open({ panel })`: the designer edits one display's own panel. No
   *  lists, no ← Designs, no Publish; the one use is "This display", holding
   *  the display's fill; Apply writes the design and fill back (`onPanel`). */
  private _display?: { design?: unknown; fill?: unknown; name?: string };
  /** A display's panel made here (New design) and not applied yet. */
  private _neverApplied = false;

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
    /** A display's own panel: the design (none to start one) and its fill. */
    panel?: { design?: unknown; fill?: unknown; name?: string };
    /** Apply, in panel mode: the design and the fill. `false` back means it
     *  could not be taken (the editor has gone): nothing counts as applied. */
    onPanel?: (r: { design: TileDesign; fill: Record<string, unknown> }) => boolean | void;
  }): HddDesigner {
    const el = document.createElement('hdd-designer') as HddDesigner;
    el.hass = o.hass;
    el.config = o.config;
    if (o.panel && typeof o.panel === 'object') {
      el._startDisplay(o.panel);
      el.addEventListener('hdd-designer-panel', (e) => {
        const d = (e as CustomEvent<{ design?: TileDesign; fill?: Record<string, unknown>; taken?: boolean } | undefined>).detail;
        if (d?.design && d.fill && o.onPanel) d.taken = o.onPanel({ design: d.design, fill: d.fill }) !== false;
      });
    }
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
    this._widthWatch?.disconnect();
    this._widthWatch = undefined;
    clearTimeout(this._toastTimer);
  }

  protected willUpdate(changed: PropertyValues): void {
    // Take `config` only when it is set from outside; what this element sends
    // is already in `_cfg`.
    if (changed.has('config') && this.config !== this._configSeen) {
      this._configSeen = this.config;
      this._cfg = this.config;
    }
    // A page the design no longer has (an undo of its add): the main page, for good.
    if (this._page && !this._pageNow()) this._page = '';
  }

  protected firstUpdated(_changed: PropertyValues): void {
    const dlg = this._dialog;
    if (dlg) {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
      // The dialog's own size decides the phone layout — never the device.
      const box = dlg.getBoundingClientRect();
      this._onSize(box.width, box.height);
      if (typeof ResizeObserver !== 'undefined') {
        this._widthWatch = new ResizeObserver(entries => {
          const r = entries[entries.length - 1]?.contentRect;
          if (r) this._onSize(r.width, r.height);
        });
        this._widthWatch.observe(dlg);
      }
    }
    this.renderRoot.querySelector<HTMLElement>('.new-design')?.focus();
    this._openFocus = deepActiveElement();
    void this._reload();
  }

  protected updated(): void {
    if (this._narrow) this._checkMore();
    const sel = this._focusAfterRender;
    if (!sel) return;
    this._focusAfterRender = undefined;
    this.renderRoot.querySelector<HTMLElement>(sel)?.focus();
  }

  /** Which edges of the phone bar's second line hide more of it: a fade there
   *  shows it scrolls. Set only when it changes. */
  private _checkMore(): void {
    const m = this.renderRoot.querySelector<HTMLElement>('.more');
    const next = m ? moreFade(m.scrollLeft, m.clientWidth, m.scrollWidth) : '';
    if (next !== this._moreFade) this._moreFade = next;
  }

  /** A resize of the dialog: the tallest height at this width, and the layout
   *  that follows (`narrowAfter`; never narrow on height while typing). */
  private _onSize(width: number, height: number): void {
    this._seen = sizeAfter(this._seen, width, height);
    this._setNarrow(narrowAfter(this._seen, this._narrow, this._typing()));
    if (this._narrow) this._checkMore();
  }

  /** True while a field of the designer a user types into has focus. */
  private _typing(): boolean {
    if (document.activeElement !== this) return false;
    const a = deepActiveElement();
    return !!a && isTypingTarget(a.tagName, a.getAttribute('type'));
  }

  private _setNarrow(narrow: boolean): void {
    if (narrow === this._narrow) return;
    this._tab = tabAfter(this._tab, { kind: 'width', narrow });
    this._sheet = sheetAfter(this._sheet, { kind: 'width', narrow });
    this._narrow = narrow;
  }

  private _onTab = (e: Event): void => {
    const ev = (e as CustomEvent<{ event?: TabEvent } | undefined>).detail?.event;
    if (!ev || typeof ev !== 'object') return;
    this._tab = tabAfter(this._tab, ev);
    this._sheet = sheetAfter(this._sheet, ev);
  };

  private get _dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector('dialog');
  }

  /** Panel mode: open the display's panel on the edit view, its one use "This
   *  display"; with no panel design, New design with only Panel offered. */
  private _startDisplay(panel: { design?: unknown; fill?: unknown; name?: string }): void {
    this._display = { design: panel.design, fill: panel.fill, name: typeof panel.name === 'string' ? panel.name : undefined };
    const design = panel.design as TileDesign | undefined;
    if (design && typeof design === 'object' && !Array.isArray(design) && isPanel(design)) {
      const name = designName(design, 'panel');
      this._openDesign({ id: newDesignId(name, [], true), design, updated: new Date().toISOString(), kind: 'panel', name, uses: [displayUse(panel.fill)] });
      return;
    }
    // New design, as `_startNew` opens it (Create waits for the list: a new id
    // must avoid the ids it holds), with Panel chosen and nothing else offered.
    this._loaded = true;
    this._startNew();
    this._loaded = false;
    this._newFor = 'panel';
    this._newName = typeof design?.name === 'string' ? design.name : this._display.name ?? '';
  }

  /** The display's fill as it is now: "This display"'s, in the history step shown. */
  private _displayFill(design = this._design): Record<string, unknown> {
    return (this._usesFor(design)[0]?.fill ?? {}) as Record<string, unknown>;
  }

  /** Apply: the design and the fill to the display's card config
   *  (`onPanel`), the designer staying open. Refused, and said, while the
   *  design has errors. What was applied counts as saved — only when an
   *  editor took it: with none (it went away, or `onPanel` said `false`) it
   *  says so and the work stays unapplied, for the leave prompt and the
   *  forced-close copy. */
  private _apply(): boolean {
    this._commitNameDraft();
    const h = this._history;
    if (!h || !this._display) return false;
    const design = h.current();
    const r = appliedPanel(design, this._displayFill(design));
    if (!r.ok) { this._say(r.reason, true); return false; }
    const detail: { design: TileDesign; fill: Record<string, unknown>; taken?: boolean } = { design: r.design, fill: r.fill };
    this.dispatchEvent(new CustomEvent('hdd-designer-panel', { detail, bubbles: true, composed: true }));
    if (!detail.taken) { this._say(APPLY_UNREACHED, true); return false; }
    h.markSaved();
    this._neverApplied = false;
    this._display = { ...this._display, design: r.design, fill: r.fill };
    this._say(APPLIED);
    this._rev++;
    return true;
  }

  /** Save a copy to My panels: a new panel under a fresh id, create-only, its
   *  one use the display's fill. The card's config is not touched, and the
   *  work still counts as unapplied. */
  private async _saveCopy(): Promise<void> {
    this._commitNameDraft();
    const design = this._design;
    if (!design) return;
    this._busy = true;
    try {
      await this._reload();
      const name = designName(design, 'panel');
      const entry = panelCopy(newDesignId(name, this._takenIds(), this._panelAccountRead), design, this._displayFill(design), new Date().toISOString());
      const r = await this._storeNew(entry, true);
      void this._reload();
      this._say(r.where === 'account' ? `Saved a copy to My panels as “${entry.name}”.` : `Saved a copy to My panels as “${entry.name}”. ${BROWSER_ONLY}`);
    } catch (e) {
      this._say(`No copy was saved: ${errText(e)}`, true);
    } finally {
      this._busy = false;
    }
  }

  /** Close now, without asking — what the editor calls when it goes away. Unsaved
   *  changes to the open design are first saved, best effort, as a private
   *  design only (`forcedCloseCopy`: its private copy, or — when the dashboard's
   *  version is open over a differing private copy and not saved yet — nothing
   *  if untouched, else a new "(unsaved copy)"). Nothing is published or sent,
   *  nothing throws and the close does not wait. The user's Close and Escape go
   *  through `_requestClose`, which asks first, and its Discard saves nothing —
   *  then or later: once the designer has closed itself this does nothing. */
  close(): void {
    // Once the designer has closed itself — Discard included — there is
    // nothing left to save, and saving would bring back what was discarded.
    if (this._closed || this._selfClose) return;
    this._forcedSave();
    this._closeNow();
  }

  /** The best-effort save of a close nobody was asked about (`forcedCloseCopy`).
   *  A Save still running is waited for, and the decision made again from the
   *  state after it: what it wrote is not written a second time. */
  private _forcedSave(): void {
    try { this._commitNameDraft(); } catch { /* closing matters more */ }
    const running = this._saving;
    if (running) { void running.then(() => this._forcedSaveNow(), () => this._forcedSaveNow()); return; }
    this._forcedSaveNow();
  }

  private _forcedSaveNow(): void {
    if (this._display) {
      // A display's panel: unapplied work becomes a panel of My panels,
      // "<name> (unsaved copy)", create-only. Nothing goes to the display.
      try {
        const design = this._history?.current();
        if (!design || !this._dirty()) return;
        const name = `${designName(design, 'panel')} (unsaved copy)`;
        const entry = panelCopy(newDesignId(name, this._takenIds(), this._panelAccountRead), design, this._displayFill(design), new Date().toISOString(), true);
        this._storeNew(entry, true).catch(() => undefined);
      } catch { /* closing matters more than this save */ }
      return;
    }
    try {
      const copy = forcedCloseCopy({
        dirty: this._dirty(), id: this._id, design: this._history?.current(), publishedAs: this._publishedAs, publishedSig: this._publishedSig, publishedBefore: this._publishedBefore,
        overPrivate: this._overPrivate, edited: !!this._history?.dirty(), taken: this._takenIds(), accountRead: this._readFor(),
      }, new Date().toISOString());
      if (!copy) return;
      if (this._panelOpen) Object.assign(copy, this._panelExtra(copy.design));
      const write = copy.id === this._id && this._saveKind() === 'write' && isUsableDesignId(copy.id)
        ? this._saveOver(copy) : this._storeNew(copy);
      write.catch(() => undefined);
    } catch { /* closing matters more than this save */ }
  }

  /** Close without asking. The close is marked as the designer's own, so the
   *  dialog's `close` event that follows saves nothing (`_onDialogClose`). */
  private _closeNow(): void {
    this._selfClose = true;
    const dlg = this._dialog;
    if (dlg?.open) dlg.close();
    else this._onClosed();
  }

  /** The dialog closed. When the designer did not close it — a close the
   *  browser does not let the page refuse, such as a phone's back pressed twice
   *  with no user action between (Escape never gets that far: the designer
   *  cancels it at keydown) — the unsaved work is saved as `close()` saves it. */
  private _onDialogClose = (): void => {
    if (!this._selfClose && !this._closed) this._forcedSave();
    this._onClosed();
  };

  private _onClosed(): void {
    if (this._closed) return;
    this._closed = true;
    this.dispatchEvent(new CustomEvent('hdd-designer-close', { bubbles: true, composed: true }));
    this.remove();
    const back = this._returnFocus;
    this._returnFocus = null;
    if (back?.isConnected) back.focus();
  }

  // ── data ────────────────────────────────────────────────────────────────

  /** The store the open design saves to: the panels' for a panel. */
  private _getStore(): DesignStore {
    return this._panelOpen ? this._getPanelStore() : this._getDesignStore();
  }

  private _storage(): Pick<Storage, 'getItem' | 'setItem'> {
    try {
      return window.localStorage;
    } catch {
      return { getItem: () => null, setItem: () => { throw new Error('no browser storage'); } };
    }
  }

  private _ws() {
    return {
      callWS: (msg: object) => (this.hass
        ? this.hass.callWS(msg as Parameters<HomeAssistant['callWS']>[0])
        : Promise.reject(new Error('not connected to Home Assistant'))),
    };
  }

  private _getDesignStore(): DesignStore {
    if (!this._store) this._store = createUserStore(this._ws(), this._storage());
    return this._store;
  }

  private _getPanelStore(): DesignStore {
    if (!this._panelStore) this._panelStore = createPanelStore(this._ws(), this._storage());
    return this._panelStore;
  }

  /** A panel record's own fields beside the design: its name, and `uses` and
   *  any other key it was opened with (`panelRecordExtras`), as they were. */
  private _panelExtra(design: TileDesign): Partial<PrivateDesign> {
    const uses = this._usesFor(design);
    if (uses === this._usesOpened) return { ...this._panelKept, kind: 'panel', ...(design.name ? { name: design.name } : {}) };
    // What was stored as uses and is no use (another version's entries, or a
    // value that is not a list) is kept after them (`usesOut`): nothing is dropped.
    return { ...this._panelKept, uses: usesOut(this._panelKept.uses, uses), kind: 'panel', ...(design.name ? { name: design.name } : {}) };
  }

  /** The uses a history step holds (none on a tile design). */
  private _usesFor(design: TileDesign | undefined): Use[] {
    return (design && this._usesOf.get(design)) ?? [];
  }

  /** The chosen use's index, within the uses (-1 with none). */
  private _useAt(uses: readonly Use[], i: number): number {
    return uses.length ? Math.max(0, Math.min(uses.length - 1, i)) : -1;
  }

  /** Whether the account was read for the store a design of this kind lives in. */
  private _readFor(panel = this._panelOpen): boolean {
    return panel ? this._panelAccountRead : this._accountRead;
  }

  private async _reload(): Promise<void> {
    const [r, pr] = await Promise.all([this._getDesignStore().listAll(), this._getPanelStore().listAll()]);
    this._privates = r.designs;
    this._panels = pr.designs;
    this._accountRead = r.accountRead;
    this._panelAccountRead = pr.accountRead;
    if (!this._loaded && this._mode === 'list' && !this._prompt) {
      // New design was disabled until now, so the opening focus could not land
      // on it; put it there unless the user has moved focus since.
      const at = deepActiveElement();
      if (!at || at === this._openFocus || at === document.body) this._focusAfterRender = '.new-design';
    }
    this._openFocus = null;
    this._loaded = true;
  }

  /** Discovered devices and their kinds and rooms. */
  private _fleetNow(): FleetDevice[] {
    return this._fc.fleet(this.hass, this._cfg ?? ({} as Config));
  }

  /** Who the open design's fixed entities belong to (`tieOf`, over every
   *  discovered device — the lookup the workbench and Preview make). */
  private _tie(): DesignTie<HADevice> {
    return tieOf(this._design, this._fc.devices(this.hass, this._cfg ?? ({} as Config)));
  }

  private get _design(): TileDesign | undefined {
    void this._rev;
    return this._history?.current();
  }

  /** The id the design is published under: only what its copy says
   *  (`publishedAs`). A private design that merely shares its id with a
   *  dashboard design is not that design. */
  private get _pubId(): string | undefined {
    return this._publishedAs;
  }

  /** Unsaved: never stored, changed since the last save, or a name typed and
   *  not yet committed. */
  private _dirty(): boolean {
    const h = this._history;
    if (this._display) return this._mode === 'edit' && !!h && (this._neverApplied || h.dirty() || !!withNameDraft(h.current(), this._nameDraft));
    return this._mode === 'edit' && !!h && (this._neverSaved || h.dirty() || !!withNameDraft(h.current(), this._nameDraft));
  }

  private _saveKind(): SaveKind {
    return saveKind({ neverSaved: this._neverSaved, overPrivate: this._overPrivate, openedUnread: this._openedUnread });
  }

  /** Commit a name typed but not committed, as its `change` would. */
  private _commitNameDraft(): void {
    if (this._nameDraft !== undefined) this._rename(this._nameDraft);
  }

  /**
   * Store a design new to the store without writing over anything: `create`,
   * and on a refusal again under `idAfterRefusal`'s id. Resolves where it went
   * and the id it went under; rejects as `save` does.
   */
  /** `save` over the design stored under `entry.id`; where the store keeps a
   *  record under that id it does not list, under a fresh id (`_storeNew`).
   *  Resolves where it went and the id it went under. */
  private async _saveOver(entry: PrivateDesign, panel = this._panelOpen): Promise<{ where: 'account' | 'browser'; id: string }> {
    const store = panel ? this._getPanelStore() : this._getDesignStore();
    const r = await store.save(entry);
    if ('where' in r) return { where: r.where, id: entry.id };
    const name = designName(entry.design, entry.id);
    return this._storeNew({ ...entry, id: idAfterRefusal(name, r, this._takenIds(), entry.id) }, panel);
  }

  private async _storeNew(entry: PrivateDesign, panel = this._panelOpen): Promise<{ where: 'account' | 'browser'; id: string }> {
    // The store is chosen now, from the caller's kind, never from what is
    // open when an await returns.
    const store = panel ? this._getPanelStore() : this._getDesignStore();
    const name = designName(entry.design, entry.id);
    // An id no design can be stored under (`constructor`, from a dashboard
    // design written in YAML): a fresh one, as for an id that is taken.
    let e = isUsableDesignId(entry.id) ? entry
      : { ...entry, id: newDesignId(name, [...this._takenIds(), entry.id], this._readFor(panel)) };
    for (let i = 0; i < 8; i++) {
      const r = await store.create(e);
      if ('where' in r) return { where: r.where, id: e.id };
      e = { ...e, id: idAfterRefusal(name, r, this._takenIds(), e.id) };
    }
    throw new Error('another design kept taking its place. Try again.');
  }

  private _emit(next: Config): void {
    this._cfg = next;
    this.dispatchEvent(new CustomEvent('hdd-designer-config', { detail: { config: next }, bubbles: true, composed: true }));
  }

  private _say(text: string, error = false): void {
    clearTimeout(this._toastTimer);
    this._toast = { text, error };
    if (!error) this._toastTimer = setTimeout(() => { this._toast = undefined; }, 6000);
  }

  // ── list and opening ────────────────────────────────────────────────────

  private _openDesign(p: PrivateDesign, neverSaved = false, overPrivate = false, openedUnread = false): void {
    this._history = createHistory<TileDesign>(p.design);
    this._id = p.id;
    this._panelOpen = isPanel(p.design);
    this._panelKept = this._panelOpen ? panelRecordExtras(p) : {};
    this._usesOpened = this._panelOpen ? usesFrom(p.uses) : [];
    this._usesOf.set(p.design, this._usesOpened);
    this._useIdx = 0;
    this._displayUse = 0;
    this._page = '';
    // A dashboard id that cannot be published to (`constructor`) is not one to
    // publish back to: Publish then goes under the design's own id.
    this._publishedAs = isUsableDesignId(p.publishedAs) ? p.publishedAs : undefined;
    this._publishedSig = this._publishedAs ? p.publishedSig : undefined;
    this._publishedBefore = this._publishedAs ? p.publishedBefore : undefined;
    this._neverSaved = neverSaved;
    this._overPrivate = overPrivate;
    this._openedUnread = openedUnread;
    this._useOnOpen = false;
    this._displayCopy = '';
    this._deviceQuery = '';
    this._nameDraft = undefined;
    this._tab = tabAfter(this._tab, { kind: 'open' });
    this._sheet = sheetAfter(this._sheet, { kind: 'open' });
    this._mode = 'edit';
    this._rev++;
    this._focusAfterRender = '.name-input';
  }

  /** Open a design from "On this dashboard": its private copy; or, when that
   *  differs from the dashboard's, the one the user picks (`openChoice`); or a
   *  new one made from the published design and stored straight away. */
  private async _openPublished(id: string): Promise<void> {
    const cfg = this._cfg ?? ({} as Config);
    const now = new Date().toISOString();
    const choice = openChoice(this._privates, cfg, id, now, this._accountRead);
    if (choice.kind === 'none') return;
    if (choice.kind === 'private') { this._openDesign(choice.copy); return; }
    if (choice.kind === 'unread') {
      // The account may hold a private copy the list could not see: open the
      // dashboard's version without storing anything over it.
      this._openDesign(choice.dashboard, true, true, true);
      this._say('Your designs could not be read from your account, so this opens unsaved. Nothing is stored until you save.', true);
      return;
    }
    if (choice.kind === 'ask') {
      this._openPrompt({ kind: 'open', name: designName((cfg.designs ?? {})[id], id), mine: choice.mine, dashboard: choice.dashboard });
      return;
    }
    const copy = privateFromPublished(cfg, id, now);
    if (!copy) return;
    this._busy = true;
    try {
      // Create-only: a private copy saved meanwhile (another tab) under this
      // id is kept, and this one gets an id of its own.
      const r = await this._storeNew(copy);
      this._say(r.where === 'account'
        ? 'A private copy was made and saved to your account'
        : `A private copy was made. ${BROWSER_ONLY}`);
      await this._reload();
      this._openDesign({ ...copy, id: r.id });
    } catch (e) {
      this._say(`The private copy was not saved: ${errText(e)}`, true);
      this._openDesign(copy, true);
    } finally {
      this._busy = false;
    }
  }

  /** Not before the list has loaded: a new id must avoid the ids it holds. */
  private _startNew(): void {
    if (!this._loaded) return;
    this._newName = '';
    this._newKinds = [];
    this._newStart = 'simple';
    this._newFor = 'device';
    this._newFreeLayout = 'rows';
    this._newScreen = 'wall';
    this._newW = 800;
    this._newH = 480;
    this._newScreenWhy = undefined;
    this._newPanelStart = 'room';
    this._newPanelRoom = '';
    this._mode = 'new';
    this._focusAfterRender = '#dz-new-name';
  }

  private _create(e?: Event): void {
    e?.preventDefault();
    const name = this._newName.trim();
    const free = this._newFor === 'free';
    const panel = this._newFor === 'panel';
    if (!name || (!free && !panel && !this._newKinds.length) || !this._loaded) return;
    const cfg = this._cfg ?? ({} as Config);
    // Unread, the account's ids are not in `_takenIds`: the id gets a suffix.
    const id = newDesignId(name, this._takenIds(), this._readFor(panel));
    if (panel) {
      // A Room start comes with a first use, filled from the room picked (or empty).
      const screen = this._newScreenSize();
      const start = this._newPanelStart === 'room'
        ? roomStart(this.hass as unknown as Parameters<typeof roomStart>[0], this._newPanelRoom || undefined, name, screen) : undefined;
      const design = start?.design ?? starterPanel(name, screen, 'blank');
      if (this._display) {
        // A display's panel: its one use is "This display" — the room's fill
        // for a Room start with a room, else the display's own.
        const fill = start && this._newPanelRoom ? start.use.fill : this._display.fill;
        this._openDesign({ id, design, updated: new Date().toISOString(), kind: 'panel', name, uses: [displayUse(fill)] }, true);
        this._neverApplied = true;
        return;
      }
      this._openDesign({ id, design, updated: new Date().toISOString(), kind: 'panel', name, ...(start ? { uses: [start.use] } : {}) }, true);
      return;
    }
    if (free) {
      this._openDesign({ id, design: starterFree(name, this._newFreeLayout), updated: new Date().toISOString() }, true);
      return;
    }
    const kinds = ALL_PROFILES.filter(p => this._newKinds.includes(p));
    let design: TileDesign;
    if (this._newStart === 'simple') {
      design = simpleDesign(name, kinds, this._fc.roles(this.hass, cfg, kinds));
    } else if (this._newStart === 'canvas') {
      design = { name, applies_to: [...kinds], root: starterCanvas(this._fc.roles(this.hass, cfg, kinds)) };
    } else {
      design = blankDesign(name, kinds);
    }
    this._openDesign({ id, design, updated: new Date().toISOString() }, true);
  }

  /** The screen New design has chosen for a panel. */
  private _newScreenSize(): { width: number; height: number } {
    const preset = PANEL_SCREENS.find(s => s.id === this._newScreen)?.screen;
    return preset ? { ...preset } : { width: this._newW, height: this._newH };
  }

  /** Every design id in use: private, published-as, on the dashboard, and every
   *  panel's. */
  private _takenIds(): string[] {
    const cfg = this._cfg ?? ({} as Config);
    return [
      ...this._panels.map(p => p.id),
      ...this._privates.flatMap(p => (p.publishedAs ? [p.id, p.publishedAs] : [p.id])),
      ...Object.keys(cfg.designs && typeof cfg.designs === 'object' ? cfg.designs : {}),
    ];
  }

  /** A copy of a saved panel under a fresh id, named "<name> (copy)", stored
   *  create-only, with its uses as they were stored. */
  private async _duplicatePanel(p: PrivateDesign): Promise<void> {
    const name = `${designName(p.design, p.id)} (copy)`;
    const entry = panelRecordCopy(p, newDesignId(name, this._takenIds(), this._panelAccountRead), name, new Date().toISOString());
    this._busy = true;
    try {
      const r = await this._storeNew(entry, true);
      await this._reload();
      this._say(r.where === 'account' ? `Duplicated as “${name}”.` : `Duplicated as “${name}”. ${BROWSER_ONLY}`);
      this._focusAfterRender = `.panels .row[data-id="${CSS.escape(r.id)}"] .open`;
    } catch (e) {
      this._say(`Not duplicated: ${errText(e)}`, true);
    } finally {
      this._busy = false;
    }
  }

  private _askDelete(p: PrivateDesign): void {
    if (p.kind === 'panel') { this._openPrompt({ kind: 'delete', id: p.id, name: designName(p.design, p.id), published: false, panel: true }); return; }
    const cfg = this._cfg ?? ({} as Config);
    const published = !!p.publishedAs && publishedStatus(cfg, p.publishedAs, p.design) !== 'unpublished';
    this._openPrompt({ kind: 'delete', id: p.id, name: designName(p.design, p.id), published });
  }

  /** `fromBar`: the edit bar's Unpublish, of the id the open copy was
   *  published as — which may now hold another card's design (`publishedOwnership`);
   *  the prompt then says so. "On this dashboard"'s Unpublish names the
   *  dashboard's design itself. */
  private _askUnpublish(id: string, fromBar = false): void {
    const cfg = this._cfg ?? ({} as Config);
    const who = fromBar ? publishedOwnership({ config: cfg, publishedAs: id, sig: this._publishedSig, earlier: this._publishedBefore, design: this._design }) : 'mine';
    // A free design comes out of Special tiles in the same edit (`unpublishDesign`).
    const r = unpublishDesign(cfg, id);
    const fleet = this._fleetNow();
    const d = (cfg.designs ?? {})[id];
    this._openPrompt({
      kind: 'unpublish', id, name: designName(d, id), next: r.config,
      places: r.removedFrom.map(s => scopeLabel(s, cfg, fleet)),
      ...(isFree(d) ? { free: { placed: specialPlaced(cfg, id) } } : {}),
      ...(who !== 'mine' ? { foreign: who } : {}),
    });
  }

  // ── editing ─────────────────────────────────────────────────────────────

  /** One edit from the workbench (or the name field). An edit that changes
   *  nothing is not an undo step; one that breaks a valid design is refused. */
  private _applyEdit(edit: TileDesign, uses?: Use[]): TileDesign | undefined {
    const h = this._history;
    if (!h) return;
    const cur = h.current();
    if (edit === cur) return;
    const usesNow = uses ?? this._usesFor(cur);
    // `own_only` follows the fixed entities in the same step (`withOwnOnly`):
    // an absent key set while they all belong to one device, `true` dropped
    // when none is left, anything else as it is. Compared with the
    // current design under the same rule, so a design saved before the key
    // existed gains it with its next real edit and no edit of its own.
    const next = this._ownOnly(edit);
    if (JSON.stringify(next) === JSON.stringify(this._ownOnly(cur)) && JSON.stringify(usesNow) === JSON.stringify(this._usesFor(cur))) return;
    const vn = validateDesign(next), vc = validateDesign(cur);
    if ('errors' in vn && !('errors' in vc)) {
      this._say('That change would make the design invalid, so it was not made.', true);
      return;
    }
    // A design that already has errors takes any edit that adds none: it can
    // be repaired, renamed and restyled here, never made worse.
    const worse = 'errors' in vn && 'errors' in vc ? invalidEditRefusal(vc.errors, vn.errors) : undefined;
    if (worse) { this._say(worse, true); return; }
    this._usesOf.set(next, usesNow);
    h.push(next);
    this._rev++;
    return next;
  }

  /** A change to a panel's uses or a fill: one undo step, the design as it
   *  is (a shallow copy, so the step is its own). `index`, the use to show. */
  private _applyUses(uses: Use[], index?: number): void {
    const h = this._history;
    if (!h) return;
    if (index !== undefined) this._useIdx = index;
    const cur = h.current();
    if (JSON.stringify(uses) === JSON.stringify(this._usesFor(cur))) return;
    const next = { ...cur };
    this._usesOf.set(next, uses);
    this._copyOf.set(next, this._copyOf.get(cur) ?? cur);
    h.push(next);
    this._rev++;
  }

  private _onUses = (e: Event): void => {
    const d = (e as CustomEvent<{ uses?: Use[]; index?: number }>).detail;
    if (Array.isArray(d?.uses)) this._applyUses(d.uses, d.index);
  };

  private _onUse = (e: Event): void => {
    const i = (e as CustomEvent<{ index?: number }>).detail?.index;
    if (typeof i === 'number') this._useIdx = i;
  };

  /** Before a Save or a Publish: a design opened without the `own_only` its
   *  fixed entities call for (saved before the key existed) gets it in place,
   *  with no undo step, so what is written carries it. Opening alone changes
   *  nothing, so an untouched design never reads as unsaved. Returns what puts
   *  the design back as it was, for a Save that fails: the design then reads
   *  as it did before the attempt. */
  private _settleOwnOnly(): () => void {
    const h = this._history;
    if (!h) return () => undefined;
    const cur = h.current();
    const next = this._ownOnly(cur);
    if (next === cur) return () => undefined;
    this._usesOf.set(next, this._usesFor(cur));
    h.replace(next); this._rev++;
    return () => { if (this._history === h && h.current() === next) { h.replace(cur); this._rev++; } };
  }

  /** The design with `own_only` as its fixed entities' owner says (`withOwnOnly`). */
  private _ownOnly(design: TileDesign): TileDesign {
    return withOwnOnly(design, tieOf(design, this._fc.devices(this.hass, this._cfg ?? ({} as Config))));
  }

  /** An edit from the workbench. On a page it was made on the page's view
   *  (`pageView`), and is turned back into the whole design here, unless it says
   *  it is `full` (the Blanks panel, a page added or removed). `page`, a page
   *  to show once the edit is made. */
  private _onWorkbenchEdit = (e: Event): void => {
    const detail = (e as CustomEvent<{ design?: TileDesign; uses?: Use[]; full?: boolean; page?: string } | undefined>).detail;
    const d = detail?.design;
    if (!d || typeof d !== 'object') return;
    const page = this._pageNow();
    const whole = page && !detail?.full ? pageView(d, page) : d;
    const next = this._applyEdit(whole, Array.isArray(detail?.uses) ? detail.uses : undefined);
    if (next && page && !detail?.full) this._viewOf.set(next, { page, view: d });
    if (next && typeof detail?.page === 'string') this._page = pageNames(next).includes(detail.page) ? detail.page : '';
  };

  private _onPage = (e: Event): void => {
    const page = (e as CustomEvent<{ page?: string }>).detail?.page;
    if (typeof page === 'string') this._page = page;
  };

  /** The page shown, when the open design still has it; else the main page. */
  private _pageNow(design = this._design): string {
    return this._page && design && isPanel(design) && pageNames(design).includes(this._page) ? this._page : '';
  }

  /** `design` as the workbench edits it on `page` (`pageView`), the same object
   *  for the same design and page. */
  private _viewFor(shown: TileDesign, page: string): TileDesign {
    const design = this._copyOf.get(shown) ?? shown;
    if (!page) return design;
    const had = this._viewOf.get(design);
    if (had && had.page === page) return had.view;
    const view = pageView(design, page);
    this._viewOf.set(design, { page, view });
    return view;
  }

  private _rename(value: string): void {
    this._nameDraft = undefined;
    const d = this._design;
    if (!d) return;
    const name = value.trim();
    if (!name) { this._rev++; return; }   // re-render puts the old name back
    this._applyEdit({ ...d, name });
  }

  private _undo(): void {
    if (!this._history?.canUndo()) return;
    this._history.undo();
    this._rev++;
  }

  private _redo(): void {
    if (!this._history?.canRedo()) return;
    this._history.redo();
    this._rev++;
  }

  /** Write the private copy. Says where it went, or why it did not; resolves
   *  where it went (and, when it went under a new id, the words for that), or
   *  undefined when it was not saved. One at a time: a Save pressed while one
   *  runs gets the running one, so a design new to the store is never stored
   *  twice. */
  private _save(opts: { quiet?: boolean } = {}): Promise<Saved | undefined> {
    if (this._saving) return this._saving;
    const run = this._saveNow(opts);
    this._saving = run;
    const done = () => { if (this._saving === run) this._saving = undefined; };
    run.then(done, done);
    return run;
  }

  private async _saveNow(opts: { quiet?: boolean }): Promise<Saved | undefined> {
    this._commitNameDraft();
    const h = this._history, id = this._id;
    if (!h || !id) return undefined;
    const unsettle = this._settleOwnOnly();
    const design = h.current();
    // Which store: the kind open now, kept over every await below.
    const panel = this._panelOpen;
    this._busy = true;
    try {
      const kind = this._saveKind();
      const entry: PrivateDesign = {
        id, design, updated: new Date().toISOString(),
        ...(panel ? this._panelExtra(design) : {}),
        ...(this._publishedAs ? { publishedAs: this._publishedAs, ...(this._publishedSig ? { publishedSig: this._publishedSig } : {}),
          ...(this._publishedBefore?.length ? { publishedBefore: this._publishedBefore } : {}) } : {}),
      };
      let r: { where: 'account' | 'browser'; id: string };
      let why: 'unread' | 'private' | 'taken' | 'reserved' | undefined;
      let tried = id;
      if (!isUsableDesignId(id)) {
        // No design can be stored under this id (a dashboard design written in
        // YAML as `constructor`): save it under a fresh one, create-only.
        why = 'reserved';
        tried = newDesignId(designName(design, id), [...this._takenIds(), id], this._readFor(panel));
        r = await this._storeNew({ ...entry, id: tried }, panel);
      } else if (kind === 'unread') {
        // The list was made without the account: read it again before
        // writing, and never over a private copy it may hold.
        await this._reload();
        const t = unreadSaveTarget({
          id, publishedAs: this._publishedAs, design, privates: this._privates,
          config: this._cfg ?? ({} as Config), accountRead: this._readFor(panel), taken: this._takenIds(),
        });
        why = t.fresh;
        tried = t.id;
        r = t.replace
          ? await this._saveOver({ ...entry, id: t.id }, panel)
          : await this._storeNew({ ...entry, id: t.id }, panel);
      } else if (kind === 'create') {
        r = await this._storeNew(entry, panel);
      } else {
        r = await this._saveOver(entry, panel);
      }
      if (this._history === h) {
        // It is in the store now, under `r.id`: the next Save writes there.
        this._id = r.id;
        this._neverSaved = false; this._overPrivate = false; this._openedUnread = false;
        // Only what was written counts as saved: an edit made meanwhile stays dirty.
        if (h.current() === design) h.markSaved();
      }
      if (r.id !== tried) why = 'taken';
      const note = why ? savedAsNewText(r.where, why) : undefined;
      if (!opts.quiet) this._say(note ?? (r.where === 'account' ? 'Saved to your account' : BROWSER_ONLY));
      void this._reload();
      this._rev++;
      return { where: r.where, note };
    } catch (e) {
      unsettle();
      this._say(`Not saved: ${errText(e)}`, true);
      return undefined;
    } finally {
      this._busy = false;
    }
  }

  /** Save, then put the design in the card's config. Also "Update published
   *  copy". Where it goes is `publishTarget`'s: never over a different design
   *  the dashboard holds. */
  private _publish(fromButton = false, choice?: 'replace' | 'beside'): Promise<boolean> {
    if (this._publishing) return this._publishing;
    const run = this._publishNow(fromButton, choice);
    this._publishing = run;
    const done = () => { if (this._publishing === run) this._publishing = undefined; };
    run.then(done, done);
    return run;
  }

  /** `_publish`. `choice` is the answer to the prompt over a design this copy
   *  never published there (`publishedOwnership`): `replace` writes over it,
   *  `beside` publishes under a fresh id and leaves it as it is. Without one,
   *  such a design is not written over: the prompt is asked instead. */
  private async _publishNow(fromButton: boolean, choice?: 'replace' | 'beside'): Promise<boolean> {
    if (this._saving) await this._saving.catch(() => undefined);
    this._commitNameDraft();
    const h = this._history;
    const unsettle = this._settleOwnOnly();
    const design = this._design, own = this._id;
    if (!design || !own) return false;
    const cfg0 = this._cfg ?? ({} as Config);
    const pubAs = this._publishedAs;
    if (!choice && pubAs) {
      const who = publishedOwnership({ config: cfg0, publishedAs: pubAs, sig: this._publishedSig, earlier: this._publishedBefore, design });
      if (who !== 'mine') {
        unsettle();
        const there = (cfg0.designs ?? {})[pubAs];
        this._openPrompt({ kind: 'foreign', name: designName(there, pubAs), known: who === 'foreign', fromButton });
        return false;
      }
    }
    const beside = choice === 'beside';
    const update = !beside && !!pubAs && publishedStatus(cfg0, pubAs, design) === 'differs';
    const t = publishTarget({
      config: cfg0, id: own, publishedAs: beside ? undefined : pubAs, design, privates: this._privates, accountRead: this._accountRead,
    });
    // Beside the other design: its name in the message even when the design's
    // own id was free (then `publishTarget` saw no clash there).
    const besideName = t.beside ?? (beside && pubAs ? designName((cfg0.designs ?? {})[pubAs], pubAs) : undefined);
    const id = t.id;
    const why = whyNotPublishable(id, design);
    if (why) { unsettle(); this._say(`Not published: ${why}`, true); return false; }
    const before = this._publishedAs, beforeSig = this._publishedSig, beforeEarlier = this._publishedBefore;
    this._publishedAs = id;
    this._publishedSig = designSignature(design);
    // Under the same id the earlier publishes are still this copy's; a new id
    // starts with none.
    this._publishedBefore = id === before ? earlierSigs(beforeEarlier, beforeSig, this._publishedSig) : undefined;
    const saved = await this._save({ quiet: true });
    if (!saved) {
      if (this._history === h) { this._publishedAs = before; this._publishedSig = beforeSig; this._publishedBefore = beforeEarlier; }
      unsettle();
      return false;
    }
    const cfg = this._cfg ?? ({} as Config);
    const next = publishDesign(cfg, id, design);
    if (next !== cfg) this._emit(next);
    // A save that went under a new id says so in the same message.
    this._say(publishedText({ where: saved.where, note: saved.note, beside: besideName, update, free: isFree(design) }));
    // Another design open now, or the list (← Designs waits for a publish, but
    // the editor can close the designer): nothing below is about it.
    if (this._history !== h || this._mode !== 'edit') return true;
    // The button pressed is gone: Unpublish stands where it was. A first
    // publish — or one beside another design, under an id no rung names yet —
    // opens Use on (a free design's Show on dashboard), the next thing to choose.
    if (fromButton) this._focusAfterRender = '.unpublish';
    if (before === undefined || beside) this._useOnOpen = true;
    return true;
  }

  /** Show in Special tiles, ticked or not: the id the design is published
   *  under, appended to `special_tiles` or every entry naming it taken out. */
  private _toggleSpecial(on: boolean): void {
    const id = this._pubId, cfg = this._cfg;
    if (!id || !cfg) return;
    const next = setSpecial(cfg, id, on);
    if (next !== cfg) this._emit(next);
  }

  private _toggleUse(c: UseOnChoice, used: boolean): void {
    const id = this._pubId, cfg = this._cfg;
    if (!id || !cfg) return;
    const next = setUseOn(cfg, id, c.on as UseOn, used);
    if (next !== cfg) this._emit(next);
    // A device ticked moves up the list (`useOnChoices` puts used devices
    // first); its box is keyed, and focus stays on it there.
    this._focusAfterRender = `.useon label[data-key="${CSS.escape(c.key)}"] input`;
  }

  // ── closing and prompts ─────────────────────────────────────────────────

  private _requestClose(): void {
    if (this._prompt) return;
    // A Publish still running finishes first, as a Save does.
    if (this._publishing) { void this._publishing.then(() => this._requestClose(), () => this._requestClose()); return; }
    this._commitNameDraft();
    if (this._dirty()) this._openPrompt({ kind: 'leave', then: 'close' });
    else this._closeNow();
  }

  private _backToList(): void {
    if (this._publishing) { void this._publishing.then(() => this._backToList(), () => this._backToList()); return; }
    if (this._mode !== 'edit') return;
    this._commitNameDraft();
    if (this._dirty()) { this._openPrompt({ kind: 'leave', then: 'list' }); return; }
    this._leaveEdit();
  }

  private _leaveEdit(): void {
    this._history = undefined;
    this._id = undefined;
    this._panelOpen = false;
    this._panelKept = {};
    this._publishedAs = undefined;
    this._publishedSig = undefined;
    this._publishedBefore = undefined;
    this._neverSaved = false;
    this._overPrivate = false;
    this._openedUnread = false;
    this._nameDraft = undefined;
    this._useOnOpen = false;
    this._mode = 'list';
    this._focusAfterRender = '.new-design';
  }

  private _openPrompt(p: Prompt): void {
    this._promptReturn = deepActiveElement();
    this._useOnOpen = false;
    this._prompt = p;
    this._focusAfterRender = '.prompt .cancel';
  }

  private _closePrompt(): void {
    this._prompt = undefined;
    const back = this._promptReturn;
    this._promptReturn = null;
    if (back?.isConnected) void this.updateComplete.then(() => back.focus());
  }

  private async _leaveThen(then: 'close' | 'list', save: boolean): Promise<void> {
    const p = this._prompt;
    // A failed Save keeps the design open and puts focus back where the prompt
    // came from; the toast says why.
    if (save && !(this._display ? this._apply() : await this._save())) { if (this._prompt === p) this._closePrompt(); return; }
    // Left only when the prompt it answered is still the open one and nothing
    // is left unsaved; otherwise the designer stays open.
    if (this._prompt !== p) return;
    if (save && this._dirty()) { this._closePrompt(); return; }
    this._prompt = undefined;
    if (then === 'close') this._closeNow();
    else this._leaveEdit();
  }

  /** Delete the private copy. Only a design really gone loses its row: when
   *  the store could not confirm it, the row stays and the user is told which
   *  place kept it (`deleteFailedText`) and to try again. */
  private async _confirmDelete(id: string, panel = false): Promise<void> {
    this._prompt = undefined;
    this._busy = true;
    let r: RemoveResult = { gone: false, where: 'browser' };
    try {
      r = await (panel ? this._getPanelStore() : this._getDesignStore()).remove(id);
      await this._reload();
    } finally {
      this._busy = false;
    }
    if (r.gone) {
      this._say(panel ? 'Deleted from your panels.' : 'Deleted from your designs.');
      this._focusAfterRender = '.new-design';
    } else {
      this._say(deleteFailedText(r.where), true);
      this._focusAfterRender = `.${panel ? 'panels' : 'mine'} .row[data-id="${CSS.escape(id)}"] .delete`;
    }
  }

  /** The answer to "Open which copy?". The dashboard's version is opened over
   *  the private copy's id with unsaved changes: nothing is written until the
   *  user's next Save, Discard leaves the private copy as it was, and a forced
   *  close never writes over it either (`overPrivate`, `forcedCloseCopy`). */
  private _openCopy(which: 'mine' | 'dashboard', p: { mine: PrivateDesign; dashboard: PrivateDesign }): void {
    this._prompt = undefined;
    this._promptReturn = null;
    if (which === 'mine') this._openDesign(p.mine);
    else this._openDesign(p.dashboard, true, true);
  }

  /** Replace it, or Publish as a new design: the prompt goes and the publish
   *  runs with the answer; focus follows the publish as from the bar's button. */
  private _answerForeign(p: { fromButton: boolean }, choice: 'replace' | 'beside'): void {
    this._prompt = undefined;
    const back = this._promptReturn;
    this._promptReturn = null;
    void this._publish(p.fromButton, choice).then((done) => {
      // A publish that did not go through leaves focus where the prompt came from.
      if (!done && back?.isConnected) back.focus();
    });
  }

  private _confirmUnpublish(next: Config): void {
    this._prompt = undefined;
    this._emit(next);
    this._say(UNPUBLISH_NOTE);
    this._focusAfterRender = this._mode === 'edit' ? '.publish' : '.new-design';
  }

  private _onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      // Home Assistant's own dialog closes on an Escape that reaches document,
      // and the browser's own would close this one without asking.
      e.stopPropagation();
      e.preventDefault();
      // A prompt whose answer is being carried out (its Save running) stays.
      if (this._prompt && this._busy) return;
      if (this._prompt) this._closePrompt();
      else if (this._useOnOpen) { this._useOnOpen = false; this._focusAfterRender = this._placeButton(); }
      else this._requestClose();
      return;
    }
    if (this._mode !== 'edit' || this._prompt || !(e.ctrlKey || e.metaKey)) return;
    const t = e.composedPath()[0] as HTMLElement | undefined;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); this._undo(); }
    else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); this._redo(); }
  }

  /** A close request that did not come from the keyboard (a phone's back). */
  private _onCancel(e: Event): void {
    e.preventDefault();
    if (this._prompt && this._busy) return;
    if (this._prompt) this._closePrompt();
    else this._requestClose();
  }

  // ── render ──────────────────────────────────────────────────────────────

  protected render(): TemplateResult {
    return html`
      <dialog class=${this._narrow ? 'narrow' : ''} aria-labelledby="dz-title" @keydown=${this._onKeydown} @cancel=${this._onCancel} @close=${this._onDialogClose}>
        <div class="frame">
          <div class="frame" ?inert=${!!this._prompt}>
            ${this._mode === 'edit' ? this._renderEdit() : this._mode === 'new' ? this._renderNew() : this._renderList()}
          </div>
          <div aria-live="polite">${this._renderToast()}</div>
          ${this._renderPrompt()}
        </div>
      </dialog>`;
  }

  private _closeButton(): TemplateResult {
    return html`<button class="close" type="button" @click=${() => this._requestClose()}>Close</button>`;
  }

  private _renderList(): TemplateResult {
    const cfg = this._cfg ?? ({} as Config);
    const mine = myDesignRows(this._privates, cfg);
    const dash = dashboardRows(this._privates, cfg);
    const byId = new Map(this._privates.map(p => [p.id, p]));
    return html`
      <header>
        <h2 id="dz-title">Tile designer</h2>
        <span class="grow"></span>
        ${this._closeButton()}
      </header>
      <main>
        <div class="list-actions">
          <button class="primary new-design" type="button" ?disabled=${!this._loaded} @click=${() => this._startNew()}>New design</button>
        </div>
        <section aria-labelledby="dz-h-mine">
          <h3 id="dz-h-mine">My designs</h3>
          <p class="note list-note">${MINE_NOTE}</p>
          ${!this._loaded ? html`<p class="note">Loading…</p>`
            : mine.length ? html`<ul class="list mine">${mine.map(r => html`
              <li class="row" data-id=${r.id}>
                <span class="what">
                  <span class="nm">${r.name}</span>
                  ${r.published === 'no' ? nothing
                    : html`<span class="chip ${r.published === 'same' ? 'live' : 'warn'}">${publishLabel(r.published, true)}</span>`}
                  ${r.free ? html`<span class="chip free">${FREE_CHIP}</span><span class="where">${r.where}</span>` : html`<span class="kinds">${r.kinds}</span>`}
                </span>
                <span class="acts">
                  <button type="button" class="open" aria-label="Open ${r.name}" ?disabled=${this._busy}
                    @click=${() => { const p = byId.get(r.id); if (p) this._openDesign(p); }}>Open</button>
                  <button type="button" class="danger delete" aria-label="Delete ${r.name}" ?disabled=${this._busy}
                    @click=${() => { const p = byId.get(r.id); if (p) this._askDelete(p); }}>Delete</button>
                </span>
              </li>`)}</ul>`
            : html`<div class="list"><p class="empty">No designs yet. Press New design to make one.</p></div>`}
        </section>
        ${this._loaded && this._panels.length ? html`
        <section aria-labelledby="dz-h-panels">
          <h3 id="dz-h-panels">My panels</h3>
          <p class="note list-note">Screens for the panel card on a wall display. Use on a display gives the card to paste.</p>
          <ul class="list panels">${this._panels.map(p => {
            const name = designName(p.design, p.id);
            const scr = p.design?.screen;
            return html`
            <li class="row" data-id=${p.id}>
              <span class="what">
                <span class="nm">${name}</span>
                <span class="chip panel">${PANEL_CHIP}</span>
                ${scr && typeof scr.width === 'number' && typeof scr.height === 'number' ? html`<span class="kinds">${screenText(scr)}</span>` : nothing}
              </span>
              <span class="acts">
                <button type="button" class="open" aria-label="Open ${name}" ?disabled=${this._busy} @click=${() => this._openDesign(p)}>Open</button>
                <button type="button" class="duplicate" aria-label="Duplicate ${name}" ?disabled=${this._busy} @click=${() => { void this._duplicatePanel(p); }}>Duplicate</button>
                <button type="button" class="danger delete" aria-label="Delete ${name}" ?disabled=${this._busy} @click=${() => this._askDelete(p)}>Delete</button>
              </span>
            </li>`;
          })}</ul>
        </section>` : nothing}
        <section aria-labelledby="dz-h-dash">
          <h3 id="dz-h-dash">On this dashboard</h3>
          <p class="note list-note">${DASH_NOTE}</p>
          ${dash.length ? html`<ul class="list dash">${dash.map(r => html`
            <li class="row" data-id=${r.id}>
              <span class="what">
                <span class="nm">${r.name}</span>
                ${this._narrow ? nothing : html`<span class="id">${r.id}</span>`}
                ${r.hasPrivate ? nothing : html`<span class="chip">No private copy</span>`}
                ${r.free ? html`<span class="chip free">${FREE_CHIP}</span><span class="where">${r.where}</span>` : html`<span class="kinds">${r.kinds}</span>`}
              </span>
              <span class="acts">
                <button type="button" class="open" aria-label="Open ${r.name}" ?disabled=${this._busy || !this._loaded}
                  @click=${() => this._openPublished(r.id)}>Open</button>
                <button type="button" class="danger delete" aria-label="Unpublish ${r.name}" ?disabled=${this._busy}
                  @click=${() => this._askUnpublish(r.id)}>Unpublish</button>
              </span>
            </li>`)}</ul>`
          : html`<div class="list"><p class="empty">No design is published on this dashboard.</p></div>`}
        </section>
      </main>`;
  }

  private _renderNew(): TemplateResult {
    const present = profilesPresent(this._fleetNow());
    const free = this._newFor === 'free';
    const panel = this._newFor === 'panel';
    const canCreate = !!this._newName.trim() && (free || panel || this._newKinds.length > 0);
    const toggle = (p: DeviceProfile) => {
      this._newKinds = this._newKinds.includes(p) ? this._newKinds.filter(x => x !== p) : [...this._newKinds, p];
    };
    return html`
      <header>
        ${this._display ? nothing : html`<button class="quiet back" type="button" @click=${() => { this._mode = 'list'; this._focusAfterRender = '.new-design'; }}>← Designs</button>`}
        <h2 id="dz-title">${this._display ? 'New panel for this display' : 'New design'}</h2>
        <span class="grow"></span>
        ${this._closeButton()}
      </header>
      <main>
        <form class="new" @submit=${(e: Event) => this._create(e)}>
          <div>
            <label class="lbl" for="dz-new-name">Name</label>
            <input id="dz-new-name" type="text" autocomplete="off" .value=${this._newName}
              @input=${(e: Event) => { this._newName = (e.target as HTMLInputElement).value; }}>
          </div>
          <fieldset class="for">
            <legend>A tile for</legend>
            ${this._display ? nothing : html`<div class="kind"><label class="radio"><input type="radio" name="dz-for" value="device" .checked=${!free && !panel} aria-describedby="dz-device-line"
              @change=${() => { this._newFor = 'device'; }}>Devices</label>
              <p class="note device-line" id="dz-device-line">A tile for each device of the kinds you pick.</p></div>
            <div class="kind"><label class="radio"><input type="radio" name="dz-for" value="free" .checked=${free} aria-describedby="dz-free-line"
              @change=${() => { this._newFor = 'free'; }}>Free tile</label>
              <p class="note free-line" id="dz-free-line">A tile of its own, tied to no device. It shows in Special tiles.</p></div>`}
            <div class="kind"><label class="radio"><input type="radio" name="dz-for" value="panel" .checked=${panel} aria-describedby="dz-panel-line"
              @change=${() => { this._newFor = 'panel'; }}>Panel</label>
              <p class="note panel-line" id="dz-panel-line">One screen for a wall display, drawn by the panel card.</p></div>
          </fieldset>
          ${panel ? this._renderNewPanel() : free ? html`
          <fieldset class="free-layout">
            <legend>Start from</legend>
            <label class="radio"><input type="radio" name="dz-free-layout" value="rows" .checked=${this._newFreeLayout === 'rows'}
              @change=${() => { this._newFreeLayout = 'rows'; }}>Rows — parts stack top to bottom</label>
            <label class="radio"><input type="radio" name="dz-free-layout" value="canvas" .checked=${this._newFreeLayout === 'canvas'}
              @change=${() => { this._newFreeLayout = 'canvas'; }}>Canvas — a grid of cells; drag parts to any place on it</label>
          </fieldset>` : html`
          <fieldset>
            <legend>What is it for?</legend>
            <div class="pills">
              ${ALL_PROFILES.map(p => html`
                <button type="button" class="pill" data-kind=${p} aria-pressed=${this._newKinds.includes(p) ? 'true' : 'false'}
                  ?disabled=${!present.has(p)}
                  title=${present.has(p) ? '' : `No ${profileLabel(p)} device on this dashboard`}
                  @click=${() => toggle(p)}>${profileLabel(p)}</button>`)}
            </div>
            <p class="note ${this._newKinds.length ? '' : 'warn'}">
              ${this._newKinds.length ? `For: ${kindsLabel(this._newKinds)}`
                : 'Pick at least one. Only kinds you have devices of can be picked.'}
            </p>
          </fieldset>
          <fieldset>
            <legend>Start from</legend>
            <label class="radio"><input type="radio" name="dz-start" value="simple" .checked=${this._newStart === 'simple'}
              @change=${() => { this._newStart = 'simple'; }}>Simple — the name, plus a switch or slider where the device has one</label>
            <label class="radio"><input type="radio" name="dz-start" value="blank" .checked=${this._newStart === 'blank'}
              @change=${() => { this._newStart = 'blank'; }}>Blank — nothing yet; parts stack top to bottom</label>
            <label class="radio"><input type="radio" name="dz-start" value="canvas" .checked=${this._newStart === 'canvas'}
              @change=${() => { this._newStart = 'canvas'; }}>Canvas — a grid of cells; drag parts to any place on it</label>
          </fieldset>`}
          <div class="form-actions">
            <button type="submit" class="primary create" ?disabled=${!canCreate}>Create</button>
            <button type="button" class="new-cancel" @click=${() => { if (this._display) { this._closeNow(); return; } this._mode = 'list'; this._focusAfterRender = '.new-design'; }}>Cancel</button>
          </div>
        </form>
      </main>`;
  }

  /** A panel's screen and start in New design: a preset, or Custom with its
   *  two sides (each clamped to 200–4000 px, text refused, what happened said
   *  under them); then Room or Blank. */
  private _renderNewPanel(): TemplateResult {
    const custom = this._newScreen === 'custom';
    const side = (key: 'w' | 'h', label: string): TemplateResult => html`
      <label class="side">${label}
        <input id="dz-panel-${key}" type="number" min="200" max="4000" step="1" inputmode="numeric"
          aria-describedby="dz-screen-why" .value=${String(key === 'w' ? this._newW : this._newH)}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            const r = screenSide(input.value);
            if (!r.ok) { this._newScreenWhy = r.reason; input.value = String(key === 'w' ? this._newW : this._newH); return; }
            if (key === 'w') this._newW = r.value; else this._newH = r.value;
            input.value = String(r.value);
            this._newScreenWhy = r.note;
          }}> px</label>`;
    return html`
          <fieldset class="panel-screen">
            <legend>Screen</legend>
            ${PANEL_SCREENS.map(c => html`
            <label class="radio"><input type="radio" name="dz-panel-screen" value=${c.id} .checked=${this._newScreen === c.id}
              @change=${() => { this._newScreen = c.id; this._newScreenWhy = undefined; }}>${c.label}${c.screen ? ` — ${c.screen.width} × ${c.screen.height} px` : ''}</label>`)}
            ${custom ? html`<div class="sides">${side('w', 'Width')} ${side('h', 'Height')}</div>` : nothing}
            <p class="note screen-why" id="dz-screen-why" role="status">${custom ? this._newScreenWhy ?? `${screenText(this._newScreenSize())}.` : `${screenText(this._newScreenSize())}.`}</p>
          </fieldset>
          <fieldset class="panel-start">
            <legend>Start from</legend>
            <label class="radio"><input type="radio" name="dz-panel-start" value="room" .checked=${this._newPanelStart === 'room'}
              @change=${() => { this._newPanelStart = 'room'; }}>Room — a title, and the room's temperature, humidity and power readings and up to four of its lights</label>
            ${this._newPanelStart === 'room' ? html`
            <div class="panel-room"><label class="lbl" for="dz-panel-room">Room</label>
              <select id="dz-panel-room" aria-describedby="dz-panel-room-line" @change=${(e: Event) => { this._newPanelRoom = (e.target as HTMLSelectElement).value; }}>
                <option value="" ?selected=${!this._newPanelRoom}>No room</option>
                ${panelRooms(this.hass as unknown as RoomRegistry).map(a => html`<option value=${a.id} ?selected=${a.id === this._newPanelRoom}>${a.name}</option>`)}
              </select>
              <p class="note" id="dz-panel-room-line">${this._newPanelRoom ? 'Its blanks start filled from the room: its lights, readings and title.' : 'No room: the blanks start empty.'}</p></div>` : nothing}
            <label class="radio"><input type="radio" name="dz-panel-start" value="blank" .checked=${this._newPanelStart === 'blank'}
              @change=${() => { this._newPanelStart = 'blank'; }}>Blank — an empty screen</label>
          </fieldset>`;
  }

  private _renderEdit(): TemplateResult {
    const design = this._design;
    const id = this._id ?? '';
    const pubId = this._pubId ?? '';
    if (!design || !this._history) return html`<main><p class="note">No design is open.</p></main>`;
    const cfg = this._cfg ?? ({} as Config);
    // Unpublished unless its copy names the dashboard design it is — as the
    // list rows read it (`myDesignRows`).
    const status0: PublishStatus = pubId ? publishedStatus(cfg, pubId, design) : 'unpublished';
    // Another card's design under that id is not this copy "with changes".
    const status: PublishStatus = status0 === 'differs'
      && publishedOwnership({ config: cfg, publishedAs: pubId, sig: this._publishedSig, earlier: this._publishedBefore, design }) === 'foreign' ? 'foreign' : status0;
    const v = validateDesign(design);
    const errors = 'errors' in v ? v.errors.length : 0;
    const name = designName(design, id);
    // One template for both widths: only the bar is chosen by width, so
    // `<main>` and the workbench and preview in it are the same elements on
    // either side of 700 px, and keep the selection, the device and the pins.
    return html`
      <h2 id="dz-title" class="sr">Tile designer: ${name}</h2>
      ${this._narrow ? this._renderBarNarrow(design, id, pubId, status, errors) : this._renderBarWide(design, id, pubId, status, errors)}
      <main class="edit">${this._renderWorkbench(design)}</main>`;
  }

  /** The top bar at 700 px and wider: one line. */
  private _renderBarWide(design: TileDesign, id: string, pubId: string, status: PublishStatus,
    errors: number): TemplateResult {
    if (this._display) {
      return html`
      <header class="display-bar">
        ${this._nameInput(design)}
        <span class="sep" aria-hidden="true"></span>
        ${this._historyButtons()}
        ${this._statusChips(errors)}
        <span class="grow"></span>
        ${this._saveCopyButton()}
        ${this._applyButton()}
        ${this._closeButton()}
      </header>`;
    }
    return html`
      <header>
        ${this._backButton()}
        ${this._nameInput(design)}
        <span class="id" title="Design id">${id}</span>
        <span class="sep" aria-hidden="true"></span>
        ${this._historyButtons()}
        ${this._statusChips(errors)}
        <span class="grow"></span>
        ${isPanel(design) ? html`<div class="useon-wrap">${this._displayButton()}${this._displayPanel(design)}</div>` : html`<div class="useon-wrap">
          ${this._placeButtonFor(design, status)}
          ${this._placePanelFor(design, status, pubId)}
        </div>
        <span class="sep" aria-hidden="true"></span>
        ${this._stateChip(status)}
        ${this._publishActions(status, pubId)}`}
        ${this._saveButton()}
        ${this._closeButton()}
      </header>`;
  }

  /** The top bar below 700 px: back, the name (which shrinks) and Save on one
   *  line; everything else on a second that scrolls sideways, never a third,
   *  Publish (or Unpublish) first on it and a fade at an edge that hides more
   *  (`_moreFade`). Use on's panel opens under the bar, outside the scrolling
   *  line, which would clip it. Both bars are built from the same pieces, so a
   *  button's rule cannot differ. */
  private _renderBarNarrow(design: TileDesign, id: string, pubId: string, status: PublishStatus,
    errors: number): TemplateResult {
    if (this._display) {
      return html`
      <header class="two-line display-bar">
        <div class="bar1">
          ${this._nameInput(design)}
          ${this._applyButton()}
        </div>
        <div class="more ${this._moreFade}" @scroll=${() => { if (this._narrow) this._checkMore(); }}>
          ${this._saveCopyButton()}
          ${this._historyButtons()}
          ${this._statusChips(errors)}
          ${this._closeButton()}
        </div>
      </header>`;
    }
    return html`
      <header class="two-line">
        <div class="bar1">
          ${this._backButton()}
          ${this._nameInput(design)}
          ${this._saveButton()}
        </div>
        <div class="more ${this._moreFade}" @scroll=${() => { if (this._narrow) this._checkMore(); }}>
          ${isPanel(design) ? html`<div class="useon-wrap">${this._displayButton()}</div>` : html`${this._publishActions(status, pubId)}
          ${this._stateChip(status)}`}
          ${this._historyButtons()}
          ${this._statusChips(errors)}
          ${isPanel(design) ? nothing : html`<div class="useon-wrap">${this._placeButtonFor(design, status)}</div>`}
          <span class="id" title="Design id">${id}</span>
          ${this._closeButton()}
        </div>
      </header>
      <div class="useon-wrap useon-under">${isPanel(design) ? this._displayPanel(design) : this._placePanelFor(design, status, pubId)}</div>`;
  }

  // The edit bar's pieces, shared by the desktop and the phone bar.

  private _backButton(): TemplateResult {
    return html`<button class="quiet back" type="button" @click=${() => this._backToList()}>← Designs</button>`;
  }

  /** The name field. What is typed but not yet committed (`change`) is kept
   *  in `_nameDraft`, so the other bar's field, drawn when the width crosses
   *  700 px, shows it too. */
  private _nameInput(design: TileDesign): TemplateResult {
    return html`<input class="name-input" type="text" aria-label="Design name" autocomplete="off" .value=${this._nameDraft ?? design.name ?? ''}
      @input=${(e: Event) => {
        const was = this._dirty();
        this._nameDraft = (e.target as HTMLInputElement).value;
        if (this._dirty() !== was) this.requestUpdate();   // the unsaved chip
      }}
      @change=${(e: Event) => this._rename((e.target as HTMLInputElement).value)}>`;
  }

  private _historyButtons(): TemplateResult {
    const h = this._history;
    return html`
      <button type="button" class="undo" ?disabled=${!h?.canUndo()} title="Undo (Ctrl+Z)"
        @click=${() => { this._undo(); this._historyFocus('undo'); }}>↶ Undo</button>
      <button type="button" class="redo" ?disabled=${!h?.canRedo()} title="Redo (Ctrl+Shift+Z)"
        @click=${() => { this._redo(); this._historyFocus('redo'); }}>↷ Redo</button>`;
  }

  /** A history button that has just disabled itself would drop focus to the
   *  page: it goes to the other one, or to the name field (`historyFocusAfter`). */
  private _historyFocus(pressed: 'undo' | 'redo'): void {
    const h = this._history;
    if (!h) return;
    const to = historyFocusAfter(pressed, h.canUndo(), h.canRedo());
    if (to) this._focusAfterRender = to === 'name' ? '.name-input' : `.${to}`;
  }

  /** The errors count, when there are any, and *unsaved*. */
  private _statusChips(errors: number): TemplateResult {
    return html`
      ${errors ? html`<span class="chip warn">${errors} error${errors === 1 ? '' : 's'}</span>` : nothing}
      ${this._dirty() ? html`<span class="chip warn">${this._display ? 'not applied' : 'unsaved'}</span>` : nothing}`;
  }

  /** The state chip: Private, or published and when it is kept. */
  private _stateChip(status: PublishStatus): TemplateResult {
    return html`<span class="chip state ${status === 'same' ? 'live' : status === 'differs' || status === 'foreign' ? 'warn' : ''}">${publishLabel(status)}</span>`;
  }

  /** Use on can be opened: the design is published. */
  private _useOnEnabled(status: PublishStatus): boolean {
    return status !== 'unpublished';
  }

  /** Where a design is put to use, in the bar: Use on for a device design, Show
   *  on dashboard for a free one — chosen by the design open now, so neither can
   *  show on the other kind, whichever was open before. */
  private _placeButtonFor(design: TileDesign, status: PublishStatus): TemplateResult {
    return isFree(design) ? this._specialButton(this._useOnEnabled(status)) : this._useOnButton(this._useOnEnabled(status));
  }

  private _placePanelFor(design: TileDesign, status: PublishStatus, pubId: string): TemplateResult | typeof nothing {
    return isFree(design) ? this._specialPanel(this._useOnEnabled(status), pubId) : this._useOnPanel(this._useOnEnabled(status), pubId);
  }

  /** The selector of the bar's button that opens the panel, for the design open now. */
  private _placeButton(): string {
    return this._design && isPanel(this._design) ? '.display-btn' : this._design && isFree(this._design) ? '.special-btn' : '.useon-btn';
  }

  /** Use on a display, a panel's in place of Publish: a display shows a panel
   *  through the card config pasted into its dashboard, so this shows that
   *  config (`panelYaml`) to copy. Its panel opens and closes as Use on's. */
  private _displayButton(): TemplateResult {
    return html`<button type="button" class="display-btn" aria-expanded=${this._useOnOpen ? 'true' : 'false'} aria-controls="dz-display"
      @click=${() => {
        this._useOnOpen = !this._useOnOpen;
        this._displayCopy = '';
        if (this._useOnOpen) this._focusAfterRender = '#dz-display .copy';
      }}><span class="lbl-t">${USE_ON_DISPLAY}</span><span aria-hidden="true"> ▾</span></button>`;
  }

  /** The card config of the design as it is now, unsaved changes included
   *  (and said), in a read-only box; Copy, and the line on where to paste it. */
  private _displayPanel(design: TileDesign): TemplateResult | typeof nothing {
    if (!this._useOnOpen) return nothing;
    const uses = this._usesFor(design);
    const at = this._useAt(uses, this._displayUse);
    const use = at >= 0 ? uses[at] : undefined;
    const yaml = panelYaml(design, use);
    const bad = displayErrorLine(design);
    const said = this._displayCopyOf === yaml ? this._displayCopy : '';
    return html`
      <div class="useon display" id="dz-display" role="group" aria-label=${USE_ON_DISPLAY}>
        ${bad ? html`<p class="note warn display-bad" id="dz-display-bad">${bad}</p>` : nothing}
        ${uses.length ? html`<div class="field display-use"><label for="dz-display-use">Use</label>
          <select id="dz-display-use" @change=${(e: Event) => { this._displayUse = Number((e.target as HTMLSelectElement).value); this._displayCopy = ''; }}>
            ${uses.map((u, i) => html`<option value=${String(i)} ?selected=${i === at}>${u.name}</option>`)}
          </select></div>` : nothing}
        <textarea class="display-yaml" readonly spellcheck="false" aria-label="Card config" aria-describedby=${bad ? 'dz-display-bad dz-display-paste' : 'dz-display-paste'}
          rows=${Math.min(14, yaml.split('\n').length)} .value=${yaml}></textarea>
        <p class="note display-paste" id="dz-display-paste">${use ? `For ${use.name}. ` : ''}${DISPLAY_PASTE}</p>
        ${this._dirty() ? html`<p class="note display-unsaved">${DISPLAY_UNSAVED}</p>` : nothing}
        <div class="display-acts">
          <button type="button" class="primary copy" @click=${() => { void this._copyDisplay(yaml); }}>Copy</button>
          <span class="note copy-done" role="status">${said}</span>
          <span class="grow"></span>
          <button type="button" class="done" @click=${() => { this._useOnOpen = false; this._focusAfterRender = '.display-btn'; }}>Done</button>
        </div>
      </div>`;
  }

  /** Copy the card config: the clipboard first; where there is none (plain
   *  http Home Assistant) or it refuses, the box's text selected and
   *  `execCommand('copy')`; refused too, the text is left selected and the
   *  line says to press Ctrl+C. */
  private async _copyDisplay(text: string): Promise<void> {
    this._displayCopy = '';
    this._displayCopyOf = text;
    let done = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); done = true; }
    } catch { done = false; }
    if (!done) {
      const box = this.renderRoot.querySelector<HTMLTextAreaElement>('#dz-display textarea');
      if (box) {
        box.focus();
        box.select();
        try { done = document.execCommand('copy'); } catch { done = false; }
        box.scrollTop = 0;
      }
    }
    await this.updateComplete;
    this._displayCopy = done ? DISPLAY_COPIED : DISPLAY_COPY_MANUAL;
  }

  /** Publish — or Update published copy (when it differs) and Unpublish. */
  private _publishActions(status: PublishStatus, pubId: string): TemplateResult {
    return status === 'unpublished'
      ? html`<button type="button" class="publish" ?disabled=${this._busy} @click=${() => this._publish(true)}>Publish</button>`
      : html`
          ${status === 'differs' || status === 'foreign' ? html`<button type="button" class="update" ?disabled=${this._busy}
            @click=${() => this._publish(true)}>Update published copy</button>` : nothing}
          <button type="button" class="publish unpublish" ?disabled=${this._busy}
            @click=${() => this._askUnpublish(pubId, true)}>Unpublish</button>`;
  }

  /** Panel mode: Apply, where Save stands. */
  private _applyButton(): TemplateResult {
    return html`<button type="button" class="primary save apply" ?disabled=${this._busy} @click=${() => this._apply()}>${APPLY}</button>`;
  }

  private _saveCopyButton(): TemplateResult {
    return html`<button type="button" class="save-copy" ?disabled=${this._busy} @click=${() => { void this._saveCopy(); }}>${SAVE_COPY}</button>`;
  }

  private _saveButton(): TemplateResult {
    return html`<button type="button" class="primary save" ?disabled=${this._busy} @click=${() => this._save()}>Save</button>`;
  }

  /**
   * The editing surface. `hdd-dz-workbench` (the parts, the tile, the settings)
   * and `hdd-dz-preview` (the design on real devices) are separate elements,
   * each drawn once it is registered; until the workbench is, this says so.
   * The workbench's keys reach this element's keydown: Ctrl+Z / Ctrl+Shift+Z
   * stay with the history here. Both get the design, `hass`, the
   * working config and the kinds the design is for, so the preview redraws on
   * every edit, undo and redo; the preview also gets the design's id, and starts
   * with Live controls off for each design. The workbench reports each edit with
   * `hdd-dz-edit`. Below 700 px the workbench draws the tab strip and the
   * preview is one of its tabs: it is hidden, and gets `shown` false, unless
   * that tab is chosen.
   */
  private _renderWorkbench(design: TileDesign): TemplateResult {
    const profiles = Array.isArray(design.applies_to) ? design.applies_to : [];
    const ready = !!customElements.get('hdd-dz-workbench');
    const preview = !!customElements.get('hdd-dz-preview');
    const narrow = this._narrow;
    const collapsed = narrow && this._sheet;
    const shown = liveAllowed(this._tab, narrow, collapsed);
    const uses = this._usesFor(design);
    const at = this._useAt(uses, this._useIdx);
    const page = this._pageNow(design);
    return html`
      <div class="workbench ${collapsed ? 'collapsed' : ''}" @hdd-dz-edit=${this._onWorkbenchEdit} @hdd-dz-tab=${this._onTab}
        @hdd-dz-uses=${this._onUses} @hdd-dz-use=${this._onUse} @hdd-dz-page=${this._onPage}>
        ${ready ? html`
          <hdd-dz-workbench .design=${this._viewFor(design, page)} .page=${page} .hass=${this.hass} .config=${this._cfg} .profiles=${profiles}
            .narrow=${narrow} .tab=${this._tab} .collapsed=${collapsed} .uses=${uses} .useIndex=${at} .fixedUse=${!!this._display}></hdd-dz-workbench>
          ${preview ? html`<hdd-dz-preview .design=${design} .page=${page} .hass=${this.hass} .config=${this._cfg} .profiles=${profiles}
            .designId=${this._id} .fill=${at >= 0 ? uses[at].fill : undefined} .shown=${shown} ?hidden=${!shown} role=${narrow ? 'tabpanel' : nothing}
            id=${narrow ? 'dz-panel-preview' : nothing} aria-label=${narrow ? 'Preview' : nothing}></hdd-dz-preview>` : nothing}`
        : html`<div class="placeholder"><p class="note">The editing surface is not part of this build yet.
            The design can still be named, saved, published and put to use.</p></div>`}
      </div>`;
  }

  /** Use on. While the design is unpublished it is marked unavailable
   *  (`aria-disabled`, never `disabled`, so it keeps focus) and a press opens
   *  its panel with why, and a Publish button, in place of the choices. Its
   *  description says why too, in a hidden line that is always there. */
  private _useOnButton(enabled: boolean): TemplateResult {
    return html`<button type="button" class="useon-btn" aria-expanded=${this._useOnOpen ? 'true' : 'false'} aria-controls="dz-useon"
          aria-disabled=${enabled ? nothing : 'true'} aria-describedby=${enabled ? nothing : 'dz-useon-why'}
          title=${enabled ? 'Where this design is used' : nothing}
          @click=${() => {
            this._useOnOpen = !this._useOnOpen;
            if (this._useOnOpen) this._focusAfterRender = enabled ? '.useon input' : '.useon .useon-publish';
          }}>Use on ▾</button>
        ${enabled ? nothing : html`<span class="sr" id="dz-useon-why">${USE_ON_FIRST}</span>`}`;
  }

  /** Show on dashboard, a free design's Use on: the same rules — unavailable
   *  (`aria-disabled`, so it keeps focus) while unpublished, a press then opening
   *  the panel with why and a Publish button. */
  private _specialButton(enabled: boolean): TemplateResult {
    return html`<button type="button" class="special-btn" aria-expanded=${this._useOnOpen ? 'true' : 'false'} aria-controls="dz-special"
          aria-disabled=${enabled ? nothing : 'true'} aria-describedby=${enabled ? nothing : 'dz-special-why'}
          @click=${() => {
            this._useOnOpen = !this._useOnOpen;
            if (this._useOnOpen) this._focusAfterRender = enabled ? '#dz-special-box' : '.special .useon-publish';
          }}><span class="lbl-t">${SPECIAL_BUTTON}</span><span aria-hidden="true"> ▾</span></button>
        ${enabled ? nothing : html`<span class="sr" id="dz-special-why">${SPECIAL_FIRST}</span>`}`;
  }

  /** Publish from Use on's panel (or Show on dashboard's): what the bar's
   *  Publish does, then the panel (opened by the first publish) shows its
   *  choices, focus on the first. */
  private async _publishFromUseOn(): Promise<void> {
    await this._publish(false);
    if (this._useOnOpen && this._pubId) this._focusAfterRender = this._design && isFree(this._design) ? '#dz-special-box' : '.useon input';
  }

  /** Show on dashboard's panel: before publishing, why and a Publish button (as
   *  Use on's); after, one box, Show in Special tiles, ticked when any
   *  `special_tiles` entry names the published id, and a line when the card's
   *  views would not show the section. */
  private _specialPanel(enabled: boolean, id: string): TemplateResult | typeof nothing {
    if (!this._useOnOpen) return nothing;
    if (!enabled) {
      return html`
        <div class="useon special" id="dz-special" role="group" aria-label=${SPECIAL_BUTTON}>
          <p class="useon-why">${SPECIAL_FIRST}</p>
          <button type="button" class="primary useon-publish" ?disabled=${this._busy}
            @click=${() => { void this._publishFromUseOn(); }}>Publish</button>
        </div>`;
    }
    const cfg = this._cfg ?? ({} as Config);
    const views = specialViewsNote(cfg);
    return html`
        <div class="useon special" id="dz-special" role="group" aria-label=${SPECIAL_BUTTON}>
          <label class="check">
            <input type="checkbox" id="dz-special-box" .checked=${specialPlaced(cfg, id)}
              aria-describedby=${views ? 'dz-special-views' : nothing}
              @change=${(e: Event) => this._toggleSpecial((e.target as HTMLInputElement).checked)}>
            <span>${SPECIAL_BOX}</span>
          </label>
          ${views ? html`<p class="note special-views" id="dz-special-views">${views}</p>` : nothing}
          <p class="note use-on-note">${USE_ON_NOTE}</p>
          <button type="button" class="done" @click=${() => { this._useOnOpen = false; this._focusAfterRender = '.special-btn'; }}>Done</button>
        </div>`;
  }

  private _useOnPanel(enabled: boolean, id: string): TemplateResult | typeof nothing {
    if (!this._useOnOpen) return nothing;
    if (!enabled) {
      return html`
        <div class="useon" id="dz-useon" role="group" aria-label="Use on">
          <p class="useon-why">${USE_ON_FIRST}</p>
          <button type="button" class="primary useon-publish" ?disabled=${this._busy}
            @click=${() => { void this._publishFromUseOn(); }}>Publish</button>
        </div>`;
    }
    const box = (c: UseOnChoice) => html`
      <label class="check" data-key=${c.key}>
        <input type="checkbox" .checked=${c.ticked}
          @change=${(e: Event) => this._toggleUse(c, (e.target as HTMLInputElement).checked)}>
        <span>${c.label}</span>
        ${c.after ? html`<span class="after" title="The card tries ${c.after} first here, for the same kinds of device">after ${c.after}</span>` : nothing}
      </label>`;
    // A design reading entities by id fits their device only: said first, and
    // that device listed first (one owner only). Nothing else is taken away.
    const tie = this._tie();
    const tied = tiedNote(tie);
    // What the card does with the published copy: only one marked `own_only`
    // is skipped on other devices, so only then is that said.
    const published = (this._cfg?.designs ?? {})[id] as { own_only?: unknown } | undefined;
    const ownOnly = !!tie.owner && published?.own_only === true;
    const ch = useOnChoices(this._cfg ?? ({} as Config), id, this._fleetNow(), this._deviceQuery, tiedTo(tie)?.device_id);
    return html`
        <div class="useon" id="dz-useon" role="group" aria-label="Use on">
          ${tied ? html`<p class="note useon-tied">${tied}</p>` : nothing}
          ${tied && ownOnly ? html`<p class="note useon-own">${USE_ON_OWN_ONLY}</p>` : nothing}
          <h4>Card</h4>
          ${box(ch.everywhere)}
          <p class="note">Every device of the kinds this design is for.</p>
          ${ch.views.length ? html`<h4>Views</h4>${ch.views.map(box)}` : nothing}
          ${ch.rooms.length ? html`<h4>Rooms</h4>${ch.rooms.map(box)}` : nothing}
          <h4>One device</h4>
          <input type="search" class="device-search" aria-label="Find a device" placeholder="Find a device"
            .value=${this._deviceQuery} @input=${(e: Event) => { this._deviceQuery = (e.target as HTMLInputElement).value; }}>
          ${repeat(ch.devices, c => c.key, box)}
          ${this._deviceQuery.trim() && !ch.devices.some(d => !d.ticked)
            ? html`<p class="note">No other device matches.</p>` : nothing}
          <p class="note use-on-note">${USE_ON_NOTE}</p>
          <button type="button" class="done" @click=${() => { this._useOnOpen = false; this._focusAfterRender = '.useon-btn'; }}>Done</button>
        </div>`;
  }

  private _renderToast(): TemplateResult | typeof nothing {
    const t = this._toast;
    if (!t) return nothing;
    return html`
      <div class="toast ${t.error ? 'error' : ''}" role=${t.error ? 'alert' : 'status'}>
        <span class="toast-text">${t.text}</span>
        <button type="button" class="quiet" aria-label="Dismiss" @click=${() => { this._toast = undefined; }}>×</button>
      </div>`;
  }

  private _renderPrompt(): TemplateResult | typeof nothing {
    const p = this._prompt;
    if (!p) return nothing;
    let title: string, body: TemplateResult, acts: TemplateResult;
    if (p.kind === 'leave' && this._display) {
      title = 'Apply your changes?';
      body = html`<p id="dz-prompt-desc">“${designName(this._design, this._id ?? '')}” has changes that are not applied to this display.</p>`;
      acts = html`
        <button type="button" class="primary save apply" ?disabled=${this._busy} @click=${() => this._leaveThen(p.then, true)}>${APPLY}</button>
        <button type="button" class="danger discard" ?disabled=${this._busy} @click=${() => this._leaveThen(p.then, false)}>Discard</button>
        <button type="button" class="cancel" ?disabled=${this._busy} @click=${() => this._closePrompt()}>Cancel</button>`;
    } else if (p.kind === 'leave') {
      title = 'Save your changes?';
      body = html`<p id="dz-prompt-desc">“${designName(this._design, this._id ?? '')}” has changes that are not saved.</p>`;
      acts = html`
        <button type="button" class="primary save" ?disabled=${this._busy} @click=${() => this._leaveThen(p.then, true)}>Save</button>
        <button type="button" class="danger discard" ?disabled=${this._busy} @click=${() => this._leaveThen(p.then, false)}>Discard</button>
        <button type="button" class="cancel" ?disabled=${this._busy} @click=${() => this._closePrompt()}>Cancel</button>`;
    } else if (p.kind === 'foreign') {
      title = `Replace “${p.name}” on this dashboard?`;
      body = html`
        <p id="dz-prompt-desc">${foreignDesignText(p.name, p.known)}</p>
        <p>Replace it with your design, or publish yours as a new design and leave it as it is.</p>`;
      acts = html`
        <button type="button" class="danger foreign-replace" ?disabled=${this._busy} @click=${() => this._answerForeign(p, 'replace')}>Replace it</button>
        <button type="button" class="primary foreign-beside" ?disabled=${this._busy} @click=${() => this._answerForeign(p, 'beside')}>Publish as a new design</button>
        <button type="button" class="cancel" ?disabled=${this._busy} @click=${() => this._closePrompt()}>Cancel</button>`;
    } else if (p.kind === 'unpublish' && p.free) {
      title = `Unpublish “${p.name}”?`;
      body = html`
        ${p.foreign ? html`<p id="dz-prompt-desc">${foreignDesignText(p.name, p.foreign === 'foreign')}</p>` : nothing}
        <p id=${p.foreign ? 'dz-prompt-more' : 'dz-prompt-desc'}>${unpublishFreeText(p.free.placed)}</p>
        <p>Your private copy is kept.</p>`;
      acts = html`
        <button type="button" class="danger confirm" @click=${() => this._confirmUnpublish(p.next)}>${p.foreign ? 'Unpublish it' : 'Unpublish'}</button>
        <button type="button" class="cancel" @click=${() => this._closePrompt()}>Cancel</button>`;
    } else if (p.kind === 'unpublish') {
      title = `Unpublish “${p.name}”?`;
      body = html`
        ${p.foreign ? html`<p id="dz-prompt-desc">${foreignDesignText(p.name, p.foreign === 'foreign')}</p>` : nothing}
        <p id=${p.foreign ? 'dz-prompt-more' : 'dz-prompt-desc'}>It is taken off this dashboard${p.places.length ? ', and out of:' : '. Nothing uses it.'}</p>
        ${p.places.length ? html`<ul>${p.places.map(s => html`<li>${s}</li>`)}</ul>` : nothing}
        <p>Those tiles go back to the normal tile. Your private copy is kept.</p>`;
      acts = html`
        <button type="button" class="danger confirm" @click=${() => this._confirmUnpublish(p.next)}>${p.foreign ? 'Unpublish it' : 'Unpublish'}</button>
        <button type="button" class="cancel" @click=${() => this._closePrompt()}>Cancel</button>`;
    } else if (p.kind === 'open') {
      title = `Open which “${p.name}”?`;
      body = html`<p id="dz-prompt-desc">Your private copy is not the same as the version on this dashboard.</p>
        <p>The dashboard's version replaces your private copy only when you next save.</p>`;
      acts = html`
        <button type="button" class="primary open-mine" @click=${() => this._openCopy('mine', p)}>Open your private copy</button>
        <button type="button" class="open-dashboard" @click=${() => this._openCopy('dashboard', p)}>Open the dashboard's version</button>
        <button type="button" class="cancel" @click=${() => this._closePrompt()}>Cancel</button>`;
    } else {
      title = `Delete “${p.name}”?`;
      body = html`<p id="dz-prompt-desc">${p.panel ? 'It is removed from your panels. A display that has its card config pasted keeps showing it.'
        : html`It is removed from your designs.${p.published ? ' The copy published on this dashboard stays until you unpublish it.' : ''}`}</p>`;
      acts = html`
        <button type="button" class="danger confirm" @click=${() => this._confirmDelete(p.id, !!p.panel)}>Delete</button>
        <button type="button" class="cancel" @click=${() => this._closePrompt()}>Cancel</button>`;
    }
    return html`
      <div class="scrim">
        <div class="prompt" role="alertdialog" aria-modal="true" aria-labelledby="dz-prompt-title" aria-describedby="dz-prompt-desc">
          <h3 id="dz-prompt-title">${title}</h3>
          ${body}
          <div class="acts">${acts}</div>
        </div>
      </div>`;
  }

  static styles = [controlStyles, designerStyles];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-designer': HddDesigner }
}
