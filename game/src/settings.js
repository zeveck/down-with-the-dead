// settings.js: settings and records shared by every save slot (volumes live
// in audio.js's own key). localStorage 'dwtd-settings'.
import { settings as fxSettings } from './fx.js';
import { input } from './input.js';
import { rules as respawnRules, RESTOCKS } from './respawn.js';

const KEY = 'dwtd-settings';
const base = () => ({ vibration: true, shake: true, hints: null, respawns: true, restock: 'half', keepDeep: true, records: { deepest: { short: 0, tall: 0, sky: 0 }, fastestShort: null } });
export const prefs = (() => {
  try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); const b = base(); return { ...b, ...p, records: { ...b.records, ...(p.records || {}), deepest: { ...b.records.deepest, ...(p.records?.deepest || {}) } } }; }
  catch { return base(); }
})();
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} apply(); }
export function apply() {
  fxSettings.shake = !!prefs.shake; input.vibration = !!prefs.vibration;
  // the way back: read whenever a re-walked floor repopulates (respawn.js)
  respawnRules.on = prefs.respawns !== false;
  respawnRules.restock = RESTOCKS.includes(prefs.restock) ? prefs.restock : 'half';
  respawnRules.keepDeep = prefs.keepDeep !== false;
}
export const RESTOCK_LABEL = { none: 'None', half: 'Half', full: 'Full' };
// The on-screen controls hint: on by default on keyboard and controller, off
// on touch (the buttons are labelled), until the player sets it (H, pause, Settings).
export const hintsOn = () => (prefs.hints ?? !input.touchSeen);
export function setHints(v) { prefs.hints = !!v; saveSettings(); }
export const HKEY = { 25: 'short', 50: 'tall', 100: 'sky' };
export function noteDeepest(height, floor) {
  const k = HKEY[height]; if (!k) return;
  if (floor > (prefs.records.deepest[k] || 0)) { prefs.records.deepest[k] = floor; saveSettings(); }
}
export function noteWin(height, ms) {
  if (height === 25 && (prefs.records.fastestShort == null || ms < prefs.records.fastestShort)) { prefs.records.fastestShort = Math.round(ms); saveSettings(); }
}
apply();
