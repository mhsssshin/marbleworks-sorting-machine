import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale, t } from '../../src/core/i18n';
import { HINT_AD_COOLDOWN, nextReveal, secondsLeft } from '../../src/game/Rewards';
import type { Part } from '../../src/game/types';
import { CrazyGamesSdk } from '../../src/sdk/CrazyGames';

const locale = (l: string): void => {
  vi.stubGlobal('document', { documentElement: {} });
  setLocale(l);
};
afterEach(() => {
  setLocale_en();
  vi.unstubAllGlobals();
});
const setLocale_en = (): void => locale('en');

describe('hint ad', () => {
  const sol: Part[] = [4, 8, 12].map((y) => ({ t: 'ramp', c: -1, x: 10, y, r: 2 }));
  it('reveals the next part that is not on the board yet', () => {
    expect(nextReveal(sol, [], 0)).toBe(1);
    expect(nextReveal(sol, [], 1)).toBe(2);
    expect(nextReveal(sol, [sol[1]], 1)).toBe(3);
    expect(nextReveal(sol, [{ ...sol[0], r: 3 }], 0)).toBe(1); // turned wrong: still missing
  });
  it('has nothing to offer once every part is shown or placed', () => {
    expect(nextReveal(sol, [], 3)).toBe(0);
    expect(nextReveal(sol, sol, 0)).toBe(0);
  });
  it('cools down for one minute', () => {
    expect(secondsLeft(1000 + HINT_AD_COOLDOWN, 1000)).toBe(60);
    expect(secondsLeft(1000 + HINT_AD_COOLDOWN, 60_500)).toBe(1);
    expect(secondsLeft(1000 + HINT_AD_COOLDOWN, 61_000)).toBe(0);
    expect(secondsLeft(0, 5_000)).toBe(0);
  });
  it('is only offered as playable with ads and a connection', () => {
    const s = new CrazyGamesSdk();
    expect(s.canReward).toBe(false);
    s.adState = 'ready';
    vi.stubGlobal('navigator', { onLine: true });
    expect(s.canReward).toBe(true);
    vi.stubGlobal('navigator', { onLine: false });
    expect(s.canReward).toBe(false);
  });
  it('speaks English and Korean', () => {
    locale('en');
    const en = [t('hintAd'), t('hintNoAd')];
    locale('ko-KR');
    expect([t('hintAd'), t('hintNoAd')].every((s, i) => s !== en[i] && /[가-힣]/.test(s))).toBe(true);
  });
});
