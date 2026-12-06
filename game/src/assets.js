// assets.js: loads the manifests and every image the game draws, with
// progress for the loading bar. Images are keyed by their path under assets/.
export const A = {
  sprites: null, env: null, audio: null, overload: null, arsenal: null, elite: null,
  img: new Map(),       // 'tiles/zone1/wall-a.png' -> HTMLImageElement
  ready: false,
};
const BASE = 'assets/';

export function im(path) { return A.img.get(path) || null; }
export function tile(zone, id) { const t = A.env?.tiles[`zone${zone + 1}/${id}`]; return t ? { ...t, img: im(t.file) } : null; }
export function item(id) { const t = A.env?.items[id]; return t ? { ...t, img: im(t.file) } : null; }
export function bg(id) { const t = A.env?.bg[id]; return t ? im(t.file) : null; }
// an Overload frame image by its file name
export function ovImg(file) { return im(`fx/overload/${file}`); }
export function ui(id) { const t = A.env?.ui[id]; return t ? { ...t, img: im(t.file) } : null; }

function loadImage(path) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => { A.img.set(path, i); res(true); };
    i.onerror = () => { console.warn('missing image', path); res(false); };
    i.src = BASE + path;
  });
}

// Loads manifests, then all images (in parallel, a few at a time) and the
// sounds the title, the menus and the Roof can play (audio.js owns loading
// and decoding; soundsets.js says which). onProgress(0..1).
export async function loadAssets(onProgress, audioPreload) {
  const j = (p) => fetch(BASE + p).then((r) => r.json());
  const [sprites, env, aud] = await Promise.all([j('sprites/manifest.json'), j('env-manifest.json'), j('audio/manifest.json')]);
  A.sprites = sprites.characters; A.env = env; A.audio = aud;
  A.elite = sprites.elite || null; // the elite overlays (helmet, vest, flames, gas)
  const paths = new Set();
  for (const p of Object.values(A.elite?.parts || {})) for (const f of p.files || []) paths.add(`sprites/${f}`);
  for (const c of Object.values(A.sprites)) {
    paths.add(`sprites/${c.sheet}`);
    if (c.maskSheet) paths.add(`sprites/${c.maskSheet}`);
    if (c.portrait) paths.add(c.portrait);
  }
  for (const t of Object.values(env.tiles)) paths.add(t.file);
  for (const t of Object.values(env.items)) paths.add(t.file);
  for (const t of Object.values(env.bg)) paths.add(t.file);
  for (const [k, t] of Object.entries(env.ui)) {
    if (t.file) paths.add(t.file);
    else if (typeof t === 'object' && k !== 'workshopNote') for (const s of Object.values(t)) if (s && s.file) paths.add(s.file);
  }
  // the Arsenal's found-weapon art (items/weapons/arsenal/manifest.json)
  try {
    const ar = await j('items/weapons/arsenal/manifest.json');
    A.arsenal = ar;
    for (const w of Object.values(ar.weapons || {})) for (const k of ['icon', 'pickup', 'held']) if (w[k]?.file) paths.add(w[k].file);
    for (const p of Object.values(ar.props || {})) if (p.file) paths.add(p.file);
    for (const f of Object.values(ar.fx || {})) for (const fr of f.frames || []) paths.add(fr);
  } catch { A.arsenal = null; }
  // the Overload's generated effect frames (fx/overload/manifest.json)
  try {
    const ov = await j('fx/overload/manifest.json');
    A.overload = ov;
    const add = (f) => paths.add(`fx/overload/${f}`);
    for (const v of Object.values(ov.blast?.variants || {})) for (const sz of ['std', 'big']) for (const f of v[sz]?.frames || []) add(f);
    for (const f of ov.wave?.frames || []) add(f);
    for (const f of ov.charge?.frames || []) add(f);
    for (const f of Object.values(ov.danger?.frames || {})) add(f);
  } catch { A.overload = null; }
  const list = [...paths];
  const audioJobs = audioPreload ? audioPreload(aud) : [];
  const total = list.length + audioJobs.length;
  let done = 0;
  const tick = () => { done++; onProgress?.(done / total); };
  // images: 8 at a time
  let next = 0;
  const worker = async () => { while (next < list.length) { const p = list[next++]; await loadImage(p); tick(); } };
  await Promise.all([...Array(8)].map(worker).concat(audioJobs.map((p) => p.then(tick, tick))));
  A.ready = true;
}
