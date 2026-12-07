// audio.js: Web Audio with the generated files (assets/audio/manifest.json).
// Files are fetched and decoded with an offline context (no gesture needed);
// the live AudioContext starts on the first input. Music crossfades per zone
// and screen; effects use the suggested volumes and cycle their variants;
// UNIT-9's lines go through a robot filter.
// Loading (soundsets.js says which screen needs what): the loading bar waits
// only for what the title, the menus and the Roof can play; everything else
// is fetched after the title is up, in the order it will be needed, and
// decoded one file at a time. A screen that would play a sound opens only
// once its sounds are in (audio.ready / audio.need), so nothing is ever
// played late, skipped or stood in for. The code synth stays only as a
// fallback for a file that can't be decoded at all.
const KEY = 'dwtd-audio';
let ac = null, anMusic = null, anSfx = null, master = null, sfxBus = null, musicBus = null, voiceBus = null, muffle = null, muffleBus = null, noiseBuf = null;
const prefs = (() => { try { return { muted: false, sfx: 0.8, music: 0.6, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { muted: false, sfx: 0.8, music: 0.6 }; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} };

const entries = new Map();   // id -> { id, volume, loop, files: [path], kind, note }
const buffers = new Map();   // path -> AudioBuffer
const failed = new Set();    // paths that can't be used (synth fallback)
const cycle = new Map();     // id -> next variant index
const voices = new Map();    // id -> count playing
const loops = new Map();     // id -> { src, gain }
const recent = [];           // last ids played (debug)
const missed = [];           // sounds asked to play before they were loaded (must stay empty)
let offline = null;
let spectrumBuf = null;
function level() {}
const decodeCtx = () => (offline ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 44100, 44100));

// ---------------------------------------------------------------- loading
// One queue for every file: up to six fetches at a time (of the same rank, below), in the queue's order,
// and one decode at a time (a weak phone's title keeps its frame rate). A
// screen waiting on a set moves that set to the front. A fetch that fails is
// tried again (with a growing pause); the loading bar's files give up after a
// few tries (the title still comes up, as before), the rest keep trying.
const FETCHES = 6;
const queue = [];            // paths waiting, in order
const busy = new Set();      // paths being fetched or decoded
const tries = new Map();     // path -> failed fetches so far
const settled = new Map();   // path -> { p: Promise, done() }
const patient = new Set();   // paths that keep retrying (not the loading bar's)
let decoding = Promise.resolve();
const waits = new Set();     // { paths, res }: need() promises
const isIn = (p) => buffers.has(p) || failed.has(p);
function settle(p) {
  let s = settled.get(p);
  if (!s) { let done; const pr = new Promise((r) => { done = r; }); s = { p: pr, done }; settled.set(p, s); }
  return s;
}
function finished(p) {
  busy.delete(p); settle(p).done();
  for (const w of [...waits]) if (w.paths.every(isIn)) { waits.delete(w); w.res(); }
  pump();
}
// Each file has a rank (its set's place in the order; a set wanted now ranks before them all).
// Only files of the best rank in flight or waiting are fetched, so a set wanted first gets the
// whole connection (the title music doesn't share it with the Roof's clicks).
const rank = new Map();
let fronts = 0;
function pump() {
  for (let i = queue.length - 1; i >= 0; i--) if (isIn(queue[i]) || busy.has(queue[i])) queue.splice(i, 1);
  let best = Infinity;
  for (const p of busy) best = Math.min(best, rank.get(p) ?? 0);
  if (queue.length) best = Math.min(best, rank.get(queue[0]) ?? 0);
  while (busy.size < FETCHES && queue.length && (rank.get(queue[0]) ?? 0) <= best) {
    const p = queue.shift();
    busy.add(p);
    load(p);
  }
}
function load(p) {
  fetch(p).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((ab) => {
    // decode one at a time, a short breath between files
    decoding = decoding.then(() => new Promise((r) => setTimeout(r, 0)))
      .then(() => decodeCtx().decodeAudioData(ab))
      .then((b) => { buffers.set(p, b); }, () => { failed.add(p); })
      .then(() => finished(p));
  }, () => {
    const n = (tries.get(p) || 0) + 1; tries.set(p, n);
    busy.delete(p);
    if (!patient.has(p) && n >= 4) { failed.add(p); finished(p); return; }
    setTimeout(() => { if (!isIn(p) && !busy.has(p)) { queue.push(p); queue.sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)); pump(); } }, Math.min(10000, 500 * 2 ** n));
    pump();
  });
}
const pathsOf = (ids) => [...new Set(ids.flatMap((id) => entries.get(id)?.files || []))];
// queue these sounds' files (front: before everything already waiting)
function want(ids, front = false, r = 0) {
  const ps = pathsOf(ids).filter((p) => !isIn(p));
  if (front) r = -1e6 - ++fronts; // the newest wanted-now set first
  const set = new Set(ps);
  for (let i = queue.length - 1; i >= 0; i--) if (set.has(queue[i]) && (rank.get(queue[i]) ?? 0) > r) queue.splice(i, 1);
  const have = new Set(queue);
  for (const p of ps) if (!have.has(p) && !busy.has(p)) { rank.set(p, r); queue.push(p); }
  for (const p of ps) if (busy.has(p) && (rank.get(p) ?? 0) > r) rank.set(p, r);
  queue.sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)); // stable: in order within a rank
  pump();
}

