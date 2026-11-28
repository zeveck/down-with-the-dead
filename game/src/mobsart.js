// mobsart.js: how the new zombies look. Animation picks for the new kinds and
// bosses, the elites' live overlays (flames, gas, a rager's shake), the
// Specimen on the ceiling, the Middle Manager's desk fortress, wet floors,
// gas clouds, thrown briefcases / bottles / staplers / goo, the boss health
// bar and the 80s name card. Everything here is look only (the cosmetic clock
// and id hashes; no gameplay stream).
import { ROOM_H, DUCT_H } from './consts.js';
import { rect, frame, text, textWidth, PAL, view, img, ctx2d, sx } from './render.js';
import { drawFrame, frameAt, anim, charDef } from './sprites.js';
import { A, im, item } from './assets.js';
import { BOSSES, ELITE_COL } from './mobs.js';
import { blackbox } from './blackbox.js';

// Which animation and frame a new kind or boss shows (null: the usual pick).
export function mobAnim(z, t, def) {
  const an = def?.animations;
  if (!an) return null;
  const lt = (a, sp = 1) => frameAt(an[a], t * sp + ((z.x * 7) % 13) / 13);
  switch (z.type) {
    case 'riot': if (z.shieldUp > 0) return { a: 'knocked', fi: 0 }; break;
    case 'mascot': if (z.wobble > 0) return { a: 'wobble', fi: lt('wobble') }; break;
    case 'exec': if (z.act) return { a: 'attack', fi: z.act.t >= 0.28 ? 1 : 0 }; break;
    case 'janitor': if (z.act) return { a: 'slide', fi: z.act.t < 0.25 ? 0 : 1 }; break;
    case 'maitre-d': case 'mall-santa': case 'middle-manager': {
      const k = z.act?.k;
      if (k === 'summon' && an.summon) return { a: 'summon', fi: z.act.t > 0.4 ? 1 : 0 };
      if (k === 'summon' && an.shout) return { a: 'shout', fi: z.act.t > 0.4 ? 1 : 0 };
      if ((k === 'throw' || k === 'fling' || k === 'swipe') && an.attack) return { a: 'attack', fi: z.act.t > 0.35 ? 1 : 0 };
      if ((k === 'throw' || k === 'swipe') && an.shout) return { a: 'shout', fi: z.act.t > 0.3 ? 1 : 0 };
      if (z.type === 'middle-manager') return { a: 'idle', fi: lt('idle', 1) };
      break;
    }
    case 'doorman':
      if (z.stun > 0 && an.stun) return { a: 'stun', fi: lt('stun') };
      if (z.charge) return { a: z.charge.t < z.charge.wind ? 'idle' : 'charge', fi: z.charge.t < z.charge.wind ? 0 : lt('charge', 1.5) };
      if (z.act?.k === 'swipe') return { a: 'walk', fi: z.act.t > 0.35 ? 2 : 0 };
      break;
  }
  return null;
}

// the elites' live looks over the drawn frame (flames, gas wisps, a rager's
// shake comes from drawZombie) and the boss's hurt blink
export function mobOverlay(z, X, Y, t) {
  const P = A.elite?.parts;
  if (z.elite === 'burning' && P) {
    const fi = Math.floor(t * P.flames.fps + (z.x % 7)) % P.flames.files.length;
    const i = im(`sprites/${P.flames.files[fi]}`);
    if (i) img(i, X - P.flames.anchor[0], Y - 10 - P.flames.anchor[1], { flip: z.face < 0 });
  }
  if (z.elite === 'toxic' && P) {
    const fi = Math.floor(t * P.gas.fps + (z.x % 5)) % P.gas.files.length;
    const i = im(`sprites/${P.gas.files[fi]}`);
    if (i) { const g = ctx2d(); g.globalAlpha = 0.8; img(i, X - P.gas.anchor[0], Y - P.gas.feetRow, { flip: z.face < 0 }); g.globalAlpha = 1; }
  }
  if (z.type === 'riot' && z.shieldUp > 0 && Math.floor(t * 8) % 2) text('OPEN!', X, Y - z.h - 12, PAL.yellow, 'center', PAL.ink);
}

