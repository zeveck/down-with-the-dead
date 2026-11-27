// input.js: keyboard + touch + gamepad -> one set of actions.
// - Quick presses are never missed: a key down queues a press that the next
//   update reads, even if the key is already up again.
// - Fresh presses: block() makes every held action count as up until it is
//   released (a button held through a death or a screen change does nothing).
// - Up (stick): counts only within 30 degrees of straight up with more than
//   0.6 tilt, and only after the stick came back below 0.3 since last time.
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'fire', 'kick', 'special', 'use', 'overload', 'map', 'pause', 'mute', 'confirm', 'back', 'tabL', 'tabR'];

const KEYS = {
  ArrowLeft: ['left'], KeyA: ['left'], ArrowRight: ['right'], KeyD: ['right'],
  ArrowUp: ['up'], KeyW: ['up'], ArrowDown: ['down'], KeyS: ['down'],
  Space: ['jump', 'confirm'], Enter: ['confirm'], NumpadEnter: ['confirm'],
  KeyJ: ['fire'], KeyX: ['fire'], KeyK: ['kick'], KeyC: ['kick'], KeyL: ['special'], KeyV: ['special'],
  KeyE: ['use', 'tabR'], KeyQ: ['tabL'], BracketLeft: ['tabL'], BracketRight: ['tabR'], PageUp: ['tabL'], PageDown: ['tabR'], KeyB: ['overload'], Tab: ['map'], KeyN: ['map'],
  Escape: ['pause', 'back'], KeyP: ['pause'], KeyM: ['mute'], Backspace: ['back'],
};
// Standard-mapping gamepad buttons.
const PAD = {
  0: ['jump', 'confirm'], 1: ['kick', 'back'], 2: ['fire'], 3: ['special'], 4: ['overload', 'tabL'], 5: ['use', 'tabR'],
  6: ['special'], 7: ['fire'], 8: ['map'], 9: ['pause'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'],
};

const src = { key: {}, touch: {}, pad: {} };   // raw held, per source
const queue = new Set();                          // presses since last update
const held = {}, pressed = {}, prevHeld = {}, blocked = {};
let stick = { x: 0, y: 0 }, padStick = { x: 0, y: 0 }, touchStick = { x: 0, y: 0, on: false };
let upArmed = true;
let navRepeat = { dir: null, t: 0 };
let navOut = null;

export const input = {
  last: 'keyboard', padId: '', padConnected: false, touchSeen: false,
  onDisconnect: null, onAnyInput: null,
  held: (a) => !!held[a],
  pressed: (a) => !!pressed[a],
  stick: () => stick,
  nav: () => navOut,
  block() { for (const a of ACTIONS) if (held[a] || queue.has(a) || rawHeld(a)) blocked[a] = true; queue.clear(); for (const a of ACTIONS) pressed[a] = false; },
  init,
  update,
  setUse,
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
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const p of pads) if (p && p.connected) { p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); return true; }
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
  input.onAnyInput?.(type);
}

function init({ touchRoot }) {
  addEventListener('keydown', (e) => {
    if (reportOpen()) return; // the player is typing a bug report
    if (e.ctrlKey && e.shiftKey) return; // Ctrl+Shift+F is the bug report
    const acts = KEYS[e.code];
    mark('keyboard');
    if (!acts) return;
    e.preventDefault();
    if (e.repeat) return;
    for (const a of acts) { src.key[a] = true; queue.add(a); }
  });
  addEventListener('keyup', (e) => {
    const acts = KEYS[e.code];
    if (!acts) return;
    if (!reportOpen()) e.preventDefault(); // a key let go while typing still lets go

    for (const a of acts) src.key[a] = false;
  });
  addEventListener('blur', () => { src.key = {}; src.touch = {}; });
  addEventListener('gamepadconnected', (e) => { input.padConnected = true; input.padId = e.gamepad.id; });
  addEventListener('gamepaddisconnected', () => { input.padConnected = false; src.pad = {}; input.onDisconnect?.(); });
  if (touchRoot) initTouch(touchRoot);
}

