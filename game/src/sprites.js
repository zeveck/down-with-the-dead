// sprites.js: characters from the sprite manifest, drawn on the 1x grid.
// Frames face right (flip for left). Variants are made once per sheet:
//   base, white (hit flash), bare (weapon pixels hidden, for held heavy
//   weapons), barewhite (both: a paddle hero's hit flash), alt (the reserved weapon ramp recoloured: the alternate weapon),
//   party0..3 (party-goer recolours of the shambler), dark (silhouette).
import { A, im } from './assets.js';
import { ctx2d } from './render.js';
import { lookPixels, headMask, LOOKS } from './newcomers.js';
import { HEROES, WEAPONS } from './crew.js';

const WEAPON_RAMP = [[170, 182, 210], [100, 111, 140], [44, 50, 70]]; // hi, mid, lo
// Alternate weapons: each hero's own ramp (hi, mid, lo).
const ALT_RAMP = {
  deuce: [[255, 210, 63], [199, 154, 30], [107, 62, 34]],    // brass hand cannons
  mags: [[208, 143, 98], [142, 86, 54], [62, 36, 22]],       // wood-stock double-barrel
  whisper: [[76, 82, 102], [44, 50, 70], [10, 13, 22]],      // black SMG
  kaboom: [[180, 207, 134], [116, 149, 79], [61, 85, 51]],   // olive cluster launcher
  nick: [[208, 143, 98], [124, 69, 34], [62, 36, 22]],       // lever rifle wood
  unit9: [[111, 211, 224], [31, 125, 116], [28, 42, 76]],    // arc zapper
  vesper: [[224, 64, 74], [168, 34, 44], [92, 16, 24]],      // bat swarm crimson
};
const PARTY = [[26, 26, 34], [138, 26, 74], [26, 58, 106], [106, 90, 26]];
const cache = new Map();

// A newcomer wears their type's sprites recoloured: the id 'mags~3' is Mags's
// sheets in newcomer look 3 (newcomers.js LOOKS), 'risen-mags~3' their risen body.
const splitLook = (id) => { const k = id.indexOf('~'); return k < 0 ? [id, 0] : [id.slice(0, k), +id.slice(k + 1) || 0]; };
const typeOf = (base) => (base.startsWith('risen-') ? base.slice(6) : base);
export function charDef(id) { return A.sprites?.[splitLook(id)[0]] || null; }

// The look's recoloured sheet (a canvas, built once per id): exact colour
// swaps, nearest-neighbour, so the outline and the pixel grid stay as drawn.
function lookSheet(id) {
  const key = `${id}|look`;
  if (cache.has(key)) return cache.get(key);
  const [base, look] = splitLook(id);
  const def = A.sprites?.[base], src = def && im(`sprites/${def.sheet}`);
  if (!src) return null;
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const frames = [];
  for (const [name, an] of Object.entries(def.animations)) for (const fr of an.frames) frames.push({ fr, crawl: name === 'crawl', ball: name === 'special' && def.special === 'roll' });
  const mask = headMask(d.data, d.width, d.height, frames, LOOKS[typeOf(base)]?.headRows);
  lookPixels(d.data, d.width, d.height, typeOf(base), look, (x, y) => mask[y * d.width + x] === 1, base.startsWith('risen-') ? 'risen' : 'sprite');
  g.putImageData(d, 0, 0);
  cache.set(key, c);
  return c;
}

