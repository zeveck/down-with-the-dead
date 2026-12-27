// screens/front.js: Load (3 slots), Tower Select, Settings, Credits, How to
// play, and a yes/no prompt. Every one works by mouse, touch, keys and pad.
import { text, rect, frame, PAL, view, ctx2d, textWidth, img, wrap, ring } from '../render.js';
import { input, padName } from '../input.js';
import { Board, pointer, drawPanel, drawButton, drawSlider, promptLine, keycap, keycapName, beginFrame, tapH, touchUI, TAP } from '../ui.js';
import { controls, keyLabel, currentPreset } from '../input.js';
import { bg, ui as uiArt, item, tile } from '../assets.js';
import { drawFrame, portrait, anim, frameAt, faceCrop } from '../sprites.js';
import { drawHeroPose, drawHeard } from '../world.js';
import { audio } from '../audio.js';
import { prefs, saveSettings, HKEY, hintsOn, setHints, RESTOCK_LABEL } from '../settings.js';
import { RESTOCKS } from '../respawn.js';
import { painting, logo } from './menus.js';
import { HERO_INFO, unlockedHeroes } from '../workshop.js';
import { SECRET } from '../crew.js';
import { slotLine } from '../main.js';
import { pwa } from '../pwa.js';
import { bestText } from '../convoy.js';
import { drawPart, spanner, PART_COL } from '../convoyart.js';

const backPressed = () => input.pressed('back') || (input.pressed('pause') && !input.pressed('back'));
// what an overlay draws behind itself: the frozen game (from pause) or title-art
export function backdrop(under, dim = 0.62) {
  if (under && under.name === 'pause') { under.under.draw(); rect(0, 0, view.W, 270, `rgba(5,7,12,${dim})`); return; }
  if (under && (under.name === 'roof' || under.name === 'workshop')) { painting('roof-hub', dim); return; }
  painting('title', dim);
}
function heading(s, y = 12) { text(s, view.W / 2, y, PAL.orange, 'center', PAL.ink, 2); }
const ago = (t) => {
  if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = new Date(t);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

// ------------------------------------------------------------ yes / no
export class ConfirmScreen {
  constructor(app, { under, back, lines, yes = 'Yes', no = 'Cancel', onYes, danger = true }) {
    this.app = app; this.name = 'confirm'; this.under = under; this.back = back; this.lines = lines; this.yesL = yes; this.noL = no; this.onYes = onYes; this.danger = danger;
    this.board = new Board({ armAfter: 0.2, focus: 'no' });
  }
  items() {
    const cx = view.W / 2, h = tapH(18), y = 174 - h, w = Math.max(80, textWidth(this.yesL) + 16, textWidth(this.noL) + 16);
    return [
      { id: 'yes', label: this.yesL, x: cx - w - 4, y, w, h, act: () => this.onYes() },
      { id: 'no', label: this.noL, x: cx + 4, y, w, h, act: () => this.back() },
    ];
  }
  update(dt) { if (backPressed()) { this.back(); return; } this.board.update(dt, this.items()); }
  draw() {
    this.under?.draw();
    beginFrame(); // only this prompt's buttons are pressable
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.6)');
    const pw = Math.min(view.W - 12, Math.max(220, ...this.lines.map((l) => textWidth(l) + 24))); // every line inside the frame
    drawPanel(Math.round(view.W / 2 - pw / 2), 90, pw, 90);
    this.lines.forEach((l, i) => text(l, view.W / 2, 106 + i * 11, i === 0 ? (this.danger ? PAL.yellow : PAL.white) : PAL.grey, 'center'));
    this.board.draw();
  }
}

