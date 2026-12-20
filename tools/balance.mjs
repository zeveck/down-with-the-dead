// tools/balance.mjs: does kill pay flood the Workshop? (GAME_DESIGN.md "The
// way back", rules settled in review.) Simulates whole runs on the real
// towers (towergen, mobs on), with the real crates, floor and landing
// rewards, kill pay (ordinary 1, elite 3, boss 25 once, respawned 1/2, chains
// x1.25 / x1.5, Room swept +3, Overload +5), variant drops (shoppers' +2 on
// Tall and up), respawn re-walks after each death (refillPlan + respawn() and
// half restock, the default toggles), the win bonus, and the Workshop's
// prices; then buys greedily, cheapest first. The getaway's convoy pay is in:
// +15 for each vehicle finished (every part of it found and stowed), +3 for
// a reception radio tuned in with nothing left to find.
//
// Kill fraction kf (0.4 / 0.55 / 0.7): the share of the zombies a player
// kills (the rest are snuck past, and stay). Per height:
//   Short (a slot's first tower: gentle respawns): beaten, 2-4 deaths
//   Tall: beaten, 4-8 deaths
//   Skyscraper try: not beaten; 3 crew + rescues; the crew falls between floor 25 and 70
// Targets (kf 0.55 decides PASS/FAIL; 0.4 and 0.7 are reported):
//   - a beaten Short buys 5-6 things (median)
//   - everything ~ a beaten Tall + 2-3 Skyscraper tries (after the beaten Short), median
//   - the next cheapest unowned thing is never more than a median Short run
//   node tools/balance.mjs [seeds=120]
import { loadData } from './lib/sim.mjs';
import { generateTower } from '../game/src/towergen.js';
import { Rng, hash } from '../game/src/rng.js';
import { variantOf, variantDrop } from '../game/src/mobs.js';
import { refillPlan, respawn, restockList, restockAmount, PAY, chainMult, winBonus, floorExempt } from '../game/src/respawn.js';
import { CATALOGUE, nextBuy, owned, buy, visible, blocker, VEND_COST } from '../game/src/workshop.js';
import { vehiclesFor, VEHICLE_PAY, RADIO_PAY } from '../game/src/convoy.js';

const N = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 120);
const DATA = loadData();
const TAKE_CRATE = 0.85;      // crates on the way that get taken
const CHAIN_P = 0.45;         // a room's kills that come close together (3+ make a chain)
const OVERLOAD_P = 0.2;       // deaths that are an Overload that kills something
// vehicle parts on a floor walked that are found and carried to a hatch (they sit off the route, in
// a room of their own, unlike the crates on the way). The vehicle bonus (convoy.js VEHICLE_PAY, 15)
// is the largest of 25 / 20 / 15 / 10 that holds the targets at --take=1.0 (every part found) too.
const TAKE_PART = Number((process.argv.find((a) => a.startsWith('--take=')) || '').slice(7)) || 0.6;
const TUNE_P = 0.5;           // reception radios on a floor walked that get tuned in

// pay for k kills in one room, maybe chained
function roomPay(base, k, rng) {
  if (!k) return 0;
  const chained = k >= 3 && rng.chance(CHAIN_P);
  let s = 0;
  for (let i = 1; i <= k; i++) s += base * (chained ? chainMult(i) : 1);
  return s;
}

