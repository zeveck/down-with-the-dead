// render.js: the canvas, the scaling rule, the bitmap font, and drawing the
// floor with shapes standing in for the art (milestone 2 swaps in sprites).
import { GLYPHS, GLYPHS_BOLD, FONT_H, CAP_TOP } from './fontdata.js';
import { FLOOR_W, ROOM_H, SLAB, DOOR_TOP, DUCT_H, FLOOR_PITCH } from './consts.js';

export const H = 270;
export const view = { W: 480, scale: 1, ox: 0, oy: 0, devW: 0, devH: 0, dpr: 1, safeL: 0, safeR: 0 };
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
// run fn with every drawing call going to another canvas's context
export function drawInto(ctx, fn) { const was = g; g = ctx; try { fn(); } finally { g = was; } }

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
  // the notch / rounded corners (env(safe-area-inset-*)) that reach into the
  // game area past the letterbox, in logical px: the HUD keeps clear of them
  const ins = safeInsets();
  view.safeL = Math.max(0, Math.ceil((ins.l * dpr - view.ox) / s));
  view.safeR = Math.max(0, Math.ceil((ins.r * dpr - view.ox) / s));
}
let probe = null;
function safeInsets() {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return { l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0 };
}
// A size change the browser didn't announce (a phone settling its viewport
// as the page loads): checked before each frame is drawn.
export function checkSize() {
  const dpr = window.devicePixelRatio || 1;
  if (Math.round(innerWidth * dpr) !== view.devW || Math.round(innerHeight * dpr) !== view.devH || dpr !== view.dpr) resize();
}
// The play view's world layer (phones): the world drawn at fewer logical
// pixels (W / zoom by H / zoom) into its own canvas and scaled once, straight
// to the screen, under the HUD layer (buf). One resample, so a phone at device
// scale 4 gets every world pixel as an even 5x5 block.
let wbuf = null, wg = null, worldOn = 0;
export function beginWorld(zoom) {
  const ww = Math.ceil(view.W / zoom), wh = Math.ceil(H / zoom);
  if (!wbuf) { wbuf = document.createElement('canvas'); wg = wbuf.getContext('2d'); }
  if (wbuf.width !== ww || wbuf.height !== wh) { wbuf.width = ww; wbuf.height = wh; }
  wg.imageSmoothingEnabled = false;
  g.clearRect(0, 0, view.W, H); // the HUD layer starts see-through
  worldOn = zoom;
  const main = g; g = wg;
  return { W: view.W / zoom, H: H / zoom, end: () => { g = main; } };
}
export function present() {
  sctx.imageSmoothingEnabled = false;
  sctx.fillStyle = PAL.navy;
  sctx.fillRect(0, 0, view.devW, view.devH);
  const dw = Math.round(view.W * view.scale), dh = Math.round(H * view.scale);
  if (worldOn) sctx.drawImage(wbuf, 0, 0, view.W / worldOn, H / worldOn, view.ox, view.oy, dw, dh);
  sctx.drawImage(buf, 0, 0, view.W, H, view.ox, view.oy, dw, dh);
  lastWorld = worldOn; worldOn = 0;
}
let lastWorld = 0;
export function snapshot() {
  const c = document.createElement('canvas'); c.width = buf.width; c.height = H;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  if (lastWorld && wbuf) x.drawImage(wbuf, 0, 0, view.W / lastWorld, H / lastWorld, 0, 0, view.W, H);
  x.drawImage(buf, 0, 0);
  return c;
}
// CSS pixel -> logical pixel
export function toLogical(cx, cy) {
  return { x: (cx * view.dpr - view.ox) / view.scale, y: (cy * view.dpr - view.oy) / view.scale };
}

