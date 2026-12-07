// screens/menus.js: title, roof, signal lost, pause, elevator/roof-door
// transitions, Tower Fallen and The Street. All drawn in code over
// backgrounds made of shapes (milestone 2 brings the paintings).
import { text, rect, frame, PAL, view, snapshot, ctx2d, textWidth, img, wrap, disc } from '../render.js';
import { input } from '../input.js';
import { Menu, Board, nearest, touchUI, TAP, button, pointer, hit, drawPanel, promptLine, buttonsShownPush, PressGate, waitDots } from '../ui.js';
import { affordable, HERO_INFO, VEND_COST, vendBlocker, vendHalves } from '../workshop.js';
import { bg, ui as uiArt, tile, item, im } from '../assets.js';
import { drawFrame, portrait, anim, frameAt, charDef, sheetOf, handPoint } from '../sprites.js';
import { drawHeroPose } from '../world.js';
import { audio } from '../audio.js';
import { HEROES, WEAPONS, HEAVY } from '../crew.js';
import { lookOf, linesOf } from '../newcomers.js';
import { weaponBars } from './workshop.js';
import { HEIGHT_NAMES } from '../consts.js';
import { drawFloorStrip } from './map.js';
import { hintsOn, setHints } from '../settings.js';
import { cosmetic as cr } from '../rng.js';
import { respawnsActive } from '../respawn.js';
import { titleCorner, drawTitleCorner } from './app.js';
import { roofLine, fallenLine, carriedBy, commitReveal, boardLine } from '../convoy.js';
import { floorSet, screenSet } from '../soundsets.js';
import { say, drawOnAir, STRIP_W, STRIP_H } from '../onair.js';
import { spanner, PART_COL } from '../convoyart.js';

// Paintings are 600x270 with the important part in the centre 480.
export function painting(id, dim = 0) {
  const i = bg(id);
  const ox = Math.round((view.W - 600) / 2);
  if (i) img(i, ox, 0); else rect(0, 0, view.W, 270, PAL.navy);
  if (dim) rect(0, 0, view.W, 270, `rgba(5,7,12,${dim})`);
  return ox;
}
// People standing in a painting are drawn at the painting's scale: the roof,
// the street and the title were painted at a closer "camera" than the 1x game
// sprites (the roof's stairwell door is 92 px tall, a hero 27), so the crew on
// the Roof and the run to its door are drawn at 2x, whole pixels, crisp.
export const PS = 2;
// The radio crate in roof-hub (painting px): the crew stand round it on the
// roof floor, the front row at FLOOR.
const CRATE = { x: 302, top: 199, base: 232 }, FLOOR = 246;
// Where the crew stand round the crate, front first: the picked survivor in
// front, the rest a step back on either side, inside x0..x1 (screen px).
function huddle(ox, n, x0 = -Infinity, x1 = Infinity) {
  const half = 9 * PS; // half a body
  const cx = Math.round(Math.max(x0 + half, Math.min(x1 - half, ox + CRATE.x)));
  const slots = [[0, FLOOR], [-32, FLOOR - 6], [32, FLOOR - 6], [-54, FLOOR - 10], [54, FLOOR - 10], [-14, FLOOR - 13], [16, FLOOR - 14], [-38, FLOOR - 16]];
  const out = [];
  for (const [dx, y] of slots) {
    if (out.length >= n) break;
    if (cx + dx - half < x0 - 4 || cx + dx + half > x1 + 4) continue;
    out.push({ x: cx + dx, y });
  }
  return out;
}

// The logo, drawn in code with the bundled font: a hard 80s drop shadow.
export function logo(y, t = 0) {
  const cx = view.W / 2;
  text('DOWN WITH', cx, y, PAL.white, 'center', PAL.ink, 2);
  const s = 'THE DEAD';
  // thick outline, then a red drop, then the orange face with a yellow top
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [3, 3], [4, 4]]) text(s, cx + dx, y + 16 + dy, dx > 2 ? PAL.red : PAL.ink, 'center', null, 4);
  text(s, cx, y + 16, PAL.orange, 'center', null, 4);
  const g = ctx2d();
  g.save(); g.beginPath(); g.rect(0, y + 16, view.W, 8); g.clip(); text(s, cx, y + 16, PAL.yellow, 'center', null, 4); g.restore();
  // a glint that sweeps across now and then
  const k = (t % 4) / 0.6;
  if (k < 1) { const w = textWidth(s, 4, true); const gx = cx - w / 2 + k * w; g.save(); g.beginPath(); g.rect(gx, y + 14, 3, 24); g.clip(); text(s, cx, y + 16, PAL.white, 'center', null, 4); g.restore(); }
}
// CRT text box (radio screen)
function crt(x, y, w, h, t) {
  drawPanel(x - 6, y - 6, w + 12, h + 12);
  rect(x, y, w, h, '#06120c');
  for (let yy = y + ((t * 20) | 0) % 3; yy < y + h; yy += 3) rect(x, yy, w, 1, 'rgba(0,0,0,0.35)');
}
function staticNoise(x, y, w, h, n, a = 0.5) {
  for (let i = 0; i < n; i++) rect(x + cr.int(0, w - 1), y + cr.int(0, h - 1), cr.int(1, 3), 1, cr.chance(0.5) ? `rgba(200,210,230,${a})` : `rgba(20,26,46,${a + 0.1})`);
}
const ARM_AFTER = 0.6, ARM_QUIET = 0.3; // the Roof takes a pick only after this
const ACTIONS_ANY = () => ['confirm', 'jump', 'fire', 'kick', 'use', 'left', 'right', 'up', 'down', 'special', 'back', 'pause', 'navU', 'navD', 'navL', 'navR'].some((a) => input.pressed(a));

