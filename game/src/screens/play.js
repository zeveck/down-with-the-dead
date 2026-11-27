// screens/play.js: a survivor out on a floor. Owns the live Floor, the
// camera, the effects, the HUD, and what happens on stairs, shafts, landings,
// death and the street doors.
import { Floor } from '../floor.js';
import { Fx } from '../fx.js';
import { soundEvents, audio } from '../audio.js';
import { input } from '../input.js';
import { promptLine } from '../ui.js';
import { HEROES } from '../crew.js';
import { text, rect, frame, ring, PAL, view, FLOOR_Y, textWidth, snapshot, img, nine } from '../render.js';
import { drawFloor, drawSlice, drawSlab, drawHero, drawZombie, drawCeilingHoles } from '../world.js';
import { handPoint, portrait } from '../sprites.js';
import { ui } from '../assets.js';
import { FLOOR_W, ROOM_H, FLOOR_PITCH, DUCT_H } from '../consts.js';
import { HEIGHT_NAMES, ZONES } from '../consts.js';
import { zoneOf } from '../towergen.js';

export class PlayScreen {
  constructor(app, { floor, entryKind = 'stairs', x = null }) {
    this.app = app; this.name = 'play';
    this.fx = new Fx();
    this.toasts = [];
    this.cam = { x: 0 };
    this.trans = null;
    this.stripT = 0;
    this.enterFloor(floor, entryKind, x, true);
  }
  get tower() { return this.app.tower; }

  enterFloor(n, entryKind, x, first = false) {
    const T = this.tower;
    const fd = T.fd(n);
    const crew = T.crewById(T.out.crewId);
    const def = HEROES[crew.hero];
    if (x === null) x = entryKind === 'up' ? fd.downX : fd.arrivalX;
    T.visits[n] = (T.visits[n] || 0) + 1;
    const reward = T.reachFloor(n);
    this.floor = new Floor(fd, T.delta(n), {
      seed: T.seed, lifeNo: T.lifeNo, visit: T.visits[n], crew, heroDef: def, map: T.mapOf(n), entryX: x, entryKind,
      god: this.app.god, landingPowered: T.landingsPowered.includes(n), streetAttempt: T.streetAttempts,
      unlocks: this.app.slot.unlocks, sensor: this.app.slot.unlocks.sensor, overload: this.app.slot.unlocks.overload, kit: this.app.slot.unlocks.kit, found: this.app.slot.found,
    });
    this.fx.reset();
    this.cam.x = Math.max(-20, Math.min(FLOOR_W - view.W + 20, x - view.W / 2));
    if (reward) this.toast(`New floor: +${reward} supplies`, 'good');
    const z = zoneOf(n, T.height);
    audio.music(`music-z${z + 1}`);
    audio.loop('horde-loop', false);
    if (first || (n > 1 && zoneOf(n - 1, T.height) !== z && entryKind !== 'up')) this.toast(`${ZONES[z].name}`, 'zone');
    if (fd.landing) this.toast(T.landingsPowered.includes(n) ? 'Relay landing (powered)' : 'Relay landing: flip the fuse box', 'info');
    if (fd.setPiece === 'party') this.toast('Penthouse Party', 'zone');
    if (fd.setPiece === 'street') this.toast('The Street Doors', 'zone');
    if (first && n === 1 && T.lifeNo === 1) this.stripT = 4;
    this.app.onFloorChange?.(n);
  }

  leaveFloor() { this.floor.captureDelta(); this.tower.syncSeen(); this.tower.stats.kills += this.floor.kills || 0; this.floor.kills = 0; }

