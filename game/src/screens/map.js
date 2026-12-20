// screens/map.js: the tower map (the black box's memory). Pauses the game.
// Also draws the small map on the Roof monitor and the first-death tip.
import { text, rect, frame, PAL, view, ZONE_THEME, textWidth } from '../render.js';
import { input } from '../input.js';
import { FLOOR_W } from '../consts.js';
import { Menu, buttonsShown, drawPanel, pointer, hit, button, promptLine, touchUI, PressGate } from '../ui.js';
import { audio } from '../audio.js';
import { TAP } from '../ui.js';
import { bg } from '../assets.js';
import { img } from '../render.js';
import { zkind } from '../floor.js';
import { icon, spread, COL, ICON_KINDS, iconSize } from '../mapicons.js';
import { mapMark } from '../mobsart.js';
import { drumX } from '../mobs.js';
import { blackbox } from '../blackbox.js';
import { ductOver } from '../graph.js';
import { respawnsActive, floorExempt } from '../respawn.js';
import { vehicleStatus, whereIs, levelOf } from '../convoy.js';

// Radio intel on a re-walked floor: the respawned crowd in rooms nobody has
// looked into again this life, by room ([{ type, asleep }]), and what a listen
// learned (the awake count). Rooms looked into show their zombies as usual.
export function radioIntel(app, n) {
  const T = app.tower, d = T.floors[n], rs = d && d.respawn;
  const out = { rooms: new Map(), heard: {}, any: false };
  if (!rs || !rs.on || !rs.rooms || !rs.rooms.length) return out;
  const live = app.play && app.play.floor && app.play.floor.n === n ? app.play.floor : null;
  const lit = new Set(rs.lit || []);
  let list;
  if (live) list = live.zombies.filter((z) => z.rsOf).map((z) => ({ type: z.shownType || z.type, asleep: z.asleep, room: live.roomAt(z.x) }));
  else {
    const dead = new Set(rs.dead), woke = new Set(rs.woken);
    list = T.crowdOf(n).filter((q) => !dead.has(q.id)).map((q) => ({ type: q.type, asleep: q.asleep && !woke.has(q.id), room: rs.moved[q.id] ? rs.moved[q.id][0] : q.room }));
  }
  for (const q of list) {
    if (lit.has(q.room)) continue;
    if (!out.rooms.has(q.room)) out.rooms.set(q.room, []);
    out.rooms.get(q.room).push(q);
    out.any = true;
  }
  out.heard = rs.life === T.lifeNo ? rs.heard || {} : {};
  return out;
}
// "2 shambler, 1 runner ?" (or "... 1 awake" once heard)
export function intelText(list, heard) {
  const c = {};
  for (const q of list) c[q.type] = (c[q.type] || 0) + 1;
  const s = Object.entries(c).map(([k, v]) => `${v} ${k}`).join(', ');
  return heard != null ? `${s}: ${heard} awake` : `${s} ?`;
}
// the black box's extra map drawing (milestone 3), loaded when it exists
let bbox = null;
export const blackboxReady = import('../blackbox.js').then((m) => { bbox = m; }, () => {});

