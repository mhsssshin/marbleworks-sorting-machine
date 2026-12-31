import { describe, expect, it } from 'vitest';
import { defaultSave, migrate } from '../../src/core/Save';
import { diagnose, lossKind } from '../../src/game/Diagnosis';
import { focusPart, silhouette, zoneOf } from '../../src/game/Hints';
import { LEVELS } from '../../src/game/Levels';
import { Machine } from '../../src/game/Machine';
import { claimRewards, liveStreak, nextThreeGoal, packs } from '../../src/game/Meta';
import { canPlace } from '../../src/game/Parts';
import { scoreRun, starCap } from '../../src/game/Scoring';
import { budgetOf, LevelDef, PackedPart, Part, partKey, unpack } from '../../src/game/types';

const tally = { sorted: 100, total: 100, comboBonus: 0, bumps: 0, spareParts: 2, elapsed: 20, targetTime: 30 };
const ramp = (x: number, y: number, r = 2): Part => ({ t: 'ramp', c: -1, x, y, r });

describe('hint steps lower the star cap', () => {
  it('3★ without a hint, 2★ after one step, 1★ after two or three', () => {
    expect([0, 1, 2, 3].map(starCap)).toEqual([3, 2, 1, 1]);
    expect([0, 1, 2, 3].map((hintStage) => scoreRun({ ...tally, hintStage }).stars)).toEqual([3, 2, 1, 1]);
  });
  it('never turns a clear into a miss, and a miss stays a miss', () => {
    expect(scoreRun({ ...tally, sorted: 76, hintStage: 3 }).stars).toBe(1);
    expect(scoreRun({ ...tally, sorted: 40, hintStage: 3 }).stars).toBe(0);
  });
});

