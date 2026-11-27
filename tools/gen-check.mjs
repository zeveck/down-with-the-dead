// tools/gen-check.mjs: runs the game's own towergen.js in Node over many
// seeds at every height and checks what "Proof it can be finished" asks.
//   node tools/gen-check.mjs [seedsPerHeight=5000] [--first] [--quiet]
// Exit code 1 on any failure.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { generateTower, zoneOf, zoneFirst, isLanding, SET_PIECES, SPINE_REROLLS } from '../game/src/towergen.js';
import { checkFloor, buildGraph } from '../game/src/graph.js';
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

const report = {};
const t0 = Date.now();
for (const [hname, H] of [['short', 25], ['tall', 50], ['sky', 100]]) {
  const r = { towers: 0, floors: 0, maxFloorRerolls: 0, maxSpineRerolls: 0, spinesOver2: 0, floorRerollsTotal: 0, shafts: 0, vents: 0, oneWayRooms: 0, ms: 0 };
  const ts = Date.now();
  for (let s = 1; s <= N; s++) {
    // The first tower on a slot (teaching floors) is always Short; check it there.
    const firstTower = H === 25 && s % 2 === 0;
    let tw;
    try { tw = generateTower({ seed: s * 7919 + H, height: H, templates, handFloors, firstTower }); }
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
      r.oneWayRooms += fd.rooms.filter((rm) => rm.edges.some((e) => e.oneWay)).length;
      // shaft landings: the floor below a drop has the shaft column as an entry
      for (const rm of fd.rooms) for (const ft of rm.features) if (ft.t === 'shaft' && ft.drop) {
        const below = F[f + 1];
        if (!below || !below.rooms.some((b) => b.features.some((g) => g.t === 'shaft' && g.landing && g.x === ft.x))) fail(`${hname} seed ${s} floor ${f}: shaft drops nowhere`);
      }
    }
    // placements
    const P = tw.placements;
    for (let b = 1; b <= H; b += 4) {
      const elig = [];
      for (let f = b; f < b + 4 && f <= H; f++) { const fd = F[f]; if (fd.kind === 'gen' && !fd.landing && !fd.setPiece) elig.push(f); }
      const got = P.rescues.filter((f) => f >= b && f < b + 4);
      if (elig.length && got.length !== 1) fail(`${hname} seed ${s}: block ${b}-${b + 3} has ${got.length} rescues`);
    }
    if (tw.firstTower && !P.rescues.includes(4)) fail(`${hname} seed ${s}: first tower's block 1-4 rescue is not on floor 4`);
    if (!P.nick || zoneOf(P.nick, H) > 1) fail(`${hname} seed ${s}: Nick misplaced (${P.nick})`);
    if (!P.robotLab || zoneOf(P.robotLab, H) !== 2 || !(P.keycard <= P.robotLab)) fail(`${hname} seed ${s}: robot lab/keycard wrong`);
    if (!P.vault || zoneOf(P.vault, H) !== 3 || !(P.vaultKey <= P.vault)) fail(`${hname} seed ${s}: vault/key wrong`);
    const landings = F.filter((fd) => fd && fd.landing).length;
    if (landings !== H / 5 - 1) fail(`${hname} seed ${s}: ${landings} landings`);
  }
  r.ms = Date.now() - ts;
  r.avgFloorRerolls = +(r.floorRerollsTotal / Math.max(1, r.floors)).toFixed(4);
  report[hname] = r;
  if (!quiet) console.log(hname.padEnd(6), JSON.stringify(r));
}
console.log(`\n${N} seeds per height in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('Not yet checked (later milestones): recorded traversals for every claimed edge (design/solutions/); trap rooms, siege/breach/atrium rooms, secrets as rooms.');
if (problems.length) { console.log(`\nFAILED (${problems.length}${problems.length > 40 ? '+' : ''}):`); for (const p of problems) console.log('  ' + p); process.exit(1); }
console.log('\nPASS: every floor of every tower: every entry reaches the stairs down for both movement kinds, no sealed pockets, spine lined up, set pieces/landings/teaching floors/street in place, rescues one per block, Nick/robot/vault placed, spines re-rolled at most twice.');
