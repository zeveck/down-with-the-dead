// mobs.js: the new zombies for tall towers (GAME_DESIGN.md "More zombies for
// tall towers" and its review rules). DOM-free, so tools/ run it in Node.
//
// Short towers and old saves stay exactly as they were: populate() and
// KIND_TABLE are untouched. Tall and Skyscraper towers built with
// tower.mobs = 1 get a post-pass (mobsPass, called at the end of
// generateTower) on streams of their own:
//   kind swaps     hash(seed,'mob',floor,reroll)   riot, exec, janitor, mascot
//   elites         hash(seed,'elite',zombieId)     one modifier, <= 1 per room
//   swarm grates   hash(seed,'mob',floor,reroll)   zone 4+, one room-side grate
//   boss drops     hash(seed,'arsenal','boss',f)   rare (zones 1-3), rare or legendary (4+)
// Zone variants come from the zombie's id hash at draw time (looks only on
// Short; drops on Tall and up). Boss floors are a fixed rule (bossFloors).
import { Rng, hash } from './rng.js';
import { ARSENAL, ARSENAL_IDS, towerPool } from './arsenal.js';

export const MOB_TYPES = ['riot', 'mascot', 'exec', 'janitor', 'swarm'];
export const BOSS_IDS = ['maitre-d', 'middle-manager', 'specimen', 'mall-santa', 'doorman'];

// Stats beside floor.js's ZT (hp in hits of 1, sizes in px, speeds px/s)
export const MOB_ZT = {
  riot: { hp: 5, w: 12, h: 26, speed: 24, wander: 8 },
  mascot: { hp: 20, w: 18, h: 34, speed: 20, wander: 6 },
  exec: { hp: 3, w: 10, h: 24, speed: 34, wander: 10 },
  janitor: { hp: 4, w: 10, h: 24, speed: 26, wander: 9 },
  swarm: { hp: 1, w: 10, h: 10, speed: 62, wander: 16 },
  'maitre-d': { hp: 80, w: 24, h: 50, speed: 24, wander: 0 },
  'middle-manager': { hp: 64, w: 22, h: 50, speed: 0, wander: 0 },
  specimen: { hp: 48, w: 56, h: 21, speed: 0, wander: 0 }, // the sac band: 34-55 px below the ceiling
  'mall-santa': { hp: 70, w: 26, h: 50, speed: 22, wander: 0 },
  doorman: { hp: 110, w: 24, h: 50, speed: 30, wander: 0 },
};
export const MOB_NAMES = {
  riot: 'Riot zombie', mascot: 'Mall mascot', exec: 'Briefcase exec', janitor: 'Janitor', swarm: 'Crawler swarm',
  'maitre-d': "The Maitre d'", 'middle-manager': 'The Middle Manager', specimen: 'The Specimen', 'mall-santa': 'The Mall Santa', doorman: 'The Doorman',
};

// The five bosses: name card text, colours, sting, damage numbers.
export const BOSSES = {
  'maitre-d': { name: "THE MAITRE D'", zone: 0, tag: 'Your table is ready. Forever.', color: '#2a2438', accent: '#e8d8a0', sting: 'boss-maitre-d', roar: 'maitre-d-roar' },
  'middle-manager': { name: 'THE MIDDLE MANAGER', zone: 1, tag: "Let's circle back. To your brains.", color: '#3a5a8a', accent: '#c8303a', sting: 'boss-middle-manager', roar: 'maitre-d-roar' },
  specimen: { name: 'THE SPECIMEN', zone: 2, tag: 'Do not feed. Do not touch. Do not run.', color: '#2a4a2a', accent: '#a8f070', sting: 'boss-specimen', roar: 'specimen-shriek' },
  'mall-santa': { name: 'THE MALL SANTA', zone: 3, tag: "He knows if you've been bitten.", color: '#8a1a22', accent: '#f4efe6', sting: 'boss-mall-santa', roar: 'santa-roar' },
  doorman: { name: 'THE DOORMAN', zone: 4, tag: 'Nobody leaves without a ticket.', color: '#1e4a4a', accent: '#e0b040', sting: 'boss-doorman', roar: 'doorman-roar' },
};
export const isBossType = (t) => BOSS_IDS.includes(t);
export const ELITES = ['armoured', 'burning', 'toxic', 'rager', 'tough'];
export const ELITE_COL = { armoured: '#b8c4d4', burning: '#ff8a2a', toxic: '#7bd84a', rager: '#ff3a3a', tough: '#ffd23f' };
export const ELITE_NAMES = { armoured: 'Armoured', burning: 'Burning', toxic: 'Toxic', rager: 'Rager', tough: 'Tough' };

