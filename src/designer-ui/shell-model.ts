/**
 * What the designer's shell shows, worked out without the DOM: the fleet as the
 * designer needs it (each device's kind and room), the two design lists, the
 * "Use on" choices with their ticks, and the words for where a design is used.
 *
 * The Lit element (`designer.ts`) only renders these and calls the store and
 * `config-ops.ts`; anything that decides something lives here, where
 * `npm run test:card` reaches it.
 *
 * Pure: no DOM, no Lit, no `hass` calls.
 */
import type { DeviceProfile, HADevice, HADeviceDashboardConfig, TileDesign } from '../types';
import type { HomeAssistant } from 'custom-card-helpers';
import { ALL_PROFILES, PROFILE_LABELS, getAllDevices, getDeviceProfile, nameWords } from '../helpers';
import { areaKeyUniverse } from '../room-filter';
import { NO_AREA } from '../view-filter';
import { statesReadyCount } from '../states-ready';
import type { DesignScope } from '../design-scope';
import { isPlainObject } from '../import-guards';
import type { States } from '../channels';
import { NO_DESIGN } from '../cascade';
import { compiledFor } from '../designer/compile';
import { STORED_WHEN, publishedStatus, rungIds, specialPlaced, usesOf, type UseOn } from './config-ops';
import { boundEntityIds, deviceSensors, newDesignId, rolesAvailable, type AvailableRoles, type DeviceSensor } from './palette';
import { designSignature, earlierSigs, type PrivateDesign } from './store';

type Config = HADeviceDashboardConfig;

/** One discovered device as the designer sees it. `area` is `''` for no room. */
export interface FleetDevice {
  id: string;
  name: string;
  area: string;
  profile: DeviceProfile;
}

/**
 * The fleet, each device with the kind the card treats it as: the editor's
 * per-device override (`device_styles[id].profile`) wins over detection, as it
 * does in the card's own type rung.
 */
export function fleetOf(devices: readonly HADevice[], config: Config): FleetDevice[] {
  const styles = isPlainObject(config?.device_styles) ? config.device_styles : {};
  return (devices ?? []).map(d => {
    const own = Object.prototype.hasOwnProperty.call(styles, d.device_id) ? styles[d.device_id] : undefined;
    const override = isPlainObject(own) && typeof own.profile === 'string' && own.profile in PROFILE_LABELS
      ? own.profile as DeviceProfile : undefined;
    return { id: d.device_id, name: d.name, area: d.area ?? NO_AREA, profile: override ?? getDeviceProfile(d).type };
  });
}

/** The devices the card itself would discover with this config's discovery
 *  settings — what every part of the designer starts from. */
export function discoverDevices(hass: HomeAssistant | undefined, config: Config | undefined): HADevice[] {
  if (!hass) return [];
  const cfg = config ?? ({} as Config);
  return getAllDevices(hass, {
    universal: cfg.mode === 'universal',
    scope: cfg.universal_scope,
    includeIntegrations: cfg.include_integrations,
    excludeIntegrations: cfg.exclude_integrations,
    includeDomains: cfg.include_domains,
    excludeDomains: cfg.exclude_domains,
  });
}

/**
 * The designer's view of the fleet, worked out once per change that can alter
 * it rather than once per `hass` push. Home Assistant hands over a new `hass`
 * (and `hass.states`) on every state change, while `hass.entities`,
 * `hass.devices` and `hass.areas` keep their identity until a registry changes.
 *
 * - `devices`: discovery. Keyed on those three registries, the config object
 *   and `statesReadyCount` (`src/states-ready.ts`, the card's own cache key),
 *   the part of the states discovery depends on. A
 *   discovered device carries a snapshot of its entities' states; nothing in
 *   the designer reads that snapshot where `hass.states` has the entity, so a
 *   stale one changes nothing.
 * - `fleet`, `ofKinds`: what discovery gave, with kinds and rooms; keyed on the
 *   discovered list, the config and (for `ofKinds`) the kinds' contents.
 * - `roles`: what the devices of those kinds can show. `resolveRoles` reads the
 *   states — whether a reading is available, whether a light dims — so this is
 *   worked out again on every new `hass.states`; when the answer is the same
 *   the previous object comes back, so nothing downstream sees a change.
 *
 * `discover` is injectable so a test can count it. Pure apart from its memo.
 */
export interface FleetCache {
  devices(hass: HomeAssistant | undefined, config: Config | undefined): HADevice[];
  fleet(hass: HomeAssistant | undefined, config: Config | undefined): FleetDevice[];
  ofKinds(hass: HomeAssistant | undefined, config: Config | undefined, profiles: readonly DeviceProfile[]): HADevice[];
  roles(hass: HomeAssistant | undefined, config: Config | undefined, profiles: readonly DeviceProfile[]): AvailableRoles;
  /** The device's own sensors no role reads (`deviceSensors`). They read the
   *  states (which have one), so they are worked out per new `states`, and the
   *  previous array is handed back while the list is the same. */
  sensors(hass: HomeAssistant | undefined, config: Config | undefined, device: HADevice | undefined): DeviceSensor[];
}

