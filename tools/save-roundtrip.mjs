// tools/save-roundtrip.mjs: save -> JSON -> restore -> save must be identical,
// with every floor delta field filled in by real floor play (Node, no DOM).
//   node tools/save-roundtrip.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Tower } from '../game/src/tower.js';
import { generateTower } from '../game/src/towergen.js';
import { Floor, emptyDelta } from '../game/src/floor.js';
import { HEROES } from '../game/src/crew.js';
import { blackbox } from '../game/src/blackbox.js';
import { variantOf } from '../game/src/mobs.js';
import { rules } from '../game/src/respawn.js';
import { fullFingerprint } from './lib/fingerprint.mjs';
import { liveFloor } from './lib/sim.mjs';
import * as CV from '../game/src/convoy.js';
import { existsSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));
const none = { held: () => false, pressed: () => false };
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL', msg); } };

blackbox.setLevel(5);
const T = new Tower({ seed: 777, height: 25, templates, handFloors, crew: ['deuce', 'kaboom', 'mags', 'whisper'] });
const c = T.crew[0];
T.sendOut(c.id);
const play = (n, fn) => {
  T.reachFloor(n);
  const fd = T.fd(n);
  const f = new Floor(fd, T.delta(n), { seed: T.seed, lifeNo: T.lifeNo, crew: c, heroDef: HEROES[c.hero], map: T.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: T, kit: { heart: true } });
  fn(f, fd);
  for (let i = 0; i < 30; i++) f.update(none);
  f.captureDelta(); T.syncSeen();
  return f;
};
const P = T.gen.placements;
// a floor with every kind of change
play(6, (f, fd) => {
  for (const z of f.zombies.slice(0, 2)) f.killZombie(z, 'shot');           // dead
  f.wake(f.zombies[0], 'test'); f.zombies[0].x += 9;                           // woken, moved
  const d = f.doors.find((q) => q.kind === 'door'); f.kickDoor(d, 1);          // doors
  if (f.loot[0]) f.doUse({ k: 'loot', l: f.loot[0] });                         // loot
  if (f.turrets[0]) f.turretOff(f.turrets[0]);
  f.map.heard[fd.doors[0].id] = [2, 1];                                        // heard
  f.dropItem({ kind: 'heavy', type: 'rocket', ammo: 2 }, f.hero.x);            // items
  f.revealRoom(3); f.revealRoom(4);                                            // seen, known, peek
  f.d.siegeAttempt = 1;
  if (f.drums[0]) f.lightDrum(f.drums[0], 0, 0);                               // drums, scorch
  if (f.drums[1]) f.rollDrum(f.drums[1], 140);                                 // drumAt: a kicked drum, rolled and tipped
  f.d.breaches.push('2@400');
});
play(P.robotLab, (f) => { if (f.bays[0]) { c.keys.push('keycard'); f.doUse({ k: 'bay', b: f.bays[0] }); } });
const rescue = P.rescues.find((n) => n > 2);
play(rescue, (f) => { const v = f.survivors[0]; if (v) f.rescue(v); f.d.lockdownsOpen.push('x'); f.d.switches.push('sw'); });
play(11, (f) => { if (f.tanks[0]) f.burstTank(f.tanks[0]); if (f.turrets[0]) f.turretOff(f.turrets[0]); f.d.setPiece = 'done'; });
play(8, (f) => { f.d.drift.push({ id: 'drift-1-8', type: 'runner', roomId: 2, x: 500, dead: false, seen: true, src: 'drift' }); });
// ---- the Arsenal: a melee weapon's charges (kills) used, swapped to the own gun,
// then a ride up to the Roof keeps it; the next one out dies carrying a legendary
{
  const f = play(7, (fl) => {
    fl.giveFound('fire-axe', 8);
    const z = fl.zombies.find((q) => q.vent === null);
    if (z) { fl.hero.x = z.x - 16; fl.hero.face = 1; fl.hero.state = 'normal'; z.asleep = false; z.aware = true; }
    for (let i = 0; i < 20; i++) fl.update({ held: (a) => a === 'fire', pressed: (a) => a === 'fire' && i === 0 });
    fl.swapWeapon();
  });
  check(c.heavy && c.heavy.type === 'fire-axe' && c.heavy.ammo === 7 && c.hand === 'own', `melee charges: axe ${JSON.stringify(c.heavy)} hand ${c.hand}`);
  void f;
}
const axe = { ...c.heavy }, hand = c.hand;
T.out.floor = 7; T.backOnRoof();                                              // a ride up: kept, not a new life
{
  const s0 = JSON.parse(JSON.stringify(T.serialise()));
  const Tr = Tower.restore(s0, templates, handFloors);
  const cr = Tr.crewById(c.id);
  check(JSON.stringify(cr.heavy) === JSON.stringify(axe) && cr.hand === hand && cr.aliveOnRoof, 'the axe (7 charges, own gun up) rode up and round-tripped');
}
T.sendOut(c.id);
c.keys.push('vaultKey'); c.heavy = { type: 'one-liner', ammo: 1 }; c.hand = 'found';
T.death({ floor: 8, roomId: 2, x: 480, killer: 'Runner' });                   // deaths, risen with keys + a legendary
// the new zombies' fields are filled on the Tall tower below (a Short tower has none of them)
const MOB_FIELDS = ['boss', 'swarmDone', 'mobLoot'];
const fields = Object.keys(emptyDelta()).filter((k) => !MOB_FIELDS.includes(k));
const s1 = JSON.parse(JSON.stringify(T.serialise()));
const used = new Set();
for (const d of Object.values(s1.floors)) for (const k of fields) { const v = d[k]; if (v && (typeof v !== 'object' || Object.keys(v).length) && !(Array.isArray(v) && !v.length)) used.add(k); }
for (const k of fields) check(used.has(k), `delta field "${k}" never filled by the test`);
const T2 = Tower.restore(s1, templates, handFloors);
const s2 = JSON.parse(JSON.stringify(T2.serialise()));
check(JSON.stringify(s1) === JSON.stringify(s2), 'save -> restore -> save differs');
// and a floor rebuilt from the restored deltas sees the same things
T2.sendOut(T2.crew[1].id);
for (const n of [6, 8, 11]) {
  const mk = (TT) => new Floor(TT.fd(n), TT.delta(n), { seed: TT.seed, lifeNo: 9, crew: TT.crew[1], heroDef: HEROES[TT.crew[1].hero], map: TT.mapOf(n), entryX: TT.fd(n).arrivalX, entryKind: 'stairs', god: true, tower: TT });
  const a = mk(T), b = mk(T2);
  const sig = (f) => JSON.stringify({ z: f.zombies.map((z) => [z.id, Math.round(z.x), z.asleep]), d: f.doors.map((q) => q.state), l: f.loot.length, i: f.items.map((q) => q.id), t: f.turrets.map((q) => q.on), k: f.tanks.map((q) => q.burst), seen: [...f.map.seen].sort(), known: [...f.map.known].sort(), peek: [...f.map.peek].sort(), sp: f.siege && f.siege.state });
  check(sig(a) === sig(b), `floor ${n} rebuilt differently after restore`);
}
// the risen body carries the One-Liner; putting it down drops it with full ammo
{
  const rz = T2.delta(8).risen.find((q) => q.crewId === c.id);
  check(rz && rz.heavy && rz.heavy.type === 'one-liner' && rz.heavy.ammo === 1, 'risen body carries the legendary after a restore');
  const f = new Floor(T2.fd(8), T2.delta(8), { seed: T2.seed, lifeNo: 9, crew: T2.crew[1], heroDef: HEROES[T2.crew[1].hero], map: T2.mapOf(8), entryX: T2.fd(8).arrivalX, entryKind: 'stairs', god: true, tower: T2 });
  const z = f.zombies.find((q) => q.risenOf);
  if (z) f.killZombie(z, 'shot');
  check(f.items.some((q) => q.kind === 'heavy' && q.type === 'one-liner' && q.ammo === 1), 'the risen body dropped the One-Liner');
}
// the Gun Rack lives on the slot: rack and rackNew survive a save; a slot from
// before the Arsenal (no rack fields, a flamethrower carried) still loads
{
  const slot = { unlocks: { weapons: [], crew: [], sensor: 1, overload: 0, kit: {} }, found: {}, supplies: 3, rack: ['crossbow', 'one-liner'], rackNew: ['one-liner'], tower: s1 };
  const back = JSON.parse(JSON.stringify(slot));
  check(JSON.stringify(back.rack) === '["crossbow","one-liner"]' && back.rackNew[0] === 'one-liner', 'Gun Rack fields round-trip in the slot');
  const old = JSON.parse(JSON.stringify(s1));
  for (const cc of old.crew) { delete cc.hand; if (cc.id === T.crew[2].id) cc.heavy = { type: 'flamethrower', ammo: 2.5 }; }
  for (const d of Object.values(old.floors)) d.items = (d.items || []).map((q) => (q.kind === 'heavy' ? { ...q, type: 'rocket' } : q));
  let To = null;
  try { To = Tower.restore(old, templates, handFloors); } catch (e) { check(false, `an old save throws: ${e.message}`); }
  if (To) {
    const co = To.crewById(T.crew[2].id);
    To.sendOut(co.id);
    const f = new Floor(To.fd(6), To.delta(6), { seed: To.seed, lifeNo: To.lifeNo, crew: co, heroDef: HEROES[co.hero], map: To.mapOf(6), entryX: To.fd(6).arrivalX, entryKind: 'stairs', god: true, tower: To });
    check(f.found() && f.found().type === 'flamethrower', 'an old save: a carried flamethrower is in hand (no hand field)');
    for (let i = 0; i < 12; i++) f.update({ held: (a) => a === 'fire', pressed: () => false });
    check(co.heavy && co.heavy.ammo < 2.5, 'an old save: the flamethrower fires');
    try { JSON.stringify(To.serialise()); } catch (e) { check(false, `an old save won't save again: ${e.message}`); }
  }
}
// ---- the new zombies: a Tall tower (mobs 1) with a hurt boss, a burst swarm and a
// variant's drop round-trips; mid-boss adds are never saved; an old Tall save
// (no mobs field) loads as mobs 0: the tower from before them, no bosses
{
  const TT = new Tower({ seed: 1 * 7919 + 50, height: 50, templates, handFloors, crew: ['deuce', 'mags', 'whisper'] });
  check(TT.mobs === 1, 'a new Tall tower is mobs 1');
  const ct = TT.crew[0]; TT.sendOut(ct.id);
  const live = (n) => { TT.reachFloor(n); const fd = TT.fd(n); return new Floor(fd, TT.delta(n), { seed: TT.seed, lifeNo: TT.lifeNo, crew: ct, heroDef: HEROES[ct.hero], map: TT.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: TT }); };
  const bossN = TT.gen.floors.find((fd) => fd && fd.boss).n;
  let hpLeft = null;
  {
    const f = live(bossN);
    const ar = f.fd.rooms[f.fd.boss.room];
    f.hero.x = (ar.x0 + ar.x1) / 2 + 40; f.hero.lastRoom = -1;
    for (let i = 0; i < 10; i++) f.update(none);
    check(f.arena.state === 'on', 'the arena sealed on entry');
    f.damageZombie(f.bossZ, 9, 1, false); f.spawnAdd('shambler', ar.x0 + 20, 90, 1);
    hpLeft = f.bossZ.hp;
    f.captureDelta(); TT.syncSeen();
    check(f.doors.filter((d) => d.rooms.includes(ar.i)).every((d) => TT.delta(bossN).doors[d.id] !== 'closed'), 'a sealed arena door is saved as it was before the seal');
  }
  const swN = TT.gen.floors.find((fd) => fd && fd.swarm && fd.n !== bossN)?.n;
  if (swN) { const f = live(swN); f.burstSwarm(f.swarm); f.captureDelta(); }
  check(!!swN, 'a swarm grate on the Tall tower');
  // a caterer (zone 1, Tall and up) drops a snack
  let vdN = null;
  for (let n = 3; n <= 10 && vdN === null; n++) { const fd = TT.fd(n); if (fd.zombies.some((q) => variantOf(q.id, q.type, fd.zone, q.party) === 'caterer')) vdN = n; }
  if (vdN) { const f = live(vdN); const z = f.zombies.find((q) => q.variant === 'caterer'); f.killZombie(z, 'shot'); f.captureDelta(); check(TT.delta(vdN).mobLoot.length === 1, 'a caterer dropped a snack (mobLoot)'); }
  TT.syncSeen();
  const a1 = JSON.parse(JSON.stringify(TT.serialise()));
  check(a1.mobs === 1 && a1.floors[bossN].boss && Math.abs(a1.floors[bossN].boss.hp - hpLeft) < 1e-6 && !a1.floors[bossN].boss.dead, `the boss delta saved (${JSON.stringify(a1.floors[bossN].boss)})`);
  check(!JSON.stringify(a1).includes('-boss-a'), 'no boss adds in the save');
  for (const k of MOB_FIELDS) check(Object.values(a1.floors).some((d) => d[k] && (!Array.isArray(d[k]) || d[k].length)), `delta field "${k}" never filled by the test`);
  const TT2 = Tower.restore(a1, templates, handFloors);
  const a2 = JSON.parse(JSON.stringify(TT2.serialise()));
  check(JSON.stringify(a1) === JSON.stringify(a2), 'Tall (mobs) save -> restore -> save differs');
  const c2 = TT2.crewById(ct.id);
  const g = new Floor(TT2.fd(bossN), TT2.delta(bossN), { seed: TT2.seed, lifeNo: TT2.lifeNo, crew: c2, heroDef: HEROES[c2.hero], map: TT2.mapOf(bossN), entryX: TT2.fd(bossN).arrivalX, entryKind: 'stairs', god: true, tower: TT2 });
  check(g.bossZ && Math.abs(g.bossZ.hp - hpLeft) < 1e-6 && !g.zombies.some((q) => q.add) && g.arena.state === 'idle' && !g.doors.some((d) => d.sealed), 'restored: the boss keeps its damage, no adds, the arena waits unsealed');
  if (swN) { const h = new Floor(TT2.fd(swN), TT2.delta(swN), { seed: TT2.seed, lifeNo: TT2.lifeNo, crew: c2, heroDef: HEROES[c2.hero], map: TT2.mapOf(swN), entryX: TT2.fd(swN).arrivalX, entryKind: 'stairs', god: true, tower: TT2 }); check(!h.swarm && h.zombies.filter((q) => q.type === 'swarm').length === 5, 'restored: the swarm stays burst, its 5 crawlers saved'); }
  // a Tall save from before the bosses' drops differed (no drops field): the same rewards as then
  {
    const od = JSON.parse(JSON.stringify(a1)); delete od.drops; delete od.arms;
    const Td = Tower.restore(od, templates, handFloors);
    const then = generateTower({ seed: TT.seed, height: 50, templates, handFloors, firstTower: false, mobs: 1, drops: 0 });
    const rw = (g) => g.floors.filter((fd) => fd && fd.boss).map((fd) => fd.boss.reward).join(',');
    check(Td.drops === 0 && rw(Td.gen) === rw(then) && fullFingerprint(Td.gen) === fullFingerprint(then), 'an old Tall save keeps its bosses\' old drops');
    check(TT.drops === 1 && new Set(rw(TT.gen).split(',')).size === TT.gen.floors.filter((fd) => fd && fd.boss).length, 'a new Tall tower: each boss drops a different weapon');
  }
  // an old Tall save: written before the new zombies (no mobs, no boss fields)
  const old = JSON.parse(JSON.stringify(a1));
  delete old.mobs; delete old.arms;
  for (const d of Object.values(old.floors)) { delete d.boss; delete d.swarmDone; delete d.mobLoot; }
  let To = null;
  try { To = Tower.restore(old, templates, handFloors); } catch (e) { check(false, `an old Tall save throws: ${e.message}`); }
  if (To) {
    check(To.mobs === 0 && !To.gen.floors.some((fd) => fd && (fd.boss || fd.swarm || fd.zombies.some((q) => q.elite || ['riot', 'mascot', 'exec', 'janitor'].includes(q.type)))), 'an old Tall save is mobs 0: no bosses, swarms, elites or new kinds');
    const bf = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pre-mobs-fingerprints.json');
    if (existsSync(bf)) check(fullFingerprint(To.gen) === JSON.parse(readFileSync(bf, 'utf8')).towers['50:1'], 'an old Tall save rebuilds exactly the tower from before the new zombies');
    try { JSON.stringify(To.serialise()); } catch (e) { check(false, `an old Tall save won't save again: ${e.message}`); }
    check(JSON.parse(JSON.stringify(To.serialise())).mobs === 0, 'an old save stays mobs 0 when saved again');
  }
}
// ---- the way back (respawns): Save and quit mid-re-walk keeps the same crowd
// and never restocks twice; fractional supplies survive; an old save mid-life
// refills nothing under the survivor; a toggle change mid-tower takes effect
// on the next floors reached and is stored in their records
{
  const R0 = { ...rules };
  Object.assign(rules, { on: true, restock: 'half', keepDeep: true });
  const R = new Tower({ seed: 555, height: 25, templates, handFloors, crew: ['deuce', 'mags', 'whisper', 'kaboom'] });
  const cr = R.crew[0]; R.sendOut(cr.id);
  const live = (TT, n, cc) => { TT.reachFloor(n); const fd = TT.fd(n); return new Floor(fd, TT.delta(n), { seed: TT.seed, lifeNo: TT.lifeNo, crew: cc, heroDef: HEROES[cc.hero], map: TT.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: TT }); };
  // life 1: floors 1-9 seen, swept and looted by real floor play; dies on 9
  for (let n = 1; n <= 9; n++) {
    const f = live(R, n, cr);
    f.rooms.forEach((r) => f.revealRoom(r.i, 'instant', true));
    for (const z of f.zombies.slice()) if (!z.boss) { z.hp = 0; f.killZombie(z, 'shot'); }
    for (const l of f.loot.slice()) if (l.kind === 'crate') f.doUse({ k: 'loot', l });
    if (f.request?.t === 'supplies') { R.out.supplies += f.request.amount; f.request = null; }
    f.captureDelta(); R.syncSeen();
  }
  const carried = R.out.supplies;
  check(carried > 0, `kill pay credited (${carried})`);
  R.powerLanding(5); R.landingsPowered = [5];
  R.death({ floor: 9, roomId: 1, x: 300, killer: 'Runner' });
  const c2 = R.crew[1]; R.sendOut(c2.id);
  // life 2 rides to 5 and re-walks 5-7: floor 7 refilled, half a crowd fought
  for (const n of [5, 6]) { const f = live(R, n, c2); f.captureDelta(); }
  const f7 = live(R, 7, c2);
  const rs7 = R.floors[7].respawn;
  check(rs7 && rs7.life === R.lifeNo && rs7.restock === 'half' && rs7.on && rs7.keepDeep, `floor 7 refilled for life ${R.lifeNo} with the toggles stored (${JSON.stringify(rs7 && { life: rs7.life, restock: rs7.restock })})`);
  check(!R.floors[9].respawn, 'the death floor (and deepest) 9 is not refilled');
  const rz = f7.zombies.filter((z) => z.rsOf);
  check(rz.length > 0, `floor 7's crowd is on the floor (${rz.length})`);
  const before = R.out.supplies;
  if (rz[0]) { rz[0].hp = 0; f7.killZombie(rz[0], 'shot'); }
  check(Math.abs(R.out.supplies - before - 0.5) < 1e-9 || R.out.supplies - before >= 3.5, `a respawned kill pays 1/2 (${R.out.supplies - before})`);
  if (rz[1]) { f7.wake(rz[1], 'test'); rz[1].x += 12; }
  const rl = f7.loot.find((l) => l.restock);
  if (rl) f7.doUse({ k: 'loot', l: rl });
  f7.captureDelta(); R.syncSeen();
  R.out.supplies += 0.125; // a fraction to carry through the save
  // Save and quit mid-re-walk
  const q1s = JSON.stringify(R.serialise()), q1 = JSON.parse(q1s);
  const Rq = Tower.restore(q1, templates, handFloors);
  { const q2 = JSON.parse(JSON.stringify(Rq.serialise())); const A = JSON.stringify(q1), B = JSON.stringify(q2); let i = 0; while (i < A.length && A[i] === B[i]) i++; check(A === B, `respawn save -> restore -> save differs at ${A.slice(Math.max(0, i - 120), i + 60)} vs ${B.slice(Math.max(0, i - 120), i + 60)}`); }
  check(Rq.out.supplies === R.out.supplies && Rq.out.supplies % 1 !== 0, `fractional supplies survive the save (${Rq.out.supplies})`);
  const cq = Rq.crewById(c2.id);
  const g7 = live(Rq, 7, cq); // the resume: back on floor 7's arrival stairs
  check(JSON.stringify(Rq.floors[7].respawn.rooms) === JSON.stringify(rs7.rooms) && Rq.floors[7].respawn.life === rs7.life, 'resume: the same refill record, not a new one');
  const sigZ = (f) => JSON.stringify(f.zombies.filter((z) => z.rsOf).map((z) => [z.id, z.type, z.asleep]).sort());
  const f7b = new Floor(R.fd(7), R.delta(7), { seed: R.seed, lifeNo: R.lifeNo, crew: c2, heroDef: HEROES[c2.hero], map: R.mapOf(7), entryX: R.fd(7).arrivalX, entryKind: 'stairs', god: true, tower: R });
  check(sigZ(g7) === sigZ(f7b) && (!rz[0] || !g7.zombies.some((z) => z.id === rz[0].id)), 'resume: the same crowd (the one put down stays down)');
  check(!rl || !g7.loot.some((l) => l.id === rl.id), 'resume: the restocked crate taken stays taken (no second restock)');
  check(g7.loot.filter((l) => l.restock).length === f7b.loot.filter((l) => l.restock).length, 'resume: restocked crates as they were');
  // a toggle change mid-tower: Restock Full, Respawns off for floor 8 (deepest-1)
  rules.on = false;
  live(Rq, 8, cq);
  check(!Rq.floors[8].respawn, 'Respawns turned off mid-tower: floor 8 not refilled');
  check(!Rq.floors[8].drift.length, 'Respawns off: no drift-ins');
  rules.on = true; rules.restock = 'full';
  Rq.death({ floor: 8, roomId: 1, x: 300, killer: 'Runner' });
  const c3 = Rq.crew[2]; Rq.sendOut(c3.id);
  for (const n of [5, 6, 7]) live(Rq, n, c3);
  const rr = Object.values(Rq.floors).map((d) => d.respawn).filter((x) => x && x.life === Rq.lifeNo);
  check(rr.length > 0 && rr.every((x) => x.restock === 'full'), `the next life's refills use Restock Full (${rr.map((x) => x.restock)})`);
  const f7c = live(Rq, 7, c3);
  check(f7c.loot.filter((l) => l.restock).every((l) => l.amount === Rq.fd(7).loot.find((o) => o.id === l.id).amount), 'Restock Full: crates as new');
  // an old save mid-life: no respawn fields; the floors from the start to where they are count as done
  const old = JSON.parse(q1s);
  delete old.spare; delete old.respawnV; delete old.out.reached; delete old.out.start;
  for (const d of Object.values(old.floors)) delete d.respawn;
  const Ro = Tower.restore(old, templates, handFloors);
  check(JSON.stringify(Ro.out.reached) === JSON.stringify([1, 2, 3, 4, 5, 6, 7]), `an old save mid-life: floors 1-${old.out.floor} done (${Ro.out.reached})`);
  for (const n of [7, 6, 5]) live(Ro, n, Ro.crewById(c2.id));
  check(!Object.values(Ro.floors).some((d) => d.respawn), 'an old save mid-life: nothing refills under the survivor');
  try { JSON.stringify(Ro.serialise()); } catch (e) { check(false, `an old save won't save again: ${e.message}`); }
  Object.assign(rules, R0);
  console.log(`PASS (the way back): Save and quit mid-re-walk (floor 7, life ${R.lifeNo}): same crowd, the one killed stays dead, no second restock; ${JSON.parse(q1s).out.supplies} supplies carried (fractions kept); Respawns off mid-tower: floor 8 untouched, no drift-ins; Restock Full stored and used by the next life; an old save mid-life marks floors 1-7 done.`);
}
// named newcomers: an old save's duplicates ("Mags II") load as newcomers, name and look from their id;
// a new save round-trips a newcomer's name, persona and look
{
  const fx = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'old-save-duplicates.json'), 'utf8'));
  const To = Tower.restore(JSON.parse(JSON.stringify(fx.tower)), templates, handFloors);
  const names = To.crew.map((c) => c.name);
  check(!names.some((n) => / I+$/.test(n)), `old save: no "II" names left (${names})`);
  check(To.crew[1].name === 'Mags' && !To.crew[1].persona, 'old save: the first Mags is still Mags');
  const dups = [To.crew[2], To.crew[4]];
  check(dups.every((c) => c.hero === 'mags' && c.persona && c.look >= 1), `old save: Mags II and III are newcomers with a persona and a look (${dups.map((c) => `${c.name}/${c.persona}/${c.look}`)})`);
  check(new Set(names).size === names.length, 'old save: every name in the crew differs');
  check(dups[0].look !== dups[1].look, 'old save: the two Mags-type newcomers wear different looks');
  const risen = To.floors[2].risen[0];
  check(risen && risen.name === dups[1].name && risen.look === dups[1].look, `old save: the risen body is named and coloured as the newcomer (${risen && risen.name})`);
  check(To.lastSummary.name === dups[1].name, `old save: the radio's last report names the newcomer (${To.lastSummary.name})`);
  // the same old save loads the same way every time
  const To2 = Tower.restore(JSON.parse(JSON.stringify(fx.tower)), templates, handFloors);
  check(JSON.stringify(To2.crew) === JSON.stringify(To.crew), 'old save: loads to the same newcomers twice');
  // a new save keeps them
  const s = JSON.stringify(To.serialise());
  const Tn = Tower.restore(JSON.parse(s), templates, handFloors);
  check(JSON.stringify(Tn.serialise()) === s, 'a save with newcomers round-trips exactly');
  check(Tn.crew.map((c) => `${c.name}|${c.persona || ''}|${c.look || 0}`).join() === To.crew.map((c) => `${c.name}|${c.persona || ''}|${c.look || 0}`).join(), 'newcomers keep name, persona and look through a save');
  console.log(`PASS (newcomers): an old save's ${fx.tower.crew.filter((c) => / I+$/.test(c.name)).map((c) => c.name).join(' and ')} load as ${dups.map((c) => `${c.name} (look ${c.look})`).join(' and ')}; their risen body and the radio report follow; a new save round-trips name, persona and look.`);
}
// ---- the getaway: parts carried, on a risen body, dropped and banked, the knowledge
// levels, a used radio and Kilowatt's flags all round-trip; a floor rebuilt from the
// save has the same parts lying on it; a save without the `parts` flag loads with
// no parts and no radios, rebuilds the tower from before the change, and wins on
// foot with the crew counted
{
  const G = new Tower({ seed: 1 * 7919 + 50, height: 50, templates, handFloors, crew: ['deuce', 'mags', 'whisper', 'kaboom'] });
  check(G.parts === 1 && G.gen.parts.length === 5 && G.gen.radios.length === 3, 'a new Tall tower has the parts flag, 5 parts and 3 radios');
  const [p0, p1, p2, p3, p4] = G.gen.parts.map((p) => p.id);
  const slot = { convoy: CV.newSlotConvoy() };
  const g0 = G.crew[0]; G.sendOut(g0.id);
  const live = (TT, n, cc) => { TT.reachFloor(n); const fd = TT.fd(n); return new Floor(fd, TT.delta(n), { seed: TT.seed, lifeNo: TT.lifeNo, crew: cc, heroDef: HEROES[cc.hero], map: TT.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: TT }); };
  // banked: p0 goes down the hatch on floor 5 (walked into the landing room)
  g0.parts.push(p0); CV.moved(G);
  { const f = live(G, 5, g0); const lr = f.landingRoom; f.hero.x = (lr.x0 + lr.x1) / 2; f.update(none); f.captureDelta(); }
  check(G.convoy.banked.includes(p0) && !g0.parts.length, 'p0 stowed at the landing');
  G.powerLanding(5); CV.playLine(G, slot, { t: 'fuse' }); CV.commitReveal(G, slot);
  // risen-held: g0 dies carrying p1
  g0.parts.push(p1); CV.moved(G);
  G.death({ floor: 7, roomId: 2, x: G.fd(7).rooms[2].x0 + 40, killer: 'Runner' });
  CV.roofLine(G, slot); // the board opens (boardShown)
  // dropped: g1 dies by Overload carrying p2
  const g1 = G.crew[1]; G.sendOut(g1.id); g1.parts.push(p2); CV.moved(G);
  G.death({ floor: 8, roomId: 1, x: G.fd(8).rooms[1].x0 + 30, killer: 'Overload', overload: true });
  // carried: g2 holds p3, has tuned a radio in (p4 pointed: level 2), and has had the last call
  const g2 = G.crew[2]; G.sendOut(g2.id); g2.parts.push(p3); CV.moved(G);
  const tip = CV.tuneIn(G, G.gen.radios[0].id, G.gen.radios[0].n);
  CV.playLine(G, slot, { t: 'tune', res: tip });
  CV.playLine(G, slot, { t: 'lastCall' });
  G.reachFloor(9); G.out.floor = 9;
  const where = (TT) => JSON.stringify(TT.gen.parts.map((p) => CV.whereIs(TT, p.id)));
  const w0 = JSON.parse(where(G)).map((w) => w.at).join();
  check(w0 === 'banked,risen,dropped,carried,spot', `one part in each place (${w0})`);
  check(CV.levelOf(G, p1) === 3 && CV.levelOf(G, p2) === 3 && (tip.part ? CV.levelOf(G, tip.part) >= 2 : G.tipsOnMap(tip.n).some((q) => q.id === tip.id)), 'knowledge levels set by the deaths and the radio');
  const cvs = G.convoy;
  check(cvs.revealed && cvs.boardShown && cvs.lastCall && cvs.lastLine && cvs.radiosUsed.length === 1, `Kilowatt's flags are set (${JSON.stringify({ r: cvs.revealed, b: cvs.boardShown, l: cvs.lastCall, ll: cvs.lastLine })})`);
  const v1 = JSON.stringify(G.serialise()), j1 = JSON.parse(v1);
  check(j1.parts === 1 && j1.convoy && j1.convoy.banked.length === 1 && Object.keys(j1.convoy.known).length >= 3 && j1.crew.find((c) => c.id === g2.id).parts[0] === p3 && j1.floors[7].risen[0].parts[0] === p1 && j1.floors[8].items.some((q) => q.kind === 'part' && q.id === p2), 'the save holds the flag, the convoy, c.parts, risen.parts and the dropped item');
  const G2 = Tower.restore(j1, templates, handFloors);
  const v2 = JSON.stringify(G2.serialise());
  { let i = 0; while (i < v1.length && v1[i] === v2[i]) i++; check(v1 === v2, `getaway save -> restore -> save differs at ${v1.slice(Math.max(0, i - 100), i + 60)} vs ${v2.slice(Math.max(0, i - 100), i + 60)}`); }
  check(where(G2) === where(G) && JSON.stringify(G2.gen.parts) === JSON.stringify(G.gen.parts) && JSON.stringify(G2.gen.radios) === JSON.stringify(G.gen.radios), 'restored: the same parts in the same places');
  for (const k of ['revealed', 'boardShown', 'lastCall', 'lastLine']) check(G2.convoy[k] === G.convoy[k], `convoy.${k} round-trips`);
  check(JSON.stringify(G2.convoy.known) === JSON.stringify(G.convoy.known) && JSON.stringify(G2.convoy.radiosUsed) === JSON.stringify(G.convoy.radiosUsed), 'knowledge levels and used radios round-trip');
  // the floors rebuilt from the save: the dropped part lies there, the body carries its part, the radio is spent
  {
    const c = G2.crewById(g2.id);
    const f8 = live(G2, 8, c);
    check(f8.parts.some((q) => q.id === p2 && q.dropped) && !f8.items.some((q) => q.kind === 'part'), 'restored: the dropped part lies on floor 8');
    const f7 = live(G2, 7, c), z = f7.zombies.find((q) => q.risenOf);
    check(z && z.risenOf.parts.includes(p1), 'restored: the risen body carries its part');
    f7.killZombie(z, 'shot');
    check(f7.parts.some((q) => q.id === p1 && q.dropped) && CV.whereIs(G2, p1).at === 'dropped', 'restored: killing it drops the part');
    const fr = live(G2, G.gen.radios[0].n, c);
    check(fr.radios[0].used, 'restored: the radio is spent');
  }
  // the slot's convoy survives the save
  { const res = CV.recordWin(G, slot); const back = JSON.parse(JSON.stringify(slot)); check(back.convoy.saved === res.people && back.convoy.best.tall.people === res.people && back.convoy.met === true, 'the slot\'s convoy totals round-trip'); }
  // a save from before the getaway: no flag, no convoy, no c.parts
  const old = JSON.parse(v1);
  delete old.parts; delete old.convoy;
  for (const c of old.crew) delete c.parts;
  for (const d of Object.values(old.floors)) { d.items = d.items.filter((q) => q.kind !== 'part'); for (const r of d.risen) delete r.parts; }
  let Go = null;
  try { Go = Tower.restore(old, templates, handFloors); } catch (e) { check(false, `a save from before the getaway throws: ${e.message}`); }
  if (Go) {
    check(Go.parts === 0 && !Go.gen.parts.length && !Go.gen.radios.length, 'a save without the parts flag: no parts, no radios');
    check(fullFingerprint(Go.gen) === fullFingerprint(G.gen), 'its tower rebuilds floor for floor as before');
    const c = Go.crewById(g2.id);
    const f = live(Go, 9, c);
    check(!f.parts.length && !f.radios.length && !f.hatch && f.exitLabel() === 'Revolving doors' && f.hudInfo().parts === 0, 'an old tower\'s floors: no parts, radios or hatch; the doors read as before');
    check(CV.shortText(Go, c) === null && CV.playLine(Go, { convoy: CV.newSlotConvoy() }, { t: 'fuse' }) === null, 'an old tower: nothing short, no reveal');
    const so = { convoy: CV.newSlotConvoy() }, res = CV.recordWin(Go, so);
    check(res.people === Go.alive().length && res.vehicles === 0 && res.line === 'end-foot-first' && so.convoy.saved === Go.alive().length, `an old tower wins on foot with the crew counted (${JSON.stringify(res)})`);
    const again = JSON.parse(JSON.stringify(Go.serialise()));
    check(again.parts === 0 && !again.crew.some((q) => q.parts), 'an old save stays without parts when saved again');
  }
  console.log(`PASS (the getaway): parts banked, on a risen body, dropped, carried and at their spot (${w0}), knowledge levels, a used radio, revealed / boardShown / lastCall / lastLine round-trip; floors rebuilt from the save hold the same parts; a save without the parts flag loads with none, the same tower, and wins on foot with the crew counted.`);
}
// a second round trip after a restore (the reported bug: saving after a reload)
const T3 = Tower.restore(s2, templates, handFloors);
T3.mapOf(6);
try { JSON.stringify(T3.serialise()); } catch (e) { check(false, `save after reload throws: ${e.message}`); }
console.log(`save is ${JSON.stringify(s1).length} bytes; delta fields covered: ${[...used].length}/${fields.length}`);
// ---- issue #11: a save from before the snack pass (towergen without it) loads on this build: every loot
// id it took still names the same kind of thing (or nothing), nothing it took shows again, and the
// snacks it never saw are there to find
{
  let taken = 0, same = 0, gone = 0, wrong = 0, back = 0, towers = 0;
  for (const [seed, H] of [[555, 25], [777, 25], [4242, 50], [9100, 100], [31337, 25]]) {
    globalThis.__noSnackPass = true;
    const To = new Tower({ seed, height: H, templates, handFloors, crew: ['deuce', 'mags', 'whisper'] });
    const co = To.crew[0]; To.sendOut(co.id);
    const kinds = {};
    for (let n = 1; n <= Math.min(H - 1, 30); n++) {
      To.reachFloor(n);
      const fd = To.fd(n);
      const f = new Floor(fd, To.delta(n), { seed: To.seed, lifeNo: To.lifeNo, crew: co, heroDef: HEROES[co.hero], map: To.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: To, kit: {} });
      for (const l of f.loot.slice()) { if (n % 2) { kinds[l.id] = l.kind; f.doUse({ k: 'loot', l }); taken++; } }
      f.captureDelta();
    }
    const s0 = JSON.parse(JSON.stringify(To.serialise()));
    globalThis.__noSnackPass = false;
    const Tn = Tower.restore(s0, templates, handFloors);
    for (let n = 1; n <= Math.min(H - 1, 30); n++) {
      const fd = Tn.fd(n);
      for (const id of Tn.delta(n).loot) {
        const l = fd.loot.find((q) => q.id === id);
        if (!l) gone++; else if (l.kind === kinds[id]) same++; else wrong++;
      }
      const cr = Tn.crewById(Tn.out.crewId);
      const g = new Floor(fd, Tn.delta(n), { seed: Tn.seed, lifeNo: Tn.lifeNo, crew: cr, heroDef: HEROES[cr.hero], map: Tn.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: Tn, kit: {} });
      back += g.loot.filter((l) => kinds[l.id] && !l.restock).length;
    }
    towers++;
  }
  globalThis.__noSnackPass = false;
  check(wrong === 0, `old save: ${wrong} taken loot ids now name another kind of thing`);
  check(back === 0, `old save: ${back} taken things show again`);
  console.log(`issue #11, saves from before the snack pass: ${towers} towers, ${taken} things taken; on this build ${same} ids still name the same kind, ${gone} snacks the pass removed, 0 name another kind, ${back} come back`);
}
// ---- issue #6: an old save holding a leaf blower (carried, lying on a floor, on a risen body) loads with nail guns
{
  const Tl = new Tower({ seed: 4321, height: 25, templates, handFloors, crew: ['deuce', 'mags', 'whisper'] });
  Tl.sendOut(Tl.crew[0].id); Tl.reachFloor(3);
  const s0 = JSON.parse(JSON.stringify(Tl.serialise()));
  s0.crew[0].heavy = { type: 'leaf-blower', ammo: 2.5 };
  s0.floors[3] = { ...(s0.floors[3] || {}), items: [{ id: '3-it0-1', kind: 'heavy', type: 'leaf-blower', ammo: 4, roomId: 1, x: 300 }], risen: [{ id: 'risen-c9', crewId: 'c9', hero: 'mags', name: 'Mags', roomId: 2, x: 500, keys: [], heavy: { type: 'leaf-blower', ammo: 1 }, dead: false, seen: false }] };
  const Tr = Tower.restore(s0, templates, handFloors);
  check(Tr.crew[0].heavy.type === 'nail-gun' && Tr.crew[0].heavy.ammo === 30, `old save: carried leaf blower -> ${JSON.stringify(Tr.crew[0].heavy)}`);
  check(Tr.floors[3].items[0].type === 'nail-gun' && Tr.floors[3].risen[0].heavy.type === 'nail-gun', 'old save: a lying leaf blower and a risen body\'s are nail guns');
  console.log('issue #6: an old save\'s leaf blowers (carried, on the floor, on a risen body) load as full nail guns');
}
// ---- issue #21: towers already being played keep the weapons they have. Saves written by the build
// before it (tools/fixtures/pre-variety-weapons.json) load on this one with the same weapon at the same
// spot on every floor (bonus rolls not made yet too), stay that way when saved again, and a new tower
// of the same seed has no repeats
{
  const fx = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pre-variety-weapons.json'), 'utf8'));
  const seeArms = (T) => { const out = []; for (let n = 1; n <= T.height; n++) { const f = liveFloor(T, n); out.push([f.items.filter((q) => q.kind === 'heavy').map((q) => `${q.type}@${q.x}`), f.lockers.map((q) => q.heavy || null), f.survivors.map((q) => q.weapon || null), f.siege?.reward || null, f.fd.boss?.reward || null]); } return out; };
  let floors = 0, changed = 0;
  for (const { save, weapons } of fx.saves) {
    check(!('arms' in save), 'the fixture save is from before the arms flag');
    const To = Tower.restore(JSON.parse(JSON.stringify(save)), templates, handFloors);
    const again = JSON.parse(JSON.stringify(To.serialise()));
    const got = seeArms(To); floors += got.length;
    check(To.arms === 0 && again.arms === 0, `an old save stays arms 0 (${To.arms}, ${again.arms})`);
    got.forEach((g, i) => check(JSON.stringify(g) === JSON.stringify(weapons[i]), `seed ${save.seed}/${save.height} floor ${i + 1}: an old save's weapons changed (${JSON.stringify(weapons[i])} -> ${JSON.stringify(g)})`));
    check(JSON.stringify(seeArms(Tower.restore(again, templates, handFloors))) === JSON.stringify(weapons), `seed ${save.seed}: saved again by this build and reloaded, the weapons changed`);
    const Tn = new Tower({ seed: save.seed, height: save.height, firstTower: save.firstTower, templates, handFloors, crew: ['deuce', 'mags', 'whisper'] });
    const sn = JSON.parse(JSON.stringify(Tn.serialise())), types = (T) => JSON.stringify(T.gen.floors.map((fd) => fd && fd.arsenal));
    check(sn.arms === 1 && types(Tower.restore(sn, templates, handFloors)) === types(Tn), `seed ${save.seed}: a new tower's save rebuilds its weapons`);
    check(Tn.gen.floors.every((fd) => !fd || new Set(fd.arsenal.map((q) => q.type)).size === fd.arsenal.length), `seed ${save.seed}: a new tower has no repeat on a floor`);
    Tn.gen.floors.forEach((fd, n) => fd && fd.arsenal.forEach((q, k) => { if (q.type !== To.gen.floors[n].arsenal[k].type) changed++; }));
  }
  // issue #22: those saves know nothing of tips (and one had a part tipped the old way): they load with none, what was
  // on the map stays, their unused radios give the new ones, and the saves go on round-tripping
  let tuned = 0;
  for (const { save } of fx.saves) {
    const s0 = JSON.parse(JSON.stringify(save));
    check(s0.parts === 1 && !('tips' in s0.convoy), 'the fixture save is from before the radio tips changed');
    const To = Tower.restore(s0, templates, handFloors), [r0, r1] = To.gen.radios, p = To.gen.parts.find((q) => CV.levelOf(To, q.id) === 0);
    s0.convoy.radiosUsed = [r0.id]; if (p) s0.convoy.known[p.id] = 2;
    const Tt = Tower.restore(s0, templates, handFloors);
    check(Array.isArray(Tt.convoy.tips) && !Tt.convoy.tips.length && CV.tuneIn(Tt, r0.id, r0.n) === null && (!p || Tt.partsOnMap(p.n).some((q) => q.id === p.id)), `seed ${save.seed}: no tips, the used radio stays used, the old tip's part stays on the map`);
    const tip = CV.tuneIn(Tt, r1.id, r1.n); tuned++;
    check(tip && tip.kind === 'tip' && tip.id !== (p && p.id), `seed ${save.seed}: the next radio gives a new tip (${tip && tip.text})`);
    const b1 = JSON.stringify(Tt.serialise()), b2 = JSON.stringify(Tower.restore(JSON.parse(b1), templates, handFloors).serialise());
    check(b1 === b2, `seed ${save.seed}: round-trips with the tip`);
  }
  console.log(`issue #22: ${tuned} saves from before the new radio tips load, keep what was on the map, and their next radio gives one`);
  // a dropped weapon is the survivor's own: it stays, and the bonus roll steers round it and round a body's
  let rolled = 0;
  for (let seed = 1; seed <= 60 && rolled < 12; seed++) {
    const mk = () => { const t = new Tower({ seed, height: 25, templates, handFloors, crew: ['deuce', 'mags', 'whisper'] }); t.sendOut(t.crew[0].id); return t; };
    const T0 = mk();
    for (let n = 2; n < 25; n++) {
      const b = liveFloor(T0, n).items.find((q) => String(q.id).endsWith('-arx'));
      if (!b) continue;
      rolled++;
      const T1 = mk(); // the same roll, but a body on this floor carries that weapon
      for (let k = 2; k < n; k++) liveFloor(T1, k);
      const body = { id: 'risen-cx', crewId: 'cx', hero: 'mags', name: 'Mags', roomId: 1, x: T1.fd(n).rooms[1].x0 + 30, keys: [], heavy: { type: b.type, ammo: 3 }, dead: false, seen: false };
      T1.delta(n).risen.push(body);
      const c = liveFloor(T1, n).items.find((q) => String(q.id).endsWith('-arx'));
      check(c && c.type !== b.type && c.x === b.x && body.heavy.type === b.type, `seed ${seed} floor ${n}: the bonus steers round a body's ${b.type} (${c && c.type}), same spot, and the body keeps its own`);
      break;
    }
  }
  check(rolled >= 12, `bonus rolls tried: ${rolled}`);
  console.log(`issue #21: ${fx.saves.length} saves from before it, ${floors} floors: every weapon where and what it was (loaded, and saved again and reloaded); new towers of those seeds differ at ${changed} spots, with no repeat on a floor; ${rolled} bonus rolls steered round a body's weapon`);
}
if (fails) { console.log(`FAILED (${fails})`); process.exit(1); }
console.log('PASS (new zombies): a Tall tower with a hurt boss (delta boss), a burst swarm and a variant\'s drop round-trips, no adds saved, a sealed arena door saved as before the seal; restored, the boss keeps its damage and its arena waits unsealed; an old Tall save loads as mobs 0, the tower from before the new zombies.');
console.log('PASS: save -> restore -> save identical; every delta field round-trips; floors rebuild the same; saving after a reload works; Arsenal: melee charges and the hand kept through a ride up, a risen body carries and drops a legendary, the Gun Rack fields round-trip, an old save (no hand, no rack) loads and fires.');
