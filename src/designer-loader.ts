/**
 * Loads the tile designer — the second bundle — on demand.
 *
 * The designer is big and almost nobody opens it, so it is not in the card's
 * bundle: it ships beside it as `ha-device-dashboard-designer.js` and is fetched
 * the first time someone presses "Design tiles". It is looked for next to the
 * card, under the card's own query string, so the `?v=` that busts the card's
 * cache busts the designer's too, and a Marketplace install (`/hacsfiles/…`) finds it
 * in the same folder as a manual one (`/local/…`).
 *
 * The card finds its own URL without `import.meta`, which is a syntax error
 * outside a module: a dashboard whose resource is plain JavaScript loads the
 * bundle as a classic script, and the whole card would fail to parse. So the
 * bundle notes `document.currentScript` and a stack trace at its top level
 * (`noteCardScript`, from `src/index.ts`), and `cardScriptUrl` picks the URL.
 *
 * `designerUrl` and `cardScriptUrl` are pure and tested. `loadDesigner` is the
 * only place that calls `import()`; it never throws, and a card that cannot
 * find its URL, a missing file or a designer from another release comes back
 * as `{ error }` for the editor to show.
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

export const CARD_FILE = 'ha-device-dashboard.js';
export const NO_CARD_URL = 'The card could not find where it was loaded from.';

/** Does `u` name the card's file — exactly, not the designer's? Kept in step
 *  with `CARD_FILE` by a test. */
const isCard = (u?: string | null): u is string =>
  /\/ha-device-dashboard\.js([?#]|$)/.test(u ?? '');

/**
 * The card bundle's own URL, query string kept, from three sources in order:
 * `current`, `document.currentScript.src` read while the bundle first ran (a
 * classic script; null in a module); the first URL of the card file in
 * `stack`, an `Error().stack` taken at the same moment (a module, which Home
 * Assistant loads by `import()`: Chrome's `at <url>:1:2` and `at f (<url>:1:2)`,
 * Firefox's `@<url>:1:2` and Safari's `module code@<url>:1:2`, the position
 * removed); else the last of `resources` (performance entry names) naming it.
 */
export function cardScriptUrl(
  current: string | null | undefined,
  stack: string | undefined,
  resources: readonly string[],
): string | undefined {
  // A URL is everything after the scheme up to the `:line:column` that ends it.
  return isCard(current) ? current
    : stack?.match(/\w+:\/\/[^\s()]+?(?=(:\d+)+(\)|\s|$))/g)?.find(isCard)
      ?? resources.filter(isCard).pop();
}

/** The card's URL, or undefined: from what `noteCardScript` was given and the
 *  page's resource timing entries, read when it is called. */
export let cardUrl = (): string | undefined => undefined;

/** Called once at the top level of the card bundle: `currentScript` is only
 *  set while a classic script first runs, and that moment's stack names the
 *  bundle's URL. */
export function noteCardScript(current?: string, stack?: string): void {
  cardUrl = () => cardScriptUrl(current, stack, performance.getEntriesByType('resource').map((e) => e.name));
}

export type DesignerLoad = 'ok' | { error: string };

let loading: Promise<DesignerLoad> | undefined;

/**
 * Fetch and register `hdd-designer`, once per page. `cardUrl` is the card
 * bundle's own URL (`cardUrl()`); undefined is `{ error: NO_CARD_URL }`, not
 * cached.
 *
 * A load that worked is cached, a designer from another release with it (the
 * module is in the page, and another `import()` would give the same one). A
 * load that failed is not: the next press tries again, so a network that
 * dropped once does not leave the button failing until the page is reloaded.
 */
export function loadDesigner(cardUrl: string | undefined): Promise<DesignerLoad> {
  if (!cardUrl) return Promise.resolve({ error: NO_CARD_URL });
  if (loading) return loading;
  const run: Promise<DesignerLoad> = import(designerUrl(cardUrl)).then(
    () => {
      const tag = (customElements.get('hdd-designer') as { buildTag?: unknown } | undefined)?.buildTag;
      return tag === BUILD_TAG ? 'ok' : { error: `designer ${tag}, card ${BUILD_TAG}` };
    },
    (e: unknown) => {
      if (loading === run) loading = undefined;
      return { error: String((e as Error | undefined)?.message ?? e) };
    },
  );
  loading = run;
  return run;
}
