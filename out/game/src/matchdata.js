// Match data: per-match points and per-team stats, plus a match history
// kept across matches in localStorage. Pure data, no DOM: main.js owns
// when each record call happens, and renders the rows this module returns.
//
// A steal is an end won without the hammer. "In house" counts stones in
// the house when an end finishes. A takeout is credited when a team's
// shot knocks at least one opponent stone out of play.
import { stonesInHouse } from './rules.js';

export const HISTORY_KEY = 'curling-topdown-match-history';

export function createMatchData() {
  return {
    points: { red: 0, yellow: 0 },
    endsWon: { red: 0, yellow: 0 },
    steals: { red: 0, yellow: 0 },
    blanks: 0,
    biggestEnd: { red: 0, yellow: 0 },
    inHouse: { red: 0, yellow: 0 },
    takeouts: { red: 0, yellow: 0 },
  };
}

// Record one finished end. `hammer` is the hammer of the end just played,
// before main.js moves it to the team that did not score.
export function recordEnd(md, scored, hammer, stones) {
  md.points.red += scored.red;
  md.points.yellow += scored.yellow;
  if (scored.red > 0) {
    md.endsWon.red++;
    md.biggestEnd.red = Math.max(md.biggestEnd.red, scored.red);
    if (hammer !== 'red') md.steals.red++;
  } else if (scored.yellow > 0) {
    md.endsWon.yellow++;
    md.biggestEnd.yellow = Math.max(md.biggestEnd.yellow, scored.yellow);
    if (hammer !== 'yellow') md.steals.yellow++;
  } else {
    md.blanks++;
  }
  md.inHouse.red += stonesInHouse(stones, 'red').length;
  md.inHouse.yellow += stonesInHouse(stones, 'yellow').length;
  return md;
}

// Credit a takeout: `outCount` opponent stones left the sheet on this shot.
export function recordTakeouts(md, team, outCount) {
  if (outCount > 0) md.takeouts[team] += outCount;
  return md;
}

export function createHistory() {
  return { matches: 0, wins: { red: 0, yellow: 0 }, draws: 0, points: { red: 0, yellow: 0 } };
}

// Fold a finished match into the history. `winner` is 'red', 'yellow' or
// null for a tied match. Returns the history object.
export function recordMatch(history, md, winner) {
  history.matches++;
  history.points.red += md.points.red;
  history.points.yellow += md.points.yellow;
  if (winner === 'red') history.wins.red++;
  else if (winner === 'yellow') history.wins.yellow++;
  else history.draws++;
  return history;
}

// Rows for the match-data table, in display order: [label, red, yellow].
export function matchRows(md) {
  return [
    ['Points', md.points.red, md.points.yellow],
    ['Ends won', md.endsWon.red, md.endsWon.yellow],
    ['Steals', md.steals.red, md.steals.yellow],
    ['Biggest end', md.biggestEnd.red, md.biggestEnd.yellow],
    ['Stones in house', md.inHouse.red, md.inHouse.yellow],
    ['Takeouts landed', md.takeouts.red, md.takeouts.yellow],
    ['Blank ends', md.blanks, md.blanks],
  ];
}

export function historyLine(history) {
  if (history.matches === 0) return 'No past matches yet — finish this one and it counts here.';
  return (
    `Across ${history.matches} match${history.matches === 1 ? '' : 'es'}: ` +
    `Red wins ${history.wins.red} · Yellow wins ${history.wins.yellow} · ` +
    `Draws ${history.draws} · Total points ${history.points.red}–${history.points.yellow}`
  );
}

// localStorage is guarded: a blocked or unavailable store just means no
// history is kept, never a crash. `store` is injectable for tests.
export function loadHistory(store) {
  const s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return createHistory();
  try {
    const raw = s.getItem(HISTORY_KEY);
    if (!raw) return createHistory();
    const h = JSON.parse(raw);
    if (
      typeof h !== 'object' || h === null || typeof h.matches !== 'number' ||
      !h.wins || typeof h.wins.red !== 'number' || typeof h.wins.yellow !== 'number' ||
      typeof h.draws !== 'number' || !h.points ||
      typeof h.points.red !== 'number' || typeof h.points.yellow !== 'number'
    ) {
      return createHistory();
    }
    return h;
  } catch {
    return createHistory();
  }
}

export function saveHistory(history, store) {
  const s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return false;
  try {
    s.setItem(HISTORY_KEY, JSON.stringify(history));
    return true;
  } catch {
    return false;
  }
}
