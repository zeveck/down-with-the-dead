// rng.js: seeded random streams (mulberry32). DOM-free.
// Gameplay never calls Math.random. Streams:
//   floor    = hash(seed, 'floor', floor, reroll)    what a floor is filled with
//   spine    = hash(seed, 'spine', zone, reroll)     zone-spanning placements
//   life     = hash(seed, 'life', lifeNo, floor)     a life's gameplay rolls on a floor
//   setpiece = hash(seed, 'set', floor, attempt)     siege waves, the street horde
//   cosmetic: its own stream seeded once from the clock; never touches game state.

export function hash(...parts) {
  // FNV-1a over the string form, then a murmur-style finaliser.
  let h = 2166136261 >>> 0;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export class Rng {
  constructor(seed) { this.s = seed >>> 0; }
  next() { // [0, 1)
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); } // inclusive
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  weighted(items, wf) {
    let total = 0;
    for (const it of items) total += wf(it);
    let r = this.next() * total;
    for (const it of items) { r -= wf(it); if (r < 0) return it; }
    return items[items.length - 1];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export const streams = {
  floor: (seed, floor, reroll = 0) => new Rng(hash(seed, 'floor', floor, reroll)),
  spine: (seed, zone, reroll = 0) => new Rng(hash(seed, 'spine', zone, reroll)),
  tower: (seed, reroll = 0) => new Rng(hash(seed, 'tower', reroll)),
  life: (seed, lifeNo, floor) => new Rng(hash(seed, 'life', lifeNo, floor)),
  setpiece: (seed, floor, attempt) => new Rng(hash(seed, 'set', floor, attempt)),
};

// The cosmetic stream: explosions' looks, debris, camera kick direction,
// zombie death spins. Seeded from the clock once; gameplay never reads it.
export const cosmetic = new Rng((Date.now() ^ 0x5bd1e995) >>> 0);
