// arsenal.js: the 26 found weapons (the Arsenal): what each one is, its tier,
// ammo, noise and Gun Rack line, and where a tower puts them. DOM-free (the
// placement runs inside towergen in Node too).
//
// Placement uses streams of its own, after every floor is built, so the floor
// draws are untouched (old saves rebuild the same floors):
//   the tower's pool   hash(seed, 'arsenal')
//   a floor's spots    hash(seed, 'arsenal', floor, reroll)
// It only writes weapon fields: fd.items of kind 'heavy' (type = weapon id),
// what a gun locker holds (q.heavy), a rescued survivor's hand-over
// (fd.survivors[i].weapon), the siege's reward (fd.siege.reward), and
// fd.arsenal (the list of spots, for the map and gen-check). varyArsenal then
// takes out the repeats (towers with arms: 1; issue #21).
import { Rng, hash } from './rng.js';
import { FLOOR_W } from './consts.js';
import { buildGraph, regionAt } from './graph.js';

export const TIERS = ['common', 'uncommon', 'rare', 'legendary'];
export const TIER_COLOUR = { common: '#8a8f9c', uncommon: '#7bd84a', rare: '#4f78b8', legendary: '#ffd23f' };
// the first zone (0-based) a tier turns up in
export const TIER_ZONE = { common: 0, uncommon: 1, rare: 2, legendary: 3 };

