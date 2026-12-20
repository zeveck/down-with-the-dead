// convoy.js: the getaway (issue #2). Kilowatt's convoy: the vehicles and
// their parts per tower height, where a tower puts the parts and the reception
// radios, where each part is now, what the black box knows of it (levels 0-3),
// stowing, the tally (seats + crew alive), Kilowatt's line picker and the caption
// pager. DOM-free (the placement runs inside towergen in Node too).
//
// Placement uses streams of its own, after rooms, the Arsenal and the zombies:
//   a part's floor and spot    hash(seed, 'parts', j)
//   a reception radio's        hash(seed, 'parts', 'radio', j)
// Its output lives at tower level (gen.parts, gen.radios), never in a floor's
// data, so both fingerprint baselines stay as they were and a tower saved
// before this change (no `parts` flag) rebuilds exactly as it was, with none.
import { Rng, hash } from './rng.js';
import { buildGraph, regionAt } from './graph.js';
import { spotIn, weaponReach, ARSENAL } from './arsenal.js';
import { blackbox } from './blackbox.js';

// ---------------------------------------------------------------- tables
export const VEHICLES = {
  amb: { id: 'amb', name: 'Ambulance', lower: 'ambulance', short: 'AMB', tag: 'Ambulance', seats: 6, line: 'ready-amb', sfx: 'convoy-engine-amb', colour: '#f4efe6', art: 'getaway/vehicle-ambulance', own: 'convoy-siren-whoop' },
  van: { id: 'van', name: 'Ice-cream van', lower: 'ice-cream van', short: 'VAN', tag: 'Van', seats: 10, line: 'ready-van', sfx: 'convoy-engine-van', colour: '#ff8ab0', art: 'getaway/vehicle-icecream', own: 'convoy-jingle' },
  bus: { id: 'bus', name: 'City bus', lower: 'bus', short: 'BUS', tag: 'Bus', seats: 40, line: 'ready-bus', sfx: 'convoy-engine-bus', colour: '#3ac0b0', art: 'getaway/vehicle-bus', own: 'convoy-bus-horn' },
};
export const VEHICLE_IDS = ['amb', 'van', 'bus'];
const DESK = ['security-desk', 'security-office', 'office', 'corner-office', 'lab-office'];
const STORE = ['storage', 'server-row', 'mailroom', 'mall-shop', 'loading-dock', 'luggage-room'];
const FUEL = ['storage', 'breakroom', 'wine-cellar', 'chem-store', 'loading-dock'];
const SHOW = ['lounge', 'mall-shop', 'hotel-suite', 'exec-suite'];
export const PARTS = {
  A1: { vehicle: 'amb', name: 'Ignition keys', tag: 'Keys', pref: DESK },
  A2: { vehicle: 'amb', name: 'Siren fuse', tag: 'Fuse', pref: DESK },
  V1: { vehicle: 'van', name: 'Fan belt', tag: 'Belt', pref: STORE },
  V2: { vehicle: 'van', name: 'Fuel can', tag: 'Fuel', pref: FUEL },
  V3: { vehicle: 'van', name: 'Jingle tape', tag: 'Tape', pref: SHOW },
  B1: { vehicle: 'bus', name: 'Battery', tag: 'Battery', pref: STORE },
  B2: { vehicle: 'bus', name: 'Spark plugs', tag: 'Plugs', pref: STORE },
  B3: { vehicle: 'bus', name: 'Spare wheel', tag: 'Wheel', pref: STORE },
  B4: { vehicle: 'bus', name: 'Diesel can', tag: 'Diesel', pref: FUEL },
};
// a tower's parts, top stretch to bottom stretch, and its reception spots
export const TOWER_PARTS = { 25: ['A1', 'V1'], 50: ['A1', 'V1', 'B1', 'V2', 'B2'], 100: ['A1', 'V1', 'B1', 'A2', 'V2', 'B2', 'V3', 'B3', 'B4'] };
export const TOWER_RADIOS = { 25: 2, 50: 3, 100: 5 };
// +15 a finished vehicle: the largest of 25 / 20 / 15 / 10 for which tools/balance.mjs holds its
// price targets even when every part is found (--take=1.0)
export const VEHICLE_PAY = 15, RADIO_PAY = 3;
export const PICK_R = 10;      // px: walking this close to a part takes it
export const TUNE_S = 1;       // s: the Tune in ring
export const HEIGHT_KEY = { 25: 'short', 50: 'tall', 100: 'sky' };
// the sounds this change calls (audio.js stays silent for an id it doesn't have)
export const SFX = {
  tune: 'convoy-radio-tune', pickup: 'convoy-part-pickup', hatch: 'convoy-hatch', hum: 'convoy-radio-hum',
  siren: 'convoy-siren-whoop', airhorn: 'convoy-bus-horn', toot: 'convoy-van-toot', pullaway: 'convoy-pull-away', cheer: 'convoy-cheer', tick: 'convoy-tally-tick', hit: 'convoy-tally-hit',
  jingle: 'convoy-jingle', outro: 'music-convoy-outro',
};
export const voiceId = (line) => `dj-${line}`; // Kilowatt's lines in the audio manifest (hero key 'dj')

export const partsFor = (H) => TOWER_PARTS[H] || [];
// the vehicles a tower of this height has, and the parts each needs there
export function vehiclesFor(H) {
  const list = partsFor(H);
  return VEHICLE_IDS.filter((v) => list.some((t) => PARTS[t].vehicle === v)).map((v) => ({ ...VEHICLES[v], parts: list.filter((t) => PARTS[t].vehicle === v) }));
}
export const seatsFor = (H) => vehiclesFor(H).reduce((a, v) => a + v.seats, 0);