export class TitleScreen {
  constructor(app) {
    this.app = app; this.name = 'title'; this.t = 0; this.started = false; this.musicOn = false;
    const last = app.saves.last();
    const sm = last ? app.saves.list().find((r) => r.id === last)?.summary : null;
    const items = [];
    if (last) items.push({ label: sm?.inTower ? `Continue: floor ${Math.max(1, sm.deepest)} of ${sm.floors}` : 'Continue', act: () => app.resumeSlot(last) });
    // a first visit (nothing saved): New Game leads, and Load (three empty slots) isn't offered
    const any = app.saves.list().some((r) => !r.empty);
    if (any) items.push({ label: 'Load', act: () => app.open('load') });
    items.push({ label: 'New Game', act: () => app.newGame() });
    items.push({ label: 'Settings', act: () => app.open('settings') });
    this.menu = new Menu(items, { x: () => view.W / 2, y: 136, w: 176, h: 16, gap: 4, armAfter: 0.3, touch: { cols: 2, w: 150, y: 128, order: ['Continue', 'New Game'], wide: last ? ['Continue', 'New Game'] : [] } }); // phones: Continue and New Game full width, Load and Settings side by side
  }
  // the corner (top left): empty now; Install is in Settings > App (screens/app.js)
  corner() { return titleCorner(); }
  update(dt) {
    this.t += dt;
    const corner = this.corner();
    if (this.cornerFocus && !corner.some((c) => c.id === this.cornerFocus)) { this.cornerFocus = null; this.menu.focus = this.menuFocus ?? 0; } // it went (installed)
    // a tap on the corner is its own (it doesn't start the game or press the menu)
    if (pointer.down) { const c = corner.find((q) => hit(q, pointer.down)); if (c) { this.cornerDown = c.id; pointer.down = null; } }
    if (pointer.up && this.cornerDown) {
      const c = corner.find((q) => q.id === this.cornerDown); this.cornerDown = null;
      const ok = c && hit(c, pointer.up); pointer.up = null;
      if (ok) { audio.play('select'); c.act(); }
    }
    if (!pointer.held) this.cornerDown = null;
    // the title music (and the crowd under the logo) start the moment they're in; until then the
    // prompt waits (a browser plays nothing before the first press anyway), "…" after about a second
    if (!this.musicOn && audio.ready(screenSet.title())) {
      this.musicOn = true;
      if (this.app.screen === this) { audio.music('music-title'); audio.loop('horde-loop', true, 0.45); }
    }
    if (!this.started) {
      if (!this.musicOn) { this.waitT = (this.waitT || 0) + dt; pointer.up = null; return; }
      if (ACTIONS_ANY() || pointer.up) { this.started = true; audio.start(); input.block(); pointer.up = null; }
      return;
    }
    // keys and pads: up from the menu's top row reaches the corner; down (or back) returns
    if (this.cornerFocus) {
      const c = corner.find((q) => q.id === this.cornerFocus), n = input.nav();
      if (n === 'down' || n === 'right' || input.pressed('back')) { this.cornerFocus = null; this.menu.focus = this.menuFocus ?? 0; audio.play('ui'); }
      else if (input.pressed('confirm')) { audio.play('select'); c.act(); }
      input.eat('nav', 'confirm', 'back');
      if (!this.corner().length) { this.cornerFocus = null; this.menu.focus = this.menuFocus ?? 0; }
    } else if (corner.length && input.nav() === 'up') {
      const rs = this.menu.rects(), cur = rs[this.menu.focus];
      if (cur && cur.y <= Math.min(...rs.map((r) => r.y))) { this.cornerFocus = corner[0].id; this.menuFocus = this.menu.focus; this.menu.focus = -1; this.menu.keyUsed = true; audio.play('ui'); input.eat('nav'); }
    }
    this.menu.update(dt);
    if (this.cornerFocus && this.menu.focus !== -1) this.cornerFocus = null; // a tap on the menu took the focus back
  }
  draw() {
    const ox = painting('title');
    // the horde at the tower's foot shuffles (sprites over the painting)
    const T = this.t;
    for (let i = 0; i < 14; i++) {
      const kind = i % 7 === 3 ? 'runner' : i % 9 === 5 ? 'bloater' : 'shambler';
      const dir = i % 2 ? 1 : -1;
      const x = ox + ((i * 47 + T * (6 + (i % 4) * 2) * dir) % 640 + 640) % 640 - 20;
      drawFrame(kind, 'walk', frameAt(anim(kind, 'walk'), T * 0.8 + i * 0.37), x, 272 + (i % 3), dir, { variant: i % 5 === 0 ? 'party1' : 'base' });
    }
    // the mast light on the tower blinks
    if (Math.floor(T * 1.5) % 2) rect(ox + 340, 6, 3, 3, '#ff3a2a');
    const g = ctx2d();
    g.fillStyle = 'rgba(5,7,12,0.55)'; g.fillRect(0, 0, view.W, 72);
    g.fillStyle = 'rgba(5,7,12,0.3)'; g.fillRect(0, 72, view.W, 10);
    logo(24, T);
    if (!this.started && !this.musicOn) { if (this.waitT > 1) waitDots(); }
    else if (!this.started) {
      const s = this.app.touch ? 'Tap to start' : 'Press any key or button';
      if (!this.app.touch && input.padConnected === false) { /* browsers reveal a controller only after a press */ }
      const w = textWidth(s) + 16;
      rect(view.W / 2 - w / 2, 154, w, 13, 'rgba(10,13,22,0.85)');
      // a pulse, not a blink: the plate is never empty
      text(s, view.W / 2, 158, Math.floor(T * 2) % 2 === 0 ? PAL.yellow : PAL.orange, 'center');
    } else this.menu.draw();
    drawTitleCorner(this.corner(), this.cornerFocus, this.cornerDown && pointer.held ? this.cornerDown : null);
    // no credit line here: credits live on the Credits screen (Settings > Credits)
  }

}
export class RoofScreen {
  // Every time the Roof comes up (a new game, after a death, after riding back
  // up) the player picks who goes: the crew strip has the focus, with the next
  // in line highlighted. Moving onto a card picks them; a press on the picked
  // card (or "Send <Name>") sends them. Presses only count once the Roof has
  // been up a moment and nothing has been pressed for a beat, so a held or
  // mashed button (or the press that skipped Signal Lost) never sends anyone.
  constructor(app) {
    this.app = app; this.name = 'roof'; this.t = 0; this.lastPress = -1;
    const T = app.tower;
    this.choice = 0; // index into ready crew: the next in line
    this.landings = [0, ...T.landingsPowered.slice().sort((a, b) => a - b)];
    this.land = this.landings.length - 1; // the deepest preselected
    const first = this.ready[0];
    this.board = new Board({ armAfter: 0, focus: first ? `crew:${first.id}` : 'send' });
    this.board.nav = (d) => this.navTo(d);
    this.board.onMove = (it) => { if (it?.card) this.choice = it.k; };
    this.flash = new Set(T.lastSummary ? T.lastSummary.newRooms : []);
  }
  get ready() { return this.app.tower.ready(); }
  // back from the Workshop, a crew card, the map...: focus goes back to the picked survivor, so the prompt's
  // "{confirm} send" is true again (it stayed on the button that opened the screen)
  onReturn() { const it = this.cardItems()[this.choice]; if (it) this.board.focus = it.id; }
  // armed: up 0.6 s, and 0.3 s since the last press (mashing keeps it shut)
  armed() { return this.t >= ARM_AFTER && this.t - this.lastPress >= ARM_QUIET; }
  picked() { return this.ready[this.choice] || null; }
  card() { const c = this.picked(); if (c) this.app.open('crewCard', { crewId: c.id }); }
  send() {
    const c = this.picked();
    if (!c || !this.armed()) return;
    this.app.sendOut(c.id, this.landings[this.land]);
  }
  // A key or pad press on the picked card sends them. A tap only sends on a
  // second tap of a card the first tap picked (the next in line is preselected,
  // so a first tap on it used to send at once); the card pulses "tap again".
  pick(k) {
    const tap = !!pointer.up;
    if (k === this.choice && (!tap || this.tapReady === k)) { if (this.armed()) this.tapReady = null; this.send(); return; }
    this.choice = k; this.board.focus = this.cardItems()[k]?.id ?? this.board.focus;
    this.tapReady = tap ? k : null;
  }
  // focus moves along the crew strip, up (or right off its end) to Send,
  // and from the buttons back down or left to the picked survivor
  navTo(d) {
    const b = this.board, cur = b.focused(), cards = b.items.filter((i) => i.card), menu = b.items.filter((i) => !i.card);
    if (cur?.card) {
      const k = cards.indexOf(cur);
      if (d === 'left' && k > 0) b.focus = cards[k - 1].id;
      else if (d === 'right' && k < cards.length - 1) b.focus = cards[k + 1].id;
      else if (d === 'up' || d === 'right') b.focus = 'send';
      else return false;
      return true;
    }
    const nx = nearest(menu, cur, d);
    if (nx) { b.focus = nx.id; return true; }
    if ((d === 'left' || d === 'down') && cards[this.choice]) { b.focus = cards[this.choice].id; return true; }
    return false;
  }
  // the crew strip: front and centre in the space left of the buttons
  layout() {
    const touch = touchUI(), W = view.W;
    const rd = this.ready, dead = this.app.tower.crew.filter((c) => c.status === 'dead');
    const BL = touch ? W - 92 - 86 : W - 170, gap = 6, minW = Math.max(34, touch ? TAP() : 0);
    // the strip stops short of the radio crate, where the crew stand at 2x; a
    // bigger crew takes all but room for the picked survivor beside the crate,
    // and only a crew too big even for that (7+ ready) takes the old width
    const crate = Math.round((W - 600) / 2) + CRATE.x, fits = (r) => rd.length * (minW + gap) - gap <= r - L;
    const L = 8;
    let R = Math.min(BL - 8, crate - 52);
    if (!fits(R)) R = BL - 8 - 52;
    if (!fits(R)) R = BL - 8;
    const avail = R - L;
    let shownDead = dead.length, n = rd.length + shownDead, cw = 50;
    if (n * (cw + gap) - gap > avail) cw = Math.max(minW, Math.floor((avail + gap) / n - gap));
    while (shownDead > 0 && n * (cw + gap) - gap > avail) { shownDead--; n--; }
    const total = n * (cw + gap) - gap, x0 = Math.round(L + (avail - total) / 2), y = 210, h = 50;
    // issue #9: the vending machine stands at the stage's right end; the crew huddle left of it
    const sx0 = Math.min(R, x0 + total) + 6, sx1 = BL - 4, vend = { x: sx1 - 22, base: FLOOR - 2 };
    return { cw, gap, x0, y, h, rd, dead: dead.slice(0, shownDead), hidden: dead.length - shownDead, stage: { x0: sx0, x1: Math.max(sx0 + 40, sx1 - 44) }, vend };
  }
  cardItems() {
    const { cw, gap, x0, y, h, rd } = this.layout();
    return rd.map((c, k) => ({ id: `crew:${c.id}`, card: true, k, label: c.name, x: x0 + k * (cw + gap), y, w: cw, h,
      act: () => this.pick(k), draw: (r, f, down) => this.drawCard(c, r, f, down) }));
  }
  items() {
    const touch = touchUI(), W = view.W, c = this.picked();
    const defs = [
      { id: 'send', label: c ? `Send ${c.name}` : 'Send', act: () => this.send(), disabled: !c },
      { id: 'start', label: 'Start', value: () => (this.landings[this.land] ? `Elevator to ${this.landings[this.land]}` : 'Roof door'), onSide: (d) => { this.land = (this.land + d + this.landings.length) % this.landings.length; }, act: () => { this.land = (this.land + 1) % this.landings.length; }, disabled: this.landings.length < 2 },
      { id: 'card', label: 'Crew card', act: () => this.card() },
      { id: 'workshop', label: 'Workshop', act: () => this.app.open('workshop'), hasBadge: affordable(this.app.slot) },
      { id: 'rack', label: 'Gun Rack', act: () => this.app.open('gunRack'), newBadge: (this.app.slot.rackNew || []).length > 0 },
      { id: 'map', label: 'Map', act: () => this.app.openMap() },
      // towers with the convoy: the Convoy board (Tower stats is its second page); older towers keep Tower stats
      this.app.tower.parts ? { id: 'stats', label: 'Convoy', act: () => this.app.open('convoy') } : { id: 'stats', label: 'Tower stats', act: () => { this.stats = true; input.block(); } },
      { id: 'quit', label: 'Save and quit', act: () => this.app.saveAndQuit() },
    ];
    if (!touch) defs.forEach((d, i) => Object.assign(d, { x: W - 170, y: 133 + i * 17, w: 160, h: 16 }));
    else {
      // two columns of tap-sized buttons on the right; Send, Start and Save and quit span both
      const h = TAP(), g = 4, cw = 84, left = Math.round(W - 92 - (2 * cw + g) / 2), tw = 2 * cw + g;
      let row = 0, col = 0;
      for (const d of defs) {
        const wide = d.id === 'send' || d.id === 'start';
        if (wide) { if (col) { row++; col = 0; } Object.assign(d, { x: left, y: 22 + row * (h + g), w: tw, h }); row++; continue; }
        Object.assign(d, { x: left + col * (cw + g), y: 22 + row * (h + g), w: cw, h });
        if (++col === 2) { col = 0; row++; }
      }
    }
    // the picked survivor's weapon row on the card: tap (or focus and press) to swap
    const sw = c && this.canSwap(c) && weaponRow;
    const swap = sw ? [{ id: 'swap', label: `Swap to ${c.weapon === 'alt' ? HERO_INFO[c.hero].sig : HERO_INFO[c.hero].alt}`, x: sw.x, y: sw.y, w: sw.w, h: sw.h, act: () => this.swapWeapon(c), draw: () => {} }] : [];
    // issue #9: the vending machine on the roof: a tap (or focus and press) buys the picked survivor a heart
    const V = this.layout().vend, vb = vendBlocker(c, this.app.wallet());
    const vend = [{ id: 'vend', label: vb ? `Snacks: ${vb}` : `Snacks: ${VEND_COST} = ½ heart`, x: V.x - 20, y: V.base - 66, w: 40, h: 66, act: () => this.vend(), draw: (r, f) => this.drawVend(r, f) }];
    return [...this.cardItems(), ...swap, ...vend, ...defs];
  }
  // the radio screen's floors: the wheel or a drag scrolls them, a tap opens the Map there
  monitorInput() {
    const m = this.mon; if (!m) return;
    const inMon = (p) => p && p.x >= m.x0 && p.x <= m.x1 && p.y >= m.y0 && p.y <= m.y1;
    if (pointer.wheel && inMon(pointer)) { this.monWheel = (this.monWheel || 0) + pointer.wheel; while (Math.abs(this.monWheel) >= 40) { this.monScroll = (this.monScroll || 0) + Math.sign(this.monWheel); this.monWheel -= Math.sign(this.monWheel) * 40; } pointer.wheel = 0; }
    if (pointer.down && inMon(pointer.down)) { this.monDrag = { y: pointer.down.y, s: this.monScroll || 0, moved: false }; pointer.down = null; }
    if (this.monDrag && pointer.held) { const d = Math.round((this.monDrag.y - pointer.y) / 12); if (d) this.monDrag.moved = true; this.monScroll = this.monDrag.s + d; }
    if (this.monDrag && pointer.up) { const tap = !this.monDrag.moved; this.monDrag = null; pointer.up = null; if (tap) this.app.openMap(); }
  }
  canSwap(c) { return !!c && this.app.slot.unlocks.weapons.includes(c.hero); }
  // issue #9: a heart for the survivor about to be sent, VEND_COST supplies
  vend() {
    const c = this.picked(), why = vendBlocker(c, this.app.wallet());
    if (why) { this.vendMsg = { s: why, t: 2, bad: true }; audio.play('ui'); return; }
    // up to a heart, 5 supplies a half heart healed (as many halves as the wallet and the hearts allow)
    const n = Math.min(vendHalves(c), Math.floor(this.app.wallet() / VEND_COST));
    this.app.slot.supplies -= n * VEND_COST;
    c.hearts += n;
    this.vendT = 0.9; this.vendMsg = { s: `${c.name}: +${n === 2 ? '1 heart' : '½ heart'} (${n * VEND_COST})`, t: 2 };
    audio.sfx('vending-buy', { vary: false });
    this.app.save();
  }
  drawVend(r, f) {
    const it = item(this.vendT > 0 ? 'roof/vending-machine-on' : 'roof/vending-machine') || item('roof/vending-machine');
    if (f) frame(r.x - 2, r.y - 2, r.w + 4, r.h + 4, PAL.yellow);
    // the price on a tag on its front (or a red "full" / "not for me" while that's why)
    const why = vendBlocker(this.picked(), this.app.wallet()), s = `${VEND_COST} = ½♥`; // one unit everywhere: 5 for a half heart
    rect(r.x + r.w / 2 - 17, r.y + r.h - 13, 34, 9, 'rgba(10,13,22,0.9)');
    text(s, r.x + r.w / 2, r.y + r.h - 11, why ? '#c86a5a' : PAL.green, 'center', null);
    if (f || this.vendMsg) {
      const m = this.vendMsg ? this.vendMsg.s : why || `${VEND_COST} = ½ heart`;
      // ends at the machine's right edge (the buttons are just right of it); never starts on the crew cards: wraps to two lines instead
      const left = Math.max(4, this.layout().stage.x0 - 2), lines = textWidth(m) + 8 > r.x + r.w - left ? wrap(m, r.x + r.w - left - 8).slice(0, 2) : [m];
      const w = Math.max(...lines.map((l) => textWidth(l))) + 8, mx = Math.max(left, r.x + r.w - w), h = 3 + lines.length * 8;
      rect(mx, r.y + r.h + 2, w, h, 'rgba(10,13,22,0.92)');
      lines.forEach((l, k) => text(l, mx + 4, r.y + r.h + 4 + k * 8, this.vendMsg?.bad || (!this.vendMsg && why) ? '#c86a5a' : PAL.green, 'left', null));
    }
    void it;
  }
  swapWeapon(c) {
    if (!this.canSwap(c)) return;
    c.weapon = c.weapon === 'alt' ? 'sig' : 'alt';
    this.app.save();
    audio.sfx('pickup-weapon', { vol: 0.7 });
  }
  // Kilowatt, once per arrival on the Roof (never again on Continue: the arrival is
  // spent and saved): at most one line, in the ON AIR strip under the monitor. The
  // first Roof after her reveal opens the Convoy board by itself, once; closing it
  // re-arms the Send lock. Her line never holds up Send.
  goOnAir() {
    const app = this.app, l = roofLine(app.tower, app.slot);
    if (!l) return false;
    app.save();
    // issue #16: the board no longer opens by itself (it confused more than it showed); her line still plays,
    // and progress shows in play as each part goes down the hatch (the stow card)
    const board = (b) => { if (b.id) say(b); };
    if (l.board) { board(l); return false; }
    // her reveal was cut short in play: she says it again here; once it has played through she has
    // introduced herself, and the board opens (if the Roof is still up)
    if (l.reveal) { say(l, { onEnd: (ok) => { if (!ok || !commitReveal(app.tower, app.slot)) return; const b = boardLine(app.tower); app.save(); if (b && app.screen === this) board(b); } }); return false; }
    say(l);
    return false;
  }
  update(dt) {
    this.t += dt; this.vendT = Math.max(0, (this.vendT || 0) - dt); if (this.vendMsg && (this.vendMsg.t -= dt) <= 0) this.vendMsg = null;
    // the picked survivor's first floor loads next (Send waits for it)
    const pk = this.picked();
    if (pk && pk.id !== this.prefetched) { this.prefetched = pk.id; audio.prefetch(floorSet(this.app.tower, this.landings[this.land] || 1, pk)); }
    if (!this.aired) { this.aired = true; if (this.goOnAir()) return; }
    if (this.stats) { if (['confirm', 'back', 'pause', 'jump', 'kick'].some((a) => input.pressed(a)) || pointer.up) { this.stats = false; input.block(); pointer.up = null; } return; }
    if (!this.ready.length) return;
    this.choice = Math.min(this.choice, this.ready.length - 1);
    // not armed yet: a press (or a tap that starts now) only keeps it shut
    if (!this.armed()) {
      if (['confirm', 'jump', 'fire', 'kick', 'use'].some((a) => input.pressed(a)) || pointer.down) this.lastPress = this.t;
      pointer.down = null;
    }
    this.board.armAfter = this.armed() ? 0 : Infinity;
    this.monitorInput();
    this.board.update(dt, this.items());
    if (this.app.screen === this && input.pressed('map')) this.app.openMap();
  }
  // one crew card: portrait, name, hearts. The picked one is framed in yellow
  // with an arrow over it; the focused one glows (a press on it sends them).
  drawCard(c, r, f, down) {
    const sel = this.ready[this.choice] === c, dy = down ? 1 : 0;
    drawPanel(r.x - 2, r.y - 2 + dy, r.w + 4, r.h + 4, sel ? 1 : 0.85);
    if (sel) frame(r.x - 2, r.y - 2 + dy, r.w + 4, r.h + 4, PAL.yellow);
    if (f) { const k = Math.floor(this.t * 4) % 2; frame(r.x - 3, r.y - 3 + dy, r.w + 6, r.h + 6, k ? PAL.white : PAL.orange); }
    const pi = portrait(lookOf(c)), sw = Math.min(46, r.w - 4);
    if (pi) img(pi, r.x + 2, r.y + 2 + dy, { sx: 12 + ((46 - sw) >> 1), sy: 4, sw, sh: 32 });
    rect(r.x + 1, r.y + 33 + dy, r.w - 2, 16, 'rgba(10,13,22,0.85)');
    text(c.name, r.x + r.w / 2, r.y + 36 + dy, sel ? PAL.yellow : PAL.white, 'center');
    const nh = Math.ceil(c.hearts / 2), step = Math.min(8, Math.floor((r.w - 4) / Math.max(1, nh)));
    for (let k = 0; k < nh; k++) heartIcon(r.x + r.w / 2 - (nh * step) / 2 + k * step + 1, r.y + 44 + dy, c.hearts - k * 2 >= 2 ? 2 : 1);
    // (request 93: no "TAP AGAIN" over the portrait; a second tap, or Send, still sends)
    if (sel) { const by = r.y - 9 + Math.round(Math.sin(this.t * 5) * 1.5); const cx = Math.round(r.x + r.w / 2); rect(cx - 3, by, 7, 1, PAL.yellow); rect(cx - 2, by + 1, 5, 1, PAL.yellow); rect(cx - 1, by + 2, 3, 1, PAL.yellow); rect(cx, by + 3, 1, 1, PAL.yellow); }
  }
  // fun pass: the roof is alive. Searchlights sweep the sky, a helicopter crosses now
  // and then, the mast beacon pulses, the fire across the street throws embers and the
  // door lamp buzzes. All cosmetic (the clock and the cosmetic stream).
  atmosphere(ox) {
    const g = ctx2d(), t = this.t;
    // searchlights from the city, slow and pale
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [bx, sp, ph] of [[ox + 236, 0.23, 0], [ox + 486, 0.17, 2.1], [ox + 140, 0.13, 4]]) {
      const a = -Math.PI / 2 + Math.sin(t * sp + ph) * 0.55, len = 260;
      const ex = bx + Math.cos(a) * len, ey = 150 + Math.sin(a) * len, wv = 16;
      const gr = g.createLinearGradient(bx, 150, ex, ey);
      gr.addColorStop(0, 'rgba(190,210,255,0.16)'); gr.addColorStop(1, 'rgba(190,210,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(bx - 2, 150); g.lineTo(ex - Math.sin(a) * wv, ey + Math.cos(a) * wv); g.lineTo(ex + Math.sin(a) * wv, ey - Math.cos(a) * wv); g.lineTo(bx + 2, 150); g.fill();
    }
    // the mast beacon and the fire's glow
    const pulse = (Math.sin(t * 3) + 1) / 2;
    disc(ox + 353, 30, 7 + Math.round(pulse * 3), `rgba(255,60,40,${(0.12 + pulse * 0.18).toFixed(2)})`);
    const fl = 0.5 + 0.5 * Math.sin(t * 13) * Math.sin(t * 7.3);
    disc(ox + 397, 160, 12 + Math.round(fl * 3), `rgba(255,138,42,${(0.08 + fl * 0.08).toFixed(2)})`);
    g.restore();
    // the door lamp buzzes now and then
    if (Math.sin(t * 1.7) > 0.96 && Math.floor(t * 30) % 2) rect(ox + 60, 100, 70, 60, 'rgba(5,7,12,0.25)');
    // a helicopter crossing every ~16 s, its own light sweeping the rooftops
    const cyc = 16, k = (t % cyc) / 7;
    if (k <= 1) {
      const dir = Math.floor(t / cyc) % 2 ? -1 : 1;
      const hx = Math.round(dir > 0 ? ox - 30 + k * 660 : ox + 630 - k * 660), hy = Math.round(46 + Math.sin(k * 6) * 4);
      g.save(); g.globalCompositeOperation = 'lighter';
      const la = Math.PI / 2 + Math.sin(t * 1.3) * 0.35;
      g.fillStyle = 'rgba(255,240,200,0.10)';
      g.beginPath(); g.moveTo(hx, hy + 3); g.lineTo(hx + Math.cos(la) * 200 - 22, hy + Math.sin(la) * 200); g.lineTo(hx + Math.cos(la) * 200 + 22, hy + Math.sin(la) * 200); g.fill();
      g.restore();
      // a little pixel silhouette: body, tail, skids, a blurring rotor
      const c = '#0a0d16', f = dir;
      rect(hx - 6, hy - 2, 12, 5, c); rect(hx - 4 * f - (f > 0 ? 14 : 0), hy - 1, 14, 2, c); rect(hx - 18 * f - (f > 0 ? 2 : 0), hy - 4, 2, 5, c);
      rect(hx - 6, hy + 4, 12, 1, c); rect(hx - 4, hy + 3, 1, 1, c); rect(hx + 3, hy + 3, 1, 1, c);
      const rw = Math.floor(t * 40) % 2 ? 26 : 18; rect(hx - rw / 2, hy - 4, rw, 1, 'rgba(10,13,22,0.8)');
      if (Math.floor(t * 3) % 2) rect(hx - 18 * f, hy - 5, 1, 1, PAL.red); else rect(hx + 5 * f, hy + 1, 1, 1, PAL.white);
    }
    // embers rising off the fire, drifting on the wind
    this.embers = this.embers || [];
    if (cr.chance(0.35)) this.embers.push({ x: ox + 392 + cr.range(-6, 6), y: 158, vx: cr.range(4, 16), vy: cr.range(-26, -12), life: cr.range(1.5, 3), max: 3 });
    const dt = 1 / 60;
    for (const e of this.embers) { e.x += e.vx * dt + Math.sin(t * 2 + e.y * 0.1) * 0.15; e.y += e.vy * dt; e.life -= dt; }
    this.embers = this.embers.filter((e) => e.life > 0);
    for (const e of this.embers) rect(e.x, e.y, 1, 1, e.life > 1.6 ? PAL.yellow : e.life > 0.8 ? PAL.orange : '#a8222c');
  }
  summaryLine() {
    const s = this.app.tower.lastSummary;
    if (!s) { // a save from before the radio's report was kept: say nothing wrong
      const T = this.app.tower;
      if (T.lifeNo > 0 || T.deepest > 0 || T.crew.some((c) => c.status === 'dead')) return ['Radio check. The crew is standing by.', 'Pick who goes next and send them.'];
      return ['Radio check. Nobody has gone down yet.', 'Pick who goes first and send them.'];
    }
    if (s.alive) return [`${s.name} is back on the roof.`, `${s.rooms} ${s.rooms === 1 ? 'room' : 'rooms'} on the box${s.banked ? `, ${s.banked} supplies banked` : ''}.`];
    const what = s.overload ? `${s.name} blew the box on floor ${s.floor}.` : `${s.killer} marked on floor ${s.floor}.`;
    return [`${s.name}'s black box: ${s.rooms} ${s.rooms === 1 ? 'room' : 'rooms'} seen.`, `${what}${s.banked ? ` ${s.banked} supplies banked.` : ''}`];
  }
  draw() {
    const T = this.app.tower;
    const ox = painting('roof-hub');
    this.atmosphere(ox);
    // the crew who are left, standing round the radio crate at the painting's
    // scale (2x): the picked survivor in front, the others a step back
    const rd = this.ready, Lh = this.layout();
    const pc = rd[this.choice], others = rd.filter((c) => c !== pc);
    { const it = item(this.vendT > 0 ? 'roof/vending-machine-on' : 'roof/vending-machine'); if (it?.img) img(it.img, Lh.vend.x - 20, Lh.vend.base - it.size[1]); } // issue #9
    const spots = huddle(ox, rd.length, Lh.stage.x0, Lh.stage.x1);
    const who = pc ? [pc, ...others].slice(0, spots.length) : [];
    who.map((c, i) => ({ c, i, p: spots[i] })).sort((a, b) => a.p.y - b.p.y).forEach(({ c, i, p }) => {
      const sel = c === pc, face = p.x < ox + CRATE.x ? 1 : -1;
      drawHeroPose(lookOf(c), sel ? 'victory' : 'idle', p.x, p.y, sel ? -1 : face, this.t + i * 0.4, { scale: PS });
      if (sel) { const by = p.y - 31 * PS + Math.round(Math.sin(this.t * 5) * 2); rect(p.x - 3, by, 7, 1, PAL.yellow); rect(p.x - 2, by + 1, 5, 1, PAL.yellow); rect(p.x - 1, by + 2, 3, 1, PAL.yellow); rect(p.x, by + 3, 1, 1, PAL.yellow); }
    });
    // the radio screen: the death summary, the small map with new rooms flashing
    const mw = Math.min(280, view.W - 200);
    crt(12, 12, mw, 104, this.t);
    const [l1, l2] = this.summaryLine();
    let y = 17;
    // phones: the report at 2x (1x was about 6 CSS px), with fewer floor strips under it
    let big = null;
    if (touchUI()) {
      big = [...wrap(l1, mw - 12, 2), ...wrap(l2, mw - 12, 2)];
      if (big.length > 4) big = [...wrap(l1, mw - 12, 2), ...wrap(l2.replace(/ \d+ supplies banked\.$/, ''), mw - 12, 2)];
      if (big.length > 4) big = null;
    }
    if (big) { y = 16; for (const ln of big) { text(ln, 18, y, PAL.green, 'left', null, 2, false); y += 13; } }
    else for (const ln of [...wrap(l1, mw - 12), ...wrap(l2, mw - 12)].slice(0, 3)) { text(ln, 18, y, PAL.green); y += 9; }
    text(T.deepest ? `Deepest: floor ${T.deepest} / ${T.height}` : `${T.height} floors to the street`, 18, y + 1, '#4a9a5a');
    const deepest = Math.max(1, T.deepest);
    const sy = Math.max(54, y + 12), rowsN = Math.min(5, Math.floor((114 - sy) / 12));
    // request 104: the wheel or a drag scrolls these floors (monScroll), a tap opens the Map
    const auto = deepest - Math.min(3, rowsN - 1);
    const top = Math.max(1, Math.min(T.height - rowsN + 1, auto + (this.monScroll || 0)));
    this.monScroll = top - auto; // never past either end
    this.mon = { x0: 12, y0: sy - 2, x1: 12 + mw, y1: sy + rowsN * 12, rows: rowsN };
    const tri = (x, y, down) => { for (let i = 0; i < 3; i++) rect(x - i, down ? y + 2 - i : y + i, 2 * i + 1, 1, '#4a9a5a'); };
    if (top > 1) tri(12 + mw - 6, sy - 6, false);
    if (top + rowsN - 1 < T.height) tri(12 + mw - 6, sy + rowsN * 12 - 3, true);
    for (let i = 0; i < rowsN && top + i <= T.height; i++) {
      const n = top + i;
      text(String(n), 30, sy + 1 + i * 12, '#4a9a5a', 'right');
      drawFloorStrip(this.app, n, 34, sy + i * 12, mw - 28, 8, { flash: this.flash, t: this.t, small: true });
    }
    // the crew strip: who goes down? (a heading, the cards, the lost greyed out)
    const items = this.board.items.length ? this.board.items : this.items();
    const L = this.layout();
    const head = 'WHO GOES DOWN?';
    const hint = touchUI() ? 'Tap to pick, tap again to send' : '{left}{right} pick   {confirm} send';
    const hw = Math.max(textWidth(head), promptLine(hint, 0, 0, PAL.grey, 'left', true)) + 12;
    const hx = Math.max(4, L.x0 - 2), hy = L.y - 34;
    rect(hx, hy, hw, 23, 'rgba(10,13,22,0.86)');
    text(head, hx + 6, hy + 4, Math.floor(this.t * 2) % 2 && !this.armed() ? PAL.orange : PAL.yellow, 'left', PAL.ink);
    promptLine(hint, hx + 6, hy + 14, PAL.grey, 'left');
    L.dead.forEach((c, i) => {
      const x = L.x0 + (L.rd.length + i) * (L.cw + L.gap), y = L.y, w = L.cw, h = L.h;
      drawPanel(x - 2, y - 2, w + 4, h + 4, 0.6);
      const pi = portrait(lookOf(c));
      if (pi) { const g = ctx2d(); g.globalAlpha = 0.35; img(pi, x + 2, y + 2, { sx: 12 + Math.max(0, (46 - (w - 4)) >> 1), sy: 4, sw: Math.min(46, w - 4), sh: 32 }); g.globalAlpha = 1; }
      rect(x + 4, y + 18, w - 8, 1, PAL.red);
      text(c.name, x + w / 2, y + 30, '#8a7080', 'center'); text('LOST', x + w / 2, y + 39, PAL.red, 'center');
    });
    if (L.hidden) text(`+${L.hidden} lost`, L.x0 + (L.rd.length) * (L.cw + L.gap) - L.gap + 4, L.y + L.h + 2, PAL.red, 'left');
    const c = this.picked();
    if (c) { const r = this.cardRect(); loadoutCard(c, r.x, r.y, r.w, r.h, r.slim, this.t, this.canSwap(c), this.board.focused?.()?.id === 'swap'); }
    this.board.draw(items);
    // a badge on Workshop when something's affordable
    const wr = items.find((i) => i.id === 'workshop');
    if (wr?.hasBadge) { const r = wr; rect(r.x + r.w - 7, r.y - 2, 8, 8, PAL.ink); rect(r.x + r.w - 6, r.y - 1, 6, 6, PAL.green); rect(r.x + r.w - 4, r.y, 2, 4, PAL.ink); rect(r.x + r.w - 5, r.y + 1, 4, 2, PAL.ink); }
    // "New!" on the Gun Rack when a weapon was found this life (until the rack is opened)
    const gr = items.find((i) => i.id === 'rack');
    if (gr?.newBadge) { const s2 = 'NEW!', bw = textWidth(s2) + 4, on = Math.floor(this.t * 3) % 2; rect(gr.x + gr.w - bw + 2, gr.y - 4, bw, 9, PAL.ink); rect(gr.x + gr.w - bw + 3, gr.y - 3, bw - 2, 7, on ? PAL.green : PAL.yellow); text(s2, gr.x + gr.w - bw + 4, gr.y - 2, PAL.ink, 'left', null); }
    // Kilowatt's line: never inside the CRT, in the strip under it
    drawOnAir(12, 121, this.t);
    if (this.stats) this.drawStats();
    const sup = `${this.app.wallet()} supplies banked`;
    rect(view.W - textWidth(sup) - 18, 4, textWidth(sup) + 12, 12, 'rgba(10,13,22,0.8)');
    text(sup, view.W - 12, 7, PAL.green, 'right');
  }

}

