// crew.js: hero definitions, weapons, the roster, and the between-run
// progress the floor needs to know (alternate weapons, unlocked crew types,
// kit). DOM-free.
//
// Weapon fields: cd (s between shots), dmg, speed (px/s), range (px),
// pellets, spread, knock, silent, shake, auto (hold to fire), and the
// special kinds: pierce (extra enemies a shot goes through), burst (shots
// per trigger, burstGap s apart), lob (a grenade arc: fuse s, blast r),
// cluster (splits into 3 small blasts), melee (reach px), chain (arc jumps),
// homing (bats), heal (half-hearts per kill), jolt (Patch's paddles: a
// reach box or Code Blue's ring, no projectile), reach (bots close to it),
// paddles (drawn holding paddles), sfx (sound id).
import { hash } from './rng.js';
export const WEAPONS = {
  pistols: { name: 'Dual pistols', cd: 0.14, dmg: 1, speed: 380, range: 230, pellets: 1, spread: 0, knock: 40, silent: false, shake: 0.6, alternate: true, auto: true, sfx: 'pistol-dual' },
  cannons: { name: 'Twin hand cannons', cd: 0.42, dmg: 2, speed: 400, range: 240, pellets: 1, spread: 0, knock: 110, silent: false, shake: 1.8, alternate: true, auto: true, pierce: 1, sfx: 'hand-cannon' },
  shotgun: { name: 'Pump shotgun', cd: 0.72, dmg: 1, speed: 340, range: 96, pellets: 6, spread: 0.18, knock: 150, silent: false, shake: 2.2, auto: true, sfx: 'shotgun' },
  doubleBarrel: { name: 'Double-barrel', cd: 1.0, dmg: 1, speed: 340, range: 90, pellets: 7, spread: 0.3, knock: 160, silent: false, shake: 2.6, auto: true, burst: 2, burstGap: 0.12, sfx: 'double-barrel' },
  silenced: { name: 'Silenced pistol', cd: 0.3, dmg: 1, speed: 420, range: 250, pellets: 1, spread: 0, knock: 25, silent: true, unawareX2: true, shake: 0.3, auto: true, sfx: 'silenced-shot' },
  smg: { name: 'Silenced SMG', cd: 0.1, dmg: 0.5, speed: 420, range: 210, pellets: 1, spread: 0.04, knock: 12, silent: true, unawareX2: true, shake: 0.25, auto: true, sfx: 'smg-silenced' },
  grenade: { name: 'Grenade launcher', cd: 0.9, dmg: 3, speed: 170, range: 400, pellets: 1, spread: 0, knock: 0, silent: false, shake: 1.2, auto: true, lob: { fuse: 1.2, r: 32, vy: -170 }, sfx: 'grenade-launch' },
  cluster: { name: 'Cluster launcher', cd: 1.0, dmg: 2, speed: 170, range: 400, pellets: 1, spread: 0, knock: 0, silent: false, shake: 1.2, auto: true, lob: { fuse: 1.2, r: 20, vy: -170, cluster: 3 }, sfx: 'grenade-launch' },
  // Patch's kit (requests 116-119): no projectile. jolt: the hold it puts on an ordinary zombie / an
  // elite (s; bosses only flash), ahead/up: the reach box from her chest, ring: Code Blue's radius
  // both ways. reach: how close the bots get before they fire (tools/route-brain.js, boss-brain.js).
  defib: { name: 'Hacked defibrillator', cd: 0.3, dmg: 1.5, speed: 0, range: 100, reach: 100, pellets: 1, spread: 0, knock: 0, silent: false, shake: 0.6, auto: true, paddles: true, jolt: { hold: 0.25, elite: 0.15, ahead: 100, up: 45 }, sfx: 'defib-jolt' },
  codeBlue: { name: 'Code Blue', cd: 0.8, dmg: 2.5, speed: 0, range: 70, reach: 70, pellets: 1, spread: 0, knock: 90, silent: false, shake: 1.4, auto: true, paddles: true, jolt: { hold: 0.6, elite: 0.3, ring: 70, up: 45 }, sfx: 'code-blue' },
  revolver: { name: 'Revolver and machine pistol', cd: 0.5, dmg: 1, speed: 400, range: 220, pellets: 1, spread: 0.03, knock: 40, silent: false, shake: 0.8, auto: true, burst: 3, burstGap: 0.07, sfx: 'revolver' },
  leverRifle: { name: 'Lever-action rifle', cd: 0.8, dmg: 2, speed: 460, range: 300, pellets: 1, spread: 0, knock: 70, silent: false, shake: 1.6, auto: true, pierce: 9, sfx: 'lever-rifle' },
  armLaser: { name: 'Arm laser', cd: 0.35, dmg: 1, speed: 600, range: 260, pellets: 1, spread: 0, knock: 20, silent: false, shake: 0.5, auto: true, pierce: 9, laser: true, sfx: 'arm-laser' },
  arcZapper: { name: 'Arc zapper', cd: 0.55, dmg: 1, speed: 0, range: 130, pellets: 1, spread: 0, knock: 30, silent: false, shake: 0.7, auto: true, chain: 3, sfx: 'arc-zap' },
  claw: { name: 'Claw swipe', cd: 0.34, dmg: 2, speed: 0, range: 24, pellets: 1, spread: 0, knock: 90, silent: true, shake: 0.8, auto: true, melee: 24, heal: 1, sfx: 'claw-swipe' },
  bats: { name: 'Bat swarm', cd: 0.6, dmg: 1, speed: 150, range: 120, pellets: 3, spread: 0.5, knock: 20, silent: true, shake: 0.4, auto: true, homing: true, heal: 1, sfx: 'bat-swarm' },
};