// The sheet for a character in a variant (a canvas, built once).
// one flat colour: the outlines a listen leaves (world.js drawHeard, issue #25)
const HEARD = { 'heard-awake': [255, 74, 74], 'heard-asleep': [92, 225, 255], sensed: [104, 126, 178] }; // (sensed: the Mk II sensors' flat shapes)
export function sheetOf(id, variant = 'base') {
  const key = `${id}|${variant}`;
  if (cache.has(key)) return cache.get(key);
  const def = charDef(id);
  const [base, look] = splitLook(id);
  const src = def && (look ? lookSheet(id) : im(`sprites/${def.sheet}`));
  if (!src) return null;
  if (variant === 'base') { cache.set(key, src); return src; }
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  let mask = null;
  if ((variant === 'bare' || variant === 'barewhite' || variant === 'alt') && def.maskSheet) {
    const m = im(`sprites/${def.maskSheet}`);
    if (m) { const mc = document.createElement('canvas'); mc.width = m.width; mc.height = m.height; const mg = mc.getContext('2d'); mg.drawImage(m, 0, 0); mask = mg.getImageData(0, 0, m.width, m.height).data; }
  }
  // the new zombies: zone variants (v:<name>) and elites (e:<name>), joined by '|'
  if (variant.includes(':')) { mobSheet(id, def, g, d, variant); cache.set(key, c); return c; }
  const ramp = ALT_RAMP[base];
  const party = variant.startsWith('party') ? PARTY[+variant.slice(5) % PARTY.length] : null;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const r = px[i], gg = px[i + 1], b = px[i + 2];
    if (variant === 'barewhite') { if (mask && mask[i] > 0) px[i + 3] = 0; else { px[i] = 255; px[i + 1] = 252; px[i + 2] = 240; } continue; }
    if (variant === 'white') { px[i] = 255; px[i + 1] = 252; px[i + 2] = 240; continue; }
    if (HEARD[variant]) { [px[i], px[i + 1], px[i + 2]] = HEARD[variant]; continue; }
    if (variant === 'dark') { px[i] = 8; px[i + 1] = 10; px[i + 2] = 22; continue; }
    // seen across a dark room: its own shading, but only in cool greys
    if (variant === 'grey') { const l = r * 0.3 + gg * 0.55 + b * 0.15; px[i] = 26 + l * 0.42; px[i + 1] = 31 + l * 0.46; px[i + 2] = 48 + l * 0.5; continue; }
    if (variant === 'bare' && mask && mask[i] > 0) { px[i + 3] = 0; continue; }
    if (variant === 'alt' && ramp) {
      for (let k = 0; k < 3; k++) {
        const w = WEAPON_RAMP[k];
        if (r === w[0] && gg === w[1] && b === w[2] && (!mask || mask[i] > 0)) { [px[i], px[i + 1], px[i + 2]] = ramp[k]; break; }
      }
      continue;
    }
    if (party) {
      // keep green skin and the glow outline; recolour the clothes
      const skin = gg > r + 8 && gg > b;
      if (!skin) {
        const lum = (r * 0.3 + gg * 0.55 + b * 0.15) / 160;
        px[i] = Math.min(255, party[0] * lum + 20 * lum); px[i + 1] = Math.min(255, party[1] * lum + 20 * lum); px[i + 2] = Math.min(255, party[2] * lum + 20 * lum);
      }
    }
  }
  g.putImageData(d, 0, 0);
  cache.set(key, c);
  return c;
}

export function anim(id, name) {
  const def = charDef(id);
  if (!def) return null;
  return def.animations[name] || def.animations.idle;
}
export function frameAt(an, t, loop = true) {
  const n = an.frames.length;
  let i = Math.floor(t * an.fps);
  i = loop ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i));
  return i;
}

// Draw one frame with its feet on (x, feetY). face: 1 right, -1 left.
// o: { variant, alpha, sx, sy (squash scales), rot (radians about the feet),
//      breathe (px: top rows shift down), pivotY (rotation pivot above feet),
//      scale (a whole number: drawn that many screen px per sprite px, still on
//      the pixel grid; people standing in a painting are drawn at 2) }
export function drawFrame(id, animName, fi, x, feetY, face = 1, o = {}) {
  const def = charDef(id);
  if (!def) return false;
  const an = def.animations[animName] || def.animations.idle;
  // a paddle hero (Patch): the sheet's gun hidden, paddles drawn at the hand point instead
  // (base: plain, alt: Code Blue's brighter glow, white: the hit flash); 'bare' (a found
  // weapon in hand) or o.paddles === false: no paddles
  const v0 = o.variant || 'base', pad = PADDLE_HEROES.has(splitLook(id)[0]) && an.hand && o.paddles !== false && (v0 === 'base' || v0 === 'alt' || v0 === 'white') ? v0 : null;
  const sheet = sheetOf(id, pad ? (pad === 'white' ? 'barewhite' : 'bare') : v0);
  if (!sheet) return false;
  const [fx, fy, fw, fh] = an.frames[Math.min(fi, an.frames.length - 1)];
  const ax = an.anchorX ?? fw / 2, fr = (an.floorRow ?? def.feetRow) + 1; // (a lying body's frame rests on its floorRow: issue #20)
  const g = ctx2d();
  const k = Math.max(1, Math.round(o.scale || 1));
  const plain = !o.sx && !o.sy && !o.rot && (o.alpha ?? 1) === 1 && k === 1;
  const X = Math.round(x), Y = Math.round(feetY);
  if (plain && face > 0 && !o.breathe && !pad) { g.drawImage(sheet, fx, fy, fw, fh, X - ax, Y - fr, fw, fh); return true; }
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  g.translate(X, Y - (o.pivotY || 0) * k);
  if (o.rot) g.rotate(o.rot * face);
  g.scale(face * (o.sx || 1) * k, (o.sy || 1) * k);
  const oy = -fr + (o.pivotY || 0);
  if (o.breathe) {
    const split = Math.round(fh * 0.55); // legs stay, the top half breathes
    g.drawImage(sheet, fx, fy + split, fw, fh - split, -ax, oy + split, fw, fh - split);
    g.drawImage(sheet, fx, fy, fw, split, -ax, oy + o.breathe, fw, split);
  } else g.drawImage(sheet, fx, fy, fw, fh, -ax, oy, fw, fh);
  if (pad) {
    const pt = an.hand[Math.min(fi, an.hand.length - 1)];
    if (pt) drawPaddles(g, Math.round(pt[0] - ax), Math.round(oy + pt[1] + (o.breathe && pt[1] < Math.round(fh * 0.55) ? o.breathe : 0)), pad);
  }
  g.restore();
  return true;
}

