/**
 * The release this build belongs to — the one home of the tag.
 *
 * The card bundle prints it in its console banner and hands it to HA's card
 * picker; the designer bundle carries it as `hdd-designer`'s `buildTag`, and the
 * loader refuses a designer whose tag is not this one, so a card and a designer
 * from different releases are never run together. `check:docs` requires it in
 * both dist files and that it starts with `package.json`'s version; the resource
 * `?v=` starts with it.
 *
 * Kept in a file of its own so the designer can import it without pulling the
 * card in.
 */
export const BUILD_TAG = 'v1.8.0';
