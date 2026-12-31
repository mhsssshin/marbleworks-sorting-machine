// The failure picture: green routes reached their box, red routes were lost. Every colour cue also has a shape
// (✓, ✕, !, dashes, the marble's own mark), so it reads without telling red from green.
import type { Diagnosis } from '../game/Diagnosis';
import { BIN_TOP, CELL } from '../game/Parts';
import type { LevelDef, Part } from '../game/types';
import { BOARD_H } from '../physics/World';
import { label } from './fx';
import { Ctx, drawMark, MARBLE, rr } from './textures';

const BAD = '#dc2626';
const GOOD = '#15803d';

function route(c: Ctx, path: number[], color: string, dash: number[], width: number): void {
  if (path.length < 4) return;
  c.beginPath();
  c.moveTo(path[0], path[1]);
  for (let i = 2; i < path.length; i += 2) c.lineTo(path[i], path[i + 1]);
  c.setLineDash([]);
  c.strokeStyle = 'rgba(255,255,255,.85)';
  c.lineWidth = width + 4;
  c.stroke();
  c.setLineDash(dash);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
  c.setLineDash([]);
}

function badge(c: Ctx, x: number, y: number, r: number, fill: string, sign: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#fff';
  c.stroke();
  label(c, sign, x, y + 1, r * 1.35, '#fff');
}

/** Drawn in world units. `k` enlarges the markers for small pictures. */
export function drawDiagnosis(c: Ctx, level: LevelDef, parts: readonly Part[], d: Diagnosis, k = 1): void {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const g of d.good) route(c, g.path, GOOD, [], 5 * k);
  for (const b of d.bad) route(c, b.path, BAD, [12 * k, 9 * k], 5 * k);
  for (const i of d.empty) {
    const b = level.bins[i];
    c.setLineDash([10, 7]);
    c.lineWidth = 5 * k;
    c.strokeStyle = BAD;
    rr(c, b.x * CELL + 3, BIN_TOP + 4, b.w * CELL - 6, BOARD_H - BIN_TOP - 10, 9);
    c.stroke();
    c.setLineDash([]);
    badge(c, (b.x + b.w / 2) * CELL, BIN_TOP + 4, 13 * k, BAD, '0');
  }
  for (const g of d.good) badge(c, g.path[g.path.length - 2], Math.min(g.path[g.path.length - 1], BOARD_H - 40), 13 * k, GOOD, '✓');
  // where the biggest groups of lost marbles ended up, with their colour's mark and how many
  for (const l of d.losses.slice(0, 3)) {
    const x = Math.max(30, Math.min(594, l.x));
    const y = Math.max(110, Math.min(BOARD_H - 24 * k, l.y));
    badge(c, x, y, 15 * k, BAD, '✕');
    const mx = x + 26 * k;
    c.beginPath();
    c.arc(mx, y - 18 * k, 11 * k, 0, 7);
    c.fillStyle = MARBLE[l.color].base;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#2c1a0e';
    c.stroke();
    c.save();
    c.translate(mx, y - 18 * k);
    c.scale(k, k);
    drawMark(c, l.color, 6, l.color === 2 || l.color === 3 ? MARBLE[l.color].ink : '#fff');
    c.restore();
    label(c, '×' + l.count, mx, y + 8 * k, 15 * k, '#fff');
  }
  // the part after which the biggest group went astray
  const at = d.losses[0] && d.losses[0].part >= 0 ? parts[d.losses[0].part] : undefined;
  if (at) {
    const x = at.x * CELL;
    const y = at.y * CELL;
    c.beginPath();
    c.arc(x, y, 54, 0, 7);
    c.lineWidth = 8 * k;
    c.strokeStyle = '#2c1a0e';
    c.stroke();
    c.lineWidth = 4.5 * k;
    c.strokeStyle = '#ffd43b';
    c.stroke();
    badge(c, x - 40, y - 40, 14 * k, '#d97706', '!');
  }
  c.restore();
}
