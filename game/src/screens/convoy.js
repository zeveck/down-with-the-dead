// screens/convoy.js: the getaway's two screens and the vehicles they share.
//   ConvoyBoardScreen: the Roof's Convoy button (towers with the parts flag).
//     Page 1: Kilowatt, "People out of the city" (every tower on this slot),
//     one row per vehicle with its part slots and a status line for the
//     focused slot; static until a relay landing is powered. Page 2: the
//     tower's stats, its people out so far and the best per height.
//   ConvoySceneScreen: the ending, between the Street Doors outro and the
//     stats: each finished vehicle starts, fills up and rolls out; the tally
//     ticks in the top band; Kilowatt's van leaves last; her closing line.
import { text, rect, frame, PAL, view, ctx2d, textWidth, img } from '../render.js';
import { input } from '../input.js';
import { Board, pointer, drawPanel, tapH, touchUI, TAP, promptLine, PressGate } from '../ui.js';
import { item, ui as uiArt, bg, im } from '../assets.js';
import { drawFrame, anim, frameAt, charDef, sheetOf } from '../sprites.js';
import { audio } from '../audio.js';
import { backdrop } from './front.js';
import { lookOf } from '../newcomers.js';
import { HEIGHT_NAMES } from '../consts.js';
import { cosmetic as cr } from '../rng.js';
import { drawPart, spanner, PART_COL } from '../convoyart.js';
import { say, hush, drawOnAir, air } from '../onair.js';
import { VEHICLES, PARTS, SFX, LINES, vehicleStatus, slotStatus, signalClear, tally, bestText, slotConvoy, needsText, partById, levelOf } from '../convoy.js';

// ---------------------------------------------------------------- vehicles
const KVAN = 'getaway/vehicle-van';
const greyCache = new Map();
// the same sprite desaturated and dimmed (a vehicle left at the kerb, an unlit board row)
function greyOf(image) {
  if (greyCache.has(image)) return greyCache.get(image);
  const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
  const g = c.getContext('2d'); g.drawImage(image, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const l = Math.round((p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) * 0.55 + 18); p[i] = l; p[i + 1] = l; p[i + 2] = Math.min(255, l + 8); }
    g.putImageData(d, 0, 0);
  } catch { /* a tainted canvas: drawn as it is */ }
  greyCache.set(image, c);
  return c;
}
// One vehicle with its wheel-bottom row on baseY, its left edge at x.
// o: { grey, roll (px travelled: turns the wheels), lights (headlights on),
//      siren (seconds: the light bar flashes), bounce, heads: [lookId] in the windows }
export function drawVehicle(artId, x, baseY, o = {}) {
  const v = item(artId), wh = item('getaway/vehicle-wheel');
  if (!v?.img) return null;
  const g = ctx2d();
  x = Math.round(x);
  const top = Math.round(baseY) - v.size[1] + (o.bounce || 0);
  const wf = Math.floor((o.roll || 0) / 6) % 2;
  if (wh?.img) for (const [cx, cy] of v.wheels || []) g.drawImage(o.grey ? greyOf(wh.img) : wh.img, wf * 16, 0, 16, 16, x + cx - 8, Math.round(baseY) - v.size[1] + cy - 8, 16, 16);
  g.drawImage(o.grey ? greyOf(v.img) : v.img, x, top);
  // heads in the windows (the windows are painted empty), clipped to their safe rects
  const heads = o.heads || [], ws = v.windows || [];
  if (heads.length && ws.length) {
    // as many heads a window as it has room for (6 px each); the rest are inside, out of sight
    const room = ws.map((w) => Math.max(1, Math.floor((w[2] - 1) / 6)));
    const cap = room.reduce((a, b) => a + b, 0);
    heads.slice(0, cap).forEach((id, k) => {
      let wi = 0, lap = 0, left = k;
      // fill the windows in turn, one head each, then a second each where it fits
      for (let pass = 0; ; pass++) { const open = ws.map((_, i) => i).filter((i) => room[i] > pass); if (left < open.length) { wi = open[left]; lap = pass; break; } left -= open.length; }
      const [wx, wy, ww, whh] = ws[wi];
      g.save(); g.beginPath(); g.rect(x + wx, top + wy, ww, whh); g.clip();
      drawCivilian(id, 'idle', 0, x + wx + 4 + lap * 6, top + wy + Math.min(whh, 9) + 17, 1);
      g.restore();
    });
  }
  if (o.siren != null && v.siren) { const on = Math.floor(o.siren * 8) % 2; v.siren.forEach(([sx, sy, sw, sh], i) => { if ((i + on) % 2 === 0) { rect(x + sx, top + sy, sw, sh, i ? '#6ab0ff' : '#ff5a4a'); g.globalAlpha = 0.3; rect(x + sx - 3, top + sy - 3, sw + 6, sh + 6, i ? '#6ab0ff' : '#ff5a4a'); g.globalAlpha = 1; } }); }
  if (o.lights && v.headlight) {
    const [hx, hy] = v.headlight, X = x + hx, Y = top + hy;
    rect(X - 1, Y - 1, 3, 3, '#fff6c8');
    const gr = g.createLinearGradient(X, 0, X + 46, 0); gr.addColorStop(0, 'rgba(255,240,180,0.5)'); gr.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(X + 1, Y - 1); g.lineTo(X + 46, Y - 10); g.lineTo(X + 46, Y + 12); g.lineTo(X + 1, Y + 2); g.fill();
  }
  return { top, w: v.size[0], h: v.size[1], v };
}

