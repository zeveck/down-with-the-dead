// towergen.js: builds a tower from its seed. No fetch, no DOM: the room
// templates and hand-built floors are passed in, so tools/gen-check.mjs runs
// this same module in Node.
//
//   generateTower({ seed, height, templates, handFloors, firstTower }) ->
//     { seed, height, firstTower, elevatorX, spines, floors: [null, fd1..fdH],
//       placements, stats: { maxFloorRerolls, maxSpineRerolls, ... } }
//
// Order: the spine first (per zone: stairs columns chained floor to floor,
// shafts, landings, set pieces, teaching floors), then each floor is filled
// from its own floor seed with templates, then checked with graph.js.
// A floor that fails is refilled from floor seed + n (n <= 20); after that
// the zone's spine is re-rolled (spine seed + n) and the zone refilled.
import { placeSnacks } from './snacks.js';
import { streams, Rng, hash } from './rng.js';
import {
  FLOOR_W, GRID, ROOM_MIN, ROOM_MAX, ROOMS_MIN, ROOMS_MAX, STAIR_MIN_APART,
  COL_SPANS, DOOR_SPACING, FEATURE_HALF, WALL_W, SLEEP_CHANCE,
} from './consts.js';
import { checkFloor, buildGraph, regionAt } from './graph.js';
import { placeArsenal, varyArsenal } from './arsenal.js';
import { bossFloors, mobsPass } from './mobs.js';
import { placeConvoy } from './convoy.js';

export const FLOOR_REROLLS = 20;
export const SPINE_REROLLS = 12;
const WALL_MARGIN = WALL_W / 2 + DOOR_SPACING + FEATURE_HALF; // 32: feature centre to wall line

export const SET_PIECES = ['party', 'siege', 'breach', 'atrium']; // zones 1-4; zone 5's is the street floor
export const DENSITY = [[0, 2], [1, 3], [1, 3], [2, 4], [3, 6]];
export const KIND_TABLE = [
  [['shambler', 9], ['runner', 1]],
  [['shambler', 6], ['runner', 3], ['screamer', 1]],
  [['shambler', 5], ['runner', 2], ['screamer', 1], ['bloater', 2]],
  [['shambler', 4], ['runner', 2], ['bloater', 1], ['brute', 1], ['crawler', 2]],
  [['shambler', 4], ['runner', 2], ['screamer', 1], ['bloater', 1], ['brute', 1], ['crawler', 1]],
];

export const zoneOf = (f, H) => Math.min(4, Math.floor((f - 1) / (H / 5)));
export const zoneFirst = (z, H) => z * (H / 5) + 1;
export const isLanding = (f, H) => f % 5 === 0 && f < H;

// ---------------------------------------------------------------- rooms
// Template item x: anchor 'l' = left edge from the room's left; 'r' = right
// edge from the room's right; 'c' = centre offset from the room's centre.
export function layoutRoom(tpl, x0, w, flip) {
  const L = (it, iw) => {
    let lx = it.a === 'l' ? it.x : it.a === 'r' ? w - it.x - iw : w / 2 + it.x - iw / 2;
    if (flip) lx = w - lx - iw;
    return x0 + lx;
  };
  const P = (it) => L(it, 0);
  const props = (tpl.props || []).map((p) => {
    const px = L(p, p.w);
    return { t: p.t, x0: px, x1: px + p.w, h: p.h, solid: !!p.solid, decor: !!p.decor, plat: !p.solid && !p.decor, art: p.art || null, y: p.y ?? null, spansAbove: !!p.spansAbove };
  });
  const grates = (tpl.grates || []).map(P);
  const spawns = (tpl.spawns || []).map(P);
  const loot = (tpl.loot || []).map((l) => ({ x: P(l), k: l.k, always: !!l.always, heal: l.heal ?? null }));
  const drums = (tpl.drums || []).map(P);
  let regions = [{ id: 'm', x0, x1: x0 + w }];
  if (tpl.split) {
    const sx = P(tpl.split);
    const [a, b] = tpl.regions || ['a', 'b'];
    regions = flip
      ? [{ id: b, x0, x1: sx }, { id: a, x0: sx, x1: x0 + w }]
      : [{ id: a, x0, x1: sx }, { id: b, x0: sx, x1: x0 + w }];
  }
  // Where a stairs doorway or shaft door can go: clear of walls (spacing
  // rule), props, loot, drums and the split.
  let free = [[x0 + WALL_MARGIN, x0 + w - WALL_MARGIN]];
  const cut = (c0, c1) => {
    const out = [];
    for (const [s0, s1] of free) {
      if (c1 <= s0 || c0 >= s1) { out.push([s0, s1]); continue; }
      if (c0 > s0) out.push([s0, c0]);
      if (c1 < s1) out.push([c1, s1]);
    }
    free = out;
  };
  for (const p of props) cut(p.x0 - FEATURE_HALF - 2, p.x1 + FEATURE_HALF + 2);
  // (loot and drum spots give way to a feature: see dropNear)
  if (tpl.split) cut(P(tpl.split) - 24, P(tpl.split) + 24);
  for (const pin of tpl.pins || []) cut(P(pin) - 40, P(pin) + 40);
  const edges = (tpl.edges || []).map(([a, b, kinds, dir]) => ({ a, b, kinds: kinds.split(','), oneWay: dir === 'one' }));
  const pins = (tpl.pins || []).map((p) => ({ t: p.t, x: P(p) }));
  // Milestone 3 items (README "New fields"); all in absolute floor x.
  const span = (it) => { const a = L(it, it.w); return { x0: a, x1: a + it.w }; };
  const extra = {
    keySpot: tpl.keySpot ? { x: P(tpl.keySpot), k: tpl.keySpot.k } : null,
    heavy: tpl.heavy ? { x: P(tpl.heavy), pool: tpl.heavy.pool, always: !!tpl.heavy.always } : null,
    gunLocker: tpl.gunLocker ? { x: P(tpl.gunLocker), pool: tpl.gunLocker.pool, chance: tpl.gunLocker.chance ?? 0.5 } : null,
    survivor: tpl.survivor ? { x: P(tpl.survivor) } : null,
    lasers: (tpl.lasers || []).map((q) => ({ x: P(q), beam: q.beam })),
    lockdowns: (tpl.lockdowns || []).map((q) => ({ x: P(q), switches: (q.switches || []).map(P) })),
    turrets: (tpl.turrets || []).map((q) => ({ x: P(q), y: q.y ?? 18, box: P(q.box) })),
    cameras: tpl.cameras ? { x: P(tpl.cameras), floors: tpl.cameras.floors || 3 } : null,
    blueprints: tpl.blueprints ? { x: P(tpl.blueprints) } : null,
    glassShards: (tpl.glassShards || []).map(span),
    trap: tpl.trap ? { survivor: P(tpl.trap.survivor), switchOutside: tpl.trap.switchOutside || 20 } : null,
    chargingBay: tpl.chargingBay ? { x: P(tpl.chargingBay), needs: tpl.chargingBay.needs, hero: tpl.chargingBay.hero } : null,
    coffin: tpl.coffin ? { x: P(tpl.coffin), hero: tpl.coffin.hero } : null,
    siege: tpl.siege ? { ...tpl.siege, waveFrom: (tpl.siege.waveFrom || []).map(P) } : null,
    tanks: (tpl.tanks || []).map(P),
    horde: tpl.horde ? { count: tpl.horde.count, spawnAt: (tpl.horde.spawnAt || []).map(P) } : null,
    atrium: tpl.atrium ? {
      part: tpl.atrium.part,
      balcony: tpl.atrium.balcony ? span(tpl.atrium.balcony) : null,
      landing: tpl.atrium.landing ? span(tpl.atrium.landing) : null,
      esc: tpl.atrium.escalator ? { x: P(tpl.atrium.escalator), end: tpl.atrium.escalator.end, to: P(tpl.atrium.escalator.other || tpl.atrium.escalator) } : null,
    } : null,
  };
  return { props, grates, spawns, loot, drums, regions, free, edges, pins, extra };
}

