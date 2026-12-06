// convoyart.js: how the getaway looks on a floor, the HUD and the map: vehicle
// parts on their cool blue-white pillar of light with a spanner mark, the
// reception radio on its milk crate, the parcel hatch beside the elevator, the
// vehicle-ready plate, the spanner icon.
//
// Art hooks (the sprites arrive after this milestone): a part draws the env
// manifest item 'getaway/part-<tag>' ('getaway/part-keys', '-fuse', '-belt',
// '-fuel', '-tape', '-battery', '-plugs', '-wheel', '-diesel': the files in
// assets/items/getaway/, anchored at the bottom middle) when there is one, the
// radio 'getaway/radio'; until then each is a code-drawn placeholder in its
// vehicle's colour.
import { rect, frame, text, textWidth, img, ctx2d, PAL, view } from './render.js';
import { item } from './assets.js';
import { ROOM_H } from './consts.js';
import { PARTS, VEHICLES } from './convoy.js';

export const PART_COL = '#9ae8ff'; // parts are cool where weapons are warm
// the spanner: a 5 x 7 mark (map, HUD, over a part), its top-left at (x, y)
const SPANNER = ['##.##', '#...#', '#####', '.###.', '..#..', '..#..', '..#..'];
export function spanner(x, y, s = 1, col = PART_COL) {
  SPANNER.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(Math.round(x) + i * s, Math.round(y) + j * s, s, s, col); });
  return 5 * s;
}

// placeholder shapes, one per kind of part: '#' the vehicle's colour, 'o' dark, '*' bright
const SHAPES = {
  Keys: ['.##.....', '#..#....', '#..#####', '.##..#.#', '........'],
  Fuse: ['.######.', '##*oo*##', '##*oo*##', '.######.'],
  Belt: ['.######.', '#o....o#', '#......#', '#o....o#', '.######.'],
  Fuel: ['.##.....', '.#####*.', '########', '#o####o#', '########', '########'],
  Diesel: ['.##.....', '.#####*.', '########', '#o####o#', '########', '########'],
  Tape: ['########', '#o*##*o#', '#o*##*o#', '########', '.#....#.'],
  Battery: ['.*....*.', '########', '#o####o#', '########', '########'],
  Plugs: ['*.*.*.*.', '#.#.#.#.', '########', '#oooooo#', '########'],
  Wheel: ['..####..', '.##oo##.', '##o**o##', '##o**o##', '.##oo##.', '..####..'],
};
const SHAPE_COL = { Fuel: '#7bd84a', Diesel: '#ffd23f' }; // a green fuel can, a yellow diesel can
// One part's picture standing on (X, Y) (bottom middle). Returns its height.
export function drawPart(type, X, Y, s = 1) {
  const def = PARTS[type];
  const art = item(`getaway/part-${String(def?.tag).toLowerCase()}`);
  if (art?.img) { img(art.img, Math.round(X - (art.anchor ? art.anchor[0] : art.size[0] / 2)), Math.round(Y - (art.anchor ? art.anchor[1] : art.size[1]))); return art.size[1]; }
  const a = SHAPES[def?.tag] || SHAPES.Fuse, col = SHAPE_COL[def?.tag] || VEHICLES[def?.vehicle]?.colour || PAL.white;
  const w = a[0].length, h = a.length, x0 = Math.round(X - (w * s) / 2), y0 = Math.round(Y - h * s);
  rect(x0 - 1, y0 - 1, w * s + 2, h * s + 2, 'rgba(5,7,12,0.55)');
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = a[j][i];
    if (c !== '.') rect(x0 + i * s, y0 + j * s, s, s, c === 'o' ? '#141018' : c === '*' ? '#ffffff' : col);
  }
  return h * s;
}

