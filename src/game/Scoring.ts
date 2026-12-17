export interface RunTally {
  sorted: number;
  total: number;
  /** sum of 25 x comboLevel, one entry every five in a row */
  comboBonus: number;
  bumps: number;
  spareParts: number;
  elapsed: number;
  targetTime: number;
}

export type Stars = 0 | 1 | 2 | 3;

export interface RunResult {
  rate: number;
  stars: Stars;
  score: number;
  coins: number;
  perfect: boolean;
  partBonus: number;
  timeBonus: number;
  comboBonus: number;
}

export const COMBO_STEP = 5;

/** Bonus granted the moment a streak reaches `combo` (0 unless it is a multiple of five). */
export function comboAward(combo: number): number {
  return combo > 0 && combo % COMBO_STEP === 0 ? 25 * (combo / COMBO_STEP) : 0;
}

export function starsFor(rate: number, spareParts: number): Stars {
  if (rate >= 0.99 && spareParts >= 1) return 3;
  if (rate >= 0.9) return 2;
  if (rate >= 0.75) return 1;
  return 0;
}

export function scoreRun(t: RunTally): RunResult {
  const rate = t.total > 0 ? t.sorted / t.total : 0;
  const stars = starsFor(rate, t.spareParts);
  // spare parts and speed only pay out on a machine that actually sorts
  const partBonus = stars > 0 ? Math.max(0, t.spareParts) * 150 : 0;
  const timeBonus = stars > 0 ? Math.round(Math.max(0, (t.targetTime - t.elapsed) * 8)) : 0;
  return {
    rate,
    stars,
    score: Math.round(1000 * rate) + t.comboBonus + t.bumps + partBonus + timeBonus,
    coins: Math.floor(t.sorted * 2),
    perfect: t.total > 0 && t.sorted === t.total,
    partBonus,
    timeBonus,
    comboBonus: t.comboBonus,
  };
}
