// tools/lib/fingerprint.mjs: a hash of a tower's content with every found-weapon
// field taken out (weapon items, what a gun locker holds, hand-overs, set-piece
// rewards). gen-check compares it with tools/fixtures/pre-arsenal-fingerprints.json
// (written by tools/arsenal-baseline.mjs from the build before the Arsenal) to
// prove the Arsenal's own seeded streams left everything else as it was.
import { createHash } from 'node:crypto';

// Prop art renamed after the baselines were written (art only: layout, sizes
// and every gameplay field are unchanged). Decorative crates got their own
// cardboard-box art and the armory lab's flanking lockers show empty, so no
// background prop looks like loot. Hashed under the old names.
const ART_WAS = { 'common/box-stack': 'common/crate', 'common/gun-locker-open': 'common/gun-locker' };
const roomOf = ({ _signs, _boxes, ...q }) => (q.props ? { ...q, props: q.props.map((p) => (ART_WAS[p.art] ? { ...p, art: ART_WAS[p.art] } : p)) } : q);

// A sign reworded since (issue #25: floor 2's says what a listen shows), hashed under its old words.
const SIGN_WAS = { 'Red = awake: kick {kick}': 'Awake? Kick it in {kick}' };
const signsWere = (fd) => (fd.signs ? { signs: fd.signs.map((q) => (SIGN_WAS[q.text] ? { ...q, text: SIGN_WAS[q.text] } : q)) } : {});

// Snacks are placed by their own tower-wide pass (towergen.js placeSnacks, issue
// #11), after everything else: both fingerprints leave them out, so the
// baselines prove the pass moved nothing but snacks. gen-check checks the snack rules.
const noSnacks = (fd) => (fd ? { ...fd, ...signsWere(fd), loot: (fd.loot || []).filter((q) => q.kind !== 'snack') } : fd);

export function fingerprint(tw) {
  const strip = (fd) => {
    if (!fd) return null;
    const o = { ...fd };
    delete o.rerolls; delete o.arsenal;
    o.items = (fd.items || []).filter((q) => q.kind !== 'heavy').map((q) => ({ ...q }));
    o.lockers = (fd.lockers || []).map(({ heavy, ...q }) => ({ ...q, holds: undefined }));
    o.survivors = (fd.survivors || []).map(({ weapon, ...q }) => q);
    o.loot = (fd.loot || []).map((q) => q);
    if (fd.siege) { const { reward, rewardX, ...s } = fd.siege; o.siege = s; }
    o.rooms = fd.rooms.map(roomOf);
    return o;
  };
  const body = JSON.stringify({ seed: tw.seed, height: tw.height, elevatorX: tw.elevatorX, placements: tw.placements, floors: tw.floors.map(noSnacks).map(strip) }, (k, v) => (v === undefined ? undefined : v));
  return createHash('sha1').update(body).digest('hex').slice(0, 16);
}
// the seeds gen-check uses (seed s of height H; even seeds on Short are first towers)
export const genSeed = (s, H) => s * 7919 + H;
export const genFirst = (s, H) => H === 25 && s % 2 === 0;

// The whole tower as built (every floor, placement, spine and weapon; stats
// left out): gen-check compares Short towers and mobs:0 rebuilds with
// tools/fixtures/pre-mobs-fingerprints.json (tools/mobs-baseline.mjs, written
// from the build before the new zombies, commit 529136c).
export function fullFingerprint(tw) {
  const clean = (fd) => (fd ? { ...fd, rooms: fd.rooms.map(roomOf) } : null);
  const body = JSON.stringify({ seed: tw.seed, height: tw.height, firstTower: tw.firstTower, elevatorX: tw.elevatorX, spines: tw.spines, placements: tw.placements, arsenal: tw.arsenal, floors: tw.floors.map(noSnacks).map(clean) });
  return createHash('sha1').update(body).digest('hex').slice(0, 16);
}

// Every found weapon of a tower (issue #21): what each spot holds, the items and
// rewards themselves, the bosses' drops, and what each floor's bonus roll would put
// there. bonus: arsenal.js's bonusWeapon. gen-check and save-roundtrip compare a
// tower as saved before issue #21 with tools/fixtures/pre-variety-weapons.json
// (tools/variety-baseline.mjs, written from the build before it, 203f398).
export function weaponPrint(tw, bonus) {
  const rows = tw.floors.slice(1).map((fd) => [fd.arsenal, fd.items.filter((q) => q.kind === 'heavy'), fd.lockers.map((q) => q.heavy || null), fd.survivors.map((q) => q.weapon || null), fd.siege ? [fd.siege.reward, fd.siege.rewardX] : null, fd.boss ? fd.boss.reward : null, bonus(tw.seed, fd, fd.zone ?? 0)]);
  return createHash('sha1').update(JSON.stringify(rows)).digest('hex').slice(0, 16);
}
