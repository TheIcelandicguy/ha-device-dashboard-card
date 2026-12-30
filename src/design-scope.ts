/**
 * The Design tab's scope model, as pure functions.
 *
 * The tab is scope-first: you pick WHERE you are editing, and the same control
 * list redraws for that layer. Everything about what a scope is, what it may
 * set, and how devices are grouped for picking one lives here — no DOM, no
 * `hass`, no Lit — so the rules can be tested and the editor keeps only markup.
 *
 * Scopes are the rungs of the family ladders in `cascade.ts`. They are not the
 * same set for every family, and `scopeCanSet` is the single place that says so.
 */
import type { HADevice, DeviceProfile, HADeviceDashboardConfig, DeviceStyle } from './types';
import { FACTORY_DEFAULTS, PROFILE_LABELS } from './helpers';
import { NO_DESIGN, designIdsAt } from './cascade';
import { compiledFor } from './designer/compile';
import { excludedByOwnOnly, type OwnerRegistry } from './designer/expand';
import { isPlainObject, dropUndefined } from './import-guards';

/** Where the user is editing. */
export type DesignScope =
  | { kind: 'global' }
  | { kind: 'view'; id: string }
  | { kind: 'room'; name: string }
  | { kind: 'type'; profile: DeviceProfile }
  | { kind: 'device'; id: string };

export const GLOBAL_SCOPE: DesignScope = { kind: 'global' };

/** The three families from `cascade.ts`, as the editor groups its controls. */
export type DesignFamily = 'tile' | 'container' | 'chrome';

/**
 * Which scopes may set which family. The gaps are the honest ones documented on
 * the cascades: a grid needs something to hold it, so Container stops at the
 * room; a room does not contain the card's header, so chrome stops at the view.
 *
 * The editor asks this instead of hiding controls by hand, so a control cannot
 * appear at a layer the renderer would ignore.
 */
export function scopeCanSet(scope: DesignScope, family: DesignFamily): boolean {
  switch (family) {
    case 'tile':      return true;                       // every rung
    case 'container': return scope.kind === 'global' || scope.kind === 'view' || scope.kind === 'room';
    case 'chrome':    return scope.kind === 'global' || scope.kind === 'view';
  }
}

/** Why a family is unavailable here — shown in place of the controls, so the
 *  ladder is taught rather than discovered. */
export function whyUnavailable(scope: DesignScope, family: DesignFamily): string | undefined {
  if (scopeCanSet(scope, family)) return undefined;
  if (family === 'container') {
    return scope.kind === 'device'
      ? 'Columns, tile size and gap belong to the grid a tile sits in, not to one device. Set them on the room, the view, or the card.'
      : 'A device type is a set of tiles scattered across rooms, so it has no grid of its own. Set these on the room, the view, or the card.';
  }
  return 'The header and the card surface belong to the card. Only a view can restyle them, because a view replaces what the whole card shows.';
}

/** Stable string for persistence and equality — scopes are compared a lot. */
export function scopeKey(scope: DesignScope): string {
  switch (scope.kind) {
    case 'global': return 'global';
    case 'view':   return `view:${scope.id}`;
    case 'room':   return `room:${scope.name}`;
    case 'type':   return `type:${scope.profile}`;
    case 'device': return `device:${scope.id}`;
  }
}

/**
 * Rebuild a scope from its key, dropping anything that no longer exists — a
 * persisted scope outlives the room or device it names, and reopening the editor
 * onto a device that was deleted would show controls writing into nothing.
 */
export function parseScopeKey(
  key: string | null | undefined,
  known: { views: string[]; rooms: string[]; types: string[]; devices: string[] },
): DesignScope {
  if (!key || key === 'global') return GLOBAL_SCOPE;
  const sep = key.indexOf(':');
  if (sep < 0) return GLOBAL_SCOPE;
  const kind = key.slice(0, sep);
  const id = key.slice(sep + 1);
  if (kind === 'view'   && known.views.includes(id))   return { kind: 'view', id };
  if (kind === 'room'   && known.rooms.includes(id))   return { kind: 'room', name: id };
  if (kind === 'type'   && known.types.includes(id))   return { kind: 'type', profile: id as DeviceProfile };
  if (kind === 'device' && known.devices.includes(id)) return { kind: 'device', id };
  return GLOBAL_SCOPE;
}