// ---------------------------------------------------------------- placement
// floors 4 to H-1 that are not a relay landing, a set-piece floor, a boss floor or the Street
export function plainFloors(H, floors) {
  const out = [];
  for (let n = 4; n <= H - 1; n++) { const fd = floors[n]; if (fd && fd.kind === 'gen' && !fd.landing && !fd.setPiece && !fd.boss && !fd.hand) out.push(n); }
  return out;
}
// cut a list into k contiguous stretches, sizes differing by at most one, the upper ones taking the extra
export function stretches(list, k) {
  const out = [], base = Math.floor(list.length / k), extra = list.length % k;
  let i = 0;
  for (let j = 0; j < k; j++) { const n = base + (j < extra ? 1 : 0); out.push(list.slice(i, i + n)); i += n; }
  return out;
}
export const ordinaryRoom = (r) => !r.door && !r.safe && !r.start && !r.hidden;
// where both movement kinds can walk to from the floor's ways in, with no
// cracked wall, vault or locked door in the way (the floor graph as it stands)
function footReach(fd) {
  const sets = ['std', 'u9'].map((kind) => {
    const { edges, entries } = buildGraph(fd, kind);
    const seen = new Set([...entries].filter((n) => edges.has(n)));
    const q = [...seen];
    while (q.length) { const n = q.pop(); for (const m of edges.get(n) || []) if (!seen.has(m)) { seen.add(m); q.push(m); } }
    return seen;
  });
  return (ri, x) => { const rm = fd.rooms[ri], n = `r${rm.i}:${regionAt(rm, x)}`; return sets[0].has(n) && sets[1].has(n); };
}
const HIDDEN_P = 0.35; // Skyscraper: how often the bus's last part tries a hidden room first

export function placeConvoy(seed, H, floors) {
  const types = partsFor(H);
  if (!types.length) return { parts: [], radios: [] };
  const plain = plainFloors(H, floors);
  const reachOf = new Map();
  const reach = (n) => { if (!reachOf.has(n)) reachOf.set(n, footReach(floors[n])); return reachOf.get(n); };
  const parts = [];
  const taken = (n, ri) => parts.filter((p) => p.n === n && p.room === ri).map((p) => p.x);
  stretches(plain, types.length).forEach((st, j) => {
    const type = types[j], def = PARTS[type];
    const rng = new Rng(hash(seed, 'parts', j));
    const order = rng.shuffle(st.slice());
    let got = null;
    const tryRooms = (n, rooms, ok) => {
      const fd = floors[n];
      for (const ri of rng.shuffle(rooms.map((r) => r.i))) {
        const x = spotIn(fd, ri, rng, null, taken(n, ri));
        if (x != null && ok(fd, ri, x)) return { n, room: ri, x };
      }
      return null;
    };
    // Skyscraper only: the bus's last part may sit in a hidden room (a kick opens its cracked wall)
    if (type === 'B4' && H === 100 && rng.chance(HIDDEN_P)) {
      for (const n of order) { got = tryRooms(n, floors[n].rooms.filter((r) => r.hidden), (fd, ri, x) => weaponReach(fd)(x)); if (got) { got.hidden = true; break; } }
    }
    const foot = (fd, ri, x) => reach(fd.n)(ri, x);
    // a sensible room first, else any ordinary room
    if (!got) for (const n of order) { got = tryRooms(n, floors[n].rooms.filter((r) => ordinaryRoom(r) && def.pref.includes(r.tpl)), foot); if (got) break; }
    if (!got) for (const n of order) { got = tryRooms(n, floors[n].rooms.filter(ordinaryRoom), foot); if (got) break; }
    if (got) parts.push({ id: `part-${j}`, type, vehicle: def.vehicle, n: got.n, room: got.room, x: got.x, hidden: !!got.hidden });
  });
  // reception spots: their own even split of the same floors, one a stretch, never in a part's room
  const radios = [];
  stretches(plain, TOWER_RADIOS[H] || 0).forEach((st, j) => {
    const rng = new Rng(hash(seed, 'parts', 'radio', j));
    for (const n of rng.shuffle(st.slice())) {
      const fd = floors[n];
      const rooms = rng.shuffle(fd.rooms.filter((r) => ordinaryRoom(r) && !parts.some((p) => p.n === n && p.room === r.i)).map((r) => r.i));
      let got = null;
      for (const ri of rooms) { const x = spotIn(fd, ri, rng); if (x != null && reach(n)(ri, x)) { got = { id: `radio-${j}`, n, room: ri, x }; break; } }
      if (got) { radios.push(got); break; }
    }
  });
  return { parts, radios };
}

// ---------------------------------------------------------------- death drops
// The one rule for every death drop (keys, weapons, parts): the nearest
// floor-level x in the death room's own region (the part of the room the body
// was in), at least DROP_IN px inside the room's walls and clear of solid props.
export const DROP_IN = 12;
export function dropSpot(fd, roomId, x) {
  const r = fd.rooms[roomId];
  if (!r) return { roomId, x: Math.round(x) };
  const regs = r.regions && r.regions.length ? r.regions : [{ x0: r.x0, x1: r.x1 }];
  const reg = regs.find((g) => x >= g.x0 && x < g.x1) || (x < regs[0].x0 ? regs[0] : regs[regs.length - 1]);
  const lo = Math.ceil(Math.max(r.x0 + DROP_IN, reg.x0)), hi = Math.floor(Math.min(r.x1 - DROP_IN, reg.x1 - 1));
  let best = null;
  for (let c = lo; c <= hi; c++) {
    if (r.props.some((p) => p.solid && c > p.x0 - 8 && c < p.x1 + 8)) continue;
    if (best === null || Math.abs(c - x) < Math.abs(best - x)) best = c;
  }
  return { roomId, x: best ?? Math.max(lo, Math.min(hi, Math.round(x))) };
}

// ---------------------------------------------------------------- state
export const newConvoy = () => ({ banked: [], known: {}, radiosUsed: [], tips: [], boardShown: false, revealed: false, lastCall: false, lastLine: null, said: {}, quiet: 0, arrival: null, firstMeet: false });
export const newSlotConvoy = () => ({ saved: 0, best: { short: null, tall: null, sky: null }, vehicles: [], met: false, mourned: [], walked: false });
// a save's convoy (or none: a tower or slot from before the getaway)
export function restoreConvoy(s) {
  const c = newConvoy();
  if (!s) return c;
  return { ...c, ...s, banked: (s.banked || []).slice(), known: { ...(s.known || {}) }, radiosUsed: (s.radiosUsed || []).slice(), tips: (s.tips || []).map((q) => ({ ...q })), said: { ...(s.said || {}) }, arrival: s.arrival ? { ...s.arrival } : null };
}
export function slotConvoy(slot) {
  const f = newSlotConvoy(), c = slot.convoy || {};
  slot.convoy = { ...f, ...c, best: { ...f.best, ...(c.best || {}) }, vehicles: (c.vehicles || []).slice(), mourned: (c.mourned || []).slice() };
  return slot.convoy;
}
const cv = (T) => (T.convoy ||= newConvoy());
export const genParts = (T) => (T.parts && T.gen.parts) || [];
export const genRadios = (T) => (T.parts && T.gen.radios) || [];
export const partById = (T, id) => genParts(T).find((p) => p.id === id) || null;
export const partDef = (T, id) => { const p = partById(T, id); return p ? PARTS[p.type] : null; };
export const carriedBy = (c) => (c && c.parts) || [];