// unit: 'shots' (a count), 's' (seconds of fuel, used 0.1 at a time), 'kills'
// (melee: breaks after N kills). noise: 'silent' (wakes nothing), 'quiet'
// (its own room), 'loud' (its room and the rooms either side).
// zones: 1-based zones it can be found in (default: from its tier on).
export const ARSENAL = {
  'fire-axe': { name: 'Fire axe', short: 'Fire axe', tier: 'common', ammo: 8, unit: 'kills', noise: 'silent', kind: 'melee', reach: 22, desc: 'Break glass in case of undead. Knocks on doors very quietly.' },
  'golf-driver': { name: 'Golf driver', short: 'Golf driver', tier: 'common', ammo: 10, unit: 'kills', noise: 'quiet', kind: 'melee', reach: 24, desc: 'Fore! A long drive down the hall, through anyone in the way.' },
  'staple-gun': { name: 'Office staple gun', short: 'Staple gun', tier: 'common', ammo: 40, unit: 'shots', noise: 'silent', kind: 'staples', desc: 'Memo to the dead: you have been stapled. Please file accordingly.' },
  // issue #6: the nail gun took the leaf blower's place (and slot: towers pick the same spots); old saves' blowers become nail guns (LEGACY)
  'nail-gun': { name: 'Framing nail gun', short: 'Nail gun', tier: 'common', ammo: 30, unit: 'shots', noise: 'quiet', kind: 'nails', desc: 'Quick, quiet, thirty-penny. Stand one against a wall and it stays there a while.' },
  extinguisher: { name: 'Fire extinguisher', short: 'Extinguisher', tier: 'common', ammo: 3, unit: 's', noise: 'quiet', kind: 'extinguisher', desc: 'Pull pin, aim low. They moonwalk, they pile up. The empty has plans of its own.' },
  'cork-cannon': { name: 'Champagne cork cannon', short: 'Cork cannon', tier: 'common', zones: [1], ammo: 6, unit: 'shots', noise: 'loud', kind: 'cork', desc: 'The party is over. The corks did not get the memo.' },
  'sawed-off': { name: 'Sawed-off double', short: 'Sawed-off', tier: 'common', ammo: 8, unit: 'shots', noise: 'loud', kind: 'sawedoff', desc: 'Two barrels, short temper, zero small talk.' },
  crossbow: { name: 'Crossbow', short: 'Crossbow', tier: 'uncommon', ammo: 6, unit: 'shots', noise: 'silent', kind: 'crossbow', desc: 'Old school. No bang, no echo, and it sticks the landing.' },
  'flare-gun': { name: 'Flare gun', short: 'Flare gun', tier: 'uncommon', ammo: 4, unit: 'shots', noise: 'loud', kind: 'flare', desc: 'Lights up a dark room like a stadium encore. Encore not included.' },
  'pizza-cutter': { name: 'Pizza-cutter disc launcher', short: 'Pizza cutter', tier: 'uncommon', ammo: 8, unit: 'shots', noise: 'quiet', kind: 'disc', desc: 'Thirty minutes or less. Extra slices at no charge.' },
  'tennis-cannon': { name: 'Tennis-ball cannon', short: 'Tennis gun', tier: 'uncommon', zones: [3, 4], ammo: 15, unit: 'shots', noise: 'quiet', kind: 'tennis', desc: 'Found by the hotel courts. Love-all to the dead. Advantage: you.' },
  'bowling-launcher': { name: 'Bowling ball launcher', short: 'Bowling gun', tier: 'uncommon', ammo: 3, unit: 'shots', noise: 'loud', kind: 'bowling', desc: 'League night, every night. Strike! Spare nobody.' },
  'big-iron': { name: 'Big iron revolver', short: 'Big iron', tier: 'uncommon', ammo: 6, unit: 'shots', noise: 'loud', kind: 'bigiron', desc: 'Six slow shots, one long stare, no second opinions.' },
  'acid-squirter': { name: 'Acid squirter', short: 'Acid sprayer', tier: 'uncommon', zones: [3, 4, 5], ammo: 5, unit: 's', noise: 'quiet', kind: 'acid', desc: 'Bottled bloater. Shake well. Your own puddles never bite you.' },
  'harpoon-gun': { name: 'Harpoon gun', short: 'Harpoon gun', tier: 'rare', ammo: 3, unit: 'shots', noise: 'loud', kind: 'harpoon', twoHanded: true, desc: 'Reel them in, nice and slow. Throw nothing back.' },
  'super-soaker': { name: 'Holy-water super-soaker', short: 'Holy soaker', tier: 'rare', ammo: 6, unit: 's', noise: 'quiet', kind: 'soaker', noVesper: true, desc: 'Summer camp water fight, blessed twice. Vesper will not touch it.' },
  'freeze-ray': { name: 'Freeze ray', short: 'Freeze ray', tier: 'rare', zones: [3], ammo: 6, unit: 'shots', noise: 'quiet', kind: 'freeze', desc: 'A lab prototype. Chill them out, then break them up.' },
  'fire-hose': { name: 'Fire hose', short: 'Fire hose', tier: 'rare', ammo: 6, unit: 's', noise: 'loud', kind: 'hose', twoHanded: true, desc: 'Ladder company issue. Hold on with both hands and lean in.' },
  'gravity-grenade': { name: 'Gravity grenade', short: 'Gravity nade', tier: 'rare', ammo: 2, unit: 'shots', noise: 'loud', kind: 'gravity', desc: 'Everybody into the pool. Then the pool goes pop.' },
  chainsaw: { name: 'Chainsaw', short: 'Chainsaw', tier: 'rare', ammo: 8, unit: 's', noise: 'loud', kind: 'chainsaw', twoHanded: true, melee: true, reach: 24, desc: 'Some assembly required. Disassembly guaranteed.' },
  saxophone: { name: 'Saxophone blaster', short: 'Saxophone', tier: 'legendary', ammo: 5, unit: 'shots', noise: 'loud', kind: 'sax', twoHanded: true, desc: 'One smooth solo on a rainy rooftop. The whole room goes flat.' },
  'mini-gun': { name: 'Mini-gun', short: 'Mini-gun', tier: 'legendary', ammo: 6, unit: 's', noise: 'loud', kind: 'minigun', twoHanded: true, desc: 'Hand-held, barely. Six seconds of pure training montage.' },
  boombox: { name: 'Boombox', short: 'Boombox', tier: 'legendary', ammo: 3, unit: 'shots', noise: 'loud', kind: 'boombox', twoHanded: true, desc: 'Set it down and crank it. Nobody dead can resist that bassline.' },
  'one-liner': { name: 'The One-Liner', short: 'One-Liner', tier: 'legendary', ammo: 1, unit: 'shots', noise: 'loud', kind: 'oneliner', desc: 'Make it count. Then say something cool.' },
  flamethrower: { name: 'Flamethrower', short: 'Flamethrower', tier: 'rare', ammo: 6, unit: 's', noise: 'loud', kind: 'flame', env: 'flamethrower', desc: 'Barbecue season, every season. Lights drums from a safe-ish distance.' },
  rocket: { name: 'Rocket launcher', short: 'Rockets', tier: 'rare', ammo: 3, unit: 'shots', noise: 'loud', kind: 'rocket', env: 'rocket-launcher', desc: 'For when the problem is the room. Mind the blast.' },
};
export const ARSENAL_IDS = Object.keys(ARSENAL);
// weapons that were replaced: an old save's id -> the one that took its place (issue #6)
export const LEGACY = { 'leaf-blower': 'nail-gun' };
export const currentId = (id) => LEGACY[id] || id;
// the order the Gun Rack and the Sound Check list them in (the design's table)
export const RACK_ORDER = ARSENAL_IDS.slice();
export const weaponDef = (id) => ARSENAL[id] || null;
export const sfxOf = (id) => (id === 'flamethrower' ? 'flamethrower' : id === 'rocket' ? 'rocket-launch' : `arsenal-${id}`);
export const isMelee = (id) => ARSENAL[id]?.kind === 'melee' || !!ARSENAL[id]?.melee;
export const zonesOf = (id) => {
  const w = ARSENAL[id];
  if (w.zones) return w.zones;
  const z0 = TIER_ZONE[w.tier];
  return [1, 2, 3, 4, 5].filter((z) => z - 1 >= z0);
};
// can this weapon turn up on a floor of this (0-based) zone, at this kind of spot?
export function allowedAt(id, zone, spot = 'locker') {
  const w = ARSENAL[id];
  if (!w || !zonesOf(id).includes(zone + 1)) return false;
  if (spot === 'atrium' && w.tier === 'legendary') return false; // the Atrium never gives a legendary
  return true;
}
// how the HUD and prompts show ammo: "x8" for kills, seconds as a bar, else a count
export function ammoText(id, ammo) {
  const w = ARSENAL[id];
  if (!w) return '';
  if (w.unit === 'kills') return `×${Math.max(0, Math.ceil(ammo))}`;
  if (w.unit === 's') return `${Math.max(0, Math.ceil(ammo))}s`;
  return String(Math.max(0, Math.ceil(ammo)));
}