// Where the loadout card goes: above the buttons on a desktop, under them
// (slimmer) on a phone.
RoofScreen.prototype.cardRect = function () {
  const W = view.W;
  if (!touchUI()) return { x: W - 176, y: 20, w: 172, h: 109, slim: false };
  const bs = (this.board.items.length ? this.board.items : this.items()).filter((i) => !i.card && i.id !== 'swap'); // (the Swap chip sits on the card itself)
  const y = bs.reduce((m, i) => Math.max(m, i.y + i.h), 0) + 4;
  // a phone with no room under the buttons for the slim card gets a one-line strip that ends inside the screen
  if (266 - y < 44) return { x: W - 178, y, w: 172, h: Math.max(14, Math.min(18, 267 - y)), slim: 'mini' };
  return { x: W - 178, y, w: 172, h: Math.max(40, 266 - y), slim: true };
};
const ALT_ICON = { cannons: 'twin-cannons', doubleBarrel: 'double-barrel', smg: 'silenced-smg', cluster: 'cluster-launcher', codeBlue: 'code-blue', leverRifle: 'lever-rifle', arcZapper: 'arc-zapper', bats: 'bat-swarm' };
const SIG_ICON = { defib: 'defibrillator' }; // a signature with its own icon (Patch's paddles aren't in the sheet)
const HELD_ICON = { flamethrower: 'flamethrower-icon', rocket: 'rocket-launcher-icon' };
// the weapon in a small box: the alternate's own icon, or the hero's hands
// with the signature weapon (their shooting frame, cropped round the hand)
function weaponIcon(c, def, alt, x, y, w, h) {
  rect(x, y, w, h, '#4a5068'); frame(x - 1, y - 1, w + 2, h + 2, '#2a3046');
  const it = alt ? item(`weapons/${ALT_ICON[def.alt]}`) : SIG_ICON[def.weapon] && item(`weapons/${SIG_ICON[def.weapon]}`);
  if (it?.img?.width) { img(it.img, Math.round(x + (w - it.img.width) / 2), Math.round(y + (h - it.img.height) / 2)); return; }
  // the signature gun alone (the sheet's weapon mask), cropped to its own pixels, at 2x when it fits,
  // centred on a lit well like the Workshop's so a dark gun reads
  rect(x, y, w, h, '#2a3248'); rect(x, y, w, 1, '#56607e');
  const gun = gunOnly(c.hero, alt ? 'alt' : 'base');
  if (!gun) return;
  const k = gun.width * 2 <= w - 2 && gun.height * 2 <= h - 2 ? 2 : 1;
  const gx = Math.round(x + (w - gun.width * k) / 2), gy = Math.round(y + (h - gun.height * k) / 2);
  const g = ctx2d(); g.save(); g.imageSmoothingEnabled = false;
  g.globalAlpha = 0.55; g.filter = 'brightness(0) invert(0.82)';
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(gun, gx + dx, gy + dy, gun.width * k, gun.height * k);
  g.globalAlpha = 1; g.filter = 'none';
  g.drawImage(gun, gx, gy, gun.width * k, gun.height * k);
  g.restore();
}
const gunCache = new Map();
function gunOnly(hero, variant) {
  const key = `${hero}:${variant}`;
  if (gunCache.has(key)) return gunCache.get(key);
  const def = charDef(hero), sheet = sheetOf(hero, variant), an = def?.animations.shoot;
  const mimg = def?.maskSheet ? im(`sprites/${def.maskSheet}`) : null;
  if (!sheet || !an || !mimg || !mimg.width) return null;
  const [fx, fy, fw, fh] = an.frames[0];
  const c = document.createElement('canvas'); c.width = fw; c.height = fh;
  const cg = c.getContext('2d'); cg.drawImage(sheet, fx, fy, fw, fh, 0, 0, fw, fh);
  const mc = document.createElement('canvas'); mc.width = fw; mc.height = fh;
  const mg = mc.getContext('2d'); mg.drawImage(mimg, fx, fy, fw, fh, 0, 0, fw, fh);
  const d = cg.getImageData(0, 0, fw, fh), md = mg.getImageData(0, 0, fw, fh).data;
  let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
  for (let yy = 0; yy < fh; yy++) for (let xx = 0; xx < fw; xx++) {
    const i = (yy * fw + xx) * 4;
    if (!(md[i] > 0 && md[i + 3] > 0) || d.data[i + 3] === 0) { d.data[i + 3] = 0; continue; }
    x0 = Math.min(x0, xx); y0 = Math.min(y0, yy); x1 = Math.max(x1, xx); y1 = Math.max(y1, yy);
  }
  if (x1 < 0) { gunCache.set(key, null); return null; }
  cg.putImageData(d, 0, 0);
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  gunCache.set(key, out);
  return out;
}
function smallHeart(x, y, v) {
  const shape = ['##.##', '#####', '.###.', '..#..'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || (v === 1 && i < 3) ? PAL.red : '#3a2030'); });
}
// what they carry back down: keys and a found heavy weapon (right-aligned at x)
function carried(c, x, y) {
  const icons = [];
  if (c.heavy && c.heavy.ammo > 0) icons.push(item(`weapons/${HELD_ICON[c.heavy.type] || c.heavy.type}`));
  for (const k of c.keys || []) icons.push(item(k === 'keycard' ? 'common/keycard' : 'common/vault-key'));
  for (const it of icons) { if (!it?.img?.width) continue; x -= it.img.width; img(it.img, x, Math.round(y - it.img.height / 2)); x -= 4; }
  // vehicle parts in hand: the HUD's spanner and count
  const np = carriedBy(c).length;
  if (np) { const s2 = `×${np}`; x -= textWidth(s2); text(s2, x, y - 2, PART_COL); x -= 7; spanner(x, y - 3, 1, PART_COL); x -= 4; }
  return x;
}
// The Roof's loadout card for whoever is picked: name and role, hearts, the
// weapon (signature or alternate) with its bars and trait, special and its
// cooldown, signature takedown, what they carry, and their set-out line.
// Phones get the slim one (name, hearts, weapon, special, takedown).
// the weapon row of the last card drawn, and whether it can swap (the Roof's Swap item)
let weaponRow = null;
function loadoutCard(c, x, y, w, h, slim, t, canSwap = false, swapFocus = false) {
  const info = HERO_INFO[c.hero], def = HEROES[c.hero];
  if (!info || !def) return;
  const alt = c.weapon === 'alt', wp = WEAPONS[alt ? def.alt : def.weapon];
  drawPanel(x, y, w, h, 0.94);
  const ix = x + 7, rx = x + w - 7;
  if (slim === 'mini') { // name, weapon, and the Swap chip (or the hearts): one line
    const my = y + Math.round((h - 7) / 2) - 1, nm = c.name.toUpperCase(), wn = alt ? info.alt : info.sig;
    text(nm, ix, my, PAL.yellow, 'left', PAL.ink);
    const sx = ix + textWidth(nm) + 6;
    let ex = rx;
    weaponRow = null;
    if (canSwap) {
      const ch = { x: rx - 32, y: y + 2, w: 32, h: h - 4 }, rim = swapFocus || Math.floor(t * 2) % 2 === 0 ? PAL.white : PAL.ink;
      weaponRow = { x: ix - 2, y: y + 1, w: rx - ix + 4, h: h - 2, chip: ch };
      rect(ch.x, ch.y, ch.w, ch.h, PAL.yellow); frame(ch.x, ch.y, ch.w, ch.h, rim);
      text('SWAP', ch.x + ch.w / 2, ch.y + Math.round((ch.h - 5) / 2), '#14161c', 'center', null);
      if (swapFocus) frame(weaponRow.x, weaponRow.y, weaponRow.w, weaponRow.h, PAL.yellow);
      ex = ch.x - 4;
    } else {
      const nh2 = Math.ceil((c.maxHearts ?? info.hearts * 2) / 2);
      if (sx + textWidth(wn) + 6 + nh2 * 7 <= rx) { for (let k = 0; k < nh2; k++) smallHeart(rx - (nh2 - k) * 7 + 2, my + 1, Math.max(0, Math.min(2, c.hearts - k * 2))); ex = rx - nh2 * 7 - 4; }
    }
    let ws = wn; while (ws.length > 3 && sx + textWidth(ws) > ex) ws = ws.slice(0, -1);
    text(ws, sx, my, alt ? PAL.green : PAL.white);
    return;
  }
  let yy = y + 6;
  text(c.name.toUpperCase(), ix, yy, PAL.yellow, 'left', PAL.ink);
  const nh = Math.ceil((c.maxHearts ?? info.hearts * 2) / 2);
  for (let k = 0; k < nh; k++) smallHeart(rx - (nh - k) * 7 + 2, yy + 1, Math.max(0, Math.min(2, c.hearts - k * 2)));
  // the role beside the name where it fits (room for a two-line set-out line), else under it
  if (!slim) {
    const nx = ix + textWidth(c.name.toUpperCase()) + 6;
    const role = c.persona ? `Fights like ${HEROES[c.hero].name}` : info.role; // a newcomer: whose kit they carry
    if (nx + textWidth(role) <= rx - nh * 7 - 4) text(role, nx, yy, PAL.grey);
    else { yy += 9; text(role, ix, yy, PAL.grey); }
  }
  yy += 11;
  weaponIcon(c, def, alt, ix, yy, 22, 14);
  const wname = alt ? info.alt : info.sig;
  // request 92: the alternate is swapped right here, on a gold Swap chip
  weaponRow = canSwap ? { x: ix - 2, y: yy - 2, w: rx - ix + 4, h: 18, chip: { x: rx - 32, y: yy, w: 32, h: 13 } } : null;
  if (weaponRow) {
    // request 108: steady gold, crisp dark letters (no outline), a pulsing rim only
    const ch = weaponRow.chip, rim = swapFocus || Math.floor(t * 2) % 2 === 0 ? PAL.white : PAL.ink;
    rect(ch.x, ch.y, ch.w, ch.h, PAL.yellow); frame(ch.x, ch.y, ch.w, ch.h, rim);
    text('SWAP', ch.x + ch.w / 2, ch.y + 4, '#14161c', 'center', null);
    if (swapFocus) frame(weaponRow.x, weaponRow.y, weaponRow.w, weaponRow.h, PAL.yellow);
  }
  const tag = wp ? (wp.silent ? 'silent' : wp.pierce ? 'pierces' : wp.lob ? 'lobs' : wp.pellets > 1 ? 'spread' : wp.chain ? 'chains' : wp.melee ? 'melee' : wp.jolt ? 'stay close' : '') : '';
  if (slim) {
    const end = carried(c, weaponRow ? rx - 34 : rx, yy + 7);
    text(wname, ix + 27, yy + 1, alt ? PAL.green : PAL.white);
    text(alt ? 'Alternate' : 'Signature', ix + 27, yy + 9 - 1, PAL.grey);
    if (tag && textWidth(alt ? 'Alternate' : 'Signature') + textWidth(tag) + 6 < end - ix - 27) text(tag, ix + 27 + textWidth(alt ? 'Alternate' : 'Signature') + 5, yy + 8, wp.silent ? PAL.cyan : PAL.yellow);
    yy += 18;
  } else {
    text(wname, ix + 27, yy + 1, alt ? PAL.green : PAL.white);
    text(alt ? 'Alternate' : 'Signature', ix + 27, yy + 9, PAL.grey);
    if (tag) text(tag, ix + 27 + textWidth(alt ? 'Alternate' : 'Signature') + 5, yy + 9, wp.silent ? PAL.cyan : PAL.yellow);
    yy += 19;
    if (wp) weaponBars(wp, ix, yy, 8, { lw: 34, segs: 12, seg: 5, h: 5 });
    // what they carry, beside the bars
    if (carried(c, rx, yy + 15) < rx) text('Carrying', rx, yy, PAL.grey, 'right');
    yy += 25;
  }
  const cd = [...info.specialText.matchAll(/\(([^)]+)\)/g)].pop()?.[1], vx = ix + textWidth('Takedown') + 6;
  text('Special', ix, yy, PAL.grey); text(cd ? `${info.special} (${cd})` : info.special, vx, yy, PAL.white);
  yy += 9;
  text('Takedown', ix, yy, PAL.grey); text(info.takedown, vx, yy, '#9ae8ff');
  yy += 10;
  const say = linesOf(c)?.out;
  if (!slim && say) for (const ln of wrap(`"${say}"`, w - 14)) { if (yy + 7 > y + h - 2) break; text(ln, ix, yy, PAL.cyan); yy += 8; }
}
RoofScreen.prototype.drawStats = function () {
  const T = this.app.tower;
  rect(0, 0, view.W, 270, 'rgba(5,7,12,0.6)');
  const w = 220, x = Math.round(view.W / 2 - w / 2), y = 50;
  drawPanel(x, y, w, 150);
  text('TOWER STATS', view.W / 2, y + 10, PAL.orange, 'center', PAL.ink, 2);
  const rows = [['Tower', `${HEIGHT_NAMES[T.height] || T.height} (${T.height} floors)`], ['Deepest floor', `${T.deepest} / ${T.height}`], ['Landings powered', `${T.landingsPowered.length}`], ['Lives used', `${T.lifeNo}`], ['Crew left', `${T.alive().length} of ${T.crew.length}`], ['Zombies killed', `${T.stats.kills}`], ['Supplies banked', `${T.stats.banked}`], ['Time', fmt(T.stats.timeMs)]];
  rows.forEach(([a, b], i) => { text(a, x + 14, y + 32 + i * 12, PAL.grey); text(b, x + w - 14, y + 32 + i * 12, PAL.white, 'right'); });
  promptLine(this.app.touch ? 'Tap to close' : '{back} or tap to close', view.W / 2, y + 136, PAL.grey, 'center');
  buttonsShownPush('Close', x, y, w, 150);
};

