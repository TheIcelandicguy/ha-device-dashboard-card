/**
 * Which devices the tile designer previews a design on.
 *
 * A few devices that differ in the way a design has to cope with, not the first
 * few on the dashboard: the ones the user pinned, then one per distinct number
 * of output channels (a 1PM and a 2PM lay out differently, two 2PMs do not),
 * then one that is unavailable, so the offline look is seen too.
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type { DeviceProfile, HADevice } from '../types';
import { outputChannels, type States } from '../channels';
import { getDeviceProfile } from '../helpers';
import { isOnline } from '../attention';

/** Name order, then device id — by code point, so the answer is the same in
 *  every locale. */
function byName(a: HADevice, b: HADevice): number {
  const an = a.name ?? '';
  const bn = b.name ?? '';
  if (an !== bn) return an < bn ? -1 : 1;
  return a.device_id < b.device_id ? -1 : a.device_id > b.device_id ? 1 : 0;
}

/**
 * Up to `max` devices whose type is in `profiles` (an empty list is every type):
 * `pinned` first, in the order pinned, skipping ids no longer among them; then,
 * in name order, one online device per output-channel count not yet shown; then
 * one unavailable device if none is shown yet.
 */
export function pickPreviewDevices(
  devices: HADevice[], states: States, profiles: DeviceProfile[], pinned: string[], max = 4,
): HADevice[] {
  const cap = Math.max(0, Math.trunc(Number.isFinite(max) ? max : 4));
  const types = new Set<string>(profiles ?? []);
  const pool = (devices ?? [])
    .filter(d => types.size === 0 || types.has(getDeviceProfile(d).type))
    .sort(byName);

  const out: HADevice[] = [];
  const chosen = new Set<string>();
  const counts = new Set<number>();
  const take = (d: HADevice): void => {
    out.push(d);
    chosen.add(d.device_id);
    counts.add(outputChannels(d, states).length);
  };

  for (const id of pinned ?? []) {
    if (out.length >= cap) return out;
    const d = pool.find(p => p.device_id === id);
    if (d && !chosen.has(id)) take(d);
  }
  for (const d of pool) {
    if (out.length >= cap) return out;
    if (chosen.has(d.device_id) || !isOnline(d, states)) continue;
    if (!counts.has(outputChannels(d, states).length)) take(d);
  }
  if (out.length < cap && !out.some(d => !isOnline(d, states))) {
    const offline = pool.find(d => !chosen.has(d.device_id) && !isOnline(d, states));
    if (offline) take(offline);
  }
  return out;
}
