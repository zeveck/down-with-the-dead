// tools/find-traversals.mjs: for every room template, the movements the floor
// graph (graph.js) claims through it, found as input timelines by a search
// over the game's own DOM-free floor code (floor.js + physics.js), and saved
// as design/solutions/room-<template>-<edge>-<std|u9>.json.
//
//   node tools/find-traversals.mjs [--only <template>] [--seeds 160]
//
// Edges a room claims (graph.js: a region is one node, so every place in it
// must reach every other; a grate joins its region to the duct both ways):
//   LR / RL          cross the room from its left doorway to its right one
//                    (split rooms: only the directions their edges claim)
//   g<k>-in-L/-R     from the left / right doorway of the grate's region,
//                    climb into the duct at grate k (std only: UNIT-9 has no vents)
//   g<k>-out-L/-R    from the duct at grate k, drop out and reach that doorway
// Each template is searched at its narrowest and widest instance found in
// generated towers (teaching floors and set pieces where they live).
// The search is A* over 0.1 s chunks of held keys (none, left, right, jump,
// left+jump, right+jump, use), deduplicated on the hero's movement state, in
// a sandbox (doors open, no enemies: they never count as blocking). Every
// found timeline is replayed on a fresh floor before it's saved.
import { writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, makeTower, liveFloor, sandbox, snap, restore, ScriptInput, STEP } from './lib/sim.mjs';
import { regionAt } from '../game/src/graph.js';
import { claimedEdges, traversalFile } from './lib/edges.mjs';
import { DUCT_H, ROOM_H } from '../game/src/consts.js';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const SEEDS = Number(args.includes('--seeds') ? args[args.indexOf('--seeds') + 1] : 160);
const OUT = join(ROOT, 'design', 'solutions');
mkdirSync(OUT, { recursive: true });

const CHUNK = 6;
const ACTS = { N: [], L: ['left'], R: ['right'], J: ['jump'], LJ: ['left', 'jump'], RJ: ['right', 'jump'], U: ['use'] };
const ACT_KEYS = Object.keys(ACTS);

// ---- collect instances: per template, the narrowest and widest
const inst = new Map();
const consider = (spec, fd, r) => {
  const tpl = r.tpl; if (only && tpl !== only) return;
  let e = inst.get(tpl);
  if (!e) inst.set(tpl, e = { min: null, max: null, all: new Map(), alts: new Map(), split: r.regions.length > 1 });
  const rec = { ...spec, floor: fd.n, room: r.i, w: r.w };
  const wk = `${r.w}/${r.flip ? 1 : 0}`;
  if (!e.all.has(wk)) e.all.set(wk, rec);
  // a few more instances of the same width and facing, for when the first
  // one's room holds something in the way of a clean replay (loot under a grate)
  else { const a = e.alts.get(wk) || []; if (a.length < 4) { a.push(rec); e.alts.set(wk, a); } }
  if (!e.min || r.w < e.min.w) e.min = rec;
  if (!e.max || r.w > e.max.w) e.max = rec;
};
const scan = (seed, height, first) => {
  const T = makeTower(seed, height, first);
  for (let n = 1; n <= height; n++) for (const r of T.fd(n).rooms) consider({ seed, height, first, mobs: T.mobs }, T.fd(n), r);
};
for (let s = 1; s <= SEEDS; s++) scan(1000 + s, 50, false);
for (let s = 1; s <= 8; s++) scan(2000 + s, 25, true);
for (let s = 1; s <= 8; s++) scan(3000 + s, 100, false);

