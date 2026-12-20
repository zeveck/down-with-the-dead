// tower.js: the live tower: generated floors + the changes since (deltas),
// the crew, the black box's map memory, rescues, drift-ins, stats. DOM-free;
// serialise() gives the save schema's `tower` object (GAME_DESIGN.md, Tech plan).
import { generateTower, zoneOf, KIND_TABLE } from './towergen.js';
import { emptyDelta, hooks, riseSpot } from './floor.js';
import { STARTING_CREW, newCrewMember, HEROES, SECRET, liveTowers } from './crew.js';
import { mapClear, ensure, toBits, bits } from './blackbox.js';
import { Rng, hash } from './rng.js';
import { identityFor, makeNewcomer, migrateCrew } from './newcomers.js';
import { newKindsFor } from './mobs.js';
import { LEGACY, ARSENAL } from './arsenal.js';
import { rules, respawnsActive, refillPlan, restockList, floorExempt, bankRound, respawn } from './respawn.js';
import { newConvoy, restoreConvoy, noteArrival, dropSpot, stow, learn, carriedBy, genParts, whereIs, levelOf, moved, tipsOnMap } from './convoy.js';

export class Tower {
  // mobs: 1 = the new zombies (every new tower); a save without it is mobs 0 and keeps the old mix
  // parts: 1 = the getaway's vehicle parts and reception radios (every new tower); a save without it has none
  constructor({ seed, height, firstTower, templates, handFloors, crew = null, mobs = 1, drops = 1, parts = 1, arms = 1 }) {
    this.seed = seed >>> 0; this.height = height; this.firstTower = !!firstTower;
    this.mobs = mobs ? 1 : 0;
    this.drops = drops ? 1 : 0;  // 1: the bosses' drops differ (a save without it keeps its old drops)
    this.parts = parts ? 1 : 0;
    this.arms = arms ? 1 : 0;    // 1: no found weapon twice on a floor (issue #21; a save without it keeps the weapons it has)
    this.gen = generateTower({ seed: this.seed, height, templates, handFloors, firstTower: this.firstTower, mobs: this.mobs, drops: this.drops, parts: this.parts, arms: this.arms });
    this.convoy = newConvoy();     // the getaway: banked parts, what the box knows of each, used radios, Kilowatt's lines (convoy.js)
    noteArrival(this, { kind: 'new' });
    this.lifeNo = 0;
    this.deepest = 0;
    this.landingsPowered = [];
    this.stats = { kills: 0, banked: 0, timeMs: 0, rescues: 0 };
    this.crew = [];
    for (const h of crew || STARTING_CREW) this.addCrew(h, 'ready');
    this.out = null;              // { crewId, floor, supplies }
    this.floors = {};             // n -> delta (save schema floor record)
    this.map = {};                // n -> { seen:Set, known, peek, intel, heard, scanned } (runtime view)
    this.streetAttempts = 0;
    this.won = false; this.fallen = false;
    this.lastSummary = null;
    this.visits = {};
    this.found = { nick: false, unit9: false, vesper: false };   // secret heroes met in this tower
    this.foundNow = null;
    this.liveFloor = null;
    this.spare = null;            // { life, floor }: the last death's floor, never refilled for that next life
    this.rodeUp = null;           // { life, crewId, reached, start, drifted }: a survivor back on the roof alive
    hooks.tower = this;
    liveTowers.clear(); liveTowers.add(this);
  }
  get H() { return this.height; }
  fd(n) { return this.gen.floors[n]; }
  zone(n) { return zoneOf(n, this.height); }
  delta(n) { return (this.floors[n] ||= emptyDelta()); }
  mapOf(n) {
    if (!this.map[n]) {
      const d = this.delta(n);
      this.map[n] = ensure({ seen: new Set(d.seen), heard: d.heard, scanned: false, newThisLife: this.newRooms || new Set() }, d);
    }
    this.map[n].newThisLife = this.newRooms || this.map[n].newThisLife;
    return this.map[n];
  }
  seenAny(n) { return !!this.map[n] && this.map[n].seen.size > 0; }
  crewById(id) { return this.crew.find((c) => c.id === id); }
  ready() { return this.crew.filter((c) => c.status === 'ready'); }
  alive() { return this.crew.filter((c) => c.status !== 'dead'); }
  nextUp() { return this.ready()[0] || null; }
  deepestLanding() { return this.landingsPowered.length ? Math.max(...this.landingsPowered) : 0; }

