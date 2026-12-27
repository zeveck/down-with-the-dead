// world.js: drawing a floor with the real art (tiles per zone, props and
// two-state props, doors behind frames, windows with a parallax skyline,
// the warm room light as a code tint) and the people on it (sprites from the
// manifest, posed in code: idle bob, squash, hurt flash, death fall, sleep
// slump, stun stars). Cosmetic wobble reads only the clock, never gameplay
// random streams.
import { ROOM_H, SLAB, DOOR_TOP, DUCT_H, FLOOR_W, WALL_W, HERO_H, RUN } from './consts.js';
import { ctx2d, rect, frame, text, textWidth, ring, img, PAL, view, FLOOR_Y, sx, drawInto } from './render.js';
import { tile, item, bg, im } from './assets.js';
import { drawFrame, sheetOf, anim, frameAt, charDef, zombieSprite, handPoint } from './sprites.js';
import { HEAVY } from './crew.js';
import { artOf, drawHeld, drawSwing, drawPickup, zombieOverlay, zombieLook } from './arsenalart.js';
import { ARSENAL, TIER_COLOUR } from './arsenal.js';
import { mobAnim, mobOverlay, drawSpecimen, drawMobBack } from './mobsart.js';
import { settings as fxSettings } from './fx.js';
import { ducts, ductOver, ceilOf } from './graph.js';
// the world signs drawn this frame (world px): toasts skip over them
export const signBoxes = [];
import './m3debug.js';

