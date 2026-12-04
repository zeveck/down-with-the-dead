// newcomers.js: rescued survivors who aren't one of your heroes. A rescue (or
// a second pick of the same type in the starting crew) whose type is a hero
// already in this tower's crew, or a type you haven't met as a person, is a
// newcomer: their own name, voice and lines (a persona), a recoloured look of
// the type's sprites, and the type's whole kit. DOM-free; the recolour itself
// is in sprites.js (lookPixels below is the shared pixel code).
import { HEROES, SECRET } from './crew.js';
import { hash } from './rng.js';

// How each hero type's sprite reads (a persona only goes on a type it fits).
export const TYPE_READ = { deuce: 'm', kaboom: 'm', mags: 'f', whisper: 'f', patch: 'f' };

// 16 personas: an original name, a voice (audio/vo/newcomer-<id>-<kind>.mp3), 3 spoken
// lines and 2 text-only quips (after a big moment).
export const PERSONAS = {
  lou: { name: 'Big Lou', read: 'm', bio: 'Retired boxer', lines: { out: 'Ding ding. Round one.', rescued: 'Still got my left hook.', overload: 'Down for the count!' }, quips: ['Ding! Next round.', 'Still undefeated.'] },
  tex: { name: 'Tex', read: 'm', bio: 'Long-haul trucker', lines: { out: 'Ten-four. Rolling out.', rescued: "Breaker breaker, I'm free!", overload: 'Hammer down, baby!' }, quips: ['Smooth road.', 'Over and out.'] },
  benny: { name: 'Benny', read: 'm', bio: 'Pizza courier', lines: { out: 'Hot delivery, coming down!', rescued: 'Did somebody order a rescue?', overload: 'Extra cheese, extra boom!' }, quips: ["Tip's appreciated.", 'Delivered hot.'] },
  gus: { name: 'Gus', read: 'm', bio: 'Night-shift janitor', lines: { out: 'Graveyard shift. Figures.', rescued: 'I just mopped there.', overload: 'Clean-up on every aisle!' }, quips: ["Somebody's gotta clean this.", 'Overtime, at least.'] },
  marty: { name: 'Marty', read: 'm', bio: 'Nervous accountant', lines: { out: "This wasn't in my budget.", rescued: "I'd like to file a complaint.", overload: 'Balance THIS!' }, quips: ['That... added up.', 'I need to sit down.'] },
  rocco: { name: 'Rocco', read: 'm', bio: 'Wants to be one of the pros', lines: { out: 'I watched the pros. Easy.', rescued: 'Do I get a cool nickname?', overload: 'Just like the movies!' }, quips: ['Did you see that?!', "I'm a natural."] },
  ray: { name: 'Ray', read: 'm', bio: 'Mall security guard', lines: { out: "Mall's closed, folks.", rescued: 'Finally, some backup.', overload: 'Security! Everybody down!' }, quips: ['Code green.', 'Area secure. Ish.'] },
  nigel: { name: 'Nigel', read: 'm', bio: 'Temp from the 30th floor', lines: { out: 'Temp work. Zombies. Splendid.', rescued: 'Brilliant. Is there tea?', overload: 'Terribly sorry about this!' }, quips: ['Rather well done, that.', 'Jolly good.'] },
  rosa: { name: 'Rosa', read: 'f', bio: 'Short-order cook', lines: { out: "Order up! Let's go.", rescued: 'Took you long enough, hon.', overload: "Kitchen's closed!" }, quips: ['Eighty-six that.', 'Next order.'] },
  dot: { name: 'Dot', read: 'f', bio: 'Switchboard operator', lines: { out: 'Going down. Mind the doors.', rescued: "Please hold. Oh, it's you!", overload: 'Your call is disconnected!' }, quips: ['Connecting you now.', "Line's clear."] },
  jojo: { name: 'Jo-Jo', read: 'f', bio: 'Aerobics instructor', lines: { out: 'Five, six, seven, eight!', rescued: 'Feel that burn? Me neither.', overload: 'Feel the burn!' }, quips: ['And breathe.', 'Cool down, people.'] },
  candy: { name: 'Candy', read: 'f', bio: 'Stunt double, between jobs', lines: { out: "I'm the stand-in. Roll camera!", rescued: 'Finally, my big break!', overload: "That's a wrap!" }, quips: ['One take!', 'Print it.'] },
  vera: { name: 'Vera', read: 'f', bio: 'Cab driver', lines: { out: "Meter's running. Move it.", rescued: 'Where to? Anywhere but here.', overload: "Fare's paid in full!" }, quips: ['Keep the change.', 'Next fare.'] },
  lorraine: { name: 'Lorraine', read: 'f', bio: 'Receptionist, unflappable', lines: { out: "They'll see you now.", rescued: 'Do you have an appointment?', overload: "We're closed. Permanently." }, quips: ['Noted.', "I'll file that."] },
  peg: { name: 'Peg', read: 'f', bio: 'Bowling league champ', lines: { out: "Let's knock 'em all down.", rescued: 'Bless your heart, sugar.', overload: 'Strike, baby!' }, quips: ['Spare? No, strike.', "Rack 'em."] },
  gina: { name: 'Gina', read: 'f', bio: 'Hairdresser', lines: { out: 'Big hair, bigger guns.', rescued: 'My perm survived. Barely.', overload: 'Hairspray and a lighter!' }, quips: ['Not a hair out of place.', 'Next client.'] },
};
// When a tower has used every fitting persona: a fresh name, a persona's voice and lines again.
export const MORE_NAMES = {
  m: ['Sal', 'Moose', 'Eddie', 'Frankie', 'Duke', 'Hank', 'Vinnie', 'Rusty', 'Lenny', 'Sonny', 'Buck', 'Mickey', 'Tony', 'Dwayne', 'Ricky', 'Earl'],
  f: ['Bev', 'Trixie', 'Lulu', 'Debbie', 'Tammy', 'Wanda', 'Roxy', 'Babs', 'Kiki', 'Shelly', 'Gloria', 'Darlene', 'Connie', 'Rhonda', 'Pam', 'Stella'],
};

