// audio.js: Web Audio. For milestone 1 every sound is synthesised in code
// (oscillators and noise); milestone 2 swaps in the generated files.
// The AudioContext starts on the first input. Mute (M) is remembered.
const KEY = 'dwtd-audio';
let ac = null, master = null, sfxBus = null, muffle = null, muffleBus = null, noiseBuf = null;
const prefs = (() => { try { return { muted: false, sfx: 0.8, music: 0.6, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { muted: false, sfx: 0.8, music: 0.6 }; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} };

export const audio = {
  start() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = prefs.muted ? 0 : 1; master.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = prefs.sfx; sfxBus.connect(master);
      muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 420;
      muffleBus = ac.createGain(); muffleBus.gain.value = 1.6; muffleBus.connect(muffle); muffle.connect(sfxBus);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; // audio noise is cosmetic
    }
    if (ac.state === 'suspended') ac.resume();
  },
  toggleMute() { prefs.muted = !prefs.muted; save(); if (master) master.gain.value = prefs.muted ? 0 : 1; return prefs.muted; },
  get muted() { return prefs.muted; },
  state: () => ({ context: ac ? ac.state : 'none', musicMuted: prefs.muted, sfxMuted: prefs.muted, synth: true }),
  play,
};

function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function noise(t, dur, { type = 'lowpass', f = 2000, f2 = null, q = 0.7, vol = 0.5, a = 0.002, out = sfxBus } = {}) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ac.createGain(); env(g, t, a, vol, dur);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.05);
}
function tone(t, dur, { type = 'sine', f = 440, f2 = null, vol = 0.3, a = 0.003, out = sfxBus, vib = 0 } = {}) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  if (vib) { const l = ac.createOscillator(); l.frequency.value = vib; const lg = ac.createGain(); lg.gain.value = f * 0.04; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + a + dur + 0.05); }
  const g = ac.createGain(); env(g, t, a, vol, dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + a + dur + 0.05);
}

