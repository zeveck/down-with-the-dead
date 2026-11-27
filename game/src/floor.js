// floor.js: one live floor: geometry, the hero on it, zombies, doors, drums,
// loot, turrets, bullets. DOM-free and deterministic: gameplay randomness
// comes from the life stream; cosmetic effects are only *described* in
// `events`, which fx.js and audio.js turn into pixels and sound.
import {
  FLOOR_W, ROOM_H, DOOR_TOP, WALL_W, DUCT_H, RUN, JUMP_V, HERO_W, HERO_H, HERO_CROUCH_H,
  VENT_SPEED, SPRINT, STEP,
} from './consts.js';
import { stepBody, aabb, overlap } from './physics.js';
import { Rng, hash } from './rng.js';
import { WEAPONS, HEROES } from './crew.js';

const ZT = {
  shambler: { hp: 3, w: 10, h: 24, speed: 22, wander: 9 },
  runner: { hp: 2, w: 9, h: 23, speed: 112, wander: 14 },
  risen: { hp: 4, w: 10, h: 24, speed: 30, wander: 10 },
};
// Kinds not built yet stand in as their nearest built kind (milestone 3 adds them).
const STAND_IN = { screamer: 'runner', bloater: 'shambler', brute: 'shambler', crawler: 'runner' };
export const zkind = (t) => (ZT[t] ? t : STAND_IN[t] || 'shambler');

const DRUM_R = 64, OVERLOAD_R = 64;
const KICK_STUN_R = 48;

export class Floor {
  // fd: floor data from towergen; delta: the saved changes (or null);
  // ctx: { seed, lifeNo, crew (the crew entry out), heroDef, map (blackbox
  //        floor record), entryX, entryKind, god, sensor }
  constructor(fd, delta, ctx) {
    this.fd = fd; this.n = fd.n; this.ctx = ctx;
    this.rng = new Rng(hash(ctx.seed, 'life', ctx.lifeNo, fd.n, ctx.visit || 0));
    this.events = [];
    this.t = 0;
    this.request = null;
    this.hitStop = 0;
    this.slowmo = null;
    this.toasts = [];
    this.d = delta || emptyDelta();
    this.map = ctx.map;
    this.buildGeometry();
    this.buildEntities();
    this.hero = this.makeHero(ctx);
    this.revealRoom(this.roomAt(this.hero.x), 'soft', true);
    if (ctx.entryKind === 'vent') this.hero.state = 'vent';
  }