// The arena's seal lifts by this many seconds (like the siege's 45).
export const ARENA_LIFT = 90;
// hazards keep this far from every way in (stairs, shafts, lifts, grates, escalators, balconies, lasers)
export const HAZARD_CLEAR = 48;

// Which floors hold a boss (no random draw): the floor before each zone's last
// relay landing, and the Doorman on floor H-1. Tall: the Specimen (29) and the
// Doorman (49). Skyscraper: 19, 39, 59, 79 and the Doorman on 99. Short: none.
export function bossFloors(H) {
  const out = {};
  if (H < 50) return out;
  const per = H / 5;
  if (H === 50) out[3 * per - 1] = 'specimen';
  else for (let z = 0; z < 4; z++) out[(z + 1) * per - 1] = BOSS_IDS[z];
  out[H - 1] = 'doorman';
  return out;
}
// zone index (0-4) of a boss floor's boss for the drop tier
const zoneIdx = (f, H) => Math.min(4, Math.floor((f - 1) / (H / 5)));

// Zone variants: a look from the id hash (and a drop on Tall and up).
// zone 0 caterers, 1 office workers (an ID badge on some), 2 lab coats and
// hazmat bloaters, 3 bellhops and shoppers, 4 guards and doormen.
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function variantOf(id, type, zone, party = false) {
  if (party || !id) return null;
  const k = hashStr(`v:${id}`) % 100;
  if (type === 'bloater') return zone === 2 ? 'hazmat' : null;
  if (!['shambler', 'runner', 'screamer'].includes(type)) return null;
  switch (zone) {
    case 0: return k < 35 ? 'caterer' : null;
    case 1: return k < 65 ? (k < 25 ? 'office-badge' : 'office') : null;
    case 2: return k < 60 ? 'lab' : null;
    case 3: return k < 30 ? 'bellhop' : k < 60 ? 'shopper' : null;
    case 4: return k < 40 ? 'guard' : k < 60 ? 'porter' : null;
  }
  return null;
}
// what a variant drops on Tall and up (null on Short)
export function variantDrop(variant, H) {
  if (H < 50) return null;
  if (variant === 'caterer') return { kind: 'snack', heal: 1 };
  if (variant === 'shopper') return { kind: 'supplies', amount: 2 };
  return null;
}

// New kinds per zone (index) for kind swaps and drift-ins.
export function newKindsFor(z) {
  const k = [];
  if (z >= 1) k.push(['riot', 3], ['exec', 3]);
  if (z >= 2) k.push(['janitor', 3]);
  if (z >= 3) k.push(['mascot', 2]);
  return k;
}
const SWAP = { 50: [0, 0.12, 0.14, 0.16, 0.18], 100: [0, 0.14, 0.16, 0.18, 0.2] };
export const ELITE_P = { 50: [0, 0.07, 0.1, 0.13, 0.16], 100: [0.05, 0.08, 0.11, 0.14, 0.17] };

// Every way in on a floor (x): stairs, exits, lifts, shafts, escalators,
// balconies, landings, the grates' climb props and lasers.
export function waysIn(fd) {
  const xs = [fd.arrivalX, fd.downX];
  for (const r of fd.rooms) for (const f of r.features) {
    if (['stairsUp', 'stairsDown', 'exit', 'elevator', 'escTop', 'escBottom', 'shaft', 'fuse'].includes(f.t)) xs.push(f.x);
    if (f.t === 'balcony' || f.t === 'atrLanding') xs.push(f.x0, f.x1, f.x);
  }
  for (const v of fd.vents || []) for (const g of v.grates) xs.push(g.x);
  for (const l of fd.lasers || []) xs.push(l.x);
  return xs.filter((x) => x != null);
}
// A fuel drum in a siege room stands 96+ px from the room's ways in (its doors
// and any stairs or grates in it): applied where the floor is built and drawn,
// never in the generator (old towers and Short fingerprints stay the same).
export const SIEGE_DRUM_CLEAR = 96;
export function drumX(fd, q) {
  const sg = fd.siege, r = sg && fd.rooms[sg.room];
  if (!r) return q.x;
  const doors = [r.x0, r.x1, ...(fd.doors || []).filter((d) => d.rooms.includes(r.i)).map((d) => d.x)];
  const inside = q.x >= r.x0 && q.x < r.x1;
  // inside: clear of its doors, the shutters by them and any stairs or grates; next door: clear of its doors
  const ways = inside ? [...doors, ...(sg.waveFrom || []).filter((w) => Math.min(w - r.x0, r.x1 - w) < 48), ...waysIn(fd).filter((w) => w > r.x0 && w < r.x1)] : doors;
  const R = inside ? r : fd.rooms.find((o) => q.x >= o.x0 && q.x < o.x1);
  if (!R) return q.x;
  const ok = (x) => ways.every((w) => Math.abs(w - x) >= SIEGE_DRUM_CLEAR) && !R.props.some((p) => p.solid && x > p.x0 - 8 && x < p.x1 + 8);
  if (ok(q.x)) return q.x;
  let best = null;
  for (let x = R.x0 + 8; x <= R.x1 - 8; x += 2) if (ok(x) && !(fd.drums || []).some((o) => o !== q && Math.abs(o.x - x) < 16) && (best === null || Math.abs(x - q.x) < Math.abs(best - q.x))) best = x;
  return best ?? q.x;
}
export const nearWay = (fd, x, d = HAZARD_CLEAR, ways = waysIn(fd)) => ways.some((w) => Math.abs(w - x) < d);

