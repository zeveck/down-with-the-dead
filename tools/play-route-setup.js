// tools/play-route-setup.js: run once in the page before tools/play-route.js:
// loads the route brain and the recorded traversal clips (design/solutions).
// Serve the project root and open /game/ so ../design and ../tools are reachable.
async (page) => {
  await page.addScriptTag({ url: '../tools/route-brain.js' });
  await page.addScriptTag({ url: '../tools/boss-brain.js' }); // boss floors: the fight inside the arena
  const n = await page.evaluate(async () => {
    const idx = await fetch('../design/solutions/index.json').then((r) => r.json());
    window.__clips = {};
    await Promise.all(idx.map(async (fn) => { const s = await fetch('../design/solutions/' + fn).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!s) return; window.__clips[`${s.template}-${s.edge}-${s.kind}`] = s; }));
    // the getaway's waypoint mode (window.__routeParts): the game's own graph.js, to route to a part or the hatch
    window.__graph = await import(new URL('src/graph.js', location.href).href);
    return Object.keys(window.__clips).length;
  });
  return `brain ${typeof (await page.evaluate(() => typeof window.__routeBrain))}, ${n} clips`;
}