// Where a part is now. Always exactly one place: banked, carried by a crew
// member, on a risen body, dropped on a floor, or still at its generated spot.
// The places are kept in a map per tower (id -> place), built by one scan of
// the crew and the floors and thrown away by moved() whenever a part changes
// hands: a pickup, a drop, a stow, a death, a restore. Nothing scans per frame.
export function moved(T) { if (T) T._where = null; }
function places(T) {
  if (T._where) return T._where;
  const m = new Map(), banked = new Set(cv(T).banked);
  for (const c of T.crew) for (const id of carriedBy(c)) m.set(id, { at: 'carried', c });
  for (const [n, d] of Object.entries(T.floors)) {
    for (const r of d.risen || []) if (!r.dead) for (const id of r.parts || []) m.set(id, { at: 'risen', n: +n, r });
    for (const q of d.items || []) if (q.kind === 'part') m.set(q.id, { at: 'dropped', n: +n, q });
  }
  for (const id of banked) m.set(id, { at: 'banked' });
  T._where = m;
  return m;
}
export function whereIs(T, id) {
  const p = partById(T, id);
  if (!p) return null;
  const w = places(T).get(id);
  if (!w) return { at: 'spot', n: p.n, room: p.room, x: p.x };
  if (w.at === 'banked') return { at: 'banked' };
  if (w.at === 'carried') return { at: 'carried', crewId: w.c.id, name: w.c.name };
  if (w.at === 'risen') return { at: 'risen', n: w.n, room: w.r.roomId, x: w.r.x, crewId: w.r.crewId, name: w.r.name }; // (the body walks: read where it is now)
  return { at: 'dropped', n: w.n, room: w.q.roomId, x: w.q.x };
}
// the parts lying on floor n (at their spot or dropped), for the live floor
export function partsOnFloor(T, n) {
  const out = [];
  for (const p of genParts(T)) { const w = whereIs(T, p.id); if ((w.at === 'spot' || w.at === 'dropped') && w.n === n) out.push({ id: p.id, type: p.type, vehicle: p.vehicle, x: w.x, room: w.room, dropped: w.at === 'dropped' }); }
  return out;
}

// ---------------------------------------------------------------- what the box knows
export const levelOf = (T, id) => cv(T).known[id] || 0;
// a level only goes up
export function learn(T, id, level) {
  const k = cv(T).known;
  if ((k[id] || 0) >= level) return false;
  k[id] = level;
  return true;
}
// The black box looks at floor n. how: null (a room was seen, peeked or lit by
// the cameras), 'visit' (a survivor stepped onto the floor) or 'scan' (an Overload).
export function sense(T, n, how = null) {
  if (!T || !T.parts) return;
  const m = T.map[n], lv = blackbox.level;
  for (const p of genParts(T)) {
    // Mk V: the first step into a zone puts every part of that zone on its floor
    if (how === 'visit' && lv >= 5 && T.zone(p.n) === T.zone(n)) learn(T, p.id, 1);
    if (p.n !== n || whereIs(T, p.id).at !== 'spot') continue;
    if (how === 'scan' || (m && (m.seen.has(p.room) || (m.peek && m.peek.has(p.room)))) || (how === 'visit' && lv >= 3 && (!p.hidden || lv >= 4))) learn(T, p.id, 3);
  }
}

