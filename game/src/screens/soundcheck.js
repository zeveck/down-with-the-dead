// screens/soundcheck.js: the Radio Shack. Every file in the audio manifest
// as a pad, each with its own little show on the stage: guns fired by their
// hero at a paper target, explosions with the real effects (cosmetic stream),
// zombies doing their thing, voice lines with portrait and speech bubble,
// props for doors and gear, music with analyser bars over the zone's mock.
// Shuffle, Chain reaction, hold-to-repeat, variant takes, VU meters, a muted
// banner with one-press unmute, volume sliders. Debug: window.soundCheck.
import { text, rect, frame, PAL, view, ctx2d, textWidth, img, wrap, ring, disc } from '../render.js';
import { input } from '../input.js';
import { Board, pointer, drawPanel, drawButton, drawSlider, promptLine, keycap, buttonsShownPush, touchUI, TAP } from '../ui.js';

// Layout: desktop as drawn; on touch every tap target is TAP tall, so the
// tabs, desk row and pads grow and the stage gives up its top strip.
const LY = () => { const T = touchUI(), h = T ? TAP() : 0; return T ? { tabH: h, top: h + 2, rowH: h, deskY: 151, musicY: 152 + h + 2, padsY: 152 + h + 3, padH: h, metersTop: 152 + h + 3 } : { tabH: 14, top: 20, rowH: 16, deskY: 151, musicY: 172, padsY: 170, padH: 30, metersTop: 170 }; };
import { A, im, item, tile, bg, ui as uiArt } from '../assets.js';
import { drawFrame, anim, frameAt, portrait, handPoint, charDef } from '../sprites.js';
import { drawVehicle, drawCivilian } from './convoy.js';
import { drawStrip, pagesOf, capScale, stripW } from '../onair.js';
import { pageTimes, fragmentText } from '../convoy.js';
import { drawPart } from '../convoyart.js';
import { audio } from '../audio.js';
import { Fx } from '../fx.js';
import { cosmetic as cr } from '../rng.js';
import { HERO_INFO } from '../workshop.js';
import { painting } from './menus.js';
import { ARSENAL, RACK_ORDER } from '../arsenal.js';
import { HEROES } from '../crew.js';
import { PERSONAS } from '../newcomers.js';
import { drawHeld, drawSwing, swingFrame, artOf } from '../arsenalart.js';
import { drawDrumTurned } from '../world.js';
import { BOSSES } from '../mobs.js';
import { mobFx } from '../mobsfx.js';
import { mobOverlay } from '../mobsart.js';

// ------------------------------------------------------------ the pads
export const TABS = ['Music', 'Guns', 'Arsenal', 'Booms', 'Zombies', 'Crew', 'Newcomers', 'Doors & Gear', 'UI', 'Radio'];
// the Radio tab (the getaway): Kilowatt's lines, the convoy's sounds and its two tunes
const isRadio = (e) => e.hero === 'dj' || /^convoy-/.test(e.id) || e.id === 'music-convoy-outro';
const DJ_ORDER = ['frag', 'reveal', 'opener', 'stow', 'ready', 'tip', 'found', 'last', 'risen', 'ded', 'ident', 'fallen', 'end'];
const RADIO_LABEL = { 'convoy-radio-tune': 'Tune in', 'convoy-part-pickup': 'Part pickup', 'convoy-hatch': 'Parcel hatch', 'convoy-radio-hum': 'Radio hum', 'convoy-engine-amb': 'Ambulance starts', 'convoy-engine-van': 'Ice-cream van starts', 'convoy-engine-bus': 'Bus starts', 'convoy-siren-whoop': 'Siren whoop', 'convoy-bus-horn': 'Bus air horn', 'convoy-van-toot': "Kilowatt's van toots", 'convoy-pull-away': 'Convoy pulls away', 'convoy-cheer': 'Crowd cheer', 'convoy-tally-tick': 'Tally tick', 'convoy-tally-hit': 'Tally hit', 'convoy-jingle': 'Ice-cream jingle', 'music-convoy-outro': 'Radio Free Downtown' };
const GUN = { // sound -> [hero, weapon look]
  'pistol-dual': ['deuce', 'pistols'], 'hand-cannon': ['deuce', 'cannon', 'alt'], shotgun: ['mags', 'shotgun'], 'double-barrel': ['mags', 'double', 'alt'],
  'silenced-shot': ['whisper', 'silenced'], 'smg-silenced': ['whisper', 'smg', 'alt'], 'grenade-launch': ['kaboom', 'grenade'], 'cluster-pop': ['kaboom', 'cluster', 'alt'],
  'defib-jolt': ['patch', 'jolt'], 'code-blue': ['patch', 'ring', 'alt'], revolver: ['nick', 'revolver'], 'lever-rifle': ['nick', 'rifle', 'alt'],
  'arm-laser': ['unit9', 'laser'], 'arc-zap': ['unit9', 'arc', 'alt'], 'claw-swipe': ['vesper', 'claw'], 'bat-swarm': ['vesper', 'bats', 'alt'],
  'turret-shot': [null, 'turret'], 'turret-beep': [null, 'turretBeep'], 'zombie-hit': [null, 'hit'],
};
const BOOMS = ['explosion', 'overload-blast-big', 'overload-blast', 'overload-charge', 'overload-charge-loop', 'overload-scan', 'breach-beep', 'scan-pulse', 'overload-whine'];
// the new zombies' sounds (audio manifest group "mobs"): shown by their kind or boss
export const MOB_SFX = ['shield-clang', 'armour-ping', 'ignite', 'gas-hiss', 'briefcase-whoosh', 'mascot-squeak', 'mascot-rip', 'janitor-squeak', 'grate-burst',
  'boss-maitre-d', 'boss-middle-manager', 'boss-specimen', 'boss-mall-santa', 'boss-doorman', 'maitre-d-roar', 'specimen-shriek', 'santa-roar', 'doorman-roar'];
const ZOMBIES = ['zombie-groan', 'zombie-bite', 'runner-screech', 'screamer-shriek', 'bloater-pop', 'acid-sizzle', 'brute-roar', 'crawler-skitter', 'wake-sting', 'horde-loop', 'zombie-splat', 'silent-crunch'];
const CREW_SFX = { hurt: 'deuce', 'death-male': 'deuce', 'death-female': 'mags', 'robot-shutdown': 'unit9', 'roll-whoosh': 'deuce', 'shoulder-slam': 'mags', 'smoke-puff': 'whisper', 'heal-chime': 'patch', 'elbow-drop': 'nick', 'shield-hum': 'unit9', 'mist-whoosh': 'vesper', jump: 'deuce', land: 'kaboom', 'steps-shoes': 'patch', 'steps-bare': 'nick',
  'takedown-deuce': 'deuce', 'takedown-mags': 'mags', 'takedown-whisper': 'whisper', 'takedown-kaboom': 'kaboom', 'takedown-patch': 'patch', 'takedown-nick': 'nick', 'takedown-unit9': 'unit9', 'takedown-vesper': 'vesper' };
const UI_IDS = ['ui-move', 'ui-select', 'map-open', 'toast', 'radio-static', 'rescue-fanfare', 'workshop-buy', 'hero-sting', 'chain-sting'];
// the Arsenal tab: each found weapon fired by a hero at the target zombie with its sound
// (pad id -> weapon), plus its extra sounds (spin-up, rev loop, blare, pickups, empty drop)
const AR_EXTRA = { 'minigun-spin': 'mini-gun', 'chainsaw-loop': 'chainsaw', 'boombox-blare': 'boombox', 'pickup-rare': 'harpoon-gun', 'pickup-legendary': 'one-liner', 'empty-drop': 'big-iron' };
export function arsenalWeaponOf(id) {
  if (id === 'flamethrower') return 'flamethrower';
  if (id === 'rocket-launch') return 'rocket';
  if (id === 'empty-click') return 'sawed-off';
  const m = /^arsenal-(.+)$/.exec(id);
  if (!m) return null;
  return ARSENAL[m[1]] ? m[1] : AR_EXTRA[m[1]] || null;
}
const AR_LABEL = { 'arsenal-minigun-spin': 'Mini-gun spin-up', 'arsenal-chainsaw-loop': 'Chainsaw idle', 'arsenal-boombox-blare': 'Boombox groove', 'arsenal-pickup-rare': 'Rare pickup', 'arsenal-pickup-legendary': 'Legendary pickup', 'arsenal-empty-drop': 'Empty: dropped', 'empty-click': 'Empty click', flamethrower: 'Flamethrower', 'rocket-launch': 'Rocket launcher' };
const NAMES = {
  'music-title': ['Waiting by the Radio', 'Title and the Roof'], 'music-z1': ['Slow Burn', 'Zone 1: Penthouse'], 'music-z2': ['Nine to Die', 'Zone 2: Offices'],
  'music-z3': ['Cold Storage', 'Zone 3: Research Labs'], 'music-z4': ['Muzak for the Dead', 'Zone 4: Hotel and Mall'], 'music-z5': ['Final Reel', 'Zone 5: Lobby and Street Doors'],
  'sting-win': ['The Street', 'Victory sting'], 'sting-fallen': ['Tower Fallen', 'Defeat sting'],
};
const LABEL = {
  'pistol-dual': 'Dual pistols', shotgun: 'Pump shotgun', 'double-barrel': 'Double-barrel', revolver: 'Revolver', flamethrower: 'Flamethrower', 'hand-cannon': 'Twin hand cannons', 'silenced-shot': 'Silenced pistol', 'smg-silenced': 'Silenced SMG', 'grenade-launch': 'Grenade launcher', 'cluster-pop': 'Cluster launcher',
  'defib-jolt': 'Hacked defibrillator', 'code-blue': 'Code Blue', 'lever-rifle': 'Lever-action rifle', 'arm-laser': 'Arm laser', 'arc-zap': 'Arc zapper', 'claw-swipe': 'Claw swipe', 'bat-swarm': 'Bat swarm',
  'empty-click': 'Empty click', 'rocket-launch': 'Rocket launcher', 'turret-shot': 'Turret shot', 'turret-beep': 'Turret beep', 'zombie-hit': 'Bullet hits',
  explosion: 'Explosion', 'overload-blast': 'Overload crack (layer)', 'overload-blast-big': 'Overload blast', 'overload-charge': 'Overload charge', 'overload-charge-loop': 'Overload hum', 'overload-scan': 'Overload scan', 'breach-beep': 'Breach charge', 'scan-pulse': 'Scan pulse', 'overload-whine': 'Overload whine',
  'zombie-groan': 'Groan', 'zombie-bite': 'Bite', 'runner-screech': 'Runner screech', 'screamer-shriek': 'Screamer shriek', 'bloater-pop': 'Bloater pop', 'acid-sizzle': 'Acid sizzle', 'brute-roar': 'Brute roar',
  'shield-clang': 'Riot shield', 'armour-ping': 'Armoured elite', ignite: 'Burning elite', 'gas-hiss': 'Toxic elite', 'briefcase-whoosh': 'Briefcase exec',
  'mascot-squeak': 'Mascot squeak', 'mascot-rip': 'Mascot rip', 'janitor-squeak': 'Janitor slide', 'grate-burst': 'Crawler swarm',
  'boss-maitre-d': "The Maitre d'", 'boss-middle-manager': 'The Middle Manager', 'boss-specimen': 'The Specimen', 'boss-mall-santa': 'The Mall Santa', 'boss-doorman': 'The Doorman',
  'maitre-d-roar': "Maitre d' roar", 'specimen-shriek': 'Specimen shriek', 'santa-roar': 'Santa roar', 'doorman-roar': 'Doorman roar',
  'crawler-skitter': 'Crawler skitter', 'wake-sting': 'Wake up!', 'horde-loop': 'The horde', 'zombie-splat': 'Splat', 'silent-crunch': 'Takedown',
  hurt: 'Ouch', 'death-male': 'Death grunt (m)', 'death-female': 'Death grunt (f)', 'robot-shutdown': 'Robot shutdown', 'roll-whoosh': 'Roll', 'shoulder-slam': 'Shoulder slam', 'smoke-puff': 'Smoke',
  'heal-chime': 'Patch up', 'elbow-drop': 'Elbow drop', 'shield-hum': 'Overcharge', 'mist-whoosh': 'Mist dash', jump: 'Jump', land: 'Land', 'steps-shoes': 'Footsteps', 'steps-bare': 'Bare feet',
  'door-creak': 'Door creak', 'door-kick': 'Door kick', 'door-kick-shove': 'Shove', 'door-smash': 'Brute smash', 'lockdown-slam': 'Lockdown', 'vault-door': 'Vault door', 'revolving-door': 'Revolving door',
  'glass-crunch': 'Glass smash', 'uv-burn': 'Sizzle (Vesper: not for me)', 'tripwire-alarm': 'Tripwire alarm', 'vent-crawl': 'Vent crawl', 'elevator-ding': 'Elevator ding', 'elevator-hum': 'Elevator hum',
  'fuse-flip': 'Fuse box', 'switch-click': 'Switch', 'keycard-beep': 'Keycard', 'coffin-creak': 'Coffin', 'robot-powerup': 'Robot power-up', 'pickup-supplies': 'Supplies', 'pickup-medkit': 'Medkit', 'pickup-weapon': 'Weapon pickup', 'grenade-pickup': 'Grenade pickup', 'vending-buy': 'Roof vending machine',
  'takedown-deuce': 'Takedown: heel drop', 'takedown-mags': 'Takedown: wrench', 'takedown-whisper': 'Takedown: pistol-whip', 'takedown-kaboom': 'Takedown: headbutt',
  'takedown-patch': 'Takedown: defib', 'takedown-nick': 'Takedown: haymaker', 'takedown-unit9': 'Takedown: crush grip', 'takedown-vesper': 'Takedown: bite',
  'ui-move': 'Menu move', 'ui-select': 'Menu select', 'map-open': 'Map open', toast: 'Toast', 'radio-static': 'Signal lost', 'rescue-fanfare': 'Rescue', 'workshop-buy': 'Workshop buy', 'hero-sting': 'Hero shot', 'chain-sting': 'Kill chain',
};
const ICON = {
  explosion: 'explosion', 'overload-blast': 'explosion', 'overload-blast-big': 'explosion', 'overload-charge': 'radio', 'overload-charge-loop': 'radio', 'overload-scan': 'radio', 'breach-beep': 'alarm', 'scan-pulse': 'radio', 'overload-whine': 'radio',
  'acid-sizzle': 'skull', 'wake-sting': 'skull', 'horde-loop': 'skull', 'zombie-splat': 'skull', 'silent-crunch': 'skull',
  'steps-shoes': 'footsteps', 'steps-bare': 'footsteps', jump: 'footsteps', land: 'footsteps',
  'door-creak': 'door', 'door-kick': 'door', 'door-kick-shove': 'door', 'door-smash': 'door', 'lockdown-slam': 'door', 'vault-door': 'door', 'revolving-door': 'door', 'coffin-creak': 'door',
  'glass-crunch': 'footsteps', 'uv-burn': 'alarm', 'tripwire-alarm': 'alarm', 'vent-crawl': 'footsteps', 'elevator-ding': 'elevator', 'elevator-hum': 'elevator', 'fuse-flip': 'fuse', 'switch-click': 'fuse',
  'keycard-beep': 'keycard', 'robot-powerup': 'fuse', 'pickup-supplies': 'crate', 'pickup-medkit': 'medkit', 'pickup-weapon': 'gun', 'grenade-pickup': 'gun', 'vending-buy': 'coins',
  'ui-move': 'speaker', 'ui-select': 'speaker', 'map-open': 'radio', toast: 'speech', 'radio-static': 'radio', 'rescue-fanfare': 'music', 'workshop-buy': 'coins', 'hero-sting': 'music', 'chain-sting': 'speaker', 'turret-shot': 'gun', 'turret-beep': 'alarm', 'zombie-hit': 'gun', 'heal-chime': 'medkit',
};
function tabOf(e) {
  if (isRadio(e)) return 'Radio';
  if (e.kind === 'music' || e.kind === 'sting') return 'Music';
  if (e.kind === 'vo') return e.hero === 'newcomer' ? 'Newcomers' : 'Crew';
  if (GUN[e.id]) return 'Guns';
  if (arsenalWeaponOf(e.id)) return 'Arsenal';
  if (BOOMS.includes(e.id)) return 'Booms';
  if (ZOMBIES.includes(e.id) || MOB_SFX.includes(e.id)) return 'Zombies';
  if (CREW_SFX[e.id]) return 'Crew';
  if (UI_IDS.includes(e.id)) return 'UI';
  return 'Doors & Gear';
}
const MOB_SPRITE = { 'shield-clang': 'riot', 'armour-ping': 'shambler', ignite: 'shambler', 'gas-hiss': 'shambler', 'briefcase-whoosh': 'exec', 'mascot-squeak': 'mascot', 'mascot-rip': 'mascot', 'janitor-squeak': 'janitor', 'grate-burst': 'crawler-small',
  'boss-maitre-d': 'maitre-d', 'boss-middle-manager': 'middle-manager', 'boss-specimen': 'specimen', 'boss-mall-santa': 'mall-santa', 'boss-doorman': 'doorman', 'maitre-d-roar': 'maitre-d', 'specimen-shriek': 'specimen', 'santa-roar': 'mall-santa', 'doorman-roar': 'doorman' };
