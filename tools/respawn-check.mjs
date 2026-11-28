// tools/respawn-check.mjs: the pure respawn() check (GAME_DESIGN.md "The way
// back", rules settled in review). Over N seeds x every floor x lifeNo 1-5,
// with every room seen and emptied (the most a refill can ever place):
//   - every respawned zombie stands >= 64 px from every way in (mobs.js waysIn)
//   - never in an exempt room (safe rooms, landings, boss arenas, trap/vault/
//     hidden rooms, set pieces, the arrival room) or on an exempt floor
//     (teaching floors, whole set-piece floors, the Street)
//   - inside its room, clear of solid props; ids '<f>-rs<k>', unique
//   - at most ceil(original x D) a room (D 0.5 Short, 0.75 Tall/Sky), never more than the original
//   - Short: shamblers and runners (bloaters/crawlers in their zones), never
//     brutes or screamers, no elites; Tall/Sky: the zone's ordinary kinds, <= 1 elite a room, never a brute
//   - awake ones face away from the nearest way in
//   - the same inputs give the same crowd (pure)
// Then the Tower rules over a few hundred seeds: the deepest floor kept (and
// refilled with Keep deepest off), the last death's floor spared for one
// life, the gentle first tower (nothing before landing 5 is powered),
// Respawns off = no refill and no drift-ins, one refill per floor per life.
//   node tools/respawn-check.mjs [shortSeeds=5000] [tallSeeds=500] [skySeeds=250]
import { loadData, Tower } from './lib/sim.mjs';
import { respawn, refillPlan, roomExempt, floorExempt, origCount, refillShare, RESPAWN_CLEAR, rules } from '../game/src/respawn.js';
import { waysIn } from '../game/src/mobs.js';
import { KIND_TABLE } from '../game/src/towergen.js';

const DATA = loadData();
const makeTower = (seed, height, first) => new Tower({ seed, height, firstTower: first, ...DATA, mobs: 1 });
const [nS = 5000, nT = 500, nK = 250] = process.argv.slice(2).map(Number);
const t0 = Date.now();
let checked = 0, placed = 0, floorsSeen = 0, fails = [];
const fail = (s) => { if (fails.length < 40) fails.push(s); };