// ---------------------------------------------------------------- vehicles, stowing, the tally
// each vehicle of this tower: its parts' ids, how many are banked, whether it runs
export function vehicleStatus(T) {
  const banked = new Set(cv(T).banked);
  return vehiclesFor(T.parts ? T.height : 0).map((v) => {
    const ids = genParts(T).filter((p) => p.vehicle === v.id).map((p) => p.id);
    const have = ids.filter((id) => banked.has(id)).length;
    return { ...v, ids, have, need: ids.length, done: ids.length > 0 && have === ids.length };
  });
}
// A crew member's carried parts go down the hatch. Returns the parts stowed
// and the vehicles that finished with them (each pays VEHICLE_PAY into out.supplies).
export function stow(T, c) {
  const ids = carriedBy(c).slice();
  if (!ids.length) return { stowed: [], ready: [] };
  const before = new Set(vehicleStatus(T).filter((v) => v.done).map((v) => v.id));
  c.parts = [];
  for (const id of ids) if (!cv(T).banked.includes(id)) cv(T).banked.push(id);
  moved(T);
  const ready = vehicleStatus(T).filter((v) => v.done && !before.has(v.id)).map((v) => v.id);
  if (T.out) T.out.supplies += ready.length * VEHICLE_PAY;
  return { stowed: ids, ready };
}
// People out of the city (one tower): seats of every finished vehicle + crew alive
export function tally(T) {
  const vs = vehicleStatus(T), done = vs.filter((v) => v.done);
  const crew = T.alive().length, seats = done.reduce((a, v) => a + v.seats, 0);
  return { people: seats + crew, seats, crew, vehicles: done.length, of: vs.length, ids: done.map((v) => v.id) };
}
// The tower is won: the slot's running total, its best per height, the vehicles
// ever finished. Returns the tally plus { first: the slot's first win on foot }.
export function recordWin(T, slot) {
  const sc = slotConvoy(slot), t = tally(T), k = HEIGHT_KEY[T.height] || 'short';
  sc.saved += t.people;
  const b = sc.best[k];
  if (!b || t.people > b.people || (t.people === b.people && t.vehicles > b.vehicles)) sc.best[k] = { people: t.people, vehicles: t.vehicles, of: t.of };
  for (const id of t.ids) if (!sc.vehicles.includes(id)) sc.vehicles.push(id);
  const first = !sc.walked;
  if (!t.vehicles) sc.walked = true;
  const line = !T.parts ? 'end-foot-first' : t.vehicles && t.vehicles === t.of ? 'end-full' : t.vehicles ? 'end-some' : first ? 'end-foot-first' : 'end-foot';
  return { ...t, total: sc.saved, line };
}
export const bestText = (b) => (b ? `${b.people} people · ${b.vehicles} of ${b.of} vehicles` : 'none yet');
// What the Street doors' prompt names: null when nothing is short (or no convoy here).
// Parts carried count: walking out stows them.
export function shortText(T, c = null) {
  if (!T || !T.parts) return null;
  const have = new Set([...cv(T).banked, ...carriedBy(c)]);
  const short = vehicleStatus(T).map((v) => ({ v, n: v.ids.filter((id) => !have.has(id)).length })).filter((q) => q.n > 0);
  if (!short.length) return null;
  if (short.length === 1) return `${short[0].v.lower} ${short[0].n} ${short[0].n === 1 ? 'part' : 'parts'} short`;
  return `${short.length} vehicles short`;
}
// "Fan belt: for the ice-cream van (1 of 2)": banked or in this survivor's hands, of what the vehicle needs here
export function pickupText(T, id, c) {
  const p = partById(T, id), def = PARTS[p.type], v = vehicleStatus(T).find((q) => q.id === p.vehicle);
  const have = new Set([...cv(T).banked, ...carriedBy(c)]);
  return `${def.name}: for the ${v.lower} (${v.ids.filter((q) => have.has(q)).length} of ${v.need})`;
}
export function stowText(T, ids) {
  // before she has introduced herself the hatch has no name on it
  const to = cv(T).revealed ? 'to Kilowatt' : 'the hatch';
  return ids.length === 1 ? `${partDef(T, ids[0]).name} sent down ${to}` : `${ids.length} parts sent down ${to}`;
}
export const readyText = (v) => `${VEHICLES[v].name.toUpperCase()} READY: +${VEHICLES[v].seats} SEATS`;
// A room in a sentence, for the board's status line:
// "the server room", "an office", "the elevator bank".
const ROOM_PHRASE = {
  office: 'an office', storage: 'the storage room', breakroom: 'the break room', hallway: 'a hallway', conference: 'the conference room', restroom: 'the restroom',
  'exec-suite': 'the executive suite', lounge: 'the lounge', gallery: 'the gallery', cubicles: 'the cubicles', copyroom: 'the copy room', 'server-row': 'the server room',
  lab: 'the lab', 'lab-corridor': 'the lab corridor', 'hotel-corridor': 'the hotel corridor', 'mall-shop': 'a shop', 'hotel-room': 'a hotel room', 'lobby-hall': 'the lobby hall',
  'security-desk': 'the security desk', landing: 'the relay landing', 'set-party': 'the ballroom', 'corner-office': 'the corner office', 'penthouse-kitchen': 'the kitchen',
  'glass-walkway': 'the glass walkway', 'wine-cellar': 'the wine cellar', 'open-plan': 'the open-plan office', mailroom: 'the mail room', 'secure-corridor': 'the secure corridor',
  'security-office': 'the security office', 'server-lasers': 'the server room', 'records-room': 'the records room', 'turret-hall': 'the turret hall',
  'chem-store': 'the chemical store', 'decon-hall': 'the decon hall', 'lab-office': 'the lab office', 'armory-lab': 'the armory', 'hotel-suite': 'a hotel suite',
  'fountain-court': 'the fountain court', 'vending-nook': 'the vending nook', 'luggage-room': 'the luggage room', 'restroom-crawlers': 'the restroom', 'security-hq': 'security HQ',
  'elevator-bank': 'the elevator bank', 'lobby-cafe': 'the lobby cafe', 'loading-dock': 'the loading dock', 'trap-room': 'a locked room', 'robot-lab': 'the robot lab',
  'vampire-vault': 'the vault', 'atrium-upper': 'the atrium', 'atrium-lower': 'the atrium', 'set-siege': 'the copy room', 'set-breach': 'the tank room', 'set-atrium': 'the atrium',
  'hidden-stash': 'a hidden room', 'hidden-armory': 'a hidden room', 'hidden-vent-stash': 'a hidden room', 'boss-arena': 'the arena',
};
export const roomPhrase = (tpl) => ROOM_PHRASE[tpl] || `the ${String(tpl).replace(/^set-/, '').replace(/-/g, ' ')}`;
export const roomIn = (T, n, ri) => { const r = T.fd(n)?.rooms[ri]; return r ? roomPhrase(r.tpl) : 'a room'; };
// the last call's tag: "Bus: 1 part short" (the ambulance's drops a word to fit)
export const shortTag = (v, n) => (v === 'amb' ? `Ambulance: ${n} short` : `${VEHICLES[v].tag}: ${n} ${n === 1 ? 'part' : 'parts'} short`);

// ---------------------------------------------------------------- the Convoy board's words
// the floors a part's stretch covers: "Spare wheel: floors 34-44"
export function stretchOf(T, id) {
  const ps = genParts(T), j = ps.findIndex((p) => p.id === id);
  if (j < 0) return null;
  const st = stretches(plainFloors(T.height, T.gen.floors), partsFor(T.height).length)[j];
  return st && st.length ? [st[0], st[st.length - 1]] : null;
}
// One slot of the board: its state and its status line.
//   state: 'banked' | 'carried' | 'risen' | 'dropped' | 'known' (level 1-3) | 'empty'
export function slotStatus(T, id, met = false) {
  const p = partById(T, id), def = PARTS[p.type], w = whereIs(T, id), lv = levelOf(T, id);
  const room = () => roomIn(T, w.n, w.room);
  if (w.at === 'banked') return { state: 'banked', name: def.name, line: 'with Kilowatt' };
  if (w.at === 'carried') return { state: 'carried', name: def.name, line: `carried by ${w.name}` };
  if (w.at === 'risen') return { state: 'risen', name: def.name, line: `on ${w.name}'s body, floor ${w.n}` };
  if (w.at === 'dropped') return { state: 'dropped', name: def.name, line: `dropped on floor ${w.n}` };
  if (lv >= 3) return { state: 'known', name: def.name, line: `${room()}, floor ${w.n}, on the map` };
  if (lv === 2) return { state: 'known', name: def.name, line: `${room()}, floor ${w.n}` };
  if (lv === 1) return { state: 'known', name: def.name, line: `floor ${w.n}` };
  const st = stretchOf(T, id);
  // (a slot that has met her knows the deal from the start of a new tower)
  return { state: 'empty', name: def.name, line: (signalClear(T) || met) && st ? `floors ${st[0]}-${st[1]}` : 'no signal yet' };
}
// the first part a vehicle still needs ("needs: spare wheel" over a vehicle left at the kerb)
export function needsText(T, v) {
  const banked = new Set(cv(T).banked);
  const p = genParts(T).find((q) => q.vehicle === v && !banked.has(q.id));
  return p ? `needs: ${PARTS[p.type].name.toLowerCase()}` : '';
}

