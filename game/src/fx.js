// fx.js: every cosmetic effect. Reads the floor's events and makes pixels
// from the *cosmetic* random stream (never gameplay's). Explosions: the
// damage radius and timing are fixed (floor.js); the look varies every time.
import { cosmetic as cr } from './rng.js';
import { ROOM_H } from './consts.js';
import { rect, ring, text, PAL, FLOOR_Y, view, ctx2d } from './render.js';

const FIRE = ['#fff6c8', '#ffd23f', '#ff8a2a', '#e0461e', '#a8222c', '#5a4a4a', '#3a3438'];
export const settings = { shake: true };

export class Fx {
  constructor() { this.reset(); }
  reset() {
    this.parts = []; this.puffs = []; this.later = []; this.texts = []; this.corpses = []; this.doorsFlying = [];
    this.flash = 0; this.flashColor = '255,138,42'; this.white = 0; this.trauma = 0; this.kick = { x: 0, y: 0 };
    this.rings = []; this.muzzle = []; this.listenRing = null;
  }

  shake(mag, dirAng = null) {
    if (!settings.shake) mag *= 0.25;
    const a = dirAng ?? cr.range(0, Math.PI * 2);
    this.kick.x += Math.cos(a) * mag; this.kick.y += Math.sin(a) * mag * 0.6;
    this.trauma = Math.min(1, this.trauma + mag / 14);
  }
  camOffset() {
    const j = this.trauma * this.trauma * 3;
    return { x: Math.round(this.kick.x + cr.range(-j, j)), y: Math.round(this.kick.y + cr.range(-j, j)) };
  }

  // ------------------------------------------------------------ events
  consume(events, floor) {
    for (const e of events) {
      switch (e.t) {
        case 'shot': this.shot(e); break;
        case 'hit': this.hit(e); break;
        case 'spark': for (let k = 0; k < 3; k++) this.part(e.x, e.y, e.dir * cr.range(20, 70), cr.range(-60, 20), cr.range(0.1, 0.25), PAL.yellow, 1, 200); break;
        case 'zdie': this.zdie(e, floor); break;
        case 'finish': for (let k = 0; k < 4; k++) this.part(e.x, e.y, cr.range(-30, 30), cr.range(-50, -10), 0.4, '#4a8a2a', 1, 300, true); break;
        case 'boom': this.boom(e, floor); break;
        case 'fuse': this.rings.push({ x: e.x, y: e.y, r: e.r, life: 0.1, max: 0.1, warn: true }); break;
        case 'doorKick': this.doorKick(e); break;
        case 'shove': this.dust(e.x + e.face * 4, e.y + 10, 4); this.shake(1.5, e.face > 0 ? 0 : Math.PI); break;
        case 'kickSwing': break;
        case 'land': if (e.v > 150) this.dust(e.x, e.y, e.v > 300 ? 6 : 3); break;
        case 'jump': this.dust(e.x, e.y, 2); break;
        case 'hurt': this.flash = Math.max(this.flash, 0.3); this.flashColor = '168,34,44'; this.shake(3); for (let k = 0; k < 5; k++) this.part(e.x, e.y, cr.range(-60, 60), cr.range(-90, -20), 0.5, PAL.red, 2, 400, true); break;
        case 'bite': this.texts.push({ x: e.x, y: e.y - 6, s: 'CHOMP', c: PAL.red, life: 0.6, max: 0.6 }); break;
        case 'pickup': this.texts.push({ x: e.x, y: e.y, s: e.text, c: PAL.green, life: 1.1, max: 1.1 }); break;
        case 'stun': break;
        case 'turretShot': this.muzzle.push({ x: e.x, y: e.y, face: 1, life: 0.05, small: true }); break;
        case 'turretOff': for (let k = 0; k < 10; k++) this.part(e.x, e.y, cr.range(-80, 80), cr.range(-80, 10), cr.range(0.2, 0.5), k % 2 ? PAL.yellow : PAL.white, 1, 300); break;
        case 'smoke': for (let k = 0; k < 26; k++) this.puffs.push({ x: e.x + cr.range(-22, 22), y: e.y + cr.range(-14, 10), r: cr.range(5, 11), vy: cr.range(-4, 2), vx: cr.range(-6, 6), life: cr.range(2.6, 3.2), max: 3.2, delay: cr.range(0, 0.15), smoke: true, grey: true }); break;
        case 'overload': this.overloadFx(e, floor); break;
        case 'roll': this.dust(e.x, e.y, 3); break;
        case 'slam': this.dust(e.x, e.y, 4); this.shake(2, e.face > 0 ? 0 : Math.PI); break;
        case 'vent': this.dust(e.x, e.in ? 18 : 18, 3); break;
        case 'heroDie': for (let k = 0; k < 12; k++) this.part(e.x, e.y - 12, cr.range(-80, 80), cr.range(-160, -30), 1, k % 3 ? PAL.red : '#5a1010', 2, 500, true); this.shake(5); break;
      }
    }
  }