// Found heavy weapons take over Fire until empty (then an empty click).
export const HEAVY = {
  flamethrower: { name: 'Flamethrower', ammo: 6, unit: 's', reach: 52, dps: 4, sfx: 'flamethrower' },
  rocket: { name: 'Rocket launcher', ammo: 3, unit: '', cd: 0.8, speed: 230, r: 48, sfx: 'rocket-launch' },
};

export const HEROES = {
  deuce: {
    id: 'deuce', name: 'Deuce', hearts: 4, weapon: 'pistols', alt: 'cannons', special: 'roll', specialCd: 3, voice: 'm',
    color: '#7a4a2a', accent: '#d9a066', skin: '#e0ac7a', hair: '#2a1a10',
    lines: { out: 'Showtime, baby.', rescued: 'About time. I was getting bored.', overload: "Encore's on me!" },
    quips: ["Too easy.", "Now that's entertainment.", "Somebody call my agent."], // text-only pop-ins after a big moment (m5)
    bio: 'Cocky ex-stuntman. Brown leather jacket, quiff.',
  },
  mags: {
    id: 'mags', name: 'Mags', hearts: 5, weapon: 'shotgun', alt: 'doubleBarrel', special: 'slam', specialCd: 6, voice: 'f',
    color: '#e07020', accent: '#ffd23f', skin: '#c98b5e', hair: '#5a2a18',
    lines: { out: 'My building. My rules.', rescued: 'Hand me something loud.', overload: "This floor's condemned." },
    quips: ["Out of my building.", "That's coming out of your deposit.", "Mop's in the closet."], // text-only pop-ins after a big moment (m5)
    bio: 'Building maintenance chief. Orange overalls, tool belt.',
  },
  whisper: {
    id: 'whisper', name: 'Whisper', hearts: 4, weapon: 'silenced', alt: 'smg', special: 'smoke', specialCd: 10, voice: 'f',
    color: '#8a8f9c', accent: '#a8222c', skin: '#f0c8a0', hair: '#121a2e',
    lines: { out: 'Quietly, now.', rescued: 'Saw you on camera. Thanks.', overload: "Sorry. This one's loud." },
    quips: ["...Oops.", "Nobody saw that.", "Silence is golden."], // text-only pop-ins after a big moment (m5)
    quipsCalm: ["Nobody saw that.", "Silence is golden.", "Clean."], // a quiet room clear ("...Oops." is for a blast)
    bio: 'Quiet security analyst. Grey suit, red tie.',
  },
  kaboom: {
    id: 'kaboom', name: 'Kaboom', hearts: 4, weapon: 'grenade', alt: 'cluster', special: 'breach', specialCd: 1, charges: 2, voice: 'm',
    color: '#e0c020', accent: '#7a5a2a', skin: '#c98b5e', hair: '#2a1a10',
    lines: { out: 'Fire in the hole!', rescued: 'Any more of those drums?', overload: "Now THAT'S a blast!" },
    quips: ["Beautiful.", "Do it again!", "Smell that? Victory."], // text-only pop-ins after a big moment (m5)
    bio: 'Demolitions expert. Yellow hard hat, bandolier.',
  },
  patch: {
    id: 'patch', name: 'Patch', hearts: 4, weapon: 'defib', alt: 'codeBlue', special: 'patch', specialCd: 1, voice: 'f',
    color: '#2a9a9a', accent: '#ffffff', skin: '#8a5a3a', hair: '#1a1010',
    lines: { out: 'Try not to bleed.', rescued: 'Who\'s hurt? Everyone? Great.', overload: 'Do not resuscitate.' },
    quips: ["Clear. Breathe.", "Doctor's orders.", "Nobody needs stitches. Good."], // text-only pop-ins after a big moment (m5)
    bio: 'Paramedic. Teal scrubs, white cross.',
  },
  nick: {
    id: 'nick', name: 'Nick', fullName: 'Nick "Bare Knuckles" Kowalczyk', hearts: 5, weapon: 'revolver', alt: 'leverRifle', special: 'elbow', specialCd: 6, voice: 'm', barefoot: true,
    color: '#e8e0d0', accent: '#3a2a1a', skin: '#e0ac7a', hair: '#2a1a10',
    lines: { out: 'Giddy-up, deadheads!', rescued: 'Giddy-up, deadheads!', overload: 'Happy trails, deadheads!', yelp: 'Ow! Glass!' },
    quips: ["Book 'em.", "That's a citation.", "Yee-haw."], // text-only pop-ins after a big moment (m5)
    bio: 'Barefoot off-duty cop, hates heights, talks to himself.',
  },
  unit9: {
    id: 'unit9', name: 'UNIT-9', hearts: 5, weapon: 'armLaser', alt: 'arcZapper', special: 'shield', specialCd: 15, voice: 'r', noVents: true, robot: true, acidProof: true,
    color: '#9ac8e8', accent: '#e03030', skin: '#9ac8e8', hair: '#5a6a7a',
    lines: { out: 'Commencing patrol. Have a nice day.', rescued: 'Power restored. Hello, friend.', overload: 'Warranty void. Goodbye, friend.' },
    quips: ["Threat resolved.", "Floor tidy.", "Please remain calm."], // text-only pop-ins after a big moment (m5)
    bio: 'Polite old lab security robot, slightly glitchy.',
  },
  vesper: {
    id: 'vesper', name: 'Vesper', fullName: 'Countess Vesper', hearts: 4, weapon: 'claw', alt: 'bats', special: 'mist', specialCd: 6, voice: 'f', noFood: true, // issue #19: snacks and medkits don't heal her (she heals only by feeding)
    color: '#1a1020', accent: '#a8222c', skin: '#e8dce8', hair: '#120a14',
    lines: { out: 'How tedious. Lead on.', rescued: 'Three centuries, and *this* wakes me?', overload: 'Remember me... dramatically.' },
    quips: ["Crude, but effective.", "Darling, please.", "Next."], // text-only pop-ins after a big moment (m5)
    bio: '300-year-old vampire, bored and dramatic.',
  },
};

