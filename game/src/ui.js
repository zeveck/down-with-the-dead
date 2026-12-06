// ui.js: canvas menus that work by mouse, touch, keyboard and controller.
// A menu's buttons are listed for the debug hook (__game.buttons()).
import { text, rect, frame, PAL, textWidth, ring, nine, view } from './render.js';
import { ui } from './assets.js';
import { input } from './input.js';
import { audio } from './audio.js';

export const pointer = { down: null, up: null, x: -1, y: -1, held: false, wheel: 0 }; // logical coords, set by main.js

// Press to continue (Signal Lost, the first-death map tip): nothing happens
// until the prompt shows (at time 'at'); then only a fresh press counts.
// Buttons still held from before (the death, a mash) are blocked when it
// arms, and a tap only counts if its touch started after that.
const GATE_ACTIONS = ['confirm', 'jump', 'fire', 'kick', 'use', 'special', 'back', 'pause', 'left', 'right', 'up', 'down', 'navU', 'navD', 'navL', 'navR', 'map'];
export class PressGate {
  constructor(at) { this.at = at; this.armed = false; this.touchStarted = false; }
  // true on the frame the press lands
  update(t) {
    if (!this.armed) { if (t >= this.at) { this.armed = true; input.block(); pointer.down = pointer.up = null; } return false; }
    if (pointer.down) this.touchStarted = true;
    if (GATE_ACTIONS.some((a) => input.pressed(a)) || (pointer.up && this.touchStarted)) { input.block(); pointer.up = null; return true; }
    return false;
  }
  // the device-aware prompt
  get label() { const f = input.family(); return f === 'touch' ? 'Tap to continue' : f === 'keyboard' ? 'Press any key' : 'Press any button'; }
}
let shown = []; // buttons drawn this frame
export const buttonsShown = () => shown.map((b) => ({ label: b.label, x: b.x, y: b.y, w: b.w, h: b.h, ...(b.id != null ? { id: b.id } : {}), ...(b.focus ? { focus: true } : {}) }));
export function beginFrame() { shown = []; }

// Touch screens get tap targets at least 44 CSS px tall (in logical px).
export const touchUI = () => input.touchSeen;
// A screen waiting on its sounds for more than about a second: a small "…" in the bottom right.
export function waitDots() { const x = view.W - (view.safeR || 0) - 8, y = 270 - (view.safeB || 0) - 12; rect(x - 12, y - 3, 14, 11, 'rgba(10,13,22,0.75)'); text('…', x - 5, y, PAL.grey, 'center', null); }
export const TAP = () => Math.ceil(44 * (view.dpr || 1) / (view.scale || 1) - 0.05);
export const tapH = (h) => (touchUI() ? Math.max(h, TAP()) : h);

// The nearest pressable thing from cur in direction d ('left'|'right'|'up'|'down').
export function nearest(items, cur, d) {
  const pool = items.filter((i) => !i.disabled && !i.noNav && i !== cur);
  if (!cur) return pool[0] || null;
  const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
  const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[d];
  let best = null, bs = Infinity;
  for (const it of pool) {
    const ix = it.x + it.w / 2, iy = it.y + it.h / 2;
    // edge gaps, so a wide button next to small ones is still "right of" them
    const gx = dx ? (dx > 0 ? it.x - (cur.x + cur.w) : cur.x - (it.x + it.w)) : 0;
    const gy = dy ? (dy > 0 ? it.y - (cur.y + cur.h) : cur.y - (it.y + it.h)) : 0;
    const along = dx ? ix - cx : iy - cy;
    if (along * (dx || dy) <= 2) continue;
    if ((dx && gx < -cur.w / 2) || (dy && gy < -cur.h / 2)) continue;
    // lined up (their spans overlap across the move): barely counts, so a full-width row
    // above two half buttons reaches them instead of skipping to the next full row
    const over = dx ? it.y < cur.y + cur.h && cur.y < it.y + it.h : it.x < cur.x + cur.w && cur.x < it.x + it.w;
    const ortho = (dx ? Math.abs(iy - cy) : Math.abs(ix - cx)) * (over ? 0.05 : 1);
    const sc = Math.max(0, dx ? gx : gy) + Math.abs(along) * 0.1 + ortho * 2;
    if (sc < bs) { bs = sc; best = it; }
  }
  return best;
}
export function buttonsShownPush(label, x, y, w, h) { shown.push({ label, x, y, w, h }); }

