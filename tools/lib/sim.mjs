// tools/lib/sim.mjs: the game's own floor code run in Node (no DOM), for the
// traversal search (find-traversals.mjs) and the route bot's dry runs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Tower } from '../../game/src/tower.js';
import { Floor } from '../../game/src/floor.js';
import { HEROES } from '../../game/src/crew.js';
import { STEP } from '../../game/src/consts.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const data = join(ROOT, 'game', 'data');
export function loadData() {
  const ids = JSON.parse(readFileSync(join(data, 'rooms', 'index.json'), 'utf8'));
  const templates = ids.map((id) => JSON.parse(readFileSync(join(data, 'rooms', `${id}.json`), 'utf8')));
  const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(data, 'floors', `${id}.json`), 'utf8'))]));
  return { templates, handFloors };
}

// A scripted input: set `held` (a Set of actions) before each step; pressed =
// held now and not held at the previous step (what input.js does for keys).
export class ScriptInput {
  constructor() { this.now = new Set(); this.prev = new Set(); }
  set(actions) { this.prev = this.now; this.now = new Set(actions); }
  held(a) { return this.now.has(a); }
  pressed(a) { return this.now.has(a) && !this.prev.has(a); }
}

// A live floor of a tower with one survivor out on it.
export function liveFloor(T, n, { x = null, entryKind = 'stairs', hero = null, god = true } = {}) {
  if (!T.out) T.sendOut(T.nextUp().id);
  const c = T.crewById(T.out.crewId);
  if (hero) c.hero = hero;
  T.reachFloor(n);
  const fd = T.fd(n);
  return new Floor(fd, T.delta(n), {
    seed: T.seed, lifeNo: T.lifeNo, visit: 1, crew: c, heroDef: HEROES[c.hero], map: T.mapOf(n),
    entryX: x ?? fd.arrivalX, entryKind, god, tower: T, landingPowered: false, unlocks: null, kit: {},
  });
}

export function makeTower(seed, height, first = false, crew = null, mobs = 1) {
  const { templates, handFloors } = loadData();
  return new Tower({ seed, height, firstTower: first, templates, handFloors, crew, mobs });
}

// The traversal sandbox: every door open, no zombies, no turrets, no drums;
// the movement problem only (enemies and hazards never count as blocking).
export function sandbox(f) {
  for (const d of f.doors) if (d.kind !== 'wall' && d.kind !== 'arch') { d.state = 'open'; d.panel.off = true; d.swing = 1; }
  f.zombies.length = 0;
  f.turrets && (f.turrets.length = 0);
  f.drums && (f.drums.length = 0);
  f.lasers && (f.lasers.length = 0);
  f.survivors && (f.survivors.length = 0);
  f.tanks && (f.tanks.length = 0);
  if (f.siege) f.siege = null;
  if (f.horde) f.horde = null;
  f.events.length = 0;
}

// Snapshot / restore just what movement touches (the sandbox has nothing else moving).
const HKEYS = null;
export function snap(f) { const h = f.hero; return { h: { ...h }, t: f.t, req: f.request, lk: f.lockdowns.map((q) => [q.panel.off, q.shut]), alarmT: f.alarmT, hs: f.hitStop }; }
export function restore(f, s) { Object.assign(f.hero, s.h); f.t = s.t; f.request = s.req; f.lockdowns.forEach((q, i) => { q.panel.off = s.lk[i][0]; q.shut = s.lk[i][1]; }); f.alarmT = s.alarmT; f.hitStop = s.hs; f.events.length = 0; }

export function stepN(f, inp, actions, n) { for (let i = 0; i < n; i++) { inp.set(actions); f.update(inp, STEP); f.events.length = 0; } }
export { STEP, HEROES, Floor, Tower };
