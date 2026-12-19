/**
 * The detection report: what the card made of a fleet, with nothing in it that
 * says whose fleet it is.
 *
 * Detection on hardware nobody here owns is the likeliest source of the next
 * real bug, and "paste your device registry" is too much to ask of someone
 * reporting one. This builds the answer to the only question that matters —
 * which devices did the card see, and what did it decide each one was — out of
 * the fields detection actually reads, and nothing else.
 *
 * ── What is in a report, and what is not ─────────────────────────────────────
 *
 * Per device: integration, manufacturer, model, model_id, hw_version,
 * sw_version, the profile / label / generation the card chose, and per entity
 * its domain, entity_category, device_class and (lights) colour modes.
 *
 * Never: the device's name, its area, its IP, its registry id, any entity id,
 * any friendly name, any state. Those are not scrubbed — they are not read.
 * A report is assembled field by field from an allow-list, so a field added to
 * `HADevice` later is absent until someone adds it here on purpose.
 *
 * Two things stand in for what was left out, because a report is meant to be
 * pasted straight into `scripts/fixtures/detection-devices.json`:
 *
 *   - `name` is `<model> N`, the same placeholder the fixture harvest writes.
 *   - `entity_id` is synthetic. Detection does read a handful of tokens out of
 *     entity ids (`_switch_0`, `input`, `button`, `channel`), so those tokens —
 *     and only those — are carried over: `switch.kitchen_oven_switch_0` becomes
 *     `switch.d3_switch_0_1`. Everything a person typed is gone; everything a
 *     rule matches on survives, so the row detects the same way.
 *
 * The free-text fields that remain (model, sw_version, …) still pass through the
 * scrubber, since a MAC or an IP can turn up inside a model string.
 *
 * The scrubber is the one the fixture harvest uses — `scripts/harvest-fixtures.mjs`
 * compiles this file rather than keeping its own copy of the two regexes.
 *
 * Pure: no DOM, no `hass`. Tested by `npm run test:card`.
 */
import type { HADevice, HAEntity } from './types';
import { getDeviceProfile } from './helpers';
import type { DiscoveryStats } from './helpers';

/**
 * A MAC (12 hex, bare or separated) or any other long hex identifier — the
 * per-instance ids some integrations put in entity ids are 8 hex chars and just
 * as unique as a MAC.
 *
 * The run must contain a letter, so a pure-digit firmware date like `20260311`
 * survives: it identifies a build, not a device.
 *
 * The edges are "not a letter or digit" rather than `\b`. An underscore is a
 * word character, so `\b` never fires inside `shellydw2_483fda81eb54_ping` —
 * and an entity id is exactly where a MAC sits between underscores. With `\b`
 * those came through whole.
 */
const MAC_RE = /(?<![0-9a-z])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![0-9a-z])|(?<![0-9a-z])(?=[0-9a-f]*[a-f])[0-9a-f]{8,}(?![0-9a-z])/gi;
const IP_RE = /(?<![0-9.])(?:\d{1,3}\.){3}\d{1,3}(?![0-9.])/g;

export interface Scrubber {
  /** Replace every MAC, long hex id and IPv4 address in `text`. */
  scrub<T>(text: T): T;
  /** The same for a version string (`sw_version`, `hw_version`): MACs and hex
   *  ids only. Four dotted numbers there are a version — `1.0.10.0` — and the
   *  address rule turned every such firmware into `10.0.0.n`. */
  scrubVersion<T>(text: T): T;
  /** How many distinct MACs / hex ids were replaced so far. */
  macs(): number;
  /** How many distinct IP addresses were replaced so far. */
  ips(): number;
}

/**
 * A scrubber with its own memory: the same real value always maps to the same
 * fake within one scrubber, so two entities of one device keep sharing a suffix.
 */
export function createScrubber(): Scrubber {
  const macMap = new Map<string, string>();
  const ipMap = new Map<string, string>();
  const fakeMac = (real: string): string => {
    if (!macMap.has(real)) macMap.set(real, 'aabbcc' + String(macMap.size + 1).padStart(6, '0'));
    return macMap.get(real)!;
  };
  const fakeIp = (real: string): string => {
    if (!ipMap.has(real)) ipMap.set(real, `10.0.0.${ipMap.size + 1}`);
    return ipMap.get(real)!;
  };
  const scrubMacs = (text: string): string =>
    text.replace(MAC_RE, (m) => fakeMac(m.toLowerCase().replace(/[:-]/g, '')));
  return {
    scrubVersion<T>(text: T): T {
      return (typeof text === 'string' ? scrubMacs(text) : text) as T;
    },
    scrub<T>(text: T): T {
      if (typeof text !== 'string') return text;
      return scrubMacs(text)
        // Four dotted numbers are only an address when each fits in a byte;
        // `3.0.0.646` is a firmware version.
        .replace(IP_RE, (m) => m.split('.').every(o => Number(o) <= 255) ? fakeIp(m) : m) as unknown as T;
    },
    macs: () => macMap.size,
    ips: () => ipMap.size,
  };
}