// ------------------------------------------------------------------ looks
// Each type's own colours by role (hex, light to dark), and its 5 newcomer
// looks: per role, the colours those become. `head` roles apply only in the
// head (the top rows of a frame, the hair of a portrait); `body` roles only
// outside it. Everything else (outline, weapon ramp, white shirts, dynamite,
// the rim light) stays as drawn.
const SKIN = ['f2c29a', 'd08f62', 'b0703f', '8e5636'];
const S = {
  light: ['ffe0c0', 'f2c29a', 'd8a070', 'b07850'], tan: ['e0b080', 'c08a58', '9a6a40', '784a2a'],
  brown: ['c08a58', '9a6038', '7a4628', '5a3018'], deep: ['9a6a48', '6e4428', '52301a', '3a2010'],
};
const HAIR = {
  black: ['363a48', '1e1e26', '0e0e14'], brown: ['6b3e22', '4a2814', '2a1608'], ginger: ['ff8a2a', 'b8521c', '7c3018'],
  blonde: ['ffe08a', 'd8b048', '9a7428'], silver: ['d8dde6', '8a8f9c', '4c5266'], auburn: ['a8222c', '6c1820', '3e1010'],
};
export const LOOKS = {
  mags: {
    roles: { outfit: { pbody: true, c: ['ff8a2a', 'b8521c', 'a8222c', '7c4522', '5c1018'] }, hair: { head: true, c: ['8a8f9c', '4c5266', '363a48'] }, skin: SKIN,
      neck: { ponly: true, as: 'skin', c: ['a8222c', '5c1018'], i: [3, 3] }, // the portrait's neck shading
      grime: { ronly: true, body: true, as: 'outfit', c: ['4a2814', '3e2416'], i: [2, 4] } }, // the risen body's dirtied overalls
    blend: ['e0404a'], portraitHead: 36,
    looks: [
      { outfit: ['4f78b8', '2e4a80', '1c2a4c', '1c2a4c', '121a2e'], hair: HAIR.ginger, skin: S.light },
      { outfit: ['b4cf86', '74954f', '3d5533', '3d5533', '1e2a1a'], hair: HAIR.black, skin: S.deep },
      { outfit: ['b48ae8', '8a4fc8', '5a2e8a', '5a2e8a', '2a1640'], hair: HAIR.blonde, skin: S.tan },
      { outfit: ['ffd23f', 'c79a1e', '7c5a12', '7c5a12', '3e2416'], hair: HAIR.auburn, skin: S.brown },
      { outfit: ['ff8ab0', 'd8608a', 'a03c64', 'a03c64', '6a2244'], hair: HAIR.brown, skin: SKIN },
    ],
  },
  deuce: {
    roles: {
      jacket: { body: true, c: ['7c4522', '6b3e22', '4a2814', '3e2416'] }, hair: { head: true, c: ['7c4522', '6b3e22', '4a2814', '3e2416'] },
      jeans: { body: true, c: ['2e4a80', '1c2a4c', '121a2e'] }, skin: SKIN.slice(0, 3),
    },
    portraitHead: 36,
    looks: [
      { jacket: ['4c5266', '363a48', '2c3246', '1e1e26'], hair: ['ffe08a', 'ffe08a', 'd8b048', '9a7428'], skin: S.light },
      { jacket: ['e0404a', 'a8222c', '7a1820', '5c1018'], hair: ['363a48', '363a48', '1e1e26', '0e0e14'], jeans: ['363a48', '2c3246', '1e1e26'], skin: S.brown },
      { jacket: ['4f78b8', '2e4a80', '1c2a4c', '121a2e'], hair: ['4a2814', '4a2814', '2a1608', '1e1410'], jeans: ['b0a070', '7c6a40', '4a3e22'], skin: S.tan },
      { jacket: ['74954f', '5e6b34', '3d5533', '26301e'], hair: ['ff8a2a', 'ff8a2a', 'b8521c', '7c3018'], skin: S.light },
      { jacket: ['f4f1e8', 'c4bfb3', '8a8f9c', '4c5266'], hair: ['363a48', '363a48', '1e1e26', '0e0e14'], jeans: ['8a8f9c', '4c5266', '2c3246'], skin: S.deep },
    ],
  },
  whisper: {
    roles: {
      suit: { body: true, c: ['8a8f9c', '4c5266', '363a48'] }, hair: { head: true, c: ['4c5266', '363a48', '121a2e', '1e1410'] },
      tie: ['e0404a', 'a8222c', '5c1018'], skin: SKIN,
    },
    headRows: 7, portraitHead: 40,
    looks: [
      { suit: ['4f78b8', '2e4a80', '1c2a4c'], tie: ['ffd23f', 'c79a1e', '7c5a12'], hair: ['ffe8a0', 'f0c860', 'b88a38', '6a4c1a'], skin: S.light },
      { suit: ['8e5636', '6b3e22', '4a2814'], tie: ['4cc7b4', '1f7d74', '1c4a4c'], skin: S.deep },
      { suit: ['a8222c', '7a1820', '5c1018'], tie: ['f4f1e8', 'c4bfb3', '8a8f9c'], hair: ['ff8a2a', 'b8521c', '7c3018', '4a1a10'], skin: S.light },
      { suit: ['74954f', '3d5533', '26301e'], hair: ['6b3e22', '4a2814', '2a1608', '1e1008'], skin: S.tan },
      { suit: ['8a4fc8', '5a2e8a', '2a1640'], tie: ['ff8ab0', 'c85a80', '7a2a48'], hair: ['d8dde6', '8a8f9c', '4c5266', '363a48'], skin: S.brown },
    ],
  },
  kaboom: {
    roles: { hat: ['ffd23f', 'c79a1e'], vest: ['5e6b34'], hair: { head: true, c: ['4a2814', '3e2416'] }, skin: [...SKIN, '6b3e22'] },
    blend: ['ff8a2a', 'b8521c'], portraitHead: 64,
    looks: [
      { hat: ['f4f1e8', 'c4bfb3'], vest: ['2e4a80'], hair: ['d8b048', '9a7428'], skin: [...S.light, '8e5636'] },
      { hat: ['ff8a2a', 'b8521c'], vest: ['7c6a40'], hair: ['1e1e26', '0e0e14'], skin: [...S.deep, '2a1608'] },
      { hat: ['e0404a', 'a8222c'], vest: ['4f78b8'], hair: ['b8521c', '7c3018'], skin: [...S.light, '8e5636'] },
      { hat: ['4f78b8', '2e4a80'], vest: ['3d5533'], hair: ['8a8f9c', '4c5266'], skin: [...S.tan, '5a3a20'] },
      { hat: ['b4cf86', '74954f'], vest: ['363a48'], hair: ['4a2814', '2a1608'], skin: [...S.brown, '3a2010'] },
    ],
  },
  patch: {
    roles: { scrubs: ['4cc7b4', '1f7d74', '2e4a80', '1c2a4c'], hair: { head: true, c: ['7c4522', '6b3e22', '4a2814', '3e2416'] }, skin: SKIN },
    portraitHead: 64,
    looks: [
      { scrubs: ['ff8ab0', 'd8608a', 'a03c64', '6a2244'], hair: ['363a48', '363a48', '1e1e26', '0e0e14'], skin: S.brown },
      { scrubs: ['6f9ad8', '4f78b8', '2e4a80', '1c2a4c'], hair: ['ffe08a', 'ffe08a', 'd8b048', '9a7428'], skin: S.light },
      { scrubs: ['b48ae8', '8a4fc8', '5a2e8a', '2a1640'], hair: ['ff8a2a', 'ff8a2a', 'b8521c', '7c3018'], skin: S.light },
      { scrubs: ['b4cf86', '74954f', '3d5533', '26301e'], hair: ['363a48', '363a48', '1e1e26', '0e0e14'], skin: S.deep },
      { scrubs: ['e0404a', 'a8222c', '5c1018', '3a0a10'], hair: ['d8dde6', 'd8dde6', '8a8f9c', '4c5266'], skin: S.tan },
    ],
  },
};
export const lookCount = (hero) => (LOOKS[hero] ? LOOKS[hero].looks.length : 0);
const rgb = (h) => (parseInt(h.slice(0, 2), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(4, 6), 16);
// Per type and look: maps rgb -> rgb for the head, the body, and a portrait's head
// (roles marked pbody leave a portrait's head alone: its rim light, its lips).
const mapCache = new Map();
export function lookMaps(hero, look) {
  const key = `${hero}~${look}`;
  if (mapCache.has(key)) return mapCache.get(key);
  const T = LOOKS[hero], L = T && T.looks[look - 1];
  if (!L) return null;
  const head = new Map(), body = new Map(), phead = new Map(), rbody = new Map();
  for (const [role, spec] of Object.entries(T.roles)) {
    const to = spec.as ? L[spec.as] && spec.i.map((k) => L[spec.as][k]) : L[role];
    if (!to) continue;
    const from = Array.isArray(spec) ? spec : spec.c;
    from.forEach((h, i) => {
      const t = rgb(to[Math.min(i, to.length - 1)]);
      if (spec.ponly) { phead.set(rgb(h), t); return; }
      if (spec.ronly) { rbody.set(rgb(h), t); return; }
      if (!spec.body) { head.set(rgb(h), t); if (!spec.pbody) phead.set(rgb(h), t); }
      if (!spec.head) body.set(rgb(h), t);
    });
  }
  for (const [k, v] of body) if (!rbody.has(k)) rbody.set(k, v);
  const m = { head, body, phead, rbody, blend: new Set((T.blend || []).map(rgb)) };
  mapCache.set(key, m);
  return m;
}
// Recolour RGBA pixels in place. inHead(x, y) says whether a pixel is in the head.
// A `blend` colour (a stray accent: a speck of the old jacket's highlight) takes
// the colour most of its recoloured neighbours took.
// mode: 'sprite', 'portrait' or 'risen' (a risen body's sheet).
export function lookPixels(px, W, H, hero, look, inHead, mode = 'sprite') {
  const m = lookMaps(hero, look);
  if (!m) return;
  const changed = new Uint8Array(W * H), blend = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (px[i + 3] === 0) continue;
    const c = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
    if (m.blend.has(c)) { blend.push(y * W + x); continue; }
    const t = (inHead(x, y) ? (mode === 'portrait' ? m.phead : m.head) : mode === 'risen' ? m.rbody : m.body).get(c);
    if (t === undefined) continue;
    px[i] = t >> 16; px[i + 1] = (t >> 8) & 255; px[i + 2] = t & 255;
    changed[y * W + x] = 1;
  }
  for (const k of blend) {
    const x = k % W, y = (k - x) / W, n = new Map();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if ((dx || dy) && X >= 0 && Y >= 0 && X < W && Y < H && changed[Y * W + X]) { const j = (Y * W + X) * 4, c = (px[j] << 16) | (px[j + 1] << 8) | px[j + 2]; n.set(c, (n.get(c) || 0) + 1); }
    }
    if (!n.size) continue;
    const t = [...n.entries()].sort((a, b) => b[1] - a[1])[0][0], i = k * 4;
    px[i] = t >> 16; px[i + 1] = (t >> 8) & 255; px[i + 2] = t & 255;
  }
}
// The head rows of a sheet: per frame, the top 10 opaque rows (a crawl: the
// 10 columns at the front, frames face right; a roll, curled in a ball: none).
// frames: [{ fr:[x,y,w,h], crawl, ball }]. rows: the type's head rows (LOOKS headRows).
export function headMask(px, W, H, frames, rows = 10) {
  const mask = new Uint8Array(W * H);
  for (const { fr, crawl, ball } of frames) {
    if (ball) continue;
    const [fx, fy, fw, fh] = fr;
    let top = -1, right = -1;
    for (let y = fy; y < fy + fh && top < 0; y++) for (let x = fx; x < fx + fw; x++) if (px[(y * W + x) * 4 + 3]) { top = y; break; }
    for (let x = fx + fw - 1; x >= fx && right < 0; x--) for (let y = fy; y < fy + fh; y++) if (px[(y * W + x) * 4 + 3]) { right = x; break; }
    if (top < 0) continue;
    for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
      if (crawl ? x > right - rows : y < top + rows) mask[y * W + x] = 1;
    }
  }
  return mask;
}

