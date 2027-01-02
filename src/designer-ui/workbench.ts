/**
 * `hdd-dz-workbench` — where a tile design is built: the parts palette, a real
 * tile to drop them on, the outline and breadcrumb that select a part, and the
 * selected part's settings (`hdd-dz-settings`).
 *
 * A colour picker being dragged sends patches marked `draft`: the tile draws
 * the draft (`_draft`), nothing is sent, and the picker's `change` sends the one
 * edit; any other patch, or `hdd-dz-draft-end` (the picker lost focus without a
 * `change`), drops the draft. The settings' swatches show the theme's colours as this tile is drawn
 * with them (`themeColours`, read from the card's computed style).
 *
 * The tile is a real `<ha-device-dashboard>` — the element the card bundle
 * already defined on the page; this bundle never imports it — made `inert`, so
 * nothing on it can be pressed and it never reaches a device. Its config is the
 * user's own narrowed to the chosen device, with the draft as that device's only
 * design (`benchConfig`). The draft is not stored anywhere by this element: the
 * only thing that leaves it is `hdd-dz-edit`.
 *
 * An inert element lets pointer events through, so a transparent overlay above
 * the card takes them and hit-tests against `card.designRects()` (viewport
 * rects, read fresh on every pointer event). The overlay also draws the
 * selection outline (every repeat of an `each` child shares a path, so it
 * outlines all of them) and the amber drop marker. A per-channel block draws
 * once per channel, so it and every part in it has a rect per repeat: each
 * repeat is a drop box of its own (`childrenIn` in drop.ts counts only the
 * parts inside the box under the pointer), and the outline covers them all.
 * The device shown is the one with the most channels when the design has
 * such a block (`pickBenchDevice`), also when its first block is added later,
 * unless the user picked the device (`benchNeedsPick`).
 *
 * Pointer: press and move 4 px to drag — a palette part (inserted) or a part of
 * the tile (moved; a press inside the selected part drags that part, so a
 * container its children cover can be moved); a press without moving selects
 * the innermost part under it. In the phone layout a finger on a palette part
 * scrolls the list, a tap adds the part, and it drags only after being held
 * still for 350 ms (`partPress`). Where it lands is
 * `dropTarget`; what the edit does is `bench-model.ts`. An edit the model
 * refuses changes nothing and its reason shows under the tile for 4 s. When the
 * chosen device lacks a reading a part needs, the card leaves the part out and
 * the line under the tile names the reading and the parts (`missingLine`).
 *
 * Under the role parts, "This device's sensors": the chosen device's own sensors
 * no role reads (`_sensors`, through the fleet cache's `sensors`), each added as
 * a value reading that entity, by every path a role value takes. A design that
 * reads one device's entities by id opens on it unless the user picked one
 * (`designTie`'s `owner`, the lookup Preview and Use on make too), says under
 * the tile whose entities it reads (`tiedNote`), and — on another device —
 * which parts read whose (`foreignSensorNote`); the card still draws them.
 * Those lines and Parts' sensor items are kept per what they were made from, so
 * a drag's pointer moves rebuild neither. Those parts go by their
 * reading in the outline, the breadcrumb, the settings and what an edit says
 * (`_names`, `entityNames`): "CPU load value added to Row".
 *
 * With no part selected the settings are the Tile settings (the design's `tile`
 * block, `hdd-dz-tile` → `updateTile`, one undo step; a colour picker's draft as
 * above). The breadcrumb's first crumb, "Tile", clears the selection to show
 * them; with nothing selected the breadcrumb is that one crumb, marked current,
 * so a crumb pressed from the keyboard keeps focus (`breadcrumb`). The
 * outline's "Tile" row still selects the tile's own column. The tile
 * is always drawn one cell wide (`benchConfig` has one column): a design wider
 * than that gets a line under the tile (`spanBenchNote`), and the preview draws
 * it across two columns (`previewConfig`).
 *
 * Keyboard (the inert card is invisible to assistive technology, so the outline
 * is the way to reach a part): the outline and the breadcrumb select; Enter or
 * Space on a palette part adds it to the selected container (after a selected
 * leaf; to the tile when nothing is selected); Delete / Backspace removes the
 * selection while focus is on an outline row, a crumb or the tile — never on a
 * button of the selected row, a part in Parts or a setting; Alt+ArrowUp / Down
 * moves it among its siblings, Alt+ArrowLeft out of its container
 * (`outdentPart`) and Alt+ArrowRight into the one beside it (`indentPart`);
 * Escape cancels a drag. The selected outline row also shows the four moves and
 * Remove as buttons (`moveButtons`, `removeButton`), for touch, and the settings
 * end with Remove part: the keys and the buttons are both `partMove` /
 * `deletePart`, so they cannot disagree, and the selection — and focus, when it
 * was in the outline — follows the part to its new path (after a remove, the
 * parent's row). A button that cannot act stays focusable (`aria-disabled`),
 * with its reason as its description; pressing it says the reason. Each edit
 * made here is said in the polite status under the tile ("Room added to Row",
 * "Moved up", "Room removed": `addedText`, `movedText`, `removedText`), where
 * refusals are said too. Ctrl+Z / Ctrl+Shift+Z reach the shell, which owns the
 * history.
 *
 * Phone layout (`narrow`, set by the shell below 700 px of its width): the tile
 * block — picker, breadcrumb, tile, the line under it — comes first and is
 * sticky; under it a tab strip (Parts · Outline · Settings · Preview) shows one
 * panel at a time. The shell owns the tab; this element reports what happened
 * (`hdd-dz-tab`) and `tabAfter` decides: a tap that selects a part on the tile,
 * or a breadcrumb, shows Settings; adding a part keeps Parts. Left / Right, Home
 * and End move between tabs (`tabByKey`); Alt+Arrow is never the strip's, so it
 * still moves the selected part. Over the strip, a handle (a button the
 * strip's width) hides the panels and shows them again: a tap, Enter or Space,
 * or a drag of 24 px down or up (`handleGesture`; the shell's `sheetAfter`
 * decides, as for the tab). Collapsed (`collapsed`), the tile block fills the
 * room above the strip; a tab pressed opens the panels on it, a tile tap
 * still picks Settings without opening them, and focus in a panel as it
 * collapses goes to the handle. When a settings field takes focus and the
 * on-screen keyboard opens (a `visualViewport` resize), the field is scrolled
 * into view, between the sticky tile and the keyboard (`fieldScrollDelta`).
 *
 * Layout view ("Show layout", beside the device picker; on unless this browser
 * remembers it off): the card draws `layoutDraft(design)`, spaced out with a
 * stand-in at the end of every container, and the overlay draws `layoutMarks` —
 * an outline and a label per container, and a "+" slot button where the next
 * part can go. The stand-ins are never parts: not hit, not selected, not drop
 * boxes. A chosen slot (`_slot`) takes palette adds and moves on after each;
 * selecting a part, Escape, the switch going off or any other change to the
 * design lets it go, and a palette part it refuses is `aria-disabled` and says why.
 * During any drag the marks show, the switch off or not, and containers that
 * cannot take the part are dimmed. Nothing spaced leaves this element: edits are
 * made from `design`.
 *
 * Properties: `design`, `hass`, `config` (the designer's working copy),
 * `profiles` (the kinds the design is for), `narrow`, `tab`, `collapsed`. Events (bubbling,
 * composed): `hdd-dz-edit` — `detail: { design }`, the whole design after one
 * edit; `hdd-dz-tab` — `detail: { event }`, a `TabEvent`.
 *
 * May import pure modules only; never the card, the editor, tiles or the detail
 * sheet.
 */