  // A hero type joins: the hero themselves the first time they're in this
  // tower's crew, else a newcomer who fights like them (newcomers.js), their
  // name, voice and look from `key` (the rescue's id, or the entry's) and the seed.
  addCrew(heroId, status = 'ready', key = null) {
    const c = newCrewMember(heroId, this.crew.length + 1);
    c.id = `c${this.crew.length + 1}`;
    makeNewcomer(c, identityFor(this, heroId, key ?? c.id));
    c.status = status;
    if (this.parts) c.parts = [];  // vehicle parts carried (ids)
    this.crew.push(c);
    return c;
  }

  // A rescued survivor (or a woken secret hero) joins the crew for this tower.
  rescue(heroId, floor, spotId) {
    const c = this.addCrew(heroId, 'ready', spotId);
    c.rescuedOn = floor;
    // the Workshop's extra heart reaches rescued survivors too
    const kit = this.liveFloor?.ctx?.kit;
    if (kit && kit.heart) { c.maxHearts = (HEROES[heroId].hearts + 1) * 2; c.hearts = c.maxHearts; }
    this.stats.rescues = (this.stats.rescues || 0) + 1;
    if (SECRET.includes(heroId)) {
      const isNew = !this.found[heroId];
      this.found[heroId] = true;
      this.foundNow = { ...(this.foundNow || {}), [heroId]: true };
      if (isNew && typeof window !== 'undefined' && window.__app?.found) { try { window.__app.found(heroId); } catch (e) { /* m4 hook */ } }
    }
    return c;
  }

  // A survivor sets out. A survivor who rode back up alive keeps their life.
  sendOut(crewId) {
    const c = this.crewById(crewId);
    if (!c.aliveOnRoof) this.lifeNo++;
    // the same life going back down: the floors it already walked stay walked (no second refill, no second drift-ins)
    const same = c.aliveOnRoof && this.rodeUp && this.rodeUp.life === this.lifeNo && this.rodeUp.crewId === crewId ? this.rodeUp : null;
    c.aliveOnRoof = false;
    c.status = 'out';
    this.out = { crewId, floor: 0, supplies: 0, drifted: same ? !!same.drifted : false, reached: same ? same.reached.slice() : [] };
    if (same && same.start != null) this.out.start = same.start;
    this.rodeUp = null;
    this.newRooms = new Set();
    for (const k of Object.keys(this.map)) this.map[k].newThisLife = this.newRooms;
    this.lifeStart = { deaths: 0 };
    return c;
  }

  reachFloor(n) {
    const o = this.out;
    o.reached ||= [];
    const firstHere = !o.reached.includes(n);
    if (firstHere) { if (!o.reached.length) o.start = n; o.reached.push(n); }
    // Respawns on: re-walked floors refill as each is first reached this life.
    // Not yet (a slot's first tower before landing 5): the old drift-in trickle.
    // Off: re-walked floors stay as they were left (no drift-ins either).
    if (respawnsActive(this)) { if (firstHere) this.respawnFloor(n); }
    else if (rules.on && !o.drifted) { o.drifted = true; this.driftIns(n); }
    o.floor = n;
    if (n > this.deepest) {
      const first = this.deepest === 0 && n === 1;
      this.deepest = n;
      if (!first) { this.out.supplies += 5; return 5; }
    }
    return 0;
  }