// ---------------------------------------------------------------- reception spots
// Tune in at a spot (its ring is done): a tip about the most useful thing the crew
// doesn't already know (issue #22). leads() lists everything worth one: a survivor
// to rescue, a key, a vehicle part, a rare or legendary weapon, a hidden room. Not
// in it: anything in a room already seen, marked by an earlier tip or the sensors,
// taken, opened or rescued (a thing a death left behind is in a room the box saw).
// The nearest wins, each kind with a head start in floors by how much it's worth (the
// few parts and keys ahead of survivors, who turn up every few floors; one at a relay
// landing is on the way anyway), and a floor above counts double: the way is down.
// Ties go to the lower floor. Weapons and hidden rooms only here or a few floors down:
// nobody climbs back for one.
export const HEAD_START = { part: 9, key: 9, survivor: 6, landing: 3, weapon: 0, hidden: 0 };
export const EXTRA_REACH = 10;
const worth = (q) => HEAD_START[q.landing ? 'landing' : q.what];
const roomSeen = (T, n, ri) => (T.map[n] ? T.map[n].seen.has(ri) : (T.floors[n]?.seen || []).includes(ri));
const tipped = (T, id) => cv(T).tips.some((q) => q.id === id);
// a few hidden rooms sit past a one-way ledge no kick reaches: those are never tipped
const canEnter = (fd, r) => { const reach = weaponReach(fd); return [r.x0 + 8, (r.x0 + r.x1) / 2, r.x1 - 8].some(reach); };
export function leads(T) {
  const out = [];
  for (let n = 1; n <= T.height; n++) {
    const fd = T.fd(n), d = T.floors[n], m = T.map[n];
    const intel = (m && m.intel) || (d && d.intel) || {}, known = m && m.known ? m.known : new Set(d?.known || []);
    const gone = new Set([...(d?.loot || []), ...(d?.switches || []), ...(d?.rescued || [])]);
    const add = (what, id, room, x, more = {}) => { if (!gone.has(id) && !tipped(T, id) && !roomSeen(T, n, room)) out.push({ what, id, n, room, x, ...more }); };
    if (!intel.survivors) for (const v of fd.survivors) add('survivor', v.id, v.room, v.x, { landing: v.why === 'landing' });
    for (const q of fd.items) if (q.kind === 'key') add('key', q.id, q.room, q.x, { type: q.type });
    for (const s of fd.arsenal || []) {
      const tier = ARSENAL[s.type].tier;
      if (tier !== 'rare' && tier !== 'legendary') continue;
      const q = s.where === 'locker' ? fd.lockers.find((o) => o.id === s.ref) : fd.items.find((o) => o.id === s.ref); // (not a hand-over's or a lockdown's reward: there's nothing lying there)
      if (q) add('weapon', q.id, q.room, q.x, { type: s.type });
    }
    const told = (ri) => cv(T).tips.some((q) => q.n === n && q.room === ri) || genParts(T).some((p) => p.n === n && p.room === ri && levelOf(T, p.id) >= 2); // (a tip to what's in it gave the room away)
    for (const r of fd.rooms) if (r.hidden && !known.has(r.i) && !told(r.i) && canEnter(fd, r)) add('hidden', `${n}-hidden${r.i}`, r.i, (r.x0 + r.x1) / 2);
  }
  for (const p of genParts(T)) {
    const w = whereIs(T, p.id);
    if (levelOf(T, p.id) < 2 && w.at === 'spot' && !roomSeen(T, w.n, w.room)) out.push({ what: 'part', id: p.id, n: w.n, room: w.room, x: w.x, type: p.type });
  }
  return out;
}
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const rooms = (k) => `${COUNT[k] || k} room${k === 1 ? '' : 's'}`;
// The way to a tip's room: counted from the stairs you come in by (for a floor above,
// its stairs down), or from the radio itself on this floor.
export function wayTo(T, q, from) {
  const fd = T.fd(q.n), r = fd.rooms[q.room], at = (x) => fd.rooms.findIndex((o) => x >= o.x0 && x < o.x1);
  if (r.hidden) return `${q.what === 'hidden' ? '' : 'in a hidden room '}at the far ${r.i === 0 ? 'left' : 'right'} end`;
  if (q.landing) return 'at the relay landing';
  if (q.n === from.n) { const k = q.room - from.room; return `${rooms(Math.abs(k))} to the ${k < 0 ? 'left' : 'right'}`; }
  const up = q.n < from.n, k = q.room - at(up ? fd.downX : fd.arrivalX), stairs = up ? 'the stairs down' : 'the stairs';
  return k === 0 ? `by ${stairs}` : `${rooms(Math.abs(k))} ${k < 0 ? 'left' : 'right'} of ${stairs}`;
}
// the prize, first and plain: "Survivor trapped", "Vault key", "Fan belt for the ice-cream van"
function prize(q) {
  if (q.what === 'survivor') return q.landing ? 'Survivor waiting' : 'Survivor trapped';
  if (q.what === 'key') return q.type === 'keycard' ? 'Keycard' : 'Vault key';
  if (q.what === 'part') return `${PARTS[q.type].name} for the ${VEHICLES[PARTS[q.type].vehicle].lower}`;
  if (q.what === 'weapon') return `${ARSENAL[q.type].tier === 'rare' ? 'Rare' : 'Legendary'} weapon (${ARSENAL[q.type].short})`;
  return 'Hidden room';
}
// the caption's tag: "Survivor: floor 14"
export const tipTag = (q) => `${{ survivor: 'Survivor', key: q.type === 'keycard' ? 'Keycard' : 'Vault key', part: q.what === 'part' ? PARTS[q.type].tag : '', weapon: 'Weapon', hidden: 'Hidden room' }[q.what]}: floor ${q.n}`;
// "Survivor trapped on floor 14, two rooms left of the stairs"
export const tipText = (T, q, from) => `${prize(q)} on ${q.n === from.n ? 'this floor' : `floor ${q.n}`}, ${wayTo(T, q, from)}`;
export function bestLead(T, from) {
  const cost = (q) => (q.n < from.n ? 2 * (from.n - q.n) : q.n - from.n) - worth(q);
  let best = null;
  for (const q of leads(T)) {
    if (q.n === from.n && q.room === from.room) continue; // never the radio's own room
    if ((q.what === 'weapon' || q.what === 'hidden') && (q.n < from.n || q.n > from.n + EXTRA_REACH)) continue;
    const c = cost(q);
    if (!best || c < best.c || (c === best.c && (q.n > best.q.n || (q.n === best.q.n && worth(q) > worth(best.q))))) best = { q, c };
  }
  return best && best.q;
}
// Tune in. The tip goes on the map (a part: its level becomes 2; anything else: T.convoy.tips,
// tipsOnMap). Nothing worth one: +3 supplies, and Kilowatt's "that's every last piece" only
// when it is.
export function tuneIn(T, radioId, n) {
  const c = cv(T);
  if (c.radiosUsed.includes(radioId)) return null;
  c.radiosUsed.push(radioId);
  const from = { n, room: genRadios(T).find((q) => q.id === radioId)?.room ?? -1 };
  const q = bestLead(T, from);
  if (!q) {
    if (T.out) T.out.supplies += RADIO_PAY;
    const all = genParts(T).every((p) => ['banked', 'carried'].includes(whereIs(T, p.id).at));
    return { kind: 'found', pay: RADIO_PAY, all, line: c.revealed && all ? vary(T, 'found', 2) : null, tag: 'All found' };
  }
  if (q.what === 'part') learn(T, q.id, 2);
  else c.tips.push({ what: q.what, id: q.id, n: q.n, room: q.room });
  return { kind: 'tip', what: q.what, id: q.id, ...(q.what === 'part' ? { part: q.id } : {}), n: q.n, room: q.room, line: c.revealed ? vary(T, 'tip', 2) : null, tag: tipTag(q), text: tipText(T, q, from) };
}
// The tips still to follow up on floor n, for the map: from the moment their room is seen, the map
// shows what's in it as usual.
// (a survivor or hidden room the sensors show by themselves has their mark: no second one)
export const tipsOnMap = (T, n) => {
  const m = T.map[n], d = T.floors[n], intel = (m && m.intel) || (d && d.intel) || {};
  const shown = (q) => (q.what === 'survivor' && intel.survivors) || (q.what === 'hidden' && (m && m.known ? m.known.has(q.room) : (d?.known || []).includes(q.room)));
  return ((T.convoy && T.convoy.tips) || []).filter((q) => q.n === n && !roomSeen(T, n, q.room) && !(d?.rescued || []).includes(q.id) && !shown(q));
};

