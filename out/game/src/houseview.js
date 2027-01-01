// House view: a magnified inset of the house, drawn on the canvas, the
// way a TV broadcast zooms in to measure. Stones in or near the house are
// shown enlarged, each with a line to the button labelled in feet — the
// closest stone is ringed as the shot stone. Pure drawing: main.js owns
// when the inset shows (end of an end, or toggled with V) and which
// rectangle it gets.
//
// Feet use the same scale the end summary uses: 30 px on the sheet is 1 ft.
import { SHEET, TEAMS, HOUSE_COUNT_R } from './config.js';
import { distanceToTee } from './physics.js';

export const FT_PER_PX = 1 / 30;

// Stones worth measuring: in the house or just outside it, at rest.
// Nearest first.
export function measureStones(stones) {
  return stones
    .filter((s) => !s.out && !s.moving && distanceToTee(s) < HOUSE_COUNT_R + 45)
    .map((s) => ({
      team: s.team,
      dist: distanceToTee(s),
      distFt: distanceToTee(s) * FT_PER_PX,
      x: s.x,
      y: s.y,
    }))
    .sort((a, b) => a.dist - b.dist);
}

// Draw the inset into `rect` {x, y, w, h} on the canvas context. Returns
// the scale used, so a caller can say how magnified the view is.
export function drawHouseView(ctx, stones, rect) {
  const measured = measureStones(stones);
  // The inset covers the house plus a margin around it.
  const extent = SHEET.houseR + 25;
  const scale = Math.min((rect.w - 20) / (extent * 2), (rect.h - 42) / (extent * 2));
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + 30 + (rect.h - 30) / 2;

  ctx.save();
  // Panel.
  ctx.fillStyle = 'rgba(8, 18, 28, 0.94)';
  ctx.strokeStyle = '#35566d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.stroke();
  // Title.
  ctx.fillStyle = '#9fc3d8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('🔍 HOUSE — MEASURED', rect.x + 12, rect.y + 20);
  ctx.fillStyle = '#5f8299';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${scale.toFixed(1)}×`, rect.x + rect.w - 12, rect.y + 20);

  // The house rings, magnified: 12ft red, 8ft white, 4ft blue, button.
  const ring = (r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1, r * scale), 0, Math.PI * 2);
    ctx.fill();
  };
  ring(SHEET.houseR, '#d7263d');
  ring(SHEET.houseR - 10, '#f4f8fa');
  ring(SHEET.ring8R, '#2f6fb2');
  ring(SHEET.ring4R, '#f4f8fa');
  ring(SHEET.buttonR, '#2f6fb2');
  ring(5, '#f4f8fa');

  // Each measured stone: a line to the button, labelled in feet.
  const toInset = (s) => ({ x: cx + (s.x - SHEET.teeX) * scale, y: cy + (s.y - SHEET.teeY) * scale });
  for (const m of measured) {
    const p = toInset(m);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (let i = 0; i < measured.length; i++) {
    const m = measured[i];
    const p = toInset(m);
    const r = Math.max(6, SHEET.stoneR * scale);
    const team = TEAMS[m.team];
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#565b61';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.roundRect(p.x - r * 0.62, p.y - 3, r * 1.24, 6, 3);
    ctx.fill();
    // The closest stone is the shot stone: ring it in gold.
    if (i === 0) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Distance label, pushed out from the button so it sits clear.
    const dx = p.x - cx;
    const dy = p.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const lx = p.x + (dx / len) * (r + 8);
    const ly = p.y + (dy / len) * (r + 8);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = dx >= 0 ? 'left' : 'right';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,18,28,0.9)';
    const label = `${m.distFt.toFixed(1)} ft${i === 0 ? ' ★' : ''}`;
    ctx.strokeText(label, lx, ly);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, lx, ly);
  }
  if (measured.length === 0) {
    ctx.fillStyle = '#cfe3ee';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No stone near the house.', cx, cy);
  }
  ctx.restore();
  return scale;
}