  // Each time a survivor sets out, up to 3 zombies of the zone's kinds wander
  // into cleared floors between where they start and the deepest floor
  // reached (one per floor, nearest first). From the life stream: seeded.
  driftIns(start) {
    // once a life: riding up alive and back down brings no second trickle
    const tag = `drift-${this.lifeNo}-`;
    if (Object.values(this.floors).some((d) => (d.drift || []).some((q) => q.id.startsWith(tag)))) return 0;
    const rng = new Rng(hash(this.seed, 'drift', this.lifeNo));
    let n = 0;
    for (let f = start; f <= this.deepest && n < 3; f++) {
      const fd = this.fd(f);
      if (!fd || fd.landing || fd.hand || !mapClear(this, f)) continue;
      const rooms = fd.rooms.filter((r) => !r.safe && !r.door && !r.setPiece && r.tpl !== 'boss-arena' && !r.features.some((q) => q.t === 'stairsUp'));
      if (!rooms.length) continue;
      const r = rng.pick(rooms);
      const kinds = KIND_TABLE[fd.zone].filter((e) => e[0] !== 'crawler');
      const type = rng.weighted(kinds, (e) => e[1])[0];
      const d = this.delta(f);
      const q = { id: `drift-${this.lifeNo}-${f}`, type, roomId: r.i, x: Math.round(rng.range(r.x0 + 20, r.x1 - 20)), dead: false, seen: false, src: 'drift', face: rng.chance(0.5) ? 1 : -1 };
      // the new kinds drift in too (Tall and up), on their own stream so the rolls above never shift
      if (this.mobs && this.height >= 50) {
        const r2 = new Rng(hash(this.seed, 'drift2', this.lifeNo, f));
        const nk = newKindsFor(fd.zone).filter((e) => e[0] !== 'mascot' || r.w >= 128);
        if (nk.length && r2.chance(0.3)) q.type = r2.weighted(nk, (e) => e[1])[0];
      }
      d.drift.push(q);
      n++;
    }
    return n;
  }

  // A re-walked floor repopulates (GAME_DESIGN.md "The way back"): rooms seen
  // and left empty refill on their own stream, ordinary doors close again,
  // taken crates restock by the Restock toggle. The record replaces the last
  // life's; the toggle values used are stored in it.
  respawnFloor(n) {
    const o = this.out, fd = this.fd(n);
    if (!fd || n > this.deepest || n < (o.start ?? 1)) return null;
    if (n === this.deepest && rules.keepDeep) return null;       // the deepest floor sticks
    if (this.spare && this.spare.life === this.lifeNo && this.spare.floor === n) return null; // the last death's floor
    if (floorExempt(fd, this.height)) return null;
    const d = this.delta(n), m = this.mapOf(n);
    // never twice in one life: a survivor who rode up alive and came back down finds it as they left it
    if (d.respawn && d.respawn.life === this.lifeNo) return null;
    const plan = refillPlan(fd, d, m.seen, this.height);
    const restocked = restockList(fd, d, rules.restock);
    if (!plan.length && !restocked.length) return null;
    // ordinary doors close again (kicked stay off; locked, lockdown and vault keep their state)
    if (plan.length) for (const dr of fd.doors) if (dr.kind === 'door' && d.doors[dr.id] === 'open') delete d.doors[dr.id];
    d.respawn = { life: this.lifeNo, on: true, restock: rules.restock, keepDeep: !!rules.keepDeep, rooms: plan, dead: [], woken: [], moved: {}, calm: [], taken: [], restocked, swept: [], heard: {}, lit: [] };
    // what was heard through those rooms' doors is old news now
    const refilled = new Set(plan.map((p) => p[0]));
    for (const dr of fd.doors) if (dr.rooms.some((i) => refilled.has(i))) { delete m.heard[dr.id]; if (d.heard) delete d.heard[dr.id]; }
    return d.respawn;
  }
  // The respawned crowd on floor n (regenerated from its record; cached).
  crowdOf(n) {
    const rs = this.floors[n] && this.floors[n].respawn;
    if (!rs || !rs.on || !rs.rooms || !rs.rooms.length) return [];
    const key = `${rs.life}:${JSON.stringify(rs.rooms)}`;
    this._crowd ||= {};
    const c = this._crowd[n];
    if (c && c.key === key) return c.list;
    const list = respawn(this.fd(n), { seed: this.seed, H: this.height, life: rs.life, plan: rs.rooms, mobs: this.mobs });
    this._crowd[n] = { key, list };
    return list;
  }

  bank() {
    if (!this.out) return 0;
    const s = bankRound(this.out.supplies);
    this.stats.banked += s;
    this.out.supplies = 0;
    return s;
  }

