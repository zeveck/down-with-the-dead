// floor.js: one live floor: geometry, the hero on it, zombies, doors, drums,
// loot, security (turrets, lasers, lockdowns), rescues, keys,
// heavy weapons, set pieces, bullets. DOM-free and deterministic: gameplay
// randomness comes from the life stream (and the set-piece stream); cosmetic
// effects are only *described* in `events`, which fx.js and audio.js turn
// into pixels and sound.
import {
  FLOOR_W, ROOM_H, DOOR_TOP, WALL_W, DUCT_H, RUN, JUMP_V, HERO_W, HERO_H, HERO_CROUCH_H,
  VENT_SPEED, SPRINT, STEP,
} from './consts.js';
import { stepBody, aabb, overlap } from './physics.js';
import { Rng, hash } from './rng.js';
import { WEAPONS, HEROES, HEAVY, progress, weaponIdOf, maxHeartsOf, SECRET as SECRET_IDS } from './crew.js';
import { blackbox, onSeen, onVisit, ensure, revealAll, revealPlans } from './blackbox.js';
import { reachesExit, ducts, ceilOf, reachedFromEntries } from './graph.js';
import { ARSENAL, bonusWeapon, armsNear } from './arsenal.js';
import { arsenalMethods } from './arsenalfloor.js';
import { mobsMethods, immovable } from './mobsfloor.js';
import { drumsMethods } from './drumsfloor.js';
import { GRENADE_MAX, crateGrenade } from './crew.js';
import { MOB_ZT, MOB_NAMES, drumX, ambushOf, AMBUSH_NEAR, AMBUSH_TELL, AMBUSH_RISE } from './mobs.js';
import { respawn, respawnsActive, restockAmount, PAY, PAY_CHAIN_GAP, chainMult } from './respawn.js';
import { identityFor, linesOf, voiceOf, lookOf } from './newcomers.js';
import { convoyMethods } from './convoyfloor.js';
import { sense } from './convoy.js';

// The live tower and floor, for the parts of a floor that reach past it
// (rescues join the crew, cameras light other floors). Tower sets `tower`.
export const hooks = { tower: null, floor: null };

const ZT = {
  shambler: { hp: 3, w: 10, h: 24, speed: 22, wander: 9 },
  runner: { hp: 2, w: 9, h: 23, speed: 112, wander: 14 },
  screamer: { hp: 2, w: 9, h: 24, speed: 42, wander: 10 },
  bloater: { hp: 5, w: 14, h: 26, speed: 14, wander: 6 },
  brute: { hp: 16, w: 16, h: 36, speed: 26, wander: 8 }, // m5 play-test: 12 fell in under 2 s to dual pistols
  crawler: { hp: 2, w: 16, h: 10, speed: 50, wander: 12 },
  risen: { hp: 4, w: 10, h: 24, speed: 30, wander: 10 },
  ...MOB_ZT, // the new kinds and bosses (mobs.js)
};
export const zkind = (t) => (ZT[t] ? t : 'shambler');
// issue #12: runners stop short of the hero and back off after a bite
const RUNNER_STOP = 10, RUNNER_BACKOFF = 0.6, RUNNER_BACKOFF_V = 70;
export const ZOMBIE_NAMES = { shambler: 'Shambler', runner: 'Runner', screamer: 'Screamer', bloater: 'Bloater', brute: 'Brute', crawler: 'Crawler', risen: 'Risen crew', ...MOB_NAMES };

const DRUM_R = 64;
// Tuned in the m5 play-test: the brute's tell is a beat shorter and its charge a
// little faster (still jumpable from a standstill); a screamer's wind-up gives a
// quick shooter time to stop it, as the design's "kill it first" asks.
const BRUTE_WIND = 0.5, BRUTE_CHARGE = 190, SCREAM_WIND = 0.75;
const KICK_STUN_R = 48;
// game time away from a floor after which its awake zombies lose the trail
const AWAY_MS = 20000;
const LOCKDOWN_S = 20;
const LASER_Y = { low: 82, high: 68 };
const ACID_W = 28, ACID_S = 4;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const SCAN_BEAT = 0.4; // s: the Overload's frozen scan before the blast
// the Alarm Siege: a wave's telegraph (s), the gap after a wave cleared early (s), how far from the hero a wave comes in (px)
const SIEGE_WARN = 1, SIEGE_GAP = 3, SIEGE_CLEAR = 64;
export class Floor {
  // fd: floor data from towergen; delta: the saved changes (or null);
  // ctx: { seed, lifeNo, crew (the crew entry out), heroDef, map (black box
  //        floor record), entryX, entryKind, god, landingPowered, ... }
  constructor(fd, delta, ctx) {
    this.fd = fd; this.n = fd.n; this.ctx = ctx;
    this.tower = ctx.tower || hooks.tower;
    hooks.floor = this;
    if (this.tower) this.tower.liveFloor = this;
    this.rng = new Rng(hash(ctx.seed, 'life', ctx.lifeNo, fd.n, ctx.visit || 0));
    this.events = [];
    this.t = 0;
    this.request = null;
    this.hitStop = 0;
    this.slowmo = null;
    this.toasts = [];
    this.d = { ...emptyDelta(), ...(delta || {}) };
    if (delta) Object.assign(delta, this.d), (this.d = delta);
    this.map = ctx.map;
    ensure(this.map, this.d);
    onVisit(this.map, fd);
    sense(this.tower, fd.n, 'visit'); // the getaway: what the box learns of this floor's parts by stepping onto it
    // the ducts as built: joined runs (graph.ducts, issue #1), indexed by any fd.vents index
    this.vents = ducts(fd).byVent;
    this.buildGeometry();
    this.buildEntities();
    this.hero = this.makeHero(ctx);
    // arrival grace: a little longer when something awake is already within reach
    if (this.zombies.some((z) => !z.asleep && z.vent === null && Math.abs(z.x - this.hero.x) < 64)) this.hero.invuln = Math.max(this.hero.invuln, 1.2);
    this.revealRoom(this.roomAt(this.hero.x), 'soft', true);
    if (ctx.entryKind === 'vent') this.hero.state = 'vent';
    if (ctx.entryKind === 'balcony') { this.hero.y = ROOM_H - 60; this.hero.vy = 60; this.hero.onGround = false; }
  }
  get crew() { return this.ctx.crew; }
  get H() { return this.tower ? this.tower.height : 999; }

  // ------------------------------------------------------------ geometry
  buildGeometry() {
    const fd = this.fd;
    const solids = [], plats = [];
    solids.push({ x0: -20, y0: ROOM_H, x1: FLOOR_W + 20, y1: ROOM_H + 8, k: 'ground' });
    solids.push({ x0: -20, y0: -20, x1: 0, y1: ROOM_H, k: 'outer' });
    solids.push({ x0: FLOOR_W, y0: -20, x1: FLOOR_W + 20, y1: ROOM_H, k: 'outer' });
    for (const r of fd.rooms) {
      solids.push({ x0: r.x0, y0: -20, x1: r.x1, y1: ceilOf(fd, r), k: 'ceil' }); // a bridged room's duct lowers it too
      for (const p of r.props) {
        if (p.solid) solids.push({ x0: p.x0, y0: ROOM_H - p.h, x1: p.x1, y1: ROOM_H, k: 'prop' });
        else if (p.plat) plats.push({ x0: p.x0, x1: p.x1, y: ROOM_H - p.h });
      }
    }
    this.doors = fd.doors.map((d) => {
      const lintel = { x0: d.x - WALL_W / 2, y0: -20, x1: d.x + WALL_W / 2, y1: d.kind === 'arch' ? DOOR_TOP - 12 : DOOR_TOP, k: 'wall' };
      solids.push(lintel);
      const saved = this.d.doors[d.id];
      const state = d.kind === 'arch' ? 'arch' : saved === 'kicked' ? 'kicked' : saved === 'open' ? 'open' : 'closed';
      const panel = { x0: d.x - 3, y0: DOOR_TOP, x1: d.x + 3, y1: ROOM_H, k: 'door', off: state !== 'closed' };
      if (d.kind !== 'arch') solids.push(panel);
      return { ...d, state, panel, creak: 0, swing: state === 'closed' ? 0 : 1, sealed: false };
    });
    // lockdown doors inside a room: open, shut for 20 s on an alarm
    const lopen = new Set(this.d.lockdownsOpen);
    this.lockdowns = (fd.lockdowns || []).map((q) => {
      const panel = { x0: q.x - 3, y0: 0, x1: q.x + 3, y1: ROOM_H, k: 'lockdown', off: true };
      solids.push(panel);
      return { ...q, panel, shut: 0, wasOpened: lopen.has(q.id) };
    });
    this.world = { solids, plats };
    // a refilled room (respawns) is dark again until someone looks in
    const rs = this.d.respawn, dark = new Set(rs && rs.on ? rs.rooms.map((p) => p[0]).filter((i) => !(rs.lit || []).includes(i)) : []);
    const lit = (i) => this.map.seen.has(i) && !dark.has(i);
    this.rooms = fd.rooms.map((r) => ({
      i: r.i, id: r.id, x0: r.x0, x1: r.x1, lit: lit(r.i), fade: lit(r.i) ? 1 : 0, peel: 0, peelDir: 1,
      entered: false,
    }));
  }

  roomAt(x) {
    const R = this.fd.rooms;
    for (let i = 0; i < R.length; i++) if (x < R[i].x1) return i;
    return R.length - 1;
  }
  doorBetween(i, j) { return this.doors.find((d) => (d.rooms[0] === i && d.rooms[1] === j) || (d.rooms[0] === j && d.rooms[1] === i)); }
  // Is the way along the floor between two x's open (no closed door)?
  clearBetween(xa, xb) {
    const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
    if (this.lockdowns.some((q) => !q.panel.off && q.x > lo && q.x < hi)) return false;
    return !this.doors.some((d) => d.x > lo && d.x < hi && d.state === 'closed');
  }
  // The first solid (wall, closed door, shut lockdown, prop, ceiling) a shot
  // moving from (xa,ya) to (xb,yb) touches: { s, t (0..1), x, y } or null.
  // Shots are swept as segments so a fast one or one fired against a door
  // never ends up on the far side.
  shotSolid(xa, ya, xb, yb) {
    let best = null;
    for (const s of this.world.solids) {
      if (s.off) continue;
      const t = segBox(xa, ya, xb, yb, s);
      if (t !== null && (!best || t < best.t)) best = { s, t };
    }
    if (best) { best.x = xa + (xb - xa) * best.t; best.y = ya + (yb - ya) * best.t; }
    return best;
  }
  // where a projectile leaves the muzzle: pulled back to the hero's side of a
  // door or wall the muzzle pokes through
  muzzleX(x, y) {
    const h = this.hero;
    const hit = this.shotSolid(h.x, y, x, y);
    return hit ? hit.x - Math.sign(x - h.x) * 1.5 : x;
  }

  // ------------------------------------------------------------ entities
  buildEntities() {
    const fd = this.fd, d = this.d, T = this.tower;
    const dead = new Set(d.dead), woken = new Set(d.woken), calm = new Set(d.wander?.calm || []);
    this.zombies = [];
    const settle = [];
    for (const z of fd.zombies) {
      if (dead.has(z.id)) continue;
      const mv = d.moved[z.id];
      // woken: no longer asleep; calm: woken but back to wandering (lost its target)
      const m = this.makeZombie({ ...z, x: mv ? mv[1] : z.x, asleep: z.asleep && !woken.has(z.id), awake: woken.has(z.id) && !calm.has(z.id) });
      this.zombies.push(m);
      if (woken.has(m.id)) settle.push(m);
    }
    for (const rz of d.risen) {
      if (rz.dead) continue;
      // never standing on the way the hero comes in (an older save, or one that walked there)
      const ex = this.ctx.entryX;
      if (ex != null && Math.abs(rz.x - ex) < RISE_CLEAR) { const sp = riseSpot(this.fd, rz.roomId, rz.x, [ex]); rz.x = sp.x; rz.roomId = sp.roomId; }
      this.zombies.push(this.makeZombie({ id: rz.id, type: 'risen', x: rz.x, room: rz.roomId, asleep: false, face: 1, hero: rz.hero, look: rz.look || 0, risenOf: rz }));
    }
    // drift-ins and burst-tank bloaters: zombies made after the seed, saved as they are
    for (const q of d.drift) {
      if (q.dead) continue;
      const z = this.makeZombie({ id: q.id, type: q.type, x: q.x, room: q.roomId, asleep: false, awake: q.src === 'tank', face: q.face || 1 });
      z.driftOf = q;
      this.zombies.push(z);
    }
    // issue #10: an ambusher behind a desk (mobs.js ambushOf), until it rises (then it's a drift-in)
    this.ambusher = null;
    { const am = ambushOf(fd, this.ctx.seed); if (am && !d.drift.some((q) => q.id === am.id)) this.ambusher = { ...am, state: 'hidden', t: 0 }; }
    // the respawned crowd (re-walked floors): regenerated from its record
    this.rsCrowd = [];
    const rs = d.respawn;
    if (rs && rs.on && rs.rooms && rs.rooms.length && T) {
      this.rsCrowd = T.crowdOf(this.n);
      const rdead = new Set(rs.dead), rwoke = new Set(rs.woken), rcalm = new Set(rs.calm || []);
      for (const q of this.rsCrowd) {
        if (rdead.has(q.id)) continue;
        const mv = rs.moved[q.id];
        const z = this.makeZombie({ ...q, x: mv ? mv[1] : q.x, asleep: q.asleep && !rwoke.has(q.id), awake: rwoke.has(q.id) && !rcalm.has(q.id) });
        z.rsOf = q;
        this.zombies.push(z);
        if (rwoke.has(q.id)) settle.push(z);
      }
    }
    // issue #14: fuel drums are back on every new visit (play.js leaveFloor clears what blew or rolled when the hero
    // leaves), so a hidden room's wall can always be blown; Save and quit mid-visit keeps them as they were
    const blown = new Set(d.drums || []);
    const at = d.drumAt || {};
    this.drums = fd.drums.filter((q) => !blown.has(q.id)).map((q) => {
      const p = at[q.id];
      return { ...q, x: p ? p[0] : drumX(fd, q), y: p ? p[1] : ROOM_H, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0, vx: 0, vy: 0, tipped: !!p, rot: p ? 1 : 0, roll: 0 };
    });
    const taken = new Set(d.loot);
    this.loot = fd.loot.filter((l) => !taken.has(l.id)).map((l) => ({ ...l, y: ROOM_H }));
    // restocked crates (respawns): half or full, taken again into the record
    if (rs && rs.restocked && rs.restocked.length) {
      const again = new Set(rs.taken || []);
      for (const l of fd.loot) if (rs.restocked.includes(l.id) && !again.has(l.id)) this.loot.push({ ...l, y: ROOM_H, amount: restockAmount(l.amount, rs.restock), restock: true });
    }
    const off = new Set(d.turretsOff);
    this.turrets = fd.turrets.map((t) => ({ ...t, on: !off.has(t.id), ang: 0, sweep: 1, cd: 1, lock: 0, target: null }));
    this.bullets = [];
    this.initArsenal();
    this.grenades = [];
    this.acid = [];
    this.zaps = [];
    this.scorch = (d.scorch || []).slice();
    this.horde = fd.horde ? { ...fd.horde, started: false, left: fd.horde.count, t: 0, k: 0 } : null;
    this.smoke = null;
    this.features = [];
    for (const r of fd.rooms) for (const f of r.features) this.features.push({ ...f, room: r.i });
    this.landingRoom = fd.rooms.find((r) => r.tpl === 'landing') || null;
    const sw = new Set(d.switches);
    this.switchesUsed = sw;
    this.lasers = (fd.lasers || []).map((q) => ({ ...q, y: LASER_Y[q.beam] || 82, cd: 0, flash: 0 }));
    this.cameras = fd.cameras || [];
    this.blueprints = fd.blueprints || [];
    // broken glass was dropped (request 70): towergen still rolls it, so towers and saves
    // stay the same, but a floor neither draws it nor hurts anyone with it
    this.glass = [];
    this.lockers = (fd.lockers || []).map((q) => ({ ...q, open: sw.has(q.id) }));
    // issue #6: a survivor with no found weapon, first on a floor with none lying there: a seeded roll may put one here (once)
    if (T && !d.armsRoll && !(this.ctx.crew && this.ctx.crew.heavy && this.ctx.crew.heavy.ammo > 0) && !(fd.arsenal || []).some((s) => !['siege', 'breach', 'atrium', 'hidden', 'handover'].includes(s.where)) && !d.items.some((q) => q.kind === 'heavy')) { // (nor one dropped here: review round 2)
      d.armsRoll = 1;
      const b = bonusWeapon(this.ctx.seed, fd, fd.zone ?? 0, T.arms ? armsNear(T, this.n) : null);
      if (b) d.armsRoll = b.type; // (remembered once it's taken, so the next floors' rolls steer round it: issue #21)
      if (b && !d.items.some((q) => q.id === b.id)) d.items.push({ id: b.id, kind: 'heavy', type: b.type, ammo: ARSENAL[b.type].ammo, roomId: b.room, x: b.x });
    }
    this.items = [...(fd.items || []).filter((q) => !taken.has(q.id)), ...d.items.filter((q) => q.kind !== 'part').map((q) => ({ ...q, room: q.roomId, dropped: true }))];
    const rescued = new Set(d.rescued);
    this.survivors = (fd.survivors || []).filter((v) => !rescued.has(v.id)).map((v) => ({ ...v, hero: this.survivorHero(v) }));
    this.survivorLooks();
    this.traps = fd.traps || [];
    this.bays = (fd.bays || []).map((q) => ({ ...q, on: sw.has(q.id) }));
    this.coffins = (fd.coffins || []).map((q) => ({ ...q, open: sw.has(q.id) }));
    const burst = new Set(d.burst);
    this.tanks = (fd.tanks || []).map((q) => ({ ...q, burst: burst.has(q.id) }));
    this.holes = (d.breaches || []).map((b) => ({ x: typeof b === 'string' ? Number(b.split('@')[1]) : b }));
    this.charges = [];
    this.siege = fd.siege ? { ...fd.siege, state: d.setPiece === 'done' ? 'done' : 'idle', t: 0, wave: 0 } : null;
    this.initMobs(); // the new zombies: boss and arena, swarm grate, hazards (mobsfloor.js)
    this.initConvoy(); // the getaway: vehicle parts, reception radios, the parcel hatch (convoyfloor.js)
    this.alarmT = 0;
    this.breachX = null;
    // A new survivor, or back after time away: the awake ones that were
    // chasing or camping lose the trail and wander back into the rooms.
    const W = d.wander, now = this.tower?.stats?.timeMs ?? 0;
    if (settle.length && (!W || W.life !== this.ctx.lifeNo || now - W.t >= AWAY_MS)) {
      this.scatterZombies(settle);
      this.captureZombies();
    }
    void T;
  }