// One run. Returns { total, parts } (supplies banked, rounded).
function run(seed, H, kf, mode) {
  const first = mode === 'short';
  const g = generateTower({ seed, height: H, ...DATA, firstTower: first, mobs: 1, parts: 1, arms: 1 });
  const rng = new Rng(hash(seed, 'balance', H, Math.round(kf * 100)));
  const parts = { crates: 0, floors: 0, landings: 0, kills: 0, elites: 0, bosses: 0, drops: 0, respawned: 0, swept: 0, restock: 0, overload: 0, setpiece: 0, win: 0, convoy: 0 };
  const dead = {}, taken = {};
  let deepest = 0;
  const landings = [];
  // where the crew falls: beaten towers die along the way; a Skyscraper try runs out of crew
  let deaths;
  if (mode === 'sky') {
    const end = rng.int(25, 70), lives = 3 + Math.floor(end / 20); // rescues along the way
    deaths = Array.from({ length: lives }, () => rng.int(2, end)).sort((a, b) => a - b);
    deaths[deaths.length - 1] = end;
  } else {
    const k = mode === 'short' ? rng.int(2, 4) : rng.int(4, 8);
    deaths = Array.from({ length: k }, () => rng.int(2, H - 1)).sort((a, b) => a - b);
  }
  const lastFloor = mode === 'sky' ? deaths[deaths.length - 1] : H;
  // first visit of a floor: crates, reward, kills
  const firstVisit = (n) => {
    const fd = g.floors[n];
    if (n > 1) parts.floors += 5;
    taken[n] = new Set();
    for (const l of fd.loot) if (l.kind === 'crate' && rng.chance(TAKE_CRATE)) { parts.crates += l.amount; taken[n].add(l.id); }
    dead[n] = new Set();
    const byRoom = {};
    for (const z of fd.zombies) {
      if (!rng.chance(kf)) continue;
      dead[n].add(z.id);
      (byRoom[z.room] ||= []).push(z);
      const vd = variantDrop(variantOf(z.id, z.type, fd.zone), H);
      if (vd && vd.kind === 'supplies') parts.drops += vd.amount;
    }
    for (const list of Object.values(byRoom)) {
      const el = list.filter((z) => z.elite).length, or = list.length - el;
      parts.kills += roomPay(PAY.ordinary, or, rng);
      parts.elites += el * PAY.elite;
    }
    if (fd.boss) { parts.bosses += PAY.boss + (fd.boss.supplies || 12); dead[n].add(fd.boss.id); }
    if (fd.siege) parts.setpiece += Math.round(fd.siege.waves.length * fd.siege.perWave * kf); // first attempt only
    if (fd.swarm) parts.setpiece += 1; // the swarm pays for its first
    if (fd.landing) { parts.landings += 20; landings.push(n); }
    if (n === H && fd.horde) parts.setpiece += Math.round(fd.horde.count * kf);
  };
  // a re-walk of floor n by life `life` (respawns on, default toggles)
  const rewalk = (n, life, spared) => {
    const fd = g.floors[n];
    if (n >= deepest || n === spared || floorExempt(fd, H)) return;
    // the originals still standing: some of them go down now
    for (const z of fd.zombies) if (!dead[n].has(z.id) && rng.chance(kf * 0.6)) { dead[n].add(z.id); parts.kills += z.elite ? PAY.elite : PAY.ordinary; }
    const seen = new Set(fd.rooms.map((r) => r.i));
    const plan = refillPlan(fd, { dead: [...dead[n]] }, seen, H);
    const crowd = respawn(fd, { seed, H, life, plan, mobs: 1 });
    const byRoom = {};
    for (const q of crowd) (byRoom[q.room] ||= []).push(q);
    for (const list of Object.values(byRoom)) {
      const k = list.filter(() => rng.chance(kf)).length;
      parts.respawned += roomPay(PAY.respawned, k, rng);
      if (k === list.length) parts.swept += PAY.swept;
    }
    const delta = { loot: [...taken[n]] };
    for (const id of restockList(fd, delta, 'half')) if (rng.chance(TAKE_CRATE)) parts.restock += restockAmount(fd.loot.find((l) => l.id === id).amount, 'half');
  };
  let life = 1, start = 1, spared = null, di = 0;
  for (let n = 1; n <= lastFloor; n++) {
    if (n > deepest) { firstVisit(n); deepest = n; }
    while (di < deaths.length && deaths[di] === n) {
      // a death here: the next life rides to the deepest powered landing and re-walks to here
      if (rng.chance(OVERLOAD_P)) parts.overload += PAY.overload;
      di++; life++; spared = n;
      if (mode === 'sky' && di >= deaths.length) break;
      start = Math.max(1, ...landings.filter((l) => l <= n));
      const active = !first || landings.includes(5);
      if (active) for (let f = start; f < n; f++) rewalk(f, life, spared);
    }
  }
  if (mode !== 'sky') parts.win = winBonus(H);
  // the convoy (its own stream, so the rolls above never shift): a part found on a
  // floor walked is stowed at the next landing (or carried out of the doors on a win)
  {
    const crng = new Rng(hash(seed, 'balance', 'convoy', H, Math.round(kf * 100)));
    const stowBy = (n) => (mode !== 'sky' ? true : landings.some((l) => l >= n && l <= lastFloor));
    const got = new Set(g.parts.filter((p) => p.n <= lastFloor && stowBy(p.n) && crng.chance(TAKE_PART)).map((p) => p.type));
    for (const v of vehiclesFor(H)) if (v.parts.every((t) => got.has(t))) parts.convoy += VEHICLE_PAY;
    for (const q of g.radios) if (q.n <= lastFloor && crng.chance(TUNE_P) && g.parts.every((p) => got.has(p.type) && p.n < q.n)) parts.convoy += RADIO_PAY;
  }
  const total = Math.round(Object.values(parts).reduce((a, b) => a + b, 0));
  return { total, parts };
}

const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const newSlot = () => ({ unlocks: { weapons: [], crew: [], sensor: 1, overload: 0, kit: { heart: false, medkit: false, fourth: false } }, found: { nick: false, unit9: false, vesper: false }, supplies: 0 });
// buy greedily, cheapest first; returns the number bought
function shop(slot) {
  let k = 0;
  for (;;) {
    const it = CATALOGUE.filter((c) => visible(slot, c) && !blocker(slot, c, slot.supplies)).sort((a, b) => a.cost - b.cost)[0];
    if (!it) return k;
    buy(slot, it); k++;
  }
}