const ZOMBIE_SPRITE = { 'zombie-groan': 'shambler', 'zombie-bite': 'shambler', 'runner-screech': 'runner', 'screamer-shriek': 'screamer', 'bloater-pop': 'bloater', 'brute-roar': 'brute', 'crawler-skitter': 'crawler', 'wake-sting': 'shambler', 'horde-loop': 'shambler', 'zombie-splat': 'shambler', 'silent-crunch': 'shambler' };
let PADS = null;
// a newcomer's pads show them on a type their look fits, in one of its newcomer colours
const NC_TYPES = { m: ['deuce', 'kaboom'], f: ['mags', 'whisper', 'patch'] };
function newcomerSprite(pid) {
  const P = PERSONAS[pid];
  if (!P) return 'deuce';
  const same = Object.keys(PERSONAS).filter((k) => PERSONAS[k].read === P.read), i = same.indexOf(pid), types = NC_TYPES[P.read];
  return `${types[i % types.length]}~${1 + (i % 5)}`;
}
const NC_ORDER = Object.keys(PERSONAS);
const voOrder = (p) => p.tab === 'Newcomers' ? NC_ORDER.indexOf(p.id.split('-')[1]) * 10 + ['setout', 'rescued', 'overload'].indexOf(p.id.split('-').pop()) : ['deuce', 'mags', 'whisper', 'kaboom', 'patch', 'nick', 'unit9', 'vesper'].indexOf(p.hero) * 10 + ['setout', 'rescued', 'overload', 'clear', 'yelp'].indexOf(p.id.split('-').pop());
export function pads() {
  if (PADS) return PADS;
  const order = (id) => { const o = ['door-creak', 'door-kick', 'door-kick-shove', 'door-smash', 'lockdown-slam', 'vault-door', 'revolving-door', 'coffin-creak', 'elevator-ding', 'elevator-hum', 'fuse-flip', 'switch-click', 'keycard-beep', 'robot-powerup', 'vent-crawl', 'glass-crunch', 'uv-burn', 'tripwire-alarm', 'pickup-supplies', 'pickup-medkit', 'pickup-weapon', 'ui-move', 'ui-select', 'map-open', 'toast', 'radio-static', 'rescue-fanfare', 'workshop-buy', 'hero-sting', 'chain-sting', 'hurt', 'death-male', 'death-female', 'robot-shutdown', 'jump', 'land', 'steps-shoes', 'steps-bare', 'roll-whoosh', 'shoulder-slam', 'smoke-puff', 'heal-chime', 'elbow-drop', 'shield-hum', 'mist-whoosh','music-title', 'music-z1', 'music-z2', 'music-z3', 'music-z4', 'music-z5', 'sting-win', 'sting-fallen', ...Object.keys(GUN), ...BOOMS, ...ZOMBIES, ...MOB_SFX, 'takedown-deuce', 'takedown-mags', 'takedown-whisper', 'takedown-kaboom', 'takedown-patch', 'takedown-nick', 'takedown-unit9', 'takedown-vesper']; const i = o.indexOf(id); return i < 0 ? 999 : i; };
  PADS = audio.list().map((e) => {
    const ent = audio.entry(e.id);
    const tab = tabOf(e);
    let label = AR_LABEL[e.id] || (tab === 'Arsenal' ? ARSENAL[arsenalWeaponOf(e.id)]?.short : null) || LABEL[e.id] || NAMES[e.id]?.[0] || e.id.replace(/-/g, ' ');
    let hero = null, sprite = null;
    if (tab === 'Radio') { if (e.kind === 'vo') { const m = /^dj-([a-z]+)-?(.*)$/.exec(e.id); label = `${m[1]}${m[2] ? ' ' + m[2] : ''}`; label = label.charAt(0).toUpperCase() + label.slice(1); } else label = RADIO_LABEL[e.id] || label; }
    else if (e.kind === 'vo' && e.hero === 'newcomer') { const pid = e.id.split('-')[1], kind = e.id.split('-').pop(); hero = newcomerSprite(pid); label = `${PERSONAS[pid]?.name || pid}: ${{ setout: 'set out', rescued: 'rescued', overload: 'overload' }[kind] || kind}`; }
    else if (e.kind === 'vo') { hero = e.hero; const kind = e.id.split('-').pop(); label = `${HERO_INFO[hero]?.name.replace('Countess ', '') || hero}: ${{ setout: 'set out', rescued: 'rescued', overload: 'overload', yelp: 'glass!', clear: 'takedown' }[kind] || kind}`; }
    else if (GUN[e.id]) hero = GUN[e.id][0];
    else if (CREW_SFX[e.id]) hero = CREW_SFX[e.id];
    else if (ZOMBIE_SPRITE[e.id]) sprite = ZOMBIE_SPRITE[e.id];
    else if (MOB_SPRITE[e.id]) sprite = MOB_SPRITE[e.id];
    if (tab === 'Arsenal') hero = arHero(arsenalWeaponOf(e.id));
    return { id: e.id, tab, label, hero, sprite, weapon: tab === 'Arsenal' ? arsenalWeaponOf(e.id) : null, icon: tab === 'Arsenal' ? 'gun' : ICON[e.id] || (tab === 'Music' || e.kind === 'sting' ? 'music' : tab === 'Crew' || tab === 'Newcomers' || e.kind === 'vo' ? 'speech' : tab === 'Radio' ? 'radio' : 'speaker'), variants: ent.files.length, files: ent.files, line: ent.line || null, kind: e.kind, dur: ent.dur || 1 };
  });
  const arOrder = (p) => (p.tab === 'Arsenal' ? RACK_ORDER.indexOf(p.weapon) * 2 + (/^arsenal-(minigun-spin|chainsaw-loop|boombox-blare|pickup|empty)|empty-click/.test(p.id) ? 1 : 0) + (/pickup|empty/.test(p.id) ? 100 : 0) : 0);
  const radioOrder = (p) => (p.tab !== 'Radio' ? 0 : p.kind === 'vo' ? DJ_ORDER.indexOf(p.id.split('-')[1]) * 10 + (parseInt(p.id.split('-')[2], 10) || { amb: 1, van: 2, bus: 3, foot: 1, some: 3, full: 4, last: 9 }[p.id.split('-')[2]] || 0) + (/foot-first/.test(p.id) ? 1 : 0) : 500 + Object.keys(RADIO_LABEL).indexOf(p.id));
  PADS.sort((a, b) => TABS.indexOf(a.tab) - TABS.indexOf(b.tab) || radioOrder(a) - radioOrder(b) || arOrder(a) - arOrder(b) || (a.tab === 'Crew' ? (a.kind === 'vo' ? 0 : 1) - (b.kind === 'vo' ? 0 : 1) : 0) || (a.kind === 'vo' && b.kind === 'vo' ? voOrder(a) - voOrder(b) : 0) || order(a.id) - order(b.id) || a.id.localeCompare(b.id));
  return PADS;
}

// the zone mocks behind the music (loaded once, with the rest of the art)
const MOCK = {};
for (let i = 1; i <= 5; i++) { const m = new Image(); m.src = `assets/bg/soundcheck/zone${i}.png`; MOCK[`music-z${i}`] = m; }
const scIcon = (id) => { const e = A.env?.ui?.soundcheck?.[id]; return e ? im(e.file) : null; };

// ------------------------------------------------------------ the stage
// The stage is drawn at 2x: world units below are half screen pixels.
// The floor line is world y FY. Fx expects its floor at y 90, so it draws
// with oy = FY - 90.
const FY = 62, S2 = 2, TOP = 20;
const fakeFloor = { fd: { rooms: [{ glass: false, kind: 'office' }] }, roomAt: () => 0, hero: null };

class Stage {
  constructor() { this.fx = new Fx(); this.shows = []; this.shots = []; this.target = { wob: 0, hits: 0 }; this.t = 0; }
  get SW() { return Math.floor(view.W / S2); }
  get x0() { return 34; }
  get x1() { return this.SW - 74; }
  get heroX() { return this.x0 + 22; }
  get tx() { return this.x1 - 12; }
  get cx() { return Math.round((this.x0 + this.x1) / 2); }
  play(show, keep = false) { if (!keep) { this.shows = []; this.shots = []; const f = this.fx; f.corpses = []; f.doorsFlying = []; f.words = []; f.bubbles = []; f.scan = null; } show.t = 0; this.shows.push(show); show.start?.(this); }
  hitTarget(dir = 1, n = 1) { this.target.wob = Math.min(0.5, this.target.wob + 0.25); this.target.hits += n; this.fx.hit({ x: this.tx - 2, y: FY - 19 + 90 - FY - 0, dir }); }
  update(dt) {
    this.t += dt;
    this.fx.update(dt);
    // comic words stay inside the stage (a chain reaction puts shows near its right edge)
    for (const w of this.fx.words) { const hw = Math.ceil(textWidth(w.s) * (w.scale + 1) / 2); w.x = Math.max(hw + 3, Math.min(this.SW - 74 - hw, w.x)); } // clear of the radio on the right
    this.target.wob *= Math.pow(0.02, dt);
    for (const s of this.shows) { s.t += dt; s.update?.(this, s.t, dt); }
    this.shows = this.shows.filter((s) => s.t < s.dur);
    for (const b of this.shots) { b.x += b.vx * dt; b.y += (b.vy || 0) * dt; if (b.g) b.vy += b.g * dt; b.life -= dt; if (!b.done && b.x >= this.tx - 4 && b.hits !== false) { b.done = true; b.life = 0; this.hitTarget(1); b.onHit?.(this, b); } }
    this.shots = this.shots.filter((b) => b.life > 0);
  }
  // world -> fx coordinates: fx's floor is at 90
  fy(y) { return y + (90 - FY); }
  draw(showTarget) {
    const g = ctx2d();
    const off = this.fx.camOffset();
    g.save();
    const ct = LY().top; g.beginPath(); g.rect(0, ct, view.W, 148 - ct); g.clip();
    g.translate(off.x, TOP + off.y); g.scale(S2, S2);
    // stage lamp pool
    g.fillStyle = 'rgba(255,190,110,0.08)'; g.beginPath(); g.ellipse(this.cx, FY + 1, (this.x1 - this.x0) / 2 + 10, 4, 0, 0, Math.PI * 2); g.fill();
    if (showTarget) {
      const tz = item('soundcheck/target-zombie');
      if (tz?.img) { g.save(); g.translate(this.tx, FY); g.rotate(-Math.sin(this.t * 30) * this.target.wob); g.drawImage(tz.img, -12, -32); g.restore(); }
    }
    for (const s of this.shows) s.draw?.(this, s.t);
    for (const b of this.shots) b.draw ? b.draw(this, b) : (rect(b.x - 4, b.y, 5, 1, b.color || 'rgba(255,210,63,0.6)'), rect(b.x, b.y, 2, 1, PAL.white));
    this.fx.draw({ x: 0 }, FY - 90);
    for (const s of this.shows) s.drawTop?.(this, s.t);
    g.restore();
  }
}

// helpers for shows
const walkIn = (hero, from, to, t, dur = 0.35) => {
  const k = Math.min(1, t / dur);
  return { x: from + (to - from) * k, moving: k < 1 };
};
function heroAt(hero, x, t, o = {}) {
  const a = o.anim || 'idle';
  const fi = o.frame ?? (a === 'run' ? frameAt(anim(hero, 'run'), t) : 0);
  drawFrame(hero, a, fi, Math.round(x), FY + (o.dy || 0), o.face ?? 1, { variant: o.variant || 'base', rot: o.rot, pivotY: o.pivotY, alpha: o.alpha, sx: o.sx, sy: o.sy, breathe: a === 'idle' && !o.rot ? Math.floor(t * 1.6) % 2 : 0 });
}
function propAt(id, x, y = FY, o = {}) {
  const it = item(id);
  if (!it?.img) return null;
  const [ax, ay] = it.anchor || [it.size[0] / 2, it.size[1]];
  const g = ctx2d();
  if (o.alpha != null) g.globalAlpha = o.alpha;
  if (o.rot) { g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(o.rot); g.drawImage(it.img, -ax, -ay); g.restore(); }
  else g.drawImage(it.img, Math.round(x - ax + (it.offset?.[0] || 0) * 0), Math.round(y - ay));
  g.globalAlpha = 1;
  return it;
}
function bubble(st, s, x, y, t) {
  const lines = wrap(s, 120);
  const w = Math.max(...lines.map((l) => textWidth(l))) + 10, h = lines.length * 8 + 6;
  const pop = t < 0.12 ? 1 + (0.12 - t) * 3 : 1;
  const bx = Math.max(2, Math.min(st.SW - w - 70, x - w / 2)), by = y - h;
  const g = ctx2d();
  g.save(); g.translate(bx + w / 2, by + h); g.scale(pop, pop); g.translate(-(bx + w / 2), -(by + h));
  rect(bx + 1, by + 1, w, h, PAL.ink); rect(bx, by, w, h, '#fff6e0');
  rect(bx - 1, by, 1, h, PAL.ink); rect(bx + w, by, 1, h, PAL.ink); rect(bx, by - 1, w, 1, PAL.ink); rect(bx, by + h, w, 1, PAL.ink);
  const tx = Math.max(bx + 3, Math.min(bx + w - 6, x - 2));
  rect(tx, by + h, 4, 2, '#fff6e0'); rect(tx + 1, by + h + 2, 2, 2, '#fff6e0'); rect(tx + 3, by + h + 2, 1, 2, PAL.ink);
  lines.forEach((l, i) => text(l, bx + w / 2, by + 4 + i * 8, PAL.ink, 'center', null));
  g.restore();
}
const word = (st, x, y, s, c = PAL.yellow, sc = 1) => st.fx.word(x, st.fy(y), s, c, sc);
const parts = (st, x, y, n, c, sp = 60, life = 0.5, grav = 200) => { for (let k = 0; k < n; k++) st.fx.part(x, st.fy(y), cr.range(-sp, sp), cr.range(-sp * 1.4, -sp * 0.2), cr.range(life * 0.6, life), typeof c === 'function' ? c(k) : c, 1, grav); };

