// fx.js: every cosmetic effect. Reads the floor's events and makes pixels
// from the *cosmetic* random stream (never gameplay's). Explosions: the
// damage radius and timing are fixed (floor.js); the look varies every time.
import { cosmetic as cr } from './rng.js';
import { ROOM_H, FLOOR_PITCH } from './consts.js';
import { rect, frame, ring, text, textWidth, PAL, FLOOR_Y, view, ctx2d, disc, img } from './render.js';
import { drawFrame, charDef, zombieSprite, portrait, faceCrop } from './sprites.js';
import { item, A, ovImg, im } from './assets.js';
import { artOf, drawIcon } from './arsenalart.js';
import { TIER_COLOUR, ammoText } from './arsenal.js';
import { promptLine } from './ui.js';
import { blackbox } from './blackbox.js';
import { audio } from './audio.js';
import { input } from './input.js';
import { HEROES } from './crew.js';
import { mobFx } from './mobsfx.js';
import { bankRound, respawnsActive } from './respawn.js';

const FLOOR_PITCH_FX = FLOOR_PITCH; // the floors above and below, for falling dust
const CHAIN_GAP = 1.8; // s between kills that keeps a chain going
const CHAIN_WORDS = ['DOUBLE!', 'TRIPLE!', 'MULTI-KILL!', 'MEGA-KILL!', 'RAMPAGE!', 'UNSTOPPABLE!', 'ACTION HERO!'];
const FIRE = ['#fff6c8', '#ffd23f', '#ff8a2a', '#e0461e', '#a8222c', '#5a4a4a', '#3a3438'];
export const settings = { shake: true };

export class Fx {
  constructor() { this.reset(); }
  reset() {
    this.parts = []; this.puffs = []; this.later = []; this.texts = []; this.pays = []; this.corpses = []; this.doorsFlying = [];
    this.flash = 0; this.flashColor = '255,138,42'; this.white = 0; this.trauma = 0; this.kick = { x: 0, y: 0 };
    this.rings = []; this.muzzle = []; this.listenRing = null; this.words = []; this.bubbles = []; this.waves = []; this.chargeSaid = false;
    this.beams = []; this.bolts = []; this.slides = []; this.floor = null; this.decals = []; this.glows = [];
    this.warns = []; this.chain = { n: 0, t: -9, best: 0 }; this.banner = null; this.chainShow = null; this.arcs = [];
    this.oscan = null; this.oblast = null; this.sliceShake = 0; this.longShake = 0; this.chargeT = 0; this.chargeDemo = null;
    this.jet = []; this.drops = []; this.anims = []; // the Arsenal: weapons falling empty, effect frames (freeze shatter)
  }

  shake(mag, dirAng = null) {
    if (!settings.shake) mag *= 0.25;
    const a = dirAng ?? cr.range(0, Math.PI * 2);
    this.kick.x += Math.cos(a) * mag; this.kick.y += Math.sin(a) * mag * 0.6;
    this.trauma = Math.min(1, this.trauma + mag / 14);
  }
  camOffset() {
    const j = this.trauma * this.trauma * 3;
    // a jolt's 1-frame screen tick (Patch's paddles): one pixel down for one frame
    const tk = this.tickF > 0 && settings.shake ? 1 : 0;
    return { x: Math.round(this.kick.x + cr.range(-j, j)), y: Math.round(this.kick.y + cr.range(-j, j)) + tk };
  }

  // ------------------------------------------------------------ events
  consume(events, floor) {
    this.floor = floor;
    for (const e of events) {
      if (this.more(e, floor)) continue;
      switch (e.t) {
        case 'shot': this.shot(e); break;
        case 'hit': this.hit(e); break;
        case 'spark': for (let k = 0; k < 3; k++) this.part(e.x, e.y, e.dir * cr.range(20, 70), cr.range(-60, 20), cr.range(0.1, 0.25), PAL.yellow, 1, 200); break;
        case 'zdie': this.zdie(e, floor); this.chainKill(e, floor); break;
        case 'finish': for (let k = 0; k < 4; k++) this.part(e.x, e.y, cr.range(-30, 30), cr.range(-50, -10), 0.4, '#4a8a2a', 1, 300, true); break;
        case 'boom': this.boom(e, floor); break;
        case 'fuse': if (!this.oblast) this.rings.push({ x: e.x, y: e.y, r: e.r, life: 0.1, max: 0.1, warn: true }); break;
        case 'doorKick': this.doorKick(e); if (!e.blast) this.word(e.x + e.dir * 50, 36, cr.pick(['WHAM!', 'BAM!', 'KRAK!', 'THUD!']), PAL.white); break;
        case 'stun': for (let k = 0; k < 4; k++) this.part(e.x, e.y, cr.range(-40, 40), cr.range(-70, -30), 0.4, PAL.yellow, 1, 200); break;
        case 'wake': this.part(e.x, e.y - 4, 0, -20, 0.3, PAL.yellow, 1, 0); break;
        case 'fuseFlip': for (let k = 0; k < 14; k++) this.part(e.x, 54, cr.range(-90, 90), cr.range(-120, 10), cr.range(0.2, 0.5), k % 2 ? PAL.yellow : PAL.white, 1, 300); this.word(e.x, 30, 'POWER!', PAL.green); break;
        case 'shove': this.dust(e.x + e.face * 4, e.y + 10, 4); this.shake(1.5, e.face > 0 ? 0 : Math.PI); break;
        case 'drumKick': this.dust(e.x - e.face * 4, e.y + 8, 5); this.shake(2, e.face > 0 ? 0 : Math.PI); this.word(e.x + e.face * 18, e.y - 14, cr.pick(['CLONK!', 'BONG!', 'KLANG!']), PAL.orange, 1); break;
        case 'kickSwing': break;
        case 'takedownStart': this.takedownStart(e); break;
        case 'stomp': // the takedown's stomp: a puff of dust both ways, grit, a small thump
          for (let k = 0; k < (e.brute ? 8 : 6); k++) this.part(e.x + cr.range(-3, 3), e.y - 1, (k % 2 ? 1 : -1) * cr.range(25, 55), cr.range(-35, -8), cr.range(0.3, 0.55), '#b0a898', k % 3 ? 1 : 2, 60);
          for (let k = 0; k < 3; k++) this.part(e.x, e.y - 3, cr.range(-30, 30), cr.range(-70, -30), 0.35, '#5a4a3a', 1, 380, true);
          this.shake(e.brute ? 2.2 : 1.4, Math.PI / 2);
          this.takedownHit(e);
          break;
        case 'land': if (e.v > 150) this.dust(e.x, e.y, e.v > 300 ? 6 : 3); break;
        case 'jump': this.dust(e.x, e.y, 2); break;
        case 'hurt': this.flash = Math.max(this.flash, 0.3); this.flashColor = '168,34,44'; this.shake(3); for (let k = 0; k < 5; k++) this.part(e.x, e.y, cr.range(-60, 60), cr.range(-90, -20), 0.5, PAL.red, 2, 400, true); break;
        case 'bite': this.word(e.x, e.y - 10, 'CHOMP!', PAL.red, 1); break;
        case 'pickup': {
          // supplies: a big yellow "+N supplies" and a burst of sparks; medkits and snacks: smaller, green
          const sup = /supplies/.test(e.text);
          this.texts.push({ x: e.x, y: e.y - (sup ? 6 : 0), s: e.text, c: e.color || (sup ? PAL.yellow : PAL.green), life: sup || e.weapon ? 1.5 : 1.1, max: sup || e.weapon ? 1.5 : 1.1, sc: sup ? 2 : 1 });
          for (let k = 0; k < (sup ? 10 : 5); k++) this.part(e.x + cr.range(-4, 4), e.y + cr.range(-2, 4), cr.range(-60, 60), cr.range(-110, -40), cr.range(0.3, 0.6), sup ? (k % 2 ? PAL.yellow : PAL.white) : (k % 2 ? PAL.green : PAL.white), 1, 240);
          break;
        }
        case 'killPay': {
          // kill pay: a small green "+1" / "+½" rising from the kill; a bonus label bigger
          // whole supplies on screen (fractions stay inside): "+1" as the count goes up a whole one, else a small "+"
          const whole = e.total != null ? bankRound(e.total) - bankRound(e.total - e.amt) : Math.round(e.amt);
          const txt = e.label || (whole >= 1 ? `+${whole}` : '+');
          // stacked a line apart when kills come close together, drawn over the comic words
          const near = this.pays.filter((p) => Math.abs(p.x - e.x) < 24 && p.age < 0.4).length;
          this.pays.push({ x: e.x, y: e.y - 6 - near * 8, s: txt, c: e.label ? PAL.yellow : e.chain >= 3 ? PAL.orange : PAL.green, life: e.label ? 1.4 : 1, age: 0 });
          if (e.chain >= 3) this.payChain = { n: e.chain, t: 1.6 };
          this.payTick = 0.25;
          break;
        }
        case 'turretShot': this.muzzle.push({ x: e.x, y: e.y, face: 1, life: 0.05, small: true }); break;
        case 'turretOff': for (let k = 0; k < 10; k++) this.part(e.x, e.y, cr.range(-80, 80), cr.range(-80, 10), cr.range(0.2, 0.5), k % 2 ? PAL.yellow : PAL.white, 1, 300); break;
        case 'smoke': for (let k = 0; k < 26; k++) this.puffs.push({ x: e.x + cr.range(-22, 22), y: e.y + cr.range(-14, 10), r: cr.range(5, 11), vy: cr.range(-4, 2), vx: cr.range(-6, 6), life: cr.range(2.6, 3.2), max: 3.2, delay: cr.range(0, 0.15), smoke: true, grey: true }); break;
        case 'overload': this.overloadFx(e, floor); break;
        case 'overloadScan': this.overloadScan(e); break;
        case 'overloadCancel': this.chargeSaid = false; break;
        case 'roll': this.dust(e.x, e.y, 3); break;
        case 'slam': this.dust(e.x, e.y, 4); this.shake(2, e.face > 0 ? 0 : Math.PI); break;
        case 'vent': this.dust(e.x, e.in ? 18 : 18, 3); break;
        case 'heroDie': for (let k = 0; k < 12; k++) this.part(e.x, e.y - 12, cr.range(-80, 80), cr.range(-160, -30), 1, k % 3 ? PAL.red : '#5a1010', 2, 500, true); this.shake(5); break;
      }
    }
  }

