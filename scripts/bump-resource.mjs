/**
 * Point Home Assistant's Lovelace resource at the build that was just deployed.
 *
 * The resource URL carries a `?v=` cache-buster. Deploying overwrites the file
 * but leaves that query string alone, so the browser — and HA's service worker,
 * which is the stubborn one — keep serving the previously cached response. A
 * whole day's builds can land on Z: without a single one reaching the dashboard,
 * which is exactly what happened on 2026-08-31. Rewriting `?v=` makes
 * "deployed" and "loaded" the same fact.
 *
 * The value is `<BUILD_TAG>-<8 hex of sha256(card bundle, then designer
 * bundle)>`. BUILD_TAG alone only changes at a release, so every build in
 * between reported "already at ?v=v1.7.0" and the browser kept the bundle it
 * had; the hash moves whenever the bytes of either file do, and stays put when
 * a rebuild produces the same files. The designer is loaded under the card's
 * query string, which is why its bytes are in the hash too.
 *
 * Lovelace resources are NOT in the REST API — they are a WebSocket command — so
 * this needs a long-lived access token:
 *
 *   HA_TOKEN   the token. Profile → Security → Long-lived access tokens.
 *              If unset, a `.ha-token` file in the repo root is read instead —
 *              gitignored, and it keeps the secret off the command line and out
 *              of shell history, which `setx HA_TOKEN <value>` does not.
 *   HA_URL     optional, default http://homeassistant.local:8123
 *
 * Never fails the build: no token, no HA, no matching resource — it says why and
 * exits 0. A dashboard that loads a stale bundle is a nuisance; a build that
 * dies because the server is asleep is worse.
 */
import fs from 'fs';
import { resourceUrl, resourceVersion } from './resource-version.mjs';

const HA_URL = process.env.HA_URL || 'http://homeassistant.local:8123';

/** Env first, then the gitignored `.ha-token` beside the repo root. */
function readToken() {
  if (process.env.HA_TOKEN) return process.env.HA_TOKEN.trim();
  try {
    return fs.readFileSync(new URL('../.ha-token', import.meta.url), 'utf8').trim() || undefined;
  } catch {
    return undefined;
  }
}
const TOKEN = readToken();
/** Matched against the start of the resource URL, before the `?v=`. */
const RESOURCE_PATH = '/local/community/ha-device-dashboard/ha-device-dashboard.js';

const note = (m) => console.log(`\x1b[33m[bump-resource] ${m}\x1b[0m`);
const good = (m) => console.log(`\x1b[32m[bump-resource] ${m}\x1b[0m`);

/** The tag the bundles carry, read from its one home in source. */
function buildTag() {
  const src = fs.readFileSync(new URL('../src/build-tag.ts', import.meta.url), 'utf8');
  return src.match(/const BUILD_TAG = '([^']+)'/)?.[1];
}

/** A built file's bytes, or undefined when there is no build to point at. */
function built(name) {
  try {
    return fs.readFileSync(new URL(`../dist/${name}`, import.meta.url));
  } catch {
    return undefined;
  }
}

function ws() {
  const url = HA_URL.replace(/^http/, 'ws').replace(/\/$/, '') + '/api/websocket';
  return new WebSocket(url);
}

async function main() {
  const tag = buildTag();
  if (!tag) return note('no BUILD_TAG found in src/build-tag.ts — skipped');
  const card = built('ha-device-dashboard.js');
  if (!card) return note('no dist/ha-device-dashboard.js — build first. Skipped');
  const designer = built('ha-device-dashboard-designer.js');
  if (!designer) return note('no dist/ha-device-dashboard-designer.js — build first. Skipped');
  const bytes = [card, designer];
  const version = resourceVersion(tag, bytes);
  const next = resourceUrl(RESOURCE_PATH, tag, bytes);
  if (!TOKEN) {
    note(`HA_TOKEN not set — skipped. Set the resource by hand to:`);
    note(`  ${next}`);
    return;
  }

  const sock = ws();
  let id = 0;
  const pending = new Map();
  const send = (msg) => {
    const mid = ++id;
    sock.send(JSON.stringify({ ...msg, id: mid }));
    return new Promise((res) => pending.set(mid, res));
  };

  const done = new Promise((resolve) => {
    const finish = (fn) => { try { sock.close(); } catch { /* already gone */ } resolve(fn); };

    // A dead or unreachable HA must not hang the build.
    const timer = setTimeout(() => finish(() => note('timed out talking to HA — skipped')), 8000);

    sock.addEventListener('error', () => {
      clearTimeout(timer);
      finish(() => note(`cannot reach ${HA_URL} — skipped`));
    });

    sock.addEventListener('message', async (ev) => {
      const msg = JSON.parse(ev.data);

      if (msg.type === 'auth_required') { sock.send(JSON.stringify({ type: 'auth', access_token: TOKEN })); return; }
      if (msg.type === 'auth_invalid') { clearTimeout(timer); finish(() => note('HA_TOKEN rejected — skipped')); return; }

      if (msg.type === 'auth_ok') {
        const list = await send({ type: 'lovelace/resources' });
        const hit = (list.result ?? []).find((r) => String(r.url).split('?')[0] === RESOURCE_PATH);
        if (!hit) { clearTimeout(timer); finish(() => note(`no resource registered for ${RESOURCE_PATH} — skipped`)); return; }

        if (hit.url === next) { clearTimeout(timer); finish(() => good(`already at ?v=${version}`)); return; }

        const upd = await send({
          type: 'lovelace/resources/update',
          resource_id: hit.id,
          url: next,
          res_type: hit.type || 'module',
        });
        clearTimeout(timer);
        finish(() => (upd.success === false
          ? note(`HA refused the update: ${upd.error?.message ?? 'unknown'} — skipped`)
          : good(`resource → ?v=${version} (hard-refresh to pick it up)`)));
        return;
      }

      if (msg.type === 'result' && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    });
  });

  (await done)();
}

main().catch((e) => note(`skipped: ${e.message}`));
