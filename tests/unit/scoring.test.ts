import { describe, expect, it } from 'vitest';
import { comboAward, scoreRun, starsFor } from '../../src/game/Scoring';

const tally = { sorted: 100, total: 100, comboBonus: 0, bumps: 0, spareParts: 0, elapsed: 30, targetTime: 30 };

describe('stars', () => {
  it('follows the PRD thresholds', () => {
    expect(starsFor(1, 1)).toBe(3);
    expect(starsFor(0.99, 1)).toBe(3);
    expect(starsFor(1, 0)).toBe(2);
    expect(starsFor(0.989, 3)).toBe(2);
    expect(starsFor(0.9, 0)).toBe(2);
    expect(starsFor(0.75, 0)).toBe(1);
    expect(starsFor(0.749, 5)).toBe(0);
  });
});

describe('score', () => {
  it('adds up the PRD formula', () => {
    const r = scoreRun({ ...tally, sorted: 95, comboBonus: 75, spareParts: 2, elapsed: 20 });
    expect(r.score).toBe(950 + 75 + 2 * 150 + 10 * 8);
    expect(r.coins).toBe(190);
    expect(r.stars).toBe(2);
    expect(r.perfect).toBe(false);
  });
  it('pays combo every five in a row, growing', () => {
    expect([4, 5, 6, 10, 15].map(comboAward)).toEqual([0, 25, 0, 50, 75]);
  });
  it('never pays a negative time or part bonus', () => {
    expect(scoreRun({ ...tally, elapsed: 99, spareParts: -3 }).score).toBe(1000);
  });
  it('a failed pour still pays coins, but no bonuses', () => {
    const r = scoreRun({ ...tally, sorted: 30, spareParts: 5, elapsed: 2 });
    expect([r.stars, r.coins, r.score]).toEqual([0, 60, 300]);
  });
});