const sameSensors = (a: readonly DeviceSensor[], b: readonly DeviceSensor[]): boolean =>
  a.length === b.length && a.every((s, i) => s.entityId === b[i].entityId && s.label === b[i].label && s.diagnostic === b[i].diagnostic && s.numeric === b[i].numeric);

const NO_ROLES: AvailableRoles = Object.freeze({ device: [], channel: [], maxChannels: 0 }) as AvailableRoles;

const sameRoles = (a: AvailableRoles, b: AvailableRoles): boolean =>
  a.maxChannels === b.maxChannels && a.device.join() === b.device.join() && a.channel.join() === b.channel.join();

export function createFleetCache(
  discover: (hass: HomeAssistant | undefined, config: Config | undefined) => HADevice[] = discoverDevices,
): FleetCache {
  const EMPTY: HADevice[] = [];
  let dKey: unknown[] | undefined, dVal: HADevice[] = EMPTY;
  let fKey: unknown[] | undefined, fVal: FleetDevice[] = [];
  let kKey: unknown[] | undefined, kVal: HADevice[] = EMPTY;
  let rKey: unknown[] | undefined, rVal: AvailableRoles = NO_ROLES;
  const same = (a: unknown[] | undefined, b: unknown[]) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
  const cfgOf = (c: Config | undefined) => c ?? ({} as Config);

  const devices = (hass: HomeAssistant | undefined, config: Config | undefined): HADevice[] => {
    if (!hass) return EMPTY;
    const h = hass as unknown as { entities?: unknown; devices?: unknown; areas?: unknown };
    const key = [h.entities, h.devices, h.areas, config, statesReadyCount(hass)];
    if (!same(dKey, key)) { dVal = discover(hass, config); dKey = key; }
    return dVal;
  };
  const fleet = (hass: HomeAssistant | undefined, config: Config | undefined): FleetDevice[] => {
    const list = devices(hass, config);
    const key = [list, config];
    if (!same(fKey, key)) { fVal = fleetOf(list, cfgOf(config)); fKey = key; }
    return fVal;
  };
  const ofKinds = (hass: HomeAssistant | undefined, config: Config | undefined, profiles: readonly DeviceProfile[]): HADevice[] => {
    const list = devices(hass, config);
    const key = [list, config, (profiles ?? []).join('\n')];
    if (!same(kKey, key)) { kVal = devicesOfKinds(list, cfgOf(config), profiles ?? []); kKey = key; }
    return kVal;
  };
  const roles = (hass: HomeAssistant | undefined, config: Config | undefined, profiles: readonly DeviceProfile[]): AvailableRoles => {
    const list = ofKinds(hass, config, profiles);
    const key = [list, hass?.states, config];
    if (!same(rKey, key)) {
      const next = hass ? rolesAvailable(list, (hass.states ?? {}) as States, cfgOf(config)) : NO_ROLES;
      if (!sameRoles(next, rVal)) rVal = next;
      rKey = key;
    }
    return rVal;
  };
  let sKey: unknown[] | undefined, sVal: DeviceSensor[] = [];
  const sensors = (hass: HomeAssistant | undefined, config: Config | undefined, device: HADevice | undefined): DeviceSensor[] => {
    const h = hass as unknown as { states?: States; entities?: Record<string, { entity_category?: string | null }> } | undefined;
    const key = [device, h?.states, h?.entities, config];
    if (!same(sKey, key)) {
      const next = h && device ? deviceSensors(device, h, boundEntityIds(device, h, cfgOf(config))) : [];
      if (!sameSensors(next, sVal)) sVal = next;
      sKey = key;
    }
    return sVal;
  };
  return { devices, fleet, ofKinds, roles, sensors };
}

/** The devices of the kinds a design is for (every device when it names none),
 *  by the kind `fleetOf` gives them, in name order. */
export function devicesOfKinds(devices: readonly HADevice[], config: Config, profiles: readonly DeviceProfile[]): HADevice[] {
  const kinds = new Set<string>(profiles ?? []);
  const ofKind = new Set(fleetOf(devices, config).filter(f => kinds.size === 0 || kinds.has(f.profile)).map(f => f.id));
  return (devices ?? []).filter(d => ofKind.has(d.device_id))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.device_id < b.device_id ? -1 : a.device_id > b.device_id ? 1 : 0));
}

/** The devices a design can be drawn on: none for a free design (`free:
 *  true`, valid or not — it belongs to no device and draws only in Special
 *  tiles), else `devicesOfKinds` over its `applies_to`. */
export function devicesForDesign(devices: readonly HADevice[], config: Config, design: TileDesign | undefined): HADevice[] {
  if (isFreeDesign(design)) return [];
  const kinds = Array.isArray(design?.applies_to) ? design!.applies_to : [];
  return devicesOfKinds(devices, config, kinds);
}

/** A free design: `free` is the boolean true, valid or not — what the card reads. */
function isFreeDesign(design: unknown): boolean {
  return isPlainObject(design) && (design.free === true || design.panel === true);
}

