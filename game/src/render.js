// render.js: the canvas, the scaling rule, the bitmap font, and drawing the
// floor with shapes standing in for the art (milestone 2 swaps in sprites).
import { GLYPHS, FONT_H } from './fontdata.js';
import { FLOOR_W, ROOM_H, SLAB, DOOR_TOP, DUCT_H, FLOOR_PITCH } from './consts.js';

export const H = 270;
export const view = { W: 480, scale: 1, ox: 0, oy: 0, devW: 0, devH: 0, dpr: 1 };
export const PAL = {
  navy: '#121a2e', shadow: '#0a0d16', orange: '#ff8a2a', yellow: '#ffd23f', green: '#7bd84a', red: '#a8222c',
  grey: '#8a8f9c', cyan: '#6fd3e0', white: '#f4efe6', dark: '#1b2238', ink: '#05070c', violet: '#9a6ad8',
};
// Lit room walls: mid-value and warm (readable on a phone), per zone.
export const ZONE_THEME = [
  { wall: '#a8643a', wall2: '#8e5230', floor: '#4a2a1e', trim: '#d08a4a', dim: '#2a2238' },
  { wall: '#9a7650', wall2: '#806040', floor: '#3a3026', trim: '#c09a60', dim: '#26283a' },
  { wall: '#7e8466', wall2: '#686e54', floor: '#2e3430', trim: '#a6b080', dim: '#1e2a34' },
  { wall: '#a05a48', wall2: '#86483a', floor: '#3e2422', trim: '#d08060', dim: '#2a2032' },
  { wall: '#a8804a', wall2: '#8e6a3c', floor: '#3c2e20', trim: '#d8a860', dim: '#2a2630' },
];

let screenCanvas, sctx, buf, g;
export function initCanvas(el) {
  screenCanvas = el;
  sctx = el.getContext('2d');
  buf = document.createElement('canvas');
  buf.height = H;
  g = buf.getContext('2d');
  resize();
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 100));
  return g;
}
export const ctx2d = () => g;

// Scaling: in device pixels. The largest whole-number scale for 270 rows;
// if that fills < 85% of the height, the exact fractional scale instead.
// Logical width grows with the screen's shape from 480 to 600.
export function resize() {
  const dpr = window.devicePixelRatio || 1;
  const devW = Math.round(innerWidth * dpr), devH = Math.round(innerHeight * dpr);
  let W = Math.max(480, Math.min(600, Math.floor(devW / devH * H)));
  let s = Math.floor(Math.min(devW / W, devH / H));
  if (s < 1 || s * H < 0.85 * devH) s = Math.min(devW / W, devH / H);
  W = Math.max(480, Math.min(600, Math.floor(devW / s)));
  s = Math.min(s, devW / W);
  view.W = W; view.scale = s; view.dpr = dpr; view.devW = devW; view.devH = devH;
  view.ox = Math.floor((devW - W * s) / 2); view.oy = Math.floor((devH - H * s) / 2);
  screenCanvas.width = devW; screenCanvas.height = devH;
  screenCanvas.style.width = `${innerWidth}px`; screenCanvas.style.height = `${innerHeight}px`;
  buf.width = W; buf.height = H;
  g.imageSmoothingEnabled = false;
}
export function present() {
  sctx.imageSmoothingEnabled = false;
  sctx.fillStyle = PAL.navy;
  sctx.fillRect(0, 0, view.devW, view.devH);
  sctx.drawImage(buf, 0, 0, view.W, H, view.ox, view.oy, Math.round(view.W * view.scale), Math.round(H * view.scale));
}
export function snapshot() { const c = document.createElement('canvas'); c.width = buf.width; c.height = H; c.getContext('2d').drawImage(buf, 0, 0); return c; }
// CSS pixel -> logical pixel
export function toLogical(cx, cy) {
  return { x: (cx * view.dpr - view.ox) / view.scale, y: (cy * view.dpr - view.oy) / view.scale };
}

