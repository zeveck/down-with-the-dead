// main.js: boot, the 60 Hz fixed-step loop, the screen manager, the debug hook.
import { initCanvas, present, snapshot, view, toLogical, text, PAL, rect, frame as box } from './render.js';
import { input } from './input.js';
import { audio, preloadAudio, loadRestOfAudio } from './audio.js';
import { loadAssets, ui as uiArt } from './assets.js';
import { STEP, HEIGHTS, FLOOR_W } from './consts.js';
import { Tower } from './tower.js';
import { PlayScreen } from './screens/play.js';
import { MapScreen } from './screens/map.js';
import { TitleScreen, RoofScreen, SignalLostScreen, PauseScreen, RideScreen, EndScreen } from './screens/menus.js';
import { pointer, beginFrame, buttonsShown } from './ui.js';
import { HEROES } from './crew.js';
import { route as graphRoute, buildGraph, checkFloor } from './graph.js';
import { emptyDelta } from './floor.js';

async function loadData() {
  const j = (p) => fetch(p).then((r) => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); });
  const ids = await j('data/rooms/index.json');
  const templates = await Promise.all(ids.map((id) => j(`data/rooms/${id}.json`)));
  const handFloors = Object.fromEntries(await Promise.all(['teach1', 'teach2', 'street'].map(async (id) => [id, await j(`data/floors/${id}.json`)])));
  return { templates, handFloors };
}

const newSlot = () => ({
  unlocks: { weapons: [], crew: [], sensor: 1, overload: 0, kit: { heart: false, medkit: false, fourth: false } },
  found: { nick: false, unit9: false, vesper: false }, supplies: 0, towersBeaten: { short: 0, tall: 0, sky: 0 },
  firstGameDone: false, firstDeathShown: false, tower: null,
});

const frameLog = [];
function logFrame(name) {
  const last = frameLog[frameLog.length - 1];
  if (last && last[0] === name) last[1]++;
  else { frameLog.push([name, 1]); if (frameLog.length > 200) frameLog.shift(); }
}

const app = {
  g: null, data: null, tower: null, slot: newSlot(), screen: null, play: null, god: false, padLost: false,
  get touch() { return input.touchSeen; },
  setScreen(s) {
    const prev = this.screen?.name;
    this.screen = s; input.block(); pointer.down = pointer.up = null;
    // music per screen (play sets its zone's track on each floor)
    const n = s.name;
    audio.duck(n === 'pause' || (n === 'map' && !!this.play));
    if (n === 'title' || n === 'roof' || (n === 'map' && !this.play)) audio.music('music-title');
    if (n === 'signalLost') audio.music(null);
    if (n === 'fallen') audio.sting('sting-fallen');
    if (n === 'street') audio.sting('sting-win');
    if (n === 'play' && prev !== 'pause' && prev !== 'map' && this.play?.floor) audio.music(`music-z${this.play.floor.fd.zone + 1}`);
    if (n === 'title') audio.loop('horde-loop', true, 0.45);
    else if (n !== 'play' && n !== 'pause' && n !== 'map') { audio.loop('horde-loop', false); audio.loop('vent-crawl', false); }
    else if (prev === 'title') audio.loop('horde-loop', false);
    document.body.classList.toggle('playing', s.name === 'play');
    if (s.name !== 'play') input.setUse(null);
  },
  screenName() {
    const s = this.screen;
    if (!s) return 'boot';
    if (s.name === 'pause') return 'play>pause';
    if (s.name === 'map' && s.fromPlay) return 'play>map';
    return s.name;
  },
  keyName: (n) => input.label(n),
  signText(s) { return s.replace(/\{(\w+)\}/g, (_, k) => `[${input.label(k)}]`); },

  newGame(h = 'short', seed = null) {
    const height = HEIGHTS[h] || 25;
    const first = !this.slot.firstGameDone;
    seed = seed ?? (Number(new URLSearchParams(location.search).get('seed')) || ((Date.now() * 2654435761) >>> 0));
    this.tower = new Tower({ seed, height: first ? 25 : height, firstTower: first, ...this.data });
    this.play = null;
    this.toRoof();
  },
  toRoof() { this.play = null; this.setScreen(new RoofScreen(this)); },
  toTitle() { this.play = null; this.setScreen(new TitleScreen(this)); this.screen.started = true; },
  sendOut(crewId, landing = 0) {
    const c = this.tower.sendOut(crewId);
    const line = HEROES[c.hero].lines.out;
    const start = () => {
      const fl = landing || 1;
      const x = landing ? this.tower.gen.elevatorX : null;
      this.play = new PlayScreen(this, { floor: fl, entryKind: landing ? 'elevator' : 'stairs', x });
      this.setScreen(this.play);
      this.play.fx.say(line, this.play.floor.hero);
      audio.voice(c.hero, 'setout');
    };
    this.setScreen(new RideScreen(this, 0, landing, start));
  },
  elevator(from, to, then) { this.setScreen(new RideScreen(this, from, to, then)); },
  signalLost(sum) {
    this.setScreen(new SignalLostScreen(this, sum, snapshot()));
  },
  afterSignalLost(sum) {
    const T = this.tower;
    if (T.fallen) { this.slot.firstGameDone = true; this.play = null; this.setScreen(new EndScreen(this, false)); return; }
    if (!this.slot.firstDeathShown) {
      this.slot.firstDeathShown = true;
      const next = T.nextUp();
      this.setScreen(new MapScreen(this, {
        tip: [`Everything ${sum.name} saw is on the map now.`, next ? `${next.name} goes in knowing.` : ''],
        duration: 3, flash: new Set(sum.newRooms), scrollTo: sum.floor, onClose: () => this.toRoof(),
      }));
      return;
    }
    this.toRoof();
  },
  win() {
    const T = this.tower;
    T.won = true; this.slot.firstGameDone = true; this.slot.towersBeaten[{ 25: 'short', 50: 'tall', 100: 'sky' }[T.height]]++;
    T.bank(); T.stats.banked += 50;
    this.play = null;
    this.setScreen(new EndScreen(this, true));
  },
  pause() { if (this.play) this.setScreen(new PauseScreen(this)); },
  resume() { if (this.play) { this.padLost = false; this.setScreen(this.play); } },
  openMap(fromPause = false) {
    const back = this.screen;
    const m = new MapScreen(this, { onClose: () => (fromPause ? this.setScreen(new PauseScreen(this)) : this.setScreen(back)) });
    m.fromPlay = !!this.play;
    this.setScreen(m);
  },
};
window.__app = app;

