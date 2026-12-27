// input.js: keyboard + touch + gamepad -> one set of actions.
// - Quick presses are never missed: a key down queues a press that the next
//   update reads, even if the key is already up again.
// - Fresh presses: block() makes every held action count as up until it is
//   released (a button held through a death or a screen change does nothing).
// - Up (stick): counts only within 30 degrees of straight up with more than
//   0.6 tilt, and only after the stick came back below 0.3 since last time.
// Gameplay keys and buttons come from the player's bindings (controls.js,
// gamegen's references/controls.md; Settings > Controls). Menus keep their
// own fixed keys (arrows/WASD, Enter/Space, Esc) and read them directly.
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'fire', 'kick', 'special', 'use', 'swap', 'grenade', 'overload', 'map', 'pause', 'mute', 'hints', 'confirm', 'back', 'tabL', 'tabR', 'navU', 'navD', 'navL', 'navR'];

// Both layouts on by default: slot 0 is the WASD layout, slot 1 the Arrows one.
export const BINDINGS = {
  left: { name: 'Move left', keys: ['KeyA', 'ArrowLeft'], pad: [14] },
  right: { name: 'Move right', keys: ['KeyD', 'ArrowRight'], pad: [15] },
  use: { name: 'Use', keys: ['KeyW', 'ArrowUp'], pad: [5] },
  down: { name: 'Crouch / listen', keys: ['KeyS', 'ArrowDown'], pad: [13] },
  jump: { name: 'Jump', keys: ['Space', 'KeyZ'], pad: [0] },
  fire: { name: 'Fire', keys: ['KeyJ', 'KeyX'], pad: [2] },
  kick: { name: 'Kick / Takedown', keys: ['KeyK', 'KeyC'], pad: [1] },
  special: { name: 'Special', keys: ['KeyL', 'KeyV'], pad: [3] },
  // the Arsenal: found weapon <-> own gun (pad: R3, or a tap of L1, see readPad)
  swap: { name: 'Swap weapon', keys: ['KeyQ', 'Slash'], pad: [11] },
  // issue #14: throw a grenade (pad: d-pad up, which only doubled the stick's Up; not L3: a click while running threw one)
  grenade: { name: 'Grenade', keys: ['KeyG', 'Period'], pad: [12] },
  overload: { name: 'Overload (hold)', keys: ['KeyB'], pad: [4] },
  map: { name: 'Map', keys: ['Tab', 'KeyN'], pad: [8] },
  hints: { name: 'Show controls', keys: ['KeyH'], pad: [] },
  mute: { name: 'Mute', keys: ['KeyM'], pad: [] },
  pause: { name: 'Pause', keys: ['Escape', 'KeyP'], pad: [9], fixed: true },
};
// held movement: never blocked by a boss card, the hero card or a floor change
export const MOVES = ['left', 'right'];
export const LAYOUT_ACTIONS = ['left', 'right', 'use', 'down', 'jump', 'fire', 'kick', 'special', 'swap', 'grenade'];
// Swap weapon came after players had saved their own keys: a key or button they
// already gave to another action stays theirs (Swap keeps whatever is left), so
// the saved choices aren't thrown away as a clash.
try {
  const saved = JSON.parse(localStorage.getItem('dwtd-controls') || '{}');
  if (!saved.swap) {
    const usedK = new Set(Object.values(saved).flatMap((b) => b.keys || [])), usedP = new Set(Object.values(saved).flatMap((b) => b.pad || []));
    BINDINGS.swap.keys = BINDINGS.swap.keys.filter((k) => !usedK.has(k));
    BINDINGS.swap.pad = BINDINGS.swap.pad.filter((p) => !usedP.has(p));
    if (!BINDINGS.swap.keys.length) BINDINGS.swap.keys = ['KeyG'].filter((k) => !usedK.has(k));
  }
  // Grenade (issue #14) came later still: the same rule, so saved choices stay
  if (Object.keys(saved).length && !saved.grenade) {
    const usedK = new Set([...Object.values(saved).flatMap((b) => b.keys || []), ...BINDINGS.swap.keys]), usedP = new Set([...Object.values(saved).flatMap((b) => b.pad || []), ...BINDINGS.swap.pad]);
    BINDINGS.grenade.keys = BINDINGS.grenade.keys.filter((k) => !usedK.has(k));
    BINDINGS.grenade.pad = BINDINGS.grenade.pad.filter((p) => !usedP.has(p));
    if (!BINDINGS.grenade.keys.length) BINDINGS.grenade.keys = ['KeyF', 'KeyR', 'KeyT'].filter((k) => !usedK.has(k)).slice(0, 1);
    // a saved one-layout preset (WASD only, Arrows only) gets that layout's grenade key alone, so it still reads as its preset
    const lk = (saved.left && saved.left.keys) || [];
    if (lk.length === 1 && (lk[0] === 'KeyA' || lk[0] === 'ArrowLeft')) { const want = lk[0] === 'KeyA' ? 'KeyG' : 'Period'; if (!usedK.has(want)) BINDINGS.grenade.keys = [want]; }
    if (!BINDINGS.grenade.pad.length) BINDINGS.grenade.pad = [12, 10].filter((p) => !usedP.has(p)).slice(0, 1);
  }
} catch {}
export const controls = (typeof window !== 'undefined' && window.gameControls)
  ? window.gameControls.setup({ key: 'dwtd', actions: BINDINGS })
  : null;