// Signal Lost: the last frame frozen under static, the killer named.
export class SignalLostScreen {
  constructor(app, summary, frozen) {
    this.app = app; this.name = 'signalLost'; this.t = 0; this.s = summary; this.frozen = frozen;
    // never moves on by itself: once the static settles a prompt shows, and
    // a fresh press (not one held or mashed from the death) goes on
    this.gate = new PressGate(1.2);
    audio.sfx('radio-static', { vary: false });
  }
  update(dt) {
    this.t += dt;
    if (this.gate.update(this.t)) this.app.afterSignalLost(this.s);
  }
  draw() {
    const g = ctx2d();
    g.drawImage(this.frozen, 0, 0);
    rect(0, 0, view.W, 270, 'rgba(10,13,22,0.6)');
    staticNoise(0, 0, view.W, 270, 500, 0.35);
    // the radio monitor, close up: its screen shows the last frame under static
    const m = uiArt('radio-monitor');
    const [m0w, m0h] = m?.size || [128, 96];
    const S = Math.max(1, Math.floor(200 / m0w * 2) / 2), mw = m0w * S, mh = m0h * S;
    const mx = Math.round(view.W / 2 - mw / 2), my = Math.round(270 - mh - 24);
    const sc = m ? m.screen : { x: 14, y: 30, w: 66, h: 48 };
    const sx0 = mx + sc.x * S, sy0 = my + sc.y * S, sw = sc.w * S, sh = sc.h * S;
    if (m?.img) { g.save(); g.imageSmoothingEnabled = false; g.drawImage(m.img, mx, my, mw, mh); g.restore(); }
    // its screen: a 1x crop of the frozen frame round where the survivor fell, under static
    const fx = Math.max(0, Math.min(view.W - sw, Math.round((this.s.screenX ?? view.W / 2) - sw / 2)));
    const fy = Math.max(0, Math.min(270 - sh, (this.s.screenFloorY ?? 154) - 2 - sh));
    g.drawImage(this.frozen, fx, fy, sw, sh, sx0, sy0, sw, sh);
    rect(sx0, sy0, sw, sh, 'rgba(30,60,40,0.3)');
    staticNoise(sx0, sy0, sw, sh, 120 + Math.round(this.t * 160), 0.55);
    for (let y = sy0 + ((this.t * 60) | 0) % 3; y < sy0 + sh; y += 3) rect(sx0, y, sw, 1, 'rgba(0,0,0,0.3)');
    const roll = sy0 + Math.round((this.t * 50) % sh);
    rect(sx0, roll, sw, 2, 'rgba(220,230,240,0.2)');
    const blink = Math.floor(this.t * 3) % 2 === 0 || this.t > 1;
    if (blink) text(this.s.overload ? 'FULL SCAN SENT' : 'SIGNAL LOST', view.W / 2, my - 22, this.s.overload ? PAL.cyan : PAL.red, 'center', PAL.ink, 3);
    const who = this.s.overload ? `${this.s.name} went out swinging` : `${this.s.name}: ${this.s.killer}`;
    const ty = my + mh + 2;
    // a full-width plate: the frozen frame's own bottom rows (a controls strip) never show through
    rect(0, ty - 1, view.W, 270 - ty + 1, 'rgba(10,13,22,0.94)');
    const sent = `${this.s.rooms} ${this.s.rooms === 1 ? 'room' : 'rooms'} sent home`;
    if (!this.gate.armed) { text(who, view.W / 2, ty + 3, PAL.white, 'center'); text(sent, view.W / 2, ty + 12, PAL.green, 'center'); }
    else {
      // both on one line, the prompt under it, pulsing
      const a = `${who}.  `, x0 = Math.round(view.W / 2 - (textWidth(a) + textWidth(sent)) / 2);
      text(a, x0, ty + 3, PAL.white); text(sent, x0 + textWidth(a), ty + 3, PAL.green);
      text(this.gate.label, view.W / 2, ty + 12, Math.floor(this.t * 2) % 2 ? PAL.yellow : PAL.orange, 'center');
    }
  }

}