// ---------------------------------------------------------------- font
const atlases = new Map();
function atlas(color) {
  if (atlases.has(color)) return atlases.get(color);
  const c = document.createElement('canvas');
  c.width = 95 * 8; c.height = FONT_H;
  const a = c.getContext('2d');
  a.fillStyle = color;
  for (let i = 0; i < 95; i++) {
    const [w, rows] = GLYPHS[32 + i];
    rows.forEach((bits, y) => { for (let x = 0; x < w + 1; x++) if (bits & (1 << x)) a.fillRect(i * 8 + x, y, 1, 1); });
  }
  atlases.set(color, c);
  return c;
}
export function textWidth(s) { let w = 0; for (const ch of s) w += (GLYPHS[ch.charCodeAt(0)] || GLYPHS[63])[0]; return w; }
// y is the top of the cap height (glyph rows 2..8 are caps).
export function text(s, x, y, color = PAL.white, align = 'left', shadow = PAL.ink, scale = 1) {
  s = String(s);
  const w = textWidth(s) * scale;
  let px = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const py = Math.round(y - 2 * scale);
  const draw = (col, ox, oy) => {
    const at = atlas(col);
    let cx = px + ox;
    for (const ch of s) {
      const code = ch.charCodeAt(0);
      const gl = GLYPHS[code] || GLYPHS[63];
      const i = (GLYPHS[code] ? code : 63) - 32;
      g.drawImage(at, i * 8, 0, 8, FONT_H, cx, py + oy, 8 * scale, FONT_H * scale);
      cx += gl[0] * scale;
    }
  };
  if (shadow) draw(shadow, scale, scale);
  draw(color, 0, 0);
  return w;
}
export function rect(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
export function frame(x, y, w, h, c) { rect(x, y, w, 1, c); rect(x, y + h - 1, w, 1, c); rect(x, y, 1, h, c); rect(x + w - 1, y, 1, h, c); }
export function panel(x, y, w, h, fill = 'rgba(10,13,22,0.88)', edge = PAL.orange) { rect(x, y, w, h, fill); frame(x, y, w, h, edge); }
export function ring(x, y, r, c, frac = 1, thick = 1) {
  g.strokeStyle = c; g.lineWidth = thick;
  g.beginPath(); g.arc(Math.round(x) + 0.5, Math.round(y) + 0.5, r, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); g.stroke();
}

// ---------------------------------------------------------------- camera & layout
export const FLOOR_Y = 64; // screen y of the current floor's ceiling line
export function sx(x, cam) { return Math.round(x - cam.x); }

// ---------------------------------------------------------------- the floor
const PROP_COLORS = {
  desk: ['#5a3a24', '#7a5236'], cabinet: ['#55606e', '#6e7a88'], shelf: ['#4e3a2a', '#6a5038'], crates: ['#6e5230', '#8e6a3e'], crate: ['#6e5230', '#8e6a3e'],
  table: ['#5a3a24', '#7a5236'], cooler: ['#8aa6b8', '#c8dce6'], bench: ['#3e3a36', '#5e5850'], plant: ['#2e5a2a', '#4e8a3a'], screen: ['#1a2a3a', '#3a6a8a'],
  stalls: ['#5a6670', '#6e7a86'], sink: ['#9aa6b0', '#c6d0d8'], bookshelf: ['#4a2e1e', '#6a4428'], sofa: ['#6a2a3a', '#8a3a4e'], piano: ['#16141a', '#2e2a34'],
  bar: ['#4a2a1a', '#7a4a2a'], palm: ['#2e5a2a', '#4e8a3a'], planter: ['#5a4a3a', '#3e7a3a'], statue: ['#8a8f9c', '#b0b4be'], cubicle: ['#5e6a7a', '#7e8a9a'],
  copier: ['#9a9ea6', '#c6cad0'], rack: ['#1e242e', '#3a4656'], bench2: ['#555', '#777'], tank: ['#2a5a5a', '#6fd3e0'], pipes: ['#4a5056', '#6a7076'],
  cart: ['#6a6e74', '#8a8e94'], luggage: ['#7a5a2a', '#c0a050'], clothes: ['#6a3a5a', '#9a5a7a'], mannequin: ['#c8b8a8', '#e0d4c8'], counter: ['#5a4030', '#8a6a4a'],
  bed: ['#6a5a7a', '#d8d0c8'], dresser: ['#5a3a24', '#7a5236'], monitors: ['#1a2a3a', '#4a8aaa'], chandelier: ['#c0a050', '#ffd23f'],
};

function drawProp(p, cam, oy, theme) {
  const [c1, c2] = PROP_COLORS[p.t] || ['#555', '#777'];
  const x = sx(p.x0, cam), w = p.x1 - p.x0, y = oy + ROOM_H - p.h;
  if (p.t === 'chandelier') { rect(x, oy + 2, w, 3, c1); rect(x + 4, oy + 5, w - 8, 3, c2); return; }
  if (p.t === 'plant' || p.t === 'palm') { rect(x + w / 2 - 2, y + p.h * 0.5, 4, p.h * 0.5, '#5a4030'); rect(x, y, w, p.h * 0.6, c2); rect(x + 2, y + 2, w - 4, p.h * 0.3, c1); return; }
  if (p.t === 'tank') { rect(x, y, w, p.h, c1); rect(x + 2, y + 2, w - 4, p.h - 6, 'rgba(111,211,224,0.35)'); rect(x, y, w, 3, '#8a8f9c'); rect(x, y + p.h - 4, w, 4, '#8a8f9c'); return; }
  if (p.t === 'rack') { rect(x, y, w, p.h, c1); for (let k = 3; k < p.h - 2; k += 5) { rect(x + 2, y + k, w - 4, 3, c2); rect(x + 4 + (k % 7), y + k + 1, 1, 1, '#7bd84a'); } return; }
  if (p.t === 'stalls') { for (let k = 0; k < w; k += 12) { rect(x + k, y, 10, p.h, c1); rect(x + k + 1, y + 1, 8, p.h - 2, c2); } return; }
  rect(x, y, w, p.h, c1);
  rect(x, y, w, 2, c2);
  if (p.t === 'desk' || p.t === 'table' || p.t === 'counter' || p.t === 'bar') { rect(x + 2, y + 2, 2, p.h - 2, c2); rect(x + w - 4, y + 2, 2, p.h - 2, c2); rect(x + 4, y + 4, w - 8, p.h - 6, 'rgba(0,0,0,0.25)'); }
  if (p.t === 'shelf' || p.t === 'bookshelf' || p.t === 'cabinet') for (let k = 8; k < p.h; k += 9) rect(x + 1, y + k, w - 2, 1, c2);
  if (p.t === 'bookshelf') for (let k = 2; k < w - 2; k += 3) rect(x + k, y + 3, 2, 5, ['#a8222c', '#6fd3e0', '#ffd23f'][k % 3]);
  if (p.t === 'crates' || p.t === 'crate') { frame(x, y, w, p.h, '#4a3420'); rect(x, y + p.h / 2, w, 1, '#4a3420'); }
  if (p.t === 'sofa') rect(x, y - 4, 4, p.h + 4, c1), rect(x + w - 4, y - 4, 4, p.h + 4, c1);
  if (p.t === 'piano') rect(x + 2, y + 2, w - 4, 2, '#e8e4dc');
  if (p.t === 'cubicle') rect(x, y, 2, p.h, c2), rect(x + w - 2, y, 2, p.h, c2);
}

// The view of a floor: what's drawn depends on what's lit (seen).
export function drawFloor(floor, cam, fx, opts = {}) {
  const fd = floor.fd, theme = ZONE_THEME[fd.zone];
  const oy = FLOOR_Y;
  const W = view.W;
  const vis = (x0, x1) => x1 >= cam.x - 4 && x0 <= cam.x + W + 4;
  // rooms: back walls, windows, vents, props, features
  for (const r of fd.rooms) {
    if (!vis(r.x0, r.x1)) continue;
    const x = sx(r.x0, cam), w = r.w;
    rect(x, oy, w, ROOM_H, theme.wall);
    rect(x, oy + ROOM_H - 22, w, 22, theme.wall2);
    rect(x, oy + ROOM_H - 23, w, 1, theme.trim);
    if (r.glass || r.kind === 'lobby') {
      // big windows on the city at night
      for (let k = 10; k < w - 18; k += 34) {
        rect(x + k, oy + (r.vent ? 22 : 10), 26, 36, '#0e1630');
        for (let s = 0; s < 6; s++) rect(x + k + 3 + ((s * 7 + r.i * 5) % 20), oy + (r.vent ? 40 : 28) + ((s * 5 + k) % 14), 2, 2, s % 2 ? '#ffd23f' : '#6fd3e0');
        frame(x + k, oy + (r.vent ? 22 : 10), 26, 36, '#3a4050');
        rect(x + k + 12, oy + (r.vent ? 22 : 10), 1, 36, '#3a4050');
      }
    } else {
      // a ceiling light and a poster or two
      rect(x + w / 2 - 8, oy + (r.vent ? DUCT_H : 0), 16, 2, '#ffe2a0');
      if (w > 150) rect(x + 26, oy + 30, 14, 18, theme.wall2), rect(x + 28, oy + 32, 10, 14, theme.trim);
    }
    if (r.vent) {
      rect(x, oy, w, DUCT_H, '#4a505a');
      rect(x, oy + DUCT_H - 2, w, 2, '#2e3238');
      for (let k = 6; k < w; k += 24) rect(x + k, oy + 3, 1, DUCT_H - 6, '#5a606a');
      for (const gx of r.grateXs) { rect(sx(gx, cam) - 8, oy + DUCT_H - 3, 16, 3, '#1a1e24'); for (let k = -7; k < 8; k += 3) rect(sx(gx, cam) + k, oy + DUCT_H - 3, 1, 3, '#7a808a'); }
    }
    for (const f of r.features) drawFeature(f, cam, oy, floor);
    for (const p of r.props) drawProp(p, cam, oy, theme);
  }
  // scorch marks that stay
  for (const [x, big] of floor.scorch) {
    const X = sx(x, cam);
    rect(X - 14 * big, oy + ROOM_H - 2, 28 * big, 2, 'rgba(10,8,8,0.55)');
    rect(X - 8 * big, oy + ROOM_H - 10 * big, 16 * big, 8 * big, 'rgba(10,8,8,0.22)');
  }
  // signs (drawn in code, naming the key for the device)
  for (const s of fd.signs) {
    if (!vis(s.x - 60, s.x + 60)) continue;
    const t = opts.signText ? opts.signText(s.text) : s.text;
    const w = textWidth(t) + 6;
    const rr = fd.rooms[s.room];
    const cx = Math.max(rr.x0 + w / 2 + 6, Math.min(rr.x1 - w / 2 - 6, s.x));
    const X = sx(cx, cam);
    rect(X - w / 2, oy + s.y - 3, w, 11, 'rgba(18,26,46,0.82)');
    frame(X - w / 2, oy + s.y - 3, w, 11, PAL.yellow);
    text(t, X, oy + s.y, PAL.yellow, 'center', null);
  }
  // loot, drums, turrets (only in lit rooms)
  const lit = (x) => floor.rooms[floor.roomAt(x)].fade > 0.02;
  for (const l of floor.loot) {
    if (!lit(l.x) || !vis(l.x - 8, l.x + 8)) continue;
    const X = sx(l.x, cam), Y = oy + ROOM_H;
    if (l.kind === 'crate') { rect(X - 6, Y - 9, 12, 9, '#3a6a3a'); rect(X - 6, Y - 9, 12, 2, '#5a9a4a'); rect(X - 1, Y - 7, 2, 5, PAL.white); rect(X - 3, Y - 5, 6, 1, PAL.white); }
    else { rect(X - 4, Y - 6, 8, 6, '#d84a3a'); rect(X - 3, Y - 7, 6, 2, '#ffd23f'); }
    if (Math.floor(floor.t * 3) % 2) rect(X - 1, Y - 13, 2, 2, PAL.white);
  }
  for (const d of floor.drums) {
    if (!lit(d.x) || !vis(d.x - 8, d.x + 8)) continue;
    const X = sx(d.x, cam), Y = oy + ROOM_H;
    rect(X - 6, Y - 16, 12, 16, '#b0281e');
    rect(X - 6, Y - 13, 12, 2, '#6a1410'); rect(X - 6, Y - 6, 12, 2, '#6a1410');
    rect(X - 4, Y - 16, 3, 16, '#d84a3a');
    rect(X - 2, Y - 11, 4, 3, PAL.yellow);
    if (d.state === 'fuse') { ring(X, Y - 8, 64, Math.floor(floor.t * 30) % 2 ? PAL.yellow : PAL.orange); }
  }
  for (const t of floor.turrets) {
    if (!vis(t.x - 20, t.box + 20) && !vis(t.box - 20, t.x + 20)) continue;
    if (!lit(t.x)) continue;
    const X = sx(t.x, cam), Y = oy + t.y;
    rect(X - 6, Y - 4, 12, 8, '#3a4048'); rect(X - 2, oy + (fd.rooms[t.room].ceil || 0), 4, Y - 4 - oy, '#2a2e34');
    const dir = t.target ? Math.sign(t.target.x - t.x) || 1 : 1;
    rect(dir > 0 ? X + 6 : X - 12, Y - 1, 6, 3, '#20242a');
    rect(X - 1, Y - 1, 2, 2, t.on ? (t.target ? PAL.red : PAL.green) : '#333');
    // sweep beam
    if (t.on) {
      const ang = (0.15 + t.ang * 0.6);
      g.fillStyle = t.target ? 'rgba(255,60,40,0.13)' : 'rgba(255,60,40,0.06)';
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 200 * dir, Y + 200 * Math.tan(ang - 0.1)); g.lineTo(X + 200 * dir, Y + 200 * Math.tan(ang + 0.25)); g.fill();
    }
    const BX = sx(t.box, cam);
    rect(BX - 4, oy + ROOM_H - 32, 8, 12, '#2a2e34'); rect(BX - 3, oy + ROOM_H - 31, 6, 4, t.on ? PAL.red : '#333');
    if (t.on && Math.floor(floor.t * 4) % 2) rect(BX - 1, oy + ROOM_H - 25, 2, 2, PAL.yellow);
  }
  // walls and doors
  for (const d of floor.doors) {
    if (!vis(d.x - 8, d.x + 8)) continue;
    const X = sx(d.x, cam);
    const top = d.kind === 'arch' ? DOOR_TOP - 12 : DOOR_TOP;
    rect(X - 4, oy, 8, top, '#2a2228');
    rect(X - 4, oy + top - 2, 8, 2, '#4a3a38');
    rect(X - 5, oy + top, 1, ROOM_H - top, '#2a2228'); rect(X + 4, oy + top, 1, ROOM_H - top, '#2a2228');
    if (d.state === 'closed' || d.state === 'ajar') {
      const sw = d.state === 'ajar' ? d.swing : 0;
      const pw = Math.max(2, Math.round(8 * (1 - sw * 0.75)));
      const hinge = floor.hero.x < d.x ? 1 : -1; // swings away from you
      const px = sw > 0 ? (hinge > 0 ? X - 4 : X + 4 - pw) : X - 4;
      rect(px - 1, oy + DOOR_TOP - 1, pw + 2, DOOR_H() + 1, '#1a1210');
      rect(px, oy + DOOR_TOP, pw, DOOR_H(), sw > 0 ? '#9a6a3a' : '#7a4e2c');
      rect(px, oy + DOOR_TOP, pw, 2, '#b07a44');
      if (pw >= 4) { rect(px + 1, oy + DOOR_TOP + 5, pw - 2, 10, '#5a3a22'); rect(px + 1, oy + DOOR_TOP + 22, pw - 2, 12, '#5a3a22'); rect(px + (hinge > 0 ? pw - 2 : 1), oy + DOOR_TOP + 18, 1, 3, PAL.yellow); }
      // listen count recorded on the door
      const heard = floor.map.heard[d.id];
      if (heard && d.state === 'closed') text(`${heard[0]}`, X, oy + DOOR_TOP - 9, heard[1] ? PAL.red : PAL.cyan, 'center');
    } else if (d.state === 'open') {
      const hinge = (d.openSide || 1);
      rect(X - 1, oy + DOOR_TOP, 3, DOOR_H(), '#9a6a3a'); rect(X - 1, oy + DOOR_TOP, 3, 1, '#b07a44');
    }
  }
  // the darkness: dimmed rooms show their layout only
  for (const r of floor.rooms) {
    const fr = fd.rooms[r.i];
    if (!vis(fr.x0, fr.x1) || r.fade >= 1) continue;
    const a = 0.7 * (1 - r.fade);
    if (r.peel > 0 && r.peel < 1) {
      const w = fr.w * (1 - r.peel);
      const x0 = r.peelDir > 0 ? fr.x1 - w : fr.x0;
      rect(sx(x0, cam), oy, w, ROOM_H, 'rgba(10,13,30,0.7)');
      rect(sx(r.peelDir > 0 ? x0 : x0 + w - 2, cam), oy, 2, ROOM_H, 'rgba(255,210,63,0.5)');
    } else if (r.peel === 0) {
      rect(sx(fr.x0, cam), oy, fr.w, ROOM_H, `rgba(10,13,30,${a.toFixed(3)})`);
    }
  }
}
export const DOOR_H = () => ROOM_H - DOOR_TOP;