  // Seeded (its own stream, so the life stream's rolls don't shift): each one
  // goes to a spot in a room it can reach without a closed door, clear of the
  // doorways, stairs and props, and away from where the hero comes in.
  scatterZombies(zs) {
    const rng = new Rng(hash(this.ctx.seed, 'wander', this.ctx.lifeNo, this.n, this.ctx.visit || 0));
    const R = this.fd.rooms;
    const seg = [];
    let s = 0;
    for (let i = 0; i < R.length; i++) {
      seg[i] = s;
      const dr = this.doors.find((q) => q.rooms[0] === i);
      if (dr && dr.state === 'closed') s++;
    }
    const ex = this.ctx.entryX ?? -999;
    const ways = this.features.filter((f) => ['stairsUp', 'stairsDown', 'exit', 'elevator', 'escTop', 'escBottom', 'shaft', 'fuse'].includes(f.t));
    const placed = [];
    for (const z of zs) {
      const ri = this.roomAt(z.x);
      const rooms = R.filter((r) => seg[r.i] === seg[ri] && !r.safe && r.tpl !== 'landing' && r.tpl !== 'boss-arena' && r.x1 - r.x0 >= 64);
      // a few seeded tries, keeping the best: away from the hero's way in
      // and from where it was camped, clear of stairs and lifts, not on top of another one; never in a prop
      let x = null, best = -1;
      for (let tries = 0; tries < 12 && rooms.length; tries++) {
        const r = rng.pick(rooms);
        const m = r.x1 - r.x0 >= 112 ? 36 : 24; // clear of the doorways
        const c = Math.round(rng.range(r.x0 + m, r.x1 - m));
        const pad = z.w / 2 + 3;
        if (r.props.some((p) => p.solid && c > p.x0 - pad && c < p.x1 + pad)) continue;
        const score = Math.min(Math.abs(c - ex), 120) / 40 + Math.min(Math.abs(c - z.x), 160) / 160 + (ways.some((f) => Math.abs(f.x - c) < 30) ? 0 : 1)
          + (placed.some((q) => Math.abs(q - c) < 16) ? 0 : 0.5) + rng.next() * 0.6;
        if (score > best) { best = score; x = c; }
      }
      if (x !== null) { z.x = x; placed.push(x); }
      z.room = this.roomAt(z.x);
      z.aware = false; z.alert = 0; z.lost = 0; z.notice = 0; z.stun = 0; z.skid = z.down = 0; z.charge = null;
      z.face = rng.chance(0.5) ? 1 : -1;
      z.wanderDir = rng.chance(0.6) ? z.face : 0; z.wanderT = rng.range(0.5, 2); z.turnT = rng.range(1.5, 4);
    }
  }

  // Who a survivor is: Nick on his floor, the right secret in its spot,
  // else a seeded pick from the unlocked types (rescueHero below).
  survivorHero(v) { return rescueHero(this.tower, this.ctx.seed, v); }
  // Who each trapped survivor is (the hero, or a newcomer in their colours), as the crew stands now.
  survivorLooks() {
    const T = this.tower;
    for (const v of this.survivors) {
      if (v.why === 'secret') continue;
      const id = T ? identityFor(T, v.hero, v.id) : null;
      v.look = id ? id.look : 0; v.newcomer = id;
    }
  }

  makeZombie(z) {
    const k = zkind(z.type);
    const T = ZT[k];
    const out = {
      id: z.id, type: k, shownType: z.type, party: !!z.party, hero: z.hero || null, look: z.look || 0, risenOf: z.risenOf || null,
      x: z.x, y: ROOM_H, w: T.w, h: T.h, vx: 0, vy: 0, onGround: true,
      hp: T.hp, maxHp: T.hp, face: z.face || 1, room: z.room,
      asleep: !!z.asleep, aware: !!z.awake, alert: 0, notice: 0, wakeT: 0, stun: 0, bite: 0, biteCd: 0,
      lunge: 0, lungeCd: 0, turnT: 2 + this.rng.next() * 4, wanderT: 0, wanderDir: 0, lost: 0, flash: 0, knock: 0, horde: !!z.horde,
      wave: !!z.wave, vent: z.vent != null ? (this.vents[z.vent]?.i ?? z.vent) : null, shriek: 0, shrieked: false, charge: null, chargeCd: 1, seen: false,
    };
    if (out.vent !== null) out.y = DUCT_H - 1;
    this.mobInit(out, z);
    return out;
  }

  makeHero(ctx) {
    const def = ctx.heroDef;
    const h = {
      def, x: ctx.entryX, y: ROOM_H, w: HERO_W, h: HERO_H, vx: 0, vy: 0, onGround: true, face: this.fd.travel || 1,
      crouch: false, state: 'normal', stateT: 0, invuln: 0.6, fireCd: 0, hand: 0, kickT: 0, kickHit: false,
      useT: 0, creakDoor: null, listenT: 0, listenDoor: null, upHoldT: 0, coyote: 0, jumpBuf: 0, jumpHeld: false,
      specialCd: 0, overloadT: 0, dead: false, recoil: 0, squash: 0, ventIdx: -1, walkT: 0, sprint: false,
      useTarget: null, killer: null, lastRoom: -1, shield: 0, acidT: 0, glassT: 0, burst: 0, burstT: 0, mistDoor: null,
    };
    if (ctx.entryKind === 'vent') {
      const v = ducts(this.fd).runs.find((q) => ctx.entryX >= q.x0 && ctx.entryX <= q.x1);
      h.ventIdx = v ? v.i : -1;
      h.y = DUCT_H - 1;
    }
    return h;
  }

  emit(e) { this.events.push(e); }
  toast(text, kind = 'info', life = null) { this.emit({ t: 'toast', text, kind, life }); }
  sfx(id, opts) { this.emit({ t: 'sfx', id, opts }); }

  // ------------------------------------------------------------ reveal / noise
  revealRoom(i, how = 'soft', silent = false, dir = 1) {
    const r = this.rooms[i];
    if (!r || r.lit) return;
    r.lit = true;
    const rs = this.d.respawn;
    if (rs && rs.on && rs.rooms.some((p) => p[0] === i)) { rs.lit ||= []; if (!rs.lit.includes(i)) rs.lit.push(i); }
    if (how === 'instant') r.fade = 1;
    if (how === 'peel') { r.peel = 0.001; r.peelDir = dir; }
    this.map.seen.add(i);
    this.map.newThisLife.add(`${this.n}:${i}`);
    onSeen(this.map, this.fd, i);
    sense(this.tower, this.n);
    if (!silent) this.emit({ t: 'reveal', room: i, how });
  }
  noise(roomI, spread = 1, cause = 'noise') {
    for (const z of this.zombies) {
      if (z.vent !== null) continue;
      if (Math.abs(this.roomAt(z.x) - roomI) > spread) continue;
      this.wake(z, cause);
    }
  }
  wake(z, cause) {
    if (z.stun > 0 && z.asleep) { z.asleep = false; z.aware = true; return; }
    if (z.asleep) { z.asleep = false; z.alert = 0.4; z.aware = true; this.emit({ t: 'wake', x: z.x, y: z.y - z.h, id: z.id }); }
    else if (!z.aware) { z.aware = true; z.alert = 0.4; this.emit({ t: 'notice', x: z.x, y: z.y - z.h, id: z.id }); }
    z.lost = 0;
  }
  // The alarm: wakes the floor, shuts its lockdown doors for 20 s.
  alarm(x) {
    if (this.alarmT > 0) return;
    this.alarmT = 2;
    this.toast('ALARM! Lockdown doors shut', 'alarm');
    this.sfx('tripwire-alarm');
    this.emit({ t: 'alarm', x });
    for (const z of this.zombies) if (z.vent === null) this.wake(z, 'alarm');
    for (const q of this.lockdowns) {
      if (!q.panel.off) continue;
      if (this.heroInside(q.panel)) continue;
      q.panel.off = false; q.shut = LOCKDOWN_S;
      this.sfx('lockdown-slam', { vol: 0.8 });
    }
  }
  heroInside(s) { const b = aabb(this.hero); return overlap(b, s); }

  // ------------------------------------------------------------ update
  update(inp, dt = STEP) {
    this.t += dt;
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    // the Overload's scan beat: the whole floor holds still while the sweep
    // crosses it, then the box blows (nothing moves, so the result is the same)
    if (this.scanBeat > 0) { this.scanBeat -= dt; if (this.scanBeat <= 1e-6) { this.scanBeat = 0; this.overload(); } return; }
    const h = this.hero;
    if (!h.dead) this.updateHero(inp, dt);
    this.convoyStep(dt); // the getaway: parts walked over, the hatch, the Tune in ring
    if (this.bruteRest > 0) this.bruteRest -= dt;
    this.updateZombies(dt);
    this.updateMobs(dt);
    this.updateRolls(dt);
    this.updateDrums(dt);
    this.updateTurrets(dt);
    this.updateBullets(dt);
    this.updateArsenal(dt);
    this.updateGrenades(dt);
    this.updateHorde(dt);
    this.updateSiege(dt);
    this.updateSecurity(dt);
    this.updateRooms(dt);
    if (this.smoke && (this.smoke.t -= dt) <= 0) this.smoke = null;
    for (const d of this.doors) d.swing = Math.min(1, d.swing + (d.state === 'closed' ? 0 : dt * (d.state === 'ajar' ? 1.4 : 6)));
    if (this.breachX && (this.breachX.t -= dt) <= 0) this.breachX = null;
    this.zaps = this.zaps.filter((z) => (z.t -= dt) > 0);
  }

  updateRooms(dt) {
    for (const r of this.rooms) {
      if (!r.lit) continue;
      if (r.peel > 0) r.peel = Math.min(1, r.peel + dt / 0.35);
      if (r.peel >= 1) r.fade = 1;
      if (r.peel === 0) r.fade = Math.min(1, r.fade + dt / 0.3);
    }
  }

  // ------------------------------------------------------------ hero
  heroSolidsOk() { return true; }

  updateHero(inp, dt) {
    const h = this.hero;
    const H = (a) => inp.held(a), P = (a) => inp.pressed(a);
    h.invuln = Math.max(0, h.invuln - dt);
    h.fireCd = Math.max(0, h.fireCd - dt);
    h.specialCd = Math.max(0, h.specialCd - dt);
    h.shield = Math.max(0, h.shield - dt);
    h.recoil = Math.max(0, h.recoil - dt * 8);
    h.squash *= 0.85;
    h.stateT += dt;

    // Overload: hold 1.5 s (not in a landing room)
    if (H('overload') && h.state !== 'dead' && !this.inLanding(h.x)) {
      h.overloadT += dt;
      if (h.overloadT >= 1.5) {
        // issue #15: the first full hold on a save stops at a warning (the game's PlayScreen asks for a second hold)
        if (this.ctx.overloadWarn) { h.overloadT = 0; this.emit({ t: 'overloadCancel' }); this.request = { t: 'overloadWarn' }; return; }
        this.startOverload(); return;
      }
    } else if (h.overloadT > 0) { h.overloadT = 0; this.emit({ t: 'overloadCancel' }); }
    else if (H('overload') && this.inLanding(h.x) && P('overload')) this.toast('No Overload in a landing');

    if (h.state === 'vent') return this.updateVent(inp, dt);
    if (h.state === 'creak') {
      h.vx = 0;
      stepBody(h, this.world, dt);
      if (h.stateT >= 0.6) this.finishCreak();
      return;
    }

    // Movement
    const busy = h.state === 'kick' || h.state === 'takedown' || h.state === 'roll' || h.state === 'slam' || h.state === 'mist' || h.state === 'elbow' || h.state === 'plant';
    h.crouch = H('down') && h.onGround && !busy;
    const wantH = h.crouch ? HERO_CROUCH_H : HERO_H;
    if (wantH !== h.h) h.h = wantH;
    const sprint = this.isClear() ? SPRINT : 1;
    h.sprint = sprint > 1;
    let mv = 0;
    if (!busy || h.state === 'elbow') {
      if (H('left')) mv -= 1;
      if (H('right')) mv += 1;
      if (mv) h.face = mv;
      // crouched: a slow shuffle (under high laser beams)
      const target = mv * (h.crouch ? RUN * 0.4 : RUN * sprint);
      // a janitor's wet floor only lowers the deceleration (top speed and jump unchanged)
      const acc = h.onGround ? (this.wet.length && Math.abs(target) < Math.abs(h.vx) + 0.01 && this.onWet(h) ? 220 : 1400) : 900;
      if (h.vx < target) h.vx = Math.min(target, h.vx + acc * dt);
      else if (h.vx > target) h.vx = Math.max(target, h.vx - acc * dt);
    }
    if (h.state === 'roll') { h.vx = h.face * 170; if (h.stateT >= 0.36) this.endState(); }
    if (h.state === 'slam') { h.vx = h.face * 210; this.slamHits(); if (h.stateT >= 0.34) this.endState(); }
    if (h.state === 'kick') { h.vx *= 0.7; this.kickStep(); if (h.stateT >= 0.25) this.endState(); }
    if (h.state === 'takedown') { h.vx = 0; this.takedownStep(); if (h.stateT >= 0.4) this.endState(); }
    if (h.state === 'plant') { h.vx = 0; if (h.stateT >= 0.3) this.endState(); }

    // Jump: coyote time and a jump buffer; a released jump falls sooner.
    h.coyote = h.onGround ? 0.08 : Math.max(0, h.coyote - dt);
    h.jumpBuf = P('jump') ? 0.1 : Math.max(0, h.jumpBuf - dt);
    if (h.jumpBuf > 0 && h.coyote > 0 && !busy && !h.crouch) {
      h.vy = -JUMP_V; h.coyote = 0; h.jumpBuf = 0; h.jumpHeld = true; h.squash = -0.35;
      this.emit({ t: 'jump', x: h.x, y: h.y });
    }
    if (!H('jump')) h.jumpHeld = false;
    const wasAir = !h.onGround, vyBefore = h.vy;
    if (h.state === 'mist') this.mistStep(dt);
    else stepBody(h, this.world, dt, { cutJump: !h.jumpHeld && h.vy < 0 && h.state !== 'elbow' });
    if (h.landed && wasAir) {
      h.squash = Math.min(0.5, vyBefore / 600); this.emit({ t: 'land', x: h.x, y: h.y, v: vyBefore });
      if (h.state === 'elbow') this.elbowLand();
    }
    if (Math.abs(h.vx) > 5 && h.onGround) h.walkT += dt * Math.abs(h.vx) / RUN; else h.walkT = 0;

    // Entering a room you haven't seen (from a vent drop, say) lights it.
    const ri = this.roomAt(h.x);
    if (ri !== h.lastRoom) {
      if (!this.rooms[ri].lit) this.revealRoom(ri);
      if (h.lastRoom >= 0) this.rooms[ri].entered = true;
      h.lastRoom = ri;
    }
    this.heroHazards(dt);

    // Swap weapon: the found one <-> the hero's own gun (a fresh press)
    if (P('swap')) this.swapWeapon();
    // Actions
    if (!busy) {
      if ((H('fire') || P('fire')) && h.fireCd <= 0) this.fire(P('fire'));
      else if (P('fire') && this.crew.heavy && this.crew.heavy.ammo <= 0) this.fire(true);
      if (h.burst > 0) this.burstStep(dt);
      if (P('kick')) this.startKick();
      if (P('special')) this.special();
      if (P('grenade')) this.throwGrenade();
    } else if (h.burst > 0) this.burstStep(dt);
    if (!H('fire') && (this.flameOn || this.loopOn || h.saw || h.spin)) this.releaseFire();
    this.updateUse(inp, dt);
    this.updateListen(inp, dt);
    // the Workshop medkit: used at the last heart (never by Vesper: issue #19)
    if (this.crew.medkit && this.crew.hearts <= 2 && this.crew.hearts > 0 && !h.def.noFood) {
      this.crew.medkit = false;
      this.heal(4, 'Medkit');
    }
  }

  endState() { const h = this.hero; h.state = 'normal'; h.stateT = 0; }
  inLanding(x) { const r = this.landingRoom; return !!r && x >= r.x0 && x < r.x1; }
  // Vesper and a snack or a medkit: a small "not for me", the item stays on the floor
  notForMe(l) {
    const h = this.hero;
    if (this.t - (this._bleh || -9) < 0.6) return;
    this._bleh = this.t;
    this.emit({ t: 'notForMe', x: h.x + h.face * 12, y: h.y - 22 }); // up over the item's sprite
    this.sfx('uv-burn', { vol: 0.35, rate: 1.4, max: 1 });
    this.toast(l.kind === 'medkit' ? 'Bandages? How quaint. I heal by feeding.' : 'Snacks? Darling, I feed on the dead.', 'info');
  }
  heal(halves, why = null) {
    const c = this.crew, max = maxHeartsOf(c);
    const before = c.hearts;
    c.hearts = Math.min(max, c.hearts + halves);
    const got = (c.hearts - before) / 2;
    this.sfx('heal-chime');
    this.emit({ t: 'heal', x: this.hero.x, y: this.hero.y - 20, halves: c.hearts - before });
    this.toast(`${why ? why + ': ' : ''}+${got} ${got === 1 ? 'heart' : 'hearts'}`, 'good');
  }

  // Acid puddles, laser beams.
  heroHazards(dt) {
    const h = this.hero, def = h.def;
    if (h.state === 'vent' || h.dead) return;
    const mist = h.state === 'mist';
    // acid: half a heart a second (UNIT-9 is immune)
    h.acidT = Math.max(0, h.acidT - dt);
    if (!def.acidProof && !mist && h.onGround && h.y > ROOM_H - 2 && h.acidT <= 0) { // (not from up on a desk or ledge)
      for (const a of this.acid) if (!a.own && Math.abs(h.x - a.x) < ACID_W / 2) { h.acidT = 1; this.hurtHero(1, 'Acid', null, { soft: true, acid: true }); this.sfx('acid-sizzle', { max: 1 }); break; }
    }
    // laser tripwires: a low beam hits the legs (jump it), a high one the
    // head (crouch under it); zombies never trip them
    if (!mist) for (const l of this.lasers) {
      l.cd = Math.max(0, l.cd - dt); l.flash = Math.max(0, l.flash - dt);
      const b = aabb(h);
      if (b.x1 > l.x - 8 && b.x0 < l.x + 8 && b.y0 < l.y && b.y1 > l.y + 1 && l.cd <= 0) {
        l.cd = 3; l.flash = 0.6;
        this.alarm(l.x);
      }
    }
  }

  // Clear floor: every room seen and no known living enemy (a drift-in or a
  // risen body only counts once a survivor has seen it).
  isClear() {
    if (this._clearT === this.t) return this._clear;
    this._clearT = this.t;
    // with respawns in play floors never stay clear: no sprint, no route arrow, no "Clear"
    if (this.tower && respawnsActive(this.tower)) return (this._clear = false);
    this._clear = this.rooms.every((r) => r.lit) && !this.zombies.some((z) => !(z.driftOf && !z.driftOf.seen && z.driftOf.src !== 'tank') && !(z.risenOf && !z.risenOf.seen)) && !(this.horde && this.horde.left > 0)
      && !(this.siege && this.siege.state === 'on');
    return this._clear;
  }

  // ------------------------------------------------------------ weapons
  weapon() { return WEAPONS[weaponIdOf(this.crew)] || WEAPONS[this.hero.def.weapon]; }