export class PauseScreen {
  constructor(app) {
    this.app = app; this.name = 'pause'; this.under = app.play;
    const canOverload = !app.play.floor.inLanding(app.play.floor.hero.x) && !app.play.floor.hero.dead;
    const items = [
      { label: 'Resume', act: () => app.resume() },
      { label: 'Map', act: () => app.openMap(true) },
      { label: 'How to play', act: () => app.open('howto') },
      { label: 'Settings', act: () => app.open('settings') },
      { label: 'Show controls', value: () => (hintsOn() ? 'on' : 'off'), act: () => setHints(!hintsOn()) },
    ];
    if (window.gameReport?.shown?.()) items.push({ label: 'Report a bug', act: () => window.gameReport.open() });
    items.push({ label: 'Overload (hold)', hold: 1.5, disabled: !canOverload, act: () => { if (!app.slot.overloadWarned) { app.overloadWarn(); return; } app.resume(); app.play.floor.startOverload(); } });
    items.push({ label: 'Save and quit', act: () => app.saveAndQuit() });
    this.menu = new Menu(items, { x: () => view.W / 2, y: 76, w: 160, h: 15, gap: 3, armAfter: 0.15, touch: { cols: 3, w: 126, y: 78, gap: 4 } });
  }
  update(dt) {
    if (window.gameReport?.isOpen?.()) return;
    if (input.pressed('pause') || input.pressed('back')) { this.app.resume(); return; }
    this.menu.update(dt);
    // the Overload's hold charges with its whine, as in play (main.setScreen stops it on leaving)
    const charging = this.menu.holdT > 0 && this.menu.items[this.menu.focus]?.hold;
    if (!!charging !== !!this.whine) { this.whine = !!charging; audio.loop('overload-charge', this.whine); }
  }
  draw() {
    this.under.draw();
    rect(0, 0, view.W, 270, 'rgba(5,7,12,0.62)');
    const n = this.menu.items.length;
    if (this.menu.grid) { const rs = this.menu.rects(), b = rs[rs.length - 1], pw = 3 * 126 + 8 + 20; drawPanel(view.W / 2 - pw / 2, 40, pw, b.y + b.h + 8 - 40); }
    else drawPanel(view.W / 2 - 100, 40, 200, 42 + n * 18); // the subtitle gets a gap above Resume
    text('PAUSED', view.W / 2, 50, PAL.orange, 'center', PAL.ink, 2);
    if (this.app.padLost) text('Controller disconnected', view.W / 2, 66, PAL.red, 'center');
    else text(`Floor ${this.under.floor.n} / ${this.app.tower.height}`, view.W / 2, 66, PAL.grey, 'center');
    this.menu.draw();
    const tip = this.app.touch ? 'Overload: hold to blow the black box (a full scan, then a blast)' : 'Overload: hold to blow the black box  ({overload} in play)';
    const tw = promptLine(tip, 0, 0, PAL.grey, 'left', true);
    // with respawns in play: the Overload's floor is spared for the next survivor
    const spare = respawnsActive(this.app.tower) ? 'This floor stays cleared for the next one' : null;
    rect(view.W / 2 - tw / 2 - 6, spare ? 236 : 246, tw + 12, spare ? 24 : 14, 'rgba(10,13,22,0.85)');
    if (spare) text(spare, view.W / 2, 240, PAL.cyan, 'center', null);
    promptLine(tip, view.W / 2, 251, PAL.grey, 'center');
  }

}