const inFree = (lay, x) => lay.free.some(([a, b]) => x >= a && x <= b);
const widthsOf = (tpl) => {
  const out = [];
  for (let w = tpl.w[0]; w <= tpl.w[1]; w += GRID) if (w >= ROOM_MIN && w <= ROOM_MAX) out.push(w);
  return out;
};

function makeRoom(i, tpl, x0, w, flip, floorN) {
  const lay = layoutRoom(tpl, x0, w, flip);
  return {
    i, id: `${floorN}-${i}`, tpl: tpl.id, kind: tpl.kind || 'office', x0, x1: x0 + w, w, flip,
    vent: !!tpl.vent, ceil: tpl.vent ? 16 : 0, glass: !!tpl.glass, setPiece: tpl.setPiece || null,
    props: lay.props, grateXs: lay.grates, spawnXs: lay.spawns, spawnK: (tpl.spawns || []).map((q) => q.k || null), lootSpots: lay.loot, drumSpots: lay.drums,
    regions: lay.regions, edges: lay.edges, features: lay.pins.slice(), free: lay.free,
    safe: !!tpl.safe, noSpawns: !!tpl.safe || !!tpl.noSpawns, signs: [], theme: tpl.theme || null,
    rare: !!tpl.rare, door: tpl.door || null, x: lay.extra, hidden: !!tpl.hidden,
    // a breach charge is refused over (and in) these rooms
    noBreach: !!(tpl.safe || tpl.door || tpl.atrium || tpl.setPiece || tpl.kind === 'arena'),
  };
}

// Loot, drum and spawn spots never sit on a stairs doorway or shaft door.
function dropNear(room) {
  const near = (x) => room.features.some((f) => Math.abs(f.x - x) < 22);
  room.lootSpots = room.lootSpots.filter((l) => !near(l.x));
  room.drumSpots = room.drumSpots.filter((x) => !near(x));
  const keep = room.spawnXs.map((x) => !near(x) || room.spawnXs.length === 1);
  room.spawnK = room.spawnK.filter((_, k) => keep[k]);
  room.spawnXs = room.spawnXs.filter((_, k) => keep[k]);
}

// Fill [a, b) left to right. feats: [{t, x, ...}] that must land in a room's
// free span. Returns false if it got stuck (the caller re-rolls).
function fillSegment(rng, a, b, pool, feats, out, floorN) {
  const minW = Math.min(...pool.map((t) => t.w[0]));
  const exitX = (feats.find((f) => f.t === 'stairsDown' || f.t === 'exit') || { x: FLOOR_W / 2 }).x;
  let budget = 300;
  // One-way rooms always face the stairs down, so they read as "a ledge you
  // drop down on the way": the graph check still proves every floor.
  const flipFor = (tpl, pos, w) => {
    if (tpl.noFlip) return [false];
    if ((tpl.edges || []).some((e) => e[3] === 'one')) return [Math.sign(exitX - (pos + w / 2)) < 0];
    return rng.chance(0.5) ? [true, false] : [false, true];
  };
  const tryOne = (pos, tpl, w, flip) => {
    const fs = feats.filter((f) => f.x >= pos && f.x < pos + w);
    if (fs.length && tpl.noFeatures) return false;
    // look ahead: a feature just past this room's right wall could never fit
    if (feats.some((f) => f.x >= pos + w && f.x < pos + w + WALL_MARGIN)) return false;
    if (!fs.length) return true;
    const lay = layoutRoom(tpl, pos, w, flip);
    return fs.every((f) => inFree(lay, f.x));
  };
  const go = (pos, prevId) => {
    if (pos === b) return true;
    if (--budget < 0) return false;
    const rem = b - pos;
    const valid = (tpl) => widthsOf(tpl).filter((w) => w <= rem && (rem - w === 0 || rem - w >= minW));
    // Candidates in a seeded order: weighted draws first, wider rooms
    // preferred (a floor stays at 6-10 rooms), then everything else.
    const order = [];
    const seen = new Set();
    const push = (tpl, w, flip) => { const k = `${tpl.id}/${w}/${flip}`; if (!seen.has(k)) { seen.add(k); order.push([tpl, w, flip]); } };
    for (let k = 0; k < 10; k++) {
      const tpl = rng.weighted(pool, (t) => (t.id === prevId ? 0.05 : t.weight || 1));
      const ws = valid(tpl);
      if (!ws.length) continue;
      const w = rng.next() < 0.7 ? ws[Math.floor(ws.length / 2 + rng.next() * (ws.length / 2))] || ws[ws.length - 1] : rng.pick(ws);
      for (const flip of flipFor(tpl, pos, w)) push(tpl, w, flip);
    }
    const rest = [];
    for (const tpl of pool) for (const w of valid(tpl)) for (const flip of flipFor(tpl, pos, w)) rest.push([tpl, w, flip]);
    for (const c of rng.shuffle(rest)) push(...c);
    for (const [tpl, w, flip] of order) {
      if (!tryOne(pos, tpl, w, flip)) continue;
      const room = makeRoom(out.length, tpl, pos, w, flip, floorN);
      for (const f of feats) if (f.x >= pos && f.x < pos + w) room.features.push({ ...f });
      dropNear(room);
      out.push(room);
      if (go(pos + w, tpl.id)) return true;
      out.pop();
      if (budget < 0) return false;
    }
    return false;
  };
  return go(a, out.length ? out[out.length - 1].tpl : null);
}

// ---------------------------------------------------------------- spine
const onGrid = (x) => Math.round(x / GRID) * GRID;
function colCandidates() {
  const c = [];
  for (const [a, b] of COL_SPANS) for (let x = a; x <= b; x += GRID) c.push(x);
  return c;
}
const COLS = colCandidates();

function handFeature(def, mirror, key) { return mirror ? FLOOR_W - def[key] : def[key]; }

// The floors' kinds come from the height alone (no random draw), so the
// tower-level placements can be made before any spine or floor is built.
export function skeleton(H, firstTower, mobs = 0) {
  const out = [null];
  const bosses = mobs ? bossFloors(H) : {};
  for (let f = 1; f <= H; f++) {
    const z = zoneOf(f, H), f0 = zoneFirst(z, H);
    let kind = 'gen', setPiece = null;
    if (firstTower && f === 1) kind = 'teach1';
    else if (firstTower && f === 2) kind = 'teach2';
    else if (f === H) { kind = 'street'; setPiece = 'street'; }
    if (z < 4 && kind === 'gen') {
      const spFloor = firstTower && z === 0 ? 3 : f0;
      if (f === spFloor) setPiece = SET_PIECES[z];
    }
    const fl = { n: f, kind, setPiece, landing: isLanding(f, H), specials: [], atrium: null };
    // a boss floor (towers with the new zombies): its arena is pinned like a set piece
    if (bosses[f] && kind === 'gen' && !setPiece && !fl.landing) fl.bossFloor = bosses[f];
    out.push(fl);
  }
  return out;
}

