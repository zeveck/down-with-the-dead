// soundsets.js: which sounds each screen can play, worked out from every
// audio.sfx / voice / music / loop / sting / dj call and the screen it runs on.
// The loading bar waits for BOOT only (the menus' clicks); the title holds its
// "Press any key" prompt for TITLE; the Roof opens once its own sounds and the
// one line Kilowatt will say there are in; a floor opens once every sound that
// floor can play for the survivor going in is in. The rest loads after the
// title, in the order tiers() gives, decoded one file at a time.
//
// Off the floors (no floor needed to reach them):
//   bar          ui-move / ui-select (ui.js menus): the title's menu, Load, Tower Select, Settings
//                (ui-select on the effects slider), Controls, Credits, How to play, App, Confirm
//   title        music-title, horde-loop (the crowd under the logo)
//   roof         music-title, vending-buy, pickup-weapon (the weapon swap, the crew card),
//                radio-static / map-open (the Convoy board), the ride or stairwell run (RideScreen:
//                elevator-hum, elevator-ding, jump, land, door-creak), workshop-buy (the Workshop
//                opened from it), and the one line convoy.js roofLine() picks for this visit
//                (reveal-1 / opener bring reveal-2 after them)
//   gun rack     ui only
// Signal Lost, Tower Fallen, Pause and the Overload warning are reached only from a floor: they're
// in every floor's set; Tower Fallen waits for FALLEN. The convoy scene and The Street after it: SCENE.
import { genParts, genRadios, whereIs, roofLine } from './convoy.js';
import { voiceOf } from './newcomers.js';
import { ARSENAL } from './arsenal.js';
import { zoneOf } from './towergen.js';
import { HEROES, WEAPONS, STARTING_CREW, progress } from './crew.js';

const UI = ['ui-move', 'ui-select'];
const RIDE = ['elevator-hum', 'elevator-ding', 'jump', 'land', 'door-creak'];
const ROOF_BASE = ['music-title', 'vending-buy', 'pickup-weapon', 'radio-static', 'map-open', 'workshop-buy', ...RIDE, ...UI];
// Kilowatt on the Roof (roofLine, boardLine)
const ROOF_DJ = /^dj-(frag|reveal|opener|ident|ded|stow|ready|risen)/;
// the convoy scene: engines, sirens, horns, the pull-aways, the cheer and the tally, the
// outro tune, her sign-off (recordWin's line) and the win sting on The Street after it
const SCENE = /^(convoy-(engine-|siren|bus-horn|van-toot|jingle|pull-away|cheer|tally-)|music-convoy-outro$|sting-win$|dj-end-)/;
// in play only with the getaway's parts, radios and landings about: tune in, a part picked up,
// the hatch, the radio's hum, and her lines there (playLine: the reveal or opener at the fuse,
// stow / ready at the hatch, tip / found at a radio, last call)
const CONVOY_FLOOR = /^(convoy-(radio-tune|part-pickup|hatch|radio-hum)$|dj-(tip|found|last|stow|ready)-|dj-reveal-1$|dj-opener$)/;
// the found weapons (arsenal.js sfxOf: arsenal-<id>, their loops, pickups and the empty drop)
const FOUND = /^arsenal-/;
const FOAM = ['janitor-squeak', 'gas-hiss']; // the extinguisher's: feet going, the empty canister bursting
// a boss floor's sting and roars (mobs.js BOSSES)
const BOSS = /^(boss-|maitre-d-roar$|specimen-shriek$|santa-roar$|doorman-roar$)/;
// the new zombies' own sounds (mobsfloor.js: towers of 50 floors and up only)
const MOBS = ['mascot-squeak', 'mascot-rip', 'janitor-squeak', 'briefcase-whoosh', 'grate-burst', 'gas-hiss', 'armour-ping'];
const NEWCOMER = /^newcomer-/;
// Tower Fallen (screens/menus.js EndScreen): its sting and her sign-off; it opens only after a death
const FALLEN = /^(sting-fallen$|dj-fallen-)/;
const MUSIC = /^music-/;
// each hero's own: both weapons, the special's sound, the takedown, the lines (and Nick's bare feet)
const SPECIAL_SFX = { roll: [], slam: ['shoulder-slam'], smoke: ['smoke-puff'], breach: ['breach-beep'], patch: [], elbow: ['elbow-drop'], shield: ['shield-hum'], mist: ['mist-whoosh'] };
const SHARED = new Set(['pistol-dual']); // also the shot events' fallback