// Issue #15: the first Overload on a save stops here. A full hold (the key, the
// button, or the panel's own hold button) blows it; anything else backs out.
// The slot remembers (slot.overloadWarned), so it asks once.
export const OVERLOAD_WARN = ['Overload: your black box scans this floor', 'and the next survivor sees all of it...', 'then it blows, and this survivor dies.'];
export class OverloadWarnScreen {
  constructor(app) {
    this.app = app; this.name = 'overloadWarn'; this.under = app.play; this.t = 0; this.keyT = 0;
    input.block(); // the hold that brought it up doesn't count: a fresh hold confirms
    this.menu = new Menu([
      { label: 'Overload (hold)', hold: 1.5, act: () => this.confirm() },
      { label: 'Not now', act: () => this.cancel() },
    ], { x: () => view.W / 2, y: 158, w: 160, h: 15, gap: 3, armAfter: 0.3, touch: { cols: 2, w: 150, y: 158, gap: 6 } });
  }
  confirm() {
    const app = this.app;
    app.slot.overloadWarned = true; app.save();
    app.resume();
    const f = app.play?.floor;
    if (f) { f.ctx.overloadWarn = false; f.startOverload(); }
  }
  cancel() { input.block(); this.app.resume(); }
  update(dt) {
    this.t += dt;
    if (input.pressed('back') || input.pressed('pause')) { this.cancel(); return; }
    // the Overload key held through again: the same 1.5 s
    if (this.t > 0.3 && input.held('overload')) { this.keyT += dt; if (this.keyT >= 1.5) { this.confirm(); return; } } else this.keyT = 0;
    this.menu.update(dt);
    const charging = this.keyT > 0 || (this.menu.holdT > 0 && this.menu.items[this.menu.focus]?.hold);
    if (!!charging !== !!this.whine) { this.whine = !!charging; audio.loop('overload-charge', this.whine); }
  }
  draw() {
    this.under.draw();
    rect(0, 0, view.W, 270, 'rgba(30,5,5,0.66)');
    const pw = Math.min(view.W - 20, 330), px = Math.round(view.W / 2 - pw / 2);
    drawPanel(px, 62, pw, 150);
    text('OVERLOAD?', view.W / 2, 72, PAL.red, 'center', PAL.ink, 2);
    OVERLOAD_WARN.forEach((l, i) => text(l, view.W / 2, 96 + i * 11, i === 2 ? PAL.yellow : PAL.white, 'center'));
    text('Why: the next survivor goes in knowing the whole floor', view.W / 2, 134, PAL.cyan, 'center');
    text('(and the blast takes zombies with it).', view.W / 2, 145, PAL.cyan, 'center');
    if (this.keyT > 0) { const k = Math.min(1, this.keyT / 1.5); rect(px + 10, 153, Math.round((pw - 20) * k), 3, PAL.red); }
    this.menu.draw();
    if (!this.app.touch) promptLine('{overload} again to blow it  ·  {back} not now', view.W / 2, 199, PAL.grey, 'center');
  }
}

