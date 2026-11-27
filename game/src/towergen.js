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
import { streams, Rng, hash } from './rng.js';
import {
  FLOOR_W, GRID, ROOM_MIN, ROOM_MAX, ROOMS_MIN, ROOMS_MAX, STAIR_MIN_APART,
  COL_SPANS, DOOR_SPACING, FEATURE_HALF, WALL_W, SLEEP_CHANCE,
} from './consts.js';
import { checkFloor } from './graph.js';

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
    return { t: p.t, x0: px, x1: px + p.w, h: p.h, solid: !!p.solid, decor: !!p.decor, plat: !p.solid && !p.decor, art: p.art || null, y: p.y ?? null };
  });
  const grates = (tpl.grates || []).map(P);
  const spawns = (tpl.spawns || []).map(P);
  const loot = (tpl.loot || []).map((l) => ({ x: P(l), k: l.k }));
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
  return { props, grates, spawns, loot, drums, regions, free, edges, pins };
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
    props: lay.props, grateXs: lay.grates, spawnXs: lay.spawns, lootSpots: lay.loot, drumSpots: lay.drums,
    regions: lay.regions, edges: lay.edges, features: lay.pins.slice(), free: lay.free,
    safe: !!tpl.safe, noSpawns: !!tpl.safe, signs: [], theme: tpl.theme || null,
  };
}

// Loot, drum and spawn spots never sit on a stairs doorway or shaft door.
function dropNear(room) {
  const near = (x) => room.features.some((f) => Math.abs(f.x - x) < 22);
  room.lootSpots = room.lootSpots.filter((l) => !near(l.x));
  room.drumSpots = room.drumSpots.filter((x) => !near(x));
  room.spawnXs = room.spawnXs.filter((x) => !near(x) || room.spawnXs.length === 1);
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

function buildSpine(ctx, z, reroll, prevDown) {
  const { seed, height: H, firstTower, elevatorX: E, handFloors } = ctx;
  const rng = streams.spine(seed, z, reroll);
  const f0 = zoneFirst(z, H), f1 = f0 + H / 5 - 1;
  const floors = [];
  for (let f = f0; f <= f1; f++) {
    let kind = 'gen', setPiece = null;
    if (firstTower && f === 1) kind = 'teach1';
    else if (firstTower && f === 2) kind = 'teach2';
    else if (f === H) { kind = 'street'; setPiece = 'street'; }
    if (z < 4 && kind === 'gen') {
      const spFloor = firstTower && z === 0 ? 3 : f0;
      if (f === spFloor) setPiece = SET_PIECES[z];
    }
    floors.push({ n: f, kind, setPiece, landing: isLanding(f, H), arrivalX: null, downX: null, mirror: false, shaft: null, specials: [] });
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
      return false;
    };
    const xs = COLS.filter((x) => !bad(x));
    if (!xs.length) { ctx.why = `cols f${f} arr ${fl.arrivalX} E ${E} shaft ${fl.shaft?.x} next ${next?.n}`; return null; }
    fl.downX = rng.pick(xs);
  }
  return { z, reroll, f0, f1, floors, shaft };
}

// Tower-level placements across zones: rescues (one per block of 4 floors),
// Nick (zone 1 or 2), the robot lab and its keycard (zone 3), the vault and
// its key in a zone-4 records room. Plus a survivor at every second landing.
function placeSpecials(ctx, spines) {
  const { seed, height: H } = ctx;
  const rng = streams.tower(seed, 7);
  const all = spines.flatMap((s) => s.floors);
  const byN = (n) => all[n - 1];
  const plain = (fl) => fl.kind === 'gen' && !fl.landing && !fl.setPiece;
  const placements = { rescues: [], landingRescues: [], nick: null, robotLab: null, keycard: null, vault: null, vaultKey: null };
  for (let b = 1; b <= H; b += 4) {
    const elig = [];
    for (let f = b; f < b + 4 && f <= H; f++) if (plain(byN(f))) elig.push(f);
    if (!elig.length) continue;
    const f = rng.pick(elig);
    placements.rescues.push(f);
    byN(f).specials.push('rescue');
  }
  const landings = all.filter((fl) => fl.landing).map((fl) => fl.n);
  landings.forEach((n, k) => { if (k % 2 === 1) { placements.landingRescues.push(n); byN(n).specials.push('landingRescue'); } });
  const zoneFloors = (z) => spines[z].floors.filter(plain).map((fl) => fl.n);
  const nickOpts = [...zoneFloors(0), ...zoneFloors(1)];
  placements.nick = rng.pick(nickOpts);
  byN(placements.nick).specials.push('nick');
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
  return placements;
}

