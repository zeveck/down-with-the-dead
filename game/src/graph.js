// graph.js: the floor graph, DOM-free. Nodes are room regions ("r3:a"),
// vent ducts ("v1": joined runs, ducts() below) and the exit ("down"). Edges per movement kind:
// 'std' (standard heroes) and 'u9' (UNIT-9: no vents).
// checkFloor proves: every entry place reaches the exit, and nothing you can
// reach is a sealed pocket (every reachable node reaches the exit). Enemies,
// turrets, glass and UV never count as blocking.

export const KINDS = ['std', 'u9'];

// Ducts as built (issue #1). towergen makes one run per stretch of adjacent
// vent rooms (fd.vents). Where a single ordinary room without a duct sits
// between two ordinary vent rooms (a laser room flanked by ducts, say), the
// two runs join into one duct passing over it: the bridged room gets the
// duct's 16-px band (and its ceiling) but no grate, so the vent is a real way
// round it. Derived here, from the generated rooms alone (no random draws,
// fd untouched, so towers, fingerprints and saves stay as they were).
//   runs:   the joined ducts, left to right; run.i = the lowest fd.vents index in it
//   byVent: fd.vents index -> its joined run (any old index still resolves)
//   over:   room indexes with a duct along the top (vent rooms and bridged ones)
//   bridged: room indexes a joined duct passes over without a grate
const ductCache = new WeakMap();
const plainRoom = (r) => !r.setPiece && !r.door && !r.hidden && !r.safe && !(r.x && r.x.atrium) && r.kind !== 'arena' && r.tpl !== 'landing';
export function ducts(fd) {
  let d = ductCache.get(fd);
  if (d) return d;
  const vents = fd.vents || [], rooms = fd.rooms || [];
  const bridged = new Set();
  for (let i = 1; i + 1 < rooms.length; i++) {
    const L = rooms[i - 1], M = rooms[i], R = rooms[i + 1];
    if (M.vent || !L.vent || !R.vent || L.ventIndex == null || R.ventIndex == null || L.ventIndex === R.ventIndex) continue;
    if (!plainRoom(M) || !plainRoom(L) || !plainRoom(R) || M.regions.length !== 1) continue;
    if (L.x1 !== M.x0 || M.x1 !== R.x0) continue;
    bridged.add(i);
  }
  const byVent = [], runs = [];
  let cur = null;
  vents.forEach((v, k) => {
    const first = rooms[v.rooms[0]];
    const joins = cur && first && bridged.has(first.i - 1);
    if (!joins) { cur = { i: k, x0: v.x0, x1: v.x1, rooms: [...v.rooms], grates: [...v.grates], from: [k], bridged: [] }; runs.push(cur); }
    else { cur.bridged.push(first.i - 1); cur.rooms.push(first.i - 1, ...v.rooms); cur.grates.push(...v.grates); cur.x1 = v.x1; cur.from.push(k); }
    byVent[k] = cur;
  });
  const over = new Set();
  for (const r of runs) for (const i of r.rooms) over.add(i);
  d = { runs, byVent, over, bridged };
  ductCache.set(fd, d);
  return d;
}
// Does this room have a duct along its top? Its ceiling line (y) for the hero.
export const ductOver = (fd, r) => !!r.vent || ducts(fd).over.has(r.i);
export const ceilOf = (fd, r) => (ductOver(fd, r) ? Math.max(r.ceil || 0, 16) : r.ceil || 0);

export function regionAt(room, x) {
  // room.regions: [{ id, x0, x1 }] in absolute floor x, left to right.
  for (const g of room.regions) if (x >= g.x0 && x < g.x1) return g.id;
  return x < room.x0 ? room.regions[0].id : room.regions[room.regions.length - 1].id;
}
const nodeId = (room, region) => `r${room.i}:${region}`;