/** A panel (`panel: true`, valid or not): drawn by the panel card and kept in
 *  the panels' own store, listed under My panels; never a row of My designs or
 *  On this dashboard. */
export function isPanelDesign(design: unknown): boolean {
  return isPlainObject(design) && design.panel === true;
}

/** The chip a free design's row carries in both lists, in place of its kinds. */
export const FREE_CHIP = 'Free tile';

/** On a free design, Use on's place in the edit bar: the button, its one box,
 *  and the panel's line while the design is unpublished. */
export const SPECIAL_BUTTON = 'Show on dashboard';
export const SPECIAL_BOX = 'Show in Special tiles';
export const SPECIAL_FIRST = 'Publish this tile to show it on the dashboard.';

/** Unpublish's line for a free design: whether Special tiles shows it here. */
export function unpublishFreeText(placed: boolean): string {
  return placed
    ? 'It is in Special tiles on this dashboard. Unpublishing takes it out of there too.'
    : 'It is not shown on this dashboard.';
}

/** A free design's row: where it is used, for the place a device design's kinds go. */
const freeWhere = (placed: boolean): string => (placed ? 'In Special tiles' : 'Not shown');

/** The kinds at least one device is, for enabling the "What is it for?" pills. */
export function profilesPresent(fleet: readonly FleetDevice[]): Set<DeviceProfile> {
  return new Set(fleet.map(d => d.profile));
}

/** A kind's name on a pill; the generic kind has an empty badge label. */
export function profileLabel(p: DeviceProfile): string {
  return PROFILE_LABELS[p] || 'Other';
}

/** "Dimmer, RGB", or "Any kind" when the design names none. */
export function kindsLabel(appliesTo: unknown): string {
  const list = Array.isArray(appliesTo)
    ? appliesTo.filter((p): p is DeviceProfile => typeof p === 'string' && p in PROFILE_LABELS) : [];
  return list.length ? list.map(profileLabel).join(', ') : 'Any kind';
}

/** A room key's name: `''` is the bucket of devices with no room. */
export function roomLabel(area: string): string {
  return area === NO_AREA ? 'No room' : area;
}

/**
 * The "Blank" start: a column — the tile stacks its parts top to bottom — with
 * nothing in it that shows. The validator refuses a container with no children,
 * so the column holds a spacer, the same child the palette's Row part carries;
 * the first part added replaces it.
 */
export function blankDesign(name: string, profiles: readonly DeviceProfile[]): TileDesign {
  return { name, applies_to: [...(profiles ?? [])], root: { type: 'column', children: [{ type: 'spacer' }] } };
}

/** What a design is called in a list: its `name`, else its id. */
export function designName(design: unknown, id: string): string {
  const n = isPlainObject(design) ? design.name : undefined;
  return typeof n === 'string' && n.trim() ? n.trim() : id;
}

const sameJson = (a: unknown, b: unknown): boolean => {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
};

/** The card's `designs` map, or an empty one. */
function designsOf(config: Config): Record<string, unknown> {
  return isPlainObject(config?.designs) ? config.designs : {};
}

export interface MyDesignRow {
  id: string;
  name: string;
  /** "Relay, Dimmer", "Any kind"; empty for a free design, which has none. */
  kinds: string;
  /** A free design (`free: true`, valid or not): the row's chip says so. */
  free: boolean;
  /** A free design's row only: "In Special tiles" when Special tiles shows the
   *  id it is published as, else "Not shown". */
  where?: string;
  /** Under its publish id, the card holds it: as saved here, or another
   *  version; or a design this copy never published there (`publishedOwnership`). */
  published: 'no' | 'same' | 'differs' | 'foreign';
}

/** "My designs": the store's list, each with whether the card carries it. */
export function myDesignRows(privates: readonly PrivateDesign[], config: Config): MyDesignRow[] {
  return privates.filter(p => !isPanelDesign(p.design)).map(p => {
    const at = p.publishedAs ?? p.id;
    const s0 = p.publishedAs ? publishedStatus(config, at, p.design) : 'unpublished';
    const s = s0 === 'differs' && publishedOwnership({ config, publishedAs: p.publishedAs, sig: p.publishedSig, earlier: p.publishedBefore, design: p.design }) === 'foreign' ? 'foreign' : s0;
    const free = isFreeDesign(p.design);
    return {
      id: p.id,
      name: designName(p.design, p.id),
      kinds: free ? '' : kindsLabel(p.design?.applies_to),
      free,
      ...(free ? { where: freeWhere(!!p.publishedAs && specialPlaced(config, p.publishedAs)) } : {}),
      published: s === 'unpublished' ? 'no' : s,
    };
  });
}

/**
 * The words for a design's published state, in the edit bar and the list. The
 * designer only sees the dashboard's working config — what the editor holds,
 * saved or not — so "published" always carries when it is kept, never a claim
 * that it already is: a publish made in an edit dialog that is then cancelled
 * is gone, even if the designer was closed and reopened in between.
 */
