// physics.js: movement and collision, DOM-free (the game and tools/ in Node).
// A body: { x (centre), y (feet), w, h, vx, vy, onGround }.
// A world: { solids: [{x0,y0,x1,y1, id?}], plats: [{x0,x1,y}] } in floor-local
// coordinates (y down; floor top of a room is y = 90).
import { GRAVITY, FALL_GRAVITY } from './consts.js';

export function aabb(b) {
  return { x0: b.x - b.w / 2, y0: b.y - b.h, x1: b.x + b.w / 2, y1: b.y };
}
export function overlap(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

// Gravity with a heavier fall, then sweep x and y separately.
export function stepBody(b, world, dt, opts = {}) {
  const g = opts.noGravity ? 0 : (b.vy > 0 || opts.cutJump ? FALL_GRAVITY : GRAVITY);
  b.vy = Math.min(b.vy + g * dt, 420);
  const wasGround = b.onGround;
  b.onGround = false;
  b.hitWall = 0;
  moveX(b, world, b.vx * dt);
  moveY(b, world, b.vy * dt, opts.dropThrough);
  b.landed = !wasGround && b.onGround;
  return b;
}

function moveX(b, world, dx) {
  if (!dx) return;
  b.x += dx;
  const box = aabb(b);
  for (const s of world.solids) {
    if (s.off) continue;
    if (!overlap(box, s)) continue;
    if (dx > 0) { b.x = s.x0 - b.w / 2 - 0.001; b.hitWall = 1; }
    else { b.x = s.x1 + b.w / 2 + 0.001; b.hitWall = -1; }
    box.x0 = b.x - b.w / 2; box.x1 = b.x + b.w / 2;
    b.vx = 0;
  }
}

function moveY(b, world, dy, dropThrough) {
  const prevBottom = b.y;
  b.y += dy;
  let box = aabb(b);
  for (const s of world.solids) {
    if (s.off) continue;
    if (!overlap(box, s)) continue;
    if (dy > 0) { b.y = s.y0; b.onGround = true; }
    else { b.y = s.y1 + b.h; }
    b.vy = 0;
    box = aabb(b);
  }
  if (dy >= 0 && !dropThrough) {
    for (const p of world.plats) {
      if (box.x1 <= p.x0 || box.x0 >= p.x1) continue;
      if (prevBottom <= p.y + 0.01 && b.y >= p.y) {
        b.y = p.y; b.vy = 0; b.onGround = true; box = aabb(b);
      }
    }
  }
  // Standing still on a surface still counts as on the ground.
  if (!b.onGround && dy === 0) b.onGround = supported(b, world);
}

export function supported(b, world) {
  const box = aabb(b);
  for (const s of world.solids) {
    if (s.off) continue;
    if (box.x1 > s.x0 && box.x0 < s.x1 && Math.abs(b.y - s.y0) < 0.5) return true;
  }
  for (const p of world.plats) {
    if (box.x1 > p.x0 && box.x0 < p.x1 && Math.abs(b.y - p.y) < 0.5) return true;
  }
  return false;
}

// Would a body of this size fit at (x, y)?
export function fits(world, x, y, w, h) {
  const box = { x0: x - w / 2, y0: y - h, x1: x + w / 2, y1: y };
  for (const s of world.solids) if (!s.off && overlap(box, s)) return false;
  return true;
}

// A ray along x at height y, from x0 to x1; returns the first solid x hit or null.
export function rayX(world, x0, x1, y) {
  const dir = Math.sign(x1 - x0);
  let best = null;
  for (const s of world.solids) {
    if (s.off || y < s.y0 || y > s.y1) continue;
    if (dir > 0 && s.x0 >= x0 && s.x0 <= x1) { if (best === null || s.x0 < best) best = s.x0; }
    if (dir < 0 && s.x1 <= x0 && s.x1 >= x1) { if (best === null || s.x1 > best) best = s.x1; }
  }
  return best;
}
