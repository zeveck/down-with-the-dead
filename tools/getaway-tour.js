// tools/getaway-tour.js: the getaway's screens, one screenshot each, with the
// text scanner (gamegen scan-text.js) run on every one. Debug hooks set the
// scenes; the fuse, Tune in and the board's page are real key presses.
// Before: playwright-cli eval "window.__tour = { size: '1280x720', touch: false, dir: '/abs/dir', scan: '/abs/scan-text.js' }"
// then:   playwright-cli run-code "$(cat tools/getaway-tour.js)"
async (page) => {
  const cfg = await page.evaluate(() => window.__tour);
  const out = [];
  const wait = (ms) => page.waitForTimeout(ms);
  const G = (fn, arg) => page.evaluate(fn, arg);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const fresh = async () => {
    await page.evaluate(() => { localStorage.clear(); });
    await page.reload(); await wait(4500);
    if (cfg.touch) { // the game's own way into touch mode: a real touch
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 150, id: 1 }] }); await wait(120);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(500);
    } else { await page.keyboard.press('Enter'); await wait(500); }
  };
  const shot = async (name, note = '') => {
    await page.screenshot({ path: `${cfg.dir}/${name}-${cfg.size}.png` });
    let bad = [];
    if (cfg.scan) {
      if (!(await page.evaluate(() => typeof window.__scanText === 'function'))) await page.addScriptTag({ path: cfg.scan });
      const s = await page.evaluate(() => window.__scanText());
      bad = (Array.isArray(s) ? s : s.findings || []).filter(Boolean);
    }
    const st = await G(() => ({ screen: window.__game.state().screen, air: window.__game.convoy ? (() => { try { return window.__game.convoy().onAir; } catch { return null; } })() : null }));
    out.push(`${name}: ${st.screen}${st.air ? ` ON AIR ${st.air.id}${st.air.tag ? ` [${st.air.tag}]` : ''} voiced=${st.air.voiced} static=${st.air.static} pages=${st.air.pages}` : ''}${note ? ' ' + note : ''}${bad.length ? ' SCAN ' + JSON.stringify(bad).slice(0, 400) : ''}`);
  };
  await fresh();
  out.push(`touch=${await G(() => document.body.classList.contains('touch'))} view=${JSON.stringify(await G(() => { const v = window.__game.view(); return [v.W, +v.scale.toFixed(2)]; }))}`);

  // ---- the Roof: the first fragment (static), then a clear line
  await G(() => { window.__game.newTower({ seed: 555, height: 25 }); }); await wait(1500);
  await shot('roof-fragment');
  await G(() => { const g = window.__game, T = window.__app.tower; g.powerLanding(5); T.convoy.boardShown = true; g.bankParts(['part-1']); g.roofArrival({ kind: 'alive', stowed: ['part-1'] }); }); await wait(1500);
  await shot('roof-line-stowed');
  // Continue: nothing replays
  await G(() => { window.__game.hush(); window.__app.toRoof(); }); await wait(900);
  await shot('roof-continue-silent', `(log ${JSON.stringify(await G(() => window.__game.convoy().air.log.map((l) => l.id)))})`);
  // a dedication after a death
  await G(() => { const g = window.__game, T = window.__app.tower; const c = T.crew[0]; c.status = 'dead'; g.roofArrival({ kind: 'death', crewId: c.id }); }); await wait(1500);
  await shot('roof-dedication');

  // ---- the Convoy board: static, by itself after the reveal (reveal-2), both pages, a Tall tower's three rows
  await G(() => { window.__app.slot.convoy.met = false; window.__game.newTower({ seed: 555, height: 25 }); }); await wait(600);
  await G(() => { window.__game.hush(); window.__game.openBoard(0); }); await wait(700);
  await shot('board-static'); // a slot that has never met her: static, her portrait frame too
  await G(() => { const g = window.__game, T = window.__app.tower; window.__app.slot.convoy.met = false; g.powerLanding(5, false); T.convoy.revealed = true; T.convoy.firstMeet = true; window.__app.slot.convoy.met = true; g.roofArrival({ kind: 'alive' }); }); await wait(1800);
  await shot('board-auto-reveal2');
  await G(() => { window.__game.hush(); window.__game.newTower({ seed: 7919 + 50, height: 50 }); }); await wait(500);
  await G(() => { const g = window.__game, T = window.__app.tower; g.hush(); g.powerLanding(5); g.powerLanding(10); T.deepest = 12; T.convoy.boardShown = true; g.bankParts(['part-0']); T.convoy.known['part-1'] = 3; T.convoy.known['part-2'] = 2; T.convoy.known['part-3'] = 1; window.__app.slot.convoy.saved = 31; window.__app.slot.convoy.best.short = { people: 20, vehicles: 2, of: 2 }; g.openBoard(0); }); await wait(700);
  await shot('board-convoy');
  await page.keyboard.press('ArrowRight'); await wait(300);
  await shot('board-convoy-slot2');
  await page.keyboard.press('e'); await wait(500);
  await shot('board-stats');

  // ---- in play: the reveal at the first fuse, a stow with the hatch and the plate, Tune in
  await G(() => { const g = window.__game; g.hush(); window.__app.slot.convoy.met = false; g.newTower({ seed: 555, height: 25 }); g.god(true); g.gotoLanding(10, 30); const f = window.__app.play.floor; for (const d of f.doors) if (d.kind === 'door') { d.state = 'open'; d.panel.off = true; d.swing = 1; } f.zombies.length = 0; g.giveParts(['part-0']); g.step(20); }); await wait(700);
  const side = await G(() => { const f = window.__app.play.floor, lr = f.landingRoom; return f.hero.x < lr.x0 ? 1 : -1; });
  await page.keyboard.down(side > 0 ? 'd' : 'a'); await wait(700); await page.keyboard.up(side > 0 ? 'd' : 'a'); await wait(350);
  await shot('play-stow-hatch-plate', `(${JSON.stringify(await G(() => ({ toasts: window.__game.state().toasts, plate: window.__game.state().plate, sup: window.__game.state().supplies.carried })))})`);
  await G(() => { const g = window.__game, f = window.__app.play.floor; const fz = f.features.find((q) => q.t === 'fuse'); g.place(fz.x); g.step(3); }); await wait(200);
  await page.keyboard.press('w'); await wait(700);
  await shot('play-fuse-toasts', `(${JSON.stringify(await G(() => window.__game.state().toasts))})`); // the fuse's toasts show at once, under her strip when she is on
  await wait(3500); // (she waits for the rescued survivor's line)
  await shot('play-reveal-at-fuse');
  await wait(5200);
  await shot('play-reveal-page3');
  await G(() => { const g = window.__game; g.hush(); const r = g.radios()[0]; g.gotoRadio(0, -34); window.__app.play.floor.zombies.length = 0; g.step(30); }); await wait(700);
  await shot('play-radio-prop');
  await G(() => { const g = window.__game; const r = g.radios()[0]; g.place(r.x - 8); g.step(5); }); await wait(200);
  await page.keyboard.press('w'); await wait(550);
  await shot('play-tuning-ring');
  await wait(1300);
  await shot('play-tuned-tip');
  await G(() => { const g = window.__game; g.hush(); g.gotoPart(1, -36); window.__app.play.floor.zombies.length = 0; g.step(30); }); await wait(600);
  await shot('play-part-art');

  // a second part stowed after the reveal: her ready line, the toasts under her strip, the plate under them (nothing hidden, nothing jumps)
  await G(() => { const g = window.__game, T = window.__app.tower; g.hush(); T.convoy.revealed = true; window.__app.slot.convoy.met = true; g.gotoLanding(10, 30); const f = window.__app.play.floor; for (const d of f.doors) if (d.kind === 'door') { d.state = 'open'; d.panel.off = true; d.swing = 1; } f.zombies.length = 0; g.giveParts(['part-1']); g.step(10); }); await wait(300);
  { const side2 = await G(() => { const f = window.__app.play.floor, lr = f.landingRoom; return f.hero.x < lr.x0 ? 1 : -1; });
    await page.keyboard.down(side2 > 0 ? 'd' : 'a'); await wait(450); await page.keyboard.up(side2 > 0 ? 'd' : 'a'); await wait(120);
    await shot('play-stow-revealed-first', `(${JSON.stringify(await G(() => ({ toasts: window.__game.state().toasts, plateY: window.__app.play.plate?.y })))})`);
    await wait(900);
    await shot('play-stow-revealed', `(${JSON.stringify(await G(() => ({ toasts: window.__game.state().toasts, plateY: window.__app.play.plate?.y })))})`); }
  // the map: a level-3 spanner in the room the hero stands in, and a level-2 "spanner ?" in a room already seen and busy
  await G(() => { const g = window.__game; g.hush(); window.__app.mapFlash = null; g.newTower({ seed: 555, height: 25 }); g.god(true); g.gotoPart(0, -20); const f = window.__app.play.floor; g.reveal(f.n); f.zombies.forEach((z) => { z.asleep = true; z.aware = false; }); g.step(10); }); await wait(300);
  await page.keyboard.press('Tab'); await wait(700);
  await shot('map-part-you-room');
  await page.keyboard.press('Tab'); await wait(300);
  await G(() => { const g = window.__game, T = window.__app.tower; const p = T.gen.parts[1]; g.reveal(p.n); T.convoy.known[p.id] = 2; g.goto(p.n, p.room === 0 ? 1 : 0); g.step(5); }); await wait(300);
  await page.keyboard.press('Tab'); await wait(700);
  await shot('map-part-level2-seen-room');
  await page.keyboard.press('Tab'); await wait(300);
  // a risen body carrying a part: the spanner over it
  await G(() => { const g = window.__game; g.hush(); g.newTower({ seed: 555, height: 25 }); g.god(true); const d = g.dieWithParts(7, 2); g.goto(7, d.room); const f = window.__app.play.floor; f.zombies = f.zombies.filter((z) => z.risenOf); for (const z of f.zombies) { z.asleep = true; z.aware = false; } g.reveal(7); g.place(d.x - 44, d.room); g.step(20); }); await wait(700);
  await shot('play-risen-spanner');
  await G(() => { const g = window.__game, f = window.__app.play.floor; const z = f.zombies.find((q) => q.risenOf); const it = f.fd.rooms[f.roomAt(z.x)]; g.place(z.x - 18, it.i); g.step(10); }); await wait(300);
  await shot('play-risen-spanner-close', `(use ${await G(() => window.__game.state().hero.use)})`);
  // the Street doors with the convoy short: a hold, its prompt naming what's short
  await G(() => { const g = window.__game; g.hush(); g.goto(25); const f = window.__app.play.floor; f.zombies.length = 0; f.horde = null; const ex = f.features.find((q) => q.t === 'exit'); g.place(ex.x); g.step(5); }); await wait(500);
  await shot('play-street-doors-hold', `(${JSON.stringify(await G(() => ({ use: window.__game.state().hero.use, hold: !!window.__app.play.floor.hero.useTarget?.hold, touch: document.querySelector('#btn-use, .btn-use, [data-act=use]')?.textContent || null })))})`);

  // ---- her reveal cut short in play: on the next Roof she says it again, and when it has played through the board opens
  await G(() => { const g = window.__game; g.hush(); window.__app.slot.convoy.met = false; g.newTower({ seed: 555, height: 25 }); }); await wait(400);
  await G(() => { const g = window.__game; g.hush(); g.powerLanding(5, false); g.roofArrival({ kind: 'alive' }); }); await wait(1600);
  await shot('roof-reveal-again', `(${JSON.stringify(await G(() => ({ revealed: window.__app.tower.convoy.revealed, met: window.__app.slot.convoy.met })))})`);
  await wait(15200);
  await shot('roof-reveal-then-board', `(${JSON.stringify(await G(() => ({ revealed: window.__app.tower.convoy.revealed, met: window.__app.slot.convoy.met, boardShown: window.__app.tower.convoy.boardShown })))})`);
  // a slot that has met her, a new tower, no landing yet: the rows and the floor ranges, "out of range"
  await G(() => { const g = window.__game; g.hush(); g.newTower({ seed: 556, height: 25 }); }); await wait(400);
  await G(() => { const g = window.__game; g.hush(); g.openBoard(0); }); await wait(600);
  await shot('board-later-tower', `(met ${await G(() => window.__app.slot.convoy.met)})`);
  // Tower Select with a best convoy under a height
  await G(() => { const a = window.__app; window.__game.hush(); a.slot.towersBeaten.short = 2; a.slot.convoy.best.short = { people: 8, vehicles: 1, of: 2 }; a.slot.towersBeaten.tall = 1; a.slot.convoy.best.tall = { people: 59, vehicles: 3, of: 3 }; a.slot.firstGameDone = true; a.towerSelect(); }); await wait(700);
  await shot('tower-select-best');

  // ---- the convoy scene: on foot, partial, full (Short), full (Tall, the bus), and a tower from before the getaway
  const scene = async (name, setup, shots) => {
    await G(() => { window.__game.hush(); });
    await G(setup); await wait(300);
    let t0 = 0;
    for (const [at, tag] of shots) { await wait(Math.max(0, (at - t0) * 1000)); t0 = at; await shot(`${name}-${tag}`, `(${JSON.stringify(await G(() => window.__game.scene()))})`); }
  };
  await scene('scene-foot', () => { const g = window.__game; g.newTower({ seed: 555, height: 25 }); g.powerLanding(5); g.winNow(); }, [[1.5, 'start'], [5.5, 'boarding'], [11, 'tally']]);
  await page.keyboard.press('Enter'); await wait(1600);
  await shot('stats-foot');
  await scene('scene-partial', () => { const g = window.__game; g.newTower({ seed: 555, height: 25 }); g.powerLanding(5); g.bankParts(['part-0']); g.winNow(); }, [[1.2, 'start'], [3.2, 'boarding'], [6.2, 'rolling'], [14, 'tally']]);
  await scene('scene-full', () => { const g = window.__game; g.newTower({ seed: 555, height: 25 }); g.powerLanding(5); g.bankParts(); g.winNow(); }, [[2.6, 'ambulance'], [7.8, 'van'], [20, 'tally']]);
  await page.keyboard.press('Enter'); await wait(1600);
  await shot('stats-full');
  await scene('scene-tall-full', () => { const g = window.__game; g.newTower({ seed: 7919 + 50, height: 50 }); g.powerLanding(5); g.bankParts(); g.winNow(); }, [[15, 'bus-boarding'], [19.5, 'bus-rolling'], [26, 'tally']]);
  await scene('scene-tall-partial', () => { const g = window.__game; g.newTower({ seed: 7919 + 50, height: 50 }); g.powerLanding(5); g.bankParts(['part-0']); g.winNow(); }, [[4, 'needs']]);
  await scene('scene-old-tower', () => { const g = window.__game; g.newTower({ seed: 555, height: 25 }); g.oldTower(); g.winNow(); }, [[2, 'start'], [10.5, 'tally']]);

  // ---- an old tower's Roof (Tower stats, no strip), Tower Fallen with her sign-off
  await G(() => { const g = window.__game; g.hush(); g.newTower({ seed: 555, height: 25 }); g.oldTower(); }); await wait(900);
  await shot('roof-old-tower', `(buttons ${JSON.stringify(await G(() => window.__game.buttons().map((b) => b.label).filter((l) => /stats|Convoy/i.test(l))))})`);
  await G(() => { const g = window.__game; g.newTower({ seed: 555, height: 25 }); g.hush(); g.powerLanding(5); g.fallNow(); }); await wait(1700);
  await shot('fallen-signoff');

  // ---- How to play (the fuse box, the hatch, the radios)
  await G(() => { window.__game.hush(); window.__app.toTitle(); }); await wait(500);
  await G(() => { window.__app.open('howto'); }); await wait(900);
  await shot('howto');
  // ---- Sound Check: the Radio tab
  await G(() => { window.__game.hush(); window.__app.toTitle(); }); await wait(500);
  await G(() => { window.__app.open('soundCheck'); }); await wait(700);
  await G(() => { window.soundCheck.tab('Radio'); }); await wait(400);
  await shot('radio-tab', `(tabs ${JSON.stringify(await G(() => window.soundCheck.tabs()))})`);
  for (const [id, ms, name] of [['dj-reveal-1', 2500, 'radio-reveal'], ['dj-frag-1', 1500, 'radio-fragment'], ['dj-stow-2', 1200, 'radio-stow'], ['convoy-engine-bus', 900, 'radio-bus'], ['convoy-siren-whoop', 600, 'radio-siren'], ['convoy-pull-away', 1200, 'radio-pullaway'], ['convoy-tally-tick', 900, 'radio-tally-tick'], ['convoy-tally-hit', 500, 'radio-tally'], ['convoy-radio-tune', 700, 'radio-tune']]) {
    await G((i) => { window.soundCheck.press(i); }, id); await wait(ms); await shot(name);
  }
  out.push(`console errors: ${errors.length}${errors.length ? ' ' + JSON.stringify(errors.slice(0, 5)) : ''}`);
  return out.join('\n');
}
