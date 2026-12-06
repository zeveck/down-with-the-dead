// mapicons.js: the tower map's pixel icons, drawn in code at 1x (desktop) or
// 2x (touch). Each is a small bitmap standing on (x, y): centred on x, its
// bottom row at y. The map, the black box extras and the map key share them.
import { rect, PAL } from './render.js';

export const COL = {
  awake: '#ff4a3a', boss: '#ff4ad8', asleep: '#7a9ae8', risen: '#c070ff', peek: 'rgba(255,74,58,0.55)',
  drum: PAL.orange, crate: PAL.green, food: '#ff8ab0', key: PAL.yellow, heavy: '#ff9a4a', survivor: '#9af06a',
  turret: '#b8c0d0', turretOff: '#5a6070', uv: PAL.violet, laser: '#ff3030', vent: '#9aa0b0',
  part: '#9ae8ff',
  down: PAL.green, up: '#d8a840', elevator: PAL.cyan, shaft: '#8a8f9c', hero: PAL.yellow, death: PAL.white,
};

// '#' = the colour, 'o' = a dark detail (eye, slot), '*' = a bright detail
const ICONS = {
  shambler: ['.#.', '###', '#.#', '#.#'],
  runner: ['..##', '.##.', '##..', '#..#'],
  screamer: ['#.#.#', '.###.', '..o..', '.#.#.'],
  bloater: ['.###.', '#####', '##o##', '#####', '.#.#.'],
  brute: ['#.#.#', '#####', '#####', '.###.', '##.##'],
  crawler: ['.##..', '#####'],
  riot: ['##.#.', '##.##', '##.#.', '##.#.'],
  mascot: ['#...#', '#####', '##o##', '#####', '.#.#.'],
  exec: ['.#..', '###.', '.#.#', '.#.#'],
  janitor: ['.#..#', '###.#', '.#..#', '.#.##'],
  swarm: ['#.#.#', '#####'],
  boss: ['#.#.#', '#####', '#o#o#', '#####', '.###.'],
  risen: ['.#.', '###', '#.#', '#.#'],
  drum: ['###', 'ooo', '###'],
  crate: ['###', '#o#', '###'],
  food: ['.#.', '###', '.#.'],
  key: ['##', '#o', '##', '.#', '##'],
  heavy: ['####', '##o.', '#...'],
  survivor: ['.*.', '###', '.#.', '#.#'],
  turret: ['#####', '.#*#.', '..#..'],
  uv: ['###', '.*.'],
  death: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  landing: ['####', '#o##', '#o##', '####'],
  part: ['#.#', '###', '.#.', '.#.', '.#.'], // a spanner: a vehicle part (the getaway)
  // issue #7: a lift car with its doors and an arrow (the relay landing's elevator), and a broken one you drop down
  elevator: ['..*..', '.***.', '#####', '#o#o#', '#o#o#', '#####'],
  shaft: ['#####', '#o.o#', '#o.o#', '#####', '.***.', '..*..'],
  you: ['#####', '.###.', '..#..'], // the "you are here" pointer over the strip
};
export const ICON_KINDS = new Set(['shambler', 'runner', 'screamer', 'bloater', 'brute', 'crawler', 'riot', 'mascot', 'exec', 'janitor', 'swarm']);
export const iconSize = (k) => { const a = ICONS[k]; return a ? [a[0].length, a.length] : [3, 3]; };

// Draws icon k standing on (x, y) at scale s; top=true hangs it from y instead.
export function icon(k, x, y, s = 1, col = PAL.white, top = false) {
  const a = ICONS[k] || ICONS.shambler;
  const w = a[0].length, h = a.length;
  const x0 = Math.round(x - (w * s) / 2), y0 = Math.round(top ? y : y - h * s);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = a[j][i];
    if (c === '.') continue;
    rect(x0 + i * s, y0 + j * s, s, s, c === 'o' ? '#141018' : c === '*' ? '#ffffff' : col);
  }
  return w * s;
}

// Enemies in one room, spread so their icons never sit on top of each other.
export function spread(list, x0, x1, gap) {
  const out = list.slice().sort((a, b) => a.px - b.px);
  for (let i = 1; i < out.length; i++) if (out[i].px - out[i - 1].px < gap) out[i].px = out[i - 1].px + gap;
  // pushed past the room's end: slide the row back
  const over = out.length ? out[out.length - 1].px - (x1 - gap / 2) : 0;
  if (over > 0) for (const o of out) o.px = Math.max(x0 + gap / 2, o.px - over);
  return out;
}