  // Death: the box sends the map, carried supplies bank, the body rises
  // carrying their keys and found weapon. UNIT-9 doesn't rise (its wreck
  // drops them); nor does an Overload (they drop at the spot).
  death({ floor, roomId, x, killer, overload }) {
    const c = this.crewById(this.out.crewId);
    if (!killer || /^debug$/i.test(killer)) killer = 'Bad luck';
    const banked = this.bank();
    c.status = 'dead'; c.hearts = 0;
    const d = this.delta(floor);
    d.deaths.push({ crewId: c.id, roomId, x: Math.round(x), killer });
    const parts = carriedBy(c).slice();
    const drops = [...c.keys.map((k) => ({ kind: 'key', type: k })), ...(c.grenades > 0 ? [{ kind: 'grenade', n: c.grenades }] : []), ...(c.heavy && c.heavy.ammo > 0 ? [{ kind: 'heavy', type: c.heavy.type, ammo: c.heavy.ammo }] : []), ...parts.map((id) => ({ kind: 'part', id }))];
    const wreck = overload || HEROES[c.hero].robot;
    // the body rises clear of the stairs, lifts and grates (never on the next one's way in)
    let rise = riseSpot(this.fd(floor), roomId, x);
    // a body that falls in a boss arena rises outside its nearest door
    const fdx = this.fd(floor), ar = fdx.boss && fdx.boss.room;
    if (fdx.boss && rise.roomId === ar) {
      const R = fdx.rooms[ar], side = x - R.x0 < R.x1 - x ? -1 : 1;
      for (const nb of side < 0 ? [ar - 1, ar + 1] : [ar + 1, ar - 1]) {
        if (!fdx.rooms[nb]) continue;
        const sp = riseSpot(fdx, nb, nb < ar ? R.x0 - 20 : R.x1 + 20);
        if (sp.roomId !== ar) { rise = sp; break; }
      }
    }
    if (!wreck) d.risen.push({ id: `risen-${c.id}`, crewId: c.id, hero: c.hero, name: c.name, ...(c.look ? { look: c.look } : {}), roomId: rise.roomId, x: Math.round(rise.x), keys: c.keys.slice(), ...(c.grenades > 0 ? { grenades: c.grenades } : {}), heavy: c.heavy && c.heavy.ammo > 0 ? { ...c.heavy } : null, ...(parts.length ? { parts } : {}), dead: false, seen: false });
    else {
      // a wreck's or an Overload's drops: the one rule for every death drop (convoy.dropSpot)
      const at = dropSpot(fdx, roomId, x);
      drops.forEach((q, k) => d.items.push({ id: `${floor}-drop-${c.id}-${k}`, ...q, roomId: at.roomId, x: at.x }));
    }
    // a part moved by a death (on a body, dropped): the black box saw it
    moved(this);
    for (const id of parts) learn(this, id, 3);
    c.keys = []; c.heavy = null; if (c.parts) c.parts = []; if (c.grenades) c.grenades = 0;
    if (floor === this.height) this.streetAttempts++;
    this.spare = { life: this.lifeNo + 1, floor }; // the next life finds this floor as it was left
    const rooms = this.newRooms ? this.newRooms.size : 0;
    this.lastSummary = { crewId: c.id, name: c.name, hero: c.hero, look: c.look || 0, rooms, floor, killer, banked, overload: !!overload, wreck: !!HEROES[c.hero].robot, newRooms: [...(this.newRooms || [])] };
    this.out = null;
    noteArrival(this, { kind: 'death', crewId: c.id });
    if (!this.alive().length) this.fallen = true;
    return this.lastSummary;
  }

  // Back on the roof alive (stairs up from floor 1, or the landing elevator):
  // not a death, not a new life; hearts, keys, heavy weapon and charges stay.
  backOnRoof() {
    const c = this.crewById(this.out.crewId);
    c.status = 'ready'; c.aliveOnRoof = true;
    this.rodeUp = { life: this.lifeNo, crewId: c.id, reached: (this.out.reached || []).slice(), start: this.out.start ?? null, drifted: !!this.out.drifted };
    // the ride up stows carried parts too (a finished vehicle's pay banks with the rest)
    const sent = stow(this, c);
    noteArrival(this, { kind: 'alive', crewId: c.id, stowed: sent.stowed, ready: sent.ready });
    const banked = this.bank();
    this.lastSummary = { crewId: c.id, name: c.name, hero: c.hero, look: c.look || 0, rooms: this.newRooms ? this.newRooms.size : 0, floor: this.out.floor, alive: true, banked, newRooms: [...(this.newRooms || [])] };
    this.out = null;
    // they go first again
    this.crew = [c, ...this.crew.filter((q) => q !== c)];
    return this.lastSummary;
  }

  powerLanding(n) {
    if (!this.landingsPowered.includes(n)) this.landingsPowered.push(n);
    return this.bank();
  }

