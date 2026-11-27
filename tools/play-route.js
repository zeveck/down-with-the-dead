// tools/play-route.js: plays the tower by real input. Each call is one
// playwright-cli run-code (it plays until a floor is done, a life ends, the
// tower ends, or its time slice runs out), so a whole tower is a loop of calls:
//
//   playwright-cli -s=<s> run-code "async page => { await page.addScriptTag({ path: 'tools/route-brain.js' }); }"
//   playwright-cli -s=<s> run-code --filename tools/play-route.js     (repeat until it returns DONE)
//
// Every key is a real keyboard press (page.keyboard.down / up) and every menu
// button a real 120 ms mouse press; the page is only read (state, the route,
// the brain's decision from tools/route-brain.js over the live floor).
// One line per floor or life to window.__runLog. Stops after 3 deaths in a
// row on the same floor (a finding), and on The Street or Tower Fallen.
// Between lives, at the Roof, it buys the Workshop's Extra heart, then the
// Medkit, when the slot can afford them (by clicks), then picks a survivor:
// a click on the healthiest one's crew card, then on "Send <Name>" (the Roof
// opens for every new game too, and takes a pick only once it has been up a moment).
async (page) => {
  // window.__routeLayout picks the keyboard layout the bot plays with:
  // 'wasd' (A/D, W use, S crouch, Space, J, K, L), 'arrows' (arrows, Up use,
  // Z, X, C, V), or the default mix (arrows to move, E use, Space, J, K, L).
  const LAYOUTS = {
    wasd: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', jump: 'Space', fire: 'KeyJ', kick: 'KeyK', use: 'KeyW', special: 'KeyL', swap: 'KeyQ' },
    arrows: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: 'KeyZ', fire: 'KeyX', kick: 'KeyC', use: 'ArrowUp', special: 'KeyV', swap: 'Slash' },
    mix: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: 'Space', fire: 'KeyJ', kick: 'KeyK', use: 'KeyE', special: 'KeyL', swap: 'KeyQ' },
  };
  const layout = (await page.evaluate(() => window.__routeLayout)) || 'mix';
  const KEY = LAYOUTS[layout] || LAYOUTS.mix;
  const ACT = { N: [], L: ['left'], R: ['right'], J: ['jump'], LJ: ['left', 'jump'], RJ: ['right', 'jump'], U: ['use'] };
  const held = new Set();
  // held by key (W is both Use and the held way up in the WASD layout)
  const setKeys = async (acts) => {
    const want = new Set(acts.map((a) => KEY[a]).filter(Boolean));
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  // a key left down by the last call (a run-code ends mid-hold) would stay
  // blocked through the floor change: let go of everything first
  for (const L of Object.values(LAYOUTS)) for (const k of Object.values(L)) await page.keyboard.up(k);
  const log = (line) => page.evaluate((l) => { (window.__runLog ||= []).push(l); }, line);
  const click = async (label) => {
    const b = await page.evaluate((l) => { const q = window.__game.buttons().find((x) => x.label === l) || window.__game.buttons().find((x) => x.label.startsWith(l)); return q ? window.__game.cssOf(q.x + q.w / 2, q.y + q.h / 2) : null; }, label);
    if (!b) return false;
    await page.mouse.move(b.x, b.y); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(350);
    return true;
  };
  const S = () => page.evaluate(() => {
    const s = window.__game.state(), r = window.__route ||= { fails: {}, last: null, mem: {}, t0: Date.now(), floorT0: Date.now(), floor: null, life: null };
    return { screen: s.screen, floor: s.floor, life: s.lifeNo, hero: s.heroId, hearts: s.hearts, deepest: s.deepest, won: s.towerWon, fallen: s.towerFallen, wallet: s.wallet, kit: s.unlocks.kit, route: { ...r, mem: undefined } };
  });
  const budget = Date.now() + 8.5 * 60 * 1000;
  let s = await S();
  if (!s.route.started) await page.evaluate(() => { window.__route.started = Date.now(); window.__runLog ||= []; });
  while (Date.now() < budget) {
    s = await S();
    if (s.won || s.screen === 'street') { await setKeys([]); await log(`THE STREET: tower won (deepest ${s.deepest}, life ${s.life}) at ${((Date.now() - s.route.started) / 60000).toFixed(1)} min`); return 'DONE won'; }
    if (s.fallen || s.screen === 'fallen') {
      await setKeys([]);
      const why = await page.evaluate(() => window.__app.tower?.lastSummary);
      if (why && s.route.floor !== null) await log(`floor ${why.floor} life ${s.route.life} ${why.hero}: DIED (${why.killer}) at ${((Date.now() - s.route.started) / 60000).toFixed(1)} min`);
      await log(`TOWER FALLEN at floor ${s.deepest}`); return 'DONE fallen';
    }
    if (s.screen === 'play') {
      // the floor or life changed since the last decision: a log line
      const r = s.route;
      if (r.floor !== s.floor || r.life !== s.life) {
        const t = ((Date.now() - r.started) / 60000).toFixed(1);
        if (r.floor !== null && r.life === s.life) await log(`floor ${r.floor} life ${r.life} ${r.hero} [${layout} keys]: cleared at ${t} min (${((Date.now() - r.floorT0) / 1000).toFixed(0)} s on the floor)`);
        await page.evaluate(([f, l, h]) => Object.assign(window.__route, { floor: f, life: l, hero: h, floorT0: Date.now() }), [s.floor, s.life, s.hero]);
        if (r.floor !== null && r.life === s.life) { await setKeys([]); return `floor ${r.floor} done`; }
      }
      // a quick inner loop: one page read per decision (fast enough to time a jump),
      // back to the outer loop on a screen, floor or life change, or for a clip
      let d;
      for (let q = 0; q < 60; q++) {
        d = await page.evaluate(([fl, li]) => {
          const app = window.__app, f = app.play && app.play.floor;
          if (!f || app.screen !== app.play) return { keys: [], why: 'not playing', out: true };
          if (f.n !== fl || app.tower.lifeNo !== li) return { keys: [], why: 'floor change', out: true };
          if (app.play.trans || app.play.dying) return { keys: [], why: 'busy' };
          const h = f.hero;
          let path = window.__game.route();
          if (h.state === 'vent' && path) path = [`v${h.ventIdx}`, ...path.slice(path.indexOf(`v${h.ventIdx}`) + 1)];
          if (h.state !== 'normal' && h.state !== 'vent') path = null;
          const out = window.__routeBrain(f, path, window.__route.mem, (tpl, edge, kind) => (window.__clips || {})[`${tpl}-${edge}-${kind}`] || null);
          window.__route.why = out.why;
          return { keys: out.keys, clip: out.clip ? out.clip.steps : null, why: out.why };
        }, [s.floor, s.life]);
        if (d.out || d.clip) break;
        await setKeys(d.keys);
        await page.waitForTimeout(8);
      }
      if (d.clip) {
        // a recorded traversal clip, as timed real key holds (one 6-frame chunk = 100 ms)
        for (const [k, n] of d.clip) { await setKeys(ACT[k]); await page.waitForTimeout(n * 1000 / 60); }
        await setKeys([]);
      }
      continue;
    }
    await setKeys([]);
    if (s.screen === 'signalLost') {
      const r = s.route;
      const n = r.floor;
      r.fails[n] = (r.fails[n] || 0) + 1;
      await page.evaluate(([n, c]) => { window.__route.fails[n] = c; window.__route.floor = null; window.__route.mem = {}; }, [n, r.fails[n]]);
      const why = await page.evaluate(() => window.__app.tower.lastSummary?.killer);
      await log(`floor ${n} life ${r.life} ${r.hero}: DIED (${why}) at ${((Date.now() - r.started) / 60000).toFixed(1)} min`);
      const streak = r.lastDeathFloor === n ? (r.streak || 1) + 1 : 1;
      await page.evaluate(([n, k]) => { window.__route.lastDeathFloor = n; window.__route.streak = k; }, [n, streak]);
      if (streak >= 3) { await log(`STOP: 3 deaths in a row on floor ${n}`); return 'DONE stuck'; }
      // Signal Lost waits for a fresh press once its prompt shows (~1.2 s)
      await page.waitForFunction(() => window.__app.screen?.gate?.armed || window.__app.screen?.name !== 'signalLost', null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(200);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(600);
      return `died on floor ${n}`;
    }
    if (s.screen === 'map') { await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(400); continue; } // the first-death tip takes a press once its prompt shows (1 s): repeats until it does
    if (s.screen === 'roof') {
      await page.waitForTimeout(900); // the Roof takes presses once it has been up 0.6 s
      const wantHeart = !s.kit.heart && s.wallet >= 340, wantMed = s.kit.heart && !s.kit.medkit && s.wallet >= 100; // the Workshop's prices (workshop.js)
      if (wantHeart || wantMed) {
        await click('Workshop');
        await click('Kit');
        await click(wantHeart ? 'Extra heart' : 'Medkit');
        const ok = await click('Buy');
        await log(`Workshop: ${wantHeart ? 'Extra heart' : 'Medkit'} ${ok ? 'bought' : 'NOT bought'} (${s.wallet} supplies)`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(500);
        continue;
      }
      // pick who goes: the healthiest ready survivor (the next in line on a tie)
      await page.waitForTimeout(500);
      const who = await page.evaluate(() => { const rd = window.__app.tower.ready(); return rd.reduce((b, c) => (c.hearts > b.hearts ? c : b), rd[0])?.name; });
      if (who) { await click(who); await log(`Roof: picked ${who}`); }
      if (!(await click(`Send ${who}`))) await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
      continue;
    }
    if (s.screen === 'workshop' || s.screen === 'crewCard' || s.screen === 'pause') { await page.keyboard.press('Escape'); await page.waitForTimeout(400); continue; }
    // the elevator ride, the roof-door walk, screen changes: wait
    await page.waitForTimeout(200);
  }
  await setKeys([]);
  return 'time slice over';
}
