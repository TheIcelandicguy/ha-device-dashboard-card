/**
 * Cross-check docs/ against src/. Most of docs/ is hand-synced (see CLAUDE.md)
 * and drifts silently; this reports the drift instead of waiting for someone to
 * trip over it. Read-only — it never edits, it just lists mismatches.
 *
 * Run with `npm run check:docs`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { parseAst } from 'rollup/parseAst';

const read = (f) => readFileSync(f, 'utf8');
const ref = JSON.parse(read('docs/card-reference.json'));
const problems = [];
const note = (where, msg) => problems.push(`${where}: ${msg}`);

/**
 * An extraction that came back empty is a failure, not a reason to skip.
 *
 * Every check below reads its side of the comparison out of source with a
 * regex, and used to be wrapped in `if (match)`. So when a declaration was
 * renamed or reformatted the regex stopped matching, the check stopped running,
 * and the script went on printing "docs match src". `must` records that
 * instead, and hands the value back so the comparison still reads in one line.
 */
const must = (name, value) => {
  const empty = value == null || value === '' || (Array.isArray(value) && value.length === 0);
  if (empty) note('scripts/check-docs.mjs', `could not read ${name} — the extractor matched nothing, so its check did not run`);
  return value;
};

const setEq = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const missing = (a, b) => a.filter((x) => !b.includes(x));

// ── tile styles: the TS union vs the reference vs the two designers ──
const types = read('src/types.ts');
/** Values of one exported union, scoped to its own declaration — types.ts has
 *  several unions of lowercase strings and a loose regex mixes them together. */
const union = (name) => {
  // Built from a plain string, not a template literal: `\s` in a template is
  // just "s". And the repo is CRLF, so the terminator has to tolerate \r.
  const re = new RegExp('export type ' + name + ' =([\\s\\S]*?);\\r?\\n');
  const body = types.match(re)?.[1] ?? '';
  return must(`the ${name} union in src/types.ts`, [...body.matchAll(/'([\w-]+)'/g)].map((m) => m[1]));
};
const LEGACY_STYLES = ['hero', 'ring', 'hbar', 'spark', 'list', 'command'];
const realStyles = union('TileStyle').filter((s) => !LEGACY_STYLES.includes(s));
const refStyles = ref.tileStyles.map((t) => t.key);
if (!setEq(realStyles, refStyles)) {
  note('card-reference.tileStyles', `missing ${missing(realStyles, refStyles).join(', ') || '—'}; extra ${missing(refStyles, realStyles).join(', ') || '—'}`);
}
for (const f of ['docs/tools/profile-tiles.html', 'docs/tools/style-presets.html']) {
  const html = read(f);
  const absent = realStyles.filter((s) => s !== 'default' && !html.includes(`'${s}'`));
  if (absent.length) note(f, `tile styles not mentioned: ${absent.join(', ')}`);
}

// ── tile blocks ──
const realBlocks = union('TileBlockId');
const refBlocks = ref.tileBlocks.map((b) => b.id);
if (missing(refBlocks, realBlocks).length || missing(realBlocks, refBlocks).length) {
  note('card-reference.tileBlocks', `missing ${missing(realBlocks, refBlocks).join(', ') || '—'}; extra ${missing(refBlocks, realBlocks).join(', ') || '—'}`);
}

