// onair.js: Kilowatt on the air. Her lines queue and never overlap; each plays
// on the voice bus (audio.dj) while the ON AIR strip shows its caption: her
// 32x32 portrait, a blinking red dot and "ON AIR" on the left, the subtitle
// in a 236 px column (2x on phones, 1x on a desktop, two lines a page, each
// page timed by its share of the recording) and one cyan tag row for the
// specifics the recording never says. The strip stays about 2 s after the
// line. She fades out in 0.25 s when someone is sent, when a hero speaks or
// when the screen changes (main.js calls hush()).
import { rect, frame, text, textWidth, img, PAL, view, ctx2d } from './render.js';
import { ui as uiArt } from './assets.js';
import { touchUI } from './ui.js';
import { audio } from './audio.js';
import { captionPages, pageTimes, pageCap, pageLines, voiceId } from './convoy.js';

export const STRIP_W = 284, STRIP_H = 50, COL_W = 236, LINGER = 2;
// a phone 800+ CSS px wide has the room: its strip is wider (a 292 px column), so fewer captions break mid-phrase
const WIDE_W = 340;
export const wide = () => touchUI() && (view.W * (view.scale || 1)) / (view.dpr || 1) >= 800 && view.W >= 560;
export const stripW = () => (wide() ? WIDE_W : STRIP_W);
export const colW = () => stripW() - 48;
export const air = { cur: null, queue: [], log: [] };
const FADE = 0.15;

// line: { id, tag, text, static? } from convoy.js's pickers (null: nothing to say)
// o.onEnd(ok): called once when the line is over: ok = it played through; false = it was cut
// short (a screen change, Send, a hero's line) or never got its turn.
export function say(line, o = {}) {
  if (!line || !line.id) return null;
  air.queue.push({ ...line, onEnd: o.onEnd || null });
  air.log.push({ id: line.id, tag: line.tag || '' }); if (air.log.length > 30) air.log.shift();
  return line;
}
const end = (l, ok) => { if (l && l.onEnd && !l.ended) { l.ended = true; l.onEnd(ok); } };
export function hush(fade = 0.25) {
  const was = [air.cur, ...air.queue];
  air.cur = null; air.queue.length = 0;
  for (const l of was) end(l, false);
  audio.djStop(fade);
}
export const onAir = () => !!air.cur;
// on the air, or about to be (a line waiting its turn): what sits under the strip takes its place at once
export const airing = () => !!air.cur || air.queue.length > 0;
// the caption's pages for a line at this device's text size
export function pagesOf(s, scale = capScale(), id = '') { return captionPages(s, colW() / scale, (q) => textWidth(q), pageLines(id, scale), pageCap(id, scale)); }
export const capScale = () => (touchUI() ? 2 : 1);

export function tick(dt) {
  const c = air.cur;
  if (c) {
    c.t += dt;
    // a hero's line took the voice bus: her caption goes with her voice
    if (audio.djWasCut()) { air.cur = null; end(c, false); return; }
    if (c.t >= c.dur) end(c, true); // said in full (the strip lingers a moment more)
    if (c.t >= c.dur + LINGER) air.cur = null;
  }
  // she always gives way to a hero's line: the next of hers waits for it (a few seconds at most)
  if (!air.cur && air.queue.length && audio.heroSpeaking() && (air.waited = (air.waited || 0) + dt) < 4) return;
  air.waited = 0;
  if (!air.cur && air.queue.length) {
    const l = air.queue.shift(), vid = voiceId(l.id);
    const dur = audio.entry(vid)?.dur || Math.max(2, l.text.length * 0.06);
    const pages = pagesOf(l.text, capScale(), l.id), times = pageTimes(pages, dur);
    air.cur = { ...l, w: stripW(), t: 0, dur: Math.max(dur, times.reduce((a, b) => a + b, 0)), pages, times, scale: capScale(), voiced: audio.dj(vid, { static: l.static || 0 }) };
  }
}

