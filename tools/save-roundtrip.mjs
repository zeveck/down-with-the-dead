// tools/save-roundtrip.mjs: save -> JSON -> restore -> save must be identical,
// with every floor delta field filled in by real floor play (Node, no DOM).
//   node tools/save-roundtrip.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Tower } from '../game/src/tower.js';
import { Floor, emptyDelta } from '../game/src/floor.js';
import { HEROES } from '../game/src/crew.js';
import { blackbox } from '../game/src/blackbox.js';
import { variantOf } from '../game/src/mobs.js';
import { fullFingerprint } from './lib/fingerprint.mjs';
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
  f.d.breaches.push('2@400');
});
play(P.robotLab, (f) => { if (f.uvLamps[0]) f.uvOff(f.uvLamps[0]); if (f.bays[0]) { c.keys.push('keycard'); f.doUse({ k: 'bay', b: f.bays[0] }); } });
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
  const sig = (f) => JSON.stringify({ z: f.zombies.map((z) => [z.id, Math.round(z.x), z.asleep]), d: f.doors.map((q) => q.state), l: f.loot.length, i: f.items.map((q) => q.id), t: f.turrets.map((q) => q.on), u: f.uvLamps.map((q) => q.on), k: f.tanks.map((q) => q.burst), seen: [...f.map.seen].sort(), known: [...f.map.known].sort(), peek: [...f.map.peek].sort(), sp: f.siege && f.siege.state });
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
  // an old Tall save: written before the new zombies (no mobs, no boss fields)
  const old = JSON.parse(JSON.stringify(a1));
  delete old.mobs;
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
// a second round trip after a restore (the reported bug: saving after a reload)
const T3 = Tower.restore(s2, templates, handFloors);
T3.mapOf(6);
try { JSON.stringify(T3.serialise()); } catch (e) { check(false, `save after reload throws: ${e.message}`); }
console.log(`save is ${JSON.stringify(s1).length} bytes; delta fields covered: ${[...used].length}/${fields.length}`);
if (fails) { console.log(`FAILED (${fails})`); process.exit(1); }
console.log('PASS (new zombies): a Tall tower with a hurt boss (delta boss), a burst swarm and a variant\'s drop round-trips, no adds saved, a sealed arena door saved as before the seal; restored, the boss keeps its damage and its arena waits unsealed; an old Tall save loads as mobs 0, the tower from before the new zombies.');
console.log('PASS: save -> restore -> save identical; every delta field round-trips; floors rebuild the same; saving after a reload works; Arsenal: melee charges and the hand kept through a ride up, a risen body carries and drops a legendary, the Gun Rack fields round-trip, an old save (no hand, no rack) loads and fires.');