// Read the manifest and start the loading bar's sounds; returns one promise
// per file for the bar (each settles when its file is decoded, or gave up).
export function preloadAudio(man, bootIds) {
  const add = (e, kind) => entries.set(e.id, { id: e.id, volume: e.volume ?? 0.7, loop: !!e.loop, kind, files: e.variants ? e.variants.map((v) => v.file) : [e.file], dur: e.duration || e.variants?.[0]?.duration, note: e.note || '', hero: e.hero, line: e.line });
  man.music.forEach((e) => add(e, 'music'));
  man.stings.forEach((e) => add(e, 'sting'));
  man.sfx.forEach((e) => add(e, 'sfx'));
  man.vo.forEach((e) => add(e, 'vo'));
  const ids = typeof bootIds === 'function' ? bootIds([...entries.values()]) : bootIds;
  want(ids);
  return pathsOf(ids).map((p) => settle(p).p);
}
// After the title is up: the rest, set by set in the order given (each a list of ids).
export function loadRestOfAudio(sets) {
  for (const p of pathsOf(sets.flat())) patient.add(p);
  sets.forEach((ids, i) => want(ids, false, i + 1));
}

function bufferOf(id, variant = null) {
  const e = entries.get(id);
  if (!e) return { e: null, buf: null };
  let i = 0;
  if (e.files.length > 1) {
    if (variant != null) i = variant;
    else { i = cycle.get(id) ?? Math.floor(Math.random() * e.files.length); cycle.set(id, (i + 1) % e.files.length); }
  }
  const path = e.files[i];
  return { e, buf: buffers.get(path) || null, path, failed: failed.has(path), i, n: e.files.length };
}

// ---------------------------------------------------------------- music
const music = { want: null, cur: null, src: null, gain: null, timer: null, duck: 1, loopN: 0, dj: 1 };
// Kilowatt on the air (the getaway): her one voice at a time, and a one-shot tune that can be cut
const dj = { id: null, src: null, gain: null, noise: null, cut: 0 };
let stingNow = null;
let heroLines = 0; // crew voice lines playing now (Kilowatt waits for them)
const musicLevel = () => prefs.music * music.duck * music.dj;
const TAIL = { 'music-z5': 6.5, 'music-z3': 2.2 }; // fade early before a track's own fade-out
function musicStart(id, fadeIn = 1.5) {
  const { e, buf } = bufferOf(id);
  if (!e || !ac) return;
  if (!buf) { // not decoded yet (never, with the screens' gates): note it, try again shortly
    miss(id);
    clearTimeout(music.timer);
    music.timer = setTimeout(() => { if (music.want === id) musicStart(id, fadeIn); }, 400);
    return;
  }
  const t = ac.currentTime;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(e.volume, t + fadeIn);
  const s = ac.createBufferSource(); s.buffer = buf; s.connect(g); g.connect(musicBus);
  s.start(t);
  musicStop(1.5);
  music.cur = id; music.src = s; music.gain = g;
  // the next loop: crossfade 1.5 s before the end (earlier for z5), and
  // now and then a short quiet gap so it doesn't drone
  const xf = 1.5, len = buf.duration - (TAIL[id] || 0.2);
  music.loopN++;
  const gap = music.loopN % 2 === 0 && id !== 'music-title' ? 2 + Math.random() * 2 : 0;
  clearTimeout(music.timer);
  music.timer = setTimeout(() => {
    if (music.want !== id) return;
    if (gap) { musicStop(xf); music.timer = setTimeout(() => { if (music.want === id) musicStart(id, 2.5); }, gap * 1000); }
    else musicStart(id, xf);
  }, Math.max(1, (len - xf)) * 1000);
}
function musicStop(fade = 1.5) {
  if (!music.src || !ac) return;
  const t = ac.currentTime, g = music.gain, s = music.src;
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + fade);
  s.stop(t + fade + 0.05);
  music.src = null; music.gain = null; music.cur = null;
}

// ---------------------------------------------------------------- effects
function robotChain(dest) {
  // ring modulation + a short metallic comb + a band-limited voice
  const input = ac.createGain();
  const dry = ac.createGain(); dry.gain.value = 0.55;
  const ring = ac.createGain(); ring.gain.value = 0;
  const osc = ac.createOscillator(); osc.type = 'sine'; osc.frequency.value = 55;
  const og = ac.createGain(); og.gain.value = 0.9; osc.connect(og); og.connect(ring.gain); osc.start();
  const comb = ac.createDelay(0.05); comb.delayTime.value = 0.011;
  const fb = ac.createGain(); fb.gain.value = 0.45; comb.connect(fb); fb.connect(comb);
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.6;
  input.connect(dry); input.connect(ring);
  dry.connect(comb); ring.connect(comb); dry.connect(bp); ring.connect(bp); comb.connect(bp);
  const out = ac.createGain(); out.gain.value = 1.25; bp.connect(out); out.connect(dest);
  return { input, stop: (t) => osc.stop(t) };
}