// Patch's kit (requests 116-119): the heroes whose signature weapon is held as paddles
const PADDLE_HEROES = new Set(Object.values(HEROES).filter((h) => WEAPONS[h.weapon]?.paddles).map((h) => h.id));
export const holdsPaddles = (id) => PADDLE_HEROES.has(splitLook(id)[0]);
// Two defibrillator paddles and their coiled cable, drawn in the frame's own space (facing
// right; the caller's transform flips, scales and turns them with the body) centred on the
// hand point (hx, hy). kind: 'base', 'alt' (Code Blue: the plates glow) or 'white' (hit flash).
function drawPaddles(g, hx, hy, kind) {
  const W = kind === 'white', glow = kind === 'alt';
  const C = W ? { ink: '#fffcf0', grip: '#fffcf0', gripLo: '#fffcf0', plate: '#fffcf0', plateHi: '#fffcf0', btn: '#fffcf0', cord: '#fffcf0', cordHi: '#fffcf0' }
    : { ink: '#14161c', grip: '#e8e4dc', gripLo: '#8a8f9c', plate: glow ? '#fff6c0' : '#aab6d2', plateHi: glow ? '#ffffff' : '#e8ecf4', btn: glow ? '#ffd23f' : '#e03030', cord: '#2a2f3a', cordHi: '#5a6070' };
  const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // the coiled cable: from the back paddle's grip down and back to her hip, a loop every 2 px
  for (let i = 0; i < 7; i++) r(hx - 4 - i, hy + 2 + (i >> 1) + (i % 2 ? 1 : 0), 1, 1, i % 2 ? C.cordHi : C.cord);
  const paddle = (x, y, back) => {
    r(x - 3, y - 2, 5, 4, C.ink); r(x + 1, y - 4, 3, 8, C.ink); // the outline
    r(x - 2, y - 1, 3, 2, back ? C.gripLo : C.grip); r(x - 1, y - 2, 1, 1, C.btn); // the grip and its button
    r(x + 2, y - 3, 1, 6, back ? C.gripLo : C.plate); r(x + 1, y - 2, 1, 4, back ? C.gripLo : C.plateHi); // the plate
  };
  paddle(hx - 2, hy + 2, true);
  paddle(hx, hy, false);
  if (glow) { r(hx + 4, hy - 2, 1, 1, '#ffd23f'); r(hx + 4, hy + 1, 1, 1, '#ffd23f'); r(hx + 5, hy - 1, 1, 1, '#fffcf0'); } // Code Blue's charged edge
}

// The hand point (weapon-mask centre) of a frame, in screen space.
export function handPoint(id, animName, fi, x, feetY, face = 1, front = false) {
  const def = charDef(id);
  const an = def?.animations[animName];
  if (!an || !an.hand) return null;
  const pt = (front && an.handFront ? an.handFront : an.hand)[Math.min(fi, an.hand.length - 1)];
  if (!pt) return null; // a bare-handed frame (Nick's haymaker) has no hand point
  const [hx, hy] = pt;
  const ax = an.anchorX ?? an.frames[0][2] / 2;
  return { x: Math.round(x + (hx - ax) * face), y: Math.round(feetY - (def.feetRow + 1) + hy) };
}

