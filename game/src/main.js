// Game orchestration: the state machine, the loop, delivery, sweeping,
// AI turns, end scoring, and the DOM scoreboard and overlays.
//
// Phases: title -> aim -> sliding -> aim ... -> end-summary -> aim ...
// -> final. The yellow team is the AI; red is the player.
import { CANVAS_W, CANVAS_H, SHEET, PHYSICS, GAME, TEAMS, powerToSpeed } from './config.js';
import { SoundBank } from './audio.js';
import { makeStone, stepStones, predictPath, anyMoving, distanceToTee } from './physics.js';
import {
  scoreEnd,
  nextHammer,
  snapshotGuards,
  removedGuards,
  fgzActive,
  nextTurn,
  endIsOver,
  stonesLeftThisEnd,
} from './rules.js';
import { chooseShot, describeShot } from './ai.js';
import { Renderer } from './render.js';
import { Input, angleToPoint } from './input.js';
import { applyDemo } from './demo.js';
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
} from './matchdata.js';

const $ = (id) => document.getElementById(id);

export class Game {
  constructor() {
    this.canvas = $('game');
    this.renderer = new Renderer(this.canvas);
    this.sound = new SoundBank();
    this.aim = { angleDeg: 0, power: 68, curlDir: 0 };
    this.charging = false;
    this.chargeStart = 0;
    this.chargePower = 0;
    this.frozen = false; // demo screenshots: freeze the physics, keep rendering
    this.nextStoneId = 1;
    this.shotLog = [];
    // Match settings, kept across matches: 'ai' (red vs computer) or '2p'
    // (two people at one keyboard), and the computer's strength.
    this.mode = 'ai';
    this.difficulty = 'club';
    // House view: toggled with V, or shown large by a demo state.
    this.houseView = false;
    this.houseViewLarge = false;
    this.currentHouseView = null;
    this.matchData = createMatchData();
    this.history = loadHistory();
    this.newMatch(Math.random);
    this._bindUI();
    this.input = new Input(this.canvas, {
      onAimPoint: (x, y) => this.onAimPoint(x, y),
      onMouseDown: () => this.onMouseDown(),
      onMouseUp: () => this.onMouseUp(),
      onAimStep: (d) => this.onAimStep(d),
      onPowerStep: (d) => this.onPowerStep(d),
      onThrowKey: () => this.onThrowKey(),
      onCurl: (dir) => this.onCurl(dir),
      onSweepKey: (down) => this.onSweepKey(down),
      onHouseView: () => this.toggleHouseView(),
      onMute: () => this.toggleMute(),
      onHelp: () => this.toggleHelp(),
      onRestart: () => this.restart(),
      onEscape: () => this.onEscape(),
    });
    this._fitStage();
    window.addEventListener('resize', () => this._fitStage());
  }

  // ---- match setup -------------------------------------------------------

  // Whose hands are on the controls: in 2-player mode both teams are
  // human; against the computer only red is.
  isHumanTurn() {
    return this.mode === '2p' || this.state.turn === 'red';
  }

  newMatch(rnd) {
    const random = rnd || Math.random;
    this.state = {
      phase: 'title',
      end: 1,
      scores: { red: 0, yellow: 0 },
      endScores: [],
      hammer: random() < 0.5 ? 'red' : 'yellow',
      stones: [],
      stonesThrown: 0,
      turn: 'red',
      delivered: null,
      sweeping: false,
      trails: [],
      lastScore: null,
      lastAiShot: null,
      fgzSnapshot: null,
    };
    this.shotLog = [];
    this.matchData = createMatchData();
    this.houseViewLarge = false;
    this.message = 'Welcome to curling — press Play to start.';
    this.startEnd();
    this.state.phase = 'title';
  }

  startEnd() {
    this.state.stones = [];
    this.state.stonesThrown = 0;
    this.state.turn = nextTurn(this.state.hammer, 0);
    this.state.delivered = null;
    this.state.trails = [];
    this.state.fgzSnapshot = null;
    this.state.phase = 'aim';
    this.aim = { angleDeg: 0, power: 68, curlDir: 0 };
    this.message = `${TEAMS[this.state.turn].name} to throw — end ${this.state.end} of ${GAME.ends}.`;
    this.syncUI();
  }

