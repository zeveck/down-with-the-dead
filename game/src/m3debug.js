// m3debug.js: test hooks for the content (milestone 3), on window.__m3.
// None are used by gameplay. They reach the live game through hooks.tower /
// hooks.floor and window.__game / window.__app (main.js).
import { hooks } from './floor.js';
import { progress, HEROES, HEAVY } from './crew.js';
import { ARSENAL } from './arsenal.js';
import { blackbox } from './blackbox.js';

function T() { return hooks.tower; }
function F() { const f = hooks.floor; return f && window.__app?.play?.floor === f ? f : window.__app?.play?.floor || null; }
const crewOut = () => { const t = T(); return t && t.out ? t.crewById(t.out.crewId) : null; };

const api = {
  // where things are in this tower
  find(what) {
    const t = T(); if (!t) return null;
    const P = t.gen.placements;
    if (P[what] !== undefined) return P[what];
    const out = [];
    for (let n = 1; n <= t.height; n++) {
      const fd = t.fd(n);
      if (fd.setPiece === what || fd.specials.includes(what) || fd.rooms.some((r) => r.tpl === what) || (what === 'lasers' && fd.lasers.length) || (what === 'uv' && fd.uvLamps.length) || (what === 'lockdowns' && fd.lockdowns.length) || (what === 'cameras' && fd.cameras.length) || (what === 'blueprints' && fd.blueprints.length) || (what === 'glass' && fd.glass.length) || (what === 'lockers' && fd.lockers.length) || (what === 'turrets' && fd.turrets.length) || (what === 'vents' && fd.vents.length) || (what === 'crawlerVent' && fd.zombies.some((z) => z.vent != null)) || (fd.zombies.some((z) => z.type === what))) out.push(n);
    }
    return out;
  },
  // the room index and x of a template / thing on a floor
  where(n, what) {
    const fd = T().fd(n);
    const r = fd.rooms.find((q) => q.tpl === what);
    if (r) return { room: r.i, x0: r.x0, x1: r.x1, mid: (r.x0 + r.x1) / 2 };
    const list = fd[what];
    return Array.isArray(list) ? list.map((q) => ({ id: q.id, x: q.x ?? q.x0, room: q.room })) : list;
  },
  // go to floor n (via __game.goto) and stand at x
  go(n, x = null, hero = null) {
    if (hero) api.asHero(hero, false);
    const g = window.__game;
    g.goto(n);
    if (x !== null) api.tp(x);
    return api.state();
  },
  tp(x, y = null) { const f = F(); if (!f) return null; const h = f.hero; h.x = x; h.y = y ?? 90; h.vx = 0; h.vy = 0; h.state = 'normal'; h.lastRoom = -1; return { x: h.x, room: f.roomAt(h.x) }; },
  // play the out survivor as another hero (or the next one out)
  asHero(id, reenter = true) {
    const t = T(); if (!t) return null;
    if (!t.out) t.sendOut(t.nextUp().id);
    const c = crewOut();
    c.hero = id; c.name = HEROES[id].name; c.weapon = progress.alt[id] ? 'alt' : 'sig'; c.hearts = progress.maxHearts(id); c.maxHearts = c.hearts; c.charges = HEROES[id].charges || 0; c.patchFloor = null;
    if (reenter && F()) { const f = F(); const x = f.hero.x; window.__game.goto(f.n); api.tp(x); }
    return c;
  },
  alt(hero, on = true) { return progress.useAlternate(hero, on); },
  setAlternate(hero, on = true) { return progress.setAlternate(hero, on); },
  sensor(n) { return blackbox.setLevel(n); },
  overload(n) { return blackbox.setOverload(n); },
  deadMans(on) { progress.deadMansOn = !!on; return on; },
  give(kind, type) {
    const c = crewOut(); if (!c) return null;
    if (kind === 'heavy') { c.heavy = { type, ammo: (ARSENAL[type] || HEAVY[type]).ammo }; c.hand = 'found'; }
    if (kind === 'key') c.keys.push(type);
    if (kind === 'medkit') c.medkit = true;
    if (kind === 'charges') c.charges = type ?? 2;
    return { keys: c.keys, heavy: c.heavy, medkit: c.medkit, charges: c.charges };
  },
  hearts(n) { const c = crewOut(); if (c) c.hearts = n * 2; return c?.hearts / 2; },
  spawn(type = 'shambler', dx = 40, o = {}) {
    const f = F(); if (!f) return null;
    const x = f.hero.x + dx * (o.abs ? 1 : f.hero.face);
    const z = f.makeZombie({ id: o.id || `dbg3-${type}-${Math.round(f.t * 60)}-${f.zombies.length}`, type, x, room: f.roomAt(x), asleep: !!o.asleep, awake: !o.asleep && !o.unaware, face: o.face ?? -f.hero.face, horde: o.horde ?? true, elite: o.elite || null });
    if (o.variant !== undefined) z.variant = o.variant;
    if (o.unaware) z.aware = false;
    f.zombies.push(z);
    return z.id;
  },
  // the new zombies: boss floors, the live boss and arena, a fight's numbers
  bosses() { const t = T(); return t ? t.gen.floors.filter((fd) => fd && fd.boss).map((fd) => ({ floor: fd.n, ...fd.boss })) : []; },
  boss() { const f = F(); if (!f || !f.fd.boss) return null; const z = f.bossZ; return { type: f.fd.boss.type, hp: z ? z.hp : 0, max: z ? z.maxHp : 0, alive: !!z && f.zombies.includes(z), x: z ? Math.round(z.x) : null, arena: f.arena ? { ...f.arena } : null, adds: f.zombies.filter((q) => q.add).length, delta: f.d.boss }; },
  bossHp(hp) { const f = F(); const z = f?.bossZ; if (!z) return null; z.hp = hp; f.saveBoss(); return z.hp; },
  mobs() { const t = T(); return t ? { mobs: t.mobs, height: t.height } : null; },
  clearZombies() { const f = F(); if (f) f.zombies = []; return true; },
  state() {
    const f = F(), t = T(), c = crewOut();
    if (!f) return { tower: !!t };
    return {
      floor: f.n, x: Math.round(f.hero.x), room: f.roomAt(f.hero.x), tpl: f.fd.rooms[f.roomAt(f.hero.x)].tpl, heroState: f.hero.state, hero: c?.hero,
      hearts: c ? c.hearts / 2 : null, hud: f.hudInfo(), use: f.hero.useTarget?.label || null, clear: f.isClear(), sprint: f.hero.sprint,
      siege: f.siege ? { state: f.siege.state, t: +f.siege.t.toFixed(1), wave: f.siege.wave, attempt: f.siege.attempt || f.d.siegeAttempt } : null,
      zombies: f.zombies.map((z) => ({ id: z.id, type: z.type, x: Math.round(z.x), aware: z.aware, asleep: z.asleep, stun: +z.stun.toFixed(2), hp: +z.hp.toFixed(1), vent: z.vent, charge: !!z.charge, shrieked: z.shrieked })),
      lasers: f.lasers.map((l) => ({ x: l.x, beam: l.beam })), lockdowns: f.lockdowns.map((q) => ({ x: q.x, shut: !q.panel.off })),
      uv: f.uvLamps.map((u) => ({ x: u.x, on: u.on })), doors: f.doors.filter((d) => d.kind !== 'door' || d.sealed).map((d) => ({ id: d.id, kind: d.kind, state: d.state, sealed: d.sealed, x: d.x })),
      survivors: f.survivors.map((v) => ({ id: v.id, hero: v.hero, x: v.x, why: v.why })), items: f.items.map((i) => ({ kind: i.kind, type: i.type, x: i.x })),
      bays: f.bays, coffins: f.coffins, tanks: f.tanks.map((q) => ({ x: q.x, burst: q.burst })), holes: f.holes, acid: f.acid.length,
      crew: t.crew.map((q) => ({ id: q.id, hero: q.hero, name: q.name, status: q.status, keys: q.keys, heavy: q.heavy })), found: t.found, rescues: t.stats.rescues,
      sensor: blackbox.level, overloadLevel: blackbox.overload, map: { seen: [...f.map.seen], known: [...(f.map.known || [])], peek: [...(f.map.peek || [])], intel: f.map.intel },
      request: f.request, breachX: f.breachX,
    };
  },
};
if (typeof window !== 'undefined') window.__m3 = api;
export default api;
