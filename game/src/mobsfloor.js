// mobsfloor.js: the new zombies on a live floor (mixed into Floor.prototype by
// floor.js, like arsenalfloor.js). DOM-free and seeded: gameplay rolls use the
// floor's life stream; looks are only described in events (mobsart.js, fx.js
// and audio.js turn them into pixels and sound).
//
//   new kinds   riot (shield blocks front shots, pierce too; a kick knocks it up
//               1 s; flank or blast), mascot (a 20-hit foam costume, wobbles,
//               falls apart and a shambler crawls out), briefcase exec (keeps its
//               distance, lobs briefcases for half a heart), janitor (slides in
//               on a wet floor it leaves behind), crawler swarm (a room-side grate
//               bursts while the hero is in that room: 5 small crawlers on 1 HP)
//   elites      armoured (front damage x1/3 with sparks; a shove turns it round),
//               burning (its bite sets you burning: half a heart over 2 s; dies in
//               a burst), toxic (a 3 s gas cloud when killed: half a heart a
//               second), rager (1.3x speed, capped at the hero's 90), tough (2x hp)
//   bosses      sealed arena (lifts by 90 s or when it falls), persistent HP
//               (delta.boss), transient adds, brute rules (never moved; only the
//               One-Liner deals its full damage: a big chunk), a name card
import { ROOM_H, DOOR_TOP } from './consts.js';
import { stepBody, aabb, overlap } from './physics.js';
import { Rng, hash } from './rng.js';
import { ARSENAL } from './arsenal.js';
import { BOSSES, MOB_NAMES, ARENA_LIFT, HAZARD_CLEAR, waysIn, variantOf, variantDrop, isBossType } from './mobs.js';

// never moved by shoves, pulls, drives or blasts (brute rules): brutes, bosses, the mascot's foam bulk
export const immovable = (z) => z.type === 'brute' || !!z.boss || z.type === 'mascot';
// never killed outright (only the One-Liner's chunk, an axe does 3): brutes and bosses
export const bigOne = (z) => z.type === 'brute' || !!z.boss;
const WET_W = 32, WET_S = 6, GAS_S = 3, GAS_R = 22;
const MAX_ADDS = { 'maitre-d': 4, 'middle-manager': 4, specimen: 2, 'mall-santa': 4, doorman: 0 };
const fix = (v) => Math.round(v);