function buildSpine(ctx, z, reroll, prevDown) {
  const { seed, height: H, elevatorX: E, handFloors, skel } = ctx;
  const rng = streams.spine(seed, z, reroll);
  const f0 = zoneFirst(z, H), f1 = f0 + H / 5 - 1;
  const floors = [];
  for (let f = f0; f <= f1; f++) {
    const k = skel[f];
    floors.push({ n: f, kind: k.kind, setPiece: k.setPiece, landing: k.landing, arrivalX: null, downX: null, mirror: false, shaft: null, specials: k.specials.slice(), atrium: null, wantAtrium: k.atrium, ...(k.bossFloor ? { bossFloor: k.bossFloor } : {}) });
  }
  const at = (f) => floors[f - f0];
  // Elevator shaft: one column through part of the zone.
  let shaft = null;
  const runCands = floors.filter((fl) => fl.kind === 'gen' && !fl.landing && !fl.setPiece && fl.n < H - 1);
  if (runCands.length >= 2 && rng.chance(0.75)) {
    // the longest stretch of consecutive eligible floors
    const runs = [];
    let cur = [];
    for (const fl of floors) {
      if (runCands.includes(fl)) cur.push(fl.n); else { if (cur.length) runs.push(cur); cur = []; }
    }
    if (cur.length) runs.push(cur);
    const ok = runs.filter((r) => r.length >= 2);
    if (ok.length) {
      const r = rng.pick(ok);
      const len = rng.int(2, Math.min(r.length, 6));
      const start = rng.int(0, r.length - len);
      const xs = COLS.filter((x) => x >= 112 && x <= FLOOR_W - 112 && Math.abs(x - E) >= 120 && (prevDown === null || Math.abs(x - prevDown) >= 64));
      shaft = { x: rng.pick(xs), from: r[start], to: r[start + len - 1] };
      for (let f = shaft.from; f <= shaft.to; f++) at(f).shaft = { x: shaft.x, drop: f < shaft.to, landing: f > shaft.from };
    }
  }
  // Stairs columns, top to bottom.
  for (let f = f0; f <= f1; f++) {
    const fl = at(f);
    fl.arrivalX = f === f0 ? prevDown : at(f - 1).downX;
    if (fl.kind !== 'gen') {
      const def = handFloors[fl.kind];
      if (fl.arrivalX === null) fl.arrivalX = def.arrivalX;
      fl.mirror = Math.abs(handFeature(def, false, 'arrivalX') - fl.arrivalX) > 1;
      if (fl.mirror && Math.abs(handFeature(def, true, 'arrivalX') - fl.arrivalX) > 1) { ctx.why = "hand"; return null; } // can't line up
      fl.downX = handFeature(def, fl.mirror, 'downX');
      continue;
    }
    if (fl.arrivalX === null) fl.arrivalX = rng.pick(COLS.filter((x) => !(fl.landing && Math.abs(x - E) < 112) && !(fl.shaft && Math.abs(x - fl.shaft.x) < 64)));
    // The next floor: hand-built ones fix this floor's stairs down.
    const next = f + 1 <= H ? (f + 1 <= f1 ? at(f + 1) : { n: f + 1, kind: f + 1 === H ? 'street' : 'gen', landing: isLanding(f + 1, H), shaft: null }) : null;
    if (next && next.kind !== 'gen') {
      const def = handFloors[next.kind];
      const opts = [def.arrivalX, FLOOR_W - def.arrivalX].filter((x) => Math.abs(x - fl.arrivalX) >= STAIR_MIN_APART);
      if (!opts.length) { ctx.why = "opts " + fl.arrivalX; return null; }
      fl.downX = opts[0];
      continue;
    }
    const bad = (x) => {
      if (Math.abs(x - fl.arrivalX) < STAIR_MIN_APART) return true;
      if ((fl.landing || next?.landing) && Math.abs(x - E) < 112) return true;
      if (fl.shaft && Math.abs(x - fl.shaft.x) < 64) return true;
      if (next && f + 1 <= f1 && at(f + 1).shaft && Math.abs(x - at(f + 1).shaft.x) < 64) return true;
      // the vault sits at a floor end: keep one end clear of stairs and shafts
      if (fl.specials.includes('vault')) {
        const fs = [fl.arrivalX, x, fl.shaft?.x].filter((q) => q != null);
        const VW = 144 + WALL_MARGIN;
        if (!fs.every((q) => q > VW) && !fs.every((q) => q < FLOOR_W - VW)) return true;
      }
      return false;
    };
    const xs = COLS.filter((x) => !bad(x));
    if (!xs.length) { ctx.why = `cols f${f} arr ${fl.arrivalX} E ${E} shaft ${fl.shaft?.x} next ${next?.n}`; return null; }
    fl.downX = rng.pick(xs);
  }
  // Atrium pairs: an upper room and the lower one straight below it at the
  // same x, clear of both floors' stairs and shafts. If no x fits, the pair
  // is dropped (the set piece falls back to the one-floor concourse).
  for (const fl of floors) {
    const want = fl.wantAtrium;
    if (!want || want.part !== 'upper') continue;
    const lo = at(fl.n + 1);
    const ok = (x0) => [fl, lo].every((q) => [q.arrivalX, q.downX, q.shaft?.x].every((fx) => fx == null || fx <= x0 - WALL_MARGIN || fx >= x0 + 240 + WALL_MARGIN));
    const xs = [];
    for (let x0 = 0; x0 + 240 <= FLOOR_W; x0 += GRID) if (ok(x0) && (x0 === 0 || x0 >= 96) && (x0 + 240 === FLOOR_W || x0 + 240 <= FLOOR_W - 96)) xs.push(x0);
    if (!lo || !xs.length) continue;
    const x0 = rng.pick(xs);
    fl.atrium = { part: 'upper', x0, setPiece: !!want.setPiece };
    lo.atrium = { part: 'lower', x0, setPiece: !!want.setPiece };
  }
  return { z, reroll, f0, f1, floors, shaft };
}