// Everything of the convoy on the live floor, drawn last in the room.
export function drawFloorConvoy(f, cam, oy, t) {
  if (!f.parts) return;
  const F = ROOM_H, W = view.W;
  const sx = (x) => Math.round(x - cam.x);
  const lit = (x) => { const r = f.rooms[f.roomAt(x)]; return !!r && r.fade > 0.02; };
  const vis = (x) => { const X = x - cam.x; return X > -40 && X < W + 40; };
  const g = ctx2d();
  // the parcel hatch: a small steel hatch beside the elevator door; its flap opens and its light blinks when parts go down
  const hh = f.hatch;
  if (hh && vis(hh.x) && lit(hh.x)) {
    const X = sx(hh.x), y = oy + F - 34, open = hh.t > 0;
    rect(X - 7, y - 1, 14, 16, '#1b2238'); rect(X - 6, y, 12, 14, '#5a6070'); frame(X - 6, y, 12, 14, '#8a8f9c');
    if (open) { rect(X - 5, y + 1, 10, 9, '#05070c'); rect(X - 5, y + 10, 10, 3, '#b8c0d0'); } // the flap down, the chute dark
    else { rect(X - 5, y + 1, 10, 12, '#6e7686'); rect(X - 2, y + 9, 4, 1, '#2a3040'); }
    rect(X - 4, y + 2, 8, 1, 'rgba(255,255,255,0.25)');
    const on = open ? Math.floor(t * 8) % 2 === 0 : false;
    rect(X - 1, y - 5, 3, 3, on ? '#7bd84a' : '#24402a'); if (on) { g.globalAlpha = 0.35; rect(X - 3, y - 7, 7, 7, '#7bd84a'); g.globalAlpha = 1; }
    spanner(X - 2, y + 17, 1, open ? PART_COL : '#4a6a7a');
  }
  // reception radios: a transistor radio on a milk crate, a blinking cyan light, wave arcs
  for (const q of f.radios) {
    if (!vis(q.x) || !lit(q.x)) continue;
    const X = sx(q.x), y = oy + F;
    const art = item('getaway/radio');
    // where its light and its aerial tip are (the code-drawn light and wave arcs sit on them)
    let lx = X - 5, ly = y - 19, tx = X + 6, ty = y - 27;
    if (art?.img) {
      const ax = art.anchor ? art.anchor[0] : art.size[0] / 2, ay = art.anchor ? art.anchor[1] : art.size[1];
      img(art.img, Math.round(X - ax), Math.round(y - ay));
      if (art.light) { lx = Math.round(X - ax) + art.light[0]; ly = Math.round(y - ay) + art.light[1]; }
      if (art.aerialTip) { tx = Math.round(X - ax) + art.aerialTip[0]; ty = Math.round(y - ay) + art.aerialTip[1]; }
    } else {
      rect(X - 7, y - 9, 14, 9, '#2a5a8a'); frame(X - 7, y - 9, 14, 9, '#16324e'); for (let i = -5; i <= 3; i += 4) rect(X + i, y - 7, 2, 5, '#16324e'); // the crate
      rect(X - 6, y - 17, 12, 8, '#b84a3a'); rect(X - 5, y - 16, 5, 6, '#3a2a2a'); rect(X + 1, y - 15, 4, 1, '#f4efe6'); rect(X + 2, y - 12, 2, 2, '#f4efe6'); // the radio
      for (let i = 0; i < 9; i++) rect(X + 4 + Math.floor(i / 3), y - 18 - i, 1, 1, '#b8c0d0'); // a long bent aerial
    }
    if (q.used) { rect(lx, ly, 1, 1, '#24323a'); continue; }
    if (Math.floor(t * 2 + q.x) % 2) { rect(lx, ly, 1, 1, PAL.cyan); g.globalAlpha = 0.35; rect(lx - 1, ly - 1, 3, 3, PAL.cyan); g.globalAlpha = 1; } else rect(lx, ly, 1, 1, '#1e4a54');
    // radio waves off the aerial's tip
    const k = (t * 0.9 + q.x * 0.01) % 1;
    g.globalAlpha = 0.75 * (1 - k);
    for (const r of [4 + k * 7, 8 + k * 7]) for (let a = -1.1; a <= 1.1; a += 0.2) { rect(tx + Math.round(Math.sin(a) * r), ty - Math.round(Math.cos(a) * r) + 1, 1, 1, PAL.cyan); }
    g.globalAlpha = 1;
  }
  // a risen body carrying parts: a small spanner over it (as on the map), so the player can tell which body has them
  for (const z of f.zombies || []) {
    if (!z.risenOf || !(z.risenOf.parts || []).length || z.vent !== null || !vis(z.x) || !lit(z.x)) continue;
    // (higher when the hero is close: the Use prompt's box sits over their head there)
    const close = Math.abs(z.x - f.hero.x) < 90;
    const X = sx(z.x), y = oy + Math.round(z.y - z.h) - (close ? 40 : 12) + Math.round(Math.sin(t * 4 + z.x) * 1.2);
    rect(X - 4, y - 1, 9, 9, 'rgba(8,10,18,0.7)'); spanner(X - 2, y, 1, Math.floor(t * 3) % 3 === 0 ? PAL.white : PART_COL);
  }
  // parts: a cool blue-white pillar of light, the part bobbing in it, a small spanner over it
  for (const p of f.parts) {
    if (!vis(p.x) || !lit(p.x)) continue;
    const X = sx(p.x), pu = 0.5 + 0.5 * Math.sin(t * 4 + p.x), bob = Math.round(1 + 1.5 * Math.sin(t * 3 + p.x));
    g.save();
    const grad = g.createLinearGradient(0, oy + F - 56, 0, oy + F);
    grad.addColorStop(0, 'rgba(170,232,255,0)'); grad.addColorStop(1, 'rgba(170,232,255,1)');
    g.globalAlpha = 0.3 + 0.2 * pu; g.fillStyle = grad; g.fillRect(X - 9, oy + F - 56, 18, 56);
    g.globalAlpha = 0.5 + 0.3 * pu; g.fillRect(X - 3, oy + F - 40, 6, 40);
    g.globalAlpha = 0.7 + 0.3 * pu; g.fillStyle = PART_COL; g.fillRect(X - 11, oy + F - 2, 22, 2);
    g.restore();
    const h2 = drawPart(p.type, X, oy + F - 3 - bob);
    spanner(X - 2, oy + F - h2 - 15 - bob, 1, Math.floor(t * 3 + p.x) % 3 === 0 ? PAL.white : PART_COL);
  }
}