function drawFeature(f, cam, oy, floor) {
  const X = sx(f.x, cam);
  if (f.t === 'stairsUp' || f.t === 'stairsDown') {
    rect(X - 12, oy + ROOM_H - 40, 24, 40, '#1a1a22');
    frame(X - 12, oy + ROOM_H - 40, 24, 40, '#5a5a66');
    const down = f.t === 'stairsDown';
    for (let k = 0; k < 5; k++) rect(X - 10 + (down ? k * 4 : 0), oy + ROOM_H - 6 - k * 7, down ? 20 - k * 4 : 4 + k * 4, 2, '#4a4a56');
    rect(X - 8, oy + ROOM_H - 50, 16, 8, down ? '#2a6a2a' : '#6a5a2a');
    text(down ? 'DN' : f.roof ? 'RF' : 'UP', X, oy + ROOM_H - 48, PAL.white, 'center', null);
  }
  if (f.t === 'exit') {
    rect(X - 16, oy + ROOM_H - 46, 32, 46, '#20303a');
    rect(X - 14, oy + ROOM_H - 44, 28, 44, 'rgba(111,211,224,0.35)');
    rect(X - 1, oy + ROOM_H - 46, 2, 46, '#8a8f9c');
    rect(X - 12, oy + ROOM_H - 56, 24, 8, '#2a6a2a'); text('EXIT', X, oy + ROOM_H - 54, PAL.white, 'center', null);
  }
  if (f.t === 'shaft') {
    rect(X - 12, oy + ROOM_H - 42, 24, 42, '#5a606a');
    rect(X - 10, oy + ROOM_H - 40, 9, 40, '#3a3e46'); rect(X + 1, oy + ROOM_H - 40, 9, 40, '#3a3e46');
    if (f.drop) { rect(X - 3, oy + ROOM_H - 40, 6, 40, '#05070c'); }
    rect(X - 6, oy + ROOM_H - 48, 12, 5, '#2a2e34'); rect(X - 1, oy + ROOM_H - 47, 2, 3, PAL.red);
    if (f.drop) for (let k = 0; k < 4; k++) rect(X - 10 + k * 6, oy + ROOM_H - 30, 4, 2, k % 2 ? PAL.yellow : PAL.ink);
  }
  if (f.t === 'elevator') {
    const on = floor.ctx.landingPowered;
    rect(X - 14, oy + ROOM_H - 46, 28, 46, '#8a8f9c');
    rect(X - 12, oy + ROOM_H - 44, 11, 44, '#5a606a'); rect(X + 1, oy + ROOM_H - 44, 11, 44, '#5a606a');
    rect(X - 4, oy + ROOM_H - 54, 8, 6, '#1a1e24'); rect(X - 2, oy + ROOM_H - 53, 4, 4, on ? PAL.green : '#402020');
  }
  if (f.t === 'fuse') {
    const on = floor.ctx.landingPowered;
    rect(X - 7, oy + ROOM_H - 44, 14, 18, '#3a4048'); frame(X - 7, oy + ROOM_H - 44, 14, 18, '#6a707a');
    rect(X - 2, oy + ROOM_H - 41 + (on ? 0 : 8), 4, 6, on ? PAL.green : PAL.red);
    if (!on && Math.floor(floor.t * 2) % 2) rect(X - 1, oy + ROOM_H - 49, 2, 3, PAL.yellow);
  }
}

