/**
 * A panel's blanks, its uses and its pages in the tile designer, pure.
 *
 * - Blanks (`blanks:`): `addBlank` (named by `blankName` from its label),
 *   `renameBlank` (every `blank:`, `sum:` and `each of:` naming it follows, on
 *   the main page and every page; `renameBlankInUses` does the same for the
 *   uses' fills), `setBlankLabel`, `setBlankKind`, `setBlankList` and
 *   `removeBlank` — the last three refused while a part that could not read
 *   the result reads it (`blankReaders`), the reason naming the part and its
 *   page. Every edit ends in `validateDesign` (`model.ts`'s `finish`).
 * - A part's reading: `readsKinds` (what kinds of blank it can read),
 *   `readsBlankChoices` (the blanks it can read, a list block's item first, a
 *   value's totals) and `readsPatch` (exactly one of entity, blank and sum).
 * - `repeatPart(blank, kind)`: a repeating block over a list blank, its child
 *   the kind's part reading `item` (`REPEAT_SIZE` when placed); `columnsPatch`.
 * - Uses (`Use`: a name and a fill): `addUse`, `renameUse`, `removeUse`,
 *   `setFill`, `moveFillItem`, `useNames`, `usesFrom` (a stored list read
 *   leniently) and `cleanFill` (the keys of blanks gone dropped — on the way
 *   out to a card config, never on Save).
 * - A room's fill: `roomFill(hass, area, design)` and the Room start,
 *   `roomDesign` (the layout with blanks) and `roomStart` (it and a first use).
 *   `leftOutOfRoom` is the rule for lights never offered: see there.
 * - Pages: `addPage`, `renamePageTitle`, `removePage`, `pageNames`,
 *   `pageRoot` / `withPageRoot`, `pageView` (a page as a design of its own,
 *   which the designer edits), `goChoices`, `moreChoices`, `fillsBox` and
 *   `opensPatch` (a button's Opens).
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type { BlankDef, BlankKind, DesignNode, PanelScreen, TileDesign } from '../types';
import { BLANK_KIND_DOMAINS, BLANK_NAME, ITEM_BLANK, MAX_BLANKS, MAX_BLANK_NAME, MAX_LABEL_LENGTH, MAX_PANEL_PAGES, PAGE_BACK, panelRows } from '../designer/validate';
import type { FillItem, FillValue } from '../designer/expand';
import { nodeLabel } from './bench-model';
import { finish, nodeAt, type EditResult } from './model';

type Hasslike = {
  areas?: Record<string, { area_id?: string; name?: string } | undefined>;
  devices?: Record<string, { area_id?: string | null; model?: string | null; model_id?: string | null } | undefined>;
  entities?: Record<string, { device_id?: string | null; area_id?: string | null; platform?: string; hidden?: boolean; hidden_by?: string | null;
    disabled_by?: string | null; entity_category?: string | null } | undefined>;
  states?: Record<string, { state: string; attributes: Record<string, any> } | undefined>;
};

type Pages = NonNullable<TileDesign['pages']>;
const own = (o: object | undefined, k: string): boolean => !!o && Object.prototype.hasOwnProperty.call(o, k);
const reserved = (name: string): boolean => name === 'prototype' || own(Object.prototype, name);

/** A kind's word, for a label and a reason. */
export const KIND_WORDS: Readonly<Record<BlankKind, string>> = {
  light: 'Light', switch: 'Switch', heating: 'Heating', climate: 'Thermostat', sensor: 'Sensor', scene: 'Scene', text: 'Text',
};

/** Why a typed blank or page name was refused. */
export const BLANK_NAME_WHY = 'A name is a lower-case word: a letter, then letters, digits or _.';
const GONE_BLANK = 'That blank is not there any more.';
/** Why a text blank is never a list: nothing fills a list of words. */
export const TEXT_LIST_WHY = 'A text blank cannot be a list.';
/** The kinds a list blank (and a repeating block over one) can be: every kind
 *  but text. */
export const LIST_KINDS: readonly BlankKind[] = (['light', 'switch', 'heating', 'climate', 'sensor', 'scene', 'text'] as BlankKind[]).filter(k => k !== 'text');
const GONE_PAGE = 'That page is not there any more.';

/** Text folded to a name's letters: accents off, þ ð æ ö spelled out. */
function fold(text: string): string {
  return String(text ?? '').toLowerCase()
    .replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/æ/g, 'ae').replace(/ø/g, 'o')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** A name made from `label` under the blank rules: lower case, a letter first
 *  (`blank_` before a digit), never `item`, `back` with `alsoBack`, nor a
 *  reserved name, at most 32, and none of `taken` (`_2`, `_3` … after it). */
export function blankName(label: string, taken: readonly string[], alsoBack = false): string {
  let base = fold(label) || 'blank';
  if (!/^[a-z]/.test(base)) base = `blank_${base}`;
  base = base.slice(0, MAX_BLANK_NAME).replace(/_+$/, '');
  const bad = (n: string): boolean => taken.includes(n) || n === ITEM_BLANK || reserved(n) || (alsoBack && n === PAGE_BACK);
  if (!bad(base)) return base;
  for (let i = 2; ; i++) {
    const tail = `_${i}`;
    const n = `${base.slice(0, MAX_BLANK_NAME - tail.length).replace(/_+$/, '')}${tail}`;
    if (!bad(n)) return n;
  }
}

const blanksOf = (design: TileDesign): Record<string, BlankDef> =>
  design.blanks && typeof design.blanks === 'object' ? design.blanks as Record<string, BlankDef> : {};