// which page of the caption is up at time t
function pageAt(c) {
  let t = c.t, i = 0;
  while (i < c.pages.length - 1 && t >= c.times[i]) { t -= c.times[i]; i++; }
  return i;
}

// The strip, its top-left at (x, y). line: air.cur, or any { text, tag, pages, times, t, scale, static }.
export function drawStrip(line, x, y, t = 0, alpha = 1) {
  if (!line) return;
  const g = ctx2d();
  g.save(); g.globalAlpha = Math.max(0, Math.min(1, alpha));
  x = Math.round(x); y = Math.round(y);
  const SW = line.w || stripW();
  rect(x, y, SW, STRIP_H, 'rgba(8,10,18,0.94)');
  frame(x, y, SW, STRIP_H, '#f0389c'); frame(x + 1, y + 1, SW - 2, STRIP_H - 2, '#3a1430');
  // her portrait, the dot, ON AIR
  const pi = uiArt('kilowatt-32');
  rect(x + 5, y + 4, 34, 34, '#1b2238');
  if (pi?.img) img(pi.img, x + 6, y + 5); else rect(x + 6, y + 5, 32, 32, '#9a1c66');
  frame(x + 5, y + 4, 34, 34, '#9a1c66');
  // the blinking red dot on the portrait's corner, ON AIR under it (the 40 px left of the caption column)
  rect(x + 6, y + 5, 7, 7, 'rgba(8,10,18,0.8)');
  if (Math.floor(t * 2) % 2 === 0) { rect(x + 8, y + 6, 3, 5, PAL.red); rect(x + 7, y + 7, 5, 3, PAL.red); }
  text('ON AIR', x + 6, y + 41, PAL.white, 'left', null);
  // static over the strip while the signal is bad
  const L = line.static || 0;
  const s = line.scale || capScale(), pages = line.pages || pagesOf(line.text, s, line.id || '');
  const pg = pages[Math.min(pages.length - 1, line.times ? pageAt(line) : 0)] || { lines: [] };
  const cx = x + 44, lh = s > 1 ? 13 : 9, top = y + (s > 1 ? (pg.lines.length > 2 ? 4 : 5) : 8);
  pg.lines.forEach((ln, i) => text(ln, cx, top + i * lh, PAL.white, 'left', PAL.ink, s, false));
  if (pages.length > 1) for (let i = 0; i < pages.length; i++) rect(x + SW - 6 - (pages.length - i) * 4, y + STRIP_H - 6, 2, 2, pages[i] === pg ? PAL.white : '#5a4a6a');
  if (line.tag) text(line.tag, cx, y + STRIP_H - 12, PAL.cyan, 'left', PAL.ink);
  if (L > 0) {
    g.save(); g.beginPath(); g.rect(x + 2, y + 2, SW - 4, STRIP_H - 4); g.clip();
    for (let i = 0; i < 26 * L; i++) { const k = Math.sin(i * 91.7 + Math.floor(t * 24) * 13.1) * 43758.5; const a = k - Math.floor(k), b = (k * 7.3) - Math.floor(k * 7.3); rect(x + 2 + a * (SW - 6), y + 2 + b * (STRIP_H - 5), 1 + ((i * 7) % 3), 1, i % 2 ? 'rgba(200,210,230,0.45)' : 'rgba(10,13,22,0.6)'); }
    g.restore();
  }
  g.restore();
}
// The strip for whatever is on the air now (nothing drawn in silence). Centred on view.W when x is null.
export function drawOnAir(x, y, t = 0) {
  if (!air.cur) return false;
  // it fades in and out (0.15 s), never pops
  const c = air.cur, a = Math.min(1, (c.t + 1 / 60) / FADE, (c.dur + LINGER - c.t) / FADE);
  drawStrip(c, x ?? Math.round(view.W / 2 - c.w / 2), y, t + c.t, a);
  return true;
}
