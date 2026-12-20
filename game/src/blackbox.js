// blackbox.js: what the black box records at each sensor level, the
// Overload upgrades, and the map extras the better sensors show.
// The record functions are DOM-free (they write into the tower's map and
// floor deltas); drawMapExtras draws with render.js primitives.
//
//   Mk I   rooms seen and listens, plus the death mark (floor.js does these)
//   Mk II  also the rooms next to them, through the walls (layout, enemies)
//   Mk III the whole floor's layout, once you step on it
//   Mk IV  hidden rooms and vents on any floor you visit
//   Mk V   what's behind locked doors, and which rooms hold a trapped survivor
import { FLOOR_W } from './consts.js';
import { rect, frame, text, PAL } from './render.js';
import { icon, COL, ICON_KINDS } from './mapicons.js';
import { ducts } from './graph.js';

export const blackbox = {
  level: 1,          // sensor Mk I..V
  overload: 0,       // 0 none, 1 Bigger Bang, 2 + Deep Pulse, 3 + Dead Man's Switch
  setLevel(n) { this.level = Math.max(1, Math.min(5, n | 0)); return this.level; },
  setOverload(n) { this.overload = Math.max(0, Math.min(3, n | 0)); return this.overload; },
  overloadR() { return this.overload >= 1 ? 96 : 64; },
  deepPulse() { return this.overload >= 2; },
  deadMans() { return this.overload >= 3; },
};

// module-level setters (the Workshop hooks call these by name)
export const setLevel = (n) => blackbox.setLevel(n);
export const setOverload = (n) => blackbox.setOverload(n);
export const setOverloadLevel = setOverload;

// The map's runtime record of a floor (tower.mapOf): seen (full contents),
// known (layout only), peek (enemies through walls), intel flags.
export function ensure(m, d) {
  if (!m.known) m.known = new Set(bits(d?.known));
  if (!m.peek) m.peek = new Set(bits(d?.peek));
  if (!m.intel) m.intel = { vents: false, locked: false, survivors: false, ...(d?.intel || {}) };
  return m;
}
export function bits(b) {
  if (Array.isArray(b)) return b;
  const out = [];
  for (let i = 0; i < 16; i++) if ((b || 0) & (1 << i)) out.push(i);
  return out;
}
export const toBits = (set) => [...set].reduce((a, i) => a | (1 << i), 0);

// A room was seen (lit) on a live floor.
export function onSeen(m, fd, i) {
  ensure(m);
  m.known.add(i);
  if (blackbox.level >= 2) for (const j of [i - 1, i + 1]) if (fd.rooms[j] && !m.seen.has(j) && (!fd.rooms[j].hidden || blackbox.level >= 4)) { m.known.add(j); m.peek.add(j); }
}
// A survivor stepped onto a floor.
export function onVisit(m, fd) {
  ensure(m);
  if (blackbox.level >= 3) for (const r of fd.rooms) if (!r.hidden || blackbox.level >= 4) m.known.add(r.i);
  if (blackbox.level >= 4) m.intel.vents = true;
  if (blackbox.level >= 5) { m.intel.locked = true; m.intel.survivors = true; }
}
// Cameras: the next floors' layouts and contents.
export function revealAll(m, fd) { ensure(m); for (const r of fd.rooms) { if (r.hidden) continue; m.seen.add(r.i); m.known.add(r.i); } }
// Blueprints: the zone's vents, hidden rooms and locked rooms' contents.
export function revealPlans(m, fd) { ensure(m); for (const r of fd.rooms) m.known.add(r.i); m.intel.vents = true; m.intel.locked = true; }

// Is a floor clear on the map? Every room seen, no known living enemy.
export function mapClear(T, n) {
  const fd = T.fd(n), m = T.map[n], d = T.floors[n];
  if (!fd || !m || m.seen.size < fd.rooms.length) return false;
  const dead = new Set(d ? d.dead : []);
  if (fd.zombies.some((z) => !dead.has(z.id))) return false;
  if (d && d.risen.some((r) => !r.dead && r.seen)) return false;
  if (d && d.drift.some((r) => !r.dead && (r.seen || r.src === 'tank'))) return false;
  return true;
}