// Where each portrait's face sits (issue #5: one fixed crop cut chins, beards and
// noses off): the top-left of a 26 px square holding the whole face, brow to chin,
// read off the 64 px portrait files. A bigger square grows round the same middle.
const FACE = { deuce: [22, 9], mags: [22, 9], whisper: [20, 10], kaboom: [23, 8], patch: [22, 10], nick: [20, 11], unit9: [22, 6], vesper: [21, 10], kilowatt: [24, 11] };
export function faceCrop(heroId, size = 26) {
  const [base] = splitLook(heroId);
  const [x, y] = FACE[base] || [20, 7];
  // bigger: grows round the middle; smaller: keeps the front of the face and the chin (the back of the head goes)
  if (size >= 26) { const d = Math.floor((size - 26) / 2); return { sx: x - d, sy: y - d, sw: size, sh: size }; }
  return { sx: x + (26 - size) - 1, sy: y + (26 - size) - 2, sw: size, sh: size };
}

export function portrait(heroId) {
  const d = charDef(heroId);
  const src = d?.portrait ? im(d.portrait) : null;
  const [base, look] = splitLook(heroId);
  if (!src || !look) return src;
  const key = `${heroId}|portrait`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const px = g.getImageData(0, 0, c.width, c.height);
  // the portrait's head: the rows above its type's shoulder line (newcomers.js portraitHead)
  const hy = Math.round((LOOKS[base]?.portraitHead ?? 64) * src.height / 64);
  lookPixels(px.data, px.width, px.height, base, look, (x, y) => y < hy, 'portrait');
  g.putImageData(px, 0, 0);
  cache.set(key, c);
  return c;
}

// Which sprite a zombie wears. Kinds whose behaviour still stands in
// (milestone 3) already show as themselves.
export function zombieSprite(z) {
  if (z.type === 'risen' && z.hero && charDef(`risen-${z.hero}`)) return z.look ? `risen-${z.hero}~${z.look}` : `risen-${z.hero}`; // a risen newcomer keeps their colours
  const k = z.shownType || z.type;
  if (k === 'swarm') return 'crawler-small';
  if (charDef(k)) return k;
  return 'shambler';
}

