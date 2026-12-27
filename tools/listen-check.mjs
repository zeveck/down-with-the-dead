// tools/listen-check.mjs: listening at doors, and seeing through open ones (issue #25).
//   - a listen's outlines are exactly the zombies it counted, where they stood
//   - each outline is where its zombie stood that moment, facing its way
//   - a listen wakes nothing, turns nobody and moves nobody, in any room: the
//     same second spent standing still at the same door leaves the floor the same
//   - an open doorway shows the dark room beyond only from next door, and a
//     shut door never does
//   - it can really happen: kicked-in doors onto rooms that refilled
//   node tools/listen-check.mjs [seeds=6]
import { makeTower, liveFloor, ScriptInput, stepN } from './lib/sim.mjs';

const seeds = +(process.argv[2] || 6);
let checks = 0, fails = 0, listens = 0, heard = 0, quiet = 0, dark = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; if (fails < 20) console.log('FAIL', msg); } };
const whole = (f) => f.zombies.map((z) => [z.id, z.x.toFixed(2), z.y.toFixed(2), z.face, z.asleep, z.aware, z.alert > 0].join(' ')).join('\n');

function floorAt(seed, H, n, doorId, side) {
  const f = liveFloor(makeTower(seed, H, n === 2), n);
  const d = f.doors.find((q) => q.id === doorId);
  Object.assign(f.hero, { x: d.x + side * 14, y: 120, vx: 0, vy: 0, face: -side, state: 'normal' });
  f.hero.y = f.world.solids.find((s) => s.k === 'ground').y0;
  // nobody in the hero's own room: this is about the room next door
  const here = f.roomAt(f.hero.x);
  f.zombies = f.zombies.filter((z) => f.roomAt(z.x) !== here);
  return { f, d, beyond: f.beyond(d) };
}

for (let s = 1; s <= seeds; s++) for (const [H, n] of [[25, 2], [25, 6], [50, 12], [100, 30]]) {
  const T = makeTower(700 + s, H, n === 2);
  for (const q of T.fd(n).doors) for (const side of [-1, 1]) {
    if (q.kind !== 'door') continue;
    const a = floorAt(700 + s, H, n, q.id, side), b = floorAt(700 + s, H, n, q.id, side);
    if (a.d.state !== 'closed') continue;
    const inp = new ScriptInput(), inp2 = new ScriptInput(), at = `seed ${700 + s}/${H} floor ${n} door ${q.id} side ${side}`;
    let took = null;
    for (let i = 0; i < 70; i++) {
      stepN(a.f, inp, ['down'], 1); stepN(b.f, inp2, [], 1);
      if (a.f.echo && !took) took = a.f.echo.who.every((w) => w.x === w.z.x && w.y === w.z.y && w.face === w.z.face && w.asleep === w.z.asleep);
    }
    const e = a.f.echo;
    ok(!!e && e.room === a.beyond, `${at}: a listen leaves an echo of the room beyond`);
    if (!e) continue;
    listens++; heard += e.who.length; if (!e.who.length) quiet++;
    const h = a.f.map.heard[q.id];
    ok(h && h[0] === e.who.length && h[1] === e.who.filter((w) => !w.asleep).length, `${at}: outlines match the count`);
    ok(e.who.every((w) => a.f.roomAt(w.x) === e.room && w.z.vent === null), `${at}: outlines are in that room`);
    ok(took === true, `${at}: an outline isn't where its zombie stood, or faces the wrong way`);
    ok(whole(a.f) === whole(b.f), `${at}: listening woke, turned or moved someone\n${whole(a.f)}\n  against\n${whole(b.f)}`);
    // shut: nothing shows. Kicked off: the dark room does, from next door only
    ok(!a.f.seenInto().includes(a.beyond), `${at}: a shut door shows nothing`);
    a.d.state = 'kicked'; a.d.panel.off = true;
    ok(a.f.seenInto().includes(a.beyond) === !a.f.rooms[a.beyond].lit, `${at}: an open one shows the dark room`);
    const far = a.f.rooms.find((r) => !a.d.rooms.includes(r.i) && !a.f.doors.some((x) => x.panel?.off !== false && x.rooms.includes(r.i) && x.rooms.includes(a.beyond)));
    if (far) { a.f.hero.x = (far.x0 + far.x1) / 2; ok(!a.f.seenInto().includes(a.beyond), `${at}: not from further off`); }
  }
}

// The real way it happens: everything on the way down cleared with its doors
// kicked in, then a new survivor walks those floors again.
for (let s = 1; s <= seeds; s++) {
  const T = makeTower(900 + s, 50);
  T.sendOut(T.nextUp().id);
  for (let n = 1; n <= 9; n++) {
    T.reachFloor(n); const fd = T.fd(n), d = T.delta(n), m = T.mapOf(n);
    fd.rooms.forEach((r) => m.seen.add(r.i)); d.dead = fd.zombies.map((z) => z.id);
    for (const q of fd.doors) if (q.kind === 'door') d.doors[q.id] = 'kicked';
  }
  T.death({ floor: 9, roomId: 1, x: 300, killer: 'x' });
  for (let n = 1; n <= 7; n++) {
    let f; try { f = liveFloor(T, n); } catch { continue; }
    for (const r of f.rooms) { f.hero.x = (r.x0 + r.x1) / 2; for (const i of f.seenInto()) if (f.zombies.some((z) => f.roomAt(z.x) === i)) dark++; }
  }
}
ok(dark > 0, 'open doorways onto dark, refilled rooms happen in play');
console.log(`${fails ? 'FAIL' : 'PASS'}: ${checks} checks, ${fails} failed; ${listens} listens heard ${heard} zombies (${quiet} quiet rooms); ${dark} views into a dark refilled room with someone in it`);
process.exit(fails ? 1 : 0);
