// tools/tips-check.mjs: the reception radios' tips (issue #22), over many generated
// towers at every height and at several points in a run (fresh; the crew having seen
// some rooms, taken, rescued and opened things, with parts carried, dropped and on a
// risen body; most of it done), at every sensor mark. Lists the tips given and checks
// every one is worth hearing:
//   - never the radio's own room, never a room seen, never anything already on the map,
//     taken, opened, rescued, carried or banked, never the same tip twice
//   - it's really there, at the floor and room the words say (the words are worked out
//     again here from the floor plan, not from the tip's code)
//   - it's on the map until its room is seen, and a saved tower keeps it
//   - supplies only when no survivor, key or part is left to tell of, and no rare weapon or hidden room close below
//   node tools/tips-check.mjs [seedsPerHeight=60] [--list]
import { Tower } from '../game/src/tower.js';
import { loadData } from './lib/sim.mjs';
import { ARSENAL, weaponReach } from '../game/src/arsenal.js';
import { blackbox, onVisit } from '../game/src/blackbox.js';
import { Rng } from '../game/src/rng.js';
import { textWidth } from '../game/src/render.js';
import * as CV from '../game/src/convoy.js';

const N = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 60), LIST = process.argv.includes('--list');
const D = loadData();
let fails = 0, checks = 0;
const check = (ok, msg) => { checks++; if (!ok) { fails++; if (fails < 40) console.log('FAIL', msg); } };
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const tally = {}, samples = {}, dist = []; const stages = {}; const r0 = (H, st, w) => { const o = ((stages[st] ||= {})); o[w] = (o[w] || 0) + 1; };
let given = 0, dry = 0, widest = ['', 0], widestTag = ['', 0];