// ---------------------------------------------------------------- touch
function initTouch(root) {
  const show = () => { if (!input.touchSeen) { input.touchSeen = true; document.body.classList.add('touch'); } };
  if (matchMedia('(pointer: coarse)').matches) show();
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

let useState = null;
function setUse(text) { // touch Use button: changes only when its label does
  if (text === useState) return;
  useState = text;
  const b = document.getElementById('btn-use');
  if (!b) return;
  if (text) { b.querySelector('span').textContent = text; b.classList.add('show'); }
  else b.classList.remove('show');
}

// ---------------------------------------------------------------- update
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let pad = null;
  for (const p of pads) if (p && p.connected) { pad = p; break; }
  src.pad = {};
  padStick = { x: 0, y: 0 };
  if (!pad) return;
  input.padConnected = true; input.padId = pad.id;
  const open = reportOpen(), wasOpen = readPad.wasOpen;
  readPad.wasOpen = open;
  if (open || wasOpen) { // the form (or its closing press) owns the pad this frame
    const b1 = !!(pad.buttons[1] && pad.buttons[1].pressed);
    if (open && b1 && !readPad.b1) window.gameReport.close();
    readPad.b1 = b1;
    // keep the states (so the closing press does nothing else) but act on none
    pad.buttons.forEach((b, i) => { if ((b.pressed || b.value > 0.5) && PAD[i]) for (const a of PAD[i]) { src.pad[a] = true; blocked[a] = true; } });
    return;
  }
  readPad.b1 = !!(pad.buttons[1] && pad.buttons[1].pressed);
  let any = false;
  pad.buttons.forEach((b, i) => {
    const on = b.pressed || b.value > 0.5;
    if (on && PAD[i]) { for (const a of PAD[i]) src.pad[a] = true; any = true; }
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
  for (const d of ['up', 'down', 'left', 'right']) if (pressed[d]) { navOut = d; navRepeat = { dir: d, t: 0.35 }; }
  if (!navOut && navRepeat.dir) {
    if (!held[navRepeat.dir] && !(navRepeat.dir === 'up' && m > 0.6 && ang <= 45)) navRepeat.dir = null;
    else if ((navRepeat.t -= dt) <= 0) { navOut = navRepeat.dir; navRepeat.t = 0.12; }
  }
}

// The right name for a control on the device in use.
const NAMES = {
  keyboard: { use: 'E', kick: 'K', fire: 'J', jump: 'Space', down: 'S', up: 'W', special: 'L', overload: 'hold B', map: 'Tab', pause: 'Esc', move: 'A/D', confirm: 'Enter', back: 'Esc', tabL: 'Q', tabR: 'E' },
  touch: { use: 'Use', kick: 'Kick', fire: 'Fire', jump: 'Jump', down: 'stick down', up: 'stick up', special: 'Special', overload: 'Pause > Overload', map: 'Map', pause: 'Pause', move: 'stick', confirm: 'Tap', back: 'Back', tabL: '<', tabR: '>' },
  ps: { use: 'R1', kick: '\u25cb', fire: '\u25a1', jump: '\u2715', down: 'Down', up: 'Up', special: '\u25b3', overload: 'hold L1', map: 'Create', pause: 'Options', move: 'stick', confirm: '\u2715', back: '\u25cb', tabL: 'L1', tabR: 'R1' },
  xbox: { use: 'RB', kick: 'B', fire: 'X', jump: 'A', down: 'Down', up: 'Up', special: 'Y', overload: 'hold LB', map: 'View', pause: 'Menu', move: 'stick', confirm: 'A', back: 'B', tabL: 'LB', tabR: 'RB' },
};
export function padFamily(id) {
  if (/045e|xbox|xinput/i.test(id)) return 'xbox'; // "Xbox Wireless Controller" also says "wireless controller"
  if (/054c|dualsense|dualshock|playstation|wireless controller/i.test(id)) return 'ps';
  if (/057e|pro controller|joy-con/i.test(id)) return 'nintendo';
  return 'xbox';
}
function label(name) {
  const fam = input.last === 'gamepad' ? padFamily(input.padId) : input.last;
  return (NAMES[fam] || (fam === 'nintendo' ? NINTENDO : NAMES.keyboard))[name] || name;
}
const NINTENDO = { ...NAMES.xbox, kick: 'A', fire: 'Y', jump: 'B', special: 'X', confirm: 'B', back: 'A', use: 'R', overload: 'hold L', tabL: 'L', tabR: 'R', map: '-', pause: '+' };
