// Sheet geometry and tuning for the curling game.
// All distances are canvas pixels. The sheet is a stylised vertical sheet:
// the hack sits at the bottom, the house at the top, as a top-down view.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const SHEET = {
  left: 425,
  right: 855,
  top: 25,
  bottom: 695,
  // centre of the house (the tee)
  teeX: 640,
  teeY: 180,
  // house rings (12ft / 8ft / 4ft + button), drawn as circles
  houseR: 90,
  ring8R: 60,
  ring4R: 30,
  buttonR: 15,
  // lines
  backY: 152,
  hogFarY: 340,
  hogNearY: 560,
  // hack (where stones are delivered from)
  hackX: 640,
  hackY: 650,
  stoneR: 11,
};

// A stone counts as in the house when its centre is within this distance
// of the tee (house radius + one stone radius, as in real curling).
export const HOUSE_COUNT_R = SHEET.houseR + SHEET.stoneR;

// The free guard zone: between the front edge of the house and the far hog
// line, for stones not in the house.
export const FGZ_TOP = SHEET.teeY + SHEET.houseR; // 270
export const FGZ_BOTTOM = SHEET.hogFarY; // 340

export const PHYSICS = {
  // constant ice friction, px/s^2
  friction: 150,
  // lateral (curl) acceleration at full speed, px/s^2
  curlAccel: 24,
  // stone-stone restitution
  restitution: 0.86,
  // below this speed a stone is considered stopped, px/s
  stopSpeed: 3,
  // sweeping: friction and curl multipliers while sweeping
  sweepFriction: 0.72,
  sweepCurl: 0.35,
  // delivery: power 0..100 maps to release speed px/s
  minSpeed: 100,
  maxSpeed: 520,
};

export const GAME = {
  ends: 6,
  stonesPerTeamPerEnd: 8,
  // aim angle limits, degrees from straight up the sheet
  maxAimDeg: 20,
  // power meter zones (percent) shown to the player
  powerZones: [
    { from: 0, to: 45, label: 'SHORT' },
    { from: 45, to: 62, label: 'GUARD' },
    { from: 62, to: 78, label: 'DRAW' },
    { from: 78, to: 100, label: 'TAKEOUT' },
  ],
};

export const TEAMS = {
  red: { name: 'RED', color: '#d7263d', dark: '#8f1626', light: '#ff5a6e', handle: '#d7263d' },
  yellow: { name: 'YELLOW', color: '#f2b705', dark: '#a67c00', light: '#ffd94d', handle: '#f2b705' },
};

export function powerToSpeed(power) {
  const p = Math.max(0, Math.min(100, power));
  return PHYSICS.minSpeed + (p / 100) * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
}

// Release speed needed to arrive at a point `dist` px up the sheet with
// `residual` px/s still left (0 = stop exactly there).
export function speedForDistance(dist, residual = 0) {
  return Math.sqrt(residual * residual + 2 * PHYSICS.friction * Math.max(0, dist));
}

export function speedToPower(speed) {
  return Math.max(0, Math.min(100, ((speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed)) * 100));
}