  // ---- delivery ----------------------------------------------------------

  onAimPoint(x, y) {
    if (this.state.phase !== 'aim' || !this.isHumanTurn()) return;
    if (x < SHEET.left - 40 || x > SHEET.right + 40) return;
    this.aim.angleDeg = angleToPoint(x, y);
    this.syncAimUI();
  }

  onAimStep(d) {
    if (this.state.phase !== 'aim' || !this.isHumanTurn()) return;
    this.aim.angleDeg = Math.max(-GAME.maxAimDeg, Math.min(GAME.maxAimDeg, this.aim.angleDeg + d * 0.5));
    this.syncAimUI();
  }

  onPowerStep(d) {
    if (this.state.phase !== 'aim' || !this.isHumanTurn()) return;
    this.aim.power = Math.max(5, Math.min(100, this.aim.power + d * 2));
    this.syncAimUI();
  }

  onCurl(dir) {
    if (this.state.phase !== 'aim' || !this.isHumanTurn()) return;
    this.aim.curlDir = dir;
    this.syncAimUI();
  }

  onMouseDown() {
    this.sound.ensure();
    if (this.state.phase === 'aim' && this.isHumanTurn()) {
      this.charging = true;
      this.chargeStart = performance.now();
      this.chargePower = 0;
    } else if (this.state.phase === 'sliding') {
      this.onSweepKey(true);
    }
  }

  onMouseUp() {
    if (this.charging) {
      this.charging = false;
      const held = performance.now() - this.chargeStart;
      if (held >= 150) this.throwStone('red', this.aim.angleDeg, Math.max(5, this.chargePower), this.aim.curlDir);
      this.chargePower = 0;
      this.syncAimUI();
    } else if (this.state.phase === 'sliding') {
      this.onSweepKey(false);
    }
  }

  onThrowKey() {
    if (this.state.phase !== 'aim' || !this.isHumanTurn()) return;
    this.throwStone('red', this.aim.angleDeg, this.aim.power, this.aim.curlDir);
  }

  // Returns true when sweeping actually started (a human's stone is sliding).
  onSweepKey(down) {
    const slidingTeam =
      this.state.phase === 'sliding' &&
      this.state.stones.some((s) => s.moving && s.team === this.state.turn);
    if (!slidingTeam || !this.isHumanTurn()) {
      if (this.state.sweeping) this._setSweeping(false);
      return false;
    }
    this._setSweeping(down);
    return true;
  }

  toggleHouseView() {
    // Only during play; the end of an end shows it on its own.
    if (this.state.phase !== 'aim' && this.state.phase !== 'sliding') return;
    this.houseView = !this.houseView;
    this.message = this.houseView ? 'House view on — the inset measures the stones in the house.' : 'House view off.';
    this.syncUI();
  }

  _setSweeping(on) {
    if (this.state.sweeping === on) return;
    this.state.sweeping = on;
    if (on) this.sound.sweepStart();
    else this.sound.sweepStop();
    this.syncAimUI();
  }

  throwStone(team, angleDeg, power, curlDir) {
    const speed = powerToSpeed(power);
    const rad = (angleDeg * Math.PI) / 180;
    const stone = makeStone(team, SHEET.hackX, SHEET.hackY);
    stone.id = this.nextStoneId++;
    stone.vx = Math.sin(rad) * speed;
    stone.vy = -Math.cos(rad) * speed;
    stone.moving = true;
    stone.curlDir = curlDir;
    stone.crossedHog = false;
    this.state.stones.push(stone);
    this.state.delivered = stone;
    this.state.phase = 'sliding';
    this.state.trails = [];
    // Free guard zone: snapshot the opponent's guards while the zone is
    // still protected, so a foul can put them back.
    this.state.fgzSnapshot = fgzActive(this.state.stonesThrown) ? snapshotGuards(this.state.stones, team) : null;
    this.state.stonesThrown++;
    this.shotLog.unshift(
      `${TEAMS[team].name} threw — ${Math.round(power)}% power, ${angleDeg >= 0 ? '+' : ''}${angleDeg.toFixed(1)}°, curl ${curlDir === -1 ? 'left' : curlDir === 1 ? 'right' : 'straight'}`,
    );
    this.sound.slideStart();
    this.message = `${TEAMS[team].name} stone away — ${power}% power.`;
    this.syncUI();
  }

