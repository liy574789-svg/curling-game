// Mouse and keyboard input. The game loop in main.js owns what each
// gesture means; this module only translates events into intents:
//
//   aim:    mouse moves over the sheet (angle from the hack)
//   charge: mouse button held while aiming (power rises, release throws)
//   sweep:  S key, or mouse button held while a stone slides
//   keys:   Left/Right aim, Up/Down power, Space throw, Q/E curl,
//           C straight, V house view, M mute, H help, R restart,
//           Esc close overlay
import { GAME, SHEET } from './config.js';

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.charging = false;
    this.mouseDown = false;
    this._bind();
  }

  _bind() {
    const canvas = this.canvas;
    canvas.addEventListener('mousemove', (e) => {
      const p = this._toCanvas(e);
      this.handlers.onAimPoint(p.x, p.y);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.mouseDown = true;
      this.handlers.onMouseDown();
    });
    window.addEventListener('mouseup', () => {
      if (!this.mouseDown) return;
      this.mouseDown = false;
      this.handlers.onMouseUp();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.repeat) {
        if (e.key === 's' || e.key === 'S') this.handlers.onSweepKey(true);
        return;
      }
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.handlers.onAimStep(-1);
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.handlers.onAimStep(1);
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') this.handlers.onPowerStep(1);
      else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        // S sweeps while a stone slides, and lowers power while aiming.
        if (!this.handlers.onSweepKey(true)) this.handlers.onPowerStep(-1);
      } else if (k === ' ') {
        e.preventDefault();
        this.handlers.onThrowKey();
      } else if (k === 'q' || k === 'Q') this.handlers.onCurl(-1);
      else if (k === 'e' || k === 'E') this.handlers.onCurl(1);
      else if (k === 'c' || k === 'C') this.handlers.onCurl(0);
      else if (k === 'v' || k === 'V') this.handlers.onHouseView();
      else if (k === 'm' || k === 'M') this.handlers.onMute();
      else if (k === 'h' || k === 'H') this.handlers.onHelp();
      else if (k === 'r' || k === 'R') this.handlers.onRestart();
      else if (k === 'Escape') this.handlers.onEscape();
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 's' || e.key === 'S') this.handlers.onSweepKey(false);
    });
    window.addEventListener('blur', () => {
      this.mouseDown = false;
      this.handlers.onSweepKey(false);
      this.handlers.onMouseUp();
    });
  }

  // Convert a pointer event to canvas coordinates (the stage is scaled
  // with CSS, so the bounding rect does the mapping).
  _toCanvas(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }
}

// Aim angle in degrees from straight up the sheet, for a point on the ice.
export function angleToPoint(x, y) {
  const dx = x - SHEET.hackX;
  const dy = SHEET.hackY - y;
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return Math.max(-GAME.maxAimDeg, Math.min(GAME.maxAimDeg, deg));
}
