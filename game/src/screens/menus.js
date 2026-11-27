// screens/menus.js: title, roof, signal lost, pause, elevator/roof-door
// transitions, Tower Fallen and The Street. All drawn in code over
// backgrounds made of shapes (milestone 2 brings the paintings).
import { text, rect, frame, PAL, view, snapshot, ctx2d, textWidth } from '../render.js';
import { input } from '../input.js';
import { Menu, button, pointer, hit } from '../ui.js';
import { audio } from '../audio.js';
import { HEROES } from '../crew.js';
import { HEIGHT_NAMES } from '../consts.js';
import { drawFloorStrip } from './map.js';
import { cosmetic as cr } from '../rng.js';

// A skyline and the tower, drawn in code.
function skyline(t, { tower = true, dawn = false } = {}) {
  const g = ctx2d();
  const grd = g.createLinearGradient(0, 0, 0, 270);
  grd.addColorStop(0, dawn ? '#3a3a6a' : '#0a0f22'); grd.addColorStop(1, dawn ? '#e08a5a' : '#1a2240');
  g.fillStyle = grd; g.fillRect(0, 0, view.W, 270);
  for (let i = 0; i < 40; i++) rect((i * 97 + 13) % view.W, (i * 53) % 120, 1, 1, dawn ? '#ffd8b0' : '#8a96c0');
  const W = view.W;
  for (let k = 0; k < 18; k++) {
    const bw = 20 + ((k * 37) % 30), bh = 40 + ((k * 71) % 90), bx = ((k * 61) % (W + 40)) - 20;
    rect(bx, 270 - bh, bw, bh, dawn ? '#3a2a40' : '#0e1428');
    for (let j = 0; j < 6; j++) rect(bx + 3 + ((j * 7) % (bw - 6)), 270 - bh + 6 + ((j * 13) % (bh - 10)), 2, 2, (j + k) % 3 ? '#ffd23f' : '#30406a');
  }
  if (tower) {
    const tx = W / 2 - 40;
    rect(tx, 30, 80, 240, '#141a30');
    for (let y = 40; y < 262; y += 8) for (let x = tx + 6; x < tx + 74; x += 10) rect(x, y, 5, 4, (x + y) % 7 === 0 ? '#ff8a2a' : (x * y) % 11 === 0 ? '#7bd84a' : '#1e2644');
    rect(tx + 36, 10, 2, 20, '#3a4060'); rect(tx + 35, 8, 4, 3, Math.floor(t * 2) % 2 ? PAL.red : '#401010');
    // the horde at its foot
    for (let i = 0; i < 46; i++) { const hx = (i * 23 + Math.sin(t + i) * 3) % W, hh = 6 + (i % 4); rect(hx, 270 - hh, 4, hh, i % 5 ? '#2e5a2a' : '#4a8a2a'); rect(hx + 1, 270 - hh - 1, 1, 1, '#ff3a2a'); }
  }
}
function logo(y) {
  text('DOWN WITH', view.W / 2, y, PAL.white, 'center', PAL.ink, 2);
  text('THE DEAD', view.W / 2, y + 20, PAL.orange, 'center', PAL.red, 3);
}

export class TitleScreen {
  constructor(app) {
    this.app = app; this.name = 'title'; this.t = 0; this.started = false;
    const H = app.slot.firstGameDone ? ['short', 'tall', 'sky'] : ['short'];
    this.h = 0;
    const items = [{ label: 'New Game', act: () => app.newGame(H[this.h]) }];
    if (app.slot.firstGameDone) items.push({ label: 'Tower', value: () => HEIGHT_NAMES[{ short: 25, tall: 50, sky: 100 }[H[this.h]]], onSide: (d) => { this.h = (this.h + d + 3) % 3; }, act: () => { this.h = (this.h + 1) % 3; } });
    if (app.tower && !app.tower.fallen && !app.tower.won) items.unshift({ label: 'Continue', act: () => app.toRoof() });
    this.menu = new Menu(items, { x: () => view.W / 2, y: 150, w: 150, h: 16, armAfter: 0.3 });
  }
  update(dt) {
    this.t += dt;
    if (!this.started) {
      if (ACTIONS_ANY() || pointer.up) { this.started = true; audio.start(); input.block(); pointer.up = null; }
      return;
    }
    this.menu.update(dt);
  }
  draw() {
    skyline(this.t);
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.35)');
    logo(54);
    if (!this.started) {
      if (Math.floor(this.t * 2) % 2 === 0) text(this.app.touch ? 'Tap to start' : 'Press any key or button', view.W / 2, 160, PAL.yellow, 'center');
    } else this.menu.draw();
    text('Every death is a map.', view.W / 2, 118, PAL.cyan, 'center');
    text('milestone 1: shapes stand in for the art', view.W / 2, 258, '#5a6488', 'center', null);
  }
}
const ACTIONS_ANY = () => ['confirm', 'jump', 'fire', 'kick', 'use', 'left', 'right', 'up', 'down', 'special', 'back', 'pause'].some((a) => input.pressed(a));

