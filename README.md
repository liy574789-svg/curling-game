# Curling — Top-Down Sheet

An original curling game that plays offline in a desktop browser from its
own files. Play **RED** against the computer (Easy, Club or Pro) or share
the keyboard in a local **2-player** match: RED and YELLOW take turns.
Six ends, eight stones each, hammer to the team that did not score. A
magnified **house view** measures the stones in the house in feet, and a
**match data** panel keeps points, ends won, steals, biggest ends and
takeouts — plus a history of past matches.

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

[![rank](https://make.fun/badge/best-curling-game-20261228-2125/liy574789-svg/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/liy574789-svg/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

## How to play

- **Aim** with the mouse (the dotted line previews the path, including the
  curl) or with ←/→. Pick a handle: Q curls left, E curls right, C goes
  straight.
- **Throw:** hold the mouse button to charge power and release to throw, or
  set power with ↑/↓ and press Space. Green is a draw, blue a guard, red a
  takeout.
- **Sweep:** while your stone slides, hold S or the mouse button. The stone
  travels further and curls less, and leaves a brush trail on the ice.
- **Rules:** a stone that never crosses the far hog line is removed. Stones
  past the back line or out the sides are out of play. Guards in front of
  the house cannot be removed before the fifth stone of the end. After 16
  stones, only stones in the house closer than the other team's closest
  stone score. The hammer (last stone) goes to the team that did not score;
  a blank end keeps it.
- **House view:** press V (or the House view button) for a magnified
  measure of the stones in the house, in feet. It opens on its own at the
  end of every end.
- **2 Players:** pick it on the title screen and red and yellow take turns
  at one keyboard — the same aim, power, curl and sweep controls drive
  whichever team is throwing. Match data (points, ends won, steals,
  takeouts) is kept in the right-hand panel and across matches.
- **Keys:** M mute, R new game, H help, Esc close a panel.

## Run it locally

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Node.js 22.18 or later, no install, no network requests, no external
assets. Sounds are synthesised with WebAudio.

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own
code, taken in a desktop browser:

- `1-start.jpg` — end 1, fresh sheet, red to throw (`?shot=start`)
- `2-play.jpg` — end 3 mid-game, stones from both teams in and around the
  house, a red stone sliding with a brush trail (`?shot=play&freeze=1`)
- `3-end.jpg` — end 2 scored, scoring summary (`?shot=end`)
- `4-measure.jpg` — end 4 in a 2-player match, house view measuring the
  stones near the button, match data panel populated (`?shot=measure&freeze=1`)

The `?shot=` query is a test hook only; it never affects normal play.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes
`out/dossier.json` with make.fun's vendored library (`vendor/makefun-game.ts`).

## Files

- `game/index.html` — page, scoreboard, overlays
- `game/src/main.js` — game loop, state machine, delivery, AI turns,
  2-player mode, match data and house view
- `game/src/config.js` — sheet geometry and tuning
- `game/src/physics.js` — sliding, friction, curl, collisions
- `game/src/rules.js` — end scoring, hammer, free guard zone
- `game/src/ai.js` — the yellow opponent's shot choice, Easy/Club/Pro
- `game/src/render.js` — canvas drawing of the sheet and stones
- `game/src/houseview.js` — magnified house inset with distances in feet
- `game/src/matchdata.js` — per-match stats and match history
- `game/src/input.js` — mouse and keyboard
- `game/src/audio.js` — WebAudio sound effects
- `game/src/demo.js` — deterministic demo states for screenshots
- `main.ts` — hand-in program (builds the dossier)
- `serve.ts` — tiny local static server
- `vendor/makefun-game.ts` — make.fun's dossier library, copied unchanged

Entry for the [make.fun best curling game bounty](https://make.fun/bounty/best-curling-game-20261228-2125).
MIT licensed.
