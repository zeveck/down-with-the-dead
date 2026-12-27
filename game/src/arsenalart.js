// arsenalart.js: how the Arsenal looks. The generated art (assets/items/weapons/
// arsenal/manifest.json: icons, pickups with tier outlines, held sprites with hand
// / handFront / muzzle points, the boombox prop and the effect frames) plus the
// code-drawn parts: projectiles, streams, beams, the melee swing with its smear,
// and what an effect does to a zombie (frost, flames, a pinning bolt, dancing).
// Cosmetic only: reads the clock and the floor, never a gameplay stream.
import { A, im, item } from './assets.js';
import { ctx2d, rect, img, PAL, text, disc, sx, frame } from './render.js';
import { ROOM_H } from './consts.js';
import { ARSENAL, TIER_COLOUR } from './arsenal.js';

const ENV = { flamethrower: { hand: [4, 6], file: 'weapons/flamethrower' }, rocket: { hand: [6, 6], file: 'weapons/rocket-launcher' } };
export const manifest = () => A.arsenal;
// { icon, pickup, held, hand, handFront, muzzle, size } for a weapon id (images may be null)
const cache = new Map();
export function artOf(id) {
  if (cache.has(id) && cache.get(id).held) return cache.get(id);
  let out = null;
  const m = A.arsenal?.weapons?.[id];
  if (m) {
    out = { icon: im(m.icon.file), iconSize: m.icon.size, pickup: im(m.pickup.file), pickupAnchor: m.pickup.anchor, held: im(m.held.file), size: m.held.size, hand: m.held.hand, handFront: m.held.handFront || null, muzzle: m.held.muzzle, twoHanded: !!m.twoHanded, melee: !!m.melee };
  } else if (ENV[id]) {
    const e = ENV[id], h = item(`${e.file}-held`), ic = item(`${e.file}-icon`), p = item(`${e.file}-pickup`);
    out = { icon: ic?.img || null, iconSize: ic?.size || [24, 8], pickup: p?.img || null, pickupAnchor: p?.anchor || [13, 10], held: h?.img || null, size: h?.size || [20, 7], hand: h?.handPoint || e.hand, handFront: null, muzzle: [(h?.size || [20])[0] - 1, 3], twoHanded: false };
  }
  if (out) cache.set(id, out);
  return out;
}
export const tierColour = (id) => TIER_COLOUR[ARSENAL[id]?.tier] || PAL.grey;