export class RoofScreen {
  constructor(app) {
    this.app = app; this.name = 'roof'; this.t = 0;
    const T = app.tower;
    this.choice = 0; // index into ready crew
    this.landings = [0, ...T.landingsPowered.slice().sort((a, b) => a - b)];
    this.land = this.landings.length - 1; // the deepest preselected
    this.menu = new Menu([
      { label: 'Send next', act: () => this.send() },
      { label: 'Start', value: () => (this.landings[this.land] ? `Elevator to ${this.landings[this.land]}` : 'Roof door'), onSide: (d) => { this.land = (this.land + d + this.landings.length) % this.landings.length; }, act: () => { this.land = (this.land + 1) % this.landings.length; }, disabled: this.landings.length < 2 },
      { label: 'Map', act: () => app.openMap() },
    ], { x: () => view.W - 92, y: 150, w: 160, h: 16, armAfter: 0.3 });
    this.flash = new Set(T.lastSummary ? T.lastSummary.newRooms : []);
  }
  get ready() { return this.app.tower.ready(); }
  send() {
    const c = this.ready[this.choice];
    if (!c) return;
    this.app.sendOut(c.id, this.landings[this.land]);
  }
  update(dt) {
    this.t += dt;
    const nav = input.nav();
    if (this.menu.focus === 0 && (nav === 'left' || nav === 'right')) { const n = this.ready.length; this.choice = (this.choice + (nav === 'left' ? -1 : 1) + n) % n; audio.play('ui'); }
    // tap a crew card to pick them
    if (pointer.up) this.cards().forEach((r, i) => { if (hit(r, pointer.up)) this.choice = i; });
    this.menu.update(dt);
    if (input.pressed('map')) this.app.openMap();
  }
  cards() { return this.ready.map((c, i) => ({ x: 12 + i * 54, y: 210, w: 50, h: 50 })); }
  summaryLine() {
    const s = this.app.tower.lastSummary;
    if (!s) return ['Radio check. Nobody has gone down yet.', 'Pick who goes first and send them.'];
    if (s.alive) return [`${s.name} is back on the roof.`, `${s.rooms} rooms on the box${s.banked ? `, ${s.banked} supplies banked` : ''}.`];
    return [`${s.name}'s black box: ${s.rooms} rooms seen.`, `${s.killer} marked on floor ${s.floor}.${s.banked ? ` ${s.banked} supplies banked.` : ''}`];
  }
  draw() {
    const T = this.app.tower;
    skyline(this.t, { tower: false });
    // the roof deck, the radio mast, the elevator hut
    rect(0, 196, view.W, 74, '#1a1e2a'); rect(0, 196, view.W, 2, '#3a4052');
    rect(view.W - 70, 120, 50, 76, '#22283a'); rect(view.W - 60, 140, 30, 56, '#3a4052'); text('LIFT', view.W - 45, 128, PAL.grey, 'center');
    rect(40, 40, 3, 156, '#3a4052'); for (let k = 0; k < 6; k++) rect(30 + k, 60 + k * 18, 23 - k * 2, 1, '#3a4052'); rect(39, 36, 5, 4, Math.floor(this.t * 2) % 2 ? PAL.red : '#401010');
    // the radio monitor: the death summary, the small map with new rooms flashing
    rect(64, 22, view.W - 190, 118, '#2a2e38'); frame(64, 22, view.W - 190, 118, '#5a606e');
    rect(70, 28, view.W - 202, 106, '#08140e');
    const [l1, l2] = this.summaryLine();
    text(l1, 76, 33, PAL.green); text(l2, 76, 44, PAL.green);
    text(T.deepest ? `Deepest: floor ${T.deepest} of ${T.height}` : `${T.height} floors to the street`, 76, 56, '#4a9a5a');
    const deepest = Math.max(1, T.deepest);
    const top = Math.max(1, Math.min(T.height - 4, deepest - 3));
    for (let i = 0; i < 5 && top + i <= T.height; i++) {
      const n = top + i;
      text(String(n), 84, 70 + i * 13, '#4a9a5a', 'right');
      drawFloorStrip(this.app, n, 88, 70 + i * 13, view.W - 226, 9, { flash: this.flash, t: this.t, small: true });
    }
    // the crew strip
    text('CREW', 12, 202, PAL.grey);
    const rd = this.ready;
    this.cards().forEach((r, i) => {
      const c = rd[i];
      const d = HEROES[c.hero];
      const sel = i === this.choice;
      rect(r.x, r.y, r.w, r.h, sel ? 'rgba(255,138,42,0.3)' : 'rgba(18,26,46,0.9)'); frame(r.x, r.y, r.w, r.h, sel ? PAL.yellow : '#3a4258');
      rect(r.x + 19, r.y + 6, 12, 20, d.color); rect(r.x + 21, r.y + 2, 8, 7, d.skin); rect(r.x + 21, r.y + 2, 8, 2, d.hair);
      text(c.name, r.x + r.w / 2, r.y + 29, PAL.white, 'center');
      text(`${c.hearts / 2} hearts`, r.x + r.w / 2, r.y + 37, PAL.red, 'center');
    });
    const dead = T.crew.filter((c) => c.status === 'dead');
    dead.forEach((c, i) => { const x = 12 + (rd.length + i) * 54; rect(x, 212, 50, 46, 'rgba(10,10,14,0.8)'); frame(x, 212, 50, 46, '#2a2030'); text(c.name, x + 25, 228, '#5a5060', 'center'); text('lost', x + 25, 238, '#5a5060', 'center'); });
    const c = rd[this.choice];
    if (c) { text(`Next: ${c.name}`, view.W - 172, 126, PAL.yellow, 'left'); text(`"${HEROES[c.hero].lines.out}"`, view.W - 172, 137, PAL.white, 'left'); }
    this.menu.draw();
    text(`${this.app.slot.supplies + T.stats.banked} supplies banked`, view.W - 12, 8, PAL.green, 'right');
  }
}

