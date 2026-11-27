// screens/menus.js: title, roof, signal lost, pause, elevator/roof-door
// transitions, Tower Fallen and The Street. All drawn in code over
// backgrounds made of shapes (milestone 2 brings the paintings).
import { text, rect, frame, PAL, view, snapshot, ctx2d, textWidth, img, wrap, disc } from '../render.js';
import { input } from '../input.js';
import { Menu, button, pointer, hit, drawPanel, promptLine, buttonsShownPush } from '../ui.js';
import { affordable } from '../workshop.js';
import { bg, ui as uiArt, tile } from '../assets.js';
import { drawFrame, portrait, anim, frameAt } from '../sprites.js';
import { drawHeroPose } from '../world.js';
import { audio } from '../audio.js';
import { HEROES } from '../crew.js';
import { HEIGHT_NAMES } from '../consts.js';
import { drawFloorStrip } from './map.js';
import { cosmetic as cr } from '../rng.js';

// Paintings are 600x270 with the important part in the centre 480.
export function painting(id, dim = 0) {
  const i = bg(id);
  const ox = Math.round((view.W - 600) / 2);
  if (i) img(i, ox, 0); else rect(0, 0, view.W, 270, PAL.navy);
  if (dim) rect(0, 0, view.W, 270, `rgba(5,7,12,${dim})`);
  return ox;
}
// The logo, drawn in code with the bundled font: a hard 80s drop shadow.
export function logo(y, t = 0) {
  const cx = view.W / 2;
  text('DOWN WITH', cx, y, PAL.white, 'center', PAL.ink, 2);
  const s = 'THE DEAD';
  // thick outline, then a red drop, then the orange face with a yellow top
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [3, 3], [4, 4]]) text(s, cx + dx, y + 16 + dy, dx > 2 ? PAL.red : PAL.ink, 'center', null, 4);
  text(s, cx, y + 16, PAL.orange, 'center', null, 4);
  const g = ctx2d();
  g.save(); g.beginPath(); g.rect(0, y + 16, view.W, 8); g.clip(); text(s, cx, y + 16, PAL.yellow, 'center', null, 4); g.restore();
  // a glint that sweeps across now and then
  const k = (t % 4) / 0.6;
  if (k < 1) { const w = textWidth(s, 4, true); const gx = cx - w / 2 + k * w; g.save(); g.beginPath(); g.rect(gx, y + 14, 3, 24); g.clip(); text(s, cx, y + 16, PAL.white, 'center', null, 4); g.restore(); }
}
// CRT text box (radio screen)
function crt(x, y, w, h, t) {
  drawPanel(x - 6, y - 6, w + 12, h + 12);
  rect(x, y, w, h, '#06120c');
  for (let yy = y + ((t * 20) | 0) % 3; yy < y + h; yy += 3) rect(x, yy, w, 1, 'rgba(0,0,0,0.35)');
}
function staticNoise(x, y, w, h, n, a = 0.5) {
  for (let i = 0; i < n; i++) rect(x + cr.int(0, w - 1), y + cr.int(0, h - 1), cr.int(1, 3), 1, cr.chance(0.5) ? `rgba(200,210,230,${a})` : `rgba(20,26,46,${a + 0.1})`);
}
const ACTIONS_ANY = () => ['confirm', 'jump', 'fire', 'kick', 'use', 'left', 'right', 'up', 'down', 'special', 'back', 'pause'].some((a) => input.pressed(a));