// a weapon's icon, centred in a box (silhouette: a dark shape for the Gun Rack's unfound)
const darkCache = new Map();
function darkOf(i) {
  if (!i || !i.width) return null;
  if (darkCache.has(i)) return darkCache.get(i);
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
  const g = c.getContext('2d'); g.drawImage(i, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1b2238'; g.fillRect(0, 0, c.width, c.height);
  darkCache.set(i, c);
  return c;
}
export function drawIcon(id, cx, cy, o = {}) {
  const a = artOf(id);
  const i = a?.icon;
  if (!i || !i.width) { rect(cx - 8, cy - 3, 16, 6, o.silhouette ? '#1b2238' : tierColour(id)); return; }
  const k = o.scale || 1, src = o.silhouette ? darkOf(i) : i;
  const g = ctx2d();
  if (o.alpha != null) g.globalAlpha = o.alpha;
  g.drawImage(src, Math.round(cx - (i.width * k) / 2), Math.round(cy - (i.height * k) / 2), i.width * k, i.height * k);
  g.globalAlpha = 1;
}
export function drawPickup(id, X, footY, bob = 0) {
  const a = artOf(id);
  if (!a?.pickup) { rect(X - 6, footY - 6 - bob, 12, 6, tierColour(id)); return 8; }
  img(a.pickup, Math.round(X - a.pickupAnchor[0]), Math.round(footY - a.pickupAnchor[1] - bob));
  return a.pickupAnchor[1];
}

// The held sprite at the hero's hand point (two-handed: between the hand and
// handFront pairs). rot (radians, about the hand) swings melee weapons.
export function drawHeld(id, hp, hf, face, o = {}) {
  const a = artOf(id);
  if (!a || !hp) return;
  let src = a.held, size = a.size, hand = a.hand, front = a.handFront;
  // the chainsaw revving: its rev frames (same scale, their own hand points)
  if (id === 'chainsaw' && o.rev && A.arsenal?.fx?.['chainsaw-rev']) {
    const fxr = A.arsenal.fx['chainsaw-rev'], fi = Math.floor((o.t || 0) * fxr.fps) % fxr.frames.length;
    const fr = im(fxr.frames[fi]);
    if (fr) { src = fr; size = fxr.size; hand = fxr.hand; front = fxr.handFront; }
  }
  if (!src) return;
  let ax = hp.x, ay = hp.y;
  if (a.twoHanded && front && hf) {
    // average the two placements so both hands sit on it
    const fx2 = hf.x - (front[0] - hand[0]) * face, fy2 = hf.y - (front[1] - hand[1]);
    ax = Math.round((hp.x + fx2) / 2); ay = Math.round((hp.y + fy2) / 2);
  }
  const g = ctx2d();
  g.save();
  g.translate(ax + (o.dx || 0) * face, ay + (o.dy || 0));
  if (o.rot) g.rotate(o.rot * face);
  g.scale(face, 1);
  g.drawImage(src, -hand[0], -hand[1], size[0], size[1]);
  g.restore();
}
// where a found weapon's shots leave it (screen/world space, from the hand point)
export function muzzleAt(id, hp, face) {
  const a = artOf(id);
  if (!a || !hp) return null;
  return { x: hp.x + (a.muzzle[0] - a.hand[0]) * face, y: hp.y + (a.muzzle[1] - a.hand[1]) };
}
// The melee swing: three angles (raised, level, follow-through) over 0.24 s; the
// hit lands on the middle one; a 1-px smear arc trails the striking end.
export const SWING = [-1.05, 0.05, 0.85];
export function swingFrame(t) { return t < 0.08 ? 0 : t < 0.16 ? 1 : 2; }
export function drawSwing(id, hp, face, t) {
  const f = swingFrame(t), a = artOf(id);
  if (!a) return;
  drawHeld(id, hp, null, face, { rot: SWING[f] });
  if (f === 0) return;
  // the smear: an arc of single pixels from the last angle to this one, at the head's radius
  const r = Math.hypot(a.muzzle[0] - a.hand[0], a.muzzle[1] - a.hand[1]);
  const a0 = SWING[f - 1], a1 = SWING[f];
  for (let k = 0; k <= 10; k++) {
    const ang = a0 + (a1 - a0) * (k / 10) + Math.atan2(a.muzzle[1] - a.hand[1], a.muzzle[0] - a.hand[0]);
    rect(Math.round(hp.x + Math.cos(ang) * r * face), Math.round(hp.y + Math.sin(ang) * r), 1, 1, k > 6 ? PAL.white : 'rgba(244,239,230,0.55)');
  }
}

// ---------------------------------------------------------------- on the floor
const NOTE = ['.##', '.#.', '##.']; // a tiny music note
function note(x, y, c) { NOTE.forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, c); }); rect(x + 2, y - 3, 1, 3, c); }
export function drawFloorArsenal(floor, cam, oy, t) {
  const X = (x) => sx(x, cam), Y = (y) => Math.round(oy + y);
  const lit = (x) => (floor.rooms[floor.roomAt(x)]?.fade ?? 1) > 0.3;
  // the boombox on the floor, blaring
  for (const p of floor.props || []) {
    const fxb = A.arsenal?.fx?.['boombox-blare'], base = A.arsenal?.props?.boombox;
    const fi = fxb ? Math.floor(t * fxb.fps) % fxb.frames.length : 0;
    const i = fxb ? im(fxb.frames[fi]) : base ? im(base.file) : null;
    if (i) img(i, X(p.x) - (base?.anchor?.[0] ?? 10), Y(ROOM_H) - (base?.anchor?.[1] ?? 15)); else rect(X(p.x) - 8, Y(ROOM_H) - 10, 16, 10, PAL.grey);
    for (let k = 0; k < 3; k++) { const q = ((t * 0.9 + k / 3) % 1); note(X(p.x) - 14 + k * 12 + Math.round(Math.sin(t * 4 + k) * 3), Y(ROOM_H - 18 - q * 30), q < 0.5 ? PAL.yellow : PAL.violet); }
    // the pull radius, faintly, while it lasts
    if (Math.floor(t * 4) % 2) { rect(X(p.x - 96), Y(ROOM_H) - 1, 1, 1, 'rgba(255,210,63,0.6)'); rect(X(p.x + 96), Y(ROOM_H) - 1, 1, 1, 'rgba(255,210,63,0.6)'); }
  }
  // flares stuck to doors and walls
  for (const f of floor.flares || []) {
    const fl = Math.floor(t * 20) % 2;
    disc(X(f.x), Y(f.y), 10 + fl * 2, 'rgba(255,90,60,0.18)');
    rect(X(f.x) - 1, Y(f.y) - 1, 3, 3, fl ? PAL.white : '#ff6a4a');
  }
  // gravity wells: a swirl pulling in
  for (const w of floor.wells || []) {
    const k = 1 - w.t / w.max;
    for (let i = 0; i < 10; i++) { const ang = i * 0.63 + t * 9, r = 30 * (1 - ((i / 10 + k * 2) % 1)); rect(X(w.x + Math.cos(ang) * r), Y(w.y + Math.sin(ang) * r * 0.5), 1, 1, i % 2 ? PAL.violet : '#e8d8ff'); }
    disc(X(w.x), Y(w.y), 3, '#2a1a40'); rect(X(w.x) - 1, Y(w.y) - 1, 2, 2, PAL.violet);
  }
  // beams: the freeze ray, the One-Liner's gold line
  for (const b of floor.beams || []) {
    const lo = Math.min(b.x0, b.x1), w = Math.abs(b.x1 - b.x0);
    if (b.kind === 'freeze') { rect(X(lo), Y(b.y) - 1, w, 3, 'rgba(111,211,224,0.35)'); rect(X(lo), Y(b.y), w, 1, '#e8fbff'); }
    else { const a = b.t / b.max; rect(X(lo), Y(b.y) - 1, w, 3, `rgba(255,210,63,${(0.5 * a).toFixed(2)})`); rect(X(lo), Y(b.y), w, 1, PAL.white); }
  }
  // the harpoon's rope while it drags one in
  const hp = floor.harpooned;
  if (hp && floor.zombies.includes(hp.z) && hp.z.pull) { const h = floor.hero; const z = hp.z; const n = Math.max(2, Math.round(Math.abs(z.x - h.x) / 3)); for (let i = 0; i <= n; i++) { const q = i / n; rect(X(h.x + (z.x - h.x) * q), Y(h.y - 15 + (z.y - z.h / 2 - h.y + 15) * q + Math.sin(q * Math.PI) * 2), 1, 1, '#c8b890'); } }
  // projectiles
  const ball = A.arsenal?.fx?.['bowling-ball'];
  for (const b of floor.shots || []) {
    if (!lit(b.x)) continue;
    const x = X(b.x), y = Y(b.y), d = Math.sign(b.vx) || 1;
    switch (b.kind) {
      case 'staples': rect(x - 1, y, 3, 1, '#c8ccd8'); break;
      case 'nails': rect(x - 2, y, 4, 1, '#d8dce8'); rect(x - d * 3, y, 1, 1, '#8a8f9c'); break; // a nail: shank and head (issue #6)
      case 'cork': rect(x - 1, y - 1, 3, 2, '#c8905a'); rect(x - d * 2, y, 1, 1, '#fff6e0'); break;
      case 'pellet': rect(d > 0 ? x - 3 : x, y, 3, 1, 'rgba(255,210,63,0.6)'); rect(x, y, 1, 1, PAL.white); break;
      case 'crossbow': rect(d > 0 ? x - 7 : x, y, 8, 1, '#8a6a4a'); rect(x, y - 1, 1, 3, '#c8ccd8'); break;
      case 'flare': disc(x, y, 3, 'rgba(255,90,60,0.4)'); rect(x - 1, y - 1, 2, 2, PAL.white); rect(x - d * 3, y, 2, 1, '#ff6a4a'); break;
      case 'disc': { const s = Math.floor(b.spin * 30) % 2; rect(x - 2, y - 2, 5, 5, '#c8ccd8'); rect(x - (s ? 2 : 0), y - (s ? 0 : 2), s ? 5 : 1, s ? 1 : 5, '#5a6070'); break; }
      case 'tennis': rect(x - 1, y - 1, 3, 3, '#d8f04a'); rect(x, y - 1, 1, 1, PAL.white); break;
      case 'bowling': { const fi = ball ? Math.floor(b.spin * ball.fps) % ball.frames.length : 0; const i = ball ? im(ball.frames[fi]) : null; if (i) img(i, x - 5, Y(ROOM_H) - 10, { flip: d < 0 }); else disc(x, Y(ROOM_H) - 5, 5, '#2a3046'); break; }
      case 'bigiron': rect(d > 0 ? x - 6 : x, y, 6, 1, 'rgba(255,210,63,0.6)'); rect(x - 1, y, 2, 1, PAL.white); break;
      case 'harpoon': rect(d > 0 ? x - 9 : x, y, 10, 1, '#8a8f9c'); rect(x + d, y - 1, 1, 3, PAL.white); break;
      case 'acid': rect(x, y, 2, 2, Math.floor(b.spin * 20) % 2 ? '#7bd84a' : '#c8ff9a'); break;
      case 'water': rect(x, y, 2, 1, '#bfe8ff'); rect(x, y + 1, 1, 1, '#6fd3e0'); break;
      case 'canister': { // the empty extinguisher, end over end down the hall
        const i = artOf('extinguisher')?.held; if (!i) { rect(x - 5, y - 3, 10, 6, '#c03028'); break; }
        const g = ctx2d(); g.save(); g.translate(x, y - 1 - Math.round(Math.abs(Math.sin(b.spin * 12)) * 6)); g.rotate(b.spin * 15 * d); g.drawImage(i, -Math.round(i.width / 2), -Math.round(i.height / 2)); g.restore(); break;
      }
      case 'mini': rect(d > 0 ? x - 4 : x, y, 4, 1, 'rgba(255,210,63,0.55)'); rect(x, y, 1, 1, PAL.white); break;
      default: rect(x - 1, y, 2, 1, PAL.white);
    }
  }
}

