// soundsets.js: which sounds each screen can play, worked out from every
// audio.sfx / voice / music / loop / sting / dj call and the screen it runs on.
// The loading bar waits for BOOT only; the rest loads after the title, in
// TIERS order; a screen opens once its own set is in (main.js, menus.js'
// RideScreen, play.js' stairs, the Sound Check's pads).
//
// Off the floors (no floor needed to reach them):
//   title        music-title, horde-loop (the crowd under the logo), ui-move / ui-select (ui.js menus)
//   menus        ui-move / ui-select: Load, Tower Select, Settings (ui-select on the effects slider),
//                Controls, Credits, How to play, App, Confirm, the Map from the Roof
//   roof         vending-buy, pickup-weapon (weapon swap), ui; Kilowatt's Roof lines (convoy.js
//                roofLine: fragments, reveal-1/opener again, reveal-2 with the board, ready, stow,
//                risen, dedications, idents)
//   convoy board radio-static (still static) or map-open (clear), ui-move (pages)
//   workshop     workshop-buy, pickup-weapon, ui-move
//   gun rack     ui-move / ui-select only
//   the ride / the stairwell run (menus.js RideScreen): elevator-hum, elevator-ding, jump, land, door-creak
// Signal Lost (radio-static), Tower Fallen (sting-fallen, Kilowatt's fallen lines), Pause and the
// Overload warning (overload-charge) are only reached from a floor: they are in the floor sets.
// The convoy scene (screens/convoy.js) and The Street after it: SCENE.
import { genParts, genRadios, whereIs } from './convoy.js';
import { voiceOf } from './newcomers.js';
import { ARSENAL } from './arsenal.js';
import { zoneOf } from './towergen.js';

const UI = ['ui-move', 'ui-select'];
const RIDE = ['elevator-hum', 'elevator-ding', 'jump', 'land', 'door-creak'];
const ROOF_DJ = /^dj-(frag|reveal|opener|ident|ded|stow|ready|risen)/;
// the convoy scene: engines, sirens, horns, the pull-aways, the cheer and the tally, the
// outro tune, her sign-off (recordWin's line) and the win sting on The Street after it
const SCENE = /^(convoy-(engine-|siren|bus-horn|van-toot|jingle|pull-away|cheer|tally-)|music-convoy-outro$|sting-win$|dj-end-)/;
// in play only with the getaway's parts and radios about: tune in, a part picked up, the hatch,
// the radio's hum, and her tip / found / last-call lines
const CONVOY_FLOOR = /^(convoy-(radio-tune|part-pickup|hatch|radio-hum)$|dj-(tip|found|last)-)/;
// the found weapons (arsenal.js sfxOf: arsenal-<id>, their loops, pickups and the empty drop)
const FOUND = /^arsenal-/;
// a boss floor's sting and roars (mobs.js BOSSES)
const BOSS = /^(boss-|maitre-d-roar$|specimen-shriek$|santa-roar$|doorman-roar$)/;
const NEWCOMER = /^newcomer-/;
const MUSIC = /^music-/;

export const SETS = { boot: [], core: [], found: [], boss: [], convoyFloor: [], newcomer: [], scene: [], all: [] };

// from the manifest's entries ({ id, kind, hero })
export function buildSets(list) {
  const ids = list.map((e) => e.id);
  const pick = (re) => ids.filter((id) => re.test(id));
  SETS.all = ids;
  SETS.boot = [...new Set(['music-title', 'horde-loop', ...UI, 'radio-static', 'map-open', 'vending-buy', 'pickup-weapon', 'workshop-buy', ...RIDE, ...pick(ROOF_DJ)])].filter((id) => ids.includes(id));
  SETS.found = pick(FOUND); SETS.boss = pick(BOSS); SETS.convoyFloor = pick(CONVOY_FLOOR); SETS.newcomer = pick(NEWCOMER); SETS.scene = pick(SCENE);
  const out = new Set([...SETS.found, ...SETS.boss, ...SETS.convoyFloor, ...SETS.newcomer, ...SETS.scene]);
  // everything any floor can play, whatever is on it: every hero's weapons, specials,
  // takedowns and lines, doors, every kind of zombie, hits, pickups, landings, gear, the
  // stings and screens a floor leads to (Signal Lost, Pause, Tower Fallen)
  SETS.core = ids.filter((id) => !out.has(id) && !MUSIC.test(id));
  return SETS;
}

// the screens' own sets
export const screenSet = {
  title: () => SETS.boot, roof: () => SETS.boot, workshop: () => ['workshop-buy', 'pickup-weapon', ...UI], gunRack: () => UI,
  convoy: () => ['radio-static', 'map-open', ...UI], ride: () => RIDE, scene: () => SETS.scene,
};

// The order things load after the title: floor 1's set, the rest of play, then the
// newcomers, the other zones' music and the convoy ending.
export function tiers() {
  return [
    [...SETS.core, 'music-z1'],
    [...SETS.convoyFloor, ...SETS.found, ...SETS.boss],
    [...SETS.newcomer, 'music-z2', 'music-z3', 'music-z4', 'music-z5', ...SETS.scene],
  ];
}
export const floorOne = () => tiers()[0];

const isFound = (h) => !!(h && ARSENAL[h.type]);
// Every sound floor n can play for the survivor c (who is out, or about to be).
export function floorSet(T, n, c) {
  const fd = T.fd(n), d = T.floors?.[n] || {};
  const ids = new Set(SETS.core);
  const z = zoneOf(n, T.height);
  ids.add(`music-z${z + 1}`);
  if (fd.horde) ids.add('music-z5'); // the horde's own track
  const risen = (d.risen || []).filter((r) => !r.dead);
  const items = [...(fd.items || []), ...(d.items || [])];
  // a found weapon can turn up here: placed on this floor, handed over by a survivor, carried,
  // dropped, on a risen body, or from the new zombies' drops (towers of 50 and up)
  const found = n !== 1 || (fd.arsenal || []).length > 0 || items.some((it) => it.kind === 'heavy') || (fd.survivors || []).some((s) => s.weapon)
    || isFound(c?.heavy) || risen.some((r) => isFound(r.heavy)) || T.height >= 50;
  if (found) SETS.found.forEach((id) => ids.add(id));
  if (fd.bossFloor || fd.boss) SETS.boss.forEach((id) => ids.add(id));
  // the getaway: a landing (hatch, fuse lines), a radio, a part on this floor or carried here
  if (T.parts) {
    const here = n !== 1 || fd.landing || genRadios(T).some((r) => r.n === n) || genParts(T).some((p) => whereIs(T, p.id).n === n)
      || (c?.parts || []).length > 0 || risen.some((r) => (r.parts || []).length);
    if (here) SETS.convoyFloor.forEach((id) => ids.add(id));
  }
  // newcomers: the survivor's own lines, and anyone rescued here may be one
  const v = c ? voiceOf(c) : null;
  if (v && v.startsWith('newcomer-')) for (const k of ['setout', 'rescued', 'overload']) ids.add(`${v}-${k}`);
  const rescued = new Set(d.rescued || []);
  if ((fd.survivors || []).some((s) => !rescued.has(s.id))) SETS.newcomer.filter((id) => id.endsWith('-rescued')).forEach((id) => ids.add(id));
  return [...ids].filter((id) => SETS.all.includes(id));
}