// The Specimen: ceiling-anchored (row 0 = the ceiling line), pulsing, a sac
// burst when it drops a bloater or loses a sac.
export function drawSpecimen(z, cam, oy, t) {
  const def = charDef('specimen');
  if (!def) return;
  const X = sx(z.x, cam);
  const a = z.act?.k === 'burst' ? 'burst' : 'idle';
  const fi = a === 'burst' ? (z.act.t > 0.2 ? 1 : 0) : frameAt(def.animations.idle, t);
  const an = def.animations[a];
  const [fx, fy, fw, fh] = an.frames[fi];
  const sheet = im(`sprites/${def.sheet}`);
  if (!sheet) return;
  const g = ctx2d();
  const hurt = z.flash > 0 && Math.floor(t * 30) % 2;
  g.save();
  if (z.face < 0) { g.translate(X, 0); g.scale(-1, 1); g.drawImage(sheet, fx, fy, fw, fh, -an.anchorX, oy, fw, fh); }
  else g.drawImage(sheet, fx, fy, fw, fh, X - an.anchorX, oy, fw, fh);
  g.restore();
  if (hurt) { g.globalAlpha = 0.5; rect(X - 26, oy + 34, 52, 18, '#fffcf0'); g.globalAlpha = 1; }
  // the lash tell
  if (z.lash > 0 && Math.floor(t * 20) % 2) text('!', X, oy + 56, PAL.red, 'center', PAL.ink, 2);
  // burst sacs: dark scars where the glow was
  const gone = 4 - (z.sacs ?? 4);
  for (let k = 0; k < gone; k++) { const bx = X + [-18, 14, -6, 22][(k + (z.sacs ?? 4)) % 4] * (z.face < 0 ? -1 : 1); rect(bx - 3, oy + 44, 6, 4, '#1a2a14'); rect(bx - 1, oy + 48, 2, 3 + ((Math.floor(t * 3) + k) % 3), '#7bd84a'); }
}

// Behind the darkness pass: wet floors, the desk fortress, the swarm's grate.
export function drawMobBack(floor, cam, oy, t, vis, litAt) {
  for (const w of floor.wet || []) {
    if (!vis(w.x0, w.x1) || !litAt(w.x0)) continue;
    const a = Math.min(1, w.t / 1.5);
    const X0 = sx(w.x0, cam), wd = Math.max(2, w.x1 - w.x0);
    const g = ctx2d(); g.globalAlpha = 0.75 * a;
    rect(X0, oy + ROOM_H - 1, wd, 1, '#6fd3e0'); rect(X0 + 2, oy + ROOM_H - 2, Math.max(1, wd - 4), 1, 'rgba(160,230,255,0.6)');
    if (Math.floor(t * 3 + w.x0) % 5 === 0) rect(X0 + ((Math.floor(t * 7) * 5) % wd), oy + ROOM_H - 2, 1, 1, PAL.white);
    g.globalAlpha = 1;
    // the yellow wet-floor sign at the patch's start
    if (wd > 16) { const sxp = X0 + 2; rect(sxp, oy + ROOM_H - 9, 5, 8, PAL.yellow); rect(sxp + 1, oy + ROOM_H - 8, 3, 1, PAL.ink); rect(sxp + 2, oy + ROOM_H - 6, 1, 3, PAL.ink); }
  }
  const dk = floor.desk;
  if (dk && vis(dk.x - 40, dk.x + 40)) {
    const it = item('zone2/desk-fortress');
    const X = sx(dk.x, cam), Y = oy + ROOM_H;
    if (it?.img) img(it.img, X - it.anchor[0], Y - it.anchor[1], { flip: (floor.bossZ?.face || 1) < 0 });
    else { rect(X - dk.w / 2, Y - dk.h, dk.w, dk.h, '#5a3a24'); frame(X - dk.w / 2, Y - dk.h, dk.w, dk.h, '#2a1a10'); }
    if (dk.flash > 0) { const g = ctx2d(); g.globalAlpha = 0.5; rect(X - dk.w / 2, Y - dk.h, dk.w, dk.h, '#fffcf0'); g.globalAlpha = 1; }
    // cracks as it takes blasts
    const dmg = 10 - dk.hp;
    for (let k = 0; k < Math.min(5, dmg); k++) rect(X - 14 + k * 7, Y - dk.h + 4 + (k % 2) * 6, 1, 6, '#1a0e08');
  }
  const s = floor.swarm;
  if (s && s.state === 'warn' && vis(s.x - 10, s.x + 10)) {
    const X = sx(s.x, cam) + (Math.floor(t * 30) % 2 ? 1 : -1);
    rect(X - 6, oy + DUCT_H - 3, 12, 3, '#3a3e44');
    text('!', sx(s.x, cam), oy + DUCT_H + 4, PAL.red, 'center', PAL.ink, 2);
  }
  // the arena glows red while its doors are sealed
  const a = floor.arena;
  if (a && a.state === 'on' && vis(a.x0, a.x1) && Math.floor(t * 2) % 2) rect(sx(a.x0, cam), oy, a.x1 - a.x0, 3, 'rgba(255,40,40,0.8)');
}