// What an effect is doing to a zombie, over its sprite.
export function zombieOverlay(z, X, Y, t) {
  const top = Y - z.h;
  if (z.frozen > 0) {
    const g = ctx2d();
    g.fillStyle = 'rgba(160,230,255,0.45)'; g.fillRect(X - z.w / 2 - 1, top - 1, z.w + 2, z.h + 2);
    frame(X - z.w / 2 - 2, top - 2, z.w + 4, z.h + 3, z.frozen < 0.8 && Math.floor(t * 12) % 2 ? '#ffffff' : '#bfe8ff');
    if (Math.floor(t * 3 + z.x) % 3 === 0) rect(X - 2 + (Math.floor(z.x) % 5), top + 3, 1, 1, PAL.white);
  }
  if (z.slow > 0) for (let k = 0; k < 3; k++) rect(X - z.w / 2 + ((k * 7 + Math.floor(t * 6)) % z.w), top + 4 + k * 9, 1, 1, '#bfe8ff');
  if (z.burn > 0) for (let k = 0; k < 4; k++) { const fx = X - z.w / 2 + ((k * 5 + Math.floor(t * 17)) % Math.max(1, z.w)), fy = top + 2 + ((k * 7 + Math.floor(t * 23)) % Math.max(1, z.h - 4)); rect(fx, fy, 1, 2, k % 2 ? PAL.orange : PAL.yellow); }
  if (z.pin > 0) { const d = z.face > 0 ? -1 : 1; rect(X + d * 2, top + 10, d * 8, 1, '#8a6a4a'); rect(X + d * 10, top + 9, 1, 3, '#c8ccd8'); }
  if (z.dance > 0) { const q = (t * 2) % 1; note(X - 1 + Math.round(Math.sin(t * 6) * 4), top - 8 - Math.round(q * 6), q < 0.5 ? PAL.yellow : PAL.violet); }
}
// a dancing zombie sways; a frozen one stands stiff (world.drawZombie asks)
export function zombieLook(z, t) {
  if (z.frozen > 0) return { stiff: true };
  if (z.dance > 0) return { rot: Math.sin(t * 9 + z.x) * 0.18, hop: Math.floor(t * 6 + z.x) % 2 };
  return null;
}
void text;