export function publishLabel(status: 'unpublished' | 'same' | 'differs' | 'foreign', short = false): string {
  if (status === 'unpublished') return short ? '' : 'Private';
  // Another card's or dashboard's design under the id this copy was published
  // as: not this copy with changes, so it is not called that.
  if (status === 'foreign') return short ? 'Different design here' : 'This dashboard holds a different design under this id';
  // The list chip is the short word; the edit bar says when it is kept.
  if (short) return status === 'differs' ? 'Unpublished changes' : 'Published';
  return status === 'differs' ? 'Published · unpublished changes' : `Published · ${STORED_WHEN}`;
}

/** The note under "Use on": its ticks change the card config like a publish. */
export const USE_ON_NOTE = 'Press Save in the card editor to keep these.';

/** Under Use on's tied sentence, for a published design marked `own_only`: the
 *  card skips it on every device but its owner, whatever rung it is used on —
 *  the next design that fits there is tried, else the normal tile. */
export const USE_ON_OWN_ONLY = 'Other devices skip this design.';

/** The line under each list heading. */
export const MINE_NOTE = 'Private to you. A dashboard does not use these until you publish.';
export const DASH_NOTE = "Saved in this card's settings. These can be used on tiles.";

/** What a save that reached only this browser says. */
export const BROWSER_ONLY = "Saved in this browser only. Other phones and computers won't see it.";

/**
 * Where focus goes after Undo or Redo was pressed: nowhere new while the
 * pressed button can still act; else the other one, or the name field when both
 * are disabled — a disabled button would drop focus to the page.
 */
export function historyFocusAfter(pressed: 'undo' | 'redo', canUndo: boolean, canRedo: boolean): 'undo' | 'redo' | 'name' | undefined {
  if (pressed === 'undo' ? canUndo : canRedo) return undefined;
  const other = pressed === 'undo' ? 'redo' : 'undo';
  return (other === 'undo' ? canUndo : canRedo) ? other : 'name';
}

/** The line beside a disabled Use on. */
export const USE_ON_FIRST = 'Publish first to choose where it is used.';

/**
 * What the designer says after Publish (or Update published copy): that it is
 * published, where the save went when that is worth saying (only this browser,
 * or under a new id — `note`), a different design the dashboard keeps beside it,
 * then what is left to do.
 */
export function publishedText(o: { where: 'account' | 'browser'; note?: string; beside?: string; update?: boolean; free?: boolean }): string {
  const saved = o.note ?? (o.where === 'browser' ? BROWSER_ONLY : undefined);
  return [
    o.update ? 'Published copy updated.' : 'Published.',
    saved,
    o.beside ? `This dashboard's own “${o.beside}” is a different design and is kept as it is.` : undefined,
    o.update ? 'Press Save in the card editor to keep it.'
      : o.free ? 'Tick Show in Special tiles to put it on the dashboard.'
      : 'Choose where it is used with Use on, then press Save in the card editor.',
  ].filter(Boolean).join(' ');
}

/** What the designer says after an unpublish. */
export const UNPUBLISH_NOTE = `Unpublished. Your private copy is kept. The change is ${STORED_WHEN}.`;

export interface DashboardRow {
  id: string;
  name: string;
  /** As `MyDesignRow`'s: empty for a free design. */
  kinds: string;
  free: boolean;
  /** As `MyDesignRow`'s: a free design's row only. */
  where?: string;
  /** One of the private designs is this design's copy (`privateFor`). */
  hasPrivate: boolean;
}

/** "On this dashboard": the keys of the card's `designs`, in config order. */
export function dashboardRows(privates: readonly PrivateDesign[], config: Config): DashboardRow[] {
  return Object.entries(designsOf(config)).filter(([, d]) => !isPanelDesign(d)).map(([id, d]) => ({
    id,
    name: designName(d, id),
    kinds: isFreeDesign(d) ? '' : kindsLabel(isPlainObject(d) ? d.applies_to : undefined),
    free: isFreeDesign(d),
    ...(isFreeDesign(d) ? { where: freeWhere(specialPlaced(config, id)) } : {}),
    hasPrivate: !!privateFor(privates, config, id),
  }));
}

/** The private copy that a published design opened from the dashboard list
 *  becomes, when there is none yet. Undefined when the card has no such design. */
export function privateFromPublished(config: Config, id: string, now: string): PrivateDesign | undefined {
  const d = designsOf(config)[id];
  if (!isPlainObject(d)) return undefined;
  return { id, design: JSON.parse(JSON.stringify(d)) as TileDesign, updated: now, publishedAs: id, publishedSig: designSignature(d) };
}

/**
 * Whose design the dashboard holds under `publishedAs`, the id a private copy
 * was published as. That id is shared by every card and dashboard, so a copy
 * published from one card can meet another card's design under it:
 * - `mine` — nothing there, no `publishedAs`, the design this copy last
 *   published (`sig`, its `designSignature`) or one it published before that
 *   (`earlier`), or the design about to be written;
 * - `foreign` — a design whose signature is none of those;
 * - `unknown` — a design that differs while the copy remembers no signature (a
 *   record made before signatures were kept).
 * Update published copy and Unpublish ask before writing over anything but
 * `mine`.
 */
