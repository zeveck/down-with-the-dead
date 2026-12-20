// tools/gen-check.mjs: runs the game's own towergen.js in Node over many
// seeds at every height and checks what "Proof it can be finished" asks.
//   node tools/gen-check.mjs [seedsPerHeight=5000] [--first] [--quiet]
// Exit code 1 on any failure.
import { snackFloor, SNACKS_MAX, SNACKS_DRY, ordinary as snackRoomOk } from '../game/src/snacks.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { generateTower, zoneOf, zoneFirst, isLanding, SET_PIECES, SPINE_REROLLS, RESCUE_MIN, NICK_MIN, RESCUE_GAP, RESCUE_NEVER, SWITCH_OUT, EARLY_HIDDEN, HIDDEN_LATEST } from '../game/src/towergen.js';
import { checkFloor, buildGraph, regionAt, ducts } from '../game/src/graph.js';
import { existsSync, readFileSync as readF } from 'node:fs';
import { claimedEdges, traversalFile } from './lib/edges.mjs';
import { Tower } from '../game/src/tower.js';
import { liveFloor } from './lib/sim.mjs';
import { ARSENAL, bonusWeapon, NEAR, allowedAt, weaponReach, EARLY_FROM, EARLY_N } from '../game/src/arsenal.js';
import { fingerprint, fullFingerprint, weaponPrint, genSeed } from './lib/fingerprint.mjs';
import { bossFloors, waysIn, HAZARD_CLEAR, BOSS_IDS } from '../game/src/mobs.js';
import { TOWER_PARTS, TOWER_RADIOS, PARTS, stretches } from '../game/src/convoy.js';
// the whole tower before the new zombies (tools/mobs-baseline.mjs at 529136c): Short towers and every mobs:0 rebuild must match it
const mobsFile = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pre-mobs-fingerprints.json');
const mobsBase = existsSync(mobsFile) ? JSON.parse(readFileSync(mobsFile, 'utf8')).towers : {};
// every weapon of the build before issue #21 (tools/variety-baseline.mjs at 203f398): an arms:0 rebuild (a tower already being played) must match it
const variFile = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pre-variety-weapons.json');
const variBase = existsSync(variFile) ? JSON.parse(readFileSync(variFile, 'utf8')).towers : {};
// how often a weapon repeats: on one floor, and on a floor with weapons whose nearest k floors up have some too (every source, boss drops with them)
function repeats(tw, r, key) {
  const c = (r[key] ||= { floors: 0, same: 0, next: 0, nextOf: 0, near: 0, nearOf: 0 });
  const L = tw.floors.map((fd) => (fd ? [...fd.arsenal.map((q) => q.type), ...(fd.boss ? [fd.boss.reward] : [])] : []));
  for (let f = 1; f < L.length; f++) {
    c.floors++;
    if (new Set(L[f]).size < L[f].length) c.same++;
    if (!L[f].length) continue;
    const up = L[f - 1], near = L.slice(Math.max(0, f - NEAR), f).flat();
    if (up.length) { c.nextOf++; if (L[f].some((t) => up.includes(t))) c.next++; }
    if (near.length) { c.nearOf++; if (L[f].some((t) => near.includes(t))) c.near++; }
  }
}
const baseFile = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pre-arsenal-fingerprints.json');
const baseline = existsSync(baseFile) ? JSON.parse(readFileSync(baseFile, 'utf8')).towers : {};
const weaponsOf = (tw) => JSON.stringify(tw.floors.slice(1).map((fd) => [fd.arsenal, fd.items.filter((q) => q.kind === 'heavy'), fd.lockers.map((q) => q.heavy), fd.survivors.map((q) => q.weapon || null), fd.siege?.reward || null]));
import { FLOOR_W, STAIR_MIN_APART, ROOMS_MIN, ROOMS_MAX, DOOR_SPACING, WALL_W, FEATURE_HALF, ROOM_H } from '../game/src/consts.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));

const args = process.argv.slice(2);
const N = Number(args.find((a) => /^\d+$/.test(a)) || 5000);
const quiet = args.includes('--quiet');
const problems = [];
const fail = (msg) => { if (problems.length < 40) problems.push(msg); else if (problems.length === 40) problems.push('...more'); };

// Static template checks: every grate has a platform >= 18 px tall under it
// (Use reaches a grate from it); every zone has enough templates.
for (const t of templates) {
  if (t.special) continue;
  for (const g of t.grates || []) {
    for (const w of [t.w[0], t.w[1]]) {
      const P = (it, iw) => (it.a === 'l' ? it.x : it.a === 'r' ? w - it.x - iw : w / 2 + it.x - iw / 2);
      const gx = P(g, 0);
      const under = (t.props || []).some((p) => !p.decor && !p.solid && p.h >= 18 && gx >= P(p, p.w) - 2 && gx <= P(p, p.w) + p.w + 2);
      if (!under) fail(`template ${t.id} w${w}: grate at ${gx} has nothing to climb from`);
    }
  }
}
for (let z = 1; z <= 5; z++) {
  const n = templates.filter((t) => !t.special && t.zones.includes(z)).length;
  if (n < 6) fail(`zone ${z} has only ${n} templates`);
}