// ---------------------------------------------------------------- Kilowatt on the air
// The subtitle is the recording, word for word (GAME_DESIGN.md "Voice: Kilowatt").
export const LINES = {
  "frag-1": "Radio Free Downtown. Anybody up in that tower? Party's on the street. Come DOWN.",
  "frag-2": "To the tall one on Ninth: I see your lights, sugar. Pick up. Pick up the phone.",
  "reveal-1": "Well, well. Line one's lit up. Tower, you're on the air with Kilowatt, Radio Free Downtown. I've got a kerb full of people and a car park full of junk that almost runs. You bring me the parts, I'll bring the party. Don't keep a lady waiting.",
  "reveal-2": "Downtown, we've got a live one! Tower, sugar: anything you find, drop it down the elevator hatch. Any landing. Kilowatt's got hands waiting.",
  opener: "New tower, same show. You know the request line, sugar: parts down, people out.",
  "stow-1": "Ooh, the hatch just rang. Downtown, the tower's playing our song.",
  "stow-2": "Special delivery! Somebody upstairs loves you, city.",
  "stow-3": "That's a part in my hand and a grin on my face. Keep 'em coming, tower.",
  "stow-4": "Grease monkeys on Grand Street, wake up. The tower sent you a present.",
  "stow-5": "Another one down the chute. Tower, you're my favourite caller tonight.",
  "ready-amb": "Hear that siren, Downtown? That one's OURS. Six seats. Wounded ride first.",
  "ready-van": "Is that a jingle? It is! Ten seats and sprinkles. Kids up front, Downtown.",
  "ready-bus": "Oh, she's a big girl and she is RUNNING. Forty seats! Line up, Downtown!",
  "ded-1": "This one goes out to a friend of the show. Dead air. Then we play on.",
  "ded-2": "Lighters up, Downtown. The tower lost a good one tonight.",
  "ded-3": "Went down swinging, that one. Next record's yours, sugar. We heard you.",
  "ded-last": "One left up there. Whole city's got its ear to the radio, sugar. No pressure.",
  "risen-1": "Tower, your parts just got up and walked off. Go ask for 'em back. Firmly.",
  "risen-2": "Don't panic, listeners. The delivery's just running late. And hungry.",
  "ident-1": "Radio Free Downtown. Still on the air. Fifth Street roof: so are you. Wave!",
  "ident-2": "You're listening to Kilowatt. Laundromat on Grand: keep that door shut, babies.",
  "ident-3": "Radio Free Downtown. All night, no ads. The sponsors got eaten.",
  "ident-4": "Shout-out to the bowling alley crew: hold your lane. Wheels are coming.",
  "ident-5": "This is Kilowatt. If you can hear me, you're not alone. And that's the news.",
  "ident-6": "Request line's open, Downtown. So far everybody wants the same song: a ride.",
  "ident-7": "Kilowatt here. Lights are out, Downtown. I'm not.",
  "tip-1": "Caller on line two's got a hot tip for the tower. Check your map, sugar.",
  "tip-2": "A little bird with binoculars says: look right about... there.",
  "found-1": "That's every last piece, tower. Nothing left to bring me but yourselves.",
  "found-2": "You cleaned the place out! Now it's just stairs. I'll keep the engines warm.",
  "last-1": "Last call, tower! After this it's the street, and my convoy's still short.",
  "last-2": "Last landing before the lobby. Anything you leave up there stays for good.",
  "fallen-1": "The tower's gone quiet, Downtown. Leave the light on. Somebody always climbs.",
  "fallen-2": "Dead air for the ones upstairs. Okay. Next building. Who's on line one?",
  "end-foot": "You walked out! That's a win, sugar. Next time, bring me some wheels.",
  "end-foot-first": "Downtown, look who just walked out the front door. That'll do for one night.",
  "end-some": "Engines on! It ain't everybody, not yet. But look who's rolling, Downtown.",
  "end-full": "Every seat full! Radio Free Downtown is leaving the building. Kilowatt, out.",
};
export const LINE_IDS = Object.keys(LINES);
// the eight named heroes a dedication can go out to
export const NAMED = ['deuce', 'mags', 'whisper', 'kaboom', 'patch', 'nick', 'unit9', 'vesper'];
// Variants rotate and never repeat back to back: the next of a group's n lines.
export function vary(T, group, n) {
  const said = cv(T).said;
  const k = ((said[group] ?? -1) + 1) % n;
  said[group] = k;
  return `${group}-${k + 1}`;
}
const said = (T, line) => { cv(T).lastLine = line.id; cv(T).quiet = 0; return line; };
// the tag for parts stowed: "Belt stowed" or "3 parts stowed"
export const stowTag = (T, ids) => (ids.length === 1 ? `${partDef(T, ids[0]).tag} stowed` : `${ids.length} parts stowed`);
export const readyTag = (v) => `${VEHICLES[v].tag} ready: +${VEHICLES[v].seats}`;