/** A blank's name for a person: its label, else its name. */
export function blankLabel(design: TileDesign, name: string): string {
  const b = blanksOf(design)[name];
  return typeof b?.label === 'string' && b.label ? b.label : name;
}

const cut = (label: string): string => String(label ?? '').trim().slice(0, MAX_LABEL_LENGTH);

/** `design` with `blanks` set; an empty one removed. */
function withBlanks(design: TileDesign, blanks: Record<string, BlankDef>): TileDesign {
  const next: TileDesign = { ...design };
  if (Object.keys(blanks).length) next.blanks = blanks;
  else delete next.blanks;
  return next;
}

/** A new blank of `kind`, labelled `label` (its kind's word when empty), a
 *  list with `list`, named after its label. `name` is what it was called. */
export function addBlank(design: TileDesign, opts: { kind: BlankKind; label?: string; list?: boolean }): EditResult & { name?: string } {
  const blanks = blanksOf(design);
  if (Object.keys(blanks).length >= MAX_BLANKS) return { ok: false, reason: `A panel has at most ${MAX_BLANKS} blanks.` };
  if (opts.list && opts.kind === 'text') return { ok: false, reason: TEXT_LIST_WHY };
  const label = cut(opts.label ?? '') || KIND_WORDS[opts.kind] || 'Blank';
  const name = blankName(label, Object.keys(blanks));
  const def: BlankDef = { kind: opts.kind, label, ...(opts.list ? { list: true } : {}) };
  const r = finish(withBlanks(design, { ...blanks, [name]: def }), undefined, design);
  return r.ok ? { ...r, name } : r;
}

/** A design's every page: the main one (`''`) and each of `pages`. */
function roots(design: TileDesign): Array<{ page: string; root: DesignNode | undefined; base: string }> {
  const out: Array<{ page: string; root: DesignNode | undefined; base: string }> = [{ page: '', root: design.root, base: 'root' }];
  const pages = design.pages && typeof design.pages === 'object' ? design.pages : {};
  for (const [name, p] of Object.entries(pages)) out.push({ page: name, root: p?.root, base: `pages.${name}.root` });
  return out;
}

/** Every node under `root` with its path and the list blank the nearest each
 *  over it repeats over. */
function walk(root: DesignNode | undefined, base: string, fn: (node: DesignNode, path: string, listOf: string | undefined) => void): void {
  const go = (n: DesignNode | undefined, path: string, listOf: string | undefined, depth: number): void => {
    if (!n || typeof n !== 'object' || depth > 40) return;
    fn(n, path, listOf);
    const inner = n.type === 'each' && typeof n.of === 'string' ? n.of : listOf;
    (Array.isArray(n.children) ? n.children : []).forEach((c, i) => go(c, `${path}.children.${i}`, inner, depth + 1));
  };
  go(root, base, undefined, 0);
}

/** A part that reads a blank: how (`blank`, `sum`, `each` repeating over it,
 *  or `item` inside such an each), where, and on which page (`''` the main one). */
export interface BlankReader { node: DesignNode; path: string; page: string; how: 'blank' | 'sum' | 'each' | 'item' }

/** The parts reading blank `name`, on every page. */
export function blankReaders(design: TileDesign, name: string): BlankReader[] {
  const out: BlankReader[] = [];
  for (const { page, root, base } of roots(design)) {
    walk(root, base, (n, path, listOf) => {
      if (n.type === 'each' && n.of === name) out.push({ node: n, path, page, how: 'each' });
      if (n.blank === name) out.push({ node: n, path, page, how: 'blank' });
      else if (n.blank === ITEM_BLANK && listOf === name) out.push({ node: n, path, page, how: 'item' });
      if (n.sum === name) out.push({ node: n, path, page, how: 'sum' });
    });
  }
  return out;
}

/** A part's name in a reason: a Text or Label reading a blank by its type,
 *  a repeating block as one, else the outline's name. */
export function partName(node: DesignNode): string {
  if (node.type === 'text' && node.text === undefined && node.source === undefined) return 'Text';
  if (node.type === 'badge' && node.text === undefined) return 'Label';
  if (node.type === 'each') return 'Repeating block';
  return nodeLabel(node);
}

/** "the main page" / "the Vifta page". */
export function pageWords(design: TileDesign, page: string): string {
  if (!page) return 'the main page';
  const t = design.pages?.[page]?.title;
  return `the ${typeof t === 'string' && t ? t : page} page`;
}

const readBy = (design: TileDesign, name: string, r: BlankReader): string =>
  `${blankLabel(design, name)} is read by ${partName(r.node)} on ${pageWords(design, r.page)}.`;

/** The kinds of blank a part can read. */
export function readsKinds(node: DesignNode): BlankKind[] {
  switch (node.type) {
    case 'button':
      if (node.go !== undefined) return [];
      if (node.effect !== undefined) return ['light'];
      if (node.cycle) return ['switch'];
      if (node.data !== undefined) return ['scene'];
      return ['light', 'switch', 'heating', 'climate', 'scene'];
    case 'stepper': return ['climate', 'heating'];
    case 'slider': return node.of === 'speed' ? ['switch'] : ['light'];
    case 'value': case 'bar': return ['sensor'];
    case 'toggle': return ['light', 'switch'];
    case 'text': case 'badge': return ['text'];
    default: return [];
  }
}

/** The first reader of `name` that could not read it as `kind` / `list`. */
function misfit(design: TileDesign, name: string, kind: BlankKind, list: boolean): BlankReader | undefined {
  return blankReaders(design, name).find(r => {
    if (r.how === 'each') return !list;
    if (r.how === 'sum') return !list || kind !== 'sensor';
    if (r.how === 'blank') return list || !readsKinds(r.node).includes(kind);
    return !list || !readsKinds(r.node).includes(kind);
  });
}