function play(name, o = {}) {
  if (!ac || ac.state !== 'running' || prefs.muted) return;
  const t = ac.currentTime + 0.005;
  const v = o.vol ?? 1;
  switch (name) {
    case 'pistols': noise(t, 0.07, { f: 3500, f2: 600, vol: 0.45 * v }); tone(t, 0.06, { type: 'square', f: 180, f2: 60, vol: 0.18 * v }); break;
    case 'shotgun': noise(t, 0.22, { f: 2400, f2: 200, vol: 0.8 * v }); tone(t, 0.18, { type: 'sine', f: 110, f2: 40, vol: 0.6 * v }); noise(t + 0.3, 0.05, { type: 'bandpass', f: 1800, vol: 0.2 }); noise(t + 0.38, 0.05, { type: 'bandpass', f: 1400, vol: 0.2 }); break;
    case 'silenced': noise(t, 0.05, { type: 'bandpass', f: 1200, q: 1.5, vol: 0.3 * v }); tone(t, 0.04, { f: 300, f2: 120, vol: 0.06 }); break;
    case 'hit': noise(t, 0.05, { type: 'bandpass', f: 800, vol: 0.3 }); tone(t, 0.05, { type: 'square', f: 140, f2: 70, vol: 0.12 }); break;
    case 'splat': noise(t, 0.18, { f: 900, f2: 200, vol: 0.45 }); tone(t, 0.12, { f: 90, f2: 40, vol: 0.3 }); break;
    case 'crunch': noise(t, 0.09, { type: 'bandpass', f: 700, q: 2, vol: 0.4 }); noise(t + 0.05, 0.06, { type: 'bandpass', f: 400, q: 2, vol: 0.3 }); break;
    case 'boom': {
      const s = o.big ? 1.6 : 1;
      noise(t, 0.9 * s, { f: 3000, f2: 80, vol: 0.9 }); tone(t, 0.7 * s, { f: 70, f2: 25, vol: 0.9 }); tone(t, 0.25, { type: 'square', f: 50, f2: 30, vol: 0.25 });
      if (o.big) tone(t + 0.05, 1.5, { f: 45, f2: 20, vol: 0.8 }); break;
    }
    case 'fuse': tone(t, 0.05, { type: 'square', f: 1400, vol: 0.08 }); break;
    case 'kick': tone(t, 0.12, { f: 120, f2: 50, vol: 0.6 }); noise(t, 0.06, { f: 1500, vol: 0.25 }); break;
    case 'whoosh': noise(t, 0.16, { type: 'bandpass', f: 600, f2: 2000, vol: 0.18 }); break;
    case 'doorKick': tone(t, 0.25, { f: 90, f2: 35, vol: 0.8 }); noise(t, 0.4, { f: 2500, f2: 300, vol: 0.6 }); noise(t + 0.35, 0.2, { f: 800, vol: 0.25 }); break;
    case 'creak': tone(t, 0.6, { type: 'sawtooth', f: 180, f2: 260, vol: 0.06, vib: 14 }); tone(t + 0.1, 0.45, { type: 'sawtooth', f: 330, f2: 240, vol: 0.04, vib: 9 }); break;
    case 'groan': { const out = o.muffled ? muffleBus : sfxBus; const f = o.f || 95; tone(t, 0.9, { type: 'sawtooth', f, f2: f * 0.75, vol: (o.muffled ? 0.16 : 0.1) * v, vib: 5, out, a: 0.15 }); break; }
    case 'wake': tone(t, 0.07, { type: 'square', f: 880, vol: 0.1 }); tone(t + 0.08, 0.12, { type: 'square', f: 1320, vol: 0.1 }); break;
    case 'notice': tone(t, 0.08, { type: 'square', f: 660, vol: 0.07 }); tone(t + 0.07, 0.09, { type: 'square', f: 990, vol: 0.07 }); break;
    case 'bite': noise(t, 0.08, { type: 'highpass', f: 1500, vol: 0.4 }); tone(t, 0.1, { type: 'square', f: 200, f2: 80, vol: 0.2 }); break;
    case 'hurt': tone(t, 0.18, { type: 'square', f: 300, f2: 120, vol: 0.2 }); break;
    case 'die': tone(t, 0.6, { type: o.f ? 'sine' : 'sawtooth', f: o.f || 200, f2: 60, vol: 0.3 }); noise(t, 0.5, { f: 600, vol: 0.2 }); break;
    case 'jump': tone(t, 0.08, { type: 'square', f: 320, f2: 520, vol: 0.05 }); break;
    case 'land': noise(t, 0.05, { f: 500, vol: 0.18 }); break;
    case 'step': noise(t, 0.025, { type: 'bandpass', f: 900, q: 2, vol: 0.06 }); break;
    case 'pickup': tone(t, 0.08, { type: 'square', f: 988, vol: 0.08 }); tone(t + 0.08, 0.14, { type: 'square', f: 1318, vol: 0.08 }); break;
    case 'heal': tone(t, 0.1, { f: 660, vol: 0.15 }); tone(t + 0.1, 0.2, { f: 990, vol: 0.15 }); break;
    case 'beep': tone(t, 0.06, { type: 'square', f: 1760, vol: 0.06 }); tone(t + 0.1, 0.06, { type: 'square', f: 1760, vol: 0.06 }); break;
    case 'turretShot': noise(t, 0.05, { type: 'bandpass', f: 2500, vol: 0.25 }); tone(t, 0.04, { type: 'square', f: 900, f2: 300, vol: 0.08 }); break;
    case 'off': tone(t, 0.3, { type: 'square', f: 400, f2: 60, vol: 0.12 }); break;
    case 'toast': tone(t, 0.05, { type: 'triangle', f: 1046, vol: 0.06 }); break;
    case 'ui': tone(t, 0.04, { type: 'square', f: 700, vol: 0.05 }); break;
    case 'select': tone(t, 0.06, { type: 'square', f: 900, vol: 0.07 }); tone(t + 0.06, 0.08, { type: 'square', f: 1350, vol: 0.07 }); break;
    case 'static': noise(t, o.dur || 1.5, { type: 'bandpass', f: 2600, q: 0.5, vol: 0.25, a: 0.02 }); break;
    case 'scan': tone(t, 1.2, { f: 300, f2: 2400, vol: 0.12 }); break;
    case 'whine': tone(t, 0.3, { type: 'sawtooth', f: 400 + (o.p || 0) * 1400, vol: 0.05 }); break;
    case 'smoke': noise(t, 0.5, { f: 1200, f2: 300, vol: 0.25, a: 0.02 }); break;
    case 'vent': noise(t, 0.05, { type: 'bandpass', f: 1600, q: 3, vol: 0.08 }); break;
    case 'ding': tone(t, 0.5, { f: 1318, vol: 0.12 }); tone(t + 0.2, 0.6, { f: 1046, vol: 0.12 }); break;
    case 'fuseBox': noise(t, 0.04, { type: 'highpass', f: 3000, vol: 0.3 }); tone(t + 0.05, 0.5, { type: 'sawtooth', f: 60, vol: 0.12 }); break;
    case 'alarm': tone(t, 0.25, { type: 'square', f: 880, f2: 660, vol: 0.08 }); tone(t + 0.25, 0.25, { type: 'square', f: 880, f2: 660, vol: 0.08 }); break;
  }
}

// Floor events -> sounds.
export function soundEvents(events, floor) {
  for (const e of events) {
    switch (e.t) {
      case 'shot': play(e.weapon); break;
      case 'hit': play('hit'); break;
      case 'zdie': play(e.how === 'finish' ? 'crunch' : 'splat'); break;
      case 'finish': play('crunch'); break;
      case 'boom': play('boom', { big: e.cause === 'overload' || e.chain >= 2 }); break;
      case 'fuse': play('fuse'); break;
      case 'kickSwing': play('whoosh'); break;
      case 'shove': play('kick'); break;
      case 'doorKick': play('doorKick'); break;
      case 'creak': play('creak'); break;
      case 'wake': play('wake'); break;
      case 'notice': play('notice'); break;
      case 'bite': play('bite'); break;
      case 'hurt': play('hurt'); break;
      case 'heroDie': play('die', { f: floor.hero.def.voice === 'f' ? 330 : 0 }); break;
      case 'jump': play('jump'); break;
      case 'land': play('land'); break;
      case 'pickup': play(e.text === 'Snack' ? 'heal' : 'pickup'); break;
      case 'beep': play('beep'); break;
      case 'turretShot': play('turretShot'); break;
      case 'turretOff': play('off'); break;
      case 'toast': play('toast'); break;
      case 'smoke': play('smoke'); break;
      case 'roll': case 'slam': play('whoosh'); break;
      case 'vent': case 'ventStep': play('vent'); break;
      case 'overload': play('scan'); break;
      case 'fuseFlip': play('fuseBox'); break;
      case 'horde': play('alarm'); break;
      case 'listenStart': {
        const n = floor.zombies.filter((z) => floor.roomAt(z.x) === e.beyond).length;
        for (let k = 0; k < Math.min(3, n); k++) setTimeout(() => play('groan', { muffled: true, f: 80 + k * 17 }), k * 280);
        break;
      }
    }
  }
}
