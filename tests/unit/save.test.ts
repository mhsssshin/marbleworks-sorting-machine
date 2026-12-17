import { describe, expect, it, vi } from 'vitest';
import { BACKUP_KEY, defaultSave, migrate, parseSave, pickNewest, SAVE_KEY, SAVE_VERSION, SaveStore } from '../../src/core/Save';
import { buy, lvl, nextCost, rankOf, UPGRADES } from '../../src/game/Upgrades';

const mem = (init: Record<string, string> = {}) => {
  const m = { ...init };
  return { m, getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v) };
};
const cloud = (init: Record<string, string> = {}) => {
  const s = mem(init);
  return { m: s.m, getItem: async (k: string) => s.getItem(k), setItem: s.setItem };
};

describe('save migration', () => {
  it('upgrades the v1 schema from the PRD', () => {
    const s = migrate({ v: 1, stars: { 1: 3, 2: 2 }, coins: 340, upgrades: { tinker: 2 }, gallery: [{ id: 1, code: 'Mabc', thumb: 'x' }], dailyBest: { date: '2026-12-01', score: 900 }, settings: { mute: true, quality: 'low' } })!;
    expect(s.v).toBe(SAVE_VERSION);
    expect(s.stars).toEqual({ 1: 3, 2: 2 });
    expect(s.coins).toBe(340);
    expect(s.upgrades.tinker).toBe(2);
    expect(s.gallery).toEqual([{ id: 1, code: 'Mabc' }]);
    expect(s.daily).toMatchObject({ date: '2026-12-01', score: 900 });
    expect(s.settings).toMatchObject({ mute: true, low: true, scale: 1 });
  });
  it('is stable on a current save', () => {
    const s = { ...defaultSave(), coins: 12, rev: 4 };
    expect(migrate(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('clamps nonsense and refuses non-saves', () => {
    const s = migrate({ v: 2, coins: -5, stars: { 1: 99, 2: 'x' }, settings: { scale: 50 }, gallery: 'no', upgrades: { tinker: 900 } })!;
    expect(s.coins).toBe(0);
    expect(s.stars).toEqual({ 1: 3 });
    expect(s.settings.scale).toBe(1.3);
    expect(s.gallery).toEqual([]);
    expect(lvl(s, 'tinker')).toBe(4);
    for (const bad of ['{oops', 'null', '[]', '5', '{}', '']) expect(parseSave(bad)).toBeNull();
  });
});

describe('save store', () => {
  const at = (rev: number, coins: number) => JSON.stringify({ ...defaultSave(), rev, coins });
  it('the newest copy wins, cloud or local', async () => {
    expect((await new SaveStore(cloud({ [SAVE_KEY]: at(5, 50) }), mem({ [SAVE_KEY]: at(3, 30) })).load()).coins).toBe(50);
    expect((await new SaveStore(cloud({ [SAVE_KEY]: at(2, 20) }), mem({ [SAVE_KEY]: at(3, 30) })).load()).coins).toBe(30);
    expect(pickNewest([null, null])).toEqual(defaultSave());
  });
  it('recovers from the backup when the main copy is damaged', async () => {
    const s = new SaveStore(cloud(), mem({ [SAVE_KEY]: '{"v":2,"coi', [BACKUP_KEY]: at(9, 90) }));
    expect((await s.load()).coins).toBe(90);
  });
  it('writes both copies and keeps the previous one as backup', async () => {
    const c = cloud();
    const l = mem();
    const s = new SaveStore(c, l);
    await s.load();
    s.data.coins = 10;
    s.flush();
    s.data.coins = 20;
    s.flush();
    expect(parseSave(c.m[SAVE_KEY])!.coins).toBe(20);
    expect(parseSave(l.m[SAVE_KEY])!.coins).toBe(20);
    expect(parseSave(l.m[BACKUP_KEY])!.coins).toBe(10);
  });
  it('debounces background saves and survives a throwing localStorage', async () => {
    vi.useFakeTimers();
    const c = cloud();
    const s = new SaveStore(c, { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } });
    s.touch();
    s.touch();
    expect(c.m[SAVE_KEY]).toBeUndefined();
    vi.advanceTimersByTime(30001);
    expect(parseSave(c.m[SAVE_KEY])!.rev).toBe(1);
    vi.useRealTimers();
  });
});

describe('workshop', () => {
  it('charges the listed price until the maximum', () => {
    const s = { ...defaultSave(), coins: 5200 };
    for (const c of UPGRADES.tinker) {
      expect(nextCost(s, 'tinker')).toBe(c);
      expect(buy(s, 'tinker')).toBe(true);
    }
    expect([s.coins, nextCost(s, 'tinker'), buy(s, 'tinker')]).toEqual([0, null, false]);
    expect(buy(s, 'hopper')).toBe(false);
  });
  it('ranks by stars', () => {
    expect([0, 11, 12, 119, 120, 240].map(rankOf)).toEqual([0, 0, 1, 3, 4, 4]);
  });
});