export class TitleScreen {
  constructor(app) {
    this.app = app; this.name = 'title'; this.t = 0; this.started = false;
    const last = app.saves.last();
    const sm = last ? app.saves.list().find((r) => r.id === last)?.summary : null;
    const items = [];
    if (last) items.push({ label: sm?.inTower ? `Continue: ${sm.height}, floor ${Math.max(1, sm.deepest)}` : 'Continue', act: () => app.resumeSlot(last) });
    // a first visit (nothing saved): New Game leads, and Load (three empty slots) isn't offered
    const any = app.saves.list().some((r) => !r.empty);
    if (any) items.push({ label: 'Load', act: () => app.open('load') });
    items.push({ label: 'New Game', act: () => app.newGame() });
    items.push({ label: 'Sound Check', act: () => app.open('soundCheck') });
    items.push({ label: 'Settings', act: () => app.open('settings') });
    this.menu = new Menu(items, { x: () => view.W / 2, y: 136, w: 176, h: 16, gap: 4, armAfter: 0.3, touch: { cols: 2, w: 150, y: items.length > 4 ? 110 : 128, wide: ['Continue', ...(items.filter((i) => !i.label.startsWith('Continue')).length % 2 ? ['New Game'] : [])] } });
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
    const ox = painting('title');
    // the horde at the tower's foot shuffles (sprites over the painting)
    const T = this.t;
    for (let i = 0; i < 14; i++) {
      const kind = i % 7 === 3 ? 'runner' : i % 9 === 5 ? 'bloater' : 'shambler';
      const dir = i % 2 ? 1 : -1;
      const x = ox + ((i * 47 + T * (6 + (i % 4) * 2) * dir) % 640 + 640) % 640 - 20;
      drawFrame(kind, 'walk', frameAt(anim(kind, 'walk'), T * 0.8 + i * 0.37), x, 272 + (i % 3), dir, { variant: i % 5 === 0 ? 'party1' : 'base' });
    }
    // the mast light on the tower blinks
    if (Math.floor(T * 1.5) % 2) rect(ox + 340, 6, 3, 3, '#ff3a2a');
    const g = ctx2d();
    g.fillStyle = 'rgba(5,7,12,0.55)'; g.fillRect(0, 0, view.W, 70);
    g.fillStyle = 'rgba(5,7,12,0.3)'; g.fillRect(0, 70, view.W, 10);
    logo(14, T);
    text('Every death is a map.', view.W / 2, 66, PAL.cyan, 'center');
    if (!this.started) {
      const s = this.app.touch ? 'Tap to start' : 'Press any key or button';
      if (!this.app.touch && input.padConnected === false) { /* browsers reveal a controller only after a press */ }
      const w = textWidth(s) + 16;
      rect(view.W / 2 - w / 2, 154, w, 13, 'rgba(10,13,22,0.85)');
      // a pulse, not a blink: the plate is never empty
      text(s, view.W / 2, 158, Math.floor(T * 2) % 2 === 0 ? PAL.yellow : PAL.orange, 'center');
    } else this.menu.draw();
    // the credit, as on the Credits screen; the short second line sits between
    // the corner links (gallery, GitHub: HTML over the canvas, in index.html)
    [['Game idea by Derek Z, with contributions from Dennis C, Sera G and Rich C', 248], ['Made with gamegen and Claude', 259]].forEach(([s, y]) => {
      const w = textWidth(s) + 10; rect(view.W / 2 - w / 2, y - 3, w, 10, 'rgba(10,13,22,0.8)'); text(s, view.W / 2, y, '#9aa0b8', 'center', null);
    });
  }

}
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
      { label: 'Crew card', act: () => this.card() },
      { label: 'Workshop', act: () => app.open('workshop') },
      { label: 'Map', act: () => app.openMap() },
      { label: 'Tower stats', act: () => { this.stats = true; input.block(); } },
      { label: 'Save and quit', act: () => app.saveAndQuit() },
    ], { x: () => view.W - 90, y: 112, w: 160, h: 17, gap: 2, armAfter: 0.3, touch: { cols: 2, w: 84, x: () => view.W - 92, y: 22, gap: 4, wide: ['Send next', 'Start', 'Save and quit'] } });
    this.flash = new Set(T.lastSummary ? T.lastSummary.newRooms : []);
  }
  get ready() { return this.app.tower.ready(); }
  card() { const c = this.ready[this.choice]; if (c) this.app.open('crewCard', { crewId: c.id }); }
  send() {
    const c = this.ready[this.choice];
    if (!c) return;
    this.app.sendOut(c.id, this.landings[this.land]);
  }
  update(dt) {
    this.t += dt;
    if (this.stats) { if (['confirm', 'back', 'pause', 'jump', 'kick'].some((a) => input.pressed(a)) || pointer.up) { this.stats = false; input.block(); pointer.up = null; } return; }
    const nav = input.nav();
    if (this.menu.focus === 0 && (nav === 'left' || nav === 'right')) { const n = this.ready.length; this.choice = (this.choice + (nav === 'left' ? -1 : 1) + n) % n; audio.play('ui'); }
    // tap a crew card to pick them
    if (pointer.up) this.cards().forEach((r, i) => { if (hit(r, pointer.up)) { if (this.choice === i) { this.card(); pointer.up = null; } else { this.choice = i; audio.play('ui'); } } });
    if (!pointer.up && pointer.down) this.cards().forEach((r) => { if (hit(r, pointer.down)) pointer.down = null; });
    this.menu.update(dt);
    if (input.pressed('map')) this.app.openMap();
  }
  cards() { return this.ready.map((c, i) => ({ x: 12 + i * 56, y: 212, w: 50, h: 48 })); }
  // fun pass: the roof is alive. Searchlights sweep the sky, a helicopter crosses now
  // and then, the mast beacon pulses, the fire across the street throws embers and the
  // door lamp buzzes. All cosmetic (the clock and the cosmetic stream).
  atmosphere(ox) {
    const g = ctx2d(), t = this.t;
    // searchlights from the city, slow and pale
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [bx, sp, ph] of [[ox + 236, 0.23, 0], [ox + 486, 0.17, 2.1], [ox + 140, 0.13, 4]]) {
      const a = -Math.PI / 2 + Math.sin(t * sp + ph) * 0.55, len = 260;
      const ex = bx + Math.cos(a) * len, ey = 150 + Math.sin(a) * len, wv = 16;
      const gr = g.createLinearGradient(bx, 150, ex, ey);
      gr.addColorStop(0, 'rgba(190,210,255,0.16)'); gr.addColorStop(1, 'rgba(190,210,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(bx - 2, 150); g.lineTo(ex - Math.sin(a) * wv, ey + Math.cos(a) * wv); g.lineTo(ex + Math.sin(a) * wv, ey - Math.cos(a) * wv); g.lineTo(bx + 2, 150); g.fill();
    }
    // the mast beacon and the fire's glow
    const pulse = (Math.sin(t * 3) + 1) / 2;
    disc(ox + 353, 30, 7 + Math.round(pulse * 3), `rgba(255,60,40,${(0.12 + pulse * 0.18).toFixed(2)})`);
    const fl = 0.5 + 0.5 * Math.sin(t * 13) * Math.sin(t * 7.3);
    disc(ox + 397, 160, 12 + Math.round(fl * 3), `rgba(255,138,42,${(0.08 + fl * 0.08).toFixed(2)})`);
    g.restore();
    // the door lamp buzzes now and then
    if (Math.sin(t * 1.7) > 0.96 && Math.floor(t * 30) % 2) rect(ox + 60, 100, 70, 60, 'rgba(5,7,12,0.25)');
    // a helicopter crossing every ~16 s, its own light sweeping the rooftops
    const cyc = 16, k = (t % cyc) / 7;
    if (k <= 1) {
      const dir = Math.floor(t / cyc) % 2 ? -1 : 1;
      const hx = Math.round(dir > 0 ? ox - 30 + k * 660 : ox + 630 - k * 660), hy = Math.round(46 + Math.sin(k * 6) * 4);
      g.save(); g.globalCompositeOperation = 'lighter';
      const la = Math.PI / 2 + Math.sin(t * 1.3) * 0.35;
      g.fillStyle = 'rgba(255,240,200,0.10)';
      g.beginPath(); g.moveTo(hx, hy + 3); g.lineTo(hx + Math.cos(la) * 200 - 22, hy + Math.sin(la) * 200); g.lineTo(hx + Math.cos(la) * 200 + 22, hy + Math.sin(la) * 200); g.fill();
      g.restore();
      // a little pixel silhouette: body, tail, skids, a blurring rotor
      const c = '#0a0d16', f = dir;
      rect(hx - 6, hy - 2, 12, 5, c); rect(hx - 4 * f - (f > 0 ? 14 : 0), hy - 1, 14, 2, c); rect(hx - 18 * f - (f > 0 ? 2 : 0), hy - 4, 2, 5, c);
      rect(hx - 6, hy + 4, 12, 1, c); rect(hx - 4, hy + 3, 1, 1, c); rect(hx + 3, hy + 3, 1, 1, c);
      const rw = Math.floor(t * 40) % 2 ? 26 : 18; rect(hx - rw / 2, hy - 4, rw, 1, 'rgba(10,13,22,0.8)');
      if (Math.floor(t * 3) % 2) rect(hx - 18 * f, hy - 5, 1, 1, PAL.red); else rect(hx + 5 * f, hy + 1, 1, 1, PAL.white);
    }
    // embers rising off the fire, drifting on the wind
    this.embers = this.embers || [];
    if (cr.chance(0.35)) this.embers.push({ x: ox + 392 + cr.range(-6, 6), y: 158, vx: cr.range(4, 16), vy: cr.range(-26, -12), life: cr.range(1.5, 3), max: 3 });
    const dt = 1 / 60;
    for (const e of this.embers) { e.x += e.vx * dt + Math.sin(t * 2 + e.y * 0.1) * 0.15; e.y += e.vy * dt; e.life -= dt; }
    this.embers = this.embers.filter((e) => e.life > 0);
    for (const e of this.embers) rect(e.x, e.y, 1, 1, e.life > 1.6 ? PAL.yellow : e.life > 0.8 ? PAL.orange : '#a8222c');
  }
  summaryLine() {
    const s = this.app.tower.lastSummary;
    if (!s) return ['Radio check. Nobody has gone down yet.', 'Pick who goes first and send them.'];
    if (s.alive) return [`${s.name} is back on the roof.`, `${s.rooms} ${s.rooms === 1 ? 'room' : 'rooms'} on the box${s.banked ? `, ${s.banked} supplies banked` : ''}.`];
    return [`${s.name}'s black box: ${s.rooms} ${s.rooms === 1 ? 'room' : 'rooms'} seen.`, `${s.killer} marked on floor ${s.floor}.${s.banked ? ` ${s.banked} supplies banked.` : ''}`];
  }
  draw() {
    const T = this.app.tower;
    const ox = painting('roof-hub');
    this.atmosphere(ox);
    // the crew who are left, standing round the radio
    const rd = this.ready;
    rd.forEach((c, i) => {
      const n = rd.length;
      const x = ox + 300 + (i - (n - 1) / 2) * 26 + (i % 2 ? 4 : -4);
      const sel = i === this.choice;
      const face = x < ox + 300 ? 1 : -1;
      drawHeroPose(c.hero, sel ? 'victory' : 'idle', x, 214 + (i % 2), sel ? -1 : face, this.t + i * 0.4);
      if (sel) { const by = 178 + Math.round(Math.sin(this.t * 5) * 2); rect(x - 2, by, 5, 1, PAL.yellow); rect(x - 1, by + 1, 3, 1, PAL.yellow); rect(x, by + 2, 1, 1, PAL.yellow); }
    });
    // the radio screen: the death summary, the small map with new rooms flashing
    const mw = Math.min(280, view.W - 200);
    crt(12, 12, mw, 104, this.t);
    const [l1, l2] = this.summaryLine();
    let y = 17;
    for (const ln of [...wrap(l1, mw - 12), ...wrap(l2, mw - 12)].slice(0, 3)) { text(ln, 18, y, PAL.green); y += 9; }
    text(T.deepest ? `Deepest: floor ${T.deepest} / ${T.height}` : `${T.height} floors to the street`, 18, y + 1, '#4a9a5a');
    const deepest = Math.max(1, T.deepest);
    const top = Math.max(1, Math.min(T.height - 4, deepest - 3));
    for (let i = 0; i < 5 && top + i <= T.height; i++) {
      const n = top + i;
      text(String(n), 30, 55 + i * 12, '#4a9a5a', 'right');
      drawFloorStrip(this.app, n, 34, 54 + i * 12, mw - 28, 8, { flash: this.flash, t: this.t, small: true });
    }
    // the crew strip (portraits)
    const rdy = this.ready;
    this.cards().forEach((r, i) => {
      const c = rdy[i];
      const sel = i === this.choice;
      drawPanel(r.x - 2, r.y - 2, r.w + 4, r.h + 4, sel ? 1 : 0.85);
      if (sel) frame(r.x - 2, r.y - 2, r.w + 4, r.h + 4, PAL.yellow);
      const pi = portrait(c.hero);
      if (pi) img(pi, r.x + 2, r.y + 2, { sx: 12, sy: 4, sw: 46, sh: 32 });
      rect(r.x + 1, r.y + 33, r.w - 2, 18, 'rgba(10,13,22,0.85)');
      text(c.name, r.x + r.w / 2, r.y + 36, sel ? PAL.yellow : PAL.white, 'center');
      for (let k = 0; k < Math.ceil(c.hearts / 2); k++) heartIcon(r.x + r.w / 2 - Math.ceil(c.hearts / 2) * 4 + k * 8, r.y + 44, c.hearts - k * 2 >= 2 ? 2 : 1);
    });
    const dead = T.crew.filter((c) => c.status === 'dead');
    dead.forEach((c, i) => {
      const x = 12 + (rdy.length + i) * 56, y = 212;
      drawPanel(x - 2, y - 2, 54, 52, 0.6);
      const pi = portrait(c.hero);
      if (pi) { const g = ctx2d(); g.globalAlpha = 0.35; img(pi, x + 2, y + 2, { sx: 12, sy: 4, sw: 46, sh: 32 }); g.globalAlpha = 1; }
      rect(x + 4, y + 18, 42, 1, PAL.red);
      text(c.name, x + 25, y + 30, '#8a7080', 'center'); text('LOST', x + 25, y + 39, PAL.red, 'center');
    });
    const c = rd[this.choice];
    const rx = view.W - 176;
    if (c) {
      const out = HEROES[c.hero]?.lines?.out || '';
      const lines = wrap(`"${out}"`, 168).slice(0, 2);
      // on touch the menu fills the right side, so the line sits under it
      const ny = this.menu.grid ? 266 - (14 + lines.length * 9) : 74;
      rect(rx - 4, ny, 176, 14 + lines.length * 9, 'rgba(10,13,22,0.8)');
      text(`Next: ${c.name}${c.weapon === 'alt' ? ' (alt weapon)' : ''}`, rx, ny + 4, PAL.yellow, 'left');
      lines.forEach((ln, i) => text(ln, rx, ny + 14 + i * 9, PAL.white, 'left'));
    }
    this.menu.draw();
    // a badge on Workshop when something's affordable
    if (affordable(this.app.slot)) { const r = this.menu.rects()[3]; rect(r.x + r.w - 7, r.y - 2, 8, 8, PAL.ink); rect(r.x + r.w - 6, r.y - 1, 6, 6, PAL.green); rect(r.x + r.w - 4, r.y, 2, 4, PAL.ink); rect(r.x + r.w - 5, r.y + 1, 4, 2, PAL.ink); }
    if (this.stats) this.drawStats();
    const sup = `${this.app.wallet()} supplies banked`;
    rect(view.W - textWidth(sup) - 18, 4, textWidth(sup) + 12, 12, 'rgba(10,13,22,0.8)');
    text(sup, view.W - 12, 7, PAL.green, 'right');
  }

}