function playFile(id, o = {}) {
  const { e, buf, failed: bad, path, i: vi, n: vn } = bufferOf(id, o.variant);
  if (!e) return false;
  lastPlay = { id, path, variant: vi, of: vn, ok: !!buf };
  if (!buf) { if (bad || failed.has(e.files[0])) return 'fallback'; miss(id); return true; } // not loaded (never, with the screens' gates): noted
  const n = voices.get(id) || 0;
  if (n >= (o.max ?? 4)) return true;
  const t = ac.currentTime + (o.delay || 0);
  const s = ac.createBufferSource(); s.buffer = buf;
  s.playbackRate.value = o.rate ?? (e.kind === 'sfx' && o.vary !== false ? 0.94 + Math.random() * 0.12 : 1);
  const g = ac.createGain(); g.gain.value = e.volume * (o.vol ?? 1);
  s.connect(g);
  const bus = o.muffled ? muffleBus : e.kind === 'vo' ? voiceBus : e.kind === 'sting' ? musicBus : sfxBus;
  let robot = null;
  if (o.robot) { robot = robotChain(bus); g.connect(robot.input); } else g.connect(bus);
  s.start(t, 0, o.dur);
  if (o.sting) stingNow = { s, g };
  voices.set(id, n + 1);
  const heroLine = e.kind === 'vo' && e.hero !== 'dj';
  if (heroLine) heroLines++;
  s.onended = () => { voices.set(id, Math.max(0, (voices.get(id) || 1) - 1)); if (heroLine) heroLines = Math.max(0, heroLines - 1); robot?.stop(ac.currentTime); };
  recent.push(id); if (recent.length > 40) recent.shift();
  recentPaths.push(path); if (recentPaths.length > 40) recentPaths.shift();
  return true;
}
let lastPlay = null;
function miss(id) { missed.push({ id, at: +(performance.now() / 1000).toFixed(2) }); if (missed.length > 200) missed.shift(); }
// where the sound in a buffer starts and ends (past an mp3's silent padding), cached
const trims = new WeakMap();
function trimPoints(buf) {
  if (trims.has(buf)) return trims.get(buf);
  const d = buf.getChannelData(0), th = 0.004, sr = buf.sampleRate;
  let a = 0, b = d.length - 1;
  while (a < d.length && Math.abs(d[a]) < th) a++;
  while (b > a && Math.abs(d[b]) < th) b--;
  const out = [Math.min(a / sr, 0.1), Math.max(b / sr, buf.duration - 0.1)];
  trims.set(buf, out);
  return out;
}
const recentPaths = [];
// The Sound Check's music player: one track at a time from an offset, with
// the game's music stopped while it plays.
const preview = { id: null, src: null, gain: null, t0: 0, off: 0, dur: 0 };
function previewStop() {
  if (preview.src) { const t = ac.currentTime; preview.gain.gain.setTargetAtTime(0.0001, t, 0.03); preview.src.stop(t + 0.15); }
  preview.src = null; preview.id = null;
}

// a hidden tab goes quiet (music and loops too) and picks up where it was
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) { if (ac.state === 'running') { ac.suspend(); hiddenPaused = true; } }
  else if (hiddenPaused) { hiddenPaused = false; ac.resume(); }
});
let hiddenPaused = false;

