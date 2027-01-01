// The AI opponent (yellow). It picks a shot the way a club player would:
// draw to the button when it is open, take out the red shot stone when
// one sits there, or drop a guard in front of the house. Medium strength:
// competent aim with human-sized errors, so it is beatable.
//
// A shot is { angleDeg, power, curlDir, kind, target }. The angle is
// measured from the hack to the target point; the power is chosen from the
// distance so the stone arrives with the right speed for the shot kind.
import { SHEET, speedForDistance, speedToPower } from './config.js';
import { distanceToTee } from './physics.js';
import { stonesInHouse } from './rules.js';

// Difficulty scales the AI's aim and power errors. Club is the original
// medium strength; Easy misses wider, Pro barely misses.
export const AI_DIFFICULTY = {
  easy: { angle: 1.8, power: 1.8 },
  club: { angle: 1.0, power: 1.0 },
  pro: { angle: 0.5, power: 0.5 },
};

export function difficultyScale(difficulty) {
  return AI_DIFFICULTY[difficulty] || AI_DIFFICULTY.club;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function aimAt(tx, ty) {
  const dx = tx - SHEET.hackX;
  const dy = SHEET.hackY - ty;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

function withError(angleDeg, power, angleErr = 2, powerErr = 6, scale = AI_DIFFICULTY.club) {
  return {
    angleDeg: angleDeg + rand(-angleErr * scale.angle, angleErr * scale.angle),
    power: Math.max(5, Math.min(100, power + rand(-powerErr * scale.power, powerErr * scale.power))),
  };
}

export function chooseShot(stones, difficulty = 'club') {
  const scale = difficultyScale(difficulty);
  const redInHouse = stonesInHouse(stones, 'red');
  const yellowInHouse = stonesInHouse(stones, 'yellow');
  const redShot = redInHouse.length > 0 ? redInHouse[0] : null;
  const roll = Math.random();

  // Red holds shot: often try to remove it, sometimes guard or draw.
  if (redShot) {
    if (roll < 0.45) return takeout(redShot.stone);
    if (roll < 0.7) return guard();
    return draw();
  }
  // House is open: mostly draw, sometimes guard.
  if (roll < 0.7) return draw();
  return guard();

  function draw() {
    // Aim a touch past the button (towards the hack) so the stone stops
    // in the house even at the top of the aim error: a draw that runs
    // long past the back line is out of play.
    const tx = SHEET.teeX + rand(-25, 25);
    const ty = SHEET.teeY + rand(15, 40);
    const dist = SHEET.hackY - ty;
    const speed = speedForDistance(dist, 0);
    const shot = withError(aimAt(tx, ty), speedToPower(speed), 1.6, 3, scale);
    return {
      ...shot,
      curlDir: Math.random() < 0.5 ? -1 : 1,
      kind: 'draw',
      target: { x: tx, y: ty },
    };
  }

  function guard() {
    // Stop in front of the house, just past the far hog line, slightly off
    // centre so it actually guards something.
    const tx = SHEET.teeX + (Math.random() < 0.5 ? -1 : 1) * rand(35, 80);
    const ty = SHEET.hogFarY + rand(12, 45);
    const dist = SHEET.hackY - ty;
    const speed = speedForDistance(dist, 0);
    const shot = withError(aimAt(tx, ty), speedToPower(speed), 1.8, 5, scale);
    return { ...shot, curlDir: 0, kind: 'guard', target: { x: tx, y: ty } };
  }

  function takeout(target) {
    // Hit the red stone with enough speed left to knock it out, and let
    // the yellow stone roll on a little after the hit.
    const dist = Math.hypot(target.x - SHEET.hackX, target.y - SHEET.hackY);
    const speed = speedForDistance(dist, 170);
    const shot = withError(aimAt(target.x, target.y), speedToPower(speed), 1.2, 4, scale);
    return {
      ...shot,
      curlDir: 0,
      kind: 'takeout',
      target: { x: target.x, y: target.y },
    };
  }
}

// How far the AI's stone is from where it meant to go, for the shot log.
export function describeShot(shot, stone) {
  if (!stone || stone.out) return `${shot.kind} — out of play`;
  const d = Math.hypot(stone.x - shot.target.x, stone.y - shot.target.y);
  return `${shot.kind} — stopped ${Math.round(d)}px from its spot`;
}