// Floors above and below: dark slices (with what the map knows, dimly).
export function drawSlice(fd, map, cam, oy) {
  if (!fd) { rect(0, oy, view.W, ROOM_H, '#0a0d16'); return; }
  const theme = ZONE_THEME[fd.zone];
  rect(0, oy, view.W, ROOM_H, '#0c1020');
  for (const r of fd.rooms) {
    const x = sx(r.x0, cam);
    if (x > view.W || x + r.w < 0) continue;
    const seen = map && map.seen.has(r.i);
    rect(x, oy, r.w, ROOM_H, theme.wall);
    rect(x, oy + ROOM_H - 22, r.w, 22, theme.wall2);
    if (r.glass || r.kind === 'lobby') for (let k = 10; k < r.w - 18; k += 34) rect(x + k, oy + (r.vent ? 22 : 10), 26, 36, '#0e1630');
    if (r.vent) rect(x, oy, r.w, DUCT_H, '#4a505a');
    for (const p of r.props) rect(sx(p.x0, cam), oy + ROOM_H - p.h, p.x1 - p.x0, p.h, '#3a2a24');
    for (const f of r.features) if (f.t === 'stairsUp' || f.t === 'stairsDown' || f.t === 'shaft' || f.t === 'elevator') rect(sx(f.x, cam) - 12, oy + ROOM_H - 40, 24, 40, '#1a1a22');
    rect(x, oy, r.w, ROOM_H, seen ? 'rgba(8,10,22,0.72)' : 'rgba(8,10,22,0.86)');
    rect(x - 4, oy, 8, ROOM_H, '#07090f');
  }
}
export function drawSlab(oy) { rect(0, oy, view.W, SLAB, '#2a2e38'); rect(0, oy, view.W, 1, '#3e4452'); }

