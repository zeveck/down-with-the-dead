// main.js: boot, the 60 Hz fixed-step loop, the screen manager, the debug hook.
import { initCanvas, checkSize, present, snapshot, view, toLogical, text, textWidth, PAL, rect, frame as box } from './render.js';
import { input } from './input.js';
import { audio, preloadAudio, loadRestOfAudio } from './audio.js';
import { loadAssets, ui as uiArt } from './assets.js';
import { STEP, HEIGHTS, FLOOR_W } from './consts.js';
import { Tower } from './tower.js';
import { PlayScreen } from './screens/play.js';
import { MapScreen } from './screens/map.js';
import { TitleScreen, RoofScreen, SignalLostScreen, PauseScreen, OverloadWarnScreen, RideScreen, EndScreen } from './screens/menus.js';
import { LoadScreen, TowerSelectScreen, SettingsScreen, CreditsScreen, HowToScreen, ConfirmScreen } from './screens/front.js';
import { WorkshopScreen, CrewCardScreen } from './screens/workshop.js';
import { SoundCheckScreen, soundCheckHook } from './screens/soundcheck.js';
import { ControlsScreen } from './screens/controls.js';
import { GunRackScreen } from './screens/rack.js';
import { AppScreen, toastInput, drawToast } from './screens/app.js';
import { ConvoyBoardScreen, ConvoySceneScreen } from './screens/convoy.js';
import * as onair from './onair.js';
import { registerWorker } from './pwa.js';
import { buildSets, tiers, floorOne, floorSet, screenSet } from './soundsets.js';
import { ARSENAL, ARSENAL_IDS, LEGACY } from './arsenal.js';
import { pointer, beginFrame, buttonsShown, waitDots } from './ui.js';
import { HEROES } from './crew.js';
import { linesOf, voiceOf } from './newcomers.js';
import { prefs as settingsPrefs, noteDeepest, noteWin, HKEY } from './settings.js';
import { applyUnlocks, kitHearts, hooksReport, setDeadMans } from './hooks.js';
import { unlockedHeroes } from './workshop.js';
import { HERO_INFO } from './workshop.js';
import { route as graphRoute, buildGraph, checkFloor } from './graph.js';
import { emptyDelta } from './floor.js';
import { winBonus, rules as respawnRules, respawnsActive } from './respawn.js';
import { newSlotConvoy, slotConvoy, stow, recordWin, vehicleStatus, tally, whereIs, levelOf, genParts, genRadios, carriedBy, learn, PARTS, roofLine, fallenLine, playLine, noteArrival, LINES, moved } from './convoy.js';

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
  overloadWarned: false, // the first Overload's warning was answered (issue #15)
  rack: [], rackNew: [], // the Gun Rack: every found weapon ever picked up on this slot; those found since it was last opened
  convoy: newSlotConvoy(), // the getaway: people out of the city (all towers), the best per height, vehicles ever finished, met, mourned
});

// the three save slots (gamegen's saves.js, loaded before this module)
const saves = window.gameSaves.setup({ key: 'dwtd', slots: 3, version: 1 });
const HEIGHT_LABEL = { 25: 'Low-rise', 50: 'High-rise', 100: 'Skyscraper' };
// What a slot shows on the Load screen.
function summaryOf(slot, T) {
  const beaten = slot.towersBeaten.short + slot.towersBeaten.tall + slot.towersBeaten.sky;
  const more = { best: slot.best || 0, found: Object.values(slot.found).filter(Boolean).length, bought: slot.unlocks.weapons.length + slot.unlocks.crew.length + (slot.unlocks.sensor - 1) + slot.unlocks.overload + Object.values(slot.unlocks.kit).filter(Boolean).length };
  if (T && !T.fallen && !T.won) return { height: HEIGHT_LABEL[T.height] || `${T.height} floors`, floors: T.height, deepest: T.deepest, crewLeft: T.alive().length, beaten, supplies: slot.supplies, inTower: true, ...more };
  return { height: null, deepest: 0, crewLeft: 0, beaten, supplies: slot.supplies, inTower: false, ...more };
}
export function slotLine(sm) {
  if (!sm) return '';
  if (sm.inTower) return `${sm.height}, floor ${Math.max(1, sm.deepest)} of ${sm.floors}`;
  if (sm.beaten || sm.best || sm.supplies || sm.bought || sm.found) return 'Between towers';
  return 'New crew, no tower yet';
}

const frameLog = [];
function logFrame(name) {
  const last = frameLog[frameLog.length - 1];
  if (last && last[0] === name) last[1]++;
  else { frameLog.push([name, 1]); if (frameLog.length > 200) frameLog.shift(); }
}