RoofScreen.prototype.drawStats = function () {
  const T = this.app.tower;
  rect(0, 0, view.W, 270, 'rgba(5,7,12,0.6)');
  const w = 220, x = Math.round(view.W / 2 - w / 2), y = 50;
  drawPanel(x, y, w, 150);
  text('TOWER STATS', view.W / 2, y + 10, PAL.orange, 'center', PAL.ink, 2);
  const rows = [['Tower', `${HEIGHT_NAMES[T.height] || T.height} (${T.height} floors)`], ['Deepest floor', `${T.deepest} / ${T.height}`], ['Landings powered', `${T.landingsPowered.length}`], ['Lives used', `${T.lifeNo}`], ['Crew left', `${T.alive().length} of ${T.crew.length}`], ['Zombies killed', `${T.stats.kills}`], ['Supplies banked', `${T.stats.banked}`], ['Time', fmt(T.stats.timeMs)]];
  rows.forEach(([a, b], i) => { text(a, x + 14, y + 32 + i * 12, PAL.grey); text(b, x + w - 14, y + 32 + i * 12, PAL.white, 'right'); });
  promptLine(this.app.touch ? 'Tap to close' : '{back} or tap to close', view.W / 2, y + 136, PAL.grey, 'center');
  buttonsShownPush('Close', x, y, w, 150);
};