// A boss's rare/legendary reward from the Arsenal (its own stream).
// given: rewards earlier bosses in this tower drop (drops 1: never the same
// twice while another fits; towers from before keep their old picks).
function bossReward(seed, f, z, given = null) {
  const rng = new Rng(hash(seed, 'arsenal', 'boss', f));
  const tiers = z >= 3 ? ['rare', 'legendary'] : ['rare'];
  const pool = towerPool(seed);
  const ok = (id) => tiers.includes(ARSENAL[id].tier) && !['freeze-ray', 'tennis-cannon', 'acid-squirter', 'cork-cannon'].includes(id);
  let c = pool.filter(ok);
  if (!c.length) c = ARSENAL_IDS.filter(ok);
  if (given) {
    const fresh = c.filter((id) => !given.includes(id));
    const wide = ARSENAL_IDS.filter((id) => ok(id) && !given.includes(id));
    c = fresh.length ? fresh : wide.length ? wide : c;
  }
  return rng.pick(c);
}

// The post-pass. floors: [null, fd1..fdH]; mutates them. Short: nothing at all.
export function mobsPass(seed, H, floors, { drops = 1 } = {}) {
  if (H < 50) return { bosses: [] };
  const swapP = SWAP[H] || SWAP[100], eliteP = ELITE_P[H] || ELITE_P[100];
  const bosses = [];
  for (let f = 1; f <= H; f++) {
    const fd = floors[f];
    if (!fd) continue;
    const z = fd.zone;
    const rng = new Rng(hash(seed, 'mob', f, fd.rerolls || 0));
    const ways = waysIn(fd);
    // ---- kind swaps: ordinary shamblers and runners (never set-piece crowds,
    // hand-built floors, the atrium horde or vent crawlers)
    const kinds = newKindsFor(z);
    if (!fd.hand && kinds.length) for (const q of fd.zombies) {
      const r = fd.rooms[q.room];
      const crowd = q.party || r.setPiece || /-h\d+$/.test(q.id) || q.vent != null;
      if (crowd || !['shambler', 'runner'].includes(q.type)) continue;
      if (!rng.chance(swapP[z])) continue;
      const t = rng.weighted(kinds, (e) => e[1])[0];
      if (t === 'mascot' && r.w < 128) continue; // a costume needs room
      q.type = t;
    }
    // ---- elites: one modifier, at most one a room; none on riot zombies,
    // mascots, swarms, brutes, vent crawlers or set-piece crowds
    if (!fd.hand && eliteP[z] > 0) {
      const used = new Set();
      for (const q of fd.zombies) {
        const r = fd.rooms[q.room];
        if (used.has(q.room) || q.party || r.setPiece || /-h\d+$/.test(q.id) || q.vent != null) continue;
        if (['brute', 'riot', 'mascot', 'swarm'].includes(q.type)) continue;
        const er = new Rng(hash(seed, 'elite', q.id));
        const variant = variantOf(q.id, q.type, z);
        const p = eliteP[z] * (variant === 'guard' ? 2.2 : 1);
        if (!er.chance(p)) continue;
        const opts = [['armoured', variant === 'guard' ? 6 : 2], ['burning', 2], ['toxic', 2], ['rager', q.type === 'runner' ? 0 : 2], ['tough', 2]]
          .filter((e) => e[1] > 0 && !((e[0] === 'burning' || e[0] === 'toxic') && nearWay(fd, q.x, HAZARD_CLEAR, ways)));
        if (!opts.length) continue;
        q.elite = er.weighted(opts, (e) => e[1])[0];
        used.add(q.room);
      }
    }
    // ---- a crawler swarm: zone 4+, one room-side grate (clear of ways in)
    if (z >= 3 && !fd.hand && !fd.setPiece && rng.chance(0.4)) {
      const gs = [];
      for (const v of fd.vents) for (const g of v.grates) {
        const r = fd.rooms[g.room];
        if (r.setPiece || r.door || r.start || r.safe || r.hidden) continue;
        if (ways.some((w) => w !== g.x && Math.abs(w - g.x) < HAZARD_CLEAR)) continue;
        if (fd.rooms.some((q) => q.features.some((ft) => ['stairsUp', 'stairsDown', 'exit', 'shaft', 'elevator'].includes(ft.t) && Math.abs(ft.x - g.x) < HAZARD_CLEAR))) continue;
        gs.push(g);
      }
      if (gs.length) { const g = rng.pick(gs); fd.swarm = { id: `${f}-sw`, grate: g.id, room: g.room, x: g.x, count: 5 }; }
    }
    // ---- the boss: its arena (pinned by fillFloor), where it stands, its drop
    if (fd.bossFloor) {
      const r = fd.rooms.find((q) => q.tpl === 'boss-arena');
      if (!r) continue;
      const type = fd.bossFloor;
      const away = fd.travel || 1; // which way the survivor is heading
      const cx = r.x0 + r.w / 2;
      let x = cx;
      if (type === 'middle-manager') x = cx + away * 84; // behind his desk on the far side, clear of the catwalk
      else if (type === 'specimen') x = cx - away * 30; // over the near end of the catwalk: its far end is clear of the lash
      else x = cx + away * 60;
      const reward = bossReward(seed, f, zoneIdx(f, H), drops ? bosses.map((b) => b.reward) : null);
      fd.boss = { id: `${f}-boss`, type, room: r.i, x: Math.round(x), face: -away, reward, rewardX: Math.round(cx), supplies: 12 + zoneIdx(f, H) * 3 };
      if (type === 'middle-manager') fd.boss.desk = { x: Math.round(x - away * 34), w: 40, h: 30, hp: 10 };
      bosses.push({ f, type, reward });
    }
  }
  return { bosses };
}

