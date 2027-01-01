// Canvas rendering: the sheet seen from above. Everything is drawn in
// code (no images), so the game is a single self-contained page.
//
// The sheet is vertical: the hack at the bottom, the house at the top.
// Stones are shaded granite with a coloured handle; sweeping leaves a
// pale brush trail on the ice.
import { CANVAS_W, CANVAS_H, SHEET, TEAMS, GAME } from './config.js';
import { drawHouseView } from './houseview.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ice = this._paintIce();
  }

  // Pre-render the ice once: pale gradient, faint sheen bands and pebble.
  _paintIce() {
    const off = document.createElement('canvas');
    off.width = SHEET.right - SHEET.left;
    off.height = SHEET.bottom - SHEET.top;
    const c = off.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, off.height);
    g.addColorStop(0, '#e8f4fa');
    g.addColorStop(0.5, '#dceef7');
    g.addColorStop(1, '#e3f1f8');
    c.fillStyle = g;
    c.fillRect(0, 0, off.width, off.height);
    // Soft horizontal sheen bands.
    for (let i = 0; i < 7; i++) {
      const y = ((i + 0.5) / 7) * off.height;
      const band = c.createLinearGradient(0, y - 26, 0, y + 26);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, 'rgba(255,255,255,0.16)');
      band.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = band;
      c.fillRect(0, y - 26, off.width, 52);
    }
    // Pebble: tiny speckles, seeded so every load looks the same.
    let seed = 20261228;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(120,160,190,0.07)';
      c.beginPath();
      c.arc(rnd() * off.width, rnd() * off.height, 0.6 + rnd() * 1.1, 0, Math.PI * 2);
      c.fill();
    }
    return off;
  }

  draw(view) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    this._drawBackdrop(ctx);
    this._drawSheet(ctx);
    this._drawTrails(ctx, view.trails);
    this._drawStones(ctx, view.stones);
    if (view.aimVisible) this._drawAim(ctx, view);
    if (view.sweeping && view.sweepStone) this._drawBrush(ctx, view.sweepStone);
    if (view.showHackGlow) this._drawHackGlow(ctx);
    // The house view sits on top: a magnified measure of the stones in
    // the house, at the end of an end or when toggled with V.
    if (view.houseView) drawHouseView(ctx, view.houseView.stones, view.houseView.rect);
  }

  _drawBackdrop(ctx) {
    // Dark arena around the sheet; side panels are DOM, this is the base.
    const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    g.addColorStop(0, '#101c26');
    g.addColorStop(1, '#0a1219');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  _drawSheet(ctx) {
    const w = SHEET.right - SHEET.left;
    const h = SHEET.bottom - SHEET.top;
    ctx.drawImage(this.ice, SHEET.left, SHEET.top);
    // Sheet border.
    ctx.strokeStyle = '#274b63';
    ctx.lineWidth = 3;
    ctx.strokeRect(SHEET.left, SHEET.top, w, h);
    // Side lines.
    ctx.strokeStyle = '#1c2733';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(SHEET.left + 2, SHEET.top);
    ctx.lineTo(SHEET.left + 2, SHEET.bottom);
    ctx.moveTo(SHEET.right - 2, SHEET.top);
    ctx.lineTo(SHEET.right - 2, SHEET.bottom);
    ctx.stroke();
    // Centre line.
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHEET.teeX, SHEET.backY);
    ctx.lineTo(SHEET.teeX, SHEET.bottom - 4);
    ctx.stroke();
    // Tee line and back line.
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(SHEET.left, SHEET.teeY);
    ctx.lineTo(SHEET.right, SHEET.teeY);
    ctx.moveTo(SHEET.left, SHEET.backY);
    ctx.lineTo(SHEET.right, SHEET.backY);
    ctx.stroke();
    // Hog lines.
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(SHEET.left, SHEET.hogFarY);
    ctx.lineTo(SHEET.right, SHEET.hogFarY);
    ctx.moveTo(SHEET.left, SHEET.hogNearY);
    ctx.lineTo(SHEET.right, SHEET.hogNearY);
    ctx.stroke();
    // The house: 12ft red ring, 8ft white, 4ft blue, white button.
    const { teeX, teeY, houseR, ring8R, ring4R, buttonR } = SHEET;
    ctx.fillStyle = '#d7263d';
    ctx.beginPath();
    ctx.arc(teeX, teeY, houseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f8fa';
    ctx.beginPath();
    ctx.arc(teeX, teeY, houseR - 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f6fb2';
    ctx.beginPath();
    ctx.arc(teeX, teeY, ring8R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f8fa';
    ctx.beginPath();
    ctx.arc(teeX, teeY, ring4R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f6fb2';
    ctx.beginPath();
    ctx.arc(teeX, teeY, buttonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f8fa';
    ctx.beginPath();
    ctx.arc(teeX, teeY, 5, 0, Math.PI * 2);
    ctx.fill();
    // The hack: two footholds at the bottom centre.
    ctx.fillStyle = '#1c2733';
    ctx.beginPath();
    ctx.roundRect(SHEET.hackX - 26, SHEET.hackY - 6, 20, 12, 4);
    ctx.roundRect(SHEET.hackX + 6, SHEET.hackY - 6, 20, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#274b63';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HACK', SHEET.hackX, SHEET.hackY + 26);
  }

  _drawTrails(ctx, trails) {
    for (const t of trails) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      // Brushed ice reads as a soft blue-grey sheen, not white on white.
      ctx.fillStyle = `rgba(140,180,210,${t.alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawStones(ctx, stones) {
    // Resting stones first, then moving ones on top.
    const sorted = [...stones].sort((a, b) => (a.moving === b.moving ? 0 : a.moving ? 1 : -1));
    for (const s of sorted) {
      if (s.out) continue;
      this._drawStone(ctx, s);
    }
  }

  _drawStone(ctx, s) {
    const team = TEAMS[s.team];
    const r = SHEET.stoneR;
    // Drop shadow.
    ctx.fillStyle = 'rgba(10,25,35,0.28)';
    ctx.beginPath();
    ctx.ellipse(s.x + 3, s.y + 4, r, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Granite body.
    const g = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, r * 0.15, s.x, s.y, r);
    g.addColorStop(0, '#e8e8e8');
    g.addColorStop(0.55, '#b9bec2');
    g.addColorStop(1, '#7d838a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#565b61';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Inner ring.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r - 3.5, 0, Math.PI * 2);
    ctx.stroke();
    // Coloured handle across the top.
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -3.4, r * 1.24, 6.8, 3.4);
    ctx.fill();
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -4.6, r * 1.24, 4.6, 2.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-r * 0.45, -4.2, r * 0.5, 1.4);
    ctx.restore();
  }

  _drawAim(ctx, view) {
    const { hackX, hackY } = SHEET;
    const rad = (view.aimAngleDeg * Math.PI) / 180;
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);
    // Straight dashed aim line from the hack.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(hackX, hackY);
    ctx.lineTo(hackX + dx * 150, hackY + dy * 150);
    ctx.stroke();
    ctx.restore();
    // Dotted predicted path, including the curl.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < view.trajectory.length; i++) {
      const p = view.trajectory[i];
      ctx.globalAlpha = Math.max(0.3, 0.95 - i * 0.05);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Aim arrowhead at the end of the preview.
    const last = view.trajectory[view.trajectory.length - 1];
    if (last) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawBrush(ctx, stone) {
    // A sweeper's brush just ahead of the sliding stone, plus a label.
    const bx = stone.x + 26;
    const by = stone.y - 30;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-0.6);
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.roundRect(-4, -34, 8, 40, 3);
    ctx.fill();
    ctx.fillStyle = '#f2b705';
    ctx.beginPath();
    ctx.roundRect(-13, 4, 26, 12, 4);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#0a2f4a';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SWEEPING', bx + 16, by + 8);
  }

  _drawHackGlow(ctx) {
    const t = (Date.now() % 1200) / 1200;
    const alpha = 0.25 + 0.2 * Math.sin(t * Math.PI * 2);
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(SHEET.hackX, SHEET.hackY, 30 + t * 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}