// ------------------------------------------------------------ Load
export class LoadScreen {
  constructor(app, { back, under, replace = false } = {}) {
    this.app = app; this.name = 'load'; this.back = back || (() => app.toTitle()); this.replace = replace; this.t = 0;
    this.board = new Board({ armAfter: 0.2 });
    this.refresh();
  }
  refresh() { this.rows = this.app.saves.list(); }
  rowRect(i) { const w = Math.min(380, view.W - 40); return { x: Math.round(view.W / 2 - w / 2), y: 34 + i * 62, w, h: 56 }; }
  items() {
    const out = [];
    this.rows.forEach((r, i) => {
      const R = this.rowRect(i);
      const bx = R.x + R.w - 86;
      const id = r.id;
      // on touch the two buttons sit side by side, tap-sized
      const T = touchUI(), h = tapH(18), ty = R.y + Math.round((R.h - h) / 2);
      if (r.broken) out.push({ id: `del${id}`, label: 'Delete', x: bx, y: T ? ty : R.y + 30, w: 78, h, act: () => this.askDelete(r) });
      else if (r.empty) out.push({ id: `play${id}`, label: 'New game', x: bx, y: T ? ty : R.y + 19, w: 78, h, act: () => this.app.freshSlot(id) });
      else {
        out.push({ id: `play${id}`, label: this.replace ? 'Replace' : 'Play', x: T ? bx - 70 : bx, y: T ? ty : R.y + 7, w: T ? 66 : 78, h, act: () => (this.replace ? this.askReplace(r) : this.app.resumeSlot(id)) });
        out.push({ id: `del${id}`, label: 'Delete', x: bx, y: T ? ty : R.y + 31, w: 78, h, act: () => this.askDelete(r) });
      }
    });
    out.push({ id: 'back', label: 'Back', x: view.W / 2 - 50, y: 226, w: 100, h: tapH(16), act: () => this.back() });
    return out;
  }
  askDelete(r) {
    const me = this;
    const what = r.broken ? "This save can't be read." : r.summary ? `${slotLine(r.summary)}` : '';
    this.app.setScreen(new ConfirmScreen(this.app, { under: this, back: () => this.app.setScreen(me), lines: [`Delete slot ${r.id}?`, what, 'It is gone for good.'], yes: 'Delete', no: 'Keep',
      onYes: () => { this.app.saves.remove(r.id); this.refresh(); this.app.setScreen(me); } }));
  }
  askReplace(r) {
    const me = this;
    this.app.setScreen(new ConfirmScreen(this.app, { under: this, back: () => this.app.setScreen(me), lines: [`Replace ${slotLine(r.summary)}?`, `Slot ${r.id}: its unlocks and tower are lost.`], yes: 'Replace', no: 'Cancel',
      onYes: () => this.app.freshSlot(r.id) }));
  }
  update(dt) { this.t += dt; if (backPressed()) { this.back(); return; } this.board.update(dt, this.items()); }
  draw() {
    painting('title', 0.7);
    heading(this.replace ? 'ALL SLOTS FULL' : 'LOAD');
    if (this.replace) text('Pick a slot to replace for the new game', view.W / 2, 25, PAL.grey, 'center');
    this.rows.forEach((r, i) => {
      const R = this.rowRect(i);
      drawPanel(R.x, R.y, R.w, R.h, 0.95);
      text(`SLOT ${r.id}`, R.x + 12, R.y + 9, PAL.yellow, 'left', PAL.ink);
      if (r.broken) { text("This save can't be read", R.x + 12, R.y + 22, PAL.red); text('Delete it to use this slot again.', R.x + 12, R.y + 33, PAL.grey); }
      else if (r.empty) text('Empty', R.x + 12, R.y + 24, '#7a8098');
      else {
        const sm = r.summary || {};
        text(slotLine(sm), R.x + 12, R.y + 20, PAL.white);
        // what the slot holds: as much as fits left of the buttons
        const bits = [];
        if (sm.inTower) bits.push(`Crew left ${sm.crewLeft}`);
        if (sm.beaten) bits.push(`Beaten ${sm.beaten}`);
        if (sm.best && !sm.inTower) bits.push(`Best floor ${sm.best}`);
        bits.push(`${sm.supplies || 0} supplies`);
        if (sm.found) bits.push(`Found ${sm.found} ${sm.found > 1 ? 'heroes' : 'hero'}`);
        const room = R.w - 12 - (touchUI() ? 86 + 74 : 86) - 6; // left of the buttons
        while (bits.length > 1 && textWidth(bits.join('   ')) > room) bits.pop();
        text(bits.join('   '), R.x + 12, R.y + 31, PAL.green);
        text(`Last played ${ago(r.savedAt)}`, R.x + 12, R.y + 42, '#8a8f9c');
      }
    });
    this.board.draw();
  }
}