export const DOOR_H = () => ROOM_H - DOOR_TOP;
const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ---------------------------------------------------------------- props
// Template prop types -> art, zone-specific first. The closest fit by size wins.
// Never a pickup's or a container's art (loot crate, medkit, snack, keys,
// weapons, fuel drum, a closed gun locker): background clutter must not look
// like something you can take or open. Crates are cardboard storage boxes.
const PROP_ART = {
  desk: ['zone1/executive-desk', 'zone2/office-desk', 'zone3/lab-desk', 'zone4/shop-counter', 'zone5/lobby-desk', 'common/blueprint-table'],
  planter: ['zone5/planter', 'zone1/potted-palm', 'zone4/fountain'],
  plant: ['zone1/potted-palm', 'zone5/planter'], palm: ['zone1/potted-palm', 'zone5/planter'],
  bench: ['zone3/lab-bench', 'zone5/lobby-sofa', 'zone1/party-sofa', 'zone4/balcony-rail', 'zone2/conference-table', 'common/workbench'],
  sofa: ['zone1/party-sofa', 'zone5/lobby-sofa', 'zone4/hotel-bed'],
  shelf: ['common/shelves', 'zone3/chemical-shelf', 'zone1/wine-rack', 'zone2/mail-sorter'],
  cabinet: ['zone2/filing-cabinet', 'zone3/specimen-fridge', 'zone1/bookshelf', 'zone4/vending-machine'],
  table: ['zone2/conference-table', 'zone1/snack-table', 'zone3/lab-bench', 'zone4/shop-counter', 'zone5/lobby-desk'],
  cubicle: ['zone2/cubicle-wall'], crates: ['common/box-stack'], crate: ['common/box-stack'],
  bar: ['zone1/ballroom-bar', 'zone4/shop-counter', 'zone5/lobby-desk'], piano: ['zone1/grand-piano'],
  cooler: ['zone2/water-cooler'], sink: ['zone2/water-cooler', 'zone3/decon-shower'], tank: ['zone3/lab-tank'],
  statue: ['zone4/mannequin', 'zone1/coat-rack'], stalls: ['common/restroom-stalls'], screen: ['common/monitor-bank'],
  rack: ['zone2/server-rack', 'zone3/server-rack-lab'], monitors: ['zone5/monitor-wall', 'common/monitor-bank'],
  mannequin: ['zone4/mannequin'], luggage: ['zone4/luggage-cart'], cart: ['zone4/luggage-cart'],
  dresser: ['zone2/filing-cabinet', 'common/shelves'], counter: ['zone4/shop-counter', 'zone5/lobby-desk', 'zone1/ballroom-bar'],
  copier: ['zone2/copy-machine'], clothes: ['zone4/clothes-rack'], bed: ['zone4/hotel-bed'], bookshelf: ['zone1/bookshelf'],
};
const artCache = new Map();
function propArt(zone, p) {
  const key = `${zone}|${p.t}|${p.x1 - p.x0}|${p.h}|${p.art}`;
  if (artCache.has(key)) return artCache.get(key);
  if (p.art && item(p.art)?.img) { const it = item(p.art); const r = { id: p.art, it, n: Math.max(1, Math.round((p.x1 - p.x0) / it.size[0])) }; artCache.set(key, r); return r; }
  const ids = PROP_ART[p.t] || [];
  const w = p.x1 - p.x0;
  const inZone = ids.filter((id) => id.startsWith(`zone${zone + 1}/`));
  const pool = inZone.length ? inZone.concat(ids.filter((id) => id.startsWith('common/'))) : ids;
  let best = null, bs = 1e9;
  for (const id of pool) {
    const it = item(id);
    if (!it || !it.img) continue;
    const [iw, ih] = it.size;
    const n = Math.max(1, Math.round(w / iw));
    const score = Math.abs(ih - p.h) * 2 + Math.abs(n * iw - w) * 0.5 + (id.startsWith('common/') && inZone.length ? 6 : 0);
    if (score < bs) { bs = score; best = { id, it, n }; }
  }
  artCache.set(key, best);
  return best;
}
// A rolling (or tipped) drum: its sprite turned in quarter steps about a whole
// pixel, so it stays crisp; feet at Y (screen), centred on X. rot 1 and 3 lie
// on a side (16 wide), 0 and 2 stand (on end, upside down for 2).
export function drawDrumTurned(i, X, Y, rot) {
  if (!i) return;
  const g = ctx2d(), w = i.width, h = i.height, ax = Math.floor(w / 2), ay = Math.floor(h / 2);
  // how far below the turning point the sprite's lowest row ends, for each quarter
  const below = [h - ay, w - ax, ay, ax][rot & 3];
  g.save();
  g.translate(Math.round(X), Math.round(Y) - below);
  g.rotate((rot & 3) * Math.PI / 2);
  g.drawImage(i, -ax, -ay);
  g.restore();
}
// A white copy of an image (hit flashes, the drum's fuse blink).
const whiteCache = new Map();
export function whiteOf(i) {
  if (!i) return null;
  if (whiteCache.has(i)) return whiteCache.get(i);
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
  const g = c.getContext('2d'); g.drawImage(i, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fffcf0'; g.fillRect(0, 0, c.width, c.height);
  whiteCache.set(i, c); return c;
}

// a 1-px outline round an image in one colour (pickups that should pop), cached
const rimCache = new Map();
function rimOf(i, col) {
  if (!i) return null;
  const k = `${col}`; let m = rimCache.get(i); if (!m) { m = new Map(); rimCache.set(i, m); }
  if (m.has(k)) return m.get(k);
  const c = document.createElement('canvas'); c.width = i.width + 2; c.height = i.height + 2;
  const g = c.getContext('2d');
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(i, dx, dy);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-out'; g.drawImage(i, 1, 1);
  m.set(k, c); return c;
}

// the hand grenade at the size it's thrown (14 x 17), cached, so its outline is a true 1 px
let bigNade = null;
function thrownGrenade(i) {
  if (bigNade) return bigNade;
  const c = document.createElement('canvas'); c.width = 14; c.height = 17;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(i, 0, 0, 14, 17);
  return (bigNade = c);
}

function drawPropArt(p, zone, cam, oy, flip) {
  const a = propArt(zone, p);
  const X0 = sx(p.x0, cam), w = p.x1 - p.x0;
  if (!a) return drawPropCode(p, X0, oy);
  const [iw, ih] = a.it.size;
  const step = w / a.n;
  for (let k = 0; k < a.n; k++) {
    const cx = X0 + step * (k + 0.5);
    let top = p.y != null ? oy + p.y : oy + ROOM_H - ih;
    // a platform you stand on: its top sits where the feet do
    if (!p.solid && !p.decor && p.y == null && Math.abs(ih - p.h) > 3) {
      top = oy + ROOM_H - p.h;
      if (ih < p.h) rect(cx - iw / 2 + 2, top + ih, iw - 4, p.h - ih, '#241a1e'); // a plinth under a short prop
    }
    const ch = p.y != null ? ih : Math.min(ih, oy + ROOM_H - top);
    img(a.it.img, Math.round(cx - iw / 2), top, { sh: ch, flip: flip && k % 2 === 0 });
    // a solid prop taller than its art (the server rack): a patch-panel unit
    // stacked on top, so what you see is what you stand on
    if (p.solid && p.y == null && ih < p.h - 3) {
      const bw = Math.min(iw - 2, w - 2), bx = Math.round(cx - bw / 2), by = oy + ROOM_H - p.h, bh = p.h - ih;
      rect(bx, by, bw, bh, '#262a34'); rect(bx, by, bw, 1, '#5a6272'); rect(bx, by + bh - 1, bw, 1, '#0c0e14');
      rect(bx, by, 1, bh, '#0c0e14'); rect(bx + bw - 1, by, 1, bh, '#0c0e14');
      const blink = Math.floor(performance.now() / 300); // cosmetic LEDs
      for (let ry = by + 3; ry < by + bh - 2; ry += 4) {
        rect(bx + 3, ry, bw - 6, 2, '#161a22');
        for (let lx = bx + 4; lx < bx + bw - 4; lx += 5) if ((lx * 7 + ry * 3 + blink) % 5 < 2) rect(lx, ry, 1, 1, (lx + ry) % 3 ? '#4ae070' : '#ffb03a');
      }
    }
  }
}
function drawPropCode(p, x, oy) {
  const w = p.x1 - p.x0, y = oy + ROOM_H - p.h;
  if (p.t === 'chandelier') {
    rect(x + w / 2, oy, 1, 3, '#c0a050');
    rect(x + 2, oy + 3, w - 4, 2, '#c0a050'); rect(x + 5, oy + 5, w - 10, 2, '#8a6a2a');
    for (let k = 3; k < w - 2; k += 4) { rect(x + k, oy + 1, 1, 2, '#fff6c8'); rect(x + k, oy + 7, 1, 2, '#ffd23f'); }
    return;
  }
  if (p.t === 'catwalk') { // the boss arena's ledge: a steel grate on two legs
    rect(x, y, w, 3, '#5a6272'); rect(x, y, w, 1, '#9aa4b4'); rect(x, y + 3, w, 1, '#1a1e26');
    for (let k = 2; k < w - 2; k += 4) rect(x + k, y + 1, 1, 1, '#2a2e38');
    rect(x + 3, y + 4, 2, p.h - 4, '#3a404c'); rect(x + w - 5, y + 4, 2, p.h - 4, '#3a404c');
    for (let yy = y + 8; yy < y + p.h - 2; yy += 7) { rect(x + 5, yy, w - 10, 1, '#2a2e38'); }
    return;
  }
  if (p.t === 'pipes') { rect(x, y, w, 3, '#5a6068'); rect(x, y + 6, w, 3, '#4a5056'); rect(x, y, w, 1, '#8a9098'); for (let k = 4; k < w; k += 12) rect(x + k, y - 1, 2, 11, '#3a3e44'); return; }
  rect(x, y, w, p.h, '#4a3a30'); rect(x, y, w, 2, '#6a5040'); frame(x, y, w, p.h, '#1e1618');
}

// ---------------------------------------------------------------- rooms
function wallId(fd, r) {
  if (r.tpl === 'landing') return 'landing';
  if (r.glass || r.kind === 'lobby') return tile(fd.zone, 'window-frame') ? 'window-frame' : 'window';
  return ['wall-a', 'wall-b', 'wall-c'][hashStr(r.tpl) % 3];
}
function tileRow(t, X, y, w, h = null) {
  if (!t || !t.img) return;
  const iw = t.img.width, ih = h ?? t.img.height;
  for (let k = 0; k < w; k += iw) img(t.img, X + k, y, { sw: Math.min(iw, w - k), sh: ih });
}
// The skyline through clear glass: two layers at different speeds.
function skyline(X, oy, w, camx) {
  const far = bg('skyline-far'), near = bg('skyline-near');
  const g = ctx2d();
  const lay = (i, k, yoff) => {
    if (!i) return;
    const off = ((camx * k) % i.width + i.width) % i.width;
    for (let x = -off; x < view.W; x += i.width) g.drawImage(i, Math.round(x), Math.round(oy + yoff));
  };
  g.save(); g.beginPath(); g.rect(X, oy, w, ROOM_H); g.clip();
  lay(far, 0.12, -150);
  lay(near, 0.28, -150);
  g.restore();
}
// Light pools under each ceiling fitting, in palette steps (no smooth blur).
const MUL = ['255,170,110', '250,180,120', '190,215,220', '255,160,120', '255,185,120'];
const LIGHT = ['255,170,80', '255,160,70', '200,230,255', '255,140,90', '255,180,90'];
function lights(r) { const n = Math.max(1, Math.round(r.w / 110)); return [...Array(n)].map((_, k) => r.x0 + (r.w * (k + 0.5)) / n); }

// ---------------------------------------------------------------- atmosphere
// Cosmetic only, from the clock and a hash of the room (never gameplay):
// lights that flicker, a sparking wire, rain on the penthouse glass.
const lightHash = new Map();
function lampHash(r, k) { const key = `${r.id}:${k}`; if (!lightHash.has(key)) lightHash.set(key, hashStr(key)); return lightHash.get(key); }
// 1 = on, else dimmed: a few lamps per zone buzz and drop out now and then
// (more in the labs and the lobby, where the power's failing).
export function lampLevel(fd, r, k, t) {
  const h = lampHash(r, k);
  if (r.tpl === 'landing' || h % [9, 8, 4, 6, 5][fd.zone] !== 0) return 1;
  const per = 3.5 + (h % 40) / 10, ph = (t + (h % 97) / 10) % per;
  if (ph < 0.06 || (ph > 0.12 && ph < 0.17) || (ph > 0.25 && ph < 0.3)) return 0.15;
  if (h % 3 === 0 && ph > per * 0.6 && ph < per * 0.6 + 0.9) return 0.15; // a longer dropout
  return 1;
}
function sparkingWire(r) { const h = hashStr(`${r.id}:wire`); return !r.glass && r.tpl !== 'landing' && h % 7 === 0 ? { x: r.x0 + 16 + (h >> 4) % Math.max(1, r.w - 32), len: 7 + (h >> 9) % 7, h } : null; }
function drawWire(fd, r, cam, oy, t) {
  const w = sparkingWire(r);
  if (!w) return;
  const X = sx(w.x, cam), top = oy + (ductOver(fd, r) ? DUCT_H : 0);
  // a cut cable hanging from a broken ceiling tile, swaying a pixel
  rect(X - 3, top, 7, 2, '#1a1c22');
  const sway = Math.round(Math.sin(t * 1.7 + w.h) * 1);
  for (let i = 0; i < w.len; i++) rect(X + (i > w.len / 2 ? sway : 0), top + 2 + i, 1, 1, '#2a2a30');
  const tx = X + sway, ty = top + 2 + w.len;
  rect(tx - 1, ty, 3, 1, '#8a6a3a');
  const per = 1.6 + (w.h % 20) / 10, ph = (t + (w.h % 13) / 7) % per;
  if (ph < 0.4) {
    if (ph < 0.07) { const g = ctx2d(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,230,140,0.25)'; g.fillRect(tx - 8, ty - 6, 17, 14); g.globalCompositeOperation = 'source-over'; rect(tx - 1, ty - 1, 3, 3, PAL.white); }
    const burst = Math.floor((t + (w.h % 13) / 7) / per);
    for (let i = 0; i < 5; i++) {
      const vx = ((burst * 7 + i * 13 + w.h) % 11) - 5, vy = -20 - ((i * 17 + burst) % 30);
      const px = tx + vx * ph * 6, py = ty + vy * ph + 260 * ph * ph;
      if (py < oy + ROOM_H) rect(Math.round(px), Math.round(py), 1, 1, i % 2 ? PAL.yellow : PAL.white);
    }
  }
}
// Rain streaking down the penthouse glass, and now and then lightning over the city.
function rainOn(X, oy, w, t, zone) {
  if (zone !== 0) return;
  const g = ctx2d();
  const flash = (t % 11.3) < 0.07 || ((t % 11.3) > 0.16 && (t % 11.3) < 0.22);
  if (flash) { g.fillStyle = `rgba(220,230,255,${fxSettings.shake ? 0.35 : 0.12})`; g.fillRect(X, oy, w, ROOM_H); }
  g.fillStyle = 'rgba(170,190,230,0.42)';
  for (let k = 0; k < Math.ceil(w / 9); k++) {
    const x = X + ((k * 53 + Math.floor(t * 30) * 0) % w), y0 = ((k * 37 + t * (150 + (k % 5) * 18)) % (ROOM_H + 12)) - 6;
    g.fillRect(Math.round(x + (y0 / 10)), oy + Math.round(y0), 1, 5);
  }
  // slow drips running down the panes
  g.fillStyle = 'rgba(200,215,240,0.45)';
  for (let k = 0; k < Math.ceil(w / 40); k++) { const x = X + ((k * 97 + 11) % w), y = (k * 23 + t * (8 + k % 4 * 3)) % ROOM_H; g.fillRect(x, oy + Math.round(y), 1, 2); }
}
function warmTint(fd, r, X, oy, cam, on = 1, t = 0) {
  const g = ctx2d();
  const lc = LIGHT[fd.zone];
  g.save(); g.beginPath(); g.rect(X, oy, r.w, ROOM_H); g.clip();
  // pull every wall to a mid-value warm tone, then light pools on top
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = `rgba(${MUL[fd.zone]},${(wallId(fd, r).startsWith('window') ? 0.3 : 0.7) * on})`; g.fillRect(X, oy, r.w, ROOM_H);
  g.globalCompositeOperation = 'lighter';
  const ceil = oy + (ductOver(fd, r) ? DUCT_H : 0) + 6;
  for (const [k, lx] of lights(r).entries()) {
    const L = sx(lx, cam), lv = lampLevel(fd, r, k, t);
    for (let s = 0; s < 3; s++) {
      const top = 14 + s * 10, bot = 30 + s * 14;
      g.fillStyle = `rgba(${lc},${0.06 * on * lv})`;
      g.beginPath(); g.moveTo(L - top, ceil); g.lineTo(L + top, ceil); g.lineTo(L + bot, oy + ROOM_H); g.lineTo(L - bot, oy + ROOM_H); g.fill();
    }
  }
  g.globalCompositeOperation = 'source-over';
  // shade the corners a little so the middle reads warm and bright
  g.fillStyle = 'rgba(20,10,30,0.18)';
  g.fillRect(X, oy, 6, ROOM_H); g.fillRect(X + r.w - 6, oy, 6, ROOM_H);
  g.restore();
}

function drawRoomBack(fd, r, cam, oy, t) {
  const X = sx(r.x0, cam), z = fd.zone;
  const id = wallId(fd, r);
  const g = ctx2d();
  g.save(); g.beginPath(); g.rect(X, oy, r.w, ROOM_H); g.clip();
  if (id === 'window-frame') { skyline(X, oy, r.w, cam.x); rainOn(X, oy, r.w, t, z); }
  tileRow(tile(z, id), X, oy, r.w);
  if (ductOver(fd, r)) tileRow(tile(z, 'vent'), X, oy, r.w); // a bridged room's duct too (graph.ducts)
  const cl = tile(z, 'ceiling-light');
  if (cl && cl.img) for (const [k, lx] of lights(r).entries()) {
    const lxs = sx(lx, cam) - cl.anchor[0], ly = oy + (ductOver(fd, r) ? DUCT_H : 0);
    img(cl.img, lxs, ly);
    if (t && lampLevel(fd, r, k, t) < 1) { g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(70,70,90,1)'; g.fillRect(lxs, ly, cl.img.width, cl.img.height); g.globalCompositeOperation = 'source-over'; }
  }
  g.restore();
}

// ---------------------------------------------------------------- features
function placeTile(t, x, oy, flip = false) { if (t && t.img) img(t.img, x - t.anchor[0], oy + ROOM_H - t.anchor[1], { flip }); }
function placeItemWall(it, x, cy) { if (it && it.img) img(it.img, x - it.anchor[0] + (it.offset ? 0 : 0), cy - it.anchor[1]); }
function sign(s, X, y, col = PAL.yellow, bgc = 'rgba(10,13,22,0.85)') {
  const w = textWidth(s) + 6;
  rect(X - w / 2, y - 2, w, 9, bgc); frame(X - w / 2, y - 2, w, 9, col);
  text(s, X, y, col, 'center', null);
}

// ---------------------------------------------------------------- sign spots
// Signs never sit on top of prop art: each sign's box is moved (up, down,
// then sideways within its room) to the nearest spot clear of the room's
// props and of the signs already placed. Worked out once per floor.
function propBoxes(fd, r) {
  if (r._boxes) return r._boxes;
  const out = [];
  for (const p of r.props) {
    const a = propArt(fd.zone, p);
    if (!a) { out.push({ x0: p.x0, x1: p.x1, y0: p.t === 'chandelier' ? 0 : ROOM_H - p.h, y1: p.t === 'chandelier' ? 9 : ROOM_H }); continue; }
    const [iw, ih] = a.it.size, step = (p.x1 - p.x0) / a.n;
    for (let k = 0; k < a.n; k++) {
      const cx = p.x0 + step * (k + 0.5);
      let top = p.y != null ? p.y : ROOM_H - ih;
      if (!p.solid && !p.decor && p.y == null && Math.abs(ih - p.h) > 3) top = ROOM_H - p.h;
      out.push({ x0: cx - iw / 2, x1: cx + iw / 2, y0: top, y1: top + ih });
    }
  }
  const cl = tile(fd.zone, 'ceiling-light');
  if (cl?.img) for (const lx of lights(r)) { const y0 = ductOver(fd, r) ? DUCT_H : 0; out.push({ x0: lx - cl.anchor[0], x1: lx - cl.anchor[0] + cl.img.width, y0, y1: y0 + cl.img.height }); }
  for (const f of r.features) {
    if (f.t === 'escTop') { const es = item('zone4/escalator'); if (es) out.push({ x0: f.x - es.size[0] + 18, x1: f.x + 18, y0: ROOM_H - 26, y1: ROOM_H }); }
    if (f.t === 'fuse') out.push({ x0: f.x - 12, x1: f.x + 12, y0: ROOM_H - 56, y1: ROOM_H - 20 });
    if (f.t === 'stairsUp' || f.t === 'stairsDown' || f.t === 'shaft' || f.t === 'elevator' || f.t === 'exit') out.push({ x0: f.x - 14, x1: f.x + 14, y0: ROOM_H - 44, y1: ROOM_H, feature: true });
    // the Use prompt over a hero standing at it ("E Stairs up"): signs keep out of that band
    if (f.t === 'stairsUp' || f.t === 'stairsDown' || f.t === 'shaft' || f.t === 'elevator' || f.t === 'exit' || f.t === 'fuse') out.push({ x0: f.x - 42, x1: f.x + 42, y0: ROOM_H - HERO_H - 30, y1: ROOM_H - HERO_H - 4, prompt: true });
  }
  for (const d of fd.doors) if (d.kind !== 'arch' && d.x >= r.x0 - 1 && d.x <= r.x1 + 1) out.push({ x0: d.x - 36, x1: d.x + 36, y0: ROOM_H - HERO_H - 30, y1: ROOM_H - HERO_H - 4, prompt: true });
  r._boxes = out;
  return out;
}
const over = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
// box: x = centre, y = top, w, h in floor coords. Returns the (maybe moved) centre x and top y.
export function signSpot(fd, roomIdx, key, x, y, w, h, kx = 1) {
  fd._signs = fd._signs || new Map();
  const hit = fd._signs.get(key);
  if (hit) return hit;
  const r = fd.rooms[roomIdx];
  if (!r) return { x, y };
  const avoid = propBoxes(fd, r).concat([...fd._signs.values()].filter((q) => q.room === roomIdx).map((q) => ({ x0: q.x - q.w / 2 - 2, x1: q.x + q.w / 2 + 2, y0: q.y - 2, y1: q.y + q.h + 2 })));
  const minY = (ductOver(fd, r) ? DUCT_H : 0) + 3, maxY = ROOM_H - h - 3;
  const lo = r.x0 + w / 2 + WALL_W / 2 + 5, hi = r.x1 - w / 2 - WALL_W / 2 - 5; // clear of the wall pillars
  let best = null, bs = Infinity;
  for (const dx of [0, -16, 16, -32, 32, -48, 48, -64, 64, -88, 88]) for (const dy of [0, -4, -8, -12, -16, -24, -32, 4, 8, 12, 16]) {
    const cx = Math.max(lo, Math.min(hi, x + dx)), cy = Math.max(minY, Math.min(maxY, y + dy));
    const b = { x0: cx - w / 2, x1: cx + w / 2, y0: cy, y1: cy + h };
    const cost = avoid.reduce((t, a) => t + over(a, b), 0) * 50 + Math.abs(cx - x) * kx + Math.abs(cy - y) * 1.5;
    if (cost < bs) { bs = cost; best = { x: cx, y: cy }; }
  }
  const out = { ...best, w, h, room: roomIdx };
  fd._signs.set(key, out);
  return out;
}
const roomOfX = (fd, x) => fd.rooms.findIndex((r) => x >= r.x0 && x < r.x1);
// A feature's sign (text top at room y), moved clear of props.
function featureSign(s, fd, fx, y, cam, oy, col, key) {
  const w = textWidth(s) + 6;
  const p = signSpot(fd, roomOfX(fd, fx), key || `${s}@${fx}`, fx, y - 2, w, 9, 3);
  sign(s, sx(p.x, cam), oy + p.y + 2, col);
}
function drawFeature(f, fd, cam, oy, floor) {
  const X = sx(f.x, cam), z = fd.zone;
  if (f.t === 'stairsUp' || f.t === 'stairsDown') {
    const down = f.t === 'stairsDown';
    placeTile(tile(z, down ? 'stairs-down' : 'stairs-up'), X, oy);
    featureSign(down ? '↓ DOWN' : f.roof ? '↑ ROOF' : '↑ UP', fd, f.x, ROOM_H - 62, cam, oy, down ? PAL.green : PAL.yellow);
  }
  if (f.t === 'exit') {
    const it = item('zone5/revolving-door');
    if (it?.img) img(it.img, X - it.anchor[0], oy + ROOM_H - it.anchor[1]);
    featureSign('EXIT', fd, f.x, ROOM_H - 64, cam, oy, PAL.green);
  }
  if (f.t === 'shaft') {
    placeTile(tile(z, f.drop ? 'elevator-door-open' : 'elevator-door'), X, oy);
    if (f.drop) featureSign('SHAFT', fd, f.x, ROOM_H - 53, cam, oy, PAL.orange);
  }
  if (f.t === 'elevator') {
    const on = floor.ctx.landingPowered;
    placeTile(tile(z, 'elevator-door'), X, oy);
    rect(X - 3, oy + ROOM_H - 51, 6, 4, '#0a0d16'); rect(X - 2, oy + ROOM_H - 50, 4, 2, on ? PAL.green : (Math.floor(floor.t * 2) % 2 ? PAL.red : '#401010'));
  }
  if (f.t === 'fuse') {
    const on = floor.ctx.landingPowered;
    const it = item(on ? 'common/fuse-box-on' : 'common/fuse-box');
    placeItemWall(it, X, oy + ROOM_H - 36);
    if (!on && Math.floor(floor.t * 2) % 2) { rect(X - 1, oy + ROOM_H - 52, 2, 4, PAL.yellow); rect(X - 1, oy + ROOM_H - 47, 2, 1, PAL.yellow); }
  }
}

// A hidden room nobody knows of yet: its cracked wall still stands.
function hiddenShut(floor, r) {
  if (!r.hidden) return false;
  const m = floor.map;
  if (m.seen.has(r.i) || m.known?.has(r.i) || floor.rooms[r.i]?.lit) return false;
  return floor.doors.some((d) => d.kind === 'cracked' && d.state === 'closed' && d.rooms.includes(r.i));
}

// ---------------------------------------------------------------- the floor
export function drawFloor(floor, cam, fx, opts = {}) {
  const fd = floor.fd, z = fd.zone;
  const oy = opts.oy ?? FLOOR_Y;
  const W = view.W;
  const t = floor.t;
  const vis = (x0, x1) => x1 >= cam.x - 4 && x0 <= cam.x + W + 4;
  // the building structure around the floor
  const st = tile(z, 'structure');
  if (st?.img) {
    const g = ctx2d();
    if (cam.x < 0) { g.save(); g.beginPath(); g.rect(0, oy, -cam.x, ROOM_H); g.clip(); for (let y = oy; y < oy + ROOM_H; y += 64) tileRow(st, -64, y, 128); g.restore(); }
    const ex = sx(FLOOR_W, cam);
    if (ex < W) { g.save(); g.beginPath(); g.rect(ex, oy, W - ex, ROOM_H); g.clip(); for (let y = oy; y < oy + ROOM_H; y += 64) tileRow(st, ex, y, W - ex + 64); g.restore(); }
  }
  for (const r of fd.rooms) {
    if (!vis(r.x0, r.x1)) continue;
    // a hidden room behind its cracked wall looks like the building's edge
    if (hiddenShut(floor, r)) { if (st?.img) { const g = ctx2d(); g.save(); g.beginPath(); g.rect(sx(r.x0, cam), oy, r.w, ROOM_H); g.clip(); for (let y = oy; y < oy + ROOM_H; y += 64) tileRow(st, sx(r.x0, cam) - (r.x0 % 64), y, r.w + 64); g.restore(); } else rect(sx(r.x0, cam), oy, r.w, ROOM_H, '#141826'); continue; }
    drawRoomBack(fd, r, cam, oy, t);
    for (const f of r.features) drawFeature(f, fd, cam, oy, floor);
    for (const gx of r.grateXs) { const it = item('common/vent-grate'); if (it?.img) img(it.img, sx(gx, cam) - it.anchor[0], oy + DUCT_H - 4); }
    for (const p of r.props) drawPropArt(p, z, cam, oy, r.flip);
    const lit = floor.rooms[r.i];
    warmTint(fd, r, sx(r.x0, cam), oy, cam, lit.fade, t);
    if (lit.fade > 0.02) drawWire(fd, r, cam, oy, t);
  }
  // scorch marks that stay: an irregular soot splash (a ragged floor band,
  // streaks licking up the wall, specks), never a round edge or dome
  for (const [x, big] of floor.scorch) {
    const X = sx(x, cam);
    if (X < -60 || X > W + 60) continue;
    const g = ctx2d();
    const pat = scorchPattern(x, big);
    for (let a = 0; a < 3; a++) {
      g.fillStyle = SOOT[a];
      for (const [dx, dy, k] of pat) if (k === a) g.fillRect(X + dx, oy + ROOM_H - 1 - dy, 1, 1);
    }
  }
  // signs (drawn in code, naming the key for the device); where they landed, for the HUD's toasts to step round
  signBoxes.length = 0;
  for (const s of fd.signs) {
    if (!vis(s.x - 60, s.x + 60)) continue;
    // keys as keycaps, like the prompts (opts.signLine), else "[W]" in the text
    const kc = !!opts.signLine;
    const tx = kc ? s.text : opts.signText ? opts.signText(s.text) : s.text;
    // a sign may have two lines ("\n"): one plaque, the lines 10 px apart
    const ls = tx.split('\n'), extra = (ls.length - 1) * 10;
    const w = Math.max(...ls.map((l) => (kc ? opts.signLine(l, 0, 0, true) : textWidth(l)))) + 8;
    const p = signSpot(fd, s.room, `t:${s.text}@${s.x}`, s.x, s.y - 6, w, 14 + extra);
    const X = sx(p.x, cam), Y = oy + p.y + 6;
    signBoxes.push({ x0: X - w / 2, x1: X + w / 2, y0: Y - 6, y1: Y + 8 + extra });
    rect(X - w / 2, Y - 3, w, 11 + extra, 'rgba(18,26,46,0.88)');
    frame(X - w / 2, Y - 3, w, 11 + extra, PAL.yellow);
    rect(X - w / 2 + 3, Y - 6, 1, 3, '#5a5a66'); rect(X + w / 2 - 4, Y - 6, 1, 3, '#5a5a66');
    ls.forEach((l, k) => (kc ? opts.signLine(l, X, Y + k * 10) : text(l, X, Y + k * 10, PAL.yellow, 'center', null)));
  }
  // loot, drums, turrets (only in lit rooms)
  const litAt = (x) => floor.rooms[floor.roomAt(x)].fade > 0.02;
  // crates already looted stay as broken crates (the prop's second state)
  const broken = item('common/crate-broken');
  if (broken?.img) for (const id of floor.d.loot) {
    const l = fd.loot.find((q) => q.id === id);
    if (!l || l.kind !== 'crate' || !litAt(l.x) || !vis(l.x - 12, l.x + 12)) continue;
    img(broken.img, sx(l.x, cam) - broken.anchor[0], oy + ROOM_H - broken.anchor[1]);
  }
  // pickups pop in a lit room: a 1-px rim that gently pulses (warm yellow on a
  // supply crate; white on a medkit, green on a snack, fainter), loose ones
  // bob a pixel, and now and then a glint sparkles over them
  for (const l of floor.loot) {
    if (!litAt(l.x) || !vis(l.x - 12, l.x + 12)) continue;
    const crate = l.kind === 'crate', ph = l.x * 0.037;
    const X = sx(l.x, cam), Y = oy + ROOM_H - (crate ? 0 : Math.floor(t * 1.6 + ph) % 2);
    const it = item(crate ? 'common/crate' : l.kind === 'medkit' ? 'common/medkit' : 'common/snack');
    if (it?.img) {
      const x0 = X - it.anchor[0], y0 = Y - it.anchor[1];
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + ph), g = ctx2d();
      g.globalAlpha = crate ? 0.55 + 0.45 * pulse : 0.3 + 0.35 * pulse;
      img(rimOf(it.img, crate ? '#ffd23f' : l.kind === 'medkit' ? '#f4efe6' : '#7bd84a'), x0 - 1, y0 - 1);
      g.globalAlpha = 1;
      img(it.img, x0, y0);
    }
    // a glint that walks round the pickup
    const k = Math.floor(t * 6 + l.x) % 12;
    if (k < 3) { const gy = Y - (it ? it.size[1] : 8) - 3; rect(X - 1 + k, gy, 1, 1, PAL.white); rect(X - 2 + k, gy + 1, 3, 1, 'rgba(255,255,255,0.5)'); }
    // an occasional four-point sparkle (cosmetic: from the clock and the spot, no random stream)
    const sp = (t * (crate ? 0.55 : 0.35) + ph) % 1;
    if (sp < 0.12) {
      const w = it ? it.size[0] : 8, hgt = it ? it.size[1] : 8;
      const gx = X - (it ? it.anchor[0] : 4) + ((Math.floor(t * 0.55 + ph) * 7) % Math.max(1, w)), gy = Y - hgt + ((Math.floor(t * 0.55 + ph) * 5) % Math.max(1, hgt));
      const r = sp < 0.06 ? 2 : 1, c = crate ? PAL.yellow : PAL.white;
      rect(gx, gy - r, 1, r * 2 + 1, c); rect(gx - r, gy, r * 2 + 1, 1, c); rect(gx, gy, 1, 1, PAL.white);
    }
  }
  const drum = item('common/fuel-drum');
  const drawDrum = (d) => {
    const X = sx(d.x, cam), Y = oy + Math.round(d.y);
    const blink = d.state === 'fuse' && Math.floor(t * 24) % 2;
    const jig = d.state === 'fuse' ? Math.round(Math.sin(t * 90)) : 0;
    if (drum?.img) {
      if (d.tipped) drawDrumTurned(blink ? whiteOf(drum.img) : drum.img, X + jig, Y, d.rot || 0);
      else img(blink ? whiteOf(drum.img) : drum.img, X - drum.anchor[0] + jig, Y - drum.anchor[1]);
    }
    // a lit drum's danger ring (not over the Overload's blast: that one has no rings)
    if (d.state === 'fuse' && !fx?.oblast) ring(X, Y - 8, 64, Math.floor(t * 30) % 2 ? PAL.yellow : PAL.orange);
  };
  // a drum rolled up against a door goes in front of its frame (drawn after the doors)
  const atDoor = (d) => d.tipped && fd.doors.some((q) => Math.abs(q.x - d.x) < 20);
  for (const d of floor.drums) {
    if (!litAt(d.x) || !vis(d.x - 70, d.x + 70) || atDoor(d)) continue;
    drawDrum(d);
  }
  for (const tr of floor.turrets) {
    if (!vis(Math.min(tr.x, tr.box) - 40, Math.max(tr.x, tr.box) + 40) || !litAt(tr.x)) continue;
    const X = sx(tr.x, cam), Y = oy + tr.y;
    const dir = tr.target ? Math.sign(tr.target.x - tr.x) || 1 : (tr.face || 1);
    if (tr.on) {
      const ang = 0.15 + tr.ang * 0.6;
      const g = ctx2d();
      const rr = fd.rooms[tr.room];
      g.save(); g.beginPath(); g.rect(sx(rr.x0, cam), oy, rr.w, ROOM_H); g.clip();
      g.fillStyle = tr.target ? 'rgba(255,60,40,0.16)' : 'rgba(255,60,40,0.07)';
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 200 * dir, Y + 200 * Math.tan(ang - 0.1)); g.lineTo(X + 200 * dir, Y + 200 * Math.tan(ang + 0.25)); g.fill();
      g.restore();
    }
    const it = item(tr.on ? 'common/turret' : 'common/turret-off');
    if (it?.img) img(it.img, X - it.anchor[0], Y - it.anchor[1], { flip: dir < 0 });
    if (tr.on) rect(X - 1, Y - 1, 2, 2, tr.target ? PAL.red : PAL.green);
    const BX = sx(tr.box, cam), BY = oy + ROOM_H - 32;
    rect(BX - 5, BY, 10, 13, '#1a1e24'); rect(BX - 4, BY + 1, 8, 11, '#3a4048'); rect(BX - 3, BY + 2, 6, 4, tr.on ? PAL.red : '#2a2e34');
    if (tr.on && Math.floor(t * 4) % 2) rect(BX - 1, BY + 8, 2, 2, PAL.yellow);
    rect(BX - 1, BY + 13, 2, ROOM_H - 32 - 13 + oy - BY + 32 - 1, '#2a2e34');
  }
  drawMechanics(floor, fd, cam, oy, vis, litAt, t);
  drawMobBack(floor, cam, oy, t, vis, litAt); // wet floors, the desk fortress, a rattling grate, a sealed arena
  // the darkness: dimmed rooms show their layout only
  for (const r of floor.rooms) {
    const fr = fd.rooms[r.i];
    if (!vis(fr.x0, fr.x1) || r.fade >= 1) continue;
    const a = 0.78 * (1 - r.fade);
    if (r.peel > 0 && r.peel < 1) {
      const w = fr.w * (1 - r.peel);
      const x0 = r.peelDir > 0 ? fr.x1 - w : fr.x0;
      rect(sx(x0, cam), oy, w, ROOM_H, 'rgba(10,13,30,0.78)');
      // the peel's hot edge
      const ex = sx(r.peelDir > 0 ? x0 : x0 + w - 2, cam);
      rect(ex, oy, 2, ROOM_H, 'rgba(255,210,63,0.65)'); rect(ex - r.peelDir * 2, oy, 2, ROOM_H, 'rgba(255,138,42,0.35)');
    } else if (r.peel === 0) {
      rect(sx(fr.x0, cam), oy, fr.w, ROOM_H, `rgba(10,13,30,${a.toFixed(3)})`);
    }
  }
  // Mk II sensors: zombie silhouettes moving behind the dimmed rooms next door
  const into = floor.seenInto().filter((i) => floor.rooms[i].fade <= 0.02); // (seen plainly enough through an open door)
  if (floor.map.peek) for (const zb of floor.zombies) {
    const ri = floor.roomAt(zb.x), r = floor.rooms[ri];
    if (r.fade > 0.02 || !floor.map.peek.has(ri) || into.includes(ri) || zb.vent !== null || !vis(zb.x - 20, zb.x + 20)) continue;
    if (zb.ceiling) continue;
    // lab coats glow faintly in the dark (Tall and up)
    if (zb.variant === 'lab' && floor.H >= 50) { const g = ctx2d(); g.globalAlpha = 0.18 + 0.08 * Math.sin(t * 3 + zb.x); rect(sx(zb.x, cam) - 7, oy + Math.round(zb.y) - 26, 14, 26, '#9af06a'); g.globalAlpha = 1; }
    drawShade(zb, zb.x, zb.y, cam, oy, t, 'sensed', 0.34);
  }
  drawBeyond(floor, into, cam, oy, vis, t);
  // walls between rooms, doors behind their frames
  drawDoors(floor, fd, cam, oy, vis);
  drawDuctEnds(fd, cam, oy, vis);
  for (const d of floor.drums) if (atDoor(d) && litAt(d.x) && vis(d.x - 70, d.x + 70)) drawDrum(d);
  drawOverDoors(floor, fd, cam, oy, vis, t);
  drawFoundWeapons(floor, cam, oy, vis, litAt, t);
}

// A zombie in a dark room, drawn plainly in one of the sheet's tinted copies:
// slumped if it sleeps, walking if it moves, with none of a lit one's trimmings.
function drawShade(z, x, y, cam, oy, t, variant, alpha, s = z) {
  const id = zombieSprite(z), hsh = zh(z.id), o = { variant, alpha };
  if (z.ceiling) { // the Specimen hangs from the ceiling: its picture starts at the top of the room
    const an = anim(id, 'idle'), sheet = sheetOf(id, variant), g = ctx2d();
    if (!an || !sheet) return;
    const [fx, fy, fw, fh] = an.frames[frameAt(an, t)];
    g.save(); g.globalAlpha = alpha; g.translate(sx(x, cam), oy); g.scale(s.face < 0 ? -1 : 1, 1); g.drawImage(sheet, fx, fy, fw, fh, -an.anchorX, 0, fw, fh); g.restore();
    return;
  }
  let a = 'idle', fi = 0;
  if (s.asleep) { o.sy = 0.78 + (Math.floor(t * 0.8 + (hsh % 7) / 7) % 2) * 0.03; o.rot = 0.22; o.sx = 1.05; }
  else if (Math.abs(s.vx) > 3) {
    a = charDef(id)?.animations?.walk ? 'walk' : 'run';
    fi = frameAt(anim(id, a), t * Math.min(2.2, Math.abs(s.vx) / 25) + (hsh % 13) / 13);
  }
  drawFrame(id, a, fi, sx(x, cam), oy + Math.round(y), s.face, o);
}

// One heard zombie: a 1 px outline round a dark body, traced after the pose is
// tilted and squashed (so a sleeper's line has no gaps), then faded as a whole.
const HEARD_W = 176, HEARD_H = 128;
let heardC = null;
export function drawHeard(z, s, X, Y, t, alpha) {
  if (!heardC) { heardC = document.createElement('canvas'); heardC.width = HEARD_W; heardC.height = HEARD_H; heardC.getContext('2d').imageSmoothingEnabled = false; }
  const c = heardC.getContext('2d'), cx = HEARD_W / 2, top = z.ceiling ? 4 : 0, fy = z.ceiling ? 0 : HEARD_H - 8, no = { x: 0 };
  c.clearRect(0, 0, HEARD_W, HEARD_H);
  drawInto(c, () => {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) drawShade(z, cx + dx, fy, no, top + dy, t, s.asleep ? 'heard-asleep' : 'heard-awake', 1, s);
    c.globalCompositeOperation = 'destination-out'; drawShade(z, cx, fy, no, top, t, 'dark', 1, s);
    c.globalCompositeOperation = 'source-over'; drawShade(z, cx, fy, no, top, t, 'dark', 0.6, s);
  });
  img(heardC, X - cx, Y - fy - top, { alpha }); // (Y: its feet; for the one on the ceiling, the ceiling)
}

