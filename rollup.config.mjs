import resolve   from '@rollup/plugin-node-resolve';
import typescript from '@rollup/plugin-typescript';
import terser     from '@rollup/plugin-terser';
import fs         from 'fs';
import path       from 'path';
import { spawnSync } from 'child_process';
import { ROOM_TAG_DEFAULT, roomFile, roomTag } from './scripts/room-tag.mjs';

const dev = process.env.ROLLUP_WATCH === 'true';

// Each built file is copied under its own name.
const HA_DIR = 'Z:/www/community/ha-device-dashboard';

// Only where Z: can be a drive, and only when it is the Home Assistant config
// (the shared deploy tool's own precondition). Anywhere else `Z:/…` is a
// relative path, and the mkdir this used to do created a literal `Z:` folder
// in the checkout on Linux, macOS and CI.
// `HDD_NO_DEPLOY=1` builds without copying or bumping, for work that is not
// ready for the live dashboard (`npm run build:local`).
const canDeploy = () =>
  !process.env.HDD_NO_DEPLOY && process.platform === 'win32' && fs.existsSync('Z:/configuration.yaml');

/** Set when any copy to Z: failed in this run. The bump then does not run: a
 *  new `?v=` in front of an old file would tell the browser it has a build it
 *  does not have. */
let copyFailed = false;

/** Copy the file this build wrote to HA. `bump` runs the resource bump after
 *  the copy — set on the LAST config only, so it runs once, after both files
 *  are on Z: (Rollup builds an array of configs in order). */
function autoDeploy({ bump = false } = {}) {
  return {
    name: 'auto-deploy',
    writeBundle(options) {
      const src = options.file;
      if (!canDeploy()) return;
      const dest = `${HA_DIR}/${path.basename(src)}`;
      try {
        // No mkdir: a missing folder means the card is not installed there, and
        // the copy failing says so.
        fs.copyFileSync(src, dest);
        console.log(`\x1b[32m[auto-deploy] → ${dest}\x1b[0m`);
        // Copying the file is only half a deploy: HA's resource URL pins a `?v=`
        // cache-buster, so without this the browser keeps serving the build it
        // cached under the same URL. Not in watch mode — a rebuild per keystroke
        // does not need a WebSocket round trip to HA each time.
        if (bump && !dev && !copyFailed) {
          spawnSync(process.execPath, ['scripts/bump-resource.mjs'], { stdio: 'inherit' });
        } else if (bump && !dev) {
          console.warn('\x1b[33m[auto-deploy] resource ?v= not bumped: a copy to Z: failed\x1b[0m');
        }
      } catch (e) {
        copyFailed = true;
        console.warn(`\x1b[33m[auto-deploy] skipped: ${e.message}\x1b[0m`);
      }
    },
  };
}

const plugins = (deploy) => [
  resolve({ browser: true }),
  typescript({ tsconfig: './tsconfig.json' }),
  !dev && terser({
    format:   { comments: false },
    compress: { drop_console: false },
  }),
  deploy,
].filter(Boolean);

// `npm run build:room` — the room panel alone, for a Home Assistant whose card
// does not have it yet. Not part of a release and never deployed by itself (no
// copy step, whatever HDD_NO_DEPLOY says; `build:room:local` sets it anyway);
// the card's own bundle carries the panel. `ROOM_TAG` builds it under another
// element name and file (scripts/room-tag.mjs), so one display can try it while
// the others keep theirs; unset, the build is the one it always was.
export function roomBuild(env) {
  const tag = roomTag(env.ROOM_TAG);
  return {
    input:  'src/room-panel.ts',
    output: {
      file: `.tmp-room/${roomFile(tag)}`, format: 'iife', name: 'hddRoomPanel', strict: true,
      // Read by src/room-panel.ts; written only for another tag.
      ...(tag === ROOM_TAG_DEFAULT ? {} : { intro: `var __ROOM_TAG__ = ${JSON.stringify(tag)};` }),
    },
    plugins: plugins(null),
  };
}

export default process.env.ROOM_ONLY ? roomBuild(process.env) : [
  // The card. Everything a dashboard needs to draw. An IIFE, so a resource
  // registered as plain JavaScript (a classic script) declares no globals and
  // runs in strict mode; a module resource runs it the same way. The designer's
  // `import(url)` stays a real dynamic import, which a classic script allows.
  {
    input:  'src/index.ts',
    output: {
      file:      'dist/ha-device-dashboard.js',
      format:    'iife',
      strict:    true,
      sourcemap: dev,
    },
    plugins: plugins(autoDeploy()),
  },
  // The tile designer, loaded on demand by src/designer-loader.ts from beside the
  // card. Last, so the resource bump sees both files.
  {
    input:  'src/designer-ui/index.ts',
    output: {
      file:      'dist/ha-device-dashboard-designer.js',
      format:    'es',
      sourcemap: dev,
    },
    plugins: plugins(autoDeploy({ bump: true })),
  },
];