// ---- the search
function goalFor(edge, room, region, grate) {
  const L = region.x0 + 10, R = region.x1 - 10;
  if (edge === 'LR') return { start: { x: room.regions[0].x0 + 10 }, done: (f) => f.hero.state === 'normal' && f.hero.x >= room.regions.at(-1).x1 - 10, h: (f) => Math.max(0, room.regions.at(-1).x1 - 10 - f.hero.x) / 9 };
  if (edge === 'RL') return { start: { x: room.regions.at(-1).x1 - 10 }, done: (f) => f.hero.state === 'normal' && f.hero.x <= room.regions[0].x0 + 10, h: (f) => Math.max(0, f.hero.x - room.regions[0].x0 - 10) / 9 };
  const [, , dir, side] = edge.match(/^g(\d+)-(in|out)-([LR])$/) || [];
  void dir;
  const inn = edge.includes('-in-');
  const sx = side === 'L' ? L : R;
  if (inn) return { start: { x: sx }, done: (f) => f.hero.state === 'vent', h: (f) => Math.abs(f.hero.x - grate.x) / 9 + Math.max(0, f.hero.y - 72) / 13 };
  return { start: { x: grate.x, vent: true }, done: (f) => f.hero.state === 'normal' && f.hero.onGround && (side === 'L' ? f.hero.x <= sx : f.hero.x >= sx), h: (f) => (f.hero.state === 'vent' ? 3 : 0) + Math.abs(f.hero.x - sx) / 9 };
}

function setup(c, hero, start) {
  const T = makeTower(c.seed, c.height, c.first);
  const fd = T.fd(c.floor);
  const room = fd.rooms[c.room];
  let f;
  if (start.vent) {
    const v = fd.vents.find((q) => q.grates.some((g) => g.x === start.x));
    f = liveFloor(T, c.floor, { x: start.x, entryKind: 'vent', hero });
    f.hero.state = 'vent'; f.hero.ventIdx = v.i; f.hero.y = DUCT_H - 1;
  } else f = liveFloor(T, c.floor, { x: start.x, hero });
  sandbox(f);
  f.hero.invuln = 0;
  f.alarmT = 0;
  return { T, f, fd, room };
}

class Heap { constructor() { this.a = []; } push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; } get size() { return this.a.length; } }

function search(c, hero, edge, grate) {
  const s0 = setup(c, hero, { x: 0 });
  const region = grate ? s0.room.regions.find((g) => g.id === regionAt(s0.room, grate.x)) : s0.room.regions[0];
  const goal = goalFor(edge, s0.room, region, grate);
  const { f } = setup(c, hero, goal.start);
  const inp = new ScriptInput();
  const key = () => { const h = f.hero; return `${Math.round(h.x)},${Math.round(h.y)},${Math.round(h.vy / 30)},${h.onGround ? 1 : 0},${h.state},${h.jumpHeld ? 1 : 0},${Math.round(h.vx / 30)}`; };
  const heap = new Heap();
  const seen = new Set([key()]);
  heap.push({ f: goal.h(f), g: 0, s: snap(f), prev: null, act: null, last: [] });
  let exp = 0;
  while (heap.size && exp < 30000) {
    const node = heap.pop(); exp++;
    for (const k of ACT_KEYS) {
      restore(f, node.s); inp.prev = new Set(node.last); inp.now = new Set(node.last);
      const acts = ACTS[k];
      let ok = false;
      for (let i = 0; i < CHUNK; i++) { inp.set(acts); f.update(inp, STEP); f.events.length = 0; if (goal.done(f)) { ok = true; break; } }
      if (f.request && !ok) continue; // took stairs / a shaft by accident
      const kk = key();
      const child = { g: node.g + 1, s: snap(f), prev: node, act: k, last: acts };
      if (ok) { const steps = []; for (let n = child; n.prev; n = n.prev) steps.unshift(n.act); return { steps, exp }; }
      if (seen.has(kk) || child.g > 90) continue;
      seen.add(kk);
      child.f = child.g + goal.h(f) * 1.2;
      heap.push(child);
    }
  }
  return { steps: null, exp };
}