// ------------------------------------------------------------ shows
const PADDLE_GAP = { jolt: 46, ring: 36 }; // Patch stands this close to the dummy (short range: stay close)
function gunShow(pad) {
  const [hero, kind, mode] = GUN[pad.id];
  const T = { pistols: [0.38, 0.5, 0.62, 0.74], cannon: [0.4, 0.75], shotgun: [0.4], double: [0.4, 0.5], silenced: [0.4, 0.75], smg: [0.38, 0.45, 0.52, 0.59, 0.66, 0.73, 0.8], grenade: [0.4], cluster: [0.4], jolt: [0.55, 0.85, 1.15], ring: [0.6], revolver: [0.38, 0.55, 0.72], rifle: [0.45], laser: [0.4], arc: [0.4], claw: [0.55], bats: [0.4], flame: [0.4], rocket: [0.4], click: [0.45, 0.85], turret: [0.15, 0.3, 0.45], turretBeep: [], hit: [0.1, 0.35, 0.6] }[kind] || [0.4];
  const fired = new Set();
  const variant = mode === 'alt' ? 'alt' : mode === 'heavy' ? 'bare' : 'base';
  const heavyItem = kind === 'flame' ? 'weapons/flamethrower-held' : kind === 'rocket' || kind === 'click' ? 'weapons/rocket-launcher-held' : null;
  return {
    dur: kind === 'flame' ? 2.2 : 1.6,
    update(st, t) {
      for (let i = 0; i < T.length; i++) {
        if (fired.has(i) || t < T[i]) continue;
        fired.add(i);
        const hx = kind === 'claw' ? st.tx - 16 : kind === 'jolt' || kind === 'ring' ? st.tx - PADDLE_GAP[kind] : st.heroX;
        const hp = hero ? handPoint(hero, 'shoot', 1, hx, FY, 1, true) : null;
        const mx = hp ? hp.x + 2 : st.x0, my = hp ? hp.y : FY - 18;
        const fy = st.fy(my);
        const weaponFx = { pistols: 'pistols', cannon: 'shotgun', shotgun: 'shotgun', double: 'shotgun', silenced: 'silenced', smg: 'silenced', revolver: 'pistols', rifle: 'pistols' }[kind];
        if (weaponFx) st.fx.shot({ x: mx, y: fy, face: 1, weapon: weaponFx, shake: kind === 'cannon' || kind === 'double' || kind === 'shotgun' ? 2 : 0.5 });
        if (['pistols', 'cannon', 'silenced', 'smg', 'revolver', 'rifle'].includes(kind)) st.shots.push({ x: mx, y: my, vx: kind === 'rifle' ? 520 : 380, life: 1 });
        if (kind === 'shotgun' || kind === 'double') for (let k = 0; k < 6; k++) st.shots.push({ x: mx, y: my, vx: 300 + k * 10, vy: cr.range(-40, 40), life: 0.6, hits: k === 0 ? undefined : false });
        if (kind === 'grenade' || kind === 'cluster') st.shots.push({ x: mx, y: my, vx: (st.tx - mx) / 0.6, vy: -110, g: 330, life: 0.62, hits: false, draw: (s2, b) => { rect(b.x - 1, b.y - 1, 3, 3, '#4a5a3a'); if (Math.floor(st.t * 12) % 2) rect(b.x, b.y - 2, 1, 1, PAL.red); }, onEnd: true, cluster: kind === 'cluster' });
        if (kind === 'laser') this.beam = { t: 0.18, x: mx, y: my, c: PAL.red };
        if (kind === 'arc') this.beam = { t: 0.3, x: mx, y: my, c: PAL.cyan, arc: true };
        if (kind === 'laser' || kind === 'arc') st.hitTarget(1);
        // Patch's paddles: the floor's own jolt / Code Blue effects, from the paddles to the dummy
        if (kind === 'jolt' || kind === 'ring') {
          const pp = handPoint(hero, 'shoot', 1, hx, FY, 1), px = pp ? pp.x + 3 : hx + 8, py = st.fy(pp ? pp.y : FY - 17);
          st.fx.more({ t: kind === 'jolt' ? 'jolt' : 'codeBlue', x: px, hx, y: py, face: 1, r: 70, pts: [[st.tx, st.fy(FY - 14)]] }, fakeFloor);
          st.hitTarget(1);
        }
        if (kind === 'claw') { st.hitTarget(1, 2); word(st, st.tx, FY - 40, 'SLASH!', PAL.red, 1); }
        if (kind === 'bats') for (let k = 0; k < 6; k++) st.shots.push({ x: mx, y: my - 4 + k, vx: 150 + k * 12, vy: cr.range(-30, 30), life: 1.2, hits: k === 0 ? undefined : false, draw: (s2, b) => { const f = Math.floor((st.t + k) * 10) % 2; rect(b.x - 2, b.y - f, 2, 1, '#2a1a2a'); rect(b.x + 1, b.y - f, 2, 1, '#2a1a2a'); rect(b.x, b.y, 1, 1, PAL.red); } });
        if (kind === 'rocket') st.shots.push({ x: mx, y: my, vx: 260, life: 1, draw: (s2, b) => { rect(b.x - 4, b.y - 1, 6, 3, '#8a8f9c'); rect(b.x + 2, b.y, 2, 1, PAL.red); st.fx.puffs.push({ x: b.x - 5, y: st.fy(b.y), r: cr.range(1, 3), vx: -10, vy: -6, life: 0.6, max: 0.6, delay: 0, smoke: true, grey: true }); }, onHit: (s2) => { for (let k = 0; k < 5; k++) s2.fx.puffs.push({ x: s2.tx, y: s2.fy(FY - 16), r: cr.range(4, 9), vx: cr.range(-10, 10), vy: -10, life: 0.5, max: 0.5, delay: k * 0.03 }); s2.fx.shake(3); } });
        if (kind === 'click') word(st, mx + 8, my - 6, 'click', PAL.grey, 1);
        if (kind === 'turret') st.shots.push({ x: st.x0 + 10, y: 14, vx: 330, vy: (FY - 18 - 14) / ((st.tx - st.x0 - 10) / 330), life: 1, color: 'rgba(255,60,40,0.6)' });
        if (kind === 'hit') { st.hitTarget(1); word(st, st.tx, FY - 36, cr.pick(['THWAK', 'PAK!', 'THUD']), '#c8ff9a', 1); }
        this.lastShot = t;
      }
      if (kind === 'flame' && t > 0.4 && t < 1.8) for (let k = 0; k < 3; k++) { const hp = handPoint(hero, 'shoot', 1, st.heroX, FY, 1, true); if (hp) st.fx.puffs.push({ x: hp.x + 6, y: st.fy(hp.y), r: cr.range(2, 4), vx: cr.range(120, 170), vy: cr.range(-20, 8), life: cr.range(0.35, 0.55), max: 0.55, delay: 0 }); if (k === 0 && cr.chance(0.3)) st.hitTarget(1); }
      for (const b of st.shots) if (b.onEnd && b.life <= 0.02 && !b.boomed) { b.boomed = true; const n = b.cluster ? 3 : 1; for (let k = 0; k < n; k++) st.fx.boom({ x: st.tx - 8 + k * 8 * (b.cluster ? 1 : 0) - (b.cluster ? 8 : 0), y: st.fy(FY - 6), r: b.cluster ? 18 : 28, chain: 0, cause: 'grenade' }, fakeFloor); st.hitTarget(1, 3); }
      if (this.beam) this.beam.t -= 1 / 60;
    },
    draw(st, t) {
      if (kind === 'turret' || kind === 'turretBeep') {
        const tu = item('common/turret');
        if (tu?.img) { ctx2d().drawImage(tu.img, st.x0 + 2, 6); }
        if (kind === 'turretBeep' && Math.floor(t * 6) % 2) rect(st.x0 + 10, 12, 2, 2, PAL.red);
        if (kind === 'turretBeep') { const g = ctx2d(); g.fillStyle = 'rgba(255,60,40,0.12)'; g.beginPath(); g.moveTo(st.x0 + 12, 14); const a = Math.sin(t * 3) * 0.4 + 0.5; g.lineTo(st.x0 + 12 + 120, 14 + 120 * a); g.lineTo(st.x0 + 12 + 120, 14 + 120 * a + 20); g.fill(); }
        return;
      }
      if (!hero) { rect(st.x0, FY - 20, 2, 2, PAL.yellow); return; }
      const toX = kind === 'claw' ? st.tx - 16 : kind === 'jolt' || kind === 'ring' ? st.tx - PADDLE_GAP[kind] : st.heroX;
      const w = walkIn(hero, -12, toX, t, kind === 'claw' || kind === 'jolt' || kind === 'ring' ? 0.5 : 0.35);
      const shooting = this.lastShot != null && t - this.lastShot < 0.12;
      const a = w.moving ? 'run' : kind === 'claw' && t > 0.5 && t < 0.8 ? 'kick' : shooting || (kind === 'flame' && t > 0.4 && t < 1.8) ? 'shoot' : 'idle';
      heroAt(hero, w.x - (shooting && kind !== 'claw' ? 1 : 0), t, { anim: a, frame: a === 'shoot' ? (shooting ? 1 : 0) : a === 'kick' ? Math.min(2, Math.floor((t - 0.5) * 10)) : undefined, variant });
      if (heavyItem && !w.moving) {
        const hp = handPoint(hero, a, a === 'shoot' ? 1 : 0, w.x, FY, 1);
        const it = item(heavyItem);
        if (hp && it?.img) img(it.img, hp.x - (it.handPoint?.[0] ?? 4), hp.y - (it.handPoint?.[1] ?? 3));
      }
      if (this.beam && this.beam.t > 0) {
        const b = this.beam;
        if (b.arc) { let px = b.x, py = b.y; for (let x = b.x; x < st.tx; x += 6) { const ny = b.y + cr.range(-4, 4); for (let k = 0; k < 6; k++) rect(px + k, Math.round(py + (ny - py) * k / 6), 1, 1, k % 2 ? PAL.cyan : PAL.white); px = x + 6; py = ny; } }
        else { rect(b.x, b.y, st.tx - b.x, 1, b.c); rect(b.x, b.y - 1, st.tx - b.x, 1, 'rgba(255,80,60,0.4)'); }
      }
    },
  };
}

function boomShow(pad, chainK = 0, xAt = null) {
  const id = pad.id;
  if (/^overload-/.test(id) || id === 'scan-pulse') return overloadShow(pad, xAt);
  const take = pad._take || 0;
  return {
    dur: 2.4,
    start(st) {
      this.x = xAt ?? st.cx;
      this.obj = id === 'explosion' ? ['drum', 'roll', 'grenade', 'rocket'][take % 4] : 'charge';
    },
    update(st, t) {
      const go = id === 'explosion' ? (this.obj === 'drum' ? 0.12 : this.obj === 'roll' ? 0.5 : 0.45) : id === 'overload-blast' ? 0.15 : -1;
      if (go >= 0 && !this.blown && t >= go) {
        this.blown = true;
        const ov = id === 'overload-blast';
        st.fx.boom({ x: this.x, y: st.fy(FY - 8), r: ov ? 48 : 32, chain: chainK, cause: ov ? 'overload' : 'drum' }, fakeFloor);
        if (ov) st.fx.scan = { x: this.x, r: 0, life: 1.2 };
        if (chainK >= 2) st.fx.white = 2;
      }
      if (id === 'breach-beep' && Math.floor(t * 6) !== Math.floor((t - 1 / 60) * 6) && t < 1.2) parts(st, this.x, FY - 2, 1, PAL.red, 10, 0.2, 0);
    },
    draw(st, t) {
      if (id === 'explosion' && this.obj === 'roll') heroAt('kaboom', this.x - 80, t, t < 0.15 ? { anim: 'kick', frame: 1 } : { anim: t > 0.35 && t < 0.7 ? 'shoot' : 'idle' });
      if (id === 'explosion' && !this.blown) {
        if (this.obj === 'drum') propAt('common/fuel-drum', this.x, FY, {});
        // a kicked drum rolls in (slowing, a quarter turn every 11 px) and is shot mid-roll
        if (this.obj === 'roll') {
          const k = Math.min(1, t / 0.5), dist = 66 * (1 - (1 - k) * (1 - k)), x = this.x - 66 + dist;
          const dr = item('common/fuel-drum');
          drawDrumTurned(dr?.img, x, FY, (1 + Math.floor(dist / 11)) % 4);
        }
        if (this.obj === 'grenade') { const k = Math.min(1, t / 0.45); const x = st.x0 + (this.x - st.x0) * k, y = FY - 30 * Math.sin(k * Math.PI) - 2; rect(x - 1, y - 1, 3, 3, '#4a5a3a'); if (Math.floor(t * 14) % 2) rect(x, y - 2, 1, 1, PAL.red); }
        if (this.obj === 'rocket') { const k = Math.min(1, t / 0.45); const x = st.x0 + (this.x - st.x0) * k; rect(x - 5, FY - 12, 7, 3, '#8a8f9c'); rect(x + 2, FY - 11, 2, 1, PAL.red); rect(x - 8, FY - 11, 3, 1, PAL.orange); }
      }
      if (id === 'explosion' && this.obj === 'drum' && this.blown) propAt('common/fuel-drum', this.x, FY + 14, { alpha: 0 });
      if (id === 'breach-beep') {
        heroAt('kaboom', this.x - 14, t, { anim: t < 0.5 ? 'crouch-shoot' : 'idle' });
        rect(this.x - 3, FY - 2, 7, 2, '#3a3a3a'); rect(this.x - 1, FY - 3, 3, 1, '#5a5a5a');
        if (Math.floor(t * 6) % 2) rect(this.x, FY - 4, 1, 1, PAL.red);
        if (t > 0.3) text('BEEP', Math.min(this.x + 4, st.SW - textWidth('BEEP') - 4), FY - 14, PAL.red, 'left', PAL.ink); // inside the stage
      }
    },
  };
}

// The Overload in three beats, as in a level: the charge (brackets, crackle,
// arcs), the scan (sweep lines), the blast (the generated explosion and its wave).
function overloadShow(pad, xAt = null) {
  const id = pad.id;
  const charge = id === 'overload-charge' || id === 'overload-charge-loop' || id === 'overload-whine';
  const scan = id === 'overload-scan' || id === 'scan-pulse';
  const blast = id === 'overload-blast' || id === 'overload-blast-big';
  const big = id === 'overload-blast-big';
  return {
    dur: charge ? 2 : scan ? 1.4 : 2.8,
    start(st) { this.x = xAt ?? st.cx; if (scan) st.fx.scan = { x: this.x, r: 0, life: 1.2, speed: 220 }; },
    update(st, t) {
      if (charge || (blast && t < 0.35)) st.fx.chargeDemo = { x: this.x, y: st.fy(FY), k: charge ? Math.min(1, t / 1.5) : 1, r: big ? 96 : 64, t, life: 0.05 };
      if (blast && t >= 0.35 && !this.blown) {
        this.blown = true; st.fx.chargeDemo = null;
        st.fx.overloadBoom({ x: this.x, y: st.fy(FY - 10), r: big ? 96 : 64 }, fakeFloor, { noSlices: true });
      }
      if (charge && Math.floor(t * 12) !== Math.floor((t - 1 / 60) * 12)) { const k = Math.min(1, t / 1.5), tx = this.x + cr.range(-30, 30), ty = st.fy(FY - cr.range(10, 40)), pts = [[this.x, st.fy(FY - 14)]]; for (let i = 1; i <= 4; i++) pts.push([this.x + (tx - this.x) * i / 4 + cr.range(-3, 3), st.fy(FY - 14) + (ty - st.fy(FY - 14)) * i / 4 + cr.range(-3, 3)]); if (cr.chance(0.4 + k * 0.5)) st.fx.bolts.push({ pts, life: 0.1, max: 0.1, seed: cr.int(0, 999) }); }
    },
    draw(st, t) {
      if (!(blast && this.blown)) heroAt('deuce', this.x, t, { anim: 'idle', sx: charge || blast ? 1.06 : 1, sy: charge || blast ? 0.93 : 1 });
      if (scan) rect(this.x - 2, FY - 16, 4, 3, Math.floor(t * 10) % 2 ? PAL.cyan : '#1a4a5a');
    },
  };
}

function zombieShow(pad) {
  const id = pad.id, z = ZOMBIE_SPRITE[id] || 'shambler';
  return {
    dur: id === 'horde-loop' ? 4 : id === 'acid-sizzle' ? 1.8 : 2.2,
    start(st) { if (id === 'zombie-splat') this.dieAt = 0.05; },
    update(st, t) {
      if (id === 'bloater-pop' && t > 1 && !this.popped) { this.popped = true; st.fx.zdie({ x: st.cx, y: st.fy(FY - 14), how: 'blast', dir: 1, type: 'bloater' }, fakeFloor); for (let k = 0; k < 24; k++) st.fx.part(st.cx, st.fy(FY - 14), cr.range(-120, 120), cr.range(-160, -20), cr.range(0.6, 1.4), k % 3 ? PAL.green : '#c8ff9a', cr.chance(0.4) ? 2 : 1, 400, true, 1); word(st, st.cx, FY - 40, 'SPLORT!', PAL.green, 2); st.fx.shake(4); }
      if (id === 'zombie-splat' && !this.dead && t > 0.05) { this.dead = true; st.fx.zdie({ x: st.cx, y: st.fy(FY - 14), how: 'shot', dir: 1, type: 'shambler' }, fakeFloor); }
      if (id === 'silent-crunch' && !this.dead && t > 0.6) { this.dead = true; st.fx.zdie({ x: st.cx + 8, y: st.fy(FY - 6), how: 'finish', dir: 1, type: 'shambler' }, fakeFloor); }
      if (id === 'brute-roar' && t > 0.5 && !this.stomp) { this.stomp = true; st.fx.shake(8); parts(st, st.cx, FY - 1, 12, '#b0a898', 50, 0.6, 120); word(st, st.cx, FY - 50, 'ROAAR!', PAL.red, 2); }
      if (id === 'zombie-bite' && t > 0.45 && !this.chomp) { this.chomp = true; word(st, st.cx + 10, FY - 30, 'CHOMP!', PAL.red, 1); parts(st, st.cx + 10, FY - 18, 6, PAL.red, 50, 0.5, 300); }
      if (id === 'wake-sting' && t > 0.6 && !this.woke) { this.woke = true; parts(st, st.cx, FY - 30, 6, PAL.yellow, 40, 0.3, 0); }
      if (id === 'acid-sizzle' && Math.floor(t * 20) % 3 === 0) parts(st, st.cx + cr.range(-12, 12), FY - 1, 1, cr.chance(0.5) ? PAL.green : '#c8ff9a', 14, 0.5, -30);
    },
    draw(st, t) {
      const cx = st.cx;
      if (id === 'zombie-groan') { const x = st.x1 + 10 - Math.min(1, t / 1.2) * (st.x1 - cx + 10); drawFrame(z, t < 1.2 ? 'walk' : 'idle', frameAt(anim(z, 'walk'), t * 0.8), x, FY, -1, { rot: t > 1.2 ? Math.sin(t * 5) * 0.08 : 0 }); if (t > 0.3) text('uuurgh', x, FY - 38, '#7bd84a', 'center', PAL.ink); }
      else if (id === 'zombie-bite') { heroAt('patch', cx + 14, t, { anim: t > 0.45 && t < 0.7 ? 'kick' : 'idle', face: -1, variant: t > 0.45 && t < 0.6 && Math.floor(t * 20) % 2 ? 'white' : 'base' }); drawFrame(z, t > 0.3 && t < 0.8 ? 'attack' : 'idle', t > 0.45 ? 1 : 0, cx - 6, FY, 1); }
      else if (id === 'runner-screech') { const x = st.x0 - 20 + ((t * 160) % (st.x1 - st.x0 + 60)); drawFrame(z, 'walk', frameAt(anim(z, 'walk'), t * 2.2), x, FY, 1); }
      else if (id === 'screamer-shriek') { drawFrame(z, t > 0.2 && t < 1.6 ? 'attack' : 'idle', Math.floor(t * 8) % 2, cx, FY, 1); if (t > 0.2 && t < 1.8) for (let k = 0; k < 3; k++) { const r = ((t - 0.2) * 50 + k * 14) % 42; ring(cx + 4, FY - 24, r, k % 2 ? PAL.yellow : 'rgba(255,210,63,0.4)', 1, 1); } }
      else if (id === 'bloater-pop') { if (!this.popped) drawFrame(z, 'walk', frameAt(anim(z, 'walk'), t), st.x1 - (st.x1 - cx) * Math.min(1, t / 0.9), FY, -1, { variant: t > 0.85 && Math.floor(t * 20) % 2 ? 'white' : 'base', sx: 1 + Math.max(0, t - 0.8) * 0.5, sy: 1 + Math.max(0, t - 0.8) * 0.3 }); }
      else if (id === 'acid-sizzle') { const g = ctx2d(); g.fillStyle = 'rgba(123,216,74,0.55)'; g.beginPath(); g.ellipse(cx, FY, 18, 2, 0, 0, Math.PI * 2); g.fill(); rect(cx - 10, FY - 1, 20, 1, '#c8ff9a'); }
      else if (id === 'brute-roar') { drawFrame(z, t < 0.4 ? 'walk' : 'attack', t < 0.4 ? frameAt(anim(z, 'walk'), t) : (Math.floor(t * 6) % 2), st.x1 - (st.x1 - cx) * Math.min(1, t / 0.4), FY, -1); }
      else if (id === 'crawler-skitter') { const x = st.x1 + 10 - ((t * 70) % (st.x1 - st.x0 + 30)); drawFrame(z, 'walk', frameAt(anim(z, 'walk'), t * 2), x, FY, -1); }
      else if (id === 'wake-sting') {
        if (t < 0.6) { drawFrame(z, 'idle', 0, cx, FY, -1, { sy: 0.78, rot: 0.22, sx: 1.05 }); const zt = (t * 1.5) % 1; text('z', cx + 5 + zt * 5, FY - 22 - zt * 8, '#c8d8ff'); text('Z', cx + 10, FY - 30, '#c8d8ff'); }
        else { drawFrame(z, 'idle', 0, cx, FY - (t < 0.75 ? 3 : 0), -1); text('!', cx, FY - 44, PAL.yellow, 'center', PAL.red, 3); }
      }
      else if (id === 'horde-loop') { for (let k = 0; k < 9; k++) { const kind = k % 4 === 1 ? 'runner' : k % 5 === 3 ? 'bloater' : 'shambler'; const x = st.x1 + 20 + k * 16 - t * 38; if (x < st.x0 - 30 || x > st.x1 + 40) continue; drawFrame(kind, 'walk', frameAt(anim(kind, 'walk'), t * 0.8 + k * 0.3), x, FY + (k % 2), -1, { variant: k % 3 === 0 ? `party${k % 4}` : 'base' }); } }
      else if (id === 'silent-crunch') { if (!this.dead) drawFrame(z, 'idle', 0, cx + 8, FY, 1, { sy: 0.78, rot: 0.22, sx: 1.05 }); heroAt('whisper', cx - 14 + Math.min(1, t / 0.5) * 10, t, { anim: t > 0.5 && t < 0.8 ? 'kick' : t < 0.5 ? 'run' : 'idle', frame: t > 0.5 && t < 0.8 ? 2 : undefined }); }
    },
  };
}

