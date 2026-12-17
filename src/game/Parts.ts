import { Capsule, COS, ROT_STEPS, SIN, Surface } from '../physics/Shapes';
import { BOARD_W, MARBLE_R, RESTITUTION } from '../physics/World';
import { LevelDef, Part, PartType } from './types';

export const CELL = 24;
export const BIN_TOP = 624;
export const PLACE_TOP = 92;
export const PLACE_BOTTOM = 606;

export interface PartInfo {
  /** free: any 15 degree step, flip: two states, none: symmetric */
  rot: 'free' | 'flip' | 'none';
  unlock: number;
  w: number;
  h: number;
}

export const PARTS: Record<PartType, PartInfo> = {
  ramp: { rot: 'free', unlock: 1, w: 96, h: 24 },
  funnel: { rot: 'free', unlock: 1, w: 72, h: 72 },
  chute: { rot: 'free', unlock: 9, w: 96, h: 32 },
  splitter: { rot: 'flip', unlock: 9, w: 64, h: 64 },
  bumper: { rot: 'none', unlock: 9, w: 32, h: 32 },
  gate: { rot: 'free', unlock: 21, w: 64, h: 16 },
  magnet: { rot: 'none', unlock: 21, w: 48, h: 48 },
  belt: { rot: 'free', unlock: 37, w: 128, h: 24 },
  fan: { rot: 'free', unlock: 37, w: 48, h: 48 },
  tramp: { rot: 'free', unlock: 37, w: 64, h: 16 },
  prism: { rot: 'flip', unlock: 56, w: 48, h: 48 },
  reverse: { rot: 'free', unlock: 56, w: 64, h: 16 },
};
export const PART_TYPES = Object.keys(PARTS) as PartType[];

type Pt = [number, number];
export const CHUTE_PTS: Pt[] = [[-46, -14], [-17, 6], [17, 6], [46, -14]];
export const FUNNEL_L: Pt[] = [[-34, -30], [-15, 8], [-15, 30]];
export const FUNNEL_R: Pt[] = [[34, -30], [15, 8], [15, 30]];
export const SPLIT_PTS: Pt[] = [[0, -18], [30, 24], [-30, 24]];
export const MAGNET_R = 90;
export const FAN_REACH = 150;
export const FAN_HALF = 26;

/** Next useful rotation in direction dir. */
export function rotateStep(t: PartType, r: number, dir: number): number {
  const mode = PARTS[t].rot;
  if (mode === 'none') return 0;
  if (mode === 'flip') return r === 0 ? 12 : 0;
  return (r + dir + ROT_STEPS) % ROT_STEPS;
}

/** Splitter and prism keep their shape when flipped; only their behaviour changes. */
export const visualRot = (p: { t: PartType; r: number }): number => (PARTS[p.t].rot === 'free' ? p.r : 0);

export function localToWorld(p: Part, lx: number, ly: number): Pt {
  const r = visualRot(p);
  return [p.x * CELL + lx * COS[r] - ly * SIN[r], p.y * CELL + lx * SIN[r] + ly * COS[r]];
}

function polyline(out: Capsule[], p: Part, part: number, pts: Pt[], hw: number, kind: Surface, e: number, mu: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = localToWorld(p, pts[i][0], pts[i][1]);
    const b = localToWorld(p, pts[i + 1][0], pts[i + 1][1]);
    out.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], hw, e, mu, kind, color: p.t === 'gate' ? p.c : -1, part });
  }
}