/** Blank `from` renamed `to`, everything naming it following, in one edit. */
export function renameBlank(design: TileDesign, from: string, to: string): EditResult {
  const blanks = blanksOf(design);
  if (!own(blanks, from)) return { ok: false, reason: GONE_BLANK };
  const name = String(to ?? '').trim();
  if (name === from) return { ok: true, design };
  if (name === ITEM_BLANK) return { ok: false, reason: 'item is the name a repeating block gives each of its items. Call the blank something else.' };
  if (reserved(name)) return { ok: false, reason: `A blank cannot be called ${name}: that name is reserved.` };
  if (!BLANK_NAME.test(name)) return { ok: false, reason: BLANK_NAME_WHY };
  if (name.length > MAX_BLANK_NAME) return { ok: false, reason: `A blank's name is at most ${MAX_BLANK_NAME} characters.` };
  if (own(blanks, name)) return { ok: false, reason: `There is already a blank called ${name}.` };
  const nb: Record<string, BlankDef> = {};
  for (const [k, v] of Object.entries(blanks)) nb[k === from ? name : k] = v;
  const fix = (n: DesignNode): DesignNode => {
    let out = n;
    const set = (k: 'blank' | 'sum' | 'of'): void => { if (out[k] === from) out = { ...out, [k]: name }; };
    set('blank'); set('sum');
    if (n.type === 'each') set('of');
    if (Array.isArray(n.children)) {
      const kids = n.children.map(fix);
      if (kids.some((c, i) => c !== n.children![i])) out = { ...out, children: kids };
    }
    return out;
  };
  let next = withBlanks(design, nb);
  next = { ...next, root: fix(next.root) };
  if (next.pages && typeof next.pages === 'object') {
    const pages: Pages = {};
    for (const [k, p] of Object.entries(next.pages)) pages[k] = p && p.root ? { ...p, root: fix(p.root) } : p;
    next.pages = pages;
  }
  return finish(next, undefined, design);
}

/** A panel's use: a name and what it fills the blanks with. Any other key a
 *  stored use carries (another version's) rides along, untouched. */
export interface Use { name: string; fill: Record<string, FillValue>; [other: string]: unknown }

/** The uses with fill key `from` renamed `to`; the same array when none has
 *  it. A key `to` left over from a blank gone before gives way to the renamed
 *  blank's fill. */
export function renameBlankInUses(uses: readonly Use[], from: string, to: string): Use[] {
  if (!uses.some(u => own(u.fill, from))) return uses as Use[];
  return uses.map(u => {
    if (!own(u.fill, from)) return u;
    const fill: Record<string, FillValue> = {};
    for (const [k, v] of Object.entries(u.fill)) if (k !== to) fill[k === from ? to : k] = v;
    return { ...u, fill };
  });
}

/** The uses without fill key `name` (a blank removed); the same array when
 *  none has it. */
export function removeBlankInUses(uses: readonly Use[], name: string): Use[] {
  if (!uses.some(u => own(u.fill, name))) return uses as Use[];
  return uses.map(u => {
    if (!own(u.fill, name)) return u;
    const { [name]: _gone, ...fill } = u.fill;
    return { ...u, fill };
  });
}

/** Blank `name` labelled `label` (cut to 60); an empty label removed. */
export function setBlankLabel(design: TileDesign, name: string, label: string): EditResult {
  const blanks = blanksOf(design);
  if (!own(blanks, name)) return { ok: false, reason: GONE_BLANK };
  const text = cut(label);
  const { label: _old, ...rest } = blanks[name];
  const def: BlankDef = text ? { ...rest, label: text } as BlankDef : rest as BlankDef;
  return finish(withBlanks(design, { ...blanks, [name]: def }), undefined, design);
}

/** Blank `name` of `kind`: refused while a part that cannot read that kind
 *  reads it, and text for a list. */
export function setBlankKind(design: TileDesign, name: string, kind: BlankKind): EditResult {
  const blanks = blanksOf(design);
  if (!own(blanks, name)) return { ok: false, reason: GONE_BLANK };
  if (kind === 'text' && blanks[name].list === true && blanks[name].kind !== 'text') return { ok: false, reason: TEXT_LIST_WHY };
  const bad = misfit(design, name, kind, blanks[name].list === true);
  if (bad) return { ok: false, reason: readBy(design, name, bad) };
  return finish(withBlanks(design, { ...blanks, [name]: { ...blanks[name], kind } }), undefined, design);
}

/** Blank `name` a list or not: refused while a part reads it the other way,
 *  and a text blank made a list (one written so in YAML may stop being one). */
export function setBlankList(design: TileDesign, name: string, list: boolean): EditResult {
  const blanks = blanksOf(design);
  if (!own(blanks, name)) return { ok: false, reason: GONE_BLANK };
  if (list && blanks[name].kind === 'text') return { ok: false, reason: TEXT_LIST_WHY };
  const bad = misfit(design, name, blanks[name].kind, list);
  if (bad) return { ok: false, reason: readBy(design, name, bad) };
  const { list: _old, ...rest } = blanks[name];
  const def = (list ? { ...rest, list: true } : rest) as BlankDef;
  return finish(withBlanks(design, { ...blanks, [name]: def }), undefined, design);
}

