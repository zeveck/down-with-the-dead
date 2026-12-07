// screens/play.js: a survivor out on a floor. Owns the live Floor, the
// camera, the effects, the HUD, and what happens on stairs, shafts, landings,
// death and the street doors.
import { Floor } from '../floor.js';
import { Fx } from '../fx.js';
import { soundEvents, audio } from '../audio.js';
import { input, MOVES } from '../input.js';
import { promptLine, pointer, keycap, waitDots } from '../ui.js';
import { floorSet, screenSet } from '../soundsets.js';
import { hintsOn, setHints } from '../settings.js';
import { HEROES } from '../crew.js';
import { defOf, jobOf } from '../newcomers.js';
import { HERO_INFO } from '../workshop.js';
import { text, rect, frame, ring, PAL, view, FLOOR_Y, textWidth, snapshot, img, nine, beginWorld, ctx2d } from '../render.js';
import { signBoxes, drawFloor, drawSlice, drawSlab, drawHero, drawZombie, drawAmbusher, drawCeilingHoles } from '../world.js';
import { handPoint, portrait, anim, frameAt, faceCrop } from '../sprites.js';
import { drawFloorArsenal, muzzleAt } from '../arsenalart.js';
import { ARSENAL, TIER_COLOUR } from '../arsenal.js';
import { ui } from '../assets.js';
import { FLOOR_W, ROOM_H, FLOOR_PITCH, DUCT_H, DOOR_TOP } from '../consts.js';
import { HEIGHT_NAMES, ZONES } from '../consts.js';
import { zoneOf } from '../towergen.js';
import { drawMobFront, drawBossBar, drawBossCard } from '../mobsart.js';
import { BOSSES } from '../mobs.js';
import { bankRound } from '../respawn.js';
import { radioIntel, intelText, drawFloorStrip } from './map.js';
import { drawFloorConvoy, drawReadyPlate, drawStowCard, spanner, PART_COL } from '../convoyart.js';
import { playLine, commitReveal, carriedBy, SFX, VEHICLE_PAY, TUNE_S, vehicleStatus } from '../convoy.js';
import { drawOnAir, airing, STRIP_H, stripW } from '../onair.js';
const CCTV_S = 4.5; // how long the cameras' feed stays up
// the door-choices prompt expands only after this long standing still with
// no input (shorter, and it showed at nearly every door you passed)
const DOOR_WAIT = 1.5, DOOR_STIR = ['left', 'right', 'up', 'down', 'jump', 'fire', 'kick', 'special', 'use', 'swap'];

// gameplay presses that wait through a hit-stop or slow-mo step
const CARRY = ['jump', 'fire', 'kick', 'special', 'use', 'down', 'up', 'swap'];

// toasts that wait while the hero says a quip (alarms and zone names never wait)
const TOAST_WAITS = ['good', 'bad', 'info'];

export class PlayScreen {
  constructor(app, { floor, entryKind = 'stairs', x = null }) {
    this.app = app; this.name = 'play';
    this.fx = new Fx();
    this.toasts = [];
    this.cam = { x: 0 };
    this.trans = null;
    this.stripT = 0;
    this.carry = new Set();
    this.carried = { held: (a) => input.held(a), pressed: (a) => input.pressed(a) || this.carry.has(a), stick: () => input.stick() };
    this.enterFloor(floor, entryKind, x, true);
  }
  get tower() { return this.app.tower; }

  enterFloor(n, entryKind, x, first = false) {
    const T = this.tower;
    const fd = T.fd(n);
    const crew = T.crewById(T.out.crewId);
    const def = defOf(crew); // a newcomer: the type's kit, their own name, lines, voice and look
    if (x === null) x = entryKind === 'up' ? fd.downX : fd.arrivalX;
    T.visits[n] = (T.visits[n] || 0) + 1;
    const reward = T.reachFloor(n);
    this.floor = new Floor(fd, T.delta(n), {
      seed: T.seed, lifeNo: T.lifeNo, visit: T.visits[n], crew, heroDef: def, map: T.mapOf(n), entryX: x, entryKind,
      god: this.app.god, landingPowered: T.landingsPowered.includes(n), streetAttempt: T.streetAttempts,
      overloadWarn: !this.app.slot.overloadWarned, unlocks: this.app.slot.unlocks, sensor: this.app.slot.unlocks.sensor, overload: this.app.slot.unlocks.overload, kit: this.app.slot.unlocks.kit, found: this.app.slot.found,
    });
    this.fx.reset();
    this.carry?.clear();
    const vw = this.viewW();
    this.cam.x = Math.max(-20, Math.min(FLOOR_W - vw + 20, x - vw / 2));
    if (reward) this.toast(`New floor: +${reward} supplies`, 'good');
    const z = zoneOf(n, T.height);
    audio.music(`music-z${z + 1}`);
    audio.loop('horde-loop', false);
    audio.stopLoops('arsenal-');
    if (first || (n > 1 && zoneOf(n - 1, T.height) !== z && entryKind !== 'up')) this.toast(`${ZONES[z].name}`, 'zone');
    if (fd.landing) this.toast(T.landingsPowered.includes(n) ? 'Relay landing (powered)' : 'Relay landing: flip the fuse box', 'info');
    if (fd.landing && carriedBy(crew).length) this.toast('Parts on you: stow them at the elevator hatch', 'good', 4); // the getaway's nudge
    audio.loop(SFX.hum, false);
    if (fd.setPiece === 'party') this.toast('Penthouse Party', 'zone');
    if (fd.setPiece === 'street') this.toast('The Street Doors', 'zone');
    if (fd.setPiece === 'street') audio.need(screenSet.scene()); // the convoy scene follows this floor
    else if (n < T.height) audio.prefetch(floorSet(T, n + 1, crew)); // the next floor down, next in line
    if (first && n === 1 && T.lifeNo === 1) this.stripT = 4;
    this.app.onFloorChange?.(n);
  }

  // a held stream, the chainsaw or the mini-gun stops at the stairs (the next floor starts it again if fire is still held)
  leaveFloor() { this.floor.releaseFire?.(); audio.stopLoops('arsenal-'); this.floor.captureDelta(); this.floor.d.drums = []; this.floor.d.drumAt = {}; /* issue #14: the drums are back next visit */ this.tower.syncSeen(); this.tower.stats.kills += this.floor.kills || 0; this.floor.kills = 0; }