// ------------------------------------------------------------ Tower Select
const TOWERS = [{ k: 'short', n: 25, name: 'Low-rise', h: 54 }, { k: 'tall', n: 50, name: 'High-rise', h: 90 }, { k: 'sky', n: 100, name: 'Skyscraper', h: 128 }];
const BASE = 174;
export class TowerSelectScreen {
  constructor(app) {
    this.app = app; this.name = 'towerSelect'; this.t = 0;
    const s = app.slot;
    this.rec = (TOWERS.find((T) => !s.towersBeaten[T.k]) || TOWERS[2]).k;
    this.board = new Board({ armAfter: 0.3, focus: `t-${this.rec}` });
    this.crew = app.defaultCrew();
    this.pool = unlockedHeroes(s);
  }
  // the way back's toggles: a small panel over the towers (the same settings as Settings)
  wayItems() {
    const T = touchUI(), w = T ? 240 : 200, h = T ? TAP() : 15, x = Math.round(view.W / 2 - w / 2);
    let y = 70;
    const out = respawnRows().map((o) => { const r = { ...o, x, y, w, h }; y += h + 4; return r; });
    out.push({ id: 'wayDone', label: 'Done', x: Math.round(view.W / 2 - 40), y: y + 4, w: 80, h, act: () => { this.way = false; this.board.focus = 'way'; } });
    this.wayBottom = y + 4 + h;
    return out;
  }
  drawWay(r, f) {
    drawPanel(r.x, r.y, r.w, r.h, f ? 1 : 0.85);
    if (f) frame(r.x, r.y, r.w, r.h, PAL.yellow);
    // all three settings, inside the frame (4 lines of 9 px, centred)
    const on = prefs.respawns !== false, my = r.y + Math.round((r.h - 30) / 2) - 1;
    text('THE WAY BACK', r.x + r.w / 2, my, f ? PAL.yellow : PAL.orange, 'center');
    text(`Respawns: ${on ? 'On' : 'Off'}`, r.x + r.w / 2, my + 9, on ? PAL.white : PAL.grey, 'center');
    text(`Restock: ${RESTOCK_LABEL[prefs.restock] || 'Half'}`, r.x + r.w / 2, my + 18, PAL.grey, 'center');
    text(`Keep deepest: ${on && prefs.keepDeep !== false ? 'On' : 'Off'}`, r.x + r.w / 2, my + 27, PAL.grey, 'center');
  }
  wayLabel() { return `Respawns: ${prefs.respawns !== false ? 'On' : 'Off'} · Restock: ${RESTOCK_LABEL[prefs.restock] || 'Half'} · Keep deepest: ${prefs.keepDeep !== false ? 'On' : 'Off'}`; }
  items() {
    if (this.way) return this.wayItems();
    const W = view.W, cx = W / 2, gap = Math.min(150, (W - 60) / 3);
    const out = TOWERS.map((T, i) => {
      const x = Math.round(cx + (i - 1) * gap);
      return { id: `t-${T.k}`, label: `${T.name}: ${T.n} floors`, x: x - 40, y: BASE - T.h - 16, w: 80, h: T.h + 44, tower: T, step: gap, act: () => this.app.startTower(T.k, this.crew), draw: (r, f, d) => this.drawTower(r, f, d) };
    });
    const n = this.crew.length, cw = 88; // room for "5 hearts" clear of the rivets
    // the way back's box sits bottom right; the crew centre in what's left when they'd reach it
    const ww = 112, wx = view.W - (view.safeR || 0) - 6 - ww, ccx = cx + (n * (cw + 4)) / 2 > wx - 4 ? (wx - 4) / 2 : cx;
    this.crew.forEach((h, i) => out.push({ id: `c${i}`, label: this.crew.indexOf(h) < i ? `Newcomer (fights like ${HERO_INFO[h].name})` : HERO_INFO[h].name, x: Math.round(ccx - (n * (cw + 4)) / 2 + i * (cw + 4)), y: 228, w: cw, h: tapH(28), act: () => this.cycle(i), draw: (r, f, d) => this.drawCrew(r, f, d, h, i), silent: true }));
    out.push({ id: 'back', label: 'Back', x: 6, y: touchUI() ? 3 : 6, w: 60, h: tapH(16), act: () => this.app.toTitle() });
    // the way back, shown and changed here too (bottom right, by the crew)
    const wh = Math.max(48, tapH(28));
    out.push({ id: 'way', label: this.wayLabel(), x: wx, y: Math.min(225, 266 - wh), w: ww, h: wh, act: () => { this.way = true; this.board.focus = 'respawns'; }, draw: (r, f) => this.drawWay(r, f) });
    return out;
  }
  cycle(i) {
    const p = this.pool;
    // a secret hero is one person: never picked twice (other types: a second pick is a newcomer)
    let k = p.indexOf(this.crew[i]);
    for (let n = 0; n < p.length; n++) { k = (k + 1) % p.length; if (!SECRET.includes(p[k]) || !this.crew.some((q, j) => j !== i && q === p[k])) break; }
    this.crew[i] = p[k];
    audio.play('ui');
  }
  update(dt) { this.t += dt; if (backPressed()) { if (this.way) { this.way = false; this.board.focus = 'way'; return; } this.app.toTitle(); return; } this.board.update(dt, this.items()); }
  drawTower(r, f, d) {
    const T = r.tower, x = r.x + 40, base = BASE;
    const w = T.k === 'sky' ? 34 : T.k === 'tall' ? 38 : 44;
    const top = base - T.h;
    // the building: a dark silhouette, lit windows, a mast
    rect(x - w / 2 - 1, top - 1, w + 2, T.h + 1, f ? PAL.yellow : '#0a0d16');
    rect(x - w / 2, top, w, T.h, f ? '#2a3350' : '#1a2036');
    const rows = Math.floor(T.h / 6);
    for (let j = 0; j < rows; j++) for (let k = 0; k < Math.floor(w / 6); k++) {
      const lit = ((j * 7 + k * 13 + T.n) % 5 === 0) || (f && ((j + k + Math.floor(this.t * 2)) % 9 === 0));
      rect(x - w / 2 + 3 + k * 6, top + 3 + j * 6, 3, 3, lit ? '#ff9a3a' : '#283048');
    }
    rect(x, top - 12, 1, 12, '#5a606e');
    if (Math.floor(this.t * 1.5 + T.n) % 2) rect(x - 1, top - 13, 3, 2, '#ff3a2a');
    // a horde at its foot
    for (let k = 0; k < 6; k++) rect(x - w / 2 - 6 + k * (w + 12) / 6 + Math.round(Math.sin(this.t * 2 + k) * 1), base - 3, 2, 3, '#4a8a2a');
    text(T.name.toUpperCase(), x, base + 6, f ? PAL.yellow : PAL.white, 'center', PAL.ink, f ? 1 : 1);
    text(`${T.n} floors`, x, base + 15, PAL.grey, 'center');
    const s = this.app.slot, best = prefs.records.deepest[T.k];
    const beat = s.towersBeaten[T.k];
    text(beat ? `Beaten ${beat}x` : best ? `Best: floor ${best}` : 'Not tried', x, base + 24, beat ? PAL.green : '#7a8098', 'center');
    // the best convoy out of this height (the getaway)
    const cb = s.convoy && s.convoy.best && s.convoy.best[T.k];
    // ("8 people · 1 of 2": short enough that two neighbours never touch)
    if (cb) text(bestText(cb).replace(/ vehicles$/, ''), x, base + 33, '#9ae8ff', 'center');
    if (T.k === this.rec) {
      const s2 = 'RECOMMENDED', bw = textWidth(s2) + 8, bob = Math.round(Math.sin(this.t * 4));
      if (top - 30 >= 36) { // over the tower
        const by = top - 30 + bob;
        rect(x - bw / 2, by, bw, 11, PAL.green); text(s2, x, by + 3, PAL.ink, 'center', null);
        rect(x - 1, by + 11, 3, 2, PAL.green);
      } else { // a tall one: beside it, clear of the line of text under the heading
        const left = x + w / 2 + 8 + bw > view.W - 4, bx = left ? x - w / 2 - 8 - bw : x + w / 2 + 8, by = top + 6 + bob;
        rect(bx, by, bw, 11, PAL.green); text(s2, bx + bw / 2, by + 3, PAL.ink, 'center', null);
        rect(left ? bx + bw : bx - 2, by + 4, 2, 3, PAL.green);
      }
    }
  }
  // a second pick of the same type is a newcomer who fights like them (named when the tower starts)
  drawCrew(r, f, d, h, i = 0) {
    drawPanel(r.x, r.y, r.w, r.h, f ? 1 : 0.85);
    if (f) frame(r.x, r.y, r.w, r.h, PAL.yellow);
    const pi = portrait(h);
    if (pi) img(pi, r.x + 3, r.y + 3, faceCrop(h, 22)); // the face, not the hair (issue #5: per hero)
    text(this.crew.indexOf(h) < i ? 'Newcomer' : HERO_INFO[h].name.split(' ').pop(), r.x + 27, r.y + 8, f ? PAL.yellow : PAL.white);
    text(`${HERO_INFO[h].hearts + (this.app.slot.unlocks.kit.heart ? 1 : 0)} hearts`, r.x + 27, r.y + 17, PAL.grey);
  }
  draw() {
    // the skyline at night (two parallax layers)
    const far = bg('skyline-far'), near = bg('skyline-near');
    const off = Math.round(this.t * 3) % 960;
    if (far) { img(far, -off, 0); img(far, 960 - off, 0); } else rect(0, 0, view.W, 270, PAL.navy);
    if (near) { const o2 = Math.round(this.t * 8) % 960; img(near, -o2, 20); img(near, 960 - o2, 20); }
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.35)');
    rect(0, BASE, view.W, 270 - BASE, 'rgba(5,7,12,0.78)');
    heading('PICK A TOWER');
    text('Taller towers take longer and pay more. All three are open.', view.W / 2, 26, PAL.grey, 'center');
    const s = this.app.slot;
    const tip = this.pool.length > 3 ? 'Your crew: press a card to change who comes' : 'Your crew';
    const cs = this.board.items.filter((i) => /^c\d/.test(i.id));
    text(tip, cs.length ? Math.round((cs[0].x + cs[cs.length - 1].x + cs[cs.length - 1].w) / 2) : view.W / 2, 216, '#9aa0b8', 'center');
    rect(0, 211, view.W, 1, 'rgba(255,255,255,0.06)');
    if (this.way) {
      rect(0, 0, view.W, 270, 'rgba(5,7,12,0.6)');
      const pw = touchUI() ? 272 : 232;
      const note = prefs.respawns !== false ? 'Re-walked floors refill as you reach them' : 'Re-walked floors stay as they were left';
      const lines = wrap(note, pw - 24); // padded clear of the frame
      drawPanel(view.W / 2 - pw / 2, 40, pw, (this.wayBottom || 160) - 40 + 18 + lines.length * 9);
      heading('THE WAY BACK', 48);
      this.board.draw();
      lines.forEach((l, k) => text(l, view.W / 2, (this.wayBottom || 160) + 8 + k * 9, PAL.grey, 'center'));
      return;
    }
    this.board.draw();
    text(`${this.app.wallet()} supplies banked`, view.W - 8, 10, PAL.green, 'right');
  }
}