/** How the device tree is grouped while picking a scope. */
export type GroupBy = 'room' | 'integration' | 'type';

export interface ScopeGroup {
  /** Group heading. */
  label: string;
  /** The scope the heading itself selects, when the grouping is also a layer.
   *  Integration grouping has none — it is navigation, not a rung. */
  scope?: DesignScope;
  devices: Array<{ id: string; name: string }>;
}

/**
 * Devices grouped for the scope picker. With a fleet of any size a flat list of
 * devices is unusable, so the tree is grouped first and expanded second.
 *
 * Room and type groupings double as layers — their headings select the room or
 * device-type scope. Integration is browse-only: it is a real property of a
 * device but not a rung on any ladder, so its heading selects nothing.
 */
export function groupDevices(
  devices: HADevice[],
  by: GroupBy,
  profileOf: (d: HADevice) => DeviceProfile,
): ScopeGroup[] {
  const groups = new Map<string, ScopeGroup>();
  for (const d of devices) {
    let label: string;
    let scope: DesignScope | undefined;
    if (by === 'room') {
      label = d.area || 'No room';
      // '' is a real area key the renderer uses; keep it rather than the label.
      scope = { kind: 'room', name: d.area ?? '' };
    } else if (by === 'type') {
      const p = profileOf(d);
      label = p;
      scope = { kind: 'type', profile: p };
    } else {
      label = d.integration || 'unknown';
      scope = undefined;
    }
    let g = groups.get(label);
    if (!g) { g = { label, scope, devices: [] }; groups.set(label, g); }
    g.devices.push({ id: d.device_id, name: d.name });
  }
  for (const g of groups.values()) g.devices.sort((a, b) => a.name.localeCompare(b.name));
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Human label for the scope chip — "Room · Eldhus", "Device · Lampi". */
export function scopeLabel(
  scope: DesignScope,
  lookup: { viewName: (id: string) => string; deviceName: (id: string) => string },
): string {
  switch (scope.kind) {
    case 'global': return 'Global';
    case 'view':   return `View · ${lookup.viewName(scope.id)}`;
    case 'room':   return `Room · ${scope.name || 'No room'}`;
    case 'type':   return `Type · ${scope.profile}`;
    case 'device': return `Device · ${lookup.deviceName(scope.id)}`;
  }
}

/**
 * The config object a scope writes into, or undefined when nothing is set there
 * yet. Read-only: the editor owns the patching, this only says where to look, so
 * that "is anything set here?" has one answer.
 */
export function scopeBlock(
  config: HADeviceDashboardConfig,
  scope: DesignScope,
): Record<string, unknown> | undefined {
  switch (scope.kind) {
    case 'global': return config as unknown as Record<string, unknown>;
    case 'view':   return (config.views ?? []).find(v => v.id === scope.id) as unknown as Record<string, unknown> | undefined;
    case 'room':   return config.area_styles?.[scope.name] as unknown as Record<string, unknown> | undefined;
    case 'type':   return config.profile_styles?.[scope.profile] as unknown as Record<string, unknown> | undefined;
    case 'device': return config.device_styles?.[scope.id] as unknown as Record<string, unknown> | undefined;
  }
}

/** How many design keys a scope overrides — drives the "n set here" badge on
 *  every rung, so the tree shows where customisation actually lives. */
export function overrideCount(config: HADeviceDashboardConfig, scope: DesignScope, keys: string[]): number {
  const block = scopeBlock(config, scope);
  if (!block) return 0;
  return keys.filter(k => block[k] !== undefined).length;
}

/**
 * The design keys a scope can hold, by family. One list, so the scope badges,
 * the "n set here" header and the changes panel cannot disagree about what
 * counts as customisation — they each had their own copy, which is how counts
 * drift apart.
 */
export const DESIGN_KEYS = {
  tile: ['theme', 'color', 'tile_style', 'power_monitor_variant', 'tile_layout',
    'sensors', 'show_graphs', 'elements', 'energy_period', 'design'],
  /** `tileGap` is AreaStyle's spelling of the same idea as `tile_gap`. */
  container: ['columns', 'tile_size', 'tileGap', 'tile_gap'],
  /**
   * `header_cards` / `footer_cards` are deliberately absent. They are chrome for
   * the *cascade* — a view replaces the card-wide list — but they hold content
   * the user authored, not a look. Listing them here fed them to
   * `collectOverrides`, so the Changes panel's "Reset all" deleted a view's
   * embedded cards outright. `extra_card_style` and `area_card_placement` — how
   * those cards are painted and where they sit — are the look, and do belong.
   */
  chrome: ['style', 'extra_card_style', 'area_card_placement'],
} as const;

/**
 * Settings that exist only on a device and have no ladder above them, each with
 * its own block in the Design panel: the tile's backdrop photo, its animated
 * icons, the readings it borrows from other devices, and what its inputs do.
 *
 * They are design keys for every purpose the panel serves — the "n set here"
 * badge, the scope tree's counts, the Changes panel and "Reset all" — and were
 * invisible to all four, so a device with a photo and input actions reported
 * "nothing set — all inherited" and survived a reset.
 */
export const DEVICE_ONLY_KEYS: string[] = [
  'bg_image', 'bg_image_size',
  'tile_icon', 'tile_icon_off', 'tile_icon_speed', 'tile_icon_size', 'entity_animations',
  'extra_sensors', 'radio_stations', 'input_actions',
  'confirm_off',
];

/**
 * The keys of a device's block that are its LOOK — what "Reset look" clears.
 *
 * Everything else in the block is what the device does or shows: its input
 * actions, the confirm-off guard, borrowed sensors, a forced type, the energy
 * entity, hidden entities, radio presets, which chips it lists. An allow-list
 * of look keys rather than of content keys, so a key added to `DeviceStyle`
 * later survives a reset until someone decides it is a look.
 */
export const DEVICE_LOOK_KEYS: string[] = [
  'theme', 'color', 'tile_style', 'power_monitor_variant', 'tile_layout',
  'show_graphs', 'elements', 'design',
  'bg_image', 'bg_image_size',
  'tile_icon', 'tile_icon_off', 'tile_icon_speed', 'tile_icon_size', 'entity_animations',
];

/**
 * Config keys that describe *content* (what's shown), preserved by "Reset look".
 *
 * The rule: anything that decides *which* devices or tiles appear belongs here,
 * whatever else it does. `devices` was added late and missed it, so "Reset
 * look" — which promises in as many words to keep rooms and devices — deleted
 * the whitelist and a one-device card sprang back to the whole fleet. Every key
 * of the config is in this list or in `RESET_LOOK_CLEARS`; `npm run test:card`
 * fails on one in neither, so a new key has to be put in one of them.
 */
export const RESET_LOOK_KEEP: readonly string[] = [
  'type', 'title', 'mode', 'universal_scope', 'include_integrations', 'exclude_integrations',
  'include_domains', 'exclude_domains', 'areas', 'devices', 'hidden_devices', 'favorites',
  'hidden_entities', 'show_offline', 'views', 'default_view', 'delegate_controls', 'dimmer_hold',
  // "What to show" content (the Chips & metrics section + Header/Graphs picks):
  // these describe content, not the visual look, so "Reset look" keeps them.
  'sensors', 'graph_sensors', 'energy_period', 'header_chips', 'area_header_chips',
  // Things the user authored or wired up, which no "look" contains: embedded
  // cards, radio presets, which entities count as lights, what Needs
  // attention reports, the sort order and whether rooms are drawn at all.
  // All of these used to go in one unarmed click.
  'header_cards', 'footer_cards', 'area_cards', 'radio_stations',
  'light_labels', 'light_entities',
  'show_attention', 'attention_battery', 'attention_muted_integrations', 'include_beta_updates',
  'show_firmware_summary',
  'sort_by', 'show_rooms',
  // Tile designs are written by hand in YAML and stay. Which layer uses one is
  // look: the card's, the rooms', the types' and the devices' `design` go. A
  // view's `design` stays with the view, as its other settings do, because
  // `views` is kept whole.
  'designs',
  // Which free tiles appear, and their section's title: placed on purpose, and
  // no look contains them.
  'special_tiles', 'special_tiles_title',
];

/**
 * Config keys that are the card's LOOK, which "Reset look" clears (to
 * `factoryLook()`'s value where it has one). `device_styles` is here because its
 * look goes; what a device does in it is kept by `keepDeviceContent`.
 */
export const RESET_LOOK_CLEARS: readonly string[] = [
  'columns', 'tile_size', 'tile_style', 'smart_tile_styles', 'power_monitor_variant', 'show_graphs',
  'tile_layout', 'tile_opacity', 'card_opacity', 'header_opacity', 'header_show_title',
  'header_show_stats', 'header_show_cloud', 'header_show_orbs', 'effects', 'show_collapse_all',
  'card_bg_image', 'card_bg_image_size', 'show_power_bar', 'power_bar_max', 'show_entity_list',
  'theme', 'style', 'area_styles', 'device_styles', 'profile_styles', 'style_presets',
  'custom_styles', 'graph_hours', 'graph_style', 'graph_line_color', 'extra_card_style',
  'area_card_placement', 'show_header', 'graph_sensor_colors', 'design',
];

/** `device_styles` with every look key removed — undefined when nothing is left. */
export function keepDeviceContent(
  styles: Record<string, DeviceStyle> | undefined,
): Record<string, DeviceStyle> | undefined {
  if (!styles) return undefined;
  const out: Record<string, DeviceStyle> = {};
  for (const [id, block] of Object.entries(styles)) {
    if (!block || typeof block !== 'object') continue;
    const kept: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(block)) {
      if (v !== undefined && !DEVICE_LOOK_KEYS.includes(k)) kept[k] = v;
    }
    if (Object.keys(kept).length) out[id] = kept as DeviceStyle;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Every id a layer sets as its tile `design`, card first and most specific last,
 * the Tile family's rungs in the order `designs`' conflict checks name them. A
 * list yields one entry per id, in its order. Only non-empty strings count — the
 * test `cascade.designIdsAt` applies — and `'none'` is included, since it is a
 * setting too (ids after it at the same rung are listed, though the lookup never
 * reaches them).
 */
export function designAssignments(config: HADeviceDashboardConfig): Array<{ scope: DesignScope; id: string }> {
  const out: Array<{ scope: DesignScope; id: string }> = [];
  const add = (scope: DesignScope, v: unknown) => {
    for (const id of designIdsAt(v)) out.push({ scope, id });
  };
  add(GLOBAL_SCOPE, config.design);
  // A hand-written views list can hold a null entry; skip it rather than throw.
  for (const v of config.views ?? []) if (v) add({ kind: 'view', id: v.id }, v.design);
  for (const [name, b] of Object.entries(config.area_styles ?? {})) add({ kind: 'room', name }, b?.design);
  for (const [profile, b] of Object.entries(config.profile_styles ?? {})) {
    add({ kind: 'type', profile: profile as DeviceProfile }, b?.design);
  }
  for (const [id, b] of Object.entries(config.device_styles ?? {})) add({ kind: 'device', id }, b?.design);
  return out;
}

/**
 * `base` with every design key taken from `from`: `designs`, the card's
 * `design`, and the `design` of each view, room, type and device block. Nothing
 * else of `from` is read, so the editor stays the owner of every other key;
 * this is how it takes what the tile designer sends back. A block left empty is
 * removed, and a map with no block left; a block or map in `base` that is not a
 * plain object is left alone, and a view `base` lacks is not created. Blocks
 * and views whose design did not change keep their identity.
 *
 * Views are matched by position, not by id: ids can be missing or repeated, and
 * a lookup by id would hand one view's design to another. That relies on the
 * designer being modal and never adding, removing or reordering views — so the
 * two lists have the same length. A view is taken only when it is a plain object
 * at the same index in both lists with the same `id` (or none in both); when the
 * lengths differ, no view is taken at all. A view whose only key was its
 * `design` becomes `{}` when that design goes; it keeps its place in the list.
 */
export function takeDesignKeys(base: HADeviceDashboardConfig, from: Record<string, unknown>): HADeviceDashboardConfig {
  type O = Record<string, unknown>;
  const own = (o: unknown, k: string): unknown =>
    (isPlainObject(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  // One block (or view) with `f`'s design: the same object when that changes
  // nothing, undefined when nothing is left in it.
  const pick = (b: unknown, f: unknown): unknown => {
    const want = own(f, 'design');
    if ((b !== undefined && !isPlainObject(b)) || JSON.stringify(want) === JSON.stringify(own(b, 'design'))) return b;
    const next: O = { ...(b as O | undefined), design: want };
    if (want === undefined) delete next.design;
    return Object.keys(next).length ? next : undefined;
  };
  // special_tiles travels with the designs: the designer places a free tile there.
  const out: O = { ...base, designs: from.designs, design: from.design, special_tiles: from.special_tiles };
  const fv = from.views, bv = base.views;
  if (Array.isArray(bv) && Array.isArray(fv) && fv.length === bv.length) {
    out.views = bv.map((v, i) => {
      if (!isPlainObject(fv[i]) || own(fv[i], 'id') !== own(v, 'id')) return v;
      // A view left with no key is an empty view, not the old one back: views
      // are matched by position, so it cannot be dropped from the list.
      const next = pick(v, fv[i]);
      return next === undefined && isPlainObject(v) ? {} : next ?? v;
    });
  }
  for (const key of ['area_styles', 'profile_styles', 'device_styles'] as const) {
    const b: unknown = base[key], f = from[key];
    if (b !== undefined && !isPlainObject(b)) continue;
    const map: O = {};
    for (const n of new Set([...Object.keys((b ?? {}) as O), ...Object.keys(isPlainObject(f) ? f : {})])) {
      const v = n === '__proto__' ? undefined : pick(own(b, n), own(f, n));
      if (v !== undefined) map[n] = v;
    }
    out[key] = Object.keys(map).length ? map : undefined;
  }
  return dropUndefined(out) as unknown as HADeviceDashboardConfig;
}

/** One line of the editor's Conflicts panel. */
export interface ConfigConflict { title: string; detail: string }

/**
 * Everything wrong with how the config uses tile designs, as Conflicts-panel
 * lines: a `design` set with no `designs`, an id that is not there, a design
 * with errors, a design that a type or device picks but whose `applies_to`
 * leaves that type out, a device that picks a design marked `own_only` whose
 * entities it does not own, a design keyed `none` (which `design: none` can
 * never reach), a card-wide design every view overrides, and `special_tiles`
 * written in a shape the card cannot read (not a list, a bare id, an entry
 * with no `design`) or listed on a card whose views never show it. Ids after a
 * `none` at the same rung are never tried, so nothing is said about them.
 *
 * Pure. The caller names a scope (`layerName`) and says what type a device is
 * (`profileOf`, honouring `device_styles[id].profile`), and may give a device's
 * entities (`entitiesOf`; without it the `own_only` check is left out) and the
 * entity registry (`registry`, `hass.entities`), since these need the
 * discovered fleet.
 */
export function designConflicts(
  c: HADeviceDashboardConfig,
  opts: {
    layerName: (scope: DesignScope) => string;
    profileOf: (deviceId: string) => DeviceProfile | undefined;
    entitiesOf?: (deviceId: string) => ReadonlyArray<{ entity_id: string; borrowed_from?: string; device_id?: string }> | undefined;
    registry?: OwnerRegistry;
  },
): ConfigConflict[] {
  const out: ConfigConflict[] = [];
  const designs = isPlainObject(c.designs) ? c.designs as Record<string, unknown> : undefined;
  const has = (id: string) => !!designs && Object.prototype.hasOwnProperty.call(designs, id);
  const layer = opts.layerName;
  // `none` undoes a design set above; it names no design, so it cannot dangle.
  // It also ends its rung: the ids after it there are never looked up. (One
  // rung's entries share their scope object.)
  const stopped = new Set<DesignScope>();
  const assigned = designAssignments(c).filter(a => {
    if (stopped.has(a.scope)) return false;
    if (a.id === NO_DESIGN) { stopped.add(a.scope); return false; }
    return true;
  });

  // special_tiles: a list of `- design: <id>`. Anything else draws nothing,
  // so say how it is written.
  const special: unknown = c.special_tiles;
  if (special !== undefined && !Array.isArray(special)) {
    out.push({
      title: 'special_tiles is not a list',
      detail: 'special_tiles is a list with one entry per tile, each written - design: <id>, so Special tiles draws nothing. Put a dash before each design:.',
    });
  }
  let noDesign = 0;
  // Each id once, missing or naming a design that is not free.
  const seen = new Set<string>();
  for (const entry of Array.isArray(special) ? special : []) {
    if (typeof entry === 'string') {
      if (seen.has(`'${entry}`)) continue;
      seen.add(`'${entry}`);
      out.push({
        title: `special_tiles lists ${entry} as a bare id`,
        detail: `Special tiles draws nothing for it. Write each entry as - design: ${entry} (a design: key under the dash).`,
      });
      continue;
    }
    const id = isPlainObject(entry) ? (entry as { design?: unknown }).design : undefined;
    if (typeof id !== 'string') {
      noDesign++;
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    if (!has(id)) {
      out.push({
        title: `Special tile not found: ${id}`,
        detail: `special_tiles lists ${id}, and there is no ${id} under designs:, so Special tiles draws nothing for it. Add it, or remove it from special_tiles.`,
      });
    } else if (compiledFor(designs![id]).panel === true) {
      out.push({
        title: `Special tile "${id}" is a panel`,
        detail: `special_tiles lists ${id}, a panel (panel: true), which is drawn by the panel card, not here, so Special tiles draws nothing for it. `
          + 'Remove it from special_tiles.',
      });
    } else if (compiledFor(designs![id]).free !== true) {
      out.push({
        title: `Special tile "${id}" is not a free tile`,
        detail: `special_tiles lists ${id}, which is a device tile design (no free: true), so Special tiles draws nothing for it. `
          + 'A free tile is made with free: true and reads only fixed entities.',
      });
    }
  }

  for (let i = 0; i < noDesign; i++) {
    out.push({
      title: 'A special_tiles entry has no design',
      detail: 'Each entry of special_tiles is written - design: <id>, naming a free design under designs:. This one names none, so it draws nothing.',
    });
  }

  // A card with views shows Special tiles only in a tiles view that asks for it.
  const views = (c.views ?? []).filter(Boolean);
  const drawable = Array.isArray(special) && special.some(e => {
    const id = isPlainObject(e) ? (e as { design?: unknown }).design : undefined;
    if (typeof id !== 'string' || !has(id)) return false;
    const compiled = compiledFor(designs![id]);
    return compiled.free === true && compiled.panel !== true;
  });
  if (drawable && views.length && !views.some(v => v.show_special === true && v.layout !== 'glance')) {
    out.push({
      title: 'No view shows Special tiles',
      detail: 'This card has views, and a view shows the Special tiles section only with show_special: true (Views tab → Show Special tiles section); a glance view never does. '
        + 'Turn it on in one view, or the free tiles in special_tiles are never seen.',
    });
  }

  if (!designs || !Object.keys(designs).length) {
    if (assigned.length) {
      out.push({
        title: 'A tile design is set but there are no designs',
        detail: `design is set at ${assigned.map(a => `${layer(a.scope)} (${a.id})`).join(', ')}, and the card has no designs: map, `
          + 'so it does nothing. Make one with ◇ Design tiles at the top of the Design tab, or write it under designs: in the dashboard\'s code editor, or remove the setting.',
      });
    }
    return out;
  }

  const missing = new Map<string, string[]>();
  for (const a of assigned) {
    if (has(a.id)) continue;
    if (!missing.has(a.id)) missing.set(a.id, []);
    missing.get(a.id)!.push(layer(a.scope));
  }
  for (const [id, layers] of missing) {
    out.push({
      title: `Tile design not found: ${id}`,
      detail: `Set at ${layers.join(', ')}. There is no ${id} under designs:, so it is skipped. Add it, or pick another design in Design → Tile.`,
    });
  }

  if (has(NO_DESIGN)) {
    out.push({
      title: `A tile design is called ${NO_DESIGN}`,
      detail: `design: ${NO_DESIGN} means "no design", so the design under designs.${NO_DESIGN} can never be picked or drawn, `
        + 'and the Design picker leaves it out. Give it another id.',
    });
  }

  for (const [id, raw] of Object.entries(designs)) {
    const compiled = compiledFor(raw);
    if (compiled.ok) continue;
    const first = compiled.errors[0];
    const n = compiled.errors.length;
    out.push({
      title: `Tile design "${id}" has ${n} error${n === 1 ? '' : 's'}`,
      detail: `${first ? `${first.path || '(design)'}: ${first.message}. ` : ''}`
        + (compiled.panel === true
          ? 'A panel is drawn by the panel card, not here.'
          : compiled.free === true
          ? 'Special tiles shows the errors in its place until the design is fixed.'
          : 'Every tile that uses it shows the errors instead of the device until the design is fixed.'),
    });
  }

  // A free design picked at a device rung: device tiles skip it, every time.
  for (const a of assigned) {
    if (!has(a.id) || compiledFor(designs[a.id]).free !== true) continue;
    if (compiledFor(designs[a.id]).panel === true) {
      out.push({
        title: `Tile design "${a.id}" is a panel`,
        detail: `${layer(a.scope)} picks ${a.id}, a panel, which is drawn by the panel card, not here; device tiles skip it. `
          + 'Pick another design there.',
      });
      continue;
    }
    out.push({
      title: `Tile design "${a.id}" is a free tile`,
      detail: `${layer(a.scope)} picks ${a.id}, a free tile, which is drawn only in Special tiles; device tiles skip it. `
        + 'List it under special_tiles instead, or pick another design there.',
    });
  }

  // A type or a device that picks a design its applies_to leaves out: the pick
  // can never be drawn there, so the lookup skips it every time.
  const typeLabel = (p: DeviceProfile) => PROFILE_LABELS[p] ?? p;
  for (const a of assigned) {
    if ((a.scope.kind !== 'type' && a.scope.kind !== 'device') || !has(a.id)) continue;
    const compiled = compiledFor(designs[a.id]);
    const types = compiled.ok ? compiled.design?.applies_to : undefined;
    if (!types?.length) continue;
    const profile = a.scope.kind === 'type' ? a.scope.profile : opts.profileOf(a.scope.id);
    if (!profile || types.includes(profile)) continue;
    out.push({
      title: `Tile design "${a.id}" does not apply to ${typeLabel(profile)}`,
      detail: `${layer(a.scope)} picks ${a.id}, but its applies_to is ${types.map(typeLabel).join(', ')}, `
        + `so ${a.scope.kind === 'type' ? 'those tiles skip' : 'the tile skips'} it. `
        + `Add ${profile} to applies_to, or pick another design there.`,
    });
  }

  // A device that picks a design tied to another device's entities (`own_only`):
  // the card skips it on that tile every time. A room, a view or the card may
  // hold such a design on purpose (it draws on its owner there), so only the
  // device rung is a pick that can never draw.
  if (opts.entitiesOf) {
    for (const a of assigned) {
      if (a.scope.kind !== 'device' || !has(a.id)) continue;
      const entities = opts.entitiesOf(a.scope.id);
      if (!entities) continue;
      const compiled = compiledFor(designs[a.id]);
      if (!excludedByOwnOnly(compiled, { device_id: a.scope.id, entities }, opts.registry)) continue;
      out.push({
        title: `Tile design "${a.id}" is drawn only on the device it reads`,
        detail: `${layer(a.scope)} picks ${a.id}, which reads another device's entities and is set to draw only on that device. `
          + `Other devices skip this design. Pick another design there, or open ${a.id} in the designer and untick `
          + `"Only on …" in its Tile settings.`,
      });
    }
  }

  // A view's design that does not fit a tile hands it on to the card's, so the
  // card-wide design is unreachable only when every view stops the lookup with
  // none. (Rooms, types and devices can stop it too, but not for every tile.)
  // A card id a view lists before its none still draws there, through the view.
  const cardIds = designIdsAt(c.design);
  const cardStop = cardIds.indexOf(NO_DESIGN);
  const cardReal = cardStop < 0 ? cardIds : cardIds.slice(0, cardStop);
  const before = (v: { design?: unknown }): string[] | undefined => {
    const ids = designIdsAt(v.design);
    const stop = ids.indexOf(NO_DESIGN);
    return stop < 0 ? undefined : ids.slice(0, stop);
  };
  const unreached = views.length ? cardReal.filter(id => views.every(v => before(v)?.includes(id) === false)) : [];
  if (unreached.length) {
    out.push({
      title: 'The card-wide tile design never shows',
      detail: `Every view's design holds none, which stops the lookup before the card's (${unreached.join(', ')}). `
        + 'Take none out of one view, or remove the card-wide design.',
    });
  }
  return out;
}

export const ALL_DESIGN_KEYS: string[] = [
  ...DESIGN_KEYS.tile, ...DESIGN_KEYS.container, ...DESIGN_KEYS.chrome,
];

/** Every key a scope of this kind can hold. Only a device carries the
 *  ladder-less extras, so only a device counts them. */
export function keysForScope(scope: DesignScope): string[] {
  return scope.kind === 'device' ? [...ALL_DESIGN_KEYS, ...DEVICE_ONLY_KEYS] : ALL_DESIGN_KEYS;
}

/** One thing the config changes away from the built-in look. */
export interface DesignOverride {
  scope: DesignScope;
  /** Config key, or a palette key when `palette` is true. */
  key: string;
  value: unknown;
  /** True for a colour in `style` that differs from the theme it sits on —
   *  those are overrides of the THEME rather than of a parent layer. */
  palette?: boolean;
}

/**
 * Everything the config sets away from the default look, across every scope.
 *
 * Answers "what have I actually customised?", which is the question a new user is
 * really asking when they cannot tell what stays and what does not. Pure: the
 * caller supplies the theme's palette, because resolving a theme name to colours
 * belongs to themes.ts and dragging it in here would couple the two.
 */
export function collectOverrides(
  config: HADeviceDashboardConfig,
  themePalette: Record<string, unknown> | undefined,
): DesignOverride[] {
  const out: DesignOverride[] = [];
  const push = (scope: DesignScope, block: Record<string, unknown> | undefined, keys: string[]) => {
    if (!block) return;
    for (const k of keys) if (block[k] !== undefined) out.push({ scope, key: k, value: block[k] });
  };

  // Card level: the design keys, minus `style` — its palette keys are compared
  // against the theme below rather than counted wholesale, or every themed card
  // would report one permanent "change".
  //
  // A value equal to the factory default is not a change either. A card made
  // in the GUI is seeded with the factory look (`tile_style: 'default'`,
  // `tile_size: 'md'`, `columns: 3`), so a card nobody had touched opened on
  // "◆ 3 changes". Card level only: lower down, the same value is an override
  // of whatever the card says.
  const factory = FACTORY_DEFAULTS as Record<string, unknown>;
  const card = config as unknown as Record<string, unknown>;
  push(GLOBAL_SCOPE, card,
    ALL_DESIGN_KEYS.filter(k => k !== 'style' && k !== 'theme' && k !== 'tileGap'
      && !(factory[k] !== undefined && card[k] === factory[k])));

  const style = (config.style ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(style)) {
    if (v === undefined) continue;
    // A palette key equal to the theme's is not a change; a non-palette key
    // (radius, fonts, header geometry) always is, since no theme sets those.
    const base = themePalette?.[k];
    if (base !== undefined && base === v) continue;
    out.push({ scope: GLOBAL_SCOPE, key: k, value: v, palette: base !== undefined });
  }

  for (const v of config.views ?? []) {
    push({ kind: 'view', id: v.id }, v as unknown as Record<string, unknown>, ALL_DESIGN_KEYS);
  }
  for (const [name, block] of Object.entries(config.area_styles ?? {})) {
    push({ kind: 'room', name }, block as unknown as Record<string, unknown>, ALL_DESIGN_KEYS);
  }
  for (const [profile, block] of Object.entries(config.profile_styles ?? {})) {
    push({ kind: 'type', profile: profile as DeviceProfile }, block as unknown as Record<string, unknown>, ALL_DESIGN_KEYS);
  }
  for (const [id, block] of Object.entries(config.device_styles ?? {})) {
    push({ kind: 'device', id }, block as unknown as Record<string, unknown>,
      [...ALL_DESIGN_KEYS, ...DEVICE_ONLY_KEYS]);
  }
  return out;
}
