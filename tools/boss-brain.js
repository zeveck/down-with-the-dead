// tools/boss-brain.js: a boss fight's decisions, shared by the Node mob soak
// (tools/mob-soak.mjs, fixed 60 Hz steps) and the browser route run
// (tools/play-route.js turns them into real key presses). It only reads the
// live floor. Each boss's way in, as a player would learn it:
//   The Specimen        up on the catwalk past its sacs, shoot (or claw) the sacs; sidestep the goo
//   The Doorman         keep 70-150 px, fire; jump the head-down charge; close in while it reels
//   The Maitre d' / Santa  keep mid range, fire; step out from under a thrown bottle; clear adds close by
//   The Middle Manager  up on the desk fortress (out of his reach, over his cover), fire down at him
//   Melee (Vesper's claw) closes in, backs off from a swipe's wind-up
//   Short reach (Patch's paddles: the weapon's `reach`) stands about 70 px off (Code Blue
//   closer) and fires only with the boss inside its reach
//
//   __bossBrain(floor, mem) -> { keys: [actions held], why }
(function (G) {
  const ROOM_H = 90;
  const toward = (h, x, slack = 2) => (x > h.x + slack ? ['right'] : x < h.x - slack ? ['left'] : []);
  // a fresh press: alternate held / not held between decisions
  const tap = (mem, a) => { mem.tap = mem.tap || {}; mem.tap[a] = !mem.tap[a]; return mem.tap[a] ? [a] : []; };
  // face x without walking far: one step's press, then stand
  const faceTo = (h, x) => { const d = Math.sign(x - h.x) || h.face; return d === h.face ? [] : [d > 0 ? 'right' : 'left']; };
  const box = (z) => ({ x0: z.x - z.w / 2, x1: z.x + z.w / 2, y0: z.y - z.h, y1: z.y });
  // a full jump: a fresh press on the ground, held all the way up
  const jump = (h, mem) => (!h.onGround ? ['jump'] : mem.jumpHeld ? [] : ['jump']);

  function brain(f, mem) {
    const out = decide(f, mem);
    mem.jumpHeld = out.keys.includes('jump');
    return out;
  }
  function decide(f, mem) {
    const h = f.hero, B = f.bossZ && f.zombies.includes(f.bossZ) ? f.bossZ : null, a = f.arena;
    if (!B || !a || h.dead) return { keys: [], why: 'no fight' };
    const melee = !!(f.weapon().melee) && !f.found();
    // a short-reach weapon (Patch's paddles): how close it has to be, and where it likes to stand
    const reach = !melee && !f.found() && f.weapon().reach ? f.weapon().reach : 0;
    const near = reach ? Math.min(70, reach - 20) : 0;
    const R = f.fd.rooms[a.room];
    const cat = R.props.find((p) => p.plat || (!p.solid && !p.decor && p.h >= 20));
    const onTop = h.onGround && h.y < ROOM_H - 10;
    const keys = [];
    const fire = () => { keys.push('fire'); };
    // what the hero stands on up high (the catwalk, the desk fortress): a dodge stays on it
    const top = onTop ? (cat && h.x > cat.x0 - 4 && h.x < cat.x1 + 4 ? { x0: cat.x0 + 5, x1: cat.x1 - 5 } : f.desk ? { x0: f.desk.x - f.desk.w / 2 + 5, x1: f.desk.x + f.desk.w / 2 - 5 } : null) : null;
    const lash = B.ceiling ? box(B) : null;
    const okAt = (x) => x > a.x0 + 10 && x < a.x1 - 10 && (!top || (x >= top.x0 && x <= top.x1)) && (!lash || !onTop || x - 5 > lash.x1 + 1 || x + 5 < lash.x0 - 1);
    // a thrown thing coming down on the hero: step out from under it (away from the boss first)
    for (const p of f.mobShots || []) {
      const land = p.kind === 'goo' ? p.x : p.x + p.vx * 0.25;
      if (p.kind === 'goo' ? p.wait > 0 && Math.abs(p.x - h.x) < 9 : p.vy > -60 && Math.abs(land - h.x) < 14 && p.y < h.y - 4) {
        const away = Math.sign(h.x - B.x) || 1;
        const dir = [away, -away].find((d) => okAt(h.x + d * 14) && Math.abs(h.x + d * 14 - land) > Math.abs(h.x - land));
        if (dir) return { keys: [dir > 0 ? 'right' : 'left'], why: 'dodge' };
      }
    }
    // a lobbed blast (Kaboom's grenades) needs room: never closer than 56 px
    const lob = !!(f.weapon().lob) && !f.found();
    // a live grenade close by (our own): get clear of its blast first
    const gr = (f.grenades || []).find((g) => Math.abs(g.x - h.x) < 44 && g.t < 1.1);
    if (gr && !(B.charge && B.charge.t >= B.charge.wind - 0.15)) {
      const d = [Math.sign(h.x - gr.x) || 1, -(Math.sign(h.x - gr.x) || 1)].find((q) => okAt(h.x + q * 20));
      if (d) return { keys: [d > 0 ? 'right' : 'left'], why: 'clear of the grenade' };
    }
    // standing in acid (not our own): step out of it
    if (h.onGround && h.y > ROOM_H - 2) {
      const ac = (f.acid || []).find((q) => !q.own && Math.abs(q.x - h.x) < 18);
      if (ac) { const d = [Math.sign(h.x - ac.x) || 1, -(Math.sign(h.x - ac.x) || 1)].find((q) => okAt(h.x + q * 24)); if (d) return { keys: [d > 0 ? 'right' : 'left'], why: 'out of the acid' }; }
    }
    // a boss winding up a swipe close by comes before any add: step back out of reach
    if (!onTop && !melee && B.act && B.act.k === 'swipe' && B.act.t < 0.4 && Math.abs(B.x - h.x) < B.w / 2 + 24 && Math.abs(B.y - h.y) < 34) {
      const away = Math.sign(h.x - B.x) || 1;
      const d = [away, -away].find((q) => okAt(h.x + q * 24));
      if (d) return { keys: [d > 0 ? 'right' : 'left'], why: 'swipe first: back off' };
    }
    // an add close by on the floor: deal with it first (not from up on a ledge)
    if (!onTop) {
      const add = f.zombies.filter((z) => z.add && !z.asleep && Math.abs(z.x - h.x) < 46 && Math.abs(z.y - h.y) < 30).sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x))[0];
      if (add) {
        const fk = faceTo(h, add.x);
        if (fk.length) return { keys: fk, why: 'turn to add' };
        if (Math.abs(add.x - h.x) < 16 && !melee) return { keys: tap(mem, 'kick'), why: 'kick add' };
        if (add.type === 'swarm' && !melee) keys.push('down');
        fire();
        return { keys, why: 'add' };
      }
    }
    const dx = B.x - h.x, adx = Math.abs(dx);
    switch (B.bossId) {
      case 'specimen': {
        if (!cat) { fire(); return { keys: [...faceTo(h, B.x), ...keys], why: 'no catwalk' }; }
        const sb = box(B), mid = (cat.x0 + cat.x1) / 2;
        const spot = B.x < mid ? Math.min(cat.x1 - 7, sb.x1 + (melee ? 7 : 13)) : Math.max(cat.x0 + 7, sb.x0 - (melee ? 7 : 13));
        if (lob) { // grenades from the floor, lobbed up into the sacs
          // a spot 58-72 px off either side of it, in the arena, out of any acid; the nearest
          const dry = (x) => !(f.acid || []).some((q) => !q.own && Math.abs(q.x - x) < 20);
          const cands = [58, -58, 66, -66, 72, -72].map((o) => B.x + o).filter((x) => x > a.x0 + 14 && x < a.x1 - 14 && dry(x));
          const sx = cands.length ? cands.sort((p, q) => Math.abs(p - h.x) - Math.abs(q - h.x))[0] : Math.min(a.x1 - 14, Math.max(a.x0 + 14, B.x + 58));
          if (onTop) return { keys: toward(h, sx, 2), why: 'down to lob' };
          if (Math.abs(h.x - sx) > 4) return { keys: toward(h, sx, 2), why: 'lob spot' };
          const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
          fire(); return { keys, why: 'lob' };
        }
        if (!onTop) {
          if (Math.abs(h.x - spot) > 6 && !(h.x > cat.x0 + 4 && h.x < cat.x1 - 4)) return { keys: toward(h, spot, 3), why: 'to the catwalk' };
          return { keys: [...toward(h, spot, 2), ...jump(h, mem)], why: 'jump up' };
        }
        if (Math.abs(h.x - spot) > 4) return { keys: toward(h, spot, 2), why: 'to the spot' };
        const fk = faceTo(h, B.x);
        if (fk.length) return { keys: fk, why: 'face sacs' };
        fire();
        return { keys, why: 'sacs' };
      }
      case 'middle-manager': {
        const dk = f.desk;
        if (!dk) { // the desk is down: plain fight
          if (adx < (reach ? near - 25 : 40) && !melee) return { keys: toward(h, B.x - Math.sign(dx) * (reach ? near : 80), 2), why: 'back off' };
          if (adx > (melee ? 26 : lob ? 85 : reach ? near + 12 : 120)) return { keys: toward(h, B.x - Math.sign(dx) * (melee ? 20 : reach ? near : 70), 3), why: 'close in' };
          const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
          fire(); return { keys, why: 'fire' };
        }
        // up on the desk, on its far half from him (out of his reach)
        const away = Math.sign(dk.x - B.x) || 1;
        const spot = melee ? B.x + away * 31 : dk.x + away * 8;
        const onDesk = onTop && Math.abs(h.x - dk.x) <= dk.w / 2 + 3 && h.y <= ROOM_H - dk.h + 1;
        if (lob) { // grenades lobbed over the desk from out front
          const sx = Math.min(a.x1 - 14, Math.max(a.x0 + 14, B.x + away * 95)); // 60-70 px off, the grenades sail over him and the desk
          if (Math.abs(h.x - sx) > 4) return { keys: toward(h, sx, 2), why: 'lob spot' };
          const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
          fire(); return { keys, why: 'lob over the desk' };
        }
        if (onTop && !onDesk) return { keys: [...toward(h, dk.x, 2), ...jump(h, mem)], why: 'ledge to desk' };
        if (!onTop) {
          if (B.act && B.act.k === 'swipe' && adx < 34) return { keys: toward(h, B.x + away * 60, 2), why: 'swipe: back off' };
          const foot = dk.x + away * (dk.w / 2 + 10);
          if (Math.abs(h.x - foot) > 4 && h.onGround && (Math.sign(h.x - dk.x) !== away || Math.abs(h.x - dk.x) > dk.w / 2 + 6)) return { keys: toward(h, foot, 2), why: 'to the desk' };
          return { keys: [...toward(h, dk.x, 2), ...jump(h, mem)], why: 'jump on desk' };
        }
        if (!onDesk) return { keys: [...toward(h, dk.x, 2), ...jump(h, mem)], why: 'onto the desk' };
        if (Math.abs(h.x - spot) > 3) return { keys: toward(h, spot, 2), why: 'on the desk' };
        const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face him' };
        fire();
        return { keys, why: 'fire down' };
      }
      case 'doorman': {
        const c = B.charge;
        if (c) {
          const coming = Math.sign(dx) === -c.dir;
          // time until its head reaches us: jump about 0.1 s before (the rise to clear its 27 px)
          const ttc = (c.t < c.wind ? c.wind - c.t : 0) + Math.max(0, adx - 25) / 205;
          if (coming && ttc < 0.17 && h.onGround) return { keys: [...faceTo(h, B.x), ...(mem.jumpHeld ? [] : ['jump'])], why: 'jump the charge' };
          if (!h.onGround) return { keys: ['jump'], why: 'over it' };
          const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
          fire(); return { keys, why: 'fire at charge' };
        }
        if (B.stun > 0) { // it reels: close in and pile on (double damage)
          if (adx > (melee ? 22 : reach ? Math.min(50, near) : 50)) return { keys: toward(h, B.x - Math.sign(dx) * (melee ? 20 : 45), 3), why: 'close in' };
          const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
          fire(); return { keys, why: 'punish' };
        }
        if (reach) { // short reach: stand in close and jolt; out of a swipe; never cornered
          const away = Math.sign(h.x - B.x) || 1, behind = away > 0 ? a.x1 - 10 - h.x : h.x - a.x0 - 10, beyond = away > 0 ? B.x - a.x0 - 10 : a.x1 - 10 - B.x;
          if (B.act && B.act.k === 'swipe' && adx < 46) return behind > 34 ? { keys: toward(h, h.x + away * 60, 2), why: 'swipe: back off' } : { keys: toward(h, B.x - away * 60, 2), why: 'swipe: slip past' };
          if (behind < 44 && beyond > 80 && !B.act && B.cd > 0.9 && adx < 70) return { keys: toward(h, B.x - away * 60, 2), why: 'cornered: slip past' };
          if (adx > near + 12) return { keys: toward(h, B.x - Math.sign(dx) * near, 3), why: 'in reach' };
          const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
          fire(); return { keys, why: 'fire' };
        }
        if (B.act && B.act.k === 'swipe' && adx < 40) return { keys: toward(h, B.x - Math.sign(dx) * 70, 2), why: 'swipe: back off' };
        if (melee) {
          if (adx > 26) return { keys: toward(h, B.x - Math.sign(dx) * 20, 3), why: 'claw in' };
        } else if (adx < (lob ? 80 : 60)) {
          const back = B.x - Math.sign(dx) * 120;
          const room = Math.min(a.x1 - 16, Math.max(a.x0 + 16, back));
          // backed into a wall: slip past it while it isn't swinging
          if (Math.abs(room - back) > 30 && !B.act && B.cd > 0.3) return { keys: toward(h, B.x + Math.sign(dx) * 60, 3), why: 'slip past' };
          if (Math.abs(room - h.x) > 6) return { keys: toward(h, room, 3), why: 'make room' };
        }
        const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
        fire(); return { keys, why: 'fire' };
      }
      default: { // the Maitre d' and the Mall Santa
        if (B.act && B.act.k === 'swipe' && adx < 46) return { keys: toward(h, B.x - Math.sign(dx) * 80, 2), why: 'swipe: back off' };
        const want = melee ? 22 : lob ? 85 : reach ? near : 75;
        if (adx > want + (reach ? 12 : 45) || (melee && adx > want + 6)) return { keys: toward(h, B.x - Math.sign(dx) * want, 3), why: 'close' };
        if (!melee && adx < want - 25) {
          const back = Math.min(a.x1 - 16, Math.max(a.x0 + 16, B.x - Math.sign(dx) * want));
          const cornered = Math.abs(back - (B.x - Math.sign(dx) * want)) > 30;
          if (cornered && (lob ? !(B.act && B.act.k === 'swipe' && B.act.t < 0.3) : !B.act && B.cd > 0.3)) return { keys: toward(h, B.x + Math.sign(dx) * want, 3), why: 'slip past' };
          if (lob && adx < 50) return { keys: toward(h, back, 3), why: 'too close to lob' };
          if (Math.abs(back - h.x) > 8) return { keys: toward(h, back, 3), why: 'back off' };
        }
        const fk = faceTo(h, B.x); if (fk.length) return { keys: fk, why: 'face' };
        fire(); return { keys, why: 'fire' };
      }
    }
  }
  G.__bossBrain = brain;
})(typeof window !== 'undefined' ? window : globalThis);