// Ctrl and Alt are never game keys (Ctrl+W would close the tab): the Controls
// screen refuses them, and one saved by an older build is dropped here (the
// action keeps its other key, or gets its default back).
if (controls) for (const [a, b] of Object.entries(BINDINGS)) {
  if (b.fixed) continue;
  const ks = controls.keys(a);
  for (let i = ks.length - 1; i >= 0; i--) {
    if (!/^(Control|Alt)(Left|Right)$/.test(ks[i])) continue;
    if (!controls.clear(a, i)) controls.bindKey(a, i, b.keys[0]);
  }
}
// The presets: both layouts (the default), or one of them alone.
export const PRESETS = ['WASD', 'Arrows', 'Both'];
function presetKeys(p) {
  const out = {};
  for (const [a, b] of Object.entries(BINDINGS)) {
    if (b.fixed) continue;
    out[a] = LAYOUT_ACTIONS.includes(a) && p !== 'Both' ? [b.keys[p === 'WASD' ? 0 : 1] ?? b.keys[0]] : b.keys.slice();
  }
  return out;
}
export function currentPreset() {
  if (!controls) return 'Both';
  for (const p of PRESETS) {
    const k = presetKeys(p);
    if (Object.keys(k).every((a) => controls.keys(a).join() === k[a].join())) return p;
  }
  return 'Custom';
}
export function applyPreset(p) {
  const pads = Object.fromEntries(Object.keys(BINDINGS).map((a) => [a, controls.pad(a)]));
  controls.reset();
  if (p !== 'Both') for (const a of LAYOUT_ACTIONS) controls.clear(a, p === 'WASD' ? 1 : 0);
  // a preset changes keys only: the controller's buttons stay as chosen
  for (const [a, list] of Object.entries(pads)) if (list.length && list[0] !== controls.pad(a)[0]) controls.bindPad(a, 0, list[0]);
  kbSlot = 0;
}