// In front: gas clouds, thrown things.
export function drawMobFront(floor, cam, oy, t) {
  for (const gc of floor.gas || []) {
    const X = sx(gc.x, cam), k = Math.min(1, gc.t / 0.8);
    for (let i = 0; i < 9; i++) {
      const ang = i * 0.7 + t * (0.6 + (i % 3) * 0.2), r = 8 + (i % 4) * 4;
      const px = X + Math.cos(ang) * r, py = oy + ROOM_H - 12 + Math.sin(ang * 1.3) * 6 - (i % 3) * 4;
      const g = ctx2d(); g.globalAlpha = 0.45 * k; rect(px - 3, py - 3, 6 + (i % 2) * 2, 5, i % 2 ? '#9ae84a' : '#c8f070'); g.globalAlpha = 1;
    }
  }
  for (const p of floor.mobShots || []) {
    const X = sx(p.x, cam), Y = oy + Math.round(p.y), sp = Math.floor(p.t * 14) % 4;
    if (p.kind === 'briefcase') { rect(X - 3, Y - 2, 6, 5, '#5a3a20'); rect(X - 3, Y - 2, 6, 1, '#8a5a30'); rect(X - 1, Y - 3 - (sp % 2), 2, 1, '#c8a060'); rect(X - 1, Y, 2, 1, '#e0b040'); }
    else if (p.kind === 'bottle') { const d = sp % 2 ? 1 : -1; rect(X - 1, Y - 3, 3, 6, '#2a5a2a'); rect(X - 1 + d, Y - 5, 2, 2, '#e0c860'); rect(X, Y - 2, 1, 2, '#6aa86a'); }
    else if (p.kind === 'stapler') { rect(X - 3, Y - 1, 6, 2, '#2a2a30'); rect(X - 3, Y - 2 - (sp % 2), 5, 1, '#c8303a'); }
    else if (p.kind === 'goo') {
      if (p.wait > 0) { rect(X - 1, oy + 2, 2, 2 + Math.round((0.6 - p.wait) * 8), '#7bd84a'); if (Math.floor(t * 12) % 2) rect(X - 2, oy + ROOM_H - 1, 4, 1, 'rgba(123,216,74,0.6)'); }
      else { rect(X - 2, Y - 3, 4, 5, '#7bd84a'); rect(X - 1, Y - 2, 2, 2, '#c8ff9a'); }
    }
  }
}

// The boss health bar: name, a segmented bar, the seal's countdown.
export function drawBossBar(info, touch, t) {
  if (!info) return;
  // top centre, between the hero's block and the floor counter
  const W = view.W, bw = Math.max(110, Math.min(170, W - 330)), x = Math.round(W / 2 - bw / 2 + (touch ? -20 : 0)), y = 5;
  rect(x - 4, y - 3, bw + 8, 22, 'rgba(10,13,22,0.88)');
  const B = BOSSES[info.id];
  frame(x - 4, y - 3, bw + 8, 22, B?.accent || PAL.red);
  text(info.name, x, y, PAL.white, 'left', PAL.ink);
  // the seal's countdown: a padlock and the seconds left
  if (info.left != null) { const s = `${Math.ceil(info.left)}s`, c = info.left < 10 && Math.floor(t * 4) % 2 ? PAL.yellow : PAL.red, lx = x + bw - textWidth(s) - 7; text(s, x + bw, y, c, 'right', PAL.ink); rect(lx, y + 2, 5, 4, c); frame(lx + 1, y - 1, 3, 4, c); }
  const k = Math.max(0, Math.min(1, info.hp / info.max));
  rect(x, y + 10, bw, 6, '#2a1018');
  rect(x, y + 10, Math.round(bw * k), 6, info.hitT > 0 ? PAL.white : '#d8303a');
  rect(x, y + 10, Math.round(bw * k), 1, '#ff8a7a');
  for (let s = 1; s < 10; s++) rect(x + Math.round((bw * s) / 10), y + 10, 1, 6, 'rgba(10,13,22,0.6)');
}

