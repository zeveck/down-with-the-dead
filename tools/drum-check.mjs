// tools/drum-check.mjs: rolling fuel drums (request 65) in Node, no DOM:
// a kick rolls a drum ~175 px in ~2.5 s, it stops at a closed door, nudges a
// zombie (0.3 s stun, no damage), is shot mid-roll and blows where it is,
// passes its push to a standing drum, and a stopped drum kicks again.
//   node tools/drum-check.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Tower } from '../game/src/tower.js';
import { Floor } from '../game/src/floor.js';
import { HEROES } from '../game/src/crew.js';
import { blackbox } from '../game/src/blackbox.js';
import { ROOM_H, FLOOR_W } from '../game/src/consts.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));
let fails = 0;
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails++; };
const none = { held: () => false, pressed: () => false };
const kick = { held: (a) => a === 'kick', pressed: (a) => a === 'kick' };
blackbox.setLevel(5);
const T = new Tower({ seed: 555, height: 25, templates, handFloors, crew: ['deuce', 'kaboom', 'mags', 'whisper'] });
const c = T.crew[0]; T.sendOut(c.id);
function floorAt(n) {
  T.reachFloor(n);
  const fd = T.fd(n);
  const f = new Floor(fd, T.delta(n), { seed: T.seed, lifeNo: T.lifeNo, crew: c, heroDef: HEROES[c.hero], map: T.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: T, kit: {} });
  return f;
}
// an open stretch of floor: every door open, no zombies or other drums, a drum at x
function bare(f, x) {
  for (const d of f.doors) if (d.kind === 'door') { d.state = 'open'; d.panel.off = true; }
  f.zombies.length = 0; f.turrets.length = 0; f.lasers.length = 0;
  const d0 = f.drums[0];
  f.drums.length = 0;
  const d = { ...d0, id: 'chk-d', x, y: ROOM_H, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0, vx: 0, vy: 0, tipped: false, rot: 0, roll: 0 };
  f.drums.push(d);
  return d;
}
const run = (f, n, inp = none) => { for (let i = 0; i < n; i++) f.update(i === 0 ? inp : none); };
const place = (f, x, face) => { const h = f.hero; h.x = x; h.y = ROOM_H; h.face = face; h.vx = 0; h.vy = 0; h.state = 'normal'; h.onGround = true; };
// a stretch with nothing solid for 220 px to the right of x
function openSpot(f) {
  for (let x = 200; x < FLOOR_W - 260; x += 4) {
    let ok = true;
    for (const s of f.world.solids) if (!s.off && s.k !== 'ceil' && s.k !== 'ground' && s.y1 > ROOM_H - 16 && s.x1 > x - 20 && s.x0 < x + 240) { ok = false; break; }
    if (ok) return x;
  }
  return null;
}

