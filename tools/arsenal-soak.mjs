// tools/arsenal-soak.mjs: every one of the 26 found weapons, given on a fixed
// seed and fired on the game's own floor.js in Node (fixed 60 Hz steps, held
// Fire), at: a shambler (and more, until the weapon runs dry and drops), a brute,
// a fuel drum, a closed door, and inside the Alarm Siege's sealed copy room.
// Checks: no errors; ammo runs to 0 and the weapon drops (the hero's own gun is
// back); noise as the design's table (silent wakes nothing, quiet its own room,
// loud the rooms either side too); brutes are never moved and only the
// One-Liner kills one outright; nothing a weapon fires crosses a closed door
// (the fire axe takes an ordinary one off, silently; a flare lights the room
// behind); a siege wave never leaves the copy room; Swap toggles the hand.
//   node tools/arsenal-soak.mjs [--verbose]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Tower } from '../game/src/tower.js';
import { Floor } from '../game/src/floor.js';
import { HEROES } from '../game/src/crew.js';
import { ARSENAL, ARSENAL_IDS } from '../game/src/arsenal.js';
import { stepBody } from '../game/src/physics.js';
import { ROOM_H } from '../game/src/consts.js';
import { immovable } from '../game/src/mobsfloor.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));
const verbose = process.argv.includes('--verbose');
let fails = 0;
const lines = [];
const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL', msg); } return ok; };

const SEED = 4242;
const T = new Tower({ seed: SEED, height: 25, templates, handFloors, crew: ['deuce', 'mags', 'whisper', 'vesper'] });
const c = T.crew[0];
T.sendOut(c.id);
const inp = (held = [], pressed = []) => ({ held: (a) => held.includes(a), pressed: (a) => pressed.includes(a) });
// a floor of the zone with a wide room at least two rooms from either end
function floorFor(n, opts = {}) {
  const fd = T.fd(n);
  const f = new Floor(fd, null, { seed: T.seed, lifeNo: T.lifeNo, crew: c, heroDef: HEROES[opts.hero || c.hero], map: T.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: T });
  f.zombies.length = 0; f.drums.length = 0; f.turrets.length = 0; f.lasers.length = 0; f.tanks.length = 0; f.survivors.length = 0; f.items.length = 0; f.lockers.length = 0; f.loot.length = 0;
  for (const r of f.rooms) { r.lit = true; r.fade = 1; }
  return f;
}
// the widest room with two rooms on its left (shots go right, sleepers sit left)
function stage(f) {
  const R = f.fd.rooms;
  let best = null;
  for (let i = 2; i < R.length - 1; i++) if (!R[i].door && !R[i].setPiece && !R[i].hidden && (!best || R[i].w > best.w)) best = R[i];
  return best || R[Math.min(2, R.length - 1)];
}
function placeHero(f, x, face = 1) { const h = f.hero; h.x = x; h.y = ROOM_H; h.vx = 0; h.vy = 0; h.face = face; h.state = 'normal'; h.onGround = true; h.invuln = 99; }
let zid = 0;
function spawn(f, type, x, o = {}) {
  const z = f.makeZombie({ id: `soak-${zid++}`, type, x, room: f.roomAt(x), asleep: !!o.asleep, awake: !o.asleep, face: o.face || -1, horde: true });
  if (!o.asleep) { z.aware = true; z.alert = 0; }
  f.zombies.push(z);
  return z;
}
function give(type) { c.heavy = { type, ammo: ARSENAL[type].ammo }; c.hand = 'found'; }
function step(f, held, n = 1) {
  const evs = [];
  for (let i = 0; i < n; i++) { f.hero.invuln = 99; f.update(inp(held, held.includes('fire') && i === 0 ? ['fire'] : [])); evs.push(...f.events); f.events.length = 0; f.request = null; }
  return evs;
}
// the brute stands its ground in these tests: its own AI never moves it, so any
// movement is something a weapon did
function pinBruteAI(f) { const orig = f.bruteStep.bind(f); f.bruteStep = (z, h, dt) => { z.vx = 0; z.charge = null; stepBody(z, f.world, dt); return true; }; return orig; }