// Signal Lost: the last frame frozen under static, the killer named.
export class SignalLostScreen {
  constructor(app, summary, frozen) {
    this.app = app; this.name = 'signalLost'; this.t = 0; this.s = summary; this.frozen = frozen;
    audio.play('static', { dur: 2 });
  }
  update(dt) {
    this.t += dt;
    if (this.t >= 2 || (this.t >= 0.5 && ['confirm', 'jump', 'fire', 'kick', 'use', 'back'].some((a) => input.pressed(a))) || (this.t >= 0.5 && pointer.up)) this.app.afterSignalLost(this.s);
  }
  draw() {
    const g = ctx2d();
    g.drawImage(this.frozen, 0, 0);
    rect(0, 0, view.W, 270, 'rgba(10,13,22,0.45)');
    for (let i = 0; i < 900; i++) rect(cr.int(0, view.W), cr.int(0, 270), cr.int(1, 3), 1, cr.chance(0.5) ? 'rgba(200,210,230,0.5)' : 'rgba(20,26,46,0.6)');
    for (let y = (this.t * 60) % 4; y < 270; y += 4) rect(0, y, view.W, 1, 'rgba(0,0,0,0.25)');
    rect(view.W / 2 - 110, 100, 220, 56, 'rgba(10,13,22,0.88)'); frame(view.W / 2 - 110, 100, 220, 56, PAL.red);
    text(this.s.overload ? 'FULL SCAN SENT' : 'SIGNAL LOST', view.W / 2, 108, this.s.overload ? PAL.cyan : PAL.red, 'center', PAL.ink, 2);
    text(this.s.overload ? `${this.s.name} went out swinging` : `${this.s.name}: ${this.s.killer}`, view.W / 2, 132, PAL.white, 'center');
    text(`${this.s.rooms} rooms sent home`, view.W / 2, 143, PAL.green, 'center');
  }
}

export class PauseScreen {
  constructor(app) {
    this.app = app; this.name = 'pause'; this.under = app.play;
    const canOverload = !app.play.floor.inLanding(app.play.floor.hero.x) && !app.play.floor.hero.dead;
    this.menu = new Menu([
      { label: 'Resume', act: () => app.resume() },
      { label: 'Map', act: () => app.openMap(true) },
      { label: `Mute: ${audio.muted ? 'on' : 'off'}`, act: () => { audio.toggleMute(); this.menu.items[2].label = `Mute: ${audio.muted ? 'on' : 'off'}`; } },
      { label: 'Overload (hold)', hold: 1.5, disabled: !canOverload, act: () => { app.resume(); app.play.floor.overload(); } },
      { label: 'Quit to title', act: () => app.toTitle() },
    ], { x: () => view.W / 2, y: 92, w: 160, h: 16, armAfter: 0.15 });
  }
  update(dt) {
    if (input.pressed('pause') || input.pressed('back')) { this.app.resume(); return; }
    this.menu.update(dt);
  }
  draw() {
    this.under.draw();
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.7)');
    text('PAUSED', view.W / 2, 56, PAL.orange, 'center', PAL.ink, 2);
    if (this.app.padLost) text('Controller disconnected', view.W / 2, 76, PAL.red, 'center');
    this.menu.draw();
    text('Overload: hold to blow the black box (a full scan, then a blast)', view.W / 2, 200, PAL.grey, 'center');
  }
}

