// screens/workshop.js: the Roof Workshop (5 tabs, 20 purchases) and the
// crew card (weapon choice, Dead Man's Switch).
import { text, rect, frame, PAL, view, ctx2d, textWidth, img, wrap } from '../render.js';
import { input } from '../input.js';
import { Board, drawPanel, drawButton, promptLine, keycap, tapH, touchUI, TAP } from '../ui.js';
import { item, ui as uiArt, A, im } from '../assets.js';
import { portrait, faceCrop } from '../sprites.js';
import { drawHeroPose } from '../world.js';
import { audio } from '../audio.js';
import { painting } from './menus.js';
import { CATALOGUE, TABS, HERO_INFO, owned, visible, blocker, buy, nextBuy } from '../workshop.js';
import { lookOf, linesOf, jobOf, PERSONAS } from '../newcomers.js';
import { applyUnlocks, setDeadMans, kitHearts } from '../hooks.js';
import { HEROES, WEAPONS } from '../crew.js';
import { cosmetic as cr } from '../rng.js';

const backPressed = () => input.pressed('back') || input.pressed('pause');
const wsIcon = (id) => { const e = A.env?.ui?.workshop?.[id]; return e ? im(e.file) : null; };
const scIcon = (id) => { const e = A.env?.ui?.soundcheck?.[id]; return e ? im(e.file) : null; };