  toast(text, kind = 'info') {
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ text, kind, life: kind === 'listen' ? 3 : 2.4 });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  // ------------------------------------------------------------ update
  update(dt) {
    const f = this.floor;
    if (this.trans) {
      this.trans.t += dt;
      if (!this.trans.done && this.trans.t >= this.trans.mid) { this.trans.done = true; this.trans.go(); }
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
      if (this.dying.t >= (this.dying.overload ? 1.0 : 0.7)) this.finishDeath();
      return;
    }
    if (input.pressed('pause')) { this.app.pause(); return; }
    if (input.pressed('map')) { this.app.openMap(); return; }
    this.stripT = Math.max(0, this.stripT - dt);
    // slow motion on the biggest blasts (gameplay steps slow down with it)
    if (f.slowmo) {
      f.slowmo.t -= dt;
      this.slowAcc = (this.slowAcc || 0) + dt * f.slowmo.scale;
      if (f.slowmo.t <= 0) f.slowmo = null;
      if (this.slowAcc < dt) { this.fx.update(dt * 0.3); return; }
      this.slowAcc -= dt;
    }
    f.update(input, dt);
    for (const e of f.events) if (e.t === 'toast') this.toast(e.text, e.kind);

    this.decorate(f);
    this.fx.consume(f.events, f);
    soundEvents(f.events, f);
    for (const e of f.events) {
      if (e.t === 'hurt') input.rumble(0.7, 0.4, 140);
      else if (e.t === 'doorKick' || e.t === 'shove') input.rumble(0.45, 0.25, 90);
      else if (e.t === 'boom') input.rumble(0.9, 0.6, 220);
    }
    const h0 = f.hero;
    if (h0.overloadT > 0 && !this.whining) { this.whining = true; audio.sfx('overload-whine', { vary: false, max: 1 }); }
    if (h0.overloadT <= 0) this.whining = false;
    if (h0.walkT > 0 && Math.floor(h0.walkT * 3.4) !== Math.floor((h0.walkT - dt * Math.abs(h0.vx) / 90) * 3.4) && h0.onGround) audio.sfx(h0.def.id === 'nick' ? 'steps-bare' : 'steps-shoes', { max: 1, vol: h0.sprint ? 1.2 : 1 });
    audio.loop('vent-crawl', h0.state === 'vent' && Math.abs(h0.vx || 0) + (h0.walkT > 0 ? 1 : 0) > 0 && this.ventMoving(h0));
    f.events.length = 0;
    this.ambience(dt);
    this.fx.update(dt);
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);
    // camera: hero a little ahead of centre in the facing direction
    const h = f.hero;
    const target = h.x - view.W / 2 + h.face * 30;
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 5);
    this.cam.x = Math.max(-20, Math.min(FLOOR_W - view.W + 20, this.cam.x));
    // touch Use button label
    const ut = h.useTarget;
    input.setUse(ut && !h.dead ? ut.label : null);
    if (f.request) this.handle(f.request);
  }

  // Events get the look the floor can't know: the muzzle at the gun's hand
  // point, a victory hop on a powered landing.
  decorate(f) {
    const h = f.hero;
    for (const e of f.events) {
      if (e.t === 'shot') {
        h._shotT = f.t;
        const a = h.crouch ? 'crouch-shoot' : 'shoot';
        const hp = handPoint(h.def.id, a, 1, h.x, h.y, h.face, true);
        if (hp) { e.x = hp.x + h.face * 2; e.y = hp.y; }
      }
      if (e.t === 'fuseFlip' || e.t === 'rescue') h._victoryT = f.t; // a little victory pose
      if (e.t === 'horde') audio.music('music-z5');
    }
  }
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
      case 'supplies': T.out.supplies += req.amount; this.toast(`+${req.amount} supplies`, 'good'); break;
      case 'heal': { const max = crew.maxHearts ?? (HEROES[crew.hero]?.hearts ?? 4) * 2; crew.hearts = Math.min(max, crew.hearts + req.amount); const hv = req.amount / 2; this.toast(`+${hv} ${hv === 1 ? 'heart' : 'hearts'}`, 'good'); break; }
      case 'drop': // breach hole, atrium balcony, escalator down
        if (req.dmg) crew.hearts = Math.max(0, crew.hearts - req.dmg);
        this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, req.entry || 'drop', req.x ?? f.hero.x); }, 0.25);
        break;
      case 'down': this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, 'stairs', null); }); break;
      case 'up': this.go(() => { this.leaveFloor(); this.enterFloor(n - 1, req.entry || 'up', req.x ?? null); }); break;
      case 'roof': this.go(() => { this.leaveFloor(); T.backOnRoof(); this.app.toRoof(); }); break;
      case 'ride': this.go(() => { this.leaveFloor(); T.backOnRoof(); this.app.elevator(n, 0, () => this.app.toRoof()); }, 0.3); break;
      case 'shaft':
        if (crew.hearts <= 2) { crew.hearts = 0; f.hero.dead = true; f.emit({ t: 'heroDie', x: f.hero.x, y: f.hero.y }); this.die('The fall'); break; }
        crew.hearts -= 2;
        this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, 'shaft', req.x ?? f.hero.x); this.toast('-1 heart: hard landing', 'bad'); this.floor.emit({ t: 'land', x: this.floor.hero.x, y: ROOM_H, v: 400 }); }, 0.25);
        break;
      case 'fuse': {
        const banked = T.powerLanding(n);
        f.ctx.landingPowered = true;
        this.toast('Elevator connected to the roof', 'good');
        if (banked) this.toast(`${banked} supplies banked`, 'good');
        audio.sfx('elevator-ding'); audio.sfx('rescue-fanfare', { vol: 0.7 });
        this.app.save?.();
        break;
      }
      case 'death': this.die(req.killer, req.overload); break;
      case 'win': audio.sfx('revolving-door'); this.go(() => { this.leaveFloor(); this.app.win(); }, 0.3); break;
    }
  }

  go(fn, mid = 0.22) { this.trans = { t: 0, mid, go: fn, done: false }; input.block(); }

  die(killer, overload = false) {
    // let the death effects play a beat, then freeze the last frame
    this.dying = { t: 0, killer, overload };
    input.setUse(null);
    audio.stopLoops();
  }
  finishDeath() {
    const f = this.floor, T = this.tower;
    const { killer, overload } = this.dying;
    this.dying = null;
    const h = f.hero;
    let roomId = f.roomAt(h.x), x = h.x;
    if (h.state === 'vent') { // a body in a vent rises under the nearest grate
      const v = f.fd.vents[h.ventIdx];
      const g = v.grates.reduce((a, b) => (Math.abs(b.x - h.x) < Math.abs(a.x - h.x) ? b : a));
      roomId = g.room; x = g.x;
    }
    this.leaveFloor();
    const sum = T.death({ floor: f.n, roomId, x, killer, overload });
    sum.screenX = h.x - this.cam.x;
    this.app.signalLost(sum);
  }

  // ------------------------------------------------------------ draw
  draw() {
    const f = this.floor, T = this.tower;
    const off = this.fx.camOffset();
    const cam = { x: Math.round(this.cam.x - off.x) };
    const oy = FLOOR_Y + off.y;
    rect(0, 0, view.W, 270, '#070910');
    const zn = f.fd.zone;
    // floors above and below, dimly, with what the map knows
    drawSlice(T.fd(f.n - 1), T.map[f.n - 1], cam, oy - FLOOR_PITCH, true);
    drawSlab(oy - 6, zn);
    drawSlice(T.fd(f.n + 1), T.map[f.n + 1], cam, oy + FLOOR_PITCH);
    drawSlab(oy + ROOM_H, zn);
    drawSlice(T.fd(f.n + 2), T.map[f.n + 2], cam, oy + FLOOR_PITCH * 2);
    drawSlab(oy + ROOM_H + FLOOR_PITCH, zn);
    drawFloor(f, { x: cam.x }, this.fx, { oy, signText: (s) => this.app.signText(s) });
    drawCeilingHoles(T.floors[f.n - 1]?.breaches, f, cam, oy);
    this.fx.drawBack(cam, oy, f);
    // zombies (only in lit rooms)
    for (const z of f.zombies) {
      const r = f.rooms[f.roomAt(z.x)];
      if (r.fade <= 0.02) continue;
      if (r.peel > 0 && r.peel < 1) { const fr = f.fd.rooms[r.i]; const front = r.peelDir > 0 ? fr.x0 + fr.w * r.peel : fr.x1 - fr.w * r.peel; if ((z.x - front) * r.peelDir > 0) continue; }
      drawZombie(z, cam, oy, f.t);
    }
    for (const b of f.bullets) {
      const X = Math.round(b.x - cam.x), Y = Math.round(oy + b.y), d = b.vx > 0 ? 1 : -1;
      // a bright head and a short tracer
      rect(d > 0 ? X - 5 : X + 1, Y, 5, 1, b.from === 'turret' ? 'rgba(255,60,40,0.55)' : 'rgba(255,210,63,0.5)');
      rect(X - 1, Y, 2, 1, b.from === 'turret' ? PAL.red : PAL.white);
    }
    drawHero(f.hero, cam, oy, f.t, { crew: T.crewById(T.out?.crewId) });
    this.fx.draw(cam, oy);
    if (f.smoke) { /* drawn by fx puffs */ }
    // route arrow on cleared floors
    if (f.isClear() && !f.hero.dead) {
      const dx = f.fd.downX - f.hero.x;
      if (Math.abs(dx) > 30) { const X = Math.round(f.hero.x - cam.x + Math.sign(dx) * 18), Y = oy + ROOM_H - 40; text(dx > 0 ? '>>' : '<<', X, Y, PAL.green, 'center'); }
    }
    this.drawPrompts(cam, oy);
    this.fx.drawScreen();
    this.drawHud();
    if (this.trans) {
      const k = this.trans.t < this.trans.mid ? this.trans.t / this.trans.mid : 2 - this.trans.t / this.trans.mid;
      rect(0, 0, view.W, 270, `rgba(5,7,12,${Math.min(1, k).toFixed(3)})`);
    }
  }

  drawPrompts(cam, oy) {
    const f = this.floor, h = f.hero;
    if (h.dead) return;
    const X = Math.round(h.x - cam.x), top = oy + Math.round(h.y - h.h);
    const ut = h.useTarget;
    if (ut && h.state !== 'creak') {
      const s = this.app.touch ? ut.label : `{use} ${ut.label}`;
      const w = promptLine(s, 0, 0, PAL.white, 'left', true) + 8;
      rect(X - w / 2, top - 21, w, 13, 'rgba(10,13,22,0.85)');
      frame(X - w / 2, top - 21, w, 13, ut.label.includes('fatal') ? PAL.red : PAL.orange);
      promptLine(s, X, top - 16, ut.label.includes('fatal') ? PAL.red : PAL.white, 'center');
      if (h.upHoldT > 0 && ut.upward) ring(X + w / 2 + 6, top - 15, 4, PAL.yellow, h.upHoldT / 0.3, 2);
    }
    if (h.listenT > 0 && h.listenDoor && !h.listenDone) {
      const DX = Math.round(h.listenDoor.x - cam.x);
      ring(DX, oy + 64, 7, PAL.cyan, Math.min(1, h.listenT), 2);
      text('listening', DX, oy + 76, PAL.cyan, 'center');
    }
    if (h.state === 'creak') {
      const DX = Math.round(h.creakDoor.x - cam.x);
      const dir = Math.sign(h.creakDoor.x - h.x) || 1;
      const k = h.stateT / 0.6;
      const g = this.app.g;
      g.fillStyle = `rgba(255,226,160,${(0.10 + 0.18 * k).toFixed(3)})`;
      g.beginPath(); g.moveTo(DX, oy + 50); g.lineTo(DX + dir * (20 + 70 * k), oy + 90); g.lineTo(DX, oy + 90); g.fill();
      ring(DX, oy + 40, 5, PAL.yellow, k, 2);
    }
  }

  drawHud() {
    const f = this.floor, T = this.tower;
    const crew = T.crewById(T.out?.crewId) || {};
    const def = f.hero.def;
    // top-left: portrait block, name, hearts, special
    const max = crew.maxHearts ?? def.hearts * 2;
    const hw = 34 + Math.max(textWidth(crew.name || def.name) + 6, (max / 2) * 9 + 4) + 60;
    rect(2, 2, hw, 30, 'rgba(10,13,22,0.72)');
    const pi = portrait(def.id);
    rect(3, 3, 28, 28, PAL.ink);
    if (pi) img(pi, 4, 4, { sx: 20, sy: 7, sw: 26, sh: 26 }); else rect(4, 4, 26, 26, def.color);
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
    // top-right: floor, supplies (pause/map buttons are HTML on touch)
    const right = view.W - (this.app.touch ? 96 : 6); // clear of the HTML Map and Pause buttons
    const fl = `Floor ${f.n} / ${T.height}`;
    rect(right - Math.max(textWidth(fl), 60) - 6, 2, Math.max(textWidth(fl), 60) + 10, f.isClear() ? 32 : 22, 'rgba(10,13,22,0.72)');
    text(fl, right, 6, PAL.white, 'right');
    text(`${T.out ? T.out.supplies : 0} supplies`, right, 16, PAL.green, 'right');
    if (f.isClear()) text('CLEAR: sprint', right, 26, PAL.green, 'right');
    // toasts, stacked, under the top bar
    this.toasts.forEach((t, i) => {
      const a = Math.min(1, t.life / 0.3);
      const col = t.kind === 'bad' || t.kind === 'alarm' ? PAL.red : t.kind === 'good' ? PAL.green : t.kind === 'listen' ? PAL.cyan : t.kind === 'zone' ? PAL.yellow : PAL.white;
      const w = textWidth(t.text) + 10;
      const y = 36 + i * 14;
      const g = this.app.g;
      g.globalAlpha = a;
      rect(view.W / 2 - w / 2, y, w, 12, 'rgba(10,13,22,0.88)');
      rect(view.W / 2 - w / 2, y, 2, 12, col);
      text(t.text, view.W / 2, y + 4, col, 'center', null);
      g.globalAlpha = 1;
    });
    // the controls strip, first 4 s of the first life
    // (only on the live screen: never under the pause menu, How to play, or a death's frozen frame)
    if (this.stripT > 0 && this.app.screen === this && !this.dying) {
      const g = this.app.g;
      g.globalAlpha = Math.min(1, this.stripT);
      let s = this.app.touch
        ? 'Stick: move   Jump   Fire   Kick   Use pops up at doors'
        : `{move} move  {jump} jump  {fire} fire  {kick} kick  {use} use  {down} crouch/listen`;
      if (promptLine(s, 0, 0, PAL.white, 'left', true) > view.W - 8) s = `{jump} jump  {fire} fire  {kick} kick  {use} use  {down} listen`;
      rect(0, 253, view.W, 17, 'rgba(10,13,22,0.88)');
      promptLine(s, view.W / 2, 259, PAL.white, 'center');
      g.globalAlpha = 1;
    }
  }
}

function heart(x, y, v) {
  // a pixel heart: v = 2 full, 1 half, 0 empty
  const shape = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || (v === 1 && i < 4) ? PAL.red : '#3a2030'); });
}