// The vehicle-ready plate ("AMBULANCE READY: +6 SEATS"), centred on cx at y. k: 0..1 of its life.
export function drawReadyPlate(p, cx, y, textWidth) {
  const g = ctx2d(), col = VEHICLES[p.vehicle]?.colour || PAL.white;
  const a = Math.min(1, p.t / 0.15, (p.life - p.t) / 0.4);
  const w = textWidth(p.text, 2, true) + 24, h = 30, x = Math.round(cx - w / 2);
  g.save(); g.globalAlpha = Math.max(0, a);
  rect(x, y, w, h, 'rgba(10,13,22,0.92)'); frame(x, y, w, h, col); rect(x + 1, y + 1, w - 2, 2, col);
  text(p.text, cx, y + 7, PAL.white, 'center', PAL.ink, 2, true);
  text(p.sub, cx, y + 21, PAL.green, 'center', PAL.ink, 1);
  g.restore();
}

// Issue #16: the stow card. A part goes down the hatch: for a moment, top right
// (clear of the hero, the toasts, her strip and the READY plate), the vehicle it
// belongs to, small, with a slot per part, the new one filling in. c: { v (a
// vehicleStatus entry, after the stow), fresh (the ids just stowed), t, life }.
export function drawStowCard(c, x, y, w = 100) {
  const g = ctx2d(), v = c.v, V = VEHICLES[v.id] || {}, col = V.colour || PAL.white;
  const a = Math.max(0, Math.min(1, c.t / 0.2, (c.life - c.t) / 0.4)), h = 50;
  // the same full name as the READY plate at every size: the card grows (toward the screen's middle) to fit it
  const need = textWidth((V.name || v.id).toUpperCase()) + textWidth(`${v.have}/${v.need}`) + 14;
  if (need > w) { if (x + w / 2 > view.W / 2) x -= need - w; w = need; }
  g.save(); g.globalAlpha = a;
  rect(x, y, w, h, 'rgba(10,13,22,0.9)'); frame(x, y, w, h, col); rect(x + 1, y + 1, w - 2, 1, col);
  text((V.name || v.id).toUpperCase(), x + 4, y + 4, PAL.white);
  text(`${v.have}/${v.need}`, x + w - 4, y + 4, v.done ? PAL.green : PAL.yellow, 'right');
  // the vehicle, small, greyed until it's whole
  const it = item(V.art);
  if (it?.img) {
    const s = Math.min(0.34, 44 / it.size[0]), vw = Math.round(it.size[0] * s), vh = Math.round(it.size[1] * s);
    g.imageSmoothingEnabled = true;
    if (!v.done) g.filter = 'grayscale(0.85) brightness(0.8)';
    g.drawImage(it.img, x + 4, y + h - 5 - vh, vw, vh);
    g.filter = 'none'; g.imageSmoothingEnabled = false;
  }
  // a slot per part: banked ones full, the new one filling in (and a flash), the rest empty
  const n = v.ids.length, sw = 7, gap = 3, sx = x + w - 4 - n * (sw + gap) + gap, sy = y + h - 15;
  v.ids.forEach((id, i) => {
    const px = sx + i * (sw + gap), isNew = c.fresh.has(id);
    const banked = c.banked ? c.banked.has(id) : i < v.have;
    frame(px, sy, sw, 9, '#8a8f9c');
    if (isNew) { const k = Math.min(1, Math.max(0, (c.t - 0.25) / 0.6)), fh = Math.round(7 * k); rect(px + 1, sy + 8 - fh, sw - 2, fh, PART_COL); if (k >= 1 && c.t < 1.2 && Math.floor(c.t * 10) % 2) frame(px - 1, sy - 1, sw + 2, 11, PAL.white); }
    else if (banked) rect(px + 1, sy + 1, sw - 2, 7, PAL.green);
  });
  spanner(sx - 8, sy + 4, 1, PART_COL);
  g.restore();
}