// No rescue above floor RESCUE_MIN, Nick no higher than NICK_MIN,
// rescues (Nick included) RESCUE_GAP floors apart where the blocks allow,
// and never closer than RESCUE_NEVER (that block goes without)
export const RESCUE_MIN = 3, NICK_MIN = 4, RESCUE_GAP = 3, RESCUE_NEVER = 2;
// The trap room's wall switch, further out from its door when there's room
export const SWITCH_OUT = 36;
// Tower-level placements across zones: rescues (one per block of 4 floors),
// Nick (zone 1 or 2), the robot lab and its keycard (zone 3), the vault and
// its key in a zone-4 records room. Plus a survivor at every second landing.
function placeSpecials(ctx, skel) {
  const { seed, height: H } = ctx;
  const rng = streams.tower(seed, 7);
  const all = skel.slice(1);
  const byN = (n) => skel[n];
  const plain = (fl) => fl.kind === 'gen' && !fl.landing && !fl.setPiece && !fl.bossFloor;
  const placements = { rescues: [], landingRescues: [], nick: null, robotLab: null, keycard: null, vault: null, vaultKey: null, atriums: [] };
  const zoneFloors = (z) => all.filter((fl) => zoneOf(fl.n, H) === z && plain(fl)).map((fl) => fl.n);
  // Rescues spread out (request 76) and not on the
  // top two floors, so a short run is a mix of finds, not rescue after rescue.
  // Nick comes first, on floor 4 or deeper in zone 1 or 2, and he is his
  // block's rescue; every rescue is at least RESCUE_GAP floors from the next
  // (or as far as its block allows).
  const nickOpts = [...zoneFloors(0), ...zoneFloors(1)].filter((n) => n >= NICK_MIN);
  placements.nick = rng.pick(nickOpts.length ? nickOpts : [...zoneFloors(0), ...zoneFloors(1)]);
  byN(placements.nick).specials.push('nick');
  const taken = [placements.nick];
  const blocks = [];
  for (let b = 1; b <= H; b += 4) {
    if (placements.nick >= b && placements.nick < b + 4) { blocks.push(null); continue; }
    const elig = [];
    for (let f = Math.max(b, RESCUE_MIN); f < b + 4 && f <= H; f++) if (plain(byN(f))) elig.push(f);
    blocks.push(elig);
  }
  blocks.forEach((elig, k) => {
    if (!elig || !elig.length) return;
    const gap = (f) => Math.min(...taken.map((g) => Math.abs(f - g)));
    // look one block ahead: leave it a floor RESCUE_GAP down if it can have one
    const next = blocks.slice(k + 1).find((q) => q && q.length);
    const okNext = (n) => Math.abs(n - placements.nick) >= RESCUE_GAP;
    const roomAhead = (f) => !next || !next.some(okNext) || next.some((n) => okNext(n) && n - f >= RESCUE_GAP);
    const spaced = elig.filter((f) => gap(f) >= RESCUE_GAP);
    const ahead = spaced.filter(roomAhead);
    const best = Math.max(...elig.map(gap));
    if (best < RESCUE_NEVER) return; // never two rescues on neighbouring floors: this block skips its one
    const f = rng.pick(ahead.length ? ahead : spaced.length ? spaced : elig.filter((q) => gap(q) === best));
    placements.rescues.push(f); taken.push(f);
    byN(f).specials.push('rescue');
  });
  placements.rescues.sort((a, b) => a - b);
  // where the early hidden room is due (it moves down a floor if it won't fit)
  const hOpts = all.filter((fl) => fl.n >= 2 && fl.n <= EARLY_HIDDEN && plain(fl) && !fl.atrium).map((fl) => fl.n);
  ctx.hiddenAt = hOpts.length ? rng.pick(hOpts) : null;
  const landings = all.filter((fl) => fl.landing).map((fl) => fl.n);
  landings.forEach((n, k) => { if (k % 2 === 1) { placements.landingRescues.push(n); byN(n).specials.push('landingRescue'); } });
  const z3 = zoneFloors(2);
  placements.robotLab = rng.pick(z3);
  placements.keycard = rng.pick(z3.filter((n) => n <= placements.robotLab));
  byN(placements.robotLab).specials.push('robotLab');
  byN(placements.keycard).specials.push('keycard');
  const z4 = zoneFloors(3);
  placements.vault = rng.pick(z4);
  placements.vaultKey = rng.pick(z4.filter((n) => n <= placements.vault));
  byN(placements.vault).specials.push('vault');
  byN(placements.vaultKey).specials.push('vaultKey');
  // The Mall Atrium set piece is a two-floor pair: the zone's first floor and
  // the one below it. Taller towers get one more (quiet) pair in zone 4.
  const a0 = zoneFirst(3, H);
  if (byN(a0 + 1) && plain(byN(a0 + 1)) && zoneOf(a0 + 1, H) === 3) {
    byN(a0).atrium = { part: 'upper', setPiece: true }; byN(a0 + 1).atrium = { part: 'lower', setPiece: true };
    placements.atriums.push(a0);
  }
  if (H >= 50) {
    const free = (n) => byN(n) && plain(byN(n)) && zoneOf(n, H) === 3 && !byN(n).atrium && !byN(n).specials.length;
    const opts = z4.filter((n) => free(n) && free(n + 1));
    if (opts.length) {
      const n = rng.pick(opts);
      byN(n).atrium = { part: 'upper', setPiece: false }; byN(n + 1).atrium = { part: 'lower', setPiece: false };
      placements.atriums.push(n);
    }
  }
  return placements;
}

// ---------------------------------------------------------------- floors
function poolFor(templates, z) {
  return templates.filter((t) => !t.special && (t.zones || []).includes(z + 1));
}

export const HIDDEN_CHANCE = 0.3;
// request 76: a hidden room on floors 2 to EARLY_HIDDEN in every tower
export const EARLY_HIDDEN = 5;
// ...or, when no floor up to there can take one (a first tower's floor 4 holds
// its rescue), the first that can, no deeper than HIDDEN_LATEST
export const HIDDEN_LATEST = 8;

