// Three-step hints: a direction, then a rough outline, then the answer. Each step used lowers the star cap
// (Scoring.starCap). Pure functions; the button, the ad and the drawing live elsewhere.
import { CELL, PARTS } from './Parts';
import { Part, partKey } from './types';

export const HINT_STAGES = 3;

/** a placed part of the same kind this close (in cells) counts as "already tried there" */
const NEAR = 2;

const exact = (a: Part, b: Part): boolean => partKey(a) === partKey(b) && a.x === b.x && a.y === b.y && a.r === b.r;

/** The solution part the next hint talks about, or null when the whole machine is on the board. */
export function focusPart(sol: readonly Part[], placed: readonly Part[]): Part | null {
  const open = sol.filter((s) => !placed.some((p) => exact(p, s)));
  return open.find((s) => !placed.some((p) => partKey(p) === partKey(s) && Math.abs(p.x - s.x) <= NEAR && Math.abs(p.y - s.y) <= NEAR)) ?? open[0] ?? null;
}

export interface Zone {
  /** 0 left, 1 middle, 2 right */
  col: number;
  /** 0 upper, 1 middle, 2 lower */
  row: number;
  /** world units */
  x: number;
  y: number;
  w: number;
  h: number;
}

const COLS = [0, 9, 18, 26];
const ROWS = [4, 11, 18, 25];
const slot = (edges: number[], v: number): number => (v < edges[1] ? 0 : v < edges[2] ? 1 : 2);

/** Stage 1: one of nine areas of the board, nothing about the exact spot or the angle. */
export function zoneOf(p: { x: number; y: number }): Zone {
  const col = slot(COLS, p.x);
  const row = slot(ROWS, p.y);
  return { col, row, x: COLS[col] * CELL, y: ROWS[row] * CELL, w: (COLS[col + 1] - COLS[col]) * CELL, h: (ROWS[row + 1] - ROWS[row]) * CELL };
}

/** Stage 2: the right part, roughly placed (3-cell grid) and only leaning the right way. */
export function silhouette(p: Part): Part {
  const x = Math.round(p.x / 3) * 3;
  let y = Math.round(p.y / 3) * 3;
  // never the exact spot
  if (x === p.x && y === p.y) y += 1;
  let r = p.r;
  if (PARTS[p.t].rot === 'free') {
    if (p.t === 'belt' || p.t === 'fan') r = (Math.round(p.r / 6) * 6) % 24;
    else {
      // tilt direction only: flat, leaning right-down, upright, or leaning left-down
      const a = p.r % 12;
      r = a === 0 ? 0 : a === 6 ? 6 : a < 6 ? 3 : 9;
    }
  }
  return { ...p, x, y, r };
}