// ---------------------------------------------------------------- people
export function drawHero(h, cam, oy, t, colors = null, alpha = 1) {
  const def = colors || h.def;
  const X = sx(h.x, cam), Y = oy + Math.round(h.y);
  if (h.invuln > 0 && !h.dead && Math.floor(t * 20) % 2 && h.state !== 'roll') return;
  g.globalAlpha = alpha;
  const f = h.face;
  if (h.state === 'vent') {
    // crawling in the duct
    const bob = Math.floor(h.walkT * 8) % 2;
    rect(X - 9, Y - 6 + bob, 14, 5, def.color);
    rect(X + f * 6 - 2, Y - 8, 5, 5, def.skin); rect(X + f * 6 - 2, Y - 8, 5, 2, def.hair);
    rect(X - 9, Y - 2, 3, 2, '#2a2a34'); rect(X + 2, Y - 2, 3, 2, '#2a2a34');
    g.globalAlpha = 1; return;
  }
  if (h.state === 'roll') {
    const a = h.stateT * 18;
    rect(X - 6, Y - 12, 12, 12, def.color); rect(X - 4 + Math.round(Math.cos(a) * 3), Y - 10 + Math.round(Math.sin(a) * 3), 5, 5, def.skin);
    g.globalAlpha = 1; return;
  }
  const crouch = h.crouch;
  const sq = h.squash || 0; // + = squashed (landing), - = stretched (jump)
  const bodyH = (crouch ? 16 : 26) * (1 - sq * 0.25);
  const top = Y - bodyH;
  const legH = crouch ? 5 : 9;
  // legs
  const step = h.onGround && Math.abs(h.vx) > 5 ? Math.floor(h.walkT * 8) % 4 : 0;
  const lo = [0, 2, 0, -2][step];
  if (!h.onGround) { rect(X - 4, Y - legH, 3, legH - 2, '#2a2a34'); rect(X + 1, Y - legH + 1, 3, legH - 3, '#2a2a34'); }
  else { rect(X - 4 + lo, Y - legH, 3, legH, '#2a2a34'); rect(X + 1 - lo, Y - legH, 3, legH, '#2a2a34'); }
  // torso
  const torsoH = bodyH - legH - 7;
  rect(X - 5, top + 7, 10, torsoH, def.color);
  rect(X - 5, top + 7, 10, 1, def.accent);
  if (def.id === 'whisper') rect(X - 1 + f, top + 8, 2, torsoH - 2, PAL.red);
  if (def.id === 'mags') rect(X - 5, top + 7 + torsoH - 3, 10, 2, '#5a3a1a');
  // head
  rect(X - 3, top, 7, 7, def.skin);
  rect(X - 3, top, 7, 2, def.hair);
  if (def.id === 'deuce') rect(X - 3 + (f > 0 ? 0 : 3), top - 2, 4, 2, def.hair);
  rect(X + (f > 0 ? 2 : -2), top + 3, 1, 1, PAL.ink);
  // gun arm (recoil kicks back a pixel)
  const armY = top + 9 + (crouch ? -1 : 0);
  const rk = h.recoil > 0.5 ? 1 : 0;
  if (h.state === 'kick') {
    const ext = h.stateT > 0.06 && h.stateT < 0.2 ? 10 : 4;
    rect(f > 0 ? X : X - ext, Y - legH, ext, 3, '#2a2a34');
  }
  rect(f > 0 ? X + 3 - rk : X - 8 + rk, armY, 5, 2, def.skin);
  rect(f > 0 ? X + 7 - rk : X - 11 + rk, armY - 1, 5, 3, '#30343c');
  if (def.weapon === 'pistols') rect(f > 0 ? X - 2 : X - 3, armY + 2, 5, 2, def.skin);
  if (def.weapon === 'shotgun') rect(f > 0 ? X + 7 - rk : X - 14 + rk, armY - 1, 8, 2, '#5a3a22');
  if (h.overloadT > 0) ring(X, top + 10, 14, PAL.cyan, h.overloadT / 1.5, 2);
  g.globalAlpha = 1;
}

