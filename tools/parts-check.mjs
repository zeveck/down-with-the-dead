// tools/parts-check.mjs: the getaway's rules, driven through the game's own
// Tower, Floor and convoy.js in Node (no DOM).
//   1. one tower start to finish: pick a part up by walking over it, die, kill
//      the risen body, pick it up again, stow it at a landing, the vehicle is
//      ready (+25), Tune in at both radios, ride up with the other part, win
//      with the right tally; the slot's totals and bests
//   2. every Roof-line priority and the in-play lines, variants never repeating
//   3. every line and every tag within the ON AIR caption caps (real font advances)
//   4. the drop soak: a part carrier killed normally, by Overload, as UNIT-9, in
//      a vent, in a boss arena and at both outer walls, over many seeds: every
//      unbanked part collectable by a std hero afterwards, keys and weapons
//      landing by the same snap
//   node tools/parts-check.mjs [soakSeeds=40]
import { makeTower, liveFloor, sandbox, ScriptInput, STEP, HEROES, Floor, Tower, loadData } from './lib/sim.mjs';
import { FLOOR_W, ROOM_H } from '../game/src/consts.js';
import { weaponReach } from '../game/src/arsenal.js';
import { ducts, reachedFromEntries } from '../game/src/graph.js';
import { riseSpot } from '../game/src/floor.js';
import { blackbox } from '../game/src/blackbox.js';
import { textWidth } from '../game/src/render.js';
import * as CV from '../game/src/convoy.js';

const SOAK = Number(process.argv[2] || 40);
let fails = 0, checks = 0;
const check = (ok, msg) => { checks++; if (!ok) { fails++; if (fails < 60) console.log('FAIL', msg); } };
const inp = new ScriptInput();
const step = (f, keys = [], n = 1) => { const ev = []; for (let i = 0; i < n; i++) { inp.set(keys); f.update(inp, STEP); ev.push(...f.events); f.events.length = 0; } return ev; };
const walkTo = (f, x, max = 900) => { const ev = []; for (let i = 0; i < max && Math.abs(f.hero.x - x) > 1.5; i++) ev.push(...step(f, [x > f.hero.x ? 'right' : 'left'])); ev.push(...step(f, [], 4)); return ev; };
// a live floor for the survivor out, standing at x (doors open, nobody about)
const stand = (T, n, x, o = {}) => { const f = liveFloor(T, n, { x, god: true, ...o }); f.ctx.landingPowered = T.landingsPowered.includes(n); if (!o.keep) sandbox(f); f.hero.x = x; f.hero.lastRoom = -1; return f; };
const leave = (T, f) => { f.captureDelta(); T.syncSeen(); };
const newSlot = () => ({ convoy: CV.newSlotConvoy() });
const roomAt = (fd, x) => fd.rooms.find((r) => x >= r.x0 && x < r.x1) || fd.rooms[x < 0 ? 0 : fd.rooms.length - 1];