// Issue #25: who's in the dark room next door.
// Through an open door: them, in greys. After a listen: a pulse runs through
// the room from the door and leaves each one's outline where it was heard, red
// awake and cyan asleep, gone about 2 seconds later. (With Mk II sensors, which
// show them moving anyway, the outline keeps to its zombie.)
export const ECHO_T = 2.4;
const ECHO_V = 620; // the pulse, px a second
function drawBeyond(floor, into, cam, oy, vis, t) {
  const dark = (i) => floor.rooms[i].fade <= 0.02;
  if (into.length) for (const z of floor.zombies) {
    if (z.vent !== null || !vis(z.x - 20, z.x + 20) || !into.includes(floor.roomAt(z.x))) continue;
    drawShade(z, z.x, z.y, cam, oy, t, 'grey', 0.8);
  }
  const e = floor.echo;
  if (!e) return;
  const age = t - e.at;
  if (age < 0 || age > ECHO_T || !dark(e.room)) return;
  const r = floor.fd.rooms[e.room], dir = e.from <= r.x0 + 1 ? 1 : -1, far = age * ECHO_V;
  const g = ctx2d();
  if (far < r.w + 40 && !hiddenShut(floor, r)) {
    g.save(); g.beginPath(); g.rect(sx(r.x0, cam), oy, r.w, ROOM_H); g.clip();
    for (let k = 0; k < 4; k++) rect(sx(e.from + dir * (far - k * 9), cam), oy, 2, ROOM_H, `rgba(92,225,255,${(0.4 - k * 0.09).toFixed(2)})`);
    g.restore();
  }
  const live = floor.map.peek?.has(e.room);
  for (const w of e.who) {
    const s = live && floor.zombies.includes(w.z) ? w.z : w;
    if (!vis(s.x - 20, s.x + 20)) continue;
    const since = age - Math.abs(w.x - e.from) / ECHO_V;
    if (since < 0) continue;
    drawHeard(w.z, s, sx(s.x, cam), w.z.ceiling ? oy : oy + Math.round(s.y), s === w ? e.at : t, Math.min(1, (ECHO_T - age) / 0.9));
  }
}

