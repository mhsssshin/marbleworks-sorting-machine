import { describe, expect, it } from 'vitest';
import { defaultSave, migrate } from '../../src/core/Save';
import { recordRun, starSummary } from '../../src/game/Assist';

describe('difficulty help', () => {
  it('offers the free Tinker on every third miss in a row and resets on a clear', () => {
    const s = defaultSave();
    expect([recordRun(s, 7, 0), recordRun(s, 7, 0), recordRun(s, 7, 0)]).toEqual([false, false, true]);
    expect(s.failStreak['7']).toBe(3);
    expect([recordRun(s, 7, 0), recordRun(s, 7, 0), recordRun(s, 7, 0)]).toEqual([false, false, true]);
    expect(recordRun(s, 7, 2)).toBe(false);
    expect(s.failStreak['7']).toBeUndefined();
    expect(recordRun(s, 7, 0)).toBe(false);
    expect(recordRun(s, 8, 0)).toBe(false); // per level
    expect(s.failStreak).toEqual({ 7: 1, 8: 1 });
  });
  it('tallies stars per level and ranks the most failed first', () => {
    const s = defaultSave();
    for (const st of [0, 0, 0, 1]) recordRun(s, 12, st);
    for (const st of [3, 3]) recordRun(s, 4, st);
    for (const st of [0, 2]) recordRun(s, 9, st);
    expect(s.starLog['12']).toEqual([3, 1, 0, 0]);
    expect(starSummary(s).map((r) => [r.level, r.runs, Math.round(r.failRate * 100)])).toEqual([[12, 4, 75], [9, 2, 50], [4, 2, 0]]);
  });
  it('keeps both in the save and cleans them on load', () => {
    const s = migrate({ v: 2, failStreak: { 3: 2, 4: 'x', 5: -1 }, starLog: { 3: [1, 2, 3, 4], 4: [1, 2], x: [1, 1, 1, 1], 6: [-3, 2.7, 'a', 1e9] } })!;
    expect(s.failStreak).toEqual({ 3: 2, 5: 0 });
    expect(s.starLog).toEqual({ 3: [1, 2, 3, 4], 6: [0, 2, 0, 1e7] });
    expect(migrate({ v: 2 })!.starLog).toEqual({});
  });
});