// the run so far: the survivor has walked down to `deep`, seeing some rooms and dealing with what was in them
function live(T, deep, rng, thorough) {
  T.sendOut(T.crew[0].id);
  for (let n = 1; n <= deep; n++) {
    T.reachFloor(n);
    const fd = T.fd(n), d = T.delta(n), m = T.mapOf(n);
    onVisit(m, fd);
    for (const r of fd.rooms) {
      if (!rng.chance(r.hidden ? thorough / 2 : thorough)) continue;
      m.seen.add(r.i); m.known.add(r.i);
      for (const q of fd.items) if (q.room === r.i && rng.chance(0.6)) { d.loot.push(q.id); if (q.kind === 'key') T.crew[0].keys.push(q.type); }
      for (const v of fd.survivors) if (v.room === r.i && rng.chance(0.7)) d.rescued.push(v.id);
      for (const q of fd.lockers) if (q.room === r.i && rng.chance(0.6)) d.switches.push(q.id);
    }
    CV.sense(T, n, 'visit'); CV.sense(T, n);
    for (const p of CV.genParts(T)) if (p.n === n && m.seen.has(p.room)) {
      const k = rng.int(0, 3);
      if (k === 0) T.crew[0].parts.push(p.id);
      else if (k === 1) T.convoy.banked.push(p.id);
      else if (k === 2) { d.items.push({ kind: 'part', id: p.id, roomId: p.room, x: p.x }); CV.moved(T); CV.learn(T, p.id, 3); }
      CV.moved(T);
    }
  }
}
for (const H of [25, 50, 100]) for (let s = 1; s <= N; s++) for (const [stage, deepP, thorough] of [['fresh', 0, 0], ['part way', 0.4, 0.55], ['late', 0.9, 0.85], ['all done', 1, 1]]) {
  blackbox.setLevel(1 + (s % 5));
  const seed = s * 7919 + H, T = new Tower({ seed, height: H, ...D, firstTower: H === 25 && s % 2 === 0, crew: ['deuce', 'mags', 'whisper'] });
  const rng = new Rng(seed ^ stage.length), where = `${H}/${s} ${stage}`;
  live(T, Math.max(1, Math.round((stage === 'all done' ? H : H - 1) * deepP)), rng, thorough);
  if (s % 2) T.convoy.revealed = true;
  const told = new Set();
  for (const R of T.gen.radios) {
    const fd0 = T.fd(R.n), m0 = T.mapOf(R.n); m0.seen.add(R.room); m0.known.add(R.room); CV.sense(T, R.n);
    // a trap for the old fault: a part dropped in the radio's own room, one the box somehow lost track of
    const lost = CV.genParts(T).find((p) => CV.whereIs(T, p.id).at === 'spot' && !CV.levelOf(T, p.id));
    if (lost && s % 3 === 0) { T.delta(R.n).items.push({ kind: 'part', id: lost.id, roomId: R.room, x: R.x + 20 }); CV.moved(T); }
    // what's unknown, worked out here from the floors
    const seen = (n, i) => !!T.map[n] && T.map[n].seen.has(i);
    const marks = new Set([...T.convoy.tips.map((q) => `${q.n}:${q.room}`), ...CV.genParts(T).filter((p) => CV.levelOf(T, p.id) >= 2).map((p) => `${p.n}:${p.room}`)]);
    const before = T.out.supplies, lv = { ...T.convoy.known };
    const res = CV.tuneIn(T, R.id, R.n);
    check(CV.tuneIn(T, R.id, R.n) === null, `${where}: a radio works once`);
    const at = `${where} floor ${R.n}`;
    if (res.kind === 'found') {
      dry++;
      check(T.out.supplies === before + CV.RADIO_PAY && !CV.bestLead(T, { n: R.n, room: R.room }), `${at}: supplies only when nothing's left to tip`);
      for (let n = 1; n <= H; n++) { const fd = T.fd(n), d = T.floors[n]; for (const q of fd.items) if (q.kind === 'key' && !seen(n, q.room) && !T.convoy.tips.some((t) => t.id === q.id) && !(n === R.n && q.room === R.room)) check(false, `${at}: no tip, yet the ${q.type} on floor ${n} is unknown`); for (const v of fd.survivors) if (!seen(n, v.room) && !(d && d.rescued.includes(v.id)) && !T.convoy.tips.some((t) => t.id === v.id) && !(T.map[n] && T.map[n].intel?.survivors)) check(false, `${at}: no tip, yet a survivor on floor ${n} is unknown`); }
      for (const p of CV.genParts(T)) check(CV.whereIs(T, p.id).at !== 'spot' || CV.levelOf(T, p.id) >= 2 || seen(p.n, p.room) || (p.n === R.n && p.room === R.room), `${at}: no tip, yet a part on floor ${p.n} is unknown`);
      check(!res.line || CV.genParts(T).every((p) => ['banked', 'carried'].includes(CV.whereIs(T, p.id).at)), `${at}: "every last piece" only when it is`);
      continue;
    }
    given++; tally[H] ||= {}; r0(H, stage, res.what); tally[H][res.what] = (tally[H][res.what] || 0) + 1;
    const fd = T.fd(res.n), r = fd.rooms[res.room], d = T.floors[res.n];
    dist.push(Math.abs(res.n - R.n));
    check(!(res.n === R.n && res.room === R.room), `${at}: the tip is the radio's own room (${res.text})`);
    check(!seen(res.n, res.room), `${at}: a room already seen (${res.text})`);
    check(!told.has(res.id), `${at}: the same tip twice (${res.text})`); told.add(res.id);
    const gone = d ? [...d.loot, ...d.switches, ...d.rescued] : [];
    check(!gone.includes(res.id), `${at}: already dealt with (${res.text})`);
    // the thing is there
    let name = null;
    if (res.what === 'survivor') { const v = fd.survivors.find((q) => q.id === res.id); check(v && v.room === res.room && !(T.map[res.n]?.intel?.survivors), `${at}: survivor there, not on the map yet`); name = v && v.why === 'landing' ? 'Survivor waiting' : 'Survivor trapped'; }
    else if (res.what === 'key') { const q = fd.items.find((o) => o.id === res.id); check(q && q.kind === 'key' && q.room === res.room, `${at}: key there`); name = q && q.type === 'keycard' ? 'Keycard' : 'Vault key'; }
    else if (res.what === 'part') { const w = CV.whereIs(T, res.part), p = CV.partById(T, res.part); check(w.at === 'spot' && w.n === res.n && w.room === res.room && (lv[res.part] || 0) < 2 && CV.levelOf(T, res.part) === 2, `${at}: part at its spot, not on the map before, on it now`); name = `${CV.PARTS[p.type].name} for the ${CV.VEHICLES[p.vehicle].lower}`; }
    else if (res.what === 'weapon') { const q = fd.items.find((o) => o.id === res.id) || fd.lockers.find((o) => o.id === res.id), id = q && (q.type in ARSENAL ? q.type : q.heavy), w = ARSENAL[id]; check(w && q.room === res.room && ['rare', 'legendary'].includes(w.tier), `${at}: a rare weapon there (${id})`); name = w && `${w.tier === 'rare' ? 'Rare' : 'Legendary'} weapon (${w.short})`; }
    else { check(res.what === 'hidden' && r.hidden && !(T.map[res.n] && T.map[res.n].known.has(res.room)), `${at}: a hidden room nobody knows of`); check(!marks.has(`${res.n}:${res.room}`), `${at}: a hidden room already marked (${res.text})`); check([r.x0 + 8, (r.x0 + r.x1) / 2, r.x1 - 8].some(weaponReach(fd)), `${at}: a hidden room no kick reaches (${res.text})`); name = 'Hidden room'; }
    if (res.what === 'weapon' || res.what === 'hidden') check(res.n >= R.n && res.n <= R.n + CV.EXTRA_REACH, `${at}: a weapon or hidden room only here or a few floors down (${res.text})`);
    // the words: the prize first, then the way there, never a room's name
    const roomOf = (x) => fd.rooms.find((q) => x >= q.x0 && x < q.x1).i, up = res.n < R.n, base = res.n === R.n ? R.room : roomOf(up ? fd.downX : fd.arrivalX), k = res.room - base, cnt = `${WORDS[Math.abs(k)]} room${Math.abs(k) === 1 ? '' : 's'}`;
    const way = r.hidden ? `${res.what === 'hidden' ? '' : 'in a hidden room '}at the far ${res.room === 0 ? 'left' : 'right'} end` : name === 'Survivor waiting' ? 'at the relay landing' : res.n === R.n ? `${cnt} to the ${k < 0 ? 'left' : 'right'}` : k === 0 ? `by the stairs${up ? ' down' : ''}` : `${cnt} ${k < 0 ? 'left' : 'right'} of the stairs${up ? ' down' : ''}`;
    const want = `${name} on ${res.n === R.n ? 'this floor' : `floor ${res.n}`}, ${way}`;
    check(res.text === want, `${at}: says "${res.text}", should be "${want}"`);
    check(!r.hidden || res.room === 0 || res.room === fd.rooms.length - 1, `${at}: a hidden room is at a floor end`);
    if (textWidth(res.text) > widest[1]) widest = [res.text, textWidth(res.text)];
    if (textWidth(res.tag) > widestTag[1]) widestTag = [res.tag, textWidth(res.tag)];
    check(!res.line || /^tip-[12]$/.test(res.line), `${at}: her tip line`);
    // on the map until its room is seen, and in a save
    const onMap = (Q) => (res.what === 'part' ? Q.partsOnMap(res.n) : Q.tipsOnMap(res.n)).some((q) => q.id === res.id);
    check(onMap(T), `${at}: on the map (${res.text})`);
    if (s % 10 === 1) {
      const Tr = Tower.restore(JSON.parse(JSON.stringify(T.serialise())), D.templates, D.handFloors);
      check(onMap(Tr) && JSON.stringify(Tr.convoy.tips) === JSON.stringify(T.convoy.tips) && !CV.leads(Tr).some((q) => q.id === res.id), `${at}: a saved tower keeps the tip`);
    }
    if (res.what !== 'part') { const m = T.mapOf(res.n); m.seen.add(res.room); check(!onMap(T), `${at}: the tip's mark goes once its room is seen`); m.seen.delete(res.room); }
    (samples[`${stage}: ${res.what}`] ||= []).push(`${H} floors, seed ${seed}, radio on floor ${R.n} (Mk ${blackbox.level}): ${res.text}`);
  }
}
blackbox.setLevel(1);
// hidden rooms past a one-way ledge (about 2%) are never tipped: 25-floor towers known to have one
for (const [seed, n] of [[188047, 8], [344732, 13], [940135, 7], [2256289, 7]]) {
  const T = new Tower({ seed, height: 25, ...D }), fd = T.fd(n), bad = fd.rooms.filter((r) => r.hidden && ![r.x0 + 8, (r.x0 + r.x1) / 2, r.x1 - 8].some(weaponReach(fd)));
  T.sendOut(T.crew[0].id);
  check(bad.length > 0, `seed ${seed}: floor ${n} has a hidden room no kick reaches`);
  check(!CV.leads(T).some((q) => q.what === 'hidden' && q.n === n && bad.some((r) => r.i === q.room)), `seed ${seed}: that room is never tipped`);
}
// one mark per thing: a tip's goes once the sensors or blueprints show the same survivor or hidden room
{
  const T = new Tower({ seed: 188047, height: 25, ...D }); T.sendOut(T.crew[0].id);
  for (const what of ['survivor', 'hidden']) {
    const q = CV.leads(T).find((o) => o.what === what); T.convoy.tips.push({ ...q });
    const m = T.mapOf(q.n), on = () => CV.tipsOnMap(T, q.n).some((o) => o.id === q.id);
    check(on(), `a ${what} tip is on the map`);
    if (what === 'survivor') (m.intel ||= {}).survivors = true; else m.known.add(q.room);
    check(!on(), `a ${what} tip's mark goes once the sensors show it`);
  }
}
for (const [k, l] of Object.entries(samples)) for (const t of LIST ? l : l.slice(0, 2)) console.log(`  ${k.padEnd(19)} ${t}`);
for (const [H, t] of Object.entries(tally)) { const all = Object.values(t).reduce((a, b) => a + b, 0); console.log(`${H} floors: ${Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((100 * v) / all)}%`).join(', ')}`); }
for (const [k, t] of Object.entries(stages)) console.log(`${k}: ${Object.entries(t).sort((a, b) => b[1] - a[1]).map(([q, v]) => `${q} ${v}`).join(', ')}`);
dist.sort((a, b) => a - b);
console.log(`${given} tips (${dry} radios had nothing new: supplies), half within ${dist[dist.length >> 1]} floors, 9 in 10 within ${dist[Math.floor(dist.length * 0.9)]}; longest "${widest[0]}" ${widest[1]} px; widest tag "${widestTag[0]}" ${widestTag[1]} px`);
check(widestTag[1] <= 118, 'every tag fits the ON AIR strip (118 px)'); check(widest[1] <= 460, 'every tip fits one line of the narrowest screen (480 px)');
if (fails) { console.log(`FAILED (${fails} of ${checks})`); process.exit(1); }
console.log(`PASS: tips-check: ${checks} checks; no tip pointed to the radio's own room, a room already seen, or anything already known, taken or dealt with.`);