// Always-on extras, unless the player gave that key or button to another action.
const KEY_EXTRA = { KeyE: 'use', Space: 'jump' };
const PAD_EXTRA = { 7: 'fire', 6: 'special', 12: 'up' };
// Menu keys (fixed).
const MENU_KEYS = {
  ArrowUp: ['navU'], KeyW: ['navU'], ArrowDown: ['navD'], KeyS: ['navD'], ArrowLeft: ['navL'], KeyA: ['navL'], ArrowRight: ['navR'], KeyD: ['navR'],
  Space: ['confirm'], Enter: ['confirm'], NumpadEnter: ['confirm'], Escape: ['back'], Backspace: ['back'],
  KeyQ: ['tabL'], BracketLeft: ['tabL'], PageUp: ['tabL'], KeyE: ['tabR'], BracketRight: ['tabR'], PageDown: ['tabR'],
};
const MENU_PAD = { 0: ['confirm'], 1: ['back'], 4: ['tabL'], 5: ['tabR'], 12: ['navU'], 13: ['navD'], 14: ['navL'], 15: ['navR'] };
// A gameplay action's keyboard name: which layout's key to show follows the
// movement keys the player last used in play (so with both on, the prompts match
// the hand; arrows in the menus don't switch it).
// Remembered across reloads; menus follow the keys pressed in them (menuSlot),
// play follows the keys pressed in play (kbSlot), and play also sets menuSlot.
const SLOT_KEY = 'dwtd-kbslot';
let kbSlot = 0, menuSlot = 0;
try { const v = JSON.parse(localStorage.getItem(SLOT_KEY) || 'null'); if (v) { kbSlot = v.play | 0; menuSlot = v.menu | 0; } } catch (e) {}
function saveSlots() { try { localStorage.setItem(SLOT_KEY, JSON.stringify({ play: kbSlot, menu: menuSlot })); } catch (e) {} }
function keyActs(code) {
  const out = [];
  const a = controls ? controls.keyAction(code) : null;
  if (a) {
    out.push(a);
    if (a === 'use') out.push('up'); // Use, held 0.3 s, also takes an upward way
  } else if (KEY_EXTRA[code]) { out.push(KEY_EXTRA[code]); if (KEY_EXTRA[code] === 'use') out.push('up'); }
  for (const m of MENU_KEYS[code] || []) out.push(m);
  return out;
}
function padActs(i) {
  const out = [];
  const a = controls ? controls.padAction(i) : null;
  if (a) { out.push(a); if (a === 'use') out.push('up'); } // Use, held 0.3 s, takes a way up
  else if (PAD_EXTRA[i]) out.push(PAD_EXTRA[i]);
  for (const m of MENU_PAD[i] || []) out.push(m);
  return out;
}

const src = { key: {}, touch: {}, pad: {} };
const keyHeld = {}; // code -> the actions it pressed   // raw held, per source
const queue = new Set();                          // presses since last update
const held = {}, pressed = {}, prevHeld = {}, blocked = {};
let stick = { x: 0, y: 0 }, padStick = { x: 0, y: 0 }, touchStick = { x: 0, y: 0, on: false };
let upArmed = true;
let navRepeat = { dir: null, t: 0 };
let navOut = null;
let padPrev = [];

// The controller in use: the last one with a button down or a stick moved, not the first listed. Some
// computers list one controller twice, and only one of the two ever changes.
let padIndex = null;
const lastAxes = {};
export function activePad() {
  let pads = [];
  try { pads = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected); } catch { /* not allowed here */ }
  // A stick counts when it moves, not where it rests (one can rest off-center).
  const used = pads.find((p) => p.buttons.some((b) => b.pressed)
    || p.axes.some((a, i) => Math.abs(a - (lastAxes[p.index]?.[i] ?? a)) > 0.5));
  for (const p of pads) if (!lastAxes[p.index] || p === used) lastAxes[p.index] = [...p.axes];
  if (used) padIndex = used.index;
  return pads.find((p) => p.index === padIndex) || pads[0] || null;
}

