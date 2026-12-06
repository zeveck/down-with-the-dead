// screens/controls.js: Settings > Controls (gamegen's references/controls.md).
// Presets (WASD, Arrows, Both), each action's two keys and controller button,
// Pause fixed, swaps said out loud, Reset asks first. Choosing a slot listens
// only once the press that chose it is released; a controller button binds
// when it's released (holding the back button 1 s cancels, so does Escape).
import { text, rect, frame, PAL, view, wrap } from '../render.js';
import { input, controls, BINDINGS, PRESETS, currentPreset, applyPreset, keyLabel, padName, padFamily } from '../input.js';
import { Board, pointer, drawPanel, drawButton, psShape, tapH, touchUI, TAP } from '../ui.js';
import { audio } from '../audio.js';
import { backdrop } from './front.js';

const ORDER = ['left', 'right', 'use', 'down', 'jump', 'fire', 'kick', 'special', 'swap', 'grenade', 'overload', 'map', 'hints', 'mute', 'pause'];
const NAME = (a) => BINDINGS[a].name;
const PS = ['✕', '○', '□', '△'];
const MODIFIERS = ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight'];

export class ControlsScreen {
  constructor(app, { back, under }) {
    this.app = app; this.name = 'controls'; this.back = back; this.under = under;
    this.board = new Board({ armAfter: 0.2, focus: `pre:${currentPreset()}` }); // the current preset (Custom: the first)
    this.listen = null; // { a, kind: 'keys'|'pad', slot, armed, down: { i, t } }
    this.msg = ''; this.msgCol = PAL.grey; this.scroll = 0; this.t = 0;
  }
  padFam() { return input.padId ? padFamily(input.padId) : 'xbox'; }
  say(s, col = PAL.white) { this.msg = s; this.msgCol = col; }
  // ------------------------------------------------------------ layout
  geo() {
    const T = touchUI();
    const rh = T ? TAP() + 2 : 13, top = T ? 56 + TAP() - 14 : 56;
    const bottomY = T ? 268 - TAP() : 246;
    const listH = bottomY - 20 - top; // room under the list for a two-line tip
    const W = Math.min(view.W - 16, T ? 440 : 380);
    const x0 = Math.round(view.W / 2 - W / 2);
    const cw = T ? 82 : 66, gap = 3;
    const cx = [x0 + W - 3 * cw - 2 * gap - 4, x0 + W - 2 * cw - gap - 4, x0 + W - cw - 4];
    return { T, rh, top, listH, W, x0, cw, cx, bottomY };
  }
  items() {
    const g = this.geo(), out = [];
    const preset = currentPreset();
    const pw = g.T ? 120 : 96, ph = tapH(14), py = 26;
    PRESETS.forEach((p, i) => out.push({ id: `pre:${p}`, label: p, x: Math.round(view.W / 2 - (3 * pw + 8) / 2 + i * (pw + 4)), y: py, w: pw, h: ph,
      draw: (r, f, d) => { drawButton(r.x, r.y, r.w, r.h, f, d); if (p === preset) frame(r.x - 1, r.y - 1, r.w + 2, r.h + 2, PAL.green); text(p === 'Both' ? 'Both (default)' : p, r.x + r.w / 2, r.y + Math.round((r.h - 5) / 2), f ? PAL.yellow : p === preset ? PAL.green : PAL.white, 'center', PAL.ink); },
      act: () => { if (this.listen) return; applyPreset(p); this.say(p === 'Both' ? 'Both layouts on: WASD and Arrows' : `${p} layout only${p === 'Arrows' ? ' (Space and E still work)' : ''}`, PAL.green); } }));
    // the list (scrolls on small screens)
    const max = Math.max(0, ORDER.length * g.rh - g.listH);
    this.scroll = Math.max(0, Math.min(max, this.scroll));
    ORDER.forEach((a, k) => {
      const y = g.top + k * g.rh - this.scroll;
      const vis = y >= g.top - 1 && y + g.rh - 1 <= g.top + g.listH + 1;
      const fixed = !!BINDINGS[a].fixed;
      for (let c = 0; c < 3; c++) {
        const kind = c < 2 ? 'keys' : 'pad', slot = c < 2 ? c : 0;
        out.push({ id: `${kind}:${a}:${slot}`, label: `${NAME(a)} ${kind === 'pad' ? 'button' : `key ${slot + 1}`}`, a, kind, slot, fixed, x: g.cx[c], y, w: g.cw, h: g.T ? TAP() : g.rh - 1, noHit: !vis, scrolls: true, disabled: fixed,
          draw: (r, f, d) => vis && this.drawCell(r, f, d),
          act: () => this.choose(a, kind, slot) });
      }
    });
    const bw = g.T ? 140 : 110, bh = tapH(15);
    out.push({ id: 'reset', label: 'Reset to defaults', x: Math.round(view.W / 2 - bw - 4), y: g.bottomY, w: bw, h: bh, act: () => this.askReset() });
    out.push({ id: 'back', label: 'Back', x: Math.round(view.W / 2 + 4), y: g.bottomY, w: bw, h: bh, act: () => this.back() });
    return out;
  }
  cellText(r) {
    if (r.kind === 'keys') { const ks = controls.keys(r.a); return ks[r.slot] ? keyLabel(ks[r.slot]) : ''; }
    const p = controls.pad(r.a)[0];
    return p == null ? '' : padName(this.padFam(), p);
  }
  drawCell(r, f, d) {
    const L = this.listen, mine = L && L.a === r.a && L.kind === r.kind && L.slot === r.slot;
    drawButton(r.x, r.y, r.w, r.h, f || mine, d, r.fixed);
    const ty = r.y + Math.round((r.h - 5) / 2);
    if (mine) { text(Math.floor(this.t * 3) % 2 ? '...' : (r.kind === 'pad' ? 'button?' : 'key?'), r.x + r.w / 2, ty, PAL.yellow, 'center', PAL.ink); return; }
    const s = this.cellText(r);
    if (r.kind === 'pad' && this.padFam() === 'ps' && PS.includes(s)) { psShape(s, r.x + r.w / 2, r.y + Math.floor(r.h / 2)); return; }
    text(s || '-', r.x + r.w / 2, ty, r.fixed ? '#7a8090' : !s ? '#5a6070' : f ? PAL.yellow : PAL.white, 'center', PAL.ink);
  }
  // ------------------------------------------------------------ listening
  choose(a, kind, slot) {
    if (BINDINGS[a].fixed) { this.say('Pause is fixed, so the menus are always reachable', PAL.grey); return; }
    const byPointer = !!pointer.up;
    const viaPad = input.last === 'gamepad' && !byPointer;
    this.listen = { a, kind, slot, armed: byPointer, viaPad, down: null };
    const B = padName(this.padFam(), 1);
    this.say(kind === 'pad' ? `${NAME(a)}: press a button (hold ${B} or Esc to cancel)`
      : `${NAME(a)}: press a key${slot === 1 ? ' (Delete: none)' : ''}, ${viaPad || input.padConnected ? `Esc or ${B} to cancel` : 'Esc to cancel'}`, PAL.yellow);
    input.releaseAll();
    input.capture = { key: (code, down) => this.onKey(code, down), pad: (i, down) => this.onPad(i, down) };
  }
  stop(msg, col) {
    this.listen = null; input.capture = null; input.block();
    if (msg) this.say(msg, col);
  }
  onKey(code, down) {
    const L = this.listen; if (!L) return;
    if (!down) { if (!L.viaPad) L.armed = true; return; } // the press that chose it is let go
    if (code === 'Escape') { this.stop('Cancelled', PAL.grey); return; }
    if (!L.armed) return;
    if (L.kind === 'pad') return; // a key while waiting for a button: ignored (Esc cancels)
    // Ctrl and Alt would turn game keys into browser shortcuts (Ctrl+W closes the tab)
    if (MODIFIERS.includes(code)) { this.stop(`${keyLabel(code)} can't be a game key (browser shortcuts)`, PAL.red); audio.play('ui'); return; }
    if (code === 'Delete' && L.slot === 1) {
      const ok = controls.clear(L.a, 1);
      this.stop(ok ? `${NAME(L.a)}: one key now` : `${NAME(L.a)} keeps its only key`, ok ? PAL.green : PAL.red);
      return;
    }
    this.bind('keys', code);
  }
  onPad(i, down) {
    const L = this.listen; if (!L) return;
    if (down) { L.down = { i, t: this.t }; return; }
    if (!L.armed) { L.armed = true; L.down = null; return; } // the button that chose it is let go
    if (!L.down || L.down.i !== i) return;
    if (i === 1 && this.t - L.down.t >= 1) { this.stop('Cancelled', PAL.grey); return; }
    // waiting for a key: the controller's back button (a tap) cancels; no other button does anything
    if (L.kind === 'keys') { if (i === 1) this.stop('Cancelled', PAL.grey); return; }
    this.bind('pad', i);
  }
  bind(kind, value) {
    const L = this.listen, a = L.a;
    const other = kind === 'keys' ? controls.bindKey(a, L.slot, value) : controls.bindPad(a, 0, value);
    const show = kind === 'keys' ? keyLabel(value) : padName(this.padFam(), value);
    if (other === false) {
      const owner = kind === 'keys' ? controls.keyAction(value) : controls.padAction(value);
      const why = owner && BINDINGS[owner]?.fixed ? `${show} is ${NAME(owner)}'s, and Pause is fixed`
        : owner ? `${show} is ${NAME(owner)}'s only ${kind === 'keys' ? 'key' : 'button'}: give it another first`
          : `${show} can't be used`;
      this.stop(why, PAL.red); audio.play('ui');
      return;
    }
    if (other) {
      const now = kind === 'keys' ? controls.keys(other).map(keyLabel) : controls.pad(other).map((p) => padName(this.padFam(), p));
      this.stop(`${show} was ${NAME(other)}'s; ${NAME(other)} now has ${now.length ? now.join(' and ') : 'nothing'}`, PAL.cyan);
    } else this.stop(`${NAME(a)}: ${show}`, PAL.green);
    audio.play('select');
  }
  askReset() {
    this.app.open('confirm', { lines: ['Reset every control?', 'Keys and buttons go back to the defaults', '(both keyboard layouts on)'], yes: 'Reset', onYes: () => { controls.reset(); this.say('Back to the defaults: both layouts on', PAL.green); this.app.setScreen(this); } });
  }
  // ------------------------------------------------------------ loop
  update(dt) {
    this.t += dt;
    if (this.listen) {
      if (pointer.up && this.listen.armed) { this.stop('Cancelled', PAL.grey); pointer.up = null; }
      else if (pointer.up) this.listen.armed = true;
      return;
    }
    if (input.pressed('back') || (input.pressed('pause') && !input.pressed('back'))) { this.back(); return; }
    const g = this.geo();
    // drag or wheel scrolls the list
    if (pointer.down && pointer.down.y > g.top && pointer.down.y < g.top + g.listH) this.drag = { y: pointer.down.y, s: this.scroll };
    if (this.drag && pointer.held) this.scroll = this.drag.s - (pointer.y - this.drag.y);
    if (!pointer.held) this.drag = null;
    if (pointer.wheel) this.scroll += pointer.wheel * 0.25;
    this.board.update(dt, this.items());
    // keep the focused row in view
    const f = this.board.focused();
    if (f && f.a) {
      const k = ORDER.indexOf(f.a), y = g.top + k * g.rh - this.scroll;
      if (y < g.top) this.scroll -= g.top - y;
      if (y + g.rh > g.top + g.listH) this.scroll += y + g.rh - (g.top + g.listH);
    }
  }
  draw() {
    backdrop(this.under?.name === 'settings' ? this.under.under : this.under, 0.7);
    const g = this.geo();
    drawPanel(g.x0 - 6, 4, g.W + 12, g.bottomY + tapH(15) + 6 - 4, 0.96);
    text('CONTROLS', view.W / 2, 10, PAL.orange, 'center', PAL.ink, 2);
    const its = this.board.items.length ? this.board.items : this.items();
    const preset = currentPreset();
    // column heads
    const hy = g.top - 9;
    const heads = preset === 'Both' ? ['WASD', 'Arrows'] : ['Key', 'Second key'];
    text(heads[0], g.cx[0] + g.cw / 2, hy, PAL.grey, 'center'); text(heads[1], g.cx[1] + g.cw / 2, hy, PAL.grey, 'center');
    text('Controller', g.cx[2] + g.cw / 2, hy, PAL.grey, 'center');
    if (preset === 'Custom') text('Custom', g.x0 + 4, hy, PAL.cyan);
    this.board.draw(its.filter((r) => !r.a));
    const c = this.app.g; c.save(); c.beginPath(); c.rect(g.x0 - 4, g.top - 1, g.W + 8, g.listH + 2); c.clip();
    ORDER.forEach((a, k) => {
      const y = g.top + k * g.rh - this.scroll;
      if (k % 2) rect(g.x0, y - 1, g.W, g.rh, 'rgba(255,255,255,0.04)');
      text(NAME(a) + (BINDINGS[a].fixed ? ' (fixed)' : ''), g.x0 + 4, y + Math.round((g.rh - 6) / 2), BINDINGS[a].fixed ? '#8a90a0' : PAL.white, 'left', PAL.ink);
    });
    this.board.draw(its.filter((r) => r.a));
    c.restore();
    // a list taller than its window: a scroll bar on the right and a fade where rows go on
    const full = ORDER.length * g.rh;
    if (full > g.listH + 1) {
      const max = full - g.listH, bx = g.x0 + g.W + 1, th = Math.max(10, Math.round(g.listH * g.listH / full)), ty = g.top + Math.round((g.listH - th) * (this.scroll / max));
      rect(bx, g.top, 2, g.listH, 'rgba(255,255,255,0.12)'); rect(bx, ty, 2, th, PAL.orange);
      for (let i = 0; i < 6; i++) {
        const a = ((6 - i) / 6 * 0.55).toFixed(2);
        if (this.scroll > 1) rect(g.x0 - 4, g.top - 1 + i, g.W + 4, 1, `rgba(10,13,22,${a})`);
        if (this.scroll < max - 1) rect(g.x0 - 4, g.top + g.listH - i, g.W + 4, 1, `rgba(10,13,22,${a})`);
      }
    }
    // what just happened, or what to press
    const my = g.top + g.listH + 3;
    const tip = this.msg || (touchUI() ? 'Touch buttons stay as they are. Pick a slot, then press a key or button.' : 'Pick a slot, then press a key or button. Menus keep their own keys.');
    // wrapped inside the panel: one line sits in the middle of the two-line space
    const tl = wrap(tip, g.W - 8).slice(0, 2);
    tl.forEach((l, i) => text(l, view.W / 2, my + (tl.length === 1 ? 4 : i * 8), this.msg ? this.msgCol : PAL.grey, 'center', PAL.ink));
    if (input.padConnected && !/standard/i.test(navigator.getGamepads?.()?.[0]?.mapping || 'standard')) text('Controllers work best in Chrome or Edge', view.W / 2, 2, PAL.grey, 'center');
  }
}