  toast(text, kind = 'info', life = null) {
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ text, kind, life: life ?? (kind === 'listen' ? 3 : 2.4) });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  // ------------------------------------------------------------ update
  update(dt) {
    const f = this.floor;
    // the touch buttons step aside while the hero card is up (a tap anywhere goes)
    if (typeof document !== 'undefined') document.body.classList.toggle('intro', !!this.intro || !!this.bossCard);
    if (this.intro) { this.updateIntro(dt); return; }
    if (this.bossCard) { this.updateBossCard(dt); return; }
    if (this.outro && !this.outro.gone) { this.updateOutro(dt); return; }
    if (this.trans) {
      this.trans.t += dt;
      if (!this.trans.done && this.trans.t >= this.trans.mid) {
        // the next floor's sounds aren't all in yet: the screen stays dark until they are
        if (this.trans.need && !audio.ready(this.trans.need)) { this.trans.t = this.trans.mid; this.trans.waited += dt; }
        else { this.trans.done = true; this.trans.go(); }
      }
      if (this.trans.t >= this.trans.mid * 2) this.trans = null;
      this.fx.update(dt);
      return;
    }
    if (this.dying) {
      // the last moments play out (blood, the killer still moving), then freeze
      this.dying.t += dt;
      f.update(input, dt);
      this.fx.consume(f.events, f); soundEvents(f.events, f); f.events.length = 0;
      this.fx.update(dt);
      if (this.dying.t >= (this.dying.overload ? 1.6 : 0.7)) this.finishDeath(); // the Overload's blast plays out
      return;
    }
    if (input.pressed('pause')) { this.app.pause(); return; }
    if (input.pressed('map')) { this.app.openMap(); return; }
    if (input.pressed('hints')) { setHints(!hintsOn()); this.toast(hintsOn() ? 'Show controls: on' : `Show controls: off (${input.label('hints')} turns it on)`, 'info'); }
    this.stripT = Math.max(0, this.stripT - dt);
    // presses made while the floor holds still (slow-mo's skipped steps, a
    // hit-stop, the Overload's scan) carry over to its next real step
    for (const a of CARRY) if (input.pressed(a)) this.carry.add(a);
    // slow motion on the biggest blasts (gameplay steps slow down with it)
    if (f.slowmo) {
      f.slowmo.t -= dt;
      this.slowAcc = (this.slowAcc || 0) + dt * f.slowmo.scale;
      if (f.slowmo.t <= 0) f.slowmo = null;
      if (this.slowAcc < dt) { this.fx.update(dt * 0.3); return; }
      this.slowAcc -= dt;
    }
    const live = !(f.hitStop > 0) && !(f.scanBeat > 0);
    f.update(live && this.carry.size ? this.carried : input, dt);
    if (live) this.carry.clear();
    for (const e of f.events) { if (e.t === 'toast') this.toast(e.text, e.kind, e.life); if (e.t === 'cameras' && e.to >= e.from) this.cctv = { t: 0, from: e.from, to: e.to }; if (e.t === 'arsenalFound') this.app.rackAdd?.(e.type); if (e.t === 'bossCard') this.startBossCard(e); this.convoyEvent(e); }

    this.decorate(f);
    this.fx.consume(f.events, f);
    soundEvents(f.events, f);
    for (const e of f.events) {
      if (e.t === 'hurt') input.rumble(0.7, 0.4, 140);
      else if (e.t === 'doorKick' || e.t === 'shove' || e.t === 'drumKick') input.rumble(0.45, 0.25, 90);
      else if (e.t === 'boom') input.rumble(0.9, 0.6, 220);
    }
    const h0 = f.hero;
    // the Overload's charge: a rising whine, the music ducking under it
    const charging = h0.overloadT > 0 && !h0.dead && !(f.scanBeat > 0);
    if (charging && !this.whining) { this.whining = true; audio.loop('overload-charge', true); audio.duck(true); }
    if (!charging && this.whining) { this.whining = false; audio.loop('overload-charge', false); if (!(f.scanBeat > 0) && !h0.dead) audio.duck(false); }
    // footsteps and dust on the run cycle's contact frames (0 and 4; a smaller puff on 1 and 5)
    if (h0.walkT > 0 && h0.onGround && h0.state === 'normal' && !h0.crouch) {
      const rf = frameAt(anim(h0.def.id, 'run'), h0.walkT * (h0.sprint ? 1.35 : 1));
      if (rf !== this.lastRunF) {
        if (rf === 0 || rf === 4) { audio.sfx(h0.def.id === 'nick' ? 'steps-bare' : 'steps-shoes', { max: 1, vol: h0.sprint ? 1.2 : 1 }); this.fx.footPuff(h0.x - h0.face * 3, h0.y, 2); }
        else if (rf === 1 || rf === 5) this.fx.footPuff(h0.x - h0.face * 4, h0.y, 1);
        this.lastRunF = rf;
      }
    } else this.lastRunF = -1;
    if (f.horde?.started && !h0.dead) audio.loop('horde-loop', true, 1.2); // back on after Settings / How to play
    audio.loop('vent-crawl', h0.state === 'vent' && Math.abs(h0.vx || 0) + (h0.walkT > 0 ? 1 : 0) > 0 && this.ventMoving(h0));
    f.events.length = 0;
    this.ambience(dt);
    this.radioHum();
    // the READY plate never covers someone's speech bubble: it waits (or steps aside) until the bubble has gone
    if (this.plate && !this.fx.bubbles.length && (this.plate.t += dt) >= this.plate.life) this.plate = null;
    if (this.stowCard && (this.stowCard.t += dt) >= this.stowCard.life) this.stowCard = null;
    // the siege's last five seconds beep
    const sl = f.siegeLeft?.();
    if (sl !== null && sl !== undefined && sl <= 5 && sl > 0) { const n = Math.ceil(sl); if (n !== this.lastBeep) { this.lastBeep = n; audio.sfx('turret-beep', { vary: false, rate: n <= 2 ? 1.5 : 1.2, vol: 1.1 }); } }
    this.fx.update(dt);
    const talking = this.fx.bubbles.length > 0 || !!this.fx.banner; // a quip or a banner goes first: the quieter toasts wait for it (never for Kilowatt: they stack under her strip) // a quip or a banner goes first: the quieter toasts wait for it
    for (const t of this.toasts) if (!(talking && TOAST_WAITS.includes(t.kind))) t.life -= dt;
    if (this.cctv && (this.cctv.t += dt) > CCTV_S) this.cctv = null;
    { const m = this.miniRect, p = pointer.up; if (m && p && p.x >= m.x0 && p.x <= m.x1 && p.y >= m.y0 && p.y <= m.y1) { pointer.up = null; this.app.openMap(); return; } }
    this.toasts = this.toasts.filter((t) => t.life > 0);
    // camera: hero a little ahead of centre in the facing direction
    const h = f.hero;
    const vw = this.viewW();
    const target = h.x - vw / 2 + h.face * 30;
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 5);
    this.cam.x = Math.max(-20, Math.min(FLOOR_W - vw + 20, this.cam.x));
    // the touch Use button: always there, dim "Use" with nothing to use, else
    // the verb a tap (or a hold, with its ring) does
    const ut = h.useTarget;
    const tv = ut && !h.dead ? touchVerb(ut) : null;
    input.setUse(tv ? tv.verb : null, { hold: !!ut?.hold, k: h.upHoldT / 0.3, bad: !!tv?.bad });
    // at an ordinary closed door the Kick button wears a little door: it kicks it in
    input.setKickDoor(!!(ut && ut.k === 'door' && ut.label === 'Open' && !h.dead && h.state === 'normal'));
    // standing still at a closed door, no movement or action input, for
    // DOOR_WAIT s opens up its three choices (look only); any input resets it
    const stirred = DOOR_STIR.some((a) => input.held(a) || input.pressed(a)) || Math.abs(input.stick().x) > 0.3 || Math.abs(input.stick().y) > 0.3;
    if (ut && ut.k === 'door' && ut.label === 'Open' && Math.abs(h.vx) < 5 && h.state === 'normal') { if (this.doorAt !== ut.door || stirred) { this.doorAt = ut.door; this.doorStand = 0; } else this.doorStand += dt; }
    else { this.doorAt = null; this.doorStand = 0; }
    if (f.request) this.handle(f.request);
  }

  // The getaway's events: Kilowatt's line for each (queued by the app; the ON AIR
  // strip is a later milestone), a save on stowing, the vehicle-ready plate.
  convoyEvent(e) {
    const T = this.tower, slot = this.app.slot;
    if (e.t === 'partsStowed') {
      this.app.dj?.(playLine(T, slot, { t: 'stow', stowed: e.ids, ready: e.ready })); this.app.save?.();
      // issue #16: a small card shows the vehicle the part belongs to, its slot filling in
      const vs = vehicleStatus(T).filter((v) => v.ids.some((id) => e.ids.includes(id)));
      if (vs.length) this.stowCard = { vs, fresh: new Set(e.ids), banked: new Set(T.convoy.banked || []), t: 0, life: 3.4 }; // every vehicle that changed
      this.toasts = this.toasts.filter((q) => !q.text.startsWith('Parts on you')); // stowed: the nudge is done
    }
    else if (e.t === 'vehicleReady') { this.plate = { vehicle: e.vehicle, text: e.text, sub: `+${VEHICLE_PAY} supplies`, t: 0, life: 3 }; this.fx.shake?.(2); } // (it steps aside for a speech bubble: update)
    else if (e.t === 'lastCall') this.app.dj?.(playLine(T, slot, { t: 'lastCall' }));
    else if (e.t === 'tuned') {
      this.app.dj?.(playLine(T, slot, { t: 'tune', res: e.res }));
      if (e.res.kind === 'tip') this.app.mapFlash = { rooms: new Set([`${e.res.n}:${e.res.room}`]), floor: e.res.n }; // the map flashes it when next opened
      this.app.save?.();
    }
  }
  // the reception radio's quiet hum: beside an unused one, in its room (silent past 96 px)
  radioHum() {
    const f = this.floor, h = f.hero;
    const near = !h.dead && (f.radios || []).some((q) => !q.used && Math.abs(q.x - h.x) < 96 && f.roomAt(q.x) === f.roomAt(h.x));
    if (near !== !!this.humming) { this.humming = near; audio.loop(SFX.hum, near, 0.6); }
  }

  // Events get the look the floor can't know: the muzzle at the gun's hand
  // point, a victory hop on a powered landing.
  decorate(f) {
    const h = f.hero;
    for (const e of f.events) {
      if (e.t === 'shot' || e.t === 'cone' || e.t === 'flame' || e.t === 'sax') {
        const fw = f.found()?.type;
        if (e.t === 'shot') h._shotT = f.t;
        const a = h.crouch ? 'crouch-shoot' : 'shoot';
        // a found weapon's shots leave its own muzzle (manifest); the own gun's from the front hand
        const hp = handPoint(h.def.id, a, 1, h.x, h.y, h.face, !fw);
        const m = fw ? muzzleAt(fw, hp, h.face) : null;
        if (m) { e.x = m.x; e.y = m.y; } else if (hp && e.t === 'shot') { e.x = hp.x + h.face * 2; e.y = hp.y; }
      }
      // Patch's paddles: the shooting pose, the arcs leave the paddles' plates (not in a duct: the crawl frame holds them)
      if ((e.t === 'jolt' || e.t === 'codeBlue') && !e.vent) {
        h._shotT = f.t;
        const hp = handPoint(h.def.id, h.crouch ? 'crouch-shoot' : 'shoot', 1, h.x, h.y, h.face);
        if (hp) { e.x = hp.x + h.face * 3; e.y = hp.y; }
      }
      if (e.t === 'fuseFlip' || e.t === 'rescue') h._victoryT = f.t; // a little victory pose
      if (e.t === 'horde') audio.music('music-z5');
    }
  }
  // ---------------------------------------------------------- fun pass: the hero shot
  // Each life opens on an 80s freeze-frame: letterbox bars, speed lines, the hero's
  // card slamming in ("TAKE 3": every death is a retake). The floor waits (nothing
  // moves), any button skips after a beat, and the set-out line follows it.
  startIntro(line) {
    const T = this.tower, crew = T.crewById(T.out.crewId), def = this.floor.hero.def;
    // a newcomer's own job, not the job of the hero type they fight like (issue #3)
    const bio = jobOf(crew) ?? (def.bio || '').split('.')[0];
    this.intro = { t: 0, life: 1.6, line, name: (crew.name || def.name).toUpperCase(), bio, take: T.lifeNo || 1, def,
      weapon: this.floor.weapon()?.name || '', seed: Math.random() * 1000 };
    input.setUse(null); input.setKickDoor(false);
    audio.sfx('hero-sting', { vary: false, max: 1, vol: 1.4 }); // the file is quiet (peak -13 dB)
  }
  updateIntro(dt) {
    const it = this.intro;
    it.t += dt;
    const any = ['confirm', 'jump', 'fire', 'kick', 'use', 'special', 'left', 'right'].some((a) => input.pressed(a)) || !!pointer.up;
    if (it.t > 0.4 && any && it.t < it.life - 0.25) { it.t = it.life - 0.25; input.block(MOVES); }
    if (input.pressed('pause')) { this.app.pause(); return; }
    this.fx.update(dt * 0.15);
    if (it.t >= it.life) {
      this.intro = null;
      if (it.line) this.fx.say(it.line, this.floor.hero);
    }
  }
  drawIntro() {
    const it = this.intro, t = it.t, W = view.W, def = it.def;
    const g = this.app.g;
    const out = Math.max(0, (t - (it.life - 0.25)) / 0.25); // 0..1 as it leaves
    const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) * (1 - Math.min(1, Math.max(0, k)));
    // the freeze-frame: the scene tinted with the hero's colour
    g.globalAlpha = 0.35 * (1 - out); rect(0, 0, W, 270, def.color); g.globalAlpha = 1;
    rect(0, 0, W, 270, `rgba(5,7,12,${(0.35 * (1 - out)).toFixed(3)})`);
    // speed lines from the hero (cosmetic: they change every frame)
    const h = this.floor.hero, Z = this.zoom(), hx = Math.round((h.x - this.cam.x) * Z), hy = Math.round((this.floorY() + h.y - 14) * Z);
    if (out < 1) {
      g.strokeStyle = `rgba(244,239,230,${(0.28 * (1 - out)).toFixed(2)})`; g.lineWidth = 1;
      g.beginPath();
      for (let k = 0; k < 22; k++) {
        const a = (k / 22) * Math.PI * 2 + Math.sin(it.seed + k * 7.3 + Math.floor(t * 20)) * 0.12;
        const r0 = 38 + ((k * 13 + Math.floor(t * 30)) % 17), r1 = 400;
        g.moveTo(Math.round(hx + Math.cos(a) * r0) + 0.5, Math.round(hy + Math.sin(a) * r0) + 0.5);
        g.lineTo(Math.round(hx + Math.cos(a) * r1) + 0.5, Math.round(hy + Math.sin(a) * r1) + 0.5);
      }
      g.stroke();
    }
    // letterbox bars
    const bar = Math.round(24 * ease(t / 0.15) * (1 - out));
    rect(0, 0, W, bar, PAL.ink); rect(0, 270 - bar, W, bar, PAL.ink);
    if (bar >= 20) {
      const R = this.app.touch ? W - 96 : W - 10; // clear of the touch Map and Pause buttons
      text(`TAKE ${it.take}`, R, 9, PAL.yellow, 'right', null, 1, true);
      // a little clapperboard: slanted black-and-white stripes
      const cx = R - 94; rect(cx - 1, 5, 42, 13, PAL.white); rect(cx, 6, 40, 11, PAL.ink);
      for (let i = 0; i < 5; i++) for (let r = 0; r < 4; r++) rect(cx + 2 + i * 8 + r, 7 + r, 4, 1, PAL.white);
      rect(cx, 12, 40, 1, PAL.white);
      text(`FLOOR ${this.floor.n} / ${this.tower.height}`, 10, 9, PAL.grey, 'left', null);
    }
    // the slab with the hero's colours, sliding in from the left (and away to the right)
    const sk = ease((t - 0.05) / 0.2), sx = Math.round(-360 + 360 * sk + out * (W + 40));
    const y0 = 150, y1 = 210, slant = 18, wSlab = Math.min(W - 40, 360);
    g.fillStyle = PAL.ink;
    g.beginPath(); g.moveTo(sx - 20, y0 + 3); g.lineTo(sx + wSlab + slant + 3, y0 + 3); g.lineTo(sx + wSlab + 3, y1 + 3); g.lineTo(sx - 20, y1 + 3); g.fill();
    g.fillStyle = def.color;
    g.beginPath(); g.moveTo(sx - 20, y0); g.lineTo(sx + wSlab + slant, y0); g.lineTo(sx + wSlab, y1); g.lineTo(sx - 20, y1); g.fill();
    g.fillStyle = 'rgba(5,7,12,0.45)';
    g.beginPath(); g.moveTo(sx - 20, y0 + 20); g.lineTo(sx + wSlab + slant * 0.66, y0 + 20); g.lineTo(sx + wSlab, y1); g.lineTo(sx - 20, y1); g.fill();
    rect(sx - 20, y0, wSlab + slant - 2, 3, def.accent);
    // the portrait at 2x, standing on the slab, head above it
    const pi = portrait(def.sprite || def.id);
    if (pi) { const pk = ease((t - 0.12) / 0.18); const px = sx + 4 - Math.round((1 - pk) * 30); g.drawImage(pi, 0, 0, 64, 64, px, y1 - 128, 128, 128); }
    // the name slams in (big, then settles), the tagline and the gun under it
    const nt = t - 0.2;
    if (nt > 0) {
      const sc = nt < 0.06 ? 6 : 4, nx = sx + 136;
      if (nt < 0.06 && !it.slammed) { it.slammed = true; this.fx.shake(3); }
      // a pale slab (Nick's vest) gets a dark name so it still reads
      const hex = def.color.replace('#', ''), lum = (0.3 * parseInt(hex.slice(0, 2), 16) + 0.59 * parseInt(hex.slice(2, 4), 16) + 0.11 * parseInt(hex.slice(4, 6), 16)) / 255;
      text(it.name, nx, y0 + (sc === 6 ? -8 : 2), lum > 0.7 ? PAL.ink : PAL.white, 'left', lum > 0.7 ? PAL.red : PAL.ink, sc, true);
      if (nt > 0.1) {
        // the tagline stays on the slab: drop trailing clauses until it fits
        let bio = it.bio; const room = wSlab - 136 - 6;
        while (textWidth(bio) > room && bio.includes(',')) bio = bio.slice(0, bio.lastIndexOf(','));
        if (bio) text(bio, nx, y0 + 26, PAL.yellow, 'left', PAL.ink, 1);
        text(`${it.weapon}  +  ${def.special.toUpperCase()}`, nx, y0 + 38, PAL.white, 'left', PAL.ink, 1);
        const td = HERO_INFO[def.id]?.takedown;
        if (td) text(`Signature takedown: ${td}`, nx, y0 + 48, '#9ae8ff', 'left', PAL.ink, 1);
      }
    }
    if (t > 0.5 && out === 0) text(this.app.touch ? 'tap: go' : 'any button: go', W - 10, 270 - 16, PAL.grey, 'right', null);
  }

  // The boss's name card: an 80s freeze-frame (the hero shot's sting under the
  // boss's own), the floor waits, any button skips after a beat.
  startBossCard(e) {
    this.bossCard = { t: 0, life: 2.1, id: e.id, name: e.name, tag: e.tag, hp: e.hp, maxHp: e.maxHp, touch: this.app.touch };
    input.setUse(null); input.setKickDoor(false);
    audio.sfx('hero-sting', { vary: false, max: 1, vol: 1.4 });
    audio.sfx(BOSSES[e.id].sting, { vary: false, max: 1 });
    this.fx.shake(4);
  }
  updateBossCard(dt) {
    const c = this.bossCard;
    c.t += dt;
    const any = ['confirm', 'jump', 'fire', 'kick', 'use', 'special', 'left', 'right'].some((a) => input.pressed(a)) || !!pointer.up;
    if (c.t > 0.45 && any && c.t < c.life - 0.25) { c.t = c.life - 0.25; input.block(MOVES); }
    if (input.pressed('pause')) { this.app.pause(); return; }
    this.fx.update(dt * 0.15);
    if (c.t >= c.life) { this.bossCard = null; input.block(MOVES); }
  }

  // The Street Doors burst: a white-hot flash, the dawn light pouring in, the hero
  // frozen mid-stride with "THE STREET" over them, then the win screen.
  startOutro() {
    this.outro = { t: 0, life: 1.9, x: this.floor.hero.x, waited: 0 };
    audio.need(screenSet.scene()); // the convoy scene's sounds, first in line
    audio.sfx('revolving-door'); audio.sfx('hero-sting', { vary: false, max: 1, vol: 1.4 });
    this.fx.shake(6);
    input.block(); input.setUse(null); input.setKickDoor(false);
  }
  updateOutro(dt) {
    const o = this.outro;
    o.t += dt;
    this.fx.update(dt * 0.2);
    // the convoy scene's sounds not all in yet: the outro holds on its last frame until they are
    if (o.t >= o.life && !o.gone && !audio.ready(screenSet.scene())) { o.waited += dt; return; }
    if (o.t >= o.life && !o.gone) { o.gone = true; this.go(() => { this.leaveFloor(); this.app.win(); }, 0.25); }
  }
  drawOutro() {
    const o = this.outro, t = o.t, W = view.W, g = this.app.g;
    // dawn: warm light from the doors' side, growing
    const dx = Math.round((o.x - this.cam.x) * this.zoom());
    const k = Math.min(1, t / 0.5);
    const gr = g.createLinearGradient(dx, 0, dx < W / 2 ? W : 0, 0);
    gr.addColorStop(0, `rgba(255,214,150,${(0.85 * k).toFixed(2)})`); gr.addColorStop(1, `rgba(255,138,42,${(0.25 * k).toFixed(2)})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, 270);
    if (t < 0.12) rect(0, 0, W, 270, 'rgba(255,255,240,0.9)');
    const bar = Math.round(24 * Math.min(1, t / 0.2));
    rect(0, 0, W, bar, PAL.ink); rect(0, 270 - bar, W, bar, PAL.ink);
    if (t > 0.35) {
      const sc = t < 0.42 ? 6 : 5;
      text('THE STREET', W / 2, 92 - (sc - 5) * 6, PAL.yellow, 'center', PAL.red, sc, true);
      if (t > 0.6) text('DAWN. YOU MADE IT OUT.', W / 2, 130, PAL.white, 'center', PAL.ink, 1);
    }
  }

  // a death, the Overload's scan or the street outro is playing out: no pause
  busy() { const f = this.floor; return !!(this.dying || (this.outro && !this.outro.gone) || f.scanBeat > 0 || f.hero.dead); }

  ventMoving(h) { const m = (h.walkT || 0) !== this.lastVentT; this.lastVentT = h.walkT; return m; }

  // Muffled groans through a closed door you're standing near, if anything
  // is behind it. Cosmetic only (it tells no more than a listen would).
  ambience(dt) {
    const f = this.floor, h = f.hero;
    this.groanT = (this.groanT ?? 1.5) - dt;
    if (this.groanT > 0 || h.dead || h.state === 'vent') return;
    this.groanT = 2.2 + Math.random() * 2.5;
    const d = f.doors.find((q) => q.state === 'closed' && Math.abs(q.x - h.x) < 70);
    if (!d) return;
    const beyond = f.beyond(d);
    const awake = f.zombies.filter((z) => f.roomAt(z.x) === beyond && !z.asleep).length;
    if (awake) audio.sfx('zombie-groan', { muffled: true, rate: 0.75 + Math.random() * 0.2, vol: 0.9, max: 1 });
  }

  handle(req) {
    const f = this.floor, T = this.tower;
    f.request = null;
    const crew = T.crewById(T.out.crewId);
    const n = f.n;
    switch (req.t) {
      case 'supplies': T.out.supplies += req.amount; this.toast(`+${req.amount} supplies`, 'good'); break; // fractions from kill pay stay until banked
      case 'heal': { const max = crew.maxHearts ?? (HEROES[crew.hero]?.hearts ?? 4) * 2; crew.hearts = Math.min(max, crew.hearts + req.amount); const hv = req.amount / 2; this.toast(`+${hv} ${hv === 1 ? 'heart' : 'hearts'}`, 'good'); break; }
      case 'drop': // breach hole, atrium balcony, escalator down
        if (req.dmg) crew.hearts = Math.max(0, crew.hearts - req.dmg);
        this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, req.entry || 'drop', req.x ?? f.hero.x); }, 0.25, this.needOf(n + 1));
        break;
      case 'down': this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, 'stairs', null); }, undefined, this.needOf(n + 1)); break;
      case 'up': this.go(() => { this.leaveFloor(); this.enterFloor(n - 1, req.entry || 'up', req.x ?? null); }, undefined, this.needOf(n - 1)); break;
      case 'roof': this.go(() => { this.leaveFloor(); T.backOnRoof(); this.app.toRoof(); }, undefined, screenSet.roof()); break;
      case 'ride': this.go(() => { this.leaveFloor(); T.backOnRoof(); this.app.elevator(n, 0, () => this.app.toRoof()); }, 0.3); break;
      case 'shaft': // issue #17: a drop down a shaft doesn't hurt (a thump and a dust puff)
        this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, 'shaft', req.x ?? f.hero.x); this.floor.emit({ t: 'land', x: this.floor.hero.x, y: ROOM_H, v: 400 }); }, 0.25, this.needOf(n + 1));
        break;
      case 'fuse': {
        const banked = T.powerLanding(n);
        f.ctx.landingPowered = true;
        this.toast('Elevator connected to the roof', 'good');
        // the first fuse: Kilowatt's reveal. She has introduced herself only once it has played through
        // (cut short by a death, a pause, the map or a ride up, she says it again on the next Roof)
        this.app.dj?.(playLine(T, this.app.slot, { t: 'fuse' }), { onEnd: (ok) => { if (ok && commitReveal(T, this.app.slot)) this.app.save?.(); } });
        if (banked) this.toast(`${banked} supplies banked`, 'good');
        audio.sfx('elevator-ding'); audio.sfx('rescue-fanfare', { vol: 0.7 });
        this.app.save?.();
        break;
      }
      case 'overloadWarn': this.app.overloadWarn?.(); break; // issue #15: the first time, a warning and a second hold
      case 'death': this.die(req.killer, req.overload); break;
      case 'win': this.startOutro(); break;
    }
  }

  go(fn, mid = 0.22, need = null) { this.trans = { t: 0, mid, go: fn, done: false, need, waited: 0 }; if (need) audio.need(need); input.block(MOVES); }
  // every sound floor n can play for the survivor out
  needOf(n) { const T = this.tower; return floorSet(T, n, T.crewById(T.out.crewId)); }

  die(killer, overload = false) {
    this.humming = false;
    // let the death effects play a beat, then freeze the last frame
    this.dying = { t: 0, killer, overload };
    input.setUse(null); input.setKickDoor(false);
    audio.stopLoops();
  }
  finishDeath() {
    const f = this.floor, T = this.tower;
    const { killer, overload } = this.dying;
    // the frozen frame Signal Lost shows: the scene without bubbles, words or plates
    this.fx.calm(); this.toasts = []; this.draw();
    this.dying = null;
    const h = f.hero;
    let roomId = f.roomAt(h.x), x = h.x;
    if (h.state === 'vent') { // a body in a vent rises under the nearest grate
      const v = f.vents[h.ventIdx]; // the joined duct (graph.ducts)
      const g = v.grates.reduce((a, b) => (Math.abs(b.x - h.x) < Math.abs(a.x - h.x) ? b : a));
      roomId = g.room; x = g.x;
    }
    this.leaveFloor();
    const sum = T.death({ floor: f.n, roomId, x, killer, overload });
    sum.screenX = (h.x - this.cam.x) * this.zoom();
    sum.screenFloorY = Math.round((this.floorY() + ROOM_H) * this.zoom()); // the floor line on screen (phones zoom)
    this.app.signalLost(sum);
  }

  // ------------------------------------------------------------ draw
  // Phones: the world is drawn zoomed in (fewer logical pixels, scaled once to
  // the screen) so heroes read at thumb distance; the HUD stays at 1x. The
  // floor line sits at 162 of 270, above the bottom row of touch buttons, and
  // the floor below is cropped to its upper part.
  zoom() { return this.app.touch && innerHeight < 500 ? 1.25 : 1; }
  viewW() { return view.W / this.zoom(); }
  floorY() { return this.zoom() > 1 ? 40 : FLOOR_Y; }
  draw() {
    const f = this.floor, T = this.tower;
    const Z = this.zoom(), layer = Z > 1 ? beginWorld(Z) : null, W0 = view.W;
    if (layer) view.W = layer.W; // the world's own width while it draws
    try { this.drawWorld(); } finally { if (layer) { view.W = W0; layer.end(); } }
    this.drawScreenLayer();
  }
  drawWorld() {
    const f = this.floor, T = this.tower;
    const off = this.fx.camOffset();
    const cam = { x: Math.round(this.cam.x - off.x) };
    const oy = this.floorY() + off.y;
    rect(0, 0, view.W, 270, '#070910');
    const zn = f.fd.zone;
    // floors above and below, dimly, with what the map knows
    const sj = this.fx.sliceJitter(), scam = { x: cam.x + this.fx.sliceJitter() };
    drawSlice(T.fd(f.n - 1), T.map[f.n - 1], scam, oy - FLOOR_PITCH + sj, true);
    drawSlab(oy - 6, zn);
    // under the street floor: the car park, then the foundations (depth 1, 2)
    drawSlice(T.fd(f.n + 1), T.map[f.n + 1], scam, oy + FLOOR_PITCH - sj, false, f.n + 1 - T.height);
    drawSlab(oy + ROOM_H, zn);
    drawSlice(T.fd(f.n + 2), T.map[f.n + 2], cam, oy + FLOOR_PITCH * 2, false, f.n + 2 - T.height);
    drawSlab(oy + ROOM_H + FLOOR_PITCH, zn);
    drawFloor(f, { x: cam.x }, this.fx, { oy, signText: (s) => this.app.signText(s), signLine: (l, x, y, measure = false) => promptLine(l, x, y, PAL.yellow, 'center', measure) });
    drawCeilingHoles(T.floors[f.n - 1]?.breaches, f, cam, oy);
    this.fx.drawBack(cam, oy, f);
    // zombies (only in lit rooms)
    for (const z of f.zombies) {
      const r = f.rooms[f.roomAt(z.x)];
      if (r.fade <= 0.02) continue;
      if (r.peel > 0 && r.peel < 1) { const fr = f.fd.rooms[r.i]; const front = r.peelDir > 0 ? fr.x0 + fr.w * r.peel : fr.x1 - fr.w * r.peel; if ((z.x - front) * r.peelDir > 0) continue; }
      drawZombie(z, cam, oy, f.t);
    }
    if (f.ambusher && f.rooms[f.ambusher.room]?.fade > 0.02) drawAmbusher(f.ambusher, cam, oy, f.t); // issue #10
    for (const b of f.bullets) {
      const X = Math.round(b.x - cam.x), Y = Math.round(oy + b.y), d = b.vx > 0 ? 1 : -1;
      // a bright head and a short tracer
      rect(d > 0 ? X - 5 : X + 1, Y, 5, 1, b.from === 'turret' ? 'rgba(255,60,40,0.55)' : 'rgba(255,210,63,0.5)');
      rect(X - 1, Y, 2, 1, b.from === 'turret' ? PAL.red : PAL.white);
    }
    drawFloorArsenal(f, cam, oy, f.t);
    drawFloorConvoy(f, cam, oy, f.t); // parts, radios, the parcel hatch: drawn last in the room
    drawMobFront(f, cam, oy, f.t);
    drawHero(f.hero, cam, oy, f.t, { crew: T.crewById(T.out?.crewId) });
    this.fx.draw(cam, oy);
    if (f.smoke) { /* drawn by fx puffs */ }
    // route arrow on cleared floors
    if (f.isClear() && !f.hero.dead) {
      const dx = f.fd.downX - f.hero.x;
      if (Math.abs(dx) > 30) { const X = Math.round(f.hero.x - cam.x + Math.sign(dx) * 18), Y = oy + ROOM_H - 40; text(dx > 0 ? '>>' : '<<', X, Y, PAL.green, 'center'); }
    }
    this.drawPrompts(cam, oy);
  }
  drawScreenLayer() {
    this.fx.drawScreen();
    if (this.intro) { this.drawIntro(); return; }
    if (this.bossCard) { const h = this.floor.hero, Z = this.zoom(), bz = this.floor.bossZ || h; drawBossCard(this.bossCard, view.W, Math.round((bz.x - this.cam.x) * Z), Math.round((this.floorY() + (bz.ceiling ? 40 : bz.y - 24)) * Z)); return; }
    this.drawHud();
    if (this.cctv) this.drawCctv();
    if (this.plate && this.plate.t > 0 && !this.fx.bubbles.length && !this.outro) drawReadyPlate(this.plate, view.W / 2, this.plate.y ?? 64, textWidth);
    // the Use prompt stays readable over toasts, her strip and the plate (review round 2): drawn again on top
    if (this._promptAt && !this.dying && !this.outro && this.app.screen === this) {
      const f = this.floor, h = f.hero, ut = h.useTarget, Z = this.zoom(), { cam, oy } = this._promptAt;
      if (ut) { const g = this.app.g, W0 = view.W; g.save(); g.scale(Z, Z); view.W = W0 / Z; try { this.drawUsePrompt(cam, oy, ut, Math.round(h.x - cam.x), oy + Math.round(h.y - h.h), input.family() === 'touch'); } finally { view.W = W0; g.restore(); } }
    }
    // issue #10: the ambusher's tell (the head twitching over its desk) stays above a use prompt that sits over the desk
    if (this._promptAt && !this.dying && !this.outro && this.app.screen === this && this.floor.ambusher && this.floor.ambusher.state !== 'hidden') {
      const { cam, oy } = this._promptAt, Z = this.zoom(), g = this.app.g;
      g.save(); g.scale(Z, Z); try { drawAmbusher(this.floor.ambusher, cam, oy, this.floor.t); } finally { g.restore(); }
    }
    if (this.stowCard && !this.outro && !this.dying) this.stowCard.vs.forEach((v, i) => drawStowCard({ ...this.stowCard, v }, this.app.touch ? (view.safeL || 0) + 4 : view.W - (view.safeR || 0) - 106, (this.app.touch ? 72 : 52) + i * 53, this.app.touch ? 88 : 100)); // (phones: left, under the HUD and the weapon box, clear of her wide strip)
    if (this.outro) this.drawOutro();
    if (this.outro && this.outro.waited > 1 && !this.trans) waitDots();
    if (this.outro && this.trans) { const k = this.trans.t / this.trans.mid; rect(0, 0, view.W, 270, `rgba(255,236,200,${Math.min(1, k).toFixed(3)})`); return; }
    if (this.trans) {
      const k = this.trans.t < this.trans.mid ? this.trans.t / this.trans.mid : 2 - this.trans.t / this.trans.mid;
      rect(0, 0, view.W, 270, `rgba(5,7,12,${Math.min(1, k).toFixed(3)})`);
      if (this.trans.waited > 1) waitDots();
    }
  }

  // the Use prompt over the hero (play.drawPrompts; drawn again over the toasts and plates so it stays readable)
  drawUsePrompt(cam, oy, ut, X, top, touch) {
    const h = this.floor.hero;
    // touch: a little Use button (a green-ringed dot) where the keyboard shows its key cap
    // at a fuel drum the prompt names the kick that rolls it
    const s = ut.kick ? (touch ? 'Kick: roll drum' : `{kick} ${ut.label}`) : touch ? (ut.k === 'ventOut' ? 'Stick down: drop out' : `${ut.hold ? 'hold ' : ''}${ut.label}`) : ut.k === 'ventOut' ? `{down} ${ut.label}` : `${ut.hold ? 'hold ' : ''}{use} ${ut.label}`;
    const bw = touch && !ut.kick ? 11 : 0;
    const w = promptLine(s, 0, 0, PAL.white, 'left', true) + 8 + bw;
    // a long prompt by the floor's end (the Street doors naming what's short) stays on screen
    const PX = Math.round(Math.max(w / 2 + 2, Math.min(view.W - w / 2 - 2, X)));
    this.fx.promptRect = { x0: PX - w / 2 - 2, x1: PX + w / 2 + 2, y0: top - 21, y1: top - 8 };
    rect(PX - w / 2, top - 21, w, 13, 'rgba(10,13,22,0.85)');
    frame(PX - w / 2, top - 21, w, 13, ut.label.includes('fatal') ? PAL.red : ut.tier ? TIER_COLOUR[ut.tier] : PAL.orange);
    if (ut.tier) rect(PX - w / 2 + 1, top - 20, w - 2, 1, TIER_COLOUR[ut.tier]);
    if (bw) useDot(PX - w / 2 + 4, top - 19);
    promptLine(s, PX + bw / 2, top - 16, ut.label.includes('fatal') ? PAL.red : PAL.white, 'center');
    if (h.upHoldT > 0) ring(PX + w / 2 + 6, top - 15, 4, PAL.yellow, h.upHoldT / 0.3, 2);
    if (h.tune) ring(PX + w / 2 + 7, top - 15, 5, PAL.cyan, Math.min(1, h.tune.t / TUNE_S), 2); // the Tune in ring: the Use-hold ring's style, cyan
  }
  drawPrompts(cam, oy) {
    const f = this.floor, h = f.hero;
    this._promptAt = null; this.fx.promptRect = null;
    if (h.dead || this.outro || this.intro || this.bossCard) return;
    const X = Math.round(h.x - cam.x), top = oy + Math.round(h.y - h.h);
    const ut = h.useTarget;
    const touch = input.family() === 'touch';
    if (ut && h.state !== 'creak' && ut.k === 'door' && ut.label === 'Open' && this.doorStand >= DOOR_WAIT && h.listenT <= 0) {
      // on touch, over the door itself, in the touch controls' own names
      this.drawDoorChoices(touch ? Math.round(ut.door.x - cam.x) : X, top - 21);
    } else if (ut && h.state !== 'creak' && !(h.listenT > 0 && h.listenDoor && !h.listenDone) && !this.fx.words.some((w) => w.t < 0.6 && w.scale >= 2 && Math.abs(w.x - h.x) < 100)) { // a fresh callout near the hero goes first
      this.drawUsePrompt(cam, oy, ut, X, top, touch); this._promptAt = { cam, oy }; // (drawn again over the HUD: review round 2)
    } else this._promptAt = null;
    this.drawClimbHint(cam, oy);
    this.drawIntelTags(cam, oy);
    if (h.listenT > 0 && h.listenDoor && !h.listenDone) {
      const DX = Math.round(h.listenDoor.x - cam.x);
      ring(DX, oy + 64, 7, PAL.cyan, Math.min(1, h.listenT), 2);
      text('listening', DX, oy + 76, PAL.cyan, 'center');
    }
    if (h.state === 'creak') {
      const DX = Math.round(h.creakDoor.x - cam.x);
      const dir = Math.sign(h.creakDoor.x - h.x) || 1;
      const k = h.stateT / 0.6;
      const g = ctx2d();
      g.fillStyle = `rgba(255,226,160,${(0.10 + 0.18 * k).toFixed(3)})`;
      g.beginPath(); g.moveTo(DX, oy + 50); g.lineTo(DX + dir * (20 + 70 * k), oy + 90); g.lineTo(DX, oy + 90); g.fill();
      ring(DX, oy + 40, 5, PAL.yellow, k, 2);
    }
  }

  // Radio intel on a re-walked floor: a small tag over a closed door as you
  // come up to it, naming who refilled the room beyond ("2 shambler, 1 runner ?").
  drawIntelTags(cam, oy) {
    const f = this.floor, h = f.hero;
    if (!f.d.respawn || h.state === 'vent') return;
    const intel = radioIntel(this.app, f.n);
    if (!intel.any) return;
    for (const d of f.doors) {
      if (d.state !== 'closed' || Math.abs(d.x - h.x) > 70) continue;
      const beyond = h.x < d.x ? d.rooms[1] : d.rooms[0];
      const list = intel.rooms.get(beyond);
      if (!list) continue;
      const s = intelText(list, intel.heard[beyond]);
      const w = textWidth(s) + 8, X = Math.round(d.x - cam.x);
      // above the door, and above the hero's own prompt when the two would meet
      const hx = Math.round(h.x - cam.x), ptop = oy + Math.round(h.y - h.h) - 21;
      const Y = Math.abs(X - hx) < w / 2 + 70 ? Math.min(oy + DOOR_TOP - 14, ptop - 14) : oy + DOOR_TOP - 14;
      rect(X - w / 2, Y, w, 11, 'rgba(10,13,22,0.85)'); frame(X - w / 2, Y, w, 11, '#5a606e');
      text(s, X, Y + 3, intel.heard[beyond] != null ? PAL.cyan : '#c8ccd8', 'center', null);
    }
  }

  // At a closed door, held still: the three choices as key caps with tiny
  // icons, from the live bindings ("[W] ease open · [S] listen · [K] kick").
  drawDoorChoices(X, y) {
    const parts = [['use', 'door', 'ease open', PAL.yellow], ['down', 'ear', 'listen', PAL.cyan], ['kick', 'boot', 'kick', PAL.orange]];
    const capW = (a) => promptLine(`{${a}}`, 0, 0, PAL.white, 'left', true);
    const dot = textWidth('·') + 6;
    // measured exactly as drawn below: cap (+1), icon (9), word (+1), the dots, 4 px each side
    const W = parts.reduce((t, [a, , w]) => t + (capW(a) - 1) + 1 + 9 + textWidth(w) + 1, 0) + dot * 2 + 8;
    const x0 = Math.max(2, Math.min(view.W - W - 2, Math.round(X - W / 2)));
    rect(x0, y, W, 13, 'rgba(10,13,22,0.85)');
    frame(x0, y, W, 13, PAL.orange);
    let cx = x0 + 4;
    parts.forEach(([a, icon, word, col], i) => {
      if (i) { text('·', cx + 3, y + 5, PAL.grey, 'left', null); cx += dot; }
      cx += keycap(a, cx, y + 2) + 1;
      tinyIcon(icon, cx + 1, y + 4, col); cx += 9;
      text(word, cx, y + 5, PAL.white, 'left', PAL.ink); cx += textWidth(word) + 1;
    });
  }

  // The controls hint: a slim strip along the bottom from the live bindings.
  hintText(full) {
    const fam = input.family();
    const carrying = !!this.floor?.crew?.heavy, nades = (this.floor?.crew?.grenades || 0) > 0; // issue #14: the grenade hint while carrying any
    if (fam === 'touch') return ['Stick: move', 'stick down: crouch / listen', 'hold Use or stick up: way up', 'Use shows what it does', ...(carrying ? ['tap the weapon: swap'] : []), ...(nades ? ['Grenade: its button'] : []), 'Overload: in Pause'];
    const L = ['{move} move', '{use} use', '{down} crouch', '{jump} jump', '{fire} fire', ...(carrying ? ['{swap} swap'] : []), ...(nades ? ['{grenade} grenade'] : []), '{kick} kick', '{special} special', '{overload} overload'];
    if (fam === 'keyboard') { if (full) L.push('{map} map'); L.push('{hints} show controls'); }
    else L.push('{map} map');
    return L;
  }
  drawHintStrip(alpha = 1, bright = false) {
    const g = this.app.g;
    const W = view.W - 8;
    let L = this.hintText(true);
    const join = (l) => l.join(input.family() === 'touch' ? '  ·  ' : ' · ');
    // drop the least needed until it fits
    while (L.length > 4 && promptLine(join(L), 0, 0, PAL.white, 'left', true) > W) {
      const drop = ['{map} map', '{hints} show controls', '{special} special', '{down} crouch', '{overload} overload', 'Use shows what it does'].find((d) => L.includes(d)); // Overload outlasts Special and Crouch
      if (!drop) { L = L.slice(0, -1); continue; }
      L = L.filter((d) => d !== drop);
    }
    if (promptLine(join(L), 0, 0, PAL.white, 'left', true) > W) L = L.map((d) => d.replace(/ (crouch|special|overload)$/, ''));
    // on touch, just under the floor line: the low button row owns the bottom
    const sy = this.app.touch ? Math.round((this.floorY() + ROOM_H) * this.zoom()) + 3 : 259;
    g.globalAlpha = alpha;
    rect(0, sy, view.W, 11, bright ? 'rgba(10,13,22,0.9)' : 'rgba(10,13,22,0.72)');
    rect(0, sy, view.W, 1, bright ? PAL.orange : 'rgba(255,255,255,0.08)');
    promptLine(join(L), view.W / 2, sy + 4, bright ? PAL.white : '#c8ccd8', 'center');
    g.globalAlpha = 1;
  }

  // A rack too tall to jump with a crate beside it (server rows): two faint
  // chevrons, step then top, while the hero stands near it below. Gone once climbed.
  drawClimbHint(cam, oy) {
    const f = this.floor, h = f.hero;
    if (h.state !== 'normal') return;
    const r = f.fd.rooms[f.roomAt(h.x)];
    this.climbed ||= new Set();
    for (const tall of r.props) {
      if (!tall.solid || tall.h < 40) continue;
      const key = `${f.n}:${tall.x0}`;
      if (h.y <= ROOM_H - tall.h + 1 && h.x > tall.x0 - 4 && h.x < tall.x1 + 4) this.climbed.add(key);
      if (this.climbed.has(key)) continue;
      const step = r.props.find((p) => p.plat && p.h < tall.h && (Math.abs(p.x1 - tall.x0) < 6 || Math.abs(p.x0 - tall.x1) < 6));
      if (!step) continue;
      const side = step.x1 <= tall.x0 + 6 ? -1 : 1; // the step's side of the rack
      const near = side < 0 ? h.x < step.x1 && h.x > step.x0 - 70 : h.x > step.x0 && h.x < step.x1 + 70;
      if (!near) continue;
      const a = 0.5 + 0.2 * Math.sin(f.t * 4), g = ctx2d();
      g.globalAlpha = a;
      const chev = (x, y) => { for (let i = 0; i < 4; i++) { rect(x - i, y + i, 1, 1, PAL.yellow); rect(x + i, y + i, 1, 1, PAL.yellow); } };
      const onStep = h.y <= ROOM_H - step.h + 1;
      if (!onStep) chev(Math.round((step.x0 + step.x1) / 2 - cam.x), oy + ROOM_H - step.h - 8);
      chev(Math.round((tall.x0 + tall.x1) / 2 - cam.x), oy + ROOM_H - tall.h - 8 - (onStep ? Math.round(Math.abs(Math.sin(f.t * 4)) * 2) : 0));
      g.globalAlpha = 1;
    }
  }

  // touch: the HTML Swap button (#btn-swap) sits over the HUD's weapon box, at least 44 CSS px
  placeSwapButton() {
    if (typeof document === 'undefined') return;
    const b = document.getElementById('btn-swap'), r = this.fx.swapRect;
    document.body.classList.toggle('has-found', !!r && !this.floor.hero.dead && this.app.screen === this);
    // issue #14: the Grenade button, only while carrying any
    const n = this.floor.crew?.grenades || 0, gb = document.getElementById('btn-grenade');
    document.body.classList.toggle('has-grenade', n > 0 && !this.floor.hero.dead && this.app.screen === this);
    if (gb && gb.lastChild && gb.lastChild.textContent !== String(n)) gb.lastChild.textContent = String(n);
    if (!b || !r) return;
    const cs = (x, y) => ({ x: ((x + (view.safeL || 0)) * view.scale + view.ox) / view.dpr, y: (y * view.scale + view.oy) / view.dpr });
    const a = cs(r.x, r.y), z = cs(r.x + r.w, r.y + r.h);
    const w = Math.max(44, z.x - a.x), h = Math.max(44, z.y - a.y);
    const key = `${Math.round(a.x)},${Math.round(a.y)},${Math.round(w)},${Math.round(h)}`;
    if (key !== this.swapKey) { this.swapKey = key; Object.assign(b.style, { left: `${Math.round(a.x)}px`, top: `${Math.round(a.y)}px`, width: `${Math.round(w)}px`, height: `${Math.round(h)}px` }); }
  }
  // The security cameras' feed (request 87): for a few seconds after you
  // switch them on, a CCTV panel shows the floors below that just went onto
  // your map, each as a live monitor strip of its rooms and what's in them.
  drawCctv() {
    const c = this.cctv, n = c.to - c.from + 1;
    const W = view.W, pw = Math.min(300, W - 40), sh = 11, ph = 22 + n * (sh + 5) + 10;
    const px = Math.round(W / 2 - pw / 2), py = 40;
    const k = Math.min(1, c.t / 0.25, (CCTV_S - c.t) / 0.4); // pops in, fades out
    const g = ctx2d(); g.save(); g.globalAlpha = Math.max(0, k);
    rect(px, py, pw, ph, 'rgba(6,10,14,0.94)'); frame(px, py, pw, ph, PAL.green);
    if (Math.floor(c.t * 2) % 2 === 0) rect(px + 6, py + 6, 4, 4, PAL.red);
    text(`SECURITY CAMERAS: FLOOR${n > 1 ? 'S' : ''} ${c.from}${n > 1 ? '-' + c.to : ''} ON YOUR MAP`, px + 14, py + 6, PAL.green);
    for (let i = 0; i < n; i++) {
      const fy = py + 20 + i * (sh + 5), fx = px + 22, fw = pw - 30;
      text(String(c.from + i), px + 8, fy + 2, PAL.grey);
      // each monitor comes on in turn through a burst of static
      const on = c.t - 0.3 - i * 0.25;
      if (on > 0) drawFloorStrip(this.app, c.from + i, fx, fy, fw, sh, { t: this.floor.t, small: true });
      if (on < 0.25) for (let s = 0; s < 40; s++) rect(fx + Math.floor(Math.random() * fw), fy + Math.floor(Math.random() * sh), 2, 1, Math.random() < 0.5 ? '#6a7a6a' : '#2a342a');
      for (let y = fy; y < fy + sh; y += 2) rect(fx, y, fw, 1, 'rgba(0,0,0,0.18)'); // scan lines
      frame(fx - 1, fy - 1, fw + 2, sh + 2, '#2a4a32');
    }
    g.restore();
  }
  drawHud() {
    const f = this.floor, T = this.tower;
    const crew = T.crewById(T.out?.crewId) || {};
    const def = f.hero.def;
    // top-left: portrait block, name, hearts, special
    const max = crew.maxHearts ?? def.hearts * 2;
    // a notch in the screen's side: the left block moves in past it
    const hg = this.app.g; hg.save(); hg.translate(view.safeL || 0, 0);
    const hw = 34 + Math.max(textWidth(crew.name || def.name) + 6, (max / 2) * 9 + 4) + 60;
    rect(2, 2, hw, 30, 'rgba(10,13,22,0.72)');
    const pi = portrait(def.sprite || def.id);
    rect(3, 3, 28, 28, PAL.ink);
    if (pi) img(pi, 4, 4, faceCrop(def.sprite || def.id, 26)); else rect(4, 4, 26, 26, def.color);
    frame(3, 3, 28, 28, crew.hearts <= 2 && Math.floor(f.t * 4) % 2 ? PAL.red : PAL.orange);
    text(crew.name || def.name, 36, 6, PAL.white);
    for (let i = 0; i < max / 2; i++) {
      const v = Math.max(0, Math.min(2, (crew.hearts || 0) - i * 2));
      heart(36 + i * 9, 15, v);
    }
    const cx = 36 + (max / 2) * 9 + 4;
    const cdFrac = f.hero.specialCd > 0 ? 1 - f.hero.specialCd / def.specialCd : 1;
    rect(cx, 16, 24, 5, '#1a1e2a'); frame(cx - 1, 15, 26, 7, '#3a4258');
    rect(cx, 16, Math.round(24 * cdFrac), 5, cdFrac >= 1 ? PAL.cyan : '#3a6a7a');
    text(def.special.toUpperCase(), cx + 28, 16, cdFrac >= 1 ? PAL.cyan : PAL.grey);
    if (!this.app.touch) promptLine('{special}', cx + 28 + textWidth(def.special.toUpperCase()) + 4, 16);
    hg.restore();
    this.placeSwapButton();
    // top-right: floor, supplies (pause/map buttons are HTML on touch)
    const right = view.W - (view.safeR || 0) - (this.app.touch ? 96 : 6); // clear of the HTML Map and Pause buttons
    const fl = `Floor ${f.n} / ${T.height}`;
    const sup = `${bankRound(T.out ? T.out.supplies : 0)} supplies`; // whole supplies, as they'll bank (fractions kept inside)
    // a kill-pay chain: a small "x3" by the count; vehicle parts carried: a spanner and "×2" left of both
    const pc = this.fx.payChain, np = carriedBy(crew).length;
    const chainW = pc ? textWidth(`x${pc.n}`) + 5 : 0, partsW = np ? textWidth(`×${np}`) + 7 + 5 : 0;
    const bw = Math.max(textWidth(fl), 60, textWidth(sup) + chainW + partsW); // the backing box widens for them
    rect(right - bw - 6, 2, bw + 10, f.isClear() ? 32 : 22, 'rgba(10,13,22,0.72)');
    text(fl, right, 6, PAL.white, 'right');
    text(sup, right, 16, this.fx.payTick > 0 ? PAL.white : PAL.green, 'right');
    if (pc) text(`x${pc.n}`, right - textWidth(sup) - 5, 16, pc.n >= 4 ? PAL.orange : PAL.yellow, 'right');
    if (np) { const px = right - textWidth(sup) - 5 - chainW; text(`×${np}`, px, 16, PART_COL, 'right'); spanner(px - textWidth(`×${np}`) - 7, 15, 1, PART_COL); }
    if (f.isClear()) text('CLEAR: sprint', right, 26, PAL.green, 'right');
    // request 105: a mini map of this floor under it, with the Map key, so the
    // map is never a secret (touch has its own Map button); a click opens it
    this.miniRect = null;
    if (!this.app.touch) {
      const mw = 96, mx = right - mw, my = (f.isClear() ? 32 : 22) + 6;
      rect(mx - 4, my - 3, mw + 8, 22, 'rgba(10,13,22,0.72)');
      drawFloorStrip(this.app, f.n, mx, my, mw, 6, { t: f.t, small: true });
      const hx = mx + Math.round((f.hero.x / FLOOR_W) * mw); rect(hx, my - 1, 1, 8, PAL.yellow); // you
      const cw = keycap('map', mx, my + 9) || 12;
      text('Map', mx + cw + 3, my + 11, PAL.grey);
      this.miniRect = { x0: mx - 4, y0: my - 3, x1: mx + mw + 4, y1: my + 19 };
    }
    // a boss fight: its health bar and the seal's countdown (top centre)
    drawBossBar(f.bossInfo?.(), this.app.touch, f.t);
    // toasts, stacked, under the top bar
    const talking = this.fx.bubbles.length > 0 || !!this.fx.banner; // a quip or a banner goes first: the quieter toasts wait for it (never for Kilowatt: they stack under her strip)
    // stacked under the top bar, stepping down past any world sign they'd cover
    const Z = this.zoom(), signs = signBoxes.map((b) => ({ x0: b.x0 * Z, x1: b.x1 * Z, y0: b.y0 * Z, y1: b.y1 * Z }));
    // Kilowatt on the air: her strip sits where the toasts start (they wait, or stack under it)
    // (they take that place from the first frame she is due, so nothing jumps when the strip fades in)
    const under = !this.dying && !this.outro && airing();
    if (under) drawOnAir(this.app.touch ? null : Math.min(Math.round(view.W / 2 - stripW() / 2), view.W - 108 - stripW()), 36, f.t); // clear of the mini map
    let ty = under ? 36 + STRIP_H + 3 : 36;
    // the READY plate sits below the whole toast stack, at the y it first took (it never hides a toast, and never moves)
    // (and never on the hero's row: it sits above the hero's Use prompt, over the toasts if it must: review round 2)
    // phones: just under the floor line, above the touch buttons (her strip and the toasts fill the top)
    if (this.plate && this.plate.y == null) { const h = this.floor.hero, heroTop = Math.round((this.floorY() + h.y - h.h - 23) * Z); this.plate.y = this.app.touch ? Math.round((this.floorY() + ROOM_H) * Z) + 4 : Math.max(40, Math.min(Math.max(64, ty + this.toasts.length * 14 + 3), heroTop - 32)); }
    this.toasts.filter((t) => !(talking && TOAST_WAITS.includes(t.kind))).forEach((t) => {
      const a = Math.min(1, t.life / 0.3);
      const col = t.kind === 'bad' || t.kind === 'alarm' ? PAL.red : t.kind === 'good' ? PAL.green : t.kind === 'listen' ? PAL.cyan : t.kind === 'zone' ? PAL.yellow : PAL.white;
      const w = textWidth(t.text) + 10;
      for (const b of signs) if (b.x1 > view.W / 2 - w / 2 && b.x0 < view.W / 2 + w / 2 && b.y1 > ty && b.y0 < ty + 12) ty = Math.ceil(b.y1) + 2;
      let y = ty, cx = view.W / 2; ty += 14;
      // clear of the hero's Use prompt: beside it (right, else left), else just under it
      const pr = this.fx.promptRect;
      if (pr && cx + w / 2 > pr.x0 * Z && cx - w / 2 < pr.x1 * Z && y + 12 > pr.y0 * Z && y < pr.y1 * Z) {
        if (pr.x1 * Z + 4 + w <= view.W - 4) cx = pr.x1 * Z + 4 + w / 2;
        else if (pr.x0 * Z - 4 - w >= 4) cx = pr.x0 * Z - 4 - w / 2;
        else y = Math.ceil(pr.y1 * Z) + 2;
      }
      const g = this.app.g;
      g.globalAlpha = a;
      rect(cx - w / 2, y, w, 12, 'rgba(10,13,22,0.88)');
      rect(cx - w / 2, y, 2, 12, col);
      text(t.text, cx, y + 4, col, 'center', null);
      g.globalAlpha = 1;
    });
    // the controls hint strip (H / pause / Settings), and the first life's
    // first 4 s: the same strip, brighter (it was the only reminder before)
    // (only on the live screen: never under the pause menu, How to play, or a death's frozen frame)
    if (this.app.screen === this && !this.dying && !this.outro) {
      if (hintsOn()) this.drawHintStrip(1, this.stripT > 0);
      else if (this.stripT > 0) {
        this.drawHintStrip(Math.min(1, this.stripT), true);
        if (!this.app.touch) { const s = `{hints} keeps this on`; const w = promptLine(s, 0, 0, PAL.white, 'left', true) + 8; const sy = 247; this.app.g.globalAlpha = Math.min(1, this.stripT); rect(view.W / 2 - w / 2, sy, w, 11, 'rgba(10,13,22,0.88)'); promptLine(s, view.W / 2, sy + 4, PAL.yellow, 'center'); this.app.g.globalAlpha = 1; }
      }
    }
  }
}

// 5x5 icons for the door choices
const ICONS = {
  door: ['####.', '#..#.', '#..#.', '#.##.', '####.'],
  ear: ['.##..', '#..#.', '..#..', '.#...', '.#...'],
  boot: ['.##..', '.##..', '.##..', '.###.', '####.'],
};
// the touch Use button in little: a 9 px dark dot ringed in its green
function useDot(x, y) {
  rect(x + 2, y, 5, 9, '#0a0d16'); rect(x, y + 2, 9, 5, '#0a0d16'); rect(x + 1, y + 1, 7, 7, '#0a0d16');
  for (const [a, b] of [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [1, 1], [7, 1], [0, 2], [8, 2], [0, 3], [8, 3], [0, 4], [8, 4], [0, 5], [8, 5], [0, 6], [8, 6], [1, 7], [7, 7], [2, 8], [3, 8], [4, 8], [5, 8], [6, 8]]) rect(x + a, y + b, 1, 1, '#7bd84a');
  rect(x + 3, y + 3, 3, 3, '#b8f08a');
}

// What the touch Use button says for a use target: a short verb (two short
// lines at most in a 64 px button), "Hold: Roof" for a way up.
export function touchVerb(t) {
  const L = t.label;
  const V = {
    door: L === 'Open' || L === 'Open vault' ? 'Open' : L === 'Sealed' ? 'Sealed' : L === 'Locked down' ? 'Locked' : 'Needs key',
    lockdown: 'Switch', trapSwitch: 'Switch', fuse: 'Fuse box',
    takedown: 'Takedown', down: 'Stairs down', exit: 'Exit', shaft: 'Drop', balcony: 'Drop', hole: 'Drop', escDown: 'Down',
    'dead-elevator': 'No power', big: 'Too big', ventIn: 'Vent', ventOut: 'Drop out',
    loot: L === 'Not for me' ? 'Not for me' : t.l?.kind === 'snack' ? 'Eat' : 'Take', item: /^Swap/.test(L) ? 'Swap' : /^Take/.test(L) ? 'Take' : 'No thanks',
    rescue: L === 'Rescue' ? 'Rescue' : 'Fuse first', cameras: 'Cameras', plans: 'Read', locker: 'Open', coffin: 'Open', tune: 'Tune in',
    bay: /^Swipe/.test(L) ? 'Swipe' : 'Needs card',
    up: L === 'Roof' ? 'Roof' : 'Stairs up', ride: 'Ride up', escUp: 'Up', drum: 'Kick: roll drum',
  }[t.k] || L.split(' ')[0];
  return { verb: t.hold ? `Hold: ${V}` : V, bad: L.includes('fatal') };
}

function tinyIcon(k, x, y, col) { ICONS[k].forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j - 1, 1, 1, col); }); }

function heart(x, y, v) {
  // a pixel heart: v = 2 full, 1 half, 0 empty
  const shape = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || (v === 1 && i < 4) ? PAL.red : '#3a2030'); });
}