/** Blank `name` removed: refused while anything reads it. */
export function removeBlank(design: TileDesign, name: string): EditResult {
  const blanks = blanksOf(design);
  if (!own(blanks, name)) return { ok: false, reason: GONE_BLANK };
  const r = blankReaders(design, name)[0];
  if (r) return { ok: false, reason: readBy(design, name, r) };
  const { [name]: _gone, ...rest } = blanks;
  return finish(withBlanks(design, rest), undefined, design);
}

/** A blank a part can read: a list block's `item`, a blank, or a value's total. */
export interface BlankChoice { kind: 'item' | 'blank' | 'sum'; name: string; label: string }

/** The blanks `part` can read, `listOf` (the list block it is in) first as
 *  "Each item of <label>" when its kind fits, then the single blanks of a kind
 *  it reads, then on a value the sensor lists as "Total of <label>". */
export function readsBlankChoices(design: TileDesign, part: DesignNode, listOf?: string): BlankChoice[] {
  const blanks = blanksOf(design);
  const kinds = readsKinds(part);
  const out: BlankChoice[] = [];
  if (listOf && own(blanks, listOf) && blanks[listOf].list && kinds.includes(blanks[listOf].kind)) {
    out.push({ kind: 'item', name: listOf, label: `Each item of ${blankLabel(design, listOf)}` });
  }
  for (const [k, b] of Object.entries(blanks)) {
    if (!b.list && kinds.includes(b.kind)) out.push({ kind: 'blank', name: k, label: blankLabel(design, k) });
  }
  if (part.type === 'value') {
    for (const [k, b] of Object.entries(blanks)) if (b.list && b.kind === 'sensor') out.push({ kind: 'sum', name: k, label: `Total of ${blankLabel(design, k)}` });
  }
  return out;
}

/** What a part reads, as a patch writing exactly one way of reading and
 *  removing the others: on a text own `text` or a `blank` (a Label also
 *  `entity`), else `entity`, `blank` (`item` inside a list block) or `sum`. */
export function readsPatch(part: DesignNode, to: { entity: string } | { blank: string } | { sum: string } | { text: string }): Partial<DesignNode> {
  if (part.type === 'text' || part.type === 'badge') {
    const p: Partial<DesignNode> = { text: undefined, blank: undefined };
    if (part.type === 'badge') p.entity = undefined;
    return { ...p, ...to } as Partial<DesignNode>;
  }
  return { entity: undefined, blank: undefined, sum: undefined, ...to } as Partial<DesignNode>;
}

/** A repeating block's size when placed. */
export const REPEAT_SIZE: Readonly<{ w: number; h: number }> = { w: 12, h: 6 };

/** A repeating block over list blank `name` of `kind`: its child the kind's
 *  part reading each item (a light a dimming button, heating a heat button, a
 *  thermostat a stepper, a reading a value, a text a text, else a button). */
export function repeatPart(name: string, kind: BlankKind): DesignNode {
  const child: DesignNode = kind === 'light' ? { type: 'button', blank: ITEM_BLANK, dim: true }
    : kind === 'heating' ? { type: 'button', blank: ITEM_BLANK, look: 'heat' }
      : kind === 'climate' ? { type: 'stepper', blank: ITEM_BLANK }
        : kind === 'sensor' ? { type: 'value', blank: ITEM_BLANK }
          : kind === 'text' ? { type: 'text', blank: ITEM_BLANK }
            : { type: 'button', blank: ITEM_BLANK };
  return { type: 'each', of: name, children: [child] };
}

/** A repeating block's Columns as typed: 1–6, empty clears (the panel then
 *  picks, `panelColumns`), anything else no change (`undefined`). */
export function columnsPatch(raw: string): { columns: number | undefined } | undefined {
  const t = String(raw ?? '').trim();
  if (t === '') return { columns: undefined };
  const v = Number(t);
  if (!Number.isFinite(v)) return undefined;
  return { columns: Math.max(1, Math.min(6, Math.round(v))) };
}

// ── Uses ────────────────────────────────────────────────────────────────────

const sameName = (a: string, b: string): boolean => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** The uses' names, in order. */
export function useNames(uses: readonly Use[]): string[] {
  return uses.map(u => u.name);
}

/** A name no use has: `name`, else "<name> 2", "<name> 3" …; empty is "Use N". */
function freeUseName(uses: readonly Use[], name: string): string {
  const base = String(name ?? '').trim().slice(0, MAX_LABEL_LENGTH) || `Use ${uses.length + 1}`;
  if (!uses.some(u => sameName(u.name, base))) return base;
  for (let i = 2; ; i++) if (!uses.some(u => sameName(u.name, `${base} ${i}`))) return `${base} ${i}`;
}

/** The uses with a new one at the end, named `name` (made unique), filled with `fill`. */
export function addUse(uses: readonly Use[], name: string, fill: Record<string, FillValue> = {}): Use[] {
  return [...uses, { name: freeUseName(uses, name), fill: { ...fill } }];
}

export type UsesEdit = { ok: true; uses: Use[] } | { ok: false; reason: string };

/** Use `index` named `name`: refused when empty or another use has it. */
export function renameUse(uses: readonly Use[], index: number, name: string): UsesEdit {
  const n = String(name ?? '').trim().slice(0, MAX_LABEL_LENGTH);
  if (!uses[index]) return { ok: false, reason: 'That use is not there any more.' };
  if (!n) return { ok: false, reason: 'A use needs a name.' };
  const other = uses.find((u, i) => i !== index && sameName(u.name, n));
  if (other) return { ok: false, reason: `There is already a use called ${other.name}.` };
  return { ok: true, uses: uses.map((u, i) => (i === index ? { ...u, name: n } : u)) };
}