export const SETS = { fallen: [], boot: [], title: [], roofBase: [], roofDj: [], common: [], kit: {}, lines: {}, found: [], boss: [], mobs: [], convoyFloor: [], newcomer: [], scene: [], all: [] };

// from the manifest's entries ({ id })
export function buildSets(list) {
  const ids = list.map((e) => e.id), has = new Set(ids);
  const pick = (re) => ids.filter((id) => re.test(id));
  const only = (a) => [...new Set(a)].filter((id) => has.has(id));
  SETS.all = ids;
  SETS.boot = only(UI);
  SETS.title = only(['music-title', 'horde-loop']);
  SETS.roofBase = only(ROOF_BASE);
  SETS.roofDj = pick(ROOF_DJ);
  SETS.found = [...pick(FOUND), ...only(FOAM)]; SETS.boss = pick(BOSS); SETS.convoyFloor = pick(CONVOY_FLOOR); SETS.newcomer = pick(NEWCOMER); SETS.scene = pick(SCENE);
  SETS.mobs = only(MOBS); SETS.fallen = pick(FALLEN);
  SETS.kit = {}; SETS.lines = {};
  for (const [h, d] of Object.entries(HEROES)) {
    SETS.kit[h] = only([WEAPONS[d.weapon]?.sfx, WEAPONS[d.alt]?.sfx, ...(SPECIAL_SFX[d.special] || []), `takedown-${h}`, ...(d.barefoot ? ['steps-bare'] : [])].filter((id) => id && !SHARED.has(id)));
    SETS.lines[h] = ids.filter((id) => id.startsWith(`${h}-`));
  }
  const out = new Set([...SETS.found, ...SETS.boss, ...SETS.convoyFloor, ...SETS.newcomer, ...SETS.scene, ...SETS.mobs, ...SETS.fallen, ...SETS.roofDj, ...Object.values(SETS.kit).flat(), ...Object.values(SETS.lines).flat(), 'revolving-door']);
  // what any floor can play, whoever is out: doors, every classic zombie kind (any of them can drift
  // or respawn in), hits, pickups, landings, gear, turrets, drums, the deaths, the stings and screens
  // a floor leads to (Signal Lost, Pause, the Overload warning)
  SETS.common = ids.filter((id) => !out.has(id) && !MUSIC.test(id));
  return SETS;
}

// Kilowatt's line on the next Roof visit, without saying it (roofLine on copies of the state)
export function roofLineIds(T, slot) {
  if (!T) return [];
  const tc = T.convoy, sc = slot.convoy;
  let l = null;
  try {
    T.convoy = tc ? structuredClone(tc) : undefined; slot.convoy = sc ? structuredClone(sc) : undefined;
    l = roofLine(T, slot);
  } catch { l = null; } finally { T.convoy = tc; slot.convoy = sc; }
  if (!l || !l.id) return [];
  return [`dj-${l.id}`, ...(l.reveal ? ['dj-reveal-2'] : [])];
}

// the screens' own sets
export const screenSet = {
  boot: () => SETS.boot, title: () => SETS.title,
  // the Roof as it will open now (its line), or as it can open after any arrival (all her Roof lines)
  roof: (T = null, slot = null) => (T ? [...SETS.roofBase, ...roofLineIds(T, slot)] : [...SETS.roofBase, ...SETS.roofDj]),
  workshop: () => ['workshop-buy', 'pickup-weapon', ...UI], gunRack: () => UI,
  convoy: () => ['radio-static', 'map-open', ...UI], ride: () => RIDE, scene: () => SETS.scene, fallen: () => SETS.fallen,
};

