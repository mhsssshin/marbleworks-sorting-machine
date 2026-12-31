import { describe, expect, it } from 'vitest';
import { defaultSave } from '../../src/core/Save';
import { LEVELS } from '../../src/game/Levels';
import { PARTS } from '../../src/game/Parts';
import { parseKey } from '../../src/game/types';
import { lockerParts } from '../../src/game/Upgrades';

const withLocker = (n: number) => {
  const s = defaultSave();
  s.upgrades.locker = n;
  return s;
};

describe('locker parts', () => {
  it('only offers parts the level uses, on every level and locker tier', () => {
    for (const level of LEVELS)
      for (let tier = 0; tier <= 6; tier++) {
        const extra = lockerParts(withLocker(tier), level);
        expect(extra).toHaveLength(tier);
        for (const k of extra) {
          expect(Object.keys(level.parts)).toContain(k);
          expect(PARTS[parseKey(k).t].unlock).toBeLessThanOrEqual(level.id);
        }
      }
  });

  it('never puts a funnel on a stage without one', () => {
    for (const level of LEVELS.filter((l) => !l.parts.funnel))
      expect(lockerParts(withLocker(6), level)).not.toContain('funnel');
  });

  it('keeps the funnel where the level uses one, and the count everywhere', () => {
    const funnelLevel = LEVELS.find((l) => l.parts.funnel && l.id > 1)!;
    expect(lockerParts(withLocker(4), funnelLevel)).toContain('funnel');
    const plain = LEVELS.find((l) => !l.parts.funnel && !l.parts.chute && !l.parts.bumper)!;
    expect(lockerParts(withLocker(6), plain)).toEqual(['ramp', 'ramp', 'ramp', 'ramp', 'ramp', 'ramp']);
  });
});