/** The uses without use `index`. */
export function removeUse(uses: readonly Use[], index: number): Use[] {
  return uses.filter((_, i) => i !== index);
}

/** `use` with blank `blank` filled with `value`; `undefined` removes it. */
export function setFill(use: Use, blank: string, value: FillValue | undefined): Use {
  const fill = { ...use.fill };
  if (value === undefined) delete fill[blank];
  else fill[blank] = value;
  return { ...use, fill };
}

/** `use` with list blank `blank`'s item `from` moved to `to`; the same use
 *  when either is out of range or the blank holds no list. */
export function moveFillItem(use: Use, blank: string, from: number, to: number): Use {
  const list = use.fill[blank];
  if (!Array.isArray(list) || !list[from] || to < 0 || to >= list.length || from === to) return use;
  const items: FillItem[] = list.slice();
  const [it] = items.splice(from, 1);
  items.splice(to, 0, it);
  return setFill(use, blank, items);
}

/** `fill` without the keys of blanks `design` does not declare. */
export function cleanFill(design: TileDesign, fill: Readonly<Record<string, unknown>> | undefined): Record<string, unknown> {
  const blanks = blanksOf(design);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fill ?? {})) if (own(blanks, k)) out[k] = v;
  return out;
}

/** Whether a stored entry reads as a use: an object with a string `name`
 *  and, when it has one, a `fill` that is an object (not a list). */
function isUseEntry(u: unknown): u is { name: string; fill?: Record<string, FillValue> } {
  if (!u || typeof u !== 'object' || Array.isArray(u) || typeof (u as Use).name !== 'string') return false;
  const f = (u as { fill?: unknown }).fill;
  return f === undefined || (!!f && typeof f === 'object' && !Array.isArray(f));
}

/** Uses as stored, read leniently: each entry `isUseEntry` takes, every key it
 *  has kept (a missing fill is empty). Anything else, and a stored value that
 *  is not a list, is no use — `usesOut` keeps it. */
export function usesFrom(raw: unknown): Use[] {
  if (!Array.isArray(raw)) return [];
  const out: Use[] = [];
  for (const u of raw) if (isUseEntry(u)) out.push({ ...u, name: u.name, fill: { ...(u.fill ?? {}) } });
  return out;
}

/** What is stored as `uses` once the uses were edited: `uses`, then whatever
 *  the stored value held that is no use, as it was — the entries of a list
 *  `usesFrom` left out, or a stored value that is not a list, whole, as the
 *  last entry. Nothing stored is dropped. */
export function usesOut(stored: unknown, uses: readonly Use[]): unknown[] {
  const kept = stored === undefined ? [] : Array.isArray(stored) ? stored.filter(u => !isUseEntry(u)) : [stored];
  return [...uses, ...kept];
}

// ── A room's fill ───────────────────────────────────────────────────────────

const domainOf = (id: string): string => id.split('.')[0] ?? '';

/** An entity's room: its own, else its device's. */
function roomOf(hass: Hasslike, id: string): string | undefined {
  const e = hass.entities?.[id];
  if (!e) return undefined;
  if (e.area_id) return e.area_id;
  return e.device_id ? hass.devices?.[e.device_id]?.area_id ?? undefined : undefined;
}

/**
 * A light never offered from a room:
 * - a wall display's own relay: a light on a device whose model says "Wall
 *   Display", or whose model id starts with SAWD (Shelly's Wall Displays);
 * - a WLED main light: a `wled` entity whose id ends in `_main`, or whose
 *   friendly name ends in "Main";
 * - a camera's indicator: a light on a device that has a `camera.*` entity.
 */
export function leftOutOfRoom(id: string, hass: Hasslike): boolean {
  const e = hass.entities?.[id];
  const dev = e?.device_id ? hass.devices?.[e.device_id] : undefined;
  if (dev && (/wall\s*display/i.test(String(dev.model ?? '')) || /^sawd/i.test(String(dev.model_id ?? '')))) return true;
  const name = String(hass.states?.[id]?.attributes?.friendly_name ?? '');
  if (e?.platform === 'wled' && (/_main$/.test(id) || /\bmain$/i.test(name))) return true;
  if (e?.device_id) {
    for (const [other, oe] of Object.entries(hass.entities ?? {})) {
      if (oe?.device_id === e.device_id && domainOf(other) === 'camera') return true;
    }
  }
  return false;
}

const live = (s: { state: string } | undefined): boolean => !!s && s.state !== 'unavailable' && s.state !== 'unknown';
const numeric = (s: { state: string } | undefined): boolean => !!s && String(s.state).trim() !== '' && Number.isFinite(Number(s.state));
/** Whether a room may offer an entity: not hidden, not disabled, and not a
 *  device's settings or diagnostics (`entity_category`) — a light group's
 *  hidden members, a switch's status light. One with no registry entry is. */
function offerable(hass: Hasslike, id: string): boolean {
  const e = hass.entities?.[id];
  return !e || (!e.hidden && !e.hidden_by && !e.disabled_by && !e.entity_category);
}
/** The device classes a single sensor blank is filled by, from its name or label. */
const SENSOR_CLASSES: ReadonlyArray<[RegExp, string]> = [
  [/temp|hiti/i, 'temperature'], [/humid|raki/i, 'humidity'], [/power|afl/i, 'power'],
];
/** What a heating blank is offered by: a name with hiti, heat or floor. */
const HEATING = /hiti|heat|floor/i;
const HEATING_DOMAINS = new Set(['switch', 'climate', 'input_boolean']);