export function publishedOwnership(o: {
  config: Config; publishedAs?: string; sig?: string; earlier?: readonly string[]; design?: unknown;
}): 'mine' | 'foreign' | 'unknown' {
  const designs = designsOf(o.config);
  if (!o.publishedAs || !Object.prototype.hasOwnProperty.call(designs, o.publishedAs)) return 'mine';
  const there = designSignature(designs[o.publishedAs]);
  if (there === o.sig || (o.design !== undefined && there === designSignature(o.design))) return 'mine';
  if (o.earlier?.includes(there)) return 'mine';
  return o.sig ? 'foreign' : 'unknown';
}

/**
 * The private copy of dashboard design `id`: the private design published as
 * it (`publishedAs` is `id`); else one under the id itself that names no
 * published id and is the same design. A private design that only shares the id
 * — unlinked and different, or linked to another id — is not its copy: opening
 * the dashboard's design then makes a new copy, under an id of its own.
 */
export function privateFor(privates: readonly PrivateDesign[], config: Config, id: string): PrivateDesign | undefined {
  const linked = (privates ?? []).find(p => p.publishedAs === id);
  if (linked) return linked;
  const designs = designsOf(config);
  if (!Object.prototype.hasOwnProperty.call(designs, id)) return undefined;
  return (privates ?? []).find(p => p.id === id && !p.publishedAs && sameJson(p.design, designs[id]));
}

/**
 * What "Open" on a row of "On this dashboard" opens:
 * - `private` — the private copy, which is the dashboard's design; linked to
 *   it (`publishedAs` set to `id`) when its copy did not say so;
 * - `ask` — the private copy differs from the dashboard's (the same comparison
 *   as "unpublished changes", `publishedStatus`): the user picks `mine` or
 *   `dashboard`, the published design under the private copy's id and publish
 *   id, stamped `now`. Opening `dashboard` writes nothing; the next Save puts
 *   it over the private copy;
 * - `copy` — no private copy: one is made from the published design;
 * - `unread` — none is listed, but the list was made without the account
 *   (`accountRead` false), which may hold one: `dashboard` is the published
 *   design, to be opened with unsaved changes and nothing stored, as the
 *   dashboard's version is under `ask`, so no copy is written over one the list
 *   could not see;
 * - `none` — the dashboard has no such design.
 */
export type OpenChoice =
  | { kind: 'private'; copy: PrivateDesign }
  | { kind: 'ask'; mine: PrivateDesign; dashboard: PrivateDesign }
  | { kind: 'copy' }
  | { kind: 'unread'; dashboard: PrivateDesign }
  | { kind: 'none' };

export function openChoice(privates: readonly PrivateDesign[], config: Config, id: string, now: string,
  accountRead = true): OpenChoice {
  const published = privateFromPublished(config, id, now);
  if (!published) return { kind: 'none' };
  const mine = privateFor(privates, config, id);
  if (!mine) return accountRead ? { kind: 'copy' } : { kind: 'unread', dashboard: published };
  // The same design: it is the one published here, whatever its copy says.
  if (publishedStatus(config, id, mine.design) !== 'differs') {
    const sig = designSignature(designsOf(config)[id]);
    const { publishedBefore: _was, ...rest } = mine;
    const before = mine.publishedAs ? earlierSigs(mine.publishedBefore, mine.publishedSig, sig) : undefined;
    return { kind: 'private', copy: { ...rest, publishedAs: mine.publishedAs ?? id, publishedSig: sig, ...(before ? { publishedBefore: before } : {}) } };
  }
  return { kind: 'ask', mine, dashboard: { ...published, id: mine.id, publishedAs: id } };
}

/** The kinds a design's `applies_to` lets it draw on, as the card reads it
 *  (`compiledFor`; an invalid design's when that field validated); undefined
 *  is every kind, and a free design none (the card skips it on every device). */
function appliesToOf(design: unknown): readonly DeviceProfile[] | undefined {
  const c = compiledFor(design);
  if (c.free) return [];
  const list = c.ok ? c.design?.applies_to : c.appliesTo;
  return list && list.length ? list : undefined;
}

/**
 * Why a tick in "Use on" may do nothing: the name of the first design before
 * `id` in that rung's list that the card would try first for one of `id`'s
 * kinds, or undefined. The card tries a rung's ids in order and draws the
 * first that exists, applies to the device and fits it; the designer cannot
 * know what fits, so this says only "after <name>". An unticked rung is read
 * as a tick would leave it: `id` after the ids there, before a `none`. Ids
 * after a `none` are never tried and say nothing; an earlier id the card has no
 * design for is skipped, as the card skips it. `id`'s kinds are those of the
 * design published under it.
 */
