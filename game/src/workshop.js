// workshop.js: the Roof Workshop's catalogue and prices (20 purchases), and
// what the menus say about each hero. DOM-free.
// Prices (the way back, with kill pay; checked by tools/balance.mjs): a beaten
// Short tower buys 5 or 6; everything costs ~3,370, about a beaten Tall tower
// plus 2-3 Skyscraper tries; the next cheapest is never past a Short run.
import { GRENADE_MAX, GRENADE_COST, HEROES } from './crew.js';
export const HERO_INFO = {
  deuce: { name: 'Deuce', hearts: 4, sig: 'Dual pistols', alt: 'Twin hand cannons', altText: 'Slow, heavy, pierces one', special: 'Roll', specialText: 'Dodge through enemies, untouchable (3 s)', bio: 'Cocky ex-stuntman. Brown leather jacket, quiff.', takedown: 'Heel drop', takedownText: 'a flip into a heel-drop', role: 'Ex-stuntman', voice: 'm' },
  mags: { name: 'Mags', hearts: 5, sig: 'Pump shotgun', alt: 'Double-barrel', altText: 'Two-shot burst, wider spread', special: 'Slam', specialText: 'Shoulder charge that breaks doors (6 s)', bio: 'Building maintenance chief. Orange overalls, tool belt.', takedown: 'Wrench', takedownText: 'a pipe-wrench clonk', role: 'Maintenance chief', voice: 'f' },
  whisper: { name: 'Whisper', hearts: 4, sig: 'Silenced pistol', alt: 'Silenced SMG', altText: 'Silent, automatic, lighter', special: 'Smoke', specialText: 'Zombies lose track of her for 3 s (10 s)', bio: 'Quiet security analyst. Grey suit, red tie.', takedown: 'Pistol-whip', takedownText: 'a quiet pistol-whip', role: 'Security analyst', voice: 'f' },
  kaboom: { name: 'Kaboom', hearts: 4, sig: 'Grenade launcher', alt: 'Cluster launcher', altText: 'Splits into 3 small blasts', special: 'Breach charge', specialText: 'Blow a hole and drop a floor (2 a life)', bio: 'Demolitions expert. Yellow hard hat, bandolier.', takedown: 'Headbutt', takedownText: 'a hard-hat headbutt', role: 'Demolitions expert', voice: 'm' },
  patch: { name: 'Patch', hearts: 4, sig: 'Hacked defibrillator', sigText: 'Jolts the nearest zombie close in front: it stalls a beat. Short range: stay close', alt: 'Code Blue', altText: 'A shock ring all round her that throws them back. Short range: stay close', special: 'Patch up', specialText: 'Heals Patch 2 hearts (once a floor)', bio: 'Paramedic. Teal scrubs, white cross.', takedown: 'Defib', takedownText: '"Clear!" and a zap', role: 'Paramedic', voice: 'f' },
  nick: { name: 'Nick', hearts: 5, sig: 'Revolver + machine pistol', alt: 'Lever-action rifle', altText: 'Slow, pierces a row', special: 'Elbow drop', specialText: 'A jumping slam that stuns a group (6 s)', bio: 'Barefoot off-duty cop who hates heights and talks to himself.', takedown: 'Haymaker', takedownText: 'one bare-knuckle haymaker', role: 'Off-duty cop', voice: 'm' },
  unit9: { name: 'UNIT-9', hearts: 5, sig: 'Arm laser', alt: 'Arc zapper', altText: 'Chains to 3 enemies', special: 'Overcharge', specialText: 'A shield that blocks all damage for 3 s (15 s). No vents.', bio: 'Polite old lab security robot, slightly glitchy. Immune to acid.', takedown: 'Crush grip', takedownText: 'a clamp-and-crush grip', role: 'Lab security robot', voice: 'r' },
  vesper: { name: 'Countess Vesper', hearts: 4, sig: 'Claw swipe', alt: 'Bat swarm', altText: 'Short-range homing bats; kills heal', special: 'Mist dash', specialText: 'Pass through one ordinary door, untouchable (6 s)', bio: '300-year-old vampire, bored and dramatic. Snacks and medkits do nothing for her: she heals only by feeding (kills).', takedown: 'Bite', takedownText: 'a quick bite that heals half a heart', role: '300-year-old vampire', voice: 'f' },
};
export const HERO_ORDER = ['deuce', 'mags', 'whisper', 'kaboom', 'patch', 'nick', 'unit9', 'vesper'];