// Signal Lost: the last frame frozen under static, the killer named.
export class SignalLostScreen {
  constructor(app, summary, frozen) {
    this.app = app; this.name = 'signalLost'; this.t = 0; this.s = summary; this.frozen = frozen;
    audio.sfx('radio-static', { vary: false });
  }
  update(dt) {
    this.t += dt;
    if (this.t >= 2 || (this.t >= 0.5 && ['confirm', 'jump', 'fire', 'kick', 'use', 'back'].some((a) => input.pressed(a))) || (this.t >= 0.5 && pointer.up)) this.app.afterSignalLost(this.s);
  }
  draw() {
    const g = ctx2d();
    g.drawImage(this.frozen, 0, 0);
    rect(0, 0, view.W, 270, 'rgba(10,13,22,0.6)');
    staticNoise(0, 0, view.W, 270, 500, 0.35);
    // the radio monitor, close up: its screen shows the last frame under static
    const m = uiArt('radio-monitor');
    const [m0w, m0h] = m?.size || [128, 96];
    const S = Math.max(1, Math.floor(200 / m0w * 2) / 2), mw = m0w * S, mh = m0h * S;
    const mx = Math.round(view.W / 2 - mw / 2), my = Math.round(270 - mh - 24);
    const sc = m ? m.screen : { x: 14, y: 30, w: 66, h: 48 };
    const sx0 = mx + sc.x * S, sy0 = my + sc.y * S, sw = sc.w * S, sh = sc.h * S;
    if (m?.img) { g.save(); g.imageSmoothingEnabled = false; g.drawImage(m.img, mx, my, mw, mh); g.restore(); }
    // its screen: a 1x crop of the frozen frame round where the survivor fell, under static
    const fx = Math.max(0, Math.min(view.W - sw, Math.round((this.s.screenX ?? view.W / 2) - sw / 2)));
    const fy = Math.max(0, Math.min(270 - sh, (this.s.screenFloorY ?? 154) - 2 - sh));
    g.drawImage(this.frozen, fx, fy, sw, sh, sx0, sy0, sw, sh);
    rect(sx0, sy0, sw, sh, 'rgba(30,60,40,0.3)');
    staticNoise(sx0, sy0, sw, sh, 120 + Math.round(this.t * 160), 0.55);
    for (let y = sy0 + ((this.t * 60) | 0) % 3; y < sy0 + sh; y += 3) rect(sx0, y, sw, 1, 'rgba(0,0,0,0.3)');
    const roll = sy0 + Math.round((this.t * 50) % sh);
    rect(sx0, roll, sw, 2, 'rgba(220,230,240,0.2)');
    const blink = Math.floor(this.t * 3) % 2 === 0 || this.t > 1;
    if (blink) text(this.s.overload ? 'FULL SCAN SENT' : 'SIGNAL LOST', view.W / 2, my - 22, this.s.overload ? PAL.cyan : PAL.red, 'center', PAL.ink, 3);
    const who = this.s.overload ? `${this.s.name} went out swinging` : `${this.s.name}: ${this.s.killer}`;
    const ty = my + mh + 2;
    // a full-width plate: the frozen frame's own bottom rows (a controls strip) never show through
    rect(0, ty - 1, view.W, 270 - ty + 1, 'rgba(10,13,22,0.94)');
    text(who, view.W / 2, ty + 3, PAL.white, 'center');
    text(`${this.s.rooms} ${this.s.rooms === 1 ? 'room' : 'rooms'} sent home`, view.W / 2, ty + 12, PAL.green, 'center');
  }

}