  // Milestone 3 events (sounds that aren't in audio.soundEvents play here).
  more(e, floor) {
    const A = audio;
    if (mobFx(this, e, floor)) return true; // the new zombies (mobsfx.js)
    switch (e.t) {
      case 'sfx': A.sfx(e.id, e.opts || {}); return true;
      case 'voice': A.voice(e.hero, e.kind); return true;
      case 'shot':
        if (e.laser) this.beams.push({ x: e.x, y: e.y, face: e.face, life: 0.08, max: 0.08, c: '#ff4a4a' });
        if (e.heavy) { for (let k = 0; k < 6; k++) this.puffs.push({ x: e.x - e.face * cr.range(4, 10), y: e.y + cr.range(-2, 2), r: cr.range(2, 4), vx: -e.face * cr.range(20, 50), vy: cr.range(-10, 0), life: cr.range(0.4, 0.8), max: 0.8, delay: 0, smoke: true, grey: true }); }
        return false;
      case 'flame':
        for (let k = 0; k < 5; k++) { const d = cr.range(6, e.reach); this.puffs.push({ x: e.x + e.face * d * 0.3, y: e.y + cr.range(-2, 2), r: cr.range(2, 4), vx: e.face * cr.range(120, 200), vy: cr.range(-30, 10), life: cr.range(0.18, 0.3), max: 0.3, delay: 0 }); }
        this.flash = Math.max(this.flash, 0.08); this.flashColor = '255,138,42';
        return true;
      case 'flameStop': return true;
      case 'zap': this.bolts.push({ pts: e.pts, life: 0.14, max: 0.14, seed: cr.int(0, 999) }); for (const [x, y] of e.pts.slice(1)) for (let k = 0; k < 4; k++) this.part(x, y, cr.range(-60, 60), cr.range(-60, 20), 0.2, k % 2 ? PAL.cyan : PAL.white, 1, 100); return true;
      // Patch's defibrillator: two short white-yellow arcs leap from the paddles to the one
      // target, a big spark burst there, a 1-frame screen tick (never UNIT-9's long cyan chain)
      case 'jolt': {
        const [tx, ty] = e.pts[0] || [e.x + e.face * 14, e.y];
        for (let b = 0; b < 2; b++) this.bolts.push({ pts: [[e.x + (b ? -e.face * 2 : 0), e.y + (b ? 2 : -1)], [tx, ty + (b ? 2 : -2)]], life: 0.09, max: 0.09, seed: cr.int(0, 999), c: [PAL.yellow, PAL.white], jag: 2 });
        for (const [x, y] of e.pts) for (let k = 0; k < 9; k++) this.part(x, y, cr.range(-90, 90), cr.range(-100, 30), cr.range(0.12, 0.3), k % 3 ? PAL.yellow : PAL.white, 1, 220);
        if (!e.pts.length) for (let k = 0; k < 3; k++) this.part(e.x + e.face * 3, e.y, e.face * cr.range(10, 40), cr.range(-30, 10), 0.12, PAL.yellow, 1, 0); // a dry snap
        this.muzzle.push({ x: e.x + e.face * 2, y: e.y, face: e.face, life: 0.04, max: 0.04, quiet: true });
        if (e.pts.length) this.tickF = 1;
        return true;
      }
      // Code Blue: a white flash on her, an expanding white-yellow ring with sparks
      case 'codeBlue': {
        const cy = e.vent ? e.y : e.y + 2, cx = e.hx ?? e.x;
        this.waves.push({ x: cx, y: cy, r0: 4, r1: e.r, t: 0, life: 0.28, flash: true, sy: e.vent ? 0.12 : 0.45 });
        for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; this.part(cx + Math.cos(a) * 8, cy + Math.sin(a) * 6, Math.cos(a) * cr.range(120, 200), Math.sin(a) * cr.range(60, 120), cr.range(0.15, 0.3), k % 2 ? PAL.yellow : PAL.white, 1, 120); }
        for (const [x, y] of e.pts) { this.bolts.push({ pts: [[e.x, e.y], [x, y]], life: 0.1, max: 0.1, seed: cr.int(0, 999), c: [PAL.yellow, PAL.white], jag: 3 }); for (let k = 0; k < 5; k++) this.part(x, y, cr.range(-70, 70), cr.range(-80, 20), cr.range(0.12, 0.25), k % 2 ? PAL.yellow : PAL.white, 1, 200); }
        this.shake(1.4, Math.PI / 2); this.tickF = 1;
        return true;
      }
      case 'swipe': for (let k = 0; k < 5; k++) this.part(e.x + e.face * k * 2, e.y - 6 + k * 3, e.face * cr.range(30, 60), cr.range(-20, 20), 0.15, k % 2 ? '#ff4a6a' : PAL.white, 1, 0); return true;
      case 'acid': if (e.own) { for (let k = 0; k < 4; k++) this.part(e.x, e.y - 2, cr.range(-30, 30), cr.range(-50, -10), 0.4, k % 2 ? '#7bd84a' : '#c8ff9a', 1, 400, true); return true; } for (let k = 0; k < 14; k++) this.part(e.x, e.y - 14, cr.range(-90, 90), cr.range(-160, -40), cr.range(0.4, 0.9), k % 2 ? '#7bd84a' : '#c8ff9a', cr.chance(0.4) ? 2 : 1, 500, true); this.word(e.x, e.y - 40, cr.pick(['SPLORCH!', 'BLORP!', 'SPLAT!']), '#c8ff9a', 2); this.shake(2); return true;
      case 'tankBurst':
        for (let k = 0; k < 16; k++) this.part(e.x + cr.range(-8, 8), e.y + cr.range(-14, 10), cr.range(-140, 140), cr.range(-160, -20), cr.range(0.6, 2.5), k % 3 ? '#c8f0f8' : '#7bd84a', 1, 500, true, 1);
        this.word(e.x, e.y - 30, 'KSSHH!', PAL.cyan, 2); this.shake(3); return true;
      case 'shriekWind': this.texts.push({ x: e.x, y: e.y - 6, s: '!!', c: PAL.red, life: 0.75, max: 0.75 }); for (let k = 0; k < 2; k++) this.waves.push({ x: e.x, y: e.y + 4, r0: 18 - k * 6, r1: 3, t: -k * 0.25, life: 0.45 }); return true;
      case 'shriek': for (let k = 0; k < 3; k++) this.waves.push({ x: e.x, y: e.y + 6, r0: 4 + k * 8, r1: 90 + k * 20, t: -k * 0.08, life: 0.5 }); this.word(e.x, e.y - 18, 'SKREEEE!', '#e8d0ff', 2); this.shake(2); return true;
      case 'bruteWind':
        // fun pass: a bigger tell. A stomp of dust and a red flash on the brute, and when it
        // winds up out of sight (a dark room, the next room, off screen) a warning at the edge
        this.texts.push({ x: e.x, y: e.y - 8, s: 'GRRR', c: PAL.red, life: 0.6, max: 0.6 });
        this.dust(e.x - (e.dir || 1) * 6, ROOM_H, 5); this.shake(1.2);
        this.warns.push({ x: e.x, y: e.y, dir: e.dir || 1, unseen: !!e.unseen, life: e.unseen ? 0.9 : 0.6, max: e.unseen ? 0.9 : 0.6 });
        return true;
      case 'bruteHit': this.word(e.x, e.y - 20, cr.pick(['WHAM!', 'POW!', 'CRUNCH!']), PAL.white, 2); this.shake(6, e.dir > 0 ? 0 : Math.PI); this.flash = Math.max(this.flash, 0.3); this.flashColor = '168,34,44'; return true;
      case 'bigDeath': this.white = 3; this.shake(8); this.word(e.x, e.y - 20, 'TIMBER!', PAL.yellow, 3); this.quip(floor); return true;
      case 'shake': this.shake(e.mag || 3); return true;
      case 'heal': for (let k = 0; k < (e.drain ? 4 : 8); k++) this.part((e.fromX ?? e.x) + cr.range(-5, 5), (e.fromY ?? e.y) + cr.range(-4, 4), e.drain ? (e.x - e.fromX) * cr.range(1.5, 2.5) : cr.range(-20, 20), e.drain ? -40 : cr.range(-50, -20), 0.5, e.drain ? '#ff4a6a' : PAL.green, 1, e.drain ? 0 : -20); if (!e.drain) this.texts.push({ x: e.x, y: e.y - 4, s: '+', c: PAL.green, life: 0.8, max: 0.8 }); return true;
      case 'rescue': this.slides.push({ hero: e.hero, look: e.look, name: e.name, line: e.line, t: 0, life: 3.6, secret: e.secret }); this.say(e.line, { x: e.x, y: ROOM_H, face: 1 }); for (let k = 0; k < 16; k++) this.part(e.x, 50, cr.range(-90, 90), cr.range(-130, 0), cr.range(0.3, 0.7), k % 2 ? PAL.yellow : PAL.green, 1, 300); this.word(e.x, 26, e.secret ? 'SECRET!' : 'RESCUED!', PAL.green, 2); return true;
      case 'alarm': this.flash = Math.max(this.flash, 0.5); this.flashColor = '200,20,20'; this.alarmT = 2.5; return true;
      case 'siegeStart': this.word(e.x, 30, 'LOCKDOWN!', PAL.red, 3); this.shake(4); this.alarmT = 1.5; this.showBanner('LOCKDOWN!', `SURVIVE ${e.of || 3} WAVES`, PAL.red, { life: 2.6, subScale: 2, small: `${e.liftAt || 45} SECONDS ON THE CLOCK` }); return true;
      // a wave's telegraph: "!" where they'll come in, pounding dust (wave 1 sits under the LOCKDOWN banner)
      case 'siegeWarn':
        for (const x of e.spots || []) this.warns.push({ x, y: ROOM_H - 22, dir: 1, life: 1, max: 1, siege: true });
        if (e.n > 1 && !e.counted) this.showBanner(`WAVE ${e.n} / ${e.of}`, e.n === e.of ? 'THE LAST ONE: INCOMING' : 'INCOMING', PAL.orange, { life: 1.6, subScale: 2 });
        this.alarmT = Math.max(this.alarmT || 0, 1);
        return true;
      case 'siegeCleared': {
        const end = e.in, nx = e.n + 1;
        this.showBanner(`WAVE ${e.n} CLEARED`, (b) => `WAVE ${nx} IN ${Math.max(1, Math.ceil(end - b.t))}`, PAL.green, { life: end, subScale: 2 });
        return true;
      }
      case 'pound': this.dust(e.x, ROOM_H, 3); for (let k = 0; k < 2; k++) this.part(e.x + cr.range(-8, 8), cr.range(4, 10), cr.range(-10, 10), cr.range(0, 20), cr.range(0.4, 0.8), '#8a8270', 1, 200); this.shake(1); return true;
      case 'siegeWave': this.shake(2); this.alarmT = Math.max(this.alarmT || 0, 1); return true;
      case 'siegeEnd':
        this.showBanner('LOCKDOWN LIFTED', e.early ? 'EVERY WAVE DOWN' : 'YOU HELD OUT', PAL.green);
        this.shake(4); this.white = 2;
        // the shutters fly up in a shower of sparks
        for (const dx of e.doors || []) for (let k = 0; k < 14; k++) this.part(dx + cr.range(-4, 4), cr.range(10, 30), cr.range(-90, 90), cr.range(-120, 20), cr.range(0.3, 0.8), k % 3 ? PAL.yellow : PAL.white, 1, 380);
        return true;
      case 'waveIn': this.dust(e.x, ROOM_H, 5); return true;
      case 'hole': for (let k = 0; k < 18; k++) this.part(e.x + cr.range(-8, 8), ROOM_H - 2, cr.range(-120, 120), cr.range(-220, -60), cr.range(1, 3), cr.pick(['#6a6e78', '#8a8f9c', '#4a3a30']), cr.chance(0.4) ? 2 : 1, 520, true, 1); return true;
      case 'breachRefused': return true;
      case 'roomClear': this.quip(floor, 0.3, true); this.word(e.x, e.y - 10, cr.pick(['ROOM CLEAR!', 'CLEAR!', 'ALL DOWN!']), PAL.green, 2); if (!this.oblast) this.waves.push({ x: e.x, y: e.y + 14, r0: 4, r1: 30, t: 0, life: 0.35 }); return true;
      case 'wallBreak': {
        // plaster chunks, a dust cloud, a hole: the hidden room caves open
        for (let k = 0; k < 16; k++) this.part(e.x + e.dir * cr.range(0, 6), ROOM_H - cr.range(4, 36), e.dir * cr.range(30, 170), cr.range(-170, -20), cr.range(2, 4), cr.pick(['#8a8478', '#6a6258', '#b0a898', '#4a3a30']), cr.chance(0.4) ? 2 : 1, 520, true, 1);
        for (let k = 0; k < 9; k++) this.puffs.push({ x: e.x + cr.range(-6, 6), y: ROOM_H - cr.range(4, 36), r: cr.range(4, 8), vx: e.dir * cr.range(10, 40), vy: cr.range(-12, 2), life: cr.range(0.8, 1.4), max: 1.4, delay: cr.range(0, 0.1), smoke: true, grey: true });
        if (!e.blast) this.word(e.x + e.dir * 12, 34, cr.pick(['KRUNCH!', 'SMASH!', 'KA-RACK!']), PAL.white, 2);
        this.shake(e.blast ? 2 : 6, e.dir > 0 ? 0 : Math.PI);
        return true;
      }
      case 'beep': if (e.y > 80) this.texts.push({ x: e.x, y: e.y - 8, s: '·', c: PAL.red, life: 0.2, max: 0.2 }); return false;
      case 'mist': case 'mistEnd': case 'mistDoor': for (let k = 0; k < (e.t === 'mistDoor' ? 8 : 14); k++) this.puffs.push({ x: e.x + cr.range(-8, 8), y: (e.y ?? 60) + cr.range(-10, 10), r: cr.range(3, 7), vx: cr.range(-15, 15), vy: cr.range(-10, 2), life: cr.range(0.5, 0.9), max: 0.9, delay: 0, smoke: true, mist: true }); return true;
      case 'shield': this.waves.push({ x: e.x, y: e.y, r0: 4, r1: 18, t: 0, life: 0.3 }); return true;
      case 'shieldHit': for (let k = 0; k < 4; k++) this.part(e.x + cr.range(-10, 10), e.y + cr.range(-10, 10), cr.range(-40, 40), cr.range(-40, 10), 0.2, PAL.cyan, 1, 0); return true;
      case 'elbow': this.waves.push({ x: e.x, y: e.y - 2, r0: 4, r1: 46, t: 0, life: 0.3 }); this.dust(e.x, e.y, 10); this.shake(6, Math.PI / 2); this.word(e.x, e.y - 40, cr.pick(['ELBOW DROP!', 'GIDDY-UP!', 'WHUMP!']), PAL.yellow, 2); return true;
      case 'patch': for (let k = 0; k < 6; k++) this.texts.push({ x: e.x + cr.range(-10, 10), y: e.y + cr.range(-6, 6), s: '+', c: k % 2 ? PAL.white : PAL.green, life: 0.9, max: 0.9 }); return true;
      case 'ambushTell': this.dust(e.x, e.y, 3); return true; // issue #10: a twitch behind the desk (and a groan)
      case 'ambushRise': this.dust(e.x, e.y, 8); this.word(e.x, e.y - 22, 'RAAH!', PAL.red, 1); this.shake(1.5, Math.PI / 2); return true;
      case 'notForMe': this.texts.push({ x: e.x, y: e.y - 8, s: 'BLEH', c: PAL.violet, life: 0.8, max: 0.8 }); return true; // Vesper turns down a snack or a medkit (issue #19)
      case 'cameras': this.texts.push({ x: e.x, y: 40, s: 'CAMERAS ON', c: PAL.green, life: 1.4, max: 1.4 }); return true;
      case 'doorOpen': this.dust(e.x, ROOM_H, 4); return true;
      case 'clang': for (let k = 0; k < 4; k++) this.part(e.x, e.y, cr.range(-60, 60), cr.range(-60, 0), 0.2, PAL.yellow, 1, 200); this.shake(1.5); return true;
      case 'pierce': return true;
      case 'heavyGone': return true;
      default: return this.arsenalFx(e, floor);
      case 'bayOn': for (let k = 0; k < 20; k++) this.part(e.x + cr.range(-12, 12), cr.range(46, 86), cr.range(-30, 30), cr.range(-60, -10), cr.range(0.3, 0.8), k % 2 ? PAL.cyan : PAL.white, 1, 0); this.word(e.x, 26, 'POWER ON!', PAL.cyan, 2); return true;
      case 'coffinOpen': for (let k = 0; k < 18; k++) this.puffs.push({ x: e.x + cr.range(-16, 16), y: ROOM_H - cr.range(4, 16), r: cr.range(3, 7), vx: cr.range(-15, 15), vy: cr.range(-12, -2), life: cr.range(0.8, 1.5), max: 1.5, delay: cr.range(0, 0.3), smoke: true, mist: true }); return true;
    }
    return false;
  }

  // The Arsenal's looks (floor events from arsenalfloor.js); cosmetic stream only.
  arsenalFx(e, floor) {
    const P = (n, x, y, vx0, vx1, vy0, vy1, life, cols, size = 1, grav = 300, bounce = false) => { for (let k = 0; k < n; k++) this.part(x, y, cr.range(vx0, vx1), cr.range(vy0, vy1), cr.range(life * 0.6, life), cols[k % cols.length], size, grav, bounce); };
    switch (e.t) {
      case 'swap': P(4, e.x, e.y, -30, 30, -50, -10, 0.3, [PAL.white, PAL.yellow], 1, 0); return true;
      case 'weaponDrop': if (e.flies) return true; this.drops.push({ type: e.type, x: e.x, y: e.y, vx: e.face * cr.range(20, 40), vy: -90, rot: 0, va: e.face * cr.range(6, 10), life: 1.6, landed: false, broke: e.broke }); this.texts.push({ x: e.x, y: e.y - 10, s: 'click', c: PAL.grey, life: 0.7, max: 0.7 }); return true;
      case 'swingStart': return true;
      case 'swingHit': if (e.hit && e.type === 'fire-axe') this.word(e.x + e.face * 6, e.y - 16, 'CHOP', PAL.white, 1); if (e.hit) this.shake(1.4, e.face > 0 ? 0 : Math.PI); return true;
      case 'launch': this.word(e.x, e.y - 20, cr.pick(['FORE!', 'THWACK!', 'DRIVE!']), PAL.yellow, 2); P(6, e.x, e.y, -40, 40, -80, -20, 0.3, [PAL.white, PAL.yellow], 1, 200); return true;
      case 'doorChop': this.doorKick({ ...e, blast: true }); this.word(e.x, 40, 'CHOP!', '#c8ccd8', 1); return true;
      case 'cone': {
        if (e.kind === 'extinguisher') { // a thick white jet, fattening as it goes, that ends where the foam does (or at a wall)
          for (let k = 0; k < 7; k++) this.jet.push({ x: e.x + e.face * cr.range(0, 3), y: e.y + cr.range(-1, 1), vx: e.face * cr.range(190, 250), vy: cr.range(-14, 26), r: cr.range(1.4, 2.2), grow: cr.range(11, 17), life: cr.range(0.3, 0.42), delay: k / 70, end: e.x + e.face * e.reach, face: e.face });
          if (cr.chance(0.6)) this.part(e.x + e.face * cr.range(20, Math.max(21, e.reach)), e.y + 4, e.face * cr.range(10, 60), cr.range(-20, 30), 0.5, PAL.white, 1, 300);
          return true;
        }
        const n = e.kind === 'hose' ? 4 : 3;
        for (let k = 0; k < n; k++) {
          const d = cr.range(4, e.reach * 0.5), sp = cr.range(140, 240);
          if (e.kind === 'blower') { this.part(e.x + e.face * d, e.y + cr.range(-6, 6), e.face * sp, cr.range(-30, 20), cr.range(0.25, 0.45), cr.pick(['#c8a060', '#8a7a4a', '#b0a898', '#7bd84a']), 1, 60); }
          else if (e.kind === 'hose') { this.part(e.x + e.face * d * 0.4, e.y + cr.range(-1, 1), e.face * sp * 1.2, cr.range(-40, 10), cr.range(0.2, 0.4), cr.pick(['#bfe8ff', '#6fd3e0', PAL.white]), cr.chance(0.3) ? 2 : 1, 300); }
        }
        if (e.kind === 'hose' && cr.chance(0.25)) this.part(e.x + e.face * e.reach, ROOM_H - 2, cr.range(-60, 60), cr.range(-120, -50), 0.5, '#bfe8ff', 1, 500, true);
        return true;
      }
      // the extinguisher (issue #23)
      case 'slip': if (e.how === 'big') this.word(e.x, e.y - 8, 'WHOA!', PAL.white, 1); else if (cr.chance(0.5)) this.word(e.x, e.y - 6, cr.pick(e.how === 'bowled' ? ['OOF!', 'HEY!', 'BONK!'] : ['WHOOPS!', 'SLIP!', 'WOAH!']), '#bfe8ff', 1); P(4, e.x, ROOM_H - 2, -50, 50, -50, -10, 0.35, [PAL.white, '#dfe9f2'], 1, 300); return true;
      case 'flop':
        this.dust(e.x, ROOM_H, 3); P(6, e.x, ROOM_H - 2, -70, 70, -80, -20, 0.4, [PAL.white, '#dfe9f2'], 1, 400); this.shake(1);
        if (e.pile === 3) { this.word(e.x, ROOM_H - 44, 'PILE-UP!', PAL.yellow, 2); this.shake(2); } else if (e.pile === 6) { this.word(e.x, ROOM_H - 50, 'STRIKE!', PAL.yellow, 2); this.shake(2.5); }
        return true;
      case 'canister': this.word(e.x + e.face * 14, ROOM_H - 40, 'PSSSHHT!', PAL.white, 2); this.shake(1.5, e.face > 0 ? 0 : Math.PI); return true;
      case 'canisterTrail': this.puffs.push({ x: e.x - e.face * 6, y: e.y + cr.range(-2, 2), r: cr.range(2, 5), vx: -e.face * cr.range(10, 50), vy: cr.range(-14, 2), life: cr.range(0.4, 0.8), max: 0.8, delay: 0, smoke: true, grey: true }); return true;
      case 'canisterBurst': this.word(e.x, ROOM_H - 40, 'POP!', PAL.white, 2); this.shake(2); P(16, e.x, e.y, -130, 130, -150, -10, 0.6, [PAL.white, '#dfe9f2', '#c03028'], 1, 400, true); for (let k = 0; k < 9; k++) this.puffs.push({ x: e.x + cr.range(-10, 10), y: e.y + cr.range(-8, 4), r: cr.range(4, 9), vx: cr.range(-70, 70), vy: cr.range(-30, 0), life: cr.range(0.5, 0.9), max: 0.9, delay: 0, smoke: true, grey: true }); return true;
      case 'acidClear': this.dust(e.x, ROOM_H, 3); return true;
      case 'fizz': P(7, e.x, e.y, -25, 25, -70, -20, 0.6, ['#fff6e0', PAL.yellow, PAL.white], 1, -20); return true;
      case 'splash': P(4, e.x, e.y, -40, 40, -60, -10, 0.35, ['#bfe8ff', '#6fd3e0'], 1, 400); return true;
      case 'steam': this.puffs.push({ x: e.x + cr.range(-3, 3), y: e.y, r: cr.range(2, 4), vx: cr.range(-6, 6), vy: -16, life: 0.5, max: 0.5, delay: 0, smoke: true, grey: true }); if (cr.chance(0.15)) this.texts.push({ x: e.x, y: e.y - 8, s: 'HSSS', c: '#bfe8ff', life: 0.5, max: 0.5 }); return true;
      case 'frost': P(8, e.x, e.y, -40, 40, -50, 20, 0.4, ['#bfe8ff', PAL.white, PAL.cyan], 1, 100); if (!e.brute) this.word(e.x, e.y - 22, 'FREEZE!', '#bfe8ff', 1); return true;
      case 'shatter': { const fxs = A.arsenal?.fx?.['freeze-shatter']; if (fxs) this.anims.push({ fx: fxs, x: e.x, y: ROOM_H, t: 0 }); P(14, e.x, ROOM_H - 14, -90, 90, -140, -20, 0.8, ['#bfe8ff', PAL.white, PAL.cyan], 1, 500, true); this.word(e.x, ROOM_H - 44, 'SHATTER!', '#bfe8ff', 2); this.shake(2); return true; }
      case 'pin': this.texts.push({ x: e.x, y: e.y - 10, s: 'THUNK', c: '#c8a060', life: 0.6, max: 0.6 }); return true;
      case 'ignite': P(6, e.x, e.y, -20, 20, -60, -20, 0.4, [PAL.orange, PAL.yellow], 1, -40); return true;
      case 'sawHit': P(3, e.x, e.y, e.face * 20, e.face * 120, -90, 10, 0.4, [PAL.red, '#5a1010', '#c8ff9a'], cr.chance(0.3) ? 2 : 1, 450, true); if (cr.chance(0.06)) this.word(e.x, e.y - 20, cr.pick(['RRRIP!', 'BZZZT!', 'SHRED!']), PAL.red, 1); return true;
      case 'bounce': P(2, e.x, e.y, -30, 30, -30, 10, 0.2, [PAL.white], 1, 100); if (e.kind === 'tennis' && cr.chance(0.3)) this.texts.push({ x: e.x, y: e.y - 6, s: 'BOINK', c: '#d8f04a', life: 0.5, max: 0.5 }); return true;
      case 'flareStick': P(8, e.x, e.y, -50, 50, -60, 20, 0.4, ['#ff6a4a', PAL.yellow, PAL.white], 1, 200); return true;
      case 'flareLight': this.word(e.x, 34, 'LIT!', '#ff6a4a', 1); return true;
      case 'sax': for (let k = 0; k < 3; k++) this.waves.push({ x: e.x + e.face * 6, y: e.y, r0: 4 + k * 6, r1: 70 + k * 30, t: -k * 0.07, life: 0.45 }); this.word(e.x + e.face * 40, e.y - 26, cr.pick(['SMOOTH!', 'WAH-WAAH!', 'SOLO!']), PAL.violet, 2); this.shake(2.5, e.face > 0 ? 0 : Math.PI); return true;
      case 'boombox': this.word(e.x, ROOM_H - 40, cr.pick(['BOOMBOX!', 'BASS DROP!', 'PARTY!']), PAL.yellow, 2); this.dust(e.x, ROOM_H, 3); return true;
      case 'boomboxEnd': this.dust(e.x, ROOM_H, 4); this.texts.push({ x: e.x, y: ROOM_H - 20, s: 'click', c: PAL.grey, life: 0.6, max: 0.6 }); return true;
      case 'dance': if (cr.chance(0.3)) this.texts.push({ x: e.x, y: e.y - 6, s: '?!', c: PAL.yellow, life: 0.5, max: 0.5 }); return true;
      case 'well': this.waves.push({ x: e.x, y: e.y, r0: 60, r1: 4, t: 0, life: 0.5 }); this.word(e.x, e.y - 30, 'WHOOMPH', PAL.violet, 1); return true;
      case 'oneLiner': {
        this.white = 3; this.shake(5, Math.PI / 2); this.flash = 0.5; this.flashColor = '255,210,63';
        this.word((e.x0 + e.x1) / 2, e.y - 26, e.n ? 'ONE-LINER!' : 'MISS...', PAL.yellow, 3);
        if (e.line) this.later.push({ t: 0.5, say: e.line });
        return true;
      }
      case 'spinUp': return true;
      case 'beam': P(4, e.x1, e.y, -40, 40, -40, 20, 0.25, ['#bfe8ff', PAL.white], 1, 0); return true;
      case 'harpoon': this.texts.push({ x: e.x, y: e.y - 12, s: 'GOT ONE!', c: PAL.white, life: 0.8, max: 0.8 }); return true;
      case 'arsenalFound': return true;
      case 'loop': return true;
      default: return false;
    }
  }
  part(x, y, vx, vy, life, color, size = 1, grav = 300, bounce = false, stay = 0) {
    this.parts.push({ x, y, vx, vy, life, max: life, color, size, grav, bounce, stay, settled: false });
  }
  // comic-book words that pop in big and settle (80s action style)
  word(x, y, s, c = PAL.yellow, scale = 2) {
    // one word at a time near a spot: a newer, bigger one replaces it
    this.words = this.words.filter((w) => Math.abs(w.x - x) > 90 || w.scale > scale);
    if (this.words.some((w) => Math.abs(w.x - x) <= 90)) return;
    // a big word slides along to where it covers the least wall sign
    const signs = this.floor?.fd?._signs;
    if (scale >= 3 && signs?.size) {
      const w = textWidth(s) * (scale + 1), h = 6 * (scale + 1);
      const cover = (cx) => [...signs.values()].reduce((t, q) => t + Math.max(0, Math.min(q.x + q.w / 2 + 2, cx + w / 2) - Math.max(q.x - q.w / 2 - 2, cx - w / 2)) * Math.max(0, Math.min(q.y + q.h + 2, y + h) - Math.max(q.y - 2, y - 8)), 0);
      if (cover(x) > 0) {
        let best = x, bs = Infinity;
        for (const dx of [0, -30, 30, -60, 60, -90, 90, -120, 120]) { const c = cover(x + dx) * 10 + Math.abs(dx); if (c < bs) { bs = c; best = x + dx; } }
        x = best;
      }
    }
    this.words.push({ x, y, s, c, scale, t: 0, life: 0.75, tilt: cr.range(-3, 3) });
  }
  // the frozen frame after a death: no bubbles, words or plates left in it
  calm() { this.bubbles = []; this.words = []; this.chainShow = null; this.banner = null; this.pays = []; }
  // a full-width movie banner across the middle of the screen (set-piece beats)
  // o: { life, subScale (2: the sub line big too), small (a third, small line) }; sub may be a function of the banner (a countdown)
  showBanner(s, sub = '', c = PAL.yellow, o = {}) { this.banner = { s, sub, c, t: 0, life: o.life || 1.6, subScale: o.subScale || 1, small: o.small || '' }; }
  drawBanner() {
    const b = this.banner;
    if (!b) return;
    const t = b.t, out = Math.max(0, (t - (b.life - 0.25)) / 0.25);
    const open = Math.min(1, t / 0.12) * (1 - out);
    // touch: up under the HUD, clear of the button row (desktop: over the dark floor below)
    const big = b.subScale > 1, cy = input.touchSeen ? (big ? 68 : 64) : big ? 192 : 190, hh = Math.round((big ? (b.small ? 30 : 26) : 22) * open); // over the dark floor below, never over the fight
    if (hh <= 0) return;
    rect(0, cy - hh, view.W, hh * 2, 'rgba(8,10,16,0.82)');
    rect(0, cy - hh, view.W, 2, b.c); rect(0, cy + hh - 2, view.W, 2, b.c);
    // hazard stripes at both ends
    for (let i = 0; i < 6; i++) { rect(6 + i * 10, cy - hh + 4, 5, hh * 2 - 8, i % 2 ? PAL.ink : b.c); rect(view.W - 11 - i * 10, cy - hh + 4, 5, hh * 2 - 8, i % 2 ? PAL.ink : b.c); }
    if (open > 0.9) {
      const slide = t < 0.2 ? Math.round((1 - t / 0.2) * 60) : 0, sc = t < 0.18 ? 4 : 3;
      const sub = typeof b.sub === 'function' ? b.sub(b) : b.sub, top = cy - hh + 5;
      if (!big) {
        text(b.s, view.W / 2 - slide, cy - 13 + (sc === 4 ? -2 : 0), PAL.white, 'center', b.c === PAL.green ? '#1a5a2a' : PAL.red, sc, true);
        if (sub) text(sub, view.W / 2 + slide, cy + 9, b.c, 'center', PAL.ink, 1, true);
      } else {
        // a stacked banner: the call at 3x, what it means at 2x, a small line under
        text(b.s, view.W / 2 - slide, top + (sc === 4 ? -2 : 0), PAL.white, 'center', b.c === PAL.green ? '#1a5a2a' : PAL.red, sc, true);
        if (sub) text(sub, view.W / 2 + slide, top + 23, b.c === PAL.red ? PAL.yellow : b.c, 'center', PAL.ink, 2, true);
        if (b.small) text(b.small, view.W / 2, top + 39, PAL.white, 'center', PAL.ink, 1, true);
      }
    }
  }
  // a hero's one-liner in a speech bubble over their head
  say(s, who, life = 2.2) { this.bubbles = [{ s, who, t: 0, life }]; }
  // a text-only quip after a big moment (not too often, never over another line)
  quip(floor, chance = 1, calm = false) {
    const h = floor?.hero;
    if (!h || h.dead || this.bubbles.length || (this.quipT || 0) > 0 || floor.siege?.state === 'on' || !cr.chance(chance)) return; // never mid-siege: a wave cleared isn't the end
    const q = (calm && h.def?.quipsCalm) || h.def?.quips || HEROES[h.def?.id]?.quips; // a newcomer's def has their own
    if (!q) return;
    this.quipT = 9;
    this.later.push({ t: 0.5, say: cr.pick(q) });
  }
  // a tiny grey puff under a foot (run cycle contact frames): 1-2 px, palette grey
  footPuff(x, y, n) { for (let k = 0; k < n; k++) this.part(x + cr.range(-2, 2), y - 1, cr.range(-14, 14), cr.range(-14, -4), cr.range(0.15, 0.3), k % 2 ? '#8a8f9c' : '#b0a898', 1, 40); }
  dust(x, y, n) { for (let k = 0; k < n; k++) this.part(x + cr.range(-4, 4), y - 1, cr.range(-30, 30), cr.range(-30, -5), cr.range(0.25, 0.5), '#b0a898', 1, 60); }

  shot(e) {
    // found weapons: the silent and quiet ones get a small flash and no casing
    const F = e.found, soft = F && ['staples', 'nails', 'crossbow', 'disc', 'tennis', 'harpoon', 'cork', 'bowling'].includes(F);
    this.muzzle.push({ x: e.x + e.face * 2, y: e.y, face: e.face, life: 0.07, max: 0.07, big: e.weapon === 'shotgun' || F === 'sawedoff', quiet: e.weapon === 'silenced' || soft, shape: cr.int(0, 2) });
    if (F === 'cork') this.arsenalFx({ t: 'fizz', x: e.x, y: e.y });
    if (F === 'flare') for (let k = 0; k < 4; k++) this.part(e.x, e.y, e.face * cr.range(20, 60), cr.range(-30, 10), 0.3, '#ff6a4a', 1, 0);
    if (F && !['sawedoff', 'bigiron'].includes(F) && e.weapon !== 'mini-gun') { if (e.shake > 1) this.shake(e.shake, e.face > 0 ? Math.PI : 0); return; }
    if (F === 'sawedoff') for (let k = 0; k < 5; k++) this.puffs.push({ x: e.x + e.face * cr.range(6, 14), y: e.y + cr.range(-2, 2), r: cr.range(1, 3), vx: e.face * cr.range(10, 30), vy: cr.range(-12, -4), life: cr.range(0.4, 0.7), max: 0.7, delay: 0.03, smoke: true, grey: true });
    if (e.weapon === 'shotgun') for (let k = 0; k < 4; k++) this.puffs.push({ x: e.x + e.face * cr.range(6, 14), y: e.y + cr.range(-2, 2), r: cr.range(1, 3), vx: e.face * cr.range(10, 30), vy: cr.range(-12, -4), life: cr.range(0.4, 0.7), max: 0.7, delay: 0.03, smoke: true, grey: true });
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
    const style = e.how === 'blast' ? 'fly' : e.how === 'finish' ? 'crumple' : cr.pick(['crumple', 'spin', 'stagger', 'backflop', 'knees']);
    const dir = e.dir || 1;
    if (e.type === 'specimen') return; // it bursts from the ceiling (bossDown)
    const sprite = zombieSprite({ type: e.type, shownType: e.type, hero: e.hero });
    this.corpses.push({ x: e.x, y: e.y, dir, style, t: 0, life: 5, vx: dir * (style === 'fly' ? cr.range(80, 170) : style === 'stagger' ? cr.range(20, 40) : style === 'backflop' ? cr.range(30, 60) : 8), vy: style === 'fly' ? cr.range(-200, -110) : style === 'backflop' ? -70 : style === 'spin' ? -50 : 0, oy: 0, spin: cr.range(10, 18) * (cr.chance(0.5) ? 1 : -1), party: e.party, type: e.type, hero: e.hero, sprite, face: -dir, rot: 0, landed: false, flash: 0.06, variant: e.variant ? `v:${e.variant}` : null });
    // the mascot's empty costume stays as a heap (its collapse frames)
    if (e.type === 'mascot') { const c = this.corpses[this.corpses.length - 1]; c.style = 'heap'; c.vx = 0; c.vy = 0; c.life = 8; }
    if (e.boss) { const c = this.corpses[this.corpses.length - 1]; c.life = 9; }
    if (e.how !== 'finish') this.word(e.x, e.y - 34, cr.pick(['SPLAT', 'GLORK', 'SPLUT', 'BLAM']), '#c8ff9a', 1);
    // a cartoon splat on the wall behind (dark red, no gore), until you leave the floor
    if (e.how !== 'finish' && cr.chance(0.7)) {
      const px = [];
      const n = cr.int(6, 11), r0 = cr.range(2, 4);
      for (let k = 0; k < n; k++) { const a = cr.range(0, Math.PI * 2), d = cr.range(0, r0 + 2); px.push([Math.round(Math.cos(a) * d * 1.3), Math.round(Math.sin(a) * d), cr.chance(0.5) ? 2 : 1]); }
      const drips = [...Array(cr.int(1, 3))].map(() => [cr.int(-3, 3), cr.int(3, 8)]);
      this.decals.push({ x: e.x + dir * cr.range(4, 14), y: cr.range(50, 70), px, drips, c: cr.pick(['#5a1010', '#6a1418', '#4a0c10']) });
      if (this.decals.length > 50) this.decals.shift();
    }
    const n = e.how === 'finish' ? 2 : cr.int(4, 8);
    for (let k = 0; k < n; k++) this.part(e.x, e.y - 12, cr.range(-90, 90) + (e.dir || 1) * 30, cr.range(-170, -50), 4, k % 2 ? '#4a8a2a' : PAL.red, cr.chance(0.3) ? 2 : 1, 500, true, 1);
  }

  // fun pass: kills close together build a chain (cosmetic only: a banner, a rising
  // sting, a quip on a big one). Silent finishes make a quiet chain with no sound.
  chainKill(e, floor) {
    const t = floor?.t ?? 0, c = this.chain;
    const quiet = e.how === 'finish';
    if (t - c.t > CHAIN_GAP) { c.n = 0; c.quiet = true; c.quipped = false; }
    c.n++; c.t = t; c.quiet = c.quiet && quiet; c.best = Math.max(c.best, c.n);
    if (c.n < 2) return;
    const i = Math.min(CHAIN_WORDS.length - 1, c.n - 2);
    const bigWord = this.words.reduce((m, w) => (w.scale >= 3 ? Math.max(m, w.life - w.t) : m), 0);
    this.chainShow = { n: c.n, s: c.quiet ? 'QUIET' : CHAIN_WORDS[i], quiet: c.quiet, t: 0, life: 1.7, tilt: cr.pick([-1, 1]), delay: bigWord };
    if (!c.quiet) {
      audio.sfx('chain-sting', { rate: Math.min(1.6, 0.9 + (c.n - 2) * 0.1), vol: 0.55 + Math.min(0.35, c.n * 0.05), vary: false, max: 1 });
      if (c.n >= 4) this.shake(1 + Math.min(3, (c.n - 3) * 0.6));
      if (c.n >= 6) { this.flash = Math.max(this.flash, 0.18); this.flashColor = '255,210,63'; }
    }
    if (c.n >= 4 && !c.quipped) { c.quipped = true; this.quipT = 0; this.quip(floor, 1); }
  }
  drawChain() {
    const cs = this.chainShow;
    if (!cs || cs.delay > 0) return;
    const k = cs.t / cs.life;
    if (k > 0.82 && Math.floor(cs.t * 24) % 2) return;
    const pop = cs.t < 0.1 ? 1 : 0;
    const hot = cs.quiet ? [PAL.cyan, '#2a5a6a'] : cs.n >= 6 ? [Math.floor(cs.t * 16) % 2 ? PAL.white : PAL.yellow, PAL.red] : cs.n >= 4 ? [PAL.orange, PAL.red] : [PAL.yellow, '#a85a1a'];
    const num = `x${cs.n}`, sNum = 3 + pop, sWord = 1 + (cs.n >= 4 ? 1 : 0);
    const wNum = textWidth(num) * sNum, wWord = textWidth(cs.s) * sWord;
    const w = Math.max(wNum, wWord) + 18, x1 = view.W - 6, x0 = x1 - w, y = 48 - Math.round(k * 4); // under the HUD and the touch Map/Pause buttons
    const ph = 4 + 15 + 3 + 5 * sWord + 4, yN = y + 4 - (pop ? 2 : 0), yW = y + 4 + 15 + 3;
    // a slanted plate, sliding in from the right
    const slide = cs.t < 0.12 ? Math.round((1 - cs.t / 0.12) * (w + 10)) : 0;
    const g = ctx2d();
    g.save(); g.translate(slide, 0);
    g.fillStyle = 'rgba(10,13,22,0.86)';
    g.beginPath(); g.moveTo(x0 + 10, y); g.lineTo(x1, y); g.lineTo(x1, y + ph); g.lineTo(x0, y + ph); g.closePath(); g.fill();
    rect(x0 + 10, y, w - 10, 1, hot[0]); rect(x0, y + ph - 1, w, 1, hot[1]);
    text(num, x1 - 6, yN, hot[0], 'right', hot[1], sNum, true);
    text(cs.s, x1 - 6, yW, cs.quiet ? PAL.cyan : PAL.white, 'right', PAL.ink, sWord, true);
    g.restore();
  }

  doorKick(e) {
    this.doorsFlying.push({ x: e.x, y: ROOM_H - 20, vx: e.dir * cr.range(150, 230), vy: cr.range(-150, -80), a: 0, va: e.dir * cr.range(8, 16), settled: false, life: 6, sx: 1, spinX: cr.range(6, 12) });
    for (let k = 0; k < 6; k++) this.puffs.push({ x: e.x + cr.range(-4, 4), y: ROOM_H - cr.range(2, 36), r: cr.range(3, 6), vx: e.dir * cr.range(10, 40), vy: cr.range(-10, 4), life: cr.range(0.5, 0.9), max: 0.9, delay: 0, smoke: true, grey: true });
    for (let k = 0; k < 10; k++) this.part(e.x + e.dir * 3, ROOM_H - cr.range(4, 38), e.dir * cr.range(20, 120), cr.range(-80, 10), cr.range(0.3, 0.7), '#b0a898', 1, 120);
    for (let k = 0; k < 5; k++) this.part(e.x, ROOM_H - 30, e.dir * cr.range(40, 160), cr.range(-160, -40), 3, '#6a4428', 1, 500, true, 1);
    this.shake(e.blast ? 2 : 5, e.dir > 0 ? 0 : Math.PI);
  }

  boom(e, floor) {
    if (e.cause === 'overload' && A.overload?.blast) { this.overloadBoom(e, floor); return; }
    const big = e.cause === 'overload' || e.chain >= 2;
    const s = Math.min(2.2, 1 + e.chain * 0.18 + (e.cause === 'overload' ? 0.8 : 0));
    // the danger area: a ring that expands to exactly the blast radius
    const inOverload = !!this.oblast; // drums caught in the Overload: no rings over its blast
    if (!inOverload) this.rings.push({ x: e.x, y: e.y, r: e.r, life: 0.22, max: 0.22 });
    const np = cr.int(3, 6) + (e.cause === 'overload' ? 3 : 0);
    if (!inOverload) for (let k = 0; k < np; k++) this.puffs.push({ x: e.x + cr.range(-1, 1) * e.r * 0.3, y: e.y + cr.range(-1, 0.6) * e.r * 0.25, r: cr.range(8, 18) * s, vx: cr.range(-10, 10), vy: cr.range(-25, -5), life: cr.range(0.35, 0.6), max: 0.6, delay: cr.range(0, 0.09) });
    const nd = cr.int(8, 20);
    const room = floor.fd.rooms[floor.roomAt(e.x)];
    const mats = room.glass ? [PAL.cyan, '#c8f0f8', PAL.white] : room.kind === 'office' ? [PAL.white, '#d8d0c0', PAL.grey] : [PAL.grey, '#6a6e78', '#8a6a4a'];
    for (let k = 0; k < nd; k++) {
      const c = k % 4 === 3 ? (k % 8 === 7 ? PAL.red : '#4a8a2a') : cr.pick(mats);
      this.part(e.x + cr.range(-6, 6), e.y + cr.range(-6, 6), cr.range(-220, 220), cr.range(-280, -60), cr.range(2.5, 5), c, cr.chance(0.35) ? 2 : 1, 520, true, 1);
    }
    for (let k = 0; k < cr.int(10, 16); k++) this.part(e.x, e.y, cr.range(-260, 260), cr.range(-260, 120), cr.range(0.15, 0.4), k % 3 ? PAL.yellow : PAL.white, 1, 150);
    if (!inOverload) for (let k = 0; k < cr.int(6, 10); k++) this.puffs.push({ x: e.x + cr.range(-10, 10), y: e.y - cr.range(0, 10), r: cr.range(5, 10) * s, vx: cr.range(-8, 8), vy: cr.range(-18, -8), life: cr.range(1.8, 3), max: 3, delay: cr.range(0.2, 0.5), smoke: true });
    for (let k = 0; k < cr.int(6, 12); k++) this.part(e.x + cr.range(-20, 20), e.y, cr.range(-30, 30), cr.range(-70, -20), cr.range(1, 2.2), PAL.orange, 1, -10);
    // a shockwave, hot embers that rise and wink out, a comic-book word
    if (!inOverload) this.waves.push({ x: e.x, y: e.y, r0: 6, r1: e.r * cr.range(1.1, 1.35), t: 0, life: 0.28 });
    for (let k = 0; k < cr.int(8, 16); k++) this.part(e.x + cr.range(-16, 16), e.y + cr.range(-10, 6), cr.range(-40, 40), cr.range(-90, -30), cr.range(1.2, 2.6), cr.pick([PAL.yellow, PAL.orange, '#e0461e']), 1, -25, false, 0);
    this.word(e.x + cr.range(-8, 8), e.y - 34 - Math.min(3, e.chain) * 4, e.cause === 'overload' ? 'KRA-KOOOM!' : e.chain >= 2 ? cr.pick(['CHAIN!', 'KA-BLAMMO!', 'AND AGAIN!']) : cr.pick(['KA-BOOM!', 'BOOM!', 'KRAKOOM!', 'WHUMP!']), PAL.yellow, e.cause === 'overload' || e.chain >= 2 ? 3 : 2);
    if (e.chain >= 2) this.quip(floor);
    const pops = inOverload ? 0 : cr.int(0, 2);
    for (let k = 0; k < pops; k++) this.later.push({ t: cr.range(0.15, 0.5), x: e.x + cr.range(-1, 1) * e.r * 0.6, y: e.y + cr.range(-12, 4) });
    this.flash = Math.max(this.flash, 0.45); this.flashColor = '255,138,42';
    if (big) this.white = 3;
    // embers that keep glowing on the scorch, and a slow column of smoke that hangs about
    this.glows.push({ x: e.x, life: cr.range(6, 9), max: 9, pts: [...Array(cr.int(5, 9))].map(() => [cr.range(-16, 16) * s, cr.range(0, 6), cr.range(0, 10)]) });
    if (this.glows.length > 12) this.glows.shift();
    if (!inOverload) for (let k = 0; k < cr.int(3, 5); k++) this.puffs.push({ x: e.x + cr.range(-8, 8), y: ROOM_H - cr.range(10, 30), r: cr.range(6, 11), vx: cr.range(-4, 4), vy: cr.range(-6, -2), life: cr.range(4, 6), max: 6, delay: cr.range(0.6, 1.4), smoke: true });
    this.shake(Math.min(12, cr.range(4, 7) * s), cr.range(-0.6, 0.6) + (cr.chance(0.5) ? Math.PI / 2 : -Math.PI / 2));
  }

  overloadFx(e, floor) {
    // a Dead Man's Switch skips the held charge and its frozen scan: sweep now
    if (!this.oscan) this.scan = { x: e.x, r: 0, life: 0.6 };
    if (!this.chargeSaid) this.say(e.line, floor.hero, 0.7); // no charge to say it in
    this.chargeSaid = false;
  }
  // the hero's Overload line pops during the charge, so it lands before the blast
  chargeLine(h) {
    if (this.chargeSaid || !h?.def?.lines?.overload) return;
    this.chargeSaid = true;
    this.say(h.def.lines.overload, h, Math.max(0.6, 1.9 - (h.overloadT || 0)));
    audio.voice(h.def.vo || h.def.id, 'overload');
  }
  // ------------------------------------------------------------ the Overload
  // Charge (drawn from the hero's hold), a frozen scan (a vertical sweep line,
  // rooms flashing their outlines, enemies lit as silhouettes), then the blast:
  // the generated multi-frame explosion bursting up into the ceiling and
  // rolling, a flat blast wave both ways along the floor, white frame, debris,
  // smoke and embers, the floors above and below shaking with dust. No rings,
  // no dome. The radius never changes; only the look varies (cosmetic stream).
  overloadScan(e) { this.chargeLine(this.floor?.hero); this.oscan = { x: e.x, t: 0, life: e.dur || 0.4, crossed: new Map() }; this.flash = Math.max(this.flash, 0.2); this.flashColor = '111,211,224'; }
  overloadBoom(e, floor, o = {}) {
    const ov = A.overload, big = e.r > 64;
    const feet = Math.min(ROOM_H, e.y + 10);
    const v = cr.pick(Object.keys(ov?.blast?.variants || { a: 1 }));
    this.oblast = { x: e.x, y: feet, t: 0, v, big, flip: cr.chance(0.5), r: e.r };
    this.bubbles = []; // the line was said during the charge: nothing over the fire column
    this.oscan = null;
    this.white = settings.shake ? 5 : 2;
    this.flash = Math.max(this.flash, 0.6); this.flashColor = '255,236,200';
    this.shake(14, Math.PI / 2); this.longShake = 1.1; this.sliceShake = 1.2;
    // chunks of ceiling tile and glass across the radius, sparks out along the floor
    const room = floor?.fd?.rooms?.[floor.roomAt(e.x)] || {};
    for (let k = 0; k < cr.int(18, 28); k++) {
      const x = e.x + cr.range(-e.r, e.r);
      this.part(x, cr.range(2, 10), cr.range(-60, 60), cr.range(-20, 60), cr.range(2.5, 5), cr.pick(['#8a8f9c', '#6a6e78', '#d8d0c0', '#4a4e58']), cr.chance(0.4) ? 2 : 1, 520, true, 1);
    }
    for (let k = 0; k < cr.int(10, 18); k++) this.part(e.x + cr.range(-8, 8), feet - cr.range(4, 30), cr.range(-320, 320), cr.range(-220, -40), cr.range(2, 4), room.glass ? cr.pick([PAL.cyan, '#c8f0f8', PAL.white]) : cr.pick([PAL.grey, '#8a6a4a', PAL.white]), 1, 520, true, 1);
    for (let k = 0; k < cr.int(16, 24); k++) this.part(e.x, feet - 2, (k % 2 ? 1 : -1) * cr.range(120, 380), cr.range(-40, 0), cr.range(0.2, 0.5), k % 3 ? PAL.yellow : PAL.white, 1, 120);
    // embers that keep glowing on the scorch; grey smoke rising in square tufts
    this.glows.push({ x: e.x, life: cr.range(8, 11), max: 11, pts: [...Array(cr.int(9, 14))].map(() => [cr.range(-e.r * 0.6, e.r * 0.6), cr.range(0, 6), cr.range(0, 10)]) });
    if (this.glows.length > 12) this.glows.shift();
    for (let k = 0; k < cr.int(14, 22); k++) this.later.push({ t: cr.range(0.7, 2.2), smoke: true, x: e.x + cr.range(-e.r * 0.5, e.r * 0.5), y: feet - cr.range(4, 40) });
    for (let k = 0; k < cr.int(10, 16); k++) this.part(e.x + cr.range(-e.r * 0.6, e.r * 0.6), feet - cr.range(2, 20), cr.range(-20, 20), cr.range(-60, -20), cr.range(1.5, 3), cr.pick([PAL.yellow, PAL.orange, '#e0461e']), 1, -15);
    // dust raining in the floors above and below
    for (let k = 0; k < (o.noSlices ? 0 : 40); k++) {
      const dx = cr.range(-260, 260), above = k % 2;
      this.part(e.x + dx, (above ? -FLOOR_PITCH_FX : FLOOR_PITCH_FX) + cr.range(1, 4), cr.range(-6, 6), cr.range(0, 20), cr.range(0.8, 1.6), cr.pick(['#8a8478', '#6a665e', '#b0a898']), 1, 140 + cr.range(0, 60), false, 0);
    }
    this.word(e.x + (cr.chance(0.5) ? -1 : 1) * cr.range(50, 70), 4, 'KRA-KOOOM!', PAL.yellow, 3);
  }
  // Each frame while the hero holds Overload (k 0..1): the box crackles, arcs
  // reach for nearby metal, the room's lights stutter, brackets mark the radius.
  drawCharge(X, Y, x, feet, k, r, t, room = null) {
    const ov = A.overload;
    // brackets on the floor at the two edges of the fixed radius, blinking
    if (ov?.danger && Math.floor(t * 8) % 4 !== 3) {
      const L = ovImg(ov.danger.frames.left), R = ovImg(ov.danger.frames.right);
      const [lax, lay] = ov.danger.anchors.left, [rax, ray] = ov.danger.anchors.right;
      if (L) ctx2d().drawImage(L, X(x - r) - lax, Y(feet) - lay);
      if (R) ctx2d().drawImage(R, X(x + r) - rax, Y(feet) - ray);
      // a faint hazard stripe between them, on the floor
      for (let px = -r + 6; px < r - 6; px += 6) if (Math.floor(px / 6 + t * 6) % 2) rect(X(x + px), Y(feet) - 1, 3, 1, 'rgba(255,210,63,0.45)');
    }
    // the room lights stutter as the box drains them
    if (room && cr.chance(0.1 + k * 0.35)) rect(X(room.x0), Y(0), room.x1 - room.x0, ROOM_H, `rgba(0,0,0,${(0.15 + k * 0.25).toFixed(2)})`);
    // the crackle over the box (speeds up with the hold, then frames at random)
    const fr = ov?.charge?.frames;
    if (fr?.length) {
      const fps = 14 + k * 8, i = k > 0.8 ? cr.int(0, fr.length - 1) : Math.floor(t * fps) % fr.length;
      const im = ovImg(fr[i]);
      if (im) { const g = ctx2d(); g.globalAlpha = 0.55 + 0.45 * k; g.drawImage(im, X(x) - 16, Y(feet - 14) - 16); g.globalAlpha = 1; }
    }
    // a blue-white core
    const c = 1 + Math.round(k * 2);
    rect(X(x) - c, Y(feet - 14) - c, c * 2 + 1, c * 2 + 1, k > 0.7 && Math.floor(t * 20) % 2 ? PAL.white : '#9ae8ff');
  }
  // the floors above and below shake after the blast (pixels, cosmetic)
  sliceJitter() { if (this.sliceShake <= 0) return 0; const m = (settings.shake ? 2.5 : 0.6) * Math.min(1, this.sliceShake); return Math.round(cr.range(-m, m)); }
  updateOverload(dt) {
    const f = this.floor, h = f?.hero;
    // arcs to nearby metal while the box charges
    if (h && h.overloadT > 0 && !h.dead) {
      const k = Math.min(1, h.overloadT / 1.5);
      if (h.overloadT >= 0.25) this.chargeLine(h);
      this.chargeT += dt;
      if (this.chargeT > 0.16 - k * 0.11) {
        this.chargeT = 0;
        const bx = h.x, by = h.y - 14;
        const metal = (f.doors || []).filter((d) => Math.abs(d.x - bx) < 70).map((d) => [d.x, cr.range(ROOM_H - 40, ROOM_H - 10)]);
        const [tx, ty] = metal.length && cr.chance(0.6) ? cr.pick(metal) : [bx + cr.range(-40, 40), cr.chance(0.5) ? cr.range(0, 6) : by + cr.range(-20, 10)];
        const pts = [[bx, by]], n = 4;
        for (let i = 1; i <= n; i++) pts.push([bx + (tx - bx) * i / n + (i < n ? cr.range(-4, 4) : 0), by + (ty - by) * i / n + (i < n ? cr.range(-4, 4) : 0)]);
        this.bolts.push({ pts, life: 0.08 + k * 0.05, max: 0.13, seed: cr.int(0, 999) });
        if (k > 0.5) this.shake(0.6);
      }
    } else this.chargeT = 0;
    if (this.chargeDemo) this.chargeDemo.life -= dt;
    if (this.oscan) { this.oscan.t += dt; if (this.oscan.t > this.oscan.life + 0.15) this.oscan = null; }
    if (this.oblast) this.oblast.t += dt;
    if (this.oblast && this.oblast.t > 3) this.oblast = null;
    this.sliceShake = Math.max(0, this.sliceShake - dt);
    if (this.longShake > 0) { this.longShake -= dt; if (cr.chance(0.5)) this.shake(this.longShake * 3); }
  }
  drawOverload(X, Y) {
    const f = this.floor, h = f?.hero;
    if (h && h.overloadT > 0 && !h.dead && f.fd) {
      const r = blackbox.overloadR(), room = f.fd.rooms[f.roomAt(h.x)];
      this.drawCharge(X, Y, h.x, h.y, Math.min(1, h.overloadT / 1.5), r, f.t, room);
      // respawns: the blown floor is spared for the next survivor
      if (h.overloadT > 0.3 && f.tower && respawnsActive(f.tower)) text('This floor stays cleared for the next one', X(h.x), Y(h.y - 62), PAL.cyan, 'center', PAL.ink);
    }
    if (this.chargeDemo && this.chargeDemo.life > 0) { const d = this.chargeDemo; this.drawCharge(X, Y, d.x, d.y, d.k, d.r, d.t, null); }
    // the scan: two sweep lines running out from the box across the whole floor
    const s = this.oscan;
    if (s) {
      const k = Math.min(1, s.t / s.life), d = k * 1500;
      const rooms = f?.fd?.rooms || [];
      for (const rm of rooms) {
        if (rm.x1 < s.x - d || rm.x0 > s.x + d) continue;
        if (!s.crossed.has(rm)) s.crossed.set(rm, s.t);
        const a = Math.max(0, 1 - (s.t - s.crossed.get(rm)) / 0.35);
        if (a > 0) { ctx2d().globalAlpha = a; frame(X(rm.x0) + 1, Y(1), rm.x1 - rm.x0 - 2, ROOM_H - 2, PAL.cyan); ctx2d().globalAlpha = 1; }
      }
      for (const z of f?.zombies || []) {
        if (Math.abs(z.x - s.x) > d || z.vent !== null) continue;
        drawFrame(zombieSprite(z), 'idle', 0, X(z.x), Y(z.y), z.face || 1, { variant: 'white', alpha: 0.75 });
      }
      if (k < 1) for (const dir of [-1, 1]) {
        const lx = X(s.x + dir * d);
        rect(lx - 1, Y(0), 2, ROOM_H, PAL.white);
        for (let i = 1; i <= 4; i++) rect(lx - dir * (i * 3) - 1, Y(0), 2, ROOM_H, `rgba(111,211,224,${(0.5 - i * 0.1).toFixed(2)})`);
      }
    }
    // the blast and its wave
    const b = this.oblast, ov = A.overload;
    if (b && ov?.blast) {
      const V = ov.blast.variants[b.v], S = V[b.big ? 'big' : 'std'];
      let acc = 0, i = 0;
      while (i < V.ms.length && b.t * 1000 >= acc + V.ms[i]) { acc += V.ms[i]; i++; }
      const last = i >= V.ms.length, fi = Math.min(S.frames.length - 1, i);
      const im = ovImg(S.frames[fi]);
      const fade = last ? Math.max(0, 1 - (b.t * 1000 - acc) / 700) : 1;
      if (im && fade > 0) {
        const g = ctx2d(); g.save(); g.globalAlpha = fade;
        g.translate(X(b.x), Y(b.y)); if (b.flip) g.scale(-1, 1);
        g.drawImage(im, -S.anchor[0], -S.anchor[1]); g.restore();
      }
      // the wave starts on blast frame 2 and runs out both ways
      const W = ov.wave, wt = b.t * 1000 - (V.ms[0] + V.ms[1]);
      if (W && wt >= 0) {
        let a2 = 0, j = 0;
        while (j < W.ms.length && wt >= a2 + W.ms[j]) { a2 += W.ms[j]; j++; }
        if (j < W.frames.length) {
          const wi = ovImg(W.frames[j]);
          if (wi) {
            const g = ctx2d();
            g.drawImage(wi, X(b.x) - W.anchor[0], Y(b.y) - W.anchor[1]);
            g.save(); g.translate(X(b.x), Y(b.y)); g.scale(-1, 1); g.drawImage(wi, -W.anchor[0], -W.anchor[1]); g.restore();
          }
        }
      }
    }
  }

  // ------------------------------------------------------------ update/draw
  // Signature takedowns: the code-drawn extras over each hero's own frames
  // (cosmetic stream only; the kill itself is the floor's).
  takedownStart(e) {
    if (e.hero === 'deuce') this.arcs.push({ x0: e.x, x1: e.zx ?? e.x + e.face * 12, y: e.y, face: e.face, life: 0.32, max: 0.32 });
    if (e.hero === 'patch') this.word((e.zx ?? e.x) + e.face * 2, e.y - 40, 'CLEAR!', '#9ae8ff', 1);
  }
  takedownHit(e) {
    const x = e.x, y = e.y;
    switch (e.hero) {
      case 'patch': // the paddles' zap: a crackle of blue-white sparks and two short bolts
        for (let k = 0; k < 12; k++) this.part(x + cr.range(-3, 3), y - 10, cr.range(-80, 80), cr.range(-110, -20), cr.range(0.15, 0.35), k % 3 ? PAL.cyan : PAL.white, 1, 150);
        for (let b = 0; b < 2; b++) { const pts = [[x, y - 12]]; for (let i = 1; i < 4; i++) pts.push([x + (b ? 1 : -1) * i * 5 + cr.range(-2, 2), y - 12 - cr.range(-5, 5)]); this.bolts.push({ pts, life: 0.12, max: 0.12, seed: cr.int(0, 999) }); }
        this.flash = Math.max(this.flash, settings.shake ? 0.25 : 0.1); this.flashColor = '154,232,255';
        break;
      case 'unit9': // the clamp crushes: hot sparks off the steel grip
        for (let k = 0; k < 14; k++) this.part(x + e.face * 2, y - 14, cr.range(-90, 90), cr.range(-120, -10), cr.range(0.15, 0.4), k % 2 ? PAL.yellow : PAL.white, 1, 260);
        this.word(x, y - 38, 'KRNCH', '#c8d0e0', 1);
        break;
      case 'whisper': // a pistol-whip is small at 32 px: a white tick of a flash and a dry word
        this.muzzle.push({ x: x - e.face * 3, y: y - 20, face: e.face, life: 0.05, small: true });
        for (let k = 0; k < 3; k++) this.part(x, y - 20, cr.range(-40, 40), cr.range(-60, -20), 0.2, PAL.white, 1, 200);
        this.word(x, y - 38, 'THOCK', '#c8ccd8', 1);
        break;
      case 'mags': this.word(x, y - 38, 'CLONK', PAL.orange, 1); for (let k = 0; k < 4; k++) this.part(x, y - 22, cr.range(-50, 50), cr.range(-80, -30), 0.3, PAL.yellow, 1, 260); break;
      case 'kaboom': this.word(x, y - 38, 'BONK', PAL.yellow, 1); for (let k = 0; k < 5; k++) this.part(x, y - 22, cr.range(-50, 50), cr.range(-90, -30), 0.3, k % 2 ? PAL.yellow : PAL.white, 1, 260); break;
      case 'nick': this.word(x, y - 38, 'POW', PAL.white, 1); this.shake(1.2, e.face > 0 ? 0 : Math.PI); break;
      case 'deuce': this.word(x, y - 38, 'WHAM', PAL.white, 1); break;
      case 'vesper': for (let k = 0; k < 5; k++) this.part(x, y - 18, cr.range(-30, 30), cr.range(-60, -20), cr.range(0.3, 0.5), k % 2 ? '#a8222c' : '#e0404a', 1, 260); break;
    }
  }
  // the first solid upright (door, lockdown, wall) a body moving from x0 to x1
  // would run into at body height, if any: only ones ahead of it (its half
  // width, 5 px, reaching the near face), never the one it rests against
  corpseWall(x0, x1) {
    const solids = this.floor?.world?.solids;
    if (!solids) return null;
    const dir = Math.sign(x1 - x0);
    let best = null;
    for (const q of solids) {
      if (q.off || q.y1 < ROOM_H - 4 || q.y0 > ROOM_H - 20 || q.x1 - q.x0 > 40) continue; // uprights only, not floors or desks
      const face = dir > 0 ? q.x0 : q.x1;
      if (dir > 0 ? !(face >= x0 + 5 - 0.5 && face <= x1 + 5) : !(face <= x0 - 5 + 0.5 && face >= x1 - 5)) continue;
      if (!best || Math.abs(face - x0) < Math.abs((dir > 0 ? best.x0 : best.x1) - x0)) best = q;
    }
    return best;
  }
  update(dt) {
    this.updateOverload(dt);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.kick.x *= Math.pow(0.0005, dt); this.kick.y *= Math.pow(0.0005, dt);
    if (this.white > 0) this.white--;
    if (this.tickF > 0) this.tickF--;
    this.alarmT = Math.max(0, (this.alarmT || 0) - dt);
    for (const g of this.glows) g.life -= dt;
    this.glows = this.glows.filter((g) => g.life > 0);
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);
    for (const a of this.arcs) a.life -= dt;
    this.arcs = this.arcs.filter((a) => a.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    if (this.chainShow && this.chainShow.delay > 0) this.chainShow.delay -= dt; // after the big word
    else if (this.chainShow && (this.chainShow.t += dt) > this.chainShow.life) this.chainShow = null;
    if (this.banner && (this.banner.t += dt) > this.banner.life) this.banner = null;
    for (const w of this.warns) w.life -= dt;
    this.warns = this.warns.filter((w) => w.life > 0);
    for (const sl of this.slides) sl.t += dt;
    this.slides = this.slides.filter((sl) => sl.t < sl.life);
    if (this.scan) { this.scan.r += dt * (this.scan.speed || 1300); this.scan.life -= dt; if (this.scan.life <= 0) this.scan = null; }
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
    for (const p of this.jet) { if (p.delay > 0) { p.delay -= dt; continue; } p.life -= dt; p.x += p.vx * dt; p.y = Math.min(ROOM_H - 2, p.y + p.vy * dt); p.vy += 70 * dt; p.r += p.grow * dt; if ((p.end - p.x) * p.face <= 0) { p.x = p.end; p.vx = 0; p.life = Math.min(p.life, 0.08); } }
    this.jet = this.jet.filter((p) => p.life > 0);
    for (const d of this.drops) { d.life -= dt; if (d.landed) continue; d.vy += 600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.va * dt; if (d.y >= ROOM_H - 3) { d.y = ROOM_H - 3; d.landed = true; d.rot = Math.round(d.rot / Math.PI) * Math.PI; } }
    this.drops = this.drops.filter((d) => d.life > 0);
    for (const a of this.anims) a.t += dt;
    this.anims = this.anims.filter((a) => a.t < a.fx.frames.length / a.fx.fps);
    this.quipT = Math.max(0, (this.quipT || 0) - dt);
    for (const l of this.later) { l.t -= dt; if (l.t <= 0 && l.say) { if (!this.bubbles.length && this.floor?.hero && !this.floor.hero.dead) this.say(l.say, this.floor.hero); continue; } if (l.t <= 0 && l.smoke) { for (let k = 0; k < 4; k++) this.part(l.x + cr.range(-6, 6), l.y + cr.range(-4, 4), cr.range(-6, 6), cr.range(-16, -6), cr.range(1.6, 3), cr.pick(['#5a5660', '#6a6670', '#4a4650']), cr.int(2, 3), -2); continue; } if (l.t <= 0) { for (let k = 0; k < 3; k++) this.puffs.push({ x: l.x + cr.range(-4, 4), y: l.y + cr.range(-4, 4), r: cr.range(4, 8), vx: 0, vy: -10, life: 0.3, max: 0.4, delay: 0 }); for (let k = 0; k < 5; k++) this.part(l.x, l.y, cr.range(-120, 120), cr.range(-140, 0), 0.3, PAL.yellow, 1, 200); this.shake(1.5); } }
    this.later = this.later.filter((l) => l.t > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const m of this.muzzle) m.life -= dt;
    this.muzzle = this.muzzle.filter((m) => m.life > 0);
    for (const t of this.texts) { t.life -= dt; t.y -= dt * 14; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const p of this.pays) { p.life -= dt; p.age += dt; p.y -= dt * 16; }
    this.pays = this.pays.filter((p) => p.life > 0);
    if (this.payChain && (this.payChain.t -= dt) <= 0) this.payChain = null;
    if (this.payTick > 0) this.payTick -= dt;
    for (const c of this.corpses) {
      c.t += dt; c.life -= dt; c.flash -= dt;
      const st = c.style;
      if (st === 'heap') continue;
      if (st === 'stagger' && c.t < 0.45) { c.x += c.vx * dt; c.rot = Math.sin(c.t * 22) * 0.12; continue; }
      if (st === 'knees' && c.t < 0.35) { c.sink = Math.min(1, c.t / 0.25); continue; }
      c.vy += 520 * dt;
      // a flying body hits a closed door, a shut lockdown or a wall and drops
      // back off it (request 83): never through it
      const nx = c.x + c.vx * dt, wall = c.vx ? this.corpseWall(c.x, nx) : null;
      if (wall) { c.x = c.vx > 0 ? wall.x0 - 5 : wall.x1 + 5; c.vx = -c.vx * 0.25; c.spin = (c.spin || 0) * -0.5; if (!c.thud) { c.thud = true; this.dust(c.x, ROOM_H, 3); } }
      else c.x = nx;
      c.oy += c.vy * dt;
      if (!c.landed) {
        if (st === 'fly' || st === 'spin') c.rot += c.spin * dt * (st === 'spin' ? 0.8 : 1);
        else c.rot += (c.dir * -c.face > 0 ? -1 : 1) * dt * (st === 'backflop' ? 7 : 6) * -1;
      }
      if (c.oy >= 0) {
        c.oy = 0;
        if (Math.abs(c.vy) > 90) { c.vy = -c.vy * 0.3; c.vx *= 0.6; for (let k = 0; k < 3; k++) this.part(c.x, ROOM_H - 1, cr.range(-30, 30), cr.range(-40, -10), 0.3, '#b0a898', 1, 120); }
        else { c.vy = 0; c.vx *= 0.82; if (!c.landed && (st !== 'fly' || Math.abs(c.vx) < 20)) { c.landed = true; c.landT = c.t; c.rot = (Math.sign(c.rot) || 1) * Math.PI / 2; this.part(c.x, ROOM_H - 1, 0, 0, 3, '#5a1010', 2, 0, false, 1); } }
      }
      if (!c.landed && (st === 'crumple' || st === 'knees' || st === 'stagger' || st === 'backflop') && Math.abs(c.rot) >= Math.PI / 2) { c.rot = Math.sign(c.rot) * Math.PI / 2; c.landed = true; c.landT = c.t; this.part(c.x, ROOM_H - 1, 0, 0, 3, '#5a1010', 2, 0, false, 1); }
    }
    for (const w of this.words) w.t += dt;
    this.words = this.words.filter((w) => w.t < w.life);
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < b.life);
    for (const w of this.waves) w.t += dt;
    this.waves = this.waves.filter((w) => w.t < w.life);
    this.corpses = this.corpses.filter((c) => c.life > 0);
    for (const d of this.doorsFlying) {
      if (d.settled) continue;
      d.vy += 600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt * 0.35;
      d.sx = Math.cos(d.a * d.spinX * 0.4) >= 0 ? Math.max(0.25, Math.abs(Math.cos(d.a * d.spinX * 0.4))) : -Math.max(0.25, Math.abs(Math.cos(d.a * d.spinX * 0.4)));
      if (d.y >= ROOM_H - 4 && Math.abs(d.vx) > 30 && cr.chance(0.5)) this.part(d.x, ROOM_H - 1, -Math.sign(d.vx) * cr.range(10, 40), cr.range(-40, -10), 0.25, PAL.yellow, 1, 200);
      if (d.y >= ROOM_H - 3) { d.y = ROOM_H - 3; d.vy = Math.abs(d.vy) > 80 ? -d.vy * 0.3 : 0; d.vx *= 0.75; d.va *= 0.5; if (Math.abs(d.vx) < 6 && d.vy === 0) { d.settled = true; d.a = Math.PI / 2 * Math.sign(d.va || 1); d.sx = 0.22; d.y = ROOM_H - 3; } }
    }
  }

  // Behind the people: splats on the walls, embers glowing on the scorch.
  drawBack(cam, oy = FLOOR_Y, floor = this.floor) {
    const X = (x) => Math.round(x - cam.x), Y = (y) => Math.round(y + oy);
    const lit = (x) => !floor || (floor.rooms[floor.roomAt(x)]?.fade ?? 1) > 0.3;
    for (const d of this.decals) {
      if (X(d.x) < -20 || X(d.x) > view.W + 20 || !lit(d.x)) continue;
      for (const [dx, dy, sz] of d.px) rect(X(d.x) + dx, Y(d.y) + dy, sz, sz, d.c);
      for (const [dx, len] of d.drips) rect(X(d.x) + dx, Y(d.y) + 2, 1, len, d.c);
    }
    for (const g of this.glows) {
      const k = g.life / g.max;
      for (const [dx, dy, ph] of g.pts) {
        const on = Math.sin((this.floor?.t ?? 0) * 6 + ph) > -0.3 + (1 - k) * 0.9;
        if (on) rect(X(g.x + dx), Y(ROOM_H - 1 - dy * 0.3), 1, 1, k > 0.5 ? PAL.orange : '#e0461e');
      }
    }
  }

  draw(cam, oy = FLOOR_Y) {
    const X = (x) => Math.round(x - cam.x), Y = (y) => Math.round(y + oy);
    // Deuce's flip: a dotted arc over the sleeper, fading from its tail
    for (const a of this.arcs) {
      const k = 1 - a.life / a.max;
      for (let i = 0; i <= 12; i++) {
        const q = i / 12; if (q > k + 0.15 || q < k - 0.6) continue;
        const px = a.x0 + (a.x1 - a.x0) * q, py = a.y - 12 - Math.sin(q * Math.PI) * 20;
        rect(X(px), Y(py), 1, 1, q > k - 0.15 ? PAL.white : '#c8a060');
      }
    }
    for (const d of this.doorsFlying) {
      const g = ctx2d();
      const di = item('common/door')?.img;
      g.save(); g.translate(X(d.x), Y(d.y)); g.rotate(d.a); g.scale(d.sx || 1, 1);
      if (di) g.drawImage(di, -11, -18); else { g.fillStyle = '#6a4428'; g.fillRect(-3, -20, 6, 40); }
      g.restore();
    }
    for (const c of this.corpses) {
      // blink out at the end (pixel style, no smooth fade)
      if (c.life < 1 && Math.floor(c.life * 12) % 2) continue;
      if (c.style === 'heap') { drawFrame(c.sprite, 'collapse', Math.min(2, Math.floor(c.t * 6)), X(c.x), Y(ROOM_H), c.face, {}); continue; }
      const o = { variant: c.flash > 0 ? 'white' : c.party ? 'party0' : c.variant || 'base', rot: c.rot, pivotY: 6 };
      // issue #20: landed, a body lies as its own lying frame (style 'lie'), not its standing frame turned 90°;
      // a thump into it (flattened a moment). Risen crew have no such frame: their own idle frame, laid down
      // and flattened in code.
      if (c.landed) {
        const k = Math.min(1, (c.t - (c.landT ?? c.t)) / 0.14), sq = { sy: 0.78 + 0.22 * k, sx: 1.08 - 0.08 * k };
        if (charDef(c.sprite)?.animations?.dead) { drawFrame(c.sprite, 'dead', 0, X(c.x), Y(ROOM_H), c.face, { variant: o.variant, ...(k < 1 ? sq : {}) }); continue; }
        o.rot = (Math.sign(c.rot) || 1) * Math.PI / 2; o.sx = 0.7; o.pivotY = 4;
        drawFrame(c.sprite, 'idle', 0, X(c.x), Y(ROOM_H) + 1, c.face, o);
        continue;
      }
      if (c.style === 'crumple' && !c.landed) { o.sy = Math.max(0.45, 1 - c.t * 1.6); o.rot = c.rot * 0.4; }
      if (c.sink) o.sy = 1 - c.sink * 0.35;
      drawFrame(c.sprite, 'idle', 0, X(c.x), Y(ROOM_H + c.oy) + (c.landed ? 2 : 0), c.face, o);
    }
    // a found weapon dropping empty, and the freeze shatter's frames
    for (const d of this.drops) {
      if (d.life < 0.5 && Math.floor(d.life * 12) % 2) continue;
      const art = artOf(d.type), i = art?.held;
      if (!i) continue;
      const g = ctx2d(); g.save(); g.translate(X(d.x), Y(d.y)); g.rotate(d.rot); g.globalAlpha = d.broke ? 0.85 : 1; g.drawImage(i, -Math.round(i.width / 2), -Math.round(i.height / 2)); g.restore();
    }
    for (const a of this.anims) {
      const fi = Math.min(a.fx.frames.length - 1, Math.floor(a.t * a.fx.fps)), i = im(a.fx.frames[fi]);
      if (i) img(i, X(a.x) - a.fx.anchor[0], Y(a.y) - a.fx.anchor[1]);
    }
    for (const p of this.puffs) {
      if (p.delay > 0) continue;
      const age = 1 - p.life / p.max;
      let c;
      if (p.mist) c = `rgba(150,110,190,${(0.6 * Math.min(1, p.life * 1.5)).toFixed(2)})`;
      else if (p.smoke && p.toxic) c = `rgba(170,230,80,${(0.55 * Math.min(1, p.life)).toFixed(2)})`;
      else if (p.smoke) c = p.grey ? `rgba(160,164,172,${(0.75 * Math.min(1, p.life)).toFixed(2)})` : `rgba(70,66,72,${(0.6 * Math.min(1, p.life / 1.5)).toFixed(2)})`;
      else c = FIRE[Math.min(FIRE.length - 1, Math.floor(age * FIRE.length))];
      disc(X(p.x), Y(p.y), Math.round(p.r * (p.smoke ? 1 : (1 - age * 0.3))), c);
      if (!p.smoke && age < 0.4) disc(X(p.x), Y(p.y), Math.round(p.r * 0.5), FIRE[0]);
    }
    // the extinguisher's jet: one white mass, its underside in shade
    for (const p of this.jet) if (p.delay <= 0) disc(X(p.x), Y(p.y) + 1, Math.round(p.r * Math.min(1, p.life / 0.1)), '#a9bdd0');
    for (const p of this.jet) if (p.delay <= 0) disc(X(p.x), Y(p.y), Math.round(p.r * Math.min(1, p.life / 0.1)) - (p.r > 4 ? 1 : 0), p.r > 4.5 ? '#eaf1f7' : PAL.white);
    for (const p of this.parts) {
      const a = p.stay ? Math.min(1, p.life / 0.6) : 1;
      if (a < 1 && Math.floor(p.life * 20) % 2) continue;
      rect(X(p.x), Y(p.y), p.size, p.size, p.color);
    }
    for (const m of this.muzzle) {
      const x = X(m.x), y = Y(m.y), f = m.face;
      if (m.quiet) { rect(f > 0 ? x : x - 2, y - 1, 2, 2, PAL.grey); continue; }
      const big = m.big ? 2 : 1, early = m.life > (m.max || 0.05) * 0.5;
      // a star: a hot core, a long forward spike, short side spikes
      rect(f > 0 ? x : x - 4 * big, y - 2 * big + 1, 4 * big, 3 * big, early ? PAL.white : PAL.yellow);
      rect(f > 0 ? x + 4 * big : x - 4 * big - (6 + m.shape * 2) * big, y, (6 + m.shape * 2) * big, 1, PAL.yellow);
      rect(f > 0 ? x + 1 : x - 2, y - 3 * big - m.shape, 1, 2 + m.shape, PAL.orange);
      rect(f > 0 ? x + 1 : x - 2, y + 2 * big, 1, 2 + m.shape, PAL.orange);
      if (early) { const g = ctx2d(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,170,60,0.18)'; g.fillRect(x - 14, y - 10, 28, 20); g.globalCompositeOperation = 'source-over'; }
    }
    for (const r of this.rings) {
      const k = r.warn ? 1 : 1 - r.life / r.max * 0.5;
      ring(X(r.x), Y(r.y), r.r * (r.warn ? 1 : Math.min(1, (1 - r.life / r.max) * 3)), r.warn ? PAL.yellow : `rgba(255,210,63,${(r.life / r.max).toFixed(2)})`);
    }
    for (const t of this.texts) {
      const hw = t.sc > 1 ? textWidth(t.s, t.sc, true) / 2 + 2 : 0; // a big pop stays on screen
      const tx = hw ? Math.max(hw, Math.min(view.W - hw, X(t.x))) : X(t.x), sc = t.sc || 1, tw = textWidth(t.s, sc, sc > 1) / 2;
      let ty = Y(t.y);
      const pr = this.promptRect; // a pop-up word (a picked-up weapon's name...) rides above the use prompt, never half under it
      if (pr && tx + tw > pr.x0 && tx - tw < pr.x1 && ty + 8 * sc > pr.y0 && ty < pr.y1) ty = pr.y0 - 9 * sc;
      text(t.s, tx, ty, t.c, 'center', PAL.ink, sc, sc > 1);
    }
    for (const w of this.waves) {
      const k = w.t / w.life, r = w.r0 + (w.r1 - w.r0) * (1 - (1 - k) * (1 - k));
      if (w.flash && w.t >= 0 && k < 0.35) disc(X(w.x), Y(w.y) - 4, Math.max(2, Math.round(10 * (1 - k * 2))), 'rgba(255,252,230,0.7)'); // Code Blue: a white flash on her
      ring(X(w.x), Y(w.y), r, k < 0.35 ? PAL.white : k < 0.7 ? PAL.yellow : PAL.orange, 1, k < 0.5 ? 2 : 1, w.sy || 1);
    }
    for (const b of this.beams) {
      const len = 240, x0 = X(b.x), y = Y(b.y);
      rect(b.face > 0 ? x0 : x0 - len, y, len, 1, b.c);
      if (b.life > b.max * 0.5) rect(b.face > 0 ? x0 : x0 - len, y - 1, len, 3, 'rgba(255,90,90,0.35)');
    }
    for (const b of this.bolts) {
      // a jagged pixel arc between the points (cosmetic jitter only)
      for (let i = 0; i + 1 < b.pts.length; i++) {
        const [ax, ay] = b.pts[i], [bx, by] = b.pts[i + 1];
        const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 6));
        let px = ax, py = ay;
        const [c0, c1] = b.c || [PAL.cyan, PAL.white], jg = b.jag ?? 4;
        for (let k = 1; k <= n; k++) {
          const qx = ax + (bx - ax) * k / n, qy = ay + (by - ay) * k / n + (k < n ? cr.range(-jg, jg) : 0);
          const steps = Math.max(1, Math.round(Math.hypot(qx - px, qy - py)));
          for (let s2 = 0; s2 <= steps; s2++) rect(X(px + (qx - px) * s2 / steps), Y(py + (qy - py) * s2 / steps), 1, 1, s2 % 3 ? c0 : c1);
          px = qx; py = qy;
        }
      }
    }
    // the sealed siege room: two red beacons sweeping the walls, the light pulsing
    const sg = this.floor?.siege;
    if (sg && sg.state === 'on') {
      const r = this.floor.fd.rooms[sg.room], g = ctx2d(), tt = this.floor.t;
      const x0 = X(r.x0), w = r.w;
      g.save(); g.beginPath(); g.rect(x0, Y(0), w, ROOM_H); g.clip();
      g.fillStyle = `rgba(255,30,30,${(0.06 + 0.05 * Math.sin(tt * 7)).toFixed(3)})`; g.fillRect(x0, Y(0), w, ROOM_H);
      for (const [bx, ph] of [[x0 + 18, 0], [x0 + w - 18, Math.PI]]) {
        const a = tt * 3.2 + ph, dir = Math.cos(a);
        g.fillStyle = 'rgba(255,60,40,0.22)';
        g.beginPath(); g.moveTo(bx, Y(6)); g.lineTo(bx + dir * 150 - 22, Y(ROOM_H)); g.lineTo(bx + dir * 150 + 22, Y(ROOM_H)); g.closePath(); g.fill();
        rect(bx - 3, Y(2), 6, 4, Math.sin(a * 2) > 0 ? '#ff3a2a' : '#7a1010'); rect(bx - 4, Y(0), 8, 2, '#3a4258');
      }
      g.restore();
    }
    // a brute winding up: "!" over it, or a red chevron at the screen edge it's coming from
    for (const w of this.warns) {
      if (w.siege) {
        // a wave's way in: a red "!" tag over the spot, and a chevron down at it
        const x = Math.max(12, Math.min(view.W - 12, X(w.x))), ey = Y(w.y) - 30, on = Math.floor(w.life * 8) % 2;
        rect(x - 7, ey - 7, 14, 14, PAL.ink); rect(x - 6, ey - 6, 12, 12, on ? PAL.red : '#e03a2a');
        text('!', x + 1, ey - 5, PAL.white, 'center', PAL.ink, 2, true);
        for (let i = 0; i < 4; i++) rect(x - 3 + i, ey + 9 + i, 7 - i * 2, 1, PAL.red);
        continue;
      }
      if (Math.floor(w.life * 12) % 2 && w.life < w.max * 0.5) continue;
      const x = X(w.x), off = x < 14 || x > view.W - 14;
      if (off || w.unseen) {
        // a solid red tag with a white "!" and a chevron pointing the way it will charge
        const ex = off ? (x < 14 ? 12 : view.W - 12) : x, ey = Y(ROOM_H - 30), d = w.dir;
        rect(ex - 10, ey - 10, 20, 20, PAL.ink); rect(ex - 9, ey - 9, 18, 18, Math.floor(w.life * 10) % 2 ? PAL.red : '#e03a2a');
        text('!', ex + 1, ey - 5, PAL.white, 'center', PAL.ink, 2, true);
        for (let i = 0; i < 5; i++) rect(ex + d * (12 + i), ey - 4 + i, 1, 9 - i * 2, PAL.white);
      } else {
        text('!', x, Y(w.y) - 18, PAL.red, 'center', PAL.ink, 2, true);
      }
    }
    // the route arrow on a cleared floor: a pixel chevron toward the stairs down
    const f = this.floor;
    if (f && f.hero && !f.hero.dead && f.hero.state !== 'vent' && f.isClear()) {
      const dx = f.fd.downX - f.hero.x;
      if (Math.abs(dx) > 30) {
        const d = Math.sign(dx), slide = Math.floor((f.t * 3) % 1 * 4);
        const ax = X(f.hero.x) + d * (14 + slide), ay = Y(f.hero.y - 34);
        for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { rect(ax + d * (i + k * 4), ay - 3 + i, 1, 1, PAL.green); rect(ax + d * (i + k * 4), ay + 3 - i, 1, 1, PAL.green); }
      }
    }
    // a scan pulse: two vertical sweep lines running out along the floor (no rings)
    if (this.scan) for (const dir of [-1, 1]) {
      const lx = X(this.scan.x + dir * this.scan.r);
      rect(lx - 1, Y(0), 2, ROOM_H, PAL.cyan);
      for (let i = 1; i <= 3; i++) rect(lx - dir * i * 3 - 1, Y(0), 2, ROOM_H, `rgba(111,211,224,${(0.4 - i * 0.1).toFixed(2)})`);
    }
    this.drawOverload(X, Y);
    // the top layer: comic words and speech bubbles over every blast, fire and wave
    for (const w of this.words) {
      const k = w.t / w.life;
      const sc = w.t < 0.08 ? w.scale + 1 : w.scale;
      if (k > 0.8 && Math.floor(w.t * 30) % 2) continue;
      text(w.s, X(w.x), Y(w.y) - Math.round(k * 8), w.c, 'center', PAL.red, sc, true);
    }
    for (const b of this.bubbles) this.drawBubble(b, X, Y);
    // kill pay: small "+1" / "+½" pops (and the bonus labels) over everything
    for (const p of this.pays) { if (p.life < 0.25 && Math.floor(p.life * 20) % 2) continue; text(p.s, X(p.x), Y(p.y), p.c, 'center', PAL.ink); }
  }
  drawBubble(b, X, Y) {
    const h = b.who;
    if (!h) return;
    const lines = [b.s];
    const w = textWidth(b.s) + 10, hgt = 13;
    const pop = b.t < 0.12 ? 1 + (0.12 - b.t) * 4 : 1;
    let bx = X(h.x) - Math.round(w / 2) + h.face * 6, by = Y(h.y) - 68;
    bx = Math.max(4, Math.min(view.W - w - 4, bx));
    // fun pass: never over a sign (the teaching signs matter most when a line pops up):
    // slide sideways or up a little to the spot that covers the least sign
    const signs = this.floor?.fd?._signs;
    if (signs && signs.size) {
      const boxes = [...signs.values()].map((q) => ({ x0: X(q.x - q.w / 2) - 2, x1: X(q.x + q.w / 2) + 2, y0: Y(q.y) - 2, y1: Y(q.y + q.h) + 2 }));
      const cover = (x, y) => boxes.reduce((t, a) => t + Math.max(0, Math.min(a.x1, x + w + 1) - Math.max(a.x0, x - 1)) * Math.max(0, Math.min(a.y1, y + hgt + 4) - Math.max(a.y0, y - 1)), 0);
      if (cover(bx, by) > 0) {
        let best = null, bs = Infinity;
        for (const dy of [0, -8, -14, -20, -26, 6]) for (const dx of [0, -24, 24, -48, 48, -72, 72, -100, 100]) {
          const x = Math.max(4, Math.min(view.W - w - 4, bx + dx)), y = Math.max(30, by + dy);
          if (x > X(h.x) - 4 || x + w < X(h.x) + 4) continue; // the tail must still reach the speaker
          const c = cover(x, y) * 40 + Math.abs(dx) + Math.abs(dy) * 2;
          if (c < bs) { bs = c; best = [x, y]; }
        }
        if (best) [bx, by] = best;
      }
    }
    if (b.t > b.life - 0.2 && Math.floor(b.t * 30) % 2) return;
    const g = ctx2d();
    g.save(); g.translate(bx + w / 2, by + hgt); g.scale(pop, pop); g.translate(-(bx + w / 2), -(by + hgt));
    rect(bx + 1, by + 1, w, hgt, PAL.ink);
    rect(bx, by, w, hgt, '#fff6e0'); rect(bx, by, w, 1, PAL.white);
    // the tail toward the speaker
    const tx = Math.max(bx + 3, Math.min(bx + w - 6, X(h.x)));
    rect(tx, by + hgt, 4, 2, '#fff6e0'); rect(tx + 1, by + hgt + 2, 2, 2, '#fff6e0');
    rect(bx - 1, by, 1, hgt, PAL.ink); rect(bx + w, by, 1, hgt, PAL.ink); rect(bx, by - 1, w, 1, PAL.ink);
    text(lines[0], bx + w / 2, by + 4, PAL.ink, 'center', null);
    g.restore();
  }
  drawScreen() {
    { const g = ctx2d(); g.save(); g.translate(view.safeL || 0, 0); this.drawHudRow(); g.restore(); } // clear of a notch
    this.drawChain();
    this.drawBanner();
    // rescue: a portrait slides in with the line and "+1 crew"
    for (const sl of this.slides) {
      const k = sl.t < 0.3 ? sl.t / 0.3 : sl.t > sl.life - 0.4 ? (sl.life - sl.t) / 0.4 : 1;
      // phones: stop short of the Use button (its left edge: 402 CSS px from the right), three rows for a long line
      const touch = input.touchSeen, useLeft = view.W - 402 / (view.scale / view.dpr) - (view.safeR || 0);
      const w = touch ? Math.max(120, Math.min(210, Math.floor(useLeft - 14))) : 210, H = touch ? 48 : 40, x = Math.round(-w + (w + 8) * (1 - (1 - k) * (1 - k))), y = touch ? 186 : 196;
      rect(x, y, w, H, 'rgba(10,13,22,0.92)'); rect(x, y, w, 1, PAL.green); rect(x, y + H - 1, w, 1, PAL.green); rect(x + w - 1, y, 1, H, PAL.green);
      const pi = portrait(sl.look || sl.hero);
      rect(x + 4, y + 4, 32, 32, PAL.ink);
      if (pi) img(pi, x + 5, y + 5, faceCrop(sl.look || sl.hero, 30)); else rect(x + 5, y + 5, 30, 30, HEROES[sl.hero]?.color || PAL.grey);
      text(sl.secret ? `${sl.name} joins!` : `${sl.name} rescued`, x + 42, y + 6, PAL.white);
      text('+1 crew', x + w - 6, y + 6, PAL.green, 'right');
      // the line, wrapped to two rows (three on a phone's narrower card)
      const words = `"${sl.line}"`.split(' ');
      const rows = [''];
      for (const wd of words) { const cur = rows[rows.length - 1]; if (textWidth(cur ? `${cur} ${wd}` : wd) > w - 50 && cur) rows.push(wd); else rows[rows.length - 1] = cur ? `${cur} ${wd}` : wd; }
      rows.slice(0, touch ? 3 : 2).forEach((r2, i) => text(r2, x + 42, y + 18 + i * (touch ? 9 : 10), PAL.yellow));
    }
    if (this.alarmT > 0 && Math.floor(this.alarmT * 4) % 2) { rect(0, 0, view.W, 2, PAL.red); rect(0, 268, view.W, 2, PAL.red); rect(0, 0, 2, 270, PAL.red); rect(view.W - 2, 0, 2, 270, PAL.red); }
    if (this.flash > 0) rect(0, 0, view.W, 270, `rgba(${this.flashColor},${(this.flash * (settings.shake ? 0.5 : 0.2)).toFixed(3)})`);
    if (this.white > 0) rect(0, 0, view.W, 270, `rgba(255,255,240,${settings.shake ? 0.85 : 0.3})`);
  }

  // A small row under the HUD's portrait block: found weapon and its ammo,
  // keys carried, breach charges, Patch up, the siege countdown.
  drawHudRow() {
    const f = this.floor;
    if (!f || !f.hudInfo || f.hero.dead) return;
    const h = f.hudInfo();
    const bits = [];
    // the found weapon: its icon in a tier-coloured box with its ammo (x8 kills, a bar
    // for seconds, else shots); dimmed with the own gun up. On touch the box is a
    // tap target (index.html #btn-swap sits over it): Swap.
    this.swapRect = null;
    let x0 = 4;
    if (h.heavy) {
      const hv = h.heavy, W = Math.max(input.touchSeen ? 36 : 40, hv.inHand ? 0 : textWidth('OWN GUN') + 6), H = input.touchSeen ? 34 : 24, x = 4, y = 34, col = TIER_COLOUR[hv.tier] || PAL.grey; // own gun up: wide enough to say so
      rect(x, y, W, H, 'rgba(10,13,22,0.85)');
      frame(x, y, W, H, hv.inHand ? col : '#3a4258');
      if (hv.inHand) rect(x + 1, y + 1, W - 2, 1, col);
      drawIcon(hv.type, x + W / 2, y + (input.touchSeen ? 12 : 9), { alpha: hv.inHand ? 1 : 0.4 });
      const ay = y + H - 9;
      if (hv.unit === 's') { const bw = W - 8, k = Math.max(0, Math.min(1, hv.ammo / hv.max)); rect(x + 4, ay + 2, bw, 4, '#1a1e2a'); rect(x + 4, ay + 2, Math.round(bw * k), 4, k < 0.25 ? PAL.red : col === PAL.grey ? PAL.white : col); }
      else text(ammoText(hv.type, hv.ammo), x + W / 2, ay, !hv.inHand ? '#6a7080' : hv.ammo <= 1 ? PAL.red : PAL.white, 'center', PAL.ink); // dimmed with the own gun up
      if (!hv.inHand) { rect(x + 2, y + 1, W - 4, 8, 'rgba(10,13,22,0.9)'); text('OWN GUN', x + W / 2, y + 2, PAL.white, 'center', null); }
      this.swapRect = { x, y, w: W, h: H };
      if (!input.touchSeen) { const kw = promptLine('{swap}', 0, 0, PAL.white, 'left', true); promptLine('{swap}', x + W + 2, y + 2); x0 = x + W + kw + 6; }
      else x0 = x + W + 4;
    }
    for (const k of h.keys) bits.push([k === 'keycard' ? 'KEYCARD' : 'VAULT KEY', PAL.yellow]);
    if (h.grenades > 0 && !input.touchSeen) bits.push([`GRENADE x${h.grenades}`, PAL.orange]); // issue #14 (G throws one; on a phone the button shows the count)
    if (h.charges !== null) bits.push([`CHARGES ${h.charges}`, h.charges ? PAL.orange : PAL.grey]);
    if (h.patchUsed !== null) bits.push([h.patchUsed ? 'PATCHED' : 'PATCH READY', h.patchUsed ? PAL.grey : PAL.green]);
    if (h.medkit) bits.push(['MEDKIT', PAL.green]);
    if (h.shield > 0) bits.push([`SHIELD ${h.shield.toFixed(1)}`, PAL.cyan]);
    if (!bits.length && !h.siege) return;
    let x = x0;
    const y = 34;
    for (const [s, c] of bits) {
      const w = textWidth(s) + 6;
      rect(x, y, w, 10, 'rgba(10,13,22,0.8)'); rect(x, y, 1, 10, c);
      text(s, x + 3, y + 2, c);
      x += w + 2;
    }
    if (h.siege && !this.banner) { // the plates wait while a banner says it
      const left = Math.ceil(h.siege.left);
      // desktops: the wave plate and the clock side by side, centred; phones:
      // stacked at the bottom left (wave over clock), clear of the Special / Kick / Jump buttons
      const touch = input.touchSeen, holdW = left <= 5 && left > 0 ? 64 : textWidth(`HOLD OUT ${left}`, 2, true) + 10;
      const cx = touch ? Math.round(6 + holdW / 2) : view.W / 2;
      let cw;
      if (left <= 5 && left > 0) {
        // the last five: the number alone, big, punching in each second
        const fr = h.siege.left - Math.floor(h.siege.left), sc = fr > 0.85 ? 6 : 5;
        cw = 64;
        rect(cx - cw / 2, 206, cw, 38, 'rgba(40,6,10,0.88)'); frame(cx - cw / 2, 206, cw, 38, PAL.red);
        text(String(left), cx, 212 - (sc - 5) * 3, left <= 2 ? PAL.white : PAL.yellow, 'center', PAL.red, sc, true);
        text('HOLD OUT', cx, 247, PAL.red, 'center', PAL.ink, 1, true);
      } else {
        const s = `HOLD OUT ${left}`;
        cw = textWidth(s, 2, true) + 10;
        rect(cx - cw / 2, 224, cw, 18, 'rgba(40,6,10,0.85)'); frame(cx - cw / 2, 224, cw, 18, PAL.red);
        text(s, cx, 227, Math.floor(h.siege.left * 2) % 2 ? PAL.white : PAL.red, 'center', PAL.ink, 2, true);
      }
      // the wave plate: which wave of how many
      if (h.siege.wave) {
        const ws = `WAVE ${h.siege.wave} / ${h.siege.of}`, ww = textWidth(ws, 2, true) + 10;
        const wx = touch ? 6 : Math.round(cx - cw / 2 - 4 - ww), wy = touch ? (left <= 5 && left > 0 ? 186 : 204) : 224;
        rect(wx, wy, ww, 18, 'rgba(40,24,6,0.85)'); frame(wx, wy, ww, 18, PAL.orange);
        text(ws, wx + ww / 2, wy + 3, PAL.yellow, 'center', PAL.ink, 2, true);
      }
    }
  }
}