// ── profiles ──
const refProfiles = ref.profiles.map((p) => p.key);
const profileLabelBlock = read('src/helpers.ts').match(/PROFILE_LABELS[^{]*\{([\s\S]*?)\n\};/);
const labelKeys = must('PROFILE_LABELS keys in src/helpers.ts',
  profileLabelBlock ? [...profileLabelBlock[1].matchAll(/^\s*(\w+):/gm)].map((m) => m[1]) : []);
const unionProfiles = union('DeviceProfile');
if (unionProfiles.length && labelKeys.length && !setEq(unionProfiles, labelKeys)) {
  note('src', `PROFILE_LABELS and the DeviceProfile union disagree: ${missing(unionProfiles, labelKeys).join(', ') || '—'}`);
}
if (labelKeys.length && !setEq(labelKeys, refProfiles)) {
  note('card-reference.profiles', `missing ${missing(labelKeys, refProfiles).join(', ') || '—'}; extra ${missing(refProfiles, labelKeys).join(', ') || '—'}`);
}

// ── per-profile smart style + default blocks ──
const helpers = read('src/helpers.ts');
const smartBlock = helpers.match(/PROFILE_DEFAULT_TILE_STYLE[^{]*\{([\s\S]*?)\n\};/);
{
  const rows = must('PROFILE_DEFAULT_TILE_STYLE rows in src/helpers.ts',
    smartBlock ? [...smartBlock[1].matchAll(/^\s*(\w+):\s*'([a-z-]+)'/gm)] : []);
  for (const [, k, v] of rows) {
    const entry = ref.profiles.find((p) => p.key === k);
    if (entry && entry.smartStyle !== v) note('card-reference.profiles', `${k}.smartStyle is "${entry.smartStyle}", code says "${v}"`);
  }
}
const blockOrder = helpers.match(/PROFILE_DEFAULT_BLOCKS[^{]*\{([\s\S]*?)\n\};/);
{
  const rows = must('PROFILE_DEFAULT_BLOCKS rows in src/helpers.ts',
    blockOrder ? [...blockOrder[1].matchAll(/^\s*(\w+):\s*\[([^\]]*)\]/gm)] : []);
  must('profileBlockOrder in docs/card-reference.json', ref.profileBlockOrder);
  for (const [, k, list] of ref.profileBlockOrder ? rows : []) {
    const code = [...list.matchAll(/'([\w]+)'/g)].map((m) => m[1]);
    const docd = ref.profileBlockOrder[k];
    if (docd && JSON.stringify(code) !== JSON.stringify(docd)) {
      note('card-reference.profileBlockOrder', `${k} differs — code [${code.join(',')}] vs docs [${docd.join(',')}]`);
    }
  }
}

// ── per-profile chip defaults ──
// The JSON writes [] for a profile the code omits, and an omitted profile means
// "show every chip", not "show none". Compare with that convention in mind.
const chipDefaults = must('PROFILE_DEFAULT_SENSORS in src/helpers.ts',
  helpers.match(/PROFILE_DEFAULT_SENSORS[^{]*\{([\s\S]*?)\n\};/));
if (chipDefaults) {
  for (const p of ref.profiles) {
    const row = chipDefaults[1].match(new RegExp(`^\\s*${p.key}:\\s*\\[([\\s\\S]*?)\\]`, 'm'));
    const code = row ? [...row[1].matchAll(/'([\w]+)'/g)].map((m) => m[1]) : null;
    const docd = p.chips ?? [];
    if (code === null) {
      if (docd.length) note('card-reference.profiles', `${p.key} lists chips but the code has no entry (= show all)`);
    } else if (JSON.stringify(code) !== JSON.stringify(docd)) {
      note('card-reference.profiles', `${p.key} chips differ — code [${code.join(',')}] vs docs [${docd.join(',')}]`);
    }
  }
}

// ── style elements ──
// Compare per-style ELEMENT IDS, not just style keys: the designer's inlined
// ELEMENTS map is hand-synced, and a style-key presence test let a new element
// (header_chips) drift past this gate unnoticed.
const seBlock = helpers.match(/STYLE_ELEMENTS[^{]*\{([\s\S]*?)\n\};/);
{
  const presets = read('docs/tools/style-presets.html');
  const styleRe = /^\s{2}'?([\w-]+)'?:\s*\[([\s\S]*?)\],\s*$/gm;
  const styleRows = must('STYLE_ELEMENTS rows in src/helpers.ts',
    seBlock ? [...seBlock[1].matchAll(styleRe)] : []);
  for (const m of styleRows) {
    const st = m[1];
    if (!presets.includes(`'${st}'`)) { note('style-presets.html', `no elements listed for style "${st}"`); continue; }
    const desRow = presets.match(new RegExp(`'${st}':\\s*\\[(.*)\\],?`));
    const codeIds = [...m[2].matchAll(/\{ id: '(\w+)'/g)].map((x) => x[1]);
    const desIds = desRow ? [...desRow[1].matchAll(/\['(\w+)','/g)].map((x) => x[1]) : [];
    for (const id of codeIds) if (!desIds.includes(id)) {
      note('style-presets.html', `style "${st}" is missing element "${id}" from STYLE_ELEMENTS`);
    }
    for (const id of desIds) if (!codeIds.includes(id)) {
      note('style-presets.html', `style "${st}" lists element "${id}" that STYLE_ELEMENTS no longer has`);
    }
  }
}

// ── reference.html: guard the drift classes that slipped past this gate ──
// It inlines its own copy of every table and nothing regenerates it, so check
// the two things that actually went stale: element rows claiming the old
// "all visible" default (elements can be def: false now), and the retired
// per-room panel ("Room picker") coming back from an old sync.
{
  const refHtml = read('docs/tools/reference.html');
  const refJson = read('docs/card-reference.json');
  for (const [name, text] of [['reference.html', refHtml], ['card-reference.json', refJson]]) {
    for (const line of text.split('\n')) {
      if (line.includes('.elements') && line.includes('all visible')) {
        note(name, `an .elements row still claims "all visible" — elements default per STYLE_ELEMENTS (def: false = opt-in): ${line.trim().slice(0, 90)}…`);
      }
    }
    if (/behind a room picker|Room picker'/.test(text)) {
      note(name, 'describes the retired per-room panel ("Room picker") — room styling lives in Design → room scope');
    }
  }
}

// ── header chips + themes ──
const chipKeys = must('HEADER_CHIP_DEFS keys in src/helpers.ts',
  [...helpers.matchAll(/\{ key: '(\w+)',\s+label: '[^']*',\s+agg:/g)].map((m) => m[1]));
if (!setEq(chipKeys, ref.headerChips.map((c) => c.key))) note('card-reference.headerChips', 'differs from HEADER_CHIP_DEFS');
const themeKeys = must('theme keys in src/themes.ts',
  [...read('src/themes.ts').matchAll(/^\s{2}(\w+):\s*\{\r?$/gm)].map((m) => m[1]));
const refThemes = must('themes in docs/card-reference.json',
  (ref.themes ?? []).map((t) => t.key ?? t.name ?? t));
if (missing(themeKeys, refThemes).length) {
  note('card-reference.themes', `missing ${missing(themeKeys, refThemes).join(', ')}`);
}

// ── sensor chips: editor groups vs reference vs the designers ──
const sgBlock = read('src/editor.ts').match(/const SENSOR_GROUPS[^=]*=\s*\[([\s\S]*?)\n\];/);
const codeChips = must('SENSOR_GROUPS keys in src/editor.ts',
  sgBlock ? [...sgBlock[1].matchAll(/\{ key: '(\w+)'/g)].map((m) => m[1]) : []);
const refChips = must('sensorGroups in docs/card-reference.json',
  Object.values(ref.sensorGroups ?? {}).flat().map((i) => i.key ?? i));
if (missing(codeChips, refChips).length) {
  note('card-reference.sensorGroups', `missing ${missing(codeChips, refChips).join(', ')}`);
}
for (const f of ['docs/tools/config-builder.html', 'docs/tools/style-presets.html', 'docs/tools/profile-tiles.html']) {
  const html = read(f);
  const absent = codeChips.filter((c) => !html.includes(`'${c}'`));
  if (absent.length) note(f, `sensor chips not offered: ${absent.join(', ')}`);
}

// ── factory defaults ──
const fd = helpers.match(/FACTORY_DEFAULTS[^{]*\{([\s\S]*?)\n\}\);/);
{
  const rows = must('FACTORY_DEFAULTS rows in src/helpers.ts',
    fd ? [...fd[1].matchAll(/^\s*(\w+):\s*'?([\w.-]+)'?,/gm)] : []);
  must('firstRun in docs/card-reference.json', ref.firstRun);
  for (const [, k, v] of ref.firstRun ? rows : []) {
    const row = ref.firstRun.find((r) => (r.source ?? '').includes(k) || (r.setting ?? '').toLowerCase().includes(k.replace(/_/g, ' ')));
    if (!row) note('card-reference.firstRun', `no row for FACTORY_DEFAULTS.${k} (= ${v})`);
  }
}

// `[^{]*` because the interface extends LovelaceCardConfig. Without it this
// matched nothing, and every check depending on it skipped in silence.
const cfg = types.match(/interface HADeviceDashboardConfig[^{]*\{([\s\S]*?)\n\}/);
const cfgKeys = must('the keys of interface HADeviceDashboardConfig in src/types.ts',
  cfg ? [...new Set([...cfg[1].matchAll(/^\s{2}(\w+)\??:/gm)].map((m) => m[1]))] : []);

// ── the runtime key list vs the interface ──
// CONFIG_KEYS drives the editor's "the card does not read this" warning, so a
// key missing from it would be reported to the user as unknown.
const keyList = helpers.match(/CONFIG_KEYS[^=]*=\s*\[([\s\S]*?)\];/);
{
  const listed = must('CONFIG_KEYS in src/helpers.ts',
    keyList ? [...keyList[1].matchAll(/'(\w+)'/g)].map((m) => m[1]) : []);
  const gone = missing(cfgKeys, listed);
  const extra = missing(listed, cfgKeys);
  if (gone.length) note('helpers.CONFIG_KEYS', `missing ${gone.join(', ')} — the editor would call them unknown`);
  if (extra.length) note('helpers.CONFIG_KEYS', `lists keys the interface no longer has: ${extra.join(', ')}`);
}

// ── config keys the README never mentions ──
const readme = read('README.md');
{
  const keys = cfgKeys;
  const undocumented = keys.filter((k) => !readme.includes(k) && !['type'].includes(k));
  if (undocumented.length) note('README.md', `config keys never mentioned: ${undocumented.join(', ')}`);
}

// ── the Marketplace's resource URL ──
// The Marketplace installs into a folder named after the repository and serves
// it under /hacsfiles/. README once gave the maintainer's own /local/community/
// deploy path here, which is a 404 on a Marketplace install.
{
  const sec = readme.match(/### The Marketplace\n([\s\S]*?)\n### /)?.[1] ?? '';
  const repo = must('the repository added in README\'s Marketplace section',
    sec.match(/github\.com\/[\w.-]+\/([\w.-]+)/)?.[1]);
  const file = must('filename in hacs.json', JSON.parse(read('hacs.json')).filename);
  if (repo && file && !sec.includes(`/hacsfiles/${repo}/${file}`)) {
    note('README.md', `the Marketplace section must give the resource as /hacsfiles/${repo}/${file}`);
  }
  if (/\/local\/community\//.test(sec)) {
    note('README.md', 'the Marketplace section gives a /local/community/ URL — that is not where the Marketplace installs');
  }
}

// ── the generated guide must match its source ──
const help = read('src/help.ts');
const guide = read('docs/GUIDE.md');
for (const [, title] of must('topic titles in src/help.ts', [...help.matchAll(/title: '([^']+)'/g)])) {
  const plain = title.replace(/\\'/g, "'");
  if (!guide.includes(plain)) note('docs/GUIDE.md', `stale — missing topic "${plain}" (run npm run docs:guide)`);
}

// ── BUILD_TAG present in both shipped bundles ──
// One home (src/build-tag.ts), two files: the loader refuses a designer whose
// tag is not the card's, so a stale designer beside a fresh card is a broken
// "Design tiles" button, not a cosmetic difference.
const tag = must('BUILD_TAG in src/build-tag.ts', read('src/build-tag.ts').match(/BUILD_TAG = '([^']+)'/)?.[1]);
if (/BUILD_TAG = '/.test(read('src/index.ts'))) {
  note('src/index.ts', 'declares its own BUILD_TAG — import it from src/build-tag.ts, the one home both bundles share');
}
for (const file of ['dist/ha-device-dashboard.js', 'dist/ha-device-dashboard-designer.js']) {
  if (!existsSync(file)) note('dist', `${file} is missing — run npm run build`);
  else if (tag && !read(file).includes(tag)) {
    note('dist', `${file} does not contain BUILD_TAG "${tag}" — dist is stale, run npm run build`);
  }
}

// ── the card bundle parses as a classic script, and leaks no names ──
// A resource registered as plain JavaScript is loaded with <script src>, where
// `import.meta` or a static import / export is a syntax error and the whole card
// is gone ("Custom element doesn't exist"). A dynamic import() is allowed there.
// The bundle is an IIFE: in a classic script every top-level declaration would
// be a global, and another card declaring one of the same short names would
// stop one of them loading. So it is run, twice, in a fresh vm context whose
// browser objects are inert stubs: a second run would throw on a top-level
// `const` / `let` / `class` ("already been declared"), and the global object
// may gain only the names the card and Lit set on purpose.
const CARD_GLOBALS = ['customCards', 'litPropertyMetadata', 'reactiveElementVersions', 'litHtmlVersions', 'litElementVersions'];
if (existsSync('dist/ha-device-dashboard.js')) {
  const card = read('dist/ha-device-dashboard.js');
  if (card.includes('import.meta')) {
    note('dist', 'dist/ha-device-dashboard.js contains import.meta — a plain JavaScript resource cannot parse it');
  }
  if (!card.startsWith('!function(){"use strict";') || !/\}\(\);\s*$/.test(card)) {
    note('dist', 'dist/ha-device-dashboard.js is not wrapped in a strict-mode IIFE — rollup.config.mjs must build the card as format iife');
  }
  try {
    parseAst(card);
  } catch (e) {
    note('dist', `dist/ha-device-dashboard.js does not parse as a module: ${e.message}`);
  }
  let script;
  try {
    script = new vm.Script(card, { filename: 'ha-device-dashboard.js' });
  } catch (e) {
    note('dist', `dist/ha-device-dashboard.js does not compile as a classic script: ${e.message}`);
  }
  if (script) {
    // Anything read off a stub is another stub; calling or constructing one gives one.
    const stub = () => new Proxy(function () {}, {
      get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {}
        : k === 'prototype' ? t.prototype : stub(),
      apply: () => stub(),
      construct: () => stub(),
    });
    const ctx = vm.createContext({});
    const g = vm.runInContext('globalThis', ctx);
    for (const k of ['document', 'Document', 'customElements', 'HTMLElement', 'Element', 'Node', 'ShadowRoot', 'CSSStyleSheet',
      'navigator', 'localStorage', 'location', 'performance', 'matchMedia', 'getComputedStyle',
      'requestAnimationFrame', 'Event', 'CustomEvent']) g[k] = stub();
    g.window = g;
    const before = new Set(Reflect.ownKeys(g));
    let run = 'first';
    try {
      script.runInContext(ctx);
      run = 'second';
      script.runInContext(ctx);
      const added = Reflect.ownKeys(g).filter((k) => !before.has(k) && !CARD_GLOBALS.includes(k)).map(String);
      if (added.length) note('dist', `dist/ha-device-dashboard.js adds globals when run as a classic script: ${added.slice(0, 20).join(', ')}${added.length > 20 ? ', …' : ''}`);
    } catch (e) {
      note('dist', `dist/ha-device-dashboard.js throws on its ${run} run as a classic script${run === 'second' ? ' (a top-level declaration)' : ''}: ${e.message}`);
    }
  }
}

// ── the version is stated in four places and drifted in one ──
// package.json, the newest CHANGELOG heading, the git tag and OVERVIEW.md all
// name the release. OVERVIEW.md sat at 1.0.0 through three of them, because
// nothing compared them. The tag is not checked here — it is cut after this
// runs — but the two files that ship in the repo are.
const pkgVersion = must('version in package.json', JSON.parse(read('package.json')).version);
// BUILD_TAG is what the console banner prints and what the resource's `?v=`
// starts with, so it has to name the release it was built for. A suffix is
// allowed (`v1.7.1-rc1`); a tag left behind by the previous release is not.
const tagRest = tag?.startsWith(`v${pkgVersion}`) ? tag.slice(pkgVersion.length + 1) : null;
if (tag && pkgVersion && (tagRest === null || (tagRest !== '' && !/^[-+]/.test(tagRest)))) {
  note('src/build-tag.ts', `BUILD_TAG is "${tag}", package.json is ${pkgVersion} — it must start with "v${pkgVersion}"`);
}
const newestChangelog = must('the newest release heading in CHANGELOG.md',
  read('CHANGELOG.md').match(/^## v?(\d+\.\d+\.\d+)/m)?.[1]);
if (newestChangelog && newestChangelog !== pkgVersion) {
  note('CHANGELOG.md', `newest heading is ${newestChangelog}, package.json is ${pkgVersion}`);
}
const overviewVersion = must('the version stated in OVERVIEW.md',
  read('OVERVIEW.md').match(/version \*\*(\d+\.\d+\.\d+)\*\*/)?.[1]);
if (overviewVersion && overviewVersion !== pkgVersion) {
  note('OVERVIEW.md', `states version ${overviewVersion}, package.json is ${pkgVersion}`);
}

// ── the font catalogue must stay single ──
// CDN_FONT_FAMILIES and the editor's FONT_OPTIONS were once two hand-kept lists
// of the same families, with a comment asking humans to keep them in step. Both
// are now derived from src/font-options.ts; this fails if a second declaration
// of either reappears anywhere else.
for (const sym of ['CDN_FONT_FAMILIES', 'FONT_OPTIONS']) {
  // Plain substring checks, not a regex built from a template literal: `\s`
  // inside one collapses to `s`, which is how the first version of this gate
  // silently matched nothing. The repo has been bitten by unfailable checks
  // before — see the house rules in CONTRIBUTING.
  const declares = (f) => ['const ', 'let ', 'interface ']
    .some((kw) => read(`src/${f}`).includes(kw + sym));
  const stray = ['ha-device-dashboard.ts', 'editor.ts', 'fonts.ts'].filter(declares);
  if (stray.length) {
    note('src/font-options.ts', `${sym} is declared again in ${stray.join(', ')} — it must have one home`);
  }
}

// ── every source module appears in the architecture tour ──
// OVERVIEW.md calls itself the full tour, and it silently fell five modules
// behind: sensor-pick, sensor-keys, room-filter, update-policy and font-options
// were all extracted, documented in their own headers, and never added to it.
// Nothing caught that, because prose drift has no compiler. This is the cheapest
// check that would have: a module nobody mentioned is a module nobody can find.
{
  const overview = read('OVERVIEW.md');
  const undocumented = readdirSync('src')
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .filter((f) => !overview.includes(f));
  if (undocumented.length) {
    note('OVERVIEW.md', `no mention of ${undocumented.join(', ')} — add it to the repo layout`);
  }
}

// ── the mixed sensor list must stay documented as mixed ──
// `sensors` and `graph_sensors` take device_class keys AND entity ids. The entity
// half is the only way to reach a reading HA gives no device_class, and it is the
// part a doc sweep is most likely to drop, because the class list reads complete
// on its own.
for (const file of ['README.md', 'OVERVIEW.md']) {
  const text = read(file);
  if (!text.includes('entity id')) {
    note(file, 'never mentions entity ids — `sensors` / `graph_sensors` take them too');
  }
}

// ── the editor's before/after shots must all resolve ──
// The page exists so an editor change can be checked rather than taken on
// description. A pair with a broken <img> is worse than no pair: it reads as
// evidence and shows nothing. Orphans are flagged too — the shots are large and
// the only thing that gives one a reason to be in the repo is an entry citing it.
{
  const page = 'docs/editor-changes.md';
  const dir = 'docs/images/editor';
  const cited = [...read(page).matchAll(/!\[[^\]]*\]\(images\/editor\/([^)]+)\)/g)].map((m) => m[1]);
  const onDisk = readdirSync(dir);
  const broken = cited.filter((f) => !onDisk.includes(f));
  if (broken.length) note(page, `references missing image(s): ${broken.join(', ')}`);
  const orphans = onDisk.filter((f) => !cited.includes(f));
  if (orphans.length) note(dir, `not referenced by ${page}: ${orphans.join(', ')}`);
}

// ── no real hardware ids or host names in public text ──
// The repo is public, and an example is easiest to write by pasting from a live
// instance. A device id or a MAC pasted that way publishes a real device, and a
// pasted sensor id can carry a computer's host name. Examples use invented
// values: the ones below, the harvester's `aabbcc0000NN`, or one hex pair
// repeated. A host name is known here only by its hash, so this file does not
// spell out what it keeps out.
{
  const INVENTED_HEX = ['aabbccddeeff', '112233445566', 'abcdef123456', 'a1b2c3d4e5f6', 'abc123def456', 'c0ffee123456', 'c0ffee654321', 'ffffff000000'];
  const invented = (hex) => INVENTED_HEX.includes(hex) || /^aabbcc0000[0-9a-f]{2}$/.test(hex) || /^([0-9a-f]{2})\1{5}$/.test(hex);
  const HOST_HASHES = ['815fd5085c89a3843d1b5d1a963530ced2d683f8fd0527cb6d8e656c7116ae94'];
  const under = (dir, exts) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? under(`${dir}/${e.name}`, exts) : exts.some((x) => e.name.endsWith(x)) ? [`${dir}/${e.name}`] : []);
  const files = [
    'README.md', 'CHANGELOG.md', 'OVERVIEW.md', 'CLAUDE.md', 'CONTRIBUTING.md',
    '.claude/skills/ha-device-dashboard-dev/SKILL.md',
    ...under('docs', ['.md', '.html', '.json', '.yaml', '.yml']),
    ...under('src', ['.ts']).filter((f) => f !== 'src/fonts.ts'),
    ...under('scripts', ['.mjs', '.py']).filter((f) => !f.startsWith('scripts/fixtures/')),
  ];
  for (const f of files) {
    const text = read(f).toLowerCase();
    // Twelve hex characters standing alone, with a letter and a digit among
    // them: a MAC as an id carries it. Not the tail of a UUID or of a longer hash.
    const ids = [...text.matchAll(/(?<![0-9a-z])(?<![0-9a-f]{4}-)[0-9a-f]{12}(?![0-9a-z])/g)].map((m) => m[0])
      .filter((hex) => /[a-f]/.test(hex) && /[0-9]/.test(hex) && !invented(hex));
    // The same written as a Shelly id (`shellyplusi4_<mac>`), all letters or all digits included.
    const shelly = [...text.matchAll(/shelly[a-z0-9_-]*?[_-]([0-9a-f]{12})(?![0-9a-z])/g)].map((m) => m[1]).filter((hex) => !invented(hex));
    const macs = [...text.matchAll(/(?<![0-9a-f:])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![0-9a-f:-])/g)].map((m) => m[0].replace(/[:-]/g, ''))
      .filter((hex) => !invented(hex));
    const real = [...new Set([...ids, ...shelly, ...macs])];
    if (real.length) note(f, `${real.length} device id(s) or MAC(s) that are not invented ones — use e.g. aabbccddeeff`);
    const words = new Set(text.match(/[a-z0-9]{4,}/g) ?? []);
    if ([...words].some((w) => HOST_HASHES.includes(createHash('sha256').update(w).digest('hex')))) {
      note(f, 'names a real computer — use an invented one, e.g. sensor.bordtolva_cpu_load');
    }
  }
  // The first room panel's bundle, kept as a fixture: a built file, so only the
  // host name is looked for (its fonts' base64 is full of hex-like runs). The
  // bundle as first built named a real computer in its help text.
  const FIRST_PANEL = 'scripts/fixtures/room-panel-first.js';
  if (existsSync(FIRST_PANEL)) {
    const words = new Set(read(FIRST_PANEL).toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
    if ([...words].some((w) => HOST_HASHES.includes(createHash('sha256').update(w).digest('hex')))) {
      note(FIRST_PANEL, 'names a real computer — replace it with an invented one, e.g. sensor.bordtolva_cpu_load');
    }
  }
}

if (problems.length) {
  console.log(`${problems.length} doc mismatch(es):\n`);
  for (const p of problems) console.log('  • ' + p);
  process.exitCode = 1;
} else {
  console.log('docs match src');
}
