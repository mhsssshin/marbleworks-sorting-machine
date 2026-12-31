// Where did a failed pour go wrong? Groups the lost marbles of one run by colour and by how they were lost.
import type { Machine, Spill } from './Machine';

export type LossKind = 'wrong' | 'full' | 'floor' | 'stuck';

export interface Loss {
  color: number;
  kind: LossKind;
  /** box the marbles landed in, -1 for the floor */
  bin: number;
  /** last part these marbles touched, -1 if they touched none */
  part: number;
  count: number;
  /** where the first of them ended up (world units) */
  x: number;
  y: number;
}

export interface Diagnosis {
  /** biggest problem first */
  losses: Loss[];
  missed: number;
  /** boxes that got nothing */
  empty: number[];
  /** recorded routes as flat x,y lists (only filled when the machine traces) */
  bad: { color: number; path: number[] }[];
  good: { color: number; path: number[] }[];
}

const PATHS_PER_LOSS = 3;

export function lossKind(binColor: number | null, s: Pick<Spill, 'color' | 'stuck'>): LossKind {
  if (binColor !== null) return binColor === s.color ? 'full' : 'wrong';
  return s.stuck ? 'stuck' : 'floor';
}

export function diagnose(m: Pick<Machine, 'spills' | 'binCount' | 'level' | 'goodPaths'>): Diagnosis {
  const groups = new Map<string, Loss & { paths: number[][] }>();
  for (const s of m.spills) {
    const kind = lossKind(s.bin >= 0 ? m.level.bins[s.bin].c : null, s);
    const key = `${s.color}/${kind}/${s.bin}/${s.part}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { color: s.color, kind, bin: s.bin, part: s.part, count: 0, x: s.x, y: s.y, paths: [] }));
    g.count++;
    if (s.path && g.paths.length < PATHS_PER_LOSS) g.paths.push(s.path);
  }
  const sorted = [...groups.values()].sort((a, b) => b.count - a.count);
  return {
    losses: sorted.map(({ paths: _p, ...l }) => l),
    missed: m.spills.length,
    empty: m.binCount.map((n, i) => (n ? -1 : i)).filter((i) => i >= 0),
    bad: sorted.slice(0, 3).flatMap((g) => g.paths.map((path) => ({ color: g.color, path }))),
    good: m.goodPaths.flatMap((path, i) => (path ? [{ color: m.level.bins[i].c, path }] : [])),
  };
}