// ------------------------------------------------------------ Settings
// The way back's three toggles (Settings and Tower Select share them):
// Respawns On/Off, Restock None/Half/Full, Keep deepest floor On/Off (greyed
// out with Respawns off).
export function respawnRows() {
  const flip = (k) => { prefs[k] = prefs[k] === false; saveSettings(); };
  return [
    { id: 'respawns', label: 'Respawns', value: () => (prefs.respawns !== false ? 'On' : 'Off'), act: () => flip('respawns') },
    { id: 'restock', label: 'Restock', value: () => RESTOCK_LABEL[prefs.restock] || 'Half', act: () => { const i = RESTOCKS.indexOf(prefs.restock); prefs.restock = RESTOCKS[(i + 1) % RESTOCKS.length]; saveSettings(); } },
    { id: 'keepDeep', label: 'Keep deepest', value: () => (prefs.keepDeep !== false ? 'On' : 'Off'), act: () => flip('keepDeep'), disabled: prefs.respawns === false },
  ];
}

export class SettingsScreen {
  constructor(app, { back, under }) {
    this.app = app; this.name = 'settings'; this.back = back; this.under = under;
    this.board = new Board({ armAfter: 0.2 });
  }
  // touch: tap-sized rows, tightened until Back ends above the screen's foot
  items() {
    let out = this.layout(4, 30, true);
    if (touchUI() && this.bottom > 262) out = this.layout(4, 30, false); // shake goes half width too
    if (touchUI() && this.bottom > 262) out = this.layout(4, 30, false, 3); // three to a row (the way back's toggles)
    return out;
  }
  layout(gap, top, wideShake, cols = 2) {
    const T = touchUI();
    const w = T ? (cols === 3 ? Math.min(view.W - 16, 456) : 300) : 240, x = Math.round(view.W / 2 - w / 2);
    this.panelW = w + 16;
    let y = T ? top : 30;
    const out = [];
    // desktop: one column (pairs marked half side by side); touch: a grid of tap-sized halves (long ones full width)
    let col = 0;
    const row = (o, h = 15) => {
      if (!T) {
        const half = Math.floor((w - 4) / 2);
        if (o.half) { out.push({ x: col ? x + half + 4 : x, y, w: half, h, ...o }); if (col) { y += h + 3; col = 0; } else col = 1; return; }
        if (col) { y += h + 3; col = 0; }
        out.push({ x, y, w, h, ...o }); y += h + 3; return;
      }
      const hh = TAP(), half = (w - 4 * (cols - 1)) / cols, wide = o.id === 'shake' && wideShake; // Sound pairs with the rumble toggle, or with Controls
      if (wide && col) { y += hh + gap; col = 0; }
      out.push({ x: wide ? x : Math.round(x + col * (half + 4)), y, w: wide ? w : Math.floor(half), h: hh, ...o });
      if (wide || col === cols - 1) { y += hh + gap; col = 0; } else col++;
    };
    const vol = (id, label, get, set) => row({ id, label, onSide: (d) => set(Math.round(get() * 10 + d) / 10), onDrag: (px, it) => set(Math.round(Math.max(0, Math.min(1, (px - (it?.x ?? x) - 4) / ((it?.w ?? w) - 8))) * 10) / 10), act: () => set(get() >= 1 ? 0 : Math.round(get() * 10 + 1) / 10), draw: (r, f) => drawSlider(r, get(), f, label) }, 18);
    vol('music', 'Music volume', () => audio.musicVol, (v) => audio.setMusicVol(v));
    vol('sfx', 'Effects volume', () => audio.sfxVol, (v) => { audio.setSfxVol(v); audio.sfx('ui-select'); });
    if (T) row({ id: 'shake', label: wideShake ? 'Screen shake and flashes' : 'Shake and flashes', value: () => (prefs.shake ? 'on' : 'off'), act: () => { prefs.shake = !prefs.shake; saveSettings(); } });
    row({ id: 'mute', label: 'Sound', value: () => (audio.muted ? 'off (muted)' : 'on'), act: () => audio.toggleMute() });
    // rumble is a controller's: the toggle shows while one is plugged in
    if (input.padConnected) row({ id: 'vib', label: T ? 'Pad rumble' : 'Controller vibration', value: () => (prefs.vibration ? 'on' : 'off'), act: () => { prefs.vibration = !prefs.vibration; saveSettings(); if (prefs.vibration) input.rumble(0.5, 0.3, 120); } });
    if (!T) row({ id: 'shake', label: 'Screen shake and flashes', value: () => (prefs.shake ? 'on' : 'off'), act: () => { prefs.shake = !prefs.shake; saveSettings(); } });
    // the way back (shared by every slot; also on Tower Select)
    for (const o of respawnRows()) row({ ...o, half: o.id !== 'respawns' || T });
    row({ id: 'controls', label: 'Controls', act: () => this.app.open('controls'), half: true });
    row({ id: 'hints', label: 'Show controls', value: () => (hintsOn() ? 'on' : 'off'), act: () => setHints(!hintsOn()), half: true });
    row({ id: 'howto', label: 'How to play', act: () => this.app.open('howto'), half: true });
    row({ id: 'sound', label: 'Sound Check', act: () => this.app.open('soundCheck'), half: true });
    row({ id: 'rack', label: 'Gun Rack', act: () => this.app.open('gunRack'), half: true });
    if (window.gameReport?.shown?.()) row({ id: 'report', label: 'Report a bug', act: () => window.gameReport.open(), half: true });
    // install and updates (screens/app.js); says so when an update is waiting
    row({ id: 'app', label: 'App', ...(pwa.ready ? { value: () => 'update ready', badge: true } : {}), act: () => this.app.open('app'), half: true });
    row({ id: 'credits', label: 'Credits', act: () => this.app.open('credits'), half: true });
    row({ id: 'back', label: 'Back', act: () => this.back(), half: !!T });
    if (col) y += T ? TAP() + gap : 18;
    this.bottom = y;
    return out;
  }
  update(dt) {
    if (window.gameReport?.isOpen?.()) return;
    if (backPressed()) { this.back(); return; }
    this.board.update(dt, this.items());
  }
  draw() {
    backdrop(this.under);
    const its = this.board.items.length ? this.board.items : this.items();
    const pw = touchUI() ? this.panelW || 316 : 264;
    drawPanel(view.W / 2 - pw / 2, 4, pw, (this.bottom || 230) - 4 + (touchUI() ? 2 : 6));
    heading('SETTINGS', 14);
    this.board.draw(its);
    if (input.padConnected && !/standard/i.test(navigator.getGamepads?.()?.[0]?.mapping || 'standard')) text('Controllers work best in Chrome or Edge', view.W / 2, 262, PAL.grey, 'center');
  }
}