export class PauseScreen {
  constructor(app) {
    this.app = app; this.name = 'pause'; this.under = app.play;
    const canOverload = !app.play.floor.inLanding(app.play.floor.hero.x) && !app.play.floor.hero.dead;
    const items = [
      { label: 'Resume', act: () => app.resume() },
      { label: 'Map', act: () => app.openMap(true) },
      { label: 'How to play', act: () => app.open('howto') },
      { label: 'Settings', act: () => app.open('settings') },
    ];
    if (window.gameReport?.shown?.()) items.push({ label: 'Report a bug', act: () => window.gameReport.open() });
    items.push({ label: 'Overload (hold)', hold: 1.5, disabled: !canOverload, act: () => { app.resume(); app.play.floor.overload(); } });
    items.push({ label: 'Save and quit', act: () => app.saveAndQuit() });
    this.menu = new Menu(items, { x: () => view.W / 2, y: 72, w: 160, h: 16, armAfter: 0.15, touch: { cols: 2, w: 132, y: 78, gap: 4 } });
  }
  update(dt) {
    if (window.gameReport?.isOpen?.()) return;
    if (input.pressed('pause') || input.pressed('back')) { this.app.resume(); return; }
    this.menu.update(dt);
  }
  draw() {
    this.under.draw();
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.62)');
    const n = this.menu.items.length;
    if (this.menu.grid) { const rs = this.menu.rects(), b = rs[rs.length - 1]; drawPanel(view.W / 2 - 146, 40, 292, b.y + b.h + 8 - 40); }
    else drawPanel(view.W / 2 - 100, 40, 200, 40 + n * 20);
    text('PAUSED', view.W / 2, 50, PAL.orange, 'center', PAL.ink, 2);
    if (this.app.padLost) text('Controller disconnected', view.W / 2, 66, PAL.red, 'center');
    else text(`Floor ${this.under.floor.n} of ${this.app.tower.height}`, view.W / 2, 66, PAL.grey, 'center');
    this.menu.draw();
    const tip = this.app.touch ? 'Overload: hold to blow the black box (a full scan, then a blast)' : 'Overload: hold to blow the black box  ({overload} in play)';
    const tw = promptLine(tip, 0, 0, PAL.grey, 'left', true);
    rect(view.W / 2 - tw / 2 - 6, 246, tw + 12, 14, 'rgba(10,13,22,0.85)');
    promptLine(tip, view.W / 2, 251, PAL.grey, 'center');
  }

}