// the new zombies' pads: each kind, elite and boss doing the thing its sound is for
function mobShow(pad) {
  const id = pad.id, z = MOB_SPRITE[id];
  const boss = /^boss-/.test(id), roar = /-roar$|-shriek$/.test(id);
  const elite = { 'armour-ping': 'armoured', ignite: 'burning', 'gas-hiss': 'toxic' }[id];
  const B = BOSSES[z];
  return {
    dur: boss ? 2.6 : roar ? 2.2 : id === 'mascot-rip' || id === 'grate-burst' ? 2.4 : 2,
    update(st, t) {
      const cx = st.cx;
      if ((id === 'shield-clang' || id === 'armour-ping') && Math.floor(t * 6) !== Math.floor((t - 1 / 60) * 6) && t > 0.3 && t < 1.6) { parts(st, cx - 8, FY - 16, 3, (k) => (k % 2 ? PAL.white : PAL.yellow), 50, 0.25, 200); st.shots.push({ x: st.heroX + 10, y: FY - 17, vx: 300, life: Math.max(0.02, (st.cx - 10 - st.heroX) / 300), hits: false }); }
      if (id === 'ignite' && t > 1.2 && !this.burst) { this.burst = true; this.dead = true; mobFx(st.fx, { t: 'fireBurst', x: cx, y: st.fy(FY - 14) }, fakeFloor); }
      if (id === 'gas-hiss' && t > 0.5 && !this.dead) { this.dead = true; st.fx.zdie({ x: cx, y: st.fy(FY), how: 'shot', dir: 1, type: 'shambler' }, fakeFloor); mobFx(st.fx, { t: 'gasCloud', x: cx, y: st.fy(FY - 10) }, fakeFloor); }
      if (id === 'mascot-rip' && t > 0.9 && !this.rip) { this.rip = true; mobFx(st.fx, { t: 'mascotRip', x: cx, y: st.fy(FY) }, fakeFloor); }
      if (id === 'grate-burst' && t > 0.4 && !this.burst) { this.burst = true; mobFx(st.fx, { t: 'grateBurst', x: cx, y: st.fy(8) }, fakeFloor); }
      if (id === 'janitor-squeak' && Math.floor(t * 20) % 2 === 0 && t > 0.3 && t < 1.2) parts(st, st.x1 - (t - 0.3) * 110, FY - 1, 1, '#9ae8ff', 10, 0.3, 0);
      if (boss && t > 0.25 && !this.slam) { this.slam = true; st.fx.shake(5); }
    },
    draw(st, t) {
      const cx = st.cx;
      if (id === 'shield-clang') { heroAt('deuce', st.heroX, t, { anim: t > 0.3 && t < 1.6 ? 'shoot' : 'idle' }); drawFrame('riot', 'walk', frameAt(anim('riot', 'walk'), t * 0.5), cx, FY, -1); }
      else if (elite) {
        if (elite === 'armoured') heroAt('deuce', st.heroX, t, { anim: t > 0.3 && t < 1.6 ? 'shoot' : 'idle' });
        if (!this.dead) { drawFrame('shambler', 'walk', frameAt(anim('shambler', 'walk'), t * 0.6), cx, FY, -1, { variant: elite === 'burning' ? 'base' : `e:${elite}` }); mobOverlay({ elite, x: cx, face: -1, type: 'shambler', h: 24 }, cx, FY, t); }
      }
      else if (id === 'briefcase-whoosh') {
        drawFrame('exec', 'attack', t > 0.35 ? 1 : 0, st.x1 - 6, FY, -1);
        if (t > 0.35) { const k = Math.min(1, (t - 0.35) / 0.8), x = st.x1 - 14 - k * (st.x1 - st.heroX - 30), y = FY - 23 - Math.sin(k * Math.PI) * 26 + k * 12; rect(x - 3, y - 2, 6, 5, '#5a3a20'); rect(x - 3, y - 2, 6, 1, '#8a5a30'); rect(x - 1, y - 3, 2, 1, '#c8a060'); }
        heroAt('mags', st.heroX, t, { anim: t > 1.1 && t < 1.4 ? 'kick' : 'idle' });
      }
      else if (id === 'mascot-squeak') { drawFrame('mascot', 'wobble', frameAt(anim('mascot', 'wobble'), t), cx, FY, -1); if (Math.floor(t * 3) % 2) text('SQUEAK', cx, FY - 46, '#b48aff', 'center', PAL.ink); }
      else if (id === 'mascot-rip') { if (t < 0.9) drawFrame('mascot', 'wobble', frameAt(anim('mascot', 'wobble'), t), cx, FY, -1); else { drawFrame('mascot', 'collapse', Math.min(2, Math.floor((t - 0.9) * 6)), cx, FY, -1); if (t > 1.2) drawFrame('shambler', 'walk', frameAt(anim('shambler', 'walk'), t), cx - (t - 1.2) * 30, FY, -1); } }
      else if (id === 'janitor-squeak') { const k = Math.min(1, Math.max(0, (t - 0.3) / 0.9)); rect(st.x1 - k * 100, FY - 1, k * 100, 1, '#6fd3e0'); drawFrame('janitor', t < 0.3 ? 'slide' : 'slide', t < 0.3 ? 0 : 1, st.x1 - k * 100, FY, -1); }
      else if (id === 'grate-burst') { rect(cx - 7, 6, 14, 3, '#3a3e44'); for (let k = 0; k < 5; k++) { if (t < 0.4) break; const tt = t - 0.4, x = cx + (k - 2) * 9 + tt * (k - 2) * 20, y = Math.min(FY, 10 + tt * tt * 300); drawFrame('crawler-small', y >= FY ? 'walk' : 'idle', frameAt(anim('crawler-small', 'walk'), t * 2 + k), x, y, k % 2 ? 1 : -1); } }
      else if (z === 'specimen') { const def = charDef('specimen'), an = def?.animations[roar && t > 0.4 && t < 1 ? 'burst' : 'idle'], sh = def && im(`sprites/${def.sheet}`); if (sh) { const [fx, fy, fw, fh] = an.frames[Math.floor(t * 4) % an.frames.length]; ctx2d().drawImage(sh, fx, fy, fw, fh, cx - 32, 0, fw, fh); } }
      else if (z) {
        const def = charDef(z), an = def?.animations || {};
        const act = roar ? (an.charge ? 'charge' : an.summon ? 'summon' : an.shout ? 'shout' : an.attack ? 'attack' : 'idle') : an.idle ? 'idle' : 'walk';
        drawFrame(z, act, Math.floor(t * 4) % (an[act]?.frames.length || 1), cx, FY, -1);
        if (z === 'middle-manager') propAt('zone2/desk-fortress', cx - 26, FY);
      }
    },
    drawTop(st, t) {
      if (boss && B && t > 0.25) {
        // a small name card in the corner, clear of the boss and the radio
        const s = B.name, w = textWidth(s, 1, true), x = st.x0 - 30, k = Math.min(1, (t - 0.25) / 0.12);
        rect(x - 4 - (1 - k) * 60, 3, w + 8, 12, B.color); rect(x - 4 - (1 - k) * 60, 3, w + 8, 1, B.accent);
        text(s, x - (1 - k) * 60, 6, PAL.white, 'left', PAL.ink, 1, true);
      }
      if (roar && t > 0.3 && t < 1.4) text(id === 'specimen-shriek' ? 'SKREEEE!' : id === 'santa-roar' ? 'HO HO HRRAGH!' : 'ROAAAR!', st.cx, z === 'specimen' ? 66 : 8, PAL.red, 'center', PAL.ink, 2, true);
    },
  };
}

function crewShow(pad) {
  const id = pad.id, hero = pad.hero;
  if (pad.kind === 'vo') {
    const yelp = id === 'nick-yelp';
    return {
      dur: Math.max(2.2, pad.dur + 0.8),
      draw(st, t) {
        if (yelp) { const hop = Math.abs(Math.sin(t * 9)) * 6; heroAt('nick', st.cx + Math.sin(t * 4) * 6, t, { anim: 'idle', dy: -hop, rot: Math.sin(t * 9) * 0.12, face: Math.sin(t * 4) > 0 ? 1 : -1 }); if (Math.floor(t * 9) % 3 === 0) rect(st.cx - 6 + (Math.floor(t * 30) % 12), FY - 3, 1, 1, PAL.cyan); }
        else heroAt(hero, st.cx + 10, t, { anim: t % 1.4 < 0.4 ? 'shoot' : 'idle', dy: t % 1.4 < 0.4 ? -Math.round(Math.sin((t % 1.4) / 0.4 * Math.PI) * 4) : 0, face: -1 });
      },
      drawTop(st, t) {
        // the portrait slides in from the left, the line pops in a comic bubble
        const pi = portrait(hero);
        const k = Math.min(1, t / 0.25), px = -40 + k * 44;
        if (pi) { rect(px - 1, 3, 34, 34, PAL.ink); ctx2d().drawImage(pi, 0, 0, 64, 64, px, 4, 32, 32); frame(px - 1, 3, 34, 34, PAL.orange); }
        if (t > 0.15) bubble(st, pad.line ? `${pad.line}` : '...', st.cx + 14, FY - 34, t - 0.15);
      },
    };
  }
  if (id.startsWith('takedown-')) return takedownShow(hero);
  return {
    dur: 1.8,
    start(st) {
      if (id === 'smoke-puff') st.fx.consume([{ t: 'smoke', x: st.cx, y: st.fy(FY - 12) }], fakeFloor);
      if (id === 'heal-chime') for (let k = 0; k < 6; k++) st.fx.texts.push({ x: st.cx + cr.range(-10, 10), y: st.fy(FY - 20 - k * 3), s: '+', c: PAL.green, life: 1 + k * 0.1, max: 1.5 });
      if (id === 'hurt') { st.fx.consume([{ t: 'hurt', x: st.cx, y: st.fy(FY - 14) }], fakeFloor); }
      if (id === 'death-male' || id === 'death-female') parts(st, st.cx, FY - 12, 10, (k) => (k % 3 ? PAL.red : '#5a1010'), 70, 0.8, 400);
    },
    update(st, t) {
      if (id === 'robot-shutdown' && Math.floor(t * 12) % 2 && t < 1) parts(st, st.cx, FY - 16, 1, cr.chance(0.5) ? PAL.yellow : PAL.white, 50, 0.3, 200);
      if (id === 'elbow-drop' && t > 0.55 && !this.slam) { this.slam = true; st.fx.shake(6); parts(st, st.cx + 10, FY - 1, 14, '#b0a898', 60, 0.6, 120); word(st, st.cx + 10, FY - 42, 'WHUMP!', PAL.yellow, 1); }
      if (id === 'land' && t > 0.35 && !this.landed) { this.landed = true; parts(st, st.cx, FY - 1, 8, '#b0a898', 40, 0.4, 100); }
      if (id === 'shoulder-slam' && t > 0.3 && !this.hit) { this.hit = true; st.fx.shake(3); word(st, st.cx + 26, FY - 36, 'BAM!', PAL.white, 1); }
      if ((id === 'steps-shoes' || id === 'steps-bare') && Math.floor(t * 6) !== Math.floor((t - 1 / 60) * 6)) parts(st, st.x0 + t * 80, FY - 1, 2, '#b0a898', 15, 0.3, 50);
    },
    draw(st, t) {
      const cx = st.cx;
      switch (id) {
        case 'hurt': heroAt(hero, cx, t, { anim: 'idle', variant: t < 0.6 && Math.floor(t * 20) % 2 ? 'white' : 'base', rot: t < 0.3 ? -0.15 : 0 }); break;
        case 'death-male': case 'death-female': case 'robot-shutdown': { const k = Math.min(1, t / 0.4); heroAt(hero, cx, t, { anim: 'kick', frame: 2, rot: -(Math.PI / 2) * k * k, variant: t < 0.1 ? 'white' : 'base' }); if (id === 'robot-shutdown' && t < 1.2) rect(cx + 2, FY - 22 + Math.round(k * 16), 2, 1, Math.floor(t * 8) % 2 ? PAL.red : '#401010'); break; }
        case 'roll-whoosh': heroAt(hero, st.x0 + Math.min(1, t / 0.8) * (st.x1 - st.x0 - 20), t, { anim: 'special', frame: Math.floor(t * 8) % 2, rot: t < 0.8 ? t * 18 : 0, pivotY: 10 }); break;
        case 'shoulder-slam': heroAt(hero, st.x0 + Math.min(1, t / 0.3) * (cx - st.x0 + 10), t, { anim: 'special', frame: t < 0.1 ? 0 : 1, rot: 0.15 }); drawFrame('shambler', 'idle', 0, cx + 26 + Math.max(0, t - 0.3) * 40, FY, -1, { rot: t > 0.3 ? -0.3 : 0 }); break;
        case 'smoke-puff': heroAt(hero, cx, t, { anim: 'special', frame: 0, alpha: t > 0.4 ? 0.3 : 1 }); break;
        case 'heal-chime': heroAt(hero, cx, t, { anim: 'special', frame: Math.floor(t * 4) % 2 }); if (Math.floor(t * 6) % 2) ring(cx, FY - 14, 14, PAL.green, 1, 1); break;
        case 'elbow-drop': { const k = Math.min(1, t / 0.55); heroAt(hero, cx - 10 + k * 20, t, { anim: k < 1 ? 'special' : 'idle', frame: 0, dy: -Math.sin(k * Math.PI) * 22 }); for (let i = 0; i < 2; i++) drawFrame('shambler', 'idle', 0, cx + 24 + i * 10, FY, -1, { rot: t > 0.55 ? Math.sin(t * 14 + i) * 0.12 : 0 }); if (t > 0.55) for (let i = 0; i < 3; i++) { const a = t * 8 + i * 2; rect(cx + 28 + Math.cos(a) * 7, FY - 30 + Math.sin(a) * 2, 1, 1, PAL.yellow); } break; }
        case 'shield-hum': heroAt(hero, cx, t, { anim: 'special', frame: Math.floor(t * 6) % 2 }); ring(cx, FY - 14, 16 + Math.round(Math.sin(t * 12)), Math.floor(t * 10) % 2 ? PAL.cyan : 'rgba(111,211,224,0.5)', 1, 2); break;
        case 'mist-whoosh': { const k = Math.min(1, t / 0.9); propAt('common/door', cx, FY); heroAt(hero, st.x0 + k * (st.x1 - st.x0 - 10), t, { anim: 'special', frame: 0, alpha: k > 0.15 && k < 0.85 ? 0.25 : 1 }); if (k > 0.1 && k < 0.9) for (let i = 0; i < 3; i++) rect(st.x0 + k * (st.x1 - st.x0 - 10) - i * 5, FY - 12 + i * 3, 4, 1, 'rgba(200,180,220,0.5)'); break; }
        case 'jump': { const k = (t % 0.9) / 0.6; heroAt(hero, cx, t, { anim: k < 1 ? 'run' : 'idle', frame: 3, dy: k < 1 ? -Math.sin(k * Math.PI) * 26 : 0, sy: k < 0.2 ? 1.1 : 1 }); break; } // run frame 3: airborne
        case 'land': { const k = Math.min(1, t / 0.35); heroAt(hero, cx, t, { anim: k < 1 ? 'run' : 'idle', frame: 3, dy: -(1 - k) * 60, sx: k >= 1 && t < 0.5 ? 1.2 : 1, sy: k >= 1 && t < 0.5 ? 0.8 : 1 }); break; }
        case 'steps-shoes': case 'steps-bare': heroAt(hero, st.x0 + t * 80, t, { anim: 'run' }); break;
        default: heroAt(hero || 'deuce', cx, t, {});
      }
    },
  };
}

