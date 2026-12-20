/**
 * The `?v=` cache-buster for the Lovelace resource, as pure functions.
 *
 * Kept apart from bump-resource.mjs so it can be imported and checked without
 * opening a WebSocket to Home Assistant.
 */
import { createHash } from 'node:crypto';

/**
 * `<BUILD_TAG>-<first 8 hex of sha256(bundles)>`.
 *
 * The tag says which release the build belongs to; the hash is what moves
 * between releases. Same bytes give the same value, so a rebuild that changed
 * nothing does not invalidate anyone's cache.
 *
 * `bundles` is one buffer or a list, hashed in order: the card's bytes followed
 * by the designer's. The designer is fetched under the card's own query string,
 * so a build that changed only the designer must still move the `?v=`, or the
 * browser keeps the designer it cached.
 */
export function resourceVersion(tag, bundles) {
  const h = createHash('sha256');
  for (const b of Array.isArray(bundles) ? bundles : [bundles]) h.update(b);
  return `${tag}-${h.digest('hex').slice(0, 8)}`;
}

/** The full resource URL for a build. */
export function resourceUrl(resourcePath, tag, bundles) {
  return `${resourcePath}?v=${encodeURIComponent(resourceVersion(tag, bundles))}`;
}