// Found weapons (request 83): never hidden. Drawn after the doors and walls,
// on a soft pillar of light in their tier's colour with a pulsing glow on
// the floor, a bigger bob, and a sparkle over the top, so one reads from
// across the room and is a thrill to spot.
function drawFoundWeapons(floor, cam, oy, vis, litAt, t) {
  const F = ROOM_H;
  for (const it of floor.items) {
    if (it.kind !== 'heavy' || !vis(it.x - 20, it.x + 20) || !litAt(it.x)) continue;
    const X = sx(it.x, cam), w = ARSENAL[it.type], col = TIER_COLOUR[w?.tier] || '#ffffff';
    const p = 0.5 + 0.5 * Math.sin(t * 4 + it.x), bob = Math.round(1 + 1.5 * Math.sin(t * 3 + it.x));
    const g = ctx2d();
    g.save();
    const grad = g.createLinearGradient(0, oy + F - 56, 0, oy + F);
    grad.addColorStop(0, 'rgba(255,236,160,0)'); grad.addColorStop(1, 'rgba(255,236,160,1)');
    g.globalAlpha = 0.34 + 0.2 * p; g.fillStyle = grad; g.fillRect(X - 10, oy + F - 56, 20, 56);
    g.globalAlpha = 0.55 + 0.3 * p; g.fillRect(X - 4, oy + F - 40, 8, 40); // a brighter core
    g.globalAlpha = 0.7 + 0.3 * p; g.fillStyle = w?.tier === 'common' ? '#ffe9a0' : col; g.fillRect(X - 12, oy + F - 2, 24, 2);
    g.restore();
    const h2 = drawPickup(it.type, X, oy + F - 3, bob);
    glint(X, oy + F - h2 - 6 - bob, t, it.x);
    if (Math.floor(t * 3 + it.x) % 3 === 0) { const sy = oy + F - h2 - 12 - bob; rect(X - 1, sy - 2, 1, 5, PAL.white); rect(X - 3, sy, 5, 1, PAL.white); }
    if (w?.tier === 'legendary' && Math.floor(t * 4 + it.x) % 2) rect(X - 1, oy + F - h2 - 10 - bob, 3, 1, '#ffd23f');
  }
}