// The name card: an 80s freeze-frame like the hero shot (letterbox, speed
// lines, a slab in the boss's colours, the boss at 2x, the name slamming in).
export function drawBossCard(card, W, hx, hy) {
  const t = card.t, B = BOSSES[card.id], g = ctx2d();
  const out = Math.max(0, (t - (card.life - 0.25)) / 0.25);
  const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 2;
  g.globalAlpha = 0.4 * (1 - out); rect(0, 0, W, 270, B.color); g.globalAlpha = 1;
  rect(0, 0, W, 270, `rgba(5,7,12,${(0.4 * (1 - out)).toFixed(3)})`);
  if (out < 1) {
    g.strokeStyle = `rgba(255,90,70,${(0.3 * (1 - out)).toFixed(2)})`; g.lineWidth = 1; g.beginPath();
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + Math.sin(k * 5.1 + Math.floor(t * 20)) * 0.1, r0 = 40 + ((k * 11 + Math.floor(t * 30)) % 17);
      g.moveTo(Math.round(hx + Math.cos(a) * r0) + 0.5, Math.round(hy + Math.sin(a) * r0) + 0.5);
      g.lineTo(Math.round(hx + Math.cos(a) * 420) + 0.5, Math.round(hy + Math.sin(a) * 420) + 0.5);
    }
    g.stroke();
  }
  const bar = Math.round(24 * ease(t / 0.15) * (1 - out));
  rect(0, 0, W, bar, PAL.ink); rect(0, 270 - bar, W, bar, PAL.ink);
  if (bar >= 20) { text('BOSS', 10, 9, PAL.red, 'left', null, 1, true); text(`BOSS HP ${Math.ceil(card.hp)} / ${card.maxHp}`, W - 10, 9, PAL.yellow, 'right', null); } // touch: Map and Pause hide during the card
  const sk = ease((t - 0.05) / 0.2), wSlab = Math.min(W - 40, 380), sxs = Math.round(W - wSlab + 360 * (1 - sk) - out * (W + 40));
  const y0 = 150, y1 = 212, slant = 18;
  g.fillStyle = PAL.ink; g.beginPath(); g.moveTo(sxs + 3, y0 + 3); g.lineTo(W + 20, y0 + 3); g.lineTo(W + 20, y1 + 3); g.lineTo(sxs + slant + 3, y1 + 3); g.fill();
  g.fillStyle = B.color; g.beginPath(); g.moveTo(sxs, y0); g.lineTo(W + 20, y0); g.lineTo(W + 20, y1); g.lineTo(sxs + slant, y1); g.fill();
  g.fillStyle = 'rgba(5,7,12,0.4)'; g.beginPath(); g.moveTo(sxs + 6, y0 + 22); g.lineTo(W + 20, y0 + 22); g.lineTo(W + 20, y1); g.lineTo(sxs + slant, y1); g.fill();
  rect(sxs + 2, y0, W - sxs, 3, B.accent);
  // the boss at 2x standing on the slab (the Specimen hangs from its top edge)
  const def = charDef(card.id);
  if (def) {
    const pk = ease((t - 0.1) / 0.2), bx = sxs + wSlab - 70 + Math.round((1 - pk) * 40);
    if (card.id === 'specimen') {
      const an = def.animations.idle, [fx, fy, fw, fh] = an.frames[Math.floor(t * 3) % an.frames.length], sh = im(`sprites/${def.sheet}`);
      if (sh) g.drawImage(sh, fx, fy, fw, fh, bx - fw, y0 - 100, fw * 2, fh * 2);
    } else drawFrame(card.id, card.id === 'middle-manager' ? 'shout' : def.animations.attack ? 'attack' : 'idle', t > 0.5 ? 1 : 0, bx, y1 - 2, -1, { scale: 2 });
  }
  const nt = t - 0.22;
  if (nt > 0) {
    const nx = sxs + 26, room = W - nx - 96;
    let sc = nt < 0.06 ? 5 : 3;
    while (sc > 2 && textWidth(card.name, sc, true) > room) sc--; // a long name drops a size
    text(card.name, nx, y0 + (sc >= 4 ? -10 : sc === 3 ? 4 : 8), PAL.white, 'left', PAL.red, sc, true);
    if (nt > 0.12) text(card.tag, nx, y0 + 30, B.accent, 'left', PAL.ink, 1);
    if (nt > 0.2) text('THE DOORS ARE SEALED. 90 SECONDS.', nx, y0 + 44, '#ff8a7a', 'left', PAL.ink, 1);
  }
  if (t > 0.5 && out === 0) text(card.touch ? 'tap: fight' : 'any button: fight', 10, 270 - 16, PAL.grey, 'left', null);
}

// Mk II+ map marks: an elite's ring in its colour, a boss's crown
// a boss's crown shows whenever the boss is on the map; elites' marks at Mk II+ (always: the key)
export function mapMark(z, x, y, s, always = false) {
  if (z.boss) { const c = PAL.red; rect(x - 2 * s, y - 9 * s, 5 * s, s, c); rect(x - 2 * s, y - 10 * s, s, s, c); rect(x, y - 10 * s, s, s, c); rect(x + 2 * s, y - 10 * s, s, s, c); return; }
  if (blackbox.level < 2 && !always) return;
  if (z.elite) { const c = ELITE_COL[z.elite] || PAL.yellow; rect(x - s, y - 7 * s, 3 * s, s, c); rect(x, y - 8 * s, s, 3 * s, c); }
}
export { anim };