// ------------------------------------------------------------------ 1. one tower, start to finish
{
  blackbox.setLevel(1);
  const T = makeTower(555, 25, false, ['deuce', 'mags', 'whisper']);
  const slot = newSlot();
  check(T.parts === 1 && T.gen.parts.length === 2 && T.gen.radios.length === 2, `a new Short tower has 2 parts and 2 radios (${T.gen.parts.length}, ${T.gen.radios.length})`);
  const [A1, V1] = T.gen.parts;
  check(A1.type === 'A1' && V1.type === 'V1' && A1.n < V1.n, 'A1 in the top stretch, V1 in the bottom one');
  check(CV.whereIs(T, A1.id).at === 'spot' && CV.levelOf(T, A1.id) === 0, 'a part starts at its spot, unknown');
  check(CV.shortText(T) === '2 vehicles short', `the Street doors name what's short (${CV.shortText(T)})`);
  const c1 = T.crew[0]; T.sendOut(c1.id);
  // walk over it: no press
  let f = stand(T, A1.n, A1.x - 40);
  check(f.parts.length === 1 && f.parts[0].id === A1.id, 'the part lies on its floor');
  check(CV.levelOf(T, A1.id) === 3, `its room was seen: level 3 (${CV.levelOf(T, A1.id)})`);
  check(!f.useTargets().some((t) => t.k === 'item'), 'no Use prompt for a part');
  let ev = walkTo(f, A1.x + 20);
  check(c1.parts.includes(A1.id) && !f.parts.length, 'walking over the part takes it');
  check(ev.some((e) => e.t === 'partPickup' && e.id === A1.id) && ev.some((e) => e.t === 'sfx' && e.id === CV.SFX.pickup), 'pickup event and jingle');
  check(ev.some((e) => e.t === 'toast' && e.text === 'Ignition keys: for the ambulance (1 of 1)'), `pickup toast (${ev.filter((e) => e.t === 'toast').map((e) => e.text)})`);
  check(f.hudInfo().parts === 1, 'the HUD counts 1 part');
  check(CV.whereIs(T, A1.id).at === 'carried' && CV.whereIs(T, A1.id).crewId === c1.id, 'carried by the survivor');
  check(CV.shortText(T, c1) === 'ice-cream van 1 part short', `carried parts count at the doors (${CV.shortText(T, c1)})`);
  leave(T, f);
  // die with it: it stays on the risen body
  const dn = A1.n, dx = A1.x + 20, dr = f.roomAt(dx);
  T.death({ floor: dn, roomId: dr, x: dx, killer: 'Runner' });
  const rz = T.floors[dn].risen.find((r) => r.crewId === c1.id);
  check(rz && rz.parts && rz.parts.includes(A1.id) && !c1.parts.length, 'the risen body carries the part');
  check(CV.whereIs(T, A1.id).at === 'risen' && CV.whereIs(T, A1.id).n === dn && CV.levelOf(T, A1.id) === 3, 'the box knows it is on the body');
  check(T.partsOnMap(dn).some((p) => p.id === A1.id && p.at === 'risen'), 'the map shows a spanner by the risen body');
  check(T.convoy.arrival && T.convoy.arrival.kind === 'death', 'the death is the next Roof arrival');
  // the next one kills the risen: the part drops with its other gear
  const c2 = T.crew[1]; T.sendOut(c2.id);
  f = liveFloor(T, dn, { god: true });
  const z = f.zombies.find((q) => q.risenOf);
  check(!!z, 'the risen body is on the floor');
  const zx = z.x;
  f.killZombie(z, 'shot');
  check(f.parts.length === 1 && f.parts[0].dropped && f.d.items.some((q) => q.kind === 'part' && q.id === A1.id), 'killing the risen drops the part');
  check(!f.items.some((q) => q.kind === 'part'), 'a dropped part is never a Use item');
  check(CV.whereIs(T, A1.id).at === 'dropped' && Math.abs(CV.whereIs(T, A1.id).x - zx) < 60, 'the part is on the floor near the body');
  sandbox(f);
  const px = f.parts[0].x;
  f.hero.x = Math.max(f.fd.rooms[f.roomAt(px)].x0 + 14, px - 30); f.hero.lastRoom = -1;
  walkTo(f, px);
  check(c2.parts.includes(A1.id) && !f.d.items.some((q) => q.kind === 'part'), 'picked up again from the floor');
  leave(T, f);
  // a landing floor: the nudge is play.js's; walking into the landing ROOM stows it
  const L = 10;
  const lr = T.fd(L).rooms.find((r) => r.tpl === 'landing');
  const outside = lr.i > 0 ? lr.x0 - 40 : lr.x1 + 40;
  f = stand(T, L, outside);
  const s0 = T.out.supplies;
  step(f, [], 5);
  check(c2.parts.length === 1, 'on the landing floor but outside its room: still carried');
  ev = walkTo(f, (lr.x0 + lr.x1) / 2);
  check(!c2.parts.length && T.convoy.banked.includes(A1.id), 'entering the landing room stows the part (fuse not flipped)');
  check(ev.some((e) => e.t === 'partsStowed' && e.ids.includes(A1.id) && e.ready.includes('amb')), 'partsStowed event names the ambulance');
  check(ev.some((e) => e.t === 'toast' && e.text === 'Ignition keys sent down the hatch'), `stow toast (no name before she has introduced herself) (${ev.filter((e) => e.t === 'toast').map((e) => e.text)})`);
  check(ev.some((e) => e.t === 'vehicleReady' && e.vehicle === 'amb' && e.text === 'AMBULANCE READY: +6 SEATS'), 'the vehicle-ready plate');
  check(ev.some((e) => e.t === 'sfx' && e.id === CV.SFX.hatch) && ev.some((e) => e.t === 'sfx' && e.id === 'convoy-engine-amb') && ev.some((e) => e.t === 'sfx' && e.id === 'pickup-supplies'), 'hatch, engine start and supplies sounds');
  check(T.out.supplies === s0 + CV.VEHICLE_PAY, `a finished vehicle pays +${CV.VEHICLE_PAY} into out.supplies (${T.out.supplies - s0})`);
  check(f.hatch && f.hatch.t > 0, 'the hatch flap is open');
  check(CV.playLine(T, slot, { t: 'stow', stowed: [A1.id], ready: ['amb'] }) === null, 'parts stowed before the reveal: no line');
  // the first fuse: the reveal (the slot's first time), then the opener on later towers
  T.powerLanding(L);
  const rv = CV.playLine(T, slot, { t: 'fuse' });
  check(rv && rv.id === 'reveal-1' && rv.reveal && !T.convoy.revealed && !slot.convoy.met, 'the first fuse: reveal-1; she has not introduced herself until it has played through');
  // cut short (a death, a pause, the map, a ride up): she says it again on the next Roof, before the board
  { const a0 = T.convoy.arrival; CV.noteArrival(T, { kind: 'alive' }); const again = CV.roofLine(T, slot); check(again && again.id === 'reveal-1' && again.reveal && !again.board && !T.convoy.boardShown && !T.convoy.revealed, `cut short: reveal-1 again on the Roof (${JSON.stringify(again && { id: again.id, reveal: again.reveal })})`); T.convoy.arrival = a0; }
  check(CV.stowText(T, [V1.id]) === 'Fan belt sent down the hatch', 'still no name on the hatch');
  check(CV.commitReveal(T, slot) && T.convoy.revealed && slot.convoy.met && T.convoy.firstMeet && !CV.commitReveal(T, slot), 'played through: revealed and met are set, once');
  check(CV.stowText(T, [V1.id]) === 'Fan belt sent down to Kilowatt' && CV.stowText(T, [A1.id, V1.id]) === '2 parts sent down to Kilowatt', 'after the reveal the toast names her');
  check(CV.playLine(T, slot, { t: 'fuse' }) === null, 'the reveal plays once');
  check(CV.vehicleStatus(T).find((v) => v.id === 'amb').done && CV.tally(T).people === 6 + T.alive().length, `tally: 6 seats + crew alive (${JSON.stringify(CV.tally(T))})`);
  leave(T, f);
  // reception radio: Tune in is Use, a 1 s ring; moving away cancels; the only thing left to tell of is a part
  const [R0, R1] = T.gen.radios;
  // (the crew has seen every other room worth a tip: tools/tips-check.mjs covers what a tip picks)
  const seeAll = () => { let q; while ((q = CV.leads(T).find((o) => o.what !== 'part')) && !(q.n === V1.n && q.room === V1.room)) T.mapOf(q.n).seen.add(q.room); };
  seeAll();
  check(!T.gen.parts.some((p) => p.n === R0.n && p.room === R0.room) && !T.gen.parts.some((p) => p.n === R1.n && p.room === R1.room), 'no radio in a part\'s room');
  f = stand(T, R0.n, R0.x - 6);
  step(f, [], 3);
  check(f.hero.useTarget && f.hero.useTarget.k === 'tune' && f.hero.useTarget.label === 'Tune in', `Use says Tune in (${f.hero.useTarget && f.hero.useTarget.label})`);
  step(f, ['use'], 1);
  check(f.hero.tune && step(f, [], 20).every((e) => e.t !== 'tuned'), 'a tap starts the ring');
  ev = walkTo(f, R0.x - 40);
  check(!f.hero.tune && ev.some((e) => e.t === 'tuneCancel') && !T.convoy.radiosUsed.length, 'moving away cancels it; the spot is not spent');
  walkTo(f, R0.x - 4); step(f, [], 2); step(f, ['use'], 1);
  f.ctx.god = false; f.hero.invuln = 0; f.hurtHero(1, 'test'); f.ctx.god = true;
  check(!f.hero.tune && !T.convoy.radiosUsed.length, 'being hit cancels it');
  step(f, [], 40); walkTo(f, R0.x - 4); step(f, [], 2); step(f, ['use'], 1);
  ev = step(f, [], 70);
  const tuned = ev.find((e) => e.t === 'tuned');
  check(tuned && tuned.res.kind === 'tip' && tuned.res.part === V1.id && tuned.res.n === V1.n, `the ring completes: a pointer to the fan belt (${JSON.stringify(tuned && tuned.res)})`);
  check(T.convoy.radiosUsed.includes(R0.id) && CV.levelOf(T, V1.id) >= 2 && f.radios[0].used, 'the spot is spent; the part is at least level 2');
  check(T.partsOnMap(V1.n).some((p) => p.id === V1.id), 'the map places the pointed part in its room');
  check(new RegExp(`^Fan belt for the ice-cream van on floor ${V1.n}, .*stairs`).test(tuned.res.text) && ev.some((e) => e.t === 'toast' && e.text === tuned.res.text) && ev.some((e) => e.t === 'toast' && e.text === 'Marked on your map'), `the tip's toast: the prize, then the way there ("${tuned.res.text}")`);
  const tl = CV.playLine(T, slot, { t: 'tune', res: tuned.res });
  check(tl && /^tip-[12]$/.test(tl.id) && tl.tag === `Belt: floor ${V1.n}`, `tip line and tag (${JSON.stringify(tl)})`);
  check(!f.useTargets().some((t) => t.k === 'tune'), 'a used radio offers nothing');
  leave(T, f);
  // the other part, then a ride up: the ride stows it, the Roof hears the van is ready
  f = stand(T, V1.n, V1.x - 30);
  walkTo(f, V1.x);
  check(c2.parts.includes(V1.id), 'the fan belt is taken');
  leave(T, f);
  // the second radio with nothing left to find: +3
  seeAll();
  f = stand(T, R1.n, R1.x - 5);
  const s1 = T.out.supplies;
  step(f, [], 2); step(f, ['use'], 1); ev = step(f, [], 70);
  const found = ev.find((e) => e.t === 'tuned');
  check(found && found.res.kind === 'found' && T.out.supplies === s1 + 3, `nothing left to find: +3 (${T.out.supplies - s1})`);
  const fl = CV.playLine(T, slot, { t: 'tune', res: found.res });
  check(fl && /^found-[12]$/.test(fl.id), 'an "all found" line');
  leave(T, f);
  // into the last landing: the last call (the van is still short: its belt is in hand, stowed first)
  T.out.floor = 20;
  const s2 = T.out.supplies, bankedBefore = T.stats.banked;
  T.backOnRoof();
  check(T.convoy.banked.includes(V1.id) && !c2.parts.length, 'riding up stows carried parts');
  check(T.stats.banked - bankedBefore === Math.round(s2 + CV.VEHICLE_PAY) || T.stats.banked - bankedBefore === Math.floor(s2 + CV.VEHICLE_PAY), `the van's pay banks with the ride (${T.stats.banked - bankedBefore} from ${s2})`);
  check(JSON.stringify(T.convoy.arrival.ready) === '["van"]' && T.convoy.arrival.kind === 'alive', 'the arrival carries the finished van');
  check(CV.shortText(T) === null, 'nothing short: the doors read as before');
  // the next Roof after the reveal: the board, once, with reveal-2; no other line that visit
  let rl = CV.roofLine(T, slot);
  check(rl && rl.board && rl.id === 'reveal-2' && T.convoy.boardShown, `first Roof after the reveal: the board with reveal-2 (${JSON.stringify(rl)})`);
  check(CV.roofLine(T, slot) === null, 'Continue (no new arrival): nothing replays');
  // win: the tally, the slot's totals and bests
  T.sendOut(c2.id);
  const alive = T.alive().length;
  const res = CV.recordWin(T, slot);
  check(res.people === 16 + alive && res.vehicles === 2 && res.of === 2 && res.line === 'end-full', `win tally ${JSON.stringify(res)}`);
  check(slot.convoy.saved === res.people && slot.convoy.best.short.people === res.people && CV.bestText(slot.convoy.best.short) === `${res.people} people · 2 of 2 vehicles` && slot.convoy.vehicles.join() === 'amb,van', `slot totals (${JSON.stringify(slot.convoy)})`);
  // a second, on-foot win on the same slot adds to the total and keeps the best
  const T2 = makeTower(556, 25, false, ['deuce', 'mags']);
  const r2 = CV.recordWin(T2, slot);
  check(r2.people === 2 && r2.vehicles === 0 && r2.line === 'end-foot-first' && slot.convoy.saved === res.people + 2 && slot.convoy.best.short.people === res.people, `on foot: the crew alone (${JSON.stringify(r2)})`);
  check(CV.recordWin(makeTower(557, 25, false, ['deuce']), slot).line === 'end-foot', 'a later win on foot: end-foot');
  // a partial win on a Tall tower
  const T3 = makeTower(1 * 7919 + 50, 50, false, ['deuce', 'mags', 'whisper']);
  T3.convoy.banked.push(T3.gen.parts[0].id); CV.moved(T3);
  const r3 = CV.recordWin(T3, slot);
  check(r3.people === 6 + 3 && r3.vehicles === 1 && r3.of === 3 && r3.line === 'end-some' && slot.convoy.best.tall.of === 3, `partial: ${JSON.stringify(r3)}`);
  // a tower from before the getaway: no parts, no radios, wins on foot with the crew counted
  const { templates, handFloors } = loadData();
  const old = JSON.parse(JSON.stringify(T2.serialise())); delete old.parts; delete old.convoy; for (const c of old.crew) delete c.parts;
  const To = Tower.restore(old, templates, handFloors);
  const ro = CV.recordWin(To, newSlot());
  check(To.parts === 0 && !To.gen.parts.length && !To.gen.radios.length && ro.people === To.alive().length && ro.line === 'end-foot-first' && CV.shortText(To) === null, `an old save: no parts, wins on foot (${JSON.stringify(ro)})`);
  console.log(`1. one tower (seed 555): picked up, died, risen killed, collected, stowed on floor ${L}, AMBULANCE READY +${CV.VEHICLE_PAY}, tuned in twice (tip, then +3), rode up with the belt; won with ${res.people} people, 2 of 2 vehicles; slot total ${slot.convoy.saved}.`);
}