// ---------------------------------------------------------------- milestone 3: security, rescues, secrets
const HELD = { flamethrower: 'flamethrower', rocket: 'rocket-launcher' };
function itemAt(id, X, Y, o = {}) { const it = item(id); if (it?.img) img(it.img, Math.round(X - it.anchor[0]), Math.round(Y - it.anchor[1]), o); return it; }
function glint(X, y, t, seed) { const k = Math.floor(t * 6 + seed) % 12; if (k < 3) { rect(X - 1 + k, y, 1, 1, PAL.white); rect(X - 2 + k, y + 1, 3, 1, 'rgba(255,255,255,0.5)'); } }
function drawMechanics(floor, fd, cam, oy, vis, litAt, t) {
  const F = ROOM_H;
  // broken glass (sparkles; only Nick minds)
  const gl = item('common/broken-glass');
  for (const g of floor.glass) {
    if (!vis(g.x0, g.x1) || !litAt(g.x0)) continue;
    const w = g.x1 - g.x0;
    if (gl?.img) img(gl.img, sx(g.x0, cam), oy + F - gl.size[1], { sw: Math.min(w, gl.size[0]) });
    else rect(sx(g.x0, cam), oy + F - 2, w, 2, '#c8f0f8');
    const k = Math.floor(t * 5 + g.x0) % 8;
    if (k < 2) rect(sx(g.x0 + ((g.x0 * 7 + k * 5) % w), cam), oy + F - 4, 1, 1, PAL.white);
  }
  // acid puddles
  for (const a of floor.acid) {
    if (!vis(a.x - 20, a.x + 20)) continue;
    const X = sx(a.x, cam), w = 14;
    const al = Math.min(1, a.t / 1.2);
    for (let dx = -w; dx <= w; dx++) {
      const hgt = dx * dx < 64 ? 2 : 1;
      if ((dx + Math.floor(t * 8)) % 5 === 0 && al < 1 && Math.floor(t * 10) % 2) continue;
      rect(X + dx, oy + F - hgt, 1, hgt, `rgba(123,216,74,${(0.85 * al).toFixed(2)})`);
    }
    if (Math.floor(t * 6 + a.x) % 4 === 0) rect(X + ((Math.floor(t * 13) % 20) - 10), oy + F - 4, 1, 1, '#c8ff9a');
  }
  // the extinguisher's foam: a low white bank of bubbles, wearing thin as it goes (issue #23)
  for (const f of floor.foam || []) {
    if (!vis(f.x - 16, f.x + 16)) continue;
    const X = sx(f.x, cam), left = Math.min(1, f.t / 5), w = 6 + Math.round(8 * left);
    for (let dx = -w; dx <= w; dx++) {
      const n = Math.imul((f.x + dx) | 0, 2654435761) >>> 28, hgt = 1 + (Math.abs(dx) < w - 2 ? 1 : 0) + (Math.abs(dx) < w - 4 && n > 6 ? 1 : 0) + (Math.abs(dx) < w - 6 && n > 12 ? 1 : 0);
      if (left < 0.6 && n < 5) continue;
      rect(X + dx, oy + F - hgt, 1, hgt, '#dfe9f2'); rect(X + dx, oy + F - hgt, 1, 1, PAL.white);
      if (n === 3) rect(X + dx, oy + F - 1, 1, 1, '#9fb4c8');
    }
    if (Math.floor(t * 3 + f.x) % 3 === 0) rect(X + ((Math.floor(t * 3 + f.x) * 7) % (w * 2)) - w, oy + F - 4, 1, 1, PAL.white);
  }
  // breach holes stay: a dark gap in the floor with broken edges
  for (const hole of floor.holes) {
    if (!vis(hole.x - 14, hole.x + 14)) continue;
    const X = sx(hole.x, cam);
    rect(X - 8, oy + F - 1, 16, 8, '#05070c'); rect(X - 10, oy + F - 1, 2, 2, '#6a6e78'); rect(X + 8, oy + F - 1, 2, 2, '#6a6e78'); rect(X - 6, oy + F + 1, 12, 1, '#2a1a10');
  }
  for (const ch of floor.charges) { const X = sx(ch.x, cam); rect(X - 3, oy + F - 4, 6, 4, '#3a3020'); if (Math.floor(ch.t * 10) % 2) rect(X - 1, oy + F - 6, 2, 2, PAL.red); }
  if (floor.breachX) { const X = sx(floor.breachX.x, cam), Y = oy + F - 6; if (Math.floor(floor.breachX.t * 6) % 4 !== 0) for (let k = -4; k <= 4; k++) { rect(X + k, Y + k, 2, 2, PAL.red); rect(X + k, Y - k, 2, 2, PAL.red); } }
  // grenades: a blinking light on a fixed 1.2 s fuse
  for (const g of floor.grenades) {
    const X = sx(g.x, cam), Y = oy + Math.round(g.y);
    if (g.thrown) { // a thrown hand grenade: its own sprite, a little bigger than the launcher's, with a short trail while it flies
      const gi = item('common/grenade'), g2 = ctx2d();
      if (!g.rest) for (let k = 4; k >= 1; k--) { const tx = X - Math.round(g.vx * 0.022 * k), ty = Y - Math.round(g.vy * 0.022 * k); rect(tx - 1, ty - 1, 3 - (k > 2 ? 1 : 0), 3 - (k > 2 ? 1 : 0), k > 2 ? 'rgba(244,239,230,0.35)' : 'rgba(255,210,63,0.7)'); }
      // (issue #24: it stands out by a pale 1 px outline that follows its shape and turns with it, never a box behind it; on the room's floor it stands on it)
      const cy = Math.min(Y - 1, oy + F - 9);
      if (gi?.img) { const big = thrownGrenade(gi.img); g2.save(); g2.imageSmoothingEnabled = false; g2.translate(X, cy); if (!g.rest) g2.rotate(floor.t * 9 * Math.sign(g.vx || 1)); g2.drawImage(rimOf(big, '#f4efe6'), -8, -9); g2.drawImage(big, -7, -8); g2.restore(); }
      else { rect(X - 4, cy - 4, 8, 8, '#4a5a30'); frame(X - 4, cy - 4, 8, 8, PAL.ink); }
      if (Math.floor(g.t * (g.t < 0.4 ? 20 : 8)) % 2) rect(X - 1, cy - 7, 3, 3, PAL.red);
      continue;
    }
    rect(X - 2, Y - 2, 4, 4, '#3a4030'); rect(X - 1, Y - 3, 2, 1, '#6a7050'); if (Math.floor(g.t * (g.t < 0.4 ? 20 : 8)) % 2) rect(X - 1, Y - 1, 2, 2, PAL.red);
  }
  // laser tripwires: emitters and a beam (low: jump it, high: crouch under)
  const em = item('common/laser-emitter');
  for (const l of floor.lasers) {
    if (!vis(l.x - 12, l.x + 12) || !litAt(l.x)) continue;
    const X = sx(l.x, cam), Y = oy + l.y;
    const on = l.cd <= 0 || l.flash > 0;
    if (on) {
      const fl = Math.floor(t * 20 + l.x) % 3;
      rect(X - 8, Y, 16, 1, l.flash > 0 ? PAL.white : fl ? '#ff3030' : '#ff7070');
      if (l.flash > 0 || fl === 0) rect(X - 8, Y - 1, 16, 3, 'rgba(255,40,40,0.25)');
    }
    for (const ex of [X - 9, X + 9]) { if (em?.img) img(em.img, ex - em.anchor[0], Y - em.anchor[1]); else rect(ex - 2, Y - 2, 4, 4, '#3a3e44'); }
    rect(X - 10, Y + 4, 1, F - l.y - 4, '#2a2e34'); rect(X + 9, Y + 4, 1, F - l.y - 4, '#2a2e34');
  }
  // wall switches
  const sw = item('common/wall-switch');
  const swAt = (x, on, col) => { const X = sx(x, cam), Y = oy + F - 30; if (sw?.img) img(sw.img, X - sw.anchor[0], Y - sw.anchor[1]); else rect(X - 3, Y - 4, 6, 8, '#5a5e66'); rect(X - 1, Y - 7, 2, 2, on ? (col || PAL.red) : '#3a4048'); };
  // a switch someone needs (a trap room's, a shut lockdown's): the same switch on
  // a hazard-striped plate with a pulsing glow, so it reads at a glance (request 76)
  const needSwAt = (x, col) => {
    const X = sx(x, cam), Y = oy + F - 30, p = 0.5 + 0.5 * Math.sin(t * 5 + x);
    const g = ctx2d();
    g.fillStyle = `rgba(255,210,63,${(0.14 + 0.16 * p).toFixed(2)})`; g.fillRect(X - 11, Y - 14, 22, 26);
    for (let i = 0; i < 16; i++) rect(X - 8 + i, Y - 11, 1, 1, Math.floor(i / 2) % 2 ? '#1a1a1a' : PAL.yellow), rect(X - 8 + i, Y + 8, 1, 1, Math.floor(i / 2) % 2 ? PAL.yellow : '#1a1a1a');
    for (let i = 0; i < 20; i++) rect(X - 8, Y - 11 + i, 1, 1, Math.floor(i / 2) % 2 ? '#1a1a1a' : PAL.yellow), rect(X + 7, Y - 11 + i, 1, 1, Math.floor(i / 2) % 2 ? PAL.yellow : '#1a1a1a');
    rect(X - 7, Y - 10, 14, 18, '#20242c');
    if (sw?.img) img(sw.img, X - sw.anchor[0], Y - sw.anchor[1] + 1); else rect(X - 3, Y - 3, 6, 8, '#5a5e66');
    rect(X - 2, Y - 8, 4, 3, col); if (p > 0.5) rect(X - 1, Y - 9, 2, 1, PAL.white);
  };
  // internal lockdown doors and their switches
  for (const q of floor.lockdowns) {
    if (!vis(q.x - 30, q.x + 30)) continue;
    const X = sx(q.x, cam);
    const shut = !q.panel.off;
    drawBulkhead(X, oy + ceilOf(fd, fd.rooms[q.room] || {}) , oy + F, shut, t);
    if (shut && q.shut > 0) text(String(Math.ceil(q.shut)), X + 12, oy + 40, PAL.red, 'left');
    if (litAt(q.x)) for (const sx2 of q.switches) { if (shut) needSwAt(sx2, PAL.red); else swAt(sx2, false); }
  }
  // trap rooms' wall switches (outside, on the side you reach them from)
  for (const tr of floor.traps) {
    if (!vis(tr.x - 10, tr.x + 10)) continue;
    const door = floor.doors.find((d) => d.id === tr.door);
    const closed = door && door.state === 'closed';
    if (closed) needSwAt(tr.x, Math.floor(t * 3) % 2 ? PAL.red : PAL.green); else swAt(tr.x, false);
    if (closed && litAt(tr.x)) text('SWITCH', sx(tr.x, cam), oy + F - 50, PAL.yellow, 'center');
  }
  // gun lockers, monitors and blueprint tables
  for (const q of floor.lockers) { if (!vis(q.x - 20, q.x + 20) || !litAt(q.x)) continue; itemAt(q.open ? 'common/gun-locker-open' : 'common/gun-locker', sx(q.x, cam), oy + F); }
  for (const cam2 of floor.cameras) { if (!vis(cam2.x - 20, cam2.x + 20) || !litAt(cam2.x)) continue; const used = floor.switchesUsed.has(cam2.id); const X = sx(cam2.x, cam); if (!used && Math.floor(t * 2) % 2) { rect(X - 8, oy + F - 34, 3, 2, PAL.red); text('REC', X + 4, oy + F - 36, PAL.red, 'center'); } if (used) text('ON AIR', X, oy + F - 36, PAL.green, 'center'); }
  for (const bp of floor.blueprints) { if (!vis(bp.x - 20, bp.x + 20) || !litAt(bp.x)) continue; if (!floor.switchesUsed.has(bp.id)) glint(sx(bp.x, cam), oy + F - 28, t, bp.x); }
  // Containment Breach tanks: a bloater floats inside until it bursts
  for (const tk of floor.tanks) {
    if (!vis(tk.x - 20, tk.x + 20)) continue;
    const X = sx(tk.x, cam);
    if (tk.burst) { itemAt('zone3/lab-tank-burst', X, oy + F); continue; }
    if (litAt(tk.x)) drawFrame('bloater', 'idle', 0, X, oy + F - 8 + Math.round(Math.sin(t * 2 + tk.x) * 1.5), 1, { variant: 'dark', alpha: 0.7, sx: 0.8, sy: 0.8 });
  }
  // charging bays (UNIT-9 waits, dark), coffins
  for (const b of floor.bays) {
    if (!vis(b.x - 30, b.x + 30)) continue;
    const X = sx(b.x, cam);
    if (b.on) itemAt('zone3/charging-bay-powered', X, oy + F);
    else if (litAt(b.x)) { drawFrame('unit9', 'idle', 0, X, oy + F - 4, -1, { variant: 'dark', alpha: 0.85 }); if (Math.floor(t * 1.5) % 2) rect(X - 3, oy + F - 26, 2, 1, '#601010'); }
  }
  for (const q of floor.coffins) { if (q.open && vis(q.x - 30, q.x + 30)) itemAt('zone4/coffin-open', sx(q.x, cam), oy + F); }
  // keys and found weapons on the floor
  for (const it of floor.items) {
    if (!vis(it.x - 16, it.x + 16) || !litAt(it.x)) continue;
    const X = sx(it.x, cam), bob = Math.floor(t * 3 + it.x) % 2;
    if (it.kind === 'heavy') continue; // found weapons: drawn last, over the doors (drawFoundWeapons)
    const id = it.kind === 'grenade' ? 'common/grenade' : it.type === 'keycard' ? 'common/keycard' : 'common/vault-key'; // (issue #24: a grenade on the floor was drawn as a vault key)
    if (it.kind === 'grenade') { const gi = item(id); if (gi?.img) img(rimOf(gi.img, '#f4efe6'), Math.round(X - gi.anchor[0]) - 1, Math.round(oy + F - 1 - bob - gi.anchor[1]) - 1); } // the same pale outline
    const a = itemAt(id, X, oy + F - 1 - bob);
    glint(X, oy + F - (a ? a.size[1] : 8) - 4 - bob, t, it.x);
  }
  // trapped survivors and the one waiting in a landing
  for (const v of floor.survivors) {
    if (!vis(v.x - 20, v.x + 20) || !litAt(v.x)) continue;
    const X = sx(v.x, cam);
    const face = floor.hero.x < v.x ? -1 : 1;
    drawFrame(v.look ? `${v.hero}~${v.look}` : v.hero, 'idle', 0, X, oy + F, face, { breathe: Math.floor(t * 1.6 + v.x) % 2 }); // a newcomer in their colours
    const k = (t + v.x * 0.01) % 3;
    if (k < 1.4) {
      // the shout stays inside the room, clear of the door frames on its walls
      const s = v.why === 'landing' ? 'POWER IT!' : 'HELP!', w = textWidth(s) + 6, rm = fd.rooms[roomOfX(fd, v.x)];
      const bx = rm ? sx(Math.max(rm.x0 + w / 2 + 10, Math.min(rm.x1 - w / 2 - 10, v.x)), cam) : X;
      rect(bx - w / 2, oy + F - 44, w, 9, '#fff6e0'); text(s, bx, oy + F - 42, PAL.ink, 'center', null);
    }
  }
  // the atrium: a balcony to drop from, the escalator's two ends
  for (const r of fd.rooms) for (const f of r.features) {
    if (!vis((f.x0 ?? f.x) - 60, (f.x1 ?? f.x) + 60)) continue;
    if (f.t === 'balcony') {
      const rail = item('zone4/balcony-rail');
      for (let x = f.x0; x < f.x1; x += rail?.size[0] || 48) { if (rail?.img) img(rail.img, sx(x, cam), oy + F - rail.size[1], { sw: Math.min(rail.size[0], f.x1 - x) }); }
      featureSign('↓ CONCOURSE', fd, f.x, F - 30, cam, oy, PAL.cyan);
    }
    if (f.t === 'escTop' || f.t === 'escBottom') {
      const top = f.t === 'escTop';
      if (top) {
        // the escalator's top steps, going down through the floor
        const es = item('zone4/escalator');
        if (es?.img) { const g = ctx2d(); g.save(); g.beginPath(); g.rect(sx(r.x0, cam), oy, r.w, F); g.clip(); img(es.img, sx(f.x, cam) - es.size[0] + 18, oy + F - 26, { flip: !!r.flip }); g.restore(); }
      }
      featureSign(top ? '↓ ESCALATOR' : '↑ ESCALATOR', fd, f.x + (r.flip ? 30 : -30), F - (top ? 40 : 70), cam, oy, PAL.yellow, `esc${f.t}@${f.x}`);
    }
  }
  // the siege room glows red while it's sealed
  if (floor.siege && floor.siege.state === 'on') {
    const r = fd.rooms[floor.siege.room];
    if (vis(r.x0, r.x1) && Math.floor(t * 3) % 2) rect(sx(r.x0, cam), oy, r.w, 3, 'rgba(255,40,40,0.8)');
  }
}

// A lockdown shutter seen from the side (request 83): a steel bulkhead that
// has slammed down out of its ceiling housing into your path, floor to
// housing, with a hazard-striped foot and a red warning light. Open, it's
// pulled up into the housing with only its striped foot showing.
export function drawBulkhead(X, yTop, yBot, shut, t, jx = 0) {
  const HY = '#ffd23f', BK = '#1a1a1a';
  // the housing it drops from
  rect(X - 8, yTop, 16, 6, '#2a2e38'); rect(X - 8, yTop, 16, 1, '#4a4e58'); rect(X - 8, yTop + 6, 16, 1, '#14161c');
  rect(X - 1, yTop + 2, 2, 2, shut ? (Math.floor(t * 4) % 2 ? PAL.red : '#601010') : '#3a8040');
  const x0 = X - 6 + jx, w = 12, top = yTop + 7;
  if (!shut) { for (let i = 0; i < w; i++) rect(x0 + i, top, 1, 3, (i >> 1) % 2 ? BK : HY); return; }
  const h = yBot - top;
  rect(x0, top, w, h, '#5c626e');                 // the slab
  rect(x0, top, 1, h, '#9aa0ae'); rect(x0 + 1, top, 1, h, '#7a808e'); // lit edge
  rect(x0 + w - 1, top, 1, h, '#24272e'); rect(x0 + w - 2, top, 1, h, '#3a3e48'); // shaded edge
  for (let y = top + 10; y < yBot - 8; y += 12) { rect(x0 + 2, y, w - 4, 1, '#3e434c'); rect(x0 + 2, y + 1, w - 4, 1, '#727886'); rect(x0 + 3, y - 4, 1, 1, '#a8aebc'); rect(x0 + w - 4, y - 4, 1, 1, '#a8aebc'); }
  for (let y = yBot - 7; y < yBot; y++) for (let i = 0; i < w; i++) rect(x0 + i, y, 1, 1, ((i + y) >> 1) % 2 ? BK : HY); // striped foot
  rect(x0 - 3, yBot - 1, w + 6, 1, 'rgba(0,0,0,0.55)'); // where it meets the floor
}

// The open vault door's picture with the dark in the middle of its ring cut out,
// so the rooms show through it like any open door (issue #25).
let holedC = null;
function holed(i) {
  if (holedC) return holedC;
  const c = document.createElement('canvas'), w = (c.width = i.width), h = (c.height = i.height), g = c.getContext('2d');
  g.drawImage(i, 0, 0);
  const d = g.getImageData(0, 0, w, h), px = d.data, at = (k) => px[k * 4] + px[k * 4 + 1] + px[k * 4 + 2], mid = Math.floor(h / 2) * w + Math.floor(w / 2) - 1, dark = at(mid), todo = [mid];
  while (todo.length) {
    const k = todo.pop();
    if (px[k * 4 + 3] === 0 || at(k) !== dark) continue;
    px[k * 4 + 3] = 0;
    if (k % w) todo.push(k - 1);
    if (k % w < w - 1) todo.push(k + 1);
    if (k >= w) todo.push(k - w);
    if (k < w * (h - 1)) todo.push(k + w);
  }
  g.putImageData(d, 0, 0);
  return (holedC = c);
}

