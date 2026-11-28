// drumsfloor.js: rolling fuel drums (request 65), mixed into Floor.prototype
// by floor.js like arsenalfloor.js. A kick (or a blower, hose or sax blast)
// tips a drum onto its side and rolls it along the floor: ~140 px/s, slowing
// to a stop in ~2.5 s, through open doorways, stopping at closed doors, walls
// and solid props, falling off any edge under gravity, nudging zombies aside
// (a 0.3 s stun, no damage) and passing its push on to a standing drum it
// meets. Rolling never sets it off; shots, blasts and flames still do, where
// it is (the usual fixed 64 px radius and chains). DOM-free, fixed step, no
// randomness: replays stay the same. A tipped drum's spot is saved in the
// floor delta (drumAt: { id: [x, y] }).
import { stepBody, aabb, overlap } from './physics.js';
import { immovable } from './mobsfloor.js';

export const ROLL_V = 140;          // px/s off a kick
export const ROLL_DECEL = ROLL_V / 2.5; // px/s/s: a kicked drum stops in 2.5 s (~175 px)
const QUARTER = 11;                 // px rolled per quarter turn (the 90-degree draw steps)
const BUMP_STUN = 0.3;

export const drumsMethods = {
  // the drum a kick would roll: on the ground (or a ledge) just in front, clear of closed doors
  drumInFront() {
    const h = this.hero;
    let best = null, bd = 99;
    for (const d of this.drums) {
      if (d.state === 'gone') continue;
      const dx = (d.x - h.x) * h.face;
      if (dx < -(d.w / 2) || dx > 14 + d.w / 2 || Math.abs(d.y - h.y) > 12 || !this.clearBetween(h.x, d.x)) continue;
      if (dx < bd) { bd = dx; best = d; }
    }
    return best;
  },
  kickDrum(d, dir) {
    this.hitStop = 0.04;
    this.rollDrum(d, dir * ROLL_V);
    this.emit({ t: 'drumKick', x: d.x, y: d.y - 8, face: dir });
    this.noise(this.roomAt(d.x), 0, 'kick'); // loud: wakes its room, like a door kick
  },
  // set a drum rolling at vx (never slower than it already rolls that way)
  rollDrum(d, vx) {
    if (d.state === 'gone') return;
    const fresh = !d.vx || Math.sign(d.vx) !== Math.sign(vx);
    if (!fresh && Math.abs(d.vx) >= Math.abs(vx)) return;
    if (!d.tipped) { d.tipped = true; d.rot = vx > 0 ? 1 : 3; }
    d.vx = vx;
    if (fresh) d.bumped = new Set();
  },
  // the forced-movement Arsenal (blower, hose, sax): drums in front within reach
  pushDrums(reach, vx) {
    const h = this.hero;
    for (const d of this.drums) {
      if (d.state === 'gone') continue;
      const dx = (d.x - h.x) * h.face;
      if (dx < -4 || dx > reach + d.w / 2 || Math.abs(d.y - h.y) > 24 || !this.clearBetween(h.x, d.x)) continue;
      this.rollDrum(d, h.face * vx);
    }
  },
  updateRolls(dt) {
    for (const d of this.drums) {
      if (d.state === 'gone' || (!d.vx && d.onGround !== false)) continue;
      const x0 = d.x, v0 = d.vx, air = d.onGround === false, vy0 = d.vy || 0;
      d.vy = d.vy || 0;
      stepBody(d, this.world, dt);
      d.room = this.roomAt(d.x);
      // quarter turns as it goes; a soft clunk every turn, quieter as it slows
      const was = Math.floor((d.roll || 0) / QUARTER);
      d.roll = (d.roll || 0) + Math.abs(d.x - x0);
      const now = Math.floor(d.roll / QUARTER);
      if (now !== was) {
        d.rot = (((d.rot || 0) + Math.sign(d.vx || v0) * (now - was)) % 4 + 4) % 4;
        if (now % 4 === 0) this.sfx('shield-clang', { rate: 1.5, vol: 0.18 + 0.3 * Math.min(1, Math.abs(d.vx) / ROLL_V), max: 2 });
      }
      if (d.landed && air && vy0 > 60) { this.emit({ t: 'clang', x: d.x, y: d.y - 4 }); this.sfx('shield-clang', { rate: 0.8, vol: 0.6 }); }
      if (d.hitWall) { // a closed door, a wall, a desk: it stops with a clang
        if (Math.abs(v0) > 25) { this.emit({ t: 'clang', x: d.x + Math.sign(v0) * 6, y: d.y - 8 }); this.sfx('shield-clang', { rate: 0.9, vol: 0.5 + 0.4 * Math.min(1, Math.abs(v0) / ROLL_V) }); }
        this.stopDrum(d);
        continue;
      }
      if (d.onGround) {
        const s = Math.abs(d.vx) - ROLL_DECEL * dt;
        if (s <= 0) { this.stopDrum(d); continue; }
        d.vx = Math.sign(d.vx) * s;
      }
      if (Math.abs(d.vx) > 20) this.drumBumps(d);
    }
  },
  stopDrum(d) {
    d.vx = 0;
    if (d.rot % 2 === 0) d.rot = (d.rot + 1) % 4; // it comes to rest on its side
  },
  drumBumps(d) {
    const box = aabb(d), dir = Math.sign(d.vx);
    for (const z of this.zombies) {
      if (z.vent !== null || z.ceiling || z.held || z.hp <= 0 || d.bumped.has(z.id)) continue;
      if (!overlap(box, aabb(z)) || (z.x - d.x) * dir < -2) continue;
      d.bumped.add(z.id);
      if (immovable(z)) { // a brute (or a boss, the mascot) stops it dead
        d.x = z.x - dir * (z.w / 2 + d.w / 2 + 0.5);
        this.emit({ t: 'clang', x: d.x + dir * 6, y: d.y - 8 });
        this.sfx('shield-clang', { rate: 0.9, vol: 0.5 });
        this.stopDrum(d);
        return;
      }
      // nudged aside: a short stagger the way it rolls, a 0.3 s stun, no damage
      z.vx = dir * 110; z.knock = Math.max(z.knock || 0, 0.2); z.stun = Math.max(z.stun || 0, BUMP_STUN);
      z.lunge = 0; z.bite = 0; z.charge = null;
      if (z.asleep) { z.asleep = false; z.aware = true; z.alert = 0; }
      this.emit({ t: 'stun', x: z.x, y: z.y - z.h, id: z.id });
      this.sfx('door-kick-shove', { rate: 1.3, vol: 0.45, max: 2 });
      d.vx *= 0.75;
    }
    // a standing drum takes the push; this one stops
    for (const o of this.drums) {
      if (o === d || o.state === 'gone' || o.vx || d.bumped.has(o.id) || !overlap(box, aabb(o)) || (o.x - d.x) * dir < 0) continue;
      d.bumped.add(o.id);
      const v = d.vx * 0.85;
      this.stopDrum(d);
      this.rollDrum(o, v); o.bumped.add(d.id);
      this.emit({ t: 'clang', x: (o.x + d.x) / 2, y: d.y - 8 });
      this.sfx('shield-clang', { rate: 1.1, vol: 0.5 });
      return;
    }
  },
  // the first unlit drum a shot's step (ox,oy) -> (b.x,b.y) passes through before
  // the wall it stops at (wall: shotSolid's { t } or null)
  drumOnShot(ox, oy, b, wall) {
    let best = null, bt = 2;
    for (const d of this.drums) {
      if (d.state !== 'ok') continue;
      // 4 px of grace on top: a standing hero's shot flies at y 73 and a drum's top is at 74
      const t = segHit(ox, oy, b.x, b.y, { x0: d.x - d.w / 2, y0: d.y - d.h - 4, x1: d.x + d.w / 2, y1: d.y });
      if (t !== null && (!wall || t <= wall.t) && t < bt) { bt = t; best = d; }
    }
    return best;
  },
  // the saved spots of tipped drums (captureDelta)
  saveDrums() {
    const at = {};
    for (const d of this.drums) if (d.tipped && d.state !== 'gone') at[d.id] = [Math.round(d.x), Math.round(d.y)];
    this.d.drumAt = at;
  },
};

// where a segment first touches a box (0..1), or null (inclusive edges, like the old point test)
function segHit(xa, ya, xb, yb, s) {
  let t0 = 0, t1 = 1;
  const dx = xb - xa, dy = yb - ya;
  for (const [p, q] of [[-dx, xa - s.x0], [dx, s.x1 - xa], [-dy, ya - s.y0], [dy, s.y1 - ya]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return t0;
}