// ------------------------------------------------------------------ knowledge levels
{
  const { templates, handFloors } = loadData();
  const mk = () => new Tower({ seed: 3 * 7919 + 100, height: 100, templates, handFloors, crew: ['deuce', 'mags', 'whisper'] });
  const lvls = (T) => T.gen.parts.map((p) => CV.levelOf(T, p.id)).join('');
  // Mk I: stepping onto a part's floor (not into its room) teaches nothing
  blackbox.setLevel(1);
  let T = mk(); T.sendOut(T.crew[0].id);
  const p = T.gen.parts.find((q) => !q.hidden && T.fd(q.n).rooms.length > 3 && Math.abs(q.room - T.fd(q.n).rooms.findIndex((r) => T.fd(q.n).arrivalX >= r.x0 && T.fd(q.n).arrivalX < r.x1)) > 1);
  let f = liveFloor(T, p.n);
  check(CV.levelOf(T, p.id) === 0, `Mk I: a part two rooms off is unknown (${CV.levelOf(T, p.id)})`);
  // Mk II: entering the room next door peeks it
  blackbox.setLevel(2);
  T = mk(); T.sendOut(T.crew[0].id); f = liveFloor(T, p.n);
  f.revealRoom(p.room - 1 >= 0 ? p.room - 1 : p.room + 1, 'instant', true);
  check(CV.levelOf(T, p.id) === 3, `Mk II: the room next door peeks it (${CV.levelOf(T, p.id)})`);
  // Mk III: the floor; not hidden rooms. Mk IV: hidden too
  const hid = (() => { for (let s = 1; s < 60; s++) { const t = new Tower({ seed: s * 7919 + 100, height: 100, templates, handFloors }); if (t.gen.parts.some((q) => q.hidden)) return t.seed; } return null; })();
  check(hid !== null, 'a Skyscraper with the diesel can in a hidden room exists');
  for (const [lv, want] of [[3, 0], [4, 3]]) {
    blackbox.setLevel(lv);
    const Th = new Tower({ seed: hid, height: 100, templates, handFloors }); Th.sendOut(Th.crew[0].id);
    const hp = Th.gen.parts.find((q) => q.hidden), op = Th.gen.parts[0];
    liveFloor(Th, op.n);
    check(CV.levelOf(Th, op.id) === 3, `Mk ${lv}: stepping onto the floor: level 3`);
    liveFloor(Th, hp.n);
    check(CV.levelOf(Th, hp.id) === want, `Mk ${lv}: a hidden-room part is ${want} (${CV.levelOf(Th, hp.id)})`);
    check(Th.gen.parts.filter((q) => q.hidden).every((q) => q.type === 'B4'), 'only the bus\'s last part is ever in a hidden room');
  }
  // Mk V: the first step into a zone: level 1 for every part of that zone
  blackbox.setLevel(5);
  T = mk(); T.sendOut(T.crew[0].id); liveFloor(T, 1);
  const z0 = T.gen.parts.filter((q) => T.zone(q.n) === 0), rest = T.gen.parts.filter((q) => T.zone(q.n) !== 0);
  check(z0.length > 0 && z0.every((q) => CV.levelOf(T, q.id) === 1) && rest.every((q) => CV.levelOf(T, q.id) === 0), `Mk V: zone 1's parts at level 1 (${lvls(T)})`);
  check(T.partsHinted(z0[0].n) === 1 && !T.partsOnMap(z0[0].n).length, 'level 1: a spanner by the floor number only');
  // buying a sensor later doesn't back-fill; a level never goes down
  blackbox.setLevel(1);
  CV.learn(T, z0[0].id, 3); CV.learn(T, z0[0].id, 1);
  check(CV.levelOf(T, z0[0].id) === 3, 'a level only goes up');
  // Overload: every part on the floor, hidden too; Deep Pulse the floors above and below
  {
    const Th = new Tower({ seed: hid, height: 100, templates, handFloors }); Th.sendOut(Th.crew[0].id);
    const hp = Th.gen.parts.find((q) => q.hidden);
    blackbox.setOverload(2);
    const g = liveFloor(Th, hp.n - 1, { god: false });
    g.overload();
    check(CV.levelOf(Th, hp.id) === 3, 'Deep Pulse scans the floor below, hidden room too');
    blackbox.setOverload(0);
  }
  // cameras: parts in the rooms they mark seen
  {
    blackbox.setLevel(1);
    let done = false;
    for (let s = 1; s < 40 && !done; s++) {
      const Tc = new Tower({ seed: s * 7919 + 50, height: 50, templates, handFloors }); Tc.sendOut(Tc.crew[0].id);
      for (const q of Tc.gen.parts) for (let n = q.n - 1; n >= Math.max(1, q.n - 3) && !done; n--) {
        const cam = (Tc.fd(n).cameras || [])[0];
        if (!cam || n + cam.floors < q.n) continue;
        const g = liveFloor(Tc, n); g.useCameras(g.cameras[0]);
        check(CV.levelOf(Tc, q.id) === 3, 'security cameras: level 3 for a part in a room they show');
        done = true;
      }
    }
    check(done, 'a camera room above a part exists in 40 Tall seeds');
  }
  blackbox.setLevel(1);
  console.log('   knowledge: Mk I nothing by stepping on, Mk II the room next door, Mk III the floor (not hidden rooms), Mk IV hidden too, Mk V the zone at level 1, Overload and Deep Pulse, cameras; levels only go up.');
}