export function fillFloor(ctx, fl, reroll) {
  const { seed, height: H, templates, handFloors, elevatorX: E } = ctx;
  const z = zoneOf(fl.n, H);
  const rng = streams.floor(seed, fl.n, reroll);
  if (fl.kind !== 'gen') return buildHandFloor(ctx, fl, handFloors[fl.kind], z, rng);
  const feats = [
    { t: 'stairsUp', x: fl.arrivalX, roof: fl.n === 1 },
    { t: fl.n === H ? 'exit' : 'stairsDown', x: fl.downX },
  ];
  if (fl.shaft) feats.push({ t: 'shaft', x: fl.shaft.x, drop: fl.shaft.drop, landing: fl.shaft.landing });
  const pool = poolFor(templates, z);
  const minW = Math.min(...pool.map((t) => t.w[0]));
  // Pinned rooms: the landing (its elevator on the elevator column), the set
  // piece, the atrium halves (fixed x from the spine) and the rooms the
  // tower's placements need on this floor (README "pinFor"). Each has a
  // list of possible placements in seeded order; combos of non-overlapping
  // placements are tried in turn, the gaps filled from the zone's pool.
  const byId = (id) => templates.find((t) => t.id === id);
  const groups = [];
  if (fl.landing) {
    const t = byId('landing');
    const pin = t.pins.find((p) => p.t === 'elevator'); // anchored 'l'
    const opts = [];
    for (const w of widthsOf(t)) for (const flip of [false, true]) {
      const x0 = flip ? E + pin.x - w : E - pin.x;
      opts.push({ tpl: t, x0, w, flip });
    }
    groups.push(rng.shuffle(opts));
  }
  const optsFor = (t, fixedX0 = null) => {
    const ends = [], mid = [];
    for (const w of widthsOf(t)) {
      const xs = fixedX0 !== null ? [fixedX0] : [];
      if (fixedX0 === null) for (let x0 = 0; x0 + w <= FLOOR_W; x0 += GRID) xs.push(x0);
      for (const x0 of xs) {
        if (x0 < 0 || x0 + w > FLOOR_W) continue;
        const atEnd = x0 === 0 || x0 + w === FLOOR_W;
        if (t.floorEnd === 'require' && !atEnd) continue;
        const flip = t.noFlip || t.atrium ? false : rng.chance(0.5);
        const inside = feats.filter((f) => f.x >= x0 && f.x < x0 + w);
        if (t.noFeatures && feats.some((f) => f.x > x0 - WALL_MARGIN && f.x < x0 + w + WALL_MARGIN)) continue;
        if (!t.noFeatures) {
          if (feats.some((f) => (f.x >= x0 + w && f.x < x0 + w + WALL_MARGIN) || (f.x < x0 && f.x > x0 - WALL_MARGIN))) continue;
          if (inside.length) { const lay = layoutRoom(t, x0, w, flip); if (!inside.every((f) => inFree(lay, f.x))) continue; }
        }
        (atEnd && t.floorEnd ? ends : mid).push({ tpl: t, x0, w, flip });
      }
    }
    return [...rng.shuffle(ends), ...rng.shuffle(mid)].slice(0, 36);
  };
  if (fl.setPiece && fl.setPiece !== 'street') {
    if (fl.setPiece === 'atrium' && fl.atrium) groups.push(optsFor(byId('atrium-upper'), fl.atrium.x0));
    else { const t = byId(`set-${fl.setPiece}`); if (t) groups.push(optsFor(t)); }
  } else if (fl.atrium) {
    groups.push(optsFor(byId(fl.atrium.part === 'upper' ? 'atrium-upper' : 'atrium-lower'), fl.atrium.x0));
  }
  if (fl.atrium && fl.atrium.part === 'lower' && fl.setPiece) groups.push(optsFor(byId('atrium-lower'), fl.atrium.x0));
  // a boss floor's arena: between the arrival stairs and the stairs down when it fits
  if (fl.bossFloor && byId('boss-arena')) {
    const all = optsFor(byId('boss-arena')), lo = Math.min(fl.arrivalX, fl.downX), hi = Math.max(fl.arrivalX, fl.downX);
    const mid = all.filter((o) => o.x0 > lo && o.x0 + o.w < hi);
    groups.push(mid.length ? mid : all);
  }
  const PIN = { rescue: 'trap-room', nick: 'trap-room', robotLab: 'robot-lab', keycard: 'lab-office', vault: 'vampire-vault', vaultKey: 'records-room' };
  const pinned = [];
  for (const sp of fl.specials) {
    const id = PIN[sp];
    if (!id) continue;
    if (id === 'trap-room' || !pinned.includes(id)) { pinned.push(id); const t = byId(id); if (t) groups.push(optsFor(t).map((o) => ({ ...o, for: sp }))); }
  }
  if (groups.some((g) => !g.length)) return { ok: false, reason: 'a pinned room has no place' };
  // A hidden room on some floors: at a floor end behind a cracked wall (Mk IV
  // and blueprints show it). Optional: if it doesn't fit, the floor has none.
  // Its own stream, so the decision doesn't shift with rerolls.
  let hiddenGroup = null;
  // Request 76: none on floor 1; one is due on a floor from ctx.hiddenAt
  // (picked in 2-EARLY_HIDDEN) to EARLY_HIDDEN, until one is in.
  const due = !ctx.earlyHidden && ctx.hiddenAt && fl.n >= ctx.hiddenAt && fl.n <= HIDDEN_LATEST;
  if (fl.n > 1 && !fl.setPiece && !fl.landing && !fl.atrium && !fl.bossFloor && reroll < (due ? 3 : 2)) { // a floor that won't fill with one gets none
    const hr = new Rng(hash(seed, 'hidden', fl.n, reroll));
    const hp = templates.filter((t) => t.hidden && (t.zones || []).includes(z + 1));
    if (hp.length && (hr.chance(HIDDEN_CHANCE) || due)) { const o = optsFor(hr.pick(hp)); if (o.length) { hiddenGroup = o; groups.push(o); } }
  }
  const okGap = (g) => g === 0 || g >= minW;
  const combos = [];
  let budget = 3000;
  let order = groups.map((g, i) => i).sort((p, q) => groups[p].length - groups[q].length);
  const pick = (k, chosen) => {
    if (combos.length >= 6 || --budget < 0) return;
    if (k === order.length) {
      const fixed = chosen.slice().sort((u, v) => u.x0 - v.x0);
      let pos = 0;
      for (const f of fixed) { if (f.x0 < pos || !okGap(f.x0 - pos)) return; pos = f.x0 + f.w; }
      // two rooms with their own door kinds (trap, vault, hidden) never share a wall
      for (let i = 1; i < fixed.length; i++) if (fixed[i].x0 === fixed[i - 1].x0 + fixed[i - 1].w && fixed[i].tpl.door && fixed[i - 1].tpl.door) return;
      if (!okGap(FLOOR_W - pos)) return;
      combos.push(fixed);
      return;
    }
    for (const o of groups[order[k]]) {
      if (chosen.some((c) => o.x0 < c.x0 + c.w && c.x0 < o.x0 + o.w)) continue;
      if (chosen.some((c) => { const g = o.x0 >= c.x0 + c.w ? o.x0 - c.x0 - c.w : c.x0 - o.x0 - o.w; return g > 0 && g < minW; })) continue;
      chosen.push(o); pick(k + 1, chosen); chosen.pop();
      if (combos.length >= 6 || budget < 0) return;
    }
  };
  pick(0, []);
  if (!combos.length && hiddenGroup) {
    groups.splice(groups.indexOf(hiddenGroup), 1);
    order = groups.map((g, i) => i).sort((p, q) => groups[p].length - groups[q].length);
    budget = 3000; pick(0, []);
  }
  if (!combos.length) return { ok: false, reason: 'no place for pinned rooms' };
  let lastReason = '';
  for (const fixed of combos) {
    const rooms = [];
    let pos = 0, ok = true;
    for (const fx of fixed) {
      if (!fillSegment(rng, pos, fx.x0, pool, feats, rooms, fl.n)) { ok = false; lastReason = 'stuck filling'; break; }
      const room = makeRoom(rooms.length, fx.tpl, fx.x0, fx.w, fx.flip, fl.n);
      room.pinFor = fx.for || null;
      for (const f of feats) if (f.x >= fx.x0 && f.x < fx.x0 + fx.w) {
        // a stairs column inside a pinned room must still be in its free span
        if (!room.free.some(([a, b]) => f.x >= a && f.x <= b)) { ok = false; lastReason = 'feature in pinned room'; }
        room.features.push({ ...f });
      }
      if (!ok) break;
      dropNear(room);
      rooms.push(room);
      pos = fx.x0 + fx.w;
    }
    if (!ok) continue;
    if (!fillSegment(rng, pos, FLOOR_W, pool, feats, rooms, fl.n)) { lastReason = 'stuck filling'; continue; }
    if (rooms.length < ROOMS_MIN || rooms.length > ROOMS_MAX) { lastReason = `rooms ${rooms.length}`; continue; }
    const fd = assemble(ctx, fl, z, rooms);
    populate(ctx, fd, rng);
    const why = secretsReachable(fd);
    if (why) { lastReason = why; continue; }
    return { ok: true, fd };
  }
  return { ok: false, reason: lastReason };
}

