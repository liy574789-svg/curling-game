// Stone physics: sliding with ice friction, curl, stone-stone collisions
// and out-of-play detection. Pure functions over plain stone objects so
// the rules and the AI can step the same simulation the game loop uses.
//
// A stone: { x, y, vx, vy, moving, out, crossedHog, curlDir }
// curlDir: -1 (curl left), 0 (straight), 1 (curl right).
// y grows downwards; the house is at the top, so a delivered stone moves
// with negative vy.
import { SHEET, PHYSICS } from './config.js';

export function makeStone(team, x, y) {
  return {
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    moving: false,
    out: false,
    crossedHog: false,
    curlDir: 0,
    id: 0,
  };
}

// One fixed physics step. `sweeping` is true while a sweeper works the ice
// in front of the moving stones. `onCollide` is called with the impact
// speed (px/s) for sound. Returns nothing; stones are mutated in place.
export function stepStones(stones, dt, sweeping, onCollide) {
  const friction = PHYSICS.friction * (sweeping ? PHYSICS.sweepFriction : 1);
  const curlScale = sweeping ? PHYSICS.sweepCurl : 1;
  for (const s of stones) {
    if (!s.moving || s.out) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed <= 0) {
      s.moving = false;
      continue;
    }
    // Friction: constant deceleration along the direction of travel.
    const decel = friction * dt;
    if (decel >= speed) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    } else {
      const nx = s.vx / speed;
      const ny = s.vy / speed;
      s.vx -= nx * decel;
      s.vy -= ny * decel;
    }
    // Curl: lateral acceleration that grows as the stone slows down,
    // which is how a real stone behaves (it curls most near the end).
    const after = Math.hypot(s.vx, s.vy);
    if (s.curlDir !== 0 && after > 0) {
      const slowFactor = 0.3 + 0.7 * (1 - Math.min(1, after / PHYSICS.maxSpeed));
      s.vx += s.curlDir * PHYSICS.curlAccel * curlScale * slowFactor * dt;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y < SHEET.hogFarY) s.crossedHog = true;
    // Out of play: past the back line, or out the sides of the sheet.
    if (s.y < SHEET.backY - SHEET.stoneR || s.x < SHEET.left - 25 || s.x > SHEET.right + 25) {
      s.out = true;
      s.moving = false;
      s.vx = 0;
      s.vy = 0;
    }
    if (Math.hypot(s.vx, s.vy) < PHYSICS.stopSpeed) {
      s.vx = 0;
      s.vy = 0;
      s.moving = false;
    }
  }
  resolveCollisions(stones, onCollide);
}

// Equal-mass circle collisions with restitution and positional separation.
// Runs a few passes so chains of hits settle in one step.
export function resolveCollisions(stones, onCollide) {
  const r = SHEET.stoneR * 2;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.out) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.out) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist === 0 || dist >= r) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        // Push the overlap apart.
        const overlap = (r - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        // Exchange the velocity component along the line of centres.
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const approaching = rvx * nx + rvy * ny;
        if (approaching >= 0) continue;
        const e = PHYSICS.restitution;
        const impulse = (-(1 + e) * approaching) / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
        a.moving = true;
        b.moving = true;
        if (onCollide) onCollide(Math.abs(approaching));
      }
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.out);
}

// Simulate a lone stone's flight (no collisions) from the hack, for the
// dotted trajectory preview. Returns an array of {x, y} points.
export function predictPath(angleDeg, speed, curlDir, steps = 150, dt = 1 / 60) {
  const rad = (angleDeg * Math.PI) / 180;
  const probe = makeStone('red', SHEET.hackX, SHEET.hackY);
  probe.vx = Math.sin(rad) * speed;
  probe.vy = -Math.cos(rad) * speed;
  probe.moving = true;
  probe.curlDir = curlDir;
  const points = [];
  for (let i = 0; i < steps; i++) {
    stepStones([probe], dt, false, null);
    if (!probe.moving) break;
    if (i % 5 === 0) points.push({ x: probe.x, y: probe.y });
    if (probe.out) break;
  }
  return points;
}

export function distanceToTee(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.teeY);
}
