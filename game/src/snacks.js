// snacks.js: snacks spread evenly through a tower (issue #11). The rooms roll
// their own snack spots as before (towergen fillFloor); then this last pass,
// on its own stream (hash(seed, 'snacks')), evens them out over the floors
// that count (every generated floor but the teaching floors and the Street, set
// pieces included: every snack on a floor counts): about one a floor, never
// more than 2, never 3 such floors in a row with none.
// It runs after the Arsenal, the new zombies and the getaway's parts, so
// nothing else in the tower moves.
// Ids: a snack kept or added at a template snack spot keeps that spot's id
// (`<room>-l<k>`, only ever a snack); one at a new spot is `<floor>-sn<k>`,
// an id no tower had before, so an old save's taken loot never points at it.
import { Rng, hash } from './rng.js';
import { spotIn, weaponReach } from './arsenal.js';

export const SNACKS_MAX = 2;      // a floor holds at most this many
export const SNACKS_DRY = 2;      // at most this many counted floors in a row with none
// how many a counted floor gets (before the dry-run rule): 0, 1 or 2
const SNACK_ODDS = [[0, 2.5], [1, 6], [2, 1.5]];
const CLEAR = 12;                 // px from other loot, items, lockers, survivors, drums, parts, radios

// The floors the rule counts: every generated floor (set pieces and landings too: review round 2), not the
// teaching floors, not the Street.
export function snackFloor(fd, H) {
  return !!fd && fd.kind === 'gen' && !fd.hand && fd.n < H;
}
// Rooms a snack may be added to (safe rooms never hold loot; hidden, trap, vault and set-piece rooms keep what the
// template gave them, up to the floor's cap).
export const ordinary = (fd, r) => !r.safe && !r.hidden && !r.door && !r.setPiece && r.tpl !== 'boss-arena' && !(fd.boss && fd.boss.room === r.i);

export function placeSnacks(seed, H, floors, convoy = {}) {
  const rng = new Rng(hash(seed >>> 0, 'snacks'));
  const extras = [...(convoy.parts || []), ...(convoy.radios || [])];
  let dry = 0;
  for (const fd of floors) {
    if (!snackFloor(fd, H)) continue;
    let want = rng.weighted(SNACK_ODDS, (e) => e[1])[0];
    if (dry >= SNACKS_DRY) want = Math.max(want, 1);
    const snacks = fd.loot.filter((l) => l.kind === 'snack');
    // every snack counts: a special room's own (hidden, trap, vault, set piece) stay first, never more than SNACKS_MAX
    const fixed = rng.shuffle(snacks.filter((l) => !ordinary(fd, fd.rooms[l.room]))).slice(0, SNACKS_MAX);
    const reach = weaponReach(fd);
    // a rolled snack the stairs can't reach (a spot only a way up from below gets to) never counts: it goes
    const movable = rng.shuffle(snacks.filter((l) => ordinary(fd, fd.rooms[l.room]))).filter((l) => reach(l.x));
    const keepN = Math.max(0, Math.min(movable.length, want - fixed.length));
    const keep = new Set([...fixed, ...movable.slice(0, keepN)]);
    const drop = new Set(snacks.filter((l) => !keep.has(l)));
    if (drop.size) fd.loot = fd.loot.filter((l) => !drop.has(l));
    let have = keep.size;
    if (have < want) {
      const others = (x) => [...fd.items, ...fd.loot, ...fd.lockers, ...fd.survivors, ...(fd.traps || []), ...fd.drums, ...extras.filter((q) => q.n === fd.n)].some((q) => Math.abs(q.x - x) < CLEAR);
      // the template's own snack spots first (the rooms' unrolled ones)
      const spots = [];
      for (const r of fd.rooms) if (ordinary(fd, r)) r.lootSpots.forEach((l, k) => { if (l.k === 'snack' && !fd.loot.some((q) => q.id === `${r.id}-l${k}`)) spots.push({ id: `${r.id}-l${k}`, x: l.x, room: r.i, heal: l.heal ?? 2 }); });
      for (const sp of rng.shuffle(spots)) {
        if (have >= want) break;
        if (others(sp.x) || !reach(sp.x)) continue;
        fd.loot.push({ id: sp.id, kind: 'snack', x: sp.x, room: sp.room, heal: sp.heal });
        have++;
      }
      // then a clear spot in an ordinary room the stairs can reach
      let k = 0;
      // (an added one goes in a room of one part: never behind a server rack or a ledge you'd climb)
      for (const r of rng.shuffle(fd.rooms.filter((q) => ordinary(fd, q) && !(q.regions && q.regions.length > 1)))) {
        if (have >= want) break;
        const x = spotIn(fd, r.i, rng, null, extras.filter((q) => q.n === fd.n).map((q) => q.x));
        if (x == null || !reach(x) || others(x)) continue;
        fd.loot.push({ id: `${fd.n}-sn${k++}`, kind: 'snack', x, room: r.i, heal: 2 });
        have++;
      }
    }
    dry = have ? 0 : dry + 1;
  }
}
