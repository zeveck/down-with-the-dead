// respawn.js: the way back (GAME_DESIGN.md "The way back: respawns and kill
// pay"). Re-walked floors refill room by room when a new survivor first
// reaches them, crates restock, and kills pay supplies. DOM-free and pure:
// the crowd is regenerated from hash(seed,'respawn',floor,life) and the
// rooms list stored in the floor's respawn record, so a save holds only
// {life, on, restock, keepDeep, rooms, dead, woken, moved, taken, ...}.
import { Rng, hash } from './rng.js';
import { KIND_TABLE } from './towergen.js';
import { SLEEP_CHANCE } from './consts.js';
import { waysIn, ELITE_P, HAZARD_CLEAR } from './mobs.js';

// The player's toggles (Settings and Tower Select; settings.js keeps them in
// step with its prefs). Read whenever a re-walked floor repopulates.
export const rules = { on: true, restock: 'half', keepDeep: true };
export const RESTOCKS = ['none', 'half', 'full'];

export const RESPAWN_CLEAR = 64;          // px from every way in (waysIn)
export const refillShare = (H) => (H < 50 ? 0.5 : 0.75); // D: Short 0.5, Tall/Sky 0.75

// Kill pay (supplies, fractions kept until banked)
export const PAY = { ordinary: 1, respawned: 0.5, elite: 3, boss: 25, overload: 5, swept: 3 };
export const PAY_CHAIN_GAP = 2;           // s between kills that keeps a pay chain going
export const chainMult = (n) => (n >= 4 ? 1.5 : n === 3 ? 1.25 : 1);
// what a win adds, by height
export const winBonus = (H) => (H >= 100 ? 250 : H >= 50 ? 120 : 50);

// Supplies as the HUD writes them: whole number plus a quarter glyph.
export function fmtSupplies(v) {
  const q = Math.round((v || 0) * 4) / 4, w = Math.floor(q), f = q - w;
  return `${w || !f ? w : ''}${f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : ''}`;
}
// What a banked amount rounds to.
export const bankRound = (v) => Math.round((v || 0) + 1e-9);

// Are respawns in play for this tower right now? Off by the toggle, and on a
// slot's first tower not until landing 5 is powered (gentle on Short).
export function respawnsActive(T) {
  if (!rules.on) return false;
  if (T.firstTower && !(T.landingsPowered || []).includes(5)) return false;
  return true;
}

// Floors that never repopulate: teaching floors, whole set-piece floors, the Street.
export function floorExempt(fd, H) {
  return !fd || !!fd.hand || !!fd.setPiece || fd.n >= H || (fd.atrium && fd.atrium.setPiece);
}
// Rooms that never refill: safe rooms and landings, boss arenas, trap rooms
// (any room with its own door kind: trap, vault, hidden), set pieces.
export function roomExempt(fd, r) {
  return r.safe || r.noSpawns || r.start || r.hidden || !!r.door || !!r.setPiece || r.tpl === 'landing' || r.tpl === 'boss-arena' || (fd.boss && fd.boss.room === r.i);
}
// The tower's own ordinary zombies a room started with.
export function origCount(fd, i) {
  return fd.zombies.filter((z) => z.room === i && (z.vent ?? null) === null && !z.boss && !/-h\d+$/.test(z.id)).length;
}

// Which rooms refill (and with how many): seen, not exempt, no known living
// occupant; ceil(original x D), never more than the original.
export function refillPlan(fd, delta, seen, H) {
  if (floorExempt(fd, H)) return [];
  const d = delta || {};
  const dead = new Set(d.dead || []), moved = d.moved || {};
  const live = new Set();
  for (const z of fd.zombies) if (!dead.has(z.id) && !z.boss) live.add(moved[z.id] ? moved[z.id][0] : z.room);
  for (const r of d.risen || []) if (!r.dead) live.add(r.roomId);
  for (const q of d.drift || []) if (!q.dead) live.add(q.roomId);
  const D = refillShare(H), plan = [];
  for (const r of fd.rooms) {
    if (!seen.has(r.i) || roomExempt(fd, r) || live.has(r.i)) continue;
    const n0 = origCount(fd, r.i);
    if (!n0) continue;
    plan.push([r.i, Math.min(n0, Math.ceil(n0 * D))]);
  }
  return plan;
}

