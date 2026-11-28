// screens/app.js: Settings > App (Install app, Check for updates, the
// version line), the title's small Install button and iPhone hint, and the
// "Update ready: Restart" toast on calm screens. The workings are in pwa.js.
import { text, rect, frame, PAL, view, textWidth } from '../render.js';
import { input } from '../input.js';
import { Board, drawPanel, drawButton, promptLine, touchUI, TAP, tapH, hit, pointer, buttonsShownPush } from '../ui.js';
import { audio } from '../audio.js';
import { pwa } from '../pwa.js';
import { backdrop } from './front.js';

// The iOS share icon, drawn in code (9 x 11): an arrow up out of an open box.
export function shareIcon(x, y, col = PAL.cyan) {
  rect(x + 4, y, 1, 7, col);
  rect(x + 3, y + 1, 3, 1, col); rect(x + 2, y + 2, 1, 1, col); rect(x + 6, y + 2, 1, 1, col);
  rect(x, y + 4, 3, 1, col); rect(x + 6, y + 4, 3, 1, col);
  rect(x, y + 4, 1, 7, col); rect(x + 8, y + 4, 1, 7, col); rect(x, y + 10, 9, 1, col);
}
// "Install: tap Share [icon]," then "then Add to Home Screen", centred on cx (or from x when left)
function iosLines(x, y, align = 'center', col = PAL.white) {
  const a = 'Install: tap Share', b = 'then Add to Home Screen';
  const wa = textWidth(a) + 4 + 9 + 1, wb = textWidth(b);
  const xa = align === 'center' ? Math.round(x - wa / 2) : x, xb = align === 'center' ? Math.round(x - wb / 2) : x;
  text(a, xa, y + 2, col, 'left', PAL.ink);
  shareIcon(xa + textWidth(a) + 4, y - 1);
  text(b, xb, y + 14, col, 'left', PAL.ink);
  return Math.max(wa, wb);
}

// Saves, then lets the waiting update take over (the page reloads once).
export function restartForUpdate(app) {
  try { app.save?.(); } catch {}
  audio.play('select');
  pwa.restart(() => { try { app.save?.(); } catch {} });
}

const STATUS = {
  current: ["You're up to date", PAL.green],
  offline: ["Can't check: you're offline", PAL.yellow],
  failed: ["Couldn't check. Try again later", PAL.yellow],
  ready: ['A new version is in', PAL.green],
};

export class AppScreen {
  constructor(app, { back, under }) {
    this.app = app; this.name = 'app'; this.back = back;
    this.under = under?.name === 'settings' ? under.under : under; // what Settings stood on
    this.board = new Board({ armAfter: 0.2 });
    this.msg = null;
  }
  updateLabel() { return pwa.state === 'ready' ? 'Update ready: Restart' : pwa.state === 'checking' ? 'Checking...' : 'Check for updates'; }
  layout() {
    const T = touchUI(), w = T ? 240 : 190, h = tapH(16), gap = T ? 6 : 5, x = Math.round(view.W / 2 - w / 2);
    const ios = !pwa.canInstall() && pwa.iosHint();
    const rows = [];
    if (pwa.canInstall()) rows.push({ id: 'install', label: 'Install app', act: () => pwa.install() });
    if (pwa.state !== 'none') rows.push({ id: 'update', label: this.updateLabel(), act: () => this.update1() });
    // height: heading, the iPhone lines, the buttons, the status and version lines, Back
    const H = 24 + (ios ? 30 : 0) + rows.length * (h + gap) + 26 + h;
    let y = Math.max(8, Math.round(135 - H / 2));
    this.top = y - 6; this.panelW = w + 24;
    y += 24;
    if (ios) { this.iosY = y; y += 30; } else this.iosY = null;
    const out = [];
    for (const r of rows) { out.push({ ...r, x, y, w, h }); y += h + gap; }
    this.statusY = y; y += 12;
    this.versionY = y; y += 14;
    out.push({ id: 'back', label: 'Back', x: Math.round(view.W / 2 - (T ? 60 : 45)), y, w: T ? 120 : 90, h, act: () => this.back() });
    this.bottom = y + h + 8;
    return out;
  }
  update1() {
    if (pwa.state === 'ready') { restartForUpdate(this.app); return; }
    if (pwa.state === 'checking') return;
    if (!pwa.reg) { this.msg = 'A dev build has no updates'; return; }
    this.msg = null;
    pwa.check(true);
  }
  update(dt) {
    if (window.gameReport?.isOpen?.()) return;
    if (input.pressed('back') || (input.pressed('pause') && !input.pressed('back'))) { this.back(); return; }
    this.board.update(dt, this.layout());
  }
  draw() {
    backdrop(this.under);
    const its = this.layout();
    drawPanel(view.W / 2 - this.panelW / 2, this.top, this.panelW, this.bottom - this.top);
    text('APP', view.W / 2, this.top + 10, PAL.orange, 'center', PAL.ink, 2);
    if (this.iosY != null) iosLines(view.W / 2, this.iosY + 2);
    this.board.draw(its);
    const st = this.msg ? [this.msg, PAL.grey] : STATUS[pwa.state];
    if (st) text(st[0], view.W / 2, this.statusY, st[1], 'center', PAL.ink);
    const v = pwa.versionLine();
    if (v) text(v, view.W / 2, this.versionY, PAL.grey, 'center', PAL.ink);
  }
}