// A hero's signature takedown: in on a sleeper, their own frames, their extras.
function takedownShow(hero) {
  const AT = 0.5, HIT = AT + 0.16;
  return {
    dur: 1.9,
    update(st, t) {
      const zx = st.cx + 10;
      if (t >= AT && !this.go) { this.go = true; st.fx.consume([{ t: 'takedownStart', x: st.cx - 2, y: st.fy(FY), face: 1, hero, zx, zy: st.fy(FY) }], fakeFloor); }
      if (t >= HIT && !this.dead) {
        this.dead = true;
        st.fx.consume([{ t: 'stomp', x: zx - 2, y: st.fy(FY), face: 1, hero }], fakeFloor);
        st.fx.zdie({ x: zx, y: st.fy(FY - 6), how: 'finish', dir: 1, type: 'shambler' }, fakeFloor);
        if (hero === 'vesper') st.fx.consume([{ t: 'heal', x: st.cx - 2, y: st.fy(FY - 20), halves: 1, drain: true, fromX: zx, fromY: st.fy(FY - 12) }], fakeFloor);
      }
    },
    draw(st, t) {
      const cx = st.cx, zx = cx + 10;
      if (!this.dead) { drawFrame('shambler', 'idle', 0, zx, FY, 1, { sy: 0.78, rot: 0.22, sx: 1.05 }); if (t < AT) { const zt = (t * 1.5) % 1; text('z', zx + 5 + zt * 5, FY - 22 - zt * 8, '#c8d8ff'); } }
      const has = !!anim(hero, 'takedown');
      if (t < AT) heroAt(hero, st.x0 + 6 + (cx - 2 - st.x0 - 6) * Math.min(1, t / AT), t, { anim: 'run' });
      else if (t < AT + 0.4 && has) { const f = Math.min(2, Math.floor((t - AT) / 0.4 * 3)); heroAt(hero, cx - 2, t, { anim: 'takedown', frame: f, dy: hero === 'deuce' ? [-7, -4, 0][f] : 0 }); }
      else heroAt(hero, cx - 2, t, { anim: t < AT + 0.4 ? 'kick' : 'idle', frame: t < AT + 0.4 ? 2 : undefined });
    },
  };
}

function gearShow(pad) {
  const id = pad.id;
  return {
    dur: 2.2,
    start(st) {
      if (id === 'door-kick' || id === 'door-smash') this.kickAt = id === 'door-smash' ? 0.45 : 0.25;
      if (id === 'fuse-flip') { st.fx.consume([{ t: 'fuseFlip', x: st.cx }], fakeFloor); }
      if (id === 'pickup-supplies') st.fx.texts.push({ x: st.cx, y: st.fy(FY - 24), s: '+5 supplies', c: PAL.green, life: 1.4, max: 1.4 });
      if (id === 'pickup-medkit') st.fx.texts.push({ x: st.cx, y: st.fy(FY - 24), s: '+1 heart', c: PAL.green, life: 1.4, max: 1.4 });
      if (id === 'pickup-weapon') st.fx.texts.push({ x: st.cx, y: st.fy(FY - 44), s: 'Flamethrower!', c: PAL.yellow, life: 1.4, max: 1.4 });
      if (id === 'lockdown-slam') this.slamAt = 0.25;
    },
    update(st, t) {
      if (this.kickAt != null && t >= this.kickAt && !this.kicked) { this.kicked = true; st.fx.doorKick({ x: st.cx + 12, dir: 1, blast: id === 'door-smash' }); if (id === 'door-smash') { word(st, st.cx + 12, FY - 44, 'KRASH!', PAL.yellow, 2); st.fx.shake(6); } }
      if (this.slamAt != null && t >= this.slamAt && !this.slammed) { this.slammed = true; st.fx.shake(6); parts(st, st.cx, FY - 1, 12, '#b0a898', 50, 0.5, 100); word(st, st.cx, FY - 50, 'KA-CHUNK', PAL.white, 1); }
      if (id === 'door-kick-shove' && t > 0.25 && !this.shoved) { this.shoved = true; parts(st, st.cx + 6, FY - 14, 4, '#b0a898', 30, 0.3, 60); st.fx.shake(1.5, 0); }
      if (id === 'glass-crunch' && t > 0.4 && !this.crunch) { this.crunch = true; parts(st, st.cx, FY - 2, 10, (k) => (k % 2 ? PAL.cyan : PAL.white), 40, 0.4, 300); }
      if (id === 'uv-burn' && Math.floor(t * 15) % 2) parts(st, st.cx + cr.range(-4, 4), FY - 26, 1, '#a0a0b0', 12, 0.6, -40);
      if (id === 'robot-powerup' && t > 0.6 && !this.on) { this.on = true; parts(st, st.cx, FY - 30, 14, (k) => (k % 2 ? PAL.cyan : PAL.white), 70, 0.5, 200); }
      if (id === 'keycard-beep' && t > 0.5 && !this.beep) { this.beep = true; word(st, st.cx + 14, FY - 40, 'BEEP', PAL.green, 1); }
    },
    draw(st, t) {
      const cx = st.cx, g = ctx2d();
      switch (id) {
        case 'door-creak': { const open = t > 0.3; propAt(open ? 'common/door-ajar' : 'common/door', cx, FY + (open ? 1 : 0)); if (open) { g.fillStyle = `rgba(255,226,160,${Math.min(0.3, (t - 0.3) * 0.4).toFixed(2)})`; g.beginPath(); g.moveTo(cx + 10, FY - 36); g.lineTo(cx + 60, FY); g.lineTo(cx + 10, FY); g.fill(); } heroAt('whisper', cx - 18, t, { anim: 'idle' }); break; }
        case 'door-kick': if (!this.kicked) propAt('common/door', cx + 12, FY); heroAt('mags', cx - 6, t, { anim: t > 0.1 && t < 0.5 ? 'kick' : 'idle', frame: t < 0.2 ? 0 : t < 0.3 ? 1 : 2 }); break;
        case 'door-smash': if (!this.kicked) propAt('common/door', cx + 12, FY); drawFrame('brute', t > 0.3 && t < 0.8 ? 'attack' : 'walk', t > 0.45 ? 1 : frameAt(anim('brute', 'walk'), t), cx - 10 + Math.min(1, t / 0.3) * 6, FY, 1); break;
        case 'door-kick-shove': heroAt('deuce', cx - 14, t, { anim: t > 0.1 && t < 0.45 ? 'kick' : 'idle', frame: t < 0.2 ? 1 : 2 }); drawFrame('shambler', 'idle', 0, cx + 4 + Math.min(1, Math.max(0, t - 0.25) * 4) * 22, FY, -1, { rot: t > 0.25 && t < 0.8 ? -0.25 : 0 }); break;
        case 'lockdown-slam': propAt(t < this.slamAt ? 'common/lockdown-door-open' : 'common/lockdown-door', cx, FY); if (Math.floor(t * 4) % 2) rect(cx - 22, FY - 46, 3, 3, PAL.red); break;
        case 'vault-door': propAt(t < 0.5 ? 'common/vault-door' : 'common/vault-door-open', cx, FY); if (t > 0.5) { g.fillStyle = 'rgba(255,210,63,0.12)'; g.fillRect(cx - 20, FY - 44, 40, 44); } break;
        case 'revolving-door': { const it = item('zone5/revolving-door'); if (it?.img) { g.drawImage(it.img, Math.round(cx - it.size[0] / 2), FY - it.size[1]); const k = (t * 1.5) % 1; rect(cx - it.size[0] / 2 + 4 + k * (it.size[0] - 8), FY - it.size[1] + 6, 1, it.size[1] - 10, 'rgba(255,255,255,0.5)'); } heroAt('deuce', st.x0 + t * 70, t, { anim: 'run' }); break; }
        case 'glass-crunch': propAt('common/broken-glass', cx, FY); heroAt('deuce', cx - 30 + Math.min(1, t / 0.4) * 30, t, { anim: t < 0.4 ? 'run' : 'idle' }); break;
        case 'uv-burn': { propAt('common/snack', cx + 14, FY); heroAt('vesper', cx - 6, t, { anim: 'idle', rot: Math.sin(t * 20) * 0.04 }); if (t > 0.2 && t < 1.2) text('BLEH', cx - 6, FY - 40, PAL.violet, 'center', PAL.ink); break; } // issue #19: the UV lamps are gone; the sizzle is Vesper turning down a snack
        case 'tripwire-alarm': { propAt('common/laser-emitter', st.x0 + 4, FY - 10); propAt('common/laser-emitter', st.x1 - 4, FY - 10); rect(st.x0 + 8, FY - 10, st.x1 - st.x0 - 16, 1, Math.floor(t * 8) % 2 ? PAL.red : '#ff8080'); if (Math.floor(t * 4) % 2) { g.fillStyle = 'rgba(255,40,40,0.15)'; g.fillRect(st.x0 - 40, -20, st.x1 - st.x0 + 80, 100); } const al = scIcon('alarm'); if (al) g.drawImage(al, cx - 8, 6 + (Math.floor(t * 12) % 2)); heroAt('deuce', cx - 20 + t * 14, t, { anim: 'run' }); break; }
        case 'vent-crawl': { rect(st.x0, FY - 40, st.x1 - st.x0, 16, '#2a2e38'); frame(st.x0, FY - 40, st.x1 - st.x0, 16, '#5a606e'); for (let x = st.x0 + 6; x < st.x1; x += 12) rect(x, FY - 39, 1, 14, '#3a3e48'); g.save(); g.beginPath(); g.rect(st.x0 + 1, FY - 39, st.x1 - st.x0 - 2, 14); g.clip(); drawFrame('deuce', 'crawl', frameAt(anim('deuce', 'crawl'), t), st.x0 + t * 50, FY - 25, 1); g.restore(); propAt('common/vent-grate', st.x1 - 20, FY - 24); break; }
        case 'elevator-ding': case 'elevator-hum': { const ed = tile(0, 'elevator-door'); if (ed?.img) g.drawImage(ed.img, cx - Math.round(ed.img.width / 2), FY - ed.img.height); rect(cx - 8, 2, 16, 8, '#08140e'); text(id === 'elevator-hum' ? String(1 + Math.floor(t * 6)) : 'ROOF', cx, 4, PAL.orange, 'center', null); if (id === 'elevator-ding' && t < 0.6) rect(cx + 10, 4, 2, 2, PAL.yellow); if (id === 'elevator-hum') text(Math.floor(t * 4) % 2 ? 'v' : '', cx + 12, 3, PAL.green, 'left', null); break; }
        case 'fuse-flip': propAt(t < 0.15 ? 'common/fuse-box' : 'common/fuse-box-on', cx, FY - 22); heroAt('kaboom', cx - 18, t, { anim: t < 0.3 ? 'kick' : 'idle', frame: 1, dy: t > 0.3 && t < 0.9 ? -Math.round(Math.sin((t - 0.3) / 0.6 * Math.PI) * 4) : 0 }); break;
        case 'switch-click': { const on = t > 0.3; propAt('common/wall-switch', cx, FY - 22); if (on) { g.fillStyle = 'rgba(255,226,160,0.15)'; g.fillRect(st.x0 - 30, -20, st.x1 - st.x0 + 60, 100); } rect(cx - 1, FY - 23 + (on ? -1 : 1), 2, 2, on ? PAL.green : PAL.red); heroAt('patch', cx - 14, t, {}); break; }
        case 'keycard-beep': { rect(cx + 10, FY - 30, 8, 12, '#3a3e48'); frame(cx + 10, FY - 30, 8, 12, '#6a707a'); rect(cx + 13, FY - 28, 2, 2, t > 0.5 ? PAL.green : PAL.red); const k = Math.min(1, t / 0.5); propAt('common/keycard', cx - 10 + k * 20, FY - 22); heroAt('whisper', cx - 18, t, {}); break; }
        case 'coffin-creak': propAt(t < 0.6 ? 'zone4/coffin' : 'zone4/coffin-open', cx, FY); if (t > 0.6) heroAt('vesper', cx + 2, t, { anim: 'idle', dy: -Math.min(6, (t - 0.6) * 20), alpha: Math.min(1, (t - 0.6) * 2) }); break;
        case 'robot-powerup': propAt(this.on ? 'zone3/charging-bay-powered' : 'zone3/charging-bay', cx, FY); heroAt('unit9', cx, t, { anim: 'idle', variant: this.on ? 'base' : 'dark' }); break;
        case 'pickup-supplies': propAt(t < 0.3 ? 'common/crate' : 'common/crate-broken', cx, FY); heroAt('mags', cx - 18, t, { anim: t < 0.3 ? 'kick' : 'idle', frame: 2 }); break;
        case 'pickup-medkit': if (t < 0.4) propAt('common/medkit', cx, FY - Math.abs(Math.sin(t * 8)) * 3); heroAt('patch', cx - 18 + Math.min(1, t / 0.4) * 16, t, { anim: t < 0.4 ? 'run' : 'idle' }); break;
        case 'pickup-weapon': propAt(t < 0.3 ? 'common/gun-locker' : 'common/gun-locker-open', cx + 10, FY); if (t > 0.3) propAt('weapons/flamethrower-pickup', cx + 10, FY - 18 - Math.min(10, (t - 0.3) * 20)); heroAt('deuce', cx - 14, t, {}); break;
        default: heroAt('deuce', cx, t, {});
      }
    },
  };
}

function uiShow(pad) {
  const id = pad.id;
  return {
    dur: 1.8,
    draw(st, t) {
      const cx = st.cx;
      const pulse = 1 + Math.max(0, 0.4 - t) * 0.6;
      const g = ctx2d();
      if (id === 'ui-move' || id === 'ui-select') {
        for (let i = 0; i < 3; i++) { const f = id === 'ui-move' ? i === Math.min(2, Math.floor(t * 3)) : i === 1; drawButton(cx - 30, 8 + i * 15, 60, 12, f, id === 'ui-select' && f && t < 0.3); text(['Resume', 'Map', 'Settings'][i], cx, 11 + i * 15, f ? PAL.yellow : PAL.white, 'center', PAL.ink); }
      } else if (id === 'map-open') {
        const k = Math.min(1, t / 0.3);
        drawPanel(cx - 50, 6, 100, 50 * k + 2);
        if (k >= 1) for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) rect(cx - 44 + c * 11, 14 + r * 10, 10, 7, (r * 8 + c) % 5 ? '#3a4a6a' : PAL.yellow);
      } else if (id === 'toast') {
        const w = textWidth('Black box signal: strong') + 10;
        g.save(); g.translate(cx, 20); g.scale(pulse, pulse);
        rect(-w / 2, -6, w, 12, 'rgba(10,13,22,0.92)'); rect(-w / 2, -6, 2, 12, PAL.cyan); text('Black box signal: strong', 0, -2, PAL.cyan, 'center', null);
        g.restore();
      } else if (id === 'radio-static') {
        text('SIGNAL LOST', cx, 14, Math.floor(t * 3) % 2 ? PAL.red : '#7a2020', 'center', PAL.ink, 1);
        for (let i = 0; i < 80; i++) rect(cx - 40 + cr.int(0, 79), 24 + cr.int(0, 30), cr.int(1, 3), 1, cr.chance(0.5) ? 'rgba(200,210,230,0.6)' : 'rgba(20,26,46,0.7)');
      } else if (id === 'rescue-fanfare') {
        const pi = portrait('kaboom'); const k = Math.min(1, t / 0.25);
        if (pi) { rect(cx - 50 + k * 10 - 1, 7, 34, 34, PAL.ink); g.drawImage(pi, 0, 0, 64, 64, cx - 50 + k * 10, 8, 32, 32); }
        g.save(); g.translate(cx + 36, 22); g.scale(pulse, pulse); text('+1 CREW', 0, -5, PAL.green, 'center', PAL.ink, 2); g.restore();
        heroAt('kaboom', cx, t, { anim: t % 1 < 0.4 ? 'shoot' : 'idle', dy: t % 1 < 0.4 ? -3 : 0 });
      } else if (id === 'workshop-buy') {
        const ic = A.env?.ui?.workshop?.['sensor-mk3']; const i2 = ic ? im(ic.file) : null;
        g.save(); g.translate(cx, 26); g.scale(pulse, pulse); if (i2) g.drawImage(i2, -12, -12); g.restore();
        text('BOUGHT!', cx, 44, PAL.yellow, 'center', PAL.ink);
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + t; const r = 14 + t * 20; rect(cx + Math.cos(a) * r, 26 + Math.sin(a) * r, 1, 1, PAL.yellow); }
      }
    },
  };
}