/**
 * The entity-id tokens `detectTypeByDomain` matches on. Keep in step with that
 * function: a token it reads that is missing here makes a pasted report detect
 * differently from the device it came from — which the test over the fixture
 * rows catches, by comparing the two.
 */
const ID_TOKEN_RE = /(?:switch|relay)_\d+|input|button|channel/g;

/** `switch.kitchen_oven_switch_0` → `switch.d3_switch_0_1`. */
export function syntheticEntityId(entity: Pick<HAEntity, 'entity_id' | 'domain'>, deviceIndex: number, entityIndex: number): string {
  const objectId = entity.entity_id.slice(entity.entity_id.indexOf('.') + 1).toLowerCase();
  const tokens = objectId.match(ID_TOKEN_RE) ?? [];
  return `${entity.domain}.d${deviceIndex}_${[...tokens, String(entityIndex)].join('_')}`;
}

export interface ReportEntity {
  entity_id: string;
  domain: string;
  entity_category?: string;
  attributes?: { device_class?: string; supported_color_modes?: string[] };
  /** How many of the device's entities look exactly like this one. A media
   *  player's dozen class-less diagnostic sensors are one line, not twelve. */
  count?: number;
}

export interface ReportDevice {
  name: string;
  integration: string;
  manufacturer?: string;
  model?: string;
  model_id?: string;
  hw_version?: string;
  sw_version?: string;
  /** How many devices in the fleet have exactly this shape. Forty identical
   *  relays prove nothing forty times, and a GitHub issue holds 65,536
   *  characters — so one row stands for all of them. */
  count?: number;
  /** What the card decided. Not read back by the fixture harness — it is the
   *  claim a maintainer checks the row against. */
  detected: { profile: string; label: string; gen: string | number };
  entities: ReportEntity[];
}

export interface DetectionReport {
  report: 'ha-device-dashboard detection report';
  format: 1;
  build: string;
  mode: 'shelly' | 'universal';
  scope?: string;
  /** Devices Home Assistant has that the card is not showing, by reason. */
  not_shown: {
    not_shelly: number;
    by_integration: number;
    by_domain: number;
    by_scope: number;
    integrations: string[];
  };
  shown: number;
  /** One row per distinct hardware shape; `count` says how many it stands for. */
  devices: ReportDevice[];
}

export interface ReportContext {
  build: string;
  mode?: string;
  scope?: string;
  stats?: DiscoveryStats;
}

const COLOR_MODES = new Set([
  'onoff', 'brightness', 'color_temp', 'hs', 'xy', 'rgb', 'rgbw', 'rgbww', 'white', 'unknown',
]);

function reportEntity(e: HAEntity, deviceIndex: number, entityIndex: number): ReportEntity {
  const dc = e.attributes?.device_class;
  const modes = e.attributes?.supported_color_modes;
  const attributes: ReportEntity['attributes'] = {};
  // device_class is an enum Home Assistant defines; a string is all it can be.
  if (typeof dc === 'string' && /^[a-z0-9_]+$/.test(dc)) attributes.device_class = dc;
  if (e.domain === 'light' && Array.isArray(modes)) {
    const known = modes.filter((m): m is string => typeof m === 'string' && COLOR_MODES.has(m));
    if (known.length) attributes.supported_color_modes = known;
  }
  return {
    entity_id: syntheticEntityId(e, deviceIndex, entityIndex),
    domain: e.domain,
    ...(e.entity_category ? { entity_category: e.entity_category } : {}),
    ...(Object.keys(attributes).length ? { attributes } : {}),
  };
}

/** Entities that differ only by their synthetic index become one, with a count.
 *  Detection asks "does any entity…", never "how many", so nothing it reads is
 *  lost — and two relay channels are not collapsed, since `switch_0` and
 *  `switch_1` are different tokens. */
