/**
 * The element the stand-alone room panel (`npm run build:room`) is defined as,
 * and the file it is written to. `ROOM_TAG=hdd-room-panel-next` builds a copy
 * one wall display can load under its own name while the others keep the panel
 * they have; unset, the build is the one it always was. `src/room-panel-logic.ts`
 * keeps the same default (`ROOM_TAG_DEFAULT`), and `npm run test:card` holds
 * the two together.
 */
export const ROOM_TAG_DEFAULT = 'hdd-room-panel';

/** A custom element name: lower case, a letter first, at least one hyphen. */
const TAG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;

/** The tag to build under: unset or empty is the default; anything that is not
 *  a custom element name stops the build, rather than build one nobody can load. */
export function roomTag(raw) {
  if (raw === undefined || raw === null || raw === '') return ROOM_TAG_DEFAULT;
  if (typeof raw !== 'string' || !TAG.test(raw)) {
    throw new Error(`ROOM_TAG must be a custom element name such as hdd-room-panel-next, not ${JSON.stringify(raw)}`);
  }
  return raw;
}

/** The file the panel under `tag` is written to: `ddc-` and the tag without a
 *  leading `hdd-` (`ddc-room-panel.js` for the default). */
export function roomFile(tag) {
  return `ddc-${tag.replace(/^hdd-/, '')}.js`;
}