// What the map shows on floor n: rooms seen, the tower's zombies where they
// are now (live on the current floor), drums, loot, listens, death crosses.
export function floorView(app, n) {
  const T = app.tower, fd = T.fd(n);
  const m = T.map[n];
  const d = T.floors[n];
  const live = app.play && app.play.floor && app.play.floor.n === n ? app.play.floor : null;
  const seen = m ? m.seen : new Set();
  let zombies, drums, loot;
  if (live) {
    const lit = new Set(d?.respawn?.lit || []);
    zombies = live.zombies.filter((z) => !z.horde && !(z.rsOf && !lit.has(live.roomAt(z.x)))).map((z) => ({ x: z.x, asleep: z.asleep, type: z.type, risen: !!z.risenOf, elite: z.elite || null, boss: !!z.boss }));
    drums = live.drums.map((q) => q.x); loot = live.loot.map((l) => ({ x: l.x, k: l.kind }));
  } else {
    const dead = new Set(d ? d.dead : []), woken = new Set(d ? d.woken : []), moved = d ? d.moved : {};
    zombies = fd.zombies.filter((z) => !dead.has(z.id)).map((z) => ({ x: moved[z.id] ? moved[z.id][1] : z.x, asleep: z.asleep && !woken.has(z.id), type: zkind(z.type), elite: z.elite || null }));
    if (fd.boss && !(d && d.boss && d.boss.dead)) zombies.push({ x: fd.boss.x, asleep: false, type: fd.boss.type, boss: true });
    for (const r of d ? d.risen : []) if (!r.dead) zombies.push({ x: r.x, asleep: false, type: 'risen', risen: true });
    // the respawned crowd in rooms looked into again this life, where it was last seen
    const rs = d && d.respawn;
    if (rs && rs.on && rs.rooms?.length) {
      const rdead = new Set(rs.dead), rwoke = new Set(rs.woken), lit = new Set(rs.lit || []);
      for (const q of T.crowdOf(n)) { if (rdead.has(q.id)) continue; const x = rs.moved[q.id] ? rs.moved[q.id][1] : q.x; const ri = fd.rooms.findIndex((r) => x >= r.x0 && x < r.x1); if (lit.has(ri)) zombies.push({ x, asleep: q.asleep && !rwoke.has(q.id), type: zkind(q.type), elite: q.elite || null }); }
    }
    const blown = new Set(d ? d.drums || [] : []), taken = new Set(d ? d.loot : []);
    drums = fd.drums.filter((q) => !blown.has(q.id)).map((q) => drumX(fd, q));
    loot = fd.loot.filter((l) => !taken.has(l.id)).map((l) => ({ x: l.x, k: l.kind }));
  }
  const roomOf = (x) => fd.rooms.findIndex((r) => x >= r.x0 && x < r.x1);
  const inSeen = (x) => seen.has(roomOf(x));
  const intel = radioIntel(app, n);
  // with respawns in play a cleared floor below the deepest won't stay clear: no "Clear" label
  const willRefill = respawnsActive(T) && !floorExempt(fd, T.height) && n < T.deepest;
  const clear = seen.size === fd.rooms.length && zombies.length === 0 && !intel.any && !willRefill;
  // Mk II and up: a boss shows in its arena before you get there
  return { fd, seen, zombies: zombies.filter((z) => inSeen(z.x) || (z.boss && blackbox.level >= 2)), drums: drums.filter(inSeen), loot: loot.filter((l) => inSeen(l.x)), heard: m ? m.heard : (d ? d.heard : {}), deaths: d ? d.deaths : [], risen: d ? d.risen : [], clear, intel, any: seen.size > 0 || (d && d.deaths.length > 0) };
}

