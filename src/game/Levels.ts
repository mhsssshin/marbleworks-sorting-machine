import { hashString, Rng } from '../core/rng';
import data from './data/levels.json';
import { LevelDef, Part, pack, unpack } from './types';

export const LEVELS = data as unknown as LevelDef[];
/** id of the Machine of the Day; campaign levels are 1 to 80 */
export const DAILY_ID = 0;

/** Swap left and right. Verified per level by the daily tests. */
export function mirrorPart(p: Part): Part {
  let r = (24 - p.r) % 24;
  if (p.t === 'splitter' || p.t === 'prism') r = p.r === 0 ? 12 : 0;
  else if (p.t === 'belt') r = (36 - p.r) % 24;
  return { ...p, x: 26 - p.x, r };
}

export function variant(base: LevelDef, colors: readonly number[], mirror: boolean): LevelDef {
  const c = (v: number): number => (v < 0 ? v : colors[v]);
  const parts: Record<string, number> = {};
  for (const k of Object.keys(base.parts)) parts[k.startsWith('gate') ? 'gate' + c(Number(k[4])) : k] = base.parts[k];
  return {
    ...base,
    parts,
    hoppers: base.hoppers.map((h) => ({
      ...h,
      x: mirror ? 26 - h.x : h.x,
      pat: [...h.pat].map((d) => c(Number(d))).join(''),
    })),
    bins: base.bins.map((b) => ({ ...b, x: mirror ? 26 - b.x - b.w : b.x, c: c(b.c) })),
    walls: base.walls.map(([a, b, d, e]) => (mirror ? [26 - a, b, 26 - d, e] : [a, b, d, e])),
    sol: base.sol.map((s) => {
      const p = unpack(s);
      const q = { ...p, c: c(p.c) };
      return pack(mirror ? mirrorPart(q) : q);
    }),
  };
}

/**
 * Machine of the Day: a proven layout from chapters 3 to 5, recoloured and maybe mirrored.
 * Levels with prisms or reverse gates are left out because their colour rules are not symmetric.
 */
export const DAILY_POOL: number[] = LEVELS.filter(
  (l) => l.ch >= 3 && l.bins.length >= 3 && !l.parts.prism && !l.parts.reverse,
).map((l) => l.id);
/** Layouts whose mirrored solution does not reach two stars (asserted in tests/unit/levels.test.ts). */
export const NO_MIRROR = new Set<number>([48, 68]);

export const utcDate = (d = new Date()): string => d.toISOString().slice(0, 10);

export function dailyLevel(date: string): LevelDef {
  const rng = new Rng(hashString('marbleworks:' + date));
  const id = DAILY_POOL[rng.int(DAILY_POOL.length)];
  const colors = rng.shuffle([0, 1, 2, 3, 4]);
  const mirror = rng.next() < 0.5 && !NO_MIRROR.has(id);
  return { ...variant(LEVELS[id - 1], colors, mirror), id: DAILY_ID, name: 'Machine of the Day' };
}