export const input = {
  last: 'keyboard', padId: '', padConnected: false, touchSeen: false, inPlay: false, // inPlay: only presses in play switch the shown layout
  onDisconnect: null, onAnyInput: null, onMute: null,
  capture: null, // the Controls screen listening for a key or button: { key(code, down), pad(i, down) }
  get kbSlot() { return kbSlot; },
  held: (a) => !!held[a],
  pressed: (a) => !!pressed[a],
  stick: () => stick,
  nav: () => navOut,
  // a press used up before the screen sees it (the title's corner buttons, the update toast); 'nav' is the menu direction
  eat(...as) { for (const a of as) { if (a === 'nav') navOut = null; else pressed[a] = false; } },
  // keep: actions left alone (held movement carries through a card or the stairs)
  block(keep = null) { for (const a of ACTIONS) { if (keep && keep.includes(a)) continue; if (held[a] || queue.has(a) || rawHeld(a)) blocked[a] = true; queue.delete(a); pressed[a] = false; } },
  init,
  update,
  setUse,
  setKickDoor,
  label,
  family: () => (input.last === 'gamepad' ? padFamily(input.padId) : input.last),
  // let go of everything (the bug-report form opening)
  releaseAll() { src.key = {}; src.touch = {}; queue.clear(); for (const a of ACTIONS) { held[a] = pressed[a] = false; blocked[a] = true; } },
  // a short rumble on the controller in use (hits, kicks), if Vibration is on
  vibration: true,
  rumble(strong = 0.6, weak = 0.3, ms = 120) {
    if (!input.vibration || input.last !== 'gamepad') return false;
    input.rumbles++;
    try {
      const p = activePad();
      if (p) { p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); return true; }
    } catch {}
    return false;
  },
  rumbles: 0,
  script: null,
};
const reportOpen = () => !!window.gameReport?.isOpen?.();

// input.script (debug, traversal replays): a function returning the Set of
// actions held this step; while set, it replaces every device.
let scriptHeld = null;
function rawHeld(a) { if (scriptHeld) return scriptHeld.has(a); return !!(src.key[a] || src.touch[a] || src.pad[a]); }
function mark(type) {
  input.last = type;
  // a key or a controller puts the touch buttons and layouts away; a touch brings them back
  if (type !== 'touch' && input.touchSeen) { input.touchSeen = false; src.touch = {}; document.body.classList.remove('touch'); }
  input.onAnyInput?.(type);
}

function init({ touchRoot }) {
  addEventListener('keydown', (e) => {
    if (reportOpen()) return; // the player is typing a bug report
    if (e.ctrlKey && e.shiftKey) return; // Ctrl+Shift+F is the bug report
    mark('keyboard');
    if (input.capture) { e.preventDefault(); if (!e.repeat) input.capture.key?.(e.code, true); return; }
    const acts = keyActs(e.code);
    if (!acts.length) return;
    e.preventDefault();
    if (e.repeat) return;
    // the movement keys say which layout is in the player's hands
    const a = controls?.keyAction(e.code);
    if (a && ['left', 'right', 'use', 'down'].includes(a)) {
      const i = controls.keys(a).indexOf(e.code);
      if (i >= 0) {
        const was = kbSlot + ':' + menuSlot;
        if (input.inPlay) kbSlot = i;
        menuSlot = i;
        if (was !== kbSlot + ':' + menuSlot) saveSlots();
      }
    }
    keyHeld[e.code] = acts;
    for (const a2 of acts) { src.key[a2] = true; queue.add(a2); }
    if (acts.includes('mute')) input.onMute?.();
  });
  addEventListener('keyup', (e) => {
    if (input.capture) { e.preventDefault(); input.capture.key?.(e.code, false); return; }
    // let go of whatever this key does now, and whatever it did before a rebind
    const acts = [...keyActs(e.code), ...(keyHeld[e.code] || [])];
    delete keyHeld[e.code];
    if (!acts.length) return;
    if (!reportOpen()) e.preventDefault(); // a key let go while typing still lets go
    for (const a of acts) src.key[a] = false;
  });
  addEventListener('blur', () => { src.key = {}; src.touch = {}; for (const k in keyHeld) delete keyHeld[k]; });
  addEventListener('gamepadconnected', (e) => { input.padConnected = true; input.padId = e.gamepad.id; });
  addEventListener('gamepaddisconnected', () => { input.padConnected = false; src.pad = {}; input.onDisconnect?.(); });
  if (touchRoot) initTouch(touchRoot);
}