export const audio = {
  start() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = prefs.muted ? 0 : 1; master.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = prefs.sfx; sfxBus.connect(master);
      voiceBus = ac.createGain(); voiceBus.gain.value = 1; voiceBus.connect(sfxBus);
      musicBus = ac.createGain(); musicBus.gain.value = prefs.music; musicBus.connect(master);
      // level taps before the mute (the Sound Check's meters move even when muted)
      anMusic = ac.createAnalyser(); anMusic.fftSize = 1024; anMusic.smoothingTimeConstant = 0.7; musicBus.connect(anMusic);
      anSfx = ac.createAnalyser(); anSfx.fftSize = 1024; anSfx.smoothingTimeConstant = 0.6; sfxBus.connect(anSfx);
      muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 380; muffle.Q.value = 0.8;
      muffleBus = ac.createGain(); muffleBus.gain.value = 1.4; muffleBus.connect(muffle); muffle.connect(sfxBus);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; // audio noise is cosmetic
      if (music.want) musicStart(music.want, 2);
      setTimeout(() => audio.onUnlock?.(), 50);
    }
    if (ac.state === 'suspended' && !document.hidden) ac.resume();
  },
  // true when sound is wanted but the browser hasn't let it start (a controller
  // press isn't a user gesture: a key, click or tap is needed)
  get waiting() { return !ac || ac.state !== 'running'; },
  toggleMute() { this.setMuted(!prefs.muted); return prefs.muted; },
  setMuted(m) { prefs.muted = !!m; save(); if (master) master.gain.setTargetAtTime(prefs.muted ? 0 : 1, ac.currentTime, 0.02); },
  get muted() { return prefs.muted; },
  get musicVol() { return prefs.music; },
  get sfxVol() { return prefs.sfx; },
  setMusicVol(v) { prefs.music = Math.max(0, Math.min(1, v)); save(); if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), ac.currentTime, 0.05); },
  setSfxVol(v) { prefs.sfx = Math.max(0, Math.min(1, v)); save(); if (sfxBus) sfxBus.gain.setTargetAtTime(prefs.sfx, ac.currentTime, 0.05); },
  // music for a screen or zone ('music-title', 'music-z1'..'music-z5', or null for silence)
  music(id) {
    if (music.want === id) return;
    music.want = id; music.loopN = 0;
    if (!ac) return;
    if (!id) { clearTimeout(music.timer); musicStop(1.5); return; }
    musicStart(id, 1.5);
  },
  duck(on) { music.duck = on ? 0.35 : 1; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), ac.currentTime, 0.15); },
  sting(id) { music.want = null; clearTimeout(music.timer); musicStop(0.6); this.stingStop(0.4); if (ac) playFile(id, { sting: true }); },
  // cut a one-shot tune still playing (the convoy's outro when its scene is skipped)
  stingStop(fade = 0.4) { if (!stingNow || !ac) return; const t = ac.currentTime; try { stingNow.g.gain.setValueAtTime(stingNow.g.gain.value, t); stingNow.g.gain.linearRampToValueAtTime(0.0001, t + fade); stingNow.s.stop(t + fade + 0.05); } catch {} stingNow = null; },
  // ---- Kilowatt on the air. One line at a time on the voice bus; the music ducks under her.
  // o.static 0..4: a fragment through a band-pass with radio static over it (4 the heaviest).
  // Returns true when her recording is playing (false: no file yet, or sound is off: the caption still shows).
  dj(id, o = {}) {
    this.djStop(0.05);
    dj.cut = 0;
    if (!ac || ac.state !== 'running') return false;
    const { e, buf, failed: bad } = bufferOf(id);
    if (e && !buf && !bad) miss(id);
    if (!e || !buf) return false;
    const t = ac.currentTime, L = Math.max(0, Math.min(4, o.static || 0));
    const s = ac.createBufferSource(); s.buffer = buf;
    const g = ac.createGain(); g.gain.value = e.volume * (o.vol ?? 1);
    s.connect(g);
    let noise = null;
    if (L > 0) {
      // the further from a signal, the narrower the band and the louder the hiss
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.5 + L * 0.9;
      const vg = ac.createGain(); vg.gain.value = 1.5 - L * 0.12;
      g.connect(bp); bp.connect(vg); vg.connect(voiceBus);
      const ns = ac.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
      const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.4;
      const ng = ac.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.022 * L, t + 0.15);
      // the hiss swells and drops like a drifting signal
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.7; const lg = ac.createGain(); lg.gain.value = 0.012 * L; lfo.connect(lg); lg.connect(ng.gain); lfo.start(t);
      ns.connect(nf); nf.connect(ng); ng.connect(voiceBus); ns.start(t);
      noise = { ns, ng, lfo };
    } else g.connect(voiceBus);
    s.start(t);
    Object.assign(dj, { id, src: s, gain: g, noise });
    s.onended = () => { if (dj.src === s) audio.djStop(0.2); };
    music.dj = 0.5; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), t, 0.12);
    recent.push(id); if (recent.length > 40) recent.shift();
    return true;
  },
  // she fades out in 0.2-0.3 s (someone is sent, a hero speaks, the screen changes)
  djStop(fade = 0.25) {
    if (!ac || !dj.src) { dj.src = null; dj.id = null; return; }
    const t = ac.currentTime;
    try { dj.gain.gain.cancelScheduledValues(t); dj.gain.gain.setValueAtTime(dj.gain.gain.value, t); dj.gain.gain.linearRampToValueAtTime(0.0001, t + fade); dj.src.onended = null; dj.src.stop(t + fade + 0.03); } catch {}
    if (dj.noise) { const n = dj.noise; try { n.ng.gain.cancelScheduledValues(t); n.ng.gain.setValueAtTime(Math.max(0.0001, n.ng.gain.value), t); n.ng.gain.linearRampToValueAtTime(0.0001, t + fade); n.ns.stop(t + fade + 0.03); n.lfo.stop(t + fade + 0.03); } catch {} }
    dj.src = null; dj.gain = null; dj.noise = null; dj.id = null;
    music.dj = 1; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), t, 0.25);
  },
  djPlaying: () => dj.id,
  heroSpeaking: () => heroLines > 0,
  // a hero's line cut hers short (the ON AIR strip goes with it): true once, then cleared
  djWasCut() { const c = dj.cut; dj.cut = 0; return !!c; },
  // a looping effect, on or off (horde, elevator hum, vent crawl)
  // o.trim: loop only the sound (an mp3's encoder padding at either end is
  // silence, a click in a loop); o.from: loop from that many seconds in (a rev-up
  // plays once, then its steady part repeats)
  loop(id, on, vol = 1, o = {}) {
    if (!ac) return;
    const cur = loops.get(id);
    if (on && !cur) {
      const { e, buf, failed: bad } = bufferOf(id);
      if (!buf) { if (!bad) miss(id); return; }
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      if (o.trim) { const [a, b] = trimPoints(buf); s.loopStart = Math.min(b - 0.05, Math.max(a, o.from || 0)); s.loopEnd = b; s.trimA = a; }
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.linearRampToValueAtTime(e.volume * vol, ac.currentTime + 0.3);
      s.connect(g); g.connect(sfxBus); s.start(ac.currentTime, s.trimA || 0);
      loops.set(id, { s, g });
      recent.push(id); if (recent.length > 40) recent.shift();
    } else if (!on && cur) {
      const t = ac.currentTime;
      cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(cur.g.gain.value, t); cur.g.gain.linearRampToValueAtTime(0.0001, t + 0.3);
      cur.s.stop(t + 0.35); loops.delete(id);
    }
  },
  stopLoops(prefix = '') { for (const id of [...loops.keys()]) if (id.startsWith(prefix)) this.loop(id, false); },
  voice(hero, kind) {
    const id = `${hero}-${kind}`;
    if (!entries.has(id)) return;
    if (dj.src) { this.djStop(0.25); dj.cut = 1; } // Kilowatt always gives way to a hero's line
    this.sfx(id, { robot: hero === 'unit9', vary: false, max: 1 });
  },
  sfx(id, o = {}) {
    if (!ac || ac.state !== 'running') return;
    const r = playFile(id, o);
    if (r === 'fallback' || r === false) synth(SYNTH_OF[id] || id, o);
  },
  play(name, o = {}) { this.sfx(LEGACY[name] || name, o); },
  has: (id) => entries.has(id),
  // ---- loading: is every file of these sounds in (decoded, or past saving)?
  ready: (ids) => pathsOf(ids).every(isIn),
  loaded: (id) => pathsOf([id]).every(isIn),
  // wanted now: these sounds' files go to the front of the queue; resolves when they're in
  need(ids) {
    const paths = pathsOf(ids);
    for (const p of paths) patient.add(p);
    if (paths.every(isIn)) return Promise.resolve();
    want(ids, true);
    return new Promise((res) => waits.add({ paths, res }));
  },
  // resolves when these sounds are in, without moving them up the queue
  when(ids) { const paths = pathsOf(ids); return paths.every(isIn) ? Promise.resolve() : new Promise((res) => waits.add({ paths, res })); },
  // wanted soon (the Roof's picked survivor, the next floor down): to the front of the queue, nothing waits
  prefetch(ids) { for (const p of pathsOf(ids)) patient.add(p); want(ids, true); },
  // the not-loaded log: sounds asked to play before their file was in (must stay empty)
  missed: () => missed.slice(),
  loading: () => ({ queued: queue.length, busy: busy.size, decoded: buffers.size, failed: failed.size }),
  entry: (id) => entries.get(id) || null,
  // Sound Check: play one entry's file (variant cycles unless given); returns what played.
  pad(id, o = {}) {
    if (!ac) this.start();
    const e = entries.get(id);
    if (!e || !ac) return null;
    if (e.kind === 'music' || e.kind === 'sting') return this.preview(id, 0);
    const r = playFile(id, { vary: false, max: 6, robot: e.hero === 'unit9', ...o });
    if (r === 'fallback') synth(SYNTH_OF[id] || id, o);
    return lastPlay && lastPlay.id === id ? { ...lastPlay } : { id, ok: false };
  },
  preview(id, offset = 0) {
    if (!ac) this.start();
    const e = entries.get(id);
    if (!e || !ac) return null;
    music.want = null; clearTimeout(music.timer); musicStop(0.3);
    previewStop();
    const path = e.files[0];
    const buf = buffers.get(path);
    preview.id = id; preview.dur = buf ? buf.duration : (e.dur || 0);
    if (!buf && failed.has(path)) { // it didn't load: say so, don't ask again
      preview.id = null;
      lastPlay = { id, path, variant: 0, of: 1, ok: false, failed: true };
      return { ...lastPlay };
    }
    if (!buf) { // not loaded yet (the Sound Check shows its pad as loading and doesn't press it): noted, queued first
      miss(id); want([id], true); preview.id = null;
      lastPlay = { id, path, variant: 0, of: 1, ok: false, loading: true };
      return { ...lastPlay };
    }
    const g = ac.createGain(); g.gain.value = e.volume;
    const s2 = ac.createBufferSource(); s2.buffer = buf; s2.connect(g); g.connect(musicBus);
    offset = Math.max(0, Math.min(buf.duration - 0.05, offset));
    s2.start(ac.currentTime, offset);
    s2.onended = () => { if (preview.src === s2) { preview.src = null; preview.id = null; } };
    Object.assign(preview, { src: s2, gain: g, t0: ac.currentTime, off: offset });
    recent.push(id); recentPaths.push(path);
    lastPlay = { id, path, variant: 0, of: 1, ok: true };
    return { ...lastPlay };
  },
  previewStop() { if (ac) previewStop(); },
  failed: (id) => { const e = entries.get(id); return !!e && e.files.some((f) => failed.has(f)); },
  previewState() { return { id: preview.id, playing: !!preview.src, pos: preview.src ? preview.off + (ac.currentTime - preview.t0) : 0, dur: preview.dur }; },
  // 0..1 levels and spectrum for the meters (before the mute)
  level(which = 'sfx') {
    const an = which === 'music' ? anMusic : anSfx;
    if (!an) return 0;
    const d = (level.buf ||= new Float32Array(1024)); an.getFloatTimeDomainData(d);
    let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    return Math.min(1, Math.sqrt(sum / d.length) * 3.2);
  },
  spectrum(n = 24, which = 'music') {
    const an = which === 'music' ? anMusic : anSfx;
    const out = new Array(n).fill(0);
    if (!an) return out;
    const d = (spectrumBuf ||= new Uint8Array(an.frequencyBinCount)); an.getByteFrequencyData(d);
    // log-spaced bands
    for (let b = 0; b < n; b++) {
      const lo = Math.floor(Math.pow(d.length, b / n)), hi = Math.max(lo + 1, Math.floor(Math.pow(d.length, (b + 1) / n)));
      let m = 0; for (let i = lo; i < hi && i < d.length; i++) m = Math.max(m, d[i]);
      out[b] = m / 255;
    }
    return out;
  },
  lastPlay: () => lastPlay,
  list: () => [...entries.values()].map((e) => ({ id: e.id, kind: e.kind, variants: e.files.length, loaded: e.files.every((f) => buffers.has(f)), failed: e.files.some((f) => failed.has(f)), line: e.line, hero: e.hero })),
  state: () => ({
    context: ac ? ac.state : 'none', unlocked: !!ac && ac.state === 'running', muted: prefs.muted, musicMuted: prefs.muted, sfxMuted: prefs.muted,
    musicVol: prefs.music, sfxVol: prefs.sfx, music: music.cur, musicWanted: music.want, ducked: music.duck < 1, dj: dj.id, djDuck: music.dj < 1,
    files: entries.size, decoded: buffers.size, failed: [...failed], loops: [...loops.keys()], recent: recent.slice(-12), recentPaths: recentPaths.slice(-12), lastPlay, preview: preview.id, synth: failed.size > 0,
  }),
};