// The elevator ride (floors ticking) or the run across the roof to the
// stairwell door. Both are a deliberate moment, not a cut: the roof-door run
// takes about 2.9 s (a turn from the radio crate, a run back across the roof,
// the door swinging open, in, the door shut), the ride from
// the roof waits a beat with the car still before the floors tick. A fresh
// press skips either once it has been going 0.5 s.
const DOOR = { x: 87, y: 142, w: 52, h: 90 }; // the stairwell door in roof-hub (painting px)
export class RideScreen {
  // need: the sounds the next screen can play; the ride (the shaft scrolling on, the
  // floor counter at its floor) or the run (the stairwell dark) lasts until they're in
  constructor(app, from, to, then, need = null) {
    this.app = app; this.name = 'elevator'; this.t = 0; this.from = from; this.to = to; this.then = then;
    this.need = need; this.waited = 0;
    if (need) audio.need(need);
    this.ride = !!(to || from);
    this.beat = this.ride && from === 0 ? 0.3 : 0; // setting out: the car waits a beat
    this.dur = this.ride ? 1.5 + this.beat : 2.9;
    this.cues = {};
    if (this.ride) audio.loop('elevator-hum', true); else audio.sfx('jump', { vol: 0.5 });
  }
  cue(k, at, fn) { if (this.t >= at && !this.cues[k]) { this.cues[k] = true; fn(); } }
  update(dt) {
    this.t += dt;
    if (!this.ride) {
      this.cue('land', 0.3, () => audio.sfx('land', { vol: 0.5 }));
      this.cue('creak', 1.55, () => audio.sfx('door-creak', { vol: 0.7 }));
    }
    if (this.t >= this.dur || (this.t > 0.5 && (ACTIONS_ANY() || pointer.up)) || this.ending) {
      if (this.need && !audio.ready(this.need)) { this.ending = true; this.waited += dt; return; }
      if (this.ride) { audio.loop('elevator-hum', false); audio.sfx('elevator-ding'); }
      input.block(); this.then();
    }
  }
  draw() {
    const k = Math.min(1, Math.max(0, (this.t - this.beat) / (this.dur - this.beat)));
    const hc = this.app.tower?.out ? this.app.tower.crewById(this.app.tower.out.crewId) : this.app.tower?.nextUp();
    const hero = hc ? lookOf(hc) : 'deuce'; // a newcomer rides down in their own colours
    if (this.ride) {
      // the car, built from the zone-1 elevator tiles, with the shaft scrolling past
      rect(0, 0, view.W, 270, '#06080e');
      const sh = tile(0, 'shaft');
      const dir = this.to > this.from ? 1 : -1;
      const scroll = Math.round(Math.max(0, this.t - this.beat) * 420 * dir);
      if (sh?.img) for (let x = view.W / 2 - 160 - 64 * Math.ceil((view.W / 2 - 160) / 64); x < view.W; x += 64) for (let y = -64; y < 334; y += 64) img(sh.img, x, ((y - scroll) % 320 + 320) % 320 - 64);
      rect(0, 0, view.W, 270, 'rgba(5,7,12,0.45)');
      // the shaft's walls beyond the car's runners, in shadow
      rect(0, 0, view.W / 2 - 160, 270, 'rgba(5,7,12,0.55)'); rect(view.W / 2 + 160, 0, view.W / 2 - 160, 270, 'rgba(5,7,12,0.55)');
      rect(view.W / 2 - 161, 0, 2, 270, '#2a2e38'); rect(view.W / 2 + 159, 0, 2, 270, '#2a2e38');
      const cx = view.W / 2, cw = 110, chh = 120, top = 70;
      rect(cx - cw / 2 - 4, top - 4, cw + 8, chh + 8, '#2a2e38'); rect(cx - cw / 2, top, cw, chh, '#4a3428');
      for (let x = cx - cw / 2 + 6; x < cx + cw / 2; x += 14) rect(x, top + 6, 1, chh - 20, '#5e4434');
      rect(cx - cw / 2, top + chh - 10, cw, 10, '#2a2228'); rect(cx - cw / 2, top, cw, 4, '#ffd8a0');
      const g = ctx2d(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,170,80,0.12)'; g.fillRect(cx - cw / 2, top, cw, chh); g.globalCompositeOperation = 'source-over';
      const door = tile(0, 'elevator-door');
      // the car's back wall: the zone-1 elevator doors, the survivor riding in front
      if (door?.img) img(door.img, cx - door.anchor[0], top + chh - 10 - door.anchor[1]);
      if (hero) drawHeroPose(hero, 'idle', cx + 18, top + chh - 10, -1, this.t);
      const fl = Math.round(this.from + (this.to - this.from) * k);
      rect(cx - 22, top - 22, 44, 14, '#08140e'); frame(cx - 22, top - 22, 44, 14, '#5a606e');
      text(fl === 0 ? 'ROOF' : `${fl}`, cx, top - 18, PAL.orange, 'center');
      rect(cx + 14, top - 19, 2, 2, Math.floor(this.t * 8) % 2 ? PAL.green : '#103010');
      if (this.waited > 1) waitDots();
      return;
    }
    // across the roof to the stairwell door, the rest of the crew watching from the radio
    const ox = painting('roof-hub');
    RoofScreen.prototype.atmosphere.call(this, ox);
    const t = this.t, dx = ox + DOOR.x, dy = DOOR.y, dw = DOOR.w, dh = DOOR.h;
    // the door: opens as they get close, shuts behind them
    const open = Math.min(Math.max(0, (t - 1.55) / 0.35), Math.max(0, 1 - (t - 2.45) / 0.25), 1);
    if (open > 0) {
      rect(dx, dy, dw, dh, '#07090f');
      // the stairwell inside: a warm bulb and the first steps going down
      { const g = ctx2d(); g.save(); g.globalCompositeOperation = 'lighter'; disc(dx + dw / 2, dy + 14, 14, 'rgba(255,150,60,0.10)'); disc(dx + dw / 2, dy + 14, 6, 'rgba(255,170,80,0.16)'); g.restore(); }
      rect(dx + dw / 2 - 2, dy + 12, 4, 2, '#ffd8a0');
      for (let i = 0; i < 6; i++) rect(dx + 6 + i * 6, dy + dh - 30 + i * 5, dw - 12 - i * 6, 1, '#2a2430');
      // the panel swings toward us on its left hinge: narrower as it opens
      const pw = Math.max(3, Math.round(dw * (1 - open * 0.88)));
      rect(dx, dy, pw, dh, '#3e4a66'); rect(dx + pw - 1, dy, 1, dh, '#6a7898'); rect(dx, dy, pw, 1, '#6a7898');
      // light spills out onto the roof
      const g = ctx2d(); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,160,70,${(0.10 * open).toFixed(3)})`;
      g.beginPath(); g.moveTo(dx + pw, dy + dh); g.lineTo(dx + dw, dy + dh); g.lineTo(dx + dw + 30, 262); g.lineTo(dx + pw - 6, 262); g.fill(); g.restore();
    }
    // the rest of the crew at the radio crate (2x, the Roof's own spots, the
    // runner's front spot left empty), all eyes on the door
    const rd = this.app.tower?.ready() || [];
    const spots = huddle(ox, rd.length + 1).slice(1);
    rd.slice(0, spots.length).map((c, i) => ({ c, i, p: spots[i] })).sort((a, b) => a.p.y - b.p.y)
      .forEach(({ c, i, p }) => drawHeroPose(lookOf(c), 'idle', p.x, p.y, -1, t + i * 0.4, { scale: PS }));
    if (hero) {
      // a turn from the crate, a run back across the roof to the door (the
      // floor rises toward it: the door's sill is further away), then in
      const x0 = ox + CRATE.x, x1 = dx + dw / 2 + 2, run0 = 0.3, run1 = 2.05, sill = dy + dh;
      let x, y, a = 1, pose = 'run', fi;
      if (t < run0) { x = x0 - Math.round(4 * (t / run0)); y = FLOOR; pose = 'idle'; }
      else if (t < run1) { const q = (t - run0) / (run1 - run0); x = x0 - 4 + (x1 - x0 + 4) * q; y = FLOOR + (sill - FLOOR) * q; }
      else { const q = Math.min(1, (t - run1) / 0.4); x = x1 - 4 * q; y = sill - 2 * q; a = 1 - q; pose = q < 1 ? 'run' : 'idle'; }
      fi = frameAt(anim(hero, pose), t);
      if (a > 0) {
        // through the doorway: the frame's edges hide them as they step in
        const g = ctx2d(), inside = t >= run1;
        if (inside) { g.save(); g.beginPath(); g.rect(dx, 0, dw, dy + dh + 2); g.clip(); }
        drawFrame(hero, pose, fi, Math.round(x), Math.round(y), -1, { alpha: a, scale: PS });
        if (inside) g.restore();
      }
    }
    if (t > 2.5) rect(0, 0, view.W, 270, `rgba(5,7,12,${Math.min(1, (t - 2.5) / 0.4).toFixed(2)})`);
    const who = this.app.tower?.out ? this.app.tower.crewById(this.app.tower.out.crewId)?.name : null;
    const s = who ? `${who} takes the stairs down to floor 1` : 'Roof door: stairs down to floor 1';
    rect(view.W / 2 - textWidth(s) / 2 - 6, 244, textWidth(s) + 12, 13, 'rgba(10,13,22,0.85)');
    text(s, view.W / 2, 248, PAL.grey, 'center');
    if (this.waited > 1) waitDots();
  }

}

export class EndScreen {
  constructor(app, won) {
    this.app = app; this.name = won ? 'street' : 'fallen'; this.won = won; this.t = 0;
    this.menu = new Menu([{ label: 'New tower', act: () => app.towerSelect() }, { label: 'Title', act: () => app.toTitle() }], won ? { x: () => view.W - 90, y: 140, w: 140, h: 16, armAfter: 1, touch: { cols: 1, w: 140, y: 140 } } : { x: () => view.W / 2, y: 214, w: 140, h: 16, armAfter: 1, touch: { cols: 2, w: 110, y: 200 } });
  }
  update(dt) {
    this.t += dt;
    // Tower Fallen: one sign-off from Kilowatt over the static, if a landing was ever powered
    if (!this.won && !this.aired) { this.aired = true; say(fallenLine(this.app.tower)); }
    this.menu.update(dt);
  }
  draw() {
    const T = this.app.tower;
    if (this.won) {
      const ox = painting('street-dawn');
      // the survivors walk out of the doors into the dawn
      // (with vehicles in the convoy the crew drove off in the last one: nobody walks out again)
      if (!(T.stats.convoy && T.stats.convoy.vehicles > 0)) T.alive().forEach((c, i) => {
        const k = Math.min(1, Math.max(0, (this.t - i * 0.5) / 4));
        const x = ox + 300 + (i - 1) * 22 + k * 40 * (i % 2 ? 1 : -1);
        const y = 236 + k * 18;
        if (k >= 1) drawHeroPose(lookOf(c), 'victory', x, y, i % 2 ? 1 : -1, this.t + i * 0.3);
        else drawFrame(lookOf(c), 'run', frameAt(anim(c.hero, 'run'), this.t * 0.7), x, y, i % 2 ? 1 : -1);
      });
      rect(0, 0, view.W, 58, 'rgba(10,13,22,0.35)');
      text('THE STREET', view.W / 2, 14, PAL.yellow, 'center', PAL.red, 4);
      text('You beat the tower. Every death got you here.', view.W / 2, 44, PAL.white, 'center');
    } else {
      painting('roof-hub', 0.55);
      const m = uiArt('radio-monitor');
      if (m?.img) {
        const [mw0, mh0] = m.size || [128, 96];
        const S = mw0 >= 128 ? 1 : 2, mx = Math.round(view.W / 2 + (this.menu.grid ? 122 : 70)), my = 160;
        const g = ctx2d(); g.save(); g.imageSmoothingEnabled = false; g.drawImage(m.img, mx, my, mw0 * S, mh0 * S); g.restore();
        staticNoise(mx + m.screen.x * S, my + m.screen.y * S, m.screen.w * S, m.screen.h * S, 420, 0.7);
      }
      text('TOWER FALLEN', view.W / 2, 14, PAL.red, 'center', PAL.ink, 4);
      text('The whole crew is down. The radio hisses.', view.W / 2, 44, PAL.grey, 'center');
    }
    const rows = [
      ['Deepest floor', `${T.deepest} / ${T.height}`], ['Zombies killed', T.stats.kills], ['Rescues', T.stats.rescues],
      ['Supplies banked', this.won && T.stats.winBonus ? `${T.stats.banked} (+${T.stats.winBonus} win)` : T.stats.banked], ['Time', fmt(T.stats.timeMs)], ['Lives used', T.lifeNo],
    ];
    // the getaway: who got out (the convoy scene and the board come with the next milestone)
    const cv = this.won && T.stats.convoy;
    if (cv) { rows.push(['People out of the city', cv.people]); if (T.parts) rows.push(['Vehicles in the convoy', `${cv.vehicles} of ${cv.of}`]); }
    const px = this.won ? 14 : Math.round(view.W / 2 - 100);
    // Tower Fallen on a phone: the panel a little higher and tighter, so her sign-off strip fits between it and the buttons
    const tight = !this.won && touchUI(), py = tight ? 54 : 62, lh = tight ? 12 : 13;
    drawPanel(px, py, 200, (tight ? 18 : 20) + rows.length * lh, 0.95);
    rows.forEach(([a, b], i) => { text(a, px + 12, py + (tight ? 9 : 10) + i * lh, PAL.grey); text(String(b), px + 188, py + (tight ? 9 : 10) + i * lh, PAL.white, 'right'); });
    this.menu.draw();
    // out of the convoy scene the same way it came in: a short dawn-light fade
    if (this.won && this.t < 0.6) rect(0, 0, view.W, 270, `rgba(255,236,200,${(1 - this.t / 0.6).toFixed(3)})`);
    // her sign-off: under the stats, above the buttons
    if (!this.won) drawOnAir(null, tight ? 148 : 162, this.t);
  }

}
function heartIcon(x, y, v) {
  const shape = ['##.##', '#####', '.###.', '..#..'];
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') rect(x + i, y + j, 1, 1, v === 2 || i < 3 ? PAL.red : '#3a2030'); });
}
const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