// Doors that aren't ordinary: lockdown shutters (trap rooms, a sealed siege),
// the vault door. Drawn over the frame like a shutter.
function drawOverDoors(floor, fd, cam, oy, vis, t) {
  for (const d of floor.doors) {
    if (!vis(d.x - 30, d.x + 30)) continue;
    const X = sx(d.x, cam);
    if (d.kind === 'vault') {
      const it = item(d.state === 'closed' ? 'common/vault-door' : 'common/vault-door-open');
      if (it?.img) img(d.state === 'closed' ? it.img : holed(it.img), X - it.anchor[0], oy + ROOM_H - it.anchor[1]);
      continue;
    }
    if (d.kind === 'lockdown' || d.sealed) {
      const closed = d.state === 'closed';
      // a siege wave pounding on it from outside: it jumps and bulges with each blow
      const blow = d.pound > 0 ? (d.pound * 3) % 1 : 1, jx = blow < 0.35 ? (Math.floor(t * 40) % 2 ? 1 : -1) : 0;
      drawBulkhead(X, oy + DOOR_TOP - 7, oy + ROOM_H, closed, t, jx);
      if (blow < 0.35) { const by = oy + ROOM_H - 40; rect(X - 1 + jx, by, 3, 14, 'rgba(255,90,60,0.55)'); rect(X - 2 + jx, by + 4, 5, 6, 'rgba(255,200,120,0.35)'); }
    }
  }
}

// Ducts over the walls (issue #1): where a duct runs on through a wall, its
// sleeve is drawn across the wall column, so the duct reads as one pipe; where
// a duct ends, a bolted end cap sits at the wall, so it never looks like it
// goes on behind the wall. Drawn after the walls.
const DUCT_DARK = '#2a2e3c', DUCT_LIT = '#6a7088', DUCT_BOLT = '#9aa0b4';
function drawDuctEnds(fd, cam, oy, vis) {
  const vt = tile(fd.zone, 'vent');
  for (const v of ducts(fd).runs) {
    if (!vis(v.x0 - 10, v.x1 + 10)) continue;
    for (const d of fd.doors) {
      if (d.x <= v.x0 || d.x >= v.x1 || !vis(d.x - 10, d.x + 10)) continue;
      const X = sx(d.x, cam) - WALL_W / 2 - 1, w = WALL_W + 2;
      if (vt?.img) img(vt.img, X, oy, { sx: 16, sw: w, sh: DUCT_H }); else rect(X, oy, w, DUCT_H, '#4c5266');
      rect(X, oy + DUCT_H - 1, w, 1, DUCT_DARK); // the duct's underside across the wall
      for (const e of [X, X + w - 1]) { rect(e, oy, 1, DUCT_H, DUCT_DARK); rect(e, oy + 3, 1, 1, DUCT_BOLT); rect(e, oy + DUCT_H - 4, 1, 1, DUCT_BOLT); } // the flanges either side
    }
    // the end caps, just inside the wall at each end of the run
    for (const [x, dir] of [[v.x0, 1], [v.x1, -1]]) {
      const half = x <= 0 || x >= FLOOR_W ? 0 : WALL_W / 2;
      const X = sx(x, cam) + dir * half - (dir < 0 ? 4 : 0);
      rect(X, oy, 4, DUCT_H, DUCT_DARK);
      rect(dir > 0 ? X + 3 : X, oy, 1, DUCT_H, DUCT_LIT);
      rect(X + 1, oy + 3, 2, 2, DUCT_BOLT); rect(X + 1, oy + DUCT_H - 5, 2, 2, DUCT_BOLT);
      rect(X, oy + DUCT_H - 1, 4, 1, '#1a1c26');
    }
  }
}

function drawDoors(floor, fd, cam, oy, vis) {
  const z = fd.zone;
  const st = tile(z, 'structure'), fr = tile(z, 'door-frame');
  const dImg = item('common/door'), ajar = item('common/door-ajar');
  for (const d of floor.doors) {
    if (!vis(d.x - 20, d.x + 20)) continue;
    const X = sx(d.x, cam);
    const top = d.kind === 'arch' ? DOOR_TOP - 12 : DOOR_TOP;
    const op = fr?.opening || { x: 9, y: 8, w: 17, h: 34 };
    const fx = X - (fr ? fr.anchor[0] : 17), fy = oy + ROOM_H - (fr ? fr.anchor[1] : 42);
    // an open doorway is a real opening: the rooms show through it (issue #25)
    const swung = d.state === 'open' ? 1 : d.state === 'ajar' ? Math.min(1, floor.hero.stateT / 0.6) : 0;
    const through = d.kind !== 'arch' && (d.state === 'kicked' || swung >= 0.35);
    // the wall column (full height behind a door; above the opening for an arch)
    const colH = d.kind === 'arch' ? top : !through ? ROOM_H : d.kind === 'cracked' ? ROOM_H - 36 : d.kind === 'vault' ? ROOM_H - 38 : fy + op.y - oy;
    if (st?.img) img(st.img, X - WALL_W / 2, oy, { sw: WALL_W, sh: colH });
    else rect(X - WALL_W / 2, oy, WALL_W, colH, '#141826');
    if (d.kind === 'arch') { rect(X - WALL_W / 2 - 1, oy + top - 2, WALL_W + 2, 2, '#4a3a38'); continue; }
    if (d.kind === 'cracked') { drawCracked(d, X, oy, floor); continue; }
    if (d.kind === 'vault' && through) continue; // (its own round door, drawn over: drawOverDoors)
    // shut (or just starting to swing): the dark behind the panel. Open: the
    // rooms themselves, with a little shade under the lintel and by the jambs
    if (!through) rect(fx + op.x, fy + op.y, op.w, op.h, '#07090f');
    else {
      rect(fx + op.x, fy + op.y, op.w, 2, 'rgba(5,7,12,0.55)');
      rect(fx + op.x, fy + op.y + 2, 1, op.h - 2, 'rgba(5,7,12,0.45)'); rect(fx + op.x + op.w - 1, fy + op.y + 2, 1, op.h - 2, 'rgba(5,7,12,0.45)');
    }
    const ox = fx + op.x + op.w / 2, oyb = fy + op.y + op.h;
    if (d.state === 'closed') {
      if (dImg?.img) img(dImg.img, Math.round(ox - dImg.anchor[0]), oyb - dImg.anchor[1]);
    } else if (d.state === 'ajar' || d.state === 'open') {
      // swings open: the ajar sprite slides in as the creak plays
      if (d.state === 'ajar') d.hinge = floor.hero.x > d.x; // it keeps the side it swung to
      if (!through && dImg?.img) img(dImg.img, Math.round(ox - dImg.anchor[0]), oyb - dImg.anchor[1]);
      else if (ajar?.img && d.state === 'ajar') { img(ajar.img, Math.round(ox - ajar.anchor[0]), oyb - ajar.anchor[1], { flip: d.hinge }); d.leaf = 14; }
      else if (ajar?.img) {
        // open: the panel folds back to the frame, so the doorway is clear
        const w = (d.leaf = Math.max(4, (d.leaf ?? 4) - 1)), g = ctx2d(), h = ajar.img.height, y = oyb - ajar.anchor[1];
        g.save(); g.translate(d.hinge ? fx + op.x + op.w : fx + op.x, y); if (d.hinge) g.scale(-1, 1);
        g.drawImage(ajar.img, 2, 0, 14, h, 0, 0, w, h); g.restore();
        rect(d.hinge ? fx + op.x + op.w - w - 1 : fx + op.x + w, fy + op.y + 2, 1, op.h - 2, 'rgba(5,7,12,0.6)');
      }
    }
    if (fr?.img) img(fr.img, fx, fy);
    // listen count recorded on the door
    const heard = floor.map.heard[d.id];
    if (heard && d.state === 'closed') {
      // beside the frame on the far side from the hero (the hero's Open prompt sits over the door)
      const s = `${heard[0]}`, side = floor.hero.x > d.x ? -1 : 1, half = fr ? Math.max(fr.anchor[0], (fr.img?.width || 34) - fr.anchor[0]) : 17;
      const tx = X + side * (half + 7);
      rect(tx - 5, fy + 2, 11, 9, 'rgba(10,13,22,0.9)'); frame(tx - 5, fy + 2, 11, 9, heard[1] ? PAL.red : PAL.cyan);
      text(s, tx, fy + 4, heard[1] ? PAL.red : PAL.cyan, 'center', null);
    }
  }
}

// A hidden room's wall: cracked plaster you could kick through (a hint for
// sharp eyes), then a ragged hole with rubble once it caves in.
function drawCracked(d, X, oy, floor) {
  const F = oy + ROOM_H;
  if (d.state === 'closed') {
    const known = floor.map.known?.has(d.rooms[0]) && floor.fd.rooms[d.rooms[0]].hidden || floor.map.known?.has(d.rooms[1]) && floor.fd.rooms[d.rooms[1]].hidden;
    const c = '#05070c', c2 = 'rgba(200,190,170,0.35)';
    // a zigzag crack up the wall from the floor, a few chips at its foot
    const pts = [[0, 0], [-2, -7], [1, -13], [-1, -20], [2, -27], [0, -33], [-2, -38]];
    for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)); for (let k = 0; k <= n; k++) { const px = Math.round(X + ax + (bx - ax) * k / n), py = Math.round(F + ay + (by - ay) * k / n) - 1; rect(px, py, 1, 1, c); rect(px + 1, py, 1, 1, c2); } }
    rect(X - 3, oy + ROOM_H - 24, 1, 1, c); rect(X - 4, oy + ROOM_H - 23, 1, 1, c); rect(X + 2, oy + ROOM_H - 15, 2, 1, c);
    rect(X - 4, F - 1, 2, 1, '#8a8478'); rect(X + 3, F - 1, 1, 1, '#8a8478');
    if (known && Math.floor(floor.t * 2) % 2) rect(X - 1, F - 42, 3, 3, PAL.yellow);
    return;
  }
  // the hole, ragged at its edges with rubble heaped at its foot: the rooms show through it (issue #25)
  rect(X - 6, F - 34, 12, 2, 'rgba(5,7,12,0.55)');
  for (let y = F - 36; y < F; y += 3) { const j = ((y * 7) % 5) - 2; rect(X - 8 + (j > 0 ? 1 : 0), y, 2, 3, '#2a2420'); rect(X + 6 - (j < 0 ? 1 : 0), y, 2, 3, '#2a2420'); }
  rect(X - 6, F - 37, 12, 3, '#2a2420');
  for (const [dx, w, h] of [[-12, 6, 3], [-6, 5, 4], [0, 7, 5], [6, 5, 3], [10, 4, 2]]) rect(X + dx, F - h, w, h, '#6a6258');
  for (const [dx, h] of [[-10, 2], [-3, 3], [4, 4], [9, 1]]) rect(X + dx, F - h - 1, 2, 1, '#9a9286');
}

// Breach holes blown through the floor above show in this floor's ceiling:
// a ragged gap through the slab, a little light, dust sifting down.
export function drawCeilingHoles(breaches, floor, cam, oy) {
  const fd = floor.fd, t = floor.t;
  for (const b of breaches || []) {
    const x = typeof b === 'string' ? Number(b.split('@')[1]) : b;
    const X = sx(x, cam);
    if (X < -20 || X > view.W + 20) continue;
    const r = fd.rooms.find((q) => x >= q.x0 && x < q.x1);
    if (!r || (floor.rooms[r.i]?.fade ?? 1) < 0.3) continue;
    const top = oy + (ductOver(fd, r) ? DUCT_H : 0);
    rect(X - 8, oy - SLAB, 16, top - oy + SLAB + 2, '#05070c');
    for (const [dx, h] of [[-10, 3], [-8, 5], [-5, 2], [3, 4], [6, 6], [9, 3]]) rect(X + dx, top + 1, 2, h, '#4a4e58');
    rect(X - 9, top + 2, 1, 1, '#8a8f9c'); rect(X + 8, top + 3, 1, 1, '#8a8f9c');
    // a dangling wire and a thin shaft of light from above
    rect(X + 4, top + 2, 1, 7, '#2a2a30'); if (Math.floor(t * 9 + x) % 7 === 0) rect(X + 4, top + 9, 1, 1, PAL.yellow);
    const g = ctx2d(); g.fillStyle = 'rgba(255,220,160,0.06)'; g.beginPath(); g.moveTo(X - 6, top + 2); g.lineTo(X + 6, top + 2); g.lineTo(X + 14, oy + ROOM_H); g.lineTo(X - 14, oy + ROOM_H); g.fill();
    for (let k = 0; k < 3; k++) { const ph = (t * (22 + k * 7) + k * 31 + x) % 70; rect(X - 5 + k * 5, top + 3 + ph, 1, 1, 'rgba(200,190,170,0.6)'); }
  }
}