// ------------------------------------------------------------ Credits
export class CreditsScreen {
  constructor(app, { back, under }) { this.app = app; this.name = 'credits'; this.back = back; this.under = under; this.t = 0; this.board = new Board({ armAfter: 0.2 }); }
  update(dt) { this.t += dt; if (backPressed()) { this.back(); return; } this.board.update(dt, [{ id: 'back', label: 'Back', x: view.W / 2 - 50, y: touchUI() ? 266 - TAP() : 238, w: 100, h: tapH(16), act: () => this.back() }]); }
  draw() {
    painting('title', 0.75);
    logo(10, this.t);
    const L = [
      ['Game idea by', 'Derek Z, with contributions from Dennis C, Sera G and Rich C'],
      ['Made with', 'gamegen and Claude'],
      ['Font', 'Silkscreen, by Jason Kottke and the Silkscreen Project Authors'],
      ['', 'SIL Open Font License 1.1 (fonts/OFL.txt in the game folder)'],
      ['Art', 'Made with imagegen2 (OpenAI) and nanogen (Google Gemini)'],
      ['Music, sound, voices', 'Generated with ElevenLabs'],
      ['Thanks', 'Every survivor who went down so the next one knew more'],
    ];
    let y = 82;
    drawPanel(view.W / 2 - 220 < 6 ? 6 : view.W / 2 - 220, 72, Math.min(440, view.W - 12), 158, 0.92);
    for (const [a, b] of L) {
      if (a) text(a.toUpperCase(), view.W / 2, y, PAL.yellow, 'center');
      for (const ln of wrap(b, Math.min(420, view.W - 30))) { y += a ? 9 : 0; text(ln, view.W / 2, y, PAL.white, 'center'); if (!a) y += 0; }
      y += 12;
    }
    this.board.draw();
  }
}