function boot() {
  app.g = initCanvas(document.getElementById('screen'));
  input.init({ touchRoot: document.getElementById('touch') });
  input.onAnyInput = () => audio.start();
  audio.onUnlock = () => { if (app.screen?.name === 'title') audio.loop('horde-loop', true, 0.45); };
  input.onDisconnect = () => { if (app.screen && app.screen.name === 'play') { app.padLost = true; app.pause(); } };
  const cv = document.getElementById('screen');
  cv.addEventListener('pointerdown', (e) => { audio.start(); pointer.down = toLogical(e.clientX, e.clientY); });
  cv.addEventListener('pointerup', (e) => { audio.start(); pointer.up = toLogical(e.clientX, e.clientY); });
  addEventListener('touchend', () => audio.start());
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) audio.toggleMute(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.screen?.name === 'play') app.pause(); });
  addEventListener('blur', () => { if (app.screen?.name === 'play') app.pause(); });
  // the loading bar: art, effects, voices and the title music, then the title
  const boot = { name: 'boot', p: 0, t: 0, update(dt) { this.t += dt; }, draw() {
    rect(0, 0, view.W, 270, PAL.navy);
    const w = 200, x = Math.round(view.W / 2 - w / 2), y = 150;
    text('DOWN WITH THE DEAD', view.W / 2, 112, PAL.orange, 'center', PAL.ink, 2);
    rect(x - 2, y - 2, w + 4, 10, PAL.ink); box(x - 2, y - 2, w + 4, 10, '#3a4258');
    const fill = Math.round(w * this.p);
    rect(x, y, fill, 6, PAL.orange); rect(x, y, fill, 2, PAL.yellow);
    text(`Loading ${Math.round(this.p * 100)}%`, view.W / 2, y + 16, PAL.grey, 'center');
  } };
  app.setScreen(boot);
  Promise.all([loadData(), loadAssets((p) => { boot.p = p; }, preloadAudio)])
    .then(([d]) => { app.data = d; setFavicon(); app.setScreen(new TitleScreen(app)); loadRestOfAudio(); })
    .catch((e) => { console.error(e); });
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    acc += Math.min(0.1, (now - last) / 1000); // clamp big gaps (tab hidden)
    last = now;
    while (acc >= STEP) { tick(); acc -= STEP; }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function setFavicon() {
  const i = uiArt('app-icon-512')?.img;
  if (!i) return;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(i, 0, 0, 64, 64);
  const l = document.querySelector('link[rel="icon"]'); if (l) l.href = c.toDataURL('image/png');
}

function tick() {
  input.update(STEP);
  app.screen.update(STEP);
  if (app.play && app.screen === app.play && app.tower) app.tower.stats.timeMs += STEP * 1000;
  pointer.down = null; pointer.up = null;
}
function draw() {
  beginFrame();
  app.screen.draw();
  present();
  logFrame(app.screenName());
}