// The elevator ride (1.5 s, floors ticking) or the walk out of the roof door.
export class RideScreen {
  constructor(app, from, to, then) {
    this.app = app; this.name = 'elevator'; this.t = 0; this.from = from; this.to = to; this.then = then; this.dur = to || from ? 1.5 : 1.1;
    if (to || from) audio.loop('elevator-hum', true); else audio.sfx('door-creak', { vol: 0.7 });
  }
  update(dt) {
    this.t += dt;
    if (this.t >= this.dur || (this.t > 0.2 && (['confirm', 'jump', 'use'].some((a) => input.pressed(a)) || pointer.up))) {
      if (this.to || this.from) { audio.loop('elevator-hum', false); audio.sfx('elevator-ding'); }
      input.block(); this.then();
    }
  }
  draw() {
    const k = Math.min(1, this.t / this.dur);
    const hero = this.app.tower?.out ? this.app.tower.crewById(this.app.tower.out.crewId)?.hero : (this.app.tower?.nextUp()?.hero || 'deuce');
    if (this.to || this.from) {
      // the car, built from the zone-1 elevator tiles, with the shaft scrolling past
      rect(0, 0, view.W, 270, '#06080e');
      const sh = tile(0, 'shaft');
      const dir = this.to > this.from ? 1 : -1;
      const scroll = Math.round(this.t * 420 * dir);
      if (sh?.img) for (let x = view.W / 2 - 160 - 64 * Math.ceil((view.W / 2 - 160) / 64); x < view.W; x += 64) for (let y = -64; y < 334; y += 64) img(sh.img, x, ((y - scroll) % 320 + 320) % 320 - 64);
      rect(0, 0, view.W, 270, 'rgba(5,7,12,0.45)');
      // the shaft's walls beyond the car's runners, in shadow
      rect(0, 0, view.W / 2 - 160, 270, 'rgba(5,7,12,0.55)'); rect(view.W / 2 + 160, 0, view.W / 2 - 160, 270, 'rgba(5,7,12,0.55)');
      rect(view.W / 2 - 161, 0, 2, 270, '#2a2e38'); rect(view.W / 2 + 159, 0, 2, 270, '#2a2e38');
      const cx = view.W / 2, cw = 110, chh = 120, top = 70;
      rect(cx - cw / 2 - 4, top - 4, cw + 8, chh + 8, '#2a2e38'); rect(cx - cw / 2, top, cw, chh, '#4a3428');
      for (let x = cx - cw / 2 + 6; x < cx + cw / 2; x += 14) rect(x, top + 6, 1, chh - 20, '#5e4434');
      rect(cx - cw / 2, top + chh - 10, cw, 10, '#2a2228'); rect(cx - cw / 2, top, cw, 4, '#ffd8a0');
      const g = ctx2d(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,170,80,0.12)'; g.fillRect(cx - cw / 2, top, cw, chh); g.globalCompositeOperation = 'source-over';
      const door = tile(0, 'elevator-door');
      // the car's back wall: the zone-1 elevator doors, the survivor riding in front
      if (door?.img) img(door.img, cx - door.anchor[0], top + chh - 10 - door.anchor[1]);
      if (hero) drawHeroPose(hero, 'idle', cx + 18, top + chh - 10, -1, this.t);
      const fl = Math.round(this.from + (this.to - this.from) * k);
      rect(cx - 22, top - 22, 44, 14, '#08140e'); frame(cx - 22, top - 22, 44, 14, '#5a606e');
      text(fl === 0 ? 'ROOF' : `${fl}`, cx, top - 18, PAL.orange, 'center');
      rect(cx + 14, top - 19, 2, 2, Math.floor(this.t * 8) % 2 ? PAL.green : '#103010');
    } else {
      // out through the roof door
      const ox = painting('roof-hub');
      const x = ox + 330 - k * 215, y = 234; // along the roof floor to the door
      const g = ctx2d();
      g.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
      if (hero) drawFrame(hero, 'run', frameAt(anim(hero, 'run'), this.t), x, y, -1);
      g.globalAlpha = 1;
      if (k > 0.75) rect(0, 0, view.W, 270, `rgba(5,7,12,${((k - 0.75) / 0.25).toFixed(2)})`);
      const s = 'Roof door: stairs down to floor 1';
      rect(view.W / 2 - textWidth(s) / 2 - 6, 244, textWidth(s) + 12, 13, 'rgba(10,13,22,0.85)');
      text(s, view.W / 2, 248, PAL.grey, 'center');
    }
  }

}