  fire(fresh = false) {
    const h = this.hero, c = this.crew;
    if (this.found()) return this.fireFound(fresh);
    const w = this.weapon();
    h.fireCd = w.cd;
    h.recoil = 1;
    if (w.burst) { h.burst = w.burst - 1; h.burstT = w.burstGap; }
    this.shoot(w);
  }
  burstStep(dt) {
    const h = this.hero;
    h.burstT -= dt;
    if (h.burstT > 0) return;
    const w = this.weapon();
    h.burst--; h.burstT = w.burstGap || 0.08;
    this.shoot(w);
  }
  shoot(w) {
    const h = this.hero;
    const inVent = h.state === 'vent';
    // issue #10: in a duct the shot leaves the crawling hero's gun (the crawl frames hold it low and forward)
    const y = inVent ? DUCT_H - 4 : h.y - (h.crouch ? 9 : 17);
    if (w.jolt) return this.defib(w, y, inVent); // Patch's paddles: no projectile, no muzzle
    h.hand ^= 1;
    const mx = h.x + h.face * (inVent ? 12 : 7);
    const x = inVent ? mx : this.muzzleX(mx, y);
    const wid = weaponIdOf(this.crew);
    this.emit({ t: 'shot', x, y, face: h.face, weapon: wid, sfx: w.sfx, shake: w.shake, laser: !!w.laser });
    if (!w.silent) this.noise(this.roomAt(h.x), 1, 'shot');
    if (inVent && (w.lob || w.chain)) w = { ...w, pellets: 1, speed: 300, range: 160, lob: null, chain: 0 };
    if (w.melee) return this.melee(w, x, y);
    if (w.chain) return this.arc(w, x, y);
    if (w.lob) {
      this.grenades.push({ x, y: y - 2, vx: h.face * w.speed, vy: w.lob.vy, t: w.lob.fuse, r: w.lob.r, dmg: w.dmg, cluster: w.lob.cluster || 0, rest: false });
      return;
    }
    for (let k = 0; k < w.pellets; k++) {
      const spread = w.pellets > 1 ? ((k / (w.pellets - 1)) - 0.5) * 2 * w.spread : (w.spread ? this.rng.range(-w.spread, w.spread) : 0);
      this.bullets.push({
        x, y: y + (w.alternate ? (h.hand ? -1 : 1) : 0), px: h.x, vx: h.face * w.speed, vy: spread * w.speed, dmg: w.dmg, range: w.range, travelled: 0,
        silent: w.silent, unawareX2: !!w.unawareX2, knock: w.knock, from: 'hero', weapon: wid, pierce: w.pierce || 0, hitSet: w.pierce ? new Set() : null,
        homing: !!w.homing, heal: w.heal || 0, vent: inVent, laser: !!w.laser,
      });
    }
  }
  // Vesper's claw: the first zombie in reach; kills heal half a heart.
  melee(w, x, y) {
    const h = this.hero;
    let best = null, bd = 1e9;
    for (const z of this.zombies) {
      if ((z.vent !== null) !== (h.state === 'vent')) continue;
      const dx = (z.x - h.x) * h.face;
      if (dx < -4 || dx > w.melee + z.w / 2 || Math.abs((z.y - z.h / 2) - y) > 22 || !this.clearBetween(h.x, z.x)) continue;
      if (dx < bd) { bd = dx; best = z; }
    }
    this.emit({ t: 'swipe', x: h.x + h.face * 12, y, face: h.face });
    if (!best) return;
    const unaware = best.asleep || !best.aware;
    best.vx += h.face * w.knock; best.knock = Math.max(best.knock, 0.12);
    this.damageZombie(best, w.dmg * (unaware ? 2 : 1), h.face, false, unaware, w.heal);
  }
  // UNIT-9's arc zapper: the nearest zombie in front, then chains on.
  arc(w, x, y) {
    const h = this.hero;
    const pts = [[x, y]];
    const hit = new Set();
    let from = { x, y }, reach = w.range;
    for (let k = 0; k < w.chain; k++) {
      let best = null, bd = 1e9;
      for (const z of this.zombies) {
        if (hit.has(z) || z.vent !== null) continue;
        const zx = z.x, zy = z.y - z.h / 2;
        const dx = zx - from.x;
        if (k === 0 && dx * h.face < 0) continue;
        const dist = Math.hypot(dx, zy - from.y);
        if (dist > reach || !this.clearBetween(k === 0 ? h.x : from.x, zx)) continue;
        if (dist < bd) { bd = dist; best = z; }
      }
      if (!best) break;
      hit.add(best);
      from = { x: best.x, y: best.y - best.h / 2 };
      pts.push([from.x, from.y]);
      reach = 60;
    }
    this.zaps.push({ pts, t: 0.12 });
    this.emit({ t: 'zap', pts });
    for (const z of hit) this.damageZombie(z, w.dmg, Math.sign(z.x - h.x) || 1, true);
  }

  // Patch's paddles (requests 116-119). The defibrillator jolts the nearest zombie in a box
  // w.jolt.ahead px in front of her and w.jolt.up px up and down from her chest; Code Blue
  // jolts everything within w.jolt.ring px both ways (in a vent: only ahead, the one duct).
  // A jolt is its own short hold (z.jolt), never a stun: no double damage, no cancelled
  // wind-up, bosses only flash. A riot shield takes it from the front, like a shot.
  // Is z's body inside the jolt's reach (the box ahead, or Code Blue's ring) from the hero now?
  // (tools/mob-soak.mjs asks the same of each boss from the bot's standing spot)
  inJolt(z, w, y = null, inVent = this.hero.state === 'vent') {
    const h = this.hero, J = w.jolt, ring = !!J.ring;
    if (y === null) y = inVent ? DUCT_H - 4 : h.y - (h.crouch ? 9 : 17);
    if ((z.vent !== null) !== inVent || (inVent && z.vent !== h.ventIdx)) return false;
    const dx = (z.x - h.x) * h.face, half = z.w / 2;
    if (ring ? Math.abs(dx) - half > J.ring || (inVent && dx < -2) : dx < -half || dx - half > J.ahead) return false;
    return inVent || (z.y >= y - J.up && z.y - z.h <= y + J.up && this.clearBetween(h.x, z.x));
  }
  defib(w, y, inVent) {
    const h = this.hero, J = w.jolt, ring = !!J.ring;
    const found = this.zombies.filter((z) => this.inJolt(z, w, y, inVent));
    found.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
    const targets = ring ? found : found.slice(0, 1);
    if (!w.silent) this.noise(this.roomAt(h.x), 1, 'shot');
    this.sfx(w.sfx, { max: 2 });
    const pts = [];
    for (const z of targets) {
      const dir = Math.sign(z.x - h.x) || h.face;
      pts.push([z.x, z.y - z.h / 2]);
      this.damageZombie(z, w.dmg, dir, true);
      if (this._blocked) { this._blocked = false; continue; } // a riot shield up front
      if (!this.zombies.includes(z) || z.boss) continue; // dead, or a boss: a hit flash only
      const big = z.elite || z.type === 'brute' || z.type === 'mascot';
      z.jolt = Math.max(z.jolt || 0, big ? J.elite : J.hold);
      z.bite = 0; z.lunge = 0;
      if (w.knock && !immovable(z) && !inVent) { z.vx = dir * w.knock; z.knock = Math.max(z.knock || 0, 0.15); } else z.vx = 0;
    }
    this.emit({ t: ring ? 'codeBlue' : 'jolt', x: h.x + h.face * (inVent ? 12 : 7), hx: h.x, y, face: h.face, r: J.ring || 0, pts, vent: inVent });
    // "Clear!": about one jolt in six that lands, never within 4 s of the last, never over her takedown line
    if (pts.length && !this.crew.persona && h.def.id === 'patch') {
      this._joltN = (this._joltN || 0) + 1;
      if (this._joltN % 6 === 0 && this.t - (this._clearLineT ?? -9) >= 4 && this.t - (this._tdLineT ?? -9) >= 1 && h.state !== 'takedown') { this._clearLineT = this.t; this.emit({ t: 'voice', hero: 'patch', kind: 'clear' }); }
    }
  }

  // Found weapons (the Arsenal, flamethrower and rockets included): arsenalfloor.js
  fireHeavy(fresh) { return this.fireFound(fresh); }

  startKick() {
    const h = this.hero;
    // a zombie that can't see it coming (asleep, or its back to you and not
    // after anyone): the kick becomes a Takedown
    const z = this.kickTarget();
    if (z && this.canTakedown(z) && !this.doorInFront()) { this.startTakedown(z); return; }
    // the one Use offers as Takedown, a step further than a shove reaches: Kick does it too
    const td = this.takedownNear();
    if (td && Math.sign(td.x - h.x) === h.face && (!z || z === td) && !this.doorInFront()) { this.startTakedown(td); return; }
    h.state = 'kick'; h.stateT = 0; h.kickHit = false; h.crouch = false; h.h = HERO_H;
    this.emit({ t: 'kickSwing', x: h.x, y: h.y, face: h.face });
  }

  // the closed door a kick would hit (the kick's first choice)
  doorInFront() {
    const h = this.hero;
    return this.doors.find((d) => d.state === 'closed' && (d.x - h.x) * h.face > 0 && (d.x - h.x) * h.face < 28 && h.y > DOOR_TOP + 10) || null;
  }
  // the zombie in front a kick lands on: the nearest within reach
  kickTarget() {
    const h = this.hero;
    let best = null, bd = 99;
    for (const z of this.zombies) {
      if (z.vent !== null) continue;
      const dx = (z.x - h.x) * h.face;
      // a sleeper you overlap (walked a step past) still takes the kick
      const back = z.asleep ? -(z.w / 2 + 3) : z.aware && z.type === 'runner' ? -(z.w / 2 + 2) : -2; // issue #12: a runner on top of you can be kicked off
      if (dx < back || dx > 20 + (z.w - 10) / 2 || Math.abs(z.y - h.y) > 20 || !this.clearBetween(h.x, z.x)) continue;
      if (dx < bd) { bd = dx; best = z; }
    }
    return best;
  }
  // Takedown: only a sleeper, or an awake zombie that's unaware with its back
  // to the hero. Anything chasing, attacking, lunging, winding up, stunned,
  // dazed or looking for you counts as aware and only gets shoved.
  canTakedown(z) {
    const h = this.hero;
    if (z.down > 0 && z.vent === null) return true; // flat on its back on the extinguisher's foam: anyone can be stomped there
    if (z.horde || z.wave || z.boss) return false;
    if (z.asleep) return true;
    if (z.aware || z.alert > 0 || z.bite > 0 || z.lunge > 0 || z.charge || z.lost > 0 || z.shriek > 0 || z.stun > 0 || z.knock > 0 || z.notice > 0.2) return false;
    if (z.vent !== null) return false;
    return Math.sign(z.x - h.x) === z.face; // facing away from the hero
  }
  // the zombie a Use press would take down: either side, close
  takedownNear() {
    const h = this.hero;
    if (!h.onGround) return null;
    let best = null, bd = 99;
    for (const z of this.zombies) {
      if (z.vent !== null || !this.canTakedown(z)) continue;
      const adx = Math.abs(z.x - h.x);
      // in front, from the moment the sprites all but meet (a 28 px step: the
      // hero's gun hand reaches out; the old 14 px felt like nothing would
      // happen right beside a sleeper); behind, closer. Kick takes the same one.
      const reach = (Math.sign(z.x - h.x) === h.face ? 28 : 14) + (z.w - 10) / 2;
      if (adx > reach || Math.abs(z.y - h.y) > 20 || !this.clearBetween(h.x, z.x)) continue;
      if (adx < bd) { bd = adx; best = z; }
    }
    return best;
  }
  startTakedown(z) {
    const h = this.hero;
    h.face = Math.sign(z.x - h.x) || h.face;
    h.state = 'takedown'; h.stateT = 0; h.kickHit = false; h.crouch = false; h.h = HERO_H; h.vx = 0;
    h.tdZ = z; z.held = true; z.vx = 0;
    this.emit({ t: 'takedownStart', x: h.x, y: h.y, face: h.face, id: z.id, hero: h.def.id, zx: z.x, zy: z.y });
    if (h.def.id === 'patch') this._tdLineT = this.t; // her "Clear!" plays: no jolt line over it
  }
  // The stomp lands 0.16 s in: a silent kill (a brute: a 2 s stun).
  takedownStep() {
    const h = this.hero;
    if (h.kickHit || h.stateT < 0.16) return;
    h.kickHit = true;
    const z = h.tdZ;
    h.tdZ = null;
    if (!z || !this.zombies.includes(z)) return;
    z.held = false;
    this.emit({ t: 'stomp', x: z.x - h.face * 2, y: z.y, face: h.face, brute: z.type === 'brute', hero: h.def.id });
    if (z.type === 'brute') {
      // a brute is too big to finish: the takedown stuns it 2 s
      this.hitStop = 0.06;
      z.stun = 2; z.asleep = false; z.aware = true; z.charge = null;
      this.damageZombie(z, 1, h.face, false);
      this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
      return;
    }
    // Silent: no noise, no "!" anywhere (a bloater still bursts).
    this.emit({ t: 'finish', x: z.x, y: z.y - 10, type: z.type });
    this.hitStop = 0.06;
    this.killZombie(z, 'finish', h.face);
    // Vesper's bite: her usual half-heart heal on a kill
    if (h.def.id === 'vesper' && this.crew.hearts > 0 && this.crew.hearts < maxHeartsOf(this.crew)) {
      this.crew.hearts = Math.min(maxHeartsOf(this.crew), this.crew.hearts + 1);
      this.emit({ t: 'heal', x: h.x, y: h.y - 20, halves: 1, drain: true, fromX: z.x, fromY: z.y - 12 });
    }
  }

  kickStep() {
    const h = this.hero;
    if (h.kickHit || h.stateT < 0.08) return;
    h.kickHit = true;
    const reach = h.x + h.face * 16;
    // a closed door in front
    const d = this.doorInFront();
    if (d) {
      if (d.kind === 'door' && !d.sealed) { this.kickDoor(d, h.face); return; }
      if (d.kind === 'cracked') { this.breakWall(d, h.face); return; }
      this.emit({ t: 'clang', x: d.x, y: ROOM_H - 20 });
      this.sfx('door-kick-shove', { rate: 0.7 });
      this.toast(d.sealed ? 'Sealed tight. Hold out!' : d.kind === 'vault' ? 'A vault door. It needs the key' : 'A lockdown door: find its switch', 'bad');
      return;
    }
    // a turret's control box
    for (const t of this.turrets) if (t.on && Math.abs(t.box - reach) < 12) { this.turretOff(t); return; }
    // a zombie in front
    const z = this.kickTarget();
    // (one that turned its back mid-swing still goes down quietly)
    if (z && this.canTakedown(z)) { this.startTakedown(z); h.stateT = 0.1; return; }
    // a fuel drum in front: it tips and rolls away (before any shove)
    const dr = this.drumInFront();
    if (dr) { this.kickDrum(dr, h.face); return; }
    if (!z) return;
    if (z.mob || z.elite) { if (this.mobKick(z)) return; }
    if (z.type === 'brute' && z.face === h.face) {
      // a kick to a brute's back stuns it 2 s
      this.hitStop = 0.06;
      z.stun = 2; z.asleep = false; z.aware = true; z.charge = null;
      this.damageZombie(z, 1, h.face, false);
      this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
      this.emit({ t: 'shove', x: z.x, y: z.y - 16, face: h.face });
      return;
    }
    // Shove: never a kill (it can't take the last hit point), a short stun
    // (brutes don't budge). Damage first, so only an earlier stun doubles it.
    this.hitStop = 0.04;
    // one on top of you, a step behind your facing, goes back the way it came (off you, not through you)
    const away = (z.x - h.x) * h.face < 0 ? -h.face : h.face;
    this.damageZombie(z, 1, away, false, false, 0, true);
    if (z.type !== 'brute') { z.vx = away * 160; z.knock = 0.25; z.stun = Math.max(z.stun, 0.35); z.lunge = 0; z.bite = 0; z.backoff = 0; }
    this.emit({ t: 'shove', x: z.x, y: z.y - 12, face: away });
  }

  // A cracked wall (a hidden room's) caves in to a kick, a slam or a blast.
  breakWall(d, dir, cause = 'kick') {
    d.state = 'kicked'; d.panel.off = true; d.swing = 1;
    this.d.doors[d.id] = 'kicked';
    if (cause === 'kick') this.hitStop = 0.07;
    const beyond = dir > 0 ? d.rooms[1] : d.rooms[0];
    this.emit({ t: 'wallBreak', x: d.x, dir, id: d.id, blast: cause === 'blast' });
    this.sfx('door-smash', { rate: 0.8 });
    this.revealRoom(beyond, 'peel', false, dir);
    this.revealRoom(dir > 0 ? d.rooms[0] : d.rooms[1]);
    if (this.fd.rooms[beyond]?.hidden || this.fd.rooms[dir > 0 ? d.rooms[0] : d.rooms[1]]?.hidden) this.toast('A hidden room!', 'good');
  }

  kickDoor(d, dir, cause = 'kick') {
    d.state = 'kicked'; d.panel.off = true; d.swing = 1;
    this.d.doors[d.id] = 'kicked';
    if (cause === 'kick') this.hitStop = 0.06;
    const beyond = dir > 0 ? d.rooms[1] : d.rooms[0];
    this.emit({ t: 'doorKick', x: d.x, dir, id: d.id, smash: cause === 'brute' });
    if (cause !== 'brute') for (const z of this.zombies) if (z.vent === null && Math.abs(z.x - d.x) <= KICK_STUN_R && Math.abs(z.y - ROOM_H) < 30) {
      z.stun = 1; z.asleep = false; z.aware = true; z.alert = 0; z.charge = null;
      z.vx = dir * 60;
      this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
    }
    this.revealRoom(beyond, 'peel', false, dir);
    this.revealRoom(dir > 0 ? d.rooms[0] : d.rooms[1]);
    this.noise(beyond, 1, 'kick');
  }