// ---------------------------------------------------------------- the Convoy board
// a row is as tall as its vehicle needs (the ice-cream van's cone is never clipped): 174 px for three
const ROW_H = 58, ROW_OF = { amb: 52, van: 70, bus: 52 };
export class ConvoyBoardScreen {
  // opts.auto: opened by itself on the first Roof after the reveal; opts.page: 0 convoy, 1 stats
  constructor(app, { back, under, auto = false, page = 0, onClose = null }) {
    this.app = app; this.name = 'convoyBoard'; this.under = under; this.t = 0; this.page = page; this.auto = auto;
    this.board = new Board({ armAfter: auto ? 0.6 : 0.2 });
    this.back = () => { back(); onClose?.(); };
    const T = app.tower;
    // focus starts on the first unfinished slot
    const first = vehicleStatus(T).flatMap((v) => v.ids).find((id) => slotStatus(T, id, true).state !== 'banked');
    this.board.focus = first ? `slot:${first}` : 'page';
    // the board opening; static until a relay landing is powered
    audio.sfx(this.clear ? 'map-open' : 'radio-static', { vary: false, vol: 0.6, max: 1 });
  }
  get T() { return this.app.tower; }
  // the rows show once a landing is powered, or from the start on a slot that has met her
  // (a later tower: the vehicles and the floor ranges are known; she is only out of range)
  get met() { return !!slotConvoy(this.app.slot).met; }
  get clear() { return signalClear(this.T) || this.met; }
  get inRange() { return signalClear(this.T); }
  rows() { let y = this.layout().top; return vehicleStatus(this.T).map((v) => { const h = ROW_OF[v.id] || ROW_H, r = { ...v, y, h }; y += h; return r; }); }
  setPage(p) { this.page = p; this.board.focus = 'page'; audio.sfx('ui-move', { vary: false }); }
  layout() {
    const W = view.W, touch = touchUI(), bh = tapH(16);
    const pw = Math.min(W - 8, 520), px = Math.round((W - pw) / 2);
    return { W, touch, bh, px, pw, top: 44, by: touch ? 268 - bh : 251 };
  }
  items() {
    const L = this.layout(), out = [];
    if (this.page === 0 && this.clear) {
      this.rows().forEach((v) => {
        const y = v.y;
        v.ids.forEach((id, k) => {
          const sw = L.touch ? Math.max(30, TAP()) : 22;
          out.push({ id: `slot:${id}`, label: PARTS[partById(this.T, id).type].tag, part: id, x: L.px + 156 + k * (sw + 2), y: y + (L.touch ? 12 : 15) + Math.round((v.h - 52) / 2), w: sw, h: L.touch ? Math.min(TAP(), 32) : 22, silent: true, act: () => {}, draw: (rr, f) => this.drawSlot(id, rr, f) });
        });
      });
    }
    out.push({ id: 'page', label: this.page === 0 ? 'Stats >' : '< Convoy', x: L.px + L.pw - 172, y: L.by, w: 84, h: L.bh, act: () => this.setPage(1 - this.page) });
    out.push({ id: 'back', label: 'Back', x: L.px + L.pw - 84, y: L.by, w: 80, h: L.bh, act: () => this.back() });
    return out;
  }
  update(dt) {
    this.t += dt;
    if (input.pressed('back') || input.pressed('pause')) { this.back(); return; }
    if (input.pressed('tabR') || input.pressed('tabL')) { this.setPage(1 - this.page); return; }
    this.board.update(dt, this.items());
    if (pointer.down) { const it = this.board.items.find((q) => q.part && pointer.down.x >= q.x && pointer.down.x <= q.x + q.w && pointer.down.y >= q.y && pointer.down.y <= q.y + q.h); if (it) this.board.focus = it.id; }
  }
  drawSlot(id, r, f) {
    const T = this.T, st = slotStatus(T, id, this.met), p = partById(T, id);
    const cx = Math.round(r.x + r.w / 2), cy = Math.round(r.y + r.h / 2);
    const col = { banked: PAL.green, carried: PAL.yellow, risen: '#c070ff', dropped: '#c070ff', known: PART_COL, empty: '#3a4258' }[st.state];
    rect(cx - 10, cy - 10, 20, 20, '#0e1220'); frame(cx - 10, cy - 10, 20, 20, col);
    // the part's art once known or held; a silhouette while empty
    if (st.state === 'empty') spanner(cx - 2, cy - 4, 1, '#2e3650');
    else drawPart(p.type, cx, cy + 8);
    if (st.state === 'banked') { for (const [dx, dy] of [[0, 2], [1, 3], [2, 4], [3, 3], [4, 2], [5, 1], [6, 0]]) { rect(cx + 2 + dx, cy + 3 + dy, 1, 2, PAL.ink); rect(cx + 2 + dx, cy + 2 + dy, 1, 2, PAL.green); } }
    if (f) { const k = Math.floor(this.t * 4) % 2; frame(cx - 12, cy - 12, 24, 24, k ? PAL.white : PAL.yellow); }
    else if (this.board.focus === `slot:${id}`) frame(cx - 12, cy - 12, 24, 24, '#8a8f9c');
  }
  drawHeader(L) {
    const pi = uiArt('kilowatt-32'), sc = slotConvoy(this.app.slot);
    rect(L.px, 4, 36, 36, '#1b2238');
    // a slot that has never met her: static in the frame, not her face
    if (!this.met && !signalClear(this.T)) { for (let i = 0; i < 70; i++) rect(L.px + 2 + cr.int(0, 29), 6 + cr.int(0, 31), cr.int(1, 3), 1, cr.chance(0.5) ? 'rgba(200,210,230,0.55)' : 'rgba(20,26,46,0.7)'); frame(L.px + 1, 5, 34, 34, '#5a4a6a'); }
    else { if (pi?.img) img(pi.img, L.px + 2, 6); frame(L.px + 1, 5, 34, 34, '#f0389c'); }
    text(this.page === 0 ? 'CONVOY' : 'TOWER STATS', L.px + 44, 8, PAL.orange, 'left', PAL.ink, 2);
    text(`People out of the city: ${sc.saved}`, L.px + 44, 28, PAL.green, 'left', PAL.ink, 1, L.touch);
    if (!L.touch) promptLine('{tabL}{tabR} page', L.px + L.pw - 4, 28, PAL.grey, 'right');
  }
  drawConvoy(L) {
    const T = this.T, g = ctx2d();
    if (!this.clear) {
      // before the first landing: static, and one line
      const y = L.top, h = 2 * ROW_H;
      rect(L.px, y, L.pw, h, '#0a0d16'); frame(L.px, y, L.pw, h, '#2a3250');
      for (let i = 0; i < 520; i++) rect(L.px + 2 + cr.int(0, L.pw - 6), y + 2 + cr.int(0, h - 5), cr.int(1, 3), 1, cr.chance(0.5) ? 'rgba(200,210,230,0.5)' : 'rgba(20,26,46,0.6)');
      const roll = y + Math.round((this.t * 40) % h); rect(L.px + 1, roll, L.pw - 2, 2, 'rgba(220,230,240,0.15)');
      const s1 = "Someone's down there.", s2 = 'Power a relay landing to hear her.';
      const w = Math.max(textWidth(s1, 1, L.touch), textWidth(s2, 1, L.touch)) + 20;
      rect(L.W / 2 - w / 2, y + h / 2 - 16, w, 32, 'rgba(8,10,18,0.9)'); frame(L.W / 2 - w / 2, y + h / 2 - 16, w, 32, '#f0389c');
      text(s1, L.W / 2, y + h / 2 - 9, PAL.white, 'center', PAL.ink, 1, L.touch);
      text(s2, L.W / 2, y + h / 2 + 3, PAL.cyan, 'center', PAL.ink, 1, L.touch);
      return;
    }
    const focus = (this.board.focus || '').startsWith('slot:') ? this.board.focus.slice(5) : null;
    this.rows().forEach((v) => {
      const y = v.y, RH = v.h;
      rect(L.px, y, L.pw, RH - 2, v.done ? 'rgba(22,34,30,0.92)' : 'rgba(12,15,26,0.92)'); frame(L.px, y, L.pw, RH - 2, v.done ? PAL.green : '#2a3250');
      // the vehicle at 1x, greyed and unlit until it runs
      g.save(); g.beginPath(); g.rect(L.px + 2, y + 1, 150, RH - 4); g.clip();
      const a = item(v.art);
      if (a?.img) drawVehicle(v.art, L.px + 6 + Math.round((140 - a.size[0]) / 2), y + RH - 5, { grey: !v.done, lights: v.done });
      else { rect(L.px + 20, y + 20, 100, 28, v.done ? v.colour : '#3a4258'); }
      g.restore();
      text(v.name.toUpperCase(), L.px + 156, y + 4, v.done ? PAL.green : PAL.white, 'left', PAL.ink, 1, L.touch);
      text(v.done ? `${v.seats} seats: READY` : `${v.seats} seats`, L.px + L.pw - 8, y + 4, v.done ? PAL.green : PAL.grey, 'right', PAL.ink, 1, L.touch);
      // one status line: the focused slot's, else the first part still missing
      const id = v.ids.includes(focus) ? focus : v.ids.find((q) => slotStatus(T, q, this.met).state !== 'banked') || v.ids[0];
      const st = slotStatus(T, id, this.met);
      const col = { banked: PAL.green, carried: PAL.yellow, risen: '#c070ff', dropped: '#c070ff', known: PART_COL, empty: PAL.grey }[st.state];
      const sy = y + RH - 13;
      let s = `${st.name}: ${st.line}`;
      while (textWidth(s, 1, L.touch) > L.pw - 164 && s.includes(',')) s = s.slice(0, s.lastIndexOf(','));
      text(s, L.px + 156, sy, v.ids.includes(focus) ? col : '#8a8f9c', 'left', PAL.ink, 1, L.touch);
    });
  }
  drawStats(L) {
    const T = this.T, sc = slotConvoy(this.app.slot), t = tally(T);
    const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const rows = [['Tower', `${HEIGHT_NAMES[T.height] || T.height} (${T.height} floors)`], ['Deepest floor', `${T.deepest} / ${T.height}`], ['Landings powered', `${T.landingsPowered.length}`], ['Lives used', `${T.lifeNo}`], ['Crew left', `${T.alive().length} of ${T.crew.length}`], ['Zombies killed', `${T.stats.kills}`], ['Supplies banked', `${T.stats.banked}`], ['Time', fmt(T.stats.timeMs)]];
    const half = Math.floor((L.pw - 8) * 0.44), wide = L.pw - 8 - half, y0 = L.top, lh = L.touch ? 14 : 13;
    drawPanel(L.px, y0, half, 18 + rows.length * lh, 0.95);
    rows.forEach(([a, b], i) => { text(a, L.px + 10, y0 + 10 + i * lh, PAL.grey, 'left', PAL.ink, 1, L.touch); text(b, L.px + half - 10, y0 + 10 + i * lh, PAL.white, 'right', PAL.ink, 1, L.touch); });
    const x2 = L.px + half + 8;
    drawPanel(x2, y0, wide, 18 + rows.length * lh, 0.95);
    let y = y0 + 10;
    const line = (a, b, col = PAL.white) => { text(a, x2 + 10, y, PAL.grey, 'left', PAL.ink, 1, L.touch); if (b != null) text(b, x2 + wide - 10, y, col, 'right', PAL.ink, 1, L.touch); y += lh; };
    line('This tower, so far', `${t.people} people`, PAL.green);
    line('Vehicles in the convoy', `${t.vehicles} of ${t.of}`, t.vehicles ? PAL.green : PAL.white);
    line('All towers', `${sc.saved} people`, PAL.green);
    y += 4; text('BEST', x2 + 10, y, PAL.orange, 'left', PAL.ink, 1, L.touch); y += lh;
    for (const [k, H] of [['short', 25], ['tall', 50], ['sky', 100]]) { text(`${HEIGHT_NAMES[H] || H}:`, x2 + 10, y, PAL.grey, 'left', PAL.ink, 1, L.touch); text(bestText(sc.best[k]), x2 + wide - 10, y, sc.best[k] ? PAL.white : '#5a6070', 'right', PAL.ink, 1, L.touch); y += lh; }
  }
  draw() {
    backdrop(this.under, 0.9);
    const L = this.layout();
    this.drawHeader(L);
    if (this.page === 0) this.drawConvoy(L); else this.drawStats(L);
    this.board.draw(this.board.items.length ? this.board.items : this.items()); // (complete on its first frame)
    // a later tower before its first landing: she is out of range (bottom left, beside the buttons)
    if (this.page === 0 && this.clear && !this.inRange) { const y = L.by + Math.round((L.bh - 16) / 2); text("Kilowatt's out of range:", L.px + 4, y, PAL.cyan, 'left', PAL.ink, 1, L.touch); text('power a relay landing to hear her', L.px + 4, y + 9, PAL.cyan, 'left', PAL.ink, 1, L.touch); }
    drawOnAir(L.px, 218, this.t); // reveal-2, when the board opens by itself
  }
}

