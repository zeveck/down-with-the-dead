// tools/screen-tour.js: opens every screen and what its buttons open, by real
// presses (a 120 ms mouse click, or a 120 ms touch on touch sessions), takes a
// screenshot of each into design/screenshots/<screen>-<size>.png, and runs the
// text scanner (gamegen scan-text.js) at each. Debug hooks only set the scene
// (a tower to stand on, a death); every screen change is a real press.
// Before: playwright-cli eval "window.__tour = { size: 'desktop-1280x720', touch: false, dir: '/abs/path/design/screenshots', scan: '/abs/scan-text.js' }"
async (page) => {
  const cfg = await page.evaluate(() => window.__tour);
  const out = [];
  const wait = (ms) => page.waitForTimeout(ms);
  const scr = () => page.evaluate(() => window.__game.state().screen);
  let cdp = null;
  const press = async (label, after = 500) => {
    const b = await page.evaluate((l) => { const bs = window.__game.buttons(); const q = bs.find((x) => x.label === l) || bs.find((x) => x.label.startsWith(l)); return q ? window.__game.cssOf(q.x + q.w / 2, q.y + q.h / 2) : null; }, label);
    if (!b) { out.push(`NO BUTTON "${label}" on ${await scr()}: ${JSON.stringify(await page.evaluate(() => window.__game.buttons().map((x) => x.label)))}`); return false; }
    if (cfg.touch) {
      cdp ||= await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x, y: b.y, id: 1 }] });
      await wait(120);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await page.mouse.move(b.x, b.y); await page.mouse.down(); await wait(120); await page.mouse.up(); }
    await wait(after);
    return true;
  };
  const back = async () => { if (!(await press('Back', 500))) { await page.keyboard.press('Escape'); await wait(500); } };
  const shot = async (name) => {
    const file = `${cfg.dir}/${name}-${cfg.size}.png`;
    await page.screenshot({ path: file });
    if (!(await page.evaluate(() => typeof window.__scanText === 'function'))) await page.addScriptTag({ path: cfg.scan });
    const s = await page.evaluate(() => window.__scanText());
    const bad = (Array.isArray(s) ? s : s.findings || []).filter(Boolean);
    const small = cfg.touch ? await page.evaluate(() => window.__game.buttons().filter((b) => { const a = window.__game.cssOf(b.x, b.y), z = window.__game.cssOf(b.x + b.w, b.y + b.h); return z.y - a.y < 43.5; }).map((b) => b.label)) : [];
    out.push(`${name}: ${await scr()}${bad.length ? ' SCAN ' + JSON.stringify(bad) : ''}${small.length ? ' SMALL ' + JSON.stringify(small) : ''}`);
  };
  // ---- title and everything it opens
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload(); await wait(4500);
  await shot('title-press');
  if (cfg.touch) await press('__none__', 0) || (await (async () => { cdp ||= await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 150, id: 1 }] }); await wait(120); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); })());
  else await page.keyboard.press('Enter');
  await wait(600);
  await shot('title');
  // (Load shows only once something is saved)
  if (await press('Load')) { await shot('load-empty'); await back(); } else out.pop();
  await press('Settings'); await shot('settings');
  await press('Credits'); await shot('credits'); await back();
  await press('How to play', 900); await shot('howto'); await press('Got it');
  // Settings > Controls: the presets, then back to both layouts
  await press('Controls', 700); await shot('controls');
  await press('Arrows', 400); await shot('controls-arrows');
  await press('Both', 400); await back();
  // Sound Check lives in Settings (request 22): every tab from there
  await press('Sound Check', 900); await shot('settings-soundcheck');
  for (let i = 0; i < 7; i++) {
    const tab = await page.evaluate((i) => window.soundCheck.tabs()[i], i);
    const name = typeof tab === 'string' ? tab : tab.tab || tab.name || String(i);
    await press(name, 400);
    // a real press on the tab's first pad
    const pad = await page.evaluate(() => { const b = window.__game.buttons().find((x) => x.id && /^pad/.test(x.id)) || window.__game.buttons().find((x) => !/^(Music|Guns|Booms|Zombies|Crew|Doors|UI|Back|Shuffle|Chain|Stop|Play|Unmute)/.test(x.label)); return b ? b.label : null; });
    if (pad) await press(pad, 700);
    await shot(`soundcheck-${i}-${name.split(' ')[0]}`);
  }
  await back(); await back();
  // ---- New Game: the Roof first (pick who goes), the run to the stairwell door, floor 1
  await press('New Game', 1200);
  await shot('roof-first');
  await press('Mags', 400); await shot('roof-pick');
  await press('Send', 1300); await shot('roof-send-out');
  for (let i = 0; i < 30 && (await scr()) !== 'play'; i++) await wait(100);
  await wait(2300);
  await shot('newgame-floor1');
  await page.keyboard.press('Escape'); await wait(600);
  await shot('pause');
  await press('Map', 800); await shot('map'); await back();
  await press('How to play', 800); await shot('pause-howto'); await press('Got it');
  await press('Settings', 600); await shot('pause-settings'); await back();
  // the controls hint toggles from the pause menu (and with H)
  await press('Show controls', 400); await shot('pause-hint-toggled'); await press('Show controls', 400);
  await press('Resume', 600);
  await wait(500); await shot('hint-strip');
  // ---- a death: Signal Lost, the first-death map tip, the Roof
  await page.evaluate(() => window.__game.kill()); await wait(1200);
  await shot('signal-lost');
  // Signal Lost and the first-death tip each wait for a fresh press once their prompt shows
  const cont = async () => { if (cfg.touch) { cdp ||= await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 150, id: 1 }] }); await wait(120); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else await page.keyboard.press('Enter'); };
  await wait(600); await cont(); await wait(1600); await shot('first-death-map');
  await cont();
  for (let i = 0; i < 20 && (await scr()) !== 'roof'; i++) { await wait(300); if (i % 4 === 3 && (await scr()) !== 'roof') await cont(); }
  await wait(900); await shot('roof');
  await press('Crew card', 700); await shot('crew-card'); await back();
  await press('Workshop', 800);
  await page.evaluate(() => window.__game.give(3000));
  for (const t of ['Weapons', 'Crew', 'Sensors', 'Overload', 'Kit']) {
    await press(t, 400);
    const first = await page.evaluate(() => { const b = window.__game.buttons().find((x) => x.cat); return b ? b.label : null; });
    if (first) { await press(first, 300); await press('Buy', 700); }
    await shot(`workshop-${t.toLowerCase()}`);
  }
  await back();
  await press('Crew card', 700); await shot('crew-card-alt'); await back();
  await press('Tower stats', 500); await shot('tower-stats'); await page.keyboard.press('Escape'); await wait(300);
  if (cfg.touch) { cdp ||= await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 150, id: 1 }] }); await wait(120); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(300); }
  await press('Map', 800); await shot('roof-map'); await back();
  // ---- the crew falls: Tower Fallen, then Tower Select
  for (let i = 0; i < 12; i++) {
    const s = await scr();
    if (s === 'fallen') break;
    if (s === 'roof') { await wait(700); await press('Send', 3400); continue; }
    if (s === 'play') { await page.evaluate(() => window.__game.kill()); await wait(1500); continue; }
    if (s === 'signalLost' || s === 'map') { await wait(1300); await page.keyboard.press('Enter'); await wait(700); continue; }
    await wait(800);
  }
  await wait(800); await shot('tower-fallen');
  await press('New tower', 1200); await shot('tower-select');
  await press('Tall', 300); await shot('tower-select-tall');
  out.push('buttons on tower select: ' + JSON.stringify(await page.evaluate(() => window.__game.buttons().map((b) => b.label))));
  return out.join('\n');
}