// ------------------------------------------------------------ the title's corner
// Nothing, now: installing lives in Settings > App (Install app, or the
// iPhone/iPad Share hint), so the title shows only the Update toast. The
// corner's plumbing stays in case something earns the spot again.
const TITLE_INSTALL = false;
export function titleCorner() {
  if (!TITLE_INSTALL) return [];
  const T = touchUI();
  if (pwa.canInstall()) {
    const w = Math.max(textWidth('Install') + 28, T ? TAP() : 0);
    return [{ id: 'install', label: 'Install', x: 6, y: 6, w, h: tapH(15), act: () => pwa.install() }];
  }
  if (pwa.titleHint()) {
    const w = textWidth('then Add to Home Screen') + 22;
    return [{ id: 'iosHint', label: 'Install: tap Share, then Add to Home Screen', x: 6, y: 6, w, h: Math.max(30, T ? TAP() : 0), hint: true, act: () => pwa.dismissHint() }];
  }
  return [];
}
export function drawTitleCorner(items, focusId, downId) {
  for (const c of items) {
    const f = c.id === focusId, down = c.id === downId;
    if (c.hint) {
      rect(c.x, c.y, c.w, c.h, 'rgba(10,13,22,0.88)'); frame(c.x, c.y, c.w, c.h, f ? PAL.yellow : '#3a4258');
      iosLines(c.x + 6, c.y + Math.round((c.h - 22) / 2) + 2, 'left', PAL.white);
      // the x that puts it away (the whole plate is the button)
      const xx = c.x + c.w - 8, xy = c.y + 3;
      for (let i = 0; i < 5; i++) { rect(xx + i, xy + i, 1, 1, PAL.grey); rect(xx + 4 - i, xy + i, 1, 1, PAL.grey); }
    } else {
      drawButton(c.x, c.y, c.w, c.h, f, down);
      text(c.label, c.x + c.w / 2, c.y + Math.round((c.h - 5) / 2) + (down ? 1 : 0), f ? PAL.yellow : PAL.white, 'center', PAL.ink);
    }
    buttonsShownPush(c.label, c.x, c.y, c.w, c.h);
  }
}

// ------------------------------------------------------------ the update toast
// Only on calm screens; never in play, never over an open form or the stats.
const CALM = ['title', 'roof', 'settings', 'pause'];
const toastText = () => (input.family() === 'touch' ? 'Update ready: Restart' : '{special} Update ready: Restart');
export function toastRect(app) {
  if (!pwa.ready) return null;
  const s = app.screen;
  if (!s || !CALM.includes(s.name) || window.gameReport?.isOpen?.()) return null;
  if (s.name === 'roof' && s.stats) return null;
  const T = touchUI(), h = T ? TAP() : 15, w = promptLine(toastText(), 0, 0, PAL.white, 'left', true) + 22;
  let x = 6, y = 6;
  if (s.name === 'title') { const c = s.corner?.() || []; for (const r of c) y = Math.max(y, r.y + r.h + 4); }
  else if (s.name === 'roof') { x = 8; y = 126; }
  else if (s.name === 'pause') { x = Math.round(view.W / 2 - w / 2); y = 4; }
  else if (s.name === 'settings') {
    const pw = T ? s.panelW || 316 : 264, margin = (view.W - pw) / 2;
    if ((s.bottom || 270) + 14 + h <= 268) { x = Math.round(view.W / 2 - w / 2); y = s.bottom + 12; }
    else if (margin >= w + 8) { x = 4; y = 4; }
    else return null; // no room: Settings' App button says it instead
  }
  return { x, y, w, h };
}
let toastDown = false;
// before the screen's own update: a tap on the toast, or the Special key / button
export function toastInput(app) {
  const r = toastRect(app);
  if (!r) { toastDown = false; return; }
  if (pointer.down && hit(r, pointer.down)) { toastDown = true; pointer.down = null; }
  if (pointer.up && toastDown) { toastDown = false; const ok = hit(r, pointer.up); pointer.up = null; if (ok) restartForUpdate(app); return; }
  if (!pointer.held) toastDown = false;
  if (input.pressed('special')) { input.eat('special'); restartForUpdate(app); }
}
export function drawToast(app) {
  const r = toastRect(app);
  if (r) {
    const down = toastDown && pointer.held;
    drawButton(r.x, r.y, r.w, r.h, true, down);
    promptLine(toastText(), r.x + r.w / 2, r.y + Math.round((r.h - 5) / 2) + (down ? 1 : 0), PAL.yellow, 'center');
    buttonsShownPush('Update ready: Restart', r.x, r.y, r.w, r.h);
  }
  // a short notice ("Installed!") on any screen; in play it joins play's toasts
  const n = pwa.currentNotice();
  if (!n) return;
  if (app.screen?.name === 'play') { app.play?.toast?.(n, 'good'); pwa.note = null; return; }
  const w = textWidth(n) + 16, x = Math.round(view.W / 2 - w / 2), y = 270 - 34;
  rect(x, y, w, 14, 'rgba(10,13,22,0.92)'); frame(x, y, w, 14, PAL.green);
  text(n, view.W / 2, y + 4, PAL.green, 'center', null);
}