// ------------------------------------------------------------------ who
// Is a crew entry / rescue of this type the hero themselves?
// tower: { seed, crew }. key: the rescue's id (or the crew entry's id).
export function identityFor(tower, heroId, key) {
  if (SECRET.includes(heroId) || !TYPE_READ[heroId]) return null;
  const crew = tower.crew || [];
  if (!crew.some((c) => c.hero === heroId && !c.persona)) return null; // the hero, first time here
  const seed = tower.seed >>> 0;
  const read = TYPE_READ[heroId];
  const usedNames = new Set(crew.map((c) => c.name));
  const usedPersonas = new Set(crew.map((c) => c.persona).filter(Boolean));
  const fits = Object.keys(PERSONAS).filter((p) => PERSONAS[p].read === read);
  const h0 = hash(seed, 'newcomer', String(key));
  let persona = null, name = null;
  for (let k = 0; k < fits.length; k++) {
    const p = fits[(h0 + k) % fits.length];
    if (!usedPersonas.has(p) && !usedNames.has(PERSONAS[p].name)) { persona = p; name = PERSONAS[p].name; break; }
  }
  if (!persona) {
    // every fitting persona is here already: a new name with one of their voices
    persona = fits[h0 % fits.length];
    const pool = MORE_NAMES[read];
    for (let k = 0; k < pool.length && !name; k++) { const n = pool[(h0 + k) % pool.length]; if (!usedNames.has(n)) name = n; }
    for (let k = 2; !name; k++) for (const n of pool) if (!usedNames.has(`${n} ${k}`)) { name = `${n} ${k}`; break; }
  }
  // a look not worn by another newcomer of this type, where there's one left
  const n = lookCount(heroId), h1 = hash(seed, 'look', String(key));
  const usedLooks = new Set(crew.filter((c) => c.hero === heroId && c.look).map((c) => c.look));
  let look = 1 + (h1 % n);
  for (let k = 0; k < n; k++) { const l = 1 + ((h1 + k) % n); if (!usedLooks.has(l)) { look = l; break; } }
  return { name, persona, look };
}
// Apply a newcomer identity to a crew entry (or take it off: the hero themselves).
export function makeNewcomer(c, id) {
  if (!id) return c;
  c.name = id.name; c.persona = id.persona; c.look = id.look;
  return c;
}

