// Curling rules: end scoring, hammer, and the simplified free guard zone.
// Pure functions over the game state; the game loop in main.js owns the
// timing of when they run.
import { SHEET, HOUSE_COUNT_R, FGZ_TOP, FGZ_BOTTOM, GAME } from './config.js';
import { distanceToTee } from './physics.js';

// Stones in the house, nearest first, for one team.
export function stonesInHouse(stones, team) {
  return stones
    .filter((s) => !s.out && s.team === team && distanceToTee(s) < HOUSE_COUNT_R)
    .map((s) => ({ stone: s, dist: distanceToTee(s) }))
    .sort((a, b) => a.dist - b.dist);
}

// Score one finished end. Only stones in the house closer than the
// opponent's closest stone count, one point each.
export function scoreEnd(stones) {
  const red = stonesInHouse(stones, 'red');
  const yellow = stonesInHouse(stones, 'yellow');
  const result = { red: 0, yellow: 0, redCounting: [], yellowCounting: [] };
  if (red.length > 0 && (yellow.length === 0 || red[0].dist < yellow[0].dist)) {
    const limit = yellow.length === 0 ? Infinity : yellow[0].dist;
    result.redCounting = red.filter((s) => s.dist < limit);
    result.red = result.redCounting.length;
  } else if (yellow.length > 0 && (red.length === 0 || yellow[0].dist < red[0].dist)) {
    const limit = red.length === 0 ? Infinity : red[0].dist;
    result.yellowCounting = yellow.filter((s) => s.dist < limit);
    result.yellow = result.yellowCounting.length;
  }
  return result;
}

// Hammer for the next end: the team that did not score gets it; a blank
// end keeps the hammer where it was.
export function nextHammer(scored, hammer) {
  if (scored.red > 0) return 'yellow';
  if (scored.yellow > 0) return 'red';
  return hammer;
}

// A stone is a guard when it rests in the free guard zone: between the
// front edge of the house and the far hog line, and not in the house.
export function isGuard(stone) {
  return (
    !stone.out &&
    !stone.moving &&
    stone.y > FGZ_TOP &&
    stone.y < FGZ_BOTTOM &&
    distanceToTee(stone) >= HOUSE_COUNT_R
  );
}

// Snapshot the opponent's guards before a shot, so a free-guard-zone foul
// can put them back. Returns [{stone, x, y}].
export function snapshotGuards(stones, deliveringTeam) {
  const other = deliveringTeam === 'red' ? 'yellow' : 'red';
  return stones
    .filter((s) => s.team === other && isGuard(s))
    .map((s) => ({ stone: s, x: s.x, y: s.y }));
}

// After a shot settles: which snapshotted guards were removed? A guard is
// gone when it is marked out or has moved far from its snapshot spot.
export function removedGuards(snapshot) {
  return snapshot.filter((g) => g.stone.out || Math.hypot(g.stone.x - g.x, g.stone.y - g.y) > 60);
}

// The free guard zone protects guards until the fifth stone of the end is
// delivered: while fewer than four stones have been thrown this end, a
// guard may not be removed by the other team.
export function fgzActive(stonesThrownThisEnd) {
  return stonesThrownThisEnd < GAME.stonesPerTeamPerEnd / 2;
}

// Stones left for a team this end, from the throw count and the hammer —
// never from the stones still on the sheet, because out-of-play stones
// are deleted after a shot settles. Teams alternate and the non-hammer
// team throws first, so after N stones the first team threw ceil(N/2)
// and the other floor(N/2).
export function stonesLeftThisEnd(team, hammer, stonesThrown) {
  const first = hammer === 'red' ? 'yellow' : 'red';
  const thrownByTeam = team === first ? Math.ceil(stonesThrown / 2) : Math.floor(stonesThrown / 2);
  return Math.max(0, GAME.stonesPerTeamPerEnd - thrownByTeam);
}

// Who throws next: teams alternate, and the hammer team throws the last
// stone of the end. `stonesThrown` counts stones delivered so far this end.
export function nextTurn(hammer, stonesThrown) {
  // Stone 1 goes to the non-hammer team, then they alternate, so the
  // hammer team throws the last stone of the end.
  const first = hammer === 'red' ? 'yellow' : 'red';
  return stonesThrown % 2 === 0 ? first : hammer;
}

export function endIsOver(stonesThrown) {
  return stonesThrown >= GAME.stonesPerTeamPerEnd * 2;
}