const isFound = (h) => !!(h && ARSENAL[h.type]);
// the voice lines of a survivor (a newcomer speaks with their persona's voice)
function linesOf(c, kinds = ['setout', 'rescued', 'overload', 'clear', 'yelp']) {
  const v = voiceOf(c);
  return v ? kinds.map((k) => `${v}-${k}`) : [];
}
// Every sound floor n can play with the survivor c out (or about to be).
export function floorSet(T, n, c) {
  const fd = T.fd(n), d = T.floors?.[n] || {};
  const hero = c?.hero || 'deuce';
  // the survivor's own kit (a newcomer fights with their type's) and their own lines
  const ids = new Set([...SETS.common, ...(SETS.kit[hero] || []), ...linesOf(c || { hero })]);
  ids.add(`music-z${zoneOf(n, T.height) + 1}`);
  if (fd.horde) ids.add('music-z5'); // the horde's own track
  if (fd.setPiece === 'street') ids.add('revolving-door');
  if (T.height >= 50) SETS.mobs.forEach((id) => ids.add(id));
  const risen = (d.risen || []).filter((r) => !r.dead);
  const items = [...(fd.items || []), ...(d.items || [])];
  // a found weapon can turn up here: placed on this floor, handed over by a survivor, carried,
  // dropped, on a risen body, or from the new zombies' drops (towers of 50 and up)
  const found = n !== 1 || (fd.arsenal || []).length > 0 || items.some((it) => it.kind === 'heavy') || (fd.survivors || []).some((s) => s.weapon)
    || isFound(c?.heavy) || risen.some((r) => isFound(r.heavy)) || T.height >= 50;
  if (found) SETS.found.forEach((id) => ids.add(id));
  if (fd.bossFloor || fd.boss) SETS.boss.forEach((id) => ids.add(id));
  // the getaway: a landing (the fuse, the hatch), a radio, a part on this floor or carried here
  if (T.parts) {
    const here = n !== 1 || fd.landing || genRadios(T).some((r) => r.n === n) || genParts(T).some((p) => whereIs(T, p.id).n === n)
      || (c?.parts || []).length > 0 || risen.some((r) => (r.parts || []).length);
    if (here) SETS.convoyFloor.forEach((id) => ids.add(id));
  }
  // a rescue here: whoever they turn out to be (any type a rescue can be, or a newcomer) says their line
  const rescued = new Set(d.rescued || []);
  if ((fd.survivors || []).some((s) => !rescued.has(s.id))) rescueLines().forEach((id) => ids.add(id));
  return [...ids].filter((id) => SETS.all.includes(id));
}
const rescueLines = () => [...progress.rescueTypes().map((h) => `${h}-rescued`), ...SETS.newcomer.filter((id) => id.endsWith('-rescued'))];

// The order everything loads after the title, as lists of ids (each loads after the one before;
// a screen waiting on a set moves it to the front, and the Roof's picked survivor's floor too).
// Before a tower exists the guess is a first game: Deuce, floor 1.
export function tiers() {
  const deuce1 = [...SETS.common, ...(SETS.kit.deuce || []), ...(SETS.lines.deuce || []), 'music-z1'];
  const otherKits = [...STARTING_CREW, 'kaboom', 'patch', 'nick', 'unit9', 'vesper'].filter((h) => h !== 'deuce').flatMap((h) => [...(SETS.kit[h] || []), ...(SETS.lines[h] || [])]);
  return [
    SETS.title,
    [...SETS.roofBase, 'dj-frag-1', 'dj-frag-2'],
    deuce1,
    [...SETS.roofDj, ...SETS.fallen],
    // floors 2-5: the getaway's sounds, found weapons, rescues
    [...SETS.convoyFloor, ...SETS.found, ...rescueLinesAll()],
    otherKits,
    [...SETS.boss, ...SETS.mobs, 'revolving-door'],
    [...SETS.newcomer, 'music-z2', 'music-z3', 'music-z4', 'music-z5', ...SETS.scene],
  ];
}
const rescueLinesAll = () => [...Object.keys(HEROES).map((h) => `${h}-rescued`), ...SETS.newcomer.filter((id) => id.endsWith('-rescued'))].filter((id) => SETS.all.includes(id));
// floor 1's set for a first game (the offline copy registers once it's in)
export const floorOne = () => tiers()[2];