export const mobsMethods = {
  // ---------------------------------------------------------------- set-up
  // extra fields on a new zombie (makeZombie calls this)
  mobInit(out, z) {
    if (z.elite) out.elite = z.elite;
    if (out.elite === 'tough') { out.hp *= 2; out.maxHp = out.hp; }
    out.variant = variantOf(z.id, out.type, this.fd.zone, !!z.party);
    if (out.type === 'riot') out.shieldUp = 0;
    if (out.type === 'mascot') { out.wobble = 0; out.marks = 0; }
    if (isBossType(out.type)) { out.boss = true; out.bossId = out.type; out.act = null; out.cd = 1.5; out.cd2 = 4; out.cd3 = 3; }
    out.mob = ['riot', 'mascot', 'exec', 'janitor', 'swarm'].includes(out.type) || !!out.boss;
  },
  initMobs() {
    const fd = this.fd, d = this.d;
    this.mobShots = []; this.wet = []; this.gas = []; this.burnHero = 0;
    this.addK = 0;
    this.arena = null; this.bossZ = null; this.desk = null; this.bossInfoT = 0;
    this.ways = waysIn(fd);
    // loot the new zombies dropped (zone variants on Tall and up), saved in the delta
    const taken = new Set(d.loot);
    for (const l of d.mobLoot || []) if (!taken.has(l.id)) this.loot.push({ ...l, y: ROOM_H });
    this.swarm = fd.swarm && !d.swarmDone ? { ...fd.swarm, state: 'idle', t: 0 } : null;
    const b = fd.boss;
    if (!b) return;
    const room = fd.rooms[b.room];
    this.arena = { room: b.room, x0: room.x0, x1: room.x1, state: 'idle', t: 0 };
    const db = d.boss;
    if (db && db.dead) { this.arena.state = 'done'; return; }
    const z = this.makeZombie({ id: b.id, type: b.type, x: b.x, room: b.room, asleep: false, awake: false, face: b.face });
    z.home = b.x;
    if (db && db.hp > 0) z.hp = Math.min(z.maxHp, db.hp);
    if (b.type === 'specimen') { z.y = 55; z.ceiling = true; z.sacs = Math.ceil(z.hp / 12); }
    this.zombies.push(z);
    this.bossZ = z;
    if (b.desk && !(db && db.deskGone)) {
      const s = { x0: b.desk.x - b.desk.w / 2, x1: b.desk.x + b.desk.w / 2, y0: ROOM_H - b.desk.h, y1: ROOM_H, k: 'prop', desk: true };
      this.world.solids.push(s);
      this.desk = { ...b.desk, hp: db && db.deskHp != null ? db.deskHp : b.desk.hp, solid: s, flash: 0 };
    }
  },
  saveBoss() {
    const z = this.bossZ;
    if (!this.fd.boss) return;
    const d = this.d;
    d.boss = { ...(d.boss || {}), hp: z ? Math.max(0, +z.hp.toFixed(2)) : 0, dead: !z || !this.zombies.includes(z) || z.hp <= 0 };
    if (this.desk) d.boss.deskHp = this.desk.hp;
  },

  // ---------------------------------------------------------------- hits
  // a front hit: the shot travels toward the zombie's face
  frontHit(z, dir) { return !z.asleep && dir === -z.face; },
  // a riot shield up front blocks it (melee and every shot, pierce too); not a blast
  mobBlocks(z, dir) {
    if (z.type !== 'riot' || this._blast || !(z.shieldUp <= 0) || z.stun > 0.4 || !this.frontHit(z, dir)) return false;
    this._blocked = true;
    this.emit({ t: 'shieldBlock', x: z.x + z.face * 7, y: z.y - 15, dir: z.face, id: z.id });
    this.sfx('shield-clang', { max: 2 });
    return true;
  },
  // damageZombie asks first: null = blocked, else the damage to take
  mobHit(z, dmg, dir, spare) {
    if (this.mobBlocks(z, dir)) return null;
    if (z.elite === 'armoured' && !this._blast && this.frontHit(z, dir) && !spare) {
      dmg /= 3;
      this.emit({ t: 'armourPing', x: z.x + z.face * 5, y: z.y - z.h + 6, dir: z.face });
      this.sfx('armour-ping', { max: 2 });
    }
    if (z.type === 'mascot') {
      // the foam soaks it: every 5 hits it wobbles and squeaks
      const before = Math.floor((z.maxHp - z.hp) / 5);
      const after = Math.floor((z.maxHp - Math.max(0, z.hp - dmg)) / 5);
      if (after > before && z.hp - dmg > 0) { z.wobble = 0.8; this.emit({ t: 'mascotWobble', x: z.x, y: z.y - z.h }); }
      this.sfx('mascot-squeak', { max: 1, rate: 0.85 + (this.rng.next() * 0.3) });
    }
    if (z.boss) z.hitT = 0.12;
    return dmg;
  },
  afterHit(z) {
    if (!z.boss) return;
    if (z.bossId === 'specimen') {
      const n = Math.ceil(Math.max(0, z.hp) / 12);
      if (n < z.sacs && z.hp > 0) { z.sacs = n; this.sacBurst(z); }
    }
    this.saveBoss();
  },
  sacBurst(z) {
    const x = z.x + [-18, 14, -6, 22][z.sacs % 4];
    this.emit({ t: 'sacBurst', x, y: z.y - 4 });
    this.sfx('specimen-shriek', { max: 1 }); this.sfx('bloater-pop', { rate: 0.8 });
    this.acid.push({ x: fix(x), t: 3 });
    z.act = { k: 'burst', t: 0 };
  },

  // a kick on one of the new kinds (true: handled)
  mobKick(z) {
    const h = this.hero;
    if (z.boss) {
      // brute rules: never moved; a kick to the back stuns 2 s
      this.hitStop = 0.05;
      if (z.face === h.face && !z.ceiling) { this.stunZ(z, 2); this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id }); }
      this.damageZombie(z, 1, h.face, false, false, 0, true);
      this.emit({ t: 'shove', x: z.x, y: z.y - 16, face: h.face });
      return true;
    }
    if (z.type === 'riot' && z.face === -h.face && !z.asleep) {
      // the kick knocks the shield up for a second: its front is open
      z.shieldUp = 1; z.stun = Math.max(z.stun, 0.35); z.bite = 0; z.vx = h.face * 60; z.knock = 0.15;
      this.hitStop = 0.05;
      this.emit({ t: 'shieldUp', x: z.x, y: z.y - 20, face: h.face });
      this.sfx('shield-clang', { rate: 0.8 });
      this.emit({ t: 'shove', x: z.x, y: z.y - 12, face: h.face });
      return true;
    }
    if (z.type === 'mascot') {
      this.hitStop = 0.04;
      this.damageZombie(z, 1, h.face, false, false, 0, true);
      if (this.zombies.includes(z)) { z.wobble = Math.max(z.wobble, 0.5); z.bite = 0; }
      this.emit({ t: 'shove', x: z.x, y: z.y - 16, face: h.face });
      return true;
    }
    if (z.elite === 'armoured' && z.face === -h.face) {
      // a shove turns it round: its back is to you
      this.hitStop = 0.04;
      this.damageZombie(z, 1, h.face, false, false, 0, true);
      z.face = -z.face; z.vx = h.face * 160; z.knock = 0.25; z.stun = Math.max(z.stun, 0.6); z.lunge = 0; z.bite = 0;
      this.emit({ t: 'shove', x: z.x, y: z.y - 12, face: h.face });
      this.emit({ t: 'armourTurn', x: z.x, y: z.y - z.h });
      return true;
    }
    return false;
  },

  // ---------------------------------------------------------------- deaths
  // killZombie asks first. 'stop' = done (bosses and adds); else extras happen
  // and the ordinary death goes on.
  mobDie(z, how, dir) {
    // elites' deaths
    if (z.elite === 'toxic' && z.vent === null) {
      let x = z.x;
      // no gas within 48 px of a way in: the cloud drifts clear
      for (let k = 0; k < 6 && this.ways.some((w) => Math.abs(w - x) < HAZARD_CLEAR); k++) x += (this.ways.reduce((a, w) => (Math.abs(w - x) < Math.abs(a - x) ? w : a)) < x ? 1 : -1) * 12;
      if (!this.ways.some((w) => Math.abs(w - x) < HAZARD_CLEAR)) { this.gas.push({ x: fix(x), t: GAS_S }); this.emit({ t: 'gasCloud', x, y: z.y - 12 }); this.sfx('gas-hiss'); }
    }
    if (z.elite === 'burning' && z.vent === null) {
      this.emit({ t: 'fireBurst', x: z.x, y: z.y - 14 });
      this.sfx('ignite', { rate: 0.8 });
      const h = this.hero;
      if (!this.ways.some((w) => Math.abs(w - z.x) < HAZARD_CLEAR) && !h.dead && Math.abs(h.x - z.x) < 22 && Math.abs(h.y - z.y) < 24) this.hurtHero(1, 'Burning zombie', z.x, { soft: true });
    }
    if (z.boss) { this.bossDown(z, how, dir); return 'stop'; }
    if (z.add) return 'stop';
    if (z.type === 'mascot') {
      // the costume falls apart and the shambler inside crawls out (saved like a drift-in)
      this.sfx('mascot-rip');
      this.emit({ t: 'mascotRip', x: z.x, y: z.y, face: z.face });
      const q = { id: `${z.id}-in`, type: 'shambler', roomId: this.roomAt(z.x), x: fix(z.x), dead: false, seen: true, src: 'mascot', face: z.face };
      if (!this.d.drift.some((o) => o.id === q.id)) {
        this.d.drift.push(q);
        const s = this.makeZombie({ id: q.id, type: 'shambler', x: z.x, room: q.roomId, asleep: false, awake: true, face: z.face });
        s.driftOf = q; s.seen = true; s.stun = how === 'finish' ? 2 : 0.9; s.inMascot = true;
        this.zombies.push(s);
      }
    }
    // zone variants drop on Tall and up: caterers a snack, shoppers supplies
    const vd = variantDrop(z.variant, this.H);
    if (vd && !z.horde && !z.wave && !z.risenOf) {
      const id = `${z.id}-vd`;
      const l = vd.kind === 'snack' ? { id, kind: 'snack', x: fix(z.x), room: this.roomAt(z.x), heal: 2 } : { id, kind: 'crate', x: fix(z.x), room: this.roomAt(z.x), amount: vd.amount };
      (this.d.mobLoot ||= []).push(l);
      this.loot.push({ ...l, y: ROOM_H });
      this.emit({ t: 'variantDrop', x: z.x, y: z.y - 10, kind: l.kind });
    }
    return null;
  },
  bossDown(z, how, dir) {
    const b = this.fd.boss, B = BOSSES[z.bossId];
    this.d.boss = { ...(this.d.boss || {}), hp: 0, dead: true };
    this.bossZ = null;
    this.slowmo = { t: 0.7, scale: 0.25 };
    this.emit({ t: 'bossDown', x: z.x, y: z.y - z.h / 2, id: z.bossId, name: B.name, dir });
    this.emit({ t: 'zdie', x: z.x, y: z.y, type: z.type, how, dir, id: z.id, boss: true });
    this.sfx(B.roar, { rate: 0.7, vary: false });
    this.kills = (this.kills || 0) + 1;
    // the adds lose heart: they drop where they stand
    for (const q of this.zombies.slice()) if (q.add) { this.emit({ t: 'zdie', x: q.x, y: q.y, type: q.type, how: 'blast', dir: Math.sign(q.x - z.x) || 1 }); this.zombies = this.zombies.filter((o) => o !== q); }
    // the reward: a rare (or legendary) found weapon and supplies
    if (b.reward && ARSENAL[b.reward]) {
      this.dropItem({ kind: 'heavy', type: b.reward, ammo: ARSENAL[b.reward].ammo }, b.rewardX);
      this.toast(`${B.name.replace(/^THE /, 'The ').replace(/\B[A-Z]+/g, (m) => m.toLowerCase())} drops a ${ARSENAL[b.reward].name}!`, 'good');
      this.emit({ t: 'pickup', x: b.rewardX, y: ROOM_H - 20, text: ARSENAL[b.reward].short });
    }
    const sid = `${b.id}-loot`;
    if (!(this.d.mobLoot || []).some((l) => l.id === sid)) {
      const l = { id: sid, kind: 'crate', x: fix(b.rewardX + 24), room: b.room, amount: b.supplies || 12 };
      (this.d.mobLoot ||= []).push(l); this.loot.push({ ...l, y: ROOM_H });
    }
    if (this.desk) { this.desk.solid.off = true; this.world.solids = this.world.solids.filter((s) => s !== this.desk.solid); this.desk = null; }
    this.liftArena(true);
  },

  // ---------------------------------------------------------------- the burning bite
  biteFx(z) {
    if (z.elite !== 'burning') return;
    this.burnHero = 2; this.burnT = 0; this.burnHurt = false;
    this.sfx('ignite', { max: 1 });
    this.emit({ t: 'heroIgnite', x: this.hero.x, y: this.hero.y - 14 });
  },
  onWet(b) { return b.onGround && this.wet.some((w) => b.x > w.x0 && b.x < w.x1 && b.y >= ROOM_H - 1); },

  // ---------------------------------------------------------------- per kind, while chasing (true: took its step)
  mobStep(z, h, dt) {
    const T = this.ztOf(z), dx = h.x - z.x, adx = Math.abs(dx);
    if (z.type === 'mascot' && z.wobble > 0) { z.vx = 0; stepBody(z, this.world, dt); return true; }
    if (z.type === 'exec') {
      if (this.inMouth(z, h, 3)) return false;
      z.face = Math.sign(dx) || z.face;
      if (z.act) {
        z.act.t += dt; z.vx = 0;
        if (!z.act.done && z.act.t >= 0.28) { z.act.done = true; this.lob(z, 'briefcase', z.x + z.face * 8, z.y - 23, h.x, 1, 0.75); this.sfx('briefcase-whoosh', { max: 2 }); }
        if (z.act.t >= 0.5) { z.act = null; z.cd = 2.1 + this.rng.next() * 0.6; }
        stepBody(z, this.world, dt); return true;
      }
      z.cd = (z.cd ?? 1) - dt;
      const sameish = Math.abs(this.roomAt(h.x) - this.roomAt(z.x)) <= 1 && this.clearBetween(z.x, h.x) && Math.abs(h.y - z.y) < 50;
      if (sameish && z.cd <= 0 && adx > 40 && adx < 170) { z.act = { k: 'throw', t: 0 }; this.emit({ t: 'execWind', x: z.x, y: z.y - z.h, id: z.id }); stepBody(z, this.world, dt); return true; }
      const want = adx < 56 ? -1 : adx > 110 ? 1 : 0; // keeps its distance
      z.vx = want * Math.sign(dx) * T.speed * (z.slow > 0 ? 0.5 : 1);
      stepBody(z, this.world, dt);
      if (z.hitWall) z.cd = Math.min(z.cd, 0.3);
      return true;
    }
    if (z.type === 'janitor') {
      if (z.act) {
        z.act.t += dt;
        if (z.act.t < 0.25) { z.vx = 0; stepBody(z, this.world, dt); return true; } // the push-off
        z.vx = z.act.dir * 135; z.face = z.act.dir;
        const x0 = z.x;
        stepBody(z, this.world, dt);
        this.wetAt(x0, z.x);
        if (!h.dead && h.state !== 'vent' && overlap(aabb(h), aabb(z)) && !z.act.hit) { z.act.hit = true; if (this.hurtHero(2, 'Janitor', z.x)) this.emit({ t: 'bite', x: h.x, y: h.y - 14 }); }
        if (z.act.t >= 1.05 || z.hitWall) { z.act = null; z.cd = 3.2; z.vx = 0; }
        return true;
      }
      z.cd = (z.cd ?? 1.5) - dt;
      if (z.cd <= 0 && z.onGround && adx > 40 && adx < 150 && Math.abs(h.y - z.y) < 20 && this.roomAt(h.x) === this.roomAt(z.x) && this.clearBetween(z.x, h.x)) {
        z.act = { k: 'slide', t: 0, dir: Math.sign(dx) || z.face };
        z.face = z.act.dir;
        this.sfx('janitor-squeak', { max: 1 });
        this.emit({ t: 'janitorSlide', x: z.x, y: z.y, dir: z.act.dir });
        return true;
      }
      return false;
    }
    return false;
  },
  ztOf(z) { return this.ZT ? this.ZT[z.type] : { speed: 20 }; },
  // the janitor's wet floor: patches at most 32 px wide that dry in 6 s,
  // never within 48 px of a way in
  wetAt(xa, xb) {
    const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
    for (let x = Math.floor(lo); x <= hi; x += 2) {
      if (this.ways.some((w) => Math.abs(w - x) < HAZARD_CLEAR)) continue;
      const p = this.wet.find((w) => x >= w.x0 - 2 && x <= w.x1 + 2 && w.x1 - w.x0 < WET_W);
      if (p) { p.x0 = Math.min(p.x0, x); p.x1 = Math.min(p.x0 + WET_W, Math.max(p.x1, x)); p.t = WET_S; continue; }
      if (this.wet.some((w) => x >= w.x0 && x <= w.x1)) continue;
      if (this.wet.length >= 8) this.wet.shift();
      this.wet.push({ x0: x, x1: x, t: WET_S });
    }
  },
  // a thrown thing on an arc that lands near tx in about T s
  lob(z, kind, x, y, tx, halves, T = 0.8, vmax = 200) {
    const g = 520, dx = tx - x;
    const vx = Math.max(-vmax, Math.min(vmax, dx / T));
    const vy = -(g * T) / 2 + (ROOM_H - 12 - y) / T;
    this.mobShots.push({ kind, x, y, vx, vy, g, halves, from: z.id, t: 0, name: MOB_NAMES[z.type] || 'Zombie' });
  },

  // ---------------------------------------------------------------- bosses
  inArena(h = this.hero) {
    const a = this.arena;
    return !!a && !h.dead && h.state !== 'vent' && h.x > a.x0 + 4 && h.x < a.x1 - 4;
  },
  clampArena(z) {
    const a = this.arena; if (!a) return;
    const lo = a.x0 + z.w / 2 + 6, hi = a.x1 - z.w / 2 - 6;
    if (z.x < lo) { z.x = lo; z.hitWall = -1; } if (z.x > hi) { z.x = hi; z.hitWall = 1; }
  },
  bossStep(z, h, dt) {
    const B = BOSSES[z.bossId];
    // a boss with no arena on this floor (a debug spawn): it just walks at the hero (review round 2)
    if (!this.fd.boss || !this.arena || !B) { z.face = Math.sign(h.x - z.x) || z.face; z.vx = h.dead || h.state === 'vent' ? 0 : z.face * 20; stepBody(z, this.world, dt); return; }
    z.hitT = Math.max(0, (z.hitT || 0) - dt);
    if (z.ceiling) return this.specimenStep(z, h, dt);
    const on = this.inArena(h) && this.arena.state !== 'idle';
    const busy = () => { z.vx = 0; stepBody(z, this.world, dt); this.clampArena(z); };
    if (z.stun > 0) { z.stun -= dt; z.charge = null; z.act = null; return busy(); }
    if (!on) {
      // waits in its arena, back at its spot, facing the way in
      z.act = null; z.charge = null; z.aware = false;
      const back = (z.home ?? z.x) - z.x;
      z.vx = Math.abs(back) > 4 && z.bossId !== 'middle-manager' ? Math.sign(back) * 16 : 0;
      if (z.vx) z.face = Math.sign(z.vx); else z.face = this.fd.boss.face;
      stepBody(z, this.world, dt); this.clampArena(z);
      return;
    }
    z.aware = true;
    if (z.alert > 0) { z.alert -= dt; z.face = Math.sign(h.x - z.x) || z.face; return busy(); }
    z.cd -= dt; z.cd2 -= dt; z.cd3 -= dt;
    const dx = h.x - z.x, adx = Math.abs(dx);
    if (z.bossId === 'doorman') return this.doormanStep(z, h, dt, dx, adx);
    // an act in progress: a swipe, a throw, a summon, a fling
    if (z.act) {
      const a = z.act; a.t += dt;
      if (a.k === 'swipe') {
        if (!a.done && a.t >= 0.4) {
          a.done = true;
          const reach = { x0: z.face > 0 ? z.x : z.x - z.w / 2 - 16, x1: z.face > 0 ? z.x + z.w / 2 + 16 : z.x, y0: z.y - z.h + 6, y1: z.y };
          if (!h.dead && overlap(aabb(h), reach) && this.hurtHero(2, MOB_NAMES[z.bossId], z.x, { knock: 200 })) this.emit({ t: 'bite', x: h.x, y: h.y - 14 });
        }
        if (a.t >= 0.65) { z.act = null; z.cd = Math.max(z.cd, z.bossId === 'mall-santa' ? 2.2 : 1.6); } // Santa: a longer breather (he closes in now)
      } else if (a.k === 'throw') {
        if (!a.done && a.t >= 0.35) {
          a.done = true;
          if (z.bossId === 'maitre-d') { this.lob(z, 'bottle', z.x + z.face * 10, z.y - 44, h.x, 1, 0.85); this.sfx('briefcase-whoosh', { rate: 0.8 }); }
          else { const far = Math.abs(h.x - z.x); this.lob(z, 'stapler', z.x + z.face * 8, z.y - 34, h.x, 1, Math.max(0.7, Math.min(0.95, far / 240)), 300); this.sfx('briefcase-whoosh', { rate: 1.2 }); }
        }
        if (a.t >= 0.6) { z.act = null; z.cd = z.bossId === 'maitre-d' ? 3.1 : 3.3; } // (doubled boss HP: a little longer between throws)
      } else if (a.k === 'summon') {
        if (!a.done && a.t >= 0.5) { a.done = true; this.summonAdds(z, 2); }
        if (a.t >= 0.9) { z.act = null; z.cd2 = z.bossId === 'maitre-d' ? 9 : 11; } // the manager's adds reach the hero now: fewer of them
      } else if (a.k === 'fling') {
        if (!a.done && a.t >= 0.45) { a.done = true; this.flingCrawlers(z, h); }
        if (a.t >= 0.8) { z.act = null; z.cd2 = 10; } // Santa closes in to swipe now: a longer gap between sacks
      }
      return busy();
    }
    z.face = Math.sign(dx) || z.face;
    const near = adx < z.w / 2 + 14 && Math.abs(h.y - z.y) < 34;
    if (near && z.cd <= 0) { z.act = { k: 'swipe', t: 0 }; this.emit({ t: 'bossWind', x: z.x, y: z.y - z.h, id: z.id, k: 'swipe' }); return busy(); }
    const adds = this.zombies.filter((q) => q.add).length;
    if ((z.bossId === 'maitre-d' || z.bossId === 'middle-manager') && z.cd2 <= 0 && adds < MAX_ADDS[z.bossId]) {
      z.act = { k: 'summon', t: 0 }; this.sfx(B.roar, { max: 1 }); this.emit({ t: 'bossWind', x: z.x, y: z.y - z.h, id: z.id, k: 'summon' }); return busy();
    }
    if (z.bossId === 'mall-santa' && z.cd2 <= 0 && adds < MAX_ADDS[z.bossId] && adx > 30) {
      z.act = { k: 'fling', t: 0 }; this.sfx(B.roar, { max: 1 }); this.emit({ t: 'bossWind', x: z.x, y: z.y - z.h, id: z.id, k: 'fling' }); return busy();
    }
    if ((z.bossId === 'maitre-d' || z.bossId === 'middle-manager') && z.cd <= 0 && adx > 36) {
      z.act = { k: 'throw', t: 0 }; this.emit({ t: 'bossWind', x: z.x, y: z.y - z.h, id: z.id, k: 'throw' }); return busy();
    }
    // move: the manager stays behind his desk; the others close to mid range
    const T = this.ztOf(z);
    // ... and walk in to swipe range when the swipe is ready and nothing else fits (no dead zone at arm's length)
    const reach = z.w / 2 + 14;
    // (a hero who stands there more than half a second; a passing one isn't chased)
    const band = z.cd <= 0 && adx >= reach - 4 && adx <= (z.bossId === 'maitre-d' ? 36 : 40) && Math.abs(h.y - z.y) < 34;
    z.dz = band ? (z.dz || 0) + dt : 0;
    const closeIn = band && z.dz > 0.5;
    const want = z.bossId === 'middle-manager' ? 0 : adx > (z.bossId === 'maitre-d' ? 90 : 40) || closeIn ? 1 : 0;
    z.vx = want * Math.sign(dx) * T.speed * (z.slow > 0 ? 0.5 : 1);
    stepBody(z, this.world, dt); this.clampArena(z);
  },
  doormanStep(z, h, dt, dx, adx) {
    const B = BOSSES.doorman;
    if (z.charge) {
      const c = z.charge; c.t += dt;
      if (c.t < c.wind) {  // the 0.6 s tell; a hero who slips behind it is followed until the last 0.15 s
        if (c.t < c.wind - 0.15 && Math.abs(dx) > 12 && Math.sign(dx) !== c.dir) { c.dir = Math.sign(dx); z.face = c.dir; this.emit({ t: 'bruteWind', x: z.x, y: z.y - z.h, id: z.id, dir: c.dir, unseen: false }); }
        z.vx = 0; stepBody(z, this.world, dt); this.clampArena(z); return;
      }
      z.vx = c.dir * 205 * (z.slow > 0 ? 0.5 : 1); z.face = c.dir;
      stepBody(z, this.world, dt); this.clampArena(z);
      // head down: the damaging box is the head, cap and fists, 24 px tall, its top 27 px off the floor
      const box = this.chargeBox(z);
      if (!h.dead && h.state !== 'vent' && overlap(aabb(h), box)) {
        if (this.hurtHero(3, 'The Doorman', z.x, { knock: 260, invuln: 1.5 })) { h.vy = -160; this.emit({ t: 'bruteHit', x: h.x, y: h.y - 14, dir: c.dir }); this.sfx('door-kick-shove', { rate: 0.6 }); }
        z.charge = null; z.cd = 2.4; z.stun = 1.2; this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
        return;
      }
      if (z.hitWall) { z.charge = null; z.cd = 2.2; z.stun = 2; z.wallStun = true; this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id }); this.emit({ t: 'shake', mag: 5 }); this.sfx('door-kick-shove', { rate: 0.5 }); return; }
      if (c.t > c.wind + 1.4) { z.charge = null; z.cd = 1.4; }
      return;
    }
    if (z.act && z.act.k === 'swipe') {
      z.act.t += dt; z.vx = 0;
      if (!z.act.done && z.act.t >= 0.4) {
        z.act.done = true;
        const reach = { x0: z.face > 0 ? z.x : z.x - 28, x1: z.face > 0 ? z.x + 28 : z.x, y0: z.y - 40, y1: z.y };
        if (!h.dead && overlap(aabb(h), reach) && this.hurtHero(2, 'The Doorman', z.x, { knock: 220 })) this.emit({ t: 'bite', x: h.x, y: h.y - 14 });
      }
      if (z.act.t >= 0.65) { z.act = null; z.cd = Math.max(z.cd, 1.6); }
      stepBody(z, this.world, dt); this.clampArena(z); return;
    }
    z.face = Math.sign(dx) || z.face;
    z.wallStun = false;
    if (adx < 30 && Math.abs(h.y - z.y) < 34 && z.cd <= 0) { z.act = { k: 'swipe', t: 0 }; this.emit({ t: 'bossWind', x: z.x, y: z.y - z.h, id: z.id, k: 'swipe' }); return; }
    if (z.cd <= 0 && adx > 50 && adx < 210 && Math.abs(h.y - z.y) < 30) {
      z.charge = { t: 0, dir: Math.sign(dx) || z.face, wind: 0.6 };
      z.face = z.charge.dir;
      this.emit({ t: 'bruteWind', x: z.x, y: z.y - z.h, id: z.id, dir: z.charge.dir, unseen: false });
      this.emit({ t: 'bossWind', x: z.x, y: z.y - z.h, id: z.id, k: 'charge' });
      this.sfx(B.roar, { max: 1 });
      return;
    }
    // walks in from 24 px (swipe reach 30: no dead zone between them)
    z.vx = adx > 24 ? Math.sign(dx) * 30 * (z.slow > 0 ? 0.5 : 1) : 0;
    stepBody(z, this.world, dt); this.clampArena(z);
  },
  chargeBox(z) {
    const f = z.face, x0 = f > 0 ? z.x + 6 : z.x - 20;
    return { x0, x1: x0 + 14, y0: z.y - 27, y1: z.y - 3 };
  },
  specimenStep(z, h, dt) {
    const on = this.inArena(h) && this.arena.state !== 'idle';
    if (z.stun > 0) z.stun -= dt;
    if (z.act) { z.act.t += dt; if (z.act.t > 0.6) z.act = null; }
    z.vx = 0;
    if (!on) { z.aware = false; return; }
    z.aware = true;
    z.cd -= dt; z.cd2 -= dt; z.cd3 -= dt;
    // a lash at a hero up under it (on the catwalk)
    const box = aabb(z);
    if (z.lash) {
      z.lash -= dt;
      if (z.lash <= 0) { z.lash = 0; if (overlap(aabb(h), { ...box, x0: box.x0 - 4, x1: box.x1 + 4, y1: box.y1 + 6 }) && this.hurtHero(2, 'The Specimen', z.x)) this.emit({ t: 'bite', x: h.x, y: h.y - 14 }); z.cd = 1.2; }
    } else if (z.cd <= 0 && overlap(aabb(h), { ...box, y1: box.y1 + 6 })) { z.lash = 0.4; this.emit({ t: 'bossWind', x: z.x, y: z.y, id: z.id, k: 'lash' }); }
    // drops a bloater from a sac
    if (z.cd2 <= 0 && this.zombies.filter((q) => q.add).length < MAX_ADDS.specimen) {
      z.cd2 = 8; z.act = { k: 'burst', t: 0 };
      const x = z.x + (this.rng.chance(0.5) ? -20 : 20);
      this.sfx('specimen-shriek', { max: 1, rate: 1.2 });
      this.spawnAdd('bloater', x, 52, Math.sign(h.x - x) || 1);
    }
    // a drip of goo where the hero stands (a 0.6 s drip first)
    if (z.cd3 <= 0) {
      z.cd3 = 3.2;
      const x = Math.max(this.arena.x0 + 10, Math.min(this.arena.x1 - 10, h.x));
      this.mobShots.push({ kind: 'goo', x, y: 2, vx: 0, vy: 0, g: 0, wait: 0.6, halves: 1, t: 0, name: 'The Specimen' });
      this.emit({ t: 'gooDrip', x, y: 2 });
    }
  },
  // adds come in at the arena's far edge from the hero (64+ px away), with a puff
  summonAdds(z, n) {
    const a = this.arena, h = this.hero;
    const cap = MAX_ADDS[z.bossId] - this.zombies.filter((q) => q.add).length;
    const dk = this.desk, side = dk ? Math.sign(h.x - dk.x) || 1 : 0;
    for (let k = 0; k < Math.min(n, cap); k++) {
      let x;
      if (dk) {
        // never behind his own desk: the hero's side, the arena end or just in front of the desk, 40+ px from the hero
        const all = [side < 0 ? a.x0 + 14 : a.x1 - 14, dk.x + side * (dk.w / 2 + 10)];
        const opts = all.filter((q) => Math.abs(q - h.x) >= 40 && Math.sign(q - dk.x) === side);
        x = (opts.length ? opts[k % opts.length] : all.reduce((p, q) => (Math.abs(q - h.x) > Math.abs(p - h.x) ? q : p))) + (k * 6 - 3);
      } else {
        const ends = [a.x0 + 14, a.x1 - 14].filter((q) => Math.abs(q - h.x) >= 64);
        x = (ends.length ? ends[k % ends.length] : (Math.abs(a.x0 - h.x) > Math.abs(a.x1 - h.x) ? a.x0 + 14 : a.x1 - 14)) + (k * 6 - 3);
      }
      const add = this.spawnAdd('shambler', x, ROOM_H, Math.sign(h.x - x) || 1);
      if (z.bossId === 'maitre-d') add.party = true;
      else add.variant = 'office';
    }
  },
  spawnAdd(type, x, y, face) {
    const id = `${this.n}-boss-a${this.addK++}`;
    const q = this.makeZombie({ id, type, x, room: this.roomAt(x), asleep: false, awake: true, face });
    q.add = true; q.y = y; q.onGround = y >= ROOM_H; q.alert = 0.5; q.biteCd = 0.6; q.lungeCd = 0.6; q.shrieked = true;
    this.zombies.push(q);
    this.emit({ t: 'addIn', x, y: Math.min(ROOM_H, y + 4) });
    return q;
  },
  flingCrawlers(z, h) {
    const cap = MAX_ADDS['mall-santa'] - this.zombies.filter((q) => q.add).length;
    for (let k = 0; k < Math.min(3, cap); k++) {
      const x = z.x + z.face * 20, y = z.y - 40;
      const q = this.spawnAdd('swarm', x, y, z.face);
      q.vx = z.face * (60 + k * 45); q.vy = -120 - k * 20; q.onGround = false; q.knock = 0.6; q.alert = 0.7;
    }
    this.emit({ t: 'sackFling', x: z.x + z.face * 20, y: z.y - 40, face: z.face });
    void h;
  },

  // ---------------------------------------------------------------- the arena seal
  updateArena(dt) {
    const a = this.arena, h = this.hero;
    if (!a) return;
    const B = this.bossZ && this.zombies.includes(this.bossZ) ? this.bossZ : null;
    if (a.state === 'idle') {
      if (!B || h.dead || h.state === 'vent' || h.x < a.x0 + 20 || h.x > a.x1 - 20) return;
      a.state = 'on'; a.t = 0;
      for (const d of this.doors) if (d.rooms.includes(a.room)) {
        d.sealed = true; d.wasState = d.state; d.state = 'closed'; d.panel.off = false; d.swing = 0;
        // a zombie caught in the doorway is pushed out (the arena is the boss's)
        for (const z of this.zombies) if (!z.boss && !z.add && Math.abs(z.x - d.x) < 10) z.x = d.x + (d.rooms[0] === a.room ? 12 : -12);
      }
      // a zombie that wandered in (a mascot, a drift-in) goes out by the nearest door: the arena is the boss's alone
      const ads = this.doors.filter((d) => d.rooms.includes(a.room));
      for (const z of this.zombies) {
        if (z.boss || z.add || z.dead || z.x <= a.x0 || z.x >= a.x1 || !ads.length) continue;
        const d = ads.reduce((p, q) => (Math.abs(q.x - z.x) < Math.abs(p.x - z.x) ? q : p));
        z.x = d.x + (d.x < (a.x0 + a.x1) / 2 ? -12 - (z.w || 10) / 2 : 12 + (z.w || 10) / 2);
        z.room = this.roomAt(z.x); z.vx = 0;
      }
      B.aware = true; B.alert = 0.8;
      this.sfx('lockdown-slam');
      const info = BOSSES[B.bossId];
      // the name card: once per survivor per boss (the floor waits while it plays)
      const T = this.tower, key = `${this.n}:${this.ctx.lifeNo}`;
      const seen = T ? (T.bossCards ||= new Set()) : (this._cards ||= new Set());
      if (!seen.has(key)) { seen.add(key); this.emit({ t: 'bossCard', id: B.bossId, name: info.name, tag: info.tag, hp: B.hp, maxHp: B.maxHp }); }
      this.toast(`${info.name}! The doors are sealed (${ARENA_LIFT} s)`, 'alarm');
      this.emit({ t: 'arenaSeal', x: (a.x0 + a.x1) / 2, doors: this.doors.filter((d) => d.rooms.includes(a.room)).map((d) => d.x) });
      return;
    }
    if (a.state === 'on') {
      if (!h.dead) a.t += dt;
      if (a.t >= ARENA_LIFT || !B) this.liftArena(!B);
    }
  },
  liftArena(dead = false) {
    const a = this.arena;
    if (!a || a.state === 'done') return;
    const was = a.state;
    a.state = dead ? 'done' : 'lifted';
    let any = false;
    for (const d of this.doors) if (d.sealed && d.rooms.includes(a.room)) { any = true; d.sealed = false; d.state = 'open'; d.panel.off = true; d.swing = 1; this.d.doors[d.id] = this.d.doors[d.id] === 'kicked' ? 'kicked' : 'open'; }
    if (!any && was !== 'on') return;
    this.sfx('lockdown-slam', { rate: 1.3 });
    if (dead) { this.sfx('rescue-fanfare', { vol: 0.7 }); this.toast('The arena opens', 'good'); }
    else this.toast('The seal lifts. It is still in there', 'info');
    this.emit({ t: 'siegeEnd', x: (a.x0 + a.x1) / 2, doors: this.doors.filter((d) => d.rooms.includes(a.room)).map((d) => d.x), early: dead, boss: true });
  },
  bossInfo() {
    const z = this.bossZ, a = this.arena;
    if (!z || !a || !this.zombies.includes(z)) return null;
    if (a.state === 'idle' && !this.inArena()) return null;
    if (!this.inArena() && a.state !== 'on') return null;
    return { id: z.bossId, name: BOSSES[z.bossId].name, hp: Math.max(0, z.hp), max: z.maxHp, sealed: a.state === 'on', left: a.state === 'on' ? Math.max(0, ARENA_LIFT - a.t) : null, hitT: z.hitT || 0 };
  },

  // ---------------------------------------------------------------- every step
  updateMobs(dt) {
    const h = this.hero;
    for (const z of this.zombies) {
      if (z.shieldUp > 0) z.shieldUp -= dt;
      if (z.wobble > 0) z.wobble -= dt;
    }
    this.updateArena(dt);
    // the swarm: a room-side grate bursts while the hero is in that room
    const s = this.swarm;
    if (s && s.state !== 'done' && !h.dead && h.state !== 'vent') {
      if (s.state === 'idle' && this.roomAt(h.x) === s.room && this.rooms[s.room].lit) { s.state = 'warn'; s.t = 0.8; this.emit({ t: 'grateRattle', x: s.x, y: 16 }); this.sfx('vent-crawl', { vol: 0.8, max: 1 }); }
      else if (s.state === 'warn' && (s.t -= dt) <= 0) this.burstSwarm(s);
    }
    // thrown things
    const out = [];
    for (const p of this.mobShots) {
      p.t += dt;
      if (p.wait > 0) { p.wait -= dt; if (p.wait <= 0) { p.vy = 40; p.g = 600; } out.push(p); continue; }
      const ox = p.x, oy = p.y;
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      let dead = false;
      if (!h.dead && h.state !== 'vent' && overlap(aabb(h), { x0: p.x - 3, x1: p.x + 3, y0: p.y - 3, y1: p.y + 3 })) {
        dead = true;
        if (this.hurtHero(p.halves, p.name, ox)) this.emit({ t: 'thrownHit', x: p.x, y: p.y, kind: p.kind });
      }
      const wall = dead ? null : this.shotSolid(ox, oy, p.x, p.y);
      if (!dead && (wall || p.y >= ROOM_H - 1 || p.t > 3)) {
        dead = true;
        if (wall) { p.x = wall.x; p.y = wall.y; }
        this.emit({ t: 'thrownBreak', x: p.x, y: Math.min(ROOM_H - 1, p.y), kind: p.kind });
        if (p.kind === 'bottle') this.sfx('glass-crunch', { rate: 1.4, vol: 0.6, max: 2 });
        else if (p.kind === 'goo') { this.sfx('acid-sizzle', { max: 1 }); this.acid.push({ x: fix(p.x), t: 2.5 }); }
        else this.sfx('door-kick-shove', { rate: 1.6, vol: 0.4, max: 2 });
      }
      if (!dead) out.push(p);
    }
    this.mobShots = out;
    for (const w of this.wet) w.t -= dt;
    this.wet = this.wet.filter((w) => w.t > 0);
    for (const g of this.gas) g.t -= dt;
    this.gas = this.gas.filter((g) => g.t > 0);
    // toxic gas: half a heart a second; a burning hero: half a heart over 2 s
    if (!h.dead && h.state !== 'vent' && h.state !== 'mist') {
      h.gasT = Math.max(0, (h.gasT || 0) - dt);
      if (h.gasT <= 0 && !h.def.acidProof && this.gas.some((g) => Math.abs(h.x - g.x) < GAS_R && h.y > ROOM_H - 40)) { h.gasT = 1; this.hurtHero(1, 'Toxic gas', null, { soft: true }); this.sfx('gas-hiss', { max: 1, vol: 0.5 }); }
    }
    if (this.burnHero > 0) {
      this.burnHero -= dt; this.burnT = (this.burnT || 0) + dt;
      if (!this.burnHurt && this.burnT >= 1) { this.burnHurt = true; if (!h.dead) this.hurtHero(1, 'Burning', null, { soft: true }); }
      if (Math.floor(this.t * 10) !== Math.floor((this.t - dt) * 10)) this.emit({ t: 'heroBurn', x: h.x, y: h.y - 16 });
      if (this.burnHero <= 0) this.burnHero = 0;
    }
    if (this.desk) this.desk.flash = Math.max(0, this.desk.flash - dt);
  },
  burstSwarm(s) {
    s.state = 'done';
    this.d.swarmDone = true;
    this.sfx('grate-burst');
    this.emit({ t: 'grateBurst', x: s.x, y: 16 });
    this.emit({ t: 'shake', mag: 3 });
    this.toast('A grate bursts: a swarm!', 'alarm');
    const rng = new Rng(hash(this.ctx.seed, 'swarm', this.n));
    for (let k = 0; k < s.count; k++) {
      const x = Math.round(s.x + (k - (s.count - 1) / 2) * 7 + rng.int(-2, 2));
      const q = { id: `${this.n}-sw${k}`, type: 'swarm', roomId: s.room, x, dead: false, seen: true, src: 'swarm', face: Math.sign(this.hero.x - x) || 1 };
      if (this.d.drift.some((o) => o.id === q.id)) continue;
      this.d.drift.push(q);
      const z = this.makeZombie({ id: q.id, type: 'swarm', x, room: s.room, asleep: false, awake: true, face: q.face });
      z.driftOf = q; z.seen = true; z.y = 20; z.onGround = false; z.vy = 20 + k * 10; z.alert = 0.5; z.biteCd = 0.6;
      this.zombies.push(z);
    }
  },
  // a blast near the Middle Manager's desk fortress
  blastDesk(x, y, r, o) {
    const dk = this.desk;
    if (!dk || Math.abs(dk.x - x) > r + dk.w / 2 || y < ROOM_H - dk.h - r) return;
    dk.hp -= Math.max(5, o.dmg || (o.bruteDmg ? 8 : 10)); dk.flash = 0.15; // two grenades or one drum bring it down
    this.emit({ t: 'deskHit', x: dk.x, y: ROOM_H - dk.h });
    if (dk.hp <= 0) {
      this.world.solids = this.world.solids.filter((s) => s !== dk.solid);
      this.emit({ t: 'deskBreak', x: dk.x, y: ROOM_H - dk.h / 2 });
      this.sfx('door-smash', { rate: 0.8 });
      this.toast('The desk fortress is down!', 'good');
      this.desk = null;
      this.d.boss = { ...(this.d.boss || {}), deskGone: true, deskHp: 0 };
    } else this.saveBoss();
  },
};
void DOOR_TOP; void fix;