export const STARTING_CREW = ['deuce', 'mags', 'whisper'];
export const SECRET = ['nick', 'unit9', 'vesper'];
// Issue #14: hand grenades, carried by a crew member (saved with them, dropped on death like keys)
export const GRENADE_MAX = 3;
export const GRENADE_COST = 30;          // the Workshop's price for one (tools/balance.mjs)
export const CRATE_GRENADE = 0.15;      // the share of supply crates that hold one too
export const crateGrenade = (seed, id) => (hash(seed >>> 0, 'grenade', String(id)) % 1000) / 1000 < CRATE_GRENADE;
export const SPECIAL_NAMES = { roll: 'Roll', slam: 'Slam', smoke: 'Smoke', breach: 'Breach', patch: 'Patch up', elbow: 'Elbow drop', shield: 'Overcharge', mist: 'Mist dash' };

// Between-run progress the game reads (the Workshop / slot code sets it:
// progress.load(slot), or the setters one by one).
export const progress = {
  alt: {},                   // heroId -> true when the alternate is chosen
  altOwned: {},              // heroId -> bought
  crewTypes: [],              // unlocked Workshop crew types (kaboom, patch)
  found: { nick: false, unit9: false, vesper: false },
  kit: { heart: false, medkit: false, fourth: false },
  deadMansOn: true,
  load(slot) {
    if (!slot) return;
    const u = slot.unlocks || {};
    this.altOwned = Object.fromEntries((u.weapons || []).map((h) => [h, true]));
    if (u.altChosen) this.alt = { ...u.altChosen };
    this.crewTypes = (u.crew || []).slice();
    this.kit = { heart: false, medkit: false, fourth: false, ...(u.kit || {}) };
    this.found = { nick: false, unit9: false, vesper: false, ...(slot.found || {}) };
    if (u.deadMansOn !== undefined) this.deadMansOn = !!u.deadMansOn;
  },
  // The Workshop: the alternate of `hero` is owned (on) or not. Not owned:
  // every crew entry of that hero goes back to the signature weapon. The
  // crew card picks per entry (crew.weapon 'sig' | 'alt').
  setAlternate(hero, on = true) {
    this.altOwned[hero] = !!on;
    if (!on) for (const t of liveTowers) for (const c of t.crew) if (c.hero === hero) c.weapon = 'sig';
    return !!on;
  },
  // Debug / tests: own it and switch every entry of that hero to it.
  useAlternate(hero, on = true) {
    if (on) this.altOwned[hero] = true;
    this.alt[hero] = !!on;
    for (const t of liveTowers) for (const c of t.crew) if (c.hero === hero) c.weapon = on ? 'alt' : 'sig';
    return !!on;
  },
  // Every hero type a rescue may be: starting three, bought types, found secrets.
  rescueTypes() {
    return [...STARTING_CREW, ...['kaboom', 'patch'].filter((h) => this.crewTypes.includes(h)), ...['nick', 'unit9', 'vesper'].filter((h) => this.found[h])];
  },
  maxHearts(hero) { return (HEROES[hero].hearts + (this.kit.heart ? 1 : 0)) * 2; },
};
export const liveTowers = new Set();
export const crew = { setAlternate: (h, on) => progress.setAlternate(h, on), useAlternate: (h, on) => progress.useAlternate(h, on) };
export const setAlternate = (h, on) => progress.setAlternate(h, on);

export const maxHeartsOf = (c) => c.maxHearts ?? HEROES[c.hero].hearts * 2;
export function weaponOf(crewEntry) {
  const h = HEROES[crewEntry.hero];
  return WEAPONS[crewEntry.weapon === 'alt' ? h.alt : h.weapon];
}
export function weaponIdOf(crewEntry) {
  const h = HEROES[crewEntry.hero];
  return crewEntry.weapon === 'alt' ? h.alt : h.weapon;
}

// A crew entry of a hero type (a newcomer gets their own name and look from newcomers.js).
export function newCrewMember(heroId, n) {
  const h = HEROES[heroId];
  return {
    id: `c${n}`, hero: heroId, name: h.name,
    hearts: progress.maxHearts(heroId), maxHearts: progress.maxHearts(heroId), weapon: progress.alt[heroId] ? 'alt' : 'sig', status: 'ready', keys: [], heavy: null,
    charges: h.charges || 0, patchFloor: null, medkit: false, deadMans: true,
  };
}
