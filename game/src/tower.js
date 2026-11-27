// tower.js: the live tower: generated floors + the changes since (deltas),
// the crew, the black box's map memory, stats. DOM-free; serialise() gives
// the save schema's `tower` object (GAME_DESIGN.md, Tech plan).
import { generateTower, zoneOf } from './towergen.js';
import { emptyDelta } from './floor.js';
import { STARTING_CREW, newCrewMember, HEROES } from './crew.js';

export class Tower {
  constructor({ seed, height, firstTower, templates, handFloors }) {
    this.seed = seed >>> 0; this.height = height; this.firstTower = !!firstTower;
    this.gen = generateTower({ seed: this.seed, height, templates, handFloors, firstTower: this.firstTower });
    this.lifeNo = 0;
    this.deepest = 0;
    this.landingsPowered = [];
    this.stats = { kills: 0, banked: 0, timeMs: 0, rescues: 0 };
    this.crew = STARTING_CREW.map((h, i) => newCrewMember(h, i + 1));
    this.out = null;              // { crewId, floor, supplies }
    this.floors = {};             // n -> delta (save schema floor record)
    this.map = {};                // n -> { seen:Set, heard, scanned } (runtime view of the deltas)
    this.streetAttempts = 0;
    this.won = false; this.fallen = false;
    this.lastSummary = null;
    this.visits = {};
  }
  get H() { return this.height; }
  fd(n) { return this.gen.floors[n]; }
  zone(n) { return zoneOf(n, this.height); }
  delta(n) { return (this.floors[n] ||= emptyDelta()); }
  mapOf(n) {
    if (!this.map[n]) {
      const d = this.delta(n);
      this.map[n] = { seen: new Set(d.seen), heard: d.heard, scanned: false, newThisLife: this.newRooms || new Set() };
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

  // A survivor sets out. A survivor who rode back up alive keeps their life.
  sendOut(crewId) {
    const c = this.crewById(crewId);
    if (!c.aliveOnRoof) this.lifeNo++;
    c.aliveOnRoof = false;
    c.status = 'out';
    this.out = { crewId, floor: 0, supplies: 0 };
    this.newRooms = new Set();
    for (const k of Object.keys(this.map)) this.map[k].newThisLife = this.newRooms;
    this.lifeStart = { deaths: 0 };
    return c;
  }

  reachFloor(n) {
    this.out.floor = n;
    if (n > this.deepest) {
      const first = this.deepest === 0 && n === 1;
      this.deepest = n;
      if (!first) { this.out.supplies += 5; return 5; }
    }
    return 0;
  }

  bank() {
    if (!this.out) return 0;
    const s = this.out.supplies;
    this.stats.banked += s;
    this.out.supplies = 0;
    return s;
  }

  // Death: the box sends the map, carried supplies bank, the body rises.
  death({ floor, roomId, x, killer, overload }) {
    const c = this.crewById(this.out.crewId);
    const banked = this.bank();
    c.status = 'dead'; c.hearts = 0;
    const d = this.delta(floor);
    d.deaths.push({ crewId: c.id, roomId, x: Math.round(x), killer });
    if (!overload) d.risen.push({ id: `risen-${c.id}`, crewId: c.id, hero: c.hero, roomId, x: Math.round(x), keys: c.keys.slice(), heavy: c.heavy, dead: false, seen: false });
    if (floor === this.height) this.streetAttempts++;
    const rooms = this.newRooms ? this.newRooms.size : 0;
    this.lastSummary = { crewId: c.id, name: c.name, hero: c.hero, rooms, floor, killer, banked, overload: !!overload, newRooms: [...(this.newRooms || [])] };
    this.out = null;
    if (!this.alive().length) this.fallen = true;
    return this.lastSummary;
  }

  // Back on the roof alive (stairs up from floor 1, or the landing elevator).
  backOnRoof() {
    const c = this.crewById(this.out.crewId);
    c.status = 'ready'; c.aliveOnRoof = true;
    const banked = this.bank();
    this.lastSummary = { crewId: c.id, name: c.name, hero: c.hero, rooms: this.newRooms ? this.newRooms.size : 0, floor: this.out.floor, alive: true, banked, newRooms: [...(this.newRooms || [])] };
    this.out = null;
    // they go first again
    this.crew = [c, ...this.crew.filter((q) => q !== c)];
    return this.lastSummary;
  }

  powerLanding(n) {
    if (!this.landingsPowered.includes(n)) this.landingsPowered.push(n);
    return this.bank();
  }

  // ------------------------------------------------------------ saving
  serialise() {
    const floors = {};
    for (const [n, d] of Object.entries(this.floors)) {
      const m = this.map[n];
      const seen = m ? [...m.seen] : d.seen;
      floors[n] = { ...d, seen: seen.reduce((a, i) => a | (1 << i), 0), heard: m ? m.heard : d.heard };
    }
    return {
      seed: this.seed, height: this.height, firstTower: this.firstTower, lifeNo: this.lifeNo, deepest: this.deepest,
      landingsPowered: this.landingsPowered.slice(), stats: { ...this.stats },
      crew: this.crew.map((c) => ({ ...c })), out: this.out ? { ...this.out } : null,
      floors, streetAttempts: this.streetAttempts,
    };
  }
  static restore(s, templates, handFloors) {
    const t = new Tower({ seed: s.seed, height: s.height, firstTower: s.firstTower, templates, handFloors });
    Object.assign(t, { lifeNo: s.lifeNo, deepest: s.deepest, landingsPowered: s.landingsPowered, stats: s.stats, crew: s.crew, out: s.out, streetAttempts: s.streetAttempts || 0 });
    for (const [n, d] of Object.entries(s.floors)) {
      const seen = [];
      for (let i = 0; i < 16; i++) if (d.seen & (1 << i)) seen.push(i);
      t.floors[n] = { ...emptyDelta(), ...d, seen };
    }
    return t;
  }
  // Keep the deltas' `seen` arrays in step with the live map.
  syncSeen() { for (const [n, m] of Object.entries(this.map)) this.delta(n).seen = [...m.seen]; }
}

export { HEROES };