// ---------------------------------------------------------------- font
// Silkscreen (OFL, game/fonts/), rasterised 1-bit into fontdata.js.
const atlases = new Map();
const CELL = 12;
function atlas(color, bold) {
  const key = color + (bold ? 'b' : '');
  if (atlases.has(key)) return atlases.get(key);
  const G = bold ? GLYPHS_BOLD : GLYPHS;
  const codes = Object.keys(G).map(Number);
  const c = document.createElement('canvas');
  c.width = codes.length * CELL; c.height = FONT_H;
  const a = c.getContext('2d');
  a.fillStyle = color;
  const pos = new Map();
  codes.forEach((code, i) => {
    pos.set(code, i * CELL);
    G[code][1].forEach((bits, y) => { for (let x = 0; x < CELL; x++) if (bits & (1 << x)) a.fillRect(i * CELL + x, y, 1, 1); });
  });
  const at = { c, pos, G };
  atlases.set(key, at);
  return at;
}
const glyph = (G, ch) => G[ch.charCodeAt(0)] || G[63];
export function textWidth(s, scale = 1, bold = false) {
  const G = bold ? GLYPHS_BOLD : GLYPHS;
  let w = 0; for (const ch of String(s)) w += glyph(G, ch)[0];
  return Math.max(0, w - 1) * scale;
}
// y is the top of the cap height (caps are 5 px tall at scale 1).
// Headings (scale >= 2) use the bold cut.
export function text(s, x, y, color = PAL.white, align = 'left', shadow = PAL.ink, scale = 1, bold = scale >= 2) {
  s = String(s);
  const w = textWidth(s, scale, bold);
  const px = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const py = Math.round(y - CAP_TOP * scale);
  const draw = (col, ox, oy) => {
    const at = atlas(col, bold);
    let cx = px + ox;
    for (const ch of s) {
      const code = ch.charCodeAt(0);
      const k = at.G[code] ? code : 63;
      g.drawImage(at.c, at.pos.get(k), 0, CELL, FONT_H, cx, py + oy, CELL * scale, FONT_H * scale);
      cx += at.G[k][0] * scale;
    }
  };
  if (shadow) draw(shadow, scale, scale);
  draw(color, 0, 0);
  return w;
}
// Word-wrap to a width; returns lines.
export function wrap(s, maxW, scale = 1) {
  const out = []; let line = '';
  const words = [];
  for (const w of String(s).split(' ')) { // "floor 6." stays together: a floor number never ends up alone on a line
    if (words.length && /^floors?$/i.test(words[words.length - 1]) && /^\d+[.,;:!?]*$/.test(w)) words[words.length - 1] += ` ${w}`; else words.push(w);
  }
  for (const word of words) {
    const t = line ? `${line} ${word}` : word;
    if (textWidth(t, scale) > maxW && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  // never one word alone on the last line: bring a word down when it fits
  if (out.length > 1 && !out[out.length - 1].includes(' ')) {
    const prev = out[out.length - 2].split(' ');
    if (prev.length > 1) {
      const moved = `${prev[prev.length - 1]} ${out[out.length - 1]}`;
      if (textWidth(moved, scale) <= maxW) { out[out.length - 2] = prev.slice(0, -1).join(' '); out[out.length - 1] = moved; }
    }
  }
  return out;
}
export function rect(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
export function frame(x, y, w, h, c) { rect(x, y, w, 1, c); rect(x, y + h - 1, w, 1, c); rect(x, y, 1, h, c); rect(x + w - 1, y, 1, h, c); }
export function panel(x, y, w, h, fill = 'rgba(10,13,22,0.88)', edge = PAL.orange) { rect(x, y, w, h, fill); frame(x, y, w, h, edge); }
// A ring on the pixel grid (no smooth edges); frac draws an arc from 12 o'clock;
// sy < 1 squashes it into an oval (Code Blue's shock ring stays inside the room).
export function ring(x, y, r, c, frac = 1, thick = 1, sy = 1) {
  if (r <= 0) return;
  g.fillStyle = c;
  const cx = Math.round(x), cy = Math.round(y);
  const n = Math.max(8, Math.ceil(2 * Math.PI * r * frac * 1.3));
  let lx = null, ly = null;
  for (let k = 0; k <= n; k++) {
    const a = -Math.PI / 2 + (k / n) * frac * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * r), py = Math.round(cy + Math.sin(a) * r * sy);
    if (px === lx && py === ly) continue;
    lx = px; ly = py;
    g.fillRect(px - (thick >> 1), py - (thick >> 1), thick, thick);
  }
}
// A filled pixel disc.
export function disc(cx, cy, r, c) {
  r = Math.round(r); if (r <= 0) return;
  g.fillStyle = c;
  cx = Math.round(cx); cy = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.8)); g.fillRect(cx - w, cy + dy, w * 2 + 1, 1); }
}
// Draw an image (or a region of one) at whole pixels.
export function img(i, x, y, o = {}) {
  if (!i) return;
  const { sx = 0, sy = 0, sw = i.width, sh = i.height, flip = false, alpha = 1 } = o;
  if (alpha !== 1) g.globalAlpha = alpha;
  if (flip) { g.save(); g.translate(Math.round(x) + sw, Math.round(y)); g.scale(-1, 1); g.drawImage(i, sx, sy, sw, sh, 0, 0, sw, sh); g.restore(); }
  else g.drawImage(i, sx, sy, sw, sh, Math.round(x), Math.round(y), sw, sh);
  if (alpha !== 1) g.globalAlpha = 1;
}
// 9-slice: insets [l, t, r, b]; edges and the centre stretch.
export function nine(i, ins, x, y, w, h, alpha = 1) {
  if (!i) { panel(x, y, w, h); return; }
  const [l, t, r, b] = ins;
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const W = i.width, Hh = i.height, cw = W - l - r, ch = Hh - t - b;
  const iw = Math.max(0, w - l - r), ih = Math.max(0, h - t - b);
  if (alpha !== 1) g.globalAlpha = alpha;
  const d = (sx, sy, sw, sh, dx, dy, dw, dh) => { if (dw > 0 && dh > 0) g.drawImage(i, sx, sy, sw, sh, dx, dy, dw, dh); };
  d(0, 0, l, t, x, y, l, t); d(l, 0, cw, t, x + l, y, iw, t); d(W - r, 0, r, t, x + l + iw, y, r, t);
  d(0, t, l, ch, x, y + t, l, ih); d(l, t, cw, ch, x + l, y + t, iw, ih); d(W - r, t, r, ch, x + l + iw, y + t, r, ih);
  d(0, Hh - b, l, b, x, y + t + ih, l, b); d(l, Hh - b, cw, b, x + l, y + t + ih, iw, b); d(W - r, Hh - b, r, b, x + l + iw, y + t + ih, r, b);
  if (alpha !== 1) g.globalAlpha = 1;
}
export const FLOOR_Y = 64; // screen y of the current floor's ceiling line
export function sx(x, cam) { return Math.round(x - cam.x); }
