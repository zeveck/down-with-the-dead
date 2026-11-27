// tools/route-brain.js: the route bot's decisions, shared by the browser run
// (tools/play-route.js, which turns them into real key presses) and the Node
// dry run (tools/route-dry.mjs). It only reads the live floor.
//
//   __routeBrain(floor, path, mem, clips) -> { keys: [actions held], clip?, why }
//
// path: graph.js route() from the hero to the stairs down, as node ids.
// The rule: follow the route; at a closed door on it, kick it in; stop and
// fire at the nearest awake enemy ahead (crouched for crawlers, jumping a
// brute's charge); kick a sleeper in the way (silent finish); flip a relay
// landing's fuse box on the way past; in a split room, play the recorded
// traversal clip (design/solutions); climb to a grate by jumping straight up
// from under it and pressing Use; take the stairs with Use.
(function (G) {
  const ROOM_H = 90;
  const regionAt = (room, x) => { for (const g of room.regions) if (x >= g.x0 && x < g.x1) return g.id; return x < room.x0 ? room.regions[0].id : room.regions[room.regions.length - 1].id; };
  const parse = (n) => { const m = /^r(\d+):(\w+)$/.exec(n); return m ? { room: +m[1], reg: m[2] } : n[0] === 'v' ? { vent: +n.slice(1) } : { down: true }; };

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
    return (f.drums || []).find((d) => d.state === 'ok' && Math.abs(d.x - h.x) < 76 && (Math.sign(d.x - h.x) === dir || Math.abs(d.x - h.x) < 12));
  }
  function threat(f) {
    const h = f.hero, inVent = h.state === 'vent';
    let best = null;
    for (const z of f.zombies) {
      if (inVent ? z.vent !== h.ventIdx : z.vent !== null) continue;
      if (z.asleep) continue;
      const dx = z.x - h.x, ad = Math.abs(dx);
      if (ad > 150) continue;
      if (!inVent && !f.clearBetween(h.x, z.x)) continue;
      if (!inVent && blocked(f, h.x, z.x, h.y - 17)) continue; // a rack or wall in the way: shots can't reach
      if (!best || ad < best.ad) best = { z, dx, ad };
    }
    return best;
  }

  function brain(f, path, mem, clips) {
    const h = f.hero;
    if (h.dead) return { keys: [], why: 'dead' };
    mem.t = f.t;
    // a clip in progress belongs to the caller; nothing to decide
    // ---- fight first
    const th = threat(f);
    if (th && h.state !== 'creak' && (h.onGround || h.state === 'vent' || th.ad < 40)) {
      const { z, dx, ad } = th;
      const keys = [];
      const dir = Math.sign(dx) || h.face;
      if (dir !== h.face) keys.push(dir > 0 ? 'right' : 'left');
      if (z.type === 'brute' && z.charge && ad < 70 && Math.sign(-dx) === Math.sign(z.vx || -dx)) return { keys: [...keys, ...tap(mem, 'jump')], why: 'jump the brute' };
      if (ad < 16 && z.stun <= 0 && h.state !== 'vent') return { keys: [...keys, ...tap(mem, 'kick')], why: 'shove ' + z.type };
      if (z.type === 'crawler' && h.state !== 'vent') keys.push('down');
      const drum = h.state !== 'vent' && drumNear(f, dir);
      if (drum && Math.abs(drum.x - h.x) < Math.abs(dx) + 8) {
        // a drum in the line of fire, close by: back off before shooting
        return { keys: [dir > 0 ? 'left' : 'right'], why: 'back away from the drum' };
      }
      keys.push('fire');
      return { keys, why: 'fire at ' + z.type };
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
      if (fuse && f.clearBetween(h.x, fuse.x)) {
        if (Math.abs(fuse.x - h.x) > 4) return { keys: toward(h, fuse.x), why: 'to the fuse box' };
        return { keys: tap(mem, 'use'), why: 'flip the fuse' };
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
      const v = fd.vents[h.ventIdx];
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
      return { keys: tap(mem, 'use'), why: 'take the stairs' };
    }
    if (nxt.vent !== undefined) {
      const v = fd.vents[nxt.vent];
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
      let edge = cur.reg === left ? 'LR' : 'RL';
      if (room.flip) edge = edge === 'LR' ? 'RL' : 'LR';
      const kind = h.def.noVents ? 'u9' : 'std';
      const sol = clips && clips(room.tpl, edge, kind);
      const c = sol && sol.cases.find((q) => q.w === room.w && !!q.flip === !!room.flip);
      if (c) {
        if (Math.abs(c.start.x - h.x) > 1.5 || !h.onGround || Math.abs(h.vx) > 1) return { keys: Math.abs(c.start.x - h.x) > 1.5 ? toward(h, c.start.x, 1) : [], why: 'to the clip start' };
        return { keys: [], clip: c, why: `clip ${room.tpl} ${edge}` };
      }
      // no clip at this width: walk and jump when blocked
      const tx = edge === (room.flip ? 'RL' : 'LR') ? room.x1 - 10 : room.x0 + 10;
      return { keys: [...toward(h, tx), ...(h.hitWall ? tap(mem, 'jump') : [])], why: 'split room (no clip)' };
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
    if (laser && laser.beam === 'low' && Math.abs(laser.x - h.x) < 16) keys.push(...tap(mem, 'jump'));
    if (laser && laser.beam === 'high') keys.push('down');
    // stuck against something: hop
    if (h.hitWall && h.onGround) keys.push(...tap(mem, 'jump'));
    return keys;
  }

  G.__routeBrain = brain;
})(typeof window !== 'undefined' ? window : globalThis);
