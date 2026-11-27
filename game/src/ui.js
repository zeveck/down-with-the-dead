// ui.js: canvas menus that work by mouse, touch, keyboard and controller.
// A menu's buttons are listed for the debug hook (__game.buttons()).
import { text, rect, frame, PAL, textWidth, ring, nine } from './render.js';
import { ui } from './assets.js';
import { input } from './input.js';
import { audio } from './audio.js';

export const pointer = { down: null, up: null, x: -1, y: -1 }; // logical coords, set by main.js
let shown = []; // buttons drawn this frame
export const buttonsShown = () => shown.map((b) => ({ label: b.label, x: b.x, y: b.y, w: b.w, h: b.h }));
export function beginFrame() { shown = []; }

export class Menu {
  // items: [{ label, act, hold: seconds?, disabled?, value?: () => string }]
  constructor(items, { x, y, w = 150, h = 16, gap = 4, align = 'center', armAfter = 0 } = {}) {
    this.items = items; this.focus = 0; this.x = x; this.y = y; this.w = w; this.h = h; this.gap = gap; this.align = align;
    this.age = 0; this.armAfter = armAfter; this.holdT = 0; this.pressedItem = null;
    while (this.items[this.focus]?.disabled) this.focus++;
  }
  rects() {
    const X = typeof this.x === 'function' ? this.x() : this.x; // follows the screen's width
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
    if (nav === 'up') this.move(-1);
    if (nav === 'down') this.move(1);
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
    for (const r of this.rects()) {
      const f = r.i === this.focus;
      const it = r.it;
      const down = this.pointerHeld && this.pressedItem === r.i;
      drawButton(r.x, r.y, r.w, r.h, f, down, it.disabled);
      const label = it.value ? `${it.label}: ${it.value()}` : it.label;
      text(it.onSide ? `< ${label} >` : label, r.x + r.w / 2, r.y + Math.round((r.h - 5) / 2) + (down ? 1 : 0), it.disabled ? '#5a6070' : f ? PAL.yellow : PAL.white, 'center', PAL.ink);
      if (it.hold && f && this.holdT > 0) { rect(r.x + 1, r.y + r.h - 3, (r.w - 2) * Math.min(1, this.holdT / it.hold), 2, PAL.red); }
      shown.push({ label, x: r.x, y: r.y, w: r.w, h: r.h });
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
