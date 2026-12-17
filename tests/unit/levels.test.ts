import { describe, expect, it } from 'vitest';
import { decodeBlueprint, encodeBlueprint } from '../../src/game/Blueprint';
import { DAILY_POOL, dailyLevel, LEVELS, NO_MIRROR, variant } from '../../src/game/Levels';
import { Machine } from '../../src/game/Machine';
import { canPlace, PARTS } from '../../src/game/Parts';
import { starsFor } from '../../src/game/Scoring';
import { budgetOf, LevelDef, parseKey, partKey, totalOf, unpack } from '../../src/game/types';

const play = (l: LevelDef): number => {
  const m = new Machine(l, l.sol.map(unpack)).runToEnd();
  return m.sorted / m.total;
};

describe('80 campaign levels', () => {
  it('has 8 + 12 + 16 + 19 + 25 levels in order', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(Array.from({ length: 80 }, (_, i) => i + 1));
    expect([1, 2, 3, 4, 5].map((c) => LEVELS.filter((l) => l.ch === c).length)).toEqual([8, 12, 16, 19, 25]);
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(80);
  });
  it.each(LEVELS.map((l) => [l.id, l.name, l] as const))('%i %s has a legal three-star machine and cannot clear itself', (_id, _n, l) => {
    const sol = l.sol.map(unpack);
    const inv = { ...l.parts };
    sol.forEach((p, i) => {
      expect(--inv[partKey(p)]).toBeGreaterThanOrEqual(0);
      expect(canPlace(l, sol.filter((_, j) => j !== i), p)).toBe(true);
    });
    expect(starsFor(play(l), budgetOf(l) - sol.length)).toBe(3);
    const empty = new Machine(l, []).runToEnd();
    expect(empty.sorted / empty.total).toBeLessThan(0.75);
  });
  it('only hands out parts that are already unlocked', () => {
    for (const l of LEVELS) for (const k of Object.keys(l.parts)) expect(PARTS[parseKey(k).t].unlock, `${l.id} ${k}`).toBeLessThanOrEqual(l.id);
  });
  it('asks for as many marbles as it pours', () => {
    for (const l of LEVELS) {
      const poured = l.hoppers.reduce((a, h) => a + h.n, 0);
      if (!l.parts.prism) expect(totalOf(l)).toBe(poured);
      expect(poured).toBeLessThanOrEqual(200);
    }
  });
});

describe('machine of the day', () => {
  it('is the same for everyone on one date and changes between dates', () => {
    expect(dailyLevel('2026-12-17')).toEqual(dailyLevel('2026-12-17'));
    const week = Array.from({ length: 14 }, (_, i) => JSON.stringify(dailyLevel(`2026-12-${10 + i}`)));
    expect(new Set(week).size).toBeGreaterThan(10);
  });
  it('every pool layout stays solvable when recoloured and mirrored', () => {
    const bad = DAILY_POOL.filter((id) => {
      const l = LEVELS[id - 1];
      expect(play(variant(l, [4, 2, 0, 1, 3], false)), `recolour ${id}`).toBe(play(l));
      return !NO_MIRROR.has(id) && play(variant(l, [1, 0, 3, 2, 4], true)) < 0.9;
    });
    expect(bad).toEqual([]);
  });
});

describe('blueprint codes', () => {
  it('round-trips every solution in at most 80 characters', () => {
    for (const l of LEVELS) {
      const parts = l.sol.map(unpack);
      const code = encodeBlueprint(l.id, parts);
      expect(code.length).toBeLessThanOrEqual(80);
      expect(decodeBlueprint(code)).toEqual({ level: l.id, parts });
    }
  });
  it('rejects damage', () => {
    const code = encodeBlueprint(36, LEVELS[35].sol.map(unpack));
    for (const c of ['', 'hello', code.slice(0, -2), code.slice(0, 5) + (code[5] === 'A' ? 'B' : 'A') + code.slice(6), code + 'AAAA'])
      expect(decodeBlueprint(c), c).toBeNull();
  });
});
