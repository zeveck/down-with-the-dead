// screens/map.js: the tower map (the black box's memory). Pauses the game.
// Also draws the small map on the Roof monitor and the first-death tip.
import { text, rect, frame, PAL, view, ZONE_THEME, textWidth } from '../render.js';
import { input } from '../input.js';
import { FLOOR_W } from '../consts.js';
import { Menu, buttonsShown, drawPanel } from '../ui.js';
import { TAP } from '../ui.js';
import { bg } from '../assets.js';
import { img } from '../render.js';
import { zkind } from '../floor.js';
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
    zombies = live.zombies.filter((z) => !z.horde).map((z) => ({ x: z.x, asleep: z.asleep, type: z.type, risen: !!z.risenOf }));
    drums = live.drums.map((q) => q.x); loot = live.loot.map((l) => ({ x: l.x, k: l.kind }));
  } else {
    const dead = new Set(d ? d.dead : []), woken = new Set(d ? d.woken : []), moved = d ? d.moved : {};
    zombies = fd.zombies.filter((z) => !dead.has(z.id)).map((z) => ({ x: moved[z.id] ? moved[z.id][1] : z.x, asleep: z.asleep && !woken.has(z.id), type: zkind(z.type) }));
    for (const r of d ? d.risen : []) if (!r.dead) zombies.push({ x: r.x, asleep: false, type: 'risen', risen: true });
    const blown = new Set(d ? d.drums || [] : []), taken = new Set(d ? d.loot : []);
    drums = fd.drums.filter((q) => !blown.has(q.id)).map((q) => q.x);
    loot = fd.loot.filter((l) => !taken.has(l.id)).map((l) => ({ x: l.x, k: l.kind }));
  }
  const roomOf = (x) => fd.rooms.findIndex((r) => x >= r.x0 && x < r.x1);
  const inSeen = (x) => seen.has(roomOf(x));
  const clear = seen.size === fd.rooms.length && zombies.length === 0;
  return { fd, seen, zombies: zombies.filter((z) => inSeen(z.x)), drums: drums.filter(inSeen), loot: loot.filter((l) => inSeen(l.x)), heard: m ? m.heard : (d ? d.heard : {}), deaths: d ? d.deaths : [], risen: d ? d.risen : [], clear, any: seen.size > 0 || (d && d.deaths.length > 0) };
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
    if (seen && r.vent) rect(rx + 0.5, y + 1, rw - 1, 1, '#6a707a');
  }
  const Y = (f) => y + h - 2 - f;
  for (const rm of v.fd.rooms) for (const f of rm.features) {
    if (!v.seen.has(rm.i)) continue;
    const fx = x + f.x * k;
    if (f.t === 'stairsDown' || f.t === 'exit') rect(fx - 1, y + 1, 3, h - 2, PAL.green);
    if (f.t === 'stairsUp') rect(fx - 1, y + 1, 3, h - 2, '#c8a040');
    if (f.t === 'elevator') rect(fx - 1, y + 1, 3, h - 2, PAL.cyan);
    if (f.t === 'shaft') rect(fx - 1, y + 1, 2, h - 2, '#8a8f9c');
  }
  if (bbox?.drawMapExtras) { try { bbox.drawMapExtras(app.tower, n, x, y, w, h, opts); } catch (e) { if (!drawFloorStrip.warned) { drawFloorStrip.warned = true; console.warn('drawMapExtras', e); } } }
  const big = opts.small ? 0 : 1;
  for (const dx of v.drums) rect(x + dx * k - 1, Y(1 + big), 2 + big, 2 + big, PAL.orange);
  for (const l of v.loot) rect(x + l.x * k - 1, Y(1 + big), 2 + big, 2 + big, l.k === 'crate' ? PAL.green : '#ff7aa0');
  for (const z of v.zombies) rect(x + z.x * k - 1, Y(4 + big * 2), 2 + big, 3 + big * 2, z.risen ? '#c070ff' : z.asleep ? '#6a8ad8' : PAL.red);
  for (const [id, [c, a]] of Object.entries(v.heard)) {
    const dd = v.fd.doors.find((q) => q.id === id);
    if (dd && !opts.small) text(String(c), x + dd.x * k, y - 8, a ? PAL.red : PAL.cyan, 'center');
  }
  for (const dth of v.deaths) {
    const cx = x + dth.x * k;
    rect(cx - 2, y + h / 2 - 2, 1, 1, PAL.white); rect(cx - 1, y + h / 2 - 1, 3, 3, PAL.white); rect(cx + 2, y + h / 2 - 2, 1, 1, PAL.white);
    rect(cx - 2, y + h / 2 + 2, 1, 1, PAL.white); rect(cx + 2, y + h / 2 + 2, 1, 1, PAL.white);
  }
  if (app.play && app.play.floor && app.play.floor.n === n && app.tower.out) {
    const hx = x + app.play.floor.hero.x * k;
    rect(hx - 1, y - 2, 3, h + 4, PAL.yellow);
  }
  return v;
}