// Every edge towergen uses must have a recorded traversal (design/solutions/,
// found by tools/find-traversals.mjs) with a case at that room's width and facing
// for split rooms (their climb depends on both), any case for flat ones.
const solDir = join(root, '..', '..', 'design', 'solutions');
const solCache = new Map();
const missing = new Map();
function needTraversal(rm, fd, where) {
  for (const e of claimedEdges(rm, fd)) for (const kind of e.kinds) {
    const fn = traversalFile(rm.tpl, e.edge, kind);
    if (!solCache.has(fn)) solCache.set(fn, existsSync(join(solDir, fn)) ? JSON.parse(readF(join(solDir, fn), 'utf8')) : null);
    const sol = solCache.get(fn);
    const ok = sol && (rm.regions.length === 1 || sol.cases.some((c) => c.w === rm.w && !!c.flip === !!rm.flip));
    if (!ok) { const k = `${fn}${rm.regions.length > 1 ? ` (w${rm.w}${rm.flip ? ' flipped' : ''})` : ''}`; if (!missing.has(k)) missing.set(k, where); }
  }
}
// a part of the run: --from=S starts at seed S, --only=short|tall|sky does one height (to split a long run)
const FROM = Number((args.find((a) => a.startsWith('--from=')) || '').slice(7)) || 1, ONLY = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
const report = {};
const t0 = Date.now();
for (const [hname, H] of [['short', 25], ['tall', 50], ['sky', 100]]) {
  if (ONLY && hname !== ONLY) continue;
  const r = { towers: 0, floors: 0, maxFloorRerolls: 0, maxSpineRerolls: 0, spinesOver2: 0, floorRerollsTotal: 0, shafts: 0, vents: 0, ductBridges: 0, oneWayRooms: 0, ms: 0 };
  const ts = Date.now();
  for (let s = FROM; s <= N; s++) {
    // The first tower on a slot (teaching floors) is always Short; check it there.
    const firstTower = H === 25 && s % 2 === 0;
    let tw;
    try { tw = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, parts: 1, arms: 1 }); }
    catch (e) { fail(`${hname} seed ${s}: ${e.message}`); continue; }
    r.towers++;
    r.maxFloorRerolls = Math.max(r.maxFloorRerolls, tw.stats.maxFloorRerolls);
    r.maxSpineRerolls = Math.max(r.maxSpineRerolls, tw.stats.maxSpineRerolls);
    r.floorRerollsTotal += tw.stats.floorRerollsTotal;
    if (tw.stats.maxSpineRerolls > 2) { r.spinesOver2++; fail(`${hname} seed ${s}: a spine re-rolled ${tw.stats.maxSpineRerolls} times`); }
    const F = tw.floors;
    if (F.length !== H + 1) fail(`${hname} seed ${s}: ${F.length - 1} floors`);
    for (let f = 1; f <= H; f++) {
      const fd = F[f];
      r.floors++;
      const chk = checkFloor(fd);
      if (!chk.ok) fail(`${hname} seed ${s} floor ${f}: ${chk.kind} ${chk.reason}`);
      for (const rm of fd.rooms) needTraversal(rm, fd, `${hname} seed ${s} floor ${f}`);
      // spine lined up: this floor's arrival is the floor above's stairs down
      if (f > 1 && fd.arrivalX !== F[f - 1].downX) fail(`${hname} seed ${s} floor ${f}: arrival ${fd.arrivalX} != above's stairs ${F[f - 1].downX}`);
      if (Math.abs(fd.downX - fd.arrivalX) < STAIR_MIN_APART) fail(`${hname} seed ${s} floor ${f}: stairs only ${Math.abs(fd.downX - fd.arrivalX)} apart`);
      const W = fd.rooms.reduce((a, rm) => a + rm.w, 0);
      if (W !== FLOOR_W) fail(`${hname} seed ${s} floor ${f}: width ${W}`);
      if (!fd.hand && (fd.rooms.length < ROOMS_MIN || fd.rooms.length > ROOMS_MAX)) fail(`${hname} seed ${s} floor ${f}: ${fd.rooms.length} rooms`);
      // spacing rule: no stairs/shaft door within 16 px of a door
      for (const rm of fd.rooms) for (const ft of rm.features) {
        if (!['stairsUp', 'stairsDown', 'shaft', 'exit'].includes(ft.t)) continue;
        const gap = Math.min(ft.x - rm.x0, rm.x1 - ft.x) - WALL_W / 2 - FEATURE_HALF;
        if (gap < DOOR_SPACING && !fd.hand) fail(`${hname} seed ${s} floor ${f}: ${ft.t} ${gap}px from a door`);
        if (rm.x0 === 0 && ft.x - FEATURE_HALF < 8) fail(`${hname} seed ${s} floor ${f}: ${ft.t} in the outer wall`);
      }
      // set pieces, landings, street, teaching floors where the spine says
      const z = zoneOf(f, H);
      const want = f === H ? 'street' : (z < 4 && f === (tw.firstTower && z === 0 ? 3 : zoneFirst(z, H)) ? SET_PIECES[z] : null);
      if ((fd.setPiece || null) !== want) fail(`${hname} seed ${s} floor ${f}: set piece ${fd.setPiece} != ${want}`);
      if (fd.landing !== isLanding(f, H)) fail(`${hname} seed ${s} floor ${f}: landing flag wrong`);
      if (fd.landing) {
        const lr = fd.rooms.find((rm) => rm.tpl === 'landing');
        if (!lr || !lr.features.some((ft) => ft.t === 'elevator' && ft.x === tw.elevatorX) || !lr.features.some((ft) => ft.t === 'fuse')) fail(`${hname} seed ${s} floor ${f}: landing room missing or off the elevator column`);
      }
      if (fd.setPiece === 'party' && !fd.rooms.some((rm) => rm.setPiece === 'party')) fail(`${hname} seed ${s} floor ${f}: no ballroom`);
      if (tw.firstTower && f === 1 && fd.hand !== 'teach1') fail(`${hname} seed ${s}: floor 1 is not teaching floor 1`);
      if (tw.firstTower && f === 2 && fd.hand !== 'teach2') fail(`${hname} seed ${s}: floor 2 is not teaching floor 2`);
      if (f === H && fd.hand !== 'street') fail(`${hname} seed ${s}: last floor is not the Street Doors`);
      if (fd.rooms.some((rm) => rm.features.some((ft) => ft.t === 'shaft'))) r.shafts++;
      r.vents += fd.vents.length;
      // joined ducts (issue #1): a duct passes only over one plain, flat room
      // between two ordinary vent rooms, never a grate in it; every run's grates
      // are its own rooms' and every fd.vents index resolves to a run holding it
      { const dc = ducts(fd); r.ductBridges += dc.bridged.size;
        for (const i of dc.bridged) { const b = fd.rooms[i], L = fd.rooms[i - 1], R = fd.rooms[i + 1];
          if (b.vent || b.grateXs.length || b.regions.length !== 1 || b.setPiece || b.door || b.hidden || b.safe || b.kind === 'arena' || !L.vent || !R.vent || L.door || R.door || L.hidden || R.hidden) fail(`${hname} seed ${s} floor ${f}: a duct bridges room ${i} (${b.tpl}) it shouldn't`); }
        fd.vents.forEach((v, k) => { const run = dc.byVent[k]; if (!run || run.x0 > v.x0 || run.x1 < v.x1 || !v.grates.every((g) => run.grates.includes(g))) fail(`${hname} seed ${s} floor ${f}: vent ${k} lost in the joined ducts`); }); }
      r.oneWayRooms += fd.rooms.filter((rm) => rm.edges.some((e) => e.oneWay)).length;
      // shaft landings: the floor below a drop has the shaft column as an entry
      for (const rm of fd.rooms) for (const ft of rm.features) if (ft.t === 'shaft' && ft.drop) {
        const below = F[f + 1];
        if (!below || !below.rooms.some((b) => b.features.some((g) => g.t === 'shaft' && g.landing && g.x === ft.x))) fail(`${hname} seed ${s} floor ${f}: shaft drops nowhere`);
      }
    }
    // ---- milestone 3: secrets, rescues, atriums, the new door kinds
    // ---- the Arsenal: >= 2 rares, tiers per zone (cork cannon zone 1 only, no
    // legendary in the Atrium), every weapon spot reachable, the same weapons on a
    // rebuild, and the rest of the tower exactly as before the Arsenal
    {
      let rares = 0;
      for (let f = 1; f <= H; f++) {
        const fd = F[f], z = zoneOf(f, H), reach = weaponReach(fd);
        for (const sp of fd.arsenal) {
          const w = ARSENAL[sp.type];
          r.weaponSpots = (r.weaponSpots || 0) + 1;
          if (!w) { fail(`${hname} seed ${s} floor ${f}: unknown weapon ${sp.type}`); continue; }
          if (w.tier === 'rare') rares++;
          if (w.tier === 'legendary') r.legendaries = (r.legendaries || 0) + 1;
          if (!allowedAt(sp.type, z, sp.where)) fail(`${hname} seed ${s} floor ${f}: ${sp.type} (${w.tier}) not allowed in zone ${z + 1} at a ${sp.where}`);
          if (sp.type === 'cork-cannon' && z !== 0) fail(`${hname} seed ${s} floor ${f}: cork cannon outside zone 1`);
          const at = sp.where === 'locker' ? fd.lockers.find((q) => q.id === sp.ref)?.x : sp.where === 'handover' ? fd.survivors.find((q) => q.id === sp.ref)?.x : sp.where === 'siege' ? fd.siege.rewardX : fd.items.find((q) => q.id === sp.ref)?.x;
          if (at == null) fail(`${hname} seed ${s} floor ${f}: weapon spot ${sp.where} ${sp.ref} has no place`);
          else if (!reach(at)) fail(`${hname} seed ${s} floor ${f}: ${sp.type} at a ${sp.where} (x ${at}) unreachable`);
        }
      }
      if (rares < 2) fail(`${hname} seed ${s}: only ${rares} rares`);
      // issue #6: never two found weapons on one floor (a set piece's reward and a hidden room's own aside)
      for (let f = 1; f <= H; f++) { const k = F[f].arsenal.filter((q) => !['siege', 'breach', 'atrium', 'hidden', 'handover'].includes(q.where)).length; if (k > 1) fail(`${hname} seed ${s} floor ${f}: ${k} found weapons`); r.weaponFloors = (r.weaponFloors || 0) + (k ? 1 : 0); }
      // ---- snacks (issue #11): about one a counted floor, at most 2, never 3 counted floors in a row with none,
      // each reachable and clear of other loot and items; a rebuild places the same
      {
        let dry = 0, counted = 0, total = 0;
        for (let f = 1; f <= H; f++) {
          const fd = F[f];
          if (!snackFloor(fd, H)) continue;
          const sn = fd.loot.filter((q) => q.kind === 'snack'), reach = weaponReach(fd);
          counted++; total += sn.length;
          if (sn.length > SNACKS_MAX) fail(`${hname} seed ${s} floor ${f}: ${sn.length} snacks`);
          dry = sn.length ? 0 : dry + 1;
          if (dry > SNACKS_DRY) fail(`${hname} seed ${s} floor ${f}: ${dry} floors in a row with no snack`);
          for (const q of sn) {
            if (snackRoomOk(fd, fd.rooms[q.room]) && !reach(q.x)) fail(`${hname} seed ${s} floor ${f}: snack ${q.id} unreachable (${fd.rooms[q.room].tpl})`);
            if (snackRoomOk(fd, fd.rooms[q.room]) && [...fd.loot, ...fd.items].some((o) => o !== q && Math.abs(o.x - q.x) < 8)) fail(`${hname} seed ${s} floor ${f}: snack ${q.id} on top of other loot`);
            if (fd.rooms[q.room].safe) fail(`${hname} seed ${s} floor ${f}: snack in a safe room`);
          }
        }
        r.snackFloors = (r.snackFloors || 0) + counted; r.snacks = (r.snacks || 0) + total;
        const mean = total / Math.max(1, counted);
        r.snackMeanMin = Math.min(r.snackMeanMin ?? 9, +mean.toFixed(2)); r.snackMeanMax = Math.max(r.snackMeanMax ?? 0, +mean.toFixed(2));
        if (mean < 0.6 || mean > 1.6) fail(`${hname} seed ${s}: ${mean.toFixed(2)} snacks a floor`);
        if (s % 10 === 1) {
          const again = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, parts: 1, arms: 1 });
          const sk = (t) => JSON.stringify(t.floors.map((fd) => fd && fd.loot.filter((q) => q.kind === 'snack')));
          if (sk(again) !== sk(tw)) fail(`${hname} seed ${s}: snacks differ on a rebuild`);
        }
      }
      // ---- issue #21: never the same weapon twice on a floor, every source counted (the boss's drop too);
      // the nearby repeats before (arms: 0) and after; a tower from before keeps every weapon it had
      {
        for (let f = 1; f <= H; f++) { const l = [...F[f].arsenal.map((q) => q.type), ...(F[f].boss ? [F[f].boss.reward] : [])]; if (new Set(l).size < l.length) fail(`${hname} seed ${s} floor ${f}: the same weapon twice (${l.join(', ')})`); }
        repeats(tw, r, 'weaponRepeats');
        const vb = variBase[`${H}:${s}`];
        if (vb) {
          const was = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, parts: 1 });
          repeats(was, r, 'weaponRepeatsBefore');
          r.oldWeapons = (r.oldWeapons || 0) + 1;
          if (weaponPrint(was, bonusWeapon) !== vb) fail(`${hname} seed ${s}: a tower from before issue #21 has different weapons`);
          if (fingerprint(was) !== fingerprint(tw)) fail(`${hname} seed ${s}: the weapon change moved something else`);
          const spots = (t) => JSON.stringify(t.floors.map((fd) => fd && [fd.arsenal.map((q) => [q.where, q.ref]), fd.items.filter((q) => q.kind === 'heavy').map((q) => [q.id, q.x])]));
          if (spots(was) !== spots(tw) || JSON.stringify([was.parts, was.radios]) !== JSON.stringify([tw.parts, tw.radios])) fail(`${hname} seed ${s}: a weapon spot, part or radio moved`);
        }
        // walked by survivors who always arrive without one: the bonus roll steers round what the floor, and those near it, hold
        if (s % 20 === 1) {
          const T = new Tower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower });
          for (let f = 1; f < H; f++) {
            const g = liveFloor(T, f); g.captureDelta(); T.syncSeen();
            const bonus = g.items.find((q) => String(q.id).endsWith('-arx'));
            if (!bonus) continue;
            r.bonus = (r.bonus || 0) + 1;
            const here = [...F[f].arsenal.map((q) => q.type), ...(F[f].boss ? [F[f].boss.reward] : [])];
            if (here.includes(bonus.type)) fail(`${hname} seed ${s} floor ${f}: the bonus weapon repeats the floor's ${bonus.type}`);
            if ([f - 1, f + 1].some((k) => F[k] && (F[k].arsenal.some((q) => q.type === bonus.type) || T.floors[k]?.armsRoll === bonus.type))) r.bonusNext = (r.bonusNext || 0) + 1;
            if (!allowedAt(bonus.type, zoneOf(f, H), 'crate')) fail(`${hname} seed ${s} floor ${f}: bonus ${bonus.type} not allowed there`);
          }
        }
      }
      r.minRares = Math.min(r.minRares ?? 99, rares);
      if (s % 10 === 1) {
        const again = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, arms: 1 });
        if (weaponsOf(again) !== weaponsOf(tw)) fail(`${hname} seed ${s}: a rebuild placed different weapons`);
        r.rebuilt = (r.rebuilt || 0) + 1;
      }
      // ---- the new zombies: Short stays exactly as before them; a mobs:0 rebuild of a
      // Tall or Skyscraper tower (an old save) is the tower from before them
      const t0 = H === 25 ? (mobsBase[`${H}:${s}`] || baseline[`${H}:${s}`] ? generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 0 }) : null) : (mobsBase[`${H}:${s}`] || baseline[`${H}:${s}`] ? generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 0 }) : null);
      const mb = mobsBase[`${H}:${s}`];
      if (mb) {
        r.mobsFingerprinted = (r.mobsFingerprinted || 0) + 1;
        if (fullFingerprint(t0) !== mb) fail(H === 25 ? `short seed ${s}: the tower differs from the build before the new zombies` : `${hname} seed ${s}: a mobs:0 rebuild differs from the build before the new zombies`);
      }
      const base = baseline[`${H}:${s}`];
      if (base && t0) { r.fingerprinted = (r.fingerprinted || 0) + 1; if (fingerprint(t0) !== base) fail(`${hname} seed ${s}: non-weapon content differs from the build before the Arsenal`); }
      if (s % 10 === 1 && H > 25) {
        const again = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, arms: 1 });
        if (fullFingerprint(again) !== fullFingerprint(tw)) fail(`${hname} seed ${s}: a rebuild placed different zombies, elites, swarms or bosses`);
        r.mobRebuilt = (r.mobRebuilt || 0) + 1;
      }
      void genSeed;
    }
    const P = tw.placements;
    const reachSet = (fd, kind) => {
      const { edges, entries } = buildGraph(fd, kind);
      const seen = new Set([...entries].filter((n) => edges.has(n)));
      const q = [...seen];
      while (q.length) { const n = q.pop(); for (const m of edges.get(n) || []) if (!seen.has(m)) { seen.add(m); q.push(m); } }
      return seen;
    };
    const nodeAt = (fd, x) => { const rm = fd.rooms.find((q) => x >= q.x0 && x < q.x1); return rm ? `r${rm.i}:${regionAt(rm, x)}` : null; };
    const reachable = (fd, x, kind = 'std') => reachSet(fd, kind).has(nodeAt(fd, x));
    for (let f = 1; f <= H; f++) {
      const fd = F[f];
      const sp = new Set(fd.specials);
      for (const d of fd.doors) {
        if (d.kind !== 'lockdown' && d.kind !== 'vault') continue;
        r[d.kind + 'Doors'] = (r[d.kind + 'Doors'] || 0) + 1;
        for (const i of d.rooms) if (fd.rooms[i].door && fd.rooms[i].vent) fail(`${hname} seed ${s} floor ${f}: sealed-able room ${fd.rooms[i].tpl} has a vent`);
      }
      // the vault: at a floor end, never an entry, and with its door open the floor still passes
      const vr = fd.rooms.find((q) => q.door === 'vault');
      if (vr) {
        if (vr.x0 !== 0 && vr.x1 !== FLOOR_W) fail(`${hname} seed ${s} floor ${f}: vault not at a floor end`);
        if (vr.features.length) fail(`${hname} seed ${s} floor ${f}: feature inside the vault`);
        if (reachSet(fd, 'std').has(`r${vr.i}:${vr.regions[0].id}`)) fail(`${hname} seed ${s} floor ${f}: the vault is reachable without its key`);
        const open = { ...fd, doors: fd.doors.map((d) => (d.kind === 'vault' ? { ...d, kind: 'door' } : d)) };
        const chk = checkFloor(open);
        if (!chk.ok) fail(`${hname} seed ${s} floor ${f}: with the vault open: ${chk.kind} ${chk.reason}`);
      }
      // hidden rooms: at a floor end behind a cracked wall, nothing on the route
      // inside, and with the wall broken the floor still passes
      for (const hr of fd.rooms.filter((q) => q.hidden)) {
        r.hidden = (r.hidden || 0) + 1;
        if (hr.vent) r.hiddenVent = (r.hiddenVent || 0) + 1;
        if (hr.x0 !== 0 && hr.x1 !== FLOOR_W) fail(`${hname} seed ${s} floor ${f}: hidden room not at a floor end`);
        if (hr.features.length) fail(`${hname} seed ${s} floor ${f}: feature inside a hidden room`);
        if (!fd.doors.some((d) => d.kind === 'cracked' && d.rooms.includes(hr.i))) fail(`${hname} seed ${s} floor ${f}: hidden room with no cracked wall`);
        if (!hr.vent && reachSet(fd, 'std').has(`r${hr.i}:${hr.regions[0].id}`)) fail(`${hname} seed ${s} floor ${f}: hidden room reachable with its wall standing`);
        const open = { ...fd, doors: fd.doors.map((d) => (d.kind === 'cracked' ? { ...d, kind: 'door' } : d)) };
        const chk = checkFloor(open);
        if (!chk.ok) fail(`${hname} seed ${s} floor ${f}: with the cracked wall broken: ${chk.kind} ${chk.reason}`);
      }
      // trap rooms: a survivor inside, a wall switch outside each door, reachable for both kinds
      for (const rm of fd.rooms.filter((q) => q.tpl === 'trap-room')) {
        if (!fd.survivors.some((v) => v.room === rm.i && v.trap)) fail(`${hname} seed ${s} floor ${f}: trap room with no survivor`);
        const sws = fd.traps.filter((t) => t.room === rm.i);
        const doors = fd.doors.filter((d) => d.rooms.includes(rm.i));
        if (!sws.length || sws.length !== doors.length) fail(`${hname} seed ${s} floor ${f}: trap room switches ${sws.length} for ${doors.length} doors`);
        for (const sw of sws) {
          const nb = fd.rooms.find((q) => sw.x >= q.x0 && sw.x < q.x1);
          if (!nb || nb.i === rm.i || sw.x - nb.x0 < 8 || nb.x1 - sw.x < 8) fail(`${hname} seed ${s} floor ${f}: trap switch not on the outside wall`);
          else for (const k of ['std', 'u9']) if (!reachable(fd, sw.x, k)) fail(`${hname} seed ${s} floor ${f}: trap switch unreachable (${k})`);
        }
        r.trapRooms = (r.trapRooms || 0) + 1;
        if (rm.x0 === 0 || rm.x1 === FLOOR_W) r.trapAtEnd = (r.trapAtEnd || 0) + 1;
      }
      if ((sp.has('rescue') || sp.has('nick')) && fd.rooms.filter((q) => q.tpl === 'trap-room').length !== (sp.has('rescue') ? 1 : 0) + (sp.has('nick') ? 1 : 0)) fail(`${hname} seed ${s} floor ${f}: trap rooms don't match the placements`);
      if (sp.has('landingRescue') && !fd.survivors.some((v) => v.why === 'landing')) fail(`${hname} seed ${s} floor ${f}: no survivor waiting in the landing`);
      // keys: on their floor, reachable without the door they open
      if (sp.has('keycard')) {
        const k = fd.items.find((q) => q.kind === 'key' && q.type === 'keycard');
        if (!k) fail(`${hname} seed ${s} floor ${f}: no keycard`);
        else for (const kind of ['std', 'u9']) if (!reachable(fd, k.x, kind)) fail(`${hname} seed ${s} floor ${f}: keycard unreachable (${kind})`);
      }
      if (sp.has('robotLab')) {
        const b = fd.bays[0];
        if (!b || fd.rooms[b.room].tpl !== 'robot-lab') fail(`${hname} seed ${s} floor ${f}: no charging bay`);
        else if (!reachable(fd, b.x)) fail(`${hname} seed ${s} floor ${f}: charging bay unreachable`);
      }
      if (sp.has('vaultKey')) {
        const k = fd.items.find((q) => q.kind === 'key' && q.type === 'vaultKey');
        if (!k) fail(`${hname} seed ${s} floor ${f}: no vault key`);
        else if (!reachable(fd, k.x)) fail(`${hname} seed ${s} floor ${f}: vault key unreachable`);
        else if (fd.rooms[k.room].door) fail(`${hname} seed ${s} floor ${f}: vault key behind a special door`);
      }
      if (sp.has('vault') && (!vr || !fd.coffins.some((c) => c.room === vr.i))) fail(`${hname} seed ${s} floor ${f}: no vault with a coffin`);
      // set pieces' rooms
      if (fd.setPiece === 'siege' && !(fd.siege && fd.rooms[fd.siege.room].tpl === 'set-siege')) fail(`${hname} seed ${s} floor ${f}: no siege room`);
      if (fd.setPiece === 'breach' && fd.tanks.length < 3) fail(`${hname} seed ${s} floor ${f}: breach without its tanks`);
      if (fd.setPiece === 'atrium' && !fd.rooms.some((q) => q.tpl === 'atrium-upper' || q.tpl === 'set-atrium')) fail(`${hname} seed ${s} floor ${f}: no atrium`);
      if (fd.setPiece === 'atrium' && !fd.atrium) r.atriumFallbacks = (r.atriumFallbacks || 0) + 1;
      // atrium pairs: same x on both floors, escalator both ways, balcony lands on the landing span
      if (fd.atrium && fd.atrium.part === 'upper') {
        const lo = F[f + 1];
        const up = fd.rooms.find((q) => q.tpl === 'atrium-upper'), dn = lo && lo.rooms.find((q) => q.tpl === 'atrium-lower');
        if (!up || !dn || up.x0 !== dn.x0 || !lo.atrium || lo.atrium.part !== 'lower') { fail(`${hname} seed ${s} floor ${f}: atrium pair misaligned`); continue; }
        const ft = (rm, t) => rm.features.find((q) => q.t === t);
        const top = ft(up, 'escTop'), bot = ft(dn, 'escBottom'), bal = ft(up, 'balcony'), land = ft(dn, 'atrLanding');
        if (!top || !bot || top.x !== bot.to || bot.x !== top.to) fail(`${hname} seed ${s} floor ${f}: escalator ends don't meet`);
        if (!bal || !land || bal.x0 !== land.x0 || bal.x1 !== land.x1) fail(`${hname} seed ${s} floor ${f}: balcony doesn't drop onto the landing span`);
        for (const kind of ['std', 'u9']) {
          if (top && !reachable(fd, top.x, kind)) fail(`${hname} seed ${s} floor ${f}: escalator top unreachable (${kind})`);
          if (bal && !reachable(fd, bal.x, kind)) fail(`${hname} seed ${s} floor ${f}: balcony unreachable (${kind})`);
          if (bot && !reachable(lo, bot.x, kind)) fail(`${hname} seed ${s} floor ${f + 1}: escalator foot isn't an entry (${kind})`);
          if (land && !reachable(lo, land.x, kind)) fail(`${hname} seed ${s} floor ${f + 1}: balcony landing isn't an entry (${kind})`);
        }
        r.atriumPairs = (r.atriumPairs || 0) + 1;
      }
    }

    // rescues (request 76): one per block of 4 floors, except the block Nick is
    // in (he's its rescue); none above RESCUE_MIN; Nick at NICK_MIN or deeper;
    // spaced RESCUE_GAP apart wherever the blocks allow (counted, not failed)
    for (let b = 1; b <= H; b += 4) {
      const elig = [];
      for (let f = Math.max(b, RESCUE_MIN); f < b + 4 && f <= H; f++) { const fd = F[f]; if (fd.kind === 'gen' && !fd.landing && !fd.setPiece && !fd.bossFloor) elig.push(f); }
      const got = P.rescues.filter((f) => f >= b && f < b + 4);
      const nickHere = P.nick >= b && P.nick < b + 4;
      const want = nickHere ? 0 : elig.length ? 1 : 0;
      // a block with only floors next to another rescue goes without (counted)
      if (got.length > want || (got.length < want && !elig.every((f) => [...P.rescues, P.nick].some((q) => q !== f && Math.abs(q - f) < RESCUE_NEVER)))) fail(`${hname} seed ${s}: block ${b}-${b + 3} has ${got.length} rescues (want ${want})`);
      if (got.length < want) r.blocksWithout = (r.blocksWithout || 0) + 1;
    }
    if (P.rescues.some((f) => f < RESCUE_MIN)) fail(`${hname} seed ${s}: a rescue above floor ${RESCUE_MIN} (${P.rescues})`);
    if (tw.firstTower && !P.rescues.includes(4) && !(P.nick >= 1 && P.nick <= 4)) fail(`${hname} seed ${s}: first tower's block 1-4 rescue is not on floor 4`);
    if (!P.nick || zoneOf(P.nick, H) > 1) fail(`${hname} seed ${s}: Nick misplaced (${P.nick})`);
    if (P.nick < NICK_MIN) fail(`${hname} seed ${s}: Nick on floor ${P.nick}, above ${NICK_MIN}`);
    {
      const all = [...P.rescues, P.nick].sort((a, b) => a - b);
      for (let k = 1; k < all.length; k++) { const g = all[k] - all[k - 1]; r.minRescueGap = Math.min(r.minRescueGap ?? 99, g); if (g < RESCUE_GAP) r.closeRescues = (r.closeRescues || 0) + 1; if (g < RESCUE_NEVER) fail(`${hname} seed ${s}: rescues on neighbouring floors ${all[k - 1]} and ${all[k]}`); }
      r.rescuePairs = (r.rescuePairs || 0) + all.length - 1;
      // floors 2-5 (request 76): a weapon to find (not a hand-over, not the hidden
      // room's), a hidden room, and a rescue or Nick; floor 1 has none of them
      const early = F.slice(EARLY_FROM, EARLY_N + 1);
      if (!early.some((fd) => fd.arsenal.some((q) => q.where !== 'handover' && q.where !== 'hidden'))) fail(`${hname} seed ${s}: no weapon to find on floors ${EARLY_FROM}-${EARLY_N}`);
      if (!F.slice(2, HIDDEN_LATEST + 1).some((fd) => fd.rooms.some((q) => q.hidden))) fail(`${hname} seed ${s}: no hidden room on floors 2-${HIDDEN_LATEST}`);
      else if (!F.slice(2, EARLY_HIDDEN + 1).some((fd) => fd.rooms.some((q) => q.hidden))) r.hiddenLate = (r.hiddenLate || 0) + 1;
      if (![...P.rescues, P.nick].some((n) => n >= 2 && n <= 5)) fail(`${hname} seed ${s}: no rescue on floors 2-5`);
      if (F[1].rooms.some((q) => q.hidden) || F[1].arsenal.length || P.rescues.includes(1) || P.nick === 1) fail(`${hname} seed ${s}: floor 1 has a hidden room, weapon or rescue`);
      // trap-room switches: count how many sit SWITCH_OUT from their door
      for (let f = 1; f <= H; f++) for (const t of F[f].traps) { const d = F[f].doors.find((q) => q.id === t.door); r.switches = (r.switches || 0) + 1; if (d && Math.abs(t.x - d.x) === SWITCH_OUT) r.switchesOut = (r.switchesOut || 0) + 1; }
    }
    if (!P.robotLab || zoneOf(P.robotLab, H) !== 2 || !(P.keycard <= P.robotLab)) fail(`${hname} seed ${s}: robot lab/keycard wrong`);
    if (!P.vault || zoneOf(P.vault, H) !== 3 || !(P.vaultKey <= P.vault)) fail(`${hname} seed ${s}: vault/key wrong`);
    // ---- the new zombies: bosses where the rule puts them, arenas sealed like the siege,
    // drops by tier, new kinds and elites only where they may be, no hazards by a way in
    {
      const want = bossFloors(H);
      const got = {};
      for (let f = 1; f <= H; f++) if (F[f].boss) got[f] = F[f].boss.type;
      if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${hname} seed ${s}: bosses ${JSON.stringify(got)} != ${JSON.stringify(want)}`);
      if (H === 50 && Object.values(got).join() !== 'specimen,doorman') fail(`${hname} seed ${s}: Tall bosses ${Object.values(got)}`);
      if (H === 100 && Object.values(got).join() !== BOSS_IDS.join()) fail(`${hname} seed ${s}: Skyscraper bosses ${Object.values(got)}`);
      for (const [fs, type] of Object.entries(got)) {
        const f = +fs, fd = F[f], b = fd.boss, z = zoneOf(f, H);
        r.bosses = (r.bosses || 0) + 1;
        if (type === 'doorman' ? f !== H - 1 : f % 5 !== 4) fail(`${hname} seed ${s} floor ${f}: ${type} off its floor`);
        if (fd.landing || fd.setPiece || fd.hand || fd.specials.some((q) => ['rescue', 'nick', 'robotLab', 'keycard', 'vault', 'vaultKey', 'landingRescue'].includes(q))) fail(`${hname} seed ${s} floor ${f}: boss floor shares with ${fd.specials} ${fd.setPiece || ''} ${fd.landing ? 'landing' : ''}`);
        const ar = fd.rooms[b.room];
        if (!ar || ar.tpl !== 'boss-arena') { fail(`${hname} seed ${s} floor ${f}: no arena`); continue; }
        if (ar.vent || fd.vents.some((v) => v.rooms.includes(ar.i)) || ducts(fd).over.has(ar.i)) fail(`${hname} seed ${s} floor ${f}: the arena has a duct`);
        if (ar.features.length) fail(`${hname} seed ${s} floor ${f}: a feature in the arena`);
        if (b.x < ar.x0 + 20 || b.x > ar.x1 - 20) fail(`${hname} seed ${s} floor ${f}: the boss outside its arena`);
        // its doors are ordinary doors the seal lifts (modelled like the siege's: passable)
        const ds = fd.doors.filter((d) => d.rooms.includes(ar.i));
        if (!ds.length || ds.some((d) => d.kind !== 'door')) fail(`${hname} seed ${s} floor ${f}: arena doors ${ds.map((d) => d.kind)}`);
        for (const kind of ['std', 'u9']) if (!reachable(fd, (ar.x0 + ar.x1) / 2, kind)) fail(`${hname} seed ${s} floor ${f}: the arena unreachable (${kind})`);
        const tier = ARSENAL[b.reward]?.tier;
        if (!(z <= 2 ? tier === 'rare' : tier === 'rare' || tier === 'legendary')) fail(`${hname} seed ${s} floor ${f}: boss drop ${b.reward} (${tier}) in zone ${z + 1}`);
        if (!reachable(fd, b.rewardX)) fail(`${hname} seed ${s} floor ${f}: the boss drop unreachable`);
        if (fd.zombies.some((q) => q.room === ar.i)) fail(`${hname} seed ${s} floor ${f}: ordinary zombies in the arena`);
      }
      for (let f = 1; f <= H; f++) {
        const fd = F[f], z = zoneOf(f, H), ways = waysIn(fd), perRoom = {};
        for (const q of fd.zombies) {
          const nk = ['riot', 'mascot', 'exec', 'janitor'].includes(q.type);
          if (nk) r[`kind_${q.type}`] = (r[`kind_${q.type}`] || 0) + 1;
          if (nk && H === 25) fail(`short seed ${s} floor ${f}: a ${q.type} on a Short tower`);
          if ((q.type === 'riot' || q.type === 'exec') && z < 1) fail(`${hname} seed ${s} floor ${f}: ${q.type} in zone ${z + 1}`);
          if (q.type === 'janitor' && z < 2) fail(`${hname} seed ${s} floor ${f}: janitor in zone ${z + 1}`);
          if (q.type === 'mascot' && z < 3) fail(`${hname} seed ${s} floor ${f}: mascot in zone ${z + 1}`);
          if (nk && (fd.hand || q.party || fd.rooms[q.room].setPiece)) fail(`${hname} seed ${s} floor ${f}: a new kind in a set-piece crowd`);
          if (!q.elite) continue;
          r[`elite_${q.elite}`] = (r[`elite_${q.elite}`] || 0) + 1;
          if (H === 25) fail(`short seed ${s} floor ${f}: an elite on a Short tower`);
          if (H === 50 && z < 1) fail(`tall seed ${s} floor ${f}: an elite in zone 1`);
          if (['brute', 'riot', 'mascot', 'swarm'].includes(q.type) || q.party || q.vent != null || fd.hand || fd.rooms[q.room].setPiece || /-h\d+$/.test(q.id)) fail(`${hname} seed ${s} floor ${f}: elite ${q.elite} on a ${q.type} that can't have one`);
          if (q.elite === 'rager' && q.type === 'runner') fail(`${hname} seed ${s} floor ${f}: a rager runner`);
          if ((q.elite === 'burning' || q.elite === 'toxic') && ways.some((w) => Math.abs(w - q.x) < HAZARD_CLEAR)) fail(`${hname} seed ${s} floor ${f}: a ${q.elite} elite within 48 px of a way in`);
          perRoom[q.room] = (perRoom[q.room] || 0) + 1;
        }
        if (Object.values(perRoom).some((n) => n > 1)) fail(`${hname} seed ${s} floor ${f}: two elites in one room`);
        if (fd.swarm) {
          r.swarms = (r.swarms || 0) + 1;
          if (H === 25 || z < 3) fail(`${hname} seed ${s} floor ${f}: a swarm in zone ${z + 1}`);
          const g = fd.vents.flatMap((v) => v.grates).find((q) => q.id === fd.swarm.grate);
          if (!g || g.x !== fd.swarm.x || fd.rooms[g.room].setPiece) fail(`${hname} seed ${s} floor ${f}: the swarm's grate isn't a room-side grate`);
          if (ways.some((w) => w !== fd.swarm.x && Math.abs(w - fd.swarm.x) < HAZARD_CLEAR) || fd.rooms.some((q) => q.features.some((ft) => Math.abs(ft.x - fd.swarm.x) < HAZARD_CLEAR && ['stairsUp', 'stairsDown', 'exit', 'shaft', 'elevator'].includes(ft.t)))) fail(`${hname} seed ${s} floor ${f}: the swarm grate within 48 px of a way in`);
        }
      }
    }
    // ---- the getaway: vehicle parts and reception radios (tower level, their own stream):
    // the counts and order per height, one part a stretch of the plain floors (and one
    // radio a stretch of the radios' own split), every part in an ordinary room and
    // reachable on foot by both movement kinds with no cracked wall, vault or locked door
    // in the way (Skyscraper: the bus's last part may be in a hidden room instead), no
    // radio in a part's room, the same on a rebuild, and no floor touched by any of it
    {
      const want = TOWER_PARTS[H], plain = [];
      for (let f = 4; f <= H - 1; f++) { const fd = F[f]; if (!fd.landing && !fd.setPiece && !fd.boss && fd.kind !== 'street' && !fd.hand) plain.push(f); }
      const ordinary = (rm) => !rm.door && !rm.safe && !rm.start && !rm.hidden;
      const P2 = tw.parts || [], R2 = tw.radios || [];
      if (P2.map((p) => p.type).join() !== want.join()) fail(`${hname} seed ${s}: parts ${P2.map((p) => p.type)} != ${want}`);
      if (R2.length !== TOWER_RADIOS[H]) fail(`${hname} seed ${s}: ${R2.length} reception radios (want ${TOWER_RADIOS[H]})`);
      const seats = [...new Set(P2.map((p) => p.vehicle))].reduce((a, v) => a + { amb: 6, van: 10, bus: 40 }[v], 0);
      if (seats !== (H === 25 ? 16 : 56)) fail(`${hname} seed ${s}: ${seats} seats`);
      const st = stretches(plain, want.length);
      if (st.some((q, j) => q.length - st[st.length - 1].length > 1 || q.length < st[st.length - 1].length || (j && q[0] <= st[j - 1][st[j - 1].length - 1]))) fail(`${hname} seed ${s}: uneven stretches ${st.map((q) => q.length)}`);
      P2.forEach((p, j) => {
        const fd = F[p.n], rm = fd && fd.rooms[p.room], at = `${hname} seed ${s} floor ${p.n}: part ${p.type}`;
        r.parts = (r.parts || 0) + 1;
        if (p.id !== `part-${j}` || p.vehicle !== PARTS[p.type].vehicle) fail(`${at} id ${p.id} / vehicle ${p.vehicle}`);
        if (!st[j] || !st[j].includes(p.n)) { fail(`${at} outside its stretch ${st[j] && [st[j][0], st[j][st[j].length - 1]]}`); return; }
        if (!rm || p.x < rm.x0 + 12 || p.x > rm.x1 - 12) { fail(`${at} not inside room ${p.room}`); return; }
        if (rm.props.some((q) => q.solid && p.x > q.x0 - 8 && p.x < q.x1 + 8)) fail(`${at} inside a solid prop`);
        if (PARTS[p.type].pref.includes(rm.tpl)) r.partsPreferred = (r.partsPreferred || 0) + 1;
        if (p.hidden) {
          r.partsHidden = (r.partsHidden || 0) + 1;
          if (H !== 100 || p.type !== 'B4' || !rm.hidden) fail(`${at} in a hidden room (only the Skyscraper's B4 may be)`);
          if (!weaponReach(fd)(p.x)) fail(`${at} in a hidden room no kick reaches`);
        } else {
          if (!ordinary(rm)) fail(`${at} in a ${rm.tpl} (door ${rm.door}, safe ${rm.safe}, hidden ${rm.hidden})`);
          for (const kind of ['std', 'u9']) if (!reachable(fd, p.x, kind)) fail(`${at} unreachable on foot (${kind})`);
        }
      });
      const rst = stretches(plain, TOWER_RADIOS[H]);
      R2.forEach((q, j) => {
        const fd = F[q.n], rm = fd && fd.rooms[q.room], at = `${hname} seed ${s} floor ${q.n}: radio ${j}`;
        r.radios = (r.radios || 0) + 1;
        if (q.id !== `radio-${j}` || !rst[j] || !rst[j].includes(q.n)) { fail(`${at} outside its stretch`); return; }
        if (!rm || !ordinary(rm) || q.x < rm.x0 + 12 || q.x > rm.x1 - 12) fail(`${at} not in an ordinary room`);
        if (P2.some((p) => p.n === q.n && p.room === q.room)) fail(`${at} in a part's room`);
        for (const kind of ['std', 'u9']) if (!reachable(fd, q.x, kind)) fail(`${at} unreachable (${kind})`);
      });
      if (s % 10 === 1) {
        const again = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, parts: 1, arms: 1 });
        if (JSON.stringify([again.parts, again.radios]) !== JSON.stringify([tw.parts, tw.radios])) fail(`${hname} seed ${s}: a rebuild placed different parts or radios`);
        // a tower without the flag (a save from before the getaway): none, and every floor exactly the same
        const none = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower, mobs: 1, arms: 1 });
        if (none.parts.length || none.radios.length) fail(`${hname} seed ${s}: parts on a tower without the flag`);
        if (fullFingerprint(none) !== fullFingerprint(tw)) fail(`${hname} seed ${s}: the parts pass changed a floor`);
        r.partsRebuilt = (r.partsRebuilt || 0) + 1;
      }
    }
    const landings = F.filter((fd) => fd && fd.landing).length;
    if (landings !== H / 5 - 1) fail(`${hname} seed ${s}: ${landings} landings`);
  }
  r.ms = Date.now() - ts;
  r.avgFloorRerolls = +(r.floorRerollsTotal / Math.max(1, r.floors)).toFixed(4);
  report[hname] = r;
  if (!quiet) console.log(hname.padEnd(6), JSON.stringify(r));
}
console.log(`\n${N} seeds per height in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`Traversals: ${solCache.size} edge files used by towergen, ${missing.size} missing`);
for (const [k, where] of [...missing].slice(0, 30)) fail(`no recorded traversal ${k} (first used: ${where})`);
if (problems.length) { console.log(`\nFAILED (${problems.length}${problems.length > 40 ? '+' : ''}):`); for (const p of problems) console.log('  ' + p); process.exit(1); }
console.log('\nPASS (new zombies): every Short tower is exactly as before them and every mobs:0 rebuild of a Tall or Skyscraper tower too (fingerprinted seeds); a mobs:1 rebuild places the same zombies, elites, swarms and bosses (every 10th seed); bosses on their fixed floors per height (Tall: the Specimen and the Doorman; Skyscraper: all five, the Doorman on H-1) in a duct-free arena of ordinary doors (passable, like the siege) that never shares a landing, set piece, rescue, Nick or secret floor; drops rare in zones 1-3, rare or legendary from zone 4; new kinds and elites only where the rules allow (none on Short; one elite a room at most); no swarm grate, burning or toxic elite within 48 px of a way in.');
console.log(`\nPASS (snacks, issue #11): ${Object.entries(report).map(([k, v]) => `${k} ${(v.snacks / Math.max(1, v.snackFloors)).toFixed(2)} a floor (towers ${v.snackMeanMin}-${v.snackMeanMax})`).join(', ')}; never more than ${SNACKS_MAX} on a floor, never ${SNACKS_DRY + 1} counted floors in a row with none (every snack on every generated floor, set pieces and special rooms included; teaching floors and the Street aside), each in reach and clear of other loot, the same on a rebuild.`);
{
  const pc = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`, line = (c) => (c ? `${c.same} of ${c.floors} floors with a weapon twice; ${pc(c.next, c.nextOf)} of neighbouring armed floors share one; ${pc(c.near, c.nearOf)} repeat one from the ${NEAR} floors above` : 'not measured');
  console.log(`\nPASS (weapon variety, issue #21): never the same found weapon twice on a floor, every source counted (lockers, racks, crates, hidden rooms, caches, set-piece rewards, hand-overs, boss drops, the bonus roll).\n${Object.entries(report).map(([k, v]) => `  ${k}: now ${line(v.weaponRepeats)}\n  ${' '.repeat(k.length)}  before (seeds to ${Math.max(0, ...Object.keys(variBase).map((q) => +q.split(':')[1]))}) ${line(v.weaponRepeatsBefore)}\n  ${' '.repeat(k.length)}  ${v.oldWeapons || 0} towers rebuilt as saved before it: every weapon and bonus roll as that build placed them, nothing else moved; ${v.bonus || 0} bonus weapons rolled live, ${v.bonusNext || 0} the same as a neighbouring floor's`).join('\n')}`);
}
console.log('\nPASS (the getaway): every tower has its parts in table order (Short A1 V1; Tall A1 V1 B1 V2 B2; Skyscraper all nine) and 2 / 3 / 5 reception radios, one a stretch of the plain floors (floors 4 to H-1 that are no landing, set piece, boss floor or the Street), each part in an ordinary room and reachable on foot by both movement kinds with no cracked wall, vault or locked door in the way (only the Skyscraper\'s diesel can may sit in a hidden room, a kick away), no radio in a part\'s room, a rebuild places the same (every 10th seed), a tower without the flag has none, and the pass changes no floor (both fingerprint baselines untouched).');
console.log('\nPASS: every floor of every tower: every entry reaches the stairs down for both movement kinds, no sealed pockets, spine lined up, set pieces/landings/teaching floors/street in place, rescues one per block, Nick/robot/vault placed, spines re-rolled at most twice; keycard before the robot bay, vault key before the vault (reachable without it), the vault at a floor end and never reachable unopened, the floor passing with it open; hidden rooms at a floor end behind a cracked wall, unreachable with it standing (except by vent), the floor passing with it broken; trap rooms with a survivor and a reachable outside switch per door; landing survivors; siege/breach/atrium rooms; atrium pairs aligned with both escalator ends and the balcony landing as entries; every room edge towergen used has a recorded traversal in design/solutions/. Arsenal: at least 2 rares a tower, every weapon in a zone its tier allows (cork cannon zone 1 only, no Atrium legendary), every weapon spot reachable, a rebuild places the same weapons (every 10th seed), and every fingerprinted tower\'s non-weapon content is exactly as before the Arsenal.');