/** What a heating blank is offered: every switch, thermostat or boolean in
 *  the house whose id or friendly name has hiti, heat or floor, by id; none
 *  hidden, disabled, or a device's settings or diagnostics. */
export function heatingOffers(hass: Hasslike | undefined): string[] {
  const states = hass?.states ?? {};
  return Object.keys(states).sort().filter(id => HEATING_DOMAINS.has(domainOf(id)) && (!hass || offerable(hass, id))
    && (HEATING.test(id) || HEATING.test(String(states[id]?.attributes?.friendly_name ?? ''))));
}

/** The domains a blank of each kind is filled from (`BLANK_KIND_DOMAINS`,
 *  the table the panel card's editor reads too). */
export const KIND_DOMAINS: Readonly<Record<BlankKind, readonly string[]>> = BLANK_KIND_DOMAINS;

/** The entities a blank of `kind` can be filled with: those of its domains
 *  Home Assistant has, each with its friendly name (else its id), by name. */
export function kindEntities(states: Hasslike['states'] | undefined, kind: BlankKind): Array<{ id: string; label: string }> {
  const domains = KIND_DOMAINS[kind] ?? [];
  return Object.keys(states ?? {}).filter(id => domains.includes(domainOf(id)))
    .map(id => { const n = states![id]?.attributes?.friendly_name; return { id, label: typeof n === 'string' && n.trim() ? n : id }; })
    .sort((a, b) => a.label.localeCompare(b.label) || (a.id < b.id ? -1 : 1));
}

/** The ids and friendly names of `states`' entities of `domains`, in the
 *  states' own order: what `kindEntities` and `heatingOffers` read of them,
 *  worked out without a sort. */
function labelKey(states: Hasslike['states'] | undefined, domains: ReadonlySet<string>): string {
  let key = '';
  for (const id of Object.keys(states ?? {})) {
    if (!domains.has(domainOf(id))) continue;
    const n = states![id]?.attributes?.friendly_name;
    key += `${id}\u0001${typeof n === 'string' ? n : ''}\u0002`;
  }
  return key;
}

/** `kindEntities`, kept: the same array for a kind while its entities' ids
 *  and names are the same, so a push that changes only states sorts nothing. */
export function kindEntitiesMemo(): (states: Hasslike['states'] | undefined, kind: BlankKind) => Array<{ id: string; label: string }> {
  const kept = new Map<BlankKind, { states: unknown; key: string; list: Array<{ id: string; label: string }> }>();
  return (states, kind) => {
    const k = kept.get(kind);
    if (k && k.states === states) return k.list;
    const key = labelKey(states, new Set(KIND_DOMAINS[kind] ?? []));
    if (k && k.key === key) { k.states = states; return k.list; }
    const list = kindEntities(states, kind);
    kept.set(kind, { states, key, list });
    return list;
  };
}

/** `heatingOffers`, kept: the same array while the registry object and the
 *  switches', thermostats' and booleans' ids and names are the same. */
export function heatingOffersMemo(): (hass: Hasslike | undefined) => string[] {
  let kept: { states: unknown; entities: unknown; key: string; list: string[] } | undefined;
  return (hass) => {
    const states = hass?.states, entities = hass?.entities;
    if (kept && kept.states === states && kept.entities === entities) return kept.list;
    const key = labelKey(states, HEATING_DOMAINS);
    if (kept && kept.entities === entities && kept.key === key) { kept.states = states; return kept.list; }
    kept = { states, entities, key, list: heatingOffers(hass) };
    return kept.list;
  };
}

/** A fill and the offers made for it. */
export interface RoomFill { fill: Record<string, FillValue>; offered: Record<string, string[]> }

/**
 * A fill of `design`'s blanks from room `area`, by each blank's kind: a text
 * the room's name; a single sensor named or labelled temperature / humidity /
 * power (also hiti, raki, afl) its first sensor of that device class reading a
 * number; a light list the room's lights (by id, `leftOutOfRoom` ones not),
 * one light the first; a sensor list the power sensors reading a number on
 * those lights' devices, in the room; a scene list
 * the room's scenes, one scene the first; a thermostat the room's first;
 * heating never filled, but every switch, thermostat or boolean in the house
 * named hiti, heat or floor offered in `offered`. Nothing hidden, disabled, or
 * a device's settings or diagnostics (`entity_category`) is taken or offered.
 * Reads the registries and states directly; nothing without a room.
 */
export function roomFill(hass: Hasslike | undefined, area: string | undefined, design: TileDesign): RoomFill {
  const fill: Record<string, FillValue> = {};
  const offered: Record<string, string[]> = {};
  const blanks = blanksOf(design);
  if (!hass || !area) return { fill, offered };
  const states = hass.states ?? {};
  const ids = Object.keys(states).sort();
  const here = ids.filter(id => roomOf(hass, id) === area && live(states[id]) && offerable(hass, id));
  const lights = here.filter(id => domainOf(id) === 'light' && !leftOutOfRoom(id, hass));
  const lightDevices = new Set(lights.map(id => hass.entities?.[id]?.device_id).filter(Boolean));
  const power = here.filter(id => domainOf(id) === 'sensor' && states[id]?.attributes?.device_class === 'power'
    && numeric(states[id]) && lightDevices.has(hass.entities?.[id]?.device_id));
  const scenes = here.filter(id => domainOf(id) === 'scene');
  const climates = here.filter(id => domainOf(id) === 'climate');
  const heating = heatingOffers(hass);
  const roomName = hass.areas?.[area]?.name;
  for (const [name, b] of Object.entries(blanks)) {
    const label = `${name} ${b.label ?? ''}`;
    if (b.kind === 'text' && !b.list) { if (roomName) fill[name] = roomName; continue; }
    if (b.kind === 'heating') { offered[name] = heating; continue; }
    if (b.kind === 'light') { if (b.list) fill[name] = lights; else if (lights[0]) fill[name] = lights[0]; continue; }
    if (b.kind === 'scene') { if (b.list) fill[name] = scenes; else if (scenes[0]) fill[name] = scenes[0]; continue; }
    if (b.kind === 'climate' && !b.list) { if (climates[0]) fill[name] = climates[0]; continue; }
    if (b.kind === 'sensor' && b.list) { fill[name] = power; continue; }
    if (b.kind === 'sensor') {
      const cls = SENSOR_CLASSES.find(([re]) => re.test(label))?.[1];
      const hit = cls && here.find(id => domainOf(id) === 'sensor' && states[id]?.attributes?.device_class === cls && numeric(states[id]));
      if (hit) fill[name] = hit;
    }
  }
  // An empty list fills nothing, so a use from an empty room holds what it has.
  for (const [k, v] of Object.entries(fill)) if (Array.isArray(v) && !v.length) delete fill[k];
  return { fill, offered };
}