describe('hint ladder', () => {
  const sol = [ramp(10, 8, 1), ramp(20, 16, 22)];
  it('talks about the first part the player has not tried near its spot', () => {
    expect(focusPart(sol, [])).toEqual(sol[0]);
    expect(focusPart(sol, [ramp(11, 9, 5)])).toEqual(sol[1]);
    // both tried but turned wrong: back to the first one that is not exact
    expect(focusPart(sol, [ramp(11, 9, 5), ramp(20, 16, 2)])).toEqual(sol[0]);
    expect(focusPart(sol, sol)).toBeNull();
  });
  it('step 1 gives an area, not a spot', () => {
    const z = zoneOf(sol[0]);
    expect([z.col, z.row]).toEqual([1, 0]);
    expect(z.w * z.h).toBeGreaterThan(200 * 150);
    for (const l of LEVELS)
      for (const p of l.sol.map(unpack)) {
        const a = zoneOf(p);
        expect(p.x * 24 >= a.x && p.x * 24 <= a.x + a.w && p.y * 24 >= a.y && p.y * 24 <= a.y + a.h).toBe(true);
      }
  });
  it('step 2 is never the exact part on any level', () => {
    for (const l of LEVELS)
      for (const p of l.sol.map(unpack)) {
        const s = silhouette(p);
        expect(partKey(s)).toBe(partKey(p));
        expect([s.x, s.y], `${l.id}`).not.toEqual([p.x, p.y]);
        expect(Math.abs(s.x - p.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(s.y - p.y)).toBeLessThanOrEqual(2);
      }
  });
});

describe('why a pour failed', () => {
  it('tells wrong box, full box, floor and stuck apart', () => {
    expect(lossKind(1, { color: 0, stuck: false })).toBe('wrong');
    expect(lossKind(0, { color: 0, stuck: false })).toBe('full');
    expect(lossKind(null, { color: 0, stuck: false })).toBe('floor');
    expect(lossKind(null, { color: 0, stuck: true })).toBe('stuck');
  });
  const run = (l: LevelDef, parts: Part[], trace = true): Machine => new Machine(l, parts, { safe: true, trace }).runToEnd();
  it('names the box wrong marbles landed in and the boxes that got nothing', () => {
    const l: LevelDef = { ...LEVELS[0], hoppers: [{ x: 5, n: 12, pat: '0' }], bins: [{ x: 2, w: 6, c: 1, n: 0 }, { x: 16, w: 6, c: 0, n: 12 }] };
    const d = diagnose(run(l, []));
    expect(d.losses[0]).toMatchObject({ color: 0, kind: 'wrong', bin: 0, part: -1, count: 12 });
    expect(d.missed).toBe(12);
    expect(d.empty).toEqual([0, 1]);
    expect(d.bad.length).toBeGreaterThan(0);
    expect(d.bad[0].path.length).toBeGreaterThan(4);
  });
  it('points at the part the lost marbles touched last', () => {
    // leaning the wrong way: the ramp throws everything away from the box
    const d = diagnose(run(LEVELS[0], [ramp(9, 12, 22)]));
    expect(d.losses[0]).toMatchObject({ kind: 'floor', part: 0 });
  });
  it('a good pour has routes into the box and nothing lost', () => {
    const d = diagnose(run(LEVELS[0], LEVELS[0].sol.map(unpack)));
    expect([d.losses, d.missed, d.empty]).toEqual([[], 0, []]);
    expect(d.good).toHaveLength(1);
  });
  it('tracing never changes the simulation', () => {
    for (const l of [LEVELS[0], LEVELS[35], LEVELS[79]]) {
      const parts = l.sol.map(unpack);
      const [a, b] = [run(l, parts, false), run(l, parts, true)];
      expect([a.sorted, a.spilled, a.frame]).toEqual([b.sorted, b.spilled, b.frame]);
    }
  });
});

describe('two or more ways through the first levels', () => {
  const f = (x: number, y: number, r: number): PackedPart => ['funnel', -1, x, y, r];
  const r = (x: number, y: number, a: number): PackedPart => ['ramp', -1, x, y, a];
  /** two different machines per level: ramps only, and one with a funnel (level 8 has two funnel machines) */
  const WAYS: Record<number, [PackedPart[], PackedPart[]]> = {
    1: [[r(9, 12, 2)], [f(9, 10, 18)]],
    2: [[r(9, 18, 20), r(17, 14, 1)], [r(16, 6, 2), f(9, 5, 16)]],
    3: [[r(6, 20, 2), r(12, 11, 1), r(17, 23, 2)], [r(12, 11, 4), f(3, 6, 10)]],
    4: [[r(13, 8, 21)], [f(13, 6, 5)]],
    5: [[r(20, 8, 21), r(7, 6, 2), r(15, 22, 4), r(12, 20, 22)], [r(7, 6, 2), r(15, 22, 4), r(12, 20, 22), f(20, 6, 3)]],
    6: [[r(21, 8, 23), r(5, 6, 1)], [r(5, 6, 1), f(20, 5, 16)]],
    7: [[r(9, 16, 3), r(4, 5, 1), r(22, 5, 22), r(18, 9, 21)], [r(4, 5, 1), r(22, 5, 22), r(18, 9, 21), f(7, 9, 10)]],
    8: [
      [f(23, 8, 3), r(18, 14, 23), r(3, 13, 3), r(14, 24, 1), r(2, 21, 4)],
      [r(18, 14, 23), r(3, 13, 3), r(14, 24, 1), r(2, 21, 4), f(23, 6, 14)],
    ],
  };
  const starsOf = (l: LevelDef, packed: PackedPart[]): number => {
    const parts = packed.map(unpack);
    const inv = { ...l.parts };
    parts.forEach((p, i) => {
      expect(--inv[partKey(p)]).toBeGreaterThanOrEqual(0);
      expect(canPlace(l, parts.filter((_, j) => j !== i), p)).toBe(true);
    });
    const m = new Machine(l, parts).runToEnd();
    return scoreRun({ ...tally, sorted: m.sorted, total: m.total, spareParts: budgetOf(l) - parts.length }).stars;
  };
  it.each(Object.keys(WAYS).map(Number))('level %i: two different machines both earn three stars', (id) => {
    const l = LEVELS[id - 1];
    const [a, b] = WAYS[id];
    expect(Object.keys(l.parts).sort()).toEqual(['funnel', 'ramp']);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    if (id < 8) expect([a.some((p) => p[0] === 'funnel'), b.some((p) => p[0] === 'funnel')]).toEqual([false, true]);
    expect([starsOf(l, a), starsOf(l, b)]).toEqual([3, 3]);
  });
  it('level 1 pours at least 20 marbles and forgives a careless drop', () => {
    const l = LEVELS[0];
    expect(l.hoppers[0].n).toBeGreaterThanOrEqual(20);
    // a ramp at its default angle anywhere under the hopper
    for (let y = 6; y <= 20; y++)
      for (let x = 8; x <= 10; x++) {
        const m = new Machine(l, [ramp(x, y)], { safe: true }).runToEnd();
        expect(m.sorted, `${x},${y}`).toBeGreaterThanOrEqual(20);
      }
  });
});

describe('packs, three-star collecting and the daily streak', () => {
  it('counts each chapter and pays each reward once', () => {
    const s = defaultSave();
    expect(packs(s).map((p) => p.levels)).toEqual([8, 12, 16, 19, 25]);
    expect(claimRewards(s)).toEqual([]);
    for (let id = 1; id <= 8; id++) s.stars[id] = 3;
    expect(claimRewards(s).map((r) => r.kind)).toEqual(['packClear', 'packStars', 'three']);
    expect(s.coins).toBe(200 + 300 + 150);
    expect(claimRewards(s)).toEqual([]);
    expect(nextThreeGoal(s)).toMatchObject({ have: 8, goal: 10, need: 2 });
    for (let id = 1; id <= 80; id++) s.stars[id] = 3;
    expect(nextThreeGoal(s)).toBeNull();
  });
  it('a streak that was broken no longer shows', () => {
    const d = { ...defaultSave().daily, streak: 4, claimed: '2026-12-29' };
    expect(liveStreak(d, '2026-12-30', '2026-12-29')).toBe(4);
    expect(liveStreak(d, '2026-12-31', '2026-12-30')).toBe(0);
  });
  it('old saves get the new fields, damaged ones are cleaned', () => {
    const old = migrate({ v: 2, coins: 5, stars: { 1: 3 } })!;
    expect([old.hintStage, old.claimed, old.v]).toEqual([{}, {}, 2]);
    expect(migrate({ v: 2, hintStage: { 4: 9, 5: 'x' }, claimed: { clear1: 7 } })).toMatchObject({ hintStage: { 4: 3 }, claimed: { clear1: 1 } });
  });
});