export class Menu {
  // items: [{ label, act, hold: seconds?, disabled?, value?: () => string }]
  // touch: { cols, w (column width), x?, y, gap, wide: [labels] } lays the
  // menu out as a grid of tap-sized buttons on touch screens.
  constructor(items, { x, y, w = 150, h = 16, gap = 4, align = 'center', armAfter = 0, touch = null } = {}) {
    this.items = items; this.focus = 0; this.x = x; this.y = y; this.w = w; this.h = h; this.gap = gap; this.align = align; this.touch = touch;
    this.age = 0; this.armAfter = armAfter; this.holdT = 0; this.pressedItem = null;
    while (this.items[this.focus]?.disabled) this.focus++;
  }
  get grid() { return !!(this.touch && touchUI()); }
  rects() {
    const X = typeof this.x === 'function' ? this.x() : this.x; // follows the screen's width
    if (this.grid) {
      const T = this.touch, h = TAP(), gap = T.gap ?? 4, cols = T.cols ?? 2, cw = T.w ?? this.w;
      const tx = T.x ? (typeof T.x === 'function' ? T.x() : T.x) : X;
      const tw = cols * cw + (cols - 1) * gap, left = Math.round(tx - tw / 2);
      const Y = typeof T.y === 'function' ? T.y() : (T.y ?? this.y);
      // T.order (label prefixes) places the buttons in another order on touch;
      // the result stays indexed by item
      const rank = (it) => { const k = (T.order || []).findIndex((l) => it.label.startsWith(l)); return k < 0 ? 99 : k; };
      const seq = this.items.map((it, i) => ({ it, i })).sort((a, b) => rank(a.it) - rank(b.it) || a.i - b.i);
      const out = []; let col = 0, row = 0;
      seq.forEach(({ it, i }) => {
        const wide = (T.wide || []).some((l) => it.label.startsWith(l));
        if (wide) { if (col) { row++; col = 0; } out[i] = { it, i, x: left, y: Y + row * (h + gap), w: tw, h }; row++; return; }
        out[i] = { it, i, x: left + col * (cw + gap), y: Y + row * (h + gap), w: cw, h };
        if (++col === cols) { col = 0; row++; }
      });
      return out;
    }
    return this.items.map((it, i) => ({ it, i, x: this.align === 'center' ? X - this.w / 2 : X, y: this.y + i * (this.h + this.gap), w: this.w, h: this.h }));
  }
  move(d) {
    const n = this.items.length;
    for (let k = 0; k < n; k++) { this.focus = (this.focus + d + n) % n; if (!this.items[this.focus].disabled) break; }
    audio.play('ui');
  }
  update(dt) {
    this.age += dt;
    const nav = input.nav();
    if (nav || input.pressed('confirm')) this.keyUsed = true;
    const it0 = this.items[this.focus];
    if (this.grid && nav && !(it0?.onSide && (nav === 'left' || nav === 'right'))) {
      const rs = this.rects().map((r) => ({ ...r, disabled: r.it.disabled }));
      const nx = nearest(rs, rs[this.focus], nav);
      if (nx) { this.focus = nx.i; audio.play('ui'); }
    } else {
      if (nav === 'up') this.move(-1);
      if (nav === 'down') this.move(1);
    }
    const it = this.items[this.focus];
    if (it?.onSide && (nav === 'left' || nav === 'right')) { it.onSide(nav === 'left' ? -1 : 1); audio.play('ui'); }
    const armed = this.age >= this.armAfter;
    // pointer
    if (pointer.down) {
      for (const r of this.rects()) if (hit(r, pointer.down) && !r.it.disabled) { this.focus = r.i; this.pressedItem = r.i; this.pointerHeld = true; }
    }
    if (pointer.up && this.pointerHeld) {
      this.pointerHeld = false;
      const r = this.rects()[this.pressedItem];
      if (r && hit(r, pointer.up) && armed && !r.it.hold) { this.fire(r.it); this.pressedItem = null; return; }
      this.pressedItem = null; this.holdT = 0;
    }
    if (!it || it.disabled) return;
    if (it.hold) {
      const holding = (input.held('confirm') && !input.held('jump')) || input.held('confirm') || (this.pointerHeld && this.pressedItem === this.focus);
      if (holding && armed) { this.holdT += dt; if (this.holdT >= it.hold) { this.holdT = 0; this.fire(it); } }
      else this.holdT = 0;
      return;
    }
    if (armed && input.pressed('confirm')) this.fire(it);
  }
  fire(it) { audio.play('select'); it.act(); }
  draw() {
    const sf = !touchUI() || this.keyUsed || input.last === 'gamepad'; // as Board: no ring on touch until keys or a pad
    for (const r of this.rects()) {
      const on = r.i === this.focus, f = on && sf;
      const it = r.it;
      const down = this.pointerHeld && this.pressedItem === r.i;
      drawButton(r.x, r.y, r.w, r.h, f, down, it.disabled);
      // a hold fills the whole button, left to right, as it charges
      if (it.hold && on && this.holdT > 0) { const k = Math.min(1, this.holdT / it.hold); rect(r.x + 2, r.y + 2, Math.round((r.w - 4) * k), r.h - 4, `rgba(224,58,42,${(0.45 + 0.3 * k).toFixed(2)})`); rect(r.x + 2 + Math.round((r.w - 4) * k) - 1, r.y + 2, 1, r.h - 4, PAL.yellow); }
      const label = it.value ? `${it.label}: ${it.value()}` : it.label;
      text(it.onSide ? `< ${label} >` : label, r.x + r.w / 2, r.y + Math.round((r.h - 5) / 2) + (down ? 1 : 0), it.disabled ? '#5a6070' : f ? PAL.yellow : PAL.white, 'center', PAL.ink);
      shown.push({ label, x: r.x, y: r.y, w: r.w, h: r.h, ...(on ? { focus: true } : {}), ...(on && !f ? { ring: false } : {}) });
    }
  }
}
export function hit(r, p) { return p && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

// A single tappable button drawn on the canvas (HUD pause/map are HTML).
export function button(label, x, y, w, h, focused = false) {
  drawButton(x, y, w, h, focused);
  text(label, x + w / 2, y + Math.round((h - 5) / 2), focused ? PAL.yellow : PAL.white, 'center', PAL.ink);
  shown.push({ label, x, y, w, h });
  return { x, y, w, h };
}

// The 9-slice button art (plain, focused, pressed).
export function drawButton(x, y, w, h, focused = false, down = false, disabled = false) {
  const b = ui(down ? 'button-pressed' : focused ? 'button-focus' : 'button');
  if (b?.img) nine(b.img, b.nineSlice, x, y, w, h, disabled ? 0.5 : 1);
  else { rect(x, y, w, h, focused ? 'rgba(255,138,42,0.92)' : 'rgba(18,26,46,0.9)'); frame(x, y, w, h, focused ? PAL.yellow : '#3a4258'); }
}
// The 9-slice panel art.
export function drawPanel(x, y, w, h, alpha = 1) {
  const p = ui('panel');
  if (p?.img) nine(p.img, p.nineSlice, x, y, w, h, alpha);
  else { rect(x, y, w, h, 'rgba(10,13,22,0.88)'); frame(x, y, w, h, PAL.orange); }
}

// ---------------------------------------------------------------- Board
// A screen's pressable things laid out anywhere (grids, rows, tabs). Focus
// moves by direction to the nearest item that way; mouse and touch press
// them; confirm presses the focused one. Items are passed in each update
// (so they can follow the screen width and scrolling); focus is kept by id.
// item: { id, x, y, w, h, label?, act?, hold? (s, press-and-hold),
//         repeat? (s, held repeats), onSide?(d), onDrag?(px, r),
//         disabled?, draw?(r, focused, down), noNav? }
export class Board {
  constructor({ armAfter = 0.15, focus = null } = {}) { this.focus = focus; this.age = 0; this.armAfter = armAfter; this.down = null; this.holdT = 0; this.repT = 0; this.items = []; }
  get(id) { return this.items.find((i) => i.id === id); }
  focused() { return this.get(this.focus); }
  setFocus(id) { if (this.get(id) && !this.get(id).disabled) this.focus = id; }
  nav(d) {
    const cur = this.focused();
    const best = nearest(this.items, cur, d);
    if (best) { this.focus = best.id; return true; }
    return false;
  }
  update(dt, items) {
    this.items = items;
    this.age += dt;
    if (this.focus == null || !this.focused() || this.focused().disabled) { const f = items.find((i) => !i.disabled && !i.noNav); this.focus = f ? f.id : null; }
    const armed = this.age >= this.armAfter;
    const n = input.nav();
    if (n || input.pressed('confirm')) this.keyUsed = true; // keys or a pad: show where the focus is
    let it = this.focused();
    if (n) {
      if (it?.onSide && (n === 'left' || n === 'right')) { it.onSide(n === 'left' ? -1 : 1); audio.play('ui'); }
      else if (this.nav(n)) { audio.play('ui'); this.onMove?.(this.focused()); }
    }
    it = this.focused();
    // pointer
    if (pointer.down) {
      const r = items.find((i) => !i.disabled && !i.noHit && hit(i, pointer.down));
      if (r) { this.focus = r.id; this.down = r.id; this.holdT = 0; this.repT = 0; this.pressedAt = { ...pointer.down }; this.heldPresses = 0; }
    }
    const pdown = this.down != null ? this.get(this.down) : null;
    // a drag acts when the pointer moves (a whole pixel), not every frame it's held
    if (pdown && pointer.held && pdown.onDrag && (pointer.down || Math.abs(pointer.x - (this.dragX ?? -1e9)) >= 1)) { this.dragX = pointer.x; pdown.onDrag(pointer.x, pdown); }
    if (!pointer.held) this.dragX = null;
    if (pointer.up && this.down != null) {
      const r = this.get(this.down);
      this.down = null;
      const moved = this.pressedAt && Math.hypot(pointer.up.x - this.pressedAt.x, pointer.up.y - this.pressedAt.y) > 8;
      if (r && hit(r, pointer.up) && armed && !r.hold && !(r.repeat && this.heldPresses) && !r.onDrag && !(moved && r.scrolls)) this.press(r);
      this.holdT = 0;
    }
    if (this.down != null && !pointer.held) this.down = null;
    if (!it || it.disabled) return;
    const kbHeld = input.held('confirm');
    const moved = this.pressedAt && Math.hypot(pointer.x - this.pressedAt.x, pointer.y - this.pressedAt.y) > 8;
    const pHeld = this.down === it.id && pointer.held && !moved;
    if (it.hold) {
      if ((kbHeld || pHeld) && armed) { this.holdT += dt; if (this.holdT >= it.hold) { this.holdT = 0; this.press(it); } }
      else this.holdT = 0;
      return;
    }
    if (it.repeat) {
      if (armed && input.pressed('confirm')) { this.press(it); this.repT = 0; return; }
      if ((kbHeld || pHeld) && armed) { this.repT += dt; if (this.repT >= it.repeat) { this.repT = 0; this.press(it); if (pHeld) this.heldPresses++; } }
      else this.repT = 0;
      return;
    }
    if (armed && input.pressed('confirm')) this.press(it);
  }
  press(it) { if (!it.silent) audio.play('select'); it.act?.(it); }
  isDown(it) { return this.down === it.id && pointer.held; }
  // On touch the focus ring stays hidden until keys or a pad are used (it read as "selected")
  showFocus() { return !touchUI() || this.keyUsed || input.last === 'gamepad'; }
  draw(items = this.items) {
    const sf = this.showFocus();
    for (const r of items) {
      const on = r.id === this.focus, f = on && sf, down = this.isDown(r);
      if (r.draw) r.draw(r, f, down);
      else {
        drawButton(r.x, r.y, r.w, r.h, f, down, r.disabled);
        const label = r.value ? `${r.label}: ${r.value()}` : r.label;
        text(r.onSide ? `< ${label} >` : label, r.x + r.w / 2, r.y + Math.round((r.h - 5) / 2) + (down ? 1 : 0), r.disabled ? '#5a6070' : f ? PAL.yellow : PAL.white, 'center', PAL.ink);
        if (r.hold && on && this.holdT > 0) rect(r.x + 1, r.y + r.h - 3, (r.w - 2) * Math.min(1, this.holdT / r.hold), 2, PAL.red);
        if (r.badge) { rect(r.x + r.w - 6, r.y - 2, 7, 7, PAL.ink); rect(r.x + r.w - 5, r.y - 1, 5, 5, PAL.green); }
      }
      if (r.label != null && !r.noHit) shown.push({ label: r.value ? `${r.label}: ${r.value()}` : r.label, x: r.x, y: r.y, w: r.w, h: r.h, id: r.id, ...(on ? { focus: true } : {}), ...(f ? {} : on ? { ring: false } : {}) });
    }
  }
}

// ---------------------------------------------------------------- prompts
// A control's name on the device in use, drawn as a key cap, a coloured
// PlayStation shape (drawn in code, not text), or a lettered pad button.
const PS = { '✕': '#8fb8ff', '○': '#ff7a7a', '□': '#ff9ae0', '△': '#5fe0a8' };
export function psShape(ch, cx, cy, col = PS[ch] || PAL.white) {
  if (ch === '✕') { for (let i = -3; i <= 3; i++) { rect(cx + i, cy + i, 1, 1, col); rect(cx + i, cy - i, 1, 1, col); } }
  else if (ch === '○') ring(cx, cy, 3, col, 1, 1);
  else if (ch === '□') frame(cx - 3, cy - 3, 7, 7, col);
  else if (ch === '△') { for (let i = 0; i < 6; i++) { rect(cx - Math.floor(i / 2) - 0, cy - 3 + i, 1, 1, col); rect(cx + Math.floor(i / 2), cy - 3 + i, 1, 1, col); } rect(cx - 3, cy + 2, 7, 1, col); }
}
// Draws the cap for action `a` at (x, y) (top-left, 9 px tall); returns its width.
export function keycap(a, x, y) { return keycapName(input.label(a), x, y, input.family()); }
// A cap for a given name ("W", "←", "✕") in a family's style.
export function keycapName(name, x, y, fam = 'keyboard') {
  if (fam === 'touch') return touchCap(name, x, y);
  if (fam === 'ps' && PS[name]) {
    rect(x + 1, y, 7, 9, '#0a0d16'); rect(x, y + 1, 9, 7, '#0a0d16');
    psShape(name, x + 4, y + 4);
    return 9;
  }
  const w = textWidth(name) + 6;
  const round = fam === 'xbox' || fam === 'nintendo' || fam === 'ps';
  rect(x + (round ? 1 : 0), y, w - (round ? 2 : 0), 9, '#0a0d16');
  if (round) rect(x, y + 1, w, 7, '#0a0d16');
  frame(x, y, w, 9, round ? '#8a8f9c' : '#5a606e');
  const col = fam === 'xbox' ? ({ A: '#7bd84a', B: '#ff6a5a', X: '#6ab0ff', Y: '#ffd23f' }[name] || PAL.white) : PAL.white;
  text(name, x + 3, y + 2, col, 'left', null);
  return w;
}
// On touch a cap is the on-screen control itself: a round-ended button with
// its name ("USE", "KICK"; Use in the Use button's green), or the stick with
// a tiny arrow for "stick down" / "stick up" (the font has no arrows).
const TOUCH_STICK = { 'stick down': 1, 'stick up': -1 };
const touchCapW = (name) => (TOUCH_STICK[name] ? textWidth('stick') + 12 : textWidth(name) + 6);
function touchCap(name, x, y) {
  const w = touchCapW(name), stick = TOUCH_STICK[name];
  rect(x + 1, y, w - 2, 9, '#0a0d16'); rect(x, y + 1, w, 7, '#0a0d16');
  const col = name === 'Use' ? '#7bd84a' : stick ? '#ff8a2a' : '#c8a64a';
  rect(x + 1, y, w - 2, 1, col); rect(x + 1, y + 8, w - 2, 1, col); rect(x, y + 1, 1, 7, col); rect(x + w - 1, y + 1, 1, 7, col);
  if (!stick) { text(name, x + 3, y + 2, name === 'Use' ? '#b8f08a' : PAL.white, 'left', null); return w; }
  text('stick', x + 3, y + 2, PAL.white, 'left', null);
  stickArrow(x + w - 7, y + 2, stick, '#ffd23f');
  return w;
}
// a 5x5 arrow, down (dir 1) or up (-1), top-left at (x, y)
export function stickArrow(x, y, dir, col) {
  const rows = ['..#..', '..#..', '#####', '.###.', '..#..'];
  rows.forEach((r, j) => { for (let i = 0; i < 5; i++) if (r[i] === '#') rect(x + i, y + (dir > 0 ? j : 4 - j), 1, 1, col); });
}
// "{jump} Jump  {kick} Kick": text with caps; returns the width. measure=true only measures.
export function promptLine(s, x, y, color = PAL.white, align = 'left', measure = false) {
  const parts = String(s).split(/(\{\w+\})/).filter(Boolean);
  const wOf = (p) => { const m = p.match(/^\{(\w+)\}$/); if (!m) return textWidth(p) + 1; const name = input.label(m[1]); const fam = input.family(); return fam === 'touch' ? touchCapW(name) + 1 : fam === 'ps' && PS[name] ? 10 : textWidth(name) + 7; };
  const W = parts.reduce((t, p) => t + wOf(p), 0);
  if (measure) return W;
  let cx = Math.round(align === 'center' ? x - W / 2 : align === 'right' ? x - W : x);
  for (const p of parts) { const m = p.match(/^\{(\w+)\}$/); if (m) { keycap(m[1], cx, y - 2); } else text(p, cx, y, color, 'left', PAL.ink); cx += wOf(p); }
  return W;
}
// A slider (0..1) drawn on the canvas.
export function drawSlider(r, v, focused, label) {
  rect(r.x, r.y, r.w, r.h, focused ? 'rgba(255,138,42,0.25)' : 'rgba(10,13,22,0.7)');
  frame(r.x, r.y, r.w, r.h, focused ? PAL.yellow : '#3a4258');
  text(label, r.x + 4, r.y + 3, focused ? PAL.yellow : PAL.white, 'left', PAL.ink);
  const tx = r.x + 4, tw = r.w - 8, ty = r.y + r.h - 5;
  rect(tx, ty, tw, 2, '#2a3048'); rect(tx, ty, Math.round(tw * v), 2, PAL.orange);
  rect(tx + Math.round(tw * v) - 1, ty - 2, 3, 6, focused ? PAL.yellow : PAL.white);
  text(`${Math.round(v * 10)}`, r.x + r.w - 4, r.y + 3, PAL.grey, 'right', PAL.ink);
}