// ---------------------------------------------------------------- the convoy scene
const KERB = 238, LANE = 246, PARK = { amb: 88, van: 192, bus: 295 }, KVAN_X = 440, KW_X = 442, KW_Y = 252;
const GAP = { amb: 0.25, van: 0.2, bus: 0.08 };
// civilians: the newcomer recolours of the hero sprites, never one with green on it (a green hat or
// jacket reads as a zombie at this size), and unarmed: the weapon-mask pixels are taken out
const CIVS = ['deuce~1', 'mags~1', 'whisper~1', 'kaboom~1', 'patch~1', 'deuce~2', 'mags~3', 'whisper~2', 'kaboom~2', 'patch~2', 'deuce~3', 'mags~4', 'whisper~3', 'kaboom~3', 'patch~3', 'deuce~5', 'mags~5', 'whisper~5', 'patch~5'];
const unarmed = new Map();
function civSheet(id) {
  if (unarmed.has(id)) return unarmed.get(id);
  const def = charDef(id), src = sheetOf(id), mask = def?.maskSheet ? im(`sprites/${def.maskSheet}`) : null;
  if (!src) return null;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  if (mask && mask.width) {
    try {
      const mc = document.createElement('canvas'); mc.width = src.width; mc.height = src.height;
      const mg = mc.getContext('2d'); mg.drawImage(mask, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), m = mg.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < m.length; i += 4) if (m[i] > 0 && m[i + 3] > 0) d.data[i + 3] = 0;
      g.putImageData(d, 0, 0);
    } catch { /* drawn as they are */ }
  }
  unarmed.set(id, c);
  return c;
}
// one unarmed frame, feet on (x, feetY)
export function drawCivilian(id, animName, fi, x, feetY, face = 1, breathe = 0) {
  const def = charDef(id), sheet = civSheet(id);
  if (!def || !sheet) return false;
  const an = def.animations[animName] || def.animations.idle;
  const [fx, fy, fw, fh] = an.frames[Math.min(fi, an.frames.length - 1)], ax = an.anchorX ?? fw / 2;
  const g = ctx2d();
  g.save(); g.translate(Math.round(x), Math.round(feetY) - (def.feetRow + 1) + breathe); g.scale(face, 1);
  g.drawImage(sheet, fx, fy, fw, fh, -ax, 0, fw, fh);
  g.restore();
  return true;
}
const WAVE = [0, 1, 2, 1, 2, 1, 0];
export class ConvoySceneScreen {
  // res: convoy.recordWin's result ({ people, seats, crew, vehicles, of, ids, total, line }); then(): on to the stats
  constructor(app, res, then) {
    this.app = app; this.name = 'convoyScene'; this.t = 0; this.res = res; this.then = then; this.gone = false;
    const T = app.tower;
    this.count = 0; this.rolled = 0; this.puffs = []; this.final = null; this.lineSaid = false;
    this.vehicles = (T.parts ? vehicleStatus(T) : []).map((v) => ({ id: v.id, art: v.art, done: v.done, x: PARK[v.id], y: KERB, vx: 0, roll: 0, lights: false, siren: null, heads: [], gone: false, needs: v.done ? '' : needsText(T, v.id), seats: v.seats, boardX: PARK[v.id] + (item(v.art)?.boardX ?? 40) }));
    this.kvan = { x: KVAN_X, y: KERB, vx: 0, roll: 0, lights: false, heads: [], gone: false };
    // civilians: one per seat of the vehicles that run, waiting on the road by her van
    const n = this.vehicles.filter((v) => v.done).reduce((a, v) => a + v.seats, 0);
    this.civs = [];
    for (let i = 0; i < n; i++) { const id = CIVS[(i * 7 + 3) % CIVS.length], hero = id.split('~')[0]; this.civs.push({ id, hero, civ: true, x: 130 + ((i * 37) % 300), y: 252 + ((i * 5) % 11), face: i % 2 ? 1 : -1, to: null, in: false, ph: i * 0.37 }); }
    // the crew who made it, out of the doors at the left
    this.crew = T.alive().map((c, i) => ({ id: lookOf(c), hero: c.hero, x: 20 + i * 3, y: 254 + ((i * 4) % 8), tx: 72 + i * 15, to: null, in: false, face: 1, ph: i * 0.5 }));
    this.kw = { x: KW_X, y: KW_Y, in: false, to: null };
    this.script = this.plan();
    this.step = 0; this.st = 0; this.entered = false;
    this.gate = null;
  }
  // the acts, in order; each is { enter(), done() -> bool }
  plan() {
    const acts = [], S = this, wait = (s) => ({ done: () => S.st >= s });
    const boardAll = (list, v, gap) => {
      let k = 0, acc = 0;
      return { enter() { k = 0; acc = gap; }, tick(dt) { acc += dt; while (acc >= gap && k < list.length) { acc -= gap; list[k].to = v; k++; } }, done: () => k >= list.length && list.every((p) => p.in) };
    };
    acts.push(wait(1.0));
    const run = this.vehicles.filter((v) => v.done);
    run.forEach((v, i) => {
      const last = i === run.length - 1;
      acts.push({ enter() { v.lights = true; audio.sfx(VEHICLES[v.id].sfx, { vary: false, max: 1 }); }, done: () => S.st >= 0.7 });
      // the nearest of those still waiting
      const mine = this.civs.filter((c) => !c.claimed).sort((p, q) => Math.abs(p.x - v.boardX) - Math.abs(q.x - v.boardX)).slice(0, v.seats); mine.forEach((c) => { c.claimed = true; });
      acts.push(boardAll(mine, v, GAP[v.id]));
      if (last) acts.push(boardAll(this.crew, v, 0.25));
      acts.push({ enter() { if (v.id === 'amb') v.siren = 0; audio.sfx(VEHICLES[v.id].own, { vary: false, max: 1 }); }, done: () => S.st >= (v.id === 'van' ? 1.2 : 0.8) });
      // it pulls out; the next one starts while it is still rolling off
      acts.push({ enter() { v.pull = 0; audio.sfx(SFX.pullaway, { vary: false, max: 2, vol: 0.8 }); }, done: () => v.pull >= 0.9 });
    });
    // on foot (nothing finished, or a tower from before the getaway): the crew climb into her van
    if (!run.length) acts.push(boardAll(this.crew, this.kvan, 0.3));
    // her van toots and leaves last
    acts.push({ enter() { S.kw.to = S.kvan; }, done: () => S.kw.in && S.vehicles.every((v) => !v.done || v.gone) });
    acts.push({ enter() { S.kvan.lights = true; audio.sfx(SFX.toot, { vary: false }); audio.sfx(SFX.toot, { vary: false, delay: 0.28 }); }, done: () => S.st >= 0.8 });
    acts.push({ enter() { S.kvan.pull = 0; audio.sfx(SFX.pullaway, { vary: false, max: 2, vol: 0.8 }); }, done: () => S.kvan.gone });
    acts.push({ enter() { S.final = { t: 0 }; S.count = S.res.people; audio.sfx(SFX.hit, { vary: false }); audio.sfx(SFX.cheer, { vary: false, delay: 0.15 }); }, done: () => S.st >= 1.6 });
    acts.push({ enter() { S.lineSaid = true; say({ id: S.res.line, tag: '', text: LINES[S.res.line] }); S.gate = new PressGate(1.2); S.gateT = 0; }, done: () => false });
    return acts;
  }
  canSkip() { return this.rolled > 0 || (!this.vehicles.some((v) => v.done) && this.t >= 2) || !!this.gate; }
  finish() { if (this.gone) return; this.gone = true; hush(); this.then(); }
  tickUp(p) { this.count++; audio.sfx(SFX.tick, { vary: false, max: 6, vol: 0.9 }); void p; }
  update(dt) {
    this.t += dt;
    // the script
    const a = this.script[this.step];
    if (a) {
      if (!this.entered) { this.entered = true; this.st = 0; a.enter?.(); }
      this.st += dt; a.tick?.(dt);
      if (a.done()) { this.step++; this.entered = false; }
    }
    // people walking to their ride and climbing in
    const walk = (p, sp = 70) => {
      if (!p.to || p.in) return;
      const v = p.to, tx = v === this.kvan ? this.kvan.x + 4 : v.boardX;
      const d = tx - p.x; p.face = d >= 0 ? 1 : -1;
      if (Math.abs(d) <= sp * dt + 1) { p.in = true; if (v !== this.kvan || p !== this.kw) { v.heads.push(p.id); this.tickUp(p); } }
      else { p.x += Math.sign(d) * sp * dt; p.y += (256 - p.y) * Math.min(1, dt * 3); }
    };
    for (const c of this.civs) walk(c, 150);
    for (const c of this.crew) { if (!c.to && c.x < c.tx) { c.x = Math.min(c.tx, c.x + 60 * dt); c.walking = c.x < c.tx; } else c.walking = false; walk(c, 110); }
    walk(this.kw, 40);
    // vehicles pulling out: down into the lane, then off to the right
    const ox = Math.round((view.W - 600) / 2);
    for (const v of [...this.vehicles, this.kvan]) {
      if (v.siren != null) v.siren += dt;
      if (v.pull == null || v.gone) continue;
      v.pull += dt;
      v.y = KERB + Math.min(8, v.pull / 0.35 * 8);
      if (v.pull > 0.3) { v.vx = Math.min(280, v.vx + 240 * dt); v.x += v.vx * dt; v.roll += v.vx * dt; }
      if (cr.chance(0.35)) { const a2 = item(v.art || KVAN); const ex = a2?.exhaust || [1, 40]; this.puffs.push({ x: v.x + ex[0] - 2, y: v.y - (a2?.size[1] || 50) + ex[1], vx: -18 - cr.range(0, 14), vy: -10 - cr.range(0, 8), life: 0.7, r: 2 }); }
      if (ox + v.x > view.W + 30) { v.gone = true; if (v !== this.kvan) this.rolled++; }
    }
    for (const p of this.puffs) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.r += dt * 5; }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    if (this.final) this.final.t += dt;
    // skip: a fresh press, only once the first vehicle has rolled off (after 2 s on foot)
    if (this.gate) { this.gateT += dt; if (this.gate.update(this.gateT)) this.finish(); return; }
    const any = ['confirm', 'jump', 'fire', 'kick', 'use', 'back', 'pause'].some((k) => input.pressed(k)) || !!pointer.up;
    if (any && this.canSkip()) { pointer.up = null; input.block(); this.finish(); }
  }
  draw() {
    const g = ctx2d(), W = view.W, ox = Math.round((W - 600) / 2), t = this.t;
    const b = bg('street-convoy');
    if (b) img(b, ox, 0); else { rect(0, 0, W, 270, '#2a2438'); rect(0, 238, W, 32, '#1a1c26'); }
    const person = (p, moving) => { if (p.in) return; if (p.civ) { if (moving) drawCivilian(p.id, 'run', frameAt(anim(p.hero, 'run'), t * 0.9 + p.ph), ox + p.x, p.y, p.face); else drawCivilian(p.id, 'idle', 0, ox + p.x, p.y, p.face); return; } if (moving) drawFrame(p.id, 'run', frameAt(anim(p.hero, 'run'), t * 0.9 + p.ph), ox + p.x, p.y, p.face); else drawFrame(p.id, 'idle', 0, ox + p.x, p.y, p.face, { breathe: Math.floor(t * 1.6 + p.ph) % 2 }); };
    // parked and leaving vehicles, left to right; the ones left at the kerb greyed, their missing part named
    const drawV = (v) => { const moving = v.pull != null && v.pull > 0.3; drawVehicle(v.art, ox + v.x, v.y, { grey: !v.done, roll: v.roll, lights: v.lights, siren: v.siren, heads: v.heads, bounce: v.lights && !moving && Math.floor(t * 9) % 2 ? 1 : 0 }); };
    for (const v of this.vehicles) if (!v.gone && v.pull == null) drawV(v);
    if (!this.kvan.gone) drawVehicle(KVAN, ox + this.kvan.x, this.kvan.y, { roll: this.kvan.roll, lights: this.kvan.lights, heads: this.kvan.heads.slice(0, 2), bounce: this.kvan.lights && this.kvan.pull == null && Math.floor(t * 9) % 2 ? 1 : 0 });
    for (const v of this.vehicles) if (!v.gone && v.pull != null) drawV(v); // the one leaving passes in front, in the pull-out lane
    for (const p of this.puffs) { g.globalAlpha = Math.max(0, p.life / 0.7) * 0.6; rect(ox + p.x - p.r / 2, p.y - p.r / 2, p.r, p.r, '#c8ccd8'); g.globalAlpha = 1; }
    for (const v of this.vehicles) if (!v.done && v.needs) { const a = item(v.art), w = textWidth(v.needs) + 8, cx = ox + v.x + (a?.size[0] || 90) / 2, y = KERB - (a?.size[1] || 50) - 14; rect(cx - w / 2, y, w, 11, 'rgba(10,13,22,0.88)'); frame(cx - w / 2, y, w, 11, '#5a606e'); text(v.needs, cx, y + 3, '#c8ccd8', 'center', null); }
    // people, in front of the vehicles, the nearer ones over the further
    const folk = [...this.civs.map((p) => ({ p, m: !!p.to })), ...this.crew.map((p) => ({ p, m: !!p.to || p.walking }))].filter((q) => !q.p.in).sort((a, c) => a.p.y - c.p.y);
    // Kilowatt by her van's rear door: the raised-mic wave now and then, a small bob between
    if (!this.kw.in) {
      const cyc = t % 3.2, fi = cyc < WAVE.length / 6 ? WAVE[Math.floor(cyc * 6)] : -1;
      if (this.kw.to) drawFrame('kilowatt', 'idle', 0, ox + this.kw.x, this.kw.y - (Math.floor(t * 8) % 2), 1);
      else if (fi >= 0) drawFrame('kilowatt', 'wave', fi, ox + this.kw.x, this.kw.y, -1);
      else drawFrame('kilowatt', 'idle', 0, ox + this.kw.x, this.kw.y, -1, { breathe: Math.floor(t * 1.6) % 2 });
    }
    for (const q of folk) person(q.p, q.m);
    // the top band: the tally
    rect(0, 0, W, 40, 'rgba(8,10,18,0.55)');
    const big = this.final && this.final.t < 0.25 ? 3 : 2;
    const s = `PEOPLE OUT OF THE CITY: ${this.count}`;
    text(s, W / 2, big === 3 ? 6 : 9, this.final ? PAL.yellow : PAL.white, 'center', this.final ? PAL.red : PAL.ink, big, true);
    if (this.final && this.final.t > 0.9) text(`All towers: ${this.res.total}`, W / 2, 28, PAL.green, 'center', PAL.ink, 1, touchUI());
    // fade in
    if (t < 0.6) rect(0, 0, W, 270, `rgba(255,236,200,${(1 - t / 0.6).toFixed(3)})`);
    drawOnAir(null, 46, t);
    if (this.gate?.armed && !air.cur) text(this.gate.label, W / 2, 50, Math.floor(t * 2) % 2 ? PAL.yellow : PAL.white, 'center', PAL.ink, 1, touchUI());
  }
}