export class MapScreen {
  constructor(app, { onClose, tip = null, duration = 0, flash = null, scrollTo = null } = {}) {
    this.app = app; this.name = 'map'; this.onClose = onClose; this.tip = tip; this.duration = duration; this.t = 0; this.flash = flash;
    const T = app.tower;
    const cur = scrollTo || (app.play && app.play.floor ? app.play.floor.n : Math.max(1, T.deepest));
    this.top = Math.max(1, Math.min(T.height - 9, cur - 4));
    this.menu = new Menu([{ label: 'Back', act: () => this.close() }], { x: () => view.W - 46, y: 252, w: 80, h: 14, touch: { cols: 1, w: 84, x: () => view.W - 48, y: () => 268 - TAP() } });
  }
  close() { input.block(); this.onClose?.(); }
  update(dt) {
    this.t += dt;
    if (this.duration) { if (this.t >= this.duration || (this.t > 0.5 && (input.pressed('confirm') || input.pressed('back')))) this.close(); return; }
    const T = this.app.tower;
    const nav = input.nav();
    if (nav === 'up') this.top = Math.max(1, this.top - 1);
    if (nav === 'down') this.top = Math.min(Math.max(1, T.height - 9), this.top + 1);
    if (input.pressed('map') || input.pressed('back') || input.pressed('pause')) { this.close(); return; }
    this.menu.update(dt);
  }
  draw() {
    const T = this.app.tower;
    const sky = bg('skyline-far');
    if (sky) img(sky, Math.round((view.W - sky.width) / 2), 0); else rect(0, 0, view.W, 270, PAL.navy);
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.78)');
    // the tower's own shaft behind the floor strips
    rect(38, 18, view.W - 44, 226, 'rgba(18,26,46,0.85)'); frame(38, 18, view.W - 44, 226, '#2a3250');
    text(`TOWER MAP  ${T.height} floors  (black box records)`, 8, 6, PAL.orange);
    const x = 46, w = view.W - 60, rowH = this.menu.grid ? 21 : 22; // touch: the tall Back stays clear of floor 10
    let deathLabels = [];
    for (let i = 0; i < 10; i++) {
      const n = this.top + i;
      if (n > T.height) break;
      const y = 22 + i * rowH;
      const fd = T.fd(n);
      const col = T.landingsPowered.includes(n) ? PAL.cyan : n <= T.deepest ? PAL.white : '#4a5068';
      const lw = text(String(n), x - 6, y + 4, col, 'right');
      // a relay landing: a little lift-door icon beside the number
      if (fd.landing) { const ix = x - 6 - (lw || textWidth(String(n))) - 8; frame(ix, y + 3, 6, 7, col); rect(ix + 3, y + 4, 1, 5, col); }
      const v = drawFloorStrip(this.app, n, x, y + 8, w, 12, { flash: this.flash, t: this.t });
      if (v.clear) text('Clear', x + w + 2, y + 9, PAL.green);
      for (const d of v.deaths) {
        const c = T.crewById(d.crewId);
        const risen = v.risen.find((r) => r.crewId === d.crewId);
        const still = risen && !risen.dead ? `, ${c ? c.name : 'crew'} rose here` : '';
        deathLabels.push({ x: x + d.x * (w / FLOOR_W), y: y + 1, s: `${d.killer}${still}` });
      }
    }
    for (const l of deathLabels) { const lw = textWidth(l.s), lx = Math.min(view.W - 8 - lw, Math.max(x, l.x - lw / 2)); rect(lx - 2, l.y - 2, lw + 4, 9, 'rgba(10,13,22,0.85)'); text(l.s, lx, l.y, PAL.white, 'left'); }
    // legend
    // the legend, wrapped to a second row when the screen is narrow (and clear of Back)
    let lx = 8, ly = 247;
    const lim = view.W - (this.menu.grid ? 100 : 8);
    const items = [[PAL.red, 'awake'], ['#6a8ad8', 'asleep'], ['#c070ff', 'risen'], [PAL.orange, 'drum'], [PAL.green, 'loot, stairs down'], [PAL.white, 'death'], [PAL.cyan, 'listen count']];
    const total = items.reduce((t, [, s]) => t + 17 + textWidth(s), 0);
    const wrap = total > lim - 8;
    if (wrap) ly = 246;
    items.forEach(([c, s], k) => {
      // two balanced rows when it has to wrap (never one word left over)
      if (wrap && k === 4) { lx = 8; ly += 10; }
      else if (lx + 7 + textWidth(s) > lim) { lx = 8; ly += 10; }
      rect(lx, ly + 1, 4, 4, c); lx += 7; lx += text(s, lx, ly, PAL.grey) + 10;
    });
    if (this.tip) {
      drawPanel(20, 104, view.W - 40, 48);
      text(this.tip[0], view.W / 2, 117, PAL.white, 'center');
      text(this.tip[1], view.W / 2, 131, PAL.yellow, 'center');
    } else this.menu.draw();
  }
}