export function drawFloorStrip(app, n, x, y, w, h, opts = {}) {
  const v = floorView(app, n);
  const k = w / FLOOR_W;
  const theme = ZONE_THEME[v.fd.zone];
  rect(x, y, w, h, '#0a0d16');
  // a hidden room nobody knows of is drawn as part of its neighbour's wall
  const m = app.tower.map[n];
  const secret = (r) => r && r.hidden && !v.seen.has(r.i) && !m?.known?.has(r.i);
  for (const r of v.fd.rooms) {
    if (secret(r)) continue;
    const L = v.fd.rooms[r.i - 1], R = v.fd.rooms[r.i + 1];
    const ex0 = secret(L) ? L.x0 : r.x0, ex1 = secret(R) ? R.x1 : r.x1;
    const rx = x + r.x0 * k, rw = r.w * k;
    const seen = v.seen.has(r.i);
    const flash = opts.flash && opts.flash.has(`${n}:${r.i}`) && Math.floor(opts.t * 4) % 2;
    if (seen) { rect(rx + 0.5, y + 1, rw - 1, h - 2, flash ? PAL.yellow : theme.wall2); if (ex0 < r.x0 || ex1 > r.x1) rect(x + ex0 * k + (ex0 < r.x0 ? 0.5 : rw), y + 1, (ex1 - ex0 - r.w) * k - 0.5, h - 2, '#141826'); }
    else frame(x + ex0 * k, y, (ex1 - ex0) * k, h, '#1e2436');
    if (seen && ductOver(v.fd, r)) rect(rx + 0.5, y + 1, rw - 1, opts.s || 1, COL.vent);
  }
  const Y = (f) => y + h - 2 - f;
  for (const rm of v.fd.rooms) for (const f of rm.features) {
    const fx = x + f.x * k, s = opts.small ? 1 : opts.s || 1, bw = 2 * s + 1;
    // issue #7: lifts are part of the building: a landing's elevator and an elevator shaft show on every floor that has one, seen or not
    if (f.t === 'elevator' || f.t === 'shaft') {
      if (opts.small) rect(fx - s, y + 1, bw, h - 2, f.t === 'elevator' ? COL.elevator : COL.shaft);
      else icon(f.t, fx, Math.round(y + h / 2 + 3 * s), s, f.t === 'elevator' ? COL.elevator : COL.shaft);
      continue;
    }
    if (!v.seen.has(rm.i)) continue;
    if (f.t === 'stairsDown' || f.t === 'exit') rect(fx - s, y + 1, bw, h - 2, COL.down);
    if (f.t === 'stairsUp') rect(fx - s, y + 1, bw, h - 2, COL.up);
  }
  if (bbox?.drawMapExtras) { try { bbox.drawMapExtras(app.tower, n, x, y, w, h, opts); } catch (e) { if (!drawFloorStrip.warned) { drawFloorStrip.warned = true; console.warn('drawMapExtras', e); } } }
  if (bbox?.drawMapParts) bbox.drawMapParts(app.tower, n, x, y, w, h, opts); // the getaway's parts, whatever else is known of the floor
  if (bbox?.drawMapTips) bbox.drawMapTips(app.tower, n, x, y, w, h, opts); // what a reception radio tipped (issue #22)
  if (opts.small) { // the Roof monitor's little map: dots
    for (const dx of v.drums) rect(x + dx * k - 1, Y(1), 2, 2, PAL.orange);
    for (const l of v.loot) rect(x + l.x * k - 1, Y(1), 2, 2, l.k === 'crate' ? PAL.green : COL.food);
    for (const z of v.zombies) rect(x + z.x * k - 1, Y(4), 2, 3, z.risen ? COL.risen : z.asleep ? COL.asleep : PAL.red);
  } else {
    const s = opts.s || 1, base = y + h - 1;
    // traps and turrets in seen rooms: lasers as red dotted beams, turrets hung from the ceiling
    const d = app.tower.floors[n];
    for (const q of v.fd.lasers || []) if (v.seen.has(q.room)) for (let yy = y + 2; yy < y + h - 2; yy += 2 * s) rect(x + q.x * k, yy, s, s, COL.laser);
    const off = new Set(d ? d.turretsOff : []);
    for (const t of v.fd.turrets || []) if (v.seen.has(t.room)) icon('turret', x + t.x * k, y + 1, s, off.has(t.id) ? COL.turretOff : COL.turret, true);
    for (const dx of v.drums) icon('drum', x + dx * k, base, s, COL.drum);
    for (const l of v.loot) icon(l.k === 'crate' ? 'crate' : 'food', x + l.x * k, base, s, l.k === 'crate' ? COL.crate : COL.food);
    // enemies by kind, coloured by state, spread apart within their room
    const byRoom = new Map();
    for (const z of v.zombies) { const ri = v.fd.rooms.findIndex((r) => z.x >= r.x0 && z.x < r.x1); if (!byRoom.has(ri)) byRoom.set(ri, []); byRoom.get(ri).push({ ...z, px: x + z.x * k }); }
    for (const [ri, list] of byRoom) {
      const r = v.fd.rooms[ri];
      for (const z of spread(list, x + r.x0 * k + 1, x + r.x1 * k - 1, 5 * s)) {
        const kind = z.risen ? 'risen' : z.boss ? 'boss' : ICON_KINDS.has(z.type) ? z.type : 'shambler';
        icon(kind, z.px, base, s, z.risen ? COL.risen : z.boss ? COL.boss : z.asleep ? COL.asleep : COL.awake);
        mapMark(z, z.px, base, s); // Mk II+: elites in their colour, a boss's crown
        if (z.asleep && s > 1) text('z', z.px + 5, base - 13, COL.asleep, 'left', null);
      }
    }
    // radio intel: who's in each refilled room, in a row, not where (grey "?" icons);
    // Mk II tells asleep from awake; a listen puts the awake count in place of the "?"
    for (const [ri, list] of v.intel.rooms) {
      const r = v.fd.rooms[ri]; if (!r) continue;
      const step = 6 * s, n2 = list.length, rw = r.w * k;
      const fit = Math.max(1, Math.min(n2, Math.floor((rw - 10 * s) / step)));
      let px = x + r.x0 * k + rw / 2 - ((fit - 1) * step) / 2 - 3 * s;
      for (const q of list.slice(0, fit)) {
        const kd = ICON_KINDS.has(q.type) ? q.type : 'shambler';
        icon(kd, px, base, s, blackbox.level >= 2 ? (q.asleep ? COL.asleep : COL.awake) : COL.intel || '#8a8f9c');
        px += step;
      }
      const h2 = v.intel.heard[ri];
      text(h2 != null ? `${h2}` : '?', px + 1 * s, base - 6 * s, h2 != null ? (h2 ? COL.awake : PAL.cyan) : PAL.grey, 'left', PAL.ink, s, false);
    }
  }
  for (const [id, [c, a]] of Object.entries(v.heard)) {
    const dd = v.fd.doors.find((q) => q.id === id);
    const s = opts.s || 1;
    if (dd && !opts.small) text(String(c), x + dd.x * k, y - (s > 1 ? 12 : 8), a ? COL.awake : PAL.cyan, 'center', PAL.ink, s, false);
  }
  // where you are: drawn under the death crosses, so a cross you're standing on still reads
  // issue #7: the room you're in pulses (a yellow outline), a pointer hangs over you, and the bar marks the spot
  if (app.play && app.play.floor && app.play.floor.n === n && app.tower.out) {
    const lf = app.play.floor, hx = Math.round(x + lf.hero.x * k), s = opts.small ? 1 : opts.s || 1;
    const rm = v.fd.rooms[lf.roomAt(lf.hero.x)], on = (Math.sin((opts.t || 0) * 6) + 1) / 2;
    if (rm && !opts.small) {
      const c = on > 0.5 ? PAL.yellow : '#b08a20', rx = Math.round(x + rm.x0 * k), rw = Math.round(rm.w * k);
      frame(rx - s, y - s, rw + 2 * s, h + 2 * s, c);
      if (s > 1) frame(rx, y, rw, h, c);
    }
    rect(hx - Math.floor(s / 2) - 1, y - 2, s + 2, h + 4, PAL.yellow);
    if (!opts.small) icon('you', hx, y - 2 * s - Math.round(on * 2 * s), s, PAL.yellow);
    if (v.deaths.some((dth) => Math.abs(x + dth.x * k - hx) < 6)) { rect(hx - 1, y - 4, 3, 2, PAL.yellow); rect(hx - 1, y + h + 2, 3, 2, PAL.yellow); }
  }
  for (const dth of v.deaths) {
    const cx = x + dth.x * k;
    if (opts.small) { rect(cx - 2, y + h / 2 - 2, 1, 1, PAL.white); rect(cx - 1, y + h / 2 - 1, 3, 3, PAL.white); rect(cx + 2, y + h / 2 - 2, 1, 1, PAL.white); rect(cx - 2, y + h / 2 + 2, 1, 1, PAL.white); rect(cx + 2, y + h / 2 + 2, 1, 1, PAL.white); }
    else { const s = opts.s || 1; icon('death', cx, Math.round(y + h / 2 + 2.5 * s), s, PAL.ink); icon('death', cx - 1, Math.round(y + h / 2 + 2.5 * s) - 1, s, COL.death); }
  }
  return v;
}