const KF = [0.4, 0.55, 0.7];
const out = {};
for (const kf of KF) {
  const S = [], T = [], K = [], partsS = [];
  for (let i = 0; i < N; i++) {
    const s = run(1000 + i, 25, kf, 'short'); S.push(s.total); partsS.push(s.parts);
    T.push(run(5000 + i, 50, kf, 'tall').total);
    if (i < Math.ceil(N * 0.6)) K.push(run(9000 + i, 100, kf, 'sky').total);
  }
  // purchases after a beaten Short; tries to everything
  const buys = S.map((v) => { const sl = newSlot(); sl.supplies = v; return shop(sl); });
  const tries = [], worstNext = [];
  for (let i = 0; i < N; i++) {
    const sl = newSlot();
    sl.supplies = S[i]; shop(sl);
    let worst = nextBuy(sl)?.cost || 0;
    sl.supplies += T[i]; sl.found.unit9 = sl.found.vesper = true; // the secret heroes turn up on the way
    shop(sl); worst = Math.max(worst, nextBuy(sl)?.cost || 0);
    let k = 0;
    while (CATALOGUE.some((c) => !c.consumable && !owned(sl, c)) && k < 20) { sl.supplies += K[(i + k * 7) % K.length]; shop(sl); worst = Math.max(worst, nextBuy(sl)?.cost || 0); k++; }
    tries.push(k); worstNext.push(worst);
  }
  out[kf] = { S, T, K, buys, tries, worstNext, partsS };
}

const total = CATALOGUE.filter((c) => !c.consumable).reduce((a, c) => a + c.cost, 0);
const line = (name, a) => `${name.padEnd(22)} median ${String(med(a)).padStart(5)}   10%-90% ${pct(a, 0.1)}-${pct(a, 0.9)}`;
console.log(`balance.mjs: ${N} seeds a height and kill fraction; convoy pay +${VEHICLE_PAY} a vehicle, +${RADIO_PAY} a spent radio (parts found ${TAKE_PART}, radios tuned ${TUNE_P}); prices total ${total}; win bonus ${winBonus(25)}/${winBonus(50)}/${winBonus(100)}`);
for (const kf of KF) {
  const o = out[kf];
  console.log(`\nkill fraction ${kf}`);
  console.log(line('Short, beaten', o.S));
  console.log(line('Tall, beaten', o.T));
  console.log(line('Skyscraper try', o.K));
  console.log(line('buys after a Short', o.buys));
  console.log(line('Sky tries to all', o.tries));
  console.log(line('dearest "next" item', o.worstNext));
  const p = {}; for (const q of o.partsS) for (const [k, v] of Object.entries(q)) (p[k] ||= []).push(v);
  console.log('  Short run, median parts: ' + Object.entries(p).map(([k, v]) => `${k} ${Math.round(med(v))}`).join(', '));
}
const o = out[0.55], fails = [];
if (med(o.buys) < 5 || med(o.buys) > 6) fails.push(`a beaten Short buys ${med(o.buys)} (want 5-6)`);
if (med(o.tries) < 2 || med(o.tries) > 3) fails.push(`everything takes a beaten Short, a beaten Tall and ${med(o.tries)} Skyscraper tries (want 2-3)`);
// issue #14: a grenade (bought one at a time, not part of "everything") costs a fair share of a run: more than the
// most kill pay one blast can bring (4 kills in a chain: 4 x 1 x 1.5 = 6), at most a twentieth of a median beaten Short
{
  const g = CATALOGUE.find((c) => c.consumable === 'grenade'), share = g.cost / med(o.S);
  console.log(`Grenade: ${g.cost} supplies = ${(100 * share).toFixed(1)}% of a median beaten Short (${med(o.S)}); a full carry of 3 = ${g.cost * 3}`);
  if (g.cost <= 6 || share > 0.05) fails.push(`a grenade costs ${g.cost} (${(100 * share).toFixed(1)}% of a Short run): want more than 6 and at most 5%`);
}
// issue #9: the Roof's vending machine: a heart for VEND_COST; a full refill (4 hearts) stays a small share of a run
{
  const full = VEND_COST * 2 * 4, share = full / med(o.S);
  console.log(`Vending machine: ${VEND_COST} supplies a half heart; a 4-heart refill ${full} = ${(100 * share).toFixed(1)}% of a median beaten Short`);
  if (VEND_COST < 3 || share > 0.1) fails.push(`vending: ${VEND_COST} a half heart (a refill ${(100 * share).toFixed(1)}% of a Short run): want 5+ and a refill at most 10%`);
}
if (Math.max(...o.worstNext) > med(o.S)) fails.push(`the next cheapest item reaches ${Math.max(...o.worstNext)}, past a median Short run (${med(o.S)})`);
console.log('\nTargets (kill fraction 0.55): beaten Short buys 5-6; everything = Short + Tall + 2-3 Skyscraper tries; next cheapest <= median Short run');
if (fails.length) { console.log('FAIL'); for (const f of fails) console.log('  ' + f); process.exit(1); }
console.log('PASS');