export const TABS = ['Weapons', 'Crew', 'Sensors', 'Overload', 'Kit'];
const W = (hero, cost) => ({ id: `weapon-${hero}`, tab: 'Weapons', hero, cost, icon: `weapon-${hero}`, name: HERO_INFO[hero].alt, text: `${HERO_INFO[hero].name}'s alternate: ${HERO_INFO[hero].altText[0].toLowerCase()}${HERO_INFO[hero].altText.slice(1)}.` });
export const CATALOGUE = [
  W('deuce', 90), W('mags', 90), W('whisper', 90), W('kaboom', 160), W('patch', 160), W('nick', 220),
  { ...W('unit9', 300), needs: 'unit9' }, { ...W('vesper', 300), needs: 'vesper' },
  { id: 'crew-kaboom', tab: 'Crew', hero: 'kaboom', cost: 120, icon: 'crew-kaboom', name: 'Kaboom', text: 'Demolitions expert joins the crew: grenade launcher, breach charges.' },
  { id: 'crew-patch', tab: 'Crew', hero: 'patch', cost: 200, icon: 'crew-patch', name: 'Patch', text: 'Paramedic joins the crew: a hacked defibrillator (short range: stay close), heals 2 hearts once a floor.' },
  { id: 'sensor-2', tab: 'Sensors', level: 2, cost: 80, icon: 'sensor-mk2', name: 'Sensor Mk II', text: 'Also records the rooms next to what they saw, through the walls.' },
  { id: 'sensor-3', tab: 'Sensors', level: 3, cost: 240, icon: 'sensor-mk3', name: 'Sensor Mk III', text: "Records the whole floor's layout once you step on it." },
  { id: 'sensor-4', tab: 'Sensors', level: 4, cost: 380, icon: 'sensor-mk4', name: 'Sensor Mk IV', text: 'Shows hidden rooms and vents on every floor you visit.' },
  { id: 'sensor-5', tab: 'Sensors', level: 5, cost: 450, icon: 'sensor-mk5', name: 'Sensor Mk V', text: 'Sees behind locked doors, and which rooms hold a trapped survivor.' },
  { id: 'overload-1', tab: 'Overload', level: 1, cost: 120, icon: 'overload-bigger-bang', name: 'Bigger Bang', text: 'The Overload blast reaches half as far again.' },
  { id: 'overload-2', tab: 'Overload', level: 2, cost: 280, icon: 'overload-deep-pulse', name: 'Deep Pulse', text: 'The final scan also records the floors above and below.' },
  { id: 'overload-3', tab: 'Overload', level: 3, cost: 450, icon: 'overload-dead-mans-switch', name: "Dead Man's Switch", text: 'A survivor who dies in a fight Overloads automatically. Off switch on the crew card.' },
  { id: 'kit-heart', tab: 'Kit', kit: 'heart', cost: 340, icon: 'kit-heart', name: 'Extra heart', text: '+1 heart for every hero.' },
  { id: 'kit-medkit', tab: 'Kit', kit: 'medkit', cost: 100, icon: 'kit-medkit', name: 'Medkit', text: 'Every life starts with a medkit.' },
  { id: 'kit-fourth', tab: 'Kit', kit: 'fourth', cost: 450, icon: 'kit-fourth', name: 'Fourth survivor', text: 'Towers start with 4 survivors, not 3.' },
  // issue #14: bought again and again, one at a time, for the survivor picked on the Roof (up to 3 each)
  { id: 'kit-grenade', tab: 'Kit', consumable: 'grenade', cost: GRENADE_COST, icon: 'kit-grenade', name: 'Grenade', text: `A hand grenade for the survivor picked on the Roof.` },
];