/**
 * The Room start's design, before any room: a title blank across the top (6
 * wide), the temperature and humidity and the total of the power list beside
 * it, 2 wide each, the lights a repeating block of dimming buttons filling the
 * rows down to the last two, and the heating a repeating block of heat buttons
 * on those. On a screen of 4 rows (a wide, low one) the heating gets the last
 * row alone, so the lights keep one: valid on every screen, 4 rows to 48.
 */
export function roomDesign(name: string, screen: PanelScreen): TileDesign {
  const rows = panelRows(screen);
  const heatH = rows >= 5 ? 2 : 1;
  const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
  return {
    name, panel: true, screen: { width: screen.width, height: screen.height },
    blanks: {
      title: { kind: 'text', label: 'Title' }, temperature: { kind: 'sensor', label: 'Temperature' },
      humidity: { kind: 'sensor', label: 'Humidity' }, power: { kind: 'sensor', label: 'Power', list: true },
      lights: { kind: 'light', label: 'Lights', list: true }, heating: { kind: 'heating', label: 'Heating', list: true },
    },
    root: { type: 'canvas', children: [
      { type: 'text', blank: 'title', style: { weight: 'medium' }, at: at(1, 1, 6, 2) },
      { type: 'value', blank: 'temperature', digits: 1, at: at(7, 1, 2, 2) },
      { type: 'value', blank: 'humidity', digits: 0, at: at(9, 1, 2, 2) },
      { type: 'value', sum: 'power', digits: 0, at: at(11, 1, 2, 2) },
      { ...repeatPart('lights', 'light'), at: at(1, 3, 12, rows - 2 - heatH) },
      { ...repeatPart('heating', 'heating'), at: at(1, rows - heatH + 1, 12, heatH) },
    ] },
  };
}

/** The Room start: `roomDesign`, and a first use named `name` filled from
 *  room `area` (`roomFill`; empty with no room), with its offers. */
export function roomStart(hass: Hasslike | undefined, area: string | undefined, name: string, screen: PanelScreen): { design: TileDesign; use: Use; offered: Record<string, string[]> } {
  const design = roomDesign(name, screen);
  const { fill, offered } = roomFill(hass, area, design);
  return { design, use: { name, fill }, offered };
}

// ── Pages ───────────────────────────────────────────────────────────────────

const pagesOf = (design: TileDesign): Pages => (design.pages && typeof design.pages === 'object' ? design.pages : {});

/** A panel's pages by name, in order. */
export function pageNames(design: TileDesign): string[] {
  return Object.keys(pagesOf(design));
}

/** A page's title for a person: its title, else its name. */
export function pageTitle(design: TileDesign, page: string): string {
  const t = pagesOf(design)[page]?.title;
  return typeof t === 'string' && t ? t : page;
}

/** The root of page `page` (`''` the main one); undefined for a page not there. */
export function pageRoot(design: TileDesign, page: string): DesignNode | undefined {
  if (!page) return design.root;
  return own(pagesOf(design), page) ? pagesOf(design)[page]?.root : undefined;
}

/** `design` with page `page`'s root (`''` the main one) replaced, so a canvas
 *  edit made on a page's root as a design of its own can be put back. */
export function withPageRoot(design: TileDesign, page: string, root: DesignNode): TileDesign {
  if (!page) return { ...design, root };
  const pages = pagesOf(design);
  return { ...design, pages: { ...pages, [page]: { ...pages[page], root } } };
}

/** A new page titled `title`, named after it under the blank rules (never
 *  `back` nor another page's name), holding one Back button 12 wide on the
 *  last two rows. `page` is its name. */
export function addPage(design: TileDesign, title: string): EditResult & { page?: string } {
  const pages = pagesOf(design);
  if (Object.keys(pages).length >= MAX_PANEL_PAGES) return { ok: false, reason: `A panel has at most ${MAX_PANEL_PAGES} pages.` };
  const t = cut(title) || `Page ${Object.keys(pages).length + 1}`;
  const name = blankName(t, Object.keys(pages), true);
  const rows = panelRows(design.screen as PanelScreen);
  const root: DesignNode = { type: 'canvas', children: [{ type: 'button', go: PAGE_BACK, at: { x: 1, y: Math.max(1, rows - 1), w: 12, h: Math.min(2, rows) } }] };
  const r = finish({ ...design, pages: { ...pages, [name]: { title: t, root } } }, undefined, design);
  return r.ok ? { ...r, page: name } : r;
}