// ---------------------------------------------------------------- touch
function initTouch(root) {
  const show = () => { if (!input.touchSeen) { input.touchSeen = true; document.body.classList.add('touch'); } };
  // an arcade page that opened the game says what it was picked with in the frame's name
  // (and a Windows computer starts without them, whatever its browser says about touch)
  if (matchMedia('(pointer: coarse)').matches && !/Windows NT/.test(navigator.userAgent) && !/^arcade:(gamepad|keyboard|mouse)$/.test(window.name)) show();
  addEventListener('touchstart', () => { if (reportOpen()) return; show(); mark('touch'); }, { passive: true });
  const zone = root.querySelector('#stick-zone');
  const ring = root.querySelector('#stick-ring');
  const knob = root.querySelector('#stick-knob');
  let sid = null, ox = 0, oy = 0;
  const R = 50;
  zone.addEventListener('pointerdown', (e) => {
    if (reportOpen()) return;
    e.preventDefault(); mark('touch'); show();
    sid = e.pointerId; zone.setPointerCapture(sid);
    const r = zone.getBoundingClientRect();
    ox = e.clientX; oy = e.clientY;
    ring.style.left = `${ox - r.left}px`; ring.style.top = `${oy - r.top}px`; ring.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
    touchStick = { x: 0, y: 0, on: true };
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    touchStick = { x: dx / R, y: dy / R, on: true };
  });
  const end = (e) => {
    if (e.pointerId !== sid) return;
    sid = null; touchStick = { x: 0, y: 0, on: false };
    ring.classList.remove('on');
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
  for (const btn of root.querySelectorAll('[data-act]')) {
    const acts = btn.dataset.act.split(',');
    const down = (e) => { if (reportOpen()) return; e.preventDefault(); mark('touch'); show(); btn.setPointerCapture?.(e.pointerId); btn.classList.add('down'); for (const a of acts) { src.touch[a] = true; queue.add(a); } };
    const up = (e) => { btn.classList.remove('down'); for (const a of acts) src.touch[a] = false; };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }
}

// The touch Use button is always in the row: dim "Use" with nothing to use,
// else the verb (bright, one pulse when it changes), with a ring for a hold.
let useState, holdState = -1, kickDoor = null;
function setUse(text, { hold = false, k = 0, bad = false } = {}) {
  const b = typeof document !== 'undefined' && document.getElementById('btn-use');
  if (!b) return;
  const key = text ? `${text}|${hold}|${bad}` : '';
  if (key !== useState) {
    useState = key;
    b.querySelector('span').textContent = text || 'Use';
    b.classList.toggle('live', !!text);
    b.classList.toggle('hold', !!text && hold);
    b.classList.toggle('bad', !!text && bad);
    b.classList.toggle('long', !!text && Math.max(...text.split(' ').map((w) => w.length)) > 6); // "Takedown" fits a 64 px button at 8 px
    b.classList.remove('pulse');
    if (text) { void b.offsetWidth; b.classList.add('pulse'); }
  }
  const q = text && hold ? Math.round(Math.min(1, k) * 20) / 20 : 0;
  if (q !== holdState) { holdState = q; b.style.setProperty('--hold', String(q)); }
}
function setKickDoor(on) {
  if (on === kickDoor) return;
  kickDoor = on;
  const b = typeof document !== 'undefined' && document.getElementById('btn-kick');
  if (b) b.classList.toggle('door', on);
}

// ---------------------------------------------------------------- update
const mapOnCreate = () => controls?.padAction(8) === 'map';
function readPad() {
  const pad = activePad();
  src.pad = {};
  padStick = { x: 0, y: 0 };
  if (!pad) { readPad.b8 = readPad.mapDown = false; return; }
  input.padConnected = true; input.padId = pad.id;
  const open = reportOpen(), wasOpen = readPad.wasOpen;
  readPad.wasOpen = open;
  // The map on Create (button 8) acts as it's let go: held for a second, Create reports a bug instead
  // (vendor/report.js). Anything else a player puts on Create, and the map anywhere else, acts at once.
  const b8 = !!pad.buttons[8]?.pressed, fresh8 = b8 && !readPad.b8;
  readPad.b8 = b8;
  if (open || wasOpen || input.capture) readPad.mapDown = false;
  else if (fresh8 && mapOnCreate()) readPad.mapDown = true;
  else if (!b8 && readPad.mapDown) { readPad.mapDown = false; queue.add('map'); }
  if (open || wasOpen) { // the form (or its closing press) owns the pad this frame
    const b1 = !!(pad.buttons[1] && pad.buttons[1].pressed);
    if (open && b1 && !readPad.b1) window.gameReport.close();
    readPad.b1 = b1;
    // keep the states (so the closing press does nothing else) but act on none
    pad.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) for (const a of padActs(i)) { src.pad[a] = true; blocked[a] = true; } });
    return;
  }
  readPad.b1 = !!(pad.buttons[1] && pad.buttons[1].pressed);
  let any = false;
  const now = pad.buttons.map((b) => !!(b.pressed || b.value > 0.5));
  if (input.capture) { // the Controls screen is listening: raw edges, no actions
    now.forEach((on, i) => { if (on !== !!padPrev[i]) input.capture.pad?.(i, on); });
    padPrev = now;
    if (now.some(Boolean) && input.last !== 'gamepad') mark('gamepad'); else if (now.some(Boolean)) input.last = 'gamepad';
    return;
  }
  // a tap of the Overload's button (L1) is Swap weapon; held, it stays the Overload
  const ob = controls ? controls.pad('overload')[0] : 4;
  if (ob != null) {
    if (now[ob] && !padPrev[ob]) readPad.obT = performance.now();
    if (!now[ob] && padPrev[ob] && performance.now() - (readPad.obT || 0) < 250 && !blocked.swap) queue.add('swap');
  }
  padPrev = now;
  now.forEach((on, i) => {
    const acts = on ? padActs(i) : [];
    if (acts.length) { for (const a of acts) if (!(i === 8 && a === 'map')) src.pad[a] = true; any = true; } else if (on) any = true;
  });
  const x = pad.axes[0] || 0, y = pad.axes[1] || 0;
  if (Math.hypot(x, y) > 0.25) { padStick = { x, y }; any = true; }
  if (any && input.last !== 'gamepad') mark('gamepad');
  else if (any) input.last = 'gamepad';
}