// ---------------------------------------------------------------- floors
function poolFor(templates, z) {
  return templates.filter((t) => !t.special && (t.zones || []).includes(z + 1));
}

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
  // Pinned rooms: the landing (its elevator on the elevator column) and the
  // set piece. Each has several possible placements; try a few in seeded order.
  const byId = (id) => templates.find((t) => t.id === id);
  const pinnedOpts = [];
  if (fl.landing) {
    const t = byId('landing');
    const pin = t.pins.find((p) => p.t === 'elevator'); // anchored 'l'
    const opts = [];
    for (const w of widthsOf(t)) for (const flip of [false, true]) {
      const x0 = flip ? E + pin.x - w : E - pin.x;
      opts.push({ tpl: t, x0, w, flip });
    }
    pinnedOpts.push(rng.shuffle(opts));
  }
  if (fl.setPiece && fl.setPiece !== 'street') {
    const t = byId(`set-${fl.setPiece}`);
    if (t) {
      const opts = [];
      for (const w of widthsOf(t)) for (let x0 = 0; x0 + w <= FLOOR_W; x0 += GRID) {
        if (feats.some((f) => f.x > x0 - WALL_MARGIN && f.x < x0 + w + WALL_MARGIN)) continue;
        opts.push({ tpl: t, x0, w, flip: rng.chance(0.5) });
      }
      pinnedOpts.push(rng.shuffle(opts));
    }
  }
  const okGap = (g) => g === 0 || g >= minW;
  const combos = [];
  const A = pinnedOpts[0] || [null], B = pinnedOpts[1] || [null];
  for (const p of A) for (const q of B) {
    const fixed = [p, q].filter(Boolean).sort((u, v) => u.x0 - v.x0);
    if (fixed.some((f) => f.x0 < 0 || f.x0 + f.w > FLOOR_W)) continue;
    let pos = 0, ok = true;
    for (const f of fixed) { if (f.x0 < pos || !okGap(f.x0 - pos)) { ok = false; break; } pos = f.x0 + f.w; }
    if (!ok || !okGap(FLOOR_W - pos)) continue;
    combos.push(fixed);
    if (combos.length >= 6) break;
  }
  if (!combos.length) return { ok: false, reason: 'no place for pinned rooms' };
  let lastReason = '';
  for (const fixed of combos) {
    const rooms = [];
    let pos = 0, ok = true;
    for (const fx of fixed) {
      if (!fillSegment(rng, pos, fx.x0, pool, feats, rooms, fl.n)) { ok = false; lastReason = 'stuck filling'; break; }
      const room = makeRoom(rooms.length, fx.tpl, fx.x0, fx.w, fx.flip, fl.n);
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
    return { ok: true, fd };
  }
  return { ok: false, reason: lastReason };
}