export function useOnAfter(config: Config, id: string, on: UseOn): string | undefined {
  const designs = designsOf(config);
  const own = (k: string) => Object.prototype.hasOwnProperty.call(designs, k);
  const ids = rungIds(config, on);
  const stop = ids.indexOf(NO_DESIGN);
  const reached = stop < 0 ? ids : ids.slice(0, stop);
  const at = reached.indexOf(id);
  if (at < 0 && ids.includes(id)) return undefined;   // after a none: never reached
  const before = at < 0 ? reached : reached.slice(0, at);
  const kinds = appliesToOf(designs[id]) ?? ALL_PROFILES;
  for (const e of before) {
    if (e === id || !own(e)) continue;
    const theirs = appliesToOf(designs[e]);
    if (!theirs || kinds.some(k => theirs.includes(k))) return designName(designs[e], e);
  }
  return undefined;
}

export interface UseOnChoice {
  /** Stable key for rendering and for the headless checks. */
  key: string;
  label: string;
  on: UseOn;
  ticked: boolean;
  /** `useOnAfter`: the design this one sits behind at that rung. */
  after?: string;
}

export interface UseOnChoices {
  everywhere: UseOnChoice;
  views: UseOnChoice[];
  rooms: UseOnChoice[];
  /** The device a design reading entities by id belongs to (`first`), then devices
   *  that already use it, then the search matches (without repeats). */
  devices: UseOnChoice[];
}

const sameUse = (a: UseOn, b: UseOn): boolean => {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'everywhere': return true;
    case 'view': return a.id === (b as typeof a).id;
    case 'room': return a.area === (b as typeof a).area;
    case 'device': return a.id === (b as typeof a).id;
  }
};

/** A key for one `UseOn`, unique among the choices. */
export function useOnKey(on: UseOn): string {
  switch (on.kind) {
    case 'everywhere': return 'everywhere';
    case 'view': return `view:${on.id}`;
    case 'room': return `room:${on.area}`;
    case 'device': return `device:${on.id}`;
  }
}

/** Devices whose name has every word of `query` (accents folded) as a prefix of
 *  one of its words; nothing for an empty query. Sorted by name. */
export function matchDevices(fleet: readonly FleetDevice[], query: string, max = 8): FleetDevice[] {
  const want = nameWords(String(query ?? '')).map(w => w.word).filter(Boolean);
  if (!want.length) return [];
  const hits = fleet.filter(d => {
    const have = nameWords(d.name).map(w => w.word);
    return want.every(q => have.some(h => h.startsWith(q)));
  });
  return hits.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).slice(0, Math.max(0, max));
}

/**
 * Every place "Use on" offers for design `id`, ticked where the config uses it.
 * Views come from the config, those with an id no other view shares; rooms are `areaKeyUniverse` over the fleet (No
 * room when a device has none), plus any room the config already names, so a
 * tick can always be taken back; devices are `first` (the device the design's
 * fixed entities belong to, when there is one), the ones that use it and then
 * the matches for `query`.
 */
export function useOnChoices(config: Config, id: string, fleet: readonly FleetDevice[], query = '', first?: string): UseOnChoices {
  const uses = usesOf(config, id);
  const ticked = (on: UseOn) => uses.some(u => sameUse(u, on));
  const choice = (on: UseOn, label: string): UseOnChoice => {
    const after = useOnAfter(config, id, on);
    return { key: useOnKey(on), label, on, ticked: ticked(on), ...(after ? { after } : {}) };
  };

  const everywhere = choice({ kind: 'everywhere' }, 'Everywhere');

  // Only views with an id of their own: an id-less view cannot be named, and
  // one id shared by two views would tick and write the wrong one.
  const allViews = Array.isArray(config?.views) ? config.views : [];
  const idCount = new Map<unknown, number>();
  for (const v of allViews) if (isPlainObject(v)) idCount.set(v.id, (idCount.get(v.id) ?? 0) + 1);
  const views = allViews
    .filter(v => isPlainObject(v) && typeof v.id === 'string' && idCount.get(v.id) === 1)
    .map(v => choice({ kind: 'view', id: v.id }, typeof v.name === 'string' && v.name ? v.name : v.id));

  const names = [...new Set(fleet.map(d => d.area).filter(a => a !== NO_AREA))]
    .sort((a, b) => a.localeCompare(b));
  const roomKeys = areaKeyUniverse(names, fleet.some(d => d.area === NO_AREA));
  for (const u of uses) if (u.kind === 'room' && !roomKeys.includes(u.area)) roomKeys.push(u.area);
  const rooms = roomKeys.map(a => choice({ kind: 'room', area: a }, roomLabel(a)));

  const byId = new Map(fleet.map(d => [d.id, d]));
  const devices: UseOnChoice[] = [];
  const seen = new Set<string>();
  // The device a design reading entities by id belongs to (`first`) leads the
  // list, searched for or not; the others stay as choices.
  const lead = first !== undefined ? byId.get(first) : undefined;
  if (lead) {
    seen.add(lead.id);
    devices.push(choice({ kind: 'device', id: lead.id }, lead.area ? `${lead.name} · ${lead.area}` : lead.name));
  }
  for (const u of uses) {
    if (u.kind !== 'device' || seen.has(u.id)) continue;
    seen.add(u.id);
    devices.push(choice(u, byId.get(u.id)?.name ?? `${u.id} (not found)`));
  }
  for (const d of matchDevices(fleet, query)) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    devices.push(choice({ kind: 'device', id: d.id }, d.area ? `${d.name} · ${d.area}` : d.name));
  }
  return { everywhere, views, rooms, devices };
}