// ---------------------------------------------------------------- ambushers (issue #10)
// Now and then (from zone 2 on, at most one a floor) a zombie hides behind a
// desk, a counter or a bench and lunges up when a survivor comes close, after
// a short fair tell (a twitch and a groan). Decided from the seed at the floor
// (hash(seed, 'ambush', n)), never by towergen, so towers and saves stay the
// same; once it has risen it is saved like a drift-in (delta.drift, src 'ambush').
// Never on teaching floors, set-piece floors, boss arenas, landings or safe,
// hidden or special-door rooms, and never within AMBUSH_CLEAR of a way in.
export const AMBUSH_P = 0.5, AMBUSH_CLEAR = 72, AMBUSH_NEAR = 40;
export const AMBUSH_TELL = 0.6, AMBUSH_RISE = 0.3;
const AMBUSH_ART = /desk|counter|bench|workbench|blueprint-table|snack-table/;
export function ambushOf(fd, seed) {
  if (!fd || fd.kind !== 'gen' || fd.hand || fd.setPiece || (fd.atrium && fd.atrium.setPiece) || (fd.zone ?? 0) < 1) return null;
  const rng = new Rng(hash(seed >>> 0, 'ambush', fd.n));
  if (!rng.chance(AMBUSH_P)) return null;
  const ways = waysIn(fd), out = [];
  for (const r of fd.rooms) {
    if (r.safe || r.hidden || r.door || r.setPiece || r.start || r.noSpawns || r.tpl === 'landing' || r.tpl === 'boss-arena' || (fd.boss && fd.boss.room === r.i)) continue;
    for (const p of r.props) {
      if (!p.art || !AMBUSH_ART.test(p.art) || p.solid || p.h < 16) continue;
      const x = Math.round((p.x0 + p.x1) / 2);
      if (x < r.x0 + 20 || x > r.x1 - 20 || ways.some((w) => Math.abs(w - x) < AMBUSH_CLEAR)) continue;
      out.push({ x, room: r.i, top: p.h, x0: p.x0, x1: p.x1 });
    }
  }
  if (!out.length) return null;
  const s = rng.pick(out);
  return { id: `${fd.n}-amb`, type: rng.chance(0.25) && fd.zone >= 2 ? 'runner' : 'shambler', face: rng.chance(0.5) ? 1 : -1, ...s };
}