// Floors above and below: dark slices, with what the map knows dimly.
export function drawSlice(fd, map, cam, oy, above = false, depth = 0) {
  if (!fd && !above) { drawUnderground(depth, cam, oy); return; }
  if (!fd) {
    // above the top floor: the night sky over the roof
    const far = bg('skyline-far');
    rect(0, oy, view.W, ROOM_H, '#0a0d16');
    if (far) { const off = ((cam.x * 0.12) % far.width + far.width) % far.width; for (let x = -off; x < view.W; x += far.width) img(far, x, oy + ROOM_H - 200); }
    rect(0, oy, view.W, ROOM_H, 'rgba(5,7,12,0.55)');
    return;
  }
  const st = tile(fd.zone, 'structure');
  if (st?.img) for (let x = -(((cam.x % 64) + 64) % 64); x < view.W; x += 64) { img(st.img, x, oy); img(st.img, x, oy + 64, { sh: ROOM_H - 64 }); }
  for (const r of fd.rooms) {
    const x = sx(r.x0, cam);
    if (x > view.W || x + r.w < 0) continue;
    const seen = map && map.seen.has(r.i);
    if (r.hidden && !seen && !map?.known?.has(r.i)) continue; // the building's edge, as far as anyone knows
    drawRoomBack(fd, r, cam, oy, 0);
    for (const p of r.props) drawPropArt(p, fd.zone, cam, oy, r.flip);
    rect(x, oy, r.w, ROOM_H, seen ? 'rgba(8,10,24,0.66)' : 'rgba(8,10,24,0.84)');
  }
  for (const d of fd.doors) { const X = sx(d.x, cam); if (X > -10 && X < view.W + 10) rect(X - WALL_W / 2, oy, WALL_W, ROOM_H, '#07090f'); }
}
// Below the street floor (PO9): the building's car park (depth 1), then its
// concrete footings in the earth (depth 2). Drawn in code from the lobby's own
// structure tile and the palette, dim like the other slices around the floor.
function drawUnderground(depth, cam, oy) {
  const g = ctx2d();
  const st = tile(4, 'structure');
  const X = (wx) => Math.round(wx - cam.x);
  const first = (step) => Math.floor(cam.x / step) * step;
  if (depth !== 1) {
    // earth: dark soil, a dither of stones, footings under the columns above
    rect(0, oy, view.W, ROOM_H + SLAB, '#120e0c');
    for (let wx = first(23) - 23; X(wx) < view.W + 23; wx += 23) {
      const k = Math.abs(Math.round(wx / 23)) % 7;
      for (let j = 0; j < 4; j++) {
        const y = oy + 6 + ((k * 31 + j * 23) % (ROOM_H - 10));
        rect(X(wx) + ((j * 9 + k * 5) % 19), y, 3 + (k % 3), 2, j % 2 ? '#1e1814' : '#241c16');
      }
    }
    rect(0, oy, view.W, 3, '#1a1612');
    for (let wx = first(160) - 160; X(wx) < view.W + 40; wx += 160) {
      const x = X(wx);
      rect(x - 6, oy, 14, 34, '#2a2c33'); rect(x - 6, oy, 1, 34, '#3a3d47');
      rect(x - 20, oy + 34, 42, 12, '#2f3139'); rect(x - 20, oy + 34, 42, 1, '#40434e');
      rect(x - 20, oy + 46, 42, 2, '#0c0a09');
    }
    return;
  }
  // the car park: bare concrete, a painted stripe, the bay numbers, pipes, dim tubes
  if (st?.img) for (let x = -(((cam.x % 64) + 64) % 64); x < view.W; x += 64) { img(st.img, x, oy); img(st.img, x, oy + 64, { sh: ROOM_H - 64 }); }
  else rect(0, oy, view.W, ROOM_H, '#2a2d36');
  rect(0, oy, view.W, ROOM_H, 'rgba(26,28,36,0.72)');
  rect(0, oy + 46, view.W, 3, 'rgba(200,160,48,0.55)');             // the painted stripe
  rect(0, oy + 7, view.W, 3, '#1c1f27'); rect(0, oy + 7, view.W, 1, '#353946'); // a pipe run
  for (let wx = first(40) - 40; X(wx) < view.W + 40; wx += 40) rect(X(wx), oy + 6, 2, 5, '#14161c'); // its brackets
  rect(0, oy + ROOM_H - 2, view.W, 2, '#3a3d48');                    // the slab edge
  for (let wx = first(80) - 80; X(wx) < view.W + 80; wx += 80) {
    const x = X(wx), n = Math.round(wx / 80);
    // a fluorescent tube, one in three flickered dead
    const on = ((n * 7) % 3) !== 0;
    rect(x + 30, oy + 12, 20, 2, on ? '#b8d0d8' : '#3a4048');
    if (on) { g.fillStyle = 'rgba(184,208,216,0.06)'; g.beginPath(); g.moveTo(x + 30, oy + 14); g.lineTo(x + 50, oy + 14); g.lineTo(x + 66, oy + ROOM_H - 2); g.lineTo(x + 14, oy + ROOM_H - 2); g.fill(); }
    // a wheel stop on the floor in each bay
    rect(x + 28, oy + ROOM_H - 5, 24, 3, '#4a4d58'); rect(x + 28, oy + ROOM_H - 5, 24, 1, '#5e6270');
  }
  for (let wx = first(160) - 160; X(wx) < view.W + 40; wx += 160) {
    const x = X(wx);
    // a square column with a hazard-striped base and its bay letter
    rect(x - 7, oy, 14, ROOM_H - 2, '#3a3d48'); rect(x - 7, oy, 2, ROOM_H - 2, '#4a4e5c'); rect(x + 5, oy, 2, ROOM_H - 2, '#262832');
    for (let k = 0; k < 4; k++) { rect(x - 7, oy + ROOM_H - 16 + k * 4, 14, 2, '#c8a030'); rect(x - 7, oy + ROOM_H - 14 + k * 4, 14, 2, '#1a1a1e'); }
    text('P1', x, oy + 26, '#c8a030', 'center', null);
  }
  rect(0, oy, view.W, ROOM_H, 'rgba(8,10,24,0.45)'); // dim, like the other slices
}
export function drawSlab(oy, zone = 0) {
  const st = tile(zone, 'structure');
  if (st?.img) for (let x = 0; x < view.W; x += 64) img(st.img, x, oy, { sh: SLAB });
  else rect(0, oy, view.W, SLAB, '#2a2e38');
  rect(0, oy, view.W, 1, 'rgba(120,130,160,0.35)');
}

// ---------------------------------------------------------------- people
// Which frame a hero shows, posed from their state.
export function heroPose(h, t) {
  const id = h.def.id;
  const has = (a) => !!charDef(id)?.animations[a];
  if (h.state === 'vent') {
    const a = has('crawl') ? 'crawl' : 'run';
    return { a, f: frameAt(anim(id, a), h.walkT * 1.2), sy: a === 'run' ? 0.6 : 1 };
  }
  if (h.state === 'roll') return { a: 'special', f: frameAt(anim(id, 'special'), h.stateT * 1.5), rot: h.stateT * 18 };
  if (h.state === 'slam') return { a: 'special', f: h.stateT < 0.1 ? 0 : 1, lean: 0.15 };
  if (h.state === 'kick') return { a: 'kick', f: h.stateT < 0.06 ? 0 : h.stateT < 0.18 ? 1 : 2 };
  if (h.state === 'takedown') {
    // the stomp finisher, from the kick frames: a hop with the leg raised,
    // then the body tips forward so the kicking leg drives down, then recovers
    const k = h.stateT;
    // a hero's own signature takedown frames (sprite manifest 'takedown'), spread
    // over the 0.4 s move; else the stomp built from the kick frames
    if (has('takedown')) {
      const n = charDef(id).animations.takedown.frames.length, f = Math.min(n - 1, Math.floor((k / 0.4) * n));
      // Deuce's flip and heel-drop are drawn on the feet row: lift them so they read airborne
      const dy = id === 'deuce' ? [-7, -4, 0][f] ?? 0 : 0;
      return { a: 'takedown', f, dy };
    }
    if (k < 0.06) return { a: 'kick', f: 0, dy: -1 };
    if (k < 0.16) return { a: 'kick', f: 1, rot: -0.22, pivot: 13, dy: -Math.round(2 + (k - 0.06) * 30) };
    if (k < 0.3) return { a: 'kick', f: 1, rot: 0.62, pivot: 13, dy: k < 0.2 ? 1 : 0, stomp: k < 0.22 };
    return { a: 'kick', f: 2 };
  }
  const shotAgo = t - (h._shotT ?? -9);
  // braced for the Overload: feet planted, a little squat, shaking
  if (h.overloadT > 0.15 && h.onGround && Math.abs(h.vx) < 5) return { a: 'idle', f: 0, sx: 1.06, sy: 0.93, dy: Math.floor(t * 30) % 2 && h.overloadT > 0.9 ? -1 : 0 };
  // issue #4: moving while crouched walks crouched (its own 4-frame loop), not a slide on the crouch frame;
  // a hero without the frames shuffles the crouch frame with a little bob instead
  if (h.crouch && Math.abs(h.vx) > 4 && shotAgo >= 0.25) {
    if (has('crouch-walk')) return { a: 'crouch-walk', f: frameAt(anim(id, 'crouch-walk'), (h.walkT || t) * 1.9), crouchWalk: true };
    return { a: 'crouch-shoot', f: 0, dy: Math.floor(t * 8) % 2 ? -1 : 0, lean: 0.05 };
  }
  if (h.crouch) return { a: 'crouch-shoot', f: shotAgo < 0.08 ? 1 : 0, shooting: shotAgo < 0.25 };
  if (!h.onGround) return { a: 'run', f: 3, air: true }; // run frame 3: legs apart, airborne (frame 1 is the crouched down pose)
  if (shotAgo < 0.22) return { a: 'shoot', f: shotAgo < 0.07 ? 1 : 0, shooting: true };
  if (Math.abs(h.vx) > 5) return { a: 'run', f: frameAt(anim(id, 'run'), h.walkT * (h.sprint ? 1.35 : 1)) };
  return { a: 'idle', f: 0, idle: true };
}

export function drawHero(h, cam, oy, t, opts = {}) {
  const id = h.def.sprite || h.def.id; // a newcomer: their recoloured sheets ('mags~3')
  const X = sx(h.x, cam), Y = oy + Math.round(h.y);
  const pose = heroPose(h, t);
  let variant = opts.crew?.weapon === 'alt' ? 'alt' : 'base';
  // a found weapon in hand hides the hero's own gun (its mask); Swap puts the own gun back up
  const fw = opts.crew?.heavy && opts.crew.hand !== 'own' ? (typeof opts.crew.heavy === 'string' ? opts.crew.heavy : opts.crew.heavy.type) : null;
  if (fw) variant = 'bare';
  const o = { variant, paddles: !fw }; // Patch's paddles go down while a found weapon is in hand (sprites.js)
  // hurt: flicker white instead of vanishing
  if (h.invuln > 0 && !h.dead && h.state !== 'roll' && Math.floor(t * 20) % 2) o.variant = 'white';
  if (h.dead) {
    if (h._deadT0 == null) h._deadT0 = t;
    const k = Math.min(1, (t - h._deadT0) / 0.35);
    o.rot = -(Math.PI / 2) * (k * k);
    o.variant = t - h._deadT0 < 0.1 ? 'white' : 'base';
    drawFrame(id, 'kick', 2, X, Y, h.face, o);
    return;
  }
  h._deadT0 = null;
  const sq = h.squash || 0;
  if (Math.abs(sq) > 0.02) { o.sx = 1 + sq * 0.3; o.sy = 1 - sq * 0.3; }
  if (pose.air) { const st = h.vy < 0 ? -0.12 : 0.06; o.sx = (o.sx || 1) + st; o.sy = (o.sy || 1) - st; }
  if (pose.sy) o.sy = pose.sy;
  if (pose.rot) { o.rot = pose.rot; o.pivotY = pose.pivot ?? 10; }
  if (pose.stomp) { o.sx = (o.sx || 1) * 1.08; o.sy = (o.sy || 1) * 0.92; }
  if (pose.lean) o.rot = pose.lean;
  if (pose.idle) o.breathe = Math.floor(t * 1.6) % 2;
  // a little victory hop (landings, rescues)
  let vy = pose.dy || 0;
  if (h._victoryT != null && t - h._victoryT < 0.9) { const k = (t - h._victoryT) / 0.9; vy = -Math.round(Math.sin(k * Math.PI) * 6); o.sy = 1 + Math.sin(k * Math.PI) * 0.08; }
  // recoil: the body kicks back a pixel
  // the mini-gun's push is a look only: the body shudders while it spins
  const rk = (pose.shooting && h.recoil > 0.5 ? -h.face : 0) + (fw === 'mini-gun' && h.spin > 0.5 ? -h.face * (Math.floor(t * 30) % 2) : 0);
  if (h.state === 'mist') { o.alpha = 0.25 + 0.15 * (Math.floor(t * 20) % 2); o.variant = 'dark'; }
  drawFrame(id, pose.a, pose.f, X + rk, Y + vy, h.face, o);
  if (h.shield > 0 && (h.shield > 0.8 || Math.floor(t * 12) % 2)) { ring(X, Y - 13, 15, PAL.cyan, 1, 1); ring(X, Y - 13, 16, 'rgba(111,211,224,0.35)', 1, 1); }
  if (fw) {
    const hp = handPoint(id, pose.a, pose.f, X + rk, Y + vy, h.face);
    const hf = handPoint(id, pose.a, pose.f, X + rk, Y + vy, h.face, true);
    const def = ARSENAL[fw];
    if (h.swing && h.swing.type === fw) drawSwing(fw, hp, h.face, h.swing.t);
    else drawHeld(fw, hp, hf, h.face, { rot: def?.kind === 'melee' ? -0.55 : 0, rev: fw === 'chainsaw' && h.saw > 0, t, dx: fw === 'mini-gun' && h.spin > 0.5 ? -(Math.floor(t * 40) % 2) : 0 });
  }
  // the Overload's charge is drawn by fx (brackets, crackle, arcs): no ring
}

// A hero posed for menus: 'idle', 'run', 'victory', 'shoot'.
export function drawHeroPose(heroId, pose, x, feetY, face, t, o = {}) {
  if (pose === 'run') return drawFrame(heroId, 'run', frameAt(anim(heroId, 'run'), t), x, feetY, face, o);
  if (pose === 'victory') {
    const k = (t % 1.4) / 1.4;
    const hop = k < 0.4 ? -Math.round(Math.sin((k / 0.4) * Math.PI) * 5) * Math.max(1, Math.round(o.scale || 1)) : 0;
    return drawFrame(heroId, k < 0.4 ? 'shoot' : 'idle', 0, x, feetY + hop, face, { ...o, breathe: Math.floor(t * 1.6) % 2 });
  }
  if (pose === 'shoot') return drawFrame(heroId, 'shoot', Math.floor(t * 8) % 2, x, feetY, face, o);
  return drawFrame(heroId, 'idle', 0, x, feetY, face, { ...o, breathe: Math.floor(t * 1.6 + x) % 2 });
}