  // ------------------------------------------------------------ use / up
  useTargets() {
    const h = this.hero, c = this.crew;
    const out = [];
    if (h.state === 'vent') {
      const v = this.vents[h.ventIdx];
      for (const g of v.grates) if (Math.abs(g.x - h.x) < 12) out.push({ k: 'ventOut', x: g.x, label: 'Drop out', d: Math.abs(g.x - h.x), g });
      for (const z of this.zombies) if (z.vent === h.ventIdx && z.asleep && Math.abs(z.x - h.x) < 16) out.push({ k: 'takedown', z, label: 'Takedown', d: Math.abs(z.x - h.x) });
      out.sort((a, b) => a.d - b.d);
      return out;
    }
    const low = h.y > DOOR_TOP + 10;
    for (const d of this.doors) {
      if (d.state !== 'closed' || d.kind === 'cracked') continue;
      const dist = Math.abs(d.x - h.x);
      if (dist >= 22 || !low) continue;
      const inside = this.roomAt(h.x);
      const label = d.sealed ? 'Sealed' : d.kind === 'lockdown' ? (this.fd.rooms[inside].door === 'lockdown' ? 'Open' : 'Locked down') : d.kind === 'vault' ? (this.fd.rooms[inside].door === 'vault' || c.keys.includes('vaultKey') ? 'Open vault' : 'Vault: needs key') : 'Open';
      // standing at a trap room's wall switch, the switch wins over the shut door
      if (label === 'Locked down' && this.traps.some((t) => t.door === d.id && Math.abs(t.x - h.x) < 10)) continue;
      out.push({ k: 'door', door: d, label, d: dist, door1: true });
    }
    for (const q of this.lockdowns) if (!q.panel.off && Math.abs(q.x - h.x) < 20 && low) out.push({ k: 'lockdown', q, label: 'Open lockdown', d: Math.abs(q.x - h.x) });
    if (out.length) return out; // a door beats anything else
    if (h.state === 'normal') { const z = this.takedownNear(); if (z) out.push({ k: 'takedown', z, label: 'Takedown', d: Math.max(0, Math.abs(z.x - h.x) - 6) }); }
    const near = (x, r = 12) => Math.abs(x - h.x) < r;
    for (const f of this.features) {
      const dist = Math.abs(f.x - h.x);
      if (h.y < ROOM_H - 2) continue;
      if (f.t === 'balcony') { if (h.x > f.x0 && h.x < f.x1) out.push({ k: 'balcony', f, label: 'Drop to the concourse', d: 20 }); continue; }
      if (dist > 14) continue;
      if (f.t === 'stairsUp') out.push({ k: 'up', f, label: f.roof ? 'Roof' : 'Stairs up', d: dist, upward: true, hold: true });
      if (f.t === 'stairsDown') out.push({ k: 'down', f, label: 'Stairs down', d: dist });
      // the Street doors: a tap; with a vehicle still a part short, a hold (as a ride up), its prompt naming what's short
      if (f.t === 'exit') { const short = this.exitShort(); out.push(short ? { k: 'exit', f, label: `Revolving doors — ${short}`, d: dist, upward: true, hold: true } : { k: 'exit', f, label: 'Revolving doors', d: dist }); }
      if (f.t === 'shaft' && f.drop) out.push({ k: 'shaft', f, label: 'Drop', d: dist });
      if (f.t === 'fuse' && !this.ctx.landingPowered) out.push({ k: 'fuse', f, label: 'Flip fuse', d: dist }); // once on, nothing to do
      if (f.t === 'elevator' && this.ctx.landingPowered) out.push({ k: 'ride', f, label: 'Ride up', d: dist, upward: true, hold: true });
      if (f.t === 'elevator' && !this.ctx.landingPowered) out.push({ k: 'dead-elevator', f, label: 'No power', d: dist });
      if (f.t === 'escTop') out.push({ k: 'escDown', f, label: 'Escalator down', d: dist });
      if (f.t === 'escBottom') out.push({ k: 'escUp', f, label: 'Escalator up', d: dist, upward: true, hold: true });
    }
    for (const v of ducts(this.fd).runs) for (const g of v.grates) {
      const dist = Math.abs(g.x - h.x);
      if (dist < 10 && h.y - h.h <= DUCT_H + 30) {
        out.push(h.def.noVents ? { k: 'big', label: 'Too big to fit', d: dist } : { k: 'ventIn', g, v, label: 'Vent', d: dist, upward: true });
      }
    }
    for (const l of this.loot) {
      const dist = Math.abs(l.x - h.x);
      if (dist < 12 && Math.abs(h.y - l.y) < 30) out.push({ k: 'loot', l, label: l.kind !== 'crate' && h.def.noFood ? 'Not for me' : l.kind === 'snack' ? 'Eat snack' : l.kind === 'medkit' ? 'Medkit' : 'Take supplies', d: dist + (l.kind !== 'crate' && h.def.noFood ? 40 : 0) }); // (Vesper's "not for me" never takes Use from a door or a switch nearby)
    }
    for (const it of this.items) if (near(it.x) && h.y > ROOM_H - 30) out.push({ k: 'item', it, label: it.kind === 'key' ? (it.type === 'keycard' ? 'Take keycard' : 'Take vault key') : it.kind === 'grenade' ? `Take grenade${(it.n || 1) > 1 ? 's' : ''}` : this.foundLabel(it), d: Math.abs(it.x - h.x), tier: it.kind === 'heavy' ? ARSENAL[it.type]?.tier : null });
    for (const t of this.traps) {
      const door = this.doors.find((d) => d.id === t.door);
      if (near(t.x, 10) && door && door.state === 'closed') out.push({ k: 'trapSwitch', t, door, label: 'Wall switch', d: Math.abs(t.x - h.x) });
    }
    for (const q of this.lockdowns) for (const sx of q.switches) if (near(sx, 10) && !q.panel.off) out.push({ k: 'lockdown', q, label: 'Lockdown switch', d: Math.abs(sx - h.x) });
    for (const v of this.survivors) if (near(v.x, 14) && !v.waiting) out.push({ k: 'rescue', v, label: v.why === 'landing' ? 'Power the landing first' : 'Rescue', d: Math.abs(v.x - h.x) });
    for (const cam of this.cameras) if (near(cam.x, 14) && !this.switchesUsed.has(cam.id)) out.push({ k: 'cameras', cam, label: 'Security cameras', d: Math.abs(cam.x - h.x) });
    for (const bp of this.blueprints) if (near(bp.x, 14) && !this.switchesUsed.has(bp.id)) out.push({ k: 'plans', bp, label: 'Read blueprints', d: Math.abs(bp.x - h.x) });
    this.tuneTargets(out);
    for (const q of this.lockers) if (near(q.x, 12) && !q.open) out.push({ k: 'locker', q, label: 'Open gun locker', d: Math.abs(q.x - h.x) });
    for (const b of this.bays) if (near(b.x, 18) && !b.on) out.push({ k: 'bay', b, label: c.keys.includes('keycard') ? 'Swipe keycard' : 'Bay: needs keycard', d: Math.abs(b.x - h.x) });
    for (const q of this.coffins) if (near(q.x, 18) && !q.open) out.push({ k: 'coffin', q, label: 'Open the coffin', d: Math.abs(q.x - h.x) });
    for (const hole of this.holes) if (near(hole.x, 10)) out.push({ k: 'hole', hole, label: 'Drop through', d: Math.abs(hole.x - h.x) });
    out.sort((a, b) => a.d - b.d);
    // nothing else here and a drum just in front: the prompt names the kick (a Use tap kicks too)
    if (!out.length && h.state === 'normal' && h.onGround && !this.kickTarget() && this.drumInFront()) out.push({ k: 'drum', label: 'Roll drum', kick: true, d: 0 });
    return out;
  }

  updateUse(inp, dt) {
    const h = this.hero;
    if (h.state !== 'normal' && h.state !== 'vent') { h.useTarget = null; h.upHoldT = 0; return; }
    const ts = this.useTargets();
    // A tap of Use takes the nearest thing that isn't a way back up (stairs
    // down, doors, switches, pick-ups, a ceiling grate you've climbed or jumped
    // up to); the stairs up, the Roof, a lift or escalator up need Use / Up held
    // 0.3 s, so a tap on arrival never sends a survivor back up. The prompt
    // names what a tap does.
    const tap = ts.find((t) => !t.hold) || null;
    h.useTarget = tap || ts[0] || null;
    if (inp.pressed('use') && tap) { h.upHoldT = 0; this.doUse(tap); return; }
    // Hold Up 0.3 s: take an upward way.
    const up = ts.find((t) => t.upward);
    if (up && inp.held('up')) {
      h.upHoldT += dt;
      h.upTarget = up;
      if (h.upHoldT >= 0.3) { h.upHoldT = 0; this.doUse(up); }
    } else h.upHoldT = 0;
  }

  doUse(t) {
    const h = this.hero, c = this.crew;
    switch (t.k) {
      case 'drum': this.startKick(); break;
      case 'door': {
        const d = t.door;
        const inside = this.fd.rooms[this.roomAt(h.x)];
        if (d.sealed) { this.toast('Sealed! Hold out', 'bad'); this.sfx('door-kick-shove', { rate: 0.6, vol: 0.5 }); break; }
        if (d.kind === 'lockdown' && inside.door !== 'lockdown') { this.toast('Locked down: find the wall switch', 'bad'); break; }
        if (d.kind === 'vault' && inside.door !== 'vault') {
          if (!c.keys.includes('vaultKey')) { this.toast('The vault needs its key', 'bad'); this.sfx('switch-click'); break; }
          c.keys = c.keys.filter((k) => k !== 'vaultKey');
          this.openDoor(d, 'vault');
          this.toast('The vault key turns...', 'good');
          break;
        }
        if (d.kind !== 'door') { this.openDoor(d, d.kind); break; }
        h.state = 'creak'; h.stateT = 0; h.creakDoor = d; h.vx = 0;
        h.face = Math.sign(d.x - h.x) || h.face;
        d.state = 'ajar'; d.swing = 0; // swings slowly while the creak plays
        this.emit({ t: 'creak', x: d.x });
        break;
      }
      case 'lockdown': this.openLockdown(t.q); break;
      case 'takedown': {
        const z = t.z;
        if (!this.zombies.includes(z)) break;
        if (h.state === 'vent') { this.emit({ t: 'kickSwing', x: h.x, y: h.y, face: h.face }); this.emit({ t: 'finish', x: z.x, y: z.y - 4, type: z.type }); this.killZombie(z, 'finish', h.face); break; }
        this.startTakedown(z);
        break;
      }
      case 'trapSwitch': {
        this.sfx('switch-click');
        for (const tr of this.traps) if (tr.room === t.t.room) { const d = this.doors.find((q) => q.id === tr.door); if (d && d.state === 'closed') this.openDoor(d, 'lockdown'); }
        break;
      }
      case 'up': this.request = { t: t.f.roof ? 'roof' : 'up' }; break;
      case 'down': this.request = { t: 'down' }; break;
      case 'exit': this.request = { t: 'win' }; break;
      case 'shaft': this.request = { t: 'shaft' }; break;
      case 'balcony': this.sfx('jump'); this.request = { t: 'drop', entry: 'balcony', x: Math.round(h.x) }; break;
      case 'escDown': this.request = { t: 'drop', entry: 'escalator', x: t.f.to ?? t.f.x }; break;
      case 'escUp': this.request = { t: 'up', entry: 'escalator', x: t.f.to ?? t.f.x }; break;
      case 'hole': this.request = { t: 'drop', entry: 'breach', x: t.hole.x }; break;
      case 'fuse':
        if (!this.ctx.landingPowered) {
          this.request = { t: 'fuse' }; this.emit({ t: 'fuseFlip', x: t.f.x });
          // a survivor waiting in the landing joins once it's powered
          for (const v of this.survivors.slice()) if (v.why === 'landing') this.rescue(v);
        }
        break;
      case 'ride': this.request = { t: 'ride' }; break;
      case 'dead-elevator': this.toast('No power: flip the fuse box'); break;
      case 'big': this.toast('Too big to fit'); break;
      case 'ventIn':
        h.state = 'vent'; h.ventIdx = t.v.i; h.x = t.g.x; h.y = DUCT_H - 1; h.vx = 0; h.vy = 0;
        this.emit({ t: 'vent', x: h.x, in: true });
        for (const z of this.zombies) if (z.aware && z.vent === null) z.lost = 2.5;
        break;
      case 'ventOut':
        h.state = 'normal'; h.stateT = 0; h.x = t.g.x; h.y = DUCT_H + h.h + 1; h.vy = 40; h.vx = 0;
        this.emit({ t: 'vent', x: h.x, in: false });
        break;
      case 'loot': {
        const l = t.l;
        // issue #19: Vesper feeds on the dead; a snack or a medkit stays where it is, for the others
        if (l.kind !== 'crate' && h.def.noFood) { this.notForMe(l); break; }
        this.loot = this.loot.filter((q) => q !== l);
        if (l.restock) this.d.respawn.taken.push(l.id); else this.d.loot.push(l.id);
        if (l.kind === 'crate') {
          this.request = { t: 'supplies', amount: l.amount }; this.emit({ t: 'pickup', x: l.x, y: l.y - 8, text: `+${l.amount} supplies` });
          // issue #14: some crates hold a grenade too (seeded by the crate)
          if (crateGrenade(this.ctx.seed, l.id)) {
            if ((c.grenades || 0) < GRENADE_MAX) { c.grenades = (c.grenades || 0) + 1; this.sfx('grenade-pickup'); this.emit({ t: 'pickup', x: l.x, y: l.y - 18, text: '+1 grenade' }); this.toast(`+1 grenade (${c.grenades}/${GRENADE_MAX})`, 'good'); }
            else { this.dropItem({ kind: 'grenade', n: 1 }, l.x); this.toast(`A grenade: you carry ${GRENADE_MAX} already, it stays here`, 'info'); } // (review round 2: never lost)
          }
        }
        if (l.kind === 'snack') { this.request = { t: 'heal', amount: l.heal }; this.emit({ t: 'pickup', x: l.x, y: l.y - 8, text: 'Snack' }); }
        if (l.kind === 'medkit') { this.emit({ t: 'pickup', x: l.x, y: l.y - 8, text: 'Medkit' }); this.heal(4, 'Medkit'); }
        break;
      }
      case 'item': this.takeItem(t.it); break;
      case 'rescue': if (t.v.why !== 'landing') this.rescue(t.v); else this.toast('Flip the fuse box: they ride up with the power'); break;
      case 'cameras': this.useCameras(t.cam); break;
      case 'plans': this.usePlans(t.bp); break;
      case 'locker': this.openLocker(t.q); break;
      case 'tune': this.startTune(t.q); break;
      case 'bay': {
        if (!c.keys.includes('keycard')) { this.toast('The charging bay needs a keycard', 'bad'); this.sfx('switch-click'); break; }
        c.keys = c.keys.filter((k) => k !== 'keycard');
        t.b.on = true; this.useSwitch(t.b.id);
        this.sfx('keycard-beep'); this.sfx('robot-powerup', { delay: 0.3 });
        this.emit({ t: 'bayOn', x: t.b.x });
        this.rescue({ id: t.b.id, x: t.b.x, room: t.b.room, hero: rescueHero(this.tower, this.ctx.seed, { id: t.b.id, hero: t.b.hero, why: 'secret' }), why: 'secret' });
        break;
      }
      case 'coffin': {
        t.q.open = true; this.useSwitch(t.q.id);
        this.sfx('coffin-creak'); this.emit({ t: 'coffinOpen', x: t.q.x });
        this.rescue({ id: t.q.id, x: t.q.x, room: t.q.room, hero: rescueHero(this.tower, this.ctx.seed, { id: t.q.id, hero: t.q.hero, why: 'secret' }), why: 'secret' });
        break;
      }
    }
  }
  useSwitch(id) { this.switchesUsed.add(id); if (!this.d.switches.includes(id)) this.d.switches.push(id); }

  openDoor(d, how) {
    d.state = 'open'; d.panel.off = true; d.swing = 1;
    this.d.doors[d.id] = 'open';
    this.sfx(how === 'vault' ? 'vault-door' : 'lockdown-slam', { rate: how === 'vault' ? 1 : 1.3, vol: 0.8 });
    this.emit({ t: 'doorOpen', x: d.x, kind: how });
    const beyond = this.hero.x < d.x ? d.rooms[1] : d.rooms[0];
    this.revealRoom(beyond, 'soft');
  }
  openLockdown(q) {
    q.panel.off = true; q.shut = 0;
    if (!this.d.lockdownsOpen.includes(q.id)) this.d.lockdownsOpen.push(q.id);
    this.sfx('switch-click'); this.sfx('lockdown-slam', { rate: 1.3, vol: 0.6 });
    this.emit({ t: 'doorOpen', x: q.x, kind: 'lockdown' });
  }

  useCameras(cam) {
    this.useSwitch(cam.id);
    this.sfx('keycard-beep'); this.sfx('scan-pulse', { vol: 0.5 });
    const T = this.tower;
    const last = Math.min(this.H, this.n + cam.floors);
    if (T) for (let f = this.n + 1; f <= last; f++) {
      const m = T.mapOf(f);
      revealAll(m, T.fd(f));
      if (T.newRooms) for (const r of T.fd(f).rooms) T.newRooms.add(`${f}:${r.i}`);
      sense(T, f); // parts in the rooms the cameras show
    }
    // said plainly and held longer (request 85: it read as "nothing happened")
    this.toast(last > this.n ? `Cameras on: floors ${this.n + 1}-${last} below are now on your map` : 'Cameras on: no floors below to show', 'good', 5);
    this.emit({ t: 'cameras', x: cam.x, from: this.n + 1, to: last });
  }
  usePlans(bp) {
    this.useSwitch(bp.id);
    this.sfx('map-open');
    const T = this.tower;
    if (T) for (let f = 1; f <= this.H; f++) if (T.fd(f).zone === this.fd.zone) revealPlans(T.mapOf(f), T.fd(f));
    this.toast("Blueprints: the zone's vents and locked rooms", 'good');
  }
  openLocker(q) {
    q.open = true; this.useSwitch(q.id);
    this.sfx('vault-door', { rate: 1.6, vol: 0.6 });
    if (q.heavy) {
      const it = { id: `${q.id}-hv`, kind: 'heavy', type: q.heavy, x: q.x + this.hero.face * -0, room: q.room, dropped: true, roomId: q.room, ammo: ARSENAL[q.heavy].ammo };
      this.items.push(it);
      this.d.items.push({ id: it.id, kind: 'heavy', type: it.type, ammo: ARSENAL[it.type].ammo, roomId: q.room, x: Math.round(it.x) });
      this.toast(`Gun locker: ${ARSENAL[q.heavy].name}!`, 'good');
    } else {
      this.request = { t: 'supplies', amount: q.amount };
      this.emit({ t: 'pickup', x: q.x, y: ROOM_H - 30, text: `+${q.amount} supplies` });
    }
  }
  takeItem(it) {
    const c = this.crew;
    if (it.kind === 'heavy') return this.takeFound(it); // a found weapon (arsenalfloor.js): a swap if one's carried
    if (it.kind === 'grenade' && (c.grenades || 0) >= GRENADE_MAX) { this.toast(`You carry ${GRENADE_MAX} grenades already`, 'info'); return; }
    this.items = this.items.filter((q) => q !== it);
    if (it.dropped) this.d.items = this.d.items.filter((q) => q.id !== it.id);
    else this.d.loot.push(it.id);
    if (it.kind === 'grenade') { // a fallen survivor's grenades
      const n = Math.min(GRENADE_MAX - (c.grenades || 0), it.n || 1);
      c.grenades = (c.grenades || 0) + n;
      if (it.n > n) this.dropItem({ kind: 'grenade', n: it.n - n }, it.x);
      this.sfx('grenade-pickup'); this.emit({ t: 'pickup', x: it.x, y: ROOM_H - 14, text: `+${n} grenade${n > 1 ? 's' : ''}` });
      return;
    }
    if (it.kind === 'key') {
      c.keys.push(it.type);
      this.sfx('keycard-beep');
      this.emit({ t: 'pickup', x: it.x, y: ROOM_H - 14, text: it.type === 'keycard' ? 'Keycard' : 'Vault key' });
      this.toast(it.type === 'keycard' ? 'Keycard: for a charging bay in a robot lab' : 'Vault key: somewhere on this zone, a vault', 'good');
    }
  }
  dropItem(q, x) {
    const id = `${this.n}-it${this.d.items.length}-${Math.round(this.t * 60)}${(this._drops = (this._drops || 0) + 1) > 1 ? `-${this._drops}` : ''}`;
    const roomId = this.roomAt(x);
    const it = { id, ...q, x: Math.round(x), roomId };
    this.d.items.push(it);
    this.items.push({ ...it, room: roomId, dropped: true });
  }

  // A survivor joins the crew: voice line, portrait slide-in, "+1 crew".
  rescue(v) {
    this.survivors = this.survivors.filter((q) => q !== v);
    if (!this.d.rescued.includes(v.id)) this.d.rescued.push(v.id);
    const hero = v.hero;
    const T = this.tower;
    const c = T ? T.rescue(hero, this.n, v.id) : null;
    this.hero._victoryT = this.t;
    this.sfx('rescue-fanfare');
    // a newcomer says their own line in their own voice
    this.emit({ t: 'voice', hero: c ? voiceOf(c) : hero, kind: 'rescued' });
    this.emit({ t: 'rescue', hero, look: c ? lookOf(c) : hero, name: c ? c.name : HEROES[hero].name, line: (c ? linesOf(c) : HEROES[hero].lines).rescued, x: v.x, secret: SECRET_IDS.includes(hero), newcomer: !!(c && c.persona) });
    // the others still trapped here: who they are may have changed (a second of the same type)
    this.survivorLooks();
    // some survivors hand over a found weapon (decided when the tower was built)
    if (v.weapon && ARSENAL[v.weapon]) this.handOver(v.weapon, c ? c.name : HEROES[hero].name);
  }