// The sprite id a crew entry / risen body / survivor wears: 'mags' or 'mags~3'.
export function lookId(hero, look) { return look ? `${hero}~${look}` : hero; }
export const lookOf = (c) => lookId(c.hero, c.look);
// What they say: a newcomer's own lines, else the hero's.
export function linesOf(c) { return c && c.persona && PERSONAS[c.persona] ? PERSONAS[c.persona].lines : HEROES[c.hero].lines; }
// The voice file prefix: 'mags' -> mags-setout.mp3; a newcomer -> newcomer-rosa-setout.mp3.
export function voiceOf(c) { return c && c.persona ? `newcomer-${c.persona}` : c.hero; }
export function isNewcomer(c) { return !!(c && c.persona); }
// A newcomer's own job ("Switchboard operator"). On a reserve name the persona only lends
// its voice, so there's no job to show: ''. Not a newcomer: null (use the hero type's bio).
export function jobOf(c) {
  const P = c && c.persona && PERSONAS[c.persona];
  if (!P) return null;
  return c.name === P.name ? P.bio : '';
}
// The hero definition a floor plays with: the type's kit, a newcomer's own name, lines, voice and look.
const defs = new Map();
export function defOf(c) {
  const h = HEROES[c.hero];
  if (!c.persona || !PERSONAS[c.persona]) return h;
  const key = `${c.hero}|${c.persona}|${c.look}|${c.name}`;
  if (!defs.has(key)) {
    const P = PERSONAS[c.persona];
    defs.set(key, { ...h, name: c.name, fullName: c.name, lines: P.lines, quips: P.quips, quipsCalm: null, vo: voiceOf(c), sprite: lookOf(c), newcomer: true });
  }
  return defs.get(key);
}

// An old save's duplicate ("Mags II") becomes a newcomer, name and look from its id.
export function migrateCrew(tower) {
  const all = tower.crew;
  const kept = [];
  let changed = false;
  for (const c of all) {
    tower.crew = kept;
    if (!c.persona && /\sI{2,}$/.test(c.name || '')) {
      const id = identityFor(tower, c.hero, c.id);
      if (id) { makeNewcomer(c, id); changed = true; }
      else c.name = HEROES[c.hero].name;
    }
    kept.push(c);
  }
  tower.crew = all;
  return changed;
}