export function buildGraph(fd, kind) {
  const edges = new Map(); // node -> Set(node)
  const add = (a, b) => { if (!edges.has(a)) edges.set(a, new Set()); edges.get(a).add(b); if (!edges.has(b)) edges.set(b, new Set()); };
  const entries = new Set();
  for (const room of fd.rooms) {
    for (const g of room.regions) add(nodeId(room, g.id), nodeId(room, g.id));
    for (const e of room.edges || []) {
      if (!e.kinds.includes(kind)) continue;
      add(nodeId(room, e.a), nodeId(room, e.b));
      if (!e.oneWay) add(nodeId(room, e.b), nodeId(room, e.a));
    }
    for (const f of room.features) {
      const n = nodeId(room, regionAt(room, f.x));
      if (f.t === 'stairsDown' || f.t === 'exit') { add(n, 'down'); entries.add(n); } // stairs up from below land here
      if (f.t === 'stairsUp') entries.add(n);
      if (f.t === 'shaft' && f.landing) entries.add(n); // shaft bottom: you land here from above
      if (f.t === 'elevator') entries.add(n);
      // atrium pair: the escalator joins both floors; the balcony drop lands
      // on the lower floor's landing span (entry places, like a shaft bottom)
      if (f.t === 'escTop' || f.t === 'escBottom') entries.add(n);
      if (f.t === 'atrLanding') for (const g of room.regions) if (g.x1 > f.x0 && g.x0 < f.x1) entries.add(nodeId(room, g.id));
    }
  }
  for (const d of fd.doors) {
    if (d.kind === 'wall') continue;
    if (d.kind === 'locked' || d.kind === 'vault' || d.kind === 'cracked') continue; // needs a key (or a kick through a cracked wall): never counts
    // 'lockdown' (trap rooms) is passable: a wall switch outside, Use inside
    const L = fd.rooms[d.rooms[0]], R = fd.rooms[d.rooms[1]];
    const a = nodeId(L, L.regions[L.regions.length - 1].id), b = nodeId(R, R.regions[0].id);
    if (d.kind === 'oneway') { add(a, b); continue; }
    add(a, b); add(b, a);
  }
  if (kind === 'std') {
    for (const v of ducts(fd).runs) {
      const vn = `v${v.i}`;
      for (const g of v.grates) {
        const room = fd.rooms[g.room];
        const n = nodeId(room, regionAt(room, g.x));
        add(n, vn); add(vn, n); // every grate works both ways
        entries.add(n); // a vent exit is a place you can end up
      }
    }
  }
  return { edges, entries };
}

function reach(edges, starts) {
  const seen = new Set(starts);
  const q = [...starts];
  while (q.length) {
    const n = q.pop();
    for (const m of edges.get(n) || []) if (!seen.has(m)) { seen.add(m); q.push(m); }
  }
  return seen;
}
function reverse(edges) {
  const r = new Map();
  for (const [a, bs] of edges) { if (!r.has(a)) r.set(a, new Set()); for (const b of bs) { if (!r.has(b)) r.set(b, new Set()); r.get(b).add(a); } }
  return r;
}

export function checkFloor(fd) {
  for (const kind of KINDS) {
    const { edges, entries } = buildGraph(fd, kind);
    if (!edges.has('down')) return { ok: false, kind, reason: 'no exit' };
    const fromEntries = reach(edges, [...entries].filter((n) => edges.has(n)));
    const toExit = reach(reverse(edges), ['down']);
    for (const n of fromEntries) {
      if (!toExit.has(n)) return { ok: false, kind, reason: `sealed pocket at ${n}` };
    }
    // vents two-way: by construction every grate edge is added both ways;
    // check it anyway so a later change can't quietly break it.
    if (kind === 'std') for (const v of ducts(fd).runs) for (const g of v.grates) {
      const room = fd.rooms[g.room];
      const n = nodeId(room, regionAt(room, g.x));
      if (!edges.get(n)?.has(`v${v.i}`) || !edges.get(`v${v.i}`)?.has(n)) return { ok: false, kind, reason: 'one-way grate' };
    }
  }
  return { ok: true };
}

// The route from a place to the exit, as a list of node ids (BFS); or to
// another node (`goal`, e.g. "r3:a": the route bot's waypoints).
export function route(fd, kind, fromRoom, fromX, goal = 'down') {
  const { edges } = buildGraph(fd, kind);
  const room = fd.rooms[fromRoom];
  const start = nodeId(room, regionAt(room, fromX));
  const prev = new Map([[start, null]]);
  const q = [start];
  while (q.length) {
    const n = q.shift();
    if (n === goal) break;
    // a waypoint is never reached by way of the stairs down
    for (const m of edges.get(n) || []) if (!prev.has(m) && (goal === 'down' || m !== 'down')) { prev.set(m, n); q.push(m); }
  }
  if (!prev.has(goal)) return null;
  const path = [];
  for (let n = goal; n !== null; n = prev.get(n)) path.unshift(n);
  return path;
}

// Does this spot reach the stairs down? (breach charges: the room below must
// have a way out). Cached per floor data and kind.
const exitCache = new WeakMap();
export function reachesExit(fd, kind, roomI, x) {
  let c = exitCache.get(fd);
  if (!c) { c = {}; exitCache.set(fd, c); }
  if (!c[kind]) { const { edges } = buildGraph(fd, kind); c[kind] = reach(reverse(edges), ['down']); }
  const room = fd.rooms[roomI];
  return c[kind].has(nodeId(room, regionAt(room, x)));
}

// Can a place be walked to from the floor's ways in (as the floor stands: no
// key used, no cracked wall broken)? Cached per floor data and kind.
const fromCache = new WeakMap();
export function reachedFromEntries(fd, kind, roomI, x) {
  let c = fromCache.get(fd);
  if (!c) { c = {}; fromCache.set(fd, c); }
  if (!c[kind]) { const { edges, entries } = buildGraph(fd, kind); c[kind] = reach(edges, [...entries].filter((n) => edges.has(n))); }
  const room = fd.rooms[roomI];
  return !!room && c[kind].has(nodeId(room, regionAt(room, x)));
}