  finishCreak() {
    const h = this.hero, d = h.creakDoor;
    h.state = 'normal'; h.stateT = 0; h.creakDoor = null;
    if (!d) return;
    d.state = 'open'; d.panel.off = true;
    this.d.doors[d.id] = 'open';
    const beyond = h.x < d.x ? d.rooms[1] : d.rooms[0];
    this.revealRoom(beyond, 'soft');
  }

  updateListen(inp, dt) {
    const h = this.hero;
    if (!(h.crouch && h.state === 'normal' && Math.abs(h.vx) < 5)) { if (h.listenT > 0) this.emit({ t: 'listenStop' }); h.listenT = 0; h.listenDoor = null; return; }
    // the same reach as the door's Use prompt: where "Open" shows, crouching listens
    const d = this.doors.find((q) => q.state === 'closed' && Math.abs(q.x - h.x) < 22);
    if (!d) { h.listenT = 0; h.listenDoor = null; return; }
    if (h.listenDoor !== d) { h.listenDoor = d; h.listenT = 0; h.listenDone = false; this.emit({ t: 'listenStart', x: d.x, beyond: this.beyond(d) }); }
    h.listenT += dt;
    if (h.listenT >= 1 && !h.listenDone) {
      h.listenDone = true;
      const room = this.beyond(d);
      const inRoom = this.zombies.filter((z) => this.roomAt(z.x) === room && z.vent === null);
      const awake = inRoom.filter((z) => !z.asleep).length;
      this.map.heard[d.id] = [inRoom.length, awake];
      const rs = this.d.respawn;
      if (rs && rs.on && rs.life === this.ctx.lifeNo) { rs.heard ||= {}; rs.heard[room] = inRoom.filter((z) => z.rsOf && !z.asleep).length; }
      // where each was when you heard it: outlines that fade (drawEcho, issue #25)
      this.echo = { room, from: d.x, at: this.t, who: inRoom.map((z) => ({ z, x: z.x, y: z.y, face: z.face, asleep: z.asleep, vx: z.vx })) };
      this.toast(inRoom.length ? `Groans: ${inRoom.length}, ${awake} awake` : 'Quiet', 'listen');
      this.emit({ t: 'listenDone', count: inRoom.length, awake });
    }
  }
  // The dark rooms you can see into from where you stand: next door, through a
  // door that's open (or kicked in, or an arch). Mostly rooms that filled up
  // again behind a door kicked in earlier (issue #25).
  seenInto() {
    const at = this.roomAt(this.hero.x), out = [];
    for (const d of this.doors) {
      if (d.panel && !d.panel.off && d.kind !== 'arch') continue;
      if (d.kind === 'cracked' && d.state === 'closed') continue;
      const i = d.rooms[0] === at ? d.rooms[1] : d.rooms[1] === at ? d.rooms[0] : -1;
      if (i >= 0 && !this.rooms[i].lit) out.push(i);
    }
    return out;
  }
  beyond(d) { return this.hero.x < d.x ? d.rooms[1] : d.rooms[0]; }

  updateVent(inp, dt) {
    const h = this.hero;
    const v = this.vents[h.ventIdx];
    h.ventIdx = v.i; // the joined run's own index (a tool may have set an old fd.vents one)
    let mv = 0;
    if (inp.held('left')) mv -= 1;
    if (inp.held('right')) mv += 1;
    if (mv) h.face = mv;
    h.vx = mv * VENT_SPEED;
    h.x = Math.max(v.x0 + 6, Math.min(v.x1 - 6, h.x + h.vx * dt));
    h.walkT += mv ? dt : 0;
    if (mv && Math.floor(h.walkT * 4) !== Math.floor((h.walkT - dt) * 4)) this.emit({ t: 'ventStep', x: h.x });
    // a crawler in the duct: shoot along it, or kick
    if ((inp.held('fire') || inp.pressed('fire')) && h.fireCd <= 0 && !this.found()) this.fire();
    if (h.burst > 0) this.burstStep(dt);
    if (inp.pressed('kick')) {
      const z = this.zombies.find((q) => q.vent === h.ventIdx && Math.abs(q.x - (h.x + h.face * 10)) < 14);
      this.emit({ t: 'kickSwing', x: h.x, y: h.y, face: h.face });
      if (z) { if (z.asleep) { this.emit({ t: 'finish', x: z.x, y: z.y - 4, type: z.type }); this.killZombie(z, 'finish', h.face); } else { this.damageZombie(z, 1, h.face, false, false, 0, true); z.x += h.face * 14; z.stun = 0.6; } }
    }
    // Down at a grate drops out too (crouching means nothing in a duct)
    if (inp.pressed('down')) {
      const g = v.grates.find((q) => Math.abs(q.x - h.x) < 12);
      if (g) { this.doUse({ k: 'ventOut', x: g.x, label: 'Drop out', d: Math.abs(g.x - h.x), g }); return; }
    }
    this.updateUse(inp, dt);
    // Seeing out of a vent: rooms under the duct light as you crawl over.
    const ri = this.roomAt(h.x);
    if (!this.rooms[ri].lit) this.revealRoom(ri, 'soft');
    h.lastRoom = ri;
  }

  // Issue #14: a hand grenade (carried, up to GRENADE_MAX): the same arc and blast as
  // Kaboom's launcher grenades, thrown a little softer
  throwGrenade() {
    const h = this.hero, c = this.crew;
    if (!(c.grenades > 0)) { if (!this._noNadeT || this.t - this._noNadeT > 1.5) { this._noNadeT = this.t; this.toast('No grenades: buy them in the Workshop or find them in crates', 'info'); } return; }
    if (h.state === 'vent') { this.toast('No room to throw in a vent', 'bad'); return; }
    c.grenades--;
    const x = this.muzzleX(h.x + h.face * 6, h.y - 18);
    this.grenades.push({ x, y: h.y - 20, vx: h.face * 120, vy: -170, t: 1.2, r: 32, dmg: 3, cluster: 0, rest: false, thrown: true });
    this.sfx('briefcase-whoosh', { rate: 1.2 });
    this.emit({ t: 'grenadeThrow', x, y: h.y - 20, face: h.face, left: c.grenades });
    this.noise(this.roomAt(h.x), 0, 'shot');
  }
  // ------------------------------------------------------------ specials
  special() {
    const h = this.hero, c = this.crew;
    const def = h.def;
    if (h.specialCd > 0) return;
    if (def.special === 'breach') return this.breach();
    if (def.special === 'patch') {
      if (c.patchFloor === this.n) { this.toast('Already patched up on this floor', 'bad'); return; }
      if (c.hearts >= maxHeartsOf(c)) { this.toast('Not a scratch on you', 'info'); return; }
      c.patchFloor = this.n; h.specialCd = 1;
      this.emit({ t: 'patch', x: h.x, y: h.y - 14 });
      this.heal(4, 'Patch up');
      return;
    }
    h.specialCd = def.specialCd;
    if (def.special === 'roll') { h.state = 'roll'; h.stateT = 0; h.invuln = Math.max(h.invuln, 0.4); this.emit({ t: 'roll', x: h.x, y: h.y, face: h.face }); }
    if (def.special === 'slam') { h.state = 'slam'; h.stateT = 0; h.slamHit = new Set(); this.emit({ t: 'slam', x: h.x, y: h.y, face: h.face }); }
    if (def.special === 'smoke') {
      this.smoke = { x: h.x, y: h.y - 10, r: 24, t: 3 };
      for (const z of this.zombies) if (z.aware && Math.abs(z.x - h.x) < 160) z.lost = 3;
      this.emit({ t: 'smoke', x: h.x, y: h.y - 10 });
    }
    if (def.special === 'elbow') {
      h.state = 'elbow'; h.stateT = 0; h.vy = -230; h.onGround = false;
      this.emit({ t: 'jump', x: h.x, y: h.y });
      this.sfx('roll-whoosh', { rate: 0.8 });
    }
    if (def.special === 'shield') { h.shield = 3; this.sfx('shield-hum'); this.emit({ t: 'shield', x: h.x, y: h.y - 14 }); }
    if (def.special === 'mist') {
      h.state = 'mist'; h.stateT = 0; h.mistDoor = null; h.mistPast = 0; h.crouch = false; h.h = HERO_H;
      this.sfx('mist-whoosh'); this.emit({ t: 'mist', x: h.x, y: h.y - 12, face: h.face });
    }
  }

  // Nick's elbow drop lands: stuns everything close.
  elbowLand() {
    const h = this.hero;
    this.endState();
    this.sfx('elbow-drop');
    this.emit({ t: 'elbow', x: h.x, y: h.y });
    this.hitStop = 0.06;
    for (const z of this.zombies.slice()) {
      if (z.vent !== null || Math.abs(z.x - h.x) > 44 || Math.abs(z.y - h.y) > 24) continue;
      z.stun = Math.max(z.stun, 1.5); z.asleep = false; z.aware = true; z.charge = null;
      z.vx = Math.sign(z.x - h.x || 1) * 80;
      this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
      this.damageZombie(z, 1, Math.sign(z.x - h.x) || 1, true);
    }
    this.noise(this.roomAt(h.x), 0, 'elbow');
  }

  // Vesper's mist dash: untouchable, through one ordinary closed door (never
  // a lockdown, locked, vault or sealed one), landing in the next room.
  mistStep(dt) {
    const h = this.hero;
    h.vx = h.face * 200; h.vy = 0;
    const passable = this.doors.filter((d) => d.state === 'closed' && d.kind === 'door' && !d.sealed && (!h.mistDoor || d === h.mistDoor));
    for (const d of passable) d.panel.off = true;
    stepBody(h, this.world, dt, { noGravity: true });
    for (const d of passable) d.panel.off = false;
    if (!h.mistDoor) {
      const d = passable.find((q) => Math.abs(q.x - h.x) < 8);
      if (d) { h.mistDoor = d; this.emit({ t: 'mistDoor', x: d.x }); }
    }
    const pastDoor = h.mistDoor && (h.x - h.mistDoor.x) * h.face > 16;
    const inDoor = this.doors.some((d) => d.state === 'closed' && Math.abs(d.x - h.x) < 3 + h.w / 2);
    if ((h.stateT >= 0.45 && !inDoor && (!h.mistDoor || pastDoor)) || (h.hitWall && !inDoor) || h.stateT > 1.2) {
      h.state = 'normal'; h.stateT = 0; h.vx = h.face * 40;
      this.emit({ t: 'mistEnd', x: h.x, y: h.y - 12 });
      if (h.mistDoor) { const into = this.roomAt(h.x); if (!this.rooms[into].lit) this.revealRoom(into, 'soft'); }
    }
  }

  // Kaboom's breach charge (2 a life): blows a hole to drop one floor. Refused
  // (a red X) where the room below has no way out: over landings, the street
  // floor, atriums, vaults, trap rooms and set pieces.
  breach() {
    const h = this.hero, c = this.crew;
    if (h.state !== 'normal' || !h.onGround) return;
    if ((c.charges || 0) <= 0) { this.toast('No breach charges left', 'bad'); this.sfx('empty-click'); return; }
    const why = this.breachRefused(h.x);
    if (why) {
      this.breachX = { x: h.x, t: 2 };
      this.toast(`Can't breach here: ${why}`, 'bad');
      this.sfx('empty-click');
      this.emit({ t: 'breachRefused', x: h.x });
      return;
    }
    c.charges--;
    h.specialCd = 1.4;
    h.state = 'plant'; h.stateT = 0;
    this.charges.push({ x: Math.round(h.x), t: 1.0 });
    this.sfx('breach-beep');
    this.toast(`Fire in the hole! (${c.charges} left)`, 'alarm');
  }
  breachRefused(x) {
    const T = this.tower;
    if (this.n >= this.H) return 'the street is below';
    const here = this.fd.rooms[this.roomAt(x)];
    if (here.noBreach) return here.tpl === 'landing' ? 'a relay landing' : 'not in here';
    const below = T ? T.fd(this.n + 1) : null;
    if (!below) return 'nothing below';
    if (below.hand === 'street' || this.n + 1 === this.H) return 'the street floor is below';
    const bi = below.rooms.findIndex((r) => x >= r.x0 && x < r.x1);
    const br = below.rooms[bi];
    if (!br) return 'nothing below';
    if (br.noBreach) return br.tpl === 'landing' ? 'a landing below' : br.door === 'vault' ? 'a vault below' : br.door === 'lockdown' ? 'a sealed room below' : br.x?.atrium ? 'an atrium below' : 'a set piece below';
    if (this.doors.some((d) => Math.abs(d.x - x) < 16)) return 'too close to a door';
    if (this.features.some((f) => ['stairsUp', 'stairsDown', 'shaft', 'elevator', 'fuse'].includes(f.t) && Math.abs(f.x - x) < 18)) return 'too close to the stairs';
    if (below.rooms.some((r) => r.features.some((f) => Math.abs(f.x - x) < 18))) return 'stairs below';
    if (!reachesExit(below, 'std', bi, x) || !reachesExit(below, 'u9', bi, x)) return 'no way out below';
    return null;
  }
  updateCharges(dt) {
    for (const ch of this.charges) {
      const before = ch.t;
      ch.t -= dt;
      if (Math.floor(before * 5) !== Math.floor(ch.t * 5) && ch.t > 0) this.emit({ t: 'beep', x: ch.x, y: ROOM_H - 4 });
      if (ch.t > 0) continue;
      ch.done = true;
      this.explode(ch.x, ROOM_H - 6, 32, 0, 'breach', { heroSafe: true });
      this.holes.push({ x: ch.x });
      this.d.breaches.push(`${this.roomAt(ch.x)}@${ch.x}`);
      this.emit({ t: 'hole', x: ch.x });
      const h = this.hero;
      if (!h.dead && h.state !== 'vent' && Math.abs(h.x - ch.x) < 12 && h.y > ROOM_H - 4) this.request = { t: 'drop', entry: 'breach', x: ch.x };
    }
    this.charges = this.charges.filter((q) => !q.done);
  }

  slamHits() {
    const h = this.hero;
    for (const d of this.doors) {
      if (d.state !== 'closed' || (d.kind !== 'door' && d.kind !== 'cracked') || d.sealed) continue;
      const dx = (d.x - h.x) * h.face;
      if (dx > 0 && dx < 12) { if (d.kind === 'cracked') this.breakWall(d, h.face); else this.kickDoor(d, h.face); this.endState(); return; }
    }
    for (const z of this.zombies) {
      if (z.vent !== null || h.slamHit.has(z) || Math.abs(z.x - h.x) > 12 || Math.abs(z.y - h.y) > 20) continue;
      h.slamHit.add(z);
      if (z.type !== 'brute') { z.vx = h.face * 220; z.knock = 0.3; }
      z.stun = Math.max(z.stun, 0.6);
      this.damageZombie(z, 1, h.face, false);
      this.emit({ t: 'shove', x: z.x, y: z.y - 12, face: h.face });
      this.hitStop = 0.03;
    }
  }

  // ------------------------------------------------------------ hurt / death
  hurtHero(halves, killer, fromX = null, o = {}) {
    const h = this.hero;
    if (h.dead || this.ctx.god) return false;
    if (h.state === 'roll' || h.state === 'mist') return false;
    if (!o.soft && h.invuln > 0) return false;
    if (h.shield > 0) { this.emit({ t: 'shieldHit', x: h.x, y: h.y - 14 }); this.sfx('shield-hum', { rate: 1.4, vol: 0.5, max: 1 }); return false; }
    this.ctx.crew.hearts -= halves;
    if (!o.soft) { h.invuln = o.invuln || 1; this.hitStop = Math.max(this.hitStop, 0.05); } // the hit lands with a beat
    const dir = fromX === null ? -h.face : Math.sign(h.x - fromX) || 1;
    if (h.state !== 'vent' && !o.soft) { h.vx = dir * (o.knock || 120); h.vy = Math.min(h.vy, -90); }
    if (h.state === 'creak') { h.state = 'normal'; if (h.creakDoor) this.finishCreak(); }
    if (h.tune) { this.emit({ t: 'tuneCancel', x: h.tune.q.x }); h.tune = null; } // a hit cancels the Tune in ring
    this.emit({ t: 'hurt', x: h.x, y: h.y - 14, halves, glass: !!o.glass, soft: !!o.soft });
    if (this.ctx.crew.hearts <= 0) {
      this.ctx.crew.hearts = 0;
      // Dead Man's Switch: a fight death Overloads on its own
      if (blackbox.deadMans() && progress.deadMansOn && this.crew.deadMans !== false && !this.inLanding(h.x)) { this.overload(killer); return true; }
      h.dead = true; h.killer = killer;
      if (h.state !== 'vent') h.state = 'dead'; // a body in a vent rises under the nearest grate
      this.emit({ t: 'heroDie', x: h.x, y: h.y, killer });
      this.request = { t: 'death', killer };
    }
    return true;
  }

  // The hold is done: freeze for the scan beat (0.4 s), then overload().
  startOverload() {
    const h = this.hero;
    if (this.scanBeat > 0 || h.dead) return;
    h.overloadT = 1.5;
    this.scanBeat = SCAN_BEAT;
    this.emit({ t: 'overloadScan', x: h.x, y: h.y, r: blackbox.overloadR(), dur: SCAN_BEAT });
  }
  overload(auto = null) {
    const h = this.hero;
    h.overloadT = 0;
    // The final full scan: the whole floor's layout and every enemy on it.
    for (const r of this.rooms) { if (!r.lit) { r.lit = true; r.fade = 0; this.map.seen.add(r.i); this.map.newThisLife.add(`${this.n}:${r.i}`); } }
    for (const r of this.fd.rooms) this.map.known.add(r.i);
    this.map.scanned = true;
    const T = this.tower;
    if (blackbox.deepPulse() && T) for (const f of [this.n - 1, this.n + 1]) {
      if (f < 1 || f > this.H) continue;
      revealAll(T.mapOf(f), T.fd(f));
      if (T.newRooms) for (const r of T.fd(f).rooms) T.newRooms.add(`${f}:${r.i}`);
      sense(T, f, 'scan');
    }
    sense(T, this.n, 'scan'); // every part on the floor, hidden rooms too
    this.emit({ t: 'overload', x: h.x, y: h.y - 14, line: h.def.lines.overload, auto: !!auto });
    if (auto) this.toast("Dead Man's Switch!", 'alarm');
    const k0 = this.kills || 0;
    this.explode(h.x, h.y - 10, blackbox.overloadR(), 0, 'overload');
    // the black box bonus: +5 once per blast that killed at least one
    if ((this.kills || 0) > k0) this.paySupplies(PAY.overload, h.x, h.y - 30, { label: 'BLACK BOX +5' });
    h.dead = true; h.killer = auto ? `${auto} (Overload)` : 'Overload';
    if (h.state !== 'vent') h.state = 'dead'; // in a vent, keys and weapon drop at the nearest grate (play.finishDeath)
    this.ctx.crew.hearts = 0;
    this.slowmo = { t: 0.5, scale: 0.3 };
    this.request = { t: 'death', killer: auto || 'Overload', overload: true };
  }

