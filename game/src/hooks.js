// hooks.js: where the Workshop's unlocks reach the content code (milestone 3
// owns crew.js / blackbox.js / floor.js). Each call uses the content's own
// setter when it exists, else a stub that only remembers the value (listed in
// __game.state().hooks so the gap shows; see .gamegen/handoff/requests-m4-to-m3.md).
import * as crewMod from './crew.js';
import * as floorMod from './floor.js';
import { HERO_INFO } from './workshop.js';

let blackbox = null;
const ready = import('./blackbox.js').then((m) => { blackbox = m; }, () => { blackbox = null; });
export const stubbed = new Set();
export const hookState = { alternates: new Set(), sensor: 1, overload: 0, kit: {} };
const call = (name, mods, ...args) => {
  for (const m of mods) if (m && typeof m[name] === 'function') { try { m[name](...args); stubbed.delete(name); return true; } catch (e) { console.warn(`hook ${name}`, e); } }
  stubbed.add(name); return false;
};
export async function applyUnlocks(slot) {
  await ready;
  const u = slot.unlocks;
  if (crewMod.progress?.load) { try { crewMod.progress.load(slot); stubbed.delete('progress.load'); } catch (e) { console.warn('progress.load', e); } } else stubbed.add('progress.load');
  for (const h of Object.keys(HERO_INFO)) { const on = u.weapons.includes(h); if (on) hookState.alternates.add(h); else hookState.alternates.delete(h); call('setAlternate', [crewMod], h, on); }
  hookState.sensor = u.sensor; call('setLevel', [blackbox], u.sensor);
  hookState.overload = u.overload; call('setOverload', [blackbox], u.overload);
  hookState.kit = { ...u.kit };
}
// the crew card's Dead Man's Switch toggle
export function setDeadMans(on) { hookState.deadMans = !!on; if (crewMod.progress) crewMod.progress.deadMansOn = !!on; else stubbed.add('progress.deadMansOn'); }
// max half-hearts of a crew entry with the kit's extra heart
export function kitHearts(c, kit) { const base = (crewMod.HEROES[c.hero]?.hearts ?? HERO_INFO[c.hero]?.hearts ?? 4); return (base + (kit?.heart ? 1 : 0)) * 2; }
export const hooksReport = () => ({ stubbed: [...stubbed], ...hookState, alternates: [...hookState.alternates] });
