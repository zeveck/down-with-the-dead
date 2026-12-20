// tools/variety-baseline.mjs: writes tools/fixtures/pre-variety-weapons.json, the
// weapons of gen-check's towers as the build before issue #21 placed them
// (lib/fingerprint.mjs weaponPrint), and a save that build wrote mid-tower with
// every weapon on every floor. A tower already being played then keeps them all:
// gen-check and save-roundtrip compare against it. Only run it on that build
// (git commit 203f398, with this file and lib/fingerprint.mjs copied in).
//   node tools/variety-baseline.mjs [seedsPerHeight=300] > pre-variety-weapons.json
import { Tower } from '../game/src/tower.js';
import { generateTower } from '../game/src/towergen.js';
import { bonusWeapon } from '../game/src/arsenal.js';
import { weaponPrint, genSeed, genFirst } from './lib/fingerprint.mjs';
import { loadData, liveFloor } from './lib/sim.mjs';

const D = loadData(), N = Number(process.argv[2] || 300);
const out = { note: 'weapons placed by the build before issue #21 (203f398): hashes by height:seed, and saves it wrote', towers: {}, saves: [] };
for (const H of [25, 50, 100]) for (let s = 1; s <= N; s++) out.towers[`${H}:${s}`] = weaponPrint(generateTower({ seed: genSeed(s, H), height: H, ...D, firstTower: genFirst(s, H), mobs: 1, parts: 1 }), bonusWeapon);
for (const [seed, H, deep] of [[23782, 25, 10], [555, 25, 6], [4242, 50, 12], [9100, 100, 20]]) {
  const T = new Tower({ seed, height: H, ...D, crew: ['deuce', 'mags', 'whisper'] });
  T.sendOut(T.crew[0].id);
  for (let n = 1; n <= deep; n++) { const f = liveFloor(T, n); f.captureDelta(); T.syncSeen(); }
  // what the build gives on every floor: the live floor's items (bonus rolls too), lockers, hand-overs, rewards
  const save = JSON.parse(JSON.stringify(T.serialise()));
  const weapons = [];
  for (let n = 1; n <= H; n++) { const f = liveFloor(T, n); weapons.push([f.items.filter((q) => q.kind === 'heavy').map((q) => `${q.type}@${q.x}`), f.lockers.map((q) => q.heavy || null), f.survivors.map((q) => q.weapon || null), f.siege?.reward || null, f.fd.boss?.reward || null]); }
  out.saves.push({ save, weapons });
}
console.log(JSON.stringify(out));