// ------------------------------------------------------------------ 2. Kilowatt's lines: every priority
{
  const mk = (seed = 600) => { const T = makeTower(seed, 25, false, ['deuce', 'mags', 'whisper']); return T; };
  const reveal = (T, slot) => { T.powerLanding(5); CV.playLine(T, slot, { t: 'fuse' }); CV.commitReveal(T, slot); CV.noteArrival(T, { kind: 'alive' }); return CV.roofLine(T, slot); };
  // before the first landing: fragments, clearer with each new deepest floor
  let T = mk(), slot = newSlot();
  let l = CV.roofLine(T, slot);
  check(l && l.id === 'frag-1' && l.static === 4 && /Radio Free Downtown/.test(l.text) && /…/.test(l.text), `the first Roof: frag-1, static (${JSON.stringify(l)})`);
  check(CV.roofLine(T, slot) === null, 'one line per arrival');
  T.deepest = 2; CV.noteArrival(T, { kind: 'death', crewId: T.crew[0].id }); l = CV.roofLine(T, slot);
  check(l.id === 'frag-2' && l.static === 2, `then frag-2, clearer (${JSON.stringify(l)})`);
  T.deepest = 4; CV.noteArrival(T, { kind: 'alive' }); l = CV.roofLine(T, slot);
  check(l.id === 'frag-1' && l.static === 0 && l.text.replace(/…/g, '').trim().split(/\s+/).length === CV.LINES['frag-1'].split(' ').length, `and frag-1 in turn, clear at 4 floors (${l.text})`);
  check(CV.fragmentText('frag-1', 0).length < CV.fragmentText('frag-1', 2).length && /DOWN/.test(CV.fragmentText('frag-1', 0)), 'the key words are legible at full static');
  check(CV.playLine(T, slot, { t: 'lastCall' }) === null && !T.convoy.lastCall, 'no last call before the reveal');
  // the reveal, then the board once
  l = reveal(T, slot);
  check(l.id === 'reveal-2' && l.board, 'the board opens with reveal-2 the slot\'s first time');
  const Tb = mk(601); const lb = reveal(Tb, slot);
  { const To2 = mk(609); To2.powerLanding(5); const o = CV.playLine(To2, slot, { t: 'fuse' }); check(o && o.id === 'opener' && o.reveal, `a later tower's reveal is the opener (${o && o.id})`); }
  check(lb && lb.board && lb.id === null && Tb.convoy.boardShown, `a later tower: the opener, the board without reveal-2 (${JSON.stringify(lb)})`);
  // 1. a vehicle finished by this arrival beats 2. parts stowed
  CV.noteArrival(T, { kind: 'alive', stowed: ['part-0'], ready: ['amb'] }); l = CV.roofLine(T, slot);
  check(l.id === 'ready-amb' && l.tag === 'Ambulance ready: +6', `1. ready (${JSON.stringify(l)})`);
  CV.noteArrival(T, { kind: 'alive', stowed: ['part-1'] }); l = CV.roofLine(T, slot);
  check(/^stow-/.test(l.id) && l.tag === 'Belt stowed', `2. stowed (${JSON.stringify(l)})`);
  // 3. parts on a risen body beat a dedication
  const c = T.crew[0]; T.sendOut(c.id); c.parts = [T.gen.parts[0].id]; CV.moved(T);
  T.death({ floor: 6, roomId: 1, x: T.fd(6).rooms[1].x0 + 40, killer: 'Runner' });
  l = CV.roofLine(T, slot);
  check(/^risen-/.test(l.id) && l.tag === 'Keys: floor 6', `3. risen (${JSON.stringify(l)})`);
  // 4a. the first loss of a named hero on this slot; never twice
  const Td = mk(602); reveal(Td, slot);
  Td.sendOut(Td.crew[0].id); Td.death({ floor: 6, roomId: 1, x: 300, killer: 'Runner' });
  l = CV.roofLine(Td, slot);
  check(/^ded-[123]$/.test(l.id) && l.tag === 'For Deuce' && slot.convoy.mourned.includes('deuce'), `4a. dedication (${JSON.stringify(l)})`);
  // 4b. the death that leaves one standing
  Td.sendOut(Td.crew[1].id); Td.death({ floor: 6, roomId: 1, x: 300, killer: 'Runner' });
  l = CV.roofLine(Td, slot);
  check(/^ded-[123]$/.test(l.id) && l.tag === 'For Mags', `4a again for another hero (${JSON.stringify(l)})`);
  const Te = mk(603); reveal(Te, slot);
  Te.sendOut(Te.crew[0].id); Te.death({ floor: 6, roomId: 1, x: 300, killer: 'Runner' });
  check(CV.roofLine(Te, slot) === null, 'Deuce was mourned on this slot already: silence');
  Te.sendOut(Te.crew[1].id); Te.death({ floor: 6, roomId: 1, x: 300, killer: 'Runner' });
  l = CV.roofLine(Te, slot);
  check(l && l.id === 'ded-last' && l.tag === 'Last one: Whisper', `4b. the last one standing (${JSON.stringify(l)})`);
  // 5. an ident only when the last two Roof visits had no line: about one visit in three
  const Ti = mk(604); reveal(Ti, slot);
  const seq = [];
  for (let i = 0; i < 9; i++) { CV.noteArrival(Ti, { kind: 'alive' }); const q = CV.roofLine(Ti, slot); seq.push(q ? q.id : '-'); }
  check(seq.filter((s) => s !== '-').length === 3 && seq.every((s, i) => (i % 3 === 1 ? /^ident-/.test(s) : s === '-')), `5. idents one visit in three (${seq})`);
  check(new Set(seq.filter((s) => s !== '-')).size === 3, 'ident variants rotate');
  // variants never repeat back to back
  { const got = []; for (let i = 0; i < 12; i++) got.push(CV.playLine(T, slot, { t: 'stow', stowed: ['part-1'] }).id); check(got.every((s, i) => i === 0 || s !== got[i - 1]) && new Set(got).size === 5, `stow lines rotate, never twice running (${got})`); }
  // in play: ready beats stow; the last call once, naming what's short
  l = CV.playLine(T, slot, { t: 'stow', stowed: ['part-1'], ready: ['van'] });
  check(l.id === 'ready-van' && l.tag === 'Van ready: +10', `in play: a ready line (${JSON.stringify(l)})`);
  l = CV.playLine(T, slot, { t: 'lastCall' });
  check(l && /^last-/.test(l.id) && l.tag === '2 vehicles short' && T.convoy.lastCall && CV.playLine(T, slot, { t: 'lastCall' }) === null, `the last call, once (${JSON.stringify(l)})`);
  { const Tl = mk(605); reveal(Tl, slot); Tl.convoy.banked.push('part-0'); const q = CV.playLine(Tl, slot, { t: 'lastCall' }); check(q.tag === 'Van: 1 part short', `last call tag (${q.tag})`); Tl.convoy.banked.push('part-1'); Tl.convoy.lastCall = false; check(CV.playLine(Tl, slot, { t: 'lastCall' }) === null, 'no last call with every vehicle finished'); }
  check(CV.lastLanding(25) === 20 && CV.lastLanding(50) === 45 && CV.lastLanding(100) === 95, 'the last landings: 20 / 45 / 95');
  // Tower Fallen: a sign-off only if a landing was ever powered
  check(CV.fallenLine(mk(606)) === null && /^fallen-/.test(CV.fallenLine(T).id), 'Tower Fallen: one sign-off once a landing was powered');
  // a tower from before the getaway: idents and dedications only, once a landing is powered
  {
    const { templates, handFloors } = loadData();
    const s = JSON.parse(JSON.stringify(mk(607).serialise())); delete s.parts; delete s.convoy;
    const To = Tower.restore(s, templates, handFloors), so = newSlot();
    CV.noteArrival(To, { kind: 'alive' });
    check(CV.roofLine(To, so) === null, 'an old tower before a landing: silence (no fragments)');
    To.powerLanding(5);
    check(CV.playLine(To, so, { t: 'fuse' }) === null && !To.convoy.revealed, 'an old tower: no reveal');
    const got = [];
    for (let i = 0; i < 3; i++) { CV.noteArrival(To, { kind: 'alive' }); const q = CV.roofLine(To, so); got.push(q ? q.id : '-'); }
    To.sendOut(To.crew[0].id); To.death({ floor: 6, roomId: 1, x: 300, killer: 'Runner' });
    const q = CV.roofLine(To, so);
    check(got.filter((x) => /^ident-/.test(x)).length === 1 && got.every((x) => x === '-' || /^ident-/.test(x)) && q && /^ded-/.test(q.id), `an old tower: idents and dedications only (${got}, ${q && q.id})`);
  }
  // the Convoy board's words: each slot's state and status line, the stretch of an unknown part, what a kerbed vehicle needs
  {
    const Tb = makeTower(555, 25, false, ['deuce', 'mags', 'whisper']);
    const [a1, v1] = Tb.gen.parts;
    const st = CV.stretchOf(Tb, a1.id), st2 = CV.stretchOf(Tb, v1.id);
    check(st && st2 && st[0] === 4 && st[0] <= a1.n && a1.n <= st[1] && st[1] < st2[0] && st2[0] <= v1.n && v1.n <= st2[1] && st2[1] === 24, `stretches hold their parts (${st} / ${st2})`);
    check(CV.slotStatus(Tb, a1.id).state === 'empty' && CV.slotStatus(Tb, a1.id).line === 'no signal yet', 'before a landing: no stretch on the board');
    Tb.powerLanding(5);
    check(CV.slotStatus(Tb, a1.id).line === `floors ${st[0]}-${st[1]}`, `level 0, signal clear: its stretch (${CV.slotStatus(Tb, a1.id).line})`);
    CV.learn(Tb, a1.id, 1); check(CV.slotStatus(Tb, a1.id).line === `floor ${a1.n}` && CV.slotStatus(Tb, a1.id).state === 'known', 'level 1: its floor');
    CV.learn(Tb, a1.id, 2); check(CV.slotStatus(Tb, a1.id).line === `${CV.roomIn(Tb, a1.n, a1.room)}, floor ${a1.n}` && /^(an?|the|security) /.test(CV.slotStatus(Tb, a1.id).line), `level 2: its room, in a phrase (${CV.slotStatus(Tb, a1.id).line})`);
    CV.learn(Tb, a1.id, 3); check(/, on the map$/.test(CV.slotStatus(Tb, a1.id).line), 'level 3: on the map');
    const c = Tb.crew[0]; Tb.sendOut(c.id); c.parts = [a1.id]; CV.moved(Tb); // (a test's own change of hands: tell the place map)
    check(CV.slotStatus(Tb, a1.id).line === 'carried by Deuce', 'carried by Deuce');
    Tb.death({ floor: 9, roomId: 1, x: Tb.fd(9).rooms[1].x0 + 30, killer: 'Runner' });
    check(CV.slotStatus(Tb, a1.id).line === "on Deuce's body, floor 9", `on the body (${CV.slotStatus(Tb, a1.id).line})`);
    Tb.floors[9].risen[0].parts = []; Tb.floors[9].items.push({ kind: 'part', id: a1.id, roomId: 1, x: 100 }); CV.moved(Tb);
    check(CV.slotStatus(Tb, a1.id).line === 'dropped on floor 9', 'dropped on floor 9');
    check(CV.needsText(Tb, 'amb') === 'needs: ignition keys' && CV.needsText(Tb, 'van') === 'needs: fan belt', `what a kerbed vehicle needs (${CV.needsText(Tb, 'amb')})`);
    Tb.floors[9].items = []; Tb.convoy.banked.push(a1.id); CV.moved(Tb);
    check(CV.slotStatus(Tb, a1.id).state === 'banked' && CV.slotStatus(Tb, a1.id).line === 'with Kilowatt' && CV.needsText(Tb, 'amb') === '', 'banked: with Kilowatt');
    // a slot that has met her: a new tower's board shows the floor ranges from the start
    { const Tn = makeTower(558, 25, false, ['deuce']); const p0 = Tn.gen.parts[0], sr = CV.stretchOf(Tn, p0.id); check(CV.slotStatus(Tn, p0.id).line === 'no signal yet' && CV.slotStatus(Tn, p0.id, true).line === `floors ${sr[0]}-${sr[1]}`, 'a slot that has met her sees the stretches before a landing is powered'); }
    // the Street doors: a hold while any vehicle is a part short (its prompt names it), a tap with nothing short or on an old tower
    {
      const Ts = makeTower(559, 25, false, ['deuce', 'mags']); Ts.sendOut(Ts.crew[0].id);
      const at = (TT) => { const f = stand(TT, 25, TT.fd(25).arrivalX); const ex = f.features.find((q) => q.t === 'exit'); f.hero.x = ex.x; step(f, [], 3); return f; };
      let f = at(Ts), t = f.useTargets().find((q) => q.k === 'exit');
      check(t && t.hold && t.upward && t.label === 'Revolving doors — 2 vehicles short', `short: a hold (${t && t.label})`);
      step(f, ['use'], 1); check(!f.request, 'a tap of Use does not open the doors');
      let ev2 = []; for (let i = 0; i < 12; i++) ev2.push(...step(f, ['up'], 1)); check(!f.request, 'held 0.2 s: not yet');
      step(f, ['up'], 10); check(f.request && f.request.t === 'win', 'held 0.3 s: out of the doors');
      Ts.convoy.banked.push(Ts.gen.parts[0].id); CV.moved(Ts); Ts.crew[0].parts = [Ts.gen.parts[1].id]; CV.moved(Ts);
      f = at(Ts); t = f.useTargets().find((q) => q.k === 'exit');
      check(t && !t.hold && t.label === 'Revolving doors', 'nothing short (the last part in hand): a tap, as before');
      step(f, ['use'], 1); check(f.request && f.request.t === 'win', 'a tap goes out');
    }
    check(CV.VEHICLE_PAY === 15 && CV.RADIO_PAY === 3, `convoy pay: +${CV.VEHICLE_PAY} a vehicle, +${CV.RADIO_PAY} a spent radio`);
  }
  // the place map: built once, the same answers as a fresh scan after every change of hands
  {
    const Tm = makeTower(555, 25, false, ['deuce', 'mags', 'whisper']);
    const [a1] = Tm.gen.parts;
    CV.whereIs(Tm, a1.id);
    const m0 = Tm._where;
    for (let i = 0; i < 50; i++) { CV.whereIs(Tm, a1.id); Tm.partsOnMap(a1.n); Tm.partsHinted(a1.n); }
    check(Tm._where === m0 && m0 instanceof Map, 'whereIs / partsOnMap / partsHinted read one place map (no rescan)');
    const c = Tm.crew[0]; Tm.sendOut(c.id);
    const f = stand(Tm, a1.n, a1.x - 30); walkTo(f, a1.x);
    check(Tm._where !== m0 && CV.whereIs(Tm, a1.id).at === 'carried', 'a pickup throws the map away');
    const m1 = Tm._where; leave(Tm, f);
    Tm.death({ floor: a1.n, roomId: a1.room, x: a1.x, killer: 'Runner' });
    check(Tm._where !== m1 && CV.whereIs(Tm, a1.id).at === 'risen', 'so does a death');
    const rz = Tm.floors[a1.n].risen[0]; rz.x += 7;
    check(CV.whereIs(Tm, a1.id).x === rz.x, 'a body that walks is read where it is now');
  }
  // a body never rises behind a special door or in a hidden room (the vault beside a hallway: the bug hunter's case)
  {
    for (const [seed, H, n, room, x] of [[15, 50, 34, 7, 1198], [16, 25, 4, 7, 1250]]) {
      const Tv = makeTower(seed, H, false, ['deuce', 'mags', 'whisper']);
      const c = Tv.crew[0]; Tv.sendOut(c.id); c.parts.push(Tv.gen.parts[0].id); CV.moved(Tv);
      Tv.death({ floor: n, roomId: room, x, killer: 'Runner' });
      const w = CV.whereIs(Tv, Tv.gen.parts[0].id), rr = Tv.fd(n).rooms[w.room];
      check(w.at === 'risen' && !rr.door && !rr.hidden, `seed ${seed} floor ${n}: the body rises in a ${rr.tpl} (door ${rr.door}, hidden ${rr.hidden})`);
    }
    let bad = 0, n2 = 0;
    for (const H of [25, 50]) for (let seed = 1; seed <= 12; seed++) {
      const Tf = makeTower(seed, H, false, ['deuce']);
      for (let f = 1; f <= H; f++) { const fd = Tf.fd(f); for (const r of fd.rooms) for (let x = r.x0 + 6; x < r.x1 - 6; x += 16) { if (!reachedFromEntries(fd, 'std', r.i, x)) continue; n2++; const sp = riseSpot(fd, r.i, x), rr = fd.rooms[sp.roomId]; if (sp.roomId !== r.i && (rr.door || rr.hidden || !reachedFromEntries(fd, 'std', sp.roomId, sp.x))) bad++; } }
    }
    check(bad === 0, `riseSpot: ${bad} of ${n2} deaths hand the body to a room nobody can walk into`);
  }
  console.log('2. lines: fragments (static 4 to 0), reveal-1 / opener, the board once with reveal-2, then ready > stowed > risen > dedication (first loss of a named hero, last one standing) > ident (one visit in three); in play ready, stow, tip, found, last call; variants rotate; old towers: idents and dedications only.');
}

