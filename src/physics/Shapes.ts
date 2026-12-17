/** Rotation lookup in 15 degree steps, rounded so every engine agrees on the digits. */
const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;
export const ROT_STEPS = 24;
export const COS: number[] = [];
export const SIN: number[] = [];
for (let i = 0; i < ROT_STEPS; i++) {
  COS.push(round6(Math.cos((i * Math.PI) / 12)));
  SIN.push(round6(Math.sin((i * Math.PI) / 12)));
}

export type Surface = 'solid' | 'wall' | 'gate' | 'belt' | 'tramp' | 'bumper' | 'glass';

/** A capsule: segment a-b with half thickness hw. a == b makes it a circle. */
export interface Capsule {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  hw: number;
  /** restitution */
  e: number;
  /** friction */
  mu: number;
  kind: Surface;
  /** colour let through by a gate, otherwise -1 */
  color: number;
  /** index of the owning part, -1 for the frame */
  part: number;
}

export const closest = { x: 0, y: 0 };

/** Closest point of segment a-b to p, written to `closest` (no allocation). */
export function closestOnSegment(c: Capsule, px: number, py: number): void {
  const dx = c.bx - c.ax;
  const dy = c.by - c.ay;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) {
    t = ((px - c.ax) * dx + (py - c.ay) * dy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  closest.x = c.ax + dx * t;
  closest.y = c.ay + dy * t;
}