  // ------------------------------------------------------------ zombies
  // spare: a shove, which never takes the last hit point
  damageZombie(z, dmg, dir, noisy = true, silentKill = false, heal = 0, spare = false) {
    // a frozen zombie shatters on any hit (never a brute: freeze only slows one)
    if (z.mob || z.elite) { const m = this.mobHit(z, dmg, dir, spare); if (m === null) return; dmg = m; }
    if (z.frozen > 0 && z.type !== 'brute' && !z.boss && !spare) { z.hp = 0; this.emit({ t: 'shatter', x: z.x, y: z.y }); this.killZombie(z, 'shatter', dir); return; }
    if (z.stun > 0) dmg *= 2;
    const hp0 = z.hp;
    z.hp -= dmg;
    if (spare) z.hp = Math.max(z.hp, Math.min(hp0, 1));
    z.flash = 0.08;
    if (!z.aware && !z.asleep) { z.aware = true; z.alert = 0.25; this.emit({ t: 'notice', x: z.x, y: z.y - z.h, id: z.id }); }
    if (z.asleep) { z.asleep = false; z.aware = true; z.alert = 0.3; this.emit({ t: 'wake', x: z.x, y: z.y - z.h, id: z.id }); }
    this.emit({ t: 'hit', x: z.x, y: z.y - z.h / 2, dir, type: z.type });
    if (z.boss) this.afterHit(z);
    if (z.hp <= 0) {
      this.killZombie(z, silentKill ? 'finish' : 'shot', dir);
      if (heal && this.crew.hearts > 0 && this.crew.hearts < maxHeartsOf(this.crew)) { this.crew.hearts = Math.min(maxHeartsOf(this.crew), this.crew.hearts + heal); this.emit({ t: 'heal', x: this.hero.x, y: this.hero.y - 20, halves: heal, drain: true, fromX: z.x, fromY: z.y - 12 }); }
    }
  }

  killZombie(z, how, dir = 1) {
    if (!this.zombies.includes(z)) return;
    this.zombies = this.zombies.filter((q) => q !== z);
    this.killPay(z, how);
    if (how === 'shot') this.hitStop = Math.max(this.hitStop, 0.035); // a beat on every kill
    // a bloater always bursts into acid (a silent finish too)
    if (z.type === 'bloater' && z.vent === null) {
      this.acid.push({ x: z.x, t: ACID_S });
      this.emit({ t: 'acid', x: z.x, y: z.y });
      this.sfx('bloater-pop');
    }
    if (z.type === 'brute' && how !== 'finish') { this.slowmo = { t: 0.4, scale: 0.3 }; this.emit({ t: 'bigDeath', x: z.x, y: z.y - 20 }); }
    // the new zombies: elites' bursts and clouds, the mascot's shambler, variant drops, bosses and their adds
    if ((z.mob || z.elite || z.variant || z.add) && this.mobDie(z, how, dir) === 'stop') {
      if (z.add) { this.emit({ t: 'zdie', x: z.x, y: z.y, type: z.type, how, dir, party: z.party, variant: z.variant }); this.kills = (this.kills || 0) + 1; }
      return;
    }
    // the last zombie in a room after a real fight (2+ fell there): a slow-motion beat
    if (z.vent === null) {
      const ri = this.roomAt(z.x);
      this.roomKills = this.roomKills || {};
      this.roomKills[ri] = (this.roomKills[ri] || 0) + 1;
      if (this.roomKills[ri] >= 2 && !this.slowmo && !this.hero.dead && !this.zombies.some((q) => q.vent === null && this.roomAt(q.x) === ri)) {
        this.slowmo = { t: 0.45, scale: 0.35 };
        this.emit({ t: 'roomClear', x: z.x, y: z.y - z.h - 8 });
      }
    }
    if (z.horde || z.wave) { this.emit({ t: 'zdie', x: z.x, y: z.y, type: z.type, how, dir, party: z.party, hero: z.hero }); this.kills = (this.kills || 0) + 1; return; }
    if (z.risenOf) {
      z.risenOf.dead = true;
      // a risen survivor drops their keys, found weapon and vehicle parts, by the one rule for death drops
      const r = z.risenOf;
      const hadParts = (r.parts || []).length, hadNades = r.grenades > 0;
      this.dropGear(z, r);
      if ((r.keys || []).length || r.heavy || hadParts || hadNades) this.toast(`${r.name || 'Their'} gear dropped`, 'good');
      r.keys = []; r.heavy = null; if (r.parts) r.parts = [];
    } else if (z.driftOf) z.driftOf.dead = true;
    else if (z.rsOf) this.rsDead(z);
    else this.d.dead.push(z.id);
    this.emit({ t: 'zdie', x: z.x, y: z.y, type: z.type, how, dir, party: z.party, hero: z.hero, id: z.id, variant: z.variant, elite: z.elite });
    this.kills = (this.kills || 0) + 1;
    if (this.zombies.length === 0 && this.rooms.every((r) => r.lit)) this.emit({ t: 'floorClear' });
  }

  // ------------------------------------------------------------ kill pay
  // GAME_DESIGN.md "Kill pay, exact": ordinary 1, respawned 0.5, elite 3,
  // boss 25; nothing for risen crew, boss adds, siege waves and the Street
  // horde after the first attempt (or first walk in), swarm and mascot extras, turret kills.
  // Kills within 2 s chain: the 3rd x1.25, the 4th and on x1.5.
  killBase(z) {
    if (this._turretHit) return 0;
    if (z.risenOf || z.add) return 0;
    if (z.boss) return PAY.boss;
    if (z.wave) return (this.siege?.attempt || 1) > 1 ? 0 : PAY.ordinary;
    // the horde pays once a tower: not after a death on the Street, nor on walking back in
    if (z.horde) return ((this.ctx.streetAttempt || 0) > 0 && this.fd.setPiece === 'street') || (this.horde && this.horde.attempt > 1) ? 0 : PAY.ordinary;
    if (z.driftOf && z.driftOf.src === 'swarm') return /-sw0$/.test(z.id) ? PAY.ordinary : 0;
    if (z.driftOf && z.driftOf.src === 'mascot') return 0;
    if (z.rsOf) return PAY.respawned;
    if (z.elite) return PAY.elite;
    return PAY.ordinary;
  }
  killPay(z, how) {
    const c = (this.payChain ||= { n: 0, t: -9 });
    c.n = this.t - c.t <= PAY_CHAIN_GAP ? c.n + 1 : 1; c.t = this.t;
    const base = this.killBase(z);
    if (!base) return 0;
    void how;
    return this.paySupplies(base * chainMult(c.n), z.x, z.y - (z.h || 24) - 4, { chain: c.n });
  }
  // supplies straight into the survivor's pocket (fractions kept until banked)
  paySupplies(amt, x, y, o = {}) {
    const T = this.tower;
    if (!T || !T.out || !(amt > 0)) return 0;
    T.out.supplies = Math.round((T.out.supplies + amt) * 1000) / 1000;
    this.paid = (this.paid || 0) + amt;
    this.emit({ t: 'killPay', x, y, amt, total: T.out.supplies, chain: o.chain || 0, label: o.label || null });
    return amt;
  }
  // a respawned zombie down; the room's whole refill down: "Room swept" +3
  rsDead(z) {
    const rs = this.d.respawn, q = z.rsOf;
    rs.dead.push(z.id);
    const dead = new Set(rs.dead);
    if (!(rs.swept ||= []).includes(q.room) && this.rsCrowd.filter((o) => o.room === q.room).every((o) => dead.has(o.id))) {
      rs.swept.push(q.room);
      this.paySupplies(PAY.swept, z.x, z.y - (z.h || 24) - 14, { label: 'ROOM SWEPT +3' });
    }
  }

  canSee(z, h) {
    if (h.state === 'vent' || h.dead || h.state === 'mist') return false;
    if (this.smoke && Math.abs(h.x - this.smoke.x) < this.smoke.r) return false;
    const dx = h.x - z.x;
    if (Math.sign(dx) !== z.face && Math.abs(dx) > 6) return false;
    if (Math.abs(dx) > 150 || Math.abs(h.y - z.y) > 50) return false;
    const zr = this.roomAt(z.x), hr = this.roomAt(h.x);
    if (Math.abs(zr - hr) > 1) return false;
    return this.clearBetween(z.x, h.x);
  }

  // issue #10: the ambusher's tell (a twitch and a groan), then it rises over its desk and lunges
  updateAmbush(dt) {
    const a = this.ambusher, h = this.hero;
    if (!a) return;
    if (a.state === 'hidden') {
      if (h.dead || h.state === 'vent' || h.state === 'mist' || this.roomAt(h.x) !== a.room || Math.abs(h.x - a.x) > AMBUSH_NEAR || Math.abs(h.y - ROOM_H) > 40) return;
      a.state = 'tell'; a.t = 0; a.face = Math.sign(h.x - a.x) || a.face;
      this.sfx('zombie-groan', { rate: 1.25, vol: 0.9, max: 1 });
      this.emit({ t: 'ambushTell', x: a.x, y: ROOM_H - a.top, id: a.id });
      return;
    }
    a.t += dt;
    if (a.state === 'tell' && a.t >= AMBUSH_TELL) { a.state = 'rise'; a.t = 0; this.sfx('runner-screech', { rate: 0.9, max: 1 }); }
    if (a.state === 'rise' && a.t >= AMBUSH_RISE) {
      // up and over: a real zombie now, saved like a drift-in
      const q = { id: a.id, type: a.type, roomId: a.room, x: a.x, dead: false, seen: true, src: 'ambush', face: a.face };
      this.d.drift.push(q);
      const z = this.makeZombie({ id: q.id, type: q.type, x: a.x, room: a.room, asleep: false, awake: true, face: a.face });
      z.driftOf = q; z.seen = true; z.aware = true; z.alert = 0;
      z.face = Math.sign(h.x - a.x) || a.face; z.y = ROOM_H - a.top; z.onGround = false; z.vx = z.face * 110; z.vy = -70; z.knock = 0.3; // off the desk's top at the hero
      z.biteCd = Math.max(z.biteCd, 0.35);
      this.zombies.push(z);
      this.emit({ t: 'ambushRise', x: a.x, y: ROOM_H - a.top, id: a.id });
      this.ambusher = null;
    }
  }

  updateZombies(dt) {
    const h = this.hero;
    this.updateAmbush(dt);
    const hr = this.roomAt(h.x);
    for (const z of this.zombies.slice()) {
      z.flash = Math.max(0, z.flash - dt);
      z.biteCd = Math.max(0, z.biteCd - dt);
      z.lungeCd = Math.max(0, z.lungeCd - dt);
      z.chargeCd = Math.max(0, z.chargeCd - dt);
      // a drift-in or risen body counts as seen once it's in view
      if (!z.seen && (z.driftOf || z.risenOf) && !h.dead && this.rooms[this.roomAt(z.x)].lit && Math.abs(z.x - h.x) < 200 && this.clearBetween(z.x, h.x)) {
        z.seen = true; if (z.driftOf) z.driftOf.seen = true; if (z.risenOf) z.risenOf.seen = true;
      }
      if (z.vent !== null) { this.ventZombie(z, dt); continue; }
      // held still for the beat of a takedown
      if (z.held) { if (h.state === 'takedown' && h.tdZ === z) { z.vx = 0; stepBody(z, this.world, dt); continue; } z.held = false; }
      // frozen, pinned, pulled, dancing to a boombox, burning (arsenalfloor.js)
      if (z.ceiling) { this.bossStep(z, h, dt); continue; } // the Specimen hangs from the ceiling: nothing moves it
      if (this.arsenalZ(z, dt)) continue;
      if (z.boss) { this.bossStep(z, h, dt); continue; } // bosses in their arena (mobsfloor.js)
      // jolted by Patch's paddles: held where it stands (a Code Blue shove still slides), no bite
      if (z.jolt > 0) { z.jolt -= dt; if (z.knock > 0) { z.knock -= dt; z.vx *= 0.9; } else z.vx = 0; stepBody(z, this.world, dt); continue; }
      const T = ZT[z.type];
      const zr = this.roomAt(z.x);
      if (z.stun > 0) {
        z.stun -= dt;
        z.vx *= 0.9;
        stepBody(z, this.world, dt);
        continue;
      }
      if (z.knock > 0) { z.knock -= dt; z.vx *= 0.92; stepBody(z, this.world, dt); continue; }
      if (z.asleep) {
        // Wakes after 3 s with the hero within 64 px in its room (on the teaching
        // floors only noise wakes it: a new player stops to read the signs).
        const near = !this.fd.hand?.startsWith?.('teach') && !h.dead && h.state !== 'vent' && zr === hr && Math.abs(h.x - z.x) < 64 && Math.abs(h.y - z.y) < 50;
        z.wakeT = near ? z.wakeT + dt : Math.max(0, z.wakeT - dt * 0.5);
        if (z.wakeT >= 3) this.wake(z, 'near');
        z.vx = 0;
        stepBody(z, this.world, dt);
        continue;
      }
      if (z.alert > 0) { z.alert -= dt; z.vx = 0; stepBody(z, this.world, dt); if (z.aware && !h.dead) z.face = Math.sign(h.x - z.x) || z.face; continue; }
      // the screamer's shriek: winds up, then wakes the rooms either side
      if (z.shriek > 0) {
        z.shriek -= dt; z.vx = 0; stepBody(z, this.world, dt);
        if (z.shriek <= 0) {
          z.shrieked = true;
          this.emit({ t: 'shriek', x: z.x, y: z.y - z.h, id: z.id });
          this.sfx('screamer-shriek', { vol: 1.2 });
          this.noise(zr, 1, 'shriek');
          this.toast('A screamer woke the rooms next door', 'alarm');
        }
        continue;
      }
      if (!z.aware) {
        // Awake but unaware: idles, turns now and then, notices what it faces.
        if (this.canSee(z, h)) {
          z.notice += dt;
          if (z.notice >= 0.5) { z.aware = true; z.alert = 0.1; this.emit({ t: 'notice', x: z.x, y: z.y - z.h, id: z.id }); }
        } else z.notice = Math.max(0, z.notice - dt);
        // Bumping into it from behind: it turns.
        if (!h.dead && h.state !== 'vent' && Math.abs(h.x - z.x) < 8 && Math.abs(h.y - z.y) < 20 && h.state !== 'kick') { z.face = Math.sign(h.x - z.x) || z.face; }
        z.turnT -= dt;
        if (z.turnT <= 0) { z.turnT = 3 + this.rng.next() * 4; if (this.rng.chance(0.4)) z.face = -z.face; z.wanderDir = this.rng.chance(0.5) ? z.face : 0; z.wanderT = 1 + this.rng.next(); }
        z.wanderT -= dt;
        z.vx = z.wanderT > 0 ? z.wanderDir * T.wander : 0;
        if (z.vx) z.face = Math.sign(z.vx);
        stepBody(z, this.world, dt);
        if (z.hitWall) { z.wanderDir = -z.wanderDir; }
        continue;
      }
      // Aware: chase.
      if (z.lost > 0) {
        z.lost -= dt;
        z.vx = 0;
        if (z.lost <= 0 && (h.state === 'vent' || h.dead)) { z.aware = false; z.notice = 0; }
        stepBody(z, this.world, dt);
        continue;
      }
      if (h.dead || h.state === 'vent') { z.lost = 2; z.charge = null; continue; }
      const dx = h.x - z.x;
      const adx = Math.abs(dx);
      if (z.type === 'screamer' && !z.shrieked && this.canSee(z, h)) { z.shriek = SCREAM_WIND; z.vx = 0; this.emit({ t: 'shriekWind', x: z.x, y: z.y - z.h, id: z.id }); continue; }
      if (z.type === 'brute' && this.bruteStep(z, h, dt)) continue;
      if (z.mob && this.mobStep(z, h, dt)) continue;
      z.face = Math.sign(dx) || z.face;
      // issue #12: a runner that has bitten backs off a step before it comes again (it faces you, walking backwards)
      if (z.backoff > 0) { z.backoff -= dt; z.vx = -z.face * RUNNER_BACKOFF_V + this.spread(z); stepBody(z, this.world, dt); continue; }
      // Bite: wind up, then bite if the hero is still in the mouth.
      if (z.bite > 0) {
        z.bite -= dt;
        z.vx = 0;
        if (z.bite <= 0) {
          if (this.inMouth(z, h)) { if (this.hurtHero(z.type === 'swarm' || z.type === 'runner' ? 1 : 2, ZOMBIE_NAMES[z.shownType] || cap(z.shownType), z.x)) { this.emit({ t: 'bite', x: h.x, y: h.y - 14 }); if (z.elite) this.biteFx(z); } }
          z.biteCd = 0.9;
          if (z.type === 'runner') this.runnerBackoff(z);
        }
        stepBody(z, this.world, dt);
        continue;
      }
      if (this.inMouth(z, h, 3) && z.biteCd <= 0 && z.lunge <= 0) { z.bite = 0.3; this.emit({ t: 'biteWind', x: z.x, y: z.y - z.h, id: z.id }); continue; }
      if (z.type === 'runner') {
        if (z.lunge > 0) {
          z.lunge -= dt;
          if (this.inMouth(z, h, 2)) { if (this.hurtHero(1, 'Runner', z.x)) { this.emit({ t: 'bite', x: h.x, y: h.y - 14 }); if (z.elite) this.biteFx(z); } z.lunge = 0; z.biteCd = 0.9; this.runnerBackoff(z); }
        } else if (adx > 24 && adx < 60 && z.onGround && z.lungeCd <= 0 && Math.abs(h.y - z.y) < 30 && !this.zombies.some((o) => o !== z && o.lunge > 0 && Math.abs(o.x - z.x) < 20)) { // one lunge at a time from a pack
          z.lunge = 0.45; z.lungeCd = 1.4; z.vy = -150; z.vx = z.face * 190;
          this.emit({ t: 'lunge', x: z.x, y: z.y, id: z.id });
        }
      }
      // a rager runs 1.3x, never faster than the hero's 90
      if (z.lunge <= 0) z.vx = (z.type === 'runner' ? adx > RUNNER_STOP && !this.queued(z, dx) : adx > 6) ? z.face * (z.elite === 'rager' ? Math.min(90, T.speed * 1.3) : T.speed) * (z.slow > 0 ? 0.5 : 1) : 0;
      if (z.type === 'runner' && z.lunge <= 0) z.vx += this.spread(z);
      stepBody(z, this.world, dt);
    }
  }
  // issue #12: a runner that bit (or lunged into you) backs off for a moment and
  // can't lunge straight back in, so a bitten survivor can always get away
  runnerBackoff(z) { z.backoff = RUNNER_BACKOFF; z.lungeCd = Math.max(z.lungeCd, RUNNER_BACKOFF + 0.8); z.biteCd = Math.max(z.biteCd, RUNNER_BACKOFF + 0.3); }
  // two runners standing in each other step apart (a push the walls and doors still stop)
  spread(z) {
    let v = 0;
    for (const o of this.zombies) {
      if (o === z || o.vent !== null || o.type !== 'runner' || o.asleep) continue;
      const d = z.x - o.x;
      if (Math.abs(d) < 7 && Math.abs(o.y - z.y) < 12) v += (Math.sign(d) || (z.id < o.id ? -1 : 1)) * 45;
    }
    return v;
  }
  // runners don't pile into one spot: one waits while another awake chaser is just
  // ahead of it on the way to the hero (within 9 px), so a pack strings out instead of stacking
  queued(z, dx) {
    const dir = Math.sign(dx);
    for (const o of this.zombies) {
      if (o === z || o.vent !== null || o.asleep || !o.aware || o.boss || o.dead) continue;
      const ahead = (o.x - z.x) * dir;
      if (ahead > 0 && ahead < 9 && Math.abs(o.y - z.y) < 12) return true;
    }
    return false;
  }

