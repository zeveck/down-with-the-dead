// arsenalfloor.js: the Arsenal on a live floor (mixed into Floor.prototype by
// floor.js): carrying a found weapon, Swap, pickups and hand-overs, all 26
// weapons' behaviours, their projectiles, placed props, and what they do to
// zombies (freeze, pin, burn, pull, dance, launch). DOM-free and seeded: spread
// and other rolls use the floor's life stream; looks are only described in
// events (fx.js, audio.js, world.js turn them into pixels and sound).
//
// Rules from the design's review (2026-11-27): brutes are never moved (no pull,
// drag, launch or knockback), pins and stuns on a brute last at most 2 s, freeze
// only slows a brute (half speed 3 s) and never shatters it, only the One-Liner
// kills one outright. Forced movement uses the zombies' own body physics, so
// closed and sealed doors, walls and props stop it; a siege wave never leaves
// the copy room. "Quiet" wakes only its own room, "loud" the rooms either side.
import { ROOM_H, DOOR_TOP, DUCT_H } from './consts.js';
import { stepBody, aabb } from './physics.js';
import { ARSENAL, TIER_COLOUR, isMelee, sfxOf } from './arsenal.js';
import { HEROES, maxHeartsOf } from './crew.js';
import { immovable, bigOne } from './mobsfloor.js';
const NAIL_PIN = 1.2; // s a nail holds a zombie to a wall (issue #6)

const ACID_W = 28;
// The extinguisher (issue #23). Foam lies slick on the floor; a zombie that steps in it, or is sprayed, skids, takes
// the ones it slides into with it, and lands flat on its back, open to a takedown. Every fall wears the foam out.
// Empty, the canister goes off down the hall. Brutes, bosses and the mascot only lose their footing (never moved).
const FOAM_REACH = 60, FOAM_W = 24, FOAM_S = 9, FOAM_MAX = 9, FOAM_WEAR = 2.2;
const SKID_T = 0.45, SKID_MAX = 1.1, SKID_V = 135, DOWN_T = 2.4, UP_CD = 1.1, FOAMED_T = 6;
const BOOM_R = 96, BOOM_CAP = 8, BOOM_T = 4;
// brute rules (never moved; stuns and pins capped at 2 s) cover the new zombies' bosses
// and the mascot too; only brutes and bosses shrug off a one-hit axe and freeze (bigOne)
const brute = (z) => immovable(z);
const fix = (v) => Math.max(0, +v.toFixed(2));