// ---------------------------------------------------------------- placement
// The tower's pool: 10-14 of the 26, always 2 or more rares, enough commons
// for the top floors and uncommons for the offices.
export function towerPool(seed) {
  const rng = new Rng(hash(seed, 'arsenal'));
  const of = (t) => ARSENAL_IDS.filter((id) => ARSENAL[id].tier === t);
  const n = rng.int(10, 14);
  const take = (list, k) => rng.shuffle(list.slice()).slice(0, k);
  const pool = new Set([...take(of('common'), rng.int(3, 4)), ...take(of('uncommon'), rng.int(3, 4)), ...take(of('rare'), rng.int(2, 3)), ...take(of('legendary'), rng.int(1, 2))]);
  // a zone-1 common other than the cork cannon, so the penthouse always has one
  if (![...pool].some((id) => ARSENAL[id].tier === 'common' && id !== 'cork-cannon')) pool.add(rng.pick(of('common').filter((id) => id !== 'cork-cannon')));
  const rest = rng.shuffle(ARSENAL_IDS.filter((id) => !pool.has(id)));
  while (pool.size < n && rest.length) pool.add(rest.pop());
  return ARSENAL_IDS.filter((id) => pool.has(id));
}

// tier weights by zone (0-based): deeper floors lean to the good stuff
const WEIGHT = { common: [6, 4, 3, 2, 2], uncommon: [0, 5, 4, 3, 3], rare: [0, 0, 2.5, 2.5, 3], legendary: [0, 0, 0, 1, 1.4] };
function pickWeapon(rng, pool, zone, spot) {
  let c = pool.filter((id) => allowedAt(id, zone, spot));
  if (!c.length) c = ARSENAL_IDS.filter((id) => allowedAt(id, zone, spot) && ARSENAL[id].tier === 'common');
  if (!c.length) c = ARSENAL_IDS.filter((id) => allowedAt(id, zone, spot));
  const bonus = spot === 'hidden' || spot === 'siege' || spot === 'breach' ? 1.6 : 1; // the special spots lean up a tier
  return rng.weighted(c, (id) => { const t = ARSENAL[id].tier; return (WEIGHT[t][zone] || 0.2) * (t === 'common' ? 1 : bonus); });
}

