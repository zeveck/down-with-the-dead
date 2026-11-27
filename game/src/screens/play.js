// screens/play.js: a survivor out on a floor. Owns the live Floor, the
// camera, the effects, the HUD, and what happens on stairs, shafts, landings,
// death and the street doors.
import { Floor } from '../floor.js';
import { Fx } from '../fx.js';
import { soundEvents, audio } from '../audio.js';
import { input } from '../input.js';
import { HEROES } from '../crew.js';
import {
  drawFloor, drawSlice, drawSlab, drawHero, drawZombie, text, rect, frame, ring, PAL, view, FLOOR_Y, textWidth, snapshot,
} from '../render.js';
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
    });
    this.fx.reset();
    this.cam.x = Math.max(-20, Math.min(FLOOR_W - view.W + 20, x - view.W / 2));
    if (reward) this.toast(`New floor: +${reward} supplies`, 'good');
    const z = zoneOf(n, T.height);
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

    this.fx.consume(f.events, f);
    soundEvents(f.events, f);
    if (f.hero.overloadT > 0 && Math.floor(f.hero.overloadT * 10) !== Math.floor((f.hero.overloadT - dt) * 10)) audio.play('whine', { p: f.hero.overloadT / 1.5 });
    if (f.hero.walkT > 0 && Math.floor(f.hero.walkT * 4) !== Math.floor((f.hero.walkT - dt * 1) * 4) && f.hero.onGround) audio.play('step');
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
    if (awake) audio.play('groan', { muffled: true, f: 70 + Math.random() * 40, vol: 0.7 });
  }

  handle(req) {
    const f = this.floor, T = this.tower;
    f.request = null;
    const crew = T.crewById(T.out.crewId);
    const n = f.n;
    switch (req.t) {
      case 'supplies': T.out.supplies += req.amount; this.toast(`+${req.amount} supplies`, 'good'); break;
      case 'heal': { const max = HEROES[crew.hero].hearts * 2; crew.hearts = Math.min(max, crew.hearts + req.amount); this.toast('+1 heart', 'good'); break; }
      case 'down': this.go(() => { this.leaveFloor(); this.enterFloor(n + 1, 'stairs', null); }); break;
      case 'up': this.go(() => { this.leaveFloor(); this.enterFloor(n - 1, 'up', null); }); break;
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
        audio.play('ding');
        this.app.save?.();
        break;
      }
      case 'death': this.die(req.killer, req.overload); break;
      case 'win': this.go(() => { this.leaveFloor(); this.app.win(); }, 0.3); break;
    }
  }

  go(fn, mid = 0.22) { this.trans = { t: 0, mid, go: fn, done: false }; input.block(); }

  die(killer, overload = false) {
    // let the death effects play a beat, then freeze the last frame
    this.dying = { t: 0, killer, overload };
    input.setUse(null);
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
    this.app.signalLost(sum);
  }

  // ------------------------------------------------------------ draw
  draw() {
    const f = this.floor, T = this.tower;
    const off = this.fx.camOffset();
    const cam = { x: Math.round(this.cam.x - off.x) };
    const oy = FLOOR_Y + off.y;
    rect(0, 0, view.W, 270, '#070910');
    // floors above and below, dimly, with what the map knows
    drawSlice(T.fd(f.n - 1), T.map[f.n - 1], cam, oy - FLOOR_PITCH);
    drawSlab(oy - 6);
    drawSlice(T.fd(f.n + 1), T.map[f.n + 1], cam, oy + FLOOR_PITCH);
    drawSlab(oy + ROOM_H);
    drawSlice(T.fd(f.n + 2), T.map[f.n + 2], cam, oy + FLOOR_PITCH * 2);
    drawSlab(oy + ROOM_H + FLOOR_PITCH);
    drawFloor(f, { x: cam.x }, this.fx, { signText: (s) => this.app.signText(s) });
    // zombies (only in lit rooms)
    for (const z of f.zombies) {
      const r = f.rooms[f.roomAt(z.x)];
      if (r.fade <= 0.02) continue;
      if (r.peel > 0 && r.peel < 1) { const fr = f.fd.rooms[r.i]; const front = r.peelDir > 0 ? fr.x0 + fr.w * r.peel : fr.x1 - fr.w * r.peel; if ((z.x - front) * r.peelDir > 0) continue; }
      drawZombie(z, cam, oy, f.t, HEROES);
    }
    for (const b of f.bullets) {
      const X = Math.round(b.x - cam.x), Y = Math.round(oy + b.y);
      rect(X - (b.vx > 0 ? 3 : 0), Y, 3, 1, b.from === 'turret' ? PAL.red : PAL.yellow);
    }
    drawHero(f.hero, cam, oy, f.t);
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
      const key = this.app.keyName('use');
      const s = `${key}: ${ut.label}`;
      const w = textWidth(s) + 8;
      rect(X - w / 2, top - 20, w, 11, 'rgba(10,13,22,0.85)');
      frame(X - w / 2, top - 20, w, 11, ut.label.includes('fatal') ? PAL.red : PAL.orange);
      text(s, X, top - 17, ut.label.includes('fatal') ? PAL.red : PAL.white, 'center', null);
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
    rect(4, 4, 14, 14, def.color); rect(7, 6, 8, 8, def.skin); rect(7, 6, 8, 3, def.hair); frame(4, 4, 14, 14, PAL.ink);
    text(crew.name || def.name, 22, 5, PAL.white);
    const max = def.hearts * 2;
    for (let i = 0; i < max / 2; i++) {
      const v = Math.max(0, Math.min(2, (crew.hearts || 0) - i * 2));
      heart(22 + i * 10, 14, v);
    }
    const cdFrac = f.hero.specialCd > 0 ? 1 - f.hero.specialCd / def.specialCd : 1;
    rect(22 + (max / 2) * 10 + 4, 15, 22, 5, '#1a1e2a');
    rect(22 + (max / 2) * 10 + 4, 15, Math.round(22 * cdFrac), 5, cdFrac >= 1 ? PAL.cyan : '#3a6a7a');
    text(def.special.toUpperCase(), 22 + (max / 2) * 10 + 30, 14, cdFrac >= 1 ? PAL.cyan : PAL.grey);
    // top-right: floor, supplies (pause/map buttons are HTML on touch)
    const right = view.W - (this.app.touch ? 96 : 6); // clear of the HTML Map and Pause buttons
    text(`Floor ${f.n} / ${T.height}`, right, 5, PAL.white, 'right');
    text(`${T.out ? T.out.supplies : 0} supplies`, right, 15, PAL.green, 'right');
    if (f.isClear()) text('CLEAR: sprint', right, 25, PAL.green, 'right');
    // toasts, stacked, under the top bar
    this.toasts.forEach((t, i) => {
      const a = Math.min(1, t.life / 0.3);
      const col = t.kind === 'bad' || t.kind === 'alarm' ? PAL.red : t.kind === 'good' ? PAL.green : t.kind === 'listen' ? PAL.cyan : t.kind === 'zone' ? PAL.yellow : PAL.white;
      const w = textWidth(t.text) + 10;
      const y = 32 + i * 13;
      const g = this.app.g;
      g.globalAlpha = a;
      rect(view.W / 2 - w / 2, y, w, 12, 'rgba(10,13,22,0.85)');
      text(t.text, view.W / 2, y + 2, col, 'center', null);
      g.globalAlpha = 1;
    });
    // the controls strip, first 4 s of the first life
    if (this.stripT > 0) {
      const g = this.app.g;
      g.globalAlpha = Math.min(1, this.stripT);
      const k = (n) => this.app.keyName(n);
      let s = this.app.touch
        ? 'Stick: move   Jump   Fire   Kick   Use pops up at doors'
        : `${k('move')}: move  ${k('jump')}: jump  ${k('fire')}: fire  ${k('kick')}: kick  ${k('use')}: use  ${k('down')}: crouch/listen`;
      if (textWidth(s) > view.W - 8) s = `${k('jump')}: jump  ${k('fire')}: fire  ${k('kick')}: kick  ${k('use')}: use  ${k('down')}: listen`;
      rect(0, 256, view.W, 14, 'rgba(10,13,22,0.85)');
      text(s, view.W / 2, 259, PAL.white, 'center', null);
      g.globalAlpha = 1;
    }
  }
}

function heart(x, y, v) {
  // a pixel heart: v = 2 full, 1 half, 0 empty
  const shape = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || (v === 1 && i < 4) ? PAL.red : '#3a2030'); });
}