function checkTower(seed, H) {
  const T = makeTower(seed, H, false);
  for (let n = 1; n <= H; n++) {
    const fd = T.fd(n);
    const all = new Set(fd.rooms.map((r) => r.i));
    const delta = { dead: fd.zombies.map((z) => z.id), risen: [], drift: [], moved: {} };
    const plan = refillPlan(fd, delta, all, H);
    if (floorExempt(fd, H) && plan.length) fail(`${seed}/${H} f${n}: exempt floor got a plan`);
    floorsSeen++;
    const ways = waysIn(fd), D = refillShare(H);
    for (const [ri, c] of plan) {
      if (roomExempt(fd, fd.rooms[ri])) fail(`${seed}/${H} f${n}: plan has exempt room ${ri}`);
      const n0 = origCount(fd, ri);
      if (c > n0 || c !== Math.min(n0, Math.ceil(n0 * D))) fail(`${seed}/${H} f${n} r${ri}: count ${c} vs original ${n0}`);
    }
    for (let life = 1; life <= 5; life++) {
      const crowd = respawn(fd, { seed, H, life, plan, mobs: 1 });
      const again = respawn(fd, { seed, H, life, plan, mobs: 1 });
      checked++;
      if (JSON.stringify(crowd) !== JSON.stringify(again)) fail(`${seed}/${H} f${n} L${life}: not pure`);
      const ids = new Set();
      const perRoom = {}, eliteRoom = {};
      for (const q of crowd) {
        placed++;
        if (ids.has(q.id) || !q.id.startsWith(`${n}-rs`)) fail(`${seed}/${H} f${n}: bad id ${q.id}`);
        ids.add(q.id);
        const r = fd.rooms[q.room];
        if (!r || q.x < r.x0 || q.x >= r.x1) fail(`${seed}/${H} f${n}: ${q.id} outside room ${q.room}`);
        if (roomExempt(fd, r)) fail(`${seed}/${H} f${n}: ${q.id} in exempt room ${r.tpl}`);
        const dmin = ways.reduce((m, w) => Math.min(m, Math.abs(w - q.x)), 1e9);
        if (dmin < RESPAWN_CLEAR) fail(`${seed}/${H} f${n} L${life}: ${q.id} ${dmin} px from a way in`);
        if (r.props.some((p) => p.solid && q.x > p.x0 - 6 && q.x < p.x1 + 6)) fail(`${seed}/${H} f${n}: ${q.id} in a prop`);
        perRoom[q.room] = (perRoom[q.room] || 0) + 1;
        if (!KIND_TABLE[fd.zone].some((e) => e[0] === q.type)) fail(`${seed}/${H} f${n}: ${q.type} not of zone ${fd.zone}`);
        if (H < 50 && (q.type === 'brute' || q.type === 'screamer' || q.elite)) fail(`${seed}/${H} f${n}: Short got ${q.type}${q.elite ? ' ' + q.elite : ''}`);
        if (q.elite) { if (q.type === 'brute') fail(`elite brute ${seed} f${n}`); eliteRoom[q.room] = (eliteRoom[q.room] || 0) + 1; }
        if (!q.asleep) {
          const near = ways.reduce((a, w) => (Math.abs(w - q.x) < Math.abs(a - q.x) ? w : a), ways[0]);
          if (Math.sign(q.x - near) !== q.face && q.x !== near) fail(`${seed}/${H} f${n}: ${q.id} awake facing a way in`);
        }
      }
      for (const [ri, c] of plan) if ((perRoom[ri] || 0) > c) fail(`${seed}/${H} f${n} r${ri}: ${perRoom[ri]} > ${c}`);
      for (const k of Object.keys(eliteRoom)) if (eliteRoom[k] > 1) fail(`${seed}/${H} f${n}: ${eliteRoom[k]} elites in room ${k}`);
    }
  }
}

for (let s = 1; s <= nS; s++) checkTower(s, 25);
for (let s = 1; s <= nT; s++) checkTower(100000 + s, 50);
for (let s = 1; s <= nK; s++) checkTower(200000 + s, 100);
const pure = `${checked} floor x life crowds (${nS} Short, ${nT} Tall, ${nK} Skyscraper seeds x lifeNo 1-5), ${placed} zombies placed`;

