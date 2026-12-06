// tools/arsenal-baseline.mjs: writes tools/fixtures/pre-arsenal-fingerprints.json,
// each gen-check tower's content fingerprint (lib/fingerprint.mjs). Run it on the
// build from before the Arsenal (git commit f05c8aa; re-run on the current build
// after request 76 changed placements on purpose); gen-check compares against it.
//   node tools/arsenal-baseline.mjs [seedsPerHeight=1000]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { generateTower } from '../game/src/towergen.js';
import { fingerprint, genSeed, genFirst } from './lib/fingerprint.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));
const N = Number(process.argv[2] || 1000);
const out = { note: 'content fingerprints (weapons and snacks stripped) of gen-check towers: from the build before the Arsenal, re-baselined 2026-11-28 when request 76 moved rescues, Nick, the early hidden room and trap switches on purpose, and 2026-12-06 (issue #11) on the build just before the snack pass, with snacks left out of the hash, and again 2026-12-06 (issue #19) when the uv-lab template and the UV lamps were removed on purpose', n: N, towers: {} };
for (const H of [25, 50, 100]) for (let s = 1; s <= N; s++) {
  const tw = generateTower({ seed: genSeed(s, H), height: H, templates, handFloors, firstTower: genFirst(s, H) });
  out.towers[`${H}:${s}`] = fingerprint(tw);
}
writeFileSync(join(here, 'fixtures', 'pre-arsenal-fingerprints.json'), JSON.stringify(out));
console.log(`wrote ${Object.keys(out.towers).length} fingerprints`);