// Where a weapon on this floor can be reached from the floor's ways in
// (standard movement), with hidden rooms' cracked walls broken (a kick does it).
export function weaponReach(fd) {
  const open = { ...fd, doors: fd.doors.map((d) => (d.kind === 'cracked' ? { ...d, kind: 'door' } : d)) };
  const { edges, entries } = buildGraph(open, 'std');
  const seen = new Set([...entries].filter((n) => edges.has(n)));
  const q = [...seen];
  while (q.length) { const n = q.pop(); for (const m of edges.get(n) || []) if (!seen.has(m)) { seen.add(m); q.push(m); } }
  return (x) => { const rm = fd.rooms.find((r) => x >= r.x0 && x < r.x1); return !!rm && seen.has(`r${rm.i}:${regionAt(rm, x)}`); };
}

// a free spot on the floor in this room: clear of features, doors (DOOR_CLEAR: an
// open door's leaf never covers it, request 83), props, loot and other items
// (avoid: more x's to keep clear of; the convoy's parts use it)
const DOOR_CLEAR = 30;
export function spotIn(fd, room, rng, near = null, avoid = []) {
  const r = fd.rooms[room];
  if (!r) return null;
  const taken = [...fd.items.map((q) => q.x), ...fd.loot.map((q) => q.x), ...fd.lockers.map((q) => q.x), ...fd.survivors.map((q) => q.x), ...(fd.traps || []).map((q) => q.x), ...avoid];
  const bad = (x) => r.features.some((f) => Math.abs(f.x - x) < 26) || r.props.some((p) => p.solid && x > p.x0 - 8 && x < p.x1 + 8)
    || x < r.x0 + DOOR_CLEAR || x > r.x1 - DOOR_CLEAR || taken.some((t) => Math.abs(t - x) < 12) || (fd.drums || []).some((d) => Math.abs(d.x - x) < 14)
    || (r.grateXs || []).some((g) => Math.abs(g - x) < 12);
  const cands = [];
  for (let x = r.x0 + DOOR_CLEAR; x <= r.x1 - DOOR_CLEAR; x += 4) if (!bad(x)) cands.push(x);
  if (!cands.length) return null;
  if (near != null) return cands.reduce((b, x) => (Math.abs(x - near) < Math.abs(b - near) ? x : b), cands[0]);
  return rng.pick(cands);
}

