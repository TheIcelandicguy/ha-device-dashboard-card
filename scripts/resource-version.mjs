/**
 * The `?v=` cache-buster for the Lovelace resource, as pure functions.
 *
 * Kept apart from bump-resource.mjs so it can be imported and checked without
 * opening a WebSocket to Home Assistant.
 */
import { createHash } from 'node:crypto';

/**
 * `<BUILD_TAG>-<first 8 hex of sha256(bundle)>`.
 *
 * The tag says which release the build belongs to; the hash is what moves
 * between releases. Same bytes give the same value, so a rebuild that changed
 * nothing does not invalidate anyone's cache.
 */
export function resourceVersion(tag, bundle) {
  const hash = createHash('sha256').update(bundle).digest('hex').slice(0, 8);
  return `${tag}-${hash}`;
}

/** The full resource URL for a bundle. */
export function resourceUrl(resourcePath, tag, bundle) {
  return `${resourcePath}?v=${encodeURIComponent(resourceVersion(tag, bundle))}`;
}