// ---------------------------------------------------------------- the map
// Called by map.js's drawFloorStrip after the rooms: what the better sensors
// and the cameras/blueprints added, plus keys, weapons and survivors.
export function drawMapExtras(T, n, x, y, w, h, opts = {}) {
  const fd = T.fd(n);
  if (!fd) return;
  const m = T.map[n];
  if (!m) return;
  ensure(m, T.floors[n]);
  const d = T.floors[n];
  const k = w / FLOOR_W;
  const small = !!opts.small, s = small ? 1 : opts.s || 1;
  const live = T.liveFloor && T.liveFloor.n === n ? T.liveFloor : null;
  for (const r of fd.rooms) {
    if (m.seen.has(r.i)) continue;
    const rx = x + r.x0 * k, rw = r.w * k;
    if (m.known.has(r.i)) { rect(rx + 0.5, y + 1, rw - 1, h - 2, 'rgba(90,100,130,0.35)'); frame(rx, y, rw, h, '#4a5472'); }
    // a hidden room the box knows of: a dashed gold outline and a "?"
    if (r.hidden && m.known.has(r.i)) { for (let xx = 0; xx < rw; xx += 3) { rect(rx + xx, y, 1, 1, PAL.yellow); rect(rx + xx, y + h - 1, 1, 1, PAL.yellow); } if (!small) text('?', rx + rw / 2, y + h / 2 - 2.5 * s, PAL.yellow, 'center', PAL.ink, s, false); }
    // Mk V: what's behind locked doors; trapped survivors
    if (m.intel.locked && r.door === 'vault') rect(rx + rw / 2 - 2, y + 2, 4, h - 4, '#c070ff');
    if (m.intel.survivors && fd.survivors.some((v) => v.room === r.i && !(d && d.rescued.includes(v.id)))) { if (small) text('+', rx + rw / 2, y + 2, PAL.green, 'center'); else icon('survivor', rx + rw / 2, y + h - 1, s, COL.survivor); }
  }
  // vents (Mk IV, blueprints) as a thin line along the top
  if (m.intel.vents) for (const v of ducts(fd).runs) rect(x + v.x0 * k, y + 1, (v.x1 - v.x0) * k, s, COL.vent);
  // Mk II: enemies next to seen rooms, through the walls
  const dead = new Set(d ? d.dead : []);
  const zs = live ? live.zombies.filter((z) => !z.horde && !z.wave) : fd.zombies.filter((z) => !dead.has(z.id));
  for (const z of zs) {
    const ri = fd.rooms.findIndex((r) => z.x >= r.x0 && z.x < r.x1);
    if (m.seen.has(ri) || !m.peek.has(ri)) continue;
    if (small) rect(x + z.x * k - 1, y + h - 6, 2, 3, 'rgba(168,34,44,0.7)');
    else { const kd = z.shownType || z.type; icon(ICON_KINDS.has(kd) ? kd : 'shambler', x + z.x * k, y + h - 1, s, COL.peek); }
  }
  // keys, weapons and survivors in seen rooms
  const taken = new Set(d ? d.loot : []);
  const items = [...fd.items.filter((q) => !taken.has(q.id)), ...(d ? d.items.filter((q) => q.kind !== 'part') : [])];
  for (const it of items) if (m.seen.has(it.room ?? it.roomId)) { if (small) rect(x + it.x * k - 1, y + h / 2 - 2, 3, 3, it.kind === 'key' ? PAL.yellow : PAL.orange); else icon(it.kind === 'key' ? 'key' : 'heavy', x + it.x * k, y + h - 1, s, it.kind === 'key' ? COL.key : COL.heavy); }
  for (const v of fd.survivors) if (m.seen.has(v.room) && !(d && d.rescued.includes(v.id))) { if (small) text('+', x + v.x * k, y + 2, PAL.green, 'center'); else icon('survivor', x + v.x * k, y + h - 1, s, COL.survivor); }
}
// The getaway: vehicle parts, from the saved knowledge level and nothing else
// (so a part shows on a floor nobody has walked yet). Level 2: the room's
// outline with a spanner and "?"; 3: the spanner at its spot; on a risen body:
// beside it. Level 1 is a spanner by the floor number (map.js).
export function drawMapParts(T, n, x, y, w, h, opts = {}) {
  const fd = T.fd(n), list = fd && T.partsOnMap ? T.partsOnMap(n) : [];
  if (!list.length) return;
  const k = w / FLOOR_W, small = !!opts.small, s = small ? 1 : opts.s || 1;
  for (const p of list) {
    const r = fd.rooms[p.room];
    // level 2 (its room, not its spot): at the room's left edge, clear of whatever else the room shows
    const px = p.level >= 3 || !r ? x + p.x * k : x + r.x0 * k + 3 * s + 1;
    if (p.level < 3 && r) { const on = !(opts.flash && opts.flash.has(`${n}:${r.i}`)) || Math.floor((opts.t || 0) * 4) % 2; if (on) frame(x + r.x0 * k, y, r.w * k, h, COL.part); }
    if (small) { rect(px - 2, y, 5, 5, PAL.ink); rect(px - 1, y + 1, 3, 3, COL.part); continue; }
    // a dark outline, so the spanner reads on any room (the yellow of a flashing room, the "you" bar)
    const mark = (ix, iy) => { for (const [dx, dy] of [[-s, 0], [s, 0], [0, -s], [0, s]]) icon('part', ix + dx, iy + dy, s, PAL.ink); icon('part', ix, iy, s, COL.part); };
    if (p.at === 'risen') { mark(px + 4 * s, y + h - 1 - 5 * s); continue; }
    mark(px, y + h - 1);
    if (p.level < 3) text('?', px + 3 * s, y + h - 1 - 6 * s, COL.part, 'left', PAL.ink, s, false);
  }
}

