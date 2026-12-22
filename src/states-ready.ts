/**
 * How far the states have caught up with the entity registry: the one number
 * the card's device cache and the designer's fleet cache are both keyed on.
 *
 * Discovery snapshots each entity's attributes, and the scope and profile
 * decisions read `device_class` off that snapshot. After a restart the
 * registries arrive before the states, and a state arriving later replaces
 * neither registry object — so a device judged on `{}` stayed out of scope
 * until an unrelated rebuild. Counting the registry entities of discoverable
 * domains that have a state catches that.
 *
 * The ones carrying a `device_class` are counted as well: an entity can have a
 * state first (`unavailable`, with no attributes) and its class a moment later,
 * which moves no count of states. Two reads per registry row.
 *
 * Pure: no DOM, no Lit. Both bundles import it, so the two caches cannot
 * disagree about when discovery must run again.
 */
import type { HomeAssistant } from 'custom-card-helpers';
import { DEVICE_DOMAINS } from './helpers';

export function statesReadyCount(hass: HomeAssistant | undefined): number {
  const reg = (hass as unknown as { entities?: Record<string, unknown> } | undefined)?.entities;
  if (!reg) return 0;
  const states = (hass!.states ?? {}) as Record<string, { attributes?: { device_class?: unknown } } | undefined>;
  let n = 0;
  let classed = 0;
  for (const id in reg) {
    const st = states[id];
    if (!st || !DEVICE_DOMAINS.has(id.slice(0, id.indexOf('.')))) continue;
    n++;
    if (st.attributes?.device_class) classed++;
  }
  // One number for a cache key; a registry has far fewer than a million rows.
  return n * 1_000_000 + classed;
}