const AR_HEROES = ['deuce', 'mags', 'whisper', 'kaboom', 'patch', 'nick', 'unit9', 'vesper'];
function arHero(type) { const h = AR_HEROES[Math.max(0, RACK_ORDER.indexOf(type)) % AR_HEROES.length]; return ARSENAL[type]?.noVesper && h === 'vesper' ? 'patch' : h; }
// fire times per kind (s), how the shot looks
const AR_T = { nails: [0.4, 0.56, 0.72, 0.88], staples: [0.4, 0.48, 0.56, 0.64, 0.72, 0.8], cork: [0.4, 0.9], sawedoff: [0.45], crossbow: [0.45], flare: [0.45], disc: [0.4, 0.8], tennis: [0.4, 0.55, 0.7, 0.85], bowling: [0.45], bigiron: [0.42, 0.95], harpoon: [0.45], freeze: [0.42, 1.05], oneliner: [0.5], sax: [0.45], boombox: [0.45], gravity: [0.42], rocket: [0.42], melee: [0.6, 1.0] };
function arsenalShow(pad) {
  const type = pad.weapon, def = ARSENAL[type], hero = pad.hero || 'deuce';
  const mode = /pickup-(rare|legendary)/.test(pad.id) ? 'pickup' : /empty-drop|empty-click/.test(pad.id) ? 'drop' : pad.id === 'arsenal-minigun-spin' ? 'spin' : pad.id === 'arsenal-chainsaw-loop' ? 'idle-saw' : 'fire';
  const k = def.kind, melee = k === 'melee' || k === 'chainsaw';
  const stream = ['blower', 'extinguisher', 'hose', 'acid', 'soaker', 'flame', 'minigun'].includes(k);
  const T = mode === 'fire' ? (melee && k !== 'chainsaw' ? AR_T.melee : AR_T[k] || []) : [];
  const fired = new Set();
  const S = (st, o) => st.shots.push({ life: 1.4, ...o });
  const FX = (st, e) => st.fx.arsenalFx({ ...e, y: e.y != null ? st.fy(e.y) : undefined });
  return {
    dur: mode === 'pickup' || mode === 'drop' ? 1.6 : stream || k === 'chainsaw' || k === 'boombox' || k === 'gravity' ? 2.6 : 2,
    start() { this.ammo = 1; },
    update(st, t, dt) {
      const hx = melee ? st.tx - (k === 'chainsaw' ? 22 : 18) : st.heroX;
      this.hx = hx;
      const hp = handPoint(hero, 'shoot', 1, hx, FY, 1, false), hf = handPoint(hero, 'shoot', 1, hx, FY, 1, true);
      const a = artOf(type), mz = hp && a ? { x: hp.x + (a.muzzle[0] - a.hand[0]), y: hp.y + (a.muzzle[1] - a.hand[1]) } : { x: hx + 10, y: FY - 17 };
      void hf;
      const mx = mz.x, my = mz.y;
      if (mode === 'drop' && t > 0.5 && !this.dropped) { this.dropped = true; st.fx.arsenalFx({ t: 'weaponDrop', type, x: mx - 4, y: st.fy(my), face: 1 }); }
      if (mode === 'pickup' && t > 0.55 && !this.took) { this.took = true; st.fx.arsenalFx({ t: 'swap', x: hx, y: st.fy(FY - 18) }); st.fx.texts.push({ x: hx + 4, y: st.fy(FY - 30), s: def.short, c: def.tier === 'legendary' ? PAL.yellow : '#4f78b8', life: 1, max: 1 }); word(st, hx, FY - 44, def.tier === 'legendary' ? 'LEGENDARY!' : 'RARE!', def.tier === 'legendary' ? PAL.yellow : PAL.cyan, 1); }
      // streams and the chainsaw: a steady effect while "fire" is held
      if ((stream || k === 'chainsaw' || mode === 'spin' || mode === 'idle-saw') && mode !== 'pickup' && mode !== 'drop') {
        const on = t > 0.45 && t < 2.1 && mode === 'fire';
        this.saw = (k === 'chainsaw' || mode === 'idle-saw') && t > 0.4 && t < 2.2;
        this.spin = (k === 'minigun' || mode === 'spin') && t > 0.4 && t < 2.2;
        if (on && k !== 'chainsaw') {
          if (k === 'flame') for (let q = 0; q < 2; q++) st.fx.puffs.push({ x: mx + 4, y: st.fy(my), r: cr.range(2, 4), vx: cr.range(120, 170), vy: cr.range(-20, 8), life: cr.range(0.35, 0.55), max: 0.55, delay: 0 });
          else if (k === 'minigun') { if (t > 0.95 && Math.floor(t * 16) !== Math.floor((t - dt) * 16)) { S(st, { x: mx, y: my + cr.int(-1, 1), vx: 460, life: 0.8, draw: (s2, b) => { rect(b.x - 4, b.y, 4, 1, 'rgba(255,210,63,0.55)'); rect(b.x, b.y, 1, 1, PAL.white); } }); st.fx.shot({ x: mx, y: st.fy(my), face: 1, weapon: 'mini-gun', shake: 0.6 }); } }
          else if (k === 'acid' || k === 'soaker') { if (Math.floor(t * 20) !== Math.floor((t - dt) * 20)) S(st, { x: mx, y: my, vx: cr.range(170, 210), vy: cr.range(-45, -20), g: 330, life: 0.6, draw: (s2, b) => rect(b.x, b.y, 2, 2, k === 'acid' ? '#7bd84a' : '#bfe8ff'), onHit: (s2) => FX(s2, { t: k === 'acid' ? 'fizz' : 'steam', x: s2.tx, y: FY - 16 }) }); }
          else if (Math.floor(t * 10) !== Math.floor((t - dt) * 10)) FX(st, { t: 'cone', kind: k, x: mx, y: my, face: 1, reach: k === 'hose' ? 84 : k === 'blower' ? 72 : 52 });
          if (Math.floor(t * 5) !== Math.floor((t - dt) * 5)) st.hitTarget(1);
        }
        if (k === 'chainsaw' && this.saw && t > 0.7 && Math.floor(t * 12) !== Math.floor((t - dt) * 12)) { FX(st, { t: 'sawHit', x: st.tx - 4, y: FY - 16, face: 1 }); st.hitTarget(1); }
      }
      for (let i = 0; i < T.length; i++) {
        if (fired.has(i) || t < T[i]) continue;
        fired.add(i); this.lastShot = t;
        if (melee) { this.swingT = t; continue; }
        if (k === 'nails') S(st, { x: mx, y: my, vx: 440, vy: 0, draw: (s2, b) => { rect(b.x - 2, b.y, 4, 1, '#d8dce8'); rect(b.x - 3, b.y, 1, 1, '#8a8f9c'); } });
        if (k === 'staples') S(st, { x: mx, y: my, vx: 380, vy: cr.range(-15, 15), draw: (s2, b) => rect(b.x - 1, b.y, 3, 1, '#c8ccd8') });
        if (k === 'cork') S(st, { x: mx, y: my, vx: 260, vy: -60, g: 160, draw: (s2, b) => rect(b.x - 1, b.y - 1, 3, 2, '#c8905a'), onHit: (s2) => FX(s2, { t: 'fizz', x: s2.tx - 4, y: FY - 18 }) });
        if (k === 'sawedoff') { for (let q = 0; q < 7; q++) S(st, { x: mx, y: my, vx: 320, vy: (q - 3) * 22, life: 0.5, hits: q === 3 ? undefined : false, draw: (s2, b) => rect(b.x, b.y, 2, 1, PAL.white) }); st.fx.shot({ x: mx, y: st.fy(my), face: 1, weapon: 'shotgun', shake: 2.4, found: 'sawedoff' }); }
        if (k === 'crossbow') S(st, { x: mx, y: my, vx: 480, draw: (s2, b) => { rect(b.x - 7, b.y, 8, 1, '#8a6a4a'); rect(b.x, b.y - 1, 1, 3, '#c8ccd8'); }, onHit: (s2) => FX(s2, { t: 'pin', x: s2.tx, y: FY - 18 }) });
        if (k === 'flare') S(st, { x: mx, y: my, vx: 300, draw: (s2, b) => { disc(b.x, b.y, 3, 'rgba(255,90,60,0.4)'); rect(b.x - 1, b.y - 1, 2, 2, PAL.white); }, onHit: (s2) => { FX(s2, { t: 'flareStick', x: s2.tx - 6, y: FY - 18 }); FX(s2, { t: 'ignite', x: s2.tx, y: FY - 18 }); } });
        if (k === 'disc') S(st, { x: mx, y: my, vx: 300, draw: (s2, b) => { const q = Math.floor(st.t * 30) % 2; rect(b.x - 2, b.y - 2, 5, 5, '#c8ccd8'); rect(b.x - (q ? 2 : 0), b.y - (q ? 0 : 2), q ? 5 : 1, q ? 1 : 5, '#5a6070'); } });
        if (k === 'tennis') S(st, { x: mx, y: my, vx: 300, vy: -40, g: 300, draw: (s2, b) => rect(b.x - 1, b.y - 1, 3, 3, '#d8f04a'), onHit: (s2) => s2.fx.texts.push({ x: s2.tx, y: s2.fy(FY - 30), s: 'BOINK', c: '#d8f04a', life: 0.5, max: 0.5 }) });
        if (k === 'bowling') { const ball = A.arsenal?.fx?.['bowling-ball']; S(st, { x: mx, y: FY - 5, vx: 200, life: 2, draw: (s2, b) => { const i = ball ? im(ball.frames[Math.floor(st.t * ball.fps) % ball.frames.length]) : null; if (i) img(i, b.x - 5, FY - 10); else disc(b.x, FY - 5, 5, '#2a3046'); }, onHit: (s2) => word(s2, s2.tx, FY - 40, 'STRIKE!', PAL.yellow, 2) }); }
        if (k === 'bigiron') { S(st, { x: mx, y: my, vx: 460, draw: (s2, b) => { rect(b.x - 6, b.y, 6, 1, 'rgba(255,210,63,0.6)'); rect(b.x - 1, b.y, 2, 1, PAL.white); } }); st.fx.shot({ x: mx, y: st.fy(my), face: 1, weapon: 'big-iron', shake: 1.8, found: 'bigiron' }); }
        if (k === 'harpoon') S(st, { x: mx, y: my, vx: 420, draw: (s2, b) => { rect(b.x - 9, b.y, 10, 1, '#8a8f9c'); for (let x = mx; x < b.x - 9; x += 2) rect(x, b.y + 1, 1, 1, '#c8b890'); }, onHit: (s2) => s2.fx.texts.push({ x: s2.tx, y: s2.fy(FY - 34), s: 'GOT ONE!', c: PAL.white, life: 0.8, max: 0.8 }) });
        if (k === 'freeze') { this.beam = { t: 0.2, x: mx, y: my, c: '#e8fbff', glow: 'rgba(111,211,224,0.35)' }; st.hitTarget(1); if (i === 0) { FX(st, { t: 'frost', x: st.tx, y: FY - 18 }); this.frozen = true; } else { FX(st, { t: 'shatter', x: st.tx }); this.frozen = false; } }
        if (k === 'oneliner') { this.beam = { t: 0.5, x: mx, y: my, c: PAL.white, glow: 'rgba(255,210,63,0.5)' }; st.fx.white = 3; st.hitTarget(1, 3); word(st, st.cx, FY - 46, 'ONE-LINER!', PAL.yellow, 2); this.quip = (HEROES[hero]?.quips || ['Next.'])[Math.floor(st.t * 7) % 3] || 'Next.'; }
        if (k === 'sax') { FX(st, { t: 'sax', x: mx, y: my, face: 1 }); st.hitTarget(1, 2); }
        if (k === 'boombox') { this.box = { x: st.cx - 10 }; FX(st, { t: 'boombox', x: st.cx - 10 }); }
        if (k === 'gravity') S(st, { x: mx, y: my, vx: (st.tx - 20 - mx) / 0.6, vy: -110, g: 330, life: 0.6, hits: false, draw: (s2, b) => { rect(b.x - 1, b.y - 1, 3, 3, PAL.violet); rect(b.x, b.y, 1, 1, PAL.white); }, end: true });
        if (k === 'rocket') S(st, { x: mx, y: my, vx: 260, draw: (s2, b) => { rect(b.x - 4, b.y - 1, 6, 3, '#8a8f9c'); rect(b.x + 2, b.y, 2, 1, PAL.red); }, onHit: (s2) => { s2.fx.boom({ x: s2.tx - 4, y: s2.fy(FY - 14), r: 28, chain: 0, cause: 'rocket' }, fakeFloor); } });
      }
      // melee: the hit lands on the swing's middle frame
      if (melee && k !== 'chainsaw' && this.swingT != null && t - this.swingT >= 0.08 && !this['hit' + this.swingT]) { this['hit' + this.swingT] = true; st.hitTarget(1, 2); word(st, st.tx, FY - 38, type === 'fire-axe' ? 'CHOP' : cr.pick(['FORE!', 'THWACK!']), type === 'fire-axe' ? '#c8ccd8' : PAL.yellow, 1); st.fx.shake(1.5, Math.PI); }
      for (const b of st.shots) if (b.end && b.life <= 0.02 && !b.welled) { b.welled = true; this.well = { x: b.x, t: 0 }; FX(st, { t: 'well', x: b.x, y: FY - 6 }); }
      if (this.well) { this.well.t += dt; if (this.well.t > 0.9 && !this.well.pop) { this.well.pop = true; st.fx.boom({ x: this.well.x, y: st.fy(FY - 6), r: 22, chain: 0, cause: 'gravity' }, fakeFloor); st.hitTarget(1, 3); } }
      if (this.beam) this.beam.t -= dt;
      if (this.box) st.target.wob = Math.max(st.target.wob, 0.2 + 0.1 * Math.sin(t * 12));
      if (this.quip && t > 0.9 && !this.said) { this.said = true; }
    },
    draw(st, t) {
      const toX = this.hx ?? st.heroX;
      const w = walkIn(hero, -12, toX, t, melee ? 0.5 : 0.35);
      const shooting = this.lastShot != null && t - this.lastShot < 0.12;
      const held = mode !== 'pickup' || t > 0.55, gone = mode === 'drop' && t > 0.5;
      const pose = w.moving ? 'run' : 'shoot';
      heroAt(hero, w.x - (shooting && !melee ? 1 : 0), t, { anim: pose, frame: pose === 'shoot' ? (shooting ? 1 : 0) : undefined, variant: held && !gone ? 'bare' : 'base' });
      if (mode === 'pickup' && t <= 0.55) { const a = artOf(type); if (a?.pickup) img(a.pickup, toX + 6 - a.pickupAnchor[0], FY - a.pickupAnchor[1] - (Math.floor(t * 3) % 2)); }
      if (held && !gone) {
        const fi = pose === 'shoot' ? (shooting ? 1 : 0) : frameAt(anim(hero, 'run'), t);
        const hp = handPoint(hero, pose, fi, w.x, FY, 1), hf = handPoint(hero, pose, fi, w.x, FY, 1, true);
        if (melee && k !== 'chainsaw' && this.swingT != null && t - this.swingT < 0.24) drawSwing(type, hp, 1, t - this.swingT);
        else drawHeld(type, hp, hf, 1, { rot: k === 'melee' ? -0.55 : 0, rev: !!this.saw, t, dx: this.spin ? -(Math.floor(t * 40) % 2) : 0 });
      }
      if (this.box) { const fxb = A.arsenal?.fx?.['boombox-blare']; const i = fxb ? im(fxb.frames[Math.floor(t * fxb.fps) % fxb.frames.length]) : null; if (i) img(i, this.box.x - 10, FY - 15); for (let q = 0; q < 3; q++) { const z = ((t * 0.9 + q / 3) % 1); rect(this.box.x - 12 + q * 10, FY - 20 - z * 22, 2, 2, z < 0.5 ? PAL.yellow : PAL.violet); } }
      if (this.well && !this.well.pop) for (let q = 0; q < 8; q++) { const ang = q * 0.8 + t * 9, r = 16 * (1 - ((q / 8 + this.well.t * 2) % 1)); rect(this.well.x + Math.cos(ang) * r, FY - 6 + Math.sin(ang) * r * 0.5, 1, 1, q % 2 ? PAL.violet : '#e8d8ff'); }
      if (this.beam && this.beam.t > 0) { const b = this.beam; rect(b.x, b.y - 1, st.tx - b.x, 3, b.glow); rect(b.x, b.y, st.tx - b.x, 1, b.c); }
      if (this.frozen) { ctx2d().fillStyle = 'rgba(160,230,255,0.4)'; ctx2d().fillRect(st.tx - 9, FY - 30, 18, 30); }
      if (this.quip && t > 0.85 && t < 1.9) bubble(st, this.quip, w.x, FY - 32, t - 0.85);
    },
  };
}
function musicShow(pad) { return { dur: 9999, music: true, draw() {} }; }