// Old synth names used around the code -> manifest ids.
const LEGACY = {
  ui: 'ui-move', select: 'ui-select', static: 'radio-static', ding: 'elevator-ding', step: 'steps-shoes', groan: 'zombie-groan',
  whine: 'overload-whine', heal: 'pickup-medkit', pickup: 'pickup-supplies', boom: 'explosion', hit: 'zombie-hit', splat: 'zombie-splat',
  crunch: 'silent-crunch', creak: 'door-creak', doorKick: 'door-kick', kick: 'door-kick-shove', bite: 'zombie-bite', hurt: 'hurt',
  wake: 'wake-sting', jump: 'jump', land: 'land', toast: 'toast', scan: 'scan-pulse', fuseBox: 'fuse-flip', alarm: 'tripwire-alarm', smoke: 'smoke-puff',
};
// manifest id -> synth fallback name
const SYNTH_OF = Object.fromEntries(Object.entries(LEGACY).map(([a, b]) => [b, a]));
Object.assign(SYNTH_OF, { 'pistol-dual': 'pistols', shotgun: 'shotgun', 'silenced-shot': 'silenced', 'turret-shot': 'turretShot', 'turret-beep': 'beep', 'roll-whoosh': 'whoosh', 'robot-shutdown': 'off', 'death-male': 'die', 'death-female': 'die', 'steps-bare': 'step', 'vent-crawl': 'vent', 'map-open': 'ui' });

