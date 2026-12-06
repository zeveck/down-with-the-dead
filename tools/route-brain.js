// tools/route-brain.js: the route bot's decisions, shared by the browser run
// (tools/play-route.js, which turns them into real key presses) and the Node
// dry run (tools/route-dry.mjs). It only reads the live floor.
//
//   __routeBrain(floor, path, mem, clips) -> { keys: [actions held], clip?, why }
//
// path: graph.js route() from the hero to the stairs down, as node ids.
// The rule: follow the route; at a closed door on it, kick it in; stop and
// fire at the nearest awake enemy ahead (crouched for crawlers, jumping a
// brute's charge; a short-reach weapon walks in first and fires only in reach); kick a sleeper in the way (silent finish); flip a relay
// landing's fuse box on the way past; in a split room, play the recorded
// traversal clip (design/solutions); climb to a grate by jumping straight up
// from under it and pressing Use; take the stairs with Use.
// Waypoint mode (the caller sets mem.waypoint = { x, what } and passes the route
// to it instead of to the stairs): to a vehicle part's part of its room, then
// the landing room, then the exit.
(function (G) {
  const ROOM_H = 90;
  const regionAt = (room, x) => { for (const g of room.regions) if (x >= g.x0 && x < g.x1) return g.id; return x < room.x0 ? room.regions[0].id : room.regions[room.regions.length - 1].id; };
  const parse = (n) => { const m = /^r(\d+):(\w+)$/.exec(n); return m ? { room: +m[1], reg: m[2] } : n[0] === 'v' ? { vent: +n.slice(1) } : { down: true }; };

  // close in on an exact spot: walk, then creep (a step every other decision)
  function approach(h, x, mem) {
    if (Math.abs(x - h.x) > 14) return toward(h, x, 1);
    mem.creep = !mem.creep;
    return mem.creep && Math.abs(h.vx) < 30 ? toward(h, x, 1) : [];
  }
  function toward(h, x, slack = 2) { return x > h.x + slack ? ['right'] : x < h.x - slack ? ['left'] : []; }
  // a fresh press: alternate held / not held between decisions
  function tap(mem, a) { mem.tap = mem.tap || {}; mem.tap[a] = !mem.tap[a]; return mem.tap[a] ? [a] : []; }

  function blocked(f, xa, xb, y) {
    const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
    return f.world.solids.some((s) => !s.off && s.k !== 'ground' && s.x1 > lo && s.x0 < hi && y >= s.y0 && y <= s.y1);
  }
  // a fuel drum near enough to hurt the hero if a shot sets it off
  function drumNear(f, dir) {
    const h = f.hero;
    // ahead within 100 px (a shot that misses, or passes, can light it), or anywhere within the blast
    return (f.drums || []).find((d) => d.state === 'ok' && f.clearBetween(h.x, d.x) && ((Math.sign(d.x - h.x) === dir && Math.abs(d.x - h.x) < 100) || Math.abs(d.x - h.x) < 70));
  }
  function threat(f) {
    const h = f.hero, inVent = h.state === 'vent';
    let best = null;
    for (const z of f.zombies) {
      if (inVent ? z.vent !== h.ventIdx : z.vent !== null) continue;
      if (z.asleep || z.add && f.arena && f.arena.state === 'on') continue;
      if (z.boss) continue; // a boss is fought in its arena (above)
      const dx = z.x - h.x, ad = Math.abs(dx);
      if (ad > 150) continue;
      if (!inVent && !f.clearBetween(h.x, z.x)) continue;
      if (!inVent && blocked(f, h.x, z.x, h.y - 17)) continue; // a rack or wall in the way: shots can't reach
      if (!best || ad < best.ad) best = { z, dx, ad };
    }
    return best;
  }

  // an awake zombie close enough to deal with before walking on
  function th0(f) { const t = threat(f); return t && t.ad < 90 && !t.z.boss; }
  function brain(f, path, mem, clips) {
    const out = decide(f, path, mem, clips);
    mem.jumpHeld = out.keys.includes('jump');
    return out;
  }
  function decide(f, path, mem, clips) {
    const h = f.hero;
    if (h.dead) return { keys: [], why: 'dead' };
    // up on a prop and walking into a lintel or wall: step off the other way
    if (mem.backoff) {
      if (h.y < 89 || !h.onGround) mem.backoff.until = f.t + 0.15; // until down on the floor, and a step more
      if (f.t < mem.backoff.until && h.state === 'normal') return { keys: [mem.backoff.dir > 0 ? 'right' : 'left'], why: 'step off the prop' };
      mem.backoff = null;
    }
    if (h.state === 'normal' && h.onGround && h.y < 89 && h.hitWall) mem.backoff = { dir: -h.hitWall, until: f.t + 0.5 };
    mem.t = f.t;
    // the Arsenal: the bot plays the route with its own gun. If it ends up holding a
    // found weapon (a hand-over on a rescue, a pickup by a Use meant for something
    // else), it swaps back to the own gun at once.
    if (f.crew.heavy && f.crew.hand !== 'own' && (h.state === 'normal' || h.state === 'vent')) return { keys: tap(mem, 'swap'), why: 'swap back to the own gun' };
    // a clip in progress belongs to the caller; nothing to decide
    // ---- a lit drum (its fuse is short): away from it, before anything else
    const lit = (f.drums || []).find((d) => d.state === 'fuse' && Math.abs(d.x - h.x) < 90);
    if (lit && h.state !== 'vent') return { keys: [lit.x > h.x ? 'left' : 'right'], why: 'run from a lit drum' };
    // ---- a brute's charge, whatever else is near: stand and jump it at 46-60 px
    for (const z of f.zombies) {
      if (z.type !== 'brute' || !z.charge || z.vent !== null || Math.abs(z.y - h.y) > 20) continue;
      const dx = z.x - h.x, ad = Math.abs(dx);
      if (z.vx && Math.sign(z.vx) === Math.sign(-dx) && ad < 120) {
        // a jump needs a fresh press: let go first if it's still held from the last one
        if (h.onGround && mem.jumpHeld && ad < 64) { mem.jumpHeld = false; return { keys: [], why: 'release jump' }; }
        const k = ad < 64 || !h.onGround ? ['jump'] : [];
        mem.jumpHeld = k.length > 0;
        return { keys: k, why: ad < 60 ? 'jump the brute' : 'wait for the charge' };
      }
      if (!z.vx && ad < 75 && h.onGround) return { keys: [dx > 0 ? 'left' : 'right'], why: 'make room: brute winding up' };
    }
    // ---- a boss floor: into the arena and fight it (tools/boss-brain.js) before going on
    const B = f.bossZ && f.zombies.includes(f.bossZ) ? f.bossZ : null, ar = f.arena;
    if (B && ar && ar.state !== 'done' && h.state === 'normal' && G.__bossBrain) {
      if (ar.state === 'on' || (h.x > ar.x0 + 4 && h.x < ar.x1 - 4)) {
        if (ar.state === 'idle') return { keys: toward(h, (ar.x0 + ar.x1) / 2, 4), why: 'into the arena' };
        const o = G.__bossBrain(f, mem.boss ||= {});
        return { keys: o.keys, why: `boss: ${o.why}` };
      }
      if (ar.state === 'idle' && !th0(f)) {
        // walk to the arena: through the doors between, kicking them in
        const mid = (ar.x0 + ar.x1) / 2, dir = Math.sign(mid - h.x) || 1, ri = f.roomAt(h.x);
        const d = f.doorBetween(ri, ri + dir);
        if (d && d.state === 'closed' && Math.abs(d.x - h.x) < 15) {
          if (h.face !== dir) return { keys: [dir > 0 ? 'right' : 'left'], why: 'face the door' };
          return { keys: tap(mem, 'kick'), why: 'kick the door (to the arena)' };
        }
        return { keys: moveKeys(f, h, mid, null, mem), why: 'to the arena' };
      }
    }
    // ---- fight first
    const th = threat(f);
    if (th && h.state !== 'creak' && (h.onGround || h.state === 'vent' || th.ad < 40)) {
      const { z, dx, ad } = th;
      const keys = [];
      const dir = Math.sign(dx) || h.face;
      if (dir !== h.face) keys.push(dir > 0 ? 'right' : 'left');
      if (z.type === 'brute') {
        // jump the charge once it's coming (not during the wind-up); never shove it
        // the wind-up: get room to jump (a charge from close can't be cleared)
        if (z.charge && !z.vx && ad < 75 && h.onGround) return { keys: [dir > 0 ? 'left' : 'right'], why: 'make room: brute winding up' };
        // the charge coming: stand, and jump when it's 44-60 px off (clears its head-down box)
        if (z.charge && z.vx && Math.sign(z.vx) === Math.sign(-dx)) {
          if (ad < 60 || !h.onGround) return { keys: ['jump'], why: 'jump the brute' };
          return { keys: [], why: 'wait for the charge' };
        }
        if (!z.charge && ad < 40 && h.onGround) return { keys: [dir > 0 ? 'left' : 'right'], why: 'back off the brute' };
      }
      const level = Math.abs(z.y - h.y) < 10;
      if (!level && h.state !== 'vent' && h.y < 89 && ad < 60) {
        // up on a desk with it below: off the far edge, then fight on the floor
        return { keys: [dir > 0 ? 'left' : 'right'], why: 'get down off the prop' };
      }
      // a riot zombie facing us with its shield down: flank it or kick it (front shots clang off)
      if (z.type === 'riot' && !z.asleep && z.face === -dir && !(z.shieldUp > 0) && level && h.state !== 'vent') {
        if (ad < 20) return { keys: [...keys, ...tap(mem, 'kick')], why: 'kick the riot shield up' };
        return { keys: [...keys, dir > 0 ? 'right' : 'left'].filter((k, i, a) => a.indexOf(k) === i), why: 'close in on the riot zombie' };
      }
      if ((ad < 22 || z.bite > 0) && level && z.stun <= 0 && h.state !== 'vent' && z.type !== 'brute' && !z.boss && z.type !== 'mascot') return { keys: [...keys, ...tap(mem, 'kick')], why: 'shove ' + z.type };
      if ((z.type === 'crawler' || z.type === 'swarm') && h.state !== 'vent') keys.push('down');
      if (z.type === 'bloater' && ad < 44 && h.onGround && h.state !== 'vent') return { keys: [dir > 0 ? 'left' : 'right'], why: 'back off the bloater (acid)' };
      // a short-reach weapon (Patch's paddles, its `reach`): close to about 70 px (Code Blue nearer), fire only in reach;
      // a jolt never lights a drum, so drums don't hold it back
      const reach = !f.found() && f.weapon().reach;
      const drum = h.state !== 'vent' && !reach && drumNear(f, dir);
      if (drum) {
        // a drum close by: get clear of its blast before shooting (or, if it's
        // beyond the target and we're already clear of it, shoot anyway)
        const near = Math.abs(drum.x - h.x) < 70, away = drum.x > h.x ? -1 : 1;
        // hemmed in: another drum on the way back, its blast meeting this one's (under 144 px
        // apart), so there is no safe spot between them. The bot used to step back and forth
        // there for good; running on past the row let the runners catch it from behind. So it
        // stands and fights where it is (a drum that gets lit is run from, above).
        const hemmed = near && f.drums.some((d) => d.state === 'ok' && d !== drum && Math.sign(d.x - h.x) === away && Math.abs(d.x - drum.x) < 144);
        if (near && !hemmed) return { keys: [drum.x > h.x ? 'left' : 'right'], why: 'back away from the drum' };
        if (!near && Math.abs(drum.x - z.x) > 70) return { keys: [dir > 0 ? 'left' : 'right'], why: 'back off: drum in the line of fire' };
      }
      // a claw has to be close: walk in (an exec keeps its distance)
      if (f.weapon().melee && !f.found() && ad > 18 && level && h.state !== 'vent') keys.push(dir > 0 ? 'right' : 'left');
      if (reach) {
        if (ad - z.w / 2 > Math.min(70, reach - 20) && (level || h.state === 'vent')) keys.push(dir > 0 ? 'right' : 'left');
        if (f.inJolt && !(dir === h.face && f.inJolt(z, f.weapon()))) return { keys: [...new Set(keys)], why: 'close in on ' + z.type };
      }
      keys.push('fire');
      return { keys: [...new Set(keys)], why: 'fire at ' + z.type };
    }
    // ---- waypoint mode (the getaway): in the waypoint's own part of the room, walk to it
    // (a vehicle part is taken by walking over it; a landing room stows what's carried)
    if (mem.waypoint && path && path.length === 1 && h.state === 'normal') {
      if (Math.abs(mem.waypoint.x - h.x) <= 2) return { keys: [], why: 'at the waypoint' };
      return { keys: moveKeys(f, h, mem.waypoint.x, null, mem), why: `to the waypoint (${mem.waypoint.what})` };
    }
    if (!path || path.length < 2) {
      // no route from here (in the air, mid-creak): keep still, or nudge
      return { keys: [], why: 'no route' };
    }
    const cur = parse(path[0]), nxt = parse(path[1]);
    const fd = f.fd;
    // ---- relay landing: flip the fuse on the way past
    if (fd.landing && !f.ctx.landingPowered && h.state === 'normal') {
      const fuse = f.features.find((q) => q.t === 'fuse');
      if (fuse && f.roomAt(fuse.x) === f.roomAt(h.x)) {
        if (Math.abs(fuse.x - h.x) > 4) return { keys: toward(h, fuse.x), why: 'to the fuse box' };
        return { keys: tap(mem, 'use'), why: 'flip the fuse' };
      }
    }
    // ---- a turret in this room with its control box near: kick the box
    if (h.state === 'normal') for (const t of f.turrets || []) {
      if (!t.on || t.room !== f.roomAt(h.x) || Math.abs(t.box - h.x) > 90) continue;
      const tr = fd.rooms[t.room];
      let side = t.box > h.x ? 1 : -1, stand = t.box - side * 8;
      if (stand < tr.x0 + 8 || stand > tr.x1 - 8) { side = -side; stand = t.box - side * 8; }
      if (Math.abs(stand - h.x) > 3) return { keys: toward(h, stand, 1), why: 'to the turret box' };
      if (h.face !== side) return { keys: [side > 0 ? 'right' : 'left'], why: 'face the turret box' };
      return { keys: tap(mem, 'kick'), why: 'kick the turret box' };
    }
    // ---- snacks and medkits when hurt, supplies crates always (this room only)
    if (h.state === 'normal') {
      const maxH = f.crew.maxHearts || h.def.hearts * 2;
      const ri = f.roomAt(h.x);
      const want = (f.loot || []).filter((l) => f.roomAt(l.x) === ri && Math.abs(h.y - l.y) < 30 && (l.kind === 'crate' || f.crew.hearts < maxH))
        .sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      if (want) {
        if (Math.abs(want.x - h.x) > 3) return { keys: toward(h, want.x, 1), why: 'to the ' + want.kind };
        return { keys: tap(mem, 'use'), why: 'take the ' + want.kind };
      }
    }
    // ---- a trapped survivor in this room: rescue them (one more life for the crew)
    if (h.state === 'normal') for (const v of f.survivors || []) {
      if (v.waiting || v.why === 'landing' || f.roomAt(v.x) !== f.roomAt(h.x)) continue;
      if (Math.abs(v.x - h.x) > 3) return { keys: toward(h, v.x, 1), why: 'to the survivor' };
      return { keys: tap(mem, 'use'), why: 'rescue' };
    }
    // ---- a sleeper in the way: silent finish
    if (h.state === 'normal') for (const z of f.zombies) {
      if (!z.asleep || z.vent !== null) continue;
      const dx = z.x - h.x;
      if (Math.abs(dx) < 15 && Math.sign(dx) === h.face) return { keys: tap(mem, 'kick'), why: 'silent finish' };
    }
    // ---- in a vent: crawl to a grate in the next room and drop out
    if (h.state === 'vent') {
      const v = (f.vents || fd.vents)[h.ventIdx]; // the joined duct (graph.js ducts)
      const gs = v.grates.filter((g) => nxt.room !== undefined && g.room === nxt.room && regionAt(fd.rooms[g.room], g.x) === nxt.reg);
      const g = gs.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0] || v.grates[0];
      if (Math.abs(g.x - h.x) > 3) return { keys: toward(h, g.x, 1), why: 'crawl to grate' };
      return { keys: tap(mem, 'use'), why: 'drop out' };
    }
    if (h.state !== 'normal') return { keys: [], why: h.state };
    // ---- lasers just ahead: jump the low beam, crouch under the high one
    const laser = (f.lasers || []).find((q) => !q.off && Math.abs(q.x - h.x) < 22 && Math.sign(q.x - h.x) === h.face);
    if (nxt.down) {
      const ft = f.features.find((q) => (q.t === 'stairsDown' || q.t === 'exit') && f.roomAt(q.x) === cur.room);
      if (!ft) return { keys: [], why: 'no stairs?' };
      if (Math.abs(ft.x - h.x) > 4) return { keys: moveKeys(f, h, ft.x, laser, mem), why: 'to the stairs' };
      // the Street doors with a vehicle still a part short: a hold (Up held 0.3 s), not a tap
      if (ft.t === 'exit' && h.useTarget && h.useTarget.k === 'exit' && h.useTarget.hold) return { keys: ['up'], why: 'hold the Street doors' };
      // the Street doors with a vehicle still a part short take a hold (0.3 s), not a tap
      if (h.useTarget && h.useTarget.hold && h.useTarget.k === 'exit') return { keys: ['use', 'up'], why: 'hold the Street doors (convoy short)' };
      return { keys: tap(mem, 'use'), why: 'take the stairs' };
    }
    if (nxt.vent !== undefined) {
      const v = (f.vents || fd.vents)[nxt.vent];
      const g = v.grates.filter((q) => q.room === cur.room).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      const prop = fd.rooms[cur.room].props.find((p) => p.plat && g.x >= p.x0 - 2 && g.x <= p.x1 + 2);
      const top = prop ? ROOM_H - prop.h : ROOM_H;
      if (h.onGround && Math.abs(h.y - top) < 1 && Math.abs(g.x - h.x) < 6) return { keys: tap(mem, 'use'), why: 'into the vent' };
      if (Math.abs(g.x - h.x) > 3) return { keys: moveKeys(f, h, g.x, laser, mem), why: 'to the grate' };
      if (h.onGround) return { keys: tap(mem, 'jump'), why: 'jump up to the grate' };
      return { keys: [], why: 'rising' };
    }
    if (nxt.room === cur.room) {
      // a split room: the recorded clip for this edge
      const room = fd.rooms[cur.room];
      const left = room.regions[0].id;
      // a lockdown door shut across the room (an alarm): open it from this side
      const q = f.lockdowns.find((l) => !l.panel.off && l.x > room.x0 && l.x < room.x1);
      if (q) {
        if (Math.abs(q.x - h.x) > 14) return { keys: toward(h, q.x), why: 'to the shut lockdown' };
        return { keys: tap(mem, 'use'), why: 'open the lockdown' };
      }
      let edge = cur.reg === left ? 'LR' : 'RL';
      if (room.flip) edge = edge === 'LR' ? 'RL' : 'LR';
      const kind = h.def.noVents ? 'u9' : 'std';
      // only a climb needs the clip; a split by a lockdown door is walked
      const climb = room.props.some((p) => p.solid);
      const sol = climb && clips && clips(room.tpl, edge, kind);
      const c = sol && sol.cases.find((q) => q.w === room.w && !!q.flip === !!room.flip);
      if (c) {
        // the clip was recorded in the same template at the same width and facing,
        // elsewhere: its start, moved to this room
        const sx = room.x0 + (c.start.x - c.x0);
        if (Math.abs(sx - h.x) > 4) return { keys: approach(h, sx, mem), why: 'to the clip start' };
        if (!h.onGround || Math.abs(h.vx) > 1) return { keys: [], why: 'settle at the clip start' };
        return { keys: [], clip: c, why: `clip ${room.tpl} ${edge}` };
      }
      // no clip at this width: walk and jump when blocked
      const tx = cur.reg === left ? room.x1 - 10 : room.x0 + 10;
      return { keys: moveKeys(f, h, tx, laser, mem), why: climb ? 'split room (no clip)' : 'across the split room' };
    }
    // ---- next room: through the door between
    const d = f.doorBetween(cur.room, nxt.room);
    const dir = nxt.room > cur.room ? 1 : -1;
    if (d) {
      const ad = Math.abs(d.x - h.x);
      if (d.state === 'closed' && d.kind === 'lockdown' && ad < 40 && fd.rooms[cur.room].door !== 'lockdown') {
        // a trap room's door from outside: its wall switch, on this side
        const sw = f.traps.find((t) => t.door === d.id && Math.sign(t.x - d.x) === -dir);
        if (sw && Math.abs(sw.x - h.x) > 2) return { keys: toward(h, sw.x, 1), why: 'to the wall switch' };
        if (sw) return { keys: tap(mem, 'use'), why: 'wall switch' };
      }
      if (d.state === 'closed' && ad < 15 && !d.sealed) {
        if (h.face !== dir) return { keys: [dir > 0 ? 'right' : 'left'], why: 'face the door' };
        if (d.kind === 'door') return { keys: tap(mem, 'kick'), why: 'kick the door' };

        return { keys: tap(mem, 'use'), why: 'open ' + d.kind };
      }
      if (d.sealed) return { keys: [], why: 'sealed: hold out' };
      // a lockdown shut on the way
      const q = f.lockdowns.find((l) => !l.panel.off && Math.abs(l.x - h.x) < 18);
      if (q) return { keys: tap(mem, 'use'), why: 'open the lockdown' };
      return { keys: moveKeys(f, h, d.x + dir * 16, laser, mem), why: 'to the next room' };
    }
    return { keys: toward(h, dir > 0 ? 1440 : 0), why: 'onward' };
  }

  function moveKeys(f, h, x, laser, mem) {
    const keys = toward(h, x);
    // an acid puddle just ahead: wait for it to fade (4 s); standing in one: go on
    const dir = x > h.x ? 1 : -1;
    if (!(f.acid || []).some((a) => Math.abs(a.x - h.x) < 19) && (f.acid || []).some((a) => Math.sign(a.x - h.x) === dir && Math.abs(a.x - h.x) < 30)) return [];
    // a turret about to fire on a moving hero: stand still a beat and it loses the lock
    if ((f.turrets || []).some((t) => t.on && t.target === h && t.lock < 0.2)) return [];
    if (laser && laser.beam === 'low' && Math.abs(laser.x - h.x) < 16) keys.push(...tap(mem, 'jump'));
    if (laser && laser.beam === 'high') keys.push('down');
    // stuck against something: hop
    if (h.hitWall && h.onGround) keys.push(...tap(mem, 'jump'));
    return keys;
  }

  G.__routeBrain = brain;
})(typeof window !== 'undefined' ? window : globalThis);