// ---------------------------------------------------------------- the new zombies' looks
// Zone variants: clothes recoloured two-tone by brightness (skin and the glow
// outline kept), a small accessory per frame. Elites: the glow outline in the
// elite's colour (armoured steel, rager red, tough gold with a second pixel of
// outline, toxic acid-green; burning keeps the green: its flames are the cue),
// the helmet and vest baked onto armoured frames (vest clipped to the body).
const OUTLINE = [123, 216, 74];
const VAR_COL = {
  caterer: [[236, 232, 222], [34, 32, 40]], office: [[150, 182, 224], [52, 56, 70]], 'office-badge': [[150, 182, 224], [52, 56, 70]],
  lab: [[226, 230, 234], [70, 82, 96]], hazmat: [[226, 196, 52], [120, 100, 34]], bellhop: [[176, 42, 46], [70, 24, 34]],
  shopper: [[214, 140, 176], [64, 84, 136]], guard: [[48, 66, 118], [26, 30, 44]], porter: [[34, 116, 112], [24, 44, 54]],
};
export const ELITE_RGB = { armoured: [184, 196, 212], rager: [255, 58, 58], tough: [255, 210, 63], toxic: [214, 244, 70] };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function framesOf(def) { const out = []; for (const an of Object.values(def.animations)) for (const fr of an.frames) out.push({ fr, ax: an.anchorX ?? fr[2] / 2 }); return out; }
// the head: the first opaque row in a frame and the middle of its first rows
function headOf(px, W, fr) {
  const [fx, fy, fw, fh] = fr;
  for (let y = fy; y < fy + fh; y++) {
    let n = 0, sum = 0;
    for (let yy = y; yy < Math.min(fy + fh, y + 4); yy++) for (let x = fx; x < fx + fw; x++) {
      const i = (yy * W + x) * 4;
      if (px[i + 3] && !(px[i] === OUTLINE[0] && px[i + 1] === OUTLINE[1] && px[i + 2] === OUTLINE[2])) { n++; sum += x; }
    }
    if (n) return { top: y, cx: Math.round(sum / n) };
  }
  return { top: fy, cx: fx + fw / 2 };
}
function mobSheet(id, def, g, d, variant) {
  const px = d.data, W = d.width;
  const tok = Object.fromEntries(variant.split('|').map((t) => t.split(':')));
  const vc = VAR_COL[tok.v];
  const ec = ELITE_RGB[tok.e];
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const r = px[i], gg = px[i + 1], b = px[i + 2];
    const outline = r === OUTLINE[0] && gg === OUTLINE[1] && b === OUTLINE[2];
    if (outline) { if (ec) { [px[i], px[i + 1], px[i + 2]] = ec; } continue; }
    if (vc) {
      const skin = gg > r + 8 && gg > b;
      if (skin) continue;
      const lum = (r * 0.3 + gg * 0.55 + b * 0.15) / 255;
      const col = lum > 0.33 ? vc[0] : vc[1], k = 0.55 + lum * 0.9;
      px[i] = Math.min(255, col[0] * k); px[i + 1] = Math.min(255, col[1] * k); px[i + 2] = Math.min(255, col[2] * k);
    }
  }
  const frames = framesOf(def);
  const put = (x, y, rgb) => { if (x < 0 || y < 0 || x >= W || y >= d.height) return; const i = (y * W + x) * 4; px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2]; px[i + 3] = 255; };
  const solid = (x, y) => px[(y * W + x) * 4 + 3] > 0;
  for (const { fr, ax } of frames) {
    const hd = headOf(px, W, fr);
    const [fx, fy, fw, fh] = fr;
    // accessories
    if (tok.v === 'office-badge') { put(fx + ax + 1, hd.top + 12, [244, 239, 230]); put(fx + ax + 1, hd.top + 13, [244, 239, 230]); put(fx + ax + 2, hd.top + 12, [58, 110, 200]); put(fx + ax + 2, hd.top + 13, [244, 239, 230]); }
    if (tok.v === 'bellhop' || tok.v === 'guard' || tok.v === 'porter') {
      const cap = tok.v === 'bellhop' ? [176, 42, 46] : tok.v === 'guard' ? [40, 52, 96] : [30, 96, 92];
      for (let x = hd.cx - 3; x <= hd.cx + 3; x++) { put(x, hd.top, cap); put(x, hd.top + 1, x === hd.cx + 3 ? [20, 20, 26] : cap); }
      put(hd.cx + 4, hd.top + 1, [20, 20, 26]);
      if (tok.v !== 'porter') put(hd.cx, hd.top, [255, 210, 63]);
    }
    if (tok.v === 'shopper') { const by = fy + (def.feetRow || fh - 3) - 13; for (let y = by; y < by + 5; y++) for (let x = fx + ax + 5; x < fx + ax + 9; x++) put(x, y, y === by ? [120, 60, 90] : [236, 170, 200]); put(fx + ax + 6, by - 1, [120, 60, 90]); put(fx + ax + 7, by - 1, [120, 60, 90]); }
    if (tok.e === 'rager') { put(hd.cx + 2, hd.top + 4, [255, 40, 40]); put(hd.cx + 3, hd.top + 4, [255, 120, 80]); }
    if (tok.e === 'tough') {
      // scars, and a second pixel of gold outline round the first
      put(hd.cx - 1, hd.top + 3, [120, 30, 30]); put(hd.cx, hd.top + 4, [120, 30, 30]); put(hd.cx + 1, hd.top + 5, [120, 30, 30]);
      const add = [];
      for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
        if (solid(x, y)) continue;
        if ((x > fx && solid(x - 1, y)) || (x < fx + fw - 1 && solid(x + 1, y)) || (y > fy && solid(x, y - 1)) || (y < fy + fh - 1 && solid(x, y + 1))) add.push([x, y]);
      }
      for (const [x, y] of add) put(x, y, ELITE_RGB.tough);
    }
  }
  g.putImageData(d, 0, 0);
  // armoured: the helmet on the brow and the vest plates clipped to the body
  if (tok.e === 'armoured' && A.elite) {
    const P = A.elite.parts;
    const helm = im(`sprites/${P.helmet.files[0]}`), vest = im(`sprites/${P.vest.files[0]}`);
    const W2 = d.width;
    for (const { fr, ax } of frames) {
      const hd = headOf(px, W2, fr);
      const [fx, fy, fw, fh] = fr;
      if (vest) {
        const t = document.createElement('canvas'); t.width = fw; t.height = fh;
        const tg = t.getContext('2d');
        tg.drawImage(g.canvas, fx, fy, fw, fh, 0, 0, fw, fh);
        tg.globalCompositeOperation = 'source-atop';
        tg.drawImage(vest, Math.round(ax - P.vest.anchor[0]), hd.top - fy + 8);
        g.clearRect(fx, fy, fw, fh); g.drawImage(t, fx, fy);
      }
      if (helm) g.drawImage(helm, hd.cx - P.helmet.anchor[0], hd.top + 3 - P.helmet.anchor[1]);
    }
  }
  void hex;
}