  // The getaway on the map: the parts the box places on floor n (level 2: its
  // room; 3: its spot, or where a death left it), and how many it only knows
  // to be somewhere on the floor (level 1: a spanner by the floor number).
  partsOnMap(n) {
    const out = [];
    for (const p of genParts(this)) {
      const w = whereIs(this, p.id), lv = levelOf(this, p.id);
      if (w.n !== n || lv < 2) continue;
      out.push({ id: p.id, type: p.type, at: w.at, room: w.room, x: w.x, level: w.at === 'spot' ? lv : 3 });
    }
    return out;
  }
  tipsOnMap(n) { return tipsOnMap(this, n); } // a reception radio's other tips (issue #22)
  partsHinted(n) { return genParts(this).filter((p) => { const w = whereIs(this, p.id); return w.at === 'spot' && w.n === n && levelOf(this, p.id) === 1; }).length; }

  // ------------------------------------------------------------ saving
  serialise() {
    this.syncSeen();
    const floors = {};
    for (const [n, d] of Object.entries(this.floors)) {
      const m = this.map[n];
      const seen = m ? [...m.seen] : d.seen;
      floors[n] = {
        ...d, seen: seen.reduce((a, i) => a | (1 << i), 0), heard: m ? m.heard : d.heard,
        known: m && m.known ? toBits(m.known) : toBits(new Set(bits(d.known))), peek: m && m.peek ? toBits(m.peek) : toBits(new Set(bits(d.peek))),
        intel: m && m.intel ? { ...m.intel } : d.intel || null,
      };
    }
    return {
      seed: this.seed, height: this.height, firstTower: this.firstTower, mobs: this.mobs, drops: this.drops, parts: this.parts, arms: this.arms, lifeNo: this.lifeNo, deepest: this.deepest,
      landingsPowered: this.landingsPowered.slice(), stats: { ...this.stats },
      crew: this.crew.map((c) => ({ ...c, keys: c.keys.slice(), heavy: c.heavy ? { ...c.heavy } : null, ...(c.parts ? { parts: c.parts.slice() } : {}) })), out: this.out ? { ...this.out } : null,
      floors, streetAttempts: this.streetAttempts, found: { ...this.found }, spare: this.spare ? { ...this.spare } : null, rodeUp: this.rodeUp ? { ...this.rodeUp, reached: this.rodeUp.reached.slice() } : null, respawnV: 1, genV: 2, // genV 2: the rooms after the uv-lab's removal (issue #19)
      lastSummary: this.lastSummary ? { ...this.lastSummary, newRooms: [] } : null, // the Roof radio's last report
      convoy: restoreConvoy(this.convoy), // a copy
    };
  }
  static restore(s, templates, handFloors) {
    const t = new Tower({ seed: s.seed, height: s.height, firstTower: s.firstTower, templates, handFloors, mobs: s.mobs ? 1 : 0, drops: s.drops ? 1 : 0, parts: s.parts ? 1 : 0, arms: s.arms ? 1 : 0 });
    t.convoy = restoreConvoy(s.convoy); // a save from before the getaway: none (and no parts flag, so no parts)
    Object.assign(t, { lifeNo: s.lifeNo, deepest: s.deepest, landingsPowered: s.landingsPowered, stats: s.stats, crew: s.crew, out: s.out, streetAttempts: s.streetAttempts || 0, found: { ...t.found, ...(s.found || {}) }, lastSummary: s.lastSummary || null });
    for (const c of t.crew) { c.keys ||= []; if (t.parts) c.parts ||= []; if (c.heavy && typeof c.heavy === 'string') c.heavy = { type: c.heavy, ammo: 1 }; if (c.heavy && LEGACY[c.heavy.type]) c.heavy = { type: LEGACY[c.heavy.type], ammo: ARSENAL[LEGACY[c.heavy.type]].ammo }; } // issue #6: a leaf blower is a nail gun now (full)
    // a save written mid-death by an older build: the survivor out goes on with half a heart, not none
    const o = t.out && t.crew.find((c) => c.id === t.out.crewId);
    if (o && !(o.hearts > 0)) o.hearts = 1;
    t.spare = s.spare || null;
    t.rodeUp = s.rodeUp || null;
    // an older save with a survivor back on the roof alive: that life has walked every floor down to the deepest
    const up = !t.rodeUp && !t.out && t.crew.find((c) => c.aliveOnRoof && c.status === 'ready');
    if (up) { t.rodeUp = { life: t.lifeNo, crewId: up.id, reached: [], start: 1, drifted: true }; for (let f = 1; f <= t.deepest; f++) t.rodeUp.reached.push(f); }
    // a save from before respawns with a survivor out: the floors from the
    // start to where they are count as done for this life (nothing refills under them)
    if (t.out && !Array.isArray(t.out.reached)) { const top = Math.max(1, t.out.floor || 1); t.out.reached = []; for (let f = 1; f <= top; f++) t.out.reached.push(f); t.out.start = 1; }
    for (const [n, d] of Object.entries(s.floors)) {
      const seen = [];
      for (let i = 0; i < 16; i++) if (d.seen & (1 << i)) seen.push(i);
      t.floors[n] = { ...emptyDelta(), ...d, seen, known: bits(d.known), peek: bits(d.peek) };
      // issue #6: a replaced weapon lying on a floor or carried by a risen body is the new one
      for (const q of t.floors[n].items || []) if (q.kind === 'heavy' && LEGACY[q.type]) { q.type = LEGACY[q.type]; q.ammo = ARSENAL[q.type].ammo; }
      for (const r of t.floors[n].risen || []) if (r.heavy && LEGACY[r.heavy.type]) r.heavy = { type: LEGACY[r.heavy.type], ammo: ARSENAL[LEGACY[r.heavy.type]].ammo };
      if (d.respawn) { const r = (t.floors[n].respawn = { ...d.respawn }); for (const [k, v] of Object.entries({ rooms: [], dead: [], woken: [], moved: {}, calm: [], taken: [], restocked: [], swept: [], heard: {}, lit: [] })) if (!(k in r)) r[k] = v; }
    }
    // an older save's duplicates ("Mags II") are newcomers now: their risen bodies and the radio's last report follow
    if (migrateCrew(t)) {
      for (const d of Object.values(t.floors)) for (const r of d.risen || []) { const c = t.crewById(r.crewId); if (c && c.persona) { r.name = c.name; r.look = c.look; } }
      const ls = t.lastSummary, c = ls && t.crewById(ls.crewId);
      if (c && c.persona) { ls.name = c.name; ls.look = c.look; }
    }
    // A tower in progress from before a generation change (no genV: the uv-lab removal, issue #19) may have
    // different rooms now: a risen body or a dropped item lies in the room its x is in, never in a hidden room
    // (else on the nearest open room's floor, the drop rule), and a part the box "knew" in a room nobody has
    // seen on the new floor is known only to be on that floor again (light-touch, review round 2)
    if (!s.genV) for (const [n, d] of Object.entries(t.floors)) {
      const fd = t.fd(+n); if (!fd) continue;
      const fix = (q) => {
        if (q.x == null) return;
        let ri = fd.rooms.findIndex((r) => q.x >= r.x0 && q.x < r.x1);
        if (ri < 0 || fd.rooms[ri].hidden) {
          const open = fd.rooms.filter((r) => !r.hidden && !r.door);
          if (!open.length) return;
          const near = open.reduce((a, r) => (Math.abs((r.x0 + r.x1) / 2 - q.x) < Math.abs((a.x0 + a.x1) / 2 - q.x) ? r : a));
          const sp = dropSpot(fd, near.i, Math.max(near.x0, Math.min(near.x1 - 1, q.x))); ri = sp.roomId; q.x = sp.x;
        }
        q.roomId = ri;
      };
      for (const r of d.risen || []) fix(r);
      for (const q of d.items || []) fix(q);
    }
    if (!s.genV && t.parts) {
      const k = t.convoy.known || {};
      for (const p of genParts(t)) { const w = whereIs(t, p.id); if (w && w.at === 'spot' && (k[p.id] || 0) >= 2 && !(t.map[w.n] ? t.map[w.n].seen : new Set(t.floors[w.n]?.seen || [])).has(w.room)) k[p.id] = 1; }
    }
    moved(t);
    return t;
  }
  // Keep the deltas' `seen` arrays in step with the live map.
  syncSeen() {
    for (const [n, m] of Object.entries(this.map)) {
      const d = this.delta(n);
      d.seen = [...m.seen];
      if (m.known) d.known = [...m.known];
      if (m.peek) d.peek = [...m.peek];
      if (m.intel) d.intel = { ...m.intel };
    }
  }
}

export { HEROES };