function collapseEntities(list: ReportEntity[]): ReportEntity[] {
  const seen = new Map<string, ReportEntity>();
  for (const e of list) {
    const key = JSON.stringify([e.entity_id.replace(/_\d+$/, ''), e.entity_category, e.attributes]);
    const hit = seen.get(key);
    if (hit) hit.count = (hit.count ?? 1) + 1;
    else seen.set(key, { ...e });
  }
  return [...seen.values()].sort((x, y) => x.entity_id.localeCompare(y.entity_id));
}

/** GitHub rejects an issue body over 65,536 characters. Past this the editor
 *  offers the report as a file to attach instead. */
export const ISSUE_BODY_LIMIT = 60000;

/**
 * Build the report for the devices the card discovered. Devices are sorted by
 * integration then model so two reports from one house line up; borrowed
 * entities (`extra_sensors`) are left out, since they belong to another device.
 */
export function buildDetectionReport(devices: HADevice[], ctx: ReportContext): DetectionReport {
  const s = createScrubber();
  const text = (v: unknown): string | undefined =>
    v == null || v === '' ? undefined : s.scrub(String(v));
  const version = (v: unknown): string | undefined =>
    v == null || v === '' ? undefined : s.scrubVersion(String(v));

  const ordered = [...devices].sort((a, b) =>
    `${a.integration}|${a.model ?? ''}|${a.model_id ?? ''}`.localeCompare(
      `${b.integration}|${b.model ?? ''}|${b.model_id ?? ''}`));

  // One exemplar per shape, as the fixture harvest does: same integration,
  // manufacturer, model, hardware version and entity signature. Firmware is not
  // part of the shape — the first one seen is kept.
  const byShape = new Map<string, { device: HADevice; count: number }>();
  for (const d of ordered) {
    const shape = [
      d.integration, d.manufacturer ?? '', d.model ?? '', d.model_id ?? '', d.hw_version ?? '',
      ...d.entities.filter(e => !e.borrowed_from).map(e => {
        const objectId = e.entity_id.slice(e.entity_id.indexOf('.') + 1).toLowerCase();
        const modes = Array.isArray(e.attributes?.supported_color_modes) ? e.attributes.supported_color_modes.join(',') : '';
        return `${e.domain}:${e.attributes?.device_class ?? ''}:${e.entity_category ?? ''}:${(objectId.match(ID_TOKEN_RE) ?? []).join('_')}:${modes}`;
      }).sort(),
    ].join('|');
    const hit = byShape.get(shape);
    if (hit) hit.count++;
    else byShape.set(shape, { device: d, count: 1 });
  }

  const rows = [...byShape.values()].map(({ device: d, count }, i): ReportDevice => {
    const n = i + 1;
    const p = getDeviceProfile(d);
    const own = d.entities.filter(e => !e.borrowed_from);
    const model = text(d.model);
    const manufacturer = text(d.manufacturer);
    return {
      name: `${model ?? manufacturer ?? d.integration ?? 'Device'} ${n}`,
      integration: d.integration,
      ...(manufacturer ? { manufacturer } : {}),
      ...(model ? { model } : {}),
      ...(text(d.model_id) ? { model_id: text(d.model_id) } : {}),
      ...(version(d.hw_version) ? { hw_version: version(d.hw_version) } : {}),
      ...(version(d.sw_version) ? { sw_version: version(d.sw_version) } : {}),
      ...(count > 1 ? { count } : {}),
      detected: { profile: p.type, label: p.label, gen: p.gen },
      entities: collapseEntities(own.map((e, k) => reportEntity(e, n, k + 1))),
    };
  });

  const st = ctx.stats;
  return {
    report: 'ha-device-dashboard detection report',
    format: 1,
    build: ctx.build,
    mode: ctx.mode === 'universal' ? 'universal' : 'shelly',
    ...(ctx.mode === 'universal' ? { scope: ctx.scope ?? 'devices' } : {}),
    not_shown: {
      not_shelly: st?.notShelly ?? 0,
      by_integration: st?.byIntegration ?? 0,
      by_domain: st?.byDomain ?? 0,
      by_scope: st?.byScope ?? 0,
      integrations: [...(st?.integrations ?? [])],
    },
    shown: devices.length,
    devices: rows,
  };
}

/** The report as the text that gets copied: valid JSON, the header spread out
 *  for reading and one device per line — compact enough to fit an issue, and a
 *  line is a fixture row. */
export function formatDetectionReport(report: DetectionReport): string {
  const { devices, ...head } = report;
  const top = JSON.stringify(head, null, 1).replace(/\n\}$/, '');
  return `${top},\n "devices": [\n${devices.map(d => '  ' + JSON.stringify(d)).join(',\n')}\n ]\n}`;
}