function assemble(ctx, fl, z, rooms, doorKinds = {}) {
  const fd = {
    n: fl.n, zone: z, kind: fl.kind, setPiece: fl.setPiece, landing: fl.landing, specials: fl.specials.slice(),
    arrivalX: fl.arrivalX, downX: fl.downX, travel: Math.sign(fl.downX - fl.arrivalX) || 1,
    rooms, doors: [], vents: [], zombies: [], drums: [], loot: [], turrets: [], signs: [],
    lasers: [], lockdowns: [], cameras: [], blueprints: [], glass: [], lockers: [], items: [],
    survivors: [], traps: [], bays: [], coffins: [], tanks: [], siege: null,
  };
  fd.atrium = fl.atrium || null;
  if (fl.bossFloor) fd.bossFloor = fl.bossFloor;
  for (let i = 0; i + 1 < rooms.length; i++) {
    // a trap room's door is a lockdown door; the vault's is the vault door
    const special = rooms[i].door || rooms[i + 1].door;
    const kind = rooms[i].door === 'vault' || rooms[i + 1].door === 'vault' ? 'vault' : special || doorKinds[i] || 'door';
    fd.doors.push({ i, id: `${fl.n}-d${i}`, x: rooms[i].x1, rooms: [i, i + 1], kind });
  }
  // Atrium halves: the balcony edge and escalator top above, the landing span
  // and escalator foot below (entry places for the floor graph).
  for (const r of rooms) {
    const at = r.x.atrium;
    if (!at || at.part === 'concourse') continue;
    if (at.balcony) r.features.push({ t: 'balcony', x: (at.balcony.x0 + at.balcony.x1) / 2, x0: at.balcony.x0, x1: at.balcony.x1 });
    if (at.landing) r.features.push({ t: 'atrLanding', x: (at.landing.x0 + at.landing.x1) / 2, x0: at.landing.x0, x1: at.landing.x1 });
    if (at.esc) r.features.push({ t: at.esc.end === 'top' ? 'escTop' : 'escBottom', x: at.esc.x, to: at.esc.to });
  }
  // Vents: runs of adjacent vent rooms share one duct.
  let run = null;
  for (const r of rooms) {
    if (r.vent) {
      if (!run) { run = { i: fd.vents.length, x0: r.x0, x1: r.x1, rooms: [], grates: [] }; fd.vents.push(run); }
      run.x1 = r.x1; run.rooms.push(r.i);
      r.grateXs.forEach((x, k) => run.grates.push({ id: `${fl.n}-${r.i}-g${k}`, x, room: r.i }));
      r.ventIndex = run.i;
    } else run = null;
  }
  // The arrival room starts lit: you can see where you are.
  const arr = rooms.find((r) => r.features.some((f) => f.t === 'stairsUp'));
  if (arr) arr.start = true;
  return fd;
}

export const HEAVY_TYPES = ['flamethrower', 'rocket'];