// The Radio tab's shows: Kilowatt on stage waving with the ON AIR strip showing
// the caption (as it pages in the game); the convoy's sounds with the thing
// that makes them (a vehicle starting or rolling off, the radio, a part, the tally).
const TAG_SAMPLE = { stow: 'Belt stowed', 'ready-amb': 'Ambulance ready: +6', 'ready-van': 'Van ready: +10', 'ready-bus': 'Bus ready: +40', tip: 'Storage, floor 14', found: 'All found', last: 'Bus: 1 part short', risen: 'Belt: floor 9', 'ded-last': 'Last one: Mags', ded: 'For Deuce' };
const VEH_OF = { 'convoy-engine-amb': 'getaway/vehicle-ambulance', 'convoy-siren-whoop': 'getaway/vehicle-ambulance', 'convoy-engine-van': 'getaway/vehicle-icecream', 'convoy-jingle': 'getaway/vehicle-icecream', 'convoy-engine-bus': 'getaway/vehicle-bus', 'convoy-bus-horn': 'getaway/vehicle-bus', 'convoy-van-toot': 'getaway/vehicle-van', 'convoy-pull-away': 'getaway/vehicle-van' };
function radioShow(pad) {
  const id = pad.id;
  if (pad.kind === 'vo') {
    const key = id.slice(3), stat = /^frag/.test(key) ? 2 : 0;
    const tag = TAG_SAMPLE[key] ?? TAG_SAMPLE[key.replace(/-\d+$/, '')] ?? '';
    const txt = stat ? fragmentText(key, 4 - stat) : pad.line || '';
    const scale = capScale(), pages = pagesOf(txt, scale, key), times = pageTimes(pages, pad.dur);
    const dur = Math.max(pad.dur, times.reduce((a, b) => a + b, 0)) + 1.5;
    return {
      dur,
      draw(st, t) {
        const WAVE = [0, 1, 2, 1, 2, 1, 0], k = t % 2.6, fi = k < WAVE.length / 6 ? WAVE[Math.floor(k * 6)] : -1;
        if (fi >= 0) drawFrame('kilowatt', 'wave', fi, st.cx, FY, 1); else drawFrame('kilowatt', 'idle', 0, st.cx, FY, 1, { breathe: Math.floor(t * 1.6) % 2 });
      },
      drawTop(st, t) {
        // the strip at 1x screen pixels, as in the game (the stage itself is drawn at 2x)
        const g = ctx2d(); g.save(); g.scale(1 / S2, 1 / S2);
        const room = (st.SW - 74) * S2;
        drawStrip({ id: key, text: txt, tag, pages, times, t: Math.min(t, dur - 1.5), scale, static: stat, w: stripW() }, Math.max(2, Math.round((room - stripW()) / 2)), LY().top + 2 - TOP, t);
        g.restore();
      },
    };
  }
  const veh = VEH_OF[id];
  return {
    dur: Math.max(1.6, Math.min(8, pad.dur + 0.6)),
    draw(st, t) {
      const g = ctx2d();
      if (veh) {
        // vehicles at the booth's own pixel scale (1x screen pixels: the stage's people are drawn at 2x), on the stage floor
        const a = item(veh), w = a?.size?.[0] || 90, roll = id === 'convoy-pull-away' ? Math.max(0, t - 0.3) : 0;
        g.save(); g.translate(st.cx, FY); g.scale(1 / S2, 1 / S2);
        const x = Math.round(-w / 2) + Math.round(roll * roll * 120);
        drawVehicle(veh, x, roll ? 4 : 0, { lights: true, roll: roll * roll * 120, siren: id === 'convoy-siren-whoop' ? t : null, bounce: !roll && Math.floor(t * 9) % 2 ? 1 : 0 });
        if (/engine|pull/.test(id) && Math.floor(t * 10) % 2 && a?.exhaust) rect(x + a.exhaust[0] - 3 - (t * 20) % 8, -a.size[1] + a.exhaust[1] - (t * 10) % 5, 3, 3, 'rgba(200,204,216,0.6)');
        if (id === 'convoy-jingle') for (let i = 0; i < 3; i++) text('*', x + 30 + i * 14, -74 - ((t * 14 + i * 9) % 18), '#ff8ab0', 'left', null);
        g.restore();
      } else if (id === 'convoy-radio-tune' || id === 'convoy-radio-hum') {
        propAt('getaway/radio', st.cx, FY);
        const k = (t * 1.2) % 1; g.globalAlpha = 0.8 * (1 - k);
        for (const r of [4 + k * 8, 9 + k * 8]) for (let a = -1.1; a <= 1.1; a += 0.2) rect(st.cx + 2 + Math.round(Math.sin(a) * r), FY - 23 - Math.round(Math.cos(a) * r), 1, 1, PAL.cyan);
        g.globalAlpha = 1;
        if (id === 'convoy-radio-tune') { heroAt('deuce', st.cx - 16, t, { face: 1 }); ring(st.cx, FY - 36, 5, PAL.cyan, Math.min(1, t / 1), 1); }
      } else if (id === 'convoy-part-pickup') {
        const k = Math.min(1, t / 0.5);
        heroAt('mags', st.cx - 26 + k * 22, t, { anim: k < 1 ? 'run' : 'idle', face: 1 });
        if (k < 1) drawPart('V1', st.cx, FY - 2 - Math.round(Math.sin(t * 6) * 2)); else text('Fan belt', st.cx, FY - 40 - Math.min(8, (t - 0.5) * 16), PAL.green, 'center', PAL.ink);
      } else if (id === 'convoy-hatch') {
        const open = t > 0.15, X = st.cx, y = FY - 34;
        rect(X - 7, y - 1, 14, 16, '#1b2238'); rect(X - 6, y, 12, 14, '#5a6070'); frame(X - 6, y, 12, 14, '#8a8f9c');
        if (open) { rect(X - 5, y + 1, 10, 9, '#05070c'); rect(X - 5, y + 10, 10, 3, '#b8c0d0'); } else rect(X - 5, y + 1, 10, 12, '#6e7686');
        rect(X - 1, y - 5, 3, 3, open && Math.floor(t * 8) % 2 === 0 ? '#7bd84a' : '#24402a');
        if (t < 0.4) drawPart('A1', X, y + 6 + t * 20);
      } else if (id === 'convoy-cheer') {
        ['deuce~1', 'mags~3', 'whisper~1', 'kaboom~2', 'patch~1'].forEach((h, i) => drawCivilian(h, 'idle', 0, st.cx - 36 + i * 18, FY - Math.round(Math.abs(Math.sin(t * 7 + i * 1.3)) * 5), i % 2 ? 1 : -1));
      } else {
        // the tally as the convoy scene shows it: one line; white while it ticks, gold when it lands
        const hit = id === 'convoy-tally-hit', n = hit ? 22 : Math.min(22, Math.floor(t * 12));
        // (the stage's own scale, centred in the room left of the radio, so it never runs under it)
        text(`PEOPLE OUT OF THE CITY: ${n}`, Math.round((st.SW - 74) / 2), hit && t < 0.2 ? 14 : 16, hit ? PAL.yellow : PAL.white, 'center', hit ? PAL.red : PAL.ink, 1, false);
      }
    },
  };
}

function showFor(pad) {
  if (pad.tab === 'Music') return musicShow(pad);
  if (pad.tab === 'Guns') return gunShow(pad);
  if (pad.tab === 'Arsenal') return arsenalShow(pad);
  if (pad.tab === 'Booms') return boomShow(pad);
  if (pad.tab === 'Zombies') return MOB_SFX.includes(pad.id) ? mobShow(pad) : zombieShow(pad);
  if (pad.tab === 'Crew' || pad.tab === 'Newcomers') return crewShow(pad);
  if (pad.tab === 'UI') return uiShow(pad);
  if (pad.tab === 'Radio') return radioShow(pad);
  return gearShow(pad);
}