// ---- the Tower rules
function clearTo(T, top) {
  for (let n = 1; n <= top; n++) {
    T.reachFloor(n);
    const m = T.mapOf(n); T.fd(n).rooms.forEach((r) => m.seen.add(r.i));
    const d = T.delta(n); d.dead = T.fd(n).zombies.map((z) => z.id);
  }
}
let towers = 0;
const R0 = { ...rules };
for (let s = 1; s <= 300; s++) {
  Object.assign(rules, R0);
  // a non-first Short: die on floor 9, the next life rides to 5
  const T = makeTower(s, 25, false);
  T.sendOut(T.nextUp().id); clearTo(T, 9);
  T.death({ floor: 9, roomId: 1, x: 300, killer: 'x' }); T.powerLanding(5); T.landingsPowered = [5];
  T.sendOut(T.nextUp().id);
  for (const n of [5, 6, 7, 8, 9]) T.reachFloor(n);
  const life = T.lifeNo;
  if (T.floors[9].respawn?.life === life) fail(`tower ${s}: the death floor 9 refilled`);
  for (const n of [5, 6, 7, 8]) {
    const fd = T.fd(n), rs = T.floors[n].respawn;
    const want = refillPlan(fd, { dead: fd.zombies.map((z) => z.id) }, new Set(fd.rooms.map((r) => r.i)), 25).length > 0;
    if (want && (!rs || rs.life !== life)) fail(`tower ${s}: floor ${n} should have refilled`);
    if (rs && (rs.restock !== 'half' || rs.on !== true || rs.keepDeep !== true)) fail(`tower ${s}: toggles not stored`);
  }
  // reaching a floor again this life never refills twice
  const before = JSON.stringify(T.floors[7].respawn);
  T.reachFloor(7);
  if (JSON.stringify(T.floors[7].respawn) !== before) fail(`tower ${s}: floor 7 refilled twice in a life`);
  // a ride up alive and back down (same life): nothing walked this life refills, no restock, through a save too
  {
    const recs = JSON.stringify([5, 6, 7, 8].map((n) => T.floors[n].respawn || null));
    T.out.floor = 5; T.backOnRoof();
    const W = Tower.restore(JSON.parse(JSON.stringify(T.serialise())), DATA.templates, DATA.handFloors);
    for (const X of [T, W]) {
      X.sendOut(X.crew[0].id);
      if (X.lifeNo !== life) fail(`tower ${s}: a ride up started a new life`);
      for (const n of [5, 6, 7, 8]) X.reachFloor(n);
      if (JSON.stringify([5, 6, 7, 8].map((n) => X.floors[n].respawn || null)) !== recs) fail(`tower ${s}: a ride up and back down refilled`);
    }
  }
  // the life after: floor 9 is no longer spared, but it's the deepest (kept)
  T.death({ floor: 7, roomId: 1, x: 300, killer: 'x' });
  T.sendOut(T.nextUp().id);
  for (const n of [5, 6, 7, 8, 9]) T.reachFloor(n);
  if (T.floors[9].respawn?.life === T.lifeNo) fail(`tower ${s}: deepest floor refilled with Keep deepest on`);
  if (T.floors[7].respawn?.life === T.lifeNo) fail(`tower ${s}: death floor 7 refilled the next life`);
  // Keep deepest off: the deepest refills too
  if (T.alive().length) {
    rules.keepDeep = false;
    T.death({ floor: 6, roomId: 1, x: 300, killer: 'x' });
    if (T.alive().length) {
      T.sendOut(T.nextUp().id);
      for (const n of [5, 6, 7, 8, 9]) T.reachFloor(n);
      const fd = T.fd(9);
      const want = refillPlan(fd, T.floors[9], T.mapOf(9).seen, 25).length > 0;
      if (want && T.floors[9].respawn?.life !== T.lifeNo) fail(`tower ${s}: Keep deepest off did not refill the deepest`);
    }
  }
  // Respawns off: no refill, the old drift-ins
  rules.on = false; rules.keepDeep = true;
  const U = makeTower(s, 25, false);
  U.sendOut(U.nextUp().id); clearTo(U, 8); U.death({ floor: 8, roomId: 1, x: 300, killer: 'x' });
  U.sendOut(U.nextUp().id); for (let n = 1; n <= 7; n++) U.reachFloor(n);
  if (Object.values(U.floors).some((d) => d.respawn || d.drift.length)) fail(`tower ${s}: Respawns off refilled or drifted in`);
  // the gentle first tower: nothing before landing 5 is powered
  rules.on = true;
  const V = makeTower(s, 25, true);
  V.sendOut(V.nextUp().id); clearTo(V, 8); V.death({ floor: 8, roomId: 1, x: 300, killer: 'x' });
  V.sendOut(V.nextUp().id); for (let n = 1; n <= 7; n++) V.reachFloor(n);
  if (Object.values(V.floors).some((d) => d.respawn)) fail(`tower ${s}: first tower refilled before landing 5`);
  towers++;
}
Object.assign(rules, R0);

console.log(`respawn(): ${pure}`);
console.log(`tower rules: ${towers} towers (deepest kept / refilled with Keep deepest off, death floor spared one life, one refill per life incl. a ride up and back down (and through a save), toggles stored, Respawns off: no refill and no drift-ins, gentle first tower)`);
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (fails.length) { console.log('FAIL'); for (const f of fails) console.log('  ' + f); process.exit(1); }
console.log('PASS');
