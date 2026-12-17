import { BIN_TOP, CELL } from '../game/Parts';
import { LevelDef } from '../game/types';
import { BOARD_H, BOARD_W } from '../physics/World';
import { drawLit, drawPicture, lit, picture, withShadow } from './Art';
import { canvas, Ctx, MARBLE, rr, vgrad } from './textures';

/** what lies on the bench next to the machine: picture, centre in world units, angle, size */
const PROPS = [
  ['tools', -235, 190, 0.28, 0.95],
  ['bowl', -232, 560, 0.5, 1.02],
  ['plan', BOARD_W + 250, 235, 0.13, 1.05],
  ['mug', BOARD_W + 262, 560, 2.5, 1.05],
] as const;

/** Workbench, sunlight and tools. `ox`, `oy`, `k`: device pixels of the world origin and scale. */
export function paintBackdrop(w: number, h: number, dpr: number, ox: number, oy: number, k: number): HTMLCanvasElement {
  const [cv, c] = canvas(w, h);
  c.imageSmoothingQuality = 'high';
  const img = picture('bench');
  const s = Math.max(w / img.width, h / img.height, dpr * 0.8);
  c.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
  if (ox / k > 190)
    for (const [n, x, y, a, z] of PROPS) {
      c.save();
      c.shadowColor = 'rgba(12,4,0,.62)';
      c.shadowBlur = 20 * k;
      c.shadowOffsetX = 10 * k;
      c.shadowOffsetY = 15 * k;
      c.translate(ox + x * k, oy + y * k);
      c.scale(k * z, k * z);
      // pictures are lit from the top left already, so only flat things may be turned a lot
      c.rotate(a);
      drawPicture(c, n);
      c.restore();
    }
  sunlight(c, w, h, 0.85);
  const g = c.createRadialGradient(w * 0.2, -h * 0.1, 0, w * 0.2, -h * 0.1, Math.hypot(w, h) * 1.05);
  g.addColorStop(0, 'rgba(255,214,140,.26)');
  g.addColorStop(0.35, 'rgba(255,190,100,.08)');
  g.addColorStop(0.65, 'rgba(40,14,2,.06)');
  g.addColorStop(1, 'rgba(18,5,0,.55)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  return cv;
}

let pane: HTMLCanvasElement | null = null;
/** Light falling through a window: painted tiny and scaled up, so the edges are soft. */
function sunlight(c: Ctx, w: number, h: number, alpha: number): void {
  if (!pane) {
    const [l, x] = canvas(96, 96);
    pane = l;
    x.filter = 'blur(1.2px)';
    x.fillStyle = '#ffe9b8';
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 3; b++) {
        const px = -24 + a * 27 + b * 24;
        const py = -8 + b * 32;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + 23, py);
        x.lineTo(px + 44, py + 28);
        x.lineTo(px + 21, py + 28);
        x.fill();
      }
  }
  c.save();
  c.globalCompositeOperation = 'soft-light';
  c.globalAlpha = alpha;
  c.imageSmoothingQuality = 'high';
  c.drawImage(pane, 0, 0, w, h);
  c.restore();
}

/** Everything of the machine that never moves: cabinet, wooden bars and the insides of the boxes. */
export function paintBoard(level: LevelDef, k: number, pad: number): HTMLCanvasElement {
  const [cv, c] = canvas((BOARD_W + pad * 2) * k, (BOARD_H + pad * 2) * k);
  c.imageSmoothingQuality = 'high';
  c.scale(k, k);
  c.translate(pad, pad);
  c.save();
  c.shadowColor = 'rgba(10,3,0,.75)';
  c.shadowBlur = 20 * k;
  c.shadowOffsetX = 6 * k;
  c.shadowOffsetY = 10 * k;
  drawPicture(c, 'cabinet');
  c.restore();
  c.save();
  rr(c, 0, 4, BOARD_W, BOARD_H - 4, 8);
  c.clip();
  sunlight(c, BOARD_W, BOARD_H, 0.5);
  const sun = c.createLinearGradient(0, 0, BOARD_W, BOARD_H);
  sun.addColorStop(0, 'rgba(255,248,215,.26)');
  sun.addColorStop(0.5, 'rgba(255,235,190,0)');
  sun.addColorStop(1, 'rgba(110,55,14,.22)');
  c.fillStyle = sun;
  c.fillRect(0, 0, BOARD_W, BOARD_H);
  // box interiors
  for (const b of level.bins) {
    const x = b.x * CELL + 3;
    const w = b.w * CELL - 6;
    rr(c, x + 4, BIN_TOP + 22, w - 8, BOARD_H - BIN_TOP - 27, 9);
    c.fillStyle = vgrad(c, BIN_TOP, BOARD_H, ['#140802', '#2c170a']);
    c.fill();
    c.globalAlpha = 0.5;
    c.fillStyle = vgrad(c, BIN_TOP, BOARD_H, [MARBLE[b.c].dark, MARBLE[b.c].base]);
    c.fill();
    c.globalAlpha = 1;
  }
  c.restore();
  // wooden obstacles
  for (const w of level.walls) {
    const dx = (w[2] - w[0]) * CELL;
    const dy = (w[3] - w[1]) * CELL;
    const s = lit('wall', { k, rot: Math.atan2(dy, dx), size: [Math.hypot(dx, dy) + 20, 24], cut: [22, 12] });
    const g = 18;
    const [pd, p] = canvas((s.w + g * 2) * k, (s.h + g * 2) * k);
    p.drawImage(s.img, g * k, g * k);
    c.drawImage(withShadow(pd, k), w[0] * CELL + dx / 2 + s.x - g, w[1] * CELL + dy / 2 + s.y - g, pd.width / k, pd.height / k);
  }
  return cv;
}

/** Box front with its coloured glass, around the centre of the box. */
export function paintBinFront(c: Ctx, w: number, h: number, color: number, k: number, done: boolean): void {
  const m = MARBLE[color];
  const iw = w - 18;
  const ih = h - 18;
  rr(c, -iw / 2, -ih / 2, iw, ih, 5);
  c.globalAlpha = 0.34;
  c.fillStyle = vgrad(c, -ih / 2, ih / 2, [m.light, m.base, m.dark]);
  c.fill();
  c.globalAlpha = 1;
  c.save();
  c.clip();
  c.fillStyle = 'rgba(255,255,255,.26)';
  for (const [a, d] of [[6, 13], [23, 5]]) {
    c.beginPath();
    c.moveTo(-iw / 2 + a + 16, -ih / 2);
    c.lineTo(-iw / 2 + a + 16 + d, -ih / 2);
    c.lineTo(-iw / 2 + a + d - 4, ih / 2);
    c.lineTo(-iw / 2 + a - 4, ih / 2);
    c.fill();
  }
  c.restore();
  if (done) {
    c.save();
    c.shadowColor = '#ffdf7a';
    c.shadowBlur = 12 * k;
    rr(c, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 8);
    c.strokeStyle = '#ffeaa8';
    c.lineWidth = 4;
    c.stroke();
    c.restore();
  }
  drawLit(c, 'bin', { k, tint: m.base, size: [w, h], cut: [19, 19] });
}