/** Page `page` titled `title` (cut to 60); empty removes the title. */
export function renamePageTitle(design: TileDesign, page: string, title: string): EditResult {
  const pages = pagesOf(design);
  if (!own(pages, page)) return { ok: false, reason: GONE_PAGE };
  const t = cut(title);
  const { title: _old, ...rest } = pages[page];
  return finish({ ...design, pages: { ...pages, [page]: t ? { ...rest, title: t } : rest } as Pages }, undefined, design);
}

/** The buttons that open page `page` (`go` or `more`), on every page. */
export function pageOpeners(design: TileDesign, page: string): BlankReader[] {
  const out: BlankReader[] = [];
  for (const { page: on, root, base } of roots(design)) {
    walk(root, base, (n, path) => { if (n.go === page || n.more === page) out.push({ node: n, path, page: on, how: 'blank' }); });
  }
  return out;
}

/** How many fill items of the uses open page `page` (an item's `more`): they
 *  lose their More box when the page goes, which Remove page says. */
export function fillOpeners(uses: readonly Use[], page: string): number {
  let n = 0;
  for (const u of uses) {
    for (const v of Object.values(u.fill ?? {})) {
      for (const item of (Array.isArray(v) ? v : [v]) as unknown[]) {
        if (typeof item === 'object' && item !== null && (item as { more?: unknown }).more === page) n++;
      }
    }
  }
  return n;
}

/** What Remove page says: the page gone, and how many of the uses' items
 *  opened it (their More boxes go with it). */
export function pageRemovedText(title: string, openers: number): string {
  if (!openers) return `${title} page removed`;
  return openers === 1 ? `${title} page removed; 1 item in the uses opened it and loses its More box`
    : `${title} page removed; ${openers} items in the uses opened it and lose their More box`;
}

/** Page `page` removed: refused while a button opens it; `pages` removed when
 *  it was the last. */
export function removePage(design: TileDesign, page: string): EditResult {
  const pages = pagesOf(design);
  if (!own(pages, page)) return { ok: false, reason: GONE_PAGE };
  const by = pageOpeners(design, page)[0];
  if (by) return { ok: false, reason: `${pageTitle(design, page)} is opened by ${partName(by.node)} on ${pageWords(design, by.page)}.` };
  const { [page]: _gone, ...rest } = pages;
  const next: TileDesign = { ...design };
  if (Object.keys(rest).length) next.pages = rest;
  else delete next.pages;
  return finish(next, undefined, design);
}

/** What a button's Opens offers on page `on`: Nothing, every other page, and
 *  Back on a page that is not the main one. */
export function goChoices(design: TileDesign, on: string): Array<{ value: string; label: string }> {
  return [{ value: '', label: 'Nothing' }, ...pageNames(design).filter(p => p !== on).map(p => ({ value: p, label: pageTitle(design, p) })),
    ...(on ? [{ value: PAGE_BACK, label: 'Back' }] : [])];
}

/** What a button's More box offers on page `on`: None and every other page. */
export function moreChoices(design: TileDesign, on = ''): Array<{ value: string; label: string }> {
  return [{ value: '', label: 'None' }, ...pageNames(design).filter(p => p !== on).map(p => ({ value: p, label: pageTitle(design, p) }))];
}

/** Page `page` seen as a design of its own: its root is the root, and the main
 *  root waits in the page's place, so every canvas edit, path and check runs on
 *  it unchanged (and the node cap still counts each part once). Seen again it
 *  is the design it came from. The main page (`''`) and a page not there are
 *  the design itself. */
export function pageView(design: TileDesign, page: string): TileDesign {
  const pages = pagesOf(design);
  if (!page || !own(pages, page) || !pages[page] || typeof pages[page] !== 'object') return design;
  return { ...design, root: pages[page].root, pages: { ...pages, [page]: { ...pages[page], root: design.root } } };
}

/** Whether the part at `path` fills its box, where a More box can go: placed on
 *  the canvas, or the only part of a repeating block placed there. */
export function fillsBox(design: TileDesign, path: string): boolean {
  if (!nodeAt(design, path)) return false;
  if (/^root\.children\.\d+$/.test(path)) return design.root?.type === 'canvas';
  const m = /^(root\.children\.\d+)\.children\.0$/.exec(path);
  if (!m || design.root?.type !== 'canvas') return false;
  const each = nodeAt(design, m[1]);
  return each?.type === 'each' && Array.isArray(each.children) && each.children.length === 1;
}

/** What a button that turns the page (`go`) cannot have. */
const NOT_WITH_GO = ['entity', 'blank', 'dim', 'look', 'effect', 'more', 'cycle', 'data'] as const;

/** A button's Opens: a page or Back (`go`) takes away what such a button
 *  cannot have and keeps its Name and Icon; Nothing on a button that turns the
 *  page makes it press `entity` (the first a button is offered), refused with
 *  none; Nothing on any other button changes nothing. */
export function opensPatch(node: DesignNode, value: string, entity?: string): { ok: true; patch: Partial<DesignNode> } | { ok: false; reason: string } {
  if (value) {
    const patch: Partial<DesignNode> = { go: value };
    for (const k of NOT_WITH_GO) (patch as Record<string, unknown>)[k] = undefined;
    return { ok: true, patch };
  }
  if (node.go === undefined) return { ok: true, patch: {} };
  if (!entity) return { ok: false, reason: 'Home Assistant has nothing a button can press, so it keeps turning the page.' };
  return { ok: true, patch: { go: undefined, entity } };
}