// 1. distance and time
{
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f); check(x !== null, `open stretch on floor 1 at ${x}`);
  d.x = x + 14; place(f, x, 1);
  check(f.useTargets().some((t) => t.k === 'drum'), 'prompt: Roll drum at the drum');
  f.update(kick); let t = 0;
  for (let i = 0; i < 400 && !(d.tipped && d.vx === 0); i++) { f.update(none); t += 1 / 60; }
  check(d.tipped && d.vx === 0 && d.state === 'ok', `kicked drum rolled and stopped (not set off): ${Math.round(d.x - x - 14)} px in ${t.toFixed(2)} s`);
  check(d.x - x - 14 > 150 && d.x - x - 14 < 200 && t > 2.2 && t < 2.8, 'about 175 px in about 2.5 s');
  check(d.rot % 2 === 1, 'rests on its side');
  // kicked again
  place(f, d.x - 14, 1); const x1 = d.x; f.update(kick); run(f, 60);
  check(d.x > x1 + 40, `a stopped drum kicks again (${Math.round(d.x - x1)} px in 1 s)`);
  // save and load: the spot and the tip
  run(f, 200); f.captureDelta();
  const p = f.d.drumAt['chk-d'];
  check(p && Math.abs(p[0] - d.x) < 1, `saved spot ${JSON.stringify(p)}`);
}
// 2. a closed door stops it
{
  const f = floorAt(1);
  const dr = f.doors.find((q) => q.kind === 'door');
  const d = bare(f, dr.x - 60); dr.state = 'closed'; dr.panel.off = false;
  place(f, dr.x - 74, 1); f.update(kick); run(f, 200);
  check(d.x < dr.x - 3 && d.x > dr.x - 12 && d.vx === 0, `stopped at the closed door (${(dr.x - d.x).toFixed(1)} px short)`);
  // shot where it rests against the door: the shot is swept, so it can't skip past into the door
  { const g = { ...d }; place(f, d.x - 90, 1); f.hero.fireCd = 0;
    const st = d.state; for (let i = 0; i < 40; i++) f.update({ held: (k) => k === 'fire', pressed: (k) => k === 'fire' && i % 15 === 0 }); run(f, 30);
    check(st === 'ok' && !f.drums.includes(d), 'a drum resting against a closed door blows when shot');
    f.drums.push(Object.assign(d, g, { state: 'ok', fuse: 0 })); }
  // open: it rolls through
  dr.state = 'open'; dr.panel.off = true; place(f, d.x - 14, 1); f.update(kick); run(f, 200);
  check(d.x > dr.x + 20, 'through the open doorway');
}
// 3. a zombie in the way: nudged, 0.3 s stun, no damage; then shot mid-roll
{
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f);
  d.x = x + 14; place(f, x, 1);
  const z = f.makeZombie({ id: 'chk-z', type: 'shambler', x: x + 70, room: f.roomAt(x + 70), asleep: false, awake: true });
  f.zombies.push(z); const hp = z.hp;
  f.update(kick);
  let stunned = 0;
  for (let i = 0; i < 40; i++) { f.update(none); stunned = Math.max(stunned, z.stun); }
  check(d.bumped.has('chk-z') && z.hp === hp && stunned > 0.2 && stunned <= 0.3 + 1e-9, `zombie nudged: stun ${stunned.toFixed(2)} s, hp ${z.hp}/${hp}`);
  // shoot it while it rolls
  const before = d.x;
  f.lightDrum(d, 0.1, 0);
  run(f, 3); check(d.vx > 0, 'a lit drum keeps rolling');
  run(f, 10);
  check(!f.drums.includes(d) && f.d.drums.includes('chk-d'), `blew up where it rolled to (lit at ${Math.round(before)})`);
}
// 4. the push passes to a standing drum
{
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f);
  d.x = x + 14; place(f, x, 1);
  const o = { ...d, id: 'chk-d2', x: x + 70, bumped: undefined }; f.drums.push(o);
  f.update(kick); run(f, 300);
  check(o.tipped && o.x > x + 120 && d.x < x + 70, `the standing drum took the push (${Math.round(d.x - x)} / ${Math.round(o.x - x)})`);
}
// 5. kick priority: a sleeper in front takes the takedown, not the drum
{
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f);
  d.x = x + 14; place(f, x, 1);
  const z = f.makeZombie({ id: 'chk-s', type: 'shambler', x: x + 10, room: f.roomAt(x + 10), asleep: true });
  f.zombies.push(z);
  f.update(kick); run(f, 30);
  check(!d.tipped && f.hero.state !== 'kick', 'a sleeper in reach: takedown first, the drum stays put');
}
// 6. a ledge: off a platform, it falls under gravity and lands
{
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f);
  d.x = x + 14; place(f, x, 1);
  f.world.plats.push({ x0: x - 40, x1: x + 40, y: ROOM_H - 30 });
  d.y = ROOM_H - 30; f.hero.y = ROOM_H - 30;
  f.rollDrum(d, 140); let air = false;
  for (let i = 0; i < 200; i++) { f.update(none); if (d.onGround === false) air = true; }
  check(air && d.y === ROOM_H, `rolled off a ledge and fell to the floor (y ${d.y})`);
}
// 6b. a Use tap at a drum (nothing else to use) kicks it: the touch Use button says "Kick: roll drum"
{
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f);
  d.x = x + 14; place(f, x, 1); run(f, 1);
  const lbl = f.hero.useTarget?.label;
  f.update({ held: (a) => a === 'use', pressed: (a) => a === 'use' }); run(f, 60);
  check(lbl === 'Roll drum' && d.tipped && d.x > x + 60, `Use at a drum kicks it (prompt "${lbl}", ${Math.round(d.x - x - 14)} px)`);
}
// 7. the forced-movement Arsenal pushes drums: blower, hose, sax
for (const w of ['fire-hose', 'saxophone']) { // (the leaf blower went: issue #6)
  const f = floorAt(1);
  const d = bare(f, 0); const x = openSpot(f);
  d.x = x + 40; place(f, x, 1);
  f.giveFound(w, 8);
  for (let i = 0; i < 30; i++) f.update({ held: (a) => a === 'fire', pressed: (a) => a === 'fire' && i === 0 });
  run(f, 120);
  check(d.tipped && d.x > x + 70 && d.state === 'ok', `${w} rolled the drum ${Math.round(d.x - x - 40)} px`);
}
// 8. issue #14: drums are back on every visit (a blown or rolled one too); grenades: thrown, a blast like
// Kaboom's, from the crew member's count (max 3), found in some crates (seeded), carried by a risen body and dropped
{
  const { GRENADE_MAX, crateGrenade, CRATE_GRENADE } = await import('../game/src/crew.js');
  const n = 4;
  let f = floorAt(n);
  const ids0 = f.drums.map((d) => d.id).sort().join();
  check(f.drums.length > 0, `floor ${n} has drums (${f.drums.length})`);
  f.lightDrum(f.drums[0], 0, 0); run(f, 120);
  if (f.drums[0]) f.rollDrum(f.drums[0], 140);
  run(f, 60);
  f.captureDelta(); f.d.drums = f.d.drums || []; // (what play.js leaveFloor does next)
  const blownNow = f.d.drums.length;
  f.d.drums = []; f.d.drumAt = {};
  T.syncSeen();
  f = floorAt(n);
  check(f.drums.map((d) => d.id).sort().join() === ids0 && f.drums.every((d) => !d.tipped), `drums back on the next visit (${blownNow} blown this visit; ${f.drums.length} standing again, none tipped)`);
  // Save and quit mid-visit, then Continue: as they were (review round 2); left again: back
  T.floors[n].drums = [ids0.split(',')[0]]; T.floors[n].drumAt = {};
  f = floorAt(n);
  check(f.drums.length === ids0.split(',').length - 1, 'Save and quit + Continue mid-visit: the blown drum stays blown');
  f.captureDelta(); f.d.drums = []; f.d.drumAt = {}; // (leaving: play.js leaveFloor)
  f = floorAt(n);
  check(f.drums.length === ids0.split(',').length, 'left and back: it is back');
  // a grenade
  const z0 = bare(f, 0); f.drums.length = 0; void z0;
  const x = openSpot(f); place(f, x, 1);
  c.grenades = 2;
  const zid = 'chk-z', z = f.makeZombie({ id: zid, type: 'shambler', x: x + 80, room: f.roomAt(x + 80), asleep: true, face: -1 });
  f.zombies.push(z);
  f.update({ held: (a) => a === 'grenade', pressed: (a) => a === 'grenade' });
  check(c.grenades === 1 && f.grenades.length === 1, `G throws one (${c.grenades} left)`);
  let bx = null; for (let i = 0; i < 120 && f.grenades.length; i++) { bx = f.grenades[0].x; f.update(none); }
  run(f, 30);
  check(!f.zombies.includes(z), `the blast killed a shambler (it blew at ${bx != null ? Math.round(bx - x) : '?'} px, a sleeping shambler at 80 px; hero hearts ${c.hearts})`);
  c.grenades = 0; f.update({ held: (a) => a === 'grenade', pressed: (a) => a === 'grenade' });
  check(f.grenades.length === 0, 'none carried: nothing thrown');
  // crates: about CRATE_GRENADE of them hold one, the same every time
  let crates = 0, with1 = 0;
  for (let s = 1; s <= 40; s++) for (const fd of new Tower({ seed: s * 31, height: 25, templates, handFloors }).gen.floors) for (const l of (fd && fd.loot) || []) if (l.kind === 'crate') { crates++; if (crateGrenade(s * 31, l.id)) with1++; }
  check(Math.abs(with1 / crates - CRATE_GRENADE) < 0.04, `${with1} of ${crates} crates hold a grenade (${(100 * with1 / crates).toFixed(1)}%)`);
  // a crate with one: +1 (never past GRENADE_MAX)
  const Tg = new Tower({ seed: 555, height: 25, templates, handFloors }); Tg.sendOut(Tg.crew[0].id); const cg = Tg.crew[0];
  let got = null;
  for (let k = 2; k < 24 && !got; k++) { const fd = Tg.fd(k); const l = fd.loot.find((q) => q.kind === 'crate' && crateGrenade(Tg.seed, q.id)); if (l) got = { k, l }; }
  if (got) {
    Tg.reachFloor(got.k);
    const g = new Floor(Tg.fd(got.k), Tg.delta(got.k), { seed: Tg.seed, lifeNo: Tg.lifeNo, crew: cg, heroDef: HEROES[cg.hero], map: Tg.mapOf(got.k), entryX: Tg.fd(got.k).arrivalX, entryKind: 'stairs', god: true, tower: Tg, kit: {} });
    cg.grenades = GRENADE_MAX - 1;
    g.doUse({ k: 'loot', l: g.loot.find((q) => q.id === got.l.id) });
    check(cg.grenades === GRENADE_MAX, `a crate with a grenade: ${cg.grenades}/${GRENADE_MAX}`);
    // death: the risen body carries them; killed, it drops them; picked up again
    Tg.death({ floor: got.k, roomId: 1, x: Tg.fd(got.k).rooms[1].x0 + 40, killer: 'test' });
    const rz = Tg.floors[got.k].risen.at(-1);
    check(rz.grenades === GRENADE_MAX && !cg.grenades, `the risen body carries ${rz.grenades}`);
    Tg.sendOut(Tg.crew[1].id); const c2 = Tg.crew[1];
    const h = new Floor(Tg.fd(got.k), Tg.delta(got.k), { seed: Tg.seed, lifeNo: Tg.lifeNo, crew: c2, heroDef: HEROES[c2.hero], map: Tg.mapOf(got.k), entryX: Tg.fd(got.k).arrivalX, entryKind: 'stairs', god: true, tower: Tg, kit: {} });
    const rzz = h.zombies.find((q) => q.risenOf === rz) || h.zombies.find((q) => q.id === rz.id);
    h.killZombie(rzz, 'shot', 1);
    const it = h.items.find((q) => q.kind === 'grenade');
    check(!!it && it.n === GRENADE_MAX, `killed, it drops its ${it ? it.n : 0} grenades`);
    if (it) { h.takeItem(it); check(c2.grenades === GRENADE_MAX, `picked up: ${c2.grenades}`); }
    const s1 = JSON.parse(JSON.stringify(Tg.serialise()));
    check(Tower.restore(s1, templates, handFloors).crewById(c2.id).grenades === GRENADE_MAX, 'saved with the crew member');
  } else check(false, 'no crate with a grenade on seed 555');
}
console.log(fails ? `${fails} FAILED` : 'PASS: rolling drums');
process.exit(fails ? 1 : 0);