/** Words for one place a design was taken out of, for the unpublish prompt. */
export function scopeLabel(scope: DesignScope, config: Config, fleet: readonly FleetDevice[]): string {
  switch (scope.kind) {
    case 'global': return 'the whole card';
    case 'view': {
      const v = (Array.isArray(config?.views) ? config.views : []).find(x => isPlainObject(x) && x.id === scope.id);
      return `view “${v && typeof v.name === 'string' && v.name ? v.name : scope.id}”`;
    }
    case 'room': return scope.name === NO_AREA ? 'devices with no room' : `room “${scope.name}”`;
    case 'type': return `every ${profileLabel(scope.profile)} (type)`;
    case 'device': return `device “${fleet.find(d => d.id === scope.id)?.name ?? scope.id}”`;
  }
}

/**
 * What to save when the designer is closed from outside — the editor going
 * away — rather than by the user. Only ever a private copy: a forced close never
 * publishes and never sends a config. The user's own Close keeps its Save /
 * Discard / Cancel prompt and does not come here.
 *
 * - Ordinarily: the open design's private copy when it has unsaved changes
 *   (`dirty`), else nothing.
 * - `overPrivate`: the dashboard's version is open over a private copy that
 *   differs, and has not been saved yet. Neither copy may be lost, so the
 *   private copy is never written: nothing when the user has not changed
 *   anything (`edited` false), else the edits as a new private design under a
 *   fresh id (`newDesignId`, avoiding `taken` and the open id), named
 *   "<name> (unsaved copy)" and not published. After the first Save the design
 *   is the private copy and the ordinary rule applies. With the account unread
 *   (`accountRead` false) `taken` may lack ids the account holds, so the fresh
 *   id gets New design's random suffix (`random`, for tests).
 */
export function forcedCloseCopy(o: {
  dirty: boolean; id?: string; design?: TileDesign; publishedAs?: string; publishedSig?: string; publishedBefore?: string[];
  overPrivate?: boolean; edited?: boolean; taken?: string[];
  accountRead?: boolean; random?: () => number;
}, now: string): PrivateDesign | undefined {
  if (!o.dirty || !o.id || !o.design || typeof o.design !== 'object') return undefined;
  if (o.overPrivate) {
    if (!o.edited) return undefined;
    const name = `${designName(o.design, o.id)} (unsaved copy)`;
    const id = newDesignId(name, [...(Array.isArray(o.taken) ? o.taken : []), o.id], o.accountRead !== false, o.random);
    return { id, design: { ...o.design, name }, updated: now };
  }
  return { id: o.id, design: o.design, updated: now,
    ...(o.publishedAs ? { publishedAs: o.publishedAs, ...(o.publishedSig ? { publishedSig: o.publishedSig } : {}),
      ...(o.publishedBefore?.length ? { publishedBefore: o.publishedBefore } : {}) } : {}) };
}

/**
 * How the next Save writes the open design:
 * - `create` — a design new to the store (New design, or a copy made from the
 *   dashboard that has not reached the store): `DesignStore.create`, so an id
 *   that turns out to be taken gets a fresh one (`idAfterRefusal`) rather than
 *   being written over;
 * - `unread` — the dashboard's version opened while the account could not be
 *   read and not saved yet: the list is read again first (`unreadSaveTarget`);
 * - `write` — everything else, the private copy itself, and the dashboard's
 *   version the user chose to open over a differing private copy: `save`.
 */
export type SaveKind = 'create' | 'unread' | 'write';

export function saveKind(o: { neverSaved: boolean; overPrivate: boolean; openedUnread: boolean }): SaveKind {
  if (!o.neverSaved) return 'write';
  if (o.openedUnread) return 'unread';
  return o.overPrivate ? 'write' : 'create';
}

/** The id to try after `create` refused `tried`: `newDesignId` over the ids the
 *  store read just then, the ones the designer knows of (`known`) and `tried`,
 *  with the random suffix when the account could not be read. */
export function idAfterRefusal(name: string, refused: { taken: readonly string[]; accountRead: boolean },
  known: readonly string[], tried: string, random?: () => number): string {
  return newDesignId(name, [...(refused.taken ?? []), ...(known ?? []), tried], refused.accountRead !== false, random);
}

