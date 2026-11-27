// screens/rack.js: the Gun Rack (Roof button, Settings > Gun Rack): every found
// weapon this slot has ever picked up, across towers, with its icon, short name,
// tier and a one-line description; the unfound are silhouettes; "New!" on the
// ones found since the rack was last opened (slot.rackNew). Mouse, touch, keys
// and pad (Board): moving onto a weapon shows its card along the bottom.
import { text, rect, frame, PAL, view, wrap, textWidth } from '../render.js';
import { input } from '../input.js';
import { Board, pointer, drawPanel, tapH, touchUI, TAP } from '../ui.js';
import { RACK_ORDER, ARSENAL, TIER_COLOUR } from '../arsenal.js';
import { drawIcon } from '../arsenalart.js';
import { backdrop } from './front.js';

const UNIT = { kills: (n) => `${n} kills`, s: (n) => `${n} s`, shots: (n) => `${n} ${n === 1 ? 'shot' : 'shots'}` };
export class GunRackScreen {
  constructor(app, { back, under }) {
    this.app = app; this.name = 'gunRack'; this.under = under; this.t = 0;
    this.board = new Board({ armAfter: 0.2 });
    this.fresh = new Set(app.slot.rackNew || []);
    this.back = () => { app.slot.rackNew = []; app.save(); back(); }; // seen now: the badges go
    const first = RACK_ORDER.find((id) => this.fresh.has(id)) || RACK_ORDER.find((id) => this.found(id)) || RACK_ORDER[0];
    this.board.focus = `w:${first}`;
  }
  found(id) { return (this.app.slot.rack || []).includes(id); }
  layout() {
    const W = view.W, touch = touchUI();
    const cols = Math.max(5, Math.min(9, Math.floor((W - 12) / 74)));
    const cw = Math.floor((W - 12 - (cols - 1) * 3) / cols), rows = Math.ceil(RACK_ORDER.length / cols);
    const backH = tapH(16), top = touch ? backH + 6 : 28, detailH = 46; // on touch the Back button sits top right, above the grid
    const avail = 270 - top - detailH - (touch ? backH + 6 : 6) - 4;
    const ch = Math.max(touch ? TAP() : 26, Math.min(36, Math.floor((avail - (rows - 1) * 3) / rows)));
    return { cols, cw, ch, rows, x0: Math.round((W - (cols * cw + (cols - 1) * 3)) / 2), top, detailY: top + rows * (ch + 3) + 2, detailH, backH };
  }
  items() {
    const L = this.layout(), out = [];
    RACK_ORDER.forEach((id, i) => {
      const c = i % L.cols, r = Math.floor(i / L.cols);
      out.push({ id: `w:${id}`, label: this.found(id) ? ARSENAL[id].short : '???', x: L.x0 + c * (L.cw + 3), y: L.top + r * (L.ch + 3), w: L.cw, h: L.ch, silent: true, act: () => {}, draw: (rr, f, d) => this.drawCell(id, rr, f, d) });
    });
    const by = touchUI() ? 268 - L.backH : 252;
    out.push({ id: 'back', label: 'Back', x: view.W - 86, y: touchUI() ? 3 : by, w: 80, h: L.backH, act: () => this.back() });
    return out;
  }
  update(dt) {
    this.t += dt;
    if (input.pressed('back') || input.pressed('pause')) { this.back(); return; }
    this.board.update(dt, this.items());
    if (pointer.down) { const it = this.board.items.find((q) => q.id.startsWith('w:') && pointer.down.x >= q.x && pointer.down.x <= q.x + q.w && pointer.down.y >= q.y && pointer.down.y <= q.y + q.h); if (it) this.board.focus = it.id; }
  }
  drawCell(id, r, f, down) {
    const w = ARSENAL[id], got = this.found(id), col = TIER_COLOUR[w.tier];
    rect(r.x, r.y + (down ? 1 : 0), r.w, r.h, got ? 'rgba(20,26,44,0.92)' : 'rgba(10,13,22,0.85)');
    frame(r.x, r.y + (down ? 1 : 0), r.w, r.h, got ? col : '#2a3046');
    if (got) rect(r.x + 1, r.y + 1, r.w - 2, 1, col);
    drawIcon(id, r.x + r.w / 2, r.y + Math.round(r.h / 2) - 4, { silhouette: !got });
    const name = got ? w.short : '???';
    text(name, r.x + r.w / 2, r.y + r.h - 8, got ? PAL.white : '#4a5068', 'center', null);
    if (this.fresh.has(id)) { const s = 'NEW!', bw = textWidth(s) + 4; rect(r.x + r.w - bw - 1, r.y + 2, bw, 8, PAL.green); text(s, r.x + r.w - bw + 1, r.y + 3, PAL.ink, 'left', null); }
    if (f) { const k = Math.floor(this.t * 4) % 2; frame(r.x - 1, r.y - 1, r.w + 2, r.h + 2, k ? PAL.white : PAL.yellow); }
  }
  drawDetail(L) {
    const id = (this.board.focus || '').startsWith('w:') ? this.board.focus.slice(2) : null;
    const x = 6, y = L.detailY, w = view.W - 12 - (touchUI() ? 0 : 92), h = L.detailH;
    drawPanel(x, y, w, h, 0.95);
    if (!id) { text('Pick a weapon to read about it', x + 10, y + 8, PAL.grey); return; }
    const d = ARSENAL[id], got = this.found(id), col = TIER_COLOUR[d.tier];
    rect(x + 6, y + 6, 54, h - 12, '#121a2e'); frame(x + 6, y + 6, 54, h - 12, got ? col : '#2a3046');
    drawIcon(id, x + 33, y + h / 2, { silhouette: !got, scale: 2 });
    const tx = x + 68;
    text(got ? d.name.toUpperCase() : 'NOT FOUND YET', tx, y + 7, got ? PAL.yellow : PAL.grey, 'left', PAL.ink);
    const tier = d.tier.toUpperCase();
    text(tier, x + w - 8, y + 7, col, 'right', PAL.ink);
    if (got) {
      const stats = `${UNIT[d.unit](d.ammo)}  ·  ${d.noise}${d.kind === 'melee' || d.melee ? '  ·  melee' : ''}`;
      text(stats, tx, y + 17, PAL.cyan, 'left', null);
      wrap(d.desc, w - (tx - x) - 8).slice(0, 2).forEach((ln, k) => text(ln, tx, y + 27 + k * 8, PAL.white, 'left', null));
    } else {
      const z = d.zones ? `zone ${d.zones.join(', ')}` : { common: 'any zone', uncommon: 'zone 2 down', rare: 'zone 3 down', legendary: 'zone 4 down' }[d.tier];
      text(`A ${d.tier} weapon, found ${z}.`, tx, y + 19, PAL.grey, 'left', null);
      text('Pick one up in a tower and it hangs here.', tx, y + 29, '#5a6070', 'left', null);
    }
  }
  draw() {
    backdrop(this.under, 0.9);
    const L = this.layout(), got = RACK_ORDER.filter((id) => this.found(id)).length;
    text('GUN RACK', 10, 9, PAL.orange, 'left', PAL.ink, 2);
    text(`${got} / ${RACK_ORDER.length} found`, touchUI() ? view.W - 96 : view.W - 10, 12, got ? PAL.green : PAL.grey, 'right');
    for (const t of ['common', 'uncommon', 'rare', 'legendary']) void t;
    this.board.draw();
    this.drawDetail(L);
  }
}
