// Template usage per zone over N Skyscraper towers, rare-room rate per floor,
// and a stress run where each pinned (special) template is forced into its
// zone's pool to prove its geometry passes the current graph check.
//   node histo.mjs <project root> [N=500]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2];
const N = Number(process.argv[3] || 500);
const { generateTower } = await import(join(root, 'game/src/towergen.js'));
const { checkFloor } = await import(join(root, 'game/src/graph.js'));
const data = join(root, 'game/data');
const ids = JSON.parse(readFileSync(join(data, 'rooms/index.json'), 'utf8'));
const templates = ids.map((id) => JSON.parse(readFileSync(join(data, 'rooms', `${id}.json`), 'utf8')));
const handFloors = Object.fromEntries(['teach1', 'teach2', 'street'].map((id) => [id, JSON.parse(readFileSync(join(data, 'floors', `${id}.json`), 'utf8'))]));
const orig = new Set(JSON.parse(readFileSync(process.argv[4] || '/dev/null', 'utf8') || '[]'));

const count = Array.from({ length: 5 }, () => ({}));
const floorsPerZone = [0, 0, 0, 0, 0], rareFloors = [0, 0, 0, 0, 0], roomsPerZone = [0, 0, 0, 0, 0];
let maxRe = 0, totRe = 0;
for (let s = 1; s <= N; s++) {
  const tw = generateTower({ seed: s * 104729 + 3, height: 100, templates, handFloors });
  maxRe = Math.max(maxRe, tw.stats.maxFloorRerolls); totRe += tw.stats.floorRerollsTotal;
  for (let f = 1; f <= 100; f++) {
    const fd = tw.floors[f];
    if (fd.hand) continue;
    floorsPerZone[fd.zone]++;
    let rare = false;
    for (const r of fd.rooms) {
      count[fd.zone][r.tpl] = (count[fd.zone][r.tpl] || 0) + 1;
      roomsPerZone[fd.zone]++;
      if (templates.find((t) => t.id === r.tpl).rare) rare = true;
    }
    if (rare) rareFloors[fd.zone]++;
  }
}
console.log(`${N} Skyscraper towers; floor re-rolls: max ${maxRe}, total ${totRe}`);
for (let z = 0; z < 5; z++) {
  const tot = roomsPerZone[z];
  const pool = templates.filter((t) => (t.zones || []).includes(z + 1) && !t.special).map((t) => t.id);
  const rows = Object.entries(count[z]).sort((a, b) => b[1] - a[1]);
  console.log(`\nZone ${z + 1}: ${floorsPerZone[z]} floors, ${tot} rooms, rare room on ${(100 * rareFloors[z] / floorsPerZone[z]).toFixed(1)}% of floors`);
  for (const [id, n] of rows) console.log(`  ${(orig.size && !orig.has(id) ? '*' : ' ')}${id.padEnd(20)} ${String(n).padStart(6)}  ${(100 * n / tot).toFixed(1).padStart(5)}%  ${(n / floorsPerZone[z]).toFixed(2)}/floor`);
  const never = pool.filter((id) => !count[z][id]);
  if (never.length) console.log('  NEVER PICKED:', never.join(', '));
}

// Forced runs for pinned templates (not in the ordinary pool yet).
console.log('\nForced (pinned templates dropped into their zone pool at weight 6):');
for (const t of templates.filter((t) => t.special && t.pinFor)) {
  const forced = templates.map((u) => (u.id === t.id ? { ...u, special: false, weight: 6 } : u));
  let placed = 0, bad = 0, maxR = 0, err = 0;
  for (let s = 1; s <= 150; s++) {
    let tw;
    try { tw = generateTower({ seed: s * 31 + 7, height: 100, templates: forced, handFloors }); } catch (e) { err++; continue; }
    maxR = Math.max(maxR, tw.stats.maxFloorRerolls);
    for (let f = 1; f <= 100; f++) {
      const fd = tw.floors[f];
      placed += fd.rooms.filter((r) => r.tpl === t.id).length;
      if (!checkFloor(fd).ok) bad++;
    }
  }
  console.log(`  ${t.id.padEnd(16)} placed ${placed} times, floors failing check ${bad}, tower errors ${err}, max floor re-rolls ${maxR}`);
}