// The elevator ride (1.5 s, floors ticking) or the walk out of the roof door.
export class RideScreen {
  constructor(app, from, to, then) {
    this.app = app; this.name = 'elevator'; this.t = 0; this.from = from; this.to = to; this.then = then; this.dur = to || from ? 1.5 : 0.9;
    audio.play(to || from ? 'ding' : 'step');
  }
  update(dt) {
    this.t += dt;
    if (this.t >= this.dur || (this.t > 0.2 && (['confirm', 'jump', 'use'].some((a) => input.pressed(a)) || pointer.up))) { input.block(); this.then(); }
  }
  draw() {
    rect(0, 0, view.W, 270, '#0a0d16');
    const k = Math.min(1, this.t / this.dur);
    if (this.to || this.from) {
      // shaft walls scrolling past
      const dir = this.to > this.from ? 1 : -1;
      for (let y = -40; y < 300; y += 40) { const yy = (y + this.t * 400 * dir) % 320; rect(view.W / 2 - 90, yy, 180, 3, '#2a2e38'); }
      rect(view.W / 2 - 60, 60, 120, 150, '#5a606a'); rect(view.W / 2 - 56, 64, 112, 142, '#3a3e46'); frame(view.W / 2 - 60, 60, 120, 150, '#8a8f9c');
      const fl = Math.round(this.from + (this.to - this.from) * k);
      rect(view.W / 2 - 20, 70, 40, 16, '#08140e'); text(fl === 0 ? 'ROOF' : String(fl), view.W / 2, 74, PAL.orange, 'center');
    } else {
      rect(0, 160, view.W, 110, '#1a1a22');
      rect(view.W / 2 - 20, 100, 40, 60, '#2a2228'); rect(view.W / 2 - 18, 102, 36 * (1 - k * 0.7), 58, '#6a4428');
      text('Roof door: stairs down to floor 1', view.W / 2, 180, PAL.grey, 'center');
    }
  }
}

export class EndScreen {
  constructor(app, won) {
    this.app = app; this.name = won ? 'street' : 'fallen'; this.won = won; this.t = 0;
    this.menu = new Menu([{ label: 'New tower', act: () => app.toTitle() }], { x: () => view.W / 2, y: 214, w: 140, h: 16, armAfter: 1 });
  }
  update(dt) { this.t += dt; this.menu.update(dt); }
  draw() {
    const T = this.app.tower;
    if (this.won) {
      skyline(this.t, { tower: false, dawn: true });
      rect(0, 200, view.W, 70, '#3a3036');
      T.alive().forEach((c, i) => { const d = HEROES[c.hero]; const x = view.W / 2 - 60 + i * 30 + this.t * 8; rect(x, 178, 10, 22, d.color); rect(x + 2, 172, 7, 7, d.skin); rect(x + 2, 172, 7, 2, d.hair); });
      text('THE STREET', view.W / 2, 40, PAL.yellow, 'center', PAL.red, 3);
    } else {
      skyline(this.t, { tower: false });
      rect(0, 0, view.W, 270, 'rgba(5,7,12,0.6)');
      for (let i = 0; i < 300; i++) rect(cr.int(0, view.W), cr.int(0, 270), 2, 1, 'rgba(200,210,230,0.25)');
      text('TOWER FALLEN', view.W / 2, 40, PAL.red, 'center', PAL.ink, 3);
    }
    const rows = [
      ['Deepest floor', `${T.deepest} / ${T.height}`], ['Zombies killed', T.stats.kills], ['Rescues', T.stats.rescues],
      ['Supplies banked', T.stats.banked + (this.won ? 50 : 0)], ['Time', fmt(T.stats.timeMs)], ['Lives', T.lifeNo],
    ];
    rows.forEach(([a, b], i) => { text(a, view.W / 2 - 80, 76 + i * 13, PAL.grey); text(String(b), view.W / 2 + 80, 76 + i * 13, PAL.white, 'right'); });
    this.menu.draw();
  }
}
const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
