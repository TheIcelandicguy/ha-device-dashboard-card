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
import { PROFILE_LABELS, getAllDevices, getDeviceProfile, nameWords } from '../helpers';
import { areaKeyUniverse } from '../room-filter';
import { NO_AREA } from '../view-filter';
import type { DesignScope } from '../design-scope';
import { isPlainObject } from '../import-guards';
import { STORED_WHEN, publishedStatus, usesOf, type UseOn } from './config-ops';
import type { PrivateDesign } from './store';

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

/** The devices of the kinds a design is for (every device when it names none),
 *  by the kind `fleetOf` gives them, in name order. */
export function devicesOfKinds(devices: readonly HADevice[], config: Config, profiles: readonly DeviceProfile[]): HADevice[] {
  const kinds = new Set<string>(profiles ?? []);
  const ofKind = new Set(fleetOf(devices, config).filter(f => kinds.size === 0 || kinds.has(f.profile)).map(f => f.id));
  return (devices ?? []).filter(d => ofKind.has(d.device_id))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.device_id < b.device_id ? -1 : a.device_id > b.device_id ? 1 : 0));
}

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

/** The card's `designs` map, or an empty one. */
function designsOf(config: Config): Record<string, unknown> {
  return isPlainObject(config?.designs) ? config.designs : {};
}

export interface MyDesignRow {
  id: string;
  name: string;
  kinds: string;
  /** Under its publish id, the card holds it: as saved here, or another version. */
  published: 'no' | 'same' | 'differs';
}

/** "My designs": the store's list, each with whether the card carries it. */
export function myDesignRows(privates: readonly PrivateDesign[], config: Config): MyDesignRow[] {
  return privates.map(p => {
    const at = p.publishedAs ?? p.id;
    const s = p.publishedAs ? publishedStatus(config, at, p.design) : 'unpublished';
    return {
      id: p.id,
      name: designName(p.design, p.id),
      kinds: kindsLabel(p.design?.applies_to),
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
export function publishLabel(status: 'unpublished' | 'same' | 'differs', short = false): string {
  if (status === 'unpublished') return short ? '' : 'Private';
  const head = short ? 'published' : 'Published';
  return status === 'differs' ? `${head} · unpublished changes` : `${head} · ${STORED_WHEN}`;
}

/** The note under "Use on": its ticks change the card config like a publish. */
export const USE_ON_NOTE = `Changes here are ${STORED_WHEN}.`;

/** What the designer says after an unpublish. */
export const UNPUBLISH_NOTE = `Unpublished. Your private copy is kept. The change is ${STORED_WHEN}.`;

export interface DashboardRow {
  id: string;
  name: string;
  kinds: string;
  /** A private copy exists under this id (or was published as it). */
  hasPrivate: boolean;
}

/** "On this dashboard": the keys of the card's `designs`, in config order. */
export function dashboardRows(privates: readonly PrivateDesign[], config: Config): DashboardRow[] {
  const mine = new Set<string>();
  for (const p of privates) { mine.add(p.id); if (p.publishedAs) mine.add(p.publishedAs); }
  return Object.entries(designsOf(config)).map(([id, d]) => ({
    id,
    name: designName(d, id),
    kinds: kindsLabel(isPlainObject(d) ? d.applies_to : undefined),
    hasPrivate: mine.has(id),
  }));
}

/** The private copy that a published design opened from the dashboard list
 *  becomes, when there is none yet. Undefined when the card has no such design. */
export function privateFromPublished(config: Config, id: string, now: string): PrivateDesign | undefined {
  const d = designsOf(config)[id];
  if (!isPlainObject(d)) return undefined;
  return { id, design: JSON.parse(JSON.stringify(d)) as TileDesign, updated: now, publishedAs: id };
}

/** The private copy a design id belongs to: the one with that id, or the one
 *  published under it. */
export function privateFor(privates: readonly PrivateDesign[], id: string): PrivateDesign | undefined {
  return privates.find(p => p.id === id) ?? privates.find(p => p.publishedAs === id);
}

export interface UseOnChoice {
  /** Stable key for rendering and for the headless checks. */
  key: string;
  label: string;
  on: UseOn;
  ticked: boolean;
}

export interface UseOnChoices {
  everywhere: UseOnChoice;
  views: UseOnChoice[];
  rooms: UseOnChoice[];
  /** Devices that already use it, then the search matches (without repeats). */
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
 * tick can always be taken back; devices are the ones that use it and then the
 * matches for `query`.
 */
export function useOnChoices(config: Config, id: string, fleet: readonly FleetDevice[], query = ''): UseOnChoices {
  const uses = usesOf(config, id);
  const ticked = (on: UseOn) => uses.some(u => sameUse(u, on));
  const choice = (on: UseOn, label: string): UseOnChoice => ({ key: useOnKey(on), label, on, ticked: ticked(on) });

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
 * away — rather than by the user: the open design's private copy when it has
 * unsaved changes, else nothing. Only the private copy: a forced close never
 * publishes and never sends a config. The user's own Close keeps its Save /
 * Discard / Cancel prompt and does not come here.
 */
export function forcedCloseCopy(o: {
  dirty: boolean; id?: string; design?: TileDesign; publishedAs?: string;
}, now: string): PrivateDesign | undefined {
  if (!o.dirty || !o.id || !o.design || typeof o.design !== 'object') return undefined;
  return { id: o.id, design: o.design, updated: now, ...(o.publishedAs ? { publishedAs: o.publishedAs } : {}) };
}
