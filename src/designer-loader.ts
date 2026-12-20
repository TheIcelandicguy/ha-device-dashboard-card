/**
 * Loads the tile designer — the second bundle — on demand.
 *
 * The designer is big and almost nobody opens it, so it is not in the card's
 * bundle: it ships beside it as `ha-device-dashboard-designer.js` and is fetched
 * the first time someone presses "Design tiles". It is looked for next to the
 * card, under the card's own query string, so the `?v=` that busts the card's
 * cache busts the designer's too, and an HACS install (`/hacsfiles/…`) finds it
 * in the same folder as a manual one (`/local/…`).
 *
 * `designerUrl` is pure and tested. `loadDesigner` is the only place that calls
 * `import()`; it never throws, and a missing file or a designer from another
 * release comes back as `{ error }` for the editor to show.
 */
import { BUILD_TAG } from './build-tag';

export const DESIGNER_FILE = 'ha-device-dashboard-designer.js';

/** The designer's URL for a card loaded from `cardUrl`: same directory, same
 *  query string, the designer's file name. A fragment is dropped. */
export function designerUrl(cardUrl: string): string {
  // directory (up to the last `/` before any `?` or `#`), file name, query
  const m = /^([^?#]*\/)?[^/?#]*(\?[^#]*)?/.exec(cardUrl);
  return (m?.[1] ?? '') + DESIGNER_FILE + (m?.[2] ?? '');
}

export type DesignerLoad = 'ok' | { error: string };

let loading: Promise<DesignerLoad> | undefined;

/**
 * Fetch and register `hdd-designer`, once per page. `cardUrl` is the card
 * bundle's own `import.meta.url` — the caller passes it because this module is
 * also compiled to CommonJS for the tests, where `import.meta` does not exist.
 *
 * The result is cached, failures included: a module that failed to load stays
 * failed in the browser's module map until the page is reloaded anyway.
 */
export function loadDesigner(cardUrl: string): Promise<DesignerLoad> {
  return loading ??= import(designerUrl(cardUrl)).then(
    () => {
      const tag = (customElements.get('hdd-designer') as { buildTag?: unknown } | undefined)?.buildTag;
      return tag === BUILD_TAG ? 'ok' : { error: `designer ${tag}, card ${BUILD_TAG}` };
    },
    (e: unknown) => ({ error: String((e as Error | undefined)?.message ?? e) }),
  );
}