// A reception radio's tips (issue #22), until their room is seen: the room's outline
// (flashing the first time the map opens after it) with the thing's icon and a "?" at
// its left edge, like a part known by its room. A hidden room is outlined in dashes.
const TIP_ICON = { survivor: ['survivor', COL.survivor], key: ['key', COL.key], weapon: ['heavy', COL.heavy], hidden: [null, PAL.yellow] };
export function drawMapTips(T, n, x, y, w, h, opts = {}) {
  const fd = T.fd(n), list = fd && T.tipsOnMap ? T.tipsOnMap(n) : [];
  const k = w / FLOOR_W, small = !!opts.small, s = small ? 1 : opts.s || 1, put = {};
  for (const q of list) {
    const r = fd.rooms[q.room], [ic, col] = TIP_ICON[q.what], i = (put[r.i] = (put[r.i] ?? -1) + 1);
    const rx = x + r.x0 * k, rw = r.w * k;
    if (!(opts.flash && opts.flash.has(`${n}:${r.i}`)) || Math.floor((opts.t || 0) * 4) % 2) {
      if (r.hidden) for (let xx = 0; xx < rw; xx += 3) { rect(rx + xx, y, 1, 1, col); rect(rx + xx, y + h - 1, 1, 1, col); }
      else frame(rx, y, rw, h, col);
    }
    const px = rx + (3 + 9 * i) * s + 1;
    if (small) { rect(rx + 1 + 5 * i, y, 5, 5, PAL.ink); rect(rx + 2 + 5 * i, y + 1, 3, 3, col); continue; }
    if (ic) icon(ic, px, y + h - 1, s, col);
    text('?', px + (ic ? 3 * s : 0), y + h - 1 - 6 * s, col, 'left', PAL.ink, s, false);
  }
}