// ---------------------------------------------------------------- synth fallback
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function noise(t, dur, { type = 'lowpass', f = 2000, f2 = null, q = 0.7, vol = 0.5, a = 0.002, out = sfxBus } = {}) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ac.createGain(); env(g, t, a, vol, dur);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
}
function tone(t, dur, { type = 'sine', f = 440, f2 = null, vol = 0.3, a = 0.003, out = sfxBus } = {}) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ac.createGain(); env(g, t, a, vol, dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + a + dur + 0.05);
}
function synth(name, o = {}) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + 0.005;
  const out = o.muffled ? muffleBus : sfxBus;
  switch (name) {
    case 'pistols': noise(t, 0.07, { f: 3500, f2: 600, vol: 0.45 }); tone(t, 0.06, { type: 'square', f: 180, f2: 60, vol: 0.18 }); break;
    case 'shotgun': noise(t, 0.22, { f: 2400, f2: 200, vol: 0.8 }); tone(t, 0.18, { f: 110, f2: 40, vol: 0.6 }); break;
    case 'silenced': noise(t, 0.05, { type: 'bandpass', f: 1200, q: 1.5, vol: 0.3 }); break;
    case 'hit': noise(t, 0.05, { type: 'bandpass', f: 800, vol: 0.3 }); break;
    case 'splat': noise(t, 0.18, { f: 900, f2: 200, vol: 0.45 }); break;
    case 'crunch': noise(t, 0.09, { type: 'bandpass', f: 700, q: 2, vol: 0.4 }); break;
    case 'boom': noise(t, 0.9, { f: 3000, f2: 80, vol: 0.9 }); tone(t, 0.7, { f: 70, f2: 25, vol: 0.9 }); break;
    case 'fuse': tone(t, 0.05, { type: 'square', f: 1400, vol: 0.08 }); break;
    case 'kick': tone(t, 0.12, { f: 120, f2: 50, vol: 0.6 }); break;
    case 'whoosh': noise(t, 0.16, { type: 'bandpass', f: 600, f2: 2000, vol: 0.18 }); break;
    case 'doorKick': tone(t, 0.25, { f: 90, f2: 35, vol: 0.8 }); noise(t, 0.4, { f: 2500, f2: 300, vol: 0.6 }); break;
    case 'creak': tone(t, 0.6, { type: 'sawtooth', f: 180, f2: 260, vol: 0.06 }); break;
    case 'groan': tone(t, 0.9, { type: 'sawtooth', f: 95, f2: 70, vol: 0.12, a: 0.15, out }); break;
    case 'wake': tone(t, 0.07, { type: 'square', f: 880, vol: 0.1 }); tone(t + 0.08, 0.12, { type: 'square', f: 1320, vol: 0.1 }); break;
    case 'bite': noise(t, 0.08, { type: 'highpass', f: 1500, vol: 0.4 }); break;
    case 'hurt': tone(t, 0.18, { type: 'square', f: 300, f2: 120, vol: 0.2 }); break;
    case 'die': tone(t, 0.6, { type: 'sawtooth', f: 200, f2: 60, vol: 0.3 }); break;
    case 'jump': tone(t, 0.08, { type: 'square', f: 320, f2: 520, vol: 0.05 }); break;
    case 'land': case 'step': case 'vent': noise(t, 0.04, { f: 600, vol: 0.12 }); break;
    case 'pickup': case 'heal': tone(t, 0.08, { type: 'square', f: 988, vol: 0.08 }); tone(t + 0.08, 0.14, { type: 'square', f: 1318, vol: 0.08 }); break;
    case 'beep': tone(t, 0.06, { type: 'square', f: 1760, vol: 0.06 }); break;
    case 'turretShot': noise(t, 0.05, { type: 'bandpass', f: 2500, vol: 0.25 }); break;
    case 'off': tone(t, 0.3, { type: 'square', f: 400, f2: 60, vol: 0.12 }); break;
    case 'toast': case 'ui': tone(t, 0.04, { type: 'triangle', f: 900, vol: 0.06 }); break;
    case 'select': tone(t, 0.06, { type: 'square', f: 900, vol: 0.07 }); tone(t + 0.06, 0.08, { type: 'square', f: 1350, vol: 0.07 }); break;
    case 'static': noise(t, 1.5, { type: 'bandpass', f: 2600, q: 0.5, vol: 0.25, a: 0.02 }); break;
    case 'scan': tone(t, 1.2, { f: 300, f2: 2400, vol: 0.12 }); break;
    case 'whine': tone(t, 0.3, { type: 'sawtooth', f: 600, vol: 0.05 }); break;
    case 'smoke': noise(t, 0.5, { f: 1200, f2: 300, vol: 0.25, a: 0.02 }); break;
    case 'ding': tone(t, 0.5, { f: 1318, vol: 0.12 }); break;
    case 'fuseBox': noise(t, 0.04, { type: 'highpass', f: 3000, vol: 0.3 }); break;
    case 'alarm': tone(t, 0.25, { type: 'square', f: 880, f2: 660, vol: 0.08 }); break;
  }
}

