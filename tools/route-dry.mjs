// tools/route-dry.mjs: the route bot (tools/route-brain.js) plays a whole tower
// in Node over the game's own Tower and Floor code: no god mode, deaths and
// all. A dry run for tools/play-route.js (the browser run with real keys),
// to see how many lives a tower takes and where the bot gets stuck.
//   node tools/route-dry.mjs [seed=1234] [height=25] [--first] [--log] [--parts]
// --parts: waypoint mode (the getaway): on each floor the bot goes to a vehicle
// part lying there (or the risen body carrying one), then, carrying, into the
// landing room (the hatch), then the exit. Exit code 1 unless a vehicle is finished.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, makeTower, ScriptInput, STEP, HEROES, Floor } from './lib/sim.mjs';
import { route, regionAt } from '../game/src/graph.js';
import { tally, vehicleStatus, carriedBy } from '../game/src/convoy.js';
import './route-brain.js';

const args = process.argv.slice(2);
const nums = args.filter((a) => /^\d+$/.test(a)).map(Number);
const seed = nums[0] ?? 1234, height = nums[1] ?? 25, first = args.includes('--first'), log = args.includes('--log'), partsMode = args.includes('--parts');
const T = makeTower(seed, height, first);
for (const c of T.crew) { c.maxHearts = HEROES[c.hero].hearts * 2; c.hearts = c.maxHearts; }
const cache = new Map();
const clips = (tpl, edge, kind) => {
  const k = `${tpl}-${edge}-${kind}`;
  if (!cache.has(k)) { const p = join(ROOT, 'design', 'solutions', `room-${k}.json`); cache.set(k, existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null); }
  return cache.get(k);
};
const ACT = { N: [], L: ['left'], R: ['right'], J: ['jump'], LJ: ['left', 'jump'], RJ: ['right', 'jump'], U: ['use'] };
const inp = new ScriptInput();
let f = null, t = 0, lives = 0, fails = {};
const runLog = [];
const LIMIT = 60 * 60 * 3; // game seconds
function enter(n, kind = 'stairs', x = null) {
  if (f) f.captureDelta(), T.syncSeen();
  const fd = T.fd(n);
  const c = T.crewById(T.out.crewId);
  T.visits[n] = (T.visits[n] || 0) + 1;
  T.reachFloor(n);
  f = new Floor(fd, T.delta(n), { seed: T.seed, lifeNo: T.lifeNo, visit: T.visits[n], crew: c, heroDef: HEROES[c.hero], map: T.mapOf(n), entryX: x ?? (kind === 'up' ? fd.downX : fd.arrivalX), entryKind: kind, god: false, landingPowered: T.landingsPowered.includes(n), tower: T, kit: {}, unlocks: {} });
  f.floorT0 = t;
}
function sendNext() {
  const c = T.nextUp();
  if (!c) return false;
  T.sendOut(c.id); lives++;
  const L = T.deepestLanding();
  enter(L || 1, L ? 'elevator' : 'stairs', L ? T.gen.elevatorX : null);
  return true;
}
sendNext();
const mem = {};
let clip = null, ci = 0, decideT = 0, keys = [], won = false, lastFloor = 0;
while (t < LIMIT) {
  t += STEP;
  if (clip) { keys = ACT[clip[ci++]] || []; if (ci >= clip.length) clip = null; }
  else if ((decideT -= STEP) <= 0) {
    decideT = 2 * STEP;
    const h = f.hero;
    const kind = h.def.noVents ? 'u9' : 'std';
    let p = h.state === 'normal' || h.state === 'vent' ? route(f.fd, kind, f.roomAt(h.x), h.x) : null;
    // waypoint mode: a part on this floor (lying, or on a risen body), else the landing room while carrying
    mem.waypoint = null;
    if (partsMode && (h.state === 'normal' || h.state === 'vent')) {
      const nodeOf = (x) => { const rm = f.fd.rooms[f.roomAt(x)]; return `r${rm.i}:${regionAt(rm, x)}`; };
      const body = f.zombies.find((z) => z.risenOf && (z.risenOf.parts || []).length);
      const lr = f.landingRoom;
      const wp = f.parts[0] ? { x: f.parts[0].x, what: f.parts[0].type } : body ? { x: body.x, what: 'the body with parts' } : lr && carriedBy(f.crew).length ? { x: (lr.x0 + lr.x1) / 2, what: 'the hatch' } : null;
      const wpath = wp && route(f.fd, kind, f.roomAt(h.x), h.x, nodeOf(wp.x));
      if (wpath) { p = wpath; mem.waypoint = wp; }
    }
    let path = p;
    if (h.state === 'vent' && p) path = [`v${h.ventIdx}`, ...p.slice(p.indexOf(`v${h.ventIdx}`) + 1)];
    const d = globalThis.__routeBrain(f, path, mem, clips);
    keys = d.keys; mem.lastWhy = d.why;
    (mem.whys ||= []).push(`${Math.round(h.x)}:${d.why}`); if (mem.whys.length > 400) mem.whys.shift();
    if (t - f.floorT0 > 150) {
      const c = {}; for (const w of mem.whys) c[w] = (c[w] || 0) + 1;
      if (process.env.HERO) console.log(JSON.stringify({ ...h, def: h.def.id, useTarget: null, upTarget: null, creakDoor: null, mistDoor: null }), f.hitStop, f.t, JSON.stringify(f.slowmo));
      console.log(`STUCK on floor ${f.n} (seed ${seed}) hero ${JSON.stringify({ x: h.x, y: h.y, st: h.state, vent: h.ventIdx })} path ${JSON.stringify(path)}`);
      console.log(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 8));
      console.log(f.fd.rooms.map((r) => `${r.i}:${r.tpl}:${r.x0}-${r.x1}${r.flip ? 'F' : ''}`).join(' '));
      break;
    }
    if (d.clip) { clip = []; for (const [k, n] of d.clip.steps) for (let i = 0; i < n; i++) clip.push(k); ci = 0; }
    if (log && Math.round(t * 10) % 20 === 0) console.log(t.toFixed(1), f.n, Math.round(h.x), h.state, d.why, process.env.DUMP ? JSON.stringify({ h: { x: h.x, y: h.y, face: h.face, fireCd: h.fireCd, st: h.state, vx: h.vx, crouch: h.crouch }, keys: d.keys, z: f.zombies.filter((z) => Math.abs(z.x - h.x) < 160).map((z) => [z.type, Math.round(z.x), z.y, z.asleep, z.aware, z.hp, z.vent, z.stun]), bullets: f.bullets.length, doors: f.doors.filter((q) => Math.abs(q.x - h.x) < 60).map((q) => [q.x, q.state, q.panel.off, q.kind]) }) : "");
  }
  inp.set(keys);
  if (f.hitStop > 0) { f.hitStop -= STEP; continue; }
  f.update(inp, STEP);
  if (partsMode) for (const e of f.events) {
    if (e.t === 'partPickup') console.log(`floor ${f.n} life ${T.lifeNo}: picked up ${e.type} at ${(t / 60).toFixed(1)} min`);
    if (e.t === 'partsStowed') console.log(`floor ${f.n} life ${T.lifeNo}: stowed ${e.ids.join(', ')}${e.ready.length ? `; ${e.ready.join(', ').toUpperCase()} READY (+25)` : ''} at ${(t / 60).toFixed(1)} min`);
  }
  if (process.env.BOOM) for (const e of f.events) if (e.t === 'boom' && Math.abs(e.x - f.hero.x) < 70) console.log(`  BOOM f${f.n} hero ${Math.round(f.hero.x)} boom ${Math.round(e.x)} cause ${e.cause} chain ${e.chain} whys ${(mem.whys || []).slice(-6).join(' / ')} bullets ${f.bullets.map((b) => b.from).join(',')} turrets ${f.turrets.filter((t) => t.on).length}`);
  if (process.env.HURT) for (const e of f.events) if (e.t === 'hurt') { const h = f.hero; const zs = f.zombies.filter((z) => Math.abs(z.x - h.x) < 40).map((z) => z.type + (z.lunge > 0 ? '(lunge)' : '') + (z.asleep ? '(zzz)' : '') + JSON.stringify({ dx: Math.round(z.x - h.x), dy: Math.round(z.y - h.y), aw: z.aware, cb: f.clearBetween(h.x, z.x), st: +z.stun.toFixed(2), og: h.onGround, hy: Math.round(h.y), hvx: Math.round(h.vx), zvx: Math.round(z.vx), ch: z.charge ? +z.charge.t.toFixed(2) : null })); console.log(`  hurt f${f.n} x${Math.round(h.x)} hearts ${f.crew.hearts / 2} near [${zs}] why=${mem.lastWhy}`); }
  f.events.length = 0;
  const r = f.request; f.request = null;
  if (!r) continue;
  const c = T.crewById(T.out.crewId), n = f.n;
  const line = (what) => { runLog.push(`floor ${n} life ${T.lifeNo} ${c.hero}: ${what} at ${(t / 60).toFixed(1)} min (${(t - f.floorT0).toFixed(0)} s on the floor)`); console.log(runLog.at(-1)); };
  if (r.t === 'supplies') T.out.supplies += r.amount;
  else if (r.t === 'heal') c.hearts = Math.min(c.maxHearts ?? HEROES[c.hero].hearts * 2, c.hearts + r.amount);
  else if (r.t === 'down' || r.t === 'drop') { line('cleared'); enter(n + 1, r.entry || 'stairs', r.x ?? null); }
  else if (r.t === 'shaft') { c.hearts -= 2; enter(n + 1, 'shaft', f.hero.x); }
  else if (r.t === 'fuse') { T.powerLanding(n); f.ctx.landingPowered = true; line('landing powered'); }
  else if (r.t === 'win') { line('THE STREET'); won = true; break; }
  else if (r.t === 'death') {
    fails[n] = (fails[n] || 0) + 1;
    line(`DIED (${r.killer})`);
    const h = f.hero;
    f.captureDelta(); T.syncSeen();
    T.death({ floor: n, roomId: f.roomAt(h.x), x: h.x, killer: r.killer, overload: false });
    f = null;
    if (fails[n] >= 3 && lastFloor === n) { console.log(`STOP: 3 deaths on floor ${n}`); break; }
    lastFloor = n;
    // between lives, at the Roof Workshop: an extra heart for everyone, then a medkit each life
    const wallet = T.stats.banked - (T.spent || 0);
    if (!T.kitHeart && wallet >= 120) { T.kitHeart = true; T.spent = (T.spent || 0) + 120; for (const m of T.crew) if (m.status !== 'dead') { m.maxHearts = (m.maxHearts || HEROES[m.hero].hearts * 2) + 2; m.hearts = Math.min(m.maxHearts, m.hearts + 2); } console.log(`  Workshop: extra heart (${wallet} supplies)`); }
    else if (T.kitHeart && !T.kitMed && wallet >= 80) { T.kitMed = true; T.spent += 80; console.log(`  Workshop: medkit (${wallet} supplies)`); }
    if (!sendNext()) { console.log('TOWER FALLEN'); break; }
    if (T.kitMed) T.crewById(T.out.crewId).medkit = true;
  }
}
const cv = tally(T);
console.log(JSON.stringify({ seed, height, won, lives, banked: T.stats.banked, crew: T.crew.length, deepest: T.deepest, minutes: +(t / 60).toFixed(1), fails, ...(partsMode ? { vehicles: `${cv.vehicles} of ${cv.of}`, finished: vehicleStatus(T).filter((v) => v.done).map((v) => v.id), people: cv.people } : {}) }));
if (partsMode) { if (cv.vehicles < 1) { console.log('FAIL: no vehicle finished'); process.exit(1); } console.log(`PASS: the route bot's waypoint mode finished ${cv.vehicles} of ${cv.of} vehicles on seed ${seed}`); }