  // The brute: winds up, charges in a line, knocks you back, smashes doors,
  // stuns itself on a wall. Returns true while it's busy charging.
  bruteStep(z, h, dt) {
    const dx = h.x - z.x, adx = Math.abs(dx);
    if (z.charge) {
      const c = z.charge;
      c.t += dt;
      if (c.t < c.wind) { z.vx = 0; stepBody(z, this.world, dt); return true; } // the wind-up
      z.vx = c.dir * BRUTE_CHARGE * (z.slow > 0 ? 0.5 : 1); z.face = c.dir; // a frozen-slowed brute charges at half speed
      // a closed ordinary door in the way: smashed flat
      const door = this.doors.find((d) => d.state === 'closed' && d.kind === 'door' && !d.sealed && (d.x - z.x) * c.dir > 0 && (d.x - z.x) * c.dir < z.w / 2 + 6);
      if (door) { this.kickDoor(door, c.dir, 'brute'); this.sfx('door-smash'); this.emit({ t: 'shake', mag: 4 }); }
      stepBody(z, this.world, dt);
      const hb = aabb(h), zb = aabb(z);
      // it charges head down: a well-timed jump clears it (play-test: the window was
      // ~0.1 s; with the box 12 px lower and charges starting 44+ px away it's ~0.2 s)
      if (!h.dead && h.state !== 'vent' && overlap(hb, { ...zb, x0: zb.x0 - 2, x1: zb.x1 + 2, y0: zb.y0 + 12 })) {
        if (this.hurtHero(3, 'Brute', z.x, { knock: 260, invuln: 1.5 })) { h.vy = -160; this.emit({ t: 'bruteHit', x: h.x, y: h.y - 14, dir: c.dir }); this.sfx('door-kick-shove', { rate: 0.7 }); }
        // fun pass: the ram leaves it dazed (a window to hit back, double damage like any stun),
        // and no brute on the floor starts another charge for a moment, so two can't take turns
        z.charge = null; z.chargeCd = 2.4; z.vx = 0; z.stun = 1.1; this.bruteRest = 1.6;
        this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
        return true;
      }
      if (z.hitWall) { z.charge = null; z.chargeCd = 2.5; z.stun = 1; this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id }); this.emit({ t: 'shake', mag: 3 }); this.sfx('door-kick-shove', { rate: 0.6 }); return true; }
      if (c.t > c.wind + 1.3) { z.charge = null; z.chargeCd = 1.6; }
      return true;
    }
    if (z.chargeCd <= 0 && !(this.bruteRest > 0) && adx > 44 && adx < 200 && Math.abs(h.y - z.y) < 24 && Math.abs(this.roomAt(h.x) - this.roomAt(z.x)) <= 1 && this.lineToHero(z, h)
      && !this.zombies.some((o) => o !== z && o.type === 'brute' && o.charge)) { // one charge at a time
      // from a dark room or the next room over (through a door) it winds up longer,
      // and the screen warns where it's coming from
      const zr = this.roomAt(z.x), unseen = zr !== this.roomAt(h.x) || !this.rooms[zr]?.lit;
      z.charge = { t: 0, dir: Math.sign(dx) || z.face, wind: BRUTE_WIND + (unseen ? 0.3 : 0) };
      z.face = z.charge.dir;
      this.emit({ t: 'bruteWind', x: z.x, y: z.y - z.h, id: z.id, dir: z.charge.dir, unseen });
      this.sfx('brute-roar', { max: 1 });
      return true;
    }
    return false;
  }
  // a brute charges through ordinary doors, so only walls and lockdowns stop the line
  lineToHero(z, h) {
    const lo = Math.min(z.x, h.x), hi = Math.max(z.x, h.x);
    if (this.lockdowns.some((q) => !q.panel.off && q.x > lo && q.x < hi)) return false;
    return !this.doors.some((d) => d.x > lo && d.x < hi && d.state === 'closed' && (d.kind !== 'door' || d.sealed));
  }

  // A crawler in a vent: wakes and comes for a hero in the same duct.
  ventZombie(z, dt) {
    const h = this.hero;
    const v = this.vents[z.vent];
    const same = h.state === 'vent' && h.ventIdx === z.vent && !h.dead;
    if (z.stun > 0) { z.stun -= dt; return; }
    if (z.jolt > 0) { z.jolt -= dt; return; }
    if (z.asleep) { if (same && Math.abs(h.x - z.x) < 40) this.wake(z, 'near'); return; }
    if (z.alert > 0) { z.alert -= dt; return; }
    if (!same) { z.vx = 0; return; }
    z.aware = true;
    const dx = h.x - z.x;
    z.face = Math.sign(dx) || z.face;
    if (Math.abs(dx) > 9) { z.vx = z.face * 32; z.x = Math.max(v.x0 + 6, Math.min(v.x1 - 6, z.x + z.vx * dt)); }
    else {
      z.vx = 0;
      if (z.biteCd <= 0) { z.biteCd = 1; if (this.hurtHero(2, 'Crawler (in a vent)', z.x, { soft: false })) this.emit({ t: 'bite', x: h.x, y: h.y - 6 }); }
    }
  }

  inMouth(z, h, slack = 0) {
    if (h.state === 'vent' || h.dead || h.state === 'mist') return false;
    // never through a closed door or a shut lockdown (the mouth reaches past a door panel)
    if (!this.clearBetween(z.x, h.x)) return false;
    const top = z.y - z.h;
    let y0 = top + 1, y1 = top + 13;
    if (z.type === 'brute') { y0 = top + 8; y1 = top + 30; }
    if (z.type === 'crawler' || z.type === 'swarm') { y0 = top - 2; y1 = top + 10; }
    const reach = z.type === 'brute' ? 16 : 13;
    const mouth = { x0: z.face > 0 ? z.x : z.x - reach - slack, x1: z.face > 0 ? z.x + reach + slack : z.x, y0, y1 };
    return overlap(mouth, aabb(h));
  }

  // ------------------------------------------------------------ bullets
  updateBullets(dt) {
    const out = [];
    for (const b of this.bullets) {
      if (b.homing) this.home(b, dt);
      const step = Math.hypot(b.vx, b.vy) * dt;
      const ox = b.px ?? b.x, oy = b.py ?? b.y;
      b.x += b.vx * dt; b.y += b.vy * dt; b.travelled += step;
      b.px = b.x; b.py = b.y;
      let dead = b.travelled > b.range;
      if (b.vent) {
        const v = this.vents[this.hero.ventIdx] || ducts(this.fd).runs.find((q) => b.x >= q.x0 && b.x <= q.x1);
        if (!v || b.x < v.x0 || b.x > v.x1) dead = true;
        if (!dead) for (const z of this.zombies) if (z.vent !== null && Math.abs(z.x - b.x) < z.w / 2 + 1) { this.damageZombie(z, b.dmg, Math.sign(b.vx), !b.silent); dead = true; break; }
        if (!dead) out.push(b);
        continue;
      }
      // swept: the shot stops at the first wall, door or prop on its path this step
      const wall = dead ? null : this.shotSolid(ox, oy, b.x, b.y);
      // a zombie between the start of the step and that wall is still hit
      const zHits = [];
      if (!dead) for (const z of this.zombies) {
        if (z.vent !== null || (b.hitSet && b.hitSet.has(z))) continue;
        const t = segBox(ox, oy, b.x, b.y, aabb(z));
        if (t !== null && (!wall || t <= wall.t)) zHits.push({ z, t });
      }
      zHits.sort((a, c) => a.t - c.t);
      if (wall) { b.x = wall.x; b.y = wall.y; }
      const stopAtWall = () => { dead = true; if (b.rocket) this.rocketBoom(b); else this.emit({ t: 'spark', x: b.x - Math.sign(b.vx) * 2, y: b.y, dir: -Math.sign(b.vx) }); };
      if (!dead && b.from === 'hero') {
        if (!dead) for (const { z, t } of zHits) {
          if (b.rocket) { b.x = ox + (b.x - ox) * t; b.y = oy + (b.y - oy) * t; this.rocketBoom(b); dead = true; break; }
          const unaware = z.asleep || !z.aware;
          const dmg = b.dmg * (b.unawareX2 && unaware ? 2 : 1);
          if (z.mob && this.mobBlocks(z, Math.sign(b.vx))) { this._blocked = false; dead = true; break; } // a riot shield stops it (pierce too)
          const kb = z.type === 'brute' ? 0.2 : immovable(z) ? 0 : 1;
          z.vx += Math.sign(b.vx) * b.knock * kb; z.knock = Math.max(z.knock, immovable(z) ? 0 : 0.08);
          this.damageZombie(z, dmg, Math.sign(b.vx), !b.silent, b.silent && unaware, b.heal);
          if (this._blocked) { this._blocked = false; dead = true; break; }
          if (b.hitSet && b.hitSet.size < b.pierce) { b.hitSet.add(z); this.emit({ t: 'pierce', x: b.x, y: b.y }); continue; }
          dead = true; break;
        }
        // swept like the walls: a drum resting against a door (or rolling at the shot) is still hit
        const d = dead ? null : this.drumOnShot(ox, oy, b, wall);
        if (d) { if (b.rocket) this.rocketBoom(b); else this.lightDrum(d, 0.1, 0); dead = true; }
        if (!dead) for (const t of this.turrets) {
          if (t.on && Math.abs(b.x - t.box) < 5 && Math.abs(b.y - (ROOM_H - 26)) < 7) { this.turretOff(t); dead = true; break; }
        }
      }
      if (!dead && wall) stopAtWall();
      if (!dead && b.from === 'turret') {
        const h = this.hero;
        const hb = aabb(h);
        if (h.state !== 'vent' && b.x >= hb.x0 && b.x <= hb.x1 && b.y >= hb.y0 && b.y <= hb.y1) { this.hurtHero(2, 'Turret', b.x - b.vx * 0.05); dead = true; }
        if (!dead) for (const z of this.zombies) {
          if (z.vent !== null) continue;
          const box = aabb(z);
          if (b.x >= box.x0 && b.x <= box.x1 && b.y >= box.y0 && b.y <= box.y1) { this._turretHit = true; this.damageZombie(z, 1, Math.sign(b.vx)); this._turretHit = false; dead = true; break; }
        }
      }
      if (!dead) out.push(b);
    }
    this.bullets = out;
  }
  // bats steer for the nearest zombie in front
  home(b, dt) {
    let best = null, bd = 1e9;
    for (const z of this.zombies) {
      if (z.vent !== null) continue;
      const dx = z.x - b.x, dy = (z.y - z.h / 2) - b.y;
      if (dx * Math.sign(b.vx) < -4 || !this.clearBetween(b.x, z.x)) continue;
      const d = Math.hypot(dx, dy);
      if (d < bd && d < 110) { bd = d; best = { dx, dy, d }; }
    }
    if (!best) return;
    const sp = Math.hypot(b.vx, b.vy) || 150;
    const tx = best.dx / best.d * sp, ty = best.dy / best.d * sp;
    b.vx += (tx - b.vx) * Math.min(1, dt * 8); b.vy += (ty - b.vy) * Math.min(1, dt * 8);
  }
  rocketBoom(b) { this.explode(b.x - Math.sign(b.vx) * 3, b.y, b.r || 48, 0, 'rocket', { heroDmg: 4, bruteDmg: 8 }); }

  // Grenades: a lobbed arc, a fixed 1.2 s fuse with a blinking light.
  updateGrenades(dt) {
    for (const g of this.grenades) {
      g.t -= dt;
      if (!g.rest) {
        g.vy += 600 * dt;
        const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
        const hit = this.world.solids.find((s) => !s.off && nx >= s.x0 && nx <= s.x1 && ny >= s.y0 && ny <= s.y1);
        if (hit) {
          if (g.y <= hit.y0 + 1 && g.vy > 0) { g.y = hit.y0 - 1; g.vy = -g.vy * 0.3; g.vx *= 0.6; if (Math.abs(g.vy) < 30) { g.rest = true; g.vy = 0; } }
          else { g.vx = -g.vx * 0.4; }
        } else {
          // a zombie stops it dead (it still waits for its fuse)
          const z = this.zombies.find((q) => q.vent === null && Math.abs(q.x - nx) < q.w / 2 && ny > q.y - q.h && ny < q.y);
          if (z) { g.vx = 0; g.vy = Math.max(0, g.vy); }
          g.x = nx; g.y = ny;
        }
        for (const p of this.world.plats) if (g.vy > 0 && g.x > p.x0 && g.x < p.x1 && g.y >= p.y && g.y - g.vy * dt <= p.y) { g.y = p.y - 1; g.vy = -g.vy * 0.3; g.vx *= 0.6; if (Math.abs(g.vy) < 30) { g.rest = true; g.vy = 0; } }
      } else { g.vx *= 0.9; g.x += g.vx * dt; }
      if (g.t <= 0) {
        g.done = true;
        if (g.gravity) this.gravityWell(g);
        else if (g.cluster) for (let k = 0; k < g.cluster; k++) this.later(0.08 * k, () => this.explode(g.x + (k - 1) * 22, g.y - 4, g.r, 0, 'grenade', { dmg: g.dmg, heroDmg: 1 }));
        else this.explode(g.x, g.y - 4, g.r, 0, 'grenade', { dmg: g.dmg, heroDmg: 2 });
      }
    }
    this.grenades = this.grenades.filter((g) => !g.done);
    if (this.timers) {
      for (const tm of this.timers) { tm.t -= dt; if (tm.t <= 0) { tm.done = true; tm.fn(); } }
      this.timers = this.timers.filter((tm) => !tm.done);
    }
    this.updateCharges(dt);
    for (const a of this.acid) a.t -= dt;
    this.acid = this.acid.filter((a) => a.t > 0);
  }
  later(t, fn) { (this.timers ||= []).push({ t, fn }); }

  // ------------------------------------------------------------ drums & blasts
  lightDrum(d, delay, chain) {
    if (d.state !== 'ok') return;
    d.state = 'fuse'; d.fuse = delay; d.chain = chain;
    this.emit({ t: 'fuse', x: d.x, y: d.y - 8, r: DRUM_R });
  }
  updateDrums(dt) {
    for (const d of this.drums) {
      if (d.state !== 'fuse') continue;
      d.fuse -= dt;
      if (d.fuse <= 0) {
        d.state = 'gone';
        (this.d.drums = this.d.drums || []).push(d.id);
        this.explode(d.x, d.y - 8, DRUM_R, d.chain, 'drum');
      }
    }
    this.drums = this.drums.filter((d) => d.state !== 'gone');
  }
  // Every blast: fixed radius and damage (o.dmg: a grenade's 3, else a kill);
  // the hero takes o.heroDmg (drums 4 halves) unless heroSafe or the Overload.
  explode(x, y, r, chain, cause, o = {}) {
    this.emit({ t: 'boom', x, y, r, chain, cause });
    // a hidden ambusher behind its desk dies in a blast too (review round 2): saved like a dead drift-in
    { const a = this.ambusher; if (a && Math.abs(a.x - x) <= r + 8) { this.d.drift.push({ id: a.id, type: a.type, roomId: a.room, x: a.x, dead: true, seen: true, src: 'ambush', face: a.face }); this.ambusher = null; this.emit({ t: 'zdie', x: a.x, y: ROOM_H, type: a.type, how: 'blast', dir: Math.sign(a.x - x) || 1, id: a.id }); this.kills = (this.kills || 0) + 1; } }
    const big = cause === 'overload' ? 2 : r <= 32 ? 0.6 : 1;
    this.scorch.push([Math.round(x), big]);
    (this.d.scorch = this.d.scorch || []).push([Math.round(x), big]);
    if (chain >= 2 && cause === 'drum') this.slowmo = { t: 0.4, scale: 0.3 };
    this._blast = true;
    for (const z of this.zombies.slice()) {
      const zy = z.vent !== null ? DUCT_H - 5 : z.ceiling ? Math.max(z.y - z.h, Math.min(z.y, y)) : z.y - 12; // the Specimen: its nearest sac
      const zx = z.ceiling ? Math.max(z.x - z.w / 2, Math.min(z.x + z.w / 2, x)) : z.x;
      if (Math.hypot(zx - x, zy - y) > r) continue;
      // a boss is never knocked about or killed outright: a blast takes a chunk
      if (z.boss) { this.damageZombie(z, cause === 'overload' ? Math.ceil(z.maxHp * 0.3) : o.bruteDmg || o.dmg || 10, Math.sign(z.x - x) || 1, true); continue; }
      if (z.type === 'mascot' && o.dmg && z.hp > o.dmg) { this.damageZombie(z, o.dmg, Math.sign(z.x - x) || 1, true); continue; }
      // (a brute is never knocked about; a rocket hurts one badly but only the One-Liner kills it outright)
      if (o.dmg && z.hp > o.dmg) { if (z.type !== 'brute') { z.vx += Math.sign(z.x - x) * 120; z.knock = 0.2; } this.damageZombie(z, o.dmg, Math.sign(z.x - x) || 1, true); continue; }
      if (o.bruteDmg && z.type === 'brute' && z.hp > o.bruteDmg) { this.damageZombie(z, o.bruteDmg, Math.sign(z.x - x) || 1, true); continue; }
      z.hp = 0; this.killZombie(z, 'blast', Math.sign(z.x - x) || 1);
    }
    this._blast = false;
    this.blastDesk(x, y, r, o);
    const h = this.hero;
    if (cause !== 'overload' && !o.heroSafe && Math.hypot(h.x - x, h.y - 13 - y) <= r) this.hurtHero(o.heroDmg ?? 4, 'Explosion', x);
    for (const d of this.drums) {
      if (d.state === 'ok' && Math.hypot(d.x - x, d.y - 8 - y) <= r) this.lightDrum(d, this.rng.range(0.12, 0.3), chain + 1);
    }
    for (const d of this.doors) {
      if (d.state === 'closed' && d.kind === 'cracked' && Math.abs(d.x - x) <= r && y > DOOR_TOP - 20) { this.breakWall(d, Math.sign(d.x - x) || 1, 'blast'); continue; }
      if (d.state === 'closed' && d.kind === 'door' && !d.sealed && Math.abs(d.x - x) <= r && y > DOOR_TOP - 20) {
        d.state = 'kicked'; d.panel.off = true; this.d.doors[d.id] = 'kicked';
        this.emit({ t: 'doorKick', x: d.x, dir: Math.sign(d.x - x) || 1, id: d.id, blast: true });
        this.revealRoom(d.rooms[0]); this.revealRoom(d.rooms[1]);
      }
    }
    for (const t of this.turrets) if (t.on && Math.abs(t.x - x) <= r) this.turretOff(t);
    for (const tk of this.tanks) if (!tk.burst && Math.abs(tk.x - x) <= r) this.burstTank(tk);
    this.noise(this.roomAt(x), 1, 'boom');
  }

  // ------------------------------------------------------------ turrets
  turretOff(t) {
    t.on = false;
    this.d.turretsOff.push(t.id);
    this.emit({ t: 'turretOff', x: t.x, y: t.y });
  }
  updateTurrets(dt) {
    const h = this.hero;
    for (const t of this.turrets) {
      if (!t.on) continue;
      const room = this.fd.rooms[t.room];
      // Sweep, then lock on to anything moving in its room.
      t.ang += t.sweep * dt * 0.8;
      if (t.ang > 1) { t.ang = 1; t.sweep = -1; }
      if (t.ang < 0) { t.ang = 0; t.sweep = 1; }
      const targets = [];
      if (!h.dead && h.state !== 'vent' && h.state !== 'mist' && h.x > room.x0 && h.x < room.x1 && (Math.abs(h.vx) > 4 || !h.onGround)) targets.push(h);
      for (const z of this.zombies) if (z.vent === null && z.x > room.x0 && z.x < room.x1 && Math.abs(z.vx) > 4) targets.push(z);
      t.cd -= dt;
      const tg = targets[0] || null;
      if (tg && !t.target) { t.lock = 0.5; this.emit({ t: 'beep', x: t.x, y: t.y }); }
      t.target = tg;
      if (tg) {
        t.lock -= dt;
        if (t.lock <= 0 && t.cd <= 0) {
          t.cd = 0.45;
          const ty = tg.y - tg.h / 2;
          const dx = tg.x - t.x, dy = ty - t.y, m = Math.hypot(dx, dy) || 1;
          this.bullets.push({ x: t.x + dx / m * 6, y: t.y + dy / m * 6, vx: dx / m * 260, vy: dy / m * 260, dmg: 1, range: 300, travelled: 0, from: 'turret' });
          this.emit({ t: 'turretShot', x: t.x, y: t.y });
        }
      }
    }
  }

  // ------------------------------------------------------------ security & set pieces
  updateSecurity(dt) {
    this.alarmT = Math.max(0, this.alarmT - dt);
    for (const q of this.lockdowns) if (!q.panel.off && q.shut > 0 && (q.shut -= dt) <= 0) this.openLockdown(q);
    const h = this.hero;
    // Containment Breach: a tank bursts a bloater as you pass
    if (!h.dead && h.state !== 'vent') for (const tk of this.tanks) if (!tk.burst && Math.abs(h.x - tk.x) < 34 && this.roomAt(h.x) === tk.room) this.burstTank(tk);
  }
  burstTank(tk) {
    tk.burst = true;
    if (!this.d.burst.includes(tk.id)) this.d.burst.push(tk.id);
    this.sfx('glass-crunch', { vol: 1.2 }); this.sfx('bloater-pop', { rate: 0.7 });
    this.emit({ t: 'tankBurst', x: tk.x, y: ROOM_H - 24 });
    const q = { id: `${tk.id}-b`, type: 'bloater', roomId: tk.room, x: tk.x, dead: false, seen: true, src: 'tank', face: Math.sign(this.hero.x - tk.x) || 1 };
    this.d.drift.push(q);
    const z = this.makeZombie({ id: q.id, type: 'bloater', x: tk.x, room: tk.room, asleep: false, awake: true, face: q.face });
    z.driftOf = q; z.seen = true; z.alert = 0.5;
    this.zombies.push(z);
  }

  // The Alarm Siege: entering the copy room seals it (the one door that
  // doesn't open from inside); 3 waves of 4, due at 0, 15 and 30 s (each
  // after a 1 s telegraph); a wave cleared early brings the next 3 s later.
  // It lifts at 45 s, or sooner once every wave is dead. Waves never land on
  // the hero: they come in at the sealed shutters or the ceiling panel at least
  // 64 px away, after 1 s of pounding with "!" where they'll come in, and
  // can't bite for their first 0.5 s. Dying mid-siege: its waves are gone and
  // it starts over on the next entry.
  updateSiege(dt) {
    const s = this.siege, h = this.hero;
    if (!s || s.state === 'done') return;
    const room = this.fd.rooms[s.room], n = s.waves.length;
    for (const d of this.doors) if (d.pound > 0) d.pound = Math.max(0, d.pound - dt);
    if (s.state === 'idle') {
      if (h.dead || h.state === 'vent' || h.x < room.x0 + 20 || h.x > room.x1 - 20) return;
      s.state = 'on'; s.t = 0; s.wave = 0; s.warned = -1; s.cleared = -1; s.spots = null; s.next = s.waves[0] + SIEGE_WARN;
      s.attempt = (this.d.siegeAttempt = (this.d.siegeAttempt || 0) + 1);
      s.rng = new Rng(hash(this.ctx.seed, 'set', this.n, s.attempt));
      for (const d of this.doors) if (d.rooms.includes(s.room)) {
        d.sealed = true; d.wasState = d.state; d.state = 'closed'; d.panel.off = false; d.swing = 0;
        // a body caught in the doorway is pushed into the room
        for (const z of this.zombies) if (Math.abs(z.x - d.x) < 6) z.x = d.x + (d.rooms[0] === s.room ? -8 : 8);
      }
      this.sfx('lockdown-slam'); this.sfx('tripwire-alarm');
      // (no toast: the LOCKDOWN! banner says it, in one wording)
      this.emit({ t: 'siegeStart', x: room.x0 + room.w / 2, of: n, liftAt: s.liftAt });
      return;
    }
    if (h.dead) return;
    s.t += dt;
    // the telegraph: a second of pounding at the spots they'll come in by
    if (s.wave < n && s.warned !== s.wave && s.t >= s.next - SIEGE_WARN) {
      s.warned = s.wave; s.spots = this.siegeSpots(room); s.poundT = 0;
      for (const d of this.doors) if (d.sealed && s.spots.some((x) => Math.abs(x - d.x) < 32)) d.pound = SIEGE_WARN;
      this.emit({ t: 'siegeWarn', n: s.wave + 1, of: n, spots: s.spots.slice(), x: room.x0 + room.w / 2, counted: s.cleared === s.wave - 1 && s.wave > 0 });
    }
    if (s.warned === s.wave && s.wave < n) {
      s.poundT -= dt;
      if (s.poundT <= 0) { s.poundT = 0.33; this.sfx('door-kick', { vol: 0.55, rate: 0.7 }); for (const x of s.spots) this.emit({ t: 'pound', x }); }
    }
    if (s.wave < n && s.t >= s.next) {
      // still clear of the hero? (they may have walked over): else the farthest spots
      const spots = s.spots.some((x) => Math.abs(x - h.x) < SIEGE_CLEAR) ? this.siegeSpots(room) : s.spots;
      const kinds = ['shambler', 'shambler', 'runner', 'screamer'];
      for (let k = 0; k < s.perWave; k++) {
        const from = spots[(s.wave + k) % spots.length];
        const type = s.rng.pick(kinds);
        let x = Math.max(room.x0 + 10, Math.min(room.x1 - 10, from + s.rng.int(-10, 10)));
        if (Math.abs(x - h.x) < SIEGE_CLEAR) x = from;
        const z = this.makeZombie({ id: `siege-${s.attempt}-${s.wave}-${k}`, type, x, room: s.room, asleep: false, awake: true, face: Math.sign(h.x - from) || 1, wave: true });
        z.alert = 0.4 + k * 0.1; z.shrieked = true;
        z.biteCd = Math.max(z.biteCd || 0, 0.5); z.lungeCd = Math.max(z.lungeCd || 0, 0.5); // no bite for their first 0.5 s
        this.zombies.push(z);
        this.emit({ t: 'waveIn', x: z.x, y: ROOM_H - 10 });
      }
      // (no toast: the WAVE n / 3 plate and banner say it)
      this.emit({ t: 'siegeWave', n: s.wave + 1, of: n, x: room.x0 + room.w / 2 });
      s.wave++; s.spots = null;
      s.next = s.wave < n ? s.waves[s.wave] + SIEGE_WARN : Infinity;
    }
    const left = this.zombies.some((z) => z.wave);
    // a wave cleared before the next is due: the next comes in 3 s (counted down)
    if (s.wave > 0 && s.wave < n && !left && s.cleared !== s.wave - 1 && s.warned !== s.wave) {
      s.cleared = s.wave - 1;
      s.next = Math.min(s.next, s.t + SIEGE_GAP);
      this.emit({ t: 'siegeCleared', n: s.wave, of: n, in: s.next - s.t, x: room.x0 + room.w / 2 });
    }
    if (s.t >= s.liftAt || (s.wave >= n && !left)) {
      s.state = 'done'; this.d.setPiece = 'done';
      for (const d of this.doors) if (d.sealed) { d.sealed = false; d.pound = 0; d.state = 'open'; d.panel.off = true; d.swing = 1; this.d.doors[d.id] = this.d.doors[d.id] === 'kicked' ? 'kicked' : 'open'; }
      this.sfx('lockdown-slam', { rate: 1.3 }); this.sfx('rescue-fanfare', { vol: 0.6 });
      // the copy room's reward: a found weapon drops where the lockdown held (arsenal.js picked it)
      if (s.reward && ARSENAL[s.reward]) { this.dropItem({ kind: 'heavy', type: s.reward, ammo: ARSENAL[s.reward].ammo }, s.rewardX ?? room.x0 + room.w / 2); this.toast(`The lockdown cabinet opens: ${ARSENAL[s.reward].name}`, 'good'); } // (no name pop over the hero: the Take prompt names it)
      this.emit({ t: 'siegeEnd', x: room.x0 + room.w / 2, doors: this.doors.filter((d) => d.rooms.includes(s.room)).map((d) => d.x), early: s.t < s.liftAt });
    }
  }
  // where a wave comes in: the room's spots at least 64 px from the hero (the
  // sealed shutters, the ceiling panel), else the one farthest from them
  siegeSpots(room) {
    const s = this.siege, h = this.hero;
    const all = (s.waveFrom.length ? s.waveFrom : [room.x0 + 14, room.x1 - 14]).map((x) => Math.max(room.x0 + 10, Math.min(room.x1 - 10, x)));
    const ok = all.filter((x) => Math.abs(x - h.x) >= SIEGE_CLEAR);
    return ok.length ? ok : [all.reduce((b, x) => (Math.abs(x - h.x) > Math.abs(b - h.x) ? x : b), all[0])];
  }
  siegeInfo() {
    const s = this.siege;
    if (!s || s.state !== 'on') return null;
    const left = this.zombies.some((z) => z.wave);
    return { left: Math.max(0, s.liftAt - s.t), wave: Math.min(s.waves.length, s.wave + (left ? 0 : 1)), of: s.waves.length };
  }
  siegeLeft() { const s = this.siege; return s && s.state === 'on' ? Math.max(0, s.liftAt - s.t) : null; }

  // ------------------------------------------------------------ the Street Doors horde
  updateHorde(dt) {
    const hd = this.horde;
    if (!hd || this.hero.dead) return;
    if (!hd.started) {
      if (this.roomAt(this.hero.x) >= hd.room) { hd.started = true; hd.attempt = (this.d.hordeAttempt = (this.d.hordeAttempt || 0) + 1); hd.rng = new Rng(hash(this.ctx.seed, 'set', this.n, this.ctx.streetAttempt || 0)); this.toast('Here they come!', 'alarm'); this.emit({ t: 'horde' }); }
      return;
    }
    if (hd.left <= 0) return;
    hd.t -= dt;
    if (hd.t > 0) return;
    hd.t = hd.rng.range(0.5, 1.1);
    const left = hd.k % 2 === 0;
    const type = hd.rng.chance(0.3) ? 'runner' : 'shambler';
    const x = left ? 14 : FLOOR_W - 14;
    const z = this.makeZombie({ id: `h-${hd.k}`, type, x, room: left ? 0 : this.fd.rooms.length - 1, asleep: false, awake: true, face: left ? 1 : -1, horde: true });
    z.aware = true;
    this.zombies.push(z);
    hd.k++; hd.left--;
  }

  // What the HUD can show beyond hearts (play.js may read it; fx.js draws a fallback row).
  hudInfo() {
    const c = this.crew;
    return {
      heavy: this.foundInfo(),
      keys: c.keys.slice(), grenades: c.grenades || 0, charges: this.hero.def.special === 'breach' ? c.charges || 0 : null,
      patchUsed: this.hero.def.special === 'patch' ? c.patchFloor === this.n : null,
      siege: this.siegeInfo(), shield: this.hero.shield, medkit: !!c.medkit, boss: this.bossInfo(), burning: this.burnHero > 0,
      weapon: this.weapon().name, parts: this.convoyInfo().carried,
    };
  }

  // ------------------------------------------------------------ saving
  captureZombies() {
    const d = this.d;
    d.woken = [];
    d.moved = {};
    if (d.respawn) { d.respawn.woken = []; d.respawn.moved = {}; d.respawn.calm = []; }
    const calm = [];
    for (const z of this.zombies) {
      if (z.horde || z.wave || z.add || z.boss) continue;
      if (z.risenOf) { z.risenOf.x = Math.round(z.x); z.risenOf.roomId = this.roomAt(z.x); continue; }
      if (z.driftOf) { z.driftOf.x = Math.round(z.x); z.driftOf.roomId = this.roomAt(z.x); continue; }
      if (z.rsOf) {
        const rs = this.d.respawn, q = z.rsOf;
        if ((q.asleep && !z.asleep) || (!q.asleep && z.aware)) { rs.woken.push(z.id); if (!z.aware) rs.calm.push(z.id); }
        if (Math.abs(q.x - z.x) > 2) rs.moved[z.id] = [this.roomAt(z.x), Math.round(z.x)];
        continue;
      }
      const orig = this.fd.zombies.find((q) => q.id === z.id);
      if (orig && orig.asleep && !z.asleep) { d.woken.push(z.id); if (!z.aware) calm.push(z.id); }
      else if (orig && !orig.asleep && z.aware) d.woken.push(z.id);
      if (orig && Math.abs(orig.x - z.x) > 2) d.moved[z.id] = [this.roomAt(z.x), Math.round(z.x)];
    }
    // when and in which life this was written (the next survivor, or a return
    // after AWAY_MS, finds the awake ones wandering again)
    d.wander = { life: this.ctx.lifeNo, t: Math.round(this.tower?.stats?.timeMs ?? 0), calm };
  }

  captureDelta() {
    const d = this.d;
    this.captureZombies();
    this.saveBoss();
    this.saveDrums();
    // a siege (or a boss arena's seal) in progress isn't saved: its doors go back as they were
    for (const dr of this.doors) if (dr.sealed && dr.wasState && dr.wasState !== 'closed') d.doors[dr.id] = dr.wasState === 'kicked' ? 'kicked' : 'open';
    d.known = [...this.map.known];
    d.peek = [...this.map.peek];
    d.intel = { ...this.map.intel };
    return d;
  }
}

