import './ha-device-dashboard';
import './editor';
import './tiles/delegated-control';
import './room-panel';
import { BUILD_TAG } from './build-tag';
import { noteCardScript } from './designer-loader';

// Where this bundle was loaded from, for the designer beside it. Read here, at
// the top level, because `currentScript` is only set while a classic script
// first runs; the stack names the URL when the bundle is a module.
noteCardScript((document.currentScript as HTMLScriptElement | null)?.src, new Error().stack);

// Build marker — lets you confirm in the browser console which bundle HA loaded.
// The tag lives in src/build-tag.ts, which the designer bundle shares.
// eslint-disable-next-line no-console
console.info(
  `%c ha-device-dashboard %c ${BUILD_TAG} `,
  'background:#c98a63;color:#1e1a17;font-weight:700;border-radius:3px 0 0 3px',
  'background:#241f1b;color:#f3ece3;border-radius:0 3px 3px 0',
);

window.customCards = window.customCards || [];
window.customCards.push({
  type:             'ha-device-dashboard',
  name:             'HA Device Dashboard',
  description:      'Universal device fleet overview — Shelly, ZHA, Hue, ESPHome, Matter and more.',
  preview:          true,
  build:            BUILD_TAG,
  documentationURL: 'https://github.com/TheIcelandicguy/ha-device-dashboard-card',
});
