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
c.keys.push('vaultKey'); c.heavy = { type: 'flamethrower', ammo: 3.5 };
T.death({ floor: 8, roomId: 2, x: 480, killer: 'Runner' });                   // deaths, risen with keys + heavy
const fields = Object.keys(emptyDelta());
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
// a second round trip after a restore (the reported bug: saving after a reload)
const T3 = Tower.restore(s2, templates, handFloors);
T3.mapOf(6);
try { JSON.stringify(T3.serialise()); } catch (e) { check(false, `save after reload throws: ${e.message}`); }
console.log(`save is ${JSON.stringify(s1).length} bytes; delta fields covered: ${[...used].length}/${fields.length}`);
if (fails) { console.log(`FAILED (${fails})`); process.exit(1); }
console.log('PASS: save -> restore -> save identical; every delta field round-trips; floors rebuild the same; saving after a reload works.');