// The map key: every icon the map draws, with its name.
const KEY = [
  ['Shambler', (x, y, s) => icon('shambler', x, y, s, COL.awake)], ['Runner', (x, y, s) => icon('runner', x, y, s, COL.awake)],
  ['Screamer', (x, y, s) => icon('screamer', x, y, s, COL.awake)], ['Bloater', (x, y, s) => icon('bloater', x, y, s, COL.awake)],
  ['Brute', (x, y, s) => icon('brute', x, y, s, COL.awake)], ['Crawler', (x, y, s) => icon('crawler', x, y, s, COL.awake)],
  ['Awake, asleep', (x, y, s) => { icon('shambler', x - 2 * s, y, s, COL.awake); icon('shambler', x + 2 * s, y, s, COL.asleep); }],
  ['Boss', (x, y, s) => { icon('boss', x, y, s, COL.boss); mapMark({ boss: true }, x, y, s, true); }, 10], ['Elite (Mk II)', (x, y, s) => { icon('shambler', x, y, s, COL.awake); mapMark({ elite: 'armoured' }, x, y, s, true); }, 8],
  ['Risen crew', (x, y, s) => icon('risen', x, y, s, COL.risen)], ['Sensed, unseen', (x, y, s) => icon('shambler', x, y, s, COL.peek)],
  ['Fuel drum', (x, y, s) => icon('drum', x, y, s, COL.drum)], ['Supplies', (x, y, s) => icon('crate', x, y, s, COL.crate)],
  ['Food, medkit', (x, y, s) => icon('food', x, y, s, COL.food)], ['Key', (x, y, s) => icon('key', x, y, s, COL.key)],
  ['Heavy weapon', (x, y, s) => icon('heavy', x, y, s, COL.heavy)], ['Vehicle part', (x, y, s) => icon('part', x, y, s, COL.part)], ['Survivor', (x, y, s) => icon('survivor', x, y, s, COL.survivor)],
  ['Turret, off', (x, y, s) => { icon('turret', x - 3 * s, y - 3 * s, s, COL.turret, true); icon('turret', x + 3 * s, y - 3 * s, s, COL.turretOff, true); }],
  ['Laser', (x, y, s) => { for (let k = 0; k < 3; k++) rect(x, y - s - k * 2 * s, s, s, COL.laser); }, 5],
  ['Stairs down, up', (x, y, s) => { rect(x - 3 * s, y - 5 * s, 2 * s + 1, 5 * s, COL.down); rect(x + s, y - 5 * s, 2 * s + 1, 5 * s, COL.up); }, 5],
  ['Elevator', (x, y, s) => icon('elevator', x, y, s, COL.elevator)], ['Shaft (drop)', (x, y, s) => icon('shaft', x, y, s, COL.shaft)],
  ['Vents', (x, y, s) => rect(x - 3 * s, y - s, 6 * s, s, COL.vent), 1], ['Relay landing', (x, y, s) => icon('landing', x, y, s, PAL.cyan)],
  ['Death', (x, y, s) => icon('death', x, y, s, COL.death)], ['You are here', (x, y, s) => { icon('you', x, y - 4 * s, s, COL.hero); rect(x - 1, y - 3 * s, 3, 3 * s, COL.hero); }, 7],
  ['Listen count', (x, y, s) => text('2', x, y - 5 * s, PAL.cyan, 'center', PAL.ink, s, false), 5], ['Refilled (radio)', (x, y, s) => { icon('shambler', x - 2 * s, y, s, '#8a8f9c'); text('?', x + 3 * s, y - 6 * s, PAL.grey, 'left', PAL.ink, s, false); }], ['Hidden room', (x, y, s) => text('?', x, y - 5 * s, PAL.yellow, 'center', PAL.ink, s, false), 5],
];