// ------------------------------------------------------------------ 3. caption caps
{
  // phone size: a line holds 118 px of 1x text; every line but the reveals: at most 80 characters and 4 lines (two pages)
  const W = 118, w1 = (s) => textWidth(s);
  let longest = ['', 0];
  const warns = [];
  check(CV.LINE_IDS.length === 38, `38 lines (${CV.LINE_IDS.length})`);
  for (const [id, s] of Object.entries(CV.LINES)) {
    const pages = CV.captionPages(s, W, w1), lines = pages.reduce((a, p) => a + p.lines.length, 0);
    for (const p of pages) for (const ln of p.lines) check(w1(ln) <= W, `${id}: a wrapped line is ${w1(ln)} px (${ln})`);
    if (/^reveal-/.test(id)) check(pages.length <= 6, `${id}: ${pages.length} pages (a reveal may run to 6)`);
    else { check(s.length <= 80, `${id}: ${s.length} characters (at most 80)`); check(lines <= 4, `${id}: ${lines} lines at phone size (at most 4)`); if (s.length > longest[1]) longest = [id, s.length, w1(s), lines]; }
    check(Math.abs(pages.reduce((a, p) => a + p.share, 0) - 1) < 0.2 && CV.pageTimes(pages, 4).every((t) => t >= 1.2), `${id}: page timing`);
  }
  // paging: punctuation first (a page may run short), three lines a page on a phone when the strip has no
  // tag row, two with one; never more pages than the cap (phones 3, a reveal 7; desktop 2, a reveal 3); the
  // words unchanged; a page ends mid-phrase only where one phrase is longer than a page
  { const stats = {};
    for (const [W2, sc] of [[118, 2], [146, 2], [236, 1]]) {
      let mid = 0, n = 0, most = 0, mostR = 0;
      for (const [id, s] of Object.entries(CV.LINES)) {
        const per = CV.pageLines(id, sc), pg = CV.captionPages(s, W2, w1, per, CV.pageCap(id, sc));
        check(pg.length <= CV.pageCap(id, sc), `${id} at ${W2} px: ${pg.length} pages (cap ${CV.pageCap(id, sc)})`);
        check(pg.map((p) => p.lines.join(' ')).join(' ') === s, `${id} at ${W2} px: the caption is the line, word for word`);
        for (const p of pg) { check(p.lines.length <= per, `${id}: a page of ${p.lines.length} lines (${per} fit)`); for (const ln of p.lines) check(w1(ln) <= W2, `${id} at ${W2}: line ${w1(ln)} px`); }
        check(CV.pageTimes(pg, 4).every((t) => t >= 1.2), `${id}: page timing`);
        for (const p of pg.slice(0, -1)) if (!/[.!?,:;]$/.test(p.lines.join(' '))) mid++;
        n += pg.length - 1; if (/^reveal-/.test(id)) mostR = Math.max(mostR, pg.length); else most = Math.max(most, pg.length);
      }
      stats[W2] = { mid, n, most, mostR };
    }
    check(stats[118].mid <= 3 && stats[146].mid === 0 && stats[236].mid === 0, `page breaks mid-phrase: ${stats[118].mid} at 118 px (a phrase longer than a tagged page), ${stats[146].mid} at 146, ${stats[236].mid} at 236`);
    check(CV.pageLines('ident-1', 2) === 3 && CV.pageLines('stow-1', 2) === 2 && CV.pageLines('ident-1', 1) === 2, 'three caption lines a page on a phone without a tag row, two with one, two on a desktop');
    for (const [tpl] of [['server-row'], ['office'], ['elevator-bank'], ['lab-corridor']]) check(/^(an?|the) /.test(CV.roomPhrase(tpl)) && !/ room room|corridor room|bank room/.test(CV.roomPhrase(tpl)), `a room in a sentence: ${CV.roomPhrase(tpl)}`);
    warns.push(`pages: at 118 px at most ${stats[118].most} (a reveal ${stats[118].mostR}), ${stats[118].mid} of ${stats[118].n} breaks mid-phrase; at 146 px ${stats[146].most} (${stats[146].mostR}), ${stats[146].mid} mid-phrase; at 236 px ${stats[236].most} (${stats[236].mostR})`);
  }
  // a desktop's strip: the same column at 1x (236 px): every line in two lines, the reveals in three pages at most
  for (const [id, s] of Object.entries(CV.LINES)) { const pg = CV.captionPages(s, 236, w1); check(/^reveal-/.test(id) ? pg.length <= 3 : pg.length <= 2, `${id}: ${pg.length} pages at desktop size`); }
  for (let L = 0; L <= 4; L++) for (const id of ['frag-1', 'frag-2']) check(CV.captionPages(CV.fragmentText(id, L), W, w1).length <= 2, `${id} at static ${L}: two pages at most`);
  // every tag combination: at most 118 px at 1x
  const tags = [];
  const T = makeTower(1 * 7919 + 100, 100);
  for (const p of T.gen.parts) { tags.push(CV.stowTag(T, [p.id]), `${CV.PARTS[p.type].tag}: floor 100`, `${CV.PARTS[p.type].tag}: floor 99`); }
  for (let n = 2; n <= 9; n++) tags.push(`${n} parts stowed`);
  for (const v of CV.VEHICLE_IDS) { tags.push(CV.readyTag(v)); for (let n = 1; n <= 4; n++) tags.push(CV.shortTag(v, n)); }
  tags.push('2 vehicles short', '3 vehicles short', 'All found');
  const names = new Set(Object.values(HEROES).map((h) => h.name));
  for (let s = 1; s <= 30; s++) { const Tn = makeTower(s * 31 + 7, 25); for (const h of ['deuce', 'mags', 'whisper', 'deuce', 'mags', 'whisper', 'deuce', 'mags']) names.add(Tn.addCrew(h, 'ready', `k${s}${names.size}`).name); }
  for (const nm of names) tags.push(`For ${nm}`, `Last one: ${nm}`);
  // a radio tip's: every part, and the other kinds
  for (const p of T.gen.parts) tags.push(CV.tipTag({ what: 'part', type: p.type, n: 100 }));
  for (const q of [{ what: 'survivor' }, { what: 'key', type: 'keycard' }, { what: 'key', type: 'vaultKey' }, { what: 'weapon' }, { what: 'hidden' }]) tags.push(CV.tipTag({ ...q, n: 100 }));
  let worst = ['', 0];
  for (const t of tags) { const w = w1(t); if (w > worst[1]) worst = [t, w]; check(w <= W, `tag "${t}" is ${w} px (at most ${W})`); }
  for (const w of warns) console.log(`   note: ${w}`);
  console.log(`3. captions: 38 lines; longest "${longest[0]}" ${longest[1]} characters, ${longest[2]} px, ${longest[3]} lines; ${tags.length} tags (${names.size} names), widest "${worst[0]}" ${worst[1]} px (cap ${W}).`);
}