  // ------------------------------------------------------------ geometry
  buildGeometry() {
    const fd = this.fd;
    const solids = [], plats = [];
    solids.push({ x0: -20, y0: ROOM_H, x1: FLOOR_W + 20, y1: ROOM_H + 8, k: 'ground' });
    solids.push({ x0: -20, y0: -20, x1: 0, y1: ROOM_H, k: 'outer' });
    solids.push({ x0: FLOOR_W, y0: -20, x1: FLOOR_W + 20, y1: ROOM_H, k: 'outer' });
    for (const r of fd.rooms) {
      solids.push({ x0: r.x0, y0: -20, x1: r.x1, y1: r.ceil, k: 'ceil' });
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
      return { ...d, state, panel, creak: 0, swing: state === 'closed' ? 0 : 1 };
    });
    this.world = { solids, plats };
    this.rooms = fd.rooms.map((r) => ({
      i: r.i, id: r.id, x0: r.x0, x1: r.x1, lit: this.map.seen.has(r.i), fade: this.map.seen.has(r.i) ? 1 : 0, peel: 0, peelDir: 1,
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
    return !this.doors.some((d) => d.x > lo && d.x < hi && d.state === 'closed');
  }

  // ------------------------------------------------------------ entities
  buildEntities() {
    const fd = this.fd, d = this.d;
    const dead = new Set(d.dead), woken = new Set(d.woken);
    this.zombies = [];
    for (const z of fd.zombies) {
      if (dead.has(z.id)) continue;
      const mv = d.moved[z.id];
      this.zombies.push(this.makeZombie({ ...z, x: mv ? mv[1] : z.x, asleep: z.asleep && !woken.has(z.id), awake: woken.has(z.id) }));
    }
    for (const rz of d.risen) {
      if (rz.dead) continue;
      this.zombies.push(this.makeZombie({ id: rz.id, type: 'risen', x: rz.x, room: rz.roomId, asleep: false, face: 1, hero: rz.hero, risenOf: rz }));
    }
    const blown = new Set(d.drums || []);
    this.drums = fd.drums.filter((q) => !blown.has(q.id)).map((q) => ({ ...q, y: ROOM_H, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0 }));
    const taken = new Set(d.loot);
    this.loot = fd.loot.filter((l) => !taken.has(l.id)).map((l) => ({ ...l, y: ROOM_H }));
    const off = new Set(d.turretsOff);
    this.turrets = fd.turrets.map((t) => ({ ...t, on: !off.has(t.id), ang: 0, sweep: 1, cd: 1, lock: 0, target: null }));
    this.bullets = [];
    this.scorch = (d.scorch || []).slice();
    this.horde = fd.horde ? { ...fd.horde, started: false, left: fd.horde.count, t: 0, k: 0 } : null;
    this.smoke = null;
    this.features = [];
    for (const r of fd.rooms) for (const f of r.features) this.features.push({ ...f, room: r.i });
    this.landingRoom = fd.rooms.find((r) => r.tpl === 'landing') || null;
  }

  makeZombie(z) {
    const k = zkind(z.type);
    const T = ZT[k];
    return {
      id: z.id, type: k, shownType: z.type, party: !!z.party, hero: z.hero || null, risenOf: z.risenOf || null,
      x: z.x, y: ROOM_H, w: T.w, h: T.h, vx: 0, vy: 0, onGround: true,
      hp: T.hp, maxHp: T.hp, face: z.face || 1, room: z.room,
      asleep: !!z.asleep, aware: !!z.awake, alert: 0, notice: 0, wakeT: 0, stun: 0, bite: 0, biteCd: 0,
      lunge: 0, lungeCd: 0, turnT: 2 + this.rng.next() * 4, wanderT: 0, wanderDir: 0, lost: 0, flash: 0, knock: 0, horde: !!z.horde,
    };
  }

  makeHero(ctx) {
    const def = ctx.heroDef;
    const h = {
      def, x: ctx.entryX, y: ROOM_H, w: HERO_W, h: HERO_H, vx: 0, vy: 0, onGround: true, face: this.fd.travel || 1,
      crouch: false, state: 'normal', stateT: 0, invuln: 0.6, fireCd: 0, hand: 0, kickT: 0, kickHit: false,
      useT: 0, creakDoor: null, listenT: 0, listenDoor: null, upHoldT: 0, coyote: 0, jumpBuf: 0, jumpHeld: false,
      specialCd: 0, overloadT: 0, dead: false, recoil: 0, squash: 0, ventIdx: -1, walkT: 0, sprint: false,
      useTarget: null, killer: null, lastRoom: -1,
    };
    if (ctx.entryKind === 'vent') {
      const v = this.fd.vents.find((q) => ctx.entryX >= q.x0 && ctx.entryX <= q.x1);
      h.ventIdx = v ? v.i : -1;
      h.y = DUCT_H - 1;
    }
    return h;
  }

  emit(e) { this.events.push(e); }
  toast(text, kind = 'info') { this.emit({ t: 'toast', text, kind }); }

  // ------------------------------------------------------------ reveal / noise
  revealRoom(i, how = 'soft', silent = false, dir = 1) {
    const r = this.rooms[i];
    if (!r || r.lit) return;
    r.lit = true;
    if (how === 'instant') r.fade = 1;
    if (how === 'peel') { r.peel = 0.001; r.peelDir = dir; }
    this.map.seen.add(i);
    this.map.newThisLife.add(`${this.n}:${i}`);
    if (!silent) this.emit({ t: 'reveal', room: i, how });
  }
  noise(roomI, spread = 1, cause = 'noise', x = null) {
    for (const z of this.zombies) {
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

  // ------------------------------------------------------------ update
  update(inp, dt = STEP) {
    this.t += dt;
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    const h = this.hero;
    if (!h.dead) this.updateHero(inp, dt);
    this.updateZombies(dt);
    this.updateDrums(dt);
    this.updateTurrets(dt);
    this.updateBullets(dt);
    this.updateHorde(dt);
    this.updateRooms(dt);
    if (this.smoke && (this.smoke.t -= dt) <= 0) this.smoke = null;
    for (const d of this.doors) d.swing = Math.min(1, d.swing + (d.state === 'closed' ? 0 : dt * (d.state === 'ajar' ? 1.4 : 6)));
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
    h.recoil = Math.max(0, h.recoil - dt * 8);
    h.squash *= 0.85;
    h.stateT += dt;

    // Overload: hold 1.5 s (not in a landing room or in a vent shaft... vents are fine)
    if (H('overload') && h.state !== 'dead' && !this.inLanding(h.x)) {
      h.overloadT += dt;
      if (h.overloadT >= 1.5) { this.overload(); return; }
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
    const busy = h.state === 'kick' || h.state === 'roll' || h.state === 'slam';
    h.crouch = H('down') && h.onGround && !busy;
    const wantH = h.crouch ? HERO_CROUCH_H : HERO_H;
    if (wantH !== h.h) h.h = wantH;
    const sprint = this.isClear() ? SPRINT : 1;
    h.sprint = sprint > 1;
    let mv = 0;
    if (!busy) {
      if (H('left')) mv -= 1;
      if (H('right')) mv += 1;
      if (h.crouch) mv = 0;
      if (mv) h.face = mv;
      const target = mv * RUN * sprint;
      const acc = h.onGround ? 1400 : 900;
      if (h.vx < target) h.vx = Math.min(target, h.vx + acc * dt);
      else if (h.vx > target) h.vx = Math.max(target, h.vx - acc * dt);
    }
    if (h.state === 'roll') { h.vx = h.face * 170; if (h.stateT >= 0.36) this.endState(); }
    if (h.state === 'slam') { h.vx = h.face * 210; this.slamHits(); if (h.stateT >= 0.34) this.endState(); }
    if (h.state === 'kick') { h.vx *= 0.7; this.kickStep(); if (h.stateT >= 0.25) this.endState(); }

    // Jump: coyote time and a jump buffer; a released jump falls sooner.
    h.coyote = h.onGround ? 0.08 : Math.max(0, h.coyote - dt);
    h.jumpBuf = P('jump') ? 0.1 : Math.max(0, h.jumpBuf - dt);
    if (h.jumpBuf > 0 && h.coyote > 0 && !busy && !h.crouch) {
      h.vy = -JUMP_V; h.coyote = 0; h.jumpBuf = 0; h.jumpHeld = true; h.squash = -0.35;
      this.emit({ t: 'jump', x: h.x, y: h.y });
    }
    if (!H('jump')) h.jumpHeld = false;
    const wasAir = !h.onGround, vyBefore = h.vy;
    stepBody(h, this.world, dt, { cutJump: !h.jumpHeld && h.vy < 0 });
    if (h.landed && wasAir) { h.squash = Math.min(0.5, vyBefore / 600); this.emit({ t: 'land', x: h.x, y: h.y, v: vyBefore }); }
    if (Math.abs(h.vx) > 5 && h.onGround) h.walkT += dt * Math.abs(h.vx) / RUN; else h.walkT = 0;

    // Entering a room you haven't seen (from a vent drop, say) lights it.
    const ri = this.roomAt(h.x);
    if (ri !== h.lastRoom) {
      if (!this.rooms[ri].lit) this.revealRoom(ri);
      if (h.lastRoom >= 0) this.rooms[ri].entered = true;
      h.lastRoom = ri;
    }

    // Actions
    if (!busy) {
      if (H('fire') && h.fireCd <= 0 && !h.crouch && true) this.fire();
      else if (H('fire') && h.fireCd <= 0 && h.crouch) this.fire();
      if (P('kick')) this.startKick();
      if (P('special') && h.specialCd <= 0) this.special();
    }
    this.updateUse(inp, dt);
    this.updateListen(inp, dt);
    if (h.state === 'normal') {
      for (const l of this.loot) { /* picked by Use */ }
    }
  }

  endState() { const h = this.hero; h.state = 'normal'; h.stateT = 0; }
  inLanding(x) { const r = this.landingRoom; return !!r && x >= r.x0 && x < r.x1; }

  // Clear floor: every room seen and no known living enemy.
  isClear() {
    if (this._clearT === this.t) return this._clear;
    this._clearT = this.t;
    this._clear = this.rooms.every((r) => r.lit) && this.zombies.length === 0 && !(this.horde && this.horde.left > 0);
    return this._clear;
  }

  fire() {
    const h = this.hero;
    const w = WEAPONS[h.def.weapon];
    h.fireCd = w.cd;
    h.recoil = 1;
    const y = h.y - (h.crouch ? 9 : 17);
    h.hand ^= 1;
    const x = h.x + h.face * 7;
    for (let k = 0; k < w.pellets; k++) {
      const spread = w.pellets > 1 ? ((k / (w.pellets - 1)) - 0.5) * 2 * w.spread : 0;
      this.bullets.push({ x, y: y + (w.alternate ? (h.hand ? -1 : 1) : 0), vx: h.face * w.speed, vy: spread * w.speed, dmg: w.dmg, range: w.range, travelled: 0, silent: w.silent, unawareX2: !!w.unawareX2, knock: w.knock, from: 'hero', weapon: h.def.weapon });
    }
    this.emit({ t: 'shot', x, y, face: h.face, weapon: h.def.weapon, shake: w.shake });
    if (!w.silent) this.noise(this.roomAt(h.x), 1, 'shot');
  }

  startKick() {
    const h = this.hero;
    if (!h.onGround && h.vy < -50) { /* air kick is fine too */ }
    h.state = 'kick'; h.stateT = 0; h.kickHit = false; h.crouch = false; h.h = HERO_H;
    this.emit({ t: 'kickSwing', x: h.x, y: h.y, face: h.face });
  }

  kickStep() {
    const h = this.hero;
    if (h.kickHit || h.stateT < 0.08) return;
    h.kickHit = true;
    const reach = h.x + h.face * 16;
    // a closed door in front
    for (const d of this.doors) {
      if (d.state !== 'closed') continue;
      const dx = (d.x - h.x) * h.face;
      if (dx > 0 && dx < 28 && h.y > DOOR_TOP + 10) { this.kickDoor(d, h.face); return; }
    }
    // a turret's control box
    for (const t of this.turrets) if (t.on && Math.abs(t.box - reach) < 12) { this.turretOff(t); return; }
    // a zombie in front
    let best = null, bd = 99;
    for (const z of this.zombies) {
      const dx = (z.x - h.x) * h.face;
      if (dx < -2 || dx > 20 || Math.abs(z.y - h.y) > 20) continue;
      if (dx < bd) { bd = dx; best = z; }
    }
    if (!best) return;
    const z = best;
    const fromBehind = !z.aware && z.face === h.face;
    if (z.asleep || fromBehind) {
      // Silent finish: no noise, no "!" anywhere.
      this.emit({ t: 'finish', x: z.x, y: z.y - 10, type: z.type });
      this.hitStop = 0.05;
      this.killZombie(z, 'finish', h.face);
      return;
    }
    // Shove
    this.hitStop = 0.04;
    z.vx = h.face * 160; z.knock = 0.25; z.stun = Math.max(z.stun, 0.35);
    this.damageZombie(z, 1, h.face, false);
    this.emit({ t: 'shove', x: z.x, y: z.y - 12, face: h.face });
  }

  kickDoor(d, dir) {
    d.state = 'kicked'; d.panel.off = true; d.swing = 1;
    this.d.doors[d.id] = 'kicked';
    this.hitStop = 0.06;
    const beyond = dir > 0 ? d.rooms[1] : d.rooms[0];
    this.emit({ t: 'doorKick', x: d.x, dir, id: d.id });
    for (const z of this.zombies) if (Math.abs(z.x - d.x) <= KICK_STUN_R && Math.abs(z.y - ROOM_H) < 30) {
      z.stun = 1; z.asleep = false; z.aware = true; z.alert = 0;
      z.vx = dir * 60;
      this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
    }
    this.revealRoom(beyond, 'peel', false, dir);
    this.revealRoom(dir > 0 ? d.rooms[0] : d.rooms[1]);
    this.noise(beyond, 1, 'kick');
  }

  // ------------------------------------------------------------ use / up
  useTargets() {
    const h = this.hero;
    const out = [];
    if (h.state === 'vent') {
      const v = this.fd.vents[h.ventIdx];
      for (const g of v.grates) if (Math.abs(g.x - h.x) < 12) out.push({ k: 'ventOut', x: g.x, label: 'Drop out', d: Math.abs(g.x - h.x), g });
      return out;
    }
    for (const d of this.doors) {
      if (d.state !== 'closed') continue;
      const dist = Math.abs(d.x - h.x);
      if (dist < 22 && h.y > DOOR_TOP + 10) out.push({ k: 'door', door: d, label: 'Open', d: dist, door1: true });
    }
    if (out.length) return out; // a door beats anything else
    for (const f of this.features) {
      const dist = Math.abs(f.x - h.x);
      if (dist > 14 || h.y < ROOM_H - 2) continue;
      if (f.t === 'stairsUp') out.push({ k: 'up', f, label: f.roof ? 'Roof' : 'Stairs up', d: dist, upward: true });
      if (f.t === 'stairsDown') out.push({ k: 'down', f, label: 'Stairs down', d: dist });
      if (f.t === 'exit') out.push({ k: 'exit', f, label: 'Revolving doors', d: dist });
      if (f.t === 'shaft' && f.drop) out.push({ k: 'shaft', f, label: this.ctx.crew.hearts <= 2 ? 'Drop (fatal)' : 'Drop', d: dist });
      if (f.t === 'fuse') out.push({ k: 'fuse', f, label: this.ctx.landingPowered ? 'Fuse on' : 'Flip fuse', d: dist });
      if (f.t === 'elevator' && this.ctx.landingPowered) out.push({ k: 'ride', f, label: 'Ride up', d: dist, upward: true });
      if (f.t === 'elevator' && !this.ctx.landingPowered) out.push({ k: 'dead-elevator', f, label: 'No power', d: dist });
    }
    for (const v of this.fd.vents) for (const g of v.grates) {
      const dist = Math.abs(g.x - h.x);
      if (dist < 10 && h.y - h.h <= DUCT_H + 30) {
        out.push(h.def.noVents ? { k: 'big', label: 'Too big to fit', d: dist } : { k: 'ventIn', g, v, label: 'Vent', d: dist, upward: true });
      }
    }
    for (const l of this.loot) {
      const dist = Math.abs(l.x - h.x);
      if (dist < 12 && Math.abs(h.y - l.y) < 30) out.push({ k: 'loot', l, label: l.kind === 'snack' ? 'Eat snack' : 'Take supplies', d: dist });
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }

  updateUse(inp, dt) {
    const h = this.hero;
    if (h.state !== 'normal' && h.state !== 'vent') { h.useTarget = null; h.upHoldT = 0; return; }
    const ts = this.useTargets();
    h.useTarget = ts[0] || null;
    if (inp.pressed('use') && h.useTarget) { this.doUse(h.useTarget); return; }
    // Hold Up 0.3 s: take an upward way.
    const up = ts.find((t) => t.upward);
    if (up && inp.held('up')) {
      h.upHoldT += dt;
      h.upTarget = up;
      if (h.upHoldT >= 0.3) { h.upHoldT = 0; this.doUse(up); }
    } else h.upHoldT = 0;
  }

  doUse(t) {
    const h = this.hero;
    switch (t.k) {
      case 'door': {
        h.state = 'creak'; h.stateT = 0; h.creakDoor = t.door; h.vx = 0;
        h.face = Math.sign(t.door.x - h.x) || h.face;
        t.door.state = 'ajar'; t.door.swing = 0; // swings slowly while the creak plays
        this.emit({ t: 'creak', x: t.door.x });
        break;
      }
      case 'up': this.request = { t: t.f.roof ? 'roof' : 'up' }; break;
      case 'down': this.request = { t: 'down' }; break;
      case 'exit': this.request = { t: 'win' }; break;
      case 'shaft': this.request = { t: 'shaft' }; break;
      case 'fuse':
        if (!this.ctx.landingPowered) { this.request = { t: 'fuse' }; this.emit({ t: 'fuseFlip', x: t.f.x }); }
        break;
      case 'ride': this.request = { t: 'ride' }; break;
      case 'dead-elevator': this.toast('No power: flip the fuse box'); break;
      case 'big': this.toast('Too big to fit'); break;
      case 'ventIn':
        h.state = 'vent'; h.ventIdx = t.v.i; h.x = t.g.x; h.y = DUCT_H - 1; h.vx = 0; h.vy = 0;
        this.emit({ t: 'vent', x: h.x, in: true });
        for (const z of this.zombies) if (z.aware) z.lost = 2.5;
        break;
      case 'ventOut':
        h.state = 'normal'; h.stateT = 0; h.x = t.g.x; h.y = DUCT_H + h.h + 1; h.vy = 40; h.vx = 0;
        this.emit({ t: 'vent', x: h.x, in: false });
        break;
      case 'loot': {
        const l = t.l;
        this.loot = this.loot.filter((q) => q !== l);
        this.d.loot.push(l.id);
        if (l.kind === 'crate') { this.request = { t: 'supplies', amount: l.amount }; this.emit({ t: 'pickup', x: l.x, y: l.y - 8, text: `+${l.amount} supplies` }); }
        if (l.kind === 'snack') { this.request = { t: 'heal', amount: l.heal }; this.emit({ t: 'pickup', x: l.x, y: l.y - 8, text: 'Snack' }); }
        break;
      }
    }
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
    if (!(h.crouch && h.state === 'normal')) { if (h.listenT > 0) this.emit({ t: 'listenStop' }); h.listenT = 0; h.listenDoor = null; return; }
    const d = this.doors.find((q) => q.state === 'closed' && Math.abs(q.x - h.x) < 18);
    if (!d) { h.listenT = 0; h.listenDoor = null; return; }
    if (h.listenDoor !== d) { h.listenDoor = d; h.listenT = 0; h.listenDone = false; this.emit({ t: 'listenStart', x: d.x, beyond: this.beyond(d) }); }
    h.listenT += dt;
    if (h.listenT >= 1 && !h.listenDone) {
      h.listenDone = true;
      const room = this.beyond(d);
      const inRoom = this.zombies.filter((z) => this.roomAt(z.x) === room);
      const awake = inRoom.filter((z) => !z.asleep).length;
      this.map.heard[d.id] = [inRoom.length, awake];
      this.toast(inRoom.length ? `Groans: ${inRoom.length}, ${awake} awake` : 'Quiet', 'listen');
      this.emit({ t: 'listenDone', count: inRoom.length, awake });
    }
  }
  beyond(d) { return this.hero.x < d.x ? d.rooms[1] : d.rooms[0]; }

  updateVent(inp, dt) {
    const h = this.hero;
    const v = this.fd.vents[h.ventIdx];
    let mv = 0;
    if (inp.held('left')) mv -= 1;
    if (inp.held('right')) mv += 1;
    if (mv) h.face = mv;
    h.vx = mv * VENT_SPEED;
    h.x = Math.max(v.x0 + 6, Math.min(v.x1 - 6, h.x + h.vx * dt));
    h.walkT += mv ? dt : 0;
    if (mv && Math.floor(h.walkT * 4) !== Math.floor((h.walkT - dt) * 4)) this.emit({ t: 'ventStep', x: h.x });
    this.updateUse(inp, dt);
    // Seeing out of a vent: rooms under the duct light as you crawl over.
    const ri = this.roomAt(h.x);
    if (!this.rooms[ri].lit) this.revealRoom(ri, 'soft');
    h.lastRoom = ri;
  }

  special() {
    const h = this.hero;
    const def = h.def;
    h.specialCd = def.specialCd;
    if (def.special === 'roll') { h.state = 'roll'; h.stateT = 0; h.invuln = Math.max(h.invuln, 0.4); this.emit({ t: 'roll', x: h.x, y: h.y, face: h.face }); }
    if (def.special === 'slam') { h.state = 'slam'; h.stateT = 0; h.slamHit = new Set(); this.emit({ t: 'slam', x: h.x, y: h.y, face: h.face }); }
    if (def.special === 'smoke') {
      this.smoke = { x: h.x, y: h.y - 10, r: 24, t: 3 };
      for (const z of this.zombies) if (z.aware && Math.abs(z.x - h.x) < 160) z.lost = 3;
      this.emit({ t: 'smoke', x: h.x, y: h.y - 10 });
    }
  }

  slamHits() {
    const h = this.hero;
    for (const d of this.doors) {
      if (d.state !== 'closed') continue;
      const dx = (d.x - h.x) * h.face;
      if (dx > 0 && dx < 12) { this.kickDoor(d, h.face); this.endState(); return; }
    }
    for (const z of this.zombies) {
      if (h.slamHit.has(z) || Math.abs(z.x - h.x) > 12 || Math.abs(z.y - h.y) > 20) continue;
      h.slamHit.add(z);
      z.vx = h.face * 220; z.knock = 0.3; z.stun = Math.max(z.stun, 0.6);
      this.damageZombie(z, 1, h.face, false);
      this.emit({ t: 'shove', x: z.x, y: z.y - 12, face: h.face });
      this.hitStop = 0.03;
    }
  }

  // ------------------------------------------------------------ hurt / death
  hurtHero(halves, killer, fromX = null) {
    const h = this.hero;
    if (h.dead || h.invuln > 0 || h.state === 'roll' || this.ctx.god) return false;
    if (this.smoke && Math.hypot(h.x - this.smoke.x, h.y - 10 - this.smoke.y) < this.smoke.r && killer !== 'explosion') { /* hidden */ }
    this.ctx.crew.hearts -= halves;
    h.invuln = 1;
    const dir = fromX === null ? -h.face : Math.sign(h.x - fromX) || 1;
    if (h.state !== 'vent') { h.vx = dir * 120; h.vy = Math.min(h.vy, -90); }
    if (h.state === 'creak') { h.state = 'normal'; if (h.creakDoor) this.finishCreak(); }
    this.emit({ t: 'hurt', x: h.x, y: h.y - 14, halves });
    if (this.ctx.crew.hearts <= 0) {
      this.ctx.crew.hearts = 0;
      h.dead = true; h.killer = killer; h.state = 'dead';
      this.emit({ t: 'heroDie', x: h.x, y: h.y, killer });
      this.request = { t: 'death', killer };
    }
    return true;
  }

  overload() {
    const h = this.hero;
    h.overloadT = 0;
    // The final full scan: the whole floor's layout and every enemy on it.
    for (const r of this.rooms) { if (!r.lit) { r.lit = true; r.fade = 0; this.map.seen.add(r.i); this.map.newThisLife.add(`${this.n}:${r.i}`); } }
    this.map.scanned = true;
    this.emit({ t: 'overload', x: h.x, y: h.y - 14, line: h.def.lines.overload });
    this.explode(h.x, h.y - 10, OVERLOAD_R, 0, 'overload');
    h.dead = true; h.killer = 'Overload'; h.state = 'dead';
    this.ctx.crew.hearts = 0;
    this.slowmo = { t: 0.5, scale: 0.3 };
    this.request = { t: 'death', killer: 'Overload', overload: true };
  }

  // ------------------------------------------------------------ zombies
  damageZombie(z, dmg, dir, noisy = true, silentKill = false) {
    if (z.stun > 0) dmg *= 2;
    z.hp -= dmg;
    z.flash = 0.08;
    if (!z.aware && !z.asleep) { z.aware = true; z.alert = 0.25; this.emit({ t: 'notice', x: z.x, y: z.y - z.h, id: z.id }); }
    if (z.asleep) { z.asleep = false; z.aware = true; z.alert = 0.3; this.emit({ t: 'wake', x: z.x, y: z.y - z.h, id: z.id }); }
    this.emit({ t: 'hit', x: z.x, y: z.y - z.h / 2, dir, type: z.type });
    if (z.hp <= 0) this.killZombie(z, silentKill ? 'finish' : 'shot', dir);
  }

  killZombie(z, how, dir = 1) {
    this.zombies = this.zombies.filter((q) => q !== z);
    if (how === 'shot') this.hitStop = Math.max(this.hitStop, 0.035); // a beat on every kill
    if (z.horde) { this.emit({ t: 'zdie', x: z.x, y: z.y, type: z.type, how, dir, party: z.party, hero: z.hero }); return; }
    if (z.risenOf) z.risenOf.dead = true;
    else this.d.dead.push(z.id);
    this.emit({ t: 'zdie', x: z.x, y: z.y, type: z.type, how, dir, party: z.party, hero: z.hero, id: z.id });
    this.kills = (this.kills || 0) + 1;
    if (this.zombies.length === 0 && this.rooms.every((r) => r.lit)) this.emit({ t: 'floorClear' });
  }

  canSee(z, h) {
    if (h.state === 'vent' || h.dead) return false;
    if (this.smoke && Math.abs(h.x - this.smoke.x) < this.smoke.r) return false;
    const dx = h.x - z.x;
    if (Math.sign(dx) !== z.face && Math.abs(dx) > 6) return false;
    if (Math.abs(dx) > 150 || Math.abs(h.y - z.y) > 50) return false;
    const zr = this.roomAt(z.x), hr = this.roomAt(h.x);
    if (Math.abs(zr - hr) > 1) return false;
    return this.clearBetween(z.x, h.x);
  }

  updateZombies(dt) {
    const h = this.hero;
    const hr = this.roomAt(h.x);
    for (const z of this.zombies.slice()) {
      z.flash = Math.max(0, z.flash - dt);
      z.biteCd = Math.max(0, z.biteCd - dt);
      z.lungeCd = Math.max(0, z.lungeCd - dt);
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
        // Wakes after 3 s with the hero within 64 px in its room.
        const near = !h.dead && h.state !== 'vent' && zr === hr && Math.abs(h.x - z.x) < 64 && Math.abs(h.y - z.y) < 50;
        z.wakeT = near ? z.wakeT + dt : Math.max(0, z.wakeT - dt * 0.5);
        if (z.wakeT >= 3) this.wake(z, 'near');
        z.vx = 0;
        stepBody(z, this.world, dt);
        continue;
      }
      if (z.alert > 0) { z.alert -= dt; z.vx = 0; stepBody(z, this.world, dt); if (z.aware && !h.dead) z.face = Math.sign(h.x - z.x) || z.face; continue; }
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
      if (h.dead || h.state === 'vent') { z.lost = 2; continue; }
      const dx = h.x - z.x;
      const adx = Math.abs(dx);
      z.face = Math.sign(dx) || z.face;
      // Bite: wind up, then bite if the hero is still in the mouth.
      if (z.bite > 0) {
        z.bite -= dt;
        z.vx = 0;
        if (z.bite <= 0) {
          if (this.inMouth(z, h)) { if (this.hurtHero(2, z.shownType === 'risen' ? 'Risen crew' : cap(z.shownType), z.x)) this.emit({ t: 'bite', x: h.x, y: h.y - 14 }); }
          z.biteCd = 0.9;
        }
        stepBody(z, this.world, dt);
        continue;
      }
      if (this.inMouth(z, h, 3) && z.biteCd <= 0 && z.lunge <= 0) { z.bite = 0.3; this.emit({ t: 'biteWind', x: z.x, y: z.y - z.h, id: z.id }); continue; }
      if (z.type === 'runner') {
        if (z.lunge > 0) {
          z.lunge -= dt;
          if (this.inMouth(z, h, 2)) { if (this.hurtHero(2, 'Runner', z.x)) this.emit({ t: 'bite', x: h.x, y: h.y - 14 }); z.lunge = 0; z.biteCd = 0.9; }
        } else if (adx > 24 && adx < 60 && z.onGround && z.lungeCd <= 0 && Math.abs(h.y - z.y) < 30) {
          z.lunge = 0.45; z.lungeCd = 1.4; z.vy = -150; z.vx = z.face * 190;
          this.emit({ t: 'lunge', x: z.x, y: z.y, id: z.id });
        }
      }
      if (z.lunge <= 0) z.vx = adx > 6 ? z.face * T.speed : 0;
      stepBody(z, this.world, dt);
    }
  }
  inMouth(z, h, slack = 0) {
    if (h.state === 'vent' || h.dead) return false;
    const top = z.y - z.h;
    const mouth = { x0: z.face > 0 ? z.x : z.x - 13 - slack, x1: z.face > 0 ? z.x + 13 + slack : z.x, y0: top + 1, y1: top + 13 };
    return overlap(mouth, aabb(h));
  }

  // ------------------------------------------------------------ bullets
  updateBullets(dt) {
    const out = [];
    for (const b of this.bullets) {
      const step = Math.hypot(b.vx, b.vy) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.travelled += step;
      let dead = b.travelled > b.range;
      if (!dead) for (const s of this.world.solids) {
        if (s.off) continue;
        if (b.x >= s.x0 && b.x <= s.x1 && b.y >= s.y0 && b.y <= s.y1) { dead = true; this.emit({ t: 'spark', x: b.x - Math.sign(b.vx) * 2, y: b.y, dir: -Math.sign(b.vx) }); break; }
      }
      if (!dead && b.from === 'hero') {
        for (const z of this.zombies) {
          const box = aabb(z);
          if (b.x >= box.x0 && b.x <= box.x1 && b.y >= box.y0 && b.y <= box.y1) {
            const unaware = z.asleep || !z.aware;
            let dmg = b.dmg * (b.unawareX2 && unaware ? 2 : 1);
            z.vx += Math.sign(b.vx) * b.knock; z.knock = Math.max(z.knock, 0.08);
            this.damageZombie(z, dmg, Math.sign(b.vx), !b.silent, b.silent && unaware);
            dead = true; break;
          }
        }
        if (!dead) for (const d of this.drums) {
          if (d.state !== 'ok') continue;
          if (Math.abs(b.x - d.x) <= d.w / 2 && b.y >= d.y - d.h && b.y <= d.y) { this.lightDrum(d, 0.1, 0); dead = true; break; }
        }
        if (!dead) for (const t of this.turrets) {
          if (t.on && Math.abs(b.x - t.box) < 5 && Math.abs(b.y - (ROOM_H - 26)) < 7) { this.turretOff(t); dead = true; break; }
        }
      }
      if (!dead && b.from === 'turret') {
        const h = this.hero;
        const hb = aabb(h);
        if (h.state !== 'vent' && b.x >= hb.x0 && b.x <= hb.x1 && b.y >= hb.y0 && b.y <= hb.y1) { this.hurtHero(2, 'Turret', b.x - b.vx * 0.05); dead = true; }
        if (!dead) for (const z of this.zombies) {
          const box = aabb(z);
          if (b.x >= box.x0 && b.x <= box.x1 && b.y >= box.y0 && b.y <= box.y1) { this.damageZombie(z, 1, Math.sign(b.vx)); dead = true; break; }
        }
      }
      if (!dead) out.push(b);
    }
    this.bullets = out;
  }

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
  explode(x, y, r, chain, cause) {
    this.emit({ t: 'boom', x, y, r, chain, cause });
    this.scorch.push([Math.round(x), cause === 'overload' ? 2 : 1]);
    (this.d.scorch = this.d.scorch || []).push([Math.round(x), cause === 'overload' ? 2 : 1]);
    if (chain >= 2 && cause === 'drum') this.slowmo = { t: 0.4, scale: 0.3 };
    for (const z of this.zombies.slice()) {
      if (Math.hypot(z.x - x, z.y - 12 - y) <= r) { z.hp = 0; this.killZombie(z, 'blast', Math.sign(z.x - x) || 1); }
    }
    const h = this.hero;
    if (cause !== 'overload' && Math.hypot(h.x - x, h.y - 13 - y) <= r) this.hurtHero(4, 'Explosion', x);
    for (const d of this.drums) {
      if (d.state === 'ok' && Math.hypot(d.x - x, d.y - 8 - y) <= r) this.lightDrum(d, this.rng.range(0.12, 0.3), chain + 1);
    }
    for (const d of this.doors) {
      if (d.state === 'closed' && Math.abs(d.x - x) <= r && y > DOOR_TOP - 20) {
        d.state = 'kicked'; d.panel.off = true; this.d.doors[d.id] = 'kicked';
        this.emit({ t: 'doorKick', x: d.x, dir: Math.sign(d.x - x) || 1, id: d.id, blast: true });
        this.revealRoom(d.rooms[0]); this.revealRoom(d.rooms[1]);
      }
    }
    for (const t of this.turrets) if (t.on && Math.abs(t.x - x) <= r) this.turretOff(t);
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
      if (!h.dead && h.state !== 'vent' && h.x > room.x0 && h.x < room.x1 && (Math.abs(h.vx) > 4 || !h.onGround)) targets.push(h);
      for (const z of this.zombies) if (z.x > room.x0 && z.x < room.x1 && Math.abs(z.vx) > 4) targets.push(z);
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

  // ------------------------------------------------------------ the Street Doors horde
  updateHorde(dt) {
    const hd = this.horde;
    if (!hd || this.hero.dead) return;
    if (!hd.started) {
      if (this.roomAt(this.hero.x) >= hd.room) { hd.started = true; hd.rng = new Rng(hash(this.ctx.seed, 'set', this.n, this.ctx.streetAttempt || 0)); this.toast('Here they come!', 'alarm'); this.emit({ t: 'horde' }); }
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

  // ------------------------------------------------------------ saving
  captureDelta() {
    const d = this.d;
    d.woken = [];
    d.moved = {};
    for (const z of this.zombies) {
      if (z.horde) continue;
      if (z.risenOf) { z.risenOf.x = Math.round(z.x); z.risenOf.roomId = this.roomAt(z.x); continue; }
      const orig = this.fd.zombies.find((q) => q.id === z.id);
      if (orig && orig.asleep && !z.asleep) d.woken.push(z.id);
      else if (orig && !orig.asleep && z.aware) d.woken.push(z.id);
      if (orig && Math.abs(orig.x - z.x) > 2) d.moved[z.id] = [this.roomAt(z.x), Math.round(z.x)];
    }
    return d;
  }
}

export function emptyDelta() {
  return {
    seen: [], known: [], heard: {}, doors: {}, dead: [], woken: [], moved: {}, drift: [], loot: [],
    turretsOff: [], uvOff: [], lockdownsOpen: [], switches: [], breaches: [], rescued: [], deaths: [],
    risen: [], items: [], setPiece: null, burst: [], drums: [], scorch: [],
  };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