// The kinds a refill draws from: the zone's ordinary crowd. Short: shamblers
// and runners (plus bloaters/crawlers in their zones), never brutes or screamers.
export function respawnKinds(zone, H) {
  const k = KIND_TABLE[zone];
  return H < 50 ? k.filter((e) => !['brute', 'screamer'].includes(e[0])) : k.slice();
}

// Spots in a room at least RESPAWN_CLEAR from every way in, clear of solid props.
export function respawnSpots(fd, r, ways = waysIn(fd)) {
  const out = [];
  for (let c = r.x0 + 14; c <= r.x1 - 14; c += 2) {
    if (ways.some((w) => Math.abs(w - c) < RESPAWN_CLEAR)) continue;
    if (r.props.some((p) => p.solid && c > p.x0 - 10 && c < p.x1 + 10)) continue;
    out.push(c);
  }
  return out;
}

// The crowd: pure, from the seed, floor, life and plan. Each
// { id: '<f>-rs<k>', type, room, x, asleep, face, elite? }.
export function respawn(fd, { seed, H, life, plan, mobs = 1 }) {
  const rng = new Rng(hash(seed >>> 0, 'respawn', fd.n, life));
  const ways = waysIn(fd);
  const z = fd.zone, kinds = respawnKinds(z, H);
  const eliteP = H >= 50 && mobs ? (ELITE_P[H] || ELITE_P[100])[z] : 0;
  const out = [];
  let k = 0;
  for (const [ri, count] of plan) {
    const r = fd.rooms[ri];
    if (!r || roomExempt(fd, r)) continue;
    const spots = respawnSpots(fd, r, ways);
    if (!spots.length) continue;
    let elite = false;
    const placed = [];
    for (let j = 0; j < count; j++) {
      // a few seeded tries for a spot not on top of another one
      let x = spots[rng.int(0, spots.length - 1)];
      for (let t = 0; t < 4 && placed.some((p) => Math.abs(p - x) < 14); t++) x = spots[rng.int(0, spots.length - 1)];
      placed.push(x);
      const type = rng.weighted(kinds, (e) => e[1])[0];
      const asleep = rng.chance(SLEEP_CHANCE[z]);
      const near = ways.reduce((a, w) => (Math.abs(w - x) < Math.abs(a - x) ? w : a), ways[0] ?? x);
      const face = asleep ? (rng.chance(0.5) ? 1 : -1) : (Math.sign(x - near) || 1); // awake: away from the nearest way in
      const q = { id: `${fd.n}-rs${k++}`, type, room: ri, x, asleep, face };
      if (eliteP && !elite && type !== 'brute' && rng.chance(eliteP)) {
        const opts = [['armoured', 2], ['burning', 2], ['toxic', 2], ['rager', type === 'runner' ? 0 : 2], ['tough', 2]]
          .filter((e) => e[1] > 0 && !((e[0] === 'burning' || e[0] === 'toxic') && ways.some((w) => Math.abs(w - x) < HAZARD_CLEAR)));
        q.elite = rng.weighted(opts, (e) => e[1])[0];
        elite = true;
      }
      out.push(q);
    }
  }
  return out;
}

// Crates a re-walked floor restocks (taken ones, in rooms that refill at all).
export function restockList(fd, delta, mode) {
  if (mode === 'none' || !mode) return [];
  const taken = new Set((delta && delta.loot) || []);
  return fd.loot.filter((l) => l.kind === 'crate' && taken.has(l.id) && !roomExempt(fd, fd.rooms[l.room])).map((l) => l.id);
}
export const restockAmount = (amount, mode) => (mode === 'full' ? amount : Math.max(1, Math.ceil(amount / 2)));

// What the map's radio intel says about a room: kinds and counts of the
// living respawned crowd there ("2 shambler, 1 runner").
export function intelOf(crowd, rec, ri) {
  const dead = new Set(rec.dead || []);
  const counts = {};
  for (const q of crowd) if (q.room === ri && !dead.has(q.id)) counts[q.type] = (counts[q.type] || 0) + 1;
  return counts;
}
