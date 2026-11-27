// crew.js: hero definitions, weapons, the roster. DOM-free.
export const WEAPONS = {
  pistols: { name: 'Dual pistols', cd: 0.14, dmg: 1, speed: 380, range: 230, pellets: 1, spread: 0, knock: 40, silent: false, shake: 0.6, alternate: true, auto: true },
  shotgun: { name: 'Pump shotgun', cd: 0.72, dmg: 1, speed: 340, range: 96, pellets: 6, spread: 0.18, knock: 150, silent: false, shake: 2.2, auto: true },
  silenced: { name: 'Silenced pistol', cd: 0.3, dmg: 1, speed: 420, range: 250, pellets: 1, spread: 0, knock: 25, silent: true, unawareX2: true, shake: 0.3, auto: true },
};

export const HEROES = {
  deuce: {
    id: 'deuce', name: 'Deuce', hearts: 4, weapon: 'pistols', special: 'roll', specialCd: 3, voice: 'm',
    color: '#7a4a2a', accent: '#d9a066', skin: '#e0ac7a', hair: '#2a1a10',
    lines: { out: 'Showtime, baby.', rescued: 'About time. I was getting bored.', overload: "Encore's on me!" },
    bio: 'Cocky ex-stuntman. Brown leather jacket, quiff.',
  },
  mags: {
    id: 'mags', name: 'Mags', hearts: 5, weapon: 'shotgun', special: 'slam', specialCd: 6, voice: 'f',
    color: '#e07020', accent: '#ffd23f', skin: '#c98b5e', hair: '#5a2a18',
    lines: { out: 'My building. My rules.', rescued: 'Hand me something loud.', overload: "This floor's condemned." },
    bio: 'Building maintenance chief. Orange overalls, tool belt.',
  },
  whisper: {
    id: 'whisper', name: 'Whisper', hearts: 4, weapon: 'silenced', special: 'smoke', specialCd: 10, voice: 'f',
    color: '#8a8f9c', accent: '#a8222c', skin: '#f0c8a0', hair: '#121a2e',
    lines: { out: 'Quietly, now.', rescued: 'Saw you on camera. Thanks.', overload: "Sorry. This one's loud." },
    bio: 'Quiet security analyst. Grey suit, red tie.',
  },
};

export const STARTING_CREW = ['deuce', 'mags', 'whisper'];

export function newCrewMember(heroId, n, sameCount = 0) {
  const h = HEROES[heroId];
  return {
    id: `c${n}`, hero: heroId, name: sameCount ? `${h.name} ${'I'.repeat(sameCount + 1)}` : h.name,
    hearts: h.hearts * 2, weapon: 'sig', status: 'ready', keys: [], heavy: null, charges: 0,
    patchFloor: null, medkit: false, deadMans: false,
  };
}