export class EndScreen {
  constructor(app, won) {
    this.app = app; this.name = won ? 'street' : 'fallen'; this.won = won; this.t = 0;
    this.menu = new Menu([{ label: 'New tower', act: () => app.towerSelect() }, { label: 'Title', act: () => app.toTitle() }], won ? { x: () => view.W - 90, y: 140, w: 140, h: 16, armAfter: 1, touch: { cols: 1, w: 140, y: 140 } } : { x: () => view.W / 2, y: 214, w: 140, h: 16, armAfter: 1, touch: { cols: 2, w: 110, y: 200 } });
  }
  update(dt) { this.t += dt; this.menu.update(dt); }
  draw() {
    const T = this.app.tower;
    if (this.won) {
      const ox = painting('street-dawn');
      // the survivors walk out of the doors into the dawn
      T.alive().forEach((c, i) => {
        const k = Math.min(1, Math.max(0, (this.t - i * 0.5) / 4));
        const x = ox + 300 + (i - 1) * 22 + k * 40 * (i % 2 ? 1 : -1);
        const y = 236 + k * 18;
        if (k >= 1) drawHeroPose(c.hero, 'victory', x, y, i % 2 ? 1 : -1, this.t + i * 0.3);
        else drawFrame(c.hero, 'run', frameAt(anim(c.hero, 'run'), this.t * 0.7), x, y, i % 2 ? 1 : -1);
      });
      rect(0, 0, view.W, 58, 'rgba(10,13,22,0.35)');
      text('THE STREET', view.W / 2, 14, PAL.yellow, 'center', PAL.red, 4);
      text('You beat the tower. Every death got you here.', view.W / 2, 44, PAL.white, 'center');
    } else {
      painting('roof-hub', 0.55);
      const m = uiArt('radio-monitor');
      if (m?.img) {
        const [mw0, mh0] = m.size || [128, 96];
        const S = mw0 >= 128 ? 1 : 2, mx = Math.round(view.W / 2 + (this.menu.grid ? 122 : 70)), my = 160;
        const g = ctx2d(); g.save(); g.imageSmoothingEnabled = false; g.drawImage(m.img, mx, my, mw0 * S, mh0 * S); g.restore();
        staticNoise(mx + m.screen.x * S, my + m.screen.y * S, m.screen.w * S, m.screen.h * S, 420, 0.7);
      }
      text('TOWER FALLEN', view.W / 2, 14, PAL.red, 'center', PAL.ink, 4);
      text('The whole crew is down. The radio hisses.', view.W / 2, 44, PAL.grey, 'center');
    }
    const rows = [
      ['Deepest floor', `${T.deepest} / ${T.height}`], ['Zombies killed', T.stats.kills], ['Rescues', T.stats.rescues],
      ['Supplies banked', T.stats.banked], ['Time', fmt(T.stats.timeMs)], ['Lives used', T.lifeNo],
    ];
    const px = this.won ? 14 : Math.round(view.W / 2 - 100);
    drawPanel(px, 62, 200, 98, 0.95);
    rows.forEach(([a, b], i) => { text(a, px + 12, 72 + i * 13, PAL.grey); text(String(b), px + 188, 72 + i * 13, PAL.white, 'right'); });
    this.menu.draw();
  }

}
function heartIcon(x, y, v) {
  const shape = ['##.##', '#####', '.###.', '..#..'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || i < 3 ? PAL.red : '#3a2030'); });
}
const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
