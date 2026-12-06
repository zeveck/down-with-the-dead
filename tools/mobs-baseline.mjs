// tools/mobs-baseline.mjs: writes tools/fixtures/pre-mobs-fingerprints.json, the
// whole-tower fingerprint (lib/fingerprint.mjs fullFingerprint) of gen-check's
// towers, from the build before the new zombies (commit 529136c; re-run on
// the current build after request 76 changed placements on purpose). gen-check
// asserts Short towers (mobs 1) and every mobs:0 rebuild still match.
//   node tools/mobs-baseline.mjs [shortSeeds=5000] [tallSkySeeds=1000]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { generateTower } from '../game/src/towergen.js';
import { fullFingerprint, genSeed, genFirst } from './lib/fingerprint.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));
const NS = Number(process.argv[2] || 5000), NT = Number(process.argv[3] || 1000);
const out = { note: 'whole-tower fingerprints (snacks left out) of gen-check towers: from the build before the new zombies (529136c), re-baselined 2026-11-28 when request 76 moved rescues, Nick, the early weapon and hidden room, and trap switches on purpose, and 2026-12-06 (issue #11) on the build just before the snack pass, and again 2026-12-06 (issue #19) when the uv-lab template and the UV lamps were removed on purpose, and (issue #6) when the nail gun replaced the leaf blower and found weapons became one a floor', short: NS, tallSky: NT, towers: {} };
for (const [H, N] of [[25, NS], [50, NT], [100, NT]]) for (let s = 1; s <= N; s++) {
  const tw = generateTower({ seed: genSeed(s, H), height: H, templates, handFloors, firstTower: genFirst(s, H) });
  out.towers[`${H}:${s}`] = fullFingerprint(tw);
}
writeFileSync(join(here, 'fixtures', 'pre-mobs-fingerprints.json'), JSON.stringify(out));
console.log(`wrote ${Object.keys(out.towers).length} fingerprints`);
