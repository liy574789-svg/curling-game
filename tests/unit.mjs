// Node unit checks for the curling game's pure modules (no DOM needed).
// Run: node tests/unit.mjs   (exit code 0 = all pass)
//
// The original 22-check file (/tmp/test-curling.mjs) was lost with /tmp, so
// this suite re-derives the same coverage from game/src/*.js and adds the
// regression checks for the stones-remaining pips bug: stonesLeftThisEnd
// must come from the throw count and the hammer, never from the stones
// still on the sheet, because out-of-play stones are deleted after a shot
// settles (see game/src/main.js resolveShot).

import { GAME, powerToSpeed, speedForDistance, speedToPower } from '../game/src/config.js';
import { makeStone, stepStones, resolveCollisions, anyMoving, predictPath, distanceToTee } from '../game/src/physics.js';
import {
  stonesInHouse,
  scoreEnd,
  nextHammer,
  isGuard,
  snapshotGuards,
  removedGuards,
  fgzActive,
  stonesLeftThisEnd,
  nextTurn,
  endIsOver,
} from '../game/src/rules.js';
import { chooseShot, describeShot, difficultyScale, AI_DIFFICULTY } from '../game/src/ai.js';
import {
  createMatchData,
  recordEnd,
  recordTakeouts,
  createHistory,
  recordMatch,
  matchRows,
  historyLine,
  loadHistory,
  saveHistory,
} from '../game/src/matchdata.js';
import { measureStones, drawHouseView, FT_PER_PX } from '../game/src/houseview.js';

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}`);
  }
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---- config ---------------------------------------------------------------
check('powerToSpeed(0) = minSpeed 100', powerToSpeed(0) === 100);
check('powerToSpeed(100) = maxSpeed 520', powerToSpeed(100) === 520);
check('powerToSpeed(50) = 310', powerToSpeed(50) === 310);
check('speedForDistance(0) = 0', speedForDistance(0) === 0);
check('speedForDistance(150) = sqrt(2*150*150)', approx(speedForDistance(150), Math.sqrt(45000)));
check('speedToPower round-trips 100/520/310', speedToPower(100) === 0 && speedToPower(520) === 100 && speedToPower(310) === 50);

// ---- physics --------------------------------------------------------------
{
  const s = makeStone('red', 640, 650);
  check(
    'makeStone defaults',
    s.team === 'red' && s.x === 640 && s.y === 650 && s.vx === 0 && s.vy === 0 &&
      s.moving === false && s.out === false && s.crossedHog === false && s.curlDir === 0,
  );
}
{
  // vy=-350 stops after ~408px: y ~242, past the far hog line, in play.
  const s = makeStone('red', 640, 650);
  s.vy = -350;
  s.moving = true;
  for (let i = 0; i < 600 && s.moving; i++) stepStones([s], 1 / 60, false, null);
  check('stone stops past the hog line, in play', !s.moving && !s.out && s.crossedHog && s.y > 230 && s.y < 250);
}
{
  // vy=-520 runs past the back line and is out of play.
  const s = makeStone('red', 640, 650);
  s.vy = -520;
  s.moving = true;
  for (let i = 0; i < 600 && s.moving; i++) stepStones([s], 1 / 60, false, null);
  check('stone past the back line is out', s.out && !s.moving);
}
{
  // vx=-100 from x=430 slides out the left side of the sheet.
  const s = makeStone('yellow', 430, 400);
  s.vx = -100;
  s.moving = true;
  for (let i = 0; i < 120 && s.moving; i++) stepStones([s], 1 / 60, false, null);
  check('stone out the side is out', s.out && !s.moving);
}
{
  const a = makeStone('red', 640, 650);
  a.moving = true;
  const b = makeStone('yellow', 640, 650);
  const c = makeStone('red', 640, 650);
  c.moving = true;
  c.out = true;
  check('anyMoving: moving stone -> true', anyMoving([a, b]));
  check('anyMoving: no moving stone -> false', !anyMoving([b]));
  check('anyMoving: moving but out -> false', !anyMoving([c]));
}
{
  const pts = predictPath(0, 300, 0);
  check(
    'predictPath: points from the hack, y decreasing',
    pts.length > 0 && pts[0].y < 650 && pts[0].y > 630 && pts[pts.length - 1].y < 400 &&
      pts.every((p) => p.x === 640) && pts.every((p, i) => i === 0 || p.y < pts[i - 1].y),
  );
}
check('distanceToTee: tee=0, 30px right=30, 100px up=100',
  distanceToTee({ x: 640, y: 180 }) === 0 &&
    distanceToTee({ x: 670, y: 180 }) === 30 &&
    distanceToTee({ x: 640, y: 280 }) === 100);
{
  // Equal-mass hit: the moving stone nearly stops, the target takes the speed.
  const a = makeStone('red', 640, 400);
  a.vy = -100;
  a.moving = true;
  const b = makeStone('yellow', 640, 380);
  resolveCollisions([a, b], null);
  check('collision: stones separate and speed transfers',
    Math.hypot(b.x - a.x, b.y - a.y) >= 21.9 && b.vy < -50 && a.vy > -50);
}

// ---- rules: scoring -------------------------------------------------------
check('scoreEnd: red closer scores 1',
  (() => {
    const r = scoreEnd([makeStone('red', 646, 168), makeStone('yellow', 686, 214)]);
    return r.red === 1 && r.yellow === 0 && r.redCounting.length === 1;
  })());
check('scoreEnd: yellow closer scores 1',
  (() => {
    const r = scoreEnd([makeStone('red', 700, 180), makeStone('yellow', 670, 180)]);
    return r.red === 0 && r.yellow === 1;
  })());
check('scoreEnd: two red closer than yellow scores 2',
  (() => {
    const r = scoreEnd([makeStone('red', 660, 180), makeStone('red', 640, 220), makeStone('yellow', 690, 180)]);
    return r.red === 2 && r.yellow === 0;
  })());
check('scoreEnd: empty sheet is blank',
  (() => {
    const r = scoreEnd([]);
    return r.red === 0 && r.yellow === 0;
  })());
check('scoreEnd: out stones do not count',
  (() => {
    const s = makeStone('red', 640, 180);
    s.out = true;
    return scoreEnd([s]).red === 0;
  })());
check('stonesInHouse: nearest first',
  (() => {
    const list = stonesInHouse(
      [makeStone('red', 700, 180), makeStone('red', 660, 180), makeStone('red', 640, 220)],
      'red',
    );
    return list.length === 3 && list[0].dist < list[1].dist && list[1].dist < list[2].dist;
  })());

// ---- rules: hammer, turn, end --------------------------------------------
check('nextHammer: red scores -> yellow', nextHammer({ red: 2, yellow: 0 }, 'red') === 'yellow');
check('nextHammer: yellow scores -> red', nextHammer({ red: 0, yellow: 1 }, 'yellow') === 'red');
check('nextHammer: blank end keeps hammer', nextHammer({ red: 0, yellow: 0 }, 'red') === 'red');
check('nextTurn: hammer yellow, 0 thrown -> red', nextTurn('yellow', 0) === 'red');
check('nextTurn: hammer yellow, 1 thrown -> yellow', nextTurn('yellow', 1) === 'yellow');
check('nextTurn: hammer red, 0 thrown -> yellow', nextTurn('red', 0) === 'yellow');
check('nextTurn: hammer red, 15 thrown -> red (last stone)', nextTurn('red', 15) === 'red');
check('endIsOver: 15 no, 16 yes', !endIsOver(15) && endIsOver(16));
check('fgzActive: 3 yes, 4 no', fgzActive(3) && !fgzActive(4));

// ---- rules: free guard zone ------------------------------------------------
check('isGuard: stone in the FGZ', isGuard({ team: 'red', x: 640, y: 300, moving: false, out: false }));
check('isGuard: stone in the house is not a guard', !isGuard({ team: 'red', x: 640, y: 180, moving: false, out: false }));
check('isGuard: moving stone is not a guard', !isGuard({ team: 'red', x: 640, y: 300, moving: true, out: false }));
check('isGuard: out stone is not a guard', !isGuard({ team: 'red', x: 640, y: 300, moving: false, out: true }));
check('snapshotGuards: only the opponent guards',
  (() => {
    const stones = [
      { team: 'yellow', x: 640, y: 300, moving: false, out: false },
      { team: 'yellow', x: 640, y: 180, moving: false, out: false },
      { team: 'red', x: 600, y: 300, moving: false, out: false },
    ];
    return snapshotGuards(stones, 'red').length === 1;
  })());
check('removedGuards: out or moved >60px counts, unmoved does not',
  (() => {
    const g1 = { team: 'yellow', x: 640, y: 300, moving: false, out: false };
    const g2 = { team: 'yellow', x: 600, y: 300, moving: false, out: false };
    const snap = snapshotGuards([g1, g2], 'red');
    if (removedGuards(snap).length !== 0) return false;
    g1.out = true;
    if (removedGuards(snap).length !== 1) return false;
    g1.out = false;
    g2.y = 370; // moved 70px
    return removedGuards(snap).length === 1;
  })());

// ---- REGRESSION: stones left per team -------------------------------------
// The old code counted stones still on the sheet, so a stone that went out
// of play (deleted from the array) showed as still available. The count
// must come from stonesThrown + hammer only: teams alternate, the
// non-hammer team throws first, so after N stones the first team threw
// ceil(N/2) and the other floor(N/2). The stones array is not even an
// argument any more, so out-of-play stones cannot skew the count.
check('pips: play demo (thrown 9, hammer yellow) -> red 3, yellow 4',
  stonesLeftThisEnd('red', 'yellow', 9) === 3 && stonesLeftThisEnd('yellow', 'yellow', 9) === 4);
check('pips: end demo (thrown 16, hammer yellow) -> 0 / 0',
  stonesLeftThisEnd('red', 'yellow', 16) === 0 && stonesLeftThisEnd('yellow', 'yellow', 16) === 0);
check('pips: mirror (thrown 9, hammer red) -> red 4, yellow 3',
  stonesLeftThisEnd('red', 'red', 9) === 4 && stonesLeftThisEnd('yellow', 'red', 9) === 3);
check('pips: fresh end (thrown 0) -> 8 / 8 either hammer',
  stonesLeftThisEnd('red', 'yellow', 0) === 8 && stonesLeftThisEnd('yellow', 'yellow', 0) === 8 &&
    stonesLeftThisEnd('red', 'red', 0) === 8 && stonesLeftThisEnd('yellow', 'red', 0) === 8);
check('pips: first stone (thrown 1, hammer yellow) -> red 7, yellow 8',
  stonesLeftThisEnd('red', 'yellow', 1) === 7 && stonesLeftThisEnd('yellow', 'yellow', 1) === 8);
check('pips: second stone (thrown 2, hammer yellow) -> 7 / 7',
  stonesLeftThisEnd('red', 'yellow', 2) === 7 && stonesLeftThisEnd('yellow', 'yellow', 2) === 7);
check('pips: exhaustive 0..16, both hammers, thrown+left = 16',
  (() => {
    for (const hammer of ['red', 'yellow']) {
      for (let n = 0; n <= 16; n++) {
        const first = hammer === 'red' ? 'yellow' : 'red';
        const other = hammer === 'red' ? 'red' : 'yellow';
        const leftFirst = stonesLeftThisEnd(first, hammer, n);
        const leftOther = stonesLeftThisEnd(other, hammer, n);
        if (leftFirst !== GAME.stonesPerTeamPerEnd - Math.ceil(n / 2)) return false;
        if (leftOther !== GAME.stonesPerTeamPerEnd - Math.floor(n / 2)) return false;
        if (leftFirst + leftOther !== 16 - n) return false;
      }
    }
    return true;
  })());

// ---- ai -------------------------------------------------------------------
check('chooseShot: open house returns a valid draw/guard shot',
  (() => {
    for (let i = 0; i < 10; i++) {
      const s = chooseShot([]);
      if (!['draw', 'guard'].includes(s.kind)) return false;
      if (!(s.power >= 5 && s.power <= 100) || !Number.isFinite(s.angleDeg)) return false;
      if (!Number.isFinite(s.target.x) || !Number.isFinite(s.target.y)) return false;
    }
    return true;
  })());
check('chooseShot: red holding shot returns a valid shot incl. takeout',
  (() => {
    const stones = [makeStone('red', 646, 168)];
    for (let i = 0; i < 10; i++) {
      const s = chooseShot(stones);
      if (!['draw', 'guard', 'takeout'].includes(s.kind)) return false;
      if (!(s.power >= 5 && s.power <= 100) || !Number.isFinite(s.angleDeg)) return false;
    }
    return true;
  })());
check('describeShot: on target and out of play',
  describeShot({ kind: 'draw', target: { x: 640, y: 200 } }, { x: 640, y: 200, out: false }) ===
    'draw — stopped 0px from its spot' &&
    describeShot({ kind: 'draw', target: { x: 640, y: 200 } }, { x: 640, y: 200, out: true }) ===
      'draw — out of play');
check('difficultyScale: easy widens errors, pro tightens them, club is 1',
  difficultyScale('easy').angle > difficultyScale('club').angle &&
    difficultyScale('club').angle === 1 && difficultyScale('club').power === 1 &&
    difficultyScale('pro').angle < difficultyScale('club').angle &&
    difficultyScale('pro').power < difficultyScale('club').power);
check('difficultyScale: unknown difficulty falls back to club',
  difficultyScale('nope') === AI_DIFFICULTY.club);
check('chooseShot: valid shot at every difficulty',
  (() => {
    for (const d of ['easy', 'club', 'pro']) {
      for (let i = 0; i < 5; i++) {
        const s = chooseShot([makeStone('red', 646, 168)], d);
        if (!['draw', 'guard', 'takeout'].includes(s.kind)) return false;
        if (!(s.power >= 5 && s.power <= 100) || !Number.isFinite(s.angleDeg)) return false;
      }
    }
    return true;
  })());

// ---- matchdata ------------------------------------------------------------
check('createMatchData: all counters start at 0',
  (() => {
    const md = createMatchData();
    return md.points.red === 0 && md.endsWon.yellow === 0 && md.steals.red === 0 &&
      md.blanks === 0 && md.biggestEnd.red === 0 && md.inHouse.yellow === 0 && md.takeouts.red === 0;
  })());
check('recordEnd: red scores 2 with the hammer -> no steal, biggest end 2',
  (() => {
    const md = createMatchData();
    recordEnd(md, { red: 2, yellow: 0 }, 'red', [makeStone('red', 646, 168), makeStone('red', 618, 204)]);
    return md.points.red === 2 && md.endsWon.red === 1 && md.steals.red === 0 &&
      md.biggestEnd.red === 2 && md.inHouse.red === 2;
  })());
check('recordEnd: red scores without the hammer -> steal',
  (() => {
    const md = createMatchData();
    recordEnd(md, { red: 1, yellow: 0 }, 'yellow', [makeStone('red', 646, 168)]);
    return md.steals.red === 1 && md.endsWon.red === 1;
  })());
check('recordEnd: yellow scores with the hammer -> no steal',
  (() => {
    const md = createMatchData();
    recordEnd(md, { red: 0, yellow: 3 }, 'yellow', [makeStone('yellow', 670, 180)]);
    return md.steals.yellow === 0 && md.biggestEnd.yellow === 3 && md.points.yellow === 3;
  })());
check('recordEnd: blank end counts a blank, no ends won',
  (() => {
    const md = createMatchData();
    recordEnd(md, { red: 0, yellow: 0 }, 'red', []);
    return md.blanks === 1 && md.endsWon.red === 0 && md.endsWon.yellow === 0;
  })());
check('recordEnd: in-house counts both teams',
  (() => {
    const md = createMatchData();
    recordEnd(md, { red: 1, yellow: 0 }, 'red', [
      makeStone('red', 646, 168), makeStone('yellow', 686, 214), makeStone('red', 640, 300),
    ]);
    return md.inHouse.red === 1 && md.inHouse.yellow === 1;
  })());
check('recordTakeouts: only positive counts accumulate',
  (() => {
    const md = createMatchData();
    recordTakeouts(md, 'red', 2);
    recordTakeouts(md, 'red', 0);
    recordTakeouts(md, 'yellow', 1);
    return md.takeouts.red === 2 && md.takeouts.yellow === 1;
  })());
check('recordMatch: win, draw and points fold into history',
  (() => {
    const h = createHistory();
    const md = createMatchData();
    md.points = { red: 5, yellow: 3 };
    recordMatch(h, md, 'red');
    recordMatch(h, md, null);
    return h.matches === 2 && h.wins.red === 1 && h.draws === 1 &&
      h.points.red === 10 && h.points.yellow === 6;
  })());
check('matchRows: seven rows, points first',
  (() => {
    const md = createMatchData();
    md.points = { red: 4, yellow: 2 };
    const rows = matchRows(md);
    return rows.length === 7 && rows[0][0] === 'Points' && rows[0][1] === 4 && rows[0][2] === 2;
  })());
check('historyLine: empty history and played history',
  historyLine(createHistory()).startsWith('No past matches yet') &&
    historyLine({ matches: 2, wins: { red: 1, yellow: 1 }, draws: 0, points: { red: 7, yellow: 5 } })
      .includes('Across 2 matches'));
{
  // Fake localStorage for the persistence checks.
  const store = { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); } };
  const h = createHistory();
  h.matches = 3;
  h.wins.red = 2;
  check('saveHistory + loadHistory round-trip', saveHistory(h, store) && loadHistory(store).matches === 3 && loadHistory(store).wins.red === 2);
  store._m['curling-topdown-match-history'] = '{not json';
  check('loadHistory: corrupt JSON falls back to empty history', loadHistory(store).matches === 0);
  store._m['curling-topdown-match-history'] = JSON.stringify({ matches: 'three' });
  check('loadHistory: wrong shape falls back to empty history', loadHistory(store).matches === 0);
  check('loadHistory: no store at all falls back to empty history', loadHistory(null).matches === 0);
  check('saveHistory: no store at all returns false', saveHistory(h, null) === false);
}

// ---- houseview ------------------------------------------------------------
check('FT_PER_PX: 30 px is 1 ft', FT_PER_PX * 30 === 1);
check('measureStones: nearest first, only in/near the house, at rest',
  (() => {
    const stones = [
      makeStone('red', 700, 180), // 60 px out, in the house
      makeStone('red', 646, 168), // ~13 px, closest
      makeStone('yellow', 640, 400), // far from the house
      makeStone('red', 640, 650), // at the hack
    ];
    stones[3].moving = true;
    const out = makeStone('yellow', 640, 180);
    out.out = true;
    stones.push(out);
    const m = measureStones(stones);
    return m.length === 2 && m[0].dist < m[1].dist && m[0].team === 'red' &&
      Math.abs(m[0].distFt - m[0].dist / 30) < 1e-9;
  })());
check('measureStones: empty sheet measures nothing', measureStones([]).length === 0);
check('drawHouseView: runs on a stub canvas context and labels feet',
  (() => {
    const texts = [];
    const stub = new Proxy({}, {
      get(_t, k) {
        if (k === 'canvas') return undefined;
        return (...args) => {
          if (k === 'fillText' || k === 'strokeText') texts.push(String(args[0]));
        };
      },
      set() { return true; },
    });
    const scale = drawHouseView(stub, [makeStone('red', 648, 172), makeStone('yellow', 668, 196)], { x: 0, y: 0, w: 420, h: 420 });
    return scale > 0 && texts.some((t) => t.includes('ft'));
  })());

console.log(`unit: ${passed} passed, ${failed} failed (${passed + failed} checks)`);
if (failed > 0) process.exitCode = 1;
