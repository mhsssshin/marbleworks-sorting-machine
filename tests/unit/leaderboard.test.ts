import { describe, expect, it, vi } from 'vitest';
import { cleanNick, GAME_SLUG, LB_KEY, LB_TIMEOUT_MS, LB_URL, Leaderboard, LbHost, parseRows, placeOf, topQuery } from '../../src/core/leaderboard';

type Call = { url: string; init: { method?: string; headers: Record<string, string>; body?: string } };
function host(o: { offline?: boolean; respond?: (c: Call) => Promise<{ status: number; json(): Promise<unknown> }> } = {}) {
  const calls: Call[] = [];
  const warns: string[] = [];
  const h: LbHost = {
    fetch: (url, init) => {
      calls.push({ url, init });
      return o.respond ? o.respond({ url, init }) : Promise.resolve({ status: 200, json: async () => [] });
    },
    offline: () => !!o.offline,
    now: () => 0,
    abort: () => ({ signal: null, abort: () => {} }),
    warn: (m) => void warns.push(m),
  };
  return { h, calls, warns };
}
const ok = (data: unknown) => Promise.resolve({ status: 200, json: async () => data });

describe('daily ranking', () => {
  it('cleans nicknames: trims, drops control/invisible characters, max 20, empty is null', () => {
    expect(cleanNick('  Ann  ')).toBe('Ann');
    expect(cleanNick('a​b\u0007c')).toBe('abc');
    expect(cleanNick('a\n\tb')).toBe('a b');
    expect(cleanNick('x'.repeat(30))).toHaveLength(20);
    expect(cleanNick('가'.repeat(25))).toBe('가'.repeat(20));
    expect(cleanNick('   ')).toBeNull();
    expect(cleanNick(42)).toBeNull();
  });
  it('asks for today only: slug, daily mode, UTC day, best score first, 20 rows', () => {
    const q = new URL(topQuery('2026-12-19'));
    expect(q.origin + q.pathname).toBe(LB_URL);
    expect(q.searchParams.get('game_slug')).toBe(`eq.${GAME_SLUG}`);
    expect(q.searchParams.get('mode')).toBe('eq.daily');
    expect(q.searchParams.get('created_at')).toBe('gte.2026-12-19T00:00:00Z');
    expect(q.searchParams.get('order')).toBe('score.desc,created_at.asc');
    expect(q.searchParams.get('limit')).toBe('20');
  });
  it('drops malformed rows and keeps the sort rate from `wave`', () => {
    expect(parseRows([{ nickname: ' Bo ', score: 900.4, wave: 97, created_at: 'x' }, { nickname: '', score: 1 }, { nickname: 'C', score: '9' }, null, 'x'])).toEqual([
      { nickname: 'Bo', score: 900, rate: 97, at: 'x' },
    ]);
    expect(parseRows({})).toEqual([]);
  });
  it('makes no request at all when offline', async () => {
    const { h, calls } = host({ offline: true });
    const lb = new Leaderboard(h);
    expect(await lb.top('2026-12-19')).toEqual({ ok: false, reason: 'offline' });
    expect(await lb.post('Ann', 100, 0.9)).toEqual({ ok: false, reason: 'offline' });
    expect(calls).toHaveLength(0);
  });
  it('posts one row with the publishable key, the slug, mode daily and the rate in wave', async () => {
    const { h, calls } = host({ respond: () => ok(null) });
    const lb = new Leaderboard(h);
    expect(await lb.post('  Ann ', 1234.6, 0.987)).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(LB_URL);
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers.apikey).toBe(LB_KEY);
    expect(JSON.parse(calls[0].init.body!)).toEqual({ game_slug: GAME_SLUG, mode: 'daily', nickname: 'Ann', score: 1235, wave: 99 });
    expect(await lb.post('   ', 1, 1)).toEqual({ ok: false, reason: 'invalid' });
    expect(calls).toHaveLength(1);
  });
  it('never throws: HTTP errors, rejections and a hanging request end in a quiet failure with one warning', async () => {
    vi.useFakeTimers();
    const errors = host({ respond: () => Promise.resolve({ status: 500, json: async () => [] }) });
    expect(await new Leaderboard(errors.h).top('d')).toEqual({ ok: false, reason: 'failed' });
    const rejects = host({ respond: () => Promise.reject(new Error('net')) });
    const lb = new Leaderboard(rejects.h);
    expect(await lb.top('d')).toEqual({ ok: false, reason: 'failed' });
    expect(await lb.post('A', 1, 1)).toEqual({ ok: false, reason: 'failed' });
    expect(rejects.warns).toHaveLength(1);
    const hangs = host({ respond: () => new Promise(() => {}) });
    const p = new Leaderboard(hangs.h).top('d');
    await vi.advanceTimersByTimeAsync(LB_TIMEOUT_MS + 10);
    expect(await p).toEqual({ ok: false, reason: 'failed' });
    vi.useRealTimers();
  });
  it('caches a fresh Top 20 for the same day', async () => {
    const { h, calls } = host({ respond: () => ok([{ nickname: 'A', score: 5, wave: 50 }]) });
    const lb = new Leaderboard(h);
    await lb.top('d');
    await lb.top('d');
    expect(calls).toHaveLength(1);
    await lb.top('d', true);
    await lb.top('e');
    expect(calls).toHaveLength(3);
  });
  it('places a score in the list', () => {
    const rows = [300, 200, 100].map((score) => ({ nickname: 'x', score, rate: 0, at: '' }));
    expect(placeOf(rows, 250)).toBe(2);
    expect(placeOf(rows, 50)).toBe(4);
    expect(placeOf(Array(20).fill(rows[0]), 10)).toBeNull();
  });
});