function populate(ctx, fd, rng) {
  const z = fd.zone;
  const [dmin, dmax] = DENSITY[z];
  const away = fd.travel;
  const kinds = KIND_TABLE[z];
  const hasKind = (k) => kinds.some((e) => e[0] === k);
  const sp = new Set(fd.specials);
  for (const r of fd.rooms) {
    if (r.start || r.safe || r.noSpawns) continue;
    const forced = r.setPiece === 'party';
    let n = forced ? r.spawnXs.length : rng.int(dmin, dmax);
    n = Math.min(n, r.spawnXs.length * 2);
    const idx = rng.shuffle(r.spawnXs.map((_, k) => k));
    for (let k = 0; k < n; k++) {
      const si = idx[k % idx.length];
      const base = r.spawnXs[si];
      const x = base + (k >= idx.length ? 14 : 0) + rng.int(-6, 6);
      const pref = r.spawnK[si];
      let type = forced ? 'shambler' : rng.weighted(kinds, (e) => e[1])[0];
      if (pref && hasKind(pref)) type = pref;
      const asleep = forced ? true : rng.chance(SLEEP_CHANCE[z]);
      const face = asleep ? (rng.chance(0.5) ? 1 : -1) : (rng.chance(0.5) ? away : -away);
      fd.zombies.push({ id: `${r.id}-${k}`, type, room: r.i, x: Math.max(r.x0 + 12, Math.min(r.x1 - 12, x)), asleep, face, party: forced });
    }
    // The Mall Atrium's horde on the concourse (the one-floor fallback, or the
    // lower half of the set-piece pair): ordinary zombies, just many.
    const hd = r.x.horde || (r.x.atrium && r.x.atrium.part === 'lower' && fd.atrium && fd.atrium.setPiece ? { count: 10, spawnAt: [-70, -30, 10, 50].map((o) => r.x0 + r.w / 2 + o) } : null);
    if (hd) for (let k = 0; k < hd.count; k++) {
      const x = hd.spawnAt[k % hd.spawnAt.length] + rng.int(-18, 18);
      const type = rng.weighted(kinds, (e) => e[1])[0];
      const asleep = rng.chance(0.35);
      fd.zombies.push({ id: `${r.id}-h${k}`, type: type === 'crawler' ? 'shambler' : type, room: r.i, x: Math.max(r.x0 + 12, Math.min(r.x1 - 12, x)), asleep, face: rng.chance(0.5) ? 1 : -1, party: false });
    }
  }
  // Crawlers in vents (zone 4 on): one now and then in a duct.
  if (hasKind('crawler')) for (const v of fd.vents) {
    if (!rng.chance(0.35) || v.x1 - v.x0 < 160) continue;
    const x = rng.range(v.x0 + 40, v.x1 - 40);
    fd.zombies.push({ id: `${fd.n}-v${v.i}-c`, type: 'crawler', room: fd.rooms.findIndex((q) => x < q.x1), x: Math.round(x), asleep: rng.chance(0.4), face: rng.chance(0.5) ? 1 : -1, party: false, vent: v.i });
  }
  // Fuel drums: 2-4 a floor (the party floor's bar drum is pinned).
  const drumSpots = [];
  for (const r of fd.rooms) if (!r.start && !r.safe && r.door !== 'vault') r.drumSpots.forEach((x, k) => drumSpots.push({ r, x, k, pinned: r.setPiece === 'party' }));
  const pinnedD = drumSpots.filter((d) => d.pinned);
  const pickD = rng.shuffle(drumSpots.filter((d) => !d.pinned)).slice(0, Math.max(0, rng.int(2, 4) - pinnedD.length));
  for (const d of [...pinnedD, ...pickD]) fd.drums.push({ id: `${d.r.id}-d${d.k}`, x: d.x, room: d.r.i });
  // Loot: supplies crates, snacks and medkits at the templates' loot spots.
  for (const r of fd.rooms) {
    if (r.safe) continue;
    r.lootSpots.forEach((l, k) => {
      const id = `${r.id}-l${k}`;
      if (l.k === 'crate' && (l.always || rng.chance(0.45))) fd.loot.push({ id, kind: 'crate', x: l.x, room: r.i, amount: rng.int(2, 5) + (r.rare ? 4 : 0) });
      if (l.k === 'snack' && (l.always || rng.chance(0.7))) fd.loot.push({ id, kind: 'snack', x: l.x, room: r.i, heal: l.heal ?? 2 });
      if (l.k === 'medkit' && (l.always || rng.chance(0.5))) fd.loot.push({ id, kind: 'medkit', x: l.x, room: r.i });
    });
  }
  // Security and the rooms with a mechanic. Ids are stable from the seed.
  for (const r of fd.rooms) {
    const X = r.x;
    X.lasers.forEach((q, k) => fd.lasers.push({ id: `${r.id}-z${k}`, x: q.x, beam: q.beam, room: r.i }));
    X.lockdowns.forEach((q, k) => fd.lockdowns.push({ id: `${r.id}-k${k}`, x: q.x, switches: q.switches, room: r.i }));
    X.turrets.forEach((q, k) => fd.turrets.push({ id: `${r.id}-t${k}`, x: q.x, y: q.y, box: q.box, room: r.i }));
    if (X.cameras) fd.cameras.push({ id: `${r.id}-cam`, x: X.cameras.x, floors: X.cameras.floors, room: r.i });
    if (X.blueprints) fd.blueprints.push({ id: `${r.id}-bp`, x: X.blueprints.x, room: r.i });
    X.glassShards.forEach((q, k) => { if (z <= 1) fd.glass.push({ id: `${r.id}-g${k}`, x0: q.x0, x1: q.x1, room: r.i }); });
    // a glass-walled room in zones 1-2 sometimes has a patch of broken glass
    if (z <= 1 && r.glass && !X.glassShards.length && !r.setPiece && rng.chance(0.3)) {
      const w = rng.pick([16, 20, 24]);
      const cx = rng.range(r.x0 + 30, r.x1 - 30 - w);
      const clear = !r.features.some((f) => Math.abs(f.x - cx - w / 2) < 30);
      if (clear) fd.glass.push({ id: `${r.id}-gx`, x0: Math.round(cx), x1: Math.round(cx) + w, room: r.i });
    }
    if (X.gunLocker) {
      const heavy = rng.chance(X.gunLocker.chance) ? rng.pick(X.gunLocker.pool) : null;
      fd.lockers.push({ id: `${r.id}-gl`, x: X.gunLocker.x, room: r.i, heavy, amount: rng.int(4, 8) });
    }
    if (X.heavy && (X.heavy.always || rng.chance(0.5))) fd.items.push({ id: `${r.id}-hv`, kind: 'heavy', type: rng.pick(X.heavy.pool), x: X.heavy.x, room: r.i });
    if (X.keySpot && ((X.keySpot.k === 'keycard' && sp.has('keycard')) || (X.keySpot.k === 'vaultKey' && sp.has('vaultKey'))) && !fd.items.some((q) => q.kind === 'key')) {
      fd.items.push({ id: `${fd.n}-key-${X.keySpot.k}`, kind: 'key', type: X.keySpot.k, x: X.keySpot.x, room: r.i });
    }
    if (X.survivor) fd.survivors.push({ id: `${r.id}-sv`, x: X.survivor.x, room: r.i, why: 'suite' });
    if (X.trap) {
      const why = r.pinFor || 'rescue';
      fd.survivors.push({ id: `${r.id}-sv`, x: X.trap.survivor, room: r.i, why, trap: true });
      // the wall switch: outside the trap room's door(s), on the neighbour's side
      for (const d of fd.doors) {
        if (d.rooms[0] !== r.i && d.rooms[1] !== r.i) continue;
        const outside = d.rooms[0] === r.i ? 1 : -1;
        // further out (SWITCH_OUT) when it stays well inside the neighbour,
        // clear of its other doors, features and solid props; else the template's spot
        let dx = X.trap.switchOutside;
        {
          const nb = fd.rooms[d.rooms[0] === r.i ? d.rooms[1] : d.rooms[0]], x = d.x + outside * SWITCH_OUT;
          const clear = nb && x >= nb.x0 + 14 && x <= nb.x1 - 14 && !fd.doors.some((q) => q.id !== d.id && Math.abs(q.x - x) < 18) && !nb.features.some((q) => Math.abs(q.x - x) < 16) && !(nb.props || []).some((p) => p.solid && x > p.x0 - 8 && x < p.x1 + 8);
          if (clear) dx = SWITCH_OUT;
        }
        fd.traps.push({ id: `${r.id}-sw${d.rooms[0] === r.i ? 'r' : 'l'}`, door: d.id, room: r.i, x: d.x + outside * dx });
      }
    }
    if (X.chargingBay) fd.bays.push({ id: `${r.id}-bay`, x: X.chargingBay.x, room: r.i, needs: X.chargingBay.needs, hero: X.chargingBay.hero });
    if (X.coffin) fd.coffins.push({ id: `${r.id}-cof`, x: X.coffin.x, room: r.i, hero: X.coffin.hero });
    X.tanks.forEach((x, k) => fd.tanks.push({ id: `${r.id}-k${k}`, x, room: r.i }));
    if (X.siege) fd.siege = { room: r.i, waves: X.siege.waves, perWave: X.siege.perWave, liftAt: X.siege.liftAt, waveFrom: X.siege.waveFrom };
  }
  // A survivor waits in every second relay landing (joins when it's powered).
  if (sp.has('landingRescue')) {
    const lr = fd.rooms.find((q) => q.tpl === 'landing');
    if (lr) { const fz = lr.features.find((f) => f.t === 'fuse'); fd.survivors.push({ id: `${lr.id}-sv`, x: Math.round((fz ? fz.x : lr.x0 + lr.w / 2) + (lr.flip ? -24 : 24)), room: lr.i, why: 'landing' }); }
  }
}

// Everything a survivor has to reach on this floor (trap switches, keys, the
// charging bay, the atrium's escalator and balcony) is reachable from the
// floor's entry places, for both movement kinds. Returns a reason or null.
export function secretsReachable(fd) {
  const sets = {};
  for (const kind of ['std', 'u9']) {
    const { edges, entries } = buildGraph(fd, kind);
    const seen = new Set([...entries].filter((n) => edges.has(n)));
    const q = [...seen];
    while (q.length) { const n = q.pop(); for (const m of edges.get(n) || []) if (!seen.has(m)) { seen.add(m); q.push(m); } }
    sets[kind] = seen;
  }
  const at = (x) => { const rm = fd.rooms.find((q) => x >= q.x0 && x < q.x1); return rm ? `r${rm.i}:${regionAt(rm, x)}` : null; };
  const ok = (x) => sets.std.has(at(x)) && sets.u9.has(at(x));
  for (const t of fd.traps) if (!ok(t.x)) return 'trap switch unreachable';
  for (const k of fd.items) if (k.kind === 'key' && !ok(k.x)) return 'key unreachable';
  for (const b of fd.bays) if (!ok(b.x)) return 'bay unreachable';
  for (const r of fd.rooms) for (const f of r.features) if ((f.t === 'escTop' || f.t === 'balcony') && !ok(f.x)) return 'atrium unreachable';
  return null;
}

