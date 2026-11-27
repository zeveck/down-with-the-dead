// tools/lib/edges.mjs: the movements a generated room claims (graph.js), named
// in its template's own frame, so the traversal search and gen-check agree.
//   LR / RL        cross from the left doorway to the right one (or back)
//   g<k>-in-L/R    from that side's doorway, climb into the duct at grate k
//   g<k>-out-L/R   from the duct at grate k, drop out and reach that doorway
// Crossings are claimed for both kinds (std, u9); grates for std only.
import { regionAt } from '../../game/src/graph.js';

export function claimedEdges(room, fd) {
  const want = [];
  const regs = room.regions;
  if (regs.length === 1) want.push(['LR', null], ['RL', null]);
  else {
    const left = regs[0].id, right = regs.at(-1).id;
    for (const ed of room.edges || []) {
      if (ed.a === left && ed.b === right) want.push(['LR', null]);
      if (ed.a === right && ed.b === left) want.push(['RL', null]);
      if (!ed.oneWay) want.push([ed.a === left ? 'RL' : 'LR', null]);
    }
  }
  const grates = fd.vents.flatMap((v) => v.grates.filter((g) => g.room === room.i)).sort((a, b) => a.x - b.x);
  grates.forEach((g, k) => {
    const reg = regs.find((q) => q.id === regionAt(room, g.x));
    const sides = regs.length === 1 ? ['L', 'R'] : reg === regs[0] ? ['L'] : ['R'];
    for (const sd of sides) want.push([`g${k}-in-${sd}`, g], [`g${k}-out-${sd}`, g]);
  });
  const canon = (edge) => {
    if (!room.flip) return edge;
    if (edge === 'LR') return 'RL';
    if (edge === 'RL') return 'LR';
    const m = edge.match(/^g(\d+)-(in|out)-([LR])$/);
    return `g${grates.length - 1 - Number(m[1])}-${m[2]}-${m[3] === 'L' ? 'R' : 'L'}`;
  };
  const out = new Map();
  for (const [live, g] of want) if (!out.has(live)) out.set(live, { live, edge: canon(live), grate: g, kinds: g ? ['std'] : ['std', 'u9'] });
  return [...out.values()];
}
export const traversalFile = (tpl, edge, kind) => `room-${tpl}-${edge}-${kind}.json`;