// The signal is static until the tower's first relay landing is powered.
export const signalClear = (T) => T.landingsPowered.length > 0;
// how much of a fragment is legible: 0 (static) to 4, one step a new deepest floor
export const staticLevel = (T) => Math.min(4, T.deepest || 0);
// A fragment's caption at level L: its key words, plus L/4 of the other words; the rest as "…".
const KEY_WORDS = { 'frag-1': ['Radio', 'Free', 'Downtown.', 'tower?', 'street.', 'Come', 'DOWN.'], 'frag-2': ['tall', 'one', 'lights,', 'Pick', 'up.'] };
export function fragmentText(id, L) {
  const words = LINES[id].split(' '), keys = KEY_WORDS[id] || [];
  const others = words.map((w, i) => i).filter((i) => !keys.includes(words[i]));
  const show = new Set(others.filter((_, k) => (k * 7 + 3) % 4 < L)); // a fixed spread, so a line clears the same way each time
  const out = [];
  for (let i = 0; i < words.length; i++) {
    if (keys.includes(words[i]) || show.has(i)) out.push(words[i]);
    else if (out[out.length - 1] !== '…') out.push('…');
  }
  return out.join(' ').replace(/^(?!…)/, '…').replace(/ …$/, '…');
}

// ---- arrivals: what the next Roof visit is about (set by the tower, read once by roofLine)
// kind 'new' (a new tower's first Roof), 'death' or 'alive' (rode or climbed back up)
export function noteArrival(T, a) { cv(T).arrival = { kind: 'alive', stowed: [], ready: [], crewId: null, ...a }; }

// The reveal played through: she has introduced herself (this tower, and this slot).
export function commitReveal(T, slot) {
  const c = cv(T), sc = slotConvoy(slot);
  if (c.revealed || !T.parts) return false;
  c.revealed = true;
  c.firstMeet = !sc.met; // the board opens with reveal-2 the slot's first time
  sc.met = true;
  return true;
}
// The Convoy board opens by itself, once, after the reveal: reveal-2 the slot's first time.
export function boardLine(T) {
  const c = cv(T);
  if (!c.revealed || c.boardShown) return null;
  c.boardShown = true;
  if (c.firstMeet) return said(T, { id: 'reveal-2', tag: '', text: LINES['reveal-2'], board: true });
  c.quiet = (c.quiet || 0) + 1;
  return { id: null, tag: '', text: '', board: true };
}

// In play (each event is voiced once, where it happens). ev:
//   { t: 'fuse' }                  the first fuse flips: the reveal (or the opener on a later tower)
//   { t: 'stow', stowed, ready }   parts down the hatch: a ready line, otherwise one stow line
//   { t: 'tune', res }             a reception spot (tuneIn's result)
//   { t: 'lastCall' }              the last relay landing with a vehicle unfinished
// Returns { id, tag, text } or null (nothing to say: no convoy here, or before the reveal).
export function playLine(T, slot, ev) {
  const c = cv(T), sc = slotConvoy(slot);
  const line = (id, tag = '') => said(T, { id, tag, text: LINES[id] });
  if (ev.t === 'fuse') {
    // The reveal (or the opener on a later tower). She has only introduced herself once
    // the line has played through (commitReveal): cut short by a death, a pause, the map
    // or a ride up, she says it again on the next Roof.
    if (c.revealed || !T.parts) return null;
    return { ...line(sc.met ? 'opener' : 'reveal-1'), reveal: true };
  }
  if (!T.parts || !c.revealed) return null; // parts stowed before the reveal get only the clunk and the toast
  if (ev.t === 'stow') {
    if (ev.ready && ev.ready.length) { const v = ev.ready[ev.ready.length - 1]; return line(VEHICLES[v].line, readyTag(v)); }
    if (ev.stowed && ev.stowed.length) return line(vary(T, 'stow', 5), stowTag(T, ev.stowed));
    return null;
  }
  if (ev.t === 'tune') return ev.res && ev.res.line ? line(ev.res.line, ev.res.tag) : null;
  if (ev.t === 'lastCall') {
    if (c.lastCall) return null;
    const short = vehicleStatus(T).filter((v) => !v.done);
    if (!short.length) return null;
    c.lastCall = true;
    const s = short[0], n = s.need - s.have;
    return line(vary(T, 'last', 2), short.length === 1 ? shortTag(s.id, n) : `${short.length} vehicles short`);
  }
  return null;
}
export const lastLanding = (H) => H - 5;