function segBox(xa, ya, xb, yb, s) {
  let t0 = 0, t1 = 1;
  const dx = xb - xa, dy = yb - ya;
  for (const [p, q] of [[-dx, xa - s.x0], [dx, s.x1 - xa], [-dy, ya - s.y0], [dy, s.y1 - ya]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return t0;
}

export const arsenalMethods = {
  initArsenal() {
    this.shots = [];     // found-weapon projectiles
    this.flares = [];    // flares stuck to a door or wall, burning 6 s
    this.props = [];     // placed boomboxes
    this.wells = [];     // gravity grenades pulling
    this.beams = [];     // freeze ray / One-Liner lines (look)
    this.foam = [];      // the extinguisher's slick patches
  },
  // the found weapon in hand (null when the hero's own gun is up, or none is carried)
  found() {
    const c = this.crew;
    if (!c.heavy || c.hand === 'own') return null;
    return ARSENAL[c.heavy.type] ? c.heavy : null;
  },
  foundDef() { const f = this.found(); return f ? ARSENAL[f.type] : null; },

  // Swap weapon: the found weapon <-> the hero's own gun (a fresh press).
  swapWeapon() {
    const c = this.crew, h = this.hero;
    if (!c.heavy) return false;
    this.releaseFire();
    c.hand = c.hand === 'own' ? 'found' : 'own';
    h.swing = null; h.fireCd = Math.max(h.fireCd, 0.15); h.swapT = this.t;
    const name = c.hand === 'own' ? this.weapon().name : ARSENAL[c.heavy.type].short;
    this.sfx('switch-click', { vol: 0.7, rate: c.hand === 'own' ? 0.9 : 1.15 });
    this.emit({ t: 'swap', to: c.hand, type: c.heavy.type, x: h.x, y: h.y - 18 });
    this.toast(`In hand: ${name}`, 'info');
    return true;
  },

  noiseOf(def, room = this.roomAt(this.hero.x)) {
    if (def.noise === 'loud') this.noise(room, 1, 'shot');
    else if (def.noise === 'quiet') this.noise(room, 0, 'shot');
  },

  // ---------------------------------------------------------------- pick up
  foundLabel(it) {
    const w = ARSENAL[it.type];
    if (!w) return `Take ${it.type}`;
    if (w.noVesper && this.hero.def.id === 'vesper') return 'Holy water? No thanks';
    return this.crew.heavy ? `Swap for ${w.short}` : `Take ${w.short}`;
  },
  takeFound(it) {
    const c = this.crew, h = this.hero, w = ARSENAL[it.type];
    if (w.noVesper && h.def.id === 'vesper') { this.toast('Holy water? Darling, no.', 'bad'); this.sfx('uv-burn', { vol: 0.4, max: 1 }); return false; }
    this.items = this.items.filter((q) => q !== it);
    if (it.dropped) this.d.items = this.d.items.filter((q) => q.id !== it.id);
    else this.d.loot.push(it.id);
    // carrying one already: the old one drops where you stand
    if (c.heavy && c.heavy.ammo > 0) this.dropItem({ kind: 'heavy', type: c.heavy.type, ammo: c.heavy.ammo }, h.x - h.face * 10);
    this.giveFound(it.type, it.ammo ?? w.ammo, it.x);
    return true;
  },
  giveFound(type, ammo, x = this.hero.x) {
    const c = this.crew, w = ARSENAL[type];
    this.releaseFire();
    c.heavy = { type, ammo };
    c.hand = 'found';
    this.hero.swing = null;
    this.sfx(w.tier === 'legendary' ? 'arsenal-pickup-legendary' : w.tier === 'rare' ? 'arsenal-pickup-rare' : 'pickup-weapon');
    this.emit({ t: 'pickup', x, y: ROOM_H - 14, text: w.short, weapon: type, color: TIER_COLOUR[w.tier] });
    this.emit({ t: 'arsenalFound', type, tier: w.tier });
  },
  // A rescued survivor hands one over: straight into empty hands, else it's put
  // down at the rescuer's feet with the usual swap prompt.
  handOver(type, from) {
    const c = this.crew, h = this.hero, w = ARSENAL[type];
    if (!w) return;
    if (!c.heavy && !(w.noVesper && h.def.id === 'vesper')) { this.giveFound(type, w.ammo, h.x); this.toast(`${from} hands you a ${w.short.toLowerCase()}`, 'good'); return; }
    this.dropItem({ kind: 'heavy', type, ammo: w.ammo }, h.x + h.face * 8);
    this.toast(`${from} hands over a ${w.short.toLowerCase()}: Use to swap`, 'good');
  },

  // ---------------------------------------------------------------- firing
  fireFound(fresh) {
    const h = this.hero, c = this.crew, hv = c.heavy, def = ARSENAL[hv.type];
    if (h.state === 'vent') return;
    if (hv.ammo <= 0) { this.spent(); return; }
    // the ones you'd hate to waste go off on a fresh press only (holding Fire doesn't empty them)
    if (!fresh && (def.kind === 'boombox' || def.kind === 'gravity' || def.kind === 'oneliner')) return;
    const y = h.y - (h.crouch ? 9 : 17);
    const mx = this.muzzleX(h.x + h.face * 9, y);
    switch (def.kind) {
      case 'melee': return this.startSwing(def, fresh);
      case 'chainsaw': return this.sawStep(def);
      case 'flame': return this.flameStep(def, mx, y);
      case 'rocket': return this.rocketShot(def, mx, y);
      case 'blower': case 'extinguisher': case 'hose': return this.coneStep(def, mx, y);
      case 'acid': case 'soaker': return this.streamStep(def, mx, y);
      case 'minigun': return this.minigunStep(def, mx, y);
      case 'freeze': return this.freezeShot(def, mx, y);
      case 'oneliner': return this.oneLiner(def, mx, y);
      case 'sax': return this.saxBlast(def, mx, y);
      case 'boombox': return this.placeBoombox(def);
      case 'gravity': return this.throwGravity(def, mx, y);
      default: return this.projectile(def, mx, y);
    }
  },
  // used one of its shots / seconds / kills
  useAmmo(n = 1) {
    const hv = this.crew.heavy;
    if (!hv) return;
    hv.ammo = fix(hv.ammo - n);
    if (hv.ammo <= 0) this.spent();
  },
  // empty: an empty click, it drops, and the hero's own gun is back
  spent(broke = false) {
    const c = this.crew, h = this.hero, hv = c.heavy;
    if (!hv) return;
    const def = ARSENAL[hv.type];
    this.releaseFire();
    const flies = def?.kind === 'extinguisher'; // the empty canister takes off by itself
    if (flies) this.launchCanister();
    c.heavy = null; c.hand = 'found'; h.swing = null; h.saw = 0; h.spin = 0;
    h.fireCd = Math.max(h.fireCd, 0.35);
    this.sfx('arsenal-empty-drop');
    this.emit({ t: 'weaponDrop', type: hv.type, x: h.x + h.face * 6, y: h.y - 14, face: h.face, broke, flies });
    // a one-shot weapon (the One-Liner) says nothing: its quip is the moment
    if (!(def && def.ammo === 1 && !broke)) this.toast(def ? (broke || def.unit === 'kills' ? `${def.short} broke` : `${def.short}: empty`) : 'Empty', 'bad');
    this.emit({ t: 'heavyGone' });
  },
  // fire let go: streams and the chainsaw stop
  releaseFire() {
    const h = this.hero;
    if (this.flameOn) { this.flameOn = false; this.emit({ t: 'flameStop' }); }
    if (this.loopOn) { this.emit({ t: 'loop', id: this.loopOn, on: false }); this.loopOn = null; }
    h.saw = 0; h.spin = 0;
  },
  loopSound(id, from = 0) { if (this.loopOn === id) return; if (this.loopOn) this.emit({ t: 'loop', id: this.loopOn, on: false }); this.loopOn = id; this.emit({ t: 'loop', id, on: true, from }); },

  // zombies in front of the hero within reach (and +-dy), clear of closed doors
  inFront(reach, dy = 22, y = this.hero.y - 14) {
    const h = this.hero;
    return this.zombies.filter((z) => {
      if (z.vent !== null) return false;
      const dx = (z.x - h.x) * h.face;
      return dx >= -4 && dx <= reach + z.w / 2 && Math.abs((z.y - z.h / 2) - y) <= dy && this.clearBetween(h.x, z.x);
    }).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
  },
  // forced movement through the body physics (never a brute)
  shoveZ(z, vx, t = 0.25, vy = 0) {
    if (brute(z) || z.vent !== null) return false;
    z.vx = vx; z.knock = Math.max(z.knock, t); z.lunge = 0; z.bite = 0; z.charge = null;
    if (vy) { z.vy = vy; z.onGround = false; }
    return true;
  },
  stunZ(z, s) { z.stun = Math.max(z.stun, brute(z) ? Math.min(2, s) : s); z.asleep = false; z.aware = true; z.charge = null; z.bite = 0; },

  // ---- melee: a 3-angle swing; the hit lands on the middle frame
  startSwing(def, fresh) {
    const h = this.hero;
    if (h.swing) return;
    void fresh;
    h.swing = { t: 0, hit: false, type: this.crew.heavy.type };
    h.fireCd = def.kind === 'melee' ? 0.34 : 0.2;
    this.emit({ t: 'swingStart', x: h.x, y: h.y, face: h.face, type: h.swing.type });
    this.sfx(sfxOf(h.swing.type), { max: 2 });
    this.noiseOf(ARSENAL[h.swing.type]); // a golf swing is heard in its room; the axe makes no sound a zombie hears
    // the axe at a closed ordinary door: one silent chop takes it off
    if (h.swing.type === 'fire-axe') { const d = this.axeDoor(); if (d) h.swing.door = d; }
  },
  swingStep(dt) {
    const h = this.hero, s = h.swing;
    if (!s) return;
    s.t += dt;
    if (!s.hit && s.t >= 0.08) {
      s.hit = true;
      const hv = this.crew.heavy;
      if (!hv || hv.type !== s.type) { h.swing = null; return; }
      const def = ARSENAL[s.type];
      if (s.door && s.door.state === 'closed') { this.chopDoor(s.door); this.useAmmo(1); return; }
      const targets = this.inFront(def.reach, 22);
      const z = targets[0];
      this.emit({ t: 'swingHit', x: h.x + h.face * 14, y: h.y - 16, face: h.face, type: s.type, hit: !!z });
      if (!z) return;
      const k0 = this.kills || 0;
      if (s.type === 'fire-axe') {
        if (z.mob && this.mobBlocks(z, h.face)) { this._blocked = false; this.hitStop = Math.max(this.hitStop, 0.05); return; }
        if (bigOne(z) || z.type === 'mascot') this.damageZombie(z, 3, h.face, false);
        else { this.emit({ t: 'hit', x: z.x, y: z.y - z.h / 2, dir: h.face, type: z.type }); z.hp = 0; this.killZombie(z, 'chop', h.face); }
        this.hitStop = Math.max(this.hitStop, 0.05);
      } else { // golf driver: a long drive down the hall
        this.damageZombie(z, 3, h.face, false);
        if (this.zombies.includes(z) && this.shoveZ(z, h.face * 320, 0.6, -110)) { z.launch = 0.6; z.launchHit = new Set([z]); this.emit({ t: 'launch', x: z.x, y: z.y - 12, face: h.face }); }
        this.hitStop = Math.max(this.hitStop, 0.06);
      }
      const killed = (this.kills || 0) - k0;
      if (killed > 0) this.useAmmo(killed);
    }
    if (s.t >= 0.24) h.swing = null;
  },
  // the ordinary closed door the axe can take off (never a lockdown, trap,
  // vault, locked, cracked or siege door)
  axeDoor() {
    const d = this.doorInFront();
    if (!d || d.kind !== 'door' || d.sealed) return null;
    if (this.siege && d.rooms.includes(this.siege.room)) return null;
    return d;
  },
  chopDoor(d) {
    const h = this.hero;
    d.state = 'kicked'; d.panel.off = true; d.swing = 1;
    this.d.doors[d.id] = 'kicked';
    const beyond = h.face > 0 ? d.rooms[1] : d.rooms[0];
    this.emit({ t: 'doorChop', x: d.x, dir: h.face, id: d.id });
    this.revealRoom(beyond, 'peel', false, h.face);
    this.revealRoom(h.face > 0 ? d.rooms[0] : d.rooms[1]);
    this.hitStop = Math.max(this.hitStop, 0.05);
  },

  // ---- chainsaw: 0.3 s rev, then shreds what's in front (the hero is never slowed)
  sawStep(def) {
    const h = this.hero;
    if (!h.saw) { this.sfx('arsenal-chainsaw', { max: 1 }); this.loopSound('arsenal-chainsaw-loop', 0); }
    h.saw = (h.saw || 0) + 0.1;
    h.fireCd = 0.1;
    this.noiseOf(def);
    if (h.saw > 0.3) {
      const k0 = this.kills || 0;
      for (const z of this.inFront(def.reach, 20)) { this.damageZombie(z, 0.8, h.face, false); this.emit({ t: 'sawHit', x: z.x - h.face * 3, y: z.y - z.h / 2, face: h.face }); }
      void k0;
    }
    this.useAmmo(0.1);
  },

  // ---- the kept flamethrower (from before)
  flameStep(def, x, y) {
    const h = this.hero, reach = 52, dps = 4;
    h.fireCd = 0.1;
    if (!this.flameOn) { this.flameOn = true; this.sfx('flamethrower', { max: 1 }); }
    this.emit({ t: 'flame', x, y, face: h.face, reach });
    this.noiseOf(def);
    for (const z of this.zombies.slice()) {
      const dx = (z.x - h.x) * h.face;
      if (dx < 0 || dx > reach || Math.abs((z.y - z.h / 2) - y) > 20 || z.vent !== null || !this.clearBetween(h.x, z.x)) continue;
      this.damageZombie(z, dps * 0.1, h.face, true);
    }
    for (const d of this.drums) if (d.state === 'ok' && (d.x - h.x) * h.face > 0 && Math.abs(d.x - h.x) < reach && this.clearBetween(h.x, d.x)) this.lightDrum(d, 0.2, 0);
    if (this.crew.heavy.ammo <= 0.1) this.toast('Out of fuel', 'bad');
    this.useAmmo(0.1);
  },
  rocketShot(def, x, y) {
    const h = this.hero;
    h.fireCd = 0.8; h.recoil = 1;
    this.bullets.push({ x, y, px: h.x, vx: h.face * 230, vy: 0, dmg: 0, range: 400, travelled: 0, from: 'hero', rocket: true, r: 48, knock: 0 });
    this.emit({ t: 'shot', x, y, face: h.face, weapon: 'rocket', sfx: 'rocket-launch', shake: 3, heavy: true });
    this.noiseOf(def);
    if (this.crew.heavy.ammo === 1) this.toast('Last rocket', 'bad');
    this.useAmmo(1);
  },

  // ---- cones: the leaf blower (shoves, clears acid), extinguisher (sends them skidding, foams the floor), fire hose (shoves hard, puts out fires)
  coneStep(def, x, y) {
    const h = this.hero;
    const k = def.kind;
    const reach = k === 'blower' ? 72 : k === 'hose' ? 84 : FOAM_REACH;
    h.fireCd = 0.1;
    this.loopSound(sfxOf(this.crew.heavy.type), k === 'blower' ? 0.4 : k === 'extinguisher' ? 0.15 : 0.1);
    this.emit({ t: 'cone', kind: k, x, y, face: h.face, reach: k === 'extinguisher' ? Math.max(4, Math.abs(this.muzzleX(h.x + h.face * (reach + 12), y) - x)) : reach });
    this.noiseOf(def);
    for (const z of this.inFront(reach, 24, y)) {
      if (k === 'blower') this.shoveZ(z, h.face * 150, 0.25);
      else if (k === 'hose') { this.shoveZ(z, h.face * 240, 0.3); this.stunZ(z, 0.2); z.burn = 0; }
      else { z.burn = 0; z.foamT = this.t + FOAMED_T; if (brute(z)) this.stunZ(z, 2); else this.skidZ(z, h.face); }
    }
    if (k === 'blower' || k === 'hose') this.pushDrums(reach, k === 'hose' ? 170 : 110); // fuel drums roll away too
    const lo = Math.min(h.x, h.x + h.face * reach), hi = Math.max(h.x, h.x + h.face * reach);
    if (k === 'blower') { const n = this.acid.length; this.acid = this.acid.filter((a) => !(a.x > lo && a.x < hi && this.clearBetween(h.x, a.x))); if (this.acid.length < n) this.emit({ t: 'acidClear', x: (lo + hi) / 2 }); }
    if (k === 'extinguisher') { // the foam lands a step further each time, then starts again at the hero's feet
      this.foamN = ((this.foamN ?? -1) + 1) % 4;
      const fx = h.x + h.face * (18 + this.foamN * 14);
      if (this.clearBetween(h.x, fx)) this.layFoam(fx);
    }
    if (k === 'hose' || k === 'extinguisher') for (const d of this.drums) if (d.state === 'fuse' && d.x > lo && d.x < hi && this.clearBetween(h.x, d.x)) { d.state = 'ok'; d.fuse = 0; this.emit({ t: 'fizz', x: d.x, y: d.y - 10 }); this.sfx('acid-sizzle', { rate: 1.4, max: 1 }); }
    this.useAmmo(0.1);
  },
  layFoam(x) {
    const near = this.foam.find((f) => Math.abs(f.x - x) < 10);
    if (near) { near.t = FOAM_S; return; }
    if (this.foam.length >= FOAM_MAX) this.foam.shift();
    this.foam.push({ x: Math.round(x), t: FOAM_S });
  },
  foamUnder(z) { return z.y >= ROOM_H - 1 ? this.foam.find((f) => Math.abs(f.x - z.x) < FOAM_W / 2) : null; },
  // feet gone: it slides (backwards, when it's sprayed: the moonwalk) until it runs out of foam
  skidZ(z, dir, how = 'slip') {
    if (brute(z) || z.ceiling || z.vent !== null || z.skid > 0 || z.down > 0 || z.frozen > 0 || z.pin > 0) return false;
    z.skid = how === 'slip' ? SKID_T : SKID_T * 0.6; z.skidT = 0; z.skidDir = dir; z.skidV = Math.max(SKID_V, Math.abs(z.vx));
    z.asleep = false; z.aware = true; z.alert = 0; z.bite = 0; z.lunge = 0; z.charge = null; z.act = null; z.shriek = 0; z.knock = 0; z.stun = 0; // (whatever it was doing, it isn't now)
    z.foamT = this.t + FOAMED_T; // it's covered in the stuff, however it got there
    this.emit({ t: 'slip', x: z.x, y: z.y - z.h, how });
    this.sfx('janitor-squeak', { max: 2, vol: 0.6, rate: 1.2 });
    return true;
  },
  // a crash or a fall: no shield helps, and it can be the last one. True if it's still going.
  bump(z, dmg, dir) {
    this._blast = true; this.damageZombie(z, dmg, dir, false); this._blast = false;
    return this.zombies.includes(z);
  },
  // flat on its back: open to a takedown (Use or Kick), and hit twice as hard, as any stunned zombie
  fallZ(z) {
    z.skid = 0; z.vx *= 0.5;
    const f = this.foamUnder(z);
    if (f) f.t -= FOAM_WEAR;
    const p = (this.pile = this.t - (this.pile?.t ?? -9) < 1.2 ? this.pile : { n: 0 });
    p.n++; p.t = this.t;
    this.emit({ t: 'flop', x: z.x, y: z.y, pile: p.n });
    this.sfx('land', { max: 2, rate: 0.8 });
    if (!this.bump(z, z.hitWall ? 2 : 1, z.skidDir)) return;
    z.down = z.stun = DOWN_T; z.alert = 0;
  },
  // the empty canister: off down the hall along the floor, bouncing off walls and shut doors
  launchCanister() {
    const h = this.hero, y = ROOM_H - 6, x = this.muzzleX(h.x + h.face * 10, y);
    this.shots.push({ kind: 'canister', can: true, roll: true, x, y, px: h.x, py: y, vx: h.face * 330, vy: 0, dmg: 2, range: 900, travelled: 0, pierce: 99, hitSet: new Set(), bounce: 4, face: h.face });
    this.emit({ t: 'canister', x, y, face: h.face });
    this.sfx('rocket-launch', { vol: 0.8, rate: 1.5 });
  },
  burstCanister(b) {
    this.emit({ t: 'canisterBurst', x: b.x, y: ROOM_H - 8 });
    this.sfx('gas-hiss', { rate: 1.3 }); this.sfx('explosion', { variant: 2, vol: 0.55, rate: 1.4, max: 2 }); // (the small one)
    for (const dx of [-14, 0, 14]) if (this.clearBetween(b.x, b.x + dx)) this.layFoam(b.x + dx);
    for (const z of this.zombies) if (Math.abs(z.x - b.x) < 36 && Math.abs(z.y - ROOM_H) < 24 && this.clearBetween(b.x, z.x)) this.skidZ(z, Math.sign(z.x - b.x) || 1);
    this.noise(this.roomAt(b.x), 0, 'shot');
  },
  // zombies on the foam: anything walking loses its feet; the big ones stagger, once every few seconds
  foamStep(dt) {
    for (const f of this.foam) f.t -= dt;
    this.foam = this.foam.filter((f) => f.t > 0);
    if (this.foam.length) for (const z of this.zombies) {
      if (z.vent !== null || z.ceiling || z.skid > 0 || z.down > 0 || z.slipCd > 0 || Math.abs(z.vx) < 6) continue;
      const f = this.foamUnder(z);
      if (!f) continue;
      if (!brute(z)) { this.skidZ(z, Math.sign(z.vx)); continue; }
      z.slipCd = 5; f.t -= FOAM_WEAR;
      this.stunZ(z, 1.5);
      this.emit({ t: 'slip', x: z.x, y: z.y - z.h, how: 'big' });
      this.sfx('janitor-squeak', { max: 2, rate: 0.7 });
    }
  },
  // a zombie skidding or down: true when that took its step
  skidStep(z, dt) {
    if (z.skid > 0) {
      z.skidT += dt;
      z.skid = this.foamUnder(z) && z.skidT < SKID_MAX ? Math.max(z.skid - dt, 0.1) : z.skid - dt;
      z.vx = z.skidDir * z.skidV;
      stepBody(z, this.world, dt); this.keepInSiege(z);
      for (const o of this.zombies) {
        if (o === z || o.vent !== null || o.down > 0 || o.skid > 0 || Math.abs(o.x - z.x) > (o.w + z.w) / 2 || Math.abs(o.y - z.y) > 20) continue;
        if (brute(o)) { if ((o.x - z.x) * z.skidDir > 0) z.skid = 0; continue; } // it slides into something that doesn't budge
        if (this.bump(o, 1, z.skidDir)) this.skidZ(o, z.skidDir, 'bowled');
      }
      // one sliding at the hero goes down at their feet, never through them
      const h = this.hero, into = !h.dead && h.state !== 'vent' && Math.abs(h.y - z.y) < 24 && (h.x - z.x) * z.skidDir > 0 && Math.abs(h.x - z.x) < 15;
      if (z.hitWall || into || z.skid <= 0) this.fallZ(z);
      return true;
    }
    if (z.down > 0) {
      z.down = Math.max(0, z.down - dt); z.stun = z.down; z.vx *= 0.88;
      stepBody(z, this.world, dt); this.keepInSiege(z);
      if (z.down <= 0) z.slipCd = UP_CD;
      return true;
    }
    return false;
  },
  // ---- streams: acid (leaves puddles), holy water (burns them fast)
  streamStep(def, x, y) {
    const h = this.hero, k = def.kind;
    h.fireCd = 0.1;
    this.loopSound(sfxOf(this.crew.heavy.type), 0.1);
    this.noiseOf(def);
    for (let i = 0; i < 2; i++) this.shots.push({ kind: k === 'acid' ? 'acid' : 'water', x, y: y + (i ? 1 : -1), px: h.x, py: y, vx: h.face * this.rng.range(190, 230), vy: this.rng.range(-50, -20), grav: 420, dmg: k === 'acid' ? 0.35 : 0.45, range: 140, travelled: 0, pierce: 0, hitSet: new Set(), bounce: 0, face: h.face });
    this.useAmmo(0.1);
  },
  // ---- the mini-gun: spins up 0.5 s, then shreds; the push is a look only
  minigunStep(def, x, y) {
    const h = this.hero;
    if (!h.spin) { this.sfx('arsenal-minigun-spin', { max: 1 }); this.emit({ t: 'spinUp', x, y }); }
    h.spin = (h.spin || 0) + 0.06;
    h.fireCd = 0.06;
    if (h.spin < 0.5) return;
    this.loopSound('arsenal-mini-gun', 0.1);
    h.recoil = 1;
    this.noiseOf(def);
    this.shots.push({ kind: 'mini', x, y: y + this.rng.int(-1, 1), px: h.x, py: y, vx: h.face * 460, vy: this.rng.range(-0.07, 0.07) * 460, dmg: 1, range: 260, travelled: 0, pierce: 0, hitSet: new Set(), bounce: 0, knock: 30, face: h.face });
    this.emit({ t: 'shot', x, y, face: h.face, weapon: 'mini-gun', sfx: null, shake: 0.8 });
    this.useAmmo(0.06);
  },
  // ---- the freeze ray: freezes the first thing in its line 3 s (a brute: half speed)
  freezeShot(def, x, y) {
    const h = this.hero;
    h.fireCd = 0.55; h.recoil = 1;
    this.sfx(sfxOf('freeze-ray'), { max: 2 });
    this.noiseOf(def);
    const end = this.lineEnd(x, y, 200);
    const z = this.lineZombies(x, y, end.x)[0];
    const ex = z ? z.x : end.x;
    this.beams.push({ kind: 'freeze', x0: x, x1: ex, y, t: 0.18, max: 0.18 });
    this.emit({ t: 'beam', kind: 'freeze', x0: x, x1: ex, y });
    if (z) {
      if (z.frozen > 0) this.damageZombie(z, 1, h.face, false);
      else if (bigOne(z)) { z.slow = 3; this.emit({ t: 'frost', x: z.x, y: z.y - z.h / 2, brute: true }); }
      else { z.frozen = 3; z.vx = 0; z.bite = 0; z.lunge = 0; z.charge = null; z.asleep = false; z.aware = true; this.emit({ t: 'frost', x: z.x, y: z.y - z.h / 2 }); }
    }
    this.useAmmo(1);
  },
  // the first solid along the hero's line, or the range
  lineEnd(x, y, range) {
    const h = this.hero, tx = x + h.face * range;
    const hit = this.shotSolid(h.x, y, tx, y);
    return { x: hit ? hit.x : tx, solid: hit ? hit.s : null };
  },
  lineZombies(x, y, x1) {
    const h = this.hero, lo = Math.min(h.x, x1), hi = Math.max(h.x, x1);
    return this.zombies.filter((z) => z.vent === null && z.x + z.w / 2 > lo && z.x - z.w / 2 < hi && y >= z.y - z.h - 1 && y <= z.y + 1 && (z.x - h.x) * h.face > -4)
      .sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
  },
  // ---- the One-Liner: one shot that kills anything in its line (brutes too), a quip, a freeze-frame
  oneLiner(def, x, y) {
    const h = this.hero;
    h.fireCd = 0.6; h.recoil = 1;
    this.sfx('arsenal-one-liner', { vary: false });
    this.noiseOf(def);
    const end = this.lineEnd(x, y, 420);
    const hit = this.lineZombies(x, y, end.x);
    this.beams.push({ kind: 'gold', x0: x, x1: end.x, y, t: 0.5, max: 0.5 });
    // a boss takes a big chunk, not an instant kill
    for (const z of hit) { if (z.boss) { this.damageZombie(z, Math.ceil(z.maxHp * 0.4), h.face, true); continue; } this.emit({ t: 'hit', x: z.x, y: z.y - z.h / 2, dir: h.face, type: z.type }); z.hp = 0; this.killZombie(z, 'shot', h.face); }
    for (const d of this.drums) if (d.state === 'ok' && Math.abs(d.x - h.x) < Math.abs(end.x - h.x) && (d.x - h.x) * h.face > 0 && Math.abs(d.y - 8 - y) < 10) this.lightDrum(d, 0.1, 0);
    const q = h.def.quips || HEROES[h.def.id]?.quips || ['Next.']; // a newcomer's own
    this.emit({ t: 'oneLiner', x0: x, x1: end.x, y, n: hit.length, line: q[Math.floor(this.rng.next() * q.length)] });
    this.hitStop = Math.max(this.hitStop, 0.45);
    this.useAmmo(1);
  },
  // ---- the saxophone: a smooth blast that knocks the room back and stuns 2 s
  saxBlast(def, x, y) {
    const h = this.hero;
    h.fireCd = 0.9;
    this.sfx('arsenal-saxophone', { max: 1 });
    this.noiseOf(def);
    this.emit({ t: 'sax', x, y, face: h.face });
    for (const z of this.inFront(150, 40, y)) { this.stunZ(z, 2); this.shoveZ(z, h.face * 260, 0.45); }
    this.pushDrums(150, 200);
    this.useAmmo(1);
  },
  // ---- the boombox: set it down; it blares 4 s, pulling and stunning up to 8 within 96 px
  placeBoombox(def) {
    const h = this.hero;
    if (!h.onGround) return;
    h.fireCd = 0.6;
    const r = this.fd.rooms[this.roomAt(h.x)];
    const x = Math.max(r.x0 + 12, Math.min(r.x1 - 12, Math.round(h.x + h.face * 12)));
    this.props.push({ kind: 'boombox', x, t: BOOM_T, max: BOOM_T, room: r.i, hit: new Set() });
    this.sfx('arsenal-boombox'); this.sfx('arsenal-boombox-blare', { delay: 0.15, vary: false, max: 2 });
    this.emit({ t: 'boombox', x, y: ROOM_H });
    this.noiseOf(def);
    this.useAmmo(1);
  },
  // ---- the gravity grenade: thrown, then pulls a crowd to one point, then pops
  throwGravity(def, x, y) {
    const h = this.hero;
    h.fireCd = 0.8;
    this.sfx('roll-whoosh', { rate: 1.3, vol: 0.6 });
    this.grenades.push({ x, y: y - 2, vx: h.face * 150, vy: -170, t: 0.9, r: 40, dmg: 3, cluster: 0, rest: false, gravity: true });
    this.noiseOf(def);
    this.useAmmo(1);
  },
  gravityWell(g) {
    this.wells.push({ x: g.x, y: g.y, t: 1.2, max: 1.2 });
    this.sfx('arsenal-gravity-grenade', { max: 2 });
    this.emit({ t: 'well', x: g.x, y: g.y });
  },
  // ---- the rest are projectiles
  projectile(def, x, y) {
    const h = this.hero, k = def.kind, R = this.rng;
    const S = (o) => this.shots.push({ kind: k, x, y, px: h.x, py: y, vx: h.face * (o.speed || 380), vy: o.vy || 0, dmg: 1, range: 300, travelled: 0, pierce: 0, hitSet: new Set(), bounce: 0, face: h.face, ...o });
    let cd = 0.3, shake = 0.6;
    switch (k) {
      case 'nails': cd = 0.16; S({ dmg: 0.7, speed: 440, range: 210, nail: true, vy: R.range(-0.02, 0.02) * 440 }); shake = 0.25; break; // issue #6
      case 'staples': cd = 0.09; S({ dmg: 0.4, stun: 0.15, speed: 380, range: 170, vy: R.range(-0.04, 0.04) * 380 }); shake = 0.2; break;
      case 'cork': cd = 0.45; S({ dmg: 2, speed: 300, vy: -40, grav: 220, bounce: 2, range: 520 }); break;
      case 'sawedoff': cd = 0.8; for (let i = 0; i < 9; i++) S({ kind: 'pellet', dmg: 1, speed: 340, range: 72, vy: ((i / 8) - 0.5) * 0.7 * 340, knock: 220 }); shake = 2.6; break;
      case 'crossbow': cd = 0.7; S({ dmg: 3, speed: 520, range: 320, pierce: 1, pin: 2 }); shake = 0.3; break;
      case 'flare': cd = 0.8; S({ dmg: 1, speed: 330, range: 360, burn: 3, flare: true }); break;
      case 'disc': cd = 0.5; S({ dmg: 2, speed: 300, range: 420, pierce: 1, bounce: 1 }); break;
      case 'tennis': cd = 0.2; S({ dmg: 0.5, stun: 0.5, speed: 300, vy: R.range(-60, -20), grav: 300, bounce: 4, range: 560 }); shake = 0.3; break;
      case 'bowling': cd = 1; S({ y: ROOM_H - 5, py: ROOM_H - 5, dmg: 3, speed: 210, range: 700, pierce: 99, roll: true, knock: 160 }); shake = 2; break;
      case 'bigiron': cd = 0.6; S({ dmg: 4, speed: 460, range: 320, pierce: 3 }); shake = 1.8; break;
      case 'harpoon': cd = 0.9; S({ dmg: 3, speed: 480, range: 300, harpoon: true }); shake = 1.4; break;
    }
    h.fireCd = cd; h.recoil = 1;
    this.emit({ t: 'shot', x, y, face: h.face, weapon: this.crew.heavy.type, sfx: sfxOf(this.crew.heavy.type), shake, found: k });
    this.noiseOf(def);
    this.useAmmo(1);
  },

  // ---------------------------------------------------------------- update
  updateArsenal(dt) {
    const h = this.hero;
    this.swingStep(dt);
    this.updateShots(dt);
    this.foamStep(dt);
    for (const f of this.flares) f.t -= dt;
    this.flares = this.flares.filter((f) => f.t > 0);
    for (const b of this.beams) b.t -= dt;
    this.beams = this.beams.filter((b) => b.t > 0);
    // gravity wells pull, then pop
    for (const w of this.wells) {
      w.t -= dt;
      for (const z of this.zombies) {
        if (brute(z) || z.vent !== null || Math.abs(z.x - w.x) > 84 || Math.abs(z.y - ROOM_H) > 30 || !this.clearBetween(z.x, w.x)) continue;
        z.pull = { x: w.x, t: 0.12, v: 140 };
      }
      if (w.t <= 0) { w.done = true; this.explode(w.x, w.y - 4, 40, 0, 'gravity', { dmg: 3, heroDmg: 1 }); }
    }
    this.wells = this.wells.filter((w) => !w.done);
    // the boombox blares: up to 8 zombies within 96 px dance to it
    for (const p of this.props) {
      p.t -= dt;
      const near = this.zombies.filter((z) => z.vent === null && Math.abs(z.x - p.x) <= BOOM_R && Math.abs(z.y - ROOM_H) < 30 && this.clearBetween(z.x, p.x))
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)).slice(0, BOOM_CAP);
      for (const z of near) {
        if (brute(z)) { if (!p.hit.has(z)) { p.hit.add(z); this.stunZ(z, 2); } continue; }
        if (!p.hit.has(z)) { p.hit.add(z); this.emit({ t: 'dance', x: z.x, y: z.y - z.h }); }
        z.dance = 0.2; z.danceX = p.x; z.asleep = false;
      }
      if (p.t <= 0) { p.done = true; this.emit({ t: 'boomboxEnd', x: p.x }); }
    }
    this.props = this.props.filter((p) => !p.done);
    // the hero's own acid puddles eat zombies (never the hero)
    for (const a of this.acid) if (a.own) for (const z of this.zombies) {
      if (z.vent !== null || Math.abs(z.x - a.x) > ACID_W / 2 || z.y < ROOM_H - 2) continue;
      z.acidT = (z.acidT || 0) + dt;
      if (z.acidT >= 0.5) { z.acidT = 0; this.damageZombie(z, 0.5, 1, false); }
    }
    void h;
  },

  // a zombie under an Arsenal effect: true when that took its step
  arsenalZ(z, dt) {
    if (z.slow > 0) z.slow -= dt;
    if (z.slipCd > 0) z.slipCd -= dt;
    if (z.burn > 0) {
      z.burn -= dt; z.burnT = (z.burnT || 0) + dt;
      if (z.burnT >= 0.25) { z.burnT = 0; this.damageZombie(z, 0.25, 1, false); if (!this.zombies.includes(z)) return true; }
    }
    if (z.frozen > 0) { z.frozen -= dt; z.vx = 0; stepBody(z, this.world, dt); this.keepInSiege(z); return true; }
    if (z.pin > 0) { z.pin -= dt; z.vx = 0; stepBody(z, this.world, dt); return true; }
    if (z.pull && z.pull.t > 0 && !brute(z)) {
      z.pull.t -= dt;
      const dx = z.pull.x - z.x;
      z.vx = Math.abs(dx) > 6 ? Math.sign(dx) * z.pull.v : 0;
      z.bite = 0; z.lunge = 0;
      stepBody(z, this.world, dt); this.keepInSiege(z);
      if (z.pull.t <= 0) z.pull = null;
      return true;
    }
    if (z.dance > 0 && !brute(z)) {
      z.dance -= dt;
      const dx = z.danceX - z.x;
      z.vx = Math.abs(dx) > 10 ? Math.sign(dx) * 45 : 0;
      z.bite = 0; z.lunge = 0; z.aware = true;
      stepBody(z, this.world, dt); this.keepInSiege(z);
      return true;
    }
    if (this.skidStep(z, dt)) return true;
    if (z.launch > 0) {
      z.launch -= dt;
      // a driven zombie bowls over the ones it flies into
      for (const o of this.zombies) {
        if (z.launchHit.has(o) || o.vent !== null || Math.abs(o.x - z.x) > (o.w + z.w) / 2 || Math.abs(o.y - z.y) > 20) continue;
        z.launchHit.add(o);
        this.damageZombie(o, 1, Math.sign(z.vx) || 1, false);
        if (this.zombies.includes(o)) this.shoveZ(o, Math.sign(z.vx) * 120, 0.25);
        this.emit({ t: 'hit', x: o.x, y: o.y - o.h / 2, dir: Math.sign(z.vx) || 1, type: o.type });
      }
    }
    return false;
  },
  // forced movement never takes a siege wave out of the copy room
  keepInSiege(z) {
    if (!z.wave || !this.siege) return;
    const r = this.fd.rooms[this.siege.room];
    z.x = Math.max(r.x0 + z.w / 2 + 4, Math.min(r.x1 - z.w / 2 - 4, z.x));
  },

  // found-weapon projectiles: swept like bullets (never through a closed door)
  updateShots(dt) {
    const out = [];
    for (const b of this.shots) {
      if (b.grav) b.vy += b.grav * dt;
      const ox = b.x, oy = b.y;
      b.x += b.vx * dt; b.y += b.vy * dt; b.travelled += Math.hypot(b.vx, b.vy) * dt;
      b.spin = (b.spin || 0) + dt;
      let dead = b.travelled > b.range;
      const wall = dead ? null : this.shotSolid(ox, oy, b.x, b.y);
      const zHits = [];
      if (!dead) for (const z of this.zombies) {
        if (z.vent !== null || b.hitSet.has(z)) continue;
        const box = aabb(z);
        const t = segBox(ox, oy, b.x, b.y, b.roll ? { ...box, y0: Math.min(box.y0, ROOM_H - 12) } : box);
        if (t !== null && (!wall || t <= wall.t)) zHits.push({ z, t });
      }
      zHits.sort((a, c) => a.t - c.t);
      if (!dead) for (const { z } of zHits) {
        b.hitSet.add(z);
        this.shotHit(b, z);
        if (this._blocked) { this._blocked = false; dead = true; break; } // a riot shield stops it (pierce too)
        if (b.harpoon || b.flare) { dead = true; break; }
        if (b.hitSet.size > b.pierce) { dead = true; break; }
      }
      if (!dead && !b.can) { const d = this.drumOnShot(ox, oy, b, wall); if (d) { this.lightDrum(d, 0.1, 0); if (b.kind !== 'water' && b.kind !== 'acid') dead = true; } }
      if (!dead) for (const t of this.turrets) if (t.on && Math.abs(b.x - t.box) < 5 && Math.abs(b.y - (ROOM_H - 26)) < 7) { this.turretOff(t); dead = true; break; }
      if (!dead && wall) {
        b.x = wall.x - Math.sign(b.vx) * 1; b.y = wall.y;
        if (b.flare) { this.stickFlare(b, wall.s); dead = true; }
        else if (b.acid || b.kind === 'acid') { if (wall.s.k === 'ground' || wall.s.k === 'prop') this.puddle(b.x); dead = true; }
        else if (b.kind === 'water') { this.emit({ t: 'splash', x: b.x, y: b.y }); dead = true; }
        else if (b.bounce > 0) {
          b.bounce--;
          const horiz = Math.abs(wall.y - wall.s.y0) < 1.5 || Math.abs(wall.y - wall.s.y1) < 1.5;
          if (horiz && b.vy !== 0 && !(wall.x <= wall.s.x0 + 0.5 || wall.x >= wall.s.x1 - 0.5)) { b.vy = -b.vy * 0.75; b.y += Math.sign(b.vy) * 1.5; b.x = wall.x; }
          else { b.vx = -b.vx; b.x = wall.x + Math.sign(b.vx) * 1.5; b.face = Math.sign(b.vx); }
          b.hitSet = new Set();
          this.emit({ t: 'bounce', x: b.x, y: b.y, kind: b.kind });
          if (b.can) this.sfx('shield-clang', { max: 2, rate: 1.3 });
        } else { dead = true; this.emit({ t: 'spark', x: b.x, y: b.y, dir: -Math.sign(b.vx) }); if (b.kind === 'cork') this.emit({ t: 'fizz', x: b.x, y: b.y }); }
      }
      if (b.can && !dead && Math.floor(b.travelled / 12) !== Math.floor((b.travelled - Math.abs(b.vx) * dt) / 12)) this.emit({ t: 'canisterTrail', x: b.x, y: b.y, face: Math.sign(b.vx) });
      if (b.can && dead) this.burstCanister(b);
      if (!dead) out.push(b);
    }
    this.shots = out;
  },
  shotHit(b, z) {
    const h = this.hero, dir = Math.sign(b.vx) || 1;
    if (b.kind === 'water') { this.emit({ t: 'steam', x: z.x, y: z.y - z.h / 2 }); z.burn = 0; }
    if (b.kind === 'cork') this.emit({ t: 'fizz', x: z.x, y: z.y - z.h / 2 });
    if (b.can) this._blast = true; // no shield stops a flying canister
    this.damageZombie(z, b.dmg, dir, false);
    if (b.can) this._blast = false;
    if (this._blocked || !this.zombies.includes(z)) return;
    if (b.can) { if (brute(z)) this.stunZ(z, 2); else this.skidZ(z, dir, 'bowled'); this.hitStop = Math.max(this.hitStop, 0.04); return; }
    if (b.stun) this.stunZ(z, b.stun);
    // issue #6: a nail pins a zombie standing against a wall or a shut door (within 14 px behind it) for a moment
    if (b.nail) { const yy = z.y - z.h / 2, w = this.shotSolid(z.x, yy, z.x + dir * (z.w / 2 + 14), yy); if (w && !brute(z)) { z.pin = Math.max(z.pin || 0, NAIL_PIN); z.vx = 0; z.bite = 0; z.lunge = 0; z.charge = null; this.emit({ t: 'pin', x: z.x, y: yy, face: dir }); this.sfx('nail-impact', { max: 2 }); } else this.stunZ(z, 0.08); }
    if (b.pin) { z.pin = brute(z) ? Math.min(2, b.pin) : b.pin; z.vx = 0; z.bite = 0; z.lunge = 0; z.charge = null; this.emit({ t: 'pin', x: z.x, y: z.y - z.h / 2, face: dir }); }
    if (b.burn) { z.burn = Math.max(z.burn || 0, b.burn); this.emit({ t: 'ignite', x: z.x, y: z.y - z.h / 2 }); }
    if (b.knock) { if (b.roll) this.shoveZ(z, dir * b.knock, 0.3, -120); else this.shoveZ(z, dir * b.knock, 0.12); }
    if (b.harpoon && !brute(z)) { z.pull = { x: h.x + h.face * 14, t: 0.9, v: 230 }; this.emit({ t: 'harpoon', id: z.id, x: z.x, y: z.y - z.h / 2 }); this.harpooned = { z, t: 0.9 }; }
  },
  // a flare stuck to a closed ordinary door lights the room behind it 6 s:
  // the box records it seen and its sleepers wake
  stickFlare(b, s) {
    const door = this.doors.find((d) => d.panel === s);
    this.flares.push({ x: b.x, y: b.y, t: 6, max: 6, door: door ? door.id : null });
    this.emit({ t: 'flareStick', x: b.x, y: b.y });
    if (door && door.state === 'closed' && door.kind === 'door' && !door.sealed) {
      const beyond = b.vx > 0 ? door.rooms[1] : door.rooms[0];
      this.revealRoom(beyond, 'soft');
      this.noise(beyond, 0, 'flare');
      this.emit({ t: 'flareLight', room: beyond, x: door.x });
    }
  },
  puddle(x) {
    const near = this.acid.find((a) => a.own && Math.abs(a.x - x) < 14);
    if (near) { near.t = 4; return; }
    if (this.acid.filter((a) => a.own).length >= 6) return;
    this.acid.push({ x: Math.round(x), t: 4, own: true });
    this.emit({ t: 'acid', x, y: ROOM_H, own: true });
  },

  // what the HUD shows about the found weapon
  foundInfo() {
    const c = this.crew;
    if (!c.heavy || !ARSENAL[c.heavy.type]) return null;
    const w = ARSENAL[c.heavy.type];
    return { type: c.heavy.type, ammo: c.heavy.ammo, max: w.ammo, name: w.short, tier: w.tier, unit: w.unit, inHand: c.hand !== 'own', melee: isMelee(c.heavy.type) };
  },
};
void DOOR_TOP; void DUCT_H; void maxHeartsOf;
