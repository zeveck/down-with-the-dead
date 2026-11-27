// Static checks + text preview of every room template.
//   node validate.mjs <project root> [--preview] [ids...]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2];
const { layoutRoom } = await import(join(root, 'game/src/towergen.js'));
const rooms = join(root, 'game/data/rooms');
const manifest = JSON.parse(readFileSync(join(root, 'game/assets/env-manifest.json'), 'utf8'));
const ids = JSON.parse(readFileSync(join(rooms, 'index.json'), 'utf8'));
const want = process.argv.slice(3).filter((a) => !a.startsWith('--'));
const preview = process.argv.includes('--preview');
const errs = [];
const pos = (it, w, iw = 0) => (it.a === 'l' ? it.x : it.a === 'r' ? w - it.x - iw : w / 2 + it.x - iw / 2);
for (const id of ids) {
  const t = JSON.parse(readFileSync(join(rooms, `${id}.json`), 'utf8'));
  if (t.id !== id) errs.push(`${id}: id mismatch`);
  if (want.length && !want.includes(id)) continue;
  if (t.w[0] % 16 || t.w[1] % 16 || t.w[0] < 96 || t.w[1] > 240) errs.push(`${id}: widths ${t.w}`);
  for (const p of t.props || []) if (p.art && !manifest.items[p.art]) errs.push(`${id}: art ${p.art} not in manifest`);
  if ((t.grates || []).length && !t.vent) errs.push(`${id}: grates without vent`);
  for (const w of [t.w[0], t.w[1]]) {
    for (const p of t.props || []) {
      const x = pos(p, w, p.w);
      if (x < 4 || x + p.w > w - 4) errs.push(`${id} w${w}: prop ${p.t} out of room (${x}..${x + p.w})`);
      if (p.solid) errs.push(`${id}: solid prop (needs edges)`);
    }
    const pts = [...(t.spawns || []).map((s) => ['spawn', s]), ...(t.loot || []).map((s) => ['loot', s]), ...(t.drums || []).map((s) => ['drum', s])];
    for (const extra of ['lasers', 'glassShards', 'tanks']) for (const s of t[extra] || []) pts.push([extra, s]);
    for (const k of ['cameras', 'gunLocker', 'blueprints', 'keySpot', 'heavy', 'survivor', 'chargingBay', 'coffin']) if (t[k]) pts.push([k, t[k]]);
    for (const u of t.uvLamps || []) { pts.push(['uv', u]); for (const s of u.switches) pts.push(['uvSwitch', s]); }
    for (const u of t.turrets || []) { pts.push(['turret', u]); pts.push(['turretBox', u.box]); }
    for (const u of t.lockdowns || []) { pts.push(['lockdown', u]); for (const s of u.switches) pts.push(['ldSwitch', s]); }
    for (const [k, s] of pts) { const x = pos(s, w); if (x < 6 || x > w - 6) errs.push(`${id} w${w}: ${k} at ${x} out of room`); }
    // drums apart from each other >= 20 and away from spawns? (chain is fine) ; UV switches outside cone
    for (const u of t.uvLamps || []) { const c = pos(u, w); for (const s of u.switches) if (Math.abs(pos(s, w) - c) < (u.cone || 40) / 2 + 4) errs.push(`${id} w${w}: UV switch inside cone`); }
    const lay = layoutRoom(t, 0, w, false);
    const free = lay.free.reduce((a, [s0, s1]) => a + Math.max(0, s1 - s0), 0);
    if (preview) {
      const N = w / 4;
      const rows = [];
      const row = () => Array(N).fill(' ');
      const top = row(); if (t.vent) top.fill('=');
      for (const g of lay.grates) top[Math.floor(g / 4)] = 'G';
      rows.push(top);
      const H = 6; const grid = Array.from({ length: H }, row);
      for (const p of lay.props) { const hh = Math.min(H, Math.max(1, Math.round(p.h / 15))); for (let x = Math.floor(p.x0 / 4); x < Math.ceil(p.x1 / 4); x++) for (let y = H - hh; y < H; y++) grid[y][x] = p.decor ? ':' : p.solid ? '#' : (p.t[0]); }
      rows.push(...grid);
      const fl = row().fill('_');
      for (const [s0, s1] of lay.free) for (let x = Math.ceil(s0 / 4); x <= Math.floor(s1 / 4) && x < N; x++) fl[x] = '.';
      for (const x of lay.spawns) fl[Math.floor(x / 4)] = 'z';
      for (const l of lay.loot) fl[Math.floor(l.x / 4)] = l.k === 'snack' ? 's' : l.k === 'medkit' ? '+' : '$';
      for (const x of lay.drums) fl[Math.floor(x / 4)] = 'D';
      rows.push(fl);
      console.log(`\n${id} (${t.kind}, zones ${t.zones || '-'}, w${w}, free ${free}px${t.special ? ', special' : ''})`);
      for (const r of rows) console.log('|' + r.join('') + '|');
    }
  }
}
console.log(errs.length ? errs.join('\n') : 'static checks OK');