/**
 * Where Save puts the dashboard's version opened while the account could not be
 * read (`saveKind` `unread`), decided on a list read again just before:
 * - the account still unread: a fresh id, with the random suffix, since a
 *   private copy may be there under `id` (`fresh: 'unread'`);
 * - no private copy of it (`privateFor`, so a design that only shares the id
 *   is not one): `id`, as a new design (`replace` false, so the store's
 *   create-only save still guards it, and gives a fresh id if `id` is taken);
 * - a copy that is the dashboard's design, or already this one: that copy's
 *   id, replacing it;
 * - one that differs: a fresh id, so that copy is kept (`fresh: 'private'`).
 * `publishedAs` is kept by the caller either way.
 */
export function unreadSaveTarget(o: {
  id: string; publishedAs?: string; design: TileDesign; privates: readonly PrivateDesign[];
  config: Config; accountRead: boolean; taken: readonly string[]; random?: () => number;
}): { id: string; replace: boolean; fresh?: 'unread' | 'private' } {
  const fresh = (why: 'unread' | 'private') => ({
    id: newDesignId(designName(o.design, o.id), [...(o.taken ?? []), o.id], o.accountRead, o.random), replace: false, fresh: why,
  });
  if (!o.accountRead) return fresh('unread');
  const at = o.publishedAs ?? o.id;
  const mine = privateFor(o.privates, o.config, at);
  if (!mine) return { id: o.id, replace: false };
  if (sameJson(mine.design, o.design) || publishedStatus(o.config, at, mine.design) === 'same') {
    return { id: mine.id, replace: true };
  }
  return fresh('private');
}

/** What Save says when the design went under another id than the one it had. */
export function savedAsNewText(where: 'account' | 'browser', why: 'unread' | 'private' | 'taken' | 'reserved'): string {
  const at = where === 'account' ? 'to your account' : 'in this browser only';
  const reason = why === 'reserved'
    ? "Its key in the card's YAML is a reserved word, which no design can be kept under."
    : why === 'unread'
    ? 'Your designs could not be read from your account, so a private copy kept there is not replaced.'
    : why === 'private'
      ? 'Your private copy, which is different, is kept as it was.'
      : 'Another design was already saved in its place, and is kept as it was.';
  const only = where === 'browser' ? " Other phones and computers won't see it." : '';
  return `Saved ${at} as a new design.${only} ${reason}`;
}

/**
 * Where Publish puts the open design. A design is the dashboard's only when its
 * copy says so (`publishedAs`): then that id, its own published copy. Without
 * it, `id` when the dashboard has nothing there, or holds this very design
 * (adopted: the same comparison as `publishedStatus`, `own_only` left out on
 * both sides, since the designer settles that key on Save and an older
 * dashboard copy lacks it); and when the dashboard
 * holds a different design there, a fresh id (`newDesignId` over the
 * dashboard's ids and the private ones), so that design is never written over.
 * `beside` is that design's name, for the message.
 */
export function publishTarget(o: {
  config: Config; id: string; publishedAs?: string; design: TileDesign; privates: readonly PrivateDesign[];
  accountRead?: boolean; random?: () => number;
}): { id: string; beside?: string } {
  if (o.publishedAs) return { id: o.publishedAs };
  const designs = designsOf(o.config);
  const adopt = { ...o.config, designs: { ...designs, [o.id]: withoutOwnOnly(designs[o.id]) } } as Config;
  if (!Object.prototype.hasOwnProperty.call(designs, o.id) || publishedStatus(adopt, o.id, withoutOwnOnly(o.design)) !== 'differs') return { id: o.id };
  const taken = [...Object.keys(designs), ...(o.privates ?? []).flatMap(p => (p.publishedAs ? [p.id, p.publishedAs] : [p.id])), o.id];
  return { id: newDesignId(designName(o.design, o.id), taken, o.accountRead !== false, o.random), beside: designName(designs[o.id], o.id) };
}

/** The first line of the prompt before Update published copy, or the bar's
 *  Unpublish, writes over a design this copy never published there: `known`
 *  when the copy remembers what it published and this is not it, else when it
 *  cannot tell (a copy made before that was kept). */
export function foreignDesignText(name: string, known: boolean): string {
  return known
    ? `This dashboard's “${name}” is not the design you published from here. Another card or dashboard may keep its own design under this id.`
    : `This dashboard's “${name}” is not the same as your copy, and the designer cannot tell whether you published it from here.`;
}

/** A design object without its `own_only` key (anything else as it is). */
function withoutOwnOnly(d: unknown): unknown {
  if (!d || typeof d !== 'object' || !('own_only' in d)) return d;
  const { own_only: _drop, ...rest } = d as Record<string, unknown>;
  return rest;
}

/** The design as it would be with the name typed but not committed, or
 *  undefined when that text changes nothing (none, blank, or the name it has). */
export function withNameDraft(design: TileDesign | undefined, draft: string | undefined): TileDesign | undefined {
  if (!design || typeof draft !== 'string') return undefined;
  const name = draft.trim();
  return name && name !== (design.name ?? '') ? { ...design, name } : undefined;
}

/** The message when Delete did not take: the store names the place that kept it. */
export function deleteFailedText(where: 'account' | 'browser'): string {
  return where === 'account'
    ? 'Could not delete it from your account. Try again.'
    : 'Could not delete it. Try again.';
}