const PARTY = [['#1a1a22', '#e8e4dc'], ['#8a1a4a', '#d8a0c0'], ['#1a3a6a', '#c0d0e8'], ['#6a5a1a', '#ffd23f']];
export function drawZombie(z, cam, oy, t, heroes) {
  const X = sx(z.x, cam), Y = oy + Math.round(z.y);
  const f = z.face;
  let skin = '#7bd84a', skinD = '#4a8a2a', cloth = '#4a4a3a', cloth2 = '#3a3a2e';
  if (z.type === 'runner') { cloth = '#5a3a3a'; cloth2 = '#3a2a2a'; }
  if (z.party) { const p = PARTY[(z.id.length + z.id.charCodeAt(z.id.length - 1)) % PARTY.length]; cloth = p[0]; cloth2 = p[1]; }
  if (z.type === 'risen' && z.hero && heroes[z.hero]) { const hd = heroes[z.hero]; cloth = hd.color; cloth2 = hd.accent; skin = '#8ab86a'; skinD = '#5a7a4a'; }
  if (z.flash > 0) { skin = cloth = cloth2 = skinD = PAL.white; }
  if (z.asleep) {
    // slumped
    rect(X - 6, Y - 14, 12, 12, cloth); rect(X - 7, Y - 3, 16, 3, cloth2);
    rect(X + f * 4 - 3, Y - 19, 7, 7, skin); rect(X + f * 4 - 3, Y - 13, 7, 1, skinD);
    rect(X + f * 6 - 2, Y - 8, 6, 2, skin);
    const zt = (t * 0.8 + (z.x % 7) / 7) % 1;
    const agit = z.wakeT > 1.5;
    text(agit ? 'Z!' : 'z', X + 5 + zt * 5, Y - 26 - zt * 8, agit ? PAL.yellow : '#c8d8ff', 'left', PAL.ink);
    if (zt > 0.35) text('Z', X + 10 + zt * 4, Y - 34 - zt * 7, '#c8d8ff', 'left', PAL.ink);
    return;
  }
  const hunch = z.type === 'runner' ? 3 : 2;
  const step = Math.abs(z.vx) > 3 ? Math.floor(t * (z.type === 'runner' ? 12 : 5) + z.x * 0.1) % 2 : 0;
  rect(X - 4 + step, Y - 8, 3, 8, cloth2); rect(X + 1 - step, Y - 8, 3, 8, cloth2);
  rect(X - 5 + f, Y - z.h + 6, 10, z.h - 13, cloth);
  rect(X - 3 + f * hunch, Y - z.h, 7, 7, skin);
  rect(X - 3 + f * hunch, Y - z.h + 6, 7, 1, skinD);
  rect(X + f * (hunch + 2), Y - z.h + 2, 1, 1, '#ff3a2a');
  const reach = z.bite > 0 ? 9 : 6;
  rect(f > 0 ? X + 2 : X - 2 - reach, Y - z.h + 9, reach, 2, skin);
  rect(f > 0 ? X + 1 : X - 1 - reach, Y - z.h + 12, reach - 1, 2, skinD);
  if (z.alert > 0) text('!', X, Y - z.h - 16, PAL.yellow, 'center', PAL.red, 2);
  // a 1-px green glow outline so zombies read on any wall
  if (!z.flash) { rect(X - 6 + f, Y - z.h + 6, 1, z.h - 14, 'rgba(123,216,74,0.55)'); rect(X + 5 + f, Y - z.h + 6, 1, z.h - 14, 'rgba(123,216,74,0.55)'); }
  if (z.stun > 0) for (let k = 0; k < 3; k++) { const a = t * 8 + k * 2.1; rect(X + Math.cos(a) * 6, Y - z.h - 4 + Math.sin(a) * 2, 2, 2, PAL.yellow); }
  if (!z.aware && z.notice > 0) text('?', X, Y - z.h - 12, PAL.grey, 'center');
}