// ------------------------------------------------------------ the screen
let current = null;
export class SoundCheckScreen {
  constructor(app, { back, under } = {}) {
    this.app = app; this.name = 'soundCheck'; this.backFn = back || (() => app.toTitle()); this.under = under;
    this.t = 0; this.tab = 0; this.scroll = TABS.map(() => 0); this.stage = new Stage();
    this.takes = new Map(); this.last = null; this.glow = new Map();
    this.shuffle = false; this.shuffleT = 0; this.chain = null;
    this.meters = { music: 0, sfx: 0, mp: 0, sp: 0 };
    this.board = new Board({ armAfter: 0.25 });
    this.board.onMove = (it) => this.keepVisible(it);
    this.musicWas = audio.state().musicWanted;
    audio.music(null); audio.loop('horde-loop', false);
    audio.start();
    current = this;
    this.wantTab();
  }
  // this tab's pads load first; a pad not loaded yet shows as loading and can't be pressed
  wantTab() { audio.need(this.padsHere.map((p) => p.id)); }
  leave() {
    audio.previewStop();
    current = null;
    this.backFn();
    if (this.musicWas) { audio.music(null); audio.music(this.musicWas); }
    if (this.app.screen?.name === 'title') audio.loop('horde-loop', true, 0.45);
  }
  get padsHere() { return pads().filter((p) => p.tab === TABS[this.tab]); }
  setTab(i) { this.tab = (i + TABS.length) % TABS.length; this.board.focus = `tab${this.tab}`; audio.sfx('ui-move', { vary: false }); this.wantTab(); }
  // pad area geometry
  get area() { const L = LY(), y = this.tab === 0 ? L.musicY + L.rowH + 4 : L.padsY; return { x: 30, y, w: view.W - 38, h: 268 - y }; }
  get cols() { return view.W >= 560 ? 5 : 4; }
  padRect(i) {
    const a = this.area, c = this.cols, pw = Math.floor((a.w - (c - 1) * 3) / c), ph = LY().padH;
    return { x: a.x + (i % c) * (pw + 3), y: a.y + Math.floor(i / c) * (ph + 3) - this.scroll[this.tab], w: pw, h: ph };
  }
  maxScroll() { const n = this.padsHere.length, rows = Math.ceil(n / this.cols); return Math.max(0, rows * (LY().padH + 3) - 3 - this.area.h); }
  keepVisible(it) {
    if (!it?.pad) return;
    const a = this.area, r = this.padRect(it.idx);
    if (r.y < a.y) this.scroll[this.tab] -= a.y - r.y;
    if (r.y + r.h > a.y + a.h) this.scroll[this.tab] += r.y + r.h - (a.y + a.h);
    this.scroll[this.tab] = Math.max(0, Math.min(this.maxScroll(), this.scroll[this.tab]));
  }
  items() {
    const out = [];
    const W = view.W;
    // tab widths follow their words, the spare room shared out
    const labels = TABS.map((n) => `${n} ${pads().filter((p) => p.tab === n).length}`);
    // too wide for a phone: names without counts, then the short names; never past the screen's edge
    const avail = W - 8 - (TABS.length - 1) * 2, sum = (a) => a.reduce((p, q) => p + q, 0);
    let tws = labels.map((l) => textWidth(l) + 6);
    if (sum(tws) > avail) tws = TABS.map((n) => textWidth(n) + 6);
    if (sum(tws) > avail) tws = TABS.map((n) => textWidth(n.split(' ')[0]) + 6);
    if (sum(tws) > avail) { const k = avail / sum(tws); tws = tws.map((w) => Math.floor(w * k)); }
    const spare = Math.max(0, avail - sum(tws));
    let tx = 4;
    TABS.forEach((n, i) => { const w = tws[i] + Math.floor(spare / TABS.length); const x = tx; tx += w + 2; out.push({ id: `tab${i}`, label: labels[i], x, y: touchUI() ? 1 : 3, w, h: LY().tabH, silent: true, act: () => this.setTab(i), draw: (r, f) => this.drawTab(r, f, i) }); });
    // the desk's top row
    const L = LY(), y = L.deskY, rh = L.rowH;
    out.push({ id: 'shuffle', label: this.shuffle ? 'Shuffle: on' : 'Shuffle', x: 4, y, w: 62, h: rh, act: () => { this.shuffle = !this.shuffle; this.shuffleT = 0; } });
    out.push({ id: 'chain', label: 'Chain reaction', x: 70, y, w: 94, h: rh, act: () => this.chainReaction() });
    const sw = Math.max(70, Math.floor((W - 168 - 70) / 2) - 4);
    const sl = (id, label, get, set, x) => out.push({ id, label, x, y, w: sw, h: rh, onSide: (d) => set(Math.round(get() * 10 + d) / 10), onDrag: (px) => set(Math.round(Math.max(0, Math.min(1, (px - x - 4) / (sw - 8))) * 10) / 10), act: () => set(get() >= 1 ? 0 : Math.round(get() * 10 + 1) / 10), draw: (r, f) => drawSlider(r, get(), f, label) });
    sl('vmusic', 'Music', () => audio.musicVol, (v) => audio.setMusicVol(v), 168);
    sl('vfx', 'Effects', () => audio.sfxVol, (v) => audio.setSfxVol(v), 172 + sw);
    out.push({ id: 'back', label: 'Back', x: W - 62, y, w: 58, h: rh, act: () => this.leave() });
    if (audio.muted) out.push({ id: 'unmute', label: 'Unmute', x: Math.round(W / 2 - 30 + 52), y: L.top + 4, w: 60, h: touchUI() ? rh : 14, act: () => audio.setMuted(false) });
    if (this.tab === 0) {
      const ps = audio.previewState();
      out.push({ id: 'play', label: ps.playing ? 'Stop' : 'Play', x: 30, y: L.musicY, w: 50, h: rh, act: () => this.playStop() });
      const sx = 86, sw2 = W - 86 - 76; // room for the time readout clear of the screen edge
      out.push({ id: 'scrub', label: 'Scrub', x: sx, y: L.musicY, w: sw2, h: rh, onSide: (d) => this.seek(audio.previewState().pos + d * 10), onDrag: (px) => this.seekFrac((px - sx) / sw2), act: () => this.playStop(), draw: (r, f) => this.drawScrub(r, f) });
    }
    const a = this.area;
    this.padsHere.forEach((p, i) => {
      const r = this.padRect(i);
      const vis = r.y + r.h > a.y && r.y < a.y + a.h;
      out.push({ id: p.id, pad: p, idx: i, label: p.label, ...r, noHit: !vis || r.y < a.y - 4 || r.y + r.h > a.y + a.h + 4, scrolls: true, repeat: p.tab === 'Music' ? undefined : 0.55, act: () => this.press(p), draw: (rr, f, d) => this.drawPad(rr, f, d, p), silent: true });
    });
    return out;
  }
  press(p, o = {}) {
    if (!o.keepTab && TABS[this.tab] !== p.tab) { this.tab = TABS.indexOf(p.tab); this.wantTab(); }
    if (!audio.loaded(p.id)) return { id: p.id, label: p.label, ok: false, loading: true }; // lights up when it's in
    const n = p.variants;
    const v = this.takes.get(p.id) || 0;
    p._take = v;
    let r;
    if (p.tab === 'Music') r = audio.preview(p.id, 0);
    else r = audio.pad(p.id, { variant: n > 1 ? v : undefined, vol: o.vol });
    this.takes.set(p.id, (v + 1) % n);
    this.last = { id: p.id, label: p.label, take: v + 1, of: n, path: r?.path || null, ok: !!r, t: this.t, tab: p.tab, music: p.tab === 'Music' };
    this.glow.set(p.id, this.t + Math.min(3, Math.max(0.4, p.dur)));
    if (p.tab !== 'Music') this.stage.play(o.show || showFor(p), !!o.keep);
    else { this.stage.shows = []; this.musicPad = p; }
    return this.last;
  }
  playStop() {
    const ps = audio.previewState();
    if (ps.playing) audio.previewStop();
    else this.press(this.musicPad || this.padsHere[0]);
  }
  seek(pos) { const p = this.musicPad; if (!p) return; audio.preview(p.id, Math.max(0, pos)); }
  seekFrac(k) { const ps = audio.previewState(); if (!this.musicPad || !ps.dur) return; this.seek(Math.max(0, Math.min(0.999, k)) * ps.dur); }
  chainReaction() {
    this.tab = TABS.indexOf('Booms');
    const list = pads().filter((p) => p.tab === 'Booms');
    if (!audio.ready(list.map((p) => p.id))) { this.wantTab(); return; } // its pads still loading
    let at = 0;
    const st = this.stage;
    this.chain = list.map((p, k) => { at += k ? cr.range(0.12, 0.3) + (p.id === 'overload-whine' ? 0.2 : 0) : 0; return { at, p, k }; });
    st.shows = []; this.chainT = 0;
  }
  update(dt) {
    this.t += dt;
    if (window.gameReport?.isOpen?.()) return;
    if (input.pressed('back') || input.pressed('pause')) { this.leave(); return; }
    if (input.pressed('tabL')) this.setTab(this.tab - 1);
    if (input.pressed('tabR')) this.setTab(this.tab + 1);
    // scrolling: wheel, drag in the pad area
    const a = this.area;
    if (pointer.wheel && pointer.y >= a.y - 10) this.scroll[this.tab] += pointer.wheel * 0.3;
    if (pointer.down && pointer.down.y >= a.y && pointer.down.y <= a.y + a.h) this.drag = { y: pointer.down.y, s: this.scroll[this.tab] };
    if (this.drag && pointer.held) this.scroll[this.tab] = this.drag.s - (pointer.y - this.drag.y);
    if (!pointer.held) this.drag = null;
    this.scroll[this.tab] = Math.max(0, Math.min(this.maxScroll(), this.scroll[this.tab]));
    this.board.update(dt, this.items());
    if (this.drag && Math.abs(pointer.y - this.drag.y) > 8) this.board.down = null; // a drag isn't a press
    // shuffle: a random pad every 1.5 s, like a radio DJ
    if (this.shuffle) {
      this.shuffleT -= dt;
      if (this.shuffleT <= 0) {
        this.shuffleT = 1.5;
        const pool = pads().filter((p) => p.tab !== 'Music' && audio.loaded(p.id));
        const p = pool.length ? pool[cr.int(0, pool.length - 1)] : null;
        if (p) this.press(p);
        if (p) { this.board.focus = p.id; this.keepVisible({ pad: p, idx: this.padsHere.indexOf(p) }); }
      }
    }
    if (this.chain) {
      this.chainT += dt;
      for (const c of this.chain) if (!c.done && this.chainT >= c.at) {
        c.done = true;
        const x = this.stage.x0 + 10 + c.k * ((this.stage.x1 - this.stage.x0 - 20) / 4);
        this.press(c.p, { keep: true, keepTab: true, show: boomShow(c.p, c.k, x) });
        this.stage.fx.shake(2 + c.k * 2);
      }
      if (this.chain.every((c) => c.done)) this.chain = null;
    }
    this.stage.update(dt);
    // meters, with a little ballistics
    const lm = audio.level('music'), ls = audio.level('sfx');
    const m = this.meters;
    m.music += (lm - m.music) * Math.min(1, dt * (lm > m.music ? 30 : 6));
    m.sfx += (ls - m.sfx) * Math.min(1, dt * (ls > m.sfx ? 30 : 6));
    m.mp = Math.max(m.music, m.mp - dt * 0.4); m.sp = Math.max(m.sfx, m.sp - dt * 0.4);
  }
  // ---------------------------------------------------------- draw
  drawTab(r, f, i) {
    const on = i === this.tab;
    rect(r.x, r.y, r.w, r.h, on ? '#4a2a10' : 'rgba(10,13,22,0.85)');
    frame(r.x, r.y, r.w, r.h, f ? PAL.yellow : on ? PAL.orange : '#3a4258');
    if (on) rect(r.x + 1, r.y + r.h - 2, r.w - 2, 2, PAL.orange);
    const n = pads().filter((p) => p.tab === TABS[i]).length;
    const name = TABS[i];
    const full = `${name} ${n}`;
    const s = textWidth(full) <= r.w - 4 ? full : textWidth(name) <= r.w - 4 ? name : name.split(' ')[0];
    text(s, r.x + r.w / 2, r.y + Math.round((r.h - 5) / 2), on || f ? PAL.yellow : PAL.white, 'center', PAL.ink);
  }
  drawPad(r, f, d, p) {
    const a = this.area;
    if (r.y + r.h < a.y || r.y > a.y + a.h) return;
    const g = ctx2d();
    g.save(); g.beginPath(); g.rect(a.x - 2, a.y, a.w + 4, a.h); g.clip();
    const lit = (this.glow.get(p.id) || 0) > this.t;
    const dy = d ? 1 : 0;
    // a chunky pad: dark rubber, a coloured lip that lights when playing
    rect(r.x, r.y + 2, r.w, r.h - 2, '#05070c');
    rect(r.x, r.y + dy, r.w, r.h - 2, lit ? '#3a2a14' : '#1c2234');
    rect(r.x, r.y + dy, r.w, 2, lit ? (Math.floor(this.t * 8) % 2 ? PAL.yellow : PAL.orange) : '#2e3650');
    frame(r.x, r.y + dy, r.w, r.h - 2, f ? PAL.yellow : lit ? PAL.orange : '#3a4258');
    // icon: the hero's or zombie's own sprite, else a pad icon
    const ix = r.x + 3, iy = r.y + dy + 5;
    if (p.hero && p.kind === 'vo') { const pi = portrait(p.hero); if (pi) g.drawImage(pi, 18, 6, 26, 26, ix, iy - 2, 20, 20); }
    else if (p.hero) { g.save(); g.beginPath(); g.rect(ix, iy - 3, 20, 22); g.clip(); drawFrame(p.hero, lit ? 'shoot' : 'idle', 0, ix + 10, iy + 26, 1, { variant: GUN[p.id]?.[2] === 'alt' ? 'alt' : 'base' }); g.restore(); }
    else if (p.sprite) { g.save(); g.beginPath(); g.rect(ix, iy - 3, 20, 22); g.clip(); drawFrame(p.sprite, lit ? 'attack' : 'idle', 0, ix + 10, iy + (p.sprite === 'brute' ? 34 : 26), 1); g.restore(); }
    else { const ic = scIcon(p.icon); if (ic) g.drawImage(ic, ix + 2, iy); }
    // the label: one line centred, or two with room to breathe (kept clear of the take count)
    let lines = wrap(p.label, r.w - 30).slice(0, 2);
    if (lines.length === 2 && p.variants > 1) lines = wrap(p.label, r.w - 44).slice(0, 2);
    const ly = r.y + dy + (lines.length === 1 ? Math.round(r.h / 2) - 4 : Math.round(r.h / 2) - 9);
    lines.forEach((l, k) => text(l, r.x + 26, ly + k * 10, f ? PAL.yellow : PAL.white, 'left', PAL.ink));
    // the take that played last (the monitor's "take n of m"); take 1 before any
    if (p.variants > 1) { const nx = this.takes.get(p.id); const tk = nx == null ? 1 : ((nx - 1 + p.variants) % p.variants) + 1; text(`${tk}/${p.variants}`, r.x + r.w - 3, r.y + dy + r.h - 9, PAL.cyan, 'right', null); }
    // still loading: dimmed, its icon swapped for ticking dots; it lights up when its file is in
    if (!audio.loaded(p.id)) { rect(r.x, r.y + dy, r.w, r.h - 2, 'rgba(5,7,12,0.62)'); rect(ix - 1, iy - 3, 22, 21, '#141a28'); text('.'.repeat(1 + Math.floor(this.t * 3) % 3), ix + 4, iy + 6, PAL.yellow, 'left', null); }
    g.restore();
  }
  drawScrub(r, f) {
    const ps = audio.previewState();
    rect(r.x, r.y, r.w, r.h, f ? 'rgba(255,138,42,0.2)' : 'rgba(10,13,22,0.8)');
    frame(r.x, r.y, r.w, r.h, f ? PAL.yellow : '#3a4258');
    const k = ps.dur ? Math.min(1, ps.pos / ps.dur) : 0;
    r = { ...r, y: r.y + Math.round((r.h - 16) / 2) };
    rect(r.x + 3, r.y + 7, r.w - 6, 2, '#2a3048'); rect(r.x + 3, r.y + 7, Math.round((r.w - 6) * k), 2, PAL.orange);
    rect(r.x + 3 + Math.round((r.w - 6) * k) - 1, r.y + 4, 3, 8, f ? PAL.yellow : PAL.white);
    const tm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    text(`${tm(ps.pos)}/${tm(ps.dur || ((this.musicPad || this.padsHere[0])?.dur || 0))}`, view.W - 12, r.y + 5, PAL.grey, 'right', PAL.ink);
  }
  drawMusic() {
    // the stage becomes a spectrum display over the zone's cutaway mock
    const p = this.musicPad || this.padsHere[0];
    const x = 8, y = LY().top + 2, w = view.W - 156, h = 144 - y;
    const g = ctx2d();
    rect(x - 2, y - 2, w + 4, h + 4, '#05070c'); frame(x - 2, y - 2, w + 4, h + 4, '#5a606e');
    const mock = MOCK[p.id];
    const backdrop = mock && mock.complete && mock.naturalWidth ? mock : p.id === 'sting-win' ? bg('street-dawn') : p.id === 'music-title' ? bg('title') : bg('roof-hub');
    if (backdrop) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const sc = Math.max(w / backdrop.width, h / backdrop.height); const dw = backdrop.width * sc, dh = backdrop.height * sc; g.imageSmoothingEnabled = !!mock && backdrop === mock; g.drawImage(backdrop, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.imageSmoothingEnabled = false; g.restore(); }
    rect(x, y, w, h, p.id === 'sting-fallen' ? 'rgba(5,7,12,0.75)' : 'rgba(5,7,12,0.5)');
    const bars = audio.spectrum(28, 'music');
    const ps = audio.previewState();
    const bw = Math.floor((w - 12) / bars.length);
    bars.forEach((v, i) => {
      const bh = Math.round(v * (h - 40));
      for (let yy = 0; yy < bh; yy += 3) rect(x + 6 + i * bw, y + h - 6 - yy - 2, bw - 2, 2, yy > (h - 40) * 0.75 ? PAL.red : yy > (h - 40) * 0.45 ? PAL.yellow : PAL.green);
    });
    for (let yy = y + ((this.t * 30) | 0) % 3; yy < y + h; yy += 3) rect(x, yy, w, 1, 'rgba(0,0,0,0.18)');
    const [title, zone] = NAMES[p.id] || [p.label, ''];
    text(title.toUpperCase(), x + 8, y + 8, PAL.yellow, 'left', PAL.ink, 2);
    text(zone, x + 8, y + 26, PAL.cyan, 'left', PAL.ink);
    const bad = !ps.playing && audio.failed(p.id);
    text(ps.playing && ps.id === p.id ? 'ON AIR' : bad ? "COULDN'T LOAD" : ps.id === p.id ? 'LOADING' : 'PRESS PLAY', x + w - 8, y + 8, ps.playing ? (Math.floor(this.t * 2) % 2 ? PAL.red : '#7a2020') : bad ? PAL.red : PAL.grey, 'right', PAL.ink);
  }
  drawMonitor() {
    const m = uiArt('radio-monitor');
    if (!m?.img) return;
    const [mw, mh] = m.size, mx = view.W - mw - 10, my = Math.max(24, LY().top + 4);
    const g = ctx2d();
    g.drawImage(m.img, mx, my);
    const sc = m.screen, sx = mx + sc.x, sy = my + sc.y;
    rect(sx, sy, sc.w, sc.h, '#06120c');
    const L = this.last;
    // a scope trace from the levels, then what's playing
    const lv = Math.max(this.meters.music, this.meters.sfx);
    for (let i = 0; i < sc.w - 2; i++) { const v = Math.sin(i * 0.5 + this.t * 20) * lv * (sc.h / 3) * Math.sin(i * 0.13 + this.t * 3); rect(sx + 1 + i, sy + sc.h / 2 + Math.round(v), 1, 1, '#4ae070'); }
    for (let yy = sy + ((this.t * 20) | 0) % 3; yy < sy + sc.h; yy += 3) rect(sx, yy, sc.w, 1, 'rgba(0,0,0,0.3)');
    if (L) {
      const ls = wrap(L.label, sc.w - 4).slice(0, 2);
      ls.forEach((l, i) => text(l, sx + 2, sy + 3 + i * 8, '#9af0a8', 'left', null));
      if (audio.failed(L.id)) text("didn't load", sx + 2, sy + sc.h - 8, '#ff6a5a', 'left', null);
      else if (L.of > 1) text(`take ${L.take} of ${L.of}`, sx + 2, sy + sc.h - 8, PAL.yellow, 'left', null);
    } else text('TUNE IN', sx + sc.w / 2, sy + sc.h / 2 - 10, '#4a9a5a', 'center', null);
  }
  drawMeters() {
    // two VU meters (music, effects) at the left of the desk
    const a = this.area;
    const top = LY().metersTop, h = 266 - top;
    for (const [i, k, pk, lbl] of [[0, 'music', 'mp', 'M'], [1, 'sfx', 'sp', 'F']]) {
      const x = 5 + i * 12;
      rect(x - 1, top - 1, 10, h + 2, '#05070c'); frame(x - 1, top - 1, 10, h + 2, '#3a4258');
      const v = this.meters[k], seg = 3, n = Math.floor((h - 10) / seg);
      for (let s = 0; s < n; s++) {
        const on = s / n < v;
        const col = s / n > 0.8 ? PAL.red : s / n > 0.55 ? PAL.yellow : PAL.green;
        rect(x + 1, top + h - 10 - (s + 1) * seg + 1, 6, 2, on ? col : '#141a28');
      }
      const pkY = top + h - 10 - Math.round(this.meters[pk] * n) * seg;
      rect(x + 1, pkY, 6, 1, PAL.white);
      text(lbl, x + 4, top + h - 7, PAL.grey, 'center', null);
    }
    void a;
  }
  draw() {
    const W = view.W;
    painting('sound-booth');
    const tabName = TABS[this.tab];
    // the boombox on the stage floor, speakers thumping with the level
    const bb = item('soundcheck/boombox');
    const lv = Math.max(this.meters.music, this.meters.sfx);
    if (tabName !== 'Music' && bb?.img) {
      const g = ctx2d(); const s = 1 + lv * 0.06;
      g.save(); g.translate(36, 146); g.scale(s, 1 / s); g.drawImage(bb.img, -24, -32); g.restore();
      if (lv > 0.05) { ring(24, 133, 3 + Math.round(lv * 3), 'rgba(255,210,63,0.5)', 1, 1); ring(48, 133, 3 + Math.round(lv * 3), 'rgba(255,210,63,0.5)', 1, 1); }
    }
    if (tabName === 'Music') this.drawMusic();
    else this.stage.draw(tabName === 'Guns' || tabName === 'Arsenal');
    this.drawMonitor();
    if (this.stage.fx.flash > 0 || this.stage.fx.white > 0) this.stage.fx.drawScreen();
    // the mixing desk
    rect(0, 148, W, 122, '#2a1e16');
    rect(0, 148, W, 2, '#6a4a30'); rect(0, 150, W, 1, '#140c08');
    for (let x = 6; x < W; x += 40) { rect(x, 268, 20, 2, '#140c08'); }
    rect(28, LY().padsY - 1, W - 32, 270 - LY().padsY, 'rgba(5,7,12,0.55)');
    this.drawMeters();
    // the muted banner: the meters still move, one press unmutes
    if (audio.muted) {
      const bw = 190, bx = Math.round(W / 2 - bw / 2 - 30);
      const L = LY(), by = L.top + 2, bh = touchUI() ? L.rowH + 4 : 18;
      rect(bx, by, bw + 60, bh, 'rgba(168,34,44,0.92)'); frame(bx, by, bw + 60, bh, PAL.yellow);
      text('Sound is off', bx + 8, by + Math.round((bh - 5) / 2), PAL.white, 'left', PAL.ink);
      text(input.family() === 'keyboard' ? `(${input.label('mute')})` : '', bx + 80, by + Math.round((bh - 5) / 2), PAL.grey, 'left', PAL.ink);
    }
    this.board.draw();
    // scroll bar
    const a = this.area, ms = this.maxScroll();
    if (ms > 0) { const th = Math.max(12, a.h * a.h / (a.h + ms)); const ty = a.y + (a.h - th) * (this.scroll[this.tab] / ms); rect(W - 6, a.y, 3, a.h, '#141a28'); rect(W - 6, ty, 3, th, PAL.orange); }
    if (input.family() !== 'touch' && input.family() !== 'keyboard') { promptLine('{tabL}', 2, 22 + 2); promptLine('{tabR}', W - 24, 22 + 2); }
  }
}

// ------------------------------------------------------------ debug hook
export function soundCheckHook(app) {
  return {
    list: () => pads().map((p) => ({ id: p.id, tab: p.tab, label: p.label, files: p.files.slice(), variants: p.variants, hero: p.hero, line: p.line })),
    tabs: () => TABS.map((t) => ({ tab: t, count: pads().filter((p) => p.tab === t).length })),
    open: () => { if (!current) app.open('soundCheck'); return !!current; },
    // press a pad the way its button does (selects its tab first)
    press: (id) => { if (!current) throw new Error('Sound Check is not open'); const p = pads().find((q) => q.id === id); if (!p) throw new Error(`no pad ${id}`); current.tab = TABS.indexOf(p.tab); return current.press(p); },
    tab: (i) => { if (current) current.setTab(typeof i === 'string' ? TABS.indexOf(i) : i); return current?.tab; },
    state: () => current ? { open: true, tab: TABS[current.tab], last: current.last, shuffle: current.shuffle, chain: !!current.chain, scroll: current.scroll[current.tab], maxScroll: current.maxScroll(), shows: current.stage.shows.length, meters: { ...current.meters }, preview: audio.previewState() } : { open: false },
  };
}