// ------------------------------------------------------------ How to play
export class HowToScreen {
  constructor(app, { back, under }) { this.app = app; this.name = 'howto'; this.back = back; this.under = under; this.t = 0; this.board = new Board({ armAfter: 0.2 }); }
  update(dt) { this.t += dt; if (backPressed() || input.pressed('pause')) { this.back(); return; } this.board.update(dt, [{ id: 'back', label: 'Got it', x: view.W - 88, y: touchUI() ? 268 - TAP() : 250, w: 80, h: tapH(15), act: () => this.back() }]); }
  vignette(i, x, y, w, h) {
    const t = this.t, g = ctx2d();
    drawPanel(x, y, w, h, 0.95);
    // the little scene stays inside its panel (a kicked door flies off the edge)
    g.save(); g.beginPath(); g.rect(x + 3, y + 3, w - 6, h - 6); g.clip();
    const fy = y + h - 30; // floor line
    rect(x + 4, y + 4, w - 8, fy - y - 4, '#3a2a22');
    rect(x + 4, fy, w - 8, 3, '#1a1210');
    const door = item('common/door')?.img, ajar = item('common/door-ajar')?.img;
    const dx = x + w / 2 + (i === 0 ? -9 : 6); // (Listen keeps room for who's heard)
    const touch = input.family() === 'touch';
    const cap = [
      ['LISTEN', touch ? 'Stick down: listen' : 'Hold {down}: listen'],
      ['EASE IT OPEN', touch ? 'Use: quiet, a peek' : '{use}: quiet, a peek'],
      ['KICK IT IN', touch ? 'Kick: stuns. Loud!' : '{kick}: stuns. Loud!'],
      ['TAKEDOWN', touch ? 'Use on a sleeper' : '{use} a sleeper'],
      ['BLACK BOX', ['Deaths map rooms', 'Radios give tips']],             // (two set lines: each fits the narrowest vignette)
      ['RELAY LANDINGS', ['Flip the fuse box', 'Stow parts here']],
    ][i];
    if (i === 0) { // crouched by a door, a ring filling, muffled groans
      if (door) img(door, dx - 11, fy - 36);
      drawFrame('deuce', 'crouch-shoot', 0, dx - 16, fy, 1);
      const k = (t % 2) / 1.2;
      ring(dx - 1, fy - 26, 6, PAL.cyan, Math.min(1, k), 2);
      if (k >= 1) { // the outlines a listen leaves: red awake, cyan asleep
        const a = Math.min(1, (1.667 - k) / 0.25);
        drawHeard({ type: 'shambler', id: 1 }, { asleep: true, face: -1, vx: 0 }, dx + 21, fy, 0, a);
        drawHeard({ type: 'shambler', id: 2 }, { asleep: false, face: -1, vx: 0 }, dx + 41, fy, 0, a);
        text('Red: awake', x + w - 7, y + 9, '#ff6a5a', 'right');
      }
    } else if (i === 1) { // the door creaks ajar, a cone of light
      const k = (t % 2.4) / 2.4;
      if (k < 0.4) { if (door) img(door, dx - 11, fy - 36); } else if (ajar) img(ajar, dx - 11, fy - 39);
      if (k >= 0.4) { g.fillStyle = 'rgba(255,226,160,0.25)'; g.beginPath(); g.moveTo(dx, fy - 36); g.lineTo(dx + 40, fy); g.lineTo(dx, fy); g.fill(); drawFrame('shambler', 'idle', 0, dx + 26, fy, -1, { breathe: Math.floor(t * 1.2) % 2 }); }
      drawFrame('whisper', 'idle', 0, dx - 16, fy, 1, { breathe: Math.floor(t * 1.6) % 2 });
    } else if (i === 2) { // kick, the door flies
      const k = (t % 1.6) / 1.6;
      drawFrame('mags', 'kick', k < 0.15 ? 0 : k < 0.3 ? 1 : 2, dx - 16, fy, 1);
      if (k < 0.2) { if (door) img(door, dx - 11, fy - 36); }
      else if (door) { g.save(); g.translate(dx + (k - 0.2) * 60, fy - 18 - Math.sin((k - 0.2) * 4) * 10); g.rotate((k - 0.2) * 8); g.drawImage(door, -11, -18); g.restore(); }
      if (k > 0.2 && k < 0.6) text('WHAM!', dx + 14, y + 10, PAL.white, 'center', PAL.red, 1);
      drawFrame('shambler', 'idle', 0, dx + 34, fy, -1, { rot: k > 0.25 ? Math.sin(t * 14) * 0.12 : 0 });
    } else if (i === 3) { // a sleeper, Zzz, the takedown: a stomp from above (Deuce's heel-drop)
      const k = (t % 2.2) / 2.2;
      const zx = dx + 8;
      if (k < 0.62) { drawFrame('shambler', 'idle', 0, zx, fy, -1, { sy: 0.8, rot: 0.22, sx: 1.05 }); text('z', zx + 4 + k * 6, y + 14 - k * 6, '#c8d8ff'); text('Z', zx + 9, y + 9, '#c8d8ff'); }
      else drawFrame('shambler', 'idle', 0, zx, fy + 2, -1, { sy: 0.45, rot: 0.5, sx: 1.1 });
      const hasTd = !!anim('deuce', 'takedown');
      if (k < 0.35) drawFrame('deuce', 'run', frameAt(anim('deuce', 'run'), t), dx - 22 + k * 40, fy, 1);
      else if (k < 0.62 && hasTd) { const fr = k < 0.45 ? 0 : k < 0.55 ? 1 : 2; drawFrame('deuce', 'takedown', fr, zx - 8, fy - (fr === 1 ? 4 : 0), 1); }
      else drawFrame('deuce', k < 0.62 ? 'kick' : 'idle', 2, zx - 10, fy, 1);
      if (k >= 0.55 && k < 0.75) { text('THUD', zx, y + 10, PAL.white, 'center', '#3a4a2a'); for (let q = 0; q < 4; q++) rect(zx - 8 + q * 5 + Math.round((k - 0.55) * 20) * (q < 2 ? -1 : 1), fy - 1 - q % 2, 2, 1, '#8a7a6a'); }
    } else if (i === 4) { // the radio monitor with a map strip
      const m = uiArt('radio-monitor');
      if (m?.img) { const S = m.size[0] >= 128 ? 0.5 : 1; g.save(); g.imageSmoothingEnabled = false; g.drawImage(m.img, x + w / 2 - m.size[0] * S / 2, y + 6, m.size[0] * S, m.size[1] * S); g.restore();
        const sc = m.screen, sx0 = x + w / 2 - m.size[0] * S / 2 + sc.x * S, sy0 = y + 6 + sc.y * S;
        rect(sx0, sy0, sc.w * S, sc.h * S, '#06120c');
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) rect(sx0 + 2 + c * 8, sy0 + 3 + r * 6, 7, 4, (r * 4 + c) <= Math.floor(t * 3) % 16 ? '#4a9a5a' : '#12301a');
        rect(sx0 + 2 + 3 * 8 + 2, sy0 + 3 + 1, 3, 2, PAL.white);
      }
      // a reception radio: tune in for a tip
      { const rd = item('getaway/radio'); if (rd?.img) { const rx = x + w - 20; img(rd.img, rx - 7, fy - 23); const k = (t * 1.1) % 1; g.globalAlpha = 0.8 * (1 - k); for (const r of [4 + k * 6, 8 + k * 6]) for (let a = -1.1; a <= 1.1; a += 0.25) rect(rx + 2 + Math.round(Math.sin(a) * r), fy - 23 - Math.round(Math.cos(a) * r), 1, 1, PAL.cyan); g.globalAlpha = 1; } }
    } else if (i === 5) { // fuse box flips, elevator
      const on = Math.floor(t / 1.2) % 2;
      const fb = item(on ? 'common/fuse-box-on' : 'common/fuse-box');
      if (fb?.img) img(fb.img, dx - 30, fy - 46 + (on ? -2 : 0));
      const ed = tile(0, 'elevator-door');
      if (ed?.img) img(ed.img, dx + 4, fy - ed.img.height);
      if (on) text('POWER!', dx - 24, y + 9, PAL.green, 'center');
      // the parcel hatch beside the elevator, a vehicle part on its way in
      { const hx = dx + 34, hy = fy - 30; rect(hx - 6, hy, 12, 14, '#5a6070'); frame(hx - 6, hy, 12, 14, '#8a8f9c'); rect(hx - 5, hy + 1, 10, 9, '#05070c'); spanner(hx - 2, hy + 17, 1, PART_COL); const k = (t % 1.6) / 1.6; if (k < 0.7) drawPart('V1', hx - 22 + k * 30, fy - 8 - Math.sin(k / 0.7 * Math.PI) * 14); }
      drawHeroPose('deuce', on ? 'victory' : 'idle', dx - 12, fy, 1, t);
    }
    g.restore();
    text(cap[0], x + w / 2, fy + (Array.isArray(cap[1]) ? 5 : 6), PAL.yellow, 'center', PAL.ink);
    // the description, wrapped by measured width (key caps included)
    const lines = Array.isArray(cap[1]) ? cap[1].slice() : []; let cur = '';
    if (!Array.isArray(cap[1])) for (const wd of cap[1].split(' ')) { const t2 = cur ? `${cur} ${wd}` : wd; if (cur && promptLine(t2, 0, 0, PAL.white, 'left', true) > w - 6) { lines.push(cur); cur = wd; } else cur = t2; }
    if (cur) lines.push(cur);
    const set = Array.isArray(cap[1]); // (two set lines sit tighter, clear of the panel's edge)
    lines.slice(0, 2).forEach((l, k) => promptLine(l, x + w / 2, fy + (set ? 13 : 15) + k * (set ? 8 : 10), PAL.white, 'center'));
  }
  controls() {
    const fam = input.family();
    if (fam === 'touch') return [
      ['Move', 'Left thumb: the stick'], ['Fire', 'The big button, right'], ['Jump, Kick, Special', 'In the row beside it'],
      ['Use', 'Shows what it will do'], ['Way up', 'Hold Use or the stick up'], ['Crouch / listen', 'Stick down (at a door)'],
      ['Swap weapon', 'Tap the found weapon'], ['Grenade', 'Its button, when carrying'], ['Overload (hold)', 'Pause, then hold it'], ['Map / Pause', 'Top right'],
    ];
    if (fam === 'keyboard') return [
      ['Move', ['left', 'right']], ['Use', ['use']], ['Crouch / listen', ['down']], ['Jump', ['jump']], ['Fire', ['fire']], ['Kick / takedown', ['kick']],
      ['Special', ['special']], ['Swap weapon', ['swap']], ['Grenade', ['grenade']], ['Overload (hold)', ['overload']], ['Map', ['map']], ['Show controls', ['hints']], ['Mute', ['mute']], ['Pause', ['pause']],
    ];
    return [
      ['Move', '{move}'], ['Jump', '{jump}'], ['Fire', '{fire}'], ['Kick / takedown', '{kick}'], ['Use', '{use}'], ['Special', '{special}'],
      ['Crouch / listen', 'hold {down}'], ['Way up', 'hold {use}'], ['Swap weapon', '{swap} / tap {overload}'], ['Grenade', '{grenade}'], ['Overload', '{overload}'], ['Map', '{map}'], ['Pause', '{pause}'],
      ...(window.gameReport?.shown?.() ? [['Report a bug', `hold ${padName(fam, 8)}`]] : []),
    ];
  }
  // The keyboard: the two layouts side by side, from the live bindings.
  drawKeys(cx, y, cw) {
    const p = currentPreset();
    const heads = p === 'Both' ? ['WASD', 'ARROWS'] : p === 'WASD' ? ['WASD', ''] : p === 'Arrows' ? ['ARROWS', ''] : ['KEYS', ''];
    const c1 = cx + cw - 61, c2 = cx + cw - 24;
    text(heads[0], c1, y, PAL.cyan, 'center'); text(heads[1], cx + cw - 9, y, PAL.cyan, 'right'); // ARROWS stays inside the frame
    y += 10;
    const cap = (codes, x) => {
      const names = codes.filter(Boolean).map(keyLabel);
      if (!names.length) return;
      const ws = names.map((n) => textWidth(n) + 6), W = ws.reduce((a, b) => a + b, 0) + (names.length - 1);
      let xx = Math.round(x - W / 2);
      names.forEach((n, i) => { keycapName(n, xx, y - 2, 'keyboard'); xx += ws[i] + 1; });
    };
    for (const [name, acts] of this.controls()) {
      text(name, cx + 6, y, PAL.grey);
      const k0 = acts.map((a) => controls.keys(a)[0]), k1 = acts.map((a) => controls.keys(a)[1]);
      const single = acts.every((a) => controls.keys(a).length === 1);
      if (single && p === 'Both') cap(k0, (c1 + c2) / 2); // B, M, H: the same in both
      else { cap(k0, c1); if (k1.every(Boolean)) cap(k1, c2); }
      y += 11; // (11, not 12: Grenade made it 14 rows, issue #14)
    }
    text('E and Space work too', cx + cw / 2, y + 1, '#8a90a0', 'center');
    text('Keys: Settings > Controls', cx + cw / 2, y + 10, '#8a90a0', 'center');
  }
  draw() {
    backdrop(this.under, 0.96); // the HUD's bright words must not ghost through
    text('HOW TO PLAY', 12, 10, PAL.orange, 'left', PAL.ink, 2);
    const fam = input.family();
    text(fam === 'touch' ? 'Touch' : fam === 'keyboard' ? 'Keyboard' : fam === 'ps' ? 'PlayStation controller' : fam === 'xbox' ? 'Xbox controller' : 'Controller', view.W - 10, 12, PAL.grey, 'right');
    // the controls panel is wide enough for the Controls screen's own names ("Kick / takedown")
    const cw = 166, gx = 5, gy = 30, vw = Math.floor((view.W - cw - 17) / 3), vh = 104;
    for (let i = 0; i < 6; i++) this.vignette(i, gx + (i % 3) * (vw + 2), gy + Math.floor(i / 3) * (vh + 4), vw, vh);
    // issue #15: what the Overload is for, under the scenes
    { const oy = gy + 2 * vh + 8, ow = 3 * vw + 4; rect(gx, oy - 2, ow, 22, 'rgba(10,13,22,0.85)');
      wrap('OVERLOAD (hold): the black box scans this floor for the next survivor, then blows. This one dies.', ow - 8).slice(0, 2).forEach((l, k) => text(l, gx + 4, oy + 1 + k * 9, PAL.white)); }
    const cx = view.W - cw - 5;
    drawPanel(cx, gy, cw, touchUI() ? 268 - TAP() - 4 - gy : 214, 0.95);
    text('CONTROLS', cx + cw / 2, gy + 8, PAL.yellow, 'center');
    let y = gy + 20;
    // touch: each control's name over what to do, both left-aligned (the words are long)
    if (fam === 'touch') {
      // rows close up on short phones so the last line sits inside the panel, clear of its border
      const list = this.controls(), bottom = 268 - TAP() - 4;
      const step = Math.max(16, Math.min(19, Math.floor((bottom - 22 - y) / list.length)));
      for (const [a, b] of list) { text(a, cx + 8, y, PAL.grey); text(b, cx + 8, y + 8, PAL.white); y += step; }
      this.board.draw();
      if (y + 2 <= bottom - 12) text('Dying is how you scout', cx + cw / 2, Math.max(y + 2, bottom - 14), PAL.cyan, 'center');
      return;
    }
    if (fam === 'keyboard') { this.drawKeys(cx, y, cw); this.board.draw(); return; }
    for (const [a, b] of this.controls()) {
      text(a, cx + 8, y, PAL.grey);
      if (b.includes('{') || /^[A-Z]$|Ctrl/.test(b)) {
        if (b.includes('{')) promptLine(b, cx + cw - 8, y, PAL.white, 'right');
        else { text(b, cx + cw - 8, y, PAL.white, 'right'); }
      } else { const ls = wrap(b, 80); ls.forEach((l, k) => text(l, cx + cw - 8, y + k * 8, PAL.white, 'right')); y += (ls.length - 1) * 8; }
      y += 13;
    }
    if (fam === 'touch') text('Dying is how you scout', cx + cw / 2, Math.max(y + 2, 268 - TAP() - 16), PAL.cyan, 'center');
    this.board.draw();
  }
}
