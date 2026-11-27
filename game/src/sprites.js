// sprites.js: characters from the sprite manifest, drawn on the 1x grid.
// Frames face right (flip for left). Variants are made once per sheet:
//   base, white (hit flash), bare (weapon pixels hidden, for held heavy
//   weapons), alt (the reserved weapon ramp recoloured: the alternate weapon),
//   party0..3 (party-goer recolours of the shambler), dark (silhouette).
import { A, im } from './assets.js';
import { ctx2d } from './render.js';

const WEAPON_RAMP = [[170, 182, 210], [100, 111, 140], [44, 50, 70]]; // hi, mid, lo
// Alternate weapons: each hero's own ramp (hi, mid, lo).
const ALT_RAMP = {
  deuce: [[255, 210, 63], [199, 154, 30], [107, 62, 34]],    // brass hand cannons
  mags: [[208, 143, 98], [142, 86, 54], [62, 36, 22]],       // wood-stock double-barrel
  whisper: [[76, 82, 102], [44, 50, 70], [10, 13, 22]],      // black SMG
  kaboom: [[180, 207, 134], [116, 149, 79], [61, 85, 51]],   // olive cluster launcher
  patch: [[255, 138, 42], [184, 82, 28], [74, 40, 20]],      // orange nail spray
  nick: [[208, 143, 98], [124, 69, 34], [62, 36, 22]],       // lever rifle wood
  unit9: [[111, 211, 224], [31, 125, 116], [28, 42, 76]],    // arc zapper
  vesper: [[224, 64, 74], [168, 34, 44], [92, 16, 24]],      // bat swarm crimson
};
const PARTY = [[26, 26, 34], [138, 26, 74], [26, 58, 106], [106, 90, 26]];
const cache = new Map();

export function charDef(id) { return A.sprites?.[id] || null; }

// The sheet for a character in a variant (a canvas, built once).
export function sheetOf(id, variant = 'base') {
  const key = `${id}|${variant}`;
  if (cache.has(key)) return cache.get(key);
  const def = charDef(id);
  const src = def && im(`sprites/${def.sheet}`);
  if (!src) return null;
  if (variant === 'base') { cache.set(key, src); return src; }
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  let mask = null;
  if ((variant === 'bare' || variant === 'alt') && def.maskSheet) {
    const m = im(`sprites/${def.maskSheet}`);
    if (m) { const mc = document.createElement('canvas'); mc.width = m.width; mc.height = m.height; const mg = mc.getContext('2d'); mg.drawImage(m, 0, 0); mask = mg.getImageData(0, 0, m.width, m.height).data; }
  }
  const ramp = ALT_RAMP[id];
  const party = variant.startsWith('party') ? PARTY[+variant.slice(5) % PARTY.length] : null;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const r = px[i], gg = px[i + 1], b = px[i + 2];
    if (variant === 'white') { px[i] = 255; px[i + 1] = 252; px[i + 2] = 240; continue; }
    if (variant === 'dark') { px[i] = 8; px[i + 1] = 10; px[i + 2] = 22; continue; }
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
  const sheet = sheetOf(id, o.variant || 'base');
  if (!sheet) return false;
  const [fx, fy, fw, fh] = an.frames[Math.min(fi, an.frames.length - 1)];
  const ax = an.anchorX ?? fw / 2, fr = def.feetRow + 1;
  const g = ctx2d();
  const k = Math.max(1, Math.round(o.scale || 1));
  const plain = !o.sx && !o.sy && !o.rot && (o.alpha ?? 1) === 1 && k === 1;
  const X = Math.round(x), Y = Math.round(feetY);
  if (plain && face > 0 && !o.breathe) { g.drawImage(sheet, fx, fy, fw, fh, X - ax, Y - fr, fw, fh); return true; }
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
  g.restore();
  return true;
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

export function portrait(heroId) { const d = charDef(heroId); return d?.portrait ? im(d.portrait) : null; }

// Which sprite a zombie wears. Kinds whose behaviour still stands in
// (milestone 3) already show as themselves.
export function zombieSprite(z) {
  if (z.type === 'risen' && z.hero && charDef(`risen-${z.hero}`)) return `risen-${z.hero}`;
  const k = z.shownType || z.type;
  if (charDef(k)) return k;
  return 'shambler';
}