// On the Roof: at most one line per visit, the first that applies, otherwise
// silence. Reads the pending arrival and clears it, so Continue (or coming
// back from the Workshop) says nothing twice. Returns
//   { id, tag, text, board?, static?, reveal? } or null.
// reveal: her introduction, said again because it was cut short in play; the caller
// calls commitReveal when it has played through, then boardLine.
// board: the Convoy board opens once by itself on the first Roof after the reveal.
export function roofLine(T, slot) {
  const c = cv(T), sc = slotConvoy(slot), a = c.arrival;
  if (!a) return null;
  c.arrival = null;
  const line = (id, tag = '', more = {}) => said(T, { id, tag, text: LINES[id], ...more });
  const quiet = () => { c.quiet = (c.quiet || 0) + 1; return null; };
  const dedication = () => {
    if (a.kind !== 'death' || !a.crewId) return null;
    const dead = T.crewById(a.crewId);
    if (!dead) return null;
    if (!dead.persona && NAMED.includes(dead.hero) && !sc.mourned.includes(dead.hero)) { sc.mourned.push(dead.hero); return line(vary(T, 'ded', 3), `For ${dead.name}`); }
    const left = T.alive();
    if (left.length === 1) return line('ded-last', `Last one: ${left[0].name}`);
    return null;
  };
  const ident = () => ((c.quiet || 0) >= 2 ? line(vary(T, 'ident', 7)) : quiet());
  // a tower from before the getaway: once a landing is powered, idents and dedications only
  if (!T.parts) return signalClear(T) ? dedication() || ident() : null;
  if (!c.revealed) {
    // a landing is powered but her reveal was cut short: she says it again, here, before the board
    if (signalClear(T)) return { ...line(sc.met ? 'opener' : 'reveal-1'), reveal: true };
    // static: fragments, clearer with each new deepest floor
    const L = staticLevel(T), id = a.kind === 'new' || !c.said.frag ? 'frag-1' : c.said.frag === 1 ? 'frag-2' : 'frag-1';
    c.said.frag = id === 'frag-1' ? 1 : 2;
    return said(T, { id, tag: '', text: fragmentText(id, L), static: 4 - L });
  }
  // the first Roof after the reveal: the board opens once, with reveal-2 the slot's first time; no other line that visit
  if (!c.boardShown) return boardLine(T);
  if (a.ready && a.ready.length) { const v = a.ready[a.ready.length - 1]; return line(VEHICLES[v].line, readyTag(v)); }
  if (a.stowed && a.stowed.length) return line(vary(T, 'stow', 5), stowTag(T, a.stowed));
  // parts on a risen body: "Belt: floor 9"
  for (const p of genParts(T)) { const w = whereIs(T, p.id); if (w.at === 'risen') return line(vary(T, 'risen', 2), `${PARTS[p.type].tag}: floor ${w.n}`); }
  return dedication() || ident();
}
// Tower Fallen: one sign-off over the static, if a landing was ever powered
export function fallenLine(T) {
  if (!signalClear(T)) return null;
  const id = vary(T, 'fallen', 2);
  return said(T, { id, tag: '', text: LINES[id] });
}

// ---------------------------------------------------------------- the caption pager
// Wrap a caption to maxW (px at 1x; `width` measures a string at 1x) and cut it
// into pages of `per` lines. Each page's share of the recording by its length.
export function captionPages(s, maxW, width, per = 2, maxPages = null) {
  const wrapWords = (words) => { const lines = []; let cur = ''; for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (cur && width(t) > maxW) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; };
  const words = String(s).split(' ').filter(Boolean);
  const share = (pages) => { const total = pages.reduce((a, p) => a + p.join(' ').length, 0) || 1; return pages.map((p) => ({ lines: p, share: p.join(' ').length / total })); };
  // as it falls: every page full
  const all = wrapWords(words), plain = [];
  for (let i = 0; i < all.length; i += per) plain.push(all.slice(i, i + per));
  // by the phrase: of every way to cut the words into at most `cap` pages, the one whose pages end
  // best. Punctuation comes first: a page ends at a sentence end, else at a phrase end (, : ;), and
  // may run short to do it; a page ends mid-phrase only when one phrase is longer than a page.
  const cap = Math.max(maxPages ?? plain.length, plain.length), N = words.length;
  const fits = (i, j) => wrapWords(words.slice(i, j)); // lines of words i..j-1
  const endCost = (j) => (j === N ? 0 : /[.!?]$/.test(words[j - 1]) ? 0 : /[,:;]$/.test(words[j - 1]) ? 1.5 : 100);
  // best[k][i]: the least cost of cutting words i.. into exactly k pages
  const INF = 1e9, best = [], next = [];
  for (let k = 0; k <= cap; k++) { best.push(new Array(N + 1).fill(INF)); next.push(new Array(N + 1).fill(-1)); }
  best[0][N] = 0;
  for (let k = 1; k <= cap; k++) for (let i = N - 1; i >= 0; i--) {
    for (let j = i + 1; j <= N; j++) {
      const l = fits(i, j);
      if (l.length > per) break;
      if (best[k - 1][j] >= INF) continue;
      // (a little for each page, and for a one-word page, so equal cuts take the fewer, fuller pages)
      const c = endCost(j) + 1 + (j - i === 1 && N > 1 ? 2 : 0) + best[k - 1][j];
      if (c < best[k][i]) { best[k][i] = c; next[k][i] = j; }
    }
  }
  let bk = -1;
  for (let k = 1; k <= cap; k++) if (best[k][0] < INF && (bk < 0 || best[k][0] < best[bk][0])) bk = k;
  if (bk < 0) return share(plain);
  const phrased = [];
  for (let i = 0, k = bk; i < N; k--) { const j = next[k][i]; phrased.push(fits(i, j)); i = j; }
  return share(phrased);
}
// Lines whose strip carries a tag row (the specifics): those keep two caption lines a page on a phone;
// the rest have the room for three.
export const tagged = (id) => /^(stow|ready|tip|found|last|risen|ded)/.test(id);
export const pageLines = (id, scale) => (scale > 1 && !tagged(id) ? 3 : 2);
// the caps (GAME_DESIGN.md): pages a line may take. Phones: three (short pages that end on punctuation),
// seven for a reveal; a desktop: two, and three for a reveal.
export const pageCap = (id, scale) => (/^reveal-/.test(id) ? (scale > 1 ? 7 : 3) : scale > 1 ? 3 : 2);
// how long each page shows for a recording of `dur` seconds (at least 1.2 s a page)
export const pageTimes = (pages, dur) => pages.map((p) => Math.max(1.2, p.share * dur));