export class WorkshopScreen {
  constructor(app, { back, under }) {
    this.app = app; this.name = 'workshop'; this.back = back; this.under = under; this.t = 0;
    this.tab = 0; this.sel = null; this.sparks = []; this.flashT = 0; this.msg = null;
    this.board = new Board({ armAfter: 0.25 });
    this.board.onMove = (it) => { if (it?.cat) this.sel = it.cat; };
  }
  get slot() { return this.app.slot; }
  // issue #14: who a grenade is for: the survivor picked on the Roof
  who() { const T = this.app.tower; if (!T || T.fallen || T.won) return null; return this.under?.picked?.() || T.nextUp(); }
  get infoY() { return touchUI() ? 160 : 146; }
  list() { return CATALOGUE.filter((c) => c.tab === TABS[this.tab]); }
  setTab(i) { this.tab = (i + TABS.length) % TABS.length; this.sel = null; this.board.focus = `tab${this.tab}`; audio.play('ui'); } // focus follows the tab (it fell back to the first tab, so Weapons looked picked too)
  items() {
    const out = [];
    const W = view.W, tw = Math.floor((W - 16) / TABS.length);
    const T = touchUI(), th = tapH(15);
    TABS.forEach((n, i) => out.push({ id: `tab${i}`, label: n, x: 8 + i * tw, y: 22, w: tw - 3, h: th, act: () => this.setTab(i), draw: (r, f) => this.drawTab(r, f, i), silent: true }));
    const list = this.list();
    const cols = Math.min(4, list.length), cw = Math.min(112, Math.floor((W - 20) / Math.max(cols, 3)) - 4), ch = 46;
    const x0 = Math.round(W / 2 - (cols * (cw + 4)) / 2);
    list.forEach((c, i) => {
      const x = x0 + (i % cols) * (cw + 4), y = 26 + th + Math.floor(i / cols) * (ch + 4);
      out.push({ id: c.id, label: visible(this.slot, c) ? c.name : 'Secret', cat: c, x, y, w: cw, h: ch, act: () => { this.sel = c; this.board.setFocus('buy'); }, draw: (r, f, d) => this.drawCard(r, f, d), silent: false });
    });
    const s = this.sel || this.board.focused()?.cat || list[0];
    const why = s ? (visible(this.slot, s) ? blocker(this.slot, s, this.app.wallet(), this.who()) : 'Find this hero in a tower first') : 'Owned';
    out.push({ id: 'buy', label: why ? (why === 'Owned' ? 'Owned' : s.consumable && /, full$/.test(why) ? 'Full' : 'Can\'t buy yet') : `Buy for ${s.cost}`, x: W - 112, y: T ? this.infoY + 10 : 158, w: 100, h: tapH(18), disabled: !!why, act: () => this.purchase(s) });
    out.push({ id: 'back', label: 'Back', x: 10, y: T ? 268 - TAP() : 248, w: 70, h: tapH(16), act: () => this.back() });
    return out;
  }
  purchase(c) {
    if (!c || blocker(this.slot, c, this.app.wallet(), this.who())) return;
    const who = this.who();
    buy(this.slot, c, who);
    applyUnlocks(this.slot);
    // the Workshop's kit reaches the crew already on the roof
    const T = this.app.tower;
    if (T && c.kit === 'heart') for (const m of T.crew) if (m.status !== 'dead') { const mx = kitHearts(m, this.slot.unlocks.kit); m.hearts = Math.min(mx, m.hearts + 2); m.maxHearts = mx; }
    // an alternate weapon is put straight into that hero's hands (request 86:
    // "pick it on the crew card" was hard to find); the crew card swaps it back
    let equipped = null;
    if (T && c.tab === 'Weapons' && c.hero) for (const m of T.crew) if (m.hero === c.hero && m.status !== 'dead') { m.weapon = 'alt'; equipped = HERO_INFO[c.hero]?.name || equipped; }
    this.app.save();
    audio.sfx('workshop-buy', { vary: false });
    this.flashT = 0.5; this.msg = { s: c.consumable && who ? `Grenade: ${who.name} ${who.grenades}/3` : equipped ? `${c.name}: bought, and in ${equipped}'s hands!` : `${c.name}: bought!`, t: 3 };
    const r = this.board.get(c.id);
    if (r) for (let k = 0; k < 24; k++) this.sparks.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, vx: cr.range(-90, 90), vy: cr.range(-120, -20), life: cr.range(0.4, 0.9), c: cr.pick([PAL.yellow, PAL.white, PAL.orange]) });
    this.board.setFocus(c.id);
  }
  update(dt) {
    this.t += dt; this.flashT = Math.max(0, this.flashT - dt);
    if (this.msg && (this.msg.t -= dt) <= 0) this.msg = null;
    for (const p of this.sparks) { p.vy += 300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    this.sparks = this.sparks.filter((p) => p.life > 0);
    if (backPressed()) { this.back(); return; }
    if (input.pressed('tabL')) this.setTab(this.tab - 1);
    if (input.pressed('tabR')) this.setTab(this.tab + 1);
    this.board.update(dt, this.items());
    const f = this.board.focused();
    if (f?.cat) this.sel = f.cat;
  }
  drawTab(r, f, i) {
    const on = i === this.tab;
    rect(r.x, r.y, r.w, r.h, on ? '#3a2a1a' : 'rgba(10,13,22,0.85)');
    frame(r.x, r.y, r.w, r.h, f ? PAL.yellow : on ? PAL.orange : '#3a4258');
    if (on) rect(r.x + 1, r.y + r.h - 2, r.w - 2, 2, PAL.orange);
    const n = CATALOGUE.filter((c) => c.tab === TABS[i] && visible(this.slot, c) && !blocker(this.slot, c, this.app.wallet(), this.who())).length;
    text(TABS[i], r.x + r.w / 2, r.y + Math.round(r.h / 2) - 3, on || f ? PAL.yellow : PAL.white, 'center', PAL.ink);
    if (n) { rect(r.x + r.w - 6, r.y - 2, 7, 7, PAL.ink); rect(r.x + r.w - 5, r.y - 1, 5, 5, PAL.green); }
  }
  drawCard(r, f, d) {
    const c = r.cat, vis = visible(this.slot, c), own = owned(this.slot, c);
    const why = vis ? blocker(this.slot, c, this.app.wallet(), this.who()) : 'secret';
    const sel = this.sel === c;
    drawPanel(r.x, r.y + (d ? 1 : 0), r.w, r.h, own ? 0.7 : 0.95);
    if (f || sel) frame(r.x, r.y, r.w, r.h, f ? PAL.yellow : PAL.orange);
    const ic = wsIcon(c.icon);
    // the icon on a lit well (dark guns read), or a flat silhouette for a secret
    rect(r.x + 4, r.y + 5, 28, 28, '#2a3248'); frame(r.x + 4, r.y + 5, 28, 28, '#46506c');
    rect(r.x + 5, r.y + 6, 26, 1, '#56607e');
    if (ic) img(vis ? lit(ic) : shade(ic), r.x + 6, r.y + 7);
    else if (c.consumable) { const gi = item('common/grenade-icon'); if (gi?.img) { const g2 = ctx2d(); g2.save(); g2.imageSmoothingEnabled = false; g2.drawImage(gi.img, r.x + 10, r.y + 9, 16, 20); g2.restore(); } }
    // issue #13: a hero's alternate weapon says whose it is (their name over the weapon's) and wears their face bottom right
    const whose = c.tab === 'Weapons' && c.hero && vis;
    if (whose) ownerBadge(c.hero, r.x + r.w - 17, r.y + r.h - 17);
    // names wrap at spaces only ("Double-barrel" stays whole): the line runs to 4 px inside the frame
    let room = r.w - 43; // a 9 px margin to the card's border
    let nameLines = wrap(vis ? c.name : '???', room);
    if (nameLines.length > 2) { room = r.w - 38; nameLines = wrap(vis ? c.name : '???', room); }
    nameLines = nameLines.slice(0, 2);
    if (whose) { text(`${HERO_INFO[c.hero].name}'s`, r.x + 34, r.y + 6, PAL.orange); nameLines.forEach((l, k) => text(l, r.x + 34, r.y + 14 + k * 7, f ? PAL.yellow : PAL.white)); }
    else nameLines.forEach((l, k) => text(l, r.x + 34, r.y + 8 + k * 8, f ? PAL.yellow : PAL.white));
    const coin = scIcon('coins');
    if (c.consumable) { const w = this.who(); if (w) text(`${w.name} ${Math.min(3, w.grenades || 0)}/3`, r.x + 34, r.y + 22, (w.grenades || 0) >= 3 ? PAL.grey : PAL.white); } // one format in every state; full is neutral
    if (own) text('OWNED', r.x + 34, r.y + 31, PAL.green);
    else if (!vis) text('Secret hero', r.x + 34, r.y + 31, '#7a8098');
    else { if (coin) img(coin, r.x + 31, r.y + 27); text(String(c.cost), r.x + 49, r.y + 31, why ? (c.consumable && /, full$/.test(why) ? PAL.grey : '#c86a5a') : PAL.green); }
    // the owned check sits bottom right, clear of the name
    if (own) { const cy = r.y + r.h - 14, ox = whose ? -18 : 0; r = { ...r, w: r.w + ox }; rect(r.x + r.w - 12, cy, 7, 7, PAL.green); rect(r.x + r.w - 11, cy + 3, 2, 2, PAL.ink); rect(r.x + r.w - 9, cy + 4, 1, 1, PAL.ink); rect(r.x + r.w - 8, cy + 1, 1, 3, PAL.ink); }
  }
  draw() {
    painting('roof-hub', 0.6);
    // the workbench prop in front
    const wb = item('common/workbench')?.img;
    const g = ctx2d();
    if (wb) { g.save(); g.imageSmoothingEnabled = false; g.drawImage(wb, Math.round(view.W / 2 - 48), 270 - 62, 96, 62); g.restore(); }
    text('ROOF WORKSHOP', 10, 8, PAL.orange, 'left', PAL.ink, 2);
    const w = `${this.app.wallet()} supplies banked`;
    const coin = scIcon('coins');
    if (coin) img(coin, view.W - textWidth(w) - 28, 4);
    text(w, view.W - 10, 8, this.flashT > 0 && Math.floor(this.t * 20) % 2 ? PAL.yellow : PAL.green, 'right');
    // the next thing within reach: the cheapest one not owned yet
    const nb = nextBuy(this.slot);
    if (nb) { const short = nb.cost - this.app.wallet(); const ns = `Next: ${nb.name}, ${nb.cost}${short > 0 ? ` (${short} more)` : ''}`, nw = textWidth(ns) + 10; rect(view.W - 8 - nw, 249, nw, 13, 'rgba(10,13,22,0.85)'); text(ns, view.W - 13, 253, short > 0 ? PAL.grey : PAL.green, 'right', null); }
    if (input.family() !== 'touch') promptLine('{tabL} {tabR} change tab', 88, 254, PAL.grey);
    // the info bar: what the focused/selected thing does
    const s = this.sel || this.board.focused()?.cat || this.list()[0];
    const W = view.W;
    const iy = this.infoY, dy = iy - 146;
    drawPanel(10, iy, W - 130, 50, 0.95);
    if (s) {
      const vis = visible(this.slot, s);
      text(vis ? s.name : 'A secret hero\'s weapon', 18, 154 + dy, PAL.yellow);
      const desc = vis ? s.text : `Appears once you find ${HERO_INFO[s.hero]?.name} in a tower.`;
      // a grenade names its control for the device in hand, on a line of its own (no orphan word)
      const grenadeCtl = input.family() === 'touch' ? 'the grenade button' : input.label('grenade');
      (vis && s.consumable ? [desc, `Up to 3 each. Throw it with ${grenadeCtl}.`] : wrap(desc, W - 150).slice(0, 2)).forEach((l, k) => text(l, 18, 165 + dy + k * 9, PAL.white));
      const why = vis ? blocker(this.slot, s, this.app.wallet(), this.who()) : null;
      // issue #13: whose it is, said on the buy line, so nobody buys one not knowing
      const only = s.tab === 'Weapons' && s.hero && vis && !owned(this.slot, s) ? `For ${HERO_INFO[s.hero].name} only (and ${HERO_INFO[s.hero].name}-type newcomers)` : null;
      if (only) { ownerBadge(s.hero, W - 136, 152 + dy); }
      if (only && !(why && why !== 'Owned')) text(only, 18, 185 + dy, PAL.orange);
      else if (why && why !== 'Owned') text(only ? `${why} · ${HERO_INFO[s.hero].name} only` : why, 18, 185 + dy, s.consumable && /, full$/.test(why) ? PAL.grey : '#c86a5a');
      else if (s.tab === 'Weapons' && owned(this.slot, s)) text('Owned. Swap it on the Roof: the SWAP chip on their panel', 18, 185 + dy, PAL.green);
    }
    this.board.draw();
    // sparks never over a card's text (the right of its icon well)
    const cards = this.board.items.filter((i) => i.cat);
    for (const p of this.sparks) if (!cards.some((i) => p.x > i.x + 33 && p.x < i.x + i.w && p.y > i.y && p.y < i.y + i.h)) rect(p.x, p.y, 1, 1, p.c);
    if (this.msg) { const mw = textWidth(this.msg.s) + 14; const my = this.infoY + 54; rect(W / 2 - mw / 2, my, mw, 13, 'rgba(10,13,22,0.92)'); frame(W / 2 - mw / 2, my, mw, 13, PAL.green); text(this.msg.s, W / 2, my + 4, PAL.green, 'center', null); }
  }
}