function assemble(ctx, fl, z, rooms, doorKinds = {}) {
  const fd = {
    n: fl.n, zone: z, kind: fl.kind, setPiece: fl.setPiece, landing: fl.landing, specials: fl.specials.slice(),
    arrivalX: fl.arrivalX, downX: fl.downX, travel: Math.sign(fl.downX - fl.arrivalX) || 1,
    rooms, doors: [], vents: [], zombies: [], drums: [], loot: [], turrets: [], signs: [],
  };
  for (let i = 0; i + 1 < rooms.length; i++) {
    fd.doors.push({ i, id: `${fl.n}-d${i}`, x: rooms[i].x1, rooms: [i, i + 1], kind: doorKinds[i] || 'door' });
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

function populate(ctx, fd, rng) {
  const z = fd.zone;
  const [dmin, dmax] = DENSITY[z];
  const away = fd.travel;
  for (const r of fd.rooms) {
    if (r.start || r.safe || r.noSpawns) continue;
    const forced = r.setPiece === 'party';
    let n = forced ? r.spawnXs.length : rng.int(dmin, dmax);
    n = Math.min(n, r.spawnXs.length * 2);
    const spots = rng.shuffle(r.spawnXs.slice());
    for (let k = 0; k < n; k++) {
      const base = spots[k % spots.length];
      const x = base + (k >= spots.length ? 14 : 0) + rng.int(-6, 6);
      const type = forced ? 'shambler' : rng.weighted(KIND_TABLE[z], (e) => e[1])[0];
      const asleep = forced ? true : rng.chance(SLEEP_CHANCE[z]);
      const face = asleep ? (rng.chance(0.5) ? 1 : -1) : (rng.chance(0.5) ? away : -away);
      fd.zombies.push({ id: `${r.id}-${k}`, type, room: r.i, x: Math.max(r.x0 + 12, Math.min(r.x1 - 12, x)), asleep, face, party: forced });
    }
  }
  // Fuel drums: 2-4 a floor (the party floor's bar drum is pinned).
  const drumSpots = [];
  for (const r of fd.rooms) if (!r.start && !r.safe) r.drumSpots.forEach((x, k) => drumSpots.push({ r, x, k, pinned: r.setPiece === 'party' }));
  const pinned = drumSpots.filter((d) => d.pinned);
  const pickD = rng.shuffle(drumSpots.filter((d) => !d.pinned)).slice(0, Math.max(0, rng.int(2, 4) - pinned.length));
  for (const d of [...pinned, ...pickD]) fd.drums.push({ id: `${d.r.id}-d${d.k}`, x: d.x, room: d.r.i });
  // Loot: supplies crates and snacks at the templates' loot spots.
  for (const r of fd.rooms) {
    if (r.safe) continue;
    r.lootSpots.forEach((l, k) => {
      if (l.k === 'crate' && rng.chance(0.45)) fd.loot.push({ id: `${r.id}-l${k}`, kind: 'crate', x: l.x, room: r.i, amount: rng.int(2, 5) });
      if (l.k === 'snack' && rng.chance(0.7)) fd.loot.push({ id: `${r.id}-l${k}`, kind: 'snack', x: l.x, room: r.i, heal: 2 });
    });
  }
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
export function generateTower({ seed, height, templates, handFloors, firstTower = false }) {
  const H = height;
  const trng = streams.tower(seed, 0);
  const elevatorX = onGrid(trng.range(320, 1120)) ;
  const ctx = { seed, height: H, templates, handFloors, firstTower, elevatorX };
  const spines = [];
  const floors = [null];
  const stats = { maxFloorRerolls: 0, maxSpineRerolls: 0, floorRerollsTotal: 0, spineRerollsTotal: 0, failures: [] };
  let prevDown = null;
  for (let z = 0; z < 5; z++) {
    let done = false;
    for (let sr = 0; sr <= SPINE_REROLLS && !done; sr++) {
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
  const placements = placeSpecials(ctx, spines);
  for (const fd of floors) if (fd) fd.specials = spines.flatMap((s) => s.floors).find((fl) => fl.n === fd.n).specials.slice();
  if (stats.failures.length > 50) stats.failures.length = 50;
  return { seed, height: H, firstTower, elevatorX, spines, floors, placements, stats };
}

export { hash };
