// convoyfloor.js: the getaway on a live floor (mixed into Floor, like the
// Arsenal's methods): vehicle parts lying about (walk over one to take it),
// the reception radios (Tune in on Use, a 1 s ring), stowing at a relay
// landing's parcel hatch, and where a risen body's gear drops. DOM-free: the
// look and the sound are only described in events (play.js, convoyart.js).
//   partPickup { id, type, x }           a part taken
//   partDrop { ids, x }                  parts dropped by a risen body
//   partsStowed { ids, ready, x }        down the hatch (ready: vehicles finished)
//   vehicleReady { vehicle, x }          one per finished vehicle (+VEHICLE_PAY supplies)
//   lastCall {}                          into the last landing's room
//   tuneStart / tuneCancel { x }         the Tune in ring
//   tuned { res, x }                     the ring completed (convoy.tuneIn's result)
import { ROOM_H } from './consts.js';
import { partsOnFloor, genRadios, carriedBy, stow, pickupText, stowText, readyText, tuneIn, learn, dropSpot, moved, shortText, lastLanding, PARTS, VEHICLES, PICK_R, TUNE_S, SFX } from './convoy.js';

const HATCH_DX = 22;   // the parcel hatch: this far from the elevator door's middle
const TUNE_R = 14;     // reach of a radio's Use prompt
export const convoyMethods = {
  initConvoy() {
    const T = this.tower;
    this.parts = T ? partsOnFloor(T, this.n) : [];
    const used = new Set(T && T.convoy ? T.convoy.radiosUsed : []);
    this.radios = T ? genRadios(T).filter((q) => q.n === this.n).map((q) => ({ ...q, used: used.has(q.id) })) : [];
    // the hatch beside the elevator door (drawn in every landing room of a tower with the convoy)
    const lr = this.landingRoom, el = lr && lr.features.find((q) => q.t === 'elevator');
    this.hatch = T && T.parts && el ? { x: Math.max(lr.x0 + 10, Math.min(lr.x1 - 10, el.x + (el.x + HATCH_DX < lr.x1 - 12 ? HATCH_DX : -HATCH_DX))), t: 0 } : null;
    this.wasInLanding = false;
  },

  // every step, after the hero has moved
  convoyStep(dt) {
    const h = this.hero, T = this.tower;
    if (this.hatch && this.hatch.t > 0) this.hatch.t = Math.max(0, this.hatch.t - dt);
    if (!T || !T.parts || h.dead) return;
    // walk over a part: no press. One pass takes every part lying there.
    if (h.state === 'normal' && h.y > ROOM_H - 4 && this.parts.length) {
      for (const p of this.parts.slice()) if (Math.abs(p.x - h.x) <= PICK_R) this.takePart(p);
    }
    // into a relay landing's room, powered or not: everything carried goes down the hatch
    const inL = h.state !== 'vent' && this.inLanding(h.x);
    if (inL && carriedBy(this.crew).length) this.stowParts();
    if (inL && !this.wasInLanding && this.n === lastLanding(this.H)) this.emit({ t: 'lastCall' });
    this.wasInLanding = inL;
    // the Tune in ring: moving away (or being hit, hurtHero) cancels it
    const tn = h.tune;
    if (tn) {
      if (h.state !== 'normal' || Math.abs(tn.q.x - h.x) > TUNE_R + 2) { h.tune = null; this.emit({ t: 'tuneCancel', x: tn.q.x }); }
      else if ((tn.t += dt) >= TUNE_S) { h.tune = null; this.finishTune(tn.q); }
    }
  },

  takePart(p) {
    const c = this.crew, T = this.tower;
    this.parts = this.parts.filter((q) => q !== p);
    if (p.dropped) this.d.items = this.d.items.filter((q) => !(q.kind === 'part' && q.id === p.id));
    (c.parts ||= []).push(p.id);
    moved(T);
    learn(T, p.id, 3);
    this.sfx(SFX.pickup);
    this.emit({ t: 'partPickup', id: p.id, type: p.type, x: p.x });
    this.emit({ t: 'pickup', x: p.x, y: ROOM_H - 14, text: PARTS[p.type].name });
    this.toast(pickupText(T, p.id, c), 'good', 3.2);
  },

  stowParts() {
    const T = this.tower, c = this.crew;
    const names = stowText(T, carriedBy(c));
    const res = stow(T, c);
    if (!res.stowed.length) return res;
    const x = this.hatch ? this.hatch.x : this.hero.x;
    if (this.hatch) this.hatch.t = 2.4; // the flap opens, the light blinks
    this.sfx(SFX.hatch);
    this.toast(names, 'good', 3);
    this.emit({ t: 'partsStowed', ids: res.stowed, ready: res.ready, x });
    for (const v of res.ready) {
      this.sfx(VEHICLES[v].sfx); this.sfx('pickup-supplies', { delay: 0.25 });
      this.emit({ t: 'vehicleReady', vehicle: v, x, text: readyText(v) });
    }
    return res;
  },

  // a risen body's (or anyone's) gear drops by the one rule: keys, weapons and parts
  dropGear(z, r) {
    const at = dropSpot(this.fd, this.roomAt(z.x), z.x);
    for (const k of r.keys || []) this.dropItem({ kind: 'key', type: k }, at.x);
    if (r.heavy) this.dropItem({ kind: 'heavy', type: r.heavy.type, ammo: r.heavy.ammo }, at.x);
    if (r.grenades > 0) { this.dropItem({ kind: 'grenade', n: r.grenades }, at.x); r.grenades = 0; } // issue #14
    const ids = (r.parts || []).slice();
    if (r.parts) r.parts = [];
    for (const id of ids) this.dropPart(id, at.x);
    if (ids.length) { this.sfx('arsenal-empty-drop'); this.emit({ t: 'partDrop', ids, x: at.x }); }
    return at;
  },
  dropPart(id, x) {
    const T = this.tower, p = T && T.gen.parts.find((q) => q.id === id);
    if (!p) return;
    const roomId = this.roomAt(x);
    this.d.items.push({ kind: 'part', id, roomId, x: Math.round(x) });
    moved(T);
    this.parts.push({ id, type: p.type, vehicle: p.vehicle, x: Math.round(x), room: roomId, dropped: true });
    learn(T, id, 3);
  },

  // ---- reception radios
  tuneTargets(out) {
    const h = this.hero;
    if (h.y < ROOM_H - 2) return;
    for (const q of this.radios) if (!q.used && Math.abs(q.x - h.x) < TUNE_R) out.push({ k: 'tune', q, label: h.tune && h.tune.q === q ? 'Tuning in' : 'Tune in', d: Math.abs(q.x - h.x) });
  },
  startTune(q) {
    const h = this.hero;
    if (q.used || (h.tune && h.tune.q === q)) return;
    h.tune = { q, t: 0 };
    this.sfx(SFX.tune);
    this.emit({ t: 'tuneStart', x: q.x });
  },
  finishTune(q) {
    const T = this.tower;
    const res = tuneIn(T, q.id, this.n);
    if (!res) return;
    q.used = true;
    if (res.kind === 'found') {
      this.sfx('pickup-supplies');
      this.emit({ t: 'pickup', x: q.x, y: ROOM_H - 30, text: `+${res.pay} supplies` });
      this.toast(`Radio: ${res.all ? 'nothing left to find' : 'nothing new to tell'}. +${res.pay} supplies`, 'good', 3);
    } else {
      this.sfx('map-open');
      this.toast(res.text, 'good', 5); // the prize first, then the way there (issue #22)
      this.toast('Marked on your map', 'info', 5);
    }
    this.emit({ t: 'tuned', res, x: q.x });
  },

  // the Street doors never ask: their prompt names what's short
  exitShort() { return shortText(this.tower, this.crew); },
  exitLabel() { const s = this.exitShort(); return s ? `Revolving doors — ${s}` : 'Revolving doors'; },
  // what the HUD shows of the convoy: parts in hand
  convoyInfo() { return { carried: carriedBy(this.crew).length }; },
};