function update(dt) {
  scriptHeld = input.script ? input.script() : null;
  readPad();
  stick = touchStick.on ? touchStick : padStick;
  const m = Math.hypot(stick.x, stick.y);
  const stickActs = {};
  if (m > 0.25) {
    if (stick.x < -0.3) stickActs.left = true;
    if (stick.x > 0.3) stickActs.right = true;
    if (stick.y > 0.6 && Math.abs(stick.x) < stick.y) stickActs.down = true;
  }
  // Up from a stick: within 30 degrees of straight up, tilt > 0.6, fresh push.
  const ang = Math.abs(Math.atan2(stick.x, -stick.y)) * 180 / Math.PI;
  if (m < 0.3) upArmed = true;
  let stickUp = false;
  if (m > 0.6 && ang <= 30 && (upArmed || prevHeld.upStick)) { stickUp = true; upArmed = false; }
  prevHeld.upStick = stickUp;
  if (stickUp) stickActs.up = true;
  if (stickActs.left) stickActs.navL = true;
  if (stickActs.right) stickActs.navR = true;
  if (stickActs.down) stickActs.navD = true;
  if (stickActs.up) stickActs.navU = true;

  for (const a of ACTIONS) {
    const raw = rawHeld(a) || !!stickActs[a];
    if (blocked[a]) {
      if (!raw) blocked[a] = false;
      held[a] = false; pressed[a] = false; queue.delete(a);
      prevHeld[a] = raw;
      continue;
    }
    held[a] = raw;
    pressed[a] = queue.has(a) || (raw && !prevHeld[a]);
    prevHeld[a] = raw;
  }
  queue.clear();
  // Menu navigation: a fresh press, or a held direction repeating
  // after 350 ms, every 120 ms.
  navOut = null;
  const NAV = { up: 'navU', down: 'navD', left: 'navL', right: 'navR' };
  for (const d of ['up', 'down', 'left', 'right']) if (pressed[NAV[d]]) { navOut = d; navRepeat = { dir: d, t: 0.35 }; }
  if (!navOut && navRepeat.dir) {
    if (!held[NAV[navRepeat.dir]] && !(navRepeat.dir === 'up' && m > 0.6 && ang <= 45)) navRepeat.dir = null;
    else if ((navRepeat.t -= dt) <= 0) { navOut = navRepeat.dir; navRepeat.t = 0.12; }
  }
}

