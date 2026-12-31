import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale, t } from '../../src/core/i18n';
import { HINT_AD_COOLDOWN, secondsLeft } from '../../src/game/Rewards';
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
