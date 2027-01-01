// Deterministic demo states for screenshots and testing, reached with
// ?shot=start|play|end (and &seed=N). They never affect normal play: the
// hook only runs when the query string names a shot.
//
//   start: end 1, fresh sheet, red to throw, aim line showing.
//   play:  end 3 mid-game, stones from both teams in and around the
//          house, one red stone sliding with a brush trail behind it.
//   end:   end 2 just finished, scoring summary overlay showing.
import { SHEET } from './config.js';
import { makeStone } from './physics.js';
import { scoreEnd } from './rules.js';
import { createMatchData, createHistory } from './matchdata.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function place(team, x, y) {
  const s = makeStone(team, x, y);
  return s;
}

export function applyDemo(game, shot, seed) {
  const rnd = mulberry32(seed || 1);
  if (shot === 'start') {
    game.newMatch(rnd);
    // The cover shot is always red to throw, with yellow holding the
    // hammer (so red throwing first is consistent with the hammer rule).
    game.state.hammer = 'yellow';
    game.state.turn = 'red';
    game.state.phase = 'aim';
    game.aim.angleDeg = -3;
    game.aim.power = 68;
    game.aim.curlDir = 1;
    game.message = 'Your throw — aim with the mouse, hold to charge power, release to throw.';
    // A fresh match: empty match data and no past history, whatever a
    // previous session left in localStorage.
    game.history = createHistory();
    return true;
  }
  if (shot === 'play') {
    game.newMatch(rnd);
    game.state.end = 3;
    game.state.scores = { red: 2, yellow: 1 };
    game.state.hammer = 'yellow';
    game.state.stonesThrown = 9;
    game.state.turn = 'red';
    game.state.endScores = [
      { red: 2, yellow: 0 },
      { red: 0, yellow: 1 },
    ];
    const stones = [
      place('red', 640, 176), // shot stone, on the button
      place('yellow', 674, 198),
      place('red', 598, 212),
      place('yellow', 702, 150),
      place('red', 640, 300), // guard, free guard zone
      place('yellow', 588, 316), // guard
      place('red', 702, 252),
      place('yellow', 578, 140),
      place('red', 662, 292),
    ];
    stones.forEach((s, i) => {
      s.id = i + 1;
    });
    // One red stone mid-slide, sweeping, with a brush trail behind it.
    const sliding = place('red', 612, 430);
    sliding.id = 10;
    sliding.vx = 6;
    sliding.vy = -255;
    sliding.moving = true;
    sliding.curlDir = 1;
    sliding.crossedHog = false;
    stones.push(sliding);
    game.state.stones = stones;
    game.state.delivered = sliding;
    game.state.phase = 'sliding';
    game.state.sweeping = true;
    game.state.trails = [];
    for (let i = 0; i < 14; i++) {
      game.state.trails.push({
        x: 612 - i * 1.5,
        y: 430 + i * 10,
        angle: Math.PI / 2,
        alpha: 0.3 - i * 0.012,
      });
    }
    game.shotLog = [
      'Yellow threw — 64% power, +1.5°, curl straight',
      'Red threw — 66% power, -2.0°, curl right',
      'Yellow threw — 58% power, +3.0°, curl straight',
    ];
    // Match data to match the scoreboard (2–1 after two ends).
    const md = createMatchData();
    md.points = { red: 2, yellow: 1 };
    md.endsWon = { red: 1, yellow: 1 };
    md.biggestEnd = { red: 2, yellow: 1 };
    md.inHouse = { red: 3, yellow: 3 };
    game.matchData = md;
    game.history = createHistory();
    game.aim.angleDeg = 2;
    game.aim.power = 70;
    game.message = 'Sweeping! Hold S or the mouse button to carry it further.';
    return true;
  }
  if (shot === 'end') {
    game.newMatch(rnd);
    game.state.end = 2;
    game.state.scores = { red: 3, yellow: 0 };
    game.state.hammer = 'yellow';
    game.state.endScores = [{ red: 1, yellow: 0 }];
    const stones = [
      place('red', 646, 168),
      place('red', 618, 204),
      place('yellow', 686, 214),
      place('red', 700, 260),
      place('yellow', 590, 300),
      place('red', 640, 306),
      place('yellow', 706, 158),
      place('red', 576, 190),
    ];
    stones.forEach((s, i) => {
      s.id = i + 1;
    });
    game.state.stones = stones;
    game.state.stonesThrown = 16;
    game.state.phase = 'end-summary';
    game.state.lastScore = scoreEnd(stones);
    game.message = 'End 2 — Red scores 2.';
    game.shotLog = [
      'End 2: Red scores 2',
      'Red threw — 67% power, +1.0°, curl right',
      'Yellow threw — 62% power, -2.5°, curl straight',
    ];
    // Match data to match the scoreboard (3–0 after two ends, red stole
    // end 2 without the hammer).
    const md = createMatchData();
    md.points = { red: 3, yellow: 0 };
    md.endsWon = { red: 2, yellow: 0 };
    md.steals = { red: 1, yellow: 0 };
    md.biggestEnd = { red: 2, yellow: 0 };
    md.inHouse = { red: 4, yellow: 2 };
    game.matchData = md;
    game.history = createHistory();
    game.showEndSummary('Red scores 2', game.state.lastScore);
    return true;
  }
  if (shot === 'measure') {
    // The house-view shot: end 4 just finished in a 2-player match, with
    // several stones crowded near the button and the magnified measure
    // inset large and centred. The end-summary overlay is left hidden so
    // the inset is fully visible in the screenshot.
    game.newMatch(rnd);
    game.mode = '2p';
    game.houseViewLarge = true;
    game.state.end = 4;
    game.state.scores = { red: 4, yellow: 2 };
    game.state.hammer = 'red';
    game.state.stonesThrown = 16;
    game.state.turn = 'red';
    game.state.endScores = [
      { red: 2, yellow: 0 },
      { red: 0, yellow: 2 },
      { red: 1, yellow: 0 },
      { red: 1, yellow: 0 },
    ];
    const stones = [
      place('red', 648, 172), // ~0.3 ft from the button: shot stone
      place('yellow', 668, 196), // ~1.1 ft
      place('red', 612, 200), // ~1.2 ft
      place('yellow', 700, 150), // ~2.2 ft
      place('red', 592, 150), // ~2.0 ft
      place('yellow', 640, 252), // ~2.4 ft
      place('red', 700, 232), // ~2.9 ft
      place('yellow', 578, 212), // ~2.5 ft
    ];
    stones.forEach((s, i) => {
      s.id = i + 1;
    });
    game.state.stones = stones;
    game.state.phase = 'end-summary';
    game.state.lastScore = scoreEnd(stones);
    // Sample match data, so the panel reads as a played match.
    const md = createMatchData();
    md.points = { red: 4, yellow: 2 };
    md.endsWon = { red: 3, yellow: 1 };
    md.steals = { red: 1, yellow: 0 };
    md.blanks = 0;
    md.biggestEnd = { red: 2, yellow: 2 };
    md.inHouse = { red: 9, yellow: 7 };
    md.takeouts = { red: 2, yellow: 1 };
    game.matchData = md;
    const history = createHistory();
    history.matches = 5;
    history.wins = { red: 3, yellow: 2 };
    history.points = { red: 18, yellow: 15 };
    game.history = history;
    game.message = 'End 4 — Red scores 1. House measured: red closest at 0.3 ft.';
    game.shotLog = [
      'End 4: Red scores 1',
      'Red threw — 66% power, +1.0°, curl right',
      'Yellow threw — 70% power, -2.0°, curl straight',
    ];
    game.syncUI();
    return true;
  }
  return false;
}