  part(x, y, vx, vy, life, color, size = 1, grav = 300, bounce = false, stay = 0) {
    this.parts.push({ x, y, vx, vy, life, max: life, color, size, grav, bounce, stay, settled: false });
  }
  dust(x, y, n) { for (let k = 0; k < n; k++) this.part(x + cr.range(-4, 4), y - 1, cr.range(-30, 30), cr.range(-30, -5), cr.range(0.25, 0.5), '#b0a898', 1, 60); }

  shot(e) {
    this.muzzle.push({ x: e.x + e.face * 4, y: e.y, face: e.face, life: 0.05, big: e.weapon === 'shotgun', quiet: e.weapon === 'silenced' });
    // a shell casing that bounces and stays a few seconds
    if (e.weapon !== 'silenced' || cr.chance(0.5)) this.part(e.x - e.face * 4, e.y, -e.face * cr.range(30, 70), cr.range(-110, -60), 3.5, PAL.yellow, 1, 500, true, 1);
    if (e.shake > 1) this.shake(e.shake, e.face > 0 ? Math.PI : 0);
    else this.kick.x -= e.face * e.shake * 0.6;
  }
  hit(e) {
    for (let k = 0; k < 3; k++) this.part(e.x, e.y + cr.range(-3, 3), e.dir * cr.range(20, 80), cr.range(-60, 20), cr.range(0.15, 0.35), k ? PAL.green : '#c8ff9a', 1, 300);
    if (cr.chance(0.5)) this.part(e.x, e.y, e.dir * cr.range(10, 40), cr.range(-40, 0), 0.6, PAL.red, 2, 400, true);
  }
  zdie(e, floor) {
    const style = e.how === 'blast' ? 'fly' : e.how === 'finish' ? 'crumple' : cr.pick(['crumple', 'spin', 'stagger']);
    this.corpses.push({ x: e.x, y: e.y, dir: e.dir || 1, style, t: 0, life: 4.5, vx: (e.dir || 1) * (style === 'fly' ? cr.range(80, 160) : style === 'stagger' ? 30 : 10), vy: style === 'fly' ? cr.range(-180, -100) : 0, oy: 0, spin: cr.range(-12, 12), party: e.party, type: e.type, hero: e.hero });
    const n = e.how === 'finish' ? 2 : cr.int(4, 8);
    for (let k = 0; k < n; k++) this.part(e.x, e.y - 12, cr.range(-90, 90) + (e.dir || 1) * 30, cr.range(-170, -50), 4, k % 2 ? '#4a8a2a' : PAL.red, cr.chance(0.3) ? 2 : 1, 500, true, 1);
  }

  doorKick(e) {
    this.doorsFlying.push({ x: e.x, y: ROOM_H - 20, vx: e.dir * cr.range(150, 220), vy: cr.range(-140, -80), a: 0, va: e.dir * cr.range(10, 18), settled: false, life: 6 });
    for (let k = 0; k < 10; k++) this.part(e.x + e.dir * 3, ROOM_H - cr.range(4, 38), e.dir * cr.range(20, 120), cr.range(-80, 10), cr.range(0.3, 0.7), '#b0a898', 1, 120);
    for (let k = 0; k < 5; k++) this.part(e.x, ROOM_H - 30, e.dir * cr.range(40, 160), cr.range(-160, -40), 3, '#6a4428', 1, 500, true, 1);
    this.shake(e.blast ? 2 : 5, e.dir > 0 ? 0 : Math.PI);
  }

