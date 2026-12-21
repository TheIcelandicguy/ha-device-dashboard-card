/**
 * Which devices the tile designer previews a design on.
 *
 * A few devices that differ in the way a design has to cope with, not the first
 * few on the dashboard: the ones the user pinned, then one per distinct number
 * of output channels (a 1PM and a 2PM lay out differently, two 2PMs do not),
 * then one that is unavailable, so the offline look is seen too. A 2PM is
 * therefore always among them when the fleet has one, which is what a design
 * with a per-channel block needs; the workbench's single device prefers the
 * most channels for such a design (`pickBenchDevice`).
 *
 * Pure: no DOM, no Lit, no `hass` writes.
 */
import type { DeviceProfile, HADevice } from '../types';
import { deviceChannels, outputChannels, type States } from '../channels';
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

/**
 * The one device the workbench first shows a design on. A design with a
 * per-channel block (`perChannel`) is shown on the online device with the most
 * channels — the ones the block repeats over (`deviceChannels`) — in name order
 * on a tie, so its repeats are seen; any other on the preview's first pick.
 * Undefined with no devices.
 */
export function pickBenchDevice(devices: HADevice[], states: States, perChannel: boolean): HADevice | undefined {
  if (perChannel) {
    let best: HADevice | undefined;
    let most = -1;
    for (const d of [...(devices ?? [])].sort(byName)) {
      if (!isOnline(d, states)) continue;
      const n = deviceChannels(d, states).length;
      if (n > most) { best = d; most = n; }
    }
    if (best) return best;
  }
  return pickPreviewDevices(devices, states, [], [], 1)[0] ?? devices?.[0];
}

/**
 * Whether the workbench picks its device again (`pickBenchDevice`): when the
 * device it shows is no longer among the design's devices (or none is chosen
 * yet), and when the design gains its first Per channel block while the device
 * is still the one the workbench chose — so the block's repeats show. A device
 * the user picked themself is never replaced while it is still there.
 */
export function benchNeedsPick(o: {
  inList: boolean; userPicked: boolean; perChannelBefore: boolean; perChannelNow: boolean;
}): boolean {
  if (!o.inList) return true;
  return !o.userPicked && o.perChannelNow && !o.perChannelBefore;
}