import { LitElement, html, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import type { HomeAssistant } from 'custom-card-helpers';
import type { DesignNode, DesignTile, DesignToken, DeviceProfile, HADevice, HADeviceDashboardConfig, InfoKey, TileDesign } from '../types';
import type { States } from '../channels';
import { CANVAS_COLUMNS } from '../designer/validate';
import { compiledFor } from '../designer/compile';
import { resolveRoles } from '../designer/roles';
import { nodeAt, updateNode, updateTile, type EditResult } from './model';
import {
  entityNames, entityOwners, namedSensorText, paletteFor, paletteNote, sensorItems, sensorRows, sensorRowsRefusal, sensorRowsRoom, sensorsAddedText,
  type AvailableRoles, type DeviceSensor, type PaletteItem,
} from './palette';
import { benchNeedsPick, pickBenchDevice } from './preview-pick';
import { createFleetCache, roomLabel } from './shell-model';
import { PANEL_TAG, cardDefined, newCardSync, syncCard } from './card-host';
import { themeColours } from './colour';
import { dropTarget, withinPath, type DropBox, type DropResult, type Rect } from './drop';
import {
  FREE_BENCH_ID, addedText, axisOf, benchConfig, benchConfigFree, designErrorText, isFree, sameApartFromOwnOnly, containerName, designTie, fixedEntities, foreignSensorNote, tiedNote, type DesignTie, type EntityNames, boxesFor, breadcrumb, crumbsOf, deletePart, draftHasStandIns, hasEach, insertPart, insideEach, isContainer, isSlotStandIn, LAYOUT_GAP_NARROW, LAYOUT_PAD_NARROW, layoutDraft,
  layoutMarks, missingLine, moveButtons, movePart, movedText, nodeLabel, outlineOf, parentOf, rowSplit, indexOf, partMove, readLayoutView, readSensorDeviceName, readSensorName, removeButton, removedText,
  ownOnlyChoice, ownOnlyEdit, sameDesign, setDirection, slotAfterAdd, slotRefusal, slotStillThere, spanBenchNote, spanColumns, targetRect, writeLayoutView, writeSensorDeviceName, writeSensorName,
  type Direction, type LayoutMark, type LayoutSlot, type MoveButton, type MoveDir,
} from './bench-model';
import {
  DRAG_START, HOLD_MS, tabsFor, fieldScrollDelta, handleGesture, panelShown, paletteClickAdds, partPress, pressAfterMove, pressBlocksScroll, pressNeedsHold, pressRelease, tabByKey,
  type DzTab, type PressState, type TabEvent,
} from './phone-tabs';
import {
  CORNERS, FULL, boxOf, canvasDelete, canvasMove, canvasMoveButtons, canvasOutline, canvasPartMove, canvasRemoveButton, cellAt, cornerCell, dropPlace,
  firstFree, fits, grabOffset, isCanvas, movePartTo, movedToText, onCanvas, placePart, readingOrder, resizeBy, resizeFrom, resizePart, placeSensorParts, sizeOf, sizedText,
  HANDLE_HIT, HANDLE_HIT_COARSE, handleHitBox, pairSize, canvasRowLimit, fitAt, fitFree, fittedText, minSizeOf,
  type At, type CanvasDir, type CanvasMoveButton, type Corner,
} from './canvas-model';
import {
  BACK_LABEL, FIND_LABEL, FIND_PLACEHOLDER, FROM_HEADING, NOTHING_HERE, NOT_ON_DEVICE, NO_MATCH, READINGS_HEADING, SWITCHES_HEADING, WITH_DEVICE, WITH_DEVICE_WHY,
  BUTTONS_HEADING, SLIDERS_HEADING, THERMOSTATS_HEADING, controlItems,
  captionText, createRegistryCache, type RegistryHass, fromDeviceItems, looseShown, matchDevices, readsListFor, type Addable, type AddableEntity,
} from './from-device';
import { INFO_GROUPS, infoItems, infoRoomNames } from './house-info-parts';
import {
  PANEL_CONTROLS_HEADING, PANEL_PRESS_DOMAINS, isPanel, panelBenchConfig, panelFromItems, panelPaletteItems, panelPaletteNote, panelPicks,
  panelReads, panelRooms, panelScale, rowsOf, scaleText, screenMissing, screenOf, screenText, withScreen, type RoomRegistry,
} from './panel-model';
import {
  KIND_WORDS, LIST_KINDS, REPEAT_SIZE, addBlank, kindEntities, addUse, blankLabel, readsPatch, removeUse, renameUse, repeatPart, roomFill, type Use,
  addPage, fillOpeners, pageNames, pageRemovedText, pageTitle, pageView, removePage, renamePageTitle,
} from './panel-blanks';
import type { BlankKind } from '../types';
import type { PanelScreen } from '../types';
import { controlStyles, workbenchStyles } from './styles';

type Config = HADeviceDashboardConfig;

/** The line under a panel with blanks and no use to fill them. */
export const BLANKS_EMPTY = 'Blanks are empty. Make a use to fill them.';

interface Drag {
  kind: 'new' | 'move';
  item?: PaletteItem;
  from?: string;
  label: string;
  pointerId: number;
  el: Element;
  x0: number;
  y0: number;
  active: boolean;
  /** 'mouse', 'pen' or 'touch'. */
  pointerType: string;
  /** When it went down (`performance.now()`). */
  t0: number;
  /** A palette press that had to hold (`pressNeedsHold`) and has. */
  held: boolean;
  /** How far it is from where it went down, at the last move. */
  moved: number;
  /** A part on a canvas: the cell it was picked up by, counted from its own top
   *  left, taken when it was pressed (`grabOffset`), so a scroll during the
   *  drag does not shift it. */
  grab?: { dx: number; dy: number };
}
/** How long a refusal (or what an edit did) stays under the tile. */
const REFUSAL_MS = 4000;
/** Two Reads lists naming the same entities by the same names, in one order. */
/** What a panel part's Reads reads of `states`: the ids and names of what a
 *  Button, Switch, Stepper or Slider can read (`PANEL_PRESS_DOMAINS`), and with
 *  `slider` what each light or fan can set. Built without a sort. */
function pressKey(states: Record<string, { attributes?: Record<string, unknown> }> | undefined, slider: boolean): string {
  let key = '';
  for (const id of Object.keys(states ?? {})) {
    const d = id.substring(0, id.indexOf('.'));
    if (!PANEL_PRESS_DOMAINS.includes(d)) continue;
    const a = states![id]?.attributes;
    key += id + '\u0001' + String(a?.friendly_name ?? '');
    if (slider && (d === 'light' || d === 'fan')) {
      key += '\u0001' + JSON.stringify([a?.supported_color_modes, a?.supported_features, a?.percentage_step, a?.effect_list, a?.min_color_temp_kelvin, a?.max_color_temp_kelvin]);
    }
    key += '\u0002';
  }
  return key;
}
/** A panel's Settings lists no rooms (it has no House info): one empty list. */
const NO_ROOMS: string[] = [];
const sameSensors = (a: readonly DeviceSensor[], b: readonly DeviceSensor[]): boolean =>
  a.length === b.length && a.every((e, i) => e.entityId === b[i].entityId && e.label === b[i].label);
/** The least height a panel gets on a phone, however crowded its block. */
const PANEL_MIN_ROOM = 48;
/** The reason a move button gives when the move would change nothing. */
const NO_CHANGE = 'That move would change nothing.';

/** A row's or crumb's text, with `hover` (a part's entity id) as the tooltip of
 *  a span holding it, not of the button: a button's own `title` is read out as
 *  its description after its name, and the id is only for the eye. */
const hoverText = (text: string, hover: string | undefined): TemplateResult | string =>
  (hover ? html`<span title=${hover}>${text}</span>` : text);

/** Why Add in "Add several sensors" does nothing: no sensor is ticked. */
const ROWS_NONE = 'Tick at least one sensor to add.';

/** A part's tooltip in Parts; a sensor's has its entity id on the line above. */
const PART_TITLE = 'Drag onto the tile, or press Enter to add it';
type RemoveButton = NonNullable<ReturnType<typeof removeButton>>;
/** A move: among siblings, out or in (`MoveDir`), or one cell on a canvas. */
type AnyDir = MoveDir | CanvasDir;
/** Where a drag over a canvas design would land: into a container that sits
 *  on it (the ordered drop, `dropTarget`), or at cells of the canvas itself —
 *  `rect` the cells' box (viewport), `reason` why it cannot go there. */
/** Where a part added without a pointer goes: a gap, a canvas place, or why neither. */
type AddPlace = { parent: string; index: number } | { at: At } | { refused: string };
type CanvasTarget = { kind: 'into'; target: DropResult } | { kind: 'cell'; at: At; rect: Rect; reason?: string };

/** A corner handle being dragged: the part, the corner, its place when the
 *  drag began, the last place that fits (what is drawn, and what the release
 *  commits), and the pointer's distance from the corner as it was pressed, so
 *  the corner — not the finger — follows the cells. */
interface Resizing {
  path: string;
  corner: Corner;
  start: At;
  last: At;
  pointerId: number;
  el: Element;
  dx: number;
  dy: number;
  /** The reason last said for a refused size, so it is said once, not per move. */
  said?: string;
}

/** Whether a plain or Shift arrow key moves or sizes the selected canvas part
 *  from where focus is: the tile, or the selected part's own outline row — not
 *  a move button, a field, a slider or the tab strip, whose arrows are theirs. */
function arrowKeyHere(t: HTMLElement | undefined): boolean {
  if (!t) return false;
  if (t.classList.contains('overlay')) return true;
  return t.matches('.outline [data-path]') && t.getAttribute('aria-current') === 'true';
}

/** Whether Delete / Backspace removes the selected part from where focus is:
 *  the outline's rows, the breadcrumb or the tile — not a move or Remove button,
 *  a part in Parts, a tab or anything in the settings. */
function deleteKeyHere(t: HTMLElement | undefined): boolean {
  if (!t) return false;
  if (t.classList.contains('overlay')) return true;
  return !!t.closest('.outline, .crumbs') && !t.closest('.moves');
}

/** The coalescing window of the card's sensor-only renders, plus a margin. */
const SENSOR_SETTLE_MS = 2200;

/** A free tile's roles: none, since it belongs to no device. */
const NO_ROLES: AvailableRoles = Object.freeze({ device: [], channel: [], maxChannels: 0 }) as AvailableRoles;
/** Add from a device before a device is chosen. */
/** On a free tile Settings reads the states only for these parts (what a
 *  button, slider or stepper can do), so a push redraws nothing else there. */
const CONTROL_TYPES: ReadonlySet<string> = new Set(['button', 'slider', 'stepper']);
const NO_ADDABLE: Addable = Object.freeze({ readings: [], switches: [], buttons: [], thermostats: [], sliders: [] }) as unknown as Addable;

const GROUPS: ReadonlyArray<{ id: PaletteItem['group']; label: string }> = [
  { id: 'layout', label: 'Layout' }, { id: 'show', label: 'Show' }, { id: 'control', label: 'Control' },
];

/** Alt + an arrow key: up and down among the siblings, left out of the
 *  container, right into the one beside it. */
const ARROW_MOVES = new Map<string, MoveDir>([['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'out'], ['ArrowRight', 'in']]);
/** …and for a part placed on a canvas, one cell each way. */
const ARROW_CELLS = new Map<string, CanvasDir>([['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right']]);

/** The nearest ancestor that scrolls vertically, through shadow roots. */
function scrollParent(el: Element): HTMLElement | null {
  let n: Node | null = el;
  while (n) {
    const next: Node | null = (n as Element).assignedSlot ?? n.parentNode ?? null;
    n = next instanceof ShadowRoot ? next.host : next;
    if (n instanceof HTMLElement) {
      const oy = getComputedStyle(n).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
  }
  return null;
}

const contains = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** A chosen add-here slot: the container, the gap, and the design object it was
 *  chosen on (or that its last add made). Any other design arriving — undo,
 *  redo, a remove, a move, a setting — lets it go: a path alone can name a
 *  different container after an undo. */
interface ChosenSlot { parent: string; index: number; on: TileDesign }

/** This browser's storage, or none where it cannot be reached. */
function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

/** The least size, px, of an add-here slot's button, on every screen: a 40 px
 *  slot on a phone covered the parts beside it and the slots next to it. */
const SLOT_MIN = 24;

/** Two maps with the same keys, in the same order, each with the same value. */
function sameEntries<K, V>(a: ReadonlyMap<K, V>, b: ReadonlyMap<K, V>): boolean {
  if (a.size !== b.size) return false;
  const bi = [...b];
  return [...a].every(([k, v], i) => bi[i][0] === k && bi[i][1] === v);
}

export class HddDzWorkbench extends LitElement {
  @property({ attribute: false }) design?: TileDesign;
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) config?: Config;
  @property({ attribute: false }) profiles: DeviceProfile[] = [];
  /** The phone layout: the shell's width is under 700 px. */
  @property({ type: Boolean, reflect: true }) narrow = false;
  /** The phone layout's tab (the shell's state). */
  @property({ attribute: false }) tab: DzTab = 'parts';
  /** A panel's uses (the shell's, as its history holds them), and the one shown. */
  @property({ attribute: false }) uses: Use[] = [];
  @property({ attribute: false }) useIndex = -1;
  /** A display's own panel (the panel card's Design panel): its one use is
   *  fixed — shown by name, with no New use, Rename or Delete. */
  @property({ attribute: false }) fixedUse = false;
  /** A panel's page drawn and edited (`''` the main one; the shell's). On a
   *  page `design` is that page's view (`pageView`): its root is the page's, so
   *  every edit, path and outline here is the same as on the main page, and
   *  the shell turns each edit back into the whole design. */
  @property({ attribute: false }) page = '';
  /** Shown as's open form: a new use, a rename of the shown one, or its delete asked. */
  @state() private _useForm?: 'new' | 'rename' | 'delete';
  /** Repeating block pressed with no single list blank to repeat: what to ask. */
  @state() private _repeatAsk?: 'make' | 'which';
  /** Phone layout: the panels are hidden under the handle (the shell's `sheetAfter`). */
  @property({ type: Boolean, reflect: true }) collapsed = false;

  @state() private _deviceId = '';
  /** The user chose `_deviceId` in the picker (`benchNeedsPick`). */
  private _userPicked = false;
  /** The device design's device and pick while a free design is open. */
  private _beforeFree?: { id: string; picked: boolean };
  /** Whether the design had a Per channel block at the last update. */
  private _perChannel = false;
  /** The phone layout's hold on a palette part (`HOLD_MS`). */
  private _holdTimer?: ReturnType<typeof setTimeout>;
  @state() private _selected?: string;
  /** Drawn nodes, relative to the overlay. */
  @state() private _rects: Array<{ path: string; rect: Rect }> = [];
  @state() private _drawn = false;
  @state() private _settled = false;
  @state() private _drag?: Drag;
  @state() private _marker?: Rect;
  /** A drag over a canvas: the cells the part would take (overlay coordinates),
   *  and whether it is refused there. */
  @state() private _cellMarker?: { rect: Rect; refused: boolean };
  /** A corner handle being dragged (`Resizing`). */
  @state() private _resizing?: Resizing;
  @state() private _overSelf = false;
  @state() private _ghost?: { x: number; y: number };
  @state() private _refusal = '';
  /** `_refusal` is what an edit did, not a refusal: drawn quieter. */
  @state() private _said = false;
  /** A colour picker's value while it is dragged: drawn on the tile, never sent
   *  as an edit, so it is not an undo step. Dropped when the design or the
   *  selection changes, on any other patch and when the picker loses focus
   *  (`hdd-dz-draft-end`), and replaced by the one edit its `change` makes. */
  @state() private _draft?: TileDesign;
  /** Each theme colour as the tile is drawn with it, for the colour swatches. */
  @state() private _theme: Partial<Record<DesignToken, string>> = {};
  /** The layout view's switch ("Show layout"), remembered in this browser. */
  @state() private _layout = readLayoutView(browserStorage());
  /** Parts' "Add with name": a sensor tapped or dragged from "This device's
   *  sensors" comes with its name. Remembered in this browser (`readSensorName`),
   *  off when nothing is. */
  @state() private _withName = readSensorName(browserStorage());
  /** On a free tile, whether a caption added from a device starts with the
   *  device's name ("Include device name"; `readSensorDeviceName`). */
  @state() private _withDevice = readSensorDeviceName(browserStorage());
  /** On a free tile, the device chosen in Add from a device (`id` null: the
   *  entities on no device), and the search typed. Both outlive an edit, a
   *  state push and a resize; another design (or a design becoming or ceasing
   *  to be free) starts them again. */
  @state() private _from?: { id: string | null };
  @state() private _find = '';
  /** The reason under Include device name, said when it is pressed while Add
   *  with name is off. */
  @state() private _withDeviceWhy = '';
  /** The add-here slot a palette tap adds at, while one is chosen. */
  @state() private _slot?: ChosenSlot;
  /** A panel: the scale it is drawn at to fit the middle column (`panelScale`), and
   *  the 100 % switch, which draws it at its screen's pixels and scrolls. */
  @state() private _fit = 1;
  @state() private _full = false;
  /** The overlay's own area, from its corner: the slots are kept inside it. */
  @state() private _tileBox?: Rect;
  /** "Add several sensors" is open, the sensors ticked in it (by entity id), and
   *  why its Add was refused (said in the dialog). */
  @state() private _rowsOpen = false;
  @state() private _rowsTicked: ReadonlySet<string> = new Set();
  @state() private _rowsWhy = '';
  /** Each reason set counts one, so a reason given again is said again. */
  private _rowsWhyN = 0;
  /** The design and device the dialog was opened on: either changing closes it. */
  private _rowsOn?: { design: TileDesign | undefined; device: string };
  /** Focus "Add several…" again once the dialog has closed (or, when it is gone,
   *  the first sensor part, else the first part in Parts). */
  private _focusSeveral = false;
  /** The spaced-out copy the card draws, for the design it was made from. */
  private _spaced?: { from: TileDesign; narrow: boolean; out: TileDesign };
  /** The layout view's marks, for the design and rects they were made from. */
  private _marks?: { design: TileDesign; rects: unknown; tile: unknown; out: { marks: LayoutMark[]; slots: LayoutSlot[] } };
  /** Why each palette part cannot go at the chosen slot, for the design and slot. */
  private _slotWhy?: { design: TileDesign; slot: ChosenSlot; why: Map<string, string | undefined> };
  /** The containers a dragged part cannot go into, for the design and drag. */
  private _dragRefuses?: { design: TileDesign; key: unknown; paths: Set<string> };

  /** The inert card the tile is drawn on (`syncCard`). */
  private _cs = newCardSync();
  private _refusalTimer?: ReturnType<typeof setTimeout>;
  private _refusals = 0;
  private _settleTimer?: ReturnType<typeof setTimeout>;
  private _resize?: ResizeObserver;
  private _observed?: Element;
  /** The phone layout's sticky tile block, measured for `--dz-stage-h`. */
  private _stageWatch?: ResizeObserver;
  private _stageObserved?: Element;
  private _suppressClick = false;
  /** The last design sent with `hdd-dz-edit`. */
  private _lastSent?: TileDesign;
  /** When this design comes back, focus the selection's outline row. */
  private _focusSelection?: TileDesign;
  /** …or, after one of its move buttons was pressed, that button again (the row
   *  when the button is now disabled), so the next press moves the part on. */
  private _focusDir?: AnyDir;
  /** The selected row's move and Remove buttons, for the design and path they were made for. */
  private _moves?: { design: TileDesign; path: string; names: EntityNames; buttons: Array<MoveButton | CanvasMoveButton>; remove?: RemoveButton };
  /** The innermost part under the last press on the tile. */
  private _pressHit?: string;

  /** After an arrow key in the tab strip, focus this tab once it is chosen. */
  private _focusTab?: DzTab;
  /** Focus was in a panel as it collapsed: put it on the handle once drawn. */
  private _focusHandle = false;
  /** A press on the handle: where it started, the furthest it went. */
  private _handlePress?: { id: number; x0: number; y0: number; far: number };
  /** The click after a handle drag is not a tap (`paletteClickAdds`). */
  private _handleDragged = false;
  /** The settings field that has focus, scrolled into view when the keyboard opens. */
  private _field?: HTMLElement;

  /** Discovery and roles, worked out once per change that can alter them, not per `hass` push. */
  private _fc = createFleetCache();
  private _kindDevices: HADevice[] = [];
  private _roles: AvailableRoles = { device: [], channel: [], maxChannels: 0 };
  /** The chosen device's own sensors no role reads ("This device's sensors"). */
  private _sensors: DeviceSensor[] = [];
  /** What each entity the design reads is called ("CPU load"), for the outline,
   *  the breadcrumb, the settings and the announcements; and who owns each. */
  private _names: EntityNames = new Map();
  private _owners: ReadonlyMap<string, HADevice> = new Map();
  /** Who the design's fixed entities belong to (`designTie`, over every
   *  discovered device, as Preview and Use on ask). */
  private _tie: DesignTie<HADevice> = designTie(undefined, new Map());
  private _ownChoice?: { tie: DesignTie<HADevice>; v: ReturnType<typeof ownOnlyChoice> };
  private _namesKey?: unknown[];
  /** The tied and foreign lines, for what they were made from (not per pointer move). */
  private _tiedMemo?: { key: unknown[]; v: { tied?: string; foreign?: string } };
  /** Parts items for `_sensors`, made again only when that list is another object. */
  private _sensorMemo?: { src: DeviceSensor[]; withName: boolean; items: PaletteItem[] };
  /** House info's Parts items (`infoItems`), the same objects while Add with name is. */
  private _infoMemo?: { withName: boolean; items: PaletteItem[] };
  /** The rooms the card's devices are in (`infoRoomNames`), for an info part's Room. */
  private _roomsMemo?: { devices: HADevice[]; rooms: string[] };
  /** The workbench device's entity ids, for Reads (its own reading named, not by id). */
  private _ownMemo?: { device?: HADevice; ids: ReadonlySet<string> };
  /** Every device and entity Home Assistant has, for a free tile's Add from a
   *  device and its Reads (`createRegistryCache`: kept per registry). */
  private _rc = createRegistryCache();
  /** …and on a panel, whose Add from a device also lists what its controls
   *  press (`PANEL_PRESS_DOMAINS`). */
  private _rcPanel = createRegistryCache(PANEL_PRESS_DOMAINS);
  /** The middle column, watched on a panel for the scale it is drawn at. */
  private _panelWatch?: ResizeObserver;
  private _panelObserved?: Element;
  /** Parts for a panel, for the states they were picked from. */
  private _panelParts?: { states: unknown; items: PaletteItem[]; note?: string };
  /** A panel part's Reads, for the states and type it was made from. */
  private _panelReadsMemo?: { states: unknown; key: string; type: string; of?: string; current?: string; list: DeviceSensor[] };
  /** Add from a device's parts, for the lists and boxes they were made from. */
  private _fromMemo?: { src: Addable; withName: boolean; withDevice: boolean; name?: string; readings: PaletteItem[]; switches: PaletteItem[];
    buttons: PaletteItem[]; sliders: PaletteItem[]; thermostats: PaletteItem[]; rows: DeviceSensor[] };
  /** Settings' Reads on a free tile, for the list it was made from. */
  private _freeReadsMemo?: { list: DeviceSensor[]; own: ReadonlySet<string> };
  /** The device row to focus after "← All devices" (or the search field). */
  private _focusFrom?: string | null;
  /** Focus "← All devices" once a device is chosen. */
  private _focusBack = false;
  /** The device list the owner was last looked for in. */
  private _ownerKey?: HADevice[];
  /** The line under the tile about parts the device cannot draw, for what it was made from. */
  private _missing?: { key: unknown[]; line: string };

  connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('lostpointercapture', this._onDocLostCapture, true);
    (window.visualViewport ?? window).addEventListener('resize', this._onViewportResize);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('lostpointercapture', this._onDocLostCapture, true);
    this._resizing = undefined;
    (window.visualViewport ?? window).removeEventListener('resize', this._onViewportResize);
    clearTimeout(this._refusalTimer);
    clearTimeout(this._settleTimer);
    clearTimeout(this._holdTimer);
    this._resize?.disconnect();
    this._resize = undefined;
    this._observed = undefined;
    this._stageWatch?.disconnect();
    this._stageWatch = undefined;
    this._stageObserved = undefined;
    this._panelWatch?.disconnect();
    this._panelWatch = undefined;
    this._panelObserved = undefined;
  }

  // ── data ────────────────────────────────────────────────────────────────

  /** The devices of the design's kinds and the roles they have. The cache
   *  discovers again only when a registry, the config or the kinds change; the
   *  roles read the states, and keep their identity while they are the same. */
  private _fleetNow(): void {
    // A free tile belongs to no device: none to draw on, no roles to offer.
    if (this._free) { this._kindDevices = []; this._roles = NO_ROLES; return; }
    this._kindDevices = this._fc.ofKinds(this.hass, this.config, this.profiles ?? []);
    this._roles = this._fc.roles(this.hass, this.config, this.profiles ?? []);
  }

  /** The open design is a free tile (`isFree`): drawn in the card's Special
   *  tiles, on no device. */
  private get _free(): boolean {
    return isFree(this.design);
  }

  /** The design is a canvas: parts are placed on cells (`canvas-model.ts`). */
  private get _canvas(): boolean {
    return isCanvas(this.design);
  }

  /** The open design is a panel (`isPanel`): drawn on the panel card, its
   *  rows the screen's. It is free too (`isFree`). */
  private get _panel(): boolean {
    return isPanel(this.design);
  }

  /** A panel's rows, which share its height (non-square cells); undefined on a
   *  tile's canvas, whose cells are square. */
  private get _rows(): number | undefined {
    return this._panel ? rowsOf(this.design!) : undefined;
  }

  /** Every device and entity Home Assistant has: a panel's own cache. */
  private get _reg() {
    return this._panel ? this._rcPanel : this._rc;
  }

  /** The id the drawn parts carry: the panel card's `panel`, else the device's. */
  private get _rectId(): string {
    return this._panel ? 'panel' : this._deviceId;
  }

  /** The selection, when it is still a part of the design. */
  private get _sel(): string | undefined {
    return this.design && this._selected && nodeAt(this.design, this._selected) ? this._selected : undefined;
  }

  protected willUpdate(changed: PropertyValues): void {
    // Collapsing hides the panels; focus inside one (or in the shell's preview)
    // goes to the handle rather than to nowhere. Opening does not move it.
    if (changed.has('collapsed') && this.collapsed && this.narrow && this._focusInPanel()) this._focusHandle = true;
    if (changed.has('hass') || changed.has('config') || changed.has('profiles')
      || (changed.has('design') && isFree(changed.get('design')) !== this._free)) this._fleetNow();
    // Another page: nothing on it is selected, and no slot is chosen there.
    if (changed.has('page') && changed.get('page') !== undefined) { this._selected = undefined; this._slot = undefined; }
    if (changed.has('design') || changed.has('_selected')) this._draft = undefined;
    // A resize belongs to the design and the part it began on: an undo, a redo or
    // another selection mid-drag ends it, and its release then commits nothing.
    if (this._resizing && (changed.has('design') || changed.has('_selected'))) this._endResize();
    // A drag does too: its paths are the design's it began on, so an undo or a
    // redo mid-drag ends it, and its release then does nothing (a part pressed
    // in Parts is not added by the click that follows). The shell handing an
    // edit back with only `own_only` changed is the same design.
    if (this._drag && changed.has('design') && !sameApartFromOwnOnly(changed.get('design'), this.design)) {
      if (this._drag.kind === 'new') this._suppressClick = true;
      this._endDrag();
    }
    // A chosen slot holds only on the design it was chosen on, or its own add's.
    // The shell may hand an edit back with `own_only` set or removed (`withOwnOnly`):
    // that is the same edit, so the slot moves onto it.
    if (this._slot && changed.has('design') && this._slot.on !== this.design) {
      if (this.design && sameApartFromOwnOnly(this._slot.on, this.design)) this._slot = { ...this._slot, on: this.design };
      else this._slot = undefined;
    }
    // A design with a per-channel block shows on the device with the most
    // channels, so its repeats show — also when its first block is added later;
    // the user's own pick is never changed while that device is there.
    const each = hasEach(this.design);
    // A free tile's one tile is the card's first special tile (`benchConfigFree`).
    // The device a device design was on, and whether the user chose it, are kept
    // across a free design opened in between, as across any other design.
    if (this._free) {
      if (this._deviceId !== FREE_BENCH_ID) {
        this._beforeFree = { id: this._deviceId, picked: this._userPicked };
        this._deviceId = FREE_BENCH_ID; this._userPicked = false; this._settled = false;
      }
    } else if (this._deviceId === FREE_BENCH_ID) {
      this._deviceId = this._beforeFree?.id ?? ''; this._userPicked = this._beforeFree?.picked ?? false;
      this._beforeFree = undefined; this._settled = false;
    }
    const inList = this._kindDevices.some(d => d.device_id === this._deviceId);
    if (!this._free && benchNeedsPick({ inList, userPicked: this._userPicked, perChannelBefore: this._perChannel, perChannelNow: each })) {
      const pick = pickBenchDevice(this._kindDevices, (this.hass?.states ?? {}) as States, each);
      if (!inList) this._userPicked = false;
      if ((pick?.device_id ?? '') !== this._deviceId) { this._deviceId = pick?.device_id ?? ''; this._settled = false; }
    }
    this._perChannel = each;
    this._entityNamesNow();
    // A design that reads one device's own entities by id opens on that device
    // when it is one of the design's kinds, unless the user picked one; a pick
    // is never changed. Two or more owners move nothing.
    if (!this._free && !this._userPicked && (changed.has('design') || this._ownerKey !== this._kindDevices)) {
      this._ownerKey = this._kindDevices;
      const owner = this._tie.owner;
      if (owner && owner.device_id !== this._deviceId && this._kindDevices.some(d => d.device_id === owner.device_id)) {
        this._deviceId = owner.device_id; this._settled = false;
      }
    }
    const device = this._kindDevices.find(d => d.device_id === this._deviceId);
    this._sensors = this._fc.sensors(this.hass, this.config, device);
    // Add from a device starts again when the design becomes or stops being free.
    if (changed.has('design') && (isFree(changed.get('design')) !== this._free || isPanel(changed.get('design')) !== this._panel)) {
      this._from = undefined; this._find = ''; this._withDeviceWhy = '';
    }
    // A chosen device that has gone from Home Assistant: back to the list.
    if (this._free && this._from?.id && !this._reg.deviceName(this.hass, this._from.id)) this._from = undefined;
    // "Add several…" belongs to the list, the design and the device it was
    // opened on: the button gone (fewer than two sensors), another design (an
    // undo, a new one) or another device closes it.
    if (this._rowsOpen && (this._rowsList().length < 2 || this.design !== this._rowsOn?.design || this._rowsDevice() !== this._rowsOn?.device)) this._closeRows();
  }

  /** The names and owners of the entities the design reads, worked out again
   *  when the design, the states or the registries change. */
  private _entityNamesNow(): void {
    // A free tile names entities from the registries alone: no discovery asked.
    const all = this._free ? undefined : this._fc.devices(this.hass, this.config);
    const reg = this.hass as unknown as RegistryHass | undefined;
    const key = [this.design, this.hass?.states, all, reg?.entities, reg?.devices];
    if (this._namesKey && this._namesKey.every((v, i) => v === key[i])) return;
    this._namesKey = key;
    const ids = fixedEntities(this.design);
    if (this._free) {
      // A free tile reads entities of any device, the card's discovery or not:
      // named as Add from a device names them. It is tied to no device.
      const names = ids.length ? this._reg.names(this.hass, ids) : new Map<string, string>();
      if (!sameEntries(names, this._names)) this._names = names;
      if (this._owners.size) this._owners = new Map();
      this._tie = designTie(this.design, this._owners);
      return;
    }
    // Kept as the same objects while equal, so a state push changes nothing
    // that is keyed on them (the move buttons, the settings, the notes).
    const names = ids.length ? entityNames(ids, this.hass as unknown as { states: States }, all ?? []) : new Map<string, string>();
    if (!sameEntries(names, this._names)) this._names = names;
    const owners = ids.length ? entityOwners(ids, all ?? []) : new Map<string, HADevice>();
    if (!sameEntries(owners, this._owners)) this._owners = owners;
    this._tie = designTie(this.design, this._owners);
  }

  /** The names for `design`, which may read an entity the open design does not
   *  yet (the design an add just made). */
  private _namesFor(design: TileDesign): EntityNames {
    const ids = fixedEntities(design);
    if (ids.every(id => this._names.has(id))) return this._names;
    if (this._free) return this._reg.names(this.hass, ids);
    return entityNames(ids, this.hass as unknown as { states: States }, this._fc.devices(this.hass, this.config));
  }

  /** What an add says: "Room added to Row", "CPU load value added to Row". */
  private _added = (d: TileDesign, p: string | undefined): string => (p ? addedText(d, p, this._namesFor(d)) : 'Part added');

  protected updated(): void {
    void this._syncCard();
    // The picker shows the chosen device even after the user picked another
    // option once (a picked option is "dirty": its `selected` attribute no
    // longer decides).
    const picker = this.renderRoot.querySelector<HTMLSelectElement>('#dz-device');
    if (picker && picker.dataset.value && picker.value !== picker.dataset.value) picker.value = picker.dataset.value;
    // Once the shell has handed the edited design back.
    if (this._focusSelection && (this._focusSelection === this.design || sameApartFromOwnOnly(this._focusSelection, this.design))) {
      this._focusSelection = undefined;
      const sel = this._sel ?? 'root';
      const dir = this._focusDir;
      this._focusDir = undefined;
      const btn = dir ? this.renderRoot.querySelector<HTMLButtonElement>(`.outline .moves [data-dir="${dir}"]`) : null;
      if (btn && btn.getAttribute('aria-disabled') !== 'true') btn.focus();
      else [...this.renderRoot.querySelectorAll<HTMLElement>('.outline [data-path]')].find(b => b.dataset.path === sel)?.focus();
    }
    // "Add several sensors": a native modal dialog, above the designer's own.
    const rows = this.renderRoot.querySelector<HTMLDialogElement>('dialog.sensor-rows');
    if (rows && this._rowsOpen && !rows.open) {
      try { rows.showModal(); } catch { rows.setAttribute('open', ''); }
      rows.querySelector<HTMLElement>('.rows-list input')?.focus();
    } else if (rows && !this._rowsOpen && rows.open) rows.close();
    if (this._focusSeveral) {
      this._focusSeveral = false;
      (this.renderRoot.querySelector<HTMLElement>('.sensors-several') ?? this.renderRoot.querySelector<HTMLElement>('.palette .sensors .part')
        ?? this.renderRoot.querySelector<HTMLElement>('.palette .part'))?.focus();
    }
    // Add from a device: focus on "← All devices" once a device is chosen, and
    // back on the device row (or the search) after it.
    if (this._focusBack) {
      this._focusBack = false;
      this.renderRoot.querySelector<HTMLElement>('.from-back')?.focus();
    }
    if (this._focusFrom !== undefined) {
      const id = this._focusFrom;
      this._focusFrom = undefined;
      ([...this.renderRoot.querySelectorAll<HTMLElement>('.from-devices .from-device')].find(b => b.dataset.from === (id ?? ''))
        ?? this.renderRoot.querySelector<HTMLElement>('#dz-find'))?.focus();
    }
    if (this._focusHandle) {
      this._focusHandle = false;
      this.renderRoot.querySelector<HTMLElement>('.sheet-handle')?.focus();
    }
    if (this._focusTab && this._focusTab === this.tab) {
      this.renderRoot.querySelector<HTMLElement>(`[role="tab"][data-tab="${this._focusTab}"]`)?.focus();
      this._focusTab = undefined;
    }
    const wrap = this.renderRoot.querySelector('.tile-wrap') ?? undefined;
    if (wrap !== this._observed) {
      this._resize ??= new ResizeObserver(() => this._refreshRects());
      if (this._observed) this._resize.unobserve(this._observed);
      if (wrap) this._resize.observe(wrap);
      this._observed = wrap;
    }
    const pmid = this._panel ? this.renderRoot.querySelector('.stage') ?? undefined : undefined;
    if (pmid !== this._panelObserved) {
      this._panelWatch ??= new ResizeObserver(() => this._measurePanel());
      if (this._panelObserved) this._panelWatch.unobserve(this._panelObserved);
      if (pmid) this._panelWatch.observe(pmid);
      this._panelObserved = pmid;
    }
    if (pmid) this._measurePanel();
    const stage = this.narrow ? this.renderRoot.querySelector('.stage') ?? undefined : undefined;
    if (stage !== this._stageObserved) {
      this._stageWatch ??= new ResizeObserver(() => this._measureStage());
      if (this._stageObserved) this._stageWatch.unobserve(this._stageObserved);
      if (stage) this._stageWatch.observe(stage);
      this._stageObserved = stage;
      this._measureStage();
    }
  }

  // ── the phone layout ────────────────────────────────────────────────────

  /** `--dz-stage-h`: the sticky tile block's height, the scroll margin of every
   *  control under it, so one scrolled into view (by focus, say) lands below
   *  the tile rather than under it. Removed when wide. */
  private _measureStage(): void {
    const h = this._stageObserved?.getBoundingClientRect().height;
    if (this.narrow && h) this.style.setProperty('--dz-stage-h', `${Math.ceil(h) + 8}px`);
    else this.style.removeProperty('--dz-stage-h');
  }

  /** The scale a panel is drawn at: what fits the middle column's width (on a phone
   *  also the sticky block's height, 40 % of the screen less its other lines).
   *  Set only when it changes. */
  private _measurePanel(): void {
    const mid = this._panelObserved as HTMLElement | undefined;
    const screen = this._panel ? screenOf(this.design) : undefined;
    if (!mid || !screen) return;
    const cs = getComputedStyle(mid);
    const w = mid.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    if (!(w > 0)) return;
    const h = this.narrow ? this._panelRoom(mid) : undefined;
    const fit = panelScale(screen, w, h);
    if (fit !== this._fit) this._fit = fit;
  }

  /** On a phone, the height the panel may take: the sticky block's cap (its
   *  `max-height`) less everything else in it — the lines above and below the
   *  panel and its padding, measured as the block's content less the panel's
   *  frame — so the whole panel shows and the block does not scroll. At least
   *  `PANEL_MIN_ROOM`, so a block crowded by notes still draws a panel. */
  private _panelRoom(block: HTMLElement): number | undefined {
    const frame = block.querySelector<HTMLElement>('.panel-frame');
    // With the panels collapsed the block has no cap: it fills the height above
    // the tab strip, whatever it holds, so its own height is the room.
    const capped = parseFloat(getComputedStyle(block).maxHeight);
    const cap = capped > 0 ? capped : block.clientHeight;
    if (!frame || !(cap > 0)) return Math.max(PANEL_MIN_ROOM, window.innerHeight * 0.4 - 96);
    // The content's height from its first line's top to its last line's foot
    // (scrollHeight never reads less than the box, so it cannot say this).
    const first = block.firstElementChild, last = block.lastElementChild;
    if (!first || !last) return Math.max(PANEL_MIN_ROOM, window.innerHeight * 0.4 - 96);
    const cs = getComputedStyle(block);
    const content = last.getBoundingClientRect().bottom - first.getBoundingClientRect().top
      + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const others = content - frame.getBoundingClientRect().height;
    return Math.max(PANEL_MIN_ROOM, Math.floor(cap - others - 2));
  }

  /** The scale the panel is drawn at now: 1 with the 100 % switch on. */
  private get _scale(): number {
    return this._full ? 1 : this._fit;
  }

  private _tabEvent(event: TabEvent): void {
    this.dispatchEvent(new CustomEvent('hdd-dz-tab', { detail: { event }, bubbles: true, composed: true }));
  }

  private _onTabKey = (e: KeyboardEvent): void => {
    const next = tabByKey(this.tab, e.key, { alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey }, tabsFor(this._panel));
    if (!next) return;   // Alt+Arrow and the rest go on to the bench's keys
    e.preventDefault();
    this._focusTab = next;
    this._tabEvent({ kind: 'choose', tab: next });
  };

  private _onSettingsFocus = (e: FocusEvent): void => {
    const t = e.composedPath()[0];
    this._field = t instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) ? t : undefined;
  };

  /** The on-screen keyboard opened (or the screen turned): bring the focused
   *  settings field into view, below the sticky tile and above the keyboard. */
  private _onViewportResize = (): void => {
    const f = this._field;
    if (!this.narrow || !f?.isConnected || (f.getRootNode() as ShadowRoot).activeElement !== f) return;
    f.scrollIntoView({ block: 'center' });
    const sc = scrollParent(f);
    if (!sc) return;
    const stage = this.renderRoot.querySelector('.stage')?.getBoundingClientRect();
    const vv = window.visualViewport;
    const top = Math.max(stage?.bottom ?? 0, sc.getBoundingClientRect().top);
    const bottom = Math.min(vv ? vv.offsetTop + vv.height : window.innerHeight, sc.getBoundingClientRect().bottom);
    const r = f.getBoundingClientRect();
    const d = fieldScrollDelta({ top: r.top, bottom: r.bottom }, top, bottom);
    if (d) sc.scrollTop += d;
  };

  // ── the card ────────────────────────────────────────────────────────────

  private get _overlay(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.overlay');
  }

  /** Keep the inert card in step (`syncCard`: the narrowed config when the
   *  design, config or device changes, `hass` when that does), then read where
   *  it drew. */
  private async _syncCard(): Promise<void> {
    const host = this.renderRoot.querySelector<HTMLElement>('.tile-host');
    const design = this._drawnDesign(), id = this._deviceId;
    const free = isFree(design), panel = isPanel(design);
    const drawn = await syncCard(design && id ? host : null, this._cs,
      () => (panel ? panelBenchConfig(design!, this._fill) : free ? benchConfigFree(this.config, design!) : benchConfig(this.config, id, design!)),
      { key: [design, panel ? this._fill : this.config, id], hass: this.hass, again: !this._settled, tag: panel ? PANEL_TAG : undefined });
    if (!drawn) return;
    this._refreshRects();
    this._readTheme();
    this._settled = true;
    if (drawn.hassChanged) {
      // A sensor-only push is drawn up to ~2 s later; read again after it.
      clearTimeout(this._settleTimer);
      this._settleTimer = setTimeout(() => this._refreshRects(), SENSOR_SETTLE_MS);
    }
  }

  /** What the tile draws: the design, or a colour picker's draft of it, and with
   *  the layout view on a spaced-out copy of that (`layoutDraft`, made once per
   *  design and width: the phone layout spaces it by 4 px, not 6). Only the card sees it: edits, the history and every save are made
   *  from `design`. */
  private _drawnDesign(): TileDesign | undefined {
    const d = this._draft ?? this.design;
    if (!d || !this._layout || isCanvas(d)) return d;
    const narrow = !!this.narrow;
    if (this._spaced?.from !== d || this._spaced.narrow !== narrow) {
      this._spaced = { from: d, narrow, out: narrow ? layoutDraft(d, LAYOUT_PAD_NARROW, LAYOUT_GAP_NARROW) : layoutDraft(d) };
    }
    return this._spaced.out;
  }

  /** The theme's colours as the tile is drawn with them (its own accent
   *  included), read from the tile's computed style. Set only when they change. */
  private _readTheme(): void {
    const card = this._cs.card;
    const el = card?.shadowRoot?.querySelector('.tile') ?? card;
    if (!el?.isConnected) return;
    const cs = getComputedStyle(el);
    const t = themeColours(p => cs.getPropertyValue(p));
    if (JSON.stringify(t) !== JSON.stringify(this._theme)) this._theme = t;
  }

  /** The card's drawn nodes in viewport coordinates (for hit-testing). */
  private _viewportRects(): Array<{ path: string; rect: Rect }> {
    const card = this._cs.card;
    const raw = card?.isConnected ? card.designRects?.() ?? [] : [];
    const id = this._rectId;
    return raw.filter(r => !r.deviceId || r.deviceId === id)
      .map(r => ({ path: r.path, rect: { x: r.rect.x, y: r.rect.y, width: r.rect.width, height: r.rect.height } }));
  }

  private _toOverlay(r: Rect): Rect {
    const o = this._overlay?.getBoundingClientRect();
    return o ? { x: r.x - o.x, y: r.y - o.y, width: r.width, height: r.height } : r;
  }

  private _refreshRects(): void {
    const vr = this._viewportRects();
    this._rects = vr.map(r => ({ path: r.path, rect: this._toOverlay(r.rect) }));
    this._drawn = vr.length > 0;
    const o = this._overlay?.getBoundingClientRect();
    const box = o ? { x: 0, y: 0, width: o.width, height: o.height } : undefined;
    if (JSON.stringify(box) !== JSON.stringify(this._tileBox)) this._tileBox = box;
  }

  /** The drawn nodes that are parts of the design: not the layout view's stand-ins. */
  private _partRects(): Array<{ path: string; rect: Rect }> {
    const d = this.design;
    return this._viewportRects().filter(r => !isSlotStandIn(d, r.path));
  }

  /** On a canvas design, what is hit and outlined: the canvas, each part on it
   *  as its box from its `at` — drawn or not, since a part the device cannot draw
   *  keeps its cells — and the drawn parts inside its containers. A placed
   *  part's own drawn element is not its box (a switch is drawn its own width). */
  private _canvasRects(rects: ReadonlyArray<{ path: string; rect: Rect }>): Array<{ path: string; rect: Rect }> {
    const d = this.design;
    const root = rects.find(r => r.path === 'root')?.rect;
    if (!d || !root) return rects.slice();
    const out = [{ path: 'root', rect: root }];
    for (const p of readingOrder(d)) {
      const at = nodeAt(d, p)?.at;
      if (at) out.push({ path: p, rect: boxOf(at, root, this._rows) });
    }
    for (const r of rects) if (r.path !== 'root' && parentOf(r.path) !== 'root') out.push(r);
    return out;
  }

  // ── the layout view ─────────────────────────────────────────────────────

  /** Whether the outlines, labels and slots are drawn: the switch, or a drag. */
  private get _marksShown(): boolean {
    return !this._canvas && (this._layout || !!this._drag?.active);
  }

  /** The marks and slots for the rects drawn now (overlay coordinates). */
  private _layoutNow(): { marks: LayoutMark[]; slots: LayoutSlot[] } {
    const d = this.design!;
    const m = this._marks;
    if (m && m.design === d && m.rects === this._rects && m.tile === this._tileBox) return m.out;
    const out = layoutMarks(d, this._rects, this._rootBox(this._rects) ?? this._tileBox);
    this._marks = { design: d, rects: this._rects, tile: this._tileBox, out };
    return out;
  }

  /** The tile's own column as drawn: the "new line" slot spans its width, which
   *  is the card's tile, not the wider area around it. */
  private _rootBox(rects: ReadonlyArray<{ path: string; rect: Rect }>): Rect | undefined {
    return rects.find(r => r.path === 'root')?.rect;
  }

  /** The child count of the container at `parent`, or -1 when it is not one. */
  private _countAt(d: TileDesign | undefined, parent: string): number {
    const n = d ? nodeAt(d, parent) : undefined;
    return isContainer(n) ? (n!.children ?? []).length : -1;
  }

  private _onLayoutSwitch = (e: Event): void => {
    this._layout = (e.target as HTMLInputElement).checked;
    writeLayoutView(browserStorage(), this._layout);
    if (!this._layout) this._slot = undefined;
  };

  private _onSensorName = (e: Event): void => {
    this._withName = (e.target as HTMLInputElement).checked;
    writeSensorName(browserStorage(), this._withName);
    // The sensor items' nodes change, so what a slot refuses is asked again.
    this._slotWhy = undefined;
  };

  /** A slot pressed (tap, click or Enter): the next palette part goes there. */
  private _chooseSlot(s: LayoutSlot): void {
    if (this.design) this._slot = { parent: s.parent, index: s.index, on: this.design };
  }

  /** Select a part from the tile, the outline or the breadcrumb: a chosen slot is let go. */
  private _pick(path: string | undefined): void {
    this._selected = path;
    this._slot = undefined;
  }

  /** Why a palette part cannot go at the chosen slot (`slotRefusal`), or undefined. */
  private _slotRefusal(item: PaletteItem): string | undefined {
    const d = this.design, s = this._slot;
    if (!d || !s) return undefined;
    if (this._slotWhy?.design !== d || this._slotWhy.slot !== s) this._slotWhy = { design: d, slot: s, why: new Map() };
    const why = this._slotWhy.why;
    if (!why.has(item.id)) why.set(item.id, slotRefusal(d, s, item.node));
    return why.get(item.id);
  }

  /** The containers the part being dragged cannot go into: a refusal at their
   *  end, or (a move) the part itself and what is inside it. */
  private _refusedByDrag(): Set<string> {
    const d = this.design, g = this._drag;
    if (!d || !g?.active) return new Set();
    const key = g.kind === 'new' ? g.item : g.from;
    if (this._dragRefuses?.design === d && this._dragRefuses.key === key) return this._dragRefuses.paths;
    const node = g.kind === 'new' ? g.item?.node : g.from ? nodeAt(d, g.from) : undefined;
    const paths = new Set<string>();
    if (node) {
      for (const r of this._rects) {
        if (paths.has(r.path) || !isContainer(nodeAt(d, r.path))) continue;
        if (g.kind === 'move' && g.from && withinPath(r.path, g.from)) { paths.add(r.path); continue; }
        if (slotRefusal(d, { parent: r.path, index: this._countAt(d, r.path) }, node)) paths.add(r.path);
      }
    }
    this._dragRefuses = { design: d, key, paths };
    return paths;
  }

  // ── edits ───────────────────────────────────────────────────────────────

  /** Why an edit was refused, under the tile in the polite status region. */
  private _refuse(reason: string): void {
    this._tell(reason, false);
  }

  /** What an edit did ("Room added to Row"), in the same region, drawn quieter. */
  private _announce(text: string): void {
    this._tell(text, true);
  }

  private _tell(text: string, said: boolean): void {
    clearTimeout(this._refusalTimer);
    const n = ++this._refusals;
    // Re-set even when it is the same text, so a live region says it again.
    this._refusal = '';
    void this.updateComplete.then(() => {
      if (n !== this._refusals) return;
      this._refusal = text;
      this._said = said;
      this._refusalTimer = setTimeout(() => { if (n === this._refusals) this._refusal = ''; }, REFUSAL_MS);
    });
  }

  /** Report one edit, or show why it was refused. An edit that leaves the
   *  design as it was is not reported. True when an edit went out; `say` gives
   *  the words announced for it. */
  private _commit(r: EditResult, select?: string, say?: (design: TileDesign, path: string | undefined) => string): boolean {
    if (!r.ok) { this._refuse(r.reason); return false; }
    if (sameDesign(r.design, this.design)) return false;
    this._lastSent = r.design;
    this.dispatchEvent(new CustomEvent('hdd-dz-edit', { detail: { design: r.design }, bubbles: true, composed: true }));
    const next = select ?? r.path;
    if (next !== undefined) this._selected = next;
    if (say) this._announce(say(r.design, r.path));
    return true;
  }

  /** Where a part added from the keyboard goes: into a selected container (at
   *  its end), after a selected leaf, else at the end of the tile. */
  private _addTarget(): { parent: string; index: number } {
    const d = this.design!;
    const sel = this._sel;
    if (sel && isContainer(nodeAt(d, sel))) return { parent: sel, index: nodeAt(d, sel)!.children?.length ?? 0 };
    if (sel && parentOf(sel) !== undefined) return { parent: parentOf(sel)!, index: indexOf(sel) + 1 };
    return { parent: 'root', index: nodeAt(d, 'root')?.children?.length ?? 0 };
  }

  private _addFromPalette(item: PaletteItem): void {
    if (!this.design) return;
    if (item.named && this._canvas && !this._canvasContainerPlace()) { this._placeNamed(item.named); return; }
    const size = sizeOf(item.node, this.design);
    this._addWhere(item.node, this._whereToAdd(() => size, () => minSizeOf(item.node, this.design)), this._fitted(size, this._sayFor(item)));
  }

  /** The words for an add that may have been fitted (`fitFree`, `fitAt`): a part
   *  placed on the canvas at a size other than `size`, its default, says where
   *  and how big ("Bar added at column 5, row 2, 8 wide."); otherwise `say`. */
  private _fitted(size: { w: number; h: number }, say: (design: TileDesign, path: string | undefined) => string): (design: TileDesign, path: string | undefined) => string {
    return (d, p) => {
      const node = p !== undefined && onCanvas(d, p) ? nodeAt(d, p) : undefined;
      const at = node?.at;
      return at && (at.w !== size.w || at.h !== size.h) ? fittedText(nodeLabel(node, this._namesFor(d)), at, size) : say(d, p);
    };
  }

  /** The words for an add from Parts: a sensor with its name is said by its
   *  name ("CPU load added to Row"), any other part as always (`_added`). */
  private _sayFor(item: PaletteItem | undefined): (design: TileDesign, path: string | undefined) => string {
    const named = item?.named;
    if (!named) return this._added;
    return (d, p) => namedSensorText(named.label, containerName(d, p === undefined ? undefined : parentOf(p)));
  }

  /** A sensor with its name onto the canvas itself: its caption and its reading
   *  as two parts on one row (`placeSensorParts`) — the first free full-width
   *  row, or (a drag) `row` — the caption selected. One edit, one undo step. */
  private _placeNamed(named: NonNullable<PaletteItem['named']>, row?: number): void {
    const d = this.design;
    if (!d) return;
    if (this._commit(placeSensorParts(d, [named], row), undefined, () => namedSensorText(named.label, containerName(d, 'root')))) {
      this._tabEvent({ kind: 'add' });
    }
  }

  /** On a canvas design, the place inside a container an add goes to: a
   *  selected Row, Column, Grid or Per channel block (at its end), or after a
   *  selected part inside one; undefined when the add lands on the canvas itself. */
  private _canvasContainerPlace(): { parent: string; index: number } | undefined {
    const d = this.design!;
    const sel = this._sel;
    if (!sel || sel === 'root') return undefined;
    const n = nodeAt(d, sel);
    if (isContainer(n)) return { parent: sel, index: n!.children?.length ?? 0 };
    const parent = parentOf(sel);
    return parent !== undefined && parent !== 'root' ? { parent, index: indexOf(sel) + 1 } : undefined;
  }

  /** Where a part added without a pointer goes (a palette tap or Enter, and the
   *  block "Add several…" makes). On a canvas design: into a selected Row,
   *  Column, Grid or Per channel block, or after a selected part inside one, as
   *  on any design; else on the canvas the first free place of `size()`, in
   *  reading order, or with `min()` (a part from Parts) the best fit between the
   *  two (`fitFree`); none: `FULL`. On any other design: the chosen slot (let go
   *  when it no longer holds), else `_addTarget`. */
  private _whereToAdd(size: () => { w: number; h: number }, min?: () => { w: number; h: number }): AddPlace {
    const d = this.design!;
    if (this._canvas) {
      const inside = this._canvasContainerPlace();
      if (inside) return inside;
      const s = size();
      const at = min ? fitFree(d, s, min()) : firstFree(d, s.w, s.h);
      return at ? { at } : { refused: FULL };
    }
    // A chosen slot takes it over the usual place; one that refuses it says why.
    if (this._slot && (this._slot.on !== d || !slotStillThere(d, this._slot))) this._slot = undefined;
    const s = this._slot;
    return s ? { parent: s.parent, index: s.index } : this._addTarget();
  }

  /** `node` added at `where`: one edit (`insertPart` at a gap, `placePart` at a
   *  canvas place), said by `say`. A refusal goes to `refuse` (under the tile
   *  unless given) and adds nothing. When the gap is the chosen slot's, the slot
   *  moves on to the gap after it (`slotAfterAdd`), so the next tap goes after
   *  this part; it remembers the design the add made, which the shell hands back
   *  as `design` (any other is let go of in `willUpdate`). True when the edit
   *  went out. */
  private _addWhere(node: DesignNode, where: AddPlace, say = this._added, refuse = (why: string): void => this._refuse(why)): boolean {
    const d = this.design!;
    if ('refused' in where) { refuse(where.refused); return false; }
    const r = 'at' in where ? placePart(d, node, where.at) : insertPart(d, where.parent, where.index, node);
    if (!r.ok) { refuse(r.reason); return false; }
    const s = this._slot;
    if (!this._commit(r, undefined, say)) return false;
    if (!('at' in where) && r.path !== undefined && s && s.parent === where.parent && s.index === where.index) {
      this._slot = { ...slotAfterAdd(r.design, s, r.path), on: r.design };
    }
    this._tabEvent({ kind: 'add' });
    return true;
  }

  /** A part dropped at a gap (`_addWhere`), said as `item` is (`_sayFor`). */
  private _addAt(parent: string, index: number, node: DesignNode, item?: PaletteItem): void {
    this._addWhere(node, { parent, index }, this._sayFor(item));
  }

  /** A palette part placed on the canvas at `at` (`_addWhere`), said with its
   *  place and size when the drag fitted it smaller (`_fitted`). */
  private _placeAt(node: DesignNode, at: At): void {
    this._addWhere(node, { at }, this._fitted(sizeOf(node, this.design), this._added));
  }

  // ── several sensors at once ─────────────────────────────────────────────

  private _openRows = (): void => {
    this._rowsTicked = new Set();
    this._setRowsWhy('');
    this._rowsOn = { design: this.design, device: this._rowsDevice() };
    this._rowsOpen = true;
  };

  /** What "Add several…" lists: the workbench device's own sensors, or on a
   *  free tile the chosen device's readings, each named as its caption will be. */
  private _rowsList(): DeviceSensor[] {
    return this._free ? this._fromParts().rows : this._sensors;
  }

  /** The device the dialog lists the sensors of (on a free tile, the one chosen
   *  in Add from a device). */
  private _rowsDevice(): string {
    return this._free ? `from:${this._from ? this._from.id ?? '' : '-'}` : this._deviceId;
  }

  /** Closed by Cancel, Escape, Add or the browser, or by the list, the design or
   *  the device changing under it: focus goes back to "Add several…" (or, when
   *  it is gone, to the first sensor part, else the first part). */
  private _closeRows = (): void => {
    if (!this._rowsOpen) return;
    this._rowsOpen = false;
    this._rowsOn = undefined;
    this._focusSeveral = true;
  };

  /** The dialog's status line. It is emptied first and the reason set after the
   *  render, so a reason given again (Add pressed twice) is said again. */
  private _setRowsWhy(text: string): void {
    const n = ++this._rowsWhyN;
    this._rowsWhy = '';
    if (text) void this.updateComplete.then(() => { if (n === this._rowsWhyN && this._rowsOpen) this._rowsWhy = text; });
  }

  private _tickRow(id: string, on: boolean): void {
    const next = new Set(this._rowsTicked);
    if (on) next.add(id); else next.delete(id);
    this._rowsTicked = next;
    this._setRowsWhy('');
  }

  /** Every key stays inside the dialog: Escape closes it here and reaches neither
   *  the designer (its leave prompt) nor Home Assistant's dialog; Ctrl+Z, Delete
   *  and Alt+arrows do nothing to the design behind it. */
  private _onRowsKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); this._closeRows(); }
  };

  /** The browser's own close request (Escape is handled at keydown first). */
  private _onRowsCancel = (e: Event): void => {
    e.preventDefault();
    this._closeRows();
  };

  /** The ticked sensors added. Onto a canvas itself (no container selected):
   *  each caption and reading its own part, one row a sensor, the rows together
   *  (`placeSensorParts`), the first caption selected. Anywhere else (a slot, a
   *  container, a Row / Column design): one Column of rows (`sensorRows`) where
   *  a single part would go (`_whereToAdd`), the block selected. One edit, one
   *  undo step. A refusal (nothing ticked, the node cap, no free place, the
   *  validator's reason) is said in the dialog and adds nothing. */
  private _addRows = (): void => {
    const d = this.design;
    if (!d) return;
    const why = (text: string): void => this._setRowsWhy(text);
    const list = this._rowsList().filter(s => this._rowsTicked.has(s.entityId));
    if (!list.length) { why(ROWS_NONE); return; }
    const count = list.length;
    if (this._canvas && !this._canvasContainerPlace()) {
      const r = placeSensorParts(d, list);
      if (!r.ok) { why(r.reason); return; }
      if (this._commit(r, undefined, () => sensorsAddedText(count, containerName(d, 'root')))) {
        this._tabEvent({ kind: 'add' });
        this._closeRows();
      }
      return;
    }
    const room = sensorRowsRoom(d, count);
    if (room < count) { why(sensorRowsRefusal(room)); return; }
    const said = (dn: TileDesign, p: string | undefined): string => sensorsAddedText(count, containerName(dn, p === undefined ? undefined : parentOf(p)));
    // Here a canvas design always has a container place, so no size is asked for.
    const block = sensorRows(list, d);
    if (this._addWhere(block, this._whereToAdd(() => sizeOf(block, this.design)), said, why)) this._closeRows();
  };

  /** Column or Row in a canvas part's settings (`hdd-dz-place`): one
   *  `movePartTo`, so one undo step. A refused place is said under the tile, and
   *  the event is cancelled so the field shows the place the part still has. */
  private _onPlace = (e: Event): void => {
    const d = (e as CustomEvent<{ path?: string; at?: At }>).detail;
    if (!this.design || !d?.path || !d.at) return;
    e.stopPropagation();
    const at = d.at;
    const was = nodeAt(this.design, d.path)?.at;
    const sized = !!was && (was.w !== at.w || was.h !== at.h);
    const r = sized ? resizePart(this.design, d.path, at) : movePartTo(this.design, d.path, at);
    if (!r.ok) e.preventDefault();
    this._commit(r, d.path, (dn, p) => (sized ? sizedText : movedToText)(nodeLabel(nodeAt(dn, p ?? d.path!), this._names), at));
  };

  /** Shift with an arrow key on a canvas part: one cell wider or narrower
   *  (Left / Right), higher or lower (Up / Down), its top left kept. */
  private _resizeSelected(dir: CanvasDir): boolean {
    const sel = this._sel, before = this.design;
    if (!before || !sel) return false;
    const dw = dir === 'right' ? 1 : dir === 'left' ? -1 : 0, dh = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
    return this._commit(resizeBy(before, sel, dw, dh), sel, (d, p) => sizedText(nodeLabel(nodeAt(d, p ?? sel), this._names), nodeAt(d, p ?? sel)!.at!));
  }

  private _deleteSelected(): boolean {
    const sel = this._sel, before = this.design;
    if (!before || !sel) return false;
    // The parent is selected after a delete; after the root's last part goes, the tile.
    const r = isCanvas(before) ? canvasDelete(before, sel) : deletePart(before, sel);
    return this._commit(r, undefined, () => removedText(before, sel, this._names));
  }

  /** Up / down among its siblings, out of its container or into the one beside
   *  it (`partMove`); the selection follows the part to its new path. */
  private _moveSelected(dir: AnyDir): boolean {
    const sel = this._sel, before = this.design;
    if (!before || !sel) return false;
    if (isCanvas(before)) {
      // A part on the canvas moves a cell; inside a container as it always has,
      // Out of one that sits on the canvas landing on it.
      const cell = onCanvas(before, sel);
      return this._commit(canvasPartMove(before, sel, dir), undefined, (d, p) => {
        const at = p ? nodeAt(d, p)?.at : undefined;
        return cell && at ? movedToText(nodeLabel(nodeAt(d, p!), this._names), at) : movedText(before, sel, d, p ?? sel, dir === 'left' || dir === 'right' ? undefined : dir);
      });
    }
    if (dir === 'left' || dir === 'right') return false;
    return this._commit(partMove(before, sel, dir), undefined, (d, p) => movedText(before, sel, d, p ?? sel, dir));
  }

  /** The selected row's move and Remove buttons, made once per design and selection. */
  private _moveButtons(path: string): { buttons: Array<MoveButton | CanvasMoveButton>; remove?: RemoveButton } {
    const d = this.design;
    if (!d) return { buttons: [] };
    const names = this._names;
    if (this._moves?.design !== d || this._moves.path !== path || this._moves.names !== names) {
      this._moves = isCanvas(d)
        ? { design: d, path, names, buttons: canvasMoveButtons(d, path, names), remove: canvasRemoveButton(d, path, names) }
        : { design: d, path, names, buttons: moveButtons(d, path, names), remove: removeButton(d, path, names) };
    }
    return this._moves;
  }

  private _onMoveButton(dir: AnyDir): void {
    if (this._moveSelected(dir)) {
      this._focusSelection = this._lastSent;
      this._focusDir = dir;
    }
  }

  /** Remove (the outline's button, or the settings' Remove part): what Delete
   *  does, then focus on the parent's outline row. From the settings in the
   *  phone layout the Outline tab is shown, so that row can be. */
  private _onRemove(fromSettings: boolean): void {
    if (!this._deleteSelected()) return;
    this._focusSelection = this._lastSent;
    if (fromSettings && this.narrow) this._tabEvent({ kind: 'removed' });
  }

  private _onSettingsRemove = (e: Event): void => {
    e.stopPropagation();
    const b = this._sel ? this._moveButtons(this._sel).remove : undefined;
    if (b?.disabled) this._refuse(b.reason ?? NO_CHANGE);
    else this._onRemove(true);
  };

  /** The colour picker lost focus: a draft left without a `change` goes. */
  private _onDraftEnd = (e: Event): void => {
    e.stopPropagation();
    this._draft = undefined;
  };

  /** A Tile setting (`hdd-dz-tile`): one `updateTile`, so one undo step; a
   *  colour picker's draft is drawn and kept out of the history, as a part's is.
   *  The selection stays none. */
  private _onTile = (e: Event): void => {
    const d = (e as CustomEvent<{ patch?: Partial<DesignTile>; draft?: boolean }>).detail;
    if (!this.design || !d?.patch) return;
    e.stopPropagation();
    if (d.draft) {
      const r = updateTile(this.design, d.patch);
      if (r.ok) this._draft = r.design;
      return;
    }
    this._draft = undefined;
    this._commit(updateTile(this.design, d.patch));
  };

  /** A panel's Screen (`hdd-dz-screen`, cancelable): one edit, one undo step
   *  (`withScreen`). Refused while a part would fall below the new screen's
   *  last row: the event is cancelled with the reason in `detail.reason`, which
   *  the settings show, and nothing changes. */
  private _onScreen = (e: Event): void => {
    const d = (e as CustomEvent<{ screen?: PanelScreen; reason?: string }>).detail;
    if (!this.design || !d?.screen) return;
    e.stopPropagation();
    const r = withScreen(this.design, d.screen, this._names);
    if (!r.ok) { d.reason = r.reason; e.preventDefault(); return; }
    this._commit({ ok: true, design: r.design });
  };

  /** The Tile settings' "Only on <device>": `own_only` as the box says, one edit. */
  private _onOwn = (e: Event): void => {
    const on = (e as CustomEvent<{ on?: unknown }>).detail?.on;
    if (!this.design || typeof on !== 'boolean') return;
    e.stopPropagation();
    this._commit(ownOnlyEdit(this.design, on));
  };

  /** `ownOnlyChoice` for the open design, the same object while its tie is. */
  private _ownOnlyChoice(): ReturnType<typeof ownOnlyChoice> {
    if (this._ownChoice?.tie !== this._tie) this._ownChoice = { tie: this._tie, v: ownOnlyChoice(this._tie) };
    return this._ownChoice.v;
  }

  private _onPatch = (e: Event): void => {
    const d = (e as CustomEvent<{ path?: string; patch?: Partial<DesignNode>; draft?: boolean; say?: string }>).detail;
    if (!this.design || !d?.path || !d.patch) return;
    e.stopPropagation();
    // A colour picker being dragged: draw it, keep it out of the history.
    if (d.draft) {
      const r = updateNode(this.design, d.path, d.patch);
      if (r.ok) this._draft = r.design;
      return;
    }
    this._draft = undefined;
    // Direction: a row, column or grid turned into another, children and style kept.
    const keys = Object.keys(d.patch);
    if (keys.length === 1 && keys[0] === 'type') {
      const r = setDirection(this.design, d.path, d.patch.type as Direction);
      if (!r.ok) (d as { refused?: string }).refused = r.reason;
      this._commit(r, d.path);
      return;
    }
    const r = updateNode(this.design, d.path, d.patch);
    // A refused change is said under the tile (`_commit`) and told back, so
    // a box or select the settings changed can be set back.
    if (!r.ok) (d as { refused?: string }).refused = r.reason;
    // A choice that took another off (an Effect turning Dim on hold off) says so.
    const say = d.say;
    this._commit(r, d.path, say ? () => say : undefined);
  };

  // ── pointer ─────────────────────────────────────────────────────────────

  private _boxes(): DropBox[] {
    const o = this._overlay?.getBoundingClientRect();
    const tile = o ? { x: o.x, y: o.y, width: o.width, height: o.height } : undefined;
    return this.design ? boxesFor(this.design, this._viewportRects(), tile) : [];
  }

  /** The rect a drawn node is hit and outlined by (`targetRect`). */
  private _target(path: string, rect: Rect): Rect {
    return this.design ? targetRect(nodeAt(this.design, path), rect) : rect;
  }

  /** The smallest drawn node under a viewport point. */
  private _hit(x: number, y: number): string | undefined {
    let best: { path: string; a: number } | undefined;
    const rects = this._canvas ? this._canvasRects(this._partRects()) : this._partRects();
    for (const r0 of rects) {
      const r = { path: r0.path, rect: this._target(r0.path, r0.rect) };
      if (!contains(r.rect, x, y)) continue;
      const a = r.rect.width * r.rect.height;
      if (!best || a < best.a || (a === best.a && r.path.length > best.path.length)) best = { path: r.path, a };
    }
    return best?.path;
  }

  private _press(e: PointerEvent, d: Pick<Drag, 'kind' | 'item' | 'from' | 'label'>): void {
    // A drag whose captured element left the DOM got its lostpointercapture at
    // the document, not here; it must not block this press.
    if (this._drag && !this._drag.el.isConnected) this._endDrag();
    // The same for a resize whose handle left the page; one still going takes
    // no second pointer (a second finger on the tile while a corner is held).
    if (this._resizing && !this._resizing.el.isConnected) this._endResize();
    if (this._resizing) return;
    if (e.button !== 0 || this._drag) return;
    const el = e.currentTarget as Element;
    try { el.setPointerCapture(e.pointerId); } catch { /* not capturable: moves still arrive while over it */ }
    this._drag = {
      ...d, pointerId: e.pointerId, el, x0: e.clientX, y0: e.clientY, active: false,
      pointerType: e.pointerType || 'mouse', t0: performance.now(), held: false, moved: 0,
      grab: this._grabAt(d, e.clientX, e.clientY),
    };
  }

  /** For a press on a part placed on a canvas, the cell of it under the press
   *  (`grabOffset`), from the canvas as it is drawn now. */
  private _grabAt(d: Pick<Drag, 'kind' | 'from'>, x: number, y: number): { dx: number; dy: number } | undefined {
    if (d.kind !== 'move' || !d.from || !this._canvas || !onCanvas(this.design, d.from)) return undefined;
    const at = nodeAt(this.design!, d.from)?.at;
    const root = this._viewportRects().find(r => r.path === 'root')?.rect;
    return at && root ? grabOffset(at, cellAt(root, { x, y }, this._rows)) : undefined;
  }

  private _onPalettePointerDown(e: PointerEvent, item: PaletteItem): void {
    this._suppressClick = false;
    this._press(e, { kind: 'new', item, label: item.label });
    const d = this._drag;
    // In the phone layout a finger scrolls the list, taps a part to add it, and
    // drags one only after holding it still (`partPress`).
    if (d?.kind !== 'new' || d.pointerId !== e.pointerId || !pressNeedsHold(d.pointerType, this.narrow)) return;
    clearTimeout(this._holdTimer);
    this._holdTimer = setTimeout(() => {
      const now = this._drag;
      if (now !== d) return;
      const state = partPress({ pointerType: now.pointerType, narrow: this.narrow, elapsed: Math.max(HOLD_MS, performance.now() - now.t0), moved: now.moved, held: false });
      if (state !== 'held') return;
      this._drag = { ...now, held: true };
      try { navigator.vibrate?.(10); } catch { /* no vibration */ }
    }, HOLD_MS);
  }

  /** What a palette press is now (`partPress`). */
  private _pressState(d: Drag): PressState {
    if (d.active) return 'drag';
    return partPress({ pointerType: d.pointerType, narrow: this.narrow, elapsed: performance.now() - d.t0, moved: d.moved, held: d.held });
  }

  /** A finger in the phone layout scrolls Parts until its hold completes; then,
   *  and for every other press, the page must not scroll under the drag. A
   *  touchmove is the only thing that can still stop a scroll the parts'
   *  `touch-action` allows, so this listener is not passive. */
  private _onPaletteTouchMove = {
    handleEvent: (e: TouchEvent): void => {
      const d = this._drag;
      if (!d || d.kind !== 'new' || !e.cancelable) return;
      if (pressBlocksScroll({ pointerType: d.pointerType, narrow: this.narrow, state: this._pressState(d) })) e.preventDefault();
    },
    passive: false,
  };

  private _onOverlayPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    // No text selection and no native drag (which would cancel this pointer).
    e.preventDefault();
    this._overlay?.focus({ preventScroll: true });
    const path = this._hit(e.clientX, e.clientY);
    // A press inside the selected part drags that part, so a container its
    // children cover can still be moved; a press that does not drag selects
    // the innermost part under it (`_onPointerUp`).
    const sel = this._sel;
    const from = path && sel && sel !== 'root' && withinPath(path, sel) ? sel : path;
    this._press(e, { kind: 'move', from, label: '' });
    this._pressHit = path;
  }

  /** Where the pointer would drop: the marker (overlay coordinates), or none.
   *  `self` when a moved part is over itself, where nothing can land. */
  private _targetAt(d: Drag, x: number, y: number): { target: DropResult | null; self: boolean } {
    const boxes = this._boxes();
    if (d.kind === 'move' && d.from) {
      const self = boxes.some(b => withinPath(b.path, d.from!) && contains(b.rect, x, y));
      // Over itself, the drop goes to whatever container is under the pointer —
      // itself or a part inside it — so the model says why that cannot be.
      return { target: self ? dropTarget({ x, y }, boxes) : this._slotAt(x, y) ?? dropTarget({ x, y }, boxes, d.from), self };
    }
    return { target: this._slotAt(x, y) ?? dropTarget({ x, y }, boxes), self: false };
  }

  /**
   * Where a drag over a canvas design would land. Over a container that sits on
   * the canvas (not the one being dragged, nor inside it) it goes into that
   * container as on any design (`dropTarget`). Elsewhere on the tile — or in the
   * room under it, which is new rows — at the cells under the pointer
   * (`dropPlace`): a palette part at its kind's size centred on the pointer's
   * column — or, where that is not free, the largest shape down to its least
   * size that holds the pointer's cell and is (`fitAt`) —, a moved part at its
   * own size, held where it was picked up, either kept inside the 12 columns.
   * `reason` is why that place is refused
   * (`fits`; for a part leaving a container, `movePartTo`, since the container
   * it empties frees its cells). Outside the tile, null.
   */
  private _canvasTargetAt(d: Drag, x: number, y: number): CanvasTarget | null {
    const design = this.design;
    const o = this._overlay?.getBoundingClientRect();
    if (!design || !o || !contains({ x: o.x, y: o.y, width: o.width, height: o.height }, x, y)) return null;
    const vr = this._viewportRects();
    const root = vr.find(r => r.path === 'root')?.rect;
    const into = dropTarget({ x, y }, boxesFor(design, vr.filter(r => r.path !== 'root')), d.kind === 'move' ? d.from : undefined);
    if (into) return { kind: 'into', target: into };
    if (!root) return null;
    const node = d.kind === 'new' ? d.item?.node : d.from ? nodeAt(design, d.from) : undefined;
    if (!node) return null;
    // From Parts, or out of a container, the part is centred on the pointer's
    // column; a part already on the canvas keeps the cell it was picked up by.
    // Either is kept inside the columns (`dropPlace`).
    // A sensor with its name lands as two parts across one row: 12 × 1 (a
    // switch's pair 12 × 2, the switch at its own height).
    const size = d.kind === 'new' && d.item?.named ? pairSize(d.item.named.kind) : sizeOf(node, design);
    const cell = cellAt(root, { x, y }, this._rows);
    // A new part (not a sensor with its name) takes the shape that fits there;
    // a moved part keeps its size.
    const fitted = d.kind === 'new' && !d.item?.named ? fitAt(design, cell, size, minSizeOf(node, design)) : undefined;
    const at = fitted ?? dropPlace(cell, size, d.kind === 'move' && node.at ? d.grab : undefined);
    let reason: string | undefined;
    if (d.kind === 'move' && d.from && !onCanvas(design, d.from)) {
      const r = movePartTo(design, d.from, at);
      reason = 'reason' in r ? r.reason : undefined;
    } else {
      const f = fits(design, at, d.kind === 'move' ? d.from : undefined);
      reason = 'reason' in f ? f.reason : undefined;
    }
    return { kind: 'cell', at, rect: boxOf(at, root, this._rows), reason };
  }

  /** The add-here slot under a viewport point, as a drop. Only with the layout
   *  view on: then each slot is the room the card gave its stand-in, beside the
   *  parts; during a drag with the switch off the slots are drawn over the
   *  parts' edges and a drop there goes where `dropTarget` says, as before —
   *  which is also so with it on when the draft has no stand-ins (the node cap),
   *  since the slots are then placed by geometry too. */
  private _slotAt(x: number, y: number): DropResult | null {
    const base = this._draft ?? this.design;
    const drawn = this._drawnDesign();
    if (!this._layout || !this.design || !base || !drawn || !draftHasStandIns(base, drawn)) return null;
    const vr = this._viewportRects();
    const o = this._overlay?.getBoundingClientRect();
    const box = o ? { x: o.x, y: o.y, width: o.width, height: o.height } : undefined;
    const s = layoutMarks(this.design, vr, this._rootBox(vr)).slots.find(sl => contains(this._placeSlot(sl, box), x, y));
    if (!s) return null;
    const r = s.rect;
    // A bar across a row's or a grid's gap; a line along the root's or a column's.
    const axis = s.parent === 'root' ? 'column' : axisOf(nodeAt(this.design, s.parent));
    const across = axis === 'row' || axis === 'grid';
    const marker = across ? { x: r.x, y: r.y, width: 3, height: r.height } : { x: r.x, y: r.y, width: r.width, height: 3 };
    return { parentPath: s.parent, index: s.index, marker };
  }

  private _onPointerMove = (e: PointerEvent): void => {
    let d = this._drag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.active) {
      const moved = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
      if (d.kind === 'new') {
        // `pressAfterMove` decides the hold before this move counts, so a hold
        // whose timer has not fired yet still drags.
        const next = pressAfterMove({ pointerType: d.pointerType, narrow: this.narrow, elapsed: performance.now() - d.t0,
          far: d.moved, distance: moved, held: d.held });
        d.moved = next.far;
        if (next.held && !d.held) this._drag = d = { ...d, held: true };
        // A swipe: the browser scrolls the list. The press stays until it is
        // let go, so its release suppresses the click (`pressRelease`).
        if (next.state === 'scroll') { clearTimeout(this._holdTimer); return; }
        if (next.state !== 'drag') return;
      } else if (moved < DRAG_START) return;
      // The root cannot be moved, and a press on nothing drags nothing.
      if (d.kind === 'move' && (!d.from || d.from === 'root')) return;
      const label = d.kind === 'move' ? crumbsOf(this.design, d.from!, this._names).pop()?.label ?? '' : d.label;
      this._drag = { ...d, active: true, label };
      if (d.kind === 'move') this._pick(d.from);
    }
    this._ghost = { x: e.clientX, y: e.clientY };
    if (this._canvas) {
      const t = this._canvasTargetAt(d, e.clientX, e.clientY);
      this._marker = t?.kind === 'into' ? this._toOverlay(t.target.marker) : undefined;
      this._cellMarker = t?.kind === 'cell' ? { rect: this._toOverlay(t.rect), refused: !!t.reason } : undefined;
      this._overSelf = t?.kind === 'cell' && !!t.reason;
      return;
    }
    const { target, self } = this._targetAt(d, e.clientX, e.clientY);
    this._overSelf = self;
    this._marker = target && !self ? this._toOverlay(target.marker) : undefined;
  };

  private _onPointerUp = (e: PointerEvent): void => {
    const d = this._drag;
    if (!d || e.pointerId !== d.pointerId) return;
    this._endDrag();
    if (!d.active) {
      // A press without a drag: on the tile it selects; on the palette the
      // button's own click adds the part — unless a hold completed, which adds
      // nothing when it is let go without moving (`pressRelease`).
      if (d.kind === 'move') {
        this._pick(this._pressHit);
        this._tabEvent({ kind: 'tile-tap', hit: !!this._pressHit });
      } else if (pressRelease(this._pressState(d)) !== 'add') {
        this._suppressClick = true;
      }
      return;
    }
    // The button's click follows this pointerup; it must not add the part again.
    if (d.kind === 'new') this._suppressClick = true;
    if (!this.design) return;
    if (this._canvas) { this._dropOnCanvas(d, e.clientX, e.clientY); return; }
    const { target } = this._targetAt(d, e.clientX, e.clientY);
    if (!target) return;   // dropped outside the tile: nothing happens
    const before = this.design;
    if (d.kind === 'new') this._addAt(target.parentPath, target.index, d.item!.node, d.item);
    else this._commit(movePart(before, d.from!, target.parentPath, target.index), undefined, (dn, p) => movedText(before, d.from!, dn, p ?? d.from!, undefined, target.parentPath));
  };

  /** A drag let go over a canvas design (`_canvasTargetAt`): into a container
   *  as on any design, or onto cells — a refused place does nothing and says why
   *  under the tile; a move that ends where it began is no edit. */
  private _dropOnCanvas(d: Drag, x: number, y: number): void {
    const t = this._canvasTargetAt(d, x, y);
    const before = this.design;
    if (!t || !before) return;   // dropped outside the tile: nothing happens
    if (t.kind === 'into') {
      const { parentPath, index } = t.target;
      if (d.kind === 'new') this._addAt(parentPath, index, d.item!.node, d.item);
      else this._commit(canvasMove(before, d.from!, parentPath, index), undefined, (dn, p) => movedText(before, d.from!, dn, p ?? d.from!, undefined, parentPath));
      return;
    }
    if (d.kind === 'new' && d.item?.named) {
      // A refused place says why under the tile and adds nothing, as for any part.
      if (t.reason) this._refuse(t.reason); else this._placeNamed(d.item.named, t.at.y);
      return;
    }
    if (d.kind === 'new') { this._placeAt(d.item!.node, t.at); return; }
    this._commit(movePartTo(before, d.from!, t.at), undefined, (dn, p) => movedToText(nodeLabel(nodeAt(dn, p ?? d.from!), this._names), t.at));
  }

  /** Capture lost without a pointerup (the element went away, or the browser
   *  took the pointer): the drag ends, so it cannot block every later press.
   *  On a normal release this arrives after pointerup, when the drag is gone. */
  private _onLostCapture = (e: PointerEvent): void => {
    if (this._drag && e.pointerId === this._drag.pointerId) this._endDrag();
  };

  private _endDrag(): void {
    const d = this._drag;
    if (d) { try { d.el.releasePointerCapture(d.pointerId); } catch { /* already released */ } }
    clearTimeout(this._holdTimer);
    this._drag = undefined;
    this._marker = undefined;
    this._cellMarker = undefined;
    this._ghost = undefined;
    this._overSelf = false;
  }

  // ── resizing from a corner ──────────────────────────────────────────────

  /** The canvas as drawn now, in viewport coordinates. */
  private _canvasRect(): Rect | undefined {
    return this._viewportRects().find(r => r.path === 'root')?.rect;
  }

  /** A press on a corner handle of the selected canvas part: the resize begins.
   *  It never reaches the overlay, which would start a move. */
  private _onHandleDownCorner(e: PointerEvent, corner: Corner): void {
    e.stopPropagation();
    if (this._resizing && !this._resizing.el.isConnected) this._endResize();
    if (e.button !== 0 || this._drag || this._resizing) return;
    e.preventDefault();
    const sel = this._sel, d = this.design;
    const at = sel && d && onCanvas(d, sel) ? nodeAt(d, sel)?.at : undefined;
    const root = this._canvasRect();
    if (!sel || !at || !root) return;
    const el = e.currentTarget as Element;
    try { el.setPointerCapture(e.pointerId); } catch { /* moves still arrive while over it */ }
    const b = boxOf(at, root, this._rows);
    const cx = corner.endsWith('e') ? b.x + b.width : b.x, cy = corner.startsWith('s') ? b.y + b.height : b.y;
    this._resizing = { path: sel, corner, start: { ...at }, last: { ...at }, pointerId: e.pointerId, el, dx: cx - e.clientX, dy: cy - e.clientY };
  }

  /** The corner follows the pointer cell by cell (`cornerCell`, `resizeFrom`);
   *  a size that would cover another part or leave the tile is not taken — the
   *  last one that fits stays drawn — and its reason is said once. */
  private _onHandleMoveCorner = (e: PointerEvent): void => {
    const r = this._resizing, d = this.design;
    if (!r || e.pointerId !== r.pointerId || !d) return;
    const root = this._canvasRect();
    if (!root) return;
    const next = resizeFrom(r.start, r.corner, cornerCell(root, { x: e.clientX + r.dx, y: e.clientY + r.dy }, r.corner, this._rows), canvasRowLimit(d));
    const f = fits(d, next, r.path);
    if ('reason' in f) {
      if (r.said !== f.reason) { this._resizing = { ...r, said: f.reason }; this._refuse(f.reason); }
      return;
    }
    const l = r.last;
    if (l.x !== next.x || l.y !== next.y || l.w !== next.w || l.h !== next.h) this._resizing = { ...r, last: next, said: undefined };
    else if (r.said) this._resizing = { ...r, said: undefined };
  };

  /** Let go: the last size that fitted is one edit, one undo step; back where
   *  it began is none. */
  private _onHandleUpCorner = (e: PointerEvent): void => {
    const r = this._resizing;
    if (!r || e.pointerId !== r.pointerId) return;
    this._endResize();
    if (!this.design) return;
    const at = r.last;
    this._commit(resizePart(this.design, r.path, at), r.path, (dn, p) => sizedText(nodeLabel(nodeAt(dn, p ?? r.path), this._names), at));
  };

  /** The pointer taken away (cancel, capture lost): no edit. */
  private _onHandleCancelCorner = (e: PointerEvent): void => {
    if (this._resizing && e.pointerId === this._resizing.pointerId) this._endResize();
  };

  /** A handle that left the page (the selection changed, a move hid the
   *  handles) gets its lostpointercapture at the document: the resize ends. */
  private _onDocLostCapture = (e: PointerEvent): void => {
    const r = this._resizing;
    if (r && e.pointerId === r.pointerId && !r.el.isConnected) this._endResize();
  };

  private _endResize(): void {
    const r = this._resizing;
    if (r) { try { r.el.releasePointerCapture(r.pointerId); } catch { /* already released */ } }
    this._resizing = undefined;
  }

  /** A finger's click can come a task or more after its pointerup, so the flag
   *  lasts until that click or the next press (`paletteClickAdds`). */
  private _onPaletteClick(e: MouseEvent, item: PaletteItem): void {
    const adds = paletteClickAdds(this._suppressClick, e.detail);
    this._suppressClick = false;
    if (adds) this._addFromPalette(item);
  }

  // ── keyboard ────────────────────────────────────────────────────────────

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this._drag) {
      e.stopPropagation();
      e.preventDefault();
      this._endDrag();
      return;
    }
    if (e.key === 'Escape' && this._resizing) {
      // A resize let go of without its size.
      e.stopPropagation();
      e.preventDefault();
      this._endResize();
      return;
    }
    if (e.key === 'Escape' && this._slot) {
      // Lets go of the chosen slot; the next Escape reaches the shell.
      e.stopPropagation();
      e.preventDefault();
      this._slot = undefined;
      return;
    }
    const t = e.composedPath()[0] as HTMLElement | undefined;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    // The outline row or crumb that had focus is redrawn for the new tree, so
    // focus follows the selection there; the shell's keys keep working.
    const follow = !!t?.closest?.('.outline, .crumbs');
    let done = false;
    if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!this._sel || !deleteKeyHere(t)) return;
      e.preventDefault();
      done = this._deleteSelected();
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && ARROW_MOVES.has(e.key)) {
      if (!this._sel) return;
      // Alt+Left / Right is Back / Forward in some browsers.
      e.preventDefault();
      done = this._moveSelected(onCanvas(this.design, this._sel) ? ARROW_CELLS.get(e.key)! : ARROW_MOVES.get(e.key)!);
    } else if (!e.altKey && !e.ctrlKey && !e.metaKey && ARROW_CELLS.has(e.key) && this._canvas && onCanvas(this.design, this._sel) && arrowKeyHere(t)) {
      // A part placed on a canvas: an arrow moves it a cell, Shift+arrow sizes it.
      e.preventDefault();
      const dir = ARROW_CELLS.get(e.key)!;
      done = e.shiftKey ? this._resizeSelected(dir) : this._moveSelected(dir);
    }
    if (done && follow) this._focusSelection = this._lastSent;
  };

  // ── render ──────────────────────────────────────────────────────────────

  private _renderPalette(): TemplateResult {
    const free = this._free, panel = this._panel;
    const pp = panel ? this._panelPalette() : undefined;
    const items = pp ? pp.items : paletteFor(this._roles, { canvas: this._canvas, free });
    const note = pp ? pp.note : free ? undefined : paletteNote(this._roles);
    if (this._sensorMemo?.src !== this._sensors || this._sensorMemo.withName !== this._withName) {
      this._sensorMemo = { src: this._sensors, withName: this._withName, items: sensorItems(this._sensors, this._withName) };
    }
    const sensors = this._sensorMemo.items;
    const part = (i: PaletteItem): TemplateResult => {
      // A part the chosen slot cannot take stays focusable, says why
      // in its description, and says it again when pressed.
      const no = this._slotRefusal(i);
      return html`
              <li><button type="button" class="part ${this._drag?.kind === 'new' && this._drag.item?.id === i.id && (this._drag.held || this._drag.active) ? 'held' : ''}"
                data-part=${i.id} aria-describedby=${no ? `dz-parts-help dz-why-part-${i.id}` : 'dz-parts-help'}
                aria-disabled=${no ? 'true' : nothing}
                title=${i.group === 'sensor' && (i.named?.entityId ?? i.node.entity) ? `${i.named?.entityId ?? i.node.entity}\n${PART_TITLE}` : PART_TITLE}
                @pointerdown=${(e: PointerEvent) => this._onPalettePointerDown(e, i)}
                @pointermove=${this._onPointerMove} @pointerup=${this._onPointerUp} @pointercancel=${() => this._endDrag()}
                @lostpointercapture=${this._onLostCapture} @touchmove=${this._onPaletteTouchMove}
                @contextmenu=${(e: Event) => { if (this.narrow) e.preventDefault(); }}
                @click=${(e: MouseEvent) => this._onPaletteClick(e, i)}>${i.label}</button>${no
                  ? html`<span class="sr" id="dz-why-part-${i.id}">${no}</span>` : nothing}</li>`;
    };
    return html`
      <section class="palette" aria-labelledby="dz-parts-h" role=${this.narrow ? 'tabpanel' : nothing}
        id=${this.narrow ? 'dz-panel-parts' : nothing} ?hidden=${!panelShown('parts', this.tab, this.narrow, this.collapsed)}>
        <h3 id="dz-parts-h">Parts</h3>
        <p class="sr" id="dz-parts-help">Drag a part onto the tile, or press Enter to add it to the selected part.</p>
        ${this.narrow ? html`<p class="note parts-hint">Tap a part to add it, or hold and drag it onto the tile.</p>` : nothing}
        ${note ? html`<p class="note warn palette-note">${note}</p>` : nothing}
        ${GROUPS.filter(g => panel || !free || g.id !== 'control').map(g => {
          const list = items.filter(i => i.group === g.id);
          return html`
            <h4>${g.label}</h4>
            ${list.length ? html`<ul role="list">${list.map(part)}</ul>`
            : html`<p class="note empty-group">${g.id === 'control' ? 'These devices have nothing to switch or slide.' : 'No devices of this kind report anything else.'}</p>`}`;
        })}
        ${panel ? this._renderRepeat() : nothing}
        ${free && !panel ? this._renderInfo(part) : nothing}
        ${free ? this._renderFrom(part) : nothing}
        ${sensors.length && !free ? html`
          <h4 id="dz-sensors-h">This device's sensors</h4>
          <p class="note sensors-hint">Readings of ${this._benchDevice?.name ?? 'this device'} with no part of their own. A design with one fits this device only.</p>
          <div class="sensors-tools">${sensors.length >= 2 ? html`<button type="button" class="sensors-several" aria-haspopup="dialog"
            @click=${this._openRows}>Add several…</button>` : nothing}<label class="sensor-name"><input type="checkbox" id="dz-sensor-name"
            .checked=${this._withName} @change=${this._onSensorName}>Add with name</label></div>
          <ul role="list" class="sensors" aria-labelledby="dz-sensors-h">${sensors.map(part)}</ul>` : nothing}
      </section>`;
  }

  /** The chosen use's fill (none: the panel draws its blanks empty). */
  private get _fill(): Use['fill'] | undefined {
    return this.useIndex >= 0 ? this.uses[this.useIndex]?.fill : undefined;
  }

  private _sendUses(uses: Use[], index?: number): void {
    this.dispatchEvent(new CustomEvent('hdd-dz-uses', { detail: { uses, ...(index !== undefined ? { index } : {}) }, bubbles: true, composed: true }));
  }

  /** The list blank the part at `path` repeats inside (its nearest Repeating block's `of`). */
  private _listOf(path: string): string | undefined {
    const d = this.design;
    if (!d) return undefined;
    for (let p: string | undefined = parentOf(path); p !== undefined; p = parentOf(p)) {
      const n = nodeAt(d, p);
      if (n?.type === 'each' && typeof n.of === 'string' && n.of !== 'channels') return n.of;
    }
    return undefined;
  }

  /** Reads' New blank…: a blank of the part's kind, labelled after it, and the
   *  part reading it, in one edit. */
  private _onNewBlank = (e: Event): void => {
    const d = (e as CustomEvent<{ path?: string; kind?: BlankKind; label?: string }>).detail;
    if (!this.design || !d?.path || !d.kind) return;
    e.stopPropagation();
    const node = nodeAt(this.design, d.path);
    if (!node) return;
    const a = addBlank(this.design, { kind: d.kind, label: d.label });
    if (!a.ok || !a.name) { this._refuse(a.ok ? NO_CHANGE : a.reason); return; }
    this._commit(updateNode(a.design, d.path, readsPatch(node, { blank: a.name })), d.path,
      () => `${blankLabel(a.design, a.name!)} blank added and read`);
  };

  /** The whole design (the open page's view turned back), which a page's own
   *  edits and the Blanks panel work on. */
  private get _whole(): TileDesign | undefined {
    if (!this.design) return undefined;
    const m = this._wholeMemo;
    if (m && m.view === this.design && m.page === this.page) return m.whole;
    const whole = pageView(this.design, this.page);
    this._wholeMemo = { view: this.design, page: this.page, whole };
    return whole;
  }

  /** `_whole` for the design and page it was last worked out for, so the
   *  Blanks panel is handed the same object until either changes. */
  private _wholeMemo?: { view: TileDesign; page: string; whole: TileDesign };

  /** A panel's pages: Main, each page by title, and + Page. The page pressed
   *  is drawn and edited (`hdd-dz-page { page }`, the shell's). */
  private _renderPages(): TemplateResult {
    const whole = this._whole!;
    return html`
      <div class="page-strip" role="group" aria-label="Pages">
        ${['', ...pageNames(whole)].map(p => html`<button type="button" class="page-btn" data-page=${p} aria-pressed=${p === this.page ? 'true' : 'false'}
          @click=${() => this._turnPage(p)}>${p ? pageTitle(whole, p) : 'Main'}</button>`)}
        <button type="button" class="page-add" @click=${this._addPage}>+ Page</button>
      </div>`;
  }

  private _turnPage(page: string): void {
    if (page === this.page) return;
    this.dispatchEvent(new CustomEvent('hdd-dz-page', { detail: { page }, bubbles: true, composed: true }));
  }

  /** + Page: a page with a Back button (`addPage`), shown at once. */
  private _addPage = (): void => {
    const whole = this._whole;
    if (!whole) return;
    const r = addPage(whole, '');
    if (!this._commitWhole(r, r.ok ? r.page : undefined)) return;
    if (r.ok && r.page) this._announce(`${pageTitle(r.design, r.page)} page added`);
  };

  /** An edit of the whole design (a page added, renamed or removed), and the
   *  page to show after it. */
  private _commitWhole(r: EditResult, page?: string): boolean {
    if (!r.ok) { this._refuse(r.reason); return false; }
    if (sameDesign(r.design, this._whole)) return false;
    this.dispatchEvent(new CustomEvent('hdd-dz-edit', { detail: { design: r.design, full: true, ...(page !== undefined ? { page } : {}) }, bubbles: true, composed: true }));
    return true;
  }

  /** The page settings' Title: one edit. */
  private _onPageTitle = (e: Event): void => {
    const t = (e as CustomEvent<{ title?: string }>).detail?.title;
    const whole = this._whole;
    if (!whole || !this.page || typeof t !== 'string') return;
    e.stopPropagation();
    this._commitWhole(renamePageTitle(whole, this.page, t));
  };

  /** Remove page (cancelable): refused while a button opens the page — the
   *  event cancelled with the reason, which the settings say — else one edit,
   *  and the main page shown. */
  private _onPageRemove = (e: Event): void => {
    const d = (e as CustomEvent<{ reason?: string }>).detail;
    const whole = this._whole;
    if (!whole || !this.page || !d) return;
    e.stopPropagation();
    const title = pageTitle(whole, this.page);
    const r = removePage(whole, this.page);
    if (!r.ok) { d.reason = r.reason; e.preventDefault(); return; }
    const openers = fillOpeners(this.uses, this.page);
    if (this._commitWhole(r, '')) this._announce(pageRemovedText(title, openers));
  };

  /** Shown as: the uses by name, New use…, and the shown use's Rename and
   *  Delete, each opening its form on the line under it. */
  private _renderUses(): TemplateResult {
    const uses = this.uses, at = this.useIndex, form = this._useForm;
    const cur = at >= 0 ? uses[at] : undefined;
    if (this.fixedUse) {
      return html`<div class="use-pick use-fixed"><span class="lbl-t">Shown as</span> <strong class="use-name">${cur?.name ?? ''}</strong></div>`;
    }
    return html`
      <div class="use-pick">
        <label for="dz-use">Shown as</label>
        <select id="dz-use" @change=${(e: Event) => {
          const sel = e.target as HTMLSelectElement;
          if (sel.value === 'new') { sel.value = at >= 0 ? String(at) : ''; this._useForm = 'new'; this._focusUse('#dz-use-name'); return; }
          this._useForm = undefined;
          this.dispatchEvent(new CustomEvent('hdd-dz-use', { detail: { index: Number(sel.value) }, bubbles: true, composed: true }));
        }}>
          ${uses.length ? nothing : html`<option value="" selected>No use</option>`}
          ${uses.map((u, i) => html`<option value=${String(i)} ?selected=${i === at} .selected=${live(i === at)}>${u.name}</option>`)}
          <option value="new">New use…</option>
        </select>
        ${cur ? html`<button type="button" class="use-rename" @click=${() => { this._useForm = 'rename'; this._focusUse('#dz-use-name'); }}>Rename</button>
          <button type="button" class="use-delete" @click=${() => { this._useForm = 'delete'; this._focusUse('.use-form .cancel'); }}>Delete</button>` : nothing}
      </div>
      ${form ? this._renderUseForm(form, cur) : nothing}`;
  }

  private _focusUse(sel: string): void {
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(sel)?.focus());
  }

  private _closeUseForm(focus = '#dz-use'): void {
    this._useForm = undefined;
    this._focusUse(focus);
  }

  private _renderUseForm(form: 'new' | 'rename' | 'delete', cur: Use | undefined): TemplateResult {
    const keys = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this._closeUseForm(); } };
    if (form === 'delete' && cur) {
      return html`
        <div class="use-form" role="group" aria-label="Delete use" @keydown=${keys}>
          <p class="note">Delete the use ${cur.name}? A display that has its config pasted keeps showing it.</p>
          <button type="button" class="danger confirm" @click=${() => { this._closeUseForm(); this._sendUses(removeUse(this.uses, this.useIndex), Math.max(0, this.useIndex - 1)); }}>Delete</button>
          <button type="button" class="cancel" @click=${() => this._closeUseForm()}>Cancel</button>
        </div>`;
    }
    const rename = form === 'rename' && !!cur;
    const rooms = panelRooms(this.hass as unknown as RoomRegistry);
    const go = (): void => {
      const name = (this.renderRoot.querySelector<HTMLInputElement>('#dz-use-name')?.value ?? '').trim();
      if (rename) {
        const r = renameUse(this.uses, this.useIndex, name);
        if (!r.ok) { this._refuse(r.reason); return; }
        this._closeUseForm();
        this._sendUses(r.uses);
        return;
      }
      const area = this.renderRoot.querySelector<HTMLSelectElement>('#dz-use-room')?.value ?? '';
      const room = rooms.find(a => a.id === area);
      const fill = area ? roomFill(this.hass as never, area, this.design!).fill : {};
      const next = addUse(this.uses, name || room?.name || '', fill);
      this._closeUseForm();
      this._sendUses(next, next.length - 1);
    };
    return html`
      <form class="use-form" aria-label=${rename ? 'Rename use' : 'New use'} @keydown=${keys} @submit=${(e: Event) => { e.preventDefault(); go(); }}>
        <label for="dz-use-name">Name</label>
        <input id="dz-use-name" type="text" autocomplete="off" .value=${rename ? cur!.name : ''} placeholder=${rename ? '' : 'The room\'s name'}>
        ${rename ? nothing : html`<label for="dz-use-room">From</label>
          <select id="dz-use-room"><option value="">Empty</option>${rooms.map(a => html`<option value=${a.id}>A room: ${a.name}</option>`)}</select>`}
        <button type="submit" class="primary make">${rename ? 'Rename' : 'Make'}</button>
        <button type="button" class="cancel" @click=${() => this._closeUseForm()}>Cancel</button>
      </form>`;
  }

  /** Parts' Repeating block: added at once when there is one list blank; with
   *  none it offers to make one (a kind picker, every kind but text), with
   *  several it asks which. A text list (YAML) is never offered: nothing fills it. */
  private _renderRepeat(): TemplateResult {
    const lists = Object.entries(this.design?.blanks ?? {}).filter(([, b]) => b?.list === true && LIST_KINDS.includes(b.kind));
    const ask = this._repeatAsk;
    const add = (name: string, kind: BlankKind, design = this.design!): void => {
      this._repeatAsk = undefined;
      const at = firstFree(design, REPEAT_SIZE.w, REPEAT_SIZE.h);
      if (!at) { this._refuse(FULL); return; }
      if (this._commit(placePart(design, repeatPart(name, kind), at), undefined, () => `Repeating block over ${blankLabel(design, name)} added`)) this._tabEvent({ kind: 'add' });
    };
    return html`
      <div class="repeat">
        <button type="button" class="part repeat-block" aria-expanded=${ask ? 'true' : 'false'}
          @click=${() => {
            if (lists.length === 1) { add(lists[0][0], lists[0][1].kind); return; }
            this._repeatAsk = ask ? undefined : lists.length ? 'which' : 'make';
            this._focusUse('.repeat-ask select');
          }}>Repeating block</button>
        ${ask ? html`
          <div class="repeat-ask" role="group" aria-label=${ask === 'make' ? 'Make a list to repeat' : 'Which list it repeats'}
            @keydown=${(e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this._repeatAsk = undefined; this._focusUse('.repeat-block'); } }}>
            <p class="note">${ask === 'make' ? 'A repeating block shows a part for each item of a list blank. Make one of:' : 'Repeats:'}</p>
            <select aria-label=${ask === 'make' ? 'Kind of the new list' : 'The list it repeats'}>
              ${ask === 'make' ? LIST_KINDS.map(k => html`<option value=${k}>${KIND_WORDS[k]}</option>`)
                : lists.map(([n]) => html`<option value=${n}>${blankLabel(this.design!, n)}</option>`)}
            </select>
            <button type="button" class="primary repeat-add" @click=${(e: Event) => {
              const v = ((e.currentTarget as HTMLElement).parentElement!.querySelector('select') as HTMLSelectElement).value;
              if (ask === 'which') { const b = this.design!.blanks![v]; if (b) add(v, b.kind); return; }
              const kind = v as BlankKind;
              const a = addBlank(this.design!, { kind, label: `${KIND_WORDS[kind]}s`, list: true });
              if (!a.ok || !a.name) { this._refuse(a.ok ? NO_CHANGE : a.reason); return; }
              add(a.name, kind, a.design);
            }}>Add</button>
            <button type="button" class="repeat-cancel" @click=${() => { this._repeatAsk = undefined; this._focusUse('.repeat-block'); }}>Cancel</button>
          </div>` : nothing}
      </div>`;
  }

  private _renderPicker(nav: TemplateResult): TemplateResult {
    const list = this._kindDevices;
    if (this._panel) {
      const screen = screenOf(this.design);
      const scaled = this._fit < 1;
      return html`
        <div class="panel-lines">
        <div class="picker">
          <p class="note panel-bench">${screenText(screen)}${scaled || this._full ? html` · shown at <span class="panel-scale">${scaleText(this._scale)}</span>` : nothing}</p>
          ${scaled || this._full ? html`<label class="layout-switch full-switch"><input type="checkbox" id="dz-panel-full" .checked=${this._full}
            @change=${this._onFull}>100 %</label>` : nothing}
        </div>
        ${this._renderUses()}
        ${this._renderPages()}
        ${nav}
        </div>`;
    }
    if (this._free) {
      return html`
        <div class="picker">
          <p class="note free-bench">A free tile belongs to no device.</p>
          ${this._canvas ? nothing : html`<label class="layout-switch"><input type="checkbox" id="dz-layout" .checked=${this._layout}
            @change=${this._onLayoutSwitch}>Show layout</label>`}
        </div>`;
    }
    return html`
      <div class="picker">
        <label for="dz-device">Device</label>
        <select id="dz-device" data-value=${this._deviceId} ?disabled=${!list.length}
          @change=${(e: Event) => { this._deviceId = (e.target as HTMLSelectElement).value; this._userPicked = true; this._settled = false; }}>
          ${list.length ? list.map(d => html`
            <option value=${d.device_id} ?selected=${d.device_id === this._deviceId}>${d.name} · ${roomLabel(d.area ?? '')}</option>`)
          : html`<option value="">No device of this kind</option>`}
        </select>
        ${this._canvas ? nothing : html`<label class="layout-switch"><input type="checkbox" id="dz-layout" .checked=${this._layout}
          @change=${this._onLayoutSwitch}>Show layout</label>`}
      </div>`;
  }

  /** The entity id a part reads by id, for its row's and crumb's tooltip: the
   *  visible name may be cut, so the whole id stays one hover away. */
  private _entityAt(path: string): string | undefined {
    return this.design ? nodeAt(this.design, path)?.entity : undefined;
  }

  /** Add from a device's parts for the chosen device (none before one is
   *  chosen): its readings and switches as Parts items — and on a free tile its
   *  buttons, sliders and thermostats, one part each (`controlItems`) — and its
   *  readings as "Add several…" lists them. A caption is the entity's label, with the
   *  device's name before it when both boxes are ticked (`captionText`). Kept
   *  as the same objects while the lists and the boxes are. */
  private _fromParts(): { src: Addable; readings: PaletteItem[]; switches: PaletteItem[]; buttons: PaletteItem[]; sliders: PaletteItem[];
    thermostats: PaletteItem[]; rows: DeviceSensor[] } {
    const src = this._from ? this._reg.addable(this.hass, this._from.id) : NO_ADDABLE;
    const withDevice = this._withName && this._withDevice;
    const name = this._from?.id ? this._reg.deviceName(this.hass, this._from.id) : undefined;
    const m = this._fromMemo;
    if (m && m.src === src && m.withName === this._withName && m.withDevice === withDevice && m.name === name) return m;
    const caption = (e: AddableEntity): string => captionText(e, name, withDevice);
    const next = {
      src, withName: this._withName, withDevice, name,
      readings: fromDeviceItems(src.readings, this._withName, this.design, caption),
      // On a panel each control is its panel part, alone (`panelFromItems`).
      switches: this._panel ? panelFromItems({ readings: [], switches: src.switches }, false, this.design, caption, this.hass?.states as never)
        : fromDeviceItems(src.switches, this._withName, this.design, caption),
      // A panel has them as its Controls already.
      buttons: this._panel ? [] : controlItems(src.buttons, this._withName, this.design, caption),
      sliders: this._panel ? [] : controlItems(src.sliders, this._withName, this.design, caption),
      thermostats: this._panel ? [] : controlItems(src.thermostats, this._withName, this.design, caption),
      rows: src.readings.map(e => ({ ...e, label: captionText(e, name, withDevice) })),
    };
    this._fromMemo = next;
    return next;
  }

  /** A device chosen in Add from a device (`null`: the entities on no device):
   *  its parts shown, focus on "← All devices". */
  private _chooseFrom(id: string | null): void {
    this._from = { id };
    this._focusBack = true;
    this._slotWhy = undefined;
  }

  /** "← All devices": the list again, with focus on the device left. */
  private _backFrom = (): void => {
    this._focusFrom = this._from?.id ?? null;
    this._from = undefined;
    this._slotWhy = undefined;
  };

  private _onFind = (e: Event): void => {
    this._find = (e.target as HTMLInputElement).value;
  };

  /** Up and Down move between the search field and the device rows; Home and
   *  End to the first and last row. Tab moves as always. */
  private _onFromKey = (e: KeyboardEvent): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // Escape in the search clears it and stops there: further up it is the
    // designer's Close. An empty field lets it through.
    if (e.key === 'Escape') {
      if ((e.composedPath()[0] as HTMLElement | undefined)?.id !== 'dz-find' || !this._find) return;
      e.preventDefault();
      e.stopPropagation();
      this._find = '';
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const t = e.composedPath()[0] as HTMLElement | undefined;
    const rows = [...this.renderRoot.querySelectorAll<HTMLElement>('.from-devices .from-device')];
    if (!rows.length || !t) return;
    const search = t.id === 'dz-find';
    if (search && (e.key === 'Home' || e.key === 'End')) return;
    const at = rows.indexOf(t);
    if (!search && at < 0) return;
    let next: HTMLElement | undefined;
    if (e.key === 'Home') next = rows[0];
    else if (e.key === 'End') next = rows[rows.length - 1];
    else if (e.key === 'ArrowDown') next = search ? rows[0] : rows[Math.min(at + 1, rows.length - 1)];
    else next = search ? undefined : at === 0 ? this.renderRoot.querySelector<HTMLElement>('#dz-find') ?? undefined : rows[at - 1];
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    next.focus();
  };

  private _onWithDevice = (e: Event): void => {
    const box = e.target as HTMLInputElement;
    if (!this._withName) {
      // Unavailable until Add with name is ticked: the box stays as it was and says why.
      box.checked = this._withDevice;
      this._sayWithDeviceWhy();
      return;
    }
    this._withDevice = box.checked;
    writeSensorDeviceName(browserStorage(), this._withDevice);
    this._slotWhy = undefined;
  };

  /** The reason under Include device name, emptied first so a second press says it again. */
  private _sayWithDeviceWhy(): void {
    this._withDeviceWhy = '';
    void this.updateComplete.then(() => { if (!this._withName) this._withDeviceWhy = WITH_DEVICE_WHY; });
  }

  /** A free tile's House info: every house info item as a part, under House
   *  and System (`INFO_GROUPS`), with the Add with name box (the same choice as
   *  Add from a device's). */
  private _renderInfo(part: (i: PaletteItem) => TemplateResult): TemplateResult {
    if (this._infoMemo?.withName !== this._withName) {
      this._infoMemo = { withName: this._withName, items: infoItems(this._withName, this.design) };
    }
    const items = this._infoMemo.items;
    return html`
      <h4 id="dz-info-h">House info</h4>
      <div class="info-tools"><label class="info-name"><input type="checkbox" id="dz-info-name"
        .checked=${this._withName} @change=${this._onSensorName}>Add with name</label></div>
      ${INFO_GROUPS.map(g => html`
        <h5 id="dz-info-${g.id}">${g.label}</h5>
        <ul role="list" class="info-parts" aria-labelledby="dz-info-${g.id}">${items.filter(i => g.keys.includes(i.id.slice(5) as InfoKey)).map(part)}</ul>`)}`;
  }

  /** The rooms the card's devices are in, the same array while the devices are. */
  private _rooms(): string[] {
    const devices = this._fc.devices(this.hass, this.config);
    if (this._roomsMemo?.devices !== devices) this._roomsMemo = { devices, rooms: infoRoomNames(devices) };
    return this._roomsMemo.rooms;
  }

  /** A free tile's Add from a device: the search and the device list, or the
   *  chosen device's Readings and Switches as parts. */
  private _renderFrom(part: (i: PaletteItem) => TemplateResult): TemplateResult {
    const header = html`<h4 id="dz-from-h">${FROM_HEADING}</h4>`;
    if (!this._from) {
      const all = this._reg.list(this.hass);
      const rows = matchDevices(all.devices, this._find);
      const loose = all.loose && looseShown(this._reg.addable(this.hass, null), this._find);
      return html`${header}
        <div class="from" @keydown=${this._onFromKey}>
          <label class="find" for="dz-find">${FIND_LABEL}</label>
          <input id="dz-find" type="search" autocomplete="off" spellcheck="false" placeholder=${FIND_PLACEHOLDER}
            aria-controls="dz-from-list" .value=${live(this._find)} @input=${this._onFind}>
          ${rows.length || loose ? html`
            <ul role="list" class="from-devices" id="dz-from-list" aria-labelledby="dz-from-h">${rows.map(d => html`
              <li><button type="button" class="from-device" data-from=${d.id} @click=${() => this._chooseFrom(d.id)}>${d.name}${d.area
                ? html`<span class="area"> · ${d.area}</span>` : nothing}</button></li>`)}${loose ? html`
              <li><button type="button" class="from-device loose" data-from="" @click=${() => this._chooseFrom(null)}>${NOT_ON_DEVICE}</button></li>` : nothing}
            </ul>` : html`<p class="note from-none" role="status">${NO_MATCH}</p>`}
        </div>`;
    }
    const { readings, switches, buttons, sliders, thermostats, rows } = this._fromParts();
    const list = (id: string, head: string, items: PaletteItem[]): TemplateResult | typeof nothing => (items.length ? html`<h5 id="dz-from-${id}">${head}</h5>
            <ul role="list" class="sensors from-${id}" aria-labelledby="dz-from-${id}">${items.map(part)}</ul>` : nothing);
    const name = this._from.id === null ? NOT_ON_DEVICE : this._reg.deviceName(this.hass, this._from.id) ?? '';
    const offWhy = !this._withName;
    return html`${header}
      <div class="from chosen">
        <button type="button" class="from-back" @click=${this._backFrom}>${BACK_LABEL}</button>
        <p class="from-name" id="dz-from-name">${name}</p>
        ${readings.length || switches.length || buttons.length || sliders.length || thermostats.length ? html`
          <div class="sensors-tools">${rows.length >= 2 ? html`<button type="button" class="sensors-several" aria-haspopup="dialog"
            @click=${this._openRows}>Add several…</button>` : nothing}<label class="sensor-name"><input type="checkbox" id="dz-sensor-name"
            .checked=${this._withName} @change=${this._onSensorName}>Add with name</label><label class="sensor-device ${offWhy ? 'off' : ''}"><input type="checkbox"
            id="dz-sensor-device" .checked=${live(this._withDevice)} aria-disabled=${offWhy ? 'true' : nothing}
            aria-describedby=${offWhy ? 'dz-sensor-device-why' : nothing} @change=${this._onWithDevice}>${WITH_DEVICE}</label></div>
          ${offWhy ? html`<p class="note sensor-device-why" id="dz-sensor-device-why">${WITH_DEVICE_WHY}</p>` : nothing}
          <span class="sr" role="status">${this._withDeviceWhy}</span>
          ${readings.length ? html`<h5 id="dz-from-readings">${READINGS_HEADING}</h5>
            <ul role="list" class="sensors from-readings" aria-labelledby="dz-from-readings">${readings.map(part)}</ul>` : nothing}
          ${switches.length ? html`<h5 id="dz-from-switches">${this._panel ? PANEL_CONTROLS_HEADING : SWITCHES_HEADING}</h5>
            <ul role="list" class="sensors from-switches" aria-labelledby="dz-from-switches">${switches.map(part)}</ul>` : nothing}
          ${list('buttons', BUTTONS_HEADING, buttons)}${list('sliders', SLIDERS_HEADING, sliders)}${list('thermostats', THERMOSTATS_HEADING, thermostats)}`
        : html`<p class="note from-nothing">${NOTHING_HERE}</p>`}
      </div>`;
  }

  /** The device on the workbench. */
  private get _benchDevice(): HADevice | undefined {
    return this._kindDevices.find(d => d.device_id === this._deviceId);
  }

  /** The lines under the tile for a design that reads entities by id: it fits
   *  their device only (`tiedNote`), and — when that is not the device on the
   *  workbench — which parts read another device's sensors (`foreignSensorNote`). */
  private _tiedNotes(): { tied?: string; foreign?: string } {
    const key = [this.design, this._benchDevice, this._owners, this._names];
    const m = this._tiedMemo;
    if (m && m.key.every((v, i) => v === key[i])) return m.v;
    const v = this._tie.ids.length && !this._free ? {
      tied: tiedNote(this._tie),
      foreign: foreignSensorNote(this.design, this._benchDevice, this._owners, this._names),
    } : {};
    this._tiedMemo = { key, v };
    return v;
  }

  /** On a free tile, what Reads lists for the selected part bound to an entity:
   *  the readings (a value, a bar) or the switches (a toggle) of that entity's
   *  device, or of the entities on no device (`readsListFor`); and their ids,
   *  each named as Add from a device names it. The same objects while equal. */
  private _freeReads(sel: string | undefined): { list: DeviceSensor[]; own: ReadonlySet<string> } {
    const n = sel && this.design ? nodeAt(this.design, sel) : undefined;
    // A panel's Button, Stepper, Slider and Switch read from every entity of
    // their kind Home Assistant has (`panelReads`).
    const pr = this._panel && n ? this._panelReadsFor(n.type, n.type === 'slider' ? n.of : undefined, n.entity) : undefined;
    const lists = !pr && n?.entity ? this._reg.addable(this.hass, this._reg.ownerOf(this.hass, n.entity)) : NO_ADDABLE;
    // A panel's value or bar reading a blank: This entity… starts on a sensor.
    const loose = !pr && this._panel && n && !n.entity && (n.type === 'value' || n.type === 'bar') ? this._panelSensors() : undefined;
    const list = pr ?? loose ?? readsListFor(lists, n?.type) ?? [];
    if (this._freeReadsMemo?.list !== list) this._freeReadsMemo = { list, own: new Set(list.map(e => e.entityId)) };
    return this._freeReadsMemo;
  }

  /** Every sensor Home Assistant has, by name, the same list while the states are. */
  private _panelSensors(): DeviceSensor[] {
    const states = this.hass?.states;
    const had = this._sensorsAll;
    if (had && had.states === states) return had.list;
    const list = kindEntities(states as never, 'sensor').map(e => ({ entityId: e.id, label: e.label, diagnostic: false, numeric: true }));
    this._sensorsAll = { states, list };
    return list;
  }

  private _sensorsAll?: { states: unknown; list: DeviceSensor[] };

  /** `panelReads` for a part of `type` (a slider's by what it sets, `of`; the
   *  entity it reads, `current`, kept), the same list while the states are. */
  private _panelReadsFor(type: string, of?: string, current?: string): DeviceSensor[] | undefined {
    const states = this.hass?.states;
    const m = this._panelReadsMemo;
    if (m && m.states === states && m.type === type && m.of === of && m.current === current) return m.list;
    // A push that changes no id, name or (for a slider) what a light or fan can
    // set keeps the list it had, sorting nothing.
    const key = pressKey(states as never, type === 'slider');
    if (m && m.key === key && m.type === type && m.of === of && m.current === current) { m.states = states; return m.list; }
    const list = panelReads(type, states as never, { of, current });
    if (!list) return undefined;
    const kept = m && m.type === type && m.of === of && m.current === current && sameSensors(m.list, list) ? m.list : list;
    this._panelReadsMemo = { states, key, type, of, current, list: kept };
    return kept;
  }

  /** Parts on a panel (`panelPaletteItems`), each reading the first entity of
   *  its kind; the same objects while the states are. */
  private _panelPalette(): { items: PaletteItem[]; note?: string } {
    const states = this.hass?.states;
    if (this._panelParts?.states !== states) {
      const picks = panelPicks(states as never);
      const items = panelPaletteItems(picks, states as never), note = panelPaletteNote(picks);
      // The same parts as the last push: the objects it had, so nothing in Parts changes.
      const had = this._panelParts;
      const same = had && had.note === note && JSON.stringify(had.items) === JSON.stringify(items);
      this._panelParts = same ? { ...had, states } : { states, items, note };
    }
    return this._panelParts!;
  }

  /** The workbench device's entity ids, the same Set while the device is. */
  private _ownIds(): ReadonlySet<string> {
    const device = this._benchDevice;
    if (!this._ownMemo || this._ownMemo.device !== device) {
      this._ownMemo = { device, ids: new Set((device?.entities ?? []).map(e => e.entity_id)) };
    }
    return this._ownMemo.ids;
  }

  /** The columns of the grid the chosen device's tile sits in (`spanColumns`). */
  private _columns(): number {
    return spanColumns(this.config, this._kindDevices.find(d => d.device_id === this._deviceId)?.area);
  }

  /** One line about the tile when it is not simply the design. */
  private _tileStatus(): string {
    if (!this.design) return '';
    if (this._free) {
      if (!cardDefined(this._panel ? PANEL_TAG : undefined)) return 'The card is not loaded on this page, so the tile cannot be shown.';
      // compiledFor: validated once per design object, not on every render of a drag.
      const fv = compiledFor(this.design);
      return fv.ok ? '' : designErrorText(this.design, fv.errors, this._names);
    }
    if (!this._kindDevices.length) {
      return 'There is no device of this kind on this dashboard, so there is no tile to design on. The outline and the parts still work.';
    }
    if (!cardDefined()) return 'The card is not loaded on this page, so the tile cannot be shown.';
    const v = compiledFor(this.design);
    if (!v.ok) return designErrorText(this.design, v.errors, this._names);
    const device = this._kindDevices.find(d => d.device_id === this._deviceId);
    if (this._settled && !this._drawn) {
      return `None of this design's parts apply to ${device?.name ?? 'this device'}, so the card draws its normal tile.`;
    }
    // Parts bound to a reading this device lacks: the card leaves them out.
    // Worked out again only when the design, the device, the config or the
    // states change — not on every pointer move of a drag.
    if (!device || !this.hass) return '';
    const key = [this.design, device, this.hass.states, this.config];
    const m = this._missing;
    if (m && m.key.length === key.length && m.key.every((v, i) => v === key[i])) return m.line;
    const roles = resolveRoles(device, (this.hass.states ?? {}) as States, this.config ?? ({} as Config));
    const line = missingLine(this.design, roles, device.name) ?? '';
    this._missing = { key, line };
    return line;
  }

  private _renderStage(): TemplateResult {
    const sel = this._sel;
    // With nothing selected the one crumb "Tile" (the Tile settings), so the
    // crumb a person pressed to get there is still there, focused and current.
    const crumbs = breadcrumb(this.design, sel, this._names, this.page);
    const canvas = this._canvas;
    const drawn = canvas ? this._canvasRects(this._rects) : this._rects;
    const resizing = this._resizing;
    const rootBox = canvas ? this._rootBox(this._rects) : undefined;
    // While a corner is dragged the selection is drawn at the last size that fits.
    const outlines = resizing && rootBox ? [{ path: resizing.path, rect: boxOf(resizing.last, rootBox, this._rows) }]
      : sel ? drawn.filter(r => r.path === sel).map(r => ({ path: r.path, rect: this._target(r.path, r.rect) })) : [];
    const handles = canvas && sel && onCanvas(this.design, sel) && !this._drag?.active ? outlines[0]?.rect : undefined;
    const status = this._tileStatus();
    const hasTile = (this._free || this._kindDevices.length > 0) && cardDefined(this._panel ? PANEL_TAG : undefined);
    const empty = this._panel && !this.uses.length && Object.keys(this.design?.blanks ?? {}).length ? BLANKS_EMPTY : undefined;
    // The tile stays one cell wide here; a wider design says how wide it is.
    const wide = hasTile && !this._free ? spanBenchNote((this._draft ?? this.design)?.tile?.span, this._columns()) : undefined;
    const { tied, foreign } = this._tiedNotes();
    // A panel's crumbs share its lines above it (on a phone, one wrapping line).
    const nav = html`
        <nav class="crumbs" aria-label="Selected part">
          <ol>${crumbs.map((c, i) => html`
            <li>${i ? html`<span class="crumb-sep" aria-hidden="true">›</span>` : nothing}<button type="button" class="quiet crumb"
              data-path=${c.path} aria-current=${i === crumbs.length - 1 ? 'true' : 'false'}
              @click=${() => { this._pick(i === 0 ? undefined : c.path); this._tabEvent({ kind: 'crumb' }); }}>${hoverText(c.label, this._entityAt(c.path))}</button></li>`)}</ol>
        </nav>`;
    return html`
      <section class="stage" aria-label="Tile">
        ${this._renderPicker(nav)}
        ${this._panel ? nothing : nav}
        ${hasTile && this._panel ? this._renderPanelWrap(outlines, handles) : hasTile ? html`
          <div class="tile-wrap ${this._drag?.active ? 'dragging' : ''} ${this._overSelf ? 'no-drop' : ''} ${canvas ? 'canvas' : ''}">
            <div class="tile-host"></div>
            ${this._renderOverlay(canvas, outlines, handles)}
          </div>` : nothing}
        ${canvas ? html`<p class="sr" id="dz-tile-help">The tile cannot be read by a screen reader. Select its parts in the
          outline, which lists them row by row; Delete removes the selected part; an arrow key moves a part on the canvas one
          cell and Shift with an arrow key makes it a cell wider, narrower, higher or lower, from the tile or the part's row in
          the outline; its Column, Row, Width and Height settings place and size it; and Enter on a part in the list adds it at
          the first free place, or into the selected row, column, grid or Per channel block.</p>` : html`<p class="sr" id="dz-tile-help">The tile cannot be read by a screen reader. Select its parts in the outline;
          Delete removes the selected part; Alt with Up or Down moves it among its neighbours, Alt with Left moves it out of
          the row, column, grid or Per channel block it is in and Alt with Right into the one beside it; and Enter on a part
          in the list adds it.</p>`}
        ${status ? html`<p class="note warn tile-status" role="status">${status}</p>` : nothing}
        ${empty ? html`<p class="note tile-status blanks-empty" role="status">${empty}</p>` : nothing}
        ${wide ? html`<p class="note tile-status tile-wide" role="status">${wide}</p>` : nothing}
        ${tied ? html`<p class="note tile-status tile-tied" role="status">${tied}</p>` : nothing}
        ${foreign ? html`<p class="note warn tile-status tile-foreign" role="status">${foreign}</p>` : nothing}
        ${hasTile && this._layout && !canvas ? html`<p class="note tile-status layout-note">Layout view adds space between parts. Preview shows the real tile.</p>` : nothing}
        <p class="refusal ${this._said ? 'said' : ''}" role="status" aria-live="polite">${this._refusal}</p>
      </section>`;
  }

  /** The overlay over the drawn card: it takes every pointer, and draws the
   *  cells, the layout view, the selection, the handles and the drop markers. */
  private _renderOverlay(canvas: boolean, outlines: Array<{ path: string; rect: Rect }>, handles: Rect | undefined): TemplateResult {
    return html`
            <div class="overlay" tabindex="0" role="group" aria-label=${this._panel ? 'Panel preview' : 'Tile preview'} aria-describedby="dz-tile-help"
              @pointerdown=${(e: PointerEvent) => this._onOverlayPointerDown(e)}
              @pointermove=${this._onPointerMove} @pointerup=${this._onPointerUp} @pointercancel=${() => this._endDrag()}
              @lostpointercapture=${this._onLostCapture}>
              ${canvas ? this._renderCells() : nothing}
              ${this._marksShown && this.design ? this._renderLayout() : nothing}
              ${outlines.map(o => html`<div class="sel" style="left:${o.rect.x}px;top:${o.rect.y}px;width:${o.rect.width}px;height:${o.rect.height}px"></div>`)}
              ${handles ? this._renderHandles(handles) : nothing}
              ${this._marker ? html`<div class="marker" style="left:${this._marker.x}px;top:${this._marker.y}px;width:${this._marker.width}px;height:${this._marker.height}px"></div>` : nothing}
              ${this._cellMarker ? html`<div class="marker cells ${this._cellMarker.refused ? 'refused' : ''}"
                style="left:${this._cellMarker.rect.x}px;top:${this._cellMarker.rect.y}px;width:${this._cellMarker.rect.width}px;height:${this._cellMarker.rect.height}px"></div>` : nothing}
            </div>`;
  }

  /** A panel on the workbench: the panel card at its screen's pixels, scaled
   *  down to fit (a CSS transform, so `designRects()` gives the drawn, scaled
   *  rectangles and hit-testing needs nothing else), or at 100 % in a box that
   *  scrolls. The overlay sits on the scaled box. */
  private _renderPanelWrap(outlines: Array<{ path: string; rect: Rect }>, handles: Rect | undefined): TemplateResult {
    const screen = screenOf(this.design);
    const s = this._scale;
    return html`
      <div class="tile-wrap canvas panel ${this._full ? 'full' : ''} ${this._drag?.active ? 'dragging' : ''} ${this._overSelf ? 'no-drop' : ''}">
        <div class="panel-frame" style="width:${screen.width * s}px;height:${screen.height * s}px">
          <div class="tile-host" style="width:${screen.width}px;height:${screen.height}px;transform:scale(${s})"></div>
          ${this._renderOverlay(true, outlines, handles)}
        </div>
      </div>`;
  }

  /** The 100 % switch: the panel at its screen's own pixels, scrolling. */
  private _onFull = (e: Event): void => {
    this._full = (e.target as HTMLInputElement).checked;
  };

  /** The selected canvas part's four corner handles, on its box (overlay
   *  coordinates). Pointer only, and hidden from assistive technology: the keys
   *  (Shift with an arrow) and the Width and Height settings size it too. Each
   *  takes presses over `handleHitBox`: centred on its corner outward, but never
   *  more than a quarter of the box inward, so the part's middle moves it. */
  private _renderHandles(box: Rect): TemplateResult {
    const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
    const size = this.narrow || coarse ? HANDLE_HIT_COARSE : HANDLE_HIT;
    return html`${CORNERS.map(c => {
      const h = handleHitBox(box, c, size);
      return html`<div class="handle ${c}" data-corner=${c} aria-hidden="true"
      style="left:${h.rect.x}px;top:${h.rect.y}px;width:${h.rect.width}px;height:${h.rect.height}px;--dot-x:${h.dot.x}px;--dot-y:${h.dot.y}px"
      @pointerdown=${(e: PointerEvent) => this._onHandleDownCorner(e, c)} @pointermove=${this._onHandleMoveCorner}
      @pointerup=${this._onHandleUpCorner} @pointercancel=${this._onHandleCancelCorner}
      @lostpointercapture=${this._onHandleCancelCorner}></div>`;
    })}`;
  }

  /** A canvas's cells as faint dots, over the canvas and the room under it
   *  (new rows), from the canvas's own rectangle: a dot at each cell corner. */
  private _renderCells(): TemplateResult | typeof nothing {
    const root = this._rects.find(r => r.path === 'root')?.rect;
    const box = this._tileBox;
    if (!root || !(root.width > 0)) return nothing;
    const cell = root.width / CANVAS_COLUMNS;
    // A panel's cells share its height, and its canvas has no room under it.
    const rows = this._rows;
    const high = rows ? root.height / rows : cell;
    const bottom = rows ? root.y + root.height : Math.max(root.y + root.height, box ? box.height : 0);
    return html`<div class="cells" aria-hidden="true"
      style="left:${root.x}px;top:${root.y}px;width:${root.width}px;height:${bottom - root.y}px;--cell:${cell}px;--cell-w:${cell}px;--cell-h:${high}px"></div>`;
  }

  /**
   * Where a slot's button is drawn and hit: its rect, grown to `SLOT_MIN`. It grows from the stand-in's start — along a row or a grid from
   * its left edge, down a column from its top — into the room after the last
   * part, rather than over it, and stays inside `box` (the overlay, in the same
   * coordinates), so the page never scrolls sideways.
   */
  private _placeSlot(s: LayoutSlot, box?: Rect): Rect {
    const least = SLOT_MIN;
    const r = s.rect;
    const width = Math.max(r.width, least), height = Math.max(r.height, least);
    const axis = s.parent === 'root' ? 'column' : axisOf(this.design ? nodeAt(this.design, s.parent) : undefined);
    let x = axis === 'row' || axis === 'grid' ? r.x : r.x - (width - r.width) / 2;
    let y = axis === 'column' ? r.y : r.y - (height - r.height) / 2;
    if (box && width <= box.width) x = Math.min(Math.max(x, box.x), box.x + box.width - width);
    if (box && height <= box.height) y = Math.min(Math.max(y, box.y), box.y + box.height - height);
    return { x, y, width, height };
  }

  /**
   * The layout view on the overlay: an outline round every row, column, grid and
   * Per channel block, shaded by depth, with its name on its top edge (on the
   * left at even depths, on the right at odd ones, so nested names do not sit on
   * each other), and a dashed "+" button at each place the next part can go. The
   * outlines are hidden from assistive technology — the outline list already
   * names every container —; the slots are buttons named for their place, after
   * the tile in the tab order. During a drag, a container that cannot take the
   * part is dimmed, with its slot.
   */
  private _renderLayout(): TemplateResult {
    const { marks, slots } = this._layoutNow();
    const refused = this._refusedByDrag();
    const chosen = this._slot;
    const box = this._tileBox && { ...this._tileBox };
    const place = (s: LayoutSlot): Rect => this._placeSlot(s, box);
    return html`
      ${marks.map(m => html`<div class="lm d${Math.min(m.depth, 3)} ${m.depth % 2 ? 'odd' : ''} ${refused.has(m.path) ? 'refuses' : ''}" aria-hidden="true"
        data-path=${m.path} style="left:${m.rect.x}px;top:${m.rect.y}px;width:${m.rect.width}px;height:${m.rect.height}px"><span class="lm-label">${m.label}</span></div>`)}
      ${slots.map(s => {
        const r = place(s);
        const on = !!chosen && chosen.parent === s.parent && chosen.index === s.index;
        return html`<button type="button" class="slot ${on ? 'chosen' : ''} ${refused.has(s.parent) ? 'refuses' : ''}" data-parent=${s.parent} data-index=${s.index}
          aria-label=${s.label} aria-pressed=${on ? 'true' : 'false'} title=${s.label}
          style="left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px"
          @pointerdown=${(e: PointerEvent) => e.stopPropagation()}
          @click=${() => this._chooseSlot(s)}>+</button>`;
      })}`;
  }

  /** Up, down, out, in and Remove under the selected outline row — the touch
   *  way to move or remove a part, and the keys' twins (`partMove`, `deletePart`).
   *  One that cannot act stays focusable (`aria-disabled`), its reason is its
   *  description, and pressing it says the reason and does nothing. */
  private _renderMoves(path: string, depth: number): TemplateResult | typeof nothing {
    const { buttons, remove } = this._moveButtons(path);
    if (!buttons.length && !remove) return nothing;
    const why = (id: string, b: { disabled: boolean; reason?: string }) =>
      b.disabled ? html`<span class="sr" id="dz-why-${id}">${b.reason ?? NO_CHANGE}</span>` : nothing;
    return html`
      <div class="moves" role="group" aria-label="Move or remove" style="padding-left:${8 + Math.min(depth, 3) * 12}px">
        ${buttons.map(b => html`<button type="button" class="move" data-dir=${b.dir} aria-label=${b.name}
          aria-disabled=${b.disabled ? 'true' : nothing} aria-describedby=${b.disabled ? `dz-why-${b.dir}` : nothing} title=${b.name}
          @click=${() => (b.disabled ? this._refuse(b.reason ?? NO_CHANGE) : this._onMoveButton(b.dir))}>${b.glyph}</button>`)}
        ${remove ? html`<button type="button" class="move remove" data-dir="remove" aria-label=${remove.name}
          aria-disabled=${remove.disabled ? 'true' : nothing} aria-describedby=${remove.disabled ? 'dz-why-remove' : nothing} title=${remove.name}
          @click=${() => (remove.disabled ? this._refuse(remove.reason ?? NO_CHANGE) : this._onRemove(false))}>Remove</button>` : nothing}
        ${buttons.map(b => why(b.dir, b))}${remove ? why('remove', remove) : nothing}
      </div>`;
  }

  private _renderSide(): TemplateResult {
    const sel = this._sel;
    const rows = this._canvas ? canvasOutline(this.design, this._names, this.page) : outlineOf(this.design, this._names);
    const narrow = this.narrow, shut = this.collapsed;
    return html`
      <section class="side" aria-label="Outline and settings"
        ?hidden=${!panelShown('outline', this.tab, narrow, shut) && !panelShown('settings', this.tab, narrow, shut)
          && !(this._panel && panelShown('blanks', this.tab, narrow, shut))}>
        <div class="outline-panel" role=${narrow ? 'tabpanel' : nothing} id=${narrow ? 'dz-panel-outline' : nothing}
          aria-labelledby=${narrow ? 'dz-tab-outline' : nothing}
          ?hidden=${!panelShown('outline', this.tab, narrow, shut)}>
        <h3 id="dz-outline-h">Outline</h3>
        <ul class="outline" aria-labelledby="dz-outline-h">
          ${rows.map(r => { const two = rowSplit(r.label); return html`
            <li><button type="button" class="quiet node ${r.container ? 'box' : ''} ${two ? 'split' : ''}" data-path=${r.path}
              style="padding-left:${8 + r.depth * 12}px" aria-current=${r.path === sel ? 'true' : 'false'}
              @click=${() => { this._pick(r.path); this._tabEvent({ kind: 'outline' }); }}>${two
                ? html`<span class="head" title=${this._entityAt(r.path) ?? nothing}>${two[0]}</span><span class="tail" title=${this._entityAt(r.path) ?? nothing}>${two[1]}</span>`
                : hoverText(r.label, this._entityAt(r.path))}</button>${r.path === sel ? this._renderMoves(r.path, r.depth) : nothing}</li>`; })}
        </ul>
        </div>
        <div class="settings-panel" role=${narrow ? 'tabpanel' : nothing} id=${narrow ? 'dz-panel-settings' : nothing}
          aria-labelledby=${narrow ? 'dz-tab-settings' : nothing}
          ?hidden=${!panelShown('settings', this.tab, narrow, shut)} @focusin=${this._onSettingsFocus}>
        <h3>Settings</h3>
        <hdd-dz-settings .node=${sel ? nodeAt(this.design!, sel) : undefined} .path=${sel ?? ''} .roles=${this._roles}
          .inEach=${!!sel && insideEach(this.design, sel)} .theme=${this._theme} .tile=${this.design?.tile}
          .columns=${this._columns()} .removal=${sel ? this._moveButtons(sel).remove : undefined}
          .sensors=${this._free ? this._freeReads(sel).list : this._sensors} .names=${this._names}
          .own=${this._free ? this._freeReads(sel).own : this._ownIds()} .ownOnly=${sel || this._free ? undefined : this._ownOnlyChoice()} ?free=${this._free}
          .rooms=${this._free && !this._panel ? this._rooms() : NO_ROOMS} ?panel=${this._panel} .screen=${this._panel ? screenOf(this.design) : undefined} ?screenMissing=${this._panel && screenMissing(this.design)}
          .rows=${this._rows ?? 0} .states=${this._panel || (this._free && sel && CONTROL_TYPES.has(nodeAt(this.design!, sel)?.type ?? '')) ? this.hass?.states : undefined}
          .design=${this._panel ? this.design : undefined} .listOf=${this._panel && sel ? this._listOf(sel) : undefined}
          .page=${this._panel ? this.page : ''}
          @hdd-dz-new-blank=${this._onNewBlank} @hdd-dz-page-title=${this._onPageTitle} @hdd-dz-page-remove=${this._onPageRemove}
          @hdd-dz-screen=${this._onScreen}
          @hdd-dz-patch=${this._onPatch} @hdd-dz-tile=${this._onTile} @hdd-dz-own=${this._onOwn} @hdd-dz-remove=${this._onSettingsRemove} @hdd-dz-place=${this._onPlace}
          @hdd-dz-draft-end=${this._onDraftEnd}></hdd-dz-settings>
        </div>
        ${this._panel ? html`
        <div class="blanks-panel" role=${narrow ? 'tabpanel' : nothing} id=${narrow ? 'dz-panel-blanks' : nothing}
          aria-labelledby=${narrow ? 'dz-tab-blanks' : nothing} ?hidden=${!panelShown('blanks', this.tab, narrow, shut)}>
          <hdd-dz-blanks .design=${this._whole} .uses=${this.uses} .useIndex=${this.useIndex} .hass=${this.hass} ?narrow=${narrow}></hdd-dz-blanks>
        </div>` : nothing}
      </section>`;
  }

  /** True while keyboard focus is in one of the panels: Parts, the outline,
   *  the settings, or the shell's preview (another shadow root). */
  private _focusInPanel(): boolean {
    const here = (this.renderRoot as ShadowRoot).activeElement;
    if (here?.closest('.palette, .side')) return true;
    let a: Element | null = document.activeElement;
    while (a) {
      if (a.tagName === 'HDD-DZ-PREVIEW') return true;
      a = a.shadowRoot?.activeElement ?? null;
    }
    return false;
  }

  // The handle over the tab strip: a tap (or Enter / Space, a click) toggles
  // the panels; a drag says how far it went and `sheetAfter` decides.
  private _onHandleDown = (e: PointerEvent): void => {
    // The primary button of the primary pointer only: a right-button drag or
    // a second finger does nothing.
    if (e.button !== 0 || !e.isPrimary) return;
    this._handleDragged = false;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    this._handlePress = { id: e.pointerId, x0: e.clientX, y0: e.clientY, far: 0 };
  };

  private _onHandleMove = (e: PointerEvent): void => {
    const p = this._handlePress;
    if (!p || p.id !== e.pointerId) return;
    p.far = Math.max(p.far, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
  };

  private _onHandleUp = (e: PointerEvent): void => {
    const p = this._handlePress;
    if (!p || p.id !== e.pointerId) return;
    this._handlePress = undefined;
    const g = handleGesture(Math.max(p.far, Math.hypot(e.clientX - p.x0, e.clientY - p.y0)), e.clientY - p.y0);
    if (g.kind === 'sheet-drag') { this._handleDragged = true; this._tabEvent(g); }
  };

  private _onHandleCancel = (): void => { this._handlePress = undefined; };

  private _onHandleClick = (e: MouseEvent): void => {
    const tap = paletteClickAdds(this._handleDragged, e.detail);
    this._handleDragged = false;
    if (tap) this._tabEvent({ kind: 'sheet-tap' });
  };

  /** The phone layout's tab strip: one tab stop, arrows between the tabs. The
   *  Preview panel is the shell's, in another shadow root, so it has no
   *  aria-controls; the shell labels it. Above it, the handle that hides the
   *  panels (all four, the preview by the shell) and shows them again. */
  private _renderTabs(): TemplateResult {
    const open = !this.collapsed;
    return html`
      <div class="sheet-bar">
      <button type="button" class="sheet-handle" aria-expanded=${open ? 'true' : 'false'}
        aria-controls=${this._panel ? 'dz-panel-parts dz-panel-outline dz-panel-settings dz-panel-blanks' : 'dz-panel-parts dz-panel-outline dz-panel-settings'} aria-label=${open ? 'Hide panel' : 'Show panel'}
        title=${open ? 'Hide panel' : 'Show panel'}
        @pointerdown=${this._onHandleDown} @pointermove=${this._onHandleMove} @pointerup=${this._onHandleUp}
        @pointercancel=${this._onHandleCancel} @click=${this._onHandleClick}></button>
      <div class="tabs" role="tablist" aria-label="Designer panels" @keydown=${this._onTabKey}>
        ${tabsFor(this._panel).map(t => html`<button type="button" role="tab" id="dz-tab-${t.id}" data-tab=${t.id}
          aria-selected=${t.id === this.tab ? 'true' : 'false'} tabindex=${t.id === this.tab ? 0 : -1}
          aria-controls=${t.id === 'preview' ? nothing : `dz-panel-${t.id}`}
          @click=${() => this._tabEvent({ kind: 'choose', tab: t.id })}>${t.label}</button>`)}
      </div>
      </div>`;
  }

  /** "Add several sensors": the section's sensors in its order, a tick box
   *  each, Select all / Clear, the count, Add and Cancel. Drawn only while open. */
  private _renderRows(): TemplateResult | typeof nothing {
    if (!this._rowsOpen) return nothing;
    const list = this._rowsList();
    const ticked = list.filter(s => this._rowsTicked.has(s.entityId)).length;
    const none = ticked === 0;
    return html`
      <dialog class="sensor-rows" aria-labelledby="dz-rows-h" aria-describedby="dz-rows-help"
        @keydown=${this._onRowsKey} @cancel=${this._onRowsCancel} @close=${this._closeRows}>
        <h3 id="dz-rows-h">Add several sensors</h3>
        <p class="note" id="dz-rows-help">${this._free
          ? 'Each one ticked becomes a row: its name, then its reading. Rename, move or remove the rows afterwards like any part.'
          : 'Each one ticked becomes a row: its name as a label, then its reading. Rename, move or remove the rows afterwards like any part.'}</p>
        <div class="rows-tools">
          <button type="button" class="rows-all" @click=${() => { this._rowsTicked = new Set(list.map(s => s.entityId)); this._setRowsWhy(''); }}>Select all</button>
          <button type="button" class="rows-clear" @click=${() => { this._rowsTicked = new Set(); this._setRowsWhy(''); }}>Clear</button>
          <span class="rows-count" aria-live="polite">${ticked} selected</span>
        </div>
        <ul class="rows-list" role="list" aria-labelledby="dz-rows-h">${list.map(s => html`
          <li><label class="rows-item"><input type="checkbox" value=${s.entityId} .checked=${this._rowsTicked.has(s.entityId)}
            @change=${(e: Event) => this._tickRow(s.entityId, (e.target as HTMLInputElement).checked)}><span>${s.label}</span></label></li>`)}
        </ul>
        <p class="rows-why" role="status" aria-live="polite">${this._rowsWhy}</p>
        <div class="acts">
          <button type="button" class="rows-cancel" @click=${this._closeRows}>Cancel</button>
          <button type="button" class="primary rows-add" aria-disabled=${none ? 'true' : nothing}
            aria-describedby=${none ? 'dz-rows-none' : nothing} @click=${this._addRows}>Add</button>
          ${none ? html`<span class="sr" id="dz-rows-none">${ROWS_NONE}</span>` : nothing}
        </div>
      </dialog>`;
  }

  protected render(): TemplateResult {
    if (!this.design) return html`<p class="note">No design is open.</p>`;
    // Narrow: the tile first (sticky), then the tabs and the chosen panel.
    return html`
      <div class="bench" @keydown=${this._onKeydown} @dragstart=${(e: Event) => e.preventDefault()}>
        ${this.narrow ? html`${this._renderStage()}${this._renderTabs()}` : this._renderPalette()}
        ${this.narrow ? this._renderPalette() : this._renderStage()}
        ${this._renderSide()}
      </div>
      ${this._renderRows()}
      ${this._drag?.active && this._ghost ? html`
        <div class="ghost ${this._overSelf ? 'no-drop' : ''}" aria-hidden="true"
          style="left:max(var(--dz-safe-left, 0px), ${this._ghost.x + 12}px);top:max(var(--dz-safe-top, 0px), ${this._ghost.y + 12}px)">${this._drag.label}</div>` : nothing}`;
  }

  static styles = [controlStyles, workbenchStyles];
}

declare global {
  interface HTMLElementTagNameMap { 'hdd-dz-workbench': HddDzWorkbench }
}