  boom(e, floor) {
    const big = e.cause === 'overload' || e.chain >= 2;
    const s = Math.min(2.2, 1 + e.chain * 0.18 + (e.cause === 'overload' ? 0.8 : 0));
    // the danger area: a ring that expands to exactly the blast radius
    this.rings.push({ x: e.x, y: e.y, r: e.r, life: 0.22, max: 0.22 });
    const np = cr.int(3, 6) + (e.cause === 'overload' ? 3 : 0);
    for (let k = 0; k < np; k++) this.puffs.push({ x: e.x + cr.range(-1, 1) * e.r * 0.3, y: e.y + cr.range(-1, 0.6) * e.r * 0.25, r: cr.range(8, 18) * s, vx: cr.range(-10, 10), vy: cr.range(-25, -5), life: cr.range(0.35, 0.6), max: 0.6, delay: cr.range(0, 0.09) });
    const nd = cr.int(8, 20);
    const room = floor.fd.rooms[floor.roomAt(e.x)];
    const mats = room.glass ? [PAL.cyan, '#c8f0f8', PAL.white] : room.kind === 'office' ? [PAL.white, '#d8d0c0', PAL.grey] : [PAL.grey, '#6a6e78', '#8a6a4a'];
    for (let k = 0; k < nd; k++) {
      const c = k % 4 === 3 ? (k % 8 === 7 ? PAL.red : '#4a8a2a') : cr.pick(mats);
      this.part(e.x + cr.range(-6, 6), e.y + cr.range(-6, 6), cr.range(-220, 220), cr.range(-280, -60), cr.range(2.5, 5), c, cr.chance(0.35) ? 2 : 1, 520, true, 1);
    }
    for (let k = 0; k < cr.int(10, 16); k++) this.part(e.x, e.y, cr.range(-260, 260), cr.range(-260, 120), cr.range(0.15, 0.4), k % 3 ? PAL.yellow : PAL.white, 1, 150);
    for (let k = 0; k < cr.int(6, 10); k++) this.puffs.push({ x: e.x + cr.range(-10, 10), y: e.y - cr.range(0, 10), r: cr.range(5, 10) * s, vx: cr.range(-8, 8), vy: cr.range(-18, -8), life: cr.range(1.8, 3), max: 3, delay: cr.range(0.2, 0.5), smoke: true });
    for (let k = 0; k < cr.int(6, 12); k++) this.part(e.x + cr.range(-20, 20), e.y, cr.range(-30, 30), cr.range(-70, -20), cr.range(1, 2.2), PAL.orange, 1, -10);
    const pops = cr.int(0, 2);
    for (let k = 0; k < pops; k++) this.later.push({ t: cr.range(0.15, 0.5), x: e.x + cr.range(-1, 1) * e.r * 0.6, y: e.y + cr.range(-12, 4) });
    this.flash = Math.max(this.flash, 0.45); this.flashColor = '255,138,42';
    if (big) this.white = 3;
    this.shake(Math.min(12, cr.range(4, 7) * s), cr.range(-0.6, 0.6) + (cr.chance(0.5) ? Math.PI / 2 : -Math.PI / 2));
  }

  overloadFx(e, floor) {
    this.scan = { x: e.x, r: 0, life: 1.2 };
    this.texts.push({ x: e.x, y: e.y - 18, s: e.line, c: PAL.white, life: 1.6, max: 1.6, big: true });
    this.white = 4;
    this.shake(12);
  }

