// tools/replay-traversals.js: replays every recorded room traversal
// (design/solutions/room-*.json) in the browser, twice per case, through the
// game's own loop (window.__game.replayTraversal), and checks both runs end
// in the same state as each other and as the Node search recorded.
// Serve the project root (so ../design/solutions is reachable), open
// /game/, then:
//   playwright-cli -s=<s> eval "window.__replayFrom = 0; window.__replayCount = 9999"
//   playwright-cli -s=<s> run-code --filename tools/replay-traversals.js
// Progress: one line per file in window.__runLog (read it with eval while it runs).
async (page) => {
  const opts = await page.evaluate(() => ({ from: window.__replayFrom || 0, count: window.__replayCount || 9999, only: window.__replayOnly || null }));
  let files = await page.evaluate(() => fetch('../design/solutions/index.json').then((r) => r.json()));
  if (opts.only) files = files.filter((f) => f.includes(opts.only));
  files = files.slice(opts.from, opts.from + opts.count);
  await page.evaluate(() => { window.__runLog = window.__runLog || []; window.__replayFails = window.__replayFails || []; });
  // a replay started right after the page loads can beat the room data (towergen's templates are not in yet): wait until one works
  for (let k = 0; k < 20; k++) { const ok = await page.evaluate(() => { try { window.__game.newTower({ seed: 1, height: 10, first: false, mobs: 0 }); return true; } catch (e) { return false; } }); if (ok) break; await page.waitForTimeout(500); }
  let pass = 0, fail = 0;
  const t0 = Date.now();
  for (const fn of files) {
    const sol = await page.evaluate((f) => fetch('../design/solutions/' + f).then((r) => (r.ok ? r.json() : null)).catch(() => null), fn);
    if (!sol) { // an index entry with no file (stale): a failure, but the replay goes on
      fail++;
      await page.evaluate((l) => { window.__runLog.push(l); window.__replayFails.push(l); }, `${fn}: FAIL index entry has no file (stale)`);
      continue;
    }
    const res = [];
    for (let ci = 0; ci < sol.cases.length; ci++) {
      let a, b;
      try {
        a = await page.evaluate(([s, i]) => window.__game.replayTraversal(s, i), [sol, ci]);
        b = await page.evaluate(([s, i]) => window.__game.replayTraversal(s, i), [sol, ci]);
      } catch (e) { // the replay itself threw (e.g. a recorded vent grate no longer exists): a failure, the replay goes on
        res.push(`w${sol.cases[ci].w} FAIL threw: ${String(e.message).split('\n')[0]}`); fail++; continue;
      }
      const same = JSON.stringify(a.end) === JSON.stringify(b.end);
      const ok = same && a.match && b.match;
      res.push(`w${sol.cases[ci].w}${ok ? ' ok' : ` FAIL a=${JSON.stringify(a.end)} b=${JSON.stringify(b.end)} want=${JSON.stringify(sol.cases[ci].end)}`}`);
      if (ok) pass++; else fail++;
    }
    const line = `${fn}: ${res.join('; ')} (${((Date.now() - t0) / 1000).toFixed(0)} s)`;
    await page.evaluate((l) => { window.__runLog.push(l); if (/FAIL/.test(l)) window.__replayFails.push(l); }, line);
  }
  const sum = `replayed ${files.length} files: ${pass} cases matched twice, ${fail} failed`;
  await page.evaluate((l) => window.__runLog.push(l), sum);
  return sum;
}