// ---------------------------------------------------------------- debug hook
const need = () => { if (!app.tower) throw new Error('no tower: newTower() first'); };
window.__game = {
  state() {
    const T = app.tower, p = app.play, f = p && p.floor;
    const out = T && T.out ? T.crewById(T.out.crewId) : null;
    return {
      screen: app.screenName(), seed: T?.seed, height: T?.height, firstTower: T?.firstTower,
      floor: f ? f.n : null, room: f ? f.roomAt(f.hero.x) : null,
      hero: f ? { x: +f.hero.x.toFixed(1), y: +f.hero.y.toFixed(1), state: f.hero.state, face: f.hero.face, onGround: f.hero.onGround, crouch: f.hero.crouch, dead: f.hero.dead, use: f.hero.useTarget?.label || null } : null,
      hearts: out ? out.hearts / 2 : null, heroId: out?.hero, crew: T ? T.crew.map((c) => ({ id: c.id, name: c.name, status: c.status, hearts: c.hearts / 2 })) : [],
      supplies: { carried: T?.out?.supplies ?? 0, banked: (T?.stats.banked || 0) + app.slot.supplies }, sensor: app.slot.unlocks.sensor, heavy: out?.heavy || null,
      input: input.last, padId: input.padId, lifeNo: T?.lifeNo, deepest: T?.deepest, landingsPowered: T?.landingsPowered,
      setPiece: f ? f.fd.setPiece : null, traversal: null, towerWon: !!T?.won, towerFallen: !!T?.fallen,
      zombies: f ? f.zombies.map((z) => ({ id: z.id, type: z.type, x: Math.round(z.x), asleep: z.asleep, aware: z.aware, stun: z.stun > 0, room: f.roomAt(z.x) })) : [],
      doors: f ? f.doors.map((d) => ({ id: d.id, x: d.x, state: d.state })) : [],
      seen: f ? [...f.map.seen] : [], clear: f ? f.isClear() : false, god: app.god,
    };
  },
  saveData() { app.tower?.syncSeen(); return { ...app.slot, tower: app.tower ? app.tower.serialise() : null }; },
  frames: () => frameLog,
  buttons: () => buttonsShown(),
  audioState: () => audio.state(),
  newTower({ seed = 1234, height = 25, first = false } = {}) {
    app.slot.firstGameDone = !first;
    app.tower = new Tower({ seed, height, firstTower: first, ...app.data });
    app.toRoof();
    return { seed, height, floors: height, elevatorX: app.tower.gen.elevatorX, stats: app.tower.gen.stats };
  },
  goto(floor, room = null) {
    need();
    const T = app.tower;
    if (!T.out) T.sendOut(T.nextUp().id);
    const fd = T.fd(floor);
    const x = room === null ? fd.arrivalX : (fd.rooms[room].x0 + fd.rooms[room].x1) / 2;
    if (app.play) app.play.leaveFloor();
    app.play = new PlayScreen(app, { floor, entryKind: 'stairs', x });
    app.setScreen(app.play);
    return this.state();
  },
  god(on = true) { app.god = !!on; if (app.play) app.play.floor.ctx.god = app.god; return app.god; },
  kill() { const f = app.play?.floor; if (!f) return false; const g0 = f.ctx.god; f.ctx.god = false; f.hero.invuln = 0; f.hurtHero(99, 'Debug'); f.ctx.god = g0; return true; },
  reveal(floor) { need(); const T = app.tower; const n = floor ?? app.play?.floor?.n; const m = T.mapOf(n); T.fd(n).rooms.forEach((r) => m.seen.add(r.i)); if (app.play?.floor?.n === n) app.play.floor.rooms.forEach((r) => { r.lit = true; r.fade = 1; }); return [...m.seen]; },
  give(n = 50) { app.slot.supplies += n; return app.slot.supplies; },
  spawn(type = 'shambler', dx = 40) { const f = app.play?.floor; if (!f) return null;
    if (type === 'drum') { const d = { id: `dbg-d${f.drums.length}-${f.t.toFixed(2)}`, x: f.hero.x + dx * f.hero.face, room: f.roomAt(f.hero.x), y: 90, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0 }; f.drums.push(d); return d.id; } const z = f.makeZombie({ id: `dbg-${f.t.toFixed(2)}`, type, x: f.hero.x + dx * f.hero.face, room: f.roomAt(f.hero.x), asleep: false, awake: true, face: -f.hero.face, horde: true }); f.zombies.push(z); return z.id; },
  step(n = 1) { for (let i = 0; i < n; i++) tick(); draw(); return this.state(); },
  route() { const f = app.play?.floor; if (!f) return null; return graphRoute(f.fd, f.hero.def.noVents ? 'u9' : 'std', f.roomAt(f.hero.x), f.hero.x); },
  floorGraph(n) { need(); const fd = app.tower.fd(n); const g = buildGraph(fd, 'std'); return { check: checkFloor(fd), entries: [...g.entries], edges: [...g.edges].map(([a, b]) => [a, [...b]]), rooms: fd.rooms.map((r) => ({ i: r.i, tpl: r.tpl, x0: r.x0, x1: r.x1, features: r.features.map((q) => q.t + '@' + q.x) })) }; },
  floorData(n) { need(); return app.tower.fd(n); },
  // logical canvas point -> CSS pixel (for tapping canvas buttons in tests)
  cssOf(x, y) { return { x: (x * view.scale + view.ox) / view.dpr, y: (y * view.scale + view.oy) / view.dpr }; },
  view: () => ({ ...view }),
};

boot();