// Issue #9: the Roof's vending machine: supplies for a heart (two half-hearts) for the survivor picked on the
// Roof (tools/balance.mjs checks the price). Vesper can't eat (issue #19).
export const VEND_COST = 5; // a half heart (review round 2: a press heals up to a heart and costs 5 for each half healed)
export const vendHalves = (c) => Math.min(2, (c.maxHearts ?? HEROES[c.hero].hearts * 2) - c.hearts);
export function vendBlocker(c, wallet) {
  if (!c) return 'Pick a survivor';
  if (HEROES[c.hero]?.noFood) return `${c.name}: not for me`;
  const max = c.maxHearts ?? HEROES[c.hero].hearts * 2;
  if (c.hearts >= max) return `${c.name} is at full health`;
  if (wallet < VEND_COST) return `Need ${VEND_COST - wallet} more`; // (one half heart at least)
  return null;
}
export function owned(slot, it) {
  const u = slot.unlocks;
  if (it.consumable) return false;
  if (it.tab === 'Weapons') return u.weapons.includes(it.hero);
  if (it.tab === 'Crew') return u.crew.includes(it.hero);
  if (it.tab === 'Sensors') return u.sensor >= it.level;
  if (it.tab === 'Overload') return u.overload >= it.level;
  if (it.tab === 'Kit') return !!u.kit[it.kit];
  return false;
}
// shown at all (secret heroes' weapons once found)
export function visible(slot, it) { return !it.needs || !!slot.found[it.needs]; }
// why it can't be bought yet (null when it can)
export function blocker(slot, it, wallet, who = null) {
  if (it.consumable) { // a grenade: for the survivor picked on the Roof
    if (!who) return 'Pick a survivor on the Roof';
    if ((who.grenades || 0) >= GRENADE_MAX) return `${who.name} ${GRENADE_MAX}/${GRENADE_MAX}, full`;
    return wallet < it.cost ? `Need ${it.cost - wallet} more` : null;
  }
  if (owned(slot, it)) return 'Owned';
  if ((it.tab === 'Sensors' || it.tab === 'Overload') && it.level > (it.tab === 'Sensors' ? slot.unlocks.sensor : slot.unlocks.overload) + 1) return 'Buy the one before first';
  if (wallet < it.cost) return `Need ${it.cost - wallet} more`;
  return null;
}
export function buy(slot, it, who = null) {
  const u = slot.unlocks;
  if (it.consumable) { if (who) who.grenades = Math.min(GRENADE_MAX, (who.grenades || 0) + 1); slot.supplies -= it.cost; return; }
  if (it.tab === 'Weapons') u.weapons.push(it.hero);
  else if (it.tab === 'Crew') u.crew.push(it.hero);
  else if (it.tab === 'Sensors') u.sensor = it.level;
  else if (it.tab === 'Overload') u.overload = it.level;
  else if (it.tab === 'Kit') u.kit[it.kit] = true;
  slot.supplies -= it.cost;
}
// The cheapest thing that could be bought next (visible, not owned, its
// predecessor owned): the Workshop's "Next:" line, and tools/balance.mjs.
export function nextBuy(slot) {
  return CATALOGUE.filter((it) => !it.consumable && visible(slot, it) && !owned(slot, it) && !(blocker(slot, it, Infinity))).sort((a, b) => a.cost - b.cost)[0] || null;
}
export const affordable = (slot) => CATALOGUE.some((it) => !it.consumable && visible(slot, it) && !blocker(slot, it, slot.supplies));
// heroes this slot can start with
export function unlockedHeroes(slot) {
  const out = ['deuce', 'mags', 'whisper', ...slot.unlocks.crew];
  for (const k of ['nick', 'unit9', 'vesper']) if (slot.found[k]) out.push(k);
  return out;
}
