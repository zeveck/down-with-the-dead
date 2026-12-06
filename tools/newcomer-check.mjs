// tools/newcomer-check.mjs: rescued survivors who aren't one of your heroes are
// named newcomers (newcomers.js). Plays every rescue of a tower in Node.
//   node tools/newcomer-check.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Tower } from '../game/src/tower.js';
import { Floor } from '../game/src/floor.js';
import { HEROES, progress } from '../game/src/crew.js';
import { PERSONAS, TYPE_READ, defOf, lookOf } from '../game/src/newcomers.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'data');
const ids = JSON.parse(readFileSync(join(root, 'rooms', 'index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(root, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(root, 'floors', `${id}.json`), 'utf8'))]));
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('FAIL', msg); } };

// Rescue every trapped survivor of a tower, floor by floor (the way play does: Floor.rescue).
function rescueAll(seed, height, crewTypes, found = {}) {
  progress.crewTypes = crewTypes; progress.found = { nick: false, unit9: false, vesper: false, ...found };
  const T = new Tower({ seed, height, templates, handFloors });
  const c = T.crew[0];
  T.sendOut(c.id);
  const out = [];
  for (let n = 1; n <= height; n++) {
    const fd = T.fd(n);
    if (!(fd.survivors || []).length) continue;
    T.reachFloor(n);
    const f = new Floor(fd, T.delta(n), { seed: T.seed, lifeNo: T.lifeNo, crew: c, heroDef: HEROES[c.hero], map: T.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: T, kit: {} });
    for (const v of f.survivors.slice()) {
      if (v.why === 'secret' || v.why === 'nick') continue; // Nick and the woken secrets are always themselves
      const shown = v.look || 0;
      f.rescue(v);
      const nc = T.crew[T.crew.length - 1];
      out.push({ floor: n, v: v.id, nc, shown });
    }
  }
  return { T, out };
}

// 1. seed 555 Short, only the starting three: every rescue is a newcomer, every name different
{
  const { T, out } = rescueAll(555, 25, []);
  check(out.length > 0, 'seed 555 has rescues');
  check(out.every((r) => r.nc.persona && r.nc.look >= 1), `every rescue is a newcomer (${out.map((r) => `${r.nc.name}:${r.nc.hero}`).join(', ')})`);
  const names = T.crew.map((c) => c.name);
  check(new Set(names).size === names.length, `every name in the crew differs (${names})`);
  check(!names.some((n) => / I+$/.test(n)), 'no "II" names');
  check(out.every((r) => PERSONAS[r.nc.persona].read === TYPE_READ[r.nc.hero]), 'each persona fits the type it joined as');
  check(out.every((r) => r.shown === r.nc.look), 'the trapped survivor wore the look they join with');
  // the floor plays a newcomer with the type's kit and their own lines, voice and look
  const nc = out[0].nc, d = defOf(nc), h = HEROES[nc.hero];
  check(d.weapon === h.weapon && d.alt === h.alt && d.special === h.special && d.hearts === h.hearts && d.id === h.id, 'a newcomer has the type\'s whole kit');
  check(d.lines === PERSONAS[nc.persona].lines && d.vo === `newcomer-${nc.persona}` && d.sprite === lookOf(nc) && d.name === nc.name, 'a newcomer has their own lines, voice, look and name');
  // the same tower plays out the same newcomers again
  const again = rescueAll(555, 25, []);
  check(JSON.stringify(again.T.crew) === JSON.stringify(T.crew), 'deterministic: the same seed gives the same newcomers');
  console.log(`seed 555 Short, starting three only: ${out.length} rescues, all newcomers: ${out.map((r) => `${r.nc.name} (${HEROES[r.nc.hero].name}-type, look ${r.nc.look}, floor ${r.floor})`).join(', ')}`);
}
// 2. Kaboom unlocked and not in the crew: the first Kaboom-type rescue is Kaboom himself, any later one a newcomer
{
  const { out } = rescueAll(555, 25, ['kaboom']);
  const kb = out.filter((r) => r.nc.hero === 'kaboom');
  check(kb.length > 0, `seed 555 with Kaboom unlocked rolls a Kaboom-type rescue (${out.map((r) => r.nc.hero)})`);
  if (kb.length) {
    check(kb[0].nc.name === 'Kaboom' && !kb[0].nc.persona && !kb[0].nc.look, `the first Kaboom-type rescue is Kaboom himself (${kb[0].nc.name})`);
    check(kb.slice(1).every((r) => r.nc.persona), 'later Kaboom-type rescues are newcomers');
  }
  const others = out.filter((r) => r.nc.hero !== 'kaboom');
  check(others.every((r) => r.nc.persona), 'the rest (types already in the crew) are newcomers');
  console.log(`seed 555 Short, Kaboom unlocked: ${out.map((r) => `${r.nc.name}${r.nc.persona ? ` (${HEROES[r.nc.hero].name}-type)` : ' (the hero)'}`).join(', ')}`);
}
// 3. many towers: names never repeat within a tower, even past the personas (Skyscraper)
{
  let towers = 0, most = 0;
  for (let seed = 1; seed <= 30; seed++) for (const H of [25, 100]) {
    const { T } = rescueAll(seed * 7919, H, ['kaboom', 'patch']);
    const names = T.crew.map((c) => c.name);
    check(new Set(names).size === names.length, `seed ${seed * 7919} H${H}: names repeat (${names})`);
    towers++; most = Math.max(most, names.length);
  }
  console.log(`${towers} towers: no name repeats within a tower (up to ${most} crew)`);
}
// 4. a duplicate pick in the starting crew is a newcomer too
{
  progress.crewTypes = []; progress.found = { nick: false, unit9: false, vesper: false };
  const T = new Tower({ seed: 99, height: 25, templates, handFloors, crew: ['mags', 'mags', 'deuce'] });
  check(T.crew[0].name === 'Mags' && T.crew[1].persona && T.crew[1].hero === 'mags', `a second Mags in the starting crew is a newcomer (${T.crew.map((c) => c.name)})`);
}
// 5. the job shown on the hero card and crew card is the newcomer's own (issue #3)
{
  const { jobOf, PERSONAS } = await import('../game/src/newcomers.js');
  check(jobOf({ hero: 'mags', name: 'Mags' }) === null, 'the hero themselves: no job of their own (the type\'s bio shows)');
  check(jobOf({ hero: 'mags', name: 'Dot', persona: 'dot', look: 1 }) === 'Switchboard operator', 'Dot (Mags-type) is a Switchboard operator');
  check(jobOf({ hero: 'mags', name: 'Bev', persona: 'dot', look: 2 }) === '', 'a reserve name on Dot\'s voice shows no job');
  for (const p of Object.keys(PERSONAS)) check(jobOf({ hero: 'deuce', name: PERSONAS[p].name, persona: p }) === PERSONAS[p].bio, `${p}: own job`);
}
// 6. issue #18: a secret hero is in a tower at most once, whatever the crew and the found flags, every rescue
// taken (trap rooms, landings, Nick's floor, the charging bay, the coffin), in floor order and deepest first
{
  let towers = 0, rescues = 0, plainAtSpot = 0;
  const SECRETS = ['nick', 'unit9', 'vesper'];
  const all = { nick: true, unit9: true, vesper: true };
  for (let s = 1; s <= 70; s++) for (const H of [25, 50, 100]) for (const start of [null, ['nick', 'deuce', 'mags'], ['unit9', 'vesper', 'whisper']]) for (const order of ['down', 'up']) {
    if (H === 100 && s > 25) continue;
    progress.crewTypes = ['kaboom', 'patch']; progress.found = { ...all };
    const seed = s * 104729 + H;
    const T = new Tower({ seed, height: H, templates, handFloors, ...(start ? { crew: start } : {}) });
    const c = T.crew.find((q) => !q.hero || true); T.sendOut(c.id);
    const floors = []; for (let n = 1; n <= H; n++) floors.push(n);
    if (order === 'up') floors.reverse();
    for (const n of floors) {
      const fd = T.fd(n);
      if (!(fd.survivors || []).length && !(fd.bays || []).length && !(fd.coffins || []).length) continue;
      T.reachFloor(n);
      const f = new Floor(fd, T.delta(n), { seed: T.seed, lifeNo: T.lifeNo, crew: c, heroDef: HEROES[c.hero], map: T.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: T, kit: {} });
      for (const v of f.survivors.slice()) { f.rescue(v); rescues++; if (v.why === 'nick' && T.crew.at(-1).hero !== 'nick') plainAtSpot++; }
      for (const b of f.bays.slice()) { c.keys.push('keycard'); f.doUse({ k: 'bay', b }); rescues++; }
      for (const q of f.coffins.slice()) { f.doUse({ k: 'coffin', q }); rescues++; }
      f.captureDelta();
    }
    for (const h of SECRETS) {
      const k = T.crew.filter((q) => q.hero === h).length;
      check(k <= 1, `seed ${seed} H${H} crew ${start} ${order}: ${h} is in the crew ${k} times (${T.crew.map((q) => q.name)})`);
      check(k === 1, `seed ${seed} H${H} crew ${start} ${order}: ${h} never met (${T.crew.map((q) => q.name)})`);
    }
    towers++;
  }
  progress.found = { nick: false, unit9: false, vesper: false };
  console.log(`${towers} towers (Short, Tall, Skyscraper; every secret found; secrets in the starting crew or not; floor order and deepest first): ${rescues} rescues, each secret hero in the crew exactly once (${plainAtSpot} Nick floors held someone else because Nick started)`);
}
if (fails) { console.log(`FAILED (${fails})`); process.exit(1); }
console.log('PASS: rescues of a type already in the crew (or a hero not met as a person) are named newcomers with their own look and voice, the type\'s whole kit; a hero unlocked and not yet in this tower joins as themselves; names never repeat in a tower; deterministic.');