export class MapScreen {
  constructor(app, { onClose, tip = null, flash = null, scrollTo = null } = {}) {
    this.app = app; this.name = 'map'; this.onClose = onClose; this.tip = tip; this.t = 0; this.flash = flash;
    // the first-death tip waits for a fresh press too (a prompt shows after 1 s)
    this.gate = tip ? new PressGate(1) : null;
    const T = app.tower;
    this.cur = scrollTo || (app.play && app.play.floor ? app.play.floor.n : Math.max(1, T.deepest));
    this.top = null; this.showKey = false;
    this.menu = new Menu([{ label: 'Back', act: () => this.close() }], { x: () => view.W - 46, y: 252, w: 80, h: 14, touch: { cols: 1, w: 84, x: () => view.W - 48, y: () => 268 - TAP() } });
  }
  // touch: fewer floors, everything at 2x
  get big() { return touchUI(); }
  get rows() { return this.big ? 6 : 10; }
  clampTop() { const T = this.app.tower; this.top = Math.max(1, Math.min(Math.max(1, T.height - this.rows + 1), this.top)); }
  keyRect() { return this.big ? { x: 8, y: 268 - TAP(), w: 84, h: TAP() } : null; }
  close() { input.block(); this.onClose?.(); }
  update(dt) {
    this.t += dt;
    if (this.top === null) { this.top = this.cur - (this.tip ? 1 : Math.floor((this.rows - 1) / 2)); this.clampTop(); }
    // request 106: after a beat on the death floor, the map glides up to the
    // roof, so the whole tower mapped so far passes by
    if (this.tip && this.t > 1.2 && this.top > 1) { this.glide = (this.glide || 0) + dt; while (this.glide >= 0.07 && this.top > 1) { this.top--; this.glide -= 0.07; } }
    if (this.gate) { if (this.gate.update(this.t)) this.close(); return; }
    // the key: E / RB / R1 (fixed menu keys), or the Key button on touch
    const kr = this.keyRect();
    if (pointer.down) this.downAt = { ...pointer.down };
    if (input.pressed('tabR') || (kr && pointer.up && hit(kr, pointer.up) && hit(kr, this.downAt || {}))) { this.showKey = !this.showKey; audio.play('ui'); }
    if (this.showKey) {
      if (input.pressed('back') || input.pressed('map') || input.pressed('pause') || (pointer.up && !(kr && hit(kr, pointer.up)) && !hitBack(pointer.up))) { this.showKey = false; input.block(); return; }
      this.menu.update(dt);
      return;
    }
    const nav = input.nav();
    if (nav === 'up') { this.top--; this.clampTop(); }
    if (nav === 'down') { this.top++; this.clampTop(); }
    // drag or wheel to scroll
    if (pointer.down && pointer.down.y > 16 && pointer.down.y < 236) this.drag = { y: pointer.down.y, top: this.top };
    if (this.drag && pointer.held) { this.top = this.drag.top - Math.round((pointer.y - this.drag.y) / this.rowH()); this.clampTop(); }
    if (!pointer.held) this.drag = null;
    if (pointer.wheel) { this.wheel = (this.wheel || 0) + pointer.wheel; while (Math.abs(this.wheel) >= 40) { this.top += Math.sign(this.wheel); this.wheel -= Math.sign(this.wheel) * 40; } this.clampTop(); }
    if (input.pressed('map') || input.pressed('back') || input.pressed('pause')) { this.close(); return; }
    this.menu.update(dt);
  }
  rowH() { return this.big ? 34 : (this.menu.grid ? 21 : 22); }
  draw() {
    const T = this.app.tower;
    if (this.top === null) { this.top = this.cur - (this.tip ? 1 : Math.floor((this.rows - 1) / 2)); this.clampTop(); }
    const sky = bg('skyline-far');
    if (sky) img(sky, Math.round((view.W - sky.width) / 2), 0); else rect(0, 0, view.W, 270, PAL.navy);
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.78)');
    const B = this.big, s = B ? 2 : 1;
    // the tower's own shaft behind the floor strips
    const x = B ? 62 : 46, w = view.W - x - (B ? 10 : 14), rowH = this.rowH(), y0 = B ? 25 : 22, sh = B ? 22 : 12, so = B ? 11 : 8;
    rect(x - 8, y0 - 4, w + 14, rowH * this.rows + 4, 'rgba(18,26,46,0.85)'); frame(x - 8, y0 - 4, w + 14, rowH * this.rows + 4, '#2a3250');
    if (B) text(`TOWER MAP  ${T.height} FLOORS`, 8, 4, PAL.orange, 'left', PAL.ink, 2, true);
    else text(`TOWER MAP  ${T.height} floors  (black box records)`, 8, 6, PAL.orange);
    drawConvoyStrip(T, view.W - 8, B ? 8 : 6);
    const deathLabels = [];
    for (let i = 0; i < this.rows; i++) {
      const n = this.top + i;
      if (n > T.height) break;
      const y = y0 + i * rowH;
      const fd = T.fd(n);
      const here = !!(T.out && this.app.play && this.app.play.floor && this.app.play.floor.n === n);
      // issue #7: your floor's row glows faintly and its number is yellow
      if (here) rect(x - 8, y + 1, w + 14, rowH - 2, `rgba(255,210,60,${(0.08 + 0.06 * Math.sin(this.t * 6)).toFixed(3)})`);
      const col = here ? PAL.yellow : T.landingsPowered.includes(n) ? PAL.cyan : n <= T.deepest ? PAL.white : '#4a5068';
      const ny = y + so + Math.round((sh - 5 * s) / 2);
      text(String(n), x - 6, ny, col, 'right', PAL.ink, s, false);
      const lw = textWidth(String(n), s);
      // a relay landing: a little lift-door icon beside the number
      if (fd.landing) icon('landing', x - 6 - lw - 3 - 2 * s, ny + 5 * s, s, col);
      // the getaway: a part known only to be on this floor: a spanner by the number
      else if (T.partsHinted(n)) icon('part', x - 6 - lw - 3 - 2 * s, ny + 5 * s, s, COL.part);
      const v = drawFloorStrip(this.app, n, x, y + so, w, sh, { flash: this.flash, t: this.t, s });
      if (v.clear) text('CLEAR', x + w - 2, y + so - (B ? 10 : 7), PAL.green, 'right', PAL.ink, 1, B);
      // newest first; an older death whose label would overlap one already placed on this floor goes without (its cross stays)
      const placed = [];
      for (const d of [...v.deaths].reverse()) {
        const c = T.crewById(d.crewId);
        const risen = v.risen.find((r) => r.crewId === d.crewId);
        const still = risen && !risen.dead ? `, ${c ? c.name : 'crew'} rose here` : '';
        const l = { x: x + d.x * (w / FLOOR_W), y: y + so - (B ? 8 : 7), s: `${d.killer}${still}` };
        const lw = textWidth(l.s, 1, B); l.lx = Math.min(x + w - 2 - lw, Math.max(x, l.x - lw / 2)); l.lw = lw;
        if (placed.some((q) => l.lx < q.lx + q.lw + 6 && q.lx < l.lx + l.lw + 6)) continue;
        placed.push(l); deathLabels.push(l);
      }
    }
    // 1x (bold on phones) in the gap over its own strip, never across the floor above
    for (const l of deathLabels) { const lw = l.lw, lx = l.lx, ly = l.y; rect(lx - 2, ly - 2, lw + 4, 9, 'rgba(10,13,22,0.9)'); text(l.s, lx, ly, PAL.white, 'left', null, 1, B); }
    // scroll hints when there are floors above or below
    if (this.top > 1) up(12, y0 - 2, s);
    if (this.top + this.rows - 1 < T.height) up(12, y0 + rowH * this.rows - 6 - 3 * s, s, true);
    if (this.tip) {
      // clear of the death floor: the map scrolls it to the second row, so the
      // tip sits low (or high, when the floor is near the bottom of the tower)
      const row = this.cur - this.top, low = row < this.rows / 2 || row >= this.rows; // off below: keep the roof's floors clear
      const ty = low ? y0 + rowH * this.rows - 56 : y0 + 2;
      drawPanel(20, ty, view.W - 40, 52);
      text(this.tip[0], view.W / 2, ty + 11, PAL.white, 'center');
      text(this.tip[1], view.W / 2, ty + 24, PAL.yellow, 'center');
      if (this.gate?.armed) text(this.gate.label, view.W / 2, ty + 39, Math.floor(this.t * 2) % 2 ? PAL.grey : PAL.white, 'center');
      return;
    }
    if (B) {
      const kr = this.keyRect();
      button(this.showKey ? 'Hide key' : 'Map key', kr.x, kr.y, kr.w, kr.h, this.showKey);
    } else {
      // a short legend, and the full key on Use
      let lx = 8; const ly = 250;
      const items = [[(a, b) => { icon('you', a, b - 4, 1, COL.hero); rect(a - 1, b - 3, 3, 3, COL.hero); }, 'you'], [(a, b) => icon('shambler', a, b, 1, COL.awake), 'awake'], [(a, b) => icon('shambler', a, b, 1, COL.asleep), 'asleep'], [(a, b) => icon('crate', a, b, 1, COL.crate), 'supplies'], [(a, b) => icon('death', a, b, 1, COL.death), 'death']];
      for (const [d, l] of items) { d(lx + 3, ly + 6); lx += 9; lx += text(l, lx, ly, PAL.grey) + 9; }
      promptLine(`{tabR} ${this.showKey ? 'hide the key' : 'map key: every icon'}`, lx + 4, ly, PAL.yellow);
    }
    if (this.showKey) this.drawKey(s);
    this.menu.draw();
  }
  drawKey(s) {
    const W = view.W, is = 2; // the icons at 2x in the key
    const colW = Math.max(...KEY.map(([l]) => textWidth(l, s, s > 1))) + 12 * is + 10;
    const cols = Math.max(2, Math.min(4, Math.floor((W - 24) / colW)));
    const rows = Math.ceil(KEY.length / cols);
    // phones: rows close up until the panel ends above the Hide key button
    const room = s > 1 ? (this.keyRect().y - 6) : 246;
    const lh = s > 1 ? Math.max(11, Math.min(14, Math.floor((room - 27 - 4) / rows))) : 13;
    const pw = cols * colW + 16, ph = rows * lh + (s > 1 ? 27 : 22); // (phones: the last row clear of the border)
    const px = Math.round(W / 2 - pw / 2), py = Math.max(2, Math.min(room - ph, Math.round((s > 1 ? 236 : 246) / 2 - ph / 2)));
    rect(0, 0, W, 270, 'rgba(5,7,12,0.55)');
    drawPanel(px, py, pw, ph);
    text('MAP KEY', W / 2, py + 6, PAL.orange, 'center', PAL.ink, s > 1 ? 2 : 1, true);
    KEY.forEach(([label, d], i) => {
      const c = Math.floor(i / rows), r = i % rows;
      const ix = px + 10 + c * colW + 5 * is, iy = py + (s > 1 ? 20 : 17) + r * lh;
      // every icon centred on its label's middle line (heights in icon pixels)
      const ty = iy + (s > 1 ? 0 : 2), mid = ty + Math.round(5 * s / 2);
      const h = KEY[i][2] ?? keyIconH(label);
      d(ix, mid + Math.round(h * is / 2), is);
      text(label, ix + 6 * is + 4, ty, PAL.white, 'left', PAL.ink, s, s > 1);
    });
  }
}
// an icon's height in its own pixels, from the bitmap it draws
const KEY_ICON = { Shambler: 'shambler', Runner: 'runner', Screamer: 'screamer', Bloater: 'bloater', Brute: 'brute', Crawler: 'crawler', 'Awake, asleep': 'shambler', 'Risen crew': 'risen', 'Sensed, unseen': 'shambler', 'Fuel drum': 'drum', Supplies: 'crate', 'Food, medkit': 'food', Key: 'key', 'Heavy weapon': 'heavy', 'Vehicle part': 'part', Survivor: 'survivor', 'Turret, off': 'turret', 'Relay landing': 'landing', Death: 'death', Elevator: 'elevator', 'Shaft (drop)': 'shaft' };
const keyIconH = (label) => iconSize(KEY_ICON[label] || 'shambler')[1];
function up(x, y, s, down = false) { for (let i = 0; i < 3 * s; i++) rect(x - i, down ? y + 3 * s - i : y + i, 2 * i + 1, 1, '#8a8f9c'); }
const hitBack = (p) => buttonsShown().some((b) => b.label === 'Back' && hit(b, p));