// ------------------------------------------------------------------ 4. the drop soak
{
  const { templates, handFloors } = loadData();
  const stats = { normal: 0, overload: 0, unit9: 0, vent: 0, arena: 0, wallL: 0, wallR: 0, parts: 0, keys: 0, weapons: 0 };
  // the rule itself, at a spot: in the death room's own region, 12 px inside the walls, clear of solid props
  const lawful = (fd, roomId, bodyX, x, what) => {
    const r = fd.rooms[roomId];
    const reg = r.regions.find((g) => bodyX >= g.x0 && bodyX < g.x1) || (bodyX < r.regions[0].x0 ? r.regions[0] : r.regions[r.regions.length - 1]);
    check(x >= r.x0 + 12 && x <= r.x1 - 12, `${what}: x ${x} within 12 px of a wall of room ${r.x0}-${r.x1}`);
    check(x >= reg.x0 && x < reg.x1, `${what}: x ${x} outside the body's region ${reg.x0}-${reg.x1}`);
    check(!r.props.some((p) => p.solid && x > p.x0 - 8 && x < p.x1 + 8), `${what}: x ${x} inside a solid prop`);
    // nearest: no lawful spot is nearer the body
    for (let c = Math.ceil(Math.max(r.x0 + 12, reg.x0)); c <= Math.min(r.x1 - 12, reg.x1 - 1); c++) if (Math.abs(c - bodyX) < Math.abs(x - bodyX) - 0.51 && !r.props.some((p) => p.solid && c > p.x0 - 8 && c < p.x1 + 8)) { check(false, `${what}: ${c} is nearer the body (${bodyX}) than ${x}`); break; }
  };
  // afterwards: every unbanked part is somewhere a std hero can reach and take
  const collectable = (T, what) => {
    for (const p of T.gen.parts) {
      const w = CV.whereIs(T, p.id);
      if (w.at === 'banked') continue;
      check(w.at === 'spot' || w.at === 'dropped' || w.at === 'risen', `${what}: ${p.id} is ${w.at}`);
      if (w.at !== 'dropped') continue;
      const fd = T.fd(w.n);
      check(weaponReach(fd)(w.x), `${what}: ${p.id} dropped at ${w.x} on floor ${w.n}, where no std hero can walk`);
      // and walking over it takes it
      const c = T.crew.find((q) => q.status === 'ready' && !HEROES[q.hero].robot);
      if (!c) continue;
      const out0 = T.out, life0 = T.lifeNo;
      T.out = { crewId: c.id, floor: w.n, supplies: 0, reached: [w.n] };
      const f = new Floor(fd, T.delta(w.n), { seed: T.seed, lifeNo: 99, visit: 1, crew: c, heroDef: HEROES[c.hero], map: T.mapOf(w.n), entryX: w.x, entryKind: 'stairs', god: true, tower: T, kit: {} });
      sandbox(f);
      const r = fd.rooms[w.room], from = w.x - 16 >= r.x0 + 8 && !r.props.some((q) => q.solid && w.x - 16 > q.x0 - 8 && w.x - 16 < q.x1 + 8) ? w.x - 16 : w.x + 16;
      f.hero.x = from; f.hero.y = ROOM_H; f.hero.lastRoom = -1;
      const banked0 = T.convoy.banked.slice();
      walkTo(f, w.x, 120);
      // (in a landing room it goes straight down the hatch)
      for (const id of T.convoy.banked.filter((q) => !banked0.includes(q))) (c.parts ||= []).push(id);
      T.convoy.banked = banked0; CV.moved(T);
      check((c.parts || []).includes(p.id), `${what}: a std hero walking to ${w.x} (from ${from}) on floor ${w.n} did not take ${p.id} (hero at ${f.hero.x.toFixed(1)})`);
      // put it back where it lay, for the next check
      // put back what the pass took (every part lying there), for the next check
      for (const id of c.parts || []) T.delta(w.n).items.push({ kind: 'part', id, roomId: w.room, x: w.x });
      c.parts = [];
      CV.moved(T);
      T.out = out0; T.lifeNo = life0;
    }
  };
  const pickRoom = (fd, rng, o = {}) => {
    const reach = weaponReach(fd);
    const rooms = fd.rooms.filter((r) => (o.arena ? r.tpl === 'boss-arena' : r.tpl !== 'boss-arena') && reach((r.x0 + r.x1) / 2));
    return rooms.length ? rooms[rng % rooms.length] : null;
  };
  const kinds = ['normal', 'overload', 'unit9', 'vent', 'wallL', 'wallR', 'arena'];
  for (let s = 1; s <= SOAK; s++) {
    for (const kind of kinds) {
      const H = kind === 'arena' ? 50 : s % 5 === 0 ? 50 : 25;
      const seed = s * 7919 + H;
      const T = new Tower({ seed, height: H, templates, handFloors, crew: ['deuce', 'mags', 'whisper', 'deuce'] });
      const c = T.crew[0];
      if (kind === 'unit9') c.hero = 'unit9';
      T.sendOut(c.id);
      // the carrier holds every part of the tower, a key and a found weapon
      c.parts = T.gen.parts.map((p) => p.id); CV.moved(T); c.keys = ['vaultKey', 'keycard']; c.heavy = { type: 'fire-axe', ammo: 5 }; c.hand = 'found';
      let n, fd, roomId, x;
      if (kind === 'arena') { fd = T.gen.floors.find((q) => q && q.boss); n = fd.n; const ar = fd.rooms[fd.boss.room]; roomId = ar.i; x = ar.x0 + 20 + ((s * 37) % Math.max(1, ar.w - 40)); }
      else if (kind === 'vent') {
        fd = null;
        for (let k = 0; k < H - 2 && !fd; k++) { const q = T.fd(2 + ((s + k) % (H - 2))); if (ducts(q).runs.length) fd = q; }
        if (!fd) continue;
        n = fd.n;
        // as play.finishDeath does: a body in a vent goes to the nearest grate
        const v = ducts(fd).runs[s % ducts(fd).runs.length], hx = v.x0 + 6 + ((s * 53) % Math.max(1, v.x1 - v.x0 - 12));
        const g = v.grates.reduce((a, b) => (Math.abs(b.x - hx) < Math.abs(a.x - hx) ? b : a));
        roomId = g.room; x = g.x;
      } else {
        n = 2 + ((s * 7) % (H - 2)); fd = T.fd(n);
        // the outer walls: the end room a survivor can be in (a vault at the floor's end stays shut without its key)
        // (nor is the far side of a one-way rack at the floor's end a place anyone can stand)
        const reach = weaponReach(fd);
        if (kind === 'wallL' || kind === 'wallR') {
          x = null;
          for (let c = 1; c < FLOOR_W && x === null; c += 3) { const q = kind === 'wallL' ? c : FLOOR_W - c; if (reach(q)) x = q; }
          if (x === null) continue;
          roomId = roomAt(fd, x).i;
        } else {
          const r = pickRoom(fd, s * 13);
          if (!r) continue;
          roomId = r.i;
          x = r.x0 + 4 + ((s * 101) % (r.w - 8));
          if (!reach(x)) x = (r.x0 + r.x1) / 2;
        }
      }
      T.reachFloor(n);
      const wreck = kind === 'overload' || kind === 'unit9';
      const what = `${kind} seed ${seed} floor ${n} room ${roomId} x ${x}`;
      T.death({ floor: n, roomId, x, killer: 'Runner', overload: kind === 'overload' });
      stats[kind]++;
      const d = T.floors[n];
      if (wreck) {
        const drops = d.items.filter((q) => /-drop-/.test(q.id) || q.kind === 'part');
        check(drops.filter((q) => q.kind === 'part').length === T.gen.parts.length && drops.filter((q) => q.kind === 'key').length === 2 && drops.filter((q) => q.kind === 'heavy').length === 1, `${what}: a wreck drops everything at once (${drops.map((q) => q.kind)})`);
        check(!d.risen.length, `${what}: no risen body`);
        for (const q of drops) { lawful(fd, roomId, x, q.x, `${what} ${q.kind}`); check(q.roomId === roomId, `${what}: dropped in room ${q.roomId}`); stats[q.kind === 'part' ? 'parts' : q.kind === 'key' ? 'keys' : 'weapons']++; }
      } else {
        const rz = d.risen[0];
        check(rz && (rz.parts || []).length === T.gen.parts.length && rz.keys.length === 2 && rz.heavy, `${what}: the risen body holds everything`);
        if (kind === 'arena') check(rz.roomId !== roomId, `${what}: the body rises outside the arena`);
        // the next survivor puts the body down, wherever it has wandered: here, at the room's edges
        const c2 = T.crew[1]; T.sendOut(c2.id); T.reachFloor(n);
        const f = new Floor(fd, T.delta(n), { seed: T.seed, lifeNo: T.lifeNo, visit: 1, crew: c2, heroDef: HEROES[c2.hero], map: T.mapOf(n), entryX: fd.arrivalX, entryKind: 'stairs', god: true, tower: T, kit: {} });
        const z = f.zombies.find((q) => q.risenOf);
        check(!!z, `${what}: the risen body is on the floor`);
        if (!z) continue;
        // (within its own side of a rack: a body can't cross one)
        const zr0 = fd.rooms[f.roomAt(z.x)], zr = zr0.regions.find((g) => z.x >= g.x0 && z.x < g.x1) || zr0;
        const zw = zr.x1 - zr.x0;
        if (kind === 'wallL') z.x = zr.x0 + 1; else if (kind === 'wallR') z.x = zr.x1 - 1; else if (s % 3 === 0) z.x = zr.x0 + 3 + ((s * 17) % (zw - 6));
        const bx = z.x, br = f.roomAt(bx);
        f.killZombie(z, 'shot');
        const drops = [...f.items.filter((q) => q.dropped && (q.kind === 'key' || q.type === 'fire-axe')), ...f.parts.filter((q) => q.dropped)];
        check(f.parts.filter((q) => q.dropped).length === T.gen.parts.length && drops.length === T.gen.parts.length + 3, `${what}: the body drops keys, weapon and parts (${drops.length})`);
        for (const q of drops) { lawful(fd, br, bx, q.x, `${what} ${q.kind || 'part'}`); stats[q.kind === 'key' ? 'keys' : q.kind === 'heavy' ? 'weapons' : 'parts']++; }
        check(new Set(drops.map((q) => q.x)).size === 1, `${what}: one spot for the lot (${[...new Set(drops.map((q) => q.x))]})`);
        f.captureDelta(); T.syncSeen();
        T.backOnRoof();
        check(T.convoy.banked.length === 0, `${what}: nothing banked by the ride up empty-handed`);
      }
      // a save in between changes nothing
      const Tr = Tower.restore(JSON.parse(JSON.stringify(T.serialise())), templates, handFloors);
      check(JSON.stringify(Tr.gen.parts.map((p) => CV.whereIs(Tr, p.id))) === JSON.stringify(T.gen.parts.map((p) => CV.whereIs(T, p.id))), `${what}: the parts are where they were after a save`);
      check(T.gen.parts.every((p) => CV.levelOf(T, p.id) === 3), `${what}: the box saw every part moved by the death`);
      collectable(Tr, what);
    }
  }
  console.log(`4. drop soak: ${SOAK} seeds x ${kinds.length} deaths (${Object.entries(stats).slice(0, 7).map(([k, v]) => `${k} ${v}`).join(', ')}): ${stats.parts} parts, ${stats.keys} keys and ${stats.weapons} weapons dropped by the one rule (own region, 12 px inside the walls, clear of solid props, nearest); every unbanked part reachable and taken by a std hero walking over it.`);
}

console.log(`${checks} checks, ${fails} failed`);
if (fails) { console.log('FAILED'); process.exit(1); }
console.log('PASS: parts-check (the getaway): pickup, death, the risen body, collecting, stowing, vehicle ready, the tally and the slot totals; knowledge levels; every line priority; captions and tags within the caps; the drop soak.');