  // ---- the loop ----------------------------------------------------------

  start() {
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      if (!this.frozen) this.update(dt);
      this.render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  update(dt) {
    if (this.charging) {
      this.chargePower = Math.min(100, this.chargePower + (dt * 100) / 1.4);
      this.syncAimUI();
    }
    if (this.state.phase !== 'sliding') return;
    // Two substeps keep fast stones from tunnelling through each other.
    const sub = dt / 2;
    for (let i = 0; i < 2; i++) {
      stepStones(this.state.stones, sub, this.state.sweeping, (impact) => {
        this.sound.click(Math.min(1, impact / 400));
      });
    }
    // Brush trail: record where the sweeping stone has been.
    const moving = this.state.stones.find((s) => s.moving && s.team === this.state.turn);
    if (this.state.sweeping && moving) {
      this.state.trails.push({
        x: moving.x,
        y: moving.y + 16,
        angle: Math.atan2(moving.vy, moving.vx),
        alpha: 0.3,
      });
      if (this.state.trails.length > 220) this.state.trails.shift();
    }
    const maxSpeed = Math.max(0, ...this.state.stones.map((s) => Math.hypot(s.vx, s.vy)));
    this.sound.slideSetSpeed(maxSpeed / PHYSICS.maxSpeed);
    if (!anyMoving(this.state.stones)) this.resolveShot();
  }

  // ---- after a stone settles ---------------------------------------------

  resolveShot() {
    this.sound.slideStop();
    this._setSweeping(false);
    const st = this.state;
    const delivered = st.delivered;
    let note = '';
    // Hog-line foul: a delivered stone that never crossed the far hog line
    // is removed from play.
    if (delivered && !delivered.out && !delivered.crossedHog) {
      delivered.out = true;
      note = 'Hog-line foul — the stone did not cross the far hog line and is removed.';
    }
    // Free-guard-zone foul: a guard removed before the fifth stone means
    // the delivered stone is removed and the guard is put back.
    if (delivered && st.fgzSnapshot) {
      const removed = removedGuards(st.fgzSnapshot);
      if (removed.length > 0 && !delivered.out) {
        delivered.out = true;
        for (const g of removed) {
          g.stone.out = false;
          g.stone.x = g.x;
          g.stone.y = g.y;
          g.stone.vx = 0;
          g.stone.vy = 0;
          g.stone.moving = false;
        }
        note = 'Free-guard-zone foul — the guard is put back and your stone is removed.';
      }
    }
    // Stones that slid out of play leave the sheet. Count the opponent
    // stones this shot knocked out: a takeout that lands.
    const outCount = st.stones.filter((s) => s.out).length;
    if (delivered) {
      const oppOut = st.stones.filter((s) => s.out && s.team !== delivered.team).length;
      recordTakeouts(this.matchData, delivered.team, oppOut);
    }
    st.stones = st.stones.filter((s) => !s.out);
    if (outCount > 0 && !note) note = `${outCount} stone${outCount > 1 ? 's' : ''} out of play.`;
    if (delivered && delivered.out) {
      this.shotLog.unshift(`${TEAMS[delivered.team].name}: ${note || 'stone removed'}`);
    }
    st.fgzSnapshot = null;
    st.delivered = null;

    if (endIsOver(st.stonesThrown)) {
      this.finishEnd();
      return;
    }
    st.turn = nextTurn(st.hammer, st.stonesThrown);
    st.phase = 'aim';
    this.message = note || `${TEAMS[st.turn].name} to throw — ${GAME.stonesPerTeamPerEnd * 2 - st.stonesThrown} stones left this end.`;
    this.syncUI();
    if (this.mode === 'ai' && st.turn === 'yellow') this.aiTurn();
  }

  finishEnd() {
    const st = this.state;
    const scored = scoreEnd(st.stones);
    st.scores.red += scored.red;
    st.scores.yellow += scored.yellow;
    st.endScores.push({ red: scored.red, yellow: scored.yellow });
    st.lastScore = scored;
    // Record the end before the hammer moves: a steal is an end won
    // without the hammer.
    recordEnd(this.matchData, scored, st.hammer, st.stones);
    st.hammer = nextHammer(scored, st.hammer);
    const summary =
      scored.red > 0
        ? `Red scores ${scored.red}`
        : scored.yellow > 0
          ? `Yellow scores ${scored.yellow}`
          : 'Blank end — no score, hammer stays';
    this.message = `End ${st.end} — ${summary}.`;
    this.shotLog.unshift(`End ${st.end}: ${summary}`);
    this.sound.chime();
    if (st.end >= GAME.ends) {
      st.phase = 'final';
      const winner = st.scores.red > st.scores.yellow ? 'red' : st.scores.yellow > st.scores.red ? 'yellow' : null;
      this.history = recordMatch(this.history, this.matchData, winner);
      saveHistory(this.history);
      this.showFinal();
    } else {
      st.phase = 'end-summary';
      this.showEndSummary(summary, scored);
    }
    this.syncUI();
  }

  // ---- AI -----------------------------------------------------------------

  aiTurn() {
    this.state.phase = 'ai';
    this.message = 'Yellow is thinking…';
    this.syncUI();
    window.setTimeout(() => {
      if (this.state.phase !== 'ai') return;
      const shot = chooseShot(this.state.stones, this.difficulty);
      this.state.lastAiShot = shot;
      // Show the AI's aim for a beat, then throw.
      this.aim = { angleDeg: shot.angleDeg, power: shot.power, curlDir: shot.curlDir };
      this.message = `Yellow plays a ${shot.kind}…`;
      this.syncUI();
      window.setTimeout(() => {
        if (this.state.phase !== 'ai') return;
        this.throwStone('yellow', shot.angleDeg, shot.power, shot.curlDir);
      }, 650);
    }, 750);
  }

  // After the game reaches the aiming phase, start the AI if it is
  // yellow's turn (yellow throws first when red holds the hammer).
  // In 2-player mode there is no AI turn at all.
  maybeStartAi() {
    if (this.mode === 'ai' && this.state.phase === 'aim' && this.state.turn === 'yellow') this.aiTurn();
  }

  // ---- UI -----------------------------------------------------------------

  setMode(mode) {
    this.mode = mode;
    for (const btn of document.querySelectorAll('[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    }
    $('difficulty-row').classList.toggle('dim', mode === '2p');
    $('title-text').textContent =
      mode === '2p'
        ? 'An original top-down curling game. Two players at one keyboard: RED throws first when YELLOW holds the hammer, then you take turns. Six ends, eight stones each, hammer to the team that did not score.'
        : 'An original top-down curling game. You are RED; the computer plays YELLOW. Six ends, eight stones each, hammer to the team that did not score.';
    this.syncUI();
  }

  setDifficulty(difficulty) {
    this.difficulty = difficulty;
    for (const btn of document.querySelectorAll('[data-diff]')) {
      btn.classList.toggle('active', btn.dataset.diff === difficulty);
    }
    this.syncUI();
  }

  _bindUI() {
    $('play-btn').addEventListener('click', () => {
      this.sound.ensure();
      this.sound.blip();
      this.state.phase = 'aim';
      $('title-overlay').classList.add('hidden');
      this.message = `${TEAMS[this.state.turn].name} to throw — end 1 of ${GAME.ends}.`;
      this.syncUI();
      this.maybeStartAi();
    });
    $('next-end-btn').addEventListener('click', () => {
      this.sound.blip();
      $('end-overlay').classList.add('hidden');
      this.state.end++;
      this.startEnd();
      if (this.mode === 'ai' && this.state.turn === 'yellow') this.aiTurn();
    });
    for (const btn of document.querySelectorAll('[data-mode]')) {
      btn.addEventListener('click', () => this.setMode(btn.dataset.mode));
    }
    for (const btn of document.querySelectorAll('[data-diff]')) {
      btn.addEventListener('click', () => this.setDifficulty(btn.dataset.diff));
    }
    $('house-btn').addEventListener('click', () => this.toggleHouseView());
    $('again-btn').addEventListener('click', () => {
      this.sound.blip();
      $('final-overlay').classList.add('hidden');
      this.newMatch(Math.random);
      this.state.phase = 'aim';
      this.syncUI();
      this.maybeStartAi();
    });
    $('help-btn').addEventListener('click', () => this.toggleHelp());
    $('help-close').addEventListener('click', () => this.toggleHelp());
    $('sound-btn').addEventListener('click', () => this.toggleMute());
    $('restart-btn').addEventListener('click', () => this.restart());
    for (const btn of document.querySelectorAll('[data-curl]')) {
      btn.addEventListener('click', () => this.onCurl(Number(btn.dataset.curl)));
    }
  }

  toggleMute() {
    this.sound.ensure();
    this.sound.setMuted(!this.sound.muted);
    $('sound-btn').textContent = this.sound.muted ? '🔇 Sound off' : '🔊 Sound on';
  }

  toggleHelp() {
    $('help-overlay').classList.toggle('hidden');
  }

  onEscape() {
    $('help-overlay').classList.add('hidden');
  }

  restart() {
    this.sound.blip();
    $('end-overlay').classList.add('hidden');
    $('final-overlay').classList.add('hidden');
    this.newMatch(Math.random);
    this.state.phase = 'aim';
    $('title-overlay').classList.add('hidden');
    this.syncUI();
    this.maybeStartAi();
  }

  showEndSummary(summary, scored) {
    const st = this.state;
    $('end-title').textContent = `End ${st.end} — ${summary}`;
    const lines = [];
    const fmt = (list, team) =>
      list.map((s) => `<li>${TEAMS[team].name} stone — ${(s.dist / 30).toFixed(1)} ft from the button</li>`).join('');
    lines.push(fmt(scored.redCounting, 'red'));
    lines.push(fmt(scored.yellowCounting, 'yellow'));
    $('end-detail').innerHTML =
      lines.join('') || '<li>No stone in the house — blank end.</li>';
    $('end-score').textContent = `Score — RED ${st.scores.red} : ${st.scores.yellow} YELLOW`;
    $('end-overlay').classList.remove('hidden');
  }

  showFinal() {
    const st = this.state;
    const winner = st.scores.red > st.scores.yellow ? 'RED' : st.scores.yellow > st.scores.red ? 'YELLOW' : null;
    $('final-title').textContent = winner ? `🏆 ${winner} wins the match!` : '🤝 A tied match!';
    $('final-score').textContent = `Final score — RED ${st.scores.red} : ${st.scores.yellow} YELLOW`;
    $('final-detail').textContent = 'Six ends played. Thanks for playing — press Play again for a rematch.';
    $('final-match-data').innerHTML =
      `<table><tr><th>Match data</th><th>🔴 Red</th><th>🟡 Yellow</th></tr>` +
      matchRows(this.matchData)
        .map(([label, r, y]) => `<tr><td>${label}</td><td>${r}</td><td>${y}</td></tr>`)
        .join('') +
      `</table><p class="tips">${historyLine(this.history)}</p>`;
    $('final-overlay').classList.remove('hidden');
  }

  syncUI() {
    const st = this.state;
    $('end-label').textContent = `END ${st.end} / ${GAME.ends}`;
    $('score-label').textContent = `RED ${st.scores.red}  –  ${st.scores.yellow} YELLOW`;
    $('hammer-label').textContent = `🔨 Hammer: ${TEAMS[st.hammer].name}`;
    $('mode-label').textContent =
      this.mode === '2p' ? '👥 2 Players' : `🖥️ vs Computer · ${this.difficulty === 'club' ? 'Club' : this.difficulty === 'easy' ? 'Easy' : 'Pro'}`;
    const left = (team) => stonesLeftThisEnd(team, st.hammer, st.stonesThrown);
    $('stones-red').textContent = '●'.repeat(Math.max(0, left('red'))) + '○'.repeat(GAME.stonesPerTeamPerEnd - Math.max(0, left('red')));
    $('stones-yellow').textContent = '●'.repeat(Math.max(0, left('yellow'))) + '○'.repeat(GAME.stonesPerTeamPerEnd - Math.max(0, left('yellow')));
    $('turn-label').textContent =
      st.phase === 'ai'
        ? 'YELLOW is thinking…'
        : this.mode === '2p'
          ? st.turn === 'red'
            ? '🔴 RED TO THROW'
            : '🟡 YELLOW TO THROW'
          : st.turn === 'red'
            ? '🔴 YOUR THROW'
            : '🟡 YELLOW TO THROW';
    $('message').textContent = this.message;
    $('ends-table').innerHTML = st.endScores
      .map((s, i) => `<tr><td>End ${i + 1}</td><td>${s.red}</td><td>${s.yellow}</td></tr>`)
      .join('');
    $('match-table').innerHTML = matchRows(this.matchData)
      .map(([label, r, y]) => `<tr><td>${label}</td><td>${r}</td><td>${y}</td></tr>`)
      .join('');
    $('match-history').textContent = historyLine(this.history);
    $('shot-log').innerHTML =
      this.shotLog.slice(0, 4).map((l) => `<li>${l}</li>`).join('') || '<li>No shots yet.</li>';
    this.syncAimUI();
  }

  syncAimUI() {
    const power = this.charging ? this.chargePower : this.aim.power;
    $('power-fill').style.height = `${power}%`;
    $('power-value').textContent = `${Math.round(power)}%`;
    const zone = GAME.powerZones.find((z) => power >= z.from && power < z.to) || GAME.powerZones[3];
    $('power-zone').textContent = zone.label;
    $('aim-value').textContent = `${this.aim.angleDeg >= 0 ? '+' : ''}${this.aim.angleDeg.toFixed(1)}°`;
    $('curl-value').textContent = this.aim.curlDir === -1 ? '↺ LEFT' : this.aim.curlDir === 1 ? '↻ RIGHT' : '— STRAIGHT';
    for (const btn of document.querySelectorAll('[data-curl]')) {
      btn.classList.toggle('active', Number(btn.dataset.curl) === this.aim.curlDir);
    }
    $('sweep-indicator').textContent = this.state.sweeping ? '🧹 SWEEPING' : '';
  }

  render() {
    const st = this.state;
    const showAim = (st.phase === 'aim' && this.isHumanTurn()) || st.phase === 'ai';
    const trajectory =
      showAim && st.phase === 'aim'
        ? predictPath(this.aim.angleDeg, powerToSpeed(this.charging ? this.chargePower : this.aim.power), this.aim.curlDir)
        : [];
    const sweepStone = st.sweeping ? st.stones.find((s) => s.moving && s.team === st.turn) : null;
    // The house view: large and centred when a demo asks for it, a strip
    // under the end summary at the end of an end, or a small corner inset
    // while playing when toggled with V.
    let houseView = null;
    if (this.houseViewLarge) {
      houseView = { stones: st.stones, rect: { x: 430, y: 130, w: 420, h: 420 } };
    } else if (st.phase === 'end-summary') {
      houseView = { stones: st.stones, rect: { x: 440, y: 400, w: 400, h: 280 } };
    } else if (this.houseView) {
      houseView = { stones: st.stones, rect: { x: 435, y: 470, w: 300, h: 210 } };
    }
    this.currentHouseView = houseView;
    this.renderer.draw({
      stones: st.stones,
      trails: st.trails,
      aimVisible: showAim,
      aimAngleDeg: this.aim.angleDeg,
      trajectory,
      sweeping: st.sweeping,
      sweepStone,
      turnTeam: st.turn,
      phase: st.phase,
      showHackGlow: st.phase === 'aim' && this.isHumanTurn(),
      houseView,
    });
  }

  _fitStage() {
    const stage = $('stage');
    const scale = Math.min(window.innerWidth / CANVAS_W, window.innerHeight / CANVAS_H);
    stage.style.transform = `scale(${scale})`;
  }
}

// ---- boot ------------------------------------------------------------------

const game = new Game();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  // Demo mode for screenshots: hide the title screen and freeze the
  // physics when asked (&freeze=1) so the frame is deterministic.
  $('title-overlay').classList.add('hidden');
  game.state.phase = 'aim';
  game.frozen = params.get('freeze') === '1';
  applyDemo(game, shot, Number(params.get('seed') || 1));
  game.syncUI();
}
game.start();

// Test hook for scripted play-tests (no network, no cheating: local only).
window.__curling = {
  game,
  state: () => game.state,
  throwShot: (team, angleDeg, power, curlDir) => {
    if (game.state.phase === 'aim') game.throwStone(team, angleDeg, power, curlDir);
  },
  setDemo: (name, seed) => applyDemo(game, name, seed || 1),
  // The house-view inset currently drawn, if any: { stones, rect }.
  houseView: () => game.currentHouseView,
};