const idHash = new Map();
const zh = (id) => { if (!idHash.has(id)) idHash.set(id, hashStr(id)); return idHash.get(id); };
// Issue #10: an ambusher behind its desk. Hidden: nothing. The tell: the top of a
// head twitching just over the desk. Rising: up over it. Clipped at the desk's
// top so it reads as behind it (the desk is drawn before the people).
export function drawAmbusher(a, cam, oy, t, tell = 0.6, rise = 0.3) {
  if (!a || a.state === 'hidden') return;
  const g = ctx2d(), X = sx(a.x, cam), top = oy + ROOM_H - a.top, H = a.type === 'runner' ? 23 : 24;
  const k = a.state === 'rise' ? Math.min(1, a.t / rise) : 0;
  // the tell: only the top 4 px of the head over the desk; the rise: up until it stands on the desk's top
  const feet = top + Math.round((H - 4) * (1 - k));
  const jx = a.state === 'tell' ? (Math.floor(t * 18) % 2 ? 1 : -1) : 0, jy = a.state === 'tell' && Math.floor(t * 9) % 3 === 0 ? 1 : 0;
  g.save(); g.beginPath(); g.rect(X - 40, top - 80, 80, 80); g.clip();
  drawFrame(zombieSprite({ type: a.type, shownType: a.type }), k > 0.5 ? 'attack' : 'idle', 0, X + jx, feet + jy, a.face, {});
  g.restore();
}

// On the extinguisher's foam (issue #23): feet going, body leaning back; then flat on its back with its legs still
// at it, and up again at the end. A crawler, already low, ends up belly up instead.
const LYING = 5; // half a body's thickness: how far a lying one's middle is off the floor
function drawSlipped(z, id, X, Y, f, t, hsh, o) {
  const def = charDef(id), an = def?.animations, low = z.h < 14, legs = an?.walk ? 'walk' : an?.run ? 'run' : 'idle';
  const step = (rate) => (an?.[legs] ? frameAt(anim(id, legs), t * rate + (hsh % 13) / 13) : 0);
  if (z.skid > 0) {
    const back = z.skidDir !== f; // sent backwards: the moonwalk
    drawFrame(id, legs, step(2.6), X, Y - (Math.floor(t * 16) % 2), f, { ...o, rot: low ? 0 : (back ? 0.16 : -0.42) + Math.sin(t * 22 + hsh) * 0.08 });
    return;
  }
  const since = 2.4 - z.down, hop = since < 0.35 ? Math.round(Math.sin(since / 0.35 * Math.PI) * 5) : 0, stir = since > 0.5 && Math.floor(t * 7 + hsh) % 9 === 0 ? 1 : 0;
  if (z.down < 0.35) { const k = 1 - z.down / 0.35; drawFrame(id, 'idle', 0, X + (Math.floor(t * 20) % 2), Y, f, { ...o, sy: 0.45 + 0.55 * k, sx: 1.25 - 0.25 * k }); } // picking itself up
  else if (an?.dead) drawFrame(id, 'dead', 0, X + stir, Y - hop, f, { ...o, rot: hop && since < 0.2 ? (0.2 - since) * 3 : 0 }); // the lying-down picture it already has
  else drawFrame(id, legs, step(since < 0.9 ? 2.2 : 0.7), X + Math.round(f * z.h / 2), Y - LYING - hop, f, { ...o, rot: -Math.PI / 2 });
  // stars go round over it
  const hx = X, hy = Y - 15;
  for (let i = 0; i < 3; i++) {
    const g = t * 8 + i * 2.1, x = Math.round(hx + Math.cos(g) * 6), y = Math.round(hy + Math.sin(g) * 2);
    rect(x, y - 1, 1, 3, PAL.yellow); rect(x - 1, y, 3, 1, PAL.yellow);
  }
}

// Foam that stuck to it: blobs over the body, wherever it lies, dripping off one by one.
function drawFoamed(z, X, Y, t, hsh) {
  const left = (z.foamT || 0) - t;
  if (left <= 0) return;
  const flat = z.down > 0.35, n = Math.min(14, 5 + Math.round(z.w * z.h / 70)), half = flat ? z.h / 2 : z.w / 2 - 1, tall = flat ? 9 : z.h - 3;
  for (let i = 0; i < Math.ceil(n * Math.min(1, left / 3)); i++) {
    const a = Math.imul(hsh + i * 7919, 2654435761) >>> 0, u = (a & 255) / 255, v = ((a >>> 8) & 255) / 255, r = 1 + ((a >>> 16) % 3 ? 1 : 0) + (i % 5 === 0 ? 1 : 0);
    const x = Math.round(X + (u * 2 - 1) * half), y = Math.round(Y - 2 - v * tall);
    rect(x - r + 1, y - r, r * 2 - 1, r * 2, '#b4c6d8'); rect(x - r, y - r + 1, r * 2 + 1, Math.max(1, r * 2 - 2), '#eaf1f7'); rect(x - r + 1, y - r, r * 2 - 1, r, PAL.white);
  }
}

export function drawZombie(z, cam, oy, t) {
  if (z.ceiling) return drawSpecimen(z, cam, oy, t);
  const id = zombieSprite(z);
  const def = charDef(id);
  const X = sx(z.x, cam) + (z.elite === 'rager' && z.aware && Math.floor(t * 20) % 2 ? 1 : 0), Y = oy + Math.round(z.y);
  const f = z.face;
  const hsh = zh(z.id);
  const o = { variant: z.flash > 0 ? 'white' : z.party ? `party${hsh % 4}` : mobVariant(z) };
  const fh = def ? def.frameSize[1] : 32;
  const top = Y - (def ? def.feetRow : 29);
  if (z.asleep) {
    // slumped: squashed down, leaning forward, breathing slowly
    o.sy = 0.78 + (Math.floor(t * 0.8 + (hsh % 7) / 7) % 2) * 0.03; o.rot = 0.22; o.sx = 1.05;
    drawFrame(id, 'idle', 0, X, Y, f, o);
    const zt = (t * 0.8 + (hsh % 97) / 97) % 1;
    const agit = z.wakeT > 1.5;
    text(agit ? 'Z!' : 'z', X + 5 + zt * 5, top + 8 - zt * 8, agit ? PAL.yellow : '#c8d8ff', 'left', PAL.ink);
    if (zt > 0.35) text('Z', X + 10 + zt * 4, top - zt * 7, '#c8d8ff', 'left', PAL.ink);
    return;
  }
  if (z.skid > 0 || z.down > 0) { drawSlipped(z, id, X, Y, f, t, hsh, o); drawFoamed(z, X, Y, t, hsh); return; }
  let a = 'idle', fi = 0;
  const an = def?.animations;
  if (z.stun > 0) { o.rot = Math.sin(t * 14 + hsh) * 0.12; }
  else if ((z.bite > 0 || z.lunge > 0) && an?.attack) { a = 'attack'; fi = z.bite > 0.12 || z.lunge > 0 ? 1 : 0; }
  else if (Math.abs(z.vx) > 3) {
    a = an?.walk ? 'walk' : 'run';
    if (z.type === 'risen') {
      // risen crew run on their hero's 8-frame, 12 fps cycle: its time goes at vx / RUN
      // (as a hero's walkT does) so the feet don't slide at the risen's slower speed
      const lt = z._lt ?? t; z._lt = t;
      z._ph = (z._ph || 0) + Math.max(0, Math.min(0.1, t - lt)) * Math.abs(z.vx) / RUN;
      fi = frameAt(anim(id, a), z._ph + (hsh % 13) / 13);
    } else {
      const speedK = Math.min(2.2, Math.abs(z.vx) / 25);
      fi = frameAt(anim(id, a), t * speedK + (hsh % 13) / 13);
    }
  } else { o.breathe = Math.floor(t * 1.2 + (hsh % 5) / 5) % 2; }
  if (z.knock > 0 && !z.boss) o.rot = (o.rot || 0) - 0.15;
  const mp = z.mob ? mobAnim(z, t, def) : null;
  if (mp) { a = mp.a; fi = mp.fi; o.breathe = 0; if (z.boss || z.type === 'mascot') o.rot = 0; }
  if (z.boss && z.stun > 0) o.rot = 0;
  const look = zombieLook(z, t);
  if (look?.stiff) { a = 'idle'; fi = 0; o.breathe = 0; o.rot = 0; }
  if (look?.rot) { o.rot = (o.rot || 0) + look.rot; }
  drawFrame(id, a, fi, X, Y - (look?.hop || 0), f, o);
  zombieOverlay(z, X, Y, t);
  drawFoamed(z, X, Y, t, hsh);
  if (z.elite || z.type === 'riot') mobOverlay(z, X, Y, t);
  if (z.alert > 0) {
    const pop = z.alert > 0.5 ? 3 : 2;
    text('!', X, top - 8 - (pop === 3 ? 2 : 0), PAL.yellow, 'center', PAL.red, pop);
  }
  if (z.stun > 0) for (let k = 0; k < 3; k++) {
    const ang = t * 8 + k * 2.1;
    const sx2 = Math.round(X + Math.cos(ang) * 7), sy2 = Math.round(top + 2 + Math.sin(ang) * 2);
    rect(sx2, sy2 - 1, 1, 3, PAL.yellow); rect(sx2 - 1, sy2, 3, 1, PAL.yellow);
  }
  if (!z.aware && z.notice > 0) text('?', X, top - 6, PAL.grey, 'center');
  void fh;
}

// Debug: every sign on a floor, where it ends up, and any prop it still overlaps.
export function auditSigns(fd) {
  const out = [];
  const chk = (s, room, p) => { const r = fd.rooms[room]; const b = { x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y, y1: p.y + p.h }; const ov = propBoxes(fd, r).filter((a) => over(a, b) > 0); out.push({ s, room, tpl: r.tpl, x: Math.round(p.x), y: p.y, overlaps: ov.length }); };
  for (const r of fd.rooms) for (const f of r.features) {
    const L = f.t === 'stairsUp' || f.t === 'stairsDown' ? [f.t === 'stairsDown' ? '↓ DOWN' : f.roof ? '↑ ROOF' : '↑ UP', ROOM_H - 62] : f.t === 'exit' ? ['EXIT', ROOM_H - 64] : f.t === 'shaft' && f.drop ? ['SHAFT', ROOM_H - 53] : f.t === 'balcony' ? ['↓ CONCOURSE', ROOM_H - 30] : null;
    if (L) { const w = textWidth(L[0]) + 6; chk(L[0], r.i, signSpot(fd, r.i, `${L[0]}@${f.x}`, f.x, L[1] - 2, w, 9, 3)); }
    if (f.t === 'escTop' || f.t === 'escBottom') { const top = f.t === 'escTop', s = top ? '↓ ESCALATOR' : '↑ ESCALATOR', w = textWidth(s) + 6; chk(s, r.i, signSpot(fd, r.i, `esc${f.t}@${f.x}`, f.x + (r.flip ? 30 : -30), ROOM_H - (top ? 40 : 70) - 2, w, 9, 3)); }
  }
  for (const s of fd.signs) { const ls = s.text.split('\n'); const w = Math.max(...ls.map((l) => textWidth(l))) + 8; chk(s.text, s.room, signSpot(fd, s.room, `t:${s.text}@${s.x}`, s.x, s.y - 6, w, 14 + (ls.length - 1) * 10)); }
  return out;
}

// A scorch's soot, worked out once per mark from its spot (a hash, look only:
// no game stream is touched): [dx, dy, shade 0 dark .. 2 light] pixels.
const SOOT = ['rgba(12,8,10,0.72)', 'rgba(12,8,10,0.55)', 'rgba(12,8,10,0.36)'];
const SCORCH = new Map();
function scorchPattern(x, big) {
  const key = `${x}:${big}`;
  let p = SCORCH.get(key);
  if (p) return p;
  let st = (Math.imul(x | 0, 2654435761) ^ Math.round(big * 977)) >>> 0;
  const rnd = () => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return st / 4294967296; };
  const w = Math.round(18 * big), seen = new Set();
  p = [];
  const put = (dx, dy, k) => { const id = `${dx},${dy}`; if (dy < 0 || seen.has(id)) return; seen.add(id); p.push([dx, dy, k]); };
  // the floor band: ragged, thickest under the blast, broken at the ends
  for (let dx = -w - 5; dx <= w + 5; dx++) {
    const e = Math.abs(dx) / (w + 5);
    if (e > 0.75 && rnd() < (e - 0.75) * 3) continue;
    const hgt = 1 + Math.floor((1 - e) * 3 * big * rnd());
    for (let dy = 0; dy < hgt; dy++) put(dx, dy, dy === 0 ? 0 : rnd() < 0.5 ? 1 : 2);
  }
  // streaks up the wall: thin tongues of uneven height leaning out from the middle
  const n = Math.max(3, Math.round((4 + rnd() * 4) * big));
  for (let i = 0; i < n; i++) {
    const bx = Math.round((rnd() * 2 - 1) * w * 0.9);
    const len = Math.round((5 + rnd() * 16) * big * (1 - 0.45 * Math.abs(bx) / Math.max(1, w)));
    const lean = (bx / Math.max(1, w)) * (0.2 + rnd() * 0.5), wid = rnd() < 0.35 ? 2 : 1;
    for (let dy = 1; dy < len; dy++) {
      const f = dy / len;
      if (rnd() < f * 0.6) continue; // breaks up toward the tip
      const xx = Math.round(bx + lean * dy) + (rnd() < 0.15 ? (rnd() < 0.5 ? -1 : 1) : 0);
      for (let q = 0; q < wid; q++) put(xx + q, dy, f < 0.35 ? 0 : f < 0.7 ? 1 : 2);
    }
  }
  // soot specks thrown about
  for (let i = 0; i < Math.round(12 * big); i++) put(Math.round((rnd() * 2 - 1) * (w + 8)), Math.round(rnd() * rnd() * 22 * big), 2);
  SCORCH.set(key, p);
  return p;
}

// the sheet variant for a zone variant and/or an elite (sprites.js mobSheet)
function mobVariant(z) {
  const p = [];
  if (z.variant) p.push(`v:${z.variant}`);
  if (z.elite && z.elite !== 'burning') p.push(`e:${z.elite}`);
  return p.length ? p.join('|') : 'base';
}