const app = {
  g: null, data: null, tower: null, slot: newSlot(), slotId: null, bankSynced: 0, screen: null, play: null, god: false, padLost: false, saves, saveFailed: false,
  get touch() { return input.touchSeen; },
  setScreen(s) {
    const prev = this.screen?.name;
    // Kilowatt fades out when the screen changes (a screen that speaks says its line after it is up)
    if (prev && this.screen !== s) onair.hush(0.25);
    if (s && s._shown && this.screen !== s) s.onReturn?.(); // back on a screen from one it opened (the Roof's focus: review round 2)
    if (s) s._shown = true;
    this.hold = null; // a screen change makes any screen still waiting to open stale
    this.screen = s; input.block(); pointer.down = pointer.up = null;
    // music per screen (play sets its zone's track on each floor)
    const n = s.name;
    audio.duck(n === 'pause' || (n === 'map' && !!this.play));
    // (the title asks for its music itself, once it's in: TitleScreen holds its prompt till then)
    if ((n === 'title' && audio.ready(screenSet.title())) || n === 'roof' || (n === 'map' && !this.play)) audio.music('music-title');
    if (n === 'signalLost') audio.music(null);
    if (n === 'fallen') audio.sting('sting-fallen');
    if (n === 'street') audio.sting('sting-win');
    if (n === 'convoyScene') audio.sting('music-convoy-outro'); // the "Radio Free Downtown" outro, once
    if (n === 'play' && prev !== 'pause' && prev !== 'map' && this.play?.floor) audio.music(`music-z${this.play.floor.fd.zone + 1}`);
    if (n === 'title' && audio.ready(screenSet.title())) audio.loop('horde-loop', true, 0.45);
    else if (n !== 'play' && n !== 'pause' && n !== 'map') { audio.loop('horde-loop', false); audio.loop('vent-crawl', false); }
    else if (prev === 'title') audio.loop('horde-loop', false);
    if (n !== 'play') audio.loop('vent-crawl', false); // play turns it back on while crawling
    if (n !== 'play') { audio.loop('convoy-radio-hum', false); if (this.play) this.play.humming = false; } // the reception radio's hum never plays under a menu
    // the Overload's charge whine never outlives the screen it charged on (play starts it again if still held)
    if (n !== 'play') this.play?.carry?.clear(); // presses waiting out a hit-stop don't survive a menu
    if (n !== 'play' && this.play?.whining) { this.play.whining = false; audio.loop('overload-charge', false); }
    if (n !== 'play') { audio.stopLoops('arsenal-'); this.play?.floor?.releaseFire?.(); if (this.play?.floor) this.play.floor.events.length = 0; } // a chainsaw or a stream never runs on under a menu
    if (prev === 'pause' || prev === 'overloadWarn') audio.loop('overload-charge', false); // the pause menu's / the warning's Overload hold (issue #15 review)
    document.body.classList.toggle('playing', s.name === 'play'); input.inPlay = s.name === 'play';
    document.body.classList.toggle('on-title', s.name === 'title');
    if (s.name !== 'play') input.setUse(null); input.setKickDoor(false);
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

  // ------------------------------------------------------------ slots
  // the slot's supplies: what's banked in the tower moves into the slot
  syncBank() {
    const T = this.tower; if (!T) return;
    const d = T.stats.banked - this.bankSynced;
    if (d > 0) { this.slot.supplies += d; this.bankSynced = T.stats.banked; }
  },
  wallet() { this.syncBank(); return this.slot.supplies; },
  // secret heroes found in this tower stay found on the slot
  mergeFound() { const f = this.tower?.found; if (f) for (const k of ['nick', 'unit9', 'vesper']) if (f[k]) this.slot.found[k] = true; },
  found(k) { this.slot.found[k] = true; applyUnlocks(this.slot); this.save(); }, // found secrets can turn up as rescues from now on
  // a found weapon picked up: it hangs in the Gun Rack from now on ("New!" until the rack is opened)
  rackAdd(id) {
    if (!ARSENAL[id]) return;
    const s = this.slot; s.rack ||= []; s.rackNew ||= [];
    if (s.rack.includes(id)) return;
    s.rack.push(id); s.rackNew.push(id);
    this.play?.toast?.(`New in the Gun Rack: ${ARSENAL[id].short}`, 'good');
  },
  save() {
    if (!this.slotId) return false;
    const T = this.tower;
    this.syncBank(); this.mergeFound();
    let tower = null;
    if (T) { noteDeepest(T.height, T.deepest); this.slot.best = Math.max(this.slot.best || 0, T.deepest || 0); }
    if (T && !T.fallen && !T.won) {
      const live = this.play?.floor;
      if (live && T.out) live.captureDelta();
      T.syncSeen();
      try { tower = T.serialise(); } catch (e) { console.warn('save: tower.serialise failed', e); this.saveFailed = true; return false; }
      if (live && T.out) tower.stats.kills += live.kills || 0;
      tower.bankSynced = this.bankSynced;
    } else if (!T && this.brokenTower) tower = this.brokenTower; // unreadable: kept until the player picks
    const ok = saves.save(this.slotId, { ...this.slot, tower }, summaryOf(this.slot, T));
    this.saveFailed = !ok;
    if (!ok) this.play?.toast?.("Can't save: the browser's storage is full", 'bad');
    return ok;
  },
  // open a slot: its unlocks, and its tower if one is in progress
  openSlot(id) {
    const data = saves.load(id);
    if (!data) return false;
    const fresh = newSlot();
    const slot = { ...fresh, ...data, unlocks: { ...fresh.unlocks, ...data.unlocks, kit: { ...fresh.unlocks.kit, ...(data.unlocks?.kit || {}) } }, found: { ...fresh.found, ...data.found }, towersBeaten: { ...fresh.towersBeaten, ...data.towersBeaten } };
    let tower = null;
    if (data.tower) {
      try { tower = Tower.restore(data.tower, this.data.templates, this.data.handFloors); }
      catch (e) { console.warn('tower restore', e); tower = null; }
    }
    this.brokenTower = data.tower && !tower ? data.tower : null;
    delete slot.tower;
    // a slot from before the Arsenal: an empty Gun Rack
    // issue #6: a replaced weapon in the Gun Rack hangs there as the one that took its place
    const cur = (ids) => [...new Set(ids.map((id) => LEGACY[id] || id))].filter((id) => ARSENAL[id]);
    slot.rack = Array.isArray(data.rack) ? cur(data.rack) : [];
    slot.rackNew = Array.isArray(data.rackNew) ? cur(data.rackNew) : [];
    slotConvoy(slot); // a slot from before the getaway: nobody out yet
    this.slot = slot; this.slotId = Number(id); this.tower = tower; this.play = null; this.mapFlash = null;
    this.bankSynced = tower ? (data.tower.bankSynced ?? tower.stats.banked) : 0;
    applyUnlocks(this.slot);
    return true;
  },
  // Continue / Load: back where the slot was
  resumeSlot(id) {
    if (!this.openSlot(id)) return false;
    const T = this.tower;
    if (this.brokenTower) { // say so; the old save stays until a new tower is started
      this.open('confirm', { lines: ["This tower's save couldn't be read", 'Start a new tower? Unlocks and', 'supplies in this slot stay.'], yes: 'New tower', no: 'Back',
        onYes: () => { this.brokenTower = null; if (!this.slot.firstGameDone) this.startTower('short'); else this.towerSelect(); } });
      return true;
    }
    if (T && T.out) {
      // the survivor who was out goes on from the arrival stairs of their floor
      const n = Math.max(1, T.out.floor || 1);
      this.afterSounds(floorSet(T, n, T.crewById(T.out.crewId)), () => {
        this.play = new PlayScreen(this, { floor: n, entryKind: 'stairs', x: null });
        this.setScreen(this.play);
      });
    } else if (T) this.toRoof();
    else if (!this.slot.firstGameDone) this.startTower('short');
    else this.towerSelect();
    return true;
  },
  // New Game: an empty slot (asks which to replace when all three are full)
  newGame() {
    const id = saves.create();
    if (id == null) { this.setScreen(new LoadScreen(this, { replace: true })); return; }
    this.freshSlot(id);
  },
  freshSlot(id) {
    saves.remove(id);
    this.slot = newSlot(); this.slotId = Number(id); this.tower = null; this.bankSynced = 0; this.brokenTower = null;
    applyUnlocks(this.slot);
    this.startTower('short');
  },
  towerSelect() { this.play = null; this.setScreen(new TowerSelectScreen(this)); },
  // A new tower in this slot. The slot's first game skips Tower Select (it's
  // a Short tower); every game opens on the Roof, where the player picks who goes.
  startTower(h = 'short', crewIds = null, seed = null) {
    const first = !this.slot.firstGameDone;
    const height = first ? 25 : (HEIGHTS[h] || 25);
    seed = seed ?? (Number(new URLSearchParams(location.search).get('seed')) || ((Date.now() * 2654435761) >>> 0));
    const kit = this.slot.unlocks.kit;
    crewIds = crewIds || this.defaultCrew();
    this.brokenTower = null; this.mapFlash = null; // (a radio tip's flash belongs to the tower it was for)
    this.tower = new Tower({ seed, height, firstTower: first, crew: crewIds, ...this.data });
    // the Tower may predate the crew list: make sure the crew is what was picked
    const T = this.tower;
    if (T.crew.length < crewIds.length) {
      for (let i = T.crew.length; i < crewIds.length; i++) T.crew.push({ ...T.crew[0], id: `c${i + 1}`, hero: crewIds[i], name: HERO_INFO[crewIds[i]]?.name || crewIds[i], status: 'ready', keys: [], heavy: null });
    }
    for (const c of T.crew) { c.maxHearts = kitHearts(c, kit); c.hearts = c.maxHearts; }
    this.bankSynced = 0;
    this.play = null;
    this.save();
    this.toRoof();
  },
  defaultCrew() {
    const ids = ['deuce', 'mags', 'whisper'];
    if (this.slot.unlocks.kit.fourth) { const extra = unlockedHeroes(this.slot).filter((h) => !ids.includes(h)); ids.push(extra[0] || 'deuce'); }
    return ids;
  },
  // the Roof opens once its sounds and the line Kilowatt will say there are in (now: the debug hooks)
  toRoof(now = false) {
    const go = () => { this.play = null; this.setScreen(new RoofScreen(this)); };
    if (now) go(); else this.afterSounds(() => screenSet.roof(this.tower, this.slot), go);
  },
  toTitle() { window.gameReport?.resumed(); this.play = null; this.mapFlash = null; this.setScreen(new TitleScreen(this)); this.screen.started = true; },
  // a refused save asks first: quitting then loses what wasn't saved
  saveAndQuit() {
    if (this.save() || !this.slotId) { this.toTitle(); return; }
    this.open('confirm', { lines: ["Can't save: storage is full", 'Quit now and lose', "what wasn't saved?"], yes: 'Quit anyway', no: 'Keep playing', onYes: () => this.toTitle() });
  },
  sendOut(crewId, landing = 0) {
    const pre = this.tower.crewById(crewId);
    const freshLife = pre && !pre.aliveOnRoof;
    const c = this.tower.sendOut(crewId);
    if (freshLife && this.slot.unlocks.kit.medkit) c.medkit = true;
    c.deadMans = this.slot.unlocks.overload >= 3 && !c.deadMansOff; setDeadMans(c.deadMans);
    const line = linesOf(c)?.out;
    const start = () => {
      const fl = landing || 1;
      const x = landing ? this.tower.gen.elevatorX : null;
      this.play = new PlayScreen(this, { floor: fl, entryKind: landing ? 'elevator' : 'stairs', x });
      this.setScreen(this.play);
      this.play.startIntro(line); // the hero shot, then the set-out line
      audio.voice(voiceOf(c), 'setout');
    };
    // the ride (or the run to the stairwell) lasts until every sound the floor can play is in
    this.setScreen(new RideScreen(this, 0, landing, start, floorSet(this.tower, landing || 1, c)));
  },
  onFloorChange() { this.save(); },
  elevator(from, to, then, need = to ? floorSet(this.tower, to, this.tower.out && this.tower.crewById(this.tower.out.crewId)) : screenSet.roof(this.tower, this.slot)) { this.setScreen(new RideScreen(this, from, to, then, need)); },
  // Screens open only once their sounds are in: go() now if they are, else the
  // current screen stays up (input held off), a small "…" after about a second.
  hold: null,
  // (ids: a list, or a function giving it for the state when it opens: the Roof's line)
  afterSounds(ids, go) {
    const need = typeof ids === 'function' ? ids : () => ids;
    if (audio.ready(need())) { go(); return; }
    this.hold = { need, t: 0, go };
    audio.need(need());
  },
  signalLost(sum) {
    this.setScreen(new SignalLostScreen(this, sum, snapshot()));
  },
  afterSignalLost(sum) {
    const T = this.tower;
    if (T.fallen) { this.slot.firstGameDone = true; this.play = null; this.save(); this.afterSounds(screenSet.fallen(), () => this.setScreen(new EndScreen(this, false))); return; }
    const showTip = !this.slot.firstDeathShown;
    this.slot.firstDeathShown = true;
    this.save();
    if (showTip) {
      const next = T.nextUp();
      this.setScreen(new MapScreen(this, {
        tip: [`Everything ${sum.name} saw is on the map now.`, next ? 'Next: back to the Roof to send someone else.' : ''],
        flash: new Set(sum.newRooms), scrollTo: sum.floor, onClose: () => this.toRoof(),
      }));
      return;
    }
    this.toRoof();
  },
  win() {
    const T = this.tower;
    T.won = true; this.slot.firstGameDone = true; this.slot.towersBeaten[HKEY[T.height] || 'short']++;
    // the getaway: walking out stows what's carried (a vehicle finished here pays into the last bank);
    // the slot's convoy is written now, before the won tower is cleared
    const out = T.out && T.crewById(T.out.crewId);
    if (out) stow(T, out);
    T.stats.convoy = recordWin(T, this.slot); // { people, seats, crew, vehicles, of, ids, total, line }: the convoy scene (next milestone) and the stats read it
    T.bank(); T.won = true; T.stats.winBonus = winBonus(T.height); T.stats.banked += T.stats.winBonus; // 50 / 120 / 250 by height
    noteWin(T.height, T.stats.timeMs);
    this.play = null;
    this.save();
    // the convoy scene, then the stats (the slot is saved already: skipping or closing loses nothing)
    this.afterSounds(screenSet.scene(), () => this.setScreen(new ConvoySceneScreen(this, T.stats.convoy, () => this.setScreen(new EndScreen(this, true)))));
  },
  // Kilowatt on the air (onair.js): her lines queue and never overlap; the screens draw the ON AIR strip
  air: onair.air,
  dj(line, o) { return onair.say(line, o); },
  // never mid-death, mid-Overload scan or mid-outro: those beats play out to
  // Signal Lost / The Street (a pause there could save a survivor with 0 hearts)
  pause() { if (this.play && this.screen === this.play && !this.play.busy()) { window.gameReport?.snapshot?.(); this.setScreen(new PauseScreen(this)); } },
  overloadWarn() { if (this.play) { audio.loop('overload-charge', false); this.setScreen(new OverloadWarnScreen(this)); } }, // issue #15
  resume() { if (this.play) { this.padLost = false; this.setScreen(this.play); window.gameReport?.resumed?.(); } },
  openMap(fromPause = false) {
    const back = this.screen;
    // a reception radio's tip: the map opens on that floor with the room flashing (once)
    const tip = this.mapFlash; this.mapFlash = null;
    const m = new MapScreen(this, { onClose: () => (fromPause ? this.setScreen(new PauseScreen(this)) : this.setScreen(back)), ...(tip ? { flash: tip.rooms, scrollTo: tip.floor } : {}) });
    m.fromPlay = !!this.play;
    this.setScreen(m);
  },
  // overlays that return to whatever opened them
  open(kind, opts = {}) {
    const back = this.screen;
    const ret = () => this.setScreen(back);
    const S = { settings: SettingsScreen, credits: CreditsScreen, howto: HowToScreen, load: LoadScreen, workshop: WorkshopScreen, crewCard: CrewCardScreen, soundCheck: SoundCheckScreen, confirm: ConfirmScreen, controls: ControlsScreen, gunRack: GunRackScreen, app: AppScreen, convoy: ConvoyBoardScreen }[kind];
    // (the Sound Check opens at once: its pads show which are still loading)
    const need = { workshop: screenSet.workshop, gunRack: screenSet.gunRack, convoy: screenSet.convoy }[kind]?.() || screenSet.title();
    this.afterSounds(need, () => this.setScreen(new S(this, { back: ret, under: back, ...opts })));
  },
};
window.__app = app;

function boot() {
  app.g = initCanvas(document.getElementById('screen'));
  input.init({ touchRoot: document.getElementById('touch') });
  input.onAnyInput = () => audio.start();
  audio.onUnlock = () => { if (app.screen?.name === 'title' && audio.ready(screenSet.title())) audio.loop('horde-loop', true, 0.45); };
  input.onDisconnect = () => { if (app.screen && app.screen.name === 'play') { app.padLost = true; app.pause(); if (app.screen?.name !== 'pause') app.padLost = false; } };
  const cv = document.getElementById('screen');
  cv.addEventListener('pointerdown', (e) => { if (window.gameReport?.isOpen?.()) return; audio.start(); pointer.down = toLogical(e.clientX, e.clientY); pointer.x = pointer.down.x; pointer.y = pointer.down.y; pointer.held = true; input.last = e.pointerType === 'touch' ? 'touch' : (input.last === 'gamepad' ? 'keyboard' : input.last); });
  cv.addEventListener('pointerup', (e) => { if (window.gameReport?.isOpen?.()) return; audio.start(); pointer.up = toLogical(e.clientX, e.clientY); pointer.held = false; });
  addEventListener('touchend', () => audio.start());
  input.onMute = () => audio.toggleMute(); // M, or the key the player chose
  cv.addEventListener('pointermove', (e) => { const p = toLogical(e.clientX, e.clientY); pointer.x = p.x; pointer.y = p.y; });
  cv.addEventListener('wheel', (e) => { pointer.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
  addEventListener('pointerup', () => { pointer.held = false; });
  addEventListener('pointercancel', () => { pointer.held = false; });
  window.gameReport?.setup({
    game: 'Down With the Dead', key: 'dwtd', visibility: 'on',
    state: () => { const s = window.__game.state(); return { screen: s.screen, seed: s.seed, height: s.height, floor: s.floor, room: s.room, hero: s.heroId, hearts: s.hearts, lifeNo: s.lifeNo, input: s.input }; },
    pause: () => app.pause(),
    grab: () => new Promise((r) => document.getElementById('screen').toBlob(r, 'image/png')),
    releaseAll: () => input.releaseAll(),
  });
  // the fullscreen button (title screen, phones)
  const fs = document.getElementById('btn-fs');
  if (fs) {
    const can = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
    if (!can) fs.remove();
    else fs.addEventListener('click', () => {
      const d = document;
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
      else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' })?.catch?.(() => {}); try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch {} }
    });
  }
  // turning the phone upright covers the game ("Turn your phone sideways"): pause it
  const upright = matchMedia('(orientation: portrait) and (pointer: coarse)');
  const onTurn = () => { if (upright.matches && !/Windows NT/.test(navigator.userAgent) && app.screen?.name === 'play') app.pause(); };
  upright.addEventListener?.('change', onTurn);
  addEventListener('resize', onTurn);
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.screen?.name === 'play') app.pause(); });
  addEventListener('blur', () => { if (app.screen?.name === 'play') app.pause(); });
  // the loading bar: art, effects, voices and the title music, then the title
  const boot = { name: 'boot', p: 0, t: 0, update(dt) { this.t += dt; }, draw() {
    rect(0, 0, view.W, 270, PAL.navy);
    const w = 200, x = Math.round(view.W / 2 - w / 2), y = 150;
    text('DOWN WITH THE DEAD', view.W / 2, 112, PAL.orange, 'center', PAL.ink, 2);
    rect(x - 2, y - 2, w + 4, 10, PAL.ink); box(x - 2, y - 2, w + 4, 10, '#3a4258');
    const fill = Math.round(w * this.p);
    rect(x, y, fill, 6, this.failed ? PAL.red : PAL.orange); rect(x, y, fill, 2, this.failed ? "#d04a4a" : PAL.yellow);
    // a little survivor running along the bar, pixel by pixel (no art loaded yet)
    const rx = x + fill, ry = y - 3, leg = Math.floor(this.t * 8) % 2;
    rect(rx - 2, ry - 11, 4, 4, '#f2c29a'); rect(rx - 3, ry - 12, 5, 2, '#6b3e22');
    rect(rx - 2, ry - 7, 4, 5, '#8e5636'); rect(rx + 2, ry - 6, 3, 1, '#8a8f9c');
    rect(rx - 2 + (leg ? 1 : -1), ry - 2, 1, 2, '#1c2a4c'); rect(rx + (leg ? -1 : 1), ry - 2, 1, 2, '#1c2a4c');
    if (this.failed) {
      text("Couldn't load the game.", view.W / 2, y + 16, PAL.yellow, 'center');
      text('Check your connection and reload the page.', view.W / 2, y + 28, PAL.grey, 'center');
    } else text(`Loading ${Math.round(this.p * 100)}%`, view.W / 2, y + 16, PAL.grey, 'center');
  } };
  app.setScreen(boot);
  // the bar: the art, and the sounds of the title, the menus and the Roof (soundsets.js)
  Promise.all([loadData(), loadAssets((p) => { boot.p = p; }, (man) => preloadAudio(man, (list) => buildSets(list).boot))])
    .then(([d]) => {
      app.data = d; setFavicon(); app.setScreen(new TitleScreen(app));
      // then everything else, floor 1's set first; the offline copy once that is in
      loadRestOfAudio(tiers());
      audio.when(floorOne()).then(() => registerWorker());
    })
    .catch((e) => { console.warn('boot load failed', e); boot.failed = true; });
  let last = performance.now(), acc = 0;
  let drawn = false;
  const frame = (now) => {
    if (!drawn) { drawn = true; document.getElementById('boot-loader')?.remove(); } // the canvas loading bar takes over
    acc += Math.min(0.1, (now - last) / 1000); // clamp big gaps (tab hidden)
    last = now;
    if (app.replaying) acc = 0; // a traversal replay drives tick() itself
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
  // a screen waiting on its sounds: the one up now keeps running, no presses through
  const h = app.hold;
  if (h) {
    h.t += STEP;
    if (audio.ready(h.need())) { app.hold = null; h.go(); }
    else { input.block(); pointer.down = pointer.up = null; }
  }
  toastInput(app); // "Update ready: Restart" on calm screens
  onair.tick(STEP); // Kilowatt's line on the air, on any screen
  app.screen.update(STEP);
  if (app.play && app.screen === app.play && app.tower) app.tower.stats.timeMs += STEP * 1000;
  pointer.down = null; pointer.up = null; pointer.wheel = 0;
}
function draw() {
  checkSize();
  beginFrame();
  app.screen.draw();
  if (app.hold && app.hold.t > 1) waitDots();
  drawToast(app);
  if (app.saveFailed) saveBanner();
  // a controller press can't start sound in a browser: ask for a key, click or tap
  if (input.last === 'gamepad' && audio.waiting && !document.hidden && (app.screen.name === 'title' || app.screen.name === 'pause')) {
    const s = 'Press a key or click for sound', w = textWidth(s) + 12, x = Math.round(view.W / 2 - w / 2), y = 270 - 30;
    rect(x, y, w, 11, 'rgba(10,13,22,0.9)'); box(x, y, w, 11, PAL.yellow);
    text(s, view.W / 2, y + 3, PAL.yellow, 'center', null);
  }
  present();
  logFrame(app.screenName());
}

// Storage full: a banner on every screen until a save goes through again
// (each later save retries; Settings > Report a bug still works).
function saveBanner() {
  // on the title, just under the logo (at the top it sat on the logo)
  const s = "CAN'T SAVE: STORAGE FULL", w = textWidth(s) + 12, x = Math.round(view.W / 2 - w / 2), y = app.screen?.name === 'title' ? 84 : 2;
  rect(x, y, w, 11, 'rgba(10,13,22,0.94)'); box(x, y, w, 11, PAL.red);
  text(s, view.W / 2, y + 3, Math.floor(performance.now() / 600) % 2 ? '#ff6a5a' : PAL.white, 'center', null);
}

// ---------------------------------------------------------------- debug hook
let lastTraversal = null;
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
      setPiece: f ? f.fd.setPiece : null, traversal: lastTraversal, towerWon: !!T?.won, towerFallen: !!T?.fallen,
      zombies: f ? f.zombies.map((z) => ({ id: z.id, type: z.type, x: Math.round(z.x), asleep: z.asleep, aware: z.aware, stun: z.stun > 0, room: f.roomAt(z.x) })) : [],
      doors: f ? f.doors.map((d) => ({ id: d.id, x: d.x, state: d.state })) : [],
      seen: f ? [...f.map.seen] : [], clear: f ? f.isClear() : false, god: app.god,
      slot: app.slotId, wallet: app.slot.supplies, unlocks: app.slot.unlocks, found: app.slot.found, hooks: hooksReport(), saveFailed: app.saveFailed,
      settings: { vibration: settingsPrefs.vibration, shake: settingsPrefs.shake, respawns: respawnRules.on, restock: respawnRules.restock, keepDeep: respawnRules.keepDeep }, rumbles: input.rumbles, padLost: app.padLost,
      // the way back: which life each floor last refilled in (respawn records), the spared floor, carried supplies exactly
      respawnLife: T ? Object.fromEntries(Object.entries(T.floors).filter(([, d]) => d.respawn).map(([n, d]) => [n, d.respawn.life])) : {},
      respawnsActive: T ? respawnsActive(T) : false, spare: T?.spare || null, carriedExact: T?.out?.supplies ?? 0,
      respawned: f ? f.zombies.filter((z) => z.rsOf).length : 0, paid: f ? f.paid || 0 : 0,
      parts: carriedBy(out).length, toasts: p ? p.toasts.map((q) => q.text) : [], plate: p?.plate?.text || null,
    };
  },
  saveData() { app.tower?.syncSeen(); return { ...app.slot, tower: app.tower ? app.tower.serialise() : null }; },
  slots: () => saves.list(),
  save: () => app.save(),
  frames: () => frameLog,
  buttons: () => buttonsShown(),
  audioState: () => audio.state(),
  // loading (dev checks): the not-loaded log (must stay empty), what is still to load, whether a set is in
  soundsMissed: () => audio.missed(),
  soundsLoading: () => audio.loading(),
  soundLoaded: (id) => audio.loaded(id),
  soundsNotIn(which = 'floor', n = 1) { const T = app.tower, c = T?.out ? T.crewById(T.out.crewId) : T?.nextUp?.(); return (which === 'floor' ? floorSet(T, n, c) : screenSet[which]?.() || []).filter((id) => !audio.loaded(id)); },
  // move a set to the front of the loading queue (tests: reach a scene the gated way)
  soundsNeed(which = 'floor', n = 1) { const T = app.tower, c = T?.out ? T.crewById(T.out.crewId) : T?.nextUp?.(); audio.need(which === 'floor' ? floorSet(T, n, c) : screenSet[which]?.() || []); return true; },
  soundsReady(which = 'floor1', n = 1) {
    const T = app.tower, c = T?.out ? T.crewById(T.out.crewId) : T?.nextUp?.();
    const ids = which === 'floor' ? floorSet(T, n, c) : which === 'floor1' ? floorOne() : which === 'all' ? tiers().flat() : which === 'roof' ? screenSet.roof(T, app.slot) : screenSet[which]?.() || [];
    return audio.ready(ids);
  },
  newTower({ seed = 1234, height = 25, first = false, mobs = 1 } = {}) {
    app.slot.firstGameDone = !first;
    if (!app.slotId) { const id = saves.create() ?? 1; app.slotId = id; }
    app.tower = new Tower({ seed, height, firstTower: first, mobs, ...app.data });
    for (const c of app.tower.crew) { c.maxHearts = kitHearts(c, app.slot.unlocks.kit); c.hearts = c.maxHearts; }
    app.bankSynced = 0;
    app.toRoof(true);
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
  give(n = 50) { app.slot.supplies += n; app.save(); return app.slot.supplies; },
  spawn(type = 'shambler', dx = 40) { const f = app.play?.floor; if (!f) return null;
    if (type === 'drum') { const d = { id: `dbg-d${f.drums.length}-${f.t.toFixed(2)}`, x: f.hero.x + dx * f.hero.face, room: f.roomAt(f.hero.x), y: 90, w: 12, h: 16, state: 'ok', fuse: 0, chain: 0 }; f.drums.push(d); return d.id; } const z = f.makeZombie({ id: `dbg-${f.t.toFixed(2)}`, type, x: f.hero.x + dx * f.hero.face, room: f.roomAt(f.hero.x), asleep: false, awake: true, face: -f.hero.face, horde: true }); f.zombies.push(z); return z.id; },
  step(n = 1) { for (let i = 0; i < n; i++) tick(); draw(); return this.state(); },
  // the Arsenal (tests, screenshots): put a found weapon in the hero's hands, or on the floor dx ahead
  giveWeapon(type, ammo = null) { const f = app.play?.floor; if (!f || !ARSENAL[type]) return null; f.giveFound(type, ammo ?? ARSENAL[type].ammo, f.hero.x); for (const e of f.events) if (e.t === 'arsenalFound') app.rackAdd(e.type); return { ...f.crew.heavy, hand: f.crew.hand }; },
  dropWeapon(type, dx = 30) { const f = app.play?.floor; if (!f || !ARSENAL[type]) return null; f.dropItem({ kind: 'heavy', type, ammo: ARSENAL[type].ammo }, f.hero.x + dx * f.hero.face); return f.items[f.items.length - 1].id; },
  arsenal() { const f = app.play?.floor, T = app.tower; return { ids: ARSENAL_IDS, pool: T?.gen.arsenal?.pool, carried: f ? { ...(f.crew.heavy || {}), hand: f.crew.hand } : null, shots: f?.shots.length, props: f?.props.length, rack: app.slot.rack, rackNew: app.slot.rackNew, spots: T ? T.gen.floors.slice(1).map((fd) => fd.arsenal.map((s) => `${fd.n}:${s.where}:${s.type}`)).flat() : [] }; },
  route() { const f = app.play?.floor; if (!f) return null; return graphRoute(f.fd, f.hero.def.noVents ? 'u9' : 'std', f.roomAt(f.hero.x), f.hero.x); },
  floorGraph(n) { need(); const fd = app.tower.fd(n); const g = buildGraph(fd, 'std'); return { check: checkFloor(fd), entries: [...g.entries], edges: [...g.edges].map(([a, b]) => [a, [...b]]), rooms: fd.rooms.map((r) => ({ i: r.i, tpl: r.tpl, x0: r.x0, x1: r.x1, features: r.features.map((q) => q.t + '@' + q.x) })) }; },
  floorData(n) { need(); return app.tower.fd(n); },
  // ---- the getaway (tests, screenshots): where every part is and what the box knows of it
  parts() { need(); const T = app.tower; return genParts(T).map((q) => ({ ...q, name: PARTS[q.type].name, level: levelOf(T, q.id), ...whereIs(T, q.id), spot: { n: q.n, room: q.room, x: q.x } })); },
  radios() { need(); const T = app.tower; return genRadios(T).map((q) => ({ ...q, used: T.convoy.radiosUsed.includes(q.id) })); },
  convoy() { need(); const T = app.tower; return { onAir: app.air.cur ? { id: app.air.cur.id, tag: app.air.cur.tag, voiced: app.air.cur.voiced, static: app.air.cur.static || 0, pages: app.air.cur.pages.length, t: +app.air.cur.t.toFixed(2), dur: app.air.cur.dur } : null, flag: T.parts, state: JSON.parse(JSON.stringify(T.convoy)), slot: JSON.parse(JSON.stringify(app.slot.convoy)), vehicles: vehicleStatus(T).map((v) => ({ id: v.id, have: v.have, need: v.need, done: v.done })), tally: tally(T), air: { cur: app.air.cur && app.air.cur.id, queue: app.air.queue.map((l) => l.id), log: app.air.log.slice() }, won: T.stats.convoy || null }; },
  // put parts still at their spots into the hands of the survivor out: ids, or how many (default all)
  giveParts(which = null) {
    need(); const T = app.tower, f = app.play?.floor;
    if (!T.out) return null;
    const c = T.crewById(T.out.crewId);
    let ids = genParts(T).filter((q) => whereIs(T, q.id).at === 'spot').map((q) => q.id);
    if (Array.isArray(which)) ids = ids.filter((id) => which.includes(id)); else if (typeof which === 'number') ids = ids.slice(0, which);
    for (const id of ids) { (c.parts ||= []).push(id); learn(T, id, 3); }
    moved(T);
    if (f) f.parts = f.parts.filter((q) => !ids.includes(q.id));
    return c.parts.slice();
  },
  // to a part (by id or index) or a reception radio (index), dx px to its side; to a landing floor, outside its room
  gotoPart(which = 0, dx = -40) { need(); const T = app.tower; const q = typeof which === 'number' ? genParts(T)[which] : genParts(T).find((o) => o.id === which); if (!q) return null; const w = whereIs(T, q.id); if (w.n == null) return null; this.goto(w.n, w.room); this.place(w.x + dx, w.room); return this.state(); },
  gotoRadio(i = 0, dx = -30) { need(); const q = genRadios(app.tower)[i]; if (!q) return null; this.goto(q.n, q.room); this.place(q.x + dx, q.room); return this.state(); },
  gotoLanding(n = 5, dx = 40) { need(); const fd = app.tower.fd(n), lr = fd.rooms.find((r) => r.tpl === 'landing'); if (!lr) return null; const side = lr.i > 0 ? lr.i - 1 : lr.i + 1; this.goto(n, side); this.place(side < lr.i ? lr.x0 - dx : lr.x1 + dx, side); return this.state(); },
  // ---- milestone B scenes (tests, screenshots)
  // put Kilowatt on the air with any line id (static 0-4 for a fragment), or hush her
  say(id, tag = '', stat = 0) { return LINES[id] ? app.dj({ id, tag, text: LINES[id], static: stat }) : null; },
  hush() { onair.hush(0); return true; },
  // the Roof as after an arrival: kind 'new' | 'alive' | 'death' (crewId for a death), stowed / ready lists
  roofArrival(a = { kind: 'alive' }) { need(); if (app.tower.out) app.tower.backOnRoof(); noteArrival(app.tower, a); app.toRoof(true); return this.state().screen; },
  // bank parts straight down the hatch (ids, or how many; default all), power a landing, reveal
  bankParts(which = null) { need(); const T = app.tower; let ids = genParts(T).map((q) => q.id).filter((id) => whereIs(T, id).at === 'spot'); if (Array.isArray(which)) ids = ids.filter((id) => which.includes(id)); else if (typeof which === 'number') ids = ids.slice(0, which); for (const id of ids) T.convoy.banked.push(id); moved(T); return T.convoy.banked.slice(); },
  powerLanding(n = 5, reveal = true) { need(); const T = app.tower; if (!T.landingsPowered.includes(n)) T.landingsPowered.push(n); T.deepest = Math.max(T.deepest, n); if (reveal && T.parts) { T.convoy.revealed = true; app.slot.convoy.met = true; } return T.landingsPowered.slice(); },
  // the next survivor dies on `floor` (in room `room`) carrying parts (ids; default the first still at its spot): a risen body with them
  dieWithParts(floor = 6, room = 2, ids = null) { need(); const T = app.tower; if (app.play) { app.play.leaveFloor(); app.play = null; } if (!T.out) T.sendOut(T.nextUp().id); const c = T.crewById(T.out.crewId); ids = ids || genParts(T).filter((q) => whereIs(T, q.id).at === 'spot').slice(0, 1).map((q) => q.id); (c.parts ||= []).push(...ids); moved(T); const r = T.fd(floor).rooms[room]; T.reachFloor(floor); T.death({ floor, roomId: room, x: (r.x0 + r.x1) / 2, killer: 'Runner' }); const rz = T.floors[floor].risen.at(-1); return { floor, room: rz.roomId, x: rz.x, parts: rz.parts }; },
  openBoard(page = 0) { need(); if (app.screen?.name !== 'roof') app.toRoof(true); app.open('convoy', { page }); return this.state().screen; },
  // the ending from here: stows nothing more, plays the convoy scene then the stats
  winNow() { need(); const T = app.tower; if (!T.out) T.sendOut(T.nextUp().id); app.win(); return this.state().screen; },
  // the whole crew down: Tower Fallen
  fallNow() { need(); const T = app.tower; for (const c of T.crew) { c.status = 'dead'; c.hearts = 0; } T.fallen = true; T.out = null; app.afterSignalLost({ name: 'Debug', floor: 1, newRooms: [] }); return this.state().screen; },
  // a tower as saved before the getaway (no parts flag) from the current one
  oldTower() { need(); const s = JSON.parse(JSON.stringify(app.tower.serialise())); delete s.parts; delete s.convoy; for (const c of s.crew) delete c.parts; app.tower = Tower.restore(s, app.data.templates, app.data.handFloors); app.play = null; app.toRoof(true); return app.tower.parts; },
  scene() { const s = app.screen; return s?.name === 'convoyScene' ? { t: +s.t.toFixed(2), step: s.step, count: s.count, rolled: s.rolled, canSkip: s.canSkip(), final: !!s.final, gate: !!s.gate?.armed, vehicles: s.vehicles.map((v) => ({ id: v.id, done: v.done, gone: v.gone, heads: v.heads.length })), crewIn: s.crew.filter((c) => c.in).length } : null; },
  // stand the hero at x (kept inside room ri's walls), lights on
  place(x, ri = null) { const f = app.play?.floor; if (!f) return null; const r = f.fd.rooms[ri ?? f.roomAt(x)]; f.hero.x = Math.max(r.x0 + 10, Math.min(r.x1 - 10, x)); f.hero.vx = 0; f.hero.lastRoom = -1; app.play.cam.x = f.hero.x - app.play.viewW() / 2; return f.hero.x; },

  // ---- proof: recorded room traversals (design/solutions/room-*.json), replayed
  // through the game's own loop, one fixed step per input step, in a sandbox
  // like the Node search's (doors open, no enemies): the same movement problem.
  async replayTraversal(sol, ci = 0, { perFrame = 12 } = {}) {
    const c = sol.cases[ci];
    // nothing held from before (a key, or the last replay's script) may be
    // blocked through the screen change below
    input.script = () => new Set(); input.update(STEP); input.update(STEP);
    this.newTower({ seed: c.seed, height: c.height, first: c.first, mobs: c.mobs ?? 0 }); // cases from before the new zombies are mobs 0
    const T = app.tower;
    const cr = T.sendOut(T.nextUp().id); cr.hero = sol.hero;
    if (app.play) app.play.leaveFloor();
    app.play = new PlayScreen(app, { floor: c.floor, entryKind: c.start.vent ? 'vent' : 'stairs', x: c.start.x });
    app.setScreen(app.play);
    const f = app.play.floor;
    for (const d of f.doors) if (d.kind !== 'wall' && d.kind !== 'arch') { d.state = 'open'; d.panel.off = true; d.swing = 1; }
    for (const k of ['zombies', 'turrets', 'drums', 'lasers', 'survivors', 'tanks']) if (f[k]) f[k].length = 0;
    f.siege = null; f.horde = null; f.hero.invuln = 0; f.alarmT = 0; f.ctx.god = true;
    if (c.start.vent) { const v = f.fd.vents.find((q) => q.grates.some((g) => g.x === c.start.x)); f.hero.state = 'vent'; f.hero.ventIdx = v.i; }
    const seq = []; for (const [k, n] of c.steps) for (let i = 0; i < n; i++) seq.push(k);
    const ACT = { N: [], L: ['left'], R: ['right'], J: ['jump'], LJ: ['left', 'jump'], RJ: ['right', 'jump'], U: ['use'] };
    let i = 0;
    input.script = () => new Set(ACT[seq[i]] || []);
    app.replaying = true;
    try {
      await new Promise((res) => {
        const go = () => {
          for (let k = 0; k < perFrame && i < seq.length; k++) { tick(); i++; }
          draw();
          if (i >= seq.length) res(); else requestAnimationFrame(go);
        };
        requestAnimationFrame(go);
      });
    } finally { input.script = null; app.replaying = false; }
    const h = app.play.floor.hero;
    const end = { x: +h.x.toFixed(2), y: +h.y.toFixed(2), state: h.state, onGround: h.onGround, room: app.play.floor.roomAt(h.x) };
    lastTraversal = { template: sol.template, edge: sol.edge, kind: sol.kind, case: ci, frames: seq.length, end, want: c.end, match: JSON.stringify(end) === JSON.stringify(c.end) };
    return lastTraversal;
  },
  // logical canvas point -> CSS pixel (for tapping canvas buttons in tests)
  cssOf(x, y) { return { x: (x * view.scale + view.ox) / view.dpr, y: (y * view.scale + view.oy) / view.dpr }; },
  view: () => ({ ...view }),
};
window.soundCheck = soundCheckHook(app);

boot();