// The right name for a control on the device in use: every prompt, sign,
// key cap and list asks here, and keys come from the live bindings.
const FIXED = {
  keyboard: { confirm: 'Enter', back: 'Esc', tabL: 'Q', tabR: 'E', pause: 'Esc' },
  touch: { use: 'Use', swap: 'tap the weapon', grenade: 'Grenade', kick: 'Kick', fire: 'Fire', jump: 'Jump', down: 'stick down', up: 'stick up', special: 'Special', overload: 'Pause > Overload', map: 'Map', pause: 'Pause', move: 'stick', confirm: 'Tap', back: 'Back', tabL: '<', tabR: '>', hints: 'Settings', mute: 'Pause menu' },
};
// Pad button names by family and standard index.
const PADN = {
  ps: ['\u2715', '\u25cb', '\u25a1', '\u25b3', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '-', '+', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'],
};
const PAD_MENU = { confirm: 0, back: 1, tabL: 4, tabR: 5 };
export function padName(fam, i) { return (PADN[fam] || PADN.xbox)[i] ?? `B${i}`; }
export function padFamily(id) {
  if (/045e|xbox|xinput/i.test(id)) return 'xbox'; // "Xbox Wireless Controller" also says "wireless controller"
  if (/054c|dualsense|dualshock|playstation|wireless controller/i.test(id)) return 'ps';
  if (/057e|pro controller|joy-con/i.test(id)) return 'nintendo';
  return 'xbox';
}
// The key for an action in the layout in use ('' if none).
export function keyFor(a, slot = input.inPlay ? kbSlot : menuSlot) {
  if (!controls) return '';
  const ks = controls.keys(a);
  const code = ks[slot] ?? ks[0];
  return code ? controls.label(code) : '';
}
export function keyLabel(code) { return controls ? controls.label(code) : code; }
function label(name) {
  const fam = input.last === 'gamepad' ? padFamily(input.padId) : input.last;
  if (fam === 'touch') return FIXED.touch[name] || name;
  if (fam === 'keyboard') {
    if (FIXED.keyboard[name] && !BINDINGS[name]?.keys?.length) return FIXED.keyboard[name];
    if (name === 'move') { const l = keyFor('left'), r = keyFor('right'); return `${l}/${r}`; }
    if (name === 'up') return keyFor('use');
    if (name === 'pause') return 'Esc';
    if (BINDINGS[name]) { const k = keyFor(name) || '-'; return name === 'overload' ? `hold ${k}` : k; }
    return FIXED.keyboard[name] || name;
  }
  // a controller
  if (name === 'move') return 'stick';
  if (name === 'up') return 'Up';
  if (PAD_MENU[name] != null) return padName(fam, PAD_MENU[name]);
  if (BINDINGS[name]) {
    const p = controls ? controls.pad(name)[0] : BINDINGS[name].pad[0];
    if (p == null) return '-';
    const n = padName(fam, p);
    return name === 'overload' ? `hold ${n}` : n;
  }
  return name;
}