// A hero's face, small (the portrait's face square at half size) in a frame: whose weapon this is.
function ownerBadge(hero, x, y) {
  const pi = portrait(hero);
  rect(x - 1, y - 1, 15, 15, PAL.ink);
  if (pi) { const g = ctx2d(), f = faceCrop(hero, 26); g.save(); g.imageSmoothingEnabled = true; g.drawImage(pi, f.sx, f.sy, f.sw, f.sh, x, y, 13, 13); g.restore(); }
  frame(x - 1, y - 1, 15, 15, PAL.orange);
}

// ------------------------------------------------------------ crew card
export class CrewCardScreen {
  constructor(app, { back, under, crewId }) {
    this.app = app; this.name = 'crewCard'; this.back = back; this.under = under; this.crewId = crewId; this.t = 0;
    this.board = new Board({ armAfter: 0.2 });
  }
  get c() { return this.app.tower?.crewById(this.crewId); }
  items() {
    const c = this.c, u = this.app.slot.unlocks;
    const x = Math.round(view.W / 2 - 40), out = [];
    const altOwned = u.weapons.includes(c.hero);
    const info = HERO_INFO[c.hero];
    const T = touchUI(), h = tapH(16), step = T ? h + 4 : 20;
    // request 89: say what it does ("Switch to: <the other weapon>"), shown only once the alternate is owned
    if (altOwned) out.push({ id: 'weapon', label: 'Switch to', value: () => (c.weapon === 'alt' ? info.sig : info.alt), x, y: T ? 148 : 150, w: 200, h,
      onSide: () => this.toggleWeapon(), act: () => this.toggleWeapon() });
    if (u.overload >= 3) out.push({ id: 'dms', label: "Dead Man's Switch", value: () => (c.deadMansOff ? 'off' : 'on'), x, y: (T ? 148 : 150) + step, w: 200, h, act: () => { c.deadMansOff = !c.deadMansOff; c.deadMans = !c.deadMansOff; setDeadMans(c.deadMans); this.app.save(); } });
    out.push({ id: 'back', label: 'Back', x, y: T ? 254 - h : 234, w: 90, h, act: () => this.back() });
    return out;
  }
  toggleWeapon() {
    const c = this.c;
    if (!this.app.slot.unlocks.weapons.includes(c.hero)) return;
    c.weapon = c.weapon === 'alt' ? 'sig' : 'alt';
    this.app.save();
    audio.sfx('pickup-weapon', { vol: 0.7 });
  }
  update(dt) { this.t += dt; if (!this.c || backPressed()) { this.back(); return; } this.board.update(dt, this.items()); }
  draw() {
    const c = this.c; if (!c) return;
    painting('roof-hub', 0.65);
    const info = HERO_INFO[c.hero], def = HEROES[c.hero];
    const W = view.W, px = Math.round(W / 2 - 200);
    drawPanel(px, 14, 400, 244, 0.96);
    // portrait (2x) and the sprite in its weapon colours
    const pi = portrait(lookOf(c));
    rect(px + 14, 26, 132, 132, PAL.ink);
    if (pi) { const g = ctx2d(); g.save(); g.imageSmoothingEnabled = false; g.drawImage(pi, px + 16, 28, 128, 128); g.restore(); }
    frame(px + 14, 26, 132, 132, PAL.orange);
    { const g = ctx2d(); g.save(); g.translate(px + 80, 240); g.scale(2, 2); drawHeroPose(lookOf(c), Math.floor(this.t / 2) % 2 ? 'shoot' : 'idle', 0, 0, 1, this.t, { variant: c.weapon === 'alt' ? 'alt' : 'base' }); g.restore(); rect(px + 40, 240, 80, 2, 'rgba(0,0,0,0.4)'); }
    const tx = Math.round(W / 2 - 40);
    text(c.name.toUpperCase(), tx, 26, PAL.yellow, 'left', PAL.ink, 2);
    const max = c.maxHearts ?? info.hearts * 2;
    for (let i = 0; i < max / 2; i++) heart(tx + i * 9, 44, Math.max(0, Math.min(2, c.hearts - i * 2)));
    text(c.status === 'ready' ? (c.aliveOnRoof ? 'Back on the roof' : 'Ready') : c.status, tx + (max / 2) * 9 + 6, 45, PAL.grey);
    let y = 58;
    const line = (a, b, col = PAL.white) => { text(a, tx, y, PAL.grey); const ls = wrap(b, 196); ls.forEach((l, k) => text(l, tx + 0, y + 9 + k * 8, col)); y += 13 + ls.length * 8; };
    const P = c.persona && PERSONAS[c.persona];
    if (P) {
      // a newcomer: whose kit they carry, with that hero's face
      const hp = portrait(c.hero);
      if (hp) { rect(tx, y - 2, 14, 14, PAL.ink); img(hp, tx + 1, y - 1, { sx: 30, sy: 14, sw: 12, sh: 12 }); frame(tx, y - 2, 14, 14, '#5a606e'); }
      text(`Fights like ${def.name}`, tx + 18, y + 2, PAL.orange); y += 16;
    }
    line('Special', `${info.special}: ${info.specialText}`);
    text('Signature takedown:', tx, y, PAL.grey); text(info.takedown, tx + textWidth('Signature takedown:') + 4, y, '#9ae8ff'); y += 12;
    const job = jobOf(c); // '' on a reserve name: the persona only lends its voice
    if (job !== '') line('Bio', job ? `${job}.` : info.bio);
    const say = linesOf(c)?.out;
    // the set-out line only where it fits above the weapon row
    if (say && y + 9 + wrap(`"${say}"`, 196).length * 8 <= 137) line('Setting out', `"${say}"`, PAL.cyan);
    if (!this.app.slot.unlocks.weapons.includes(c.hero)) { const full = `Alternate: ${info.alt}, in the Workshop`; text(textWidth(full) <= px + 392 - tx ? full : `Alternate: ${info.alt}`, tx, 140, '#8a8f9c'); }
    else text(`Carrying: ${c.weapon === 'alt' ? info.alt : info.sig}`, tx, 140, PAL.green);
    this.drawLoadout(c, def, tx);
    this.board.draw();
  }
  // fun pass: the weapon's loadout bars fill the card's lower right (it sat empty)
  drawLoadout(c, def, tx) {
    const w = WEAPONS[c.weapon === 'alt' ? def?.alt : def?.weapon];
    if (!w) return;
    const items = this.board.items || [];
    const below = items.filter((i) => i.id === 'weapon' || i.id === 'dms').reduce((m, i) => Math.max(m, i.y + i.h), 160);
    const back = items.find((i) => i.id === 'back');
    const y0 = below + 7, room = (back ? back.y : 234) - y0 - 4;
    if (room < 26) return;
    const step = Math.min(10, Math.floor(room / 3));
    const tag = weaponBars(w, tx, y0, step);
    if (tag) text(tag, tx + 168, y0 + 1, w.silent ? PAL.cyan : PAL.yellow);
    // a short-reach weapon says so, with what it does (Patch's paddles)
    const say = w.jolt && HERO_INFO[c.hero]?.[c.weapon === 'alt' ? 'altText' : 'sigText'];
    if (say) {
      const ls = wrap(`${say}.`, 230), yy = y0 + step * 3 + 1, bottom = (back ? back.y : 234) - 2;
      if (yy + ls.length * 8 - 1 <= bottom) ls.forEach((l, k) => text(l, tx, yy + k * 8, /stay close/.test(l) ? PAL.yellow : PAL.white));
      else text('Stay close', tx + 168, y0 + step + 1, PAL.yellow); // no room (a phone): the short reach at least
    }
  }
}
// The Power / Rate / Range bars for a weapon (the crew card, and the Roof's
// loadout card at a smaller size). Returns the weapon's trait (Silent, Spread...).
export function weaponBars(w, x, y0, step, { lw = 40, segs = 12, seg = 10, h = 6 } = {}) {
  const power = (w.dmg * (w.pellets || 1) * (w.burst || 1) + (w.pierce ? 1 : 0) + (w.lob ? w.lob.r / 12 : 0) + (w.chain ? 2 : 0)) / 8;
  const stats = [['Power', power], ['Rate', (1 / w.cd) / 8], ['Range', w.range / 300]];
  const bw = segs * seg;
  stats.forEach(([n, v], i) => {
    const y = y0 + i * step, bx = x + lw, k = Math.max(0.08, Math.min(1, v));
    text(n, x, y + (h >= 6 ? 1 : 0), PAL.grey);
    rect(bx, y, bw, h, '#1a1e2a'); frame(bx - 1, y - 1, bw + 2, h + 2, '#3a4258');
    // chunky segments, filling in this weapon's colour ramp
    const n2 = Math.round(k * segs);
    for (let j = 0; j < n2; j++) rect(bx + j * seg, y, seg - 1, h, j >= segs * 0.75 ? PAL.yellow : PAL.orange);
  });
  return w.silent ? 'Silent' : w.pierce ? 'Pierces' : w.lob ? 'Lobs' : w.pellets > 1 ? 'Spread' : w.chain ? 'Chains' : w.jolt ? (w.jolt.ring ? 'Shock ring' : 'Jolts') : '';
}
// cached copies of a workshop icon: with a light rim (lit) or as one flat colour (shade)
const cache = new Map();
function recolour(src, key, fn) {
  const k = `${key}:${src.src || ''}`;
  if (cache.has(k)) return cache.get(k);
  if (!src.width) return src;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); fn(g, src);
  cache.set(k, c);
  return c;
}
const lit = (src) => recolour(src, 'lit', (g, s) => {
  // a 1 px pale rim round the shape, then the icon itself
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(s, dx, dy);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(200,210,235,0.55)'; g.fillRect(0, 0, s.width, s.height);
  g.globalCompositeOperation = 'source-over'; g.drawImage(s, 0, 0);
});
const shade = (src) => recolour(src, 'shade', (g, s) => {
  g.drawImage(s, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#4a5068'; g.fillRect(0, 0, s.width, s.height);
});
function heart(x, y, v) {
  const shape = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || (v === 1 && i < 4) ? PAL.red : '#3a2030'); });
}