// Who a trapped survivor is (issue #18: a secret hero is in a tower at most
// once). Nick on his floor, UNIT-9 in the charging bay and Vesper in the
// coffin are themselves unless they're already in this tower's crew (a
// starting crew member, or an older save): then whoever is trapped there is a
// seeded pick of the other types. A random roll of a found secret goes to the
// other types while that hero is in the crew or their own spot is in this
// tower (every generated tower has all three), so they're met there, once.
const OWN_SPOT = { nick: 'nick', unit9: 'robotLab', vesper: 'vault' };
export function rescueHero(T, seed, v) {
  const crew = (T && T.crew) || [];
  const types = progress.rescueTypes();
  const plain = () => { const p = types.filter((q) => !SECRET_IDS.includes(q)); return p[hash(seed, 'rescue2', v.id) % p.length]; };
  const has = (h) => crew.some((c) => c.hero === h);
  if (v.why === 'nick') return has('nick') ? plain() : 'nick';
  if (v.why === 'secret') return SECRET_IDS.includes(v.hero) && has(v.hero) ? plain() : v.hero;
  const t = types[hash(seed, 'rescue', v.id) % types.length];
  const P = T && T.gen && T.gen.placements;
  if (SECRET_IDS.includes(t) && (has(t) || (P && P[OWN_SPOT[t]] != null))) return plain();
  return t;
}

// Where a fallen survivor's body rises: in the room (and part of it) where
// they fell, the nearest spot at least RISE_CLEAR px from the stairs, lifts,
// shafts, escalators, grates and the floor's ways in, clear of solid props and
// the doorways. A room too small for that hands the body to a neighbour; at
// worst it takes the clearest spot. Deterministic (no stream): replays match.
export const RISE_CLEAR = 48;
const WAY_T = ['stairsUp', 'stairsDown', 'exit', 'elevator', 'escTop', 'escBottom', 'shaft', 'fuse'];
export function riseSpot(fd, roomId, x, extra = []) {
  const ways = [fd.arrivalX, fd.downX, ...extra].filter((w) => w != null);
  for (const r of fd.rooms) for (const q of r.features) if (WAY_T.includes(q.t)) ways.push(q.x);
  for (const v of fd.vents || []) for (const g of v.grates) ways.push(g.x);
  const clear = (c) => ways.reduce((m, w) => Math.min(m, Math.abs(w - c)), 999);
  const inRoom = (ri, near) => {
    const r = fd.rooms[ri]; if (!r) return null;
    const regs = r.regions && r.regions.length ? r.regions : [{ x0: r.x0, x1: r.x1 }];
    const reg = ri === roomId ? (regs.find((g) => near >= g.x0 && near < g.x1) || regs[0]) : regs[near < r.x0 ? 0 : regs.length - 1];
    const lo = Math.max(r.x0, reg.x0) + 16, hi = Math.min(r.x1, reg.x1) - 16;
    let best = null;
    for (let c = Math.ceil(lo); c <= hi; c += 2) {
      if (r.props.some((p) => p.solid && c > p.x0 - 8 && c < p.x1 + 8)) continue;
      const k = clear(c), score = (k >= RISE_CLEAR ? 10000 : k * 10) - Math.abs(c - near);
      if (!best || score > best.score) best = { x: c, roomId: ri, score, ok: k >= RISE_CLEAR };
    }
    return best;
  };
  const own = inRoom(roomId, x);
  if (own && own.ok) return own;
  // never into a neighbour behind a special door (the vault, a trap room), a hidden room or a part of
  // a room nobody can walk into: the next survivor could not get to the body; the own room's clearest spot is kept instead
  const open = (ri) => { const r = fd.rooms[ri]; return !!r && !r.door && !r.hidden; };
  const nb = [roomId - 1, roomId + 1].filter(open).map((ri) => inRoom(ri, x)).filter((b) => b && b.ok && reachedFromEntries(fd, 'std', b.roomId, b.x)).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  return nb || own || { x: Math.round(x), roomId };
}

Object.assign(Floor.prototype, arsenalMethods, mobsMethods, drumsMethods, convoyMethods);
Floor.prototype.ZT = ZT;

export function emptyDelta() {
  return {
    seen: [], known: [], peek: [], intel: null, heard: {}, doors: {}, dead: [], woken: [], moved: {}, drift: [], loot: [],
    turretsOff: [], lockdownsOpen: [], switches: [], breaches: [], rescued: [], deaths: [],
    risen: [], items: [], setPiece: null, burst: [], drums: [], drumAt: {}, scorch: [], siegeAttempt: 0, wander: null,
    boss: null, swarmDone: false, mobLoot: [], armsRoll: 0,
  };
}

// Segment (xa,ya)->(xb,yb) against a box: the entry fraction t in 0..1, or null.
function segBox(xa, ya, xb, yb, s) {
  let t0 = 0, t1 = 1;
  const dx = xb - xa, dy = yb - ya;
  for (const [p, q] of [[-dx, xa - s.x0], [dx, s.x1 - xa], [-dy, ya - s.y0], [dy, s.y1 - ya]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return t0;
}