const zoneFloor = (z) => { for (let n = 1; n <= 25; n++) { const fd = T.fd(n); if (fd.zone === z && fd.kind === 'gen' && !fd.setPiece && !fd.landing) return n; } return 7; };
const plainFloor = zoneFloor(1);

for (const type of ARSENAL_IDS) {
  const def = ARSENAL[type];
  const log = [];
  try {
    // ---------- 1. at shamblers until empty, with sleepers behind for the noise check
    {
      const f = floorFor(plainFloor);
      const r = stage(f), R = f.fd.rooms;
      const hx = Math.round(r.x0 + 40);
      placeHero(f, hx, 1);
      // sleepers: in this room behind the hero (> 64 px off, so only noise wakes it), the next room left, two rooms left
      const own = spawn(f, 'shambler', r.x0 + 12, { asleep: true }), nb = spawn(f, 'shambler', (R[r.i - 1].x0 + R[r.i - 1].x1) / 2, { asleep: true }), far = spawn(f, 'shambler', (R[r.i - 2].x0 + R[r.i - 2].x1) / 2, { asleep: true });
      if (Math.abs(own.x - hx) < 20) own.x = hx - 30;
      const sleepers = [own, nb, far];
      // keep the sleepers from waking by being near (only noise counts here)
      for (const z of sleepers) z.wakeT = -999;
      for (const d of f.doors) if (d.rooms.includes(r.i - 1) || d.rooms.includes(r.i - 2)) { d.state = 'open'; d.panel.off = true; }
      give(type);
      let tgt = spawn(f, 'shambler', hx + 40);
      tgt.hp = 99; // the first one soaks the first trigger, so the noise check sees a fire with no kill
      let woke = null, dropped = false, frames = 0, first = true;
      while (frames < 60 * 40) {
        const evs = step(f, ['fire']);
        frames++;
        if (first && evs.some((e) => e.t === 'shot' || e.t === 'swingStart' || e.t === 'cone' || e.t === 'flame' || e.t === 'beam' || e.t === 'sax' || e.t === 'boombox' || e.t === 'spinUp' || e.t === 'oneLiner' || e.t === 'sfx')) {
          first = false;
          // a few frames for the shot's own noise (not a later explosion)
          step(f, ['fire'], def.kind === 'minigun' ? 34 : 2);
          woke = sleepers.map((z) => !z.asleep || !f.zombies.includes(z));
          tgt.hp = Math.min(tgt.hp, 3); // from here on, ordinary shamblers
        }
        if (evs.some((e) => e.t === 'weaponDrop')) { dropped = true; break; }
        if (!f.zombies.some((z) => !z.asleep && z !== tgt && (z.x - f.hero.x) * f.hero.face > 0) && !f.zombies.includes(tgt)) {
          tgt = spawn(f, 'shambler', f.hero.x + 30 + (frames % 3) * 6);
        }
        if (!f.zombies.includes(tgt) || Math.abs(tgt.x - f.hero.x) > 120) tgt = spawn(f, 'shambler', f.hero.x + 32);
        if (type === 'fire-axe' || type === 'golf-driver') for (const z of f.zombies) if (z !== tgt && !sleepers.includes(z)) z.hp = Math.min(z.hp, 3);
        if (f.zombies.length > 30) f.zombies = f.zombies.filter((z) => sleepers.includes(z) || z === tgt);
        placeHero(f, hx, 1);
      }
      check(dropped && !c.heavy, `${type}: never ran dry and dropped in 40 s (ammo left ${c.heavy?.ammo})`);
      const want = def.noise === 'silent' ? [false, false, false] : def.noise === 'quiet' ? [true, false, false] : [true, true, false];
      check(woke && JSON.stringify(woke) === JSON.stringify(want), `${type}: noise ${def.noise} woke ${JSON.stringify(woke)} (own room, next, two away), want ${JSON.stringify(want)}`);
      log.push(`dry after ${(frames / 60).toFixed(1)} s, noise ${def.noise} ok`);
    }
    // ---------- 2. at a brute: never moved; only the One-Liner kills it outright
    {
      const f = floorFor(zoneFloor(3));
      pinBruteAI(f);
      const r = stage(f);
      placeHero(f, r.x0 + 40, 1);
      const b = spawn(f, 'brute', r.x0 + 40 + 44);
      b.face = -1;
      give(type);
      let x0 = b.x, moved = 0, firstHit = null, frames = 0, capOk = true;
      while (frames < 60 * 12 && c.heavy) {
        const hp0 = b.hp;
        step(f, ['fire']); frames++;
        if (!f.zombies.includes(b)) { if (firstHit === null) firstHit = 'dead at once'; break; }
        if (b.hp < hp0 && firstHit === null) firstHit = b.hp;
        if (Math.abs(b.x - x0) > 0.01) moved = Math.max(moved, Math.abs(b.x - x0));
        if ((b.pin || 0) > 2.001 || b.stun > 2.001 || b.pull || b.dance > 0 || b.launch > 0 || (b.frozen || 0) > 0) capOk = false;
        x0 = b.x;
        placeHero(f, r.x0 + 40, 1);
        if (type === 'one-liner') break;
      }
      check(moved === 0, `${type}: moved a brute ${moved.toFixed(2)} px`);
      check(capOk, `${type}: left a brute pinned/stunned over 2 s, pulled, dancing, launched or frozen`);
      if (type === 'one-liner') check(!f.zombies.includes(b), 'one-liner: the brute survived');
      else check(firstHit !== 'dead at once', `${type}: killed a full-health brute in one hit`);
      log.push('brute ok');
    }
    // ---------- 3. at a fuel drum
    {
      const f = floorFor(plainFloor);
      const r = stage(f);
      placeHero(f, r.x0 + 30, 1);
      f.drums.push({ id: 'soak-d', x: r.x0 + 30 + 60, room: r.i, y: ROOM_H, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0 });
      give(type);
      step(f, ['fire'], 90); step(f, [], 60);
      log.push(`drum ${f.drums.some((d) => d.id === 'soak-d') ? 'stood' : 'blew'}`);
    }
    // ---------- 4. at a closed ordinary door: nothing crosses it
    {
      const f = floorFor(plainFloor);
      const d = f.doors.find((q) => q.kind === 'door' && q.state === 'closed' && f.fd.rooms[q.rooms[0]].w > 100 && !f.fd.rooms[q.rooms[1]].door && !f.fd.rooms[q.rooms[0]].door);
      if (d) {
        placeHero(f, d.x - 14, 1);
        const beyond = spawn(f, 'shambler', d.x + 30); beyond.hp = 99;
        f.rooms[d.rooms[1]].lit = false; f.map.seen.delete(d.rooms[1]);
        give(type);
        let crossed = false, chopped = false;
        for (let k = 0; k < 120 && c.heavy; k++) {
          const evs = step(f, ['fire']);
          if (evs.some((e) => e.t === 'doorChop')) chopped = true;
          if (d.state === 'closed') {
            if (f.shots.some((s) => s.x > d.x + 3) || f.bullets.some((s) => s.x > d.x + 3)) crossed = true;
            if (beyond.hp < 99 && f.zombies.includes(beyond) && !evs.some((e) => e.t === 'boom')) crossed = true;
          }
          placeHero(f, d.x - 14, 1);
        }
        check(!crossed, `${type}: something crossed a closed door`);
        if (type === 'fire-axe') check(chopped && d.state === 'kicked', 'fire-axe: no silent chop of the door');
        if (type === 'flare-gun') check(f.rooms[d.rooms[1]].lit, 'flare-gun: the room behind the door was not lit');
        log.push(`door ${d.state}${chopped ? ' (chopped)' : ''}`);
      } else log.push('no door');
    }
    // ---------- 5. inside the siege room: a wave never leaves it
    {
      const sn = T.gen.floors.findIndex((fd) => fd && fd.setPiece === 'siege');
      const f = floorFor(sn);
      const room = f.fd.rooms[f.siege.room];
      placeHero(f, room.x0 + room.w / 2, 1);
      step(f, [], 2);
      check(f.siege.state === 'on', `${type}: the siege did not start`);
      step(f, [], 60 * 2.2);
      give(type);
      let out = false;
      for (let k = 0; k < 60 * 6; k++) {
        step(f, ['fire']);
        for (const z of f.zombies) if (z.wave && (z.x < room.x0 || z.x > room.x1)) out = true;
        placeHero(f, room.x0 + room.w / 2, k % 120 < 60 ? 1 : -1);
        if (!c.heavy) give(type);
      }
      check(!out, `${type}: a siege wave left the copy room`);
      log.push(`siege ok (${f.zombies.filter((z) => z.wave).length} wave left)`);
    }
    // ---------- 6. Swap toggles the hand, fire then uses the own gun
    {
      const f = floorFor(plainFloor);
      placeHero(f, stage(f).x0 + 30, 1);
      give(type);
      step(f, [], 1); f.update(inp([], ['swap'])); f.events.length = 0;
      check(c.hand === 'own' && !f.found(), `${type}: Swap did not put the own gun up`);
      const a0 = c.heavy.ammo;
      step(f, ['fire'], 30);
      check(c.heavy && c.heavy.ammo === a0, `${type}: fired the found weapon with the own gun up`);
      f.update(inp([], ['swap'])); f.events.length = 0;
      check(c.hand === 'found' && f.found(), `${type}: Swap back failed`);
      c.heavy = null;
    }
  } catch (e) { check(false, `${type}: threw ${e.stack}`); }
  lines.push(`${type.padEnd(17)} ${log.join('; ')}`);
}
// Vesper won't touch the holy water
{
  const f = floorFor(plainFloor, { hero: 'vesper' });
  c.heavy = null;
  f.items.push({ id: 'soak-hw', kind: 'heavy', type: 'super-soaker', x: f.hero.x, room: f.roomAt(f.hero.x) });
  const t = f.useTargets().find((q) => q.k === 'item');
  check(t && /No thanks/.test(t.label), 'Vesper: holy soaker prompt');
  f.doUse(t);
  check(!c.heavy, 'Vesper picked up the holy water');
}
// The extinguisher's foam (issue #23): a crowd goes down in a pile, hurt, open to a takedown, and gets up again; every kind
// of zombie takes a fall without an error and only the big ones keep their feet; the empty canister flies, floors what
// it meets, leaves a drum and the hero alone, never passes a shut door, and is gone in a few seconds, foam and all.
for (const kinds of [['shambler', 'shambler', 'runner', 'shambler', 'shambler', 'bloater'], ['shambler', 'runner', 'screamer', 'crawler', 'riot', 'exec', 'janitor', 'swarm'], ['brute', 'shambler', 'shambler']]) {
  const tag = `extinguisher at ${kinds.join(', ')}`;
  try {
    const f = floorFor(plainFloor), r = stage(f), hx = r.x0 + 30;
    for (const d of f.doors) { d.state = 'closed'; d.panel.off = false; }
    placeHero(f, hx, 1);
    const crowd = kinds.map((k, i) => spawn(f, k, Math.min(r.x1 - 10, hx + 34 + i * 14)));
    const big = crowd.filter((z) => immovable(z)), hp = big.map((z) => z.hp + 20);
    give('extinguisher');
    for (const z of crowd) z.hp += 20; // nobody dies of it here, so the whole pile can be watched
    const full = crowd.map((z) => z.hp);
    let most = 0, open = 0, fell = new Set();
    const look = () => { const down = crowd.filter((z) => z.down > 0); down.forEach((z) => fell.add(z)); most = Math.max(most, down.length); open = Math.max(open, down.filter((z) => f.canTakedown(z)).length); };
    for (let i = 0; i < 60; i++) { const x = big.map((z) => z.x); step(f, ['fire']); big.forEach((z, k) => check(!(z.skid > 0 || z.down > 0) && (z.stun <= 2.001) && Math.abs(z.x - x[k]) < 3, `${tag}: the big one lost its feet`)); placeHero(f, hx, 1); look(); }
    for (let i = 0; i < 60; i++) { step(f, []); placeHero(f, hx, 1); look(); }
    check([...fell].every((z) => z.hp <= full[crowd.indexOf(z)] - 1), `${tag}: a fall hurt nobody`);
    check(most >= Math.min(3, kinds.length - big.length) && open === most, `${tag}: only ${most} down at once, ${open} open to a takedown`);
    check(big.every((z, k) => z.hp >= hp[k] - 0.01), `${tag}: a skidding one hurt the big one`);
    for (let i = 0; i < 60 * 3 && crowd.some((z) => z.down > 0); i++) { step(f, []); placeHero(f, hx, 1); f.foam.length = 0; }
    check(crowd.every((z) => !(z.down > 0 || z.skid > 0)), `${tag}: one never got up`);
    // the empty canister
    f.drums.push({ id: 'soak-can', x: hx + 60, room: r.i, y: ROOM_H, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0 });
    c.heavy.ammo = 0.05;
    const hearts = c.hearts;
    let flew = 0, floored = 0, gone = 0;
    for (let i = 0; i < 60 * 15 && !gone; i++) {
      step(f, i < 10 ? ['fire'] : []); placeHero(f, hx, 1);
      const can = f.shots.find((b) => b.can);
      if (can) { flew++; check(can.x > r.x0 - 8 && can.x < r.x1 + 8, `${tag}: the canister left a shut room (${can.x.toFixed(0)}, room ${r.x0}-${r.x1})`); }
      if (flew && crowd.some((z) => z.down > 0 || !f.zombies.includes(z))) floored = 1;
      if (flew && !can && !f.foam.length) gone = 1;
    }
    check(flew > 20 && flew < 60 * 5, `${tag}: the canister flew ${flew} steps`);
    check(floored, `${tag}: the canister floored nobody`);
    check(gone, `${tag}: foam still there after 15 s`);
    check(f.drums.every((d) => d.state === 'ok'), `${tag}: the canister lit a drum`);
    check(c.hearts === hearts, `${tag}: the canister hurt the hero`);
    lines.push(`${tag}: ${most} down at once, ${fell.size} fell; canister ${(flew / 60).toFixed(1)} s`);
  } catch (e) { check(false, `${tag}: threw ${e.stack}`); }
  c.heavy = null;
}
// ... and the small print: one that slides at the hero goes down at their feet, never through them; a janitor floored
// mid-slide doesn't get up and finish it; the canister flies the other way when it's let go against a shut door.
try {
  const f = floorFor(plainFloor), r = stage(f), hx = r.x0 + 90;
  for (const d of f.doors) { d.state = 'closed'; d.panel.off = false; }
  placeHero(f, hx, 1); f.layFoam(hx + 26); f.layFoam(hx + 40);
  const z = spawn(f, 'shambler', hx + 60, { face: -1 }); z.hp += 9; // (a runner leaps the foam)
  let nearest = 99, fell = false;
  for (let i = 0; i < 300; i++) { step(f, []); placeHero(f, hx, 1); nearest = Math.min(nearest, z.x - hx); if (z.down > 0) fell = true; if (fell) break; }
  check(fell && nearest > 6, `extinguisher: a shambler on the foam slid through the hero (fell ${fell}, ${nearest.toFixed(1)} px)`);
  const j = spawn(f, 'janitor', hx + 60); j.hp += 9; j.act = { k: 'slide', t: 0.3, dir: -1 };
  f.skidZ(j, 1); check(!j.act, 'extinguisher: a floored janitor still has its slide to finish');
  f.zombies.length = 0; f.foam.length = 0; f.shots.length = 0;
  placeHero(f, r.x1 - 8, 1); f.launchCanister();
  let flew = 0; for (let i = 0; i < 120 && f.shots.some((b) => b.can); i++) { step(f, []); flew++; }
  check(flew > 20, `extinguisher: the canister let go at a shut door burst after ${flew} steps`);
} catch (e) { check(false, `extinguisher, the small print: ${e.message}`); }
if (verbose || fails) for (const l of lines) console.log(l);
if (fails) { console.log(`FAILED (${fails})`); process.exit(1); }
console.log(`PASS: all ${ARSENAL_IDS.length} found weapons fired on seed ${SEED} at a shambler (to empty and dropped), a brute (never moved, only the One-Liner kills outright), a drum, a closed door (nothing crossed; the axe chops silently, the flare lights the room behind) and inside the siege room (waves stay in); noise as the table; Swap toggles; Vesper refuses holy water.`);