// ---------------------------------------------------------------- floor events -> sounds
const SHOT = { pistols: 'pistol-dual', shotgun: 'shotgun', silenced: 'silenced-shot' };
export function soundEvents(events, floor) {
  const A = audio;
  let sig = false;
  for (const e of events) {
    switch (e.t) {
      case 'shot': if (e.sfx !== null) A.sfx(e.sfx || SHOT[e.weapon] || 'pistol-dual', e.found ? { max: 3 } : {}); break;
      // the Arsenal's held sounds (streams, the chainsaw, the mini-gun): seamless loops, mp3 padding trimmed
      case 'loop': A.loop(e.id, e.on, 1, { trim: true, from: e.from || 0 }); break;
      case 'sfx': A.sfx(e.id, e.opts || {}); break;
      case 'voice': A.voice(e.hero, e.kind); break;
      case 'hit': A.sfx('zombie-hit', { max: 3 }); break;
      case 'zdie':
        if (e.how === 'finish') { if (!sig) A.sfx('silent-crunch'); }
        else if (e.how === 'shatter') A.sfx('glass-crunch', { rate: 1.3, max: 2 });
        else { A.sfx('zombie-splat', { max: 3 }); if (e.type === 'bloater') A.sfx('bloater-pop'); }
        break;
      case 'finish': break; // the crunch plays with its zdie
      case 'boom':
        if (e.cause === 'overload') { if (A.has('overload-blast-big')) { A.sfx('overload-blast-big', { vary: false, max: 1 }); A.sfx('overload-blast', { vol: 0.6 }); } else { A.sfx('overload-blast'); A.sfx('explosion', { variant: 0, vol: 0.8 }); } }
        else A.sfx('explosion', { variant: e.chain >= 2 ? 0 : undefined, max: 3, rate: 0.9 + Math.random() * 0.15 });
        break;
      case 'fuse': A.sfx('turret-beep', { vol: 0.6, rate: 1.4, max: 2 }); break;
      case 'kickSwing': A.sfx('roll-whoosh', { vol: 0.35, rate: 1.4, max: 1 }); break;
      case 'takedownStart': A.sfx('roll-whoosh', { vol: 0.2, rate: 1.7, max: 1 }); if (e.hero === 'patch') A.voice('patch', 'clear'); break;
      // a hero's own takedown sound (audio manifest 'takedown-<hero>') replaces the crunch
      case 'stomp': if (e.hero && A.has(`takedown-${e.hero}`)) { A.sfx(`takedown-${e.hero}`, { max: 1 }); sig = true; } else if (e.brute) A.sfx('silent-crunch', { rate: 0.7 }); break;
      case 'shove': A.sfx('door-kick-shove'); break;
      case 'drumKick': A.sfx('door-kick-shove'); A.sfx('shield-clang', { rate: 0.7, vol: 0.9 }); break;
      case 'doorKick': A.sfx(e.blast ? 'door-smash' : 'door-kick'); break;
      case 'creak': A.sfx('door-creak', { vary: false }); break;
      case 'wake': A.sfx('wake-sting', { max: 2 }); break;
      case 'notice': {
        const z = floor.zombies.find((q) => q.id === e.id);
        const k = z?.shownType || z?.type;
        A.sfx(k === 'screamer' ? 'screamer-shriek' : k === 'runner' ? 'runner-screech' : k === 'brute' ? 'brute-roar' : k === 'crawler' ? 'crawler-skitter' : 'zombie-groan', { max: 2 });
        break;
      }
      case 'lunge': A.sfx('runner-screech', { vol: 0.6, max: 1 }); break;
      case 'bite': A.sfx('zombie-bite'); break;
      case 'hurt': A.sfx('hurt', { max: 1 }); break; // (Nick's "Ow! Glass!" went with the glass, request 70)
      case 'heroDie': {
        const id = floor.hero.def.id;
        A.sfx(id === 'unit9' ? 'robot-shutdown' : floor.hero.def.voice === 'f' ? 'death-female' : 'death-male', { vary: false });
        break;
      }
      case 'jump': A.sfx('jump', { max: 1 }); break;
      case 'land': if (e.v > 120) A.sfx('land', { max: 1, vol: Math.min(1.3, e.v / 300) }); break;
      case 'pickup': A.sfx(e.text === 'Snack' ? 'pickup-medkit' : 'pickup-supplies'); if (/supplies/.test(e.text)) A.sfx('heal-chime', { vol: 0.45, rate: 1.5 }); break; // supplies: a bright chime on top
      case 'beep': A.sfx('turret-beep', { max: 1 }); break;
      case 'turretShot': A.sfx('turret-shot', { max: 2 }); break;
      case 'turretOff': A.sfx('robot-shutdown', { vol: 0.6 }); break;
      case 'toast': if (e.kind !== 'line') A.sfx('toast', { max: 1, vary: false }); break;
      case 'smoke': A.sfx('smoke-puff'); break;
      case 'roll': A.sfx('roll-whoosh'); break;
      case 'slam': A.sfx('shoulder-slam'); break;
      case 'vent': A.sfx('switch-click', { vol: 0.8 }); break;
      case 'overload': A.sfx('scan-pulse'); if (e.auto) A.voice(floor.hero.def.vo || floor.hero.def.id, 'overload'); break; // a held Overload says it during the charge (fx.chargeLine)
      case 'overloadCancel': break;
      case 'overloadScan': A.sfx('overload-scan', { vary: false, max: 1 }); break;
      case 'fuseFlip': A.sfx('fuse-flip'); break;
      case 'horde': A.sfx('tripwire-alarm'); A.loop('horde-loop', true, 1.2); break;
      case 'listenStart': {
        const n = floor.zombies.filter((z) => floor.roomAt(z.x) === e.beyond).length;
        for (let k = 0; k < Math.min(3, n); k++) A.sfx('zombie-groan', { muffled: true, delay: k * 0.32, rate: 0.8 + k * 0.08, vol: 1.2, max: 3 });
        break;
      }
    }
  }
}