// Hand-built floors (teaching floors, the Street Doors): rooms in order with
// their contents written out. Mirroring reverses them.
function buildHandFloor(ctx, fl, def, z, rng) {
  const { templates } = ctx;
  let rdefs = def.rooms.map((r) => ({ ...r }));
  if (fl.mirror) {
    rdefs = rdefs.reverse().map((r) => ({
      ...r, flip: !r.flip,
      zombies: (r.zombies || []).map((q) => ({ ...q, x: r.w - q.x, face: -(q.face || 1) })),
      drums: (r.drums || []).map((x) => r.w - x),
      loot: (r.loot || []).map((l) => ({ ...l, x: r.w - l.x })),
      signs: (r.signs || []).map((s) => ({ ...s, x: r.w - s.x })),
      turrets: (r.turrets || []).map((t) => ({ ...t, x: r.w - t.x, box: r.w - t.box })),
    }));
  }
  const rooms = [];
  let pos = 0;
  const feats = [
    { t: 'stairsUp', x: fl.arrivalX, roof: fl.n === 1 },
    { t: fl.kind === 'street' ? 'exit' : 'stairsDown', x: fl.downX },
  ];
  // door kinds by door index (between room i and i+1), e.g. { "3": "arch" }
  const doorKinds = {};
  const N = def.rooms.length;
  for (const [k, v] of Object.entries(def.doors || {})) doorKinds[fl.mirror ? N - 2 - Number(k) : Number(k)] = v;
  rdefs.forEach((rd, i) => {
    const tpl = typeof rd.tpl === 'string' ? templates.find((t) => t.id === rd.tpl) : { id: `hand-${def.id}-${i}`, ...rd.tpl };
    if (!tpl) throw new Error(`hand floor ${def.id}: no template ${rd.tpl}`);
    const room = makeRoom(i, tpl, pos, rd.w, !!rd.flip, fl.n);
    room.hand = rd;
    for (const f of feats) if (f.x >= pos && f.x < pos + rd.w) room.features.push({ ...f });
    rooms.push(room);
    pos += rd.w;
  });
  if (pos !== FLOOR_W) throw new Error(`hand floor ${def.id} is ${pos} wide`);
  const fd = assemble(ctx, fl, z, rooms, doorKinds);
  fd.hand = def.id;
  rooms.forEach((room) => {
    const rd = room.hand;
    (rd.zombies || []).forEach((q, k) => fd.zombies.push({ id: `${room.id}-${k}`, type: q.type || 'shambler', room: room.i, x: room.x0 + q.x, asleep: !!q.asleep, face: q.face || 1, party: !!q.party }));
    (rd.drums || []).forEach((x, k) => fd.drums.push({ id: `${room.id}-d${k}`, x: room.x0 + x, room: room.i }));
    (rd.loot || []).forEach((l, k) => fd.loot.push({ id: `${room.id}-l${k}`, kind: l.k, x: room.x0 + l.x, room: room.i, amount: l.amount || 3, heal: l.heal || 2 }));
    (rd.signs || []).forEach((s) => fd.signs.push({ x: room.x0 + s.x, y: s.y ?? 40, text: s.text, room: room.i }));
    (rd.turrets || []).forEach((t, k) => fd.turrets.push({ id: `${room.id}-t${k}`, x: room.x0 + t.x, y: t.y ?? 18, box: room.x0 + t.box, room: room.i }));
    if (rd.horde) fd.horde = { room: room.i, count: rd.horde };
    delete room.hand;
  });
  return { ok: true, fd };
}

// ---------------------------------------------------------------- tower
// drops: 1 = bosses never drop the same weapon twice (towers saved before it are 0)
// arms: 1 = no found weapon twice on a floor, nor again close by as far as it can (issue #21; towers saved before it are 0)
export function generateTower({ seed, height, templates, handFloors, firstTower = false, mobs = 0, drops = 1, parts = 0, arms = 0 }) {
  const H = height;
  const trng = streams.tower(seed, 0);
  const elevatorX = onGrid(trng.range(320, 1120)) ;
  const skel = skeleton(H, firstTower, mobs);
  const ctx = { seed, height: H, templates, handFloors, firstTower, elevatorX, skel, mobs };
  const placements = placeSpecials(ctx, skel);
  const spines = [];
  const floors = [null];
  const stats = { maxFloorRerolls: 0, maxSpineRerolls: 0, floorRerollsTotal: 0, spineRerollsTotal: 0, failures: [] };
  let prevDown = null;
  for (let z = 0; z < 5; z++) {
    let done = false;
    for (let sr = 0; sr <= SPINE_REROLLS && !done; sr++) {
      if (z === 0) ctx.earlyHidden = false;
      const spine = buildSpine(ctx, z, sr, prevDown);
      if (!spine) { stats.failures.push({ z, sr, reason: 'spine ' + ctx.why }); continue; }
      const zoneFloors = [];
      let ok = true;
      for (const fl of spine.floors) {
        let res = null, n = 0;
        for (; n <= FLOOR_REROLLS; n++) {
          res = fillFloor(ctx, fl, n);
          if (res.ok) {
            const chk = checkFloor(res.fd);
            if (chk.ok) break;
            res = { ok: false, reason: chk.reason };
          }
          stats.failures.push({ f: fl.n, n, reason: res.reason });
        }
        if (!res.ok) { ok = false; break; }
        res.fd.rerolls = n;
        if (fl.n >= 2 && fl.n <= HIDDEN_LATEST && res.fd.rooms.some((q) => q.hidden)) ctx.earlyHidden = true;
        stats.maxFloorRerolls = Math.max(stats.maxFloorRerolls, n);
        stats.floorRerollsTotal += n;
        zoneFloors.push(res.fd);
      }
      if (!ok) continue;
      stats.maxSpineRerolls = Math.max(stats.maxSpineRerolls, sr);
      stats.spineRerollsTotal += sr;
      spines.push(spine);
      floors.push(...zoneFloors);
      prevDown = spine.floors[spine.floors.length - 1].downX;
      done = true;
    }
    if (!done) throw new Error(`tower ${seed}/${H}: zone ${z + 1} could not be built (${JSON.stringify(stats.failures.slice(-3))})`);
  }
  // the atrium pairs that found a place on their spine
  placements.atriums = floors.filter((fd) => fd && fd.atrium && fd.atrium.part === 'upper').map((fd) => fd.n);
  if (stats.failures.length > 50) stats.failures.length = 50;
  // the Arsenal: found weapons on their own seeded streams, after every floor
  // is built (so nothing above draws differently; arsenal.js)
  let arsenal = placeArsenal(seed, H, floors, zoneOf);
  // the new zombies (tower.mobs = 1): kind swaps, elites, swarms, bosses, on
  // their own streams after everything else (Short: nothing; mobs.js)
  const mob = mobs ? mobsPass(seed, H, floors, { drops }) : null;
  // the same weapon again and again (issue #21): the spots stay, the repeats change (arsenal.js)
  if (arms) arsenal = varyArsenal(seed, H, floors, zoneOf, arsenal);
  // the getaway (tower.parts = 1): vehicle parts and reception radios, a last pass
  // on its own stream; kept at tower level, so no floor's data changes (convoy.js)
  const convoy = parts ? placeConvoy(seed, H, floors) : { parts: [], radios: [] };
  // snacks evened out over the tower (issue #11): the very last pass, on its own stream (snacks.js)
  if (!globalThis.__noSnackPass) placeSnacks(seed, H, floors, convoy); // (__noSnackPass: the build before it, for tools/save-roundtrip.mjs)
  return { seed, height: H, firstTower, elevatorX, spines, floors, placements, stats, arsenal, mobs: mobs ? 1 : 0, drops: drops ? 1 : 0, arms: arms ? 1 : 0, mob, parts: convoy.parts, radios: convoy.radios };
}

export { hash };