  // ------------------------------------------------------------ update/draw
  update(dt) {
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.kick.x *= Math.pow(0.0005, dt); this.kick.y *= Math.pow(0.0005, dt);
    if (this.white > 0) this.white--;
    if (this.scan) { this.scan.r += dt * 1300; this.scan.life -= dt; if (this.scan.life <= 0) this.scan = null; }
    for (const p of this.parts) {
      if (p.settled) { p.life -= dt; continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.bounce && p.y >= ROOM_H - 1) {
        p.y = ROOM_H - 1;
        if (Math.abs(p.vy) < 40) { p.vy = 0; p.vx *= 0.5; if (Math.abs(p.vx) < 8) p.settled = true; }
        else { p.vy = -p.vy * 0.38; p.vx *= 0.6; }
      }
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
    for (const p of this.puffs) { if (p.delay > 0) { p.delay -= dt; continue; } p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.smoke) p.r *= 1 + dt * 1.2; else p.r *= 1 + dt * 0.25; }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const l of this.later) { l.t -= dt; if (l.t <= 0) { for (let k = 0; k < 3; k++) this.puffs.push({ x: l.x + cr.range(-4, 4), y: l.y + cr.range(-4, 4), r: cr.range(4, 8), vx: 0, vy: -10, life: 0.3, max: 0.4, delay: 0 }); for (let k = 0; k < 5; k++) this.part(l.x, l.y, cr.range(-120, 120), cr.range(-140, 0), 0.3, PAL.yellow, 1, 200); this.shake(1.5); } }
    this.later = this.later.filter((l) => l.t > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const m of this.muzzle) m.life -= dt;
    this.muzzle = this.muzzle.filter((m) => m.life > 0);
    for (const t of this.texts) { t.life -= dt; t.y -= dt * 14; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const c of this.corpses) {
      c.t += dt; c.life -= dt;
      c.vy += 500 * dt; c.x += c.vx * dt; c.oy += c.vy * dt;
      if (c.oy >= 0) { c.oy = 0; c.vy = c.style === 'fly' && Math.abs(c.vy) > 60 ? -c.vy * 0.3 : 0; c.vx *= 0.8; }
    }
    this.corpses = this.corpses.filter((c) => c.life > 0);
    for (const d of this.doorsFlying) {
      if (d.settled) continue;
      d.vy += 600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
      if (d.y >= ROOM_H - 3) { d.y = ROOM_H - 3; d.vy = Math.abs(d.vy) > 80 ? -d.vy * 0.3 : 0; d.vx *= 0.75; d.va *= 0.5; if (Math.abs(d.vx) < 6 && d.vy === 0) { d.settled = true; d.a = Math.PI / 2; } }
    }
  }

  draw(cam, oy = FLOOR_Y) {
    const X = (x) => Math.round(x - cam.x), Y = (y) => Math.round(y + oy);
    for (const d of this.doorsFlying) {
      const g = ctx2d();
      g.save(); g.translate(X(d.x), Y(d.y)); g.rotate(d.a); g.fillStyle = '#6a4428'; g.fillRect(-3, -20, 6, 40); g.fillStyle = '#8a5a34'; g.fillRect(-3, -20, 6, 2); g.restore();
    }
    for (const c of this.corpses) {
      const a = Math.min(1, c.life / 1.2);
      const g = ctx2d();
      g.globalAlpha = a;
      const col = c.party ? '#2a2a3a' : c.type === 'runner' ? '#5a3a3a' : '#4a4a3a';
      const lie = Math.min(1, c.t / (c.style === 'crumple' ? 0.35 : 0.25));
      const h = Math.round(22 - lie * 16);
      const w = Math.round(10 + lie * 10);
      const x = X(c.x) - (c.dir > 0 ? 2 : w - 2), y = Y(ROOM_H + c.oy) - h;
      rect(x, y, w, h, col);
      rect(c.dir > 0 ? x + w - 6 : x, y + (lie > 0.5 ? 0 : -6), 6, 5, '#7bd84a');
      g.globalAlpha = 1;
    }
    for (const p of this.puffs) {
      if (p.delay > 0) continue;
      const age = 1 - p.life / p.max;
      let c;
      if (p.smoke) c = p.grey ? `rgba(160,164,172,${(0.75 * Math.min(1, p.life)).toFixed(2)})` : `rgba(70,66,72,${(0.6 * Math.min(1, p.life / 1.5)).toFixed(2)})`;
      else c = FIRE[Math.min(FIRE.length - 1, Math.floor(age * FIRE.length))];
      disc(X(p.x), Y(p.y), Math.round(p.r * (p.smoke ? 1 : (1 - age * 0.3))), c);
      if (!p.smoke && age < 0.4) disc(X(p.x), Y(p.y), Math.round(p.r * 0.5), FIRE[0]);
    }
    for (const p of this.parts) {
      const a = p.stay ? Math.min(1, p.life / 0.6) : 1;
      if (a < 1 && Math.floor(p.life * 20) % 2) continue;
      rect(X(p.x), Y(p.y), p.size, p.size, p.color);
    }
    for (const m of this.muzzle) {
      const x = X(m.x), y = Y(m.y);
      const s = m.big ? 6 : m.quiet ? 2 : 4;
      rect(m.face > 0 ? x : x - s, y - (s >> 1), s, s, m.quiet ? PAL.grey : PAL.yellow);
      if (!m.quiet) rect(m.face > 0 ? x + s : x - s - 3, y - 1, 3, 2, PAL.white);
    }
    for (const r of this.rings) {
      const k = r.warn ? 1 : 1 - r.life / r.max * 0.5;
      ring(X(r.x), Y(r.y), r.r * (r.warn ? 1 : Math.min(1, (1 - r.life / r.max) * 3)), r.warn ? PAL.yellow : `rgba(255,210,63,${(r.life / r.max).toFixed(2)})`);
    }
    for (const t of this.texts) {
      text(t.s, X(t.x), Y(t.y), t.c, 'center', PAL.ink, t.big ? 1 : 1);
    }
    if (this.scan) {
      ring(X(this.scan.x), Y(45), this.scan.r, PAL.cyan, 1, 1);
      ring(X(this.scan.x), Y(45), this.scan.r * 0.96, 'rgba(111,211,224,0.4)', 1, 1);
    }
  }
  drawScreen() {
    if (this.flash > 0) rect(0, 0, view.W, 270, `rgba(${this.flashColor},${(this.flash * (settings.shake ? 0.5 : 0.2)).toFixed(3)})`);
    if (this.white > 0) rect(0, 0, view.W, 270, `rgba(255,255,240,${settings.shake ? 0.85 : 0.3})`);
  }
}

// a filled pixel circle (no smooth edges)
function disc(cx, cy, r, c) {
  if (r <= 0) return;
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy));
    rect(cx - w, cy + dy, w * 2 + 1, 1, c);
  }
}