// Replay a timeline on a fresh floor, frame by frame; the end state.
export function replay(c, hero, edge, grate, steps) {
  const s0 = setup(c, hero, { x: 0 });
  const region = grate ? s0.room.regions.find((g) => g.id === regionAt(s0.room, grate.x)) : s0.room.regions[0];
  const goal = goalFor(edge, s0.room, region, grate);
  const { f } = setup(c, hero, goal.start);
  const inp = new ScriptInput();
  let frames = 0, done = false;
  for (const k of steps) for (let i = 0; i < CHUNK; i++) { inp.set(ACTS[k]); f.update(inp, STEP); f.events.length = 0; frames++; if (!done && goal.done(f)) done = true; }
  const h = f.hero;
  return { done, frames, end: { x: +h.x.toFixed(2), y: +h.y.toFixed(2), state: h.state, onGround: h.onGround, room: f.roomAt(h.x) }, start: goal.start };
}

const runs = (steps) => { const out = []; for (const k of steps) { const l = out.at(-1); if (l && l[0] === k) l[1] += CHUNK; else out.push([k, CHUNK]); } return out; };

if (!only) for (const fn of readdirSync(OUT)) if (/^room-.*\.json$/.test(fn)) rmSync(join(OUT, fn));
let found = 0, failed = [];
const t0 = Date.now();
for (const [tpl, e] of [...inst].sort()) {
  // split rooms (a solid prop between two regions): every width and facing
  // seen, since the climb depends on them; flat rooms: narrowest and widest
  const cases = e.split ? [...e.all.values()] : e.min === e.max || e.min.w === e.max.w ? [e.min] : [e.min, e.max];
  const per = new Map(); // file name -> {meta, cases}
  for (const c0 of cases) {
    const T = makeTower(c0.seed, c0.height, c0.first);
    const fd0 = T.fd(c0.floor), room0 = fd0.rooms[c0.room];
    for (const { edge: named, kinds } of claimedEdges(room0, fd0)) {
      for (const kind of kinds) {
        const hero = kind === 'u9' ? 'unit9' : 'deuce';
        const name = traversalFile(tpl, named, kind);
        // the first instance, then the same width and facing elsewhere
        let c, room, edge, g, r, a, why = '';
        for (const cand of [c0, ...(e.alts.get(`${c0.w}/${room0.flip ? 1 : 0}`) || [])]) {
          const T2 = makeTower(cand.seed, cand.height, cand.first), fd2 = T2.fd(cand.floor), room2 = fd2.rooms[cand.room];
          const ce = claimedEdges(room2, fd2).find((q) => q.edge === named);
          if (!ce) continue;
          const r2 = search(cand, hero, ce.live, ce.grate);
          if (!r2.steps) { why = `(${r2.exp} expansions)`; continue; }
          const a2 = replay(cand, hero, ce.live, ce.grate, r2.steps), b2 = replay(cand, hero, ce.live, ce.grate, r2.steps);
          if (!a2.done || JSON.stringify(a2.end) !== JSON.stringify(b2.end)) { why = ': replay did not finish'; continue; }
          c = cand; room = room2; edge = ce.live; g = ce.grate; r = r2; a = a2; break;
        }
        if (!c) { failed.push(`${name} w${c0.w}${why ? ' ' + why : ''}`); continue; }
        if (!per.has(name)) per.set(name, { template: tpl, edge: named, kind, hero, cases: [] });
        per.get(name).cases.push({ w: c.w, x0: room.x0, flip: !!room.flip, liveEdge: edge, seed: c.seed, height: c.height, first: c.first, mobs: c.mobs, floor: c.floor, room: c.room, start: a.start, grateX: g ? g.x : null, chunk: CHUNK, steps: runs(r.steps), frames: a.frames, end: a.end, expansions: r.exp });
        found++;
      }
    }
  }
  for (const [name, v] of per) {
    v.found = 'tools/find-traversals.mjs (A* over the game floor code, Node)';
    writeFileSync(join(OUT, name), JSON.stringify(v, null, 1));
  }
  process.stdout.write(`${tpl}: ${per.size} files\n`);
}
console.log(`\n${found} traversals found in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${failed.length} not found`);
for (const f of failed) console.log('  NOT FOUND', f);
writeFileSync(join(OUT, 'index.json'), JSON.stringify(readdirSync(OUT).filter((n) => /^room-.*\.json$/.test(n)).sort(), null, 1));
process.exit(failed.length ? 1 : 0);
