// Rules for the optional rewarded-ad placements (IMPROVEMENTS.md). Pure functions: the ad itself lives in sdk/.
import type { Part } from './types';

/** wait between two hint ads */
export const HINT_AD_COOLDOWN = 60_000;

const same = (a: Part, b: Part): boolean => a.t === b.t && a.c === b.c && a.x === b.x && a.y === b.y && a.r === b.r;

/**
 * The hint count that shows one more solution part that is not on the board yet, or 0 when there is none.
 * `sol` is in reveal order, `shown` is the number of parts already revealed.
 */
export function nextReveal(sol: Part[], placed: Part[], shown: number): number {
  for (let i = shown; i < sol.length; i++) if (!placed.some((p) => same(p, sol[i]))) return i + 1;
  return 0;
}

/** whole seconds left until `until` (ms timestamps) */
export const secondsLeft = (until: number, now: number): number => Math.max(0, Math.ceil((until - now) / 1000));