// Fill one tower's weapon spots (towergen calls it once all floors are built).
// Request 76: floor 1 is a calm start (no weapon there), and floors
// EARLY_FROM-EARLY_N always have one to find (a hand-over doesn't count), so
// an opening run is a mix: a weapon, a hidden room and a rescue.
export const EARLY_FROM = 2, EARLY_N = 5;
export function placeArsenal(seed, H, floors, zoneOf) {
  const pool = towerPool(seed);
  const all = [];
  for (let n = 1; n <= H; n++) {
    const fd = floors[n];
    const z = zoneOf(n, H);
    const rng = new Rng(hash(seed, 'arsenal', n, fd.rerolls || 0));
    const reach = weaponReach(fd);
    const spots = (fd.arsenal = []);
    const add = (type, where, ref) => { const s = { type, where, ref }; spots.push(s); all.push({ n, z, s }); return s; };
    // the gun lockers that hold a weapon (the floor's own roll said so) and armory labs' racks
    // (a locker or rack no one can reach, behind a ledge that only drops away from it: no weapon there)
    for (const q of fd.lockers) if (q.heavy) { if (!reach(q.x) || n === 1) { q.heavy = null; continue; } q.heavy = pickWeapon(rng, pool, z, 'locker'); add(q.heavy, 'locker', q.id); }
    fd.items = fd.items.filter((it) => it.kind !== 'heavy' || (reach(it.x) && n !== 1));
    for (const it of fd.items) if (it.kind === 'heavy') { it.type = pickWeapon(rng, pool, z, 'armory'); add(it.type, 'armory', it.id); }
    // a hidden room always has one
    for (const r of fd.rooms.filter((q) => q.hidden)) {
      if (fd.lockers.some((q) => q.room === r.i && q.heavy) || fd.items.some((q) => q.kind === 'heavy' && q.room === r.i)) continue;
      const x = spotIn(fd, r.i, rng);
      if (x == null || !reach(x)) continue;
      const it = { id: `${n}-arh${r.i}`, kind: 'heavy', type: pickWeapon(rng, pool, z, 'hidden'), x, room: r.i, spot: 'hidden' };
      fd.items.push(it); add(it.type, 'hidden', it.id);
    }
    // supply crates: a small chance of a weapon beside one
    for (const l of fd.loot.filter((q) => q.kind === 'crate')) {
      if (!rng.chance(0.07) || n === 1) continue;
      const x = spotIn(fd, l.room, rng, l.x + 14);
      if (x == null || Math.abs(x - l.x) > 40 || !reach(x)) continue;
      const it = { id: `${l.id}-ar`, kind: 'heavy', type: pickWeapon(rng, pool, z, 'crate'), x, room: l.room, spot: 'crate' };
      fd.items.push(it); add(it.type, 'crate', it.id);
    }
    // set-piece rewards: the siege's (it drops when the lockdown lifts), the breach's, the atrium's
    if (fd.siege) {
      // where it drops: the reachable floor nearest the copy room's middle, clear of solid props
      const r = fd.rooms[fd.siege.room], mid = (r.x0 + r.x1) / 2;
      let best = null;
      for (let x = r.x0 + 16; x <= r.x1 - 16; x += 4) if (reach(x) && !r.props.some((p) => p.solid && x > p.x0 - 8 && x < p.x1 + 8) && (best === null || Math.abs(x - mid) < Math.abs(best - mid))) best = x;
      if (best !== null) { fd.siege.reward = pickWeapon(rng, pool, z, 'siege'); fd.siege.rewardX = best; add(fd.siege.reward, 'siege', `${n}-siege`); }
    }
    if (fd.setPiece === 'breach') {
      const r = fd.rooms.find((q) => q.setPiece === 'breach') || fd.rooms[fd.tanks[0]?.room];
      const x = r ? spotIn(fd, r.i, rng, (r.x0 + r.x1) / 2) : null;
      if (x != null && reach(x)) { const it = { id: `${n}-arb`, kind: 'heavy', type: pickWeapon(rng, pool, z, 'breach'), x, room: r.i, spot: 'breach' }; fd.items.push(it); add(it.type, 'breach', it.id); }
    }
    const atriumLow = fd.atrium && fd.atrium.part === 'lower' && fd.atrium.setPiece ? fd.rooms.find((q) => q.tpl === 'atrium-lower') : fd.setPiece === 'atrium' && !fd.atrium ? fd.rooms.find((q) => q.tpl === 'set-atrium') : null;
    if (atriumLow) {
      const x = spotIn(fd, atriumLow.i, rng, (atriumLow.x0 + atriumLow.x1) / 2);
      if (x != null && reach(x)) { const it = { id: `${n}-ara`, kind: 'heavy', type: pickWeapon(rng, pool, z, 'atrium'), x, room: atriumLow.i, spot: 'atrium' }; fd.items.push(it); add(it.type, 'atrium', it.id); }
    }
    // a rescued survivor sometimes hands one over
    for (const v of fd.survivors) if (rng.chance(0.35)) { v.weapon = pickWeapon(rng, pool, z, 'handover'); add(v.weapon, 'handover', v.id); }
  }
  // Issue #6: never two found weapons lying on one floor (a set piece's reward, a hidden room's own and a
  // rescued survivor's hand-over don't count): the best one stays (higher tier, then a rack, a locker, a
  // crate), the rest go (a locker then holds supplies)
  const counted = (s) => !['siege', 'breach', 'atrium', 'hidden', 'handover'].includes(s.where);
  const TIER_RANK = { legendary: 3, rare: 2, uncommon: 1, common: 0 }, WHERE_RANK = { cache: 5, armory: 4, locker: 3, crate: 2, handover: 1 };
  for (let n = 1; n <= H; n++) {
    const fd = floors[n], list = fd.arsenal.filter(counted);
    if (list.length < 2) continue;
    list.sort((a, b) => (TIER_RANK[ARSENAL[b.type].tier] - TIER_RANK[ARSENAL[a.type].tier]) || ((WHERE_RANK[b.where] || 0) - (WHERE_RANK[a.where] || 0)));
    for (const s of list.slice(1)) {
      if (s.where === 'locker') fd.lockers.find((q) => q.id === s.ref).heavy = null;
      else fd.items = fd.items.filter((q) => q.id !== s.ref);
      fd.arsenal = fd.arsenal.filter((q) => q !== s);
      const k = all.findIndex((a) => a.s === s); if (k >= 0) all.splice(k, 1);
    }
  }
  const armed = (n) => floors[n].arsenal.some(counted);
  // Every tower has at least two rares, pinned in zone 3 or deeper: upgrade
  // spots there, else add a weapons cache on a quiet floor.
  const trng = new Rng(hash(seed, 'arsenal', 'rares'));
  const rares = pool.filter((id) => ARSENAL[id].tier === 'rare');
  const count = () => all.filter((a) => ARSENAL[a.s.type].tier === 'rare').length;
  const set = (a, type) => setSpot(floors[a.n], a.s, type);
  const deep = trng.shuffle(all.filter((a) => a.z >= 2 && a.s.where !== 'handover' && ARSENAL[a.s.type].tier !== 'rare' && ARSENAL[a.s.type].tier !== 'legendary'));
  while (count() < 2 && deep.length) { const a = deep.pop(); set(a, trng.pick(rares.filter((id) => allowedAt(id, a.z, a.s.where)).length ? rares.filter((id) => allowedAt(id, a.z, a.s.where)) : rares)); }
  if (count() < 2) {
    const quiet = trng.shuffle(floors.filter((fd) => fd && zoneOf(fd.n, H) >= 2 && fd.kind === 'gen' && !fd.landing && !fd.setPiece && !armed(fd.n)).map((fd) => fd.n));
    for (const n of quiet) {
      if (count() >= 2) break;
      const fd = floors[n], z = zoneOf(n, H), reach = weaponReach(fd);
      const rooms = trng.shuffle(fd.rooms.filter((r) => !r.door && !r.safe && !r.start && !r.hidden).map((r) => r.i));
      for (const ri of rooms) {
        const x = spotIn(fd, ri, trng);
        if (x == null || !reach(x)) continue;
        const ok = rares.filter((id) => allowedAt(id, z, 'cache'));
        const it = { id: `${n}-arc`, kind: 'heavy', type: trng.pick(ok.length ? ok : rares), x, room: ri, spot: 'cache' };
        fd.items.push(it);
        const s = { type: it.type, where: 'cache', ref: it.id };
        fd.arsenal.push(s); all.push({ n, z, s });
        break;
      }
    }
  }
  if (!all.some((a) => a.n >= EARLY_FROM && a.n <= EARLY_N && a.s.where !== 'handover' && a.s.where !== 'hidden')) { // the hidden room's own doesn't count: that's its own find
    const erng = new Rng(hash(seed, 'arsenal', 'early'));
    // spread the finds: a floor with no rescue and no hidden room first
    const busy = (fd) => (fd.survivors.length || fd.rooms.some((r) => r.hidden) ? 1 : 0);
    const opts = erng.shuffle(floors.filter((fd) => fd && fd.n >= EARLY_FROM && fd.n <= EARLY_N && fd.kind === 'gen' && !fd.landing && !fd.setPiece && !armed(fd.n)).map((fd) => fd.n)).sort((p, q) => busy(floors[p]) - busy(floors[q]));
    for (const n of opts) {
      const fd = floors[n], z = zoneOf(n, H), reach = weaponReach(fd);
      const rooms = erng.shuffle(fd.rooms.filter((r) => !r.door && !r.safe && !r.start && !r.hidden).map((r) => r.i));
      let placed = false;
      for (const ri of rooms) {
        const x = spotIn(fd, ri, erng);
        if (x == null || !reach(x)) continue;
        const ok = pool.filter((id) => allowedAt(id, z, 'cache'));
        const any = ARSENAL_IDS.filter((id) => allowedAt(id, z, 'cache') && ARSENAL[id].tier === 'common');
        const it = { id: `${n}-are`, kind: 'heavy', type: erng.pick(ok.length ? ok : any), x, room: ri, spot: 'cache' };
        fd.items.push(it);
        const s = { type: it.type, where: 'cache', ref: it.id };
        fd.arsenal.push(s); all.push({ n, z, s });
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  return { pool, spots: all.length, rares: count() };
}
// ---------------------------------------------------------------- variety
// Issue #21: the same found weapon never turns up twice on one floor, and not
// again within NEAR floors as far as the tower's pool allows. A last pass, after
// the bosses have their drops, on a stream of its own (hash(seed, 'arsenal',
// 'vary', n, spot)): it only changes which weapon a spot holds, never where the
// spots are, so nothing else in the tower moves. Towers already being played
// (no `arms` flag in their save) skip it and keep the weapons they have.
// Top to bottom, a spot whose weapon was used too close by picks again: the
// furthest window first, its own tier before another, and for a repeat on the
// floor itself any weapon of its zone if the pool has no other.
export const NEAR = 3;
function setSpot(fd, s, type) {
  s.type = type;
  if (s.where === 'locker') fd.lockers.find((q) => q.id === s.ref).heavy = type;
  else if (s.where === 'handover') fd.survivors.find((q) => q.id === s.ref).weapon = type;
  else if (s.where === 'siege') fd.siege.reward = type;
  else fd.items.find((q) => q.id === s.ref).type = type;
}
// the candidates not used within the widest window that has any: used[k] is what's
// k floors away (used[0]: this floor). from: the nearest window worth having.
function freshest(list, used, from = 0) {
  for (let k = NEAR; k >= from; k--) {
    const c = list.filter((id) => !used.slice(0, k + 1).some((u) => u.has(id)));
    if (c.length) return { c, k };
  }
  return null;
}
export function varyArsenal(seed, H, floors, zoneOf, arsenal) {
  const pool = arsenal.pool, boss = (n) => floors[n]?.boss?.reward || null;
  const tierOf = (id) => ARSENAL[id].tier;
  let rares = arsenal.rares;
  for (let n = 1; n <= H; n++) {
    const fd = floors[n], z = zoneOf(n, H), done = new Set(boss(n) ? [boss(n)] : []);
    for (const s of fd.arsenal) {
      const used = [new Set(done)];
      for (let k = 1; k <= NEAR; k++) used.push(new Set([...(floors[n - k]?.arsenal || []).map((q) => q.type), boss(n - k), boss(n + k)].filter(Boolean)));
      const now = used.findIndex((u) => u.has(s.type)); // how far off its nearest twin is (-1: none near)
      if (now >= 0) {
        for (const q of fd.arsenal) if (q !== s) used[0].add(q.type); // (not what another spot here holds either)
        const ok = (list) => list.filter((id) => allowedAt(id, z, s.where));
        const mine = (list) => list.filter((id) => tierOf(id) === tierOf(s.type));
        const pinned = tierOf(s.type) === 'rare' && rares <= 2; // the tower's two rares stay rares
        const from = pinned ? mine(ok(pool)) : ok(pool);
        let best = freshest(from, used, now);
        if (!best && now === 0) best = freshest(mine(ok(ARSENAL_IDS)), used) || freshest(ok(ARSENAL_IDS), used);
        if (best) {
          const own = mine(best.c), rng = new Rng(hash(seed, 'arsenal', 'vary', n, `${s.where}:${s.ref}`));
          const type = pickWeapon(rng, own.length ? own : best.c, z, s.where);
          rares += (tierOf(type) === 'rare') - (tierOf(s.type) === 'rare');
          setSpot(fd, s, type);
        }
      }
      done.add(s.type);
    }
  }
  return { ...arsenal, rares };
}
// What's k floors (0 to NEAR) from floor n in a live tower, found weapons only: its
// placed spots and boss drops, and those lying or carried by a body there (a
// survivor's own: new ones steer round them). For bonusWeapon.
export function armsNear(T, n) {
  const at = (m) => {
    const fd = T.gen.floors[m], d = T.floors[m];
    if (!fd) return [];
    return [...(fd.arsenal || []).map((q) => q.type), fd.boss?.reward, typeof d?.armsRoll === 'string' ? d.armsRoll : null,
      ...(d?.items || []).filter((q) => q.kind === 'heavy').map((q) => q.type), ...(d?.risen || []).filter((r) => !r.dead && r.heavy).map((r) => r.heavy.type)].filter(Boolean);
  };
  return Array.from({ length: NEAR + 1 }, (_, k) => new Set(k ? [...at(n - k), ...at(n + k)] : at(n)));
}
// Issue #6: found weapons a little more common for a survivor without one. When a survivor
// with no found weapon first comes onto a floor with none lying on it (set pieces, landings,
// teaching floors and floor 1 aside), a seeded roll (hash(seed, 'arsenal', 'bonus', n)) may
// put one there: a common or uncommon from the tower's pool, its zone allowing. Pure; the
// floor saves the roll (delta.armsRoll) so it's made once.
// near (issue #21): armsNear's list, what this floor and those around it hold already; the
// roll steers round it. None for a tower from before: the roll it would always have made.
export const BONUS_P = 0.2;
export function bonusWeapon(seed, fd, zone, near = null) {
  if (!fd || fd.kind !== 'gen' || fd.n <= 1 || fd.landing || fd.setPiece || fd.hand || fd.boss) return null;
  const rng = new Rng(hash(seed >>> 0, 'arsenal', 'bonus', fd.n));
  if (!rng.chance(BONUS_P)) return null;
  const pool = towerPool(seed).filter((id) => ['common', 'uncommon'].includes(ARSENAL[id].tier));
  const reach = weaponReach(fd);
  const rooms = rng.shuffle(fd.rooms.filter((r) => !r.door && !r.safe && !r.start && !r.hidden && !r.setPiece && r.tpl !== 'boss-arena').map((r) => r.i));
  for (const ri of rooms) {
    const x = spotIn(fd, ri, rng);
    if (x == null || !reach(x)) continue;
    const commons = ARSENAL_IDS.filter((id) => ARSENAL[id].tier === 'common'), ok = (list) => list.filter((id) => allowedAt(id, zone, 'crate'));
    const from = near && (freshest(ok(pool), near) || freshest(ok(commons), near));
    const type = pickWeapon(rng, from ? from.c : pool.length ? pool : commons, zone, 'crate');
    return { id: `${fd.n}-arx`, kind: 'heavy', type, x, room: ri, spot: 'bonus' };
  }
  return null;
}
void FLOOR_W;