/** Solid geometry of one part. Magnets, fans, prisms and reverse gates are sensors only. */
export function partColliders(p: Part, part: number): Capsule[] {
  const out: Capsule[] = [];
  const e = RESTITUTION;
  switch (p.t) {
    case 'ramp': polyline(out, p, part, [[-44, 0], [44, 0]], 5, 'solid', e, 0.15); break;
    case 'chute': polyline(out, p, part, CHUTE_PTS, 5, 'solid', e * 0.6, 0.06); break;
    case 'funnel':
      polyline(out, p, part, FUNNEL_L, 3, 'glass', 0.2, 0.08);
      polyline(out, p, part, FUNNEL_R, 3, 'glass', 0.2, 0.08);
      break;
    case 'splitter': polyline(out, p, part, [...SPLIT_PTS, SPLIT_PTS[0]], 4, 'solid', 0.2, 0.08); break;
    case 'bumper': polyline(out, p, part, [[0, 0], [0, 0]], 16, 'bumper', 0.9, 0); break;
    case 'gate': polyline(out, p, part, [[-29, 0], [29, 0]], 4, 'gate', e * 0.7, 0.08); break;
    case 'belt': polyline(out, p, part, [[-54, 0], [54, 0]], 10, 'belt', 0.12, 0); break;
    case 'tramp': polyline(out, p, part, [[-28, 0], [28, 0]], 5, 'tramp', 1, 0); break;
    default: break;
  }
  return out;
}

type Circle = [number, number, number];
const row = (xs: number[], r: number): Circle[] => xs.map((x) => [x, 0, r]);
const FOOTPRINTS: Record<PartType, Circle[]> = {
  ramp: row([-40, -20, 0, 20, 40], 8),
  chute: [[-42, -11, 8], [-18, 4, 8], [0, 6, 8], [18, 4, 8], [42, -11, 8]],
  funnel: [[-28, -20, 9], [28, -20, 9], [0, -16, 16], [0, 16, 18]],
  splitter: [[0, -8, 12], [0, 14, 14], [-20, 16, 10], [20, 16, 10]],
  bumper: [[0, 0, 16]],
  gate: row([-25, -12, 0, 12, 25], 7),
  magnet: [[0, 0, 20]],
  belt: row([-48, -24, 0, 24, 48], 11),
  fan: [[0, 0, 22]],
  tramp: row([-24, -12, 0, 12, 24], 8),
  prism: [[0, 0, 20]],
  reverse: row([-25, -12, 0, 12, 25], 7),
};

/** Outline used to keep parts from overlapping: world-space [x, y, radius] circles. */
export function footprint(p: Part): Circle[] {
  return FOOTPRINTS[p.t].map(([x, y, r]) => {
    const w = localToWorld(p, x, y);
    return [w[0], w[1], r];
  });
}

export function partsOverlap(a: Part, b: Part): boolean {
  const dx = (a.x - b.x) * CELL;
  const dy = (a.y - b.y) * CELL;
  if (dx * dx + dy * dy > 150 * 150) return false;
  const fb = footprint(b);
  for (const p of footprint(a))
    for (const q of fb) {
      const rr = p[2] + q[2] - 1;
      if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < rr * rr) return true;
    }
  return false;
}

/** Is `p` placeable given the other parts? */
export function canPlace(level: LevelDef, others: readonly Part[], p: Part): boolean {
  for (const [x, y, r] of footprint(p)) {
    if (x - r < -4 || x + r > BOARD_W + 4 || y - r < PLACE_TOP || y + r > PLACE_BOTTOM) return false;
    for (const w of level.walls) {
      const ax = w[0] * CELL;
      const ay = w[1] * CELL;
      const ex = w[2] * CELL - ax;
      const ey = w[3] * CELL - ay;
      const len2 = ex * ex + ey * ey;
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / len2)) : 0;
      if ((x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2 < (r + 6) ** 2) return false;
    }
  }
  for (const o of others) if (o !== p && partsOverlap(o, p)) return false;
  return true;
}

export function levelColliders(level: LevelDef): Capsule[] {
  const out: Capsule[] = [];
  const bar = (ax: number, ay: number, bx: number, by: number, hw: number): void => {
    out.push({ ax, ay, bx, by, hw, e: 0.28, mu: 0.1, kind: 'wall', color: -1, part: -1 });
  };
  for (const w of level.walls) bar(w[0] * CELL, w[1] * CELL, w[2] * CELL, w[3] * CELL, 7);
  const seen = new Set<number>();
  for (const b of level.bins)
    for (const gx of [b.x, b.x + b.w]) {
      if (gx <= 0 || gx * CELL >= BOARD_W || seen.has(gx)) continue;
      seen.add(gx);
      bar(gx * CELL, BIN_TOP + 4, gx * CELL, 720 + MARBLE_R, 3);
    }
  return out;
}