// The getaway's strip along the map's top edge (towers with the convoy, once
// Kilowatt has introduced herself): each vehicle's short name and one pip per
// part: empty, known (outlined), carried, on a body or the floor, banked.
// Right-aligned at xr. "AMB # VAN #- BUS --".
export function drawConvoyStrip(T, xr, y) {
  if (!T.parts || !T.convoy.revealed) return 0;
  const vs = vehicleStatus(T);
  const W = vs.reduce((a, v) => a + textWidth(v.short) + 3 + v.need * 7 + 7, 0) - 7;
  let cx = xr - W;
  rect(cx - 4, y - 3, W + 8, 11, 'rgba(10,13,22,0.85)');
  for (const v of vs) {
    cx += text(v.short, cx, y, v.done ? PAL.green : PAL.white, 'left', null) + 3;
    for (const id of v.ids) {
      const w = whereIs(T, id), lv = levelOf(T, id);
      if (w.at === 'banked') rect(cx, y, 5, 5, PAL.green);
      else if (w.at === 'carried') rect(cx, y, 5, 5, PAL.yellow);
      else if (w.at === 'risen' || w.at === 'dropped') rect(cx, y, 5, 5, COL.risen);
      else { frame(cx, y, 5, 5, lv ? COL.part : '#4a5068'); if (lv) rect(cx + 2, y + 2, 1, 1, COL.part); }
      cx += 7;
    }
    cx += 7;
  }
  return W;
}
